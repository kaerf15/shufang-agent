// 生成听书后端（books-tts）读取的极简章节 HTML；旧书房静态站已下线，不再生成任何网页。
import { readdirSync, readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";

const BOOKS_DIR = process.env.BOOKS_DIR || "/srv/books-src/data/books";
const OUT = process.env.TTS_WEBROOT || "/srv/shudan-tts-webroot";
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

if (existsSync(OUT)) rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

let nb = 0, nc = 0;
for (const f of readdirSync(BOOKS_DIR)) {
  if (!f.endsWith(".json")) continue;
  let b;
  try { b = JSON.parse(readFileSync(join(BOOKS_DIR, f), "utf8")); } catch { continue; }
  if (!b.slug || !Array.isArray(b.chapters)) continue;
  const dir = join(OUT, b.slug);
  mkdirSync(dir, { recursive: true });
  nb++;
  for (const c of b.chapters) {
    const name = (c.f || "").replace(/\.html?$/i, "") + ".html";
    const paras = (c.p || []).map((p) => "<p>" + esc(p) + "</p>").join("");
    const html = '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>' + esc(c.t) + '</title></head><body><article><h1 class="chead">' + esc(c.t) + "</h1>" + paras + "</article></body></html>";
    writeFileSync(join(dir, name), html, "utf8");
    nc++;
  }
}
console.log("tts-webroot: " + nb + " books, " + nc + " chapters -> " + OUT);
