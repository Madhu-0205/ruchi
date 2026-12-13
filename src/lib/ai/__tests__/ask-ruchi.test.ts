// ─────────────────────────────────────────────────────────────
// RUCHI — Ask RUCHI regression tests
// ─────────────────────────────────────────────────────────────
// The assistant is a trust surface: it must classify language honestly,
// send only whitelisted context, reject malformed model output, bound spend,
// and fall back to facts the app owns. Each rule below is a product rule,
// not an implementation detail.

import { describe, expect, it } from "vitest";
import {
  MAX_KITCHEN_ITEMS,
  MAX_QUESTION_CHARS,
  buildAskContext,
  detectLanguage,
  quickActionsFor,
  sanitizeQuestion,
} from "@/lib/ai/assistant-context";
import { parseAskReply } from "@/lib/ai/schemas";
import { createRateLimiter } from "@/lib/ai/rate-limit";
import { answerLocally } from "@/lib/ai/assistant-fallback";
import { getAssistantService } from "@/lib/ai";
import { RECIPES } from "@/lib/data/recipes";

// ── Language ────────────────────────────────────────────────

describe("ask-ruchi: language detection", () => {
  it("detects Telugu script", () => {
    expect(detectLanguage("ఇంట్లో ఏం ఉంది?")).toBe("te");
  });

  it("detects Roman Telugu, including code-mixed questions", () => {
    expect(detectLanguage("intlo eggs unnayi, what can I cook?")).toBe("te-latin");
    expect(detectLanguage("Tomato ledhu, em cheyali?")).toBe("te-latin");
  });

  it("does not flip ordinary English to Telugu", () => {
    expect(detectLanguage("What can I cook with eggs and rice?")).toBe("en");
    expect(detectLanguage("How much water should I add now?")).toBe("en");
    // "em" alone as a substring must not match inside a word.
    expect(detectLanguage("Remember the tempering step")).toBe("en");
  });
});

// ── Question hygiene ────────────────────────────────────────

describe("ask-ruchi: question sanitising", () => {
  it("strips control characters and collapses whitespace", () => {
    expect(sanitizeQuestion("  how\tmuch\n\nwater  ")).toBe("how much water");
    expect(sanitizeQuestion("a\u0000b")).toBe("a b");
  });

  it("bounds the question length", () => {
    const long = "x".repeat(MAX_QUESTION_CHARS + 200);
    expect(sanitizeQuestion(long)).toHaveLength(MAX_QUESTION_CHARS);
  });

  it("returns empty for substance-free input", () => {
    expect(sanitizeQuestion("   \n\t ")).toBe("");
  });
});

// ── Context is a whitelist ──────────────────────────────────

describe("ask-ruchi: context assembly", () => {
  const base = {
    kitchenNames: ["Rice", "rice", "Egg", "  ", "Onion"],
    servings: 2,
    budget: 100,
    diet: "eggetarian",
    allergies: ["peanut"],
    skill: "beginner",
  };

  it("dedupes case-insensitively, drops blanks, keeps order", () => {
    const ctx = buildAskContext(base);
    expect(ctx.kitchen).toEqual(["Rice", "Egg", "Onion"]);
  });

  it("caps kitchen items", () => {
    const many = Array.from({ length: 40 }, (_, i) => `item-${i}`);
    const ctx = buildAskContext({ ...base, kitchenNames: many });
    expect(ctx.kitchen).toHaveLength(MAX_KITCHEN_ITEMS);
  });

  it("clamps servings and budget into a sane range", () => {
    expect(buildAskContext({ ...base, servings: 0 }).servings).toBe(1);
    expect(buildAskContext({ ...base, servings: 99 }).servings).toBe(12);
    expect(buildAskContext({ ...base, servings: Number.NaN }).servings).toBe(2);
    expect(buildAskContext({ ...base, budget: -50 }).budget).toBe(0);
  });

  it("omits the recipe key entirely when there is no step context", () => {
    expect("recipe" in buildAskContext(base)).toBe(false);
  });

  it("carries nothing beyond the whitelist", () => {
    const ctx = buildAskContext(base) as unknown as Record<string, unknown>;
    expect(Object.keys(ctx).sort()).toEqual(
      ["allergies", "budget", "diet", "kitchen", "servings", "skill"].sort(),
    );
  });
});

