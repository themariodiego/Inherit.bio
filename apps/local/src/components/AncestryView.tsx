import type { LocalGenomeBundle } from "@engine/analyze";
import { REGIONAL_POPS, type RegionalPop } from "@genome/regional-admixture";

const REGION_NAMES: Record<RegionalPop, string> = {
  AFR: "African reference group",
  AMR: "Americas reference group",
  CSA: "Central & South Asian reference group",
  EAS: "East Asian reference group",
  EUR: "European reference group",
  MID: "Middle Eastern reference group",
  OCE: "Oceanian reference group",
};

export function AncestryView({ bundle }: { bundle: LocalGenomeBundle }) {
  const { regionalAdmixture, haplogroups, neanderthal } = bundle;

  return (
    <div className="report-list">
      <section className="card">
        <h2>Seven-region ancestry reference fit</h2>
        <p className="muted" style={{ fontSize: 13 }}>
          {regionalAdmixture.note} Markers used: <strong>{regionalAdmixture.markersUsed}</strong>.
        </p>
        {regionalAdmixture.proportions ? (
          <div style={{ display: "grid", gap: 10, marginTop: 14 }}>
            {[...REGIONAL_POPS]
              .sort((a, b) => regionalAdmixture.proportions![b] - regionalAdmixture.proportions![a])
              .map((pop) => {
                const pct = regionalAdmixture.proportions![pop] * 100;
                return (
                  <div key={pop}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                      <span>
                        <strong>{pop}</strong> — {REGION_NAMES[pop]}
                      </span>
                      <span className="mono">{pct.toFixed(1)}%</span>
                    </div>
                    <div className="bar-track">
                      <div className="bar-fill" style={{ width: `${Math.min(100, pct)}%` }} />
                    </div>
                  </div>
                );
              })}
          </div>
        ) : (
          <div className="notice">{regionalAdmixture.note}</div>
        )}
        {regionalAdmixture.reporting.merged && (
          <div className="notice">{regionalAdmixture.reporting.caveat}</div>
        )}
      </section>

      <section className="card">
        <h2>Maternal (mtDNA) and paternal (Y) haplogroups</h2>
        <div className="stats-grid" style={{ marginTop: 12, marginBottom: 0 }}>
          <div className="stat">
            <div className="stat-label">mtDNA haplogroup</div>
            <div className="stat-value mono">{haplogroups.mtDNA.haplogroup ?? "Insufficient"}</div>
            <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>
              Support: {haplogroups.mtDNA.support} ({haplogroups.mtDNA.matched}/{haplogroups.mtDNA.tested} markers)
              {haplogroups.mtDNA.path.length > 0 && (
                <div className="mono" style={{ marginTop: 4 }}>
                  {haplogroups.mtDNA.path.join(" -> ")}
                </div>
              )}
            </div>
          </div>
          <div className="stat">
            <div className="stat-label">Y-chromosome haplogroup</div>
            <div className="stat-value mono">{haplogroups.Y.haplogroup ?? "Insufficient"}</div>
            <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>
              Support: {haplogroups.Y.support} ({haplogroups.Y.matched}/{haplogroups.Y.tested} markers)
              {haplogroups.Y.path.length > 0 && (
                <div className="mono" style={{ marginTop: 4 }}>
                  {haplogroups.Y.path.join(" -> ")}
                </div>
              )}
              {haplogroups.Y.note && <div style={{ marginTop: 4 }}>{haplogroups.Y.note}</div>}
            </div>
          </div>
        </div>
      </section>

      <section className="card">
        <h2>Neanderthal introgressed-site panel</h2>
        <p className="muted" style={{ fontSize: 13 }}>
          Fraction of covered sites in the 3,110-site Browning et al. (2018) Sprime panel where your file carries at least one Altai-Neanderthal-matching allele. This is a panel-site fraction, not a whole-genome ancestry percentage.
        </p>
        <div className="stats-grid" style={{ marginTop: 12, marginBottom: 0 }}>
          <div className="stat">
            <div className="stat-label">Covered panel sites</div>
            <div className="stat-value mono">
              {neanderthal.coveredSites} / {neanderthal.panelSites}
            </div>
          </div>
          <div className="stat">
            <div className="stat-label">Sites with archaic allele</div>
            <div className="stat-value mono">{neanderthal.archaicSites}</div>
          </div>
          <div className="stat">
            <div className="stat-label">Panel fraction (90% bootstrap)</div>
            <div className="stat-value mono">
              {neanderthal.estimate !== null ? `${(neanderthal.estimate * 100).toFixed(1)}%` : "Not covered"}
            </div>
            {neanderthal.interval && (
              <div className="muted mono" style={{ fontSize: 12 }}>
                {(neanderthal.interval.low * 100).toFixed(1)}% to {(neanderthal.interval.high * 100).toFixed(1)}%
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
