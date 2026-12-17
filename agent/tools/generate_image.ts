import { defineTool } from "eve/tools";
import { z } from "zod";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { generateWithDuomi } from "../lib/imagegen";
import { rebuildSite } from "../lib/manage";
import type { Book } from "../lib/library";

const BOOKS_DIR = process.env.BOOKS_DIR || "/srv/books-src/data/books";
const ASSETS_DIR = process.env.ASSETS_DIR || "/srv/books-src/assets";

function findBookFile(slug: string): { file: string; book: Book } | null {
  if (!existsSync(BOOKS_DIR)) return null;
  for (const f of readdirSync(BOOKS_DIR)) {
    if (!f.endsWith(".json")) continue;
    try {
      const file = join(BOOKS_DIR, f);
      const book = JSON.parse(readFileSync(file, "utf8")) as Book;
      if (book.slug === slug) return { file, book };
    } catch { /* skip */ }
  }
  return null;
}

export default defineTool({
  description:
    "Generate an image with 多米 (duomiapi, default gpt-image-2.5-sunburst) and save it into 书房 assets. Use kind=cover with slug to make a book cover (saved to assets/covers/<slug>.<ext>, set as the book's cover, rebuilds the site). Use kind=illustration with slug + chapter (0-based index) to draw an illustration for that chapter and attach it (chapters[i].img), rebuilds the site. Use kind=custom (with a short English file name) for other pictures. Write a rich visual prompt yourself (scene, characters, mood, lighting, colors, style; no text/watermark in image).",
  inputSchema: z.object({
    kind: z.enum(["cover", "illustration", "custom"]).describe("What the image is for"),
    prompt: z.string().min(4).describe("Detailed image prompt (English is fine; include mood, lighting, style; ask for no text/watermark)"),
    slug: z.string().optional().describe("Book slug (required for cover / illustration)"),
    chapter: z.number().int().min(0).optional().describe("0-based chapter index for illustration"),
    name: z.string().optional().describe("For custom: short file name slug (a-z0-9-)"),
    size: z.enum(["3:4", "4:3", "9:16", "16:9", "1:1", "2:3"]).optional(),
    model: z.enum(["gpt-image-2.5-sunburst", "gpt-image-2.5-flare", "gpt-image-2"]).optional(),
  }),
  async execute({ kind, prompt, slug, chapter, name, size, model }) {
    let finalPrompt = prompt.trim();
    if (!/no (text|lettering|watermark)|without text|不要.*文字/i.test(finalPrompt)) {
      finalPrompt += " — high quality illustration, cinematic lighting, rich detail, no text, no letters, no watermark, no caption.";
    }
    const chosenSize = size || (kind === "cover" ? "3:4" : kind === "illustration" ? "4:3" : "1:1");

    if (kind === "cover" || kind === "illustration") {
      if (!slug) return { ok: false, error: "slug is required for cover / illustration" };
      const found = findBookFile(slug);
      if (!found) return { ok: false, error: `No book with slug "${slug}" on the shelf (use list_books to check).` };
      if (!finalPrompt.includes(found.book.title)) finalPrompt = `Chinese web-novel ${kind} for 《${found.book.title}》 by ${found.book.author}. Genre/vibe: ${(found.book.chips || []).join(", ")}. ${found.book.desc || ""}\n${finalPrompt}`;

      const gen = await generateWithDuomi({ prompt: finalPrompt, size: chosenSize, model });
      if (!gen.ok) return gen;

      if (kind === "cover") {
        const dir = join(ASSETS_DIR, "covers");
        mkdirSync(dir, { recursive: true });
        const filename = `${slug}.${gen.ext}`;
        writeFileSync(join(dir, filename), gen.buffer);
        // 删掉旧的同 slug 其它后缀封面，避免歧义
        for (const f of readdirSync(dir)) if (f.startsWith(slug + ".") && f !== filename) { try { rmSync(join(dir, f), { force: true }); } catch { /* ignore */ } }
        const publicUrl = `/books/assets/covers/${filename}`;
        (found.book as { cover?: string }).cover = publicUrl;
        writeFileSync(found.file, JSON.stringify(found.book), "utf8");
        const build = rebuildSite();
        return { ok: true, kind: "cover", image: publicUrl, slug, bytes: gen.buffer.length, taskId: gen.taskId, rebuilt: build.ok, note: build.ok ? "封面已生成并设为该书封面，静态站已重建" : `封面已保存但重建失败：${build.stderr}` };
      }

      if (chapter === undefined || chapter < 0 || chapter >= found.book.chapters.length) {
        return { ok: false, error: `chapter is required for illustration (0-${found.book.chapters.length - 1})` };
      }
      const dir = join(ASSETS_DIR, slug);
      mkdirSync(dir, { recursive: true });
      const filename = `ch${String(chapter).padStart(4, "0")}-${randomBytes(3).toString("hex")}.${gen.ext}`;
      writeFileSync(join(dir, filename), gen.buffer);
      found.book.chapters[chapter].img = filename;
      writeFileSync(found.file, JSON.stringify(found.book), "utf8");
      const build = rebuildSite();
      const publicUrl = `/books/assets/${slug}/${filename}`;
      return { ok: true, kind: "illustration", image: publicUrl, slug, chapter, chapterTitle: found.book.chapters[chapter].t, bytes: gen.buffer.length, taskId: gen.taskId, rebuilt: build.ok, note: build.ok ? "插图已生成并挂到该章，静态站已重建" : `插图已保存但重建失败：${build.stderr}` };
    }

    // custom
    const gen = await generateWithDuomi({ prompt: finalPrompt, size: chosenSize, model });
    if (!gen.ok) return gen;
    const dir = join(ASSETS_DIR, "generated");
    mkdirSync(dir, { recursive: true });
    const safe = (name || "img").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40) || "img";
    const filename = `${safe}-${Date.now().toString(36)}.${gen.ext}`;
    writeFileSync(join(dir, filename), gen.buffer);
    const build = rebuildSite();
    return { ok: true, kind: "custom", image: `/books/assets/generated/${filename}`, bytes: gen.buffer.length, taskId: gen.taskId, rebuilt: build.ok };
  },
});
