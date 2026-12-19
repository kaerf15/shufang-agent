// 书源优先级：内容质量优先、可抓性次之；score=content*20+ease；自动重排 priority；按 priority 排序输出。
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
process.env.SITES_FILE = join(mkdtempSync(join(tmpdir(), "shufang-sites-")), "sites.json");
const sites = await import("../agent/lib/sites.ts").catch(() => import("../dist-test/sites.js"));

test("rateSite: 内容质量优先、可抓性次之 → priorityScore/priority 自动重排，searchSites 按 priority 排序", () => {
  const a = sites.addSite({ name: "甲站", url: "https://a.example.com/", note: "x" });
  const b = sites.addSite({ name: "乙站", url: "https://b.example.com/", note: "x" });
  const c = sites.addSite({ name: "丙站", url: "https://c.example.com/", note: "x" });
  // 未评估时都排后面且不报错
  const mine0 = sites.searchSites().filter((s) => ["甲站", "乙站", "丙站"].includes(s.name)).map((s) => s.name);
  assert.equal(mine0[0], "丙站");
  // 乙：内容 4、可抓 4 = 84；甲：内容 5、可抓 1 = 101（反爬强但内容更好 → 仍排第一）；丙：内容 3、可抓 5 = 65
  sites.rateSite(b.id, { contentScore: 4, crawlEase: 4, priorityNote: "内容不错且好抓" });
  const ra = sites.rateSite(a.id, { contentScore: 5, crawlEase: 1, priorityNote: "内容最好但付费墙" });
  const rc = sites.rateSite(c.id, { contentScore: 3, crawlEase: 5 });
  assert.equal(ra.priorityScore, 101);
  assert.equal(rc.priorityScore, 65);
  const list = sites.searchSites();
  const mine1 = list.filter((s) => ["甲站", "乙站", "丙站"].includes(s.name));
  assert.deepEqual(mine1.map((s) => s.name), ["甲站", "乙站", "丙站"]);
  assert.ok(mine1[0].priority < mine1[1].priority && mine1[1].priority < mine1[2].priority);
  // 同分时按 crawlEase 高在前
  const d = sites.addSite({ name: "丁站", url: "https://d.example.com/" });
  sites.rateSite(d.id, { contentScore: 4, crawlEase: 4 }); // 与乙同分 84，ease 相同 → 名字序
  const order2 = sites.searchSites().filter((s) => ["甲站", "乙站", "丙站", "丁站"].includes(s.name)).map((s) => s.name);
  assert.equal(order2[0], "甲站");
  // 改评分后重排：把甲调成内容 1、可抓 0 → 掉到最后
  sites.rateSite(a.id, { contentScore: 1, crawlEase: 0, priorityNote: "已失效" });
  const mine = sites.searchSites().filter((s) => ["甲站", "乙站", "丙站", "丁站"].includes(s.name)).map((s) => s.name);
  assert.equal(mine.at(-1), "甲站");
  // 更新备注不丢评分字段
  const up = sites.updateSite(b.id, { note: "新备注" });
  assert.equal(up.contentScore, 4);
  assert.equal(up.crawlEase, 4);
  assert.equal(up.priorityScore, 84);
  assert.equal(typeof up.priority, "number");
  // 非法评分抛错
  assert.throws(() => sites.rateSite(b.id, { contentScore: 9, crawlEase: 1 }));
  assert.throws(() => sites.rateSite(b.id, { contentScore: 3, crawlEase: -1 }));
});

test("rateSite 未知书源返回 null；按名称/URL 也能命中", () => {
  assert.equal(sites.rateSite("不存在", { contentScore: 3, crawlEase: 3 }), null);
  const r = sites.rateSite("https://b.example.com/", { contentScore: 4, crawlEase: 5 });
  assert.ok(r); assert.equal(r.priorityScore, 85);
});

test("searchSites 支持 role 过滤：library / discussion / hybrid", () => {
  const all = sites.searchSites();
  const lib = sites.searchSites(undefined, "library");
  const disc = sites.searchSites(undefined, "discussion");
  assert.ok(all.length >= lib.length);
  assert.ok(lib.every((s) => (s.role || "library") === "library"));
  assert.ok(disc.every((s) => s.role === "discussion"));
  assert.equal(sites.searchSites(undefined, "all").length, all.length);
});
