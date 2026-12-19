import { defineTool } from "eve/tools";
import { z } from "zod";
import { rateSite, sortSitesByPriority, loadSites } from "../lib/sites";

export default defineTool({
  description:
    "给书源做优先级评估（内容质量优先、反爬可抓性次之）：contentScore 内容质量 1–5（越高越好），crawlEase 可抓性 0–5（越高越容易抓，0=失效/404），priorityNote 一句话理由（可选）。系统按 priorityScore = contentScore×20 + crawlEase 自动重排全部书源的 priority（1 最高）。用户问哪个书源好/先用哪个，或你实测了某站可抓性后调用；返回该站评分与最新排序。",
  inputSchema: z.object({
    id: z.string().describe("书源 id、名称或 url"),
    contentScore: z.number().min(1).max(5).describe("内容质量 1–5"),
    crawlEase: z.number().min(0).max(5).describe("可抓性/反爬友好度 0–5（0=失效）"),
    priorityNote: z.string().optional().describe("一句话评估理由（≤120 字）"),
  }),
  execute({ id, contentScore, crawlEase, priorityNote }) {
    try {
      const site = rateSite(id, { contentScore, crawlEase, priorityNote });
      if (!site) return { ok: false, error: `找不到书源：${id}` };
      return { ok: true, site, order: sortSitesByPriority(loadSites()).map((s) => ({ priority: s.priority, name: s.name, priorityScore: s.priorityScore, contentScore: s.contentScore, crawlEase: s.crawlEase })) };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  },
});
