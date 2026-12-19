import { defineTool } from "eve/tools";
import { z } from "zod";
import { searchSites } from "../lib/sites";

export default defineTool({
  description:
    "Search the user's 书源库（按评估优先级 priority 升序返回，1 最高；带 contentScore 内容质量 1–5、crawlEase 可抓性 0–5、priorityScore、priorityNote）: sites where books can be found, with notes and tags (e.g. 禁忌书屋, xbookcn, pixiv, 第一会所, Fansky, bz111, 刘备书局). Use it when the user asks where to find books or which websites are recorded.",
  inputSchema: z.object({
    query: z.string().optional().describe("Optional keyword: site name, tag, or topic"),
    role: z.enum(["all", "library", "discussion", "hybrid"]).optional().describe("all=全部；library=藏书/在线阅读站（用来抓正文）；discussion=书评/讨论社区（用来找口碑与推书）；hybrid=兼有小说与讨论的论坛"),
  }),
  execute({ query, role }) {
    const sites = searchSites(query, role);
    return { count: sites.length, sortedBy: 'priority（1 最高；priorityScore=contentScore×20+crawlEase）', sites: sites.map((s) => ({ priority: s.priority, role: s.role || 'library', priorityScore: s.priorityScore, contentScore: s.contentScore, crawlEase: s.crawlEase, priorityNote: s.priorityNote, name: s.name, url: s.url, type: s.type, tags: s.tags, note: s.note })) };
  },
});
