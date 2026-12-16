/* 🎙️ المحادثة الصوتية مع «مرشدي» (v166 — طلب المالك 1 ديسمبر 2026: «شات صوتي بين الطالب والمساعد… بطريقة كويسة وفنانة»)  i18n:skip (كل نص هنا بالعربي والإنجليزي في نفس السطر: tr(ar, en))
   ينفتح فوق محادثة المرشد (assets/ai.js يحمّله أول ما يضغط الطالب زر الميكروفون) ويشتغل بدون ضغط:
   1) يسمع: الميكروفون + كاشف كلام بسيط (يعرف متى بدأ ومتى سكت) → WAV 16kHz → POST /ai/stt (Whisper على Workers AI)
   2) يفكر: النص يروح للمرشد نفسه (نفس خيط المحادثة، علامة voice = رد قصير محكي) والرد يكتب في المحادثة مثل العادة
   3) يتكلم: كل جملة أول ما تكتمل تنقرأ — بالصوت الطبيعي (POST /ai/tts) إذا مفعّل له، وإلا بصوت الجهاز (speechSynthesis، مجاني)
   4) يرجع يسمع لحاله. الضغط على الدائرة وهو يتكلم = يقاطعه ويسمعك. ⏸ = وقفة، ✕ = إنهاء (المحادثة المكتوبة تبقى).
   آيفون: الميكروفون يتقفل قبل ما يتكلم (لو بقي شغّال يطلع الصوت من سماعة المكالمات واطي)، ونفس عنصر الصوت يتفتح بضغطة الطالب الأولى. */
