-- Read-only pre-checks for guarded Release 5 (20261209100000 and 20261209110000).
-- Single SELECT returning one jsonb column named "prechecks", no user data.
with
session_info as materialized (
  select jsonb_build_object(
    'current_user', current_user,
    'server_version', current_setting('server_version'),
    'statement_timeout', current_setting('statement_timeout'),
    'lock_timeout', current_setting('lock_timeout'),
    'search_path', current_setting('search_path')
  ) as v
),
ledger_info as materialized (
  select jsonb_build_object(
    'count', count(*),
    'max', max(version),
    'above_release_4_max', count(*) filter (where version > '20261122200000'),
    'release_versions_present', count(*) filter (where version in ('20261209100000', '20261209110000'))
  ) as v
  from supabase_migrations.schema_migrations
),
-- Migration 1 (#01 20261209100000) guards: evaluated under caller's search_path
m1_expected(label, sig, want_md5, want_acl) as (
  values
    ('#01 public.purge_account_deletion_database_v1(uuid,text)', 'public.purge_account_deletion_database_v1(uuid,text)', 'c841680842a25bc0dde022b82cff1d73', '{postgres=X/postgres,service_role=X/postgres}'),
    ('#01 private.guard_segmented_export_publication_v1()', 'private.guard_segmented_export_publication_v1()', '9a1be2a29ad6fd2c396ccc682cfd48d9', '{postgres=X/postgres}'),
    ('#01 private.account_archive_test_cleanup_due_v1()', 'private.account_archive_test_cleanup_due_v1()', 'ad84ea491ab313a1b5292b57b7aae42e', '{postgres=X/postgres}'),
    ('#01 private.account_archive_test_disposal_due_v1()', 'private.account_archive_test_disposal_due_v1()', 'af2b75a59c30810772c0dd77541e10ad', '{postgres=X/postgres}'),
    ('#01 private.guard_export_archive_delete_v1()', 'private.guard_export_archive_delete_v1()', 'a4ad6defaa419d2823971fd7428c65f0', '{postgres=X/postgres}'),
    ('#01 private.guard_account_archive_r2_allocation_v1()', 'private.guard_account_archive_r2_allocation_v1()', '7439e0507869cd953856de1806b70637', '{postgres=X/postgres}'),
    ('#01 private.account_archive_r2_disposal_frame_v1(uuid,bigint,text)', 'private.account_archive_r2_disposal_frame_v1(uuid,bigint,text)', '3b3b5a2f35cb39c9d61138c202bb149f', '{postgres=X/postgres}'),
    ('#01 private.claim_account_archive_r2_disposal_v1(uuid,bigint,text)', 'private.claim_account_archive_r2_disposal_v1(uuid,bigint,text)', '81f69024e9a8c19884c3b1ea21614aab', '{postgres=X/postgres}'),
    ('#01 private.ack_account_archive_r2_disposal_v1(uuid,bigint,text,jsonb,jsonb)', 'private.ack_account_archive_r2_disposal_v1(uuid,bigint,text,jsonb,jsonb)', '1f51b0f704552f48ec1cec585b308748', '{postgres=X/postgres}')
),
m1_guards as materialized (
  select e.label, jsonb_build_object(
    'function', e.sig,
    'present', p.oid is not null,
    'want_md5', e.want_md5,
    'have_md5', case when p.oid is not null then md5(pg_get_functiondef(p.oid)) end,
    'want_acl', e.want_acl,
    'have_acl', p.proacl::text,
    'ok', (p.oid is not null and md5(pg_get_functiondef(p.oid)) = e.want_md5 and p.proacl::text = e.want_acl)
  ) as obj
  from m1_expected e
  left join pg_proc p on p.oid = to_regprocedure(e.sig)
),
m1_cleanup_guard as materialized (
  select '#01 public.export_archive_cleanup_v1' as label, jsonb_build_object(
    'function', 'public.export_archive_cleanup_v1',
    'present', count(p.oid) = 1,
    'want_md5', '25fa3ce71b73fb0c371d1bb9af836bd7',
    'have_md5', max(md5(pg_get_functiondef(p.oid))),
    'want_acl', '{postgres=X/postgres,service_role=X/postgres}',
    'have_acl', max(p.proacl::text),
    'ok', (count(p.oid) = 1 and max(md5(pg_get_functiondef(p.oid))) = '25fa3ce71b73fb0c371d1bb9af836bd7'
           and max(p.proacl::text) = '{postgres=X/postgres,service_role=X/postgres}')
  ) as obj
  from pg_proc p
  where p.pronamespace = 'public'::regnamespace and p.proname = 'export_archive_cleanup_v1'
),
constraint_guards as materialized (
  select jsonb_build_object(
    'generated_exports_origin_owner_shape', (
      select jsonb_build_object(
        'present', c.oid is not null,
        'validated', coalesce(c.convalidated, false),
        'want_md5', 'af0c469230034226b6d8686ce95a0134',
        'have_md5', case when c.oid is not null then md5(pg_get_constraintdef(c.oid)) end,
        'ok', (c.oid is not null and c.convalidated and md5(pg_get_constraintdef(c.oid)) = 'af0c469230034226b6d8686ce95a0134')
      )
      from (select 1) d
      left join pg_constraint c on c.conrelid = 'public.generated_exports'::regclass
        and c.conname = 'generated_exports_origin_owner_shape' and c.contype = 'c'
    )
  ) as v
),
-- Migration 2 (#02 20261209110000) guards: evaluated under transaction-local search_path = pg_catalog
m2_expected(label, sig, want_md5, want_acl) as (
  values
    ('#02 private.queue_refused_invitation_draft_v1(text,uuid,timestamptz,bigint)', 'private.queue_refused_invitation_draft_v1(text,uuid,timestamptz,bigint)', '54ab785feca9114bb097e5fbe1484dd9', '{postgres=X/postgres}'),
    ('#02 private.assert_refused_draft_v1(public.retention_due_phases)', 'private.assert_refused_draft_v1(public.retention_due_phases)', '2a3140aa5a06b81b18712022e19d77e9', '{postgres=X/postgres}'),
    ('#02 public.claim_refused_invitation_draft_purge_v1(text)', 'public.claim_refused_invitation_draft_purge_v1(text)', '3df31cdead4a6cb6e16c1ec0f639597e', '{postgres=X/postgres,service_role=X/postgres}'),
    ('#02 public.fail_refused_invitation_draft_purge_v1(uuid,text)', 'public.fail_refused_invitation_draft_purge_v1(uuid,text)', 'b3653630e73ec5302acdb2d26ef96dc2', '{postgres=X/postgres,service_role=X/postgres}'),
    ('#02 public.run_due_embryo_retention_phases_v1()', 'public.run_due_embryo_retention_phases_v1()', 'adb3bb0b95abfe8b56d3c78d156c4956', '{postgres=X/postgres,service_role=X/postgres}'),
    ('#02 private.assert_evidence_attachment_current_v1(uuid,uuid)', 'private.assert_evidence_attachment_current_v1(uuid,uuid)', '66a206a61033d6b8dab7efd327334292', '{postgres=X/postgres,service_role=X/postgres}'),
    ('#02 public.withdraw_embryo_uploader_consent_v1(uuid,uuid,uuid,text,timestamptz)', 'public.withdraw_embryo_uploader_consent_v1(uuid,uuid,uuid,text,timestamptz)', 'ce28faa22cc26e27f397ae509e588964', '{postgres=X/postgres,service_role=X/postgres}')
),
m2_pin as materialized (
  select pg_catalog.set_config('search_path', 'pg_catalog', true) as sp
  from session_info, m1_guards, m1_cleanup_guard, constraint_guards
  limit 1
),
m2_guards as materialized (
  select e.label, jsonb_build_object(
    'function', e.sig,
    'present', p.oid is not null,
    'want_md5', e.want_md5,
    'have_md5', case when p.oid is not null then md5(pg_catalog.pg_get_functiondef(p.oid)) end,
    'want_acl', e.want_acl,
    'have_acl', p.proacl::text,
    'ok', (p.oid is not null and md5(pg_catalog.pg_get_functiondef(p.oid)) = e.want_md5 and p.proacl::text = e.want_acl)
  ) as obj
  from m2_pin, m2_expected e
  left join pg_catalog.pg_proc p on p.oid = pg_catalog.to_regprocedure(e.sig)
),
all_guards as (
  select jsonb_object_agg(label, obj order by label) as v
  from (
    select label, obj from m1_guards
    union all
    select label, obj from m1_cleanup_guard
    union all
    select label, obj from m2_guards
  ) g
),
must_be_zero as (
  select jsonb_build_object(
    'disposal_scope_helper_present', (
      select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'private' and p.proname = 'account_archive_disposal_scope_v1'
    ),
    'cancelled_draft_purge_helper_present', (
      select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'private' and p.proname = 'queue_cancelled_draft_purge_v1'
    ),
    'requester_principal_not_null_missing', (
      select case when exists (
        select 1 from pg_attribute
        where attrelid = 'public.generated_exports'::regclass
          and attname = 'requester_principal_id' and attnotnull and not attisdropped
      ) then 0 else 1 end
    )
  ) as v
),
sizes as (
  select jsonb_build_object(
    'generated_exports', (select count(*) from public.generated_exports),
    'export_archive_jobs', (select count(*) from private.export_archive_jobs),
    'retention_due_phases', (select count(*) from public.retention_due_phases)
  ) as v
),
context_info as (
  select jsonb_build_object(
    'detached_purged_exports', (select count(*) from public.generated_exports where status = 'purged' and account_id is null),
    'live_embryo_draft_phases', (select count(*) from public.retention_due_phases where retention_id = 'embryo.cohort-draft-30d' and status in ('pending', 'claimed', 'retry')),
    'pending_account_deletions', (select count(*) from public.account_deletion_requests where state = 'delete_started')
  ) as v
)
select jsonb_build_object(
  'session', (select v from session_info),
  'ledger', (select v from ledger_info),
  'guards', (select v from all_guards),
  'constraint_guards', (select v from constraint_guards),
  'must_be_zero', (select v from must_be_zero),
  'sizes', (select v from sizes),
  'context', (select v from context_info)
) as prechecks;
