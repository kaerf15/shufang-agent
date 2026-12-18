/** 抓取白名单校验：仅允许公开的 http(s) 地址，阻止本机 / 内网 / 链路本地 / 元数据地址（SSRF 防护）。 */
function privateIPv4(a: number, b: number, c: number): boolean {
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a >= 224) return true; // 组播/保留
  return false;
}

export function isAllowedFetchUrl(raw: string): boolean {
  let u: URL;
  try { u = new URL(String(raw || "").trim()); } catch { return false; }
  if (u.protocol !== "http:" && u.protocol !== "https:") return false;
  if (u.username || u.password) return false;
  let h = u.hostname.toLowerCase();
  if (h.startsWith("[") && h.endsWith("]")) h = h.slice(1, -1);
  if (!h) return false;
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")) return false;
  if (h.includes(":")) { // IPv6 字面量
    if (h === "::1" || h === "::" || h.startsWith("fc") || h.startsWith("fd") || h.startsWith("fe80") || h.startsWith("::ffff:")) return false;
    return true;
  }
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m) {
    const p = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
    if (p.some((n) => n > 255)) return false;
    return !privateIPv4(p[0], p[1], p[2]);
  }
  if (/^\d+$/.test(h)) return false; // 十进制/八进制整数 IP 形式
  if (!h.includes(".")) return false; // 单标签主机名
  return true;
}
