// 后端审计回归：manage.ts 参数校验、数据一致性、路径安全与属性不变量。
import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync, existsSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { registerTsExtensionless } from "./ts-loader.mjs";

const root = mkdtempSync(join(tmpdir(), "shufang-manage-audit-"));
const booksDir = join(root, "books");
const offDir = join(root, "books_off");
const trashDir = join(root, "books_trash");
const histDir = join(root, "books_history");
const assetsDir = join(root, "assets");
process.env.BOOKS_DIR = booksDir;
process.env.BOOKS_OFF_DIR = offDir;
process.env.BOOKS_TRASH_DIR = trashDir;
process.env.BOOKS_HIST_DIR = histDir;
process.env.BOOKS_SRC = join(root, "src-no-build");
process.env.TTS_WEBROOT_SCRIPT = join(root, "missing-build-script.mjs");
process.env.CATALOG_PATH = join(root, "catalog.json");
process.env.SHUDAN_ASSETS_DIR = assetsDir;
process.env.EVE_AUDIT_LOG = join(root, "audit.log");

registerTsExtensionless();
const manage = await import("../agent/lib/manage.ts");
const library = await import("../agent/lib/library.ts");

function book(slug, title, chapters) {
  return {
    slug,
    title,
    author: "审计作者",
    chips: ["测试", "0 万字", "连载中"],
    chapters: chapters || [
      { f: "0000.html", t: "第一章", p: ["甲段落一。", "甲段落二。"] },
      { f: "0001.html", t: "第二章", p: ["乙段落一。"] },
    ],
  };
}
function put(dir, filename, value) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, filename), typeof value === "string" ? value : JSON.stringify(value), "utf8");
}
function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

beforeEach(() => {
  for (const d of [booksDir, offDir, trashDir, histDir, assetsDir]) rmSync(d, { recursive: true, force: true });
  mkdirSync(booksDir, { recursive: true });
  put(booksDir, "a.json", book("a", "月夜书"));
  put(booksDir, "b.json", book("b", "另一本", [{ f: "0000.html", t: "雪", p: ["雪落无声。"] }]));
  put(root, "catalog.json", [{ no: 1, name: "月夜书", status: "已上架" }]);
  library.resetLibraryCache();
});
after(() => rmSync(root, { recursive: true, force: true }));

test("editBook 拒绝非整数章节 index（不崩溃、不改书）", () => {
  for (const index of [0.5, NaN, Infinity, 1.2]) {
    let res;
    assert.doesNotThrow(() => {
      res = manage.editBook("a", { chapter: { index, title: "坏标题" } });
    }, `index=${index} 不应抛异常`);
    assert.equal(res.ok, false, `index=${index} 应返回 ok:false`);
    assert.ok(res.error);
  }
  assert.equal(readJson(join(booksDir, "a.json")).chapters[0].t, "第一章");
});

test("editBook 的 addChapter afterIndex 拒绝非整数与越界值", () => {
  for (const afterIndex of [0.5, -2, 99]) {
    const res = manage.editBook("a", { addChapter: { afterIndex, title: "新", text: "正文" } });
    assert.equal(res.ok, false, `afterIndex=${afterIndex} 应被拒绝`);
  }
  assert.equal(readJson(join(booksDir, "a.json")).chapters.length, 2);
  // 合法语义保持不变：省略 / -1 追加到末尾，0..n-1 插到该章之后
  const r1 = manage.editBook("a", { addChapter: { afterIndex: 0, title: "插章", paragraphs: ["插在中间"] } });
  assert.equal(r1.ok, true);
  const chs = readJson(join(booksDir, "a.json")).chapters;
  assert.equal(chs.length, 3);
  assert.equal(chs[1].t, "插章");
});

