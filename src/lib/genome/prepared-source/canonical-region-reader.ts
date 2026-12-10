import "server-only";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import {
  decodeCanonicalContainerDirectory,
  decodeCanonicalCoordinatePage,
  validateCanonicalMaterializationReceipt,
} from "./canonical-manifest";
import {
  validateCanonicalCoordinateIndex,
  type CanonicalCoordinate,
  type CanonicalCoordinateEntry,
} from "./canonical-coordinate-index";
import { readCanonicalStorageBlock } from "./canonical-storage-reader";
import { readPreparedStorageRange, type PreparedRangeFetch } from "./storage-reader";
import { preparedArtifactObjectIdentity } from "./artifact-identity";
import type { CanonicalContainerDirectory, CanonicalMaterializationReceipt } from "./materialize-canonical";
import type { CanonicalBinding, CanonicalRecord } from "./canonical-schema";
import type { PreparedStoredArtifact } from "./storage-writer";
import type { CanonicalReadSelection } from "./canonical-coordinate-reader";

/** Matches the registered bounds in docs/route-register.json#api.browse-region. */
export const PREPARED_REGION_MAX_SPAN_BASES = 1_000_000;
export const PREPARED_REGION_MAX_ROWS = 500;
const PREPARED_REGION_MAX_RECORD_BYTES = 4_194_304;

const positive = z.number().int().positive().safe();
const regionSchema = z.object({
  chrom: positive.max(25),
  start: positive,
  end: positive,
  limit: positive.max(PREPARED_REGION_MAX_ROWS).optional(),
}).strict().refine(
  (r) => r.end >= r.start && r.end - r.start <= PREPARED_REGION_MAX_SPAN_BASES,
  "Invalid or oversized genomic region",
);

export type PreparedRegionQuery = z.infer<typeof regionSchema>;

export interface PreparedRegionVariant {
  rsid: number | null;
  chrom: number;
  pos: number;
  ref: string | null;
  alt: string | null;
  genotype: string;
}

export class CanonicalRegionReadError extends Error {
  constructor(readonly code: "invalid_request" | "region_too_large" | "integrity_mismatch" | "unavailable" | "too_large" | "aborted") {
    super(code);
    this.name = "CanonicalRegionReadError";
  }
}

function compareCoord(a: CanonicalCoordinate, b: CanonicalCoordinate): number {
  return a.chrom - b.chrom || a.pos - b.pos;
}

/** True when a sorted interval [first, last] overlaps [start, end] on chrom. */
export function intervalOverlaps(
  first: CanonicalCoordinate | null,
  last: CanonicalCoordinate | null,
  chrom: number,
  start: number,
  end: number,
): boolean {
  if (!first || !last) return false;
  return compareCoord(last, { chrom, pos: start }) >= 0
    && compareCoord(first, { chrom, pos: end }) <= 0;
}

/** Selects only canonical blocks whose normalized [first, last] overlaps [chrom:start-end]. */
export function selectOverlappingRegionBlocks(
  entries: readonly CanonicalCoordinateEntry[],
  chrom: number,
  start: number,
  end: number,
): CanonicalCoordinateEntry[] {
  return entries.filter((entry) =>
    entry.normalizedCount > 0
    && intervalOverlaps(entry.normalizedFirst, entry.normalizedLast, chrom, start, end),
  );
}

/**
 * Bounded genomic region reader over an authorized R2 `CanonicalMaterializationReceipt`.
 * Prunes non-overlapping coordinate pages and blocks in O(log N) metadata inspection,
 * fetches only the overlapping compressed block byte ranges, enforces authority checks
 * before/after every provider read, and caps output at `PREPARED_REGION_MAX_ROWS` (500).
 */
