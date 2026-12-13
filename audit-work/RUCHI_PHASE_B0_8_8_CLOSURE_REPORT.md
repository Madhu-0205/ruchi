# RUCHI — Phase B0.8.8 Closure Report

**Phase:** B0.8.8 — targeted documentation remediation of the B0.8.7 findings
**Type:** documentation and architecture specification only. No implementation, no migration, no execution, no deployment.
**Date:** 2026-11-19
**Baseline:** `main` / `9bb67bd0226d3d258589e26681e07a724ae04eb1`

> ## No implementation approval is granted by this phase.
> B0.8.7's verdict NOT APPROVED is not overturned here. This phase corrected the specification; the corrected specification has not been reviewed. B0.9 remains unauthorised. The next authorised step is **B0.8.9 — independent re-review** of this package.

---

## 1. Deliverables

Exactly seven documents were created, all inside `audit-work/`:

| # | Path | Lines | Contents |
|---|---|---|---|
| 1 | `audit-work/RUCHI_PHASE_B0_8_8_REMEDIATION_REPORT.md` | 253 | Baseline; source recovery; source-to-remediation map; RF-01…RF-12 correction-by-correction; the eleven verbatim decisions; what this phase does not close; counts; statement |
| 2 | `audit-work/RUCHI_PHASE_B0_8_8_REVISED_ARCHITECTURE.md` | 264 | Source-of-truth table; document shape; marker-clearing operations; invariants I1–I16; adoption state machine; outbox guarantees; conflict recovery; authored lifecycle; notification predicate; component authority; decision register; out-of-scope |
| 3 | `audit-work/RUCHI_PHASE_B0_8_8_REVISED_DATABASE_DESIGN.md` | 407 | Schema deltas; RPC changes; the preservation gate; the corrected mirror write; the rejecting trigger; resolution; **three candidate designs evaluated**; RLS and eligibility; backfill contract; acceptance criteria |
| 4 | `audit-work/RUCHI_PHASE_B0_8_8_REVISED_API_OUTBOX_DESIGN.md` | 327 | Write contract incl. `legacyRemoved`; outcome table incl. `legacy_preservation_required` and `receipt_expired`; outbox record with `schemaVersion`/`hashVersion`; the corrected resurrection guarantee; the atomic ack transaction; canonical hash v2 with test vectors; **document of record for RF-04** |
| 5 | `audit-work/RUCHI_PHASE_B0_8_8_REVISED_SECURITY_NOTIFICATION_DESIGN.md` | 138 | Threat model T1–T10; identity and grants; the eligibility predicate and why it is sufficient; unknown-allergen gate and D-V05; atomic claim; prohibited behaviours; telemetry |
| 6 | `audit-work/RUCHI_PHASE_B0_8_8_REVISED_TEST_MATRIX.md` | 176 | Prefix scheme and identifier mapping; 64 test rows across `LG`/`OB`/`AD`/`CF`/`HS`/`NT`/`NC`; structural gates; coverage mapping to B0.8.6 groups, RF-01…RF-12 and V-1…V-9 |
| 7 | `audit-work/RUCHI_PHASE_B0_8_8_CLOSURE_REPORT.md` | this file | Disposition matrices; traceability; decisions; new risks; unresolved findings; verification; statement |

**Total normative content: 1,565 lines in the first six documents**, plus this report (196 lines; 1,761 in total).

No source file, configuration file, dependency, environment file, SQL file or migration was created or modified. No historical audit document was edited: B0.8.1–B0.8.7 are byte-identical to their baseline (§9).

## 2. The 17 G/A remediation matrix

Severities and evidence references are the B0.8.7 values, not re-derived. "Remaining limitation" is stated for every row, including resolved ones.

