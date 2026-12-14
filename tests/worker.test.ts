import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import worker from "../worker/index";
import { parseRange, withRangeSupport } from "../worker/range";
import { isIngestPath } from "../worker/posthog";

const BODY = new Uint8Array(Array.from({ length: 100 }, (_, i) => i));

function asset(): Response {
  return new Response(BODY, {
    status: 200,
    headers: { "Content-Type": "video/mp4", "Content-Length": "100", "Cache-Control": "public, max-age=86400" },
  });
}

/** A Worker's ExecutionContext, keeping what it is asked to wait for. */
function context() {
  const pending: Promise<unknown>[] = [];
  return { pending, waitUntil: (promise: Promise<unknown>) => void pending.push(promise) };
}

function get(range?: string, method = "GET"): Request {
  return new Request("https://heybible.org/video/og.mp4", { method, headers: range ? { Range: range } : {} });
}

describe("parseRange", () => {
  it("reads an explicit range", () => {
    expect(parseRange("bytes=0-1", 100)).toEqual({ start: 0, end: 1 });
  });

  it("reads an open-ended range to the end of the file", () => {
    expect(parseRange("bytes=90-", 100)).toEqual({ start: 90, end: 99 });
  });

  it("reads a suffix range as the last N bytes", () => {
    expect(parseRange("bytes=-10", 100)).toEqual({ start: 90, end: 99 });
    expect(parseRange("bytes=-500", 100)).toEqual({ start: 0, end: 99 });
  });

  it("clamps an end past the file to the last byte", () => {
    expect(parseRange("bytes=50-1000", 100)).toEqual({ start: 50, end: 99 });
  });

  it("flags a start past the end of the file as unsatisfiable", () => {
    expect(parseRange("bytes=100-", 100)).toBe("unsatisfiable");
    expect(parseRange("bytes=-0", 100)).toBe("unsatisfiable");
  });

  it("ignores missing, malformed and multi-range headers", () => {
    expect(parseRange(null, 100)).toBeNull();
    expect(parseRange("bytes=-", 100)).toBeNull();
    expect(parseRange("items=0-1", 100)).toBeNull();
    expect(parseRange("bytes=0-1,5-6", 100)).toBeNull();
    expect(parseRange("bytes=5-1", 100)).toBeNull();
  });
});

describe("withRangeSupport", () => {
  it("answers a range request with 206 and just those bytes", async () => {
    const res = await withRangeSupport(get("bytes=0-1"), asset());
    expect(res.status).toBe(206);
    expect(res.headers.get("Content-Range")).toBe("bytes 0-1/100");
    expect(res.headers.get("Content-Length")).toBe("2");
    expect(res.headers.get("Content-Type")).toBe("video/mp4");
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=86400");
    expect([...new Uint8Array(await res.arrayBuffer())]).toEqual([0, 1]);
  });

  it("sends the whole file, marked as rangeable, when no range is asked for", async () => {
    const res = await withRangeSupport(get(), asset());
    expect(res.status).toBe(200);
    expect(res.headers.get("Accept-Ranges")).toBe("bytes");
    expect((await res.arrayBuffer()).byteLength).toBe(100);
  });

  it("sends the whole file for a header it cannot read", async () => {
    const res = await withRangeSupport(get("bytes=0-1,5-6"), asset());
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Length")).toBe("100");
  });

  it("answers 416 with the file size when the range starts past the end", async () => {
    const res = await withRangeSupport(get("bytes=100-"), asset());
    expect(res.status).toBe(416);
    expect(res.headers.get("Content-Range")).toBe("bytes */100");
  });

  it("answers a HEAD range request with the headers and no body", async () => {
    const res = await withRangeSupport(get("bytes=10-19", "HEAD"), asset());
    expect(res.status).toBe(206);
    expect(res.headers.get("Content-Length")).toBe("10");
    expect((await res.arrayBuffer()).byteLength).toBe(0);
  });

  it("answers a plain HEAD request with the size and no body", async () => {
    const res = await withRangeSupport(get(undefined, "HEAD"), asset());
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Length")).toBe("100");
    expect(res.headers.get("Accept-Ranges")).toBe("bytes");
    expect((await res.arrayBuffer()).byteLength).toBe(0);
  });

  it("passes a missing file through untouched", async () => {
    const res = await withRangeSupport(get("bytes=0-1"), new Response("not found", { status: 404 }));
    expect(res.status).toBe(404);
    expect(res.headers.get("Accept-Ranges")).toBeNull();
  });
});

describe("the site's Worker", () => {
  it("asks the assets for the whole file and cuts the range out itself", async () => {
    let forwarded: Request | undefined;
    const env = {
      ASSETS: {
        fetch: async (request: Request) => {
          forwarded = request;
          return asset();
        },
      },
    };

    const res = await worker.fetch(get("bytes=0-1"), env, context());

    expect(forwarded?.headers.get("Range")).toBeNull();
    expect(forwarded?.url).toBe("https://heybible.org/video/og.mp4");
    expect(res.status).toBe(206);
  });

  it("fetches with GET even for a HEAD request, because a HEAD answer from the assets has no size to cut from", async () => {
    let forwarded: Request | undefined;
    const env = {
      ASSETS: {
        fetch: async (request: Request) => {
          forwarded = request;
          // The asset layer answers HEAD with no body
          return request.method === "HEAD" ? new Response(null, { status: 200 }) : asset();
        },
      },
    };

    const res = await worker.fetch(get("bytes=0-1", "HEAD"), env, context());

    expect(forwarded?.method).toBe("GET");
    expect(res.status).toBe(206);
    expect(res.headers.get("Content-Range")).toBe("bytes 0-1/100");
    expect((await res.arrayBuffer()).byteLength).toBe(0);
  });

  it("is put in front of the videos and the analytics proxy only", () => {
    const config = readFileSync(join(import.meta.dirname, "../wrangler.jsonc"), "utf-8");
    expect(config).toContain('"main": "./worker/index.ts"');
    expect(config).toContain('"binding": "ASSETS"');
    expect(config).toContain('"run_worker_first": ["/video/*", "/ingest/*"]');
  });
});

