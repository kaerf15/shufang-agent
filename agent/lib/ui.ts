// 书房 App 前端资源（iOS 风格单页：书架 / 书源 / 助手）—— 由 scripts/build-ui.mjs 从 ui/ 生成，请勿手改本文件
export const APP_HTML = String.raw`<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#f2f2f7" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#000000" media="(prefers-color-scheme: dark)">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<title>书房</title>
<link rel="stylesheet" href="eve/v1/web/app.css">
</head>
<body>
<div id="app">
  <header class="nav">
    <div class="nav-side left"></div>
    <div class="nav-title" id="navTitle">书架</div>
    <div class="nav-side right">
      <button class="nav-btn" id="btnAdd" hidden aria-label="添加书源"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></button>
      <button class="nav-btn" id="btnEdit" hidden>编辑</button>
      <button class="nav-btn" id="btnNewChat" hidden>新对话</button>
    </div>
  </header>

  <main id="main">
    <!-- 书架 -->
    <section class="tab" id="tab-shelf">
      <div class="searchbar">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.6-3.6"/></svg>
        <input id="bookSearch" type="search" placeholder="搜索书架" autocomplete="off">
      </div>
      <div class="section-head"><span id="bookCount">书架</span></div>
      <div class="book-grid" id="bookGrid"></div>
      <div class="empty" id="bookEmpty" hidden>没有找到书</div>
    </section>

    <!-- 书源 -->
    <section class="tab" id="tab-sources">
      <div class="searchbar">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.6-3.6"/></svg>
        <input id="siteSearch" type="search" placeholder="搜索书源" autocomplete="off">
      </div>
      <div class="section-head"><span id="siteCount">书源</span><span class="hint">记下有书的网站，随时翻，助手也查得到</span></div>
      <div id="siteList"></div>
      <div class="empty" id="siteEmpty" hidden>还没有记录网站<br><button class="linkbtn" id="emptyAdd">＋ 记一个网站</button></div>
    </section>

    <!-- 助手 -->
    <section class="tab" id="tab-assistant">
      <div id="chatScroll">
        <div id="chatEmpty">
          <div class="hero">
            <div class="hero-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15.5H6.5A2.5 2.5 0 0 0 4 21V5.5z"/><path d="M4 21a2.5 2.5 0 0 1 2.5-2.5H20"/><path d="M9 8h7M9 11.5h4"/></svg></div>
            <h2>书房助手</h2>
            <p>DeepSeek Flash · 问剧情、查原文、找书、记书源</p>
          </div>
          <div class="suggest" id="suggest"></div>
        </div>
        <div id="msgs"></div>
      </div>
      <div class="composer">
        <div class="compose-row">
          <div class="compose-field"><textarea id="ta" rows="1" placeholder="问点什么…" enterkeyhint="enter"></textarea></div>
          <button class="round-btn mic" id="mic" aria-label="语音输入"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0"/><path d="M12 17.5V21"/></svg></button>
          <button class="round-btn send" id="send" aria-label="发送"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="M5.5 11.5L12 5l6.5 6.5"/></svg></button>
        </div>
      </div>
    </section>
  </main>

  <!-- 标签栏 -->
  <nav class="tabbar" id="tabbar">
    <button data-tab="shelf">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15.5H6.5A2.5 2.5 0 0 0 4 21V5.5z"/><path d="M4 21a2.5 2.5 0 0 1 2.5-2.5H20"/></svg>
      <span>书架</span>
    </button>
    <button data-tab="sources">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 3.9 5.6 3.9 9s-1.3 6.4-3.9 9c-2.6-2.6-3.9-5.6-3.9-9S9.4 5.6 12 3z"/></svg>
      <span>书源</span>
    </button>
    <button data-tab="assistant">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a7.5 7.5 0 0 1-10.8 6.7L5 20l1.4-4.2A7.5 7.5 0 1 1 21 11.5z"/></svg>
      <span>助手</span>
    </button>
  </nav>
</div>

<!-- 添加书源 Sheet -->
<div class="backdrop" id="backdrop"></div>
<div class="sheet" id="sheet" role="dialog" aria-label="添加书源">
  <div class="grabber"></div>
  <div class="sheet-head">
    <button class="nav-btn" id="sheetCancel">取消</button>
    <strong>添加书源</strong>
    <button class="nav-btn bold" id="sheetSave">保存</button>
  </div>
  <div class="sheet-body">
    <div class="group">
      <label class="field"><span>名称</span><input id="fName" placeholder="站点名称" autocomplete="off"></label>
      <label class="field"><span>网址</span><input id="fUrl" type="url" placeholder="https://…" autocapitalize="off" autocorrect="off" autocomplete="off"></label>
      <label class="field"><span>类型</span><input id="fType" placeholder="原创 / 转载 / 聚合 / 付费"></label>
      <label class="field"><span>标签</span><input id="fTags" placeholder="用逗号分隔，如 全本, 手机友好"></label>
    </div>
    <div class="group">
      <label class="field col"><span>备注</span><textarea id="fNote" rows="3" placeholder="里面有什么书、质量如何、有没有坑"></textarea></label>
    </div>
  </div>
</div>
<div class="toast" id="toast"></div>
<script src="eve/v1/web/app.js"></script>
</body>
</html>
`;

