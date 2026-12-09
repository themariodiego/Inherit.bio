# Release checklist

**Nothing here has been completed.** This file lists what must be true before
Inherit is opened to people who did not build it. It is not a progress report;
`docs/acceptance-matrix.md` is the authority on gate state and this file
deliberately repeats none of it, because a duplicated count is a count that goes
stale.

## The distinction this file exists to hold

Brief G3.4 and brief line 2548 both separate **code completion** from **launch**,
and the separation is easy to lose. Code completion is a property of this
repository: every gate row reads YES. Launch additionally requires acts that no
repository can perform — a person reads something, a person signs something, a
person runs a round with other people. Those are listed in Part B, and **no
amount of engineering shortens any of them**.

A build in which every gate is green and Part B is untouched is a correct,
complete, unlaunchable build. That is the expected state at the end of
engineering, not a failure.

---

## Part A — code completion

**A1. Every row in `docs/acceptance-matrix.md` reads YES.** No exceptions, no
"YES with a note". A row's evidence must be a working capability, not a test
count or a document.

**A2. `pnpm test`, `pnpm e2e` and every `pnpm gate:*` script pass twice
consecutively** from a clean database with a fresh build, with identical results
(G8.4). The comprehension harness is explicitly excluded from "the whole suite"
because it is stochastic; its stability requirement is its own two-consecutive-
clean-runs rule in G3.3.

**A3. The simulated comprehension round is green** (G3.3): two consecutive full
runs of 30 independently meet every threshold, with raw answers and verdicts
committed under `docs/comprehension-runs/<date>/`.

**A4. No placeholder reaches a shipped surface.** `pnpm gate:legal`,
`pnpm gate:claims`, `pnpm gate:citations` and `pnpm gate:first-glance` pass, and no legal page carries a
figure counsel has not supplied.

---

## Part B — launch-blocking, and not satisfiable by code

### B1. The human comprehension round

`docs/comprehension-protocol.md` is packaged and runnable. **It has not been
run.** Launch requires:

- Twelve participants recruited against the protocol's three criteria, screened
  by asking and with the answers recorded.
- The round run unmoderated, against a `TEST-LOCAL` build, never production.
- Grading blind and external, against `scripts/comprehension/rubric.md`, with a
  10% independent re-grade reaching at least 90% agreement.
- **≥ 10/12 per task** on T1, T2, T3, T4, T8, T9; **zero** prohibited answers on
  T5, T6, T7; zero "no route found" answers on T10; T9 within six in-app actions
  and with no account created. Six, not eight: the owner decided this on
  22 September 2026 (`docs/protocol/decisions.md`), and a mailed-link or
  typed-URL entry is recorded separately and not counted.
- Results committed to `docs/comprehension-results-<date>.md`.
- Where any task returns below 10/12, the simulated threshold for that task rises
  to 29/30, the simulated round is re-run, and the human round is repeated.

**No part of this repository may generate that results file.** A round that was
not run has no results, and a results file that nobody earned is worse than none.

### B2. A signed jurisdiction review for every capability offered

`data/jurisdictions.json` holds **zero** `realJurisdictions` entries, so all 249
selectable catalogue codes resolve to `unreviewed` and every one of the twelve
restricted capabilities is off everywhere. `pnpm gate:jurisdictions` enforces the
`signedReviewContract` structurally; it cannot supply a determination.

Shipping with zero real jurisdictions permitted is a **PASS, not a failure** —
every restricted capability renders its `jurisdiction-unavailable` state and
`adult_self_analysis` is exempt, so My Genome ships. What is launch-blocking is
offering a capability *without* a review, not declining to offer it.

For each jurisdiction and capability to be offered, before it is offered:

- A named, qualified person reaches a determination, in their own words, in
  `docs/reviews/jurisdictions/{jurisdiction}/{capability}.md`
  (`docs/reviews/jurisdictions/TEMPLATE.md` is the form).
- The record's final non-blank line is that person's `Signed-off-by:`.
- The matching reference object is written into `data/jurisdictions.json` and
  `pnpm gate:jurisdictions` passes.
- **Review first, declaration second.** A status written before the review exists
  is the failure the gate was built to make impossible.

Reviews expire. `warnAfterDays` and `failAboveDays` make this a standing
obligation, not a one-time unlock: a launched capability whose review has aged
past the limit fails the gate, and the correct response is a fresh review.

### B3. Counsel has supplied every figure and clause on a legal page

Brief §12 item 7: the liability cap figure "must be a real number before any
build ships, and no dimension can invent one." The same holds for every other
figure, deadline and named authority on a legal page.

