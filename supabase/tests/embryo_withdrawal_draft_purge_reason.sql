-- D-149 (20261209110000_embryo_withdrawal_draft_purge_reason.sql):
-- An embryo uploader's withdrawal before finalisation queues the draft purge
-- under the explicit reason 'upload-consent-withdrawn' rather than mislabeling
-- it 'invitation-refused'. The 30-day expiry sweep skips it, evidence objects
-- queued under it stay closed to re-attachment, the purge worker claims,
-- retries on failure and finishes it, adult drafts still accept only
-- 'invitation-refused', and refused invitations keep their unchanged helper
-- and reason. Synthetic accounts and rows only; everything rolls back.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select no_plan();
\ir fixtures/invitation_quota_keys.inc
update public.mail_outbox set state='invalidated' where state in ('queued','claimed');

-- Synthetic uploader U and outsider O.
insert into auth.users(id,email,raw_user_meta_data) values
 ('7d490000-0000-4000-8000-000000000001','d149-uploader@example.invalid','{}'),
 ('7d490000-0000-4000-8000-000000000002','d149-other@example.invalid','{}');
insert into auth.sessions(id,user_id,created_at,updated_at,aal)
 select ('7d490000-0000-4000-8000-00000000001'||n)::uuid,('7d490000-0000-4000-8000-00000000000'||n)::uuid,now(),now(),'aal1'
 from unnest(array['1','2']) n;
create function pg_temp.a(p text) returns uuid language sql immutable as $$ select ('7d490000-0000-4000-8000-00000000000'||p)::uuid $$;
create function pg_temp.s(p text) returns uuid language sql immutable as $$ select ('7d490000-0000-4000-8000-00000000001'||p)::uuid $$;
select public.declare_jurisdiction_v1(pg_temp.a(n),pg_temp.s(n),'GB',
 (select version from public.consent_artifacts where artifact_key='attestation.jurisdiction' and superseded_at is null),
 (select body_sha256 from public.consent_artifacts where artifact_key='attestation.jurisdiction' and superseded_at is null),false)
from unnest(array['1','2']) n;
create function pg_temp.h(p text) returns text language sql immutable as
 $$ select encode(extensions.digest('d149-test:'||p,'sha256'),'hex') $$;
create function pg_temp.draft(p_nonce text) returns uuid language sql volatile as
 $$ select draft_id from public.create_embryo_cohort_draft_v1(pg_temp.a('1'),pg_temp.s('1'),
   'with_genetic_parents_permission','true_two_parent',2,decode('00112233445566778899aabbccddeeff','hex'),repeat('c',64),
   array['ffeeddccbbaa99887766554433221100','00ff00ff00ff00ff00ff00ff00ff00ff'],array[repeat('d',64),repeat('e',64)],p_nonce,true) $$;
create function pg_temp.sign(p_draft uuid,p_nonce text) returns uuid language sql volatile as
 $$ select public.sign_embryo_artifact_v1(pg_temp.a('1'),pg_temp.s('1'),'cohort_draft',p_draft,'consent.upload-embryo',1,
   private.embryo_statement_keys_v1('consent.upload-embryo','uploader'),decode('deadbeef','hex'),'GB',p_nonce) $$;

-- 1. Privileges and exact function pins --------------------------------------
select is((select proacl::text from pg_proc where oid='private.queue_cancelled_draft_purge_v1(text,uuid,timestamptz,bigint,text)'::regprocedure),
 '{postgres=X/postgres}','queue_cancelled_draft_purge_v1 is postgres-only');
select ok(not has_function_privilege(r,'private.queue_cancelled_draft_purge_v1(text,uuid,timestamptz,bigint,text)','execute'),
 r||' cannot call queue_cancelled_draft_purge_v1')
 from unnest(array['anon','authenticated','inherit_upload_only','service_role']) r;
select is((select md5(pg_get_functiondef(oid)) from pg_proc where oid='private.queue_refused_invitation_draft_v1(text,uuid,timestamptz,bigint)'::regprocedure),
 '54ab785feca9114bb097e5fbe1484dd9','private.queue_refused_invitation_draft_v1 stays unchanged');

do $pin_check$
declare
 item record;
 prev_path text := current_setting('search_path');
