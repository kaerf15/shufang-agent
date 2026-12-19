import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { randomBytes } from "node:crypto";

/** 原子写 JSON（同目录临时文件 + rename）；内联一份让 sites.ts 保持零本地依赖，原生 TS 测试可直接加载。 */
function writeJsonAtomic(file: string, value: unknown, pretty = false): void {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = file + ".tmp-" + process.pid + "-" + randomBytes(4).toString("hex");
  try {
    writeFileSync(tmp, JSON.stringify(value, null, pretty ? 1 : undefined), "utf8");
    renameSync(tmp, file);
  } catch (e) { try { rmSync(tmp, { force: true }); } catch { /* ignore */ } throw e; }
}

export type Site = {
  id: string;
  name: string;
  url: string;
  type?: string;
  note?: string;
  tags?: string[];
  addedAt?: string;
  contentScore?: number;   // 内容质量 1–5（越高越好）
  crawlEase?: number;      // 可抓性/反爬友好度 0–5（越高越容易；0=失效）
  priorityScore?: number;  // = contentScore*20 + crawlEase
  priority?: number;       // 综合排名，1 最高
  priorityNote?: string;   // 一句话理由
  priorityUpdatedAt?: string;
  role?: "library" | "discussion" | "hybrid" | string; // library=藏书/阅读站，discussion=书评讨论社区，hybrid=兼有
};

const SITES_FILE = process.env.SITES_FILE || join(process.cwd(), "data", "sites.json");

