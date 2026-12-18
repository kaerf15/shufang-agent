import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { dirname, join } from "node:path";
import { getBooks, resetLibraryCache, type Book } from "./library";

const BOOKS_DIR = process.env.BOOKS_DIR || "/srv/books-src/data/books";
const BOOKS_OFF_DIR = process.env.BOOKS_OFF_DIR || join(dirname(BOOKS_DIR), "books_off");
const BOOKS_TRASH_DIR = process.env.BOOKS_TRASH_DIR || join(dirname(BOOKS_DIR), "books_trash");
const BOOKS_HIST_DIR = process.env.BOOKS_HIST_DIR || join(dirname(BOOKS_DIR), "books_history");
const BOOKS_SRC = process.env.BOOKS_SRC || "/srv/books-src";
const BUILD_SCRIPT = join(BOOKS_SRC, "build.py");

function readBookFile(file: string): Book {
  return JSON.parse(readFileSync(file, "utf8")) as Book;
}

function findBookFile(dir: string, slug: string): string | null {
  if (!existsSync(dir)) return null;
  for (const f of readdirSync(dir)) {
    if (!f.endsWith(".json")) continue;
    try {
      const b = readBookFile(join(dir, f));
      if (b.slug === slug) return join(dir, f);
    } catch {
      /* skip */
    }
  }
  return null;
}

/**
 * 数据变更后同步生成听书后端读取的极简章节 HTML（旧书架静态站已下线，不再构建网页）。
 * 等价于 `node scripts/build-tts-webroot.mjs`。
 */
export function rebuildSite(): { ok: boolean; stdout: string; stderr: string } {
  const script = process.env.TTS_WEBROOT_SCRIPT || join(process.cwd(), "scripts", "build-tts-webroot.mjs");
  if (!existsSync(script)) { resetLibraryCache(); return { ok: true, stdout: "tts-webroot script not found; skipped", stderr: "" }; }
  const r = spawnSync(process.execPath, [script], {
    cwd: process.cwd(),
    env: { ...process.env, BOOKS_DIR, TTS_WEBROOT: process.env.TTS_WEBROOT || "/srv/shudan-tts-webroot" },
    encoding: "utf8",
    timeout: 180_000,
  });
  resetLibraryCache();
  const ok = r.status === 0;
  return { ok, stdout: (r.stdout || "").trim().slice(-400), stderr: (r.stderr || r.error?.message || "").trim().slice(-400) };
}

function moveBook(slug: string, from: string, to: string): { ok: boolean; message: string } {
  const file = findBookFile(from, slug);
  if (!file) return { ok: false, message: `No book with slug "${slug}" in ${from}` };
  mkdirSync(to, { recursive: true });
  const dest = join(to, `${slug}.json`);
  renameSync(file, dest);
  resetLibraryCache();
  const build = rebuildSite();
  return {
    ok: true,
    message: (from === BOOKS_DIR ? `已下架《${slug}》（文件移到 ${to}）` : `已重新上架《${slug}》`) + (build.ok ? "，听书数据已同步。" : `，但同步听书数据失败：${build.stderr || build.stdout}`),
  };
}

export function shelfOff(slug: string) {
  return moveBook(slug, BOOKS_DIR, BOOKS_OFF_DIR);
}
export function shelfOn(slug: string) {
  return moveBook(slug, BOOKS_OFF_DIR, BOOKS_DIR);
}

export function listOff() {
  if (!existsSync(BOOKS_OFF_DIR)) return [];
  const rows: { slug: string; title: string; author: string; chapters: number }[] = [];
  for (const f of readdirSync(BOOKS_OFF_DIR)) {
    if (!f.endsWith(".json")) continue;
    try {
      const b = readBookFile(join(BOOKS_OFF_DIR, f));
      rows.push({ slug: b.slug, title: b.title, author: b.author, chapters: b.chapters.length });
    } catch {
      /* skip */
    }
  }
  return rows;
}

