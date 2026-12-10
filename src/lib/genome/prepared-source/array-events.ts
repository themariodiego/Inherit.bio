/**
 * Streaming adapter converting consumer array raw files (23andMe, AncestryDNA,
 * MyHeritage, FamilyTreeDNA) directly into `PreparedEvent` streams compatible
 * with Inherit's compressed R2 `prepared-events-columnar-v1` -> canonical
 * materialization pipeline.
 *
 * Allows consumer array uploads (~600k SNPs) to be stored as ~1.5 MB compressed
 * R2 artifacts ($0 egress) instead of ~600k Postgres rows in `user_variants`.
 */
import { arrayFields, arrayRow, type ArrayKind } from "../parsers/array";
import type { Build } from "../types";
import { chromToNumber, parseRsid } from "../types";
import type { PreparedEvent } from "./schema";

export type ArrayPreparedSummary = {
  type: "summary";
  build: Build;
  skipped: number;
  variantCount: number;
  referenceCallCount: 0;
  observedCallCount: number;
  observedCallsValid: true;
};

export type ArrayParseEvent = PreparedEvent | ArrayPreparedSummary;

/** AncestryDNA chrom numbering: 23=X, 24=Y, 25=PAR (treated as X), 26=MT. */
function parseChrom(raw: string, kind: ArrayKind): number | null {
  if (kind !== "array_ancestry") return chromToNumber(raw);
  const n = Number(raw);
  if (!Number.isInteger(n)) return null;
  if (n >= 1 && n <= 24) return n;
  if (n === 25) return 23;
  if (n === 26) return 25;
  return null;
}

/**
 * Streams a consumer array file line-by-line into `PreparedEvent` items
 * (`variant` for called sites, `observed` with `usable: false` for explicit
 * no-calls `--`/`00`), ending with a `summary` receipt matching `streamVcf`.
 */
export async function* streamArrayAsPreparedEvents(
  lines: AsyncIterable<string>,
  kind: ArrayKind,
): AsyncGenerator<ArrayParseEvent> {
  let lineNumber = 0;
  let skipped = 0;
  let variantCount = 0;
  let observedCallCount = 0;
  let build: Build = "GRCh37";
  const explicitBuilds = new Set<Build>();

  for await (const raw of lines) {
    lineNumber += 1;
    const line = raw.endsWith("\r") ? raw.slice(0, -1) : raw;
    if (line === "") continue;
    if (line.startsWith("#")) {
      for (const match of line.matchAll(/(build\s*|GRCh|hg)(\d+)/gi)) {
        const number = match[1].toLowerCase() === "hg" && match[2] === "19" ? "37" : match[2];
        explicitBuilds.add(number === "38" ? "GRCh38" : number === "37" ? "GRCh37" : "unknown");
      }
      if (explicitBuilds.size) {
        build = explicitBuilds.size === 1 ? [...explicitBuilds][0] : "unknown";
      }
      continue;
    }

    const fields = arrayFields(line, kind);
    if (fields[0]?.toLowerCase() === "rsid") continue;

    const parsed = arrayRow(fields, kind);
    if (parsed === "no-call") {
      const chrom = parseChrom(fields[1] ?? "", kind);
      const pos = Number(fields[2]);
      if (chrom !== null && Number.isInteger(pos) && pos > 0) {
        observedCallCount += 1;
        yield {
          type: "observed",
          line: lineNumber,
          call: {
            line: lineNumber,
            rsid: parseRsid(fields[0] ?? ""),
            chrom,
            pos,
            ref: null,
            alt: null,
            genotype: "--",
            sourceGt: kind === "array_ancestry" ? `${fields[3] ?? ""}${fields[4] ?? ""}` : (fields[3] ?? null),
            filter: null,
            sampleFilter: null,
            genotypeQuality: null,
            depth: null,
            quality: "unknown",
            usable: false,
          },
        };
      }
      skipped += 1;
      continue;
    }

    if (parsed === "unsupported") {
      skipped += 1;
      continue;
    }

    variantCount += 1;
    yield { type: "variant", line: lineNumber, record: parsed };
  }

  yield {
    type: "summary",
    build,
    skipped,
    variantCount,
    referenceCallCount: 0,
    observedCallCount,
    observedCallsValid: true,
  };
}
