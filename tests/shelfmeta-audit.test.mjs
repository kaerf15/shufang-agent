// 后端审计回归：shelfmeta.ts 数据校验、写入失败不得假装成功、布局操作属性。
import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = mkdtempSync(join(tmpdir(), "shufang-shelfmeta-audit-"));
const metaFile = join(root, "data", "shelf-meta.json");
process.env.SHELF_META_FILE = metaFile;
const meta = await import("../agent/lib/shelfmeta.ts");

beforeEach(() => {
  rmSync(join(root, "data"), { recursive: true, force: true });
});
after(() => rmSync(root, { recursive: true, force: true }));

test("getShelfMeta 清理损坏的 pins/groups（非字符串去重、数组 groups 归零）且 group 能持久化", () => {
  mkdirSync(join(root, "data"), { recursive: true });
  writeFileSync(metaFile, JSON.stringify({ pins: [123, "a", "a", "b"], groups: [] }), "utf8");
  const m = meta.getShelfMeta();
  assert.deepEqual(m.pins, ["a", "b"]);
  assert.deepEqual(m.groups, {});
  const updated = meta.updateShelfMeta({ action: "group", slug: "a", group: "待读" });
  assert.equal(updated.groups.a, "待读");
  assert.equal(meta.getShelfMeta().groups.a, "待读");
});

test("updateShelfMeta 写入失败时抛错，而不是返回成功但实际未保存", () => {
  mkdirSync(metaFile, { recursive: true }); // 把目标文件路径占成目录，写入必然失败
  assert.throws(() => meta.updateShelfMeta({ action: "pin", slug: "a" }));
  // 清理目录后才能正常使用
  rmSync(metaFile, { recursive: true, force: true });
  assert.equal(existsSync(metaFile), false);
  const m = meta.updateShelfMeta({ action: "pin", slug: "a" });
  assert.deepEqual(m.pins, ["a"]);
  assert.deepEqual(meta.getShelfMeta().pins, ["a"]);
});

test("属性：任意 pin/unpin/move_top/move_bottom/group/ungroup 序列后持久化状态与返回值一致且不重复", () => {
  const slugs = ["a", "b", "c", "d"];
  const actions = ["pin", "unpin", "move_top", "move_bottom", "group", "ungroup"];
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 0x100000000);
  for (let step = 0; step < 80; step++) {
    const action = actions[Math.floor(rnd() * actions.length)];
    const slug = slugs[Math.floor(rnd() * slugs.length)];
    const group = action === "group" ? "组" + (step % 3) : undefined;
    const before = meta.getShelfMeta();
    const result = meta.updateShelfMeta({ action, slug, group });
    const reloaded = meta.getShelfMeta();
    assert.deepEqual(reloaded, result, `step ${step} ${action} ${slug}`);
    assert.equal(new Set(result.pins).size, result.pins.length, "pins 不得重复");
    if (action === "pin" && !before.pins.includes(slug)) assert.equal(result.pins[0], slug);
    if (action === "move_top") assert.equal(result.pins[0], slug);
    if (action === "unpin") assert.ok(!result.pins.includes(slug));
    if (action === "move_bottom") assert.ok(!result.pins.includes(slug));
    if (action === "group") assert.equal(result.groups[slug], group);
    if (action === "ungroup") assert.ok(!(slug in result.groups));
  }
});
