begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select no_plan();

-- D-150 (migration 20261209100000_account_deletion_retires_exports):
-- 1. Account deletion succeeds when an account has segmented archive exports
--    (writing, ready, already cleanup_pending, queued with no segments, both
--    account-portable and subject-raw), stopping live attempts through
--    export_archive_cleanup_v1('stop'), revoking downloads, detaching
--    account_id and requester_principal_id on retained status='purged' rows,
--    and deleting segment-less exports so Auth user deletion and finalization
--    succeed cleanly.
-- 2. Disposal and cleanup readers (account_archive_test_cleanup_due_v1 and
--    account_archive_test_disposal_due_v1) cover purged accounts as well as
--    purged or transferred subject records, and full claim -> check -> ack
--    disposal succeeds after the 30-second fence without weakening
--    guard_export_archive_delete_v1, guard_account_archive_r2_allocation_v1,
--    or live export immutability.

select set_config('inherit.synthetic_signing_ciphertext',repeat('ab',64),true);
\ir fixtures/account_archive_ordinary_scientific.inc
update storage.objects set version='77900000-0000-4000-8000-000000000021' where id='77900000-0000-4000-8000-000000000020';
update auth.users set email_confirmed_at=clock_timestamp() where id='77900000-0000-4000-8000-000000000001';
select is(public.declare_jurisdiction_v2('77900000-0000-4000-8000-000000000001','77900000-0000-4000-8000-000000000010','GB',null,
 (select version from public.consent_artifacts where artifact_key='attestation.jurisdiction' and superseded_at is null),
 (select body_sha256 from public.consent_artifacts where artifact_key='attestation.jurisdiction' and superseded_at is null),true)->>'jurisdiction','GB',
 'fixture: alpha declares jurisdiction');
update private.account_archive_r2_configuration set enabled=true,bucket='inherit-export-test',binding_sha256=repeat('2',64);

-- Untouched second account (beta) to verify cross-account isolation.
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
 ('7d150000-0000-4000-8000-000000000002','d150-beta@example.invalid',clock_timestamp(),'{}');
insert into auth.sessions(id,user_id,created_at,updated_at,aal) values
 ('7d150000-0000-4000-8000-000000000012','7d150000-0000-4000-8000-000000000002',clock_timestamp(),clock_timestamp(),'aal1');
select is(public.declare_jurisdiction_v2('7d150000-0000-4000-8000-000000000002','7d150000-0000-4000-8000-000000000012','GB',null,
 (select version from public.consent_artifacts where artifact_key='attestation.jurisdiction' and superseded_at is null),
 (select body_sha256 from public.consent_artifacts where artifact_key='attestation.jurisdiction' and superseded_at is null),true)->>'jurisdiction','GB',
 'fixture: beta declares jurisdiction');

create temporary table fx as select
 '77900000-0000-4000-8000-000000000001'::uuid alpha,
 '77900000-0000-4000-8000-000000000010'::uuid alpha_session,
 (select id from normalization_subject) alpha_subject,
 '7d150000-0000-4000-8000-000000000002'::uuid beta,
 '7d150000-0000-4000-8000-000000000012'::uuid beta_session,
 (select id from public.subjects where subject_account_id='7d150000-0000-4000-8000-000000000002' and subject_class='self') beta_subject;

create function pg_temp.h(p text) returns text language sql immutable as
 $$ select encode(extensions.digest('d150-export-purge:'||p,'sha256'),'hex') $$;

create temporary table ex(
 label text primary key, kind text, account uuid, session uuid, subject uuid,
 attempt uuid, cookie text, capture jsonb, created jsonb, frame jsonb, ready jsonb
);
insert into ex(label,kind,account,session,subject,attempt,cookie)
select label,kind,fx.alpha,fx.alpha_session,fx.alpha_subject,attempt::uuid,repeat(cookie,64) from fx,(values
 ('acct_ready','account','7d150000-0000-4000-8000-0000000000a1','1'),
 ('acct_writing','account','7d150000-0000-4000-8000-0000000000a2','2'),
 ('acct_queued','account','7d150000-0000-4000-8000-0000000000a3','3'),
 ('acct_stopped','account','7d150000-0000-4000-8000-0000000000a4','4'),
 ('subj_ready','subject','7d150000-0000-4000-8000-0000000000a5','5')
) x(label,kind,attempt,cookie)
union all
select 'beta_ready','account',beta,beta_session,beta_subject,'7d150000-0000-4000-8000-0000000000a6',repeat('6',64) from fx;

