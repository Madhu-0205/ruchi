// ─────────────────────────────────────────────────────────────
// RUCHI — AI layer public surface
// ─────────────────────────────────────────────────────────────
// The app imports AI ONLY from here. Vision is a server-backed Gemini call
// (/api/analyze-ingredients) with no client-side keys; recommendation
// ranking and the cooking assistant are deterministic-only today and keep
// their provider-agnostic contracts (they resolve null → curated fallbacks)
// so a backend can be added later without touching feature code.

"use client";

import { GeminiIngredientVisionService } from "./vision";
import { visionDebug, getLastVisionFallback } from "./observability";
import { parseAskReply } from "./schemas";
import { detectLanguage, sanitizeQuestion } from "./assistant-context";
import { getSupabase } from "@/lib/auth/supabase";
import type {
  IngredientVisionService,
  MealRecommendationService,
  CookingAssistantService,
  CookingAssistantContext,
  CookingAssistantReply,
} from "./types";

export type {
  IngredientVisionService,
  MealRecommendationService,
  CookingAssistantService,
  VisionRequest,
  VisionAnalysis,
  VisionIngredient,
  RecommendationContext,
  RecommendationPick,
  CookingAssistantContext,
  CookingAssistantReply,
} from "./types";

export { prepareImageForVision, ACCEPTED_IMAGE_TYPES } from "./image";
export type { ImagePrepResult } from "./image";

// ── Service singletons (client-side) ────────────────────────

let visionService: IngredientVisionService | null = null;

/**
 * Vision: Gemini via the server route. On any failure (server unconfigured,
 * network error, nothing detected) the chain stops and the caller shows the
 * premium manual "I have…" flow. No popup, no client keys, no masking.
 */
export function getVisionService(): IngredientVisionService {
  if (!visionService) {
    const gemini = new GeminiIngredientVisionService();
    visionService = {
      isAvailable: async () => gemini.isAvailable(),
      detectIngredients: async (req) => {
        visionDebug("stage=gemini-start");
        const result = await gemini.detectIngredients(req);
        if (result && result.ingredients.length > 0) {
          visionDebug("stage=gemini-success", { accepted: result.ingredients.length });
          return result;
        }
        // The service already recorded a fine-grained reason (network /
        // auth-required / server-error / no-ingredients-detected /
        // provider-error) via recordVisionFallback. Do NOT overwrite it here —
        // the scan screen reads it to pick an honest message.
        visionDebug("stage=gemini-fallback", {
          reason: getLastVisionFallback() ?? "unknown",
        });
        return result;
      },
    };
  }
  return visionService;
}

/**
 * Deterministic-only re-rank stub. The contract stays provider-agnostic;
 * today there is no server re-ranking backend, so this always yields null
 * and Home renders the deterministic engine's ranking (source of truth).
 */
class DeterministicMealRecommendationService implements MealRecommendationService {
  async isAvailable(): Promise<boolean> {
    return false;
  }
  async rankRecommendations(): Promise<null> {
    return null;
  }
}

/**
 * Ask RUCHI — the real assistant, via /api/ask-ruchi.
 *
 * The route is part of every deployment, so the client always tries; whether
 * the server has a model key is discovered at call time (503 → null). A null
 * answer is a CONTRACT, not an error: every caller has a deterministic
 * fallback (curated step help, or `answerLocally` in the sheet). Nothing is
 * ever faked on the model's behalf.
 */
class GeminiCookingAssistantService implements CookingAssistantService {
  async isAvailable(): Promise<boolean> {
    // Node/test environments have no app origin to call; the browser always
    // has one. Server capability is decided by the route itself.
    return typeof window !== "undefined";
  }

  async answer(ctx: CookingAssistantContext): Promise<CookingAssistantReply | null> {
    if (typeof window === "undefined") return null;

    const question = sanitizeQuestion(ctx.question ?? "");
    if (!question) return null;
    const language = ctx.language ?? detectLanguage(question);

    const recipe =
      ctx.recipeName && ctx.stepText
        ? {
            recipeName: ctx.recipeName,
            stepIndex: ctx.stepIndex ?? 0,
            stepCount: ctx.stepCount ?? 1,
            stepTitle: ctx.stepTitle ?? "",
            stepText: ctx.stepText,
            ...(ctx.heat ? { heat: ctx.heat } : {}),
            ...(typeof ctx.durationMin === "number" ? { durationMin: ctx.durationMin } : {}),
            lookFor: ctx.lookFor ?? "",
            ingredients: ctx.ingredients ?? [],
          }
        : undefined;

    try {
      // Same server-side auth as the vision route: the route verifies the
      // session before spending quota. A signed-out caller gets 401 and the
      // sheet falls back to local answers.
      const token = (await getSupabase()?.auth.getSession())?.data.session?.access_token ?? null;

      const res = await fetch("/api/ask-ruchi", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          question,
          language,
          context: {
            kitchen: ctx.kitchen ?? [],
            servings: ctx.servings ?? 2,
            budget: ctx.budget ?? 0,
            diet: ctx.diet ?? "",
            allergies: ctx.allergies ?? [],
            skill: ctx.skill ?? "",
            ...(recipe ? { recipe } : {}),
          },
        }),
      });

      if (!res.ok) return null;

      const reply = parseAskReply(await res.json().catch(() => null));
      if (!reply) return null;

      return { answer: reply.answer, tone: reply.tone, followUps: reply.followUps };
    } catch {
      // Network failure, aborted request, malformed JSON — all the same
      // contract: no answer, caller falls back honestly.
      return null;
    }
  }
}

let recommendationService: MealRecommendationService | null = null;
let assistantService: CookingAssistantService | null = null;

export function getRecommendationService(): MealRecommendationService {
  if (!recommendationService) {
    recommendationService = new DeterministicMealRecommendationService();
  }
  return recommendationService;
}

export function getAssistantService(): CookingAssistantService {
  if (!assistantService) assistantService = new GeminiCookingAssistantService();
  return assistantService;
}

/**
 * True when a text-AI request can be attempted from this environment. The
 * server still decides capability per request (it answers 503 when the key
 * is absent); this only answers "is there a route to call", so Cooking Mode
 * stops gating its help behind a flag that could never become true.
 */
export function aiConfigured(): boolean {
  return typeof window !== "undefined";
}
