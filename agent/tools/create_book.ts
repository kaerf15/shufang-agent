import { defineTool } from "eve/tools";
import { z } from "zod";
import { createBook } from "../lib/manage";

export default defineTool({
  description:
    "上架一本全新的书到书架（写进书库、同步听书数据、App 书架立即可见）。用于用户给出一本书名/简介/章节正文让你上架，或你先用 fetch_url 从网页读到正文后再上架。chapters 必须是真实正文（每章 {title, paragraphs} 或 {title, text}），禁止编造不存在的书或空章节；上架前最好先 list_books 确认没有同名书，重复上架会产生另一本。成功后返回 slug（可用于 book://slug 链接）。",
  inputSchema: z.object({
    title: z.string().min(1).describe("书名"),
    author: z.string().optional().describe("作者"),
    desc: z.string().optional().describe("简介"),
    status: z.string().optional().describe("状态标签，如 已完结 / 连载中（默认 连载中）"),
    chips: z.array(z.string()).optional().describe("可选：自定义标签 [节数, 字数, 状态]；不传会自动生成"),
    slug: z.string().optional().describe("可选：英文/数字 slug（如 my-new-book）；不传自动生成"),
    g1: z.string().optional().describe("封面渐变起始色，如 #8d3b2c"),
    g2: z.string().optional().describe("封面渐变结束色，如 #c56a52"),
    cover: z.string().optional().describe("封面图 URL（一般留空，之后用 generate_image 配封面）"),
    source: z.string().optional().describe("内容来源网址（可选）"),
    chapters: z.array(z.object({
      title: z.string().describe("章节标题"),
      paragraphs: z.array(z.string()).optional().describe("正文段落数组（每段一个字符串）"),
      text: z.string().optional().describe("或者整章正文，用换行分段"),
    })).min(1).describe("章节列表，每章必须有标题和正文"),
  }),
  execute(input) {
    const chapters = input.chapters.map((c) => ({
      title: c.title,
      paragraphs: c.paragraphs && c.paragraphs.length ? c.paragraphs : String(c.text || "").replace(/\r\n/g, "\n").split(/\n+/).map((x) => x.trim()).filter((x) => x.length > 0),
    }));
    const { chapters: _ch, ...rest } = input;
    return createBook({ ...rest, chapters });
  },
});
