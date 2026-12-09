import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * 20261209100000_account_deletion_retires_exports.sql (D-150): account deletion
 * retires segmented archive exports through export_archive_cleanup_v1('stop'),
 * detaches account_id and requester_principal_id on terminal status='purged'
 * rows that hold reserved segments, deletes only legacy or segment-less
 * exports, and widens TEST cleanup/disposal discovery through
 * private.account_archive_disposal_scope_v1 so purged accounts and purged or
 * transferred subject records remain discoverable for physical R2 disposal.
 */

const root = path.resolve(__dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const md5 = (text: string) => createHash("md5").update(text, "utf8").digest("hex");
const count = (text: string, fragment: string) => text.split(fragment).length - 1;

const NAME = "20261209100000_account_deletion_retires_exports.sql";
const migration = read(`supabase/migrations/${NAME}`);
const pgtap = read("supabase/tests/account_deletion_retires_exports.sql");
const files = readdirSync(path.join(root, "supabase/migrations")).filter(file => file.endsWith(".sql")).sort();

function between(text: string, start: string, end: string): string {
  const from = text.indexOf(start);
  expect(from, start).toBeGreaterThanOrEqual(0);
  const to = text.indexOf(end, from + start.length);
  expect(to, end).toBeGreaterThan(from);
  return text.slice(from + start.length, to);
}

function definition(source: string, marker: string, header: string): string {
  const start = source.lastIndexOf(marker);
  expect(start, marker).toBeGreaterThanOrEqual(0);
  const open = /\bas\s+(\$[a-z_]*\$)/iu.exec(source.slice(start))!;
  const bodyStart = start + open.index + open[0].length;
  const close = source.indexOf(open[1]!, bodyStart);
  return `${header}AS $function$${source.slice(bodyStart, close)}$function$\n`;
}

interface Patch {
  ordinal: number;
  target: string;
  before: string;
  after: string;
  acl: string;
  old: string;
  next: string;
  label: string;
}

const PATCH = /\((\d+),'([^']+)','([0-9a-f]{32})',\n {3}'([0-9a-f]{32})','(\{[^}]+\})',\n {3}\$old\$([\s\S]*?)\$old\$,\n {3}\$new\$([\s\S]*?)\$new\$,\n {3}'([^']+)'\)/gu;
const parse = (block: string): Patch[] => [...block.matchAll(PATCH)].map(match => ({
  ordinal: Number(match[1]),
  target: match[2]!,
  before: match[3]!,
  after: match[4]!,
  acl: match[5]!,
  old: match[6]!,
  next: match[7]!,
  label: match[8]!,
}));

function replay(patches: Patch[], target: string, start: string): string {
  return patches.filter(patch => patch.target === target).reduce((text, patch) => {
    expect(md5(text), `${target} ${patch.ordinal}`).toBe(patch.before);
    expect(count(text, patch.old), `${target} ${patch.ordinal} anchor`).toBe(1);
    const next = text.replace(patch.old, () => patch.next);
    expect(md5(next), `${target} ${patch.ordinal} successor`).toBe(patch.after);
    return next;
  }, start);
}

const PURGE_SRC = read("supabase/migrations/20260930235000_account_cohort_purge.sql");
const SUBJECT_EXPORT_SRC = read("supabase/migrations/20261016196000_subject_export.sql");
const PERSISTENCE_SRC = read("supabase/migrations/20260923123240_export_archive_persistence.sql");
const R2_SRC = read("supabase/migrations/20261009184100_account_archive_r2_reservations.sql");

const PURGE_BEFORE = definition(
  PURGE_SRC,
  "create or replace function public.purge_account_deletion_database_v1(",
  "CREATE OR REPLACE FUNCTION public.purge_account_deletion_database_v1(p_deletion_id uuid, p_claim_token_hash text)\n"
    + " RETURNS uuid\n LANGUAGE plpgsql\n SECURITY DEFINER\n SET search_path TO ''\n",
);
const PUB_GUARD_BEFORE = definition(
  SUBJECT_EXPORT_SRC,
  "CREATE OR REPLACE FUNCTION private.guard_segmented_export_publication_v1()",
  "CREATE OR REPLACE FUNCTION private.guard_segmented_export_publication_v1()\n"
    + " RETURNS trigger\n LANGUAGE plpgsql\n SECURITY DEFINER\n SET search_path TO 'pg_catalog', 'private'\n",
);
const CLEANUP_DUE_BEFORE = definition(
  SUBJECT_EXPORT_SRC,
  "CREATE OR REPLACE FUNCTION private.account_archive_test_cleanup_due_v1()",
  "CREATE OR REPLACE FUNCTION private.account_archive_test_cleanup_due_v1()\n"
    + " RETURNS jsonb\n LANGUAGE plpgsql\n SET search_path TO ''\n SET lock_timeout TO '250ms'\n",
);
const DISPOSAL_DUE_BEFORE = definition(
  SUBJECT_EXPORT_SRC,
  "CREATE OR REPLACE FUNCTION private.account_archive_test_disposal_due_v1()",
  "CREATE OR REPLACE FUNCTION private.account_archive_test_disposal_due_v1()\n"
    + " RETURNS jsonb\n LANGUAGE plpgsql\n SET search_path TO ''\n SET lock_timeout TO '250ms'\n",
);
const DELETE_GUARD = definition(
  PERSISTENCE_SRC,
  "create function private.guard_export_archive_delete_v1()",
  "CREATE OR REPLACE FUNCTION private.guard_export_archive_delete_v1()\n"
    + " RETURNS trigger\n LANGUAGE plpgsql\n SECURITY DEFINER\n SET search_path TO 'pg_catalog', 'private'\n",
);
const R2_GUARD = definition(
  R2_SRC,
  "create function private.guard_account_archive_r2_allocation_v1()",
  "CREATE OR REPLACE FUNCTION private.guard_account_archive_r2_allocation_v1()\n"
    + " RETURNS trigger\n LANGUAGE plpgsql\n SECURITY DEFINER\n SET search_path TO 'pg_catalog', 'private'\n",
);
const CLEANUP_DOOR = definition(
  PERSISTENCE_SRC,
  "create function public.export_archive_cleanup_v1(",
  "CREATE OR REPLACE FUNCTION public.export_archive_cleanup_v1(p_operation text, p_export_id uuid, p_attempt_id uuid, p_payload jsonb DEFAULT NULL::jsonb)\n"
    + " RETURNS jsonb\n LANGUAGE plpgsql\n SECURITY DEFINER\n SET search_path TO 'pg_catalog', 'private'\n",
);

const preflight = between(migration, "do $predecessor$", "$predecessor$;");
const postflight = between(migration, "do $postflight$", "$postflight$;");
const patchBlock = between(migration, "do $patch_d150$", "$patch_d150$;");
const patches = parse(patchBlock);

describe("D-150 guarded migration structure", () => {
  it("carries the PRODUCTION RELEASE: GUARDED header and orders after release 4", () => {
    expect(migration).toMatch(/^-- =+\n-- PRODUCTION RELEASE: GUARDED\./u);
    expect(files.indexOf(NAME)).toBeGreaterThan(files.indexOf("20261122200000_reviewed_document_person_appeal.sql"));
  });

  it("pins every predecessor and unchanged guard to its exact source-recomputed md5", () => {
    expect(md5(PURGE_BEFORE)).toBe("c841680842a25bc0dde022b82cff1d73");
    expect(md5(PUB_GUARD_BEFORE)).toBe("9a1be2a29ad6fd2c396ccc682cfd48d9");
    expect(md5(CLEANUP_DUE_BEFORE)).toBe("ad84ea491ab313a1b5292b57b7aae42e");
    expect(md5(DISPOSAL_DUE_BEFORE)).toBe("af2b75a59c30810772c0dd77541e10ad");
    expect(md5(DELETE_GUARD)).toBe("a4ad6defaa419d2823971fd7428c65f0");
    expect(md5(R2_GUARD)).toBe("7439e0507869cd953856de1806b70637");
    expect(md5(CLEANUP_DOOR)).toBe("25fa3ce71b73fb0c371d1bb9af836bd7");

    for (const digest of [
      md5(PURGE_BEFORE),
      md5(PUB_GUARD_BEFORE),
      md5(CLEANUP_DUE_BEFORE),
      md5(DISPOSAL_DUE_BEFORE),
      md5(DELETE_GUARD),
      md5(R2_GUARD),
      md5(CLEANUP_DOOR),
    ]) {
      expect(preflight).toContain(digest);
    }
    for (const digest of [md5(DELETE_GUARD), md5(R2_GUARD), md5(CLEANUP_DOOR)]) {
      expect(postflight).toContain(digest);
    }
  });

  it("replays all six in-place patches to exact postflight successor hashes", () => {
    expect(patches).toHaveLength(6);
    const pubAfter = replay(patches, "private.guard_segmented_export_publication_v1()", PUB_GUARD_BEFORE);
    const purgeAfter = replay(patches, "public.purge_account_deletion_database_v1(uuid,text)", PURGE_BEFORE);
    const cleanupDueAfter = replay(patches, "private.account_archive_test_cleanup_due_v1()", CLEANUP_DUE_BEFORE);
    const disposalDueAfter = replay(patches, "private.account_archive_test_disposal_due_v1()", DISPOSAL_DUE_BEFORE);

    for (const body of [pubAfter, purgeAfter, cleanupDueAfter, disposalDueAfter]) {
      expect(postflight).toContain(md5(body));
    }

    // Purge retires exports through the cleanup door before deleting segment-less rows.
    const orderedSteps = [
      "perform 1 from public.generated_exports where id = any(v_export_ids) order by id for update;",
      "perform public.export_archive_cleanup_v1('stop', v_attempt.export_id, v_attempt.id, null);",
      "update private.export_archive_downloads",
      "update private.export_archive_nonce_uses",
      "set status='purged',account_id=null,requester_principal_id=null,completed_at=null,expires_at=null",
      "delete from public.generated_exports\n    where id = any(v_export_ids) and not (id = any(v_retained_export_ids));",
    ];
    const indices = orderedSteps.map(step => purgeAfter.indexOf(step));
    expect(indices.every(i => i >= 0), JSON.stringify(indices)).toBe(true);
    expect([...indices].sort((a, b) => a - b)).toEqual(indices);

    // Cleanup and disposal readers switch to the static disposal scope helper.
    expect(cleanupDueAfter).toContain("private.account_archive_disposal_scope_v1(j,e)");
    expect(cleanupDueAfter).not.toContain("account_archive_job_scope_v1");
    expect(disposalDueAfter).toContain("private.account_archive_disposal_scope_v1(job,export)");
    expect(disposalDueAfter).not.toContain("account_archive_job_scope_v1");
  });

  it("keeps the new disposal scope helper private to postgres and pairs with a pgTAP suite", () => {
    expect(migration).toContain(
      "revoke all on function private.account_archive_disposal_scope_v1(private.export_archive_jobs, public.generated_exports)\n"
        + " from public, anon, authenticated, inherit_upload_only, service_role;",
    );
    expect(pgtap).toContain("purge_account_deletion_database_v1");
    expect(pgtap).toContain("account_archive_test_disposal_due_v1");
    expect(pgtap).toContain("account_archive_disposal_scope_v1");
  });
});
