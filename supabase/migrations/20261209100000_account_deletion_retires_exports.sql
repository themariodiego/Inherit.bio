-- =====================================================================
-- PRODUCTION RELEASE: GUARDED. This migration is applied to local and CI
-- databases only. It must reach a hosted database through the guarded
-- production release (preflight, postflight, receipt), never as a side
-- effect of a merge. It follows 20260923123240 (export archive persistence
-- and cleanup door), 20260930235000 (account deletion purge), 20260930243000
-- (generated_exports origin owner shape), 20261009184100 (R2 reservations
-- and disposal doors), and 20261016196000 (subject export scope, publication
-- guard, and TEST cleanup/disposal readers). It goes into a release after
-- all of them (release 5, after release 4's 20261122200000).
-- =====================================================================
--
-- D-150 (docs/protocol/defects.md): account deletion could not finish for an
-- account that ever had an archive export reserve a segment, and the archive
-- disposal reader missed stopped subject exports once their subject record
-- was purged, transferred, or deleted with its account.
--
-- Two halves, fixed together without weakening any disposal retention guard:
--
--   1. Account deletion retires segmented exports through the export cleanup
--      door before removing principal, subject, profile and Auth rows:
--        - public.generated_exports.requester_principal_id becomes nullable,
--          and generated_exports_origin_owner_shape admits null account_id
--          and null requester_principal_id ONLY for a terminal
--          status='purged' segmented archive export with null completed_at
--          and null expires_at. Every non-purged row keeps its exact prior
--          owner shape.
--        - private.guard_segmented_export_publication_v1() forbids inserting
--          an owner-null account export, permits detaching account_id and
--          requester_principal_id ONLY on the exact transition to
--          status='purged' when no attempt is writing or bytes_complete and
--          at least one segment exists, and locks a detached purged row
--          against any subsequent identity or status change.
--        - public.purge_account_deletion_database_v1(uuid,text) locks the
--          account's exports, stops every writing or bytes_complete attempt
--          through public.export_archive_cleanup_v1('stop', ...), revokes
--          remaining download rows, scrubs nonce envelopes for retained
--          segmented exports that have segments, retires those rows to
--          status='purged' with null account_id and null
--          requester_principal_id, and deletes only legacy or segment-less
--          exports. private.guard_export_archive_delete_v1() and
--          private.guard_account_archive_r2_allocation_v1() stay untouched:
--          reserved segment keys and R2 allocations are never deleted.
--   2. Disposal discovery covers purged accounts and purged or transferred
--      subject records:
--        - private.account_archive_disposal_scope_v1(job, export) checks
--          only the static account-origin export contract shape (and matches
--          account_id when non-null or detached status='purged' when null)
--          without requiring an active subject row.
--        - private.account_archive_test_cleanup_due_v1() and
--          private.account_archive_test_disposal_due_v1() call
--          private.account_archive_disposal_scope_v1 instead of
--          private.account_archive_job_scope_v1. Live generation, completion
--          and delivery keep private.account_archive_job_scope_v1 unchanged.
--
-- Every patched body is md5-guarded with its exact reviewed ACL, one anchor
-- per patch, successor md5 and unchanged ACL asserted (55000 otherwise).

do $predecessor$
begin
 if not exists(select 1 from pg_proc p where p.oid=to_regprocedure('public.purge_account_deletion_database_v1(uuid,text)')
   and md5(pg_get_functiondef(p.oid))='c841680842a25bc0dde022b82cff1d73'
   and p.proacl::text='{postgres=X/postgres,service_role=X/postgres}')
  or not exists(select 1 from pg_proc p where p.oid=to_regprocedure('private.guard_segmented_export_publication_v1()')
   and md5(pg_get_functiondef(p.oid))='9a1be2a29ad6fd2c396ccc682cfd48d9' and p.proacl::text='{postgres=X/postgres}')
  or not exists(select 1 from pg_proc p where p.oid=to_regprocedure('private.account_archive_test_cleanup_due_v1()')
   and md5(pg_get_functiondef(p.oid))='ad84ea491ab313a1b5292b57b7aae42e' and p.proacl::text='{postgres=X/postgres}')
  or not exists(select 1 from pg_proc p where p.oid=to_regprocedure('private.account_archive_test_disposal_due_v1()')
   and md5(pg_get_functiondef(p.oid))='af2b75a59c30810772c0dd77541e10ad' and p.proacl::text='{postgres=X/postgres}')
  -- Unchanged guards and disposal doors pinned here.
  or not exists(select 1 from pg_proc p where p.oid=to_regprocedure('private.guard_export_archive_delete_v1()')
   and md5(pg_get_functiondef(p.oid))='a4ad6defaa419d2823971fd7428c65f0' and p.proacl::text='{postgres=X/postgres}')
  or not exists(select 1 from pg_proc p where p.oid=to_regprocedure('private.guard_account_archive_r2_allocation_v1()')
   and md5(pg_get_functiondef(p.oid))='7439e0507869cd953856de1806b70637' and p.proacl::text='{postgres=X/postgres}')
  or not exists(select 1 from pg_proc p where p.pronamespace='public'::regnamespace and p.proname='export_archive_cleanup_v1'
   and md5(pg_get_functiondef(p.oid))='25fa3ce71b73fb0c371d1bb9af836bd7'
   and p.proacl::text='{postgres=X/postgres,service_role=X/postgres}')
  or not exists(select 1 from pg_proc p where p.oid=to_regprocedure('private.account_archive_r2_disposal_frame_v1(uuid,bigint,text)')
   and md5(pg_get_functiondef(p.oid))='3b3b5a2f35cb39c9d61138c202bb149f' and p.proacl::text='{postgres=X/postgres}')
  or not exists(select 1 from pg_proc p where p.oid=to_regprocedure('private.claim_account_archive_r2_disposal_v1(uuid,bigint,text)')
   and md5(pg_get_functiondef(p.oid))='81f69024e9a8c19884c3b1ea21614aab' and p.proacl::text='{postgres=X/postgres}')
  or not exists(select 1 from pg_proc p where p.oid=to_regprocedure('private.ack_account_archive_r2_disposal_v1(uuid,bigint,text,jsonb,jsonb)')
   and md5(pg_get_functiondef(p.oid))='1f51b0f704552f48ec1cec585b308748' and p.proacl::text='{postgres=X/postgres}')
  or (select md5(pg_get_constraintdef(c.oid)) from pg_constraint c
   where c.conrelid='public.generated_exports'::regclass and c.conname='generated_exports_origin_owner_shape'
    and c.contype='c' and c.convalidated) is distinct from 'af0c469230034226b6d8686ce95a0134'
  or not exists(select 1 from pg_attribute a
   where a.attrelid='public.generated_exports'::regclass and a.attname='requester_principal_id' and a.attnotnull)
  or to_regprocedure('private.account_archive_disposal_scope_v1(private.export_archive_jobs,public.generated_exports)') is not null then
  raise exception using errcode='55000',message='account deletion export retirement prerequisite differs'; end if;
end;
$predecessor$;

-- 1. Allow detached terminal status='purged' segmented archive rows on public.generated_exports.
alter table public.generated_exports alter column requester_principal_id drop not null;
alter table public.generated_exports drop constraint generated_exports_origin_owner_shape;
alter table public.generated_exports add constraint generated_exports_origin_owner_shape check (
 (requester_principal_id is not null and (
   (origin_kind='account' and account_id is not null)
   or (origin_kind='independent-rights' and account_id is null and target_kind='subject' and export_kind='subject_raw'
    and purpose='raw.export' and archive_version='archive-segments-v1' and subject_partitions=jsonb_build_array(target_id))))
 or (status='purged' and archive_version='archive-segments-v1' and account_id is null
   and requester_principal_id is null and completed_at is null and expires_at is null));

-- 2. Closed disposal-obligation predicate: static account-origin contract shape,
--    including purged accounts and purged or transferred subject records.
create function private.account_archive_disposal_scope_v1(p_job private.export_archive_jobs, p_export public.generated_exports)
returns boolean language plpgsql stable security definer set search_path = ''
as $function$
begin
 if p_job.export_id is null or p_export.id is distinct from p_job.export_id
  or p_job.origin->>'kind' is distinct from 'account'
  or p_export.origin_kind is distinct from 'account'
  or coalesce(p_job.origin->>'accountId','')!~'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
  return false; end if;
 if p_export.account_id is not null then
  if p_job.origin->>'accountId' is distinct from p_export.account_id::text then return false; end if;
 elsif p_export.status is distinct from 'purged' or p_export.requester_principal_id is not null then
  return false;
 end if;
 if p_job.export_contract='account-export-v1' then
  return p_job.route_id='api.export' and p_export.export_kind='account_portable'
   and p_export.target_kind='account' and p_export.target_id::text is not distinct from p_job.origin->>'accountId'; end if;
 return p_job.export_contract='subject-export-v1' and p_job.route_id='api.subject-export'
  and p_export.target_kind='subject' and p_export.export_kind='subject_raw';
end $function$;
revoke all on function private.account_archive_disposal_scope_v1(private.export_archive_jobs, public.generated_exports)
 from public, anon, authenticated, inherit_upload_only, service_role;

-- 3. Patch the four existing bodies in place, md5-guarded with exact anchors.
do $patch_d150$
declare item record; definition text; before_acl aclitem[];
begin
 for item in select * from (values
  (1,'private.guard_segmented_export_publication_v1()','9a1be2a29ad6fd2c396ccc682cfd48d9',
   'a7633af4708f669d63fde910642f7062','{postgres=X/postgres}',
   $old$ if tg_op='UPDATE' and old.archive_version='archive-segments-v1' and row(new.archive_version,new.account_id,
  new.requester_principal_id,new.export_kind,new.target_kind,new.target_id,new.purpose,new.lifecycle_revision,
  new.grant_revision,new.principal_graph_revision,new.principal_graph_fingerprint,new.export_revision,new.subject_partitions,new.requested_at)
  is distinct from row(old.archive_version,old.account_id,old.requester_principal_id,old.export_kind,old.target_kind,old.target_id,
  old.purpose,old.lifecycle_revision,old.grant_revision,old.principal_graph_revision,old.principal_graph_fingerprint,old.export_revision,old.subject_partitions,old.requested_at) then
  raise exception using errcode='23514',message='export_identity_immutable';end if;$old$,
   $new$ if tg_op='INSERT' and new.origin_kind='account' and (new.account_id is null or new.requester_principal_id is null) then
  raise exception using errcode='23514',message='export_identity_immutable';end if;
 if tg_op='UPDATE' and old.archive_version='archive-segments-v1' then
  if old.status='purged' and old.account_id is null and old.requester_principal_id is null and row(new.status,new.account_id,
   new.requester_principal_id,new.completed_at,new.expires_at,new.archive_version,new.export_kind,new.target_kind,new.target_id,
   new.purpose,new.lifecycle_revision,new.grant_revision,new.principal_graph_revision,new.principal_graph_fingerprint,
   new.export_revision,new.subject_partitions,new.requested_at) is distinct from row(old.status,old.account_id,
   old.requester_principal_id,old.completed_at,old.expires_at,old.archive_version,old.export_kind,old.target_kind,old.target_id,
   old.purpose,old.lifecycle_revision,old.grant_revision,old.principal_graph_revision,old.principal_graph_fingerprint,
   old.export_revision,old.subject_partitions,old.requested_at) then
   raise exception using errcode='23514',message='export_identity_immutable';end if;
  if row(new.archive_version,new.export_kind,new.target_kind,new.target_id,new.purpose,new.lifecycle_revision,
   new.grant_revision,new.principal_graph_revision,new.principal_graph_fingerprint,new.export_revision,new.subject_partitions,new.requested_at)
   is distinct from row(old.archive_version,old.export_kind,old.target_kind,old.target_id,old.purpose,old.lifecycle_revision,
   old.grant_revision,old.principal_graph_revision,old.principal_graph_fingerprint,old.export_revision,old.subject_partitions,old.requested_at)
   or (row(new.account_id,new.requester_principal_id) is distinct from row(old.account_id,old.requester_principal_id) and not(
    new.status='purged' and new.account_id is null and new.requester_principal_id is null
    and new.completed_at is null and new.expires_at is null
    and not exists(select 1 from private.export_archive_attempts a where a.export_id=old.id and a.state in('writing','bytes_complete'))
    and exists(select 1 from private.export_archive_segments s join private.export_archive_attempts a on a.id=s.attempt_id where a.export_id=old.id))) then
   raise exception using errcode='23514',message='export_identity_immutable';end if;
 end if;$new$,
   'publication guard'),
  (2,'public.purge_account_deletion_database_v1(uuid,text)','c841680842a25bc0dde022b82cff1d73',
   'f9ea85a41bff411fc5f2af5b8c1a1e1c','{postgres=X/postgres,service_role=X/postgres}',
   $old$  v_export_ids uuid[];
  v_storage_ids uuid[];
begin$old$,
   $new$  v_export_ids uuid[];
  v_retained_export_ids uuid[];
  v_attempt record;
  v_storage_ids uuid[];
begin$new$,
   'purge declarations'),
  (3,'public.purge_account_deletion_database_v1(uuid,text)','f9ea85a41bff411fc5f2af5b8c1a1e1c',
   'ef6d1137b59fa0fd063dd672f77a7c92','{postgres=X/postgres,service_role=X/postgres}',
   $old$  delete from public.download_ranges where session_id in (
    select id from public.download_sessions
    where account_id = v_account_id or principal_id = any(v_principal_ids)
      or object_id = any(v_storage_ids)
  );
  delete from public.download_sessions
    where account_id = v_account_id or principal_id = any(v_principal_ids)
      or object_id = any(v_storage_ids);$old$,
   $new$  delete from public.download_ranges where session_id in (
    select id from public.download_sessions
    where account_id = v_account_id or principal_id = any(v_principal_ids)
      or object_id = any(v_storage_ids)
      or (target_kind = 'export' and target_id = any(v_export_ids))
  );
  delete from public.download_sessions
    where account_id = v_account_id or principal_id = any(v_principal_ids)
      or object_id = any(v_storage_ids)
      or (target_kind = 'export' and target_id = any(v_export_ids));$new$,
   'purge export download sessions'),
  (4,'public.purge_account_deletion_database_v1(uuid,text)','ef6d1137b59fa0fd063dd672f77a7c92',
   'd1396fde283fc53d2d36484ca680c4f9','{postgres=X/postgres,service_role=X/postgres}',
   $old$  delete from public.genome_storage_objects where object_id = any(v_storage_ids);
  delete from public.generated_exports where id = any(v_export_ids);$old$,
   $new$  delete from public.genome_storage_objects where object_id = any(v_storage_ids);
  -- 20261209100000 (D-150): retire segmented archive exports through the
  -- export cleanup door before removing account/principal rows. Any export
  -- that reserved segments stays at status='purged' with null account and
  -- principal FKs so its R2 allocations remain discoverable for disposal.
  perform 1 from public.generated_exports where id = any(v_export_ids) order by id for update;
  for v_attempt in
    select a.export_id, a.id from private.export_archive_attempts a
    where a.export_id = any(v_export_ids) and a.state in ('writing', 'bytes_complete')
    order by a.export_id, a.id
  loop
    perform public.export_archive_cleanup_v1('stop', v_attempt.export_id, v_attempt.id, null);
  end loop;
  update private.export_archive_downloads
    set revoked_at = coalesce(revoked_at, clock_timestamp())
    where export_id = any(v_export_ids) and revoked_at is null;
  select coalesce(array_agg(e.id order by e.id), '{}'::uuid[]) into v_retained_export_ids
  from public.generated_exports e
  where e.id = any(v_export_ids)
    and e.archive_version = 'archive-segments-v1'
    and exists (
      select 1 from private.export_archive_segments s
      join private.export_archive_attempts a on a.id = s.attempt_id
      where a.export_id = e.id
    );
  if cardinality(v_retained_export_ids) > 0 then
    update private.export_archive_nonce_uses
      set envelope = null, operation = null, consumed_at = null, export_id = null
      where export_id = any(v_retained_export_ids);
    update public.generated_exports
      set status='purged',account_id=null,requester_principal_id=null,completed_at=null,expires_at=null
      where id = any(v_retained_export_ids)
        and (status <> 'purged' or account_id is not null or requester_principal_id is not null);
  end if;
  delete from public.generated_exports
    where id = any(v_export_ids) and not (id = any(v_retained_export_ids));$new$,
   'purge export retirement'),
  (5,'private.account_archive_test_cleanup_due_v1()','ad84ea491ab313a1b5292b57b7aae42e',
   '8941e7410e93c2017439656bb483f341','{postgres=X/postgres}',
   $old$  where e.origin_kind='account' and private.account_archive_job_scope_v1(j,e)
   and e.purpose='raw.export' and e.archive_version='archive-segments-v1'
   and jsonb_typeof(j.origin)='object' and (select count(*) from jsonb_object_keys(j.origin))=3
   and j.origin ?& array['kind','accountId','sessionId'] and j.origin->>'kind'='account'
   and j.origin->>'accountId'=e.account_id::text$old$,
   $new$  where private.account_archive_disposal_scope_v1(j,e)
   and e.purpose='raw.export' and e.archive_version='archive-segments-v1'
   and jsonb_typeof(j.origin)='object' and (select count(*) from jsonb_object_keys(j.origin))=3
   and j.origin ?& array['kind','accountId','sessionId'] and j.origin->>'kind'='account'$new$,
   'cleanup due scope'),
  (6,'private.account_archive_test_disposal_due_v1()','af2b75a59c30810772c0dd77541e10ad',
   '6a4fa683046b753e217f1e320e93375e','{postgres=X/postgres}',
   $old$  where job.origin->>'kind'='account' and export.origin_kind='account'
   and private.account_archive_job_scope_v1(job,export)
   and job.origin->>'accountId'=export.account_id::text$old$,
   $new$  where private.account_archive_disposal_scope_v1(job,export)$new$,
   'disposal due scope')
 ) as patch(ordinal,target,before_md5,after_md5,acl,old_fragment,new_fragment,label) order by ordinal loop
  select pg_get_functiondef(p.oid),p.proacl into definition,before_acl from pg_proc p
   where p.oid=item.target::regprocedure and md5(pg_get_functiondef(p.oid))=item.before_md5 and p.proacl::text=item.acl;
  if definition is null then raise exception using errcode='55000',message=item.label||' predecessor differs'; end if;
  if (length(definition)-length(replace(definition,item.old_fragment,'')))/length(item.old_fragment)<>1 then
   raise exception using errcode='55000',message=item.label||' anchor differs'; end if;
  execute replace(definition,item.old_fragment,item.new_fragment);
  if not exists(select 1 from pg_proc p where p.oid=item.target::regprocedure and md5(pg_get_functiondef(p.oid))=item.after_md5
    and p.proacl is not distinct from before_acl) then
   raise exception using errcode='55000',message=item.label||' successor differs'; end if;
 end loop;
end;
$patch_d150$;

-- Postflight: all four patched bodies, the new scope helper, the updated
-- constraint, and every pinned guard and disposal door as expected.
do $postflight$
begin
 if not exists(select 1 from pg_proc p where p.oid='private.guard_segmented_export_publication_v1()'::regprocedure
   and md5(pg_get_functiondef(p.oid))='a7633af4708f669d63fde910642f7062' and p.prosecdef and p.provolatile='v'
   and p.proconfig=array['search_path=pg_catalog, private']::text[] and p.proacl::text='{postgres=X/postgres}')
  or not exists(select 1 from pg_proc p where p.oid='public.purge_account_deletion_database_v1(uuid,text)'::regprocedure
   and md5(pg_get_functiondef(p.oid))='d1396fde283fc53d2d36484ca680c4f9' and p.prosecdef and p.provolatile='v'
   and p.proconfig=array['search_path=""']::text[] and p.proacl::text='{postgres=X/postgres,service_role=X/postgres}')
  or not exists(select 1 from pg_proc p where p.oid='private.account_archive_test_cleanup_due_v1()'::regprocedure
   and md5(pg_get_functiondef(p.oid))='8941e7410e93c2017439656bb483f341' and not p.prosecdef and p.provolatile='v'
   and p.proconfig=array['search_path=""','lock_timeout=250ms']::text[] and p.proacl::text='{postgres=X/postgres}')
  or not exists(select 1 from pg_proc p where p.oid='private.account_archive_test_disposal_due_v1()'::regprocedure
   and md5(pg_get_functiondef(p.oid))='6a4fa683046b753e217f1e320e93375e' and not p.prosecdef and p.provolatile='v'
   and p.proconfig=array['search_path=""','lock_timeout=250ms']::text[] and p.proacl::text='{postgres=X/postgres}')
  or not exists(select 1 from pg_proc p
   where p.oid=to_regprocedure('private.account_archive_disposal_scope_v1(private.export_archive_jobs,public.generated_exports)')
    and md5(p.prosrc)='2530e6aa0844868da94a9a478f90b17b' and p.prosecdef and p.provolatile='s'
    and p.proconfig=array['search_path=""']::text[] and p.proacl::text='{postgres=X/postgres}')
  or (select md5(pg_get_constraintdef(c.oid)) from pg_constraint c
   where c.conrelid='public.generated_exports'::regclass and c.conname='generated_exports_origin_owner_shape'
    and c.contype='c' and c.convalidated) is distinct from '6a705a5dc6f13600413ad2def434b9b7'
  or exists(select 1 from pg_attribute a
   where a.attrelid='public.generated_exports'::regclass and a.attname='requester_principal_id' and a.attnotnull)
  or not exists(select 1 from pg_proc p where p.oid='private.guard_export_archive_delete_v1()'::regprocedure
   and md5(pg_get_functiondef(p.oid))='a4ad6defaa419d2823971fd7428c65f0' and p.proacl::text='{postgres=X/postgres}')
  or not exists(select 1 from pg_proc p where p.oid='private.guard_account_archive_r2_allocation_v1()'::regprocedure
   and md5(pg_get_functiondef(p.oid))='7439e0507869cd953856de1806b70637' and p.proacl::text='{postgres=X/postgres}')
  or not exists(select 1 from pg_proc p where p.pronamespace='public'::regnamespace and p.proname='export_archive_cleanup_v1'
   and md5(pg_get_functiondef(p.oid))='25fa3ce71b73fb0c371d1bb9af836bd7'
   and p.proacl::text='{postgres=X/postgres,service_role=X/postgres}') then
  raise exception using errcode='55000',message='account deletion export retirement successor differs'; end if;
end;
$postflight$;

notify pgrst, 'reload schema';
