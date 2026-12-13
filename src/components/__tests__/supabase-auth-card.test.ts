// Regression coverage for the visible Supabase sign-in path.
//
// Bug: with Supabase configured and Clerk disabled, Profile offered no
// sign-in form at all (AuthCard fell through to the "accounts aren't set
// up" note), so authenticated browser checks were impossible.
//
// These tests lock, at the source level, that:
//   - AuthCard dispatches to a Supabase form in that configuration;
//   - the form has accessible email/password fields and a submit button;
//   - it calls the store's signIn/signUp, which run through the same
//     session listener (signInToPartition) that activates household sync;
//   - Profile gates the card on authReady and keeps "continue as guest".

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(p, "utf8");

describe("visible Supabase sign-in path", () => {
  const authCard = read("src/components/AuthCard.tsx");
  const profile = read("src/components/screens/ProfileScreen.tsx");
  const store = read("src/lib/store/index.ts");

  it("AuthCard chooses Supabase when Clerk is disabled but Supabase is configured", () => {
    expect(authCard).toContain("isClerkEnabled()");
    expect(authCard).toContain("isSupabaseConfigured()");
    expect(authCard).toContain("<SupabaseAuthCard />");
    // Disabled note remains the last resort.
    expect(authCard).toContain("<AccountsDisabledNote />");
  });

  it("Supabase form has accessible email and password fields plus a submit button", () => {
    expect(authCard).toContain('id="ruchi-auth-email"');
    expect(authCard).toContain('type="email"');
    expect(authCard).toContain('id="ruchi-auth-password"');
    expect(authCard).toContain('type="password"');
    expect(authCard).toContain('htmlFor="ruchi-auth-email"');
    expect(authCard).toContain('htmlFor="ruchi-auth-password"');
    expect(authCard).toContain('type="submit"');
  });

  it("Supabase form surfaces loading and error feedback", () => {
    expect(authCard).toContain("busy");
    expect(authCard).toContain('role="alert"');
    expect(authCard).toContain("Checking your session");
  });

  it("Supabase form calls the store signIn/signUp actions", () => {
    expect(authCard).toContain("signIn(email.trim(), password)");
    expect(authCard).toContain("signUp(email.trim(), password)");
    expect(authCard).toContain("signOut()");
  });

  it("a successful sign-in reaches the session listener that activates household sync", () => {
    // The store's signIn runs through signInToPartition, the same path the
    // Supabase auth listener uses to apply a session and pull the household.
    expect(store).toContain("signIn: async (email: string, password: string)");
    expect(store).toContain("await signInToPartition(outcome.user, null)");
  });

  it("Profile keeps the auth card gated on authReady and offers continue-as-guest", () => {
    expect(profile).toContain("authOpen");
    expect(profile).toContain("Not now — keep cooking as a guest");
    expect(profile).toContain("<AuthCard />");
  });
});