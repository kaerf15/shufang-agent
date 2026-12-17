import { defineTool } from "eve/tools";
import { z } from "zod";
import { searchCatalog } from "../lib/library";

export default defineTool({
  description:
    "Search the 书房 catalog (书单, catalog.json): the full list of known books with status 已上架 (already in the library) or 待抓 (listed but not yet fetched). Use it when the user asks whether a book is in the list, what is pending, or who wrote something that may not be in the library yet.",
  inputSchema: z.object({
    query: z.string().optional().describe("Optional title or author keyword"),
  }),
  execute({ query }) {
    return searchCatalog(query);
  },
});
