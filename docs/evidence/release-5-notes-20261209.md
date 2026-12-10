# Release 5 notes (`20261209100000` and `20261209110000`)

Local work only. Nothing here was run against production or any hosted database.

Release 5 holds two guarded migrations in file order, stacked on Release 4's
post-state (`20261122200000_reviewed_document_person_appeal.sql`, 305 ledger
rows):

1. `20261209100000_account_deletion_retires_exports.sql` (D-150)
2. `20261209110000_embryo_withdrawal_draft_purge_reason.sql` (D-149)

Ending ledger after Release 5: **307 rows**, max `20261209110000`. Neither
migration touches any of the eight comment-stripped production bodies in
`docs/evidence/followup-2-production-apply-20261119/rehearsal/scripts/drift.sh`.

---

## 1. `20261209100000_account_deletion_retires_exports.sql` (D-150)

### What it changes

- `public.generated_exports.requester_principal_id`: drops `NOT NULL`.
- `public.generated_exports` CHECK `generated_exports_origin_owner_shape`:
  replaces `af0c4692…` with `6a705a5d…`, admitting `(account_id IS NULL AND requester_principal_id IS NULL)` solely when `origin_kind = 'account'`, `artifact_mode = 'segmented_archive'`, `status = 'purged'`, `completed_at IS NULL`, and `expires_at IS NULL`.
- New postgres-only helper `private.account_archive_disposal_scope_v1(private.export_archive_jobs, public.generated_exports)` (`{postgres=X/postgres}`): keeps disposal discovery open for purged accounts and purged or transferred subject records without weakening live authority in `private.account_archive_job_scope_v1`.
- Four existing functions patched in place (md5-guarded, ACL unchanged):
  - `private.guard_segmented_export_publication_v1()` (`9a1be2a2…` → `a7633af4…`, `{postgres=X/postgres}`)
  - `public.purge_account_deletion_database_v1(uuid,text,text)` (`c8416808…` → `d1396fde…`, `{postgres=X/postgres,service_role=X/postgres}`)
  - `private.account_archive_test_cleanup_due_v1(integer)` (`ad84ea49…` → `8941e741…`, `{postgres=X/postgres}`)
  - `private.account_archive_test_disposal_due_v1(integer)` (`af2b75a5…` → `6a4fa683…`, `{postgres=X/postgres}`)
- Pinned unchanged: `private.guard_export_archive_delete_v1`, `private.guard_account_archive_r2_allocation_v1`, `public.export_archive_cleanup_v1`.

### Read-only pre-checks (run under release session)

```sql
select
 (select count(*) from pg_attribute where attrelid='public.generated_exports'::regclass
   and attname='requester_principal_id' and attnotnull and not attisdropped) as must_be_1_requester_principal_not_null,
 (select count(*) from pg_constraint where conrelid='public.generated_exports'::regclass
   and conname='generated_exports_origin_owner_shape' and contype='c' and convalidated
   and md5(pg_get_constraintdef(oid))='af0c469230034226b6d8686ce95a0134') as must_be_1_owner_shape_check_as_reviewed,
 (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where n.nspname='private' and p.proname='account_archive_disposal_scope_v1') as must_be_zero_disposal_scope_present,
 (select count(*) from public.generated_exports where status='purged' and account_id is null) as context_detached_purged_exports,
 (select count(*) from public.generated_exports) as context_rows_generated_exports,
 current_user as context_current_user,
 current_setting('search_path') as context_search_path;
```

### Locks and deployed-code compatibility

- Takes `ACCESS EXCLUSIVE` on `public.generated_exports` for `ALTER COLUMN requester_principal_id DROP NOT NULL` and the `DROP CONSTRAINT` / `ADD CONSTRAINT` validation scan.
- Safe in either deploy order: production exports currently answer 503 with zero segmented archive rows, and `src/lib/supabase/types.ts` only widens `requester_principal_id` to `string | null`.

---

## 2. `20261209110000_embryo_withdrawal_draft_purge_reason.sql` (D-149)

### What it changes

