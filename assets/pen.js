/* QGPen — a drawing layer (pen / highlighter / eraser, + text) over any element. Pointer events (mouse, touch, stylus).
   const pen = QGPen.attach(hostEl, { storageKey, text: true }); pen.setTool('pen'|'hl'|'eraser'|'text'); pen.toggle(on); pen.undo(); pen.clear(); pen.save()/load()
   Drawing coordinates are stored relative to the host size (0..1) so they survive resizing.
   Text (opts.text): press anywhere to type · drag a text to move it · press it to edit · empty it or rub it with the eraser to delete it.
   opts.onTap(x, y): a press without moving (pen / highlighter / text) is offered to the page first (e.g. tap a word → its translation); return true to keep it from drawing a dot or opening a text box.
   opts.onDraw(cur): the stroke being drawn, on every move (null when it ends) · api.setCur(cur) draws one sent from another window.
   Texts live in the same list as the strokes ({t:'txt', x, y, s, c, z, d}), so undo / clear / save cover both.
   Text size z = a share of the host width, or of its shorter side with opts.zMin (a card that can be portrait or landscape).
   v10 (29 Nov 2026, owner «ضيف ادوات اكثر وخطوط اكثر ومميزات اكثر»): opts.rich = a fuller toolbar (pen, highlighter, text, line, arrow, box, circle,
   eraser · 8 colours · 4 widths · dashed · undo / redo · clear · «القلم فقط» = only a stylus or mouse draws, fingers scroll) shown fixed at the top
   of the screen (opts.barHost, default document.body) while the pen is on; the last tool / colour / width are remembered (qg_pen_prefs).
   Shapes are strokes {t: 'line'|'arrow'|'rect'|'ell', p: [start, end]}; any stroke may carry ds: 1 (dashed). api.redo() after undo.
   v11 (29 Nov 2026, owner «خل فيه خطوط اكثر يعني خط ريشة … وخل طريقة عرضها بشكل كويس على جنب المذكرة ويمدي الطالب يغير مكانها»):
   pen kinds (ps): ball (default) · nib = calligraphy, width follows the direction · brush = width follows speed / stylus pressure, tapered ends ·
   pencil = grainy grey-ish line · marker = broad flat ink. Points may carry a 3rd value = stylus pressure. The rich bar is a panel at the side
   of the screen (3 columns), dragged by its top handle anywhere, can be folded to a small chip; place + fold remembered (qg_pen_pos).
   v12 (29 Nov 2026, owner «مايمديك تخليها موجودة عند استوديو التيك توك»): api.state(), api.sync(), opts.onPick(state), opts.onChange() after undo/redo/clear/new stroke so a page with its own
   tool buttons (the TikTok studio) stays in step with the panel. */
