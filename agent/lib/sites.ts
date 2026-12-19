import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { randomBytes } from "node:crypto";

export type Site = {
  id: string;
  name: string;
  url: string;
  type?: string;
  note?: string;
  tags?: string[];
  addedAt?: string;
  contentScore?: number;   // 内容质量 1–5（越高越好）
  crawlEase?: number;      // 可抓性/反爬友好度 0–5（越高越容易；0=失效）
  priorityScore?: number;  // = contentScore*20 + crawlEase
  priority?: number;       // 综合排名，1 最高
  priorityNote?: string;   // 一句话理由
  priorityUpdatedAt?: string;
  role?: "library" | "discussion" | "hybrid" | string; // library=藏书/阅读站，discussion=书评讨论社区，hybrid=兼有
};

const SITES_FILE = process.env.SITES_FILE || join(process.cwd(), "data", "sites.json");

const SEED: Site[] = [
  {
    id: "cool18",
    name: "禁忌书屋（酷18）",
    url: "https://www.cool18.com/bbs4/index.php",
    type: "论坛 / 原创连载",
    note: "留园网 6park 关闭后的现址。原创与转载混发，雨夜独醉、仙母种情录、我的宗主母亲等首发/汇总都在这里；还有「书库藏文」约 1480 部老文合集，以及大量网友补全的完结版。",
    tags: ["原创", "连载", "书库", "合集"],
    addedAt: "2026-12-17T15:00:00.000Z",
  },
  {
    id: "xbookcn",
    name: "中文成人文学网（xbookcn）",
    url: "https://xbookcn.org/",
    type: "聚合 / 搬运",
    note: "搬运站，但章节排得干净、整本合并好（皇朝秘史 85 章、江山风月剑 40 章、妈妈又生气了 147 章、予母情书 65 章都从这里取的底本）。搜作者的命中率高，适合补全。",
    tags: ["聚合", "全本", "手机友好"],
    addedAt: "2026-12-17T15:00:00.000Z",
  },
  {
    id: "pixiv",
    name: "pixiv 小说频道",
    url: "https://www.pixiv.net/novel/",
    type: "原创 / 轻小说与同人",
    note: "定位：pixiv 小说频道，海量免费原创与同人小说，日系/二次元向、含 R-18 分区。\n藏书：极大——标签、搜索与排行榜齐全，质量参差但头部作品水准高。\n反爬：中——R-18 与部分搜索需登录并确认年龄，站方有请求签名和限流，批量抓易 429。\n收费：免费（看小说不收费，部分功能另有会员）。",
    tags: ["小说频道", "原创", "同人", "R-18", "需登录"],
    addedAt: "2026-12-17T15:00:00.000Z",
  },
  {
    id: "sis001",
    name: "第一会所 SIS001",
    url: "https://www.sis001.com/",
    type: "论坛 / 首发",
    note: "很多老牌成人小说的首发地：白奉羽《妈妈又生气了》2022-12-18 首发于此，寒青上人《皇朝秘史》全本帖也在。需要账号，部分版块要登录。",
    tags: ["论坛", "首发", "老文"],
    addedAt: "2026-12-17T15:00:00.000Z",
  },
  {
    id: "boudoir",
    name: "刘备书局（boudoir.press）",
    url: "https://boudoir.press/",
    type: "聚合 / 在线阅读",
    note: "收录约 23 万篇，分类齐全（都市/玄幻/伦理/红绿/古风…）。《皇朝秘史》标 84 节 112.5 万字「整理重发」。",
    tags: ["聚合", "全本"],
    addedAt: "2026-12-17T15:00:00.000Z",
  },
  {
    id: "bz111",
    name: "123小说网（bz111 系）",
    url: "https://www.bz9999999999.com/",
    type: "转载 / 旧文",
    note: "旧文多，但挂 Cloudflare 人机验证，正文有随机缺字（防盗）。《苍穹汗国》只有序章+1-4 章，而且缺字，不如 pixiv 原帖。",
    tags: ["转载", "旧文", "需验证"],
    addedAt: "2026-12-17T15:00:00.000Z",
  },
  {
    id: "8xsk",
    name: "八叉书库",
    url: "https://8xsk.com/",
    type: "转载",
    note: "有年龄确认页，书籍不少（《苍穹汗国》同人改写版 1-5 章），文本多为改写稿，参考价值一般。",
    tags: ["转载"],
    addedAt: "2026-12-17T15:00:00.000Z",
  },
];