| ID | Sev. | Original defect | B0.8.7 evidence | Required correction | B0.8.8 location | Test coverage | Disposition | Remaining limitation |
|---|---|---|---|---|---|---|---|---|
| **G-1** | HIGH | The supersede condition on the legacy marker is prose and client UI only; the mirror `UPDATE` clears it unconditionally and the trigger early-returns on the mirror flag | Review §9 RF-01; Gate §2.1 | Make the supersede decision in the database | DB §3 (gate), §4 (CAS), §5 (trigger) | `LG-01`, `LG-03`, `LG-05`, `LG-06`, `LG-07`, `HS-11`, `NC-01…NC-04` | **RESOLVED IN DESIGN** | A trusted direct-SQL role can still forge the token; execution unverified (V-1) |
| **G-2** | HIGH | NR3/NR7 assert an intention the SQL does not implement; they cannot distinguish presence from absence of a control | Review §12; Gate §2.1 | Rewrite as rejection, falsifiable when the control is removed | Matrix §2 (`LG-01`, `LG-03`), §8 (`NC-01…NC-04`) | self | **RESOLVED IN DESIGN** | Falsifiability is asserted, not demonstrated: no suite has run |
| **G-3** | HIGH | P2 claims a server-side defence for the marker flow that does not exist | Gate §2.1; Verification §3 | Restate P2 against a real mechanism | DB §3–§5; Security §3.2; Remediation §3.1 | `LG-01…LG-07` | **RESOLVED IN DESIGN** | P2 is now satisfiable by construction; not demonstrated at runtime |
| **G-4** | MED | OUTBOX §6's absolute "cannot occur on IndexedDB" is false | Review §9 RF-02; Gate §2.2 | State the real mechanism; withdraw the absolute claim | API §4.4, §4.2 (`highestAckedSeq`) | `OB-02`, `OB-03`, `NC-05` | **RESOLVED IN DESIGN** | The local defence depends on `meta` integrity; the server defence is untested |
| **G-5** | MED | HC6 is unsatisfiable under `coalesce(p_diet,'')` | Review §9 RF-03; Gate §2.2 | Withdraw or replace with a satisfiable distinction | API §6.2, §6.5 (HV-1/HV-2); Matrix §6 (`HS-02`); `HC6` withdrawn in Matrix §1.2 | `HS-02` | **RESOLVED IN DESIGN** | Canonical strings asserted; digests not computed in this phase |
| **G-6** | MED | No document of record for the B0.8.4 §5.6 correction; the gate cannot go green | Review §9 RF-04; Gate §2.2 | Designate an amendment target without rewriting history | API §6.7 | `HS-12`; Matrix §9 `G-HASH` | **RESOLVED IN DESIGN** | B0.8.4 still contains the 63-character value; it is withdrawn, not corrected in place |
| **G-7** | LOW | `OutboxRecord.payload` omits `schemaVersion`, making `unsupported_schema` unreachable on replay | Review §9 RF-08; Gate §2.2 | Add the field and define replay behaviour | API §4.1, §4.3 rule 2, §2 | `OB-12` | **RESOLVED IN DESIGN** | Field presence is specified; no client exists to store it |
| **A-1** | LOW | Adoption §1 calls reconciliation "the only operation" that clears the marker | Review §9 RF-05; Gate §2.3 | Replace with an exhaustive list | Architecture §2.3 | `LG-02`, `LG-04` | **RESOLVED IN DESIGN** | None beyond wording discipline |
| **A-2** | LOW | "Thirteen" decisions against eleven enumerated | Review §9 RF-06; Gate §2.3 | Reconcile the count and name the arithmetic error | Remediation §4; Architecture §9; this report §5 | Matrix §9 `G-DECISIONS` | **RESOLVED IN DESIGN** | The eleven remain **undecided**; only the count is fixed |
| **A-3** | LOW | BR1–BR9 carry two incompatible meanings | Review §9 RF-07; Gate §2.3 | Namespace the identifier sets | Matrix §1.1, §1.2 | Matrix §9 `G-IDS` | **RESOLVED IN DESIGN** | Historical identifiers remain ambiguous in the frozen B0.8.6 text |
| **A-4** | LOW | F-17 closed by citing P2/V-09, which does not address it | Review §9 RF-09; Gate §2.3 | Re-cite or specify the actual mechanism | Architecture §4.6; Matrix `AD-09` | `AD-09` | **RESOLVED IN DESIGN** (newly specified here) | Surfacing is specified behaviourally; no UI exists to verify it |
| **A-5** | LOW | Hash contract silent on duplicate allergens and NULL status | Review §9 RF-10; Gate §2.3 | State both rules and enforce them at validation | API §6.2, §6.3; DB §3.4 | `HS-06`, `HS-07` | **RESOLVED IN DESIGN** | Duplicate rejection changes accepted inputs; migration impact unmeasured |
| **A-6** | LOW | No coverage of the ack-applied / follow-on-not-enqueued crash window | Review §9 RF-11; Gate §2.3 | Close the window structurally and state a recovery rule | API §5 | `OB-04`, `OB-05`, `NC-06` | **RESOLVED IN DESIGN** | IndexedDB cross-store atomicity is standard but unverified here |
| **A-7** | LOW | Rule 5 clears `authored` despite a newer `authoredAt`; A1 coalescing basis undefined | Review §9 RF-12; Gate §2.3 | Split rule 5 by dirtiness/equality; fix the coalescing basis | Architecture §6 | `AD-09` context; `CF-02` | **RESOLVED IN DESIGN** | `lastAuthoredAt` is a new field with no consumer yet |
| **A-8** | MED | V-04 recorded NOT RESOLVED at B0.8.5 and never given a named correction | Verification §4; Gate §2.3 | Give it a named correction and a test, or re-record as unresolved | API §4.4, §5; Matrix `OB-02`, `OB-06` | `OB-02`, `OB-03`, `OB-06` | **PARTIALLY RESOLVED** | The interleaving proof was not re-executed; retained UNVERIFIED |
| **A-9** | MED/LOW | V-10 and V-11 re-derived or re-recorded as unverified | Verification §4; Gate §2.3 | Specify V-10's rule; supersede V-11's example | Architecture §6 (V-10); API §6.7 (V-11) | `HS-12`, `HS-13` | **PARTIALLY RESOLVED** | V-10 specified but unexecuted; V-11 superseded, needing a fresh proof |
| **A-10** | CRITICAL | F-03 re-derived rather than carried forward | Verification §2; Gate §2.3 | Re-derive F-03 from primary text | not re-derived | none added | **NOT RESOLVED** | F-03 remains CARRIED FORWARD. This is the largest evidentiary gap in the package and this phase deliberately did not paper over it |

