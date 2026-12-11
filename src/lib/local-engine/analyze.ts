// Zero-server local genome analysis pipeline.
// Runs 100% locally in a Web Worker, browser tab, or Tauri desktop app using
// Inherit's pure TypeScript parsers, liftover, report templates, PRS,
// haplogroups, regional admixture, and Neanderthal modules.

import { liftSingleBaseVariant } from "../genome/liftover-core";
import { classify, type HaplogroupCall } from "../genome/haplogroups";
import {
  estimateNeanderthalWithSites,
  type NeanderthalCall,
  type NeanderthalResult,
} from "../genome/neanderthal-core";
import { parseArray, type ArrayKind } from "../genome/parsers/array";
import { sniffFileV2 } from "../genome/parsers/sniff-browser";
import { parseVcf } from "../genome/parsers/vcf";
import { computePrs, type PrsResult, type PrsUserVariant } from "../genome/prs";
import {
  estimateRegionalAdmixture,
  type RegionalAdmixtureResult,
} from "../genome/regional-admixture";
import { resolveTemplate, type ResolvedReport } from "../genome/reports";
import type { Build, VariantRecord } from "../genome/types";
import { buildBrowserLiftover, bytesToLines } from "./browser-io";
import {
  LOCAL_PRS_SCORES,
  LOCAL_REPORT_TEMPLATES,
  verifyAndLoadNeanderthalSites,
} from "./catalog";

export type LocalSupportedFormat =
  | ArrayKind
  | "vcf"
  | "gvcf";

export type LocalAnalysisStage =
  | "sniffing"
  | "parsing"
  | "lifting"
  | "scoring"
  | "complete";

export interface LocalAnalysisProgress {
  stage: LocalAnalysisStage;
  message: string;
}

export class LocalAnalysisError extends Error {
  constructor(
    readonly code:
      | "pdf_not_data"
      | "unsupported_format"
      | "empty_after_parse"
      | "invalid_input",
    message: string,
  ) {
    super(message);
    this.name = "LocalAnalysisError";
  }
}

export interface LocalPrsSummary {
  pgsId: string;
  name: string;
  trait: string;
  citation: { pmid: number | null; doi: string | null; label: string };
  sourceUrl: string;
  ancestryNote: string;
  result: PrsResult;
}

export interface LocalGenomeBundle {
  version: "inherit-local-bundle-v1";
  generatedAt: string;
  file: {
    name: string;
    byteLength: number;
    format: LocalSupportedFormat;
    compressed: boolean;
    sourceBuild: Build;
    effectiveBuild: Build;
    liftoverApplied: boolean;
    totalParsedVariants: number;
    liftedVariants: number;
    unmappedVariants: number;
    skippedLines: number;
  };
  reports: ResolvedReport[];
  reportStats: {
    totalTemplates: number;
    coveredTemplates: number;
    genotypedTemplateVariants: number;
    notCoveredTemplateVariants: number;
  };
  prs: LocalPrsSummary[];
  haplogroups: {
    mtDNA: HaplogroupCall;
    Y: HaplogroupCall;
  };
  regionalAdmixture: RegionalAdmixtureResult;
  neanderthal: NeanderthalResult;
  /** Compact variant list for local search/genome inspection (chrom, pos, rsid, genotype). */
  variants: VariantRecord[];
}

function isArrayKind(kind: string): kind is ArrayKind {
  return (
    kind === "array_23andme" ||
    kind === "array_ancestry" ||
    kind === "array_myheritage" ||
    kind === "array_ftdna"
  );
}

/** Extract single base for haploid Y / mtDNA haplogroup classification. */
function haploidBase(genotype: string): string | null {
  const clean = genotype.toUpperCase().replace(/[^ACGT]/g, "");
  if (clean.length === 0) return null;
  if (clean.length === 1) return clean;
  return clean[0] === clean[1] ? clean[0] : null;
}

