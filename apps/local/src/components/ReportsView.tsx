import { useMemo, useState } from "react";
import { ExternalLink, Search } from "lucide-react";
import { CATEGORY_LABELS, EVIDENCE_LABELS } from "@engine/catalog";
import { reportNameOf, type ResolvedReport } from "@genome/reports";

export function ReportsView({ reports }: { reports: ResolvedReport[] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [onlyCovered, setOnlyCovered] = useState(true);

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of reports) {
      if (onlyCovered && !r.covered) continue;
      counts.set(r.template.category, (counts.get(r.template.category) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [reports, onlyCovered]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return reports.filter((r) => {
      if (onlyCovered && !r.covered) return false;
      if (category !== "all" && r.template.category !== category) return false;
      if (!q) return true;
      const inTitle = r.template.title.toLowerCase().includes(q);
      const inSummary = r.template.summary.toLowerCase().includes(q);
      const inVariant = r.variants.some(
        (v) =>
          v.variant.gene.toLowerCase().includes(q) ||
          `rs${v.variant.rsid}`.includes(q),
      );
      return inTitle || inSummary || inVariant;
    });
  }, [reports, query, category, onlyCovered]);

  return (
    <div>
      <div className="controls">
        <div style={{ position: "relative", flex: 1, minWidth: 240 }}>
          <Search
            size={15}
            style={{ position: "absolute", left: 10, top: 11, color: "var(--ink-muted)" }}
          />
          <input
            className="input"
            style={{ width: "100%", paddingLeft: 32 }}
            type="search"
            placeholder="Search report, gene (e.g. CYP1A2, APOE), or rsID..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <select
          className="select"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          aria-label="Filter by category"
        >
          <option value="all">All categories ({filtered.length})</option>
          {categories.map(([slug, count]) => (
            <option key={slug} value={slug}>
              {CATEGORY_LABELS[slug] ?? slug} ({count})
            </option>
          ))}
        </select>
        <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13 }}>
          <input
            type="checkbox"
            checked={onlyCovered}
            onChange={(e) => setOnlyCovered(e.target.checked)}
          />
          Covered variants only
        </label>
      </div>

      {filtered.length === 0 ? (
        <div className="card muted">
          No reports match the current filter. Uncheck &quot;Covered variants only&quot; to inspect all {reports.length} templates.
        </div>
      ) : (
        <div className="report-list">
          {filtered.map((report) => (
            <article className="report-card" key={report.template.slug}>
              <div className="report-head">
                <h3 className="report-title">{reportNameOf(report.template.title)}</h3>
                <div className="badge-row">
                  <span className="pill">
                    {CATEGORY_LABELS[report.template.category] ?? report.template.category}
                  </span>
                  <span className="pill pill-teal">
                    {EVIDENCE_LABELS[report.template.evidence] ?? report.template.evidence}
                  </span>
                </div>
              </div>
              <p className="muted" style={{ margin: "6px 0 0", fontSize: 14 }}>
                {report.template.summary}
              </p>

              {report.variants.map((item) => (
                <div className="variant-row" key={`${report.template.slug}-${item.variant.rsid}`}>
                  <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 6 }}>
                    <span className="mono" style={{ fontWeight: 600 }}>
                      rs{item.variant.rsid} · {item.variant.gene} (chr{item.variant.chrom}:{item.variant.pos38})
                    </span>
                    <span className="mono" style={{ fontWeight: 700 }}>
                      {item.outcome.status === "genotyped"
                        ? `${item.outcome.genotype}${item.outcome.strandFlipped ? " (strand-aligned)" : ""}`
                        : item.outcome.status === "not-covered"
                          ? "Not covered in your file"
                          : item.outcome.status === "no-call"
                            ? "No-call (--)"
                            : `Unrecognized (${item.outcome.genotype})`}
                    </span>
                  </div>
                  {item.outcome.status === "genotyped" && (
                    <div style={{ marginTop: 4 }}>{item.outcome.interpretation}</div>
                  )}
                </div>
              ))}

              {report.template.citations.length > 0 && (
                <details style={{ marginTop: 10, fontSize: 12 }}>
                  <summary style={{ cursor: "pointer", color: "var(--ink-muted)", fontWeight: 600 }}>
                    Sources ({report.template.citations.length})
                  </summary>
                  <ul style={{ margin: "8px 0 0", paddingLeft: 18 }}>
                    {report.template.citations.map((c, idx) => {
                      const href = c.pmid
                        ? `https://pubmed.ncbi.nlm.nih.gov/${c.pmid}/`
                        : c.doi
                          ? `https://doi.org/${c.doi}`
                          : null;
                      return (
                        <li key={`${report.template.slug}-c-${idx}`} style={{ marginBottom: 4 }}>
                          {c.label}{" "}
                          {href && (
                            <a href={href} target="_blank" rel="noreferrer">
                              {c.pmid ? `PMID ${c.pmid}` : `DOI ${c.doi}`} <ExternalLink size={11} />
                            </a>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </details>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
