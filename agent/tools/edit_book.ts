import { defineTool } from "eve/tools";
import { z } from "zod";
import { editBook } from "../lib/manage";

export default defineTool({
  description:
    "Edit a book in 书房: metadata (title, author, desc, chips, g1/g2 theme colors, cover) and/or one chapter (by 0-based index or f like 0005.html): change chapter title, replace its paragraphs (replaceText, newline separated) or append paragraphs (appendText). Saves the JSON in the library and rebuilds the static site. Use read_chapter first to inspect original text before changing it.",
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
      })
      .optional(),
  }),
  execute(input) {
    const { slug, ...patch } = input;
    return editBook(slug, patch);
  },
});
