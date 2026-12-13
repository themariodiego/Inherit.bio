import { useMemo, useState } from "react";
import type { VariantRecord } from "@genome/types";

const PAGE_SIZE = 100;

function chromLabel(c: number): string {
  if (c === 23) return "X";
  if (c === 24) return "Y";
  if (c === 25) return "MT";
  return String(c);
}

export function VariantsView({
  variants,
  totalVariants,
}: {
  variants: VariantRecord[];
  totalVariants?: number;
}) {
  const [query, setQuery] = useState("");
  const [chromFilter, setChromFilter] = useState("all");
  const [page, setPage] = useState(0);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rsidMatch = /^rs(\d+)$/.exec(q);
    const rangeMatch = /^(?:chr)?(\d+|x|y|mt):(\d+)-(\d+)$/.exec(q);
    const chromNum = chromFilter === "all" ? null : Number(chromFilter);

    return variants.filter((v) => {
      if (chromNum !== null && v.chrom !== chromNum) return false;
      if (!q) return true;
      if (rsidMatch) return v.rsid === Number(rsidMatch[1]);
      if (rangeMatch) {
        const rawC = rangeMatch[1];
        const targetC = rawC === "x" ? 23 : rawC === "y" ? 24 : rawC === "mt" ? 25 : Number(rawC);
        const start = Number(rangeMatch[2]);
        const end = Number(rangeMatch[3]);
        return v.chrom === targetC && v.pos >= start && v.pos <= end;
      }
      return (
        (v.rsid !== null && `rs${v.rsid}`.includes(q)) ||
        String(v.pos).includes(q) ||
        v.genotype.toLowerCase().includes(q)
      );
    });
  }, [variants, query, chromFilter]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const slice = filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);
  const isCapped = totalVariants !== undefined && totalVariants > variants.length;

  return (
    <div>
      {isCapped && (
        <div className="notice" style={{ marginTop: 0, marginBottom: 14 }}>
          Indexed {variants.length.toLocaleString()} variants (including all report, polygenic score, ancestry, haplogroup, and Neanderthal markers) out of{" "}
          <strong>{totalVariants.toLocaleString()}</strong> parsed variants to keep local browser memory fast.
        </div>
      )}
      <div className="controls">
        <input
          className="input"
          type="search"
          placeholder="Filter by rsID (rs762551), region (1:11850000-11860000), or genotype..."
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(0);
          }}
        />
        <select
          className="select"
          value={chromFilter}
          onChange={(e) => {
            setChromFilter(e.target.value);
            setPage(0);
          }}
          aria-label="Filter by chromosome"
        >
          <option value="all">All chromosomes</option>
          {Array.from({ length: 25 }, (_, i) => i + 1).map((c) => (
            <option key={c} value={String(c)}>
              chr{chromLabel(c)}
            </option>
          ))}
        </select>
        <span className="muted mono" style={{ fontSize: 12 }}>
          {filtered.length.toLocaleString()} matching variants
        </span>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>rsID</th>
              <th>Chromosome</th>
              <th>Position (GRCh38)</th>
              <th>Ref / Alt</th>
              <th>Genotype</th>
            </tr>
          </thead>
          <tbody>
            {slice.map((v, i) => (
              <tr key={`${v.chrom}-${v.pos}-${v.rsid ?? i}`}>
                <td className="mono">{v.rsid !== null ? `rs${v.rsid}` : "—"}</td>
                <td className="mono">chr{chromLabel(v.chrom)}</td>
                <td className="mono">{v.pos.toLocaleString()}</td>
                <td className="mono">{v.ref || v.alt ? `${v.ref ?? "."} / ${v.alt ?? "."}` : "Array"}</td>
                <td className="mono" style={{ fontWeight: 700 }}>{v.genotype}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="btn-row" style={{ justifyContent: "space-between", alignItems: "center" }}>
        <button className="btn" disabled={safePage === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>
          Previous
        </button>
        <span className="muted mono" style={{ fontSize: 12 }}>
          Page {safePage + 1} of {pageCount}
        </span>
        <button
          className="btn"
          disabled={safePage + 1 >= pageCount}
          onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
        >
          Next
        </button>
      </div>
    </div>
  );
}