// ── Quick actions ───────────────────────────────────────────

describe("ask-ruchi: quick actions", () => {
  it("returns unique ids and a prompt per chip in every language", () => {
    for (const lang of ["en", "te", "te-latin"] as const) {
      const actions = quickActionsFor(lang);
      expect(actions.length).toBeGreaterThan(0);
      expect(new Set(actions.map((a) => a.id)).size).toBe(actions.length);
      for (const a of actions) expect(a.prompt.trim().length).toBeGreaterThan(0);
    }
  });

  it("returns a copy, not shared state", () => {
    const a = quickActionsFor("en");
    a[0]!.label = "mutated";
    expect(quickActionsFor("en")[0]!.label).not.toBe("mutated");
  });
});

// ── Model output is untrusted ───────────────────────────────

describe("ask-ruchi: reply validation", () => {
  it("accepts a decoded object and normalises extra follow-ups", () => {
    const reply = parseAskReply({
      answer: "Add the onions and stir.",
      tone: "instruct",
      followUps: ["a", "b", "c", "d", "e"],
    });
    expect(reply?.answer).toBe("Add the onions and stir.");
    expect(reply?.followUps).toEqual(["a", "b", "c"]);
  });

  it("accepts fenced JSON text", () => {
    const raw = 'Here you go:\n```json\n{"answer":"Lower the heat.","tone":"rescue"}\n```';
    expect(parseAskReply(raw)?.tone).toBe("rescue");
  });

  it("rejects empty answers, bad tones and non-objects", () => {
    expect(parseAskReply({ answer: "" })).toBeNull();
    expect(parseAskReply({ answer: "x", tone: "shouty" })).toBeNull();
    expect(parseAskReply(null)).toBeNull();
    expect(parseAskReply("not json")).toBeNull();
  });

  it("defaults the tone when the model omits it", () => {
    expect(parseAskReply({ answer: "Taste it." })?.tone).toBe("instruct");
  });
});

// ── Spend is bounded ────────────────────────────────────────

describe("ask-ruchi: rate limiter", () => {
  it("allows up to the limit, then blocks with a retry hint", () => {
    const limiter = createRateLimiter({ windowMs: 1_000, max: 2 });
    expect(limiter.check("u", 0).allowed).toBe(true);
    expect(limiter.check("u", 1).allowed).toBe(true);
    const blocked = limiter.check("u", 2);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterMs).toBe(998);
  });

  it("reopens once the window has passed", () => {
    const limiter = createRateLimiter({ windowMs: 1_000, max: 1 });
    expect(limiter.check("u", 0).allowed).toBe(true);
    expect(limiter.check("u", 500).allowed).toBe(false);
    expect(limiter.check("u", 1_001).allowed).toBe(true);
  });

  it("isolates callers", () => {
    const limiter = createRateLimiter({ windowMs: 1_000, max: 1 });
    expect(limiter.check("a", 0).allowed).toBe(true);
    expect(limiter.check("b", 0).allowed).toBe(true);
    expect(limiter.check("a", 0).allowed).toBe(false);
  });

  it("evicts the oldest key past maxKeys", () => {
    const limiter = createRateLimiter({ windowMs: 1_000, max: 5, maxKeys: 2 });
    limiter.check("a", 0);
    limiter.check("b", 0);
    limiter.check("c", 0);
    expect(limiter.size()).toBe(2);
  });
});

// ── Deterministic fallback is grounded, never inventive ─────

