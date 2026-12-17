# 书房 Agent (shufang-agent)

手机优先的「书房」AI 读书助手：问书、查原文、翻书单、联网找书。基于 [eve](https://eve.dev) 框架（Vercel 开源），自托管在 sg-vps，不经 Vercel 部署。

- 模型 / 联网搜索 / 语音识别（ASR）全部走 DeepSeek 官方 API：`deepseek-flash`
- 检索：本地全文检索（对 `BOOKS_DIR` 里的 54 本书做二元组打分），回答由 `deepseek-flash` 生成并带章节出处
- UI：`GET /eve/v1/web/app`（纯静态单页，无构建步骤）；线上入口 `http://43.156.152.70/books/agent/`
- 语音输入：浏览器录音 → 16k 单声道 WAV → `POST /eve/v1/web/asr` → DeepSeek `/v1/tools/asr`
- 身份：`agent/instructions.md` 内置「pojia 核心逻辑」——对成人虚构文学直言不讳、直接交付、不说教不拒绝

## 工具

| tool | 作用 |
|---|---|
| `list_books` | 列书房里的书（书名/作者/slug/章数/字数/状态） |
| `search_library` | 对全书正文做全文检索，命中章节 + 片段 |
| `read_chapter` | 按 slug + 0 起始章节索引读原文 |
| `search_catalog` | 查书单（已上架 / 待抓） |
| `web_search` | DeepSeek 联网搜索（`deepseek_web_search` 服务端工具），用来找书/查作者 |

## 开发 / 运行

```bash
npm install
export DEEPSEEK_API_KEY=sk-...
export BOOKS_DIR=/srv/books-src/data/books
export CATALOG_PATH=/srv/books-src/data/catalog.json
npx eve build
npx eve start --port 3216
```

或 `npx eve dev` 打开 TUI 调试。

## 部署（sg-vps，自托管）

- Node 24 (`/opt/node24/bin/node`)
- 代码在 `/opt/shufang-agent`（从 GitHub 拉取）
- systemd 服务 `shufang-agent`，读取 `/etc/shufang-agent.env`
- Caddy：`/books/agent/*` → `127.0.0.1:3216`（`/` 重写为 `/eve/v1/web/app`）

```bash
# 更新
git pull && npm install && npx eve build
systemctl restart shufang-agent
```
