-- =====================================================================
-- PRODUCTION RELEASE: GUARDED. This migration is applied to local and CI
-- databases only. It must reach a hosted database through the guarded
-- production release (preflight, postflight, receipt), never as a side
-- effect of a merge. It follows 20261119170000_embryo_uploader_consent_withdrawal
-- (Release 4) and 20261209100000_account_deletion_retires_exports (Release 5).
-- =====================================================================
--
-- D-149 (docs/protocol/defects.md): an embryo uploader's withdrawal of their
-- upload consent before finalisation reused private.queue_refused_invitation_draft_v1,
-- which stamped retention_due_phases.immutable_envelope->>'reason' as
-- 'invitation-refused' even though no invitation was refused.
--
-- This migration introduces an explicit cohort-draft cancellation reason
-- ('upload-consent-withdrawn') recognized across the draft-purge lifecycle:
--   1. Adds postgres-only helper private.queue_cancelled_draft_purge_v1(
--      p_kind, p_draft_id, p_deadline, p_revision, p_reason), accepting
--      'invitation-refused' for co_parent/adult_subject and
--      'upload-consent-withdrawn' for co_parent only.
--      private.queue_refused_invitation_draft_v1(text,uuid,timestamptz,bigint)
--      stays untouched so existing refusal callers and pins remain intact.
--   2. Patches six existing bodies in place (md5-guarded under search_path
--      pg_catalog, exact reviewed ACL preserved):
--      - private.assert_refused_draft_v1(public.retention_due_phases): accepts
--        'upload-consent-withdrawn' for embryo.cohort-draft-30d only; adult
--        drafts continue to accept 'invitation-refused' only.
--      - public.claim_refused_invitation_draft_purge_v1(text): claims both
--        'invitation-refused' and 'upload-consent-withdrawn'.
--      - public.fail_refused_invitation_draft_purge_v1(uuid,text): retries
--        both 'invitation-refused' and 'upload-consent-withdrawn'.
--      - public.run_due_embryo_retention_phases_v1(): skips both reasons so
--        the 30-day expiry sweep never races a queued withdrawal purge.
--      - private.assert_evidence_attachment_current_v1(uuid,uuid): keeps
--        evidence objects queued under either reason permanently closed.
--      - public.withdraw_embryo_uploader_consent_v1(uuid,uuid,uuid,text,
--        timestamptz): queues 'upload-consent-withdrawn' via
--        private.queue_cancelled_draft_purge_v1.
--
-- No table, column, constraint, trigger, grant on an existing object, route
-- or wording changes. None of the six patched bodies is among the eight
-- comment-stripped production bodies in drift.sh.

-- 1. Predecessor pin ---------------------------------------------------------
do $predecessor$
declare
 item record;
 prev_path text := current_setting('search_path');
