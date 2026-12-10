// Free-tier Cloudflare Cron Dispatcher for Inherit's scheduled maintenance endpoints.
// Replaces high-frequency Vercel crons (which require Vercel Pro) using Cloudflare
// Workers Cron Triggers (100,000 req/day free). Holds no database credentials and
// exposes no public HTTP surface.

const ROUTES = {
  // Every 5 minutes: drain queued transactional email.
  "*/5 * * * *": ["/api/jobs/mail"],
  // Every 15 minutes: run due retention phases.
  "*/15 * * * *": ["/api/cron/retention"],
  // Daily 06:00 UTC: refresh research templates.
  "0 6 * * *": ["/api/jobs/research-refresh"],
  // Daily 06:30 UTC: refresh variant annotations.
  "30 6 * * *": ["/api/jobs/annotation-refresh"],
};

/**
 * Validates that the configured app origin is a strict HTTPS origin with no path
 * or query suffix, preventing credential forwarding to an unintended host.
 */
export function parseAppOrigin(raw) {
  if (typeof raw !== "string" || !raw) return null;
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" || parsed.pathname !== "/" || parsed.search || parsed.hash) {
    return null;
  }
  return parsed.origin;
}

export async function dispatchCron(cron, env, fetchImpl = fetch) {
  const paths = ROUTES[cron];
  if (!paths) return { dispatched: [], skipped: "unknown_cron" };
  const origin = parseAppOrigin(env?.INHERIT_APP_ORIGIN);
  const secret = typeof env?.CRON_SECRET === "string" ? env.CRON_SECRET : "";
  if (!origin || !secret) return { dispatched: [], skipped: "unconfigured" };

  const dispatched = [];
  for (const routePath of paths) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25_000);
    try {
      const res = await fetchImpl(`${origin}${routePath}`, {
        method: "GET",
        headers: { authorization: `Bearer ${secret}` },
        redirect: "manual",
        signal: controller.signal,
      });
      dispatched.push({ path: routePath, status: res.status });
    } catch {
      dispatched.push({ path: routePath, status: 0 });
    } finally {
      clearTimeout(timer);
    }
  }
  return { dispatched, skipped: null };
}

const cronDispatcher = {
  async scheduled(controller, env, ctx) {
    const work = dispatchCron(controller?.cron, env);
    ctx?.waitUntil?.(work);
    await work;
  },
  // No public HTTP surface.
  async fetch() {
    return new Response(null, { status: 404 });
  },
};

export default cronDispatcher;
