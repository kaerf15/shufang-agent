// 后端收尾回归：read_chapters 批量读章、site-check 体检（离线 stub）、readBookFile 与 toc 缓存隔离。
import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { registerTsExtensionless } from "./ts-loader.mjs";

const root = mkdtempSync(join(tmpdir(), "shufang-backend-final-"));
const booksDir = join(root, "books");
const offDir = join(root, "books_off");
const trashDir = join(root, "books_trash");
const histDir = join(root, "books_history");
const assetsDir = join(root, "assets");
const cacheDir = join(root, "tts-cache");
const metaFile = join(root, "shelf-meta.json");
const sitesFile = join(root, "sites.json");
process.env.BOOKS_DIR = booksDir;
process.env.BOOKS_OFF_DIR = offDir;
process.env.BOOKS_TRASH_DIR = trashDir;
process.env.BOOKS_HIST_DIR = histDir;
process.env.BOOKS_SRC = join(root, "src-no-build");
process.env.TTS_WEBROOT_SCRIPT = join(root, "missing-build-script.mjs");
process.env.ASSETS_DIR = assetsDir;
process.env.SHUDAN_ASSETS_DIR = assetsDir;
process.env.TTS_CACHE_DIR = cacheDir;
process.env.SHELF_META_FILE = metaFile;
process.env.SITES_FILE = sitesFile;
process.env.CATALOG_PATH = join(root, "catalog.json");
process.env.EVE_AUDIT_LOG = join(root, "audit.log");

registerTsExtensionless();
const library = await import("../agent/lib/library.ts");
const manage = await import("../agent/lib/manage.ts");
const sites = await import("../agent/lib/sites.ts");
const sitecheck = await import("../agent/lib/sitecheck.ts");
const readChapters = (await import("../agent/tools/read_chapters.ts")).default;
const web = await import("../agent/channels/web.ts");

function book(slug, title, chapters) {
  return {
    slug,
    title,
    author: "测试作者",
    chapters: chapters || [
      { f: "0000.html", t: "第一章 开端", p: ["甲段一。", "甲段二。"] },
      { f: "0001.html", t: "第二章 月夜", p: ["乙段一。"] },
      { f: "0002.html", t: "第三章 收束", p: ["丙段一。"] },
    ],
  };
}
function put(dir, filename, value) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, filename), typeof value === "string" ? value : JSON.stringify(value), "utf8");
}
function route(method, path) {
  const r = web.default.routes.find((x) => x.method === method && x.path === path);
  assert.ok(r, `route ${method} ${path} exists`);
  return r.handler;
}

beforeEach(() => {
  for (const d of [booksDir, offDir, trashDir, histDir, assetsDir, cacheDir]) rmSync(d, { recursive: true, force: true });
  for (const f of [metaFile, sitesFile]) rmSync(f, { force: true });
  mkdirSync(booksDir, { recursive: true });
  put(booksDir, "a.json", book("a", "月夜书"));
  manage.invalidateBookFileCache();
  library.resetLibraryCache();
});
after(() => rmSync(root, { recursive: true, force: true }));

// ---------------- read_chapters ----------------

test("read_chapters: 描述强调批量优先，一次读取多章并保持入参顺序", async () => {
  assert.match(readChapters.description, /一次读多章/);
  assert.match(readChapters.description, /优先.*read_chapter/);
  const res = await readChapters.execute({ slug: "a", indices: [2, 0] });
  assert.equal(res.slug, "a");
  assert.equal(res.title, "月夜书");
  assert.equal(res.total, 3);
  assert.equal(res.chapters.length, 2);
  assert.deepEqual(res.chapters.map((c) => c.index), [2, 0]);
  assert.equal(res.chapters[0].chapterTitle, "第三章 收束");
  assert.equal(res.chapters[0].text, "丙段一。");
  assert.equal(res.chapters[0].chars, "丙段一。".length);
  assert.equal(res.chapters[0].truncated, false);
  assert.equal(res.chapters[0].error, undefined);
  assert.equal(res.chapters[1].chapterTitle, "第一章 开端");
  assert.equal(res.chapters[1].text, "甲段一。\n甲段二。");
  assert.equal(res.chapters[1].totalParagraphs, 2);
  assert.equal(res.chapters[1].truncated, false);
});