const SEED: Site[] = [
  {
    "id": "cool18",
    "name": "禁忌书屋（酷18）",
    "url": "https://www.cool18.com/bbs4/index.php",
    "type": "论坛 / 原创连载",
    "note": "定位：成人文学论坛，原创连载与转载混发，长篇多。\n藏书：很丰富——连载原帖、补全完结帖、上千部老文合集。\n反爬：弱——网页直出正文；少数版块需登录或年龄确认。\n收费：免费。",
    "tags": [
      "论坛",
      "原创",
      "连载",
      "合集",
      "老文",
      "丰富度最高",
      "实测易抓",
      "纹面"
    ],
    "addedAt": "2026-12-17T15:00:00.000Z",
    "contentScore": 5,
    "crawlEase": 4,
    "priorityScore": 104,
    "priorityNote": "资源最厚（原帖/网友补全/老文合集多），免登录基本能抓，首选",
    "priorityUpdatedAt": "2026-12-19T20:30:00.000Z",
    "priority": 1,
    "role": "library"
  },
  {
    "id": "xbookcn",
    "name": "中文成人文学网（xbookcn）",
    "url": "https://xbookcn.org/",
    "type": "聚合 / 转载",
    "note": "定位：中文成人文学聚合站，长篇为主、按章排版干净。\n藏书：丰富——完本多、版本较全，少数删节或改名。\n反爬：中偏强——内页与搜索常被 Cloudflare 拦，需浏览器过验证。\n收费：免费。",
    "tags": [
      "聚合",
      "转载",
      "在线阅读",
      "手机友好",
      "多镜像",
      "Cloudflare拦截"
    ],
    "addedAt": "2026-12-17T15:00:00.000Z",
    "contentScore": 5,
    "crawlEase": 2,
    "priorityScore": 102,
    "priorityNote": "长篇全、按章排版好（本架多本底本），但内页常被 Cloudflare 拦，需浏览器过验证",
    "priorityUpdatedAt": "2026-12-19T20:30:00.000Z",
    "priority": 2,
    "role": "library"
  },
  {
    "id": "po18book",
    "name": "PO18小说网（po18book.com）",
    "url": "https://www.po18book.com/",
    "type": "免费 / 成人原创阅读",
    "tags": [
      "免费",
      "在线阅读",
      "高辣",
      "成人言情",
      "镜像"
    ],
    "note": "定位：成人言情/高辣小说在线阅读站，偏女性向。\n藏书：较多——分类全、有排行，多为转载镜像。\n反爬：弱——免登录可读；页面 GBK 编码需转码。\n收费：免费。",
    "contentScore": 4,
    "crawlEase": 4,
    "priorityNote": "成人言情量大、免登录章节可读；镜像版内容需抽样核对",
    "priorityScore": 84,
    "priorityUpdatedAt": "2026-12-19T20:30:00.000Z",
    "addedAt": "2026-12-19T20:30:00.000Z",
    "priority": 3,
    "role": "library"
  },
  {
    "id": "p8crackn",
    "name": "po18书屋（p8crackn.com）",
    "url": "https://www.p8crackn.com/",
    "type": "免费 / 成人言情阅读",
    "tags": [
      "免费",
      "在线阅读",
      "高辣",
      "成人言情",
      "有广告"
    ],
    "note": "定位：成人言情在线阅读站，主打高辣/言情/耽美。\n藏书：较多——有分类、完本与排行，更新较快。\n反爬：弱——免登录可读；长章分页、页面有广告。\n收费：免费。",
    "contentScore": 4,
    "crawlEase": 4,
    "priorityNote": "免登录可读、成人言情多；有广告且长章分页",
    "priorityScore": 84,
    "priorityUpdatedAt": "2026-12-19T20:30:00.000Z",
    "addedAt": "2026-12-19T20:30:00.000Z",
    "priority": 4,
    "role": "library"
  },
  {
    "id": "freexiaoshuo",
    "name": "免费小说网（freexiaoshuo.com）",
    "url": "http://www.freexiaoshuo.com/index.html",
    "type": "免费 / 精校全本下载",
    "tags": [
      "免费",
      "TXT下载",
      "精校",
      "全本",
      "主流网文"
    ],
    "role": "library",
    "note": "定位：免费下载精校全本 TXT 的网站，偏主流网文（玄幻/都市/仙侠/历史等）。\n藏书：较多——只收全本/精校版，校对质量较好；成人向内容少。\n反爬：弱——静态页面、免登录可直接浏览与下载。\n收费：免费。",
    "contentScore": 4,
    "crawlEase": 4,
    "priorityNote": "精校全本质量稳、静态页好抓；偏主流网文，成人向少",
    "priorityScore": 84,
    "priorityUpdatedAt": "2026-12-19T20:45:00.000Z",
    "addedAt": "2026-12-19T20:45:00.000Z",
    "priority": 5
  },
  {
    "id": "1f63a2a4",
    "name": "宿趣文学",
    "url": "https://www.suqu.cc/",
    "type": "转载/在线阅读",
    "note": "定位：免费在线阅读站，偏成人/都市/言情长篇。\n藏书：中等偏多——整本与作品集可看，质量参差。\n反爬：弱——免登录直读；页面老旧、广告多。\n收费：免费。",
    "tags": [
      "在线阅读",
      "作品集",
      "完结本",
      "大魔鬼王",
      "江山风月剑"
    ],
    "addedAt": "2026-12-17T15:58:04.275Z",
    "contentScore": 4,
    "crawlEase": 4,
    "priorityScore": 84,
    "priorityNote": "全本/作者作品集，免登录好抓；老站有广告、正文需抽样核对",
    "priorityUpdatedAt": "2026-12-19T20:30:00.000Z",
    "priority": 6,
    "role": "library"
  },
  {
    "id": "xshubao2",
    "name": "第二书包网（xshubao2.net）",
    "url": "https://www.xshubao2.net/",
    "type": "免费 / 在线阅读",
    "tags": [
      "免费",
      "在线阅读",
      "成人向",
      "都市",
      "玄幻",
      "耽美"
    ],
    "role": "library",
    "note": "定位：免费在线阅读网，含成人向、都市、玄幻、耽美、高辣等分类，也有精品推荐与排行榜。\n藏书：较多——书库、完本、排行榜齐全，连载与完本都有。\n反爬：弱——免登录可在网页看目录与章节，静态页易抓；页面有广告，章节链接在书籍页里找。\n收费：免费。",
    "contentScore": 4,
    "crawlEase": 4,
    "priorityNote": "免费成人向/综合小说多、免登录可读；有广告，常换域名",
    "priorityScore": 84,
    "priorityUpdatedAt": "2026-12-19T20:45:00.000Z",
    "addedAt": "2026-12-19T20:45:00.000Z",
    "priority": 7
  },
  {
    "id": "lightnovelcn",
    "name": "轻之国度（lightnovel.cn）",
    "url": "https://www.lightnovel.cn/",
    "type": "社区 / 轻小说与原创讨论",
    "tags": [
      "论坛",
      "轻小说",
      "原创",
      "同人",
      "资源"
    ],
    "note": "定位：NACG 轻小说社群，含轻小说、原创、同人与 EPUB 讨论区。\n藏书：较大——轻小说/同人资源与更新帖多，讨论活跃。\n反爬：中——首页可匿名访问，下载/部分版块要注册登录。\n收费：免费。",
    "contentScore": 4,
    "crawlEase": 3,
    "priorityNote": "轻小说/同人讨论集中、资源多；部分需注册登录",
    "priorityScore": 83,
    "priorityUpdatedAt": "2026-12-19T20:40:00.000Z",
    "addedAt": "2026-12-19T20:40:00.000Z",
    "priority": 8,
    "role": "hybrid"
  },
  {
    "id": "lkong",
    "name": "龙的天空（龙空 lkong.com）",
    "url": "https://lkong.com/",
    "type": "论坛 / 网文书评与推书",
    "tags": [
      "论坛",
      "书评",
      "推书",
      "排雷",
      "网文"
    ],
    "note": "定位：老牌网文评论论坛，有网文江湖、原创评论与推书/排雷讨论。\n藏书：不是藏书站；书评/书单质量高，适合先看口碑再找书。\n反爬：中——首页与版块可匿名浏览，部分帖子需登录，偶有限流。\n收费：免费。",
    "contentScore": 4,
    "crawlEase": 3,
    "priorityNote": "网文书评/推书质量高；偏主流网文，成人向少",
    "priorityScore": 83,
    "priorityUpdatedAt": "2026-12-19T20:40:00.000Z",
    "addedAt": "2026-12-19T20:40:00.000Z",
    "priority": 9,
    "role": "discussion"
  },
  {
    "id": "esjzone",
    "name": "ESJ Zone 轻小说（esjzone.cc）",
    "url": "https://www.esjzone.cc/",
    "type": "轻小说 / 原创与翻译",
    "tags": [
      "轻小说",
      "R18",
      "原创",
      "翻译",
      "繁体"
    ],
    "note": "定位：繁体轻小说社区（含 R18 区），翻译与原创连载。\n藏书：丰富、质量较高——更新勤，繁体为主。\n反爬：中——列表免登录，正文多数要注册登录。\n收费：免费（需注册）。",
    "contentScore": 4,
    "crawlEase": 2,
    "priorityNote": "R18/轻小说质量高、更新多；但需注册登录才能看正文",
    "priorityScore": 82,
    "priorityUpdatedAt": "2026-12-19T20:30:00.000Z",
    "addedAt": "2026-12-19T20:30:00.000Z",
    "priority": 10,
    "role": "library"
  },
  {
    "id": "pixiv",
    "name": "pixiv 小说频道",
    "url": "https://www.pixiv.net/novel/",
    "type": "原创 / 轻小说与同人",
    "note": "定位：pixiv 小说频道，海量免费原创与同人小说，日系/二次元向、含 R-18 分区。\n藏书：极大——标签、搜索与排行榜齐全，质量参差但头部作品水准高。\n反爬：中——R-18 与部分搜索需登录并确认年龄，站方有请求签名和限流，批量抓易 429。\n收费：免费（看小说不收费，部分功能另有会员）。",
    "tags": [
      "小说频道",
      "原创",
      "同人",
      "R-18",
      "需登录"
    ],
    "addedAt": "2026-12-17T15:00:00.000Z",
    "contentScore": 4,
    "crawlEase": 2,
    "priorityScore": 82,
    "priorityNote": "原创/同人小说质量高、量极大；R-18 与部分搜索需登录，有限流",
    "priorityUpdatedAt": "2026-12-19T20:30:00.000Z",
    "priority": 11,
    "role": "library"
  },
  {
    "id": "chunman4",
    "name": "新春满四合院（chunman4.com）",
    "url": "https://chunman4.com/",
    "type": "论坛 / 成人小说与讨论",
    "tags": [
      "论坛",
      "成人小说",
      "原创",
      "绿帽",
      "需登录"
    ],
    "note": "定位：成人向综合论坛，集中在绿帽/换妻题材的小说与讨论。\n藏书：中等——原创与转载帖，题材集中。\n反爬：中——版块需注册登录，未登录只能看首页。\n收费：免费（需注册）。",
    "contentScore": 4,
    "crawlEase": 2,
    "priorityNote": "题材集中、有原创；但需注册登录，未登录看不到正文",
    "priorityScore": 82,
    "priorityUpdatedAt": "2026-12-19T20:30:00.000Z",
    "addedAt": "2026-12-19T20:30:00.000Z",
    "priority": 12,
    "role": "hybrid"
  },
  {
    "id": "jjwxc",
    "name": "晋江论坛（bbs.jjwxc.net）",
    "url": "https://bbs.jjwxc.net/",
    "type": "论坛 / 言情与耽美讨论",
    "tags": [
      "论坛",
      "耽美",
      "言情",
      "推文",
      "讨论"
    ],
    "note": "定位：晋江文学城论坛，言情/耽美读者讨论、推文、排雷与作者交流集中。\n藏书：不是藏书站；讨论帖与口碑能帮快速筛出优质作品。\n反爬：中偏强——页面是 GBK 编码，部分版块要登录，反爬在加强。\n收费：免费。",
    "contentScore": 4,
    "crawlEase": 2,
    "priorityNote": "言情/耽美讨论质量高、推文多；需注意编码与部分登录限制",
    "priorityScore": 82,
    "priorityUpdatedAt": "2026-12-19T20:40:00.000Z",
    "addedAt": "2026-12-19T20:40:00.000Z",
    "priority": 13,
    "role": "discussion"
  },
  {
    "id": "douban",
    "name": "豆瓣小组（douban.com/group/）",
    "url": "https://www.douban.com/group/",
    "type": "社区 / 读书小组与书评",
    "tags": [
      "社区",
      "读书",
      "书评",
      "书单",
      "小组"
    ],
    "note": "定位：豆瓣小组，读书/小说类小组里的书评、书单、求推荐讨论多。\n藏书：不是藏书站；小组口碑与评分讨论适合筛优质书。\n反爬：中——部分页面可匿名看，搜索与部分小组要登录，有验证码/限流。\n收费：免费。",
    "contentScore": 4,
    "crawlEase": 2,
    "priorityNote": "读书小组口碑/书单质量高；需登录且反爬中等",
    "priorityScore": 82,
    "priorityUpdatedAt": "2026-12-19T20:40:00.000Z",
    "addedAt": "2026-12-19T20:40:00.000Z",
    "priority": 14,
    "role": "discussion"
  },
  {
    "id": "sis001",
    "name": "第一会所 SIS001",
    "url": "https://www.sis001.com/",
    "type": "论坛 / 首发",
    "note": "定位：老牌成人论坛，老文首发与连载多，题材广。\n藏书：很高——老文量大，不少附件已失效。\n反爬：强——需老账号登录，2025-03 起已关闭注册。\n收费：免费（需老账号）。",
    "tags": [
      "论坛",
      "首发",
      "老文",
      "停止注册",
      "登录墙"
    ],
    "addedAt": "2026-12-17T15:00:00.000Z",
    "contentScore": 4,
    "crawlEase": 1,
    "priorityScore": 81,
    "priorityNote": "很多老文首发；需老账号登录（2025-03 起关闭注册），搜索弱",
    "priorityUpdatedAt": "2026-12-19T20:30:00.000Z",
    "priority": 15,
    "role": "hybrid"
  },
  {
    "id": "allcp",
    "name": "青花鱼养殖交流论坛（allcp.net）",
    "url": "https://allcp.net/forum.php",
    "type": "论坛 / 原创BL与同人",
    "tags": [
      "论坛",
      "原创",
      "BL",
      "同人",
      "完结文",
      "需登录"
    ],
    "note": "定位：原创 BL/同人文学论坛（原创/同人/完结文窟）。\n藏书：中上——原创与完结文集中，总量不大。\n反爬：强——必须注册登录才看得到版块。\n收费：免费（需注册）。",
    "contentScore": 4,
    "crawlEase": 1,
    "priorityNote": "原创BL/同人文质量高；但必须注册登录才看得到",
    "priorityScore": 81,
    "priorityUpdatedAt": "2026-12-19T20:30:00.000Z",
    "addedAt": "2026-12-19T20:30:00.000Z",
    "priority": 16,
    "role": "hybrid"
  },
  {
    "id": "8b029984",
    "name": "八叉书库 8xsk.info 镜像",
    "url": "https://8xsk.info/",
    "type": "转载 / 完本",
    "note": "定位：成人/二次元向小说站镜像，转载与改写为主。\n藏书：中等——部分完整长篇，多为改写稿。\n反爬：中——不弹验证，但正文靠 JS 加载、需过年龄确认。\n收费：免费。",
    "tags": [
      "转载",
      "完本",
      "镜像",
      "可抓",
      "纹面"
    ],
    "addedAt": "2026-12-18T13:10:53.709Z",
    "contentScore": 3,
    "crawlEase": 4,
    "priorityScore": 64,
    "priorityNote": "八叉书库备用镜像，不弹人机验证、能读正文；内容与主站重叠",
    "priorityUpdatedAt": "2026-12-19T20:30:00.000Z",
    "priority": 17,
    "role": "library"
  },
  {
    "id": "09965e13",
    "name": "Anna's Archive",
    "url": "https://annas-archive.li/",
    "type": "电子书聚合/网盘",
    "note": "定位：海外电子书聚合搜索（TXT/EPUB/PDF），非专门成人站。\n藏书：总量极大；中文成人小说极少，需精确检索。\n反爬：中——域名常换、有限速与验证。\n收费：搜索免费，部分下载限速或需付费加速。",
    "tags": [
      "电子书",
      "EPUB",
      "TXT",
      "md5核对",
      "镜像站",
      "有限速"
    ],
    "addedAt": "2026-12-17T15:58:04.276Z",
    "contentScore": 3,
    "crawlEase": 3,
    "priorityScore": 63,
    "priorityNote": "电子书聚合，精确找 TXT/EPUB 有用于；中文成人少、有限速和域名轮换",
    "priorityUpdatedAt": "2026-12-19T20:30:00.000Z",
    "priority": 18,
    "role": "library"
  },
  {
    "id": "boudoir",
    "name": "刘备书局（boudoir.press）",
    "url": "https://boudoir.press/",
    "type": "聚合 / 在线阅读",
    "note": "定位：在线聚合阅读站，成人/都市/玄幻/古风分类齐全。\n藏书：中高——整本可读，多为聚合稿、版本可能不同。\n反爬：中——免登录可读，可能有防盗链与限流。\n收费：免费。",
    "tags": [
      "聚合",
      "在线阅读",
      "整理版"
    ],
    "addedAt": "2026-12-17T15:00:00.000Z",
    "contentScore": 3,
    "crawlEase": 3,
    "priorityScore": 63,
    "priorityNote": "聚合在线阅读、分类全；版本可能与本架不同，引用前对末章",
    "priorityUpdatedAt": "2026-12-19T20:30:00.000Z",
    "priority": 19,
    "role": "library"
  },
  {
    "id": "southplus",
    "name": "南+ South Plus（south-plus.net）",
    "url": "https://www.south-plus.net/",
    "type": "论坛 / ACG与同人资源",
    "tags": [
      "论坛",
      "ACG",
      "同人",
      "轻小说",
      "资源"
    ],
    "note": "定位：大型 ACG 同人论坛，含轻小说与同人成人资源。\n藏书：中等——同人与汉化资源多、更新勤。\n反爬：中——繁体编码；部分版块/附件需登录。\n收费：免费（部分需注册/积分）。",
    "contentScore": 3,
    "crawlEase": 3,
    "priorityNote": "同人/轻小说资源多、更新勤；部分附件要登录，非纯小说站",
    "priorityScore": 63,
    "priorityUpdatedAt": "2026-12-19T20:30:00.000Z",
    "addedAt": "2026-12-19T20:30:00.000Z",
    "priority": 20,
    "role": "hybrid"
  },
  {
    "id": "8xsk",
    "name": "八叉书库",
    "url": "https://8xsk.com/",
    "type": "转载",
    "note": "定位：免费在线小说站，转载与改写稿为主，偏二次元/成人向。\n藏书：中等——宣称量大，改写稿多、完整长篇较少。\n反爬：中偏强——正文靠脚本加载，有人机验证。\n收费：免费。",
    "tags": [
      "转载",
      "改写",
      "多镜像",
      "接口签名",
      "可做校对底本"
    ],
    "addedAt": "2026-12-17T15:00:00.000Z",
    "contentScore": 3,
    "crawlEase": 2,
    "priorityScore": 62,
    "priorityNote": "八叉书库主站，书多但脚本加载 + 人机验证；改写稿多",
    "priorityUpdatedAt": "2026-12-19T20:30:00.000Z",
    "priority": 21,
    "role": "library"
  },
  {
    "id": "zhihu",
    "name": "知乎（zhihu.com）",
    "url": "https://www.zhihu.com/",
    "type": "问答社区 / 书评与书单",
    "tags": [
      "问答",
      "书评",
      "书单",
      "推荐",
      "讨论"
    ],
    "note": "定位：问答与专栏社区，书评、书单、求推荐类问题多。\n藏书：不是藏书站；高赞回答常能定位好作品，但信息分散、成人向话题受限。\n反爬：中偏强——未登录常被登录墙/验证码拦，内容需展开。\n收费：免费（部分专栏/盐选内容要会员）。",
    "contentScore": 3,
    "crawlEase": 2,
    "priorityNote": "高赞书单/书评有参考价值；信息分散、登录墙，成人向讨论少",
    "priorityScore": 62,
    "priorityUpdatedAt": "2026-12-19T20:40:00.000Z",
    "addedAt": "2026-12-19T20:40:00.000Z",
    "priority": 22,
    "role": "discussion"
  },
  {
    "id": "tieba",
    "name": "百度贴吧（tieba.baidu.com）",
    "url": "https://tieba.baidu.com/",
    "type": "论坛 / 小说吧与推书吧",
    "tags": [
      "论坛",
      "书吧",
      "推书",
      "讨论",
      "排雷"
    ],
    "note": "定位：百度贴吧，各小说吧/推书吧/作者吧里有读者讨论、书单与排雷。\n藏书：不是藏书站；吧内讨论质量参差，精品帖与吧精华更值钱。\n反爬：强——从服务器机房 IP 访问被 403，需要浏览器/登录态与验证。\n收费：免费。",
    "contentScore": 3,
    "crawlEase": 1,
    "priorityNote": "小说吧讨论多、能淘到口碑；反爬强（机房 IP 被 403），需浏览器人工",
    "priorityScore": 61,
    "priorityUpdatedAt": "2026-12-19T20:40:00.000Z",
    "addedAt": "2026-12-19T20:40:00.000Z",
    "priority": 23,
    "role": "discussion"
  },
  {
    "id": "b13b339c",
    "name": "Disp BBS（bake板）",
    "url": "https://disp.cc/b/bake",
    "type": "论坛/资源帖",
    "note": "定位：台湾 Disp BBS 文件分享板，小说 TXT 只是其中一类。\n藏书：少而零散——无目录，靠搜帖碰运气。\n反爬：弱——老式论坛，部分附件需展开或登录。\n收费：免费。",
    "tags": [
      "论坛",
      "TXT下载",
      "台湾站点",
      "文件分享",
      "弱反爬"
    ],
    "addedAt": "2026-12-17T15:58:04.277Z",
    "contentScore": 2,
    "crawlEase": 4,
    "priorityScore": 44,
    "priorityNote": "Disp BBS 文件分享板，找冷门 TXT 碰运气；轻论坛好抓",
    "priorityUpdatedAt": "2026-12-19T20:30:00.000Z",
    "priority": 24,
    "role": "library"
  },
  {
    "id": "2b0cc4eb",
    "name": "水平面漫画（spm.tv 小说区）",
    "url": "https://www.spm.tv/novels/1453",
    "type": "综合站 / 小说区",
    "note": "定位：漫画站的小说频道，条目少，偏 ACG/成人向同人或轻小说。\n藏书：少——仅零星条目，完整度未核实。\n反爬：强——JS 渲染，普通抓取只拿到空壳。\n收费：免费。",
    "tags": [
      "小说区",
      "JS渲染",
      "纹面",
      "未实测"
    ],
    "addedAt": "2026-12-17T17:46:45.375Z",
    "contentScore": 2,
    "crawlEase": 1,
    "priorityScore": 41,
    "priorityNote": "水平面漫画小说区，仅个别条目且 JS 渲染，抓正文难",
    "priorityUpdatedAt": "2026-12-19T20:30:00.000Z",
    "priority": 25,
    "role": "library"
  },
  {
    "id": "d1d954d5",
    "name": "读书网 dusuzw",
    "url": "https://dusuzw.cc/",
    "type": "转载 / 在线阅读",
    "note": "定位：老式免费在线阅读站，偏成人/都市言情长篇。\n藏书：曾有整本，现已疑似失效或下架。\n反爬：已失效——首页与作品集 404。\n收费：免费（当前不可用）。",
    "tags": [
      "失效",
      "纹面",
      "漂泊旅人",
      "作品集"
    ],
    "addedAt": "2026-12-17T17:46:45.376Z",
    "contentScore": 2,
    "crawlEase": 0,
    "priorityScore": 40,
    "priorityNote": "读书网 dusuzw：首页/作品集 404，疑似失效，先别用",
    "priorityUpdatedAt": "2026-12-19T20:30:00.000Z",
    "priority": 26,
    "role": "library"
  },
  {
    "id": "bz111",
    "name": "123小说网（bz111 系）",
    "url": "https://www.bz9999999999.com/",
    "type": "转载 / 旧文",
    "note": "定位：域名轮换的旧文转载站，成人向内容一般。\n藏书：旧文多但残缺多，成人向少、常只有前几章。\n反爬：强——Cloudflare 严、域名常换、正文缺字。\n收费：免费。",
    "tags": [
      "转载",
      "旧文",
      "需验证",
      "缺字",
      "Cloudflare"
    ],
    "addedAt": "2026-12-17T15:00:00.000Z",
    "contentScore": 1,
    "crawlEase": 1,
    "priorityScore": 21,
    "priorityNote": "旧文残缺多、Cloudflare 严、正文缺字，性价比最低",
    "priorityUpdatedAt": "2026-12-19T20:30:00.000Z",
    "priority": 27,
    "role": "library"
  }
];

