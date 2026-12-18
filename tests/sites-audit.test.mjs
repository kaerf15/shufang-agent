// 后端审计回归：sites.ts URL 严格校验、更新 URL 不得制造重复书源。
import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = mkdtempSync(join(tmpdir(), "shufang-sites-audit-"));
process.env.SITES_FILE = join(root, "sites.json");
const sites = await import("../agent/lib/sites.ts");

beforeEach(() => {
  rmSync(process.env.SITES_FILE, { force: true });
});
after(() => rmSync(root, { recursive: true, force: true }));

test("addSite 拒绝语法非法的 URL（https:// / http:// / 带空格 / 协议相对）", () => {
  for (const url of ["https://", "http://", "https://exa mple.com/x", "https://?q=1", "//example.com/x", "https://[bad"]) {
    assert.throws(() => sites.addSite({ name: "坏", url }), /http/, url);
  }
  const ok = sites.addSite({ name: "好", url: "example.com/books" });
  assert.equal(ok.url, "https://example.com/books");
});

test("updateSite 拒绝把 URL 改成另一个书源已占用的 URL，且不留半改状态", () => {
  const a = sites.addSite({ name: "A", url: "https://a.example/books" });
  const b = sites.addSite({ name: "B", url: "https://b.example/books", note: "原备注" });
  assert.throws(() => sites.updateSite(b.id, { name: "B改", url: "a.example/books" }), /已存在|重复|http/);
  const list = sites.loadSites();
  const bNow = list.find((s) => s.id === b.id);
  assert.equal(bNow.url, "https://b.example/books");
  assert.equal(bNow.name, "B", "重复 URL 拒绝时不应保留 name 的半修改");
  assert.equal(list.filter((s) => s.url === a.url).length, 1);
  assert.equal(sites.updateSite(b.id, { url: "https://b2.example/" }).url, "https://b2.example/");
});

test("updateSite 拒绝非法 URL（含 https://），不破坏原值", () => {
  const a = sites.addSite({ name: "A", url: "https://a.example/" });
  const originalType = sites.loadSites().find((s) => s.id === a.id).type;
  for (const url of ["https://", "http://", "https://exa mple.com", "javascript:alert(1)", "data:text/html,x"]) {
    assert.throws(() => sites.updateSite(a.id, { type: "新类型", url }), /http/, url);
    const now = sites.loadSites().find((s) => s.id === a.id);
    assert.equal(now.url, "https://a.example/");
    assert.equal(now.type, originalType, "URL 校验失败不应保存其它字段的半修改");
  }
});

test("属性：随机合法/非法 URL 经 addSite 后，已保存 URL 均可被 URL 解析且不产生重复", () => {
  const valid = ["https://one.example/a", "two.example", "http://three.example:8080/x?y=1", "https://four.example/中文"];
  const invalid = ["", "https://", "ftp://x.example", "javascript:void(0)", "https://a b.example"];
  let seed = 3;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 0x100000000);
  for (let i = 0; i < 40; i++) {
    const useValid = rnd() < 0.7;
    const pool = useValid ? valid : invalid;
    const url = pool[Math.floor(rnd() * pool.length)];
    if (!useValid) {
      assert.throws(() => sites.addSite({ url }));
      continue;
    }
    const s = sites.addSite({ url });
    assert.ok(!Number.isNaN(new URL(s.url).href));
    assert.equal(s.url, s.url.trim());
  }
  const all = sites.loadSites();
  const urls = all.map((s) => s.url);
  assert.equal(new Set(urls).size, urls.length);
});
