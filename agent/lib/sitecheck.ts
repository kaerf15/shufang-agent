import { loadSites, type Site } from "./sites";

export type SiteCheckResult = {
  id: string;
  name: string;
  url: string;
  ok: boolean;
  status: number;
  ms: number;
  error?: string;
};

export type ProbeResult = { ok: boolean; status: number; ms: number; error?: string };
export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

const PROBE_TIMEOUT_MS = 8_000;
const USER_AGENT = "Mozilla/5.0 (compatible; shufang-site-check/1.0)";

/** 探测书源 URL：先 HEAD，失败（异常或非 2xx/3xx）回退 GET，总超时 8 秒。 */
export async function probeSiteUrl(
  url: string,
  fetchImpl: FetchLike = fetch,
  timeoutMs: number = PROBE_TIMEOUT_MS,
): Promise<ProbeResult> {
  const t0 = Date.now();
  const signal = AbortSignal.timeout(timeoutMs);
  let status = 0;
  let error = "";
  let res: Response | null = null;
  try {
    try {
      const head = await fetchImpl(url, {
        method: "HEAD",
        redirect: "follow",
        signal,
        headers: { "User-Agent": USER_AGENT },
      });
      if (head.ok) res = head;
      else {
        try {
          await head.body?.cancel();
        } catch {
          /* ignore */
        }
      }
    } catch {
      /* HEAD 失败，回退 GET */
    }
    if (!res) {
      try {
        res = await fetchImpl(url, {
          method: "GET",
          redirect: "follow",
          signal,
          headers: { "User-Agent": USER_AGENT, Range: "bytes=0-2048" },
        });
      } catch (e) {
        error = e instanceof Error ? e.message : String(e);
      }
    }
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }
  if (res) {
    status = res.status;
    try {
      await res.body?.cancel();
    } catch {
      /* ignore */
    }
  }
  const out: ProbeResult = { ok: !!res && res.status < 400, status, ms: Date.now() - t0 };
  if (!out.ok && error) out.error = error.slice(0, 120);
  return out;
}

/** 按已有书源 id 体检；id 为空或不存在返回 null（不探测任何 URL）。 */
export async function checkSite(
  id: string,
  opts: { fetchImpl?: FetchLike; timeoutMs?: number; sites?: Site[] } = {},
): Promise<SiteCheckResult | null> {
  const key = String(id ?? "").trim();
  if (!key) return null;
  const site = (opts.sites ?? loadSites()).find((s) => s.id === key);
  if (!site) return null;
  const probe = await probeSiteUrl(site.url, opts.fetchImpl ?? fetch, opts.timeoutMs ?? PROBE_TIMEOUT_MS);
  return {
    id: site.id,
    name: site.name,
    url: site.url,
    ok: probe.ok,
    status: probe.status,
    ms: probe.ms,
    ...(probe.error ? { error: probe.error } : {}),
  };
}