function ensureFile(): void {
  try {
    if (!existsSync(SITES_FILE)) {
      writeJsonAtomic(SITES_FILE, SEED, true);
    }
  } catch {
    /* ignore: read-only fs, fall back to seed */
  }
}

export function loadSites(): Site[] {
  ensureFile();
  try {
    const data = JSON.parse(readFileSync(SITES_FILE, "utf8")) as Site[];
    if (Array.isArray(data)) return data;
  } catch {
    /* ignore */
  }
  return SEED;
}

function saveSites(sites: Site[]): void {
  try {
    writeJsonAtomic(SITES_FILE, sites, true);
  } catch {
    /* ignore write failure */
  }
}

function cleanTags(input: unknown): string[] {
  if (Array.isArray(input)) return input.map((s) => String(s).trim()).filter(Boolean).slice(0, 8);
  if (typeof input === "string")
    return input
      .split(/[,，\s]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 8);
  return [];
}

function normalizeUrl(u: string): string {
  const t = u.trim();
  if (!t) return t;
  let candidate: string;
  if (/^https?:\/\//i.test(t)) candidate = t;
  // 其它协议（javascript: / data: / file: 等）一律拒绝，只接受 http(s)
  else if (t.startsWith("//") || /^[a-z][a-z0-9+.-]*:/i.test(t)) return "";
  else candidate = `https://${t}`;
  if (/\s/.test(candidate)) return "";
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    if (!parsed.hostname) return "";
  } catch {
    return "";
  }
  return candidate;
}