function ensureFile(): void {
  try {
    if (!existsSync(SITES_FILE)) {
      mkdirSync(dirname(SITES_FILE), { recursive: true });
      writeFileSync(SITES_FILE, JSON.stringify(SEED, null, 1), "utf8");
    }
  } catch {
    /* ignore: read-only fs, fall back to seed */
  }
}

export function loadSites(): Site[] {
  ensureFile();
  try {
    const data = JSON.parse(readFileSync(SITES_FILE, "utf8")) as Site[];
    if (Array.isArray(data)) return data;
  } catch {
    /* ignore */
  }
  return SEED;
}

function saveSites(sites: Site[]): void {
  try {
    mkdirSync(dirname(SITES_FILE), { recursive: true });
    writeFileSync(SITES_FILE, JSON.stringify(sites, null, 1), "utf8");
  } catch {
    /* ignore write failure */
  }
}

function cleanTags(input: unknown): string[] {
  if (Array.isArray(input)) return input.map((s) => String(s).trim()).filter(Boolean).slice(0, 8);
  if (typeof input === "string")
    return input
      .split(/[,，\s]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 8);
  return [];
}

function normalizeUrl(u: string): string {
  const t = u.trim();
  if (!t) return t;
  let candidate: string;
  if (/^https?:\/\//i.test(t)) candidate = t;
  // 其它协议（javascript: / data: / file: 等）一律拒绝，只接受 http(s)
  else if (t.startsWith("//") || /^[a-z][a-z0-9+.-]*:/i.test(t)) return "";
  else candidate = `https://${t}`;
  if (/\s/.test(candidate)) return "";
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    if (!parsed.hostname) return "";
  } catch {
    return "";
  }
  return candidate;
}

/** 按优先级排序：priority 小的在前，未评估的排最后 */
export function sortSitesByPriority<T extends Site>(sites: T[]): T[] {
  return [...sites].sort((a, b) => {
    const pa = typeof a.priority === "number" ? a.priority : 1e9;
    const pb = typeof b.priority === "number" ? b.priority : 1e9;
    if (pa !== pb) return pa - pb;
    return (b.priorityScore || 0) - (a.priorityScore || 0);
  });
}

/** 按 priorityScore 重排所有书源的 priority（1 最高）；内容质量优先、可抓性次之 */
export function rerankSites(sites: Site[]): Site[] {
  const scored = sites.filter((s) => typeof s.priorityScore === "number" && Number.isFinite(s.priorityScore));
  const sorted = [...scored].sort((a, b) => (b.priorityScore || 0) - (a.priorityScore || 0) || (b.crawlEase || 0) - (a.crawlEase || 0) || String(a.name).localeCompare(String(b.name)));
  sorted.forEach((s, i) => { s.priority = i + 1; });
  for (const s of sites) if (!scored.includes(s)) delete s.priority;
  return sites;
}

/** 评估一个书源：内容质量 contentScore(1–5) 权重 20，可抓性 crawlEase(0–5) 权重 1 → priorityScore，自动重排全部 priority */
export function rateSite(key: string, input: { contentScore: number; crawlEase: number; priorityNote?: string }): Site | null {
  const sites = loadSites();
  const k = String(key || "").trim();
  const site = sites.find((s) => s.id === k || s.name === k || s.url === k || s.url === normalizeUrl(k));
  if (!site) return null;
  const content = Number(input.contentScore), ease = Number(input.crawlEase);
  if (!Number.isFinite(content) || content < 1 || content > 5) throw new Error("contentScore 需在 1–5 之间");
  if (!Number.isFinite(ease) || ease < 0 || ease > 5) throw new Error("crawlEase 需在 0–5 之间（0=失效）");
  site.contentScore = Math.round(content * 10) / 10;
  site.crawlEase = Math.round(ease * 10) / 10;
  site.priorityScore = site.contentScore * 20 + site.crawlEase;
  if (input.priorityNote !== undefined) site.priorityNote = String(input.priorityNote).slice(0, 120);
  site.priorityUpdatedAt = new Date().toISOString();
  rerankSites(sites);
  const ordered = sortSitesByPriority(sites);
  saveSites(ordered);
  return site;
}

