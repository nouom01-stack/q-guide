/* ✏️➕ v200 تعديلات المالك وإضافاته (API cf-142 / cf-145 / cf-155 / cf-156، op qed): تنطبق فوق ملفات الأسئلة المشفّرة في صفحة الدورة (/p/) والاختبارات (/test/).
   الفهرس: أي ملف عليه تغيير + الأقسام الجديدة وأسماؤها + نصوص الصفحات · load(id, session) تغييرات ملف · apply(id, set, ed) يطبّقها.
   السؤال ما يتعدّل إلا إذا خيارات الملف هي نفسها اللي كانت قبل التعديل (fp) · السؤال المضاف دايم آخر الملف · المخفي يبقى في مكانه وعليه hid = 1 (أرقام الأسئلة ما تتحرك).
   v206: شرح المعلم المعدّل يوصل بعد (x)، و xs = السؤال تغيّر وشرحه للقديم (ما يطلع) · one(it, x) سؤال واحد: الساحة تستعمله للسؤال اللي يوصل مع المباراة (بدون fp: ينطبق دايم، لأن الخادم يصحح بالنسخة الجديدة).
   v207: وملف «تحديد المستوى» (placement) بعد: أسئلته نسخ من الأقسام، نعرفها بـ src + sidx ('q6:27') · اللي تغيّر شرحه بس يجي {x} لحاله. */
