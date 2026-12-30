"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Camera,
  Check,
  ImageIcon,
  Keyboard,
  Plus,
  ScanLine,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { Button, Card, Chip, GlassSurface, Note, SectionTitle } from "@/components/ui";
import { visionDebug, getLastVisionFallback } from "@/lib/ai/observability";
import { useScreen } from "@/lib/store/screens";
import { useRuchi } from "@/lib/store";
import { useHousehold } from "@/lib/store/household";
import { pantryCategoryFor } from "@/lib/household/pantry";
import type { GroceryUnit } from "@/lib/household/units";
import { INGREDIENTS, findIngredient } from "@/lib/data/ingredients";
import { parseIngredientText } from "@/lib/engine/parse";
import { track } from "@/lib/engine/analytics";
import { pushLastAction } from "@/lib/auth/supabase-data";
import { getVisionService, prepareImageForVision } from "@/lib/ai";
import {
  classifyVisionError,
  isTransientScanError,
  scanErrorForSession,
} from "@/lib/ai/errors";
import { visionAnalysisToRows } from "@/lib/ai/scan";
import {
  changeConfirmItem,
  confirmItem,
  kitchenSelection,
  type ConfirmItem,
} from "@/lib/scan/confirm";
import { scanPhaseAfter, type ScanPhase } from "@/lib/scan/phase";
import { photoAccessFor, photoAccessMessage } from "@/lib/scan/photo-access";
import type { VisionAnalysis } from "@/lib/ai";
import { isIntentGoalChipId } from "@/lib/types";
import type { GoalChipId } from "@/lib/types";

// ── Flow states ─────────────────────────────────────────────
// capture → analyzing → confirm → (home with recommendations)

const GOAL_CHIPS: { id: GoalChipId; label: string }[] = [
  { id: "high-protein", label: "💪 High Protein" },
  { id: "quick", label: "⚡ Under 15 min" },
  { id: "budget", label: "💰 Under ₹100" },
  { id: "healthy", label: "🥗 Healthy" },
];

const ANALYZING_LINES = [
  "Looking through your kitchen...",
  "Finding what you can make...",
  "Counting the eggs...",
  "Checking what's ripe...",
  "Almost there...",
];

function emojiFor(idOrName: string): string {
  const ing = findIngredient(idOrName) ?? INGREDIENTS.find((i) => i.name === idOrName);
  const map: Record<string, string> = {
    egg: "🥚", paneer: "🧀", tomato: "🍅", onion: "🧅", potato: "🥔",
    rice: "🍚", bread: "🍞", curd: "🥛", milk: "🥛", carrot: "🥕",
    "green-chili": "🌶️", capsicum: "🫑", lemon: "🍋", "chicken-breast": "🍗",
    "coriander-leaves": "🌿", spinach: "🥬", cabbage: "🥬", peas: "🫛",
    "spring-onion": "🧅", garlic: "🧄", ginger: "🫚", butter: "🧈",
    "toor-dal": "🟡", "moong-dal": "🟢", oats: "🥣", poha: "🍚", atta: "🌾",
  };
  return map[ing?.id ?? idOrName] ?? "🥘";
}

