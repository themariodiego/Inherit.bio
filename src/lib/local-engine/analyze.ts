// Zero-server local genome analysis pipeline.
// Runs 100% locally in a Web Worker, browser tab, or Tauri desktop app using
// Inherit's pure TypeScript parsers, liftover, report templates, PRS,
// haplogroups, regional admixture, and Neanderthal modules.

import { liftSingleBaseVariant, type Liftover } from "../genome/liftover-core";
import { classify, loadTree, type HaplogroupCall } from "../genome/haplogroups";
import {
  estimateNeanderthalWithSites,
  type NeanderthalCall,
  type NeanderthalResult,
} from "../genome/neanderthal-core";
import { arrayFields, arrayRow, type ArrayKind } from "../genome/parsers/array";
import { hasGvcfMarker } from "../genome/parsers/gvcf";
import { sniffHeadV2, type SniffV2Result } from "../genome/parsers/sniff-head";
import { buildFromHeaderLines, streamVcf } from "../genome/parsers/vcf";
import { computePrs, type PrsResult, type PrsUserVariant } from "../genome/prs";
import {
  estimateRegionalAdmixture,
  REGIONAL_AIMS,
  type RegionalAdmixtureResult,
} from "../genome/regional-admixture";
import { resolveTemplate, type ResolvedReport } from "../genome/reports";
import type { Build, VariantRecord } from "../genome/types";
import {
  buildBrowserLiftover,
  readDecompressedHead,
  sourceByteLength,
  sourceToLines,
  type ByteSource,
} from "./browser-io";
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
    storedVariants: number;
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

/**
 * Cap stored non-target variants for the interactive browser/IndexedDB so
 * multi-million-variant WGS VCFs stay fast and well under browser memory limits.
 * All report, PRS, ancestry, haplogroup, and Neanderthal markers are always kept.
 */
const MAX_BROWSER_VARIANTS = 50_000;
const PROGRESS_INTERVAL = 50_000;

const INDEX_FILE_RE = /\.(crai|bai|tbi|csi|idx)$/i;
const ALIGNMENT_FILE_RE = /\.(bam|cram|fastq|fq)(\.gz)?$/i;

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

function stripUtf8Bom(bytes: Uint8Array): Uint8Array {
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return bytes.subarray(3);
  }
  return bytes;
}

const GENERIC_23ANDME_ROW_RE =
  /^(?:rs\d+|i\d+|vg\d+|chr\S+)\t(?:chr)?(?:[1-9]|1\d|2[0-6]|x|y|xy|mt|m)\t\d+\t(?:[acgtdi-]{1,2}|00)$/i;

/**
 * Local-only fallback format detector for common real-world consumer array or
 * VCF exports that omit strict vendor line-1 banners (e.g. generic 23andMe TSV
 * exports from WGS pipelines, BOM-prefixed files, or VCFs missing ##fileformat).
 * Keeps core `sniffHeadV2` strict for server routes while improving local UX.
 */
