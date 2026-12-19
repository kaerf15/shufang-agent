import { defineTool } from "eve/tools";
import { z } from "zod";
import { loadSites, sortSitesByPriority } from "../lib/sites";

export default defineTool({
  description: "检查书源可用性：逐个请求书源 URL（最多每个 10 秒），返回 HTTP 状态、是否可达、耗时；可只看某个站（query）。只做检查，不改书源内容。",
  inputSchema: z.object({ query: z.string().optional().describe("只检查名字/网址包含该关键词的书源；不传=全部"), limit: z.number().int().min(1).max(30).optional() }),
  async execute({ query, limit }) {
    const q = (query || "").toLowerCase();
    const list = sortSitesByPriority(loadSites()).filter((s) => !q || (s.name + " " + s.url).toLowerCase().includes(q)).slice(0, limit || 30);
    const results: unknown[] = [];
    await Promise.all(list.map(async (s) => {
      const t0 = Date.now(); let ok = false, status = 0, err = "";
      try {
        const c = new AbortController(); const tm = setTimeout(() => c.abort(), 10_000);
        let r = await fetch(s.url, { method: "HEAD", redirect: "follow", signal: c.signal, headers: { "User-Agent": "Mozilla/5.0" } }).catch(() => null);
        if (!r || !r.ok) r = await fetch(s.url, { method: "GET", redirect: "follow", signal: c.signal, headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/126 Mobile Safari/537.36", Range: "bytes=0-2048" } }).catch((e) => { err = String(e?.message || e); return null; });
        clearTimeout(tm); if (r) { status = r.status; ok = r.status < 400; }
      } catch (e) { err = String((e as Error)?.message || e); }
      results.push({ priority: s.priority, role: s.role || "library", name: s.name, url: s.url, ok, status, ms: Date.now() - t0, ...(err ? { error: err.slice(0, 80) } : {}) });
    }));
    return { checked: results.length, reachable: (results as { ok: boolean }[]).filter((r) => r.ok).length, results };
  },
});
