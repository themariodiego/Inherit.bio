import { describe, expect, it, vi } from "vitest";
import cronDispatcher, { dispatchCron, parseAppOrigin } from "./index.mjs";

describe("parseAppOrigin", () => {
  it("accepts a clean https origin and rejects http, paths, or queries", () => {
    expect(parseAppOrigin("https://inherit.bio")).toBe("https://inherit.bio");
    expect(parseAppOrigin("http://inherit.bio")).toBeNull();
    expect(parseAppOrigin("https://inherit.bio/api")).toBeNull();
    expect(parseAppOrigin("https://inherit.bio?x=1")).toBeNull();
    expect(parseAppOrigin("")).toBeNull();
  });
});

const EXAMPLE_TOKEN = "example-cron-token";

describe("dispatchCron", () => {
  it("sends Bearer CRON_SECRET without following redirects to the mapped route", async () => {
    const mockFetch = vi.fn(async () => new Response(null, { status: 200 }));
    const res = await dispatchCron(
      "*/5 * * * *",
      { INHERIT_APP_ORIGIN: "https://inherit.bio", CRON_SECRET: EXAMPLE_TOKEN },
      mockFetch,
    );
    expect(res).toEqual({ dispatched: [{ path: "/api/jobs/mail", status: 200 }], skipped: null });
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://inherit.bio/api/jobs/mail");
    expect(init.method).toBe("GET");
    expect(init.redirect).toBe("manual");
    expect((init.headers as Record<string, string>).authorization).toBe(`Bearer ${EXAMPLE_TOKEN}`);
  });

  it("dispatches retention, research-refresh, and annotation-refresh on their schedules", async () => {
    const mockFetch = vi.fn(async () => new Response(null, { status: 200 }));
    const env = { INHERIT_APP_ORIGIN: "https://inherit.bio", CRON_SECRET: EXAMPLE_TOKEN };
    await expect(dispatchCron("*/15 * * * *", env, mockFetch)).resolves.toEqual({
      dispatched: [{ path: "/api/cron/retention", status: 200 }],
      skipped: null,
    });
    await expect(dispatchCron("0 6 * * *", env, mockFetch)).resolves.toEqual({
      dispatched: [{ path: "/api/jobs/research-refresh", status: 200 }],
      skipped: null,
    });
    await expect(dispatchCron("30 6 * * *", env, mockFetch)).resolves.toEqual({
      dispatched: [{ path: "/api/jobs/annotation-refresh", status: 200 }],
      skipped: null,
    });
  });

  it("skips cleanly when unconfigured or on unknown cron expressions", async () => {
    const mockFetch = vi.fn();
    await expect(dispatchCron("*/5 * * * *", { INHERIT_APP_ORIGIN: "https://inherit.bio" }, mockFetch)).resolves.toEqual({
      dispatched: [],
      skipped: "unconfigured",
    });
    await expect(dispatchCron("0 0 * * *", { INHERIT_APP_ORIGIN: "https://inherit.bio", CRON_SECRET: EXAMPLE_TOKEN }, mockFetch)).resolves.toEqual({
      dispatched: [],
      skipped: "unknown_cron",
    });
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("swallows fetch failures cleanly without throwing unhandled rejections", async () => {
    const mockFetch = vi.fn(async () => { throw new Error("network"); });
    await expect(dispatchCron("*/5 * * * *", { INHERIT_APP_ORIGIN: "https://inherit.bio", CRON_SECRET: EXAMPLE_TOKEN }, mockFetch))
      .resolves.toEqual({ dispatched: [{ path: "/api/jobs/mail", status: 0 }], skipped: null });
  });
});

describe("cronDispatcher fetch handler", () => {
  it("answers every HTTP request with an empty 404", async () => {
    const res = await cronDispatcher.fetch();
    expect(res.status).toBe(404);
    expect(res.body).toBeNull();
  });
});
