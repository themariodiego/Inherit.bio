import { describe, expect, it, vi } from "vitest";
import { materializeCanonicalMerge } from "./materialize-canonical";
import {
  CanonicalRegionReadError,
  PREPARED_REGION_MAX_ROWS,
  PREPARED_REGION_MAX_SPAN_BASES,
  intervalOverlaps,
  readCanonicalRegion,
  selectOverlappingRegionBlocks,
} from "./canonical-region-reader";
import type { CanonicalReadSelection } from "./canonical-coordinate-reader";
import type { CanonicalCoordinateEntry } from "./canonical-coordinate-index";
import { attemptId, fixture, jobId, row, sink, values } from "./materialize-canonical.fixtures";
import type { PreparedRangeFetch } from "./storage-reader";

async function setup(
  rows = [row(1), row(1), row(2, "0/0"), row(3, "./."), row(4, "0/1", "AC")],
  build: "GRCh37" | "GRCh38" = "GRCh38",
  reverse = false,
) {
  const f = await fixture(
    rows,
    build,
    reverse ? Buffer.from("chain 1 1 1000 + 0 10 1 1000 - 100 110 1\n10\n") : undefined,
  );
  const out = sink();
  const manifest = await materializeCanonicalMerge(values(f.output), { ...f, ...out, jobId, attemptId });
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
  const check = vi.fn<(selection: CanonicalReadSelection, signal: AbortSignal) => Promise<void>>(async () => {});
  return { ...f, ...out, manifest, fetchRange, check, expected: { binding: f.binding, jobId, attemptId } };
}

describe("canonical region interval helpers", () => {
  it("detects exact, interior, spanning, and disjoint intervals", () => {
    expect(intervalOverlaps(null, { chrom: 1, pos: 10 }, 1, 1, 10)).toBe(false);
    expect(intervalOverlaps({ chrom: 1, pos: 10 }, { chrom: 1, pos: 20 }, 1, 20, 30)).toBe(true);
    expect(intervalOverlaps({ chrom: 1, pos: 10 }, { chrom: 1, pos: 20 }, 1, 21, 30)).toBe(false);
    expect(intervalOverlaps({ chrom: 1, pos: 10 }, { chrom: 1, pos: 20 }, 1, 1, 9)).toBe(false);
    expect(intervalOverlaps({ chrom: 1, pos: 900 }, { chrom: 3, pos: 100 }, 2, 50, 60)).toBe(true);
    expect(intervalOverlaps({ chrom: 2, pos: 1 }, { chrom: 2, pos: 500 }, 1, 1, 500)).toBe(false);
  });

  it("prunes empty and non-overlapping coordinate entries", () => {
    const dummy = {
      version: "prepared-canonical-block-v1" as const,
      compression: "gzip" as const,
      binding: {} as CanonicalCoordinateEntry["descriptor"]["binding"],
      sequence: 0,
      recordCount: 1,
      compressedBytes: 1,
      decodedBytes: 1,
      compressedSha256: "0".repeat(64),
      decodedSha256: "0".repeat(64),
    };
    const key: CanonicalCoordinateEntry["firstKey"] = [0, 1, 1, 1, 1, 1, 2];
    const entries: CanonicalCoordinateEntry[] = [
      { descriptor: { ...dummy, sequence: 0 }, normalizedCount: 10, normalizedFirst: { chrom: 1, pos: 1 }, normalizedLast: { chrom: 1, pos: 100 }, firstKey: key, lastKey: key },
      { descriptor: { ...dummy, sequence: 1 }, normalizedCount: 0, normalizedFirst: null, normalizedLast: null, firstKey: [1, 0, 0, 1, 1, 1, 1], lastKey: [1, 0, 0, 1, 1, 1, 1] },
      { descriptor: { ...dummy, sequence: 2 }, normalizedCount: 10, normalizedFirst: { chrom: 1, pos: 101 }, normalizedLast: { chrom: 1, pos: 200 }, firstKey: key, lastKey: key },
      { descriptor: { ...dummy, sequence: 3 }, normalizedCount: 10, normalizedFirst: { chrom: 1, pos: 201 }, normalizedLast: { chrom: 1, pos: 300 }, firstKey: key, lastKey: key },
    ];
    const selected = selectOverlappingRegionBlocks(entries, 1, 150, 180);
    expect(selected.map((e) => e.descriptor.sequence)).toEqual([2]);
  });
});