function detectLocalTextFallback(head: Uint8Array, compressed: boolean): SniffV2Result | null {
  const text = new TextDecoder("utf-8").decode(head.subarray(0, 65_536));
  const lines = text
    .split(/\r?\n/)
    .map((l) => (l.endsWith("\r") ? l.slice(0, -1) : l));

  // Single-sample VCF missing a leading ##fileformat=VCF line.
  const chromIdx = lines.findIndex((l) => l.startsWith("#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\tFORMAT\t"));
  if (chromIdx !== -1 && chromIdx < lines.length - 1) {
    const cols = lines[chromIdx].replace(/[\t ]+$/, "").split("\t");
    const sampleNames = cols.length > 9 ? cols.slice(9) : [];
    if (sampleNames.length >= 2) {
      return { kind: "vcf_multisample", compressed, sampleCount: sampleNames.length, sampleNames };
    }
    const kind = hasGvcfMarker(lines) ? "gvcf" : "vcf";
    return { kind, compressed, sampleCount: sampleNames.length, sampleNames };
  }

  // Check explicit column-header rows (commented or uncommented) in the first 50 lines.
  const headSlice = lines.slice(0, 50);
  for (const rawLine of headSlice) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (/^#?\s*rsid\t(?:chromosome|chrom|chr)\t(?:position|pos)\t(?:genotype|result|call|alleles?)$/i.test(trimmed)) {
      return { kind: "array_23andme", compressed, sampleCount: null, sampleNames: [] };
    }
    if (/^#?\s*rsid\t(?:chromosome|chrom|chr)\t(?:position|pos)\tallele1\tallele2$/i.test(trimmed)) {
      return { kind: "array_ancestry", compressed, sampleCount: null, sampleNames: [] };
    }
    if (/^"?rsid"?,"?(?:chromosome|chrom|chr)"?,"?(?:position|pos)"?,"?(?:genotype|result|call)"?$/i.test(trimmed)) {
      return {
        kind: trimmed.startsWith('"') ? "array_myheritage" : "array_ftdna",
        compressed,
        sampleCount: null,
        sampleNames: [],
      };
    }
  }

  // Headerless 4-column tab-separated 23andMe-compatible rows.
  const dataLines = lines
    .slice(0, -1)
    .filter((l) => l.length > 0 && !l.startsWith("#"))
    .slice(0, 10);
  if (dataLines.length >= 3) {
    let matches = 0;
    for (const line of dataLines) {
      if (GENERIC_23ANDME_ROW_RE.test(line)) matches++;
    }
    if (matches >= 3 && matches >= Math.ceil(dataLines.length * 0.7)) {
      return { kind: "array_23andme", compressed, sampleCount: null, sampleNames: [] };
    }
  }

  return null;
}

interface TargetIndex {
  templateRsids: Set<number>;
  templateCoordToRsids: Map<string, number[]>;
  prsCoords: Set<string>;
  haplogroupCoords: Set<string>;
  admixtureCoords: Set<string>;
  allStaticCoords: Set<string>;
}

let cachedStaticTargets: TargetIndex | null = null;

function getStaticTargets(): TargetIndex {
  if (cachedStaticTargets) return cachedStaticTargets;
  const templateRsids = new Set<number>();
  const templateCoordToRsids = new Map<string, number[]>();
  const prsCoords = new Set<string>();
  const haplogroupCoords = new Set<string>();
  const admixtureCoords = new Set<string>();
  const allStaticCoords = new Set<string>();

  for (const template of LOCAL_REPORT_TEMPLATES) {
    for (const v of template.variants) {
      templateRsids.add(v.rsid);
      const key = `${v.chrom}:${v.pos38}`;
      const list = templateCoordToRsids.get(key) ?? [];
      list.push(v.rsid);
      templateCoordToRsids.set(key, list);
      allStaticCoords.add(key);
    }
  }
  for (const score of LOCAL_PRS_SCORES) {
    for (const v of score.variants) {
      const key = `${v.chrom}:${v.pos38}`;
      prsCoords.add(key);
      allStaticCoords.add(key);
    }
  }
  for (const node of loadTree("mtDNA")) {
    for (const m of node.markers) {
      const key = `25:${m.pos}`;
      haplogroupCoords.add(key);
      allStaticCoords.add(key);
    }
  }
  for (const node of loadTree("Y")) {
    for (const m of node.markers) {
      const key = `24:${m.pos}`;
      haplogroupCoords.add(key);
      allStaticCoords.add(key);
    }
  }
  for (const marker of REGIONAL_AIMS) {
    const key = `${marker.chrom}:${marker.pos38}`;
    admixtureCoords.add(key);
    allStaticCoords.add(key);
  }

  cachedStaticTargets = {
    templateRsids,
    templateCoordToRsids,
    prsCoords,
    haplogroupCoords,
    admixtureCoords,
    allStaticCoords,
  };
  return cachedStaticTargets;
}

