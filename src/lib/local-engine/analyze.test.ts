import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import receipt from "../../../data/samples/synthetic-pipeline-grch38.receipt.json";
import { estimateNeanderthal } from "../genome/neanderthal";
import { analyzeLocalGenome, LocalAnalysisError, type LocalAnalysisStage } from "./analyze";
import { LOCAL_PRS_SCORES, LOCAL_REPORT_TEMPLATES } from "./catalog";

const ROOT = process.cwd();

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

  it("streams real 120,073-variant gzipped GRCh38 VCF and matches pipeline receipt exactly", async () => {
    const vcfBytes = new Uint8Array(
      readFileSync(path.join(ROOT, "data/samples/synthetic-pipeline-grch38.vcf.gz")),
    );

    const bundle = await analyzeLocalGenome({
      fileName: "synthetic-pipeline-grch38.vcf.gz",
      bytes: vcfBytes,
    });

    expect(bundle.file.format).toBe("vcf");
    expect(bundle.file.compressed).toBe(true);
    expect(bundle.file.sourceBuild).toBe("GRCh38");
    expect(bundle.file.effectiveBuild).toBe("GRCh38");
    expect(bundle.file.liftoverApplied).toBe(false);
    expect(bundle.file.totalParsedVariants).toBe(receipt.fixture.records);
    expect(bundle.file.totalParsedVariants).toBe(120_073);

    const observedRsids = new Set<number>();
    for (const v of bundle.variants) {
      if (v.rsid !== null) observedRsids.add(v.rsid);
    }
    expect([...observedRsids].sort((a, b) => a - b)).toEqual(receipt.catalogue.includedRsids);
    expect(bundle.reportStats.coveredTemplates).toBeGreaterThan(0);
    expect(bundle.reportStats.notCoveredTemplateVariants).toBeGreaterThan(0);
  });

  it("supports AncestryDNA, MyHeritage, and FamilyTreeDNA local exports", async () => {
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

  it("refuses PDFs, empty inputs, and unsupported formats cleanly", async () => {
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
