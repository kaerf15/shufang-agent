import { defineChannel, DELETE, GET, POST } from "eve/channels";
import { bookStats, getBooks } from "../lib/library";
import { addSite, removeSite, searchSites } from "../lib/sites";

const HTML = String.raw`<!doctype html>
<html lang="zh-CN"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,maximum-scale=1">
<meta name="theme-color" content="#f7f1e6">
<title>书房助手</title>
<style>
:root{--bg:#f7f1e6;--card:#fffdf8;--ink:#2b2520;--sub:#8a7d6f;--accent:#8d3b2c;--accent2:#c56a52;--line:#e7dccb;--user:#8d3b2c;--shadow:0 6px 20px rgba(80,50,20,.08)}
@media(prefers-color-scheme:dark){:root{--bg:#17130f;--card:#221c16;--ink:#f0e7da;--sub:#a39383;--line:#3a3025;--user:#9c4a38;--shadow:0 6px 20px rgba(0,0,0,.35)}}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;height:100%;background:var(--bg);color:var(--ink);font:16px/1.6 -apple-system,BlinkMacSystemFont,"PingFang SC","Noto Sans SC","Segoe UI",sans-serif}
body{display:flex;flex-direction:column;height:100dvh;overflow:hidden}
header{flex:none;display:flex;align-items:center;gap:10px;padding:calc(10px + env(safe-area-inset-top)) 16px 10px;background:linear-gradient(180deg,var(--bg) 60%,transparent);position:relative;z-index:5}
.logo{width:34px;height:34px;border-radius:10px;background:linear-gradient(135deg,#8d3b2c,#c56a52);color:#fff;display:flex;align-items:center;justify-content:center;font-family:"Songti SC",serif;font-weight:700;font-size:19px;flex:none;box-shadow:var(--shadow)}
.htext{flex:1;min-width:0}
.htext h1{margin:0;font-size:18px;font-weight:700;letter-spacing:.5px;font-family:"Songti SC","Noto Serif SC",serif}
.htext p{margin:0;font-size:11px;color:var(--sub);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.newbtn{flex:none;border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:999px;padding:6px 12px;font-size:12px}
main{flex:1;overflow-y:auto;padding:6px 14px 18px;-webkit-overflow-scrolling:touch;scroll-behavior:smooth}
.welcome{padding:22px 6px 8px;text-align:center}
.welcome .big{font-family:"Songti SC","Noto Serif SC",serif;font-size:26px;letter-spacing:2px;margin:0 0 6px}
.welcome p{color:var(--sub);font-size:13px;margin:0 0 18px}
.sugs{display:flex;flex-direction:column;gap:8px;max-width:420px;margin:0 auto}
.sug{text-align:left;border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:14px;padding:11px 14px;font-size:14px;box-shadow:var(--shadow)}
.sug small{display:block;color:var(--sub);font-size:11.5px;margin-top:1px}
.msg{display:flex;margin:12px 0}
.msg.user{justify-content:flex-end}
.bubble{max-width:86%;padding:10px 14px;border-radius:16px;font-size:15px;line-height:1.65;word-break:break-word;white-space:normal}
.msg.user .bubble{background:var(--user);color:#fff;border-bottom-right-radius:6px}
.msg.assistant .bubble{background:var(--card);border:1px solid var(--line);border-bottom-left-radius:6px;box-shadow:var(--shadow)}
.bubble p{margin:0 0 8px}.bubble p:last-child{margin-bottom:0}
.bubble h1,.bubble h2,.bubble h3{font-size:16px;margin:10px 0 4px;font-family:"Songti SC","Noto Serif SC",serif}
.bubble ul,.bubble ol{margin:4px 0 8px;padding-left:20px}
.bubble a{color:var(--accent2);word-break:break-all}
.bubble code{background:rgba(128,100,60,.12);padding:1px 5px;border-radius:5px;font-size:13px}
.bubble hr{border:none;border-top:1px solid var(--line);margin:10px 0}
.bubble blockquote{margin:6px 0;padding:4px 10px;border-left:3px solid var(--accent2);color:var(--sub);background:rgba(141,59,44,.06);border-radius:4px}
.typing{display:inline-flex;gap:4px;align-items:center;padding:4px 2px;color:var(--sub);font-size:13px}
.typing i{width:6px;height:6px;border-radius:50%;background:var(--accent2);animation:blink 1.2s infinite}
.typing i:nth-child(2){animation-delay:.2s}.typing i:nth-child(3){animation-delay:.4s}
@keyframes blink{0%,80%,100%{opacity:.25;transform:translateY(0)}40%{opacity:1;transform:translateY(-2px)}}
footer{flex:none;padding:8px 12px calc(10px + env(safe-area-inset-bottom));background:linear-gradient(0deg,var(--bg) 70%,transparent)}
.inputwrap{display:flex;align-items:flex-end;gap:8px;background:var(--card);border:1px solid var(--line);border-radius:22px;padding:6px 6px 6px 14px;box-shadow:var(--shadow)}
textarea{flex:1;border:none;outline:none;resize:none;background:transparent;color:var(--ink);font:inherit;font-size:16px;line-height:1.45;padding:6px 0;max-height:120px;min-height:24px}
textarea::placeholder{color:var(--sub)}
.btn{flex:none;width:38px;height:38px;border-radius:50%;border:none;display:flex;align-items:center;justify-content:center;background:var(--accent);color:#fff;font-size:18px;padding:0}
.btn:disabled{opacity:.4}
.btn.mic{background:transparent;color:var(--ink);border:1px solid var(--line);font-size:19px}
.btn.mic.rec{background:#d33;color:#fff;border-color:#d33;animation:pulse 1s infinite}
@keyframes pulse{50%{transform:scale(1.08);box-shadow:0 0 0 6px rgba(221,51,51,.18)}}
.hint{text-align:center;font-size:10.5px;color:var(--sub);margin-top:6px;line-height:1.4}
.toast{position:fixed;left:50%;bottom:96px;transform:translateX(-50%);background:rgba(30,24,18,.9);color:#fff;font-size:13px;padding:8px 14px;border-radius:999px;z-index:20;opacity:0;transition:opacity .2s;pointer-events:none;max-width:86%;text-align:center}
.toast.show{opacity:1}
</style></head>
<body>
<header>
  <div class="logo">书</div>
  <div class="htext"><h1>书房助手</h1><p>DeepSeek Flash · 问书 / 书单 / 找书</p></div>
  <a class="newbtn" style="text-decoration:none" href="shelf">书架</a><a class="newbtn" style="text-decoration:none" href="sites">书源</a><button class="newbtn" id="newchat">新对话</button>
</header>
<main id="chat"></main>
<footer>
  <div class="inputwrap">
    <textarea id="ta" rows="1" placeholder="问剧情、人物、原文，或者让我找书…"></textarea>
    <button class="btn mic" id="mic" title="语音输入">🎙</button>
    <button class="btn" id="send" title="发送">↑</button>
  </div>
  <div class="hint">内容由 AI 生成，仅供个人阅读参考</div>
</footer>
<div class="toast" id="toast"></div>
<script>
(function(){
  var chat=document.getElementById('chat'), ta=document.getElementById('ta'), sendBtn=document.getElementById('send'), micBtn=document.getElementById('mic'), newBtn=document.getElementById('newchat'), toastEl=document.getElementById('toast');
  var SID_KEY='sf_agent_sid', MSG_KEY='sf_agent_msgs';
  var sid=localStorage.getItem(SID_KEY)||null;
  var msgs=[];
  try{msgs=JSON.parse(localStorage.getItem(MSG_KEY)||'[]')}catch(e){msgs=[]}
  var busy=false, pollTimer=null;
  var SUGS=[
    ['推荐几本母子纯爱、结局好的书','根据书房现有 54 本挑，说明理由'],
    ['《仙母种情录》讲了什么？','搜全书内容，带章节出处'],
    ['有没有主角叫江寒青的书？','书单/书房里都翻一翻'],
    ['帮我上网找《江山风月剑》','联网搜索，看有没有其他版本']
  ];
  function toast(t){toastEl.textContent=t;toastEl.classList.add('show');clearTimeout(window.__tt);window.__tt=setTimeout(function(){toastEl.classList.remove('show')},2200)}
  function esc(s){return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}
  function md(src){
    var t=esc(src||'');
    t=t.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g,'<a href="$2" target="_blank" rel="noopener">$1</a>');
    var lines=t.split('\n'); var out=[], list=null;
    function closeList(){ if(list){out.push(list=='ul'?'</ul>':'</ol>'); list=null} }
    for(var i=0;i<lines.length;i++){
      var ln=lines[i];
      var m;
      if(/^#{1,3}\s+/.test(ln)){ closeList(); out.push('<h3>'+ln.replace(/^#{1,3}\s+/,'')+'</h3>'); continue }
      if(/^(\-|\*|•)\s+/.test(ln)){ if(list!='ul'){closeList();out.push('<ul>');list='ul'} out.push('<li>'+ln.replace(/^(\-|\*|•)\s+/,'')+'</li>'); continue }
      if(/^\d+[\.、)]\s*/.test(ln)){ if(list!='ol'){closeList();out.push('<ol>');list='ol'} out.push('<li>'+ln.replace(/^\d+[\.、)]\s*/,'')+'</li>'); continue }
      if(/^---+$/.test(ln.trim())){ closeList(); out.push('<hr>'); continue }
      if(/^>\s?/.test(ln)){ closeList(); out.push('<blockquote>'+ln.replace(/^>\s?/,'')+'</blockquote>'); continue }
      closeList();
      if(ln.trim()===''){ continue }
      out.push('<p>'+ln+'</p>');
    }
    closeList();
    var h=out.join('');
    h=h.replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>');
    return h;
  }
  function save(){ localStorage.setItem(MSG_KEY,JSON.stringify(msgs.slice(-60))); }
  function render(){
    if(!msgs.length){
      var s='<div class="welcome"><h2 class="big">书房助手</h2><p>54 本书 · 4500 万字，问剧情、查原文、找新书都可以。</p><div class="sugs">';
      SUBS.forEach(function(x,i){ s+='<button class="sug" data-i="'+i+'">'+esc(x[0])+'<small>'+esc(x[1])+'</small></button>' });
      s+='</div></div>';
      chat.innerHTML=s;
      Array.prototype.forEach.call(chat.querySelectorAll('.sug'),function(b){ b.onclick=function(){ var i=+b.getAttribute('data-i'); send(SUBS[i][0]); } });
      return;
    }
    var html='';
    for(var i=0;i<msgs.length;i++){
      var m=msgs[i];
      if(m.role==='user'){ html+='<div class="msg user"><div class="bubble">'+esc(m.content).replace(/\n/g,'<br>')+'</div></div>' }
      else { html+='<div class="msg assistant"><div class="bubble">'+(m.pending?'<span class="typing"><i></i><i></i><i></i> '+(m.status||'正在查书')+'</span>':(m.content?md(m.content):'<span style="color:var(--sub)">（没有返回内容）</span>'))+'</div></div>' }
    }
    chat.innerHTML=html;
    chat.scrollTop=chat.scrollHeight;
  }
  var SUBS=SUGS;
  function setBusy(b){ busy=b; sendBtn.disabled=b; }
  function newSession(){ sid=null; localStorage.removeItem(SID_KEY); }
  function lastPending(){ for(var i=msgs.length-1;i>=0;i--){ if(msgs[i].role==='assistant'&&msgs[i].pending) return msgs[i] } return null }
  async function api(path,opts){
    var r=await fetch(path,opts);
    if(r.status===409||r.status===404){ return {__expired:true} }
    if(!r.ok){ var t=await r.text(); throw new Error('HTTP '+r.status+' '+t.slice(0,120)) }
    return r.json();
  }
  async function send(text){
    text=(text||'').trim(); if(!text||busy) return;
    ta.value=''; ta.style.height='auto';
    msgs.push({role:'user',content:text});
    msgs.push({role:'assistant',content:'',pending:true,status:'正在思考'});
    save(); render(); setBusy(true);
    try{
      var res;
      if(!sid){
        res=await api('eve/v1/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:text})});
        if(res.__expired) throw new Error('session');
        if(res.error) throw new Error(res.error);
        sid=res.sessionId; localStorage.setItem(SID_KEY,sid);
      } else {
        res=await api('eve/v1/session/'+encodeURIComponent(sid),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:text})});
        if(res.__expired){
          newSession();
          res=await api('eve/v1/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:text})});
          if(res.error) throw new Error(res.error);
          sid=res.sessionId; localStorage.setItem(SID_KEY,sid);
        } else if(res.error){ throw new Error(res.error) }
      }
      startPoll();
    }catch(e){ fail(String(e&&e.message||e)); }
  }
  function fail(msg){ var p=lastPending(); if(p){ p.pending=false; p.content='⚠ 出错了：'+msg; save(); render() } setBusy(false); stopPoll(); }
  function stopPoll(){ if(pollTimer){clearInterval(pollTimer);pollTimer=null} }
  var pollCount=0;
  function startPoll(){ stopPoll(); pollCount=0; pollTimer=setInterval(poll,sid?700:10); setTimeout(poll,150); }
  async function poll(){
    if(!sid||!busy) return;
    pollCount++;
    try{
      var r=await fetch('eve/v1/session/'+encodeURIComponent(sid)+'/stream?follow=false',{headers:{'Accept':'application/x-ndjson'}});
      if(!r.ok){ if(r.status===409||r.status===404){ stopPoll(); fail('会话已过期，请重新发送'); return } return }
      var txt=await r.text();
      var lines=txt.split('\n'); var parts={}; var settled=[]; var ended=false; var lastFactName='';
      for(var i=0;i<lines.length;i++){
        var ln=lines[i].trim(); if(!ln) continue; var o; try{o=JSON.parse(ln)}catch(e){continue}
        if(o.progress){
          var pr=o.progress;
          if(pr.type==='content.delta' && pr.data && pr.data.delta){ var p=lastPending(); if(p){ var s=(pr.data.partId||'x'); window.__stream=(window.__stream||''); window.__stream+=pr.data.delta; } }
          continue;
        }
        if(o.facts){
          for(var j=0;j<o.facts.length;j++){
            var f=o.facts[j]; var d=f.data||{};
            if(f.type==='content.completed'){ parts[d.partId]=d; }
            if(f.type==='turn.settled'){ settled.push(d); }
            if(f.type==='session.ended'){ ended=true; }
          }
        }
      }
      if(settled.length>0){
        var last=settled[settled.length-1]; var p=lastPending();
        if(p){
          if(last.outcome==='completed'){
            var ids=Array.isArray(last.reply)?last.reply:[];
            var text='';
            for(var k=0;k<ids.length;k++){ var part=parts[ids[k]]; if(part&&typeof part.value==='string'){ text+=part.value } }
            if(!text){ for(var id in parts){ if(parts[id].kind==='text'&&parts[id].phase==='reply'){ text+=parts[id].value||'' } } }
            p.pending=false; p.content=text.trim()||'（没有返回内容）'; p.status='';
          } else {
            var err=last.error||last.reason||last.outcome||'failed';
            p.pending=false; p.content='⚠ 这轮没有完成：'+err;
          }
          save(); render();
        }
        stopPoll(); setBusy(false);
      } else {
        var p2=lastPending(); if(p2){ p2.status='正在查书 / 思考'; if(Math.floor(pollCount/6)%2===1){ render() } }
      }
    }catch(e){ /* network hiccup: keep polling */ }
  }
  sendBtn.onclick=function(){ send(ta.value) };
  ta.addEventListener('input',function(){ ta.style.height='auto'; ta.style.height=Math.min(120,ta.scrollHeight)+'px' });
  ta.addEventListener('keydown',function(e){ if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)){ e.preventDefault(); send(ta.value) } });
  newBtn.onclick=function(){ if(busy) return; newSession(); msgs=[]; save(); render(); toast('已开始新对话') };

  /* ============ 语音输入：录音 → 16k 单声道 WAV → DeepSeek ASR ============ */
  var rec=null, chunks=[], recording=false, stream=null, audioCtx=null;
  function wavFromPcm(samples, rate){
    var buf=new ArrayBuffer(44+samples.length*2), dv=new DataView(buf);
    function wr(o,s){ for(var i=0;i<s.length;i++) dv.setUint8(o+i,s.charCodeAt(i)) }
    wr(0,'RIFF'); dv.setUint32(4,36+samples.length*2,true); wr(8,'WAVE'); wr(12,'fmt '); dv.setUint32(16,16,true); dv.setUint16(20,1,true); dv.setUint16(22,1,true); dv.setUint32(24,rate,true); dv.setUint32(28,rate*2,true); dv.setUint16(32,2,true); dv.setUint16(34,16,true); wr(36,'data'); dv.setUint32(40,samples.length*2,true);
    for(var i=0;i<samples.length;i++){ var s=Math.max(-1,Math.min(1,samples[i])); dv.setInt16(44+i*2,s<0?s*0x8000:s*0x7fff,true) }
    return new Blob([buf],{type:'audio/wav'});
  }
  async function blobToWav16k(blob){
    var ab=await blob.arrayBuffer();
    if(!audioCtx) audioCtx=new (window.AudioContext||window.webkitAudioContext)();
    var decoded=await audioCtx.decodeAudioData(ab.slice(0));
    var off=new OfflineAudioContext(1,Math.max(1,Math.ceil(decoded.duration*16000)),16000);
    var src=off.createBufferSource(); src.buffer=decoded; src.connect(off.destination); src.start(0);
    var out=await off.startRendering();
    return wavFromPcm(out.getChannelData(0),16000);
  }
  async function toggleMic(){
    if(recording){ try{ rec.stop() }catch(e){} return }
    if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){ toast('这个浏览器不支持录音'); return }
    try{
      stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});
      var preferred=['audio/webm;codecs=opus','audio/webm','audio/mp4','audio/ogg;codecs=opus'];
      var mime=''; for(var i=0;i<preferred.length;i++){ if(window.MediaRecorder&&MediaRecorder.isTypeSupported(preferred[i])){ mime=preferred[i]; break } }
      rec=new MediaRecorder(stream, mime?{mimeType:mime}:undefined); chunks=[];
      rec.ondataavailable=function(e){ if(e.data&&e.data.size) chunks.push(e.data) };
      rec.onstop=async function(){
        recording=false; micBtn.classList.remove('rec'); micBtn.textContent='🎙';
        if(stream){ stream.getTracks().forEach(function(t){t.stop()}); stream=null }
        if(!chunks.length){ toast('没录到声音'); return }
        micBtn.disabled=true; micBtn.textContent='…';
        try{
          var blob=new Blob(chunks,{type:rec.mimeType||'audio/webm'});
          if(blob.size<2000){ toast('太短了，再说一次'); return }
          var wav=await blobToWav16k(blob);
          var fd=new FormData(); fd.append('file',wav,'voice.wav');
          var r=await fetch('eve/v1/web/asr',{method:'POST',body:fd});
          var j=await r.json();
          if(j.error||!j.text){ toast(j.error||'没听清，再说一次'); return }
          ta.value=j.text; ta.focus(); ta.dispatchEvent(new Event('input')); toast('语音已转成文字，可以修改后发送');
        }catch(e){ toast('语音识别失败：'+(e&&e.message||e)) }
        finally{ micBtn.disabled=false; micBtn.textContent='🎙' }
      };
      rec.start(); recording=true; micBtn.classList.add('rec'); micBtn.textContent='■';
    }catch(e){ toast('无法使用麦克风：'+(e&&e.message||e)) }
  }
  micBtn.onclick=toggleMic;
  render();
  (function(){ var q=new URLSearchParams(location.search).get("ask"); if(q){ setTimeout(function(){ send(q) }, 500) } })();
})();
</script>
</body></html>`;

