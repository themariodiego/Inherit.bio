# Low-Cost Production Operations & Quality Guide · 2026-12-10

Inherit.bio's architecture already avoids the two biggest cloud cost traps of
genomics apps:
1. **AI Copilot costs \$0/user** because users bring their own API key (BYOK) or run a local model.
2. **Cloudflare R2 has \$0 egress fees forever**, which makes the "free export forever" promise financially sustainable even at scale.

However, a direct audit of the live production database (`zuvloczwgrayonqabnss`)
and deployment configuration on 2026-12-10 found **three concrete cost levers**
that keep monthly burn near \$0–\$30/month at early scale and prevent runaway bills
as users grow.

---

## 1. Realistic monthly hosting cost breakdown

| Component | Ultra-lean / Early launch (0–200 users) | Growth (1,000 active users) | What drives the bill |
| --- | --- | --- | --- |
| **Vercel (Next.js app)** | **\$0/mo (Hobby)** if crons move off Vercel, or **\$20/mo (Pro)** with current `vercel.json` | **\$20/mo (Pro)** | `vercel.json` currently schedules `/api/jobs/mail` and `/api/cron/retention` every 1 minute (`* * * * *`), which requires Pro and fires 86,400 serverless calls/month even at 0 traffic. |
| **Supabase (Postgres + Auth + Storage)** | **\$0/mo (Free, 500 MB DB)** or **\$25/mo (Pro, 8 GB DB, no auto-pause)** | **\$25–\$45/mo** (Pro + disk) | **Biggest scaling risk:** live production currently holds `10,331,906` rows in `public.user_variants` for just `83` uploaded files (~125k rows/file). At ~15 MB/file in Postgres + indexes, 500 users = ~7.5 GB! See Lever #3 below. |
| **Cloudflare Workers + R2 (Exports & Prepared Artifacts)** | **\$0/mo** (Free tier: 100k Worker req/day, 10 GB R2, **\$0 egress**) | **\$5/mo** (Workers Paid) + **\$0.015/GB** R2 | R2 has zero egress fees. Watch `workers/prepared-worker`: a `standard-1` container woken every 5 minutes (8,640 starts/mo) burns billable container seconds even when idle. See Lever #2 below. |
| **Resend (Transactional email)** | **\$0/mo** (3,000 emails/mo free) | **\$0–\$20/mo** | Only sends auth, report-ready, deletion, and consent notices. |
| **AI Copilot** | **\$0/mo** | **\$0/mo** | 100% BYOK or local model. |
| **Domain + Delaware LLC** | **~\$35/mo amortized** (~\$300/yr DE franchise tax + ~\$75/yr RA + domain) | **~\$35/mo amortized** | Fixed annual compliance overhead. |
| **Total infrastructure (excl. LLC)** | **\$25–\$45/mo** (or **\$0/mo** on Free tiers) | **\$50–\$90/mo** | Drops dramatically once `user_variants` moves to R2 prepared artifacts. |

---

## 2. The three highest-leverage cost & quality optimizations

### Lever 1 — Stop burning 86,400/month idle Vercel cron invocations
- **Observed today:** `vercel.json` triggers `/api/jobs/mail` and `/api/cron/retention` every minute (`* * * * *`). With 0 users, that is **86,400 Vercel serverless calls + 86,400 Supabase round-trips every month**.
- **Cheapest fix (0 code risk):**
  - Keep `/api/jobs/mail` and `/api/cron/retention` HTTP routes intact, and drive them from a **free Cloudflare Worker Cron Trigger** (100,000 req/day free) at `*/5 * * * *` (mail) and `*/15 * * * *` (retention) — or `*/1 * * * *` if strict 60-second retention SLA is active — sending the existing `Authorization: Bearer $CRON_SECRET` header.
  - That removes the Vercel Pro requirement for cron frequency alone and cuts idle Supabase wakeups by **80–93%**.

### Lever 2 — Don't pay for idle Cloudflare Containers when WGS prep is idle
- **Observed today:** `workers/prepared-worker/wrangler.json` wakes a `standard-1` Cloudflare Container (4 GB RAM, 0.5 vCPU) every 5 minutes (`8,640` cold boots/month) unconditionally (`workers/prepared-worker/src/index.mjs`).
- **Cheapest fix:**
  - Keep `own_preparation_config.enabled = false` and `CLOUDFLARE_DEPLOY_ENABLED` off until you have real WGS (>50 MB VCF) users. Standard consumer array files (23andMe, AncestryDNA, MyHeritage, FTDNA) already process synchronously inside Vercel without touching Cloudflare Containers!
  - When you do turn on hosted WGS preparation, add a lightweight read-only work-pending RPC check in the Worker before calling `container.start()` so idle 5-minute crons cost \$0 instead of booting a 4 GB container.

### Lever 3 — Solve the `user_variants` Postgres scaling cliff + offer Promethease-style ephemeral raw files
- **Observed today:** Live production (`zuvloczwgrayonqabnss`) has `83` `genome_files` and `10,331,906` rows in `public.user_variants` (~124,480 rows per array file). Postgres stores ~100–200 bytes per row including B-tree indexes, meaning **1,000 array uploads ≈ 15–25 GB of Postgres storage** (~$150+/mo on Supabase compute/disk).
- **Same file compressed in Cloudflare R2:** A gzipped prepared binary artifact for a 600k-SNP array is **~1.5 MB** in R2 (`$0.015/GB/mo` = **\$0.02/month for 1,000 users**, with **\$0 egress**).
- **Path already half-built in this repo:** `workers/prepared-artifacts/` and `src/lib/genome/prepared-source/` already implement R2-backed prepared artifacts with byte-range reads. Extending prepared-artifact reads to replace bulk `user_variants` rows for consumer arrays cuts per-user database cost by **~100x** and speeds up report loading.
- **Quality + Liability bonus (Promethease April 2025 pattern):** Offer an optional user toggle *"Delete my original raw DNA file after my reports are built"* — users keep their reports and can still export/delete everything, while you store zero raw DNA blobs long-term (cutting both storage bills and breach liability).

---

## 3. Activating Free Full Account Archive Exports on Cloudflare R2 (`G5.6`)

All database migrations (including Release 5 D-150), chunked archive writers,
cleanup/disposal runners, and `workers/requester-statement-archive/` are already
built and live in production. To activate full free R2 account exports on
Cloudflare R2's free tier (10 GB storage, 1M Class A ops, 10M Class B ops, **\$0 egress**):

1. **Create one private R2 bucket** in the Cloudflare dashboard (e.g. `inherit-exports-production`) with **public access disabled** and **no lifecycle auto-delete rules** (so write-fence tombstone markers are preserved, matching `workers/prepared-artifacts/README.md`).
2. **Create a scoped R2 API token** limited strictly to that single bucket (Object Read & Write).
3. **Bind and deploy `workers/requester-statement-archive/`** against the private bucket (observability off, no public `workers.dev` route), using a dedicated ES256 signing keypair (public JWK in the Worker, private JWK only in the app/worker secret store).
4. **Configure production secrets** in Vercel (`Production` environment) and verify `GET /api/export` + `POST /api/jobs/account-export` on a staging/test account before flipping `approvedAccountArchiveGeneration()` from `null` to `"r2"` in code.
5. **Verify disposal end-to-end:** Trigger an export, delete the test account (exercising Release 5's `20261209100000_account_deletion_retires_exports.sql`), and confirm the disposal runner removes the R2 segments cleanly.