create function pg_temp.origin(p_label text) returns jsonb language sql stable as
 $$ select jsonb_build_object('kind','account','accountId',account,'sessionId',session) from ex where label=p_label $$;
create function pg_temp.export_id(p_label text) returns uuid language sql stable as
 $$ select (created->>'exportId')::uuid from ex where label=p_label $$;
create function pg_temp.envelope(p_label text,p_op text) returns jsonb language sql stable as $$
 select jsonb_build_object(
  'routeId',case when kind='account' then 'api.export' else 'api.subject-export' end,
  'origin','authenticated','principalId',capture->>'principalId',
  'targetKind',kind,'targetId',case when kind='account' then account else subject end,
  'exportContract',case when kind='account' then 'account-export-v1' else 'subject-export-v1' end,
  'originBinding',capture->>'originBinding','authorityReceipt',capture->>'authorityReceipt',
  'csrfBinding',repeat('c',64),'operation',p_op,'nonceHash',pg_temp.h(p_op||'-'||p_label),
  'issuedAt',floor(extract(epoch from statement_timestamp())*1000)::bigint,
  'expiresAt',floor(extract(epoch from statement_timestamp())*1000)::bigint+300000)
  ||case when p_op='open-ready' then jsonb_build_object('exportId',created->>'exportId','exportRevision',(created->>'exportRevision')::bigint)
   else '{}'::jsonb end from ex where label=p_label;
$$;
create function pg_temp.worker(p_label text,p_op text,p_payload jsonb default null) returns jsonb language sql volatile as
 $$ select public.export_archive_worker_v1(p_op,(created->>'exportId')::uuid,attempt,capture->>'authorityReceipt',p_payload) from ex where label=p_label $$;
create function pg_temp.segment(p_label text) returns jsonb language sql stable as
 $$ select jsonb_build_object('ordinal',0,'offset',0,'sizeBytes',3,'sha256',repeat('d',64),
  'objectKey',(capture->>'principalHash')||'/'||(created->>'exportId')||'/'||attempt::text||'-0.part') from ex where label=p_label $$;

create function pg_temp.make_export(p_label text,p_stage text) returns void language plpgsql as $$
declare x ex;
begin
 select * into x from ex where label=p_label;
 if x.kind='account' then
  update ex set capture=public.export_archive_request_v1('capture',pg_temp.origin(p_label),'account',account) where label=p_label;
  update ex set created=public.export_archive_request_v1('create',pg_temp.origin(p_label),'account',account,
   jsonb_build_object('envelope',pg_temp.envelope(p_label,'create'),'exportCookieHash',cookie),repeat('c',64)) where label=p_label;
 else
  update ex set capture=public.subject_export_request_v1('capture',pg_temp.origin(p_label),subject) where label=p_label;
  update ex set created=public.subject_export_request_v1('create',pg_temp.origin(p_label),subject,
   jsonb_build_object('envelope',pg_temp.envelope(p_label,'create'),'exportCookieHash',cookie),repeat('c',64)) where label=p_label;
 end if;
 if p_stage='queued' then return; end if;
 perform pg_temp.worker(p_label,'begin');
 perform pg_temp.worker(p_label,'reserve',pg_temp.segment(p_label));
 update ex set frame=private.reserve_account_archive_r2_write_v1(attempt,0,capture->>'authorityReceipt',repeat('1',64)) where label=p_label;
 if p_stage='reserved' then return; end if;
 select * into x from ex where label=p_label;
 perform private.complete_account_archive_r2_write_v1(x.attempt,0,x.capture->>'authorityReceipt',repeat('1',64),x.frame,'version1','etag1');
 perform pg_temp.worker(p_label,'acknowledge',pg_temp.segment(p_label)||jsonb_build_object('objectId',x.frame->>'objectId'));
 if p_stage='written' then return; end if;
 perform pg_temp.worker(p_label,'page',jsonb_build_object('page',0,'segments',
  jsonb_build_array(pg_temp.segment(p_label)||jsonb_build_object('objectId',x.frame->>'objectId'))));
 perform pg_temp.worker(p_label,'bytes-complete',jsonb_build_object('sizeBytes',3,'segmentCount',1,'pageCount',1,'sha256',repeat('d',64),
  'manifestSha256',encode(extensions.digest(convert_to(format('[0,0,3,%s,%s,%s]%s',to_json(repeat('d',64))::text,
   to_json(pg_temp.segment(p_label)->>'objectKey')::text,to_json(x.frame->>'objectId')::text,chr(10)),'UTF8'),'sha256'),'hex')));
 update ex set ready=private.complete_test_account_archive_v1(attempt,capture->>'authorityReceipt',
  jsonb_build_object('version','complete-account-zip64-producer-v1','memberCount',2,'payloadBytes',1,
   'memberSha256',repeat('e',64),'manifestMemberSha256',repeat('f',64))) where label=p_label;