(function () {
  'use strict';
  if (window.QGV) return;
  const A = () => window.QGAI && QGAI.vx;
  const EN = () => !!(window.QGL && QGL.en);                       // لغة واجهة الموقع
  const tr = (ar, en) => EN() ? en : ar;                           // i18n:skip
  const SL = () => (A() && A().lang()) === 'en' ? 'en' : 'ar';    // لغة الكلام (لغة رد المساعد)
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const RM = !!(window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches);
  const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  const SPARK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 2.6l1.95 5.45 5.45 1.95-5.45 1.95L11 17.4l-1.95-5.45L3.6 10l5.45-1.95z" fill="currentColor"/><path d="M18.6 14.2l.85 2.15 2.15.85-2.15.85-.85 2.15-.85-2.15-2.15-.85 2.15-.85z" fill="#F2B33D"/></svg>';
  const I_PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
  const I_PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0v-5a3 3 0 0 1 3-3zM6 11.5a6 6 0 0 0 12 0M12 17.5V21" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
  const I_END = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
  const I_RE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4.5v4h4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const I_KB = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M7 10h.01M10.5 10h.01M14 10h.01M17 10h.01M8 14h8" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';

  // ---------- 🗣 تنظيف النص قبل ما ينقرأ ----------
  function speakable(s, lg) {
    const ar = lg !== 'en';
    s = String(s || '')
      .replace(/\{\{[^}]*\}\}/g, ' ')
      .replace(/\*\*|__|`|#{1,6}\s?/g, '')
      .replace(/^\s*(?:[-•*]|\d{1,2}[).\-])\s+/gm, '')
      .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}\u{2B50}\u{2705}\u{274C}]/gu, '')
      .replace(/\s*[←→⇐⇒]\s*/g, '، ')
      .replace(/(\d+)\s*\/\s*(\d+)/g, ar ? '$1 على $2' : '$1 over $2')
      .replace(/\^\s*2\b|²/g, ar ? ' تربيع' : ' squared').replace(/\^\s*3\b|³/g, ar ? ' تكعيب' : ' cubed')
      .replace(/\^\s*\(?(-?\w+)\)?/g, ar ? ' أس $1' : ' to the power $1')
      .replace(/√\s*/g, ar ? 'الجذر التربيعي ل' : 'the square root of ')
      .replace(/\s*=\s*/g, ar ? ' يساوي ' : ' equals ').replace(/\s*[×✕]\s*/g, ar ? ' ضرب ' : ' times ').replace(/\s*÷\s*/g, ar ? ' على ' : ' divided by ')
      .replace(/(\d)\s*\+\s*(\d)/g, ar ? '$1 زائد $2' : '$1 plus $2').replace(/(\d)\s*[−-]\s*(\d)/g, ar ? '$1 ناقص $2' : '$1 minus $2')
      .replace(/(\d)\s*%/g, ar ? '$1 بالمية' : '$1 percent')
      .replace(/[<>|\[\]{}]/g, ' ')
      .replace(/\s+/g, ' ').trim();
    return /[\p{L}\p{N}]/u.test(s) ? s : '';
  }
  // يقسم النص اللي يوصل بالبث إلى جمل جاهزة للقراءة (الجملة الأولى تطلع بسرعة، والباقي أطول شوي عشان الصوت يكون طبيعي)
  function cutter() {
    let buf = '', first = true;
    return {
      push(t) {
        buf += t; const out = [];
        for (;;) {
          const min = first ? 18 : 60;
          const re = /[.!؟?\n]+|،\s|:\s/g; let m, cut = -1;
          while ((m = re.exec(buf))) { if (m.index + m[0].length >= min) { cut = m.index + m[0].length; break; } }
          if (cut < 0 && buf.length > 260) { const sp = buf.lastIndexOf(' ', 220); cut = sp > 40 ? sp + 1 : -1; }
          if (cut < 0) break;
          out.push(buf.slice(0, cut)); buf = buf.slice(cut); first = false;
        }
        return out;
      },
      end() { const r = buf; buf = ''; return r.trim() ? [r] : []; },
    };
  }

  // ---------- 🔊 الكلام: صوت طبيعي من الخادم أو صوت الجهاز ----------
  let VOICES = [];
  function loadVoices() { try { VOICES = (window.speechSynthesis && speechSynthesis.getVoices()) || []; } catch (e) { VOICES = []; } }
  if (window.speechSynthesis) { loadVoices(); try { speechSynthesis.addEventListener('voiceschanged', loadVoices); } catch (e) {} }
  function pickVoice(lg) {
    if (!VOICES.length) loadVoices();
    const want = lg === 'en' ? /^en/i : /^ar/i;
    let best = null, bs = -1;
    for (const v of VOICES) {
      if (!want.test(v.lang || '')) continue;
      let s = 0; const n = v.name || '';
      if (lg === 'en' ? /en[-_]US/i.test(v.lang) : /ar[-_]SA/i.test(v.lang)) s += 5;
      if (/natural|neural|online|premium|enhanced|siri/i.test(n)) s += 4;
      if (/google/i.test(n)) s += 2;
      if (/hamed|zariyah|majed|maged|naayf|laila|tarik/i.test(n)) s += 1;
      if (s > bs) { bs = s; best = v; }
    }
    return best;
  }
  const hasDeviceVoice = lg => !!(window.speechSynthesis && window.SpeechSynthesisUtterance) && (!!pickVoice(lg) || !VOICES.length);

  // ---------- الحالة ----------
  let V = null;   // الجلسة المفتوحة
  const ST_TXT = {
    idle: () => tr('اضغط على الدائرة وتكلّم', 'Tap the circle and talk'),
    listen: () => tr('أسمعك… تكلّم', 'Listening… go ahead'),
    heard: () => tr('سمعتك، لحظة…', 'Got it, one moment…'),
    think: () => tr('أفكر…', 'Thinking…'),
    speak: () => tr('يتكلم… اضغط الدائرة لو تبي تقاطعه', 'Speaking… tap the circle to interrupt'),
    pause: () => tr('متوقف مؤقتاً', 'Paused'),
  };

  function open() {
    const vx = A(); if (!vx) return;
    const panel = vx.panel(); if (!panel) return;
    if (V) return;
    const p = panel.querySelector('.qgai-p'); if (!p) return;
    const el = document.createElement('div'); el.className = 'qgv'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', tr('محادثة صوتية مع مرشدك', 'Voice chat with your advisor'));
    el.innerHTML = `<div class="qgv-bg" aria-hidden="true"></div>
      <div class="qgv-top"><button type="button" class="qgv-kb" aria-label="${tr('رجوع للكتابة', 'Back to typing')}" title="${tr('رجوع للكتابة', 'Back to typing')}">${I_KB}</button>
        <div class="qgv-tt"><b>${tr('مكالمة مع مرشدك', 'Call with your advisor')}</b><small><span class="qgv-dot"></span><span class="qgv-tm">0:00</span><span class="qgv-vo"></span></small></div>
        <span class="qgv-sp"></span></div>
      <div class="qgv-stage">
        <button type="button" class="qgv-orb" aria-label="${tr('تكلّم', 'Talk')}"><canvas aria-hidden="true"></canvas><span class="qgv-core">${SPARK}</span></button>
        <div class="qgv-st" aria-live="polite"></div>
        <div class="qgv-cap" aria-live="polite"><p class="qgv-you" dir="auto"></p><p class="qgv-ai" dir="auto"></p></div>
      </div>
      <div class="qgv-bar">
        <button type="button" class="qgv-b qgv-pz"><span class="qgv-i">${I_PAUSE}</span><small>${tr('وقفة', 'Pause')}</small></button>
        <button type="button" class="qgv-b qgv-end"><span class="qgv-i">${I_END}</span><small>${tr('إنهاء', 'End')}</small></button>
        <button type="button" class="qgv-b qgv-re" disabled><span class="qgv-i">${I_RE}</span><small>${tr('أعد الرد', 'Replay')}</small></button>
      </div>`;
    p.appendChild(el);
    V = { el, p, st: '', t0: Date.now(), tm: 0, lvl: 0, tl: 0, raf: 0, gen: 0, q: [], playing: null, ended: true, last: '', tries: 0,
      cloud: !!vx.tts(), lg: SL(), audio: null, ctx: null, mic: null, wake: null, paused: false };
    // 🔓 كل الصوت يتفتح هنا (ضغطة الطالب): AudioContext للميكروفون، عنصر الصوت للصوت الطبيعي، وصوت الجهاز
    try { const C = window.AudioContext || window.webkitAudioContext; V.ctx = new C(); if (V.ctx.state === 'suspended') V.ctx.resume(); } catch (e) { V.ctx = null; }
    try { V.audio = new Audio(); V.audio.setAttribute('playsinline', ''); V.audio.preload = 'auto';
      V.audio.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA='; const pr = V.audio.play(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) {}
    try { if (window.speechSynthesis) { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } } catch (e) {}
    try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then(w => { if (V) V.wake = w; else w.release(); }).catch(() => {}); } catch (e) {}
    vo();
    el.querySelector('.qgv-orb').onclick = orbTap;
    el.querySelector('.qgv-end').onclick = () => close();
    el.querySelector('.qgv-kb').onclick = () => close();
    el.querySelector('.qgv-pz').onclick = () => V && (V.paused ? resume() : pause());
    el.querySelector('.qgv-re').onclick = () => { if (!V || !V.last) return; stopSpeak(); const c = cutter(); say([...c.push(V.last), ...c.end()], true); };
    el.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); } });
    document.addEventListener('visibilitychange', onVis);
    requestAnimationFrame(() => { el.classList.add('in'); el.querySelector('.qgv-orb').focus({ preventScroll: true }); });
    V.tm = setInterval(tick, 1000); draw();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { set('idle'); note(tr('متصفحك ما يدعم الميكروفون. جرّب Safari أو Chrome.', 'Your browser has no microphone support. Try Safari or Chrome.')); return; }
    listen();
  }
  function vo() { if (!V) return; const b = V.el.querySelector('.qgv-vo'); b.textContent = V.cloud ? tr(' · صوت طبيعي', ' · natural voice') : ''; }
  function tick() { if (!V) return; const s = Math.floor((Date.now() - V.t0) / 1000); V.el.querySelector('.qgv-tm').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function onVis() { if (document.hidden && V && !V.paused) pause(); }
  function set(st) {
    if (!V) return; V.st = st; V.el.dataset.st = st;
    V.el.querySelector('.qgv-st').textContent = (ST_TXT[st] || ST_TXT.idle)();
    const orb = V.el.querySelector('.qgv-orb');
    orb.setAttribute('aria-label', st === 'listen' ? tr('خلصت كلامي', 'I am done talking') : st === 'speak' ? tr('قاطعه وتكلّم', 'Interrupt and talk') : tr('تكلّم', 'Talk'));
    const pz = V.el.querySelector('.qgv-pz'); pz.querySelector('.qgv-i').innerHTML = V.paused ? I_PLAY : I_PAUSE; pz.querySelector('small').textContent = V.paused ? tr('كمّل', 'Resume') : tr('وقفة', 'Pause');
    V.el.querySelector('.qgv-re').disabled = !V.last || st === 'think' || st === 'heard';
    if (navigator.vibrate && (st === 'listen')) try { navigator.vibrate(8); } catch (e) {}
  }
  function note(t) { if (!V) return; const c = V.el.querySelector('.qgv-ai'); c.textContent = t; c.classList.add('on', 'nt'); }
  function capYou(t) { if (!V) return; const c = V.el.querySelector('.qgv-you'); c.textContent = t ? '“' + t + '”' : ''; c.classList.toggle('on', !!t); }
  function capAi(t) { if (!V) return; const c = V.el.querySelector('.qgv-ai'); c.classList.remove('nt'); c.textContent = t || ''; c.classList.toggle('on', !!t); }

  function orbTap() {
    if (!V) return;
    if (V.paused) return resume();
    if (V.st === 'listen') return finishListen(true);
    if (V.st === 'speak' || V.st === 'think') { stopSpeak(); return listen(); }
    if (V.st === 'idle') return listen();
  }
  function pause() { if (!V) return; V.paused = true; V.gen++; stopMic(); stopSpeak(); set('pause'); }
  function resume() { if (!V) return; V.paused = false; listen(); }
  function close() {
    if (!V) return; const v = V; V = null;
    v.gen++; clearInterval(v.tm); cancelAnimationFrame(v.raf);
    stopMicOf(v); try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) {}
    try { if (v.audio) { v.audio.pause(); v.audio.removeAttribute('src'); } } catch (e) {}
    for (const it of v.q) if (it.url) URL.revokeObjectURL(it.url);
    try { v.ctx && v.ctx.close(); } catch (e) {}
    try { v.wake && v.wake.release(); } catch (e) {}
    try { if (navigator.audioSession) navigator.audioSession.type = 'auto'; } catch (e) {}
    const vx = A(); if (vx) vx.set(null);
    document.removeEventListener('visibilitychange', onVis);
    v.el.classList.remove('in'); setTimeout(() => v.el.remove(), 200);
    const ta = v.p.querySelector('textarea'); const fine = !window.matchMedia || matchMedia('(pointer:fine)').matches;
    if (ta && fine) ta.focus({ preventScroll: true }); else { const m = v.p.querySelector('.qgh-mic'); if (m) m.focus({ preventScroll: true }); }
  }

  // ---------- 🎧 السماع + كاشف الكلام ----------
  async function listen() {
    if (!V || V.paused) return;
    stopSpeak(); const g = ++V.gen; capAi(''); set('listen');
    try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; } catch (e) {}
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }); }
    catch (e) {
      if (!V || g !== V.gen) return; set('idle');
      const den = e && /NotAllowed|Security|Permission/i.test(e.name || '');
      note(den ? tr('ما عندي إذن الميكروفون. اسمح له من إعدادات المتصفح أو التطبيق، وبعدها اضغط الدائرة.', 'No microphone permission. Allow it in your browser or app settings, then tap the circle.')
        : tr('ما قدرت أفتح الميكروفون. تأكد إنه مو مستخدم في تطبيق ثاني واضغط الدائرة.', 'Could not open the microphone. Make sure no other app uses it, then tap the circle.'));
      return;
    }
    if (!V || g !== V.gen) { stream.getTracks().forEach(t => t.stop()); return; }
    try { if (!V.ctx || V.ctx.state === 'closed') { const C = window.AudioContext || window.webkitAudioContext; V.ctx = new C(); } if (V.ctx.state !== 'running') await V.ctx.resume(); } catch (e) {}
    const ctx = V.ctx; if (!ctx) { stream.getTracks().forEach(t => t.stop()); set('idle'); return; }
    const src = ctx.createMediaStreamSource(stream), proc = ctx.createScriptProcessor(4096, 1, 1), mute = ctx.createGain(); mute.gain.value = 0;
    src.connect(proc); proc.connect(mute); mute.connect(ctx.destination);
    const M = V.mic = { stream, src, proc, mute, rate: ctx.sampleRate, chunks: [], pre: [], t0: performance.now(), floor: 0, nf: 0, talk: false, loud: 0, quiet: 0, dur: 0, done: false };
    const fr = 4096 / M.rate * 1000;   // مدة كل قطعة بالملي ثانية
    proc.onaudioprocess = e => {
      if (!V || V.mic !== M || M.done) return;
      const d = new Float32Array(e.inputBuffer.getChannelData(0)); let s = 0; for (let i = 0; i < d.length; i += 2) s += d[i] * d[i]; const rms = Math.sqrt(s / (d.length / 2));
      V.tl = Math.min(1, rms * 9);
      const el = performance.now() - M.t0;
      if (el < 260) { M.floor = (M.floor * M.nf + rms) / (M.nf + 1); M.nf++; return; }
      const thr = Math.max(0.011, M.floor * 2.6);
      if (!M.talk) {
        M.pre.push(d); if (M.pre.length > 4) M.pre.shift();
        if (rms > thr) { if (++M.loud >= 2) { M.talk = true; M.chunks = M.pre.slice(); M.pre = []; M.dur = M.chunks.length * fr; V.el.classList.add('hear'); } }
        else { M.loud = 0; M.floor = M.floor * 0.97 + rms * 0.03; }
        if (el > 9000) { M.done = true; stopMic(); if (V) { set('idle'); V.tl = 0; } }
        return;
      }
      M.chunks.push(d); M.dur += fr;
      if (rms > thr * 0.8) M.quiet = 0; else M.quiet += fr;
      if (M.quiet > 1050 || M.dur > 24000) finishListen(false);
    };
  }
  function stopMicOf(v) {
    const M = v && v.mic; if (!M) return; v.mic = null; M.done = true;
    try { M.proc.onaudioprocess = null; M.src.disconnect(); M.proc.disconnect(); M.mute.disconnect(); } catch (e) {}
    try { M.stream.getTracks().forEach(t => t.stop()); } catch (e) {}
    if (v.el) v.el.classList.remove('hear');
  }
  function stopMic() { stopMicOf(V); }
  async function finishListen(manual) {
    if (!V || !V.mic) return; const M = V.mic, g = V.gen;
    if (M.done) return; M.done = true;
    const chunks = M.talk ? M.chunks : manual ? M.pre : [], rate = M.rate; stopMic(); V.tl = 0;
    if (!chunks.length) { set('idle'); return; }
    set('heard');
    const wav = encodeWav(chunks, rate);
    const vx = A(); let j = null;
    try {
      const r = await fetch(vx.api() + 'ai/stt', { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ session: vx.session(), app: vx.app() || undefined, audio: wav, lang: SL() }) });
      j = await r.json();
    } catch (e) { j = null; }
    if (!V || g !== V.gen) return;
    if (!j || !j.ok) {
      if (j && (j.error === 'session' || j.error === 'kicked')) { close(); return; }
      set('idle'); note((j && j.msg) || tr('تعذّر الاتصال، تأكد من النت واضغط الدائرة.', 'Connection failed. Check your internet and tap the circle.')); return;
    }
    const text = String(j.text || '').trim();
    if (!text) {
      if (++V.tries <= 2) { capYou(''); note(tr('ما سمعتك زين، عيدها لو سمحت.', "I didn't catch that, say it again please.")); return setTimeout(() => { if (V && g === V.gen) listen(); }, 900); }
      V.tries = 0; set('idle'); return;
    }
    V.tries = 0; capYou(text); ask(text);
  }
  // WAV 16-bit mono 16kHz (Whisper يبيها كذا، والملف يصغر للثلث)
  function encodeWav(chunks, rate) {
    let n = 0; for (const c of chunks) n += c.length;
    const all = new Float32Array(n); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
    const R = 16000, ratio = rate / R, len = Math.floor(n / ratio), pcm = new Int16Array(len);
    for (let i = 0; i < len; i++) {
      const a = Math.floor(i * ratio), b = Math.min(n, Math.floor((i + 1) * ratio)); let s = 0, k = 0;
      for (let j = a; j < b; j++) { s += all[j]; k++; } const v = Math.max(-1, Math.min(1, k ? s / k : all[a] || 0));
      pcm[i] = v < 0 ? v * 0x8000 : v * 0x7FFF;
    }
    const buf = new ArrayBuffer(44 + pcm.length * 2), dv = new DataView(buf), w = (p, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(p + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); dv.setUint32(4, 36 + pcm.length * 2, true); w(8, 'WAVE'); w(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, R, true); dv.setUint32(28, R * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, pcm.length * 2, true);
    new Int16Array(buf, 44).set(pcm);
    const u8 = new Uint8Array(buf); let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  }

  // ---------- 💬 نرسل للمرشد ونقرأ الرد أول بأول ----------
  function ask(text) {
    const vx = A(); if (!V || !vx) return; const g = V.gen;
    set('think'); capAi(''); V.lg = SL();
    const cut = cutter(); let full = '', spoke = false;
    V.q = []; V.ended = false;
    vx.set({
      t: chunk => { if (!V || g !== V.gen) return; full += chunk; const ss = cut.push(chunk); if (ss.length) { spoke = true; say(ss); } },
      end: res => {
        if (!V || g !== V.gen) return; vx.set(null);
        const rest = cut.end(); V.ended = true;
        if (res && res.err && !full.trim()) { say([res.err]); V.last = res.err; return; }
        if (rest.length) say(rest);
        V.last = full; if (!spoke && !rest.length && !V.q.length && !V.playing) after();
      },
    });
    if (!vx.send(text)) { vx.set(null); set('idle'); note(tr('لحظة، المرشد يكمل رده الأول.', 'One moment, the advisor is still answering.')); }
  }
  // يضيف جمل لطابور الكلام (الصوت الطبيعي يتجهز مقدماً: جملتين قدام اللي يشتغل)
  function say(list, replay) {
    if (!V) return;
    if (replay) { V.q = []; V.ended = true; }
    for (const raw of list) { const t = speakable(raw, V.lg); if (!t) continue; V.q.push({ t, cap: String(raw).replace(/\{\{[^}]*\}\}/g, '').replace(/\*\*/g, '').trim() }); }
    prefetch(); if (!V.playing) next();
  }
  function prefetch() {
    if (!V || !V.cloud) return; let n = 0; const vx = A(), g = V.gen;
    for (const it of V.q) {
      if (n >= 2) break; n++;
      if (it.p) continue;
      it.p = fetch(vx.api() + 'ai/tts', { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ session: vx.session(), app: vx.app() || undefined, text: it.t, lang: V.lg, prev: V.prevT || '' }) })
        .then(async r => { if (!/audio/.test(r.headers.get('content-type') || '')) { const j = await r.json().catch(() => ({})); throw new Error(j.error || 'tts'); } return r.blob(); })
        .then(b => { if (!V || g !== V.gen) return null; it.url = URL.createObjectURL(b); return it.url; })
        .catch(e => { if (V && /^(device|cap|tts|off)$/.test(e.message)) { V.cloud = false; vo(); } return null; });
      V.prevT = it.t;
    }
  }
  async function next() {
    if (!V) return; const g = V.gen;
    const it = V.q.shift();
    if (!it) { V.playing = null; if (V.ended) after(); return; }
    V.playing = it; set('speak'); capAi(it.cap);
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    prefetch();
    let url = null; if (it.p) url = await it.p;
    if (!V || g !== V.gen) return;
    const done = () => { if (!V || g !== V.gen || V.playing !== it) return; if (it.url) { URL.revokeObjectURL(it.url); it.url = null; } V.playing = null; next(); };
    if (url && V.audio) {
      const a = V.audio; a.onended = done; a.onerror = () => { deviceSay(it, done); };
      a.src = url; a.playbackRate = 1;
      try { await a.play(); } catch (e) { deviceSay(it, done); }
      return;
    }
    deviceSay(it, done);
  }
  function deviceSay(it, done) {
    if (!V) return;
    if (!hasDeviceVoice(V.lg)) {   // ما فيه صوت عربي في الجهاز: نعرض الجملة ونعطيه وقت يقراها
      if (!V.warned) { V.warned = 1; V.el.querySelector('.qgv-vo').textContent = tr(' · جهازك ما فيه صوت عربي: اقرأ الرد', ' · no voice on this device: read the reply'); }
      setTimeout(done, Math.min(9000, 1200 + it.t.length * 55)); return;
    }
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(it.t), v = pickVoice(V.lg);
      if (v) u.voice = v; u.lang = v ? v.lang : V.lg === 'en' ? 'en-US' : 'ar-SA';
      u.rate = IOS ? 1 : 1.02; u.pitch = 1;
      u.onboundary = () => { if (V) V.tl = 0.55 + Math.random() * 0.45; };
      let fin = false; const f = () => { if (fin) return; fin = true; clearTimeout(guard); done(); };
      u.onend = f; u.onerror = f;
      const guard = setTimeout(f, 4000 + it.t.length * 140);   // بعض المتصفحات ما تطلق onend
      V.utt = u; speechSynthesis.speak(u);
    } catch (e) { setTimeout(done, 400); }
  }
  function stopSpeak() {
    if (!V) return; V.gen++; V.q = []; V.playing = null; V.ended = true;
    const vx = A(); if (vx) vx.set(null);
    try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) {}
    try { if (V.audio) { V.audio.onended = null; V.audio.onerror = null; V.audio.pause(); } } catch (e) {}
  }
  // خلص الرد: يرجع يسمع لحاله (إلا لو وقّف أو المرشد خلص رصيده)
  function after() {
    if (!V || V.paused) return; const vx = A();
    if (vx && vx.blocked()) { set('idle'); return; }
    setTimeout(() => { if (V && !V.paused && !V.playing && (V.st === 'speak' || V.st === 'think')) listen(); }, 350);
  }

  // ---------- 🎨 الدائرة المتحركة ----------
  const PAL = { idle: ['#9DB4F5', '#3B63C9'], listen: ['#3F7BFF', '#1A3C9E'], heard: ['#5A7DF0', '#24308F'], think: ['#6B5CF0', '#1E3FA8'], speak: ['#F2B33D', '#2F62E0'], pause: ['#A9B4CC', '#5D6B8A'] };
  function draw() {
    if (!V) return;
    const cv = V.el.querySelector('.qgv-orb canvas'), dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth || 220;
    if (cv.width !== Math.round(W * dpr)) { cv.width = cv.height = Math.round(W * dpr); }
    const c = cv.getContext('2d'), t = performance.now() / 1000, st = V.st || 'idle';
    let target = st === 'listen' ? V.tl : st === 'speak' ? (V.tl *= 0.9, Math.max(0.25, V.tl)) : st === 'think' || st === 'heard' ? 0.35 + 0.15 * Math.sin(t * 3) : 0.08;
    if (RM) target = Math.min(target, 0.15);
    V.lvl += (target - V.lvl) * 0.18;
    const L = V.lvl, S = cv.width, R = S * 0.30 * (1 + L * 0.14), cx = S / 2, cy = S / 2, [c1, c2] = PAL[st] || PAL.idle;
    c.clearRect(0, 0, S, S);
    // هالة
    const halo = c.createRadialGradient(cx, cy, R * 0.6, cx, cy, S * 0.5);
    halo.addColorStop(0, c1 + '55'); halo.addColorStop(1, c1 + '00');
    c.fillStyle = halo; c.beginPath(); c.arc(cx, cy, S * 0.5, 0, Math.PI * 2); c.fill();
    // موجات للسماع والكلام
    if (st === 'listen' || st === 'speak') for (let k = 0; k < 2; k++) {
      const ph = ((t * 0.6 + k * 0.5) % 1), rr = R * (1.05 + ph * 0.55);
      c.strokeStyle = c1; c.globalAlpha = (1 - ph) * (0.25 + L * 0.5); c.lineWidth = S * 0.008; c.beginPath(); c.arc(cx, cy, rr, 0, Math.PI * 2); c.stroke(); c.globalAlpha = 1;
    }
    // الجسم: دائرة تتموج على حسب الصوت
    c.beginPath();
    for (let i = 0; i <= 72; i++) {
      const a = i / 72 * Math.PI * 2, w = RM ? 0 : (L * 0.13 * Math.sin(3 * a + t * 2.2) + 0.035 * Math.sin(5 * a - t * 1.4) + 0.025 * Math.sin(7 * a + t * 0.9));
      const r = R * (1 + w), x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; i ? c.lineTo(x, y) : c.moveTo(x, y);
    }
    c.closePath();
    const gr = c.createLinearGradient(cx - R, cy - R, cx + R, cy + R); gr.addColorStop(0, c1); gr.addColorStop(1, c2);
    c.fillStyle = gr; c.shadowColor = c2 + '88'; c.shadowBlur = S * 0.06; c.fill(); c.shadowBlur = 0;
    const hl = c.createRadialGradient(cx - R * 0.35, cy - R * 0.4, 0, cx - R * 0.35, cy - R * 0.4, R * 0.9);
    hl.addColorStop(0, 'rgba(255,255,255,.45)'); hl.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = hl; c.fill();
    // يفكر: قوس ذهبي يدور
    if (st === 'think' || st === 'heard') {
      c.strokeStyle = '#F2B33D'; c.lineWidth = S * 0.014; c.lineCap = 'round'; c.beginPath();
      const a0 = t * 4; c.arc(cx, cy, R * 1.16, a0, a0 + Math.PI * 0.7); c.stroke();
    }
    V.raf = requestAnimationFrame(draw);
  }

  // ---------- التصميم ----------
  const css = document.createElement('style'); css.textContent = `/* i18n:skip */
.qgai-p{position:relative}
.qgv{position:absolute;inset:0;z-index:5;display:flex;flex-direction:column;color:#fff;opacity:0;transition:opacity .22s;overflow:hidden;border-radius:inherit;font-family:inherit}
.qgv.in{opacity:1}
.qgv-bg{position:absolute;inset:0;background:radial-gradient(120% 80% at 50% 35%,#1D3F9E 0%,#0E2458 55%,#081634 100%);z-index:-1}
.qgv-bg:after{content:"";position:absolute;inset:0;background:radial-gradient(60% 40% at 80% 100%,rgba(242,179,61,.18),transparent 70%),radial-gradient(50% 35% at 10% 0%,rgba(143,168,255,.22),transparent 70%)}
.qgv-top{display:flex;align-items:center;gap:12px;padding:14px 16px;padding-top:max(14px,env(safe-area-inset-top,0px))}
.qgai-p[style*="padding-top"] .qgv-top,.qgv-top{min-height:64px}
.qgv-tt{flex:1;display:flex;flex-direction:column;align-items:center;line-height:1.35;min-width:0}
.qgv-tt b{font-size:calc(17px * var(--fs,1));font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.qgv-tt small{display:flex;align-items:center;gap:6px;color:rgba(255,255,255,.72);font-size:calc(12.5px * var(--fs,1));font-variant-numeric:tabular-nums}
.qgv-dot{width:7px;height:7px;border-radius:50%;background:#3DDC97;box-shadow:0 0 0 3px rgba(61,220,151,.22)}
.qgv[data-st="pause"] .qgv-dot{background:#A9B4CC;box-shadow:none}
.qgv-kb,.qgv-sp{flex:none;width:40px;height:40px}
.qgv-kb{border-radius:50%;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.08);color:#fff;display:grid;place-items:center;cursor:pointer}
.qgv-kb svg{width:21px;height:21px}.qgv-kb:hover{background:rgba(255,255,255,.16)}
.qgv-stage{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:0 22px;min-height:0}
.qgv-orb{position:relative;width:min(62vw,240px);aspect-ratio:1;border:0;padding:0;background:none;border-radius:50%;cursor:pointer;-webkit-tap-highlight-color:transparent;flex:none}
.qgv-orb canvas{position:absolute;inset:-14%;width:128%;height:128%}
.qgv-core{position:absolute;inset:0;display:grid;place-items:center;pointer-events:none;color:#fff;transition:transform .2s}
.qgv-core svg{width:30%;height:30%;filter:drop-shadow(0 2px 6px rgba(0,0,0,.25))}
.qgv[data-st="speak"] .qgv-core svg path:first-child{animation:qgv-tw 1.2s ease-in-out infinite}
@keyframes qgv-tw{50%{opacity:.75}}
.qgv-orb:focus-visible{outline:3px solid #F2B33D;outline-offset:6px}
.qgv-st{font-size:calc(17px * var(--fs,1));font-weight:800;text-align:center;min-height:1.5em;letter-spacing:.1px}
.qgv-cap{width:100%;max-width:520px;min-height:6.2em;display:flex;flex-direction:column;gap:8px;text-align:center}
.qgv-cap p{margin:0;opacity:0;transform:translateY(6px);transition:opacity .25s,transform .25s}
.qgv-cap p.on{opacity:1;transform:none}
.qgv-you{color:rgba(255,255,255,.68);font-size:calc(14.5px * var(--fs,1));line-height:1.6;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.qgv-ai{font-size:calc(18px * var(--fs,1));line-height:1.75;font-weight:600;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}
.qgv-ai.nt{font-size:calc(15px * var(--fs,1));font-weight:500;color:#FFE3A6}
.qgv-bar{display:flex;justify-content:center;align-items:flex-start;gap:clamp(18px,8vw,44px);padding:12px 16px max(20px,calc(env(safe-area-inset-bottom,0px) + 12px))}
.qgv-b{display:flex;flex-direction:column;align-items:center;gap:7px;border:0;background:none;color:#fff;font:inherit;cursor:pointer;padding:0;-webkit-tap-highlight-color:transparent}
.qgv-b small{font-size:calc(12.5px * var(--fs,1));color:rgba(255,255,255,.8);font-weight:600}
.qgv-i{width:58px;height:58px;border-radius:50%;display:grid;place-items:center;background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.18);transition:background .15s,transform .15s}
.qgv-i svg{width:24px;height:24px}
.qgv-b:hover .qgv-i{background:rgba(255,255,255,.2)}.qgv-b:active .qgv-i{transform:scale(.94)}
.qgv-end .qgv-i{width:66px;height:66px;background:#E5484D;border-color:#E5484D;box-shadow:0 8px 22px rgba(229,72,77,.4)}
.qgv-end:hover .qgv-i{background:#D13B40}
.qgv-b:disabled{opacity:.35;cursor:default}
.qgv-b:focus-visible .qgv-i{outline:3px solid #F2B33D;outline-offset:3px}
/* زر الميكروفون في خانة الكتابة + زر «كلّمني» في الترحيب */
.qgh-mic{flex:none;width:44px;height:44px;border-radius:50%;border:0;display:grid;place-items:center;cursor:pointer;color:#fff;background:linear-gradient(135deg,#2F62E0,#15337A);box-shadow:0 4px 12px rgba(35,80,196,.3);transition:transform .15s,box-shadow .15s}
.qgh-mic svg{width:22px;height:22px}.qgh-mic:hover{transform:translateY(-1px);box-shadow:0 6px 16px rgba(35,80,196,.38)}.qgh-mic:disabled{opacity:.4;cursor:default;transform:none}
.qgh-mic:focus-visible{outline:2px solid var(--ai,#2350C4);outline-offset:2px}
.qgh-vb{grid-column:1/-1;display:flex;align-items:center;gap:14px;padding:14px 16px;border-radius:16px;border:0;cursor:pointer;color:#fff;text-align:start;font:inherit;background:linear-gradient(120deg,#15337A 0%,#2F62E0 70%,#4C7DF5 100%);box-shadow:0 8px 20px rgba(21,51,122,.25);position:relative;overflow:hidden}
.qgh-vb:after{content:"";position:absolute;inset:auto -30px -40px auto;width:120px;height:120px;border-radius:50%;background:radial-gradient(circle,rgba(242,179,61,.35),transparent 70%)}
.qgh-vb .vw{flex:none;width:44px;height:44px;border-radius:50%;background:rgba(255,255,255,.14);display:flex;align-items:center;justify-content:center;gap:3px}
.qgh-vb .vw i{width:3px;border-radius:3px;background:#fff;height:10px;animation:qgv-bar 1.1s ease-in-out infinite}
.qgh-vb .vw i:nth-child(2){height:18px;animation-delay:.15s;background:#F2B33D}.qgh-vb .vw i:nth-child(3){height:24px;animation-delay:.3s}.qgh-vb .vw i:nth-child(4){height:16px;animation-delay:.45s;background:#F2B33D}.qgh-vb .vw i:nth-child(5){height:9px;animation-delay:.6s}
@keyframes qgv-bar{50%{transform:scaleY(.45)}}
.qgh-vb b{display:block;font-size:calc(15.5px * var(--fs,1));font-weight:800}
.qgh-vb small{display:block;color:rgba(255,255,255,.8);font-size:calc(12.5px * var(--fs,1));font-weight:500;line-height:1.45}
.qgh-vb:focus-visible{outline:2px solid #F2B33D;outline-offset:2px}
@media (prefers-reduced-motion:reduce){.qgv{transition:none}.qgh-vb .vw i,.qgv-core svg path{animation:none}}
@media (max-height:600px){.qgv-orb{width:min(42vh,200px)}.qgv-cap{min-height:4.6em}.qgv-i{width:50px;height:50px}.qgv-end .qgv-i{width:56px;height:56px}}
`;
  document.head.appendChild(css);
  window.QGV = { open, close, speakable, _cut: cutter, _wav: encodeWav, get on() { return !!V; } };
})();
