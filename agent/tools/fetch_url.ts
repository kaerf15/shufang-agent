import { defineTool } from "eve/tools";
import { z } from "zod";
import { isAllowedFetchUrl } from "../lib/urlsafe";

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&quot;/gi, '"').replace(/&#39;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_m, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_m, d) => String.fromCodePoint(parseInt(d, 10)));
}

/** 抓一个公开网页并抽出可读正文（用于从书源站读章节内容后再上架/引用） */
export default defineTool({
  description:
    "Fetch a public web page and return its readable text (scripts/styles/tags removed). Use it to read chapters or book pages you found with web_search or 书源库, e.g. before create_book / quoting. Only http(s); pages that need login/JS render may return little or fail — then tell the user and ask them to paste the text instead of inventing content.",
  inputSchema: z.object({
    url: z.string().describe("Public http(s) URL"),
    maxChars: z.number().int().min(500).max(30000).optional().describe("Max characters to return (default 12000)"),
  }),
  async execute({ url, maxChars }) {
    if (!isAllowedFetchUrl(url)) return { error: "只能抓取公开的 http(s) 网页（本机和内网地址不可访问）" };
    try {
      const headers = { "User-Agent": "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Mobile Safari/537.36", "Accept-Language": "zh-CN,zh;q=0.9", Accept: "text/html,application/xhtml+xml,text/plain,*/*;q=0.5" };
      let r: Response | null = null;
      let current = url;
      for (let hop = 0; hop < 4; hop++) {
        r = await fetch(current, { headers, redirect: "manual", signal: AbortSignal.timeout(25_000) });
        const loc = r.headers.get("location");
        if (r.status >= 300 && r.status < 400 && loc) {
          const next = new URL(loc, current).toString();
          if (!isAllowedFetchUrl(next)) return { error: "网页重定向到了不允许访问的地址", url };
          current = next;
          continue;
        }
        break;
      }
      if (!r) return { error: "抓取失败：没有响应" };
      if (r.status >= 300 && r.status < 400) return { error: "重定向次数过多", url };
      const ct = (r.headers.get("content-type") || "").toLowerCase();
      const raw = await r.text();
      if (!r.ok) return { error: `HTTP ${r.status}`, url };
      if (ct && !/text\/|html|xml/.test(ct)) return { error: `不是网页文本（${ct.split(";")[0]}）` };
      let title = "";
      const tm = raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i); if (tm) title = decodeEntities(tm[1]).replace(/\s+/g, " ").trim();
      let s = raw.replace(/<(script|style|noscript|svg|iframe|head)[^>]*>[\s\S]*?<\/\1>/gi, " ").replace(/<!--[\s\S]*?-->/g, " ");
      s = s.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|h[1-6]|li|tr|section|article)>/gi, "\n").replace(/<[^>]+>/g, " ");
      s = decodeEntities(s).replace(/[ \t\u00a0]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
      const max = maxChars || 12000;
      return { url, finalUrl: r.url, title, text: s.slice(0, max), chars: s.length, truncated: s.length > max };
    } catch (e) {
      return { error: `抓取失败：${e instanceof Error ? e.message : String(e)}（可能需要登录、验证码或 JS 渲染）` };
    }
  },
});
