# Self-hosting, static site, and desktop release guide

This guide explains how to run the local-first open-source edition of Inherit.bio, deploy `inherit.bio` as a $0/month static site, and publish Windows, macOS, and Linux installers via GitHub Releases.

## 1. Run locally from source

Requirements: Node.js 22+ and `pnpm`.

```sh
pnpm --dir apps/local install --frozen-lockfile --config.strict-dep-builds=false
pnpm --dir apps/local dev
```

Open `http://localhost:1420`. Every DNA file stays inside your browser Web Worker and local IndexedDB.

To build the production static bundle (`~1.5 MB` uncompressed, `~450 KB` gzipped):

```sh
pnpm --dir apps/local build
```

Output lands in `apps/local/dist/`.

## 2. Deploy `inherit.bio` as a $0/month static site

You can host `apps/local/dist/` with zero servers, zero databases, and zero monthly hosting fees on Cloudflare Pages or GitHub Pages:

1. In Cloudflare Dashboard, create a **Pages** project linked to `themariodiego/Inherit.bio`.
2. Set:
   - **Root directory**: `apps/local`
   - **Build command**: `pnpm install --frozen-lockfile --config.strict-dep-builds=false && pnpm run build`
   - **Build output directory**: `dist`
   - **Node version**: `22`
3. Attach your custom domain `inherit.bio` when you are ready to switch from the hosted Next.js service to the zero-server local-first edition.
4. No environment variables, no Supabase keys, no R2 buckets, and no cron jobs are required.

## 3. Publish Windows, macOS, and Linux desktop installers

`.github/workflows/release-desktop.yml` builds native Tauri v2 installers automatically:

- **Windows**: `.msi` and NSIS `.exe`
- **macOS**: Apple Silicon (`aarch64`) and Intel (`x86_64`) `.dmg`
- **Linux**: `.AppImage` and `.deb`
- **Static site archive**: `inherit-local-static-site.tar.gz`

To cut a draft release:

```sh
git tag v0.1.0
git push origin v0.1.0
```

GitHub Actions creates a **draft** GitHub Release with every installer attached. Review the release notes and click **Publish release** when ready.

### Code-signing options

- **$0/year (unsigned):** Works out of the box with zero secrets configured. On macOS, after dragging `Inherit.bio.app` into `/Applications`, run `xattr -cr /Applications/Inherit.bio.app && open /Applications/Inherit.bio.app` once to clear the browser quarantine flag; on Windows, click **More info -> Run anyway** on SmartScreen.
- **Free open-source Windows signing:** After flipping the repository public under GNU AGPL-3.0, you can apply for free open-source Windows code signing and wire the signing step into `release-desktop.yml`.
- **Signed macOS builds ($99/year):** Add `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, `APPLE_ID`, `APPLE_PASSWORD`, and `APPLE_TEAM_ID` to GitHub repository secrets; `release-desktop.yml` passes them automatically to Tauri notarization.

## 4. Checklist before flipping the GitHub repository public

1. Confirm `LICENSE` at the repository root is GNU AGPL-3.0 (already committed).
2. Confirm `pnpm run gate:secrets` passes with 0 findings across tracked files and commit history.
3. Review [docs/dataset-licenses.md](../dataset-licenses.md) and [docs/open-source/local-first-architecture.md](local-first-architecture.md) to verify every bundled dataset attribution remains intact.
4. Keep the educational, non-diagnostic notice visible in the app and README.
5. Once `inherit.bio` points to the static local-first edition, you can cancel paid Supabase, Vercel Pro, and Cloudflare Workers Paid plans and run at $0/month (paying only annual domain renewal).
