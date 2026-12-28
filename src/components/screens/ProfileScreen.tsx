"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { CloudUpload, IndianRupee, Loader2, LogOut, TrendingUp, Wallet } from "lucide-react";
import { Button, Card, NumberFlow, Pill, SectionTitle } from "@/components/ui"; // SectionHeading added where used below
import AuthCard from "@/components/AuthCard";
import { mealKey, useRuchi, weeklyProgress } from "@/lib/store";
import { useHousehold } from "@/lib/store/household";
import { formatINR, paiseToRupees, rupeesToPaise } from "@/lib/household/units";
import { FoodVisual } from "@/components/FoodVisual";
import { RECIPES } from "@/lib/data/recipes";
import { isNutrientAvailable, normalizeNutrition } from "@/lib/engine/nutrition";
import { savingsDisplay } from "@/lib/engine/savings-display";
import { useScreen } from "@/lib/store/screens";
import { useBackClose } from "@/lib/nav/overlay";
import { useFocusTrap } from "@/lib/nav/focus-trap";
import type { NotificationChannel } from "@/lib/auth/supabase-data";
import { insertBetaFeedback, type FeedbackTopic } from "@/lib/auth/supabase-data";
import { getSupabase } from "@/lib/auth/supabase";
import {
  disableWebPush,
  enableWebPush,
  type SubscribeOutcome,
} from "@/lib/notifications/subscribe";
import { deleteOwnAccount } from "@/lib/auth/account";
import {
  ALLERGENS,
  allergyPreferenceState,
  inspectAllergySelection,
} from "@/lib/food/allergens";
import type {
  BudgetPerMeal,
  DietPreference,
  FitnessGoal,
  NotificationOpportunityType,
  People,
  SkillLevel,
} from "@/lib/types";

const DIETS: { id: DietPreference; label: string }[] = [
  { id: "vegetarian", label: "🥬 Veg" },
  { id: "eggetarian", label: "🥚 Eggetarian" },
  { id: "non-vegetarian", label: "🍗 Non-veg" },
];

const SKILLS: { id: SkillLevel; label: string }[] = [
  { id: "beginner", label: "Beginner" },
  { id: "comfortable", label: "Comfortable" },
  { id: "confident", label: "Confident" },
];

const GOALS: { id: FitnessGoal; label: string }[] = [
  { id: "none", label: "Just eating" },
  { id: "high-protein", label: "💪 High protein" },
  { id: "weight-loss", label: "⚖️ Lighter meals" },
  { id: "lean-bulk", label: "🏋️ Lean bulk" },
];

const FEEDBACK_TOPICS: { id: FeedbackTopic; label: string }[] = [
  { id: "recipe", label: "Recipe problem" },
  { id: "ingredients", label: "Ingredient issue" },
  { id: "instructions", label: "Instruction issue" },
  { id: "bug", label: "App bug" },
  { id: "confusing", label: "Confusing screen" },
  { id: "general", label: "General" },
];

const FEEDBACK_PLACEHOLDER: Record<FeedbackTopic, string> = {
  recipe: "Which recipe? What was wrong — quantity, time, taste?",
  ingredients: "What did the app miss or get wrong about your ingredients?",
  instructions: "Which step was unclear or didn't match reality?",
  bug: "What did you tap, and what happened instead?",
  confusing: "Which screen confused you, and what did you expect?",
  general: "Anything else — good or bad.",
};

