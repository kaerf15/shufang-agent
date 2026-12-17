// 回归 & 属性测试：不联网、不依赖 /srv，数据用临时中文书籍片段。
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "shudan-test-"));
const booksDir = join(dir, "books");
mkdirSync(booksDir, { recursive: true });
writeFileSync(join(booksDir, "a.json"), JSON.stringify({
  slug: "a", title: "月夜书", author: "甲",
  chapters: [
    { f: "0000.html", t: "开端", p: ["林晚第一次见到师父是在月夜。", "师父说：剑要慢，心要静。"] },
    { f: "0001.html", t: "月夜剑", p: ["月夜之下，林晚练剑三百遍。"] },
  ],
}));
writeFileSync(join(booksDir, "b.json"), JSON.stringify({
  slug: "b", title: "另一本", author: "乙",
  chapters: [{ f: "0000.html", t: "雪", p: ["雪落无声。"] }],
}));
writeFileSync(join(dir, "catalog.json"), JSON.stringify([{ no: 1, name: "书", status: "已上架" }]));
process.env.BOOKS_DIR = booksDir;
process.env.CATALOG_PATH = join(dir, "catalog.json");
process.env.SITES_FILE = join(dir, "sites.json");

let lib, sites;
before(async () => {
  lib = await import("../agent/lib/library.ts").catch(() => import("../dist-test/library.js"));
  sites = await import("../agent/lib/sites.ts").catch(() => import("../dist-test/sites.js"));
});
after(() => rmSync(dir, { recursive: true, force: true }));

test("queryTerms: 中文二元组 / 英文单词 / 去重", () => {
  assert.deepEqual(lib.queryTerms("林晚 林晚"), ["林晚"]);
  assert.deepEqual(lib.queryTerms("月夜剑"), ["月夜", "夜剑"]);
  assert.deepEqual(lib.queryTerms("Ling Xiao 9"), ["ling", "xiao"]);
  assert.deepEqual(lib.queryTerms("剑"), ["剑"]);
});

test("searchLibrary: 命中章节、带出处、遵守 slug 与 limit", () => {
  const r = lib.searchLibrary("林晚 月夜");
  assert.ok(r.hits.length >= 1);
  for (const h of r.hits) {
    assert.equal(h.slug, "a");
    assert.ok(["0000.html", "0001.html"].includes(lib.getBooks().find((b) => b.slug === "a").chapters[h.index].f));
    assert.ok(h.snippet.includes("…") || h.snippet.length > 0);
  }
  assert.equal(lib.searchLibrary("月夜", "b").hits.length, 0);
  assert.equal(lib.searchLibrary("月", undefined, 1).hits.length, 1);
  assert.equal(lib.searchLibrary("   ").hits.length, 0);
});

test("searchLibrary 属性：结果按分数降序、limit 生效、命中次数多的章节排前面", () => {
  const d2 = join(dir, "books3"); mkdirSync(d2, { recursive: true });
  writeFileSync(join(booksDir, "d.json"), JSON.stringify({ slug: "d", title: "评分测试", author: "x", chapters: [
    { f: "0000.html", t: "一", p: ["关键词一次"] },
    { f: "0001.html", t: "二", p: ["关键词关键词关键词三次"] },
  ] }));
  lib.resetLibraryCache();
  const all = lib.searchLibrary("关键词");
  assert.ok(all.hits.length >= 2);
  for (let i = 1; i < all.hits.length; i++) assert.ok(all.hits[i - 1].score >= all.hits[i].score);
  const mine = all.hits.filter((h) => h.slug === "d");
  assert.equal(mine.length, 2);
  assert.equal(mine[0].index, 1, "出现 3 次的章节应排在出现 1 次的前面");
  assert.ok(mine[0].score > mine[1].score);
  for (const q of ["月", "林晚", "无此词"]) {
    const r = lib.searchLibrary(q, undefined, 1);
    assert.ok(r.hits.length <= 1);
    for (const h of r.hits) assert.ok(h.snippet.length > 0 && h.chapterTitle.length > 0);
  }
});

test("readChapter: 返回正文、越界/未知书返回 error", () => {
  const ok = lib.readChapter("a", 0);
  assert.equal(ok.chapterTitle, "开端");
  assert.ok(ok.text.includes("林晚"));
  assert.ok(lib.readChapter("a", 99).error);
  assert.ok(lib.readChapter("nope", 0).error);
});

test("sites: addSite 规范化 URL / 同 URL 去重更新 / 拒绝 javascript: 伪协议", () => {
  const s = sites.addSite({ name: "测试站", url: "example.com/books", note: "初版", tags: "全本, 手机友好" });
  assert.equal(s.url, "https://example.com/books");
  assert.deepEqual(s.tags, ["全本", "手机友好"]);
  const again = sites.addSite({ url: "https://example.com/books", note: "改过" });
  assert.equal(again.id, s.id);
  assert.equal(again.note, "改过");
  assert.throws(() => sites.addSite({ name: "坏", url: "javascript:alert(1)" }), /http/);
  assert.equal(sites.searchSites("测试站").length, 1);
});

test("sites: updateSite / removeSiteByKey 只影响目标，且更新 URL 同样校验协议", () => {
  const s = sites.addSite({ name: "B 站", url: "https://b.example/" });
  const up = sites.updateSite(s.id, { name: "B 站改", tags: ["论坛"] });
  assert.equal(up.name, "B 站改");
  assert.throws(() => sites.updateSite(s.id, { url: "data:text/html,x" }), /http/);
  assert.equal(sites.updateSite("https://b.example/", { type: "转载" }).type, "转载");
  assert.equal(sites.removeSiteByKey(s.id), true);
  assert.equal(sites.removeSiteByKey(s.id), false);
  assert.ok(sites.searchSites("B 站").every((x) => x.id !== s.id));
});