/** 按优先级排序：priority 小的在前，未评估的排最后 */
export function sortSitesByPriority<T extends Site>(sites: T[]): T[] {
  return [...sites].sort((a, b) => {
    const pa = typeof a.priority === "number" ? a.priority : 1e9;
    const pb = typeof b.priority === "number" ? b.priority : 1e9;
    if (pa !== pb) return pa - pb;
    return (b.priorityScore || 0) - (a.priorityScore || 0);
  });
}

/** 按 priorityScore 重排所有书源的 priority（1 最高）；内容质量优先、可抓性次之 */
export function rerankSites(sites: Site[]): Site[] {
  const scored = sites.filter((s) => typeof s.priorityScore === "number" && Number.isFinite(s.priorityScore));
  const sorted = [...scored].sort((a, b) => (b.priorityScore || 0) - (a.priorityScore || 0) || (b.crawlEase || 0) - (a.crawlEase || 0) || String(a.name).localeCompare(String(b.name)));
  sorted.forEach((s, i) => { s.priority = i + 1; });
  for (const s of sites) if (!scored.includes(s)) delete s.priority;
  return sites;
}

/** 评估一个书源：内容质量 contentScore(1–5) 权重 20，可抓性 crawlEase(0–5) 权重 1 → priorityScore，自动重排全部 priority */
export function rateSite(key: string, input: { contentScore: number; crawlEase: number; priorityNote?: string }): Site | null {
  const sites = loadSites();
  const k = String(key || "").trim();
  const site = sites.find((s) => s.id === k || s.name === k || s.url === k || s.url === normalizeUrl(k));
  if (!site) return null;
  const content = Number(input.contentScore), ease = Number(input.crawlEase);
  if (!Number.isFinite(content) || content < 1 || content > 5) throw new Error("contentScore 需在 1–5 之间");
  if (!Number.isFinite(ease) || ease < 0 || ease > 5) throw new Error("crawlEase 需在 0–5 之间（0=失效）");
  site.contentScore = Math.round(content * 10) / 10;
  site.crawlEase = Math.round(ease * 10) / 10;
  site.priorityScore = site.contentScore * 20 + site.crawlEase;
  if (input.priorityNote !== undefined) site.priorityNote = String(input.priorityNote).slice(0, 120);
  site.priorityUpdatedAt = new Date().toISOString();
  rerankSites(sites);
  const ordered = sortSitesByPriority(sites);
  saveSites(ordered);
  return site;
}

