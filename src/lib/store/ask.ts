// ─────────────────────────────────────────────────────────────
// RUCHI — Ask RUCHI sheet state
// ─────────────────────────────────────────────────────────────
// One sheet, one state. Any surface can open it with an optional prefilled
// question (a step's "explain this" or a recipe's "swap this ingredient");
// the sheet itself owns the conversation, so closing and reopening does not
// lose the thread the user was reading.

import { create } from "zustand";

interface AskState {
  open: boolean;
  /** Question typed in for the user when the sheet opens. */
  prefill?: string;
  openAsk: (prefill?: string) => void;
  close: () => void;
}

export const useAsk = create<AskState>()((set) => ({
  open: false,
  prefill: undefined,
  openAsk: (prefill) => set({ open: true, prefill }),
  close: () => set({ open: false, prefill: undefined }),
}));