describe("readCanonicalRegion", () => {
  it("reads only overlapping blocks, deduplicates VCF observed+variant, and excludes hom-ref and no-calls", async () => {
    const f = await setup([
      row(10), // 0/1 variant (also emits observed) -> included once
      row(10), // duplicate variant at pos 10 -> normalized status = duplicate -> excluded
      row(20, "0/0"), // reference + observed -> excluded
      row(30, "./."), // no-call observed -> excluded
      row(40, "1/1", "G"), // 1/1 variant -> included once
      row(50, "0/1", "T"), // outside [10..40] -> excluded
    ]);

    const result = await readCanonicalRegion(
      { ...f, region: { chrom: 1, start: 10, end: 40 } },
      f,
    );

    expect(result).toEqual({
      truncated: false,
      variants: [
        { rsid: 10, chrom: 1, pos: 10, ref: "A", alt: "C", genotype: "A/C" },
        { rsid: 40, chrom: 1, pos: 40, ref: "A", alt: "G", genotype: "G/G" },
      ],
    });
  });

  it("prunes non-overlapping data blocks in multi-block datasets", async () => {
    // 2,500 VCF rows -> 5,000 events -> multiple 2,000-record canonical blocks.
    const f = await setup(Array.from({ length: 2500 }, (_, i) => row((i + 1) * 10)));
    const result = await readCanonicalRegion(
      { ...f, region: { chrom: 1, start: 24500, end: 24550 } },
      f,
    );

    expect(result.truncated).toBe(false);
    expect(result.variants.map((v) => v.pos)).toEqual([24500, 24510, 24520, 24530, 24540, 24550]);
    // 1 coordinate page + 1 directory + 1 overlapping data block = 3 range fetches (never reads earlier blocks).
    expect(f.fetchRange).toHaveBeenCalledTimes(3);
    const dataRead = f.fetchRange.mock.calls.at(-1)![0];
    expect(dataRead.start).toBeGreaterThan(0);
    // Authority check wraps start, every object read (pre/post), and final release.
    const checkKeys = f.check.mock.calls.map(([sel]) => sel.artifact?.receipt.objectKey ?? null);
    expect(checkKeys[0]).toBeNull();
    expect(checkKeys.at(-1)).toBeNull();
  });

  it("returns lifted GRCh38 reverse-strand coordinates and omits unmapped source positions", async () => {
    const f = await setup([row(1), row(30)], "GRCh37", true);
    const hit = await readCanonicalRegion({ ...f, region: { chrom: 1, start: 895, end: 905 } }, f);
    expect(hit).toEqual({
      truncated: false,
      variants: [{ rsid: 1, chrom: 1, pos: 900, ref: "T", alt: "G", genotype: "G/T" }],
    });
    const miss = await readCanonicalRegion({ ...f, region: { chrom: 1, start: 25, end: 35 } }, f);
    expect(miss).toEqual({ truncated: false, variants: [] });
  });

  it("enforces row limit truncation at custom limit and default 500-row cap", async () => {
    const f = await setup(Array.from({ length: 550 }, (_, i) => row(i + 1)));

    const small = await readCanonicalRegion(
      { ...f, region: { chrom: 1, start: 1, end: 550, limit: 10 } },
      f,
    );
    expect(small.truncated).toBe(true);
    expect(small.variants).toHaveLength(10);
    expect(small.variants[0].pos).toBe(1);
    expect(small.variants[9].pos).toBe(10);

    const exact = await readCanonicalRegion(
      { ...f, region: { chrom: 1, start: 1, end: 10, limit: 10 } },
      f,
    );
    expect(exact.truncated).toBe(false);
    expect(exact.variants).toHaveLength(10);

    const defaultCap = await readCanonicalRegion(
      { ...f, region: { chrom: 1, start: 1, end: 550 } },
      f,
    );
    expect(defaultCap.truncated).toBe(true);
    expect(defaultCap.variants).toHaveLength(PREPARED_REGION_MAX_ROWS);
  });

  it("rejects oversized spans and invalid region bounds before provider I/O", async () => {
    const f = await setup();

    await expect(
      readCanonicalRegion(
        { ...f, region: { chrom: 1, start: 1, end: 1 + PREPARED_REGION_MAX_SPAN_BASES + 1 } },
        f,
      ),
    ).rejects.toMatchObject({ code: "region_too_large" });

    for (const bad of [
      { chrom: 1, start: 20, end: 10 },
      { chrom: 0, start: 1, end: 10 },
      { chrom: 26, start: 1, end: 10 },
      { chrom: 1, start: 1, end: 10, limit: PREPARED_REGION_MAX_ROWS + 1 },
    ]) {
      await expect(readCanonicalRegion({ ...f, region: bad }, f)).rejects.toMatchObject({
        code: "invalid_request",
      });
    }
    expect(f.fetchRange).not.toHaveBeenCalled();
  });

  it.each(["directory", "coordinate", "data"] as const)(
    "fails closed on corrupted %s bytes",
    async (kind) => {
      const f = await setup();
      const key =
        kind === "directory"
          ? f.manifest.directories[0].artifact.receipt.objectKey
          : kind === "coordinate"
            ? f.manifest.coordinatePages[0].artifact.receipt.objectKey
            : [...f.objects.keys()].find(
                (k) =>
                  k !== f.manifest.directories[0].artifact.receipt.objectKey &&
                  k !== f.manifest.coordinatePages[0].artifact.receipt.objectKey,
              )!;
      f.objects.get(key)![0] ^= 1;
      await expect(
        readCanonicalRegion({ ...f, region: { chrom: 1, start: 1, end: 10 } }, f),
      ).rejects.toBeInstanceOf(CanonicalRegionReadError);
    },
  );

  it("suppresses all variants if final authority check fails", async () => {
    const f = await setup();
    let rootChecks = 0;
    f.check.mockImplementation(async (selection) => {
      if (selection.artifact === null && ++rootChecks === 2) throw new Error("revoked");
    });
    await expect(
      readCanonicalRegion({ ...f, region: { chrom: 1, start: 1, end: 10 } }, f),
    ).rejects.toMatchObject({ code: "unavailable" });
    expect(f.fetchRange).toHaveBeenCalledTimes(3);
  });

  it("aborts cleanly when signal fires during final authority check", async () => {
    const f = await setup();
    const entered = Promise.withResolvers<void>();
    const controller = new AbortController();
    let rootChecks = 0;
    f.check.mockImplementation(async (selection) => {
      if (!selection.artifact && ++rootChecks === 2) {
        entered.resolve();
        return new Promise(() => {});
      }
    });
    const pending = readCanonicalRegion(
      { ...f, region: { chrom: 1, start: 1, end: 10 } },
      { ...f, signal: controller.signal },
    );
    await entered.promise;
    controller.abort();
    await expect(pending).rejects.toMatchObject({ code: "aborted" });
  });
});