export async function readCanonicalRegion(
  request: {
    manifest: CanonicalMaterializationReceipt;
    expected: { binding: CanonicalBinding; jobId: string; attemptId: string };
    region: PreparedRegionQuery;
  },
  options: {
    check: (selection: CanonicalReadSelection, signal: AbortSignal) => Promise<void>;
    fetchRange: PreparedRangeFetch;
    signal?: AbortSignal;
  },
): Promise<{ variants: PreparedRegionVariant[]; truncated: boolean }> {
  const deadline = new AbortController();
  const signal = options.signal ? AbortSignal.any([options.signal, deadline.signal]) : deadline.signal;
  const timer = setTimeout(() => deadline.abort(), 30_000);
  timer.unref();
  const active = () => { if (signal.aborted) throw new CanonicalRegionReadError("aborted"); };

  async function wait<T>(pending: Promise<T>): Promise<T> {
    if (signal.aborted) { void pending.catch(() => {}); active(); }
    let abort = () => {};
    const cancelled = new Promise<never>((_, reject) => {
      abort = () => reject(new CanonicalRegionReadError("aborted"));
      signal.addEventListener("abort", abort, { once: true });
    });
    try {
      const value = await Promise.race([pending, cancelled]);
      active();
      return value;
    } finally {
      signal.removeEventListener("abort", abort);
    }
  }

  try {
    active();
    const rawRegion = request.region;
    if (
      rawRegion && typeof rawRegion === "object"
      && typeof rawRegion.start === "number" && typeof rawRegion.end === "number"
      && rawRegion.end >= rawRegion.start
      && rawRegion.end - rawRegion.start > PREPARED_REGION_MAX_SPAN_BASES
    ) {
      throw new CanonicalRegionReadError("region_too_large");
    }
    const parsedRegion = regionSchema.safeParse(rawRegion);
    if (!parsedRegion.success) throw new CanonicalRegionReadError("invalid_request");
    const { chrom, start, end } = parsedRegion.data;
    const limit = parsedRegion.data.limit ?? PREPARED_REGION_MAX_ROWS;

    const manifest = validateCanonicalMaterializationReceipt(request.manifest, request.expected);

    async function check(artifact: PreparedStoredArtifact | null, currentSignal = signal) {
      active();
      await wait(
        options.check(
          { manifest: structuredClone(manifest), artifact: artifact ? structuredClone(artifact) : null },
          currentSignal,
        ),
      );
      active();
    }

    await check(null);

    const context = {
      binding: manifest.binding,
      jobId: manifest.jobId,
      attemptId: manifest.attemptId,
      firstArtifactSequence: manifest.firstArtifactSequence,
      nextArtifactSequence: manifest.nextArtifactSequence,
      forbiddenArtifacts: [
        ...manifest.directories.map((ref) => ref.artifact),
        ...manifest.coordinatePages.map((ref) => ref.artifact),
      ],
    };

    async function readObject<T>(artifact: PreparedStoredArtifact, decode: (bytes: Uint8Array) => T): Promise<T> {
      return readPreparedStorageRange(
        {
          objectKey: artifact.receipt.objectKey,
          offset: 0,
          length: artifact.receipt.byteCount,
          total: artifact.receipt.byteCount,
        },
        {
          signal,
          fetchRange: (args) => options.fetchRange({ ...args, artifact }),
          check: (current) => check(artifact, current),
          decode: async (bytes) => decode(bytes),
        },
      );
    }

    const variants: PreparedRegionVariant[] = [];
    let truncated = false;
    let totalBytes = 0;
    let directoryCache: { sequence: number; directory: CanonicalContainerDirectory } | undefined;
    const visitedDirectories = new Set<number>();
    const dataIdentities = new Set<string>();

    const matches = (record: CanonicalRecord): record is CanonicalRecord & { normalization: { status: "normalized" } } =>
      record.normalization.status === "normalized"
      && record.event.type === "variant"
      && record.normalization.record.chrom === chrom
      && record.normalization.record.pos >= start
      && record.normalization.record.pos <= end;

    pageLoop: for (const reference of manifest.coordinatePages) {
      const { normalizedFirst, normalizedLast } = reference.envelope;
      if (!intervalOverlaps(normalizedFirst, normalizedLast, chrom, start, end)) continue;

      const page = await readObject(reference.artifact, (bytes) =>
        validateCanonicalCoordinateIndex(decodeCanonicalCoordinatePage(bytes, reference, context), manifest.binding),
      );
      const overlapping = selectOverlappingRegionBlocks(page.entries, chrom, start, end);

      for (const entry of overlapping) {
        const descriptor = entry.descriptor;
        const directoryRef = manifest.directories.find(
          (ref) => descriptor.sequence >= ref.firstBlockSequence && descriptor.sequence <= ref.lastBlockSequence,
        );
        if (!directoryRef) throw new CanonicalRegionReadError("integrity_mismatch");

        if (directoryCache?.sequence !== directoryRef.sequence) {
          const expectedFirstContainerSequence = manifest.directories
            .slice(0, directoryRef.sequence)
            .reduce((acc, ref) => acc + ref.containerCount, 0);
          const directory = await readObject(directoryRef.artifact, (bytes) =>
            decodeCanonicalContainerDirectory(bytes, directoryRef, {
              ...context,
              expectedFirstContainerSequence,
            }),
          );
          if (!visitedDirectories.has(directoryRef.sequence)) {
            for (const container of directory.containers) {
              for (const id of [
                `artifact:${container.artifact.receipt.artifactId}`,
                `object:${preparedArtifactObjectIdentity(container.artifact)}`,
                `key:${container.artifact.receipt.objectKey}`,
                `sequence:${container.artifact.receipt.sequence}`,
              ]) {
                if (dataIdentities.has(id)) throw new CanonicalRegionReadError("integrity_mismatch");
                dataIdentities.add(id);
              }
            }
            visitedDirectories.add(directoryRef.sequence);
          }
          directoryCache = { sequence: directoryRef.sequence, directory };
        }

        const container = directoryCache.directory.containers.find((c) =>
          c.descriptor.blocks.some((b) => b.descriptor.sequence === descriptor.sequence),
        );
        const range = container?.descriptor.blocks.find((b) => b.descriptor.sequence === descriptor.sequence);
        if (!container || !range || !isDeepStrictEqual(range.descriptor, descriptor)) {
          throw new CanonicalRegionReadError("integrity_mismatch");
        }

        const decoded = await readCanonicalStorageBlock(
          {
            objectKey: container.artifact.receipt.objectKey,
            container: container.descriptor,
            blockSequence: descriptor.sequence,
          },
          {
            signal,
            fetchRange: (args) => options.fetchRange({ ...args, artifact: container.artifact }),
            check: (current) => check(container.artifact, current),
          },
        );

        for (const record of decoded.records) {
          if (!matches(record)) continue;
          if (variants.length >= limit) {
            truncated = true;
            break pageLoop;
          }
          const rec = record.normalization.record;
          const item: PreparedRegionVariant = {
            rsid: rec.rsid,
            chrom: rec.chrom,
            pos: rec.pos,
            ref: rec.ref,
            alt: rec.alt,
            genotype: rec.genotype,
          };
          totalBytes += Buffer.byteLength(JSON.stringify(item));
          if (totalBytes > PREPARED_REGION_MAX_RECORD_BYTES) throw new CanonicalRegionReadError("too_large");
          variants.push(item);
        }
      }
    }

    await check(null);
    active();
    return { variants, truncated };
  } catch (error) {
    if (signal.aborted) throw new CanonicalRegionReadError("aborted");
    if (error instanceof CanonicalRegionReadError) throw error;
    throw new CanonicalRegionReadError("unavailable");
  } finally {
    clearTimeout(timer);
    deadline.abort();
  }
}
