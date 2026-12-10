import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * D-149: embryo uploader draft consent withdrawal records the explicit reason
 * 'upload-consent-withdrawn' rather than mislabeling the retention phase as
 * 'invitation-refused' (20261209110000_embryo_withdrawal_draft_purge_reason.sql).
 *
 * The migration leaves private.queue_refused_invitation_draft_v1 untouched so
 * every refusal caller and pin stays intact, adds postgres-only
 * private.queue_cancelled_draft_purge_v1, and patches six functions in place
 * under search_path pg_catalog md5/ACL guards.
 */

const root = path.resolve(__dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

const NAME = "20261209110000_embryo_withdrawal_draft_purge_reason.sql";
const migration = read(`supabase/migrations/${NAME}`);
const pgtap = read("supabase/tests/embryo_withdrawal_draft_purge_reason.sql");
const files = readdirSync(path.join(root, "supabase/migrations"))
  .filter((file) => file.endsWith(".sql"))
  .sort();

describe("20261209110000_embryo_withdrawal_draft_purge_reason.sql (D-149)", () => {
  it("carries the guarded production header and follows 20261119170000 and 20261209100000", () => {
    expect(
      migration.startsWith(
        "-- =====================================================================\n"
          + "-- PRODUCTION RELEASE: GUARDED.",
      ),
    ).toBe(true);
    for (const earlier of [
      "20260906051253",
      "20260906055142",
      "20260906064136",
      "20261119170000",
      "20261209100000",
    ]) {
      expect(files.some((file) => file.startsWith(`${earlier}_`)), earlier).toBe(true);
      expect(NAME > earlier, earlier).toBe(true);
    }
  });

  it("creates only private.queue_cancelled_draft_purge_v1 (postgres-only) and alters no table or constraint", () => {
    expect(
      [...migration.matchAll(/^create (?:or replace )?function ([a-z0-9_.]+)\(/gmu)].map(
        (match) => match[1],
      ),
    ).toEqual(["private.queue_cancelled_draft_purge_v1"]);
    expect(migration).not.toMatch(/^\s*(?:alter|drop|create)\s+(?:table|index|trigger|policy|type)\b/imu);
    expect(migration).toContain(
      "revoke all on function private.queue_cancelled_draft_purge_v1(text,uuid,timestamptz,bigint,text)\n"
        + " from public, anon, authenticated, inherit_upload_only, service_role;",
    );
  });

  it("pins predecessor and postflight md5s under pg_catalog and leaves queue_refused_invitation_draft_v1 untouched", () => {
    expect(migration).toContain("and p.proname='queue_refused_invitation_draft_v1'");
    expect(migration).toContain("and md5(pg_get_functiondef(p.oid))='54ab785feca9114bb097e5fbe1484dd9'");
    expect(migration).not.toContain("'private.queue_refused_invitation_draft_v1(");
    for (const [sig, after] of [
      ["private.queue_cancelled_draft_purge_v1(text,uuid,timestamptz,bigint,text)", "f68b920c5957af208f87454092321d6e"],
      ["private.assert_refused_draft_v1(public.retention_due_phases)", "1eb859bebd83cead71baff62e0fff2c4"],
      ["public.claim_refused_invitation_draft_purge_v1(text)", "726cdf9c199833a7db68c8d9771d8fe0"],
      ["public.fail_refused_invitation_draft_purge_v1(uuid,text)", "fc4686dfddd5d371e77afefa909efc3f"],
      ["public.run_due_embryo_retention_phases_v1()", "b27f1d5d0c7fddc2d2a47e567cea5ac3"],
      ["private.assert_evidence_attachment_current_v1(uuid,uuid)", "ebd390d18f5d85f3472426235f982602"],
      ["public.withdraw_embryo_uploader_consent_v1(uuid,uuid,uuid,text,timestamptz)", "8e4b3ccd8c16526a0f292dab7b4dfd38"],
    ]) {
      expect(migration, sig).toContain(`('${sig}','${after}'`);
      expect(pgtap, sig).toContain(`('${sig}','${after}')`);
    }
    // Restores caller search_path in every do block that sets pg_catalog.
    expect(migration.split("perform pg_catalog.set_config('search_path',prev_path,true);").length - 1).toBe(3);
  });

  it("restricts upload-consent-withdrawn to co_parent cohort drafts and is exercised by pgTAP", () => {
    expect(migration).toContain("if p_reason is distinct from 'invitation-refused' then");
    expect(migration).toContain("and p.immutable_envelope->>'reason'='invitation-refused' then");
    expect(migration).toContain(
      "perform private.queue_cancelled_draft_purge_v1('co_parent',d.id,d.fixed_expires_at,d.participant_set_revision,'upload-consent-withdrawn');",
    );
    expect(pgtap).toContain("upload-consent-withdrawn");
    expect(pgtap).toContain("evidence_attachment_closed");
    expect(pgtap).toContain("refusal_purge_binding_invalid");
    expect(pgtap).toContain("\nbegin;\n");
    expect(pgtap.trimEnd().endsWith("rollback;")).toBe(true);
  });
});
