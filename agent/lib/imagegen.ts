/** 多米（duomiapi）异步生图：创建任务 → 轮询 → 下载图片。 */
const BASE = process.env.DUOMI_API_BASE || "https://duomiapi.com";

export type GenResult = { ok: true; taskId: string; buffer: Buffer; contentType: string; ext: string } | { ok: false; error: string };

function key(): string {
  return process.env.DUOMI_API_KEY || "";
}

export async function generateWithDuomi(opts: { prompt: string; size?: string; model?: string; imageUrls?: string[]; timeoutMs?: number }): Promise<GenResult> {
  const apiKey = key();
  if (!apiKey) return { ok: false, error: "DUOMI_API_KEY is not configured on the server (多米生图 key 未配置)" };
  const model = opts.model || process.env.DUOMI_IMAGE_MODEL || "gpt-image-2.5-sunburst";
  const size = opts.size || "3:4";
  let r: Response;
  try {
    r = await fetch(`${BASE}/v1/images/generations`, {
      method: "POST",
      headers: { Authorization: apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({ model, prompt: opts.prompt, size, ...(opts.imageUrls && opts.imageUrls.length ? { image: opts.imageUrls } : {}) }),
      signal: AbortSignal.timeout(60_000),
    });
  } catch (e) {
    return { ok: false, error: `多米生图请求失败：${e instanceof Error ? e.message : String(e)}` };
  }
  const createdText = await r.text();
  if (!r.ok) return { ok: false, error: `多米生图 HTTP ${r.status}：${createdText.slice(0, 200)}` };
  let taskId = "";
  try { taskId = String((JSON.parse(createdText) as { id?: string }).id || ""); } catch { /* ignore */ }
  if (!taskId) return { ok: false, error: `多米生图没有返回任务 id：${createdText.slice(0, 200)}` };

  const timeoutMs = opts.timeoutMs ?? 420_000;
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    await new Promise((res) => setTimeout(res, 5000));
    let pr: Response;
    try { pr = await fetch(`${BASE}/v1/tasks/${encodeURIComponent(taskId)}`, { headers: { Authorization: apiKey }, signal: AbortSignal.timeout(30_000) }); }
    catch { continue; }
    if (!pr.ok) continue;
    const data = (await pr.json()) as { state?: string; progress?: number; data?: { images?: { url?: string; file_name?: string }[] }; error?: unknown };
    const state = String(data.state || "").toLowerCase();
    if (["failed", "error", "cancelled", "canceled"].includes(state)) return { ok: false, error: `多米生图任务失败（state=${state}）` };
    if (state === "succeeded") {
      const url = data.data?.images?.[0]?.url;
      if (!url) return { ok: false, error: "多米生图成功但没有图片 url" };
      let ir: Response;
      try { ir = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(120_000) }); }
      catch (e) { return { ok: false, error: `下载生成图失败：${e instanceof Error ? e.message : String(e)}` }; }
      if (!ir.ok) return { ok: false, error: `下载生成图 HTTP ${ir.status}` };
      const ct = (ir.headers.get("content-type") || "image/png").split(";")[0];
      const buffer = Buffer.from(await ir.arrayBuffer());
      const ext = ct.includes("jpeg") || ct.includes("jpg") ? "jpg" : ct.includes("webp") ? "webp" : "png";
      return { ok: true, taskId, buffer, contentType: ct, ext };
    }
  }
  return { ok: false, error: `多米生图等待超时（${Math.round(timeoutMs / 1000)}s，任务 ${taskId} 可能仍在生成）` };
}
