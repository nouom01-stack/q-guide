# v166: voice chat with «مرشدي» (owner, 1 Dec 2026). Builds on v165 (the phone-chat fixes).
# Usage (from the Q-Guide folder):  python apply_v166.py site_restore\dist165 site_restore\dist166 voice.js
#   1st = the live folder, 2nd = the new folder (must not exist), 3rd = the new assets/voice.js file.
# Copies the first folder to the second, then edits the copy. Stops without writing if any expected text is missing.
import sys, os, re, shutil
src, dst, vjs = sys.argv[1], sys.argv[2], sys.argv[3]
if os.path.exists(dst): sys.exit('stop: ' + dst + ' already exists')
if not os.path.isfile(vjs): sys.exit('stop: no voice.js at ' + vjs)
edits = {}
def rd(rel):
    if rel not in edits: edits[rel] = open(os.path.join(src, *rel.split('/')), encoding='utf-8').read()
    return edits[rel]
def rep(rel, old, new, regex=False):
    s = rd(rel)
    if regex: s2, n = re.subn(old, new, s, count=1, flags=re.S)
    else: n = s.count(old); s2 = s.replace(old, new, 1)
    if n < 1: sys.exit('stop: text not found in ' + rel + ': ' + old[:90])
    edits[rel] = s2
A = 'assets/ai.js'
if 'qgh-mic' in rd(A): sys.exit('stop: ' + A + ' already has the voice hooks')
# 1) icon + the voice observer + loading voice.js (next to ai.js, so it works on the site and inside the apps)
rep(A, "  const CAM = '", """  const MIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0v-5a3 3 0 0 1 3-3zM6 11.5a6 6 0 0 0 12 0M12 17.5V21" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/></svg>';
  // 🎙️ v166 المحادثة الصوتية: assets/voice.js (QGV) يتحمّل أول ما تنفتح محادثة المرشد، ويتابع الرد أول بأول عن طريق VOX
  const VSRC = ((document.currentScript && document.currentScript.src) || '/assets/ai.js').replace(/ai\\.js(\\?.*)?$/, 'voice.js?v=1');
  let VOX = null, VLD = null;
  const vload = () => VLD || (VLD = new Promise((ok, no) => { if (window.QGV) return ok(); const s = document.createElement('script'); s.src = VSRC; s.onload = ok; s.onerror = () => { VLD = null; no(); }; document.head.appendChild(s); }));
  function vopen() { if (!W || W.C !== H) return; if (window.QGV) return QGV.open(); vload().then(() => window.QGV && W && W.C === H && QGV.open()).catch(() => {}); }
  const CAM = '""")
# 2) mic button in the help form + a wide «كلّمني بصوتك» button in the welcome
rep(A, """<textarea rows="1" maxlength="${help ? 1500 : 300}\"""", """${help ? `<button type="button" class="qgh-mic" aria-label="${EN() ? 'Voice chat' : 'محادثة صوتية'}" title="${EN() ? 'Voice chat' : 'محادثة صوتية'}">${MIC}</button>` : ''}<textarea rows="1" maxlength="${help ? 1500 : 300}\"""")
rep(A, """<div class="qgh-go"><button type="button" class="qgh-gb" data-go="cam">""", """<div class="qgh-go"><button type="button" class="qgh-vb" data-go="voice"><span class="vw" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><span><b>${EN() ? 'Talk to me' : 'كلّمني بصوتك'}</b><small>${EN() ? 'Voice chat: speak and I answer out loud' : 'محادثة صوتية: تكلّم وأرد عليك بالصوت'}</small></span></button><button type="button" class="qgh-gb" data-go="cam">""")
rep(A, """n.querySelector('[data-go="txt"]').onclick = () => W && W.ta.focus();""", """n.querySelector('[data-go="txt"]').onclick = () => W && W.ta.focus(); const vb = n.querySelector('[data-go="voice"]'); if (vb) vb.onclick = vopen;""")
rep(A, """      ov.querySelector('.qgh-cam').onclick = W.cam;""", """      ov.querySelector('.qgh-cam').onclick = W.cam;
      ov.querySelector('.qgh-mic').onclick = vopen; vload().catch(() => {});   // نحمّله من الحين: ضغطة الطالب تفتح الصوت على طول (آيفون يبيها داخل الضغطة)""")