describe("the PostHog proxy at /ingest", () => {
  const noAssets = {
    ASSETS: {
      fetch: async (): Promise<Response> => {
        throw new Error("an /ingest request must not reach the static assets");
      },
    },
  };

  /** Stands in for fetch, keeping every request the Worker sends on. */
  function upstream(respond: (request: Request) => Response = () => new Response("{}", { status: 200 })) {
    const sent: Request[] = [];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init);
      sent.push(request);
      return respond(request);
    });
    return sent;
  }

  /** Stands in for the Workers runtime's caches.default. */
  function edgeCache(cached: Record<string, Response> = {}) {
    const stored: Record<string, Response> = {};
    vi.stubGlobal("caches", {
      default: {
        match: async (request: Request) => cached[request.url]?.clone(),
        put: async (request: Request, response: Response) => {
          stored[request.url] = response;
        },
      },
    });
    return stored;
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("knows its own paths and no others", () => {
    expect(isIngestPath("/ingest")).toBe(true);
    expect(isIngestPath("/ingest/e/")).toBe(true);
    expect(isIngestPath("/ingest/static/array.js")).toBe(true);
    expect(isIngestPath("/ingestion")).toBe(false);
    expect(isIngestPath("/video/og.mp4")).toBe(false);
    expect(isIngestPath("/blog/ingest/")).toBe(false);
  });

  it("forwards an event to PostHog's US API host without the /ingest prefix, keeping the body and query", async () => {
    const sent = upstream(() => new Response('{"status":1}', { status: 200, headers: { "Content-Type": "application/json" } }));
    const body = JSON.stringify({ event: "$pageview", properties: { $current_url: "https://heybible.org/" } });
    const request = new Request("https://heybible.org/ingest/e/?ip=0&ver=1.460.0", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    });

    const res = await worker.fetch(request, noAssets, context());

    expect(sent).toHaveLength(1);
    expect(sent[0].url).toBe("https://us.i.posthog.com/e/?ip=0&ver=1.460.0");
    expect(sent[0].method).toBe("POST");
    expect(await sent[0].text()).toBe(body);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 1 });
  });

  it("passes on the visitor's address, which PostHog's cookieless hash needs, and drops cookies and other credentials", async () => {
    const sent = upstream();
    const request = new Request("https://heybible.org/ingest/flags/?v=2", {
      method: "POST",
      headers: {
        "CF-Connecting-IP": "203.0.113.7",
        "X-Forwarded-For": "198.51.100.1",
        Cookie: "theme=dark",
        Authorization: "Basic dXNlcjpwYXNz",
        "User-Agent": "Mozilla/5.0 Test",
      },
      body: "{}",
    });

    await worker.fetch(request, noAssets, context());

    const headers = sent[0].headers;
    expect(headers.get("X-Forwarded-For")).toBe("203.0.113.7");
    expect(headers.get("Cookie")).toBeNull();
    expect(headers.get("Authorization")).toBeNull();
    expect(headers.get("User-Agent")).toBe("Mozilla/5.0 Test");
  });

  it("keeps a PostHog key sent as a Bearer token", async () => {
    const sent = upstream();
    const request = new Request("https://heybible.org/ingest/i/v0/e/", {
      method: "POST",
      headers: { Authorization: "Bearer phc_example" },
      body: "{}",
    });

    await worker.fetch(request, noAssets, context());

    expect(sent[0].headers.get("Authorization")).toBe("Bearer phc_example");
  });

  it("fetches the SDK's scripts and remote config from the assets host and caches them at the edge", async () => {
    const sent = upstream(() => new Response("// script", { status: 200, headers: { "Content-Type": "application/javascript" } }));
    const stored = edgeCache();

    for (const path of ["/ingest/static/surveys.js?v=1.460.0", "/ingest/array/phc_example/config.js"]) {
      const ctx = context();
      const res = await worker.fetch(new Request(`https://heybible.org${path}`), noAssets, ctx);
      await Promise.all(ctx.pending);
      expect(res.status).toBe(200);
      expect(await res.text()).toBe("// script");
    }

    expect(sent.map((request) => request.url)).toEqual([
      "https://us-assets.i.posthog.com/static/surveys.js?v=1.460.0",
      "https://us-assets.i.posthog.com/array/phc_example/config.js",
    ]);
    expect(Object.keys(stored)).toEqual([
      "https://heybible.org/ingest/static/surveys.js?v=1.460.0",
      "https://heybible.org/ingest/array/phc_example/config.js",
    ]);
  });

  it("answers a cached script without asking PostHog", async () => {
    const sent = upstream();
    edgeCache({ "https://heybible.org/ingest/static/array.js": new Response("// cached", { status: 200 }) });

    const res = await worker.fetch(new Request("https://heybible.org/ingest/static/array.js"), noAssets, context());

    expect(await res.text()).toBe("// cached");
    expect(sent).toHaveLength(0);
  });

  it("does not cache an error from the assets host", async () => {
    upstream(() => new Response("bad gateway", { status: 502 }));
    const stored = edgeCache();
    const ctx = context();

    const res = await worker.fetch(new Request("https://heybible.org/ingest/static/array.js"), noAssets, ctx);

    expect(res.status).toBe(502);
    expect(ctx.pending).toHaveLength(0);
    expect(stored).toEqual({});
  });
});
