import { defineTool } from "eve/tools";
import { z } from "zod";
import { getBooks } from "../lib/library";
import { deleteBook, listHistory, listOff, listTrash, purgeBook, restoreTrash, rollbackBook, shelfOff, shelfOn } from "../lib/manage";

export default defineTool({
  description:
    "Manage which books are on the 书架 shelf. action=shelf_off: 下架（移到 books_off，可恢复，不删内容）。action=shelf_on: 重新上架已下架的书。action=list_off: 看已下架的书。action=delete: 删除并移入回收站（可用 restore_trash 恢复）；action=purge: 从回收站彻底清除（不可恢复，仅用户明确要求时）；action=list_trash / restore_trash / list_history / rollback（回滚最近快照）管理回收站与历史版本。要上架一本全新的书请用 create_book。变更后 list_books / search_library 立即反映。",
  inputSchema: z.object({
    action: z.enum(["shelf_off", "shelf_on", "list_off", "delete", "purge", "list_trash", "restore_trash", "list_history", "rollback"]),
    slug: z.string().optional().describe("Book slug"),
    snapshot: z.string().optional().describe("rollback 用：历史快照文件名（不传则回滚到最近一份）"),
  }),
  execute({ action, slug, snapshot }) {
    if (action === "list_off") return { offShelf: listOff(), onShelfCount: getBooks().length };
    if (action === "list_trash") return { trash: listTrash(), onShelfCount: getBooks().length };
    if (!slug) return { ok: false, error: "slug is required for this action. Use list_books to find slugs." };
    if (action === "delete") return { ...deleteBook(slug), onShelfCount: getBooks().length };
    if (action === "purge") return { ...purgeBook(slug), onShelfCount: getBooks().length };
    if (action === "restore_trash") return { ...restoreTrash(slug), onShelfCount: getBooks().length };
    if (action === "list_history") return { slug, history: listHistory(slug) };
    if (action === "rollback") return { ...rollbackBook(slug, snapshot), onShelfCount: getBooks().length };
    const res = action === "shelf_off" ? shelfOff(slug) : shelfOn(slug);
    return { ...res, onShelfCount: getBooks().length, offShelf: listOff().map((b) => b.slug) };
  },
});
