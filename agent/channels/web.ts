import { defineChannel, DELETE, GET, POST } from "eve/channels";
import { bookStats, getBooks } from "../lib/library";
import { addSite, removeSite, searchSites } from "../lib/sites";
import { APP_CSS, APP_HTML, APP_JS } from "../lib/ui";
import { getJob, startPrefetch, ttsCacheStatus } from "../lib/tts";

const HTML_HEADERS = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" };
const TEXT_HEADERS = { "cache-control": "no-store" };

/** 给前端资源加版本戳，避免手机浏览器缓存旧 UI */
function versioned() {
  const v = process.env.APP_VERSION || "20261218a";
  return {
    html: APP_HTML.replace(/app\.css/g, "app.css?v=" + v).replace(/app\.js/g, "app.js?v=" + v),
    css: APP_CSS,
    js: APP_JS,
  };
}

async function readJson<T>(request: Request): Promise<T> {
  return (await request.json()) as T;
}

export default defineChannel({
  routes: [
    // ---------- 页面与静态资源 ----------
    GET("/eve/v1/web/app", async () => new Response(versioned().html, { headers: HTML_HEADERS })),
    GET("/eve/v1/web/app.css", async () => new Response(versioned().css, { headers: { "content-type": "text/css; charset=utf-8", ...TEXT_HEADERS } })),
    GET("/eve/v1/web/app.js", async () => new Response(versioned().js, { headers: { "content-type": "text/javascript; charset=utf-8", ...TEXT_HEADERS } })),
    GET("/eve/v1/web/health", async () => Response.json({ ok: true, app: "shufang-agent-web", ui: "ios-spa" })),

    // ---------- 旧地址跳转到单页对应标签 ----------
    GET("/shelf", async () => new Response(null, { status: 302, headers: { location: "/books/agent/#shelf" } })),
    GET("/sites", async () => new Response(null, { status: 302, headers: { location: "/books/agent/#sources" } })),

    // ---------- 书架 ----------
    GET("/eve/v1/web/books", async () => {
      const books = getBooks().map((b) => ({
        ...bookStats(b),
        g1: (b as { g1?: string }).g1 || "#8e8e93",
        g2: (b as { g2?: string }).g2 || "#3a3a3c",
      }));
      return Response.json({ count: books.length, books });
    }),

    // ---------- 阅读器：书籍详情（目录）与单章正文 ----------
    GET("/eve/v1/web/book", async (request) => {
      const slug = new URL(request.url).searchParams.get("slug") || "";
      const b = getBooks().find((x) => x.slug === slug);
      if (!b) return Response.json({ error: "book not found" }, { status: 404 });
      return Response.json({
        ...bookStats(b),
        g1: (b as { g1?: string }).g1 || "#8e8e93",
        g2: (b as { g2?: string }).g2 || "#3a3a3c",
        toc: b.chapters.map((c, i) => ({ i, t: c.t, f: c.f || "" })),
      });
    }),
    GET("/eve/v1/web/chapter", async (request) => {
      const u = new URL(request.url);
      const slug = u.searchParams.get("slug") || "";
      const i = parseInt(u.searchParams.get("i") || "-1", 10);
      const b = getBooks().find((x) => x.slug === slug);
      if (!b) return Response.json({ error: "book not found" }, { status: 404 });
      if (!Number.isInteger(i) || i < 0 || i >= b.chapters.length) return Response.json({ error: "chapter out of range" }, { status: 404 });
      const c = b.chapters[i];
      return Response.json({
        slug,
        book: b.title,
        index: i,
        total: b.chapters.length,
        title: c.t,
        f: c.f || "",
        paragraphs: c.p || [],
        imageUrl: c.img ? `/books/assets/${encodeURIComponent(slug)}/${encodeURIComponent(c.img)}` : "",
      });
    }),

    // ---------- 书源库（知识库） ----------
    GET("/eve/v1/web/sites", async (request) => {
      const q = new URL(request.url).searchParams.get("q") || "";
      const list = searchSites(q);
      return Response.json({ count: list.length, sites: list });
    }),
    POST("/eve/v1/web/sites", async (request) => {
      try {
        const body = await readJson<{ name?: string; url?: string; type?: string; note?: string; tags?: unknown }>(request);
        const site = addSite({ ...body, url: body.url || "" });
        return Response.json({ ok: true, site });
      } catch (e) {
        return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
      }
    }),
    DELETE("/eve/v1/web/sites/:id", async (_request, { params }) => {
      const ok = removeSite(params.id);
      return Response.json({ ok }, { status: ok ? 200 : 404 });
    }),

    // ---------- 听书：缓存状态 / 后台预生成 ----------
    GET("/eve/v1/web/tts/cache", async (request) => {
      const u = new URL(request.url);
      const slug = u.searchParams.get("slug") || "";
      const voice = u.searchParams.get("voice") || "";
      const book = getBooks().find((b) => b.slug === slug);
      if (!book) return Response.json({ error: "book not found" }, { status: 404 });
      const chapters = book.chapters.map((c, i) => ({ i, ch: (c.f || "").replace(/\.html?$/i, "") || String(i).padStart(4, "0") }));
      return Response.json({ slug, voice, chapters: ttsCacheStatus(slug, voice, chapters) });
    }),
    POST("/eve/v1/web/tts/prefetch", async (request) => {
      try {
        const body = (await readJson<{ slug?: string; chapters?: number[]; voice?: string }>(request));
        if (!body.slug || !Array.isArray(body.chapters) || !body.voice) return Response.json({ error: "slug, chapters[], voice are required" }, { status: 400 });
        const res = await startPrefetch(body.slug, body.chapters, body.voice);
        return Response.json(res, { status: res.ok ? 200 : 400 });
      } catch (e) {
        return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
      }
    }),
    GET("/eve/v1/web/tts/job/:id", async (_request, { params }) => {
      const job = getJob(params.id);
      if (!job) return Response.json({ error: "job not found" }, { status: 404 });
      return Response.json(job);
    }),

    // ---------- 语音输入：DeepSeek ASR ----------
    POST("/eve/v1/web/asr", async (request) => {
      const key = process.env.DEEPSEEK_API_KEY;
      if (!key) return Response.json({ error: "DEEPSEEK_API_KEY missing" }, { status: 500 });
      try {
        const form = await request.formData();
        const file = form.get("file");
        if (!file || typeof file === "string") return Response.json({ error: "no audio file" }, { status: 400 });
        const up = new FormData();
        up.append("file", file, "voice.wav");
        const base = (process.env.DEEPSEEK_API_BASE || "https://api.deepseek.com").replace(/\/+$/, "");
        const r = await fetch(`${base}/v1/tools/asr`, {
          method: "POST",
          headers: { Authorization: `Bearer ${key}` },
          body: up,
          signal: AbortSignal.timeout(110_000),
        });
        const text = await r.text();
        if (!r.ok) return Response.json({ error: `DeepSeek ASR HTTP ${r.status}: ${text.slice(0, 200)}` }, { status: 502 });
        const data = JSON.parse(text) as { text?: string; duration_ms?: number };
        return Response.json({ text: data.text || "", duration_ms: data.duration_ms || 0 });
      } catch (e) {
        return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
      }
    }),
  ],
});
