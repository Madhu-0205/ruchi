"use client";

// ─────────────────────────────────────────────────────────────
// RUCHI — Ask RUCHI (the assistant sheet)
// ─────────────────────────────────────────────────────────────
// One sheet, reachable from every cooking surface. It is deliberately a
// conversation, not a search box: the user asks in their own words, in
// English or Telugu, and RUCHI answers with the kitchen it can actually see.
//
// Honesty rules visible in the UI:
//   • When the model is unreachable the answer comes from the deterministic
//     local set and is labelled "Offline answer" — never dressed up as AI.
//   • When neither can answer, the sheet says so and offers real next steps.
//   • The footer states that numbers come from RUCHI's tables, not the model.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowUp, Loader2, Sparkles, X } from "lucide-react";
import { useRuchi } from "@/lib/store";
import { useAsk } from "@/lib/store/ask";
import { useBackClose } from "@/lib/nav/overlay";
import { useFocusTrap } from "@/lib/nav/focus-trap";
import { findIngredient } from "@/lib/data/ingredients";
import { getAssistantService } from "@/lib/ai";
import { answerLocally } from "@/lib/ai/assistant-fallback";
import {
  buildAskContext,
  detectLanguage,
  quickActionsFor,
  sanitizeQuestion,
  type AskLanguage,
} from "@/lib/ai/assistant-context";
import { Chip } from "@/components/ui";

interface Message {
  id: string;
  role: "user" | "assistant" | "note";
  text: string;
  tone?: "reassure" | "instruct" | "rescue";
  /** True when the answer came from the deterministic local set. */
  local?: boolean;
}

let seq = 0;
function nextId(): string {
  seq += 1;
  return `m${seq}`;
}

const LANGUAGE_LABEL: Record<AskLanguage, string> = {
  en: "English",
  te: "తెలుగు",
  "te-latin": "Telugu (English letters)",
};

