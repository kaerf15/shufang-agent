// 把 ui/app.html、ui/app.css、ui/app.js 打包成 agent/lib/ui.ts（Three raw string exports）
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const map = { APP_HTML: "ui/app.html", APP_CSS: "ui/app.css", APP_JS: "ui/app.js" };
let out = "// 书房 App 前端资源（iOS 风格单页：书架 / 书源 / 助手）—— 由 scripts/build-ui.mjs 从 ui/ 生成，请勿手改本文件\n";
for (const [name, file] of Object.entries(map)) {
  const s = readFileSync(join(root, file), "utf8");
  if (s.includes("`") || s.includes("${")) throw new Error(file + " contains characters unsafe for a template literal");
  out += `export const ${name} = String.raw\`${s}\`;\n\n`;
}
writeFileSync(join(root, "agent/lib/ui.ts"), out, "utf8");
console.log("ui.ts regenerated", out.length, "bytes");
