# PR 324 (Release 1) guarded production release, 9–10 December 2026 (UTC)

Transport: Supabase Management API SQL endpoint (`../../api/api-run.py`), project
`zuvloczwgrayonqabnss`, following `../../api/RUNBOOK.md` and `../../guarded/README.md`.
Every rc is in `rc.log`. Regenerated `.sql` files and tokens are excluded.

## Preconditions (step 0)

- PR #324 head `87bb33d83619dcee7d5429bbb2f8a1c4ed602466`, 16/16 checks green, `CLEAN`.
- `generate.py --head 87bb33d8 final` matched `538dcee6` migration tree `d8bfc25a`.
- `guarded/SHA256SUMS` and `api/SHA256SUMS` all `OK`.

## Probes and read-only pre-checks (steps 3–4, before owner Go)

- `p-session`: rc 0 (`postgres`, `2min`, `"$user", public, extensions`, PG 17.6).
- `p-error`: rc 3 (`ERROR:  P0001: PROBE_ERROR_FORMAT_ONLY`).
- `prechecks.json`: ledger `248` / `20261011010251`, `above_main_max=0`,
  `release_versions_present=0`; `12/12` guards `ok`, `19/19` `must_be_zero=0`,
  `6/6` `registry_md5` and `definitions` equal mirror.
- `fp-pre.json`: `EQUAL batch 1 pre-state summary`.

Owner gave Go via clickable confirmation before step 5.

## Whole-release dry run (step 5)

- Initial attempt hit a transient Cloudflare 502 on `/database/query` (zero writes);
  after a 60s wait `p-session-retry3` returned 201 and `dry-all` ran cleanly:
  `rc=3`, `DRY_RUN_COMPLETE_ALL_CHECKS_PASSED`, sentinel `True`.
- `fp-after-dry-all.json`: `EQUAL batch 1 pre-state summary`.

## Batches (step 6)

| Batch | Dry run | After dry | Apply | Post | Ledger |
| --- | --- | --- | --- | --- | --- |
| 1 | rc 3, sentinel True | EQUAL pre | rc 0 | EQUAL post | 253 / `20261016175000` |
| 2 | rc 3, sentinel True | EQUAL pre | rc 0 | EQUAL post | 259 / `20261016196000` |
| 3 | rc 3, sentinel True | EQUAL pre | rc 0 | EQUAL post | 272 / `20261016220000` |
| 4 | rc 3, sentinel True | EQUAL pre | rc 0 | EQUAL post | 273 / `20261016221000` |

## Merge and deploy (step 7)

- PR #324 marked ready and merged with merge commit `418a27fd13da46ae22e311481b17aa8f309cfacd`.
- Vercel production deployment completed (`https://inherit.bio` HTTP 200).
- `fp-after-merge.json`: `EQUAL batch 4 post-state summary`.
- Posted results comment on PR #324 (`#issuecomment-7578549492`).
