/* 书房 App · 单页前端（书架 / 书源 / 助手） */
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
    fetch('eve/v1/web/books').then(function (r) { return r.json(); }).then(function (d) {
      shelf.books = d.books || []; shelf.loaded = true; renderBooks();
    }).catch(function (e) { $('#bookList').innerHTML = '<div class="empty">加载失败：' + esc(e.message) + '</div>'; });
  }
  function renderBooks() {
    var kw = ($('#bookSearch').value || '').trim().toLowerCase();
    var arr = shelf.books.filter(function (b) { return !kw || (b.title + ' ' + b.author).toLowerCase().indexOf(kw) >= 0; });
    $('#bookCount').textContent = (kw ? '找到 ' + arr.length + ' 本' : '共 ' + shelf.books.length + ' 本');
    $('#bookEmpty').hidden = arr.length > 0;
    if (!arr.length) { $('#bookList').innerHTML = ''; return; }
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
  $('#bookList').addEventListener('click', function (e) {
    var r = e.target.closest('.book-row'); if (r) openBook(r.getAttribute('data-slug'));
  });

  /* ---------- 页面栈：书架 → 详情 → 阅读（无限滚动 + 顶部目录 + 问 AI） ---------- */
  var pageView = $('#pageView'), pageBody = $('#pageBody');
  var reader = { book: null, index: -1, chapter: null, view: 'shelf', fs: parseFloat(localStorage.getItem('shudan.fs') || '17.5') || 17.5, stream: null };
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
  function openBook(slug) {
    stopTTS(); teardownStream(); reader.view = 'detail'; tocLimit = 200;
    fetch('eve/v1/web/book?slug=' + encodeURIComponent(slug)).then(function (r) { return r.json(); }).then(function (b) {
      if (b.error) { toast(b.error); return; }
      reader.book = b; reader.index = -1; reader.chapter = null; reader.stream = null; pageOpen(); renderDetail();
    }).catch(function (e) { toast('加载失败：' + e.message); });
  }
  function coverHtml(b, cls) {
    return '<div class="' + cls + '" style="--g1:' + esc(b.g1) + ';--g2:' + esc(b.g2) + '">' + (b.cover ? '<img src="' + esc(b.cover) + '" alt="">' : '<span>' + esc(b.title) + '</span>') + '</div>';
  }
  function renderDetail() {
    stopTTS(); teardownStream();
    var b = reader.book; if (!b) return;
    reader.view = 'detail';
    var p = progress[b.slug]; var cur = p ? Math.min(p.i, b.toc.length - 1) : 0;
    $('#pageTitle').textContent = b.title; $('#pageFs').hidden = true; $('#pageToc').hidden = true;
    var h = '<section class="detail-hero">' + coverHtml(b, 'detail-cover') +
      '<div class="detail-info"><h1>' + esc(b.title) + '</h1><p class="detail-author">' + esc(b.author) + '</p>' +
      '<div class="detail-chips"><span>' + b.chapters + ' 节</span><span>' + b.wan + ' 万字</span>' + (b.status ? '<span>' + esc(b.status) + '</span>' : '') + '</div></div></section>' +
      '<div class="detail-actions"><button class="bigbtn" id="btnContinue">' + (p ? '继续阅读 · 第 ' + (cur + 1) + ' 节' : '开始阅读') + '</button></div>' +
      (b.desc ? '<p class="detail-desc">' + esc(b.desc) + '</p>' : '') +
      '<div class="section-head"><span>目录 · 共 ' + b.chapters + ' 节</span><span class="hint">' + (p ? '上次读到第 ' + (cur + 1) + ' 节' : '还没开始读') + '</span></div>' +
      '<div class="group" id="tocGroup"></div><div class="toc-more"><button class="linkbtn" id="tocMore" hidden>显示更多章节</button></div>';
    pageBody.innerHTML = h; renderToc(tocLimit);
    $('#btnContinue').onclick = function () { openReader(cur, p && p.i === cur ? p.frac : 0); };
    $('#tocMore').onclick = function () { tocLimit += 300; renderToc(tocLimit); };
    pageView.scrollTop = 0;
  }
  function renderToc(limit) {
    var b = reader.book; if (!b) return;
    var p = progress[b.slug]; var cur = p ? p.i : -1, rows = '';
    for (var i = 0; i < Math.min(limit, b.toc.length); i++) {
      rows += '<button class="toc-row' + (i === cur ? ' now' : '') + '" data-i="' + i + '"><span><span class="toc-num">' + (i + 1) + '</span>' + esc(b.toc[i].t) + '</span>' + (i === cur ? '<span class="toc-cur">上次读到</span>' : '') + '</button>';
    }
    var g = $('#tocGroup'); if (g) g.innerHTML = rows;
    var m = $('#tocMore'); if (m) m.hidden = b.toc.length <= limit;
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
    var r = await fetch('eve/v1/web/chapter?slug=' + encodeURIComponent(reader.book.slug) + '&i=' + i);
    var ch = await r.json(); if (!r.ok || ch.error) throw new Error(ch.error || ('HTTP ' + r.status));
    return ch;
  }
  function updateReaderTitle(i) { if (reader.book) $('#pageTitle').textContent = reader.book.title + ' · ' + (i + 1) + '/' + (reader.stream ? reader.stream.total : reader.book.toc.length); }
  async function openReader(i0, frac) {
    if (!reader.book) return;
    stopTTS(); teardownStream();
    var token = streamToken;
    reader.view = 'reader';
    try {
      var ch = await fetchChapter(i0);
      if (token !== streamToken || !reader.book) return;
      reader.stream = { start: i0, loaded: i0, total: ch.total, loading: false, chapters: {} };
      reader.stream.chapters[i0] = ch;
      reader.index = i0; reader.chapter = ch;
      var h = '<article class="reader-article" id="readerArticle">' + sectionHtml(ch) +
        '<div class="rd-sentinel" id="rdSentinel">' + (i0 >= ch.total - 1 ? '已读完最后一章' : '向下滑，自动加载下一章…') + '</div></article>' +
        '<div class="rd-fabs"><button id="rdAsk">✦ 问 AI</button><button id="rdListen">🎧 听书</button></div>';
      pageBody.innerHTML = h;
      var art = $('#readerArticle'); if (art) art.style.fontSize = reader.fs + 'px';
      $('#pageToc').hidden = false; $('#pageFs').hidden = false; $('#pageFs').textContent = 'Aa';
      pageOpen(); pageView.scrollTop = 0; updateReaderTitle(i0);
      saveProgress(reader.book.slug, i0, frac || 0);
      $('#rdAsk').onclick = openAiSheet;
      $('#rdListen').onclick = openListenSheet;
      setupObserver();
      if (frac && frac > 0) {
        requestAnimationFrame(function () {
          var sec = pageBody.querySelector('.rd-sec[data-i="' + i0 + '"]'); if (!sec) return;
          var max = pageView.scrollHeight - pageView.clientHeight;
          pageView.scrollTop = Math.max(0, Math.min(max, sec.offsetTop + frac * sec.offsetHeight - 110));
        });
      }
    } catch (e) { toast('章节加载失败：' + e.message); }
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
  $('#pageFs').addEventListener('click', function () {
    if (reader.view !== 'reader') return;
    var sizes = [15.5, 17, 18.5, 20, 22];
    var idx = sizes.indexOf(reader.fs); reader.fs = sizes[(idx + 1) % sizes.length];
    try { localStorage.setItem('shudan.fs', String(reader.fs)); } catch (e) { }
    var art = $('#readerArticle'); if (art) art.style.fontSize = reader.fs + 'px';
    toast('字号 ' + reader.fs + 'px');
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
      for (var i = start; i < chat.msgs.length; i++) {
        var m = chat.msgs[i];
        if (m.role === 'user') h += '<div class="msg out"><div class="bubble">' + esc(m.content).replace(/\n/g, '<br>') + '</div></div>';
        else if (m.pending) h += '<div class="msg in"><div class="bubble"><span class="typing"><span class="dots"><i></i><i></i><i></i></span>' + esc(chat.pendingStatus || '正在思考…') + '</span></div></div>';
        else h += '<div class="msg in"><div class="bubble">' + (m.content ? md(m.content) : '<span style="color:var(--label2)">（没有返回内容）</span>') + '</div></div>';
      }
      host.innerHTML = h;
    }
    host.scrollTop = host.scrollHeight;
  }
  function aiAutosize() { var t = $('#aiTa'); t.style.height = 'auto'; t.style.height = Math.min(100, t.scrollHeight) + 'px'; }
  function aiSend() {
    var ta = $('#aiTa'); var text = (ta.value || '').trim(); if (!text || !reader.book) return;
    if (chat.busy) { toast('AI 还在回答上一个问题，稍等一下'); return; }
    ta.value = ''; aiAutosize();
    var ctx = '（我在读《' + reader.book.title + '》第 ' + (Math.max(0, reader.index) + 1) + ' 节「' + ((reader.chapter && reader.chapter.title) || '') + '」）';
    sendMessage(ctx + text);
  }
  $('#aiTa').addEventListener('input', aiAutosize);
  $('#aiTa').addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); aiSend(); } });
  $('#aiSend').addEventListener('click', aiSend);
  $('#aiClose').addEventListener('click', closeAiSheet);
  $('#aiBackdrop').addEventListener('click', closeAiSheet);

  /* ---------- 听书（沿用 books-tts 后端：/books/api） ---------- */
  var TTS_API = '/books/api';
  var tts = { active: false, chunks: 0, idx: 0, playing: false, loading: false, bookSlug: '', ch: '', title: '', index: -1, mode: 'single', cast: null, preferCast: localStorage.getItem('shudan.cast') !== '0', voice: localStorage.getItem('shudan.voice') || 'zh_female_vv_uranus_bigtts', rate: parseFloat(localStorage.getItem('shudan.rate') || '1') || 1, voices: null, audio: null, bar: null };
  function voiceLabel() { var v = (tts.voices || []).filter(function (x) { return x.id === tts.voice; })[0]; return v ? v.label : '音色'; }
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
      '<div class="tts-info"><b>' + (tts.loading ? '正在合成语音…' : '听书' + (tts.mode === 'cast' ? ' · 多角色' : '') + ' · 第 ' + (tts.idx + 1) + ' / ' + tts.chunks + ' 段') + '</b><small>' + esc(tts.title || '') + '</small></div>' +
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
      tts.audio.addEventListener('error', function () { if (!tts.active) return; tts.loading = false; tts.playing = false; ttsRenderBar(); toast('语音加载失败，点 ▶ 重试'); });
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
  async function startTTS(idx) {
    if (!reader.book) return;
    var i = (typeof idx === 'number' && idx >= 0) ? idx : (reader.index >= 0 ? reader.index : 0);
    var toc = reader.book.toc && reader.book.toc[i]; if (!toc) return;
    stopTTS();
    tts.index = i; tts.bookSlug = reader.book.slug; tts.ch = fmtCh(toc.f); tts.title = toc.t || ('第 ' + (i + 1) + ' 节');
    tts.mode = 'single'; tts.cast = null;
    tts.active = true; ensureVoices(); tts.chunks = 1; tts.idx = 0; tts.loading = true; ttsRenderBar();
    try {
      if (tts.preferCast) {
        try {
          var cr = await fetch(TTS_API + '/cast?book=' + encodeURIComponent(tts.bookSlug) + '&ch=' + encodeURIComponent(tts.ch));
          if (!tts.active) return;
          if (cr.ok) {
            var cast = await cr.json();
            if (cast && cast.segments && cast.segments.length) {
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
    } catch (e) { if (tts.active) { toast('听书准备失败：' + e.message); stopTTS(); } }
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
    var rows = '';
    var end = Math.min(b.toc.length, listenStart + listenLimit);
    for (var i = listenStart; i < end; i++) {
      var ch = chOfToc(b.toc[i]); var c = listenCache[ch];
      var sub = c ? ('已缓存 ' + c.files + ' 段 · ' + (c.bytes / 1048576).toFixed(1) + ' MB') : '未缓存';
      var busy = false, cls = '', btnTxt = '缓存';
      if (job) {
        var jc = null; for (var j = 0; j < job.chapters.length; j++) if (job.chapters[j].i === i) { jc = job.chapters[j]; break; }
        if (jc) {
          if (jc.state === 'running') { busy = true; btnTxt = '生成中'; sub = '正在生成 ' + jc.done + ' / ' + (jc.chunks || '…') + ' 段'; }
          else if (jc.state === 'pending') { busy = true; btnTxt = '排队中'; sub = '等待生成…'; }
          else if (jc.state === 'done') { sub = '已生成 ' + jc.done + ' 段 ✓'; cls = ' done'; btnTxt = '已缓存'; }
          else if (jc.state === 'error') { sub = '生成失败：' + (jc.error || ''); }
        }
      }
      rows += '<div class="lch-row"><div class="lch-main" data-play="' + i + '"><div class="lch-title' + (i === (tts.active ? tts.index : reader.index) ? ' cur' : '') + '">' + (i + 1) + '. ' + esc(b.toc[i].t) + '</div><div class="lch-sub">' + esc(sub) + '</div></div>' +
        '<button class="lch-cache' + cls + '" data-cache="' + i + '"' + (busy ? ' disabled' : '') + '>' + btnTxt + '</button></div>';
    }
    if (end < b.toc.length) rows += '<div class="toc-more"><button class="linkbtn" id="listenMore">显示更多章节（还有 ' + (b.toc.length - end) + ' 节）</button></div>';
    host.innerHTML = '<div class="group">' + rows + '</div>';
    var more = $('#listenMore'); if (more) more.onclick = function () { listenLimit += 60; renderListenChapters(); };
    $$('#listenChapters [data-play]').forEach(function (el) { el.onclick = function () { var i = parseInt(el.getAttribute('data-play'), 10); closeListenSheet(); startTTS(i); }; });
    $$('#listenChapters [data-cache]').forEach(function (el) { el.onclick = function () { var i = parseInt(el.getAttribute('data-cache'), 10); prefetchChapters([i], false); }; });
  }
  async function prefetchChapters(indices, silent) {
    if (!reader.book) return;
    try {
      var r = await fetch('eve/v1/web/tts/prefetch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slug: reader.book.slug, chapters: indices, voice: tts.voice }) });
      var d = await r.json();
      if (d.error || !d.job) { if (!silent) toast('预生成失败：' + (d.error || ('HTTP ' + r.status))); return; }
      listenJob = d.job;
      if (!silent) { renderListenChapters(); pollListenJob(d.job.id, true); }
    } catch (e) { if (!silent) toast('预生成失败：' + ((e && e.message) || e)); }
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
        if (notify) { var okCh = (j.chapters || []).filter(function (c) { return c.state === 'done'; }).length; var bad = (j.chapters || []).filter(function (c) { return c.state === 'error'; }).length; toast('音频预生成完成：' + okCh + ' 章' + (bad ? '，失败 ' + bad + ' 章' : '')); }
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
