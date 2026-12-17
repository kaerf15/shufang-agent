import { defineTool } from "eve/tools";
import { z } from "zod";
import { bookStats, getBooks } from "../lib/library";

export default defineTool({
  description:
    "List the books currently in 书架 (the user's library). You can pass a keyword to filter by title or author. Call this when you need to know what books exist or which slug to pass to search_library / read_chapter.",
  inputSchema: z.object({
    query: z.string().optional().describe("Optional keyword to filter book titles or authors"),
  }),
  execute({ query }) {
    const q = (query || "").trim().toLowerCase();
    const all = getBooks();
    const rows = all
      .map(bookStats)
      .filter((b) => !q || b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q));
    return { totalBooks: all.length, matched: rows.length, books: rows };
  },
});
