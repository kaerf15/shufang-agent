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
