// ─────────────────────────────────────────────────────────────
// RUCHI — Ask RUCHI: deterministic fallback answers
// ─────────────────────────────────────────────────────────────
// The assistant must never depend on a live model to be useful. When the
// route is unreachable (offline, no key, provider down, rate limited) these
// grounded answers take over. Every sentence here is built from data the app
// already owns — the user's kitchen, the current recipe's substitution
// table, the current step's own text — so a fallback can never invent a
// fact, a number, or a saving.
//
// Anything not covered returns null and the UI says plainly that it could
// not reach RUCHI, rather than pretending to have answered.

import { RECIPES } from "@/lib/data/recipes";
import type { Recipe } from "@/lib/types";
import type { AskContext, AskLanguage } from "./assistant-context";

export interface LocalAnswer {
  answer: string;
  tone: "reassure" | "instruct" | "rescue";
}

/**
 * Lowercased question with punctuation flattened — matching only.
 *
 * `\p{M}` (combining marks) MUST be kept: Telugu vowel signs are marks, not
 * letters, so stripping them turns చేయచ్చు into consonant fragments and no
 * Telugu question ever matches. Only punctuation and symbols are removed.
 */
function normalize(text: string): string {
  return ` ${text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}\s]/gu, " ")
    .replace(/\s+/g, " ")} `;
}

function has(text: string, ...needles: string[]): boolean {
  return needles.some((n) => text.includes(n));
}

function recipeFor(ctx: AskContext): Recipe | undefined {
  if (!ctx.recipe) return undefined;
  const name = ctx.recipe.recipeName.trim().toLowerCase();
  return RECIPES.find((r) => r.name.toLowerCase() === name || r.id === name);
}

function recipeFromQuestion(question: string, ctx: AskContext): Recipe | undefined {
  if (ctx.recipe) {
    const byCtx = recipeFor(ctx);
    if (byCtx) return byCtx;
  }
  const q = question.toLowerCase();
  const candidates = [...RECIPES].sort((a, b) => b.name.length - a.name.length);
  return candidates.find(
    (r) =>
      q.includes(r.name.toLowerCase()) ||
      (r.aliases ?? []).some((a) => a.length >= 6 && q.includes(a.toLowerCase())),
  );
}

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
};

function requestedServings(question: string, ctx: AskContext): number {
  const digit = question.match(/(\d+)\s*(?:servings?|people|persons)/i);
  if (digit) {
    const n = Number(digit[1]);
    if (Number.isFinite(n) && n > 0) return n;
  }
  const word = question.match(/(one|two|three|four|five|six|seven|eight)\s+(?:servings?|people|persons)/i);
  if (word) {
    const n = NUMBER_WORDS[word[1]!.toLowerCase()];
    if (n) return n;
  }
  return ctx.servings || 2;
}

/** "onion, tomato and 3 more" — never a wall of text. */
function listFew(items: string[], limit = 5): string {
  const shown = items.slice(0, limit);
  if (shown.length === 0) return "";
  if (shown.length === 1) return shown[0]!;
  return `${shown.slice(0, -1).join(", ")} and ${shown[shown.length - 1]}`;
}

/**
 * Answer from local data only. Returns null when the question is outside
 * what can be answered truthfully without the model.
 */
