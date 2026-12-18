import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export type ShelfMeta = { pins: string[]; groups: Record<string, string> };
const FILE = process.env.SHELF_META_FILE || "/opt/shufang-agent-data/shelf-meta.json";

export function getShelfMeta(): ShelfMeta {
  try { if (existsSync(FILE)) { const d = JSON.parse(readFileSync(FILE, "utf8")); return { pins: Array.isArray(d.pins) ? d.pins : [], groups: d.groups && typeof d.groups === "object" ? d.groups : {} }; } } catch { /* ignore */ }
  return { pins: [], groups: {} };
}
function save(m: ShelfMeta) { try { mkdirSync(dirname(FILE), { recursive: true }); writeFileSync(FILE, JSON.stringify(m, null, 1), "utf8"); } catch { /* ignore */ } }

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