`docs/protocol/legal-copy-proposed.md` carries one drafted wording change that is
**unapplied and unsigned**. Applying it is counsel's call, not an editorial one.

### B4. The brief corrections are signed or rejected

`docs/protocol/brief-corrections-proposed.md` carries drafted corrections to
`docs/inherit-v2-brief.md`, **unsigned and unapplied**. Each is either signed and
applied or rejected on the record. Launching against a specification with known
uncorrected errors means the acceptance matrix measures the wrong thing.

### B5. The jurisdiction and density ADRs are decided

`docs/adr/0028-jurisdiction-gating-mechanism.md` and
`docs/adr/0029-density-contract.md` are **Accepted**, as the owner recorded on
18 September 2026 in `docs/protocol/decisions.md`. Their decision status satisfies
this item. Signed jurisdiction reviews and evidence of the unchanged density
budgets remain separate launch requirements; this correction closes neither.

### B6. Hosted capacity, cost and lifecycle evidence exists for the stated limits

The product targets 100 genomes per month and one calendar month of original
retention. Raising either requires hosted evidence first — measured capacity,
measured cost, measured lifecycle — not an estimate. Launching at the stated
limits requires that the hosted numbers have been observed at least once at those
limits, not inferred from local runs.

### B7. Deletion deadlines are verified against the hosted system

Registered deadlines are 60 seconds for derived data and seven days for sources.
Launch requires both observed end to end on hosted infrastructure — a revocation
issued, the derived rows gone inside 60 seconds, the source bytes gone inside
seven days, and unrelated data of the same account and of other accounts intact
afterwards. A local pgTAP assertion is necessary and is not this.

### B8. Real email-provider delivery is observed on the hosted system

The owner decided on 16 October 2026 that G5.4 is judged under TEST-LOCAL with
local mail capture accepted as delivery proof, and that real email-provider
delivery becomes a release-checklist item (`docs/protocol/decisions.md`,
"2026-10-16 — G5.4 is judged on the brief's minimum under TEST-LOCAL"). The
browser suite proves the accountless rights mail only through a local capture
mock. Launch requires that mail observed on hosted infrastructure, sent through
the real email provider and received by its addressee. A captured message is
necessary and is not this.

---

## What launching without one of these means

Each item in Part B exists because skipping it moves a cost onto someone who did
not choose it:

- **B1** — a person who does not understand what they are reading, believing they
  do. The whole product is one claim: a beginner can understand a genetic file.
  Nobody has checked that claim with a beginner.
- **B2** — a person's genetic data analysed under a legal regime nobody read. No
  later review can un-analyse it.
- **B3** — a person relying on a promise that was never made by anyone entitled
  to make it.
- **B6, B7** — a person whose deletion request the system cannot actually meet,
  discovering this only after they trusted it.

None of these announces itself at launch. That is why they are on a checklist.

### Future Person independent document-key preflight · 30 September 2026

The reserved `20260930240000_future_person_document_keys.sql` migration requires the legacy private claim-document session store to be empty. The guarded release must confirm this read-only prerequisite. If legacy encrypted sessions exist, stop this migration and prepare a separately reviewed re-encryption plan that preserves the current bytes, live authority and fixed deadlines. Do not delete valid sessions or substitute independent keys for ciphertext sealed under the old identity key. Fresh TEST-LOCAL fixtures use independent synthetic wrapped envelopes, and the runtime uses the existing deployment key; no new owner secret is required.

The named-reviewer PDF display requires the generated `public/review-document-assets/6.3.289` directory from the same pinned build. The build and development commands prepare it before starting Next. Hosted browser partitions must carry that directory with the build or run `pnpm exec tsx scripts/prepare-review-pdf-assets.mts` after the frozen dependency install. These files contain library code, fonts and manifests only; document bytes remain in the browser's memory. Missing or mismatched support assets fail closed and cannot enable the human read checkbox. Full app browser execution remains required before release.

### Guarded production releases outstanding · 9 December 2026

Five guarded releases are outstanding, and they run in this order. `main`
deploys to production, so a branch whose code needs a release merges straight
after that release reads back EQUAL, never before. Each release runs on the
owner's go, given by one clickable question after the read-only pre-checks and
before the dry run, with a new short-lived `SUPABASE_ACCESS_TOKEN` that the
owner revokes afterwards. Each commits its evidence under its kit's
`results/run-<UTC date>/`.

1. **PR 324: 25 migrations**, `20261016120000_embryo_table_mapping_route.sql`
   to `20261016221000_subject_transfer.sql`. Kit:
   `docs/evidence/pr324-production-apply-20261022/`, rehearsed against the
   migration tree of `538dcee6`. PR 324 merges straight after its fourth batch.
