"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { pickAndNote } from "@/lib/content";
import {
  ArrowLeft,
  CircleHelp,
  Flame,
  ListChecks,
  Mic,
  Pause,
  Play,
  Timer,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useScreen } from "@/lib/store/screens";
import { useBackClose } from "@/lib/nav/overlay";
import { useFocusTrap } from "@/lib/nav/focus-trap";
import { allergyPreferenceState } from "@/lib/food/allergens";
import { useRuchi, computeStreak } from "@/lib/store";
import { useHousehold } from "@/lib/store/household";
import { scaleStepTextForRecipe } from "@/lib/engine/units";
import { getRecipe } from "@/lib/data/recipes";
import { evaluateCooking, substitutionAllowed } from "@/lib/food/recommendation-policy";
import { findIngredient } from "@/lib/data/ingredients";
import { getHelp } from "@/lib/data/help";
import { getAssistantService, aiConfigured } from "@/lib/ai";
import { track } from "@/lib/engine/analytics";
import {
  computeCookedMealTotals,
  computeCostBreakdown,
  computeNutritionBreakdown,
} from "@/lib/engine/nutrition";
import { partialEstimateNotice, recipePartialEvidence } from "@/lib/food/partial-data";
import { COMPLETION_EXIT_LABEL, createCompletionGuard, exitOutcome } from "@/lib/engine/cooking-session";
import {
  initialCookingStep,
  nextCookingStep,
  previousCookingStep,
} from "@/lib/engine/cooking-navigation";
import { GENERIC_QUESTIONS, fallbackAnswer } from "@/lib/engine/help-fallback";
import {
  minutesToDinner,
  MADE_IT_HEADLINE,
  DIDNT_ORDER_LINE,
  stepCheer,
  milestoneLine,
  reassuranceLine,
  completionEcho,
  mealNumberLine,
  completionStreakLine,
  defensibleSavings,
} from "@/lib/personality";
import { RingProgress } from "@/components/ui";
import { Celebration } from "@/components/motion";
import { FoodVisual } from "@/components/FoodVisual";
import { StepInstruction } from "@/components/cooking/StepInstruction";
import { AllergyReviewSheet } from "@/components/cooking/AllergyReviewSheet";
import {
  adaptInstructionForPlan,
  buildCookingPlan,
  cookedPantryRequirements,
  sanitizeReplacements,
} from "@/lib/cooking/readiness";
import {
  clearCompletedCook,
  markCookCompleted,
  readCompletedCook,
  sameCookRoute,
} from "@/lib/cooking/completion-marker";
import { stepTransition, EASE } from "@/lib/motion";
import type { AiHelpAnswer } from "@/lib/data/schemas";
import type { Recipe, RecipeStep } from "@/lib/types";
import {
  clearStoredTimer,
  readStoredTimer,
  restoredTimer,
  writeStoredTimer,
} from "@/lib/cooking/timer";
import { buildTimerAlert, timerAlerts, type TimerAlert } from "@/lib/cooking/timer-notification";

/** Module-level so the render purity rule sees a call, not a clock read. */
function currentStreak(): number {
  return computeStreak(useRuchi.getState().history, Date.now());
}

interface CountdownState {
  remaining: number | null;
  running: boolean;
  /** Stable deadline of the running timer (ms epoch), or null when not running. */
  endsAt: number | null;
}

/** Recipe-step alert for a persist key ("<recipeId>:<stepIndex>"). */
function timerAlertForKey(key: string | undefined, deadline: number): TimerAlert | null {
  if (!key) return null;
  const split = key.lastIndexOf(":");
  if (split <= 0) return null;
  const recipe = getRecipe(key.slice(0, split));
  const stepIndex = Number(key.slice(split + 1));
  if (!recipe || !Number.isInteger(stepIndex) || stepIndex < 0) return null;
  return buildTimerAlert({
    recipeId: recipe.id,
    recipeName: recipe.name,
    stepIndex,
    stepCount: recipe.steps.length,
    deadline,
  });
}

