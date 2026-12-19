/* 书架 App · 单页前端（书架 / 书源 / 助手，iOS 风格 PWA） */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  var toastEl = $('#toast'), toastTimer = null;
  function toast(t, ms) {
    toastEl.textContent = t; toastEl.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { toastEl.classList.remove('on'); }, ms || 2200);
  }
  function haptic(ms) { try { if (navigator.vibrate) navigator.vibrate(ms || 8); } catch (e) { } }
  function errText(raw, fallback) {
    var s = String(raw == null ? '' : raw).trim();
    return /[\u4e00-\u9fff]/.test(s) ? s : fallback;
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
    $$('#tabbar button').forEach(function (b) {
      var on = b.getAttribute('data-tab') === t;
      b.classList.toggle('on', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    $('#navTitle').textContent = TITLES[t];
    $('#btnAdd').hidden = t !== 'sources';
    $('#btnEdit').hidden = t !== 'sources';
    $('#btnNewChat').hidden = t !== 'assistant';
    if (push) { try { history.replaceState(null, '', '#' + t); } catch (e) { } }
    if (t === 'assistant') { chat.unseen = false; requestAnimationFrame(scrollChatBottom); } else { window.scrollTo(0, 0); }
    if (typeof updateAiPill === 'function') updateAiPill();
    if (t === 'shelf') loadBooks();
    if (t === 'sources') loadSites();
  }
  $('#tabbar').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-tab]'); if (!b) return;
    showTab(b.getAttribute('data-tab'), true);
  });
  window.addEventListener('hashchange', function () { showTab(tabFromHash(), false); });
  function fillAsk(text) {
    showTab('assistant', true);
    setTimeout(function () {
      var t = $('#ta'); if (!t) return;
      if (text) { t.value = text; try { autosize(); updateSendBtn(); } catch (e) { } }
      try { t.focus(); } catch (e) { }
    }, 220);
  }

  /* ================= 书架（列表 / 详情 / 阅读器 / 听书） ================= */
  var shelf = { books: [], loaded: false };
  var PROG_KEY = 'shudan.progress.v1';
  var progress = {};
  try { progress = JSON.parse(localStorage.getItem(PROG_KEY) || '{}') || {}; } catch (e) { progress = {}; }
  function saveProgress(slug, i, frac) {
    progress[slug] = { i: i, frac: frac || 0, ts: Date.now() };
    try { localStorage.setItem(PROG_KEY, JSON.stringify(progress)); } catch (e) { }
  }
  function loadBooks() {
    return fetch('eve/v1/web/books').then(function (r) { return r.json(); }).then(function (d) {
      shelf.books = d.books || []; shelf.loaded = true; renderBooks(); renderSuggest();
      if (typeof refreshOffShelf === 'function') refreshOffShelf();
      if (typeof renderChat === 'function') renderChat();
    }).catch(function () {
      $('#bookList').innerHTML = '';
      var eb = $('#bookEmpty'); if (!eb) return;
      eb.hidden = false;
      eb.innerHTML = '<div class="empty-title">书架没加载出来</div><span class="empty-desc">请检查网络后再试</span><div class="empty-actions"><button class="linkbtn pill" type="button" data-reload-books="1">重新加载</button></div>';
    });
  }
  function renderBooks() {
    renderContinueCard();
    var kw = ($('#bookSearch').value || '').trim().toLowerCase();
    var arr = shelf.books.filter(function (b) { return !kw || (b.title + ' ' + b.author).toLowerCase().indexOf(kw) >= 0; });
    $('#bookCount').textContent = (kw ? '找到 ' + arr.length + ' 本' : '共 ' + shelf.books.length + ' 本');
    $('#bookEmpty').hidden = arr.length > 0;
    if (!arr.length) {
      $('#bookList').innerHTML = '';
      var eb = $('#bookEmpty');
      if (!shelf.books.length) {
        eb.innerHTML = '<div class="empty-title">书架还是空的</div><div class="empty-desc">可以看书、听书，也能让 AI 帮你找书、加书、整书架。</div><div class="empty-actions"><button class="linkbtn pill" type="button" data-go="assistant">去问 AI 找书</button><button class="linkbtn pill" type="button" data-go="sources">记一个书源</button></div>';
      } else {
        eb.innerHTML = '<div class="empty-title">没有找到匹配的书</div><span class="empty-desc">换个关键词试试</span><div class="empty-actions"><button class="linkbtn pill" type="button" data-clear-search="1">清空搜索</button></div>';
      }
      return;
    }
    var h = '<div class="book-list">';
    for (var i = 0; i < arr.length; i++) {
      var b = arr[i], p = progress[b.slug];
      h += '<button class="book-row" data-slug="' + esc(b.slug) + '">' +
        '<span class="thumb" style="--g1:' + esc(b.g1) + ';--g2:' + esc(b.g2) + '">' + (b.cover ? '<img src="' + esc(b.cover) + '" alt="" loading="lazy">' : esc(b.title.slice(0, 3))) + '</span>' +
        '<span class="brow-main"><span class="brow-title">' + esc(b.title) + '</span>' +
        '<span class="brow-meta">' + esc(b.author) + ' · ' + b.chapters + ' 节 · ' + b.wan + ' 万字' + (b.status ? ' · ' + esc(b.status) : '') + '</span>' +
        (p ? '<span class="brow-prog">继续阅读 · 第 ' + (p.i + 1) + ' 节</span>' : '') + '</span>' +
        '<span class="chev"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg></span>' +
        '</button>';
    }
    h += '</div>';
    $('#bookList').innerHTML = h;
  }
  $('#bookSearch').addEventListener('input', renderBooks);
  var shelfAsk = $('#shelfAsk'); if (shelfAsk) shelfAsk.onclick = function () { fillAsk(''); };
  $('#bookList').addEventListener('click', function (e) {
    var r = e.target.closest('.book-row'); if (r) openBook(r.getAttribute('data-slug'));
  });
  $('#bookEmpty').addEventListener('click', function (e) {
    if (e.target.closest('[data-clear-search]')) { var si = $('#bookSearch'); if (si) { si.value = ''; renderBooks(); } return; }
    if (e.target.closest('[data-reload-books]')) { loadBooks(); return; }
    var b = e.target.closest('button[data-go]'); if (!b) return;
    if (b.getAttribute('data-go') === 'assistant') fillAsk('');
    else showTab('sources', true);
  });

  /* ---------- 继续阅读卡片：遍历 progress 找最近读过（带 ts）的书 ---------- */
  function latestProgress() {
    var best = null;
    for (var slug in progress) {
      if (!Object.prototype.hasOwnProperty.call(progress, slug)) continue;
      var p = progress[slug]; if (!p || typeof p.i !== 'number' || !isFinite(p.i)) continue;
      var ts = typeof p.ts === 'number' && isFinite(p.ts) ? p.ts : 0;
      if (!best || ts > best.ts) best = { slug: slug, i: p.i, frac: p.frac || 0, ts: ts };
    }
    if (!best || !shelf.books.length) return null;
    for (var k = 0; k < shelf.books.length; k++) if (shelf.books[k].slug === best.slug) { best.book = shelf.books[k]; return best; }
    return null;
  }
  function renderContinueCard() {
    var host = $('#continueCard'); if (!host) return;
    var rec = latestProgress();
    if (!rec) { host.hidden = true; host.innerHTML = ''; return; }
    var b = rec.book, total = b.chapters || 1;
    var i = Math.max(0, Math.min(rec.i, total - 1));
    var pct = Math.round(((i + Math.min(1, Math.max(0, rec.frac || 0))) / total) * 100);
    if (!isFinite(pct) || pct < 0) pct = 0; if (pct > 100) pct = 100;
    host.hidden = false;
    host.innerHTML = '<div class="continue-card" data-continue="' + esc(rec.slug) + '"><div class="cc-main"><div class="cc-kicker">继续阅读</div><div class="cc-title">' + esc(b.title) + '</div><div class="cc-sub">第 ' + (i + 1) + ' 节 / 共 ' + total + ' 节' + (b.author ? ' · ' + esc(b.author) : '') + '</div><div class="cc-bar"><i style="width:' + pct + '%"></i></div></div><button class="cc-btn" id="continueBtn" type="button" aria-label="继续阅读《' + esc(b.title) + '》第 ' + (i + 1) + ' 节">继续</button></div>';
    var btn = $('#continueBtn', host);
    if (btn) btn.onclick = function () { openBookAt(rec.slug, i, rec.frac || 0); };
  }
  async function openBookAt(slug, i, frac) {
    try {
      stopTTS(); teardownStream(); reader.view = 'detail';
      var hit = bookCache[slug], b = null;
      if (hit && hit.data) b = hit.data;
      if (!b) {
        var r = await fetch(bookUrl(slug)); b = await r.json();
        if (!b || b.error) { toast(errText(b && b.error, '没找到这本书')); return; }
        cacheBook(slug, b);
      }
      if (!b.toc || !b.toc.length) { showBook(slug, b); toast('这本书还没有章节'); return; }
      showBook(slug, b);
      var idx = Math.max(0, Math.min(i || 0, b.toc.length - 1));
      openReader(idx, frac || 0);
    } catch (e) { toast('这本书暂时打不开，请稍后再试'); }
  }

  /* ---------- 书架下拉刷新（仅触摸、scrollY≈0 且下拉超过 60px 才触发） ---------- */
  var ptr = { y: 0, active: false, ready: false, busy: false };
  function setPtrHint(text, on, busy) {
    var el = $('#ptrHint'); if (!el) return;
    if (text != null) el.textContent = text;
    el.classList.toggle('on', !!on);
    el.classList.toggle('busy', !!busy);
  }
  function ptrBlocked() {
    if (state.tab !== 'shelf') return true;
    if ((window.scrollY || window.pageYOffset || 0) > 1) return true;
    var pv = $('#pageView'); if (pv && !pv.hidden) return true;
    if (document.querySelector('.sheet.on')) return true;
    return false;
  }
  document.addEventListener('touchstart', function (e) {
    if (!e.touches || e.touches.length !== 1 || ptr.busy || ptrBlocked()) { ptr.active = false; return; }
    ptr.y = e.touches[0].clientY; ptr.active = true; ptr.ready = false;
  }, { passive: true });
  document.addEventListener('touchmove', function (e) {
    if (!ptr.active || !e.touches || !e.touches.length) return;
    if (ptrBlocked()) { ptr.active = false; ptr.ready = false; setPtrHint(null, false, false); return; }
    var dy = e.touches[0].clientY - ptr.y;
    if (dy <= 0) { ptr.ready = false; setPtrHint('下拉刷新', false, false); return; }
    if (dy > 12) { ptr.ready = dy > 60; setPtrHint(ptr.ready ? '松开刷新' : '下拉刷新', true, false); }
  }, { passive: true });
  document.addEventListener('touchend', function () {
    if (!ptr.active) return;
    var go = ptr.ready; ptr.active = false; ptr.ready = false;
    if (!go) { setPtrHint(null, false, false); return; }
    ptr.busy = true; setPtrHint('正在刷新…', true, true);
    Promise.resolve(loadBooks()).then(function () {
      ptr.busy = false; setPtrHint('已刷新', true, false);
      setTimeout(function () { if (!ptr.busy) setPtrHint('下拉刷新', false, false); }, 700);
    });
  }, { passive: true });
  document.addEventListener('touchcancel', function () {
    ptr.active = false; ptr.ready = false;
    if (!ptr.busy) setPtrHint(null, false, false);
  }, { passive: true });

  /* ---------- 上架 / 下架（用户自己在 App 里操作，不用经过 AI） ---------- */
  var offBooks = [];
  function refreshOffShelf() {
    fetch('eve/v1/web/books/off').then(function (r) { return r.json(); }).then(function (d) {
      offBooks = d.books || [];
      var w = $('#shelfOffWrap'); if (!w) return;
      if (!offBooks.length) { w.hidden = true; w.innerHTML = ''; return; }
      w.hidden = false;
      w.innerHTML = '<button class="linkbtn" id="shelfOffBtn">已下架 ' + offBooks.length + ' 本 · 点这里恢复</button>';
      $('#shelfOffBtn').onclick = openOffSheet;
    }).catch(function () { });
  }
  function openOffSheet() { $('#offSheet').classList.add('on'); $('#offBackdrop').classList.add('on'); renderOffSheet(); }
  function closeOffSheet() { $('#offSheet').classList.remove('on'); $('#offBackdrop').classList.remove('on'); }
  function renderOffSheet() {
    var host = $('#offBody'); if (!host) return;
    if (!offBooks.length) { host.innerHTML = '<div class="empty">没有下架的书</div>'; return; }
    var rows = '';
    for (var i = 0; i < offBooks.length; i++) {
      var b = offBooks[i];
      rows += '<div class="lch-row"><div class="lch-main"><div class="lch-title">' + esc(b.title) + '</div><div class="lch-sub">' + esc(b.author) + ' · ' + b.chapters + ' 节</div></div><button class="lch-cache" data-on="' + esc(b.slug) + '">重新上架</button></div>';
    }
    host.innerHTML = '<div class="group">' + rows + '</div>';
    $$('#offBody [data-on]').forEach(function (btn) { btn.onclick = function () { shelfAction('on', btn.getAttribute('data-on')); }; });
  }
  async function shelfAction(kind, slug) {
    try {
      var d = await postMsg('eve/v1/web/books/' + kind, { slug: slug });
      if (!d || d.__error || d.ok === false) { toast(errText(d && (d.error || d.message), '操作没成功，请再试一次')); return; }
      toast(kind === 'off' ? '已下架，可在书架底部的「已下架」里恢复' : '已重新上架');
      await loadBooks();
      if ($('#offSheet').classList.contains('on')) renderOffSheet();
      if (kind === 'off') closePage();
    } catch (e) { toast('操作没成功，请再试一次'); }
  }
  $('#offClose').addEventListener('click', closeOffSheet);
  $('#offBackdrop').addEventListener('click', closeOffSheet);

  /* ---------- 页面栈：书架 → 详情 → 阅读（无限滚动 + 顶部目录 + 问 AI） ---------- */
  var pageView = $('#pageView'), pageBody = $('#pageBody');
  function loadReaderPrefs() {
    var fs = parseFloat(localStorage.getItem('shudan.reader.fs') || localStorage.getItem('shudan.fs') || '17.5');
    if (!isFinite(fs)) fs = 17.5;
    fs = Math.max(14, Math.min(26, Math.round(fs * 10) / 10));
    var line = parseFloat(localStorage.getItem('shudan.reader.line') || '1.85');
    if ([1.6, 1.85, 2.1].indexOf(line) < 0) line = 1.85;
    var theme = localStorage.getItem('shudan.reader.theme') || 'light';
    if (['light', 'sepia', 'night'].indexOf(theme) < 0) theme = 'light';
    return { fs: fs, line: line, theme: theme };
  }
  var readerPrefs = loadReaderPrefs();
  var reader = { book: null, index: -1, chapter: null, view: 'shelf', fs: readerPrefs.fs, line: readerPrefs.line, theme: readerPrefs.theme, stream: null };
  var tocLimit = 200, io = null, streamToken = 0;
  function pageOpen() { pageView.hidden = false; document.body.classList.add('page-open'); }
  function teardownStream() { if (io) { try { io.disconnect(); } catch (e) { } io = null; } streamToken++; }
  function currentPos() {
    if (reader.view !== 'reader') return null;
    var secs = $$('.rd-sec', pageBody); if (!secs.length) return null;
    var top = pageView.getBoundingClientRect().top + 110, cur = secs[0];
    for (var k = 0; k < secs.length; k++) { if (secs[k].getBoundingClientRect().top <= top) cur = secs[k]; }
    var r = cur.getBoundingClientRect();
    var frac = r.height > 0 ? Math.min(1, Math.max(0, (top - r.top) / r.height)) : 0;
    return { i: parseInt(cur.getAttribute('data-i'), 10), frac: frac };
  }
  function saveCurrentFrac() { var p = currentPos(); if (p && reader.book) saveProgress(reader.book.slug, p.i, p.frac); }
  function closePage() { stopTTS(); saveCurrentFrac(); teardownStream(); reader.view = 'shelf'; reader.book = null; pageView.hidden = true; document.body.classList.remove('page-open'); renderBooks(); }
  var freshUntil = {}; // 刚编辑过的书：短时间内在请求上带 nc=1，绕过广州边缘 60s 缓存
  function bookUrl(slug) { var u = 'eve/v1/web/book?slug=' + encodeURIComponent(slug); if (freshUntil[slug] && Date.now() < freshUntil[slug]) u += '&nc=' + Date.now(); return u; }
  function chapterUrl(slug, i) { var u = 'eve/v1/web/chapter?slug=' + encodeURIComponent(slug) + '&i=' + i; if (freshUntil[slug] && Date.now() < freshUntil[slug]) u += '&nc=' + Date.now(); return u; }
  var BOOK_CACHE_KEY = 'shudan.bookcache.v1';
  var bookCache = (function () { try { var o = JSON.parse(localStorage.getItem(BOOK_CACHE_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } })();
  var chapterCache = {};
  var bookPrefetches = {};
  function saveBookCache() { try { var ks = Object.keys(bookCache).sort(function (a, b) { return (bookCache[b].ts || 0) - (bookCache[a].ts || 0); }); for (var i = 8; i < ks.length; i++) delete bookCache[ks[i]]; localStorage.setItem(BOOK_CACHE_KEY, JSON.stringify(bookCache)); } catch (e) { } }
  function cacheBook(slug, b) { if (!slug || !b || b.error) return; bookCache[slug] = { ts: Date.now(), data: b }; saveBookCache(); }
  function prefetchBook(slug) {
    if (!slug || bookPrefetches[slug]) return;
    var hit = bookCache[slug]; if (hit && Date.now() - (hit.ts || 0) < 60000) return;
    bookPrefetches[slug] = 1;
    fetch(bookUrl(slug)).then(function (r) { return r.json(); }).then(function (b) { if (b && !b.error) cacheBook(slug, b); }).catch(function () { }).then(function () { delete bookPrefetches[slug]; });
  }
  function prefetchChapter(slug, i) {
    if (!slug || i == null || i < 0) return;
    var cc = chapterCache[slug] || (chapterCache[slug] = { map: {} });
    var hit = cc.map[i]; if (hit && (hit.pending || Date.now() - hit.ts < 600000)) return;
    var rec = hit || (cc.map[i] = { ts: 0, data: null, pending: true });
    rec.pending = true;
    fetch(chapterUrl(slug, i)).then(function (r) { return r.json(); }).then(function (ch) { if (ch && !ch.error) { cc.map[i] = { ts: Date.now(), data: ch, pending: false }; } else { rec.pending = false; } }).catch(function () { rec.pending = false; });
  }
  function showBook(slug, b) { reader.book = b; reader.index = -1; reader.chapter = null; reader.stream = null; pageOpen(); renderDetail(); }
  function openBook(slug) {
    stopTTS(); teardownStream(); reader.view = 'detail'; tocLimit = 200;
    var hit = bookCache[slug];
    if (hit && hit.data) {
      showBook(slug, hit.data); // 已缓存的详情立刻打开（不等网络）
      fetch(bookUrl(slug)).then(function (r) { return r.json(); }).then(function (b) {
        if (!b || b.error) return;
        var changed = JSON.stringify(b) !== JSON.stringify(hit.data); cacheBook(slug, b);
        if (changed && reader.book && reader.book.slug === slug && reader.view === 'detail') showBook(slug, b);
      }).catch(function () { });
      return;
    }
    fetch(bookUrl(slug)).then(function (r) { return r.json(); }).then(function (b) {
      if (b.error) { toast(errText(b.error, '没找到这本书')); return; }
      cacheBook(slug, b);
      showBook(slug, b);
    }).catch(function () { toast('这本书暂时打不开，请稍后再试'); });
  }
  function coverHtml(b, cls) {
    return '<div class="' + cls + '" style="--g1:' + esc(b.g1) + ';--g2:' + esc(b.g2) + '">' + (b.cover ? '<img src="' + esc(b.cover) + '" alt="">' : '<span>' + esc(b.title) + '</span>') + '</div>';
  }
  function renderDetail() {
    stopTTS(); teardownStream();
    var b = reader.book; if (!b) return;
    reader.view = 'detail';
    closeReaderSettings();
    var p = progress[b.slug]; var cur = p ? Math.min(p.i, b.toc.length - 1) : 0;
    $('#pageTitle').textContent = b.title; $('#pageFs').hidden = true; $('#pageToc').hidden = true;
    var h = '<section class="detail-hero">' + coverHtml(b, 'detail-cover') +
      '<div class="detail-info"><h1>' + esc(b.title) + '</h1><p class="detail-author">' + esc(b.author) + '</p>' +
      '<div class="detail-chips"><span>' + b.chapters + ' 节</span><span>' + b.wan + ' 万字</span>' + (b.status ? '<span>' + esc(b.status) + '</span>' : '') + '</div></div></section>' +
      '<div class="detail-actions"><button class="bigbtn" id="btnContinue">' + (p ? '继续阅读 · 第 ' + (cur + 1) + ' 节' : '开始阅读') + '</button><button class="bigbtn ghost" id="btnEditBook">编辑</button></div>' +
      '<p class="detail-edit-hint">点「编辑」可改书名、封面、章节，也能拖动调整章节顺序。</p>' +
      (b.desc ? '<p class="detail-desc">' + esc(b.desc) + '</p>' : '') +
      '<div class="section-head"><span>目录 · 共 ' + b.chapters + ' 节</span><span class="hint">' + (p ? '上次读到第 ' + (cur + 1) + ' 节' : '还没开始读') + '</span></div>' +
      '<div class="toc-tools"><div class="searchbar toc-searchbar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.6-3.6"/></svg><input id="tocJumpInput" type="search" placeholder="搜章节 / 输入第 N 节跳转" autocomplete="off" aria-label="搜索章节标题，或输入章节序号跳转"></div><button class="toc-jump-btn" id="tocJumpBtn" type="button">跳转</button></div>' +
      '<div class="toc-jump-info" id="tocJumpInfo" aria-live="polite"></div>' +
      '<div class="group" id="tocGroup"></div><div class="toc-more"><button class="linkbtn" id="tocMore" hidden>显示更多章节</button></div>' +
      '<div class="detail-danger"><button id="btnShelfOff" type="button">下架这本书</button></div>';
    pageBody.innerHTML = h; renderToc(tocLimit);
    var ji = $('#tocJumpInput');
    if (ji) {
      ji.addEventListener('input', function () { renderToc(tocLimit); });
      ji.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); jumpToc(); } });
    }
    var jb = $('#tocJumpBtn'); if (jb) jb.onclick = jumpToc;
    $('#btnContinue').onclick = function () { openReader(cur, p && p.i === cur ? p.frac : 0); };
    var bo = $('#btnShelfOff'); if (bo) bo.onclick = function () { if (confirm('下架《' + b.title + '》？\n会从书架隐藏，可随时在书架底部「已下架」里恢复。')) shelfAction('off', b.slug); };
    var be = $('#btnEditBook'); if (be) be.onclick = function () { openBookEdit('info'); };
    $('#tocMore').onclick = function () { tocLimit += 300; renderToc(tocLimit); };
    applyReaderPrefs();
    pageView.scrollTop = 0;
  }
  function hlMatch(text, kw) {
    text = String(text == null ? '' : text);
    kw = String(kw == null ? '' : kw);
    if (!kw) return esc(text);
    var low = text.toLowerCase(), k = kw.toLowerCase(), out = '', from = 0, at;
    if (!k) return esc(text);
    while ((at = low.indexOf(k, from)) >= 0) {
      out += esc(text.slice(from, at)) + '<mark class="toc-hl">' + esc(text.slice(at, at + k.length)) + '</mark>';
      from = at + k.length;
    }
    return out + esc(text.slice(from));
  }
  function tocRowHtml(b, i, cur, kw) {
    return '<button class="toc-row' + (i === cur ? ' now' : '') + '" type="button" data-i="' + i + '"><span><span class="toc-num">' + (i + 1) + '</span>' + (kw ? hlMatch(b.toc[i].t, kw) : esc(b.toc[i].t)) + '</span>' + (i === cur ? '<span class="toc-cur">上次读到</span>' : '') + '</button>';
  }
  function renderToc(limit) {
    var b = reader.book; if (!b) return;
    var p = progress[b.slug]; var cur = p ? p.i : -1, rows = '';
    var inp = $('#tocJumpInput'), kw = inp ? (inp.value || '').trim() : '';
    var numeric = /^\d+$/.test(kw), info = $('#tocJumpInfo');
    var g = $('#tocGroup'), m = $('#tocMore');
    if (kw && !numeric) {
      var low = kw.toLowerCase(), total = 0, shown = 0;
      for (var j = 0; j < b.toc.length; j++) {
        if (String(b.toc[j].t || '').toLowerCase().indexOf(low) < 0) continue;
        total++;
        if (shown < 500) { rows += tocRowHtml(b, j, cur, kw); shown++; }
      }
      if (!rows) rows = '<div class="empty toc-empty">没有找到匹配的章节</div>';
      if (g) g.innerHTML = rows;
      if (m) m.hidden = true;
      if (info) info.textContent = total ? ('匹配 ' + total + ' 节' + (total > shown ? '（显示前 ' + shown + ' 节）' : '')) : '没有找到匹配的章节，清空输入可恢复目录';
      return;
    }
    for (var i = 0; i < Math.min(limit, b.toc.length); i++) rows += tocRowHtml(b, i, cur, '');
    if (g) g.innerHTML = rows;
    if (m) m.hidden = b.toc.length <= limit;
    if (info) {
      if (numeric) {
        var nn = parseInt(kw, 10);
        info.textContent = (nn >= 1 && nn <= b.toc.length) ? ('回车或点「跳转」到第 ' + nn + ' 节') : ('请输入 1–' + b.toc.length + ' 之间的章节序号');
      } else info.textContent = '输入关键词筛选章节，或输入序号后回车 / 点「跳转」定位';
    }
  }
  function jumpToc() {
    var b = reader.book; if (!b) return;
    var inp = $('#tocJumpInput'); var raw = inp ? (inp.value || '').trim() : '';
    if (!raw) return;
    var info = $('#tocJumpInfo');
    function flashRow(row) {
      if (!row) return;
      try { row.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { try { row.scrollIntoView(); } catch (e2) { } }
      row.classList.add('toc-hit');
      setTimeout(function () { row.classList.remove('toc-hit'); }, 1500);
    }
    if (/^\d+$/.test(raw)) {
      var n = parseInt(raw, 10);
      if (!n || n < 1 || n > b.toc.length) {
        var msg = '请输入 1–' + b.toc.length + ' 之间的章节序号';
        if (info) info.textContent = msg;
        toast(msg); return;
      }
      if (n > tocLimit) { tocLimit = Math.min(b.toc.length, Math.max(tocLimit, n + 50)); renderToc(tocLimit); }
      flashRow($('#tocGroup .toc-row[data-i="' + (n - 1) + '"]'));
      if (info) info.textContent = '已定位到第 ' + n + ' 节：' + (b.toc[n - 1].t || '');
      haptic(6);
      return;
    }
    var first = $('#tocGroup .toc-row');
    if (first) flashRow(first); else toast('没有找到匹配的章节');
  }
  pageBody.addEventListener('click', function (e) {
    var t = e.target.closest('.toc-row'); if (t && reader.view === 'detail') openReader(parseInt(t.getAttribute('data-i'), 10), 0);
  });

  /* ---------- 阅读器：无限滚动，自动加载下一章 ---------- */
  function sectionHtml(ch) {
    var h = '<section class="rd-sec" data-i="' + ch.index + '"><h1 class="rd-title">' + esc(ch.title) + '</h1>';
    if (ch.imageUrl) h += '<figure class="rd-fig"><img src="' + esc(ch.imageUrl) + '" alt="" loading="lazy"></figure>';
    for (var k = 0; k < ch.paragraphs.length; k++) h += '<p>' + esc(ch.paragraphs[k]) + '</p>';
    return h + '</section>';
  }
  async function fetchChapter(i) {
    var slug = reader.book.slug;
    var cc = chapterCache[slug] || (chapterCache[slug] = { map: {} });
    var hit = cc.map[i];
    if (hit && hit.data && Date.now() - hit.ts < 600000) return hit.data; // 10 分钟内同章直接命中缓存
    var r = await fetch(chapterUrl(slug, i));
    var ch = await r.json(); if (!r.ok || ch.error) throw new Error(ch.error || ('HTTP ' + r.status));
    cc.map[i] = { ts: Date.now(), data: ch, pending: false };
    return ch;
  }
  document.addEventListener('pointerdown', function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var br = t.closest('.book-row[data-slug]'); if (br) prefetchBook(br.getAttribute('data-slug'));
    var tr = t.closest('.toc-row[data-i]'); if (tr && reader.book) prefetchChapter(reader.book.slug, parseInt(tr.getAttribute('data-i'), 10));
  }, { passive: true });
  function updateReaderTitle(i) { if (reader.book) $('#pageTitle').textContent = reader.book.title + ' · ' + (i + 1) + '/' + (reader.stream ? reader.stream.total : reader.book.toc.length); }
  async function openReader(i0, frac) {
    if (!reader.book) return;
    stopTTS(); teardownStream();
    var token = streamToken;
    reader.view = 'reader';
    closeReaderSettings();
    var cc = chapterCache[reader.book.slug];
    var chit = cc && cc.map[i0] && cc.map[i0].data;
    if (!chit) { pageBody.innerHTML = '<div class="rd-skeleton"><i></i><i></i><i></i><i></i><i></i></div>'; pageOpen(); $('#pageToc').hidden = false; applyReaderPrefs(); }
    try {
      var ch = await fetchChapter(i0);
      if (token !== streamToken || !reader.book) return;
      reader.stream = { start: i0, loaded: i0, total: ch.total, loading: false, chapters: {} };
      reader.stream.chapters[i0] = ch;
      reader.index = i0; reader.chapter = ch;
      var h = '<article class="reader-article" id="readerArticle">' + sectionHtml(ch) +
        '<div class="rd-sentinel" id="rdSentinel">' + (i0 >= ch.total - 1 ? '已读完最后一章' : '向下滑，自动加载下一章…') + '</div></article>' +
        '<div class="rd-fabs"><button id="rdAsk"><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M12 2.5c.4 0 .8.3.9.8l1.5 4.7a1 1 0 0 0 .6.6l4.7 1.5a1 1 0 0 1 0 1.8l-4.7 1.5a1 1 0 0 0-.6.6l-1.5 4.7a1 1 0 0 1-1.8 0l-1.5-4.7a1 1 0 0 0-.6-.6l-4.7-1.5a1 1 0 0 1 0-1.8l4.7-1.5a1 1 0 0 0 .6-.6l1.5-4.7c.1-.5.5-.8.9-.8z"/></svg>问 AI</button><button id="rdListen"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="2"/><rect x="17" y="14" width="4" height="6" rx="2"/></svg>听书</button></div>';
      pageBody.innerHTML = h;
      $('#pageToc').hidden = false; $('#pageFs').hidden = false; $('#pageFs').textContent = 'Aa';
      applyReaderPrefs();
      if (!localStorage.getItem('shudan.tip.reader')) { try { localStorage.setItem('shudan.tip.reader', '1'); } catch (e) { } setTimeout(function () { toast('下滑自动读下一章 · 右上角「目录」可跳章 · 右下角能问 AI 或听书', 4600); }, 500); }
      pageOpen(); pageView.scrollTop = 0; updateReaderTitle(i0);
      saveProgress(reader.book.slug, i0, frac || 0);
      $('#rdAsk').onclick = openAiSheet;
      $('#rdListen').onclick = openListenSheet;
      setupObserver();
      var pfSlug = reader.book.slug;
      if (i0 + 1 < (ch.total || reader.book.toc.length)) setTimeout(function () { if (reader.book && reader.book.slug === pfSlug) prefetchChapter(pfSlug, i0 + 1); }, 600);
      if (frac && frac > 0) {
        requestAnimationFrame(function () {
          var sec = pageBody.querySelector('.rd-sec[data-i="' + i0 + '"]'); if (!sec) return;
          var max = pageView.scrollHeight - pageView.clientHeight;
          pageView.scrollTop = Math.max(0, Math.min(max, sec.offsetTop + frac * sec.offsetHeight - 110));
        });
      }
    } catch (e) { toast('章节加载失败：' + errText(e.message, '请检查网络后再试')); }
  }
  function setupObserver() {
    var sentinel = $('#rdSentinel'); if (!sentinel) return;
    if (io) io.disconnect();
    io = new IntersectionObserver(function (entries) { if (entries[0].isIntersecting) loadNext(); }, { root: pageView, rootMargin: '0px 0px 800px 0px' });
    io.observe(sentinel);
  }
  async function loadNext() {
    var st = reader.stream; if (!st || st.loading || st.loaded >= st.total - 1) return;
    st.loading = true;
    try {
      var next = st.loaded + 1; var ch = await fetchChapter(next);
      if (reader.stream !== st) return;
      st.chapters[next] = ch; st.loaded = next; st.loading = false;
      var s = $('#rdSentinel'); if (!s) return;
      s.insertAdjacentHTML('beforebegin', sectionHtml(ch));
      s.onclick = null;
      s.textContent = (st.loaded >= st.total - 1) ? '已读完最后一章' : '继续下滑，自动加载下一章…';
      if (st.loaded < st.total - 1) {
        setTimeout(function () { if (!io || reader.stream !== st) return; var el = $('#rdSentinel'); if (!el) return; io.unobserve(el); io.observe(el); }, 80);
      }
    } catch (e) {
      st.loading = false;
      var s2 = $('#rdSentinel'); if (s2) { s2.textContent = '加载失败，点这里重试'; s2.onclick = function () { s2.onclick = null; loadNext(); }; }
    }
  }
  var scrollTick = false;
  pageView.addEventListener('scroll', function () {
    if (reader.view !== 'reader' || scrollTick) return;
    scrollTick = true;
    requestAnimationFrame(function () {
      scrollTick = false;
      var pos = currentPos(); if (!pos || !reader.stream) return;
      if (pos.i !== reader.index) {
        reader.index = pos.i; reader.chapter = reader.stream.chapters[pos.i] || reader.chapter;
        updateReaderTitle(pos.i);
      }
      var now = Date.now();
      if (!reader._lastSave || now - reader._lastSave > 2500) { reader._lastSave = now; saveProgress(reader.book.slug, pos.i, pos.frac); }
    });
  });
  window.addEventListener('pagehide', saveCurrentFrac);
  $('#pageBack').addEventListener('click', function () {
    if (reader.view === 'reader') { saveCurrentFrac(); stopTTS(); teardownStream(); renderDetail(); }
    else { closePage(); }
  });
  /* ---------- 阅读设置面板：字号 / 行距 / 纸色（存 localStorage） ---------- */
  function saveReaderPrefs() {
    try {
      localStorage.setItem('shudan.reader.fs', String(reader.fs));
      localStorage.setItem('shudan.reader.line', String(reader.line));
      localStorage.setItem('shudan.reader.theme', String(reader.theme));
      localStorage.setItem('shudan.fs', String(reader.fs)); // 兼容旧键
    } catch (e) { }
  }
  function applyReaderPrefs() {
    var art = $('#readerArticle');
    if (art) { art.style.fontSize = reader.fs + 'px'; art.style.lineHeight = String(reader.line); }
    var pv = $('#pageView'), inReader = !!(pv && reader.view === 'reader');
    if (pv) {
      pv.classList.toggle('rd-theme-sepia', inReader && reader.theme === 'sepia');
      pv.classList.toggle('rd-theme-night', inReader && reader.theme === 'night');
    }
    var rng = $('#rdFsRange'); if (rng) rng.value = String(reader.fs);
    var val = $('#rdFsVal'); if (val) val.textContent = String(reader.fs);
    $$('#rdLineSeg [data-line]').forEach(function (b) {
      var on = parseFloat(b.getAttribute('data-line')) === reader.line;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $$('#rdThemeSeg [data-theme]').forEach(function (b) {
      var on = b.getAttribute('data-theme') === reader.theme;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var fsBtn = $('#pageFs');
    if (fsBtn) { fsBtn.setAttribute('aria-label', '阅读设置，当前字号 ' + reader.fs); fsBtn.setAttribute('title', '阅读设置'); }
  }
  function setReaderFs(v) {
    v = parseFloat(v); if (!isFinite(v)) return;
    reader.fs = Math.max(14, Math.min(26, Math.round(v * 10) / 10));
    saveReaderPrefs(); applyReaderPrefs();
  }
  function setReaderLine(v) {
    v = parseFloat(v); if ([1.6, 1.85, 2.1].indexOf(v) < 0) return;
    reader.line = v; saveReaderPrefs(); applyReaderPrefs();
  }
  function setReaderTheme(v) {
    if (['light', 'sepia', 'night'].indexOf(v) < 0) return;
    reader.theme = v; saveReaderPrefs(); applyReaderPrefs();
  }
  function openReaderSettings() {
    if (reader.view !== 'reader') return;
    var box = $('#rdSettings'); if (!box) return;
    box.hidden = false; box.classList.add('on');
    applyReaderPrefs();
  }
  function closeReaderSettings() {
    var box = $('#rdSettings'); if (!box) return;
    box.classList.remove('on'); box.hidden = true;
  }
  $('#pageFs').addEventListener('click', function () {
    if (reader.view !== 'reader') return;
    var box = $('#rdSettings'); if (!box) return;
    if (!box.hidden && box.classList.contains('on')) closeReaderSettings(); else openReaderSettings();
  });
  var rdSetBox = $('#rdSettings');
  if (rdSetBox) {
    rdSetBox.addEventListener('click', function (e) { if (e.target === rdSetBox) closeReaderSettings(); });
    $('#rdSetClose').addEventListener('click', closeReaderSettings);
    $('#rdFsMinus').addEventListener('click', function () { setReaderFs(reader.fs - 0.5); haptic(6); });
    $('#rdFsPlus').addEventListener('click', function () { setReaderFs(reader.fs + 0.5); haptic(6); });
    $('#rdFsRange').addEventListener('input', function () { setReaderFs(this.value); });
    $$('#rdLineSeg [data-line]').forEach(function (b) { b.addEventListener('click', function () { setReaderLine(parseFloat(b.getAttribute('data-line'))); }); });
    $$('#rdThemeSeg [data-theme]').forEach(function (b) { b.addEventListener('click', function () { setReaderTheme(b.getAttribute('data-theme')); }); });
    applyReaderPrefs();
  }
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var box = $('#rdSettings'); if (box && !box.hidden) closeReaderSettings();
  });

  /* ---------- 顶部「目录」抽屉：随时跳章 ---------- */
  var tocSheetLimit = 300;
  function openTocSheet() {
    if (!reader.book) return;
    tocSheetLimit = 300; $('#tocSheetSearch').value = '';
    $('#tocSheet').classList.add('on'); $('#tocBackdrop').classList.add('on'); renderTocSheet();
  }
  function closeTocSheet() { $('#tocSheet').classList.remove('on'); $('#tocBackdrop').classList.remove('on'); }
  function renderTocSheet() {
    var b = reader.book; if (!b) return;
    var kw = ($('#tocSheetSearch').value || '').trim().toLowerCase();
    var arr = []; for (var i = 0; i < b.toc.length; i++) { if (!kw || String(b.toc[i].t || '').toLowerCase().indexOf(kw) >= 0) arr.push(i); }
    $('#tocSheetTitle').textContent = '目录 · 共 ' + b.toc.length + ' 节';
    var vis = arr.slice(0, tocSheetLimit), rows = '';
    for (var k = 0; k < vis.length; k++) { var idx = vis[k]; rows += '<button class="toc-row' + (idx === reader.index ? ' now' : '') + '" data-i="' + idx + '"><span><span class="toc-num">' + (idx + 1) + '</span>' + esc(b.toc[idx].t) + '</span>' + (idx === reader.index ? '<span class="toc-cur">当前</span>' : '') + '</button>'; }
    var html = rows ? '<div class="group">' + rows + '</div>' : '<div class="empty">没有找到章节</div>';
    if (arr.length > vis.length) html += '<div class="toc-more"><button class="linkbtn" id="tocSheetMore">显示更多（还有 ' + (arr.length - vis.length) + ' 节）</button></div>';
    $('#tocSheetBody').innerHTML = html;
    var more = $('#tocSheetMore'); if (more) more.onclick = function () { tocSheetLimit += 300; renderTocSheet(); };
  }
  $('#tocSheetSearch').addEventListener('input', function () { tocSheetLimit = 300; renderTocSheet(); });
  $('#tocSheetBody').addEventListener('click', function (e) {
    var t = e.target.closest('.toc-row'); if (!t) return;
    var i = parseInt(t.getAttribute('data-i'), 10); closeTocSheet(); openReader(i, 0);
  });
  $('#tocSheetClose').addEventListener('click', closeTocSheet);
  $('#tocBackdrop').addEventListener('click', closeTocSheet);
  $('#pageToc').addEventListener('click', openTocSheet);

  /* ---------- 阅读时「问 AI」抽屉（复用主助手会话） ---------- */
  var AI_SUGGS = ['这一章讲了什么？有哪些关键剧情？', '主角是谁？帮我理一下人物关系', '帮我讲讲接下来的看点（不要剧透结局）'];
  function openAiSheet() {
    if (!reader.book) return;
    $('#aiSheet').classList.add('on'); $('#aiBackdrop').classList.add('on'); renderAi();
  }
  function closeAiSheet() { $('#aiSheet').classList.remove('on'); $('#aiBackdrop').classList.remove('on'); }
  function renderAi() {
    var sheetEl = $('#aiSheet'); if (!sheetEl || !sheetEl.classList.contains('on')) return;
    var host = $('#aiMsgs');
    if (!chat.msgs.length) {
      var s = '<div class="ai-empty">正在读《' + esc(reader.book ? reader.book.title : '') + '》<br>剧情、人物、原文意思，问我就行</div><div class="ai-suggs">';
      for (var q = 0; q < AI_SUGGS.length; q++) s += '<button data-q="' + q + '">' + esc(AI_SUGGS[q]) + '</button>';
      host.innerHTML = s + '</div>';
      $$('.ai-suggs button', host).forEach(function (b) { b.onclick = function () { $('#aiTa').value = AI_SUGGS[+b.getAttribute('data-q')]; aiSend(); }; });
    } else {
      var h = '', start = Math.max(0, chat.msgs.length - 40);
      for (var i = start; i < chat.msgs.length; i++) h += msgHtml(chat.msgs[i]);
      host.innerHTML = h;
    }
    host.scrollTop = host.scrollHeight;
    updateAiSendBtn();
  }
  function aiAutosize() { var t = $('#aiTa'); t.style.height = 'auto'; t.style.height = Math.min(100, t.scrollHeight) + 'px'; }
  function updateAiSendBtn() {
    var b = $('#aiSend'); if (!b) return;
    var hasText = !!($('#aiTa').value || '').trim();
    if (chat.busy && !hasText) { b.classList.add('stop'); b.setAttribute('aria-label', '停止回答'); b.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="7" y="7" width="10" height="10" rx="2.2"/></svg>'; }
    else { b.classList.remove('stop'); b.setAttribute('aria-label', '发送'); b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="M5.5 11.5L12 5l6.5 6.5"/></svg>'; }
  }
  var aiLastBook = null;
  function aiSend() {
    var ta = $('#aiTa'); var text = (ta.value || '').trim(); if (!text || !reader.book) return;
    if (!chat.busy && !firstPending()) {
      // 换了一本书提问：开新会话，别把上一本书的上下文拖进来
      if (aiLastBook && aiLastBook !== reader.book.slug && chat.sid) { stopStream(); chat.sid = null; chat.base = 0; chat.cursor = null; }
      aiLastBook = reader.book.slug;
    }
    ta.value = ''; aiAutosize();
    var ctxLabel = '《' + reader.book.title + '》第 ' + (Math.max(0, reader.index) + 1) + ' 节 · ' + ((reader.chapter && reader.chapter.title) || '');
    sendMessage('（我在读' + ctxLabel + '）' + text, text, ctxLabel);
  }
  $('#aiTa').addEventListener('input', function () { aiAutosize(); updateAiSendBtn(); });
  $('#aiTa').addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); if (chat.busy && !($('#aiTa').value || '').trim()) cancelTurn(); else aiSend(); } });
  $('#aiSend').addEventListener('click', function () { if (chat.busy && !($('#aiTa').value || '').trim()) { cancelTurn(); return; } aiSend(); });
  var aiNewBtn = $('#aiNewChat');
  if (aiNewBtn) aiNewBtn.addEventListener('click', function () {
    if (chat.busy || firstPending()) { toast('上一条还在回答，等它答完再开新对话'); return; }
    stopStream(); chat.sid = null; chat.base = 0; chat.cursor = null; chat.msgs = []; aiLastBook = null;
    persistChat(); renderChat(); renderAi(); toast('已开启新对话');
  });
  $('#aiClose').addEventListener('click', closeAiSheet);
  $('#aiBackdrop').addEventListener('click', closeAiSheet);

  /* ---------- 编辑书籍：书名/作者/标签/简介、封面、章节标题/正文/插图、章节排序 ---------- */
  var beMode = 'info', beLimit = 150, ceIndex = -1;
  var beSnap = null, beCoverPending = null, beCoverUrl = '', beSaving = false, beTocKw = '';
  var ceSnap = null, ceSaving = false, ceImgBusy = false;
  function setBtnBusy(btn, busy, busyText) {
    if (!btn) return;
    if (busy) { btn.disabled = true; btn.classList.add('busy'); btn.textContent = busyText || '保存中…'; }
    else { btn.disabled = false; btn.classList.remove('busy'); btn.textContent = '保存'; }
  }
  // 选图后压缩：小于 300KB 跳过；否则最长边 1600 + jpeg 0.85；失败回退原图
  function compressImage(file, maxSide, quality, skipBytes) {
    return new Promise(function (resolve) {
      if (!file || (skipBytes && file.size < skipBytes) || !/^image\//.test(file.type || '')) { resolve(file); return; }
      var url = '', img = null;
      function done(out) { try { if (url) URL.revokeObjectURL(url); } catch (e) { } resolve(out || file); }
      try {
        url = URL.createObjectURL(file); img = new Image();
        img.onload = function () {
          try {
            var w = img.naturalWidth || img.width || 0, h = img.naturalHeight || img.height || 0;
            if (!w || !h) { done(file); return; }
            var scale = Math.min(1, (maxSide || 1600) / Math.max(w, h));
            var cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
            var cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
            var ctx = cv.getContext('2d'); if (!ctx) { done(file); return; }
            ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cw, ch);
            ctx.drawImage(img, 0, 0, cw, ch);
            cv.toBlob(function (blob) {
              if (!blob || !blob.size) { done(file); return; }
              var out = blob;
              try {
                var base = String(file.name || 'image').replace(/\.[^.]+$/, '');
                out = new File([blob], base + '.jpg', { type: 'image/jpeg', lastModified: Date.now() });
              } catch (e) { out = blob; }
              done(out.size < file.size ? out : file);
            }, 'image/jpeg', quality || 0.85);
          } catch (e) { done(file); }
        };
        img.onerror = function () { done(file); };
        img.src = url;
      } catch (e) { done(file); }
    });
  }
  function valOf(sel) { var el = $(sel); return el ? el.value : ''; }
  function captureBookInfo() {
    return { name: valOf('#beName'), author: valOf('#beAuthor'), chips: valOf('#beChips'), desc: valOf('#beDesc'), cover: beCoverPending ? ((beCoverPending.name || 'cover') + ':' + beCoverPending.size) : '' };
  }
  function snapshotBookEdit() {
    var box = $('#bookEditSheet');
    beSnap = (reader.book && beMode === 'info' && box && box.classList.contains('on')) ? captureBookInfo() : null;
  }
  function isBookEditDirty() {
    var box = $('#bookEditSheet');
    if (!box || !box.classList.contains('on') || beMode !== 'info' || !beSnap) return false;
    var c = captureBookInfo();
    return c.name !== beSnap.name || c.author !== beSnap.author || c.chips !== beSnap.chips || c.desc !== beSnap.desc || c.cover !== beSnap.cover;
  }
  function clearCoverPending(revoke) {
    beCoverPending = null;
    if (revoke && beCoverUrl) { try { URL.revokeObjectURL(beCoverUrl); } catch (e) { } beCoverUrl = ''; }
  }
  function openBookEdit(mode) {
    if (!reader.book) return;
    beMode = mode || 'info'; beLimit = 150; beTocKw = ''; beSaving = false;
    clearCoverPending(true);
    $('#beTitle').textContent = '编辑《' + reader.book.title + '》';
    $('#bookEditSheet').classList.add('on'); $('#beBackdrop').classList.add('on'); renderBookEdit();
  }
  function closeBookEdit(force) {
    if (!force && isBookEditDirty()) {
      if (!confirm('有未保存的修改，确定放弃吗？')) return false;
    }
    clearCoverPending(true); beSnap = null; beSaving = false;
    $('#bookEditSheet').classList.remove('on'); $('#beBackdrop').classList.remove('on');
    return true;
  }
  async function reloadBookToc() {
    var r = await fetch('eve/v1/web/book?slug=' + encodeURIComponent(reader.book.slug)); var b = await r.json();
    if (!b.error) reader.book = b;
  }
  function afterBookEdit(msg) { var slug = reader.book.slug; try { freshUntil[slug] = Date.now() + 120000; delete bookCache[slug]; delete chapterCache[slug]; } catch (e) { } beSnap = null; closeChapterEdit(true); closeBookEdit(true); toast(msg); openBook(slug); }
  function renderBookEdit() {
    var b = reader.book; if (!b) return; var host = $('#beBody'); var h = '';
    var saveBtn = $('#beSave'); if (saveBtn) { saveBtn.hidden = beMode !== 'info'; if (!beSaving) setBtnBusy(saveBtn, false); }
    if (beMode === 'info') {
      var chips = (b.chips && b.chips.length) ? b.chips.join(', ') : ((b.status || '') ? b.status : '');
      h += '<div class="group"><label class="field"><span>书名</span><input id="beName" value="' + esc(b.title) + '"></label>' +
        '<label class="field"><span>作者</span><input id="beAuthor" value="' + esc(b.author) + '"></label>' +
        '<label class="field"><span>标签</span><input id="beChips" value="' + esc(chips) + '" placeholder="逗号分隔，如：147 节, 30.8 万字, 已完结"></label></div>' +
        '<div class="group"><label class="field col"><span>简介</span><textarea id="beDesc" rows="3">' + esc(b.desc || '') + '</textarea></label></div>' +
        '<div class="section-head"><span>封面</span><span class="hint">JPG / PNG / WebP，最多 8MB，选图后点「保存」生效</span></div>' +
        '<div class="be-cover"><div class="be-cover-art" id="beCoverArt">' + ((beCoverUrl || b.cover) ? '<img id="beCoverImg" src="' + esc(beCoverUrl || b.cover) + '" alt="">' : '<div class="detail-cover">' + esc(b.title) + '</div>') + '</div>' +
        '<div class="be-cover-btns"><label class="lch-cache">从相册选图<input type="file" id="beCoverFile" accept="image/*" style="display:none"></label>' +
        '<button class="lch-cache" id="beAiCover" type="button">让 AI 重画封面</button><span class="be-cover-tip" id="beCoverTip">' + (beCoverPending ? '已选择新封面，点「保存」生效' : '') + '</span></div></div>' +
        '<div class="toc-more"><button class="linkbtn" id="beToChapters" type="button">编辑章节：标题、正文、插图与排序 ›</button></div>';
    } else {
      var n = b.toc.length;
      h += '<div class="edit-note"><b>历史版本 / 回滚</b><span>这里暂时没有直接回滚按钮。每次保存前都会自动留一份快照（最近 30 份）；想恢复旧版本，可以到「助手」对 AI 说「列出《' + esc(b.title) + '》的历史版本」或「把《' + esc(b.title) + '》回滚到上一版」。</span><button class="linkbtn" type="button" id="beToHistory">去助手说 ›</button></div>';
      h += '<div class="section-head"><span id="beChCount">章节 · 共 ' + n + ' 节</span><span class="hint">拖 ☰ 或长按拖动排序 · ↑↓ 微调</span></div>';
      h += '<div class="searchbar be-search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.6-3.6"/></svg><input id="beTocSearch" type="search" placeholder="搜章节标题" autocomplete="off" value="' + esc(beTocKw) + '" aria-label="搜索章节标题"></div>';
      h += '<div class="group" id="beChapterList"></div>';
      h += '<div class="toc-more"><button class="linkbtn" id="beMore" type="button" hidden>显示更多章节</button></div>';
      h += '<div class="toc-more"><button class="linkbtn" id="beToInfo" type="button">‹ 返回书籍信息</button></div>';
    }
    host.innerHTML = h;
    if (beMode === 'info') {
      var cf = $('#beCoverFile'); if (cf) cf.onchange = pickCover;
      var ai = $('#beAiCover'); if (ai) ai.onclick = function () {
        var t = reader.book.title; if (!closeBookEdit()) return; closePage(); fillAsk('给《' + t + '》重新画一张封面，风格是：');
      };
      var to = $('#beToChapters'); if (to) to.onclick = function () {
        if (isBookEditDirty() && !confirm('有未保存的修改，确定放弃吗？')) return;
        clearCoverPending(true); beTocKw = ''; beMode = 'chapters'; renderBookEdit();
      };
      snapshotBookEdit();
    } else {
      renderBeChapterRows();
      var si = $('#beTocSearch');
      if (si) si.addEventListener('input', function () { beTocKw = si.value || ''; beLimit = 150; renderBeChapterRows(); });
      var more = $('#beMore'); if (more) more.onclick = function () { beLimit += 150; renderBeChapterRows(); };
      var back = $('#beToInfo'); if (back) back.onclick = function () { beMode = 'info'; renderBookEdit(); };
      var hist = $('#beToHistory'); if (hist) hist.onclick = function () {
        var t = reader.book.title; closeChapterEdit(true); closeBookEdit(true); closePage();
        fillAsk('列出《' + t + '》的历史版本，我想回滚到之前的版本。');
      };
      snapshotBookEdit();
    }
  }
  function renderBeChapterRows() {
    var b = reader.book; if (!b) return;
    var host = $('#beChapterList'); if (!host) return;
    var kw = (beTocKw || '').trim(), low = kw.toLowerCase();
    var all = [];
    for (var i = 0; i < b.toc.length; i++) { if (!kw || String(b.toc[i].t || '').toLowerCase().indexOf(low) >= 0) all.push(i); }
    var end = Math.min(all.length, beLimit), rows = '';
    for (var k = 0; k < end; k++) {
      var idx = all[k];
      rows += '<div class="lch-row" data-row="' + idx + '"><span class="drag-handle" aria-hidden="true" title="拖动排序">☰</span><div class="lch-main" data-ce="' + idx + '"><div class="lch-title">' + (idx + 1) + '. ' + (kw ? hlMatch(b.toc[idx].t, kw) : esc(b.toc[idx].t)) + '</div><div class="lch-sub">点这里改标题 / 正文 / 插图</div></div>' +
        '<button class="lch-cache" type="button" data-mv="up" data-i="' + idx + '"' + (idx === 0 ? ' disabled' : '') + '>↑</button>' +
        '<button class="lch-cache" type="button" data-mv="down" data-i="' + idx + '"' + (idx === b.toc.length - 1 || !b.toc.length ? ' disabled' : '') + '>↓</button></div>';
    }
    host.innerHTML = rows || ('<div class="empty toc-empty">' + (b.toc.length ? '没有找到匹配的章节' : '还没有章节') + '</div>');
    var more = $('#beMore');
    if (more) {
      if (all.length > end) { more.hidden = false; more.textContent = '显示更多章节（还有 ' + (all.length - end) + ' 节）'; }
      else more.hidden = true;
    }
    var head = $('#beChCount'); if (head) head.textContent = kw ? ('匹配 ' + all.length + ' / ' + b.toc.length + ' 节') : ('章节 · 共 ' + b.toc.length + ' 节');
    $$('#beChapterList [data-ce]').forEach(function (el) { el.onclick = function () { var rw = el.closest('[data-row]'); if (rw && rw.dataset.dragged) return; openChapterEdit(parseInt(el.getAttribute('data-ce'), 10)); }; });
    bindChapterDrag();
    $$('#beChapterList [data-mv]').forEach(function (btn) { btn.onclick = function () { moveChapter(parseInt(btn.getAttribute('data-i'), 10), btn.getAttribute('data-mv') === 'up' ? -1 : 1); }; });
  }
  async function saveBookInfo() {
    var b = reader.book; if (!b || beSaving) return;
    var cur = captureBookInfo(), coverFile = beCoverPending;
    var infoDirty = !beSnap || cur.name !== beSnap.name || cur.author !== beSnap.author || cur.chips !== beSnap.chips || cur.desc !== beSnap.desc;
    if (!infoDirty && !coverFile) { closeBookEdit(true); return; }
    var btn = $('#beSave'); beSaving = true; setBtnBusy(btn, true, '保存中…');
    try {
      if (infoDirty || !beSnap) {
        var chips = (cur.chips || '').split(/[,，]/).map(function (x) { return x.trim(); }).filter(function (x) { return x.length; });
        var d = await postMsg('eve/v1/web/book/edit', { slug: b.slug, title: cur.name.trim(), author: cur.author.trim(), desc: cur.desc, chips: chips });
        if (!d || d.__error || d.ok === false) { toast(errText(d && d.error, '保存没成功，请再试一次')); return; }
      }
      if (coverFile) {
        var ok = await uploadCover(coverFile);
        if (!ok) return;
      }
      beSnap = captureBookInfo(); beCoverPending = null;
      beSaving = false; setBtnBusy(btn, false);
      afterBookEdit(coverFile && !infoDirty ? '封面已更新' : '已保存');
    } catch (err) {
      toast('保存没成功，请检查网络后再试');
    } finally {
      beSaving = false; setBtnBusy(btn, false);
    }
  }
  async function pickCover(e) {
    var f = e.target && e.target.files && e.target.files[0];
    if (!f || !reader.book) return;
    var tip = $('#beCoverTip'); if (tip) tip.textContent = '正在处理图片…';
    var out = f;
    try { out = await compressImage(f, 1600, 0.85, 300 * 1024); } catch (err) { out = f; }
    if (!reader.book || !$('#bookEditSheet').classList.contains('on')) return;
    clearCoverPending(true);
    beCoverPending = out; beCoverUrl = '';
    try { beCoverUrl = URL.createObjectURL(out); } catch (err) { beCoverUrl = ''; }
    var art = $('#beCoverArt');
    if (art && beCoverUrl) art.innerHTML = '<img src="' + esc(beCoverUrl) + '" alt="新封面预览">';
    var tip2 = $('#beCoverTip'); if (tip2) tip2.textContent = '已选择新封面，点「保存」生效';
    if (e.target) e.target.value = '';
  }
  async function uploadCover(file) {
    var f = file; if (!f || !reader.book) return false;
    var fd = new FormData(); fd.append('slug', reader.book.slug); fd.append('kind', 'cover'); fd.append('file', f, f.name || 'cover.jpg');
    try {
      var r = await fetch('eve/v1/web/book/art', { method: 'POST', body: fd }); var d = await r.json();
      if (!r.ok || d.error) { toast(errText(d.error, '封面没保存成功，请再试一次')); return false; }
      return true;
    } catch (err) { toast('封面没保存成功，请检查网络后再试'); return false; }
  }
  async function moveChapterTo(from, to) {
    var b = reader.book; if (!b) return; if (to < 0 || to >= b.toc.length || to === from) return;
    var d = await postMsg('eve/v1/web/book/edit', { slug: b.slug, moveChapter: { from: from, to: to } });
    if (!d || d.__error || d.ok === false) { toast(errText(d && d.error, '顺序没调好，请再试一次')); return; }
    await reloadBookToc(); beMode = 'chapters'; renderBookEdit(); toast('顺序已调整'); haptic(8);
  }
  function moveChapter(i, dir) { moveChapterTo(i, i + dir); }
  var chDrag = null, chHint = null;
  function ensureChHint() { if (!chHint) { chHint = document.createElement('div'); chHint.className = 'drag-hint'; document.body.appendChild(chHint); } return chHint; }
  function hideChHint() { if (chHint) chHint.classList.remove('on'); }
  function bindChapterDrag() {
    $$('#beBody [data-row]').forEach(function (row) {
      var idx = parseInt(row.getAttribute('data-row'), 10);
      var handle = row.querySelector('.drag-handle');
      row.addEventListener('pointerdown', function (ev) {
        if (ev.target.closest('button')) return;
        var isHandle = !!(handle && (ev.target === handle || handle.contains(ev.target)));
        if (isHandle) ev.preventDefault();
        var timer = setTimeout(function () {
          chDrag = { from: idx, to: idx, rows: $$('#beBody [data-row]'), row: row };
          row.classList.add('dragging'); haptic(16); var h0 = ensureChHint(); h0.textContent = '第 ' + (idx + 1) + ' 章 → 第 ' + (idx + 1) + ' 位'; h0.classList.add('on');
        }, isHandle ? 60 : 520);
        var sx = ev.clientX, sy = ev.clientY;
        function clearTimer() { if (timer) { clearTimeout(timer); timer = null; } }
        function onMove(e2) {
          if (!chDrag) { if (!isHandle && (Math.abs(e2.clientX - sx) > 10 || Math.abs(e2.clientY - sy) > 10)) clearTimer(); return; }
          e2.preventDefault();
          var el = document.elementFromPoint(e2.clientX, e2.clientY);
          var tr = el && el.closest ? el.closest('#beBody [data-row]') : null;
          if (tr) {
            var to = parseInt(tr.getAttribute('data-row'), 10);
            chDrag.to = to;
            chDrag.rows.forEach(function (r) { r.classList.toggle('drop-target', r === tr && to !== chDrag.from); });
            var hm = ensureChHint(); hm.textContent = '第 ' + (chDrag.from + 1) + ' 章 → 第 ' + (to + 1) + ' 位' + (to === chDrag.from ? '（原位）' : ''); hm.classList.add('on');
          }
        }
        function onUp() {
          clearTimer();
          document.removeEventListener('pointermove', onMove);
          document.removeEventListener('pointerup', onUp);
          document.removeEventListener('pointercancel', onUp);
          if (!chDrag) { hideChHint(); return; }
          var st = chDrag; chDrag = null; hideChHint();
          st.rows.forEach(function (r) { r.classList.remove('dragging', 'drop-target'); });
          st.row.dataset.dragged = '1';
          setTimeout(function () { try { delete st.row.dataset.dragged; } catch (e) { st.row.removeAttribute('data-dragged'); } }, 450);
          if (st.to !== st.from) { haptic(10); moveChapterTo(st.from, st.to); }
        }
        document.addEventListener('pointermove', onMove, { passive: false });
        document.addEventListener('pointerup', onUp);
        document.addEventListener('pointercancel', onUp);
      });
    });
  }
  function openChapterEdit(i) {
    if (!reader.book || !reader.book.toc || !reader.book.toc[i]) return;
    ceIndex = i; ceSaving = false; ceImgBusy = false;
    setBtnBusy($('#ceSave'), false);
    $('#ceTitle').value = reader.book.toc[i].t || ''; $('#ceText').value = ''; $('#ceText').placeholder = '正在加载正文…'; $('#ceImgInfo').textContent = '';
    $('#ceBackdrop').classList.add('on'); $('#chapterEditSheet').classList.add('on');
    ceSnap = { title: valOf('#ceTitle'), text: '' };
    fetch('eve/v1/web/chapter?slug=' + encodeURIComponent(reader.book.slug) + '&i=' + i).then(function (r) { return r.json(); }).then(function (ch) {
      if (ceIndex !== i || !$('#chapterEditSheet').classList.contains('on')) return;
      var text = (ch.paragraphs || []).join('\n');
      $('#ceText').value = text; $('#ceText').placeholder = '每段一行'; $('#ceImgInfo').textContent = ch.imageUrl ? '已有插图（可换）' : '暂无插图';
      if (ceSnap) ceSnap.text = text; // 正文加载完成才算初始值；标题保留打开时的快照，避免覆盖加载期间的修改
      var inp = $('#ceImgFile'); if (inp) inp.value = '';
    }).catch(function () { if (ceIndex === i) $('#ceText').placeholder = '正文加载失败，关掉重试'; });
  }
  function closeChapterEdit(force) {
    if (!force) {
      var box = $('#chapterEditSheet');
      if (box && box.classList.contains('on') && ceSnap) {
        var c = { title: valOf('#ceTitle'), text: valOf('#ceText') };
        if ((c.title !== ceSnap.title || c.text !== ceSnap.text || ceImgBusy) && !confirm('有未保存的修改，确定放弃吗？')) return false;
      }
    }
    ceSnap = null; ceSaving = false; ceImgBusy = false;
    $('#chapterEditSheet').classList.remove('on'); $('#ceBackdrop').classList.remove('on');
    return true;
  }
  async function saveChapterEdit() {
    var b = reader.book; if (!b || ceIndex < 0 || ceSaving) return;
    var btn = $('#ceSave'); ceSaving = true; setBtnBusy(btn, true, '保存中…');
    try {
      var title = $('#ceTitle').value.trim();
      var d = await postMsg('eve/v1/web/book/edit', { slug: b.slug, chapter: { index: ceIndex, title: title, replaceText: $('#ceText').value } });
      if (!d || d.__error || d.ok === false) { toast(errText(d && d.error, '保存没成功，请再试一次')); return; }
      await reloadBookToc();
      ceSnap = { title: valOf('#ceTitle'), text: valOf('#ceText') };
      ceSaving = false; setBtnBusy(btn, false);
      closeChapterEdit(true); beMode = 'chapters'; renderBookEdit(); toast('章节已保存');
    } catch (err) {
      toast('保存没成功，请检查网络后再试');
    } finally {
      ceSaving = false; setBtnBusy(btn, false);
    }
  }
  async function uploadChapterImg(e) {
    var inp = e.target, f = inp && inp.files && inp.files[0]; if (!f || ceIndex < 0 || !reader.book) return;
    var idx = ceIndex, info = $('#ceImgInfo');
    ceImgBusy = true; if (info) info.textContent = '正在处理图片…';
    try {
      var out = f;
      try { out = await compressImage(f, 1600, 0.85, 300 * 1024); } catch (err2) { out = f; }
      var fd = new FormData(); fd.append('slug', reader.book.slug); fd.append('kind', 'illustration'); fd.append('index', String(idx)); fd.append('file', out, out.name || 'illustration.jpg');
      var r = await fetch('eve/v1/web/book/art', { method: 'POST', body: fd }); var d = await r.json();
      if (!r.ok || d.error) { toast(errText(d.error, '插图没保存成功，请再试一次')); if (info && ceIndex === idx) info.textContent = '上传失败，可重新选图'; return; }
      await reloadBookToc();
      var info2 = $('#ceImgInfo'); if (info2 && ceIndex === idx) info2.textContent = '插图已更新';
      toast('插图已更新');
    } catch (err) {
      toast('插图没保存成功，请检查网络后再试');
      if (info && ceIndex === idx) info.textContent = '上传失败，可重新选图';
    } finally {
      ceImgBusy = false; if (inp) inp.value = '';
    }
  }
  $('#beClose').addEventListener('click', function () { closeBookEdit(); });
  $('#beBackdrop').addEventListener('click', function () { closeBookEdit(); });
  $('#beSave').addEventListener('click', saveBookInfo);
  $('#ceClose').addEventListener('click', function () { if (closeChapterEdit()) renderBookEdit(); });
  $('#ceBackdrop').addEventListener('click', function () { if (closeChapterEdit()) renderBookEdit(); });
  $('#ceSave').addEventListener('click', saveChapterEdit);
  $('#ceImgFile').addEventListener('change', uploadChapterImg);

  /* ---------- 听书（沿用 books-tts 后端：/books/api） ---------- */
  var TTS_API = '/books/api';
  var tts = { active: false, chunks: 0, idx: 0, playing: false, loading: false, bookSlug: '', ch: '', title: '', index: -1, mode: 'single', cast: null, preferCast: localStorage.getItem('shudan.cast') !== '0', voice: localStorage.getItem('shudan.voice') || 'zh_female_vv_uranus_bigtts', rate: parseFloat(localStorage.getItem('shudan.rate') || '1') || 1, voices: null, audio: null, bar: null };
  function ensureVoices(cb) { if (tts.voices) { cb && cb(); return; } fetch(TTS_API + '/voices').then(function (r) { return r.json(); }).then(function (d) { tts.voices = d.voices || []; cb && cb(); }).catch(function () { cb && cb(); }); }
  function fmtCh(f) { return (f || '').replace(/\.html?$/, ''); }
  function stopTTS() {
    if (tts.audio) { try { tts.audio.pause(); tts.audio.removeAttribute('src'); tts.audio.load(); } catch (e) { } tts.audio = null; }
    tts.active = false; tts.playing = false; tts.loading = false; tts.chunks = 0; tts.idx = 0;
    if (tts.bar) { try { tts.bar.remove(); } catch (e) { } tts.bar = null; }
    pageView.classList.remove('ttsing');
  }
  function ttsRenderBar() {
    if (!tts.bar) { tts.bar = document.createElement('div'); tts.bar.className = 'ttsbar'; pageBody.appendChild(tts.bar); }
    pageView.classList.add('ttsing');
    var rateTxt = String(tts.rate).replace(/0+$/, '').replace(/\.$/, '') + '×';
    tts.bar.innerHTML = '<button id="ttsPrev" aria-label="上一段">‹</button>' +
      '<button id="ttsPlay" class="play" aria-label="播放或暂停">' + (tts.loading ? '…' : (tts.playing ? '❚❚' : '▶')) + '</button>' +
      '<button id="ttsNext" aria-label="下一段">›</button>' +
      '<div class="tts-info"><b>' + (tts.loading ? '正在准备语音…' : '听书' + (tts.mode === 'cast' ? ' · 多角色' : '') + ' · 第 ' + (tts.idx + 1) + ' / ' + tts.chunks + ' 段') + '</b><small>' + esc(tts.title || '') + '</small></div>' +
      '<button class="vbtn" id="ttsPick">选章</button>' +
      '<button class="rbtn" id="ttsRate">' + rateTxt + '</button>' +
      '<button id="ttsClose" aria-label="关闭">✕</button>';
    $('#ttsPlay').onclick = function () { ttsToggle(); };
    $('#ttsPrev').onclick = function () { if (tts.idx > 0) { tts.idx--; ttsPlaySeg(); } };
    $('#ttsNext').onclick = function () { if (tts.idx < tts.chunks - 1) { tts.idx++; ttsPlaySeg(); } };
    $('#ttsClose').onclick = function () { stopTTS(); };
    $('#ttsRate').onclick = function () {
      var rates = [1, 1.25, 1.5, 2]; tts.rate = rates[(rates.indexOf(tts.rate) + 1) % rates.length] || 1;
      try { localStorage.setItem('shudan.rate', String(tts.rate)); } catch (e) { }
      if (tts.audio) tts.audio.playbackRate = tts.rate;
      ttsRenderBar();
    };
    $('#ttsPick').onclick = function () { openListenSheet(); };
  }
  function ttsSegUrl() {
    if (tts.mode === 'cast') return TTS_API + '/cast-seg?book=' + encodeURIComponent(tts.bookSlug) + '&ch=' + encodeURIComponent(tts.ch) + '&i=' + tts.idx;
    return TTS_API + '/seg?book=' + encodeURIComponent(tts.bookSlug) + '&ch=' + encodeURIComponent(tts.ch) + '&voice=' + encodeURIComponent(tts.voice) + '&i=' + tts.idx;
  }
  function ttsPlaySeg() {
    if (!tts.active) return;
    if (!tts.audio) {
      tts.audio = new Audio(); tts.audio.preload = 'auto';
      tts.audio.addEventListener('ended', function () {
        if (!tts.active) return;
        if (tts.idx < tts.chunks - 1) { tts.idx++; ttsPlaySeg(); }
        else { tts.playing = false; tts.loading = true; ttsRenderBar(); toast('本章听完啦'); }
      });
      tts.audio.addEventListener('playing', function () { tts.playing = true; tts.loading = false; ttsRenderBar(); });
      tts.audio.addEventListener('pause', function () { if (tts.active && tts.playing) { tts.playing = false; ttsRenderBar(); } });
      tts.audio.addEventListener('error', function () {
        if (!tts.active) return;
        if (tts.mode === 'cast' && !tts.castFallbackDone) {
          tts.castFallbackDone = true; var idx = tts.index;
          toast('这一章的多角色朗读暂时用不了，已换成普通朗读');
          stopTTS(); startTTS(idx, true); return;
        }
        tts.loading = false; tts.playing = false; ttsRenderBar(); toast('语音加载失败，点 ▶ 重试');
      });
    }
    try { tts.audio.pause(); } catch (e) { }
    tts.audio.src = ttsSegUrl(); tts.audio.playbackRate = tts.rate;
    tts.loading = true; tts.playing = false; ttsRenderBar();
    var pr = tts.audio.play();
    if (pr && pr.catch) pr.catch(function () { tts.loading = false; tts.playing = false; ttsRenderBar(); });
  }
  function ttsToggle() {
    if (!tts.audio) return;
    if (tts.playing) { tts.audio.pause(); tts.playing = false; ttsRenderBar(); return; }
    tts.loading = true; ttsRenderBar();
    try { tts.audio.playbackRate = tts.rate; } catch (e) { }
    var pr = tts.audio.play();
    if (pr && pr.catch) pr.catch(function () { tts.loading = false; tts.playing = false; ttsRenderBar(); });
  }
  function castPlayable(cast) { return !!(cast && cast.segments && cast.segments.length && cast.segments.every(function (x) { return x && typeof x.text === 'string' && x.text.trim().length > 0; })); }
  async function startTTS(idx, forceSingle) {
    if (!reader.book) return;
    var i = (typeof idx === 'number' && idx >= 0) ? idx : (reader.index >= 0 ? reader.index : 0);
    var toc = reader.book.toc && reader.book.toc[i]; if (!toc) return;
    stopTTS();
    tts.index = i; tts.bookSlug = reader.book.slug; tts.ch = fmtCh(toc.f); tts.title = toc.t || ('第 ' + (i + 1) + ' 节');
    tts.mode = 'single'; tts.cast = null; tts.castFallbackDone = false;
    tts.active = true; ensureVoices(); tts.chunks = 1; tts.idx = 0; tts.loading = true; ttsRenderBar();
    try {
      if (tts.preferCast && !forceSingle) {
        try {
          var cr = await fetch(TTS_API + '/cast?book=' + encodeURIComponent(tts.bookSlug) + '&ch=' + encodeURIComponent(tts.ch));
          if (!tts.active) return;
          if (cr.ok) {
            var cast = await cr.json();
            if (castPlayable(cast)) {
              tts.mode = 'cast'; tts.cast = cast; tts.chunks = cast.segments.length; tts.loading = true; ttsRenderBar(); ttsPlaySeg(); return;
            }
          }
        } catch (e) { /* fall back to single voice */ }
      }
      if (!tts.active) return;
      var r = await fetch(TTS_API + '/meta?book=' + encodeURIComponent(tts.bookSlug) + '&ch=' + encodeURIComponent(tts.ch) + '&voice=' + encodeURIComponent(tts.voice));
      var m = await r.json();
      if (!r.ok || m.error) throw new Error(m.error || ('HTTP ' + r.status));
      if (!tts.active) return;
      tts.chunks = (m.chunks && m.chunks.length) || 0;
      if (!tts.chunks) throw new Error('本章没有可朗读的内容');
      ttsPlaySeg();
      autoPrefetchNext(i);
    } catch (e) { if (tts.active) { toast('听书没准备好：' + errText(e.message, '请稍后再试')); stopTTS(); } }
  }

  /* ---------- 听书设置：选音色 / 选章节 / 提前生成（缓存）音频 ---------- */
  var listenCache = {}, listenLimit = 60, listenStart = 0, listenJob = null, listenJobTimer = null, autoPrefetched = {};
  function chOfToc(toc) { return fmtCh(toc.f); }
  function openListenSheet() {
    if (!reader.book) return;
    listenLimit = 60;
    listenStart = Math.max(0, ((tts.active && tts.index >= 0) ? tts.index : (reader.index >= 0 ? reader.index : 0)) - 5);
    $('#listenSheet').classList.add('on'); $('#listenBackdrop').classList.add('on');
    ensureVoices(function () { renderVoiceChips(); });
    renderListenChapters();
    refreshListenCache();
  }
  function closeListenSheet() { $('#listenSheet').classList.remove('on'); $('#listenBackdrop').classList.remove('on'); if (listenJobTimer) { clearTimeout(listenJobTimer); listenJobTimer = null; } }
  function refreshListenCache() {
    if (!reader.book) return;
    fetch('eve/v1/web/tts/cache?slug=' + encodeURIComponent(reader.book.slug) + '&voice=' + encodeURIComponent(tts.voice))
      .then(function (r) { return r.json(); }).then(function (d) { listenCache = d.chapters || {}; renderListenChapters(); }).catch(function () { });
  }
  function renderVoiceChips() {
    var host = $('#voiceChips'); if (!host) return;
    var vs = tts.voices || [];
    host.innerHTML = vs.map(function (v) { return '<button data-v="' + esc(v.id) + '" class="' + (v.id === tts.voice ? 'on' : '') + '">' + esc(v.label) + '</button>'; }).join('');
    $$('#voiceChips button').forEach(function (b) {
      b.onclick = function () {
        tts.voice = b.getAttribute('data-v');
        try { localStorage.setItem('shudan.voice', tts.voice); } catch (e) { }
        renderVoiceChips(); listenCache = {}; renderListenChapters(); refreshListenCache();
      };
    });
  }
  function renderListenChapters() {
    var host = $('#listenChapters'); if (!host || !reader.book) return;
    var b = reader.book; var job = listenJob;
    if (!b.toc || !b.toc.length) {
      host.innerHTML = '<div class="empty listen-empty"><div class="empty-title">还没有可听的章节</div><span class="empty-desc">这本书暂时没有章节内容，可以先回详情页看看。</span><div class="empty-actions"><button class="linkbtn pill" type="button" id="listenEmptyClose">关闭面板</button></div></div>';
      var ec = $('#listenEmptyClose'); if (ec) ec.onclick = closeListenSheet;
      return;
    }
    var rows = '';
    var end = Math.min(b.toc.length, listenStart + listenLimit);
    for (var i = listenStart; i < end; i++) {
      var ch = chOfToc(b.toc[i]); var c = listenCache[ch];
      var sub = c ? ('已生成 ' + c.files + ' 段 · ' + (c.bytes / 1048576).toFixed(1) + ' MB') : '还没生成';
      var busy = false, cls = '', btnTxt = '提前生成';
      if (job) {
        var jc = null; for (var j = 0; j < job.chapters.length; j++) if (job.chapters[j].i === i) { jc = job.chapters[j]; break; }
        if (jc) {
          if (jc.state === 'running') { busy = true; btnTxt = '生成中'; sub = '正在生成 ' + jc.done + ' / ' + (jc.chunks || '…') + ' 段'; }
          else if (jc.state === 'pending') { busy = true; btnTxt = '排队中'; sub = '等待生成…'; }
          else if (jc.state === 'done') { sub = '已生成 ' + jc.done + ' 段 ✓'; cls = ' done'; btnTxt = '已完成'; }
          else if (jc.state === 'error') { sub = '生成失败：' + errText(jc.error, '请稍后重试'); }
        }
      }
      rows += '<div class="lch-row"><div class="lch-main" data-play="' + i + '"><div class="lch-title' + (i === (tts.active ? tts.index : reader.index) ? ' cur' : '') + '">' + (i + 1) + '. ' + esc(b.toc[i].t) + '</div><div class="lch-sub">' + esc(sub) + '</div></div>' +
        '<button class="lch-cache' + cls + '" data-cache="' + i + '"' + (busy ? ' disabled' : '') + '>' + btnTxt + '</button></div>';
    }
    if (end < b.toc.length) rows += '<div class="toc-more"><button class="linkbtn" id="listenMore">显示更多章节（还有 ' + (b.toc.length - end) + ' 节）</button></div>';
    var guide = '', gIdx = reader.index >= 0 ? reader.index : 0;
    if (!tts.active) {
      guide = reader.index >= 0
        ? '<div class="listen-guide"><span>还没开始听：点下面任意一章，或</span><button class="linkbtn pill" type="button" id="listenStartFirst">从第 ' + (gIdx + 1) + ' 节开始听</button></div>'
        : '<div class="listen-guide"><span>还没选章节：点下面任意一章开始听，或</span><button class="linkbtn pill" type="button" id="listenStartFirst">从第 1 节开始听</button></div>';
    }
    host.innerHTML = guide + '<div class="group">' + rows + '</div>';
    var sf = $('#listenStartFirst'); if (sf) sf.onclick = function () { closeListenSheet(); startTTS(gIdx); };
    var more = $('#listenMore'); if (more) more.onclick = function () { listenLimit += 60; renderListenChapters(); };
    $$('#listenChapters [data-play]').forEach(function (el) { el.onclick = function () { var i = parseInt(el.getAttribute('data-play'), 10); closeListenSheet(); startTTS(i); }; });
    $$('#listenChapters [data-cache]').forEach(function (el) { el.onclick = function () { var i = parseInt(el.getAttribute('data-cache'), 10); prefetchChapters([i], false); }; });
  }
  async function prefetchChapters(indices, silent) {
    if (!reader.book) return;
    try {
      var r = await fetch('eve/v1/web/tts/prefetch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slug: reader.book.slug, chapters: indices, voice: tts.voice }) });
      var d = await r.json();
      if (d.error || !d.job) { if (!silent) toast('提前生成失败：' + errText(d.error, '请稍后再试')); return; }
      listenJob = d.job;
      if (!silent) { renderListenChapters(); pollListenJob(d.job.id, true); }
    } catch (e) { if (!silent) toast('提前生成失败，请检查网络后再试'); }
  }
  function pollListenJob(id, notify) {
    if (listenJobTimer) clearTimeout(listenJobTimer);
    listenJobTimer = setTimeout(function () {
      fetch('eve/v1/web/tts/job/' + encodeURIComponent(id)).then(function (r) { return r.json(); }).then(function (j) {
        if (j.error) return;
        listenJob = j;
        if ($('#listenSheet').classList.contains('on')) renderListenChapters();
        if (j.state === 'running') { pollListenJob(id, notify); return; }
        listenJobTimer = null;
        refreshListenCache();
        if (notify) { var okCh = (j.chapters || []).filter(function (c) { return c.state === 'done'; }).length; var bad = (j.chapters || []).filter(function (c) { return c.state === 'error'; }).length; toast('音频生成完成：' + okCh + ' 章' + (bad ? '，失败 ' + bad + ' 章' : '')); }
      }).catch(function () { pollListenJob(id, notify); });
    }, 1800);
  }
  function autoPrefetchNext(i) {
    if (!tts.active || tts.mode !== 'single' || !reader.book) return;
    var n = i + 1; if (n >= reader.book.toc.length) return;
    var key = reader.book.slug + ':' + tts.voice + ':' + n; if (autoPrefetched[key]) return; autoPrefetched[key] = 1;
    prefetchChapters([n], true);
  }
  $('#listenClose').addEventListener('click', closeListenSheet);
  $('#listenBackdrop').addEventListener('click', closeListenSheet);

  /* ================= 书源 ================= */
  var sites = { list: [], loaded: false };
  function loadSites() {
    fetch('eve/v1/web/sites').then(function (r) { return r.json(); }).then(function (d) {
      sites.list = d.sites || []; sites.loaded = true; renderSites();
      if (!sites.list.length) { $('#siteEmpty').hidden = false; } else { $('#siteEmpty').hidden = true; }
    }).catch(function () { $('#siteEmpty').hidden = true; $('#siteList').innerHTML = '<div class="empty"><div class="empty-title">书源没加载出来</div><span class="empty-desc">请检查网络后再试</span><div class="empty-actions"><button class="linkbtn pill" type="button" data-retry-sites="1">重新加载</button></div></div>'; });
  }
  function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return u; } }
  function noteHtml(note) {
    var lines = String(note || '').split(/\n+/).filter(function (x) { return x.trim(); });
    var h = '<div class="site-note">';
    for (var i = 0; i < lines.length; i++) {
      var ln = lines[i].trim();
      var m = ln.match(/^(定位|藏书|反爬|收费|适合|访问|状态|补注|注意)[：:]\s*(.*)$/);
      if (m) h += '<div class="nl"><span class="nl-k">' + esc(m[1]) + '</span><span class="nl-v">' + esc(m[2]) + '</span></div>';
      else h += '<div class="nl">' + esc(ln) + '</div>';
    }
    return h + '</div>';
  }
  var siteRoleFilter = 'all';
  function renderSites() {
    var kw = ($('#siteSearch').value || '').trim().toLowerCase();
    var arr = sites.list.filter(function (s) {
      if (siteRoleFilter !== 'all' && (s.role || 'library') !== siteRoleFilter) return false;
      return true;
    });
    arr = arr.filter(function (s) {
      return !kw || (s.name + ' ' + (s.type || '') + ' ' + (s.note || '') + ' ' + (s.priorityNote || '') + ' ' + (s.tags || []).join(' ') + ' ' + s.url).toLowerCase().indexOf(kw) >= 0;
    });
    // 按优先级排序（priority 1 最高，未评估的排最后）
    arr = arr.slice().sort(function (a, b) {
      var pa = typeof a.priority === 'number' ? a.priority : 1e9, pb = typeof b.priority === 'number' ? b.priority : 1e9;
      if (pa !== pb) return pa - pb;
      return (b.priorityScore || 0) - (a.priorityScore || 0);
    });
    $('#siteCount').textContent = (kw ? '找到 ' + arr.length + ' 个书源' : '共 ' + sites.list.length + ' 个书源');
    $('#siteEmpty').hidden = arr.length > 0 || sites.list.length === 0;
    if (sites.list.length === 0) { $('#siteList').innerHTML = ''; return; }
    if (!arr.length) { $('#siteList').innerHTML = '<div class="empty"><div class="empty-title">没有找到匹配的书源</div><span class="empty-desc">换个关键词试试</span><div class="empty-actions"><button class="linkbtn pill" type="button" data-clear-sites="1">清空搜索</button></div></div>'; return; }
    var roleDefs = [['all', '全部'], ['library', '藏书站'], ['discussion', '讨论社区'], ['hybrid', '综合论坛']];
    var roleTabs = '<div class="site-roles">';
    for (var ri = 0; ri < roleDefs.length; ri++) {
      var rk = roleDefs[ri][0], rn = 0;
      for (var q = 0; q < sites.list.length; q++) { if (rk === 'all' || (sites.list[q].role || 'library') === rk) rn++; }
      roleTabs += '<button type="button" class="site-role-chip' + (siteRoleFilter === rk ? ' on' : '') + '" data-role="' + rk + '">' + roleDefs[ri][1] + ' ' + rn + '</button>';
    }
    roleTabs += '</div>';
    var h = roleTabs + '<div class="group">';
    for (var i = 0; i < arr.length; i++) {
      var s = arr[i];
      var tags = (s.tags || []).map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('');
      var sub = hostOf(s.url) + (s.type ? ' · ' + s.type : '');
      var hasPr = typeof s.priority === 'number';
      var tier = hasPr ? (s.priority <= 3 ? '首选' : s.priority <= 5 ? '优先' : s.priority <= 9 ? '备用' : '少用') : '未评估';
      var pcls = hasPr ? (s.priority <= 3 ? 'p0' : s.priority <= 5 ? 'p1' : s.priority <= 9 ? 'p2' : 'p3') : 'p3';
      var roleMap = { library: '藏书站', discussion: '讨论社区', hybrid: '综合论坛' };
      var roleCls = roleMap[s.role] ? s.role : 'library';
      var prioHtml = '<div class="site-prio"><span class="role-badge r-' + roleCls + '">' + roleMap[roleCls] + '</span><span class="prio-badge ' + pcls + '">' + (hasPr ? '#' + s.priority + ' ' + tier + ' · ' + (s.priorityScore || 0) + ' 分' : '未评估') + '</span>' +
        (typeof s.contentScore === 'number' ? '<span class="prio-meta">内容 ' + esc(s.contentScore) + ' · 可抓 ' + esc(s.crawlEase) + '</span>' : '') + '</div>' +
        (s.priorityNote ? '<div class="site-prio-note">' + esc(s.priorityNote) + '</div>' : '');
      h += '<div class="site-row" data-id="' + esc(s.id) + '" data-url="' + esc(s.url) + '">' +
        '<button class="del-badge" data-id="' + esc(s.id) + '" data-name="' + esc(s.name) + '" aria-label="删除">−</button>' +
        '<div class="site-icon">' + esc((s.name || '?').trim().charAt(0)) + '</div>' +
        '<div class="site-main">' +
        '<div class="site-name">' + esc(s.name) + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17L17 7M9 7h8v8"/></svg></div>' +
        '<div class="site-sub">' + esc(sub) + '</div>' +
        prioHtml +
        (s.note ? noteHtml(s.note) + '<button class="site-note-toggle" type="button">展开全部 ›</button>' : '') +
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
    if (e.target.closest('[data-clear-sites]')) { var ss = $('#siteSearch'); if (ss) { ss.value = ''; renderSites(); } return; }
    if (e.target.closest('[data-retry-sites]')) { loadSites(); return; }
    var del = e.target.closest('.del-badge');
    if (del) {
      e.stopPropagation();
      var id = del.getAttribute('data-id'), name = del.getAttribute('data-name');
      if (!confirm('删除书源「' + name + '」？')) return;
      fetch('eve/v1/web/sites/' + encodeURIComponent(id), { method: 'DELETE' }).then(function () { loadSites(); toast('已删除'); });
      return;
    }
    var rt = e.target.closest('[data-role]');
    if (rt) { e.stopPropagation(); siteRoleFilter = rt.getAttribute('data-role'); renderSites(); return; }
    var tog = e.target.closest('.site-note-toggle');
    if (tog) { e.stopPropagation(); var rr = tog.closest('.site-row'); if (rr) { rr.classList.toggle('note-open'); tog.textContent = rr.classList.contains('note-open') ? '收起 ‹' : '展开全部 ›'; } return; }
    var row = e.target.closest('.site-row'); if (!row) return;
    if (state.editing) {
      var sid = row.getAttribute('data-id');
      var st = sites.list.filter(function (x) { return x.id === sid; })[0];
      if (st) openSheet(st);
      return;
    }
    var url = row.getAttribute('data-url'); if (url) window.open(url, '_blank', 'noopener');
  });
  $('#btnEdit').addEventListener('click', function () {
    state.editing = !state.editing;
    $('#siteList').classList.toggle('editing', state.editing);
    $('#btnEdit').textContent = state.editing ? '完成' : '编辑';
    if (state.editing) toast('点某个书源可以修改；红色减号是删除');
  });

  /* 添加书源 Sheet */
  var backdrop = $('#backdrop'), sheet = $('#sheet');
  var editSiteId = null;
  function openSheet(site) {
    editSiteId = site ? site.id : null;
    backdrop.classList.add('on'); sheet.classList.add('on');
    var tt = $('#siteSheetTitle'); if (tt) tt.textContent = site ? '编辑书源' : '添加书源';
    $('#fName').value = site ? (site.name || '') : '';
    $('#fUrl').value = site ? (site.url || '') : '';
    $('#fType').value = site ? (site.type || '') : '';
    $('#fTags').value = site ? (site.tags || []).join(', ') : '';
    $('#fNote').value = site ? (site.note || '') : '';
    setTimeout(function () { try { $('#fName').focus(); } catch (e) { } }, 300);
  }
  function closeSheet() { backdrop.classList.remove('on'); sheet.classList.remove('on'); }
  $('#btnAdd').addEventListener('click', function () { openSheet(); });
  $('#emptyAdd').addEventListener('click', function () { openSheet(); });
  $('#sheetCancel').addEventListener('click', closeSheet);
  backdrop.addEventListener('click', closeSheet);
  $('#sheetSave').addEventListener('click', function () {
    var body = {
      name: $('#fName').value.trim(), url: $('#fUrl').value.trim(), type: $('#fType').value.trim(),
      tags: $('#fTags').value.trim(), note: $('#fNote').value.trim()
    };
    if (!body.url) { toast('网址要填'); $('#fUrl').focus(); return; }
    if (editSiteId) body.id = editSiteId;
    fetch('eve/v1/web/sites', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (d.error) { toast(errText(d.error, '保存没成功，请再试一次')); return; }
        closeSheet(); loadSites(); toast('已存到书源');
      }).catch(function () { toast('保存没成功，请检查网络后再试'); });
  });

  /* ================= 助手 ================= */
  var chat = { sid: null, msgs: [], base: 0, cursor: null, busy: false, pendingStatus: '' };
  try {
    var saved = JSON.parse(localStorage.getItem('shufang.agent.v4') || 'null');
    if (saved && Array.isArray(saved.msgs)) {
      chat.sid = saved.sid || null; chat.msgs = saved.msgs; chat.base = saved.base || 0; chat.cursor = (typeof saved.cursor === 'number') ? saved.cursor : null;
      chat.msgs.forEach(function (m) { if (m.pending) { m.pending = false; if (!m.content) m.content = '（上次回答没有完成，可以重新问一次）'; } });
    }
  } catch (e) { }
  function persistChat() {
    try { localStorage.setItem('shufang.agent.v4', JSON.stringify({ sid: chat.sid, msgs: chat.msgs.slice(-80), base: chat.base, cursor: chat.cursor })); } catch (e) { }
  }
  function quickPrompts() {
    var first = shelf.books && shelf.books[0];
    var t = first ? first.title : '';
    return [
      '帮我推荐一本适合现在看的书',
      t ? '《' + t + '》讲了什么？带章节出处' : '书架上哪本书值得先看？',
      t ? '帮我把《' + t + '》的封面换一张' : '我想给一本书改书名、换封面',
      t ? '把《' + t + '》置顶，再帮我整理下书架' : '帮我整理一下书架：把常看的书置顶'
    ];
  }
  function renderSuggest() {
    var arr = quickPrompts(), h = '';
    for (var i = 0; i < arr.length; i++) {
      h += '<button class="sugg" type="button" data-i="' + i + '">' + esc(arr[i]) + '</button>';
    }
    $('#suggest').innerHTML = h;
  }
  $('#suggest').addEventListener('click', function (e) {
    var b = e.target.closest('.sugg'); if (!b) return;
    var arr = quickPrompts(), p = arr[+b.getAttribute('data-i')];
    if (p) fillAsk(p);
  });

  function inlineFmt(s) {
    var codes = [];
    s = s.replace(/\u0060([^\u0060\n]+)\u0060/g, function (m, c) { codes.push('<code>' + c + '</code>'); return '\u0001' + (codes.length - 1) + '\u0001'; });
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    s = s.replace(/\[([^\]]+)\]\(((?:book|chapter|listen):\/\/[^)\s]+)\)/g, '<a href="$2" class="ailink">$1</a>');
    s = s.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>');
    s = s.replace(/\u0001(\d+)\u0001/g, function (m, i) { return codes[+i] != null ? codes[+i] : ''; });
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
      if (/^\s*\u0060{3,}\s*[A-Za-z0-9_+-]*\s*$/.test(ln)) {
        flushPara(); closeList();
        var lang = ln.replace(/^\s*\u0060{3,}\s*/, '').replace(/\s*$/, '');
        var code = [];
        for (i = i + 1; i < lines.length; i++) { if (/^\s*\u0060{3,}\s*$/.test(lines[i])) break; code.push(lines[i]); }
        out.push('<pre class="md-code"><code>' + (lang ? '<span class="md-lang">' + esc(lang) + '</span>' : '') + code.join('\n') + '</code></pre>');
        continue;
      }
      if (/^\s*\|.*\|\s*$/.test(ln) && i + 1 < lines.length && /^\s*\|[\s:\-|]+\|\s*$/.test(lines[i + 1])) {
        flushPara(); closeList();
        var rows = [ln, lines[i + 1]]; i += 2;
        while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) { rows.push(lines[i]); i++; }
        i--; out.push(renderTable(rows)); continue;
      }
      if ((m = ln.match(/^#{1,4}\s+(.*)$/))) { flushPara(); closeList(); out.push('<h3>' + inlineFmt(m[1]) + '</h3>'); continue; }
      if ((m = ln.match(/^\s*[-*•]\s+(.*)$/))) { flushPara(); if (list !== 'ul') { closeList(); out.push('<ul>'); list = 'ul'; } out.push('<li>' + inlineFmt(m[1]) + '</li>'); continue; }
      if ((m = ln.match(/^\s*\d+[.、)]\s*(.*)$/))) { flushPara(); if (list !== 'ol') { closeList(); out.push('<ol>'); list = 'ol'; } out.push('<li>' + inlineFmt(m[1]) + '</li>'); continue; }
      if (/^\s*([-*_])\1{2,}\s*$/.test(ln)) { flushPara(); closeList(); out.push('<hr>'); continue; }
      if ((m = ln.match(/^\s*&gt;\s?(.*)$/))) {
        flushPara(); closeList();
        var q = [m[1]];
        while (i + 1 < lines.length && (m = lines[i + 1].match(/^\s*&gt;\s?(.*)$/))) { q.push(m[1]); i++; }
        out.push('<blockquote>' + inlineFmt(q.join('<br>')) + '</blockquote>'); continue;
      }
      if (ln.trim() === '') { flushPara(); closeList(); continue; }
      closeList(); para.push(ln);
    }
    flushPara(); closeList();
    return out.join('');
  }
  function escRe(t) { var o = ''; for (var i = 0; i < t.length; i++) { var c = t.charAt(i); o += '\\^$.*+?()[]{}|'.indexOf(c) >= 0 ? ('\\' + c) : c; } return o; }
  var _titleRe = null, _titleSig = '';
  function titleRe() {
    var sig = shelf.books.map(function (b) { return b.slug + ':' + b.title; }).join('|');
    if (_titleRe !== undefined && sig === _titleSig) return _titleRe;
    var titles = shelf.books.map(function (b) { return b.title; }).filter(function (t) { return t && t.length >= 2; });
    titles.sort(function (a, b) { return b.length - a.length; });
    _titleSig = sig;
    _titleRe = titles.length ? new RegExp('(《\\s*(?:' + titles.map(escRe).join('|') + ')\\s*》|(?:' + titles.map(escRe).join('|') + '))', 'g') : null;
    return _titleRe;
  }
  function bookByTitleText(raw) {
    var t = String(raw).replace(/^《\s*/, '').replace(/\s*》$/, '').trim();
    for (var i = 0; i < shelf.books.length; i++) if (shelf.books[i].title === t) return shelf.books[i];
    return null;
  }
  // 把 AI 回复里提到的书架书名自动变成可点的 book:// 链接（已有的 <a> 内不重复处理）
  function linkifyBooks(html) {
    if (!html || !shelf.books.length) return html;
    var re = titleRe(); if (!re) return html;
    var parts = html.split(/(<[^>]+>)/), inA = 0;
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (p.charAt(0) === '<' && p.charAt(p.length - 1) === '>') {
        if (/^<a\b/i.test(p)) inA++;
        else if (/^<\/a>/i.test(p)) inA = Math.max(0, inA - 1);
        continue;
      }
      if (inA > 0 || !p) continue;
      parts[i] = p.replace(re, function (m) {
        var b = bookByTitleText(m); if (!b) return m;
        return '<a class="ailink" href="book://' + encodeURIComponent(b.slug) + '">' + m + '</a>';
      });
    }
    return parts.join('');
  }
  function capThink(t) { t = String(t || ''); return t.length > 3000 ? t.slice(0, 3000) + '…' : t; }
  function sumBrief(v, max) { var t = ''; try { if (v == null) t = ''; else if (typeof v === 'string') t = v; else t = JSON.stringify(v); } catch (e) { t = String(v); } t = String(t).replace(/\s+/g, ' ').trim(); return t.length > max ? t.slice(0, max) + '…' : t; }
  function fmtSec(ms) { if (ms == null) return ''; return ms < 1000 ? Math.round(ms) + 'ms' : (ms / 1000).toFixed(1) + 's'; }
  function thinkHtml(m, pending) {
    var t = capThink(m.think || '').trim();
    if (!t) return '';
    var tms = (m.thinkMs != null) ? fmtSec(m.thinkMs) : '';
    var label = pending ? (tms ? '思考过程 · ' + tms : '思考过程 · 进行中') : ('思考过程' + (tms ? ' · ' + tms : ''));
    return '<details class="think"><summary><span class="think-ic">✦</span><span class="think-label">' + label + '</span><span class="think-caret">▸</span></summary><div class="think-body">' + esc(t).replace(/\n/g, '<br>') + '</div></details>';
  }
  function actHtml(m, pending) {
    var tl = Array.isArray(m.timeline) ? m.timeline : [];
    var hasT = (m.thinkMs != null) || (m.durMs != null);
    if (!tl.length && !hasT) return '';
    var parts = [];
    if (m.thinkMs != null) parts.push('思考 ' + fmtSec(m.thinkMs));
    if (tl.length) parts.push(tl.length + ' 步');
    if (m.durMs != null && !pending) parts.push('总耗时 ' + fmtSec(m.durMs));
    var sum = '执行时间线' + (parts.length ? ' · ' + parts.join(' · ') : '');
    var body = '';
    for (var i = 0; i < tl.length; i++) {
      var it = tl[i];
      var nm = (typeof TOOL_LABELS !== 'undefined' && TOOL_LABELS[it.name]) ? String(TOOL_LABELS[it.name]).replace('…', '') : '处理';
      var detail = '';
      if (it.input) detail += '<div class="tl-kv"><span class="tl-k">参数</span><span class="tl-v">' + esc(it.input) + '</span></div>';
      if (it.output) detail += '<div class="tl-kv"><span class="tl-k">结果</span><span class="tl-v">' + esc(it.output) + '</span></div>';
      if (!detail) detail = '<div class="tl-kv"><span class="tl-k">说明</span><span class="tl-v">' + (it.ms == null ? '执行中…' : '（没有记录详情）') + '</span></div>';
      body += '<details class="tl-step"><summary class="tl-item"><span class="tl-dot' + (it.ok === false ? ' bad' : '') + '"></span><span class="tl-name">' + esc(nm) + '</span><span class="tl-ms">' + (it.ms != null ? fmtSec(it.ms) : '…') + '</span><span class="tl-caret">▸</span></summary><div class="tl-detail">' + detail + '</div></details>';
    }
    return '<details class="think act"><summary><span class="think-ic">⏱</span><span class="think-label">' + esc(sum) + '</span><span class="think-caret">▸</span></summary><div class="think-body tl-body">' + (body || '<div class="tl-item"><span class="tl-dot"></span><span class="tl-name">没有额外操作</span></div>') + '<div class="tl-tip">点任意一步可看详情</div></div></details>';
  }
  function argPreviewTail(raw) {
    var t = String(raw || '');
    try {
      t = t.replace(/\\u([0-9a-fA-F]{4})/g, function (_, h) { return String.fromCharCode(parseInt(h, 16)); })
           .replace(/\\n/g, '\n').replace(/\\t/g, ' ').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
    } catch (e) { }
    // 去掉 JSON 键名/结构噪音：只显示最近一段可读内容
    t = t.replace(/\{"slug":"[^"]*",?/g, '').replace(/"(addChapters|text|paragraphs|title|replaceText|appendText|content)":\s*/g, '\n').replace(/[\[\]{}]/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
    return t.length > 500 ? '…' + t.slice(-500) : t;
  }
  function msgHtml(m) {
    if (m.role === 'user') return '<div class="msg out"><div class="bubble">' + (m.ctx ? '<span class="ctx-tag">' + esc(m.ctx) + '</span>' : '') + esc(m.content).replace(/\n/g, '<br>') + '</div></div>';
    var th = thinkHtml(m, !!m.pending) + actHtml(m, !!m.pending);
    if (m.pending) {
      var etxt = (m.t0 && chat.busy) ? ' · 已 ' + Math.floor((Date.now() - m.t0) / 1000) + 's' : '';
      if (m.liveText) return '<div class="msg in">' + th + '<div class="bubble"><div class="live-txt">' + md(m.liveText + '▍') + '</div><div class="live-foot">' + esc(chat.pendingStatus || '正在回答…') + etxt + '</div></div></div>';
      if (m.writePreview) return '<div class="msg in">' + th + '<div class="bubble"><div class="write-preview"><div class="wp-head">' + esc(chat.pendingStatus || '正在写入内容…') + ' · 已 ' + (m.writePreview.chars || 0) + ' 字</div><div class="wp-body">' + esc(argPreviewTail(m.writePreview.raw)) + '<span class="wp-caret">▍</span></div></div><div class="live-foot">内容正在生成中' + etxt + '</div></div></div>';
      return '<div class="msg in">' + th + '<div class="bubble"><span class="typing"><span class="dots"><i></i><i></i><i></i></span>' + esc(chat.pendingStatus || '正在思考…') + etxt + '</span></div></div>';
    }
    var mi = chat.msgs.indexOf(m);
    var retryBtn = m.failed ? '<button class="retry-btn" type="button" data-retry="1">重试这条</button>' : '';
    var body = m.content ? linkifyBooks(md(m.content)) : '<span style="color:var(--label2)">这次没有返回内容，可以再问一次</span>';
    var expandBtn = '';
    if (m.content && m.content.length > 600) {
      var brief = linkifyBooks(md(m.content.slice(0, 300)));
      body = '<div class="md-fold' + (m.expanded ? ' expanded' : '') + '"><div class="md-brief">' + brief + '<span class="md-ellipsis">…</span></div><div class="md-full">' + body + '</div></div>';
      expandBtn = '<button class="expand-btn" type="button" data-expand="' + mi + '" aria-expanded="' + (m.expanded ? 'true' : 'false') + '">' + (m.expanded ? '收起' : '展开全文') + '</button>';
    }
    var copyBtn = m.content ? '<button class="copy-btn" type="button" data-copy="' + mi + '" aria-label="复制回答">复制</button>' : '';
    var tools = (retryBtn || expandBtn || copyBtn) ? '<div class="msg-tools">' + retryBtn + expandBtn + copyBtn + '</div>' : '';
    return '<div class="msg in">' + th + '<div class="bubble">' + body + tools + '</div></div>';
  }
  function renderChat() {
    var empty = chat.msgs.length === 0;
    $('#chatEmpty').style.display = empty ? '' : 'none';
    if (empty) { $('#msgs').innerHTML = ''; return; }
    var h = '';
    for (var i = 0; i < chat.msgs.length; i++) h += msgHtml(chat.msgs[i]);
    $('#msgs').innerHTML = h;
    $$('#msgs [data-retry]').forEach(function (btn) {
      btn.onclick = function () {
        var node = btn.closest('.msg'); if (!node) return;
        var idx = Array.prototype.indexOf.call($('#msgs').children, node);
        retryFailed(idx);
      };
    });
    if (typeof renderAi === 'function') renderAi();
  }
  function copyAnswerText(text, btn) {
    function ok() {
      toast('已复制');
      if (!btn) return;
      var old = btn.getAttribute('data-old') || btn.textContent;
      btn.setAttribute('data-old', old); btn.textContent = '已复制';
      setTimeout(function () { if (btn) btn.textContent = old; }, 1300);
    }
    function fail() { toast('复制失败，请长按文字手动复制'); }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(String(text == null ? '' : text)).then(ok, fail);
      else fail();
    } catch (e) { fail(); }
  }
  document.addEventListener('click', function (e) {
    if (!e.target || !e.target.closest) return;
    var ex = e.target.closest('[data-expand]');
    if (ex) {
      var i = parseInt(ex.getAttribute('data-expand'), 10);
      var m = chat.msgs[i]; if (!m) return;
      m.expanded = !m.expanded;
      var bub = ex.closest('.bubble'), fold = bub ? bub.querySelector('.md-fold') : null;
      if (fold) fold.classList.toggle('expanded', !!m.expanded);
      ex.textContent = m.expanded ? '收起' : '展开全文';
      ex.setAttribute('aria-expanded', m.expanded ? 'true' : 'false');
      persistChat();
      return;
    }
    var cp = e.target.closest('[data-copy]');
    if (cp) {
      var cm = chat.msgs[parseInt(cp.getAttribute('data-copy'), 10)];
      if (cm) copyAnswerText(cm.content || '', cp);
    }
  });
  function refreshOpenBookAfterAI() {
    if (!reader.book || pageView.hidden) return;
    var slug = reader.book.slug;
    fetch(bookUrl(slug)).then(function (r) { return r.json(); }).then(function (b) {
      if (!b || b.error || !reader.book || reader.book.slug !== slug) return;
      if (JSON.stringify(b) === JSON.stringify(reader.book)) return;
      try { freshUntil[slug] = Date.now() + 120000; delete bookCache[slug]; delete chapterCache[slug]; } catch (e) { }
      var oldView = reader.view;
      reader.book = b;
      if (oldView === 'detail') { renderDetail(); return; }
      if (oldView === 'reader') {
        var cur = Math.min(reader.index != null ? reader.index : 0, Math.max(0, b.toc.length - 1));
        openReader(cur, 0);
      }
    }).catch(function () { });
  }
  function retryFailed(aiIdx) {
    if (chat.busy) { toast('等这条回答完再重试'); return; }
    var m = chat.msgs[aiIdx]; if (!m || m.role !== 'assistant' || !m.failed) return;
    var ui = -1;
    for (var j = aiIdx - 1; j >= 0; j--) { if (chat.msgs[j].role === 'user') { ui = j; break; } }
    if (ui < 0) return;
    var um = chat.msgs[ui]; var text = um.raw || um.content || ''; var disp = um.content || text; var ctx = um.ctx || '';
    chat.msgs.splice(aiIdx, 1); chat.msgs.splice(ui, 1);
    persistChat(); renderChat();
    sendMessage(text, disp, ctx);
  }
  function scrollChatBottom() { var sc = $('#chatScroll'); if (sc) sc.scrollTop = sc.scrollHeight; }
  function setBusy(b) { chat.busy = b; updateSendBtn(); if (typeof updateAiSendBtn === 'function') updateAiSendBtn(); if (typeof updateAiPill === 'function') updateAiPill(); }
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

  var TOOL_LABELS = { list_books: '翻书单…', search_library: '翻书里找…', read_chapter: '读原文…', search_catalog: '查书目录…', web_search: '联网搜…', list_sites: '查书源…', add_site: '记书源…', manage_book: '整理书架…', edit_book: '改书…', manage_site: '改书源…', generate_image: '画图…' };

  /* ================= 真正的流式输出：eve NDJSON follow 流 =================
     逐行读取 GET /eve/v1/session/:id/stream?follow=true：
     - progress / content.delta（kind=text）→ 实时拼到当前待答气泡里（打字机）
     - call.requested / call.settled → 工具活动状态（翻书里找… / 读原文…）
     - content.completed / turn.settled → 用最终完整文本收尾（兜底重放/断线少收的增量）
     多问题排队：turn.started 的序号决定增量属于哪一待答气泡，按顺序一一对应。 */
  var streamCtl = null, liveTimer = null;
  function firstPending() { for (var i = 0; i < chat.msgs.length; i++) if (chat.msgs[i].role === 'assistant' && chat.msgs[i].pending) return chat.msgs[i]; return null; }
  function scheduleLiveRender() {
    if (liveTimer) return;
    liveTimer = setTimeout(function () { liveTimer = null; renderChat(); scrollChatBottom(); }, 80);
  }
  function stopStream() {
    if (streamCtl) { streamCtl.closed = true; try { streamCtl.abort.abort(); } catch (e) { } streamCtl = null; }
  }
  function failAllPending(msg) {
    chat.msgs.forEach(function (m) { if (m.role === 'assistant' && m.pending) { m.pending = false; m.failed = msg || true; m.content = '⚠ ' + msg; delete m.liveText; } });
    chat.pendingStatus = ''; if (state.tab !== 'assistant') chat.unseen = true;
    persistChat(); renderChat(); stopStream(); setBusy(false);
  }
  function resetLive(ctrl) {
    var p = firstPending(); if (p) p.liveText = '';
    ctrl.parts = {}; ctrl.liveParts = {}; ctrl.thinkParts = {}; ctrl.deltaKinds = {}; ctrl.inputChars = 0; ctrl.inputName = ''; ctrl.inputRaw = ''; ctrl.timeline = []; ctrl.turnStart = Date.now(); ctrl.lastDataAt = Date.now(); ctrl.tool = null; chat.pendingStatus = '正在思考…';
  }
  function onProgress(ctrl, pr) {
    if (!ctrl || !pr || !pr.data) return;
    if (ctrl.turnsStarted <= chat.base) return; // 重放已完成轮次的增量：忽略
    var p = firstPending(); if (!p) return;
    // 工具调用参数增量（例如 batch_edit 正在写 2 万字章节）：eve 以 call.input / call.progress 发来，不是正文 content.delta
    if (pr.type === 'call.input' || pr.type === 'call.progress') {
      if (pr.type === 'call.input') {
        var dlt = pr.data.delta || '';
        if (pr.data.name) ctrl.inputName = pr.data.name;
        if (pr.data.kind) ctrl.inputKind = pr.data.kind;
        ctrl.inputChars = (ctrl.inputChars || 0) + dlt.length;
        ctrl.inputRaw = (ctrl.inputRaw || '') + dlt;
        var isWriteTool = /^(edit_book|batch_edit|create_book|edit_file|write_file)$/.test(ctrl.inputName || '');
        if (isWriteTool && ctrl.inputChars > 40) {
          p.writePreview = { raw: ctrl.inputRaw, name: ctrl.inputName, chars: ctrl.inputChars };
          chat.pendingStatus = '正在写入内容…';
        } else { p.writePreview = null; chat.pendingStatus = '正在生成操作内容 · 已 ' + ctrl.inputChars + ' 字'; }
      } else { chat.pendingStatus = '正在处理…'; }
      scheduleLiveRender(); return;
    }
    if (pr.type !== 'content.delta') return;
    var id = pr.data.partId || '_';
    // eve 的 content.delta 只有同一 partId 的第一个增量带 kind，后续增量不带 kind —— 必须按 partId 记住类型，否则 reasoning 会被当成正文显示
    if (ctrl.deltaKinds == null) ctrl.deltaKinds = {};
    if (pr.data.kind) ctrl.deltaKinds[id] = pr.data.kind;
    var dk = pr.data.kind || ctrl.deltaKinds[id] || 'text';
    if (dk === 'reasoning') { // 思考过程：收集起来，默认折叠展示
      if (ctrl.thinkParts == null) ctrl.thinkParts = {};
      if (ctrl.thinkParts[id] == null) ctrl.thinkParts[id] = '';
      ctrl.thinkParts[id] += pr.data.delta || '';
      var th = ''; for (var tk in ctrl.thinkParts) th += ctrl.thinkParts[tk];
      p.think = capThink(th); scheduleLiveRender(); return;
    }
    if (dk !== 'text') return; // 其他非文本增量忽略
    if (p.writePreview) p.writePreview = null;
    if (pr.data.phase !== 'narration' && p.thinkMs == null && ctrl.turnStart) p.thinkMs = Date.now() - ctrl.turnStart;
    if (ctrl.liveParts[id] == null) ctrl.liveParts[id] = '';
    ctrl.liveParts[id] += pr.data.delta || '';
    var live = ''; for (var k in ctrl.liveParts) live += ctrl.liveParts[k];
    p.liveText = live;
    chat.pendingStatus = ctrl.tool ? (TOOL_LABELS[ctrl.tool] || '正在处理…') : '正在回答…';
    scheduleLiveRender();
  }
  function onFact(ctrl, f) {
    var d = f.data || {}, t = f.type;
    if (t === 'turn.started') {
      ctrl.turnsStarted++;
      if (ctrl.turnsStarted - 1 === chat.base) {
        var p = firstPending(); if (p) { p.liveText = ''; p.think = ''; p.thinkMs = null; p.durMs = null; p.timeline = []; }
        ctrl.liveParts = {}; ctrl.thinkParts = {}; ctrl.deltaKinds = {}; ctrl.inputChars = 0; ctrl.inputName = ''; ctrl.inputRaw = ''; ctrl.timeline = []; ctrl.turnStart = Date.now(); ctrl.tool = null; chat.pendingStatus = '正在思考…'; scheduleLiveRender();
      }
      return;
    }
    if (t === 'content.completed') {
      ctrl.parts[d.partId] = d;
      if (d.kind && d.partId) { if (ctrl.deltaKinds == null) ctrl.deltaKinds = {}; ctrl.deltaKinds[d.partId] = d.kind; }
      if (d.kind === 'reasoning' && ctrl.turnsStarted > chat.base) {
        var tp = firstPending();
        if (tp) { tp.think = capThink(typeof d.value === 'string' ? d.value : (tp.think || '')); scheduleLiveRender(); }
        return;
      }
      if (d.kind === 'text' && ctrl.turnsStarted > chat.base) {
        var pp = firstPending();
        if (d.phase === 'reply' && typeof d.value === 'string') { if (pp) { pp.liveText = d.value; if (pp.thinkMs == null && ctrl.turnStart) pp.thinkMs = Date.now() - ctrl.turnStart; scheduleLiveRender(); } }
        else if (d.phase === 'narration') {
          // 过程性旁白（工具调用前的铺垫话）讲完就收掉，只留正式回答
          delete ctrl.liveParts[d.partId];
          if (pp) { var lv = ''; for (var lk in ctrl.liveParts) lv += ctrl.liveParts[lk]; pp.liveText = lv; scheduleLiveRender(); }
        }
      }
      return;
    }
    if (t === 'call.requested') {
      var nm = d.capability && d.capability.name;
      if (nm && ctrl.turnsStarted > chat.base) {
        ctrl.tool = nm; chat.pendingStatus = TOOL_LABELS[nm] || '正在处理…';
        if (!ctrl.timeline) ctrl.timeline = [];
        ctrl.timeline.push({ name: nm, t0: Date.now(), ms: null, ok: null, input: sumBrief(d.input, 140) });
        var cp = firstPending(); if (cp) cp.timeline = ctrl.timeline;
        scheduleLiveRender();
      }
      return;
    }
    if (t === 'call.settled') {
      if (ctrl.turnsStarted > chat.base) {
        ctrl.tool = null; var pq = firstPending(); chat.pendingStatus = pq && pq.liveText ? '正在回答…' : '正在思考…';
        if (ctrl.timeline) { for (var ti = ctrl.timeline.length - 1; ti >= 0; ti--) { var item = ctrl.timeline[ti]; if (item.ms == null) { item.ms = Date.now() - (item.t0 || Date.now()); item.ok = d.outcome === 'completed'; item.output = sumBrief(d.output, 220); break; } } }
        scheduleLiveRender();
      }
      return;
    }
    if (t === 'turn.settled') {
      ctrl.seenSettled++;
      if (ctrl.seenSettled <= ctrl.settledSkipped) return; // 重放里已处理过的轮次
      var p = firstPending();
      if (!p) { chat.base = ctrl.seenSettled; return; }
      if (ctrl.turnStart) { if (p.thinkMs == null) p.thinkMs = Date.now() - ctrl.turnStart; p.durMs = Date.now() - ctrl.turnStart; }
      p.timeline = ctrl.timeline || [];
      if (d.outcome === 'completed') {
        var ids = Array.isArray(d.reply) ? d.reply : [], text = '';
        for (var k = 0; k < ids.length; k++) { var part = ctrl.parts[ids[k]]; if (part && typeof part.value === 'string') text += part.value; }
        p.pending = false; p.content = text.trim() || (p.liveText || '').trim() || '这次没有返回内容，可以再问一次'; delete p.liveText;
      } else {
        var why = errText(d.error || d.reason, '');
        p.pending = false; p.content = '⚠ 这次没有回答完' + (why ? '：' + why : '，请再问一次'); delete p.liveText;
      }
      chat.base = ctrl.seenSettled; chat.pendingStatus = ''; ctrl.liveParts = {}; ctrl.thinkParts = {}; ctrl.tool = null;
      if (state.tab !== 'assistant') chat.unseen = true;
      persistChat(); renderChat(); scrollChatBottom();
      if (shelf.loaded) loadBooks();
      if (typeof refreshOpenBookAfterAI === 'function') refreshOpenBookAfterAI();
      if (!firstPending()) { stopStream(); setBusy(false); if (typeof updateAiPill === 'function') updateAiPill(); }
      else { chat.pendingStatus = '正在思考…'; scheduleLiveRender(); }
    }
  }
  function onStreamLine(ctrl, line) {
    line = line.trim(); if (!line) return;
    ctrl.lastDataAt = Date.now();
    var o; try { o = JSON.parse(line); } catch (e) { return; }
    if (o.$eve) { if (o.$eve === 'stream.ended') ctrl.streamEnded = true; return; } // transport 记录不计入行游标
    if (o.progress) { ctrl.cursor = (ctrl.cursor || 0) + 1; if (streamCtl === ctrl && ctrl.sid === chat.sid) chat.cursor = ctrl.cursor; onProgress(ctrl, o.progress); return; }
    if (!o.facts) return;
    ctrl.cursor = (ctrl.cursor || 0) + 1; if (streamCtl === ctrl && ctrl.sid === chat.sid) chat.cursor = ctrl.cursor;
    for (var i = 0; i < o.facts.length; i++) onFact(ctrl, o.facts[i]);
  }
  function scheduleReconnect(ctrl) {
    if (ctrl.closed || streamCtl !== ctrl) return;
    if (ctrl.retries >= 30) { failAllPending('连接中断了，可以点下面按钮重试'); return; }
    ctrl.retries++;
    setTimeout(function () { if (ctrl.closed || streamCtl !== ctrl || !firstPending()) return; openStream(ctrl); }, Math.min(4000, 600 * ctrl.retries));
  }
  async function openStream(ctrl) {
    if (!ctrl.connectedOnce) { resetLive(ctrl); renderChat(); scrollChatBottom(); ctrl.connectedOnce = true; }
    try {
      var r = await fetch('eve/v1/session/' + encodeURIComponent(ctrl.sid) + '/stream?follow=true&startIndex=' + (ctrl.cursor || 0), { headers: { 'Accept': 'application/x-ndjson' }, signal: ctrl.abort.signal });
      if (r.status === 404 || r.status === 409 || r.status === 410) { if (streamCtl === ctrl && !ctrl.closed) { chat.sid = null; chat.base = 0; chat.cursor = null; failAllPending('连接被服务重启打断了'); } return; }
      if (!r.ok || !r.body) throw new Error('stream HTTP ' + r.status);
      var reader = r.body.getReader(), dec = new TextDecoder(), buf = '';
      while (true) {
        var chunk = await reader.read(); if (chunk.done) break;
        if (ctrl.closed || streamCtl !== ctrl) { try { reader.cancel(); } catch (e) { } return; }
        buf += dec.decode(chunk.value, { stream: true });
        var lines = buf.split('\n'); buf = lines.pop();
        for (var i = 0; i < lines.length; i++) { if (ctrl.closed) return; onStreamLine(ctrl, lines[i]); }
      }
      if (ctrl.closed || streamCtl !== ctrl) return;
      if (ctrl.streamEnded) { chat.sid = null; chat.base = 0; chat.cursor = null; failAllPending('这条会话已结束，请重新发送'); return; }
      if (firstPending()) scheduleReconnect(ctrl); else stopStream();
    } catch (e) {
      if (ctrl.closed || streamCtl !== ctrl || (ctrl.abort && ctrl.abort.signal.aborted)) return;
      if (firstPending()) scheduleReconnect(ctrl);
    }
  }
  function ensureStream() {
    if (!chat.sid || !firstPending()) return;
    if (streamCtl && streamCtl.sid === chat.sid && !streamCtl.closed) return;
    stopStream();
    // 从上次读到的位置续读（eve stream 支持 startIndex 行游标）：不再每次重放整个会话历史
    var resume = (typeof chat.cursor === 'number' && chat.cursor > 0);
    var ctrl = { sid: chat.sid, abort: new AbortController(), closed: false, turnsStarted: resume ? chat.base : 0, seenSettled: resume ? chat.base : 0, settledSkipped: chat.base, cursor: resume ? chat.cursor : 0, connectedOnce: resume, parts: {}, liveParts: {}, deltaKinds: {}, thinkParts: {}, tool: null, retries: 0 };
    streamCtl = ctrl;
    openStream(ctrl);
  }
  function forceReconnect() {
    if (!chat.sid || !firstPending()) return;
    stopStream();
    ensureStream();
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') setTimeout(forceReconnect, 150);
    });
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('pageshow', function () { setTimeout(forceReconnect, 200); });
    window.addEventListener('online', function () { setTimeout(forceReconnect, 200); });
    // 看门狗：有等待中的回答但流超过 30 秒没有任何数据（iOS 后台挂起后常见）→ 重连并重放，把漏掉的 turn.settled 补回来
    setInterval(function () {
      if (!firstPending()) return;
      if (!streamCtl || streamCtl.closed || Date.now() - (streamCtl.lastDataAt || 0) > 30000) forceReconnect();
    }, 5000);
    setInterval(function () { if (firstPending() && typeof document !== 'undefined' && !document.hidden) scheduleLiveRender(); }, 1000);
  }
  async function postMsg(path, body) {
    var r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    var d = null; try { d = await r.json(); } catch (e) { }
    if (r.status === 409 || r.status === 404) return { __expired: true };
    if (!r.ok) return { __error: (d && (d.error || d.message)) || ('HTTP ' + r.status) };
    return d || {};
  }
  async function cancelTurn() {
    if (!chat.sid || !chat.busy) return;
    chat.pendingStatus = '正在停止…'; renderChat();
    try {
      await fetch('eve/v1/session/' + encodeURIComponent(chat.sid) + '/cancel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    } catch (e) { toast('没能停下来，请稍后再试'); }
  }
  async function sendMessage(text, displayText, ctxLabel) {
    text = (text || '').trim(); if (!text) return;
    if (chat.busy || firstPending()) { toast('上一条还在回答，等它答完再问'); return; }
    try {
      var lastAsk = +(localStorage.getItem('shudan.lastAskAt') || 0);
      // 超过 1 小时没聊过：自动开新会话（旧会话上下文太长会越来越慢），界面历史保留
      if (!chat.busy && !firstPending() && chat.sid && lastAsk && Date.now() - lastAsk > 3600000) { stopStream(); chat.sid = null; chat.base = 0; chat.cursor = null; }
    } catch (e) { }
    var wasBusy = chat.busy;
    var taEl = $('#ta'); taEl.value = ''; autosize(); updateSendBtn();
    chat.msgs.push({ role: 'user', content: (displayText || text).trim(), ctx: ctxLabel || '', raw: text });
    chat.msgs.push({ role: 'assistant', content: '', pending: true, think: '', t0: Date.now() });
    if (!wasBusy) chat.pendingStatus = '正在思考…';
    persistChat(); renderChat(); scrollChatBottom(); setBusy(true);
    try {
      var res;
      if (!chat.sid) {
        chat.base = 0; chat.cursor = null;
        res = await postMsg('eve/v1/session', { message: text });
        if (res.__expired || res.__error) throw new Error(errText(res.__error, '消息没发出去，请再试一次'));
        chat.sid = res.sessionId;
      } else {
        res = await postMsg('eve/v1/session/' + encodeURIComponent(chat.sid), { message: text });
        if (res.__expired) {
          chat.sid = null; chat.base = 0; chat.cursor = null;
          res = await postMsg('eve/v1/session', { message: text });
        }
        if (res.__error || res.__expired) throw new Error(errText(res.__error, '消息没发出去，请再试一次'));
        if (res.sessionId) chat.sid = res.sessionId;
      }
      persistChat();
      try { localStorage.setItem('shudan.lastAskAt', String(Date.now())); } catch (e) { }
      ensureStream();
    } catch (e) { failAllPending(errText(e && e.message, '消息没发出去，请检查网络后再试')); }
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
    stopStream();
    chat = { sid: null, msgs: [], base: 0, cursor: null, busy: false, pendingStatus: '' };
    persistChat(); renderChat(); toast('已开始新对话');
  });

  /* ================= 语音输入：压缩录音直传 → 服务器转码 → DeepSeek ASR → 自动发送（主输入框 & 阅读器 AI 抽屉共用） ================= */
  var rec = null, chunks = [], recording = false, mediaStream = null, recTimer = null, recStart = 0, micBusy = false;
  var micBtn = $('#mic'), aiMicBtn = $('#aiMic');
  var micHTML = micBtn ? micBtn.innerHTML : '', aiMicHTML = aiMicBtn ? aiMicBtn.innerHTML : '';
  var voiceTarget = null;
  function stopMedia() { if (mediaStream) { try { mediaStream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) { } mediaStream = null; } }
  function fmtClock(s) { var m = Math.floor(s / 60), r = s % 60; return m + ':' + (r < 10 ? '0' : '') + r; }
  function setMicBusy(b) { micBusy = b; [micBtn, aiMicBtn].forEach(function (bn) { if (bn) { bn.disabled = b; bn.classList.toggle('busy', b); } }); }
  function tickRec() {
    if (!voiceTarget) return;
    var sec = Math.floor((Date.now() - recStart) / 1000);
    voiceTarget.input.placeholder = '正在录音 ' + fmtClock(sec) + ' · 点 ■ 结束';
    if (sec >= 110) { try { rec.stop(); } catch (e) { } }
  }
  async function toggleMicFor(which) {
    if (micBusy) return;
    var target = which === 'ai'
      ? { input: $('#aiTa'), btn: aiMicBtn, html: aiMicHTML, ph: '问这一章：剧情、人物、原文意思…', mode: 'ai' }
      : { input: ta, btn: micBtn, html: micHTML, ph: '想找什么书？或问点剧情…', mode: 'main' };
    if (!target.input || !target.btn) return;
    if (recording) { if (voiceTarget === target) { try { rec.stop(); } catch (e) { } } return; }
    if (!window.isSecureContext) {
      var httpsUrl = 'https://43.156.152.70.sslip.io/books/agent/';
      if (confirm('语音输入需要安全连接才能用麦克风，当前页面不是安全连接。\n\n换到安全地址重新打开？\n' + httpsUrl)) location.href = httpsUrl;
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) { toast('这个浏览器不支持录音，请用 Safari 或 Chrome 最新版打开'); return; }
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
      var preferred = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'], mime = '';
      for (var i = 0; i < preferred.length; i++) { if (MediaRecorder.isTypeSupported(preferred[i])) { mime = preferred[i]; break; } }
      rec = new MediaRecorder(mediaStream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined);
      chunks = []; voiceTarget = target;
      rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      rec.onstop = async function () {
        recording = false; if (recTimer) { clearInterval(recTimer); recTimer = null; }
        var tg = voiceTarget || target;
        tg.btn.classList.remove('rec'); tg.btn.innerHTML = tg.html; stopMedia();
        tg.input.placeholder = tg.ph;
        if (!chunks.length) { toast('没录到声音'); return; }
        var blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
        if (blob.size < 800) { toast('太短了，再说一次'); return; }
        var ext = blob.type.indexOf('mp4') >= 0 ? 'm4a' : (blob.type.indexOf('ogg') >= 0 ? 'ogg' : 'webm');
        setMicBusy(true); tg.input.placeholder = '正在识别语音…';
        try {
          var fd = new FormData(); fd.append('file', blob, 'voice.' + ext);
          var r = await fetch('eve/v1/web/asr', { method: 'POST', body: fd });
          var j = await r.json();
          if (!r.ok || j.error || !j.text) { toast(errText(j.error, '没听清，再说一次')); return; }
          tg.input.value = j.text;
          if (tg.mode === 'ai') { aiAutosize(); updateAiSendBtn(); aiSend(); }
          else { autosize(); updateSendBtn(); sendMessage(j.text); }
        } catch (e) { toast('语音识别没成功，请再试一次'); }
        finally { setMicBusy(false); tg.input.placeholder = tg.ph; voiceTarget = null; }
      };
      rec.start(); recording = true; recStart = Date.now();
      target.input.placeholder = '正在录音 0:00 · 点 ■ 结束';
      target.btn.classList.add('rec'); target.btn.textContent = '■';
      recTimer = setInterval(tickRec, 500);
    } catch (e) { stopMedia(); recording = false; voiceTarget = null; toast('麦克风没开成，请在浏览器里允许麦克风权限后再试'); }
  }
  if (micBtn) micBtn.addEventListener('click', function () { toggleMicFor('main'); });
  if (aiMicBtn) aiMicBtn.addEventListener('click', function () { toggleMicFor('ai'); });

  /* ---------- AI 回复里的应用内链接：book:// chapter:// listen:// ---------- */
  async function actOnLink(kind, slug, idx, label) {
    try {
      if (label) {
        var wantTitle = String(label).replace(/^《\s*/, '').replace(/\s*》$/, '').trim();
        var byLabel = shelf.books.filter(function (x) { return x.title === wantTitle || x.slug === slug; })[0];
        if (byLabel) slug = byLabel.slug;
      }
      var sameBook = reader.book && reader.book.slug === slug && !pageView.hidden;
      if (!sameBook) {
        var r = await fetch(bookUrl(slug)); var b = await r.json();
        if (b.error) { toast('没找到这本书'); return; }
        stopTTS(); teardownStream(); reader.book = b; reader.index = -1; reader.chapter = null; reader.stream = null; pageOpen();
      }
      closeAiSheet(); closeTocSheet();
      if (kind === 'book') { renderDetail(); return; }
      await openReader(idx, 0);
      if (kind === 'listen') startTTS(idx);
    } catch (e) { toast('这个链接暂时打不开'); }
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="book://"],a[href^="chapter://"],a[href^="listen://"]');
    if (!a) return;
    e.preventDefault();
    var m = (a.getAttribute('href') || '').match(/^(book|chapter|listen):\/\/([a-z0-9_-]+)(?:\/(\d+))?/i);
    if (m) actOnLink(m[1], m[2], m[3] ? parseInt(m[3], 10) : 0, (a.innerText || a.textContent || '').trim());
  });

  /* ---------- 后台运行提示：AI 回答中 / 回答好了（在其他标签页或看书时仍可看到） ---------- */
  function updateAiPill() {
    var pill = $('#aiPill'); if (!pill) return;
    var show = state.tab !== 'assistant' && (chat.busy || chat.unseen);
    pill.hidden = !show;
    if (!show) return;
    if (chat.unseen && !chat.busy) { pill.classList.add('done'); pill.innerHTML = '✦ AI 回答好了 · 点这里看'; }
    else { pill.classList.remove('done'); pill.innerHTML = '<span class="spin"></span>AI 正在回答 · 点这里看'; }
  }
  var aiPillEl = $('#aiPill');
  if (aiPillEl) aiPillEl.addEventListener('click', function () { showTab('assistant', true); });

  /* ================= 启动 ================= */
  renderSuggest(); renderChat(); updateSendBtn();
  updateAiPill();
  loadBooks(); loadSites();
  if (!localStorage.getItem('shudan.tip.shelf')) { var st = $('#shelfTip'); if (st) st.hidden = false; }
  var stc = $('#shelfTipClose'); if (stc) stc.onclick = function () { try { localStorage.setItem('shudan.tip.shelf', '1'); } catch (e) { } $('#shelfTip').hidden = true; };
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('eve/v1/web/sw.js', { scope: '/books/agent/' }).then(function (reg) {
        function showUpdateBar() {
          if (!navigator.serviceWorker.controller) return;
          var bar = $('#swUpdateBar');
          if (!bar) {
            bar = document.createElement('div'); bar.id = 'swUpdateBar'; bar.className = 'sw-update';
            bar.setAttribute('role', 'status');
            bar.innerHTML = '<span>发现新版本</span><button type="button" id="swUpdateBtn">点此刷新</button><button type="button" class="sw-x" id="swUpdateDismiss" aria-label="关闭更新提示">✕</button>';
            document.body.appendChild(bar);
          }
          bar.classList.add('on');
          var go = $('#swUpdateBtn'); if (go) go.onclick = function () { bar.classList.remove('on'); location.reload(); };
          var x = $('#swUpdateDismiss'); if (x) x.onclick = function () { bar.classList.remove('on'); };
        }
        if (reg.waiting && navigator.serviceWorker.controller) showUpdateBar();
        reg.addEventListener('updatefound', function () {
          var nw = reg.installing; if (!nw) return;
          nw.addEventListener('statechange', function () {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) showUpdateBar();
          });
        });
      }).catch(function () { /* SW 不可用不影响使用 */ });
    });
  }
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
