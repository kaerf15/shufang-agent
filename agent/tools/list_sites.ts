import { defineTool } from "eve/tools";
import { z } from "zod";
import { searchSites } from "../lib/sites";

export default defineTool({
  description:
    "Search the user's 书源库 (recorded book websites / knowledge base): sites where books can be found, with notes and tags (e.g. 禁忌书屋, xbookcn, pixiv, 第一会所, Fansky, bz111, 刘备书局). Use it when the user asks where to find books or which websites are recorded.",
  inputSchema: z.object({
    query: z.string().optional().describe("Optional keyword: site name, tag, or topic"),
  }),
  execute({ query }) {
    const sites = searchSites(query);
    return { count: sites.length, sites: sites.map((s) => ({ name: s.name, url: s.url, type: s.type, tags: s.tags, note: s.note })) };
  },
});
