// Static reference catalog for the local-first Inherit.bio engine.
// Bundles all 16 report template categories, 3 PGS Catalog polygenic scores,
// and the verified 3,110-site Neanderthal panel with zero filesystem or DB calls.

import addictionTemplates from "../../../data/templates/addiction.json";
import aestheticTemplates from "../../../data/templates/aesthetic-cosmetic.json";
import autoimmuneTemplates from "../../../data/templates/autoimmune.json";
import basicTraitsTemplates from "../../../data/templates/basic-traits.json";
import brainHealthTemplates from "../../../data/templates/brain-health.json";
import cancerRiskTemplates from "../../../data/templates/cancer-risk.json";
import environmentalTemplates from "../../../data/templates/environmental-sensitivity.json";
import gastrointestinalTemplates from "../../../data/templates/gastrointestinal.json";
import heartTemplates from "../../../data/templates/heart-cardiovascular.json";
import lifestyleTemplates from "../../../data/templates/lifestyle-wellness.json";
import longevityTemplates from "../../../data/templates/longevity.json";
import medicinesTemplates from "../../../data/templates/medicines.json";
import mentalHealthTemplates from "../../../data/templates/mental-health.json";
import metabolicTemplates from "../../../data/templates/metabolic-obesity.json";
import neurodegenerativeTemplates from "../../../data/templates/neurodegenerative.json";
import reproductiveTemplates from "../../../data/templates/reproductive-family.json";

import neanderthalSitesJson from "../../../data/ref/neanderthal/sites.json";

import {
  CATEGORY_LABELS,
  CATEGORY_TAXONOMY,
  EVIDENCE_LABELS,
  categoryFor,
} from "../genome/categories";
import {
  freezeNeanderthalSites,
  type NeanderthalSite,
  type RawNeanderthalSite,
} from "../genome/neanderthal-core";
import { NEANDERTHAL_PANEL } from "../genome/neanderthal-panel";
import type { PrsScore } from "../genome/prs";
import { ALL_PRS_SCORES } from "../genome/prs-data";
import type { ReportTemplate } from "../genome/reports";
import { sha256Hex } from "./browser-io";

export { CATEGORY_LABELS, CATEGORY_TAXONOMY, EVIDENCE_LABELS, categoryFor };

export const LOCAL_REPORT_TEMPLATES: readonly ReportTemplate[] = [
  ...(addictionTemplates as ReportTemplate[]),
  ...(aestheticTemplates as ReportTemplate[]),
  ...(autoimmuneTemplates as ReportTemplate[]),
  ...(basicTraitsTemplates as ReportTemplate[]),
  ...(brainHealthTemplates as ReportTemplate[]),
  ...(cancerRiskTemplates as ReportTemplate[]),
  ...(environmentalTemplates as ReportTemplate[]),
  ...(gastrointestinalTemplates as ReportTemplate[]),
  ...(heartTemplates as ReportTemplate[]),
  ...(lifestyleTemplates as ReportTemplate[]),
  ...(longevityTemplates as ReportTemplate[]),
  ...(medicinesTemplates as ReportTemplate[]),
  ...(mentalHealthTemplates as ReportTemplate[]),
  ...(metabolicTemplates as ReportTemplate[]),
  ...(neurodegenerativeTemplates as ReportTemplate[]),
  ...(reproductiveTemplates as ReportTemplate[]),
];

export const LOCAL_PRS_SCORES: readonly PrsScore[] = ALL_PRS_SCORES;

interface RawNeanderthalPanel {
  id: string;
  version: string;
  sites: RawNeanderthalSite[];
}

let cachedNeanderthalSites: readonly NeanderthalSite[] | null = null;

/**
 * Verifies the bundled 3,110-site Neanderthal table against NEANDERTHAL_PANEL
 * using Web Crypto SHA-256 and returns the frozen site list.
 */
export async function verifyAndLoadNeanderthalSites(): Promise<readonly NeanderthalSite[]> {
  if (cachedNeanderthalSites) return cachedNeanderthalSites;
  const panel = neanderthalSitesJson as unknown as RawNeanderthalPanel;
  const digest = await sha256Hex(JSON.stringify(panel.sites));
  if (
    panel.id !== NEANDERTHAL_PANEL.id ||
    panel.version !== NEANDERTHAL_PANEL.version ||
    panel.sites.length !== NEANDERTHAL_PANEL.siteCount ||
    digest !== NEANDERTHAL_PANEL.markerSha256
  ) {
    throw new Error("neanderthal_panel_mismatch");
  }
  cachedNeanderthalSites = freezeNeanderthalSites(panel.sites);
  return cachedNeanderthalSites;
}