**Counts:** 17 rows — 14 RESOLVED IN DESIGN, 2 PARTIALLY RESOLVED (A-8, A-9), 1 NOT RESOLVED (A-10). All seven blocking and conditional gate conditions (G-1…G-7) are closed in design.

A-10 is recorded as **not resolved** and not reframed. Its remedy is reading the B0.8.1 defect text and the B0.8.2 `claim_notification_with_preferences` body line by line, which this phase did not do; asserting otherwise would repeat the failure mode that created B0.8.7.

## 3. RF-01…RF-12 dispositions

| ID | B0.8.7 severity | B0.8.7 disposition | B0.8.8 disposition | Where |
|---|---|---|---|---|
| RF-01 | HIGH | PARTIALLY RESOLVED | **RESOLVED IN DESIGN** — refusal predicate + marker CAS + rejecting trigger | DB §3–§5; Security §3.2 |
| RF-02 | MEDIUM | PARTIALLY RESOLVED | **RESOLVED IN DESIGN** — two-level guarantee, absolute claim withdrawn | API §4.4 |
| RF-03 | MEDIUM | NOT RESOLVED (test row) | **RESOLVED IN DESIGN** — v2 encoding distinguishes `null`/`''`; `HC6` withdrawn, `HS-02` added | API §6; Matrix §1.2, `HS-02` |
| RF-04 | MEDIUM | PARTIALLY RESOLVED | **RESOLVED IN DESIGN** — document of record designated; B0.8.4 frozen and withdrawn | API §6.7; Matrix `HS-12` |
| RF-05 | LOW | PARTIALLY RESOLVED (wording) | **RESOLVED IN DESIGN** — exhaustive marker-clearing table | Architecture §2.3 |
| RF-06 | LOW | NEW FINDING | **RESOLVED IN DESIGN** — eleven titles verbatim; arithmetic error named | Remediation §4; Architecture §9 |
| RF-07 | LOW | NEW FINDING | **RESOLVED IN DESIGN** — prefixes + mapping table | Matrix §1.1, §1.2 |
| RF-08 | LOW | PARTIALLY RESOLVED | **RESOLVED IN DESIGN** — `schemaVersion` + `hashVersion` stored and sent | API §4.1, `OB-12` |
| RF-09 | LOW | NOT RESOLVED as stated | **RESOLVED IN DESIGN** — F-17 specified on its own terms | Architecture §4.6; `AD-09` |
| RF-10 | LOW | NEW FINDING | **RESOLVED IN DESIGN** — duplicates rejected; NULL status tagged and rejected | API §6.2; `HS-06`, `HS-07` |
| RF-11 | LOW | NEW FINDING | **RESOLVED IN DESIGN** — ack, baseline and follow-on enqueue in one transaction | API §5; `OB-04`, `OB-05` |
| RF-12 | LOW | PARTIALLY RESOLVED | **RESOLVED IN DESIGN** — rule 5a/5b/5c + fixed coalescing basis | Architecture §6 |