begin
 perform pg_catalog.set_config('search_path','pg_catalog',true);
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where n.nspname='private' and p.proname='queue_cancelled_draft_purge_v1') then
  raise exception using errcode='55000',message='d149 helper already exists';
 end if;
 if not exists(select 1 from pg_proc p
   where p.pronamespace='private'::regnamespace
    and p.proname='queue_refused_invitation_draft_v1'
    and pg_get_function_identity_arguments(p.oid)='p_kind text, p_draft_id uuid, p_deadline timestamp with time zone, p_revision bigint'
    and md5(pg_get_functiondef(p.oid))='54ab785feca9114bb097e5fbe1484dd9'
    and p.proacl::text='{postgres=X/postgres}') then
  raise exception using errcode='55000',message='d149 predecessor differs: queue_refused_invitation_draft_v1';
 end if;
 for item in select * from (values
  ('private.assert_refused_draft_v1(public.retention_due_phases)','2a3140aa5a06b81b18712022e19d77e9','{postgres=X/postgres}'),
  ('public.claim_refused_invitation_draft_purge_v1(text)','3df31cdead4a6cb6e16c1ec0f639597e','{postgres=X/postgres,service_role=X/postgres}'),
  ('public.fail_refused_invitation_draft_purge_v1(uuid,text)','b3653630e73ec5302acdb2d26ef96dc2','{postgres=X/postgres,service_role=X/postgres}'),
  ('public.run_due_embryo_retention_phases_v1()','adb3bb0b95abfe8b56d3c78d156c4956','{postgres=X/postgres,service_role=X/postgres}'),
  ('private.assert_evidence_attachment_current_v1(uuid,uuid)','66a206a61033d6b8dab7efd327334292','{postgres=X/postgres,service_role=X/postgres}'),
  ('public.withdraw_embryo_uploader_consent_v1(uuid,uuid,uuid,text,timestamptz)','ce28faa22cc26e27f397ae509e588964','{postgres=X/postgres,service_role=X/postgres}')
 ) as x(sig,body_md5,acl) loop
  if not exists(select 1 from pg_proc p
    where p.oid=to_regprocedure(item.sig)
     and md5(pg_get_functiondef(p.oid))=item.body_md5
     and p.proacl::text=item.acl) then
   raise exception using errcode='55000',message='d149 predecessor differs: '||item.sig;
  end if;
 end loop;
 perform pg_catalog.set_config('search_path',prev_path,true);
end;
$predecessor$;

-- 2. Reason-aware draft purge helper (postgres-only) -------------------------
create function private.queue_cancelled_draft_purge_v1(
 p_kind text, p_draft_id uuid, p_deadline timestamptz, p_revision bigint, p_reason text
) returns void language plpgsql set search_path = '' as $fn$
declare
 v_retention text; v_phase text; v_target text; v_class text;
 v_authority_kind text; v_fingerprint_prefix text;
 v_row uuid; v_manifest uuid; v_now timestamptz:=clock_timestamp();