end $$;

create function pg_temp.add_due_allocation(p_label text, p_key_uuid text) returns void language plpgsql as $$
declare x ex; seg_key text; prov_key text; ident jsonb;
begin
 select * into x from ex where label=p_label;
 seg_key:=(x.capture->>'principalHash')||'/'||(x.created->>'exportId')||'/'||x.attempt::text||'-1.part';
 prov_key:='export/'||p_key_uuid;
 insert into private.export_archive_segments(attempt_id,ordinal,byte_offset,byte_count,sha256,object_key)
  values(x.attempt,1,4000000,3,repeat('d',64),seg_key);
 ident:=jsonb_set(jsonb_set(jsonb_set(jsonb_set(x.frame->'writeIdentity','{ordinal}','1'),'{offset}','4000000'),
  '{logicalKey}',to_jsonb(seg_key)),'{locator,objectKey}',to_jsonb(prov_key));
 insert into private.account_archive_r2_allocations(attempt_id,ordinal,bucket,provider_key,configuration_sha256,
  allocation_sha256,write_identity,write_binding_sha256,write_claim,original_deadline)
 values(x.attempt,1,'inherit-export-test',prov_key,repeat('2',64),
  encode(extensions.digest(convert_to('inherit-export-r2-allocation-v1'||chr(10)||'inherit-export-test'||chr(10)||prov_key,'UTF8'),'sha256'),'hex'),
  ident,encode(extensions.digest(convert_to(ident::text,'UTF8'),'sha256'),'hex'),repeat('5',64),
  clock_timestamp()-interval '1 minute');
end $$;

create function pg_temp.dispose_allocation(p_attempt uuid, p_ordinal bigint, p_claim text) returns boolean language plpgsql as $$
declare d jsonb; ev jsonb;
begin
 d:=private.claim_account_archive_r2_disposal_v1(p_attempt,p_ordinal,p_claim);
 perform private.check_account_archive_r2_disposal_v1(p_attempt,p_ordinal,p_claim,d);
 ev:=jsonb_build_object('version','archive-r2-current-object-evidence-v1',
  'reservationSha256',d->>'reservationSha256','allocationSha256',d->>'allocationSha256',
  'disposition','current-payload-tombstoned','historyScope','current-object-only',
  'marker',jsonb_build_object('objectKey',d#>>'{locator,objectKey}','version','m1','etag','e1',
   'byteCount',0,'allocationSha256',d->>'allocationSha256','kind','permanent-empty-fence',
   'writeBindingSha256',null));
 return private.ack_account_archive_r2_disposal_v1(p_attempt,p_ordinal,p_claim,d,ev);
end $$;

-- Build fixtures in realistic chronological order (at most one active pending/building
-- export per target): stopped first, then ready, then writing (plus subject & beta).
select pg_temp.make_export('acct_stopped','written');
select is(public.export_archive_cleanup_v1('stop',pg_temp.export_id('acct_stopped'),
 (select attempt from ex where label='acct_stopped'),null)->>'state','cleanup-pending',
 'fixture: acct_stopped is already cleanup_pending before account deletion');

-- Separate savepoint for a segment-less queued export (since one account holds
-- at most one live/pending account export at a time).
savepoint queued_export_case;
select pg_temp.make_export('acct_queued','queued');
select throws_ok($$update public.generated_exports set status='purged',account_id=null,requester_principal_id=null,completed_at=null,expires_at=null
 where id=pg_temp.export_id('acct_queued')$$,
 '23514','export_identity_immutable','cannot detach a segment-less export instead of deleting it');
