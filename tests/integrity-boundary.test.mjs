// 写边界自动带完整性摘要：不依赖模型主动调用 check_book_integrity。
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { registerTsExtensionless } from "./ts-loader.mjs";
registerTsExtensionless();
const root = mkdtempSync(join(tmpdir(), "shufang-boundary-"));
process.env.BOOKS_DIR = join(root, "books");
mkdirSync(process.env.BOOKS_DIR, { recursive: true });
process.env.BOOKS_OFF_DIR = join(root, "books_off");
process.env.BOOKS_TRASH_DIR = join(root, "books_trash");
process.env.BOOKS_HIST_DIR = join(root, "books_history");
process.env.BOOKS_SRC = join(root, "src");
process.env.SHUDAN_ASSETS_DIR = join(root, "assets");
process.env.EVE_AUDIT_LOG = join(root, "audit.log");
const manage = await import("../agent/lib/manage.ts");

test("createBook 返回 integrity 摘要（缺章会被标出来）", () => {
  const r = manage.createBook({ title: "测试缺章", slug: "test-missing", chapters: [
    { title: "第1章", paragraphs: ["这是一段够长的正文内容，用来测试完整性边界。".repeat(8) + "。"] },
    { title: "第3章", paragraphs: ["这是第三章的正文内容，用来测试缺章。".repeat(8) + "。"] },
  ] });
  assert.equal(r.ok, true);
  assert.ok(r.integrity);
  assert.equal(r.integrity.ok, false);
  assert.ok(r.integrity.issues.some((i) => i.type === "missing_chapters" && i.severity === "high"));
});

test("editBook 返回 integrity 摘要", () => {
  const r = manage.editBook("test-missing", { title: "测试缺章改名" });
  assert.equal(r.ok, true);
  assert.ok(r.integrity && typeof r.integrity.score === "number");
  assert.ok(r.integrity.issues.some((i) => i.type === "missing_chapters"));
});