export default function ScanScreen() {
  const back = useScreen((s) => s.back);
  const go = useScreen((s) => s.go);
  const addItem = useRuchi((s) => s.addItem);
  const account = useRuchi((s) => s.account);
  const authReady = useRuchi((s) => s.authReady);
  // Selected at the top level (never inside the handler) so the action
  // reference is stable across renders.
  const setPendingScanGoals = useRuchi((s) => s.setPendingScanGoals);

  const [phase, setPhase] = useState<ScanPhase>("capture");
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [items, setItems] = useState<ConfirmItem[]>([]);
  const [analysisLine, setAnalysisLine] = useState(0);
  const [goals, setGoals] = useState<GoalChipId[]>(["high-protein"]);
  const [textValue, setTextValue] = useState("");
  const [newItemName, setNewItemName] = useState("");
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  // The row whose "Yes" could not be matched to the catalog — shown inline
  // until the user corrects or removes it.
  const [unmappedKey, setUnmappedKey] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const visionAbortRef = useRef<AbortController | null>(null);
  // Monotonic generation of the analyze chain — see startAnalyze.
  const visionGenerationRef = useRef(0);
  // How the last photo arrived (camera vs upload) — reused by retry so
  // analytics stays truthful when the same photo is analyzed again.
  const lastSourceRef = useRef<"camera" | "upload">("upload");

  // Rotating analysis copy — "no generic loading screens"
  useEffect(() => {
    if (phase !== "analyzing") return;
    const t = setInterval(
      () => setAnalysisLine((i) => (i + 1) % ANALYZING_LINES.length),
      1400,
    );
    return () => clearInterval(t);
  }, [phase]);

  // Leave the flow → cancel any in-flight vision request.
  useEffect(() => {
    return () => {
      visionGenerationRef.current += 1; // orphan any in-flight chain
      visionAbortRef.current?.abort();
    };
  }, []);

  const startAnalyze = useCallback(
    async (dataUrl: string, source: "camera" | "upload") => {
      setPreviewUrl(dataUrl);
      setPhase("analyzing");
      setError(null);
      track("ingredient_scan_started", { source });

      // Generation gate: aborting the previous fetch stops its NETWORK work,
      // but a chain that already resumed past an await would still run its
      // setPhase afterwards — a stale phase landing after a newer chain's
      // state corrupts the AnimatePresence phase keys (stuck exit ghosts,
      // then insertBefore/removeChild NotFoundError on the next commit).
      // One monotonically-increasing generation makes every stale chain a
      // no-op at each resumption point.
      const generation = ++visionGenerationRef.current;
      visionAbortRef.current?.abort();
      const controller = new AbortController();
      visionAbortRef.current = controller;
      const stale = () => generation !== visionGenerationRef.current || controller.signal.aborted;

      let analysis: VisionAnalysis | null = null;
      let thrownReason: string | null = null;
      try {
        analysis = await getVisionService().detectIngredients({
          imageDataUrl: dataUrl,
          userText: textValue.trim() || undefined,
          signal: controller.signal,
        });
      } catch (err) {
        // NEVER swallow: classify the failure so the UI can be honest.
        // The service already collapses most failures to null (and records
        // the fine-grained reason); this catch only fires if something the
        // service did not guard threw.
        const failure = classifyVisionError(err);
        if (failure.kind === "abort") {
          return; // user left / cancelled — stay quiet
        }
        thrownReason = failure.kind;
        console.error("[RUCHI-VISION] service_threw:", err);
        analysis = null;
      }

      if (stale()) return; // superseded by a newer request or the user left

      if (!analysis) {
        // Hard failure — scanner unavailable, network, config, or auth.
        // Read the reason the service recorded so we never blame the photo
        // for a network/configuration problem that has nothing to do with it.
        const reason = thrownReason ?? getLastVisionFallback();
        // The route only says "auth required". Distinguish a guest from an
        // expired session using the client's own signed-in state.
        setError(
          scanErrorForSession(reason, Boolean(useRuchi.getState().account)),
        );
        setPhase(scanPhaseAfter("scan-failed"));
        return;
      }

      // Preserve uncertain guesses (unmapped model names) as rows the user
      // confirms or corrects — never silently drop them.
      const rows = visionAnalysisToRows(analysis);
      if (rows.length === 0) {
        setError("nothing-found");
        setPhase(scanPhaseAfter("scan-failed"));
        return;
      }

      setItems(rows);
      setPhase("confirm");
      track("ingredient_added", { via: "photo", detected: analysis.ingredients.length });
    },
    [textValue],
  );

  const onFilePicked = useCallback(
    async (file: File | undefined, source: "camera" | "upload") => {
      if (!file) return;
      visionDebug("image-selected", {
        source,
        type: file.type,
        bytes: file.size,
      });
      lastSourceRef.current = source;
      const prep = await prepareImageForVision(file);
      if (!prep.ok) {
        visionDebug(`fallback-reason=image_prep_${prep.reason}`);
        setError(prep.reason === "too-large" ? "too-big" : "bad-image");
        return;
      }
      // Invalidate any chain still in flight from a previous photo: the new
      // generation is assigned inside startAnalyze, and the pre-await decode
      // above must not let an older chain's post-await state win either.
      visionGenerationRef.current += 1;
      visionDebug("image-preprocessed", {
        width: prep.width,
        height: prep.height,
        bytes: prep.bytes,
      });
      void startAnalyze(prep.dataUrl, source);
    },
    [startAnalyze],
  );

  const removeFromList = (key: string) => {
    setItems((xs) => xs.filter((x) => x.key !== key));
    if (unmappedKey === key) setUnmappedKey(null);
  };
  // "Yes" is a real confirmation: it must map the row to a catalog id. If it
  // cannot, the row stays unresolved and the UI says so — it is never marked
  // confirmed and then dropped at the recommendation step.
  const markCertain = (key: string) => {
    const target = items.find((x) => x.key === key);
    if (!target) return;
    const result = confirmItem(target);
    if (!result.ok) {
      setUnmappedKey(key);
      return;
    }
    setUnmappedKey(null);
    setItems((xs) => xs.map((x) => (x.key === key ? result.item : x)));
  };
  // "Change" on an uncertain guess: swap it for a corrected catalog name.
  const changeItem = (key: string, newName: string) => {
    const target = items.find((x) => x.key === key);
    if (!target) return;
    const result = changeConfirmItem(target, newName);
    if (!result.ok) {
      setUnmappedKey(key);
      return;
    }
    setUnmappedKey(null);
    setItems((xs) => xs.map((x) => (x.key === key ? result.item : x)));
    setEditingKey(null);
    setEditValue("");
  };
  const editQuantity = (key: string, q: string) =>
    setItems((xs) => xs.map((x) => (x.key === key ? { ...x, quantity: q || undefined } : x)));

  const addNamed = (name: string) => {
    const parsed = parseIngredientText(name);
    if (parsed.length === 0) return;
    setItems((xs) => [
      ...xs,
      ...parsed
        .filter((p) => !xs.some((x) => x.id === p.ingredient.id))
        .map((p) => ({
          key: `${p.ingredient.id}-manual-${Date.now()}`,
          id: p.ingredient.id,
          name: p.ingredient.name,
          quantity: p.estimatedQty,
          uncertain: false,
        })),
    ]);
    setNewItemName("");
  };

  const confirmAndRecommend = () => {
    // One authority decides what is saved: catalog-backed, explicitly
    // confirmed rows only. Anything excluded is visible in `unresolved`, and
    // the CTA stays disabled until the user has resolved every row.
    const selection = kitchenSelection(items);
    if (selection.ids.length === 0 || selection.unresolved.length > 0) return;
    for (const id of selection.ids) addItem(id);
    // Also land the confirmed rows in the household pantry. Quantities are
    // whatever the user confirmed (often blank); a photo never invents a
    // weight, so an absent quantity stays explicitly unknown.
    for (const item of items) {
      if (!item.id || !selection.ids.includes(item.id)) continue;
      const raw = (item.quantity ?? "").trim().toLowerCase();
      const numeric = Number.parseFloat(raw);
      const unitMatch = raw.match(/(kg|g|ml|l|packet|piece|pieces|dozen)/);
      const unit: GroceryUnit = unitMatch
        ? unitMatch[1] === "pieces"
          ? "piece"
          : (unitMatch[1] as GroceryUnit)
        : "piece";
      useHousehold.getState().addPantryItem({
        ingredientId: item.id,
        name: item.name ?? item.id,
        quantity: Number.isFinite(numeric) ? numeric : null,
        unit,
        category: pantryCategoryFor(item.id),
      });
    }
    track("ingredient_scan_completed", { count: selection.ids.length });
    track("ingredients_added", { count: selection.ids.length, via: "scan" });
    // Honest EXPLICIT_FOLLOWUP signal: the user JUST scanned and confirmed
    // real ingredients (fire-and-forget; own-row scoped by RLS).
    void pushLastAction({ kind: "scan", at: Date.now() });
    // Hand the confirmed goals to the home screen through the store's
    // revisioned transfer — the ONE authoritative channel, published before
    // navigating so home can never mount ahead of it. Every selection is
    // published, the empty one included: clearing all chips is a real goal
    // selection, not the absence of one. Only ids the scan screen actually
    // exposes as chips are forwarded; any other intent stays behind until
    // the scan UI grows to offer it.
    setPendingScanGoals(goals.filter(isIntentGoalChipId), selection.ids);
    go("home");
  };

  const selection = kitchenSelection(items);
  const confidentCount = selection.ids.length;
  const unresolvedCount = selection.unresolved.length;
  // Photo scanning is account-only, but an unresolved auth probe is not the
  // same as being signed out. One pure helper decides which state we are in.
  const photoAccess = photoAccessFor(authReady, account);

  const parseText = () => {
    const parsed = parseIngredientText(textValue);
    if (parsed.length === 0) return;
    setItems(
      parsed.map((p) => ({
        key: `${p.ingredient.id}-text`,
        id: p.ingredient.id,
        name: p.ingredient.name,
        quantity: p.estimatedQty,
        uncertain: false,
      })),
    );
    setPhase("confirm");
  };

  const uncertainCount = items.filter((x) => x.uncertain).length;

  // Photo input is account-only. Explain that BEFORE opening the camera, and
  // keep the manual text path available without an account.
  const requestPhoto = (target: "camera" | "upload") => {
    // Launch only for a confirmed account. authReady=false means the session
    // question is still open — never open the picker on an unresolved probe.
    if (photoAccess !== "ready") return;
    (target === "camera" ? cameraInputRef : fileInputRef).current?.click();
  };

  return (
    <div className="pt-4 lg:pt-8">
      {/* Header */}
      <div className="mb-5 flex items-center justify-between">
        <button
          onClick={back}
          className="flex items-center gap-1.5 rounded-full bg-surface px-3.5 py-2 text-[14px] font-semibold text-muted shadow-soft transition-colors hover:text-ink"
        >
          <ArrowLeft size={16} /> Back
        </button>
        {previewUrl && phase === "confirm" && (
          <span className="text-[13px] font-semibold text-sage">
            {confidentCount} ready{uncertainCount > 0 ? ` · ${uncertainCount} to check` : ""}
          </span>
        )}
      </div>

      {/* Phases render synchronously: a phase change must remove the previous
          screen immediately. Gating unmount on an exit animation made the UI
          depend on animation frames — a stalled frame could leave the old
          phase on-screen and the next one unmounted. Entrance motion stays. */}
        {/* ── CAPTURE ─────────────────────────────────────── */}
        {phase === "capture" && (
          <motion.div
            key="capture"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <div className="relative mb-6 overflow-hidden rounded-[2rem] bg-ink px-8 pb-12 pt-8 text-center text-cream ring-1 ring-cream/10 sm:px-10 sm:pb-14 sm:pt-10">
              {/* ambient warmth */}
              <div
                aria-hidden
                className="absolute inset-0"
                style={{
                  background:
                    "radial-gradient(480px 240px at 50% -10%, rgb(201 86 43 / 0.28), transparent 65%), radial-gradient(360px 200px at 85% 110%, rgb(133 135 68 / 0.18), transparent 60%)",
                }}
              />
              {/* Viewfinder marks — four hairline corners. This is what makes
                  the panel read as a camera frame rather than a brown box,
                  and it matches the "fit your ingredients inside the frame"
                  line below without adding an image. */}
              <div aria-hidden className="pointer-events-none absolute inset-5 sm:inset-7">
                <span className="absolute left-0 top-0 h-6 w-6 rounded-tl-lg border-l border-t border-cream/25" />
                <span className="absolute right-0 top-0 h-6 w-6 rounded-tr-lg border-r border-t border-cream/25" />
                <span className="absolute bottom-0 left-0 h-6 w-6 rounded-bl-lg border-b border-l border-cream/25" />
                <span className="absolute bottom-0 right-0 h-6 w-6 rounded-br-lg border-b border-r border-cream/25" />
              </div>
              <motion.div
                initial={{ scale: 0.85, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", damping: 14 }}
                className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-cream/25 bg-cream/[0.07]"
              >
                <ScanLine size={28} strokeWidth={1.8} className="text-flame" />
              </motion.div>
              <h1 className="relative mt-5 font-display text-display-lg font-semibold">
                Show me the kitchen
              </h1>
              <p className="relative mx-auto mt-3 max-w-sm text-[14.5px] leading-relaxed text-cream/70">
                One photo and RUCHI reads what you have — then it decides dinner from that.
              </p>
              {/* Glass accent: the ONE floating control on this screen — the
                  capture action bar. Same glass-dark language as CookingMode's
                  bottom chrome; the viewfinder's ambient glow behind it makes
                  the blur perceptible. Not a material change to the card. */}
              <GlassSurface
                dark
                className="relative mt-7 flex w-full max-w-xs flex-col gap-3 p-3 self-center mx-auto"
              >
                <button
                  onClick={() => requestPhoto("camera")}
                  aria-disabled={photoAccess !== "ready"}
                  aria-describedby={photoAccess !== "ready" ? "photo-access-status" : undefined}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-cream px-6 py-4 text-[15px] font-bold text-ink shadow-lifted transition-all hover:bg-white active:scale-[0.98]"
                >
                  <Camera size={18} /> Scan ingredients
                </button>
                <button
                  onClick={() => requestPhoto("upload")}
                  aria-disabled={photoAccess !== "ready"}
                  aria-describedby={photoAccess !== "ready" ? "photo-access-status" : undefined}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-cream/25 px-6 py-3.5 text-[14px] font-semibold text-cream/90 transition-all hover:bg-cream/10 active:scale-[0.98]"
                >
                  <ImageIcon size={17} /> Upload photo
                </button>
              </GlassSurface>
              {photoAccess !== "ready" && (
                <div
                  id="photo-access-status"
                  role="status"
                  aria-live="polite"
                  className="relative mt-4 rounded-2xl border border-cream/15 bg-cream/[0.06] p-3 text-left"
                >
                  <p className="text-[12.5px] leading-relaxed text-cream/80">
                    {photoAccessMessage(photoAccess)}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {photoAccess === "signed-out" && (
                      <button
                        onClick={() => go("profile")}
                        className="rounded-full bg-cream px-3.5 py-2 text-[12.5px] font-bold text-ink"
                      >
                        Sign in
                      </button>
                    )}
                    <button
                      onClick={() => setPhase(scanPhaseAfter("type-instead"))}
                      className="rounded-full border border-cream/25 px-3.5 py-2 text-[12.5px] font-semibold text-cream/85"
                    >
                      Type instead
                    </button>
                  </div>
                </div>
              )}
              <p className="relative mt-5 text-[11px] text-cream/50">
                Fit your ingredients inside the frame · one clear cluster at a time · processed instantly, never stored
              </p>
            </div>

            {/* Photo + text: "I want something high protein" */}
            <div className="mb-4">
              <div className="relative">
                <textarea
                  value={textValue}
                  onChange={(e) => setTextValue(e.target.value)}
                  rows={2}
                  placeholder='Optional: "I want something high protein and under ₹100"'
                  aria-label="Note for the scan"
                  className="w-full resize-none rounded-2xl border border-line bg-surface px-4 py-3 pr-11 text-[14px] shadow-soft outline-none transition-colors focus:border-ink/40"
                />
                <button
                  onClick={() => requestPhoto("upload")}
                  disabled={!textValue.trim()}
                  aria-label="Attach a photo to your note"
                  className="absolute right-2.5 top-3 rounded-xl p-1.5 text-flame disabled:opacity-30"
                >
                  <Send size={16} />
                </button>
              </div>
              <p className="mt-1.5 text-center text-[11px] text-muted">
                A note helps — &ldquo;I want something high protein, under ₹100&rdquo;.
              </p>
            </div>

            <button
              onClick={() => {
                setPhase(scanPhaseAfter("or-type"));
                track("recipe_help_requested", { via: "scan-text-fallback" });
              }}
              className="mx-auto flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-semibold text-flame transition-colors hover:text-flame-deep"
            >
              <Keyboard size={14} /> Or type: &ldquo;I have eggs, tomato, paneer…&rdquo;
            </button>

            {(error === "too-big" || error === "bad-image") && (
              <div className="mt-4">
                <Note tone="flame">
                  {error === "too-big"
                    ? "That photo is too large even after compressing. Try another one."
                    : "That file isn't a photo we can read. JPEG, PNG or WebP please."}
                </Note>
              </div>
            )}
          </motion.div>
        )}

        {/* ── ANALYZING ───────────────────────────────────── */}
        {phase === "analyzing" && previewUrl && (
          <motion.div
            key="analyzing"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex flex-col items-center"
          >
            <div className="relative overflow-hidden rounded-[2rem] shadow-lifted">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={previewUrl} alt="Your ingredients" className="max-h-72 w-auto" />
              <motion.div
                className="absolute inset-x-0 h-16 bg-gradient-to-b from-transparent via-flame/30 to-transparent"
                animate={{ y: [-64, 288, -64] }}
                transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
              />
              <div className="absolute inset-0 rounded-[2rem] border-2 border-flame/60" />
            </div>
            <motion.p
              key={analysisLine}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-6 text-[16px] font-semibold"
            >
              {ANALYZING_LINES[analysisLine]}
            </motion.p>
            <div className="mt-4 flex gap-1.5">
              {[0, 1, 2].map((i) => (
                <motion.span
                  key={i}
                  className="h-2 w-2 rounded-full bg-flame"
                  animate={{ opacity: [0.25, 1, 0.25] }}
                  transition={{ duration: 1.1, repeat: Infinity, delay: i * 0.2 }}
                />
              ))}
            </div>
            <button
              onClick={() => {
                visionGenerationRef.current += 1; // orphan any in-flight chain
                visionAbortRef.current?.abort();
                setPhase("capture");
              }}
              className="mt-5 rounded-full px-4 py-2 text-[13px] font-semibold text-muted transition-colors hover:text-ink"
            >
              Cancel
            </button>
          </motion.div>
        )}

        {/* ── CONFIRM ─────────────────────────────────────── */}
        {phase === "confirm" && (
          <motion.div
            key="confirm"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <div className="mb-4 flex items-center gap-3.5">
              {previewUrl && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={previewUrl}
                  alt="Your ingredients"
                  className="h-16 w-16 rounded-2xl object-cover shadow-soft"
                />
              )}
              <div>
                <h1 className="font-display text-display-md font-semibold">
                  {previewUrl ? `We found ${confidentCount} ingredient${confidentCount === 1 ? "" : "s"}` : "Got it — here's what I heard"}
                </h1>
                <p className="text-[13px] text-muted">
                  {uncertainCount > 0
                    ? "A couple of guesses — check them before we cook."
                    : confidentCount > 0
                      ? `${confidentCount} ingredient${confidentCount === 1 ? "" : "s"} ready. Remove anything wrong, add anything missing.`
                      : "Remove anything wrong, add anything missing."}
                </p>
              </div>
            </div>

            {/* Confident items first — staggered, certain → checked in order */}
            <Card className="divide-y divide-line overflow-hidden">
              <AnimatePresence initial={false}>
                {items.filter((it) => !it.uncertain).map((it, i) => (
                  <motion.div
                    key={it.key}
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: 16 }}
                    transition={{
                      type: "spring",
                      damping: 26,
                      stiffness: 320,
                      delay: Math.min(i * 0.05, 0.3),
                    }}
                    className="px-4 py-3.5"
                  >
                    <ConfirmRow
                      it={it}
                      unmapped={unmappedKey === it.key}
                      editingKey={editingKey}
                      editValue={editValue}
                      setEditingKey={setEditingKey}
                      setEditValue={setEditValue}
                      markCertain={markCertain}
                      removeFromList={removeFromList}
                      changeItem={changeItem}
                      editQuantity={editQuantity}
                    />
                  </motion.div>
                ))}
              </AnimatePresence>
            </Card>

            {/* Uncertain guesses — clearly separated, confirm or correct in one tap */}
            {uncertainCount > 0 && (
              <div className="mt-4">
                <p className="mb-2 px-1 text-[12px] font-bold uppercase tracking-wider text-muted">
                  Not sure about these — quick check
                </p>
                <Card className="divide-y divide-line overflow-hidden border-dashed">
                  <AnimatePresence initial={false}>
                    {items.filter((it) => it.uncertain).map((it, i) => (
                      <motion.div
                        key={it.key}
                        layout
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, x: 16 }}
                        transition={{
                          type: "spring",
                          damping: 26,
                          stiffness: 320,
                          delay: Math.min(i * 0.05, 0.3),
                        }}
                        className="px-4 py-3.5"
                      >
                        <ConfirmRow
                          it={it}
                          unmapped={unmappedKey === it.key}
                          editingKey={editingKey}
                          editValue={editValue}
                          setEditingKey={setEditingKey}
                          setEditValue={setEditValue}
                          markCertain={markCertain}
                          removeFromList={removeFromList}
                          changeItem={changeItem}
                          editQuantity={editQuantity}
                        />
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </Card>
              </div>
            )}

            <div className="mt-4 flex gap-2">
              <input
                value={newItemName}
                onChange={(e) => setNewItemName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addNamed(newItemName)}
                placeholder="+ Add a missing item…"
                aria-label="Add a missing item"
                className="min-w-0 flex-1 rounded-2xl border border-line bg-surface px-4 py-3 text-[14px] shadow-soft outline-none transition-colors focus:border-ink/40"
              />
              <Button variant="secondary" onClick={() => addNamed(newItemName)} disabled={!newItemName.trim()}>
                <Plus size={16} />
              </Button>
            </div>

            {/* Goal quick-picks (photo + goal) */}
            <div className="mt-4">
              <SectionTitle>What did you have in mind?</SectionTitle>
              <div className="no-scrollbar relative -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
                {GOAL_CHIPS.map((g) => (
                  <Chip
                    key={g.id}
                    selected={goals.includes(g.id)}
                    className="shrink-0"
                    onClick={() =>
                      setGoals((cur) =>
                        cur.includes(g.id) ? cur.filter((x) => x !== g.id) : [...cur, g.id],

                      )
                    }
                  >
                    {g.label}
                  </Chip>
                ))}
              </div>
            </div>

            <div className="mt-8 pb-2 sm:sticky sm:bottom-4">
              <Button
                variant="flame"
                size="lg"
                className="w-full shadow-cta"
                onClick={confirmAndRecommend}
                disabled={confidentCount === 0 || unresolvedCount > 0}
              >
                <ScanLine size={18} /> Everything looks right →
              </Button>
              {(confidentCount === 0 || unresolvedCount > 0) && (
                <p className="mt-2 text-center text-[12px] text-muted">
                  {unresolvedCount > 0
                    ? "Confirm, fix, or remove every guess above — nothing is saved until you do."
                    : "Add at least one ingredient first — then we cook."}
                </p>
              )}
            </div>
          </motion.div>
        )}

        {/* ── TEXT FALLBACK ───────────────────────────────── */}
        {phase === "text" && (
          <motion.div
            key="text"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
          >
            {error && (
              <div className="mb-5">
                <Note tone="gold">
                  {error === "vision-unavailable" &&
                    "I couldn't reach the ingredient scanner right now. Type what you have instead — I'll find the best meals from your ingredients."}
                  {error === "nothing-found" &&
                    "Couldn't spot any ingredients in that photo. Try a closer shot, or just type them:"}
                  {error === "network" && "That didn't go through. Type what you have instead:"}
                  {error === "scanner-busy" &&
                    "The photo scanner is busy right now. Give it a few seconds and try again, or type what you have instead."}
                  {error === "sign-in-required" &&
                    "Scanning needs a free account. Sign in to scan that photo, or type what you have instead."}
                  {error === "session-expired" &&
                    "Your session expired, so the scanner couldn't use that photo. Sign in again, or type what you have instead."}
                </Note>
                {previewUrl && error && isTransientScanError(error) && (
                  <Button
                    variant="secondary"
                    className="mt-2 w-full"
                    onClick={() => {
                      const photo = previewUrl;
                      if (photo) void startAnalyze(photo, lastSourceRef.current);
                    }}
                  >
                    <ScanLine size={15} /> Try that photo again
                  </Button>
                )}
                {(error === "sign-in-required" || error === "session-expired") && (
                  <Button
                    variant="secondary"
                    className="mt-2 w-full"
                    onClick={() => go("profile")}
                  >
                    Sign in
                  </Button>
                )}
              </div>
            )}                <h1 className="font-display text-display-lg font-semibold">I have…</h1>
            <p className="mt-1.5 text-[14px] text-muted">
              Type them naturally, like you&apos;d tell a flatmate.
            </p>
            <textarea
              value={textValue}
              onChange={(e) => setTextValue(e.target.value)}
              rows={3}
              autoFocus
              placeholder="I have 4 eggs, some paneer, 2 tomatoes, onion and rice"
              aria-label="Type your ingredients"
              className="mt-4 w-full resize-none rounded-2xl border border-line bg-surface px-4 py-3.5 text-[15px] shadow-soft outline-none transition-colors focus:border-ink/40"
            />              <Button variant="flame" size="lg" className="mt-3 w-full shadow-cta" onClick={parseText} disabled={!textValue.trim()}>
              <Sparkles size={16} /> Find meals from these →
            </Button>

            <div className="mt-8 flex flex-wrap gap-2">
              {["eggs, tomato, onion, paneer, rice", "chicken, curd, rice", "bread, eggs, butter"].map(
                (ex) => (
                  <button
                    key={ex}
                    onClick={() => setTextValue(`I have ${ex}`)}
                    className="rounded-full border border-line bg-surface px-3.5 py-2 text-[12px] font-medium text-muted transition-colors hover:text-ink"
                  >
                    &ldquo;{ex}&rdquo;
                  </button>
                ),
              )}
            </div>

            <button
              onClick={() => {
                visionGenerationRef.current += 1; // orphan any in-flight chain
                visionAbortRef.current?.abort();
                setPreviewUrl(null); // header "N ready" chip must not outlive its phase
                setItems([]);
                setPhase(scanPhaseAfter("return-to-capture"));
                setError(null);
              }}
              className="mx-auto mt-8 flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-semibold text-flame transition-colors hover:text-flame-deep"
            >
              <ImageIcon size={13} /> Use another photo
            </button>
          </motion.div>
        )}
      {/* hidden inputs for camera + gallery */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          void onFilePicked(e.target.files?.[0], "camera");
          e.target.value = "";
        }}
      />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          void onFilePicked(e.target.files?.[0], "upload");
          e.target.value = "";
        }}
      />
    </div>
  );
}