export function addSite(input: { name?: string; url: string; type?: string; note?: string; tags?: unknown; contentScore?: number; crawlEase?: number; priorityNote?: string }): Site {
  const sites = loadSites();
  const url = normalizeUrl(String(input.url || ""));
  if (!url) throw new Error("网址需要以 http:// 或 https:// 开头");
  const existing = sites.find((s) => s.url === url);
  if (existing) {
    if (input.name) existing.name = String(input.name).trim().slice(0, 60) || existing.name;
    if (input.note !== undefined) existing.note = String(input.note).slice(0, 600);
    if (input.type) existing.type = String(input.type).slice(0, 40);
    if (input.tags) existing.tags = cleanTags(input.tags);
    saveSites(sites);
    return existing;
  }
  let host = url;
  try {
    host = new URL(url).hostname.replace(/^www\./, "");
  } catch {
    /* keep url */
  }
  const site: Site = {
    id: randomBytes(4).toString("hex"),
    name: String(input.name || host).trim().slice(0, 60) || host,
    url,
    type: String(input.type || "").trim().slice(0, 40),
    note: String(input.note || "").trim().slice(0, 600),
    tags: cleanTags(input.tags),
    addedAt: new Date().toISOString(),
  };
  if (typeof input.contentScore === "number" && typeof input.crawlEase === "number" && input.contentScore >= 1 && input.contentScore <= 5 && input.crawlEase >= 0 && input.crawlEase <= 5) {
    site.contentScore = input.contentScore; site.crawlEase = input.crawlEase;
    site.priorityScore = input.contentScore * 20 + input.crawlEase;
    if (input.priorityNote) site.priorityNote = String(input.priorityNote).slice(0, 120);
    site.priorityUpdatedAt = new Date().toISOString();
  }
  sites.unshift(site);
  rerankSites(sites);
  saveSites(sortSitesByPriority(sites));
  return site;
}

export function removeSite(id: string): boolean {
  const sites = loadSites();
  const next = sites.filter((s) => s.id !== id);
  if (next.length === sites.length) return false;
  saveSites(next);
  return true;
}

export function searchSites(query?: string, role?: string): Site[] {
  const sites = loadSites();
  const q = (query || "").trim().toLowerCase();
  const r = (role || "").trim().toLowerCase();
  let base = sortSitesByPriority(sites);
  if (r && r !== "all") base = base.filter((s) => String(s.role || "library").toLowerCase() === r);
  if (!q) return base;
  const terms = q.split(/\s+/).filter(Boolean);
  return base.filter((s) => {
    const hay = `${s.name} ${s.url} ${s.type || ""} ${s.note || ""} ${s.priorityNote || ""} ${(s.tags || []).join(" ")}`.toLowerCase();
    return terms.every((t) => hay.includes(t));
  });
}


/** 按 id 或 url 查找并更新书源；找不到返回 null */
export function updateSite(key: string, patch: { name?: string; url?: string; type?: string; note?: string; tags?: unknown }): Site | null {
  const sites = loadSites();
  const k = (key || "").trim();
  const site = sites.find((s) => s.id === k || s.url === k || s.url === normalizeUrl(k));
  if (!site) return null;
  let nextUrl: string | undefined;
  if (patch.url !== undefined && String(patch.url).trim()) {
    nextUrl = normalizeUrl(String(patch.url));
    if (!nextUrl) throw new Error("网址需要以 http:// 或 https:// 开头");
    if (sites.some((s) => s.id !== site.id && (s.url === nextUrl || normalizeUrl(s.url) === nextUrl))) {
      throw new Error(`该网址已存在：${nextUrl}`);
    }
  }
  if (patch.name !== undefined) site.name = String(patch.name).trim().slice(0, 60) || site.name;
  if (nextUrl !== undefined) site.url = nextUrl;
  if (patch.type !== undefined) site.type = String(patch.type).trim().slice(0, 40);
  if (patch.note !== undefined) site.note = String(patch.note).trim().slice(0, 600);
  if (patch.tags !== undefined) site.tags = cleanTags(patch.tags);
  saveSites(sites);
  return site;
}

/** 按 id 或 url 删除书源 */
export function removeSiteByKey(key: string): boolean {
  const sites = loadSites();
  const k = (key || "").trim();
  const next = sites.filter((s) => s.id !== k && s.url !== k && s.url !== normalizeUrl(k));
  if (next.length === sites.length) return false;
  saveSites(next);
  return true;
}
