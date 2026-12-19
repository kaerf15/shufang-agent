import { mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { randomBytes } from "node:crypto";

/** 原子写文件：先写同目录临时文件再 rename 覆盖；崩溃/断电不会留下写了一半的目标文件。 */
export function writeFileAtomic(file: string, data: string | Buffer, opts?: { mode?: number }): void {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = file + ".tmp-" + process.pid + "-" + randomBytes(4).toString("hex");
  try {
    writeFileSync(tmp, data, opts);
    renameSync(tmp, file);
  } catch (e) {
    try { rmSync(tmp, { force: true }); } catch { /* ignore */ }
    throw e;
  }
}

export function writeJsonAtomic(file: string, value: unknown, pretty = false): void {
  writeFileAtomic(file, JSON.stringify(value, null, pretty ? 1 : undefined));
}
