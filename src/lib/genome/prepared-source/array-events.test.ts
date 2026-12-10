import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { streamArrayAsPreparedEvents, type ArrayPreparedSummary } from "./array-events";
import { encodePreparedBlock } from "./codec";
import { canonicalizePreparedEvents } from "./canonical";
import { createCanonicalRuns, type CanonicalRunReceipt } from "./canonical-runs";
import { mergeCanonicalRuns } from "./canonical-merge";
import { materializeCanonicalMerge } from "./materialize-canonical";
import { readCanonicalRegion } from "./canonical-region-reader";
import { syntheticSource } from "./fixtures";
import { attemptId, jobId, sink, values } from "./materialize-canonical.fixtures";
import type { CanonicalRecord, CanonicalSummary } from "./canonical-schema";
import type { PreparedMergeSummary } from "./merge";
import type { PreparedEvent } from "./schema";
import type { PreparedRangeFetch } from "./storage-reader";

describe("streamArrayAsPreparedEvents", () => {
  it("streams 23andMe calls, no-calls, unsupported indels, and build headers", async () => {
    const lines = [
      "# rsid\tchromosome\tposition\tgenotype",
      "# build 38",
      "rs100\t1\t1000\tAG\r",
      "rs101\t1\t2000\t--",
      "rs102\t1\t3000\tII",
      "rs103\tMT\t4000\tAA",
    ];
    const events = await Array.fromAsync(streamArrayAsPreparedEvents(values(lines), "array_23andme"));
    const summary = events.at(-1) as ArrayPreparedSummary;
    const body = events.slice(0, -1) as PreparedEvent[];

    expect(summary).toEqual({
      type: "summary",
      build: "GRCh38",
      skipped: 2,
      variantCount: 2,
      referenceCallCount: 0,
      observedCallCount: 1,
      observedCallsValid: true,
    });
    expect(body).toEqual([
      {
        type: "variant",
        line: 3,
        record: { rsid: 100, chrom: 1, pos: 1000, ref: null, alt: null, genotype: "A/G" },
      },
      {
        type: "observed",
        line: 4,
        call: {
          line: 4,
          rsid: 101,
          chrom: 1,
          pos: 2000,
          ref: null,
          alt: null,
          genotype: "--",
          sourceGt: "--",
          filter: null,
          sampleFilter: null,
          genotypeQuality: null,
          depth: null,
          quality: "unknown",
          usable: false,
        },
      },
      {
        type: "variant",
        line: 6,
        record: { rsid: 103, chrom: 25, pos: 4000, ref: null, alt: null, genotype: "A" },
      },
    ]);
  });

  it("handles AncestryDNA 5-column alleles, PAR (25 -> X), MT (26 -> 25), and 00 no-calls", async () => {
    const lines = [
      "rsid\tchromosome\tposition\tallele1\tallele2",
      "rs200\t25\t500\tC\tA",
      "rs201\t26\t600\tG\tG",
      "rs202\t25\t700\t0\t0",
      "rs203\t27\t800\tA\tG",
    ];
    const events = await Array.fromAsync(streamArrayAsPreparedEvents(values(lines), "array_ancestry"));
    const summary = events.at(-1) as ArrayPreparedSummary;
    const body = events.slice(0, -1) as PreparedEvent[];

    expect(summary).toMatchObject({
      build: "GRCh37",
      variantCount: 2,
      observedCallCount: 1,
      skipped: 2,
    });
    expect(body[0]).toMatchObject({
      type: "variant",
      record: { rsid: 200, chrom: 23, pos: 500, genotype: "A/C" },
    });
    expect(body[1]).toMatchObject({
      type: "variant",
      record: { rsid: 201, chrom: 25, pos: 600, genotype: "G" },
    });
    expect(body[2]).toMatchObject({
      type: "observed",
      call: { rsid: 202, chrom: 23, pos: 700, genotype: "--", sourceGt: "00", usable: false },
    });
  });

  it("parses quoted CSV rows for MyHeritage and FTDNA and flags conflicting build headers", async () => {
    const myHeritage = [
      "# reference GRCh37",
      "# also mentions build 38",
      "RSID,CHROMOSOME,POSITION,RESULT",
      '"rs300","2","12345","CT"',
      '"rs301","2","12346","--"',
    ];
    const mhEvents = await Array.fromAsync(streamArrayAsPreparedEvents(values(myHeritage), "array_myheritage"));
    expect(mhEvents.at(-1)).toMatchObject({ build: "unknown", variantCount: 1, observedCallCount: 1, skipped: 1 });
    expect(mhEvents[0]).toMatchObject({
      type: "variant",
      record: { rsid: 300, chrom: 2, pos: 12345, genotype: "C/T" },
    });

    const ftdna = [
      'RSID,CHROMOSOME,POSITION,RESULT',
      '"rs400","X","999","G"',
      '"rs401","X","1000","DD"',
    ];
    const ftEvents = await Array.fromAsync(streamArrayAsPreparedEvents(values(ftdna), "array_ftdna"));
    expect(ftEvents.at(-1)).toMatchObject({ build: "GRCh37", variantCount: 1, observedCallCount: 0, skipped: 1 });
    expect(ftEvents[0]).toMatchObject({
      type: "variant",
      record: { rsid: 400, chrom: 23, pos: 999, genotype: "G" },
    });
  });

  it("streams 2,000 GRCh37 consumer array SNPs end-to-end into compressed R2 canonical containers and region reads", async () => {
    const lines = ["# rsid\tchromosome\tposition\tgenotype", "# build 37"];
    const genotypes = ["AA", "AG", "GG", "CT", "CC", "TT"];
    for (let i = 1; i <= 1995; i++) {
      lines.push(`rs${10000 + i}\t1\t${i * 10}\t${genotypes[i % genotypes.length]}`);
    }
    for (let i = 1996; i <= 2000; i++) {
      lines.push(`rs${10000 + i}\t1\t${i * 10}\t--`);
    }

    const parsed = await Array.fromAsync(streamArrayAsPreparedEvents(values(lines), "array_23andme"));
    const summary = parsed.at(-1) as ArrayPreparedSummary;
    const events = parsed.slice(0, -1) as PreparedEvent[];
    expect(summary).toMatchObject({ build: "GRCh37", variantCount: 1995, observedCallCount: 5, skipped: 5 });

    const source = { ...syntheticSource, sourceBuild: "GRCh37" as const };
    const encoded = await encodePreparedBlock({ source, sequence: 0, events });

    // Prove strong compression efficiency compared to uncompressed columnar JSON / Postgres staging.
    const rawTextBytes = Buffer.byteLength(lines.join("\n"));
    expect(encoded.descriptor.compressedBytes).toBeLessThan(rawTextBytes);
    expect(encoded.descriptor.compressedBytes / events.length).toBeLessThan(20);

    // Lift GRCh37 [1..25000] -> GRCh38 [+1000..+26000] on forward strand.
    const chainBytes = Buffer.from("chain 1 1 50000 + 0 30000 1 50000 + 1000 31000 1\n30000\n");
    const chainSha = createHash("sha256").update(chainBytes).digest("hex");
    const merge: PreparedMergeSummary = {
      type: "merge-summary",
      version: "prepared-merge-v1",
      state: "provisional",
      source,
      inputRunSequences: [0],
      inputBlockCount: 1,
      eventCount: events.length,
      variantCount: summary.variantCount,
      observedCallCount: summary.observedCallCount,
      referenceCallCount: summary.referenceCallCount,
    };

    const canonical = await Array.fromAsync(
      canonicalizePreparedEvents(values<PreparedEvent | PreparedMergeSummary>([...events, merge]), {
        source,
        expectedParserRevision: source.parserRevision,
        maximumUnmappedFraction: 0.05,
        expectedMergeSummary: merge,
        liftover: { chainBytes, sha256: chainSha },
        parserReceipt: {
          version: "prepared-runs-v1",
          state: "provisional",
          source,
          summary,
          runCount: 1,
          eventCount: events.length,
          blockCount: 1,
        },
      }),
    );

    const canonicalSummary = canonical.at(-1) as CanonicalSummary;
    expect(canonicalSummary).toMatchObject({
      variantCount: 1995,
      observedCallCount: 5,
      usableObservedCount: 0,
      unmapped: 0,
    });
    const canonicalRecords = canonical.filter((r): r is CanonicalRecord => r.type === "canonical-record");
    const liftedNoCalls = canonicalRecords.filter((r) => r.event.type === "observed");
    expect(liftedNoCalls).toHaveLength(5);
    expect(liftedNoCalls.every((r) => r.normalization.status === "normalized" && r.normalization.record.genotype === "--")).toBe(true);

    // Materialize into R2 containers and query back with readCanonicalRegion.
    const blocks = new Map<number, Uint8Array>();
    const runs: CanonicalRunReceipt[] = [];
    await createCanonicalRuns(values(canonical), {
      binding: canonicalSummary.binding,
      sink: {
        writeBlock: async (block) => {
          blocks.set(block.descriptor.sequence, block.compressed);
          return block.descriptor;
        },
        writeRun: async (receipt) => {
          runs.push(receipt);
          return receipt;
        },
      },
    });
    const merged = await Array.fromAsync(
      mergeCanonicalRuns(runs, {
        binding: canonicalSummary.binding,
        readBlock: (descriptor) => values([blocks.get(descriptor.sequence)!]),
      }),
    );
    const out = sink();
    const manifest = await materializeCanonicalMerge(values(merged), {
      binding: canonicalSummary.binding,
      canonicalSummary,
      ...out,
      jobId,
      attemptId,
    });
    const fetchRange = vi.fn<PreparedRangeFetch>(async ({ objectKey, start, end }) => {
      const bytes = out.objects.get(objectKey);
      if (!bytes) return new Response(null, { status: 404 });
      return new Response(Buffer.from(bytes.subarray(start, end + 1)), {
        status: 206,
        headers: {
          "content-range": `bytes ${start}-${end}/${bytes.length}`,
          "content-length": String(end - start + 1),
        },
      });
    });

    // Query GRCh38 [20940..21050]: covers source variants 19940, 19950 AND source no-calls 19960..20000.
    // Only the 2 called variants should be returned; the 5 no-calls must stay excluded from browser rows.
    const region = await readCanonicalRegion(
      {
        manifest,
        expected: { binding: canonicalSummary.binding, jobId, attemptId },
        region: { chrom: 1, start: 20940, end: 21050 },
      },
      { check: async () => {}, fetchRange },
    );

    expect(region.truncated).toBe(false);
    expect(region.variants).toEqual([
      { rsid: 11994, chrom: 1, pos: 20940, ref: null, alt: null, genotype: "G/G" },
      { rsid: 11995, chrom: 1, pos: 20950, ref: null, alt: null, genotype: "C/T" },
    ]);
  });
});