test("read_chapters: 单章越界/非法索引返回 error 不影响其它章，未知书也不崩", async () => {
  const res = await readChapters.execute({ slug: "a", indices: [0, 99, -1, 1.5] });
  assert.equal(res.total, 3);
  assert.equal(res.chapters[0].text, "甲段一。\n甲段二。");
  assert.equal(res.chapters[0].error, undefined);
  for (const i of [1, 2, 3]) {
    assert.ok(res.chapters[i].error, `chapters[${i}] 应带 error`);
    assert.equal(res.chapters[i].text, undefined);
    assert.equal(res.chapters[i].chars, 0);
    assert.equal(res.chapters[i].truncated, false);
    assert.equal(typeof res.chapters[i].index, "number");
  }
  const missing = await readChapters.execute({ slug: "nope", indices: [0, 1] });
  assert.equal(missing.slug, "nope");
  assert.equal(missing.title, "");
  assert.equal(missing.total, 0);
  assert.equal(missing.chapters.length, 2);
  assert.ok(missing.chapters.every((c) => c.error));
});

test("read_chapters: zod 校验数量 1–10、整数索引、maxChars 上限", () => {
  const schema = readChapters.inputSchema;
  assert.equal(schema.safeParse({ slug: "a", indices: [0] }).success, true);
  assert.equal(schema.safeParse({ slug: "a", indices: Array.from({ length: 10 }, (_, i) => i) }).success, true);
  assert.equal(schema.safeParse({ slug: "a", indices: Array.from({ length: 10 }, (_, i) => i), maxChars: 18000 }).success, true);
  for (const bad of [
    { slug: "a", indices: [] },
    { slug: "a", indices: Array.from({ length: 11 }, (_, i) => i) },
    { slug: "a", indices: [0.5] },
    { slug: "a", indices: ["0"] },
    { slug: "a", indices: [-1] },
    { slug: "", indices: [0] },
    { slug: "a", indices: [0], maxChars: 0 },
    { slug: "a", indices: [0], maxChars: 18001 },
    { slug: "a", indices: [0], maxChars: 1.5 },
  ]) {
    assert.equal(schema.safeParse(bad).success, false, JSON.stringify(bad));
  }
});

test("read_chapters: 每章默认截断 6000 字，maxChars 生效", async () => {
  put(booksDir, "long.json", book("long", "长书", [
    { f: "0000.html", t: "长章", p: ["字".repeat(7000)] },
    { f: "0001.html", t: "短章", p: ["短"] },
  ]));
  library.resetLibraryCache();

  const def = await readChapters.execute({ slug: "long", indices: [0] });
  assert.equal(def.chapters[0].chars, 7000);
  assert.equal(def.chapters[0].truncated, true);
  assert.equal(def.chapters[0].text.length, 6000);

  const small = await readChapters.execute({ slug: "long", indices: [0], maxChars: 120 });
  assert.equal(small.chapters[0].chars, 7000);
  assert.equal(small.chapters[0].truncated, true);
  assert.equal(small.chapters[0].text.length, 120);

  const full = await readChapters.execute({ slug: "long", indices: [0], maxChars: 18000 });
  assert.equal(full.chapters[0].truncated, false);
  assert.equal(full.chapters[0].text.length, 7000);

  const short = await readChapters.execute({ slug: "long", indices: [1], maxChars: 120 });
  assert.equal(short.chapters[0].truncated, false);
  assert.equal(short.chapters[0].text, "短");
});

// ---------------- site-check ----------------

test("sitecheck.probeSiteUrl: HEAD 成功不发 GET；HEAD 405/异常回退 GET；全失败返回 error", async () => {
  const calls = [];
  let r = await sitecheck.probeSiteUrl("https://example.com/", async (url, init) => {
    calls.push([init.method, url]);
    assert.ok(init.signal, "应带超时 signal");
    return new Response(null, { status: 204 });
  });
  assert.equal(r.ok, true);
  assert.equal(r.status, 204);
  assert.ok(r.ms >= 0);
  assert.deepEqual(calls, [["HEAD", "https://example.com/"]]);

  const calls2 = [];
  r = await sitecheck.probeSiteUrl("https://example.com/", async (url, init) => {
    calls2.push(init.method);
    if (init.method === "HEAD") return new Response(null, { status: 405 });
    return new Response("ok", { status: 200 });
  });
  assert.equal(r.ok, true);
  assert.equal(r.status, 200);
  assert.equal(r.error, undefined);
  assert.deepEqual(calls2, ["HEAD", "GET"]);

  r = await sitecheck.probeSiteUrl("https://example.com/", async (url, init) => {
    if (init.method === "HEAD") throw new Error("head boom");
    return new Response("no", { status: 403 });
  });
  assert.equal(r.ok, false);
  assert.equal(r.status, 403);
  assert.equal(r.error, undefined);

  r = await sitecheck.probeSiteUrl("https://example.com/", async () => {
    throw new Error("ECONNREFUSED");
  });
  assert.equal(r.ok, false);
  assert.equal(r.status, 0);
  assert.match(String(r.error), /ECONNREFUSED/);
});

