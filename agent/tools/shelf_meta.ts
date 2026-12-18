import { defineTool } from "eve/tools";
import { z } from "zod";
import { getShelfMeta, updateShelfMeta } from "../lib/shelfmeta";

export default defineTool({
  description: "书架自定义布局：把书置顶(pin)、取消置顶(unpin)、移到最前(move_top)、移出置顶(move_bottom)、分组(group, 如 仙侠/纯爱/待读)、取消分组(ungroup)，或 list 查看当前置顶与分组。",
  inputSchema: z.object({
    action: z.enum(["list", "pin", "unpin", "move_top", "move_bottom", "group", "ungroup"]),
    slug: z.string().optional().describe("书 slug（list 不需要）"),
    group: z.string().optional().describe("group 时的分组名"),
  }),
  execute({ action, slug, group }) {
    if (action === "list") return getShelfMeta();
    if (!slug) return { ok: false, error: "需要 slug" };
    try {
      return { ok: true, meta: updateShelfMeta({ action, slug, group }) };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  },
});
