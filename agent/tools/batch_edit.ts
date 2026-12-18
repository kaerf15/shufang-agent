import { defineTool } from "eve/tools";
import { z } from "zod";
import { deleteBook, replaceInBook, shelfOff, shelfOn } from "../lib/manage";
import { getBooks } from "../lib/library";

export default defineTool({
  description:
    "批量操作：action=shelf_off / shelf_on / delete（移入回收站）对多个 slug 批量执行；action=replace 对一本书全书做查找替换（默认只预览：返回命中次数和涉及章节，不改数据；确认后传 apply:true 才真正替换，改前会自动存历史快照）。",
  inputSchema: z.object({
    action: z.enum(["shelf_off", "shelf_on", "delete", "replace"]),
    slugs: z.array(z.string()).optional().describe("批量 shelf_off / shelf_on / delete 的 slug 列表"),
    slug: z.string().optional().describe("replace 的书 slug"),
    find: z.string().optional().describe("replace：要查找的原文"),
    replace: z.string().optional().describe("replace：替换成的新文本（可为空字符串=删除）"),
    apply: z.boolean().optional().describe("replace：false/不传=只预览；true=真正应用"),
  }),
  execute({ action, slugs, slug, find, replace, apply }) {
    if (action === "replace") {
      if (!slug || !find) return { ok: false, error: "replace 需要 slug 与 find" };
      return replaceInBook(slug, find, replace || "", apply === true);
    }
    const list = [...new Set(slugs || [])];
    if (!list.length) return { ok: false, error: "需要 slugs 数组（可用 list_books 查 slug）" };
    const done: unknown[] = [], failed: unknown[] = [];
    for (const s of list) {
      const r = action === "shelf_off" ? shelfOff(s) : action === "shelf_on" ? shelfOn(s) : deleteBook(s);
      ((r as { ok?: boolean }).ok ? done : failed).push({ slug: s, result: r });
    }
    return { ok: failed.length === 0, done: done.length, failed: failed.length, details: { done, failed }, onShelfCount: getBooks().length };
  },
});