export async function analyzeLocalGenome(
  input: {
    fileName: string;
    /** Streaming-friendly Blob/File or Uint8Array source (preferred for large WGS files). */
    source?: ByteSource;
    /** Backward-compatible byte array input. */
    bytes?: Uint8Array;
    /** Optional GRCh37 -> GRCh38 UCSC chain bytes (plain or .gz). */
    chainBytes?: Uint8Array;
  },
  onProgress?: (progress: LocalAnalysisProgress) => void,
): Promise<LocalGenomeBundle> {
  const byteSource: ByteSource | undefined = input.source ?? input.bytes;
  if (!byteSource || sourceByteLength(byteSource) === 0) {
    throw new LocalAnalysisError("invalid_input", "The selected file is empty.");
  }

  if (INDEX_FILE_RE.test(input.fileName)) {
    throw new LocalAnalysisError(
      "unsupported_format",
      `This file (${input.fileName}) is a genomics index file, not a DNA variant file. Upload the matching .vcf.gz or consumer raw DNA export (.txt / .csv) instead.`,
    );
  }

  onProgress?.({ stage: "sniffing", message: "Inspecting file header locally..." });
  const { head: rawHead, compressed } = await readDecompressedHead(byteSource, 262_144);
  const cleanHead = stripUtf8Bom(rawHead);

  let sniffed = sniffHeadV2(cleanHead, compressed);
  if (sniffed.kind === null) {
    const fallback = detectLocalTextFallback(cleanHead, compressed);
    if (fallback) sniffed = fallback;
  }

  if (sniffed.kind === "pdf") {
    throw new LocalAnalysisError(
      "pdf_not_data",
      "This file is a PDF document, not a raw DNA data export. Download the raw text, CSV, or VCF file from your testing provider.",
    );
  }
  if (sniffed.kind === "bam" || sniffed.kind === "cram" || (sniffed.kind === null && ALIGNMENT_FILE_RE.test(input.fileName))) {
    throw new LocalAnalysisError(
      "unsupported_format",
      "Alignment and sequencing-read files (BAM, CRAM, FASTQ) are not supported in the local browser engine yet. Upload the matching .vcf.gz or consumer raw DNA export (.txt / .csv) instead.",
    );
  }
  if (sniffed.kind === "vcf_multisample") {
    throw new LocalAnalysisError(
      "unsupported_format",
      "This VCF contains multiple samples. Export a single-sample VCF/gVCF to analyze locally.",
    );
  }
  if (sniffed.kind === null || sniffed.kind === "pgt_table") {
    throw new LocalAnalysisError(
      "unsupported_format",
      `Unsupported file format (${sniffed.kind ?? "unrecognized"}). Supported local formats: 23andMe, AncestryDNA, MyHeritage, FamilyTreeDNA, and single-sample VCF/gVCF (.vcf / .vcf.gz / BGZF).`,
    );
  }

  const format: LocalSupportedFormat = sniffed.kind;
  const targets = getStaticTargets();
  const neanderthalSites = await verifyAndLoadNeanderthalSites();
  const neanderthalCoords = new Set<string>();
  for (const s of neanderthalSites) {
    neanderthalCoords.add(`${s.chrom}:${s.pos38}`);
  }

  const byRsid = new Map<number, string>();
  const byCoord = new Map<string, VariantRecord>();
  const prsMap = new Map<string, PrsUserVariant>();
  const neanderthalCalls: NeanderthalCall[] = [];
  const priorityVariants: VariantRecord[] = [];
  const extraVariants: VariantRecord[] = [];

  const recordVariant = (rec: VariantRecord, isReferenceCall: boolean): void => {
    const coordKey = `${rec.chrom}:${rec.pos}`;
    const coordTemplateRsids = targets.templateCoordToRsids.get(coordKey);
    const hasTemplateRsid = rec.rsid !== null && targets.templateRsids.has(rec.rsid);
    const matchesTemplate = hasTemplateRsid || coordTemplateRsids !== undefined;
    const matchesPrs = targets.prsCoords.has(coordKey);
    const matchesHaplo = targets.haplogroupCoords.has(coordKey);
    const matchesAdmix = targets.admixtureCoords.has(coordKey);
    const matchesNeanderthal = neanderthalCoords.has(coordKey);
    const isTarget = matchesTemplate || matchesPrs || matchesHaplo || matchesAdmix || matchesNeanderthal;

    if (matchesTemplate) {
      if (hasTemplateRsid && rec.rsid !== null && !byRsid.has(rec.rsid)) {
        byRsid.set(rec.rsid, rec.genotype);
      }
      if (coordTemplateRsids) {
        for (const rsid of coordTemplateRsids) {
          if (!byRsid.has(rsid)) byRsid.set(rsid, rec.genotype);
        }
      }
    }

    if (matchesPrs || matchesHaplo || matchesAdmix) {
      if (!byCoord.has(coordKey)) {
        byCoord.set(coordKey, rec);
        if (matchesPrs) {
          prsMap.set(coordKey, { genotype: rec.genotype, ref: rec.ref, alt: rec.alt });
        }
      }
    }

    if (matchesNeanderthal) {
      neanderthalCalls.push({
        chrom: rec.chrom,
        pos: rec.pos,
        ref: rec.ref,
        alt: rec.alt,
        genotype: rec.genotype,
        usable: true,
      });
    }

    if (!isReferenceCall) {
      if (isTarget) {
        priorityVariants.push(rec);
      } else if (extraVariants.length < MAX_BROWSER_VARIANTS) {
        extraVariants.push(rec);
      }
    }
  };

  onProgress?.({ stage: "parsing", message: `Parsing ${format} variants on your device...` });

  let sourceBuild: Build = "unknown";
  let effectiveBuild: Build = "unknown";
  let liftoverApplied = false;
  let totalParsedVariants = 0;
  let liftedVariants = 0;
  let unmappedVariants = 0;
  let skippedLines = 0;

  if (isArrayKind(format)) {
    sourceBuild = "GRCh37";
    const explicitBuilds = new Set<Build>();
    let lift: Liftover | null = null;
    let liftChecked = false;
    let firstLine = true;

    for await (const raw of sourceToLines(byteSource)) {
      let line = raw.endsWith("\r") ? raw.slice(0, -1) : raw;
      if (firstLine) {
        firstLine = false;
        if (line.startsWith("\uFEFF")) line = line.slice(1);
      }
      if (line === "") continue;
      if (line.startsWith("#")) {
        for (const match of line.matchAll(/(build\s*|GRCh|hg)(\d+)/gi)) {
          const num = match[1].toLowerCase() === "hg" && match[2] === "19" ? "37" : match[2];
          explicitBuilds.add(num === "38" ? "GRCh38" : num === "37" ? "GRCh37" : "unknown");
        }
        if (explicitBuilds.size) {
          sourceBuild = explicitBuilds.size === 1 ? [...explicitBuilds][0] : "unknown";
        }
        continue;
      }

      const fields = arrayFields(line, format);
      const col0 = fields[0]?.trim().toLowerCase();
      if (col0 === "rsid" || col0 === "#rsid") continue;

      const parsedRow = arrayRow(fields, format);
      if (typeof parsedRow === "string") {
        skippedLines++;
        continue;
      }

      if (!liftChecked) {
        liftChecked = true;
        if (sourceBuild === "GRCh37" && input.chainBytes) {
          lift = await buildBrowserLiftover(input.chainBytes);
          liftoverApplied = true;
        }
      }

      totalParsedVariants++;
      if (lift) {
        const lifted = liftSingleBaseVariant(parsedRow, lift);
        if (lifted) {
          liftedVariants++;
          recordVariant(lifted, false);
        } else {
          unmappedVariants++;
        }
      } else {
        liftedVariants++;
        recordVariant(parsedRow, false);
      }

      if (totalParsedVariants % PROGRESS_INTERVAL === 0) {
        onProgress?.({
          stage: "parsing",
          message: `Parsed ${totalParsedVariants.toLocaleString()} variants locally...`,
        });
      }
    }

    effectiveBuild = liftoverApplied ? "GRCh38" : sourceBuild;
  } else {
    const headLines = new TextDecoder("utf-8").decode(cleanHead).split(/\r?\n/);
    const headBuild = buildFromHeaderLines(headLines);
    let lift: Liftover | null = null;
    if (headBuild === "GRCh37" && input.chainBytes) {
      lift = await buildBrowserLiftover(input.chainBytes);
      liftoverApplied = true;
    }

    let summaryBuild: Build = headBuild;
    let firstLine = true;
    async function* bomStrippedLines(): AsyncGenerator<string> {
      for await (const line of sourceToLines(byteSource!)) {
        if (firstLine) {
          firstLine = false;
          yield line.startsWith("\uFEFF") ? line.slice(1) : line;
        } else {
          yield line;
        }
      }
    }

    for await (const event of streamVcf(bomStrippedLines())) {
      if (event.type === "variant") {
        totalParsedVariants++;
        if (lift) {
          const lifted = liftSingleBaseVariant(event.record, lift);
          if (lifted) {
            liftedVariants++;
            recordVariant(lifted, false);
          } else {
            unmappedVariants++;
          }
        } else {
          liftedVariants++;
          recordVariant(event.record, false);
        }

        if (totalParsedVariants % PROGRESS_INTERVAL === 0) {
          onProgress?.({
            stage: "parsing",
            message: `Streamed ${totalParsedVariants.toLocaleString()} VCF variants locally...`,
          });
        }
      } else if (event.type === "reference") {
        if (lift) {
          const lifted = liftSingleBaseVariant(
            {
              rsid: null,
              chrom: event.call.chrom,
              pos: event.call.pos,
              ref: event.call.ref,
              alt: null,
              genotype: event.call.genotype,
            },
            lift,
          );
          if (lifted) {
            const key = `${lifted.chrom}:${lifted.pos}`;
            if (targets.allStaticCoords.has(key) || neanderthalCoords.has(key)) {
              recordVariant(lifted, true);
            }
          }
        } else {
          const key = `${event.call.chrom}:${event.call.pos}`;
          if (targets.allStaticCoords.has(key) || neanderthalCoords.has(key)) {
            recordVariant(
              {
                rsid: null,
                chrom: event.call.chrom,
                pos: event.call.pos,
                ref: event.call.ref,
                alt: null,
                genotype: event.call.genotype,
              },
              true,
            );
          }
        }
      } else if (event.type === "summary") {
        summaryBuild = event.build;
        skippedLines = event.skipped;
      }
    }

    sourceBuild = summaryBuild;
    effectiveBuild = liftoverApplied ? "GRCh38" : sourceBuild;
  }

  if (totalParsedVariants === 0) {
    throw new LocalAnalysisError(
      "empty_after_parse",
      "No usable DNA variant calls were found in this file.",
    );
  }
  if (liftoverApplied) {
    onProgress?.({
      stage: "lifting",
      message: `Lifted ${liftedVariants.toLocaleString()} GRCh37 variants to GRCh38...`,
    });
    if (liftedVariants === 0) {
      throw new LocalAnalysisError(
        "empty_after_parse",
        "No variants remained after GRCh37 to GRCh38 coordinate liftover.",
      );
    }
  }

  onProgress?.({ stage: "scoring", message: "Resolving reports, PRS, ancestry, and haplogroups..." });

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

  const neanderthal = estimateNeanderthalWithSites(
    neanderthalSites,
    neanderthalCalls,
    isArrayKind(format) ? "array-genotype" : "vcf-literal",
  );

  const extraSlots = Math.max(0, MAX_BROWSER_VARIANTS - priorityVariants.length);
  const variants =
    extraSlots >= extraVariants.length
      ? [...priorityVariants, ...extraVariants]
      : [...priorityVariants, ...extraVariants.slice(0, extraSlots)];

  onProgress?.({ stage: "complete", message: "Local analysis complete." });

  return {
    version: "inherit-local-bundle-v1",
    generatedAt: new Date().toISOString(),
    file: {
      name: input.fileName,
      byteLength: sourceByteLength(byteSource),
      format,
      compressed: sniffed.compressed,
      sourceBuild,
      effectiveBuild,
      liftoverApplied,
      totalParsedVariants,
      liftedVariants,
      unmappedVariants,
      skippedLines,
      storedVariants: variants.length,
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
    variants,
  };
}
