// Format detection from the first bytes of an uploaded raw genome file.

import { gunzipSync, constants as zlibConstants } from "node:zlib";
import {
  narrow,
  sniffHead,
  sniffHeadV2,
  type SniffResult,
  type SniffV2Kind,
  type SniffV2Result,
} from "./sniff-head";

export { narrow, sniffHead, sniffHeadV2, type SniffResult, type SniffV2Kind, type SniffV2Result };

function decompressHead(bytes: Uint8Array): Uint8Array | null {
  try {
    // Z_SYNC_FLUSH tolerates a truncated trailing member, returning
    // whatever decompressed so far.
    return gunzipSync(bytes, { finishFlush: zlibConstants.Z_SYNC_FLUSH });
  } catch {
    return null;
  }
}

function isGzip(bytes: Uint8Array): boolean {
  return bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
}

/**
 * Detect the file format from the first bytes of a file (a few KB is enough).
 * Handles gzip/bgzf-compressed input by decompressing what it can of the
 * leading member before inspecting the content. Node-only (zlib); browsers
 * use sniffFileV2 from ./sniff-browser, which shares sniffHeadV2 below.
 *
 * Detection order (brief line 2178): BAM/CRAM magic → `%PDF-` → a VCF
 * header, counting the sample columns after `#CHROM` → the four vendor
 * array headers → the laboratory-table header rule → null.
 */
export function sniffV2(bytes: Uint8Array): SniffV2Result {
  const compressed = isGzip(bytes);
  let head = bytes;
  if (compressed) {
    const decompressed = decompressHead(bytes);
    if (!decompressed) return { kind: null, compressed, sampleCount: null, sampleNames: [] };
    head = decompressed;
  }
  return sniffHeadV2(head, compressed);
}

/**
 * The original signature, kept as a thin wrapper over `sniffV2`: a
 * multi-sample VCF still reads as `vcf` here (the subject path's structural
 * validator, not the sniffer, rejects it), and a table or a PDF reads as
 * null, exactly as before.
 */
export function sniff(bytes: Uint8Array): SniffResult {
  return narrow(sniffV2(bytes));
}