begin
 if p_kind='co_parent' then
  if p_reason is null or p_reason not in('invitation-refused','upload-consent-withdrawn') then
   raise exception using errcode='22023',message='invalid draft purge reason';
  end if;
  v_retention:='embryo.cohort-draft-30d'; v_phase:='embryo-cohort-draft-expiry';
  v_target:='cohort'; v_class:='cohort-draft-complete';
 elsif p_kind='adult_subject' then
  if p_reason is distinct from 'invitation-refused' then
   raise exception using errcode='22023',message='invalid draft purge reason';
  end if;
  v_retention:='adult.subject-draft-30d'; v_phase:='adult-subject-draft-expiry';
  v_target:='subject'; v_class:='adult-draft-complete';
 else
  raise exception using errcode='22023',message='invalid draft purge kind';
 end if;
 if p_reason='upload-consent-withdrawn' then
  v_authority_kind:='upload-consent-withdrawn';
  v_fingerprint_prefix:='upload-consent-withdrawn-v1';
 else
  v_authority_kind:='invitation-terminal';
  v_fingerprint_prefix:='invitation-refusal-v1';
 end if;
 select id into v_row from public.retention_rows
 where retention_id=v_retention and target_kind=v_target and target_id=p_draft_id
   and state in ('scheduled','active')
 order by retention_revision desc limit 1 for update;
 if v_row is null then
  insert into public.retention_rows(
   retention_id,target_kind,target_id,retention_revision,target_lifecycle_revision,
   disposition_revision,fixed_deadline,state)
  values(v_retention,v_target,p_draft_id,p_revision,p_revision,1,least(p_deadline,v_now),'active')
  returning id into v_row;
  insert into public.retention_due_phases(
   retention_row_id,retention_id,phase_id,phase_kind,phase_revision,phase_deadline,
   target_kind,target_id,target_lifecycle_revision,disposition_revision,
   recipient_authority_kind,recipient_authority_revision,immutable_envelope)
  values(v_row,v_retention,v_phase,'compound-atomic',1,least(p_deadline,v_now),
   v_target,p_draft_id,p_revision,1,v_authority_kind,p_revision,
   jsonb_build_object('draftId',p_draft_id,'reason',p_reason));
 else
  update public.retention_due_phases set
   phase_deadline=least(phase_deadline,v_now),
   recipient_authority_kind=v_authority_kind,
   immutable_envelope=jsonb_build_object('draftId',p_draft_id,'reason',p_reason)
  where retention_row_id=v_row and phase_id=v_phase and status='pending';
 end if;
 select id into v_manifest from public.purge_manifests
 where retention_row_id=v_row and phase_id=v_phase and state='frozen'
 order by manifest_revision desc limit 1 for update;
 if v_manifest is null then
  insert into public.purge_manifests(
   retention_row_id,phase_id,phase_revision,manifest_class,manifest_revision,
   source_binding_fingerprint,state)
  values(v_row,v_phase,1,v_class,1,encode(extensions.digest(convert_to(
   concat_ws(':',v_fingerprint_prefix,p_kind,p_draft_id::text,p_revision::text),'UTF8'),
   'sha256'),'hex'),'frozen') returning id into v_manifest;
 end if;
 -- A manifest entry targets only legal evidence bound to this exact draft.
 insert into public.purge_manifest_entries(
  manifest_id,target_id,store_name,object_id,entry_revision,status)
 select v_manifest,'storage-objects','storage.objects',o.object_id,
  row_number() over(order by o.object_id),'pending'
 from (
  select f.object_id from public.legal_evidence_fragments f
  join public.legal_evidence_ingest_sessions s on s.id=f.session_id
  where s.target_id=p_draft_id and s.target_kind=case when p_kind='co_parent' then 'cohort_draft' else 'adult_draft' end
  union
  select d.object_id from public.legal_evidence_documents d
  join public.legal_evidence_ingest_sessions s on s.id=d.session_id
  where s.target_id=p_draft_id and s.target_kind=case when p_kind='co_parent' then 'cohort_draft' else 'adult_draft' end
  union
  select c.object_id from public.legal_evidence_review_copies c
  join public.legal_evidence_documents d on d.id=c.document_id
  join public.legal_evidence_ingest_sessions s on s.id=d.session_id
  where s.target_id=p_draft_id and s.target_kind=case when p_kind='co_parent' then 'cohort_draft' else 'adult_draft' end
 ) o
 on conflict do nothing;
 update public.legal_evidence_ingest_sessions set state='cancelled'
 where target_id=p_draft_id and target_kind=case when p_kind='co_parent' then 'cohort_draft' else 'adult_draft' end
   and state in ('open','finalized');
end;
$fn$;
revoke all on function private.queue_cancelled_draft_purge_v1(text,uuid,timestamptz,bigint,text)
 from public, anon, authenticated, inherit_upload_only, service_role;

-- 3. Guarded in-place patches ------------------------------------------------
do $patch_d149$
declare
 item record;
 definition text;
 before_acl aclitem[];
 prev_path text := current_setting('search_path');
