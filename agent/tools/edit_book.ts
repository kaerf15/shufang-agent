import { defineTool } from "eve/tools";
import { z } from "zod";
import { editBook } from "../lib/manage";

export default defineTool({
  description:
    "Edit a book in 书架: metadata (title, author, desc, chips, g1/g2 theme colors, cover) and/or one chapter (by 0-based index or f like 0005.html): change chapter title, replace its paragraphs (replaceText, newline separated) or append paragraphs (appendText). Saves the JSON in the library, rebuilds the TTS reading data, and the App shows the change immediately. Use read_chapter first to inspect original text before changing it.",
  inputSchema: z.object({
    slug: z.string().min(1),
    title: z.string().optional(),
    author: z.string().optional(),
    desc: z.string().optional(),
    chips: z.array(z.string()).optional().describe('e.g. ["147 节","30.8 万字","已完结"]'),
    g1: z.string().optional().describe("Cover gradient start color like #8d3b2c"),
    g2: z.string().optional().describe("Cover gradient end color like #c56a52"),
    cover: z.string().optional().describe("Cover image URL/path like /books/assets/covers/<slug>.png"),
    chapter: z
      .object({
        index: z.number().int().min(0).optional(),
        f: z.string().optional().describe('Chapter file name like "0005.html"'),
        title: z.string().optional(),
        replaceText: z.string().optional().describe("Replace the whole chapter body with these paragraphs (separate by newline)"),
        appendText: z.string().optional().describe("Append these paragraphs to the end of the chapter (separate by newline)"),
        img: z.string().optional().describe("Illustration file name under assets/<slug>/ (set) or empty string to remove"),
      })
      .optional(),
    moveChapter: z.object({ from: z.number().int().min(0), to: z.number().int().min(0) }).optional().describe("Move chapter at 0-based index from to index to (reorder chapters)"),
    addChapter: z.object({ afterIndex: z.number().int().min(-1).optional().describe("Insert after this 0-based index; omit/ -1 to append at end"), title: z.string().optional(), paragraphs: z.array(z.string()).optional(), text: z.string().optional().describe("整章正文，换行分段（与 paragraphs 二选一）") }).optional().describe("新增一章"),
    addChapters: z.array(z.object({ title: z.string().optional(), paragraphs: z.array(z.string()).optional(), text: z.string().optional() })).optional().describe("一次追加多章：[{title, paragraphs|text}]（批量上架大部头时优先使用，一次调用提交多章）"),
    deleteChapter: z.number().int().min(0).optional().describe("删除第 index 章（至少保留一章）"),
    splitChapter: z.object({ index: z.number().int().min(0), atParagraph: z.number().int().min(1) }).optional().describe("把第 index 章从第 atParagraph 段前拆成两章（0 起始段落号）"),
    mergeChapters: z.object({ index: z.number().int().min(0) }).optional().describe("把第 index 章与下一章合并（保留前章标题）"),
  }),
  execute(input) {
    const { slug, ...patch } = input;
    return editBook(slug, patch);
  },
});