create temporary table q_req as
 select * from public.request_account_deletion_v2(
  (select alpha from fx),(select alpha_session from fx),
  pg_temp.h('q-del-nonce'),clock_timestamp()+interval '10 minutes',
  decode('0011223344556677','hex'),pg_temp.h('q-del-contact'),pg_temp.h('q-del-idem'));
with deadline as (select clock_timestamp()-interval '8 days' as requested_at)
update public.account_deletion_requests d set requested_at=deadline.requested_at,notice_ends_at=deadline.requested_at+interval '7 days'
 from deadline where d.id=(select deletion_id from q_req);
update public.retention_rows set fixed_deadline=(select notice_ends_at from public.account_deletion_requests where id=(select deletion_id from q_req))
 where target_id=(select alpha from fx) and retention_id='account-deletion.notice-7d';
update public.retention_due_phases set phase_deadline=(select notice_ends_at from public.account_deletion_requests where id=(select deletion_id from q_req))
 where target_id=(select alpha from fx) and retention_id='account-deletion.notice-7d';
select ok((select deletion_id from public.claim_due_account_deletion_v1(pg_temp.h('q-claim'),300)) is not null,'queued case: deletion claimed');
update public.account_deletion_storage_entries set status='deleted',completed_at=clock_timestamp()
 where deletion_id=(select deletion_id from q_req);
select lives_ok($$select public.complete_account_deletion_storage_v1((select deletion_id from q_req),pg_temp.h('q-claim'))$$,'queued case: storage completed');
select is(public.purge_account_deletion_database_v1((select deletion_id from q_req),pg_temp.h('q-claim')),(select alpha from fx),
 'queued case: database purge succeeds with segment-less queued export');
select is((select count(*) from public.generated_exports where id=pg_temp.export_id('acct_queued')),0::bigint,
 'segment-less queued export is deleted during account purge');
select is((select count(*) from private.export_archive_jobs where export_id=pg_temp.export_id('acct_queued')),0::bigint,
 'segment-less export job is deleted during account purge');
rollback to queued_export_case;

-- Separate savepoint for an in-flight writing export with a reserved R2 allocation.
savepoint writing_export_case;
select pg_temp.make_export('acct_writing','reserved');
select throws_ok($$update public.generated_exports set status='purged',account_id=null,requester_principal_id=null,completed_at=null,expires_at=null
 where id=pg_temp.export_id('acct_writing')$$,
 '23514','export_identity_immutable','cannot detach an export while an attempt is still writing');
create temporary table w_req as
 select * from public.request_account_deletion_v2(
  (select alpha from fx),(select alpha_session from fx),
  pg_temp.h('w-del-nonce'),clock_timestamp()+interval '10 minutes',
  decode('0011223344556677','hex'),pg_temp.h('w-del-contact'),pg_temp.h('w-del-idem'));
with deadline as (select clock_timestamp()-interval '8 days' as requested_at)
update public.account_deletion_requests d set requested_at=deadline.requested_at,notice_ends_at=deadline.requested_at+interval '7 days'
 from deadline where d.id=(select deletion_id from w_req);
update public.retention_rows set fixed_deadline=(select notice_ends_at from public.account_deletion_requests where id=(select deletion_id from w_req))
 where target_id=(select alpha from fx) and retention_id='account-deletion.notice-7d';
update public.retention_due_phases set phase_deadline=(select notice_ends_at from public.account_deletion_requests where id=(select deletion_id from w_req))
 where target_id=(select alpha from fx) and retention_id='account-deletion.notice-7d';
select ok((select deletion_id from public.claim_due_account_deletion_v1(pg_temp.h('w-claim'),300)) is not null,'writing case: deletion claimed');
update public.account_deletion_storage_entries set status='deleted',completed_at=clock_timestamp()
 where deletion_id=(select deletion_id from w_req);
select lives_ok($$select public.complete_account_deletion_storage_v1((select deletion_id from w_req),pg_temp.h('w-claim'))$$,'writing case: storage completed');
select is(public.purge_account_deletion_database_v1((select deletion_id from w_req),pg_temp.h('w-claim')),(select alpha from fx),
 'writing case: database purge stops writing attempt and retires export');
