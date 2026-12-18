import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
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
  resetLibraryCache();
  const build = rebuildSite();
  return {
    ok: true, slug, title, author: book.author, chapters: chapters.length, wan,
    message: `已上架新书《${title}》（${chapters.length} 节，${wan} 万字）` + (build.ok ? "，听书数据已同步。" : `，但听书数据同步失败：${build.stderr || build.stdout}`),
    onShelfCount: getBooks().length,
  };
}

/** 彻底删除一本书（只能删除 books 或 books_off 里的书，不可恢复） */
export function deleteBook(slug: string): { ok: boolean; message: string } {
  for (const dir of [BOOKS_DIR, BOOKS_OFF_DIR]) {
    const file = findBookFile(dir, slug);
    if (file) {
      rmSync(file, { force: true });
      resetLibraryCache();
      const build = rebuildSite();
      return { ok: true, message: `已彻底删除《${slug}》` + (build.ok ? "，听书数据已同步。" : `，但听书数据同步失败：${build.stderr || build.stdout}`) };
    }
  }
  return { ok: false, message: `No book with slug "${slug}"` };
}
