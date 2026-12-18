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

/** 把 IPv6 字面量展开成 8 个 16 位分组；非法格式返回 null。 */
function ipv6Groups(host: string): number[] | null {
  let s = host.toLowerCase();
  const zone = s.indexOf("%");
  if (zone >= 0) s = s.slice(0, zone);
  if (!s.includes(":")) return null;
  // 兼容内嵌点分 IPv4 的尾巴（如 ::ffff:127.0.0.1）
  const lastColon = s.lastIndexOf(":");
  const tailPart = s.slice(lastColon + 1);
  if (tailPart.includes(".")) {
    const m = tailPart.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (!m) return null;
    const oct = m.slice(1).map(Number);
    if (oct.some((n) => n > 255)) return null;
    s = s.slice(0, lastColon + 1) + ((oct[0] << 8) | oct[1]).toString(16) + ":" + ((oct[2] << 8) | oct[3]).toString(16);
  }
  const halves = s.split("::");
  if (halves.length > 2) return null;
  const parse = (part: string): number[] | null => {
    if (!part) return [];
    const out: number[] = [];
    for (const g of part.split(":")) {
      if (!/^[0-9a-f]{1,4}$/.test(g)) return null;
      out.push(parseInt(g, 16));
    }
    return out;
  };
  const head = parse(halves[0]);
  const tail = halves.length === 2 ? parse(halves[1]) : [];
  if (!head || !tail) return null;
  if (halves.length === 1 && head.length !== 8) return null;
  if (head.length + tail.length > 8) return null;
  const groups = [...head, ...Array(8 - head.length - tail.length).fill(0), ...tail];
  return groups.length === 8 ? groups : null;
}

function privateIPv6(host: string): boolean {
  const g = ipv6Groups(host);
  if (!g) return true; // 无法解析的 IPv6 一律拒绝
  const [a0, a1, a2, a3, a4, a5] = g;
  if (a0 === 0 && a1 === 0 && a2 === 0 && a3 === 0 && a4 === 0) return true; // ::/96（含 ::、::1、IPv4-compatible）
  if (a0 === 0 && a1 === 0 && a2 === 0 && a3 === 0 && a4 === 0 && a5 === 0xffff) return true; // IPv4-mapped ::ffff:0:0/96
  if ((a0 & 0xfe00) === 0xfc00) return true; // 唯一本地 fc00::/7
  if ((a0 & 0xffc0) === 0xfe80) return true; // 链路本地 fe80::/10
  if ((a0 & 0xffc0) === 0xfec0) return true; // 已废弃的站点本地 fec0::/10
  if ((a0 & 0xff00) === 0xff00) return true; // 组播 ff00::/8
  if (a0 === 0x0064 && a1 === 0xff9b) return true; // NAT64 64:ff9b::/96（可映射内网 IPv4）
  if (a0 === 0x2002) return true; // 6to4 2002::/16（内嵌 IPv4）
  if (a0 === 0x2001 && a1 === 0x0000) return true; // Teredo 2001::/32（内嵌 IPv4）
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
  if (h.includes(":")) return !privateIPv6(h); // IPv6 字面量
  h = h.replace(/\.+$/, ""); // FQDN 尾点归一化（localhost. / printer.local. 等）
  if (!h) return false;
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")) return false;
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
