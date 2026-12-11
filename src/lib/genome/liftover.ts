// GRCh37 -> GRCh38 point liftover from a UCSC-format chain file
// (Ensembl assembly mapping; chromosome names without "chr" prefix).
//
// Chain header: chain score tName tSize tStrand tStart tEnd qName qSize qStrand qStart qEnd id
// where t* is the source assembly (GRCh37) and q* the target (GRCh38).
// Alignment lines: "size dt dq" (last line of a chain is "size" alone).
// All coordinates are 0-based half-open; q coordinates count along qStrand, so
// for '-' chains the forward-strand position is qSize - 1 - qPos.

import { gunzipSync } from "node:zlib";
import { buildLiftoverFromText, liftSingleBaseVariant, type Liftover } from "./liftover-core";

export { buildLiftoverFromText, liftSingleBaseVariant, type Liftover };

/**
 * Parses chain bytes (gzipped or plain text) and returns a point mapper.
 * Input positions are 1-based (VariantRecord.pos); returns 1-based positions,
 * or null when the position falls outside every chain block.
 */
export function buildLiftover(chainBytes: Uint8Array): Liftover {
  const bytes =
    chainBytes[0] === 0x1f && chainBytes[1] === 0x8b
      ? new Uint8Array(gunzipSync(chainBytes))
      : chainBytes;
  return buildLiftoverFromText(new TextDecoder().decode(bytes));
}