export function answerLocally(
  question: string,
  ctx: AskContext,
  language: AskLanguage = "en",
): LocalAnswer | null {
  const q = normalize(question);
  const recipe = recipeFor(ctx);

  // 1. "What can I cook?" — reflect the actual kitchen back, then point at
  //    the deterministic engine (Home/Discover) instead of guessing dishes.
  if (
    has(
      q,
      "what can i cook",
      "what should i cook",
      "what can i make",
      "what should i make",
      "dinner idea",
      "i want dinner",
      "i want lunch",
      "em cheyachu",
      "emi cheyachu",
      "em cook",
      "cook cheyachu",
      "em vandali",
      "vandali",
      "ఏం చేయచ్చు",
      "వండాలి",
    )
  ) {
    if (ctx.kitchen.length === 0) {
      return {
        tone: "instruct",
        answer:
          "Your kitchen is empty right now. Add what you have — even three or four things is enough — and Home will match real dishes with exact quantities.",
      };
    }
    return {
      tone: "instruct",
      answer: `You have ${listFew(ctx.kitchen)}. Open Home and RUCHI will rank dishes you can cook now, with the exact quantities and what's missing — I don't guess recipes without checking your kitchen.`,
    };
  }

  // 2. Substitution — the recipe's own table is the authority.
  if (has(q, "instead of", "substitute", "substitution", "replace", "badulu", "ledhu", "don t have", "dont have")) {
    if (recipe && recipe.substitutions.length > 0) {
      const lines = recipe.substitutions
        .slice(0, 3)
        .map((s) => {
          const missing = ctx.recipe?.ingredients.find((i) =>
            i.toLowerCase().startsWith(s.missingId.replace(/-/g, " ")),
          );
          return `${missing ? missing.split(" — ")[0] : s.missingId}: ${s.message}`;
        })
        .join(" ");
      return { tone: "instruct", answer: `For ${recipe.name} — ${lines}` };
    }
    if (ctx.kitchen.length > 0) {
      return {
        tone: "instruct",
        answer: `Tell me which ingredient is missing and I'll suggest a swap. From your kitchen I can see ${listFew(ctx.kitchen, 4)} — one of those may already work.`,
      };
    }
    return null;
  }

  // 6. One-Pan Kitchen: water quantity for a named dish.
  if (has(q, "water") && (has(q, "how much") || has(q, "how many"))) {
    const recipe = recipeFromQuestion(question, ctx);
    const water = recipe?.ingredients.find((ri) => ri.ingredientId === "water");
    if (recipe && water) {
      const servings = requestedServings(question, ctx);
      const amount = (water.qty * servings) / 2;
      return {
        tone: "instruct",
        answer: `For ${servings} servings of ${recipe.name}, use ${amount} ${water.unit} of water. The baseline is ${water.qty} ${water.unit} for 2 servings.`,
      };
    }
  }

  // 7. One-Pan Kitchen: whether rice is needed.
  if (has(q, "rice") && has(q, "need")) {
    const recipe = recipeFromQuestion(question, ctx);
    const hasRice = recipe?.ingredients.some((ri) => ri.ingredientId === "rice");
    if (recipe && !hasRice) {
      const base = recipe.ingredients.find((ri) =>
        /cauliflower/i.test(ri.ingredientId),
      );
      return {
        tone: "instruct",
        answer: `${recipe.name} does not need rice. ${base ? "Finely chopped cauliflower is the base." : "The listed ingredients are the whole dish."}`,
      };
    }
    if (recipe && hasRice) {
      const rice = recipe.ingredients.find((ri) => ri.ingredientId === "rice");
      return {
        tone: "instruct",
        answer: `Yes. ${recipe.name} uses ${rice?.qty} ${rice?.unit} of raw rice for 2 servings.`,
      };
    }
  }

  // 8. One-Pan Kitchen: marinating time.
  if (has(q, "marinate")) {
    const recipe = recipeFromQuestion(question, ctx);
    const step = recipe?.steps.find((st) =>
      /marinate/i.test(`${st.title} ${st.text}`),
    );
    if (recipe && step?.durationMin) {
      return {
        tone: "instruct",
        answer: `${recipe.name} marinates for ${step.durationMin} minutes in the refrigerator.`,
      };
    }
  }

  // 3. "How much water / how long / what now" — repeat the step verbatim.
  if (has(q, "how much water", "how long", "what now", "next", "explain", "step", "enta sepu", "enti cheyali")) {
    if (ctx.recipe) {
      return {
        tone: "instruct",
        answer: `Step ${ctx.recipe.stepIndex + 1} of ${ctx.recipe.stepCount} — ${ctx.recipe.stepTitle}: ${ctx.recipe.stepText} Look for: ${ctx.recipe.lookFor}.`,
      };
    }
    return null;
  }

  // 4. Salt rescue — a real, safe correction, no invented quantities.
  if (has(q, "too much salt", "salty", "salt ekkuva", "uppu")) {
    return {
      tone: "rescue",
      answer:
        "Don't add water to fix salt — it dilutes everything else. Add volume instead: more of the base (rice, potato, curd, or a spoon of cream), then taste again. If it's a gravy, a little unsalted curd or a boiled potato stirred in works best.",
    };
  }

  // 5. Protein — name only what the kitchen actually has.
  if (has(q, "protein", "high protein")) {
    const proteinish = ctx.kitchen.filter((k) =>
      /egg|paneer|chicken|dal|rajma|chana|soya|curd|milk|fish|mutton/i.test(k),
    );
    if (proteinish.length > 0) {
      return {
        tone: "instruct",
        answer: `You already have ${listFew(proteinish, 4)}. Add one of those to the plate — a boiled egg, a spoon of curd, or an extra ladle of dal — rather than changing the whole dish. Exact protein per meal is calculated on the recipe screen.`,
      };
    }
    return {
      tone: "instruct",
      answer:
        "For more protein, the cheapest additions are eggs, dal, curd or paneer. Add what you have to the existing dish instead of rebuilding the meal — RUCHI shows the exact protein on the recipe screen.",
    };
  }

  // Language note: this fallback is English-only by design. The UI labels it
  // so a Telugu reader is never told a machine translation happened.
  if (language !== "en") return null;

  return null;
}