const SHELF_HTML = String.raw`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#f7f1e6"><title>书架 · 书房助手</title><style>
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
body{margin:0;background:#f7f1e6;color:#2b2520;font:15px/1.55 -apple-system,BlinkMacSystemFont,"PingFang SC","Noto Sans SC",sans-serif;padding-bottom:40px}
@media(prefers-color-scheme:dark){body{background:#17130f;color:#f0e7da}.card,.row,.site{background:#221c16;border-color:#3a3025}.muted{color:#a39383!important}.inp{background:#221c16;color:#f0e7da;border-color:#3a3025}}
header{display:flex;align-items:center;gap:10px;padding:16px 14px 10px;position:sticky;top:0;background:rgba(247,241,230,.92);backdrop-filter:blur(8px);z-index:3}
@media(prefers-color-scheme:dark){header{background:rgba(23,19,15,.92)}}
header a.back{color:#8d3b2c;text-decoration:none;font-size:14px;border:1px solid #e7dccb;border-radius:999px;padding:5px 10px}
h1{font-size:19px;margin:0;font-family:"Songti SC","Noto Serif SC",serif}
.count{color:#8a7d6f;font-size:12px;margin-left:auto}
main{padding:6px 12px}
.search{width:100%;padding:10px 14px;border-radius:999px;border:1px solid #e7dccb;background:#fffdf8;font-size:15px;color:inherit;outline:none;margin:4px 0 10px}
.row{display:flex;align-items:stretch;gap:8px;background:#fffdf8;border:1px solid #e7dccb;border-radius:14px;margin:8px 0;padding:10px;box-shadow:0 4px 14px rgba(80,50,20,.05)}
.row a.book{flex:1;display:flex;gap:10px;min-width:0;text-decoration:none;color:inherit}
.cover{flex:none;width:52px;height:72px;border-radius:8px;background:linear-gradient(145deg,var(--g1,#8d3b2c),var(--g2,#c56a52));color:#fff;display:flex;align-items:center;justify-content:center;font-family:"Songti SC",serif;font-weight:700;font-size:18px;writing-mode:vertical-rl;letter-spacing:2px;overflow:hidden;padding:4px}
.meta{min-width:0;flex:1}
.meta h2{margin:0;font-size:15.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.au{margin:2px 0;font-size:12px;color:#8d3b2c}
.ds{margin:2px 0 0;font-size:12px;color:#8a7d6f;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
a.ask{flex:none;align-self:center;font-size:12px;color:#fff;background:#8d3b2c;text-decoration:none;padding:6px 9px;border-radius:999px;white-space:nowrap}
.addbox{background:#fffdf8;border:1px solid #e7dccb;border-radius:14px;padding:12px;margin:8px 0 12px;display:none}
.addbox.on{display:block}
.addbox h3{margin:0 0 8px;font-size:15px}
.inp{width:100%;padding:9px 11px;border-radius:10px;border:1px solid #e7dccb;background:#fffdf8;font-size:15px;color:inherit;outline:none;margin-bottom:8px}
textarea.inp{min-height:64px;resize:vertical}
.addrow{display:flex;gap:8px}
.btn{border:none;border-radius:10px;padding:9px 14px;font-size:15px;background:#8d3b2c;color:#fff}
.btn.ghost{background:transparent;color:#8d3b2c;border:1px solid #e7dccb}
.site{background:#fffdf8;border:1px solid #e7dccb;border-radius:14px;padding:12px;margin:8px 0;box-shadow:0 4px 14px rgba(80,50,20,.05)}
.site h2{margin:0 0 2px;font-size:16px}
.site h2 a{color:inherit;text-decoration:none}
.site .url{font-size:12px;color:#8d3b2c;word-break:break-all;text-decoration:none}
.site .note{font-size:13.5px;margin:6px 0 4px;color:#4b4138}
.site .tags span{display:inline-block;font-size:11px;color:#8a7d6f;border:1px solid #e7dccb;border-radius:999px;padding:1px 8px;margin:2px 4px 0 0}
.site .foot{display:flex;justify-content:space-between;align-items:center;margin-top:8px;font-size:11px;color:#8a7d6f}
.site .del{border:none;background:transparent;color:#b44;font-size:12px}
.empty{text-align:center;color:#8a7d6f;padding:30px 10px;font-size:13px}
</style></head><body>
<header><a class="back" href="./">← 助手</a><h1>书架</h1><span class="count" id="count"></span></header>
<main><input class="search" id="q" placeholder="搜书名 / 作者"><div id="list"><p class="empty">加载中…</p></div></main>
<script>
(function(){
  var books=[]; var q=document.getElementById('q'); var list=document.getElementById('list'); var count=document.getElementById('count');
  function esc(s){return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
  function render(){
    var kw=(q.value||'').trim().toLowerCase();
    var arr=books.filter(function(b){ return !kw || (b.title+' '+b.author).toLowerCase().indexOf(kw)>=0 });
    count.textContent=arr.length+' / '+books.length+' 本';
    if(!arr.length){ list.innerHTML='<p class="empty">没有匹配的书</p>'; return }
    var h='';
    for(var i=0;i<arr.length;i++){
      var b=arr[i];
      var ask='../?ask='+encodeURIComponent('介绍一下《'+b.title+'》，讲讲主要剧情和看点');
      h+='<div class="row"><a class="book" href="../'+encodeURIComponent(b.slug)+'/index.html"><div class="cover" style="--g1:'+esc(b.g1)+';--g2:'+esc(b.g2)+'"><span>'+esc(b.title.slice(0,4))+'</span></div><div class="meta"><h2>'+esc(b.title)+'</h2><p class="au">'+esc(b.author)+' · '+b.chapters+' 节 · '+b.wan+' 万字 · '+esc(b.status)+'</p><p class="ds">'+esc(b.desc)+'</p></div></a><a class="ask" href="'+ask+'">问AI</a></div>';
    }
    list.innerHTML=h;
  }
  fetch('eve/v1/web/books').then(function(r){return r.json()}).then(function(d){ books=d.books||[]; render() }).catch(function(e){ list.innerHTML='<p class="empty">加载失败：'+esc(e.message)+'</p>' });
  q.addEventListener('input',render);
})();
</script></body></html>`;