export const APP_CSS = String.raw`/* 书房 App · iOS 风格 */
:root{
  color-scheme: light dark;
  --bg:#f2f2f7; --card:#ffffff; --label:#1c1c1e; --label2:rgba(60,60,67,.6); --label3:rgba(60,60,67,.3);
  --sep:rgba(60,60,67,.18); --blue:#007aff; --red:#ff3b30; --green:#34c759;
  --fill:rgba(118,118,128,.12); --fill2:rgba(118,118,128,.2);
  --bubble:#e9e9eb; --nav:rgba(249,249,249,.84); --bar:rgba(249,249,249,.84);
  --sheet:rgba(0,0,0,.36); --shadow:0 1px 2px rgba(0,0,0,.05), 0 8px 24px rgba(0,0,0,.06);
}
@media (prefers-color-scheme:dark){
  :root{
    --bg:#000000; --card:#1c1c1e; --label:#ffffff; --label2:rgba(235,235,245,.6); --label3:rgba(235,235,245,.3);
    --sep:rgba(84,84,88,.65); --blue:#0a84ff; --red:#ff453a; --green:#30d158;
    --fill:rgba(118,118,128,.24); --fill2:rgba(118,118,128,.32);
    --bubble:#26262a; --nav:rgba(22,22,24,.82); --bar:rgba(18,18,20,.84);
    --sheet:rgba(0,0,0,.55); --shadow:none;
  }
}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html{-webkit-text-size-adjust:100%;text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--label);
  font:16px/1.45 -apple-system,BlinkMacSystemFont,"SF Pro Text","SF Pro Display","PingFang SC","Helvetica Neue",Arial,sans-serif;
  -webkit-font-smoothing:antialiased;overflow-x:hidden}
button,input,textarea{font:inherit;color:inherit}
button{cursor:pointer}
a{color:inherit;text-decoration:none}
svg{display:block}

/* 导航栏 */
.nav{position:fixed;top:0;left:0;right:0;z-index:30;display:flex;align-items:flex-end;
  height:calc(44px + env(safe-area-inset-top));padding:env(safe-area-inset-top) 8px 0;
  background:var(--nav);-webkit-backdrop-filter:saturate(180%) blur(20px);backdrop-filter:saturate(180%) blur(20px);
  border-bottom:.5px solid var(--sep)}
.nav-side{flex:1;display:flex;align-items:center;gap:2px;height:44px}
.nav-side.right{justify-content:flex-end}
.nav-title{position:absolute;left:0;right:0;bottom:0;height:44px;line-height:44px;text-align:center;
  font-size:17px;font-weight:600;pointer-events:none;letter-spacing:.01em}
.nav-btn{border:none;background:transparent;color:var(--blue);font-size:16px;padding:6px 8px;border-radius:8px;
  display:flex;align-items:center;justify-content:center;min-width:32px;height:36px}
.nav-btn:active{background:var(--fill)}
.nav-btn.bold{font-weight:600}
.nav-btn[hidden]{display:none}

/* 主区域 */
#main{padding-top:calc(44px + env(safe-area-inset-top));min-height:100dvh}
.tab{display:none}
.tab.active{display:block}

/* 搜索框 */
.searchbar{display:flex;align-items:center;gap:6px;margin:12px 16px 4px;padding:7px 10px;border-radius:10px;
  background:var(--fill);color:var(--label2)}
.searchbar svg{width:17px;height:17px;flex:none;opacity:.7}
.searchbar input{flex:1;border:none;outline:none;background:transparent;font-size:16px;color:var(--label);min-width:0;-webkit-appearance:none}
.searchbar input::placeholder{color:var(--label2)}

.section-head{padding:12px 20px 6px;font-size:13px;color:var(--label2);display:flex;justify-content:space-between;align-items:baseline;gap:10px}
.section-head .hint{font-size:11.5px;text-align:right;opacity:.85}
.empty{text-align:center;color:var(--label2);padding:44px 20px;font-size:15px;line-height:1.7}
.linkbtn{border:none;background:transparent;color:var(--blue);font-size:15px;padding:4px 6px}

/* 书架（Apple Books 书库网格） */
.book-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px 20px;padding:6px 16px 28px}
.book{display:flex;flex-direction:column;min-width:0}
.cover-wrap{position:relative;display:block}
.cover{display:flex;align-items:center;justify-content:center;aspect-ratio:3/4.15;border-radius:8px;padding:16px 12px;
  background:linear-gradient(160deg,var(--g1,#8e8e93),var(--g2,#3a3a3c));box-shadow:0 1px 2px rgba(0,0,0,.14),0 8px 18px rgba(0,0,0,.16);
  overflow:hidden;position:relative}
.cover::before{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(255,255,255,.22) 0,rgba(255,255,255,0) 7%,rgba(0,0,0,.10) 100%)}
.cover span{position:relative;font-family:"Songti SC","STSong","Noto Serif SC",serif;font-weight:700;color:#fff;
  font-size:17px;line-height:1.4;text-align:center;letter-spacing:.04em;text-shadow:0 1px 2px rgba(0,0,0,.25);
  display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}
.cover:active{transform:scale(.97);transition:transform .15s}
.askbtn{position:absolute;right:7px;bottom:7px;width:30px;height:30px;border-radius:50%;border:none;
  background:rgba(28,28,30,.5);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);color:#fff;
  display:flex;align-items:center;justify-content:center;padding:0}
.askbtn svg{width:15px;height:15px}
.askbtn:active{transform:scale(.9)}
.book h3{margin:8px 2px 0;font-size:14.5px;font-weight:600;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.book .meta{margin:2px 2px 0;font-size:12px;color:var(--label2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.book .status{margin:1px 2px 0;font-size:11.5px;color:var(--label3)}

/* 书源（设置风格分组列表） */
.group{margin:8px 16px;background:var(--card);border-radius:12px;overflow:hidden;box-shadow:var(--shadow)}
.site-row{display:flex;align-items:center;gap:12px;padding:11px 14px;position:relative;border-bottom:.5px solid var(--sep);cursor:pointer}
.site-row:last-child{border-bottom:none}
.site-row:active{background:var(--fill)}
.site-icon{flex:none;width:38px;height:38px;border-radius:9px;display:flex;align-items:center;justify-content:center;
  background:linear-gradient(180deg,var(--fill),var(--fill2));font-weight:700;font-size:17px;color:var(--blue)}
.site-main{flex:1;min-width:0}
.site-name{display:flex;align-items:center;gap:4px;font-size:16px;font-weight:600}
.site-name svg{width:12px;height:12px;color:var(--label3);flex:none}
.site-sub{font-size:12.5px;color:var(--label2);margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.site-note{font-size:13px;color:var(--label2);margin-top:4px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.site-tags{display:flex;flex-wrap:wrap;gap:4px;margin-top:5px}
.site-tags span{font-size:11px;color:var(--label2);background:var(--fill);border-radius:5px;padding:1px 6px}
.site-row .chev{flex:none;width:14px;height:14px;color:var(--label3)}
.del-badge{display:none;flex:none;width:24px;height:24px;border-radius:50%;border:none;background:var(--red);color:#fff;
  align-items:center;justify-content:center;font-size:18px;line-height:1;padding:0 0 2px;margin-right:-2px}
.editing .del-badge{display:flex}
.editing .site-row .chev{display:none}

/* 助手（聊天） */
#tab-assistant.active{display:flex;flex-direction:column;position:fixed;left:0;right:0;
  top:calc(44px + env(safe-area-inset-top));bottom:calc(49px + env(safe-area-inset-bottom))}
#chatScroll{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:14px 14px 10px}
.hero{text-align:center;padding:28px 20px 18px}
.hero-icon{width:64px;height:64px;border-radius:16px;margin:0 auto 14px;background:linear-gradient(145deg,#007aff,#5856d6);
  display:flex;align-items:center;justify-content:center;color:#fff;box-shadow:0 8px 22px rgba(0,90,255,.28)}
.hero-icon svg{width:34px;height:34px}
.hero h2{margin:0 0 5px;font-size:24px;font-weight:700;letter-spacing:.01em}
.hero p{margin:0;color:var(--label2);font-size:13.5px}
.suggest{display:flex;flex-direction:column;gap:10px;padding:4px 2px 10px}
.sugg{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;padding:13px 15px;border-radius:14px;
  background:var(--card);border:none;text-align:left;box-shadow:var(--shadow)}
.sugg:active{background:var(--fill)}
.sugg b{display:block;font-size:15px;font-weight:600;color:var(--label)}
.sugg small{display:block;color:var(--label2);font-size:12.5px;margin-top:2px}
.sugg svg{flex:none;width:14px;height:14px;color:var(--label3)}
#msgs{padding-bottom:4px}
.msg{display:flex;margin:3px 0}
.msg.out{justify-content:flex-end}
.bubble{max-width:82%;padding:9px 14px;font-size:16.5px;line-height:1.5;border-radius:19px;word-break:break-word;overflow-wrap:anywhere}
.msg.out .bubble{background:var(--blue);color:#fff;border-bottom-right-radius:6px}
.msg.in .bubble{background:var(--bubble);color:var(--label);border-bottom-left-radius:6px}
.bubble p{margin:0 0 7px}.bubble p:last-child{margin-bottom:0}
.bubble h1,.bubble h2,.bubble h3,.bubble h4{font-size:1.02em;margin:9px 0 4px;font-weight:700}
.bubble h3:first-child{margin-top:0}
.bubble ul,.bubble ol{margin:3px 0 7px;padding-left:22px}
.bubble li{margin:1px 0}
.bubble a{color:#0051c3;text-decoration:underline}
.msg.out .bubble a{color:#fff}
.bubble code{background:var(--fill);border-radius:5px;padding:1px 5px;font-size:.88em;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
.bubble blockquote{margin:6px 0;padding:4px 10px;border-left:3px solid var(--blue);background:var(--fill);border-radius:4px;color:var(--label2)}
.bubble hr{border:none;border-top:.5px solid var(--sep);margin:10px 0}
.bubble table{border-collapse:collapse;width:100%;margin:6px 0 8px;font-size:13.5px;display:block;overflow-x:auto}
.bubble th,.bubble td{border:.5px solid var(--sep);padding:4px 7px;text-align:left;vertical-align:top}
.bubble th{font-weight:600;background:var(--fill)}
.typing{display:inline-flex;align-items:center;gap:5px;color:var(--label2);font-size:14px}
.typing .dots{display:inline-flex;gap:3px}
.typing i{width:6px;height:6px;border-radius:50%;background:var(--label2);animation:tb 1.1s infinite ease-in-out}
.typing i:nth-child(2){animation-delay:.18s}.typing i:nth-child(3){animation-delay:.36s}
@keyframes tb{0%,70%,100%{opacity:.3;transform:translateY(0)}35%{opacity:1;transform:translateY(-3px)}}

/* 输入栏 */
.composer{flex:none;padding:8px 12px;background:var(--bar);-webkit-backdrop-filter:saturate(180%) blur(20px);backdrop-filter:saturate(180%) blur(20px);border-top:.5px solid var(--sep)}
.compose-row{display:flex;align-items:flex-end;gap:8px}
.compose-field{flex:1;min-width:0;background:var(--card);border:.5px solid var(--sep);border-radius:19px;padding:5px 12px;display:flex}
.compose-field textarea{flex:1;border:none;outline:none;resize:none;background:transparent;font-size:16px;line-height:1.4;
  padding:5px 0;max-height:110px;min-height:24px;-webkit-appearance:none}
.compose-field textarea::placeholder{color:var(--label2)}
.round-btn{flex:none;width:38px;height:38px;border-radius:50%;border:none;display:flex;align-items:center;justify-content:center;padding:0}
.round-btn svg{width:19px;height:19px}
.round-btn.mic{background:var(--fill);color:var(--label)}
.round-btn.mic.rec{background:var(--red);color:#fff;animation:pulse 1.1s infinite}
.round-btn.send{background:var(--blue);color:#fff}
.round-btn.send:disabled{opacity:.35}
@keyframes pulse{50%{box-shadow:0 0 0 6px rgba(255,59,48,.2)}}

/* 标签栏 */
.tabbar{position:fixed;left:0;right:0;bottom:0;z-index:30;display:flex;height:calc(49px + env(safe-area-inset-bottom));
  padding-bottom:env(safe-area-inset-bottom);background:var(--nav);-webkit-backdrop-filter:saturate(180%) blur(20px);backdrop-filter:saturate(180%) blur(20px);
  border-top:.5px solid var(--sep)}
.tabbar button{flex:1;border:none;background:transparent;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;
  color:var(--label2);font-size:10px;padding:0;letter-spacing:.02em}
.tabbar button svg{width:25px;height:25px}
.tabbar button.on{color:var(--blue)}

/* 底部弹出 Sheet（添加书源） */
.backdrop{position:fixed;inset:0;z-index:50;background:var(--sheet);opacity:0;pointer-events:none;transition:opacity .28s}
.backdrop.on{opacity:1;pointer-events:auto}
.sheet{position:fixed;left:0;right:0;bottom:0;z-index:51;background:var(--bg);border-radius:14px 14px 0 0;
  transform:translateY(105%);transition:transform .34s cubic-bezier(.32,.72,0,1);padding-bottom:env(safe-area-inset-bottom);max-height:88dvh;display:flex;flex-direction:column}
.sheet.on{transform:none}
.grabber{width:36px;height:5px;border-radius:3px;background:var(--label3);margin:6px auto 2px;flex:none}
.sheet-head{display:flex;align-items:center;justify-content:space-between;padding:4px 8px 8px;flex:none}
.sheet-head strong{font-size:17px}
.sheet-body{overflow-y:auto;padding-bottom:18px}
.sheet .group{margin:8px 16px;box-shadow:none}
.field{display:flex;align-items:center;gap:10px;padding:11px 14px;border-bottom:.5px solid var(--sep)}
.field:last-child{border-bottom:none}
.field>span{width:52px;flex:none;font-size:16px;color:var(--label)}
.field input{flex:1;min-width:0;border:none;outline:none;background:transparent;font-size:16px;text-align:right;-webkit-appearance:none}
.field input::placeholder{color:var(--label3)}
.field.col{flex-direction:column;align-items:stretch;gap:6px}
.field textarea{width:100%;border:none;outline:none;background:transparent;resize:none;font-size:16px;line-height:1.5;min-height:66px}

/* 轻提示 */
.toast{position:fixed;left:50%;bottom:calc(108px + env(safe-area-inset-bottom));transform:translate(-50%,10px);z-index:70;
  background:rgba(28,28,30,.92);color:#fff;font-size:14px;padding:9px 16px;border-radius:999px;opacity:0;pointer-events:none;transition:all .22s;max-width:84%;text-align:center}
.toast.on{opacity:1;transform:translate(-50%,0)}
@media(prefers-color-scheme:dark){.toast{background:rgba(240,240,245,.94);color:#1c1c1e}}
.round-btn.stop{background:var(--label);color:var(--bg)}
.round-btn.stop:active{transform:scale(.94)}

.cover img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
`;