export async function analyzeLocalGenome(
  input: {
    fileName: string;
    bytes: Uint8Array;
    /** Optional GRCh37 -> GRCh38 UCSC chain bytes (plain or .gz). */
    chainBytes?: Uint8Array;
  },
  onProgress?: (progress: LocalAnalysisProgress) => void,
): Promise<LocalGenomeBundle> {
  if (!input.bytes || input.bytes.byteLength === 0) {
    throw new LocalAnalysisError("invalid_input", "The selected file is empty.");
  }

  onProgress?.({ stage: "sniffing", message: "Inspecting file header locally..." });
  const sniffed = await sniffFileV2(input.bytes.subarray(0, 262_144));
  if (sniffed.kind === "pdf") {
    throw new LocalAnalysisError(
      "pdf_not_data",
      "This file is a PDF document, not a raw DNA data export. Download the raw text, CSV, or VCF file from your testing provider.",
    );
  }
  if (
    sniffed.kind === null ||
    sniffed.kind === "bam" ||
    sniffed.kind === "cram" ||
    sniffed.kind === "vcf_multisample" ||
    sniffed.kind === "pgt_table"
  ) {
    throw new LocalAnalysisError(
      "unsupported_format",
      `Unsupported file format (${sniffed.kind ?? "unrecognized"}). Supported local formats: 23andMe, AncestryDNA, MyHeritage, FamilyTreeDNA, and single-sample VCF/gVCF.`,
    );
  }

  const format: LocalSupportedFormat = sniffed.kind;
  onProgress?.({ stage: "parsing", message: `Parsing ${format} variants on your device...` });
  const parsed = isArrayKind(format)
    ? await parseArray(bytesToLines(input.bytes), format)
    : await parseVcf(bytesToLines(input.bytes));

  if (parsed.records.length === 0) {
    throw new LocalAnalysisError(
      "empty_after_parse",
      "No usable DNA variant calls were found in this file.",
    );
  }

  let effectiveBuild: Build = parsed.build;
  let liftoverApplied = false;
  let liftedVariants = parsed.records.length;
  let unmappedVariants = 0;
  let records: VariantRecord[] = parsed.records;

  if (parsed.build === "GRCh37" && input.chainBytes) {
    onProgress?.({ stage: "lifting", message: "Lifting GRCh37 coordinates to GRCh38..." });
    const lift = await buildBrowserLiftover(input.chainBytes);
    const mapped: VariantRecord[] = [];
    for (const rec of parsed.records) {
      const lifted = liftSingleBaseVariant(rec, lift);
      if (lifted) {
        mapped.push(lifted);
      } else {
        unmappedVariants += 1;
      }
    }
    records = mapped;
    liftedVariants = mapped.length;
    liftoverApplied = true;
    effectiveBuild = "GRCh38";
    if (records.length === 0) {
      throw new LocalAnalysisError(
        "empty_after_parse",
        "No variants remained after GRCh37 to GRCh38 coordinate liftover.",
      );
    }
  }

  onProgress?.({ stage: "scoring", message: "Resolving reports, PRS, ancestry, and haplogroups..." });

  const byRsid = new Map<number, string>();
  const byCoord = new Map<string, VariantRecord>();
  const prsMap = new Map<string, PrsUserVariant>();
  const neanderthalCalls: NeanderthalCall[] = [];

  for (const r of records) {
    if (r.rsid !== null && !byRsid.has(r.rsid)) {
      byRsid.set(r.rsid, r.genotype);
    }
    const coordKey = `${r.chrom}:${r.pos}`;
    if (!byCoord.has(coordKey)) {
      byCoord.set(coordKey, r);
      prsMap.set(coordKey, { genotype: r.genotype, ref: r.ref, alt: r.alt });
    }
    neanderthalCalls.push({
      chrom: r.chrom,
      pos: r.pos,
      ref: r.ref,
      alt: r.alt,
      genotype: r.genotype,
      usable: true,
    });
  }

  const reports = LOCAL_REPORT_TEMPLATES.map((template) =>
    resolveTemplate(template, (rsid) => byRsid.get(rsid)),
  );
  let coveredTemplates = 0;
  let genotypedTemplateVariants = 0;
  let notCoveredTemplateVariants = 0;
  for (const report of reports) {
    if (report.covered) coveredTemplates += 1;
    for (const item of report.variants) {
      if (item.outcome.status === "genotyped") genotypedTemplateVariants += 1;
      else if (item.outcome.status === "not-covered") notCoveredTemplateVariants += 1;
    }
  }

  const prs: LocalPrsSummary[] = LOCAL_PRS_SCORES.map((score) => ({
    pgsId: score.pgs_id,
    name: score.name,
    trait: score.trait,
    citation: score.citation,
    sourceUrl: score.source_url,
    ancestryNote: score.ancestry_note,
    result: computePrs(prsMap, score),
  }));

  const getBase = (chrom: number, pos: number): string | null => {
    const rec = byCoord.get(`${chrom}:${pos}`);
    return rec ? haploidBase(rec.genotype) : null;
  };
  const haplogroups = {
    mtDNA: classify("mtDNA", getBase),
    Y: classify("Y", getBase),
  };

  const regionalAdmixture = estimateRegionalAdmixture((chrom, pos) => {
    const rec = byCoord.get(`${chrom}:${pos}`);
    return rec ? rec.genotype : null;
  });

  const neanderthalSites = await verifyAndLoadNeanderthalSites();
  const neanderthal = estimateNeanderthalWithSites(
    neanderthalSites,
    neanderthalCalls,
    isArrayKind(format) ? "array-genotype" : "vcf-literal",
  );

  onProgress?.({ stage: "complete", message: "Local analysis complete." });

  return {
    version: "inherit-local-bundle-v1",
    generatedAt: new Date().toISOString(),
    file: {
      name: input.fileName,
      byteLength: input.bytes.byteLength,
      format,
      compressed: sniffed.compressed,
      sourceBuild: parsed.build,
      effectiveBuild,
      liftoverApplied,
      totalParsedVariants: parsed.records.length,
      liftedVariants,
      unmappedVariants,
      skippedLines: parsed.skipped,
    },
    reports,
    reportStats: {
      totalTemplates: reports.length,
      coveredTemplates,
      genotypedTemplateVariants,
      notCoveredTemplateVariants,
    },
    prs,
    haplogroups,
    regionalAdmixture,
    neanderthal,
    variants: records,
  };
}