// ── Confirm row (shared by certain + uncertain lists) ───────

function ConfirmRow({
  it,
  unmapped,
  editingKey,
  editValue,
  setEditingKey,
  setEditValue,
  markCertain,
  removeFromList,
  changeItem,
  editQuantity,
}: {
  it: ConfirmItem;
  unmapped: boolean;
  editingKey: string | null;
  editValue: string;
  setEditingKey: (k: string | null) => void;
  setEditValue: (v: string) => void;
  markCertain: (key: string) => void;
  removeFromList: (key: string) => void;
  changeItem: (key: string, v: string) => void;
  editQuantity: (key: string, v: string) => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="text-xl" aria-hidden>{emojiFor(it.id ?? it.name)}</span>
          <div className="min-w-0">
            <p className="truncate text-[15px] font-semibold">
              {it.name.charAt(0).toUpperCase() + it.name.slice(1)}
              {it.quantity ? (
                <button
                  onClick={() => {
                    setEditingKey(it.key);
                    setEditValue(it.quantity ?? "");
                  }}
                  className="ml-2 rounded-full bg-flame-soft px-2 py-0.5 text-[12px] font-bold text-flame-deep"
                  aria-label={`Edit quantity of ${it.name}`}
                >
                  × {it.quantity} ✎
                </button>
              ) : (
                <button
                  onClick={() => {
                    setEditingKey(it.key);
                    setEditValue("");
                  }}
                  className="ml-2 text-[12px] font-medium text-muted underline underline-offset-2"
                >
                  set quantity
                </button>
              )}
            </p>
            {it.uncertain && (
              <p className="text-[12px] text-muted">I think this is {it.name}. Is that right?</p>
            )}
            {unmapped && (
              <p className="text-[12px] font-semibold text-flame-deep">
                Not in our ingredient catalog — tap Change to pick the real item,
                or remove it.
              </p>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {it.uncertain && (
            <>
              <button
                onClick={() => markCertain(it.key)}
                className="rounded-full bg-sage-soft px-2.5 py-1.5 text-[12px] font-bold text-sage transition-colors hover:bg-sage/20"
              >
                <Check size={12} className="mr-0.5 inline" /> Yes
              </button>
              <button
                onClick={() => {
                  setEditingKey(it.key);
                  setEditValue("");
                }}
                className="rounded-full border border-line bg-surface px-2.5 py-1.5 text-[12px] font-bold text-ink"
              >
                Change
              </button>
            </>
          )}
          <button
            onClick={() => removeFromList(it.key)}
            className="rounded-full p-1.5 text-muted transition-colors hover:text-ink"
            aria-label={`Remove ${it.name}`}
          >
            <X size={15} />
          </button>
        </div>
      </div>
      {/* inline editor for quantity / correction */}
      {editingKey === it.key && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          className="mt-2 flex gap-2 overflow-hidden"
        >
          <input
            autoFocus
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                if (it.uncertain) changeItem(it.key, editValue);
                else editQuantity(it.key, editValue);
              }
              if (e.key === "Escape") setEditingKey(null);
            }}
            placeholder={it.uncertain ? "What is it actually?" : "e.g. 4, ~200 g"}
            className="min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 py-2 text-[14px] outline-none focus:border-ink/40"
          />
          <Button
            variant="secondary"
            onClick={() => {
              if (it.uncertain) changeItem(it.key, editValue);
              else editQuantity(it.key, editValue);
            }}
          >
            <Check size={15} />
          </Button>
        </motion.div>
      )}
    </div>
  );
}
