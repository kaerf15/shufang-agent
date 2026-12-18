// 后端审计回归：工具层错误分支应返回结构化失败结果，而不是抛未捕获异常。
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { registerTsExtensionless } from "./ts-loader.mjs";

const root = mkdtempSync(join(tmpdir(), "shufang-tools-audit-"));
process.env.SITES_FILE = join(root, "sites.json");
process.env.SHELF_META_FILE = join(root, "meta-dir");
registerTsExtensionless();

const sites = await import("../agent/lib/sites.ts");
const manageSite = (await import("../agent/tools/manage_site.ts")).default;
const shelfTool = (await import("../agent/tools/shelf_meta.ts")).default;

after(() => rmSync(root, { recursive: true, force: true }));

test("manage_site update 遇到非法/重复 URL 时返回 {ok:false,error} 而非抛异常", async () => {
  const a = sites.addSite({ name: "A", url: "https://a.example/" });
  const b = sites.addSite({ name: "B", url: "https://b.example/" });
  let res, threw = null;
  try { res = await manageSite.execute({ action: "update", target: b.id, url: "https://" }); } catch (e) { threw = e; }
  assert.equal(threw, null, "工具不应抛出未捕获异常");
  assert.equal(res.ok, false);
  assert.ok(res.error);
  threw = null;
  try { res = await manageSite.execute({ action: "update", target: b.id, url: a.url }); } catch (e) { threw = e; }
  assert.equal(threw, null, "工具不应抛出未捕获异常");
  assert.equal(res.ok, false);
  assert.ok(res.error);
  const bNow = sites.loadSites().find((s) => s.id === b.id);
  assert.equal(bNow.url, "https://b.example/");
});

test("shelf_meta 持久化失败时返回 {ok:false,error} 而非抛异常", async () => {
  mkdirSync(process.env.SHELF_META_FILE, { recursive: true }); // 目标文件位置被目录占用，写入失败
  let res, threw = null;
  try { res = await shelfTool.execute({ action: "pin", slug: "a" }); } catch (e) { threw = e; }
  assert.equal(threw, null, "工具不应抛出未捕获异常");
  assert.equal(res.ok, false);
  assert.ok(res.error);
});
