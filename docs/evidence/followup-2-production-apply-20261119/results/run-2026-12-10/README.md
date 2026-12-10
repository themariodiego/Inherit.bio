# Release 3 guarded production release, 10 December 2026 (UTC)

Transport: Supabase Management API SQL endpoint (`../../api/api-run.py`), project
`zuvloczwgrayonqabnss`, following `../../api/RUNBOOK.md` and `../../guarded/README.md`.
Executed under owner-approved back-to-back cadence for Releases 2–4 before merging PR #326.

## Preconditions and read-only pre-checks (steps 1–4, before owner Go)

- `generate.py --head 6252566a final` matched tree `be49d283`; all `SHA256SUMS` lines `OK`.
- `p-session`: rc 0 (`postgres`, `2min`, `"$user", public, extensions`, names `public`);
  `p-error`: rc 3 (`P0001`).
- `prechecks.json`: ledger `280` / `20261023140000`, `11/11` guards `ok`,
  `12/12` `must_be_zero=0`, `2/2` `compat_must_be_zero=0`, `definitions` equal mirror,
  `subject_invitations=0`.
- `fp-pre.json`: `EQUAL batch 1 pre-state summary`.

Owner gave Go via clickable confirmation before step 5.

## Whole-release dry run and batches (steps 5–6)

- `dry-all`: rc 3, sentinel `True`; `fp-after-dry-all`: `EQUAL batch 1 pre-state summary`.

| Batch | Dry run | After dry | Apply | Post | Ledger |
| --- | --- | --- | --- | --- | --- |
| 1 | rc 3, sentinel True | EQUAL pre | rc 0 | EQUAL post | 283 / `20261025200000` |
| 2 | rc 3, sentinel True | EQUAL pre | rc 0 | EQUAL post | 284 / `20261025400000` |