export const APP_JS = String.raw`/* 书房 App · 单页前端（书架 / 书源 / 助手） */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  var toastEl = $('#toast'), toastTimer = null;
  function toast(t) {
    toastEl.textContent = t; toastEl.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { toastEl.classList.remove('on'); }, 2200);
  }

  /* ================= 导航 / 标签 ================= */
  var TABS = ['shelf', 'sources', 'assistant'];
  var TITLES = { shelf: '书架', sources: '书源', assistant: '助手' };
  var state = { tab: 'shelf', editing: false };
  function tabFromHash() {
    var h = (location.hash || '').replace(/^#\/?/, '');
    return TABS.indexOf(h) >= 0 ? h : 'shelf';
  }
  function showTab(t, push) {
    if (TABS.indexOf(t) < 0) t = 'shelf';
    state.tab = t;
    $$('.tab').forEach(function (el) { el.classList.toggle('active', el.id === 'tab-' + t); });
    $$('#tabbar button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === t); });
    $('#navTitle').textContent = TITLES[t];
    $('#btnAdd').hidden = t !== 'sources';
    $('#btnEdit').hidden = t !== 'sources';
    $('#btnNewChat').hidden = t !== 'assistant';
    if (push) { try { history.replaceState(null, '', '#' + t); } catch (e) { } }
    if (t === 'assistant') { requestAnimationFrame(scrollChatBottom); } else { window.scrollTo(0, 0); }
    if (t === 'shelf' && !shelf.loaded) loadBooks();
    if (t === 'sources' && !sites.loaded) loadSites();
  }
  $('#tabbar').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-tab]'); if (!b) return;
    showTab(b.getAttribute('data-tab'), true);
  });
  window.addEventListener('hashchange', function () { showTab(tabFromHash(), false); });

  /* ================= 书架 ================= */
  var shelf = { books: [], loaded: false };
  function loadBooks() {
    fetch('eve/v1/web/books').then(function (r) { return r.json(); }).then(function (d) {
      shelf.books = d.books || []; shelf.loaded = true; renderBooks();
    }).catch(function (e) { $('#bookGrid').innerHTML = '<div class="empty">加载失败：' + esc(e.message) + '</div>'; });
  }
  function renderBooks() {
    var kw = ($('#bookSearch').value || '').trim().toLowerCase();
    var arr = shelf.books.filter(function (b) { return !kw || (b.title + ' ' + b.author).toLowerCase().indexOf(kw) >= 0; });
    $('#bookCount').textContent = (kw ? '找到 ' + arr.length + ' 本' : '共 ' + shelf.books.length + ' 本');
    $('#bookEmpty').hidden = arr.length > 0;
    var h = '';
    for (var i = 0; i < arr.length; i++) {
      var b = arr[i];
      var ask = '介绍一下《' + b.title + '》这本书的主要剧情、人物和看点，结局怎么样？';
      h += '<div class="book">' +
        '<div class="cover-wrap">' +
        '<a class="cover" style="--g1:' + esc(b.g1) + ';--g2:' + esc(b.g2) + '" href="../' + encodeURIComponent(b.slug) + '/index.html" aria-label="阅读' + esc(b.title) + '">' + (b.cover ? '<img src="' + esc(b.cover) + '" alt="" loading="lazy">' : '<span>' + esc(b.title) + '</span>') + '</a>' +
        '<button class="askbtn" data-ask="' + esc(ask) + '" aria-label="问AI"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5c.4 0 .8.3.9.8l1.5 4.7a1 1 0 0 0 .6.6l4.7 1.5a1 1 0 0 1 0 1.8l-4.7 1.5a1 1 0 0 0-.6.6l-1.5 4.7a1 1 0 0 1-1.8 0l-1.5-4.7a1 1 0 0 0-.6-.6l-4.7-1.5a1 1 0 0 1 0-1.8l4.7-1.5a1 1 0 0 0 .6-.6l1.5-4.7c.1-.5.5-.8.9-.8z"/></svg></button>' +
        '</div>' +
        '<h3>' + esc(b.title) + '</h3>' +
        '<p class="meta">' + esc(b.author) + ' · ' + b.chapters + ' 节 · ' + b.wan + ' 万字</p>' +
        '<p class="status">' + esc(b.status || '') + '</p>' +
        '</div>';
    }
    $('#bookGrid').innerHTML = h;
  }
  $('#bookSearch').addEventListener('input', renderBooks);
  $('#bookGrid').addEventListener('click', function (e) {
    var b = e.target.closest('.askbtn'); if (!b) return;
    e.preventDefault();
    askAssistant(b.getAttribute('data-ask'));
  });
  function askAssistant(q) {
    // 同页切换（不刷新），带上下文直接开问
    showTab('assistant', true);
    setTimeout(function () { sendMessage(q); }, 60);
  }

  /* ================= 书源 ================= */
  var sites = { list: [], loaded: false };
  function loadSites() {
    fetch('eve/v1/web/sites').then(function (r) { return r.json(); }).then(function (d) {
      sites.list = d.sites || []; sites.loaded = true; renderSites();
      if (!sites.list.length) { $('#siteEmpty').hidden = false; } else { $('#siteEmpty').hidden = true; }
    }).catch(function (e) { $('#siteList').innerHTML = '<div class="empty">加载失败：' + esc(e.message) + '</div>'; });
  }
  function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return u; } }
  function renderSites() {
    var kw = ($('#siteSearch').value || '').trim().toLowerCase();
    var arr = sites.list.filter(function (s) {
      return !kw || (s.name + ' ' + (s.type || '') + ' ' + (s.note || '') + ' ' + (s.tags || []).join(' ') + ' ' + s.url).toLowerCase().indexOf(kw) >= 0;
    });
    $('#siteCount').textContent = (kw ? '找到 ' + arr.length + ' 个' : '共 ' + sites.list.length + ' 个');
    $('#siteEmpty').hidden = arr.length > 0 || sites.list.length === 0;
    if (sites.list.length === 0) { $('#siteList').innerHTML = ''; return; }
    if (!arr.length) { $('#siteList').innerHTML = '<div class="empty">没有匹配的书源</div>'; return; }
    var h = '<div class="group">';
    for (var i = 0; i < arr.length; i++) {
      var s = arr[i];
      var tags = (s.tags || []).map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('');
      var sub = hostOf(s.url) + (s.type ? ' · ' + s.type : '');
      h += '<div class="site-row" data-url="' + esc(s.url) + '">' +
        '<button class="del-badge" data-id="' + esc(s.id) + '" data-name="' + esc(s.name) + '" aria-label="删除">−</button>' +
        '<div class="site-icon">' + esc((s.name || '?').trim().charAt(0)) + '</div>' +
        '<div class="site-main">' +
        '<div class="site-name">' + esc(s.name) + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17L17 7M9 7h8v8"/></svg></div>' +
        '<div class="site-sub">' + esc(sub) + '</div>' +
        (s.note ? '<div class="site-note">' + esc(s.note) + '</div>' : '') +
        (tags ? '<div class="site-tags">' + tags + '</div>' : '') +
        '</div>' +
        '<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>' +
        '</div>';
    }
    h += '</div>';
    $('#siteList').innerHTML = h;
  }
  $('#siteSearch').addEventListener('input', renderSites);
  $('#siteList').addEventListener('click', function (e) {
    var del = e.target.closest('.del-badge');
    if (del) {
      e.stopPropagation();
      var id = del.getAttribute('data-id'), name = del.getAttribute('data-name');
      if (!confirm('删除书源「' + name + '」？')) return;
      fetch('eve/v1/web/sites/' + encodeURIComponent(id), { method: 'DELETE' }).then(function () { loadSites(); toast('已删除'); });
      return;
    }
    if (state.editing) return;
    var row = e.target.closest('.site-row'); if (!row) return;
    var url = row.getAttribute('data-url'); if (url) window.open(url, '_blank', 'noopener');
  });
  $('#btnEdit').addEventListener('click', function () {
    state.editing = !state.editing;
    $('#siteList').classList.toggle('editing', state.editing);
    $('#btnEdit').textContent = state.editing ? '完成' : '编辑';
  });

  /* 添加书源 Sheet */
  var backdrop = $('#backdrop'), sheet = $('#sheet');
  function openSheet() {
    backdrop.classList.add('on'); sheet.classList.add('on');
    ['fName', 'fUrl', 'fType', 'fTags', 'fNote'].forEach(function (id) { $('#' + id).value = ''; });
    setTimeout(function () { try { $('#fName').focus(); } catch (e) { } }, 300);
  }
  function closeSheet() { backdrop.classList.remove('on'); sheet.classList.remove('on'); }
  $('#btnAdd').addEventListener('click', openSheet);
  $('#emptyAdd').addEventListener('click', openSheet);
  $('#sheetCancel').addEventListener('click', closeSheet);
  backdrop.addEventListener('click', closeSheet);
  $('#sheetSave').addEventListener('click', function () {
    var body = {
      name: $('#fName').value.trim(), url: $('#fUrl').value.trim(), type: $('#fType').value.trim(),
      tags: $('#fTags').value.trim(), note: $('#fNote').value.trim()
    };
    if (!body.url) { toast('网址要填'); $('#fUrl').focus(); return; }
    fetch('eve/v1/web/sites', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (d.error) { toast(d.error); return; }
        closeSheet(); loadSites(); toast('已记进书源库');
      }).catch(function (e) { toast('保存失败：' + e.message); });
  });

  /* ================= 助手 ================= */
  var chat = { sid: null, msgs: [], base: 0, busy: false, pendingStatus: '' };
  try {
    var saved = JSON.parse(localStorage.getItem('shufang.agent.v4') || 'null');
    if (saved && Array.isArray(saved.msgs)) {
      chat.sid = saved.sid || null; chat.msgs = saved.msgs; chat.base = saved.base || 0;
      chat.msgs.forEach(function (m) { if (m.pending) { m.pending = false; if (!m.content) m.content = '（上次回答没有完成，可以重新问一次）'; } });
    }
  } catch (e) { }
  function persistChat() {
    try { localStorage.setItem('shufang.agent.v4', JSON.stringify({ sid: chat.sid, msgs: chat.msgs.slice(-80), base: chat.base })); } catch (e) { }
  }
  var SUGGS = [
    ['推荐几本母子纯爱、结局好的书', '从书房 54 本里挑，带理由'],
    ['《仙母种情录》讲了什么？', '搜全书内容，带章节出处'],
    ['书源库里有哪些找书的网站？', '查你记录过的书源'],
    ['帮我上网找《江山风月剑》', '联网搜索，看有没有别的版本']
  ];
  function renderSuggest() {
    var h = '';
    for (var i = 0; i < SUGGS.length; i++) {
      h += '<button class="sugg" data-i="' + i + '"><span><b>' + esc(SUGGS[i][0]) + '</b><small>' + esc(SUGGS[i][1]) + '</small></span>' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg></button>';
    }
    $('#suggest').innerHTML = h;
  }
  $('#suggest').addEventListener('click', function (e) {
    var b = e.target.closest('.sugg'); if (!b) return;
    sendMessage(SUGGS[+b.getAttribute('data-i')][0]);
  });

  function inlineFmt(s) {
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    s = s.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>');
    return s;
  }
  function renderTable(rows) {
    if (rows.length < 2) return '';
    function cells(line) { return line.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map(function (c) { return c.trim(); }); }
    var h = '<table><thead><tr>';
    cells(rows[0]).forEach(function (c) { h += '<th>' + inlineFmt(c) + '</th>'; });
    h += '</tr></thead><tbody>';
    for (var i = 2; i < rows.length; i++) {
      h += '<tr>'; cells(rows[i]).forEach(function (c) { h += '<td>' + inlineFmt(c) + '</td>'; }); h += '</tr>';
    }
    return h + '</tbody></table>';
  }
  function md(src) {
    var lines = esc(src || '').split('\n'), out = [], list = null, para = [];
    function flushPara() { if (para.length) { out.push('<p>' + inlineFmt(para.join('<br>')) + '</p>'); para = []; } }
    function closeList() { if (list) { out.push(list === 'ul' ? '</ul>' : '</ol>'); list = null; } }
    for (var i = 0; i < lines.length; i++) {
      var ln = lines[i], m;
      if (/^\s*\|.*\|\s*$/.test(ln) && i + 1 < lines.length && /^\s*\|[\s:\-|]+\|\s*$/.test(lines[i + 1])) {
        flushPara(); closeList();
        var rows = [ln]; i += 2;
        while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) { rows.push(lines[i]); i++; }
        i--; out.push(renderTable(rows)); continue;
      }
      if ((m = ln.match(/^#{1,4}\s+(.*)$/))) { flushPara(); closeList(); out.push('<h3>' + inlineFmt(m[1]) + '</h3>'); continue; }
      if ((m = ln.match(/^\s*[-*•]\s+(.*)$/))) { flushPara(); if (list !== 'ul') { closeList(); out.push('<ul>'); list = 'ul'; } out.push('<li>' + inlineFmt(m[1]) + '</li>'); continue; }
      if ((m = ln.match(/^\s*\d+[.、)]\s*(.*)$/))) { flushPara(); if (list !== 'ol') { closeList(); out.push('<ol>'); list = 'ol'; } out.push('<li>' + inlineFmt(m[1]) + '</li>'); continue; }
      if (/^\s*([-*_])\1{2,}\s*$/.test(ln)) { flushPara(); closeList(); out.push('<hr>'); continue; }
      if ((m = ln.match(/^\s*&gt;\s?(.*)$/))) { flushPara(); closeList(); out.push('<blockquote>' + inlineFmt(m[1]) + '</blockquote>'); continue; }
      if (ln.trim() === '') { flushPara(); closeList(); continue; }
      closeList(); para.push(ln);
    }
    flushPara(); closeList();
    return out.join('');
  }
  function renderChat() {
    var empty = chat.msgs.length === 0;
    $('#chatEmpty').style.display = empty ? '' : 'none';
    if (empty) { $('#msgs').innerHTML = ''; return; }
    var h = '';
    for (var i = 0; i < chat.msgs.length; i++) {
      var m = chat.msgs[i];
      if (m.role === 'user') {
        h += '<div class="msg out"><div class="bubble">' + esc(m.content).replace(/\n/g, '<br>') + '</div></div>';
      } else if (m.pending) {
        h += '<div class="msg in"><div class="bubble"><span class="typing"><span class="dots"><i></i><i></i><i></i></span>' + esc(chat.pendingStatus || '正在思考…') + '</span></div></div>';
      } else {
        h += '<div class="msg in"><div class="bubble">' + (m.content ? md(m.content) : '<span style="color:var(--label2)">（没有返回内容）</span>') + '</div></div>';
      }
    }
    $('#msgs').innerHTML = h;
  }
  function scrollChatBottom() { var sc = $('#chatScroll'); if (sc) sc.scrollTop = sc.scrollHeight; }
  function setBusy(b) { chat.busy = b; updateSendBtn(); }
  function updateSendBtn() {
    var b = $('#send'), hasText = !!($('#ta').value || '').trim();
    if (chat.busy && !hasText) {
      b.classList.add('stop'); b.setAttribute('aria-label', '停止回复');
      b.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="7" y="7" width="10" height="10" rx="2.2"/></svg>';
    } else {
      b.classList.remove('stop'); b.setAttribute('aria-label', '发送');
      b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="M5.5 11.5L12 5l6.5 6.5"/></svg>';
    }
  }
  function lastPending() { for (var i = chat.msgs.length - 1; i >= 0; i--) if (chat.msgs[i].role === 'assistant' && chat.msgs[i].pending) return chat.msgs[i]; return null; }

  var TOOL_LABELS = { list_books: '翻书单…', search_library: '翻书里找…', read_chapter: '读原文…', search_catalog: '查书目录…', web_search: '联网搜…', list_sites: '查书源库…', add_site: '记书源…' };
  function parseStream(txt) {
    var parts = {}, settled = [], lastTool = null;
    txt.split('\n').forEach(function (line) {
      if (!line.trim()) return;
      var o; try { o = JSON.parse(line); } catch (e) { return; }
      if (!o.facts) return;
      o.facts.forEach(function (f) {
        var d = f.data || {};
        if (f.type === 'content.completed') parts[d.partId] = d;
        else if (f.type === 'turn.settled') settled.push(d);
        else if (f.type === 'call.requested') lastTool = (d.capability && d.capability.name) || null;
      });
    });
    return { parts: parts, settled: settled, lastTool: lastTool };
  }
  function streamUrl() { return 'eve/v1/session/' + encodeURIComponent(chat.sid) + '/stream?follow=false'; }
  async function settledCount() {
    try { var r = await fetch(streamUrl()); if (!r.ok) return chat.base; return parseStream(await r.text()).settled.length; } catch (e) { return chat.base; }
  }
  async function postMsg(path, body) {
    var r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    var d = null; try { d = await r.json(); } catch (e) { }
    if (r.status === 409 || r.status === 404) return { __expired: true };
    if (!r.ok) return { __error: (d && (d.error || d.message)) || ('HTTP ' + r.status) };
    return d || {};
  }
  var pollTimer = null;
  function stopPoll() { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } }
  function startPoll() { stopPoll(); pollTimer = setInterval(poll, 800); poll(); }
  function failPending(msg) {
    var p = lastPending();
    if (p) { p.pending = false; p.content = '⚠ ' + msg; chat.pendingStatus = ''; persistChat(); renderChat(); }
    stopPoll(); setBusy(false);
  }
  var polling = false;
  async function poll() {
    if (!chat.busy || !chat.sid || polling) return;
    polling = true;
    try {
      var r = await fetch(streamUrl());
      if (r.status === 404 || r.status === 409) { stopPoll(); failAllPending('会话已过期，请再发一次'); return; }
      var res = parseStream(await r.text());
      if (res.settled.length > chat.base) {
        var fresh = res.settled.slice(chat.base);
        for (var i = 0; i < fresh.length; i++) {
          var s = fresh[i];
          // 按顺序配给最早的 pending 回答气泡
          var p = firstPending();
          if (!p) break;
          if (s.outcome === 'completed') {
            var ids = Array.isArray(s.reply) ? s.reply : [], text = '';
            for (var k = 0; k < ids.length; k++) { var part = res.parts[ids[k]]; if (part && typeof part.value === 'string') text += part.value; }
            if (!text) { for (var id in res.parts) { if (res.parts[id].kind === 'text' && res.parts[id].phase === 'reply') text += res.parts[id].value || ''; } }
            p.pending = false; p.content = text.trim() || '（没有返回内容）';
          } else {
            p.pending = false; p.content = '⚠ 这轮没有完成：' + (s.error || s.reason || s.outcome || 'failed');
          }
        }
        chat.base = res.settled.length; chat.pendingStatus = '';
        persistChat(); renderChat(); scrollChatBottom();
        var still = firstPending();
        if (!still) { stopPoll(); setBusy(false); }
      } else if (firstPending()) {
        var st = (res.lastTool && TOOL_LABELS[res.lastTool]) ? TOOL_LABELS[res.lastTool] : '正在思考…';
        if (st !== chat.pendingStatus) { chat.pendingStatus = st; renderChat(); scrollChatBottom(); }
      }
    } catch (e) { /* 网络抖动，下次轮询重试 */ }
    finally { polling = false; }
  }
  function firstPending() { for (var i = 0; i < chat.msgs.length; i++) if (chat.msgs[i].role === 'assistant' && chat.msgs[i].pending) return chat.msgs[i]; return null; }
  function failAllPending(msg) {
    chat.msgs.forEach(function (m) { if (m.role === 'assistant' && m.pending) { m.pending = false; m.content = '⚠ ' + msg; } });
    chat.pendingStatus = ''; persistChat(); renderChat(); stopPoll(); setBusy(false);
  }
  async function cancelTurn() {
    if (!chat.sid || !chat.busy) return;
    chat.pendingStatus = '正在停止…'; renderChat();
    try {
      await fetch('eve/v1/session/' + encodeURIComponent(chat.sid) + '/cancel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    } catch (e) { toast('停止失败：' + ((e && e.message) || e)); }
  }
  async function sendMessage(text) {
    text = (text || '').trim(); if (!text) return;
    var wasBusy = chat.busy;
    var ta = $('#ta'); ta.value = ''; autosize(); updateSendBtn();
    chat.msgs.push({ role: 'user', content: text });
    chat.msgs.push({ role: 'assistant', content: '', pending: true });
    if (!wasBusy) chat.pendingStatus = '正在思考…';
    persistChat(); renderChat(); scrollChatBottom(); setBusy(true);
    try {
      var res;
      if (!chat.sid) {
        chat.base = 0;
        res = await postMsg('eve/v1/session', { message: text });
        if (res.__expired || res.__error) throw new Error(res.__error || '创建会话失败');
        chat.sid = res.sessionId;
      } else {
        if (!wasBusy) chat.base = await settledCount();
        res = await postMsg('eve/v1/session/' + encodeURIComponent(chat.sid), { message: text });
        if (res.__expired) {
          chat.sid = null; chat.base = 0;
          res = await postMsg('eve/v1/session', { message: text });
        }
        if (res.__error || res.__expired) throw new Error(res.__error || '发送失败');
        if (res.sessionId) chat.sid = res.sessionId;
      }
      persistChat(); startPoll();
    } catch (e) { failAllPending(String((e && e.message) || e)); }
  }
  var ta = $('#ta');
  function autosize() { ta.style.height = 'auto'; ta.style.height = Math.min(110, ta.scrollHeight) + 'px'; }
  ta.addEventListener('input', function () { autosize(); updateSendBtn(); });
  ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); sendMessage(ta.value); } });
  $('#send').addEventListener('click', function () {
    if (chat.busy && !(ta.value || '').trim()) { cancelTurn(); return; }
    sendMessage(ta.value);
  });
  $('#btnNewChat').addEventListener('click', function () {
    if (chat.busy) return;
    if (chat.sid) {
      try { fetch('eve/v1/session/' + encodeURIComponent(chat.sid) + '/end', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).catch(function () { }); } catch (e) { }
    }
    chat = { sid: null, msgs: [], base: 0, busy: false, pendingStatus: '' };
    persistChat(); renderChat(); toast('已开始新对话');
  });

  /* ================= 语音输入（DeepSeek ASR） ================= */
  var rec = null, chunks = [], recording = false, mediaStream = null, audioCtx = null;
  var micBtn = $('#mic');
  function wavFromPcm(samples, rate) {
    var buf = new ArrayBuffer(44 + samples.length * 2), dv = new DataView(buf);
    function wr(o, s) { for (var i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); }
    wr(0, 'RIFF'); dv.setUint32(4, 36 + samples.length * 2, true); wr(8, 'WAVE'); wr(12, 'fmt '); dv.setUint32(16, 16, true);
    dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, rate, true); dv.setUint32(28, rate * 2, true);
    dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); wr(36, 'data'); dv.setUint32(40, samples.length * 2, true);
    for (var i = 0; i < samples.length; i++) { var s = Math.max(-1, Math.min(1, samples[i])); dv.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
    return new Blob([buf], { type: 'audio/wav' });
  }
  async function blobToWav16k(blob) {
    var ab = await blob.arrayBuffer();
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    var decoded = await audioCtx.decodeAudioData(ab.slice(0));
    var off = new OfflineAudioContext(1, Math.max(1, Math.ceil(decoded.duration * 16000)), 16000);
    var src = off.createBufferSource(); src.buffer = decoded; src.connect(off.destination); src.start(0);
    var out = await off.startRendering();
    return wavFromPcm(out.getChannelData(0), 16000);
  }
  async function toggleMic() {
    if (recording) { try { rec.stop(); } catch (e) { } return; }
    if (!window.isSecureContext) {
      var httpsUrl = 'https://43.156.152.70.sslip.io/books/agent/';
      if (confirm('语音输入需要 HTTPS 才能用麦克风（当前是 http 不安全地址）。\n\n用安全地址重新打开？\n' + httpsUrl)) {
        location.href = httpsUrl;
      }
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
      toast('这个浏览器不支持录音，请用 Safari 或 Chrome 最新版打开');
      return;
    }
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      var preferred = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'], mime = '';
      for (var i = 0; i < preferred.length; i++) { if (window.MediaRecorder && MediaRecorder.isTypeSupported(preferred[i])) { mime = preferred[i]; break; } }
      rec = new MediaRecorder(mediaStream, mime ? { mimeType: mime } : undefined); chunks = [];
      rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      rec.onstop = async function () {
        recording = false; micBtn.classList.remove('rec');
        if (mediaStream) { mediaStream.getTracks().forEach(function (t) { t.stop(); }); mediaStream = null; }
        if (!chunks.length) { toast('没录到声音'); return; }
        micBtn.disabled = true;
        try {
          var blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
          if (blob.size < 2000) { toast('太短了，再说一次'); return; }
          var wav = await blobToWav16k(blob);
          var fd = new FormData(); fd.append('file', wav, 'voice.wav');
          var r = await fetch('eve/v1/web/asr', { method: 'POST', body: fd });
          var j = await r.json();
          if (j.error || !j.text) { toast(j.error || '没听清，再说一次'); return; }
          ta.value = j.text; ta.focus(); autosize(); toast('语音已转成文字');
        } catch (e) { toast('语音识别失败：' + ((e && e.message) || e)); }
        finally { micBtn.disabled = false; }
      };
      rec.start(); recording = true; micBtn.classList.add('rec');
    } catch (e) { toast('无法使用麦克风：' + ((e && e.message) || e)); }
  }
  micBtn.addEventListener('click', toggleMic);

  /* ================= 启动 ================= */
  renderSuggest(); renderChat(); updateSendBtn();
  loadBooks(); loadSites();
  var ask = new URLSearchParams(location.search).get('ask');
  if (ask) {
    try { history.replaceState(null, '', location.pathname + '#assistant'); } catch (e) { }
    showTab('assistant', false);
    setTimeout(function () { sendMessage(ask); }, 450);
  } else {
    showTab(tabFromHash(), false);
    if (location.hash) showTab(tabFromHash(), false);
  }
})();
`;

