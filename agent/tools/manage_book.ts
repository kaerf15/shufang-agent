import { defineTool } from "eve/tools";
import { z } from "zod";
import { getBooks } from "../lib/library";
import { listOff, shelfOff, shelfOn } from "../lib/manage";

export default defineTool({
  description:
    "Manage which books are on the 书架 shelf. action=shelf_off: take a book off the shelf (moved to books_off, recoverable, not deleted, static site rebuilt). action=shelf_on: put a previously off-shelf book back. action=list_off: show off-shelf books. After shelf changes the list_books / search_library tools immediately reflect it.",
  inputSchema: z.object({
    action: z.enum(["shelf_off", "shelf_on", "list_off"]),
    slug: z.string().optional().describe("Book slug (required for shelf_off / shelf_on)"),
  }),
  execute({ action, slug }) {
    if (action === "list_off") return { offShelf: listOff(), onShelfCount: getBooks().length };
    if (!slug) return { ok: false, error: "slug is required for shelf_off / shelf_on. Use list_books to find slugs." };
    const res = action === "shelf_off" ? shelfOff(slug) : shelfOn(slug);
    return { ...res, onShelfCount: getBooks().length, offShelf: listOff().map((b) => b.slug) };
  },
});