test("sitecheck.checkSite: 只按已有书源 id 查找，未知/空 id 返回 null 且不探测", async () => {
  const fakeSites = [{ id: "s1", name: "站一", url: "https://site.example/path" }];
  const seen = [];
  const fakeFetch = async (url, init) => {
    seen.push([init.method, url]);
    return new Response(null, { status: 200 });
  };
  const r = await sitecheck.checkSite("s1", { sites: fakeSites, fetchImpl: fakeFetch });
  assert.equal(r.id, "s1");
  assert.equal(r.name, "站一");
  assert.equal(r.url, "https://site.example/path");
  assert.equal(r.ok, true);
  assert.equal(r.status, 200);
  assert.ok(typeof r.ms === "number" && r.ms >= 0);
  assert.equal(r.error, undefined);
  assert.deepEqual(seen, [["HEAD", "https://site.example/path"]]);

  assert.equal(await sitecheck.checkSite("nope", { sites: fakeSites, fetchImpl: fakeFetch }), null);
  assert.equal(await sitecheck.checkSite("", { sites: fakeSites, fetchImpl: fakeFetch }), null);
  assert.equal(await sitecheck.checkSite("https://site.example/path", { sites: fakeSites, fetchImpl: fakeFetch }), null);
  assert.equal(seen.length, 1, "未知 id / 非 id 值不应发起探测");
});

test("GET /eve/v1/web/site-check: 未知 id 404，仅 GET；已知 id 按书源库 URL 探测（stub fetch，不联网）", async () => {
  const handler = route("GET", "/eve/v1/web/site-check");
  assert.equal(
    web.default.routes.some((r) => r.path === "/eve/v1/web/site-check" && r.method !== "GET"),
    false,
    "site-check 只应注册 GET 路由",
  );

  let res = await handler(new Request("http://127.0.0.1/eve/v1/web/site-check?id=missing-id"));
  assert.equal(res.status, 404);
  let body = await res.json();
  assert.ok(body.error);

  res = await handler(new Request("http://127.0.0.1/eve/v1/web/site-check?url=" + encodeURIComponent("https://evil.example/")));
  assert.equal(res.status, 404, "不支持任意 url 参数");
  body = await res.json();
  assert.ok(body.error);

  const site = sites.addSite({ name: "体检站", url: "https://probe.example/books" });
  const seen = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    seen.push([init?.method, String(url)]);
    if (init?.method === "HEAD") return new Response(null, { status: 405 });
    return new Response("ok", { status: 200 });
  };
  try {
    res = await handler(
      new Request(
        `http://127.0.0.1/eve/v1/web/site-check?id=${site.id}&url=${encodeURIComponent("https://evil.example/")}`,
      ),
    );
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.equal(res.status, 200);
  body = await res.json();
  assert.equal(body.id, site.id);
  assert.equal(body.name, "体检站");
  assert.equal(body.url, "https://probe.example/books");
  assert.equal(body.ok, true);
  assert.equal(body.status, 200);
  assert.ok(typeof body.ms === "number" && body.ms >= 0);
  assert.equal(body.error, undefined);
  assert.deepEqual(seen, [
    ["HEAD", "https://probe.example/books"],
    ["GET", "https://probe.example/books"],
  ]);
});

// ---------------- readBookFile 缓存 ----------------