select is((select state from private.export_archive_attempts where id=(select attempt from ex where label='acct_writing')),'cleanup_pending',
 'writing case: in-flight attempt transitions to cleanup_pending');
select ok((select status='purged' and account_id is null and requester_principal_id is null from public.generated_exports where id=pg_temp.export_id('acct_writing')),
 'writing case: export retires to detached status=purged');
select lives_ok($$delete from auth.users where id=(select alpha from fx)$$,'writing case: Auth user deletes cleanly');
select pg_temp.add_due_allocation('acct_writing','7d150000-0000-4000-8000-0000000000f1');
update private.export_archive_attempts set cleanup_not_before=clock_timestamp()-interval '1 minute'
 where id=(select attempt from ex where label='acct_writing');
select ok(exists(select 1 from jsonb_array_elements(private.account_archive_test_disposal_due_v1()) v
 where (v->>'attemptId')::uuid=(select attempt from ex where label='acct_writing') and (v->>'ordinal')::bigint=1),
 'writing case: disposal_due discovers the stopped writing allocation after account deletion');
select ok(pg_temp.dispose_allocation((select attempt from ex where label='acct_writing'),1,pg_temp.h('claim-writing')),
 'writing case: R2 disposal completes after account deletion');
rollback to writing_export_case;

select pg_temp.make_export('acct_ready','ready');
select ok(public.export_archive_request_v1('open-ready',pg_temp.origin('acct_ready'),'account',(select alpha from fx),
 jsonb_build_object('exportId',pg_temp.export_id('acct_ready'),'envelope',pg_temp.envelope('acct_ready','open-ready'),
  'exportCookieHash',(select cookie from ex where label='acct_ready'),
  'downloadCookieHash',pg_temp.h('dl-acct-ready')),repeat('c',64)) is not null,
 'fixture: acct_ready opens a download session');

select pg_temp.make_export('subj_ready','ready');
select pg_temp.make_export('beta_ready','ready');

-- =========================================================================
-- Part 1: Purged and transferred subject records (account still alive)
-- =========================================================================
savepoint purged_subject_disposal;
select is(public.export_archive_cleanup_v1('stop',pg_temp.export_id('subj_ready'),
 (select attempt from ex where label='subj_ready'),null)->>'state','cleanup-pending',
 'subject export stopped before subject purge');
update public.generated_exports set status='revoked' where id=pg_temp.export_id('subj_ready');
update public.subjects set lifecycle='purged' where id=(select alpha_subject from fx);
select pg_temp.add_due_allocation('subj_ready','7d150000-0000-4000-8000-0000000000f2');
update private.export_archive_attempts set cleanup_not_before=clock_timestamp()-interval '1 minute'
 where id=(select attempt from ex where label='subj_ready');

select ok(exists(select 1 from jsonb_array_elements(private.account_archive_test_cleanup_due_v1()) v
 where (v->>'attemptId')::uuid=(select attempt from ex where label='subj_ready')),
 'cleanup_due discovers a stopped subject export whose subject record is purged');
select ok(exists(select 1 from jsonb_array_elements(private.account_archive_test_disposal_due_v1()) v
 where (v->>'attemptId')::uuid=(select attempt from ex where label='subj_ready') and (v->>'ordinal')::bigint=1),
 'disposal_due discovers an R2 allocation whose subject record is purged');
select ok(pg_temp.dispose_allocation((select attempt from ex where label='subj_ready'),1,pg_temp.h('claim-purged-subj')),
 'R2 disposal claim/check/ack completes for a purged subject record');
select ok(not exists(select 1 from jsonb_array_elements(private.account_archive_test_disposal_due_v1()) v
 where (v->>'attemptId')::uuid=(select attempt from ex where label='subj_ready')),
 'disposed purged-subject allocation leaves disposal_due');
rollback to purged_subject_disposal;

savepoint transferred_subject_disposal;
select is(public.export_archive_cleanup_v1('stop',pg_temp.export_id('subj_ready'),
 (select attempt from ex where label='subj_ready'),null)->>'state','cleanup-pending',
 'subject export stopped before subject transfer');
update public.generated_exports set status='revoked' where id=pg_temp.export_id('subj_ready');
update public.subjects set subject_class='other_adult',upload_class='adult',owner_account_id=(select beta from fx),subject_account_id=(select beta from fx),ownership_transferred_at=clock_timestamp()
 where id=(select alpha_subject from fx);
