import { getSettings } from './store'

/** Página do celular: HTML único, sem build, servida pelo PC. Sem template literals no JS interno. */
export function companionPage(): string {
  const name = getSettings().assistantName.replace(/[<>&"]/g, '')
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0d0f0e">
<meta name="apple-mobile-web-app-capable" content="yes">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="apple-touch-icon" href="/icon.png">
<title>${name}</title>
<style>
:root{--bg:#0d0f0e;--panel:#151816;--panel2:#1c201d;--line:#272c28;--text:#ece8dd;--muted:#8b928c;--accent:#f2d98d;--ink:#1d1a10;--leaf:#8fd6a8;--sky:#8cc4f2;--danger:#ff8a7a}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;height:100%;background:var(--bg);color:var(--text);font:15px/1.45 -apple-system,'Segoe UI',Roboto,sans-serif}
button,input,select{font:inherit;color:inherit}
.app{display:flex;flex-direction:column;height:100%;max-width:560px;margin:0 auto}
header{display:flex;align-items:center;gap:10px;padding:calc(14px + env(safe-area-inset-top)) 18px 10px}
.orb{width:14px;height:14px;border-radius:50%;background:radial-gradient(circle at 35% 35%,#fff6d8,var(--accent) 45%,#a8893a);box-shadow:0 0 10px rgba(242,217,141,.45)}
header strong{font-size:17px}
.conn{margin-left:auto;font-size:12px;color:var(--muted);display:flex;align-items:center;gap:6px}
.conn i{width:7px;height:7px;border-radius:50%;background:var(--danger)}
.conn.on i{background:var(--leaf)}
main{flex:1;overflow:auto;padding:6px 16px 16px}
.view{display:none;flex-direction:column;gap:14px}
.view.on{display:flex}
.card{background:var(--panel);border:1px solid var(--line);border-radius:18px;padding:16px}
h2{font-size:22px;margin:4px 0 0}
.muted{color:var(--muted)}
.np{display:flex;gap:14px;align-items:center}
.art{width:84px;height:84px;border-radius:12px;flex:none;background:linear-gradient(135deg,#2a2617,#1a2230);background-size:cover;background-position:center;display:grid;place-content:center;font-size:30px}
.np-meta{min-width:0;flex:1}
.np-app{font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted)}
.np-title{font-weight:600;font-size:17px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.np-artist{color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bar{height:4px;border-radius:2px;background:var(--line);margin-top:14px;overflow:hidden}
.bar i{display:block;height:100%;background:var(--accent);width:0}
.controls{display:flex;justify-content:center;gap:28px;margin-top:14px}
.controls button{background:none;border:0;width:52px;height:52px;border-radius:50%;display:grid;place-content:center}
.controls button.main{background:var(--accent);color:var(--ink)}
.controls svg{width:24px;height:24px}
.chips{display:flex;flex-wrap:wrap;gap:8px}
.chip{padding:9px 14px;border-radius:99px;border:1px solid var(--line);background:var(--panel);font-size:14px}
.msgs{display:flex;flex-direction:column;gap:8px}
.msg{max-width:85%;padding:9px 13px;border-radius:16px;background:var(--panel2);border:1px solid var(--line);white-space:pre-wrap}
.msg.user{align-self:flex-end;background:#2a2617;border-color:#463f24}
.w{background:linear-gradient(160deg,#1a2230,#141a22);border:1px solid #263244;border-radius:14px;padding:12px;max-width:85%}
.w-top{display:flex;justify-content:space-between;align-items:center}
.w-temp{font-size:28px;font-weight:600}
.w-hours{display:flex;justify-content:space-between;margin-top:8px;font-size:12px;color:var(--muted);text-align:center}
.w-hours b{display:block;color:var(--text)}
.composer{display:flex;gap:8px;padding:10px 16px calc(10px + env(safe-area-inset-bottom));border-top:1px solid var(--line);background:var(--bg)}
.composer input{flex:1;min-width:0;background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:12px 14px;outline:none}
.composer input:focus{border-color:var(--accent)}
.mic{flex:none;width:48px;border-radius:14px;border:1px solid var(--line);background:var(--panel);display:grid;place-content:center;color:var(--text)}
.mic svg{width:22px;height:22px}
.mic.rec{background:var(--leaf);border-color:var(--leaf);color:#0d0f0e;animation:pulse 1.1s ease-in-out infinite}
.mic.busy{opacity:.6}
@keyframes pulse{50%{transform:scale(1.08)}}
.voice-status{display:none;align-items:center;justify-content:center;gap:10px;padding:8px 16px 0;color:var(--muted);font-size:13px}
.voice-status.on{display:flex}
.lvl{display:flex;gap:3px;align-items:center;height:18px}.lvl i{width:3px;height:18px;border-radius:2px;background:var(--leaf);transform:scaleY(.15);transition:transform .08s}
.spk{background:none;border:0;color:var(--muted);padding:4px;display:grid;place-content:center}
.spk.on{color:var(--accent)}
.spk svg{width:20px;height:20px}
.send{background:var(--accent);color:var(--ink);border:0;border-radius:14px;padding:0 16px;font-weight:600}
.send:disabled{opacity:.5}
.hint{font-size:12px;color:var(--muted);text-align:center}
.list{display:flex;flex-direction:column}
.item{display:flex;justify-content:space-between;gap:10px;padding:11px 2px;border-bottom:1px solid var(--line)}
.row{display:flex;gap:8px}
.row input,.row select{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:11px 12px;outline:none}
.row input{flex:1;min-width:0}
nav{display:flex;border-top:1px solid var(--line);padding-bottom:env(safe-area-inset-bottom)}
nav button{flex:1;background:none;border:0;padding:12px 0 10px;color:var(--muted);font-size:12px;display:flex;flex-direction:column;align-items:center;gap:3px}
nav button.on{color:var(--accent)}
nav svg{width:21px;height:21px}
.err{color:var(--danger);font-size:13px}
.empty{padding:40px 10px;text-align:center}
.dots{display:inline-flex;gap:4px}.dots i{width:6px;height:6px;border-radius:50%;background:var(--muted);animation:b 1.2s infinite}.dots i:nth-child(2){animation-delay:.15s}.dots i:nth-child(3){animation-delay:.3s}
@keyframes b{0%,80%,100%{opacity:.25}40%{opacity:1}}
</style>
</head>
<body>
<div class="app">
  <header><span class="orb"></span><strong>${name}</strong><span class="conn" id="conn"><i></i><span>offline</span></span><button class="spk" id="spk" title="Falar as respostas"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 9h4l5-4v14l-5-4H4zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg></button></header>
  <main>
    <section class="view on" id="v-inicio">
      <h2 id="hello">Olá!</h2>
      <div class="card" id="np"></div>
      <div class="chips" id="quick"></div>
    </section>
    <section class="view" id="v-conversa">
      <div class="msgs" id="msgs"></div>
    </section>
    <section class="view" id="v-lembretes">
      <h2>Lembretes</h2>
      <div class="row"><input id="rem-text" placeholder="Do que lembrar?"><select id="rem-min"><option value="5">5 min</option><option value="15" selected>15 min</option><option value="30">30 min</option><option value="60">1 h</option><option value="180">3 h</option></select></div>
      <button class="send" style="padding:12px" id="rem-add">Criar lembrete</button>
      <div class="list" id="rems"></div>
    </section>
    <section class="view" id="v-token">
      <div class="empty"><h2>Conecte ao PC</h2><p class="muted">Abra ${name} no computador, vá em <b>Celular</b> e escaneie o QR Code com a câmera.</p></div>
    </section>
  </main>
  <div class="voice-status" id="vstatus"><span class="lvl" id="lvl"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span><span id="vtext">Ouvindo…</span></div>
  <form class="composer" id="composer"><button type="button" class="mic" id="mic" aria-label="Falar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button><input id="text" placeholder="Fale ou escreva para ${name}…" autocomplete="off"><button class="send" id="send">Enviar</button></form>
  <nav id="nav">
    <button data-v="inicio" class="on"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>Início</button>
    <button data-v="conversa"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-6.4A8 8 0 1 1 21 12z"/></svg>Conversa</button>
    <button data-v="lembretes"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0"/></svg>Lembretes</button>
  </nav>
</div>
<script>
(function(){
  var qs = new URLSearchParams(location.search);
  if (qs.get('t')) { try { localStorage.setItem('jasmim-token', qs.get('t')); } catch (e) {} history.replaceState(null, '', '/'); }
  var token = ''; try { token = localStorage.getItem('jasmim-token') || ''; } catch (e) {}
  var $ = function(id){ return document.getElementById(id); };
  var state = { history: [], reminders: [], media: null, userName: '' };
  var sending = false;
  var esc = function(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };
  var ICON = {
    prev: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h2v14H6zM20 5v14L9 12z"/></svg>',
    next: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M16 5h2v14h-2zM4 5v14l11-7z"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4v16l13-8z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>'
  };

  function api(path, body) {
    return fetch(path, { method: body ? 'POST' : 'GET', headers: { 'x-token': token, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
      .then(function(r){ return r.json().then(function(j){ if (!r.ok) throw new Error(j.error || 'erro'); return j; }); });
  }

  function show(v) {
    document.querySelectorAll('.view').forEach(function(el){ el.classList.toggle('on', el.id === 'v-' + v); });
    document.querySelectorAll('nav button').forEach(function(b){ b.classList.toggle('on', b.dataset.v === v); });
    if (v === 'conversa') setTimeout(function(){ $('msgs').lastElementChild && $('msgs').lastElementChild.scrollIntoView(); }, 30);
  }
  $('nav').addEventListener('click', function(e){ var b = e.target.closest('button'); if (b) show(b.dataset.v); });

  function renderMedia() {
    var m = state.media;
    if (!m) { $('np').innerHTML = '<div class="np"><div class="art">♪</div><div class="np-meta"><div class="np-title muted">Nada tocando</div><div class="np-artist">Toque algo no PC</div></div></div>'; return; }
    var pct = -1;
    if (m.art && !/^(https:\\/\\/|data:image\\/)/.test(m.art)) m.art = '';
    if (m.duration > 0) { var pos = m.position + (m.playing ? (Date.now() - m.positionAt) / 1000 : 0); if (pos <= m.duration + 2) pct = Math.min(100, pos / m.duration * 100); }
    $('np').innerHTML =
      '<div class="np"><div class="art" style="' + (m.art ? "background-image:url('" + esc(m.art) + "')" : '') + '">' + (m.art ? '' : '♪') + '</div>' +
      '<div class="np-meta"><div class="np-app">' + esc(m.app) + '</div><div class="np-title">' + esc(m.title) + '</div><div class="np-artist">' + esc(m.artist) + '</div></div></div>' +
      (pct >= 0 ?'<div class="bar"><i style="width:' + pct + '%"></i></div>' : '') +
      '<div class="controls"><button data-a="prev">' + ICON.prev + '</button><button class="main" data-a="toggle">' + (m.playing ? ICON.pause : ICON.play) + '</button><button data-a="next">' + ICON.next + '</button></div>';
  }
  $('np').addEventListener('click', function(e){ var b = e.target.closest('button[data-a]'); if (b) api('/api/media', { action: b.dataset.a }).catch(function(){}); });

  function weather(c) {
    return '<div class="w"><div class="w-top"><div><div class="w-temp">' + c.icon + ' ' + c.temp + '°</div><div class="muted">' + esc(c.desc) + '</div></div><div class="muted" style="text-align:right"><b style="color:var(--text)">' + esc(c.city) + '</b><br>' + c.max + '° / ' + c.min + '°</div></div>' +
      '<div class="w-hours">' + c.hours.map(function(h){ return '<div>' + h.label + '<br>' + h.icon + '<b>' + h.temp + '°</b></div>'; }).join('') + '</div></div>';
  }

  function renderChat() {
    var html = state.history.map(function(m){
      return '<div class="msg ' + (m.role === 'user' ? 'user' : '') + '">' + esc(m.content) + '</div>' + (m.card && m.card.type === 'weather' ? weather(m.card) : '');
    }).join('');
    if (sending) html += '<div class="msg"><span class="dots"><i></i><i></i><i></i></span></div>';
    if (!html) html = '<p class="muted empty">Escreva ou use o microfone do teclado para ditar.</p>';
    $('msgs').innerHTML = html;
    var last = $('msgs').lastElementChild; if (last) last.scrollIntoView();
  }

  function renderReminders() {
    $('rems').innerHTML = state.reminders.length ? state.reminders.map(function(r){
      return '<div class="item"><span>' + esc(r.text) + '</span><span class="muted">' + new Date(r.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) + '</span></div>';
    }).join('') : '<p class="muted">Nenhum lembrete pendente.</p>';
  }

  function render() {
    var h = new Date().getHours();
    $('hello').textContent = (h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite') + (state.userName && state.userName !== 'você' ? ', ' + state.userName : '') + '!';
    renderMedia(); renderChat(); renderReminders();
  }

  ['Como está o tempo?', 'Que música é essa?', 'Próxima música', 'Me lembra de beber água em 30 minutos'].forEach(function(q){
    var b = document.createElement('button'); b.className = 'chip'; b.textContent = q;
    b.onclick = function(){ send(q); }; $('quick').appendChild(b);
  });

  function send(text) {
    if (!text || sending) return;
    sending = true; $('send').disabled = true;
    state.history = state.history.concat([{ role: 'user', content: text }]);
    show('conversa'); renderChat();
    api('/api/ask', { text: text }).then(function(r){
      if (r.error) state.history = state.history.concat([{ role: 'assistant', content: '⚠ ' + r.error }]);
    }).catch(function(e){ state.history = state.history.concat([{ role: 'assistant', content: '⚠ ' + e.message }]); })
      .then(function(){ sending = false; $('send').disabled = false; return load(); });
  }
  $('composer').addEventListener('submit', function(e){ e.preventDefault(); var t = $('text').value.trim(); $('text').value = ''; send(t); });

  $('rem-add').onclick = function(){
    var t = $('rem-text').value.trim(); if (!t) return;
    api('/api/reminder', { text: t, minutes: Number($('rem-min').value) }).then(function(){ $('rem-text').value = ''; load(); });
  };

  // ---------- respostas faladas ----------
  var speakOn = true; try { speakOn = localStorage.getItem('jasmim-speak') !== '0'; } catch (e) {}
  function paintSpk() { $('spk').classList.toggle('on', speakOn); }
  paintSpk();
  $('spk').onclick = function(){ speakOn = !speakOn; try { localStorage.setItem('jasmim-speak', speakOn ? '1' : '0'); } catch (e) {} paintSpk(); if (!speakOn) { speechSynthesis.cancel(); player.pause(); } };
  var player = new Audio();
  function say(text) {
    if (!speakOn || !text) return;
    // voz neural gerada no PC; se não vier, usa a voz do celular
    fetch('/api/tts', { method: 'POST', headers: { 'x-token': token, 'content-type': 'application/json' }, body: JSON.stringify({ text: text }) })
      .then(function(r){ if (r.status !== 200) throw new Error('sem voz neural'); return r.blob(); })
      .then(function(b){ player.src = URL.createObjectURL(b); return player.play(); })
      .catch(function(){ sayLocal(text); });
  }
  function sayLocal(text) {
    if (!window.speechSynthesis) return;
    speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(text); u.lang = 'pt-BR';
    var v = speechSynthesis.getVoices().filter(function(x){ return x.lang && x.lang.indexOf('pt') === 0; })[0];
    if (v) u.voice = v;
    speechSynthesis.speak(u);
  }

  // ---------- microfone (precisa de HTTPS) ----------
  var rec = null, recStream = null, recCtx = null, recTimer = 0, chunks = [], cancelled = false;
  function vstatus(text, on) { $('vstatus').classList.toggle('on', !!on); $('vtext').textContent = text || ''; }
  function stopTracks() {
    clearInterval(recTimer);
    if (recStream) recStream.getTracks().forEach(function(t){ t.stop(); });
    if (recCtx) recCtx.close();
    recStream = null; recCtx = null;
    document.querySelectorAll('#lvl i').forEach(function(i){ i.style.transform = 'scaleY(.15)'; });
  }
  function startRec() {
    if (!window.isSecureContext || !navigator.mediaDevices || !window.MediaRecorder) {
      alert('O microfone precisa de HTTPS. Abra o link do QR Code (https://) e aceite o aviso de certificado.');
      return;
    }
    speechSynthesis.cancel(); player.pause();
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }).then(function(stream){
      recStream = stream; chunks = []; cancelled = false;
      var mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg'].filter(function(m){ return MediaRecorder.isTypeSupported(m); })[0] || '';
      rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      rec.ondataavailable = function(e){ if (e.data.size) chunks.push(e.data); };
      rec.onstop = function(){
        var type = (rec.mimeType || mime || 'audio/webm');
        rec = null; stopTracks(); $('mic').classList.remove('rec');
        if (cancelled || !chunks.length) { vstatus('', false); return; }
        sendVoice(new Blob(chunks, { type: type }));
      };
      // detecção de fim de fala, igual à barra do PC
      recCtx = new (window.AudioContext || window.webkitAudioContext)();
      var an = recCtx.createAnalyser(); an.fftSize = 1024;
      recCtx.createMediaStreamSource(stream).connect(an);
      var buf = new Float32Array(an.fftSize), started = Date.now(), spoke = false, lastLoud = started, bars = document.querySelectorAll('#lvl i'), hist = [0,0,0,0,0,0,0];
      recTimer = setInterval(function(){
        an.getFloatTimeDomainData(buf);
        var sum = 0; for (var i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        var rms = Math.sqrt(sum / buf.length), now = Date.now();
        hist.shift(); hist.push(Math.min(1, rms * 9));
        bars.forEach(function(b, i){ b.style.transform = 'scaleY(' + (0.15 + hist[i] * 0.85) + ')'; });
        if (rms > 0.035) { spoke = true; lastLoud = now; }
        if ((spoke && now - lastLoud > 1400) || now - started > 30000) stopRec();
        else if (!spoke && now - started > 7000) { cancelled = true; stopRec(); vstatus('Não ouvi nada.', true); setTimeout(function(){ vstatus('', false); }, 2000); }
      }, 50);
      rec.start(250);
      $('mic').classList.add('rec');
      vstatus('Ouvindo… toque de novo para enviar', true);
    }).catch(function(e){ alert('Sem acesso ao microfone: ' + e.message); });
  }
  function stopRec() { if (rec && rec.state !== 'inactive') rec.stop(); }
  function sendVoice(blob) {
    sending = true; $('mic').classList.add('busy'); $('send').disabled = true;
    vstatus('Entendendo…', true);
    show('conversa'); renderChat();
    fetch('/api/voice', { method: 'POST', headers: { 'x-token': token, 'content-type': blob.type }, body: blob })
      .then(function(r){ return r.json(); })
      .then(function(r){
        if (r.error) { state.history = state.history.concat([{ role: 'assistant', content: '⚠ ' + r.error }]); return; }
        say(r.reply);
      })
      .catch(function(e){ state.history = state.history.concat([{ role: 'assistant', content: '⚠ ' + e.message }]); })
      .then(function(){ sending = false; $('mic').classList.remove('busy'); $('send').disabled = false; vstatus('', false); return load(); });
  }
  $('mic').onclick = function(){ if (sending) return; if (rec) stopRec(); else startRec(); };

  function load() {
    return api('/api/state').then(function(s){ state = s; render(); }).catch(function(e){ if (/Token/.test(e.message)) needToken(); });
  }
  function needToken() { show('token'); $('nav').style.display = 'none'; $('composer').style.display = 'none'; }

  function connect() {
    var es = new EventSource('/api/events?t=' + encodeURIComponent(token));
    es.onopen = function(){ $('conn').classList.add('on'); $('conn').lastElementChild.textContent = 'conectado'; load(); };
    es.onerror = function(){ $('conn').classList.remove('on'); $('conn').lastElementChild.textContent = 'reconectando'; };
    es.addEventListener('changed', function(){ if (!sending) load(); });
    es.addEventListener('media', function(e){ state.media = JSON.parse(e.data) || null; renderMedia(); });
  }

  if (!token) needToken(); else { load(); connect(); setInterval(renderMedia, 1000); }
})();
</script>
</body>
</html>`
}