test("readBookFile: 缓存命中不重复解析，返回深拷贝互不共享引用", () => {
  const file = join(booksDir, "a.json");
  const first = manage.readBookFile(file);
  assert.equal(first.title, "月夜书");
  first.title = "被改脏";
  first.chapters[0].t = "章节被改脏";
  first.chapters[0].p.push("被追加");
  first.chapters.push({ f: "x.html", t: "脏章", p: ["脏"] });

  const origParse = JSON.parse;
  let parses = 0;
  JSON.parse = (...args) => {
    parses++;
    return origParse(...args);
  };
  let second, third;
  try {
    second = manage.readBookFile(file);
    second.chapters[0].p[0] = "第二次改脏";
    third = manage.readBookFile(file);
  } finally {
    JSON.parse = origParse;
  }
  assert.equal(parses, 0, "第二次起应命中缓存，不重复 JSON.parse");
  assert.equal(second.title, "月夜书");
  assert.equal(third.title, "月夜书");
  assert.equal(third.chapters[0].t, "第一章 开端");
  assert.deepEqual(third.chapters[0].p, ["甲段一。", "甲段二。"]);
  assert.equal(third.chapters.length, 3);
  assert.notEqual(first, second);
  assert.notEqual(second, third);
  assert.notEqual(second.chapters, third.chapters);
  assert.notEqual(second.chapters[0], third.chapters[0]);
  assert.notEqual(second.chapters[0].p, third.chapters[0].p);
  const onDisk = origParse(readFileSync(file, "utf8"));
  assert.equal(onDisk.title, "月夜书");
  assert.equal(onDisk.chapters.length, 3);
});

test("readBookFile: 缓存最多 100 项并淘汰最久未用", () => {
  const files = [];
  for (let i = 0; i < 105; i++) {
    const name = `cap-${String(i).padStart(3, "0")}.json`;
    put(booksDir, name, book(`cap-${i}`, `缓存书${i}`));
    files.push(join(booksDir, name));
  }
  for (const f of files) manage.readBookFile(f);

  const origParse = JSON.parse;
  let parses = 0;
  JSON.parse = (...args) => {
    parses++;
    return origParse(...args);
  };
  try {
    const newest = manage.readBookFile(files[104]);
    assert.equal(newest.title, "缓存书104");
    assert.equal(parses, 0, "最近的条目应仍在缓存中");
    const oldest = manage.readBookFile(files[0]);
    assert.equal(oldest.title, "缓存书0");
    assert.equal(parses, 1, "超过 100 项后最早的条目应被淘汰并重新解析");
  } finally {
    JSON.parse = origParse;
  }
});

test("readBookFile: 写入/重命名后手动失效，同长度快速改写也能读到新内容", () => {
  const file = join(booksDir, "a.json");
  assert.equal(manage.readBookFile(file).title, "月夜书");
  const r = manage.editBook("a", { title: "新书名" });
  assert.equal(r.ok, true);
  assert.equal(manage.readBookFile(file).title, "新书名");

  const off = manage.shelfOff("a");
  assert.equal(off.ok, true);
  assert.equal(manage.readBookFile(join(offDir, "a.json")).title, "新书名");
  const on = manage.shelfOn("a");
  assert.equal(on.ok, true);
  assert.equal(manage.readBookFile(file).title, "新书名");
});

// ---------------- toc 缓存 ----------------

test("toc 缓存：GET /book 与 getBookToc 返回独立对象，修改不污染缓存，改书后更新", async () => {
  const handler = route("GET", "/eve/v1/web/book");
  let res = await handler(new Request("http://127.0.0.1/eve/v1/web/book?slug=a"));
  assert.equal(res.status, 200);
  const body1 = await res.json();
  assert.deepEqual(body1.toc, [
    { i: 0, t: "第一章 开端", f: "0000.html" },
    { i: 1, t: "第二章 月夜", f: "0001.html" },
    { i: 2, t: "第三章 收束", f: "0002.html" },
  ]);

  const toc1 = library.getBookToc("a");
  assert.equal(toc1.length, 3);
  toc1[0].t = "被改脏";
  toc1.push({ i: 9, t: "脏", f: "" });
  const toc2 = library.getBookToc("a");
  assert.equal(toc2.length, 3);
  assert.equal(toc2[0].t, "第一章 开端");
  assert.notEqual(toc1, toc2);
  assert.notEqual(toc1[0], toc2[0]);
  assert.equal(library.getBookToc("nope"), null);

  assert.equal(manage.editBook("a", { chapter: { index: 1, title: "第二章 改" } }).ok, true);
  const toc3 = library.getBookToc("a");
  assert.equal(toc3[1].t, "第二章 改");
  res = await handler(new Request("http://127.0.0.1/eve/v1/web/book?slug=a"));
  const body2 = await res.json();
  assert.equal(body2.toc[1].t, "第二章 改");

  body2.toc[0].t = "响应被改脏";
  body2.toc.push({ i: 99, t: "脏", f: "" });
  res = await handler(new Request("http://127.0.0.1/eve/v1/web/book?slug=a"));
  const body3 = await res.json();
  assert.equal(body3.toc.length, 3);
  assert.equal(body3.toc[0].t, "第一章 开端");
  assert.equal(body3.toc[1].t, "第二章 改");
});
