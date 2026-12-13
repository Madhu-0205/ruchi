// RUCHI — P1 review mapping artifact (read-only in normal use)
//
// This file exists so this chat's review can point at a single, versioned
// source line for each checklist item above, instead of scattering line refs
// across the review text. It is informational only; it imports nothing and
// affects nothing at runtime.
//
// Delivery checklist -> location:
//
// 1. Legacy Clerk-off A->B->A isolation
//    - store: src/lib/store/index.ts
//        - Clerk-disabled Supabase signIn/signUp both call signInToPartition
//          with a null resolution (the same funnel the Clerk path uses).
//        - syncMeals: identity/clerk-config comment now says both authorities
//          share the same hydrated-partition lifecycle.
//    - tests:
//        - src/lib/store/__tests__/owner-partitioning.test.ts
//            - NEW: "legacy Clerk-off sign-in and account switching"
//                - A -> sign-out -> B -> sign-out -> A isolation test
//                - legacy fresh signUp stays partitioned
//        - src/lib/store/__tests__/auth-flow.test.ts
//            - FIXED: "skipHydration is not a boot blocker"
//                - removed duplicate describe; one clean posted-setState test
//                  that asserts persistenceReady + isKitchenLoaded after settle
//            - NEW: "no unauthenticated state can carry an account (data-leak invariant)"
//                - unchanged behavior, current verifier
//
// 2. Partition eviction
//    - store:
//        - src/lib/store/persistence/envelope.ts
//            - evictPartitions docstring now says lifecycle-managed callers must
//              not run it mid-adoption/restore/transition.
//        - src/lib/store/index.ts
//            - syncMeals may evict now (stable signed-in owner path only).
//              Protects active + unowned + empty candidates; records sanitized
//              diagnostics via noteWriteFailure("eviction").
//    - tests:
//        - src/lib/store/persistence/__tests__/envelope.test.ts
//            - NEW eviction tests: never evicts active/unowned; tolerates fresh
//              account + blanked origin shape; keeps cap behavior.
//
// 3. Deletion policy
//    - doc:
//        - src/lib/store/persistence/deletion.ts
//            - NEW block comment: P1 DELETION POLICY, narrow v1 deletion
//              exception, ownership provenance (localOwner only), what is kept.
//    - behavior: unchanged beyond doc — already restricted to
//      ownerKeyForLocalOwner-proven `user:` v1.
//
// 4. Storage failure policy
//    - store:
//        - src/lib/store/persistence/storage.ts
//            - Diagnostics gained: unreadableBackupsCreated,
//              unreadableBackupsRemoved, legacySourceRemovals.
//            - resetPersistenceForTests zeroes the new fields.
//            - backupUnreadable increments unreadableBackupsCreated on success.
//            - listing getBrowserStorage clarified: empty enumeration means
//              "no keys known", not "no keys exist".
//        - src/lib/store/persistence/deletion.ts
//            - purge now increments unreadableBackupsRemoved and
//              legacySourceRemovals on the successful paths.
//        - src/lib/store/index.ts
//            - resetAfterAccountDeletion comment now explicitly mentions the
//              sanitized diagnostics this path records for residual cleanup.
//    - tests:
//        - src/lib/store/persistence/__tests__/storage.test.ts
//            - NEW failure-observability tests:
//                - counts unreadable-envelope backups when a corrupt envelope
//                  stays in place
//                - never replaces an unreadable envelope with a partial envelope
//                - reports quota failures as sanitized counts, not user content
//
// Verification run after edits:
//   - npx vitest run src/lib/store
//   - npx vitest run          (full suite)
//   - npx tsc --noEmit
//   - node scripts/check-store-shape.mjs
//
// Working-tree caveat: git tooling is not available in this session, so diffs
// and status are reported from direct file inspection plus the above command
// results. Scratch probe src/lib/store/__tests__/__scratch-del.test.ts is
// confirmed absent on disk.
//
// One-line summary of this gap closure:
//   - Clerk-off path already shared the partition funnel; this turn made that
//     explicit and added an A->B->A isolation test.
//   - Eviction was wired once, safely, into the signed-in owner path (syncMeals),
//     with active/unowned/transition protection and tests.
//   - Deletion policy documented; behavior not broadened.
//   - Storage failures made observable via sanitized diagnostics, with tests.
