import { useEffect, useRef, useState } from "react";
import {
  Activity,
  Bot,
  Compass,
  Database,
  Download,
  ExternalLink,
  FileUp,
  Lock,
  Monitor,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { LocalAnalysisProgress, LocalGenomeBundle } from "@engine/analyze";
import { AncestryView } from "./components/AncestryView";
import { LocalAiView } from "./components/LocalAiView";
import { ReportsView } from "./components/ReportsView";
import { VariantsView } from "./components/VariantsView";
import {
  clearLocalBundle,
  downloadBundleJson,
  loadLocalBundle,
  saveLocalBundle,
} from "./lib/storage";
import type { WorkerRequest, WorkerResponse } from "./worker/analyze.worker";

type ActiveTab = "reports" | "prs" | "ancestry" | "variants" | "ai";

const RELEASES_URL = "https://github.com/themariodiego/Inherit.bio/releases";
const REPO_URL = "https://github.com/themariodiego/Inherit.bio";

export function App() {
  const [bundle, setBundle] = useState<LocalGenomeBundle | null>(null);
  const [tab, setTab] = useState<ActiveTab>("reports");
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState<LocalAnalysisProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const workerRef = useRef<Worker | null>(null);

  useEffect(() => {
    void loadLocalBundle()
      .then((saved) => {
        if (saved) setBundle(saved);
      })
      .catch(() => {
        // IndexedDB may be unavailable in private browsing; keep in-memory state.
      });
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  function runAnalysis(fileName: string, file: Blob) {
    setError(null);
    setProgress({ stage: "sniffing", message: "Starting local Web Worker..." });
    workerRef.current?.terminate();

    const worker = new Worker(new URL("./worker/analyze.worker.ts", import.meta.url), {
      type: "module",
    });
    workerRef.current = worker;

    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const msg = event.data;
      if (msg.type === "progress") {
        setProgress(msg.progress);
      } else if (msg.type === "result") {
        setBundle(msg.bundle);
        setProgress(null);
        setTab("reports");
        void saveLocalBundle(msg.bundle).catch(() => {});
        worker.terminate();
        workerRef.current = null;
      } else if (msg.type === "error") {
        setError(msg.message);
        setProgress(null);
        worker.terminate();
        workerRef.current = null;
      }
    };

    worker.onerror = (ev) => {
      setError(ev.message || "Local Web Worker failed.");
      setProgress(null);
      worker.terminate();
      workerRef.current = null;
    };

    const chainUrl = new URL("./ref/GRCh37_to_GRCh38.chain.gz", window.location.href).href;
    const req: WorkerRequest = { type: "analyze", fileName, file, chainUrl };
    worker.postMessage(req);
  }

  function handleFile(file: File) {
    runAnalysis(file.name, file);
  }

  async function loadDemoGenome() {
    setError(null);
    setProgress({ stage: "sniffing", message: "Loading local synthetic 23andMe sample..." });
    try {
      const sampleUrl = new URL("./ref/synthetic_23andme.txt", window.location.href).href;
      const res = await fetch(sampleUrl);
      if (!res.ok) throw new Error(`Could not load demo sample (${res.status}).`);
      const blob = await res.blob();
      runAnalysis("synthetic_23andme.txt", blob);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load demo genome.");
      setProgress(null);
    }
  }

  async function handleWipe() {
    workerRef.current?.terminate();
    workerRef.current = null;
    setBundle(null);
    setError(null);
    setProgress(null);
    await clearLocalBundle().catch(() => {});
  }

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            I
          </div>
          <div>
            <div className="brand-title">Inherit.bio</div>
            <div className="brand-sub">Open-source local-first DNA explorer (AGPL-3.0)</div>
          </div>
        </div>
        <div className="badge-row">
          <span className="pill pill-teal">
            <Lock size={12} /> 100% on-device · zero uploads
          </span>
          <a className="pill" href={RELEASES_URL} target="_blank" rel="noreferrer">
            <Monitor size={12} /> Windows &amp; macOS apps <ExternalLink size={11} />
          </a>
          <a className="pill" href={REPO_URL} target="_blank" rel="noreferrer">
            Source on GitHub <ExternalLink size={11} />
          </a>
        </div>
      </header>

      <input
        ref={fileInputRef}
        type="file"
        accept=".txt,.csv,.tsv,.vcf,.gz"
        style={{ display: "none" }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFile(f);
          e.target.value = "";
        }}
      />

      {!bundle ? (
        <main className="hero">
          <section className="card">
            <h1 className="hero-title">Explore your DNA privately, completely on your own device.</h1>
            <p className="muted" style={{ margin: 0 }}>
              Drop a raw file from 23andMe, AncestryDNA, MyHeritage, FamilyTreeDNA, or a single-sample VCF/gVCF (.vcf, .vcf.gz, or BGZF WGS .vcf.gz). Parsing, GRCh37-to-GRCh38 liftover, all 162 reports, polygenic scores, ancestry, and haplogroups run locally inside your browser or desktop app. No account, no database, and no DNA ever leaves your computer.
            </p>

            <div
              className={`dropzone${dragging ? " active" : ""}`}
              role="button"
              tabIndex={0}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") fileInputRef.current?.click();
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const f = e.dataTransfer.files?.[0];
                if (f) handleFile(f);
              }}
            >
              <FileUp size={28} style={{ color: "var(--accent)", marginBottom: 8 }} />
              <div style={{ fontWeight: 700, fontSize: 15 }}>
                {progress ? progress.message : "Drop your raw DNA file here, or click to choose"}
              </div>
              <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                Supports .txt, .csv, .tsv, .vcf, and gzip/BGZF .vcf.gz · Verify zero network uploads in DevTools
              </div>
            </div>

            <div className="btn-row">
              <button
                className="btn btn-primary"
                disabled={Boolean(progress)}
                onClick={() => fileInputRef.current?.click()}
              >
                <FileUp size={15} /> Open local DNA file
              </button>
              <button className="btn" disabled={Boolean(progress)} onClick={() => void loadDemoGenome()}>
                <Sparkles size={15} /> Try synthetic 23andMe sample
              </button>
            </div>

            {error && <div className="error-box">{error}</div>}

            <div className="notice">
              <strong>Educational &amp; informational software only.</strong> Inherit.bio is free open-source software (GNU AGPL-3.0). It is not a medical device, does not diagnose disease, and is not medical advice. Confirm any health-related genetic finding with a clinical laboratory and a licensed clinician or genetic counselor.
            </div>
          </section>

          <aside className="report-list">
            <section className="card">
              <h2 style={{ fontSize: 17, marginBottom: 8 }}>Desktop installers (Windows &amp; macOS)</h2>
              <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>
                Prefer an offline desktop app with no browser tab limits? Download the native Tauri installer built directly from this open-source repository.
              </p>
              <div className="btn-row">
                <a className="btn btn-primary" href={RELEASES_URL} target="_blank" rel="noreferrer">
                  <Download size={15} /> Download for Windows (.msi)
                </a>
                <a className="btn" href={RELEASES_URL} target="_blank" rel="noreferrer">
                  <Download size={15} /> Download for macOS (.dmg)
                </a>
              </div>
              <p className="muted" style={{ fontSize: 12, marginBottom: 0, marginTop: 10 }}>
                Linux AppImage and source build instructions are also on{" "}
                <a href={RELEASES_URL} target="_blank" rel="noreferrer">
                  GitHub Releases
                </a>
                . Unsigned macOS builds: run{" "}
                <span className="mono">xattr -cr /Applications/Inherit.bio.app</span> once after installing.
              </p>
            </section>

            <section className="card">
              <h2 style={{ fontSize: 17, marginBottom: 8 }}>What runs locally</h2>
              <ul className="muted" style={{ fontSize: 13, margin: 0, paddingLeft: 18, display: "grid", gap: 6 }}>
                <li>162 evidence-graded reports across 16 categories with PubMed and DOI citations.</li>
                <li>3 PGS Catalog polygenic scores (CAD, LDL cholesterol, type 2 diabetes) with ancestry caveats.</li>
                <li>Seven-region ancestry fit, mtDNA &amp; Y haplogroups, and 3,110-site Neanderthal panel.</li>
                <li>Instant local variant search and optional offline Ollama or BYOK AI chat.</li>
              </ul>
            </section>
          </aside>
        </main>
      ) : (
        <main>
          <section className="stats-grid">
            <div className="stat">
              <div className="stat-label">Loaded file (stored only on this device)</div>
              <div className="stat-value" style={{ fontSize: 16, wordBreak: "break-word" }}>
                {bundle.file.name}
              </div>
              <div className="muted mono" style={{ fontSize: 12, marginTop: 4 }}>
                {bundle.file.format} · {bundle.file.sourceBuild}
                {bundle.file.liftoverApplied ? ` -> ${bundle.file.effectiveBuild}` : ""}
              </div>
            </div>
            <div className="stat">
              <div className="stat-label">Parsed variants</div>
              <div className="stat-value mono">{bundle.file.liftedVariants.toLocaleString()}</div>
              <div className="muted" style={{ fontSize: 12 }}>
                {bundle.file.unmappedVariants > 0
                  ? `${bundle.file.unmappedVariants.toLocaleString()} unmapped during liftover`
                  : "Ready on GRCh38"}
              </div>
            </div>
            <div className="stat">
              <div className="stat-label">Covered reports</div>
              <div className="stat-value mono">
                {bundle.reportStats.coveredTemplates} / {bundle.reportStats.totalTemplates}
              </div>
              <div className="muted" style={{ fontSize: 12 }}>
                {bundle.reportStats.genotypedTemplateVariants} genotyped markers
              </div>
            </div>
            <div className="stat">
              <div className="stat-label">Local actions</div>
              <div className="btn-row" style={{ marginTop: 8 }}>
                <button className="btn" onClick={() => downloadBundleJson(bundle)}>
                  <Download size={14} /> Export JSON
                </button>
                <button className="btn" onClick={() => fileInputRef.current?.click()}>
                  <FileUp size={14} /> Load another
                </button>
                <button className="btn btn-danger" onClick={() => void handleWipe()}>
                  <Trash2 size={14} /> Delete local data
                </button>
              </div>
            </div>
          </section>

          {progress && <div className="notice">{progress.message}</div>}
          {error && <div className="error-box">{error}</div>}

          <nav className="tabs" aria-label="Analysis sections">
            <button
              className={`tab${tab === "reports" ? " active" : ""}`}
              onClick={() => setTab("reports")}
            >
              <ShieldCheck size={15} /> Reports ({bundle.reportStats.coveredTemplates})
            </button>
            <button className={`tab${tab === "prs" ? " active" : ""}`} onClick={() => setTab("prs")}>
              <Activity size={15} /> Polygenic scores ({bundle.prs.length})
            </button>
            <button
              className={`tab${tab === "ancestry" ? " active" : ""}`}
              onClick={() => setTab("ancestry")}
            >
              <Compass size={15} /> Ancestry &amp; lineage
            </button>
            <button
              className={`tab${tab === "variants" ? " active" : ""}`}
              onClick={() => setTab("variants")}
            >
              <Database size={15} /> Variant browser ({bundle.variants.length.toLocaleString()})
            </button>
            <button className={`tab${tab === "ai" ? " active" : ""}`} onClick={() => setTab("ai")}>
              <Bot size={15} /> Local AI (Ollama / BYOK)
            </button>
          </nav>

          {tab === "reports" && <ReportsView reports={bundle.reports} />}

          {tab === "prs" && (
            <div className="report-list">
              {bundle.prs.map((item) => (
                <article className="card" key={item.pgsId}>
                  <div className="report-head">
                    <h3 className="report-title">
                      {item.trait} ({item.name})
                    </h3>
                    <span className="pill pill-teal mono">{item.pgsId}</span>
                  </div>
                  <div className="stats-grid" style={{ marginTop: 12, marginBottom: 12 }}>
                    <div className="stat">
                      <div className="stat-label">Matched score variants</div>
                      <div className="stat-value mono">
                        {item.result.matched} ({(item.result.coverage * 100).toFixed(1)}%)
                      </div>
                    </div>
                    <div className="stat">
                      <div className="stat-label">Raw weighted score</div>
                      <div className="stat-value mono">{item.result.raw.toFixed(4)}</div>
                    </div>
                    <div className="stat">
                      <div className="stat-label">Cohort-reference approximation</div>
                      <div className="stat-value mono">
                        {item.result.percentile !== null
                          ? `${Math.round(item.result.percentile * 100)}th pct`
                          : "Insufficient weight"}
                      </div>
                      {item.result.zscore !== null && (
                        <div className="muted mono" style={{ fontSize: 12 }}>
                          z = {item.result.zscore.toFixed(2)}
                        </div>
                      )}
                    </div>
                  </div>
                  <p className="muted" style={{ fontSize: 13, margin: "0 0 8px" }}>
                    {item.ancestryNote}
                  </p>
                  <div style={{ fontSize: 12 }} className="muted">
                    Source: {item.citation.label}{" "}
                    {item.citation.pmid && (
                      <a
                        href={`https://pubmed.ncbi.nlm.nih.gov/${item.citation.pmid}/`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        PMID {item.citation.pmid} <ExternalLink size={11} />
                      </a>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}

          {tab === "ancestry" && <AncestryView bundle={bundle} />}
          {tab === "variants" && (
            <VariantsView variants={bundle.variants} totalVariants={bundle.file.liftedVariants} />
          )}
          {tab === "ai" && <LocalAiView bundle={bundle} />}

          <div className="notice" style={{ marginTop: 22 }}>
            <strong>Educational reminder:</strong> Results are computed locally on your device for educational use only and do not constitute medical diagnosis or clinical advice.
          </div>
        </main>
      )}

      <footer className="footer">
        <span>Inherit.bio · Licensed under GNU AGPL-3.0 · Runs 100% locally with zero servers.</span>
        <span>
          Data attributions: ClinVar, ClinGen (CC0), CPIC (CC0), gnomAD HGDP+1kGP (CC0), PGS Catalog, Ensembl, Browning et al. 2018 (CC BY 4.0).
        </span>
      </footer>
    </div>
  );
}