export function addSite(input: { name?: string; url: string; type?: string; note?: string; tags?: unknown; contentScore?: number; crawlEase?: number; priorityNote?: string }): Site {
  const sites = loadSites();
  const url = normalizeUrl(String(input.url || ""));
  if (!url) throw new Error("网址需要以 http:// 或 https:// 开头");
  const existing = sites.find((s) => s.url === url);
  if (existing) {
    if (input.name) existing.name = String(input.name).trim().slice(0, 60) || existing.name;
    if (input.note !== undefined) existing.note = String(input.note).slice(0, 600);
    if (input.type) existing.type = String(input.type).slice(0, 40);
    if (input.tags) existing.tags = cleanTags(input.tags);
    saveSites(sites);
    return existing;
  }
  let host = url;
  try {
    host = new URL(url).hostname.replace(/^www\./, "");
  } catch {
    /* keep url */
  }
  const site: Site = {
    id: randomBytes(4).toString("hex"),
    name: String(input.name || host).trim().slice(0, 60) || host,
    url,
    type: String(input.type || "").trim().slice(0, 40),
    note: String(input.note || "").trim().slice(0, 600),
    tags: cleanTags(input.tags),
    addedAt: new Date().toISOString(),
  };
  if (typeof input.contentScore === "number" && typeof input.crawlEase === "number" && input.contentScore >= 1 && input.contentScore <= 5 && input.crawlEase >= 0 && input.crawlEase <= 5) {
    site.contentScore = input.contentScore; site.crawlEase = input.crawlEase;
    site.priorityScore = input.contentScore * 20 + input.crawlEase;
    if (input.priorityNote) site.priorityNote = String(input.priorityNote).slice(0, 120);
    site.priorityUpdatedAt = new Date().toISOString();
  }
  sites.unshift(site);
  rerankSites(sites);
  saveSites(sortSitesByPriority(sites));
  return site;
}