/** "Today" / "Yesterday" / "5 Nov" — short enough never to wrap. */
function cookedDateLabel(ms: number): string {
  const d = new Date(ms);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return "Today";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

/**
 * Savings only when the meal's own comparison is positive AND its stored cost
 * covered every ingredient — never invented from a partial total. A row that
 * predates the completeness marker is unknown, so it claims nothing.
 */
function savedNow(h: {
  cost: number;
  deliveryCompareCost: number;
  costComplete?: boolean;
}): number {
  if (h.costComplete !== true) return 0;
  return Math.max(0, Math.round(h.deliveryCompareCost - h.cost));
}

export default function ProfileScreen() {
  const {
    name,
    setName,
    prefs,
    setPrefs,
    history,
    account,
    cloudSyncAt,
    cloudStats,
    syncError,
    serverAllergyStatus,
    serverAllergies,
    signOut,
    syncNow,
    resetAfterAccountDeletion,
  } = useRuchi();

  const allergyState = allergyPreferenceState(prefs);
  const unknownAllergies = inspectAllergySelection(prefs.allergies).unknown;
  const serverAllergyLabels = (serverAllergies ?? []).map(
    (id) => ALLERGENS.find((a) => a.id === id)?.label ?? id,
  );
  const localAllergyLabels = prefs.allergies.map(
    (id) => ALLERGENS.find((a) => a.id === id)?.label ?? id,
  );

  const [feedbackTopic, setFeedbackTopic] = useState<FeedbackTopic>("general");
  const [feedbackText, setFeedbackText] = useState("");
  const [feedbackStatus, setFeedbackStatus] = useState<
    "idle" | "sending" | "sent" | "error" | "unconfigured"
  >("idle");

  const week = useMemo(() => weeklyProgress({ history }), [history]);
  // Distinct meals on this device (one per recipe per day) — the same
  // identity the week uses, so the header and the card can never disagree.
  const deviceMeals = useMemo(
    () => new Set(history.map((h) => mealKey(h))).size,
    [history],
  );
  // Signed in: the account's own record is authoritative for all-time.
  const totalMeals = account && cloudStats ? cloudStats.mealsCooked : deviceMeals;
  // Same rule as Home: a rupee amount only when the server's aggregate says
  // its records were complete. Meal counts and streaks are unaffected.
  const savings = savingsDisplay(cloudStats);
  const summaryLine =
    totalMeals === 0
      ? "Nothing marked cooked yet — your first meal will appear here."
      : `${totalMeals} meal${totalMeals === 1 ? "" : "s"} cooked${account ? "" : " on this device"}`;
  const go = useScreen((s) => s.go);
  const profileSection = useScreen((s) => s.profileSection);
  const returnTo = useScreen((s) => s.returnTo);
  const navigateReturn = useScreen((s) => s.navigateReturn);
  const router = useRouter();
  const allergiesRef = useRef<HTMLDivElement>(null);
  const returnRecipe = returnTo?.recipeId
    ? RECIPES.find((r) => r.id === returnTo.recipeId)
    : undefined;

  // Opening Profile from a blocked recipe focuses the allergies section.
  useEffect(() => {
    if (profileSection !== "allergies") return;
    const id = window.setTimeout(() => {
      allergiesRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      allergiesRef.current?.focus({ preventScroll: true });
    }, 120);
    return () => window.clearTimeout(id);
  }, [profileSection]);

  const submitFeedback = async () => {
    setFeedbackStatus("sending");
    const result = await insertBetaFeedback(
      feedbackTopic,
      feedbackText,
    );
    if (result.ok) {
      setFeedbackText("");
      setFeedbackStatus("sent");
    } else {
      setFeedbackStatus(
        result.reason === "unconfigured" ? "unconfigured" : "error",
      );
    }
  };

  // Account deletion: confirmation + loading + success/failure.
  // The sign-in form is offered, not imposed: guests see the benefits and a
  // single entry point, and the shared auth card only on request.
  const [authOpen, setAuthOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<"idle" | "confirm">("idle");
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // The trigger keeps focus so closing the dialog returns it there
  // (keyboard users should never lose their place).
  const deleteTriggerRef = useRef<HTMLButtonElement>(null);
  const deleteCancelRef = useRef<HTMLButtonElement>(null);
  const deleteDialogRef = useRef<HTMLDivElement | null>(null);

  const startDeleteConfirm = () => {
    setDeleteTarget("confirm");
    setDeleteError(null);
  };
  const cancelDelete = () => {
    setDeleteTarget("idle");
    setDeleteError(null);
    deleteTriggerRef.current?.focus();
  };

  // Browser / Android Back dismisses the delete dialog before leaving Profile.
  useBackClose(deleteTarget === "confirm", "delete-account", cancelDelete);

  // Modal behaviour: focus moves in, Tab stays inside, Escape closes, focus returns.
  useFocusTrap(deleteTarget === "confirm", deleteDialogRef, {
    onEscape: () => {
      if (!deleting) cancelDelete();
    },
  });

  const doDelete = async () => {
    setDeleting(true);
    setDeleteError(null);
    try {
      const result = await deleteOwnAccount();
      if (result.ok) {
        // The server has already removed the account: drop the Supabase
        // session next so the client cannot keep using a dead token.
        try {
          const supabase = getSupabase();
          if (supabase) {
            await supabase.auth.signOut();
          }
        } catch {
          /* best-effort — the account is gone regardless */
        }

        // Wipe this device's copy of the deleted account (in-memory and
        // persisted) in one place, then return to the app root.
        resetAfterAccountDeletion();
        useScreen.getState().backToHome();
        return;
      }
      setDeleteError(
        result.reason === "unconfigured"
          ? "Accounts aren't set up in this build yet."
          : result.reason === "unavailable"
            ? "Account deletion isn't available yet while sign-in is being upgraded. Nothing was deleted — your account and history are unchanged."
            : result.reason === "network"
              ? "Couldn't reach the account service. Check your connection."
              : "Couldn't complete account deletion. Try again in a moment.",
      );
    } finally {
      setDeleting(false);
    }
  };

  const optionButton = (selected: boolean) =>
    `rounded-full px-4 py-2.5 text-sm font-semibold transition-all ${
      selected
        ? "bg-ink text-cream shadow-soft"
        : "border border-line bg-surface text-ink hover:border-line-strong"
    }`;

  return (
    <div className="pt-8 lg:pt-14">
      <header className="mb-7 lg:mb-10">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-flame-text">Your RUCHI</p>
        <h1 className="mt-1.5 font-display text-display-xl font-semibold">
          {account?.displayName
            ? `Hey ${account.displayName}`
            : name
              ? `Hey ${name}`
              : "Your profile"}
        </h1>
        <p className="mt-2 text-[15px] text-muted">{summaryLine}</p>
      </header>

      {returnTo && (
        <div role="status" className="mb-6">
          <Card className="p-4">
            <p className="text-[13.5px] font-semibold text-ink">
              {allergyState === "needs_review" || allergyState === "unrecognized"
                ? `Confirm your allergies below, then return to ${returnRecipe?.name ?? "your recipe"}.`
                : `Your allergy preferences are saved. Return to ${returnRecipe?.name ?? "your recipe"} to start cooking.`}
            </p>
            <button
              type="button"
              onClick={navigateReturn}
              className="mt-2.5 inline-flex min-h-[44px] items-center justify-center rounded-full bg-ink px-4 text-[13px] font-semibold text-cream"
            >
              Return to {returnRecipe?.name ?? "recipe"}
            </button>
          </Card>
        </div>
      )}

      <ExpensesPanel />

      {/* Two columns from lg up: the record (account, stats, preferences) on
          the left, the things you do with it (recent meals, notifications,
          feedback) on the right. Below lg this is the same single column in
          the same reading order — no stretched phone. */}
      <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-10">
      {/* Column 1 — the record: account, how you cook, what you like. */}
      <div className="min-w-0">

      {/* Account — lightweight, appears where persistence becomes real */}
      <Card className="mb-6 p-5 sm:p-6">
        {account ? (
          <div>
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-[15px] font-bold">
                  {account.displayName ?? account.email}
                </p>
                {account.email && (
                  <p className="mt-0.5 truncate text-[12px] text-muted">{account.email}</p>
                )}
                <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">
                  {syncError
                    ? "The last sync didn't finish — your meals are safe on this device and will retry."
                    : cloudSyncAt
                      ? `Last sync ${new Date(cloudSyncAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}`
                      : "Signed in — meals you mark cooked sync to your account."}
                </p>
              </div>
              <Pill tone={syncError ? "time" : "sage"}>
                {syncError ? "Retry pending" : cloudSyncAt ? "Synced" : "Signed in"}
              </Pill>
            </div>
            {/* Wraps rather than squeezing: four actions cannot share one
                318px row at 390px without breaking their labels. */}
            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="secondary" onClick={syncNow} className="flex-1 whitespace-nowrap">
                <CloudUpload size={15} /> Back up now
              </Button>
              <Button variant="ghost" onClick={signOut} className="whitespace-nowrap">
                <LogOut size={15} /> Sign out
              </Button>
              <Button
                ref={deleteTriggerRef}
                variant="ghost"
                onClick={startDeleteConfirm}
                className="whitespace-nowrap text-flame-text"
              >
                Delete account
              </Button>
              <Button
                variant="ghost"
                onClick={() => router.push("/privacy")}
                className="whitespace-nowrap text-muted"
              >
                Privacy & deletion
              </Button>
            </div>
          </div>
        ) : authOpen ? (
          // On request only: the shared auth card — identical to the welcome
          // gate's form, so the sign-in experience never drifts between
          // the two places it appears.
          <div className="w-full max-w-sm">
            <AuthCard />
            <button
              type="button"
              onClick={() => setAuthOpen(false)}
              className="mt-4 w-full text-center text-[12.5px] font-semibold text-muted underline decoration-line underline-offset-4 transition-colors hover:text-ink"
            >
              Not now — keep cooking as a guest
            </button>
          </div>
        ) : (
          <div className="text-center">
            <span aria-hidden className="text-[28px] leading-none">
              🍲
            </span>
            <h2 className="mt-3 font-display text-display-md font-semibold">
              Keep your kitchen with you
            </h2>
            <p className="mx-auto mt-2 max-w-[36ch] text-[13.5px] leading-relaxed text-muted">
              An account saves the meals you mark cooked, your diet and preferences, and the
              recipes you keep — so they follow you to another device.
            </p>
            <Button variant="primary" onClick={() => setAuthOpen(true)} className="mt-5 w-full">
              Sign in or create an account
            </Button>
            <p className="mt-3 text-[12px] text-muted">
              Optional — everything works without an account.
            </p>
          </div>
        )}
      </Card>

      {/* Account deletion confirmation overlay — shown once the user opts in. */}
      {deleteTarget === "confirm" && (
        <div
          ref={deleteDialogRef}
          aria-modal="true"
          role="dialog"
          aria-labelledby="delete-account-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-ink/70 backdrop-blur-sm"
        >
          <div className="w-full max-w-sm rounded-3xl border border-line bg-surface p-6 shadow-soft">
            <h2 id="delete-account-title" className="font-display text-display-md font-semibold">
              Delete your account?
            </h2>
            <p className="mt-2 text-[14px] leading-relaxed text-muted">
              This permanently deletes your RUCHI account, the meals you synced and your
              notification preferences. This can&apos;t be undone.
            </p>
            {deleteError && (
              <p className="mt-3 text-[13px] text-flame-text" role="status">
                {deleteError}
              </p>
            )}
            <div className="mt-5 flex gap-3">
              <Button
                ref={deleteCancelRef}
                variant="ghost"
                onClick={cancelDelete}
                disabled={deleting}
                className="flex-1"
              >
                Cancel
              </Button>
              <Button
                variant="flame"
                onClick={doDelete}
                disabled={deleting}
                className="flex-1"
              >
                {deleting ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    Deleting…
                  </>
                ) : (
                  "Delete my account"
                )}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* One stats surface for both states — see CookingStatsCard. */}
      <CookingStatsCard
        week={week}
        allTime={
          account && cloudStats
            ? {
                                  meals: cloudStats.mealsCooked,
                // Only the verified aggregate may be shown; anything else is
                // omitted rather than presented as ₹0.
                saved: savings.kind === "verified" ? savings.amount : 0,
                lastCookedAt: cloudStats.lastCompletedAt ?? null,
              }
            : {
                meals: deviceMeals,
                saved: 0,
                lastCookedAt: history[0]?.cookedAt ?? null,
              }
        }
        syncError={syncError}
        signedIn={Boolean(account)}
      />

      {/* Preferences */}
      <div className="mt-8 space-y-7">
        <div>
          <SectionTitle>Name</SectionTitle>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="What should we call you?"
            aria-label="Your name"
            className="w-full max-w-sm scroll-mt-28 rounded-2xl border border-line bg-surface px-4 py-3 text-[16px] shadow-soft outline-none transition-colors focus:border-ink/40 sm:text-[15px]"
          />
        </div>

        <div>
          <SectionTitle>Diet</SectionTitle>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Diet">
            {DIETS.map((d) => (
              <button
                key={d.id}
                onClick={() => setPrefs({ diet: d.id })}
                aria-pressed={prefs.diet === d.id}
                className={optionButton(prefs.diet === d.id)}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>

        <div ref={allergiesRef} id="allergies" tabIndex={-1} className="scroll-mt-24 outline-none">
          <SectionTitle>Allergies</SectionTitle>
          <p className="mb-3 max-w-md text-[13px] leading-relaxed text-muted">
            We hide any dish that contains these — and any dish we can&apos;t confirm is safe.
          </p>
          <p className="mb-3 max-w-md text-[12px] leading-relaxed text-muted">
            This is a filter, not a guarantee: recipes can contain composite
            ingredients, traces or cross-contact we don&apos;t know about. Always
            check labels and the ingredient list before cooking.
          </p>

          {allergyState === "needs_review" && (
            <div
              role="status"
              className="mb-3 max-w-md rounded-2xl border border-line bg-surface-2/70 px-3.5 py-3 text-[12.5px] leading-relaxed text-ink"
            >
              <p className="font-semibold">
                Tell us about allergies before personalized recommendations resume.
              </p>
              <p className="mt-1 text-muted">
                We can&apos;t tell from an empty list whether you have no allergies
                or simply haven&apos;t reviewed them. Select any allergies below,
                or confirm you have none. Recipe pages and general cooking
                guidance stay available meanwhile.
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {inspectAllergySelection(prefs.allergies).known.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setPrefs({ allergyStatus: "confirmed_selection" })}
                    className={optionButton(false)}
                  >
                    Confirm selected allergies
                  </button>
                )}
                {prefs.allergies.length === 0 && (
                  <button
                    type="button"
                    onClick={() => setPrefs({ allergyStatus: "confirmed_none" })}
                    className={optionButton(false)}
                  >
                    I have no allergies
                  </button>
                )}
              </div>
            </div>
          )}

          {allergyState === "unrecognized" && (
            <div
              role="alert"
              className="mb-3 max-w-md rounded-2xl border border-gold/40 bg-gold-soft/70 px-3.5 py-3 text-[12.5px] leading-relaxed text-gold"
            >
              <p className="font-semibold">
                Some saved allergy entries aren&apos;t recognised, so personalized
                recommendations are paused.
              </p>
              <p className="mt-1">
                Remove the entries below (or select the correct allergen above),
                then confirm the remaining selection. Nothing has been changed
                automatically.
              </p>
              <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Unrecognised allergies">
                {unknownAllergies.map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      const next = prefs.allergies.filter((value) => value !== id);
                      // Removing an unknown entry must not silently confirm
                      // whatever remains.
                      setPrefs({ allergies: next, allergyStatus: "needs_review" });
                    }}
                    className={optionButton(true)}
                    aria-label={`Remove unrecognised allergy ${id}`}
                  >
                    {id} ✕
                  </button>
                ))}
              </div>
            </div>
          )}

          {allergyState === "confirmed_none" && (
            <p className="mb-3 max-w-md text-[12.5px] leading-relaxed text-muted">
              No allergies confirmed. You can add one at any time — recommendations
              update after the change.
            </p>
          )}
          {allergyState === "confirmed_selection" && (
            <p className="mb-3 max-w-md text-[12.5px] leading-relaxed text-muted">
              Allergy selection confirmed. Recommendations hide these and any dish
              we can&apos;t confirm is safe.
            </p>
          )}

          {serverAllergyStatus !== null && (
            <div className="mb-3 max-w-md rounded-2xl border border-line bg-surface-2/70 px-3.5 py-3 text-[12.5px] leading-relaxed">
              <p className="font-semibold">
                {serverAllergyStatus === "legacy"
                  ? "Your account has no saved allergy preferences yet."
                  : serverAllergyStatus === "unrecognized"
                    ? "Your account has allergy entries this app doesn't recognise."
                    : "Your account has different allergy preferences."}
              </p>
              <p className="mt-1 text-muted">
                {serverAllergyStatus === "legacy"
                  ? "This device's selections are unchanged. Review and confirm them to save them to your account."
                  : `Saved on your account: ${
                      serverAllergyLabels.length > 0
                        ? serverAllergyLabels.join(", ")
                        : "none"
                    }. On this device: ${
                      localAllergyLabels.length > 0
                        ? localAllergyLabels.join(", ")
                        : "none"
                    }. Recommendations stay paused until you choose. Nothing was changed automatically.`}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setPrefs({
                      allergies: serverAllergies ?? [],
                      allergyStatus: "needs_review",
                    })
                  }
                  className={optionButton(false)}
                >
                  Use account values
                </button>
                {unknownAllergies.length === 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setPrefs({
                        allergyStatus:
                          inspectAllergySelection(prefs.allergies).known.length > 0
                            ? "confirmed_selection"
                            : "confirmed_none",
                      })
                    }
                    className={optionButton(false)}
                  >
                    Keep device values
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2" role="group" aria-label="Allergies">
            {ALLERGENS.map((a) => {
              const selected = prefs.allergies.includes(a.id);
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => {
                    const next = selected
                      ? prefs.allergies.filter((id) => id !== a.id)
                      : [...prefs.allergies, a.id];
                    setPrefs({
                      allergies: next,
                      // Clearing the final recognised allergy requires the
                      // explicit "I have no allergies" confirmation above.
                      allergyStatus: next.length === 0 ? "needs_review" : "confirmed_selection",
                    });
                  }}
                  aria-pressed={selected}
                  className={optionButton(selected)}
                >
                  {a.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <SectionTitle>Cooking skill</SectionTitle>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Cooking skill">
            {SKILLS.map((s) => (
              <button
                key={s.id}
                onClick={() => setPrefs({ skill: s.id })}
                aria-pressed={prefs.skill === s.id}
                className={optionButton(prefs.skill === s.id)}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <SectionTitle>Fitness goal</SectionTitle>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Fitness goal">
            {GOALS.map((g) => (
              <button
                key={g.id}
                onClick={() => setPrefs({ fitnessGoal: g.id })}
                aria-pressed={prefs.fitnessGoal === g.id}
                className={optionButton(prefs.fitnessGoal === g.id)}
              >
                {g.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-6 sm:grid-cols-2">
          <div>
            <SectionTitle>Default servings</SectionTitle>
            <div className="flex gap-2" role="group" aria-label="Default servings">
              {([1, 2, 3, 4, 6] as People[]).map((p) => (
                <button
                  key={p}
                  onClick={() => setPrefs({ defaultServings: p })}
                  aria-pressed={prefs.defaultServings === p}
                  className={`h-12 flex-1 rounded-2xl border text-[15px] font-semibold transition-all ${
                    prefs.defaultServings === p
                      ? "border-ink bg-ink text-cream shadow-soft"
                      : "border-line bg-surface hover:border-line-strong"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div>
            <SectionTitle>Budget per meal</SectionTitle>
            <div className="flex gap-2" role="group" aria-label="Budget per meal">
              {([50, 100, 150, 200] as BudgetPerMeal[]).map((b) => (
                <button
                  key={b}
                  onClick={() => setPrefs({ budget: b })}
                  aria-pressed={prefs.budget === b}
                  className={`h-12 flex-1 rounded-2xl border text-[15px] font-semibold transition-all ${
                    prefs.budget === b
                      ? "border-ink bg-ink text-cream shadow-soft"
                      : "border-line bg-surface hover:border-line-strong"
                  }`}
                >
                  ₹{b === 200 ? "200+" : b}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      </div>

      {/* Column 2 — what you do with it: recent meals, notifications, feedback. */}
      <div className="min-w-0">
      {/* Recent meals */}
      <div className="mt-9 lg:mt-0">
        <SectionTitle>Recent meals</SectionTitle>
        {history.length === 0 ? (
          <Card className="p-5">
            <p className="text-[15px] font-semibold">Your first RUCHI meal will appear here.</p>
            <p className="mt-1 text-[13.5px] leading-relaxed text-muted">
              Pick something from your kitchen whenever you&apos;re ready — nothing to keep up with.
            </p>
          </Card>
        ) : (
          <div className="space-y-2">
            {history.slice(0, 8).map((h) => {
              const r = RECIPES.find((x) => x.id === h.recipeId);
              // Persisted rows carry no availability metadata. A recorded 0
              // cannot be told apart from a coercing fallback, so the legacy
              // boundary marks it unavailable and the row renders `—`.
              const proteinTracked = isNutrientAvailable(
                normalizeNutrition({ protein: h.proteinG }, { origin: "history" })
                  .availability,
                "protein",
              );
              return (
                <Card key={h.id} className="p-4">
                  <div className="flex items-start gap-3">
                    {r ? (
                      <FoodVisual recipe={r} emojiClassName="text-2xl" className="h-11 w-11 shrink-0 rounded-xl" />
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-cream-deep text-xl">🍽️</div>
                    )}
                    <div className="min-w-0 flex-1">
                      {/* Two lines before truncating: "Paneer Egg Bhurji"
                          must never become "Paneer …" at 390px. */}
                      <p className="line-clamp-2 text-[15px] font-semibold leading-snug">
                        {r?.name ?? h.recipeName}
                      </p>
                      <p className="mt-0.5 text-[12.5px] text-muted">
                        {cookedDateLabel(h.cookedAt)} · {h.servings} serving
                        {h.servings > 1 ? "s" : ""}
                      </p>
                      <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12.5px]">
                        <span className="font-semibold text-sage">
                          {proteinTracked ? `${h.proteinG}g protein` : "— protein"}
                        </span>
                        {savedNow(h) > 0 && (
                          <span className="text-gold-text">est. ₹{savedNow(h)} saved</span>
                        )}
                      </p>
                    </div>
                    <button
                      onClick={() => go("cooking", { recipeId: h.recipeId })}
                      disabled={!r}
                      className="mt-0.5 inline-flex min-h-11 shrink-0 items-center rounded-full bg-flame-soft px-3.5 text-[12.5px] font-bold text-flame-text transition-colors hover:bg-flame hover:text-white disabled:pointer-events-none disabled:opacity-40"
                      aria-label={`Cook ${r?.name ?? h.recipeName} again`}
                    >
                      Cook again
                    </button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Notifications — quiet opt-in, defaults OFF */}
      {account && <NotificationOptIn />}

      {/* Beta feedback (signed-in only) — minimal, append-only, no personal data */}
      {account && (
        <div className="mt-9">
          <SectionTitle>Feedback</SectionTitle>
          <Card className="p-5 sm:p-6">
            <p className="text-sm text-muted">
              Something off? A recipe, an instruction, a confusing screen — tell us
              and it gets fixed. No personal data is collected.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {FEEDBACK_TOPICS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setFeedbackTopic(t.id)}
                  aria-pressed={feedbackTopic === t.id}
                  className={`rounded-full border px-3 py-2 text-[13px] font-medium transition-colors ${
                    feedbackTopic === t.id
                      ? "border-ink bg-ink text-cream"
                      : "border-line bg-surface text-ink hover:border-line-strong"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <textarea
              value={feedbackText}
              onChange={(e) => setFeedbackText(e.target.value.slice(0, 1000))}
              placeholder={FEEDBACK_PLACEHOLDER[feedbackTopic] ?? "Tell us what happened…"}
              rows={3}
              maxLength={1000}
              aria-label="Feedback message"
              className="mt-3 w-full resize-none rounded-2xl border border-line bg-surface p-3.5 text-[14px] leading-relaxed shadow-soft outline-none transition-colors focus:border-ink/50"
            />
            <div className="mt-3 flex items-center justify-between gap-3">
              <span className="text-[12px] text-muted" role="status" aria-live="polite">
                {feedbackStatus === "sent"
                  ? "Got it — thank you."
                  : feedbackStatus === "error"
                    ? "Couldn't send just now. Check your connection and try again."
                    : feedbackStatus === "unconfigured"
                      ? "Feedback needs a Supabase-backed account."
                      : `${feedbackText.trim().length}/1000`}
              </span>
              <Button
                onClick={submitFeedback}
                disabled={
                  feedbackStatus === "sending" ||
                  feedbackText.trim().length < 3 ||
                  feedbackText.trim().length > 1000
                }
              >
                {feedbackStatus === "sending" ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  "Send"
                )}
              </Button>
            </div>
          </Card>
        </div>
      )}

      </div>
      </div>

      <p className="mt-12 text-center text-[12px] leading-relaxed text-muted">
        RUCHI gives estimates, not medical or financial advice.{' '}
        <button
          type="button"
          onClick={() => router.push("/privacy")}
          className="underline hover:text-ink"
        >
          Privacy & account deletion
        </button>
      </p>
    </div>
  );
}

// ── Notification opt-in — quiet, explicit, defaults OFF ──────
// One row per channel the product can eventually deliver through.
// Web push is the only live-planned channel; the others are placeholders
// that stay inert until their adapters exist (docs/NOTIFICATION_LAYER.md).

const NOTIF_CHANNELS: { id: NotificationChannel; label: string; hint: string; live: boolean }[] = [
  { id: "web_push", label: "Dinner nudges", hint: "When your kitchen has a real idea — rarely, never spam.", live: true },
];

function NotificationOptIn() {
  const channels = useRuchi((s) => s.notificationChannels);
  const setChannel = useRuchi((s) => s.setNotificationChannel);
  const account = useRuchi((s) => s.account);
  const [pushState, setPushState] = useState<"idle" | "working" | "error">("idle");
  const [pushNote, setPushNote] = useState<string | null>(null);

  const toggleWebPush = async (next: boolean) => {
    setPushState("working");
    setPushNote(null);
    let outcome: SubscribeOutcome;
    if (next) {
      outcome = await enableWebPush();
    } else {
      outcome = await disableWebPush();
    }
    if (outcome.ok) {
      setChannel("web_push", next);
      setPushState("idle");
      return;
    }
    setPushState("error");
    if (outcome.reason === "denied") {
      setPushNote("Notifications are blocked in your browser settings.");
    } else if (outcome.reason === "unsupported") {
      setPushNote("This browser can't do push notifications.");
    } else if (outcome.reason === "unconfigured") {
      setPushNote("Push isn't set up on the server yet — try again later.");
    } else {
      setPushNote("Couldn't save that just now — try again in a moment.");
    }
  };

  return (
    <Card className="mt-9 p-5 sm:p-6">
      <SectionTitle
        right={
          <span className="text-[11px] font-medium uppercase tracking-wide text-muted">optional</span>
        }
      >
        Notifications
      </SectionTitle>
      <div className="mt-3 space-y-3">
        {NOTIF_CHANNELS.map((ch) => {
          const on = channels[ch.id] === true;
          const isWebPush = ch.id === "web_push";
          const busy = isWebPush && pushState === "working";
          const disabled = !ch.live || (isWebPush && busy);
          return (
            <div key={ch.id} className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className={`text-[14.5px] font-semibold ${ch.live ? "" : "text-muted"}`}>
                  {ch.label}
                </p>
                <p className="mt-0.5 text-[12.5px] text-muted">{ch.hint}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-label={`${ch.label} notifications`}
                disabled={disabled}
                onClick={() => {
                  if (isWebPush && account) {
                    void toggleWebPush(!on);
                  } else if (isWebPush) {
                    // Signed out: store the preference locally; the
                    // subscription flow runs when they sign in.
                    setChannel("web_push", !on);
                  } else {
                    setChannel(ch.id, !on);
                  }
                }}
                className={`relative h-8 w-14 shrink-0 rounded-full transition-colors duration-200 disabled:opacity-40 after:absolute after:-inset-2 after:content-[''] ${
                  on ? "bg-sage" : "bg-line-strong"
                }`}
              >
                <span
                  aria-hidden
                  className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow-soft transition-all duration-200 ${
                    on ? "left-7" : "left-1"
                  }`}
                />
              </button>
            </div>
          );
        })}
      </div>
      {pushNote && (
        <p className="mt-3 text-[12.5px] text-flame-text" role="status">
          {pushNote}
        </p>
      )}
      <div className="mt-4">
        <NotificationOpportunityToggles />
      </div>
      <CheckNowRow />
      <p className="mt-4 border-t border-line pt-3 text-[12px] leading-relaxed text-muted">
        Off by default. If you turn these on, RUCHI will only reach out when it has
        something genuinely useful — and a quiet-hours limit always applies.
      </p>
      <p className="mt-2 text-[12px] leading-relaxed text-muted">
        Timer alerts are separate: a timer you start in Cooking Mode alerts when it
        reaches zero, even if dinner nudges are off. They follow your browser
        notification permission, not this switch.
      </p>
    </Card>
  );
}

// ── Notification Opportunity Toggles (spec §13) ───────────────
// A compact per-type controller inside the existing Notifications card.
// Everything sensible is grouped around the user's real preferences;
// the master switch is the only global.

const OPPORTUNITY_TYPES: {
  type: NotificationOpportunityType;
  label: string;
  hint: string;
  group: string;
}[] = [
  { type: "resume_cooking", label: "Cooking reminders", hint: "Wake me if I pause a dish mid-cook.", group: "calendar" },
  { type: "explicit_followup", label: "Follow-ups", hint: "From things I did in the app straight away.", group: "interactive" },
  { type: "ingredient_opportunity", label: "Meal ideas from my kitchen", hint: "Sent only from the real ingredients on my counters.", group: "kitchen" },
  { type: "cook_again", label: "Cook again", hint: "Round two on the dishes I already made.", group: "kitchen" },
  { type: "contextual_meal", label: "Meal timing", hint: "Based on when I actually cook, never habits.", group: "calendar" },
  { type: "discover_opportunity", label: "New ideas", hint: "Real Discover categories, one per week.", group: "exploration" },
  { type: "personality", label: "A little personality", hint: "Very occasional — will not dominate.", group: "tone" },
];

function NotificationOpportunityToggles() {
  const prefs = useRuchi((s) => s.notificationTypePrefs);
  const setType = useRuchi((s) => s.setNotificationType);
  const account = useRuchi((s) => s.account);

  return (
    <div className="mt-4 border-t border-line pt-4">
      <div className="flex items-center justify-between gap-4">
        <SectionTitle right={
          <span className="text-[11px] font-medium uppercase tracking-wide text-muted">optional</span>
        }>
          What RUCHI may nudge you about
        </SectionTitle>
        <span className="text-[12px] text-muted">
          Defaults ON for the useful ones; personality is off by default.
        </span>
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {OPPORTUNITY_TYPES.map(({ type, label, hint }) => {
          const on = prefs[type] !== false; // absent = default ON
          return (
            <button key={type} type="button"
              onClick={() => { if (account) setType(type, !on); }}
              aria-pressed={on}
              aria-label={`Toggle ${label}`}
              className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition-all ${`${on ? "border-sage bg-sage/5" : "border-line bg-surface"}`}`}>
              <div className="min-w-0">
                <p className="text-[14px] font-semibold truncate">{label}</p>
                <p className="mt-0.5 text-[12px] text-muted">{hint}</p>
              </div>
              <span className={`relative h-8 w-14 shrink-0 rounded-full transition-colors duration-200 after:absolute after:-inset-2 after:content-[''] ${on ? "bg-sage" : "bg-line-strong"}`}>
                <span aria-hidden
                  className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow-soft transition-all duration-200 ${on ? "left-7" : "left-1"}`} />
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-[12px] leading-relaxed text-muted">
        Nothing here is a guilt trip. If RUCHI reaches out, it has to be
        worth your time — and it will always respect your quiet hours.
      </p>
    </div>
  );
}

// ── Check now — the daily check, on demand ───────────────────
// Same pipeline, policy and ledger as the scheduled 6 pm run, scoped
// to the caller's own account and triggered by them. The policy layer
// (1/day, 2/week, cooldowns, dedup) makes repeated presses harmless:
// after the first real send, a second press is an honest "nothing to
// send". Shown only for signed-in users with push enabled.

const CHECK_NOW_FALLBACK = "Couldn't run the check just now. Try again in a moment.";

const CHECK_NOW_NOTES: Record<string, string> = {
  delivered: "Done — a nudge is on its way. 📬",
  suppressed: "Done — nothing worth sending right now.",
  skipped: "Done — nothing worth sending right now.",
  pruned: "The check ran, but your saved subscription looks stale — turn push off and on to fix it.",
  failed: "The check ran, but delivery didn't go through. Try again later.",
  not_opted_in: "Push isn't active on this device yet — turn on Dinner nudges first.",
  error: CHECK_NOW_FALLBACK,
};

function checkNowNote(outcome: string): string {
  return CHECK_NOW_NOTES[outcome] ?? CHECK_NOW_FALLBACK;
}

function CheckNowRow() {
  const account = useRuchi((s) => s.account);
  const webPushOn = useRuchi((s) => s.notificationChannels.web_push === true);
  const [state, setState] = useState<"idle" | "checking" | "done">("idle");
  const [note, setNote] = useState<string | null>(null);

  if (!account || !webPushOn) return null;

  const run = async () => {
    setState("checking");
    setNote(null);
    try {
      const supabase = getSupabase();
      const session = supabase ? (await supabase.auth.getSession()).data.session : null;
      const token = session?.access_token;
      if (!supabase || !token) {
        setState("done");
        setNote(CHECK_NOW_FALLBACK);
        return;
      }
      const res = await fetch("/api/notifications/check-now", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      });
      const json = res.ok ? ((await res.json()) as { outcome?: string }) : null;
      const outcome = json?.outcome ?? "error";
      setState("done");
      setNote(checkNowNote(outcome));
    } catch {
      setState("done");
      setNote(CHECK_NOW_FALLBACK);
    }
  };

  return (
    <div className="mt-4 border-t border-line pt-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[14px] font-semibold">Check now</p>
          <p className="mt-0.5 text-[12px] text-muted">
            Run RUCHI&apos;s usual check right now — same limits as always.
          </p>
        </div>
        <Button onClick={() => void run()} disabled={state === "checking"}>
          {state === "checking" ? <Loader2 size={15} className="animate-spin" /> : "Check"}
        </Button>
      </div>
      {note && (
        <p className="mt-2 text-[12.5px] text-muted" role="status">
          {note}
        </p>
      )}
    </div>
  );
}

// ── Real Cooking Stats (server-authoritative) ────────────────
// Numbers come from the cooking_stats view over the user's real
// completion records — never localStorage, never demo values. Savings
// are the engine's estimate vs the catalog's delivery comparison,
// derived server-side. Labeled as estimates, as everywhere in RUCHI.

function CookingStatsCard({
  week,
  allTime,
  syncError,
  signedIn,
}: {
  week: ReturnType<typeof weeklyProgress>;
  allTime: { meals: number; saved: number; lastCookedAt: number | null };
  syncError: boolean;
  signedIn: boolean;
}) {
  const hasWeek = week.meals > 0;

  // Nothing has ever been cooked here: no card and no 0/0 — the header
  // already says it, and a zero stat is not information.
  if (!hasWeek && allTime.meals === 0) {
    if (signedIn && syncError) {
      return (
        <Card className="mb-6 p-5">
          <p className="text-[14px] font-semibold">Cooking stats couldn&apos;t load just now.</p>
          <p className="mt-1 text-[13px] text-muted">
            Your meals are safe on this device — the totals will catch up on the next sync.
          </p>
        </Card>
      );
    }
    return null;
  }

  // Only real values become columns, and the grid follows the count: no
  // invented ₹0 and no empty third cell.
  const metrics = [
    {
      key: "meals",
      value: <NumberFlow value={week.meals} />,
      label: "meals · 7 days",
      tone: "",
    },
    week.protein > 0 && {
      key: "protein",
      value: <NumberFlow value={week.protein} suffix="g" />,
      label: "protein tracked",
      tone: "text-sage",
    },
    week.saved > 0 && {
      key: "saved",
      value: <NumberFlow value={week.saved} prefix="₹" />,
      label: "est. saved",
      tone: "text-gold-text",
    },
  ].filter(Boolean) as { key: string; value: ReactNode; label: string; tone: string }[];

  const fmtDate = (ms: number) =>
    new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short" });

  return (
    <Card className="mb-6 p-5 sm:p-6">
      <SectionTitle
        right={
          <span className="text-[11px] font-medium uppercase tracking-wide text-muted">
            last 7 days
          </span>
        }
      >
        Your cooking
      </SectionTitle>

      {hasWeek ? (
        <div
          className={`mt-3 grid gap-4 ${metrics.length === 2 ? "grid-cols-2" : "grid-cols-3"}`}
        >
          {metrics.map((m) => (
            <div key={m.key}>
              <p className={`font-display text-[26px] font-semibold leading-none ${m.tone}`}>
                {m.value}
              </p>
              <p className="mt-1.5 text-[11px] font-medium uppercase tracking-wide text-muted">
                {m.label}
              </p>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-2 text-[13.5px] text-muted">
          Nothing marked cooked in the last 7 days.
        </p>
      )}

      {allTime.meals > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-3.5 text-[12.5px]">
          <span className="font-semibold text-ink-soft">
            {allTime.meals} meal{allTime.meals === 1 ? "" : "s"}{" "}
            {signedIn ? "all time" : "on this device"}
          </span>
          {allTime.saved > 0 && (
            <span className="text-gold-text">
              est. ₹{allTime.saved.toLocaleString("en-IN")} saved
            </span>
          )}
          {allTime.lastCookedAt && (
            <span className="text-muted">last cook {fmtDate(allTime.lastCookedAt)}</span>
          )}
        </div>
      )}

      <p className="mt-3 text-[12px] leading-relaxed text-muted">
        Counted from the meals you mark cooked — one per dish per day. Protein is what the recipe
        provides, not a record of what you ate. Savings are estimates, not a bank statement.
        {signedIn ? "" : " Sign in to keep these with your account."}
      </p>
    </Card>
  );
}

function ExpensesPanel() {
  const go = useScreen((s) => s.go);
  const expenses = useHousehold((s) => s.expenses);
  const budget = useHousehold((s) => s.prefs.monthlyBudgetPaise);
  const householdSize = useHousehold((s) => s.prefs.householdSize);
  const prices = useHousehold((s) => s.prices);
  const setBudget = useHousehold((s) => s.setBudget);
  const history = useRuchi((s) => s.history);

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime();
  const spent = expenses.filter((e) => e.at >= monthStart).reduce((s, e) => s + e.amountPaise, 0);
  const prevSpent = expenses
    .filter((e) => e.at >= prevStart && e.at < monthStart)
    .reduce((s, e) => s + e.amountPaise, 0);
  const meals = history.filter((h) => h.cookedAt >= monthStart).length;
  const daysElapsed = now.getDate();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const avgDaily = daysElapsed > 0 ? Math.round(spent / daysElapsed) : 0;
  const projected = avgDaily * daysInMonth;
  const remaining = budget - spent;
  const categories: { id: "groceries" | "eating-out" | "other"; label: string }[] = [
    { id: "groceries", label: "Groceries" },
    { id: "eating-out", label: "Eating out" },
    { id: "other", label: "Other" },
  ];
  const byCategory = categories.map((c) => ({
    ...c,
    total: expenses
      .filter((e) => e.at >= monthStart && e.category === c.id)
      .reduce((s, e) => s + e.amountPaise, 0),
  }));
  const latestPrice = Object.values(prices).sort((a, b) => b.updatedAt - a.updatedAt)[0];

  return (
    <section className="mb-7 rounded-3xl border border-line bg-surface p-5 shadow-soft lg:mb-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="kicker">Household money</p>
          <h2 className="mt-1 font-display text-[22px] font-semibold">Spending this month</h2>
        </div>
        <button
          type="button"
          onClick={() => go("grocery")}
          className="inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-1.5 rounded-full border border-line px-3 text-[12px] font-semibold"
        >
          <Wallet size={14} aria-hidden /> Grocery calculator
        </button>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div>
          <p className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-muted">Budget</p>
          <label className="mt-1 flex items-center gap-1 rounded-lg border border-line bg-cream/40 px-2 py-1 text-[15px] font-semibold">
            <span className="text-[13px] text-muted">₹</span>
            <input
              inputMode="decimal"
              defaultValue={paiseToRupees(budget)}
              onBlur={(e) => setBudget(rupeesToPaise(Number(e.target.value) || 0))}
              aria-label="Monthly grocery budget in rupees"
              className="w-full bg-transparent text-[16px] font-semibold outline-none sm:text-[13px]"
            />
          </label>
        </div>
        <Metric label="Confirmed" value={formatINR(spent)} />
        <Metric label="Remaining" value={formatINR(remaining)} tone={remaining < 0 ? "flame" : "sage"} />
        <Metric label="Projected month" value={formatINR(projected)} />
        <Metric label="Avg / day" value={formatINR(avgDaily)} />
        <Metric label="Cost / meal" value={meals > 0 ? formatINR(Math.round(spent / meals)) : "—"} />
        <Metric
          label="Cost / person / day"
          value={householdSize > 0 ? formatINR(Math.round(avgDaily / householdSize)) : "—"}
        />
        <Metric
          label="vs last month"
          value={prevSpent > 0 ? `${spent >= prevSpent ? "+" : "−"}${formatINR(Math.abs(spent - prevSpent))}` : "—"}
          tone={spent > prevSpent ? "flame" : "sage"}
        />
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">By category</p>
          <ul className="mt-1.5 space-y-1">
            {byCategory.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2 text-[12.5px]">
                <span className="text-muted">{c.label}</span>
                <span className="font-semibold tabular-nums">{formatINR(c.total)}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl bg-cream/50 p-3">
          <p className="flex items-center gap-1.5 text-[11.5px] font-semibold text-muted">
            <TrendingUp size={13} aria-hidden /> Price records
          </p>
          <p className="mt-1 text-[12px] leading-relaxed text-muted">
            {Object.keys(prices).length > 0
              ? `${Object.keys(prices).length} ingredient prices recorded${
                  latestPrice
                    ? ` · last updated ${new Date(latestPrice.updatedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`
                    : ""
                }.`
              : "No prices recorded yet. The calculator keeps your entered prices — never live market rates."}
          </p>
        </div>
      </div>
      {remaining < 0 && (
        <p className="mt-3 rounded-xl bg-flame-soft px-3 py-2 text-[12px] font-semibold text-flame-deep">
          Over budget by {formatINR(-remaining)}. This is confirmed spending only.
        </p>
      )}
    </section>
  );
}

function Metric({ label, value, tone = "ink" }: { label: string; value: string; tone?: "ink" | "sage" | "flame" }) {
  const color = tone === "sage" ? "text-sage" : tone === "flame" ? "text-flame-deep" : "text-ink";
  return (
    <div>
      <p className="flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-[0.12em] text-muted">
        <IndianRupee size={9} aria-hidden /> {label}
      </p>
      <p className={`mt-0.5 text-[15px] font-semibold tabular-nums ${color}`}>{value}</p>
    </div>
  );
}
