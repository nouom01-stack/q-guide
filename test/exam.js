/* Q-Guide mock GAT (English) exam — Qiyas-style UI. 4 sections x 24 Q, 25 min each, server-timed, one attempt. */
(function () {
  'use strict';
  if (location.protocol === 'http:' && /q-guide\.online$/.test(location.hostname)) { location.replace('https://' + location.host + location.pathname + location.search + location.hash); return; }
  if (window.top !== window.self) { try { window.top.location = window.self.location; } catch (e) {} return; }
  const $ = (s, r) => (r || document).querySelector(s);
  const app = $('#app');
  const LS = { auth: 'qg_auth', fs: 'qg_exfs', ex: 'qg_ex_', exState: 'qg_ex_state' };
  const LETTERS = ['A', 'B', 'C', 'D'];
  // ➗ نفس رسم الكسور حق p/app.js (mx / arFx / qFx / qOpt) — انسخها من هناك لو تغيّرت (v156، 28 نوفمبر 2026)
  const MRUN = /[A-Za-z0-9\u00B2\u00B3\u00B9\u2070-\u209F√∛∜π∞∠△°%+\-−–×÷=≠≈<>≤≥^\/().,:'′″|∥⊥·⁄\[\]{} ]*[A-Za-z0-9√π∠△∥][A-Za-z0-9\u00B2\u00B3\u00B9\u2070-\u209F√∛∜π∞∠△°%+\-−–×÷=≠≈<>≤≥^\/().,:'′″|∥⊥·⁄\[\]{} ]*/g;
  function arMath(s, fx, re, sp) {
    fx = fx || esc; s = String(s || ''); let out = '', last = 0;
    const seg = (t, a) => {
      let lead = t.match(/^[\s.,:]*/)[0].length, trail = t.match(/[\s.,:]*$/)[0].length;
      { const pv = s.slice(0, a).replace(/\s+$/, '').slice(-1), x = /^[\s.,:]*=\s*/.exec(t);   // v156: «الزمن = 120 ÷ 6» → «=» يبقى جنب الكلمة العربية (برا المقطع الإنجليزي)
        if (x && /[؀-ۿ\uE000-\uE0FE]/.test(pv) && x[0].length < t.length) lead = x[0].length; }
      let core = t.slice(lead, t.length - trail);
      // قوس مفتوح في آخر المعادلة أو مقفول في أولها (مثل «2, 3, 12, 13 (المجموع 4)») يطلع برّا المقطع الإنجليزي، وإلا ينقلب ترتيب السطر
      const bal = c => (c.match(/\(/g) || []).length - (c.match(/\)/g) || []).length;
      while (bal(core) > 0 && /[\s(]$/.test(core)) { core = core.slice(0, -1); trail++; }
      while (bal(core) < 0 && /^[\s)]/.test(core)) { core = core.slice(1); lead++; }
      { const tw = core.length - core.trimEnd().length, lw = core.length - core.trimStart().length; core = core.trim(); trail += tw; lead += lw; }
      while (core.endsWith(')') && (core.match(/\(/g) || []).length < (core.match(/\)/g) || []).length) { core = core.slice(0, -1); trail++; }
      while (core.startsWith('(') && (core.match(/\(/g) || []).length > (core.match(/\)/g) || []).length) { core = core.slice(1); lead++; }
      if (!/[A-Za-z0-9√π∠△∥\u0391-\u03C9½⅓⅔¼¾]/.test(core)) return;
      out += esc(s.slice(last, a + lead)) + `<bdi dir="ltr">${fx(core)}</bdi>`; last = a + t.length - trail;
    };
    for (const m of s.matchAll(re || MRUN)) {
      let t = m[0], a = m.index, k;
      // «المقام المشترك 15: 1/3 + …» → نفصل «15» عن المعادلة حتى تنقرأ بالترتيب (النسبة 3 : 4 والوقت 3:40 تبقى كما هي)
      if (sp) while ((k = t.search(/[^\s]:\s/)) >= 0) { seg(t.slice(0, k + 2), a); a += k + 2; t = t.slice(k + 2); }
      seg(t, a);
    }
    return out + esc(s.slice(last));
  }
  // ➗ كسور حقيقية بدل السلاش: 3/4 ، (x + 1)/2 ، 2 3/4 ، ½ ، 8^(2/3) → بسط فوق خط ومقام تحته (km/h و m/s تبقى وحدات)
  const FR_VUL = { '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅕': '1/5', '⅖': '2/5', '⅗': '3/5', '⅘': '4/5', '⅙': '1/6', '⅚': '5/6', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8' };
  const FR_AT = /[A-Za-z0-9²³¹⁰-₟Α-ω°%!′″∞']/, FR_SUP = /[²³¹⁰-ⁿ^!]/, FR_RAD = '√∛∜';
  const frac = (n, d) => `<span class="fr"><span class="fn">${n}</span><span class="fd">${d}</span></span>`;
  function mx(src) {
    const s = String(src == null ? '' : src), n = s.length; let i = 0;
    const atomCh = () => { const c = s[i]; if (c === undefined) return false;
      if (c === '.') return /\d/.test(s[i + 1] || '') && (i === 0 || /[\d\s(−+×÷=]/.test(s[i - 1]));
      if (c === ',') return /\d/.test(s[i - 1] || '') && /^\d{3}(?!\d)/.test(s.slice(i + 1, i + 5));
      if (c === "'") return /[A-Za-z]/.test(s[i - 1] || '') && /[A-Za-z]/.test(s[i + 1] || '');
      return FR_AT.test(c); };
    const startsOpd = () => s[i] === '(' || FR_RAD.includes(s[i]) || atomCh();
    const group = () => { i++; const r = seq(')'); if (s[i] === ')') { i++; return r; } return { h: r.h, single: false, open: true }; };
    const sup = () => { i++; if (s[i] === '(') return `<sup class="ex">${group().h}</sup>`;
      const st = i; if (s[i] === '−' || s[i] === '-') i++; while (i < n && atomCh()) i++; return `<sup class="ex">${esc(s.slice(st, i))}</sup>`; };
    function opd() {   // معامل متلاصق بدون مسافات: 2ab ، n(n + 1) ، √3 ، (√3/4)s²
      const st = i; let h = '', parts = 0, solo = null;
      while (i < n) {
        const c = s[i];
        if (FR_RAD.includes(c)) { h += esc(c); i++; parts++; solo = false; continue; }
        if (c === '(') {
          const prev = s[i - 1] || '', g = group(), next = s[i] || '';
          const keep = g.open || !g.single || (parts && (FR_RAD.includes(prev) || FR_AT.test(prev))) || FR_SUP.test(next);
          h += !keep ? g.h : g.open ? '(' + g.h : /class="fr"/.test(g.h) ? `<span class="mpb">(</span>${g.h}<span class="mpb">)</span>` : `(${g.h})`;
          solo = parts === 0 && !g.open ? g : false; parts++; continue;
        }
        if (c === '^' && parts && /[(A-Za-z0-9−-]/.test(s[i + 1] || '')) { h += sup(); solo = false; continue; }
        if (atomCh()) { const a = i; while (i < n && atomCh()) i++; h += esc(s.slice(a, i)); parts++; solo = false; continue; }
        break;
      }
      return { h, raw: s.slice(st, i), solo };
    }
    const isUnit = (a, b) => (/^(km|m|cm|mm|mi)$/.test(a) && /^(h|hr|hrs|s|sec|min)$/.test(b)) || /^(and|he|his)$/i.test(a);
    const digits = x => /^\d+$/.test(x);
    function seq(end) {
      const out = [];
      while (i < n && s[i] !== end) {
        const c = s[i];
        if (/\s/.test(c)) { const a = i; while (i < n && /\s/.test(s[i])) i++; out.push({ k: 'sp', h: esc(s.slice(a, i)), raw: s.slice(a, i) }); continue; }
        if (FR_VUL[c]) { const [a, b] = FR_VUL[c].split('/'), f = frac(a, b), p = out[out.length - 1]; i++;
          if (p && p.k === 'o' && digits(p.raw)) { out.pop(); out.push({ k: 'mix', h: `<span class="mxn">${p.h}${f}</span>` }); } else out.push({ k: 'fr', h: f }); continue; }
        if (startsOpd()) {
          const L = opd(); let j = i; while (j < n && s[j] === ' ') j++;
          if (s[j] === '/' && L.raw) {
            let k = j + 1; while (k < n && s[k] === ' ') k++;
            const save = i; i = k;
            if (startsOpd()) {
              const R = opd();
              if (isUnit(L.raw, R.raw)) { out.push({ k: 'o', h: L.h + esc(s.slice(save, k)) + R.h, raw: L.raw + '/' + R.raw }); continue; }
              const f = frac(L.solo ? L.solo.h : L.h, R.solo ? R.solo.h : R.h), p = out[out.length - 1], q = out[out.length - 2];
              if (digits(L.raw) && digits(R.raw) && p && p.raw === ' ' && q && q.k === 'o' && digits(q.raw)) { out.pop(); out.pop(); out.push({ k: 'mix', h: `<span class="mxn">${q.h}${f}</span>` }); }
              else out.push({ k: 'fr', h: f });
              continue;
            }
            i = save;
          }
          if (L.raw) out.push({ k: 'o', h: L.h, raw: L.raw }); else { out.push({ k: 'ch', h: esc(s[i]) }); i++; }
          continue;
        }
        out.push({ k: 'ch', h: esc(c), raw: c }); i++;
      }
      const core = out.filter(x => x.k !== 'sp');
      return { h: out.map(x => x.h).join(''), single: core.length === 1 && core[0].k === 'fr' };
    }
    let h = '';
    while (i < n) { h += seq(null).h; if (i < n) { h += esc(s[i]); i++; } }
    return h;
  }
  // نص عربي فيه تعابير رياضية: نعزلها LTR ونرسم كسورها
  const MRUN_FX = /[A-Za-z0-9²³¹⁰-₟Α-ω½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞√∛∜π∞∠△°%+\-−–×÷±∓=≠≈<>≤≥^\/().,:'′″|∥⊥·⁄…→⇒!\[\]{} ]*[A-Za-z0-9Α-ω½⅓⅔¼¾√π∠△∥][A-Za-z0-9²³¹⁰-₟Α-ω½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞√∛∜π∞∠△°%+\-−–×÷±∓=≠≈<>≤≥^\/().,:'′″|∥⊥·⁄…→⇒!\[\]{} ]*/g;
  const arFx = s => arMath(s, mx, MRUN_FX, 1);
  // ➗ v156 (المالك 28 نوفمبر 2026: «ابي الكسور على صورة كسر فعلي مو علامة قسمة او سلاش … لكل الاسئلة والتدريبات والامثلة والتأسيس وكل شي»):
  //    كل نص كمي يطلع للطالب يرسم الكسر فوق بعض — الشروحات المكتوبة (fmtExp(t, 1))، الخيارات والإجابة الصحيحة (qOpt)، ترجمة السؤال (qFx)،
  //    نص السؤال بالإنجليزي (fxWords)، معادلات «تحدي الكلمات». «a ÷ b» يصير كسر بعد (stDiv، مثل الاستوديو)، والقسمة بباقي تبقى «÷».
  //    سطر ما فيه «/» ولا «÷» ولا ½ ولا «^» يبقى بنفس الرسم القديم بالضبط (v203: الأس المكتوب «^» يطلع مرفوع حتى لو ما فيه كسر).
  const FX_ANY = /[\/÷^½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞]/;
  // «÷» يبقى «÷» (والكسور اللي حوله مرسومة) لو جنبه كسر («5/6 ÷ 10/9» ، «6 ÷ 3/8» = قسمة الكسور نفسها) أو هو داخل قوس صار بسط أو مقام («(18 ÷ 6)/(24 ÷ 6)»)
  const FX_T = '(?:\\([^()]*\\)|[0-9A-Za-zπ√²³.]+)', FX_VU = '[½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞]';
  const FX_LF = new RegExp(`(?:\\/\\s*${FX_T}|${FX_VU})\\s*$`), FX_RF = new RegExp(`^\\s*(?:${FX_T}\\s*\\/|${FX_VU})`);
  function fxKeep(L, R) {
    if (FX_LF.test(L) || FX_RF.test(R)) return true;
    let d = 0, i = L.length - 1; for (; i >= 0; i--) { if (L[i] === ')') d++; else if (L[i] === '(') { if (!d) break; d--; } }
    if (i < 0) return false;
    d = 0; let j = 0; for (; j < R.length; j++) { if (R[j] === '(') d++; else if (R[j] === ')') { if (!d) break; d--; } }
    if (j >= R.length) return false;
    return /\/\s*$/.test(L.slice(0, i)) || /^\s*\//.test(R.slice(j + 1));
  }
  const fxDiv = s => stDiv(String(s == null ? '' : s).replace(/÷/g, (m, at, all) => fxKeep(all.slice(0, at), all.slice(at + 1)) ? '' : m)).replace(//g, '÷');
  function fxHtml(s) {   // مثل stFx (الاستوديو) + حماية «÷» اللي فوق
    const W = [], t = fxDiv(s).replace(/([؀-ۿ]{2,})\s*÷\s*([؀-ۿ]{2,})/g, (m, a, b) => String.fromCharCode(0xE000 + W.push([a, b]) - 1));
    const h = /[؀-ۿ]/.test(t) ? arFx(t) : '<bdi dir="ltr">' + mx(t) + '</bdi>';   // سطر رياضيات بس: يبقى من اليسار لليمين داخل الشرح العربي
    return W.length ? h.replace(/[-]/g, c => { const p = W[c.charCodeAt(0) - 0xE000]; return p ? frac(esc(p[0]), esc(p[1])) : c; }) : h;
  }
  const qFx = (s, plain) => FX_ANY.test(String(s == null ? '' : s)) ? fxHtml(s) : (plain || arMath)(s);
  const qOpt = o => FX_ANY.test(String(o == null ? '' : o)) ? '<bdi dir="ltr">' + mx(fxDiv(o)) + '</bdi>' : esc(o);   // bdi: «x/2 = 9» ما ينقلب في الزر العربي
  const ST_TM = '(?:\\([^()]*\\)|(?:[0-9A-Za-zπ√²³°%]|[.,](?=\\d))+)', ST_DV = new RegExp(`(${ST_TM}(?:\\s*×\\s*${ST_TM})*)\\s*÷\\s*(${ST_TM})`, 'g');
  const stDiv = s => String(s == null ? '' : s).replace(ST_DV, (m, a, b, at, all) => {
    const post = all.slice(at + m.length), q = /^\s*=\s*(\d+)(?![\d.,])/.exec(post), A = +a.replace(/,/g, ''), B = +b.replace(/,/g, '');
    if (/÷\s*$/.test(all.slice(0, at)) || /^\s*÷/.test(post)) return m;                                                                        // سلسلة
    if ((q && Number.isInteger(A) && Number.isInteger(B) && A > 0 && B > 0 && A % B && Math.floor(A / B) === +q[1]) || /^\s*(?:=\s*\d+\s*)?(?:و?الباقي|remainder)/.test(post)) return m;   // بباقي
    const br = x => /[\s×+−-]/.test(x.trim()) && !/^\(.*\)$/.test(x.trim()) ? '(' + x.trim() + ')' : x.trim(); return br(a) + '/' + br(b); });
  const INSTR = { ana: 'Choose the pair of words that best expresses a relationship similar to that in the original pair.', sen: 'Choose the word(s) that best complete(s) the sentence.',
    err: 'Choose the word that is used incorrectly in the context of the sentence.', read: 'Read the passage and answer the question.', quant: 'Solve the problem and choose the best answer.' };
  let auth = null, manifest = null, cryptoKey = null, state = null; const cache = {};
  // 🆓 الزائر (حساب مجاني): الاختبار المحاكي 1 فقط، والباقي يفتح نافذة الاشتراك في منصة التدريب
  const isFree = () => !!(auth && auth.role === 'free'), FREE_TESTS = ['t1'], SUB_URL = '/p/#sub';
  const APP = (() => { try { const s = sessionStorage.getItem('qg_app'); return s === 'android' || s === 'ios'; } catch (e) { return false; } })();   // 📱 v140 تطبيق Google Play: ما فيه «اشترك» · 🍎 v151: وتطبيق الآيفون
  const IOS = (() => { try { return sessionStorage.getItem('qg_app') === 'ios'; } catch (e) { return false; } })();   // 🍎 تطبيق الآيفون بالذات
  const EN_ = !!(window.QGL && QGL.en), TT = t => EN_ ? t.en || t.title : t.title;   // 🌐 عنوان الاختبار بلغة الواجهة
  // ✏️ v168 الكلمة اللي يسأل عنها سؤال القطعة (underlined / meaning of / refer to) بخط أحمر تحتها، مثل المذكرة الأصلية (../passage_marks)
  const PMK = {"108rvth":[["whom",1],["initial",1]],"1kxmg7m":[["he",1],["enables",1]],"u6516b":[["scenarios",1],["it",5]],"1lwqvxy":[["one",2],["broader",1]],"1vndric":[["them",1]],"1nmcjxz":[["evolves",1],["that",3],["novelty",1],["bad things happen to good teachers",1],["ones",1]],"l02ql5":[["mindset",1]],"sc8v4r":[["it",1],["composition",1]],"75wddx":[["it",3],["core",1]],"o9bqhn":[["performs",1],["these",1]],"75xy49":[["Others",3],["incentive",1]],"1mxbhl6":[["practice makes perfect",1],["they",1]],"td7x5d":[["unsolicited",1],["their",2],["Frenemy",1]],"1jmkgdh":[["this",1]],"g651du":[["He",1],["enthusiasts",1]],"n7rpuz":[["stimulate",1]],"19wcc0y":[["scuttled",1]],"17qol0y":[["advances",1],["update",1]],"1fo6r4i":[["it",1]],"a6swdk":[["perplexed",1]],"1wvhrp1":[["character",1]],"1kalakr":[["epiphany",1]],"1wwzk9k":[["flow",1]],"1t2q6do":[["impediment",1]],"kf50xz":[["embarked on",1],["them",1]],"iwo306":[["delve into",1]],"gmkz3y":[["take its toll",1],["GP",1]],"1vicqj0":[["clamoring",1],["their",1]],"1tajzqj":[["conjuring trick",1]],"1sd1k8w":[["stagnant",1]],"1esdabh":[["jagged",1]],"angrqt":[["mentors",1],["their",3],["thrived",1]],"qw23wh":[["determinant",1],["They",2]],"3f3nrk":[["extensive",1],["It",1]]};
  const pmKey = t => { const s = String(t || '').toLowerCase().replace(/[^a-z]/g, '').slice(0, 160); let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); };
  function pmRanges(t) {
    try {
    const L = PMK[pmKey(t)]; if (!L) return null; const R = [];
    for (const [w, n] of L) { const re = new RegExp('(^|[^A-Za-z])(' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+') + ')(?![A-Za-z])', 'gi'); let m, i = 0; while ((m = re.exec(t))) if (++i === n) { R.push([m.index + m[1].length, m.index + m[0].length]); break; } }
    return R.length ? R.sort((a, b) => a[0] - b[0]) : null;
    } catch (e) { return null; }
  }
  function pmWrap(t, fn) { t = String(t || ''); const R = pmRanges(t); if (!R) return fn(t); let o = '', i = 0; for (const [s, e] of R) { if (s < i) continue; o += fn(t.slice(i, s)) + '<u class="pmk">' + fn(t.slice(s, e)) + '</u>'; i = e; } return o + fn(t.slice(i)); }
  // ✏️ v188 الخطأ السياقي: الكلمات الأربع المرشّحة (الخيارات) تحتها خط داخل الجملة، مثل الاختبار والمذكرات (أول تطابق كامل لكل خيار، أي حالة أحرف، الأطول أول) · بدون lookbehind (سفاري القديم)
  function erRanges(t, opts) {
    try {
      const W = {}; (opts || []).forEach(o => { o = String(o == null ? '' : o).replace(/^[A-D]\)\s*/, '').trim(); if (o) W[o.toLowerCase()] = o; });
      const R = [];
      Object.keys(W).map(k => W[k]).sort((a, b) => b.length - a.length).forEach(o => {
        const re = new RegExp('(^|[^A-Za-z0-9])(' + o.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+') + ')(?![A-Za-z0-9])', 'gi'); let m;
        while ((m = re.exec(t))) { const s = m.index + m[1].length, e = s + m[2].length; if (R.every(r => e <= r[0] || s >= r[1])) { R.push([s, e]); break; } }
      });
      return R.length ? R.sort((a, b) => a[0] - b[0]) : null;
    } catch (e) { return null; }
  }
  function erWrap(t, opts, fn) { t = String(t == null ? '' : t); const R = erRanges(t, opts); if (!R) return fn(t); let o = '', i = 0; for (const [s, e] of R) { o += fn(t.slice(i, s)) + '<u class="eru">' + fn(t.slice(s, e)) + '</u>'; i = e; } return o + fn(t.slice(i)); }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const lsDel = k => { try { localStorage.removeItem(k); } catch (e) {} };
  const today = () => new Date().toISOString().slice(0, 10);
  async function api(body) {
    const r = await fetch(window.QG.API, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow' });
    const j = await r.json(); if (window.QGL && QGL.en && j && typeof j.msg === 'string') j.msg = _T(j.msg);   // 🌐 رسائل الخادم بالإنجليزي
    return j;
  }
  QGK.init({ auth: () => auth, api: b => api(b), save: a => lsSet(LS.auth, a) });   // 🔑 v199
  function hex2buf(h) { const a = new Uint8Array(h.length / 2); for (let i = 0; i < a.length; i++) a[i] = parseInt(h.substr(i * 2, 2), 16); return a; }
  const TEST_X = { t11: 1 };   // v176: اختبار محاكي تغيّر لحاله (11: them) ← عنوانه 6.n وهو بس اللي ينزل من جديد
  async function loadTest(id) {
    if (cache[id]) return cache[id];
    const qe = QGE.load(id, auth && auth.session).catch(() => null);   // ✏️ v195
    const tv = '.bin?v=' + (TEST_X[id] ? '6.' + TEST_X[id] : 6); let plain;
    if (!isFree()) plain = await QGK.open('/test/data/' + id + tv);   // 🔑 v199
    else {
      const r = await fetch('/test/data/free/' + id + tv, { cache: 'force-cache' }); if (!r.ok) throw new Error('data ' + r.status);
      const buf = new Uint8Array(await r.arrayBuffer());
      if (!cryptoKey) cryptoKey = await crypto.subtle.importKey('raw', hex2buf(auth.key), 'AES-GCM', false, ['decrypt']);
      try { plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, cryptoKey, buf.slice(12)); } catch (e) { logout(); throw new Error('key'); }
    }
    const qs = JSON.parse(new TextDecoder().decode(plain)); QGE.apply(id, qs, await qe); return (cache[id] = qs);
  }
  function applyFs() { document.documentElement.style.setProperty('--fs', lsGet(LS.fs, 1)); }
  function setFs(v) { lsSet(LS.fs, Math.min(1.5, Math.max(.85, +v.toFixed(2)))); applyFs(); }
  function logout(msg) { lsDel(LS.auth); lsDel(LS.exState); auth = null; cryptoKey = null; try { window.google && google.accounts.id.disableAutoSelect(); } catch (e) {} location.hash = ''; renderLogin(msg); }

  // ---------- auth (shared localStorage with /p) ----------
  function route() {
    auth = lsGet(LS.auth, null);
    if (auth && auth.exp && auth.exp < Date.now()) { auth = null; lsDel(LS.auth); }
    if (!auth && IOS) { lsSet('qg_em_to', { to: '/test/', t: Date.now() }); return location.replace('/p/?em=1'); }   // 🍎 v151 تطبيق الآيفون: الدخول بالإيميل بس (صفحة /p/ ترجّعه هنا)
    if (!auth) return renderLogin();
    if (isFree() && window.QGT) QGT.page('test');   // 👀 الزائر فتح صفحة الاختبارات
    renderLobby();
  }
  function renderLogin(err) {
    document.title = _T('تسجيل الدخول | Q-Guide');
    app.innerHTML = _T`<div class="login ar"><div class="card">${window.QGL ? QGL.btn('lng lgl') : ''}<img src="/assets/logo.png" alt=""><h1>الاختبارات المحاكية</h1><p class="mut">نفس شكل اختبار قياس المحوسب: 4 أقسام × 24 سؤال، 25 دقيقة لكل قسم</p>
      <div class="gbtn" id="gbtn"><div class="spin"></div></div>
      <div class="lg-or" aria-hidden="true"><span>أو</span></div>
      <a class="embtn" id="emgo" href="/p/?em=1"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m4 7.5 8 6 8-6"/></svg><span>الدخول بالإيميل</span></a>${err ? `<div class="err">${err}</div>` : ''}
      <p class="mut" style="font-size:13px">سجّل دخولك بحساب Google أو بإيميلك. المشترك تنفتح له الاختبارات الـ 17، وغير المشترك يجرّب <b>الاختبار المحاكي 1 مجاناً</b>.</p><p style="font-size:13px"><a href="/p/">منصة التدريب</a> · <a href="/privacy/">الخصوصية</a></p></div></div>`;
    mountGoogle();
    const em = $('#emgo'); if (em) em.onclick = () => lsSet('qg_em_to', { to: '/test/', t: Date.now() });   // ✉️ الدخول بالإيميل في /p/ ثم يرجع هنا
  }
  let gTries = 0;
  // رمز الدخول القادم من وضع إعادة التوجيه (#gsi=...)
  function gsiFromHash() {
    const m = location.hash.match(/[#&]gsi=([^&]+)/); if (!m) { if (/gsierr=1/.test(location.hash)) { history.replaceState(null, '', location.pathname); renderLogin(_T('تعذّر إكمال تسجيل الدخول، حاول مرة أخرى.')); return true; } return false; }
    const cred = decodeURIComponent(m[1]); history.replaceState(null, '', location.pathname);
    renderLogin(); onCredential({ credential: cred }); return true;
  }
  function mountGoogle() {
    const host = $('#gbtn'); if (!host) return;
    if (!(window.google && google.accounts && google.accounts.id)) { if (gTries++ < 60) return setTimeout(mountGoogle, 150); host.textContent = _T('تعذّر تحميل تسجيل الدخول، حدّث الصفحة.'); return; }
    if (window.QG.GSI_REDIRECT) lsSet('qg_gsi_to', { to: '/test/', t: Date.now() });   // رابط الرجوع المسجّل في Google واحد (<API>/gsi → /p/)، و/p/ يرجّعه هنا بعد الدخول
    google.accounts.id.initialize(Object.assign({ client_id: window.QG.CLIENT_ID, callback: onCredential, auto_select: false, itp_support: true }, window.QG.GSI_REDIRECT ? { ux_mode: 'redirect', login_uri: window.QG.API.replace(/\/$/, '') + '/gsi' } : { ux_mode: 'popup' }));
    host.innerHTML = ''; google.accounts.id.renderButton(host, { theme: 'filled_blue', size: 'large', shape: 'pill', text: 'signin_with', locale: window.QGL && QGL.en ? 'en' : 'ar', width: 280 });
  }
  async function onCredential(resp) {
    const host = $('#gbtn'); if (host) host.innerHTML = '<div class="spin"></div>';
    try {
      const r = await api({ op: 'login', idToken: resp.credential, ua: navigator.userAgent.slice(0, 120) });
      if (!r.ok) return renderLogin(esc(r.msg || _T('تعذّر تسجيل الدخول.')) + _T('<br><a href="https://wa.me/966508003683" target="_blank" rel="noopener">تواصل معنا على واتساب 0508003683</a>'));
      auth = { name: r.name, email: r.email, phone: r.phone || '', key: r.role === 'free' ? r.key : '', ks: r.ks || null, exp: r.exp, session: r.session, gender: r.gender || '', role: r.role || 'student', staff: r.staff || '', files: r.files || {}, display: r.display || r.name, avatar: r.avatar || '' };
      lsSet(LS.auth, auth); route();
    } catch (e) { renderLogin(_T('تعذّر الاتصال بالخادم، حاول مرة أخرى.')); }
  }

  // ---------- header ----------
  function header(dateText) {
    const wa = 'https://wa.me/966508003683?text=' + encodeURIComponent(_T('السلام عليكم، أحتاج دعم فني في الاختبارات المحاكية Q-Guide\n') + (auth.display || auth.name || '') + ' · ' + (auth.email || '') + _T('\nالمشكلة: '));
    return _T`<header class="hdr"><div class="lg"><img src="/assets/logo.png" alt="">Q-Guide</div><div class="date">${esc(dateText || today())}</div><a class="wa" href="${wa}" target="_blank" rel="noopener" title="دعم فني عبر واتساب">💬 <span>دعم</span></a>${window.QGL ? QGL.btn('lng') : ''}
      <div class="user"><span>${esc(auth.display || auth.name || '')}</span><img src="${auth.avatar ? esc(auth.avatar) : '/assets/logo.png'}" alt="" referrerpolicy="no-referrer" onerror="this.src='/assets/logo.png'"></div></header>`;
  }

  // ---------- lobby ----------
  async function renderLobby() {
    document.title = _T('الاختبارات المحاكية | Q-Guide');
    // ⚡ نعرض آخر حالة محفوظة فوراً، ونحدّثها من الخادم في الخلفية
    const cached = lsGet(LS.exState, null); const mine = ++lobbySeq;
    if (cached && cached.e === auth.email && cached.tests) { state = cached.tests; try { if (!manifest) manifest = await (await fetch('/test/data/manifest.json', { cache: 'force-cache' })).json(); paintLobby(true); } catch (e) {} }
    else app.innerHTML = header() + _T('<div class="page ar"><div class="card center"><div class="spin" style="margin:0 auto 10px"></div>جارٍ تحميل اختباراتك…</div></div>');
    try {
      const [mf, r] = await Promise.all([manifest ? Promise.resolve(manifest) : fetch('/test/data/manifest.json', { cache: 'force-cache' }).then(x => x.json()), api({ op: 'exam_state', session: auth.session })]);
      manifest = mf;
      if (!r.ok) { if (r.error === 'kicked' || r.error === 'session') return logout(esc(r.msg || '')); throw new Error(r.error); }
      state = r.tests; lsSet(LS.exState, { e: auth.email, tests: state, t: Date.now() });
    } catch (e) { if (cached && cached.e === auth.email) return; app.innerHTML = header() + _T`<div class="page ar"><div class="card">تعذّر الاتصال بالخادم (${esc(e.message)}). <a href="#" onclick="location.reload()">أعد المحاولة</a></div></div>`; return; }
    if (mine !== lobbySeq) return;   // المستخدم انتقل لصفحة أخرى أثناء التحميل
    paintLobby(false);
  }
  let lobbySeq = 0, lobbyJump = 0;
  function paintLobby(stale) {
    const cards = manifest.map(t => {
      if (isFree() && FREE_TESTS.indexOf(t.id) < 0) return _T`<div class="tcard lk" id="tc-${t.id}"><div style="display:flex;justify-content:space-between;align-items:center"><span class="t">${esc(TT(t))}</span><span class="pill lock" title="للمشتركين في الدورة">🔒</span></div>${EN_ ? '' : `<div class="mut" style="font-size:13px">${esc(t.en)}</div>`}<div class="meta">4 أقسام × 24 سؤال · 25 دقيقة لكل قسم</div><div style="margin-top:auto">${APP ? _T('<span class="pill lock">🔒 للمشتركين</span>') : _T`<a class="btn ghost" href="${SUB_URL}-${t.id}">اشترك وافتحه</a>`}</div></div>`;
      const s = state[t.id] || { status: 'none' };
      let body, act;
      if (s.status === 'done') { const fn = s.first && s.attempts > 1 ? _T`<div class="meta">⭐ المحسوب في لوحة الصدارة: المحاولة الأولى ${s.first.pct}% (${s.first.total}/96)</div>` : ''; body = _T`<div class="score">${s.pct}%<small> · ${s.total}/96</small></div><div class="meta">لفظي ${s.vpct}% · كمي ${s.qpct}% · المحاولة ${s.attempt || 1}</div>${fn}`; act = _T`<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn ghost" data-rev="${t.id}">مراجعة الإجابات</button><button class="btn" data-retake="${t.id}">🔁 إعادة الاختبار</button></div>`; }
      else if (s.status === 'in_progress') { body = _T`<div class="meta">متوقف عند القسم ${s.nextSection} من 4</div>`; act = _T`<button class="btn" data-go="${t.id}">متابعة الاختبار</button>`; }
      else { body = _T`<div class="meta">4 أقسام × 24 سؤال · 25 دقيقة لكل قسم${isFree() ? '' : _T(' · أول محاولة تُحسب في لوحة الصدارة')}</div>`; act = _T`<button class="btn" data-go="${t.id}">ابدأ الاختبار</button>`; }
      const pill = s.status === 'done' ? _T('<span class="pill done">مكتمل</span>') : s.status === 'in_progress' ? _T('<span class="pill prog">جارٍ</span>') : _T('<span class="pill none">لم يبدأ</span>');
      const adm = auth.role === 'admin' && s.status !== 'none' ? _T`<button class="btn sm ghost" data-reset="${t.id}" style="margin-top:6px">إعادة تعيين (مشرف)</button>` : '';
      return `<div class="tcard" id="tc-${t.id}"><div style="display:flex;justify-content:space-between;align-items:center"><span class="t">${esc(TT(t))}</span>${pill}</div>${EN_ ? '' : `<div class="mut" style="font-size:13px">${esc(t.en)}</div>`}${body}<div style="margin-top:auto">${act}${adm}</div></div>`;
    }).join('');
    app.innerHTML = header() + _T`<div class="page ar">
      <div class="card"><h1>الاختبارات المحاكية</h1><p class="mut" style="margin:0">محاكاة كاملة لاختبار قياس (قدرات إنجليزي) المحوسب: كل اختبار 4 أقسام، في كل قسم 24 سؤالاً مختلطاً (لفظي ثم كمي) ومدته 25 دقيقة. المؤقت يعمل من الخادم، ولا يمكن الرجوع لقسم انتهى. <b>المحاولات غير محدودة</b>${isFree() ? '.' : _T('، لكن <b>أول محاولة فقط</b> هي التي تُحسب في لوحة الصدارة — فادخلها وأنت مستعد.')}</p>
      <p style="margin:10px 0 0;display:flex;gap:8px;flex-wrap:wrap;align-items:center"><a class="btn ghost sm" href="/p/">← منصة التدريب</a>${isFree() ? '' : _T('<a class="btn ghost sm" href="/p/#board-exam">🏆 لوحة الصدارة</a>')}${stale ? _T('<span class="mut" style="font-size:12.5px">⟳ جارٍ التحديث…</span>') : ''}</p></div>
      ${isFree() ? _T`<div class="freeb"><div><b>أنت على الحساب المجاني</b><span>الاختبار المحاكي 1 مفتوح لك كامل. الاختبارات الـ 16 الباقية، مع أقسام الدورة كلها، للمشتركين.</span></div>${APP ? '' : _T`<a class="btn gold" href="${SUB_URL}">اشترك في الدورة</a>`}</div>` : ''}
      <div class="tests">${cards}</div></div>`;
    document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => startFlow(b.dataset.go));
    document.querySelectorAll('[data-rev]').forEach(b => b.onclick = () => renderReview(b.dataset.rev));
    document.querySelectorAll('[data-retake]').forEach(b => b.onclick = async () => { if (!await QGDlg.confirm(_T('بدء محاولة جديدة؟ نتيجتك الأولى تبقى هي المحسوبة في لوحة الصدارة، وهذه المحاولة للتدريب.'), { ok: _T('ابدأ') })) return; [1, 2, 3, 4].forEach(k => lsDel(LS.ex + b.dataset.retake + '_' + k)); startFlow(b.dataset.retake, true); });
    document.querySelectorAll('[data-reset]').forEach(b => b.onclick = async () => { if (!await QGDlg.confirm(_T('إعادة تعيين هذا الاختبار لك (مشرف)؟'), { danger: true })) return; await api({ op: 'exam_reset', session: auth.session, test: b.dataset.reset }); [1, 2, 3, 4].forEach(k => lsDel(LS.ex + b.dataset.reset + '_' + k)); renderLobby(); });

    // 📅 جاي من خطة المذاكرة (/test/#t5): نبيّن الاختبار نفسه
    const hm = /^#(t\d{1,2})$/.exec(location.hash), hc = hm && document.getElementById('tc-' + hm[1]);
    if (hc) { hc.classList.add('hl'); if (!lobbyJump) { lobbyJump = 1; setTimeout(() => hc.scrollIntoView({ block: 'center', behavior: 'smooth' }), 80); } }
  }

  // ---------- flow ----------
  let T = null; // current test data
  async function startFlow(id, retake) {
    if (isFree() && FREE_TESTS.indexOf(id) < 0) { location.href = SUB_URL + '-' + id; return; }
    if (isFree() && window.QGT) QGT.page('test:' + id);
    const s = state[id] || { status: 'none' };
    if (s.status === 'done' && !retake) return renderReview(id);
    app.innerHTML = header() + '<div class="page center"><div class="spin" style="margin:30px auto"></div>Loading test…</div>';
    try { T = await loadTest(id); } catch (e) { return renderLobby(); }
    if (s.status === 'in_progress' && s.deadline && s.deadline > Date.now()) return runSection(id, s.nextSection, s.deadline);
    if (s.status === 'in_progress') return sectionIntro(id, s.nextSection);
    testIntro(id);
  }
  function testIntro(id) {
    app.innerHTML = header() + _T`<div class="page"><div class="card instr">
      <h1>${esc(T.en)} — Test Instructions</h1>
      <ul>
        <li>The test consists of <b>4 sections</b>, each with <b>24 multiple-choice questions</b> (verbal questions first, then quantitative).</li>
        <li>Each section is timed: <b>25 minutes</b>. The timer runs on the server; closing the page does not stop it.</li>
        <li>When a section's time ends it is submitted automatically and you move to the next section. You cannot return to a previous section.</li>
        <li>Within a section you may move freely between questions, change answers, and mark questions for review.</li>
        <li>Use <b>Save &amp; Next</b> to save your answer. Unanswered questions are counted as wrong. There is no penalty for guessing.</li>
        <li>Use the <b>End Section</b> button only when you have finished the section.</li>
        <li>You may retake the test as many times as you like, but <b>only your first attempt counts</b> on the leaderboard. Your detailed result and explanations appear after the last section.</li>
      </ul>
      ${EN_ ? '' : '<p class="ar mut" style="font-size:14px">الاختبار يحاكي قياس المحوسب بالكامل: المؤقت لكل قسم على حدة، والأسئلة مختلطة (لفظي ثم كمي)، ولا يمكن العودة لقسم انتهى.</p>'}
      <div style="display:flex;gap:10px;justify-content:flex-end"><a class="btn ghost" href="#" id="back">Back</a><button class="btn" id="start">Start Test</button></div></div></div>`;
    $('#back').onclick = e => { e.preventDefault(); renderLobby(); };
    $('#start').onclick = () => sectionIntro(id, 1);
  }
  function sectionIntro(id, sec) {
    app.innerHTML = header() + `<div class="page"><div class="card instr">
      <h1>Section ${sec} of 4</h1>
      <p><b>24 questions</b> · <b>25 minutes</b>. The timer starts when you press <b>Start Section</b>.</p>
      <ul><li>Verbal: analogy, sentence completion, contextual error, reading comprehension.</li><li>Quantitative: arithmetic, algebra, geometry, statistics and comparison questions.</li></ul>
      <div style="display:flex;gap:10px;justify-content:flex-end"><button class="btn" id="start">Start Section ${sec}</button></div></div></div>`;
    $('#start').onclick = async () => {
      $('#start').disabled = true;
      try {
        const r = await api({ op: 'exam_start', session: auth.session, test: id, section: sec });
        if (!r.ok) { if (r.error === 'kicked' || r.error === 'session') return logout(esc(r.msg || '')); await QGDlg.alert(r.msg || r.error); return renderLobby(); }
        const skew = Date.now() - r.serverNow;   // local clock offset
        runSection(id, sec, r.deadline + skew);
      } catch (e) { QGDlg.alert(_T('تعذّر الاتصال بالخادم')); $('#start').disabled = false; }
    };
  }

  // ---------- section runner ----------
  let E = null;
  function runSection(id, sec, deadline) {
    const S = T.sections[sec - 1];
    const saved = lsGet(LS.ex + id + '_' + sec, { a: Array(24).fill(null), m: Array(24).fill(0), v: Array(24).fill(0) });
    E = { id, sec, S, deadline, a: saved.a, m: saved.m, v: saved.v, cur: 0, timer: null, submitting: false };
    document.title = `${T.en} — Section ${sec} | Q-Guide`;
    app.innerHTML = header() + `<div class="exam">
      <aside class="side">
        <div class="box time" id="time"><div class="l">Remaining time</div><div class="v" id="tv">25:00</div></div>
        <div class="box ucard"><img src="/assets/logo.png" alt=""><div class="i">Username: ${esc(auth.name || '')}<br>User: ${esc((auth.email || '').split('@')[0])}</div></div>
        <div class="box sec">Current section: ${sec}/4<br>Total questions: 24</div>
        <div class="box cnt"><div class="rem"><b id="c_rem">24</b>Remaining<br>in section</div><div class="ans"><b id="c_ans">0</b>Answered</div><div class="vis"><b id="c_vis">0</b>Visited</div><div class="nv"><b id="c_nv">24</b>Not<br>visited</div></div>
        <div class="box"><div class="grid" id="grid"></div></div>
        <div class="sbtns"><button class="btn" id="b_sinstr">Section Instructions</button><button class="btn" id="b_tinstr">Test Instructions</button><button class="btn red" id="b_end">${sec < 4 ? 'End Section' : 'End Test'}</button><button class="btn" id="b_eq">Equations</button><button class="btn pen" id="b_pen" style="grid-column:1/-1">✎ Pen / Scratch</button></div>
      </aside>
      <section class="main">
        <div class="mtop"><div class="fsz"><button id="fsm">-A</button><button id="fs0">A</button><button id="fsp">+A</button></div><div class="qno">Question No. <b id="qn">1</b></div></div>
        <div class="qhost" id="qhost"><div class="qbody" id="qb"></div></div>
        <div class="mbot"><label><input type="checkbox" id="mark"> Mark question for review</label><button class="btn" id="prev">Previous →</button><button class="btn" id="next">Save &amp; Next</button><button class="btn red" id="b_end2">${sec < 4 ? 'End Section ▶' : 'End Test'}</button></div>
      </section></div><div id="modal"></div>`;
    $('#fsm').onclick = () => setFs(lsGet(LS.fs, 1) - .1); $('#fsp').onclick = () => setFs(lsGet(LS.fs, 1) + .1); $('#fs0').onclick = () => setFs(1);
    $('#prev').onclick = () => { saveCur(); show(Math.max(0, E.cur - 1)); };
    $('#next').onclick = () => { saveCur(); if (E.cur < 23) show(E.cur + 1); else { renderGrid(); if (E.a.every(x => x != null)) $('#b_end').onclick(); } };   // ⏭ v169b (المالك: «لو خلصت القسم انتقل للثاني على طول»): خلّص الأسئلة كلها ← نافذة إنهاء القسم
    $('#mark').onchange = () => { E.m[E.cur] = $('#mark').checked ? 1 : 0; persist(); renderGrid(); };
    $('#b_end').onclick = () => { saveCur(); const un = E.a.filter(x => x == null).length; modal(_T`<h3>${sec < 4 ? 'End Section' : 'End Test'}?</h3><p>${un ? `You have <b>${un}</b> unanswered question(s). ` : ''}You will not be able to return to this section.</p>${EN_ ? '' : '<p class="ar mut" style="font-size:13.5px">لن تستطيع الرجوع لهذا القسم بعد إنهائه.</p>'}`, [['Cancel', 'ghost', closeModal], ['Yes, end section', 'red', () => submit(false)]]); };
    $('#b_end2').onclick = () => $('#b_end').onclick();
    $('#b_sinstr').onclick = () => modal(`<h3>Section Instructions</h3><p>This section has 24 questions and 25 minutes. Verbal questions come first, then quantitative. Choose the best answer, press <b>Save &amp; Next</b>, and use the question grid to move between questions.</p>`, [['Close', '', closeModal]]);
    $('#b_tinstr').onclick = () => modal(`<h3>Test Instructions</h3><ul style="padding-left:18px"><li>4 sections × 24 questions, 25 minutes each.</li><li>No return to a finished section.</li><li>Unanswered = wrong; no penalty for guessing.</li></ul>`, [['Close', '', closeModal]]);
    $('#b_eq').onclick = () => modal(`<h3>Equations</h3><div class="eq">
      <div><b>Geometry</b>Area of square = s²<br>Area of rectangle = l × w<br>Area of triangle = ½ × b × h<br>Area of circle = πr² · Circumference = 2πr<br>Area of trapezoid = ½(a + b)h<br>Pythagoras: a² + b² = c²<br>Sum of angles in a polygon = (n − 2) × 180°<br>Volume of cube = s³ · Cuboid = l × w × h<br>Cylinder = πr²h · Sphere = 4/3 πr³</div>
      <div><b>Arithmetic</b>Percent change = (new − old)/old × 100<br>Average = sum ÷ count<br>Speed = distance ÷ time<br>Simple interest = P × r × t<br>a² − b² = (a − b)(a + b)<br>(a ± b)² = a² ± 2ab + b²<br>Sum 1…n = n(n + 1)/2<br>n! = n × (n − 1) × … × 1<br>Probability = favorable ÷ total</div></div>`, [['Close', '', closeModal]]);
    document.onkeydown = e => { if (!E || e.ctrlKey || e.metaKey) return; const k = (e.key || '').toLowerCase();   /* 🐞 v143: Safari autofill sends keydown with no key (same fix as p/app.js in v116) */ const i = 'abcd'.indexOf(k) >= 0 ? 'abcd'.indexOf(k) : '1234'.indexOf(k); if (i >= 0) pick(i); else if (k === 'enter') $('#next').click(); };
    E.pen = QGPen.attach($('#qhost'), { autosave: false, onToggle: on => { const b = $('#b_pen'); if (b) { b.classList.toggle('red', on); b.textContent = on ? '✕ Close Pen' : '✎ Pen / Scratch'; } } });
    E.penStore = {};
    $('#b_pen').onclick = () => E.pen.toggle();
    show(E.a.findIndex(x => x == null) >= 0 ? 0 : 0);
    tick(); E.timer = setInterval(tick, 500);
  }
  function persist() { if (E) lsSet(LS.ex + E.id + '_' + E.sec, { a: E.a, m: E.m, v: E.v }); }
  function saveCur() { if (!E) return; const sel = $('.opt.sel'); E.a[E.cur] = sel ? +sel.dataset.k : null; persist(); }
  function pick(k) { document.querySelectorAll('.opt').forEach(o => o.classList.toggle('sel', +o.dataset.k === k)); E.a[E.cur] = k; persist(); renderGrid(); }
  // 🧯 v186: سؤال ما انرسم: رسالة مكانه (التنقل والوقت يكملون) بدل صفحة فاضية
  function show(i) {
    const qb = $('#qb'), before = qb && qb.innerHTML;
    try { return show0(i); } catch (e) {
      try { if (qb && qb.innerHTML === before) qb.innerHTML = '<div class="qinstr">This question could not be shown. Use Next / Previous, or reload the page.<br>تعذّر عرض هالسؤال. استخدم التالي أو السابق، أو أعد تحميل الصفحة.</div>'; } catch (x) {}   // i18n:skip
      try { $('#prev').disabled = i === 0; renderGrid(); } catch (x) {}
    }
  }
  function show0(i) {
    if (E.pen && E.cur != null && E.penStore) E.penStore[E.cur] = E.pen.getStrokes();
    E.cur = i; E.v[i] = 1; persist();
    const it = E.S.items[i]; $('#qn').textContent = i + 1; $('#mark').checked = !!E.m[i];
    let h = `<div class="qinstr">${INSTR[it.type] || ''}</div>`;
    if (it.type === 'read') h += `<div class="passage"><h4>${esc(it.ptitle || 'Passage')}</h4>${pmWrap(it.passage, esc)}</div>`;
    if (it.type === 'quant') h += `<div class="qimg"><img src="${it.img}" width="${it.w}" height="${it.h}" alt="Question"></div>`;
    else h += `<p class="qtext">${it.type === 'ana' ? '<b>' + esc(it.q) + '</b>' : it.type === 'err' ? erWrap(it.q, it.opts, esc) : esc(it.q)}</p>`;
    h += `<div class="opts">` + it.opts.map((o, k) => `<button class="opt ${E.a[i] === k ? 'sel' : ''}" data-k="${k}"><span class="L">${LETTERS[k]}</span><span>${it.type === 'quant' ? qOpt(o.replace(/^[A-D]\)\s*/, '')) : esc(o)}</span></button>`).join('') + '</div>';
    $('#qb').innerHTML = h; $('#qb').scrollTop = 0;
    if (E.pen) { E.pen.setKey(null, E.penStore[i] || []); setTimeout(() => E.pen.resize(), 50); }
    document.querySelectorAll('.opt').forEach(o => o.onclick = () => pick(+o.dataset.k));
    $('#prev').disabled = i === 0; $('#next').textContent = i < 23 ? 'Save & Next' : 'Save';
    renderGrid();
  }
  function renderGrid() {
    const ans = E.a.filter(x => x != null).length, vis = E.v.filter(Boolean).length;
    $('#c_rem').textContent = 24 - ans; $('#c_ans').textContent = ans; $('#c_vis').textContent = vis; $('#c_nv').textContent = 24 - vis;
    $('#grid').innerHTML = E.S.items.map((x, i) => `<button class="${E.a[i] != null ? 'ans' : (E.v[i] ? 'vis' : 'nv')} ${E.m[i] ? 'mk' : ''} ${i === E.cur ? 'cur' : ''}" data-i="${i}">${i + 1}</button>`).join('');
    document.querySelectorAll('#grid button').forEach(b => b.onclick = () => { saveCur(); show(+b.dataset.i); });
  }
  function tick() {
    if (!E) return; const left = Math.max(0, E.deadline - Date.now()); const m = Math.floor(left / 60000), s = Math.floor(left % 60000 / 1000);
    $('#tv').textContent = String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    $('#time').classList.toggle('warn', left < 5 * 60000);
    if (left <= 0) submit(true);
  }
  function modal(html, btns) { $('#modal').innerHTML = `<div class="modal"><div class="m">${html}<div class="acts">${btns.map((b, i) => `<button class="btn ${b[1]}" data-b="${i}">${b[0]}</button>`).join('')}</div></div></div>`; btns.forEach((b, i) => { $(`[data-b="${i}"]`).onclick = b[2]; }); }
  function closeModal() { const m = $('#modal'); if (m) m.innerHTML = ''; }
  async function submit(auto) {
    if (!E || E.submitting) return; E.submitting = true; clearInterval(E.timer); document.onkeydown = null; saveCur(); closeModal();
    const { id, sec } = E; const answers = E.a.slice();
    const ov = document.createElement('div'); ov.className = 'overlay'; ov.innerHTML = '<div class="spin"></div>' + (auto ? 'Time is up — submitting section…' : 'Submitting section…'); document.body.appendChild(ov);
    let r = null;
    for (let tries = 0; tries < 4 && !(r && r.ok); tries++) {
      try { r = await api({ op: 'exam_submit', session: auth.session, test: id, section: sec, answers, qe: QGE.ok[id] || 0 }); } catch (e) { r = null; }
      if (!(r && r.ok)) await new Promise(res => setTimeout(res, 1500));
    }
    ov.remove(); E = null;
    if (!r || !r.ok) { if (r && (r.error === 'kicked' || r.error === 'session')) return logout(esc(r.msg || '')); QGDlg.alert(_T('تعذّر تسليم القسم، تأكد من الإنترنت ثم أعد فتح الصفحة — إجاباتك محفوظة.')); return renderLobby(); }
    lsDel(LS.ex + id + '_' + sec);
    state[id] = r.state;
    if (r.state.status === 'done') return renderResult(id);
    sectionIntro(id, r.state.nextSection);
  }

  // ---------- result & review ----------
  async function renderResult(id) {
    app.innerHTML = header() + '<div class="page center"><div class="spin" style="margin:30px auto"></div></div>';
    const r = await api({ op: 'exam_result', session: auth.session, test: id, qe: QGE.ok[id] || 0 }); if (!r.ok) return renderLobby();
    const s = r.state; const t = manifest.find(x => x.id === id) || { title: id };
    app.innerHTML = header() + _T`<div class="page ar"><div class="card"><h1>نتيجة ${esc(TT(t))}</h1>
      <div class="res"><div class="center"><div class="big">${s.pct}<small>%</small></div><div class="mut">${s.total} إجابة صحيحة من 96</div>
      <p style="margin:14px 0 0;font-weight:700;color:#0F3D37">${s.pct >= 85 ? _T('ممتاز! مستوى متقدم 🌟') : s.pct >= 70 ? _T('جيد جداً 👏 — راجع الأخطاء وستتقدم أكثر') : s.pct >= 55 ? _T('جيد 💪 — ركّز على الأقسام الأضعف') : _T('ابدأ بمراجعة الشرح وأعد التدريب على الأقسام في منصة التدريب 📘')}</p></div>
      <div><div class="stat"><span>اللفظي</span><b>${s.vpct}%</b></div><div class="stat"><span>الكمي</span><b>${s.qpct}%</b></div>${(s.secScores || []).map((c, i) => _T`<div class="stat"><span>القسم ${i + 1}</span><b>${c}/24</b></div>`).join('')}</div></div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:18px"><button class="btn" id="rev">مراجعة الإجابات مع الشرح</button><a class="btn ghost" href="/test/" onclick="location.reload()">كل الاختبارات</a><a class="btn ghost" href="/p/">منصة التدريب</a></div></div></div>`;
    $('#rev').onclick = () => renderReview(id, r);
  }
  async function renderReview(id, res) {
    app.innerHTML = header() + '<div class="page center"><div class="spin" style="margin:30px auto"></div></div>';
    try { if (!T || T.id !== id) T = await loadTest(id); if (!res) res = await api({ op: 'exam_result', session: auth.session, test: id, qe: QGE.ok[id] || 0 }); } catch (e) { return renderLobby(); }
    if (!res.ok) return renderLobby();
    const t = manifest.find(x => x.id === id) || { title: id };
    let h = _T`<div class="page"><div class="card ar"><h1>مراجعة ${esc(TT(t))}</h1><p class="mut">النتيجة ${res.state.pct}% · ${res.state.total}/96 — الأخضر إجابتك الصحيحة، الأحمر إجابتك الخاطئة والصحيح معلّم.</p><a class="btn ghost sm" href="/test/" onclick="location.reload()">← رجوع</a></div>`;
    res.sections.forEach(sec => {
      const S = T.sections[sec.n - 1];
      h += _T`<h2 class="ar" style="margin:18px 0 10px">القسم ${sec.n} — ${sec.c}/24</h2>`;
      S.items.forEach((it, i) => {
        const a = sec.a[i], k = it.ans, ok = a === k;
        h += `<div class="rv"><div class="h"><span>Q${i + 1} · ${INSTR[it.type] ? it.type.toUpperCase() : ''}</span><span class="${ok ? 'ok' : 'bad'}">${ok ? '✓ Correct' : (a == null ? '— Not answered' : '✗ Wrong')}</span></div>
          ${it.type === 'read' ? `<details><summary class="mut" style="cursor:pointer;font-size:13px">Passage: ${esc(it.ptitle || '')}</summary><div class="passage" style="max-height:none">${pmWrap(it.passage, esc)}</div></details>` : ''}
          ${it.type === 'quant' ? `<img src="${it.img}" alt="">` : `<p class="qtext" style="text-align:left">${it.type === 'err' ? erWrap(it.q, it.opts, esc) : esc(it.q)}</p>`}
          ${it.opts.map((o, j) => `<div class="o ${j === k ? 'k' : (j === a ? 'w' : '')}">${LETTERS[j]}) ${it.type === 'quant' ? qOpt(o.replace(/^[A-D]\)\s*/, '')) : esc(o.replace(/^[A-D]\)\s*/, ''))}${j === k ? ' ✓' : (j === a ? ' ✗' : '')}</div>`).join('')}
          ${window.QGAI ? `<div class="ar">${QGAI.slot({ ref: id + ':' + sec.n + ':' + i, pick: a == null ? null : a, wrong: a != null && !ok, label: _T`Q${i + 1} · القسم ${sec.n} · الإجابة الصحيحة ${LETTERS[k]}${a != null && !ok ? _T` · إجابتك ${LETTERS[a]} ✗` : ''}` })}</div>` : ''}
          ${it.ar && it.ar.q ? _T`<div class="ex ar tr"><b>🇸🇦 الترجمة:</b> ${it.type === 'quant' ? qFx(it.ar.q) : arMath(it.ar.q)}${(it.ar.o || []).some(Boolean) ? `<div class="tro">${it.opts.map((o, j) => `<span class="${j === k ? 'k' : ''}">${LETTERS[j]}) ${it.type === 'quant' ? qFx((it.ar.o || [])[j] || '') : arMath((it.ar.o || [])[j] || '')}</span>`).join('')}</div>` : ''}${it.wd && it.wd.length ? `<div class="wds">${it.wd.filter(x => !/^(ahmed|khalid|khaled|mohamed|mohammed|muhammad|sara|sarah|nora|ali|saad)$/.test(x[0])).map(x => `<span><b dir="ltr">${esc(x[0])}</b> ${esc(x[1])}</span>`).join('')}</div>` : ''}</div>` : ''}</div>`;
      });
    });
    app.innerHTML = header() + h + '</div>'; window.scrollTo(0, 0);
    if (window.QGAI) QGAI.fill(app);
  }

  // 🤖 المساعد الذكي «اشرح لي» في مراجعة الاختبار
  if (window.QGAI) QGAI.init({ api: window.QG.API, session: () => auth && auth.session, fmt: arFx, free: isFree, onSub: () => { location.href = SUB_URL; } });
  applyFs(); if (!gsiFromHash()) route();
})();
