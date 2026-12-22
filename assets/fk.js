/* 🔑 v199 مفاتيح الملفات: كل مجموعة ملفات لها مفتاح يجي مع الجلسة (auth.ks من login / me)، والملفات في مجلد k<نسخة المفاتيح>.
   a = الأسئلة والاختبارات ومذكرة الكمي · b = مذكرات اللفظي و«كلماتي» والصوت · f = التأسيس (باقة «التأسيس والتدريب») · s = الاستوديو (الفريق)
   المفاتيح تغيّرت من الخادم؟ أول فتح يفشل ← نجيب الجديدة من me ونعيد مرة وحدة: ما يحتاج تسجيل دخول ولا نسخة جديدة من التطبيق. */
(function () {
  var X = null, KC = {}, P = null;
  function auth() { return (X && X.auth()) || null; }
  function grp(u) { return /\/data\/fq\d|\/wb\/t[qv]\//.test(u) ? 'f' : /\/data\/studio/.test(u) ? 's' : /\/p\/au\/|\/data\/word|\/wb\/v/.test(u) ? 'b' : 'a'; }
  function path(u) { var a = auth(), v = (a && a.ks && a.ks.v) || 1; return u.replace(/^\/(p\/(?:data|wb|au)|test\/data)\//, '/$1/k' + v + '/'); }
  function take(ks) {   // من me: نحفظ لو تغيّرت
    var a = auth(); if (!a || !ks || JSON.stringify(ks) === JSON.stringify(a.ks || null)) return false;
    a.ks = ks; X.save(a); return true;
  }
  function pull() {
    if (!P) P = X.api({ op: 'me', session: auth().session }).then(function (r) { if (r && r.ok) return take(r.ks); throw new Error((r && r.error) || 'me'); }).finally(function () { P = null; });
    return P;
  }
  function key(hex) {
    if (KC[hex]) return KC[hex];
    var b = new Uint8Array(32); for (var i = 0; i < 32; i++) b[i] = parseInt(hex.substr(i * 2, 2), 16);
    return (KC[hex] = crypto.subtle.importKey('raw', b, 'AES-GCM', false, ['decrypt']));
  }
  async function once(u, get) {
    var a = auth(), g = grp(u), hex = a && a.ks && a.ks[g]; if (!hex) throw new Error('no key');
    var r = await get(path(u)); if (!r.ok) throw new Error('data ' + r.status);
    var b = new Uint8Array(await r.arrayBuffer());
    try { return await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, await key(hex), b.slice(12)); } catch (e) { throw new Error('bad key'); }
  }
  // يفتح ملف مشترك بعنوانه القديم (/p/data/q2.bin?v=6) ← محتواه. get = كيف نجيبه (الافتراضي fetch مع الكاش)
  async function open(u, get) {
    get = get || function (x) { return fetch(x, { cache: 'force-cache' }); };
    var a = auth(); if (a && !a.ks) await pull();
    try { return await once(u, get); }
    catch (e) {
      if (!/^(no key|bad key|data 40\d)$/.test(e.message)) throw e;   // النت انقطع: مو من المفتاح
      var ch = false; try { ch = await pull(); } catch (x) {}
      if (!ch) throw e; return once(u, get);
    }
  }
  window.QGK = { init: function (x) { X = x; }, path: path, open: open, take: take };
})();