select pg_temp.add_due_allocation('subj_ready','7d150000-0000-4000-8000-0000000000f3');
update private.export_archive_attempts set cleanup_not_before=clock_timestamp()-interval '1 minute'
 where id=(select attempt from ex where label='subj_ready');

select ok(exists(select 1 from jsonb_array_elements(private.account_archive_test_disposal_due_v1()) v
 where (v->>'attemptId')::uuid=(select attempt from ex where label='subj_ready') and (v->>'ordinal')::bigint=1),
 'disposal_due discovers a stopped subject export after the subject transfers to another account');
select ok(pg_temp.dispose_allocation((select attempt from ex where label='subj_ready'),1,pg_temp.h('claim-xfer-subj')),
 'R2 disposal claim/check/ack completes for a transferred subject record');
rollback to transferred_subject_disposal;

-- =========================================================================
-- Part 2: Security & immutability negative checks before account deletion
-- =========================================================================
select throws_ok($$insert into public.generated_exports(account_id,requester_principal_id,export_kind,target_kind,target_id,purpose,
 lifecycle_revision,principal_graph_revision,principal_graph_fingerprint,export_revision,subject_partitions,archive_version,origin_kind,status)
 values(null,null,'account_portable','account','77900000-0000-4000-8000-000000000001','raw.export',
 1,1,repeat('a',64),1,'[]'::jsonb,'archive-segments-v1','account','purged')$$,
 '23514','export_identity_immutable','cannot insert an owner-null account export even as purged');

select throws_ok($$update public.generated_exports set account_id=null,requester_principal_id=null,status='revoked'
 where id=pg_temp.export_id('acct_stopped')$$,
 '23514','export_identity_immutable','cannot detach account/principal on a non-purged export');

select throws_ok($$update public.generated_exports set status='purged',account_id=null,requester_principal_id=null,completed_at=null,expires_at=null
 where id=pg_temp.export_id('acct_ready')$$,
 '23514','export_identity_immutable','cannot detach a ready export while its attempt is still bytes_complete');

-- =========================================================================
-- Part 3: Full account deletion with live, writing, stopped & subject exports
-- =========================================================================
-- Snapshot acct_stopped's stopped_at before deletion to verify it is preserved.
create temporary table before_stopped as
 select stopped_at, cleanup_not_before from private.export_archive_attempts
 where id=(select attempt from ex where label='acct_stopped');

create temporary table purge_request as
 select * from public.request_account_deletion_v2(
  (select alpha from fx),(select alpha_session from fx),
  pg_temp.h('del-nonce'),clock_timestamp()+interval '10 minutes',
  decode('0011223344556677','hex'),pg_temp.h('del-contact'),pg_temp.h('del-idem'));

with deadline as (select clock_timestamp()-interval '8 days' as requested_at)
update public.account_deletion_requests d
 set requested_at=deadline.requested_at, notice_ends_at=deadline.requested_at+interval '7 days'
 from deadline where d.id=(select deletion_id from purge_request);
update public.retention_rows
 set fixed_deadline=(select notice_ends_at from public.account_deletion_requests where id=(select deletion_id from purge_request))
 where target_id=(select alpha from fx) and retention_id='account-deletion.notice-7d';
update public.retention_due_phases
 set phase_deadline=(select notice_ends_at from public.account_deletion_requests where id=(select deletion_id from purge_request))
 where target_id=(select alpha from fx) and retention_id='account-deletion.notice-7d';

create temporary table claimed_deletion as
 select * from public.claim_due_account_deletion_v1(pg_temp.h('claim-token'),300);

-- Acknowledge all storage manifest entries (if any from the scientific fixture).
update public.account_deletion_storage_entries
 set status='deleted', completed_at=clock_timestamp()
 where deletion_id=(select deletion_id from purge_request);

select lives_ok($$select public.complete_account_deletion_storage_v1(
 (select deletion_id from purge_request),pg_temp.h('claim-token'))$$,
 'storage completion succeeds before database purge');

select is(public.purge_account_deletion_database_v1(
 (select deletion_id from purge_request),pg_temp.h('claim-token')),
 (select alpha from fx),
 'D-150: database purge completes for an account with segmented R2 exports');