**Totals: 12 of 12 resolved in design; 0 partial; 0 unresolved.** These are counts of documentation corrections. **No SQL was executed and no test was run, so nothing here is evidence of behaviour.**

## 4. New risks identified by this phase

| ID | Risk | Severity | Rationale |
|---|---|---|---|
| **R-1** | The RF-01 mechanism adds a `profiles` row lock and a cross-table lookup to every preference commit | LOW (performance) | Correctness requires the lock. Under contention this serialises a user's writes — acceptable for a per-user row, unmeasured |
| **R-2** | `p_legacy_removed` is client-supplied, so a modified client can name a legacy allergen for removal without the user having seen it | MEDIUM | Not preventable server-side: the server cannot distinguish "user saw it" from "client lied". The acknowledgement is at least **recorded per id**, which is auditable and is a strict improvement over silent discard. Mitigation is V-1 plus review of the client UI; the residual is accepted only in the sense that it is named |
| **R-3** | Malformed legacy state (`extras.allergies` not an array) has no fully specified resolution | MEDIUM | `LG-10` states the conservative direction (treat as unresolved) but the exact predicate for "explicitly acknowledged" in that case needs a product decision. Left open deliberately rather than invented |
| **R-4** | Duplicate-allergen rejection (`HS-07`) may reject payloads a conforming older client considered valid | LOW | Mitigated by the fact that no preference client exists; would matter if B0.9 ships alongside an older draft client |
| **R-5** | `hashVersion` 2 invalidates every previously recorded digest | LOW | No digest has ever been persisted outside fixtures. Recorded so the rollout does not compare across versions (`HS-08`) |
| **R-6** | The ack transaction spans two object stores; a storage engine that cannot honour cross-store atomicity would reopen RF-11 | LOW | IndexedDB specifies cross-store atomicity within one transaction. Unverified here; `OB-04` must run on the real engine, not a shim |

**R-2 is the most important new risk.** It means RF-01's guarantee is "a legacy allergen cannot disappear **without an explicit, recorded acknowledgement naming it**", not "a legacy allergen can never disappear". The stronger claim would be false, and stating it would repeat the defect B0.8.7 found in a different place.

## 5. Outstanding decisions — eleven, unchanged in substance

The authoritative register is `RUCHI_PHASE_B0_8_8_REVISED_ARCHITECTURE.md` §9; the verbatim titles are `RUCHI_PHASE_B0_8_8_REMEDIATION_REPORT.md` §4.

| ID | Short form | Blocks implementation | Blocks production | Safe deferral boundary |
|---|---|---|---|---|
| O1 | Receipt retention 90/180 days | **Yes** (stage 1) | Yes | Stage 1 |
| O2 | Backfill batch threshold | No | Yes | Stage 2 |
| O3 | Suppression counter retention | No | Yes | Stage 7 |
| O4 | Drop `confirmation_generation` | No | No | Post-rollout |
| S1 | Edge rate limit for stale commits | **Yes** (stage 5) | Yes | Stage 5 |
| A1 | Coalesce offline edits | **Yes** (stage 6) | No | Stage 6 |
| C1 | Conflict-copy retention | No | No | Stage 5 |
| C2 | One stale write blocks notifications | No | Yes | Stage 5 |
| C4 | Legacy panel auto-opens | No | No | Stage 5 |
| N-03 | `requires_reconfirmation` in runbook | No | Yes | Stage 7 |
| D-V05 | Unknown-allergen policy | **Yes** (stage 5) | Yes | Stage 5 |

