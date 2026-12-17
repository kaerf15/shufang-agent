import { defineTool } from "eve/tools";
import { z } from "zod";
import { readChapter } from "../lib/library";

export default defineTool({
  description:
    "Read one chapter of a book in 书架 by book slug and 0-based chapter index (as returned by search_library). Returns the chapter title and text. Long chapters are truncated; use search_library again to locate other passages.",
  inputSchema: z.object({
    slug: z.string().min(1).describe("Book slug, e.g. huangchaomishi"),
    chapter: z.number().int().min(0).describe("0-based chapter index"),
  }),
  execute({ slug, chapter }) {
    return readChapter(slug, chapter);
  },
});