begin
 perform pg_catalog.set_config('search_path','pg_catalog',true);
 for item in select * from (values
  (1,'private.assert_refused_draft_v1(public.retention_due_phases)',
   '2a3140aa5a06b81b18712022e19d77e9','bc562c2fe8c78ee180d5810f6ccae75e','{postgres=X/postgres}',
   $old$ if p.immutable_envelope->>'reason' is distinct from 'invitation-refused'
  or p.immutable_envelope->>'draftId' is distinct from p.target_id::text then
  raise exception using errcode='55000',message='refusal_purge_binding_invalid';
 end if;
 if p.retention_id='embryo.cohort-draft-30d' and p.phase_id='embryo-cohort-draft-expiry'
  and p.target_kind='cohort' then$old$,
   $new$ if p.immutable_envelope->>'draftId' is distinct from p.target_id::text then
  raise exception using errcode='55000',message='refusal_purge_binding_invalid';
 end if;
 if p.retention_id='embryo.cohort-draft-30d' and p.phase_id='embryo-cohort-draft-expiry'
  and p.target_kind='cohort'
  and p.immutable_envelope->>'reason' in('invitation-refused','upload-consent-withdrawn') then$new$,
   'assert_refused_draft_v1 cohort branch'),
  (2,'private.assert_refused_draft_v1(public.retention_due_phases)',
   'bc562c2fe8c78ee180d5810f6ccae75e','1eb859bebd83cead71baff62e0fff2c4','{postgres=X/postgres}',
   $old$ elsif p.retention_id='adult.subject-draft-30d' and p.phase_id='adult-subject-draft-expiry'
  and p.target_kind='subject' then$old$,
   $new$ elsif p.retention_id='adult.subject-draft-30d' and p.phase_id='adult-subject-draft-expiry'
  and p.target_kind='subject'
  and p.immutable_envelope->>'reason'='invitation-refused' then$new$,
   'assert_refused_draft_v1 adult branch'),
  (3,'public.claim_refused_invitation_draft_purge_v1(text)',
   '3df31cdead4a6cb6e16c1ec0f639597e','726cdf9c199833a7db68c8d9771d8fe0','{postgres=X/postgres,service_role=X/postgres}',
   $old$ where r.immutable_envelope->>'reason'='invitation-refused'$old$,
   $new$ where r.immutable_envelope->>'reason' in('invitation-refused','upload-consent-withdrawn')$new$,
   'claim_refused_invitation_draft_purge_v1'),
  (4,'public.fail_refused_invitation_draft_purge_v1(uuid,text)',
   'b3653630e73ec5302acdb2d26ef96dc2','fc4686dfddd5d371e77afefa909efc3f','{postgres=X/postgres,service_role=X/postgres}',
   $old$ where m.id=p_manifest_id and r.immutable_envelope->>'reason'='invitation-refused' for update of r;$old$,
   $new$ where m.id=p_manifest_id and r.immutable_envelope->>'reason' in('invitation-refused','upload-consent-withdrawn') for update of r;$new$,
   'fail_refused_invitation_draft_purge_v1'),
  (5,'public.run_due_embryo_retention_phases_v1()',
   'adb3bb0b95abfe8b56d3c78d156c4956','b27f1d5d0c7fddc2d2a47e567cea5ac3','{postgres=X/postgres,service_role=X/postgres}',
   $old$      and p.immutable_envelope->>'reason' is distinct from 'invitation-refused'$old$,
   $new$      and coalesce(p.immutable_envelope->>'reason','') not in('invitation-refused','upload-consent-withdrawn')$new$,
   'run_due_embryo_retention_phases_v1'),
  (6,'private.assert_evidence_attachment_current_v1(uuid,uuid)',
   '66a206a61033d6b8dab7efd327334292','ebd390d18f5d85f3472426235f982602','{postgres=X/postgres,service_role=X/postgres}',
   $old$  where p.immutable_envelope->>'reason'='invitation-refused'$old$,
   $new$  where p.immutable_envelope->>'reason' in('invitation-refused','upload-consent-withdrawn')$new$,
   'assert_evidence_attachment_current_v1'),
  (7,'public.withdraw_embryo_uploader_consent_v1(uuid,uuid,uuid,text,timestamptz)',
   'ce28faa22cc26e27f397ae509e588964','8e4b3ccd8c16526a0f292dab7b4dfd38','{postgres=X/postgres,service_role=X/postgres}',
   $old$ perform private.queue_refused_invitation_draft_v1('co_parent',d.id,d.fixed_expires_at,d.participant_set_revision);$old$,
   $new$ perform private.queue_cancelled_draft_purge_v1('co_parent',d.id,d.fixed_expires_at,d.participant_set_revision,'upload-consent-withdrawn');$new$,
   'withdraw_embryo_uploader_consent_v1')
 ) as patch(ordinal,target,before_md5,after_md5,acl,old_fragment,new_fragment,label) order by ordinal loop
  select pg_get_functiondef(p.oid),p.proacl into definition,before_acl
   from pg_proc p
   where p.oid=to_regprocedure(item.target)
    and md5(pg_get_functiondef(p.oid))=item.before_md5
    and p.proacl::text=item.acl;
  if definition is null then
   raise exception using errcode='55000',message=item.label||' predecessor differs';
  end if;
  if (length(definition)-length(replace(definition,item.old_fragment,'')))/length(item.old_fragment)<>1 then
   raise exception using errcode='55000',message=item.label||' anchor differs';
  end if;
  execute replace(definition,item.old_fragment,item.new_fragment);
  if not exists(select 1 from pg_proc p
    where p.oid=to_regprocedure(item.target)
     and md5(pg_get_functiondef(p.oid))=item.after_md5
     and p.proacl is not distinct from before_acl) then
   raise exception using errcode='55000',message=item.label||' successor differs';
  end if;
 end loop;
 perform pg_catalog.set_config('search_path',prev_path,true);
