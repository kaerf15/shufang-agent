// UI 纯逻辑回归：从打包产物 agent/lib/ui.ts 里抽出 APP_JS 的 linkifyBooks 段来测
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const ui = readFileSync(join(root, "agent/lib/ui.ts"), "utf8");
const m = ui.match(/export const APP_JS = String\.raw`([\s\S]*?)`;\s*$/m);
assert.ok(m, "APP_JS literal found");
const js = m[1];
const a = js.indexOf("  function escRe(t)"), b = js.indexOf("  function msgHtml(m)");
assert.ok(a > 0 && b > a, "linkify block found");
const block = js.slice(a, b);
const books = [
  { slug: "xianmuzhong", title: "仙母种情录" }, { slug: "touxiang", title: "偷香高手" },
  { slug: "lianmu", title: "恋母日记" }, { slug: "huangchaomishi", title: "皇朝秘史" },
  { slug: "special", title: "A+B (全本)" },
];
const linkify = new Function("shelf", block + "; return linkifyBooks;")({ books });

test("linkifyBooks: 纯文字书名自动成 book:// 链接，正则特殊字符标题也能命中", () => {
  const out = linkify("<p>推荐《仙母种情录》和偷香高手，还有 A+B (全本)。</p>");
  for (const slug of ["xianmuzhong", "touxiang", "special"]) assert.ok(out.includes('href="book://' + slug + '"'), slug);
  assert.ok(out.includes('<a class="ailink" href="book://lianmu">《恋母日记》</a>') === false); // 未提到的不该出现
});

test("linkifyBooks: 已有链接不重复包裹、未知书名不链接、属性内不替换", () => {
  const html = '<p><a href="book://huangchaomishi" class="ailink">《皇朝秘史》</a> 《不存在的书》 <span title="偷香高手">x</span></p>';
  const out = linkify(html);
  assert.equal((out.match(/<a /g) || []).length, 1);
  assert.equal((out.match(/<a [^>]*>[^<]*<a /g) || []).length, 0);
  assert.ok(out.includes("《不存在的书》") && !out.includes("book://null"));
  assert.ok(out.includes('<span title="偷香高手">x</span>'), "属性里的书名不应被改写");
});
