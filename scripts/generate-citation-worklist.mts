/**
 * Generates a prioritized human-review worklist for G1.11 / G4.7:
 *  - Every template citation in `data/templates/*.json` not yet in `data/citations.json`,
 *    deduplicated by identifier with clickable PubMed/DOI lookup URLs and sorted by reuse count.
 *  - Every non-template claim sentence with a null verdict in `docs/claim-surface-backlog.json`.
 *
 * This script never invents quotes, access dates, or verdicts; it only organizes
 * the remaining human verification work so a reviewer can complete it in batches.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

interface CitationEntry {
  id: string;
  type: string;
  identifier: string;
}

interface TemplateCitation {
  pmid?: string;
  doi?: string;
  title?: string;
  authors?: string;
  year?: number | string;
}

interface ReportTemplate {
  slug?: string;
  title?: string;
  citations?: TemplateCitation[];
}

interface BacklogEntry {
  key?: string;
  text?: string;
  verdict?: string | null;
}

const ROOT = process.cwd();
const citations = JSON.parse(readFileSync(path.join(ROOT, "data/citations.json"), "utf8")) as CitationEntry[];
const citationIds = new Set(citations.map((c) => c.id));
const doiToId = new Map(
  citations.filter((c) => c.type === "doi").map((c) => [c.identifier.toLowerCase(), c.id]),
);

function citationKey(citation: TemplateCitation): string {
  if (typeof citation.pmid === "string" && citation.pmid) return `pmid:${citation.pmid}`;
  const doi = typeof citation.doi === "string" ? citation.doi.toLowerCase() : "";
  return doiToId.get(doi) ?? `doi:${doi}`;
}

function lookupUrl(citation: TemplateCitation): string {
  if (typeof citation.pmid === "string" && citation.pmid) {
    return `https://pubmed.ncbi.nlm.nih.gov/${citation.pmid}/`;
  }
  if (typeof citation.doi === "string" && citation.doi) {
    return `https://doi.org/${citation.doi}`;
  }
  return "";
}

const missing = new Map<string, {
  key: string;
  url: string;
  title: string;
  year: string;
  slugs: Set<string>;
  files: Set<string>;
}>();

const templateDir = path.join(ROOT, "data/templates");
let totalRefs = 0;
let registeredRefs = 0;

for (const name of readdirSync(templateDir).filter((f) => f.endsWith(".json")).sort()) {
  const parsed = JSON.parse(readFileSync(path.join(templateDir, name), "utf8")) as unknown;
  if (!Array.isArray(parsed)) continue;
  for (const tmpl of parsed as ReportTemplate[]) {
    for (const cit of tmpl.citations ?? []) {
      totalRefs += 1;
      const key = citationKey(cit);
      if (citationIds.has(key)) {
        registeredRefs += 1;
        continue;
      }
      const existing = missing.get(key) ?? {
        key,
        url: lookupUrl(cit),
        title: (cit.title ?? "").replace(/\|/g, "\\|").trim(),
        year: cit.year ? String(cit.year) : "",
        slugs: new Set<string>(),
        files: new Set<string>(),
      };
      if (tmpl.slug) existing.slugs.add(tmpl.slug);
      existing.files.add(name);
      missing.set(key, existing);
    }
  }
}

const sortedMissing = [...missing.values()].sort(
  (a, b) => b.slugs.size - a.slugs.size || a.key.localeCompare(b.key),
);

const backlog = JSON.parse(readFileSync(path.join(ROOT, "docs/claim-surface-backlog.json"), "utf8")) as {
  surfaces: Record<string, Record<string, BacklogEntry[] | { entries?: BacklogEntry[] }>>;
};

const backlogRows: { surface: string; file: string; key: string; text: string }[] = [];
for (const [surface, files] of Object.entries(backlog.surfaces)) {
  for (const [file, container] of Object.entries(files)) {
    const entries = Array.isArray(container) ? container : (container.entries ?? []);
    for (const entry of entries) {
      if (entry.verdict === null || entry.verdict === undefined) {
        backlogRows.push({
          surface,
          file,
          key: entry.key ?? "",
          text: (entry.text ?? "").replace(/\s+/g, " ").replace(/\|/g, "\\|").trim(),
        });
      }
    }
  }
}

const out: string[] = [
  "# Human Citation & Claim Review Worklist (G1.11 / G4.7) · 2026-12-10",
  "",
  "Generated deterministically by `pnpm exec tsx scripts/generate-citation-worklist.mts`.",
  "No quote, access date, or verdict is invented here. A human reviewer inspects each",
  "source below, records a real `access_date` and verbatim quotation (<= 25 words) in",
  "`data/citations.json`, and resolves each non-template backlog verdict in",
  "`docs/claim-surface-backlog.json`.",
  "",
  "## Summary",
  "",
  `- Template citations currently registered: **${registeredRefs} / ${totalRefs}**`,
  `- Distinct missing template sources to verify: **${sortedMissing.length}** (covering **${totalRefs - registeredRefs}** template references)`,
  `- Non-template backlog sentences with null verdict: **${backlogRows.length}**`,
  "",
  "## 1. Missing template citations (prioritized by reuse across templates)",
  "",
  "| # | Identifier | Lookup URL | Year | Templates citing | Title |",
  "| --- | --- | --- | --- | ---: | --- |",
];

sortedMissing.forEach((item, idx) => {
  const slugs = [...item.slugs].sort().join(", ");
  out.push(
    `| ${idx + 1} | \`${item.key}\` | ${item.url ? `[Open](${item.url})` : "—"} | ${item.year || "—"} | ${item.slugs.size} (\`${slugs}\`) | ${item.title || "—"} |`,
  );
});

out.push(
  "",
  "## 2. Non-template claim sentences awaiting human verdict (`docs/claim-surface-backlog.json`)",
  "",
  "| # | Surface | Source file | Key | Text |",
  "| --- | --- | --- | --- | --- |",
);

backlogRows.forEach((row, idx) => {
  out.push(`| ${idx + 1} | \`${row.surface}\` | \`${row.file}\` | \`${row.key}\` | ${row.text} |`);
});
out.push("");

const dest = path.join(ROOT, "docs/protocol/citation-review-worklist-20261210.md");
writeFileSync(dest, out.join("\n"), "utf8");
console.log(
  `Wrote ${path.relative(ROOT, dest)}: ${sortedMissing.length} distinct missing citations (${totalRefs - registeredRefs} refs), ${backlogRows.length} backlog sentences`,
);