export type ChapterPatch = { index?: number; f?: string; title?: string; replaceText?: string; appendText?: string; img?: string };
export type BookPatch = { title?: string; author?: string; desc?: string; chips?: string[]; g1?: string; g2?: string; cover?: string; chapter?: ChapterPatch; moveChapter?: { from: number; to: number };
  addChapter?: { afterIndex?: number; title?: string; paragraphs?: string[]; text?: string };
  deleteChapter?: number;
  splitChapter?: { index: number; atParagraph: number };
  mergeChapters?: { index: number };
};

function splitParagraphs(text: string): string[] {
  return text
    .replace(/\r\n/g, "\n")
    .split(/\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/** 编辑书名/作者/简介/标签/配色/封面，或改某章标题、替换/追加正文；随后同步听书数据（不再构建网页）。 */
export function editBook(slug: string, patch: BookPatch, dir: string = BOOKS_DIR) {
  const file = findBookFile(dir, slug);
  if (!file) return { ok: false, error: `No book with slug "${slug}"` };
  const b = readBookFile(file);
  const originalText = JSON.stringify(b);
  const changed: string[] = [];
  if (patch.title !== undefined && patch.title.trim()) { b.title = patch.title.trim(); changed.push("title"); }
  if (patch.author !== undefined && patch.author.trim()) { b.author = patch.author.trim(); changed.push("author"); }
  if (patch.desc !== undefined) { b.desc = patch.desc; changed.push("desc"); }
  if (patch.chips !== undefined) { b.chips = patch.chips; changed.push("chips"); }
  if (patch.g1 !== undefined) { (b as { g1?: string }).g1 = patch.g1; changed.push("g1"); }
  if (patch.g2 !== undefined) { (b as { g2?: string }).g2 = patch.g2; changed.push("g2"); }
  if (patch.cover !== undefined) { (b as { cover?: string }).cover = patch.cover; changed.push("cover"); }
  if (patch.chapter) {
    const c = patch.chapter;
    let idx = typeof c.index === "number" ? c.index : -1;
    if (idx < 0 && c.f) idx = b.chapters.findIndex((ch) => ch.f === c.f);
    if (idx < 0 || idx >= b.chapters.length) return { ok: false, error: `Chapter not found (index must be 0-${b.chapters.length - 1} or pass f like "0005.html")` };
    const ch = b.chapters[idx];
    if (c.title !== undefined && c.title.trim()) { ch.t = c.title.trim(); changed.push(`chapter[${idx}].title`); }
    if (c.replaceText !== undefined) { ch.p = splitParagraphs(c.replaceText); changed.push(`chapter[${idx}].paragraphs`); }
    if (c.appendText !== undefined) { ch.p = ch.p.concat(splitParagraphs(c.appendText)); changed.push(`chapter[${idx}].append`); }
    if (c.img !== undefined) { if (c.img) ch.img = c.img; else delete ch.img; changed.push(`chapter[${idx}].img`); }
  }
  if (patch.moveChapter) {
    const mv = patch.moveChapter;
    const n = b.chapters.length;
    if (!Number.isInteger(mv.from) || !Number.isInteger(mv.to) || mv.from < 0 || mv.from >= n || mv.to < 0 || mv.to >= n) return { ok: false, error: `moveChapter out of range (0-${n - 1})` };
    if (mv.from !== mv.to) {
      const moved = b.chapters.splice(mv.from, 1)[0];
      b.chapters.splice(mv.to, 0, moved);
      changed.push(`chapters.move(${mv.from}->${mv.to})`);
    }
  }
  if (patch.addChapter) {
    const a = patch.addChapter;
    const paras = Array.isArray(a.paragraphs) && a.paragraphs.length ? a.paragraphs : splitParagraphs(String(a.text || ""));
    if (!paras.length) return { ok: false, error: "addChapter needs paragraphs/text (新增章节必须有正文)" };
    const n = b.chapters.length;
    // afterIndex 省略或 -1 = 追加到末尾；0..n-1 = 插到该章之后
    const at = typeof a.afterIndex === "number" && a.afterIndex >= 0 ? Math.min(n - 1, a.afterIndex) : n - 1;
    const idx = at + 1;
    // 新章节用当前时间戳生成不冲突的文件名
    let f = String(idx).padStart(4, "0") + ".html";
    const used = new Set(b.chapters.map((c) => c.f));
    while (used.has(f)) f = "n" + Date.now().toString(36) + f;
    b.chapters.splice(idx, 0, { f, t: String(a.title || "新增章节").trim() || "新增章节", p: paras });
    changed.push(`chapter.add(@${idx})`);
  }
  if (patch.deleteChapter !== undefined) {
    const di = patch.deleteChapter;
    if (!Number.isInteger(di) || di < 0 || di >= b.chapters.length) return { ok: false, error: "deleteChapter index out of range" };
    if (b.chapters.length <= 1) return { ok: false, error: "不能删除最后一章（至少保留一章）" };
    b.chapters.splice(di, 1);
    changed.push(`chapter.delete(${di})`);
  }
  if (patch.splitChapter) {
    const sp = patch.splitChapter, i = sp.index;
    if (!Number.isInteger(i) || i < 0 || i >= b.chapters.length) return { ok: false, error: "splitChapter index out of range" };
    const ch = b.chapters[i], n = ch.p.length;
    if (!Number.isInteger(sp.atParagraph) || sp.atParagraph <= 0 || sp.atParagraph >= n) return { ok: false, error: `atParagraph 需在 1 到 ${n - 1} 之间` };
    const second = { f: "s" + Date.now().toString(36) + i + ".html", t: ch.t + "（续）", p: ch.p.slice(sp.atParagraph) };
    ch.p = ch.p.slice(0, sp.atParagraph);
    b.chapters.splice(i + 1, 0, second);
    changed.push(`chapter.split(${i}@${sp.atParagraph})`);
  }
  if (patch.mergeChapters) {
    const i = patch.mergeChapters.index;
    if (!Number.isInteger(i) || i < 0 || i >= b.chapters.length - 1) return { ok: false, error: "mergeChapters index 需小于章节数-1（向后合并下一章）" };
    const a = b.chapters[i], c = b.chapters[i + 1];
    a.p = a.p.concat(c.p);
    b.chapters.splice(i + 1, 1);
    changed.push(`chapter.merge(${i}+${i + 1})`);
  }
  if (changed.length) { publishSnapshot(slug, originalText); auditLog("edit_book", slug, changed.join(",")); }
  writeFileSync(file, JSON.stringify(b), "utf8");
  resetLibraryCache();
  const build = rebuildSite();
  return {
    ok: true,
    slug,
    changed,
    chapterCount: b.chapters.length,
    rebuilt: build.ok,
    build: build.ok ? build.stdout : build.stderr || build.stdout,
    note: changed.length ? undefined : "没有提供可改的字段（可改 title/author/desc/chips/g1/g2/cover 或 chapter）",
  };
}


/** 写操作审计日志（JSONL，一行一条；文件 /opt/shufang-agent-data/audit.log 可用 EVE_AUDIT_LOG 覆盖） */
function auditLog(action: string, slug: string, detail: string): void {
  try {
    const f = process.env.EVE_AUDIT_LOG || "/opt/shufang-agent-data/audit.log";
    mkdirSync(dirname(f), { recursive: true });
    appendFileSync(f, JSON.stringify({ at: new Date().toISOString(), action, slug, detail: detail.slice(0, 300) }) + "\n", "utf8");
  } catch { /* 审计失败不阻塞主操作 */ }
}

/* ================= 上架新书：创建全新书籍 JSON（AI / 用户） ================= */

export type NewBookChapter = { title: string; paragraphs: string[] };
export type NewBookInput = {
  title: string;
  author?: string;
  desc?: string;
  chips?: string[];
  status?: string;
  g1?: string;
  g2?: string;
  cover?: string;
  slug?: string;
  source?: string;
  chapters: NewBookChapter[];
};

function makeSlug(input: string, title: string): string {
  let base = (input || "").toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  const ascii = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30);
  if (!base) base = ascii || ("book-" + Date.now().toString(36) + "-" + randomBytes(2).toString("hex"));
  const taken = (slug: string) => !!findBookFile(BOOKS_DIR, slug) || !!findBookFile(BOOKS_OFF_DIR, slug);
  let s = base, n = 2;
  while (taken(s)) { s = base + "-" + n; n++; }
  return s;
}

const PALETTE: [string, string][] = [
  ["#8d3b2c", "#c56a52"], ["#1f4e79", "#3f7fb5"], ["#3b5d3a", "#6d9b63"], ["#5b3a7a", "#8a5fb0"],
  ["#7a4b1e", "#b9803a"], ["#2f4858", "#54788f"], ["#6b2d4f", "#a55a82"], ["#4a3b2a", "#8c7450"],
];

/** 上架一本新书：写 JSON → 同步听书数据 → 书架立即可见。 */
export function createBook(input: NewBookInput) {
  const title = String(input.title || "").trim();
  if (!title) return { ok: false, error: "书名不能为空" };
  const chapters = (Array.isArray(input.chapters) ? input.chapters : [])
    .map((c) => ({ t: String((c && c.title) || "未命名章节").trim() || "未命名章节", p: (Array.isArray(c && c.paragraphs) ? c.paragraphs : []).map((x) => String(x).trim()).filter((x) => x.length > 0) }))
    .filter((c) => c.p.length > 0);
  if (!chapters.length) return { ok: false, error: "至少需要一章带正文的内容（chapters[].paragraphs 不能为空）。没有正文就不要上架。" };
  mkdirSync(BOOKS_DIR, { recursive: true });
  const slug = makeSlug(String(input.slug || ""), title);
  const chars = chapters.reduce((n, c) => n + c.p.join("").length, 0);
  const wan = Math.round(chars / 100) / 100;
  const status = String(input.status || "连载中").trim() || "连载中";
  const chips = input.chips && input.chips.length ? input.chips.map((x) => String(x)) : [`${chapters.length} 节`, `${wan} 万字`, status];
  const hash = title.split("").reduce((n, ch) => (n * 31 + ch.codePointAt(0)!) >>> 0, 7);
  const [dg1, dg2] = PALETTE[hash % PALETTE.length];
  const book: Book & { source?: string } = {
    slug, title,
    author: String(input.author || "佚名").trim() || "佚名",
    desc: String(input.desc || ""),
    chips,
    g1: input.g1 || dg1, g2: input.g2 || dg2,
    chapters: chapters.map((c, i) => ({ f: String(i).padStart(4, "0") + ".html", t: c.t, p: c.p })),
  } as Book & { source?: string };
  if (input.cover) (book as { cover?: string }).cover = input.cover;
  if (input.source) book.source = input.source;
  writeFileSync(join(BOOKS_DIR, `${slug}.json`), JSON.stringify(book), "utf8");
  auditLog("create_book", slug, `title=${title}; chapters=${chapters.length}; chars=${chars}`);
  resetLibraryCache();
  const build = rebuildSite();
  return {
    ok: true, slug, title, author: book.author, chapters: chapters.length, wan,
    message: `已上架新书《${title}》（${chapters.length} 节，${wan} 万字）` + (build.ok ? "，听书数据已同步。" : `，但听书数据同步失败：${build.stderr || build.stdout}`),
    onShelfCount: getBooks().length,
  };
}

/** 彻底删除一本书（只能删除 books 或 books_off 里的书，不可恢复） */
/** 写一份历史快照（编辑/删除/下架前调用），保留最近 30 份 */
function publishSnapshot(slug: string, text: string): void {
  try {
    const d = join(BOOKS_HIST_DIR, slug);
    mkdirSync(d, { recursive: true });
    const name = new Date().toISOString().replace(/[:.]/g, "-") + "-" + randomBytes(2).toString("hex") + ".json";
    writeFileSync(join(d, name), text, "utf8");
    const files = readdirSync(d).filter((x) => x.endsWith(".json")).sort();
    while (files.length > 30) { const old = files.shift(); if (old) rmSync(join(d, old), { force: true }); }
  } catch { /* 快照失败不阻塞主操作 */ }
}

/** 删除 = 移入回收站（可 restoreTrash 恢复）；彻底清除用 purgeBook */
export function deleteBook(slug: string): { ok: boolean; message: string } {
  for (const dir of [BOOKS_DIR, BOOKS_OFF_DIR]) {
    const file = findBookFile(dir, slug);
    if (file) {
      if (dir === BOOKS_DIR) { try { publishSnapshot(slug, readFileSync(file, "utf8")); } catch { /* ignore */ } }
      mkdirSync(BOOKS_TRASH_DIR, { recursive: true });
      renameSync(file, join(BOOKS_TRASH_DIR, `${slug}.json`));
      auditLog("delete_book_to_trash", slug, dir === BOOKS_OFF_DIR ? "was_off_shelf" : "was_on_shelf");
      resetLibraryCache();
      const build = rebuildSite();
      return { ok: true, message: `已删除《${slug}》并移入回收站（可 restore_trash / restoreTrash 恢复）` + (build.ok ? "，听书数据已同步。" : `，但听书数据同步失败：${build.stderr || build.stdout}`) };
    }
  }
  return { ok: false, message: `No book with slug "${slug}"` };
}

export function purgeBook(slug: string): { ok: boolean; message: string } {
  let removed = false;
  for (const dir of [BOOKS_DIR, BOOKS_OFF_DIR, BOOKS_TRASH_DIR]) {
    const file = findBookFile(dir, slug);
    if (file) { rmSync(file, { force: true }); removed = true; }
  }
  if (!removed) return { ok: false, message: `No book with slug "${slug}"` };
  // 清理该书的资源与历史：封面、插图目录、历史快照（避免残留孤儿文件）
  try {
    const assets = process.env.SHUDAN_ASSETS_DIR || "/srv/shudan-assets";
    const covers = join(assets, "covers");
    if (existsSync(covers)) for (const f of readdirSync(covers)) if (f.startsWith(slug + ".")) rmSync(join(covers, f), { force: true });
    const adir = join(assets, slug);
    if (existsSync(adir)) rmSync(adir, { recursive: true, force: true });
    const hdir = join(BOOKS_HIST_DIR, slug);
    if (existsSync(hdir)) rmSync(hdir, { recursive: true, force: true });
  } catch { /* 资源清理失败不阻塞 */ }
  auditLog("purge_book", slug, "permanent");
  resetLibraryCache(); rebuildSite();
  return { ok: true, message: `已从回收站彻底清除《${slug}》（不可恢复，封面/插图/历史快照已一并清理）` };
}

export function listTrash() {
  if (!existsSync(BOOKS_TRASH_DIR)) return [] as { slug: string; title: string; author: string; chapters: number }[];
  const out: { slug: string; title: string; author: string; chapters: number }[] = [];
  for (const f of readdirSync(BOOKS_TRASH_DIR)) {
    if (!f.endsWith(".json")) continue;
    try { const b = readBookFile(join(BOOKS_TRASH_DIR, f)); out.push({ slug: b.slug, title: b.title, author: b.author, chapters: b.chapters.length }); } catch { /* skip */ }
  }
  return out;
}

export function restoreTrash(slug: string): { ok: boolean; message: string } {
  const file = findBookFile(BOOKS_TRASH_DIR, slug);
  if (!file) return { ok: false, message: `回收站里没有 "${slug}"` };
  if (findBookFile(BOOKS_DIR, slug)) return { ok: false, message: `书架上已有同 slug 的书：${slug}` };
  mkdirSync(BOOKS_DIR, { recursive: true });
  renameSync(file, join(BOOKS_DIR, `${slug}.json`));
  resetLibraryCache(); const build = rebuildSite();
  return { ok: true, message: `已从回收站恢复《${slug}》` + (build.ok ? "，听书数据已同步。" : `，但听书数据同步失败：${build.stderr || build.stdout}`) };
}

export function listHistory(slug: string) {
  const d = join(BOOKS_HIST_DIR, slug);
  if (!existsSync(d)) return [] as { snapshot: string; bytes: number }[];
  return readdirSync(d).filter((f) => f.endsWith(".json")).sort().reverse().map((f) => ({ snapshot: f, bytes: statSync(join(d, f)).size }));
}

/** 回滚到某个历史快照（默认最近一份）。会先把当前版本也存一份快照。 */
export function rollbackBook(slug: string, snapshot?: string): { ok: boolean; message: string } {
  const d = join(BOOKS_HIST_DIR, slug);
  if (!existsSync(d)) return { ok: false, message: `没有《${slug}》的历史快照` };
  const names = readdirSync(d).filter((x) => x.endsWith(".json"));
  if (!names.length) return { ok: false, message: "没有历史快照" };
  let pick = snapshot && names.includes(snapshot) ? snapshot : names.sort().slice(-1)[0];
  const text = readFileSync(join(d, pick), "utf8");
  const cur = findBookFile(BOOKS_DIR, slug) || findBookFile(BOOKS_OFF_DIR, slug);
  if (cur) { try { publishSnapshot(slug, readFileSync(cur, "utf8")); } catch { /* ignore */ } }
  mkdirSync(BOOKS_DIR, { recursive: true });
  writeFileSync(join(BOOKS_DIR, `${slug}.json`), text, "utf8");
  for (const dir of [BOOKS_OFF_DIR, BOOKS_TRASH_DIR]) { const f = findBookFile(dir, slug); if (f) rmSync(f, { force: true }); }
  auditLog("rollback_book", slug, `snapshot=${pick}`);
  resetLibraryCache(); const build = rebuildSite();
  return { ok: true, message: `已把《${slug}》回滚到快照 ${pick}` + (build.ok ? "，听书数据已同步。" : `，但听书数据同步失败：${build.stderr || build.stdout}`) };
}

/** 全书查找/替换（preview=true 只统计不写入）。返回命中次数与涉及章节。 */
export function replaceInBook(slug: string, find: string, replace: string, apply: boolean) {
  if (!find) return { ok: false, error: "find 不能为空" };
  const file = findBookFile(BOOKS_DIR, slug);
  if (!file) return { ok: false, error: `No book with slug "${slug}" on the shelf` };
  const b = readBookFile(file); const originalText = JSON.stringify(b);
  let total = 0; const chaptersHit: number[] = [];
  for (let i = 0; i < b.chapters.length; i++) {
    const ch = b.chapters[i]; let hit = 0;
    ch.p = ch.p.map((para) => { const c = para.split(find).length - 1; hit += c; return apply ? para.split(find).join(replace) : para; });
    if (hit > 0) { chaptersHit.push(i); total += hit; }
  }
  if (!apply || total === 0) return { ok: true, slug, find, replace: apply ? replace : undefined, occurrences: total, chapters: chaptersHit, applied: false, preview: true };
  publishSnapshot(slug, originalText); auditLog("replace_all", slug, `occurrences=${total}; find=${find.slice(0, 40)}`);
  writeFileSync(file, JSON.stringify(b), "utf8"); resetLibraryCache(); const build = rebuildSite();
  return { ok: true, slug, occurrences: total, chapters: chaptersHit, applied: true, rebuilt: build.ok };
}
