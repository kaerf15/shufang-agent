import { defineTool } from "eve/tools";
import { z } from "zod";

/**
 * DeepSeek 全家桶「联网搜索」：用 deepseek-flash + 内置 deepseek_web_search 服务端工具。
 * 用于「找书」：确认某本书/某个作者在互联网上的最新信息、来源站点、是否完结等。
 */
export default defineTool({
  description:
    "Search the live web with DeepSeek's built-in web search (deepseek-flash). Use this to find whether a book/author exists elsewhere, latest chapter/news, or any fact not contained in 书房. Returns a synthesized answer with source URLs.",
  inputSchema: z.object({
    question: z.string().min(2).describe("What to search on the web, in natural language"),
  }),
  async execute({ question }) {
    const key = process.env.DEEPSEEK_API_KEY;
    if (!key) return { error: "DEEPSEEK_API_KEY is not configured on the server" };
    const base = (process.env.DEEPSEEK_API_BASE || "https://api.deepseek.com").replace(/\/+$/, "");
    const body = {
      model: process.env.DEEPSEEK_WEB_MODEL || "deepseek-flash",
      messages: [
        {
          role: "user",
          content:
            "用中文联网搜索并简洁回答下面的问题；只给结论和来源链接，不要寒暄。如果找不到，明确说没找到。\n\n" +
            question,
        },
      ],
      tools: [{ type: "deepseek_web_search" }],
      stream: false,
    };
    try {
      const res = await fetch(`${base}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(110_000),
      });
      const text = await res.text();
      if (!res.ok) return { error: `DeepSeek search failed (HTTP ${res.status})`, detail: text.slice(0, 400) };
      const data = JSON.parse(text) as {
        choices?: { message?: { content?: string; annotations?: unknown } }[];
      };
      const msg = data.choices?.[0]?.message;
      return {
        answer: (msg?.content || "").slice(0, 6000),
        annotations: msg?.annotations ?? null,
      };
    } catch (e) {
      return { error: `DeepSeek search error: ${e instanceof Error ? e.message : String(e)}` };
    }
  },
});