window.QGE = (() => {
  const LS = 'qg_qi', TTL = 5 * 60000, CN = 'qg-qe'; let idx = null, at = 0, wait = null, read = 0, cb = null; const ok = {};
  const get = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const fp = o => (o || []).map(x => String(x).replace(/^[A-D]\)\s*/, '').replace(/\s+/g, ' ').trim()).join('|');
  const key = t => { const s = String(t || '').toLowerCase().replace(/[^a-z]/g, '').slice(0, 160); let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); };   // بصمة القطعة (نفس pmKey)
  async function call(session, body) {
    const c = typeof AbortController === 'function' ? new AbortController() : null, t = c && setTimeout(() => c.abort(), body.id ? 15000 : 6000);
    try { const r = await fetch(window.QG.API, { method: 'POST', body: JSON.stringify(Object.assign({ op: 'qed', session }, body)), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow', signal: c ? c.signal : undefined }); const j = await r.json(); return j && j.ok && (j.sets || j.items) ? j : null; }
    catch (e) { return null; } finally { clearTimeout(t); }
  }
  const now = () => { if (!idx && !read) { read = 1; idx = get(LS); } return idx; };   // آخر فهرس محفوظ، بدون انتظار
  function index(session) {
    now(); if (idx && at && Date.now() - at < TTL) return Promise.resolve(idx);
    if (!wait) wait = call(session, {}).then(j => { wait = null; if (j) { const was = idx && idx.v; idx = { v: j.v || '', sets: j.sets, cnt: j.cnt || {}, top: j.top || {}, secs: j.secs || [], names: j.names || {}, ui: j.ui || {} }; at = Date.now(); put(LS, idx); if (cb && was !== idx.v) try { cb(was); } catch (e) {} } return idx; });
    return wait;
  }
  // عنده فهرس محفوظ ← على طول والتحديث بالخلفية · أول مرة ← ينتظر ms بالكثير
  function ready(session, ms) { if (!session) return Promise.resolve(null); const p = index(session); return now() ? Promise.resolve(idx) : Promise.race([p, new Promise(r => setTimeout(r, ms || 2500))]); }
  async function kept(id, v) { try { const r = await (await caches.open(CN)).match('/qe/' + id); const j = r && await r.json(); return j && (v == null || j.at === v) ? j.d : null; } catch (e) { return null; } }
  async function keep(id, v, d) { try { await (await caches.open(CN)).put('/qe/' + id, new Response(JSON.stringify({ at: v, d }))); } catch (e) {} }
  async function load(id, session) {   // ← التغييرات على هذا الملف، أو null
    if (!/^([qvt]\d{1,2}|placement)$/.test(id) || !session) return null;
    const ix = await index(session); if (!ix) return null;
    const v = ix.sets[id]; if (!v) { ok[id] = 1; return null; }
    let d = await kept(id, v); if (d) { ok[id] = 1; return d; }
    d = await call(session, { id }); if (d) { ok[id] = 1; await keep(id, v, d); return d; }
    d = await kept(id); if (d) ok[id] = 1; return d;
  }
  const PART = { ana: ['Analogies – التناظر اللفظي', 'التناظر اللفظي'], sen: ['Sentence Completion – إكمال الجمل', 'إكمال الجمل'], err: ['Contextual error – الخطأ السياقي', 'الخطأ السياقي'], read: ['Reading', 'استيعاب المقروء'] };
  const find = (set, k) => { const p = String(k).split(':'); if (p.length === 2) return set.sections ? (set.sections[p[0] - 1] || { items: [] }).items[+p[1]] : (set.items || []).find(it => it.src === p[0] && +it.sidx === +p[1]);
    if (set.items) return set.items[+k]; let i = +k; for (const g of set.groups || []) { if (i < g.items.length) return g.items[i]; i -= g.items.length; } return null; };
  function added(set, d) {
    const Q = !set.groups, base = Q ? set.items.length : set.groups.reduce((n, g) => n + g.items.length, 0); let n = base, last = null; const G = set.groups || [];
    for (const x of d.add) { if (x.i < n) continue;   // الملف كبر: المكان مأخوذ
      const it = x.hid ? { n: x.i + 1, hid: 1, q: '', opts: ['', '', '', ''], ans: 0, topic: x.y } : Q ? { n: x.i + 1, img: x.img, w: x.w, h: x.h, opts: x.o.map((o, j) => 'ABCD'[j] + ') ' + o), ans: x.k, topic: x.y, en: x.e, wd: [] } : { n: x.i + 1, q: x.e, opts: x.o, ans: x.k, topic: x.y };
      it.ct = x.ct || 1; if (base) it.nw = 1; if (x.cmp) it.cmp = 1; if (!x.hid) it.ar = { q: x.a || '', o: x.ao || [] };
      const push = v => { if (Q) return set.items.push(v);
        const k = x.hid ? 'h' : x.np ? 'n' + x.np : x.ph ? 'p' + x.ph : x.y; if (last && last.k === k) return last.g.items.push(v);
        let g; if (x.np || x.ph) { const o = x.ph && G.find(z => z.ph === x.ph), np = x.np && (d.np || {})[x.np]; const nums = G.map(z => +z.num || 0), same = G.find(z => z.pk === k); g = { kind: 'passage', num: o ? o.num : same ? same.num : Math.max(0, ...nums) + 1, title: o ? o.title : np ? np[0] : '', passage: o ? o.passage : np ? np[1] : '', items: [v], pk: k }; if (o) g.ph = x.ph; }
        else { const o = G.find(z => z.kind === 'part' && !z.add && z.items[0] && z.items[0].topic === x.y); g = { kind: 'part', title: o ? o.title : PART[x.y][0], ar: o ? o.ar : PART[x.y][1], items: [v], add: 1 }; }
        G.push(g); last = { k, g }; };
      while (n < x.i) { const k = it.topic; push({ n: n + 1, hid: 1, q: '', opts: ['', '', '', ''], ans: 0, topic: k, ct: 1 }); n++; }
      push(it); n++; }
  }
  function one(it, x) {
    if (!it || !it.opts || (x.fp != null && fp(it.opts) !== x.fp)) return it;
    if (!x.o) { if (x.x != null) it.exp = x.x; return it; }   // تغيّر الشرح بس
    it.opts = it.opts.map((o, j) => (/^[A-D]\)\s*/.exec(o) || [''])[0] + x.o[j]); if (x.k != null) it.ans = x.k; it.qe = 1;
    if (it.en != null) it.en = x.e; if (it.q != null && x.e && !x.img) it.q = x.e;
    if (x.a != null) it.ar = Object.assign({}, it.ar, { q: x.a, o: x.ao || (it.ar && it.ar.o && fp(x.o) === x.fp ? it.ar.o : []) });
    if (x.xs) it.exp = ''; else if (x.x != null) it.exp = x.x;
    if (x.img) { it.img = x.img; it.w = x.w; it.h = x.h; }
    return it;
  }
  function apply(id, set, d) {
    if (!d) return set; const items = d.items || {};
    for (const k in items) one(find(set, k), items[k]);
    const P = d.pas || {}, has = Object.keys(P).length;
    for (const g of set.groups || []) if (g.kind === 'passage' && (has || d.add)) { g.ph = key(g.passage); const e = P[g.ph]; if (e) { g.title = e[0]; g.passage = e[1]; } }
    if (has) for (const s of set.sections || []) for (const it of s.items) if (it.passage) { const e = P[key(it.passage)]; if (e) { it.ptitle = e[0]; it.passage = e[1]; } }
    for (const i of d.hide || []) { const it = find(set, i); if (it) it.hid = 1; }
    if (d.add && !set.sections) added(set, d);
    return set;
  }
  const NONE = { h: [], a: 0 };
  return { load, apply, one, ok, ready, index, now, on: f => { cb = f; },
    cnt: id => { const i = now(); return (i && i.cnt && i.cnt[id]) || NONE; }, secs: () => { const i = now(); return (i && i.secs) || []; }, top: () => { const i = now(); return (i && i.top) || {}; }, ui: () => { const i = now(); return (i && i.ui) || {}; },
    name: (id, en) => { const i = now(), n = i && i.names && i.names[id]; return n ? String((en && n[1]) || n[0]).replace(/[<>&"'`]/g, '') : ''; },
    reset: () => { at = 0; wait = null; }, clear: () => { idx = null; at = 0; read = 1; try { localStorage.removeItem(LS); Object.keys(localStorage).forEach(k => { if (/^qg_qed/.test(k)) localStorage.removeItem(k); }); if (window.caches) caches.delete(CN).catch(() => {}); } catch (e) {} } };
})();