const SITES_HTML = String.raw`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#f7f1e6"><title>书源库 · 书房助手</title><style>
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
body{margin:0;background:#f7f1e6;color:#2b2520;font:15px/1.55 -apple-system,BlinkMacSystemFont,"PingFang SC","Noto Sans SC",sans-serif;padding-bottom:40px}
@media(prefers-color-scheme:dark){body{background:#17130f;color:#f0e7da}.card,.row,.site{background:#221c16;border-color:#3a3025}.muted{color:#a39383!important}.inp{background:#221c16;color:#f0e7da;border-color:#3a3025}}
header{display:flex;align-items:center;gap:10px;padding:16px 14px 10px;position:sticky;top:0;background:rgba(247,241,230,.92);backdrop-filter:blur(8px);z-index:3}
@media(prefers-color-scheme:dark){header{background:rgba(23,19,15,.92)}}
header a.back{color:#8d3b2c;text-decoration:none;font-size:14px;border:1px solid #e7dccb;border-radius:999px;padding:5px 10px}
h1{font-size:19px;margin:0;font-family:"Songti SC","Noto Serif SC",serif}
.count{color:#8a7d6f;font-size:12px;margin-left:auto}
main{padding:6px 12px}
.search{width:100%;padding:10px 14px;border-radius:999px;border:1px solid #e7dccb;background:#fffdf8;font-size:15px;color:inherit;outline:none;margin:4px 0 10px}
.row{display:flex;align-items:stretch;gap:8px;background:#fffdf8;border:1px solid #e7dccb;border-radius:14px;margin:8px 0;padding:10px;box-shadow:0 4px 14px rgba(80,50,20,.05)}
.row a.book{flex:1;display:flex;gap:10px;min-width:0;text-decoration:none;color:inherit}
.cover{flex:none;width:52px;height:72px;border-radius:8px;background:linear-gradient(145deg,var(--g1,#8d3b2c),var(--g2,#c56a52));color:#fff;display:flex;align-items:center;justify-content:center;font-family:"Songti SC",serif;font-weight:700;font-size:18px;writing-mode:vertical-rl;letter-spacing:2px;overflow:hidden;padding:4px}
.meta{min-width:0;flex:1}
.meta h2{margin:0;font-size:15.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.au{margin:2px 0;font-size:12px;color:#8d3b2c}
.ds{margin:2px 0 0;font-size:12px;color:#8a7d6f;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
a.ask{flex:none;align-self:center;font-size:12px;color:#fff;background:#8d3b2c;text-decoration:none;padding:6px 9px;border-radius:999px;white-space:nowrap}
.addbox{background:#fffdf8;border:1px solid #e7dccb;border-radius:14px;padding:12px;margin:8px 0 12px;display:none}
.addbox.on{display:block}
.addbox h3{margin:0 0 8px;font-size:15px}
.inp{width:100%;padding:9px 11px;border-radius:10px;border:1px solid #e7dccb;background:#fffdf8;font-size:15px;color:inherit;outline:none;margin-bottom:8px}
textarea.inp{min-height:64px;resize:vertical}
.addrow{display:flex;gap:8px}
.btn{border:none;border-radius:10px;padding:9px 14px;font-size:15px;background:#8d3b2c;color:#fff}
.btn.ghost{background:transparent;color:#8d3b2c;border:1px solid #e7dccb}
.site{background:#fffdf8;border:1px solid #e7dccb;border-radius:14px;padding:12px;margin:8px 0;box-shadow:0 4px 14px rgba(80,50,20,.05)}
.site h2{margin:0 0 2px;font-size:16px}
.site h2 a{color:inherit;text-decoration:none}
.site .url{font-size:12px;color:#8d3b2c;word-break:break-all;text-decoration:none}
.site .note{font-size:13.5px;margin:6px 0 4px;color:#4b4138}
.site .tags span{display:inline-block;font-size:11px;color:#8a7d6f;border:1px solid #e7dccb;border-radius:999px;padding:1px 8px;margin:2px 4px 0 0}
.site .foot{display:flex;justify-content:space-between;align-items:center;margin-top:8px;font-size:11px;color:#8a7d6f}
.site .del{border:none;background:transparent;color:#b44;font-size:12px}
.empty{text-align:center;color:#8a7d6f;padding:30px 10px;font-size:13px}
</style></head><body>
<header><a class="back" href="./">← 助手</a><h1>书源库</h1><span class="count" id="count"></span></header>
<main>
  <input class="search" id="q" placeholder="搜站名 / 标签 / 备注">
  <div class="addrow" style="margin-bottom:8px"><button class="btn" id="toggleAdd">＋ 记一个网站</button><span class="muted" style="font-size:12px;color:#8a7d6f;align-self:center">收藏后随时翻，AI 也查得到</span></div>
  <div class="addbox" id="addbox">
    <h3>添加书源</h3>
    <input class="inp" id="f-name" placeholder="站名，如：某某书屋">
    <input class="inp" id="f-url" placeholder="网址 https://…" inputmode="url">
    <input class="inp" id="f-type" placeholder="类型：原创 / 转载 / 聚合 / 付费 / 论坛">
    <input class="inp" id="f-tags" placeholder="标签，逗号分隔，如：全本, 手机友好">
    <textarea class="inp" id="f-note" placeholder="备注：里面有什么、质量如何、有没有坑"></textarea>
    <div class="addrow"><button class="btn" id="saveSite">保存</button><button class="btn ghost" id="cancelAdd">取消</button></div>
  </div>
  <div id="list"><p class="empty">加载中…</p></div>
</main>
<script>
(function(){
  var sites=[]; var q=document.getElementById('q'); var list=document.getElementById('list'); var count=document.getElementById('count'); var addbox=document.getElementById('addbox');
  function esc(s){return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
  function render(){
    var kw=(q.value||'').trim().toLowerCase();
    var arr=sites.filter(function(s){ return !kw || (s.name+' '+(s.type||'')+' '+(s.note||'')+' '+(s.tags||[]).join(' ')+' '+s.url).toLowerCase().indexOf(kw)>=0 });
    count.textContent=arr.length+' / '+sites.length+' 个';
    if(!arr.length){ list.innerHTML='<p class="empty">还没有记录网站，点上面「＋ 记一个网站」或直接跟助手说「把这个站记下来」</p>'; return }
    var h='';
    for(var i=0;i<arr.length;i++){
      var s=arr[i]; var tags=(s.tags||[]).map(function(t){return '<span>'+esc(t)+'</span>'}).join('');
      var date=(s.addedAt||'').slice(0,10);
      h+='<div class="site"><h2><a href="'+esc(s.url)+'" target="_blank" rel="noopener noreferrer">'+esc(s.name)+' ↗</a></h2><a class="url" href="'+esc(s.url)+'" target="_blank" rel="noopener noreferrer">'+esc(s.url)+'</a>'+(s.type?'<div class="tags" style="margin-top:4px"><span>'+esc(s.type)+'</span></div>':'')+'<p class="note">'+esc(s.note||'')+'</p><div class="tags">'+tags+'</div><div class="foot"><span>记录于 '+esc(date)+'</span><button class="del" data-id="'+esc(s.id)+'">删除</button></div></div>';
    }
    list.innerHTML=h;
    Array.prototype.forEach.call(list.querySelectorAll('.del'),function(b){ b.onclick=function(){ var id=b.getAttribute('data-id'); if(!confirm('删除这个书源？')) return; fetch('eve/v1/web/sites/'+encodeURIComponent(id),{method:'DELETE'}).then(function(){return load()}) } });
  }
  function load(){ return fetch('eve/v1/web/sites').then(function(r){return r.json()}).then(function(d){ sites=d.sites||[]; render() }).catch(function(e){ list.innerHTML='<p class="empty">加载失败：'+esc(e.message)+'</p>' }) }
  document.getElementById('toggleAdd').onclick=function(){ addbox.classList.add('on'); addbox.scrollIntoView({behavior:'smooth',block:'center'}) };
  document.getElementById('cancelAdd').onclick=function(){ addbox.classList.remove('on') };
  document.getElementById('saveSite').onclick=function(){
    var name=document.getElementById('f-name').value.trim(); var url=document.getElementById('f-url').value.trim();
    if(!url){ alert('网址要填'); return }
    fetch('eve/v1/web/sites',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:name,url:url,type:document.getElementById('f-type').value.trim(),tags:document.getElementById('f-tags').value.trim(),note:document.getElementById('f-note').value.trim()})}).then(function(r){return r.json()}).then(function(d){ if(d.error){ alert(d.error); return } addbox.classList.remove('on'); ['f-name','f-url','f-type','f-tags','f-note'].forEach(function(id){document.getElementById(id).value=''}); load() });
  };
  q.addEventListener('input',render);
  load();
})();
</script></body></html>`;

