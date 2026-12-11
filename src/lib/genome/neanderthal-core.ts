// Runtime-agnostic Neanderthal site estimator (zero node:crypto imports).
// Shared by Node (`./neanderthal.ts`, which verifies SHA-256 synchronously)
// and browser/desktop (`src/lib/local-engine/`, which verifies SHA-256 via
// Web Crypto `crypto.subtle`).

import { NEANDERTHAL_RESAMPLES } from "./neanderthal-panel";

/** One row of `sites.json`: [chrom, pos37, pos38, rsid, archaic, other]. */
export type RawNeanderthalSite = [number, number, number, string, string, string];

export interface NeanderthalSite {
  chrom: number;
  pos38: number;
  rsid: string;
  /** The letter the Altai Neanderthal carries at this site; the reader "matches" when they carry it. */
  archaic: string;
  other: string;
}

export interface NeanderthalResult {
  /** Every site in the panel. */
  panelSites: number;
  /** Sites with a usable biallelic genotype of this site's two letters. */
  coveredSites: number;
  /** Covered sites carrying at least one archaic-derived allele. */
  archaicSites: number;
  /** archaicSites / coveredSites, or null when nothing is covered. */
  estimate: number | null;
  /** The 90% bootstrap interval, or null when it has no width or nothing is covered (G4.4's disjunction). */
  interval: { low: number; high: number } | null;
  resamples: number;
}

export interface NeanderthalCall {
  chrom: number;
  pos: number;
  ref: string | null;
  alt: string | null;
  genotype: string;
  usable: boolean;
}

export function freezeNeanderthalSites(raw: readonly RawNeanderthalSite[]): readonly NeanderthalSite[] {
  return Object.freeze(
    raw.map((site) =>
      Object.freeze({ chrom: site[0], pos38: site[2], rsid: site[3], archaic: site[4], other: site[5] }),
    ),
  );
}

/** Two A/C/G/T letters in a canonical order, or null for anything that is not one diploid call. */
function normalizedDiploid(value: string): string | null {
  if (!/^[ACGT](?:[/|]?[ACGT])$/.test(value)) return null;
  return value.replace(/[/|]/g, "").split("").sort().join("/");
}

/**
 * mulberry32, with a CONSTANT seed. One file must always produce one interval:
 * a clock- or id-derived seed would move a reader's published range between two
 * readings of the same result. The seed is the ASCII of "nean".
 */
const RESAMPLE_SEED = 0x6e65_616e;
function resampleRandom(): () => number {
  let a = RESAMPLE_SEED >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function quantile(ascending: readonly number[], p: number): number {
  const index = Math.round(p * (ascending.length - 1));
  return ascending[Math.min(ascending.length - 1, Math.max(0, index))];
}

/**
 * Pure estimator over a verified `NeanderthalSite[]` panel.
 */
export function estimateNeanderthalWithSites(
  sites: readonly NeanderthalSite[],
  calls: readonly NeanderthalCall[],
  encoding: "vcf-literal" | "array-genotype",
): NeanderthalResult {
  const byPosition = new Map<string, NeanderthalCall[]>();
  for (const row of calls) {
    const key = `${row.chrom}:${row.pos}`;
    const group = byPosition.get(key) ?? [];
    group.push(row);
    byPosition.set(key, group);
  }
  const hits: number[] = [];
  let archaicSites = 0;
  for (const site of sites) {
    const rows = byPosition.get(`${site.chrom}:${site.pos38}`);
    if (!rows || rows.length === 0) continue;
    const genotypes = new Set(rows.map((row) => normalizedDiploid(row.genotype)).filter((value): value is string => value !== null));
    if (genotypes.size !== 1) continue;
    if (rows.some((row) => row.genotype === "--" || row.genotype === "./." || row.genotype === ".")) continue;
    if (rows.some((row) => !row.usable)) continue;
    const genotype = [...genotypes][0];
    const alleles = genotype.split("/");
    if (alleles.some((allele) => allele !== site.archaic && allele !== site.other)) continue;
    if (
      encoding === "vcf-literal" &&
      rows.some(
        (row) =>
          row.ref === null ||
          row.alt === null ||
          !(row.ref === site.archaic || row.ref === site.other) ||
          alleles.some((allele) => allele !== row.ref && !row.alt!.split(",").includes(allele)),
      )
    ) {
      continue;
    }
    const hit = alleles.includes(site.archaic) ? 1 : 0;
    hits.push(hit);
    archaicSites += hit;
  }
  const coveredSites = hits.length;
  if (coveredSites === 0) {
    return {
      panelSites: sites.length,
      coveredSites: 0,
      archaicSites: 0,
      estimate: null,
      interval: null,
      resamples: NEANDERTHAL_RESAMPLES,
    };
  }
  const estimate = archaicSites / coveredSites;
  const random = resampleRandom();
  const means: number[] = [];
  for (let b = 0; b < NEANDERTHAL_RESAMPLES; b++) {
    let sum = 0;
    for (let i = 0; i < coveredSites; i++) sum += hits[Math.floor(random() * coveredSites)];
    means.push(sum / coveredSites);
  }
  means.sort((a, b) => a - b);
  const round = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 1000) / 1000;
  const low = round(quantile(means, 0.05));
  const high = round(quantile(means, 0.95));
  return {
    panelSites: sites.length,
    coveredSites,
    archaicSites,
    estimate,
    interval: high > low ? { low, high } : null,
    resamples: NEANDERTHAL_RESAMPLES,
  };
}
