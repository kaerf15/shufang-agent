import { defineTool } from "eve/tools";
import { z } from "zod";
import { getBooks } from "../lib/library";
import { analyzeBookIntegrity } from "../lib/integrity";

export default defineTool({
  description:
    "检查一本书的内容完整性（不发网络请求，纯本地分析）：章节顺序（编号是否连续/倒序/重复）、缺章/重复章、空章/过短章（疑似截断）、章首半句/章末没有句末标点/分页加载标记、相邻章节首尾重复或重叠。抓书/补章/上架后、或用户问「书完整吗/有没有缺章/章节乱序/内容断了」时调用。返回 score(0–100)、ok、issues（type/severity/chapter/message）和 summary。",
  inputSchema: z.object({
    slug: z.string().describe("书籍 slug"),
    detail: z.boolean().optional().describe("true=返回全部 issues；默认只返回前 20 条"),
  }),
  execute({ slug, detail }) {
    const b = getBooks().find((x) => x.slug === slug) as unknown as { title?: string; chapters?: { t?: string; p?: string[] }[] } | undefined;
    if (!b) return { ok: false, error: `找不到书：${slug}` };
    const rep = analyzeBookIntegrity(b);
    return { ...rep, issues: detail ? rep.issues : rep.issues.slice(0, 20) };
  },
});