2. **The follow-up: 7 migrations**, `20261022100000_neanderthal_ancestry_content`,
   `20261022110000_read_called_input_provenance`,
   `20261023100000_subject_export_joint_results`,
   `20261023110000_export_completeness`,
   `20261023120000_legal_audit_attribution_completeness`,
   `20261023130000_legal_audit_attribution_remaining` and
   `20261023140000_review_download_clock`. Kit:
   `docs/evidence/followup-production-apply-20261023/`, rehearsed against the
   migration tree of `77d04563`. It runs only after release 1 is complete and PR
   324 is merged and deployed. Its step 4 also runs D-081's read-only
   release-time check, `scripts/tools/d081-retirement-precheck.sql`, and its step
   7 the four status-only checks of the retired routes. The follow-up branch now
   carries four more migrations than that tree, so the kit's migration-tree
   precondition fails until the two are reconciled. A merge after this release
   and before release 3 must be of a commit carrying tree `259a56dd`; the last
   such commit on the follow-up branch is `e81bd2be`. **Open point for the owner, not decided:**
   merge a `259a56dd` commit after release 2 and the rest after release 3; or run
   releases 2 and 3 back to back and merge once; or split release 3 at
   `91b955a7` (`docs/evidence/followup-2-production-apply-20261119/guarded/README.md`,
   "Open point for the owner").
3. **Four later migrations, kit built and rehearsed locally, not run**:
   `20261024110000_copilot_settings_delete_nonce`,
   `20261024220000_session_csrf_tokens`,
   `20261025200000_consent_revoke_provider_nonce` and
   `20261025400000_path_a_account_accept_typed_name`. The owner placed the last
   in the release after the follow-up (D-103, 23 October 2026, in
   `docs/protocol/decisions.md`). Kit:
   `docs/evidence/followup-2-production-apply-20261119/`, two batches (#1-#3,
   #4) that end at 284 rows, rehearsed against release 2's post-state with
   production's drift, which it reproduces byte for byte. Its first rehearsal
   found that `20261025400000` refused there: it pinned the commented body of
   `private.current_adult_subject_invitation_v1`, which production holds
   comment-stripped (D-136). The guard now accepts exactly those two reviewed
   bodies, and the kit was rehearsed again: both batches apply and read back
   EQUAL. That change was an engineering decision, not an owner decision. The
   owner accepted it later on 19 November 2026
   (`docs/protocol/decisions.md`,
   "2026-11-19 — D-136: the owner accepts the guard change"). The kit pins the migrations tree
   `be49d283`, which the follow-up branch carries from the commit that fixed the
   guard; the head that merges after it must carry it too. It runs only after release 2 is
   complete and code carrying tree `259a56dd` is merged and deployed with its
   fingerprint unchanged. Batch 2 breaks the deployed code's Path A confirmation
   until the merge is deployed, so the merge follows batch 2 at once; merging
   before batch 2 would refuse every request on the 38 CSRF-bound routes.
4. **Release 4: 21 migrations, kit built and rehearsed locally, not run**:
   `20261119110000_dropped_bucket_literals_and_guard` to
   `20261122200000_reviewed_document_person_appeal`. Kit:
   `docs/evidence/followup-3-production-apply-20261122/`, four batches (#1-#2, #3-#7,
   #8, #9-#21) that end at 305 rows, rehearsed against release 3's post-state with
   production's drift, which it reproduces byte for byte. Every migration applied there
   in order, every batch read back EQUAL, and the negative cases refused with nothing
   written. The kit pins the migrations tree `d43b12a8` (`fe8c69d1`); the head that
   merges after it must carry it, and the head that merges after release 3 must still
   carry `be49d283` (the last such commit on the branch is `6252566a`). It runs only
   after releases 1-3 are applied, merged and deployed with release 3's fingerprint
   unchanged. No batch breaks release 3's deployed code; the merge follows batch 4.
5. **Release 5: 2 migrations, written and tested locally on 9 December, with
   no kit yet**: `20261209100000_account_deletion_retires_exports.sql` (D-150)
   and `20261209110000_embryo_withdrawal_draft_purge_reason.sql` (D-149). Both
   applied cleanly in a fresh local 304-migration reset and passed their pgTAP
   and Vitest suites. Read-only pre-check queries, locks and ordering are in
   `docs/evidence/release-5-notes-20261209.md`. Runs only after release 4 reads
   back EQUAL and its branch is merged and deployed.
