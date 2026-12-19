import { defineTool } from "eve/tools";
import { z } from "zod";
import { getBooks, readChapter } from "../lib/library";

const DEFAULT_MAX_CHARS = 6000;
const MAX_MAX_CHARS = 18000;

export default defineTool({
  description:
    "一次读多章，问答时优先用它代替多次 read_chapter。按 book slug 和 0 起始章节索引数组（1–10 个整数）批量读取章节标题与正文；每章默认最多返回 6000 字（可用 maxChars 调整，最大 18000），长章会截断并标记 truncated。单章读取失败只在对应章节返回 error，不影响其它章。",
  inputSchema: z.object({
    slug: z.string().min(1).describe("Book slug, e.g. huangchaomishi"),
    indices: z
      .array(z.number().int().min(0))
      .min(1)
      .max(10)
      .describe("0-based chapter indices, 1 to 10 items (as returned by search_library)"),
    maxChars: z
      .number()
      .int()
      .min(1)
      .max(MAX_MAX_CHARS)
      .optional()
      .describe("Per-chapter body truncation limit in chars (default 6000, max 18000)"),
  }),
  execute({ slug, indices, maxChars }) {
    const limit = maxChars ?? DEFAULT_MAX_CHARS;
    const book = getBooks().find((b) => b.slug === slug);
    const chapters = indices.map((index) => {
      const r = readChapter(slug, index, limit);
      if ("error" in r) {
        return { index, chapterTitle: "", chars: 0, truncated: false, error: r.error };
      }
      return {
        index: r.index,
        chapterTitle: r.chapterTitle,
        totalParagraphs: r.totalParagraphs,
        chars: r.chars,
        truncated: r.truncated,
        text: r.text,
      };
    });
    return { slug, title: book?.title ?? "", total: book?.chapters.length ?? 0, chapters };
  },
});