-- All three exports with segments are retained at status='purged' with null account & principal FKs.
select is((select count(*) from public.generated_exports where id in (
 pg_temp.export_id('acct_ready'),
 pg_temp.export_id('acct_stopped'),pg_temp.export_id('subj_ready'))
 and status='purged' and account_id is null and requester_principal_id is null
 and completed_at is null and expires_at is null),3::bigint,
 'all three segmented exports with reserved segments retire to detached status=purged');

-- All three attempts are cleanup_pending with active_attempt=null and downloads revoked.
select is((select count(*) from private.export_archive_attempts where id in (
 select attempt from ex where label in ('acct_ready','acct_stopped','subj_ready'))
 and state='cleanup_pending' and stopped_at is not null),3::bigint,
 'every retained export attempt is stopped in cleanup_pending');
select is((select count(*) from private.export_archive_jobs where export_id in (
 pg_temp.export_id('acct_ready'),
 pg_temp.export_id('acct_stopped'),pg_temp.export_id('subj_ready'))
 and active_attempt is not null),0::bigint,
 'every retained export job has active_attempt cleared');
select is((select count(*) from private.export_archive_downloads where export_id=pg_temp.export_id('acct_ready')
 and revoked_at is null),0::bigint,
 'download session on ready export is revoked');
select is((select count(*) from private.export_archive_nonce_uses where export_id in (
 pg_temp.export_id('acct_ready'),
 pg_temp.export_id('acct_stopped'),pg_temp.export_id('subj_ready'))),0::bigint,
 'nonce uses for retained purged exports are scrubbed of principal envelopes');
select is((select stopped_at from private.export_archive_attempts where id=(select attempt from ex where label='acct_stopped')),
 (select stopped_at from before_stopped),
 'already-stopped attempt preserves its original stopped_at');

-- Account, subjects, principals, profiles are gone, and auth.users deletion + finalization succeed!
select is((select count(*) from public.profiles where id=(select alpha from fx)),0::bigint,'profile purged');
select is((select count(*) from public.subjects where owner_account_id=(select alpha from fx) or subject_account_id=(select alpha from fx)),0::bigint,'subjects purged');
select is((select count(*) from public.subject_principals where account_id=(select alpha from fx)),0::bigint,'principals purged');
select lives_ok($$delete from auth.users where id=(select alpha from fx)$$,'Auth user deletion succeeds with zero FK blockers');
select lives_ok($$select public.finalize_account_deletion_v1((select deletion_id from purge_request),pg_temp.h('claim-token'))$$,
 'account deletion finalizes to complete');
select is((select state from public.account_deletion_requests where id=(select deletion_id from purge_request)),'complete',
 'deletion request reaches terminal complete state');

-- Detached purged export cannot be mutated or deleted directly.
select throws_ok($$update public.generated_exports set status='revoked' where id=pg_temp.export_id('acct_ready')$$,
 '23514','export_identity_immutable','detached purged export cannot leave status=purged');
select throws_ok($$delete from public.generated_exports where id=pg_temp.export_id('acct_ready')$$,
 '55000','export_cleanup_incomplete','guard_export_archive_delete_v1 still blocks direct delete on purged segmented export');
select throws_ok($$delete from private.account_archive_r2_allocations where attempt_id=(select attempt from ex where label='acct_ready')$$,
 '55000','account_archive_r2_allocation_retained','guard_account_archive_r2_allocation_v1 still retains allocation rows');

-- =========================================================================
-- Part 4: Disposal discovery & full R2 disposal AFTER account deletion
-- =========================================================================
-- Before fence passes, none of the three purged attempts' allocations are due yet.
select is((select count(*) from jsonb_array_elements(private.account_archive_test_disposal_due_v1()) v
 where (v->>'attemptId')::uuid in (select attempt from ex where label in ('acct_ready','acct_stopped','subj_ready'))),0::bigint,
 'purged account allocations still obey the 30-second late-write fence');

-- Seed past-fence ordinal=1 allocations on all three purged attempts (mirroring account_archive_r2_reservations.sql).
select pg_temp.add_due_allocation('acct_ready','7d150000-0000-4000-8000-0000000000f4');
select pg_temp.add_due_allocation('acct_stopped','7d150000-0000-4000-8000-0000000000f5');
select pg_temp.add_due_allocation('subj_ready','7d150000-0000-4000-8000-0000000000f6');
update private.export_archive_attempts set cleanup_not_before=clock_timestamp()-interval '1 minute'
 where id in (select attempt from ex where label in ('acct_ready','acct_stopped','subj_ready'));

