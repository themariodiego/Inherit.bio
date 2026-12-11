// Runtime-agnostic GRCh37 -> GRCh38 point liftover over decoded UCSC chain text.
// Shared by Node (`./liftover.ts`) and browser/desktop (`src/lib/local-engine/`)
// so client bundles pull zero `node:zlib` imports.

import { chromToNumber, type VariantRecord } from "./types";

interface Block {
  tStart: number; // 0-based source start (forward strand)
  tEnd: number; // exclusive
  qChrom: number;
  qStart: number; // 0-based target start, counted along qStrand
  qNeg: boolean; // target block is on the '-' strand
  qSize: number;
}

interface ChainState {
  tChrom: number;
  tPos: number;
  qChrom: number;
  qPos: number;
  qNeg: boolean;
  qSize: number;
}

export type Liftover = (
  chrom: number,
  pos: number,
) => { chrom: number; pos: number; strand: 1 | -1 } | null;

/** Point liftover is sufficient only for literal single-base calls. */
export function liftSingleBaseVariant(record: VariantRecord, lift: Liftover): VariantRecord | null {
  const alleles = record.genotype.split(/[/|]/);
  if (
    !alleles.length ||
    alleles.length > 2 ||
    alleles.some((a) => !/^[ACGT]$/.test(a)) ||
    (record.ref !== null && !/^[ACGT]$/.test(record.ref)) ||
    (record.alt !== null && record.alt.split(",").some((a) => !/^[ACGT]$/.test(a)))
  ) {
    return null;
  }
  const mapped = lift(record.chrom, record.pos);
  if (!mapped) return null;
  const complement: Record<string, string> = { A: "T", T: "A", C: "G", G: "C" };
  const orient = (a: string) => (mapped.strand === -1 ? complement[a] : a);
  return {
    ...record,
    chrom: mapped.chrom,
    pos: mapped.pos,
    ref: record.ref === null ? null : orient(record.ref),
    alt: record.alt === null ? null : record.alt.split(",").map(orient).join(","),
    genotype: alleles.map(orient).sort().join("/"),
  };
}

/**
 * Parses plain-text UCSC chain content and returns a 1-based point mapper.
 */
export function buildLiftoverFromText(text: string): Liftover {
  const byChrom = new Map<number, Block[]>();
  let cur: ChainState | null = null;

  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (trimmed === "") {
      cur = null;
      continue;
    }
    const fields = trimmed.split(/\s+/);
    if (fields[0] === "chain") {
      const tChrom = chromToNumber(fields[2]);
      const qChrom = chromToNumber(fields[7]);
      if (tChrom === null || qChrom === null || fields[4] !== "+") {
        cur = null; // scaffold/patch, or unexpected source strand
        continue;
      }
      cur = {
        tChrom,
        tPos: Number(fields[5]),
        qChrom,
        qPos: Number(fields[10]),
        qNeg: fields[9] === "-",
        qSize: Number(fields[8]),
      };
      continue;
    }
    if (cur === null) continue;
    const size = Number(fields[0]);
    let blocks = byChrom.get(cur.tChrom);
    if (!blocks) {
      blocks = [];
      byChrom.set(cur.tChrom, blocks);
    }
    blocks.push({
      tStart: cur.tPos,
      tEnd: cur.tPos + size,
      qChrom: cur.qChrom,
      qStart: cur.qPos,
      qNeg: cur.qNeg,
      qSize: cur.qSize,
    });
    if (fields.length >= 3) {
      cur.tPos += size + Number(fields[1]);
      cur.qPos += size + Number(fields[2]);
    } else {
      cur = null;
    }
  }

  for (const blocks of byChrom.values()) {
    blocks.sort((a, b) => a.tStart - b.tStart);
  }

  return (chrom, pos) => {
    const blocks = byChrom.get(chrom);
    if (!blocks || blocks.length === 0) return null;
    const p = pos - 1; // 1-based -> 0-based
    let lo = 0;
    let hi = blocks.length - 1;
    let found = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (blocks[mid].tStart <= p) {
        found = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    if (found === -1) return null;
    const b = blocks[found];
    if (p >= b.tEnd) return null;
    const q = b.qStart + (p - b.tStart);
    const forward = b.qNeg ? b.qSize - 1 - q : q;
    return { chrom: b.qChrom, pos: forward + 1, strand: b.qNeg ? -1 : 1 };
  };
}
