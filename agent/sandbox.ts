import { defineSandbox } from "eve/sandbox";
import { DockerSandbox } from "eve/sandbox/docker";

// 每个会话一个独立 Docker 容器（eve 默认镜像：Ubuntu + Node 26 + Python3 + git + curl 等）。
// 内置 bash / read_file / write_file / edit_file 都在这个容器里运行，与宿主机文件系统隔离。
export const environment = DockerSandbox.environment();
export default defineSandbox(() => environment.open());
