// 后端审计回归：web.ts 请求校验（art slug/kind/index、edit、shelf-meta、sites、tts/cache、books/off）。
import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync, existsSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { registerTsExtensionless } from "./ts-loader.mjs";

const root = mkdtempSync(join(tmpdir(), "shufang-web-audit-"));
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
process.env.TTS_CACHE_DIR = cacheDir;
process.env.SHELF_META_FILE = metaFile;
process.env.SITES_FILE = sitesFile;
process.env.EVE_AUDIT_LOG = join(root, "audit.log");

registerTsExtensionless();
const web = await import("../agent/channels/web.ts");
const library = await import("../agent/lib/library.ts");

function route(method, path) {
  const r = web.default.routes.find((x) => x.method === method && x.path === path);
  assert.ok(r, `route ${method} ${path} exists`);
  return r.handler;
}
function book(slug, title, chapters) {
  return {
    slug,
    title,
    author: "审计作者",
    chapters: chapters || [
      { f: "0000.html", t: "第一章", p: ["甲段落一。"] },
      { f: "0001.html", t: "第二章", p: ["乙段落一。"] },
    ],
  };
}
function put(dir, filename, value) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, filename), typeof value === "string" ? value : JSON.stringify(value), "utf8");
}
function postJson(path, body) {
  return route("POST", path)(
    new Request("http://127.0.0.1" + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
  );
}
function artForm(slug, kind, index, bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47])) {
  const fd = new FormData();
  fd.append("slug", slug);
  fd.append("kind", kind);
  if (index !== undefined) fd.append("index", String(index));
  fd.append("file", new File([bytes], "pic.png", { type: "image/png" }));
  return fd;
}

beforeEach(() => {
  for (const d of [booksDir, offDir, trashDir, histDir, assetsDir, cacheDir]) rmSync(d, { recursive: true, force: true });
  for (const f of [metaFile, sitesFile]) rmSync(f, { recursive: true, force: true });
  mkdirSync(booksDir, { recursive: true });
  put(booksDir, "a.json", book("a", "月夜书"));
  library.resetLibraryCache();
});
after(() => rmSync(root, { recursive: true, force: true }));

test("GET /chapter 严格校验整数 i（1abc / 1.5 / 0x1 / +1 不应被 parseInt 宽容接受）", async () => {
  const handler = route("GET", "/eve/v1/web/chapter");
  for (const raw of ["1abc", "1.5", "0x1", "+1", "%201", "1e0"]) {
    const res = await handler(new Request(`http://127.0.0.1/eve/v1/web/chapter?slug=a&i=${raw}`));
    assert.equal(res.status, 404, `i=${raw} 应被拒绝`);
    const body = await res.json();
    assert.ok(body.error);
  }
});

test("POST /book/art illustration 严格校验 index，非法值不写文件也不改章节", async () => {
  const handler = route("POST", "/eve/v1/web/book/art");
  for (const raw of ["1abc", "1.5", "0x1", "+1", " 1", "1e0"]) {
    put(booksDir, "a.json", book("a", "月夜书"));
    library.resetLibraryCache();
    const res = await handler(
      new Request("http://127.0.0.1/eve/v1/web/book/art", { method: "POST", body: artForm("a", "illustration", raw) }),
    );
    assert.equal(res.status, 400, `index=${JSON.stringify(raw)} 应被拒绝`);
    const b = JSON.parse(readFileSync(join(booksDir, "a.json"), "utf8"));
    assert.ok(b.chapters.every((c) => c.img === undefined), `index=${raw} 不应修改章节`);
    const aDir = join(assetsDir, "a");
    if (existsSync(aDir)) assert.deepEqual(readdirSync(aDir), [], `index=${raw} 不应写入插图文件`);
  }
});

test("POST /book/art 拒绝带路径穿越的 slug（不在 covers 之外写文件）", async () => {
  put(booksDir, "escape.json", book("../escape", "越界书"));
  library.resetLibraryCache();
  const handler = route("POST", "/eve/v1/web/book/art");
  const res = await handler(
    new Request("http://127.0.0.1/eve/v1/web/book/art", { method: "POST", body: artForm("../escape", "cover") }),
  );
  assert.equal(res.status, 400);
  assert.equal(existsSync(join(assetsDir, "escape.png")), false, "写到了 covers 目录之外");
  const coversDir = join(assetsDir, "covers");
  if (existsSync(coversDir)) assert.ok(readdirSync(coversDir).every((f) => !f.includes("..")));
});

test("POST /book/art illustration 对章节 f 做文件名净化，不写出 assets 目录", async () => {
  put(booksDir, "t.json", book("t", "穿越章节", [{ f: "../../pwn.html", t: "一", p: ["正文"] }]));
  library.resetLibraryCache();
  const handler = route("POST", "/eve/v1/web/book/art");
  const res = await handler(
    new Request("http://127.0.0.1/eve/v1/web/book/art", { method: "POST", body: artForm("t", "illustration", "0") }),
  );
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.ok(body.image.startsWith("/books/assets/t/"), `图片 URL 应限制在 assets/t 内: ${body.image}`);
  assert.ok(!body.image.includes(".."));
  const escaped = existsSync(root) ? readdirSync(root).filter((f) => f.startsWith("pwn-img-")) : [];
  assert.deepEqual(escaped, [], "插图被写到了 assets 目录之外");
  const inside = readdirSync(join(assetsDir, "t"));
  assert.equal(inside.length, 1);
  const b = JSON.parse(readFileSync(join(booksDir, "t.json"), "utf8"));
  assert.equal(b.chapters[0].img, inside[0]);
});

