# Local-first open-source architecture and data audit

Inherit.bio ships under GNU AGPL-3.0 (`LICENSE`). This document records the local-first architecture, verified reference-data redistribution status, and measured engine parity for running Inherit.bio completely on a user's device with zero server uploads.

## 1. Architecture boundary

The scientific engine is separated from the multi-tenant cloud stack:

| Module | Role | Runtime dependencies |
| --- | --- | --- |
| `src/lib/genome/parsers/sniff-head.ts` | Format detection (23andMe, AncestryDNA, MyHeritage, FTDNA, VCF/gVCF, PDF refusal) | Pure TypeScript, Web `TextDecoder` |
| `src/lib/genome/liftover-core.ts` | GRCh37 to GRCh38 point liftover over UCSC chain text | Pure TypeScript |
| `src/lib/genome/neanderthal-core.ts` | 3,110-site archaic-allele fraction and 200-resample bootstrap 90% interval | Pure TypeScript |
| `src/lib/local-engine/browser-io.ts` | Streaming gzip decompression (`DecompressionStream`), line reader, Web Crypto SHA-256 | Web standard APIs only |
| `src/lib/local-engine/catalog.ts` | Static imports for all 16 template categories, 3 PGS Catalog scores, and the Neanderthal panel | Bundled JSON, verified by SHA-256 |
| `src/lib/local-engine/analyze.ts` | Single-entry local pipeline (`analyzeLocalGenome`) returning `LocalGenomeBundle` | Zero `node:*`, zero `@supabase/*`, zero `server-only`, zero network calls |

`src/lib/local-engine/analyze.test.ts` enforces the browser-portability invariant by walking the transitive runtime import graph of `src/lib/local-engine/analyze.ts` and failing if any `node:*`, `@supabase/*`, or `server-only` import enters.

## 2. Measured parity on repository fixtures

Verified by `pnpm vitest run src/lib/local-engine/analyze.test.ts`:

- `data/samples/synthetic_23andme.txt` with `data/ref/chain/GRCh37_to_GRCh38.chain.gz`: parses, lifts GRCh37 to GRCh38 via `DecompressionStream`, resolves all 16 template categories, 3 PGS scores, mtDNA and Y haplogroups, 7-region ancestry admixture, and produces bit-for-bit identical Neanderthal output to `src/lib/genome/neanderthal.ts` (~0.7s).
- `data/samples/synthetic-pipeline-grch38.vcf.gz`: streams 120,073 gzipped VCF records and reproduces the exact 73 included catalog rsIDs recorded in `data/samples/synthetic-pipeline-grch38.receipt.json` (~1.3s).
- Consumer formats verified: `array_23andme`, `array_ancestry`, `array_myheritage`, `array_ftdna`, `vcf`, `gvcf`. PDFs are refused with `pdf_not_data`.

## 3. Reference-data redistribution audit (AGPL-3.0 public release check)

Full per-source license citations and access dates live in [docs/dataset-licenses.md](../dataset-licenses.md). Summary of every file bundled by the local-first edition:

| Bundled asset | Size | Upstream license / terms | Public AGPL-3.0 release verdict |
| --- | ---: | --- | --- |
| `data/templates/*.json` (16 categories) | 356 KB | Original Inherit prose + primary PubMed/DOI literature citations + CPIC CC0 1.0 allele definitions | Safe to redistribute with attribution |
| `data/prs/PGS000011.json`, `PGS000115.json`, `PGS004602.json` | 124 KB | EMBL-EBI default open terms (each score's `license_note` verified non-NC) | Safe to redistribute with attribution |
| `data/ref/chain/GRCh37_to_GRCh38.chain.gz` | 285 KB | Ensembl unrestricted/open (EMBL-EBI) | Safe to redistribute with attribution |
| `data/ref/haplogroups/mtdna.json`, `y.json` | 15 KB | MIT-licensed packaging (yhaplo / HaploGrep XML); citation to PhyloTree & ISOGG | Safe to redistribute with attribution (note PhyloTree page carries no explicit license; keep attribution) |
| `data/ref/neanderthal/sites.json` | 141 KB | Browning et al. 2018 Mendeley Data (CC BY 4.0) | Safe to redistribute with CC BY 4.0 credit and modification notice |
| `src/lib/genome/regional-reference-json.ts` (7-region AIMs) | 47 KB | gnomAD HGDP + 1kGP primary allele frequencies (CC0 1.0) | Safe to redistribute with attribution |
| Excluded sources | 0 B | SNPedia (CC BY-NC-SA), PharmGKB (research-only clause), PharmVar (unverified) | Confirmed absent from repository |

## 4. Packaging roadmap

1. **Unit 1 (this document and `src/lib/local-engine/`):** Browser-portable zero-server genomics engine with parity tests.
2. **Unit 2 (`apps/local/`):** Standalone static React + Vite + Web Worker + IndexedDB web app for $0/month static hosting on `inherit.bio` (plus direct client-side BYOK / local Ollama AI chat and download links).
3. **Unit 3 (`apps/local/src-tauri/` + `.github/workflows/release-desktop.yml`):** Tauri v2 native installers for Windows (`.msi`, with an optional Authenticode signing hook), macOS (`.dmg`, with an optional Apple notarization hook), and Linux (`.AppImage`).
