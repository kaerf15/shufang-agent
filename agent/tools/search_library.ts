import { defineTool } from "eve/tools";
import { z } from "zod";
import { searchLibrary } from "../lib/library";

export default defineTool({
  description:
    "Full-text search inside 书架's book chapters. Returns the best matching chapters with book slug, chapter index, chapter title and a short snippet. Use it to answer questions about plots, characters, wording, endings, specific scenes. Then call read_chapter to read the actual chapter if you need details.",
  inputSchema: z.object({
    query: z.string().min(1).describe("What to look for, e.g. character names, plot keywords, a phrase"),
    slug: z.string().optional().describe("Restrict the search to one book slug"),
    limit: z.number().int().min(1).max(8).optional().describe("Max results, default 6"),
  }),
  execute({ query, slug, limit }) {
    const res = searchLibrary(query, slug, limit ?? 6);
    const books = [...new Set(res.hits.map((h) => h.slug))].slice(0, 3);
    return {
      query,
      terms: res.terms,
      hits: res.hits.map((h) => ({
        slug: h.slug,
        book: h.book,
        author: h.author,
        index: h.index,
        chapterTitle: h.chapterTitle,
        score: h.score,
        snippet: h.snippet,
      })),
      hint: res.hits.length
        ? "Use read_chapter(slug, index) to read a chapter fully. Index is 0-based."
        : "No match. Try shorter keywords, another character name, or list_books to check available titles.",
    };
  },
});
