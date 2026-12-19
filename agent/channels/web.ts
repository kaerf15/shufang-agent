import { defineChannel, DELETE, GET, POST } from "eve/channels";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bookStats, getBookToc, getBooks } from "../lib/library";
import { addSite, removeSite, searchSites, updateSite } from "../lib/sites";
import { checkSite } from "../lib/sitecheck";
import { APP_CSS, APP_HTML, APP_JS } from "../lib/ui";
import { getJob, startPrefetch, ttsCacheStatus } from "../lib/tts";
import { applyShelfMeta, getShelfMeta, updateShelfMeta } from "../lib/shelfmeta";
import { editBook, isSafeSlug, listOff, shelfOff, shelfOn } from "../lib/manage";
import { mkdirSync, readdirSync, rmSync } from "node:fs";


const MANIFEST = {
  name: "书架",
  short_name: "书架",
  description: "个人书架 · 看书、听书、问 AI",
  lang: "zh-CN",
  dir: "ltr",
  start_url: "/books/agent/",
  scope: "/books/agent/",
  display: "standalone",
  display_override: ["standalone", "minimal-ui"],
  orientation: "portrait",
  background_color: "#f2f2f7",
  theme_color: "#f2f2f7",
  icons: [
    { src: "/books/assets/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
    { src: "/books/assets/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    { src: "/books/assets/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  ],
};

const SW_JS = String.raw`/* 书架 App Service Worker：离线缓存外壳（界面/图标），API 始终走网络 */
const CACHE = 'shudan-shell-v1-20261219t';
const SHELL = [
  '/books/agent/',
  '/books/agent/eve/v1/web/app.css?v=20261219t',
  '/books/agent/eve/v1/web/app.js?v=20261219t',
  '/books/agent/eve/v1/web/manifest.webmanifest',
  '/books/assets/icons/icon-192.png',
  '/books/assets/icons/icon-512.png',
  '/books/assets/icons/apple-touch-icon.png',
  '/books/assets/icons/favicon.png'
];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var u = new URL(req.url);
  if (u.origin !== location.origin) return;
  // 动态接口 / API 不缓存
  if (u.pathname.indexOf('/eve/v1/') >= 0 && u.pathname.indexOf('/eve/v1/web/app') < 0) return;
  if (u.pathname.indexOf('/books/api/') === 0) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(function () { return caches.match('/books/agent/'); }));
    return;
  }
  if (u.pathname.indexOf('/eve/v1/web/app.js') >= 0 || u.pathname.indexOf('/eve/v1/web/app.css') >= 0 || u.pathname.indexOf('/eve/v1/web/manifest') >= 0 || u.pathname.indexOf('/books/assets/icons/') === 0) {
    e.respondWith(caches.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res && res.ok) { var cp = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, cp); }); }
        return res;
      });
    }));
  }
});
`;

function audioExt(mime: string, name: string): string {
  const fromName = (String(name || "").split(".").pop() || "").toLowerCase();
  if (/^(webm|m4a|mp4|ogg|opus|wav|mp3|aac|flac)$/.test(fromName)) return fromName;
  if (fromName === "oga") return "ogg";
  if (mime.includes("webm")) return "webm";
  if (mime.includes("mp4") || mime.includes("m4a") || mime.includes("aac")) return "m4a";
  if (mime.includes("ogg") || mime.includes("opus")) return "ogg";
  if (mime.includes("wav")) return "wav";
  if (mime.includes("mpeg") || mime.includes("mp3")) return "mp3";
  return "webm";
}

function ffmpegConvert(input: string, out: string, args: string[]): Promise<boolean> {
  return new Promise((resolve) => {
    execFile("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", input, ...args, out], { timeout: 90_000 }, (err) => resolve(!err));
  });
}

const HTML_HEADERS = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" };
const TEXT_HEADERS = { "cache-control": "no-store" };

/** 给前端资源加版本戳，避免手机浏览器缓存旧 UI */
function versioned() {
  const v = process.env.APP_VERSION || "20261220g";
  return {
    html: APP_HTML.replace(/app\.css/g, "app.css?v=" + v).replace(/app\.js/g, "app.js?v=" + v),
    css: APP_CSS,
    js: APP_JS,
    v,
  };
}

async function readJson<T>(request: Request): Promise<T> {
  return (await request.json()) as T;
}

/** 严格解析非负整数（拒绝 "1abc" / "1.5" / "0x1" / "+1" 等 parseInt 会宽容接受的值）。 */
function parseStrictIndex(raw: string | null): number {
  if (raw === null || !/^\d+$/.test(raw)) return NaN;
  const n = Number(raw);
  return Number.isSafeInteger(n) ? n : NaN;
}

const VOICE_RE = /^[A-Za-z0-9_-]{1,80}$/;

export default defineChannel({
  routes: [
    // ---------- 页面与静态资源 ----------
    GET("/eve/v1/web/app", async () => new Response(versioned().html, { headers: HTML_HEADERS })),
    GET("/eve/v1/web/app.css", async (request) => { const ver = versioned(); const imm = !!request && typeof request.url === "string" && request.url.indexOf("v=" + ver.v) >= 0; return new Response(ver.css, { headers: { "content-type": "text/css; charset=utf-8", "cache-control": imm ? "public, max-age=31536000, immutable" : "no-cache" } }); }),
    GET("/eve/v1/web/app.js", async (request) => { const ver = versioned(); const imm = !!request && typeof request.url === "string" && request.url.indexOf("v=" + ver.v) >= 0; return new Response(ver.js, { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": imm ? "public, max-age=31536000, immutable" : "no-cache" } }); }),
    GET("/eve/v1/web/health", async () => Response.json({ ok: true, app: "shufang-agent-web", ui: "ios-spa" })),
    GET("/eve/v1/web/manifest.webmanifest", async () => new Response(JSON.stringify(MANIFEST), { headers: { "content-type": "application/manifest+json; charset=utf-8", "cache-control": "no-store" } })),
    GET("/eve/v1/web/sw.js", async () => new Response(SW_JS.replace(/20261219t/g, versioned().v), { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-store", "service-worker-allowed": "/books/agent/" } })),

    // ---------- 旧地址跳转到单页对应标签 ----------
    GET("/shelf", async () => new Response(null, { status: 302, headers: { location: "/books/agent/#shelf" } })),
    GET("/sites", async () => new Response(null, { status: 302, headers: { location: "/books/agent/#sources" } })),

    // ---------- 书架 ----------
    GET("/eve/v1/web/books", async () => {
      const base = getBooks().map((b) => ({
        ...bookStats(b),
        g1: (b as { g1?: string }).g1 || "#8e8e93",
        g2: (b as { g2?: string }).g2 || "#3a3a3c",
      }));
      const books = applyShelfMeta(base);
      return Response.json({ count: books.length, books });
    }),

    // ---------- 阅读器：书籍详情（目录）与单章正文 ----------
    GET("/eve/v1/web/book", async (request) => {
      const slug = new URL(request.url).searchParams.get("slug") || "";
      const b = getBooks().find((x) => x.slug === slug);
      if (!b) return Response.json({ error: "book not found" }, { status: 404 });
      return Response.json({
        ...bookStats(b),
        desc: b.desc || "",
        chips: b.chips || [],
        g1: (b as { g1?: string }).g1 || "#8e8e93",
        g2: (b as { g2?: string }).g2 || "#3a3a3c",
        toc: getBookToc(slug) ?? [],
      });
    }),
    GET("/eve/v1/web/chapter", async (request) => {
      const u = new URL(request.url);
      const slug = u.searchParams.get("slug") || "";
      const i = parseStrictIndex(u.searchParams.get("i"));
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

    // ---------- 编辑书籍（App 内：书名/作者/标签/简介、章节标题/正文、章节排序、封面/插图） ----------
    POST("/eve/v1/web/book/edit", async (request) => {
      try {
        const body = await readJson<{ slug?: string } & Record<string, unknown>>(request);
        if (!body.slug) return Response.json({ error: "缺少书名标识" }, { status: 400 });
        const { slug, ...patch } = body;
        const res = editBook(String(slug), patch as Parameters<typeof editBook>[1]);
        return Response.json(res, { status: res.ok ? 200 : 400 });
      } catch (e) {
        return Response.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 400 });
      }
    }),
    POST("/eve/v1/web/book/art", async (request) => {
      const assets = process.env.ASSETS_DIR || "/srv/shudan-assets";
      try {
        const form = await request.formData();
        const slug = String(form.get("slug") || ""), kind = String(form.get("kind") || "cover"), file = form.get("file");
        const idxRaw = String(form.get("index") ?? "");
        if (!isSafeSlug(slug)) return Response.json({ error: "无效的书名标识" }, { status: 400 });
        const book = getBooks().find((b) => b.slug === slug);
        if (!book) return Response.json({ error: "没有找到这本书" }, { status: 404 });
        if (!file || typeof file === "string") return Response.json({ error: "没有选到图片" }, { status: 400 });
        const mime = String(file.type || "").toLowerCase();
        const ext = mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : (mime.includes("jpeg") || mime.includes("jpg")) ? "jpg" : "";
        if (!ext) return Response.json({ error: "只支持 JPG / PNG / WebP 图片" }, { status: 400 });
        if (file.size > 8 * 1024 * 1024) return Response.json({ error: "图片太大了（最多 8MB）" }, { status: 413 });
        const buf = Buffer.from(await file.arrayBuffer());
        if (kind === "cover") {
          const dir = join(assets, "covers"); mkdirSync(dir, { recursive: true });
          const filename = slug + "." + ext;
          for (const f of readdirSync(dir)) if (f.startsWith(slug + ".") && f !== filename) { try { rmSync(join(dir, f), { force: true }); } catch { /* ignore */ } }
          await writeFile(join(dir, filename), buf);
          const url = "/books/assets/covers/" + filename;
          const res = editBook(slug, { cover: url });
          return Response.json({ ok: res.ok, cover: url, rebuilt: (res as { rebuilt?: boolean }).rebuilt });
        }
        if (kind === "illustration") {
          const index = parseStrictIndex(idxRaw);
          if (!Number.isInteger(index) || index < 0 || index >= book.chapters.length) return Response.json({ error: "章节不存在" }, { status: 400 });
          const dir = join(assets, slug); mkdirSync(dir, { recursive: true });
          const rawStem = String(book.chapters[index].f || "").replace(/\.html?$/i, "");
          const stem = rawStem.replace(/[^A-Za-z0-9_-]/g, "_") || String(index).padStart(4, "0");
          const filename = stem + "-img-" + Date.now().toString(36) + "." + ext;
          await writeFile(join(dir, filename), buf);
          const res = editBook(slug, { chapter: { index, img: filename } });
          return Response.json({ ok: res.ok, image: "/books/assets/" + slug + "/" + filename, rebuilt: (res as { rebuilt?: boolean }).rebuilt });
        }
        return Response.json({ error: "未知的图片类型" }, { status: 400 });
      } catch (e) {
        return Response.json({ error: "图片保存失败，请再试一次" }, { status: 500 });
      }
    }),

    // ---------- 书架自定义布局：置顶 / 分组 ----------
    GET("/eve/v1/web/shelf-meta", async () => Response.json(getShelfMeta())),
    POST("/eve/v1/web/shelf-meta", async (request) => {
      try {
        const b = await readJson<{ action?: string; slug?: string; group?: string }>(request);
        if (!b || typeof b !== "object" || Array.isArray(b)) return Response.json({ error: "参数不对" }, { status: 400 });
        if (!b.action || !["pin", "unpin", "group", "ungroup", "move_top", "move_bottom"].includes(b.action) || !isSafeSlug(b.slug) || (b.group !== undefined && typeof b.group !== "string")) {
          return Response.json({ error: "参数不对" }, { status: 400 });
        }
        return Response.json({ ok: true, meta: updateShelfMeta({ action: b.action as "pin", slug: b.slug, group: b.group }) });
      } catch (e) { return Response.json({ error: "保存没成功" }, { status: 400 }); }
    }),

    // ---------- 书架上下架（用户在 App 里直接操作；权限在服务端 root 进程内） ----------
    GET("/eve/v1/web/books/off", async () => Response.json({ books: listOff() })),
    POST("/eve/v1/web/books/off", async (request) => {
      try {
        const b = await readJson<{ slug?: string }>(request);
        if (!b || typeof b !== "object" || typeof b.slug !== "string" || !b.slug) return Response.json({ error: "缺少书名标识" }, { status: 400 });
        const res = shelfOff(b.slug);
        return Response.json(res, { status: res.ok ? 200 : 404 });
      } catch (e) {
        return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
      }
    }),
    POST("/eve/v1/web/books/on", async (request) => {
      try {
        const b = await readJson<{ slug?: string }>(request);
        if (!b || typeof b !== "object" || typeof b.slug !== "string" || !b.slug) return Response.json({ error: "缺少书名标识" }, { status: 400 });
        const res = shelfOn(b.slug);
        return Response.json(res, { status: res.ok ? 200 : 404 });
      } catch (e) {
        return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
      }
    }),

    // ---------- 书源库（知识库） ----------
    GET("/eve/v1/web/sites", async (request) => {
      const q = new URL(request.url).searchParams.get("q") || "";
      const list = searchSites(q);
      return Response.json({ count: list.length, sites: list });
    }),
    GET("/eve/v1/web/site-check", async (request) => {
      const id = new URL(request.url).searchParams.get("id") || "";
      const result = await checkSite(id);
      if (!result) return Response.json({ error: "没有找到这个书源" }, { status: 404 });
      return Response.json(result);
    }),
    POST("/eve/v1/web/sites", async (request) => {
      try {
        const body = await readJson<{ id?: string; name?: string; url?: string; type?: string; note?: string; tags?: unknown }>(request);
        if (body.id) {
          const site = updateSite(body.id, { name: body.name, url: body.url, type: body.type, note: body.note, tags: body.tags });
          if (!site) return Response.json({ error: "没有找到这个书源" }, { status: 404 });
          return Response.json({ ok: true, site });
        }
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
      if (!isSafeSlug(slug) || !VOICE_RE.test(voice)) return Response.json({ error: "参数不对" }, { status: 400 });
      const book = getBooks().find((b) => b.slug === slug);
      if (!book) return Response.json({ error: "book not found" }, { status: 404 });
      const chapters = book.chapters.map((c, i) => ({ i, ch: (c.f || "").replace(/\.html?$/i, "") || String(i).padStart(4, "0") }));
      return Response.json({ slug, voice, chapters: ttsCacheStatus(slug, voice, chapters) });
    }),
    POST("/eve/v1/web/tts/prefetch", async (request) => {
      try {
        const body = (await readJson<{ slug?: string; chapters?: number[]; voice?: string }>(request));
        if (!body || typeof body.slug !== "string" || !isSafeSlug(body.slug) || !Array.isArray(body.chapters) || typeof body.voice !== "string" || !VOICE_RE.test(body.voice)) {
          return Response.json({ error: "slug, chapters[], voice are required" }, { status: 400 });
        }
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

    // ---------- 语音输入：压缩录音上传 → 服务器 ffmpeg 转码（16k 单声道 Ogg Opus）→ DeepSeek ASR ----------
    POST("/eve/v1/web/asr", async (request) => {
      const key = process.env.DEEPSEEK_API_KEY;
      if (!key) return Response.json({ error: "语音识别暂时用不了，请稍后再试" }, { status: 500 });
      let dir = "";
      try {
        const form = await request.formData();
        const file = form.get("file");
        if (!file || typeof file === "string") return Response.json({ error: "没有收到录音，请再说一次" }, { status: 400 });
        if (file.size > 30 * 1024 * 1024) return Response.json({ error: "录音太长了，请分段说" }, { status: 413 });
        const mime = String(file.type || "").toLowerCase();
        dir = await mkdtemp(join(tmpdir(), "shudan-asr-"));
        const input = join(dir, "in." + audioExt(mime, (file as File).name || "voice.webm"));
        await writeFile(input, Buffer.from(await file.arrayBuffer()));
        let outName = "voice.ogg", outType = "audio/ogg";
        let ok = await ffmpegConvert(input, join(dir, outName), ["-vn", "-ac", "1", "-ar", "16000", "-c:a", "libopus", "-b:a", "24k", "-application", "voip", "-f", "ogg"]);
        if (!ok) {
          outName = "voice.wav"; outType = "audio/wav";
          ok = await ffmpegConvert(input, join(dir, outName), ["-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", "-f", "wav"]);
        }
        if (!ok) return Response.json({ error: "这段录音没听出来，请再说一次" }, { status: 422 });
        const audio = await readFile(join(dir, outName));
        const up = new FormData();
        up.append("file", new Blob([new Uint8Array(audio)], { type: outType }), outName);
        const base = (process.env.DEEPSEEK_API_BASE || "https://api.deepseek.com").replace(/\/+$/, "");
        const r = await fetch(`${base}/v1/tools/asr`, { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: up, signal: AbortSignal.timeout(110_000) });
        const text = await r.text();
        if (!r.ok) return Response.json({ error: "语音识别服务暂时不可用，请稍后再试" }, { status: 502 });
        const data = JSON.parse(text) as { text?: string; duration_ms?: number };
        return Response.json({ text: data.text || "", duration_ms: data.duration_ms || 0 });
      } catch (e) {
        console.error("[asr]", e instanceof Error ? e.message : String(e));
        return Response.json({ error: "语音识别暂时用不了，请稍后再试" }, { status: 500 });
      } finally {
        if (dir) { try { await rm(dir, { recursive: true, force: true }); } catch { /* ignore */ } }
      }
    }),
  ],
});
