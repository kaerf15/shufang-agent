import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { getBooks, resetLibraryCache, type Book } from "./library";

const BOOKS_DIR = process.env.BOOKS_DIR || "/srv/books-src/data/books";
const BOOKS_OFF_DIR = process.env.BOOKS_OFF_DIR || join(dirname(BOOKS_DIR), "books_off");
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
export type BookPatch = { title?: string; author?: string; desc?: string; chips?: string[]; g1?: string; g2?: string; cover?: string; chapter?: ChapterPatch; moveChapter?: { from: number; to: number } };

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

