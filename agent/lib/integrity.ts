/** 书籍完整性分析：章节顺序、缺章/重复、章内截断、相邻章首尾连贯性。纯函数、无 IO。 */

export type IntegritySeverity = "high" | "medium" | "low";
export type IntegrityIssue = { type: string; severity: IntegritySeverity; chapter?: number; message: string };
export type IntegrityReport = {
  ok: boolean;
  score: number;
  chapters: number;
  totalChars: number;
  issues: IntegrityIssue[];
  summary: string;
};

type AnyChapter = { f?: string; t?: string; title?: string; p?: string[] };
type AnyBook = { title?: string; name?: string; chapters?: AnyChapter[] };

const CN_DIGITS: Record<string, number> = { 零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const CN_UNITS: Record<string, number> = { 十: 10, 百: 100, 千: 1000 };

function parseCnNumber(s: string): number | null {
  if (/^\d+$/.test(s)) return parseInt(s, 10);
  let total = 0, cur = 0, seen = false;
  for (const ch of s) {
    if (ch in CN_DIGITS) { cur = CN_DIGITS[ch] as number; seen = true; }
    else if (ch in CN_UNITS) {
      const u = CN_UNITS[ch] as number;
      if (cur === 0 && u === 10) cur = 1;
      total += cur * u; cur = 0; seen = true;
    } else if (ch === "万") { total = (total + cur) * 10000; cur = 0; seen = true; }
    else return null;
  }
  if (!seen) return null;
  return total + cur;
}

function chapterNumber(title: string): number | null {
  const m = title.match(/第\s*([0-9零一二两三四五六七八九十百千万]+)\s*[章节回话篇]/);
  if (!m) return null;
  return parseCnNumber(m[1] as string);
}

function chapterText(c: AnyChapter): string {
  return (c.p || []).map((x) => String(x ?? "")).join("\n").trim();
}

export function analyzeBookIntegrity(book: AnyBook): IntegrityReport {
  const chapters = Array.isArray(book.chapters) ? book.chapters : [];
  const issues: IntegrityIssue[] = [];
  const texts = chapters.map(chapterText);
  const lens = texts.map((t) => t.replace(/\s+/g, "").length);
  const totalChars = lens.reduce((a, b) => a + b, 0);
  const n = chapters.length;
  if (n === 0) {
    return { ok: false, score: 0, chapters: 0, totalChars: 0, issues: [{ type: "empty", severity: "high", message: "全书没有任何章节" }], summary: "共 0 章，完整性 0/100：全书没有章节" };
  }
  const sortedLens = [...lens].sort((a, b) => a - b);
  const median = sortedLens[Math.floor(sortedLens.length / 2)] || 0;

  // 1) 章节编号顺序 / 缺章 / 重复（标题带「第N章」时）
  const nums = chapters.map((c) => chapterNumber(String(c.t ?? c.title ?? "")));
  const numbered = nums.filter((x): x is number => typeof x === "number").length;
  if (numbered >= 2 && numbered >= Math.ceil(n * 0.6)) {
    const seen = new Map<number, number>();
    for (let i = 0; i < n; i++) {
      const num = nums[i];
      if (num == null) continue;
      if (seen.has(num)) {
        issues.push({ type: "duplicate_chapter_number", severity: "high", chapter: i + 1, message: `第 ${i + 1} 节的章节号「第${num}章」与第 ${(seen.get(num) as number) + 1} 节重复` });
      } else seen.set(num, i);
      if (i > 0 && nums[i - 1] != null) {
        const prev = nums[i - 1] as number;
        if (num < prev) issues.push({ type: "chapter_out_of_order", severity: "high", chapter: i + 1, message: `第 ${i + 1} 节（第${num}章）排在第 ${i} 节（第${prev}章）之后，章节顺序颠倒` });
        else if (num > prev + 1 && num - prev <= 500) {
          const miss = prev + 1 === num - 1 ? `${prev + 1}` : `${prev + 1}–${num - 1}`;
          issues.push({ type: "missing_chapters", severity: "high", chapter: i + 1, message: `第 ${i} 节（第${prev}章）跳到第 ${i + 1} 节（第${num}章），疑似缺第 ${miss} 章` });
        }
      }
    }
  }

  // 2) 重复标题 / 空章 / 过短疑似截断
  const titleSeen = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const title = String(chapters[i]?.t ?? chapters[i]?.title ?? "").trim();
    if (!title) issues.push({ type: "empty_title", severity: "low", chapter: i + 1, message: `第 ${i + 1} 节没有标题` });
    if (title) {
      if (titleSeen.has(title)) issues.push({ type: "duplicate_title", severity: "medium", chapter: i + 1, message: `第 ${i + 1} 节标题「${title.slice(0, 24)}」与第 ${(titleSeen.get(title) as number) + 1} 节重复` });
      else titleSeen.set(title, i);
    }
    if (lens[i] === 0) { issues.push({ type: "empty_chapter", severity: "high", chapter: i + 1, message: `第 ${i + 1} 节正文为空` }); continue; }
    const threshold = Math.max(120, Math.floor(median * 0.2));
    if (lens[i] < threshold) {
      issues.push({ type: "short_chapter", severity: "medium", chapter: i + 1, message: `第 ${i + 1} 节仅 ${lens[i]} 字（中位 ${median} 字），疑似抓取截断或未加载完` });
    }
  }

  // 3) 章首/章末截断迹象 + 分页/加载占位文字
  const PAGE_MARK = /(本章未完|点击下一页|下一页继续|精彩内容正在加载|正在加载中|加载中|请点击下一页|readmore|继续阅读下一页|loading)/i;
  for (let i = 0; i < n; i++) {
    const t = texts[i];
    if (!t) continue;
    const first = (chapters[i]?.p || [])[0]?.trim() ?? "";
    const lastPara = (chapters[i]?.p || []).slice().reverse().find((x) => String(x || "").trim()) ?? "";
    const last = String(lastPara).trim();
    if (/^[，。、；：,.;:）)\]】」』”’]/.test(first) || /^[a-z]/.test(first)) {
      issues.push({ type: "truncated_start", severity: "medium", chapter: i + 1, message: `第 ${i + 1} 节开头像半句（以「${first.slice(0, 1)}」起始）：${first.slice(0, 24)}` });
    }
    const endCh = last.slice(-1);
    if (endCh && !/[。！？…”』」"’）).!?~—\-]/.test(endCh)) {
      issues.push({ type: "truncated_end", severity: "medium", chapter: i + 1, message: `第 ${i + 1} 节结尾没有句末标点，疑似截断：「…${last.slice(-18)}」` });
    } else if (/[，、；：,;:]$/.test(last)) {
      issues.push({ type: "truncated_end", severity: "medium", chapter: i + 1, message: `第 ${i + 1} 节以逗号/分号结尾，疑似截断：「…${last.slice(-18)}」` });
    }
    const pm = t.match(PAGE_MARK);
    if (pm) issues.push({ type: "page_marker", severity: "medium", chapter: i + 1, message: `第 ${i + 1} 节含分页/未加载标记「${pm[1]}」，正文可能不完整` });
  }

  // 4) 章节间连贯性：相邻章首尾重复 / 无分隔直接拼接 / 大段互相包含
  for (let i = 0; i + 1 < n; i++) {
    const prevP = chapters[i]?.p || [];
    const nextP = chapters[i + 1]?.p || [];
    const prevLast = String(prevP.slice().reverse().find((x) => String(x || "").trim()) || "").trim();
    const nextFirst = String(nextP.find((x) => String(x || "").trim()) || "").trim();
    if (prevLast && nextFirst) {
      if (prevLast.length >= 8 && prevLast === nextFirst) {
        issues.push({ type: "boundary_duplicate", severity: "medium", chapter: i + 2, message: `第 ${i + 1} 节结尾与第 ${i + 2} 节开头是同一段（可能重复抓取/分页重叠）` });
      } else if (prevLast.length >= 20 && nextFirst.length >= 20 && (prevLast.endsWith(nextFirst) || nextFirst.startsWith(prevLast))) {
        issues.push({ type: "boundary_overlap", severity: "medium", chapter: i + 2, message: `第 ${i + 1} 节与第 ${i + 2} 节交界处文字重叠` });
      } else if (prevLast.slice(-20) === nextFirst.slice(0, 20) && prevLast.length >= 20) {
        issues.push({ type: "boundary_overlap", severity: "medium", chapter: i + 2, message: `第 ${i + 1} 节结尾与第 ${i + 2} 节开头重复 20 字` });
      }
    }
  }

  const high = issues.filter((x) => x.severity === "high").length;
  const medium = issues.filter((x) => x.severity === "medium").length;
  const low = issues.filter((x) => x.severity === "low").length;
  const score = Math.max(0, Math.min(100, 100 - high * 15 - medium * 6 - low * 2));
  const ok = high === 0 && medium === 0;
  const top = issues.slice(0, 6).map((x) => x.message).join("；");
  const summary = `《${book.title || book.name || ""}》共 ${n} 章 / 约 ${totalChars} 字，完整性 ${score}/100（高 ${high} / 中 ${medium} / 低 ${low}）` + (issues.length ? `：${top}${issues.length > 6 ? " …等" : ""}` : "：未发现明显顺序/截断/衔接问题");
  return { ok, score, chapters: n, totalChars, issues, summary };
}
