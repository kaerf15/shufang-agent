// 测试辅助：让 Node 原生 TS 类型剥离也能解析 agent/ 内无扩展名的相对导入（与 bundler 行为一致）。
import { registerHooks } from "node:module";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

let registered = false;

export function registerTsExtensionless() {
  if (registered) return;
  registered = true;
  registerHooks({
    resolve(specifier, context, nextResolve) {
      if (
        (specifier.startsWith("./") || specifier.startsWith("../")) &&
        !/\.[a-z0-9]+$/i.test(specifier) &&
        context.parentURL &&
        context.parentURL.startsWith("file:")
      ) {
        try {
          const base = new URL(specifier, context.parentURL).href;
          for (const ext of [".ts", "/index.ts"]) {
            if (existsSync(fileURLToPath(base + ext))) return nextResolve(specifier + ext, context);
          }
        } catch {
          /* fall through */
        }
      }
      return nextResolve(specifier, context);
    },
  });
}