test("editBook splitChapter 连续拆分同一章时章节文件名 f 必须保持唯一", () => {
  put(booksDir, "a.json", book("a", "月夜书", [
    { f: "0000.html", t: "长章", p: ["段1", "段2", "段3", "段4"] },
    { f: "0001.html", t: "第二章", p: ["尾章"] },
  ]));
  library.resetLibraryCache();
  const realNow = Date.now;
  Date.now = () => 1700000000000;
  try {
    const r1 = manage.editBook("a", { splitChapter: { index: 0, atParagraph: 2 } });
    const r2 = manage.editBook("a", { splitChapter: { index: 0, atParagraph: 1 } });
    assert.equal(r1.ok, true);
    assert.equal(r2.ok, true);
  } finally {
    Date.now = realNow;
  }
  const chs = readJson(join(booksDir, "a.json")).chapters;
  const fs = chs.map((c) => c.f);
  assert.equal(new Set(fs).size, fs.length, `章节 f 出现重复：${fs.join(",")}`);
  assert.ok(fs.every((f) => typeof f === "string" && f.length > 0));
});

test("editBook 兼容缺少 p 字段的旧章节数据（appendText/splitChapter/mergeChapters 不崩溃）", () => {
  put(booksDir, "legacy.json", { slug: "legacy", title: "旧书", author: "旧", chapters: [{ f: "0000.html", t: "旧章" }, { f: "0001.html", t: "旧章二" }] });
  library.resetLibraryCache();
  assert.doesNotThrow(() => manage.editBook("legacy", { chapter: { index: 0, appendText: "补一段" } }));
  let b = readJson(join(booksDir, "legacy.json"));
  assert.deepEqual(b.chapters[0].p, ["补一段"]);
  assert.doesNotThrow(() => manage.editBook("legacy", { mergeChapters: { index: 0 } }));
  b = readJson(join(booksDir, "legacy.json"));
  assert.equal(b.chapters.length, 1);
  assert.deepEqual(b.chapters[0].p, ["补一段"]);
  const sp = manage.editBook("legacy", { splitChapter: { index: 0, atParagraph: 1 } });
  assert.equal(sp.ok, false);
  const rp = manage.replaceInBook("legacy", "补", "改", false);
  assert.equal(rp.ok, true);
  assert.equal(rp.occurrences, 1);
});

test("createBook 不覆盖已有同名文件（损坏/非 JSON/不同 slug）且避开回收站 slug", () => {
  put(booksDir, "shadow.json", "NOT-JSON-KEEP-ME");
  const r = manage.createBook({ title: "影子", slug: "shadow", chapters: [{ title: "一", paragraphs: ["正文"] }] });
  assert.equal(r.ok, true);
  assert.notEqual(r.slug, "shadow");
  assert.equal(readFileSync(join(booksDir, "shadow.json"), "utf8"), "NOT-JSON-KEEP-ME");

  put(booksDir, "taken.json", book("other-slug", "别的书"));
  const r2 = manage.createBook({ title: "占名", slug: "taken", chapters: [{ title: "一", paragraphs: ["正文"] }] });
  assert.equal(r2.ok, true);
  assert.notEqual(r2.slug, "taken");
  assert.equal(readJson(join(booksDir, "taken.json")).slug, "other-slug");

  // 回收站里的旧书 slug 也不应被新书复用，否则再次删除会覆盖回收站旧数据
  const old = manage.createBook({ title: "旧书", slug: "reuse", chapters: [{ title: "旧章", paragraphs: ["旧正文"] }] });
  assert.equal(old.slug, "reuse");
  assert.equal(manage.deleteBook("reuse").ok, true);
  const fresh = manage.createBook({ title: "新书", slug: "reuse", chapters: [{ title: "新章", paragraphs: ["新正文"] }] });
  assert.equal(fresh.ok, true);
  assert.notEqual(fresh.slug, "reuse");
  assert.equal(manage.listTrash().find((x) => x.slug === "reuse").title, "旧书");
});

