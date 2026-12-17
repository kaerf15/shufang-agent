# 书架（shufang-agent）

个人在手机上看书、听书、问 AI 的轻应用（PWA，可加到主屏幕）。基于 [eve](https://eve.dev) 自托管在 sg-vps，**不经 Vercel 部署**。

- 线上入口：<https://43.156.152.70.sslip.io/books/agent/>（必须 HTTPS；`http://43.156.152.70/books/agent/` 会 302 过来）
- 定位：一个人的私密书架（中文成人虚构文学），不是内容平台、不做 SEO/对外运营

## 功能

| 标签 | 内容 |
|---|---|
| 书架 | 54 本书的 iOS 列表（封面 / 作者 / 节数 / 字数 / 状态 / 继续阅读进度）；详情页（封面、简介、完整目录）；应用内阅读器（无限滚动自动加载下一章、顶部「目录」抽屉随时跳章、Aa 字号、插图、进度保存） |
| 阅读时 | 右下角「问 AI」（底部聊天抽屉，自动带上当前书名 / 节号 / 章节名，共用主助手会话）、「听书」（选音色 / 选章节 / 缓存状态 / 单章预生成 / 播放条） |
| 书源 | 记录有书的网站：增删改查、搜索、备注标签 |
| 助手 | `书架助手`：问剧情 / 查原文 / 翻书目 / 联网找书（DeepSeek `deepseek_web_search`）/ 记书源 / 管书 / 多米配图 |

## 技术栈（全用 DeepSeek + 多米）

- **Agent 框架**：eve 1.18（`agent/agent.ts`，模型 `deepseek-flash`，`@ai-sdk/openai-compatible`，`defaultTools: false`）
- **模型 / 联网搜索 / 语音识别**：DeepSeek 官方 API（`DEEPSEEK_API_KEY`）；ASR 走 `/v1/tools/asr`
- **作图**：多米 `duomiapi.com`（`DUOMI_API_KEY`，默认 `gpt-image-2.5-sunburst`）
- **听书 TTS**：`books-tts`（systemd，127.0.0.1:8113，Caddy `/books/api/*`）；单音色按章缓存；已有「多角色画本」的章节自动走多角色；本仓库新增后台预生成任务（`/eve/v1/web/tts/prefetch`）
- **沙箱**：eve Docker 沙箱（每会话独立容器），内置 `bash/read_file/write_file/edit_file` 可用
- **前端**：零依赖单页（`ui/app.html|css|js`，由 `scripts/build-ui.mjs` 打包成 `agent/lib/ui.ts`），iOS 风格，深浅色自适应，PWA（`manifest.webmanifest` + `sw.js` 外壳离线缓存）

## 目录

```
agent/agent.ts            模型与 agent 定义
agent/instructions.md     系统提示词（身份 / 工具 / 行为规则）
agent/sandbox.ts          Docker 沙箱
agent/channels/eve.ts     eve HTTP API（turnPolicy: queue）
agent/channels/web.ts     页面、静态资源、REST API、ASR 代理
agent/lib/                library（检索）· manage（上下架/改书）· sites（书源）· tts（预生成）· imagegen（多米）· ui
agent/tools/              list_books search_library read_chapter search_catalog web_search
                          manage_book edit_book list_sites add_site manage_site generate_image + 沙箱 4 件套
ui/                       前端源码（改完执行 npm run ui）
scripts/build-ui.mjs       ui/ → agent/lib/ui.ts
scripts/build-tts-webroot.mjs  从书籍 JSON 生成听书后端读取的极简章节 HTML
tests/logic.test.mjs      回归 + 属性测试（node --test）
```

## 常用命令

```bash
npm install
npm test                 # node --test tests/*.test.mjs（不联网，用临时数据）
npm run ui               # 改了 ui/ 之后必须执行
npx tsc --noEmit
npx eve build            # 需要 Docker（沙箱模板）；本地没有 Docker 时到服务器上 build
# 本地调试（需要真实书数据与 key）
DEEPSEEK_API_KEY=... BOOKS_DIR=... npx eve dev
```

## 服务器上的目录与环境

| 路径 | 内容 |
|---|---|
| `/opt/shufang-agent` | 本仓库部署目录（systemd `shufang-agent`，`127.0.0.1:3216`） |
| `/etc/shufang-agent.env` | 密钥与路径（不入库） |
| `/srv/books-src/data/books`、`catalog.json` | 书籍 JSON（上架）与书目；`books_off/` 为下架 |
| `/srv/shudan-assets` | 封面、插图、图标等静态资源（`/books/assets/*`） |
| `/opt/shufang-agent-data/sites.json` | 书源库数据 |
| `/srv/shudan-tts-webroot` | 听书后端读取的极简章节 HTML（自动生成） |
| `/var/cache/books-tts` | TTS 音频缓存（单音色 + 多角色） |

环境变量：`DEEPSEEK_API_KEY`、`DEEPSEEK_BASE_URL`、`DEEPSEEK_MODEL`、`DUOMI_API_KEY`、`BOOKS_DIR`、`CATALOG_PATH`、`BOOKS_OFF_DIR`、`SITES_FILE`、`ASSETS_DIR`、`TTS_WEBROOT`、`TTS_INTERNAL_URL`、`TTS_CACHE_DIR`、`APP_VERSION`。

## 更新部署

```bash
git add -A && git commit -m "..." && git push
ssh sg-vps 'cd /opt/shufang-agent && git pull && export PATH=/opt/node24/bin:$PATH && set -a && . /etc/shufang-agent.env && set +a && npx eve build && systemctl restart shufang-agent'
```

改前端资源后把 `web.ts` 的 `APP_VERSION` 与 `sw.js` 里的 `CACHE` / `SHELL` 版本字符串一起递增，避免旧 PWA 外壳缓存。

## 对外 HTTP 接口（`/books/agent/eve/v1/...`）

- eve 会话：`POST /session`、`POST /session/:id`、`GET /session/:id/stream?follow=false`、`POST /session/:id/cancel|end`
- 页面资源：`/eve/v1/web/app`、`app.css`、`app.js`、`manifest.webmanifest`、`sw.js`、`health`
- 书架：`GET /eve/v1/web/books`、`GET /eve/v1/web/book?slug=`、`GET /eve/v1/web/chapter?slug=&i=`
- 书源：`GET|POST /eve/v1/web/sites`、`DELETE /eve/v1/web/sites/:id`
- 听书：`GET /eve/v1/web/tts/cache?slug=&voice=`、`POST /eve/v1/web/tts/prefetch`、`GET /eve/v1/web/tts/job/:id`
- 语音：`POST /eve/v1/web/asr`；旧地址 `/shelf`、`/sites` 302 到单页 `#shelf` / `#sources`

## 命名约定（一个概念一个名字）

书架（App / 书库）· 书源（有书的网站）· 书目（catalog / 书单数据）· 多角色朗读（画本，cast）· 预生成（界面统一叫“预生成”，即把音频提前写进缓存）· 单音色朗读 · 目录（章节列表）· 问 AI。

## 已知边界

- 无登录鉴权：知道地址的人都能用（个人自用；如外发需加口令）
- `/books/agent/*` 页面可被搜索引擎索引（title/description/JSON-LD 已就绪，robots.txt 允许抓取）；仍不做采购类 GEO 运营
- 多角色朗读只覆盖已有画本的章节；其音频仍按段按需合成（有缓存）
- 旧静态阅读站、旧构建脚本与画本前端已下线；`/books/<旧地址>` 302 到本 App
