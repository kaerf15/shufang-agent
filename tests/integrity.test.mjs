import { test } from "node:test";
import assert from "node:assert/strict";
import { analyzeBookIntegrity } from "../agent/lib/integrity.ts";
const ch = (t, ...p) => ({ t, p });
const LONG = "这是一段足够长的正文内容，用来把章节字数撑起来，避免被当成过短章节。".repeat(6);
test("integrity: 正常连续章节 ok", () => {
  const b = { title: "测试", chapters: [ch("第1章 开端", LONG + "这是第一章的正文，内容完整。"), ch("第2章 发展", LONG + "这是第二章的正文，继续推进剧情。")] };
  const r = analyzeBookIntegrity(b);
  assert.equal(r.ok, true);
  assert.equal(r.score, 100);
});
test("integrity: 缺章/倒序/重复章节号", () => {
  const missing = analyzeBookIntegrity({ chapters: [ch("第1章", "内容。"), ch("第3章", "内容。")] });
  assert.ok(missing.issues.some((i) => i.type === "missing_chapters" && i.severity === "high"));
  assert.equal(missing.ok, false);
  const order = analyzeBookIntegrity({ chapters: [ch("第1章", "内容。"), ch("第3章", "内容。"), ch("第2章", "内容。")] });
  assert.ok(order.issues.some((i) => i.type === "chapter_out_of_order"));
  const dup = analyzeBookIntegrity({ chapters: [ch("第1章", "内容。"), ch("第1章", "另内容。")] });
  assert.ok(dup.issues.some((i) => i.type === "duplicate_chapter_number"));
});
test("integrity: 过短/章末无标点/章首半句/分页标记", () => {
  const long = "这是一段足够长的正文内容，用来把章节字数撑起来，避免被当成过短章节。".repeat(8);
  const r = analyzeBookIntegrity({ chapters: [
    ch("第1章", long + "。"),
    ch("第2章", long + "，"),
    ch("第3章", "，接着上一页的内容。"),
    ch("第4章", long + "加载中"),
    ch("第5章", long + "。"),
  ] });
  const types = r.issues.map((i) => i.type);
  assert.ok(types.includes("short_chapter"));
  assert.ok(types.includes("truncated_end"));
  assert.ok(types.includes("truncated_start"));
  assert.ok(types.includes("page_marker"));
});
test("integrity: 相邻章首尾重复/重叠", () => {
  const seg = "这一段落在上下两章之间重复出现了。";
  const r = analyzeBookIntegrity({ chapters: [ch("第1章", "开头。", seg), ch("第2章", seg, "结尾。")] });
  assert.ok(r.issues.some((i) => i.type === "boundary_duplicate"));
  const overlap = "这是交界处重复的二十个字内容啊啊";
  const r2 = analyzeBookIntegrity({ chapters: [ch("第1章", "开头。", "前面文字，", overlap), ch("第2章", overlap, "后面。")] });
  assert.ok(r2.issues.some((i) => i.type === "boundary_overlap" || i.type === "boundary_duplicate"));
});
test("integrity: 空书/空章", () => {
  assert.equal(analyzeBookIntegrity({ chapters: [] }).ok, false);
  const r = analyzeBookIntegrity({ chapters: [ch("第1章", "")] });
  assert.ok(r.issues.some((i) => i.type === "empty_chapter" && i.severity === "high"));
});
