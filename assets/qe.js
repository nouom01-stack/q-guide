/* ✏️ v195 تعديلات المالك على الأسئلة (API cf-142، op qed): تنطبق فوق ملفات الأسئلة المشفّرة في صفحة الدورة (/p/) والاختبارات (/test/).
   load(id, session) قبل فك الملف · apply(id, set, items) بعده. السؤال ما يتغيّر إلا إذا خيارات الملف هي نفسها اللي كانت قبل التعديل (fp). */
window.QGE = (() => {
  const LS = 'qg_qed', TTL = 5 * 60000; let idx = null, at = 0, wait = null; const ok = {};
  const get = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const fp = o => (o || []).map(x => String(x).replace(/^[A-D]\)\s*/, '').replace(/\s+/g, ' ').trim()).join('|');
  async function call(session, body) {
    const c = typeof AbortController === 'function' ? new AbortController() : null, t = c && setTimeout(() => c.abort(), 6000);
    try { const r = await fetch(window.QG.API, { method: 'POST', body: JSON.stringify(Object.assign({ op: 'qed', session }, body)), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow', signal: c ? c.signal : undefined }); const j = await r.json(); return j && j.ok && (j.sets || j.items) ? j : null; }
    catch (e) { return null; } finally { clearTimeout(t); }
  }
  function index(session) {
    if (idx && Date.now() - at < TTL) return Promise.resolve(idx);
    if (!wait) wait = call(session, {}).then(j => { wait = null; if (j) { idx = j.sets; at = Date.now(); put(LS, idx); return idx; } return idx || get(LS); });
    return wait;
  }
  async function load(id, session) {   // ← التعديلات على هذا الملف، أو null
    if (!/^[qvt]\d{1,2}$/.test(id) || !session) return null;
    const ix = await index(session); if (!ix) return null;
    if (!ix[id]) { ok[id] = 1; return null; }
    const old = get(LS + '_' + id); if (old && old.at === ix[id]) { ok[id] = 1; return old.items; }
    const j = await call(session, { id }); if (!j) { if (old) ok[id] = 1; return old ? old.items : null; }
    ok[id] = 1; put(LS + '_' + id, { at: ix[id], items: j.items }); return j.items;
  }
  const find = (set, k) => { const p = String(k).split(':'); if (p.length === 2) return ((set.sections || [])[p[0] - 1] || { items: [] }).items[+p[1]];
    if (set.items) return set.items[+k]; let i = +k; for (const g of set.groups || []) { if (i < g.items.length) return g.items[i]; i -= g.items.length; } return null; };
  function apply(id, set, items) {
    if (items) for (const k in items) { const x = items[k], it = find(set, k); if (!it || !it.opts || fp(it.opts) !== x.fp) continue;
      it.opts = it.opts.map((o, j) => (/^[A-D]\)\s*/.exec(o) || [''])[0] + x.o[j]); it.ans = x.k; it.qe = 1;
      if (it.en != null) it.en = x.e; if (it.q != null && x.e && !x.img) it.q = x.e;
      it.ar = Object.assign({}, it.ar, { q: x.a, o: x.ao || (it.ar && it.ar.o && fp(x.o) === x.fp ? it.ar.o : []) });
      if (x.img) { it.img = x.img; it.w = x.w; it.h = x.h; } }
    return set;
  }
  return { load, apply, ok, reset: () => { idx = null; at = 0; } };
})();