- New postgres-only helper `private.queue_cancelled_draft_purge_v1(text,uuid,timestamptz,bigint,text)` (`f68b920c…`, `{postgres=X/postgres}`): accepts `'upload-consent-withdrawn'` for `co_parent` cohort drafts alongside `'invitation-refused'` for `co_parent` and `adult_subject` drafts.
- Pinned unchanged: `private.queue_refused_invitation_draft_v1(text,uuid,timestamptz,bigint)` (`54ab785f…`, `{postgres=X/postgres}`).
- Six existing functions patched in place under `search_path = pg_catalog` md5/ACL guards (caller `search_path` restored after each block):
  - `private.assert_refused_draft_v1(public.retention_due_phases)` (`2a3140aa…` → `1eb859be…`, `{postgres=X/postgres}`)
  - `public.claim_refused_invitation_draft_purge_v1(text)` (`3df31cde…` → `726cdf9c…`, `{postgres=X/postgres,service_role=X/postgres}`)
  - `public.fail_refused_invitation_draft_purge_v1(uuid,text)` (`b3653630…` → `fc4686df…`, `{postgres=X/postgres,service_role=X/postgres}`)
  - `public.run_due_embryo_retention_phases_v1()` (`adb3bb0b…` → `b27f1d5d…`, `{postgres=X/postgres,service_role=X/postgres}`)
  - `private.assert_evidence_attachment_current_v1(uuid,uuid)` (`66a206a6…` → `ebd390d1…`, `{postgres=X/postgres,service_role=X/postgres}`)
  - `public.withdraw_embryo_uploader_consent_v1(uuid,uuid,uuid,text,timestamptz)` (`ce28faa2…` → `8e4b3ccd…`, `{postgres=X/postgres,service_role=X/postgres}`)

### Read-only pre-checks (run under `search_path = pg_catalog`)

```sql
select
 (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where n.nspname='private' and p.proname='queue_cancelled_draft_purge_v1') as must_be_zero_helper_present,
 (select count(*) from pg_proc p where p.pronamespace='private'::regnamespace
   and p.proname='queue_refused_invitation_draft_v1'
   and md5(pg_get_functiondef(p.oid))='54ab785feca9114bb097e5fbe1484dd9'
   and p.proacl::text='{postgres=X/postgres}') as must_be_1_refused_queue_as_reviewed,
 (select count(distinct x.sig) from pg_proc p join (values
   ('private.assert_refused_draft_v1(public.retention_due_phases)','2a3140aa5a06b81b18712022e19d77e9','{postgres=X/postgres}'),
   ('public.claim_refused_invitation_draft_purge_v1(text)','3df31cdead4a6cb6e16c1ec0f639597e','{postgres=X/postgres,service_role=X/postgres}'),
   ('public.fail_refused_invitation_draft_purge_v1(uuid,text)','b3653630e73ec5302acdb2d26ef96dc2','{postgres=X/postgres,service_role=X/postgres}'),
   ('public.run_due_embryo_retention_phases_v1()','adb3bb0b95abfe8b56d3c78d156c4956','{postgres=X/postgres,service_role=X/postgres}'),
   ('private.assert_evidence_attachment_current_v1(uuid,uuid)','66a206a61033d6b8dab7efd327334292','{postgres=X/postgres,service_role=X/postgres}'),
   ('public.withdraw_embryo_uploader_consent_v1(uuid,uuid,uuid,text,timestamptz)','ce28faa22cc26e27f397ae509e588964','{postgres=X/postgres,service_role=X/postgres}')
  ) as x(sig,body_md5,acl) on p.oid=to_regprocedure(x.sig)
   and md5(pg_get_functiondef(p.oid))=x.body_md5 and p.proacl::text=x.acl) as must_be_6_guarded_bodies_as_reviewed,
 (select count(*) from public.retention_due_phases where retention_id='embryo.cohort-draft-30d'
   and status in ('pending','claimed','retry')) as context_live_embryo_draft_phases,
 current_user as context_current_user,
 current_setting('search_path') as context_search_path;
```

### Locks and deployed-code compatibility

- Catalog-only (`CREATE FUNCTION` / `CREATE OR REPLACE FUNCTION`); holds no table lock beyond `ACCESS SHARE` on catalogs.
- Safe in either deploy order: no function signature, return type, or ACL changes.

---

## Local rehearsal verification (9 December 2026)

- Fresh `pnpm exec supabase db reset --local` applied all 304 repository migrations (302 base + both Release 5 migrations) with zero errors.
- pgTAP: `account_deletion_retires_exports.sql` (65/65), `embryo_withdrawal_draft_purge_reason.sql` (34/34), `export_member_plan.sql` (40/40), 11 existing export/deletion suites (1,111/1,111), and 8 existing embryo/refusal suites (388/388) all passed.
- Vitest: all 24 `scripts/*migration*.test.ts` suites (266/266 tests) passed.