(function () {
  'use strict';
  const COLORS = { pen: ['#D62828', '#1F5FBF', '#111111', '#1B9E63'], hl: ['rgba(255,235,59,.45)', 'rgba(76,175,80,.35)', 'rgba(255,152,0,.4)'] };
  const STRONG = /[A-Za-zÀ-ɏ֐-ࣿיִ-﷿ﹰ-ﻼ]/, RTLC = /[֐-ࣿיִ-﷿ﹰ-ﻼ]/;
  const dirOf = s => { const m = STRONG.exec(s || ''); return m && RTLC.test(m[0]) ? 'rtl' : 'ltr'; };   // أول حرف يحدد الاتجاه: عربي ← يمين
  const clamp = v => Math.max(0, Math.min(1, v));
  function attach(host, opts) {
    opts = opts || {};
    const st = { on: false, tool: 'pen', color: COLORS.pen[0], solid: COLORS.pen[0], width: 2.4, ps: 'ball', strokes: [], hist: [], redo: [], dash: 0, stylus: 0, cur: null, dels: null, down: null, key: opts.storageKey || null, save: opts.autosave !== false };
    host.style.position = host.style.position || 'relative';
    const cv = document.createElement('canvas'); cv.className = 'qgpen-canvas'; host.appendChild(cv);
    const ctx = cv.getContext('2d');
    const L = (ar, en) => window.QGL && QGL.en ? en : ar;   // 🌐 عربي / English
    const bar = document.createElement('div'); bar.className = 'qgpen-bar'; bar.innerHTML = `
      <button data-t="pen" class="on" title="${L('قلم', 'Pen')}">✎</button>
      <button data-t="hl" title="${L('تظليل', 'Highlighter')}">▬</button>
      <button data-t="eraser" title="${L('ممحاة', 'Eraser')}">◌</button>
      <span class="sep"></span>
      ${COLORS.pen.map((c, i) => `<button data-c="${c}" class="sw ${i === 0 ? 'on' : ''}" style="background:${c}" title="${L('لون', 'Color')}"></button>`).join('')}
      <span class="sep"></span>
      <button data-w="thin" title="${L('رفيع', 'Thin')}">─</button><button data-w="thick" title="${L('عريض', 'Thick')}">━</button>
      <span class="sep"></span>
      <button data-a="undo" title="${L('تراجع', 'Undo')}">↶</button><button data-a="clear" title="${L('مسح الكل', 'Clear all')}">🗑</button>
      <button data-a="off" title="${L('إغلاق القلم', 'Close the pen')}">✕</button>`;
    const SHAPES = { line: 1, arrow: 1, rect: 1, ell: 1 }, RICH_C = ['#D62828', '#1F5FBF', '#111111', '#1B9E63', '#EA7A13', '#7B3FD1', '#D6337F', '#8A5A2B'], RICH_W = [1.6, 2.6, 4, 6.5];
    const RICH_HL = { '#D62828': 'rgba(255,120,120,.4)', '#1F5FBF': 'rgba(90,170,255,.38)', '#111111': 'rgba(255,235,59,.45)', '#1B9E63': 'rgba(76,175,80,.35)', '#EA7A13': 'rgba(255,152,0,.4)', '#7B3FD1': 'rgba(180,120,255,.35)', '#D6337F': 'rgba(255,105,180,.35)', '#8A5A2B': 'rgba(210,170,110,.4)' };
    const POS = 'qg_pen_pos', BP = { x: 1, y: .35, f: 0 };   // مكان الشريط: نسبة من المساحة الفاضية (1 = يمين) + مصغّر؟
    const saveBP = () => { try { localStorage.setItem(POS, JSON.stringify(BP)); } catch (e) {} };
    const topMin = () => { const v = parseFloat(getComputedStyle(bar).getPropertyValue('--qgpen-top')); return (isNaN(v) ? 70 : v) + 4; };
    function placeBar() {
      if (!opts.rich || !bar.classList.contains('on')) return;
      const w = bar.offsetWidth, h = bar.offsetHeight, m = 6, t = topMin();
      bar.style.left = Math.round(m + Math.max(0, innerWidth - w - 2 * m) * BP.x) + 'px';
      bar.style.top = Math.round(t + Math.max(0, innerHeight - h - m - t) * BP.y) + 'px';
    }
    const PSK = { ball: 1, nib: 1, brush: 1, pencil: 1, marker: 1 }, PREF = 'qg_pen_prefs', isTouch = 'ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0;
    if (opts.rich) {
      const ic = (d, sw) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="${sw || 2}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
      const PENS = [['ball', L('قلم جاف', 'Ballpoint'), ic('<path d="M4 20l4-1L19 8l-3-3L5 16z"/><path d="M14 7l3 3"/>')],
        ['nib', L('قلم ريشة', 'Calligraphy nib'), ic('<path d="M12 3l5 8-5 10-5-10z"/><path d="M12 11v5"/><circle cx="12" cy="10" r="1.2" fill="currentColor"/>')],
        ['brush', L('فرشاة', 'Brush'), ic('<path d="M20 4l-8 9"/><path d="M11.5 12.5c-2.5-.5-4.5 1-5 3.5-.3 1.6-1.2 2.6-2.5 3 3.4 1.3 7.6.4 8.4-3 .3-1.4 0-2.6-.9-3.5z" fill="currentColor" stroke="none"/>')],
        ['pencil', L('قلم رصاص', 'Pencil'), ic('<path d="M15 4l5 5L9 20H4v-5z"/><path d="M13 6l5 5"/><path d="M4 15l5 5" stroke-dasharray="1.5 1.5"/>')],
        ['marker', L('ماركر', 'Marker'), ic('<path d="M14 4l6 6-7 7-6-6z"/><path d="M7 11l-3 3v4h4l3-3"/>', 2.2)]];
      const TOOLS = [['hl', L('تظليل', 'Highlighter'), ic('<path d="M5 19h6"/><path d="M9 15l-2-2 8-8 4 4-8 8z" /><path d="M7 13l-2 4 4-2"/>')],
        ['text', L('نص', 'Text'), ic('<path d="M5 6V4h14v2"/><path d="M12 4v16"/><path d="M9 20h6"/>')], ['line', L('خط مستقيم', 'Straight line'), ic('<path d="M5 19L19 5"/>')],
        ['arrow', L('سهم', 'Arrow'), ic('<path d="M5 19L19 5"/><path d="M10 5h9v9"/>')], ['rect', L('مربع', 'Box'), ic('<rect x="4" y="6" width="16" height="12" rx="1.5"/>')],
        ['ell', L('دائرة', 'Circle'), ic('<ellipse cx="12" cy="12" rx="8.5" ry="6.5"/>')], ['eraser', L('ممحاة', 'Eraser'), ic('<path d="M8 20h11"/><path d="M4.5 14.5l9-9a2 2 0 012.8 0l3.2 3.2a2 2 0 010 2.8L13 18H8z"/>')]];
      bar.classList.add('rich'); bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', L('أدوات القلم', 'Pen tools'));
      bar.classList.add('side');
      bar.innerHTML = `<div class="qph"><span class="qpg" title="${L('اسحبني لأي مكان', 'Drag me anywhere')}" aria-hidden="true">${ic('<circle cx="9" cy="7" r="1.3"/><circle cx="15" cy="7" r="1.3"/><circle cx="9" cy="12" r="1.3"/><circle cx="15" cy="12" r="1.3"/><circle cx="9" cy="17" r="1.3"/><circle cx="15" cy="17" r="1.3"/>', 1.6)}</span>
          <button type="button" data-a="fold" class="qpf" title="${L('صغّر الأدوات', 'Fold the tools')}" aria-label="${L('صغّر الأدوات', 'Fold the tools')}">${ic('<path d="M6 12h12"/>', 2.6)}</button>
          <button type="button" data-a="off" class="off" title="${L('إغلاق القلم', 'Close the pen')}" aria-label="${L('إغلاق القلم', 'Close the pen')}">✕</button></div>
        <button type="button" data-a="unfold" class="qpu" title="${L('افتح الأدوات', 'Open the tools')}" aria-label="${L('افتح الأدوات', 'Open the tools')}"></button>
        <div class="qpb"><div class="qpl">${L('الأقلام', 'Pens')}</div><div class="g pens">${PENS.map(([p, n, i], k) => `<button type="button" data-p="${p}" title="${n}" aria-label="${n}">${i}<small>${[L('جاف', 'Ball'), L('ريشة', 'Nib'), L('فرشاة', 'Brush'), L('رصاص', 'Pencil'), L('ماركر', 'Marker')][k]}</small></button>`).join('')}</div><span class="sep"></span>
        <div class="g">${TOOLS.filter(x => opts.text || x[0] !== 'text').map(([t, n, i]) => `<button type="button" data-t="${t}" title="${n}" aria-label="${n}">${i}</button>`).join('')}</div><span class="sep"></span>
        <div class="g">${RICH_C.map(c => `<button type="button" data-c="${c}" class="sw" style="--c:${c}" title="${L('لون', 'Color')}" aria-label="${L('لون', 'Color')}"></button>`).join('')}</div><span class="sep"></span>
        <div class="g">${RICH_W.map((w, i) => `<button type="button" data-w="${w}" class="wd" title="${[L('رفيع جداً', 'Extra thin'), L('رفيع', 'Thin'), L('عريض', 'Thick'), L('عريض جداً', 'Extra thick')][i]}" aria-label="${[L('رفيع جداً', 'Extra thin'), L('رفيع', 'Thin'), L('عريض', 'Thick'), L('عريض جداً', 'Extra thick')][i]}"><i style="height:${Math.round(w * 1.3)}px"></i></button>`).join('')}
          <button type="button" data-x="dash" class="ds" title="${L('خط متقطع', 'Dashed line')}" aria-label="${L('خط متقطع', 'Dashed line')}" aria-pressed="false">${ic('<path d="M3 12h3M10 12h4M18 12h3"/>', 2.4)}</button></div><span class="sep"></span>
        <div class="g"><button type="button" data-a="undo" title="${L('تراجع', 'Undo')}" aria-label="${L('تراجع', 'Undo')}">${ic('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>')}</button><button type="button" data-a="redo" title="${L('إعادة', 'Redo')}" aria-label="${L('إعادة', 'Redo')}">${ic('<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 000 12h3"/>')}</button>
          ${isTouch ? `<button type="button" data-x="stylus" class="st" title="${L('القلم فقط: الإصبع يحرّك الصفحة وما يكتب', 'Stylus only: fingers scroll, only the pen writes')}" aria-label="${L('القلم فقط', 'Stylus only')}" aria-pressed="false">${ic('<path d="M4 20l4-1L19 8l-3-3L5 16z"/><path d="M14 4l6 6" stroke-dasharray="2 2"/>')}<b>${L('قلم فقط', 'Stylus')}</b></button>` : ''}
          <button type="button" data-a="clear" title="${L('مسح الكل', 'Clear all')}" aria-label="${L('مسح الكل', 'Clear all')}">${ic('<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/>')}</button>
          </div></div>`;
      (opts.barHost || document.body).appendChild(bar);
      try { const q = JSON.parse(localStorage.getItem(POS) || 'null'); if (q && q.x >= 0 && q.x <= 1 && q.y >= 0 && q.y <= 1) Object.assign(BP, q); } catch (e) {}
      bar.classList.toggle('folded', !!BP.f);
      const hd = bar.querySelector('.qph');
      hd.addEventListener('pointerdown', e => {   // 🖐 v11: اسحب الشريط من رأسه لأي مكان
        if (e.target.closest('button') || (e.pointerType === 'mouse' && e.button !== 0)) return;
        const r = bar.getBoundingClientRect(); bar.__d = { dx: e.clientX - r.left, dy: e.clientY - r.top, x0: e.clientX, y0: e.clientY }; bar.__drag = false;
        try { hd.setPointerCapture(e.pointerId); } catch (_) {} e.preventDefault();
      });
      hd.addEventListener('pointermove', e => {
        const d = bar.__d; if (!d) return; if (!bar.__drag && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 4) return; bar.__drag = true; bar.classList.add('drag');
        const w = bar.offsetWidth, h = bar.offsetHeight, m = 6, t = topMin();
        bar.style.left = Math.max(m, Math.min(innerWidth - w - m, e.clientX - d.dx)) + 'px'; bar.style.top = Math.max(t, Math.min(innerHeight - h - m, e.clientY - d.dy)) + 'px';
      });
      const hup = () => { const d = bar.__d; bar.__d = null; bar.classList.remove('drag'); if (!d || !bar.__drag) return;
        const w = bar.offsetWidth, h = bar.offsetHeight, m = 6, t = topMin(), sx = innerWidth - w - 2 * m, sy = innerHeight - h - m - t;
        BP.x = sx > 0 ? Math.max(0, Math.min(1, (bar.offsetLeft - m) / sx)) : 1; BP.y = sy > 0 ? Math.max(0, Math.min(1, (bar.offsetTop - t) / sy)) : 0; saveBP(); setTimeout(() => { bar.__drag = false; }, 0); };
      hd.addEventListener('pointerup', hup); hd.addEventListener('pointercancel', hup);
      // الشريط المصغّر: ضغطة تفتحه، وسحبه يحركه
      const uf = bar.querySelector('.qpu'); let ud = null;
      uf.addEventListener('pointerdown', e => { const r = bar.getBoundingClientRect(); ud = { dx: e.clientX - r.left, dy: e.clientY - r.top, x0: e.clientX, y0: e.clientY, mv: false }; try { uf.setPointerCapture(e.pointerId); } catch (_) {} });
      uf.addEventListener('pointermove', e => { if (!ud) return; if (!ud.mv && Math.hypot(e.clientX - ud.x0, e.clientY - ud.y0) < 6) return; ud.mv = true; bar.__drag = true;
        const w = bar.offsetWidth, h = bar.offsetHeight, m = 6; bar.style.left = Math.max(m, Math.min(innerWidth - w - m, e.clientX - ud.dx)) + 'px'; bar.style.top = Math.max(topMin(), Math.min(innerHeight - h - m, e.clientY - ud.dy)) + 'px'; });
      uf.addEventListener('pointerup', () => { if (ud && ud.mv) { const w = bar.offsetWidth, h = bar.offsetHeight, m = 6, t = topMin(), sx = innerWidth - w - 2 * m, sy = innerHeight - h - m - t; BP.x = sx > 0 ? Math.max(0, Math.min(1, (bar.offsetLeft - m) / sx)) : 1; BP.y = sy > 0 ? Math.max(0, Math.min(1, (bar.offsetTop - t) / sy)) : 0; saveBP(); setTimeout(() => { bar.__drag = false; }, 0); } ud = null; });
      addEventListener('resize', placeBar);
    } else if (opts.bar !== false) host.insertBefore(bar, host.firstChild);
    function richSync() {
      if (!opts.rich) return; const col = /rgba/.test(st.color) ? st.solid : st.color;
      bar.querySelectorAll('[data-t]').forEach(b => { const on = b.dataset.t === st.tool; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
      bar.querySelectorAll('[data-p]').forEach(b => { const on = st.tool === 'pen' && b.dataset.p === st.ps; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
      const cb = st.tool === 'pen' ? bar.querySelector(`[data-p="${st.ps}"]`) : bar.querySelector(`[data-t="${st.tool}"]`), uf = bar.querySelector('.qpu');
      if (uf && cb) { const sv = cb.querySelector('svg'); uf.innerHTML = (sv ? sv.outerHTML : '') + `<i style="background:${/rgba/.test(st.color) ? st.solid : st.color}"></i>`; }
      bar.querySelectorAll('[data-c]').forEach(b => { const on = b.dataset.c === col; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
      bar.querySelectorAll('[data-w]').forEach(b => { const on = Math.abs(+b.dataset.w - st.width) < .01; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
      const d = bar.querySelector('[data-x="dash"]'); if (d) { d.classList.toggle('on', !!st.dash); d.setAttribute('aria-pressed', !!st.dash); }
      const y = bar.querySelector('[data-x="stylus"]'); if (y) { y.classList.toggle('on', !!st.stylus); y.setAttribute('aria-pressed', !!st.stylus); }
      bar.querySelectorAll('[data-a="undo"]').forEach(b => b.disabled = !st.strokes.length && !st.hist.length);
      bar.querySelectorAll('[data-a="redo"]').forEach(b => b.disabled = !st.redo.length);
      bar.classList.toggle('wide', st.tool === 'hl'); cv.style.touchAction = st.stylus ? 'pan-x pan-y pinch-zoom' : ''; host.classList.toggle('qgpen-sty', !!st.stylus);
    }
    const savePref = () => { if (!opts.rich) return; try { localStorage.setItem(PREF, JSON.stringify({ t: st.tool === 'eraser' ? 'pen' : st.tool, p: st.ps, c: st.solid, w: st.width, d: st.dash, s: st.stylus })); } catch (e) {} };
    if (opts.rich) { try { const P = JSON.parse(localStorage.getItem(PREF) || 'null'); if (P) { if (RICH_C.includes(P.c)) st.solid = st.color = P.c; if (RICH_W.includes(+P.w)) st.width = +P.w; else st.width = RICH_W[1]; st.dash = P.d ? 1 : 0; st.stylus = P.s ? 1 : 0; if (PSK[P.p]) st.ps = P.p; if (P.t && P.t !== 'eraser') st.tool = P.t; if (st.tool === 'hl') st.color = RICH_HL[st.solid] || COLORS.hl[0]; } else st.width = RICH_W[1]; } catch (e) {} }
    function size() { const r = host.getBoundingClientRect(); const dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); cv.style.width = r.width + 'px'; cv.style.height = r.height + 'px'; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); paint(); }
    const ro = new ResizeObserver(size); ro.observe(host);
    function drawStroke(s) {
      const W = cv.clientWidth, H = cv.clientHeight; if (s.t === 'txt' || !s.p || !s.p.length) return;
      ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      if (s.t === 'eraser') { ctx.globalCompositeOperation = 'destination-out'; ctx.strokeStyle = 'rgba(0,0,0,1)'; ctx.lineWidth = s.w * 6; }
      else { ctx.globalCompositeOperation = s.t === 'hl' ? 'multiply' : 'source-over'; ctx.strokeStyle = s.c; ctx.lineWidth = s.t === 'hl' ? s.w * 7 : s.w; }
      if (s.t === 'pen' && s.ps && s.ps !== 'ball' && !s.ds) { penKind(s, W, H); ctx.restore(); return; }   // ✒️ v11
      if (s.t === 'pen' && s.ps === 'marker') { ctx.lineWidth = s.w * 2.6; ctx.lineCap = 'square'; ctx.globalAlpha = .88; }
      if (s.ds && s.t !== 'eraser') ctx.setLineDash([ctx.lineWidth * 2.6, ctx.lineWidth * 2.2]);
      if (SHAPES[s.t]) {   // 📐 v10: خط / سهم / مربع / دائرة من أول نقطة لآخر نقطة
        const a = s.p[0], b = s.p[s.p.length - 1], x0 = a[0] * W, y0 = a[1] * H, x1 = b[0] * W, y1 = b[1] * H; ctx.beginPath();
        if (s.t === 'rect') ctx.rect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
        else if (s.t === 'ell') ctx.ellipse((x0 + x1) / 2, (y0 + y1) / 2, Math.abs(x1 - x0) / 2 || .5, Math.abs(y1 - y0) / 2 || .5, 0, 0, Math.PI * 2);
        else { ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); }
        ctx.stroke();
        if (s.t === 'arrow') { const ang = Math.atan2(y1 - y0, x1 - x0), hl = Math.max(10, s.w * 4.5); ctx.setLineDash([]); ctx.beginPath();
          ctx.moveTo(x1 - hl * Math.cos(ang - .45), y1 - hl * Math.sin(ang - .45)); ctx.lineTo(x1, y1); ctx.lineTo(x1 - hl * Math.cos(ang + .45), y1 - hl * Math.sin(ang + .45)); ctx.stroke(); }
        ctx.restore(); return; }
      ctx.beginPath(); ctx.moveTo(s.p[0][0] * W, s.p[0][1] * H);
      for (let i = 1; i < s.p.length; i++) { const a = s.p[i - 1], b = s.p[i]; ctx.quadraticCurveTo(a[0] * W, a[1] * H, (a[0] + b[0]) / 2 * W, (a[1] + b[1]) / 2 * H); }
      const l = s.p[s.p.length - 1]; ctx.lineTo(l[0] * W, l[1] * H); ctx.stroke(); ctx.restore();
    }
    function penKind(s, W, H) {   // ✒️ v11: ريشة / فرشاة / رصاص / ماركر
      const P = s.p.map(q => [q[0] * W, q[1] * H, q[2]]), n = P.length;
      if (s.ps === 'marker') { ctx.globalAlpha = .88; ctx.lineCap = 'square'; ctx.lineWidth = s.w * 2.6; line(P); return; }
      if (s.ps === 'pencil') {   // رصاص: خط رمادي خفيف + حبيبات ثابتة (نفس الشكل كل مرة)
        let sd = Math.round((s.p[0][0] * 9301 + s.p[0][1] * 49297) * 233280) || 1; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
        ctx.lineWidth = Math.max(1, s.w * .8); ctx.globalAlpha = .78; line(P);
        ctx.globalAlpha = .28; ctx.lineWidth = Math.max(.6, s.w * .45);
        for (let k = 0; k < 2; k++) { const j = s.w * .55; line(P.map(q => [q[0] + (rnd() - .5) * j, q[1] + (rnd() - .5) * j])); }
        return;
      }
      if (s.ps === 'nib') {   // ريشة: مقطع مائل ثابت 45° = سميك بالعرض ورفيع بالمائل
        const a = -Math.PI / 4, r = Math.max(1.2, s.w * 1.9), nx = Math.cos(a) * r, ny = Math.sin(a) * r; ctx.fillStyle = s.c; ctx.lineWidth = 1;
        if (n === 1) { ctx.beginPath(); ctx.moveTo(P[0][0] - nx, P[0][1] - ny); ctx.lineTo(P[0][0] + nx, P[0][1] + ny); ctx.stroke(); return; }
        for (let i = 1; i < n; i++) { const p = P[i - 1], q = P[i]; ctx.beginPath(); ctx.moveTo(p[0] + nx, p[1] + ny); ctx.lineTo(q[0] + nx, q[1] + ny); ctx.lineTo(q[0] - nx, q[1] - ny); ctx.lineTo(p[0] - nx, p[1] - ny); ctx.closePath(); ctx.fill(); ctx.stroke(); }
        return;
      }
      // فرشاة: العرض يكبر مع البطء (أو ضغط القلم) ويدقّ في أول الخط وآخره
      const base = s.w * 2.4, wd = []; let prev = base * .8;
      for (let i = 0; i < n; i++) {
        let t; if (P[i][2] != null) t = base * (.25 + 1.1 * P[i][2]);
        else { const dd = i ? Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]) : 4; t = base * Math.max(.35, Math.min(1.3, 1.35 - dd / 26)); }
        prev = prev * .6 + t * .4; wd.push(prev);
      }
      const tp = Math.min(6, Math.floor(n / 3)); for (let i = 0; i < tp; i++) { wd[i] *= (i + 1) / (tp + 1); wd[n - 1 - i] *= (i + 1) / (tp + 1); }
      ctx.lineCap = 'round';
      if (n === 1) { ctx.fillStyle = s.c; ctx.beginPath(); ctx.arc(P[0][0], P[0][1], base / 2, 0, Math.PI * 2); ctx.fill(); return; }
      for (let i = 1; i < n; i++) { ctx.lineWidth = Math.max(.6, (wd[i - 1] + wd[i]) / 2); ctx.beginPath(); ctx.moveTo(P[i - 1][0], P[i - 1][1]); ctx.lineTo(P[i][0], P[i][1]); ctx.stroke(); }
      function line(Q) { ctx.beginPath(); ctx.moveTo(Q[0][0], Q[0][1]); for (let i = 1; i < Q.length; i++) { const a = Q[i - 1], b = Q[i]; ctx.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); } const l = Q[Q.length - 1]; ctx.lineTo(l[0] + (Q.length === 1 ? .01 : 0), l[1]); ctx.stroke(); }
    }
    function redraw() { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.restore(); st.strokes.forEach(drawStroke); if (st.cur) drawStroke(st.cur); }
    function paint() { redraw(); syncText(); }
    const ptOf = e => { const p = pos(e); if (st.cur && st.cur.ps === 'brush' || (!st.cur && st.ps === 'brush' && st.tool === 'pen')) { if (e.pointerType === 'pen' && e.pressure > 0) p.push(Math.round(e.pressure * 100) / 100); } return p; };
    function pos(e) { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; }
    // 🔍 v182: إصبعين = تكبير/تحريك الصفحة (app.js)، مو كتابة: الإصبع الثاني يلغي الخط اللي بدأ ينرسم، وما ينكتب شي لين ترتفع الأصابع كلها
    const TP = new Set(); let multi = false;
    cv.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') return; TP.add(e.pointerId); if (TP.size < 2 && !multi) return; multi = true;
      if (st.cur) { if (st.cur.t === 'eraser') up({ type: 'pointercancel' }); else { st.cur = null; st.dels = null; st.down = null; if (opts.onDraw) opts.onDraw(null); redraw(); } }
      e.stopImmediatePropagation(); });
    cv.addEventListener('pointermove', e => { if (multi && e.pointerType === 'touch') e.stopImmediatePropagation(); });
    const tUp = e => { if (e.pointerType !== 'touch') return; TP.delete(e.pointerId); if (!TP.size) multi = false; };
    cv.addEventListener('pointerup', tUp); cv.addEventListener('pointercancel', tUp);
    cv.addEventListener('pointerdown', e => { if (!st.on || st.tool === 'text') return; if (e.pointerType === 'mouse' && e.button !== 0) return; if (st.stylus && e.pointerType === 'touch') return; cv.setPointerCapture(e.pointerId); st.cur = { t: st.tool, c: st.color, w: st.width, p: [ptOf(e)] }; if (st.tool === 'pen' && st.ps !== 'ball') st.cur.ps = st.ps; if (st.dash && st.tool !== 'eraser') st.cur.ds = 1; st.dels = null; st.down = { x: e.clientX, y: e.clientY, far: false }; if (st.tool === 'eraser') eraseText(e); if (opts.onDraw) opts.onDraw(st.cur); e.preventDefault(); });
    cv.addEventListener('pointermove', e => { if (!st.cur) return; if (st.down && !st.down.far && Math.hypot(e.clientX - st.down.x, e.clientY - st.down.y) > 6) st.down.far = true; if (SHAPES[st.cur.t]) st.cur.p[1] = pos(e); else { const ev = e.getCoalescedEvents && st.cur.ps ? e.getCoalescedEvents() : null; if (ev && ev.length > 1) ev.forEach(x => st.cur.p.push(ptOf(x))); else st.cur.p.push(ptOf(e)); } if (st.cur.t === 'eraser') eraseText(e); redraw(); if (opts.onDraw) opts.onDraw(st.cur); e.preventDefault(); });
    const up = e => { if (!st.cur) return; const d = st.down; st.down = null; if (opts.onDraw) opts.onDraw(null);
      if (e.type === 'pointerup' && d && !d.far && st.cur.t !== 'eraser' && opts.onTap && opts.onTap(d.x, d.y)) { st.cur = null; st.dels = null; redraw(); return; }   // ضغطة على كلمة = للصفحة (ترجمة)، مو نقطة
      if (SHAPES[st.cur.t] && st.cur.p.length < 2) { st.cur = null; st.dels = null; redraw(); return; }   // ضغطة بدون سحب = ما فيه شكل
      st.strokes.push(st.cur); st.hist.push({ a: 'add', it: st.cur, dels: st.dels }); st.redo = []; st.cur = null; st.dels = null; redraw(); persist(); };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);

    // ✍️ النص: كل نص عنصر فوق البطاقة وتحت الحبر (يقدر يكتب بالقلم فوقه)
    const TL = opts.text ? document.createElement('div') : null, els = new Map(); let ed = null, tdrag = null;
    if (TL) { TL.className = 'qgpen-tl'; host.appendChild(TL); }
    const txtColor = () => /rgba/.test(st.color) ? st.solid : st.color;
    const txtSize = () => opts.rich && !opts.zMin ? [0.04, 0.05, 0.065, 0.085][Math.max(0, RICH_W.indexOf(st.width))] : st.width >= 4 ? 0.085 : 0.06;   // رفيع = نص عادي · عريض = نص كبير (نسبة من عرض البطاقة)
    function place(it, el) {
      const W = cv.clientWidth || host.clientWidth, H = cv.clientHeight || host.clientHeight, fs = Math.max(11, it.z * (opts.zMin ? Math.min(W, H) : W)), rtl = it.d === 'rtl';
      el.dir = it.d; el.style.fontSize = fs + 'px'; el.style.color = it.c; el.style.caretColor = it.c;
      el.style.left = it.x * W + 'px'; el.style.top = (it.y * H - fs * 0.7) + 'px';
      el.style.transform = rtl ? 'translateX(-100%)' : '';   // النقطة اللي ضغطها = بداية النص (يمين للعربي، يسار للإنجليزي)
      el.style.maxWidth = Math.max(fs * 2.5, (rtl ? it.x : 1 - it.x) * W - 6) + 'px';
    }
    function mkEl(it) { const el = document.createElement('div'); el.className = 'qgpen-t'; el.textContent = it.s; el.__it = it; els.set(it, el); TL.appendChild(el); return el; }
    function syncText() {
      if (!TL) return;
      const live = new Set(st.strokes.filter(s => s.t === 'txt')); if (ed) live.add(ed.it);
      els.forEach((el, it) => { if (!live.has(it)) { el.remove(); els.delete(it); } });
      live.forEach(it => { const el = els.get(it) || mkEl(it); if (!ed || ed.it !== it) el.textContent = it.s; place(it, el); });
    }
    function startEdit(it, isNew) {
      if (ed) commit();
      const el = els.get(it) || mkEl(it); place(it, el);
      ed = { it, el, isNew, prev: isNew ? null : { s: it.s, c: it.c, z: it.z, d: it.d } };
      el.classList.add('ed');
      try { el.contentEditable = 'plaintext-only'; } catch (e) { }
      if (el.contentEditable !== 'plaintext-only') el.contentEditable = 'true';
      el.oninput = () => { it.s = el.innerText; it.d = dirOf(it.s); place(it, el); };
      el.onkeydown = e => { e.stopPropagation(); if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Escape') { e.preventDefault(); commit(); } };
      el.onblur = () => { if (ed && ed.el === el) commit(); };
      el.focus({ preventScroll: true });
      const sel = window.getSelection(); if (sel) { const r = document.createRange(); r.selectNodeContents(el); r.collapse(false); sel.removeAllRanges(); sel.addRange(r); }
      if (opts.onText) opts.onText(true);
    }
    function commit() {
      if (!ed) return; const { it, el, isNew, prev } = ed; ed = null;
      el.onblur = el.oninput = el.onkeydown = null; el.removeAttribute('contenteditable'); el.classList.remove('ed');
      const s = (el.innerText || '').replace(/^\s+|\s+$/g, ''); it.s = s; it.d = dirOf(s);
      if (!s) {   // نص فاضي = ينحذف
        el.remove(); els.delete(it);
        if (!isNew) { Object.assign(it, prev); const i = st.strokes.indexOf(it); if (i >= 0) { st.strokes.splice(i, 1); st.hist.push({ a: 'del', it, i }); } }
      } else {
        if (isNew) { st.strokes.push(it); st.hist.push({ a: 'add', it }); }
        else if (prev.s !== s || prev.c !== it.c || prev.z !== it.z) st.hist.push({ a: 'mod', it, prev });
        el.textContent = s; place(it, el);
      }
      persist();
      const sel = window.getSelection(); if (sel && sel.anchorNode && host.contains(sel.anchorNode)) sel.removeAllRanges();
      if (document.activeElement === el) el.blur();
      if (opts.onText) opts.onText(false);
    }
    function eraseText(e) {   // الممحاة تشيل أي نص تمر عليه (والتراجع يرجعه)
      if (!TL || !els.size) return; const pad = st.width * 3;
      els.forEach((el, it) => {
        if (ed && ed.it === it) return; const r = el.getBoundingClientRect();
        if (e.clientX < r.left - pad || e.clientX > r.right + pad || e.clientY < r.top - pad || e.clientY > r.bottom + pad) return;
        const i = st.strokes.indexOf(it); if (i >= 0) { st.strokes.splice(i, 1); (st.dels || (st.dels = [])).push({ it, i }); }
        el.remove(); els.delete(it);
      });
    }
    if (TL) {
      TL.addEventListener('pointerdown', e => {
        if (!st.on || st.tool !== 'text') return; if (e.pointerType === 'mouse' && e.button !== 0) return;
        const el = e.target.closest ? e.target.closest('.qgpen-t') : null;
        if (ed && el === ed.el) return;                          // يكتب داخل النص: المؤشر يتحرك عادي
        e.preventDefault();
        if (ed) { commit(); tdrag = null; return; }              // ضغطة برّا النص اللي ينكتب = حفظه بس
        const it = el ? el.__it : null;
        tdrag = { it, el, x0: e.clientX, y0: e.clientY, p: pos(e), px: it ? it.x : 0, py: it ? it.y : 0, moved: false };
        try { TL.setPointerCapture(e.pointerId); } catch (_) { }
      });
      TL.addEventListener('pointermove', e => {
        if (!tdrag || !tdrag.it) return; const dx = e.clientX - tdrag.x0, dy = e.clientY - tdrag.y0;
        if (!tdrag.moved && Math.hypot(dx, dy) < 5) return; tdrag.moved = true; e.preventDefault();
        tdrag.it.x = clamp(tdrag.px + dx / cv.clientWidth); tdrag.it.y = clamp(tdrag.py + dy / cv.clientHeight); place(tdrag.it, tdrag.el);
      });
      const tup = e => {
        const d = tdrag; tdrag = null; if (!d) return;
        if (d.it) { if (d.moved) { st.hist.push({ a: 'mod', it: d.it, prev: { x: d.px, y: d.py } }); persist(); } else if (e.type === 'pointerup') startEdit(d.it, false); }
        else if (e.type === 'pointerup' && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 12 && !(opts.onTap && opts.onTap(d.x0, d.y0))) startEdit({ t: 'txt', x: d.p[0], y: d.p[1], s: '', c: txtColor(), z: txtSize(), d: 'ltr' }, true);
      };
      TL.addEventListener('pointerup', tup); TL.addEventListener('pointercancel', tup);
    }

    function undo() {
      if (ed) commit();
      const h = st.hist.pop();
      if (!h) { const it = st.strokes.pop(); if (it) st.redo.push({ a: 'add', it }); }   // كتابة محفوظة من قبل (بدون سجل): نشيل آخر شي مثل أول
      else if (h.a === 'mod') { h.next = {}; Object.keys(h.prev).forEach(k => h.next[k] = h.it[k]); }
      if (h) st.redo.push(h);
      if (h && h.a === 'add') { const i = st.strokes.lastIndexOf(h.it); if (i >= 0) st.strokes.splice(i, 1); if (h.dels) for (let k = h.dels.length - 1; k >= 0; k--) st.strokes.splice(Math.min(h.dels[k].i, st.strokes.length), 0, h.dels[k].it); }
      else if (!h) { /* v178: ما فيه سجل */ }
      else if (h.a === 'del') st.strokes.splice(Math.min(h.i, st.strokes.length), 0, h.it);
      else if (h.a === 'mod') Object.assign(h.it, h.prev);
      else if (h.a === 'clr') st.strokes = h.items.concat(st.strokes);
      paint(); persist();
    }
    function redo() {   // ↷ v10: يرجع آخر شي تراجع عنه
      if (ed) commit(); const h = st.redo.pop(); if (!h) return;
      if (h.a === 'add') { if (h.dels) h.dels.forEach(d => { const i = st.strokes.indexOf(d.it); if (i >= 0) st.strokes.splice(i, 1); }); st.strokes.push(h.it); }
      else if (h.a === 'del') { const i = st.strokes.indexOf(h.it); if (i >= 0) st.strokes.splice(i, 1); }
      else if (h.a === 'mod') { if (h.next) Object.assign(h.it, h.next); }
      else if (h.a === 'clr') { const S = new Set(h.items); st.strokes = st.strokes.filter(x => !S.has(x)); }
      st.hist.push(h); paint(); persist();
    }
    function clearAll() { if (ed) commit(); if (st.strokes.length) st.hist.push({ a: 'clr', items: st.strokes }); st.strokes = []; st.redo = []; paint(); persist(); }
    if (opts.rich) bar.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b || b.disabled) return;
      if (b.dataset.p) { api.setTool('pen'); st.ps = b.dataset.p; }
      else if (b.dataset.t) { api.setTool(b.dataset.t); }
      else if (b.dataset.a === 'fold' || b.dataset.a === 'unfold') { if (!bar.__drag) { BP.f = b.dataset.a === 'fold' ? 1 : 0; bar.classList.toggle('folded', !!BP.f); saveBP(); placeBar(); } }
      else if (b.dataset.c) { if (st.tool === 'eraser') api.setTool('pen'); st.solid = b.dataset.c; if (ed) { ed.it.c = b.dataset.c; place(ed.it, ed.el); } st.color = st.tool === 'hl' ? (RICH_HL[b.dataset.c] || COLORS.hl[0]) : b.dataset.c; }
      else if (b.dataset.w) { api.setWidth(+b.dataset.w); if (st.tool === 'eraser' || st.tool === 'text') {} }
      else if (b.dataset.x === 'dash') st.dash = st.dash ? 0 : 1;
      else if (b.dataset.x === 'stylus') { st.stylus = st.stylus ? 0 : 1; if (window.QGDlg && QGDlg.toast) QGDlg.toast(st.stylus ? L('القلم فقط: الإصبع يحرّك الصفحة، والقلم يكتب', 'Stylus only: fingers scroll, the pen writes') : L('الإصبع يكتب بعد', 'Fingers write again')); }
      else if (b.dataset.a === 'undo') undo();
      else if (b.dataset.a === 'redo') redo();
      else if (b.dataset.a === 'clear') { if (!st.strokes.length) clearAll(); else if (window.QGDlg) QGDlg.confirm(L('مسح كل الكتابة على هذه الصفحة؟', 'Clear all your writing on this page?'), { ok: L('مسح', 'Clear'), danger: true }).then(ok => { if (ok) clearAll(); }); else clearAll(); }
      else if (b.dataset.a === 'off') api.toggle(false);
      richSync(); savePref(); if (opts.onPick) opts.onPick(api.state());   // v12: the page mirrors the choice in its own buttons (studio)
    });
    if (!opts.rich) bar.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.t) { st.tool = b.dataset.t; bar.querySelectorAll('[data-t]').forEach(x => x.classList.toggle('on', x === b)); if (st.tool === 'hl' && !/rgba/.test(st.color)) st.color = COLORS.hl[0]; if (st.tool === 'pen' && /rgba/.test(st.color)) st.color = COLORS.pen[0]; }
      else if (b.dataset.c) { st.color = st.tool === 'hl' ? COLORS.hl[[...bar.querySelectorAll('.sw')].indexOf(b) % COLORS.hl.length] : b.dataset.c; bar.querySelectorAll('.sw').forEach(x => x.classList.toggle('on', x === b)); if (st.tool === 'eraser') { st.tool = 'pen'; bar.querySelectorAll('[data-t]').forEach(x => x.classList.toggle('on', x.dataset.t === 'pen')); } }
      else if (b.dataset.w) { st.width = b.dataset.w === 'thick' ? 5 : 2.4; }
      else if (b.dataset.a === 'undo') undo();
      else if (b.dataset.a === 'clear') { if (!st.strokes.length) clearAll(); else if (window.QGDlg) QGDlg.confirm(window.QGL && QGL.en ? 'Clear all your writing on this page?' : 'مسح كل الكتابة على هذه الصفحة؟', { ok: window.QGL && QGL.en ? 'Clear' : 'مسح', danger: true }).then(ok => { if (ok) clearAll(); }); else clearAll(); }
      else if (b.dataset.a === 'off') api.toggle(false);
    });
    function persist() { richSync(); if (opts.onChange) opts.onChange(); if (!st.save || !st.key) return; try { if (st.strokes.length) localStorage.setItem(st.key, JSON.stringify(st.strokes)); else localStorage.removeItem(st.key); } catch (e) {} }
    const api = {
      toggle(on) { st.on = on == null ? !st.on : !!on; if (!st.on) commit(); host.classList.toggle('qgpen-on', st.on); if (opts.rich) { bar.classList.toggle('on', st.on); host.classList.toggle('qgpen-tt', st.on && st.tool === 'text'); richSync(); placeBar(); } if (opts.onToggle) opts.onToggle(st.on); return st.on; },
      isOn() { return st.on; },
      state() { return { tool: st.tool, ps: st.ps, color: st.solid, width: st.width, dash: st.dash }; },
      sync() { richSync(); },
      tool() { return st.tool; },
      setTool(t) { if (t !== 'text') commit(); st.tool = t; host.classList.toggle('qgpen-tt', t === 'text'); if (t === 'hl' && !/rgba/.test(st.color)) st.color = opts.rich ? (RICH_HL[st.solid] || COLORS.hl[0]) : COLORS.hl[0]; if ((t === 'pen' || t === 'text') && /rgba/.test(st.color)) st.color = st.solid; },
      setColor(c) { st.color = c; if (!/rgba/.test(c)) st.solid = c; if (st.tool === 'eraser') st.tool = /rgba/.test(c) ? 'hl' : 'pen'; if (ed && !/rgba/.test(c)) { ed.it.c = c; place(ed.it, ed.el); } },
      setWidth(w) { st.width = w; if (ed) { ed.it.z = txtSize(); place(ed.it, ed.el); } },
      undo, redo,
      editing() { return !!ed; },
      commit,
      setKey(key, strokes) { commit(); persist(); st.key = key; st.strokes = strokes || (key ? (() => { try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch (e) { return []; } })() : []); st.hist = []; st.redo = []; paint(); },
      getStrokes() { return st.strokes.slice(); },
      setCur(s) { st.cur = s || null; redraw(); },   // شاشة ثانية تعرض الخط وهو ينرسم (opts.onDraw في الشاشة الأولى)
      clear: clearAll,
      resize: size,
      rehost(h, key) {   // 📖 v193: نفس القلم ينتقل لصفحة ثانية (عارض المذكرات: الصفحات تحت بعض)
        if (!h || h === host) { if (key !== undefined && key !== st.key) api.setKey(key); return; }
        commit(); persist(); st.cur = null; st.down = null; ro.unobserve(host); host.classList.remove('qgpen-on', 'qgpen-tt', 'qgpen-sty');
        host = h; host.style.position = host.style.position || 'relative'; host.appendChild(cv); if (TL) host.appendChild(TL); ro.observe(host);
        host.classList.toggle('qgpen-on', st.on); if (opts.rich) { host.classList.toggle('qgpen-tt', st.on && st.tool === 'text'); richSync(); }
        if (key !== undefined) api.setKey(key); size();
      },
      destroy() { ro.disconnect(); cv.remove(); bar.remove(); if (opts.rich) removeEventListener('resize', placeBar); host.classList.remove('qgpen-on', 'qgpen-tt', 'qgpen-sty'); if (TL) TL.remove(); }
    };
    if (opts.rich) richSync();
    size(); return api;
  }
  window.QGPen = { attach };
})();