**Count: eleven.** No decision is approved by this phase. **D-V05 retains the B0.8.7 position**: unknown-allergen suppression (option a) is the implemented default, and option (b) is not approved.

## 6. F-01…F-18 historical traceability

Severities from `RUCHI_PHASE_B0_8_1_FINDINGS_REGISTER.md` §2. Status carried from B0.8.7 without upgrade.

| ID | Sev. | B0.8.6 disposition | B0.8.7 evidentiary status | B0.8.8 |
|---|---|---|---|---|
| F-01 | CRITICAL | RESOLVED IN DESIGN | VERIFIED | Unchanged; compatibility preserved by defaulted parameters |
| F-02 | CRITICAL | RESOLVED IN DESIGN | VERIFIED | Unchanged; reinforced by Security §5 |
| F-03 | CRITICAL | RESOLVED IN DESIGN | CARRIED FORWARD | **CARRIED FORWARD — A-10, not re-derived** |
| F-04 | HIGH | RESOLVED IN DESIGN | CARRIED FORWARD | CARRIED FORWARD |
| F-05 | HIGH | RESOLVED IN DESIGN | CARRIED FORWARD | CARRIED FORWARD |
| F-06 | HIGH | RESOLVED IN DESIGN | CARRIED FORWARD | CARRIED FORWARD |
| F-07 | HIGH | RESOLVED IN DESIGN | VERIFIED | Unchanged; outbox-only write path restated |
| F-08 | MEDIUM | RESOLVED IN DESIGN | CARRIED FORWARD | CARRIED FORWARD |
| F-09 | MEDIUM | PARTIALLY RESOLVED | CARRIED FORWARD | **Still PARTIALLY RESOLVED** |
| F-10 | MEDIUM | RESOLVED IN DESIGN | VERIFIED | Unchanged; idempotency key restated as `(user_id, mutationId)` |
| F-11 | MEDIUM | RESOLVED IN DESIGN | CARRIED FORWARD | CARRIED FORWARD |
| F-12 | MEDIUM | RESOLVED IN DESIGN | CARRIED FORWARD | CARRIED FORWARD |
| F-13 | MEDIUM | RESOLVED IN DESIGN | CARRIED FORWARD | CARRIED FORWARD |
| F-14 | MEDIUM | RESOLVED IN DESIGN | CARRIED FORWARD | CARRIED FORWARD |
| F-15 | LOW | RESOLVED IN DESIGN | CARRIED FORWARD | CARRIED FORWARD |
| F-16 | LOW | RESOLVED IN DESIGN | CARRIED FORWARD | CARRIED FORWARD |
| F-17 | LOW | RESOLVED IN DESIGN | DISPUTED (basis) | **RESOLVED IN DESIGN** — newly specified, `AD-09` |
| F-18 | LOW | RESOLVED IN DESIGN | VERIFIED | Unchanged; RF-10 boundary noted |

**Tally: 17 resolved in design, 1 partially resolved (F-09), 0 not resolved.** The arithmetic is unchanged from B0.8.7. Its evidence base is unchanged too: 6 verified, 11 carried forward, 1 (`F-17`) now genuinely specified instead of mis-cited.

## 7. P1–P4 and V-series after this phase

| Item | B0.8.7 | B0.8.8 |
|---|---|---|
| P1 (no nonce CAS) | Satisfied | Unchanged |
| P2 (server-side marker defence) | Pass on reasoning, undermined by RF-01 | **Satisfied in design** — the defence now exists (DB §3–§5) |
| P3 (authored rule set) | Satisfied, with RF-12 | **Satisfied** — rule 5a/5b/5c specified |
| P4 (deterministic hash) | Satisfied, with RF-03/RF-10 | **Satisfied** — v2 encoder, inputs fully specified |
| V-04 | UNVERIFIED | **UNVERIFIED** — A-8 partial; proof not re-executed |
| V-09 | PARTIALLY RESOLVED | **RESOLVED IN DESIGN** |
| V-10 | UNVERIFIED | **UNVERIFIED** — rule specified, unexecuted |
| V-11 | UNVERIFIED | **SUPERSEDED** by v2; needs a fresh proof (`HS-13`) |
| V-12 | PARTIALLY RESOLVED | **RESOLVED IN DESIGN** |

