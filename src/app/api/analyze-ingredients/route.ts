// ─────────────────────────────────────────────────────────────
// RUCHI — POST /api/analyze-ingredients (server-only)
// ─────────────────────────────────────────────────────────────
// One photo → Gemini Flash vision → normalized ingredient names.
// GEMINI_API_KEY lives only here, on the server — never in a client
// bundle. The response is untrusted model output: validated, trimmed,
// lowercased, deduplicated, and capped before it reaches the app.
//
// Reliability: Gemini answers 503 UNAVAILABLE ("high demand") under load.
// A single un-retried call turned every one of those spikes into a dead
// scanner for every client (web, PWA, Android WebView all use this route).
// The call now retries transient statuses inside the request budget with
// the SDK's own backoff, then falls back to the lighter Flash-Lite model
// before giving up. Errors leave as stable codes (never raw provider text)
// so the client can say what actually happened.

import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { authenticateRequest } from "@/lib/auth/api-auth";
import { classifyProviderError, type ProviderFailure } from "@/lib/ai/provider-errors";

export const runtime = "nodejs";
export const maxDuration = 30;

/** Largest upload accepted (client already compresses to ~1.4 MB). */
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
/** Primary vision model; the lighter one is used only if the primary is unavailable. */
const PRIMARY_MODEL = "gemini-2.5-flash";
const FALLBACK_MODEL = "gemini-2.5-flash-lite";
const TIMEOUT_MS = 25_000;
/** Per-attempt provider timeout (the AbortController still bounds the whole call). */
const ATTEMPT_TIMEOUT_MS = 12_000;
/** Transient statuses the SDK retries on its own before we see an error. */
const RETRY_STATUS_CODES = [408, 429, 500, 502, 503, 504];
const RETRY_OPTIONS = {
  attempts: 3, // initial call + 2 backoff retries (~0.4 s, ~0.8 s)
  initialDelay: 0.4,
  maxDelay: 1.5,
  expBase: 2,
  jitter: 1,
  httpStatusCodes: RETRY_STATUS_CODES,
} as const;

/**
 * The vision prompt. Ingredient names come back as plain English; mapping to
 * RUCHI's canonical catalog ids happens in the app via its existing alias
 * index (findIngredient/searchIngredients), which owns normalization.
 */
const VISION_PROMPT = `Analyze this photo carefully.

List every visible food ingredient that can be used for cooking:
vegetables, fruits, dairy, proteins, spices, grains, pulses, etc.

Focus on ingredients commonly used in Indian home cooking.

Rules:
- Return only structured JSON matching the requested schema.
- Ingredient names must be in English lowercase, singular, and simple.
- Use the exact names RUCHI knows: tomato, onion, potato, carrot, brinjal, green chilli, garlic, ginger, coriander leaves, curry leaves, lemon, rice, eggs, paneer, curd, capsicum, cucumber, dosakaya, drumstick.
- Write "green chilli" for green chillies — never "chilli", "chilies" or "green chillies" on their own.
- Write "coriander leaves" (not cilantro), "drumstick" (not moringa), and "brinjal" (not eggplant or aubergine).
- Name pulses specifically (toor dal, moong dal, chana dal, urad dal, rajma, chole). Use "lentils" or "dal" only when the type is not clear.
- Do not include utensils.
- Do not include plates, bowls, containers, countertops, or other non-food items.
- Do not invent ingredients that are not visibly present.
- Packaged FOOD products ARE ingredients when the food itself is visible (a Maggi or Yippee noodle packet, a bread loaf, a cheese slice): report the product name in lowercase (for example "maggi", "yippee", "bread", "cheese slices"). Only packaging with no visible food identity should be skipped.
- Only include ingredients that are reasonably identifiable.
- Avoid duplicate ingredients.
- Prefer RAW ingredients over cooked dishes: name the items you can see, not the meal they might become.
- If nothing is clearly identifiable, return an empty ingredients array.`;

/** Wire contract: { "ingredients": ["tomato", …] } — everything else fails validation. */
const geminiResultSchema = z.object({
  ingredients: z
    .array(z.unknown())
    .max(50)
    .default([])
    .transform((arr) =>
      Array.from(
        new Set(
          arr
            .filter((x): x is string => typeof x === "string")
            .map((s) => s.trim().toLowerCase())
            .filter((s) => s.length > 0 && s.length <= 40),
        ),
      ).slice(0, 12),
    ),
});

const ANALYSIS_FAILED =
  "I couldn't identify the ingredients from that image. Please try another clearer photo.";