function useCountdown(minutes?: number, persistKey?: string) {
  const total = (minutes ?? 0) * 60;
  // A reload restores BOTH pieces of state: the seconds left and whether the
  // timer was running. A running timer is recomputed from its stored deadline
  // (not the stored seconds), so the time the tab was closed counts. A paused
  // timer restores its remainder and stays paused.
  const [timer, setTimer] = useState<CountdownState>(() => {
    const stored = readStoredTimer(persistKey);
    const restored = restoredTimer(stored, minutes, Date.now());
    const endsAt = restored.running
      ? (stored?.endsAt ?? Date.now() + (restored.remaining ?? 0) * 1000)
      : null;
    return { remaining: restored.remaining, running: restored.running, endsAt };
  });
  const { remaining, running, endsAt } = timer;

  // Re-arm the timer-end alert once on mount when a running timer was
  // restored. A reload creates a new page, so the alert must be scheduled
  // again. Never prompts here: the prompt belongs to the Start gesture.
  // Cancels on unmount (cook exit).
  useEffect(() => {
    if (!persistKey) return;
    const stored = readStoredTimer(persistKey);
    const restored = restoredTimer(stored, minutes, Date.now());
    if (restored.running && stored?.endsAt) {
      const alert = timerAlertForKey(persistKey, stored.endsAt);
      if (alert) void timerAlerts.arm(alert, { prompt: false });
    }
    return () => {
      timerAlerts.cancel();
    };
    // Mount/unmount only: a remount restores the timer once from storage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Step change → fresh timer, unless this exact step left a timer behind
  // before a reload. The hook lives across steps (it sits in the parent, so
  // nothing remounts when the step advances) — without this sync the next
  // step would inherit the PREVIOUS step's remaining time and lie about its
  // own. The first render has no recipe yet, so the restore must happen here
  // (when the persist key arrives), not only in the state initialiser. We
  // perform it inside a single effect to keep the render phase purely
  // synchronous and free of impure calls like `Date.now()`.
  const restoredKey = useRef(persistKey);
  useEffect(() => {
    if (restoredKey.current === persistKey) return;
    restoredKey.current = persistKey;
    timerAlerts.cancel();
    // The hook lives across steps, so a new step must read its own stored
    // timer. This is the one intentional state sync per step.
    const stored = readStoredTimer(persistKey);
    const next = restoredTimer(stored, minutes, Date.now());
    const nextEndsAt = next.running
      ? (stored?.endsAt ?? Date.now() + (next.remaining ?? 0) * 1000)
      : null;
    setTimer({ remaining: next.remaining, running: next.running, endsAt: nextEndsAt });
    if (next.running && nextEndsAt !== null) {
      const alert = timerAlertForKey(persistKey, nextEndsAt);
      if (alert) void timerAlerts.arm(alert, { prompt: false });
    }
  }, [persistKey, minutes]);

  // Persist the timer for this step so a refresh (or a backgrounded tab that
  // iOS reloads) restores the remaining time instead of restarting the step.
  useEffect(() => {
    if (!persistKey) return;
    if (remaining === null || remaining <= 0) {
      clearStoredTimer(persistKey);
      return;
    }
    writeStoredTimer(persistKey, {
      remaining,
      // Keep the deadline stable: it is what the timer-end alert is armed for.
      endsAt: running ? (endsAt ?? Date.now() + remaining * 1000) : null,
    });
  }, [persistKey, remaining, running, endsAt]);

  useEffect(() => {
    if (!running) return;
    const iv = setInterval(() => {
      setTimer((t) => {
        if (!t.running || t.remaining === null) return t;
        if (t.remaining <= 1) {
          // Natural finish: the alert is already armed and must not be
          // cancelled here. Only a pause, reset or step change cancels it.
          return { ...t, remaining: 0, running: false, endsAt: null };
        }
        return { ...t, remaining: t.remaining - 1 };
      });
    }, 1000);
    return () => clearInterval(iv);
  }, [running]);

  return {
    remaining,
    running,
    total,
    start: () => {
      const nextRemaining = remaining === null || remaining === 0 ? total : remaining;
      const deadline = Date.now() + nextRemaining * 1000;
      setTimer({ remaining: nextRemaining, running: true, endsAt: deadline });
      // Ask for permission inside the click gesture, then arm the alert.
      // A newer Start or cancel() discards this arm if the timer is paused,
      // reset, left or restarted before the permission prompt is answered.
      const alert = timerAlertForKey(persistKey, deadline);
      if (alert) void timerAlerts.arm(alert);
    },
    pause: () => {
      timerAlerts.cancel();
      setTimer((t) => ({ ...t, running: false, endsAt: null }));
    },
    reset: () => {
      timerAlerts.cancel();
      setTimer({ remaining: total, running: false, endsAt: null });
    },
  };
}

export default function CookingMode() {
  const recipeId = useScreen((s) => s.recipeId);
  const routeServings = useScreen((s) => s.servings);
  const routeOptionalIds = useScreen((s) => s.optionalIds);
  const routeSubstitutions = useScreen((s) => s.substitutions);
  const screenBack = useScreen((s) => s.back);
  const go = useScreen((s) => s.go);
  const prefs = useRuchi((s) => s.prefs);

  // Exiting mid-recipe is a REAL paused session — the context engine may
  // offer a genuine "Resume cooking" later. Completed or step-0 exits
  // clear/park nothing (nothing meaningfully started).
  const back = (confirmedStop = false) => {
    if (!recipe) {
      screenBack();
      return;
    }
    // Exiting is never completion: preserve resumable progress, record
    // nothing. A confirmed Stop discards the saved cook instead.
    const outcome = exitOutcome(stepIndex, recipe.steps?.length ?? 0, confirmedStop);
    if (outcome.discard) {
      useRuchi.getState().clearPausedCooking();
    } else if (outcome.pause) {
      useRuchi.getState().pauseCookingSession(recipe.id, stepIndex, recipe.steps.length, servings);
    } else {
      useRuchi.getState().clearPausedCooking();
    }
    // Entered from a direct link (no internal previous destination): land on
    // the recipe detail instead of Home or a blank screen.
    if (!useScreen.getState().canBack()) {
      go("meal", {
        recipeId: recipe.id,
        servings,
        optionalIds,
        substitutions: routeSubstitutions,
        replace: true,
      });
      return;
    }
    screenBack();
  };

  const [stepIndex, setStepIndex] = useState(0);
  // Early "stop" is a deliberate, confirmed exit — never a completion.
  const [stopOpen, setStopOpen] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [allergyOpen, setAllergyOpen] = useState(false);
  // One idempotency token per cooking session, minted at mount — every
  // completion write (however many clicks) reuses it; the server
  // deduplicates. Consumed server-side once recorded.
  useEffect(() => {
    const screen = useScreen.getState();
    const currentId = screen.recipeId;
    const currentRecipe = currentId ? getRecipe(currentId) : undefined;
    const currentRoute = {
      recipeId: currentId,
      servings: screen.servings,
      optionalIds: screen.optionalIds ?? [],
      substitutions: screen.substitutions ?? {},
    };
    // A refresh on a just-finished cook must return to the recipe, never
    // reopen it as an active session or mint a second completion token.
    const completedMarker = readCompletedCook();
    if (completedMarker && sameCookRoute(completedMarker, currentRoute)) {
      clearCompletedCook();
      go("meal", {
        recipeId: currentId,
        servings: screen.servings,
        optionalIds: screen.optionalIds,
        substitutions: screen.substitutions,
        replace: true,
      });
      return;
    }
    clearCompletedCook();
    // A direct/deep-link entry must not mint a cooking session for a dish
    // whose allergy compatibility has not been established.
    if (
      currentRecipe &&
      evaluateCooking(currentRecipe, useRuchi.getState().prefs).allowed
    ) {
      useRuchi.getState().beginCookingSession();
    }
  }, [go]);
  const [completed, setCompleted] = useState(false);
  // Leaving a finished screen through SPA navigation clears the refresh
  // marker; a hard refresh never runs this cleanup, so the guard survives.
  useEffect(() => {
    if (!completed) return;
    return () => clearCompletedCook();
  }, [completed]);
  const [readAloud, setReadAloud] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const sessionToken = useRuchi((s) => s.cookingSessionToken);

  // Keep the screen awake while a step is on screen. The API is optional and
  // permission may be refused — that is silently fine, never blocking.
  useEffect(() => {
    type Sentinel = { release: () => Promise<void> };
    let sentinel: Sentinel | undefined;
    const request = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (kind: "screen") => Promise<Sentinel> };
        };
        if (document.visibilityState === "visible" && nav.wakeLock) {
          sentinel = await nav.wakeLock.request("screen");
        }
      } catch {
        sentinel = undefined;
      }
    };
    void request();
    const onVisible = () => {
      if (document.visibilityState === "visible") void request();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      void sentinel?.release().catch(() => undefined);
    };
  }, []);

  // Synchronous one-shot guard (not React state): rapid same-tick activations
  // must not both pass the check before a re-render commits.
  const completionGuardRef = useRef(createCompletionGuard());
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpBusy, setHelpBusy] = useState(false);
  const [aiHelp, setAiHelp] = useState<AiHelpAnswer | null>(null);
  // The portion chosen on the recipe detail screen is the portion cooked and
  // logged. Direct-to-cook entry points fall back to the saved preference,
  // never a silent single serving.
  const [servings, setServings] = useState(() => {
    const requested = routeServings ?? useRuchi.getState().prefs.defaultServings ?? 1;
    return [1, 2, 3, 4, 6].includes(requested) ? requested : 1;
  });
  const [streakAtDone, setStreakAtDone] = useState(0);
  // The real ordinal of THIS cook — server count when synced, else the
  // local record count. Both are real completion records; never fabricated.
  const [mealNumber, setMealNumber] = useState(1);
  // "I don't have this" — grounded substitution answer for the current step's
  // ingredients, sourced ONLY from the recipe's own substitution table and
  // the curated help library. No invented swaps, ever (Phase 14).
  const [subHelp, setSubHelp] = useState<string | null>(null);
  // Sparse confidence moment after completing a step (deterministic pick).
  const [cheer, setCheer] = useState<string | null>(null);
  // Completion echo — deterministic from total cook count, set once.
  const [echoLine, setEchoLine] = useState<string | null>(null);
  const reduceMotion = useReducedMotion();
  // Browser / Android Back dismisses the topmost sheet or dialog first.
  useBackClose(stopOpen, "cook-stop", () => setStopOpen(false));
  useBackClose(helpOpen, "cook-help", () => setHelpOpen(false));
  useBackClose(subHelp !== null, "cook-sub", () => setSubHelp(null));
  useBackClose(planOpen, "cook-plan", () => setPlanOpen(false));

  // Modal keyboard behaviour for the cooking sheets.
  const stopDialogRef = useRef<HTMLDivElement | null>(null);
  const subDialogRef = useRef<HTMLDivElement | null>(null);
  const helpDialogRef = useRef<HTMLDivElement | null>(null);
  const planDialogRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(stopOpen, stopDialogRef, { onEscape: () => setStopOpen(false) });
  useFocusTrap(subHelp !== null, subDialogRef, { onEscape: () => setSubHelp(null) });
  useFocusTrap(helpOpen, helpDialogRef, { onEscape: () => setHelpOpen(false) });
  useFocusTrap(planOpen, planDialogRef, { onEscape: () => setPlanOpen(false) });

  const recipe = recipeId ? getRecipe(recipeId) : undefined;
  const steps = recipe?.steps ?? [];
  const step: RecipeStep | undefined = steps[stepIndex];

  const optionalIds =
    routeOptionalIds ??
    recipe?.ingredients.filter((ri) => ri.optional).map((ri) => ri.ingredientId) ??
    [];
  const activePlan = recipe
    ? buildCookingPlan({
        recipe,
        servings,
        includedOptionalIds: optionalIds,
        selectedReplacements: routeSubstitutions,
        prefs,
      })
    : null;
  const requestedSwaps = routeSubstitutions ?? {};
  const validRequestedSwaps = recipe
    ? sanitizeReplacements(recipe, requestedSwaps, prefs)
    : {};
  const hasInvalidSwap = Object.entries(requestedSwaps).some(
    ([missingId, useId]) => validRequestedSwaps[missingId] !== useId,
  );

  const displayStepText = (text: string): string => {
    const scaled = recipe ? scaleStepTextForRecipe(text, recipe, servings) : text;
    return activePlan ? adaptInstructionForPlan(scaled, activePlan) : scaled;
  };
  // A stable string so speech restarts only when the spoken step changes.
  const stepSpeech =
    step && recipe
      ? `${displayStepText(step.title)}. ${displayStepText(step.text)} ${displayStepText(step.lookFor)}`
      : "";

  // Optional read-aloud. Telugu text gets a Telugu voice when the device has
  // one; otherwise the instruction is still spoken with the closest voice.
  useEffect(() => {
    if (
      !readAloud ||
      !step ||
      !stepSpeech ||
      typeof window === "undefined" ||
      !("speechSynthesis" in window)
    ) {
      return;
    }
    const utterance = new SpeechSynthesisUtterance(stepSpeech);
    utterance.lang = /[\u0C00-\u0C7F]/.test(step.text) ? "te-IN" : "en-IN";
    utterance.rate = 0.96;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
    return () => window.speechSynthesis.cancel();
  }, [readAloud, step, stepSpeech]);

  // Arriving with a paused session for THIS recipe resumes at the saved step;
  // anything else drops the stale pause. Done during render against the
  // *initial* step index (0) — React's adjust-state-when-props-change
  // pattern, no effect needed. `resumeKey` changes only on fresh mounts.
  const [prevResume, setPrevResume] = useState<string | null>(null);
  if (recipe && prevResume !== recipe.id) {
    setPrevResume(recipe.id);
    const paused = useRuchi.getState().pausedCooking;
    setStepIndex(initialCookingStep(recipe.id, paused, steps.length));
    if (
      paused &&
      paused.recipeId === recipe.id &&
      typeof paused.servings === "number" &&
      [1, 2, 3, 4, 6].includes(paused.servings) &&
      routeServings == null
    ) {
      setServings(paused.servings);
    }
    if (paused && paused.recipeId !== recipe.id) {
      useRuchi.getState().clearPausedCooking();
    }
  }

  // Per-step timer; resets when the step changes and survives a reload.
  const countdown = useCountdown(
    step?.durationMin,
    recipe && step ? `${recipe.id}:${stepIndex}` : undefined,
  );

  // A cook is resumable from the moment it moves past the first step, not
  // only when the user taps Exit. A refresh, an app kill or an incoming call
  // therefore keeps the step (and, above, the timer) instead of sending the
  // cook back to Home with nothing to return to.
  useEffect(() => {
    if (!recipe || completed || stepIndex <= 0) return;
    useRuchi.getState().pauseCookingSession(recipe.id, stepIndex, steps.length, servings);
  }, [recipe, completed, stepIndex, steps.length, servings]);

  // Rough time-to-dinner from this step on — the personality line's number.
  const minutesLeft = steps
    .slice(stepIndex)
    .reduce((sum, s) => sum + (s.durationMin ?? 0), 0);

  // The timer finished its run for THIS step — drives the sage "time's up"
  // feedback and the Restart control. Resets naturally on step change.
  const timerDone = countdown.remaining === 0 && countdown.total > 0;

  useEffect(() => {
    if (recipe && stepIndex === 0) track("cooking_started", { recipeId: recipe.id });
  }, [recipe, stepIndex]);

  const planNutritionOptions = activePlan?.nutritionOptions ?? {
    includedOptionalIds: optionalIds,
  };
  const nutritionBreakdown = recipe
    ? computeNutritionBreakdown(recipe, servings, planNutritionOptions)
    : null;
  const nutrition = nutritionBreakdown?.perServing ?? null;
  // Cost keeps its own completeness: unresolved lines have no price, so the
  // total is a floor and cannot support a precise saving claim.
  const costBreakdown = recipe
    ? computeCostBreakdown(recipe, servings, planNutritionOptions)
    : null;
  const totalCost = costBreakdown?.total ?? 0;
  const costComplete = costBreakdown?.complete === true;
  const partialNotice = partialEstimateNotice(
    recipe ? recipePartialEvidence(recipe, servings, planNutritionOptions) : null,
    { maxNames: 3 },
  );

  // Build a grounded, per-step "I don't have this" answer: named ingredient
  // rules from the recipe's substitution table first, then the curated
  // library's general answer. Step helpIds excluded — those are how-tos,
  // not missing-ingredient advice.
  const ingredientSubHelp = (): string | null => {
    if (!recipe || !step) return null;
    const lines = recipe.substitutions
      .filter((s) => substitutionAllowed(s.useId, prefs))
      .map((s) => {
        const missingName = findIngredient(s.missingId)?.name ?? s.missingId;
        return `${missingName}: ${s.message}`;
      });
    if (lines.length === 0) {
      return recipe.substitutions.length > 0
        ? "No swap here is safe for your saved allergies. Skip the ingredient or pick a different dish."
        : (getHelp("substitute")?.answer ?? null);
    }
    return lines.join(" ");
  };

  const openSubHelp = () => {
    if (!recipe) return;
    track("substitution_opened", { recipeId: recipe.id, step: stepIndex + 1 });
    setSubHelp(ingredientSubHelp());
  };

  const openHelp = async (question: string) => {
    setHelpOpen(true);
    if (!recipe || !step) return;
    track("recipe_help_requested", { recipeId: recipe.id, question });
    setHelpBusy(true);
    setAiHelp(null);
    let answer: AiHelpAnswer | null = null;
    if (aiConfigured()) {
      const ai = await getAssistantService().answer({
        recipeName: recipe.name,
        stepIndex,
        stepCount: steps.length,
        stepTitle: step.title,
        stepText: step.text,
        heat: step.heat,
        durationMin: step.durationMin,
        lookFor: step.lookFor,
        ingredients: recipe.ingredients.map((ri) => ri.ingredientId),
        question,
      });
      if (ai) answer = { answer: ai.answer, tone: ai.tone };
    }
    if (!answer) {
      answer = { answer: fallbackAnswer(question, recipe, step), tone: "instruct" };
    }
    setAiHelp(answer);
    setHelpBusy(false);
  };

  // Complete cook: log history + celebrate once
  const finishCook = () => {
    if (!recipe || !completionGuardRef.current.claim()) return;
    timerAlerts.cancel(); // a finished cook needs no later timer alert
    useRuchi.getState().clearPausedCooking(); // session genuinely completed
    const breakdown = computeNutritionBreakdown(recipe, servings, planNutritionOptions);
    const n = breakdown.perServing;
    const cooked = computeCookedMealTotals(recipe, servings, planNutritionOptions);
    const costTotals = computeCostBreakdown(recipe, servings, planNutritionOptions);
    useRuchi.getState().logCookedMeal({
      recipeId: recipe.id,
      recipeName: recipe.name,
      servings: cooked.servings,
      // History stores the whole cooked batch; the completion screen shows
      // the per-serving values from the same calculation.
      proteinG: cooked.proteinG,
      calories: cooked.calories,
      cost: cooked.cost,
      deliveryCompareCost: cooked.deliveryCompareCost,
      // Persisted completeness: a stored total is partial or it is not, and
      // every downstream reader can tell which without recomputing.
      nutritionComplete: breakdown.complete,
      costComplete: costTotals.complete,
    });
    setStreakAtDone(currentStreak());
    const s = useRuchi.getState();
    setMealNumber(
      s.cloudStats?.mealsCooked != null ? s.cloudStats.mealsCooked + 1 : s.history.length,
    );
    track("delivery_saved_metric", { recipeId: recipe.id });
    const claimedSaving = defensibleSavings(
      cooked.cost,
      recipe.deliveryCompare.cost,
      costTotals.complete,
    );
    track("meal_completed", {
      recipeId: recipe.id,
      protein: n.protein,
      cost: cooked.cost,
      // No `saved` property at all when the cost is partial or the comparison
      // is not defensible — never a partial-cost saving in the analytics.
      ...(claimedSaving !== null ? { saved: claimedSaving } : {}),
    });
    // Rotating completion voice: the engine picks deterministically for
    // this session and cools the line down for later completions. Falls
    // back to the static echo when the pool is context-excluded.
    const echoPick = pickAndNote("completion", {
      hour: new Date().getHours(),
      isFirstTime: false,
      hasHistory: true,
      cookedRecently: true,
      hasCookAgain: true,
    });
    setEchoLine(echoPick?.item.text ?? completionEcho(useRuchi.getState().history.length));
    if (echoPick) {
      track("content_shown", { surface: "completion_echo", item_id: echoPick.item.id, pool: echoPick.pool });
    }
    markCookCompleted({
      recipeId: recipe.id,
      servings,
      optionalIds: [...optionalIds],
      substitutions: sanitizeReplacements(
        recipe,
        routeSubstitutions,
        useRuchi.getState().prefs,
      ),
    });
    setCompleted(true);
  };

  if (!recipe) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink px-5 text-cream">
        <div className="w-full max-w-md rounded-[2rem] border border-cream/15 bg-cream/5 p-6 text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-cream/60">
            Cooking
          </p>
          <h1 className="mt-3 font-display text-[28px] font-semibold leading-tight">
            We couldn&apos;t find that recipe.
          </h1>
          <p className="mt-3 text-[14px] leading-relaxed text-cream/75">
            The link may be incomplete, or the dish is not in this catalog.
          </p>
          <div className="mt-6 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => useScreen.getState().backToHome()}
              className="rounded-2xl bg-flame-cta px-5 py-3.5 text-[15px] font-bold text-white"
            >
              Go to Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  const cooking = evaluateCooking(recipe, prefs);
  const prefsState = allergyPreferenceState(prefs);
  const needsReview = prefsState === "needs_review" || prefsState === "unrecognized";
  if (!cooking.allowed && needsReview) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink px-5 text-cream">
        <div className="w-full max-w-md rounded-[2rem] border border-cream/15 bg-cream/5 p-6 text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-cream/60">
            Before you cook
          </p>
          <h1 className="mt-3 font-display text-[28px] font-semibold leading-tight">
            Let&apos;s confirm your allergies first.
          </h1>
          <p className="mt-3 text-[14px] leading-relaxed text-cream/75">
            We ask once so we can keep dishes with your allergens out of your cooking plan. Your
            recipe and swaps stay right here.
          </p>
          <div className="mt-6 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => setAllergyOpen(true)}
              className="rounded-2xl bg-flame-cta px-5 py-3.5 text-[15px] font-bold text-white"
            >
              Confirm allergies
            </button>
            <button
              type="button"
              onClick={() => back()}
              className="rounded-2xl border border-cream/20 px-5 py-3 text-[14px] font-semibold text-cream/80"
            >
              Back to the recipe
            </button>
          </div>
        </div>
        {allergyOpen && (
          <AllergyReviewSheet
            recipeName={recipe.name}
            initialAllergies={prefs.allergies}
            onSave={(payload) => useRuchi.getState().saveAllergyPreferences(payload)}
            onSaved={(payload) => {
              const nextPrefs = {
                ...useRuchi.getState().prefs,
                allergies: payload.allergies,
                allergyStatus: payload.allergyStatus,
              };
              setAllergyOpen(false);
              if (
                evaluateCooking(recipe, nextPrefs).allowed &&
                useRuchi.getState().cookingSessionToken === null
              ) {
                useRuchi.getState().beginCookingSession();
              }
            }}
            onClose={() => setAllergyOpen(false)}
          />
        )}
      </div>
    );
  }
  if (!cooking.allowed) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink px-5 text-cream">
        <div className="w-full max-w-md rounded-[2rem] border border-cream/15 bg-cream/5 p-6 text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-cream/60">
            Before you cook
          </p>
          <h1 className="mt-3 font-display text-[28px] font-semibold leading-tight">
            This dish doesn&apos;t fit your preferences.
          </h1>
          <p className="mt-3 text-[14px] leading-relaxed text-cream/75">
            {cooking.reason}
          </p>
          <div className="mt-6 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => go("discover")}
              className="rounded-2xl bg-flame-cta px-5 py-3.5 text-[15px] font-bold text-white"
            >
              Browse dishes that fit your preferences
            </button>
            <button
              type="button"
              onClick={() => back()}
              className="rounded-2xl border border-cream/20 px-5 py-3 text-[14px] font-semibold text-cream/80"
            >
              Back to the recipe
            </button>
          </div>
        </div>
      </div>
    );
  }
  if (hasInvalidSwap) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink px-5 text-cream">
        <div className="w-full max-w-md rounded-[2rem] border border-cream/15 bg-cream/5 p-6 text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-cream/60">
            Before you cook
          </p>
          <h1 className="mt-3 font-display text-[28px] font-semibold leading-tight">
            That replacement isn&apos;t safe for your preferences.
          </h1>
          <p className="mt-3 text-[14px] leading-relaxed text-cream/75">
            Return to the recipe and choose another suitable replacement or confirm your
            ingredients.
          </p>
          <div className="mt-6 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => back()}
              className="rounded-2xl bg-flame-cta px-5 py-3.5 text-[15px] font-bold text-white"
            >
              Back to the recipe
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (completed) {
    return (
      <CompletionView
        recipe={recipe}
        recipeName={recipe.name}
        mealNumber={mealNumber}
        protein={
          nutrition && nutrition.availability?.protein !== "unavailable" ? nutrition.protein : null
        }
        calories={
          nutrition && nutrition.availability?.calories !== "unavailable"
            ? nutrition.calories
            : null
        }
        partialNotice={partialNotice}
        cost={totalCost}
        costComplete={costComplete}
        deliveryCost={recipe.deliveryCompare.cost}
        streakDays={streakAtDone}
        echo={echoLine}
        pantrySlot={
          <PantryConfirm
            recipe={recipe}
            servings={servings}
            token={sessionToken}
            selectedReplacements={routeSubstitutions}
            prefs={prefs}
          />
        }
        onHome={() => {
          // Replace the cooking entry: Back from Home must not reopen a
          // finished cook.
          go("home", { replace: true });
          setCompleted(false);
          setStepIndex(0);
        }}
        onAgain={() => {
          completionGuardRef.current.reset(); // a new cook may be recorded
          setCompleted(false);
          setStepIndex(0);
        }}
      />
    );
  }

  const isLast = stepIndex === steps.length - 1;

  const advanceStep = () => {
    track("cooking_step_completed", { recipeId: recipe.id, step: stepIndex + 1 });
    if (isLast) {
      finishCook();
    } else {
      const next = nextCookingStep(stepIndex, steps.length);
      setStepIndex(next);
      setCheer(milestoneLine(next, steps.length) ?? stepCheer(next));
    }
  };

  const goBackStep = () => {
    setCheer(null);
    setStepIndex((i) => previousCookingStep(i, steps.length));
  };

  const repeatStep = () => {
    if (!step || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const title = activePlan ? adaptInstructionForPlan(step.title, activePlan) : step.title;
    const text = displayStepText(step.text);
    const lookFor = activePlan ? adaptInstructionForPlan(step.lookFor, activePlan) : step.lookFor;
    const utterance = new SpeechSynthesisUtterance(`${title}. ${text} ${lookFor}`);
    utterance.lang = /[\u0C00-\u0C7F]/.test(step.text) ? "te-IN" : "en-IN";
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  };

  const handleVoice = (transcript: string) => {
    const t = transcript.toLowerCase();
    if (/\b(next|continue|taruvata|tharuvatha|ahead)\b/.test(t)) {
      advanceStep();
      setVoiceNote("Next step.");
    } else if (/\b(back|previous|mundu)\b/.test(t)) {
      goBackStep();
      setVoiceNote("Previous step.");
    } else if (/\b(repeat|again|malli|cheppu|vinipinchu)\b/.test(t)) {
      repeatStep();
      setVoiceNote("Reading the step again.");
    } else if (/\b(timer|start timer|samayam|sekuram)\b/.test(t)) {
      countdown.start();
      setVoiceNote("Timer started.");
    } else if (/\b(water|neellu|how much water)\b/.test(t)) {
      void openHelp("How much water?");
      setVoiceNote("Answering in the help panel.");
    } else {
      setVoiceNote('Try "next step", "repeat", or "start timer".');
    }
    setTimeout(() => setVoiceNote(null), 4200);
  };

  const startVoice = () => {
    type RecognitionLike = {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: (event: { results: { 0: { 0: { transcript: string } } } }) => void;
      onerror: () => void;
      onend: () => void;
      start: () => void;
    };
    const Ctor = (
      window as Window & {
        SpeechRecognition?: new () => RecognitionLike;
        webkitSpeechRecognition?: new () => RecognitionLike;
      }
    ).SpeechRecognition ??
      (
        window as Window & {
          webkitSpeechRecognition?: new () => RecognitionLike;
        }
      ).webkitSpeechRecognition;
    if (!Ctor) {
      setVoiceNote("Voice input isn't available in this browser — use the buttons.");
      setTimeout(() => setVoiceNote(null), 4200);
      return;
    }
    const recognition = new Ctor();
    recognition.lang = /[\u0C00-\u0C7F]/.test(step?.text ?? "") ? "te-IN" : "en-IN";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      handleVoice(event.results[0][0].transcript);
    };
    recognition.onerror = () => {
      setListening(false);
      setVoiceNote("I couldn't hear that — try again or use the buttons.");
      setTimeout(() => setVoiceNote(null), 4200);
    };
    recognition.onend = () => setListening(false);
    setListening(true);
    recognition.start();
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-ink text-cream">
      {/* Top bar — minimal, quiet */}
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-2 px-4 pt-[max(env(safe-area-inset-top),14px)] lg:px-8">
        <button
          onClick={() => back()}
          className="flex items-center gap-1.5 rounded-full bg-cream/10 px-3.5 py-2 text-[13px] font-semibold text-cream/80 transition-colors hover:bg-cream/15 hover:text-cream"
        >
          <ArrowLeft size={15} /> Exit
        </button>
        <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
          <div className="flex items-center gap-1 rounded-full bg-cream/10 p-0.5 sm:gap-1.5 sm:p-1">
            {[1, 2, 3, 4, 6].map((n) => (
              <button
                key={n}
                onClick={() => setServings(n)}
                className={`flex h-10 w-10 items-center justify-center rounded-full text-[13px] font-bold transition-colors sm:h-11 sm:w-11 ${
                  servings === n ? "bg-cream text-ink" : "text-cream/60 hover:text-cream"
                }`}
                aria-label={`Cooking for ${n}`}
                aria-pressed={servings === n}
              >
                {n}
              </button>
            ))}
          </div>
          <button
            onClick={startVoice}
            className={`rounded-full p-2 transition-colors ${
              listening ? "bg-gold text-ink" : "bg-cream/10 text-cream/80 hover:bg-cream/15 hover:text-cream"
            }`}
            aria-label={listening ? "Listening for a cooking command" : "Give a voice command"}
            aria-pressed={listening}
          >
            <Mic size={18} />
          </button>
          <button
            onClick={() => setReadAloud((v) => !v)}
            className={`rounded-full p-2 transition-colors ${
              readAloud ? "bg-flame text-white" : "bg-cream/10 text-cream/80 hover:bg-cream/15 hover:text-cream"
            }`}
            aria-label={readAloud ? "Stop reading steps aloud" : "Read steps aloud"}
            aria-pressed={readAloud}
          >
            {readAloud ? <Volume2 size={18} /> : <VolumeX size={18} />}
          </button>
          <button
            onClick={() => setPlanOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-cream/10 px-3 py-2 text-[12.5px] font-semibold text-cream/80 transition-colors hover:bg-cream/15 hover:text-cream"
            aria-label="Show ingredients for this cook"
          >
            <ListChecks size={16} />
            <span className="hidden sm:inline">Ingredients</span>
          </button>
          <button
            onClick={() => openHelp("I don't have this utensil")}
            className="hidden rounded-full bg-cream/10 p-2 text-cream/80 transition-colors hover:bg-cream/15 hover:text-cream sm:inline-flex"
            aria-label="Help"
          >
            <CircleHelp size={18} />
          </button>
        </div>
      </div>

      {voiceNote && (
        <p role="status" className="px-4 pt-2 text-center text-[12px] font-semibold text-gold-soft lg:px-8">
          {voiceNote}
        </p>
      )}

      {/* Step content */}
      <div className="flex-1 overflow-y-auto px-4 pb-6 pt-7 sm:pt-9 lg:px-8">
        <div className="mx-auto flex h-full max-w-xl flex-col">
          {/* Progress dots + count */}
          <div className="mb-5 flex items-center justify-between">
            <p className="text-[12px] font-bold uppercase tracking-[0.18em] text-flame">
              Step {stepIndex + 1} of {steps.length}
            </p>
            <p className="text-[12px] font-medium text-cream/50">
              {recipe.name}
              {recipe.teluguName ? (
                <span className="mt-0.5 block font-display text-[12px] italic text-cream/40">
                  {recipe.teluguName}
                </span>
              ) : null}
            </p>
          </div>

          {/* Progress bar */}
          <div className="mb-6 flex gap-1.5">
            {steps.map((_, i) => (
              <div
                key={i}
                className={`h-1 flex-1 rounded-full transition-colors duration-300 ${
                  i < stepIndex ? "bg-flame" : i === stepIndex ? "bg-flame/60" : "bg-cream/12"
                }`}
              />
            ))}
          </div>

          {activePlan && activePlan.hasReplacements && (
            <div className="mb-5 rounded-2xl border border-gold/30 bg-gold/10 p-3.5 text-[13px] leading-relaxed text-cream/90">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-gold-soft">
                Your swaps
              </p>
              <ul className="mt-1.5 space-y-1">
                {activePlan.swaps.map((swap) => (
                  <li key={swap.missingId}>
                    <span className="font-semibold">{swap.name}</span> instead of{" "}
                    {swap.originalName}
                    {swap.qtyText ? ` — ${swap.qtyText}` : ""}.{" "}
                    <span className="text-cream/65">{swap.message}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Personality — sparse, only when there's a real estimate */}
          {minutesLeft > 0 && (
            <p className="mb-5 text-[13px] font-medium text-cream/50">
              {minutesToDinner(minutesLeft)}
            </p>
          )}

          {/* Confidence moment after the previous step — sparse, earned */}
          {cheer && (
            <motion.p
              key={cheer}
              initial={reduceMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-5 text-[14.5px] font-semibold text-gold-soft"
              aria-live="polite"
            >
              {cheer}
            </motion.p>
          )}

          {/* The step body is correctness-critical. Let React switch the
              keyed step immediately; a waiting exit animation must never
              leave the previous (or an empty) step on screen. */}
          <motion.div
            key={stepIndex}
            {...stepTransition}
            className="flex-1"
          >
              {step && recipe && (
                <>
                  <StepInstruction
                    step={step}
                    servings={servings}
                    recipe={recipe}
                    plan={activePlan ?? undefined}
                  />

                  {/* Heat + duration meta */}
                  <div className="mt-5 flex flex-wrap gap-2">
                    {step.heat && step.heat !== "off" && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-flame/15 px-3 py-1.5 text-[13px] font-semibold text-flame">
                        <Flame size={13} /> {step.heat} heat
                      </span>
                    )}
                    {step.durationMin ? (
                      <span className="rounded-full bg-cream/10 px-3 py-1.5 text-[13px] font-semibold text-cream/80">
                        ~{step.durationMin} min
                      </span>
                    ) : null}
                  </div>

                  {/* Timer — the countdown is the tool, not a decoration */}
                  {step.durationMin ? (
                    <div className="mt-6 rounded-3xl border border-cream/10 bg-cream/[0.06] p-5">
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-4">
                          <motion.div
                            {...(countdown.running &&
                            countdown.remaining !== null &&
                            countdown.remaining <= 15 &&
                            !reduceMotion
                              ? {
                                  animate: { scale: [1, 1.04, 1] },
                                  transition: { duration: 1.2, repeat: Infinity, ease: "easeInOut" },
                                }
                              : {})}
                          >
                            <RingProgress
                              progress={
                                countdown.remaining !== null && countdown.total > 0
                                  ? countdown.remaining / countdown.total
                                  : 0
                              }
                              size={76}
                              stroke={5}
                              tone={timerDone ? "sage" : "flame"}
                            >
                              <Timer size={16} className={timerDone ? "text-sage" : "text-flame"} />
                            </RingProgress>
                          </motion.div>
                          <div>
                            <p className="text-[12px] font-semibold uppercase tracking-wide text-cream/50">
                              {timerDone ? "Time's up" : "Suggested timer"}
                            </p>
                            <p
                              className={`font-display text-[32px] font-semibold tabular-nums leading-tight ${
                                timerDone ? "text-sage" : ""
                              }`}
                            >
                              {formatClock(countdown.remaining)}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-2">
                          {countdown.running ? (
                            <button
                              onClick={countdown.pause}
                              className="flex items-center gap-1.5 rounded-2xl bg-cream px-5 py-3 text-[14px] font-bold text-ink transition-colors hover:bg-white"
                            >
                              <Pause size={15} /> Pause
                            </button>
                          ) : (
                            <button
                              onClick={countdown.start}
                              className="flex items-center gap-1.5 rounded-2xl bg-flame-cta px-5 py-3 text-[14px] font-bold text-white shadow-cta transition-colors hover:bg-flame-deep"
                            >
                              <Play size={15} /> {timerDone ? "Restart" : "Start"}
                            </button>
                          )}
                          {/* Reset — only once the timer has actually been used,
                              so it never reads as a mystery control. */}
                          {(countdown.running ||
                            (countdown.remaining !== null && countdown.remaining !== countdown.total)) && (
                            <button
                              onClick={countdown.reset}
                              className="rounded-xl px-3 py-2 text-[12.5px] font-semibold text-cream/55 transition-colors hover:text-cream"
                            >
                              Reset
                            </button>
                          )}
                        </div>
                      </div>
                      {/* One quiet completion announcement — not a per-second ticker. */}
                      <span role="status" className="sr-only">
                        {timerDone ? "Timer finished. Check your pan." : ""}
                      </span>
                      {timerDone && (
                        <p className="mt-3 text-[13.5px] font-semibold text-sage">
                          Give it a look — the pan decides, not the clock.
                        </p>
                      )}
                      <p className="mt-3 text-[11.5px] leading-relaxed text-cream/45">
                        Timer alerts use your browser notification permission and fire even if
                        dinner nudges are off in your profile.
                      </p>
                    </div>
                  ) : null}

                  {/* LOOK FOR */}
                  <div className="mt-5 rounded-3xl border border-sage/30 bg-sage/10 p-5">
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-sage">
                      Look for
                    </p>
                    <p className="mt-1.5 text-[15.5px] leading-relaxed text-cream/90">
                      {activePlan ? adaptInstructionForPlan(step.lookFor, activePlan) : step.lookFor}
                    </p>
                  </div>

                  {/* "I don't have this" — grounded swaps for the current step */}
                  <button
                    onClick={openSubHelp}
                    className="mt-3 w-full rounded-3xl border border-cream/15 bg-cream/[0.05] p-4 text-left transition-colors hover:bg-cream/10"
                  >
                    <span className="flex items-center gap-2 text-[14.5px] font-semibold text-cream/90">
                      <CircleHelp size={15} className="text-cream/60" aria-hidden />
                      I don&apos;t have this
                    </span>
                    <span className="mt-1 block text-[12.5px] text-cream/55">
                      See what works instead — swaps come from this recipe only.
                    </span>
                  </button>

                  {/* Safety */}
                  {step.safety && (
                    <div className="mt-3 rounded-3xl border border-flame/30 bg-flame/10 p-5">
                      <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-flame">
                        Safety
                      </p>
                      <p className="mt-1.5 text-[14.5px] leading-relaxed text-cream/90">
                        {step.safety}
                      </p>
                    </div>
                  )}
                </>
              )}
          </motion.div>
        </div>
      </div>

      {/* Bottom actions — quiet zone, floating glass-dark chrome */}
      <div className="glass-dark border-t border-cream/10 px-4 pb-[max(env(safe-area-inset-bottom),16px)] pt-3.5 lg:px-8">
        <div className="mx-auto max-w-xl">
          <div className="flex gap-3">
            {stepIndex > 0 && (
              <button
                onClick={goBackStep}
                className="rounded-2xl border border-cream/15 px-5 py-3 text-[15px] font-semibold text-cream/80 transition-colors hover:bg-cream/10 hover:text-cream"
              >
                Back
              </button>
            )}
            <button
              onClick={advanceStep}
              className="flex-1 rounded-2xl bg-flame-cta px-5 py-3 text-[15px] font-bold text-white shadow-cta transition-all hover:bg-flame-deep active:scale-[0.99]"
            >
              {isLast ? "I made it 🎉" : "Next →"}
            </button>
            {!isLast && (
              <button
                onClick={() => setStopOpen(true)}
                className="rounded-2xl border border-cream/15 px-5 py-3 text-[15px] font-semibold text-cream/80 transition-colors hover:bg-cream/10 hover:text-cream"
              >
                Stop cooking
              </button>
            )}
          </div>
          <button
            onClick={() => openHelp("How do I know it's ready?")}
            className="mt-2.5 w-full rounded-2xl py-2 text-[13.5px] font-semibold text-flame transition-colors hover:text-flame/80"
          >
            How do I know it&apos;s ready?
          </button>
        </div>
      </div>

      {/* Stop-cooking confirmation — an intentional exit, not a completion */}
      <AnimatePresence>
        {stopOpen && (
          <motion.div
            className="fixed inset-0 z-[60] flex items-end bg-black/50"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <button
              type="button"
              aria-label="Dismiss stop cooking dialog"
              className="absolute inset-0 cursor-default"
              onClick={() => setStopOpen(false)}
            />
            <motion.div
              ref={stopDialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="stop-cooking-title"
              className="w-full rounded-t-3xl border-t border-cream/15 bg-ink p-5 pb-[max(env(safe-area-inset-bottom),20px)] text-cream"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 30, stiffness: 300 }}
              onClick={(e) => e.stopPropagation()}
            >
              <h3 id="stop-cooking-title" className="text-[17px] font-bold">
                Stop cooking?
              </h3>
              <p className="mt-1.5 text-[14px] leading-relaxed text-cream/70">
                This won&apos;t be marked as cooked. Your saved cook is
                cleared, so a reload will not bring it back.
              </p>
              <div className="mt-5 flex gap-3">
                <button
                  onClick={() => setStopOpen(false)}
                  className="flex-1 rounded-2xl border border-cream/15 px-4 py-3 text-[14px] font-semibold text-cream/85"
                >
                  Keep cooking
                </button>
                <button
                  onClick={() => {
                    setStopOpen(false);
                    back(true);
                  }}
                  className="flex-1 rounded-2xl bg-cream px-4 py-3 text-[14px] font-bold text-ink"
                >
                  Stop cooking
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* "I don't have this" sheet — recipe's own substitution table only */}
      <AnimatePresence>
        {subHelp && (
          <motion.div
            className="fixed inset-0 z-[60] flex items-end bg-black/50"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSubHelp(null)}
          >
            <motion.div
              ref={subDialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="cook-sub-title"
              className="w-full rounded-t-3xl bg-ink border-t border-cream/15 p-5 pb-[max(env(safe-area-inset-bottom),20px)] text-cream"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 30, stiffness: 300 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h3 id="cook-sub-title" className="text-[17px] font-bold">Don&apos;t have it?</h3>
                  <p className="mt-0.5 text-[13px] text-cream/60">
                    Here are the swaps from this recipe.
                  </p>
                </div>
                <button
                  onClick={() => setSubHelp(null)}
                  aria-label="Close substitutions"
                  className="p-1 text-cream/60 hover:text-cream"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="rounded-2xl bg-cream/[0.06] p-4">
                <p className="text-[15px] leading-relaxed">{subHelp}</p>
                <p className="mt-2 text-[12px] text-cream/50">
                  Swaps from this recipe only — RUCHI won&apos;t guess with your dinner.
                </p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Active cooking plan sheet — ingredients and selected replacements */}
      <AnimatePresence>
        {planOpen && activePlan && (
          <motion.div
            className="fixed inset-0 z-[60] flex items-end bg-black/50"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPlanOpen(false)}
          >
            <motion.div
              ref={planDialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="cook-plan-title"
              className="max-h-[80dvh] w-full overflow-y-auto rounded-t-3xl border-t border-cream/15 bg-ink p-5 pb-[max(env(safe-area-inset-bottom),20px)] text-cream"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 30, stiffness: 300 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-3 flex items-start justify-between gap-3">
                <div>
                  <h3 id="cook-plan-title" className="text-[17px] font-bold">
                    Your cooking plan
                  </h3>
                  <p className="mt-0.5 text-[13px] text-cream/60">
                    {recipe.name} · {servings} {servings === 1 ? "serving" : "servings"}
                  </p>
                </div>
                <button
                  onClick={() => setPlanOpen(false)}
                  aria-label="Close cooking plan"
                  className="p-1 text-cream/60 hover:text-cream"
                >
                  <X size={18} />
                </button>
              </div>
              <ul className="space-y-1.5 rounded-2xl bg-cream/[0.06] p-4 text-[14px] leading-relaxed">
                {activePlan.lines.map((line) => (
                  <li key={line.originalId} className="flex items-start justify-between gap-3">
                    <span>
                      <span className="font-semibold">{line.name}</span>
                      {line.replaced && (
                        <span className="text-cream/60"> instead of {line.originalName}</span>
                      )}
                      {line.optional && (
                        <span className="ml-1.5 text-[11px] font-medium text-cream/50">optional</span>
                      )}
                      {line.pantry && (
                        <span className="ml-1.5 text-[11px] font-medium text-cream/50">pantry</span>
                      )}
                      {line.adjustment && (
                        <span className="mt-0.5 block text-[12px] text-cream/60">{line.adjustment}</span>
                      )}
                    </span>
                    <span className="shrink-0 font-semibold text-gold-soft">{line.qtyText}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-[12px] text-cream/50">
                {activePlan.hasReplacements
                  ? "Swaps come only from this recipe's verified substitutions."
                  : "Quantities match the steps and the nutrition estimate."}
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Help sheet */}
      <AnimatePresence>
        {helpOpen && (
          <motion.div
            className="fixed inset-0 z-[60] flex items-end bg-black/50"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setHelpOpen(false)}
          >
            <motion.div
              ref={helpDialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="cook-help-title"
              className="max-h-[75dvh] w-full overflow-y-auto rounded-t-3xl bg-ink border-t border-cream/15 p-5 pb-[max(env(safe-area-inset-bottom),20px)] text-cream"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 30, stiffness: 300 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-3 flex items-center justify-between">
                <h3 id="cook-help-title" className="text-[17px] font-bold">While you cook</h3>
                <button
                  onClick={() => setHelpOpen(false)}
                  aria-label="Close help"
                  className="p-1 text-cream/60 hover:text-cream"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {(step?.helpIds ?? []).map((id) => {
                  const h = getHelp(id);
                  return h ? (
                    <button
                      key={id}
                      onClick={() => openHelp(h.question)}
                      className="rounded-full border border-cream/15 bg-cream/5 px-3.5 py-2 text-[13px] font-semibold text-cream/90"
                    >
                      {h.question}
                    </button>
                  ) : null;
                })}
                {GENERIC_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    onClick={() => openHelp(q)}
                    className="rounded-full border border-cream/15 bg-cream/5 px-3.5 py-2 text-[13px] font-semibold text-cream/90"
                  >
                    {q}
                  </button>
                ))}
              </div>
              <div className="mt-4 rounded-2xl bg-cream/[0.06] p-4">
                {helpBusy ? (
                  <p className="text-[15px] text-cream/60">Thinking…</p>
                ) : aiHelp ? (
                  <>
                    <p className="text-[15px] leading-relaxed">{aiHelp.answer}</p>
                    {/* Mistake-handling footer: lowers the stakes at the exact
                        "am I doing this right?" moment. */}
                    <p className="mt-2.5 border-t border-cream/10 pt-2.5 text-[13px] text-cream/60">
                      {reassuranceLine(stepIndex)}
                    </p>
                    <p className="mt-2 text-[12px] text-cream/50">
                      {aiConfigured() ? "AI-assisted" : "RUCHI's kitchen notes"} · estimates, not gospel
                    </p>
                  </>
                ) : (
                  <p className="text-[15px] text-cream/60">
                    Ask anything about this step — tap a question above.
                  </p>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Completion view ─────────────────────────────────────────

// ── Completion view — "The Record" ──────────────────────────
// A full-bleed dark stage, one light source, and the real meal
// number as the hero. Every element enters in one quiet sequence;
// prefers-reduced-motion gets the same composition, instantly.

function CompletionView({
  recipe,
  recipeName,
  mealNumber,
  protein,
  calories,
  partialNotice,
  cost,
  costComplete,
  deliveryCost,
  streakDays,
  echo,
  pantrySlot,
  onHome,
  onAgain,
}: {
  recipe: Recipe;
  pantrySlot?: React.ReactNode;
  recipeName: string;
  mealNumber: number;
  /** null when the nutrient has no usable data — rendered as `—`, not 0. */
  protein: number | null;
  calories: number | null;
  /** The real reason for any missing data; null when the totals are complete. */
  partialNotice: string | null;
  cost: number;
  /** False when the stored cost excludes ingredients with no measurement. */
  costComplete: boolean;
  deliveryCost: number;
  streakDays: number;
  echo: string | null;
  onHome: () => void;
  onAgain: () => void;
}) {
  const reduceMotion = useReducedMotion();
  // Savings render ONLY when the comparison is defensible: a real catalog
  // delivery price that actually beats the cooked cost. Otherwise silence.
  const saved = defensibleSavings(cost, deliveryCost, costComplete);
  const showSavings = saved != null;
  // A zero streak says nothing at all — never "0 day streak".
  const streakLine = completionStreakLine(streakDays);

  // One quiet entrance per layer — a poster, not an animation demo.
  const enter = (delay: number) =>
    reduceMotion
      ? false
      : {
          initial: { opacity: 0, y: 14 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.55, ease: EASE, delay },
        };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-ink text-cream">
      {/* The stage: a single warm light behind the numeral, a soft floor
          vignette. Depth from light, not from decoration. */}
      <div aria-hidden className="pointer-events-none fixed inset-0">
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(58% 46% at 50% 40%, rgb(139 101 38 / 0.18), transparent 72%)",
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(120% 90% at 50% 115%, transparent 52%, rgb(30 18 12 / 0.55))",
          }}
        />
      </div>

      <div className="relative flex min-h-full flex-col items-center justify-center px-6 py-12 text-center">
        {/* The one restrained celebratory moment — soft bloom, then quiet. */}
        <Celebration active />

        {/* The dish — supporting cast, gently present. */}
        <motion.div
          initial={reduceMotion ? false : { scale: 0.7, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={reduceMotion ? undefined : { type: "spring", damping: 16, delay: 0.05 }}
        >
          <motion.div
            animate={reduceMotion ? undefined : { y: [0, -6, 0] }}
            transition={
              reduceMotion ? undefined : { duration: 3.4, repeat: Infinity, ease: "easeInOut", delay: 1 }
            }
            className="rounded-full shadow-lifted ring-1 ring-cream/10"
          >
            <FoodVisual
              recipe={recipe}
              emojiClassName="text-5xl"
              className="h-24 w-24 rounded-full"
            />
          </motion.div>
        </motion.div>

        <motion.p
          {...enter(0.15)}
          className="mt-5 text-[12px] font-bold uppercase tracking-[0.28em] text-cream/50"
        >
          {MADE_IT_HEADLINE}
        </motion.p>
        <motion.p
          {...enter(0.22)}
          className="mt-2 font-display text-[26px] font-semibold leading-snug"
        >
          {recipeName}
        </motion.p>
        <motion.p {...enter(0.28)} className="mt-1 text-[14px] font-medium text-cream/55">
          {protein !== null ? `${protein}g protein` : "— protein"} ·{" "}
          {calories !== null ? `${calories} kcal` : "— kcal"}
        </motion.p>
        {(protein !== null || calories !== null) && (
          <motion.p {...enter(0.29)} className="mt-1 text-[12px] font-medium text-cream/45">
            Nutrition figures are estimates, not lab-verified values.
          </motion.p>
        )}
        {partialNotice && (
          <motion.p {...enter(0.3)} className="mt-1 text-[12px] font-medium text-gold-soft">
            {partialNotice}
          </motion.p>
        )}

        {/* THE HERO — the real meal number. It is a record that actually
            exists: server count when synced, else the real local count. */}
        <motion.p
          initial={
            reduceMotion
              ? false
              : { opacity: 0, scale: 0.94, filter: "blur(12px)" }
          }
          animate={
            reduceMotion
              ? undefined
              : { opacity: 1, scale: 1, filter: "blur(0px)" }
          }
          transition={reduceMotion ? undefined : { duration: 0.85, ease: EASE, delay: 0.34 }}
          className="mt-4 bg-gradient-to-b from-cream via-cream to-gold-soft bg-clip-text font-display text-[104px] font-semibold leading-none tracking-tight text-transparent sm:text-[136px]"
        >
          {mealNumber}
        </motion.p>
        <motion.p {...enter(0.55)} className="mt-3 text-[14px] font-medium text-cream/60">
          {mealNumberLine(mealNumber)}
        </motion.p>

        {/* The honest math — one line, only when the comparison is defensible. */}
        {showSavings && (
          <motion.p {...enter(0.62)} className="mt-6 text-[15px] font-semibold text-gold-soft">
            ₹{saved} estimated saved.
            <span className="ml-2 text-[12px] font-medium text-cream/40">
              Estimates, not invoices.
            </span>
          </motion.p>
        )}
        {!showSavings && !costComplete && (
          <motion.p {...enter(0.62)} className="mt-6 text-[12px] font-medium text-cream/45">
            Cost covers only the ingredients we can measure, so no saving is claimed.
          </motion.p>
        )}

        <motion.p
          {...enter(0.7)}
          className="mt-6 max-w-xs whitespace-pre-line text-[15px] font-semibold leading-relaxed text-cream/90"
        >
          {DIDNT_ORDER_LINE}
        </motion.p>

        {streakLine && (
          <motion.p {...enter(0.76)} className="mt-3 text-[14px] font-semibold text-gold-soft">
            {streakLine}
          </motion.p>
        )}
        {echo && (
          <motion.p {...enter(0.8)} className="mt-3 text-[14.5px] font-medium text-cream/70">
            {echo}
          </motion.p>
        )}

        {pantrySlot && (
          <motion.div {...enter(0.86)} className="mt-7 w-full max-w-xs">
            {pantrySlot}
          </motion.div>
        )}

        <motion.div {...enter(0.88)} className="mt-5 w-full max-w-xs">
          <button
            className="w-full rounded-2xl bg-cream px-5 py-4 text-[15px] font-bold text-ink transition-colors hover:bg-white active:scale-[0.99]"
            onClick={onAgain}
          >
            Cook it again
          </button>
          <button
            onClick={onHome}
            className="mt-3 w-full rounded-2xl py-3 text-[15px] font-semibold text-cream/70 transition-colors hover:text-cream"
          >
            {COMPLETION_EXIT_LABEL}
          </button>
        </motion.div>
      </div>
    </div>
  );
}

/**
 * Confirm the pantry deduction after cooking. Deduction is keyed to the
 * cooking session, so tapping twice cannot subtract twice; the user can
 * also decline without losing the completion record.
 */
function PantryConfirm({
  recipe,
  servings,
  token,
  selectedReplacements,
  prefs,
}: {
  recipe: Recipe;
  servings: number;
  token: string | null;
  selectedReplacements?: Record<string, string>;
  prefs: Parameters<typeof cookedPantryRequirements>[0]["prefs"];
}) {
  const recordConsumption = useHousehold((s) => s.recordConsumption);
  const pantry = useHousehold((s) => s.pantry);
  const [state, setState] = useState<"idle" | "done" | "skipped">("idle");
  // Minted on first confirmation, never during render.
  const keyRef = useRef<string | null>(null);

  const tracked = cookedPantryRequirements({
    recipe,
    servings,
    selectedReplacements,
    prefs,
  }).filter((req) => pantry.some((p) => p.ingredientId === req.ingredientId));

  if (tracked.length === 0 || state === "skipped") return null;

  const substitutionKey = Object.keys(selectedReplacements ?? {})
    .sort()
    .map((k) => `${k}:${selectedReplacements?.[k]}`)
    .join(",");
  const sessionStoreKey = `ruchi:cook-consumption:${recipe.id}:${servings}:${substitutionKey}`;

  return (
    <div className="rounded-2xl border border-cream/15 bg-cream/8 p-3.5 text-left">
      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-cream/50">Pantry</p>
      {state === "done" ? (
        <p className="mt-1 text-[13px] font-semibold text-gold-soft">
          Pantry updated — this cook is deducted once.
        </p>
      ) : (
        <>
          <p className="mt-1 text-[12.5px] leading-relaxed text-cream/75">
            Deduct what you used from {tracked.length} tracked ingredient
            {tracked.length === 1 ? "" : "s"}?
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={() => {
                if (!keyRef.current) {
                  const stored = typeof window !== "undefined" ? window.sessionStorage.getItem(sessionStoreKey) : null;
                  keyRef.current = stored ?? `cook:${token ?? "session"}:${recipe.id}:${servings}:${substitutionKey}`;
                  if (!stored && typeof window !== "undefined") window.sessionStorage.setItem(sessionStoreKey, keyRef.current);
                }
                recordConsumption({
                  key: keyRef.current,
                  requirements: tracked,
                  note: recipe.name,
                });
                if (typeof window !== "undefined") window.sessionStorage.removeItem(sessionStoreKey);
                setState("done");
              }}
              className="rounded-full bg-cream px-3 py-1.5 text-[11.5px] font-bold text-ink"
            >
              Update pantry
            </button>
            <button
              type="button"
              onClick={() => setState("skipped")}
              className="rounded-full px-2 py-1.5 text-[11.5px] font-semibold text-cream/55 hover:text-cream"
            >
              Not now
            </button>
          </div>
        </>
      )}
    </div>
  );
}

// ── Helpers ─────────────────────────────────────────────────

function formatClock(sec: number | null): string {
  if (sec === null) return "—:—";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

// paletteFor imported above — keeps the dark room visually tied to the dish.