begin
 perform pg_catalog.set_config('search_path','pg_catalog',true);
 for item in select * from (values
  ('private.queue_cancelled_draft_purge_v1(text,uuid,timestamptz,bigint,text)','f68b920c5957af208f87454092321d6e'),
  ('private.assert_refused_draft_v1(public.retention_due_phases)','1eb859bebd83cead71baff62e0fff2c4'),
  ('public.claim_refused_invitation_draft_purge_v1(text)','726cdf9c199833a7db68c8d9771d8fe0'),
  ('public.fail_refused_invitation_draft_purge_v1(uuid,text)','fc4686dfddd5d371e77afefa909efc3f'),
  ('public.run_due_embryo_retention_phases_v1()','b27f1d5d0c7fddc2d2a47e567cea5ac3'),
  ('private.assert_evidence_attachment_current_v1(uuid,uuid)','ebd390d18f5d85f3472426235f982602'),
  ('public.withdraw_embryo_uploader_consent_v1(uuid,uuid,uuid,text,timestamptz)','8e4b3ccd8c16526a0f292dab7b4dfd38')
 ) as x(sig,expected) loop
  if (select md5(pg_get_functiondef(to_regprocedure(item.sig)))) is distinct from item.expected then
   raise exception 'pin mismatch on %', item.sig;
  end if;
 end loop;
 perform pg_catalog.set_config('search_path',prev_path,true);
end;
$pin_check$;
select ok(true,'all seven D-149 function definitions match their reviewed pg_catalog md5s');

-- 2. Domain guards on queue_cancelled_draft_purge_v1 -------------------------
select throws_ok($$select private.queue_cancelled_draft_purge_v1('adult_subject',gen_random_uuid(),now(),1,'upload-consent-withdrawn')$$,
 '22023','invalid draft purge reason','adult_subject drafts refuse upload-consent-withdrawn');
select throws_ok($$select private.queue_cancelled_draft_purge_v1('co_parent',gen_random_uuid(),now(),1,'made-up-reason')$$,
 '22023','invalid draft purge reason','co_parent drafts refuse an unknown purge reason');
select throws_ok($$select private.queue_cancelled_draft_purge_v1('co_parent',gen_random_uuid(),now(),1,null)$$,
 '22023','invalid draft purge reason','co_parent drafts refuse a null purge reason');
select throws_ok($$select private.queue_cancelled_draft_purge_v1('unknown_kind',gen_random_uuid(),now(),1,'invitation-refused')$$,
 '22023','invalid draft purge kind','unknown draft kind is refused');

-- 3. End-to-end uploader draft withdrawal with legal evidence attachment -----
create temporary table fx(name text primary key, id uuid);
grant select on fx to service_role;
insert into fx values('draft',pg_temp.draft('nonce-d149-draft-0001-aaaaaaa'));
insert into fx values('sig',pg_temp.sign((select id from fx where name='draft'),'nonce-d149-sign-0001-aaaaaaaa'));
insert into fx select 'inv',invitation_id from public.create_embryo_draft_invitation_v1(pg_temp.a('1'),pg_temp.s('1'),
 (select id from fx where name='draft'),repeat('d',64),repeat('1',64),'nonce-d149-inv-0001-aaaaaaaaa',true,
 p_quota_keys=>pg_temp.invitation_quota_keys());
create function pg_temp.fx(p text) returns uuid language sql stable as $$ select id from fx where name=p $$;

-- Attach a synthetic legal-evidence fragment row bound to this cohort draft so
-- we also prove assert_evidence_attachment_current_v1 stays closed under
-- 'upload-consent-withdrawn'.
insert into fx values('evidence_obj','7d490000-0000-4000-8000-0000000000e1');
insert into storage.objects(id,bucket_id,name) values
 (pg_temp.fx('evidence_obj'),'legal-evidence','d149-test/evidence-1.bin');
insert into public.legal_evidence_ingest_sessions(id,principal_id,target_kind,target_id,evidence_kind,
 session_revision,state,expires_at)
 values('7d490000-0000-4000-8000-0000000000e2',
  (select sp.id from public.subject_principals sp join public.subjects s on s.id=sp.subject_id
   where s.subject_class='self' and s.subject_account_id=pg_temp.a('1') and sp.account_id=pg_temp.a('1')
    and sp.principal_kind='account_subject' and sp.status='active'),
  'cohort_draft',pg_temp.fx('draft'),'signed_parent_permission',1,'open',clock_timestamp()+interval '1 hour');
