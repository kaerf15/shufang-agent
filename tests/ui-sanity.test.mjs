// UI 结构守卫：防止顶层函数重复声明、关键交互 id 丢失、HTML/JS 引用脱节
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const js = readFileSync(join(root, "ui/app.js"), "utf8");
const html = readFileSync(join(root, "ui/app.html"), "utf8");
const css = readFileSync(join(root, "ui/app.css"), "utf8");

test("ui/app.js: 没有重复的顶层 function 声明名", () => {
  const names = [...js.matchAll(/^  (?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/gm)].map((m) => m[1]);
  assert.ok(names.length > 80, "顶层函数数量异常，可能解析规则失效");
  const seen = new Set();
  const dup = [];
  for (const n of names) {
    if (seen.has(n)) dup.push(n);
    seen.add(n);
  }
  assert.deepEqual(dup, [], "存在重复顶层函数声明: " + dup.join(", "));
});

test("ui/app.js: 关键交互 id 均有引用", () => {
  const ids = [
    "aiMic", "aiNewChat", "mic", "aiSend", "ta", "send", "pageToc", "pageFs",
    "btnShelfOff", "tocJumpInput", "tocJumpBtn", "tocJumpInfo", "continueCard",
    "ptrHint", "rdSettings", "rdFsMinus", "rdFsPlus", "rdFsRange", "rdLineSeg",
    "rdThemeSeg", "beSave", "ceSave", "swUpdateBar", "swUpdateBtn",
  ];
  const missing = ids.filter((id) => !js.includes(id));
  assert.deepEqual(missing, [], "app.js 缺少关键 id 引用: " + missing.join(", "));
});

test("ui/app.html: 引用的关键 id 在 app.js 有引用（纯布局容器除外）", () => {
  const layoutOnly = new Set(["tab-shelf", "tab-sources", "tab-assistant", "shelfIntro", "listenBody"]);
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(ids.length > 60, "app.html id 数量异常");
  const missing = ids.filter((id) => !layoutOnly.has(id) && !js.includes(id));
  assert.deepEqual(missing, [], "HTML 中这些 id 未在 app.js 引用: " + missing.join(", "));
});

test("ui 文件满足构建约束：无反引号 / 无模板插值 / app.js 保持单 IIFE", () => {
  const tick = String.fromCharCode(96);
  const interp = "$" + "{";
  for (const [name, text] of [["app.js", js], ["app.html", html], ["app.css", css]]) {
    assert.ok(!text.includes(tick), name + " 不能包含反引号（build-ui 会拒绝）");
    assert.ok(!text.includes(interp), name + " 不能包含模板插值（build-ui 会拒绝）");
  }
  assert.ok(/^\(function \(\) \{/m.test(js), "app.js 应保持单 IIFE");
  assert.ok(!/^\s*(import|export)\s/m.test(js), "app.js 不应使用 ES module 语法");
});

test("详情页：下架按钮位于目录之后；阅读设置 / 折叠 / 复制 / 更新提示存在", () => {
  const toc = js.indexOf('id="tocGroup"');
  const off = js.indexOf('id="btnShelfOff"');
  assert.ok(toc > 0 && off > 0, "目录与下架按钮都应在 renderDetail 中渲染");
  assert.ok(off > toc, "下架按钮应移到目录之后");
  assert.ok(js.includes("shudan.reader.fs") && js.includes("shudan.reader.line") && js.includes("shudan.reader.theme"), "阅读设置 localStorage 键缺失");
  assert.ok(js.includes("rd-theme-sepia") && js.includes("rd-theme-night"), "阅读主题 class 缺失");
  assert.ok(css.includes("rd-theme-sepia") && css.includes("rd-theme-night"), "阅读主题样式缺失");
  assert.ok(js.includes("data-expand") && js.includes("data-copy"), "AI 回答折叠 / 复制按钮缺失");
  assert.ok(js.includes("updatefound") && js.includes("statechange"), "Service Worker 更新监听缺失");
  assert.ok(js.includes("有未保存的修改，确定放弃吗？"), "编辑面板脏检查确认文案缺失");
  assert.ok(js.includes("保存中…"), "保存按钮 loading 文案缺失");
});

test("md(): 引用块 / 代码块 / 表格 / 行内代码增强且保留 book:// 链接", () => {
  const a = js.indexOf("  function inlineFmt(s)"), b = js.indexOf("  function escRe(t)");
  assert.ok(a > 0 && b > a, "markdown 区块定位失败");
  const block = js.slice(a, b);
  const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const { md } = new Function("esc", block + "; return { md: md };")(esc);
  const tick = String.fromCharCode(96);
  const src = [
    "**粗体** 和 " + tick + "inline **x**" + tick + " 与 [链接](book://demo)",
    "",
    "> 引用一",
    "> 引用二 **重点**",
    "",
    tick + tick + tick + "js",
    "const a = 1 < 2;",
    tick + tick + tick,
    "",
    "| 列A | 列B |",
    "| --- | --- |",
    "| 1 | " + tick + "code" + tick + " |",
    "| 2 | y |",
  ].join("\n");
  const out = md(src);
  assert.ok(out.includes('<a href="book://demo" class="ailink">链接</a>'), "book:// 链接保留");
  assert.ok(out.includes("<blockquote>引用一<br>引用二 <strong>重点</strong></blockquote>"), "连续引用合并为同一引用块");
  assert.ok(out.includes('<pre class="md-code">') && out.includes("const a = 1 &lt; 2;"), "代码块转义并渲染");
  assert.ok(out.includes("<code>inline **x**</code>"), "行内代码不被加粗污染");
  assert.ok((out.match(/<tr>/g) || []).length === 3, "表格表头 + 两行数据都渲染");
  assert.ok(out.includes("<td><code>code</code></td>"), "表格单元格支持行内代码");
  assert.ok(!out.includes(tick), "渲染结果不应泄露围栏反引号");
});