test("POST /book/edit 拒绝错误类型的元数据/章节字段，不把坏类型写进书籍 JSON", async () => {
  const original = readFileSync(join(booksDir, "a.json"), "utf8");
  const bads = [
    { chips: "not-an-array" },
    { desc: 12345 },
    { g1: ["#fff"] },
    { cover: { url: "x" } },
    { chapter: { index: 0, img: 123 } },
    { chapter: { index: 0, title: 456 } },
  ];
  for (const patch of bads) {
    const res = await postJson("/eve/v1/web/book/edit", { slug: "a", ...patch });
    assert.equal(res.status, 400, `patch=${JSON.stringify(patch)} 应返回 400`);
    const body = await res.json();
    assert.equal(body.ok, false);
    assert.equal(readFileSync(join(booksDir, "a.json"), "utf8"), original, "失败请求不应改动书籍文件");
  }
});

test("POST /books/off 与 /books/on 对非法 JSON 返回 400 而不是抛异常", async () => {
  for (const path of ["/eve/v1/web/books/off", "/eve/v1/web/books/on"]) {
    const handler = route("POST", path);
    let res = null;
    try {
      res = await handler(new Request("http://127.0.0.1" + path, { method: "POST", headers: { "content-type": "application/json" }, body: "{bad json" }));
    } catch {
      res = null;
    }
    assert.ok(res, `${path} 不应抛未捕获异常`);
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.ok(body.error);
  }
});

test("POST /shelf-meta 拒绝非字符串 slug / 非字符串 group，不写入坏数据", async () => {
  let res = await postJson("/eve/v1/web/shelf-meta", { action: "pin", slug: 123 });
  assert.equal(res.status, 400);
  assert.equal(existsSync(metaFile), false, "非法请求不应写 shelf-meta 文件");

  res = await postJson("/eve/v1/web/shelf-meta", { action: "group", slug: "a", group: { bad: true } });
  assert.equal(res.status, 400);

  res = await postJson("/eve/v1/web/shelf-meta", { action: "pin", slug: "a" });
  assert.equal(res.status, 200);
  const meta = JSON.parse(readFileSync(metaFile, "utf8"));
  assert.deepEqual(meta.pins, ["a"]);
});

test("POST /sites 校验 URL 合法性、拒绝更新成与已有书源重复的 URL", async () => {
  let res = await postJson("/eve/v1/web/sites", { name: "坏站", url: "https://" });
  assert.equal(res.status, 400, "无效 URL 应被拒绝");

  res = await postJson("/eve/v1/web/sites", { name: "A", url: "https://a.example/books" });
  assert.equal(res.status, 200);
  const a = (await res.json()).site;
  res = await postJson("/eve/v1/web/sites", { name: "B", url: "https://b.example/books" });
  assert.equal(res.status, 200);
  const b = (await res.json()).site;

  res = await postJson("/eve/v1/web/sites", { id: b.id, url: "https://a.example/books" });
  assert.equal(res.status, 400, "更新成重复 URL 应被拒绝");
  const sitesNow = JSON.parse(readFileSync(sitesFile, "utf8"));
  assert.equal(sitesNow.find((s) => s.id === b.id).url, "https://b.example/books");

  res = await postJson("/eve/v1/web/sites", { id: b.id, url: "https://" });
  assert.equal(res.status, 400, "更新成无效 URL 应被拒绝");
  assert.equal(JSON.parse(readFileSync(sitesFile, "utf8")).find((s) => s.id === b.id).url, "https://b.example/books");
  assert.equal(sitesNow.filter((s) => s.url === "https://a.example/books").length, 1);
  assert.ok(a.id);
});

test("GET /tts/cache 拒绝 voice 路径穿越，不读取缓存目录之外的音频", async () => {
  put(join(cacheDir, "a", "0000", "ok-voice"), "1.mp3", "fake-audio");
  put(join(cacheDir, "secret"), "1.mp3", "secret");
  const handler = route("GET", "/eve/v1/web/tts/cache");
  const res = await handler(
    new Request("http://127.0.0.1/eve/v1/web/tts/cache?slug=a&voice=" + encodeURIComponent("../../secret")),
  );
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.ok(body.error);
  assert.equal(body.chapters, undefined);

  const okRes = await handler(new Request("http://127.0.0.1/eve/v1/web/tts/cache?slug=a&voice=ok-voice"));
  assert.equal(okRes.status, 200);
  const okBody = await okRes.json();
  assert.equal(okBody.chapters["0000"].files, 1);
});