insert into public.legal_evidence_fragments(session_id,fragment_ordinal,object_id,sha256,byte_count)
 values('7d490000-0000-4000-8000-0000000000e2',0,pg_temp.fx('evidence_obj'),repeat('f',64),64);

set local role service_role;
select is(public.withdraw_embryo_uploader_consent_v1(pg_temp.a('1'),pg_temp.s('1'),pg_temp.fx('sig'),
 pg_temp.h('wd-1'),clock_timestamp()+interval '5 minutes'),'{"case":"draft"}'::jsonb,
 'uploader withdrawal before finalisation returns draft case');
reset role;

-- Check the queued retention phase records the truthful reason.
select is((select immutable_envelope->>'reason' from public.retention_due_phases
  where retention_id='embryo.cohort-draft-30d' and target_id=pg_temp.fx('draft') and phase_id='embryo-cohort-draft-expiry'),
 'upload-consent-withdrawn','retention phase records reason=upload-consent-withdrawn (not invitation-refused)');
select is((select recipient_authority_kind from public.retention_due_phases
  where retention_id='embryo.cohort-draft-30d' and target_id=pg_temp.fx('draft') and phase_id='embryo-cohort-draft-expiry'),
 'upload-consent-withdrawn','retention phase records recipient_authority_kind=upload-consent-withdrawn');
select is((select status from public.retention_due_phases
  where retention_id='embryo.cohort-draft-30d' and target_id=pg_temp.fx('draft') and phase_id='embryo-cohort-draft-expiry'),
 'pending','retention phase is pending and due immediately');
select is((select count(*) from public.purge_manifest_entries e join public.purge_manifests m on m.id=e.manifest_id
  join public.retention_due_phases p on p.retention_row_id=m.retention_row_id
  where p.target_id=pg_temp.fx('draft') and e.object_id=pg_temp.fx('evidence_obj')),1::bigint,
 'draft legal-evidence object is frozen onto the purge manifest');

-- Evidence re-attachment guard must refuse the object queued under upload-consent-withdrawn.
select throws_ok($$select private.assert_evidence_attachment_current_v1(pg_temp.fx('evidence_obj'),null)$$,
 '55000','evidence_attachment_closed','evidence object queued under upload-consent-withdrawn stays closed to attachment');

-- 30-day expiry sweep MUST skip the withdrawn draft even with phase_deadline <= now().
set local role service_role;
select is((select count(*) from public.run_due_embryo_retention_phases_v1() where draft_id=pg_temp.fx('draft')),0::bigint,
 '30-day expiry sweep skips a draft queued with upload-consent-withdrawn');
reset role;
select is((select status from public.retention_due_phases
  where retention_id='embryo.cohort-draft-30d' and target_id=pg_temp.fx('draft') and phase_id='embryo-cohort-draft-expiry'),
 'pending','expiry sweep left the withdrawn draft phase pending for the storage-aware worker');

-- Storage-aware purge worker claims it, fails it back to retry, re-claims it, removes storage, and finishes it.
set local role service_role;
create temporary table claim1 as select * from public.claim_refused_invitation_draft_purge_v1(repeat('a',64));
reset role;
select is((select count(*) from claim1),1::bigint,'claim_refused_invitation_draft_purge_v1 claims upload-consent-withdrawn draft');
select is((select jsonb_array_length(storage_objects) from claim1),1,'claim returns the bound legal-evidence storage object');

set local role service_role;
select lives_ok($$select public.fail_refused_invitation_draft_purge_v1((select manifest_id from claim1),repeat('a',64))$$,
 'fail_refused_invitation_draft_purge_v1 succeeds on upload-consent-withdrawn draft');
reset role;
select is((select status from public.retention_due_phases
  where retention_id='embryo.cohort-draft-30d' and target_id=pg_temp.fx('draft') and phase_id='embryo-cohort-draft-expiry'),
 'retry','failing the claim transitions upload-consent-withdrawn phase to retry');

set local role service_role;
create temporary table claim2 as select * from public.claim_refused_invitation_draft_purge_v1(repeat('b',64));
select lives_ok($$select public.authorize_refused_invitation_storage_v1((select manifest_id from claim2),repeat('b',64),array[1::bigint])$$,
 'storage deletion authorizes on re-claimed upload-consent-withdrawn draft');
