import { readFileSync } from "node:fs";
import path from "node:path";
import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import receipt from "../../../data/samples/synthetic-pipeline-grch38.receipt.json";
import { estimateNeanderthal } from "../genome/neanderthal";
import { crc32 } from "../genome/reads/binary";
import { analyzeLocalGenome, LocalAnalysisError, type LocalAnalysisStage } from "./analyze";
import { LOCAL_PRS_SCORES, LOCAL_REPORT_TEMPLATES } from "./catalog";

const ROOT = process.cwd();

/** Encode a byte array as a valid multi-member BGZF stream (SAM/BAM spec §4.1) with EOF block. */
function encodeBgzf(plain: Uint8Array, blockMaxBytes = 4096): Uint8Array {
  const members: Uint8Array[] = [];
  const makeMember = (slice: Uint8Array): Uint8Array => {
    const cdata = deflateRawSync(slice);
    const bsize = 18 + cdata.length + 8 - 1;
    const out = new Uint8Array(bsize + 1);
    out[0] = 0x1f;
    out[1] = 0x8b;
    out[2] = 0x08;
    out[3] = 0x04; // FEXTRA
    out[9] = 0xff; // OS unknown
    out[10] = 6; // XLEN = 6
    out[11] = 0;
    out[12] = 0x42; // 'B'
    out[13] = 0x43; // 'C'
    out[14] = 2; // SLEN = 2
    out[15] = 0;
    out[16] = bsize & 0xff;
    out[17] = (bsize >>> 8) & 0xff;
    out.set(cdata, 18);
    const crc = crc32(slice);
    const tail = 18 + cdata.length;
    out[tail] = crc & 0xff;
    out[tail + 1] = (crc >>> 8) & 0xff;
    out[tail + 2] = (crc >>> 16) & 0xff;
    out[tail + 3] = (crc >>> 24) & 0xff;
    const isize = slice.length >>> 0;
    out[tail + 4] = isize & 0xff;
    out[tail + 5] = (isize >>> 8) & 0xff;
    out[tail + 6] = (isize >>> 16) & 0xff;
    out[tail + 7] = (isize >>> 24) & 0xff;
    return out;
  };
  for (let off = 0; off < plain.length; off += blockMaxBytes) {
    members.push(makeMember(plain.subarray(off, Math.min(plain.length, off + blockMaxBytes))));
  }
  // Standard 28-byte empty BGZF EOF block
  members.push(makeMember(new Uint8Array(0)));
  const total = members.reduce((n, m) => n + m.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const m of members) {
    out.set(m, pos);
    pos += m.length;
  }
  return out;
}

