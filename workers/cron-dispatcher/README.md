# Free-Tier Cloudflare Cron Dispatcher

Optional Cloudflare Worker that triggers Inherit's scheduled maintenance routes
using Cloudflare Workers Cron Triggers (free tier: 100,000 requests/day) instead
of Vercel Pro every-minute crons (`vercel.json`).

## Schedules

| Cron (UTC) | Endpoint | Monthly invocations |
| --- | --- | ---: |
| `*/5 * * * *` | `GET /api/jobs/mail` | 8,640 |
| `*/15 * * * *` | `GET /api/cron/retention` | 2,880 |
| `0 6 * * *` | `GET /api/jobs/research-refresh` | 30 |
| `30 6 * * *` | `GET /api/jobs/annotation-refresh` | 30 |

Total: ~11,580 requests/month (vs ~86,460/month with `* * * * *` in `vercel.json`),
running at **\$0/month** on Cloudflare Workers Free and allowing the Next.js app
to run on Vercel Hobby (\$0/month) at early traffic.

## Deploy

```sh
pnpm dlx wrangler secret put CRON_SECRET --config workers/cron-dispatcher/wrangler.json
pnpm dlx wrangler deploy --config workers/cron-dispatcher/wrangler.json
```

Use the exact same `CRON_SECRET` configured in Vercel. Never put `CRON_SECRET` in
`wrangler.json`.