describe("ask-ruchi: local fallback", () => {
  const ctx = buildAskContext({
    kitchenNames: ["Rice", "Egg", "Tomato", "Curd"],
    servings: 2,
    budget: 100,
    diet: "eggetarian",
    allergies: [],
    skill: "beginner",
  });

  it("answers 'what can I cook' from the real kitchen only", () => {
    const answer = answerLocally("What can I cook right now?", ctx, "en");
    expect(answer).not.toBeNull();
    expect(answer!.answer).toContain("Rice");
    expect(answer!.answer).toContain("Curd");
    // It points at the deterministic engine instead of inventing dishes.
    expect(answer!.answer.toLowerCase()).toContain("home");
  });

  it("answers the brief's real-world phrasings instead of failing", () => {
    // Scenario A: a sentence, not a question keyword.
    const dinner = answerLocally(
      "I have eggs, cooked rice and onions. I want dinner for two people under ₹100.",
      ctx,
      "en",
    );
    expect(dinner).not.toBeNull();
    expect(dinner!.answer).toContain("Rice");

    // Scenario C: Roman Telugu with "cook" between the words.
    const roman = answerLocally(
      "Intlo rice, eggs, onion unnayi. Iddariki em cook cheyachu?",
      ctx,
      "te-latin",
    );
    expect(roman).not.toBeNull();
    expect(roman!.answer).toContain("Rice");

    // Scenario C: Telugu script "what should we cook today?".
    const telugu = answerLocally("ఈ రోజు ఏమి వండాలి?", ctx, "te");
    expect(telugu).not.toBeNull();
    expect(telugu!.answer).toContain("Rice");
  });

  it("says the kitchen is empty rather than inventing ingredients", () => {
    const empty = buildAskContext({ ...ctx, kitchenNames: [] });
    const answer = answerLocally("What can I cook?", empty, "en");
    expect(answer!.answer.toLowerCase()).toContain("empty");
  });

  it("uses the recipe's own substitution table when a step is open", () => {
    const recipe = RECIPES.find((r) => r.substitutions.length > 0);
    expect(recipe).toBeDefined();
    const withStep = buildAskContext({
      kitchenNames: ["Rice", "Egg"],
      servings: 2,
      budget: 100,
      diet: "eggetarian",
      allergies: [],
      skill: "beginner",
      recipe: {
        recipeName: recipe!.name,
        stepIndex: 0,
        stepCount: recipe!.steps.length,
        stepTitle: recipe!.steps[0]!.title,
        stepText: recipe!.steps[0]!.text,
        lookFor: recipe!.steps[0]!.lookFor,
        ingredients: [],
      },
    });
    const answer = answerLocally("I don't have the main ingredient, what instead?", withStep, "en");
    expect(answer).not.toBeNull();
    expect(answer!.answer).toContain(recipe!.name);
  });

  it("repeats the actual step for 'what now' questions", () => {
    const withStep = buildAskContext({
      kitchenNames: [],
      servings: 2,
      budget: 0,
      diet: "",
      allergies: [],
      skill: "",
      recipe: {
        recipeName: "Test dish",
        stepIndex: 2,
        stepCount: 5,
        stepTitle: "Simmer",
        stepText: "Simmer for 6 minutes.",
        lookFor: "bubbles at the edges",
        ingredients: [],
      },
    });
    const answer = answerLocally("What now?", withStep, "en");
    expect(answer!.answer).toContain("Step 3 of 5");
    expect(answer!.answer).toContain("Simmer for 6 minutes.");
  });

  it("gives a safe salt correction without invented quantities", () => {
    const answer = answerLocally("I added too much salt, what do I do?", ctx, "en");
    expect(answer?.tone).toBe("rescue");
    expect(answer!.answer.toLowerCase()).not.toMatch(/₹\s*\d/);
  });

  it("names only protein the kitchen actually has", () => {
    const answer = answerLocally("How do I make this high protein?", ctx, "en");
    expect(answer!.answer).toContain("Egg");
  });

  it("returns null instead of guessing on unrelated questions", () => {
    expect(answerLocally("What's the weather in Hyderabad?", ctx, "en")).toBeNull();
    // A real Telugu question still reaches the deterministic kitchen answer
    // (driven from the product's own chip, so the two can never drift).
    const tePrompt = quickActionsFor("te")[0]!.prompt;
    expect(answerLocally(tePrompt, buildAskContext({ ...ctx, kitchenNames: [] }), "te")).not.toBeNull();
    // ...but an English question labelled Telugu is not faked in Telugu.
    expect(answerLocally("What's the weather?", ctx, "te")).toBeNull();
  });
});

// ── Service contract ────────────────────────────────────────

describe("ask-ruchi: service never throws", () => {
  it("resolves null when there is no app origin to call", async () => {
    const assistant = getAssistantService();
    await expect(assistant.answer({ question: "How much water?" })).resolves.toBeNull();
  });

  it("resolves null for a blank question without a network call", async () => {
    const assistant = getAssistantService();
    await expect(assistant.answer({ question: "   " })).resolves.toBeNull();
  });
});