/** Friendly, non-technical copy per failure code (the app renders its own). */
const FAILURE_MESSAGES: Record<ProviderFailure["code"], string> = {
  "rate-limited": "Ingredient analysis is busy right now. Please try again in a moment.",
  "provider-unavailable":
    "The ingredient scanner is busy right now. Please try again in a moment.",
  "provider-auth": "Ingredient analysis isn't available right now. Please type what you have.",
  timeout: "That photo took too long to analyze. Please try again.",
  blocked: ANALYSIS_FAILED,
  "upstream-failure": ANALYSIS_FAILED,
};

function errorResponse(status: number, message: string, code: string): NextResponse {
  return NextResponse.json({ error: message, code }, { status, headers: { "Cache-Control": "no-store" } });
}

function providerErrorResponse(failure: ProviderFailure): NextResponse {
  return errorResponse(failure.httpStatus, FAILURE_MESSAGES[failure.code], failure.code);
}

/** Truncated provider message for server logs only — never sent to clients. */
function providerLogMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  return raw.replace(/\s+/g, " ").slice(0, 300);
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  // ── Authentication gate ───────────────────────────────
  // Ingredient analysis costs real AI spend, so only verified signed-in
  // users reach the model. The Bearer token is verified server-side
  // against Supabase Auth; ownership/data isolation stays with RLS.
  const auth = await authenticateRequest(req);
  if (!auth.ok) {
    return errorResponse(auth.status, "Sign in to analyze ingredients.", "unauthorized");
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("[analyze-ingredients] GEMINI_API_KEY is not configured");
    return errorResponse(
      503,
      "Ingredient analysis isn't set up on the server yet. Please try again later.",
      "not-configured",
    );
  }

  // ── Image validation ──────────────────────────────────────
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return errorResponse(400, "Please send the photo as a multipart upload.", "bad-request");
  }

  const file = form.get("image");
  if (!(file instanceof File)) {
    return errorResponse(400, "No photo was attached. Please try again.", "missing-image");
  }
  const type = (file.type || "").toLowerCase();
  if (!ACCEPTED_TYPES.includes(type as (typeof ACCEPTED_TYPES)[number])) {
    return errorResponse(400, "That file isn't a supported photo. JPEG, PNG or WebP please.", "bad-type");
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return errorResponse(400, "That photo is too large. Please try a smaller one.", "too-large");
  }
  if (file.size < 512) {
    return errorResponse(400, "That photo looks empty. Please try again.", "bad-type");
  }

  // ── Gemini call (retry + one model fallback) ───────────────
  const bytes = new Uint8Array(await file.arrayBuffer());
  const imagePart = {
    inlineData: { mimeType: type, data: Buffer.from(bytes).toString("base64") },
  };
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { timeout: ATTEMPT_TIMEOUT_MS, retryOptions: RETRY_OPTIONS },
  });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const models = [PRIMARY_MODEL, FALLBACK_MODEL];
    let lastFailure: ProviderFailure | null = null;

    for (let i = 0; i < models.length; i += 1) {
      const model = models[i]!;
      try {
        const response = await ai.models.generateContent({
          model,
          contents: [{ role: "user", parts: [imagePart, { text: VISION_PROMPT }] }],
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: "object",
              properties: {
                ingredients: { type: "array", items: { type: "string" } },
              },
              required: ["ingredients"],
            },
            temperature: 0.1,
            abortSignal: controller.signal,
          },
        });

        const parsed = geminiResultSchema.safeParse(safeJson(response.text ?? ""));
        if (!parsed.success) {
          console.error("[analyze-ingredients] invalid Gemini JSON", { model });
          return errorResponse(502, ANALYSIS_FAILED, "invalid-response");
        }

        // An empty list is a valid answer ("nothing recognizable"), not an error.
        console.info("[analyze-ingredients] analyzed", {
          model,
          count: parsed.data.ingredients.length,
        });
        return NextResponse.json({ ingredients: parsed.data.ingredients });
      } catch (err) {
        const failure = classifyProviderError(err, controller.signal.aborted);
        lastFailure = failure;
        console.error("[analyze-ingredients] Gemini call failed", {
          model,
          attempt: i + 1,
          code: failure.code,
          providerStatus: failure.httpStatus,
          message: providerLogMessage(err),
        });

        // Only capacity/transient failures justify trying the other model;
        // bad credentials, quota and safety refusals stop immediately.
        const tryNextModel =
          failure.code === "provider-unavailable" &&
          !controller.signal.aborted &&
          i < models.length - 1;
        if (!tryNextModel) return providerErrorResponse(failure);
      }
    }

    return providerErrorResponse(
      lastFailure ?? { httpStatus: 503, code: "provider-unavailable", retryable: true },
    );
  } finally {
    clearTimeout(timer);
  }
}

function safeJson(raw: string): unknown {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  const slice = start !== -1 && end > start ? raw.slice(start, end + 1) : raw;
  try {
    return JSON.parse(slice) as unknown;
  } catch {
    return null;
  }
}
