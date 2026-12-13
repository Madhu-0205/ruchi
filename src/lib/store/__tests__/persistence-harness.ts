// ─────────────────────────────────────────────────────────────
// RUCHI — persistence test harness (Phase P1)
// ─────────────────────────────────────────────────────────────
// Phase P1 makes localStorage structural: an in-memory store is no longer the
// source of truth for a partition — the envelope is. Tests therefore need a
// REAL storage that survives between calls, plus the same boot steps the app
// performs:
//
//   resetOwnerPersistenceForTests()   forget in-memory persistence decisions
//   await hydrateLocalPersistence()   load the device's own partition + arm
//
// This module installs the storage at import time. The store resolves
// localStorage lazily, so import order does not matter.

import { vi } from "vitest";

export const memoryStorage = new Map<string, string>();

export function installMemoryStorage(): void {
  (globalThis as unknown as Record<string, unknown>).localStorage = {
    getItem: (k: string) => memoryStorage.get(k) ?? null,
    setItem: (k: string, v: string) => void memoryStorage.set(k, v),
    removeItem: (k: string) => void memoryStorage.delete(k),
    clear: () => memoryStorage.clear(),
    key: (i: number) => [...memoryStorage.keys()][i] ?? null,
    get length() {
      return memoryStorage.size;
    },
  } satisfies Storage;
}

export function resetMemoryStorage(): void {
  memoryStorage.clear();
}

/** Every persisted envelope, parsed, or null. */
export function readStoredEnvelope(): {
  version: number;
  revision: number;
  activeOwner: string;
  partitions: Record<string, Record<string, unknown>>;
  migration: { status: string } | null;
  recovery: { kind: string } | null;
  device: { writeFailures: number; evictions: number };
} | null {
  const raw = memoryStorage.get("ruchi.store.v2");
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** The raw v1 bytes, as a reload would find them. */
export function readLegacySnapshot(): { state: Record<string, unknown>; version: number } | null {
  const raw = memoryStorage.get("ruchi.store.v1");
  return raw ? JSON.parse(raw) : null;
}

// Install once for the whole file.
installMemoryStorage();

// Keep `vi` referenced so a file that only needs the harness still type-checks
// with the vitest environment loaded.
void vi;
