import { defineTool } from "eve/tools";
import { z } from "zod";
import { getBooks } from "../lib/library";
import { deleteBook, listOff, shelfOff, shelfOn } from "../lib/manage";

export default defineTool({
  description:
    "Manage which books are on the 书架 shelf. action=shelf_off: 下架（移到 books_off，可恢复，不删内容）。action=shelf_on: 重新上架已下架的书。action=list_off: 看已下架的书。action=delete: 彻底删除（不可恢复，仅在用户明确要求“彻底删除”时用；普通下架用 shelf_off）。要上架一本全新的书请用 create_book。变更后 list_books / search_library 立即反映。",
  inputSchema: z.object({
    action: z.enum(["shelf_off", "shelf_on", "list_off", "delete"]),
    slug: z.string().optional().describe("Book slug (required for shelf_off / shelf_on)"),
  }),
  execute({ action, slug }) {
    if (action === "list_off") return { offShelf: listOff(), onShelfCount: getBooks().length };
    if (!slug) return { ok: false, error: "slug is required for shelf_off / shelf_on / delete. Use list_books to find slugs." };
    if (action === "delete") return { ...deleteBook(slug), onShelfCount: getBooks().length };
    const res = action === "shelf_off" ? shelfOff(slug) : shelfOn(slug);
    return { ...res, onShelfCount: getBooks().length, offShelf: listOff().map((b) => b.slug) };
  },
});