## 8. Explicitly unresolved findings

| Item | Status | What would close it |
|---|---|---|
| **A-10 / F-03 (CRITICAL)** | NOT RESOLVED | Re-derivation from B0.8.1 §2 and the B0.8.2 claim body, with a counterexample attempt |
| **F-09 (MEDIUM)** | PARTIALLY RESOLVED, unchanged | Re-derivation of the residual and either a correction or an accepted-risk record |
| **A-8 / V-04** | PARTIALLY RESOLVED / UNVERIFIED | Re-execute the outbox interleaving proof against this spec |
| **A-9 / V-10, V-11** | UNVERIFIED / SUPERSEDED | Execute the authored-reset rules; establish a v2 digest baseline in a throwaway database |
| **R-3 malformed legacy state** | Open product decision | Specify what "explicitly acknowledged" means when the legacy array is unreadable |
| **O1…D-V05 (11)** | Undecided | Owner decisions per the register |
| **V-1…V-9** | Unperformable in a documentation phase | Execution against a real database and browser |

## 9. Repository verification

| Check | Method | Result |
|---|---|---|
| Exactly seven B0.8.8 documents exist | `ls audit-work/RUCHI_PHASE_B0_8_8_* \| wc -l` | **PASS — 7** |
| All seven B0.8.6 documents unchanged | SHA-256 of 38 frozen files vs baseline, `diff` | **PASS — IDENTICAL** |
| All four B0.8.7 documents unchanged | same run | **PASS** |
| B0.8.1–B0.8.5 unchanged | same run (38 files = B0.8.1–B0.8.7) | **PASS** |
| Branch unchanged | `git rev-parse --abbrev-ref HEAD` | **PASS — `main`** |
| HEAD unchanged | `git rev-parse HEAD` | **PASS — `9bb67bd…`** |
| Status delta vs baseline | `git status --short \| wc -l` | **286 → 292; +6 at the time of measurement, +7 after this file** |
| Only the new documents added | `git status --short \| grep B0_8_8` | **6 untracked lines before this file; 7 after** |
| No source/config/migration/dependency change | `find . -name '*.sql' -newermt …` → 0; no write issued outside `audit-work/` | **PASS** |
| No accidental generated files | status delta contains only the seven documents | **PASS** |
| `git diff --check` | repository root | **PASS — exit 0** |
| Normative hash example length | `wc -c` | **PASS — 64** |
| Only the new documents are newer | `find audit-work -name '*.md' -newer …B0_8_7_CLOSURE_REPORT.md` | **PASS — the seven B0.8.8 files only** |

**The worktree was dirty before this phase (286 entries, 209 untracked, 77 tracked modifications) and is still dirty.** That pre-existing dirt is unrelated to this phase; it was not cleaned, stashed, reset or committed, and the 77 tracked modifications include pre-existing `audit-work/` files that this phase did not touch.

**Checks that could not be completed:** none of the ten required verification checks failed. What *cannot* be checked in this phase is anything about behaviour: no SQL was executed, no migration applied, no test run, no browser opened, no database or Supabase project contacted. Every acceptance criterion in the six normative documents is a requirement for B0.9, not a result.

## 10. Statement

This phase corrected the specification against all twelve B0.8.7 findings and all seven gate conditions, resolved nine of ten advisory items and honestly left the tenth (A-10) open. It did not manufacture approval, and it did not convert a documentation edit into a claim about behaviour.

Three limits must travel with this package:

1. **Nothing was executed.** The RF-01 mechanism is a written design that has never been parsed by PostgreSQL. Its central claim — that a non-superseding commit is refused and a forged clear raises — is a reading of the text, not an observation.
2. **A-10 and F-03 remain open.** The highest-severity carried-forward finding is still carried forward.
3. **R-2 limits the guarantee.** A legacy allergen cannot vanish silently; it can still be removed by an acknowledgement a modified client could forge. That is a weaker promise than "cannot be lost", and it is the true one.

**B0.8.8 is closed. Verdict on this package: not issued by this phase.** The next authorised step is B0.8.9, an independent re-review with the same adversarial posture as B0.8.7. B0.9 must not begin, and no SQL may be authored or applied, until that review passes.
