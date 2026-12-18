import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export type ShelfMeta = { pins: string[]; groups: Record<string, string> };
const FILE = process.env.SHELF_META_FILE || "/opt/shufang-agent-data/shelf-meta.json";

export function getShelfMeta(): ShelfMeta {
  try {
    if (existsSync(FILE)) {
      const d = JSON.parse(readFileSync(FILE, "utf8")) as unknown;
      if (d && typeof d === "object" && !Array.isArray(d)) {
        const raw = d as { pins?: unknown; groups?: unknown };
        const pins = Array.isArray(raw.pins)
          ? [...new Set(raw.pins.filter((x): x is string => typeof x === "string" && x.length > 0))]
          : [];
        const groups: Record<string, string> = {};
        if (raw.groups && typeof raw.groups === "object" && !Array.isArray(raw.groups)) {
          for (const [k, v] of Object.entries(raw.groups)) if (typeof v === "string") groups[k] = v;
        }
        return { pins, groups };
      }
    }
  } catch { /* ignore */ }
  return { pins: [], groups: {} };
}
function save(m: ShelfMeta) { mkdirSync(dirname(FILE), { recursive: true }); writeFileSync(FILE, JSON.stringify(m, null, 1), "utf8"); }

export function updateShelfMeta(input: { action: "pin" | "unpin" | "group" | "move_top" | "move_bottom" | "ungroup"; slug: string; group?: string }): ShelfMeta {
  const m = getShelfMeta(); const { action, slug } = input;
  if (action === "pin") { if (!m.pins.includes(slug)) m.pins.unshift(slug); }
  else if (action === "unpin") { m.pins = m.pins.filter((x) => x !== slug); }
  else if (action === "move_top") { m.pins = [slug, ...m.pins.filter((x) => x !== slug)]; }
  else if (action === "move_bottom") { m.pins = m.pins.filter((x) => x !== slug); }
  else if (action === "group") { m.groups[slug] = String(input.group || "").trim(); }
  else if (action === "ungroup") { delete m.groups[slug]; }
  save(m); return m;
}

/** 书架显示顺序：置顶在前（按 pins 顺序），其余按原顺序；返回额外字段 */
export function applyShelfMeta<T extends { slug: string }>(books: T[]): (T & { pinned: boolean; group: string })[] {
  const m = getShelfMeta();
  const map = new Map(books.map((b) => [b.slug, b]));
  const out: (T & { pinned: boolean; group: string })[] = [];
  for (const s of m.pins) { const b = map.get(s); if (b) { out.push({ ...b, pinned: true, group: m.groups[s] || "" }); map.delete(s); } }
  for (const b of books) if (map.has(b.slug)) out.push({ ...b, pinned: false, group: m.groups[b.slug] || "" });
  return out;
}