select is((select count(*) from jsonb_array_elements(private.account_archive_test_cleanup_due_v1()) v
 where (v->>'attemptId')::uuid in (select attempt from ex where label in ('acct_ready','acct_stopped','subj_ready'))),3::bigint,
 'cleanup_due discovers all three stopped exports of the deleted account');
select is((select count(*) from jsonb_array_elements(private.account_archive_test_disposal_due_v1()) v
 where (v->>'attemptId')::uuid in (select attempt from ex where label in ('acct_ready','acct_stopped','subj_ready'))
  and (v->>'ordinal')::bigint=1),3::bigint,
 'disposal_due discovers all three past-fence R2 allocations of the deleted account (account and subject)');

-- Dispose all three allocations through the real claim -> check -> ack doors.
select ok(pg_temp.dispose_allocation((select attempt from ex where label='acct_ready'),1,pg_temp.h('claim-1')),'disposed acct_ready after account deletion');
select ok(pg_temp.dispose_allocation((select attempt from ex where label='acct_stopped'),1,pg_temp.h('claim-3')),'disposed acct_stopped after account deletion');
select ok(pg_temp.dispose_allocation((select attempt from ex where label='subj_ready'),1,pg_temp.h('claim-4')),'disposed subj_ready after account deletion');

select is((select count(*) from jsonb_array_elements(private.account_archive_test_disposal_due_v1()) v
 where (v->>'attemptId')::uuid in (select attempt from ex where label in ('acct_ready','acct_stopped','subj_ready'))),0::bigint,
 'all three disposed allocations leave disposal_due');
select is((select count(*) from private.export_archive_segments where attempt_id in (
 select attempt from ex where label in ('acct_ready','acct_stopped','subj_ready'))
 and ordinal=1 and delete_acknowledged_at is not null),3::bigint,
 'all three segments record delete_acknowledged_at');
select throws_ok($$delete from public.generated_exports where id=pg_temp.export_id('acct_ready')$$,
 '55000','export_cleanup_incomplete','delete guard still holds after disposal ACK');

-- =========================================================================
-- Part 5: Cross-account isolation & independent-rights exclusion
-- =========================================================================
select is((select status from public.generated_exports where id=pg_temp.export_id('beta_ready')),'ready',
 'untouched beta account export stays ready');
select is((select state from private.export_archive_attempts where id=(select attempt from ex where label='beta_ready')),'bytes_complete',
 'untouched beta attempt stays bytes_complete');

-- Synthetic independent-rights export row is rejected by account_archive_disposal_scope_v1.
insert into public.generated_exports(id,account_id,requester_principal_id,export_kind,target_kind,target_id,purpose,lifecycle_revision,
 principal_graph_revision,principal_graph_fingerprint,export_revision,subject_partitions,archive_version,origin_kind,status)
select '7d150000-0000-4000-8000-0000000000c1',null,(select id from public.subject_principals where account_id=beta and subject_id=beta_subject limit 1),
 'subject_raw','subject',beta_subject,'raw.export',1,1,repeat('a',64),1,jsonb_build_array(beta_subject),
 'archive-segments-v1','independent-rights','queued' from fx;
insert into private.export_archive_jobs(export_id,origin,route_id,export_contract,origin_binding,authority_receipt,export_cookie_hash,
 principal_hash,created_at,deadline)
values('7d150000-0000-4000-8000-0000000000c1',jsonb_build_object('kind','independent-rights','sessionHash',repeat('e',64)),
 'api.future-person-export','approved-future-person-export-v1',repeat('a',64),repeat('b',64),pg_temp.h('ir-cookie'),repeat('d',64),
 statement_timestamp(),statement_timestamp()+interval '24 hours');
select is(private.account_archive_disposal_scope_v1(
 (select j from private.export_archive_jobs j where j.export_id='7d150000-0000-4000-8000-0000000000c1'),
 (select e from public.generated_exports e where e.id='7d150000-0000-4000-8000-0000000000c1')),false,
 'account_archive_disposal_scope_v1 excludes independent-rights claimant exports');

select * from finish();
rollback;