reset role;
set local storage.allow_delete_query='true';
delete from storage.objects where id=pg_temp.fx('evidence_obj');
set local storage.allow_delete_query='false';
set local role service_role;
select lives_ok($$select public.complete_refused_invitation_storage_v1((select manifest_id from claim2),repeat('b',64),array[1::bigint])$$,
 'storage deletion completes on upload-consent-withdrawn draft');
select lives_ok($$select public.finish_refused_invitation_draft_purge_v1((select manifest_id from claim2),repeat('b',64))$$,
 'finish_refused_invitation_draft_purge_v1 finishes upload-consent-withdrawn draft');
reset role;
select ok(not exists(select 1 from public.embryo_cohort_drafts where id=pg_temp.fx('draft'))
 and not exists(select 1 from public.consent_signatures where target_kind='cohort_draft' and target_id=pg_temp.fx('draft'))
 and not exists(select 1 from public.subject_invitations where id=pg_temp.fx('inv')),
 'withdrawn draft, signatures and invitation are completely purged');
select is((select status from public.retention_due_phases
  where retention_id='embryo.cohort-draft-30d' and target_id=pg_temp.fx('draft') and phase_id='embryo-cohort-draft-expiry'),
 'succeeded','withdrawn draft retention phase reaches succeeded');

-- Even after relational purge, the frozen manifest entry keeps the old object ID closed.
select throws_ok($$select private.assert_evidence_attachment_current_v1(pg_temp.fx('evidence_obj'),null)$$,
 '55000','evidence_attachment_closed','frozen manifest entry keeps purged upload-consent-withdrawn object closed');

-- 4. assert_refused_draft_v1 negative checks ---------------------------------
savepoint bad_reasons;
select throws_ok($$
 select private.assert_refused_draft_v1(jsonb_populate_record(null::public.retention_due_phases,jsonb_build_object(
  'retention_id','adult.subject-draft-30d','phase_id','adult-subject-draft-expiry',
  'target_kind','subject','target_id','7d490000-0000-4000-8000-0000000000f1',
  'immutable_envelope',jsonb_build_object('draftId','7d490000-0000-4000-8000-0000000000f1','reason','upload-consent-withdrawn'))))
$$,'55000','refusal_purge_binding_invalid','assert_refused_draft_v1 refuses upload-consent-withdrawn on adult.subject-draft-30d');
select throws_ok($$
 select private.assert_refused_draft_v1(jsonb_populate_record(null::public.retention_due_phases,jsonb_build_object(
  'retention_id','embryo.cohort-draft-30d','phase_id','embryo-cohort-draft-expiry',
  'target_kind','cohort','target_id','7d490000-0000-4000-8000-0000000000f2',
  'immutable_envelope',jsonb_build_object('draftId','7d490000-0000-4000-8000-0000000000f2','reason','other-reason'))))
$$,'55000','refusal_purge_binding_invalid','assert_refused_draft_v1 refuses an unknown reason on embryo.cohort-draft-30d');
rollback to bad_reasons;

-- 5. Refused-invitation path still records 'invitation-refused' --------------
insert into fx values('draft2',pg_temp.draft('nonce-d149-draft-0002-aaaaaaa'));
update public.embryo_cohort_drafts set state='cancelled' where id=pg_temp.fx('draft2');
select lives_ok($$select private.queue_refused_invitation_draft_v1('co_parent',pg_temp.fx('draft2'),clock_timestamp()+interval '30 days',1)$$,
 'existing queue_refused_invitation_draft_v1 still works unchanged');
select is((select immutable_envelope->>'reason' from public.retention_due_phases
  where retention_id='embryo.cohort-draft-30d' and target_id=pg_temp.fx('draft2') and phase_id='embryo-cohort-draft-expiry'),
 'invitation-refused','refused invitation path still stamps invitation-refused');
set local role service_role;
create temporary table claim3 as select * from public.claim_refused_invitation_draft_purge_v1(repeat('c',64));
select lives_ok($$select public.finish_refused_invitation_draft_purge_v1((select manifest_id from claim3),repeat('c',64))$$,
 'refused invitation draft still claims and finishes cleanly');
reset role;

select * from finish();
rollback;
