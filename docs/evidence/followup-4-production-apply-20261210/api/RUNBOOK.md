# Running guarded Release 5 over HTTPS

Transport: Supabase Management API SQL endpoint (`./api-run.py`, SHA-256
`caf4168b…0a45`), project `zuvloczwgrayonqabnss`, with `SUPABASE_ACCESS_TOKEN`
in the environment. Never print, log, or commit the token.

**This release runs only after Release 4 is applied (`305` / `20261122200000`,
`EQUAL` to Release 4's batch-4 post-state) and PR #326 is merged and deployed.**

## 0. Preconditions (stop if any fails)

1. Release 4 is applied, verified `EQUAL`, ledger `305` / `20261122200000`, and
   PR #326 is merged and deployed on `main` with post-deploy fingerprint `EQUAL`.
2. PR #327's head has all required CI checks green on one attempt and carries
   migration tree `ef3cb47fa39432ad143c032c58c8d97afe54f209`.
3. `SUPABASE_ACCESS_TOKEN` is set (`test -n "$SUPABASE_ACCESS_TOKEN"`).
4. Owner gives explicit Go via clickable confirmation after Step 4 read-only
   pre-checks and before Step 5.

## 1. Rebuild batch files and verify checksums

```sh
python3 -I generate.py --head <PR 327 head> final >/dev/null
sha256sum -c SHA256SUMS
```

## 2–3. Probes (read-only)

- `p-session.sql`: `postgres`, `statement_timeout <= 180s`, `search_path` names `public`.
- `p-error.sql`: `rc=3`, `ERROR:  P0001: PROBE_ERROR_FORMAT_ONLY`.

## 4. Read-only pre-checks and pre-state

- `production-readonly-prechecks.sql` -> `prechecks.json`: ledger `305` /
  `20261122200000`, `17/17` guards `ok`, `1/1` `constraint_guards` `ok`,
  `3/3` `must_be_zero == 0`.
- `fingerprint.sql` -> `fp-pre.json` -> `check-readback.py ... 1 pre` (`EQUAL`).
- Show results to owner and ask for Go before Step 5.

## 5–6. Whole-release dry run and Batch 1 apply

One atomic batch (`#1-#2`: `20261209100000`, `20261209110000`). Holds
`AccessExclusiveLock` on `public.generated_exports` (0 rows in production);
`20261209110000` is catalog-only.

- `all-batches-dry-run.sql`: `rc=3`, sentinel `True`; `fp-after-dry-all` `EQUAL 1 pre`.
- `batch-1-dry-run.sql`: `rc=3`, sentinel `True`; `fp-1-after-dry` `EQUAL 1 pre`.
- `batch-1-apply.sql`: `rc=0`; `fp-1-post` `EQUAL 1 post`; ledger `307` / `20261209110000`.

## 7–8. Merge, deploy, evidence, revoke token

1. Merge PR #327 to `main`, watch Vercel + Cloudflare Deploy, verify
   `fp-after-merge` still `EQUAL 1 post`.
2. Commit `results/` evidence (excluding regenerated `.sql` files and tokens) and
   comment on PR #327.
3. Remind owner to revoke `SUPABASE_ACCESS_TOKEN` at
   `https://supabase.com/dashboard/account/tokens`.
