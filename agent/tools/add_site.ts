import { defineTool } from "eve/tools";
import { z } from "zod";
import { addSite } from "../lib/sites";

export default defineTool({
  description:
    "Record a book website into the user's 书源库 (knowledge base). Call this when the user says they found a site with books and wants it saved, e.g. '把这个站记下来'. Provide name/url and optionally type, note, tags. If the URL already exists it updates the note.",
  inputSchema: z.object({
    name: z.string().describe("Short site name"),
    url: z.string().describe("Site URL"),
    type: z.string().optional().describe("e.g. 原创/转载/聚合/付费/论坛"),
    note: z.string().optional().describe("What is on the site, quality, caveats"),
    tags: z.array(z.string()).optional(),
  }),
  execute({ name, url, type, note, tags }) {
    try {
      const s = addSite({ name, url, type, note, tags });
      return { ok: true, site: s };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  },
});