export function removeSite(id: string): boolean {
  const sites = loadSites();
  const next = sites.filter((s) => s.id !== id);
  if (next.length === sites.length) return false;
  saveSites(next);
  return true;
}

export function searchSites(query?: string, role?: string): Site[] {
  const sites = loadSites();
  const q = (query || "").trim().toLowerCase();
  const r = (role || "").trim().toLowerCase();
  let base = sortSitesByPriority(sites);
  if (r && r !== "all") base = base.filter((s) => String(s.role || "library").toLowerCase() === r);
  if (!q) return base;
  const terms = q.split(/\s+/).filter(Boolean);
  return base.filter((s) => {
    const hay = `${s.name} ${s.url} ${s.type || ""} ${s.note || ""} ${s.priorityNote || ""} ${(s.tags || []).join(" ")}`.toLowerCase();
    return terms.every((t) => hay.includes(t));
  });
}


/** 按 id 或 url 查找并更新书源；找不到返回 null */
export function updateSite(key: string, patch: { name?: string; url?: string; type?: string; note?: string; tags?: unknown }): Site | null {
  const sites = loadSites();
  const k = (key || "").trim();
  const site = sites.find((s) => s.id === k || s.url === k || s.url === normalizeUrl(k));
  if (!site) return null;
  let nextUrl: string | undefined;
  if (patch.url !== undefined && String(patch.url).trim()) {
    nextUrl = normalizeUrl(String(patch.url));
    if (!nextUrl) throw new Error("网址需要以 http:// 或 https:// 开头");
    if (sites.some((s) => s.id !== site.id && (s.url === nextUrl || normalizeUrl(s.url) === nextUrl))) {
      throw new Error(`该网址已存在：${nextUrl}`);
    }
  }
  if (patch.name !== undefined) site.name = String(patch.name).trim().slice(0, 60) || site.name;
  if (nextUrl !== undefined) site.url = nextUrl;
  if (patch.type !== undefined) site.type = String(patch.type).trim().slice(0, 40);
  if (patch.note !== undefined) site.note = String(patch.note).trim().slice(0, 600);
  if (patch.tags !== undefined) site.tags = cleanTags(patch.tags);
  saveSites(sites);
  return site;
}

/** 按 id 或 url 删除书源 */
export function removeSiteByKey(key: string): boolean {
  const sites = loadSites();
  const k = (key || "").trim();
  const next = sites.filter((s) => s.id !== k && s.url !== k && s.url !== normalizeUrl(k));
  if (next.length === sites.length) return false;
  saveSites(next);
  return true;
}