export default defineChannel({
  routes: [
    GET("/eve/v1/web/app", async () => new Response(HTML, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } })),
    GET("/eve/v1/web/health", async () => Response.json({ ok: true, app: "shufang-agent-web" })),
    GET("/shelf", async () => new Response(SHELF_HTML, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } })),
    GET("/sites", async () => new Response(SITES_HTML, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } })),
    GET("/eve/v1/web/books", async () => {
      const all = getBooks();
      const books = all.map((b) => ({ ...bookStats(b), g1: (b as { g1?: string }).g1 || "#8d3b2c", g2: (b as { g2?: string }).g2 || "#c56a52" }));
      return Response.json({ count: books.length, books });
    }),
    GET("/eve/v1/web/sites", async (request) => {
      const q = new URL(request.url).searchParams.get("q") || "";
      const sites = searchSites(q);
      return Response.json({ count: sites.length, sites });
    }),
    POST("/eve/v1/web/sites", async (request) => {
      try {
        const body = (await request.json()) as { name?: string; url?: string; type?: string; note?: string; tags?: unknown };
        const site = addSite({ ...body, url: body.url || "" });
        return Response.json({ ok: true, site });
      } catch (e) {
        return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
      }
    }),
    DELETE("/eve/v1/web/sites/:id", async (_request, { params }) => {
      const ok = removeSite(params.id);
      return Response.json({ ok }, { status: ok ? 200 : 404 });
    }),
    POST("/eve/v1/web/asr", async (request) => {
      const key = process.env.DEEPSEEK_API_KEY;
      if (!key) return Response.json({ error: "DEEPSEEK_API_KEY missing" }, { status: 500 });
      try {
        const form = await request.formData();
        const file = form.get("file");
        if (!file || typeof file === "string") return Response.json({ error: "no audio file" }, { status: 400 });
        const up = new FormData();
        up.append("file", file, "voice.wav");
        const base = (process.env.DEEPSEEK_API_BASE || "https://api.deepseek.com").replace(/\/+$/, "");
        const r = await fetch(`${base}/v1/tools/asr`, {
          method: "POST",
          headers: { Authorization: `Bearer ${key}` },
          body: up,
          signal: AbortSignal.timeout(110_000),
        });
        const text = await r.text();
        if (!r.ok) return Response.json({ error: `DeepSeek ASR HTTP ${r.status}: ${text.slice(0, 200)}` }, { status: 502 });
        const data = JSON.parse(text) as { text?: string; duration_ms?: number };
        return Response.json({ text: data.text || "", duration_ms: data.duration_ms || 0 });
      } catch (e) {
        return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
      }
    }),
  ],
});