test("moveBook/shelfOn 遇到目标文件名被另一 slug 占用时不得覆盖对方", () => {
  put(offDir, "x.json", book("x", "架下X"));
  put(booksDir, "x.json", book("y", "架上Y"));
  library.resetLibraryCache();
  const res = manage.shelfOn("x");
  assert.equal(res.ok, true);
  library.resetLibraryCache();
  const titles = new Map(library.getBooks().map((b) => [b.slug, b.title]));
  assert.equal(titles.get("y"), "架上Y", "原架上 slug=y 的书被覆盖丢失");
  assert.equal(titles.get("x"), "架下X");
  assert.equal(library.getBooks().filter((b) => b.slug === "x").length, 1);
});

test("deleteBook 移入回收站时不得覆盖回收站中同名文件里的另一本书", () => {
  put(trashDir, "z.json", book("old-z", "回收站旧书"));
  put(booksDir, "z.json", book("z", "待删Z"));
  library.resetLibraryCache();
  const res = manage.deleteBook("z");
  assert.equal(res.ok, true);
  library.resetLibraryCache();
  const trash = manage.listTrash();
  assert.ok(trash.some((b) => b.slug === "old-z" && b.title === "回收站旧书"), "回收站旧书被覆盖");
  assert.ok(trash.some((b) => b.slug === "z" && b.title === "待删Z"));
});

test("restoreTrash 不得制造同时存在于书架和架下的同 slug 重复书", () => {
  put(trashDir, "dup.json", book("dup", "回收站Dup"));
  put(offDir, "dup.json", book("dup", "架下Dup"));
  library.resetLibraryCache();
  const res = manage.restoreTrash("dup");
  assert.equal(res.ok, false, "已有同 slug 下架书时恢复应拒绝");
  library.resetLibraryCache();
  assert.equal(library.getBooks().filter((b) => b.slug === "dup").length, 0);
  assert.equal(manage.listOff().filter((b) => b.slug === "dup").length, 1);
  assert.ok(existsSync(join(trashDir, "dup.json")));
});

test("rollbackBook 显式传入不存在的快照名时不得悄悄回滚到别的快照", () => {
  const before = readFileSync(join(booksDir, "a.json"), "utf8");
  assert.equal(manage.editBook("a", { title: "改后标题" }).ok, true);
  const afterEdit = readFileSync(join(booksDir, "a.json"), "utf8");
  assert.notEqual(afterEdit, before);
  const res = manage.rollbackBook("a", "no-such-snapshot.json");
  assert.equal(res.ok, false);
  assert.equal(readFileSync(join(booksDir, "a.json"), "utf8"), afterEdit, "失败的 rollback 不应改动当前书");
});

test("rollbackBook/listHistory 拒绝路径穿越 slug，且回滚不覆盖无关文件", () => {
  const outsideDir = join(root, "outside");
  put(outsideDir, "snap.json", book("evil", "外部快照"));
  library.resetLibraryCache();
  const h = manage.listHistory("../outside");
  assert.deepEqual(h, [], "listHistory 不应读取 books_history 之外的目录");
  const res = manage.rollbackBook("../outside", "snap.json");
  assert.equal(res.ok, false);
  assert.equal(existsSync(join(root, "outside.json")), false, "路径穿越写出了 books 目录之外的文件");
  assert.equal(existsSync(join(booksDir, "..", "outside.json")), false);

  // 回滚写入应写回当前书目文件，而不是新建 slug.json 覆盖另一个 slug 的文件
  put(booksDir, "a-2.json", book("a", "旧版A"));
  put(booksDir, "a.json", book("y", "不能覆盖Y"));
  put(join(histDir, "a"), "2026-01-01T00-00-00-000Z-aaaa.json", JSON.stringify(book("a", "回滚目标A")));
  library.resetLibraryCache();
  const rb = manage.rollbackBook("a", "2026-01-01T00-00-00-000Z-aaaa.json");
  assert.equal(rb.ok, true);
  const y = readJson(join(booksDir, "a.json"));
  assert.equal(y.slug, "y", "rollback 覆盖了别的 slug 文件");
  assert.equal(y.title, "不能覆盖Y");
  library.resetLibraryCache();
  const listA = library.getBooks().filter((b) => b.slug === "a");
  assert.equal(listA.length, 1, "rollback 后出现重复 slug");
  assert.equal(listA[0].title, "回滚目标A");
});

