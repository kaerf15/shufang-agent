import { defineTool } from "eve/tools";
import { z } from "zod";

const TTS = (process.env.TTS_INTERNAL_URL || "http://127.0.0.1:8113").replace(/\/+$/, "");

export default defineTool({
  description: "多角色朗读（画本）：action=generate 为某本书的若干章节重新/首次生成多角色画本（调用 books-tts 的 /api/cast-batch，后台运行，需要 LLM+TTS，可能耗时）；action=status 查看该书画本生成进度（已完成章节数 / 正在生成）。chapters 用 'all' 或 [\"0000\",\"0001\"] 这样的 4 位章号（或章节索引数组）。",
  inputSchema: z.object({
    action: z.enum(["generate", "status"]),
    slug: z.string().min(1),
    chapters: z.array(z.string()).optional().describe("章号列表，如 [\"0000\"]；不传=all"),
    force: z.boolean().optional().describe("忽略已存在画本强制重生成"),
  }),
  async execute({ action, slug, chapters, force }) {
    try {
      if (action === "status") {
        const r = await fetch(`${TTS}/api/cast-progress?book=${encodeURIComponent(slug)}`, { signal: AbortSignal.timeout(15_000) });
        return await r.json();
      }
      const body = { books: [slug], chapters: chapters && chapters.length ? chapters : "all", force: force === true };
      const r = await fetch(`${TTS}/api/cast-batch`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(30_000) });
      const text = await r.text();
      let data: unknown = text.slice(0, 300); try { data = JSON.parse(text); } catch { /* ignore */ }
      return { ok: r.ok, status: r.status, result: data };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  },
});