rep(A, "W.ov.querySelector('.qgh-cam').disabled = busy;", "W.ov.querySelector('.qgh-cam').disabled = busy; W.ov.querySelector('.qgh-mic').disabled = busy && !(window.QGV && QGV.on);")
# 3) closing the chat closes the call
rep(A, """    if (!W) return; const w = W; W = null;   // الشرح""", """    if (W && window.QGV && QGV.on) QGV.close();
    if (!W) return; const w = W; W = null;   // الشرح""")
# 4) the request says «voice» (short spoken reply, API cf-115) and every streamed piece goes to the call
rep(A, "    const am = { r: 'a', t: '', live: true, lg: LANG, x: tk, first: !hist.length };", "    const vo = VOX;   // 🎙️ في المكالمة؟\n    const am = { r: 'a', t: '', live: true, lg: LANG, x: tk, first: !hist.length };")
rep(A, "chat: 1, msgs: hist, cid: C.cid, lang: am.lg,", "chat: 1, voice: vo ? 1 : undefined, msgs: hist, cid: C.cid, lang: am.lg,")
rep(A, "ref, pick: C.pick, msgs: hist.length > 0 ? hist : [], cid: C.cid, lang: am.lg }", "ref, pick: C.pick, voice: vo ? 1 : undefined, msgs: hist.length > 0 ? hist : [], cid: C.cid, lang: am.lg }")
rep(A, "          if (j.t) { am.t += j.t; showSoon(); }", "          if (j.t) { am.t += j.t; showSoon(); if (vo && VOX === vo) try { vo.t(j.t); } catch (e) {} }")
rep(A, "      if (W && W.C === C && C.wantLg) { const l = C.wantLg;", """      if (vo && VOX === vo) { const e = am.t ? null : [...C.msgs].reverse().find(m => m.r === 'e' || m.r === 'lim'); try { vo.end({ err: e ? e.t : '' }); } catch (x) {} }
      if (W && W.C === C && C.wantLg) { const l = C.wantLg;""")
# 5) the bridge voice.js talks to
rep(A, "  window.QGAI = { init, status, slot, fill, open, close, render, fab, help, ask: ask1, _conv: CONV, _help: H };", """  // 🎙️ v166: الجسر بين المحادثة الصوتية (voice.js) والمرشد. الصوت ما يدوّر في الدورة (seek): يكمل نفس الموضوع أو محادثة جديدة
  function vsend(t) {
    t = String(t || '').trim(); if (!t || !W || W.C !== H || H.busy) return false;
    if (H.ref && turns(H) < H.follow) ask(t); else chat(t);
    return H.busy;
  }
  const vx = { send: vsend, set: o => { VOX = o || null; }, lang: () => LANG, session: () => CFG.session(), api: () => CFG.api.replace(/\\/?$/, '/'), app: () => APP(),
    panel: () => W && W.C === H ? W.ov : null, tts: () => !!(ST && ST.tts), blocked: () => { const l = H.msgs[H.msgs.length - 1]; return !!l && l.r === 'lim'; } };
  window.QGAI = { init, status, slot, fill, open, close, render, fab, help, ask: ask1, vx, _conv: CONV, _help: H };""")
# 6) a small mic style fallback (voice.js has the full look; this keeps the button round before it loads)
rep(A, ".qgh-cam svg{width:22px;height:22px}", ".qgh-mic{flex:none;width:44px;height:44px;border-radius:50%;border:0;display:grid;place-items:center;cursor:pointer;color:#fff;background:linear-gradient(135deg,#2F62E0,#15337A)}.qgh-mic svg{width:22px;height:22px}.qgh-mic:disabled{opacity:.4;cursor:default}\n.qgh-cam svg{width:22px;height:22px}")
# 7) cache numbers
for f in ['p/index.html', 'test/index.html']:
    rep(f, r'/assets/ai\.js\?v=\d+', '/assets/ai.js?v=166', regex=True)

shutil.copytree(src, dst)
for rel, s in edits.items():
    open(os.path.join(dst, *rel.split('/')), 'w', encoding='utf-8', newline='').write(s)
shutil.copyfile(vjs, os.path.join(dst, 'assets', 'voice.js'))
print('done: ' + dst + ' (' + str(len(edits)) + ' files edited + assets/voice.js)')