test("replaceInBook: apply=true 且 0 命中时返回 preview=false（与实际请求一致）", () => {
  const res = manage.replaceInBook("a", "不存在的词", "x", true);
  assert.equal(res.ok, true);
  assert.equal(res.occurrences, 0);
  assert.equal(res.applied, false);
  assert.equal(res.preview, false);
});

test("属性：随机编辑序列后章节 f 始终唯一、每章 p 始终为数组、无残留临时损坏", () => {
  const realNow = Date.now;
  let clock = 1800000000000;
  Date.now = () => (clock += 1);
  try {
    for (let step = 0; step < 25; step++) {
      const b = readJson(join(booksDir, "a.json"));
      const n = b.chapters.length;
      const op = step % 5;
      if (op === 0) manage.editBook("a", { addChapter: { afterIndex: step % n, title: `加${step}`, paragraphs: [`正文${step}`] } });
      else if (op === 1 && n >= 2) manage.editBook("a", { splitChapter: { index: step % n, atParagraph: 1 } });
      else if (op === 2 && n >= 2) manage.editBook("a", { mergeChapters: { index: step % (n - 1) } });
      else if (op === 3) manage.editBook("a", { chapter: { index: step % n, appendText: `追加${step}` } });
      else manage.editBook("a", { moveChapter: { from: step % n, to: (step * 3) % n } });
      const after = readJson(join(booksDir, "a.json"));
      assert.ok(after.chapters.length >= 1);
      const fs = after.chapters.map((c) => c.f);
      assert.equal(new Set(fs).size, fs.length, `step=${step} f 重复: ${fs}`);
      for (const c of after.chapters) {
        assert.ok(Array.isArray(c.p), "章节 p 必须为数组");
        assert.ok(c.p.length > 0, "章节 p 不应为空");
      }
    }
  } finally {
    Date.now = realNow;
  }
});

test("library: 非法 limit 不应反向切片返回结果；catalog 非数组不崩溃", () => {
  library.resetLibraryCache();
  const r = library.searchLibrary("月夜", undefined, -1);
  assert.equal(r.hits.length, 0);
  writeFileSync(join(root, "catalog.json"), JSON.stringify({ not: "an array" }));
  library.resetLibraryCache();
  assert.doesNotThrow(() => library.searchCatalog("x"));
  const c = library.searchCatalog("x");
  assert.equal(c.totalCatalogEntries, 0);
});

test("editBook addChapter / addChapters 拒绝重复章节（同标题或同首段），批量只加进不重复的", () => {
  put(booksDir, "dup.json", book("dup", "防重书", [{ f: "0000.html", t: "第一章", p: ["第一段正文"] }]));
  library.resetLibraryCache();
  const r1 = manage.editBook("dup", { addChapter: { title: "第一章", paragraphs: ["完全不同的正文"] } });
  assert.equal(r1.ok, false);
  const r2 = manage.editBook("dup", { addChapter: { title: "新标题", paragraphs: ["第一段正文", "后续"] } });
  assert.equal(r2.ok, false);
  const r3 = manage.editBook("dup", { addChapters: [
    { title: "第一章", text: "重复标题" },
    { title: "第二章", text: "新正文" },
    { title: "第二章", text: "新正文" },
  ] });
  assert.equal(r3.ok, true);
  const chs = readJson(join(booksDir, "dup.json")).chapters;
  assert.equal(chs.length, 2);
  assert.equal(chs[1].t, "第二章");
  assert.match(String(r3.changed.join(",")), /addMany\(1, skipped 2\)/);
});
