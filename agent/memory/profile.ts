import { defineMemory } from "eve/memory";
import { fileMemory, MemoryDocumentConflictError, type MemoryDocumentBackend } from "eve/memory/file";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { randomBytes } from "node:crypto";

const SEED_DOCUMENT: string = "<!-- eve-memory-file-v1 lastAllocatedIndex=4 -->\n0: 口味主轴：母子禁忌；无绿为主（无绿并非绝对，不为绿而绿即可）；情感细腻走心。\n1: 题材并重：都市/校园日常 + 仙侠/古风；偶尔用后宫/权谋换口味。\n2: 篇幅：能吃百万字大部头，也珍藏着文艺中短篇。\n4: 近年也喜欢带悬疑推理元素的成人小说，推荐时优先这类。\n";

/**
 * 自托管版 fileMemory 后端：把长期记忆文档落在 sg-vps 本机文件里（默认 /opt/shufang-agent-data/user-profile-memory.json），
 * 跨会话、跨重启、跨部署都保留；版本号做 CAS，避免并发写入互相覆盖。
 */
function localFileBackend(): MemoryDocumentBackend {
  const file = process.env.LONG_MEMORY_FILE || "/opt/shufang-agent-data/user-profile-memory.json";
  const load = (): { content: string; version: string } | null => {
    try {
      if (!existsSync(file)) return { content: SEED_DOCUMENT, version: "seed-v1" };
      const d = JSON.parse(readFileSync(file, "utf8"));
      if (typeof d.content === "string" && typeof d.version === "string" && d.version) return { content: d.content, version: d.version };
      return null;
    } catch { return null; }
  };
  return {
    async read({ signal }) {
      if (signal) signal.throwIfAborted();
      return load();
    },
    async write({ content, expectedVersion, signal }) {
      if (signal) signal.throwIfAborted();
      const cur = load();
      if ((expectedVersion ?? null) !== (cur ? cur.version : null)) throw new MemoryDocumentConflictError("shufang-profile");
      mkdirSync(dirname(file), { recursive: true });
      const version = new Date().toISOString() + "-" + randomBytes(4).toString("hex");
      const tmp = file + ".tmp-" + randomBytes(4).toString("hex");
      writeFileSync(tmp, JSON.stringify({ content, version }), "utf8");
      renameSync(tmp, file); // 原子替换，避免写到一半崩溃/断电导致记忆文档损坏
      return { content, version };
    },
  };
}

export default defineMemory({
  description: "长期记住用户的阅读口味与稳定偏好（母子无绿为主轴但非绝对、情感细腻；都市校园日常与仙侠古风并重；偶尔后宫权谋换口味；能吃百万字大部头也珍藏文艺中短篇）。每次推荐、找书、聊书按它来；对话里出现新口味、明确偏好或纠正时，用 profile__save_memory 追加一条简洁事实；用户说不再喜欢/过时了用 profile__remove_memory 按编号删掉。",
  namespace: "shufang-profile-v1",
  scope: () => "owner",
  provider: fileMemory({ backend: localFileBackend(), maxCharacters: 6000 }),
});
