import { readdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";

export type Chapter = { f?: string; t: string; p: string[]; img?: string };
export type Book = {
  slug: string;
  title: string;
  author: string;
  desc?: string;
  chips?: string[];
  chapters: Chapter[];
};
export type CatalogEntry = {
  no?: string;
  name: string;
  author?: string;
  wan?: string;
  status?: string;
  href?: string;
  site?: string;
};

const BOOKS_DIR = process.env.BOOKS_DIR || "/srv/books-src/data/books";
const CATALOG_PATH = process.env.CATALOG_PATH || "/srv/books-src/data/catalog.json";

let booksCache: Book[] | null = null;
let catalogCache: CatalogEntry[] | null = null;
type BookFileMeta = { file: string; mtimeMs: number; size: number };
let bookMeta = new WeakMap<Book, BookFileMeta>();

export type TocEntry = { i: number; t: string; f: string };
const TOC_CACHE_MAX = 100;
let tocCache = new Map<string, { mtimeMs: number; size: number; toc: TocEntry[] }>();

export function getBooks(): Book[] {
  if (booksCache) return booksCache;
  if (!existsSync(BOOKS_DIR)) return [];
  const files = readdirSync(BOOKS_DIR).filter((f) => f.endsWith(".json") && !f.endsWith(".bak"));
  const books: Book[] = [];
  for (const f of files) {
    try {
      const file = join(BOOKS_DIR, f);
      const st = statSync(file);
      const b = JSON.parse(readFileSync(file, "utf8")) as Book;
      if (b && b.slug && Array.isArray(b.chapters)) {
        bookMeta.set(b, { file, mtimeMs: st.mtimeMs, size: st.size });
        books.push(b);
      }
    } catch {
      /* skip unreadable book */
    }
  }
  books.sort((a, b) => b.chapters.length - a.chapters.length);
  booksCache = books;
  return books;
}

export function getBookBySlug(slug: string): Book | null {
  const s = String(slug || "").trim();
  if (!s) return null;
  return getBooks().find((b) => b.slug === s) || null;
}

export function getCatalog(): CatalogEntry[] {
  if (catalogCache) return catalogCache;
  try {
    const parsed = JSON.parse(readFileSync(CATALOG_PATH, "utf8")) as unknown;
    catalogCache = Array.isArray(parsed)
      ? parsed.filter((r): r is CatalogEntry => !!r && typeof r === "object")
      : [];
  } catch {
    catalogCache = [];
  }
  return catalogCache;
}

export function resetLibraryCache() {
  booksCache = null;
  catalogCache = null;
  bookMeta = new WeakMap<Book, BookFileMeta>();
  tocCache.clear();
}

/** 按 slug+mtimeMs 缓存目录投影（上限 100 条）；返回逐项拷贝，调用方修改不会污染缓存。 */
export function getBookToc(slug: string): TocEntry[] | null {
  const book = getBooks().find((b) => b.slug === slug);
  if (!book) return null;
  const meta = bookMeta.get(book);
  const mtimeMs = meta?.mtimeMs ?? 0;
  const size = meta?.size ?? 0;
  let entry = tocCache.get(slug);
  if (!entry || entry.mtimeMs !== mtimeMs || entry.size !== size) {
    entry = {
      mtimeMs,
      size,
      toc: book.chapters.map((c, i) => ({ i, t: c.t, f: c.f || "" })),
    };
  }
  // 刷新 LRU 顺序并淘汰最久未用的条目
  tocCache.delete(slug);
  tocCache.set(slug, entry);
  if (tocCache.size > TOC_CACHE_MAX) {
    const oldest = tocCache.keys().next().value;
    if (oldest !== undefined) tocCache.delete(oldest);
  }
  return entry.toc.map((x) => ({ ...x }));
}

export function bookStats(b: Book) {
  const chars = b.chapters.reduce((n, c) => n + (c.p || []).join("").length, 0);
  return {
    slug: b.slug,
    title: b.title,
    author: b.author,
    chapters: b.chapters.length,
    wan: Math.round(chars / 1000) / 10,
    status: b.chips?.[2] || "",
    desc: (b.desc || "").slice(0, 140),
    cover: (b as { cover?: string }).cover || "",
  };
}

function isCjk(code: number) {
  return (code >= 0x4e00 && code <= 0x9fff) || (code >= 0x3400 && code <= 0x4dbf);
}

/** 把查询拆成检索词：中文用二元组，英文/数字按词 */
export function queryTerms(query: string): string[] {
  const q = query.toLowerCase().replace(/[\s\u3000]+/g, " ").trim();
  const terms = new Set<string>();
  const runs = q.match(/[\u4e00-\u9fff\u3400-\u4dbf]+|[a-z0-9]+/g) || [];
  for (const run of runs) {
    if (isCjk(run.charCodeAt(0))) {
      if (run.length === 1) terms.add(run);
      else {
        for (let i = 0; i < run.length - 1; i++) terms.add(run.slice(i, i + 2));
      }
    } else if (run.length >= 2) {
      terms.add(run);
    }
  }
  if (terms.size === 0 && q) terms.add(q);
  return [...terms].slice(0, 16);
}

function countOccurrences(hay: string, needle: string, cap = 40): { count: number; first: number } {
  let count = 0;
  let first = -1;
  let from = 0;
  while (count < cap) {
    const i = hay.indexOf(needle, from);
    if (i < 0) break;
    if (first < 0) first = i;
    count++;
    from = i + needle.length;
  }
  return { count, first };
}

export type Hit = {
  slug: string;
  book: string;
  author: string;
  index: number;
  chapterTitle: string;
  score: number;
  snippet: string;
};

export function searchLibrary(query: string, slug?: string, limit = 6): { hits: Hit[]; terms: string[] } {
  const terms = queryTerms(query);
  if (terms.length === 0) return { hits: [], terms };
  const books = getBooks().filter((b) => !slug || b.slug === slug);
  const hits: Hit[] = [];
  for (const book of books) {
    for (let ci = 0; ci < book.chapters.length; ci++) {
      const ch = book.chapters[ci];
      const text = (ch.p || []).join("");
      const lower = text.toLowerCase();
      let score = 0;
      let firstPos = -1;
      let matched = 0;
      for (const term of terms) {
        const { count, first } = countOccurrences(lower, term);
        if (count > 0) {
          matched++;
          score += count * Math.min(3, term.length);
          if (firstPos < 0 || first < firstPos) firstPos = first;
        }
      }
      if (matched === 0) continue;
      // 需要覆盖一定比例的检索词，避免单字噪声
      if (terms.length >= 3 && matched < 2) continue;
      const titleHit = terms.some((t) => (ch.t || "").toLowerCase().includes(t));
      if (titleHit) score += 8;
      const s = Math.max(0, firstPos - 70);
      const snippet = (s > 0 ? "…" : "") + text.slice(s, s + 220).replace(/\s+/g, " ").trim() + "…";
      hits.push({
        slug: book.slug,
        book: book.title,
        author: book.author,
        index: ci,
        chapterTitle: ch.t,
        score: Math.round(score * 100) / 100,
        snippet,
      });
    }
  }
  hits.sort((a, b) => b.score - a.score);
  const cap = Number.isFinite(limit) ? Math.max(0, Math.min(Math.trunc(limit), 8)) : 0;
  return { hits: hits.slice(0, cap), terms };
}

export function readChapter(slug: string, index: number, maxChars = 18000) {
  const book = getBooks().find((b) => b.slug === slug);
  if (!book) return { error: `No book with slug ${slug}` };
  if (!Number.isInteger(index) || index < 0 || index >= book.chapters.length) {
    return { error: `Chapter index out of range (0-${book.chapters.length - 1})` };
  }
  const ch = book.chapters[index];
  const text = (ch.p || []).join("\n");
  return {
    slug,
    title: book.title,
    author: book.author,
    index,
    chapterTitle: ch.t,
    totalParagraphs: (ch.p || []).length,
    chars: text.length,
    truncated: text.length > maxChars,
    text: text.slice(0, maxChars),
  };
}

export function searchCatalog(query?: string) {
  const catalog = getCatalog();
  const q = (query || "").trim().toLowerCase();
  const rows = catalog.filter((r) => {
    if (!q) return true;
    return (r.name || "").toLowerCase().includes(q) || (r.author || "").toLowerCase().includes(q);
  });
  const pending = catalog.filter((r) => r.status !== "已上架").length;
  return {
    totalCatalogEntries: catalog.length,
    listedCount: catalog.filter((r) => r.status === "已上架").length,
    pendingCount: pending,
    matches: rows.slice(0, 40).map((r) => ({
      no: r.no,
      name: r.name,
      author: r.author,
      wan: r.wan,
      status: r.status,
      site: r.site,
      href: r.href,
    })),
    truncated: rows.length > 40,
  };
}
