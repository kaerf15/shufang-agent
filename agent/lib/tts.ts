import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { getBooks } from "./library";

const TTS_BASE = (process.env.TTS_INTERNAL_URL || "http://127.0.0.1:8113").replace(/\/+$/, "");
const CACHE = process.env.TTS_CACHE_DIR || "/var/cache/books-tts";

export type JobChapter = { i: number; ch: string; title: string; state: "pending" | "running" | "done" | "error"; chunks: number; done: number; error?: string };
export type Job = { id: string; slug: string; voice: string; state: "running" | "done" | "error"; doneChunks: number; totalChunks: number; chapters: JobChapter[]; createdAt: number; error?: string };
const jobs = new Map<string, Job>();
let running = 0;

function chOf(f: string | undefined, i: number): string {
  const s = (f || "").replace(/\.html?$/i, "");
  return s || String(i).padStart(4, "0");
}

/** 扫描缓存目录，返回每章已缓存的单音色音频段数（不判断是否完整） */
export function ttsCacheStatus(slug: string, voice: string, chapters: { i: number; ch: string }[]) {
  const out: Record<string, { files: number; bytes: number }> = {};
  for (const c of chapters) {
    try {
      const dir = join(CACHE, slug, c.ch, voice);
      let files = 0, bytes = 0;
      for (const f of readdirSync(dir)) {
        if (!f.endsWith(".mp3")) continue;
        files++;
        try { bytes += statSync(join(dir, f)).size; } catch { /* ignore */ }
      }
      if (files > 0) out[c.ch] = { files, bytes };
    } catch { /* no dir */ }
  }
  return out;
}

export function getJob(id: string): Job | null {
  return jobs.get(id) || null;
}

async function fetchWithTimeout(url: string, timeoutMs = 120_000): Promise<Response> {
  return fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
}

/** 后台逐段生成单音色音频（写入 books-tts 的缓存），不占用请求连接。 */
export async function startPrefetch(slug: string, indices: number[], voice: string): Promise<{ ok: boolean; job?: Job; error?: string }> {
  const book = getBooks().find((b) => b.slug === slug);
  if (!book) return { ok: false, error: "book not found" };
  const uniq = [...new Set(indices)].filter((i) => Number.isInteger(i) && i >= 0 && i < book.chapters.length);
  if (!uniq.length) return { ok: false, error: "no valid chapters" };
  for (const j of jobs.values()) {
    if (j.state === "running" && j.slug === slug && j.voice === voice && uniq.every((i) => j.chapters.some((c) => c.i === i))) return { ok: true, job: j };
  }
  if (running >= 2) return { ok: false, error: "已有两个预生成任务在跑，稍后再试" };
  const chapters: JobChapter[] = uniq.map((i) => ({ i, ch: chOf(book.chapters[i].f, i), title: book.chapters[i].t, state: "pending", chunks: 0, done: 0 }));
  const job: Job = { id: randomBytes(5).toString("hex"), slug, voice, state: "running", doneChunks: 0, totalChunks: 0, chapters, createdAt: Date.now() };
  jobs.set(job.id, job);
  if (jobs.size > 40) { const first = jobs.keys().next().value; if (first) jobs.delete(first); }
  running++;
  (async () => {
    try {
      for (const c of job.chapters) {
        c.state = "running";
        try {
          const mr = await fetchWithTimeout(`${TTS_BASE}/api/meta?book=${encodeURIComponent(slug)}&ch=${encodeURIComponent(c.ch)}&voice=${encodeURIComponent(voice)}`, 30_000);
          if (!mr.ok) throw new Error(`meta HTTP ${mr.status}`);
          const meta = (await mr.json()) as { chunks?: unknown[] };
          c.chunks = Array.isArray(meta.chunks) ? meta.chunks.length : 0;
          job.totalChunks += c.chunks;
          for (let k = 0; k < c.chunks; k++) {
            const sr = await fetchWithTimeout(`${TTS_BASE}/api/seg?book=${encodeURIComponent(slug)}&ch=${encodeURIComponent(c.ch)}&voice=${encodeURIComponent(voice)}&i=${k}`, 180_000);
            if (!sr.ok) throw new Error(`seg ${k} HTTP ${sr.status}`);
            await sr.arrayBuffer();
            c.done++; job.doneChunks++;
          }
          c.state = "done";
        } catch (e) {
          c.state = "error"; c.error = e instanceof Error ? e.message : String(e);
        }
      }
      job.state = "done";
    } catch (e) {
      job.state = "error"; job.error = e instanceof Error ? e.message : String(e);
    } finally {
      running--;
    }
  })();
  return { ok: true, job };
}

