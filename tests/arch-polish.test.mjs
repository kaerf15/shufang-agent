// 架构优化回归：原子写 + 书源种子与线上 27 条 canonical 数据一致 + 无书名四行简介。
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeJsonAtomic, writeFileAtomic } from "../agent/lib/fsatomic.ts";
const root = mkdtempSync(join(tmpdir(), "shufang-atomic-"));
test("writeJsonAtomic：覆盖写入、自动建目录、无残留临时文件", () => {
  const f = join(root, "nested", "data.json");
  writeJsonAtomic(f, { a: 1, text: "中文" });
  assert.deepEqual(JSON.parse(readFileSync(f, "utf8")), { a: 1, text: "中文" });
  writeJsonAtomic(f, { a: 2 });
  assert.deepEqual(JSON.parse(readFileSync(f, "utf8")), { a: 2 });
  const leftovers = readdirSync(join(root, "nested")).filter((x) => x.includes(".tmp-"));
  assert.deepEqual(leftovers, []);
});
test("writeFileAtomic 支持 Buffer", () => {
  const f = join(root, "bin.dat");
  writeFileAtomic(f, Buffer.from([1, 2, 3]));
  assert.deepEqual([...readFileSync(f)], [1, 2, 3]);
});
test("sites 种子：27 条、全部有 role 与 priorityScore、简介四行无书名", async () => {
  process.env.SITES_FILE = join(root, "sites-fresh", "sites.json");
  const sites = await import("../agent/lib/sites.ts");
  const list = sites.loadSites();
  assert.equal(list.length, 27);
  for (const s of list) {
    assert.ok(["library", "discussion", "hybrid"].includes(s.role), `role missing: ${s.name}`);
    assert.equal(typeof s.priorityScore, "number", `score missing: ${s.name}`);
    assert.ok(!s.note.includes("《"), `note has title: ${s.name}`);
    for (const label of ["定位：", "藏书：", "反爬：", "收费："]) assert.ok(s.note.includes(label), `${s.name} missing ${label}`);
  }
  assert.ok(existsSync(process.env.SITES_FILE));
  const ordered = sites.searchSites();
  assert.equal(ordered[0].name, "禁忌书屋（酷18）");
  assert.equal(sites.searchSites(undefined, "discussion").length, 5);
});
