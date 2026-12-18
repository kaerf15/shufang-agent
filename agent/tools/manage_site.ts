import { defineTool } from "eve/tools";
import { z } from "zod";
import { removeSiteByKey, updateSite } from "../lib/sites";

export default defineTool({
  description:
    "Manage an existing entry in the 书源库: action=update changes name/url/type/note/tags of a recorded book site (target = site id or url); action=delete removes it. To add a new site use add_site instead.",
  inputSchema: z.object({
    action: z.enum(["update", "delete"]),
    target: z.string().min(1).describe("Site id or URL (as returned by list_sites)"),
    name: z.string().optional(),
    url: z.string().optional(),
    type: z.string().optional(),
    note: z.string().optional(),
    tags: z.array(z.string()).optional(),
  }),
  execute({ action, target, ...patch }) {
    if (action === "delete") {
      const ok = removeSiteByKey(target);
      return { ok, message: ok ? "已从书源库删除" : "没有找到这个书源（target 用 id 或 url）" };
    }
    try {
      const site = updateSite(target, patch);
      return site ? { ok: true, site } : { ok: false, message: "没有找到这个书源（target 用 id 或 url）" };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  },
});