export default function AskRuchi() {
  const open = useAsk((s) => s.open);
  const prefill = useAsk((s) => s.prefill);
  const close = useAsk((s) => s.close);

  // Browser / Android Back closes this sheet before leaving the screen.
  useBackClose(open, "ask", close);

  const inventory = useRuchi((s) => s.inventory);
  const prefs = useRuchi((s) => s.prefs);

  const reduce = useReducedMotion();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const appliedPrefill = useRef<string | undefined>(undefined);

  // The whitelisted context, rebuilt only when the kitchen or prefs change.
  const ctx = useMemo(
    () =>
      buildAskContext({
        kitchenNames: inventory.map(
          (i) => findIngredient(i.ingredientId)?.name ?? i.ingredientId,
        ),
        servings: prefs.defaultServings,
        budget: prefs.budget,
        diet: prefs.diet,
        allergies: prefs.allergies,
        skill: prefs.skill,
      }),
    [inventory, prefs],
  );

  const language = useMemo(() => detectLanguage(input || lastUserText(messages)), [input, messages]);
  const quick = useMemo(() => quickActionsFor(language), [language]);

  // Prefill from the surface that opened the sheet (a step, a missing item).
  useEffect(() => {
    if (!open) {
      appliedPrefill.current = undefined;
      return;
    }
    if (prefill && prefill !== appliedPrefill.current) {
      appliedPrefill.current = prefill;
      setInput(prefill);
    }
  }, [open, prefill]);

  // Modal keyboard behaviour: focus stays inside, Escape closes, focus returns.
  useFocusTrap(open, dialogRef, { initialFocusRef: inputRef, onEscape: close });

  // Page scroll is locked behind the sheet.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  // Keep the newest turn in view without hijacking the page.
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, busy]);

  const send = useCallback(
    async (raw?: string) => {
      const question = sanitizeQuestion(raw ?? input);
      if (!question || busy) return;

      const asked = detectLanguage(question);
      setMessages((m) => [...m, { id: nextId(), role: "user", text: question }]);
      setInput("");
      setFailed(false);
      setBusy(true);

      try {
        const reply = await getAssistantService().answer({
          question,
          language: asked,
          kitchen: ctx.kitchen,
          servings: ctx.servings,
          budget: ctx.budget,
          diet: ctx.diet,
          allergies: ctx.allergies,
          skill: ctx.skill,
        });

        if (reply) {
          setMessages((m) => [
            ...m,
            {
              id: nextId(),
              role: "assistant",
              text: reply.answer,
              tone: reply.tone,
            },
          ]);
          return;
        }

        // No model answer: use what the app can prove, or say so.
        const local = answerLocally(question, ctx, asked);
        if (local) {
          setMessages((m) => [
            ...m,
            { id: nextId(), role: "assistant", text: local.answer, tone: local.tone, local: true },
          ]);
        } else {
          setFailed(true);
          setMessages((m) => [
            ...m,
            {
              id: nextId(),
              role: "note",
              text: "I couldn't reach RUCHI just now. Your kitchen, recipes and cooking steps still work — try again in a moment.",
            },
          ]);
        }
      } finally {
        setBusy(false);
      }
    },
    [input, busy, ctx],
  );

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="presentation"
          className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-6"
          initial={reduce ? undefined : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={reduce ? undefined : { opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          <div
            aria-hidden
            onClick={close}
            className="absolute inset-0 bg-ink/45 backdrop-blur-[2px]"
          />

          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="ask-ruchi-title"
            initial={reduce ? undefined : { opacity: 0, y: 36 }}
            animate={reduce ? undefined : { opacity: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, y: 24 }}
            transition={{ type: "spring", stiffness: 340, damping: 32 }}
            className="relative flex h-[88dvh] w-full flex-col overflow-hidden rounded-t-[28px] border border-line bg-cream shadow-modal sm:h-[80dvh] sm:max-w-lg sm:rounded-[28px]"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-line px-5 pb-4 pt-5">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-flame-soft text-flame-text">
                  <Sparkles size={18} strokeWidth={2.2} />
                </span>
                <div>
                  <h2
                    id="ask-ruchi-title"
                    className="font-display text-[22px] font-semibold leading-tight text-ink"
                  >
                    Ask RUCHI
                  </h2>
                  <p className="text-[12px] font-medium text-muted">
                    Your kitchen, in your words · అడగండి
                  </p>
                </div>
              </div>
              <button
                onClick={close}
                aria-label="Close Ask RUCHI"
                className="-mr-1 flex h-11 w-11 items-center justify-center rounded-full text-muted transition-colors hover:bg-ink/5 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-flame"
              >
                <X size={18} />
              </button>
            </div>

            {/* Conversation + start chips scroll together so short viewports
                never squeeze the intro card into a clipped sliver. */}
            <div
              ref={listRef}
              className="flex-1 overflow-y-auto px-5 py-4"
              aria-live="polite"
              aria-busy={busy}
            >
              <div className="space-y-3">
                {messages.length === 0 && (
                  <div className="rounded-3xl border border-line bg-surface p-4">
                    <p className="font-display text-[17px] font-semibold text-ink">
                      What are we cooking?
                    </p>
                    <p className="mt-1 text-[13.5px] leading-relaxed text-muted">
                      {ctx.kitchen.length > 0
                        ? `I can see ${ctx.kitchen.slice(0, 4).join(", ")}${
                            ctx.kitchen.length > 4 ? ` and ${ctx.kitchen.length - 4} more` : ""
                          } in your kitchen. Ask me anything — what to cook, what to swap, or what to do next.`
                        : "Tell me what's in your kitchen, or ask me anything about a step you're cooking."}
                    </p>
                  </div>
                )}

                {messages.map((m) =>
                  m.role === "user" ? (
                    <div key={m.id} className="flex justify-end">
                      <p className="max-w-[85%] rounded-2xl rounded-br-md bg-ink px-4 py-2.5 text-[14px] leading-relaxed text-cream">
                        {m.text}
                      </p>
                    </div>
                  ) : m.role === "note" ? (
                    <p
                      key={m.id}
                      className="rounded-2xl border border-line bg-surface/70 px-4 py-2.5 text-[13px] leading-relaxed text-muted"
                    >
                      {m.text}
                    </p>
                  ) : (
                    <div key={m.id} className="flex justify-start">
                      <div
                        className={`max-w-[90%] rounded-2xl rounded-bl-md border px-4 py-3 ${
                          m.tone === "rescue"
                            ? "border-flame/20 bg-flame-soft/60"
                            : "border-line bg-surface"
                        }`}
                      >
                        <p className="text-[14px] leading-relaxed text-ink">{m.text}</p>
                        {m.local && (
                          <p className="mt-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
                            Offline answer
                          </p>
                        )}
                      </div>
                    </div>
                  ),
                )}

                {busy && (
                  <div className="flex items-center gap-2 px-1 text-muted" aria-label="RUCHI is thinking">
                    <Loader2 size={15} className="animate-spin" />
                    <span className="text-[13px]">Thinking…</span>
                  </div>
                )}
              </div>

              {/* Quick actions */}
              {messages.length === 0 && (
                <div className="mt-3 flex flex-wrap gap-2 pb-1">
                  {quick.map((a) => (
                    <Chip key={a.id} onClick={() => void send(a.prompt)} className="text-[13px]">
                      {a.label}
                    </Chip>
                  ))}
                </div>
              )}
            </div>

            {/* Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send();
              }}
              className="border-t border-line bg-cream px-4 pb-[max(env(safe-area-inset-bottom),14px)] pt-3"
            >
              <p className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
                Replying in {LANGUAGE_LABEL[language]}
              </p>
              <div className="flex items-end gap-2">
                <input
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="I have rice, eggs and onions…"
                  aria-label="Ask RUCHI a question"
                  maxLength={500}
                  className="min-h-[48px] flex-1 rounded-2xl border border-line bg-surface px-4 text-[16px] text-ink placeholder:text-muted/80 focus:border-line-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-flame/40 sm:text-[15px]"
                />
                <button
                  type="submit"
                  disabled={busy || sanitizeQuestion(input).length === 0}
                  aria-label="Send question"
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-flame-cta text-white shadow-cta transition-colors hover:bg-flame-deep disabled:opacity-40"
                >
                  <ArrowUp size={19} strokeWidth={2.4} />
                </button>
              </div>
              <p className="mt-2 px-1 text-[11.5px] leading-relaxed text-muted">
                {failed
                  ? "Couldn't reach the assistant. Nutrition, cost and cooking steps still work offline."
                  : "Nutrition, cost and savings always come from RUCHI's own tables — never from the assistant."}
              </p>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * The last thing the user said, so the reply-language hint keeps following
 * the conversation instead of resetting while the composer is empty.
 */
function lastUserText(messages: Message[]): string {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i]!.role === "user") return messages[i]!.text;
  }
  return "";
}