describe("local-first genome analysis engine", () => {
  it("analyzes real synthetic_23andme.txt with GRCh37->GRCh38 liftover and matches server Neanderthal parity", async () => {
    const sampleBytes = new Uint8Array(
      readFileSync(path.join(ROOT, "data/samples/synthetic_23andme.txt")),
    );
    const chainBytes = new Uint8Array(
      readFileSync(path.join(ROOT, "data/ref/chain/GRCh37_to_GRCh38.chain.gz")),
    );
    const stages: LocalAnalysisStage[] = [];

    const bundle = await analyzeLocalGenome(
      { fileName: "synthetic_23andme.txt", bytes: sampleBytes, chainBytes },
      (progress) => stages.push(progress.stage),
    );

    expect(stages).toEqual(["sniffing", "parsing", "lifting", "scoring", "complete"]);
    expect(bundle.version).toBe("inherit-local-bundle-v1");
    expect(bundle.file.format).toBe("array_23andme");
    expect(bundle.file.sourceBuild).toBe("GRCh37");
    expect(bundle.file.effectiveBuild).toBe("GRCh38");
    expect(bundle.file.liftoverApplied).toBe(true);
    expect(bundle.file.liftedVariants).toBeGreaterThan(1000);
    expect(bundle.file.storedVariants).toBe(bundle.variants.length);
    expect(bundle.reportStats.totalTemplates).toBe(LOCAL_REPORT_TEMPLATES.length);
    expect(bundle.reportStats.coveredTemplates).toBeGreaterThan(0);
    expect(bundle.prs).toHaveLength(LOCAL_PRS_SCORES.length);
    expect(bundle.haplogroups.mtDNA.support).toBeDefined();
    expect(bundle.haplogroups.Y.support).toBeDefined();
    expect(bundle.regionalAdmixture.markersUsed).toBeGreaterThanOrEqual(0);

    // Exact bit-for-bit parity with the Node/server Neanderthal estimator.
    const serverNeanderthal = estimateNeanderthal(
      bundle.variants.map((v) => ({
        chrom: v.chrom,
        pos: v.pos,
        ref: v.ref,
        alt: v.alt,
        genotype: v.genotype,
        usable: true,
      })),
      "array-genotype",
    );
    expect(bundle.neanderthal).toEqual(serverNeanderthal);
  });

  it("streams real 120,073-variant gzipped GRCh38 VCF with bounded variant storage and exact catalogue parity", async () => {
    const vcfBytes = new Uint8Array(
      readFileSync(path.join(ROOT, "data/samples/synthetic-pipeline-grch38.vcf.gz")),
    );

    const bundle = await analyzeLocalGenome({
      fileName: "synthetic-pipeline-grch38.vcf.gz",
      source: new Blob([vcfBytes]),
    });

    expect(bundle.file.format).toBe("vcf");
    expect(bundle.file.compressed).toBe(true);
    expect(bundle.file.sourceBuild).toBe("GRCh38");
    expect(bundle.file.effectiveBuild).toBe("GRCh38");
    expect(bundle.file.liftoverApplied).toBe(false);
    expect(bundle.file.totalParsedVariants).toBe(receipt.fixture.records);
    expect(bundle.file.totalParsedVariants).toBe(120_073);
    expect(bundle.variants.length).toBeLessThanOrEqual(50_000);
    expect(bundle.file.storedVariants).toBe(bundle.variants.length);

    const observedRsids = new Set<number>();
    for (const v of bundle.variants) {
      if (v.rsid !== null) observedRsids.add(v.rsid);
    }
    expect([...observedRsids].sort((a, b) => a - b)).toEqual(receipt.catalogue.includedRsids);
    expect(bundle.reportStats.coveredTemplates).toBeGreaterThan(0);
    expect(bundle.reportStats.notCoveredTemplateVariants).toBeGreaterThan(0);
  });

  it("streams multi-member BGZF .vcf.gz via Blob and resolves WGS reports by GRCh38 coordinate even when ID is '.' or call is 0/0", async () => {
    const firstTemplate = LOCAL_REPORT_TEMPLATES.find((t) => t.variants.length > 0)!;
    const v0 = firstTemplate.variants[0];
    const secondTemplate = LOCAL_REPORT_TEMPLATES.find(
      (t) => t.slug !== firstTemplate.slug && t.variants.length > 0,
    )!;
    const v1 = secondTemplate.variants[0];

    const headerLines = [
      "##fileformat=VCFv4.2",
      "##reference=GRCh38",
      "##contig=<ID=chr1,length=248956422,assembly=GRCh38>",
      ...Array.from({ length: 120 }, (_, i) => `##contig=<ID=chrUn_alt_${i + 1},length=1000000,assembly=GRCh38>`),
      '##FORMAT=<ID=GT,Number=1,Type=String,Description="Genotype">',
      "#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\tFORMAT\tSAMPLE1",
    ];
    // Include one alt call with '.' ID and one homozygous-reference 0/0 call with '.' ID,
    // plus padding rows so the VCF spans multiple BGZF members.
    const bodyLines = [
      `chr${v0.chrom}\t${v0.pos38}\t.\t${v0.ref}\t${v0.alt}\t99\tPASS\t.\tGT\t0/1`,
      `chr${v1.chrom}\t${v1.pos38}\t.\t${v1.ref}\t${v1.alt}\t99\tPASS\t.\tGT\t0/0`,
      ...Array.from({ length: 400 }, (_, i) => `chr1\t${100000 + i * 10}\t.\tA\tG\t99\tPASS\t.\tGT\t0/1`),
    ];
    const plain = new TextEncoder().encode([...headerLines, ...bodyLines].join("\n") + "\n");
    const bgzfBytes = encodeBgzf(plain, 2048);

    const bundle = await analyzeLocalGenome({
      fileName: "WGS_SAMPLE.vcf.gz",
      source: new Blob([bgzfBytes as BlobPart]),
    });

    expect(bundle.file.format).toBe("vcf");
    expect(bundle.file.compressed).toBe(true);
    expect(bundle.file.sourceBuild).toBe("GRCh38");
    expect(bundle.file.totalParsedVariants).toBe(401);
    const r0 = bundle.reports.find((r) => r.template.slug === firstTemplate.slug);
    const r1 = bundle.reports.find((r) => r.template.slug === secondTemplate.slug);
    expect(r0?.covered).toBe(true);
    expect(r1?.covered).toBe(true);
  });

  it("supports AncestryDNA, MyHeritage, FamilyTreeDNA, and generic/BOM 23andMe-compatible TSV exports", async () => {
    const fixtures: Array<{ name: string; format: string; text: string }> = [
      {
        name: "ancestry.txt",
        format: "array_ancestry",
        text: [
          "#AncestryDNA raw data download",
          "rsid\tchromosome\tposition\tallele1\tallele2",
          "rs762551\t15\t75041917\tA\tC",
          "rs1801133\t1\t11856378\tG\tA",
        ].join("\n"),
      },
      {
        name: "myheritage.csv",
        format: "array_myheritage",
        text: [
          "##fileformat=MyHeritage",
          '"RSID","CHROMOSOME","POSITION","RESULT"',
          '"rs762551","15","75041917","AC"',
        ].join("\n"),
      },
      {
        name: "ftdna.csv",
        format: "array_ftdna",
        text: [
          "RSID,CHROMOSOME,POSITION,RESULT",
          "rs762551,15,75041917,AA",
        ].join("\n"),
      },
      {
        name: "generic_wgs_export.txt",
        format: "array_23andme",
        text: [
          "\uFEFF# Exported raw genotype table (build 37)",
          "# rsid\tchromosome\tposition\tgenotype",
          "rs762551\t15\t75041917\tAC",
          "rs1801133\t1\t11856378\tAG",
          "rs4680\t22\t19951271\tAA",
        ].join("\n"),
      },
      {
        name: "headerless_tsv.txt",
        format: "array_23andme",
        text: [
          "rs762551\t15\t75041917\tAC",
          "rs1801133\t1\t11856378\tAG",
          "rs4680\t22\t19951271\tAA",
          "rs4988235\t2\t136608646\tCT",
        ].join("\n"),
      },
    ];

    for (const sample of fixtures) {
      const bundle = await analyzeLocalGenome({
        fileName: sample.name,
        bytes: new TextEncoder().encode(sample.text),
      });
      expect(bundle.file.format).toBe(sample.format);
      expect(bundle.file.totalParsedVariants).toBeGreaterThan(0);
      expect(bundle.reportStats.coveredTemplates).toBeGreaterThan(0);
    }
  });

  it("refuses PDFs, empty inputs, genomics index files, and unsupported formats cleanly", async () => {
    await expect(
      analyzeLocalGenome({ fileName: "empty.txt", bytes: new Uint8Array() }),
    ).rejects.toMatchObject({ name: "LocalAnalysisError", code: "invalid_input" });

    await expect(
      analyzeLocalGenome({
        fileName: "report.pdf",
        bytes: new TextEncoder().encode("%PDF-1.7\nnot a raw genome file\n"),
      }),
    ).rejects.toMatchObject({ name: "LocalAnalysisError", code: "pdf_not_data" });

    await expect(
      analyzeLocalGenome({
        fileName: "sample.md.cram.crai",
        bytes: new TextEncoder().encode("0\t10000\t500\t0\t100\t200\n"),
      }),
    ).rejects.toThrow(/index file/i);

    await expect(
      analyzeLocalGenome({
        fileName: "notes.txt",
        bytes: new TextEncoder().encode("hello world\nnot dna data\n"),
      }),
    ).rejects.toThrow(LocalAnalysisError);
  });

  it("has zero node:*, supabase runtime, or server-only imports in its transitive graph", () => {
    const visited = new Set<string>();
    const violations: string[] = [];
    const queue = [path.join(ROOT, "src/lib/local-engine/analyze.ts")];
    const importRe = /(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?["']([^"']+)["']/g;

    while (queue.length > 0) {
      const current = queue.pop()!;
      if (visited.has(current)) continue;
      visited.add(current);
      const source = readFileSync(current, "utf8");
      for (const match of source.matchAll(importRe)) {
        const full = match[0];
        const spec = match[1];
        if (full.startsWith("import type ") || full.startsWith("export type ")) continue;
        if (spec === "server-only" || spec.startsWith("node:") || spec.includes("@supabase/")) {
          violations.push(`${path.relative(ROOT, current)} -> ${spec}`);
          continue;
        }
        if (spec.startsWith(".")) {
          const base = path.resolve(path.dirname(current), spec);
          for (const candidate of [`${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")]) {
            try {
              readFileSync(candidate, "utf8");
              queue.push(candidate);
              break;
            } catch {
              // Ignore non-existent candidate extensions (e.g. .json).
            }
          }
        }
      }
    }

    expect(visited.size).toBeGreaterThan(10);
    expect(violations).toEqual([]);
  });
});