end;
$patch_d149$;

-- 4. Postflight --------------------------------------------------------------
do $postflight$
declare
 item record;
 prev_path text := current_setting('search_path');
begin
 perform pg_catalog.set_config('search_path','pg_catalog',true);
 if not exists(select 1 from pg_proc p
   where p.pronamespace='private'::regnamespace
    and p.proname='queue_refused_invitation_draft_v1'
    and pg_get_function_identity_arguments(p.oid)='p_kind text, p_draft_id uuid, p_deadline timestamp with time zone, p_revision bigint'
    and md5(pg_get_functiondef(p.oid))='54ab785feca9114bb097e5fbe1484dd9'
    and p.proacl::text='{postgres=X/postgres}') then
  raise exception using errcode='55000',message='d149 postflight differs: queue_refused_invitation_draft_v1';
 end if;
 for item in select * from (values
  ('private.queue_cancelled_draft_purge_v1(text,uuid,timestamptz,bigint,text)','f68b920c5957af208f87454092321d6e','{postgres=X/postgres}'),
  ('private.assert_refused_draft_v1(public.retention_due_phases)','1eb859bebd83cead71baff62e0fff2c4','{postgres=X/postgres}'),
  ('public.claim_refused_invitation_draft_purge_v1(text)','726cdf9c199833a7db68c8d9771d8fe0','{postgres=X/postgres,service_role=X/postgres}'),
  ('public.fail_refused_invitation_draft_purge_v1(uuid,text)','fc4686dfddd5d371e77afefa909efc3f','{postgres=X/postgres,service_role=X/postgres}'),
  ('public.run_due_embryo_retention_phases_v1()','b27f1d5d0c7fddc2d2a47e567cea5ac3','{postgres=X/postgres,service_role=X/postgres}'),
  ('private.assert_evidence_attachment_current_v1(uuid,uuid)','ebd390d18f5d85f3472426235f982602','{postgres=X/postgres,service_role=X/postgres}'),
  ('public.withdraw_embryo_uploader_consent_v1(uuid,uuid,uuid,text,timestamptz)','8e4b3ccd8c16526a0f292dab7b4dfd38','{postgres=X/postgres,service_role=X/postgres}')
 ) as x(sig,body_md5,acl) loop
  if not exists(select 1 from pg_proc p
    where p.oid=to_regprocedure(item.sig)
     and md5(pg_get_functiondef(p.oid))=item.body_md5
     and p.proacl::text=item.acl) then
   raise exception using errcode='55000',message='d149 postflight differs: '||item.sig;
  end if;
 end loop;
 perform pg_catalog.set_config('search_path',prev_path,true);
end;
$postflight$;
