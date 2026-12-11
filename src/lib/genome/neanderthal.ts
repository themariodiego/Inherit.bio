import { createHash } from "node:crypto";
import sitesJson from "../../../data/ref/neanderthal/sites.json";
import { NEANDERTHAL_PANEL } from "./neanderthal-panel";
import {
  estimateNeanderthalWithSites,
  freezeNeanderthalSites,
  type NeanderthalCall,
  type NeanderthalResult,
  type NeanderthalSite,
  type RawNeanderthalSite,
} from "./neanderthal-core";

export type { NeanderthalCall, NeanderthalResult, NeanderthalSite };

/**
 * The Neanderthal estimate, defined exactly (brief line 2265, §4.6):
 *
 *   the fraction of COVERED panel sites at which the reader carries at least
 *   one archaic-derived allele,
 *
 * reported with the number of panel sites covered and a 200-resample bootstrap
 * 90% interval. It is NOT a genome-wide ancestry proportion, and the surface
 * says so. The panel is the Sprime calls of Browning et al. 2018 (CC BY 4.0),
 * subset to one site per introgressed segment and lifted to GRCh38; each site
 * carries the Neanderthal-matching letter and the other letter. See
 * `data/ref/neanderthal/PROVENANCE.md`.
 *
 * This module carries the 3,110-site table and is used only on the server
 * (the generation worker) and in build scripts and tests; the copy module and
 * the content schema take the small `NEANDERTHAL_PANEL` constants instead, so
 * no client bundle pulls in the table. Like the sibling admixture estimators
 * it is a pure module, not marked `server-only`.
 */

const PANEL = sitesJson as unknown as { id: string; version: string; sites: RawNeanderthalSite[] };

/** Fail loudly if the loaded table is not the manifest's: the estimate must be the panel it names. */
const MARKER_SHA256 = createHash("sha256").update(JSON.stringify(PANEL.sites)).digest("hex");
if (
  PANEL.id !== NEANDERTHAL_PANEL.id ||
  PANEL.version !== NEANDERTHAL_PANEL.version ||
  PANEL.sites.length !== NEANDERTHAL_PANEL.siteCount ||
  MARKER_SHA256 !== NEANDERTHAL_PANEL.markerSha256
) {
  throw new Error("neanderthal_panel_mismatch");
}

export const NEANDERTHAL_SITES: readonly NeanderthalSite[] = freezeNeanderthalSites(PANEL.sites);

/** The panel positions a reader's calls are read at, for the generation RPC's locus request. */
export function neanderthalLoci(): { chrom: number; pos: number }[] {
  return NEANDERTHAL_SITES.map((site) => ({ chrom: site.chrom, pos: site.pos38 }));
}

/**
 * Resolve one reader's calls against the panel and estimate. A site is covered
 * when exactly one usable diploid genotype is present and both of its letters
 * are this site's archaic/other pair; a third allele, a no-call, a filtered
 * call or disagreeing rows leave it uncovered, exactly as the AIMs reader
 * treats such a position. Nothing is imputed: an absent row is uncovered, never
 * read as carrying the ancestral letter.
 */
export function estimateNeanderthal(
  calls: readonly NeanderthalCall[],
  encoding: "vcf-literal" | "array-genotype",
): NeanderthalResult {
  return estimateNeanderthalWithSites(NEANDERTHAL_SITES, calls, encoding);
}
