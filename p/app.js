/* Q-Guide practice app — vanilla JS, RTL. Data sets are AES-GCM encrypted; the key comes from the API after Google sign-in. */
(function () {
  'use strict';
  if (location.protocol === 'http:' && /q-guide\.online$/.test(location.hostname)) { location.replace('https://' + location.host + location.pathname + location.search + location.hash); return; }
  if (window.top !== window.self) { try { window.top.location = window.self.location; } catch (e) {} return; }
  const $ = (s, r) => (r || document).querySelector(s);
  const app = $('#app');
  const LS = { auth: 'qg_auth', prog: 'qg_prog_', fs: 'qg_fs', tab: 'qg_tab', theme: 'qg_theme' };
  const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
  const EN = !!(window.QGL && QGL.en);   // 🌐 الواجهة بالإنجليزي (p/i18n.js)
  const enN = (n, one, many) => n + ' ' + (n === 1 ? one : many);   // English: 1 day · 3 days
  const BADGE_U_EN = { q: ['question', 'questions'], d: ['day', 'days'], s: ['section', 'sections'], m: ['model', 'models'], t: ['mock test', 'mock tests'], p: ['sheet', 'sheets'] };   // وحدات الشارات بالإنجليزي
  const enPl = w => !w ? w : /(s|x|ch|sh)$/i.test(w) ? w + 'es' : /[^aeiou]y$/i.test(w) ? w.slice(0, -1) + 'ies' : w + 's';
  const PART_AR = { 1: _T('التناظر اللفظي'), 2: _T('إكمال الجمل'), 3: _T('الخطأ السياقي'), 4: _T('استيعاب المقروء') };
  let auth = null, manifest = null, cryptoKey = null;
  const cache = {};
  // 🆓 الحساب المجاني (زائر غير مشترك): القسم 1، النموذج 1، الاختبار المحاكي 1، تحديد المستوى، البحث (يعرف مكان السؤال بدون الحل)، والساحة 1v1 بحد يومي
  const isFree = () => !!(auth && auth.role === 'free');
  let CERR = () => {};   // 🐞 مرسل الأخطاء للمالك (يتعرّف تحت): نستخدمه في try/catch حول الإضافات اللي ما نبيها تكسر الصفحة
  const FREE_SETS = ['q1', 'v1', 'placement'], PRICE = 179, PRICE2 = 279, FREE_GAMES = 3;   // الأسعار الأصلية (140 لين 14 نوفمبر 2026)؛ سعر العرض يجي من الخادم (pk.*.was / until)
  const isSub = () => !!(auth && auth.role !== 'free' && auth.role !== 'admin');   // مشترك في الدورة (طالب)
  // 🙈 v137 (المالك 26 نوفمبر 2026: «سو اخفاء لمقاطع سلمان الفرج واخفاء له بالموقع بالكامل عند الزوار والمشرفين اما الطلاب المشتركين خلها تكون ظاهرة لهم»):
  //    سلمان الفرج ومقاطعه (شرح الأقسام والنماذج q / v + تأسيسه ss / sf) يظهرون للمشترك وللمالك بس؛ الزائر والمشرفين ما يشوفون اسمه ولا مقاطعه (والخادم يرفضها لهم: SAL_HIDE في vids.js)
  const SAL_HIDE = true, salOn = () => !SAL_HIDE || !!(auth && (isSub() || auth.staff === 'owner')), salKey = k => /^(q|v|ss|sf):/.test(k || '');
  const WA = t => 'https://wa.me/966508003683?text=' + encodeURIComponent(t);   // 💬 واتساب الدعم
  // 💳 الاشتراك والتجديد من الموقع بس (اشتراك يوتيوب توقف): الزائر يدفع وتنفتح له الدورة، والمشترك يجدّد ويتمدد اشتراكه شهر من موعد نهايته
  // 💳 الدفع من الموقع (Tap): auth.pay = {on, price, test} من الخادم (للزائر وللمشترك)
  const PAY_SS = 'qg_tap';   // رقم العملية اللي رجع منها الطالب من صفحة الدفع (لين نتحقق منها)
  const payOn = () => !!(auth && auth.role !== 'admin' && auth.pay && auth.pay.on);
  const payPending = () => { try { return sessionStorage.getItem(PAY_SS) || ''; } catch (e) { return ''; } };
  const payDone = () => { try { sessionStorage.removeItem(PAY_SS); } catch (e) {} };
  // 🛍 الدفع عن طريق سلة: الزائر يشتري من متجر المالك في سلة ← يلصق رقم الطلب هنا (salla_claim) ← نبدّل جلسته بجلسة المشترك — auth.salla = {on, url, price}
  //    (ولو إيميله في سلة نفس إيميله هنا، الخادم يفتح له لحاله ونلقطه بـ salla_check)
  //    🔗 auth.salla.link: الخادم يجهّز له سلة باسمه في المتجر ويعطيه رابط صفحة الدفع حقتها (salla_go) ← الطلب ينربط به ويتفعّل لحاله بدون رقم الطلب
  const SAL_SS = 'qg_salla';   // متى فتح صفحة الدفع في سلة (نتحقق من طلبه لين 45 دقيقة)
  const SAL_FAST = 600e3;      // ⚡ أول 10 دقايق: نسأل كل 3 ثواني والخادم يفحص إيميل سلة بسرعة
  const sallaOn = () => !!(auth && auth.role !== 'admin' && auth.salla && auth.salla.on && auth.salla.url);
  // 📦 الباقتين (نوفمبر 2026): train = «التدريب» (شهر) · full = «التأسيس والتدريب» (شهرين) — السعر والرابط من الخادم (auth.salla.pk / auth.pay.pk)، وبدون بوابة دفع: السعرين الافتراضيين والاشتراك بواتساب
  //    auth.plan = اللي مفتوح للمشترك الحين: 'train' = بدون التأسيس (دروس التأسيس بالفيديو واختباراتها ومذكرتا التأسيس) · غيرها = كل شي. المشترك من قبل الباقات يبقى له كل شي.
  //    auth.pkg = الباقة اللي اشتراها ('' = قديم) · auth.fu = التأسيس باقي مفتوح له لين هالوقت (جدّد «التدريب» وكان عنده كل شي)
  const PKN = k => (k === 'full' ? _T('التأسيس والتدريب') : _T('التدريب'));
  // 🎁 f = الشهور المجانية فوق مدة الباقة وقت العرض (v116، طلب المالك 19 نوفمبر 2026: «شهر وشهر مجاناً» و«شهرين وشهرين مجاناً»، والسعر 149 / 239)
  const pkDur = (m, f) => !f ? (m === 2 ? _T('شهرين') : _T('شهر')) : f === m ? (m === 2 ? _T('شهرين + شهرين مجاناً') : _T('شهر + شهر مجاناً')) : _T`${m + f} شهور`;
  const pkList = () => { const g = sallaOn() ? auth.salla : payOn() ? auth.pay : null, pk = (g && g.pk) || null;
    const T = (pk && pk.train) || {}, U = (pk && pk.full) || {};   // 🏷 وقت العرض: was = السعر الأصلي (يطلع مشطوب) · until = نهاية العرض
    const L = [{ k: 'train', price: T.price || (g && g.price) || PRICE, was: T.was || 0, free: T.free || 0, until: T.until || 0, months: 1, url: T.url || (g && g.url) || '' }];
    if (!g || (pk && pk.full)) L.push({ k: 'full', price: U.price || PRICE2, was: U.was || 0, free: U.free || 0, until: U.until || 0, months: 2, url: U.url || '' });
    return L; };
  // 🏷 وقت العرض الكتابة «عرض لفترة محدودة» (طلب المالك 14 نوفمبر: بدون تاريخ، والعرض فعلاً ينتهي لحاله في until — صندوق المالك يعرض التاريخ)   // «30 نوفمبر»
  const pkTwo = () => pkList().length > 1;
  const noFound = () => !!(auth && auth.role !== 'free' && auth.role !== 'admin' && auth.plan === 'train');   // 🔒 مشترك باقته «التدريب»: التأسيس مقفل عنه
  const foundRoute = h => /^watch-(af|sf|ss|ts|tf|tb)\d{1,2}$/.test(h) || /^fq-[1-4]$/.test(h) || /^wb-t[qv](@\d{1,3})?$/.test(h);
  const PK_SS = 'qg_pkg';   // الباقة اللي اختارها في نافذة الاشتراك (لو رجع من صفحة الدفع نكمل عليها)
  const pkSel = () => { try { return sessionStorage.getItem(PK_SS) === 'full' ? 'full' : 'train'; } catch (e) { return 'train'; } };
  const pkSet = k => { try { sessionStorage.setItem(PK_SS, k === 'full' ? 'full' : 'train'); } catch (e) {} };
  const sallaPending = () => { try { const t = +sessionStorage.getItem(SAL_SS) || 0; return t && Date.now() - t < 45 * 60e3 ? t : 0; } catch (e) { return 0; } };
  const sallaDone = () => { try { sessionStorage.removeItem(SAL_SS); } catch (e) {} };
  // 🎬 مقاطع الشرح على قناة Q-guide1 (نفس روابط باركود المذكرات) · مقطعا القواعد (الكمي واللفظي) انشالوا من الموقع بطلب المالك
  const YT = {
    q: { name: _T('القسم'), list: 'PLNdATbln9B4k',
      v: ['WBnwPsSTuaU:36:18', 'SLGGlm5YwJU:34:43', 'VoVaWRFbIjg:36:50', 'dwvgSfK6Tfw:34:10', 'eVZsYR0QPq8:35:39', 'd3hX21VfSWo:34:19', 'EMNaSCi0IMk:43:40', 'fQynzmnlZmI:34:15', 'i4ELxBTMUw0:40:51', 'mZdhgMMOWB0:40:01', 'bscPMN6lDPQ:36:29', '6AxdKpQZevk:34:16', 'iVR5LsbBBv4:29:38', 'vf-aOADLlCs:56:06'] },
    v: { name: _T('النموذج'), list: 'PLVFHCj9Zxd0E',
      v: ['qWlJ9gh2G3U:24:15', 'l4v74KKFrj8:23:59', '5EOXngu_9R0:19:54', 'BFewNC6ocP4:25:05', 'r34_ruXqoJg:17:50', '85cq5t4G9Rs:23:07', 'za5kEoY6bxI:17:37', 'ShJH_Dpijiw:16:33', 'SmU59p7M5OY:18:37', 'V1-07MAx6YI:12:32', 'oYJmNRMwAKg:15:49', 'vSrkVscXAXs:17:45', 'VcaywhqSsVM:21:40', 'mFYiB0Z9G5k:15:17',
        'RD2yd4xavzw:17:18'] } };   // الـ15 = «الأسئلة الجديدة» (Verbal/Extra Questions)
  // اسم المقطع/المجموعة: «النموذج 7»… والـ15 في اللفظي = «الأسئلة الجديدة»
  const vLabel = (k, n) => k === 'v' && +n === 15 ? _T('الأسئلة الجديدة') : YT[k].name + ' ' + n;
  // 👨‍🏫 عبدالله الشمراني (اللفظي): «التأسيس» 4 مقاطع داخل الموقع لكل المشتركين (af:1–4، المالك يرفعها من «⬆️ رفع المقاطع») + «التدريب» على النماذج الـ14 (قريباً)
  //    بنفس ترتيب «قواعد القسم اللفظي» (مذكرة التأسيس): 1 التناظر · 2 إكمال الجمل · 3 الخطأ السياقي · 4 استيعاب المقروء (أسماؤها من PART_AR)
  const ABD = { found: [1, 2, 3, 4], models: 14, en: { 1: 'Analogy', 2: 'Sentence Completion', 3: 'Contextual Error', 4: 'Reading Comprehension' } };
  //    تدريبه على النماذج (داخل الموقع لكل المشتركين، يرفعها من «🎬 مقاطعي») — مقسوم بنفس أجزاء سكربتات الشرح (v136، المالك 22 نوفمبر 2026:
  //    «قسم مقاطع الشرح نفس السكريبتات»: يصوّر كل جزء من السكربت مقطع لحاله، وكل مقطع يبدأ بالسلام وينتهي بالختام فما ينضمون)
  //    المفتاح at:<النموذج×10 + الجزء> (النموذج 1 = at:11–14 … النموذج 14 = at:141–144) = shamrani/mNN-P.mp4 — نفس AT_PARTS في vids.js بالخادم
  //    الجزء = [وصفه, عدد أسئلته]: a التناظر · s إكمال الجمل · e الخطأ السياقي · se الاثنين · p القطع («1,2» = القطعتان، «1-3» = من … إلى) — من فهرس الشروحات (xa.json: vm1a…)
  const ABD_PM = [[['a:1-19',19],['se:1-6:1-11',17],['p:1,2',11],['p:3,4',12]],[['a:1-21',21],['s:1-9',9],['e:1-13',13],['p:1',6],['p:2,3',13],['p:4,5',4]],[['a:1-20',20],['se:1-6:1-11',17],['p:1,2',11],['p:3,4',9]],[['a:1-17',17],['se:1-6:1-10',16],['p:1-3',13],['p:4,5',9]],[['a:1-15',15],['s:1-14',14],['s:15-28',14],['p:1',11],['p:2',6]],[['a:1-16',16],['se:1-8:1-11',19],['p:1',9],['p:2',7],['p:3,4',12]],[['a:1-19',19],['se:1-6:1-10',16],['p:1,2',13],['p:3,4',10]],[['a:1-19',19],['s:1-17',17],['p:1-4',13],['p:5',8]],[['a:1-17',17],['se:1-8:1-10',18],['p:1,2',11],['p:3,4',12]],[['a:1-20',20],['s:1-18',18],['p:1',8],['p:2',8]],[['a:1-17',17],['se:1-6:1-10',16],['p:1,2',10],['p:3',11]],[['a:1-16',16],['se:1-8:1-10',18],['p:1-4',11],['p:5,6',13]],[['a:1-21',21],['s:1-13',13],['e:1-11',11],['p:1',13],['p:2-4',13]],[['a:1-16',16],['s:1-15',15],['p:1',15],['p:2',12]]];
  const ABD_P = []; ABD_PM.forEach((ps, i) => { let q = 0; ps.forEach(([s, c], j) => { ABD_P.push({ m: i + 1, p: j + 1, n: (i + 1) * 10 + j + 1, s, c, q0: q, of: ps.length }); q += c; }); });   // q0 = أول سؤال في الجزء (من 0)
  // i18n:off
  function abdPart(s, ar) {   // اسم الجزء: «التناظر · الأسئلة من 1 إلى 19» / "Analogy · questions 1–19" (ar = عربي دايم، لصفحات المالك)
    const en = EN && !ar, [t, a, b] = s.split(':'), rg = x => { const [u, v] = x.split('-'); return en ? u + '–' + v : 'من ' + u + ' إلى ' + v; };
    if (t === 'a') return en ? 'Analogy · questions ' + rg(a) : 'التناظر · الأسئلة ' + rg(a);
    if (t === 's') return en ? 'Sentence completion · questions ' + rg(a) : 'إكمال الجمل · الأسئلة ' + rg(a);
    if (t === 'e') return en ? 'Contextual error · questions ' + rg(a) : 'الخطأ السياقي · الأسئلة ' + rg(a);
    if (t === 'se') return en ? 'Sentence completion ' + rg(a) + ' · Contextual error ' + rg(b) : 'إكمال الجمل ' + rg(a) + ' · الخطأ السياقي ' + rg(b);
    if (a.indexOf(',') > 0) { const [u, v] = a.split(','); return en ? 'Passages ' + u + ' and ' + v : 'القطعتان ' + u + ' و ' + v; }
    if (a.indexOf('-') > 0) { const [u, v] = a.split('-'); return en ? 'Passages ' + u + '–' + v : 'القطع ' + u + ' إلى ' + v; }
    return en ? 'Passage ' + a : 'القطعة ' + a; }
  const abdN = c => EN ? c + ' parts' : c + ' أجزاء';   // 4–6 أجزاء
  // i18n:on
  const abdOf = n => ABD_P.find(x => x.n === +n);
  // 👨‍🏫 سلمان الفرج: «التأسيس» = الوحدة 0 «مهارات قبل التأسيس» (ss:1–5) + دروس «قواعد الكمي» الـ24 (sf:1–24) — بنفس ترتيب مذكرة تأسيس الكمي وعرض الشرح
  //    «التدريب» = شرح الأقسام والنماذج (q/v)
  //    كل درس: [عربي، إنجليزي، صفحته في مذكرة التأسيس #wb-tq، الوحدة] — بالإنجليزي يطلع الاسم الإنجليزي (المذكرة v2 = 271 صفحة، 15 نوفمبر 2026)
  // i18n:off
  const QR_S_U = ['مهارات قبل التأسيس', 'Pre-Foundation Skills'];   // 🧱 الوحدة 0 (رقم المهارة 1–5، والدروس تبدأ من 1 في الوحدة 1 مثل المذكرة)
  const QR_S = [['الأعداد والرموز والإشارات', 'Numbers, Symbols & Signs', 4], ['الجمع السريع', 'Fast Addition', 9], ['الطرح السريع', 'Fast Subtraction', 13],
    ['الضرب السريع', 'Fast Multiplication', 18], ['القسمة السريعة', 'Fast Division', 24]];
  const QR_U = [['أساسيات الحساب', 'Arithmetic Foundations'], ['الأعداد والأنماط والجبر', 'Numbers, Patterns & Algebra'], ['النسب والنسبة المئوية وتطبيقاتها', 'Ratios, Percentages & Applications'], ['الهندسة', 'Geometry']];
  const QR_L = [['الجمع والطرح', 'Addition & Subtraction', 30, 1], ['الضرب والقسمة', 'Multiplication & Division', 37, 1], ['الأعداد العشرية والتقريب', 'Decimals & Approximation', 46, 1],
    ['الكسور', 'Fractions', 54, 1], ['الأسس', 'Exponents', 62, 1], ['الجذور', 'Roots', 70, 1],
    ['المضاعفات والقواسم والأعداد الأولية', 'Multiples, Divisors & Primes', 83, 2], ['الأعداد المتتالية والأرقام والعد', 'Consecutive Numbers, Digits & Counting', 91, 2], ['الأنماط والدوريات', 'Patterns & Cycles', 99, 2],
    ['المعادلات والمسائل اللفظية', 'Equations & Word Problems', 109, 2], ['المقادير الجبرية والمتطابقات', 'Algebraic Expressions & Identities', 116, 2], ['المتباينات والمقارنات بمتغيرات', 'Inequalities & Comparisons with Variables', 122, 2],
    ['النسبة والتناسب', 'Ratio & Proportion', 135, 3], ['النسبة المئوية', 'Percentages', 144, 3], ['الربح والخسارة والخصم', 'Profit, Loss & Discount', 152, 3],
    ['السرعة والمسافة والزمن', 'Speed, Distance & Time', 158, 3], ['الأعمار والمتوسط الحسابي', 'Ages & Averages', 164, 3], ['الإحصاء وقراءة الرسوم البيانية', 'Statistics & Reading Charts', 171, 3],
    ['الزوايا والمستقيمات المتوازية', 'Angles & Parallel Lines', 190, 4], ['المثلث', 'Triangles', 202, 4], ['الأشكال الرباعية والمضلعات', 'Quadrilaterals & Polygons', 214, 4],
    ['الدائرة والساعة', 'Circles & Clocks', 224, 4], ['المساحات المظللة والأشكال المركّبة', 'Shaded Areas & Composite Shapes', 239, 4], ['المجسمات والإحداثيات والاتجاهات', '3D Shapes, Coordinates & Directions', 254, 4]];
  // i18n:on
  const qrName = n => QR_L[n - 1][EN ? 1 : 0], qsName = n => QR_S[n - 1][EN ? 1 : 0];
  // 🎬 المقاطع داخل الموقع بس (طلب المالك 16 نوفمبر 2026: «ليه يوتيوب؟ قلت لك المقاطع بالموقع بس»): كل رابط مقطع يفتح صفحة المشاهدة هنا (#watch-…)
  //    برابط مؤقت وعليه إيميل الطالب، وما فيه رابط يوتيوب لأي أحد (لا مشترك ولا عضو قناة قديم ولا الفريق).
  // auth.vids = المقاطع المرفوعة للموقع · اللي ما انرفع للحين = «⏳ قريباً» (روابط «شاهد الشرح» تختفي لين يرتفع) · الزائر: الرابط يفتح نافذة الاشتراك
  const vidSub = () => isSub();
  const vidHas = k => !!(auth && Array.isArray(auth.vids) && auth.vids.indexOf(k) >= 0);
  // 🆓 مقاطع الزائر (v115، المالك 16 نوفمبر 2026: «القسم 1 للمشتركين؟»): شرح القسم 1 مجاني مثل أسئلته (قبل v114 كان يشوفه في يوتيوب) — الخادم يعطيه رابطه (FREE_VIDS في vids.js)
  //    الزائر ما يجيه auth.vids، فما نقول له «قريباً» من عندنا: لو المقطع ما انرفع، صفحة المشاهدة تقولها من رد الخادم
  const FREE_VID = ['q:1'], freeVid = k => FREE_VID.indexOf(k) >= 0 && (!salKey(k) || salOn());   // 🙈 v137: شرح القسم 1 مقطع سلمان، فما عاد مجاني للزائر
  const watchKey = h => { const m = /^watch-([a-z]{1,2})(\d{1,2})$/.exec(h || ''); return m ? m[1] + ':' + +m[2] : ''; };
  const TGT = ' target="_blank" rel="noopener"';
  // شرح سلمان الفرج للقسم / النموذج (q / v): الاسم والمدة من YT (المدة نفسها للمقطع داخل الموقع) والرابط صفحة المشاهدة
  // 🙈 v137: الزائر والمشرفين ما يجيهم رابط مقطع سلمان (salOn)
  function ytFor(setId) { const m = /^([qv])(\d{1,2})$/.exec(setId || ''); if (!m || !salOn()) return null; const n = +m[2], raw = YT[m[1]].v[n - 1]; if (!raw) return null;
    return { dur: raw.slice(raw.indexOf(':') + 1), label: vLabel(m[1], n), url: '#watch-' + m[1] + n, tgt: '', site: true, soon: !isFree() && !vidHas(m[1] + ':' + n) }; }
  const ytTip = () => _T(' title="يشتغل هنا داخل الموقع"');
  const PLAYSVG = '<svg class="yti" viewBox="0 0 28 20" width="22" height="16" aria-hidden="true"><rect width="28" height="20" rx="5" fill="#2350C4"/><path d="M11 5.5v9l8-4.5z" fill="#fff"/></svg>';
  const vIcon = () => PLAYSVG;
  const GRIDSVG = '<svg class="gi" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><g fill="currentColor"><circle cx="3" cy="3" r="1.9"/><circle cx="8" cy="3" r="1.9"/><circle cx="13" cy="3" r="1.9"/><circle cx="3" cy="8" r="1.9"/><circle cx="8" cy="8" r="1.9"/><circle cx="13" cy="8" r="1.9"/><circle cx="3" cy="13" r="1.9"/><circle cx="8" cy="13" r="1.9"/><circle cx="13" cy="13" r="1.9" fill-opacity=".45"/></g></svg>';
  const LOSVG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-3"/><path d="M10 17l-5-5 5-5"/><path d="M5 12h11"/></svg>';

  // ---------- utils ----------
  // يلفّ المقاطع الرياضية/الإنجليزية داخل النص العربي بعنصر LTR حتى لا تنعكس (مثل 10 + 10 − 1 = 19)
  const MATHRUN = /[0-9A-Za-z√π°²³⁴¹⁰⁻⁺\(\)\[\]\+\-−×÷=≈≤≥<>\/\.,%:'’ ]+/g;
  // 🐞 v116: نلقى المقاطع في النص الأصلي ونهرّب كل قطعة لحالها. قبل كان يهرّب النص كله أول، فـ«x < 0» يصير «x &lt; 0» والمقطع
  //    يقص «lt» من وسط الرمز، فيطلع «&lt;» مكتوب في 44 شرح (وفي بطاقات الاستوديو)
  function wrapMath(raw) {
    const s = String(raw == null ? '' : raw); let out = '', last = 0;
    for (const mm of s.matchAll(MATHRUN)) { out += esc(s.slice(last, mm.index)) + mathRun(mm[0]); last = mm.index + mm[0].length; }
    return out + esc(s.slice(last));
  }
  function mathRun(m) {
    {
      let lead = '', trail = '', core = m, x, ch = true;
      const bal = t => (t.match(/\(/g) || []).length - (t.match(/\)/g) || []).length;
      // أطراف المقطع اللي تخص الجملة العربية تبقى برا (وإلا تنقلب للطرف الثاني من المقطع):
      //   ترقيم قبله «للترتيب: Tree…» أو بعده «…= 5.» · قوس إغلاق في أوله «(مرضه). health» · قوس فتح في آخره «wet (مبلول)» · أقواس غير متوازنة في الأطراف
      while (ch && core.length) { ch = false;
        if ((x = /^\s*[:,.]+(?=\s)/.exec(core))) { lead += x[0]; core = core.slice(x[0].length); ch = true; }
        if (bal(core) < 0 && (x = /^\s*\)/.exec(core))) { lead += x[0]; core = core.slice(x[0].length); ch = true; }
        if (bal(core) > 0 && (x = /\(\s*$/.exec(core))) { trail = x[0] + trail; core = core.slice(0, x.index); ch = true; }
        if ((x = /[.,:]+\s*$/.exec(core)) && /[0-9A-Za-z)\]%°²³]\s*$/.test(core.slice(0, x.index))) { trail = x[0] + trail; core = core.slice(0, x.index); ch = true; }
        if (bal(core) < 0 && (x = /\)\s*$/.exec(core))) { trail = x[0] + trail; core = core.slice(0, x.index); ch = true; }
        if (bal(core) > 0 && (x = /^\s*\(/.exec(core))) { lead += x[0]; core = core.slice(x[0].length); ch = true; }
      }
      const t = core.trim();
      const mathy = /[+−\-×÷=≈≤≥<>\/√π]/.test(t) || /[A-Za-z]/.test(t) || /\d\s*[,.]\s*\d/.test(t);
      if (t.length < 2 || !mathy || !/[0-9A-Za-z√π]/.test(t)) return esc(m);
      const ls = /^\s*/.exec(core)[0], ts = /\s*$/.exec(core)[0];   // المسافات تبقى برا المقطع (وإلا تروح للطرف الثاني وتلتصق الكلمة بالعربي اللي بعدها)
      return esc(lead + ls) + '<bdi dir="ltr">' + esc(t) + '</bdi>' + esc(ts + trail);
    }
  }
  function fmtExp(t) {
    const h = fmtExp0(t); return EN ? '<div class="arc" dir="rtl" lang="ar">' + h + '</div>' : h;
  }
  function fmtExp0(t) {
    return String(t || '').split('\n').filter(l => !/^\s*(📝\s*)?الشرح:?\s*$/.test(l)).map(l => {
      const en = l.match(/^(\s*)(\d+)\)\s*(.*)$/);          // ترقيم الخطوات: 1) ...
      if (en) return en[1] + '<bdi dir="ltr">' + en[2] + ')</bdi> ' + wrapMath(en[3]);
      return wrapMath(l);
    }).join('\n');
  }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const lsDel = k => { try { localStorage.removeItem(k); } catch (e) {} };
  let toastT; function toast(m) { let t = $('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); } t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }
  function applyFs() { const f = lsGet(LS.fs, 1); document.documentElement.style.setProperty('--fs', f); }
  function applyTheme() { const t = lsGet(LS.theme, 'light'); document.documentElement.dataset.theme = t; document.querySelectorAll('#dm').forEach(b => b.textContent = t === 'dark' ? '☀️' : '🌙'); }
  function toggleTheme() { lsSet(LS.theme, lsGet(LS.theme, 'light') === 'dark' ? 'light' : 'dark'); applyTheme(); }
  function waUrl() { const who = auth ? ((auth.display || auth.name || '') + ' · ' + (auth.email || '')) : ''; return 'https://wa.me/966508003683?text=' + encodeURIComponent(_T('السلام عليكم، أحتاج دعم فني في منصة Q-Guide') + (who ? '\n' + who : '') + _T('\nالمشكلة: ')); }
  function ctlHtml() { return _T`<span class="ctlw"><button type="button" class="ib ctlb" id="ctlb" aria-expanded="false" title="إعدادات العرض" aria-label="إعدادات العرض: الخط واللغة والوضع الداكن والدعم"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2.2"/><circle cx="8" cy="17" r="2.2"/></svg></button><span class="ctl"><button id="fsm" title="تصغير الخط">A-</button><button id="fsp" title="تكبير الخط">A+</button>${QGL.btn('lng')}<button id="dm" title="الوضع الداكن/الفاتح">🌙</button><a class="wa" href="${waUrl()}" target="_blank" rel="noopener" title="دعم فني عبر واتساب"><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 1.8a8.2 8.2 0 1 1-4.2 15.3l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 0 1 12 3.8zm-3.3 4.3c-.2 0-.5 0-.7.3-.3.3-1 1-1 2.4s1 2.8 1.2 3c.1.2 2 3.2 5 4.4 2.5 1 3 .8 3.5.7.5 0 1.7-.7 2-1.4.2-.7.2-1.3.1-1.4l-.5-.3-1.9-.9c-.3-.1-.5-.2-.7.1l-.9 1.1c-.2.2-.3.2-.6.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.4 0-.5l-.9-2.1c-.2-.5-.4-.5-.6-.5h-.4z"/></svg><span>دعم</span></a></span></span>`; }
  function bindCtl() { const a = $('#fsm'), b = $('#fsp'), c = $('#dm'); if (a) a.onclick = () => bumpFs(-.1); if (b) b.onclick = () => bumpFs(.1); if (c) c.onclick = toggleTheme; applyTheme();
    const cb = $('#ctlb'); if (cb) cb.onclick = e => { e.stopPropagation(); const w = cb.parentElement, on = !w.classList.contains('open'); w.classList.toggle('open', on); cb.setAttribute('aria-expanded', on); };   // 📱 الجوال: أزرار العرض تحت زر واحد
    const an = $('.adm-nav a.on'), nv = an && an.closest('.adm-nav'); if (nv && nv.scrollWidth > nv.clientWidth + 4) nv.scrollLeft += an.getBoundingClientRect().left - nv.getBoundingClientRect().left - (nv.clientWidth - an.offsetWidth) / 2; }   // 👑 قائمة الإدارة على الجوال: القسم الحالي في النص
  document.addEventListener('click', e => { const w = document.querySelector('.ctlw.open'); if (w && !w.contains(e.target)) { w.classList.remove('open'); const b = w.querySelector('.ctlb'); if (b) b.setAttribute('aria-expanded', 'false'); } });
  function bumpFs(d) { let f = lsGet(LS.fs, 1); f = Math.min(1.4, Math.max(.85, +(f + d).toFixed(2))); lsSet(LS.fs, f); applyFs(); }
  async function api(body) {
    if (!window.QG.API || window.QG.API.indexOf('__') === 0) throw new Error('API not configured');
    const r = await fetch(window.QG.API, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow' });
    const j = await r.json(); if (EN && j && typeof j.msg === 'string') j.msg = _T(j.msg);   // 🌐 رسائل الخادم بالإنجليزي
    return j;
  }
  function hex2buf(h) { const a = new Uint8Array(h.length / 2); for (let i = 0; i < a.length; i++) a[i] = parseInt(h.substr(i * 2, 2), 16); return a; }
  async function getKey() { if (cryptoKey) return cryptoKey; cryptoKey = await crypto.subtle.importKey('raw', hex2buf(auth.key), 'AES-GCM', false, ['decrypt']); return cryptoKey; }
  // 🔑 v116: المذكرات الجديدة (مذكرة اللفظي المترجمة) مشفّرة بمفتاح ثاني يجي مع جلسة المشترك (auth.wbk من login / me)
  let cryptoKey2 = null;
  async function getKey2() { if (cryptoKey2) return cryptoKey2; cryptoKey2 = await crypto.subtle.importKey('raw', hex2buf(auth.wbk || ''), 'AES-GCM', false, ['decrypt']); return cryptoKey2; }
  const DATA_V = 3;   // ⬆️ ارفعه كل ما تغيّرت ملفات الأسئلة (حتى ما يبقى الطالب على نسخة قديمة من الكاش)
  const SET_V = { studio: 8 };   // ملف واحد تغيّر لحاله (استوديو تيك توك: السكربتات المكتوبة) → نرفع رقمه هو بس
  async function loadSet(id) {
    if (cache[id]) return cache[id];
    if (isFree() && FREE_SETS.indexOf(id) < 0) throw new Error('locked');   // 🔒 للمشتركين
    if (id === 'qall' || id === 'vall') {
      const k = id[0]; let got = 0; const el = () => document.getElementById('ldmsg');
      const parts = await Promise.all(Array.from({ length: 14 }, (_, i) => loadSet(k + (i + 1)).then(p => { got++; const m = el(); if (m) m.textContent = _T('تحميل الأسئلة… ') + got + ' / 14'; return p; })));
      let obj;
      if (k === 'q') obj = { kind: 'quant', id: 'qall', title: _T('الاختبار الشامل — الكمي'), sub: 'All 14 sections', items: [].concat(...parts.map(p => p.items.map((it, j) => Object.assign({}, it, { src: p.id, sidx: j })))) };
      else obj = { kind: 'verbal', id: 'vall', title: _T('الاختبار الشامل — اللفظي'), sub: 'All 14 models', groups: [].concat(...parts.map(p => originGroups(p))) };
      cache[id] = obj; return obj;
    }
    if (/^t-/.test(id)) return loadTopicSet(id);
    const r = await fetch('/p/data/' + (isFree() ? 'free/' : '') + id + '.bin?v=' + (SET_V[id] || DATA_V), { cache: 'force-cache' });
    if (!r.ok) throw new Error('data ' + r.status);
    const buf = new Uint8Array(await r.arrayBuffer());
    const key = await getKey();
    let plain;
    try { plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, key, buf.slice(12)); }
    catch (e) { logout(); throw new Error('bad key'); }
    cache[id] = JSON.parse(new TextDecoder().decode(plain));
    if (EN && /^[qv]\d{1,2}$/.test(id)) { cache[id].title = SET_NAME(id);   // 🌐 «القسم 2» من ملف البيانات → Section 2
      (cache[id].groups || []).forEach(g => { if (g.kind === 'part' && g.title) g.title = String(g.title).split(' – ')[0]; }); }   // «Analogies – التناظر اللفظي» → Analogies
    return cache[id];
  }
  // 👤 الاسم الأول للترحيب: الأسماء المركّبة (عبد الله، عبد العزيز، أبو فهد، Abdul Rahman) تبقى كاملة
  function firstName(s) { const w = String(s || '').trim().split(/\s+/).filter(Boolean); if (!w.length) return ''; return w.length > 1 && /^(عبد|عبدال|أبو|ابو|أم|ام|abd|abdul|abdel|abdol|abu)$/i.test(w[0]) ? w[0] + ' ' + w[1] : w[0]; }
  // ---------- 💾 تقدّم الطالب داخل كل قسم/نموذج/تدريب: على جهازه + نسخة في حسابه تتبعه على أي جهاز (PSY) ----------
  // كل قسم صف في الخادم (prog_get / prog_set). نفس المحاولة (started) = الإجابات تندمج · محاولتين مختلفتين = الأحدث تعديلاً (m) تكسب · z = بدأ من جديد بنفسه
  function progGet(id) { return lsGet(LS.prog + id, { a: {}, best: null, started: 0, last: 0, done: 0 }); }
  const PROG_ID = /^(?:[qv]\d{1,2}|t-(?:arith|alg|geo|stat|cmp|ana|sen|err|read)|wd)$/;   // الأخطاء والدفتر قوائمهم تتغيّر: ما تتزامن · wd = «كلماتي» (v119)
  const PSY = { pulled: false, p: null, dirty: {}, sig: {}, srv: {}, t: 0, busy: false };
  const progSyncOn = () => !!(auth && auth.session && auth.role !== 'free');
  const progHas = p => !!(Object.keys(p.a || {}).length || p.done || p.best != null);
  const progSig = p => [p.started || 0, Object.keys(p.a || {}).length, p.done || 0, p.rs || 0, p.rq || 0, p.o ? 1 : 0, p.best == null ? '' : p.best, p.u || 0].join('|');   // u = عدّاد تعديلات «كلماتي»
  const progM = p => p.m || Object.values(p.a || {}).reduce((m, a) => Math.max(m, (a && a.t) || 0), 0) || 0;   // آخر تعديل (المحاولات اللي قبل المزامنة: وقت آخر إجابة)
  const progFresh = best => ({ a: {}, best, started: Date.now(), last: 0, done: 0, z: 1 });   // ↻ محاولة جديدة بطلب الطالب: تمسح القديمة على كل أجهزته
  function progSet(id, p) {
    if (PROG_ID.test(id) && progSyncOn()) { const sg = progSig(p);
      if (PSY.sig[id] !== sg && (PSY.sig[id] !== undefined || PSY.srv[id] || progHas(p) || p.z)) { p.m = Date.now(); PSY.dirty[id] = 1; if (!PSY.d0) PSY.d0 = p.m; progPushSoon(); } }
    lsSet(LS.prog + id, p);
  }
  const progIds = () => { const out = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i) || ''; if (k.indexOf(LS.prog) === 0 && PROG_ID.test(k.slice(LS.prog.length))) out.push(k.slice(LS.prog.length)); } } catch (e) {} return out; };
  function progPack(ids, max) { const out = []; let len = 0; for (const id of ids) { const p = progGet(id), d = JSON.stringify(p); if (d.length > (id === WD_ID ? 150000 : 60000)) { delete PSY.dirty[id]; continue; } if (out.length >= 12 || len + d.length > (max || 400000)) break; len += d.length; out.push({ id, m: progM(p) || Date.now(), d, sg: progSig(p) }); } return out; }
  function progPushSoon(ms) { clearTimeout(PSY.t); PSY.t = setTimeout(progPush, PSY.d0 && Date.now() - PSY.d0 > 30000 ? 300 : ms || 6000); }   // 6 ثواني بعد آخر إجابة، وبحد أقصى 30 ثانية لو يجاوب ورا بعض
  async function progPush() {
    if (!progSyncOn() || PSY.busy || !Object.keys(PSY.dirty).length) return;
    if (!PSY.pulled) { await progPull(); if (!PSY.pulled) return progPushSoon(30000); }   // ما نكتب فوق نسخة الخادم قبل ما ندمجها
    PSY.busy = true;
    try {
      const sets = progPack(Object.keys(PSY.dirty)); if (!sets.length) return;
      const r = await api({ op: 'prog_set', session: auth.session, sets: sets.map(x => ({ id: x.id, m: x.m, d: x.d })) });
      if (r && r.ok) { PSY.d0 = 0; sets.forEach(x => { PSY.srv[x.id] = x.m; if (progSig(progGet(x.id)) === x.sg) { delete PSY.dirty[x.id]; PSY.sig[x.id] = x.sg; } }); }
    } catch (e) {} finally { PSY.busy = false; if (Object.keys(PSY.dirty).length) progPushSoon(15000); }
  }
  // دمج نسخة الخادم R مع اللي على الجهاز L (يرجع true لو تغيّر اللي على الجهاز)
  function progMerge(id, R, rm) {
    if (!R || typeof R !== 'object' || !R.a || typeof R.a !== 'object') return false;
    if (id === WD_ID) return wdMerge(R, rm);   // 📚 «كلماتي»: كل كلمة تاخذ آخر إجابة
    const L = progGet(id), lm = progM(L); rm = rm || progM(R);
    let out;
    if (!progHas(R) && !R.z) out = Object.assign({}, L);                                   // نسخة فاضية بدون قصد: ما تمسح شي
    else if (!Object.keys(L.a || {}).length && !L.done && !(L.z && lm > rm)) out = Object.assign({}, R);   // هذا الجهاز ما فيه إجابات: ناخذ اللي في حسابه
    else if (L.started && L.started === R.started) {                                       // نفس المحاولة من جهازين: الإجابات تندمج
      out = Object.assign({}, rm > lm ? R : L); out.a = Object.assign({}, L.a);
      for (const k in R.a) if (!out.a[k] || ((R.a[k] && R.a[k].t) || 0) > ((out.a[k] && out.a[k].t) || 0)) out.a[k] = R.a[k];
      out.done = Math.max(L.done || 0, R.done || 0); const rs = L.rs || R.rs; if (rs) { out.rs = rs; delete out.rq; } else if (L.rq || R.rq) out.rq = 1;
    } else {                                                                               // محاولتين مختلفتين
      const nw = rm > lm ? R : L, od = nw === R ? L : R, n = p => Object.keys(p.a || {}).length;
      // بدأها من جديد بنفسه (z) أو وحدة منهم مكتملة ← الأحدث · الثنتين ما اكتملوا ← اللي فيها إجابات أكثر (تعادل ← الأحدث)
      out = Object.assign({}, nw.z || nw.done || od.done || n(nw) >= n(od) ? nw : od);
    }
    const b = Math.max(L.best == null ? -1 : L.best, R.best == null ? -1 : R.best); out.best = b < 0 ? null : b;
    out.m = Math.max(lm, rm);
    const same = o => JSON.stringify(o.a || {}) === JSON.stringify(out.a || {}) && (o.started || 0) === (out.started || 0) && (o.done || 0) === (out.done || 0) && (o.rs || 0) === (out.rs || 0) && (o.best == null ? null : o.best) === out.best && JSON.stringify(o.o || null) === JSON.stringify(out.o || null);
    const changed = !same(L);
    if (changed || (L.m || 0) !== out.m) lsSet(LS.prog + id, out);   // m الأحدث ينحفظ حتى لو المحتوى ما تغيّر (عشان الخادم يقبل نسختنا لو هي اللي كسبت)
    if (same(R)) { PSY.sig[id] = progSig(out); delete PSY.dirty[id]; } else PSY.dirty[id] = 1;   // على الجهاز شي أحدث من الخادم: يترفع
    return changed;
  }
  // سحب نسخة الخادم مرة لكل دخول (يرجع الأقسام اللي تغيّرت على هذا الجهاز)
  function progPull() {
    if (PSY.p) return PSY.p; if (!progSyncOn()) return Promise.resolve([]);
    const ses = auth.session, em = auth.email;
    return (PSY.p = (async () => {
      const ch = [];
      try {
        const have = {}; progIds().forEach(id => { have[id] = progM(progGet(id)); });
        const r = await api({ op: 'prog_get', session: ses, have });
        if (!r || !r.ok || !auth || auth.email !== em) { PSY.p = null; return ch; }   // v119: نفس الحساب (الجلسة تتجدد مرة باليوم، وكانت ترمي أول سحب)
        PSY.srv = r.ms || {};
        (r.sets || []).forEach(x => { let R = null; try { R = JSON.parse(x.d); } catch (e) {} if (R && PROG_ID.test(x.id) && progMerge(x.id, R, x.m)) ch.push(x.id); });
        progIds().forEach(id => { if (PSY.dirty[id]) return; const p = progGet(id);   // اللي على هذا الجهاز وما وصل حسابه (أو أحدث منه): يترفع
          if (progHas(p) && (!(id in PSY.srv) || progM(p) > PSY.srv[id])) PSY.dirty[id] = 1; else PSY.sig[id] = progSig(p); });
        PSY.pulled = true; if (Object.keys(PSY.dirty).length) progPushSoon(2500);
      } catch (e) { PSY.p = null; }
      return ch;
    })());
  }
  const progReset = () => { clearTimeout(PSY.t); PSY.pulled = false; PSY.p = null; PSY.dirty = {}; PSY.sig = {}; PSY.srv = {}; PSY.d0 = 0; };
  // 👥 أكثر من حساب على نفس المتصفح (إخوان): تقدّم كل حساب لحاله — اللي على الجهاز يتخزّن باسم صاحبه ويرجع له لما يدخل، وما ينرفع لحساب غيره
  function progOwn() {
    try {
      const me = auth && auth.email; if (!me) return; const own = lsGet('qg_pown', '');
      if (own === me) return;
      if (own) {
        const box = {}, keys = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i) || ''; if (k.indexOf(LS.prog) === 0) keys.push(k); }
        keys.forEach(k => { box[k] = localStorage.getItem(k); localStorage.removeItem(k); });
        if (keys.length) lsSet('qg_pstash_' + own, box);
        const mine = lsGet('qg_pstash_' + me, null); if (mine) { for (const k in mine) if (k.indexOf(LS.prog) === 0) localStorage.setItem(k, mine[k]); lsDel('qg_pstash_' + me); }
      }
      lsSet('qg_pown', me); progReset();
    } catch (e) {}
  }
  const progFlush = () => { try { if (!PSY.pulled || !progSyncOn() || !navigator.sendBeacon) return; const sets = progPack(Object.keys(PSY.dirty), 55000); if (!sets.length) return;
    if (navigator.sendBeacon(window.QG.API, new Blob([JSON.stringify({ op: 'prog_set', session: auth.session, sets: sets.map(x => ({ id: x.id, m: x.m, d: x.d })) })], { type: 'text/plain' }))) sets.forEach(x => { delete PSY.dirty[x.id]; PSY.sig[x.id] = x.sg; PSY.srv[x.id] = x.m; }); } catch (e) {} };
  window.addEventListener('pagehide', progFlush);
  window.addEventListener('online', () => { if (Object.keys(PSY.dirty).length) progPushSoon(1500); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') progFlush(); });
  function flatItems(set) {
    if (set.kind === 'quant') return set.items.map((it, i) => ({ it, gi: 0, idx: i }));
    const out = []; set.groups.forEach((g, gi) => g.items.forEach(it => out.push({ it: g.src ? Object.assign({}, it, { src: g.src }) : it, gi, idx: out.length })));
    return out;
  }
  // أصل كل سؤال (النموذج + ترتيبه فيه) حتى يُسجَّل في سجل المهارات مهما كان الاختبار الذي ظهر فيه
  function originGroups(p) { let j = 0; return p.groups.map(g => Object.assign({}, g, { title: (g.kind === 'part' ? p.title + ' · ' : '') + g.title, src: p.id, items: g.items.map(it => Object.assign({}, it, { src: p.id, sidx: j++ })) })); }
  // ---------- 🎯 المهارات: المواضيع + سجل الإجابات ----------
  const TOPICS = { ana: { t: _T('التناظر اللفظي'), k: 'verbal', i: '🔗' }, sen: { t: _T('إكمال الجمل'), k: 'verbal', i: '✍️' }, err: { t: _T('الخطأ السياقي'), k: 'verbal', i: '🔍' }, read: { t: _T('استيعاب المقروء'), k: 'verbal', i: '📄' },
    arith: { t: _T('الحساب والأعداد'), k: 'quant', i: '🔢' }, alg: { t: _T('الجبر والمعادلات'), k: 'quant', i: '𝑥' }, geo: { t: _T('الهندسة'), k: 'quant', i: '📐' }, stat: { t: _T('الإحصاء والاحتمالات'), k: 'quant', i: '📊' }, cmp: { t: _T('أسئلة المقارنة'), k: 'quant', i: '⚖️' } };
  const TOPIC_ORDER = ['ana', 'sen', 'err', 'read', 'arith', 'alg', 'geo', 'stat', 'cmp'];
  function itemTopics(it) { const t = []; if (it.topic) t.push(it.topic); if (it.cmp) t.push('cmp'); return t; }
  const HIST_LS = 'qg_hist';
  function histGet() { return lsGet(HIST_LS, { v: 1, items: {}, mig: 0, up: 0 }); }
  function histSet(h) { h.up = Date.now(); lsSet(HIST_LS, h); }
  function histMark(h, src, sidx, correct, topics) {
    const m = h.items[src] || (h.items[src] = {}); const e = m[sidx] || [0, 0, 1, ''];
    if (correct) e[1]++; else e[0]++; e[2] = correct ? 1 : 0; e[3] = topics.join(','); m[sidx] = e;
  }
  // تجميع السجل حسب الموضوع: {topic:{w,r,n}}
  function histAgg(h) {
    const agg = {}; TOPIC_ORDER.forEach(t => agg[t] = { w: 0, r: 0, items: 0, wrongNow: 0 });
    for (const src in h.items) for (const i in h.items[src]) { const e = h.items[src][i]; (e[3] || '').split(',').filter(Boolean).forEach(t => { const a = agg[t]; if (!a) return; a.w += e[0]; a.r += e[1]; a.items++; if (!e[2]) a.wrongNow++; }); }
    return agg;
  }
  // ترحيل الإجابات القديمة (قبل وجود السجل) من تقدّم الأقسام المحفوظ على الجهاز
  async function histMigrate(onmsg) {
    const h = histGet(); if (h.mig) return h;
    const ids = []; for (let i = 1; i <= 14; i++) ids.push('q' + i, 'v' + i);
    const any = ids.concat(['qall', 'vall']).some(id => Object.keys(progGet(id).a).length);
    if (any) {
      let got = 0; for (const id of ids) { try { await loadSet(id); } catch (e) {} got++; if (onmsg) onmsg(_T('قراءة إجاباتك السابقة… ') + got + ' / ' + ids.length); }
      const fold = (id) => { const set = cache[id]; if (!set) return; const items = flatItems(set); const pr = progGet(id); items.forEach((x, i) => { const a = pr.a[i]; if (!a) return; const src = x.it.src || id, sidx = x.it.sidx != null ? x.it.sidx : i; histMark(h, src, sidx, !!a.c, itemTopics(x.it)); }); };
      ids.forEach(fold); try { await loadSet('qall'); await loadSet('vall'); fold('qall'); fold('vall'); } catch (e) {}
    }
    h.mig = 1; histSet(h); return h;
  }
  // مزامنة السجل مع الخادم (حتى تبقى نقاط القوة والضعف عند تغيير الجهاز)
  let skillsT = 0, skillsSyncing = false;
  function histMergeInto(h, remote) { if (!remote || !remote.items) return h; for (const src in remote.items) { const m = h.items[src] || (h.items[src] = {}); for (const i in remote.items[src]) { const r = remote.items[src][i], l = m[i]; if (!l || (r[0] + r[1]) > (l[0] + l[1])) m[i] = r; } } return h; }
  let skillsPulled = false;
  // كل اللي يتزامن بين أجهزة الطالب في رسالة وحدة
  function syncPayload() {
    const pl = planState(), o = { v: 1, items: histGet().items, days: daysGet(), exam: lsGet(EXAM_LS, null), plan: planUp(pl) ? pl : null, marks: marksGet(), badges: lsGet(BADGE_LS, {}), lvl: lsGet(LVL_LS, null), fc: lsGet(FC_LS, null), fq: fqGet(), adv: lsGet(ADV_LS, null), cov: lsGet('qg_wcov', null), vw: vwDone() };
    let s = JSON.stringify(o); if (s.length < 140000) return s;   // حد الخادم 150 ألف حرف: نخفّف الأقل أهمية أول
    o.fc = null; if (o.lvl) o.lvl = Object.assign({}, o.lvl, { a: {} }); s = JSON.stringify(o); if (s.length < 140000) return s;
    const M = JSON.parse(JSON.stringify(o.marks)); for (const k in M.items) for (const i in M.items[k]) if (M.items[k][i].n) M.items[k][i].n = M.items[k][i].n.slice(0, 160); o.marks = M; return JSON.stringify(o);
  }
  async function skillsPull() {
    if (!auth) return histGet();
    try {
      const r = await api({ op: 'skills_get', session: auth.session });
      if (r.ok) skillsPulled = true;
      if (r.ok && r.data) {
        const rem = JSON.parse(r.data); const h = histMergeInto(histGet(), rem); histSet(h); daysMerge(rem.days);
        // موعد الاختبار والخطة: الأحدث يكسب (حتى تلحقك على أي جهاز)
        if (rem.exam && (rem.exam.up || 0) > ((lsGet(EXAM_LS, null) || {}).up || 0)) lsSet(EXAM_LS, rem.exam);
        if (rem.plan && planUp(rem.plan) > planUp(planState())) lsSet(PLAN_LS, rem.plan);
        marksMerge(rem.marks); badgesMerge(rem.badges); if (rem.lvl && (rem.lvl.at || 0) > ((lsGet(LVL_LS, null) || {}).at || 0)) lsSet(LVL_LS, rem.lvl); fcMerge(rem.fc); fqMerge(rem.fq); advMerge(rem.adv); vwMerge(rem.vw);
        return h;
      }
    } catch (e) {}
    return histGet();
  }
  function skillsPushSoon(ms) { clearTimeout(skillsT); skillsT = setTimeout(skillsPush, ms || 6000); }
  async function skillsPush() {
    if (!auth || skillsSyncing) return; skillsSyncing = true;
    try {
      if (!skillsPulled) { await skillsPull(); if (!skillsPulled) return; }   // لا نكتب فوق نسخة الخادم قبل ما ندمجها
      await api({ op: 'skills_set', session: auth.session, data: syncPayload() });
    } catch (e) {} finally { skillsSyncing = false; }
  }

  // ---------- 🔥 النشاط اليومي: سلسلة الأيام + هدف اليوم ----------
  const DAYS_LS = 'qg_days', GOAL_LS = 'qg_goal', GOALS = [20, 40, 60, 100];
  const dayKey = t => { const d = new Date(t || Date.now()); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  function daysGet() {
    let d = lsGet(DAYS_LS, null); if (d) return d;
    d = {};   // أول مرة: نبني السجل من إجاباتك المحفوظة
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (!k || k.indexOf(LS.prog) !== 0) continue; const p = JSON.parse(localStorage.getItem(k) || '{}'); Object.values(p.a || {}).forEach(a => { if (a && a.t) { const dk = dayKey(a.t); d[dk] = (d[dk] || 0) + 1; } }); } } catch (e) {}
    lsSet(DAYS_LS, d); return d;
  }
  function daysAdd() { const d = daysGet(), k = dayKey(); d[k] = (d[k] || 0) + 1; lsSet(DAYS_LS, d); return d[k]; }
  function daysMerge(rem) { if (!rem || typeof rem !== 'object') return; const d = daysGet(); let ch = false; for (const k in rem) { if (/^\d{4}-\d{2}-\d{2}$/.test(k) && (+rem[k] || 0) > (d[k] || 0)) { d[k] = +rem[k]; ch = true; } } if (ch) lsSet(DAYS_LS, d); }
  function streakOf(d) { let n = 0; const t = new Date(); if (!d[dayKey(t)]) t.setDate(t.getDate() - 1); while (d[dayKey(t)]) { n++; t.setDate(t.getDate() - 1); } return n; }
  function goalGet() { const g = lsGet(GOAL_LS, 40); return GOALS.indexOf(g) >= 0 ? g : 40; }
  window.addEventListener('pagehide', () => { if (skillsT && skillsPulled) { clearTimeout(skillsT); skillsT = 0; try { navigator.sendBeacon && auth && navigator.sendBeacon(window.QG.API, new Blob([JSON.stringify({ op: 'skills_set', session: auth.session, data: syncPayload() })], { type: 'text/plain' })); } catch (e) {} } });
  // مجموعات التدريب الموجّه: t-<موضوع> أو t-wrong-q / t-wrong-v
  async function loadTopicSet(id) {
    const m = id.match(/^t-(?:(wrong|star)-([qv])|([a-z]+))$/); if (!m) throw new Error('bad set');
    const mode = m[1] || '', topic = m[3], kind = m[2] ? (m[2] === 'q' ? 'quant' : 'verbal') : (TOPICS[topic] || {}).k; if (!kind) throw new Error('bad set');
    const k = kind === 'quant' ? 'q' : 'v'; let got = 0; const el = () => document.getElementById('ldmsg');
    const parts = await Promise.all(Array.from({ length: 14 }, (_, i) => loadSet(k + (i + 1)).then(p => { got++; const e = el(); if (e) e.textContent = _T('تجهيز الأسئلة… ') + got + ' / 14'; return p; })));
    const h = histGet();
    const keep = (it, src, sidx) => mode === 'wrong' ? (h.items[src] && h.items[src][sidx] && !h.items[src][sidx][2]) : mode === 'star' ? !!markOf(src, sidx) : itemTopics(it).indexOf(topic) >= 0;
    const kn = kind === 'quant' ? _T('الكمي') : _T('اللفظي');
    const title = mode === 'wrong' ? _T('🔁 مراجعة أخطائي — ') + kn : mode === 'star' ? _T('⭐ أسئلة دفتري — ') + kn : (TOPICS[topic].i + _T(' تدريب: ') + TOPICS[topic].t);
    const sub = mode === 'wrong' ? 'My mistakes' : mode === 'star' ? 'My notebook' : 'Topic practice';
    let obj;
    if (kind === 'quant') obj = { kind, id, title, sub, items: [].concat(...parts.map(p => p.items.map((it, j) => Object.assign({}, it, { src: p.id, sidx: j })).filter(it => keep(it, p.id, it.sidx)))) };
    else obj = { kind, id, title, sub, groups: [].concat(...parts.map(p => originGroups(p).map(g => Object.assign({}, g, { items: g.items.filter(it => keep(it, p.id, it.sidx)) })).filter(g => g.items.length))) };
    obj.topicSet = true; if (!mode) cache[id] = obj;   // الأخطاء والدفتر يتغيّرون باستمرار فلا يُخزَّنون
    return obj;
  }
  function logout(msg, tellServer, good) {
    if (tellServer && auth && auth.session) { try { api({ op: 'logout', session: auth.session }); } catch (e) {} }
    lsDel(LS.auth); auth = null; cryptoKey = null; cryptoKey2 = null; P = null; document.onkeydown = null; progReset(); homePulled = false;
    try { window.google && google.accounts.id.disableAutoSelect(); } catch (e) {}
    if (msg) { location.hash = ''; renderLogin(msg, good); } else route();
  }
  // 💬 رقم التعليقات اللي تنتظر رد المدرس على رابط «🎬 مقاطعي» (من me، ومن قائمته)
  function cmwBadge() { const a = document.querySelector('a.tn[href="#my-vids"]'); if (!a) return; let b = a.querySelector('.tnb');
    if (!auth || !auth.cmw) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('small'); b.className = 'tnb'; b.title = _T('تعليقات طلاب تنتظر ردّك'); a.appendChild(b); } b.textContent = auth.cmw; }
  // 🔑 نتأكد من الجلسة عند الفتح وكل 3 دقائق، والخادم يجدّدها (v116: الدخول دائم وكل أجهزته شغّالة — انشال «جهاز واحد» بطلب المالك)
  let hbBusy = false;
  async function heartbeat() {
    if (!auth || hbBusy || payPending()) return; hbBusy = true;   // 💳 أثناء التحقق من الدفع ما نلمس الجلسة
    try {
      const r = await api({ op: 'me', session: auth.session });
      if (r && r.ok && r.session && auth) { auth.session = r.session; auth.exp = r.exp || auth.exp; lsSet(LS.auth, auth); }
      if (r && r.ok && r.gm && auth && auth.role !== 'admin') setTimeout(() => gmShow(r.gm), 700);   // 🎁 v137: شهر هدية من المالك
      if (r && r.ok && auth && r.wbk && r.wbk !== auth.wbk) { auth.wbk = r.wbk; cryptoKey2 = null; lsSet(LS.auth, auth); }   // 🔑 مفتاح المذكرات الجديدة   // 🔑 الدخول الدائم (v116): الخادم يجدّد الجلسة مرة باليوم، فما يطلع أبداً ما دام يفتح الموقع
      if (r && !r.ok && r.error === 'upgraded') { if (!((await sallaPoll()) || {}).paid) logout(esc(r.msg || _T('تم تفعيل اشتراكك، سجّل دخولك من جديد.')), false, 1); }   // 🎉 الزائر اشترك (لو من سلة: نبدّل جلسته على طول)
      else if (r && !r.ok && (r.error === 'kicked' || r.error === 'session')) logout(esc(r.msg || _T('انتهت الجلسة، سجّل دخولك من جديد.')));
      else if (r && r.ok && auth.role === 'admin' && ((r.staff && r.staff !== auth.staff) || (r.teach || '') !== (auth.teach || ''))) { auth.staff = r.staff || auth.staff; auth.teach = r.teach || ''; lsSet(LS.auth, auth); }   // 👨‍🏫 صار يرفع مقاطعه؟
      if (r && r.ok && auth && auth.role === 'admin' && (r.cmw || 0) !== (auth.cmw || 0)) { auth.cmw = r.cmw || 0; lsSet(LS.auth, auth); cmwBadge(); }   // 💬 تعليقات تنتظر ردّه
      if (r && r.ok && auth && auth.role !== 'admin' && ['pay', 'salla', 'renew', 'inv', 'ref'].some(k => JSON.stringify(r[k] || null) !== JSON.stringify(auth[k] || null))) {   // 💳🛍 الدفع انفتح/انقفل · ⏰ موعد اشتراكه تغيّر · 🎁 الدعوة
        const rn = JSON.stringify(r.renew || null) !== JSON.stringify(auth.renew || null); auth.pay = r.pay || null; auth.salla = r.salla || null; auth.renew = r.renew || null; auth.inv = r.inv || null; auth.ref = r.ref || 0; lsSet(LS.auth, auth);
        if (rn && (!location.hash || location.hash === '#')) { const b = $('#rnw'); if (b) { b.innerHTML = renewBar(); bindSub(b); } } }
      if (r && r.ok && auth && auth.role !== 'free' && Array.isArray(r.vids) && JSON.stringify(r.vids) !== JSON.stringify(auth.vids || [])) {   // 🎬 مقاطع جديدة انرفعت للموقع
        auth.vids = r.vids; lsSet(LS.auth, auth); if (/^#sharh(-(salman|abdullah)(\/[ft])?)?$/.test(location.hash)) route(); }   // صفحة المدرسين مفتوحة: نحدّث حالة الدروس
      if (r && r.ok && auth && auth.role !== 'admin' && auth.role !== 'free' && r.sub && (r.sub !== auth.sub || JSON.stringify(r.yt || null) !== JSON.stringify(auth.yt || null))) {   // 💳 المالك غيّر نوع اشتراكه
        auth.sub = r.sub; auth.yt = r.yt || null; lsSet(LS.auth, auth); if (!location.hash || location.hash === '#') renderHome(); }
      if (r && r.ok && auth && isSub() && r.plan && (r.plan !== auth.plan || (r.pkg || '') !== (auth.pkg || '') || (r.fu || 0) !== (auth.fu || 0))) {   // 📦 باقته تغيّرت (اشترى، أو المالك غيّرها، أو خلصت مدة التأسيس)
        const was = auth.plan || 'full'; auth.plan = r.plan; auth.pkg = r.pkg || ''; auth.fu = r.fu || 0; lsSet(LS.auth, auth);
        if (was !== r.plan && (!location.hash || /^#($|sharh|advisor|me$|watch-(af|sf|ss|ts|tf|tb)|fq-|wb-t)/.test(location.hash))) route(); }   // الأقفال تتحدّث في الصفحة المفتوحة
      if (r && r.ok && isSub()) setTimeout(resRecover, 1500);   // 📨 نتائج اكتملت وما وصلت للخادم (مرة كل 10 دقائق)
    } catch (e) {} finally { hbBusy = false; }
  }
  setInterval(heartbeat, 3 * 60 * 1000);

  // ---------- 🆓 الزائر: المسارات المفتوحة + نافذة الاشتراك ----------
  const freeRoute = h => h === '' || h === 'paid' || h === 'me' || h === 'sharh' || /^sharh-(salman|abdullah|talal)(\/[ft])?$/.test(h) || h === 'arena' || /^duel-[A-Za-z0-9]{6}$/.test(h) || h === 'board-arena' || h === 'level' || h === 'find' || h === 'results' || /^[qv]1(@\d+)?$/.test(h) || freeVid(watchKey(h));
  function lockName(h) {
    const m = /^([qv])(\d+)/.exec(h); if (m) return SET_NAME(m[1] + m[2]);
    if (/^sub-t\d{1,2}$/.test(h)) return _T('الاختبار المحاكي ') + h.slice(5);
    if (/^board/.test(h)) return _T('لوحة الصدارة'); if (/^t-/.test(h)) return _T('التدريب على نقاط ضعفك'); if (/^watch-(af|tb)/.test(h)) return _T('تأسيس اللفظي'); if (/^watch-(s[fs]|t[sf])/.test(h)) return _T('تأسيس الكمي'); if (/^fq-/.test(h)) return _T('اختبارات التأسيس'); if (h === 'advisor') return _T('مرشدك الأكاديمي'); if (/^watch-(at|tm)/.test(h)) return _T('تدريب اللفظي'); if (/^watch-tq/.test(h)) return _T('تدريب الكمي');
    if (/^words-/.test(h)) return _T('كلماتي');
    h = h.replace(/^(rules(-v)?)\/.*$/, '$1');   // #rules/circles
    return { notes: _T('دفتري'), rules: _T('قوانين الكمي'), 'rules-v': _T('قواعد اللفظي'), plan: _T('خطة المذاكرة'), skills: _T('نقاط القوة والضعف'), badges: _T('الإنجازات'), vocab: _T('قاموس الكلمات'), words: _T('كلماتي'), 'words-go': _T('كلماتي'), 'words-more': _T('كلماتي'), 'words-test': _T('كلماتي'), 'wb-q': _T('مذكرة الكمي'), 'wb-v': _T('مذكرة اللفظي'), 'wb-va': _T('مذكرة اللفظي المترجمة'), 'wb-vas': _T('مذكرة اللفظي المترجمة'), 'wb-tq': _T('تأسيس الكمي'), 'wb-tv': _T('تأسيس اللفظي') }[h.replace(/-v\d+$/, '').replace(/@\d+$/, '')] || '';
  }
  // ⏰ كم يوم باقي على نهاية اشتراك الطالب (بتقويم الرياض) — auth.renew = {until, nag: قرب يخلص أو خلص, auto: ينتهي تلقائياً, grace} من الخادم
  const renewLeft = () => { const R = auth && auth.renew; return R && R.until ? rDay(R.until) - rDay(Date.now()) : null; };
  // نافذة وحدة للاشتراك (الزائر) وللتجديد (المشترك): الدفع من الموقع — سلة أول لو المالك شغّلها، وإلا تاب، وإلا واتساب الدعم
  //    📦 لو فيه باقتين: بطاقتين يختار منهم (الافتراضي «التدريب»)، وزر الدفع بسعر اللي اختارها. pkg0 = الباقة المختارة من برا (زر باقة في صفحة الموقع، أو الترقية)
  //    up = ترقية: مشترك باقته «التدريب» ضغط شي من التأسيس (upDlg) — نفس نافذة التجديد و«التأسيس والتدريب» مختارة
  const upDlg = what => subDlg(what || _T('التأسيس'), '', 1, 'full', 1);
  function bindUp(root) { (root || document).querySelectorAll('[data-up]').forEach(b => b.onclick = e => { e.preventDefault(); upDlg(b.dataset.up ? _T(b.dataset.up) : ''); }); }
  function subDlg(what, from, stay, pkg0, up) {
    const renew = isSub();
    if (isFree() && window.QGT) QGT.ev('sub', what || from || 'زر الاشتراك');   // 👀 فتح نافذة الاشتراك (وش اللي فتحها)
    document.querySelectorAll('.subdlg').forEach(x => x.remove());
    const ov = document.createElement('div'); ov.className = 'qgdlg subdlg' + (renew ? ' rn' : ''); ov.setAttribute('dir', EN ? 'ltr' : 'rtl');
    const SL0 = sallaOn() ? auth.salla : null, SL = SL0, PAY = !SL && payOn() ? auth.pay : null;   // 🛍 سلة أول (لو المالك شغّلها)، وإلا 💳 الدفع من الموقع (تاب)
    const PK = pkList(), two = PK.length > 1, fnd = !!(up && two); up = fnd && renew;   // fnd = جا من قفل شي من التأسيس (زائر أو مشترك) · up = مشترك يرقّي
    let sel = PK.find(x => x.k === (pkg0 || (renew && auth.pkg === 'full' ? 'full' : ''))) || PK[0];   // المشترك في «التأسيس والتدريب» يجدّد نفسها · الباقي يبدأ على «التدريب»
    const price = PK[0].price, R = (renew && auth.renew) || {}, left = renew ? renewLeft() : null;
    const waOf = () => WA((renew ? _T('السلام عليكم، أبي أجدد اشتراكي في دورة Q-Guide') : _T('السلام عليكم، أبي أشترك في دورة Q-Guide')) + (two ? ' — ' + _T('باقة') + ' ' + PKN(sel.k) : '') + (auth && auth.email ? _T('\nإيميلي في الموقع: ') + auth.email : ''));
    // 📦 بطاقتا الباقات (راديو): الاسم والمدة والسعر ووش تفتح
    const feats = { train: [_T('14 قسم كمي و14 نموذج لفظي بالشرح والفيديو'), _T('17 اختبار محاكي بنفس نظام قياس'), _T('مرشدك الأكاديمي ومذكرات التدريب')],
      full: [_T('كل اللي في باقة «التدريب»'), _T('تأسيس اللفظي بالفيديو واختبار بعد كل درس'), _T('مذكرتا التأسيس: قواعد الكمي واللفظي')] };
    const trPk = PK.find(p => p.k === 'train');   // 💡 الباقة الطويلة: كم تطلع بالشهر وكم يوفّر مقابل «التدريب» (السعر الحالي، عرض أو أصلي)
    const perM = x => { if (!trPk || x.k !== 'full') return ''; const pm = Math.round(x.price / (x.months + (x.free || 0))), sv = Math.round(trPk.price / (1 + (trPk.free || 0))) - pm; return sv > 0 ? `<span class="pkg-m">${_T`تطلع ${pm} ريال بالشهر، وتوفّر ${sv} ريال كل شهر`}</span>` : ''; };
    const card = x => `<label class="pkg${x.k === sel.k ? ' on' : ''}" data-pk="${x.k}"><input type="radio" name="qgpkg" value="${x.k}"${x.k === sel.k ? ' checked' : ''}>
        <b class="pkg-n">${PKN(x.k)}</b>${x.k === 'full' ? `<span class="pkg-top">${_T('⭐ الأكثر طلباً')}</span>` : ''}
        <span class="pkg-p">${x.was ? `<s class="pkg-was" aria-label="${_T`بدل ${x.was} ريال`}">${x.was}</s>` : ''}<b>${x.price}</b> ${_T('ريال')} <span class="pkg-d">${pkDur(x.months, x.free)}</span></span>${x.was || x.free ? `<span class="pkg-off">${x.free ? _T('🎁 عرض لفترة محدودة') : _T('🏷 عرض لفترة محدودة')}</span>` : ''}${perM(x)}
        <span class="pkg-l">${feats[x.k].map(f => `<span>${f}</span>`).join('')}${x.k === 'train' ? `<span class="no">${_T('بدون التأسيس')}</span>` : ''}</span></label>`;
    const cards = two ? `<div class="pkgs" role="radiogroup" aria-label="${_T('اختر باقتك')}">${PK.map(card).join('')}</div>` : '';
    const head = up ? _T`<p class="sub-lock">🔒 ${esc(what)} ضمن باقة «التأسيس والتدريب»</p>
      <h3 id="subh">رقّ باقتك وافتح التأسيس</h3>
      <p class="sub-rn">التأسيس ينفتح لك على طول، ومدة الباقة تنضاف على نهاية اشتراكك الحالي.</p>${cards}`
      : renew ? _T`<h3 id="subh">جدّد اشتراكك</h3>
      <p class="sub-rn${left != null && left < 0 ? ' over' : ''}">${left == null ? (two ? _T('مدة الباقة اللي تختارها تنضاف على اشتراكك.') : _T('التجديد يضيف شهر كامل على اشتراكك.')) : left < 0 ? _T`انتهت مدة اشتراكك ${meDay(R.until)}. جدّد الحين عشان ما ينقطع دخولك للدورة.` : two ? _T`اشتراكك ينتهي ${meDay(R.until)}. مدة الباقة اللي تختارها تنضاف على هذا التاريخ، فما يضيع عليك ولا يوم.` : _T`اشتراكك ينتهي ${meDay(R.until)}. التجديد يضيف شهر على هذا التاريخ، فما يضيع عليك ولا يوم.`}</p>${cards}`
      : two ? _T`${what ? (fnd ? _T`<p class="sub-lock">🔒 ${esc(what)} ضمن باقة «التأسيس والتدريب»</p>` : _T`<p class="sub-lock">🔒 ${esc(what)} للمشتركين في الدورة</p>`) : ''}
      <h3 id="subh">اشترك في دورة Q-Guide</h3>
      <p class="sub-pick">اختر باقتك:</p>${cards}`
      : _T`${what ? _T`<p class="sub-lock">🔒 ${esc(what)} للمشتركين في الدورة</p>` : ''}
      <h3 id="subh">اشترك في دورة Q-Guide</h3>
      <ul class="sub-l"><li><b>14</b> قسم كمي و<b>14</b> نموذج لفظي بالشرح والفيديو</li><li>دروس التأسيس واختباراتها مع مدرسين الدورة</li><li><b>17</b> اختبار محاكي بنفس نظام قياس</li><li>مرشدك الأكاديمي الذكي وخطة مذاكرة على موعد اختبارك</li><li>الساحة 1v1 بدون حد، والمذكرات ولوحات الصدارة</li></ul>`;
    // زر الدفع وما تحته: ينرسم من جديد كل ما غيّر الباقة (السعر والمدة يتبعونها)
    const goTxt = () => renew ? (sel.free ? _T`💳 ادفع ${sel.price} ريال وجدّد ${pkDur(sel.months, sel.free)}` : sel.months === 2 ? _T`💳 ادفع ${sel.price} ريال وجدّد شهرين` : _T`💳 ادفع ${sel.price} ريال وجدّد شهر`) : _T`💳 ادفع ${sel.price} ريال واشترك الحين`;
    const keep = () => !(two && renew && auth.plan !== 'train' && sel.k === 'train') ? '' : `<p class="pkg-keep">${left != null && left >= 0 ? _T`التأسيس يبقى مفتوح لك لين ${meDay(auth.pkg === 'train' && auth.fu > Date.now() ? auth.fu : R.until)}، وبعدها تكمّل على «التدريب» بدون التأسيس.` : _T('باقة «التدريب» بدون التأسيس: دروس التأسيس واختباراتها ومذكرتا التأسيس تنقفل عنك.')}</p>`;
    const grt = () => _T`<p class="sub-grt"><b>🛡 ضمان الدرجة:</b> حل كل أسئلة الأقسام والنماذج، وإذا جبت أقل من 90 نرجّع لك اشتراكك. <a href="/terms/#refund" target="_blank" rel="noopener">الشروط</a></p>` + (two && sel.k === 'full' ? _T`<p class="sub-grt g95"><b>🛡 ضمان 95:</b> خلّص التأسيس كامل مع التدريب، وإذا جبت أقل من 95 نرجّع لك اشتراكك. <a href="/terms/#g95" target="_blank" rel="noopener">الشروط</a></p>` : '');   // 🛡 v126: ضمان 95 لباقة «التأسيس والتدريب» (المالك 19 نوفمبر 2026)   // 🛡 الرسالة الأساسية (طلب المالك 14 نوفمبر): تحت زر الدفع على طول (الزر يبقى أول وقفة بعد الباقات بالكيبورد)
    const bodyOf = () => { const SL = SL0 && (!two || sel.url) ? SL0 : null;   // 📦 الباقة اللي ما لها رابط منتج في سلة (المالك ما حطه): تنطلب بواتساب
      return keep() + (SL ? _T`<div class="sub-pay"><button type="button" class="btn gold sub-paygo" id="sallago">${goTxt()}</button>
        <p class="sub-payn">${two ? (renew ? (SL.link ? _T('مدى · Apple Pay · فيزا وماستركارد، عن طريق متجرنا في سلة. بعد الدفع ترجع هنا ويتمدد اشتراكك.') : _T('مدى · Apple Pay · فيزا وماستركارد، عن طريق متجرنا في سلة. بعد الدفع تلصق رقم الطلب هنا، ويتمدد اشتراكك.')) : SL.link ? _T('مدى · Apple Pay · فيزا وماستركارد، عن طريق متجرنا في سلة. بعد الدفع ترجع هنا وتنفتح لك باقتك على طول.') : _T('مدى · Apple Pay · فيزا وماستركارد، عن طريق متجرنا في سلة. بعد الدفع تلصق رقم الطلب هنا، وتنفتح لك باقتك.'))
          : renew ? (SL.link ? _T('مدى · Apple Pay · فيزا وماستركارد، عن طريق متجرنا في سلة. بعد الدفع ترجع هنا ويتمدد اشتراكك شهر.') : _T('مدى · Apple Pay · فيزا وماستركارد، عن طريق متجرنا في سلة. بعد الدفع تلصق رقم الطلب هنا، ويتمدد اشتراكك شهر.')) : SL.link ? _T('مدى · Apple Pay · فيزا وماستركارد، عن طريق متجرنا في سلة. بعد الدفع ترجع هنا وتنفتح لك الدورة كاملة لمدة شهر.') : _T('مدى · Apple Pay · فيزا وماستركارد، عن طريق متجرنا في سلة. بعد الدفع تلصق رقم الطلب هنا، وتنفتح لك الدورة كاملة لمدة شهر.')}</p>
        <button type="button" class="lnk sub-have" id="slhave">${renew ? _T('دفعت؟ جدّد اشتراكك برقم الطلب') : _T('دفعت؟ فعّل اشتراكك برقم الطلب')}</button></div>`
      : PAY ? _T`<div class="sub-pay"><button type="button" class="btn gold sub-paygo" id="paygo">${goTxt()}</button>
        <p class="sub-payn">${two ? (renew ? _T('مدى · Apple Pay · فيزا وماستركارد. اشتراكك يتمدد على طول.') : _T('مدى · Apple Pay · فيزا وماستركارد. باقتك تنفتح لك على طول.')) : renew ? _T('مدى · Apple Pay · فيزا وماستركارد. اشتراكك يتمدد شهر على طول.') : _T('مدى · Apple Pay · فيزا وماستركارد. الدورة كاملة تنفتح لك على طول لمدة شهر.')}</p>${PAY.test ? _T('<p class="sub-test">🧪 وضع التجربة: ما ينخصم أي مبلغ حقيقي</p>') : ''}</div>`
      : two ? `<p class="sub-nopay">${renew ? _T('راسلنا على واتساب ونجدّد لك بالباقة اللي اخترتها على نفس حسابك.') : _T('راسلنا على واتساب ونفعّل لك الباقة اللي اخترتها على نفس حسابك.')}</p>`
      : _T`<p class="sub-nopay">${renew ? _T`التجديد <b>${price} ريال</b> للشهر. راسلنا على واتساب ونجدّد لك اشتراكك على نفس حسابك.` : _T`الاشتراك <b>${price} ريال</b> للشهر. راسلنا على واتساب ونفعّل لك الدورة كاملة على نفس حسابك.`}</p>`)
      + grt() + _T`<div class="sub-a${PAY || SL ? ' alt' : ''}"><a class="btn ${PAY || SL ? 'ghost' : 'gold'} wa" href="${waOf()}" target="_blank" rel="noopener">${PAY || SL ? _T('💬 عندك سؤال؟ راسلنا على واتساب') : _T('💬 راسلنا على واتساب')}</a></div>`; };
    ov.innerHTML = _T`<div class="qgdlg-box sub-box${two ? ' pk2' : ''}" role="dialog" aria-modal="true" aria-labelledby="subh">
      <button class="sub-x" type="button" aria-label="إغلاق">✕</button>
      ${renew ? '' : invLine('sub-inv')}${head}<div class="sub-dyn"></div>
    </div>`;
    document.body.appendChild(ov); requestAnimationFrame(() => ov.classList.add('in'));
    let acted = false;   // ضغط «ادفع» أو واتساب أو رقم الطلب؟ لو سكّر النافذة بدون ولا واحد منهم نسأله «وش وقّفك؟»
    const close = () => { ov.remove(); document.removeEventListener('keydown', onK); };
    ov._qgClose = close;   // الانتقال لصفحة ثانية يسكّر النافذة (hashchange)
    const quit = () => { const steps = !!ov.querySelector('.sub-box.slp'); close(); if (!acted && !steps && !renew) whyDlgMaybe(from === _T('صفحة الموقع')); };
    const onK = e => { if (e.key === 'Escape') quit(); };
    document.addEventListener('keydown', onK);
    ov.addEventListener('click', e => { if (e.target === ov) quit(); });
    ov.querySelector('.sub-x').onclick = quit;
    const paint = () => {
      const D = ov.querySelector('.sub-dyn'); if (!D) return; D.innerHTML = bodyOf();
      const pg = D.querySelector('#paygo'); if (pg) pg.onclick = () => { acted = true; pkSet(sel.k); payGo(pg, sel.k); };
      const sg = D.querySelector('#sallago'); if (sg) sg.onclick = () => { acted = true; pkSet(sel.k); sallaSteps(ov, what, close, 0, sel.k, fnd); };
      const sh = D.querySelector('#slhave'); if (sh) sh.onclick = () => { acted = true; sallaSteps(ov, what, close, 1, sel.k, fnd); };   // دفع قبل (أو أبوه دفع عنه): على طول لخانة رقم الطلب
      D.querySelectorAll('.sub-a a').forEach(a => a.addEventListener('click', () => { acted = true; if (isFree() && window.QGT) { QGT.ev('subgo', 'واتساب'); QGT.flush(true); } }));
    };
    paint();
    ov.querySelectorAll('.pkg input').forEach(i => i.onchange = () => { if (!i.checked) return; sel = PK.find(x => x.k === i.value) || sel;
      ov.querySelectorAll('.pkg').forEach(c => c.classList.toggle('on', c.dataset.pk === sel.k)); paint(); });
    (ov.querySelector('.pkg input:checked') || ov.querySelector('#sallago') || ov.querySelector('#paygo') || ov.querySelector('.sub-a a')).focus({ preventScroll: true });
    if (SL && sallaPending() && !stay) sallaSteps(ov, what, close, 0, pkSel(), fnd);   // رجع للنافذة وهو فاتح صفحة الدفع: نكمل من خطوات سلة (بنفس الباقة)
  }
  // 🛍 خطوات الدفع عن طريق سلة (داخل نفس النافذة): ① افتح صفحة الدفع وادفع ② الصق رقم الطلب هنا ← يتفعّل اشتراكه على حسابه
  //    ref = جا من «دفعت؟ فعّل اشتراكك برقم الطلب» (أو أبوه دفع عنه): نركّز على خانة الرقم على طول
  const slWa = () => WA(_T('السلام عليكم، دفعت عن طريق سلة وما تفعّل اشتراكي') + '\n' + ((auth && auth.email) || ''));
  const enDigits = s => String(s || '').replace(/[٠-٩]/g, c => c.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, c => c.charCodeAt(0) - 0x6f0);
  function sallaSteps(ov, what, close, ref, pkg, up) {
    const SL = auth && auth.salla; if (!SL || !SL.url) return;
    const box = ov.querySelector('.sub-box'); if (!box) return;
    const PK = pkList(), P0 = PK.find(x => x.k === pkg), P = P0 && P0.url ? P0 : PK[0], two = PK.length > 1, purl = P.url || SL.url;   // 📦 الباقة اللي اختارها: رابط منتجها وسعرها (باقة بدون رابط منتج ما تدخل هنا)
    box.classList.add('slp');
    box.innerHTML = _T`<button class="sub-x" type="button" aria-label="إغلاق">✕</button>
      <button type="button" class="lnk slp-back">→ رجوع</button>
      <h3 id="subh">ادفع عن طريق متجرنا في سلة</h3>
      ${two && !ref ? `<p class="slp-pk"><span aria-hidden="true">📦</span> <b>${PKN(P.k)}</b> · ${P.price} ${_T('ريال')} · ${pkDur(P.months, P.free)}</p>` : ''}
      <ol class="slp-s">
        <li><span class="slp-n" aria-hidden="true">1</span><div class="slp-t"><b>افتح صفحة الدفع وادفع</b><small>بمدى أو Apple Pay أو البطاقة.</small><small class="slp-tip">📱 سلة تطلب رقم جوالك أول: اكتبه وأكّده بالرمز اللي يوصلك، وبعدها اضغط الدفع.</small><small class="slp-tip">📦 الاشتراك رقمي: ما فيه شحن ولا توصيل ولا كتاب. لو طلع لك في سلة «توصيل» أو «شحن» تجاهله، واشتراكك يتفعّل هنا في الموقع بعد الدفع بثواني.</small><a class="btn gold slp-go" id="slopen" href="${esc(purl)}" target="_blank" rel="noopener">🛍 افتح صفحة الدفع</a><button type="button" class="lnk slp-share" id="slshare">👨‍👩‍👦 أحد ثاني بيدفع عنك؟ أرسل له رابط الدفع</button></div></li>
        <li><span class="slp-n" aria-hidden="true">2</span><div class="slp-t"><b class="slp-b1">الصق رقم الطلب هنا</b><b class="slp-b2">ارجع هنا بعد الدفع</b><small class="slp-s1">يطلع لك بعد الدفع في صفحة الطلب، ويوصلك برسالة من سلة على جوالك.</small><small class="slp-s2">اشتراكك يتفعّل لحاله بعد الدفع بثواني، بدون ما تكتب شي.</small>
          <form class="slp-ref" novalidate><input id="slref" type="text" inputmode="numeric" autocomplete="off" dir="ltr" maxlength="60" placeholder="#218402731" aria-label="رقم الطلب"><button type="submit" class="btn" id="slclaim">✓ فعّل اشتراكي</button></form>
          <div class="slp-st" role="status" aria-live="polite"></div>
          <button type="button" class="lnk slp-alt">ما تفعّل؟ اكتب رقم الطلب</button></div></li>
      </ol>
      <p class="slp-help">دفعت وما تفعّل اشتراكك؟ <a href="${slWa()}" target="_blank" rel="noopener">راسلنا على واتساب</a></p>
      ${isFree() ? _T('<div class="slp-why"><button type="button" class="lnk" id="slwhy">ما قدرت تكمّل الدفع؟ قل لنا وش صار</button><div id="slwhyb"></div></div>') : ''}`;
    box.querySelector('.sub-x').onclick = close;
    const swb = box.querySelector('#slwhy'); if (swb) swb.onclick = () => { swb.hidden = true; whyBox('pay', box.querySelector('#slwhyb'), { onPay: () => { const g = box.querySelector('#slopen'); if (g) { g.scrollIntoView({ block: 'center' }); g.focus({ preventScroll: true }); } }, link: () => (box.classList.contains('slk') ? box.querySelector('#slopen').href : ''), pkg: P.k }); };
    const shb = box.querySelector('#slshare'); if (shb) shb.onclick = () => { const g = box.querySelector('#slopen'); if (g && box.classList.contains('slk')) payShare(g.href, P.k); };
    box.querySelector('.slp-back').onclick = () => { close(); subDlg(what, '', 1, P.k, up); };
    const go = box.querySelector('#slopen');
    go.addEventListener('click', e => {   // الرابط يفتح صفحة سلة بنفسه (تبويب جديد) — ولو إيميله في سلة نفس إيميله هنا يتفعّل لحاله (نتحقق بالخلفية)
      if (go.classList.contains('busy')) { e.preventDefault(); return; }   // رابطه الخاص يتجهّز: ثانية أو ثانيتين
      try { sessionStorage.setItem(SAL_SS, String(Date.now())); } catch (e) {}
      sallaHot(); payTried();
      if (box.classList.contains('slk')) { const st = box.querySelector('.slp-st'); if (st && !st.innerHTML) slStatus({ linkwait: 1 }); }
      if (window.QGT) { QGT.ev('subgo', box.classList.contains('slk') ? 'سلة (رابط خاص)' : 'سلة'); QGT.flush(true); } });
    const f = box.querySelector('.slp-ref'), inp = f.querySelector('#slref'), btn = f.querySelector('#slclaim');
    box.querySelector('.slp-alt').onclick = () => { box.classList.add('sref'); inp.focus(); };
    // 🔗 رابط دفع خاص به: الخادم يجهّز له سلة في المتجر، والطلب اللي يطلع منها يتفعّل على حسابه لحاله. لو ما تجهّز (12 ثانية) يبقى الرابط العادي ورقم الطلب
    if (SL.link && !ref) {
      const label = go.innerHTML; let done = false;
      go.classList.add('busy'); go.setAttribute('aria-disabled', 'true'); go.innerHTML = _T('⏳ نجهّز صفحة الدفع…');
      const fin = url => { if (done) return; done = true; if (!box.isConnected) return;
        if (url) { go.href = url; box.classList.add('slk'); if (sallaPending()) { const st = box.querySelector('.slp-st'); if (st && !st.innerHTML) slStatus({ linkwait: 1 }); } }
        go.classList.remove('busy'); go.removeAttribute('aria-disabled'); go.innerHTML = label; };
      setTimeout(() => fin(''), 12000);
      api({ op: 'salla_go', session: auth.session, pkg: P.k, ua: navigator.userAgent.slice(0, 120) }).then(r => fin(r && r.ok && /^https:\/\/[^\s"'<>]+$/.test(r.url || '') ? r.url : ''), () => fin(''));
    }
    let slT = 0;   // ⏳ الطلب ما وصلنا للحين (إيميل سلة يوصل بعد الدفع بثواني): نعيد نفس الرقم لحاله
    inp.addEventListener('input', () => { clearTimeout(slT); const st = box.querySelector('.slp-st'); if (st && /\b(bad|na|mw)\b/.test(st.className)) slStatus({}); });
    const claimNo = async (v, n) => {
      clearTimeout(slT); btn.disabled = true; inp.readOnly = true; if (!n) slStatus({ busy: 1 });
      let r = null; try { r = await api({ op: 'salla_claim', session: auth.session, ref: v.slice(0, 60), ua: navigator.userAgent.slice(0, 120) }); } catch (x) { r = null; }
      btn.disabled = false; inp.readOnly = false;
      if (r && r.ok && r.paid) { if (window.QGT) QGT.ev('subgo', 'رقم طلب سلة'); return sallaWin(r); }
      if (r && !r.ok && (r.error === 'kicked' || r.error === 'session')) { sallaDone(); return logout(esc(r.msg || '')); }
      if (r && r.ok && r.none && n < 18 && box.isConnected && inp.value.trim() === v) {   // كل 10 ثواني لمدة 3 دقايق، وبعدها «ما لقينا»
        slStatus({ mailwait: 1 });
        slT = setTimeout(() => { if (box.isConnected && inp.value.trim() === v && !btn.disabled) claimNo(v, n + 1); }, 10000);
        return;
      }
      slStatus(r || { ok: false, error: 'net' });
      if (!(r && r.ok && r.pending)) inp.focus();
    };
    f.onsubmit = e => {
      e.preventDefault(); if (btn.disabled) return;
      const v = inp.value.trim();
      if (!/\d{4,}/.test(enDigits(v))) { slStatus({ ok: false, error: 'ref' }); inp.focus(); return; }
      claimNo(v, 0);
    };
    (ref || (sallaPending() && !SL.link) ? inp : go).focus({ preventScroll: true });   // رجع من سلة: على خانة الرقم (مو لو رابطه خاص: يتفعّل لحاله) · أول مرة: على زر الدفع (بدون ما يطلع الكيبورد في الجوال)
  }
  // حالة رقم الطلب تحت الخانة
  function slStatus(r) {
    const el = document.querySelector('.slp-st'); if (!el) return;
    const set = (cls, html) => { el.className = 'slp-st' + (cls ? ' ' + cls : ''); el.innerHTML = html; };
    if (r.busy) return set('wait', _T('<span class="spin sm" aria-hidden="true"></span> نتحقق من رقم الطلب…'));
    if (r.pending) return set('wait', _T`⏳ طلبك${r.ref ? ' <bdi>#' + esc(r.ref) + '</bdi>' : ''} وصلنا وينتظر تأكيد الدفع (مثل التحويل البنكي). اشتراكك يتفعّل لحاله أول ما يتأكد.`);
    if (r.linkwait) return set('wait lw', _T('<span class="spin sm" aria-hidden="true"></span> ننتظر دفعك… أول ما تدفع يتفعّل اشتراكك هنا لحاله.'));
    if (r.mailwait) return set('wait mw', _T('<span class="spin sm" aria-hidden="true"></span> ننتظر وصول طلبك من سلة… عادة ياخذ ثواني بعد الدفع. خلّ الصفحة مفتوحة ويتفعّل اشتراكك لحاله.'));
    if (r.none) return set('na', _T('ما لقينا طلب بهذا الرقم. تأكد منه، ولو توك دفعت انتظر دقيقة وجرّب مرة ثانية.'));
    if (r.taken) return set('bad', _T`رقم الطلب هذا مستخدم في حساب ثاني. لو هو طلبك <a href="${slWa()}" target="_blank" rel="noopener">راسلنا على واتساب</a>.`);
    if (r.canceled) return set('bad', _T('الطلب هذا ملغي أو مسترجع.'));
    if (r.blocked) return set('bad', _T`الطلب هذا موقوف. <a href="${slWa()}" target="_blank" rel="noopener">راسلنا على واتساب</a>.`);
    if (r.used) return set('na', _T('الطلب هذا تفعّل قبل على حسابك وانتهت مدته.'));
    if (r.error === 'ref') return set('bad', _T('اكتب رقم الطلب (أرقام بس).'));
    if (r.error === 'busy') return set('bad', _T('محاولات كثيرة. انتظر شوي وجرّب.'));
    if (r.error === 'staff') return set('bad', _T('حساب المشرف ما يحتاج اشتراك.'));
    if (r.ok === false) return set('bad', esc(r.msg || _T('تعذّر الاتصال بالخادم. تأكد من الإنترنت وحاول مرة أخرى.')));
    set('', '');
  }
  // نسأل الخادم: انفتح اشتراكه من سلة لحاله؟ (إيميله في سلة نفس إيميله هنا، أو المالك ربطه) — يرجّع الرد، أو null
  let salBusy = false;
  async function sallaPoll() {
    if (salBusy || !auth || !auth.session || auth.role === 'admin') return null; salBusy = true;
    try {
      const t = sallaPending();
      const r = await api({ op: 'salla_check', session: auth.session, since: isSub() ? t || undefined : undefined, w: t && Date.now() - t < SAL_FAST ? 1 : undefined, ua: navigator.userAgent.slice(0, 120) });   // 🔁 المشترك: بس طلب تفعّل بعد ما فتح صفحة الدفع · ⚡ w = توّه فاتح صفحة الدفع: الخادم يفحص إيميل سلة بسرعة
      if (r && r.ok && r.paid) { sallaWin(r); return r; }
      if (r && !r.ok && (r.error === 'kicked' || r.error === 'session')) { sallaDone(); logout(esc(r.msg || '')); return null; }
      const st = document.querySelector('.slp-st');
      if (r && r.ok && r.pending && st && (!st.innerHTML || /\blw\b/.test(st.className))) slStatus(r);   // طلب على إيميله ينتظر التحويل — وما نغطّي رسالة رقم الطلب
      return r;
    } catch (e) { return { ok: false, error: 'net' }; } finally { salBusy = false; }
  }
  // انفتح اشتراكه (برقم الطلب أو لحاله): جلسة المشترك بدل جلسة الزائر + صفحة «تم الاشتراك» مرة وحدة
  function sallaWin(r) {
    sallaDone(); const was = isSub();
    if (r.auth) { auth = authFrom(r.auth); lsSet(LS.auth, auth); P = null; cryptoKey = null; Object.keys(cache).forEach(k => delete cache[k]); }   // مفتاح الدورة الكامل بدل مفتاح الزائر
    else if (was && r.until) { auth.renew = Object.assign({}, auth.renew || {}, { until: r.until, nag: 0 }); lsSet(LS.auth, auth); }   // 🔁 جدّد: موعده الجديد
    document.querySelectorAll('.subdlg').forEach(x => x.remove());
    PAID_OK = { until: r.until || 0, months: r.months || 1, renew: was ? 1 : 0, pkg: r.pkg || '', opened: was && r.pkg === 'full' && auth.plan === 'train' ? 1 : 0 };
    if (was && r.pkg === 'full' && auth.plan === 'train') { auth.plan = 'full'; auth.pkg = 'full'; auth.fu = 0; lsSet(LS.auth, auth); }   // 📦 رقّى: التأسيس ينفتح على طول (والنبضة تأكد من الخادم)
    if (was) setTimeout(heartbeat, 800);
    if (location.hash === '#paid') renderPaid(); else location.hash = 'paid';
  }
  // ⚡ ضغط «افتح صفحة الدفع»: نبلّغ الخادم إنه يدفع الحين (يفحص إيميل سلة كل 3 ثواني بدل كل دقيقة). sendBeacon يوصل حتى لو الصفحة راحت للخلفية
  function sallaHot() {
    try {
      if (!auth || !auth.session || auth.role === 'admin') return;
      const b = JSON.stringify({ op: 'salla_check', session: auth.session, open: 1, ua: navigator.userAgent.slice(0, 120) });
      if (!(navigator.sendBeacon && navigator.sendBeacon(window.QG.API, new Blob([b], { type: 'text/plain;charset=utf-8' }))))
        fetch(window.QG.API, { method: 'POST', body: b, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, keepalive: true }).catch(() => {});
    } catch (e) {}
  }
  // ⏳ فاتح صفحة سلة: نتحقق كل 3 ثواني أول 10 دقايق، وبعدها كل 21 ثانية — ولما يرجع للتبويب نتحقق على طول
  { let tick = 0; setInterval(() => { const t = sallaPending(); if (!t || document.hidden || !auth || auth.role === 'admin') return; tick++; if (Date.now() - t < SAL_FAST || tick % 7 === 0) sallaPoll(); }, 3000);
    const back = () => { if (!document.hidden && sallaPending() && auth && auth.role !== 'admin') sallaPoll(); };
    document.addEventListener('visibilitychange', back); window.addEventListener('focus', back); }
  // 💳 «ادفع واشترك»: الخادم ينشئ العملية عند تاب ويرجّع رابط صفحة الدفع (مدى، أبل باي، البطاقات) — بيانات البطاقة ما تمر علينا
  async function payGo(btn, pkg) {
    if (!btn || btn.disabled) return; btn.disabled = true; const label = btn.innerHTML; btn.innerHTML = _T('⏳ نجهّز صفحة الدفع…');
    payTried(); if (window.QGT) { QGT.ev('subgo', 'دفع'); QGT.flush(true); }
    try {
      const r = await api({ op: 'pay_start', session: auth.session, lang: EN ? 'en' : 'ar', renew: isSub() ? 1 : undefined, pkg: pkg || pkSel() });
      if (r && r.ok && r.url) { location.href = r.url; return; }
      if (r && (r.error === 'kicked' || r.error === 'session')) return logout(esc(r.msg || ''));
      toast((r && r.msg) || _T('تعذّر فتح صفحة الدفع، حاول بعد شوي.'));
    } catch (e) { toast(_T('تعذّر الاتصال بالخادم. تأكد من الإنترنت وحاول مرة أخرى.')); }
    btn.disabled = false; btn.innerHTML = label;
  }
  // 💳 الرجوع من صفحة الدفع (#paid): نتحقق من العملية عند تاب — لو انخصمت تنفتح الدورة على طول بجلسة المشترك الجديدة
  let PAID_OK = null;   // 🛍 دفع سلة تفعّل: صفحة «تم الاشتراك» تطلع مرة وحدة
  function paidOk(show, until, months, renew, pkg, opened) {
    const g = !renew && auth && auth.rg > 0 ? auth.rg : 0;   // 🎁 اشترك بدعوة صديقه: الخادم أضاف الأيام لاشتراكه
    if (auth && auth.renew && auth.renew.until > (until || 0)) until = auth.renew.until;   // موعده من الجلسة الجديدة (فيه أيام الهدية)
    if (g) { auth.rg = 0; auth.inv = null; lsSet(LS.auth, auth); }
    const end = until ? new Date(until).toLocaleDateString(EN ? 'en-GB' : 'ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Riyadh' }) : '';
    const named = pkg === 'full' || (pkg === 'train' && pkTwo());   // 📦 نسمّي الباقة لما فيه باقتين (ومع باقة وحدة يبقى الكلام مثل قبل)
    if (renew) show('🎉', 'ok', _T`<h2>تم تجديد اشتراكك</h2><p>انضاف ${months === 2 ? _T('شهرين') : months > 1 ? _T`${months} شهور` : _T('شهر')} على اشتراكك، وتقدّمك ونتائجك كلها مثل ما هي.</p>${opened ? _T('<p class="pdpk">📦 باقتك صارت «التأسيس والتدريب»: دروس التأسيس واختباراتها ومذكرتا التأسيس انفتحت لك.</p>') : ''}${end ? _T`<p class="pdend">اشتراكك الحين ينتهي <b>${end}</b></p>` : ''}
      <div class="pdact"><a class="btn gold" href="#">كمّل مذاكرتك</a>${opened ? _T('<a class="btn ghost" href="#sharh">🧱 دروس التأسيس</a>') : ''}</div>`);
    else show('🎉', 'ok', _T`<h2>تم الاشتراك بنجاح</h2><p>${!named ? _T('الدورة كاملة مفتوحة لك الحين: كل الأقسام والنماذج بالشرح، والاختبارات المحاكية، والمذكرات.') : pkg === 'full' ? _T('باقة «التأسيس والتدريب» مفتوحة لك الحين: دروس التأسيس واختباراتها ومذكرتا التأسيس، وكل الأقسام والنماذج بالشرح، والاختبارات المحاكية.') : _T('باقة «التدريب» مفتوحة لك الحين: كل الأقسام والنماذج بالشرح، والاختبارات المحاكية، ومذكرات التدريب.')}</p>${g ? _T`<p class="pdgift">🎁 وانضاف لك ${refDays(g)} مجاناً لأن صديقك دعاك.</p>` : ''}${end ? (months > 1 || g ? _T`<p class="pdend">اشتراكك مفعّل وينتهي <b>${end}</b></p>` : _T`<p class="pdend">اشتراكك لمدة شهر وينتهي <b>${end}</b></p>`) : ''}
      <div class="pdact">${obDone() ? _T('<a class="btn gold" href="#">ابدأ المذاكرة</a>') : _T('<button type="button" class="btn gold" id="pdob">🧭 جهّز مسارك (دقيقتين)</button><a class="btn ghost" href="#">الرئيسية</a>')}</div>`);
    confetti(); if (window.QGT) QGT.ev('paid', 'تم الدفع'); lsDel(PAYTRY_LS); lsDel(WHY_LS);
    const ob = $('#pdob'); if (ob) { ob.onclick = () => obDlg(); setTimeout(() => { if ($('#pdob') && !document.querySelector('.obm')) obDlg(); }, 1600); }   // 🧭 v116: بعد الدفع يجهّز مساره (اسمه ومستواه وموعده)
  }
  async function renderPaid() {
    document.title = _T('الاشتراك في الدورة | Q-Guide');
    const show = (ic, cls, body) => {
      app.innerHTML = topbar(_T`<span class="ttl">💳 الاشتراك في الدورة</span><span class="sp"></span>`, _T`<a class="ib" href="#" title="الرئيسية">→</a>`) +
        `<main class="wrap paid"><div class="pdcard ${cls}" role="status" aria-live="polite"><div class="pdic" aria-hidden="true">${ic}</div>${body}</div></main>`;
      bindCtl();
    };
    if (PAID_OK) { const K = PAID_OK; PAID_OK = null; return paidOk(show, K.until, K.months, K.renew, K.pkg, K.opened); }
    const id = payPending(); if (!id) { location.hash = ''; return; }
    const wa = WA(_T('السلام عليكم، دفعت في موقع Q-Guide وعندي استفسار') + '\n' + (auth.email || '') + '\n' + id), was = isSub();
    show('<div class="spin"></div>', 'wait', _T('<h2>نتحقق من عملية الدفع…</h2><p>لا تسكّر الصفحة، ثواني بس.</p>'));
    let r = null;
    for (let i = 0; i < 8; i++) {   // تاب أحياناً يتأخر ثواني قبل ما تتأكد العملية
      try { r = await api({ op: 'pay_check', session: auth.session, tap_id: id, ua: navigator.userAgent.slice(0, 120) }); } catch (e) { r = { ok: false, error: 'net' }; }
      if (location.hash !== '#paid') return;
      if (!(r && r.ok && r.pending)) break;
      await new Promise(res => setTimeout(res, 3000));
    }
    if (location.hash !== '#paid') return;
    if (r && !r.ok && (r.error === 'kicked' || r.error === 'session')) return logout(esc(r.msg || ''));   // بعد الدخول نرجع هنا ونكمل
    if (r && r.ok && r.paid) {
      payDone(); if (r.auth) { auth = authFrom(r.auth); lsSet(LS.auth, auth); P = null; cryptoKey = null; Object.keys(cache).forEach(k => delete cache[k]); }   // مفتاح الدورة الكامل بدل مفتاح الزائر
      else if (was && r.until) { auth.renew = Object.assign({}, auth.renew || {}, { until: r.until, nag: 0 }); lsSet(LS.auth, auth); }   // 🔁 جدّد: موعده الجديد
      const opened = was && r.pkg === 'full' && auth.plan === 'train';   // 📦 رقّى لباقة «التأسيس والتدريب»: التأسيس ينفتح على طول
      if (opened) { auth.plan = 'full'; auth.pkg = 'full'; auth.fu = 0; lsSet(LS.auth, auth); }
      if (was) setTimeout(heartbeat, 800);
      return paidOk(show, r.until, r.months || 1, was, r.pkg || '', opened ? 1 : 0);
    }
    if (r && r.ok && r.failed) {
      payDone();
      show('✕', 'bad', _T`<h2>ما تمّت عملية الدفع</h2><p>${r.msg ? esc(r.msg) : _T('ما انخصم أي مبلغ من حسابك. تقدر تحاول مرة ثانية أو تستخدم بطاقة ثانية.')}</p>
        <div class="pdact">${payOn() ? _T('<button type="button" class="btn gold" id="pdretry">حاول مرة ثانية</button>') : ''}<a class="btn ghost" href="${wa}" target="_blank" rel="noopener">راسلنا على واتساب</a></div>`);
      const rb = $('#pdretry'); if (rb) rb.onclick = () => payGo(rb);
      return;
    }
    const pend = r && r.ok && r.pending, retry = pend || !r || r.error === 'net' || r.error === 'tap';   // ما وصلنا جواب نهائي: نخليه يتحقق مرة ثانية
    if (!retry) payDone();
    show(pend ? '⏳' : '!', 'wait', (pend ? _T('<h2>الدفع للحين قيد المعالجة</h2><p>لو انخصم المبلغ، اشتراكك يتفعّل تلقائياً خلال دقائق.</p>') : `<h2>${_T('تعذّر التحقق من الدفع')}</h2><p>${esc((r && r.msg) || _T('تعذّر الاتصال بالخادم. تأكد من الإنترنت وحاول مرة أخرى.'))}</p>`) +
      _T`<div class="pdact">${retry ? _T('<button type="button" class="btn gold" id="pdagain">تحقق مرة ثانية</button>') : _T('<a class="btn gold" href="#">الرئيسية</a>')}<a class="btn ghost" href="${wa}" target="_blank" rel="noopener">راسلنا على واتساب</a></div>`);
    const ag = $('#pdagain'); if (ag) ag.onclick = () => renderPaid();
  }
  // أي زر فيه data-lock أو data-sub يفتح نافذة الاشتراك
  function bindSub(root) { (root || document).querySelectorAll('[data-lock],[data-sub]').forEach(b => b.onclick = e => { e.preventDefault(); const w = b.dataset.lock || '', fd = b.dataset.pk === 'full'; if (w && isFree() && window.QGT) QGT.ev('lock', w); subDlg(w && _T(w), '', 0, fd ? 'full' : '', fd); }); }   // data-pk="full" = شي من التأسيس: النافذة تفتح على باقة «التأسيس والتدريب»   // 🌐 اسم المقفول بالإنجليزي لو له ترجمة
  const lockTool = (i, b, s) => _T`<button type="button" class="tool lk" data-lock="${esc(b)}"><span class="ti">${i}</span><span class="tx"><b>${b}<span class="lkb">🔒 للمشتركين</span></b><small>${s}</small></span></button>`;
  // ⏰ اشتراكه قرب يخلص (أو خلص وما جدّد): شريط فوق الرئيسية فيه زر التجديد — متى يطلع يحدده المالك (auth.renew.nag من الخادم)
  function renewBar() { try { return renewBar0(); } catch (e) { CERR('renewBar: ' + (e && e.message)); return ''; } }
  function renewBar0() {
    const R = auth && auth.renew, left = renewLeft(); if (!isSub() || !R || !R.nag || left == null) return '';
    const over = left < 0;
    return _T`<section class="rnw${over ? ' over' : ''}" aria-label="تجديد الاشتراك"><span class="rnw-i" aria-hidden="true">${over ? '⛔' : '⏰'}</span>
      <div class="rnw-t"><b>${over ? _T('انتهت مدة اشتراكك') : left === 0 ? _T('اشتراكك ينتهي اليوم') : _T`اشتراكك ينتهي بعد ${dLabel(left)}`}</b><span>${over ? (R.auto ? _T('جدّده الحين عشان ما ينقفل حسابك.') : _T('جدّده الحين عشان تكمّل مذاكرتك بدون انقطاع.')) : _T('جدّده الحين ويضاف الشهر على تاريخ انتهاء اشتراكك، فما يضيع عليك ولا يوم.')}</span></div>
      <button type="button" class="btn gold sm" data-sub>↻ جدّد اشتراكك</button></section>`;
  }
  function freeHero() {
    const lv = lsGet(LVL_LS, null);
    return _T`<section class="fhero" aria-label="الحساب المجاني">
      <div class="fh-t">${invLine('fh-inv')}${auth.ended ? _T`<h2>⛔ انتهى اشتراكك في الدورة</h2><p>حسابك الحين مجاني: تقدر تحل القسم 1 والنموذج 1 والاختبار المحاكي 1، وتلعب ${FREE_GAMES} مباريات كل يوم في الساحة 1v1. جدّد اشتراكك وترجع لك الدورة.</p>` : _T`<h2>أنت على الحساب المجاني</h2><p>جرّب القسم 1 والنموذج 1 والاختبار المحاكي 1 وتحديد المستوى، والعب ${FREE_GAMES} مباريات كل يوم في الساحة 1v1. اشترك وتنفتح لك الدورة.</p>`}<p class="fh-g"><b>🛡 ضمان الدرجة:</b> حل كل أسئلة الأقسام والنماذج، وإذا جبت أقل من 90 نرجّع لك اشتراكك. <a href="/terms/#refund" target="_blank" rel="noopener">الشروط</a></p></div>
      <div class="fh-a"><button type="button" class="btn gold" data-sub>${auth.ended ? _T('جدّد اشتراكك') : _T('اشترك في الدورة')} <small>${subFrom()}</small></button>${lv ? '' : _T('<a class="btn ghost" href="#level">🧭 اعرف مستواك أول</a>')}</div>
    </section>`;
  }

  // ---------- 🎁 «ادعُ صديقك» (v102، طلب المالك 14 نوفمبر 2026): لكل مشترك رابط q-guide.online/?r=<كود> ----------
  //    الصديق يفتح الرابط ← الكود ينحفظ في qg_ref (30 يوم) ← يسجّل دخوله زائر ← refSend يربطه بصاحب الرابط (ref_set) ← auth.inv = {n, d}: سطر في الرئيسية ونافذة الاشتراك
  //    يدفع أول اشتراك ← الخادم يضيف الأيام للاثنين (refer.js) ← صفحة «تم الاشتراك» تقول له (auth.rg). المشترك: صفحة #invite + بطاقة في «ملفي» + شريط في الرئيسية (✕ يخفيه 30 يوم)
  const REF_LS = 'qg_ref', INVX_LS = 'qg_inv_x';
  const refDays = d => EN ? (d === 7 ? 'a week' : d === 14 ? 'two weeks' : enN(d, 'day', 'days')) : d === 7 ? 'أسبوع' : d === 14 ? 'أسبوعين' : d === 1 ? 'يوم' : d === 2 ? 'يومين' : d <= 10 ? d + ' أيام' : d + ' يوم';   // i18n:skip
  const cap1 = s => EN ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  const refShare = (url, d) => EN ? `I'm preparing for the English GAT with Q-Guide: every section and model question is explained on video, plus 17 mock tests. Subscribe with my link and get ${refDays(d)} free on top of your subscription:\n${url}`
    : `أذاكر القدرات الإنجليزي في Q-Guide: كل أسئلة الأقسام والنماذج مشروحة بالفيديو، و17 اختبار محاكي. اشترك من رابطي وتاخذ ${refDays(d)} مجاناً فوق اشتراكك:\n${url}`;   // i18n:skip
  const invLine = cls => { const I = auth && auth.inv; if (!I || !isFree()) return ''; const d = refDays(I.d || 7);
    return `<p class="${cls}">${I.n ? _T`🎁 دعوة من <b>${esc(I.n)}</b>: اشترك وتاخذ ${d} مجاناً فوق اشتراكك.` : _T`🎁 جاتك دعوة من صديقك: اشترك وتاخذ ${d} مجاناً فوق اشتراكك.`}</p>`; };
  let refBusy = false;
  async function refSend() {
    const R = lsGet(REF_LS, null); if (!R || !R.c || !auth || !auth.session || refBusy) return;
    if (auth.role === 'admin' || isSub() || !(Date.now() - (R.at || 0) < 30 * 864e5)) { lsDel(REF_LS); return; }   // الدعوة للزوار بس (المشترك والمشرف: ننساها)
    refBusy = true;
    try {
      const r = await api({ op: 'ref_set', session: auth.session, code: R.c });
      if (r && r.ok) { lsDel(REF_LS);
        if (r.st === 'set' && auth && isFree()) { auth.inv = { n: r.by || '', d: r.d || 7 }; lsSet(LS.auth, auth); const t = $('.fhero .fh-t'); if (t && !t.querySelector('.fh-inv')) t.insertAdjacentHTML('afterbegin', invLine('fh-inv')); } }
    } catch (e) {} finally { refBusy = false; }
  }
  // شريط المشترك في الرئيسية (تحت بطاقة المرشد): يفتح صفحة رابطه
  const invStrip = () => (!auth || isFree() || auth.role === 'admin' || !(auth.ref > 0) || lsGet(INVX_LS, 0) > Date.now()) ? '' :
    _T`<div class="istrip"><a class="ist-a" href="#invite"><span class="ist-i" aria-hidden="true">🎁</span><span class="ist-t"><b>ادعُ صديقك</b><small>${_T`إذا اشترك من رابطك، تاخذون الاثنين ${refDays(auth.ref)} مجاناً.`}</small></span><span class="ist-go">رابطك ‹</span></a><button type="button" class="ist-x" id="istx" title="إخفاء" aria-label="إخفاء">✕</button></div>`;
  async function renderInvite() {
    document.title = _T('ادعُ صديقك | Q-Guide');
    app.innerHTML = topbar(_T`<span class="ttl">🎁 ادعُ صديقك</span><span class="sp"></span>`, _T`<a class="ib" href="#me" title="ملفي">→</a>`) + '<main class="wrap invp"><div class="center" style="padding:60px 0"><div class="spin" style="margin:0 auto"></div></div></main>';
    bindCtl();
    let R; try { R = await api({ op: 'ref_me', session: auth.session }); } catch (e) { R = null; }
    if (location.hash !== '#invite') return;
    const W = $('.invp'); if (!W) return;
    if (R && !R.ok && (R.error === 'kicked' || R.error === 'session')) return logout(esc(R.msg || ''));
    if (!R || !R.ok) { W.innerHTML = `<div class="sum">${esc((R && R.msg) || _T('تعذّر تحميل رابطك، تأكد من النت وحدّث الصفحة.'))}</div>`; return; }
    if (!R.on) { W.innerHTML = `<div class="sum">${R.who === 'staff' ? _T('رابط الدعوة للمشتركين، وحسابك حساب مشرف.') : _T('«ادعُ صديقك» متوقّف الحين.')}</div>`; if (auth.ref) { auth.ref = 0; lsSet(LS.auth, auth); } return; }
    if (auth.ref !== R.d) { auth.ref = R.d; lsSet(LS.auth, auth); }
    const d = refDays(R.d), txt = refShare(R.url, R.d);
    const list = (R.list || []).length ? `<ul class="ivf">${R.list.map(f => `<li><span class="ivf-n">${esc(f.n || _T('صديق'))}</span><span class="ivf-s${f.st ? ' ok' : ''}">${f.st ? _T('✓ اشترك') : _T('⏳ ما اشترك للحين')}</span></li>`).join('')}</ul>`
      : `<p class="mut ivn">${_T('ما دخل أحد من رابطك للحين. أرسله لأصحابك اللي يذاكرون للقدرات.')}</p>`;
    W.innerHTML = _T`<section class="ivh" aria-labelledby="ivh1">
        <span class="ivh-i" aria-hidden="true">🎁</span>
        <h1 id="ivh1">${cap1(d)} مجاناً لك ولصديقك</h1>
        <p>أرسل رابطك لصديقك. إذا اشترك في الدورة من رابطك، ينضاف لكم الاثنين ${d} مجاناً فوق اشتراككم.</p>
        <div class="ivl"><input id="ivu" readonly dir="ltr" value="${esc(R.url)}" aria-label="رابطك"><button type="button" class="btn gold" id="ivc">📋 انسخ الرابط</button></div>
        <div class="ivb"><a class="btn ghost" id="ivwa" href="https://wa.me/?text=${encodeURIComponent(txt)}" target="_blank" rel="noopener">💬 أرسله على واتساب</a>${navigator.share ? _T('<button type="button" class="btn ghost" id="ivs">📤 شارك الرابط</button>') : ''}</div>
      </section>
      <section class="ivc" aria-labelledby="ivh2"><h2 id="ivh2">كيف تمشي؟</h2>
        <ol class="ivo"><li>انسخ رابطك وأرسله لصديقك.</li><li>صديقك يفتح الموقع من رابطك ويسجّل دخوله.</li><li>إذا اشترك أول مرة، ينضاف لكم الاثنين ${d} مجاناً.</li></ol>
        <p class="mut ivn">الهدية لصديق جديد ما اشترك قبل، وتنضاف لحالها بعد ما يدفع.</p></section>
      <section class="ivc" aria-labelledby="ivh3"><h2 id="ivh3">أصحابك</h2>
        <div class="ivk"><div><b>${R.n}</b><span>دخلوا من رابطك</span></div><div><b>${R.p}</b><span>اشتركوا</span></div><div><b>${R.got}</b><span>أيام انضافت لك</span></div></div>
        ${R.wait ? _T`<p class="ivw">⏳ لك ${refDays(R.wait)} مجاناً تنضاف أول ما تجدّد اشتراكك.</p>` : ''}${list}</section>`;
    const inp = $('#ivu'); inp.onfocus = () => inp.select();
    $('#ivc').onclick = async () => { let ok = false; try { await navigator.clipboard.writeText(R.url); ok = true; } catch (e) { try { inp.focus(); inp.select(); ok = document.execCommand('copy'); } catch (e2) {} } toast(ok ? _T('نسخت رابطك ✓') : _T('حدّد الرابط وانسخه')); };
    const sb = $('#ivs'); if (sb) sb.onclick = () => { navigator.share({ text: txt }).catch(() => {}); };
  }

  // ---------- 🏆 نتائج طلابنا (نوفمبر 2026): درجات حقيقية أرسلها طلاب الدورة للمالك — شريط للزائر في الرئيسية + صفحة #results (نفس قسم #results في صفحة الموقع الرئيسية) ----------
  //    الصور في /assets/results/ (rN.jpg = حلقة الدرجة · rN-full.jpg = صفحة النتيجة) بدون أسماء ولا أرقام؛ والكلام كلام الطلاب نفسهم بدون أسمائهم
  //    🙈 v137: كلام الطالب الثاني فيه اسم سلمان، فالزائر والمشرفين ومقطع التيك توك (pub) ياخذون أول جملتين من كلامه بس
  const RES = pub => [
    { n: 97, q: '98.5', v: '95', t: _T('«تخيل مجهود ٤ ايام بس جبت 97، يخي مدري كيف اشكركم. والله اني شفت دورتكم بالصدفة على اليوتيوب، سبحان من ساقني لكم.»'), by: _T('من طلاب الدورة · نوفمبر 2026') },
    { n: 94, q: '92.7', v: '96.3', t: !pub && salOn() ? _T('«والله ما ارضى إلى بال100، وإن شاء الله الدرجه الجايه 100. الله يسعدك انت و استاذ سلمان ما قصرتو.»') : _T('«والله ما ارضى إلى بال100، وإن شاء الله الدرجه الجايه 100.»'), by: _T('من طلاب الدورة · اختبار 2 نوفمبر 2026') },
    { n: 92, f: 1, q: '89.8', v: '95', t: _T('«الحمدلله جبت ٩٢ وارتفعت درجتي ١٢ درجة عن اختباري الاول بمذاكرة ثلاث اسابيع بس، والله ابدا ما كنت متوقعة اجيب هالدرجة.»'), by: _T('من طالبات الدورة · اختبار 2 نوفمبر 2026') }];
  const resStrip = () => _T`<a class="rstrip" href="#results"><span class="rs-n" aria-hidden="true"><b>97</b><b>94</b><b>92</b></span><span class="rs-t"><b>نتائج طلابنا في اختبار القدرات</b><small>درجات حقيقية أرسلها لنا طلاب الدورة في نوفمبر</small></span><span class="rs-go">شوف النتائج ‹</span></a>`;
  function renderResults() {
    document.title = _T('نتائج طلابنا | Q-Guide');
    const card = r => `<li class="rc"><div class="rct"><button type="button" class="rim" data-full="/assets/results/r${r.n}-full.jpg" aria-label="${_T`صورة النتيجة من موقع قياس: الدرجة الكلية ${r.n}`}"><img src="/assets/results/r${r.n}.jpg" alt="" width="360" height="360"></button>
        <dl class="rsb"><div><dt>${_T('الكمي')}</dt><dd>${r.q}</dd></div><div><dt>${_T('اللفظي')}</dt><dd>${r.v}</dd></div></dl></div>
      <blockquote class="rq"><p>${r.t}</p></blockquote><p class="rby">${r.by}</p></li>`;
    app.innerHTML = topbar(_T`<span class="ttl">🏆 نتائج طلابنا</span><span class="sp"></span>`, _T`<a class="ib" href="#" title="الرئيسية">→</a>`) +
      _T`<main class="wrap resp">
        <div class="hero"><div><h1>نتائج طلابنا</h1><p>درجات حقيقية في اختبار القدرات (الإنجليزي) أرسلها لنا طلاب الدورة في نوفمبر 2026. اضغط أي صورة وتشوف صفحة النتيجة من موقع قياس.</p></div></div>
        <ul class="rcs">${RES().map(card).join('')}</ul>
        <p class="rnt">الكلام كلام الطلاب نفسهم، والنتائج تختلف من طالب لطالب حسب مستواه ومذاكرته.</p>
        ${isFree() ? _T`<div class="rcta"><button type="button" class="btn gold" data-sub>اشترك في الدورة <small>${subFrom()}</small></button><a class="btn ghost" href="#q1">جرّب القسم 1 مجاناً</a></div>` : ''}
        <dialog class="rlb" id="rlb"><form method="dialog"><button class="rlx" type="submit">إغلاق</button></form><img alt=""></dialog>
      </main>`;
    bindCtl(); bindSub(app);
    const d = $('#rlb'), im = d && d.querySelector('img');   // الضغط على حلقة الدرجة يفتح صورة صفحة النتيجة كاملة
    app.querySelectorAll('.rim').forEach(b => b.onclick = () => { if (!d || !d.showModal) { window.open(b.dataset.full, '_blank', 'noopener'); return; } im.src = b.dataset.full; im.alt = b.getAttribute('aria-label') || ''; d.showModal(); });
    if (d) d.onclick = e => { if (e.target === d) d.close(); };
    window.scrollTo({ top: 0 });
  }

  // ---------- 🗣 «وش وقّفك؟»: الزائر اللي ما كمّل اشتراكه نسأله عن السبب مرة (واختياري) ونرد عليه بما يفيده — والمالك يشوف الأسباب في «الزوار» ----------
  // المراحل: pay = ضغط «ادفع» وما كمّل · dlg = سكّر نافذة الاشتراك بدون ما يضغط شي · renew = اشتراكه انتهى وما جدّد (op: 'why' {stage, code, txt})
  const WHY_LS = 'qg_why', PAYTRY_LS = 'qg_paytry';
  const WHY = () => ({
    pay: [_T('وش اللي وقّفك عند الدفع؟'), [['otp', '📱', _T('ما وصلني رمز سلة')], ['err', '⚠️', _T('طلع لي خطأ')], ['method', '💳', _T('طريقة الدفع مو موجودة')], ['parent', '👨‍👩‍👦', _T('أحد ثاني بيدفع عني')], ['price', '💰', _T('السعر')], ['later', '⏰', _T('بأدفع بعدين')], ['other', '✍️', _T('سبب ثاني')]]],
    dlg: [_T('وش اللي مخليك متردد؟'), [['price', '💰', _T('السعر')], ['try', '🧪', _T('أبي أجرّب أكثر')], ['unsure', '🤔', _T('مو متأكد إنها تفيدني')], ['far', '📅', _T('اختباري بعيد')], ['parent', '👨‍👩‍👦', _T('لازم أكلّم أهلي')], ['other', '✍️', _T('سبب ثاني')]]],
    renew: [_T('ليش ما جددت اشتراكك؟'), [['done', '✅', _T('خلّصت اختباري')], ['price', '💰', _T('السعر')], ['later', '⏰', _T('بأجدد بعدين')], ['pay', '💳', _T('مشكلة في الدفع')], ['nohelp', '🤷', _T('ما استفدت كثير')], ['other', '✍️', _T('سبب ثاني')]]]
  });
  const payTried = () => { if (!isFree()) return; const t = lsGet(PAYTRY_LS, null) || {}; t.t = Date.now(); t.n = (t.n || 0) + 1; lsSet(PAYTRY_LS, t); };   // ضغط «ادفع»: لو رجع وما اشترك تذكّره الرئيسية
  const whyMark = k => { const w = lsGet(WHY_LS, {}); w[k] = Date.now(); lsSet(WHY_LS, w); };
  const subPrice = () => (sallaOn() && auth.salla.price) || (payOn() && auth.pay.price) || PRICE;
  const subFrom = () => (pkTwo() ? _T`من ${subPrice()} ريال` : _T`${subPrice()} ريال`);   // 📦 على الأزرار: أقل سعر (باقة «التدريب»)
  // الرد على كل سبب: كلام قصير صادق + أزرار تحل اللي وقّفه
  function whyReply(stage, code) {
    const price = subPrice(), pay = ['pay', stage === 'pay' ? _T('💳 جرّب الدفع مرة ثانية') : stage === 'renew' ? _T('↻ جدّد اشتراكك') : _T('💳 اشترك الحين')], wa = ['wa', _T('💬 كلّمنا على واتساب')];
    switch (code) {
      case 'otp': return { t: _T('سلة تطلب رقم جوالك مرة وحدة: اكتبه، ثم أدخل الرمز اللي يوصلك برسالة نصية، وبعدها يطلع لك زر الدفع. لو تأخر الرمز اطلب إرساله مرة ثانية بعد دقيقة، وإذا ما ضبط كلّمنا ونفعّل لك بتحويل بنكي.'), a: [pay, wa] };
      case 'err': return { t: _T('لو طلع لك «اختر شركة الشحن» فمعناه إنك ضغطت الدفع قبل ما تسجّل برقم جوالك في سلة: سجّل برقمك أول ثم اضغط الدفع. وأي خطأ ثاني صوّره وأرسله لنا على واتساب ونحلّه لك.'), a: [pay, wa] };
      case 'method': return { t: _T('صفحة الدفع فيها مدى و Apple Pay وفيزا وماستركارد و STC Pay والتحويل البنكي (يطلع لك المناسب لجهازك). تبي طريقة ثانية؟ كلّمنا على واتساب.'), a: [wa, pay] };
      case 'parent': return { t: sallaOn() ? _T('أرسل رابط الدفع لولي أمرك أو أي أحد بيدفع عنك: يدفع من جواله، واشتراكك يتفعّل على حسابك.') : _T('كلّمنا على واتساب ونرتّب الدفع مع ولي أمرك.'), a: sallaOn() ? [['share', _T('🔗 انسخ رابط الدفع')], wa] : [wa] };
      case 'price': { const F = pkList().find(x => x.k === 'full'), T = pkList()[0];   // 📦 باقتين: نذكر الاثنين بسعرهم ومدتهم (🏷 ووقت العرض: الأصلي ونهاية العرض)
        const offT = T.was ? _T` (بدل ${T.was}، عرض لفترة محدودة)` : '', offF = F && F.was ? _T` (بدل ${F.was})` : '';
        return { t: F && (T.free || F.free) ? _T`باقة «التدريب» ${price} ريال (${pkDur(1, T.free)})${offT}: 14 قسم كمي و14 نموذج لفظي بشروحاتها، و17 اختبار محاكي، ومرشدك الذكي. وباقة «التأسيس والتدريب» ${F.price} ريال (${pkDur(2, F.free)})${offF} ومعها دروس التأسيس. عندك سؤال عن السعر؟ كلّمنا.`
          : F ? _T`باقة «التدريب» ${price} ريال للشهر${offT}، يعني أقل من ${Math.floor(price / 30) + 1} ريال في اليوم: 14 قسم كمي و14 نموذج لفظي بشروحاتها، و17 اختبار محاكي، ومرشدك الذكي. وباقة «التأسيس والتدريب» ${F.price} ريال لشهرين${offF} ومعها دروس التأسيس. عندك سؤال عن السعر؟ كلّمنا.`
          : _T`الاشتراك ${price} ريال للشهر كامل، يعني أقل من ${Math.floor(price / 30) + 1} ريال في اليوم: 14 قسم كمي و14 نموذج لفظي بشروحاتها، و17 اختبار محاكي، ودروس التأسيس، ومرشدك الذكي. عندك سؤال عن السعر؟ كلّمنا.`, a: [pay, wa] }; }
      case 'later': return { t: _T('تمام 👌 حسابك المجاني يبقى شغّال، ووقت ما تبي تكمل اضغط «اشترك» من فوق.'), a: [] };
      case 'far': return { t: _T('خذ راحتك 👌 حسابك المجاني يبقى شغّال (القسم 1 والنموذج 1 والاختبار المحاكي 1). وأول ما يقرب اختبارك اشترك ونرتّب لك خطة مذاكرة على موعده.'), a: [] };
      case 'try': return { t: _T('خذ راحتك 👍 هذا المفتوح لك مجاناً:'), a: [['go:#q1', '📘 ' + SET_NAME('q1')], ['go:#v1', '📗 ' + SET_NAME('v1')], ['go:/test/', _T('🧪 الاختبار المحاكي 1')], ['go:#level', _T('🧭 تحديد المستوى')]] };
      case 'unsure': return { t: _T('ملف أسئلة Q-Guide مبني على الأسئلة اللي تتكرر في اختبار القدرات الإنجليزي، ومع كل سؤال شرحه المكتوب وبالفيديو، ومرشد ذكي يتابعك لين اختبارك. جرّب القسم 1 وشوف الشرح بنفسك، وأي سؤال كلّمنا.'), a: [['go:#q1', _T('📘 جرّب القسم 1')], wa] };
      case 'done': return { t: _T('مبروك، وبالتوفيق في نتيجتك 🎉 لو تعرف أحد يستعد للقدرات الإنجليزي أرسل له الموقع.'), a: [['ref', _T('🔗 انسخ رابط الموقع')]] };
      case 'pay': return { t: _T('كلّمنا على واتساب ونحلّها لك على طول، أو جرّب الدفع مرة ثانية.'), a: [wa, pay] };
      case 'nohelp': return { t: _T('يهمنا نعرف وش اللي نقص عليك عشان نحسّنه:'), a: [wa], txt: 1 };
      default: return { t: '', a: [wa], txt: 1 };
    }
  }
  // 🔗 رابط دفع يقدر يدفع منه غيره (ولي أمره): صفحة دفعه الخاصة في سلة لو متاحة (يتفعّل على حسابه لحاله)، وإلا رابط المنتج
  async function payShare(url, pkg) {
    const P1 = pkList().find(x => x.k === (pkg || pkSel())), P = P1 && P1.url ? P1 : pkList()[0];   // 📦 رابط الباقة اللي اختارها (لو لها رابط منتج)
    if (!url) { let r = null; try { r = auth.salla && auth.salla.link ? await api({ op: 'salla_go', session: auth.session, pkg: P.k, ua: navigator.userAgent.slice(0, 120) }) : null; } catch (e) {}
      url = r && r.ok && /^https:\/\/[^\s"'<>]+$/.test(r.url || '') ? r.url : ''; }
    const own = !!url; if (!url) url = P.url || (auth.salla && auth.salla.url) || ''; if (!url) return;
    if (window.QGT) { QGT.ev('subgo', 'رابط لولي الأمر'); QGT.flush(true); }
    if (own) { try { sessionStorage.setItem(SAL_SS, String(Date.now())); } catch (e) {} sallaHot(); }   // لو دفع الحين: يتفعّل هنا خلال ثواني
    const txt = P.free ? _T`رابط دفع باقة «${PKN(P.k)}» في Q-Guide (${P.price} ريال · ${pkDur(P.months, P.free)}) لحساب ${auth.display || auth.name || auth.email}:` : P.k === 'full' ? _T`رابط دفع باقة «التأسيس والتدريب» في Q-Guide (${P.price} ريال لشهرين) لحساب ${auth.display || auth.name || auth.email}:` : _T`رابط دفع اشتراك Q-Guide (${P.price} ريال للشهر) لحساب ${auth.display || auth.name || auth.email}:`;
    try { if (navigator.share && window.matchMedia && matchMedia('(pointer:coarse)').matches) { await navigator.share({ text: txt, url }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(txt + '\n' + url); toast(own ? _T('انسخ رابط الدفع ✓ أرسله له، وأول ما يدفع يتفعّل اشتراكك لحاله') : _T('انسخ رابط الدفع ✓ بعد ما يدفع اكتب رقم الطلب هنا')); } catch (e) { QGDlg.alert(url); }
  }
  // خانة الأسباب (تنحط في بطاقة الرئيسية، أو نافذة الدفع، أو الشريط اللي يطلع بعد إغلاق نافذة الاشتراك)
  function whyBox(stage, host, o) {
    const W = WHY()[stage]; if (!W || !host) return; o = o || {};
    host.innerHTML = `<div class="whyb"><p class="whyb-h">${W[0]}<small>${_T('جوابك يساعدنا نخدمك أحسن')}</small></p><div class="whyb-c" role="group" aria-label="${esc(W[0])}">${W[1].map(([k, ic, t]) => `<button type="button" class="whyc" data-c="${k}" aria-pressed="false"><span aria-hidden="true">${ic}</span>${t}</button>`).join('')}</div><div class="whyb-r" role="status" aria-live="polite"></div></div>`;
    const R = host.querySelector('.whyb-r');
    const send = (code, txt) => { whyMark(stage); try { api({ op: 'why', session: auth.session, stage, code, txt: txt || '' }).catch(() => {}); } catch (e) {} };
    host.querySelectorAll('.whyc').forEach(b => b.onclick = () => {
      host.querySelectorAll('.whyc').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      const code = b.dataset.c, rp = whyReply(stage, code), label = b.textContent.trim(); send(code);
      const waH = WA((stage === 'renew' || auth.ended ? _T('السلام عليكم، أبي أجدد اشتراكي في دورة Q-Guide') : _T('السلام عليكم، أبي أشترك في دورة Q-Guide')) + ' — ' + label + (auth.email ? _T('\nإيميلي في الموقع: ') + auth.email : ''));
      R.innerHTML = (rp.t ? `<p>${rp.t}</p>` : '') + (rp.txt ? `<form class="whyb-f"><textarea rows="2" maxlength="300" placeholder="${_T('اكتب لنا باختصار…')}" aria-label="${_T('ملاحظتك')}"></textarea><button type="submit" class="btn sm">${_T('إرسال')}</button></form>` : '')
        + (rp.a.length ? `<div class="whyb-a">${rp.a.map(([k, t], i) => k === 'wa' ? `<a class="btn sm${i ? ' ghost' : ''}" data-a="wa" href="${waH}" target="_blank" rel="noopener">${t}</a>` : /^go:/.test(k) ? `<a class="btn sm ghost" data-a="go" href="${k.slice(3)}">${t}</a>` : `<button type="button" class="btn sm${i ? ' ghost' : ' gold'}" data-a="${k}">${t}</button>`).join('')}</div>` : '');
      R.querySelectorAll('[data-a]').forEach(x => { const a = x.dataset.a;
        if (a === 'wa') x.addEventListener('click', () => { if (window.QGT) { QGT.ev('subgo', 'واتساب'); QGT.flush(true); } });
        else if (a === 'go') x.addEventListener('click', () => { if (o.onClose) o.onClose(); });
        else x.onclick = async () => {
          if (a === 'pay') { if (o.onPay) o.onPay(); else subDlg(); }
          else if (a === 'share') { x.disabled = true; await payShare(o.link ? o.link() : '', o.pkg); x.disabled = false; }
          else if (a === 'ref') { try { await navigator.clipboard.writeText('https://q-guide.online/'); toast(_T('انسخ رابط الموقع ✓')); } catch (e) { QGDlg.alert('https://q-guide.online/'); } } }; });
      const f = R.querySelector('.whyb-f'); if (f) { const ta = f.querySelector('textarea'); f.onsubmit = e => { e.preventDefault(); const v = ta.value.trim(); if (!v) return ta.focus(); send(code, v); f.outerHTML = `<p class="whyb-ok">${_T('✓ وصلت ملاحظتك، شكراً لك 🙏')}</p>`; }; if (!window.matchMedia || matchMedia('(pointer:fine)').matches) ta.focus({ preventScroll: true }); }
      if ((stage === 'pay' || stage === 'renew') && code !== 'done') whyPhone(R, stage);   // 📱 «تبينا نكلّمك واتساب؟» (اختياري)
      if (o.onPick) o.onPick(code);
    });
  }
  // 📱 تحت رد «وش وقّفك؟»: يكتب جواله (اختياري) ← op why_phone ← يطلع للمالك في «ما كمّلوا الدفع» ويوصله تنبيه
  function whyPhone(R, stage) {
    if (lsGet(WHY_LS, {}).ph) { R.insertAdjacentHTML('beforeend', `<p class="whyb-ok whyb-phok">${_T('✓ رقمك عندنا، بنكلّمك على واتساب قريب.')}</p>`); return; }
    const id = 'whyph' + Date.now().toString(36);
    R.insertAdjacentHTML('beforeend', `<form class="whyb-ph" novalidate><label for="${id}">${_T('تبينا نكلّمك على واتساب ونساعدك؟ اكتب رقمك')}</label><div class="whyb-pr"><input id="${id}" type="tel" inputmode="tel" dir="ltr" autocomplete="tel" maxlength="20" placeholder="05xxxxxxxx"><button type="submit" class="btn sm">${_T('أرسل رقمي')}</button></div><p class="whyb-pe" role="alert" hidden></p></form>`);
    const f = R.querySelector('.whyb-ph'), inp = f.querySelector('input'), btn = f.querySelector('button'), er = f.querySelector('.whyb-pe');
    f.onsubmit = async e => {
      e.preventDefault(); if (btn.disabled) return;
      const v = enDigits(inp.value).replace(/[\s()-]/g, '');
      if (!/^(\+?9665|009665|05|5)\d{8}$/.test(v)) { er.hidden = false; er.textContent = _T('اكتب رقم جوال صحيح، مثل 05xxxxxxxx'); inp.focus(); return; }
      btn.disabled = true; er.hidden = true;
      let r = null; try { r = await api({ op: 'why_phone', session: auth.session, phone: v, stage }); } catch (x) { r = null; }
      btn.disabled = false;
      if (r && r.ok) { const w = lsGet(WHY_LS, {}); w.ph = Date.now(); lsSet(WHY_LS, w); f.outerHTML = `<p class="whyb-ok whyb-phok">${_T('✓ وصلنا رقمك، بنكلّمك على واتساب قريب.')}</p>`; return; }
      er.hidden = false; er.textContent = (r && r.msg) || _T('تعذّر الاتصال بالخادم. تأكد من الإنترنت وحاول مرة أخرى.');
    };
  }
  // 🔓 الرئيسية: ضغط «ادفع» وما اكتمل اشتراكه → بطاقة ترجّعه للدفع وتسأله وش وقّفه (تختفي لو جاوب أو سكّرها، وترجع لو ضغط «ادفع» مرة ثانية)
  function payNudge() {
    if (!isFree() || !(sallaOn() || payOn()) || payPending()) return '';
    const t = lsGet(PAYTRY_LS, null), w = lsGet(WHY_LS, {}); if (!t || !t.t) return '';
    const age = Date.now() - t.t; if (age < 3 * 60e3 || age > 21 * 864e5 || (w.pay || 0) >= t.t || (w.payx || 0) >= t.t) return '';
    return _T`<section class="pnd" id="pnd" aria-label="إكمال الاشتراك"><button type="button" class="pnd-x" aria-label="إخفاء">✕</button>
      <div class="pnd-m"><span class="pnd-i" aria-hidden="true">🔓</span><div class="pnd-t"><b>باقي لك خطوة وحدة وتنفتح لك الدورة</b><span>فتحت صفحة الدفع وما اكتمل اشتراكك. كمّل الدفع، أو قل لنا وش وقّفك ونساعدك.</span></div><button type="button" class="btn gold" id="pndgo">💳 كمّل الدفع</button></div>
      <div id="pndw"></div></section>`;
  }
  function payNudgeBind() {
    const s = $('#pnd'); if (!s) return;
    s.querySelector('.pnd-x').onclick = () => { whyMark('payx'); s.remove(); };
    s.querySelector('#pndgo').onclick = () => subDlg();
    whyBox('pay', s.querySelector('#pndw'), { onPay: () => subDlg() });
  }
  // سكّر نافذة الاشتراك بدون ما يضغط شي: شريط صغير تحت يسأله (مرة كل 3 أيام · من ثاني مرة يفتحها، أو من أول مرة لو جاء من زر «اشترك الآن» أو اشتراكه منتهي)
  function whyDlgMaybe(join) {
    try {
      if (!isFree()) return; const w = lsGet(WHY_LS, {}); w.n = (w.n || 0) + 1; lsSet(WHY_LS, w);
      const stage = auth.ended ? 'renew' : 'dlg', t = lsGet(PAYTRY_LS, null);
      if (w.n < (join || auth.ended ? 1 : 2) || Date.now() - Math.max(w[stage] || 0, w[stage + 'x'] || 0) < 3 * 864e5) return;
      if (t && t.t && Date.now() - t.t < 30 * 60e3) return;   // توه ضغط «ادفع»: بطاقة الرئيسية تسأله
      whySheet(stage);
    } catch (e) { CERR('why: ' + (e && e.message)); }
  }
  function whySheet(stage) {
    document.querySelectorAll('.whys').forEach(x => x.remove());
    const s = document.createElement('div'); s.className = 'whys'; s.setAttribute('role', 'dialog'); s.setAttribute('aria-label', _T('سؤال سريع')); s.dir = EN ? 'ltr' : 'rtl';
    s.innerHTML = `<button type="button" class="whys-x" aria-label="${_T('إغلاق')}">✕</button><div class="whys-b"></div>`;
    document.body.appendChild(s); requestAnimationFrame(() => s.classList.add('in'));
    const close = x => { if (x) whyMark(stage + 'x'); s.remove(); window.removeEventListener('hashchange', onH); document.removeEventListener('keydown', onK); };
    const onH = () => close(), onK = e => { if (e.key === 'Escape') close(1); };
    window.addEventListener('hashchange', onH); document.addEventListener('keydown', onK);
    s.querySelector('.whys-x').onclick = () => close(1);
    whyBox(stage, s.querySelector('.whys-b'), { onPay: () => { close(); subDlg(); }, onClose: () => close() });
  }

  // ---------- routing ----------
  function route() {
    auth = lsGet(LS.auth, null);
    if (auth && auth.exp && auth.exp < Date.now()) { auth = null; lsDel(LS.auth); }
    if (!auth) { if (window.QGAI) QGAI.fab(false); tabbar(null); const jm = /^#join(?:-(train|full))?$/.exec(location.hash); if (jm) { try { sessionStorage.setItem('qg_join', jm[1] || '1'); } catch (e) {} } return renderLogin(); }
    progOwn(); if (Object.keys(PSY.dirty).length) progPushSoon(500);   // 💾 تقدّم هذا الحساب (مو حساب ثاني على نفس المتصفح) · واللي تغيّر ينرفع مع الانتقال
    document.body.classList.remove('rec-on'); document.querySelectorAll('.confetti').forEach(c => c.remove()); if (window.__stKey) { document.removeEventListener('keydown', window.__stKey); window.__stKey = null; }
    if (window.__stPen) { try { window.__stPen.destroy(); } catch (e) {} window.__stPen = null; }
    ['__stSay', '__stView'].forEach(k => { if (window[k]) { try { window[k].destroy(); } catch (e) {} window[k] = null; } });   // 🎙️ شريط السكربت / شاشة التسجيل
    heartbeat(); refSend(); vidStop(); CM = null; document.onkeydown = null; if (LV && LV.tm) { clearInterval(LV.tm); LV.tm = 0; }
    document.querySelectorAll('body > .modal').forEach(m => m.remove());   // النوافذ (بطاقة الطالب…) تتسكّر مع الانتقال لصفحة ثانية
    if (skillsT) { clearTimeout(skillsT); skillsT = 0; skillsPush(); }   // ادفع سجل المهارات قبل الانتقال
    let h = location.hash.replace('#', ''), joinDlg = false, joinPk = '', upNm = null;
    // 🛒 #join (زر «اشترك» في صفحة الموقع الرئيسية): الزائر تنفتح له نافذة الاشتراك · المشترك يروح لملفه (التجديد) · المشرف للرئيسية — #join-full / #join-train = الباقة اللي ضغطها هناك
    const jn = /^join(?:-(train|full))?$/.exec(h), js = (() => { try { return sessionStorage.getItem('qg_join'); } catch (e) { return ''; } })();
    if (jn || js) { try { sessionStorage.removeItem('qg_join'); } catch (e) {}
      joinPk = (jn && jn[1]) || (js === 'train' || js === 'full' ? js : '');
      if (isSub()) { history.replaceState(null, '', location.pathname + '#me'); h = 'me'; }
      else { history.replaceState(null, '', location.pathname); h = ''; joinDlg = isFree(); } }
    // 📦 باقته «التدريب» وفتح شي من التأسيس (درس، اختبار درس، مذكرة تأسيس): الرئيسية + نافذة الترقية لباقة «التأسيس والتدريب»
    if (noFound() && foundRoute(h)) { upNm = lockName(h) || _T('التأسيس'); history.replaceState(null, '', location.pathname); h = ''; }
    if (h === 'qall' || h === 'vall' || (!RULES_ON && /^rules(-v)?(\/|$)/.test(h))) { history.replaceState(null, '', location.pathname); return route(); }   // 🗑 الاختبار الشامل وملخص القوانين/القواعد انشالوا: الروابط القديمة ترجع للرئيسية
    if (!salOn() && /^(sharh-salman(\/[ft])?|watch-(q|v|ss|sf)\d{1,2})$/.test(h)) { history.replaceState(null, '', location.pathname + '#sharh'); h = 'sharh'; }   // 🙈 v137: صفحة سلمان ومقاطعه للمشترك والمالك بس (الزائر والمشرف → المدرسين)
    if (EN) { const adm = /^(admin|studio|cards)/.test(h), H = document.documentElement;   // 🌐 صفحات المشرفين تبقى عربي (يمين ← يسار) حتى لو الواجهة إنجليزي
      H.dir = adm ? 'rtl' : 'ltr'; H.lang = adm ? 'ar' : 'en'; H.classList.toggle('l-en', !adm); H.classList.toggle('l-ar', adm); }
    document.body.classList.toggle('adm-on', auth.role === 'admin' && /^(admin(-|$)|studio$)/.test(h));   // 👑 لوحة الإدارة: صفحة أعرض وقائمة جانبية
    if (h !== 'arena' && !/^duel-/.test(h)) arLeave();
    if (window.QGAI) QGAI.fab(helpOn(isFree() && !freeRoute(h) ? '' : h));   // 🎓 الزر العائم «مرشدك الأكاديمي»
    tabbar(isFree() && !freeRoute(h) ? '' : h);   // 📱 شريط التنقل تحت (الجوال)
    if (isFree() && !freeRoute(h)) { const nm = lockName(h), fd = foundRoute(h); if (h !== 'sub' && window.QGT) QGT.ev('lock', nm || h); history.replaceState(null, '', location.pathname); renderHome(); return subDlg(nm, h === 'sub' ? _T('الاختبارات المحاكية') : '', 0, fd ? 'full' : '', fd); }   // 🔒 للمشتركين (شي من التأسيس: على باقة «التأسيس والتدريب»)
    if (isFree() && window.QGT) QGT.page(h === '' ? 'home' : /^duel-/.test(h) ? 'duel' : h.replace(/@\d+$/, ''));   // 👀 وش فتح الزائر
    if (h === 'paid') return renderPaid();
    if (h === 'arena') return renderArena();
    if (/^duel-[A-Za-z0-9]{6}$/.test(h)) return renderArena(h.slice(5).toUpperCase());
    if (h === 'board-arena') return renderBoard('arena');
    if (/^[qv]\d+$/.test(h)) return renderPlayer(h);
    if (/^[qv]\d+@\d+$/.test(h)) { const [sid, si] = h.split('@'); return renderPlayer(sid, +si); }
    if (h === 'notes') return renderNotes();
    if (h === 'badges') return renderBadges();
    if (h === 'level') return renderLevel();
    if (/^rules(-v)?(\/[a-z-]+)?$/.test(h)) return renderRules(/^rules-v/.test(h) ? 'v' : 'q', (h.split('/')[1] || ''));   // #rules/circles = افتح على موضوع
    if (h === 'find') return renderFind();
    if (h === 'cards') { if (auth.role === 'admin') return renderCards(); location.hash = ''; return; }
    if (/^wb-[qv]s?$/.test(h)) return renderWorkbook(h[3], h.length === 5);
    if (/^wb-vas?$/.test(h)) return renderWorkbook('va', h === 'wb-vas');   // 🌐 v116: مذكرة اللفظي المترجمة (عربي + إنجليزي) والمحلولة منها
    if (/^wb-t[qv](@\d{1,3})?$/.test(h)) return renderWorkbook(h.slice(3, 5), false, +(h.split('@')[1] || 0));   // 🧱 مذكرات التأسيس (قواعد الكمي/اللفظي)
    if (/^watch-([qv]|af|at|sf|ss|ts|tf|tb|tq|tm)(\d{1,2}|-rules)$/.test(h)) return renderWatch(h.slice(6));   // -rules = رابط مقطع القواعد القديم (انشال) → صفحة المدرسين · af/at = تأسيس وتدريب عبدالله الشمراني · ss/sf = تأسيس سلمان الفرج (مهارات الوحدة 0 + الدروس)
    if (/^fq-[1-4]$/.test(h)) return renderFq(+h.slice(3));   // 📝 اختبار درس التأسيس
    if (h === 'advisor') return renderAdvisor();   // 🎓 مرشدك الأكاديمي
    if (h === 'me') return renderProfile();   // 👤 ملفي
    if (h === 'invite') return renderInvite();   // 🎁 ادعُ صديقك
    if (h === 'sharh') return renderSharh();
    if (h === 'results') return renderResults();   // 🏆 نتائج طلابنا
    const tm = /^sharh-(salman|abdullah|talal)(?:\/([ft]))?$/.exec(h); if (tm) return renderTeach(tm[1], tm[2]);   // 👨‍🏫 صفحة المدرس: /f التأسيس · /t التدريب
    if (h === 'board' || h === 'board-week' || h === 'board-month' || h === 'board-exam') return renderBoard(h === 'board-exam' ? 'exam' : 'week');   // 🏆 الافتراضي: هذا الأسبوع
    if (/^board-set-[qv]\d{1,2}$/.test(h)) return renderBoard('set:' + h.slice(10));
    if (h === 'plan') return renderPlan();
    if (/^t-[a-z-]+$/.test(h)) return renderPlayer(h);
    if (h === 'skills') return renderSkills();
    if (/^vocab(-v\d{1,2})?$/.test(h)) return renderVocab(h.length > 5 ? h.slice(6) : '');
    if (h === 'words') return renderWords();   // 📚 كلماتي
    if (h === 'words-go' || h === 'words-more') return renderWordsGo(h === 'words-more');
    if (h === 'words-test') return renderWordsTest();
    if (h === 'words-challenge') return renderWordsCh();   // ⏱ تحدي الدقيقة
    if (h === 'words-week') return renderWordsWeek();   // 🧪 اختبار الأسبوع
    if (/^words-les-(ss|sf|ts|tf)\d{1,2}$/.test(h)) return renderWordsLes(h);   // 📚 اختبار كلمات درس تأسيس الكمي
    if (h === 'studio-view') { if (auth.role === 'admin') return renderStView(); location.hash = ''; return; }
    if (h === 'studio' || /^studio-[qvcrf]-\d{1,3}$/.test(h)) { if (auth.role === 'admin') return h === 'studio' ? renderStudio() : renderRec(h[7], +h.slice(9)); location.hash = ''; return; }
    if (/^admin-report\//.test(h)) { if (auth.role === 'admin') return renderReport(decodeURIComponent(h.slice(13))); location.hash = ''; return; }   // 📊 التقرير الشامل (المالك)
    if (h === 'admin-adv') { history.replaceState(null, '', location.pathname + (auth.role === 'admin' ? '#admin-home' : '')); return route(); }   // 🗑 المرشدين الأكاديميين انشالوا (المرشد صار المساعد الذكي): الرابط القديم يرجع للوحة
    if (h === 'my-vids') { if (auth.role === 'admin' && auth.teach) return renderMyVids(); location.hash = ''; return; }   // 🎬 المدرس يرفع مقاطعه
    if (h === 'admin-explain' || /^admin-explain\//.test(h)) { if (auth.role === 'admin') return renderExplain(h.slice(14)); location.hash = ''; return; }   // 📚 الشروحات (المالك، والمشرفين للقراءة من v134): شرح المذكرات وتأسيس اللفظي وعرض تأسيس الكمي
    if (/^admin(-(home|staff|members|subs|pay|unpaid|vids|settings|regs|free|ai|find|eng))?$/.test(h)) { if (auth.role !== 'admin') { location.hash = ''; return; }
      const R = { admin: renderAdmin, 'admin-home': renderAdmHome, 'admin-eng': renderEngAdmin, 'admin-staff': renderStaff, 'admin-free': renderFreeUsers, 'admin-ai': renderAiAdmin, 'admin-find': renderFindLog, 'admin-subs': renderSubs, 'admin-pay': renderPay, 'admin-unpaid': renderUnpaid, 'admin-vids': renderVids, 'admin-settings': renderSettings, 'admin-regs': renderRegs, 'admin-members': renderMembers };
      return R[h](); }
    renderHome(); if (joinDlg) subDlg('', _T('صفحة الموقع'), 0, joinPk); else if (upNm != null) upDlg(upNm);
  }
  window.addEventListener('hashchange', () => { document.querySelectorAll('.subdlg').forEach(x => (x._qgClose ? x._qgClose() : x.remove())); route(); });   // نافذة الاشتراك المفتوحة تتسكّر مع الانتقال (والمسار يفتحها من جديد لو الصفحة مقفلة)

  // 📱 شريط التنقل تحت في الجوال (الصفحات الرئيسية بس، مو داخل حل الأسئلة ولا الساحة ولا الإدارة): الرئيسية · الشرح · مرشدي · الساحة · ملفي
  //    زر «مرشدي» في النص: المشترك يفتح صفحة مرشده (#advisor)، والزائر يفتح محادثة المرشد. الزر العائم ينخفي في الجوال لما الشريط موجود.
  const TB_ON = h => h === '' || /^(sharh(-(salman|abdullah|talal)(\/[ft])?)?|advisor|me|invite|skills|plan|notes|badges|words)$/.test(h) || /^board/.test(h) || /^vocab/.test(h);
  function tabbar(h) { try { tabbar0(h); } catch (e) { CERR('tabbar: ' + (e && e.message)); } }
  function tabbar0(h) {
    let el = document.querySelector('.tbar'); const on = !!auth && h != null && TB_ON(h);
    document.documentElement.classList.toggle('tb-on', on);
    if (!on) { if (el) el.remove(); return; }
    const cur = h === '' ? 'home' : /^sharh/.test(h) ? 'sharh' : h === 'advisor' ? 'adv' : h === 'me' || h === 'invite' ? 'me' : '';
    const it = (k, href, ic, t) => `<a class="tb${cur === k ? ' on' : ''}" href="${href}"${cur === k ? ' aria-current="page"' : ''}><span class="tbi" aria-hidden="true">${ic}</span><span class="tbl">${t}</span></a>`;
    if (!el) { el = document.createElement('nav'); el.className = 'tbar'; document.body.appendChild(el); }
    el.setAttribute('dir', EN ? 'ltr' : 'rtl'); el.setAttribute('aria-label', _T('التنقل الرئيسي'));
    el.innerHTML = it('home', '#', '🏠', _T('الرئيسية')) + it('sharh', '#sharh', '🎬', _T('الدروس'))
      + `<button type="button" class="tb mid${cur === 'adv' ? ' on' : ''}" id="tbadv"${cur === 'adv' ? ' aria-current="page"' : ''}><span class="tbi" aria-hidden="true">✦</span><span class="tbl">${_T('مرشدي')}</span></button>`
      + it('arena', '#arena', '⚔️', _T('الساحة')) + it('me', '#me', '👤', _T('ملفي'));
    el.querySelector('#tbadv').onclick = () => { if (isFree()) { if (window.QGAI) QGAI.help(); } else location.hash = 'advisor'; };
  }
  // رمز الدخول القادم من وضع إعادة التوجيه (#gsi=...) — التطبيق المضاف للشاشة الرئيسية (standalone) يدخل بهذا الوضع.
  // رابط الرجوع واحد: <API>/gsi ولازم يكون مسجّل في Google Cloud (OAuth client → Authorized redirect URIs)، وإلا يطلع للطالب redirect_uri_mismatch.
  // Google يرجّعه دايماً لـ /p/؛ صفحة الاختبارات المحاكية تحفظ qg_gsi_to قبل الدخول فنرجّعه لها بعده (gsiBack)
  function gsiBack() { const v = lsGet('qg_gsi_to', null); lsDel('qg_gsi_to'); return v && v.to === '/test/' && Date.now() - (v.t || 0) < 20 * 60e3 ? '/test/' : ''; }
  function gsiFromHash() {
    const m = location.hash.match(/[#&]gsi=([^&]+)/); if (!m) { if (/gsierr=1/.test(location.hash)) { history.replaceState(null, '', location.pathname); renderLogin(_T('تعذّر إكمال تسجيل الدخول، حاول مرة أخرى.')); return true; } return false; }
    const cred = decodeURIComponent(m[1]), back = gsiBack(); history.replaceState(null, '', location.pathname);   // نقرأ الحفظ قبل renderLogin (اللي يمسحه)
    renderLogin(); onCredential({ credential: cred, back }); return true;
  }
  // ---------- login ----------
  function renderLogin(err, good) {
    document.title = _T('تسجيل الدخول | Q-Guide'); tabbar(null); document.body.classList.remove('adm-on');
    if (!err && window.QGT && QGT.hit) QGT.hit('login', QGT.src0());   // 👣 وصل صفحة الدخول (عدّاد مجهول، مرة في اليوم)
    const mem = /[?&]m=1(&|$)/.test(location.search);   // جا من «دخول المشتركين» في الصفحة الرئيسية: صفحة دخول للمشترك بدون «جرّب مجاناً»
    if (!emSt) { emSt = emSaved(); if (!emSt && /[?&]em=1(&|$)/.test(location.search)) emSt = { step: 'ask', e: '' }; }   // ✉️ رجع من تطبيق الإيميل · جا من «الدخول بالإيميل» في صفحة الاختبارات
    app.innerHTML = _T`<div class="login"><div class="card">${QGL.btn('lng lgl')}
      <img src="/assets/logo.png" alt="Q-Guide">
      <h1>${mem ? _T('دخول المشتركين') : _T('منصة تدريب Q-Guide')}</h1>
      <p class="sub">${mem ? _T('سجّل بنفس الإيميل اللي اشتركت فيه، وتنفتح لك الدورة كاملة.') : _T('أسئلة القدرات الإنجليزي — الكمي واللفظي — مع الشرح')}</p>
      <div class="gbtn" id="gbtn"><div class="spin"></div></div>
      <div class="lg-or" aria-hidden="true"><span>أو</span></div>
      <div class="emw" id="emw"></div>
      ${err ? `<div class="${good ? 'okm' : 'err'}">${err}</div>` : ''}
      ${mem ? '' : _T('<div class="lg-free"><b>جرّب مجاناً بدون اشتراك</b><ul><li>القسم 1 كمي</li><li>النموذج 1 لفظي</li><li>الاختبار المحاكي 1</li><li>تحديد المستوى</li><li>الساحة 1v1</li></ul></div>')}
      <p class="note">${mem ? '' : _T('مشترك في الدورة؟ سجّل بنفس الإيميل اللي اشتركت فيه وتنفتح لك الدورة كاملة.<br>')}الحساب يعمل على <b>جهاز واحد</b> في الوقت نفسه.</p>
      ${mem ? _T('<p class="note" style="margin-top:6px"><a href="/p/">مو مشترك؟ جرّب مجاناً</a></p>') : ''}
      <p class="note" style="margin-top:10px"><a class="btn sm ghost" style="gap:6px" href="https://wa.me/966508003683?text=${encodeURIComponent(_T('السلام عليكم، أحتاج مساعدة في الدخول لمنصة Q-Guide'))}" target="_blank" rel="noopener">💬 دعم فني عبر واتساب</a></p>
      <p class="note" style="margin-top:8px"><a href="/privacy/">سياسة الخصوصية</a> · <a href="/terms/">الشروط</a></p>
    </div></div>`;
    mountGoogle(); emPaint();
  }
  // ✉️ الدخول بالإيميل: يكتب إيميله ← يوصله رمز من 6 أرقام ← يكتبه ويدخل (API: em_code / em_login، نفس جلسة Google)
  const EM_SS = 'qg_em', EMV_RE = /^[a-z0-9._%+'-]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,24}$/;
  const EM_FIX = { 'gmail.con': 'gmail.com', 'gmail.co': 'gmail.com', 'gmail.cm': 'gmail.com', 'gmail.om': 'gmail.com', 'gmial.com': 'gmail.com', 'gamil.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gmaill.com': 'gmail.com', 'gmal.com': 'gmail.com', 'hotmail.con': 'hotmail.com', 'hotmail.co': 'hotmail.com', 'hotmial.com': 'hotmail.com', 'hotmai.com': 'hotmail.com', 'outlook.con': 'outlook.com', 'outlok.com': 'outlook.com', 'icloud.con': 'icloud.com', 'iclod.com': 'icloud.com', 'yahoo.con': 'yahoo.com', 'yaho.com': 'yahoo.com' };
  const EM_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m4 7.5 8 6 8-6"/></svg>';
  let emSt = null, emTimer = 0, emBusy = false;
  const emClean = v => String(v || '').replace(/[\s‎‏‪-‮]/g, '').replace(/＠/g, '@').toLowerCase();
  const emDigits = v => String(v || '').replace(/[٠-٩]/g, d => d.charCodeAt(0) - 1632).replace(/[۰-۹]/g, d => d.charCodeAt(0) - 1776).replace(/\D/g, '');
  function emSaved() { try { const v = JSON.parse(sessionStorage.getItem(EM_SS) || 'null'); return v && v.step === 'code' && v.e && Date.now() - v.at < 10 * 60e3 ? v : null; } catch (e) { return null; } }
  function emSave() { try { if (emSt && emSt.step === 'code') sessionStorage.setItem(EM_SS, JSON.stringify(emSt)); else sessionStorage.removeItem(EM_SS); } catch (e) {} }
  function emBack() { const v = lsGet('qg_em_to', null); lsDel('qg_em_to'); return v && v.to === '/test/' && Date.now() - (v.t || 0) < 30 * 60e3 ? '/test/' : ''; }   // جا من صفحة الاختبارات المحاكية
  function emHint(html, kind) { const h = $('#emh'); if (h) { h.className = 'emh' + (kind ? ' ' + kind : ''); h.innerHTML = html || ''; } }
  function emPaint() {
    const w = $('#emw'); if (!w) return; clearInterval(emTimer);
    const st = emSt || { step: 'btn' };
    if (st.step === 'btn') {
      w.innerHTML = `<button type="button" class="embtn" id="emgo">${EM_SVG}<span>${_T('الدخول بالإيميل')}</span></button>`;
      $('#emgo').onclick = () => { emSt = { step: 'ask', e: '' }; emPaint(); const i = $('#emi'); if (i) i.focus(); };
      return;
    }
    if (st.step === 'ask') {
      w.innerHTML = `<form class="emf" id="emf" novalidate>
        <label class="eml" for="emi">${_T('إيميلك')}</label>
        <input class="emin" id="emi" type="email" dir="ltr" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" placeholder="name@example.com" value="${esc(st.e || '')}">
        <div class="emh" id="emh" role="status" aria-live="polite"></div>
        <button class="btn emsub" id="emsend" type="submit">${_T('أرسل رمز الدخول')}</button>
        <p class="emn">${_T('يوصلك رمز من 6 أرقام على إيميلك، تكتبه هنا وتدخل.')}</p>
        <div class="emrow c"><button type="button" class="emback" id="emx">${_T('رجوع')}</button></div>
      </form>`;
      const inp = $('#emi');
      inp.oninput = () => { st.asked = ''; emHint(''); };
      $('#emx').onclick = () => { emSt = null; emSave(); emPaint(); };
      $('#emf').onsubmit = ev => {
        ev.preventDefault(); if (emBusy) return;
        const e = emClean(inp.value); inp.value = e; st.e = e;
        if (!EMV_RE.test(e) || /\.\.|^\.|\.@/.test(e)) { emHint(_T('اكتب إيميلك كامل، مثل: name@gmail.com'), 'bad'); inp.focus(); return; }
        const dom = e.split('@')[1], fix = EM_FIX[dom];
        if (fix && st.asked !== e) {   // غلطة إملائية شائعة في الدومين: نسأله مرة وحدة
          st.asked = e; const ok = e.split('@')[0] + '@' + fix;
          emHint(_T`قصدك <b dir="ltr">${esc(ok)}</b>؟` + ` <button type="button" class="emlink" id="emfix">${_T('إيه، صحّحه')}</button>`, 'warn');
          $('#emfix').onclick = () => { inp.value = ok; st.e = ok; emSend(ok); };
          return;
        }
        emSend(e);
      };
      return;
    }
    // st.step === 'code'
    w.innerHTML = `<form class="emf" id="emf" novalidate>
      <p class="emto">${_T('أرسلنا رمز الدخول إلى')}<br><b dir="ltr">${esc(st.e)}</b></p>
      <input class="emin emcode" id="emc" type="text" dir="ltr" inputmode="numeric" autocomplete="one-time-code" maxlength="12" placeholder="000000" aria-label="${_T('رمز الدخول')}">
      <div class="emh" id="emh" role="status" aria-live="polite"></div>
      <button class="btn emsub" id="emok" type="submit">${_T('دخول')}</button>
      <p class="emn">${_T('ما لقيته؟ شيّك على الرسائل غير المرغوبة (Spam). الرمز صالح 10 دقائق.')}</p>
      <div class="emrow"><button type="button" class="emback" id="emre"></button><button type="button" class="emback" id="emch">${_T('تغيير الإيميل')}</button></div>
    </form>`;
    const c = $('#emc'), re = $('#emre');
    c.oninput = () => { const v = emDigits(c.value).slice(0, 6); if (c.value !== v) c.value = v; emHint(''); if (v.length === 6) emVerify(v); };
    $('#emf').onsubmit = ev => { ev.preventDefault(); const v = emDigits(c.value); if (v.length !== 6) { emHint(_T('اكتب الرمز (6 أرقام).'), 'bad'); c.focus(); return; } emVerify(v); };
    $('#emch').onclick = () => { emSt = { step: 'ask', e: st.e }; emSave(); emPaint(); const i = $('#emi'); if (i) { i.focus(); i.select(); } };
    re.onclick = () => { if (!re.disabled) emSend(st.e, 1); };
    const tick = () => {
      if (!document.body.contains(re)) return clearInterval(emTimer);
      const left = Math.ceil((st.at + (st.wait || 60) * 1000 - Date.now()) / 1000);
      re.disabled = left > 0;
      re.textContent = left > 0 ? _T`إرسال رمز جديد بعد ${Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0')}` : _T('أرسل رمز جديد');
      if (left <= 0) clearInterval(emTimer);
    };
    tick(); emTimer = setInterval(tick, 1000);
    if (st.note) { emHint(st.note, 'ok'); st.note = ''; }
    setTimeout(() => { try { c.focus(); } catch (e) {} }, 30);
  }
  async function emSend(e, again) {
    if (emBusy) return; emBusy = true;
    const b = again ? $('#emre') : $('#emsend'); if (b) { b.disabled = true; if (!again) b.textContent = _T('جارٍ الإرسال…'); }
    let r = null; try { r = await api({ op: 'em_code', email: e, lang: EN ? 'en' : 'ar' }); } catch (x) {}
    emBusy = false;
    if (r && r.ok) { emSt = { step: 'code', e, at: Date.now(), wait: r.wait || 60, note: again ? _T('أرسلنا رمز جديد. استخدم آخر رمز وصلك.') : '' }; emSave(); return emPaint(); }
    if (r && r.error === 'wait' && emSt && (emSt.e === e || again)) { emSt = { step: 'code', e, at: Date.now() - (60 - (r.wait || 60)) * 1000, wait: 60, note: again ? '' : _T('أرسلنا لك رمز قبل شوي، استخدمه.') }; emSave(); return emPaint(); }
    if (b) { b.disabled = false; if (!again) b.textContent = _T('أرسل رمز الدخول'); }
    emHint(esc(r ? r.msg || _T('ما قدرنا نرسل الرمز الحين، حاول بعد شوي.') : _T('تعذّر الاتصال بالخادم. تأكد من الإنترنت وحاول مرة أخرى.')), 'bad');
  }
  async function emVerify(code) {
    if (emBusy || !emSt) return; emBusy = true;
    const ok = $('#emok'), c = $('#emc'); if (ok) { ok.disabled = true; ok.textContent = _T('جارٍ الدخول…'); }
    let r = null; try { r = await api({ op: 'em_login', email: emSt.e, code, ua: navigator.userAgent.slice(0, 120) }); } catch (x) {}
    emBusy = false;
    if (r && r.ok) { emSt = null; emSave(); return loginOk(r, emBack()); }
    if (ok) { ok.disabled = false; ok.textContent = _T('دخول'); }
    if (!r) return emHint(_T('تعذّر الاتصال بالخادم. تأكد من الإنترنت وحاول مرة أخرى.'), 'bad');
    if (['wrong', 'bad_code', 'expired', 'tries', 'busy'].indexOf(r.error) >= 0) {
      emHint(esc(r.msg || _T('الرمز غلط، تأكد منه وحاول مرة ثانية.')), 'bad');
      if (c) { c.select(); c.focus(); }
      if (r.error === 'expired' || r.error === 'tries') { const re = $('#emre'); if (re) { clearInterval(emTimer); re.disabled = false; re.textContent = _T('أرسل رمز جديد'); } }
      return;
    }
    emSt = null; emSave();   // مشكلة في الحساب نفسه (موقوف…): نفس رسالة الدخول بـ Google
    renderLogin(esc(r.msg || _T('تعذّر تسجيل الدخول.')) + _T('<br><a href="https://wa.me/966508003683" target="_blank" rel="noopener">تواصل معنا على واتساب 0508003683</a>'));
  }
  let gTries = 0;
  function mountGoogle() {
    const host = $('#gbtn'); if (!host) return;
    if (!(window.google && google.accounts && google.accounts.id)) { if (gTries++ < 60) return setTimeout(mountGoogle, 150); host.innerHTML = _T('<span style="color:var(--bad)">تعذّر تحميل تسجيل الدخول، حدّث الصفحة.</span>'); return; }
    try {
      if (window.QG.GSI_REDIRECT) lsDel('qg_gsi_to');   // الدخول من هنا نفسها: بعد الرجوع من Google يبقى في /p/
      google.accounts.id.initialize(Object.assign({ client_id: window.QG.CLIENT_ID, callback: onCredential, auto_select: false, itp_support: true }, window.QG.GSI_REDIRECT ? { ux_mode: 'redirect', login_uri: window.QG.API.replace(/\/$/, '') + '/gsi' } : { ux_mode: 'popup' }));
      host.innerHTML = '';
      google.accounts.id.renderButton(host, { theme: 'filled_blue', size: 'large', shape: 'pill', text: 'signin_with', locale: EN ? 'en' : 'ar', width: 280 });
    } catch (e) { host.innerHTML = '<span style="color:var(--bad)">' + esc(e.message) + '</span>'; }
  }
  const authFrom = r => ({ name: r.name, email: r.email, phone: r.phone || '', key: r.key, exp: r.exp, session: r.session, gender: r.gender || '', role: r.role || 'student', staff: r.staff || '', files: r.files || null, member: r.member || '', display: r.display || r.name, avatar: r.avatar || '', sub: r.sub || '', yt: r.yt || null, vids: r.vids || [], ended: r.ended ? 1 : 0, pay: r.pay || null, salla: r.salla || null, renew: r.renew || null, teach: r.teach || '', plan: r.plan || '', pkg: r.pkg || '', fu: r.fu || 0, inv: r.inv || null, ref: r.ref || 0, rg: r.rg || 0 });   // 🎁 inv = صديق دعاه (زائر) · ref = أيام «ادعُ صديقك» (0 = موقّف) · rg = أيام هدية انضافت له الحين
  async function onCredential(resp) {
    const host = $('#gbtn'); if (host) host.innerHTML = _T('<div class="spin"></div><span style="margin-inline-start:10px;color:var(--mut)">جارٍ تسجيل الدخول…</span>');
    try {
      const r = await api({ op: 'login', idToken: resp.credential, ua: navigator.userAgent.slice(0, 120) });
      if (!r.ok) {
        const msg = r.msg || (r.error === 'not_member' ? _T('هذا الحساب غير مسجّل في الدورة.') : _T('تعذّر تسجيل الدخول (') + esc(r.error || '') + ').');
        return renderLogin(esc(msg) + _T('<br><a href="https://wa.me/966508003683" target="_blank" rel="noopener">تواصل معنا على واتساب 0508003683</a>'));
      }
      loginOk(r, resp.back);
    } catch (e) { renderLogin(_T('تعذّر الاتصال بالخادم. تأكد من الإنترنت وحاول مرة أخرى.')); }
  }
  // دخل (بـ Google أو بالإيميل): نحفظ الجلسة ونكمل
  function loginOk(r, back) {
    auth = authFrom(r);
    lsSet(LS.auth, auth);
    if (back && !payPending()) return location.replace(back);   // دخل من صفحة الاختبارات المحاكية: نرجّعه لها
    if (payPending()) location.hash = 'paid'; else if (location.hash && location.hash !== '#') history.replaceState(null, '', location.pathname);   // 💳 رجع من صفحة الدفع وجلسته منتهية: نكمل التحقق بعد الدخول
    else if (/[?&]em=1(&|$)/.test(location.search)) history.replaceState(null, '', location.pathname);
    route();
  }

  // ---------- home ----------
  function topbar(inner, left) {
    if (EN && left) left = left.replace(/>→<\/a>/g, '>←</a>');   // 🌐 زر الرجوع يأشر لليسار بالإنجليزي
    return `<header class="top"><div class="w">${left || `<a class="brand" href="#"><img src="/assets/logo.png" alt="">Q-Guide</a>`}${ctlHtml()}${inner || ''}</div></header>`;
  }
  // ---------- home: ورقة الإجابة ----------
  const SET_NAME = id => id === 'v15' ? _T('الأسئلة الجديدة') : (id[0] === 'q' ? _T('القسم ') : _T('النموذج ')) + id.slice(1);
  // gap = أول سؤال بدون إجابة بترتيب المحاولة (🔀 لو كانت ملخبطة نمشي على ترتيبها)، والنقاط بنفس الترتيب
  function setState(id, n) { const p = progGet(id); const a = p.a || {}, o = ordOf(p, n); let ans = 0, ok = 0, last = 0, gap = -1; for (let k = 0; k < n; k++) { const x = a[o ? o[k] : k]; if (x) { ans++; if (x.c) ok++; if (x.t > last) last = x.t; } else if (gap < 0) gap = k; } return { ans, ok, last, n, gap: gap < 0 ? 0 : gap, done: n > 0 && ans >= n, best: p.best }; }
  function dotsHtml(id, n, cur) { const p = progGet(id), a = p.a || {}, o = ordOf(p, n); let h = ''; for (let k = 0; k < n; k++) { const x = a[o ? o[k] : k]; h += `<i class="${x ? (x.c ? 'ok' : 'bad') : ''}${k === cur ? ' cur' : ''}"></i>`; } return h; }
  function pickResume() {
    let best = null;
    for (const s of [...manifest.quant, ...manifest.verbal]) { const st = setState(s.id, s.n); if (st.last && (!best || st.last > best.st.last)) best = { s, st }; }
    if (!best) { const s = manifest[lsGet(LS.tab, 'quant') === 'verbal' ? 'verbal' : 'quant'][0]; return { s, st: setState(s.id, s.n), mode: 'new' }; }
    if (!best.st.done) return { s: best.s, st: best.st, mode: 'cont' };
    const list = best.s.id[0] === 'q' ? manifest.quant : manifest.verbal; const i = list.indexOf(best.s);
    const nx = list.slice(i + 1).concat(list.slice(0, i)).find(x => !setState(x.id, x.n).done);
    if (nx) return { s: nx, st: setState(nx.id, nx.n), mode: 'next', prev: best };
    return { s: best.s, st: best.st, mode: 'alldone' };
  }
  const cols = (n, max) => Math.max(1, Math.ceil(n / Math.ceil(n / max)));   // صفوف متساوية بدون فقاعات يتيمة
  const dLabel = n => EN ? enN(n, 'day', 'days') : n === 1 ? 'يوم واحد' : n === 2 ? 'يومين' : n <= 10 ? n + ' أيام' : n + ' يوم';   // i18n:skip
  function rzHtml() {
    const first = firstName(auth.display || auth.name);
    const R = pickResume(), rs = R.s, st = R.st;
    const D = daysGet(), streak = streakOf(D), today = D[dayKey()] || 0, goal = goalGet();
    const wk = []; for (let k = 6; k >= 0; k--) { const t = new Date(); t.setDate(t.getDate() - k); wk.push({ l: _T('حنثرخجس')[t.getDay()], n: D[dayKey(t)] || 0, today: k === 0 }); }
    const nm = SET_NAME(rs.id) + (rs.id[0] === 'v' ? ` <bdi class="rz-mn">${esc(rs.sub)}</bdi>` : '');
    let kick, title, sub, cta, href = '#' + rs.id, cur = st.gap;
    if (R.mode === 'cont') { kick = _T('كمّل من حيث وقفت'); title = nm; sub = _T`السؤال ${st.gap + 1} من ${st.n}`; cta = _T('كمّل الحل'); }
    else if (R.mode === 'next') { kick = _T`خلّصت ${SET_NAME(R.prev.s.id)}${R.prev.st.best != null ? _T(' بنسبة ') + R.prev.st.best + '%' : ''} 👏`; title = _T('التالي: ') + nm; sub = _T`${st.n} سؤال، وكل سؤال معه شرحه`; cta = _T('ابدأ ') + SET_NAME(rs.id); }
    else if (R.mode === 'new') { kick = _T('جاهز تبدأ؟'); title = nm; sub = lsGet(LVL_LS, null) ? _T`${st.n} سؤال، وكل سؤال معه شرحه` : _T`${st.n} سؤال، وكل سؤال معه شرحه · أو <a class="rz-alt" href="#level">ابدأ باختبار تحديد المستوى 🧭</a>`; cta = _T('ابدأ ') + SET_NAME(rs.id); cur = 0; }
    else { kick = _T('خلّصت كل الأقسام 🎉'); title = _T('راجع الأسئلة اللي غلطت فيها'); sub = _T('التدريب على أخطائك يثبّت المعلومة قبل الاختبار'); cta = _T('مراجعة أخطائي'); href = '#skills'; cur = -1; }
    const C = 2 * Math.PI * 20, dash = Math.min(1, today / goal) * C, met = today >= goal;
    return _T`<section class="rz" aria-label="متابعة المذاكرة">
      <div class="rz-top"><h1 class="rz-hi">أهلاً ${esc(first)} 👋</h1>
        <div class="rz-streak" title="الأيام اللي حليت فيها أسئلة"><span class="rz-r1"><span class="rz-fire ${streak ? '' : 'off'}">🔥 ${streak ? dLabel(streak) + _T(' ورا بعض') : _T('ابدأ سلسلتك اليوم')}</span><a class="rz-bdg" href="#badges" title="إنجازاتي: الشارات اللي حصلت عليها">🏅 ${BADGES.filter(b => lsGet(BADGE_LS, {})[b.id]).length}<small>/${BADGES.length}</small></a></span>
          <span class="rz-week">${wk.map(d => _T`<i class="${d.n ? 'on' : ''}${d.today ? ' t' : ''}" title="${EN ? enN(d.n, 'question', 'questions') : d.n + ' سؤال'}"><b>${d.l}</b></i>`).join('')}</span></div></div>
      <div class="rz-body">
        <div class="rz-what"><span class="rz-k">${kick}</span><b class="rz-set">${title}</b><span class="rz-sub">${sub}</span></div>
        <div class="rz-dots" aria-hidden="true" style="--c:${cols(st.n, 30)};--cm:${cols(st.n, 17)}">${R.mode === 'alldone' ? '' : dotsHtml(rs.id, st.n, cur)}</div>
        <div class="rz-act"><a class="rz-go" href="${href}"><span class="pl">▶</span>${cta}</a>
          <button class="rz-goal ${met ? 'met' : ''} ${today ? '' : 'zero'}" id="goal" title="اضغط لتغيير هدفك اليومي"><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="20" class="bg"/><circle cx="24" cy="24" r="20" class="fg" stroke-dasharray="${dash.toFixed(1)} ${C.toFixed(1)}"/></svg>
            <span class="gt"><b>${met ? '✓ ' : ''}${today}<small> من ${goal}</small></b><small>${met ? _T('حققت هدف اليوم') : _T('هدف اليوم')}</small></span></button></div>
      </div></section>`;
  }
  // 🎓 «مرشدك» في الرئيسية: نصيحة وحدة واضحة من بيانات الطالب (advPick) + «اسأل مرشدك» — الزائر: أضعف مهارة أو تحديد المستوى مثل قبل
  function focusHtml() {
    const A = advPick(), FR = isFree();
    const btn = x => x.lock ? _T`<button type="button" class="btn sm${x.g ? ' ghost' : ''}" data-lock="${esc(x.lock)}">${x.t}</button>`
      : x.act ? `<button type="button" class="btn sm${x.g ? ' ghost' : ''}" ${x.act}>${x.t}</button>` : `<a class="btn sm${x.g ? ' ghost' : ''}" href="${x.h}">${x.t}</a>`;
    const ask = _T`<button type="button" class="btn sm ghost fx-ask" id="fxask"><span class="fx-sp" aria-hidden="true">✦</span>اسأل مرشدك</button>`;
    return _T`<section class="focus adv k-${A.k}" aria-label="نصيحة مرشدك الأكاديمي"><span class="fx-i" aria-hidden="true">${A.i}</span><div class="fx-t">${FR ? '' : _T`<small class="fx-k">مرشدك الأكاديمي${A.tag ? ' · ' + A.tag : ''}</small>`}<b>${A.t}</b><span>${A.s}</span></div><div class="fx-a">${A.a.map(btn).join('')}${ask}${FR ? '' : _T`<a class="fx-more" href="#advisor" title="تقريرك الأسبوعي وهدفك">تقريري ${EN ? '›' : '‹'}</a>`}</div></section>`;
  }
  let homePulled = false;
  async function renderHome() {
    document.title = _T('منصة التدريب | Q-Guide');
    if (!manifest) { try { manifest = await (await fetch('/p/data/manifest.json')).json(); } catch (e) { app.innerHTML = _T('<div class="center">تعذّر تحميل البيانات. حدّث الصفحة.</div>'); return; } }
    const tab = lsGet(LS.tab, 'quant') === 'verbal' ? 'verbal' : 'quant';
    const adminLinks = auth.role === 'admin' ? (auth.teach ? _T`<a class="tn" href="#my-vids" title="مقاطعي: ارفعها للموقع ورد على تعليقات الطلاب"><span class="i">🎬</span><span class="l">مقاطعي</span>${auth.cmw ? `<small class="tnb" title="${_T('تعليقات طلاب تنتظر ردّك')}">${auth.cmw}</small>` : ''}</a>` : '') + _T`<a class="tn gold" href="${auth.staff === 'owner' ? '#admin-home' : '#admin'}" title="لوحة الإدارة"><span class="i">👑</span><span class="l">الإدارة</span></a>` : '';
    if (!isFree()) badgeCheck();
    const pst = planState(), pl = PLANS.find(p => p.id === pst.id), lv = lsGet(LVL_LS, null), nMarks = marksList().length, isStaff = auth.role === 'admin';
    const FR = isFree();   // 🆓 الزائر يشوف كل الأدوات، والمقفل عليه قفل ويفتح نافذة الاشتراك
    const toolA = (href, i, b, s, tag, free) => FR && !free ? lockTool(i, b, s) : `<a class="tool" href="${href}"><span class="ti">${i}</span><span class="tx"><b>${b}${tag || ''}</b><small>${s}</small></span></a>`;
    const toolB = (id, i, b, s) => FR ? lockTool(i, b, s) : `<button type="button" class="tool" id="${id}"><span class="ti">${i}</span><span class="tx"><b>${b}</b><small id="${id}l">${s}</small></span></button>`;
    app.innerHTML = topbar(_T`<span class="sp"></span><nav class="tnav"><a class="tn ar" href="#arena" title="الساحة 1v1: تحدَّ طالب مباشرة"><span class="i">⚔️</span><span class="l">الساحة</span></a>${isFree() ? _T('<button type="button" class="tn subn" data-sub title="اشترك في الدورة"><span class="i">⭐</span><span class="l">اشترك</span></button>') : _T('<a class="tn" href="#board" title="لوحة الصدارة"><span class="i">🏆</span><span class="l">الصدارة</span></a><a class="tn" href="#skills" title="نقاط القوة والضعف"><span class="i">🎯</span><span class="l">مهاراتي</span></a>')}${adminLinks}</nav><button class="chip me" id="me" title="ملفي: اشتراكك واسمك وصورتك">${avatarHtml(auth.avatar, auth.display || auth.name, 26)}<span>${esc(auth.display || auth.name || auth.email)}</span></button><button class="ib lo" id="lo" title="تسجيل الخروج" aria-label="تسجيل الخروج">${LOSVG}</button>`) +
    _T`<main class="wrap home">
      ${FR ? freeHero() + payNudge() + resStrip() : `<div id="rnw">${renewBar()}</div>`}<div id="rz">${rzHtml()}</div>
      ${FR ? '' : '<div id="trip"></div>'}<div id="focus">${focusHtml()}</div>${FR ? '' : '<div id="pth">' + pathStrip() + '</div>'}${FR ? '' : invStrip()}
      <div class="hrow"><div class="tabs" role="tablist"><button role="tab" data-t="quant" class="${tab === 'quant' ? 'on' : ''}" aria-selected="${tab === 'quant'}">📐 الكمي <small>14 قسم</small></button><button role="tab" data-t="verbal" class="${tab === 'verbal' ? 'on' : ''}" aria-selected="${tab === 'verbal'}">📖 اللفظي <small>14 نموذج</small></button></div>
        <span class="sp"></span><a class="rvid rl" href="#sharh"><span class="i">👨‍🏫</span><span>الشرح والمدرسين</span></a>${!RULES_ON ? '' : tab === 'quant' ? _T('<a class="rvid rl" href="#rules"><span class="i">📐</span><span>ملخص القوانين</span></a>') : _T('<a class="rvid rl" href="#rules-v"><span class="i">📘</span><span>ملخص القواعد</span></a>')}</div>
      <div class="sheets" id="grid"></div>
      <h2 class="h2">أدوات المذاكرة</h2>
      <section class="tgroups">
        <div class="tg"><h3>اختبر نفسك</h3>
          ${toolA('#level', '🧭', _T('تحديد المستوى'), lv ? _T`مستواك: ${LEVELS[lv.lvl].t} (${lv.pct}%) · تقدر تعيده` : _T('20 سؤال تعرف منها مستواك ونقاط ضعفك'), FR ? _T('<span class="frb">مجاني</span>') : '', 1)}
          ${toolA('#arena', '⚔️', _T('الساحة 1v1'), FR ? _T`تحدَّ طالب مباشرة، ${FREE_GAMES} مباريات مجانية كل يوم` : _T('تحدَّ طالب مباشرة في 20 سؤال كمي ولفظي'), FR ? _T('<span class="frb">مجاني</span>') : _T('<span class="beta">جديد</span>'), 1)}
          ${toolA('/test/', '🧪', _T('الاختبارات المحاكية'), FR ? _T('الاختبار المحاكي 1 مجاني، والـ 16 الباقية للمشتركين') : _T('17 اختبار بنفس شكل قياس المحوسب'), FR ? _T('<span class="frb">1 مجاني</span>') : '', 1)}</div>
        <div class="tg"><h3>تعلّم وراجع</h3>
          ${toolA('#words', '📚', _T('كلماتي'), wdToolSub(), _T('<span class="beta">جديد</span>'))}
          ${toolA('#find', '🔎', _T('ابحث عن سؤال'), FR ? _T('اكتب السؤال أو صوّره ونقولك إذا هو في الدورة ووين') : _T('اكتب السؤال أو صوّره ونقولك وين تلقاه'), FR ? _T('<span class="frb">مجاني</span>') : _T('<span class="beta">جديد</span>'), 1)}
          ${RULES_ON ? toolA('#rules', '📐', _T('قوانين الكمي'), _T('القوانين اللي تحتاجها أسئلة الدورة، وتنطبع')) + toolA('#rules-v', '📘', _T('قواعد اللفظي'), _T('طرق الحل وأنواع الأسئلة في صفحة وحدة'), FR ? '' : _T('<span class="beta">جديد</span>')) : ''}
          ${toolA('#vocab', '📖', _T('قاموس الكلمات'), _T('ترجمة ونطق كل كلمات اللفظي'))}
          ${toolA('#notes', '📒', _T('دفتري'), nMarks ? (EN ? enN(nMarks, 'saved question', 'saved questions') + ' with your notes' : _T`${nMarks} سؤال محفوظ مع ملاحظاتك`) : _T('الأسئلة اللي تحفظها ⭐ وملاحظاتك عليها'))}
          ${isStaff ? toolA('#cards', '🃏', _T('بطاقات الحفظ'), _T('احفظ كلمات اللفظي بالبطاقات'), _T('<span class="beta">تجريبي</span>')) : ''}</div>
        <div class="tg"><h3>تابع تقدّمك</h3>
          ${toolA('#plan', '📅', _T('خطة المذاكرة'), pl ? _T('أنت على ') + pl.name : _T('اختر خطة 7 أو 14 أو 19 أو 28 يوم'))}
          ${toolB('rem', '🔔', _T('التذكير اليومي'), remLabel())}
          ${toolA('#skills', '🎯', _T('نقاط قوتك وضعفك'), _T('اعرف وش تغلط فيه وتدرّب عليه'))}
          ${toolA('#badges', '🏅', _T('إنجازاتي'), _T`${BADGES.filter(b => lsGet(BADGE_LS, {})[b.id]).length} من ${BADGES.length} شارة`)}
          ${toolA('#board', '🏆', _T('لوحة الصدارة'), _T('ترتيبك بين طلاب الدورة'))}</div>
      </section>
      ${FR ? '' : _T`<h2 class="h2" id="wbh">📘 مذكراتك</h2>
      <div class="wb" id="wb"><div class="mut">جارٍ تحميل مذكراتك…</div></div>`}
    </main>`;
    $('#lo').onclick = async () => { if (await QGDlg.confirm(_T('تسجيل الخروج؟'), { ok: _T('خروج') })) logout('', true); };
    $('#me').onclick = () => { location.hash = 'me'; };
    bindCtl();
    document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => { lsSet(LS.tab, b.dataset.t); renderHome(); });
    const grid = $('#grid');
    grid.innerHTML = manifest[tab].map(s => {
      const st = setState(s.id, s.n); const sub = tab === 'quant' ? _T`الأسئلة <bdi dir="ltr">${esc(s.range)}</bdi>` : `<bdi dir="ltr">${esc(s.sub)}</bdi>`;
      const stamp = st.done ? _T`<span class="stamp" title="أفضل نتيجة">✓ ${st.best != null ? st.best + '%' : ''}</span>` : st.ans ? `<span class="pill">${st.ans}/${s.n}</span>` : '';
      const foot = st.done ? (st.best != null ? _T`أفضل نتيجة ${st.best}%` : _T('جاوبت كل الأسئلة')) : st.ans ? _T`أجبت ${st.ans} من ${s.n}، منها ${st.ok} صح` : (st.best != null ? _T`أفضل نتيجة ${st.best}%` : _T`${s.n} سؤال`);
      if (isFree() && FREE_SETS.indexOf(s.id) < 0) return _T`<button class="sheet lk" data-id="${s.id}"><span class="sh-h"><b>${SET_NAME(s.id)}</b><span class="lkb">🔒</span></span><span class="sh-s">${sub}</span><span class="sh-lk">${s.n} سؤال مع الشرح للمشتركين</span></button>`;
      return `<button class="sheet ${st.done ? 'done' : st.ans ? 'doing' : ''}${isFree() ? ' fr' : ''}" data-id="${s.id}"><span class="sh-h"><b>${SET_NAME(s.id)}</b>${stamp}</span><span class="sh-s">${sub}</span><span class="sh-dots" aria-hidden="true" style="--c:${cols(s.n, 16)};--cm:${cols(s.n, 12)}">${dotsHtml(s.id, s.n, -1)}</span><span class="sh-f">${foot}</span></button>`;
    }).join('');
    grid.querySelectorAll('.sheet').forEach(b => b.onclick = () => { if (b.classList.contains('lk')) { if (window.QGT) QGT.ev('lock', SET_NAME(b.dataset.id)); return subDlg(SET_NAME(b.dataset.id)); } location.hash = b.dataset.id; });
    bindSub(app); payNudgeBind();
    const ix = $('#istx'); if (ix) ix.onclick = () => { lsSet(INVX_LS, Date.now() + 30 * 864e5); const st = ix.closest('.istrip'); if (st) st.remove(); };   // 🎁 ✕ = يختفي 30 يوم
    const bindGoal = () => { const g = $('#goal'); if (g) g.onclick = () => { const cur = goalGet(); const nx = GOALS[(GOALS.indexOf(cur) + 1) % GOALS.length]; lsSet(GOAL_LS, nx); $('#rz').innerHTML = rzHtml(); bindGoal(); toast(_T('هدفك اليومي صار ') + nx + _T(' سؤال')); }; };
    bindGoal();
    const rb = $('#rem'); if (rb) rb.onclick = () => remDlg().then(() => { const l = $('#reml'); if (l) l.textContent = remLabel(); });
    if (!isFree()) badgeCheckSoon(); remCtx();
    const paintTrip = () => { const t = $('#trip'); if (!t) return; t.innerHTML = tripHtml(); bindExam(t, paintTrip); const x = $('#trx'); if (x) x.onclick = () => { lsSet(TRIPX_LS, 1); t.innerHTML = ''; }; const ph = $('#pth'); if (ph) ph.innerHTML = pathStrip(); };
    if (!isFree()) { paintTrip(); obMaybe(); }   // 🧭 v116: مسار المشترك (يجهّزه مرة وحدة)
    const bindFocus = () => { const b = $('#fxask'); if (b) b.onclick = () => { if (window.QGAI) QGAI.help(); }; bindSub($('#focus')); advBind($('#focus'), () => { const f = $('#focus'); if (f) { f.innerHTML = focusHtml(); bindFocus(); } paintTrip(); }); }; bindFocus();
    if (!homePulled) { progPull().then(ch => { if (ch.length && auth && (location.hash === '' || location.hash === '#')) renderHome(); }).catch(() => {}); }   // 🔄 تقدّمه من جهازه الثاني: البطاقات و«كمّل» تتحدّث
    if (!homePulled) { homePulled = true; skillsPull().then(() => { const z = $('#rz'); if (z && (location.hash === '' || location.hash === '#')) { z.innerHTML = rzHtml(); bindGoal(); paintTrip(); const f = $('#focus'); if (f) { f.innerHTML = focusHtml(); bindFocus(); } } }).catch(() => {}); }
    if (!isFree()) renderWorkbooks();
    prefetchSets();
  }
  // ⚡ تحميل مسبق هادئ لملفات الأقسام في الخلفية (مرة واحدة لكل جلسة) حتى تفتح فوراً
  let prefetching = false;
  function prefetchSets() {
    if (prefetching || !manifest) return; const c = navigator.connection || {}; if (c.saveData) return; prefetching = true;
    const ids = isFree() ? ['q1', 'v1'] : [...manifest.quant, ...manifest.verbal].map(s => s.id);
    const run = () => { const id = ids.shift(); if (!id) return; fetch('/p/data/' + (isFree() ? 'free/' : '') + id + '.bin?v=' + DATA_V, { priority: 'low' }).catch(() => {}).finally(() => setTimeout(run, 400)); };
    setTimeout(run, 2500);
  }
  async function renderWorkbooks() {
    const el = $('#wb'); if (!el) return;
    // v116 (طلب المالك 19 نوفمبر 2026): انشال «PDF في Drive» واسم الطالب ورقمه من صفحات المذكرة — المذكرة نفسها لكل المشتركين داخل الموقع
    const card = (title, icon, desc, k, more) => _T`<div class="wbc"><div class="ic">${icon}</div><div class="tx"><b>${title}</b><span class="mut">${desc}</span></div>
        <div class="ac"><a class="btn sm" href="#wb-${k}">📖 افتح المذكرة التفاعلية (مع القلم)</a><a class="btn sm ghost wbsol" href="#wb-${k}s">📗 النسخة المحلولة</a>${more || ''}</div></div>`;
    // 🧱 مذكرات التأسيس (لكل المشتركين): تنقرا وينكتب عليها بالقلم داخل الموقع، وما تتحمّل
    const pkl = noFound();   // 📦 باقة «التدريب»: مذكرتا التأسيس مقفلتين (زر الترقية)
    const fcard = (k, icon, desc, more) => pkl ? _T`<div class="wbc lk"><div class="ic">${icon}</div><div class="tx"><b>${WB_T[k][0]} <span class="lkb">🔒 باقة التأسيس</span></b><span class="mut">${desc}</span></div>
        <div class="ac"><button type="button" class="btn sm ghost" data-up="${WB_T[k][0]}">⬆️ رقّ باقتك</button></div></div>`
      : _T`<div class="wbc"><div class="ic">${icon}</div><div class="tx"><b>${WB_T[k][0]}</b><span class="mut">${desc}</span></div>
        <div class="ac"><a class="btn sm" href="#wb-${k}">📖 افتح المذكرة (مع القلم)</a>${more || ''}</div></div>`;
    el.innerHTML = _T('<h3 class="wbg">🧱 التأسيس</h3>') + fcard('tq', '📐', _T('قواعد الكمي · 271 صفحة · 5 مهارات و24 درس، كل قانون مع أمثلة محلولة وترجمة عربية')) +
      fcard('tv', '📖', _T('قواعد اللفظي · طريقة حل كل نوع من أسئلة اللفظي')) +
      _T('<h3 class="wbg">🏋️ التدريب</h3>') +
      card(_T('مذكرة الكمي'), '📐', _T('194 صفحة · 14 قسماً'), 'q') +
      card(_T('مذكرة اللفظي'), '📖', _T('193 صفحة · 14 نموذجاً'), 'v') +
      _T`<div class="wbc"><div class="ic">🌐</div><div class="tx"><b>مذكرة اللفظي المترجمة</b><span class="mut">عربي وإنجليزي: كل سؤال وتحته ترجمته، وكل خيار وتحته معناه · 180 صفحة · 14 نموذجاً</span></div>
        <div class="ac"><a class="btn sm" href="#wb-va">📖 افتح المترجمة (مع القلم)</a><a class="btn sm ghost wbsol" href="#wb-vas">📗 المترجمة المحلولة (مع الشرح)</a></div></div>` +
      `<p class="mut" style="font-size:13px;margin:6px 0 0;grid-column:1/-1">${_T('تفتح المذكرات من حسابك في الموقع، وكتابتك بالقلم تُحفظ على جهازك.')}<br>${_T('📗 النسخة المحلولة نفس صفحات المذكرة وجنب كل سؤال إجابته. لا تعتمد عليها 100%، ممكن يكون فيها أخطاء، فإذا شكّيت في إجابة راجع شرح المقطع.')}</p>`;
    bindUp(el);
  }

  // ---------- interactive workbook viewer (pages + pen) ----------
  let WB = null;
  // solved = 📗 النسخة المحلولة: نفس الصفحات وجنب كل سؤال إجابته (meta.sp = الصفحات اللي فيها أسئلة، والباقي نفس الأصلية)
  // 🧱 مذكرات التأسيس: نفس العارض (القلم، بدون تحميل) لكل المشتركين — tq = قواعد الكمي · tv = قواعد اللفظي (صفحة كل درس من دروس عبدالله الشمراني: TV_PAGE)
  const WB_T = { tq: [_T('تأسيس الكمي'), '📐'], tv: [_T('تأسيس اللفظي'), '📖'] }, TV_PAGE = { 1: 2, 2: 3, 3: 3, 4: 4 };
  const WB_V = 4;   // ⬆️ ارفعه لو تغيّرت meta.json لأي مذكرة (4 = قواعد الكمي v2: 271 صفحة، فيها الوحدة 0 «مهارات قبل التأسيس»)
  async function renderWorkbook(kind, solved, startPage) {
    const found = !!WB_T[kind], VA = kind === 'va', dirK = VA && solved ? 'vas' : kind;   // 🌐 va = المترجمة: المحلولة منها مذكرة كاملة لحالها (vas، صفحاتها غير)
    const title = found ? WB_T[kind][0] : EN ? (kind === 'q' ? 'Quant workbook' : VA ? 'Verbal workbook (with Arabic)' : 'Verbal workbook') + (solved ? ' (solved)' : '') : (kind === 'q' ? 'مذكرة الكمي' : VA ? 'مذكرة اللفظي المترجمة' : 'مذكرة اللفظي') + (solved ? ' المحلولة' : '');   // i18n:skip
    document.title = title + ' | Q-Guide';
    let meta; try { meta = await (await fetch('/p/wb/' + dirK + '/meta.json?v=' + WB_V)).json(); } catch (e) { toast(_T('تعذّر تحميل المذكرة')); location.hash = ''; return; }
    if (meta.key === 2 && !auth.wbk) { try { const r = await api({ op: 'me', session: auth.session }); if (r && r.wbk) { auth.wbk = r.wbk; lsSet(LS.auth, auth); } } catch (e) {} }   // 🔑 مفتاح المذكرات الجديدة (يجي مع الجلسة)
    const lastKey = 'qg_wbpage_' + dirK; let page = Math.min(meta.pages, Math.max(1, startPage || lsGet(lastKey, 1)));
    WB = { kind: dirK, meta, page, cache: {}, pen: null, solved: !!solved && !VA, sp: new Set(meta.sp || []) };
    app.innerHTML = topbar(_T`<span class="ttl wbttl">${found ? WB_T[kind][1] + ' ' : ''}${title}</span>${found ? '' : _T`<a class="chip wbsw${solved ? ' on' : ''}" href="#wb-${kind}${solved ? '' : 's'}" title="${solved ? _T('ارجع للمذكرة بدون حل') : _T('النسخة المحلولة: نفس الصفحات وجنب كل سؤال إجابته')}" aria-label="${solved ? _T('المذكرة بدون حل') : _T('النسخة المحلولة')}">${solved ? '📘' : '📗'}<span class="tx"> ${solved ? _T('بدون حل') : _T('المحلولة')}</span></a>`}<span class="sp"></span>
      <button class="ib" id="pgprev" title="الصفحة السابقة">‹</button><span class="chip cnt" dir="ltr"><input id="pgin" type="number" min="1" max="${meta.pages}" value="${page}" style="width:54px;border:0;background:transparent;color:#fff;font-weight:700;text-align:center;font-size:15px"> / ${meta.pages}</span><button class="ib" id="pgnext" title="الصفحة التالية">›</button>`,
      _T`<a class="ib" href="#" title="الرئيسية">→</a>`) +
      _T`<main class="wbmain">${solved ? _T('<div class="wbwarn" role="note">⚠️ نسخة محلولة للمساعدة: لا تعتمد عليها 100%، ممكن يكون فيها أخطاء. إذا شكّيت في إجابة راجع شرح المقطع.</div>') : ''}<div class="wbwrap" id="wbwrap"><div class="wbpage" id="wbpage"><div class="center" style="padding:60px 0"><div class="spin" style="margin:0 auto"></div></div></div></div>
      <div class="wbnav"><button class="btn ghost sm" id="pgprev2">‹ السابقة</button><span class="mut" id="pglabel"></span><button class="btn ghost sm" id="pgnext2">التالية ›</button></div></main>
      <button class="qgpen-fab" id="penfab" title="القلم">✎</button>`;
    bindCtl();
    const go = n => { n = Math.min(meta.pages, Math.max(1, n)); if (!WB) return; WB.page = n; lsSet(lastKey, n); $('#pgin').value = n; showPage(n); };
    $('#pgprev').onclick = $('#pgprev2').onclick = () => go(WB.page - 1);
    $('#pgnext').onclick = $('#pgnext2').onclick = () => go(WB.page + 1);
    $('#pgin').onchange = () => go(+$('#pgin').value);
    document.onkeydown = e => { if (!WB || e.target.tagName === 'INPUT') return; if (e.key === 'ArrowLeft') go(WB.page + 1); else if (e.key === 'ArrowRight') go(WB.page - 1); };
    $('#penfab').onclick = () => { const on = WB.pen.toggle(); $('#penfab').classList.toggle('on', on); $('#penfab').textContent = on ? '✕' : '✎'; };
    WB.pen = QGPen.attach($('#wbwrap'), { storageKey: null, onToggle: on => { $('#penfab').classList.toggle('on', on); $('#penfab').textContent = on ? '✕' : '✎'; } });
    showPage(page);
  }
  async function pageBitmap(kind, n) {
    const dir = WB.solved && WB.sp.has(n) ? kind + 's' : kind, key = dir + n; if (WB.cache[key]) return WB.cache[key];
    const ver = dir !== kind ? WB.meta.sv || 1 : WB.meta.v || 0;   // v = نسخة المذكرة (لما تنبدّل صفحاتها، ما نقرأ القديمة من كاش المتصفح)
    const r = await fetch(`/p/wb/${dir}/${String(n).padStart(3, '0')}.bin${ver ? '?v=' + ver : ''}`, { cache: 'force-cache' }); if (!r.ok) throw new Error('page ' + r.status);
    const buf = new Uint8Array(await r.arrayBuffer()); const k = WB.meta.key === 2 ? await getKey2() : await getKey();
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, k, buf.slice(12));
    const bmp = await createImageBitmap(new Blob([plain], { type: 'image/jpeg' }));
    const keys = Object.keys(WB.cache); if (keys.length > 12) delete WB.cache[keys[0]];
    WB.cache[key] = bmp; return bmp;
  }
  // v116 (طلب المالك 19 نوفمبر 2026): انشال ختم «اسم الطالب · رقمه» من رأس كل صفحة والغلاف وأول كل قسم (meta.slots باقية بس ما تنرسم)
  async function showPage(n) {
    const { kind, meta } = WB; const el = $('#wbpage'); if (!el) return;
    $('#pglabel').textContent = _T('صفحة ') + n + _T(' من ') + meta.pages;
    try {
      const bmp = await pageBitmap(kind, n); if (!WB || WB.page !== n) return;
      let cv = el.querySelector('canvas'); if (!cv) { el.innerHTML = ''; cv = document.createElement('canvas'); el.appendChild(cv); }
      cv.width = meta.w; cv.height = meta.h; const ctx = cv.getContext('2d'); ctx.drawImage(bmp, 0, 0);
      WB.pen.setKey('qg_wb_' + kind + (WB.meta.v ? 'v' + WB.meta.v : '') + '_' + n); WB.pen.resize();   // نسخة جديدة من المذكرة = صفحات جديدة، فكتابة القلم القديمة ما تنحط عليها
      window.scrollTo({ top: 0 });
      pageBitmap(kind, Math.min(meta.pages, n + 1)).catch(() => {});
    } catch (e) { if (String(e.message).indexOf('page') < 0) logout(); el.innerHTML = _T('<div class="center">تعذّر تحميل الصفحة</div>'); }
  }

  // ---------- 🎬 مشغّل المقاطع داخل الموقع (المجاني والتحويل) ----------
  // الرابط مؤقت (4 ساعات) وموقّع، ويشتغل من الموقع بس. (v116: انشالت علامة الإيميل والرقم اللي كانت تتحرك فوق المقطع)
  const VW_LS = 'qg_vw';
  // 🛡 v126: المقاطع اللي شاهدها كاملة تنزامن مع حسابه (vw = مفاتيحها) — ضمان 95 يحتاج «خلّص التأسيس كامل»، والمالك يشوفها في التقرير
  function vwDone() { const W = lsGet(VW_LS, {}); return Object.keys(W).filter(k => W[k] && W[k].w); }
  function vwMerge(list) { if (!Array.isArray(list) || !list.length) return; const W = lsGet(VW_LS, {}); let ch = 0;
    list.forEach(k => { if (typeof k === 'string' && /^[a-z]{1,2}:\d{1,3}$/.test(k) && !(W[k] && W[k].w)) { W[k] = Object.assign({}, W[k], { w: 1, t: 0 }); ch = 1; } }); if (ch) lsSet(VW_LS, W); }   // {مفتاح: {t: آخر ثانية, w: 1 = شافه كامل تقريباً}}
  let VID = null;
  // 👨‍🏫 مقاطع المدرسين اللي ما لها يوتيوب (داخل الموقع لكل المشتركين): مين المدرس، وصفحته وقسمها، ورابط قواعد الدرس في مذكرة التأسيس
  const TK = { af: { t: 1, page: 'abdullah', tab: 'f', head: _T('🧱 تأسيس اللفظي'), wb: n => '#wb-tv@' + TV_PAGE[n] },
    at: { t: 1, page: 'abdullah', tab: 't', sv: 'v', head: _T('🏋️ تدريب اللفظي') },
    sf: { t: 0, page: 'salman', tab: 'f', head: _T('🧱 تأسيس الكمي'), wb: n => '#wb-tq@' + QR_L[n - 1][2] },
    ss: { t: 0, page: 'salman', tab: 'f', head: _T('🧱 تأسيس الكمي'), wb: n => '#wb-tq@' + QR_S[n - 1][2] },   // 🧱 الوحدة 0: مهارات قبل التأسيس
    // 👨‍🏫 طلال وايل: تأسيس الكمي (ts مهارات الوحدة 0 + tf الدروس) · تأسيس اللفظي tb · تدريب الكمي tq (الأقسام) · تدريب اللفظي tm (النماذج)
    ts: { t: 2, page: 'talal', tab: 'f', head: _T('🧱 تأسيس الكمي'), wb: n => '#wb-tq@' + QR_S[n - 1][2] },
    tf: { t: 2, page: 'talal', tab: 'f', head: _T('🧱 تأسيس الكمي'), wb: n => '#wb-tq@' + QR_L[n - 1][2] },
    tb: { t: 2, page: 'talal', tab: 'f', head: _T('🧱 تأسيس اللفظي'), wb: n => '#wb-tv@' + TV_PAGE[n] },
    tq: { t: 2, page: 'talal', tab: 't', sv: 'q', head: _T('🏋️ تدريب الكمي') },
    tm: { t: 2, page: 'talal', tab: 't', sv: 'v', head: _T('🏋️ تدريب اللفظي') } };
  function vidList(k) {
    if (k === 'af') return ABD.found.map(n => ({ key: 'af:' + n, h: 'af' + n, n, label: PART_AR[n], dur: '' }));   // 🧱 تأسيس عبدالله الشمراني
    if (k === 'at') return ABD_P.map(x => ({ key: 'at:' + x.n, h: 'at' + x.n, n: x.n, m: x.m, p: x.p, of: x.of, q0: x.q0, sl: abdPart(x.s), label: vLabel('v', x.m) + ' · ' + abdPart(x.s), dur: '' }));   // 🏋️ تدريبه على النماذج: جزء جزء (v136)
    if (k === 'sf') return QR_L.map((x, i) => ({ key: 'sf:' + (i + 1), h: 'sf' + (i + 1), n: i + 1, label: qrName(i + 1), dur: '' }));   // 🧱 تأسيس سلمان الفرج (قواعد الكمي)
    if (k === 'ss') return QR_S.map((x, i) => ({ key: 'ss:' + (i + 1), h: 'ss' + (i + 1), n: i + 1, label: qsName(i + 1), dur: '' }));   // 🧱 الوحدة 0: مهارات قبل التأسيس
    if (k === 'ts') return QR_S.map((x, i) => ({ key: 'ts:' + (i + 1), h: 'ts' + (i + 1), n: i + 1, label: qsName(i + 1), dur: '' }));   // 👨‍🏫 طلال: الوحدة 0
    if (k === 'tf') return QR_L.map((x, i) => ({ key: 'tf:' + (i + 1), h: 'tf' + (i + 1), n: i + 1, label: qrName(i + 1), dur: '' }));   // 👨‍🏫 طلال: تأسيس الكمي
    if (k === 'tb') return ABD.found.map(n => ({ key: 'tb:' + n, h: 'tb' + n, n, label: PART_AR[n], dur: '' }));   // 👨‍🏫 طلال: تأسيس اللفظي
    if (k === 'tq') return Array.from({ length: 14 }, (_, i) => ({ key: 'tq:' + (i + 1), h: 'tq' + (i + 1), n: i + 1, label: vLabel('q', i + 1), dur: '' }));   // 👨‍🏫 طلال: تدريب الكمي
    if (k === 'tm') return Array.from({ length: 15 }, (_, i) => ({ key: 'tm:' + (i + 1), h: 'tm' + (i + 1), n: i + 1, label: vLabel('v', i + 1), dur: '' }));   // 👨‍🏫 طلال: تدريب اللفظي (+ الأسئلة الجديدة)
    const L = [];
    YT[k].v.forEach((raw, i) => L.push({ key: k + ':' + (i + 1), h: k + (i + 1), n: i + 1, label: vLabel(k, i + 1), dur: raw.slice(raw.indexOf(':') + 1) }));
    return L;
  }
  function vidStop() { if (!VID) return; clearInterval(VID.sv); document.removeEventListener('fullscreenchange', VID.fs); document.removeEventListener('webkitfullscreenchange', VID.fs); if (VID.ui) VID.ui.destroy(); try { VID.v.pause(); VID.v.removeAttribute('src'); VID.v.load(); } catch (e) {} VID = null; }
  // ---------- 🎬 v137 مشغّل المقاطع: أزرار مرتبة وواضحة مثل يوتيوب (طلب طالب أرسله المالك، 26 نوفمبر 2026: «مافي زر تكبير وتصغير زي اليوتيوب
  //    حرف F وتخطي خمس ثواني بالاسهم وتوقيف المقطع K ورتبها وخليها واضحه») ----------
  // الشريط تحت: مكان المقطع (اضغط أو اسحب) · تشغيل/إيقاف · رجوع 5 ث · تقديم 5 ث · الصوت · الوقت · السرعة · ملء الشاشة (ترتيبها من اليسار مثل يوتيوب)
  // الكيبورد بمكان الحرف (e.code، فيشتغل والكيبورد عربي): K أو المسافة = تشغيل/إيقاف · ← → = 5 ثواني · J / L = 10 ثواني · F = ملء الشاشة · M = كتم
  // الماوس: ضغطة على المقطع = تشغيل/إيقاف، ضغطتين = ملء الشاشة · اللمس: ضغطة = تظهر الأزرار أو تختفي، ضغطتين على الطرف = 5 ثواني
  // آيفون: ملء الشاشة = مشغّل الآيفون نفسه (ما يسمح بغيره) · الاختيارات (الصوت والسرعة) تنحفظ في qg_vp
  const VP_RATES = [0.75, 1, 1.25, 1.5, 1.75, 2];
  const VP_I = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4.2" height="14" rx="1.2"/><rect x="13.8" y="5" width="4.2" height="14" rx="1.2"/></svg>',
    back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11.5 3.2V1L7 4.6l4.5 3.6V6a7 7 0 1 1-7 7H2.2a9.3 9.3 0 1 0 9.3-9.8z"/><text x="12.3" y="16.6" text-anchor="middle" font-size="8" font-weight="800" font-family="Arial,sans-serif">5</text></svg>',
    fwd: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.5 3.2V1L17 4.6l-4.5 3.6V6a7 7 0 1 0 7 7h2.3a9.3 9.3 0 1 1-9.3-9.8z"/><text x="11.7" y="16.6" text-anchor="middle" font-size="8" font-weight="800" font-family="Arial,sans-serif">5</text></svg>',
    vol: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 9.2v5.6h3.8l4.9 4V5.2l-4.9 4z"/><path d="M15.4 8.6a4.8 4.8 0 0 1 0 6.8M17.9 6.1a8.3 8.3 0 0 1 0 11.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    mute: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 9.2v5.6h3.8l4.9 4V5.2l-4.9 4z"/><path d="M15.5 9.5l5 5m0-5l-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    fs: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    fsx: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    again: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5V2L7.5 5.6 12 9.2V7a5.5 5.5 0 1 1-5.5 5.5H4.3A7.7 7.7 0 1 0 12 5z"/></svg>' };
  const vpT = s => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, '0'); return h ? h + ':' + String(m).padStart(2, '0') + ':' + x : m + ':' + x; };
  function vpBuild(box, v, fsToggle, fsOn) {
    const C = box.querySelector('#vpc'), K = document.getElementById('vpkeys'); if (!C) return null;
    const lbl = { play: _T('تشغيل (K)'), pause: _T('إيقاف (K)'), back: _T('رجوع 5 ثواني (←)'), fwd: _T('تقديم 5 ثواني (→)'), mute: _T('كتم الصوت (M)'), unmute: _T('رجّع الصوت (M)'), fs: _T('ملء الشاشة (F)'), fsx: _T('خروج من ملء الشاشة (F)'), rate: _T('سرعة التشغيل') };
    C.innerHTML = `<div class="vp-hit"></div><div class="vp-fx" aria-hidden="true"></div><div class="vp-spin" aria-hidden="true"><div class="spin"></div></div>
      <button type="button" class="vp-big" aria-label="${lbl.play}">${VP_I.play}</button><div class="vp-grad" aria-hidden="true"></div>
      <div class="vp-bar"><div class="vp-prog" role="slider" tabindex="0" aria-label="${_T('مكان المقطع')}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div class="vp-track"><div class="vp-buf"></div><div class="vp-cur"></div><div class="vp-knob"></div></div><div class="vp-tip"></div></div>
        <div class="vp-row"><button type="button" class="vp-b vp-play" title="${lbl.play}" aria-label="${lbl.play}">${VP_I.play}</button>
          <button type="button" class="vp-b vp-back" title="${lbl.back}" aria-label="${lbl.back}">${VP_I.back}</button><button type="button" class="vp-b vp-fwd" title="${lbl.fwd}" aria-label="${lbl.fwd}">${VP_I.fwd}</button>
          <span class="vp-vol"><button type="button" class="vp-b vp-mute" title="${lbl.mute}" aria-label="${lbl.mute}">${VP_I.vol}</button><input class="vp-volr" type="range" min="0" max="1" step="0.05" aria-label="${_T('مستوى الصوت')}"></span>
          <span class="vp-time"><span class="vp-now">0:00</span> / <span class="vp-dur">0:00</span></span><span class="vp-sp"></span>
          <button type="button" class="vp-b vp-rate" title="${lbl.rate}" aria-label="${lbl.rate}" aria-haspopup="true" aria-expanded="false">1×</button>
          <button type="button" class="vp-b vp-fs" title="${lbl.fs}" aria-label="${lbl.fs}">${VP_I.fs}</button></div>
        <div class="vp-menu" role="menu" hidden>${VP_RATES.map(r => `<button type="button" role="menuitemradio" data-r="${r}">${r === 1 ? _T('عادي') : r + '×'}</button>`).join('')}</div></div>`;
    C.hidden = false; if (K) K.hidden = false;
    const $c = s => C.querySelector(s), big = $c('.vp-big'), pb = $c('.vp-play'), mb = $c('.vp-mute'), vr = $c('.vp-volr'), fb = $c('.vp-fs'), rb = $c('.vp-rate'), menu = $c('.vp-menu'), prog = $c('.vp-prog'), track = $c('.vp-track'),
      cur = $c('.vp-cur'), buf = $c('.vp-buf'), knob = $c('.vp-knob'), tip = $c('.vp-tip'), now = $c('.vp-now'), dur = $c('.vp-dur'), fx = $c('.vp-fx'), hit = $c('.vp-hit');
    let hideT = 0, fxT = 0, tapT = 0, lastTap = 0, shownAt = 0, drag = false, dead = false;
    const set = (b, i, l) => { b.innerHTML = VP_I[i]; b.title = l; b.setAttribute('aria-label', l); };
    const menuOff = () => { menu.hidden = true; rb.setAttribute('aria-expanded', 'false'); };
    // الأزرار تختفي بعد 2.5 ثانية بدون حركة وهو شغّال، وتبقى ظاهرة وهو واقف
    const show = () => { C.classList.remove('hide'); clearTimeout(hideT); hideT = setTimeout(() => { if (!v.paused && menu.hidden && !drag) C.classList.add('hide'); }, 2500); };
    const paint = () => { const p = !v.paused && !v.ended, i = v.ended ? 'again' : p ? 'pause' : 'play'; C.classList.toggle('playing', p); set(pb, i, p ? lbl.pause : lbl.play); big.innerHTML = VP_I[i]; big.setAttribute('aria-label', p ? lbl.pause : lbl.play); };
    const time = () => { const d = v.duration && isFinite(v.duration) ? v.duration : 0, t = v.currentTime || 0, f = d ? Math.min(1, t / d) : 0;
      cur.style.width = (f * 100) + '%'; knob.style.left = (f * 100) + '%'; now.textContent = vpT(t); dur.textContent = vpT(d);
      prog.setAttribute('aria-valuenow', Math.round(f * 100)); prog.setAttribute('aria-valuetext', vpT(t) + ' / ' + vpT(d));
      try { let e = 0; for (let i = 0; i < v.buffered.length; i++) if (v.buffered.start(i) <= t + .5) e = Math.max(e, v.buffered.end(i)); buf.style.width = (d ? Math.min(100, e * 100 / d) : 0) + '%'; } catch (e) {} };
    const vol = () => { const m = v.muted || v.volume === 0; set(mb, m ? 'mute' : 'vol', m ? lbl.unmute : lbl.mute); vr.value = v.muted ? 0 : v.volume; };
    const rate = () => { rb.textContent = (v.playbackRate === 1 ? '1' : v.playbackRate) + '×'; menu.querySelectorAll('[data-r]').forEach(b => { const on = +b.dataset.r === v.playbackRate; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); }); };
    const fsP = () => { const on = fsOn(); set(fb, on ? 'fsx' : 'fs', on ? lbl.fsx : lbl.fs); C.classList.toggle('isfs', on);
      if (on && screen.orientation && screen.orientation.lock && matchMedia('(pointer: coarse)').matches) screen.orientation.lock('landscape').catch(() => {}); };   // الجوال: ملء الشاشة بالعرض
    const flash = (txt, side) => { fx.textContent = txt; fx.className = 'vp-fx on ' + (side || 'c'); clearTimeout(fxT); fxT = setTimeout(() => { fx.className = 'vp-fx ' + (side || 'c'); }, 650); };
    const toggle = () => { if (v.paused || v.ended) { const p = v.play(); if (p && p.catch) p.catch(() => {}); } else v.pause(); show(); };
    const seek = s => { if (!v.duration || !isFinite(v.duration)) return; v.currentTime = Math.max(0, Math.min(v.duration - .2, (v.currentTime || 0) + s)); time(); show(); flash((s < 0 ? '⏪ ' : '⏩ ') + Math.abs(s) + ' ' + _T('ث'), s < 0 ? 'l' : 'r'); };
    const mute = () => { v.muted = !v.muted; if (!v.muted && v.volume === 0) v.volume = .6; vol(); show(); flash(v.muted ? '🔇' : '🔊'); };
    const P = lsGet('qg_vp', {}); if (P.v != null) v.volume = Math.max(0, Math.min(1, +P.v || 0)); if (P.m) v.muted = true; if (VP_RATES.indexOf(+P.r) >= 0) v.playbackRate = v.defaultPlaybackRate = +P.r;
    const save = () => lsSet('qg_vp', { v: v.volume, m: v.muted ? 1 : 0, r: v.playbackRate });
    // مكان المقطع: اضغط أو اسحب على الشريط
    const at = e => { const r = track.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / (r.width || 1))); };
    const tipAt = e => { const f = at(e), r = track.getBoundingClientRect(); tip.textContent = vpT(f * (v.duration || 0)); tip.style.left = (f * r.width + r.left - prog.getBoundingClientRect().left) + 'px'; };
    prog.addEventListener('pointerdown', e => { if (!v.duration) return; drag = true; prog.classList.add('drag'); try { prog.setPointerCapture(e.pointerId); } catch (x) {} v.currentTime = at(e) * v.duration; tipAt(e); time(); show(); e.preventDefault(); });
    prog.addEventListener('pointermove', e => { tipAt(e); if (drag && v.duration) { v.currentTime = at(e) * v.duration; time(); } });
    const up = () => { if (!drag) return; drag = false; prog.classList.remove('drag'); show(); };
    prog.addEventListener('pointerup', up); prog.addEventListener('pointercancel', up);
    // الضغط على المقطع نفسه
    hit.addEventListener('click', () => { if (C.dataset.touch === '1') return; if (!menu.hidden) return menuOff(); toggle(); });
    hit.addEventListener('dblclick', e => { if (C.dataset.touch === '1') return; e.preventDefault(); fsToggle(); });
    hit.addEventListener('pointerup', e => { if (e.pointerType !== 'touch') { C.dataset.touch = ''; return; } C.dataset.touch = '1'; if (!menu.hidden) return menuOff();
      const r = hit.getBoundingClientRect(), x = (e.clientX - r.left) / (r.width || 1), side = x < .38 ? -1 : x > .62 ? 1 : 0, t = Date.now();
      if (side && t - lastTap < 320) { clearTimeout(tapT); lastTap = 0; seek(5 * side); return; }   // ضغطتين على الطرف = 5 ثواني
      lastTap = t; clearTimeout(tapT);
      tapT = setTimeout(() => { if (C.classList.contains('hide') || !C.classList.contains('shown')) { shownAt = Date.now(); C.classList.add('shown'); show(); } else { C.classList.remove('shown'); if (!v.paused) C.classList.add('hide'); } }, side ? 320 : 0); });
    // اللمسة اللي أظهرت الأزرار ما تضغط الزر اللي طلع تحت إصبعه (زر التشغيل بالنص كان يوقّف المقطع)
    C.addEventListener('click', e => { if (Date.now() - shownAt < 450 && !e.target.closest('.vp-hit')) { e.stopPropagation(); e.preventDefault(); } }, true);
    C.addEventListener('pointermove', e => { if (e.pointerType !== 'touch') show(); });
    C.addEventListener('mouseleave', () => { if (!v.paused && menu.hidden && !drag) { clearTimeout(hideT); C.classList.add('hide'); } });
    big.onclick = toggle; pb.onclick = toggle; $c('.vp-back').onclick = () => seek(-5); $c('.vp-fwd').onclick = () => seek(5); mb.onclick = mute; fb.onclick = () => { fsToggle(); show(); };
    vr.oninput = () => { v.volume = +vr.value; v.muted = v.volume === 0; vol(); save(); show(); };
    rb.onclick = e => { e.stopPropagation(); menu.hidden = !menu.hidden; rb.setAttribute('aria-expanded', String(!menu.hidden)); show(); };
    menu.onclick = e => { const b = e.target.closest('[data-r]'); if (!b) return; v.playbackRate = v.defaultPlaybackRate = +b.dataset.r; rate(); save(); menuOff(); flash(rb.textContent); show(); };
    const ev = { play: () => { paint(); show(); }, pause: () => { paint(); show(); }, ended: () => { paint(); C.classList.remove('hide'); }, timeupdate: time, progress: time, durationchange: time,
      loadedmetadata: () => { time(); C.classList.add('ready'); }, volumechange: vol, ratechange: rate,
      waiting: () => C.classList.add('wait'), playing: () => C.classList.remove('wait'), canplay: () => C.classList.remove('wait'), seeked: () => C.classList.remove('wait') };
    Object.keys(ev).forEach(k => v.addEventListener(k, ev[k]));
    // الكيبورد — ما يشتغل وهو يكتب (تعليق، بحث…) ولا ونافذة مفتوحة فوق الصفحة
    const key = e => {
      if (dead || e.ctrlKey || e.metaKey || e.altKey || !box.isConnected) return;
      const t = e.target, tag = (t && t.tagName) || ''; if (t && (t.isContentEditable || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT')) return;
      if (document.querySelector('body > .modal, dialog[open]')) return;
      const c = e.code || '';
      if (c === 'KeyK' || (c === 'Space' && tag !== 'BUTTON' && tag !== 'A')) { e.preventDefault(); toggle(); flash(v.paused ? '❚❚' : '▶'); }
      else if (c === 'ArrowLeft' || c === 'ArrowRight') { e.preventDefault(); seek(c === 'ArrowLeft' ? -5 : 5); }
      else if (c === 'KeyJ' || c === 'KeyL') { e.preventDefault(); seek(c === 'KeyJ' ? -10 : 10); }
      else if (c === 'KeyF') { e.preventDefault(); fsToggle(); }
      else if (c === 'KeyM') { e.preventDefault(); mute(); }
    };
    document.addEventListener('keydown', key);
    paint(); time(); vol(); rate(); fsP();
    return { fs: fsP, destroy: () => { dead = true; document.removeEventListener('keydown', key); clearTimeout(hideT); clearTimeout(fxT); clearTimeout(tapT); Object.keys(ev).forEach(k => v.removeEventListener(k, ev[k])); } };
  }
  async function renderWatch(h) {
    vidStop();
    const hm = /^(af|at|sf|ss|ts|tf|tb|tq|tm|q|v)(\d{1,3})$/.exec(h) || [], k = hm[1], n = +hm[2], X = TK[k], fd = !!(X && X.tab === 'f'), L = k ? vidList(k) : [], cur = L.find(x => x.n === n);
    if (!cur) { location.replace('#sharh'); return; }
    // اسم المقطع: التأسيس = اسم الدرس · تدريب عبدالله = «تدريب النموذج 3» · سلمان = «شرح القسم 3»
    const what = fd ? esc(cur.label) : X ? _T`تدريب ${esc(cur.label)}` : _T`شرح ${esc(cur.label)}`;
    document.title = (fd ? _T('التأسيس: ') + cur.label : X ? _T('تدريب ') + cur.label : _T('شرح ') + cur.label) + ' | Q-Guide';
    const i = L.indexOf(cur), W = lsGet(VW_LS, {}); let prev = L[i - 1], next = L[i + 1];
    if ((k === 'ss' || k === 'ts') && !next) next = vidList(k === 'ss' ? 'sf' : 'tf')[0];   // 🧱 بعد آخر مهارة في الوحدة 0 → الدرس 1، وقبل الدرس 1 → آخر مهارة
    if ((k === 'sf' || k === 'tf') && !prev) prev = vidList(k === 'sf' ? 'ss' : 'ts')[QR_S.length - 1];
    // 🧱 التأسيس: «📘 قواعد الدرس» في مذكرة التأسيس + رجعة لدروسه · التدريب والشرح: «حل النموذج/القسم»
    const tpH = X ? '#sharh-' + X.page + '/' + X.tab : '';
    const hasQ = (k === 'af' || k === 'tb') && !isFree();   // 📝 الدرس له اختبار (دروس تأسيس اللفظي)
    const hasW = /^(ss|sf|ts|tf)$/.test(k) && !isFree() && !!(auth && auth.wbk) && !noFound();   // 📚 v123: اختبار كلمات درس تأسيس الكمي (بعد ما يشوفه، أو لو المقطع ما نزل)
    const solve = fd ? (hasQ ? _T`<a class="btn sm gold" href="#fq-${n}">📝 اختبر فهمك</a>` : '') + _T`<a class="btn sm${hasQ ? ' ghost' : ''}" href="${X.wb(n)}">📘 قواعد الدرس</a><a class="btn sm ghost" href="${tpH}">🧱 دروس التأسيس</a>`
      : k === 'at' ? _T`<a class="btn sm" href="#v${cur.m}${cur.q0 ? '@' + cur.q0 : ''}">✍️ حل أسئلة الجزء</a><a class="btn sm ghost" href="${tpH}">🏋️ التدريب</a>`   // 🏋️ v136: يفتح النموذج على أول سؤال في هالجزء
      : X ? _T`<a class="btn sm" href="#${X.sv}${n}">✍️ حل ${vLabel(X.sv, n)}</a><a class="btn sm ghost" href="${tpH}">🏋️ التدريب</a>` : _T`<a class="btn sm" href="#${k}${n}">✍️ حل ${vLabel(k, n)}</a>`;
    const teach = TEACHERS[X ? X.t : 0].name, sub = fd ? (k === 'ss' || k === 'ts' ? _T`المهارة ${n} من ${L.length}` : _T`الدرس ${n} من ${L.length}`) : k === 'at' ? _T`الجزء ${cur.p} من ${cur.of}` : X ? _T`${n} من ${L.length}` : `<bdi dir="ltr">${esc(cur.dur || '')}</bdi>`;
    const cmOk = !isFree() && !(fd && noFound());   // 💬 التعليقات: لكل مشترك يقدر يفتح المقطع (والفريق)
    // 🆓 الزائر (يوصل هنا لشرح القسم 1 بس): اللي بعده مقفل = زر يفتح نافذة الاشتراك وهو بمكانه (مو رابط يطلّعه للرئيسية)
    const fr = isFree(), lockd = key => fr && !freeVid(key), lockW = kk => kk === 'q' ? _T('شرح أقسام الكمي') : _T('شرح نماذج اللفظي');
    const ok2 = k === 'q' ? 'v' : 'q', o2 = ok2 + ':1', o2t = k === 'q' ? _T('📖 مقاطع اللفظي') : _T('📐 مقاطع الكمي');
    const head = X ? _T`<h2 class="h2">${X.head}${k === 'at' ? ' · ' + vLabel('v', cur.m) : ''}</h2><span class="wvhl"><a class="lnk2" href="${tpH}">👨‍🏫 صفحة المدرس</a><a class="lnk2" href="#sharh">👨‍🏫 المدرسين</a></span>`
      : _T`<h2 class="h2">${k === 'q' ? _T('📐 مقاطع الكمي') : _T('📖 مقاطع اللفظي')}</h2><span class="wvhl">${lockd(o2) ? `<button type="button" class="lnk2" data-lock="${lockW(ok2)}">${o2t} 🔒</button>` : `<a class="lnk2" href="#watch-${ok2}1">${o2t}</a>`}<a class="lnk2" href="#sharh-salman/t">👨‍🏫 صفحة المدرس</a></span>`;
    const nav = (x, t) => lockd(x.key) ? `<button type="button" class="btn sm ghost" data-lock="${lockW(k)}" title="${esc(x.label)}">${t.replace(/\s*[‹›]\s*/g, '')} 🔒</button>` : `<a class="btn sm ghost" href="#watch-${x.h}" title="${esc(x.label)}">${t}</a>`;
    const li = x => { const w = W[x.key] && W[x.key].w;
      if (lockd(x.key)) return _T`<button type="button" class="wvi lock" data-lock="${lockW(k)}"><b>${esc(x.label)}</b><small>🔒 للمشتركين</small></button>`;
      return `<a class="wvi${x === cur ? ' on' : ''}${w ? ' ok' : ''}" href="#watch-${x.h}"${x === cur ? ' aria-current="page"' : ''}><b>${fd ? x.n + '. ' : x.sl ? x.p + '. ' : ''}${esc(x.sl || x.label)}</b><small>${w ? _T('✓ شاهدته') : !fr && !vidHas(x.key) ? _T('⏳ قريباً') : X ? _T('لم تشاهده') : esc(x.dur || '')}</small></a>`; };
    app.innerHTML = topbar(_T`<span class="ttl">🎬 ${what}</span><span class="sp"></span>`, _T`<a class="ib" href="#" title="الرئيسية">→</a>`) +
      _T`<main class="wrap watch">
        <div class="wvbox" id="wvbox"><video id="wvv" playsinline preload="metadata" controlslist="nodownload noremoteplayback" disablepictureinpicture disableremoteplayback></video>
          <div class="vpc" id="vpc" hidden></div>
          <div class="wvmsg" id="wvmsg"><div class="spin"></div></div></div>
        <p class="vp-keys" id="vpkeys" hidden><span aria-hidden="true">⌨️</span> ${_T('اختصارات المقطع:')} <b>K</b> ${_T('تشغيل وإيقاف')} · <b>← →</b> ${_T('خمس ثواني')} · <b>F</b> ${_T('ملء الشاشة')} · <b>M</b> ${_T('كتم الصوت')}</p>
        <div class="wvbar"><div class="wvt"><b>${what}</b><span class="mut"><span class="wvteach">👨‍🏫 ${teach}</span> · ${sub}</span></div>
          <div class="wvact">${solve}${prev ? nav(prev, _T('‹ السابق')) : ''}${next ? nav(next, _T('التالي ›')) : ''}</div></div>
        ${hasQ ? _T`<a class="wvq" id="wvq" href="#fq-${n}"${W[cur.key] && W[cur.key].w ? '' : ' hidden'}><span class="wvqi" aria-hidden="true">📝</span><span class="wvqx"><b>خلّصت الدرس؟ اختبر فهمك</b><small>12 سؤال قصير، وبعد كل سؤال شرحه والقاعدة اللي تخصه</small></span><span class="wvqg" aria-hidden="true">${EN ? '›' : '‹'}</span></a>` : ''}
        ${hasW ? wdLesCard(k, n, !!(W[cur.key] && W[cur.key].w)) : ''}
        ${cmOk ? cmBox() : ''}
        <div class="wvhead">${head}</div>
        <div class="wvlist">${(k === 'at' ? L.filter(x => x.m === cur.m) : L).map(li).join('')}</div>
      </main>`;
    bindCtl(); window.scrollTo({ top: 0 }); if (cmOk) cmInit(cur.key);
    if (fr) { bindSub(app); app.querySelectorAll('[data-lock]').forEach(b => b.addEventListener('click', () => { try { $('#wvv').pause(); } catch (e) {} })); }   // 🆓 نافذة الاشتراك فوق المقطع: نوقّفه
    const box = $('#wvbox'), v = $('#wvv'), msg = $('#wvmsg');
    const say = (t, link) => { msg.innerHTML = `<div class="wvm">${t}${link || ''}</div>`; msg.hidden = false; };
    // ما انرفع للموقع للحين: «قريباً» لكل أحد (المقاطع داخل الموقع بس، ما فيه يوتيوب)
    const vpOff = () => { const c = $('#vpc'), k = $('#vpkeys'); if (c) c.hidden = true; if (k) k.hidden = true; };   // 🎬 ما فيه مقطع يشتغل: أزرار المشغّل تختفي
    const soon = t => { say(t); vpOff(); const lq = $('#wvlq'); if (lq) lq.hidden = false; };   // 📚 الدرس ما نزل: اختبار كلماته ينفتح
    if (X && isFree()) { say(fd ? _T('مقاطع التأسيس للمشتركين في الدورة.') : _T('مقاطع التدريب للمشتركين في الدورة.')); vpOff(); return; }
    if (!X && !(vidSub() || auth.role === 'admin' || freeVid(cur.key))) { say(_T('مقاطع الشرح للمشتركين في الدورة.')); vpOff(); return; }
    VID = { v, key: cur.key, sv: 0, fs: null, tries: 0 };
    box.oncontextmenu = e => { e.preventDefault(); return false; };
    // v116 (طلب المالك 19 نوفمبر 2026: «حركة الحقوق بالمقاطع شيلها»): ما فيه إيميل ولا رقم يتحرّك فوق المقطع
    // ملء الشاشة على الصندوق كامل · آيفون: ملء الشاشة حق الفيديو نفسه
    const fsOn = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
    const fsToggle = () => { if (fsOn()) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
      const f = box.requestFullscreen || box.webkitRequestFullscreen; if (f) { const p = f.call(box); if (p && p.catch) p.catch(() => { if (v.webkitEnterFullscreen) v.webkitEnterFullscreen(); }); } else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen(); };
    VID.ui = vpBuild(box, v, fsToggle, fsOn);   // 🎬 v137: أزرار المشغّل والاختصارات
    VID.fs = () => { box.classList.toggle('fs', fsOn()); if (VID && VID.ui) VID.ui.fs(); }; document.addEventListener('fullscreenchange', VID.fs); document.addEventListener('webkitfullscreenchange', VID.fs);
    // التقدّم: نكمّل من آخر مكان، و«شاهدته» لما يوصل 90%
    const st = () => { const A = lsGet(VW_LS, {}); return A[cur.key] || {}; };
    const put = o => { const A = lsGet(VW_LS, {}); A[cur.key] = Object.assign(A[cur.key] || {}, o); lsSet(VW_LS, A); };
    let st0w = st().w ? 1 : 0;   // شافه كامل قبل؟ (أول مرة يكمله: يروح لحسابه)
    const saveT = () => { if (!v.duration || !isFinite(v.duration)) return; const t = v.currentTime, done = t / v.duration > .9; put(Object.assign({ t: done ? 0 : Math.floor(t) }, done ? { w: 1 } : {}));
      if (done) { const a = document.querySelector('.wvi.on'); if (a && !a.classList.contains('ok')) { a.classList.add('ok'); a.querySelector('small').textContent = _T('✓ شاهدته'); } const q = $('#wvq'); if (q) q.hidden = false; const lq = $('#wvlq'); if (lq) lq.hidden = false; if (!st0w) { st0w = 1; skillsPushSoon(3000); } } };
    VID.sv = setInterval(saveT, 5000); v.onpause = saveT; v.onended = saveT;
    let want = st().t || 0;
    v.onloadedmetadata = () => { msg.hidden = true; if (want > 10 && want < v.duration - 5) v.currentTime = want; want = 0; };
    v.onerror = () => { if (!VID || VID.v !== v) return; if (VID.tries < 2) { VID.tries++; want = Math.floor(v.currentTime || want); load(); } else say(_T('تعذّر تشغيل المقطع. تأكد من النت وحدّث الصفحة.')); };
    const load = async () => {
      let r; try { r = await api({ op: 'vid_url', session: auth.session, v: cur.key }); } catch (e) { r = null; }
      if (!VID || VID.v !== v) return;
      if (r && r.error === 'missing') { soon(fd ? _T('الدرس هذا ينزل قريباً.') : X ? _T('التدريب هذا ينزل قريباً.') : _T('المقطع هذا ينزل للموقع قريباً. لين ينزل، حل أسئلته وشرح كل سؤال مع المرشد الذكي.')); return; }
      if (r && r.error === 'pkg') { auth.plan = 'train'; lsSet(LS.auth, auth); say(esc(r.msg || '')); upDlg(what); return; }   // 📦 باقته «التدريب»: الدرس من التأسيس
      if (!r || !r.ok) { say(esc((r && r.msg) || _T('تعذّر تشغيل المقطع. تأكد من النت وحدّث الصفحة.'))); return; }
      v.src = r.url; v.load();
    };
    load();
  }

  // ---------- 💬 تعليقات مقاطع المدرسين — v113، طلب المالك 16 نوفمبر 2026: «خانة تعليقات بالموقع في مقاطع التأسيس والتدريب عند كل معلم» ----------
  // تحت كل مقطع (#watch-…): المشترك يكتب سؤاله أو تعليقه، مدرس المقطع يرد (شارة «المدرس»)، والفريق يرد باسم «فريق Q-Guide».
  // يحذف: صاحب التعليق، ومدرس المقطع، والمالك (في كل المقاطع). الخادم: cm_list {v, before?} · cm_add {v, x, p?} · cm_del {id} (q-guide-api/src/comments.js)
  // الزائر ما يشوفها (المقاطع مقفلة عليه)، وصاحب باقة «التدريب» ما يشوف تعليقات دروس التأسيس.
  const CM_MAX = 1000, CM_TOP = 3, CM_GO = 'qg_cm_go';   // CM_TOP = كم تعليق يطلع قبل «عرض كل التعليقات» · CM_GO = تعليق نفتح عليه (من قائمة المدرس)
  let CM = null;   // {v, items, more, n, can: {post, mod}, me: {n, a, r, t}, all, rp = الرد مفتوح تحت هالتعليق, rpx = نص الرد}
  const cmLen = s => [...String(s || '').trim()].length;
  const cmAr = (n, one, two, few, many) => n === 1 ? one : n === 2 ? two : n <= 10 ? n + ' ' + few : n + ' ' + many;   // i18n:skip
  const cmAgo = t => { const s = Math.max(0, (Date.now() - t) / 1000), m = Math.floor(s / 60), h = Math.floor(m / 60), d = Math.floor(h / 24);   // i18n:skip
    const old = () => new Date(t).toLocaleDateString(EN ? 'en-GB' : 'ar-SA-u-ca-gregory-nu-latn', Object.assign({ day: 'numeric', month: EN ? 'short' : 'long', timeZone: 'Asia/Riyadh' }, new Date(t).getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}));
    if (EN) return s < 60 ? 'just now' : m < 60 ? enN(m, 'minute', 'minutes') + ' ago' : h < 24 ? enN(h, 'hour', 'hours') + ' ago' : d === 1 ? 'yesterday' : d < 7 ? d + ' days ago' : old();   // i18n:skip
    return s < 60 ? 'الحين' : m < 60 ? 'قبل ' + cmAr(m, 'دقيقة', 'دقيقتين', 'دقايق', 'دقيقة') : h < 24 ? 'قبل ' + cmAr(h, 'ساعة', 'ساعتين', 'ساعات', 'ساعة') : d === 1 ? 'أمس' : d < 7 ? 'قبل ' + cmAr(d, 'يوم', 'يومين', 'أيام', 'يوم') : old(); };   // i18n:skip
  const cmFull = t => new Date(t).toLocaleString(EN ? 'en-GB' : 'ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Riyadh' });
  // اسم الكاتب: المدرس = اسمه في صفحة المدرسين · الفريق (المالك أو مشرف) = «فريق Q-Guide» · الطالب = اسمه في ملفه
  const cmWho = c => c.r === 't' ? ((TEACHERS.find(x => x.id === c.t) || {}).name || c.n || '') : c.r === 'o' ? _T('فريق Q-Guide') : (c.n || _T('طالب'));
  const cmAv = (c, sz) => c.r === 't' ? `<span class="cmav tav" style="width:${sz}px;height:${sz}px;font-size:${Math.round(sz * .44)}px" aria-hidden="true">${esc(cmWho(c).charAt(0))}</span>`
    : c.r === 'o' ? `<img class="cmav av cmlogo" src="/assets/logo.png" width="${sz}" height="${sz}" alt="">` : avatarHtml(c.a, c.n, sz);
  const cmBox = () => _T`<section class="cmw" id="cmw" aria-labelledby="cmh"><h3 class="cmh" id="cmh">💬 التعليقات <small class="cmn" id="cmn" hidden></small></h3>
      <div id="cmf0"></div><div class="cml" id="cml"><div class="cmld" role="status" aria-label="نحمّل التعليقات"><div class="spin"></div></div></div></section>`;
  function cmFormHtml(id, p) {   // p = رد على تعليق (0 = تعليق جديد)
    const me = CM.me || {}, ph = p ? _T('اكتب ردك…') : me.r === 's' ? _T('اكتب سؤالك أو تعليقك عن المقطع…') : _T('اكتب تعليقك للطلاب…');
    const hint = me.r === 's' ? _T('يظهر لكل المشتركين باسمك وصورتك.') : me.r === 't' ? _T('يظهر للطلاب باسمك وشارة «المدرس».') : _T('يظهر للطلاب باسم «فريق Q-Guide».');
    return `<form class="cmf${p ? ' cmrp on' : ''}" id="${id}" data-p="${p || 0}" novalidate>${p ? '' : cmAv(me, 38)}<div class="cmfb">
        <textarea rows="${p ? 2 : 1}" dir="auto" placeholder="${ph}" aria-label="${p ? _T('ردك') : _T('تعليقك')}"></textarea>
        <div class="cmfa"><small class="cmhint">${hint}</small><span class="cmc" aria-live="polite"></span><span class="cmbt"><button type="button" class="btn sm ghost cmno">${_T('إلغاء')}</button><button type="submit" class="btn sm cmgo" disabled>${p ? _T('رد') : _T('انشر')}</button></span></div>
        <p class="cmst" role="alert" hidden></p></div></form>`;
  }
  const cmSt = (f, t) => { const s = f && f.querySelector('.cmst'); if (s) { s.hidden = !t; s.textContent = t || ''; } };
  function cmBindForm(f) {
    const ta = f.querySelector('textarea'), go = f.querySelector('.cmgo'), cc = f.querySelector('.cmc'), p = +f.dataset.p || 0;
    const upd = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 2, 260) + 'px';
      const n = cmLen(ta.value); go.disabled = !n || n > CM_MAX || !!(CM && CM.busy);
      cc.textContent = n > CM_MAX - 150 ? `${n} / ${CM_MAX}` : ''; cc.classList.toggle('over', n > CM_MAX);
      if (p && CM) CM.rpx = ta.value; else if (ta.value) f.classList.add('on'); };
    ta.oninput = upd; ta.onfocus = () => f.classList.add('on');
    ta.onblur = () => setTimeout(() => { if (!p && !ta.value.trim() && document.activeElement !== ta && !f.contains(document.activeElement)) f.classList.remove('on'); }, 160);
    ta.onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (!go.disabled) cmPost(f); } else if (e.key === 'Escape' && p) { e.preventDefault(); cmReply(0); } };
    f.querySelector('.cmno').onclick = () => { cmSt(f, ''); if (p) return cmReply(0); ta.value = ''; upd(); f.classList.remove('on'); ta.blur(); };
    f.onsubmit = e => { e.preventDefault(); cmPost(f); };
    upd();
  }
  async function cmInit(v) {
    const S = CM = { v, items: [], more: false, n: 0, can: {}, me: {}, all: 0, rp: 0, rpx: '', busy: 0, ld: 0 };
    let r = null; try { r = await api({ op: 'cm_list', session: auth.session, v }); } catch (e) {}
    if (CM !== S) return; const W = $('#cmw'), L = $('#cml'); if (!W || !L) return;
    if (!r || !r.ok) {
      if (r && /^(locked|pkg|video|session|kicked)$/.test(r.error || '')) { W.remove(); CM = null; return; }   // مقفل عليه (أو الجلسة انتهت: النبضة تتكفّل)
      L.innerHTML = _T`<p class="cmempty">ما قدرت أحمّل التعليقات. <button type="button" class="lnk2" id="cmre">جرّب مرة ثانية</button></p>`; $('#cmre').onclick = () => { L.innerHTML = '<div class="cmld"><div class="spin"></div></div>'; cmInit(v); }; return; }
    Object.assign(S, { items: r.items || [], more: !!r.more, n: r.n || 0, can: r.can || {}, me: r.me || {} });
    const f0 = $('#cmf0'); if (f0) { f0.innerHTML = S.can.post ? cmFormHtml('cmf', 0) : _T('<p class="cmnote">حسابك للمتابعة فقط، فما تقدر تكتب تعليقات.</p>'); const f = $('#cmf'); if (f) cmBindForm(f); }
    let go = 0; try { go = +sessionStorage.getItem(CM_GO) || 0; sessionStorage.removeItem(CM_GO); } catch (e) {}
    if (go && S.items.some(c => c.id === go)) S.all = 1;
    cmPaint();
    if (go) setTimeout(() => { if (CM !== S) return; const el = $('#cm-' + go) || W; el.scrollIntoView({ block: 'center', behavior: 'smooth' }); cmFlash(go); }, 250);
  }
  function cmItem(c, reps) {
    const one = (x, rp) => `<article class="cmi r-${x.r}${rp ? ' cmrp' : ''}${x.mine ? ' me' : ''}" id="cm-${x.id}">${cmAv(x, rp ? 30 : 38)}<div class="cmb">
        <div class="cmm"><b class="cmnm">${esc(cmWho(x))}</b>${x.r === 't' ? `<span class="cmtag t">${_T('المدرس')}</span>` : ''}${x.mine && x.r === 's' ? `<span class="cmtag me">${_T('أنت')}</span>` : ''}<time datetime="${new Date(x.at).toISOString()}" title="${esc(cmFull(x.at))}">${cmAgo(x.at)}</time></div>
        <p class="cmx" dir="auto">${esc(x.x)}</p>
        <div class="cma">${CM.can.post ? `<button type="button" class="cmab" data-rp="${x.p || x.id}">${_T('رد')}</button>` : ''}${x.cd ? `<button type="button" class="cmab dl" data-del="${x.id}">${_T('حذف')}</button>` : ''}</div></div></article>`;
    const open = CM.rp === c.id;
    return `<div class="cmt">${one(c, 0)}${reps.length || open ? `<div class="cmrs">${reps.map(x => one(x, 1)).join('')}${open ? cmFormHtml('cmrf', c.id) : ''}</div>` : ''}</div>`;
  }
  function cmPaint() {
    const L = $('#cml'); if (!L || !CM) return;
    const tops = CM.items.filter(c => !c.p).sort((a, b) => b.id - a.id), reps = {};
    CM.items.filter(c => c.p).sort((a, b) => a.id - b.id).forEach(c => { (reps[c.p] = reps[c.p] || []).push(c); });
    const n = $('#cmn'); if (n) { n.hidden = !CM.n; n.textContent = CM.n; }
    if (!tops.length) { L.innerHTML = `<p class="cmempty">${CM.me.r === 's' ? _T('ما فيه تعليقات على هذا المقطع للحين. اكتب سؤالك أو تعليقك، ومدرس المقطع يشوفه ويرد عليك هنا.') : _T('ما فيه تعليقات على هذا المقطع للحين.')}</p>`; return; }
    const show = CM.all ? tops : tops.slice(0, CM_TOP);
    if (CM.rp && !show.some(c => c.id === CM.rp)) { CM.rp = 0; CM.rpx = ''; }
    L.innerHTML = show.map(c => cmItem(c, reps[c.id] || [])).join('')
      + (!CM.all && (tops.length > CM_TOP || CM.more) ? `<button type="button" class="btn sm ghost cmmore" id="cmall">${_T`عرض كل التعليقات (${CM.n})`}</button>` : '')
      + (CM.all && CM.more ? `<button type="button" class="btn sm ghost cmmore" id="cmold">${_T('عرض تعليقات أقدم')}</button>` : '');
    L.querySelectorAll('[data-rp]').forEach(b => { b.onclick = () => cmReply(+b.dataset.rp); });
    L.querySelectorAll('[data-del]').forEach(b => { b.onclick = () => cmDelete(+b.dataset.del); });
    const all = $('#cmall'); if (all) all.onclick = () => { CM.all = 1; if (tops.length <= CM_TOP && CM.more) cmMore(); else cmPaint(); };
    const old = $('#cmold'); if (old) old.onclick = cmMore;
    const rf = $('#cmrf'); if (rf) { const ta = rf.querySelector('textarea'); ta.value = CM.rpx || ''; cmBindForm(rf); if (CM.rpFocus) { CM.rpFocus = 0; ta.focus(); } }
  }
  function cmFlash(id) { const el = $('#cm-' + id); if (!el) return; el.classList.remove('go'); void el.offsetWidth; el.classList.add('go'); setTimeout(() => el.classList.remove('go'), 2600); }
  function cmReply(id) {
    if (!CM) return;
    if (id && CM.rp === id) { const ta = $('#cmrf textarea'); if (ta) ta.focus(); return; }
    CM.rp = id; CM.rpx = ''; CM.rpFocus = !!id; cmPaint();
    const f = id && $('#cmrf'); if (f) f.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  async function cmPost(f) {
    const S = CM, ta = f.querySelector('textarea'), go = f.querySelector('.cmgo'), p = +f.dataset.p || 0, x = ta.value.trim();
    if (!S || !x || S.busy) return;
    if (cmLen(x) > CM_MAX) { cmSt(f, _T('التعليق طويل، اختصره لين 1000 حرف.')); return; }
    S.busy = 1; go.disabled = true; go.textContent = _T('ينشر…'); cmSt(f, '');
    let r = null; try { r = await api({ op: 'cm_add', session: auth.session, v: S.v, x, p: p || undefined }); } catch (e) {}
    if (CM !== S) return; S.busy = 0; go.textContent = p ? _T('رد') : _T('انشر');
    if (!r || !r.ok) { go.disabled = false; cmSt(f, (r && r.msg) || _T('ما انرسل. تأكد من النت وجرّب مرة ثانية.')); return; }
    if (!S.items.some(c => c.id === r.item.id)) { S.items.push(r.item); S.n = (S.n || 0) + 1; }
    CMR.at = {};   // قائمة «💬 تعليقات الطلاب» (المدرس والمالك) تتحدّث لما يرجع لها
    if (p) { S.rp = 0; S.rpx = ''; } else { ta.value = ''; ta.dispatchEvent(new Event('input')); f.classList.remove('on'); ta.blur(); }
    cmPaint(); cmFlash(r.item.id);
  }
  async function cmMore() {
    const S = CM; if (!S || S.ld) return;
    const tops = S.items.filter(c => !c.p), before = tops.length ? Math.min.apply(null, tops.map(c => c.id)) : 0;
    S.ld = 1; const b = $('#cmold') || $('#cmall'); if (b) { b.disabled = true; b.textContent = _T('لحظة…'); }
    let r = null; try { r = await api({ op: 'cm_list', session: auth.session, v: S.v, before }); } catch (e) {}
    if (CM !== S) return; S.ld = 0;
    if (!r || !r.ok) { toast((r && r.msg) || _T('ما قدرت أحمّل التعليقات. جرّب مرة ثانية.')); cmPaint(); return; }
    const have = new Set(S.items.map(c => c.id)); (r.items || []).forEach(c => { if (!have.has(c.id)) S.items.push(c); });
    S.more = !!r.more; S.all = 1; cmPaint();
  }
  async function cmDelete(id) {
    const S = CM, c = S && S.items.find(x => x.id === id); if (!c) return;
    const nr = c.p ? 0 : S.items.filter(x => x.p === id).length, who = cmWho(c);
    const q = c.mine ? (nr ? _T('تحذف تعليقك؟ والردود اللي عليه تنحذف معه.') : _T('تحذف تعليقك؟')) : nr ? _T`تحذف تعليق ${who}؟ والردود اللي عليه تنحذف معه.` : _T`تحذف تعليق ${who}؟`;
    if (!await QGDlg.confirm(q, { ok: _T('حذف'), danger: true })) return;
    let r = null; try { r = await api({ op: 'cm_del', session: auth.session, id }); } catch (e) {}
    if (CM !== S) return;
    if (!r || (!r.ok && r.error !== 'gone')) { toast((r && r.msg) || _T('ما انحذف. تأكد من النت وجرّب مرة ثانية.')); return; }
    S.items = S.items.filter(x => x.id !== id && x.p !== id); S.n = Math.max(0, (S.n || 0) - 1 - nr); if (S.rp === id) { S.rp = 0; S.rpx = ''; } CMR.at = {};
    cmPaint(); toast(_T('انحذف التعليق ✓'));
  }

  // ---------- 👨‍🏫 الشرح والمدرسين: كل مدرس له صفحة بقسمين — 🧱 التأسيس و🏋️ التدريب ----------
  const TEACHERS = [
    { id: 'salman', name: _T('سلمان الفرج'), s: ['q', 'v'], on: 1, href: '#sharh-salman', note: _T('تأسيس وتدريب') },
    { id: 'abdullah', name: _T('عبدالله الشمراني'), s: ['v'], on: 1, href: '#sharh-abdullah', note: _T('تأسيس وتدريب') },
    { id: 'talal', name: _T('طلال وايل'), s: ['q', 'v'], on: 1, href: '#sharh-talal', note: _T('تأسيس وتدريب') },
  ];
  const SUBJ = { q: _T('الكمي'), v: _T('اللفظي') };
  function renderSharh() {
    document.title = _T('الشرح والمدرسين | Q-Guide');
    // بطاقة المدرس اللي له صفحة: رابط لصفحته (التأسيس والتدريب)
    const tcard = t => { const tag = t.href ? 'a' : 'div';
      return `<${tag} class="tch${t.on ? ' on' : ' soon'}${t.href ? ' go' : ''}"${t.href ? ` href="${t.href}"` : ''}><span class="tav" aria-hidden="true">${t.name[0]}</span>
      <span class="ttx"><b>${t.name}</b><span>${t.s.length > 1 ? _T('الكمي واللفظي') : SUBJ[t.s[0]]}${t.note ? ' · ' + t.note : ''}</span></span><span class="tst">${t.href ? _T('افتح ‹') : t.on ? _T('✓ موجود') : _T('⏳ قريباً')}</span></${tag}>`; };
    app.innerHTML = topbar(_T`<span class="ttl">👨‍🏫 الشرح والمدرسين</span><span class="sp"></span>`, _T`<a class="ib" href="#" title="الرئيسية">→</a>`) +
      _T`<main class="wrap sharh">
        <div class="hero"><div><h1>الشرح والمدرسين</h1><p>كل مدرس له صفحة فيها قسمين: 🧱 التأسيس يبدأ معك من القواعد، و🏋️ التدريب يشرح لك الأسئلة. ${salOn() ? _T('سلمان الفرج للكمي واللفظي، وعبدالله الشمراني للفظي.') : _T('طلال وايل للكمي واللفظي، وعبدالله الشمراني للفظي.')}</p></div></div>
        <div class="tchs">${TEACHERS.filter(t => t.id !== 'salman' || salOn()).map(tcard).join('')}</div></main>`;   // 🙈 v137: بطاقة سلمان للمشترك والمالك بس
    bindCtl(); window.scrollTo({ top: 0 });
  }
  // 👨‍🏫 صفحة المدرس (سلمان الفرج · عبدالله الشمراني): قسمين — 🧱 التأسيس (دروس داخل الموقع لكل المشتركين) و🏋️ التدريب
  //    سلمان: التأسيس = دروس «قواعد الكمي» الـ24 (sf) · التدريب = شرح الأقسام والنماذج (يوتيوب أو داخل الموقع مثل قبل)
  //    عبدالله: التأسيس = 4 دروس اللفظي (af) · التدريب = النماذج الـ14 (at)
  const TP = {
    salman: { t: 0, ls: 'qg_tp_sal', fk: 'sf', fn: QR_S.length + QR_L.length, pre: QR_S.length, wb: 'tq', ft: _T('تأسيس الكمي'), desc: _T('مدرس الكمي واللفظي. يأسّسك في قواعد الكمي درس درس، ويشرح لك أقسام الكمي ونماذج اللفظي.') },
    // 👨‍🏫 طلال وايل: تأسيس الكمي (نفس دروس سلمان: ts + tf) + تأسيس اللفظي (نفس دروس عبدالله: tb، ومعها اختباراتها) · التدريب: أقسام الكمي tq + نماذج اللفظي tm
    talal: { t: 2, ls: 'qg_tp_tal', fk: 'tf', fn: QR_S.length + QR_L.length + ABD.found.length, pre: QR_S.length, wb: 'tq', ft: _T('التأسيس'), desc: _T('مدرس الكمي واللفظي. يأسّسك في قواعد الكمي واللفظي درس درس، ويدرّبك على أقسام الكمي ونماذج اللفظي.') },
    abdullah: { t: 1, ls: 'qg_tp_abd', fk: 'af', fn: ABD.found.length, wb: 'tv', quiz: 1, ft: _T('تأسيس اللفظي'), desc: _T('مدرس اللفظي. يبدأ معك من الأساس بطريقة حل كل نوع من أسئلة اللفظي الأربعة، وبعدها يدرّبك على النماذج.') },
  };
  function renderTeach(id, tabHint) {
    const C = TP[id], t = TEACHERS[C.t]; document.title = t.name + ' | Q-Guide';
    const W = lsGet(VW_LS, {}), free = isFree(), adm = auth.role === 'admin', seen = k => W[k] && W[k].w, pkl = noFound();   // 📦 pkl = باقته «التدريب»: التأسيس مقفل (يفتح نافذة الترقية)
    const fkeys = id === 'talal' ? QR_S.map((_, i) => 'ts:' + (i + 1)).concat(QR_L.map((_, i) => 'tf:' + (i + 1)), ABD.found.map(n => 'tb:' + n))
      : Array.from({ length: C.fn }, (_, i) => C.pre ? (i < C.pre ? 'ss:' + (i + 1) : C.fk + ':' + (i - C.pre + 1)) : C.fk + ':' + (i + 1)), fUp = fkeys.filter(vidHas).length, fSeen = fkeys.filter(seen).length;
    // حالة كل درس: الزائر 🔒 (يفتح نافذة الاشتراك) · شاهده ✓ · انرفع ▶ · ما انرفع ⏳
    // 📝 اختبار الدرس (دروس عبدالله): زر جنب كل درس فيه أفضل نتيجة للطالب
    const quiz = (n, on = C.quiz) => { if (!on) return ''; const B = fqBest(n);
      if (free) return _T`<button type="button" class="tlq lock" data-lock="اختبارات التأسيس" data-pk="full"><span class="tlqi" aria-hidden="true">📝</span><span class="tlqx"><b>اختبار الدرس</b><small>🔒 للمشتركين</small></span></button>`;
      if (pkl) return _T`<button type="button" class="tlq lock" data-up="اختبارات التأسيس"><span class="tlqi" aria-hidden="true">📝</span><span class="tlqx"><b>اختبار الدرس</b><small>🔒 باقة التأسيس</small></span></button>`;
      return _T`<a class="tlq${B ? (B.best >= FQ_PASS ? ' ok' : ' mid') : ''}" href="#fq-${n}"><span class="tlqi" aria-hidden="true">${B && B.best >= FQ_PASS ? '✓' : '📝'}</span><span class="tlqx"><b>اختبار الدرس</b><small>${B ? _T`أفضل نتيجة لك <bdi dir="ltr">${B.best}/${B.n}</bdi>` : _T('12 سؤال تتأكد فيها من فهمك')}</small></span></a>`; };
    const lesson0 = (n, fk = C.fk) => { const key = fk + ':' + n, w = seen(key), has = vidHas(key) || adm, R = fk === 'ss' || fk === 'ts' ? QR_S[n - 1] : QR_L[n - 1];   // ss/ts: مهارات الوحدة 0
      const qk = /^(ss|sf|ts|tf)$/.test(fk), ar = qk ? R[0] : PART_AR[n], en = qk ? R[1] : ABD.en[n];   // تأسيس الكمي: أسماء قواعد الكمي · تأسيس اللفظي: أجزاء مذكرة اللفظي
      const body = `<span class="tln" aria-hidden="true">${n}</span><span class="tlx"><b>${EN ? en : ar}</b>${EN ? '' : `<small dir="ltr">${en}</small>`}</span>`;
      if (free) return _T`<button type="button" class="tle lock" data-lock="${C.ft}" data-pk="full">${body}<span class="tls">🔒 للمشتركين</span></button>`;
      if (pkl) return _T`<button type="button" class="tle lock" data-up="${C.ft}">${body}<span class="tls">🔒 باقة التأسيس</span></button>`;
      if (!has) return _T`<div class="tle soon" aria-disabled="true">${body}<span class="tls">⏳ قريباً</span></div>`;
      return _T`<a class="tle${w ? ' ok' : ''}" href="#watch-${fk}${n}">${body}<span class="tls">${w ? _T('✓ شاهدته') : _T('▶ شاهد الدرس')}</span></a>`; };
    const lesson = (n, fk) => C.quiz || fk === 'tb' ? `<div class="tlw">${lesson0(n, fk)}${quiz(n, 1)}</div>` : lesson0(n, fk);   // تأسيس اللفظي: كل درس معه اختباره
    const unitH = (no, u) => `<h3 class="tpu"><span class="tpun" aria-hidden="true">${no}</span>${EN ? u[1] : u[0]}<small>${EN ? 'Unit ' + no : _T`الوحدة ${no}`}</small></h3>`;
    const qUnits = (sk, lk) => unitH(0, QR_S_U) + `<div class="tles">${QR_S.map((x, i) => lesson(i + 1, sk)).join('')}</div>` + QR_U.map((u, ui) => unitH(ui + 1, u) + `
          <div class="tles">${QR_L.map((x, i) => x[3] === ui + 1 ? lesson(i + 1, lk) : '').join('')}</div>`).join('');
    const qN = EN ? '5 skills + 24 lessons' : '5 مهارات و24 درس';   // i18n:skip
    const lessons = id === 'salman' ? qUnits('ss', 'sf')
      : id === 'talal' ? _T`<h3 class="tsub">📐 الكمي <small>${qN}</small></h3>` + qUnits('ts', 'tf') + _T`<h3 class="tsub">📖 اللفظي <small>4 دروس</small></h3>` + `<div class="tles wq">${ABD.found.map(n => lesson(n, 'tb')).join('')}</div>`
      : `<div class="tles${C.quiz ? ' wq' : ''}">${ABD.found.map(n => lesson(n)).join('')}</div>`;
    const pct = Math.round(fSeen * 100 / C.fn), fN = C.pre ? (EN ? C.pre + ' skills + ' + (C.fn - C.pre) + ' lessons' : C.pre + ' مهارات و' + (C.fn - C.pre) + ' درس') : EN ? enN(C.fn, 'lesson', 'lessons') : C.fn + (C.fn <= 10 ? ' دروس' : ' درس');   // i18n:skip
    const fUpg = pkl ? _T`<div class="tpup"><span class="tpup-i" aria-hidden="true">🔒</span><div class="tpup-t"><b>التأسيس ضمن باقة «التأسيس والتدريب»</b><span>باقتك الحين «التدريب». رقّها وتنفتح لك دروس التأسيس واختباراتها ومذكرتا التأسيس.</span></div><button type="button" class="btn gold sm" data-up="${C.ft}">⬆️ رقّ باقتك</button></div>` : '';
    const fSoon = pkl ? '' : !fUp && !adm ? _T`<div class="tpsoon"><b>⏳ التأسيس ينزل قريباً</b><span>${t.name} يشرح ${C.ft} درس درس (${fN}). لين ينزل، ابدأ من <a href="#wb-${C.wb}">مذكرة التأسيس</a>.</span></div>` : '';
    const WBS = id === 'talal' ? [['tq', _T('📘 مذكرة الكمي')], ['tv', _T('📘 مذكرة اللفظي')]] : [[C.wb, _T('📘 مذكرة التأسيس')]];   // طلال: مذكرتا التأسيس
    const wbBtn = ([w, lab]) => free ? `<button type="button" class="btn sm ghost" data-lock="${C.ft}" data-pk="full">${lab} 🔒</button>` : pkl ? `<button type="button" class="btn sm ghost" data-up="${C.ft}">${lab} 🔒</button>` : `<a class="btn sm ghost" href="#wb-${w}">${lab}</a>`;
    const fBar = _T`<div class="tpbar"><div class="tpbt"><b>${C.ft}</b><span>${free || pkl ? (id === 'salman' ? _T`${fN}: كل قواعد الكمي من الأساس` : id === 'talal' ? _T`${fN}: قواعد الكمي واللفظي من الأساس` : _T('4 دروس: طريقة حل كل نوع من أسئلة اللفظي')) : fSeen ? _T`شاهدت ${fSeen} من ${C.fn}` : fUp ? _T('ابدأ بالدرس الأول، وكل درس يجهّزك لنوع من الأسئلة') : _T`${fN} بنفس ترتيب مذكرة التأسيس`}</span></div>
      ${free || pkl || !fUp ? '' : `<i class="pg" aria-hidden="true"><span style="width:${pct}%"></span></i>`}${WBS.length > 1 ? `<span class="tpwbs">${WBS.map(wbBtn).join('')}</span>` : wbBtn(WBS[0])}</div>`;
    // 🏋️ التدريب — سلمان: الأقسام والنماذج · عبدالله: النماذج الـ14 داخل الموقع (at)
    let tN, tPane;
    if (id === 'salman') {
      const item = (k, n) => { const y = ytFor(k + n); if (!y) return ''; const w = seen(k + ':' + n), lab = vLabel(k, n);   // 🎬 داخل الموقع بس (مثل بطاقات عبدالله وطلال)
        if (free && !freeVid(k + ':' + n)) return _T`<button type="button" class="wvi lock" data-lock="${k === 'q' ? _T('شرح أقسام الكمي') : _T('شرح نماذج اللفظي')}"><b>${lab}</b><small>🔒 للمشتركين</small></button>`;
        if (free) return `<a class="wvi${w ? ' ok' : ''}" href="${y.url}"><b>${lab}</b><small>${w ? _T('✓ شاهدته') : `▶ <bdi dir="ltr">${esc(y.dur || '')}</bdi> · <span class="wvfree">${_T('مجاني')}</span>`}</small></a>`;   // 🆓 شرح القسم 1 للزائر
        if (y.soon && !adm) return _T`<div class="wvi dis" aria-disabled="true"><b>${lab}</b><small>⏳ قريباً</small></div>`;
        return `<a class="wvi${w ? ' ok' : ''}" href="${y.url}"><b>${lab}</b><small>${w ? _T('✓ شاهدته') : `▶ <bdi dir="ltr">${esc(y.dur || '')}</bdi>`}</small></a>`; };
      const qn = YT.q.v.map((_, i) => i + 1), vn = YT.v.v.map((_, i) => i + 1);
      tN = EN ? enN(qn.length + vn.length, 'video', 'videos') : (qn.length + vn.length) + ' مقطع';   // i18n:skip
      tPane = _T`<h3 class="tsub">📐 الكمي <small>14 قسم</small></h3><div class="wvlist">${qn.map(n => item('q', n)).join('')}</div>
          <h3 class="tsub">📖 اللفظي <small>14 نموذج + الأسئلة الجديدة</small></h3><div class="wvlist">${vn.map(n => item('v', n)).join('')}</div>`;
    } else if (id === 'talal') {   // 👨‍🏫 طلال: أقسام الكمي tq + نماذج اللفظي tm (داخل الموقع بس)
      const K = Array.from({ length: 14 }, (_, i) => 'tq:' + (i + 1)).concat(Array.from({ length: 15 }, (_, i) => 'tm:' + (i + 1))), tUp = K.filter(vidHas).length;
      const it = (k, sb, n) => { const key = k + ':' + n, w = seen(key), lab = vLabel(sb, n);
        if (free) return _T`<button type="button" class="wvi lock" data-lock="${sb === 'q' ? _T('تدريب الكمي') : _T('تدريب اللفظي')}"><b>${lab}</b><small>🔒 للمشتركين</small></button>`;
        if (!vidHas(key) && !adm) return _T`<div class="wvi dis" aria-disabled="true"><b>${lab}</b><small>⏳ قريباً</small></div>`;
        return _T`<a class="wvi${w ? ' ok' : ''}" href="#watch-${k}${n}"><b>${lab}</b><small>${w ? _T('✓ شاهدته') : _T('▶ شاهد التدريب')}</small></a>`; };
      tN = EN ? enN(K.length, 'video', 'videos') : K.length + ' مقطع';   // i18n:skip
      tPane = (!tUp && !adm ? _T`<div class="tpsoon"><b>⏳ التدريب ينزل قريباً</b><span>تدريب الأستاذ طلال على أقسام الكمي ونماذج اللفظي.${salOn() ? _T` لين ينزل، الشرح موجود عند <a href="#sharh-salman/t">سلمان الفرج</a>.` : ''}</span></div>` : '')
        + _T`<h3 class="tsub">📐 الكمي <small>14 قسم</small></h3>` + `<div class="wvlist tpmods">${Array.from({ length: 14 }, (_, i) => it('tq', 'q', i + 1)).join('')}</div>`
        + _T`<h3 class="tsub">📖 اللفظي <small>14 نموذج + الأسئلة الجديدة</small></h3>` + `<div class="wvlist tpmods">${Array.from({ length: 15 }, (_, i) => it('tm', 'v', i + 1)).join('')}</div>`;
    } else {
      // 🏋️ v136: كل نموذج أجزاء (بنفس سكربتات الشرح)، ولكل جزء مقطعه
      const tUp = ABD_P.filter(x => vidHas('at:' + x.n)).length;
      const prt = x => { const key = 'at:' + x.n, w = seen(key), lab = x.p + '. ' + abdPart(x.s);
        if (free) return _T`<button type="button" class="wvi lock" data-lock="تدريب اللفظي"><b>${lab}</b><small>🔒 للمشتركين</small></button>`;
        if (!vidHas(key) && !adm) return _T`<div class="wvi dis" aria-disabled="true"><b>${lab}</b><small>⏳ قريباً</small></div>`;
        return _T`<a class="wvi${w ? ' ok' : ''}" href="#watch-at${x.n}"><b>${lab}</b><small>${w ? _T('✓ شاهدته') : _T('▶ شاهد التدريب')}</small></a>`; };
      const mod = n => { const ps = ABD_P.filter(x => x.m === n); return `<h3 class="tsub">${vLabel('v', n)} <small>${abdN(ps.length)}</small></h3><div class="wvlist tpmods">${ps.map(prt).join('')}</div>`; };
      tN = EN ? enN(ABD.models, 'model', 'models') : ABD.models + ' نموذج';   // i18n:skip
      tPane = (!tUp && !adm ? _T`<div class="tpsoon"><b>⏳ التدريب ينزل قريباً</b><span>تدريب الأستاذ عبدالله على النماذج الـ14.${salOn() ? _T` لين ينزل، شرح النماذج موجود عند <a href="#sharh-salman/t">سلمان الفرج</a>.` : ''}</span></div>` : '')
        + Array.from({ length: ABD.models }, (_, i) => mod(i + 1)).join('');
    }
    // القسم: من الرابط (/f أو /t) · وإلا آخر واحد فتحه · وإلا التأسيس (سلمان: التدريب لين ينزل تأسيسه)
    const last = lsGet(C.ls, ''); let tab = tabHint || (pkl ? 't' : last === 'f' || last === 't' ? last : id === 'salman' && !fUp ? 't' : 'f');   // 📦 باقة «التدريب»: يفتح على التدريب
    app.innerHTML = topbar(_T`<span class="ttl">👨‍🏫 ${t.name}</span><span class="sp"></span>`, _T`<a class="ib" href="#sharh" title="المدرسين">→</a>`) +
      _T`<main class="wrap sharh tpage">
        <div class="tphead"><span class="tav" aria-hidden="true">${t.name[0]}</span>
          <div class="tphx"><h1>${t.name}</h1><p>${C.desc}</p></div></div>
        <div class="tabs tptabs" role="tablist" aria-label="أقسام المدرس">
          <button type="button" role="tab" id="tpt-f" aria-controls="tp-f">🧱 التأسيس <small>${fN}</small></button>
          <button type="button" role="tab" id="tpt-t" aria-controls="tp-t">🏋️ التدريب <small>${tN}</small></button>
        </div>
        <section class="tppane" id="tp-f" role="tabpanel" aria-labelledby="tpt-f">${fUpg}${fSoon}${fBar}${lessons}</section>
        <section class="tppane" id="tp-t" role="tabpanel" aria-labelledby="tpt-t">${tPane}</section></main>`;
    bindCtl(); bindSub(app); bindUp(app); window.scrollTo({ top: 0 });
    const show = x => { tab = x; if (!pkl) lsSet(C.ls, x); ['f', 't'].forEach(k => { const on = k === x, b = $('#tpt-' + k); b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; $('#tp-' + k).hidden = !on; }); };
    $('#tpt-f').onclick = () => show('f'); $('#tpt-t').onclick = () => show('t');
    $('.tptabs').onkeydown = e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { const x = tab === 'f' ? 't' : 'f'; show(x); $('#tpt-' + x).focus(); e.preventDefault(); } };
    show(tab);
  }


  // ---------- 📝 اختبارات دروس التأسيس (#fq-1…#fq-4): اختبار قصير لكل درس من دروس تأسيس اللفظي (عبدالله الشمراني) ----------
  // 12 سؤال لكل درس: «فهمت الطريقة؟» (بالعربي) + تطبيق بنفس شكل أسئلة قياس. بعد كل إجابة: القاعدة اللي تخص السؤال وشرحه.
  // النتيجة: وش تراجع (قواعد الأسئلة اللي غلط فيها) + الدرس والقواعد والتدريب. البيانات p/data/fqN.bin (المولّد الخاص found_quiz.py).
  // أفضل نتيجة تنحفظ على الجهاز (qg_fq) وتتزامن مع حسابه، وتنرسل للخادم (result: set = fqN) عشان المرشد والمالك يشوفونها.
  const FQ_LS = 'qg_fq', FQ_PASS = 9, FQ_TOPIC = { 1: 'ana', 2: 'sen', 3: 'err', 4: 'read' };
  const fqGet = () => lsGet(FQ_LS, {});
  const fqBest = n => { const r = fqGet()[n]; return r && r.n ? r : null; };
  const fqName = n => EN ? ABD.en[n] : PART_AR[n];
  function fqMerge(rem) {
    if (!rem || typeof rem !== 'object') return; const L = fqGet(); let ch = false;
    for (const k in rem) { const r = rem[k], l = L[k]; if (!/^[1-4]$/.test(k) || !r || !r.n) continue;
      if (!l || (r.at || 0) > (l.at || 0) || (r.best || 0) > (l.best || 0)) {
        const newer = !l || (r.at || 0) >= (l.at || 0);
        L[k] = { n: r.n, best: Math.max(r.best || 0, (l && l.best) || 0), last: newer ? r.last : l.last, at: Math.max(r.at || 0, (l && l.at) || 0), tries: Math.max(r.tries || 0, (l && l.tries) || 0) }; ch = true; } }
    if (ch) lsSet(FQ_LS, L);
  }
  let FQ = null;   // {n, set, i, a: [{s, c, ms}], sel, tq}
  const fqTop = (n, right) => topbar(_T`<span class="ttl">📝 اختبار ${esc(fqName(n))}</span><span class="sp"></span>${right || ''}`, _T`<a class="ib" href="#sharh-abdullah/f" title="دروس التأسيس">→</a>`);
  async function renderFq(n) {
    document.title = _T('اختبار الدرس: ') + fqName(n) + ' | Q-Guide';
    app.innerHTML = fqTop(n) + '<main class="wrap fq" id="fqw"><div class="center"><div class="spin" style="margin:0 auto"></div></div></main>'; bindCtl();
    let set; try { set = await loadSet('fq' + n); } catch (e) { const w = $('#fqw'); if (w) w.innerHTML = `<div class="sum">${_T('تعذّر تحميل الاختبار. تأكد من النت وحدّث الصفحة.')}</div>`; return; }
    if (location.hash !== '#fq-' + n) return;
    if (FQ && FQ.n === n && FQ.a.length && FQ.a.length < set.items.length) return fqShow(FQ.a.length);   // رجع وهو في نص الاختبار: يكمل من سؤاله
    fqIntro(n, set);
  }
  function fqIntro(n, set) {
    FQ = null; const W = $('#fqw'); if (!W) return;
    const B = fqBest(n), N = set.items.length, seen = (lsGet(VW_LS, {})['af:' + n] || {}).w, has = vidHas('af:' + n) || auth.role === 'admin';
    const pill = k => { const b = fqBest(k); return `<a class="fqp${k === n ? ' on' : ''}${b ? (b.best >= FQ_PASS ? ' ok' : ' mid') : ''}" href="#fq-${k}"${k === n ? ' aria-current="page"' : ''}><span class="fqpn" aria-hidden="true">${b && b.best >= FQ_PASS ? '✓' : k}</span><span class="fqpx"><b>${esc(fqName(k))}</b><small>${b ? `<bdi dir="ltr">${b.best}/${b.n}</bdi>` : _T('ما حليته')}</small></span></a>`; };
    W.innerHTML = _T`<section class="fqi">
        <span class="fqk">تأسيس اللفظي · الدرس ${n} من 4</span>
        <h1>اختبار درس ${esc(fqName(n))}</h1>
        <p class="fqd">${N} سؤال قصير تتأكد فيها أنك فهمت طريقة الحل من الدرس. بعد كل سؤال يطلع لك شرحه والقاعدة اللي تخصه.</p>
        <ul class="fqf"><li><b>${N}</b><span>سؤال</span></li><li><b>≈ 8</b><span>دقايق</span></li><li class="${B ? (B.best >= FQ_PASS ? 'ok' : 'mid') : ''}"><b><bdi dir="ltr">${B ? B.best + '/' + B.n : '—'}</bdi></b><span>أفضل نتيجة لك</span></li></ul>
        <div class="fqa"><button type="button" class="btn gold" id="fqgo">${B ? _T('🔁 أعد الاختبار') : _T('▶ ابدأ الاختبار')}</button>${has ? _T`<a class="btn ghost" href="#watch-af${n}">${seen ? _T('🎬 راجع الدرس') : _T('🎬 شاهد الدرس أول')}</a>` : ''}<a class="btn ghost" href="#wb-tv@${TV_PAGE[n]}">📘 قواعد الدرس</a></div>
        ${has && !seen && !B ? _T('<p class="fqh">ما شاهدت الدرس للحين؟ الأفضل تشوفه أول، والاختبار ينتظرك.</p>') : ''}
      </section>
      <h2 class="h2 fqh2">اختبارات دروس التأسيس</h2>
      <nav class="fqps" aria-label="اختبارات دروس التأسيس">${[1, 2, 3, 4].map(pill).join('')}</nav>`;
    $('#fqgo').onclick = () => { FQ = { n, set, a: [], sel: null, tq: 0 }; fqShow(0); };
  }
  // الكلمات الأربع المرشّحة في سؤال الخطأ السياقي: تحتها خط داخل الجملة (مثل اختبار قياس)
  function fqMark(q, opts) { const used = {}; return String(q).split(/\b/).map(w => { const k = opts.findIndex(o => o.toLowerCase() === w.toLowerCase()); if (k >= 0 && !used[k]) { used[k] = 1; return `<u class="fqu">${esc(w)}</u>`; } return esc(w); }).join(''); }
  function fqShow(i) {
    const { n, set } = FQ, N = set.items.length, it = set.items[i], a = FQ.a[i], con = !!it.c;
    if (!$('#fqcnt')) { app.innerHTML = fqTop(n, '<span class="chip cnt" id="fqcnt"></span>') + '<div class="pbar"><i id="fqpb"></i></div><main class="wrap fq" id="fqw"></main>'; bindCtl(); }
    $('#fqcnt').textContent = (i + 1) + ' / ' + N; $('#fqpb').style.width = Math.round((a ? i + 1 : i) * 100 / N) + '%';
    FQ.i = i; FQ.sel = null; if (!a) FQ.tq = Date.now();
    const q = con ? (EN && it.qe ? it.qe : it.q) : it.q, opts = con ? (EN && it.oe ? it.oe : it.opts) : it.opts, arq = con && !(EN && it.qe);
    const stem = con ? `<p class="txt${arq ? ' fqar' : ' ltr'}">${esc(q)}</p>`
      : `<p class="txt ltr${n === 1 ? ' fqana' : ''}">${n === 3 ? fqMark(q, opts) : esc(q).replace(/_{4,}/g, '<span class="fqb" aria-label="blank"></span>')}</p>`;
    const pass = it.p && set.passage ? _T`<div class="pass fqpass"><div class="ph"><span>📄 القطعة: <bdi dir="ltr">${esc(set.passage.title)}</bdi></span></div><div class="pb">${set.passage.text.split(/\n\n+/).map((p, k) => `<p><sup>${k + 1}</sup> ${esc(p)}</p>`).join('')}</div></div>` : '';
    const two = !arq && opts.every(o => o.length <= 28);
    $('#fqw').innerHTML = pass + _T`<div class="q fqq"><div class="hd"><span class="n">سؤال ${i + 1}<small>من ${N}</small></span><span class="tag">${con ? _T('🧠 فهم الطريقة') : _T('✍️ تطبيق')}</span></div>
        ${n === 3 && !con ? _T('<p class="fqins">اختر الكلمة اللي ما تناسب معنى الجملة:</p>') : ''}${stem}
        <div class="opts${two ? ' two' : ''}${arq ? ' fqaro' : ''}">${opts.map((o, k) => { let cls = ''; if (a) { if (k === it.ans) cls = 'ok'; else if (k === a.s) cls = 'bad'; }
          return `<button class="opt ${cls}" data-k="${k}"${a ? ' disabled' : ''}><span class="L">${LETTERS[k]}</span><span>${esc(o)}</span></button>`; }).join('')}</div>
        <div id="fqfb">${a ? fqFb(it, a) : ''}</div>
        <div class="acts"><span class="sp"></span>${a ? `<button class="btn" id="fqnx">${i + 1 < N ? _T('التالي ←') : _T('النتيجة 🏁')}</button>` : _T('<button class="btn gold" id="fqok" disabled>✓ تأكيد الإجابة</button>')}</div>
        <div class="kbd" style="margin-top:8px">${a ? _T('Enter للتالي') : _T('اختر إجابة ثم اضغط تأكيد · A–D أو 1–4 للاختيار و Enter للتأكيد')}</div></div>`;
    window.scrollTo({ top: 0, behavior: RM() ? 'auto' : 'smooth' });
    const pick = k => { if (FQ.a[i]) return; FQ.sel = k; document.querySelectorAll('.fqq .opt').forEach(x => x.classList.toggle('sel', +x.dataset.k === k)); const c = $('#fqok'); if (c) c.disabled = false; };
    document.querySelectorAll('.fqq .opt').forEach(b => b.onclick = () => pick(+b.dataset.k));
    const ok = $('#fqok'); if (ok) ok.onclick = () => { if (FQ.sel == null) return; const c = FQ.sel === it.ans; FQ.a[i] = { s: FQ.sel, c, ms: Math.min(Q_CAP, Date.now() - FQ.tq) }; daysAdd(); fqShow(i);
      const b = document.querySelector('.fqq .opt.' + (c ? 'ok' : 'bad')); if (b && !RM()) { if (c) burst(b); else b.classList.add('shake'); }
      const f = $('#fqfb'); if (f) f.scrollIntoView({ block: 'nearest', behavior: RM() ? 'auto' : 'smooth' }); };
    const nx = $('#fqnx'); if (nx) nx.onclick = () => { if (i + 1 < N) fqShow(i + 1); else fqDone(); };
    document.onkeydown = e => { if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || '')) return;
      const m = /^Key([A-D])$/.exec(e.code || '') || /^(?:Digit|Numpad)([1-4])$/.exec(e.code || '');
      if (m && !FQ.a[i]) { e.preventDefault(); pick(/[A-D]/.test(m[1]) ? 'ABCD'.indexOf(m[1]) : +m[1] - 1); }
      else if (e.key === 'Enter') { const b = $('#fqok') || $('#fqnx'); if (b && !b.disabled) { e.preventDefault(); b.click(); } } };
  }
  // بعد الإجابة: صح/غلط + القاعدة اللي تخص السؤال + الشرح + ترجمة السؤال (لأسئلة التطبيق)
  function fqFb(it, a) {
    const ok = a.c, opts = it.c && EN && it.oe ? it.oe : it.opts;
    const tr = it.ar ? _T`<details class="tr"><summary>ترجمة السؤال</summary><div class="arc" dir="rtl" lang="ar"><p class="trq">${esc(it.ar.q)}</p><ul class="tro">${it.opts.map((o, k) => `<li class="${k === it.ans ? 'ok' : ''}"><span class="L">${LETTERS[k]}</span><span class="en" dir="ltr">${esc(o)}</span><span class="arr">${esc(it.ar.o[k] || '')}</span></li>`).join('')}</ul></div></details>` : '';
    return _T`<div class="fb ${ok ? 'ok' : 'bad'} fqfb"><div class="h">${ok ? _T('✅ إجابة صحيحة') : _T('❌ إجابة خاطئة')}</div>
      ${ok ? '' : _T`<div class="ans">الإجابة الصحيحة: <b>${LETTERS[it.ans]}) ${esc(opts[it.ans])}</b></div>`}
      <div class="fqrule"><span aria-hidden="true">📌</span><span>${esc(EN && it.re ? it.re : it.rule)}</span></div>
      <div class="ex">${fmtExp(it.exp)}</div>${tr}</div>`;
  }
  function fqDone() {
    const { n, set, a } = FQ, N = set.items.length, correct = a.filter(x => x && x.c).length, wrong = set.items.filter((it, k) => !(a[k] && a[k].c));
    const secs = Math.round(a.reduce((t, x) => t + ((x && x.ms) || 0), 0) / 1000), prev = fqBest(n), L = fqGet();
    L[n] = { n: N, best: Math.max(correct, (prev && prev.best) || 0), last: correct, at: Date.now(), tries: ((prev && prev.tries) || 0) + 1 }; lsSet(FQ_LS, L); skillsPushSoon(1500);
    api({ op: 'result', session: auth.session, set: 'fq' + n, kind: 'quiz', n: N, correct, secs, wrong: wrong.map(it => it.n).join(',') }).catch(() => {}); ADVR = null;
    FQ = null; document.onkeydown = null;
    const pass = correct >= FQ_PASS, mid = !pass && correct >= 6, C = 2 * Math.PI * 52, topic = FQ_TOPIC[n];
    // وش يراجع: قواعد الأسئلة اللي غلط فيها (بدون تكرار) مع أرقام أسئلتها
    const R = []; wrong.forEach(it => { const t = EN && it.re ? it.re : it.rule; let r = R.find(x => x.t === t); if (!r) R.push(r = { t, q: [] }); r.q.push(it.n); });
    const nx = n < 4 ? n + 1 : 0, nb = nx ? fqBest(nx) : null;
    app.innerHTML = fqTop(n) + _T`<main class="wrap fq" id="fqw"><section class="sum fqr ${pass ? 'ok' : mid ? 'mid' : 'low'}">
        <div class="fqring" role="img" aria-label="${correct} من ${N}"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" class="bg"/><circle cx="60" cy="60" r="52" class="fg" stroke-dasharray="${(correct / N * C).toFixed(1)} ${C.toFixed(1)}"/></svg><b><bdi dir="ltr">${correct}<small>/${N}</small></bdi></b></div>
        <h2>${pass ? (correct === N ? _T('العلامة الكاملة 🎉') : _T('أتقنت الدرس 👏')) : mid ? _T('قريب! باقي لك شوي') : _T('الدرس يحتاج مراجعة')}</h2>
        <p class="fqrp">${pass ? _T`فهمت طريقة حل ${esc(fqName(n))}. الحين طبّقها على أسئلة الدورة.` : mid ? _T('راجع القواعد اللي تحت، وأعد الاختبار وتشوف الفرق.') : _T('شاهد الدرس مرة ثانية وركّز على القواعد اللي تحت، وبعدها أعد الاختبار.')}${prev && correct > prev.best ? _T` <b class="fqup">تحسّنت عن أفضل نتيجة لك (<bdi dir="ltr">${prev.best}/${prev.n}</bdi>) 📈</b>` : ''}</p>
        ${R.length ? _T`<div class="fqrv"><h3>📌 وش تراجع</h3><ul>${R.map(r => _T`<li><b>${esc(r.t)}</b><small>${r.q.length === 1 ? _T`سؤال ${r.q[0]}` : _T`الأسئلة ${r.q.join(EN ? ', ' : '، ')}`}</small></li>`).join('')}</ul></div>` : ''}
        <div class="fqa c">${pass ? _T`<a class="btn gold" href="#t-${topic}">🏋️ تدرّب على أسئلة ${esc(fqName(n))}</a>` : _T`<a class="btn gold" href="#watch-af${n}">🎬 شاهد الدرس</a>`}<a class="btn ghost" href="#wb-tv@${TV_PAGE[n]}">📘 قواعد الدرس</a><button type="button" class="btn ghost" id="fqag">🔁 أعد الاختبار</button></div>
        ${nx ? _T`<a class="fqnext" href="${pass ? '#watch-af' + nx : '#fq-' + nx}"><span>${pass ? _T('الدرس التالي') : _T('اختبار الدرس التالي')}</span><b>${esc(fqName(nx))}</b>${nb ? `<small><bdi dir="ltr">${nb.best}/${nb.n}</bdi></small>` : ''}<span aria-hidden="true">${EN ? '›' : '‹'}</span></a>` : pass ? _T`<a class="fqnext" href="#sharh-abdullah/t"><span>خلّصت دروس التأسيس</span><b>ابدأ التدريب على النماذج</b><span aria-hidden="true">${EN ? '›' : '‹'}</span></a>` : ''}
        <details class="fqall"><summary>راجع إجاباتك (${N})</summary><ol>${set.items.map((it, k) => { const x = a[k] || {}, o = it.c && EN && it.oe ? it.oe : it.opts, q = it.c && EN && it.qe ? it.qe : it.q;
          return `<li class="${x.c ? 'ok' : 'bad'}"><p class="${it.c && !(EN && it.qe) ? 'fqar' : 'ltr'}">${esc(q)}</p><span class="fqmy">${x.c ? '✓' : '✕'} <bdi${it.c && !(EN && it.oe) ? '' : ' dir="ltr"'}>${esc(o[x.s] != null ? o[x.s] : '—')}</bdi></span>${x.c ? '' : `<span class="fqright">✓ <bdi${it.c && !(EN && it.oe) ? '' : ' dir="ltr"'}>${esc(o[it.ans])}</bdi></span>`}</li>`; }).join('')}</ol></details>
      </section></main>`;
    bindCtl(); window.scrollTo({ top: 0 });
    $('#fqag').onclick = () => { FQ = { n, set, a: [], sel: null, tq: 0 }; fqShow(0); };
    if (pass && !RM()) confetti();
  }

  // ---------- 🎓 مرشدك الأكاديمي (الذكي): يرتب مذاكرة الطالب ويتابعه — بدل المرشد البشري ----------
  // ① الإعداد (advSetup): موعد اختباره + وقته اليومي + هدفه ← نقترح الخطة اللي تناسبه ونبدأها
  // ② «نصيحة مرشدك» (advPick): قرار واحد واضح من بياناته (أول مرة، غياب، تأخر عن الخطة، أسبوع الاختبار، درس تأسيس، أضعف مهارة، مهمة اليوم)
  // ③ صفحة #advisor: النصيحة + هدفه + تقريره الأسبوعي (adv_report) + دروس التأسيس واختباراتها + أسئلة جاهزة للمحادثة
  // المحادثة نفسها في assets/ai.js (QGAI.help / QGAI.ask)، والخادم يعرف ملف الطالب كامل (aiProfile)
  const ADV_LS = 'qg_adv', ADV_MINS = [30, 60, 120, 180], ADV_GOALS = [75, 85, 90, 95];
  const LOCK_WEAK = 'التدريب على نقاط ضعفك';   // i18n:skip (اسم المقفول بالعربي للإحصائيات، ويتترجم وقت العرض)
  const advGet = () => { const a = lsGet(ADV_LS, null); return a && a.mins ? a : null; };
  function advMerge(rem) { if (rem && rem.mins && (rem.up || 0) > ((lsGet(ADV_LS, null) || {}).up || 0)) lsSet(ADV_LS, rem); }
  const advMinsT = m => EN ? (m === 30 ? '30 min' : m === 60 ? '1 hour' : m === 120 ? '2 hours' : '3+ hours') : m === 30 ? 'نص ساعة' : m === 60 ? 'ساعة' : m === 120 ? 'ساعتين' : '3 ساعات وأكثر';   // i18n:skip
  // الخطة اللي تناسبه: حسب الأيام الباقية على اختباره، وإذا ما حدّد موعد فحسب وقته اليومي
  const advPlan = (dl, mins) => dl != null && dl >= 0 ? (dl <= 8 ? 'strong' : dl <= 16 ? 'intense' : dl <= 24 ? 'balanced' : mins <= 60 ? 'relaxed' : 'balanced') : mins >= 120 ? 'balanced' : 'relaxed';
  const advDl = () => { const ex = examGet(); return ex ? dayDiff(Date.now(), examAt(ex)) : null; };
  // كم يوم من آخر مرة حل فيها (null = ما حل أبداً)
  function advGap() { const D = daysGet(); let last = ''; for (const k in D) if (D[k] > 0 && k > last) last = k; if (!last) return null; const [y, m, d] = last.split('-').map(Number); return Math.max(0, dayDiff(new Date(y, m - 1, d).getTime(), Date.now())); }
  const ADV_LESSON = { ana: 1, sen: 2, err: 3, read: 4 };
  // النصيحة ما تكسر الرئيسية أبداً: لو صار خطأ (بيانات قديمة على جهاز الطالب) تطلع نصيحة البداية، والخطأ ينرسل للمالك
  function advPick() { try { return advPick0(); } catch (e) { CERR('advPick: ' + (e && e.message));
    return { k: 'start', i: '🧭', t: _T('اعرف وين تركّز'), s: _T('حل كم سؤال أو اختبار تحديد المستوى، ونقولك أضعف مهاراتك ونتدرّب عليها'), a: [{ t: _T('🧭 تحديد المستوى'), h: '#level' }] }; } }
  function advPick0() {
    const P = helpProfile(), FR = isFree(), w = P.weak && P.weak[0], dl = advDl(), st = planState(), plan = PLANS.find(p => p.id === st.id) || null, A = advGet();
    const nW = (() => { try { const h = histGet(); let n = 0; for (const s in h.items) for (const i in h.items[s]) if (!h.items[s][i][2]) n++; return n; } catch (e) { return 0; } })();
    const setup = { t: _T('🎓 رتّب مذاكرتي'), act: 'data-adv="setup"', g: 1 }, needSetup = !FR && !A && !plan;
    const weakA = () => { const a = [FR ? { t: `${w.i} ${_T('تدريب')} ${esc(w.t)}`, lock: LOCK_WEAK } : { t: `${w.i} ${_T('تدريب')} ${esc(w.t)}`, h: '#t-' + w.k }];
      if (nW >= 3 && !FR) a.push({ t: _T`🔁 أعد حل أخطائك <small>${nW}</small>`, h: '#t-wrong-' + (TOPICS[w.k].k === 'verbal' ? 'v' : 'q'), g: 1 }); return a; };
    if (FR) return w ? { k: 'weak', i: '🎯', t: _T`ركّز اليوم على ${esc(w.t)}`, s: _T`دقتك فيها ${w.p}% — أضعف مهاراتك الحين${P.weak[1] ? _T`، وبعدها ${esc(P.weak[1].t)} ${P.weak[1].p}%` : ''}`, a: weakA() }
      : { k: 'start', i: '🧭', t: _T('اعرف وين تركّز'), s: _T('حل كم سؤال أو اختبار تحديد المستوى، ونقولك أضعف مهاراتك ونتدرّب عليها'), a: [{ t: _T('🧭 تحديد المستوى'), h: '#level' }] };
    const gap = advGap(), I = plan ? planInfo(plan, st) : null, any = gap != null;
    // مهام يوم الخطة الحالي اللي لسا ما خلصت (اللي علّمها ✓ ما نرجّعه لها)
    const todo = I && I.cur ? I.cur.tasks.filter((x, i) => !I.tDone(I.cur, i)) : [], curSet = todo.find(x => x.set) || null;
    const todoT = [...new Set(todo.map(x => x.set ? SET_NAME(x.set) : x.k === 'rest' ? _T('يوم راحة') : _T('مراجعة أخطائك')))].join(EN ? ' and ' : ' و');
    // ⓪ v116: ما جهّز مساره (اسمه ومستواه في الإنجليزي وموعده): هذي أول شي — لازم بعد الاشتراك (طلب المالك)
    if (!obDone() && auth.role !== 'admin') return { k: 'setup', i: '🧭', t: _T('جهّز مسارك'), s: _T('اسمك ومستواك في الإنجليزي وموعد اختبارك، ونرتب لك مسار يوصلك لدرجتك ويقوّي إنجليزيك.'), a: [{ t: _T('▶ جهّز مساري'), act: 'data-adv="setup"' }] };
    // ① أول مرة: ما رتّب مذاكرته وما عنده بيانات
    if (needSetup && !any && dl == null) return { k: 'setup', i: '🎓', t: _T('خلني أرتب لك مذاكرتك'), s: _T('3 أسئلة سريعة عن موعد اختبارك ووقتك، وأجهّز لك خطة تمشي عليها يوم بيوم.'), a: [{ t: _T('▶ ابدأ مع مرشدك'), act: 'data-adv="setup"' }, { t: _T('🧭 تحديد المستوى'), h: '#level', g: 1 }] };
    // ② يوم الاختبار وبعده
    if (dl === 0) return { k: 'examday', i: '🤲', tag: _T('يوم الاختبار'), t: _T('اليوم اختبارك، بالتوفيق'), s: _T('لا تفتح شي جديد اليوم. راجع أخطاءك بهدوء، ونم بدري، وثق في تدريبك.'), a: nW ? [{ t: _T('🔁 راجع أخطائي'), h: '#skills' }] : [] };
    if (dl != null && dl < 0) return { k: 'exampast', i: '🎓', t: _T('كيف كان اختبارك؟'), s: _T('لو عندك اختبار جديد حدّث الموعد، وأرتب لك مذاكرتك عليه من جديد.'), a: [{ t: _T('⏳ حدّث موعد الاختبار'), act: 'data-exam' }] };
    // ③ غايب 3 أيام وأكثر: رجعة خفيفة بدون لوم
    if (any && gap >= 3) return { k: 'back', i: '👋', tag: _T('نرجع نكمّل'), t: _T('نكمّل من وين وقفنا؟'), s: _T`لك ${dLabel(gap)} ما حليت. ابدأ اليوم بـ10 أسئلة بس، والباقي يجي لحاله.`, a: [{ t: _T`▶ كمّل ${esc(P.next || '')}`, h: '#' + (P.nextId || 'q1') }].concat(needSetup ? [setup] : []) };
    // ④ متأخر عن خطته
    if (I && I.cur && I.lag >= 1) { const t = curSet, h = t ? '#' + t.set : '#plan';
      return { k: 'lag', i: '📅', tag: _T('خطتك'), t: _T`متأخر ${I.lag === 1 && !EN ? _T('يوم') : dLabel(I.lag)} عن خطتك، ونلحق`, s: _T('خلّص مهمة اليوم أول، وعوّض الباقي على كم يوم. لا تحاول تلحق كل شي في يوم واحد.'), a: [{ t: t ? _T`▶ ${SET_NAME(t.set)}` : _T('▶ مهمة اليوم'), h }, { t: _T('📅 افتح الخطة'), h: '#plan', g: 1 }] }; }
    // ⑤ أسبوع الاختبار
    if (dl != null && dl <= 7) return { k: 'lastweek', i: '🎯', tag: _T('الأسبوع الأخير'), t: _T`باقي ${dLabel(dl)} على اختبارك`, s: _T('هذا وقت المحاكاة والمراجعة: كل يوم اختبار محاكي كامل وراجع أخطاءه، ولا تفتح شي جديد.'), a: [{ t: _T('🧪 اختبار محاكي'), h: '/test/' }].concat(nW ? [{ t: _T`🔁 أخطائي <small>${nW}</small>`, h: '#skills', g: 1 }] : []) };
    // ⑥ حدّد موعده وما اختار خطة
    if (dl != null && !plan) { const id = advPlan(dl, (A && A.mins) || 120), pl = PLANS.find(p => p.id === id);
      return { k: 'noplan', i: '📅', tag: _T('خطتك'), t: _T`باقي ${dLabel(dl)} على اختبارك، ${pl.name} تناسبك`, s: _T`${pl.daily}، وتخلّص فيها كل الأقسام والنماذج مع مراجعة آخر الأيام.`, a: [{ t: _T`▶ ابدأ ${pl.name}`, act: `data-advplan="${pl.id}"` }, { t: _T('كل الخطط'), h: '#plan', g: 1 }] }; }
    // ⑦ أضعف مهاراته لفظية وما أتقن درس تأسيسها: الدرس واختباره قبل التدريب
    if (w && ADV_LESSON[w.k] && w.p < 65 && !noFound()) { const n = ADV_LESSON[w.k], B = fqBest(n), has = vidHas('af:' + n);
      if (!(B && B.best >= FQ_PASS)) return { k: 'found', i: '🧱', tag: _T('التأسيس'), t: _T`أساسك في ${esc(w.t)} يبي له تقوية`, s: _T`دقتك فيه ${w.p}%. ${has ? _T('شاهد درس التأسيس') : _T('راجع قواعد الدرس')} وحل اختباره، وبعدها ارجع للتدريب.`,
        a: [has ? { t: _T('🎬 درس التأسيس'), h: '#watch-af' + n } : { t: _T('📘 قواعد الدرس'), h: '#wb-tv@' + TV_PAGE[n] }, { t: _T('📝 اختبار الدرس'), h: '#fq-' + n, g: 1 }] }; }
    // ⑧ أضعف مهارة
    if (w) return { k: 'weak', i: '🎯', tag: _T('نقطة ضعفك'), t: _T`ركّز اليوم على ${esc(w.t)}`, s: _T`دقتك فيها ${w.p}% — أضعف مهاراتك الحين${P.weak[1] ? _T`، وبعدها ${esc(P.weak[1].t)} ${P.weak[1].p}%` : ''}`, a: weakA().concat(needSetup ? [setup] : []) };
    // ⑨ مهمة اليوم من خطته
    if (I && I.cur && todo.length) { const t = curSet, cv = t && engToday() ? ((lsGet(COV_LS, null) || {}).s || {})[t.set] : null;
      // 📖 v124: تغطيته لكلام قسم اليوم قليلة (أقل من 70%): كلماته الجديدة أول من «جلسة اليوم»، وبعدها المقطع والحل
      if (t && cv != null && cv < 70) return { k: 'today', i: '✅', tag: _T('خطتك'), t: _T`مهمتك اليوم: ${esc(todoT)}`, s: _T`اليوم ${I.cur.n} من ${plan.days}. تعرف ${cv}% من كلام ${SET_NAME(t.set)}: خذ كلماته الجديدة أول، وبعدها شاهد المقطع وحل الأسئلة.`,
        a: [{ t: _T('📚 كلماته الجديدة'), h: '#words-go' }, { t: _T`▶ ${SET_NAME(t.set)}`, h: '#' + t.set, g: 1 }] };
      return { k: 'today', i: '✅', tag: _T('خطتك'), t: _T`مهمتك اليوم: ${esc(todoT)}`, s: t ? _T`اليوم ${I.cur.n} من ${plan.days}. شاهد المقطع أول، وبعدها حل الأسئلة.` : _T`اليوم ${I.cur.n} من ${plan.days}. خلّص اللي باقي وعلّمه ✓ في خطتك.`,
        a: (t ? [{ t: _T`▶ ${SET_NAME(t.set)}`, h: '#' + t.set }] : []).concat([{ t: t ? _T('📅 الخطة') : _T('📅 افتح الخطة'), h: '#plan', g: t ? 1 : 0 }]) }; }
    // ⑩ ما فيه بيانات تكفي
    return { k: 'start', i: '🧭', t: _T('اعرف وين تركّز'), s: _T('حل كم سؤال أو اختبار تحديد المستوى، ونقولك أضعف مهاراتك ونتدرّب عليها'), a: [{ t: _T('🧭 تحديد المستوى'), h: '#level' }].concat(needSetup ? [setup] : []) };
  }
  // 🎓 v116 (طلب المالك 19 نوفمبر 2026: «اذا الطالب طلب منك عدل لي جدولي او حط لي خطة انت سو الطلب حقه في المساعد الذكي لاتخليه هو يسوي»):
  //   المرشد يكتب في آخر رده {{do-…}}، والمساعد (assets/ai.js) يستدعي هذي مرة وحدة بعد ما يخلص الرد، واللي ترجّعه يطلع تحت الرد كـ«✓ …»
  //   do-plan:<id> = يبدأ الخطة من اليوم · do-shift = يرتّب خطته الحالية: اليوم يصير أول يوم ما خلص (بدل ما يبقى متأخر) · do-exam:YYYY-MM-DD · do-mins:N · do-goal:N
  function advAct(tok) {
    if (!auth || isFree()) return '';   // الخطط للمشتركين
    let m, out = '';
    const A = advGet() || {}, saveA = o => { lsSet(ADV_LS, Object.assign({ mins: A.mins || 120, goal: A.goal || 90 }, A, o, { up: Date.now() })); skillsPushSoon(1500); };
    if ((m = /^do-plan:(strong|intense|balanced|relaxed)$/.exec(tok))) { const pl = PLANS.find(p => p.id === m[1]), st = planState();
      if (!(st.id === pl.id && day0(st.started || 0) === day0())) planStart(pl.id);
      out = _T`✓ بدأت لك «${pl.name}» من اليوم (${pl.days} يوم) · <a href="#plan">افتح الخطة</a>`; }
    else if (tok === 'do-shift') { const st = planState(), plan = PLANS.find(p => p.id === st.id); if (!plan) return ''; const I = planInfo(plan, st); if (!I.cur) return '';
      const ns = addDays(day0(), -(I.cur.n - 1)); if (day0(st.started || 0) !== ns) { st.started = ns; planSave(st); }
      out = _T`✓ رتّبت خطتك: اليوم صار اليوم ${I.cur.n} من ${plan.days}، وتخلص ${fmtDay(addDays(ns, plan.days - 1))} · <a href="#plan">افتح الخطة</a>`; }
    else if ((m = /^do-exam:(\d{4}-\d{2}-\d{2})$/.exec(tok))) { const d = m[1], ex = examGet(), t = (ex && ex.t) || '08:00';
      if (examAt({ d, t }) < Date.now() - DAYMS) return '';
      if (!ex || ex.d !== d) { lsSet(EXAM_LS, { d, t, up: Date.now() }); lsDel(TRIPX_LS); skillsPushSoon(1500); }
      out = _T`✓ حطيت موعد اختبارك: ${fmtDay(examAt({ d, t }))}`; }
    else if ((m = /^do-mins:(\d{1,3})$/.exec(tok))) { const v = ADV_MINS.reduce((a, b) => (Math.abs(b - +m[1]) < Math.abs(a - +m[1]) ? b : a)); saveA({ mins: v }); out = _T`✓ وقتك اليومي للمذاكرة: ${advMinsT(v)}`; }
    else if ((m = /^do-goal:(\d{2,3})$/.exec(tok))) { const v = Math.max(60, Math.min(100, +m[1])); saveA({ goal: v }); out = _T`✓ هدفك: ${v}+`; }
    if (out && /^(#|#plan|#advisor)?$/.test(location.hash)) setTimeout(() => { if (/^(#|#plan|#advisor)?$/.test(location.hash)) route(); }, 60);   // الصفحة اللي تحت المساعد تتحدّث
    return out;
  }
  // أزرار بطاقة النصيحة: الإعداد · موعد الاختبار · بدء الخطة المقترحة
  function advBind(root, after) {
    if (!root) return;
    root.querySelectorAll('[data-adv="setup"]').forEach(b => b.onclick = async () => { if (await (obDone() ? advSetup() : obDlg())) after(); });   // 🧭 v116: أول مرة = مساره كامل
    root.querySelectorAll('[data-advplan]').forEach(b => b.onclick = () => { const pl = PLANS.find(p => p.id === b.dataset.advplan); if (!pl) return; planStart(pl.id); toast(_T('بدأت ') + pl.name + ' ✓'); after(); });
    bindExam(root, after);
  }
  // 🎓 نافذة الإعداد: 3 أسئلة ← الخطة المقترحة
  function advSetup() {
    return new Promise(res => {
      const ex = examGet(), A = advGet() || {}, box = document.createElement('div'); box.className = 'modal';
      const S = { mins: A.mins || 0, goal: A.goal || 0, noex: !ex && !!A.mins };
      const chips = (arr, cur, key, lab) => arr.map(v => `<button type="button" class="advc${v === cur ? ' on' : ''}" data-${key}="${v}" aria-pressed="${v === cur}">${lab(v)}</button>`).join('');
      box.innerHTML = _T`<div class="m advm" role="dialog" aria-modal="true" aria-labelledby="advh">
        <h3 id="advh">🎓 خلّ مرشدك يرتب لك مذاكرتك</h3>
        <p class="mut advml">3 أسئلة سريعة، وأقترح لك الخطة اللي تناسب وقتك وموعد اختبارك.</p>
        <div class="advq"><b><span class="advn" aria-hidden="true">1</span>متى اختبارك؟</b>
          <div class="exf"><label><span>التاريخ</span><input type="date" id="advd" min="${dayKey()}" value="${ex ? ex.d : ''}" dir="ltr"></label><label><span>الوقت <small>(اختياري)</small></span><input type="time" id="advt" value="${ex ? ex.t || '08:00' : '08:00'}" dir="ltr"></label></div>
          <label class="advno"><input type="checkbox" id="advnx"${S.noex ? ' checked' : ''}> ما حجزت موعد للحين</label></div>
        <div class="advq"><b><span class="advn" aria-hidden="true">2</span>كم تقدر تذاكر كل يوم؟</b><div class="advcs" role="group" aria-label="وقتك اليومي">${chips(ADV_MINS, S.mins, 'm', advMinsT)}</div></div>
        <div class="advq"><b><span class="advn" aria-hidden="true">3</span>وش الدرجة اللي تطمح لها؟</b><div class="advcs" role="group" aria-label="هدفك">${chips(ADV_GOALS, S.goal, 'g', v => `<bdi dir="ltr">${v}+</bdi>`)}</div></div>
        <div class="acts"><button class="btn" id="advok">اقترح لي خطة</button><button class="btn ghost" id="advno">إلغاء</button></div></div>`;
      document.body.appendChild(box);
      let done = false; const close = v => { box.remove(); document.removeEventListener('keydown', onK); res(v || done); };
      const onK = e => { if (e.key === 'Escape') close(false); };
      document.addEventListener('keydown', onK);
      box.addEventListener('click', e => { if (e.target === box) close(false); });
      box.querySelector('#advno').onclick = () => close(false);
      const D = box.querySelector('#advd'), NX = box.querySelector('#advnx');
      NX.onchange = () => { D.disabled = box.querySelector('#advt').disabled = NX.checked; }; NX.onchange();
      D.oninput = () => { if (D.value) NX.checked = false; };
      const pickC = key => box.querySelectorAll(`[data-${key}]`).forEach(b => b.onclick = () => { S[key === 'm' ? 'mins' : 'goal'] = +b.dataset[key]; box.querySelectorAll(`[data-${key}]`).forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); }); });
      pickC('m'); pickC('g');
      box.querySelector('#advok').onclick = () => {
        const d = D.value, t = box.querySelector('#advt').value || '08:00', noex = NX.checked;
        if (!noex && !/^\d{4}-\d{2}-\d{2}$/.test(d)) { toast(_T('اختر تاريخ اختبارك، أو علّم «ما حجزت موعد»')); D.focus(); return; }
        if (!noex && examAt({ d, t }) < Date.now() - DAYMS) { toast(_T('التاريخ اللي اخترته مضى')); return; }
        if (!S.mins) { toast(_T('اختر كم تقدر تذاكر كل يوم')); return; }
        if (!S.goal) { toast(_T('اختر الدرجة اللي تطمح لها')); return; }
        if (!noex) { const old = examGet(); if (!old || old.d !== d || (old.t || '08:00') !== t) { lsSet(EXAM_LS, { d, t, up: Date.now() }); lsDel(TRIPX_LS); } }
        lsSet(ADV_LS, { mins: S.mins, goal: S.goal, up: Date.now() }); skillsPushSoon(1500); done = true;
        // الخطة المقترحة
        const dl = noex ? null : dayDiff(Date.now(), examAt({ d, t })), id = advPlan(dl, S.mins), pl = PLANS.find(p => p.id === id), st = planState(), cur = PLANS.find(p => p.id === st.id);
        const fit = dl != null && dl < pl.days - 1;   // الخطة أطول من الأيام الباقية
        const why = dl == null ? _T`تقدر تذاكر ${advMinsT(S.mins)} باليوم، وما عندك موعد للحين.` : _T`باقي على اختبارك ${dLabel(dl)}، وتقدر تذاكر ${advMinsT(S.mins)} باليوم.`;
        const tip = S.goal >= 90 ? _T('عشان توصل 90 وفوق: لا تعدّي سؤال غلطت فيه بدون ما تفهم ليش، وأعد حل أخطائك كل كم يوم.') : _T('ثبّت الأساس أول: دروس التأسيس، وبعدها الأقسام والنماذج بالترتيب.');
        box.querySelector('.advm').innerHTML = _T`<h3 id="advh">📅 خطتك المقترحة</h3>
          <div class="advrec"><span class="advrk">${why}</span><b>${pl.name}</b><span class="advrd">${pl.days} يوم · ${pl.daily}</span>
            ${fit ? _T`<small class="advrw">⚠️ الخطة أطول من الأيام الباقية بشوي: اختصر يومين من المراجعة، أو زد وقتك اليومي.</small>` : ''}</div>
          <p class="advtip">💡 ${tip}</p>
          <div class="acts">${cur && cur.id === pl.id ? _T('<button class="btn" id="advgo">تمام، أكمّل عليها</button>') : _T`<button class="btn gold" id="advgo">▶ ابدأ ${pl.name}</button>`}${cur && cur.id !== pl.id ? _T`<button class="btn ghost" id="advkeep">أكمّل على ${cur.name}</button>` : _T('<a class="btn ghost" id="advall" href="#plan">كل الخطط</a>')}</div>`;
        box.querySelector('#advgo').onclick = () => { if (!(cur && cur.id === pl.id)) { planStart(pl.id); toast(_T('بدأت ') + pl.name + ' ✓'); } close(true); };
        const kp = box.querySelector('#advkeep'); if (kp) kp.onclick = () => close(true);
        const al = box.querySelector('#advall'); if (al) al.onclick = () => close(true);
        box.querySelector('#advgo').focus();
      };
      setTimeout(() => { const i = box.querySelector('#advd'); if (i && !i.disabled && !i.value) i.focus(); }, 60);
    });
  }
  // ---------- 🧭 v116: بداية المشترك ← مساره (طلب المالك 19 نوفمبر 2026) ----------
  // «بعد عملية الدفع والاشتراك لازم الطالب يعبي بيانات مثل مستواه باللغة الإنجليزية واذا مايعرف كم مستواه يختبر اختبار سريع ويحط اسمه …
  //  يصير له مسار دراسي يمشي عليه يطور لغته الإنجليزية اذا كانت جداً ضعيفة ويصير مسار تعليمي واحد يجيب درجة القدرات اللي يبيها … لازم مستواك يكون B1,B2»
  // obDlg: اسمه ← مستواه (أو اختبار تحديد المستوى 36 كلمة، v119) ← موعده ووقته وهدفه ← مساره: أيام «إنجليزي الاختبار» أول (A1 / A2) + خطة القدرات، وكل يوم مهمة إنجليزي
  //   المحفوظ في qg_adv (ينزامن مع حسابه، والمرشد يقراه): elv = مستواه · ed = أيام التقوية قبل الخطة · es = أول يوم في مساره
  const ELV = { A1: { t: _T('مبتدئ'), s: _T('أعرف كلمات بسيطة، وما أفهم جملة كاملة'), d: 14, m: 45 },
    A2: { t: _T('أساسي'), s: _T('أفهم جمل قصيرة وبسيطة'), d: 7, m: 30 },
    B1: { t: _T('متوسط'), s: _T('أفهم نص سهل وأقدر أكتب جمل'), d: 0, m: 20 },
    B2: { t: _T('فوق المتوسط'), s: _T('أقرأ وأفهم أغلب النصوص'), d: 0, m: 10 },
    C1: { t: _T('متقدم'), s: _T('أقرأ وأفهم بسهولة'), d: 0, m: 0 } };
  const ELV_K = ['A1', 'A2', 'B1', 'B2', 'C1'], elvI = k => ELV_K.indexOf(k);
  const elvName = k => (ELV[k] ? `${ELV[k].t} <bdi dir="ltr">(${k})</bdi>` : '');
  const elvLow = k => k === 'A1' || k === 'A2';
  // المسار: أيام «إنجليزي الاختبار» (v125، اسمها قبل «تقوية الإنجليزي») (لو مستواه A1 / A2 والوقت يكفي: نخلّي 9 أيام على الأقل لخطة القدرات) ← خطة القدرات المناسبة للباقي
  function pathOf(elv, dl, mins) {
    const L = ELV[elv] || ELV.B1; let ed = L.d;
    if (dl != null && dl >= 0) ed = Math.max(0, Math.min(ed, dl - 9));
    const left = dl != null && dl >= 0 ? dl - ed : null;
    return { ed, plan: advPlan(left, mins) };
  }
  // 🧭 جلسة الإنجليزي اليوم (v123، المرحلة الرابعة من مسار الإنجليزي، جدول المالك): 4 أجزاء، وقتها حسب وقته في مساره (نص ساعة أو ساعة وأكثر) —
  //   ① مراجعة كلماته المستحقة ② كلمات جديدة (أيام التقوية: لغة الكمي بترتيب دروس التأسيس · أيام الخطة: كلمات أقسام اليوم ونماذجه)
  //   ③ حل بالمساعدة (أيام التقوية: تدريب التناظر للمبتدئ وإكمال الجمل للأساسي · أيام الخطة: قسم اليوم أو نموذجه من خطته) ④ تحدي الدقيقة
  //   X = إضافي مع الجلسة: أيام التقوية درس تأسيس اللفظي واختباره (لو باقته فيها التأسيس)
  function engToday() {
    const A = advGet(); if (!A || !A.elv || isFree()) return null; const L = ELV[A.elv]; if (!L) return null;
    const n = Math.max(1, dayDiff(A.es || day0(), Date.now()) + 1), p1 = A.ed > 0 && n <= A.ed, X = [];
    if (p1) { const k = Math.ceil(n / 2);
      if (!noFound() && k <= 4) X.push(n % 2 ? { i: '🧱', t: _T`درس تأسيس اللفظي ${k}`, h: '#watch-af' + k } : { i: '📝', t: _T`اختبار الدرس ${k}`, h: '#fq-' + k });
      return { n, p1, ed: A.ed, elv: A.elv, sets: [], X,
        solve: A.elv === 'A1' ? { h: '#t-ana', t: _T('حل تدريب التناظر بالمساعدة') } : { h: '#t-sen', t: _T('حل تدريب إكمال الجمل بالمساعدة') } }; }
    if (!L.m) return null;
    const st = planState(), plan = PLANS.find(p => p.id === st.id), I = plan ? planInfo(plan, st) : null, cur = I && I.cur;
    const sets = cur ? cur.tasks.filter(t => t.set).map(t => t.set) : [], todo = sets.find(x => !progGet(x).done);
    const lk = !todo && cur ? (cur.tasks.find(t => t.links && t.links.length) || {}).links : null;
    const one = todo || (lk ? '' : 'v' + (((n - 1) % 14) + 1));
    return { n, p1: false, elv: A.elv, sets: sets.length ? sets : one ? [one] : [], X,
      solve: one ? { h: '#' + one, t: _T`حل ${SET_NAME(one)} بالمساعدة` } : { h: lk[0][0], t: _T('أعد حل أخطائك بالمساعدة') } };
  }
  // ⏱ دقايق أجزاء الجلسة: مراجعة · كلمات جديدة · حل بالمساعدة · تحدي (نص ساعة / ساعة وأكثر) · جولات التحدي: وحدة / 3
  const WD_TIME = { 30: [8, 7, 12, 3], 60: [12, 10, 30, 8] };
  const wdTime = () => { const A = advGet(); return WD_TIME[A && A.mins >= 60 ? 60 : 30]; };
  const wdChGoal = () => { const A = advGet(); return A && A.mins >= 60 ? 3 : 1; };
  // كم سؤال من أسئلة الدورة حلّه اليوم (الأقسام والنماذج والتدريبات، من إجاباته المحفوظة؛ الحل بالمساعدة = سؤال في الدقيقة تقريباً)
  function ansToday() { const t0 = day0(); let n = 0;
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (!k || k.indexOf(LS.prog) !== 0 || k === LS.prog + WD_ID) continue;
      const p = JSON.parse(localStorage.getItem(k) || 'null'); for (const a of Object.values((p && p.a) || {})) if (a && a.t >= t0) n++; } } catch (e) {}
    return n; }
  // أجزاء الجلسة وحالتها من بياناته الحقيقية بس (حالة «كلماتي» وإجاباته اليوم)، بدون تحميل ملف الكلمات
  function wdSess(E) {
    const P = wdP(), S = wdStats(P), T = wdToday(P), tm = wdTime(), q = wdQuota(), g = wdChGoal(), sv = ansToday(), sq = tm[2], cr = T.cr || 0;
    const sj = EN ? ' and ' : ' و';   // i18n:skip
    const nm = E.sets.length > 2 ? _T('أسئلة اليوم') : E.sets.map(SET_NAME).join(sj);
    const cv = !E.p1 && WD && WD.stot ? wdCovIn(WD, wdCov(WD, P), E.sets) : null;   // 📖 كم يعرف من كلام أسئلة اليوم (لما يكون ملف الكلمات محمّل)
    const parts = [
      { i: '🔁', t: _T('راجع كلماتك'), m: tm[0], h: '#words-go', ok: !S.due, s: S.due ? _T`باقي ${wdNw(S.due)}` : T.r ? _T`راجعت ${wdNw(T.r)}` : _T('ما عندك مراجعة اليوم') },
      { i: '✨', t: E.p1 ? _T('كلمات جديدة: لغة الكمي') : _T`كلمات ${nm} الجديدة`, m: tm[1], h: '#words-go', ok: T.n >= q, s: _T`تعلّمت ${Math.min(T.n, q)} من ${q}` + (cv != null ? _T` · تغطيتك ${cv}%` : '') },
      { i: '✍️', t: E.solve.t, m: tm[2], h: E.solve.h, ok: sv >= sq, s: _T`حليت ${Math.min(sv, sq)} من ${sq} سؤال` },
      { i: '⏱', t: _T('تحدي الدقيقة'), m: tm[3], h: '#words-challenge', ok: cr >= g, s: g > 1 ? _T`لعبت ${Math.min(cr, g)} من ${g} جولات` : cr ? _T('لعبت جولة') : _T('جولة دقيقة وحدة') } ];
    return { parts, mins: tm.reduce((a, b) => a + b, 0), next: parts.find(p => !p.ok), go: !!(T.r || T.n || T.k || sv || cr) };
  }
  // شريط «مسارك» (الرئيسية وصفحة الخطة): المرحلة + جلسة اليوم بأجزائها + زر يكمّل من أول جزء ما خلص
  let PTH_L = 0;   // ملف الكلمات ينتظر نسخة حسابه ويتحمّل مرة وحدة (للتغطية)
  function pathStrip() {
    const E = engToday(); if (!E) return '';
    const st = planState(), plan = PLANS.find(p => p.id === st.id), X = wdSess(E), all = !X.next, P = wdP(), xs = E.X.slice();
    if (wdWtDue(P) && wdWtCan(P)) xs.push({ i: '🧪', t: _T('اختبار الأسبوع'), h: '#words-week' });
    // ملف الكلمات يتحمّل بعد الرسم (للتغطية): نعيد رسم الشريط لما يوصل
    if (!WD && !PTH_L && auth && auth.wbk && !isFree()) { PTH_L = 1; wdReady(null).then(D => { PTH_L = 0; if (!D) return; try { wdCovNote(D); } catch (e) {} document.querySelectorAll('section.pth').forEach(el => { el.outerHTML = pathStrip(); }); }).catch(() => { PTH_L = 0; }); }
    const head = E.p1 ? _T`<b>🧭 مسارك: إنجليزي الاختبار</b> <span class="mut">اليوم ${E.n} من ${E.ed}${plan ? _T`، وبعدها ${plan.name}` : ''}</span>` : _T`<b>🧭 مسارك</b> <span class="mut">مستواك ${elvName(E.elv)} · القدرات تحتاج <bdi dir="ltr">B1–B2</bdi></span>`;
    const row = (p, i) => `<li class="${p.ok ? 'ok' : ''}${p === X.next ? ' now' : ''}"><a href="${p.h}"><span class="ses-i" aria-hidden="true">${p.ok ? '✓' : i + 1}</span><span class="ses-x"><b><span aria-hidden="true">${p.i}</span> ${p.t}</b><small>${wdMin(p.m)} · ${p.s}</small></span></a></li>`;
    const LV = WD ? wdLvl(WD, P) : null;   // 🎓 v126: مستواه وبار المستوى اللي بعده
    const lvl = LV ? `<a class="pth-lv" href="#words"><span>${E.p1 ? _T`مستواك ${LV.lv}` : _T('تقدّمك')}</span><span class="lvmini" aria-hidden="true"><i style="width:${LV.np}%"></i></span><small>${LV.nx ? _T`${LV.np}% للمستوى ${LV.nx}` : _T('أعلى مستوى 👏')}</small></a>` : '';
    return `<section class="pth" aria-label="${_T('مسارك')}"><div class="pth-h">${head}</div>${lvl}
      <div class="ses${all ? ' done' : ''}"><div class="ses-h"><b>${all ? _T('✓ خلّصت جلسة اليوم') : _T('جلسة اليوم')}</b><span class="mut">${_T`تقريباً ${wdMin(X.mins)}`}</span>${all ? '' : `<a class="btn sm gold ses-go" href="${X.next.h}">${X.go ? _T('▶ كمّل جلسة اليوم') : _T('▶ ابدأ جلسة اليوم')}</a>`}</div>
        <ol class="ses-l">${X.parts.map(row).join('')}</ol>
        <p class="ses-n mut">${_T('في الحل: اضغط على أي كلمة ما تعرفها، وأضفها لكلماتك.')}</p></div>
      ${xs.length ? `<div class="pth-t"><span class="pth-k">${_T('ومعها:')}</span>${xs.map(x => `<a class="tchip" href="${x.h}"><span aria-hidden="true">${x.i}</span> ${x.t}</a>`).join('')}</div>` : ''}</section>`;
  }
  const obDone = () => { const A = advGet(); return !!(A && A.elv); };
  const OB_ASK = 'qg_onb_ask';
  // يفتح لحاله: بعد الدفع، ومرة باليوم في الرئيسية للمشترك اللي ما جهّز مساره
  function obMaybe() { if (!auth || isFree() || auth.role === 'admin' || obDone() || document.querySelector('.obm')) return;
    if (lsGet(OB_ASK, '') === dayKey()) return; lsSet(OB_ASK, dayKey()); setTimeout(() => { if (!location.hash || location.hash === '#') obDlg(); }, 900); }
  function obDlg() {
    return new Promise(res => {
      document.querySelectorAll('.obm').forEach(x => x.remove());
      const A0 = advGet() || {}, ex0 = examGet(), box = document.createElement('div'); box.className = 'modal obm';
      const S = { name: (auth && (auth.display || auth.name)) || '', elv: A0.elv || '', mins: A0.mins || 0, goal: A0.goal || 0, d: ex0 ? ex0.d : '', t: ex0 ? ex0.t || '08:00' : '08:00', noex: false };
      const W = document.createElement('div'); W.className = 'm advm obw'; W.setAttribute('role', 'dialog'); W.setAttribute('aria-modal', 'true'); W.setAttribute('aria-labelledby', 'obh'); box.appendChild(W); document.body.appendChild(box);
      let done = false; const close = v => { box.remove(); document.removeEventListener('keydown', onK); res(v || done); };
      const onK = e => { if (e.key === 'Escape') close(false); }; document.addEventListener('keydown', onK);
      const dots = k => `<div class="obd" aria-hidden="true">${[1, 2, 3].map(i => `<i class="${i <= k ? 'on' : ''}"></i>`).join('')}</div>`;
      const later = `<button type="button" class="btn ghost" id="oblater">${_T('لاحقاً')}</button>`;
      const bindLater = () => { const b = W.querySelector('#oblater'); if (b) b.onclick = () => close(false); };
      // ① الاسم
      const s1 = () => { W.innerHTML = dots(1) + _T`<h3 id="obh">🧭 خلنا نجهّز مسارك</h3><p class="mut">دقيقتين بس: اسمك ومستواك في الإنجليزي وموعد اختبارك، ونرتب لك مسار يوصلك لدرجتك ويقوّي إنجليزيك.</p>
          <label class="obl"><span>اسمك</span><input id="obn" maxlength="40" autocomplete="name" value="${esc(S.name)}"></label>
          <div class="acts"><button class="btn" id="obgo">التالي</button>${later}</div>`;
        bindLater(); const n = W.querySelector('#obn'); setTimeout(() => n.focus(), 50);
        const go = () => { const v = n.value.replace(/[<>"'`]/g, '').trim(); if (v.length < 2) { toast(_T('اكتب اسمك')); n.focus(); return; } S.name = v; s2(); };
        W.querySelector('#obgo').onclick = go; n.onkeydown = e => { if (e.key === 'Enter') go(); }; };
      // ② مستواه في الإنجليزي
      const s2 = () => { W.innerHTML = dots(2) + _T`<h3 id="obh">وش مستواك في الإنجليزي؟</h3><p class="mut">اختبار القدرات الإنجليزي يحتاج مستوى <bdi dir="ltr">B1</bdi> إلى <bdi dir="ltr">B2</bdi> عشان تفهم الأسئلة وتحلها صح. اختر الأقرب لك:</p>
          <div class="obls">${ELV_K.map(k => `<button type="button" class="obo${S.elv === k ? ' on' : ''}" data-l="${k}"><b><bdi dir="ltr">${k}</bdi> · ${ELV[k].t}</b><small>${ELV[k].s}</small></button>`).join('')}</div>
          <button type="button" class="btn ghost obt" id="obtest">🤔 ما أعرف مستواي: اختبرني (36 كلمة، 5 دقايق)</button>
          <div class="acts"><button class="btn" id="obgo"${S.elv ? '' : ' disabled'}>التالي</button><button type="button" class="btn ghost" id="obback">رجوع</button></div>`;
        W.querySelectorAll('[data-l]').forEach(b => b.onclick = () => { S.elv = b.dataset.l; W.querySelectorAll('[data-l]').forEach(x => x.classList.toggle('on', x === b)); W.querySelector('#obgo').disabled = false; });
        W.querySelector('#obtest').onclick = async () => { W.innerHTML = '<div class="center"><div class="spin" style="margin:0 auto"></div></div>'; let D = null; try { D = await wdLoad(); } catch (e) {}
          if (!D) { s2(); toast(_T('تعذّر تحميل الاختبار. اختر مستواك من القائمة.')); return; }
          wdTestRun(W, D, r => { S.elv = r.elv; sr(r); }, s2); };
        W.querySelector('#obgo').onclick = () => { if (S.elv) s3(); }; W.querySelector('#obback').onclick = s1; };
      // ②ب اختبار تحديد المستوى (36 كلمة من كلمات الدورة، نفس اختبار «كلماتي»): نتيجته مستواه في الإنجليزي ومن وين تبدأ كلماته
      const sr = r => { const ok = !elvLow(S.elv);
        W.innerHTML = _T`<h3 id="obh">مستواك: ${elvName(S.elv)}</h3>${wdResHtml(r)}
          <p class="mut">${ok ? _T('مستواك يكفي تفهم أسئلة القدرات، ونركّز في مسارك على حل الأسئلة والمراجعة.') : _T('القدرات الإنجليزي تحتاج B1 إلى B2. مسارك يبدأ بأيام «إنجليزي الاختبار»، وبعدها خطة القدرات، ومعها كل يوم جلسة كلماتك.')}</p>
          <div class="acts"><button class="btn" id="obgo">التالي</button></div>`;
        W.querySelector('#obgo').onclick = s3; };
      // ③ موعده ووقته وهدفه
      const chips = (arr, cur, key, lab) => arr.map(v => `<button type="button" class="advc${v === cur ? ' on' : ''}" data-${key}="${v}" aria-pressed="${v === cur}">${lab(v)}</button>`).join('');
      const s3 = () => { W.innerHTML = dots(3) + _T`<h3 id="obh">موعد اختبارك ووقتك</h3>
          <div class="advq"><b>متى اختبارك؟</b><div class="exf"><label><span>التاريخ</span><input type="date" id="obd" min="${dayKey()}" value="${S.d}" dir="ltr"></label><label><span>الوقت <small>(اختياري)</small></span><input type="time" id="obt" value="${S.t}" dir="ltr"></label></div>
            <label class="advno"><input type="checkbox" id="obnx"${S.noex ? ' checked' : ''}> ما حجزت موعد للحين</label></div>
          <div class="advq"><b>كم تقدر تذاكر كل يوم؟</b><div class="advcs" role="group">${chips(ADV_MINS, S.mins, 'm', advMinsT)}</div></div>
          <div class="advq"><b>وش الدرجة اللي تطمح لها؟</b><div class="advcs" role="group">${chips(ADV_GOALS, S.goal, 'g', v => `<bdi dir="ltr">${v}+</bdi>`)}</div></div>
          <div class="acts"><button class="btn gold" id="obgo">جهّز مساري</button><button type="button" class="btn ghost" id="obback">رجوع</button></div>`;
        const D = W.querySelector('#obd'), NX = W.querySelector('#obnx'); NX.onchange = () => { D.disabled = W.querySelector('#obt').disabled = NX.checked; }; NX.onchange(); D.oninput = () => { if (D.value) NX.checked = false; };
        const pick = key => W.querySelectorAll(`[data-${key}]`).forEach(b => b.onclick = () => { S[key === 'm' ? 'mins' : 'goal'] = +b.dataset[key]; W.querySelectorAll(`[data-${key}]`).forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); }); });
        pick('m'); pick('g'); W.querySelector('#obback').onclick = s2;
        W.querySelector('#obgo').onclick = () => { S.d = D.value; S.t = W.querySelector('#obt').value || '08:00'; S.noex = NX.checked;
          if (!S.noex && !/^\d{4}-\d{2}-\d{2}$/.test(S.d)) { toast(_T('اختر تاريخ اختبارك، أو علّم «ما حجزت موعد»')); D.focus(); return; }
          if (!S.noex && examAt({ d: S.d, t: S.t }) < Date.now() - DAYMS) { toast(_T('التاريخ اللي اخترته مضى')); return; }
          if (!S.mins) { toast(_T('اختر كم تقدر تذاكر كل يوم')); return; } if (!S.goal) { toast(_T('اختر الدرجة اللي تطمح لها')); return; }
          s4(); }; };
      // ④ مساره
      const s4 = () => { const dl = S.noex ? null : dayDiff(Date.now(), examAt({ d: S.d, t: S.t })), P = pathOf(S.elv, dl, S.mins), pl = PLANS.find(p => p.id === P.plan);
        const pStart = addDays(day0(), P.ed), steps = [];
        const sm = wdMin(S.mins >= 60 ? 60 : 30);
        if (P.ed) steps.push(_T`<li><b>إنجليزي الاختبار · ${dLabel(P.ed)}</b><span>جلسة ${sm} كل يوم: كلماتك تبدأ بلغة الكمي، وتدريب ${S.elv === 'A1' ? _T('التناظر') : _T('إكمال الجمل')} بالمساعدة، وتحدي الدقيقة${noFound() ? '' : _T('، ومعها دروس تأسيس اللفظي')}.</span></li>`);
        steps.push(_T`<li><b>${pl.name} · ${pl.days} يوم</b><span>${P.ed ? _T`تبدأ ${fmtDay(pStart)}. ` : ''}${pl.daily}، وتخلّص فيها كل الأقسام والنماذج.</span></li>`);
        if (ELV[S.elv].m) steps.push(_T`<li><b>إنجليزي كل يوم</b><span>جلسة ${sm}: تراجع كلماتك، وتتعلم كلمات القسم اللي بتحله قبل ما تحله، وتحله بالمساعدة، وتحدي الدقيقة.</span></li>`);
        steps.push(_T`<li><b>الأسبوع الأخير</b><span>اختبار محاكي كل يوم ومراجعة أخطائك.</span></li>`);
        W.innerHTML = _T`<h3 id="obh">🧭 مسارك جاهز يا ${esc(firstName(S.name) || S.name)}</h3>
          <p class="mut">مستواك ${elvName(S.elv)} · هدفك <bdi dir="ltr">${S.goal}+</bdi>${dl != null ? _T` · باقي ${dLabel(dl)} على اختبارك` : ''}</p>
          <ol class="obst">${steps.join('')}</ol>
          <div class="acts"><button class="btn gold" id="obgo">▶ ابدأ مساري</button><button type="button" class="btn ghost" id="obback">رجوع</button></div>`;
        W.querySelector('#obback').onclick = s3;
        W.querySelector('#obgo').onclick = async () => { const b = W.querySelector('#obgo'); b.disabled = true;
          if (!S.noex) { const old = examGet(); if (!old || old.d !== S.d || (old.t || '08:00') !== S.t) { lsSet(EXAM_LS, { d: S.d, t: S.t, up: Date.now() }); lsDel(TRIPX_LS); } }
          lsSet(ADV_LS, { mins: S.mins, goal: S.goal, elv: S.elv, ed: P.ed, es: day0(), up: Date.now() });
          const st = planState(); if (!(st.id === pl.id && !P.ed)) { planStart(pl.id); if (P.ed) { const s2x = planState(); s2x.started = pStart; planSave(s2x); } }
          if (S.name && S.name !== (auth.display || auth.name)) { try { const r = await api({ op: 'profile_set', session: auth.session, name: S.name }); if (r && r.ok) { auth.display = S.name; lsSet(LS.auth, auth); } } catch (e) {} }
          skillsPushSoon(800); done = true; toast(_T('مسارك جاهز ✓')); close(true); if (!location.hash || location.hash === '#' || location.hash === '#plan' || location.hash === '#paid') { if (location.hash === '#paid') location.hash = ''; else route(); } }; };
      s1();
    });
  }
  // ---------- 📚 v119: «كلماتي» — تفهم إنجليزي الاختبار (أمر المالك الأول، المرحلة الثانية، 19 نوفمبر 2026) ----------
  // كلمات أسئلة الدورة نفسها (نص السؤال والخيارات والقطع في الأقسام والنماذج + مصطلحات «كلمات لازم تعرف معناها» في العرض + كلمات الربط
  // وصيغ الأسئلة)، مرتّبة بالتكرار في 3 مستويات: ① لغة الكمي والأكثر تكراراً ② كلمات الربط وصيغ الأسئلة ③ كلمات اللفظي.
  // الملف p/data/words.bin (gzip ثم AES-GCM بالمفتاح الثاني auth.wbk؛ words0.bin بدون ضغط) من المولّد الخاص english_path/tools (مو في هذا المستودع).
  // عنصر = [id, en, kind (w كلمة · q عبارة كمي · l كلمة ربط · p صيغة سؤال), lv, n, nq, nv, fn, ar, arq, arv, sets, forms, op]
  // التقدّم: progGet('wd').a = { id: "b.due.last" } (b = الصندوق 0–5 · due / last = أيام من 1 يناير 2026 بالأساس 36) + pt (اختبار المستوى)
  //   + lv (المستوى اللي يتعلم منه) + dd (عدّادات اليوم) + u (عدّاد التعديلات) — ينزامن مع حسابه مثل الأقسام (prog_set، الصف wd).
  // التكرار المتباعد: صح ← بعد يوم، ثم 3، ثم 7، ثم 14، ثم 30 · غلط ← بكرة (ونعيدها آخر التدريب) · كلمة جديدة جاوبها صح من أول مرة = يعرفها:
  //   ترجع بعد أسبوع وما تنحسب من كلمات اليوم الجديدة (12 لوقت نص ساعة، 20 لساعة وأكثر).
  const WD_V = 4, WD_ID = 'wd', WD_INT = [1, 1, 3, 7, 14, 30], WD_KNOWN = 3, WD_EPOCH = new Date(2026, 0, 1).getTime();
  const WD_LV = { 1: [_T('المستوى الأول'), _T('لغة الكمي والكلمات الأكثر تكراراً')], 2: [_T('المستوى الثاني'), _T('كلمات الربط وصيغ الأسئلة')], 3: [_T('المستوى الثالث'), _T('كلمات اللفظي حسب التكرار')] };
  const wdNw = n => EN ? enN(n, 'word', 'words') : n === 1 ? 'كلمة وحدة' : n === 2 ? 'كلمتين' : n <= 10 ? n + ' كلمات' : n + ' كلمة';   // i18n:skip
  const wdMin = n => EN ? enN(n, 'minute', 'minutes') : n <= 1 ? 'دقيقة' : n === 2 ? 'دقيقتين' : n <= 10 ? n + ' دقايق' : n + ' دقيقة';   // i18n:skip
  const wdDay = t => dayDiff(WD_EPOCH, t || Date.now());
  const wdP = () => progGet(WD_ID);
  const wdSt = (P, id) => { const s = P.a && P.a[id]; if (!s) return null; const x = String(s).split('.'); return { b: +x[0] || 0, d: parseInt(x[1], 36) || 0, l: parseInt(x[2], 36) || 0 }; };
  const wdPut = (P, id, b, d, l) => { P.a[id] = b + '.' + d.toString(36) + '.' + l.toString(36); };
  const wdSave = P => { P.u = (P.u || 0) + 1; progSet(WD_ID, P); };
  const wdQuota = () => { const A = advGet(); return A && A.mins >= 60 ? 20 : 12; };
  const wdShuf = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const wdAr = it => (it[9] || it[10]) ? (it[5] >= it[6] ? it[9] || it[10] : it[10] || it[9]) : it[8];   // كلمة لها معنيين: معنى المادة اللي تجي فيها أكثر
  const wdSeg = s => String(s || '').split(/\s*\/\s*/).map(x => x.replace(/\(.*?\)/g, '').trim()).filter(Boolean);
  const wdKind = it => it[2] === 'q' ? _T('عبارة كمي') : it[2] === 'p' ? _T('صيغة سؤال') : it[2] === 'l' || it[3] === 2 ? _T('كلمة ربط') : '';
  // عدّادات اليوم (تتصفّر مع يوم جديد): n = كلمات جديدة تعلّمها · k = عرفها من أول مرة · r = راجعها
  const wdToday = P => { const t = wdDay(); return P.dd && P.dd.d === t ? P.dd : { d: t, n: 0, k: 0, r: 0 }; };
  // أرقام صفحته من حالته بس (بدون ملف الكلمات): مراجعة اليوم، أتقنها، يتعلمها
  function wdStats(P) {
    const t = wdDay(); let due = 0, mast = 0, learn = 0, tom = 0;
    for (const id in (P.a || {})) { const s = wdSt(P, id); if (!s) continue; if (s.d <= t) due++; else if (s.d === t + 1) tom++; if (s.b >= WD_KNOWN) mast++; else learn++; }
    return { due, mast, learn, tom, all: mast + learn };
  }
  let WD = null, wdLoading = null, WDX = null, wdxLoading = null, WDF = null, WDLK = null;
  async function wdBin(name) {   // ملف مشفّر بالمفتاح الثاني (gzip، أو بدون ضغط للمتصفحات القديمة)
    const gz = typeof DecompressionStream === 'function';
    const r = await fetch('/p/data/' + name + (gz ? '' : '0') + '.bin?v=' + WD_V, { cache: 'force-cache' }); if (!r.ok) throw new Error('data ' + r.status);
    const buf = new Uint8Array(await r.arrayBuffer()), key = await getKey2();
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, key, buf.slice(12));
    return JSON.parse(gz ? await new Response(new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'))).text() : new TextDecoder().decode(plain));
  }
  async function wdLoad() {
    if (WD) return WD; if (wdLoading) return wdLoading;
    return (wdLoading = wdBin('words').then(J => {
      const by = {}, lv = { 1: [], 2: [], 3: [] };
      J.items.forEach(it => { by[it[0]] = it; (lv[it[3]] || (lv[it[3]] = [])).push(it); });
      [1, 2, 3].forEach(k => lv[k].sort((a, b) => b[4] - a[4]));
      WD = { v: J.v, items: J.items, by, lv, pool: J.pool, target: J.lv, tot: J.tot, oph: J.oph || {}, les: J.les || {}, lord: J.lord || [], lfn: J.lfn || {}, stot: J.stot || {} }; WDF = null; return WD;
    }).catch(e => { wdLoading = null; throw e; }));
  }
  // v120: جمل حقيقية من أسئلة الدورة لتمرين «الكلمة داخل سؤال» (wordex.bin، ملف لحاله ينزل وقت التدريب): {id: [[set, جملة], …]}
  async function wdExLoad() {
    if (WDX) return WDX; if (wdxLoading) return wdxLoading;
    return (wdxLoading = wdBin('wordex').then(J => { WDLK = J.lk || []; return (WDX = J.ex || {}); }).catch(e => { wdxLoading = null; throw e; }));   // v123: lk = جمل «اختر كلمة الربط» [set, جملة, بداية, طول, id]
  }
  // كلمة بأي صيغة (studies، studied…) ← عنصرها في «كلماتي» (للضغط على الكلمات في الأسئلة والقطع)
  function wdFind(w) {
    if (!WD) return null;
    if (!WDF) { WDF = {}; WD.items.forEach(it => { if (it[2] !== 'w') return; [it[1]].concat(String(it[12] || '').split(' ')).forEach(f => { if (f && !WDF[f]) WDF[f] = it; }); }); }
    return WDF[String(w || '').toLowerCase().replace(/’/g, "'").replace(/'s$/, '')] || null;
  }
  // زر «أضف لكلماتي» في فقاعة الكلمة: تنضاف لتدريب اليوم (الصندوق 0) · لو هي في كلماته يقول له
  function wdTipAdd(id) {
    if (!id || !WD || !WD.by[id] || isFree() || !auth || !auth.wbk) return '';
    return wdSt(wdP(), id) ? _T('<small class="vtst">✓ في كلماتك</small>') : _T`<button type="button" class="vtadd" data-wid="${id}">➕ أضف لكلماتي</button>`;
  }
  function wdAddTap(b) {
    const id = b.dataset.wid, P = wdP(); if (!id || !WD || !WD.by[id]) return;
    if (!P.a[id]) { const t = wdDay(); wdPut(P, id, 0, t, t); wdSave(P); }
    b.outerHTML = _T('<small class="vtst">✓ انضافت لكلماتك، وتطلع لك في تدريب اليوم</small>');
  }
  // المستوى اللي يتعلم منه: اللي اختاره · وإلا نتيجة اختبار المستوى · وإلا مستواه في الإنجليزي من بداية مساره · وإلا الأول
  const wdLv = P => P.lv || (P.pt && P.pt.lv) || (() => { const A = advGet(), e = A && A.elv; return e === 'B2' || e === 'C1' ? 3 : e === 'B1' ? 2 : 1; })();
  // الكلمات الجديدة بالترتيب، بدون اللي سبق تدرّب عليها (v123، جلسة اليوم): C = من وين اليوم (wdCtx) —
  //   أيام التقوية (C.ql): لغة الكمي بترتيب دروس التأسيس (صفحة «كلمات لازم تعرف معناها» في كل درس من عرض الشرح) ·
  //   أيام الخطة (C.sets): كلمات أقسام اليوم ونماذجه (بدون الكلمات الصغيرة)، الأكثر تكراراً في الدورة أول · وبعدها من مستواه ثم اللي بعده
  function wdFresh(D, P, k, C) {
    const out = [], seen = {}, add = it => { if (it && !P.a[it[0]] && !seen[it[0]]) { seen[it[0]] = 1; out.push(it); } return out.length >= k; };
    if (!k) return out;
    if (C && C.ql) for (const l of D.lord || []) for (const id of D.les[l] || []) if (add(D.by[id])) return out;
    const ss = C && C.sets ? C.sets.filter(x => /^[qv]\d{1,2}$/.test(x)) : [];
    if (ss.length) { const re = new RegExp('(^| )(' + ss.join('|') + ')( |$)');
      for (const it of D.items.filter(x => x[2] === 'w' && !x[7] && re.test(x[11] || '')).sort((a, b) => b[4] - a[4])) if (add(it)) return out; }
    const L = wdLv(P);
    for (const lv of [L, L + 1, L + 2, 1, 2].filter((x, i, a) => x >= 1 && x <= 3 && a.indexOf(x) === i)) for (const it of D.lv[lv]) if (add(it)) return out;
    return out;
  }
  // من وين كلمات اليوم الجديدة: من جلسة اليوم في «مسارك» (أيام التقوية لغة الكمي، أيام الخطة أقسام اليوم) · بدون مسار = من مستواه
  const wdCtx = () => { try { const E = engToday(); return E ? { ql: !!E.p1, sets: E.sets || [] } : null; } catch (e) { return null; } };
  // 4 خيارات: الصح + 3 من نفس النوع (كلمة / عبارة / كلمة ربط / صيغة سؤال) ونفس المستوى، بمعنى مختلف (ولا نصف معنى مشترك)
  function wdOpts(D, it, toEn, ar) {
    const fam = x => x[2] === 'w' ? (x[3] === 2 ? 'l' : x[7] ? 'f' : 'w') : x[2] === 'q' ? 'w' : x[2];
    const F = fam(it), seg = new Set(wdSeg(ar || wdAr(it)).concat(wdSeg(wdAr(it)))), right = toEn ? it[1] : (ar || wdAr(it)), used = new Set([right.toLowerCase()]);
    const ok = x => { if (x === it || fam(x) !== F) return false; const t = (toEn ? x[1] : wdAr(x)).toLowerCase(); if (!t || used.has(t)) return false;
      return !wdSeg(wdAr(x)).some(s => seg.has(s)); };
    const near = D.lv[it[3]] || [], i0 = Math.max(0, near.indexOf(it)), pick = [];
    const tryList = list => { for (const x of wdShuf(list)) { if (pick.length >= 3) break; if (ok(x)) { pick.push(x); used.add((toEn ? x[1] : wdAr(x)).toLowerCase()); } } };
    tryList(near.slice(Math.max(0, i0 - 60), i0 + 60)); if (pick.length < 3) tryList(near); if (pick.length < 3) tryList(D.items);
    return wdShuf([it].concat(pick)).map(x => ({ t: x === it ? right : toEn ? x[1] : wdAr(x), ok: x === it }));
  }
  // خيارات تمرين العملية: عملية الكلمة + 3 عمليات ثانية من كلمات الكمي
  function wdOpOpts(D, it) {
    const right = it[13], all = [...new Set(D.items.filter(x => x[13] && D.oph[x[0]]).map(x => x[13]))].filter(o => o !== right);
    return wdShuf([right].concat(wdShuf(all).slice(0, 3))).map(t => ({ t, ok: t === right }));
  }
  // نوع التمرين في المراجعة بالتناوب: من الإنجليزي للعربي · العملية (كلمات الكمي) · الكلمة داخل سؤال حقيقي (بعد أول مرة صح) · من العربي للإنجليزي (من الصندوق 2)
  function wdMode(it, b, k, EX) { const c = ['ea']; if (it[13] && WD.oph[it[0]]) c.push('op'); if (EX && EX[it[0]] && b >= 1) c.push('ctx'); if (b >= 2) c.push('ae'); return c[k % c.length]; }
  // الكلمة داخل جملتها: أول صيغة منها تنعلّم
  function wdMarkIn(t, it) {
    const fs = [it[1]].concat(String(it[12] || '').split(' ')).filter(Boolean).sort((a, b) => b.length - a.length).map(f => f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const m = new RegExp('(^|[^A-Za-z])(' + fs.join('|') + ')(?![A-Za-z])', 'i').exec(t); if (!m) return esc(t);
    const at = m.index + m[1].length, n = m[2].length;
    return esc(t.slice(0, at)) + '<mark class="wdm">' + esc(t.slice(at, at + n)) + '</mark>' + esc(t.slice(at + n));
  }
  // إجابة على كلمة: صح ← الصندوق اللي بعده (أول مرة صح = يعرفها) · غلط أو «ما أعرفها» ← الصندوق 0، ترجع بكرة
  function wdMark(P, it, ok) {
    const t = wdDay(), s = wdSt(P, it[0]), b = ok ? (s ? Math.min(5, s.b + 1) : WD_KNOWN) : 0;
    wdPut(P, it[0], b, t + WD_INT[b], t); return b;
  }
  const wdSets = it => { const s = String(it[11] || '').split(' ').filter(Boolean); if (!s.length) return '';
    return s.slice(0, 4).map(SET_NAME).join(EN ? ', ' : '، ') + (s.length > 4 ? (EN ? ` +${s.length - 4}` : ` وفي ${s.length - 4} غيرها`) : ''); };   // i18n:skip
  // دمج نسخة الحساب مع الجهاز: كل كلمة تاخذ آخر إجابة (last)، ولو نفس اليوم الصندوق الأعلى · اختبار المستوى الأحدث · عدّادات اليوم الأكبر
  function wdMerge(R, rm) {
    const L = wdP(), out = Object.assign({}, L, { a: Object.assign({}, L.a) });
    for (const id in R.a) { const r = wdSt(R, id), l = wdSt(out, id); if (r && (!l || r.l > l.l || (r.l === l.l && r.b > l.b))) out.a[id] = R.a[id]; }
    if (R.pt && (!L.pt || (R.pt.at || 0) > (L.pt.at || 0))) out.pt = R.pt;
    if (R.lv && (rm || 0) > progM(L)) out.lv = R.lv;
    const mx = (a, b, f) => Math.max(a[f] || 0, b[f] || 0);
    if (R.dd && (!L.dd || R.dd.d > L.dd.d)) out.dd = R.dd; else if (R.dd && L.dd && R.dd.d === L.dd.d) out.dd = { d: L.dd.d, n: mx(L.dd, R.dd, 'n'), k: mx(L.dd, R.dd, 'k'), r: mx(L.dd, R.dd, 'r'), c: mx(L.dd, R.dd, 'c'), cr: mx(L.dd, R.dd, 'cr') };
    if ((R.cb || 0) > (L.cb || 0)) out.cb = R.cb;   // ⏱ أفضل نتيجة في تحدي الدقيقة
    if (R.lq) { out.lq = Object.assign({}, L.lq); for (const k in R.lq) { const r = R.lq[k], l = out.lq[k]; if (r && (!l || r.s > l.s || (r.s === l.s && (r.at || 0) > (l.at || 0)))) out.lq[k] = r; } }   // 📚 اختبارات كلمات الدروس: الأعلى
    if (R.cw) { out.cw = Object.assign({}, L.cw); for (const k in R.cw) out.cw[k] = Math.max(+out.cw[k] || 0, +R.cw[k] || 0); }   // 📖 تغطيته كل أسبوع: الأعلى
    if (R.wt && (!L.wt || (R.wt.at || 0) > (L.wt.at || 0))) out.wt = R.wt;   // 🧪 آخر اختبار أسبوع
    if (R.lva && elvI(R.lva) > elvI(L.lva)) out.lva = R.lva;   // 🎓 أعلى مستوى وصله
    if (R.lvh) { const h = {}; (L.lvh || []).concat(R.lvh).forEach(x => { if (x && (!h[x[0]] || x[1] < h[x[0]][1])) h[x[0]] = x; }); out.lvh = Object.values(h).sort((a, b) => a[1] - b[1]).slice(-10); }
    out.m = Math.max(progM(L), rm || progM(R)); out.u = Math.max(L.u || 0, R.u || 0);
    const key = o => JSON.stringify([Object.keys(o.a || {}).sort().map(k => k + o.a[k]), o.pt || null, o.lv || 0, o.dd ? ['d', 'n', 'k', 'r', 'c', 'cr'].map(f => o.dd[f] || 0) : 0, o.cb || 0, Object.keys(o.lq || {}).sort().map(k => k + ':' + o.lq[k].s + '/' + o.lq[k].n), Object.keys(o.cw || {}).sort().map(k => k + ':' + o.cw[k]), o.wt ? o.wt.at : 0, o.lva || '', (o.lvh || []).length]);
    const changed = key(L) !== key(out);
    if (changed || (L.m || 0) !== out.m) lsSet(LS.prog + WD_ID, out);
    if (key(R) === key(out)) { PSY.sig[WD_ID] = progSig(out); delete PSY.dirty[WD_ID]; } else PSY.dirty[WD_ID] = 1;
    return changed;
  }
  const wdTop = (title, right, back) => topbar(`<span class="ttl">${title}</span><span class="sp"></span>${right || ''}`, `<a class="ib" href="${back || '#words'}" title="${_T('كلماتي')}">→</a>`);
  async function wdReady(W) {   // ملف الكلمات + نسخة حسابه قبل ما نرسم
    if (progSyncOn() && !PSY.pulled) { const pp = progPull(); await Promise.race([pp, new Promise(r => setTimeout(r, 3000))]);
      pp.then(ch => { if (!(ch && ch.indexOf(WD_ID) >= 0 && WD)) return; if (location.hash === '#words') wdPaint(WD); else if (location.hash === '#skills' && $('#cov')) covPaint(); }).catch(() => {}); }   // نسخة حسابه وصلت بعد ما رسمنا
    try { return await wdLoad(); } catch (e) { if (W) W.innerHTML = `<div class="sum">${_T('تعذّر تحميل الكلمات. تأكد من النت وحدّث الصفحة.')}</div>`; return null; }
  }

  // سطر أداة «كلماتي» في الرئيسية (من حالته بس، بدون تحميل ملف الكلمات)
  function wdToolSub() { if (isFree()) return _T('كلمات أسئلة الدورة، تتدرّب عليها كل يوم وتفهم إنجليزي الاختبار'); const P = wdP(), S = wdStats(P);
    if (!S.all) return _T('اختبار 5 دقايق يحدّد مستواك، وبعدها كلمات كل يوم من أسئلة الدورة');
    return S.due ? _T`مراجعة اليوم: ${wdNw(S.due)} · أتقنت ${S.mast}` : _T`أتقنت ${wdNw(S.mast)} من كلمات أسئلة الدورة`; }
  // 📚 صفحة «كلماتي»
  let WDL = { tab: 'learn', q: '' };
  async function renderWords() {
    document.title = _T('كلماتي | Q-Guide'); document.onkeydown = null;
    app.innerHTML = wdTop(_T('📚 كلماتي'), '', '#') + '<main class="wrap wdp" id="wdp"><div class="center"><div class="spin" style="margin:0 auto"></div></div></main>'; bindCtl();
    const D = await wdReady($('#wdp')); if (!D || location.hash !== '#words') return;
    wdPaint(D);
  }
  function wdPaint(D) {
    const W = $('#wdp'); if (!W) return;
    const P = wdP(), S = wdStats(P), T = wdToday(P), q = wdQuota(), L = wdLv(P), left = Math.max(0, q - T.n), fresh = left ? wdFresh(D, P, left, wdCtx()).length : 0;
    const none = !S.all && !P.pt, doneToday = !S.due && !left;
    const mins = Math.max(1, Math.round((S.due * 7 + fresh * 25) / 60));
    const mast = lv => D.lv[lv].filter(it => { const s = wdSt(P, it[0]); return s && s.b >= WD_KNOWN; }).length;
    const lvRow = lv => { const N = lv === 3 ? D.target['3'] : D.lv[lv].length, m = Math.min(N, mast(lv)), pc = Math.round(m * 100 / Math.max(1, N));
      return `<div class="wdlr${lv === L ? ' on' : ''}"><div class="wdlx"><b>${WD_LV[lv][0]}${lv === L ? _T('<span class="wdnow">تتعلم منه الحين</span>') : ''}</b><small>${WD_LV[lv][1]}</small></div>
        <div class="wdlb"><i class="pg" aria-hidden="true"><span style="width:${pc}%"></span></i><span class="wdln">${_T`أتقنت <bdi dir="ltr">${m} / ${N}</bdi>`}</span></div>
        ${lv === L ? '' : `<button type="button" class="lnk wdpick" data-lv="${lv}">${_T('تعلّم منه')}</button>`}</div>`; };
    const list = Object.keys(P.a).map(id => [D.by[id], wdSt(P, id)]).filter(x => x[0] && x[1]);
    const tabL = list.filter(x => WDL.tab === 'learn' ? x[1].b < WD_KNOWN : x[1].b >= WD_KNOWN);
    const qq = WDL.q.trim().toLowerCase(), shown = (qq ? tabL.filter(x => x[0][1].toLowerCase().indexOf(qq) >= 0 || wdAr(x[0]).indexOf(qq) >= 0) : tabL)
      .sort((a, b) => a[1].d - b[1].d || b[0][4] - a[0][4]).slice(0, 300);
    const t0 = wdDay(), when = s => s.d <= t0 ? _T('مراجعتها اليوم') : s.d === t0 + 1 ? _T('مراجعتها بكرة') : _T`مراجعتها بعد ${dLabel(s.d - t0)}`;
    W.innerHTML = _T`<section class="wdh"><div><h1>كلماتي</h1><p>كلمات أسئلة الدورة نفسها، مرتّبة من الأكثر تكراراً. تدرّب عليها كل يوم وتفهم إنجليزي الاختبار.</p></div></section>
      ${none ? '' : lvCard(wdLvl(D, P))}
      ${none ? _T`<section class="wdtest"><span class="wdti" aria-hidden="true">🧭</span><div><h2>حدّد مستواك أول</h2><p>36 كلمة من كلمات الدورة، تقريباً 5 دقايق. اللي تعرفه ما نعيده عليك، واللي ما تعرفه يدخل كلماتك.</p></div>
        <div class="wdta"><a class="btn gold" href="#words-test">▶ ابدأ الاختبار</a><button type="button" class="btn ghost" id="wdskip">ابدأ من المستوى الأول</button></div></section>` : ''}
      ${none ? '' : _T`<section class="wdday${doneToday ? ' done' : ''}"><div class="wddh"><h2>${doneToday ? _T('✓ خلّصت تدريب اليوم') : _T('تدريب اليوم')}</h2>
          <p>${doneToday ? (S.tom ? _T`بكرة تراجع ${wdNw(S.tom)}. تقدر تاخذ كلمات زيادة الحين.` : _T('تقدر تاخذ كلمات زيادة الحين.')) : _T`تقريباً ${wdMin(mins)}`}</p></div>
        <ul class="wdchips"><li><b>${S.due}</b><span>${_T('مراجعة اليوم')}</span></li><li><b>${doneToday ? T.n : fresh}</b><span>${doneToday ? _T('جديدة تدرّبت عليها اليوم') : _T('جديدة')}</span></li><li><b>${T.k}</b><span>${_T('عرفتها من أول مرة اليوم')}</span></li></ul>
        <div class="wdta">${doneToday ? _T('<a class="btn" href="#words-more">✨ كلمات زيادة</a>') : _T('<a class="btn gold" href="#words-go">▶ ابدأ تدريب اليوم</a>')}${P.pt ? '' : _T('<a class="btn ghost" href="#words-test">🧭 اختبار المستوى</a>')}</div></section>`}
      <section class="wdtiles"><div><b>${S.mast}</b><span>${_T('كلمة أتقنتها')}</span></div><div><b>${S.learn}</b><span>${_T('كلمة تتعلمها')}</span></div><div><b>${S.tom}</b><span>${_T('مراجعة بكرة')}</span></div></section>
      <a class="wdchl" href="#words-challenge"><span class="wdti" aria-hidden="true">⏱</span><span class="wvqx"><b>${_T('تحدي الدقيقة')}</b><small>${_T('حوّل السؤال لمعادلة، أو اختر كلمة الربط اللي تكمّل الجملة')}${P.cb ? _T` · أفضل نتيجة لك ${P.cb}` : ''}</small></span><span class="wvqg" aria-hidden="true">${EN ? '›' : '‹'}</span></a>
      <a class="wdchl" href="#skills"><span class="wdti" aria-hidden="true">📖</span><span class="wvqx"><b>${_T`تغطيتك ${wdCovNote(D).all}%`}</b><small>${_T('كم تعرف من كلام أسئلة الدورة، ولكل قسم ونموذج، واختبار الأسبوع')}</small></span><span class="wvqg" aria-hidden="true">${EN ? '›' : '‹'}</span></a>
      <h2 class="h2">المستويات</h2>
      <section class="wdlv">${[1, 2, 3].map(lvRow).join('')}</section>
      <p class="wdlvn mut">${_T`كلماتك الجديدة كل يوم: <b>${wdNw(q)}</b> حسب وقتك في مسارك. المستوى الثالث هدفه الكلمات اللي توصلك لفهم 90٪ من كلام أسئلة الدورة.`}</p>
      <h2 class="h2">قائمة كلماتي</h2>
      ${list.length ? _T`<div class="tabs sm wdtabs" role="tablist"><button type="button" role="tab" data-t="learn" class="${WDL.tab === 'learn' ? 'on' : ''}">تتعلمها <small>${S.learn}</small></button><button type="button" role="tab" data-t="mast" class="${WDL.tab === 'mast' ? 'on' : ''}">أتقنتها <small>${S.mast}</small></button></div>
        <div class="vsearch"><input id="wdq" class="ltr" placeholder="${_T('ابحث عن كلمة… search')}" autocomplete="off" value="${esc(WDL.q)}"></div>
        <div class="wdlist">${shown.map(([it, s]) => `<div class="vr wdr"><span class="wdre"><b class="ltr" lang="en">${esc(it[1])}</b>${sayBtn(it[1], 'en', '', 'sm')}</span><span class="wdra">${esc(wdAr(it))}${wdKind(it) ? `<small class="wdkt">${wdKind(it)}</small>` : ''}</span><small class="wdwhen">${when(s)}</small></div>`).join('') || _T('<p class="mut">ما فيه كلمات هنا للحين.</p>')}</div>`
        : _T('<p class="mut">لما تبدأ، تطلع هنا كل كلمة تدرّبت عليها ومتى مراجعتها.</p>')}
      <p class="wdfoot"><a href="#vocab">📖 قاموس الكلمات</a></p>`;
    bindCtl();
    const sk = $('#wdskip'); if (sk) sk.onclick = () => { const P2 = wdP(); P2.lv = 1; wdSave(P2); location.hash = 'words-go'; };
    document.querySelectorAll('.wdpick').forEach(b => b.onclick = () => { const P2 = wdP(); P2.lv = +b.dataset.lv; wdSave(P2); wdPaint(D); toast(_T('تمام، كلماتك الجديدة تجي من ') + WD_LV[P2.lv][0]); });
    document.querySelectorAll('.wdtabs button').forEach(b => b.onclick = () => { WDL.tab = b.dataset.t; wdPaint(D); });
    const qi = $('#wdq'); if (qi) qi.oninput = () => { WDL.q = qi.value; const pos = qi.selectionStart; wdPaint(D); const n = $('#wdq'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} } };
  }

  // ▶ تدريب اليوم (#words-go) أو كلمات زيادة (#words-more)
  let WS = null;   // {D, EX, q: [{it, mode, kind, ar?}], i, n, k, r, bad, badw, again, quota, fresh, fi, more}
  async function renderWordsGo(more) {
    document.title = _T('تدريب كلماتي | Q-Guide'); document.onkeydown = null;
    app.innerHTML = wdTop(_T('📚 تدريب كلماتي'), '<span class="chip cnt" id="wdcnt"></span>') + '<div class="pbar"><i id="wdpb"></i></div><main class="wrap wdg" id="wdg"><div class="center"><div class="spin" style="margin:0 auto"></div></div></main>'; bindCtl();
    const D = await wdReady($('#wdg')); if (!D || !/^#words-(go|more)$/.test(location.hash)) return;
    const EX = await Promise.race([wdExLoad().catch(() => null), new Promise(r => setTimeout(() => r(null), 2500))]);
    if (!/^#words-(go|more)$/.test(location.hash)) return;
    const P = wdP(), t = wdDay(), T = wdToday(P), due = [];
    for (const id in P.a) { const s = wdSt(P, id); if (s && s.d <= t && D.by[id]) due.push([s.d, s.b, D.by[id]]); }
    due.sort((a, b) => a[0] - b[0] || b[2][4] - a[2][4]);
    const quota = more ? wdQuota() : Math.max(0, wdQuota() - T.n);
    const rev = (more ? [] : due.slice(0, 80)).map(([d, b, it], k) => ({ it, kind: 'rev', mode: wdMode(it, b, k, EX) }));
    WS = { D, EX, quota, q: rev, fresh: wdFresh(D, P, Math.max(quota * 3, 12), wdCtx()), fi: 0, i: 0, n: 0, k: 0, r: 0, bad: 0, badw: new Set(), again: [], more };
    wdNext();
  }
  // الكلمة الجاية: المراجعات أول، بعدها كلمات جديدة لين يتعلم حصة اليوم (اللي يعرفها من أول مرة ما تنحسب)، وآخر شي اللي غلط فيها مرة ثانية
  function wdNext() {
    const S = WS; if (!S) return;
    if (S.i >= S.q.length) {
      if (S.n < S.quota && S.fi < S.fresh.length) S.q.push({ it: S.fresh[S.fi++], kind: 'new', mode: 'ea' });
      else if (S.again.length) S.q.push(S.again.shift());
    }
    if (S.i >= S.q.length) return wdDone();
    wdShow();
  }
  function wdShow() {
    const S = WS, x = S.q[S.i], it = x.it, total = Math.max(S.q.length, S.i + 1 + (S.quota - S.n > 0 ? S.quota - S.n : 0) + S.again.length);
    let stem, opts, aro = true, tag2 = wdKind(it);
    if (x.mode === 'ctx') {   // 🔤 الكلمة داخل سؤال حقيقي من الدورة: معناها في هالجملة
      const ex = S.EX[it[0]], e = ex[(S.i + it[4]) % ex.length], q = /^q/.test(e[0]);
      x.ar = q ? it[9] || it[8] : it[10] || it[8]; opts = wdOpts(S.D, it, false, x.ar); tag2 = _T('🔤 داخل سؤال');
      stem = _T`<p class="wdctx ltr" lang="en">${wdMarkIn(e[1], it)}</p><p class="wdsrc">من أسئلة ${SET_NAME(e[0])}</p><p class="wdask">وش معنى الكلمة اللي تحتها خط؟</p>`;
    } else if (x.mode === 'op') {   // ➗ عملية الكلمة في الحساب
      opts = wdOpOpts(S.D, it); tag2 = _T('➗ العملية');
      stem = `<p class="wdw ltr" lang="en">${esc(it[1])} ${sayBtn(it[1], 'en', '', 'wds')}</p><p class="wdask">${_T('وش العملية في الحساب؟')}</p>`;
    } else if (x.mode === 'ae') {
      opts = wdOpts(S.D, it, true); aro = false;
      stem = `<p class="wdw wdar">${esc(wdAr(it))}</p><p class="wdask">${_T('وش هي بالإنجليزي؟')}</p>`;
    } else {
      opts = wdOpts(S.D, it, false);
      stem = `<p class="wdw ltr" lang="en">${esc(it[1])} ${sayBtn(it[1], 'en', '', 'wds')}</p><p class="wdask">${_T('وش معناها؟')}</p>`;
    }
    x.opts = opts; x.done = false;
    $('#wdcnt').innerHTML = `<bdi dir="ltr">${S.i + 1} / ${total}</bdi>`; $('#wdpb').style.width = Math.round(S.i * 100 / Math.max(1, total)) + '%';
    const tag = x.kind === 'new' ? _T('✨ جديدة') : x.kind === 'again' ? _T('🔁 مرة ثانية') : _T('🔁 مراجعة');
    $('#wdg').innerHTML = `<div class="q wdq"><div class="hd"><span class="n">${tag}</span>${tag2 ? `<span class="tag">${tag2}</span>` : ''}</div>${stem}
        <div class="opts two wdo${aro ? ' wdaro' : ''}${x.mode === 'op' ? ' wdops' : ''}">${opts.map((o, k) => `<button type="button" class="opt" data-k="${k}"${aro ? '' : ' lang="en"'}><span class="L">${k + 1}</span><span><bdi>${esc(o.t)}</bdi></span></button>`).join('')}</div>
        <button type="button" class="btn ghost wdk" id="wdk">${_T('🤷 ما أعرفها')}</button>
        <div id="wdfb"></div>
        <div class="acts" id="wdact" style="display:none"><span class="sp"></span><button class="btn" id="wdnx">${_T('التالي ←')}</button></div>
        <div class="kbd" style="margin-top:8px">${_T('<bdi dir="ltr">1–4</bdi> للاختيار · <bdi dir="ltr">0</bdi> ما أعرفها · <bdi dir="ltr">Enter</bdi> التالي')}</div></div>`;
    document.querySelectorAll('.wdq .opt').forEach(b => b.onclick = () => wdPick(+b.dataset.k));
    $('#wdk').onclick = () => wdPick(-1); $('#wdnx').onclick = () => { S.i++; wdNext(); };
    document.onkeydown = e => { if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || '')) return;
      const m = /^(?:Digit|Numpad)([0-4])$/.exec(e.code || '');
      if (m && !x.done) { e.preventDefault(); wdPick(+m[1] - 1); }
      else if ((e.key || '') === 'Enter' && x.done) { e.preventDefault(); S.i++; wdNext(); } };
  }
  function wdPick(k) {
    const S = WS, x = S.q[S.i]; if (!x || x.done) return; x.done = true;
    const it = x.it, ok = k >= 0 && x.opts[k].ok, P = wdP(), first = !P.a[it[0]], T = wdToday(P);
    const b = wdMark(P, it, ok);
    if (x.kind === 'new') { if (ok && first) { S.k++; T.k++; } else if (first) { S.n++; T.n++; } }
    else if (x.kind === 'rev') { S.r++; T.r++; }
    if (!ok) { S.bad++; S.badw.add(it[0]); if (x.kind !== 'again') S.again.push({ it, kind: 'again', mode: x.mode === 'op' ? 'op' : 'ea' }); }
    P.dd = T; wdSave(P);
    document.querySelectorAll('.wdq .opt').forEach((o, j) => { o.disabled = true; if (x.opts[j].ok) o.classList.add('ok'); else if (j === k) o.classList.add('bad'); });
    $('#wdk').disabled = true;
    const okB = document.querySelector('.wdq .opt.ok'); if (okB && !RM()) { if (ok) burst(okB); else { const bb = document.querySelector('.wdq .opt.bad'); if (bb) bb.classList.add('shake'); } }
    const back = b === 0 ? _T('ترجع لك بكرة، ونعيدها لك آخر التدريب.') : WD_INT[b] === 1 ? _T('ترجع لك بكرة.') : _T`ترجع لك بعد ${dLabel(WD_INT[b])}.`;
    const two = it[9] && it[10] ? _T`<p class="wdtwo">في الكمي: <b>${esc(it[9])}</b> · في اللفظي: <b>${esc(it[10])}</b></p>` : '';
    const where = wdSets(it), how = S.D.oph[it[0]];
    const head = ok ? (first && x.kind === 'new' ? _T('✅ تعرفها') : _T('✅ صح')) : x.mode === 'op' ? (k < 0 ? _T('العملية:') : _T('❌ العملية:')) : k < 0 ? _T('معناها:') : _T('❌ معناها:');
    $('#wdfb').innerHTML = _T`<div class="fb ${ok ? 'ok' : 'bad'} wdfb"><div class="h">${head}</div>
      ${x.mode === 'op' ? _T`<p class="wdopb"><b dir="ltr">${esc(it[13])}</b>${how ? ` <span>${esc(how)}</span>` : ''}</p>` : ''}
      <p class="wdpair"><b class="ltr" lang="en">${esc(it[1])}</b> ${sayBtn(it[1], 'en', '', 'sm')} <span>${esc(x.ar || wdAr(it))}</span></p>${two}
      ${x.mode !== 'op' && it[13] && how ? _T`<p class="wdop">في الحساب: <b dir="ltr">${esc(it[13])}</b></p>` : ''}
      ${where ? _T`<p class="wdwh">تجي في: ${where}</p>` : ''}<p class="wdbk">${back}</p></div>`;
    $('#wdact').style.display = '';
    if (ok) setTimeout(() => { if (WS === S && S.q[S.i] === x) { S.i++; wdNext(); } }, 1100); else $('#wdnx').focus();
  }
  function wdDone() {
    const S = WS; WS = null; document.onkeydown = null; try { wdCovNote(S.D); } catch (e) {}   // 📖 تغطيته بعد التدريب
    const P = wdP(), st = wdStats(P), learned = S.n, known = S.k, rev = S.r;
    if (!S.q.length) { app.innerHTML = wdTop(_T('📚 تدريب كلماتي')) + _T`<main class="wrap wdg"><section class="sum wdsum"><h2>✓ ما عندك شي اليوم</h2><p>خلّصت مراجعاتك وكلماتك الجديدة. تقدر تاخذ كلمات زيادة.</p><div class="wdta c"><a class="btn" href="#words-more">✨ كلمات زيادة</a><a class="btn ghost" href="#words">📚 كلماتي</a></div></section></main>`; bindCtl(); return; }
    app.innerHTML = wdTop(_T('📚 تدريب كلماتي')) + _T`<main class="wrap wdg"><section class="sum wdsum">
        <h2>${S.bad ? _T('خلّصت تدريبك 👏') : _T('ولا غلطة! 🎉')}</h2>
        <ul class="wdchips c">${rev ? _T`<li><b>${rev}</b><span>راجعتها</span></li>` : ''}<li><b>${learned}</b><span>${_T('جديدة تدرّبت عليها')}</span></li><li><b>${known}</b><span>${_T('عرفتها من أول مرة')}</span></li>${S.badw.size ? _T`<li class="bad"><b>${S.badw.size}</b><span>غلطت فيها، ترجع بكرة</span></li>` : ''}</ul>
        <p class="wdtot">${_T`صرت متقن <b>${wdNw(st.mast)}</b> من كلمات أسئلة الدورة.`}</p>
        <div class="wdta c"><a class="btn gold" href="#words">📚 كلماتي</a><a class="btn ghost" href="#words-more">✨ كلمات زيادة</a></div></section></main>`;
    bindCtl();
  }

  // 🧭 اختبار تحديد المستوى: 36 كلمة (12 من كل مستوى) · اختر المعنى أو «ما أعرفها» · أقل من 9 من 12 في مستوى = يبدأ منه
  //   يشتغل في صفحة #words-test وفي خطوات ما بعد الدفع (obDlg) · الصح = يعرفها (ترجع بعد أسبوع) · الغلط = تدخل كلماته اليوم
  function wdTestItems(D) {
    const pick = (k, n) => wdShuf((D.pool[k] || []).filter(id => D.by[id])).slice(0, n).map(id => D.by[id]);
    const g1 = pick('l1t', 6).concat(pick('l1f', 6)), g2 = pick('l2l', 8).concat(pick('l2p', 4)), g3 = pick('l3a', 4).concat(pick('l3b', 4), pick('l3c', 4));
    return [].concat(wdShuf(g1).map(it => ({ it, g: 1 })), wdShuf(g2).map(it => ({ it, g: 2 })), wdShuf(g3).map(it => ({ it, g: 3 })));
  }
  const wdElv = sc => sc[1] <= 5 ? 'A1' : sc[1] <= 8 ? 'A2' : sc[2] <= 8 ? 'B1' : sc[3] <= 8 ? 'B2' : 'C1';
  // يرسم الاختبار داخل W (صفحة أو نافذة) · done(res) = {lv, sc, ok, n, elv} · quit() = وقّف
  function wdTestRun(W, D, done, quit) {
    const Q = wdTestItems(D), A = [];
    const show = i => {
      const { it } = Q[i], opts = wdOpts(D, it, false);
      W.innerHTML = _T`<div class="obq-h"><b>اختبار تحديد المستوى</b><span class="mut"><bdi dir="ltr">${i + 1} / ${Q.length}</bdi></span></div><div class="obbar"><i style="width:${Math.round(i * 100 / Q.length)}%"></i></div>
        <p class="wdw ltr wdtw" lang="en">${esc(it[1])} ${sayBtn(it[1], 'en', '', 'wds')}</p><p class="wdask">وش معناها؟ <small>لو ما تعرفها لا تخمّن، اضغط «ما أعرفها».</small></p>
        <div class="opts two wdo wdaro">${opts.map((o, k) => `<button type="button" class="opt" data-k="${k}"><span class="L">${k + 1}</span><span>${esc(o.t)}</span></button>`).join('')}</div>
        <div class="acts"><button type="button" class="btn ghost wdk" id="wdk">🤷 ما أعرفها</button><span class="sp"></span><button type="button" class="btn ghost" id="wdtx">وقّف الاختبار</button></div>`;
      let gone = false;
      const go = k => { if (gone) return; gone = true; const ok = k >= 0 && opts[k].ok; A[i] = ok;
        W.querySelectorAll('.opt').forEach((o, j) => { o.disabled = true; if (opts[j].ok) o.classList.add('ok'); else if (j === k) o.classList.add('bad'); });
        setTimeout(() => { if (i + 1 < Q.length) show(i + 1); else fin(); }, ok ? 450 : 900); };
      W.querySelectorAll('.opt').forEach(b => b.onclick = () => go(+b.dataset.k));
      W.querySelector('#wdk').onclick = () => go(-1); W.querySelector('#wdtx').onclick = () => { document.onkeydown = null; quit(); };
      document.onkeydown = e => { const m = /^(?:Digit|Numpad)([0-4])$/.exec(e.code || ''); if (m) { e.preventDefault(); go(+m[1] - 1); } };
    };
    const fin = () => {
      document.onkeydown = null;
      const sc = { 1: 0, 2: 0, 3: 0 }; Q.forEach((x, i) => { if (A[i]) sc[x.g]++; });
      const lv = sc[1] < 9 ? 1 : sc[2] < 9 ? 2 : 3, P = wdP(), t = wdDay();
      Q.forEach((x, i) => { const s = wdSt(P, x.it[0]); if (A[i]) { if (!s || s.b < WD_KNOWN) wdPut(P, x.it[0], WD_KNOWN, t + WD_INT[WD_KNOWN], t); } else if (!s || s.b >= 1) wdPut(P, x.it[0], 0, t, t); });
      P.pt = { at: Date.now(), lv, s: [sc[1], sc[2], sc[3]] }; delete P.lv; wdSave(P);
      done({ lv, sc, ok: sc[1] + sc[2] + sc[3], n: Q.length, elv: wdElv(sc) });
    };
    show(0);
  }
  const wdResHtml = r => _T`<div class="wdres"><p class="obsc">عرفت <b>${r.ok}</b> من ${r.n} كلمة</p>
      <ul class="wdchips">${[1, 2, 3].map(k => `<li class="${r.sc[k] >= 9 ? 'ok' : ''}"><b><bdi dir="ltr">${r.sc[k]}/12</bdi></b><span>${WD_LV[k][0]}</span></li>`).join('')}</ul>
      <p>تبدأ كلماتك من <b>${WD_LV[r.lv][0]}</b>: ${WD_LV[r.lv][1]}. الكلمات اللي ما عرفتها انضافت لكلماتك، وتطلع لك في تدريب اليوم.</p></div>`;
  async function renderWordsTest() {
    document.title = _T('اختبار تحديد المستوى | Q-Guide'); document.onkeydown = null;
    app.innerHTML = wdTop(_T('🧭 اختبار تحديد المستوى')) + '<main class="wrap wdg"><div class="q wdtst" id="wdt"><div class="center"><div class="spin" style="margin:0 auto"></div></div></div></main>'; bindCtl();
    const W = $('#wdt'), D = await wdReady(W); if (!D || location.hash !== '#words-test') return;
    W.innerHTML = _T`<h2 class="wdth">🧭 اختبار تحديد المستوى</h2><p>36 كلمة من كلمات أسئلة الدورة، تقريباً 5 دقايق. اختر معنى كل كلمة، وإذا ما تعرفها اضغط «ما أعرفها» بدل ما تخمّن، عشان نبدأ لك من المكان الصح.</p>
      <div class="wdta"><button type="button" class="btn gold" id="wdtgo">▶ ابدأ</button><a class="btn ghost" href="#words">رجوع</a></div>`;
    $('#wdtgo').onclick = () => wdTestRun(W, D, r => { try { wdCovNote(D); } catch (e) {}
      W.innerHTML = _T`<h2 class="wdth">${r.lv === 3 ? _T('مستواك ممتاز 👏') : _T('نتيجة الاختبار')}</h2>${wdResHtml(r)}<div class="wdta"><a class="btn gold" href="#words-go">▶ ابدأ تدريب اليوم</a><a class="btn ghost" href="#words">📚 كلماتي</a></div>`;
    }, () => { location.hash = 'words'; });
  }

  // ---------- ⏱ v123: تحدي الدقيقة (#words-challenge) — المرحلة الرابعة من مسار الإنجليزي ----------
  // دقيقة وحدة، جاوب أكثر عدد صح · نوعين بالتناوب:
  //   «حوّل الجملة لمعادلة» = جمل كمي قصيرة نكتبها بقوالب (WC_EQ، أرقام عشوائية، مو من البنك)؛ كل خيار غلط = غلطة مشهورة في قراءة العبارة، والقاعدة بعد الجولة
  //   «اختر كلمة الربط» = جملة حقيقية من أسئلة الدورة (WDLK من wordex.bin المشفّر) والفراغ مكان كلمة الربط؛ الخيارات الغلط كلمات ربط وظيفتها غير (D.lfn: عكس، سبب، مثال…)
  //   الحفظ: P.dd.c = أفضل نتيجة اليوم · P.dd.cr = جولات اليوم (جولة فيها إجابة) · P.cb = أفضل نتيجة له (تنزامن مع حسابه)
  const wcN = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const WC_EQ = [
    () => { const a = wcN(2, 9), b = wcN(11, 30); return [`${a} more than a number is ${b}.`, `x + ${a} = ${b}`, [`x − ${a} = ${b}`, `${a}x = ${b}`, `${a} − x = ${b}`], _T`<bdi dir="ltr">more than</bdi> يعني نجمع: <bdi dir="ltr">x + ${a}</bdi>`]; },
    () => { const a = wcN(2, 9), b = wcN(5, 30); return [`${a} less than a number is ${b}.`, `x − ${a} = ${b}`, [`${a} − x = ${b}`, `x + ${a} = ${b}`, `x ÷ ${a} = ${b}`], _T`<bdi dir="ltr">less than</bdi> تقلب الترتيب: <bdi dir="ltr">${a} less than x</bdi> = <bdi dir="ltr">x − ${a}</bdi>، مو <bdi dir="ltr">${a} − x</bdi>`]; },
    () => { const b = 2 * wcN(4, 20); return [`Twice a number is ${b}.`, `2x = ${b}`, [`x + 2 = ${b}`, `x ÷ 2 = ${b}`, `x² = ${b}`], _T('<bdi dir="ltr">twice</bdi> = ضعف، يعني نضرب في 2')]; },
    () => { const b = wcN(3, 25); return [`Half of a number is ${b}.`, `x ÷ 2 = ${b}`, [`2x = ${b}`, `x − 2 = ${b}`, `2 ÷ x = ${b}`], _T('<bdi dir="ltr">half of</bdi> = نص، يعني نقسم على 2')]; },
    () => { const a = wcN(2, 9), b = wcN(11, 30); return [`The sum of a number and ${a} is ${b}.`, `x + ${a} = ${b}`, [`${a}x = ${b}`, `x − ${a} = ${b}`, `x ÷ ${a} = ${b}`], _T('<bdi dir="ltr">the sum of</bdi> = المجموع، يعني نجمع')]; },
    () => { const a = wcN(2, 9), b = wcN(3, 20); return [`The difference between a number and ${a} is ${b}.`, `x − ${a} = ${b}`, [`x + ${a} = ${b}`, `${a}x = ${b}`, `x ÷ ${a} = ${b}`], _T`<bdi dir="ltr">the difference between</bdi> = الفرق، يعني نطرح: <bdi dir="ltr">x − ${a}</bdi>`]; },
    () => { const a = wcN(3, 9), b = a * wcN(2, 9); return [`The product of a number and ${a} is ${b}.`, `${a}x = ${b}`, [`x + ${a} = ${b}`, `x ÷ ${a} = ${b}`, `x − ${a} = ${b}`], _T('<bdi dir="ltr">the product of</bdi> = حاصل الضرب، يعني نضرب')]; },
    () => { const a = wcN(2, 9), b = wcN(2, 12); return [`A number divided by ${a} is ${b}.`, `x ÷ ${a} = ${b}`, [`${a} ÷ x = ${b}`, `${a}x = ${b}`, `x − ${a} = ${b}`], _T`<bdi dir="ltr">divided by ${a}</bdi> = نقسم على ${a}، والعدد اللي قبلها هو اللي ينقسم`]; },
    () => { const a = wcN(2, 6), c = wcN(2, 9), b = wcN(15, 60); return [`${a} times a number, increased by ${c}, is ${b}.`, `${a}x + ${c} = ${b}`, [`${a}(x + ${c}) = ${b}`, `${a}x − ${c} = ${b}`, `${a} + x + ${c} = ${b}`], _T`<bdi dir="ltr">${a} times a number</bdi> = <bdi dir="ltr">${a}x</bdi>، وبعدها <bdi dir="ltr">increased by ${c}</bdi> يعني نجمع ${c}`]; },
    () => { const a = wcN(2, 6), c = wcN(2, 9), b = wcN(15, 60); return [`${a} times the sum of a number and ${c} is ${b}.`, `${a}(x + ${c}) = ${b}`, [`${a}x + ${c} = ${b}`, `${a}(x − ${c}) = ${b}`, `${a} + x + ${c} = ${b}`], _T('<bdi dir="ltr">times the sum</bdi>: نجمع أول داخل القوس، وبعدين نضرب')]; },
    () => { const a = wcN(3, 50); return [`A number is at least ${a}.`, `x ≥ ${a}`, [`x ≤ ${a}`, `x > ${a}`, `x < ${a}`], _T('<bdi dir="ltr">at least</bdi> = على الأقل، يعني أكبر من أو يساوي')]; },
    () => { const a = wcN(3, 50); return [`A number is at most ${a}.`, `x ≤ ${a}`, [`x ≥ ${a}`, `x < ${a}`, `x > ${a}`], _T('<bdi dir="ltr">at most</bdi> = على الأكثر، يعني أصغر من أو يساوي')]; },
    () => { const a = wcN(5, 30), c = wcN(2, 9); return [`A number exceeds ${a} by ${c}.`, `x − ${a} = ${c}`, [`${a} − x = ${c}`, `x + ${a} = ${c}`, `${a}x = ${c}`], _T`<bdi dir="ltr">exceeds ${a} by ${c}</bdi> = يزيد على ${a} بمقدار ${c}، يعني الفرق بينهم ${c}`]; },
    () => { const a = wcN(4, 20), pq = [[2, 3], [3, 4], [3, 5], [4, 5], [2, 5]][wcN(0, 4)], p = pq[0], q = pq[1]; return [`The ratio of a number to ${a} is ${p} to ${q}.`, `x : ${a} = ${p} : ${q}`, [`${a} : x = ${p} : ${q}`, `x : ${a} = ${q} : ${p}`, `x : ${p} = ${a} : ${q}`], _T`<bdi dir="ltr">the ratio of x to ${a}</bdi> = <bdi dir="ltr">x : ${a}</bdi>، بنفس ترتيب الجملة`]; },
    () => { const p = [10, 20, 25, 30, 40, 50][wcN(0, 5)], d = String(p / 100), b = wcN(3, 30); return [`${p}% of a number is ${b}.`, `${d}x = ${b}`, [`${d} × ${b} = x`, `x + ${p} = ${b}`, `${p}x = ${b}`], _T`<bdi dir="ltr">${p}% of</bdi> يعني نضرب في <bdi dir="ltr">${d}</bdi>`]; } ];
  const LFN_EN = { 'عكس': 'contrast', 'سبب': 'cause', 'مثال': 'example', 'نفي': 'negation', 'زمن': 'time', 'بديل': 'instead', 'شرط': 'condition', 'إضافة': 'adding', 'اختيار': 'choice', 'وصل': 'linking', 'غاية': 'purpose', 'تشابه': 'similarity', 'نتيجة': 'result', 'مصدر': 'source', 'مكان': 'place', 'ترتيب': 'order', 'استثناء': 'exception' };   // i18n:skip
  const lfnSplit = fn => String(fn || '').split(/\s+أو\s+/);   // i18n:skip
  const lfnT = fn => EN ? lfnSplit(fn).map(x => LFN_EN[x] || x).join(' or ') : String(fn || '');
  function wcEq(f) { const v = f(); return { k: 'eq', s: v[0], r: v[1], h: v[3], opts: wdShuf([{ t: v[1], ok: true }].concat(v[2].map(t => ({ t, ok: false })))) }; }
  function wcLk(D, row) {
    const set = row[0], s = row[1], a = row[2], n = row[3], id = row[4], it = D.by[id], fn = D.lfn[id], ans = s.slice(a, a + n);
    if (!it || !fn || ans.toLowerCase() !== it[1]) return null;
    const toks = lfnSplit(fn), cap = /^[A-Z]/.test(ans), multi = /\s/.test(it[1]);
    const far = Object.keys(D.lfn).filter(k => k !== id && D.by[k] && !lfnSplit(D.lfn[k]).some(t => toks.indexOf(t) >= 0));
    const pool = wdShuf(far.filter(k => /\s/.test(D.by[k][1]) === multi)).concat(wdShuf(far.filter(k => /\s/.test(D.by[k][1]) !== multi)));
    const pick = [], fns = {};
    for (const pass of [0, 1]) for (const k of pool) { if (pick.length >= 3) break; const w = D.by[k][1], f = D.lfn[k]; if (pick.indexOf(w) >= 0 || (!pass && fns[f])) continue; fns[f] = 1; pick.push(w); }
    const fix = w => cap ? w[0].toUpperCase() + w.slice(1) : w;
    return { k: 'lk', s, a, n, set, it, fn, opts: wdShuf([{ t: ans, ok: true }].concat(pick.map(w => ({ t: fix(w), ok: false })))) };
  }
  function wcBuild(D, k) {   // معادلة، كلمة ربط، معادلة… (لو جمل كلمات الربط ما وصلت: معادلات بس)
    const eq = wdShuf(WC_EQ), lk = wdShuf((WDLK || []).filter(r => D.by[r[4]] && D.lfn[r[4]])), out = [];
    let qi = 0, vi = 0;
    while (out.length < k) { let x = null; if (out.length % 2) while (!x && vi < lk.length) x = wcLk(D, lk[vi++]); out.push(x || wcEq(eq[qi++ % eq.length])); }
    return out;
  }
  let WC = null;   // {D, items, i, ok, n, log, end, timer, lock, over}
  const wcStop = () => { if (WC) { clearInterval(WC.timer); WC = null; } };
  const wcStats = () => { const P = wdP(), T = wdToday(P); return { c: T.c || 0, cr: T.cr || 0, cb: P.cb || 0 }; };
  const wcChips = (x, g) => _T`<ul class="wdchips c"><li><b>${x.c}</b><span>أفضل نتيجة اليوم</span></li><li><b>${x.cb}</b><span>أفضل نتيجة لك</span></li><li class="${x.cr >= g ? 'ok' : ''}"><b>${x.cr}</b><span>جولات اليوم</span></li></ul>`;
  const wcBack = () => engToday() ? _T('<a class="btn ghost" href="#">رجوع لمسارك</a>') : _T('<a class="btn ghost" href="#">🏠 الرئيسية</a>');
  async function renderWordsCh() {
    wcStop(); document.title = _T('تحدي الدقيقة | Q-Guide'); document.onkeydown = null;
    app.innerHTML = wdTop(_T('⏱ تحدي الدقيقة'), '<span class="chip cnt wccnt" id="wccnt"></span>') + '<div class="pbar"><i id="wcpb" style="width:0"></i></div><main class="wrap wdg" id="wcg"><div class="center"><div class="spin" style="margin:0 auto"></div></div></main>'; bindCtl();
    const D = await wdReady($('#wcg')); if (!D || location.hash !== '#words-challenge') return;
    await Promise.race([wdExLoad().catch(() => null), new Promise(r => setTimeout(r, 2500))]);
    if (location.hash !== '#words-challenge') return;
    wcIntro(D);
  }
  function wcIntro(D) {
    const W = $('#wcg'); if (!W) return; const lk = !!(WDLK && WDLK.length);
    W.innerHTML = _T`<section class="q wdtst wci"><h2 class="wdth">⏱ تحدي الدقيقة</h2>
        <p>${lk ? _T('عندك دقيقة وحدة: حوّل الجملة لمعادلة، أو اختر كلمة الربط اللي تكمّل الجملة. جاوب أكثر عدد صح، وبعد الدقيقة تشوف الصح والقاعدة.') : _T('عندك دقيقة وحدة: حوّل الجملة لمعادلة. جاوب أكثر عدد صح، وبعد الدقيقة تشوف الصح والقاعدة.')}</p>
        ${wcChips(wcStats(), wdChGoal())}
        <div class="wdta c"><button type="button" class="btn gold" id="wcgo">▶ ابدأ الجولة</button>${wcBack()}</div></section>`;
    const g = $('#wcgo'); g.onclick = () => wcRun(D); g.focus();
  }
  function wcRun(D) {
    wcStop(); if (!$('#wcg')) return;
    WC = { D, items: wcBuild(D, 30), i: 0, ok: 0, n: 0, log: [], end: Date.now() + 60000, timer: 0, lock: false, over: false };
    WC.timer = setInterval(wcTick, 200); wcTick(); wcShow();
  }
  function wcTick() {
    const S = WC; if (!S) return; const pb = $('#wcpb'), cn = $('#wccnt'); if (!pb || !cn || location.hash !== '#words-challenge') { wcStop(); return; }
    const left = Math.max(0, S.end - Date.now()); pb.style.width = (left / 600) + '%';
    cn.innerHTML = `⏱ <bdi dir="ltr">${Math.ceil(left / 1000)}</bdi>`; cn.classList.toggle('low', left <= 10000);
    if (!left) wcEnd();
  }
  function wcShow() {
    const S = WC, x = S && S.items[S.i], W = $('#wcg'); if (!x || !W) return;
    const stem = x.k === 'eq' ? `<p class="wdask">${_T('حوّل الجملة لمعادلة')}</p><p class="wcs ltr" lang="en">${esc(x.s)}</p>`
      : `<p class="wdask">${_T('اختر كلمة الربط اللي تكمّل الجملة')}</p><p class="wcs ltr" lang="en">${esc(x.s.slice(0, x.a))}<span class="wcbl"></span>${esc(x.s.slice(x.a + x.n))}</p>`;
    W.innerHTML = `<div class="q wdq wcq"><div class="hd"><span class="n">${x.k === 'eq' ? _T('➗ معادلة') : _T('🔗 كلمة ربط')}</span><span class="tag wcsc">${_T`صح ${S.ok}`}</span></div>${stem}
      <div class="opts two wdo wcopts">${x.opts.map((o, k) => `<button type="button" class="opt" data-k="${k}" lang="en"><span class="L">${k + 1}</span><span><bdi dir="ltr">${esc(o.t)}</bdi></span></button>`).join('')}</div>
      <div class="kbd" style="margin-top:8px">${_T('<bdi dir="ltr">1–4</bdi> للاختيار')}</div></div>`;
    W.querySelectorAll('.opt').forEach(b => b.onclick = () => wcPick(+b.dataset.k));
    document.onkeydown = e => { if (e.ctrlKey || e.metaKey || e.altKey) return; const m = /^(?:Digit|Numpad)([1-4])$/.exec(e.code || ''); if (m) { e.preventDefault(); wcPick(+m[1] - 1); } };
  }
  function wcPick(k) {
    const S = WC, x = S && S.items[S.i]; if (!x || S.lock || S.over || !x.opts[k]) return; S.lock = true;
    const ok = !!x.opts[k].ok; S.n++; if (ok) S.ok++; S.log.push({ x, k, ok });
    document.querySelectorAll('.wcq .opt').forEach((o, j) => { o.disabled = true; if (x.opts[j].ok) o.classList.add('ok'); else if (j === k) o.classList.add('bad'); });
    const sc = document.querySelector('.wcsc'); if (sc) sc.textContent = _T`صح ${S.ok}`;
    setTimeout(() => { if (WC !== S || S.over) return; S.lock = false; S.i++; if (S.i >= S.items.length) S.items = S.items.concat(wcBuild(S.D, 20)); wcShow(); }, ok ? 280 : 800);
  }
  function wcEnd() {
    const S = WC; if (!S || S.over) return; S.over = true; clearInterval(S.timer); document.onkeydown = null; WC = null;
    const P = wdP(), T = wdToday(P), rec = S.ok > 0 && S.ok > (P.cb || 0);
    if (S.n) { T.c = Math.max(T.c || 0, S.ok); T.cr = (T.cr || 0) + 1; P.dd = T; P.cb = Math.max(P.cb || 0, S.ok); wdSave(P); }   // جولة ما جاوب فيها ولا سؤال ما تنحسب
    const W = $('#wcg'); if (!W) return; const cn = $('#wccnt'); if (cn) { cn.textContent = ''; cn.classList.remove('low'); }
    const bad = S.log.filter(l => !l.ok), D = S.D;
    const li = l => { const x = l.x, mine = x.opts[l.k].t;
      if (x.k === 'eq') return `<li><p class="ltr" lang="en">${esc(x.s)}</p><p class="wcr">${_T('الصح:')} <b dir="ltr">${esc(x.r)}</b> · ${_T('اخترت:')} <s dir="ltr">${esc(mine)}</s></p><p class="wch">${x.h}</p></li>`;
      return `<li><p class="ltr" lang="en">${esc(x.s.slice(0, x.a))}<mark class="wdm">${esc(x.s.slice(x.a, x.a + x.n))}</mark>${esc(x.s.slice(x.a + x.n))}</p><p class="wcr"><b class="ltr" lang="en">${esc(x.it[1])}</b> = ${esc(wdAr(x.it))} · ${_T('وظيفتها:')} ${esc(lfnT(x.fn))} · ${_T('اخترت:')} <s dir="ltr">${esc(mine)}</s></p><p class="wch">${_T`من أسئلة ${SET_NAME(x.set)}`}</p></li>`; };
    W.innerHTML = _T`<section class="q wdtst wci"><h2 class="wdth">${rec ? _T('🏆 رقم جديد لك!') : S.n && !bad.length ? _T('ولا غلطة! 🎉') : _T('خلصت الدقيقة')}</h2>
        <p class="obsc">جاوبت <b>${S.ok}</b> صح من ${S.n}</p>
        ${wcChips(wcStats(), wdChGoal())}
        ${bad.length ? _T('<h3 class="wcmh">راجع غلطاتك</h3>') + `<ul class="wcm">${bad.map(li).join('')}</ul>` : ''}
        <div class="wdta c"><button type="button" class="btn gold" id="wcgo">🔁 جولة ثانية</button>${wcBack()}<a class="btn ghost" href="#words">📚 كلماتي</a></div></section>`;
    $('#wcgo').onclick = () => wcRun(D);
  }

  // ---------- 📚 v123: اختبار كلمات درس التأسيس (#words-les-sf5 · ss = مهارات الوحدة 0 · ts / tf = نفس الدروس عند طلال) ----------
  // كلمات صفحة «كلمات لازم تعرف معناها» في الدرس (من عرض الشرح، D.les، 15 بالأكثر، بترتيب عشوائي) · المعنى في الكمي ·
  // الصح: كلمة جديدة = يعرفها (ترجع بعد أسبوع)، واللي في كلماته تبقى على موعدها · الغلط أو «ما أعرفها» = تدخل تدريب اليوم (الصندوق 0) ·
  // أفضل نتيجة في P.lq[الدرس] = {s, n, at} (تنزامن مع حسابه) · بطاقة صفحة الدرس (wdLesCard) تطلع بعد ما يشوفه، أو لو المقطع ما نزل
  const wdLesKey = (k, n) => (k === 'ss' || k === 'ts' ? 's' + n : 'l' + String(n).padStart(2, '0'));
  const wdLesCard = (k, n, on) => { const P = wdP(), b = P.lq && P.lq[wdLesKey(k, n)];
    return `<a class="wvq wvlq" id="wvlq" href="#words-les-${k}${n}"${on ? '' : ' hidden'}><span class="wvqi" aria-hidden="true">📚</span><span class="wvqx"><b>${b ? _T`كلمات الدرس: عرفت ${b.s} من ${b.n}` : _T('اختبر كلمات الدرس')}</b><small>${b ? _T('أعد الاختبار، والكلمات اللي ما تعرفها تدخل كلماتك') : _T('الكلمات اللي لازم تعرف معناها في هالدرس، واللي ما تعرفه يدخل كلماتك')}</small></span><span class="wvqg" aria-hidden="true">${EN ? '›' : '‹'}</span></a>`; };
  // اختبار كلمات (قائمة) داخل W: الكلمة ونطقها + 4 معاني في الكمي + «ما أعرفها» · done(A) = إجاباته · quit() = وقّف
  function wdQuizRun(W, D, list, head, done, quit, gen) {   // gen = المعنى العام (اختبار الأسبوع) بدل معنى الكمي (كلمات الدرس)
    const A = [];
    const show = i => { const it = list[i], opts = wdOpts(D, it, false, gen ? undefined : it[9] || it[8]);
      W.innerHTML = `<div class="obq-h"><b>${head}</b><span class="mut"><bdi dir="ltr">${i + 1} / ${list.length}</bdi></span></div><div class="obbar"><i style="width:${Math.round(i * 100 / list.length)}%"></i></div>
        <p class="wdw ltr wdtw" lang="en">${esc(it[1])} ${sayBtn(it[1], 'en', '', 'wds')}</p><p class="wdask">${gen ? _T('وش معناها؟') : _T('وش معناها في الكمي؟')}</p>
        <div class="opts two wdo wdaro">${opts.map((o, k) => `<button type="button" class="opt" data-k="${k}"><span class="L">${k + 1}</span><span>${esc(o.t)}</span></button>`).join('')}</div>
        <div class="acts"><button type="button" class="btn ghost wdk" id="wdk">${_T('🤷 ما أعرفها')}</button><span class="sp"></span><button type="button" class="btn ghost" id="wdtx">${_T('وقّف الاختبار')}</button></div>`;
      let gone = false;
      const go = k => { if (gone || !W.isConnected) return; gone = true; const ok = k >= 0 && opts[k].ok; A[i] = ok;
        W.querySelectorAll('.opt').forEach((o, j) => { o.disabled = true; if (opts[j].ok) o.classList.add('ok'); else if (j === k) o.classList.add('bad'); });
        setTimeout(() => { if (!W.isConnected) return; if (i + 1 < list.length) show(i + 1); else { document.onkeydown = null; done(A); } }, ok ? 450 : 1100); };
      W.querySelectorAll('.opt').forEach(b => b.onclick = () => go(+b.dataset.k));
      W.querySelector('#wdk').onclick = () => go(-1); W.querySelector('#wdtx').onclick = () => { document.onkeydown = null; quit(); };
      document.onkeydown = e => { const m = /^(?:Digit|Numpad)([0-4])$/.exec(e.code || ''); if (m) { e.preventDefault(); go(+m[1] - 1); } };
    };
    show(0);
  }
  async function renderWordsLes(h) {
    const m = /^words-les-(ss|sf|ts|tf)(\d{1,2})$/.exec(h), k = m[1], n = +m[2], u0 = k === 'ss' || k === 'ts';
    if (!(u0 ? QR_S[n - 1] : QR_L[n - 1])) { location.replace('#words'); return; }
    const les = wdLesKey(k, n), back = '#watch-' + k + n, nm = u0 ? qsName(n) : qrName(n);
    document.title = _T('كلمات الدرس | Q-Guide'); document.onkeydown = null;
    app.innerHTML = wdTop(_T('📚 كلمات الدرس'), '', back) + '<main class="wrap wdg"><div class="q wdtst" id="wdt"><div class="center"><div class="spin" style="margin:0 auto"></div></div></div></main>'; bindCtl();
    const W = $('#wdt'), D = await wdReady(W); if (!D || location.hash !== '#' + h) return;
    const ids = (D.les[les] || []).filter(id => D.by[id]).slice(0, 15);
    if (!ids.length) { W.innerHTML = _T`<p>ما فيه كلمات لهالدرس.</p><div class="wdta"><a class="btn ghost" href="${back}">رجوع للدرس</a></div>`; return; }
    const intro = () => { const b = (wdP().lq || {})[les];
      W.innerHTML = _T`<h2 class="wdth">📚 كلمات الدرس: ${esc(nm)}</h2><p>${wdNw(ids.length)} من صفحة «كلمات لازم تعرف معناها» في الدرس. اختر معنى كل كلمة في الكمي، وإذا ما تعرفها اضغط «ما أعرفها» بدل ما تخمّن: اللي ما تعرفه يدخل كلماتك ويطلع لك في تدريب اليوم.</p>
        ${b ? _T`<p class="mut">أفضل نتيجة لك: <bdi dir="ltr">${b.s} / ${b.n}</bdi></p>` : ''}
        <div class="wdta"><button type="button" class="btn gold" id="wlgo">▶ ابدأ</button><a class="btn ghost" href="${back}">رجوع للدرس</a></div>`;
      $('#wlgo').onclick = run; };
    const run = () => { const list = wdShuf(ids).map(id => D.by[id]); wdQuizRun(W, D, list, _T('كلمات الدرس'), A => fin(list, A), intro); };
    const fin = (list, A) => {
      const P = wdP(), t = wdDay(), miss = []; let ok = 0;
      list.forEach((it, i) => { const s = wdSt(P, it[0]); if (A[i]) { ok++; if (!s) wdPut(P, it[0], WD_KNOWN, t + WD_INT[WD_KNOWN], t); } else { miss.push(it); if (!s || s.b >= 1 || s.d > t) wdPut(P, it[0], 0, t, t); } });
      P.lq = Object.assign({}, P.lq); const o = P.lq[les]; if (!o || ok >= o.s) P.lq[les] = { s: ok, n: list.length, at: Date.now() }; wdSave(P); wdCovNote(D);
      W.innerHTML = _T`<h2 class="wdth">${ok === list.length ? _T('تعرف كل كلمات الدرس 👏') : _T('نتيجة كلمات الدرس')}</h2><p class="obsc">عرفت <b>${ok}</b> من ${list.length} كلمة</p>
        ${miss.length ? _T('<p>الكلمات اللي ما عرفتها دخلت كلماتك، وتطلع لك في تدريب اليوم:</p>') + `<div class="wdlist wdlm">${miss.map(it => `<div class="vr wdr"><span class="wdre"><b class="ltr" lang="en">${esc(it[1])}</b>${sayBtn(it[1], 'en', '', 'sm')}</span><span class="wdra">${esc(it[9] || it[8])}</span></div>`).join('')}</div>` : ''}
        <div class="wdta"><a class="btn gold" href="#words-go">▶ تدريب كلماتي</a><a class="btn ghost" href="${back}">رجوع للدرس</a><button type="button" class="btn ghost" id="wlre">🔁 أعد الاختبار</button></div>`;
      $('#wlre').onclick = run; };
    intro();
  }

  // ---------- 📖 v124 «تغطيتك» (المرحلة الخامسة من مسار الإنجليزي): كم بالمئة من كلام أسئلة الدورة (بدون الكلمات الصغيرة) يعرف معناه ----------
  // يعرف الكلمة = آخر إجابة له فيها صح (الصندوق 1 وفوق: اختبار المستوى، التدريب، اختبار الدرس، اختبار الأسبوع) · الكلمات بس (it[2] = 'w') بدون الصغيرة (it[7])
  // الكل = مجموع تكرار كلماته المعروفة ÷ D.tot · كل قسم ونموذج = تكرارها فيه (it[11] أقسامها + it[14] كم مرة في كل واحد) ÷ D.stot · نقرّب لتحت (ما نعطيه رقم ما وصله)
  // P.cw = {أسبوع: النسبة} للرسم الأسبوعي (الأسبوع = أيام من 1 يناير 2026 ÷ 7) · P.wt = آخر اختبار أسبوع · qg_wcov = ملخص للرئيسية والمرشد (يروح للخادم مع بيانات المهارات)
  const COV_LS = 'qg_wcov';
  const wdWeek = t => Math.floor(wdDay(t) / 7);
  function wdCov(D, P) {
    let k = 0; const ks = {};
    for (const id in P.a) { const it = D.by[id]; if (!it || it[2] !== 'w' || it[7]) continue; const s = wdSt(P, id); if (!s || s.b < 1) continue;
      k += it[4]; const ss = String(it[11] || '').split(' '), cc = String(it[14] || '').split(' ');
      for (let i = 0; i < ss.length; i++) if (ss[i]) ks[ss[i]] = (ks[ss[i]] || 0) + (+cc[i] || 0); }
    const pc = (a, b) => b ? Math.min(100, Math.floor(a * 100 / b)) : 0, sets = {};
    for (const x in D.stot || {}) sets[x] = pc(ks[x] || 0, D.stot[x]);
    return { all: pc(k, D.tot), sets, ks };
  }
  // تغطيته لكلام مجموعة أقسام مع بعض (أسئلة اليوم)
  const wdCovIn = (D, c, sets) => { let a = 0, b = 0; (sets || []).forEach(x => { if (D.stot && D.stot[x]) { a += c.ks[x] || 0; b += D.stot[x]; } }); return b ? Math.min(100, Math.floor(a * 100 / b)) : null; };
  // نحسبها ونحفظها: رقم هالأسبوع في P.cw (لو تغيّر) + الملخص في qg_wcov (لو تغيّر، ويروح للخادم)
  function wdCovNote(D) {
    const P = wdP(), c = wdCov(D, P), w = wdWeek();
    if (!P.cw || P.cw[w] !== c.all) { P.cw = Object.assign({}, P.cw); P.cw[w] = c.all; const ks = Object.keys(P.cw).map(Number).sort((a, b) => a - b); while (ks.length > 26) delete P.cw[ks.shift()]; wdSave(P); }
    const pk = Object.keys(P.cw).map(Number).filter(x => x < w).sort((a, b) => b - a), E = (() => { try { return engToday(); } catch (e) { return null; } })();
    const V = wdLvCheck(D), P2 = wdP(), st = wdStats(P2), A = advGet() || {}; let kn = 0, last = 0;   // 🎓 v126: مستواه (وترقيته لو وصل أعلى)
    for (const id in P2.a) { const x = wdSt(P2, id); if (!x) continue; if (x.b >= 1) kn++; if (x.l > last) last = x.l; }
    // الملخص (للمرشد وصفحة المالك «🔤 مستويات الإنجليزي»): التغطية + المستوى (بدأ / الحين / اللي بعده وكم قطع له) + كلماته + اختبار الأسبوع + اختبار المستوى + آخر تدريب + ترقياته
    const S = { d: dayKey(), a: c.all, p: pk.length ? P.cw[pk[0]] : null, s: c.sets, td: E && !E.p1 ? (E.sets || []).filter(x => c.sets[x] != null).map(x => [x, c.sets[x]]) : [],
      lv: V.lv, lv0: A.elv0 || A.elv || '', m: [V.M[1], V.M[2], V.M[3]], nx: V.nx, np: V.np, k: kn, ms: st.mast, n: st.all,
      wt: P2.wt ? { s: P2.wt.s, n: P2.wt.n, d: P2.wt.d } : null, pt: P2.pt ? { lv: P2.pt.lv, s: P2.pt.s } : null, last: last ? dayKey(WD_EPOCH + last * DAYMS) : '', lvh: P2.lvh || [] };
    if (JSON.stringify(lsGet(COV_LS, null)) !== JSON.stringify(S)) { lsSet(COV_LS, S); skillsPushSoon(4000); }
    return c;
  }
  // ---------- 🎓 v126: مستواه في إنجليزي الاختبار يتقدّم (المالك 19 نوفمبر 2026: «لو كان مستواه A2 ووصل مستوى أعلى يحط له بار للتقدم ويقول له أحسنت وصلت إلى مستوى جديد») ----------
  // نفس مقياس اختبار تحديد المستوى (wdElv: 9 من 12 = 75%): يعرف نص كلمات «المستوى الأول» = A2 · 75% منها = B1 · و75% من «الثاني» = B2 · و75% من «الثالث» (كلمات الـ90%) = C1
  //   «يعرف» = آخر إجابة له فيها صح (مثل «تغطيتك») بدون الكلمات الصغيرة · مستواه = الأعلى بين مستواه في مساره (qg_adv.elv) واللي وصله الحين (ما ينزل)
  //   لما توصله كلماته مستوى أعلى من مستواه: qg_adv.elv يصير الجديد (elv0 = اللي بدأ فيه) + نافذة «أحسنت! وصلت إلى مستوى جديد» مرة وحدة
  //   P.lva = آخر مستوى وصله (ينزامن: الأعلى) · P.lvh = [[مستوى، وقت]] ترقياته
  const ELV_REQ = { A2: [[1, 50]], B1: [[1, 75]], B2: [[1, 75], [2, 75]], C1: [[1, 75], [2, 75], [3, 75]] };
  function wdLvM(D, P) {   // كم بالمئة يعرف من كلمات كل مستوى («الثالث» = كلمات الـ90%)
    const M = {};
    [1, 2, 3].forEach(k => { const L = (k === 3 ? D.lv[3].slice(0, +(D.target && D.target['3']) || D.lv[3].length) : D.lv[k]).filter(it => !it[7]); let n = 0;
      L.forEach(it => { const s = wdSt(P, it[0]); if (s && s.b >= 1) n++; }); M[k] = L.length ? Math.floor(n * 100 / L.length) : 0; });
    return M;
  }
  // {lv: مستواه, now: اللي توصله كلماته الحين, M, nx: اللي بعده, np: كم قطع له %, need: [[مستوى الكلمات, المطلوب, الحين]]}
  function wdLvl(D, P) {
    const M = wdLvM(D, P); let now = 'A1';
    for (const L of ['A2', 'B1', 'B2', 'C1']) { if (ELV_REQ[L].every(r => M[r[0]] >= r[1])) now = L; else break; }
    const A = advGet(), lv = [now, A && A.elv, P.lva].filter(k => elvI(k) >= 0).sort((a, b) => elvI(b) - elvI(a))[0];
    const nx = ELV_K[elvI(lv) + 1] || '', R = nx ? ELV_REQ[nx] : [];
    const np = R.length ? Math.floor(R.reduce((s, r) => s + Math.min(M[r[0]], r[1]), 0) * 100 / R.reduce((s, r) => s + r[1], 0)) : 100;
    return { lv, now, M, nx, np, need: R.map(r => [r[0], r[1], M[r[0]]]) };
  }
  // وصل مستوى أعلى؟ (ينادى مع «تغطيتك»: بعد التدريب والاختبارات وفي «مسارك») — يحدّث مستواه ويفرح له مرة وحدة
  function wdLvCheck(D) {
    const P = wdP(), V = wdLvl(D, P), A = advGet(), top = [A && A.elv, P.lva].filter(k => elvI(k) >= 0).sort((a, b) => elvI(b) - elvI(a))[0];
    if (!top) { if (!P.lva) { P.lva = V.now; wdSave(P); } return V; }   // ما نعرف من وين بدأ: نحفظ اللي وصله بدون احتفال
    if (elvI(V.now) <= elvI(top)) return V;
    P.lva = V.now; P.lvh = (P.lvh || []).concat([[V.now, Date.now()]]).slice(-10); wdSave(P);
    if (A) { if (!A.elv0) A.elv0 = A.elv; A.elv = V.now; A.up = Date.now(); lsSet(ADV_LS, A); skillsPushSoon(2500); }
    const V2 = wdLvl(D, wdP()); setTimeout(() => lvUpDlg(V2), 400); return V2;
  }
  // 🎉 «أحسنت! وصلت إلى مستوى جديد»
  // 🎁 v137 شهر هدية من المالك («＋ شهر» + «🎁 هدية مجانية»): نافذة «جاك شهر مجاناً» مرة لكل هدية (me → gm = {n, until, at}); «شكراً» = gift_seen
  //    والتنبيه نفسه يوصل جواله من الخادم لو مفعّل التنبيهات (الموقع أو التطبيق المثبّت)
  let GM_ON = 0;
  function gmShow(G) {
    if (!G || !G.at || !G.until || GM_ON === G.at || lsGet('qg_gm', 0) === G.at || document.querySelector('.gmm')) return;
    if (document.querySelector('.obm, .advm, .lvm, body > .modal')) { setTimeout(() => gmShow(G), 4000); return; }   // بعد ما يسكّر النافذة اللي قدامه
    GM_ON = G.at;
    const n = Math.max(1, Math.round(+G.n) || 1), nm = firstName(auth && (auth.display || auth.name));
    const tt = EN ? (n === 1 ? 'You got a free month!' : 'You got ' + n + ' free months!') : n === 1 ? 'جاك شهر مجاناً!' : n === 2 ? 'جاك شهرين مجاناً!' : 'جاتك ' + n + ' شهور مجاناً!';   // i18n:skip
    const day = new Date(G.until).toLocaleDateString(EN ? 'en-GB' : 'ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Riyadh' });
    const box = document.createElement('div'); box.className = 'modal gmm';
    box.innerHTML = `<div class="m lvw gmw" role="dialog" aria-modal="true" aria-labelledby="gmh"><div class="lvw-e" aria-hidden="true">🎁</div>
      <h3 id="gmh">${esc(tt)}</h3><p>${nm ? _T`تمديد هدية لك يا ${esc(nm)} من Q-Guide 💙` : _T('تمديد هدية لك من Q-Guide 💙')}</p>
      <div class="lvw-b gmw-b"><span>${_T('اشتراكك صار ينتهي في')}</span><b>${esc(day)}</b></div>
      <div class="acts c"><button type="button" class="btn gold" id="gmok">${_T('شكراً، يلا نكمّل ▶')}</button></div></div>`;
    document.body.appendChild(box);
    const onK = e => { if (e.key === 'Escape') close(); };
    const close = () => { box.remove(); document.removeEventListener('keydown', onK); lsSet('qg_gm', G.at); if (auth) api({ op: 'gift_seen', session: auth.session, at: G.at }).catch(() => {}); };
    document.addEventListener('keydown', onK); box.onclick = e => { if (e.target === box) close(); };
    const ok = box.querySelector('#gmok'); ok.onclick = close; ok.focus();
    if (!RM()) { burst(box.querySelector('.gmw-b')); confetti(); }
  }
  function lvUpDlg(V) {
    if (!V || document.querySelector('.lvm')) return;
    if (document.querySelector('.obm, .advm')) { setTimeout(() => lvUpDlg(V), 4000); return; }   // بعد ما يسكّر النافذة اللي قدامه
    const nm = firstName(auth && (auth.display || auth.name)), box = document.createElement('div'); box.className = 'modal lvm';
    box.innerHTML = `<div class="m lvw" role="dialog" aria-modal="true" aria-labelledby="lvh"><div class="lvw-e" aria-hidden="true">🎉</div>
      <h3 id="lvh">${nm ? _T`أحسنت يا ${esc(nm)}!` : _T('أحسنت!')}</h3><p>${_T('وصلت إلى مستوى جديد في إنجليزي الاختبار')}</p>
      <div class="lvw-b"><b dir="ltr">${V.lv}</b><span>${ELV[V.lv].t}</span></div>
      ${V.nx ? `<div class="lvp-bar"><i style="width:${V.np}%"></i></div><p class="lvw-n">${_T`للمستوى ${V.nx}: ${V.np}%`}</p>` : `<p class="lvw-n">${_T('هذا أعلى مستوى 👏')}</p>`}
      <div class="acts c"><button type="button" class="btn gold" id="lvok">${_T('يلا نكمّل ▶')}</button></div></div>`;
    document.body.appendChild(box);
    const onK = e => { if (e.key === 'Escape') close(); }, close = () => { box.remove(); document.removeEventListener('keydown', onK); };
    document.addEventListener('keydown', onK); box.onclick = e => { if (e.target === box) close(); };
    const ok = box.querySelector('#lvok'); ok.onclick = close; ok.focus();
    if (!RM()) burst(box.querySelector('.lvw-b'));
  }
  // بطاقة المستوى في «كلماتي»: مستواه + بار للي بعده + وش باقي
  function lvCard(V) {
    const A = advGet(), s0 = A && A.elv0 && A.elv0 !== V.lv ? A.elv0 : '';
    const need = V.need.map(r => `<li class="${r[2] >= r[1] ? 'ok' : ''}">${_T`تعرف ${r[1]}% من كلمات «${WD_LV[r[0]][0]}»`}${r[2] >= r[1] ? ' ✓' : ` <small>${_T`(الحين ${r[2]}%)`}</small>`}</li>`).join('');
    return `<section class="lvp"><div class="lvp-h"><span class="lvp-b" dir="ltr">${V.lv}</span><div><b>${_T`مستواك في إنجليزي الاختبار: ${ELV[V.lv].t}`}</b><small>${s0 ? _T`بدأت ${s0}، ووصلت ${V.lv} 👏` : _T('يكبر لما تعرف كلمات أكثر من كلمات أسئلة الدورة')}</small></div></div>
      ${V.nx ? `<div class="lvp-bar" role="progressbar" aria-valuenow="${V.np}" aria-valuemin="0" aria-valuemax="100"><i style="width:${V.np}%"></i></div><p class="lvp-n">${_T`للمستوى ${V.nx} (${ELV[V.nx].t}): <b>${V.np}%</b>`}</p><ul class="lvp-r">${need}</ul>` : `<p class="lvp-n">${_T('وصلت أعلى مستوى 👏')}</p>`}</section>`;
  }

  // 🧪 اختبار الأسبوع: مرة كل 7 أيام · يحتاج 10 كلمات في كلماته على الأقل
  function wdWtDue(P) { return !P.wt || wdDay() - (P.wt.d || 0) >= 7; }
  function wdWtCan(P) { return Object.keys(P.a || {}).length >= 10; }
  const covOn = () => !!(auth && auth.wbk) && !isFree();
  const COV_SPIN = '<section class="cov" id="cov"><div class="center"><div class="spin" style="margin:0 auto"></div></div></section>';
  const covLv = p => p >= 80 ? 'ok' : p >= 50 ? 'mid' : 'low';
  const wkDate = w => { const d = new Date(WD_EPOCH + w * 7 * DAYMS); return d.getDate() + '/' + (d.getMonth() + 1); };
  // بطاقة «تغطيتك» في صفحة المهارات: الرقم + الأسبوع اللي قبله + رسم الأسابيع + اختبار الأسبوع + كل قسم ونموذج
  async function covPaint() {
    const D = await wdReady(null);   // نسخة حسابه أول (جهاز جديد ما يطلع له صفر)
    const W = $('#cov'); if (!W) return; if (!D) { W.remove(); return; }
    const c = wdCovNote(D), P = wdP(), w0 = wdWeek(), cw = P.cw || {};
    const wks = Object.keys(cw).map(Number).filter(x => x <= w0).sort((a, b) => a - b).slice(-8), pk = wks.filter(x => x < w0), prev = pk.length ? cw[pk[pk.length - 1]] : null;
    const due = wdWtDue(P), can = wdWtCan(P), wt = P.wt;
    const tile = s => `<a class="cov-s ${covLv(c.sets[s])}" href="#${s}"><span>${SET_NAME(s)}</span><b>${c.sets[s]}%</b><i><u style="width:${c.sets[s]}%"></u></i></a>`;
    const qs = Object.keys(D.stot || {}).filter(s => s[0] === 'q'), vs = Object.keys(D.stot || {}).filter(s => s[0] === 'v');
    const test = !can ? _T`<div class="cov-t"><span class="wdti" aria-hidden="true">🧪</span><span class="wvqx"><b>اختبار الأسبوع</b><small>يفتح لما يصير عندك 10 كلمات في «كلماتي». عندك الحين ${Object.keys(P.a || {}).length}.</small></span><a class="btn sm" href="#words-go">📚 تدرّب</a></div>`
      : due ? _T`<div class="cov-t"><span class="wdti" aria-hidden="true">🧪</span><span class="wvqx"><b>اختبار الأسبوع</b><small>15 كلمة: 10 من كلماتك و5 جديدة من مستواك، ونتيجته تحدّث تغطيتك.</small></span><a class="btn sm gold" href="#words-week">▶ ابدأ</a></div>`
      : _T`<div class="cov-t done"><span class="wdti" aria-hidden="true">✅</span><span class="wvqx"><b>اختبار هالأسبوع: عرفت ${wt.s} من ${wt.n}</b><small>اختبارك الجاي بعد ${dLabel(Math.max(1, 7 - (wdDay() - wt.d)))}.</small></span></div>`;
    W.innerHTML = _T`<div class="cov-top"><div class="cov-x"><h2>📖 تغطيتك لكلام الاختبار</h2><p>تعرف معنى <b>${c.all}%</b> من كلام أسئلة الدورة.</p><small>نحسب بس الكلمات اللي آخر إجابة لك فيها صح، بدون الكلمات الصغيرة مثل the و of.</small></div>
        <div class="cov-n ${covLv(c.all)}"><b>${c.all}%</b>${prev == null ? '' : _T`<small>الأسبوع اللي قبله ${prev}%</small>`}</div></div>
      <div class="cov-bar"><i style="width:${c.all}%"></i></div>
      ${wks.length ? `<div class="cov-wk" role="img" aria-label="${_T('تغطيتك كل أسبوع')}">${wks.map(x => `<div class="cov-w${x === w0 ? ' now' : ''}"><span>${cw[x]}%</span><div class="cov-wb"><i style="height:${Math.max(4, cw[x])}%"></i></div><small><bdi dir="ltr">${wkDate(x)}</bdi></small></div>`).join('')}</div>${wks.length < 2 ? _T('<p class="cov-note mut">كل أسبوع ينضاف عمود جديد للرسم.</p>') : ''}` : ''}
      ${test}
      <h3 class="cov-h3">كل قسم ونموذج</h3><p class="mut cov-sub">كم تعرف من كلام كل قسم ونموذج قبل ما تحله.</p>
      <div class="cov-sets"><div><b>📐 الكمي</b><div class="cov-g">${qs.map(tile).join('')}</div></div><div><b>📖 اللفظي</b><div class="cov-g">${vs.map(tile).join('')}</div></div></div>
      <div class="wdta"><a class="btn" href="#words-go">📚 تدرّب على كلماتك</a></div>`;
  }
  // 🧪 اختبار الأسبوع (#words-week): 15 كلمة = 10 من كلماته (اللي ما جاوبها من 3 أيام أول) + 5 جديدة من مستواه ·
  //   الصح = خطوة لقدّام في التكرار المتباعد (الجديدة = يعرفها) · الغلط أو «ما أعرفها» = تدريب اليوم · P.wt = {at, d, s, n, a: التغطية قبل, b: بعد}
  async function renderWordsWeek() {
    document.title = _T('اختبار الأسبوع | Q-Guide'); document.onkeydown = null;
    app.innerHTML = wdTop(_T('🧪 اختبار الأسبوع'), '', '#skills') + '<main class="wrap wdg"><div class="q wdtst" id="wdt"><div class="center"><div class="spin" style="margin:0 auto"></div></div></div></main>'; bindCtl();
    const W = $('#wdt'), D = await wdReady(W); if (!D || location.hash !== '#words-week') return;
    const back = _T('<a class="btn ghost" href="#skills">🎯 مهاراتي</a>');
    const intro = () => { const P = wdP(), c = wdCov(D, P).all;
      if (!wdWtCan(P)) { W.innerHTML = _T`<h2 class="wdth">🧪 اختبار الأسبوع</h2><p>يحتاج 10 كلمات في «كلماتي» على الأقل، وعندك الحين ${Object.keys(P.a || {}).length}. تدرّب كم يوم وارجع له.</p><div class="wdta"><a class="btn gold" href="#words-go">▶ تدريب كلماتي</a>${back}</div>`; return; }
      if (!wdWtDue(P)) { W.innerHTML = _T`<h2 class="wdth">✅ سويت اختبار هالأسبوع</h2><p class="obsc">عرفت <b>${P.wt.s}</b> من ${P.wt.n} كلمة</p><p>اختبارك الجاي بعد ${dLabel(Math.max(1, 7 - (wdDay() - P.wt.d)))}. تغطيتك الحين ${c}%.</p><div class="wdta"><a class="btn gold" href="#words-go">▶ تدريب كلماتي</a>${back}</div>`; return; }
      W.innerHTML = _T`<h2 class="wdth">🧪 اختبار الأسبوع</h2><p>15 كلمة: 10 من كلماتك و5 جديدة من مستواك. اختر معنى كل كلمة، وإذا ما تعرفها اضغط «ما أعرفها» بدل ما تخمّن. نتيجته تحدّث تغطيتك، وهي الحين ${c}%.</p><div class="wdta"><button type="button" class="btn gold" id="wkgo">▶ ابدأ</button>${back}</div>`;
      $('#wkgo').onclick = run; };
    const run = () => { const P = wdP(), t = wdDay();
      const mine = Object.keys(P.a).map(id => [D.by[id], wdSt(P, id)]).filter(x => x[0] && x[1] && x[0][2] !== 'p' && !x[0][7]);   // بدون الكلمات الصغيرة (the، of…)
      const pick = wdShuf(mine.filter(x => x[1].l <= t - 3)).concat(wdShuf(mine.filter(x => x[1].l > t - 3))).slice(0, 10).map(x => x[0]);
      const list = wdShuf(pick.concat(wdFresh(D, P, 60).filter(it => !it[7]).slice(0, 15 - pick.length))), c0 = wdCov(D, P).all;
      wdQuizRun(W, D, list, _T('اختبار الأسبوع'), A => fin(list, A, c0), intro, true); };
    const fin = (list, A, c0) => {
      const P = wdP(), t = wdDay(), miss = []; let ok = 0;
      list.forEach((it, i) => { if (A[i]) { ok++; wdMark(P, it, true); } else { miss.push(it); wdPut(P, it[0], 0, t, t); } });
      P.wt = { at: Date.now(), d: t, s: ok, n: list.length, a: c0 }; wdSave(P);
      const c1 = wdCovNote(D).all, P2 = wdP(); P2.wt = Object.assign({}, P2.wt, { b: c1 }); wdSave(P2);
      W.innerHTML = _T`<h2 class="wdth">${ok === list.length ? _T('ولا غلطة! 🎉') : _T('نتيجة اختبار الأسبوع')}</h2><p class="obsc">عرفت <b>${ok}</b> من ${list.length} كلمة</p>
        <p class="wkcv">${c1 > c0 ? _T`📈 تغطيتك صارت ${c1}% (كانت ${c0}%)` : c1 < c0 ? _T`تغطيتك صارت ${c1}% (كانت ${c0}%): الكلمات اللي غلطت فيها ترجع لك في التدريب` : _T`تغطيتك ${c1}%`}</p>
        ${miss.length ? _T('<p>الكلمات اللي ما عرفتها دخلت تدريب اليوم:</p>') + `<div class="wdlist wdlm">${miss.map(it => `<div class="vr wdr"><span class="wdre"><b class="ltr" lang="en">${esc(it[1])}</b>${sayBtn(it[1], 'en', '', 'sm')}</span><span class="wdra">${esc(wdAr(it))}</span></div>`).join('')}</div>` : ''}
        <div class="wdta"><a class="btn gold" href="#words-go">▶ تدريب كلماتي</a>${back}</div>`; };
    intro();
  }

  // 🎓 صفحة المرشد
  let ADVR = null;   // تقرير الأسبوع من الخادم (يتجدد كل 10 دقايق)
  async function renderAdvisor() {
    document.title = _T('مرشدك الأكاديمي | Q-Guide');
    if (!manifest) { try { manifest = await (await fetch('/p/data/manifest.json')).json(); } catch (e) {} }
    app.innerHTML = topbar(_T`<span class="ttl">🎓 مرشدك الأكاديمي</span><span class="sp"></span>`, _T`<a class="ib" href="#" title="الرئيسية">→</a>`) + '<main class="wrap advp" id="advp"></main>';
    bindCtl(); advPaint();
    if (!homePulled) { homePulled = true; skillsPull().then(() => { if (location.hash === '#advisor') advPaint(); }).catch(() => {}); }
    if (!ADVR || Date.now() - ADVR.at > 600e3) { try { const r = await api({ op: 'adv_report', session: auth.session }); if (r && r.ok) { ADVR = Object.assign(r, { at: Date.now() }); if (location.hash === '#advisor') advPaint(); } } catch (e) {} }
  }
  function advPaint() {
    const W = $('#advp'); if (!W) return;
    const A = advPick(), G = advGet(), ex = examGet(), dl = advDl(), st = planState(), plan = PLANS.find(p => p.id === st.id) || null, I = plan ? planInfo(plan, st) : null, D = daysGet();
    const btn = x => x.act ? `<button type="button" class="btn${x.g ? ' ghost' : ' gold'}" ${x.act}>${x.t}</button>` : `<a class="btn${x.g ? ' ghost' : ' gold'}" href="${x.h}">${x.t}</a>`;
    // 📊 الأسبوع: آخر 7 أيام من سجل الجهاز (كل سؤال انحل) + الأسبوع اللي قبله، والدقة والوقت من الخادم
    const wk = [], sum = (a, b) => { let n = 0, d = 0; for (let k = a; k <= b; k++) { const t = new Date(); t.setDate(t.getDate() - k); const v = D[dayKey(t)] || 0; n += v; if (v) d++; } return { n, d }; };
    for (let k = 6; k >= 0; k--) { const t = new Date(); t.setDate(t.getDate() - k); wk.push({ l: _T('حنثرخجس')[t.getDay()], n: D[dayKey(t)] || 0, today: k === 0 }); }
    const cur = sum(0, 6), prev = sum(7, 13), goal = goalGet(), mx = Math.max(goal, ...wk.map(d => d.n)), R = ADVR;
    const dlt = (a, b, unit) => b == null || a == null || a === b ? '' : `<em class="${a > b ? 'up' : 'dn'}"><bdi dir="ltr">${a > b ? '▲' : '▼'} ${Math.abs(a - b)}${unit || ''}</bdi></em>`;
    const acc = R && R.cur.acc != null ? R.cur.acc : null, pacc = R && R.prev.acc != null ? R.prev.acc : null, secs = R ? R.cur.secs : 0;
    const hh = Math.floor(secs / 3600), mm = Math.round(secs % 3600 / 60), hrs = hh ? `${hh} ${EN ? 'h' : 'س'}${mm ? ` ${mm} ${EN ? 'min' : 'د'}` : ''}` : `${mm} ${EN ? 'min' : 'د'}`;   // i18n:skip
    const verdict = !cur.n ? _T('ما حليت شي هالأسبوع. ابدأ اليوم بـ10 أسئلة، والأسبوع الجاي يطلع تقريرك أحلى.')
      : cur.d >= 5 ? _T`ذاكرت ${cur.d} أيام من 7. هذا الاستمرار اللي يرفع الدرجة، كمّل عليه.`
        : cur.n > prev.n && prev.n ? _T('حليت أكثر من الأسبوع اللي فات. جرّب تزيد يوم مذاكرة هالأسبوع.')
          : _T`ذاكرت ${cur.d === 1 && !EN ? _T('يوم واحد') : dLabel(cur.d)} من 7. الأفضل تذاكر كل يوم ولو شوي، بدل ما تجمعها في يوم.`;
    const topic = (x, cls) => { const T = TOPICS[x.k]; return T ? `<a class="advt ${cls}" href="#t-${x.k}"><span aria-hidden="true">${T.i}</span><b>${T.t}</b><i class="pg" aria-hidden="true"><span style="width:${x.p}%"></span></i><bdi dir="ltr">${x.p}%</bdi></a>` : ''; };
    const weak = (R && R.weak) || [], strong = (R && R.strong) || [];
    // 🧱 التأسيس
    const VW = lsGet(VW_LS, {}), fl = n => { const B = fqBest(n), seen = VW['af:' + n] && VW['af:' + n].w, ok = B && B.best >= FQ_PASS;
      return `<div class="advl${ok ? ' ok' : ''}"><span class="advln" aria-hidden="true">${ok ? '✓' : n}</span><span class="advlx"><b>${esc(fqName(n))}</b><small>${seen ? _T('✓ شاهدت الدرس') : _T('ما شاهدت الدرس')} · ${B ? _T`الاختبار <bdi dir="ltr">${B.best}/${B.n}</bdi>` : _T('ما حليت الاختبار')}</small></span><a class="btn sm ghost" href="${seen || !vidHas('af:' + n) ? '#fq-' + n : '#watch-af' + n}">${seen || !vidHas('af:' + n) ? (B ? _T('أعد الاختبار') : _T('📝 الاختبار')) : _T('▶ الدرس')}</a></div>`; };
    const sfKeys = QR_S.map((_, i) => 'ss:' + (i + 1)).concat(QR_L.map((_, i) => 'sf:' + (i + 1))), sfSeen = sfKeys.filter(k => VW[k] && VW[k].w).length;   // 🧱 مهارات الوحدة 0 + الدروس
    const asks = [_T('وش أذاكر اليوم؟'), _T('رتّب لي جدول مذاكرة لين اختباري'), _T('كيف أرفع درجتي في اللفظي؟'), _T('كيف أرفع درجتي في الكمي؟'), _T('وش أسوي آخر أسبوع قبل الاختبار؟'), _T('أتوتر في الاختبار، وش الحل؟')];
    W.innerHTML = _T`<section class="advh"><span class="advav" aria-hidden="true">✦</span>
        <div class="advhx"><h1>مرشدك الأكاديمي</h1><p>يرتب لك مذاكرتك، يتابع تقدّمك، ويجاوبك على أي سؤال في القدرات.</p></div>
        <button type="button" class="btn gold" id="advask">💬 اسأل مرشدك</button></section>
      <section class="advtip-c k-${A.k}" aria-label="نصيحة اليوم"><span class="advtk">نصيحة اليوم${A.tag ? ' · ' + A.tag : ''}</span><div class="advtb"><span class="advti" aria-hidden="true">${A.i}</span><div><h2>${A.t}</h2><p>${A.s}</p></div></div>${A.a.length ? `<div class="advta">${A.a.map(btn).join('')}</div>` : ''}</section>
      <section class="advg" aria-label="هدفك">
        <div class="advgi"><span>⏳ اختبارك</span><b>${dl == null ? _T('ما حدّدته') : dl < 0 ? _T('مضى') : dl === 0 ? _T('اليوم') : _T`بعد ${dLabel(dl)}`}</b>${ex ? `<small>${fmtDay(examAt(ex))}</small>` : ''}</div>
        <div class="advgi"><span>⏱ وقتك اليومي</span><b>${G ? advMinsT(G.mins) : '—'}</b></div>
        <div class="advgi"><span>🎯 هدفك</span><b>${G && G.goal ? `<bdi dir="ltr">${G.goal}+</bdi>` : '—'}</b></div>
        <div class="advgi"><span>📅 خطتك</span><b>${plan ? plan.name : _T('ما اخترت')}</b>${I ? `<small>${I.cur ? _T`اليوم ${I.cur.n} من ${plan.days}` : _T('خلّصتها 🎉')} · ${I.pct}%</small>` : ''}</div>
        <button type="button" class="btn sm ghost advge" data-adv="setup">${G ? _T('✎ عدّل هدفك') : _T('🎓 رتّب مذاكرتي')}</button></section>
      <section class="advw" aria-labelledby="advwh"><div class="advwt"><h2 id="advwh">📊 أسبوعك</h2><span class="mut">${_T('آخر 7 أيام')}</span></div>
        <div class="advk"><div><b>${cur.n}</b><span>سؤال حليته</span>${dlt(cur.n, prev.n || null)}</div><div><b>${cur.d}<small>/7</small></b><span>أيام ذاكرت فيها</span>${dlt(cur.d, prev.n ? prev.d : null)}</div><div><b>${acc == null ? '—' : acc + '%'}</b><span>دقتك في الأقسام</span>${dlt(acc, pacc, '%')}</div><div><b>${secs ? hrs : '—'}</b><span>وقت الحل</span></div></div>
        <div class="advbars" role="img" aria-label="${_T('الأسئلة اللي حليتها كل يوم')}">${wk.map(d => `<div class="advb${d.today ? ' t' : ''}${d.n >= goal ? ' met' : ''}"><span class="advbn">${d.n || ''}</span><i style="height:${Math.max(d.n ? 6 : 2, Math.round(d.n * 100 / mx))}%"></i><b>${d.l}</b></div>`).join('')}</div>
        <p class="advv">${verdict}</p>
        ${weak.length || strong.length ? `<div class="advts">${weak.length ? _T`<div><h3>يبي لها شغل</h3>${weak.map(x => topic(x, 'weak')).join('')}</div>` : ''}${strong.length ? _T`<div><h3>نقطة قوتك</h3>${strong.map(x => topic(x, 'strong')).join('')}</div>` : ''}</div>` : ''}
        ${R && R.cur.exams ? _T`<p class="advex">🧪 اختبارات محاكية هالأسبوع: <b>${R.cur.exams}</b>${R.cur.exam_best != null ? _T` · أفضل نتيجة <b>${R.cur.exam_best}%</b>` : ''}</p>` : ''}</section>
      ${noFound() ? _T`<section class="advf lk" aria-labelledby="advfh"><div class="advwt"><h2 id="advfh">🧱 التأسيس</h2></div>
        <div class="tpup"><span class="tpup-i" aria-hidden="true">🔒</span><div class="tpup-t"><b>التأسيس ضمن باقة «التأسيس والتدريب»</b><span>باقتك الحين «التدريب». رقّها وتنفتح لك دروس التأسيس واختباراتها ومذكرتا التأسيس.</span></div><button type="button" class="btn gold sm" data-up="التأسيس">⬆️ رقّ باقتك</button></div></section>`
      : `<section class="advf" aria-labelledby="advfh"><div class="advwt"><h2 id="advfh">${_T('🧱 تأسيسك')}</h2><a class="lnk2" href="#sharh">${_T('كل الدروس')}</a></div>
        <h3 class="advfh3">${_T('اللفظي · عبدالله الشمراني')}</h3><div class="advls">${[1, 2, 3, 4].map(fl).join('')}</div>
        ${salOn() ? `<a class="advsf" href="#sharh-salman/f"><span aria-hidden="true">📐</span><span class="advlx"><b>${_T('الكمي · سلمان الفرج')}</b><small>${_T`شاهدت ${sfSeen} من ${sfKeys.length} درس`}</small></span><i class="pg" aria-hidden="true"><span style="width:${Math.round(sfSeen * 100 / sfKeys.length)}%"></span></i></a>` : ''}</section>`}
      <section class="advqs" aria-labelledby="advqh"><h2 id="advqh">💬 اسأل مرشدك</h2><div class="advqc">${asks.map(q => `<button type="button" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div></section>`;
    $('#advask').onclick = () => { if (window.QGAI) QGAI.help(); };
    W.querySelectorAll('.advqc [data-q]').forEach(b => b.onclick = () => { if (window.QGAI) QGAI.ask(b.dataset.q); });
    bindUp(W); advBind(W, advPaint);
  }

  // ---------- player ----------
  // 🎉 لمسات تفاعلية (تحترم إعداد تقليل الحركة)
  const RM = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function burst(el) { const b = document.createElement('span'); b.className = 'burst'; const C = ['#12A16B', '#F2B33D', '#2350C4']; b.innerHTML = Array.from({ length: 10 }, (_, j) => `<i style="--a:${j * 36}deg;--c:${C[j % 3]}"></i>`).join(''); el.appendChild(b); setTimeout(() => b.remove(), 800); }
  function confetti() {
    if (RM()) return; const cv = document.createElement('canvas'); cv.className = 'confetti'; document.body.appendChild(cv);
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = innerWidth, H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
    const C = ['#F2B33D', '#12A16B', '#2350C4', '#E5484D', '#7FB3FF'], ps = Array.from({ length: 150 }, () => ({ x: W / 2 + (Math.random() - .5) * W * .3, y: H * .32, vx: (Math.random() - .5) * 13, vy: -Math.random() * 13 - 4, r: Math.random() * Math.PI, vr: (Math.random() - .5) * .3, w: 6 + Math.random() * 6, h: 4 + Math.random() * 4, c: C[(Math.random() * C.length) | 0] }));
    const t0 = performance.now(); (function f(t) { const e = t - t0; ctx.clearRect(0, 0, W, H); ps.forEach(p => { p.vy += .32; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr; ctx.save(); ctx.globalAlpha = Math.max(0, 1 - e / 2200); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore(); }); if (e < 2200) requestAnimationFrame(f); else cv.remove(); })(t0);
  }
  // ⏱️ الوقت الفعلي فقط: وقت كل سؤال من آخر إجابة (بحد أقصى 4 دقائق للسؤال)، ولا يُحسب وقت إغلاق الصفحة أو تصغيرها
  const Q_CAP = 4 * 60 * 1000;
  function fmtDur(t) { t = Math.max(0, Math.round(t)); const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), x = t % 60; return h ? h + ':' + String(m).padStart(2, '0') + ':' + String(x).padStart(2, '0') : m + ':' + String(x).padStart(2, '0'); }
  function activeSecs(prog) {
    const arr = Object.values(prog.a || {}).filter(a => a && a.t).sort((x, y) => x.t - y.t);
    let prev = prog.started || (arr[0] && arr[0].t) || Date.now(), tot = 0;
    for (const a of arr) { tot += a.ms != null ? a.ms : Math.min(Math.max(0, a.t - prev), Q_CAP); prev = a.t; }
    return Math.round(tot / 1000);
  }
  // 🔀 لخبطة الأسئلة: المحاولة كاملة بترتيب عشوائي يختاره الطالب (prog.o = أرقام الأسئلة بالترتيب اللي يشوفه)
  // القطعة (استيعاب المقروء) وأجزاء سؤال الكمي الواحد تبقى مع بعض، والإجابات والمراجع تبقى على رقم السؤال الأصلي
  const SHUF_LS = 'qg_shuf';   // اختياره ينحفظ: كل محاولة جديدة تبدأ ملخبطة لين يرجّعها مرتبة
  const shufOk = id => /^[qv]\d{1,2}$/.test(id);   // الأقسام والنماذج فقط (التدريب الموجّه والدفتر محتواهم يتغيّر)
  function shufOrder(set, items) {
    const units = []; let last = null;
    items.forEach((x, i) => {
      const g = set.kind === 'verbal' ? set.groups[x.gi] : null;
      const key = g ? (g.kind === 'part' ? 'q' + i : 'g' + x.gi) : (x.it.part ? 'n' + x.it.n : 'q' + i);
      if (last && last.key === key) last.list.push(i); else units.push(last = { key, list: [i] });
    });
    if (units.length < 2) return null;
    let o;
    do { for (let k = units.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [units[k], units[j]] = [units[j], units[k]]; } o = units.flatMap(u => u.list); }
    while (o.every((v, i) => v === i));
    return o;
  }
  function ordOf(prog, n) {   // ترتيب محفوظ صالح (نفس عدد الأسئلة، كل سؤال مرة وحدة) أو null
    const o = prog && prog.o; if (!Array.isArray(o) || o.length !== n) return null;
    const seen = new Set(); for (const v of o) { if (!Number.isInteger(v) || v < 0 || v >= n || seen.has(v)) return null; seen.add(v); }
    return o;
  }
  function ordSet(o) { P.ord = o || P.items.map((x, i) => i); P.pos = []; P.ord.forEach((v, p) => { P.pos[v] = p; }); P.shuf = !!o; }
  const sbHtml = () => P.ord.map(i => `<i class="${P.prog.a[i] ? (P.prog.a[i].c ? 'ok' : 'bad') : ''}"></i>`).join('');
  // قبل أول إجابة: يلخبطها أو يرجّعها مرتبة بدون ما يطلع من الصفحة
  function shufApply(on) {
    if (!P || Object.keys(P.prog.a).length) return;
    const o = on ? shufOrder(P.set, P.items) : null; if (on && !o) return;
    lsSet(SHUF_LS, on ? 1 : 0);
    if (o) P.prog.o = o; else delete P.prog.o;
    ordSet(o);
    const sb = $('#sb'); if (sb) sb.innerHTML = sbHtml();
    const spg = $('#spg'); if (spg) spg.innerHTML = sheetBtns();
    const ci = $('#cshf'); if (ci) ci.hidden = !P.shuf;
    toast(on ? _T('🔀 لخبطنا الأسئلة، بالتوفيق!') : _T('رجعت الأسئلة لترتيبها'));
    showQ(P.ord[0]);
  }
  document.addEventListener('visibilitychange', () => { if (!P) return; if (document.hidden) P.hidAt = Date.now(); else if (P.hidAt) { P.lastAct += Date.now() - P.hidAt; P.hidAt = 0; } });
  let P = null; // player state
  async function renderPlayer(id, start) {
    app.innerHTML = topbar(_T`<span class="ttl">جارٍ التحميل…</span>`, _T`<a class="ib" href="#" title="رجوع">→</a>`) + _T('<div class="center"><div class="spin" style="margin:0 auto 12px"></div><span id="ldmsg">تحميل الأسئلة…</span></div>');
    if (RULES_ON && !isFree()) ruleMapLoad();   // خريطة «راجع القاعدة» تنزل مع الأسئلة
    let set; try { set = await loadSet(id); } catch (e) { app.innerHTML = topbar('', `<a class="ib" href="#">→</a>`) + _T('<div class="center">تعذّر فتح الأسئلة (') + esc(e.message) + _T('). <a href="#">رجوع</a></div>'); return; }
    const wdq = !isFree() && auth && auth.wbk ? wdLoad().catch(() => null) : null;   // 📚 كلمات «كلماتي»: معنى أدق وزر «أضف لكلماتي» لما يضغط كلمة
    await loadVocab(); if (set.kind !== 'verbal' && rmapP) await rmapP;
    if (wdq) await Promise.race([wdq, new Promise(r => setTimeout(r, 1500))]);
    if (progSyncOn() && !PSY.pulled && PROG_ID.test(id)) {   // 🔄 أول فتح بعد الدخول: ننتظر نسخة حسابه (لو حل من جهاز ثاني يكمل من وين وقف)
      const pull = progPull(); await Promise.race([pull, new Promise(r => setTimeout(r, 3000))]);
      if (!PSY.pulled) pull.then(ch => { if (ch.indexOf(id) >= 0 && P && P.id === id && location.hash.replace(/^#/, '').replace(/@\d+$/, '') === id) renderPlayer(id); });
    }
    if (location.hash.replace(/^#/, '').replace(/@\d+$/, '') !== id) return;   // طلع من الصفحة والأسئلة تتحمّل: ما نرسم القسم فوق الصفحة اللي راح لها
    const items = flatItems(set); const prog = progGet(id);
    if (!items.length) { const star = /^t-star-/.test(id); app.innerHTML = topbar(`<span class="ttl">${esc(set.title)}</span>`, _T`<a class="ib" href="${star ? '#notes' : '#skills'}" title="رجوع">→</a>`) + (star ? _T`<div class="center"><div style="font-size:40px">⭐</div><p>ما حفظت أسئلة في هذا القسم من دفترك.<br><span class="mut">اضغط ⭐ على أي سؤال وأنت تحل عشان ينحفظ هنا وتتدرّب عليه.</span></p><a class="btn" href="#notes">📒 دفتري</a></div>` : _T`<div class="center"><div style="font-size:40px">🎉</div><p>ما عندك أخطاء محفوظة في هذا القسم حالياً.<br><span class="mut">حل أسئلة من الأقسام أو التدريب الموجّه، وأي سؤال تخطئ فيه يُجمع لك هنا.</span></p><a class="btn" href="#skills">🎯 نقاط القوة والضعف</a></div>`); bindCtl(); return; }
    if (!prog.started) prog.started = Date.now();
    // 🔀 ترتيب المحاولة: المحفوظ، أو ترتيب جديد لو الطالب مختار اللخبطة والمحاولة ما بدأت، أو الترتيب الأصلي
    let ord = shufOk(id) ? ordOf(prog, items.length) : null;
    if (!ord && prog.o) delete prog.o;
    if (!ord && shufOk(id) && lsGet(SHUF_LS, 0) && !Object.keys(prog.a).length) { ord = shufOrder(set, items); if (ord) prog.o = ord; }
    P = { id, set, items, prog, cur: 0, t0: Date.now(), lastAct: Date.now(), hidAt: 0, passOpen: {}, sel: null };
    ordSet(ord);
    let cur = P.ord.find(i => !prog.a[i]); if (cur == null) cur = Math.min(prog.last || 0, items.length - 1);   // أول سؤال بدون إجابة (بترتيب المحاولة)
    if (start != null && start >= 0 && start < items.length) cur = start;   // فتح سؤال محدد (من الدفتر)
    P.cur = cur;
    document.title = set.title + ' | Q-Guide';
    app.innerHTML = topbar(_T`<span class="ttl">${esc(set.title)} <small style="opacity:.8;font-weight:400">· ${esc(set.sub.split(' · ').pop())}</small></span><span class="sp"></span>
      ${ytFor(id) && !ytFor(id).soon ? _T`<a class="ytb" href="${ytFor(id).url}"${ytTip()}>${vIcon()}<span>الشرح</span></a>` : ''}<span class="chip run" id="run" hidden></span><button class="chip cnt" id="navb" title="كل الأسئلة: اضغط وانتقل لأي سؤال" aria-label="كل الأسئلة" aria-haspopup="dialog">${GRIDSVG}<span id="cnt" dir="ltr"></span><span class="cnt-shf" id="cshf" title="الأسئلة ملخبطة" ${P.shuf ? '' : 'hidden'}>🔀</span></button>`, _T`<a class="ib" href="#" title="الرئيسية">→</a>`) +
      _T`<div class="sbar" id="sb" style="--n:${items.length}" aria-hidden="true">${sbHtml()}</div><main class="wrap" id="pm"></main>
      <aside class="sheetp" aria-label="ورقة الإجابة"><div class="sp-h"><b>ورقة الإجابة</b><span id="spn"></span></div><div class="qgrid" id="spg"></div></aside>
      <div class="nav" id="nav" role="dialog" aria-modal="true" aria-label="كل الأسئلة"><div class="bg"></div><div class="sh"><div class="nvh"><b>كل الأسئلة</b><span class="nlg"><span><i class="ok"></i>صحيحة</span><span><i class="bad"></i>خاطئة</span><span><i></i>ما جاوبتها</span></span><span class="sp"></span><button class="btn sm ghost" id="reset">↻ إعادة من البداية</button></div><div class="qgrid big" id="ng"></div></div></div>`;
    $('#navb').onclick = () => { renderNav(); $('#nav').classList.add('open'); const c = $('#ng .cur'); if (c) { c.focus({ preventScroll: true }); if (P.items.length > 60) c.scrollIntoView({ block: 'center' }); } };
    bindCtl();
    $('#nav .bg').onclick = () => $('#nav').classList.remove('open');
    const spg = $('#spg'); spg.innerHTML = sheetBtns(); spg.onclick = e => { const b = e.target.closest('button[data-i]'); if (b) showQ(+b.dataset.i); };
    $('#reset').onclick = async () => { if (await QGDlg.confirm(_T('تُحذف إجاباتك في هذا القسم وتبدأ من جديد؟'), { ok: _T('ابدأ من جديد'), danger: true })) { const best = prog.best; progSet(id, progFresh(best)); renderPlayer(id); } };
    showQ(cur);
    document.onkeydown = onKey;
  }
  function onKey(e) {
    if (!P || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = (e.key || '').toLowerCase();   // 🐞 v116: Safari يرسل أحياناً keydown بدون key (التعبئة التلقائية) — كان يطيّح الصفحة
    const nav = $('#nav'); if (nav && nav.classList.contains('open')) { if (k === 'escape') nav.classList.remove('open'); return; }
    const idx = 'abcd'.indexOf(k) >= 0 ? 'abcd'.indexOf(k) : ('1234'.indexOf(k) >= 0 ? '1234'.indexOf(k) : -1);
    if (idx >= 0) { const b = document.querySelectorAll('.opt')[idx]; if (b && !b.disabled) b.click(); }
    else if (k === 'enter' || k === 'arrowleft') { const c = $('#confirm'); if (c && !c.disabled) return c.click(); const n = $('#next'); if (n && !n.disabled) return n.click(); const s = $('#skip'); if (s && k === 'arrowleft') s.click(); }
    else if (k === 'arrowright') { const p = $('#prev'); if (p) p.click(); }
  }
  function updateCounter() {
    const n = P.items.length, ans = Object.keys(P.prog.a).length, p = P.pos[P.cur]; $('#cnt').textContent = (p + 1) + ' / ' + n;
    const sb = $('#sb'); if (sb) { const o = sb.querySelector('i.cur'); if (o) o.classList.remove('cur'); const c = sb.children[p]; if (c) c.classList.add('cur'); }
    const g = $('#spg'); if (g) { const o = g.querySelector('.cur'); if (o) o.classList.remove('cur'); const c = g.querySelector('button[data-i="' + P.cur + '"]'); if (c) { c.classList.add('cur'); if (c.offsetTop < g.scrollTop || c.offsetTop + c.offsetHeight > g.scrollTop + g.clientHeight) g.scrollTop = c.offsetTop - g.clientHeight / 2; } }
    const sn = $('#spn'); if (sn) sn.textContent = _T`أجبت ${ans} من ${n}`;
  }
  // أزرار ورقة الإجابة (اللوحة الجانبية + نافذة كل الأسئلة): كل سؤال متاح بضغطة
  // أرقام الأسئلة (ورقة الإجابة + «كل الأسئلة»). في التدريب الموجّه الأسئلة من أقسام/نماذج كثيرة: اسم كل قسم أو نموذج فوق أسئلته عشان يروح له على طول
  function sheetBtns() { let src = ''; return P.ord.map((i, p) => { const a = P.prog.a[i], sc = P.set.topicSet ? (P.items[i].it.src || '') : '', hd = sc && sc !== src ? `<div class="qg-h">${esc(SET_NAME(sc))}</div>` : ''; src = sc;
    return hd + _T`<button type="button" class="${a ? (a.c ? 'ok' : 'bad') : ''}${i === P.cur ? ' cur' : ''}" data-i="${i}" aria-label="سؤال ${p + 1}${a ? (a.c ? _T('، إجابتك صحيحة') : _T('، إجابتك خاطئة')) : ''}">${p + 1}</button>`; }).join(''); }
  // أقرب سؤال بدون إجابة بعد i بترتيب المحاولة (ويرجع من البداية)، أو -1
  function nextOpen(i) { const n = P.items.length, p0 = P.pos[i]; for (let k = 1; k < n; k++) { const j = P.ord[(p0 + k) % n]; if (!P.prog.a[j]) return j; } return -1; }
  function showQ(i) {
    const { set, items, prog } = P; P.cur = i; prog.last = i; progSet(P.id, prog); updateCounter();
    const { it, gi } = items[i]; const a = prog.a[i]; P.sel = null; const p = P.pos[i];
    const mkSrc = it.src || P.id, mkI = it.sidx != null ? it.sidx : i, mk = markOf(mkSrc, mkI);
    let html = '';
    // 🔀 قبل أول إجابة في المحاولة: «تبي تصعّبها؟ لخبط الأسئلة» (أو «الأسئلة ملخبطة · رجّعها مرتبة»)
    if (shufOk(P.id) && !Object.keys(prog.a).length) html += P.shuf
      ? _T`<div class="shuf on" id="shuf"><span class="shuf-i" aria-hidden="true">🔀</span><div class="shuf-t"><b>الأسئلة ملخبطة</b><small>ترتيب جديد كل ما تبدأ المحاولة من أولها</small></div><button type="button" class="btn sm ghost" id="shufOff">رجّعها مرتبة</button></div>`
      : _T`<div class="shuf" id="shuf"><span class="shuf-i" aria-hidden="true">🔀</span><div class="shuf-t"><b>تبي تصعّبها؟</b><small>لخبط ترتيب الأسئلة وحلها بترتيب ما تعرفه</small></div><button type="button" class="btn sm gold" id="shufOn">لخبط الأسئلة</button></div>`;
    if (set.kind === 'verbal') {
      const g = set.groups[gi]; const prevG = i > 0 ? items[i - 1].gi : -1;
      if (g.m) html += `<div class="gmd"><bdi dir="ltr">Model ${g.m} · ${esc(g.mt || '')}</bdi></div>`;   // «الأسئلة الجديدة»: كل قطعة من أي نموذج
      if (g.kind === 'part') html += `<div class="ghd">${esc(g.title)}${EN ? '' : ` <small>— ${esc(g.ar || '')}</small>`}</div>`;
      else {
        const open = P.passOpen[gi] != null ? P.passOpen[gi] : true;
        html += _T`<div class="ghd">Passage ${g.num}: ${esc(g.title)} <small>— استيعاب المقروء</small></div>
        <div class="pass ${open ? '' : 'closed'}" id="pass"><div class="ph" id="ph"><span>📄 القطعة <span class="ar">اضغط للإخفاء/الإظهار</span></span><span id="pch">${open ? '▲' : '▼'}</span></div><div class="pread"><button type="button" class="sayb" data-say-sel="#pass .pb" data-say-t="${esc(g.title || '')}" data-lang="en" aria-label="استمع للقطعة">${SAYSVG}<span>استمع للقطعة</span></button>${auth && auth.wbk && !isFree() ? _T('<button type="button" class="vch" id="vch" aria-haspopup="menu" title="اختر الصوت"></button>') : ''}</div><div class="pb">${wordsHtml(g.passage)}</div>${vocabChips(g.passage, 120) ? _T`<details class="tr vocab pw"><summary>📖 كلمات القطعة <small>(اضغط على أي كلمة في القطعة لترجمتها)</small></summary><div class="vcs">${vocabChips(g.passage, 120)}</div></details>` : ''}</div>`;
      }
    }
    const tag = set.kind === 'quant' ? (it.part ? `Question ${it.n} (Part ${it.part})` : `Question ${it.n}`) : `Q ${it.n}`;
    html += _T`<div class="q"><div class="hd"><span class="n">سؤال ${p + 1}<small>من ${items.length}</small></span><span class="hd-r">${set.kind === 'verbal' ? sayBtn(it.q, 'en') : ''}<button type="button" class="mk st ${mk && mk.s ? 'on' : ''}" id="mkS" aria-pressed="${!!(mk && mk.s)}" title="احفظ السؤال في دفتري" aria-label="احفظ السؤال في دفتري">${STARSVG}</button><button type="button" class="mk nt ${mk && mk.n ? 'on' : ''}" id="mkN" title="اكتب ملاحظتك على السؤال" aria-label="ملاحظتي">${NOTESVG}</button><span class="tag ltr">${tag}</span></span></div>`;
    if (set.kind === 'quant') html += `<img class="qi" src="${it.img}" width="${it.w}" height="${it.h}" alt="Question ${it.n}">` + qenHtml(it) + qtrHtml(it);
    else html += (it.tag ? `<div class="qtag"><bdi dir="ltr">${esc(EN ? it.tag.split(' – ')[0] : it.tag)}</bdi></div>` : '') + `<p class="txt ltr">${wordsHtml(it.q)}</p>`;
    const two = set.kind === 'quant' || it.opts.every(o => o.length <= 28);
    html += `<div class="opts ${two ? 'two' : ''}">` + it.opts.map((o, k) => {
      const lab = set.kind === 'quant' && /^[A-D]\)\s/.test(o) ? o.replace(/^[A-D]\)\s*/, '') : o;
      let cls = ''; if (a) { if (k === it.ans) cls = 'ok'; else if (k === a.s) cls = 'bad'; }
      return `<button class="opt ${cls}" data-k="${k}" ${a ? 'disabled' : ''}><span class="L">${LETTERS[k]}</span><span>${esc(lab)}</span></button>`;
    }).join('') + '</div>';
    html += _T`<div id="fb">${a ? feedback(it, a) : ''}</div>
      <div class="note ${mk && mk.n ? 'open' : ''}" id="nt"><label for="ntx">${NOTESVG}<b>ملاحظتي</b><small>تنحفظ تلقائياً في دفتري</small></label><textarea id="ntx" dir="auto" maxlength="600" rows="2" placeholder="مثلاً: وش القاعدة؟ وليش غلطت؟">${esc(mk ? mk.n || '' : '')}</textarea></div>
      <div class="acts"><button class="btn ghost sm" id="prev" ${p === 0 ? 'disabled' : ''}>→ السابق</button><span class="sp"></span>
      ${a ? `<button class="btn" id="next">${p + 1 < items.length ? _T('التالي ←') : nextOpen(i) < 0 ? _T('النتيجة 🏁') : _T('التالي ←')}</button>` : _T`${nextOpen(i) >= 0 ? _T('<button class="btn ghost sm" id="skip" title="انتقل لسؤال ما جاوبته وارجع لهذا بعدين">تخطَّ ←</button>') : ''}<button class="btn gold" id="confirm" disabled>✓ تأكيد الإجابة</button>`}</div>
      <div class="kbd" style="margin-top:8px">${a ? _T('Enter للتالي') : _T('اختر إجابة ثم اضغط تأكيد · A–D أو 1–4 للاختيار و Enter للتأكيد')}</div></div>`;
    $('#pm').innerHTML = html; window.scrollTo({ top: 0, behavior: 'smooth' }); if (window.QGAI) QGAI.fill($('#pm'));
    { const vc = $('#vch'); if (vc) { vc.onclick = () => auPick(vc); auPaint(); } }   // 🗣 v118: اختيار صوت القطعة + تجهيزه
    bindWords();
    const qt = $('#qent'); if (qt) qt.onclick = () => { const on = !lsGet(QEN_LS, 1); lsSet(QEN_LS, on ? 1 : 0); $('#qen').classList.toggle('off', !on); qt.textContent = on ? _T('إخفاء') : _T('إظهار'); qt.setAttribute('aria-expanded', on); };
    const qd = $('#qtr'); if (qd) qd.addEventListener('toggle', () => lsSet(QTR_LS, qd.open ? 1 : 0));
    $('#mkS').onclick = e => { const b = e.currentTarget, c = markOf(mkSrc, mkI), on = !(c && c.s); markSet(mkSrc, mkI, { s: on ? 1 : 0 }); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); toast(on ? _T('⭐ انحفظ السؤال في دفتري') : _T('انشال السؤال من دفتري')); badgeCheckSoon(); };
    $('#mkN').onclick = () => { const n = $('#nt'); n.classList.toggle('open'); if (n.classList.contains('open')) { const t = $('#ntx'); t.focus(); n.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } };
    let ntT = 0; $('#ntx').oninput = () => { clearTimeout(ntT); ntT = setTimeout(() => { const v = $('#ntx').value.trim(); markSet(mkSrc, mkI, { n: v }); const b = $('#mkN'); if (b) b.classList.toggle('on', !!v); badgeCheckSoon(); }, 500); };
    const ph = $('#ph'); if (ph) ph.onclick = () => { const p = $('#pass'); p.classList.toggle('closed'); P.passOpen[gi] = !p.classList.contains('closed'); $('#pch').textContent = P.passOpen[gi] ? '▲' : '▼'; };
    document.querySelectorAll('.opt').forEach(b => b.onclick = () => { if (P.prog.a[i]) return; P.sel = +b.dataset.k; document.querySelectorAll('.opt').forEach(x => x.classList.toggle('sel', +x.dataset.k === P.sel)); const c = $('#confirm'); if (c) c.disabled = false; });
    $('#prev').onclick = () => { if (p > 0) showQ(P.ord[p - 1]); };
    const nx = $('#next'); if (nx) nx.onclick = () => { if (p + 1 < items.length) showQ(P.ord[p + 1]); else { const o = nextOpen(i); if (o >= 0) showQ(o); else finish(); } };
    const so = $('#shufOn'); if (so) so.onclick = () => shufApply(1);
    const sf = $('#shufOff'); if (sf) sf.onclick = () => shufApply(0);
    const sk = $('#skip'); if (sk) sk.onclick = () => { const o = nextOpen(i); if (o >= 0) showQ(o); };
    const cf = $('#confirm'); if (cf) cf.onclick = () => { if (P.sel == null) return; answer(i, P.sel); };
  }
  function feedback(it, a) {
    const ok = a.s === it.ans; const corr = it.opts[it.ans];
    const OKS = [_T('✅ إجابة صحيحة، أحسنت!'), _T('✅ صح! كفو عليك'), _T('✅ ممتاز، إجابة صحيحة'), _T('✅ صح عليك 👏'), _T('✅ برافو، إجابة صحيحة')];
    // الشرح المكتوب انشال: الشرح صار من المساعد الذكي بس (زر «اشرح لي أكثر»)
    return `<div class="fb ${ok ? 'ok' : 'bad'}"><div class="h">${ok ? OKS[(it.n || 0) % OKS.length] : _T('❌ إجابة خاطئة')}</div>
      ${ok ? '' : _T`<div class="ans">الإجابة الصحيحة: <b>${LETTERS[it.ans]}) ${esc(corr.replace(/^[A-D]\)\s*/, ''))}</b></div>`}
      ${fbMeta(it, a)}
      ${aiSlot(it, a)}
      ${ok ? '' : ytLink(it)}
      ${P && P.set.kind === 'verbal' ? trHtml(it, ok) : ''}</div>`;
  }
  // 🤖 «اشرح لي أكثر»: مرجع السؤال في بنك المساعد = القسم/النموذج الأصلي + ترتيبه فيه
  function aiSlot(it, a) {
    if (!window.QGAI || !P || !a) return ''; const src = it.src || P.id, idx = it.sidx != null ? it.sidx : P.cur;
    if (!/^[qv]\d{1,2}$/.test(src)) return '';
    const wrong = a.s !== it.ans;
    return QGAI.slot({ ref: src + ':' + idx, pick: a.s, wrong, label: _T`سؤال ${P.pos[P.cur] + 1} · الإجابة الصحيحة ${LETTERS[it.ans]}${wrong ? _T` · إجابتك ${LETTERS[a.s]} ✗` : ''}` });
  }
  function ytLink(it) {
    const yt = ytFor(P && P.id === 'v15' ? 'v15' : it.src || (P && P.id)); if (!yt || yt.soon) return '';
    return _T`<a class="ytx" href="${yt.url}"${ytTip()}>${vIcon()}<span>ما وضح لك؟ شاهد شرح ${yt.label} بالفيديو</span><span class="go">${EN ? '→' : '←'}</span></a>`;
  }
  // 🇸🇦 ترجمة أسئلة الكمي: تظهر قبل الإجابة (الترجمة ما تكشف الحل) ونتذكّر إذا الطالب يفضّلها مفتوحة
  const QTR_LS = 'qg_qtr', QNAMES = new Set(['ahmed', 'khalid', 'khaled', 'mohamed', 'mohammed', 'muhammad', 'sara', 'sarah', 'nora', 'ali', 'saad']);   // أسماء الأشخاص ما تحتاج ترجمة
  // نعزل التعابير الرياضية (x + 3 = 7، m∠ABC…) داخل النص العربي حتى ما يتلخبط ترتيبها
  const MRUN = /[A-Za-z0-9\u00B2\u00B3\u00B9\u2070-\u209F√∛∜π∞∠△°%+\-−–×÷=≠≈<>≤≥^\/().,:'′″|∥⊥·⁄\[\]{} ]*[A-Za-z0-9√π∠△∥][A-Za-z0-9\u00B2\u00B3\u00B9\u2070-\u209F√∛∜π∞∠△°%+\-−–×÷=≠≈<>≤≥^\/().,:'′″|∥⊥·⁄\[\]{} ]*/g;
  function arMath(s, fx, re, sp) {
    fx = fx || esc; s = String(s || ''); let out = '', last = 0;
    const seg = (t, a) => {
      let lead = t.match(/^[\s.,:]*/)[0].length, trail = t.match(/[\s.,:]*$/)[0].length;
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
  // 🔤 v120: نص سؤال الكمي بالإنجليزي تحت الصورة، وكل كلمة لها معنى تنضغط (it.en من ملف الأسئلة المشفّر) · يخفيه الطالب لو ما يحتاجه (qg_qen)
  const QEN_LS = 'qg_qen';
  function qenHtml(it) {
    if (!it.en) return ''; const on = lsGet(QEN_LS, 1);
    return _T`<div class="qen${on ? '' : ' off'}" id="qen"><div class="qen-h"><span class="qen-k">🔤 نص السؤال بالإنجليزي <small>اضغط أي كلمة تشوف معناها</small></span><button type="button" class="lnk" id="qent" aria-expanded="${on ? 'true' : 'false'}">${on ? _T('إخفاء') : _T('إظهار')}</button></div><p class="qen-t ltr" lang="en">${wordsHtml(it.en, { q: 1, wd: it.wd })}</p></div>`;
  }
  function qtrHtml(it) {
    const ar = it.ar; if (!ar || !ar.q) return ''; const w = (it.wd || []).filter(x => !QNAMES.has(x[0]));
    const ot = (ar.o || []).some(Boolean) ? `<ol class="qt-o">${it.opts.map((o, k) => ar.o[k] ? `<li><span class="L">${LETTERS[k]}</span><span class="en ltr">${esc(o.replace(/^[A-D]\)\s*/, ''))}</span><span class="arr">${arMath(ar.o[k])}</span></li>` : '').join('')}</ol>` : '';
    return _T`<details class="qtr" id="qtr" ${lsGet(QTR_LS, 0) ? 'open' : ''}><summary><span class="qt-f" aria-hidden="true">🇸🇦</span>ترجمة السؤال <small>ومعاني الكلمات</small></summary><div class="qt-b"><p class="qt-ar">${arMath(ar.q)}</p><div class="says">${it.en ? sayBtn(it.en, 'en', _T('اسمع السؤال بالإنجليزي')) : ''}${hasAr() ? sayBtn(ar.q, 'ar', _T('اسمع الترجمة')) : ''}</div>${ot}${w.length ? `<div class="vcs">${w.map(x => vcChip(x[0], x[1])).join('')}</div>` : ''}</div></details>`;
  }
  // 🇸🇦 ترجمة السؤال والخيارات + كلمات السؤال
  function trHtml(it, shut) {   // shut: مقفولة (بعد الإجابة الصحيحة) — الطالب يفتحها لو احتاجها
    const ar = it.ar, op = shut ? '' : ' open'; let h = '';
    if (ar && ar.q) h += _T`<details class="tr"${op}><summary>🇸🇦 ترجمة السؤال</summary><div class="trq">${esc(ar.q)}</div><div class="says">${sayBtn(it.q, 'en', _T('اسمع السؤال'))}${hasAr() ? sayBtn(ar.q, 'ar', _T('اسمع الترجمة')) : ''}</div><ol class="tro">${it.opts.map((o, k) => `<li class="${k === it.ans ? 'ok' : ''}"><span class="L">${LETTERS[k]}</span><span class="en ltr">${esc(o)} ${sayBtn(o, 'en', '', 'sm')}</span><span class="arr">${esc((ar.o || [])[k] || '')}</span></li>`).join('')}</ol></details>`;
    const chips = vocabChips(it.q + ' ' + it.opts.join(' '), 40);
    if (chips) h += _T`<details class="tr vocab"${op}><summary>📖 كلمات السؤال <small>(اضغط على أي كلمة في السؤال لترجمتها)</small></summary><div class="vcs">${chips}</div></details>`;
    return h;
  }
  function answer(i, k) {
    const { it } = P.items[i]; if (P.prog.a[i]) return;
    const nowT = Date.now(); const ms = Math.min(Math.max(0, nowT - (P.lastAct || nowT)), Q_CAP); P.lastAct = nowT;
    P.prog.a[i] = { s: k, c: k === it.ans ? 1 : 0, t: nowT, ms }; progSet(P.id, P.prog);
    const good = k === it.ans; if (isFree() && window.QGT) QGT.ans(P.id, good); const sbi = $('#sb') && $('#sb').children[P.pos[i]]; if (sbi) sbi.className = (good ? 'ok' : 'bad') + ' cur';
    const gbi = $('#spg') && $('#spg').querySelector('button[data-i="' + i + '"]'); if (gbi) { gbi.className = (good ? 'ok' : 'bad') + ' cur'; gbi.setAttribute('aria-label', _T`سؤال ${P.pos[i] + 1}، إجابتك ${good ? _T('صحيحة') : _T('خاطئة')}`); }
    const shc = $('#shuf'); if (shc) shc.remove();   // 🔀 أول إجابة تثبّت ترتيب المحاولة
    P.run = good ? (P.run || 0) + 1 : 0; const rc = $('#run'); if (rc) { if (P.run >= 3) { rc.hidden = false; rc.textContent = '🔥 ' + P.run + _T(' صح ورا بعض'); rc.classList.remove('bump'); void rc.offsetWidth; rc.classList.add('bump'); } else rc.hidden = true; }
    const today = daysAdd(), goal = goalGet(); if (today === goal) setTimeout(() => toast(_T('🎉 حققت هدف اليوم: ') + goal + _T(' سؤال!')), 700); else badgeCheckSoon();
    try { const h = histGet(); histMark(h, it.src || P.id, it.sidx != null ? it.sidx : i, k === it.ans, itemTopics(it)); histSet(h); skillsPushSoon(); } catch (e) {}
    document.querySelectorAll('.opt').forEach(b => { b.disabled = true; b.classList.remove('sel'); const kk = +b.dataset.k; if (kk === it.ans) b.classList.add('ok'); else if (kk === k) b.classList.add('bad'); });
    if (!RM()) { const btn = document.querySelector(`.opt[data-k="${k}"]`); if (btn) { if (good) burst(btn.querySelector('.L') || btn); else btn.classList.add('shake'); } }
    $('#fb').innerHTML = feedback(it, P.prog.a[i]); if (window.QGAI) QGAI.fill($('#fb'));
    const sk = $('#skip'); if (sk) sk.remove();
    const nxo = nextOpen(i);   // بعد الإجابة: التالي = أقرب سؤال ما جاوبته، والنتيجة لما تخلص كل الأسئلة
    if (nxo < 0 && !P.set.topicSet) { if (isFree() && window.QGT) QGT.ev('fin', P.id, Math.round(Object.values(P.prog.a).filter(a => a.c).length * 100 / P.items.length));   // 👀 الزائر خلّص القسم المجاني (ونسبته)
      resDone(P.prog, P.items.length, 1); progSet(P.id, P.prog); resSave(P.id, P.set, P.items, P.prog); }   // 📨 آخر سؤال: النتيجة تنحفظ على طول (حتى لو طلع قبل «النتيجة»)
    const cf = $('#confirm'); if (cf) { cf.outerHTML = `<button class="btn" id="next">${nxo < 0 ? _T('النتيجة 🏁') : _T('التالي ←')}</button>`; $('#next').onclick = () => { if (nxo >= 0) showQ(nxo); else finish(); }; }
    const kb = $('.kbd'); if (kb) kb.textContent = _T('Enter للتالي');
    updateCounter();
    const fbEl = $('#fb'); if (fbEl) setTimeout(() => fbEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 50);
  }
  function renderNav() {
    const ng = $('#ng'); ng.innerHTML = sheetBtns();
    ng.onclick = e => { const b = e.target.closest('button[data-i]'); if (!b) return; $('#nav').classList.remove('open'); showQ(+b.dataset.i); };
  }
  async function finish() {
    const { items, prog, set } = P; const n = items.length; const answered = Object.keys(prog.a).length;
    if (answered < n) { toast(EN ? enN(n - answered, 'question', 'questions') + ' still unanswered' : 'باقي ' + (n - answered) + ' سؤال بدون إجابة'); const f = P.ord.find(i => !prog.a[i]); return showQ(f); }   // i18n:skip
    const correct = Object.values(prog.a).filter(a => a.c).length; const pct = Math.round(correct * 100 / n);
    const secs = activeSecs(prog);
    const wrong = P.ord.filter(i => prog.a[i] && !prog.a[i].c);   // بترتيب المحاولة (لو كانت ملخبطة)
    resDone(prog, n, !set.topicSet); progSet(P.id, prog); setTimeout(badgeCheck, 2200); remCtx();
    document.onkeydown = null;
    const nm = /^([qv])(\d{1,2})$/.exec(set.id), nx = nm && +nm[2] < 14 ? nm[1] + (+nm[2] + 1) : null;
    // ⏱ متوسط وقت السؤال (الأسئلة اللي وقتها معروف فقط) مقارنة بوقت قياس
    const timed = Object.values(prog.a).filter(a => a.ms > 0 && a.ms < Q_CAP), pc = timed.length >= 5 ? paceOf(timed.reduce((s, a) => s + a.ms, 0) / timed.length) : null;
    const paceHtml = pc ? _T`<p class="s-pace ${pc.k}"><span aria-hidden="true">⏱</span>متوسط وقتك للسؤال <b dir="ltr">${fmtDur(pc.s)}</b> — ${pc.k === 'fast' ? _T('أسرع من وقت الاختبار 👌') : pc.k === 'ok' ? _T('مناسب لوقت الاختبار (دقيقة تقريباً للسؤال)') : _T('أبطأ من وقت الاختبار (دقيقة تقريباً للسؤال) — تدرّب على السرعة')}</p>` : '';
    // 📐 القواعد اللي تجمّعت فيها أخطاؤه في هذا القسم (كل قاعدة مرة واحدة، الأكثر تكراراً أولاً)
    const rulesHtml = (() => {
      if (!wrong.length) return ''; const m = new Map();
      wrong.forEach(i => { const r = ruleFor(items[i].it, i); if (r) { const o = m.get(r.href) || Object.assign({ n: 0 }, r); o.n++; m.set(r.href, o); } });
      const L = [...m.values()].sort((a, b) => b.n - a.n).slice(0, 6); if (!L.length) return '';
      return `<div class="s-rules"><h3>${set.kind === 'quant' ? _T('📐 قوانين تراجعها قبل ما تكمّل') : _T('📘 قواعد تراجعها قبل ما تكمّل')}</h3><div class="s-rl">${L.map(r => `<a class="fb-r" href="${r.href}"><span aria-hidden="true">${r.icon}</span>${esc(r.t)}${r.n > 1 ? `<small>${r.n}</small>` : ''}</a>`).join('')}</div></div>`;
    })();
    $('#pm').innerHTML = _T`<div class="sum"><div class="ring" id="ring" style="--p:0"><b><span id="rp">0</span><small>%</small></b></div>
      <h2>${pct >= 85 ? _T('ممتاز! 🌟') : pct >= 70 ? _T('جيد جداً 👏') : pct >= 50 ? _T('جيد، كمّل تدريب 💪') : _T('راجع الشرح وأعد المحاولة 📘')}</h2>
      <p class="ssub">${esc(set.title)} <bdi dir="ltr">${esc(set.sub)}</bdi></p>
      <div class="stats"><div class="ok"><b>${correct}</b><span>صحيحة</span></div><div class="bad"><b>${answered - correct}</b><span>خاطئة</span></div><div><b>${n - answered}</b><span>بدون إجابة</span></div><div><b class="ltr">${fmtDur(secs)}</b><span>الوقت الفعلي</span></div></div>
      ${paceHtml}${isFree() && nm ? _T`<div class="s-sub"><div class="s-sub-t"><b>${pct >= 70 ? _T('مستواك يبشّر بالخير 👏 كمّل على باقي الدورة') : _T('كل ما تحل أكثر ترتفع درجتك 💪 كمّل على باقي الدورة')}</b><span>باقي في الدورة 13 قسم كمي و13 نموذج لفظي و16 اختبار محاكي، وكلها بشرح الفيديو ومرشدك الذكي.</span></div><button type="button" class="btn gold" data-sub>${auth.ended ? _T('↻ جدّد اشتراكك') : _T('💳 اشترك وكمّل')} <small>${subFrom()}</small></button></div>` : ''}
      <div class="acts sacts">${nx ? (isFree() && FREE_SETS.indexOf(nx) < 0 ? _T`<button class="btn gold" data-lock="${SET_NAME(nx)}">التالي: ${SET_NAME(nx)} 🔒</button>` : _T`<a class="btn gold" href="#${nx}">التالي: ${SET_NAME(nx)}</a>`) : ''}${wrong.length ? _T`<button class="btn" id="rev">مراجعة الأخطاء (${wrong.length})</button>` : ''}${!nx && !wrong.length ? _T`<a class="btn gold" href="#">الرئيسية</a>` : ''}</div>
      <div class="slinks"><button class="lnk2" id="again">↻ إعادة ${nm ? (nm[1] === 'q' ? _T('القسم') : _T('النموذج')) : _T('الاختبار')}</button>${shufOk(P.id) ? _T('<button class="lnk2" id="againS">🔀 أعد الحل بترتيب ملخبط</button>') : ''}${nm && !isFree() ? _T`<a class="lnk2" href="#board-set-${set.id}">🏆 ترتيبك في ${SET_NAME(set.id)}</a>` : ''}${ytFor(set.id) && !ytFor(set.id).soon ? _T`<a class="lnk2" href="${ytFor(set.id).url}"${ytTip()}>${vIcon()} شرح ${ytFor(set.id).label} بالفيديو</a>` : ''}<a class="lnk2" href="#skills">🎯 نقاط قوتك وضعفك</a></div>
      ${rulesHtml}
      ${wrong.length ? _T`<div class="wl"><h3>الأسئلة الخاطئة — اضغط على الرقم لمراجعة الشرح:</h3><div class="ng">${wrong.map(i => `<button class="bad" data-i="${i}">${P.pos[i] + 1}</button>`).join('')}</div></div>` : ''}
      <p id="saved" class="kbd" style="margin-top:14px"></p></div>`;
    $('#again').onclick = () => { const best = prog.best; progSet(P.id, progFresh(best)); renderPlayer(P.id); };
    const ags = $('#againS'); if (ags) ags.onclick = () => { lsSet(SHUF_LS, 1); const best = prog.best; progSet(P.id, progFresh(best)); renderPlayer(P.id); };   // 🔀 محاولة جديدة ملخبطة
    bindSub($('#pm'));
    const rv = $('#rev'); if (rv) rv.onclick = () => { document.onkeydown = onKey; showQ(wrong[0]); };
    document.querySelectorAll('.wl button').forEach(b => b.onclick = () => { document.onkeydown = onKey; showQ(+b.dataset.i); });
    window.scrollTo(0, 0);
    (function count() { const ring = $('#ring'), rp = $('#rp'); if (!ring) return; if (RM()) { ring.style.setProperty('--p', pct); rp.textContent = pct; return; } const t0 = performance.now(), D = 900; (function f(t) { const e = Math.min(1, (t - t0) / D), v = Math.round(pct * (1 - Math.pow(1 - e, 3))); ring.style.setProperty('--p', v); rp.textContent = v; if (e < 1) requestAnimationFrame(f); })(t0); })();
    if (pct >= 85) setTimeout(confetti, 350);
    skillsPushSoon(1500);
    if (set.topicSet) { const st = $('#saved'); if (st) st.textContent = _T('تدريب موجّه: يُحتسب في نقاط قوتك وضعفك فقط (لا يدخل لوحة الصدارة)'); return; }   // 🐞 v116: الصفحة تبدّلت قبلها
    // 📨 مرة وحدة لكل محاولة: لو انحفظت مع آخر إجابة ما تنرسل مرة ثانية، ولو ما وصلت يعيد الموقع إرسالها بنفسه
    const sv = $('#saved'); if (sv && !prog.rs) sv.textContent = _T('⏳ نحفظ نتيجتك…');
    const r = await resSave(P.id, set, items, prog), s2 = $('#saved'); if (!s2) return;
    if (r && r.ok) s2.textContent = r.admin ? _T('وضع المشرف: النتيجة لا تُسجّل') : r.free ? _T('نتيجتك محفوظة على جهازك ✓') : _T('تم حفظ نتيجتك ✓');
    else if (r && r.error === 'session') { s2.textContent = ''; toast(_T('انتهت الجلسة، سجّل دخولك من جديد')); }
    else s2.textContent = _T('ما وصلت نتيجتك بسبب الاتصال، والموقع بيرسلها لحاله أول ما يرجع النت');
  }

  // ---------- 📨 حفظ نتيجة القسم/النموذج في الخادم (مرة وحدة لكل محاولة) ----------
  // تنرسل تلقائياً أول ما يجاوب آخر سؤال، و«النتيجة 🏁» ما تعيد إرسالها، واللي ما وصلت (انقطع النت أو طلع من الصفحة
  // قبل «النتيجة» في النسخ القديمة) يرسلها الموقع بنفسه مع النبض (resRecover) بوقت آخر إجابة فيها، فما تدخل ترتيب أسبوع غير أسبوعها
  // prog.rq = اكتملت وتنتظر الحفظ · prog.rs = انحفظت (1 طالب · 2 زائر: على جهازه · 3 مشرف: ما تنسجّل)
  const RES_SET = /^[qv]\d{1,2}$/, RES_P = {};
  function resDone(prog, n, main) {   // المحاولة اكتملت: أفضل نسبة + خلصت (+ تنتظر الحفظ لو قسم أو نموذج)
    const pct = n ? Math.round(Object.values(prog.a).filter(a => a.c).length * 100 / n) : 0;
    if (prog.best == null || pct > prog.best) prog.best = pct; prog.done = 1; if (main && !prog.rs) prog.rq = 1;
  }
  function resSave(id, set, items, prog) {
    if (!auth || !RES_SET.test(id) || set.topicSet) return Promise.resolve(null);
    if (prog.rs) return Promise.resolve({ ok: true, admin: prog.rs === 3, free: prog.rs === 2 });
    if (RES_P[id]) return RES_P[id];   // نفس الإرسال شغّال (آخر إجابة ثم «النتيجة» على طول)
    const n = items.length, vals = Object.values(prog.a || {}); if (vals.length < n) return Promise.resolve(null);
    const ord = ordOf(prog, n) || items.map((x, i) => i);
    const body = { op: 'result', session: auth.session, set: set.id, kind: set.kind, n, correct: vals.filter(a => a.c).length, secs: activeSecs(prog),
      wrong: ord.filter(i => prog.a[i] && !prog.a[i].c).map(i => items[i].it.n).join(','), at: vals.reduce((m, a) => Math.max(m, a.t || 0), 0) || Date.now() };
    return (RES_P[id] = api(body).then(r => {
      if (r && r.ok) {
        const rs = r.admin ? 3 : r.free ? 2 : 1; prog.rs = rs; delete prog.rq; ADVR = null;   // تقرير الأسبوع يتجدد
        const cur = progGet(id); if (cur.started === prog.started && Object.keys(cur.a || {}).length >= n) { cur.rs = rs; delete cur.rq; progSet(id, cur); }
      }
      return r;
    }).catch(() => null).finally(() => { delete RES_P[id]; }));
  }
  // نتائج اكتملت وما وصلت: نرسلها مع النبض (مرة كل 10 دقائق) ولما يرجع النت
  let resRecAt = 0;
  async function resRecover(force) {
    if (!auth || !auth.session || !isSub()) return;
    if (!force && Date.now() - resRecAt < 10 * 60e3) return; resRecAt = Date.now();
    const ids = []; for (let k = 1; k <= 14; k++) ids.push('q' + k); for (let k = 1; k <= 15; k++) ids.push('v' + k);
    for (const id of ids) {
      const live = P && P.id === id, p = live ? P.prog : progGet(id);
      if (!p || !p.a || p.rs || (p.done && !p.rq)) continue;   // انحفظت، أو خلصها بـ«النتيجة» قبل هذا التحديث (انرسلت وقتها)
      const k = Object.keys(p.a).length; if (k < 30) continue;   // أصغر قسم 42 سؤال
      let set, items; try { set = live ? P.set : await loadSet(id); items = live ? P.items : flatItems(set); } catch (e) { continue; }
      if (k < items.length) continue;
      if (!p.done || !p.rq) { resDone(p, items.length, 1); progSet(id, p); }
      await resSave(id, set, items, p);
    }
  }
  window.addEventListener('online', () => { setTimeout(() => resRecover(1), 2500); });

  // ---------- 📖 القاموس: تحميل + بحث عن الكلمة ----------
  let VOC = null, vocP = null;
  const STOP = new Set('the a an of to in is are and or but for with on at by it that this as be was were has have had not from they their he she his her we you i our your which who what when where than then there these those its into also can will would could should may might do does did so if no yes all any more most some such very one two three four five six seven eight nine ten each other another both either neither about after before between during through over under up down out off again further once here why how am been being because until while my me him them us whom whose'.split(' '));
  function loadVocab() { if (VOC) return Promise.resolve(VOC); if (vocP) return vocP; vocP = fetch('/p/data/vocab.json', { cache: 'force-cache' }).then(r => r.json()).then(j => (VOC = j)).catch(() => (VOC = {})); return vocP; }
  function vocLook(w) {
    if (!VOC) return ''; w = (w || '').toLowerCase().replace(/^[^a-z']+|[^a-z']+$/g, '').replace(/'s$/, ''); if (!w || w.length < 2) return '';
    if (VOC[w]) return VOC[w];
    const tries = [];
    if (/ies$/.test(w)) tries.push(w.slice(0, -3) + 'y'); if (/ied$/.test(w)) tries.push(w.slice(0, -3) + 'y'); if (/es$/.test(w)) tries.push(w.slice(0, -2)); if (/s$/.test(w)) tries.push(w.slice(0, -1));
    if (/ed$/.test(w)) tries.push(w.slice(0, -2), w.slice(0, -1)); if (/ing$/.test(w)) tries.push(w.slice(0, -3), w.slice(0, -3) + 'e'); if (/ly$/.test(w)) tries.push(w.slice(0, -2)); if (/er$/.test(w)) tries.push(w.slice(0, -2), w.slice(0, -1)); if (/est$/.test(w)) tries.push(w.slice(0, -3), w.slice(0, -2));
    if (/(.)\1(ed|ing)$/.test(w)) tries.push(w.replace(/(.)\1(ed|ing)$/, '$1'));
    for (const t of tries) if (t.length > 1 && VOC[t]) return VOC[t];
    return '';
  }
  // يلفّ الكلمات التي لها ترجمة بعنصر قابل للضغط
  function wordsHtml(text, X) {   // X = {q: سؤال كمي, wd: [[كلمة, معنى]] كلمات السؤال} · كلمات «كلماتي» (المشترك) قبل قاموس الموقع
    if (!VOC && !WD) return esc(text);
    const own = {}; ((X && X.wd) || []).forEach(p => { if (p && p[0]) own[String(p[0]).toLowerCase()] = p[1]; });
    return (text || '').split(/([A-Za-z][A-Za-z'’]*)/).map((w, i) => { if (!(i % 2)) return esc(w); const lw = w.toLowerCase().replace(/’/g, "'");
      if (STOP.has(lw)) return esc(w);
      const it = wdFind(lw), ar = own[lw] || (it ? (X && X.q ? it[9] || it[8] : it[10] || it[8]) : '') || vocLook(lw);
      return ar ? `<span class="vw" data-ar="${esc(ar)}"${it ? ` data-wid="${it[0]}"` : ''}>${esc(w)}</span>` : esc(w); }).join('');
  }
  const vcChip = (w, ar) => _T`<button type="button" class="vc" data-say="${esc(w)}" data-lang="en" title="اضغط لسماع النطق"><b>${esc(w)}</b><span>${esc(ar)}</span>${SAYSVG}</button>`;
  function vocabChips(text, max) {
    if (!VOC) return ''; const seen = new Set(); const out = [];
    for (const m of (text || '').matchAll(/[A-Za-z][A-Za-z'’]*/g)) { const w = m[0].toLowerCase().replace(/’/g, "'").replace(/'s$/, ''); if (seen.has(w) || STOP.has(w) || w.length < 3) continue; const ar = vocLook(w); if (!ar) continue; seen.add(w); out.push(vcChip(w, ar)); if (out.length >= (max || 40)) break; }
    return out.join('');
  }
  // ---------- 🔊 النطق الصوتي (Web Speech API: مجاني ويشتغل على جهاز الطالب) ----------
  const TTS = { ok: 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window, voices: [], btn: null, q: [] };
  const SAYSVG = '<svg class="si" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 9.2h3.2L12 5.3v13.4l-4.8-3.9H4z" fill="currentColor"/><path class="w1" d="M15.4 9.2a4 4 0 0 1 0 5.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path class="w2" d="M18.2 6.6a8 8 0 0 1 0 10.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  function ttsVoices() { if (!TTS.ok) return []; try { const v = speechSynthesis.getVoices(); if (v && v.length) TTS.voices = v; } catch (e) {} return TTS.voices; }
  if (TTS.ok) { ttsVoices(); try { speechSynthesis.addEventListener('voiceschanged', ttsVoices); } catch (e) {} }
  document.documentElement.classList.toggle('nosay', !TTS.ok);
  function ttsVoice(lang) {
    const vs = ttsVoices(), L = lang.slice(0, 2), pick = list => list.find(v => /google|natural|neural|premium|enhanced|siri/i.test(v.name)) || list.find(v => v.localService) || list[0];
    const exact = vs.filter(v => (v.lang || '').replace('_', '-').toLowerCase() === (lang === 'en' ? 'en-us' : 'ar-sa'));
    return pick(exact) || pick(vs.filter(v => (v.lang || '').toLowerCase().startsWith(L))) || null;
  }
  const hasAr = () => !!ttsVoice('ar');
  // نجهّز النص الإنجليزي للنطق: الكلمات الكبيرة تنقرأ ككلمات، والفراغ «blank»، والرموز الرياضية بالكلام
  function sayPrep(t) {
    t = String(t || '');
    if (!/[a-z]/.test(t) && /[A-Z]{2}/.test(t)) t = t.toLowerCase();
    return t.replace(/_{2,}|\.{4,}|…{2,}/g, ' blank ').replace(/\s:\s/g, ', ').replace(/[“”]/g, '"').replace(/⁻¹/g, ' inverse').replace(/√/g, ' root ').replace(/²/g, ' squared').replace(/³/g, ' cubed').replace(/π/g, ' pi ')
      .replace(/×/g, ' times ').replace(/÷/g, ' divided by ').replace(/≠/g, ' is not equal to ').replace(/≤/g, ' is less than or equal to ').replace(/≥/g, ' is greater than or equal to ').replace(/=/g, ' equals ').replace(/</g, ' is less than ').replace(/>/g, ' is greater than ')
      .replace(/∠/g, ' angle ').replace(/∥/g, ' is parallel to ').replace(/°/g, ' degrees').replace(/%/g, ' percent').replace(/\^/g, ' to the power ').replace(/\s+/g, ' ').trim();
  }
  function sayChunks(t) { const out = []; let cur = ''; (t.match(/[^.!?؟\n]+[.!?؟]*\s*/g) || [t]).forEach(s => { if ((cur + s).length > 190 && cur) { out.push(cur); cur = ''; } cur += s; }); if (cur.trim()) out.push(cur); return out; }
  function sayStop() { auStop(); if (!TTS.ok) return; TTS.q = []; try { speechSynthesis.cancel(); } catch (e) {} if (TTS.btn) TTS.btn.classList.remove('on'); TTS.btn = null; }
  function say(text, lang, btn) {
    if (!TTS.ok) { toast(_T('متصفحك ما يدعم النطق الصوتي')); return; }
    if (btn && TTS.btn === btn) { sayStop(); return; }   // ضغطة ثانية = إيقاف
    sayStop(); lang = lang === 'ar' ? 'ar' : 'en';
    const v = ttsVoice(lang); if (lang === 'ar' && !v) { toast(_T('ما فيه صوت عربي على جهازك. تقدر تضيفه من إعدادات اللغة والكلام في الجهاز')); return; }
    const txt = lang === 'en' ? sayPrep(text) : String(text || ''); if (!txt) return;
    TTS.q = sayChunks(txt); TTS.btn = btn || null; if (btn) btn.classList.add('on');
    const short = txt.length < 30;
    const next = () => { const s = TTS.q.shift(); if (s == null) { if (TTS.btn) TTS.btn.classList.remove('on'); TTS.btn = null; return; }
      const u = new SpeechSynthesisUtterance(s); u.lang = lang === 'en' ? 'en-US' : 'ar-SA'; if (v) u.voice = v; u.rate = lang === 'en' ? (short ? 0.82 : 0.92) : 0.95;
      u.onend = () => { if (TTS.btn === btn || !btn) next(); }; u.onerror = () => { TTS.q = []; next(); }; speechSynthesis.speak(u); };
    next();
  }
  // ---------- 🗣 v118: أصوات بشرية للقطع (طلب المالك 19 نوفمبر 2026: «الصوت في ميزة استمع للقطعة مو افضل شي ابي خيارات اكثر لاصوات انسان … نورة محمد عبدالله … والطالب يختارها») ----------
  //   كل قطعة من قطع النماذج مسجّلة بأربع أصوات (نموذج Kokoro مفتوح المصدر، انسجلت مرة وحدة على جهاز المالك): p/au/<voice>/p<N>.bin
  //   مشفّرة بمفتاح المذكرات الجديدة (auth.wbk)، و p/au/index.json = {m: {hash: 'pN'}} — hash = FNV-1a لأول 160 حرف/رقم من القطعة (أو عنوانها 't:…')
  //   الصوت يتجهّز أول ما تنعرض القطعة (auPrep)، فالضغطة تشغّله على طول (آيفون يبي التشغيل داخل الضغطة نفسها). «صوت الجهاز» = النطق القديم
  const AU_V = 1;
  const VOICES = [['noura', _T('نورة'), '👩'], ['sara', _T('سارة'), '👩'], ['mohammed', _T('محمد'), '👨'], ['abdullah', _T('عبدالله'), '👨'], ['device', _T('صوت الجهاز'), '📱']];
  const AU = { idx: null, idxP: null, el: null, btn: null, ready: null, prep: 0 };
  const auHash = t => { let h = 0x811c9dc5; for (const b of new TextEncoder().encode(t)) { h ^= b; h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); };
  const auNorm = (t, n) => String(t || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, n || 160);
  const auVoice = () => { const v = lsGet('qg_voice', 'noura'); return VOICES.some(x => x[0] === v) ? v : 'noura'; };
  const auRate = () => { const r = +lsGet('qg_vrate', 1); return r >= 0.7 && r <= 1.3 ? r : 1; };
  function auIndex() { if (AU.idx) return Promise.resolve(AU.idx); if (!AU.idxP) AU.idxP = fetch('/p/au/index.json?v=' + AU_V, { cache: 'force-cache' }).then(r => r.json()).catch(() => ({ m: {} })).then(j => (AU.idx = j)); return AU.idxP; }
  function auStop() { if (AU.el) { try { AU.el.pause(); } catch (e) {} } if (AU.btn) { AU.btn.classList.remove('on'); AU.btn = null; } }
  // يجهّز صوت القطعة المعروضة (الصوت المختار) — بدون ما يشغّله
  async function auPrep(btn) {
    const v = auVoice(), tok = ++AU.prep; if (!btn) return;
    if (v === 'device' || !auth || !auth.wbk || isFree()) { btn.dataset.au = ''; return; }
    const I = await auIndex(), id = I.m && (I.m[auHash(auNorm(btn.dataset.saySel ? ($(btn.dataset.saySel) || {}).textContent : ''))] || I.m[auHash('t:' + auNorm(btn.dataset.sayT, 80))]);
    if (!id || tok !== AU.prep) return;
    const key = v + ':' + id; if (AU.ready && AU.ready.key === key) { btn.dataset.au = '1'; return; }
    btn.dataset.au = '';   // لين يجهز الصوت الجديد: الضغطة تقرأ بصوت الجهاز
    try {
      const r = await fetch(`/p/au/${v}/${id}.bin?v=${AU_V}`, { cache: 'force-cache' }); if (!r.ok) return;
      const buf = new Uint8Array(await r.arrayBuffer()), k = await getKey2();
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, k, buf.slice(12));
      if (tok !== AU.prep) return;
      if (AU.ready) URL.revokeObjectURL(AU.ready.url);
      AU.ready = { key, url: URL.createObjectURL(new Blob([plain], { type: 'audio/mpeg' })) }; btn.dataset.au = '1';
    } catch (e) {}
  }
  // يشغّل الصوت البشري لو جاهز (داخل الضغطة) · false = نرجع لصوت الجهاز
  function auPlay(btn) {
    if (!btn || btn.dataset.au !== '1' || !AU.ready || AU.ready.key.split(':')[0] !== auVoice()) return false;
    sayStop(); auStop();
    if (!AU.el) { AU.el = new Audio(); AU.el.onended = auStop; }
    if (AU.el.src !== AU.ready.url) AU.el.src = AU.ready.url;
    AU.el.playbackRate = auRate(); AU.btn = btn; btn.classList.add('on');
    const p = AU.el.play(); if (p && p.catch) p.catch(() => { auStop(); }); return true;
  }
  // اختيار الصوت والسرعة (قائمة صغيرة جنب «استمع للقطعة»)
  function auPick(anchor) {
    document.querySelectorAll('.vpick').forEach(x => x.remove());
    const m = document.createElement('div'); m.className = 'vpick'; m.setAttribute('role', 'menu');
    const v = auVoice(), r = auRate();
    m.innerHTML = `<b>${_T('اختر الصوت')}</b>${VOICES.map(([id, n, ic]) => `<button type="button" role="menuitemradio" aria-checked="${id === v}" class="${id === v ? 'on' : ''}" data-v="${id}"><span aria-hidden="true">${ic}</span>${n}</button>`).join('')}
      <b>${_T('السرعة')}</b><div class="vrates">${[0.8, 1, 1.2].map(x => `<button type="button" class="${x === r ? 'on' : ''}" data-r="${x}"><bdi dir="ltr">${x}×</bdi></button>`).join('')}</div>`;
    anchor.parentNode.appendChild(m);
    const close = () => { m.remove(); document.removeEventListener('click', out, true); }, out = e => { if (!m.contains(e.target) && e.target !== anchor) close(); };
    setTimeout(() => document.addEventListener('click', out, true), 0);
    m.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { lsSet('qg_voice', b.dataset.v); auStop(); close(); auPaint(); });
    m.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { lsSet('qg_vrate', +b.dataset.r); if (AU.el) AU.el.playbackRate = auRate(); close(); auPaint(); });
  }
  // يرسم اسم الصوت على زر الاختيار ويجهّز القطعة المعروضة
  function auPaint() { const c = $('#vch'), b = $('#pass .sayb'); if (c) { const x = VOICES.find(y => y[0] === auVoice()); c.innerHTML = `<span aria-hidden="true">🗣</span> ${x[1]}${auRate() !== 1 ? ` <bdi dir="ltr">${auRate()}×</bdi>` : ''} <span aria-hidden="true">▾</span>`; } if (b) auPrep(b); }
  window.addEventListener('hashchange', auStop);
  // زر نطق: data-say = النص، data-lang = en/ar، أو data-say-sel = عنصر نقرأ نصه (مثل القطعة)
  const sayBtn = (text, lang, label, cls) => `<button type="button" class="${label ? 'sayb' : 'say'} ${cls || ''}" data-say="${esc(text)}" data-lang="${lang || 'en'}" title="${lang === 'ar' ? _T('استمع للترجمة') : _T('استمع للنطق')}" aria-label="${label || (lang === 'ar' ? _T('استمع للترجمة') : _T('استمع للنطق'))}">${SAYSVG}${label ? `<span>${label}</span>` : ''}</button>`;
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-say],[data-say-sel]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    if (b.dataset.saySel && AU.btn === b) { auStop(); return; }   // 🗣 ضغطة ثانية = إيقاف الصوت البشري
    if (b.dataset.saySel && auPlay(b)) return;   // 🗣 v118: القطعة بالصوت البشري اللي اختاره (لو جاهز)، وإلا صوت الجهاز
    const el = b.dataset.saySel ? document.querySelector(b.dataset.saySel) : null;
    say(el ? el.textContent : b.dataset.say, b.dataset.lang, b);
  }, true);
  window.addEventListener('hashchange', sayStop);
  let vtip = null;
  function bindWords() {
    if (bindWords.done) return; bindWords.done = true;
    document.addEventListener('click', e => {
      const ad = e.target.closest('.vtadd'); if (ad) { wdAddTap(ad); return; }   // 📚 «أضف لكلماتي»
      if (e.target.closest('.vtip')) return;
      const w = e.target.closest('.vw'); if (!vtip) { vtip = document.createElement('div'); vtip.className = 'vtip'; document.body.appendChild(vtip); }
      document.querySelectorAll('.vw.hl').forEach(x => x.classList.remove('hl'));
      if (!w) { vtip.classList.remove('on'); return; }
      vtip.innerHTML = `<b class="ltr">${esc(w.textContent)}${sayBtn(w.textContent, 'en', '', 'sm inv')}</b><span>${esc(w.dataset.ar)}</span>${wdTipAdd(w.dataset.wid)}`; vtip.classList.add('on'); w.classList.add('hl');
      const r = w.getBoundingClientRect(); const tw = Math.min(260, window.innerWidth - 16); vtip.style.width = tw + 'px';
      vtip.style.left = Math.max(8, Math.min(window.innerWidth - tw - 8, r.left + r.width / 2 - tw / 2)) + 'px';
      const th = vtip.offsetHeight || 60; vtip.style.top = (r.top + window.scrollY - th - 8 > window.scrollY ? r.top + window.scrollY - th - 8 : r.bottom + window.scrollY + 8) + 'px';
    });
  }
  // ---------- 🔎 ابحث عن سؤال: الطالب يكتب السؤال أو يصوّره ونقول له وين يلقاه في الدورة ----------
  // 🔎 محرك البحث عن سؤال (نفس الكود ينحط في app.js): TF-IDF + تطابق الأرقام، بالإنجليزي أو العربي
  const FD_STOP = new Set('the of a an is are to in on and or if find what which following value then that its it be by for with from as at this these those than how many much will was were has have had does do not shape figure above below given evaluate calculate determine choose word option options answer question best correct each one'.split(' '));
  const FD_STOP_AR = new Set('من في على الى عن مع ثم او هو هي ما ماذا كم اي اذا التي الذي الذين هذا هذه ذلك تلك كان كانت قيمه اوجد احسب العدد عدد فان لكل كل بين عند'.split(' '));   // i18n:skip
  function fdNorm(s) {
    return String(s || '').normalize('NFKC').toLowerCase().replace(/[−–—]/g, '-').replace(/×/g, '*').replace(/÷/g, '/')
      .replace(/[ً-ٰٟـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');   // i18n:skip
  }
  const FD_SYN = { chance: 'probability', likelihood: 'probability', withdrawn: 'draw', drawn: 'draw', picked: 'draw', chosen: 'draw', selected: 'draw', select: 'draw', pick: 'draw', choose: 'draw', percentage: 'percent', mean: 'average', avg: 'average', total: 'sum', kilometer: 'km', kilometre: 'km', hr: 'hour', hrs: 'hour', min: 'minute', sec: 'second', marble: 'ball', equivalent: 'equal', equation: 'equation' };
  function fdToks(s) {
    const t = fdNorm(s), en = [], ar = [], nu = [];
    for (const m of t.matchAll(/[a-z]{2,}|\d+(?:\.\d+)?|[ء-ي]{2,}/g)) {
      const w = m[0];
      if (/^\d/.test(w)) nu.push(w.replace(/\.0+$/, ''));
      else if (/^[a-z]/.test(w)) { if (!FD_STOP.has(w)) { const st = w.length < 5 || /ss$/.test(w) ? w : /ies$/.test(w) ? w.slice(0, -3) + 'y' : /(sh|ch|x|z)es$/.test(w) ? w.slice(0, -2) : w.replace(/s$/, ''); en.push(FD_SYN[st] || FD_SYN[w] || st); } }
      else { let a = w.replace(/^(و|ف|ب|ل|ك)?ال/, ''); if (a.length >= 2 && !FD_STOP_AR.has(w) && !FD_STOP_AR.has(a)) ar.push(a); }
    }
    for (const m of t.matchAll(/(?:^|[^a-z])([a-z])(?=[^a-z]|$)/g)) en.push('_' + m[1]);   // متغيّرات حرف واحد (x، m) بوزن قليل عبر IDF
    return { en, ar, nu };
  }
  const fdSh = s => { const w = fdNorm(s).match(/[a-z0-9\u0621-\u064A]+/g) || [], g = new Set(); for (let i = 0; i + 3 <= w.length; i++) g.add(w[i] + ' ' + w[i + 1] + ' ' + w[i + 2]); return g; };   // كل 3 كلمات متتالية
  const fdTri = s => { const t = ' ' + fdNorm(s).replace(/\s+/g, ' ').replace(/[^a-z0-9\u0621-\u064A+\-*/=<>√∠∥%.: ]/g, '') + ' ', g = new Set(); for (let i = 0; i + 3 <= t.length; i++) g.add(t.slice(i, i + 3)); return g; };
  function fdBuild(entries) {   // entries: [kind, set, idx, text, opts, arabic, group, tests]
    const docs = entries.map(e => { const a = fdToks(e[3] + ' ' + e[4].join(' ')), b = fdToks(e[5]); return { en: a.en, ar: b.ar, nu: a.nu.concat(b.nu.length && !a.nu.length ? b.nu : []) }; });
    const df = new Map(), N = docs.length; docs.forEach(d => new Set(d.en.concat(d.ar)).forEach(w => df.set(w, (df.get(w) || 0) + 1)));
    const idf = w => Math.log((N + 1) / ((df.get(w) || 0) + 1)) + 1;
    const vec = tl => { const c = new Map(); tl.forEach(w => c.set(w, (c.get(w) || 0) + 1)); const v = new Map(); let z = 0; c.forEach((n, w) => { const x = (1 + Math.log(n)) * idf(w); v.set(w, x); z += x * x; }); z = Math.sqrt(z) || 1; v.forEach((x, w) => v.set(w, x / z)); return v; };
    const cnt = a => { const c = new Map(); a.forEach(x => c.set(x, (c.get(x) || 0) + 1)); return c; };
    // بحث بالكلمات (BM25) للكلام البسيط: كل كلمة لها وزن حسب ندرتها، والسؤال اللي فيه كل الكلمات يتقدّم
    const kdf = new Map(); let tot = 0;
    const K = entries.map(e => {   // نص السؤال وعنوان القطعة أهم من الخيارات
      const tf = new Map(), add = (str, wt) => { const t = fdToks(str); t.en.filter(w => w[0] !== '_').concat(t.ar, t.nu).forEach(w => tf.set(w, (tf.get(w) || 0) + wt)); };
      add(e[3], 2); add(e[4].join(' '), 1); add(e[5], 1); if (e[6]) add(e[6], 3);
      let len = 0; tf.forEach((n, w) => { kdf.set(w, (kdf.get(w) || 0) + 1); len += n; }); tot += len; return { tf, len };
    });
    const kidf = w => Math.log(1 + (N - (kdf.get(w) || 0) + 0.5) / ((kdf.get(w) || 0) + 0.5));
    return { entries, idf, vec, cnt, kidf, K, avg: tot / (N || 1), D: docs.map((d, i) => ({ en: vec(d.en), ar: vec(d.ar), nu: cnt(d.nu), nn: d.nu.length, tg: fdTri(entries[i][3] + ' ' + entries[i][4].join(' ')), sh: fdSh(entries[i][3] + ' ' + entries[i][4].join(' ')) })) };
  }
  function fdSearch(ix, text, kind, k) {
    const q = fdToks(text), qe = ix.vec(q.en), qa = ix.vec(q.ar), qn = ix.cnt(q.nu), qt = fdTri(text), qs = fdSh(text);
    const qu = [...new Set(q.en.filter(w => w[0] !== '_'))], qw = qu.reduce((a, w) => a + ix.idf(w), 0);   // وزن كلمات الطالب النادرة
    const cos = (a, b) => { let s = 0; if (a.size > b.size) [a, b] = [b, a]; a.forEach((x, w) => { const y = b.get(w); if (y) s += x * y; }); return s; };
    const jac = (a, b) => { let i = 0, u = 0; const ks = new Set([...a.keys(), ...b.keys()]); ks.forEach(w => { const x = a.get(w) || 0, y = b.get(w) || 0; i += Math.min(x, y); u += Math.max(x, y); }); return u ? i / u : 0; };
    const out = [];
    ix.entries.forEach((e, i) => {
      if (kind && (kind === 'q' ? e[0] !== 'q' : e[0] === 'q')) return;
      const d = ix.D[i]; let c = Math.max(q.en.length ? cos(qe, d.en) : 0, q.ar.length ? cos(qa, d.ar) : 0);
      if (kind === 'v' && qw >= 9 && qu.length <= 6 && qu.some(w => ix.idf(w) >= 6)) { let hw = 0; qu.forEach(w => { if (d.en.has(w)) hw += ix.idf(w); }); c = Math.max(c, 0.92 * hw / qw); }   // سؤال قصير (مثل CAR : POLLUTION) كل كلماته موجودة
      const nj = q.nu.length && d.nn ? jac(qn, d.nu) : 0;
      let inter = 0; if (qt.size && d.tg.size) qt.forEach(g => { if (d.tg.has(g)) inter++; });
      let hit = 0; if (qs.size >= 6) qs.forEach(g => { if (d.sh.has(g)) hit++; });
      const cov = qs.size >= 6 ? hit / qs.size : 0;   // كم من جمل الطالب موجودة حرفياً (لو نسخ السؤال بدون خيارات أو جزء من قطعة)
      const tri = Math.max(qt.size && d.tg.size ? 2 * inter / (qt.size + d.tg.size) : 0, 0.9 * cov);   // تشابه حرفي — يفرّق بين الأسئلة المتشابهة جداً
      let sc = c + 0.5 * nj + 0.5 * tri; if (e[0] === 'p') sc = Math.max(sc, 1.7 * cov);   // القطعة طويلة: يكفي إن الجزء المنسوخ موجود فيها
      out.push({ i, s: sc, c, nj, tri });
    });
    out.sort((a, b) => b.s - a.s);
    return out.slice(0, k || 5);
  }
  function fdKeyword(ix, text, kind, k) {   // أسئلة فيها كلام الطالب (لو كتب كلمات بسيطة)
    const q = fdToks(text), terms = [...new Set(q.en.filter(w => w[0] !== '_').concat(q.ar, q.nu))];
    if (!terms.length) return [];
    const need = terms.length <= 3 ? 1 : Math.ceil(terms.length * 0.5), out = [];
    ix.entries.forEach((e, i) => {
      if (kind && (kind === 'q' ? e[0] !== 'q' : e[0] === 'q')) return;
      const D = ix.K[i]; let sc = 0, m = 0;
      terms.forEach(w => { const f = D.tf.get(w); if (!f) return; m++; sc += ix.kidf(w) * f * 2.2 / (f + 1.2 * (0.25 + 0.75 * D.len / ix.avg)); });
      if (m < need) return;
      out.push({ i, s: sc * Math.pow(m / terms.length, 2), m });
    });
    out.sort((a, b) => b.s - a.s || ix.K[a.i].len - ix.K[b.i].len);
    return out.slice(0, k || 30);
  }
  // ---------- 🆓 بحث الزوار: الفهرس فيه بصمات الكلمات (hash) بدل نص الأسئلة ----------
  // كل مدخل: [النوع، القسم، رقم السؤال، الاختبارات، كلمات السؤال، كلمات الخيارات، كلمات الترجمة، أرقام السؤال، أرقام الخيارات، أرقام الترجمة، عنوان القطعة، أزواج الكلمات]
  // أزواج الكلمات المتتالية مبصومة بملح خاص بكل سؤال (رقمه) → تحافظ على دقة البحث بدون ما تكشف النص
  const fdFnv = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h; };
  const fdH = w => (w[0] === '_' ? '_' : '') + fdFnv(w).toString(36);
  const fdH2 = (salt, g) => (fdFnv(salt + g) >>> 8).toString(36);
  const fdWords = s => fdNorm(s).match(/[a-z0-9ء-ي]+/g) || [];
  const fdPairs = s => { const w = fdWords(s), o = []; for (let i = 0; i + 2 <= w.length; i++) o.push(w[i] + ' ' + w[i + 1]); return [...new Set(o)]; };
  function fdPubEntry(e, i) {   // من مدخل الفهرس الكامل (للبناء فقط)
    const q = fdToks(e[3]), o = fdToks(e[4].join(' ')), a = fdToks(e[5]), g = e[6] ? fdToks(e[6]) : { en: [], ar: [], nu: [] }, salt = i.toString(36) + '|';
    return [e[0], e[1], e[2], e[7], q.en.map(fdH), o.en.map(fdH), a.ar.map(fdH), q.nu.map(fdH), o.nu.map(fdH), a.nu.map(fdH),
      g.en.filter(w => w[0] !== '_').concat(g.ar, g.nu).map(fdH), [...new Set(fdPairs(e[3] + ' ' + e[4].join(' ')).map(x => fdH2(salt, x)))]];
  }
  function fdPubBuild(P) {
    const N = P.length, df = new Map();
    const docs = P.map(p => { const nu = p[7].concat(p[8]); return { en: p[4].concat(p[5]), ar: p[6], nu: nu.length ? nu : p[9] }; });
    docs.forEach(d => new Set(d.en.concat(d.ar)).forEach(w => df.set(w, (df.get(w) || 0) + 1)));
    const idf = w => Math.log((N + 1) / ((df.get(w) || 0) + 1)) + 1;
    const vec = tl => { const c = new Map(); tl.forEach(w => c.set(w, (c.get(w) || 0) + 1)); const v = new Map(); let z = 0; c.forEach((n, w) => { const x = (1 + Math.log(n)) * idf(w); v.set(w, x); z += x * x; }); z = Math.sqrt(z) || 1; v.forEach((x, w) => v.set(w, x / z)); return v; };
    const cnt = a => { const c = new Map(); a.forEach(x => c.set(x, (c.get(x) || 0) + 1)); return c; };
    const kdf = new Map(); let tot = 0;
    const K = P.map(p => {   // نفس أوزان البحث بالكلمات: نص السؤال 2، الخيارات 1، الترجمة 1، عنوان القطعة 3
      const tf = new Map(), add = (l, wt) => l.forEach(w => { if (w[0] !== '_') tf.set(w, (tf.get(w) || 0) + wt); });
      add(p[4], 2); add(p[7], 2); add(p[5], 1); add(p[8], 1); add(p[6], 1); add(p[9], 1); add(p[10], 3);
      let len = 0; tf.forEach((n, w) => { kdf.set(w, (kdf.get(w) || 0) + 1); len += n; }); tot += len; return { tf, len };
    });
    const kidf = w => Math.log(1 + (N - (kdf.get(w) || 0) + 0.5) / ((kdf.get(w) || 0) + 0.5));
    return { P, idf, vec, cnt, kidf, K, avg: tot / (N || 1), D: docs.map((d, i) => ({ en: vec(d.en), ar: vec(d.ar), nu: cnt(d.nu), nn: d.nu.length, bg: new Set(P[i][11]) })) };
  }
  function fdPubSearch(ix, text, kind, k) {
    const t = fdToks(text), q = { en: t.en.map(fdH), ar: t.ar.map(fdH), nu: t.nu.map(fdH) };
    const qe = ix.vec(q.en), qa = ix.vec(q.ar), qn = ix.cnt(q.nu), qp = fdPairs(text);
    const qu = [...new Set(q.en.filter(w => w[0] !== '_'))], qw = qu.reduce((a, w) => a + ix.idf(w), 0);
    const cos = (a, b) => { let s = 0; if (a.size > b.size) [a, b] = [b, a]; a.forEach((x, w) => { const y = b.get(w); if (y) s += x * y; }); return s; };
    const jac = (a, b) => { let i = 0, u = 0; const ks = new Set([...a.keys(), ...b.keys()]); ks.forEach(w => { const x = a.get(w) || 0, y = b.get(w) || 0; i += Math.min(x, y); u += Math.max(x, y); }); return u ? i / u : 0; };
    const out = [];
    ix.P.forEach((p, i) => {
      if (kind && (kind === 'q' ? p[0] !== 'q' : p[0] === 'q')) return;
      const d = ix.D[i]; let c = Math.max(q.en.length ? cos(qe, d.en) : 0, q.ar.length ? cos(qa, d.ar) : 0);
      if (kind === 'v' && qw >= 9 && qu.length <= 6 && qu.some(w => ix.idf(w) >= 6)) { let hw = 0; qu.forEach(w => { if (d.en.has(w)) hw += ix.idf(w); }); c = Math.max(c, 0.92 * hw / qw); }
      out.push({ i, c, nj: q.nu.length && d.nn ? jac(qn, d.nu) : 0 });
    });
    out.forEach(r => r.s = r.c + 0.5 * r.nj);
    out.sort((a, b) => b.s - a.s);
    const top = out.slice(0, 300);   // أزواج الكلمات تنحسب لأقرب 300 فقط (أسرع)
    top.forEach(r => {
      const B = ix.D[r.i].bg, salt = r.i.toString(36) + '|'; let inter = 0; qp.forEach(g => { if (B.has(fdH2(salt, g))) inter++; });
      const dice = qp.length && B.size ? 2 * inter / (qp.length + B.size) : 0, cov = qp.length >= 6 ? inter / qp.length : 0;
      r.s = r.c + 0.5 * r.nj + 0.5 * Math.max(dice, 0.9 * cov); if (ix.P[r.i][0] === 'p') r.s = Math.max(r.s, 1.7 * cov);
    });
    top.sort((a, b) => b.s - a.s);
    return top.slice(0, k || 5);
  }
  function fdPubKeyword(ix, text, kind, k) {
    const q = fdToks(text), terms = [...new Set(q.en.filter(w => w[0] !== '_').concat(q.ar, q.nu).map(fdH))];
    if (!terms.length) return [];
    const need = terms.length <= 3 ? 1 : Math.ceil(terms.length * 0.5), out = [];
    ix.P.forEach((p, i) => {
      if (kind && (kind === 'q' ? p[0] !== 'q' : p[0] === 'q')) return;
      const D = ix.K[i]; let sc = 0, m = 0;
      terms.forEach(w => { const f = D.tf.get(w); if (!f) return; m++; sc += ix.kidf(w) * f * 2.2 / (f + 1.2 * (0.25 + 0.75 * D.len / ix.avg)); });
      if (m < need) return;
      out.push({ i, s: sc * Math.pow(m / terms.length, 2), m });
    });
    out.sort((a, b) => b.s - a.s || ix.K[a.i].len - ix.K[b.i].len);
    return out.slice(0, k || 30);
  }
  const FIND_V = 1, FD_HI = 1.12, FD_MID = 0.85, FDP_HI = 1.0, FDP_MID = 0.75, WA_NUM = '966508003683';   // FDP: حدود بحث الزوار (معايرة على نفس الأسئلة)
  let FD = null, fdOcr = null;
  async function fdLoad() {
    if (FD) return FD;
    const gz = typeof DecompressionStream === 'function';   // المتصفحات القديمة تاخذ نسخة بدون ضغط
    const r = await fetch('/p/data/' + (gz ? 'find' : 'find0') + '.bin?v=' + FIND_V); if (!r.ok) throw new Error('data ' + r.status);
    const buf = new Uint8Array(await r.arrayBuffer()), key = await getKey();
    let plain; try { plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, key, buf.slice(12)); } catch (e) { logout(); throw new Error('bad key'); }
    const txt = gz ? await new Response(new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'))).text() : new TextDecoder().decode(plain);
    FD = fdBuild(JSON.parse(txt).e); return FD;
  }
  // 📷 قراءة الصورة داخل المتصفح (Tesseract) — الصورة ما تطلع من جهاز الطالب
  const fdCanOcr = () => typeof Worker !== 'undefined' && typeof WebAssembly === 'object' && typeof DecompressionStream === 'function';
  function fdOcrRun(buf) {
    if (!fdOcr) { const w = new Worker('/p/ocr/ocr-worker.js?v=1'); fdOcr = { w, n: 0, wait: {} }; w.onmessage = e => { const c = fdOcr.wait[e.data.id]; if (!c) return; delete fdOcr.wait[e.data.id]; e.data.error ? c[1](new Error(e.data.error)) : c[0](e.data.text); }; w.onerror = () => { Object.values(fdOcr.wait).forEach(c => c[1](new Error('ocr'))); fdOcr = null; }; }
    return new Promise((res, rej) => { const id = ++fdOcr.n; fdOcr.wait[id] = [res, rej]; fdOcr.w.postMessage({ id, buf, model: 'eng-fast' }, [buf]); });
  }
  async function fdPrep(file) {   // نوحّد المقاس (عرض 1000–2000) ونخليها PNG بخلفية بيضاء
    const bmp = await createImageBitmap(file); const w = bmp.width, h = bmp.height, sc = w < 1000 ? 1000 / w : w > 2000 ? 2000 / w : 1;
    const c = document.createElement('canvas'); c.width = Math.round(w * sc); c.height = Math.round(h * sc);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/png')); return blob.arrayBuffer();
  }
  const fdLoc = e => {   // مواقع السؤال: القسم/النموذج + الاختبارات المحاكية
    const L = [];
    if (e[1]) L.push(e[0] === 'p' ? _T`القطعة في ${SET_NAME(e[1])}${e[6] ? ' · ' + esc(e[6]) : ''}` : _T`${e[0] === 'q' ? _T('الكمي') : _T('اللفظي')} · ${SET_NAME(e[1])} · سؤال ${e[2] + 1}${e[6] ? _T(' · قطعة ') + `<bdi dir="ltr">${esc(e[6])}</bdi>` : ''}`);
    e[7].slice(0, 3).forEach(t => L.push(_T`الاختبار المحاكي ${t[0]} · القسم ${t[1]} · سؤال ${t[2]}`));
    if (e[7].length > 3) L.push(_T`+ ${e[7].length - 3} اختبارات محاكية ثانية`);
    return L.map((t, i) => `<span class="fd-loc${i ? '' : ' main'}">${t}</span>`).join('');
  };
  function fdPreview(e) {
    if (e[0] === 'p') return `<div class="fd-pv ltr"><p class="fd-pt">${esc(e[3].slice(0, 420))}${e[3].length > 420 ? '…' : ''}</p></div>`;
    const opts = e[4].length ? `<ol class="fd-o">${e[4].map((o, j) => `<li><span class="L">${LETTERS[j]}</span><span>${e[0] === 'q' ? mx(o) : esc(o)}</span></li>`).join('')}</ol>` : '';
    return `<div class="fd-pv ltr" data-img="${e[0] === 'q' && e[1] ? e[1] + ':' + e[2] : ''}"><p>${e[0] === 'q' ? mx(e[3]) : esc(e[3])}</p>${opts}</div>`;
  }
  const fdOpen = e => e[1] ? _T`<a class="btn" href="#${e[1]}@${e[2]}">افتح السؤال</a>` : '';
  const fdQn = n => EN ? enN(n, 'question', 'questions') : n === 1 ? 'سؤال واحد' : n === 2 ? 'سؤالين' : n <= 10 ? n + ' أسئلة' : n + ' سؤالاً';   // i18n:skip
  const fdTests = n => EN ? (n === 1 ? 'a mock test' : n + ' mock tests') : n === 1 ? 'اختبار محاكي' : n === 2 ? 'اختبارين محاكيين' : n <= 10 ? n + ' اختبارات محاكية' : n + ' اختباراً محاكياً';   // i18n:skip
  function fdItem(e, exact) {   // سطر مختصر في قائمة «أسئلة مشابهة»: الموقع + بداية السؤال + الخيارات، ويفتح السؤال بضغطة
    const main = e[0] === 'p' ? _T`القطعة في ${SET_NAME(e[1])}` : _T`${e[0] === 'q' ? _T('الكمي') : _T('اللفظي')} · ${SET_NAME(e[1])} · سؤال ${e[2] + 1}`;
    const head = `<span class="fd-it-h"><span class="fd-loc${e[1] ? ' main' : ''}">${e[1] ? main : _T('الاختبار المحاكي ') + (e[7][0] || [])[0]}</span>${e[7].length && e[1] ? _T`<small>وفي ${fdTests(e[7].length)}</small>` : ''}${e[6] ? `<small class="ltr">${esc(e[6])}</small>` : ''}${exact ? _T('<span class="fd-ex">✓ مطابق لكلامك</span>') : ''}</span>`;
    const txt = e[0] === 'p' ? esc(e[3].slice(0, 220)) : e[0] === 'q' ? mx(e[3]) : esc(e[3]);
    const body = `${head}<span class="fd-it-q ltr">${txt}</span>${e[4].length ? `<span class="fd-it-o ltr">${e[4].map((o, j) => `<b>${LETTERS[j]}</b> ${e[0] === 'q' ? mx(o) : esc(o)}`).join('<i>·</i>')}</span>` : ''}`;
    return e[1] ? `<a class="fd-it" href="#${e[1]}@${e[2]}">${body}</a>` : `<div class="fd-it">${body}</div>`;
  }
  // 🆓 بحث الزائر: نقوله إذا السؤال في الدورة ووين، بدون نص السؤال ولا حله (الفهرس فيه بصمات الكلمات فقط)
  let FDP = null;
  async function fdLoadPub() {
    if (FDP) return FDP;
    const gz = typeof DecompressionStream === 'function';
    const r = await fetch('/p/data/free/' + (gz ? 'findp' : 'findp0') + '.bin?v=' + FIND_V); if (!r.ok) throw new Error('data ' + r.status);
    const buf = new Uint8Array(await r.arrayBuffer()), key = await getKey();
    let plain; try { plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, key, buf.slice(12)); } catch (e) { logout(); throw new Error('bad key'); }
    const txt = gz ? await new Response(new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'))).text() : new TextDecoder().decode(plain);
    FDP = fdPubBuild(JSON.parse(txt).e); return FDP;
  }
  const fdIsFreeP = p => p[1] === 'q1' || p[1] === 'v1';
  const fdMainP = p => p[1] ? (p[0] === 'p' ? _T`القطعة في ${SET_NAME(p[1])}` : _T`${p[0] === 'q' ? _T('الكمي') : _T('اللفظي')} · ${SET_NAME(p[1])} · سؤال ${p[2] + 1}`) : _T`الاختبار المحاكي ${(p[3][0] || [])[0]} · القسم ${(p[3][0] || [])[1]} · سؤال ${(p[3][0] || [])[2]}`;
  const fdLocP = p => {
    const L = []; if (p[1]) L.push(fdMainP(p));
    p[3].slice(0, 3).forEach(t => L.push(_T`الاختبار المحاكي ${t[0]} · القسم ${t[1]} · سؤال ${t[2]}`));
    if (p[3].length > 3) L.push(_T`+ ${p[3].length - 3} اختبارات محاكية ثانية`);
    return L.map((t, i) => `<span class="fd-loc${i ? '' : ' main'}">${t}</span>`).join('');
  };
  const fdActP = p => fdIsFreeP(p) ? _T`<a class="btn" href="#${p[1]}@${p[2]}">افتح السؤال (مجاني)</a>` : p[3].some(t => t[0] === 1) ? _T`<a class="btn" href="/test/">افتح الاختبار المحاكي 1 (مجاني)</a>` : _T`<button type="button" class="btn gold" data-sub>🔒 اشترك عشان تحله وتشوف الشرح</button>`;
  function fdItemP(p, exact) {
    const free = fdIsFreeP(p);
    const body = `<span class="fd-it-h"><span class="fd-loc main">${fdMainP(p)}</span>${p[3].length && p[1] ? _T`<small>وفي ${fdTests(p[3].length)}</small>` : ''}${exact ? _T('<span class="fd-ex">✓ مطابق لكلامك</span>') : ''}<span class="fd-lk${free ? ' fr' : ''}">${free ? _T('مجاني') : _T('🔒 للمشتركين')}</span></span>`;
    return free ? `<a class="fd-it" href="#${p[1]}@${p[2]}">${body}</a>` : `<button type="button" class="fd-it" data-sub>${body}</button>`;
  }
  async function fdRunPub(R, q, kind, full, img) {
    let ix; try { ix = await fdLoadPub(); } catch (e) { R.innerHTML = _T`<div class="fd-res tip"><p>تعذّر تحميل البحث. تأكد من الإنترنت وحاول مرة ثانية.</p></div>`; return; }
    if (!$('#fdr')) return;
    const res = fdPubSearch(ix, q, kind, 6), top = res[0], E = ix.P, p = top && E[top.i], sc = top ? top.s : 0;
    const lock = _T`<p class="fd-lkn">🔒 نص السؤال وحله وشرحه للمشتركين في الدورة.</p>`;
    if (window.QGT) QGT.ev('find', full && p && sc >= FDP_HI ? 'لقاه في الدورة' : full && p && sc >= FDP_MID ? 'لقى سؤال قريب' : full ? 'ما لقاه في الدورة' : 'بحث بكلمات', img ? 1 : 0);
    if (full && p && sc >= FDP_HI) {
      const same = res.slice(1).filter(r => r.s >= FDP_HI && sc - r.s < 0.03).map(r => E[r.i]);   // نفس السؤال في مكان ثاني
      R.innerHTML = _T`<div class="fd-res ok"><div class="fd-h"><span class="ic">✓</span><div><b>السؤال موجود في الدورة</b><small>تلقاه هنا:</small></div></div>
        <div class="fd-locs">${fdLocP(p)}${same.map(fdLocP).join('')}</div>${fdIsFreeP(p) ? '' : lock}<div class="fd-acts">${fdActP(p)}</div></div>`;
    } else if (full && p && sc >= FDP_MID) {
      R.innerHTML = _T`<div class="fd-res mid"><div class="fd-h"><span class="ic">🔎</span><div><b>لقينا سؤال قريب جداً</b><small>يمكن يكون نفسه بأرقام أو خيارات ثانية:</small></div></div>
        <div class="fd-locs">${fdLocP(p)}</div>${fdIsFreeP(p) ? '' : lock}<div class="fd-acts">${fdActP(p)}</div>${fsRepBox(_T('تبي نتأكد لك؟ بلّغنا عنه:'), 0, 1)}</div>`;
    } else if (full) {
      const near = res.filter(r => r.s >= 0.5).map(r => E[r.i]).slice(0, 5);
      R.innerHTML = _T`<div class="fd-res no"><div class="fd-h"><span class="ic">✕</span><div><b>ما لقينا هذا السؤال في الدورة</b><small>بلّغ عنه عشان نراجعه.</small></div></div>
        ${fsRepBox('')}${near.length ? _T`<div class="fd-near"><h4>أسئلة قريبة منه في الدورة</h4><div class="fd-list">${near.map(x => fdItemP(x)).join('')}</div></div>` : ''}</div>`;
    } else {
      const seen = new Set(), list = [], exact = new Set(res.filter(r => r.s >= FDP_HI).map(r => r.i));
      res.filter(r => r.s >= FDP_MID).concat(fdPubKeyword(ix, q, kind, 40)).forEach(r => { if (!seen.has(r.i)) { seen.add(r.i); list.push(r.i); } });
      let shown = 10; const show = () => { const box = $('#fdl'); if (!box) return; box.innerHTML = list.slice(0, shown).map(i => fdItemP(E[i], exact.has(i))).join(''); bindSub(box); const mb = $('#fdmore'); if (mb) mb.hidden = shown >= list.length; };
      R.innerHTML = list.length ? _T`<div class="fd-res sim"><div class="fd-h"><span class="ic">🔎</span><div><b>أسئلة في الدورة فيها كلامك</b><small>لقينا ${list.length >= 40 ? _T('أكثر من 40 سؤالاً') : fdQn(list.length)}${list.length > 10 ? _T('، هذي أقربها') : ''}. نص الأسئلة وحلها للمشتركين، وهنا تشوف وين تلقاها.</small></div></div>
          <div class="fd-list" id="fdl"></div><button type="button" class="btn ghost fd-more" id="fdmore">عرض أسئلة أكثر</button>
          ${fsRepBox(_T('ما لقيت سؤالك؟ اكتبه كامل أو صوّره، أو بلّغنا عنه:'), 1)}</div>`
        : _T`<div class="fd-res no"><div class="fd-h"><span class="ic">✕</span><div><b>ما لقينا أسئلة فيها هالكلام</b><small>جرّب كلمات ثانية، أو اكتب السؤال كامل، أو بلّغ عنه.</small></div></div>${fsRepBox('', 1)}</div>`;
      show(); const mb = $('#fdmore'); if (mb) mb.onclick = () => { shown += 10; show(); };
    }
    bindSub(R); fsRep(R, { text: q });
    R.scrollIntoView({ behavior: RM() ? 'auto' : 'smooth', block: 'nearest' });
  }
  // ---------- 🔎 البحث الذكي على الخادم: يقارن سؤالك بكل أسئلة الدورة (والصورة تنقرى هناك) ----------
  // يقول وين السؤال بالضبط، أو إنه نفسه بصياغة/ترتيب/خيارات/أرقام مختلفة، أو سؤال جديد. لو الخادم ما رد نرجع للبحث المحلي.
  const FS = {
    exact: ['ok', '✓', _T('السؤال موجود في الدورة بالضبط'), _T('تلقاه هنا:')],
    reorder: ['ok', '✓', _T('السؤال موجود في الدورة'), _T('نفس السؤال، بس ترتيب الخيارات مختلف. تلقاه هنا:')],
    wording: ['ok', '✓', _T('السؤال موجود في الدورة'), _T('نفس الأرقام والخيارات بصياغة مختلفة شوي. تلقاه هنا:')],
    opts_same: ['mid', '≈', _T('نفس السؤال بخيارات مختلفة'), _T('والإجابة الصحيحة موجودة بين خياراتك. تلقاه هنا:')],
    opts_diff: ['mid', '≈', _T('نفس السؤال، بس الخيارات مختلفة'), _T('وإجابة سؤال الدورة مو من خياراتك، فتأكد من الخيارات. تلقاه هنا:')],
    numbers: ['mid', '≈', _T('نفس فكرة السؤال بأرقام مختلفة'), _T('نفس طريقة الحل، بس الإجابة غالباً غير. تلقاه هنا:')],
    new: ['no', '✕', _T('سؤال جديد، ما هو موجود في الدورة'), _T('بلّغ عنه عشان نراجعه.')] };
  const FS_EV = { exact: 'لقاه في الدورة', reorder: 'لقاه في الدورة', wording: 'لقاه في الدورة', opts_same: 'لقى سؤال قريب', opts_diff: 'لقى سؤال قريب', numbers: 'لقى سؤال قريب', new: 'ما لقاه في الدورة' };   // i18n:skip (إحصائيات المالك بالعربي)
  const fsLoc = r => { let m = String(r).match(/^([qv])(\d+):(\d+)$/); if (m) return { set: m[1] + m[2], i: +m[3], t: _T`${m[1] === 'q' ? _T('الكمي') : _T('اللفظي')} · ${SET_NAME(m[1] + m[2])} · سؤال ${+m[3] + 1}` };
    m = String(r).match(/^t(\d+):(\d+):(\d+)$/); return m ? { test: +m[1], t: _T`الاختبار المحاكي ${m[1]} · القسم ${m[2]} · سؤال ${+m[3] + 1}` } : { t: esc(r) }; };
  const fsLocs = refs => { const L = refs.map(fsLoc); return L.slice(0, 4).map((l, i) => `<span class="fd-loc${i ? '' : ' main'}">${l.t}</span>`).join('') + (L.length > 4 ? `<span class="fd-loc">+ ${L.length - 4} ${EN ? (L.length - 4 === 1 ? 'more place' : 'more places') : L.length - 4 === 1 ? 'مكان ثاني' : 'أماكن ثانية'}</span>` : ''); };   // i18n:skip
  const fsMore = n => EN ? (n === 1 ? 'and 1 other place' : `and ${n} other places`) : n === 1 ? 'وفي مكان ثاني' : n === 2 ? 'وفي مكانين ثانيين' : n <= 10 ? `وفي ${n} أماكن ثانية` : `وفي ${n} مكاناً ثانياً`;   // i18n:skip
  const fsFreeLoc = it => it.refs.map(fsLoc).find(x => x.set && FREE_SETS.indexOf(x.set) >= 0);
  const fsTxt = (it, s) => it.s === 'q' ? mx(s) : esc(s);
  function fsOpen(it, ghost) {
    const c = ghost ? 'btn ghost' : 'btn', L = it.refs.map(fsLoc);
    if (isFree()) {
      const f = fsFreeLoc(it); if (f) return _T`<a class="${c}" href="#${f.set}@${f.i}">افتح السؤال (مجاني)</a>`;
      if (it.refs.some(r => /^t1:/.test(r))) return _T`<a class="${c}" href="/test/">افتح الاختبار المحاكي 1 (مجاني)</a>`;
      return _T`<button type="button" class="btn gold" data-sub>🔒 اشترك عشان تحله وتشوف الشرح</button>`;
    }
    const l = L.find(x => x.set); if (l) return _T`<a class="${c}" href="#${l.set}@${l.i}">افتح السؤال</a>`;
    const t = L.find(x => x.test); return t ? _T`<a class="${c}" href="/test/">افتح الاختبار المحاكي ${t.test}</a>` : '';
  }
  function fsPreview(it) { const l = it.refs.map(fsLoc).find(x => x.set); return fdPreview([it.s, l ? l.set : '', l ? l.i : -1, it.e || it.a || '', it.o || []]); }
  function fsDiff(r, it) {   // وش الفرق بين سؤالك وسؤال الدورة
    const d = it.d || {}, q = r.q, rows = [], nums = a => a.map(x => `<bdi dir="ltr">${esc(x)}</bdi>`).join(_T('، '));
    if (r.status === 'numbers') {
      if (d.extra && d.miss) rows.push(['🔢', _T`في سؤالك <b>${nums(d.extra)}</b>، وفي سؤال الدورة <b>${nums(d.miss)}</b>`]);
      else if (d.extra) rows.push(['🔢', _T`في سؤالك أرقام مو موجودة في سؤال الدورة: <b>${nums(d.extra)}</b>`]);
      else if (d.miss) rows.push(['🔢', _T`سؤال الدورة فيه أرقام مو موجودة في سؤالك: <b>${nums(d.miss)}</b>`]);
      if (d.ops) rows.push(['➗', _T('فيه إشارة أو عملية مختلفة في المعادلة (مثل + بدل ×، أو سالب بدل موجب)')]);
    } else if (d.miss && !d.extra) rows.push(['🖼️', _T`سؤال الدورة فيه أرقام ما ذكرتها: <b>${nums(d.miss)}</b> (غالباً في الرسم)`]);
    if (d.swap) rows.push(['⇄', _T('القيمة A والقيمة B مبدّلة بين سؤالك وسؤال الدورة، فانتبه للإجابة')]);
    if (d.qx && d.qx.length && /^opts_/.test(r.status)) rows.push(['🔤', _T`${d.qx.length === 1 ? _T('خيار في سؤالك مو موجود') : _T('خيارات في سؤالك مو موجودة')} في سؤال الدورة: ${d.qx.map(i => `<b><bdi dir="ltr">${LETTERS[i]}) ${fsTxt(it, q.opts[i] || '')}</bdi></b>`).join(_T('، '))}`]);
    return rows.length ? `<ul class="fd-diff">${rows.map(x => `<li><span aria-hidden="true">${x[0]}</span><p>${x[1]}</p></li>`).join('')}</ul>` : '';
  }
  function fsAns(r, it) {   // الإجابة (مخفية لين يضغط)
    const a = fsAnsLine(r, it);
    return a ? _T`<div class="fd-ans"><button type="button" class="btn ghost sm" data-ans aria-expanded="false">👁️ اعرض الإجابة</button><p hidden>${a}</p></div>` : '';
  }
  function fsAnsLine(r, it) {   // سطر الإجابة الصحيحة — بحرف سؤاله هو لو نقدر
    if (it.k == null || !it.o || !it.o.length) return '';
    const d = it.d || {}, q = r.q, same = /^(exact|reorder|wording|opts_same)$/.test(r.status);
    let a;
    if (same && d.ansAt >= 0 && (q.opts[d.ansAt] || it.o[d.ansAt]) != null) {
      const o = q.opts[d.ansAt] && !/^\s*[a-d]\s*$/i.test(q.opts[d.ansAt]) ? q.opts[d.ansAt] : it.o[d.ansAt];   // خيارات المقارنة المختصرة (A / B) نعرضها بنص الدورة
      a = _T`الإجابة الصحيحة في سؤالك: <b><bdi dir="ltr">${LETTERS[d.ansAt]}) ${fsTxt(it, o)}</bdi></b>${d.ansAt !== it.k && !d.swap ? _T` <small>(في الدورة حرفها ${LETTERS[it.k]})</small>` : ''}`;
    } else a = `${r.status === 'numbers' ? _T('إجابة سؤال الدورة (بأرقامه هو)') : _T('إجابة سؤال الدورة')}: <b><bdi dir="ltr">${LETTERS[it.k]}) ${fsTxt(it, it.o[it.k])}</bdi></b>${r.status === 'opts_diff' ? _T(' — ومو موجودة بين خياراتك') : ''}`;
    return a;
  }
  function fsItem(it) {   // سطر في «أسئلة قريبة»
    const L = it.refs.map(fsLoc), l = L.find(x => x.set), more = it.refs.length > 1 ? `<small>${fsMore(it.refs.length - 1)}</small>` : '';
    if (isFree()) {
      const f = fsFreeLoc(it), body = `<span class="fd-it-h"><span class="fd-loc main">${L[0].t}</span>${more}<span class="fd-lk${f ? ' fr' : ''}">${f ? _T('مجاني') : _T('🔒 للمشتركين')}</span></span>`;
      return f ? `<a class="fd-it" href="#${f.set}@${f.i}">${body}</a>` : `<button type="button" class="fd-it" data-sub>${body}</button>`;
    }
    const body = `<span class="fd-it-h"><span class="fd-loc main">${L[0].t}</span>${more}</span><span class="fd-it-q ltr">${fsTxt(it, it.e || it.a || '')}</span>${(it.o || []).length ? `<span class="fd-it-o ltr">${it.o.map((o, j) => `<b>${LETTERS[j]}</b> ${fsTxt(it, o)}`).join('<i>·</i>')}</span>` : ''}`;
    return l ? `<a class="fd-it" href="#${l.set}@${l.i}">${body}</a>` : `<div class="fd-it">${body}</div>`;
  }
  function fdImgs(R) {   // صورة سؤال الكمي من ملف القسم (نفس الصورة اللي يشوفها في الدورة)
    R.querySelectorAll('.fd-pv[data-img]').forEach(async el => { const [sid, i] = (el.dataset.img || '').split(':'); if (!sid || el.classList.contains('has-img')) return;
      try { const set = await loadSet(sid), it = set.items[+i]; if (it && it.img && el.isConnected) { el.classList.add('has-img'); el.insertAdjacentHTML('afterbegin', _T`<img src="${it.img}" width="${it.w}" height="${it.h}" alt="السؤال">`); } } catch (x) {} });
  }
  // 🚩 بلاغ بدل الواتساب في كل نتائج البحث: زر ← ملاحظة للمعلم (اختياري) ← إرسال — يوصل للمالك في سجل البحث مع سؤال الطالب (وصورته)
  // base = { id: رقم البحث في الخادم }، أو { text: نص الطالب } لما البحث صار على جهازه (كلمات، أو الخادم ما رد)
  let fdRepCtx = () => ({});   // صفحة البحث تحدده: نوع السؤال، وإن النص من صورة، وصورته لو ما وصلت الخادم
  const fsRepBtn = (lead, gh) => _T`<div class="fd-acts">${lead ? `<span class="fd-or">${lead}</span>` : ''}<button type="button" class="btn${gh ? ' ghost' : ''}" data-rep>🚩 بلّغ عن السؤال</button></div>`;
  const fsRepBox = (lead, kw, gh) => `<div class="fd-rep${lead ? ' fd-wa' : ''}" data-lead="${esc(lead || '')}"${kw ? ' data-kw="1"' : ''}${gh ? ' data-gh="1"' : ''}>${fsRepBtn(lead, gh)}</div>`;   // gh = زر ثانوي (لما فيه «افتح السؤال»)
  function fsRep(R, base) {
    R.querySelectorAll('.fd-rep').forEach(box => {
      const lead = box.dataset.lead || '', ph = box.dataset.kw ? _T('مثلاً: اكتب السؤال كامل، أو وين شفته') : _T('مثلاً: جاني في الاختبار، أو لقيته في ملف تجميعات');
      const bind = () => { box.querySelector('[data-rep]').onclick = start; };
      const start = () => {
        box.innerHTML = _T`<label class="fd-l" for="fdrn">ملاحظة للمعلم (اختياري)</label><textarea id="fdrn" class="fd-rn" dir="auto" rows="2" maxlength="300" placeholder="${ph}"></textarea>
          <div class="fd-acts"><button type="button" class="btn" data-send>إرسال البلاغ</button><button type="button" class="btn ghost" data-x>إلغاء</button></div>`;
        const ta = box.querySelector('textarea'), send = box.querySelector('[data-send]'); ta.focus();
        box.querySelector('[data-x]').onclick = () => { box.innerHTML = fsRepBtn(lead, box.dataset.gh); bind(); box.querySelector('[data-rep]').focus(); };
        send.onclick = async () => {
          send.disabled = true; send.textContent = _T('نرسل البلاغ…');
          const r = await api(Object.assign({ op: 'find_report', session: auth.session, note: ta.value }, fdRepCtx(), base)).catch(() => null);
          if (r && r.ok) { box.innerHTML = _T('<p class="fd-repok" role="status">✓ وصلنا بلاغك، وبنراجع السؤال. شكراً لك!</p>'); if (window.QGT) QGT.ev('find', 'بلّغ عن سؤال'); return; }
          if (r && (r.error === 'kicked' || r.error === 'session')) return logout(esc(r.msg || ''));
          toast((r && r.msg) || _T('تعذّر إرسال البلاغ، جرّب مرة ثانية.')); send.disabled = false; send.textContent = _T('إرسال البلاغ');
        };
      };
      bind();
    });
  }
  function fsShow(R, r, q, img, kind) {
    if (!$('#fdr')) return;
    const S = FS[r.status] || FS.new, free = isFree(), it = r.best;
    if (window.QGT) QGT.ev('find', FS_EV[r.status] || 'ما لقاه في الدورة', img ? 1 : 0);
    let h = `<div class="fd-res ${S[0]}"><div class="fd-h"><span class="ic" aria-hidden="true">${S[1]}</span><div><b>${S[2]}</b><small>${S[3]}</small></div></div>`;
    if (it) {
      h += `<div class="fd-locs">${fsLocs(it.refs)}</div>${fsDiff(r, it)}`;
      if (free) h += fsFreeLoc(it) ? '' : _T`<p class="fd-lkn">🔒 نص السؤال وحله وشرحه للمشتركين في الدورة.</p>`;
      else h += fsPreview(it) + fsAns(r, it);
      h += `<div class="fd-acts">${fsOpen(it)}</div>`;
      if (r.alts && r.alts.length) h += `<div class="fd-alt"><h4>${r.alts.length > 1 ? _T('أو يمكن يكون واحد من هذي:') : _T('أو يمكن يكون هذا:')}</h4>${r.alts.map(a => `<div class="fd-ai"><div class="fd-locs">${fsLocs(a.refs)}</div>${free ? '' : fsPreview(a)}<div class="fd-acts">${fsOpen(a, true)}</div></div>`).join('')}</div>`;
      if (S[0] !== 'ok') h += fsRepBox(_T('تبي نتأكد لك؟ بلّغنا عنه:'), 0, 1);
    } else h += fsRepBox('');   // 🚩 ما لقيناه: بلاغ يوصل للمالك في سجل البحث
    if (r.similar && r.similar.length) h += `<div class="fd-near"><h4>${it ? _T('أسئلة قريبة منه في الدورة') : _T('أقرب الأسئلة له في الدورة — يمكن تفيدك')}</h4><div class="fd-list">${r.similar.map(fsItem).join('')}</div></div>`;
    R.innerHTML = h + '</div>';
    bindSub(R); fdImgs(R); fsRep(R, r.lid ? { id: r.lid } : { text: q });
    R.querySelectorAll('[data-ans]').forEach(b => b.onclick = () => { const p = b.nextElementSibling; p.hidden = !p.hidden; b.setAttribute('aria-expanded', !p.hidden); b.textContent = p.hidden ? _T('👁️ اعرض الإجابة') : _T('🙈 اخفِ الإجابة'); });
    R.scrollIntoView({ behavior: RM() ? 'auto' : 'smooth', block: 'nearest' });
  }
  async function fsImgData(file) {   // نصغّر الصورة (أطول ضلع 1600) ونرسلها JPEG
    if (typeof createImageBitmap !== 'function') return file.size < 3.2e6 ? await new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = no; fr.readAsDataURL(file); }) : null;
    const bmp = await createImageBitmap(file), m = Math.max(bmp.width, bmp.height), sc = m > 1600 ? 1600 / m : 1;
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.86);
  }
  // ---------- 🙋 مساعد Q-Guide العام (زر «تحتاج مساعدة؟» في assets/ai.js): يدوّر سؤال الطالب (نص أو صورة) في الدورة ويرجّع بطاقة النتيجة ----------
  // موجود (بالضبط، أو بترتيب/صياغة/خيارات مختلفة والإجابة بينها) → الشرح يبدأ على طول · قريب (أرقام أو خيارات مختلفة) → زر «اشرح لي طريقة الحل» · جديد → بلاغ + أقرب الأسئلة
  const HELP_AUTO = /^(exact|reorder|wording|opts_same)$/, HELP_REF = /^(?:[qv]\d{1,2}:\d{1,3}|t\d{1,2}:[1-4]:\d{1,2})$/, HELP_FREE = /^(q1|v1|t1):/;
  function helpCard(r) {
    const it = r.best, free = isFree();
    if (!it) {   // مو في الدورة: المساعد يحلّه بنفسه، ومعه بلاغ للمعلم وأقرب الأسئلة (مطوية)
      const near = r.similar && r.similar.length ? _T`<details class="fd-near"><summary>أقرب الأسئلة له في الدورة</summary><div class="fd-list">${r.similar.slice(0, 3).map(fsItem).join('')}</div></details>` : '';
      return { nf: 1, html: `<div class="fd-res no">${fsRepBox('')}${near}</div>`, bind: el => { el.querySelectorAll('[data-sub]').forEach(b => b.addEventListener('click', () => QGAI.close(true))); bindSub(el); fsRep(el, r.lid ? { id: r.lid } : { text: r.text || '' }); } };
    }
    const S = FS[r.status] || FS.new;
    let h = `<div class="fd-res ${S[0]}"><div class="fd-h"><span class="ic" aria-hidden="true">${S[1]}</span><div><b>${S[2]}</b><small>${S[3]}</small></div></div>`, ref = '', label = '';
    if (it) {
      label = (it.refs.map(fsLoc)[0] || {}).t || '';
      h += `<div class="fd-locs">${fsLocs(it.refs)}</div>${fsDiff(r, it)}`;
      if (free) h += fsFreeLoc(it) ? '' : _T`<p class="fd-lkn">🔒 حله وشرحه للمشتركين في الدورة.</p>`;
      else { const a = fsAnsLine(r, it); h += (a ? `<p class="qgh-ans">${a}</p>` : '') + _T`<details class="qgh-pv"><summary>سؤال الدورة</summary>${fsPreview(it)}</details>`; }
      h += `<div class="fd-acts">${fsOpen(it, true)}</div>`;
      ref = (free ? it.refs.find(x => HELP_FREE.test(x)) : it.refs.find(x => /^[qv]\d/.test(x)) || it.refs[0]) || '';
      if (!HELP_REF.test(ref)) ref = '';
      if (S[0] !== 'ok') h += fsRepBox(_T('مو نفس سؤالك؟ بلّغنا عنه:'), 0, 1);
    } else {
      h += fsRepBox('');
      if (r.similar && r.similar.length) h += `<div class="fd-near"><h4>${_T('أقرب الأسئلة له في الدورة — يمكن تفيدك')}</h4><div class="fd-list">${r.similar.slice(0, 3).map(fsItem).join('')}</div></div>`;
    }
    return { html: h + '</div>', ref, label, auto: !!ref && HELP_AUTO.test(r.status),
      bind: el => { el.querySelectorAll('[data-sub]').forEach(b => b.addEventListener('click', () => QGAI.close(true))); bindSub(el); fdImgs(el); fdRepCtx = () => ({}); fsRep(el, r.lid ? { id: r.lid } : { text: r.text || '' });
        el.querySelectorAll('a[href^="#"]').forEach(a => a.addEventListener('click', () => QGAI.close())); } };
  }
  async function helpFind(p) {   // p = { text } أو { file }
    const body = { op: 'find', session: auth.session };
    if (p.file) { let d = null; try { d = await fsImgData(p.file); } catch (e) {} if (!d) return { ok: false, msg: _T('تعذّرت قراءة الصورة. جرّب صورة ثانية أو اكتب السؤال.') }; body.img = d; }
    else body.text = p.text;
    const r = await api(body).catch(() => null);
    if (!r) return { ok: false, retry: 1, msg: _T('تعذّر الاتصال، تأكد من النت وحاول مرة ثانية.') };
    if (r.error === 'kicked' || r.error === 'session') { setTimeout(() => { QGAI.close(); logout(esc(r.msg || '')); }, 1800); return { ok: false, msg: r.msg || '' }; }
    if (!r.ok) return { ok: false, retry: /^(busy|vision)$/.test(r.error || '') ? 1 : 0, msg: r.msg || _T('صار خطأ، حاول مرة ثانية.') };
    if (!p.file) r.text = p.text;
    if (window.QGT) QGT.ev('find', FS_EV[r.status] || 'ما لقاه في الدورة', p.file ? 1 : 0);
    return { ok: true, text: p.file ? r.text || '' : '', card: helpCard(r) };
  }
  // الزر العائم يطلع في الصفحات العامة بس (مو داخل حل الأسئلة، ولا الساحة، ولا صفحات المشرفين، ولا صفحة البحث نفسها)
  const helpOn = h => h != null && (h === '' || /^(sharh|sharh-abdullah|sharh-salman|sharh-talal|level|notes|badges|plan|skills|me)$/.test(h) || /^rules(-v)?(\/|$)/.test(h) || /^vocab/.test(h) || h === 'words' || (/^board/.test(h) && h !== 'board-arena'));
  // 👤 ملف الطالب للمساعد (من جهازه): اختباره، سلسلته، أضعف مواضيعه، مهمة اليوم من خطته، وأنسب مكان يكمل فيه
  function helpProfile() {
    const P = { name: firstName(auth && (auth.display || auth.name)), free: isFree(), examIn: null, streak: 0, weak: [], task: '', next: '', nextId: '', lag: 0 };
    try {
      const ex = examGet(), exT = ex ? examAt(ex) : 0; if (exT) P.examIn = dayDiff(Date.now(), exT);
      P.streak = streakOf(daysGet());
      const agg = histAgg(histGet());
      P.weak = TOPIC_ORDER.map(t => ({ k: t, n: agg[t].w + agg[t].r, p: agg[t].w + agg[t].r ? Math.round(agg[t].r * 100 / (agg[t].w + agg[t].r)) : 0 })).filter(r => r.n >= 8).sort((a, b) => a.p - b.p).slice(0, 2).map(r => ({ k: r.k, t: TOPICS[r.k].t, i: TOPICS[r.k].i, p: r.p }));
      const st = planState(), plan = PLANS.find(p => p.id === st.id);
      if (plan) { const I = planInfo(plan, st); P.lag = Math.max(0, I.lag || 0); if (I.cur) P.task = [...new Set(I.cur.tasks.map(t => t.set ? SET_NAME(t.set) : t.k === 'rest' ? _T('يوم راحة') : _T('مراجعة أخطائك')))].join(EN ? ' and ' : ' و'); }
      if (manifest) { const r = pickResume(); P.next = SET_NAME(r.s.id); P.nextId = r.s.id; }
    } catch (e) {}
    return P;
  }
  // 🔗 روابط المساعد: {{q3}} {{v5}} {{t2}} {{rules:circles}} {{t-geo}} {{plan}}… → زر ينقل الطالب للصفحة
  const HELP_PAGES = { words: ['📚', _T('كلماتي'), '#words'], 'words-challenge': ['⏱', _T('تحدي الدقيقة'), '#words-challenge'], rules: ['📐', _T('ملخص القوانين'), '#rules'], 'rules-v': ['📖', _T('قواعد اللفظي'), '#rules-v'], skills: ['🎯', _T('مهاراتي'), '#skills'], plan: ['📅', _T('خطة المذاكرة'), '#plan'], level: ['🧭', _T('تحديد المستوى'), '#level'],
    vocab: ['🃏', _T('بطاقات المفردات'), '#vocab'], 'wb-q': ['📘', _T('مذكرة الكمي'), '#wb-q'], 'wb-v': ['📗', _T('مذكرة اللفظي'), '#wb-v'], 'wb-tq': ['🧱', _T('تأسيس الكمي'), '#wb-tq'], 'wb-tv': ['🧱', _T('تأسيس اللفظي'), '#wb-tv'], sharh: ['🎬', _T('الشرح والمدرسين'), '#sharh'], arena: ['⚔️', _T('الساحة 1v1'), '#arena'], find: ['🔎', _T('ابحث عن سؤال'), '#find'], notes: ['📝', _T('ملاحظاتي'), '#notes'],
    't-wrong-q': ['🔁', _T('أعد حل أخطائك (كمي)'), '#t-wrong-q'], 't-wrong-v': ['🔁', _T('أعد حل أخطائك (لفظي)'), '#t-wrong-v'],
    me: ['👤', _T('ملفي واشتراكي'), '#me'], advisor: ['🎓', _T('صفحة مرشدي'), '#advisor'], invite: ['🎁', _T('ادعُ صديقك'), '#invite'], 'sharh-salman': ['👨‍🏫', _T('دروس سلمان الفرج'), '#sharh-salman'], 'sharh-abdullah': ['👨‍🏫', _T('دروس عبدالله الشمراني'), '#sharh-abdullah'], 'sharh-talal': ['👨‍🏫', _T('دروس طلال وايل'), '#sharh-talal'] };
  function helpLink(tok) {
    if (!RULES_ON && /^rules/.test(tok)) return '';   // ملخص القوانين/القواعد انشال: الرمز ينشال من الرد
    if (noFound() && /^(wb-t[qv]|fq-[1-4])$/.test(tok)) return '';   // 📦 باقته «التدريب»: روابط التأسيس ما تنحط له
    if (tok === 'invite' && !(isSub() && auth.ref > 0)) return '';   // 🎁 رابط الدعوة للمشترك بس (والبرنامج شغّال)
    if (tok === 'sharh-salman' && !salOn()) return '';   // 🙈 v137: صفحة سلمان للمشترك والمالك بس
    let m; const a = (ic, t, h) => `<a class="qgai-lk" href="${h}"><span aria-hidden="true">${ic}</span>${t}</a>`;
    if (HELP_PAGES[tok]) return a(...HELP_PAGES[tok]);
    if ((m = /^([qv])(\d{1,2})$/.exec(tok)) && +m[2] >= 1 && +m[2] <= (m[1] === 'v' ? 15 : 14)) return a(m[1] === 'q' ? '📘' : '📗', SET_NAME(tok), '#' + tok);
    if ((m = /^t(\d{1,2})$/.exec(tok)) && +m[1] >= 1 && +m[1] <= 17) return a('🧪', _T`الاختبار المحاكي ${m[1]}`, '/test/');
    if ((m = /^t-([a-z]+)$/.exec(tok)) && TOPICS[m[1]]) return a(TOPICS[m[1]].i, _T`تدريب: ${TOPICS[m[1]].t}`, '#' + tok);
    if ((m = /^fq-([1-4])$/.exec(tok))) return a('📝', _T`اختبار درس ${fqName(+m[1])}`, '#' + tok);   // 📝 اختبار درس التأسيس
    if ((m = /^rules:([a-z]+)$/.exec(tok))) { const s = (RU_DATA.q || []).find(x => x.id === m[1]) || RU_SEC[m[1]]; return s ? a(s.icon || '📐', _T`القوانين: ${s.t}`, '#rules/' + m[1]) : a('📐', _T('ملخص القوانين'), '#rules'); }
    return '';
  }
  const RU_SEC = { fractions: { icon: '➗', t: _T('الكسور') }, percent: { icon: '💯', t: _T('النسبة المئوية') }, ratio: { icon: '⚖️', t: _T('النسبة والتناسب') }, exponents: { icon: '√', t: _T('الأسس والجذور') }, algebra: { icon: '🔤', t: _T('الجبر') }, numbers: { icon: '🔢', t: _T('خصائص الأعداد') }, sequences: { icon: '🔁', t: _T('المتتابعات والأنماط') }, statistics: { icon: '📊', t: _T('الإحصاء') }, probability: { icon: '🎲', t: _T('الاحتمالات والعد') }, angles: { icon: '📐', t: _T('الزوايا والمستقيمات') }, triangles: { icon: '🔺', t: _T('المثلثات') }, quadrilaterals: { icon: '🟦', t: _T('الأشكال الرباعية والمضلعات') }, circles: { icon: '⭕', t: _T('الدائرة') }, solids: { icon: '🧊', t: _T('المجسمات') }, coordinates: { icon: '📈', t: _T('الهندسة الإحداثية') }, speed: { icon: '🚗', t: _T('السرعة والزمن والعمل') }, clock: { icon: '🕒', t: _T('الساعة والتقويم') }, ages: { icon: '🎂', t: _T('الأعمار') }, money: { icon: '💰', t: _T('المال والحسابات اليومية') }, comparison: { icon: '🆚', t: _T('المقارنات الكمية') }, units: { icon: '📏', t: _T('الوحدات والتحويلات') } };
  async function renderFind() {
    document.title = _T('ابحث عن سؤال | Q-Guide');
    let kind = lsGet('qg_find_k', 'q'), usedImg = false, ocrTxt = '', imgData = '', imgLid = 0;   // imgLid = رقم بحث الصورة في الخادم (صورته محفوظة هناك)
    fdRepCtx = () => ({ kind, ocr: usedImg ? 1 : undefined, fr: usedImg && imgLid ? imgLid : undefined, img: usedImg && !imgLid && imgData ? imgData : undefined });
    app.innerHTML = topbar(_T`<span class="ttl">🔎 ابحث عن سؤال</span>`, _T`<a class="ib" href="#" title="الرئيسية">→</a>`) + _T`<main class="wrap fd">
      <div class="fd-top"><h1>ابحث عن سؤال</h1><p>شفت سؤال وتبي تعرف إذا هو في الدورة؟ اكتبه أو ارفع صورته، ونقولك وين تلقاه بالضبط، أو إذا هو نفسه بأرقام أو خيارات مختلفة، أو سؤال جديد.${isFree() ? _T(' حله وشرحه للمشتركين.') : ''}</p></div>
      <div class="fd-box">
        <div class="seg" id="fdk" role="tablist" aria-label="نوع السؤال"><button type="button" role="tab" data-k="q" class="${kind === 'q' ? 'on' : ''}" aria-selected="${kind === 'q'}">📐 الكمي</button><button type="button" role="tab" data-k="v" class="${kind === 'v' ? 'on' : ''}" aria-selected="${kind === 'v'}">📖 اللفظي</button></div>
        <label class="fd-l" for="fdq">نص السؤال</label>
        <textarea id="fdq" dir="ltr" rows="5" spellcheck="false" placeholder="Paste the question here… (with the choices if you can)"></textarea>
        <div class="fd-img" id="fdpv" hidden><img id="fdth" alt=""><span id="fdst"></span><button type="button" class="ib" id="fdx" title="إزالة الصورة">✕</button></div>
        <div class="fd-acts"><label class="btn ghost" id="fdil" for="fdimg">📷 صورة السؤال</label><input type="file" id="fdimg" accept="image/*" hidden><button type="button" class="btn" id="fdgo">🔎 ابحث</button></div>
        <p class="fd-hint">اكتب السؤال كامل مع الخيارات، أو صوّره (مع الرسم والخيارات) ونقراه لك. وتقدر تكتب كلمات منه بس (مثل <bdi dir="ltr">circle area</bdi>) ونطلع لك الأسئلة اللي فيها.</p>
      </div>
      <div id="fdr" aria-live="polite"></div></main>`;
    bindCtl();
    const ta = $('#fdq'), R = $('#fdr'), go = $('#fdgo'), pv = $('#fdpv'), st = $('#fdst'), inp = $('#fdimg');
    (isFree() ? fdLoadPub() : fdLoad()).catch(() => {});   // نجهّز الفهرس المحلي (للكلمات، ولو الخادم ما رد)
    const call = p => api(Object.assign({ op: 'find', session: auth.session, kind }, p)).catch(() => null);
    $('#fdk').onclick = e => { const b = e.target.closest('button[data-k]'); if (!b || b.dataset.k === kind) return; kind = b.dataset.k; lsSet('qg_find_k', kind); $('#fdk').querySelectorAll('button').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', x === b); }); if (ta.value.trim()) run(); };
    ta.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); run(); } };   // Enter يبحث · Shift+Enter سطر جديد
    ta.oninput = () => { if (usedImg && ocrTxt && !ta.value.includes(ocrTxt.slice(0, 24))) { pv.hidden = true; usedImg = false; ocrTxt = ''; imgData = ''; imgLid = 0; } };   // كتب سؤال ثاني بدل نص الصورة
    go.onclick = () => run();
    $('#fdx').onclick = () => { pv.hidden = true; usedImg = false; ocrTxt = ''; imgData = ''; imgLid = 0; inp.value = ''; };
    async function localOcr(f) {   // احتياط: قراءة الصورة على جهاز الطالب لو الخادم ما قدر
      if (!fdCanOcr()) return '';
      st.innerHTML = '<span class="spin sm"></span> ' + (lsGet('qg_ocr_ok', 0) ? _T('نقرأ الصورة على جهازك…') : _T('نجهّز قارئ الصور على جهازك (حوالي 5 ميجا) ثم نقرأ الصورة…'));
      try { const t = (await fdOcrRun(await fdPrep(f))).replace(/[ \t]+\n/g, '\n').replace(/\n{2,}/g, '\n').trim(); if (t.replace(/[^A-Za-z0-9ء-ي]/g, '').length >= 12) { lsSet('qg_ocr_ok', 1); return t; } } catch (e) {}
      return '';
    }
    inp.onchange = async () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      usedImg = true; pv.hidden = false; pv.className = 'fd-img busy'; $('#fdth').src = URL.createObjectURL(f); go.disabled = true;
      st.innerHTML = _T('<span class="spin sm"></span> نقرأ السؤال من الصورة…');
      R.innerHTML = _T`<div class="fd-res wait"><span class="spin sm"></span> نقرأ الصورة ونقارنها بكل أسئلة الدورة…</div>`;
      try {
        let data = null; try { data = await fsImgData(f); } catch (e) {}
        imgData = data || ''; imgLid = 0;
        const r = data ? await call({ img: data }) : null;
        if (r && r.ok) { imgLid = r.lid || 0; ta.value = ocrTxt = r.text || ''; pv.className = 'fd-img ok'; st.textContent = _T('✓ قرينا السؤال من الصورة — لو فيه خطأ صحّحه فوق واضغط ابحث'); fsShow(R, r, ocrTxt, true, kind); return; }
        if (r && (r.error === 'kicked' || r.error === 'session')) return logout(esc(r.msg || ''));
        if (r && r.error === 'noq') { pv.className = 'fd-img bad'; st.textContent = r.msg; R.innerHTML = ''; return; }
        const why = r && r.error === 'limit' ? r.msg : '';
        const t = await localOcr(f);
        if (!t) { pv.className = 'fd-img bad'; st.textContent = why || _T('تعذّرت قراءة الصورة الحين. جرّب صورة أوضح أو اكتب السؤال.'); R.innerHTML = ''; return; }
        ta.value = ocrTxt = t; pv.className = 'fd-img ok'; st.textContent = (why ? why + ' ' : '') + _T('✓ قرينا النص على جهازك — صحّحه فوق إذا فيه خطأ'); run(true);
      } finally { go.disabled = false; inp.value = ''; }
    };
    async function run(fromImg) {
      const q = ta.value.trim(), T = fdToks(q), words = T.en.filter(w => w[0] !== '_').length + T.ar.length, full = words >= 6 || q.length >= 60;
      if (!words && T.nu.length < 2) { R.innerHTML = _T`<div class="fd-res tip"><p>اكتب كلمة أو أكثر من السؤال (مثل <bdi dir="ltr">probability</bdi> أو <bdi dir="ltr">circle area</bdi>)، أو السؤال كامل.</p></div>`; ta.focus(); return; }
      R.innerHTML = _T`<div class="fd-res wait"><span class="spin sm"></span> نقارن سؤالك بكل أسئلة الدورة…</div>`;
      if (full) {   // سؤال كامل: محرك المقارنة على الخادم (ocr = النص من صورته، عشان المالك يشوف الصورة معه في السجل)
        const r = await call({ text: q, ocr: usedImg ? 1 : undefined, fr: usedImg && imgLid ? imgLid : undefined });
        if (r && r.ok) return fsShow(R, r, q, usedImg || fromImg, kind);
        if (r && (r.error === 'kicked' || r.error === 'session')) return logout(esc(r.msg || ''));
      }
      if (isFree()) return fdRunPub(R, q, kind, full, usedImg);   // 🆓 الزائر: المكان فقط
      let ix; try { ix = await fdLoad(); } catch (e) { R.innerHTML = _T`<div class="fd-res tip"><p>تعذّر تحميل البحث. تأكد من الإنترنت وحاول مرة ثانية.</p></div>`; return; }
      if (!$('#fdr')) return;
      const res = fdSearch(ix, q, kind, 4), top = res[0], E = ix.entries;
      const e = top && E[top.i], sc = top ? top.s : 0;
      const same = e ? res.filter(r => r.s >= FD_HI && E[r.i] !== e && E[r.i][3] === e[3]).map(r => E[r.i]) : [];   // نفس السؤال مكرر في قسم ثاني
      const alts = e ? res.slice(1).filter(r => r.s >= Math.max(FD_MID, sc - 0.06) && E[r.i][3] !== e[3]).map(r => E[r.i]).slice(0, 2) : [];   // أسئلة متقاربة جداً بنفس الدرجة
      const altHtml = alts.length ? _T`<div class="fd-alt"><h4>أو يمكن يكون ${alts.length > 1 ? _T('واحد من هذي') : _T('هذا')}:</h4>${alts.map(x => `<div class="fd-ai"><div class="fd-locs">${fdLoc(x)}</div>${fdPreview(x)}<div class="fd-acts">${fdOpen(x).replace('class="btn"', 'class="btn ghost"')}</div></div>`).join('')}</div>` : '';
      if (full && e && sc >= FD_HI) {
        R.innerHTML = _T`<div class="fd-res ok"><div class="fd-h"><span class="ic">✓</span><div><b>السؤال موجود في الدورة</b><small>تلقاه هنا:</small></div></div>
          <div class="fd-locs">${fdLoc(e)}${same.map(fdLoc).join('')}</div>${fdPreview(e)}<div class="fd-acts">${fdOpen(e)}</div>${altHtml}</div>`;
      } else if (full && e && sc >= FD_MID) {
        R.innerHTML = _T`<div class="fd-res mid"><div class="fd-h"><span class="ic">🔎</span><div><b>لقينا سؤال قريب جداً</b><small>قارنه بسؤالك وتأكد إنه نفسه:</small></div></div>
          <div class="fd-locs">${fdLoc(e)}</div>${fdPreview(e)}<div class="fd-acts">${fdOpen(e)}</div>${altHtml}${fsRepBox(_T('مو نفسه؟ بلّغنا عنه:'), 0, 1)}</div>`;
      } else if (full) {   // سؤال كامل ما لقيناه: واتساب + أقرب الأسئلة عندنا
        const near = fdSearch(ix, q, kind, 6).filter(r => r.s >= 0.5).map(r => E[r.i]).slice(0, 5);
        R.innerHTML = _T`<div class="fd-res no"><div class="fd-h"><span class="ic">✕</span><div><b>ما لقينا هذا السؤال في الدورة</b><small>بلّغ عنه عشان نراجعه.</small></div></div>
          ${fsRepBox('')}${near.length ? _T`<div class="fd-near"><h4>أسئلة مشابهة عندنا — يمكن تفيدك</h4><div class="fd-list">${near.map(fdItem).join('')}</div></div>` : ''}</div>`;
      } else {   // كلام بسيط: أسئلة فيها نفس الكلمات (والمطابق تماماً أولها)
        const seen = new Set(), list = [], exact = new Set(res.filter(r => r.s >= FD_HI).map(r => r.i));
        res.filter(r => r.s >= FD_MID).concat(fdKeyword(ix, q, kind, 40)).forEach(r => { if (!seen.has(r.i)) { seen.add(r.i); list.push(r.i); } });
        let shown = 10; const show = () => { const box = $('#fdl'); if (!box) return; box.innerHTML = list.slice(0, shown).map(i => fdItem(E[i], exact.has(i))).join(''); const mb = $('#fdmore'); if (mb) mb.hidden = shown >= list.length; };
        R.innerHTML = list.length ? _T`<div class="fd-res sim"><div class="fd-h"><span class="ic">🔎</span><div><b>أسئلة مشابهة لكلامك</b><small>لقينا ${list.length >= 40 ? _T('أكثر من 40 سؤالاً') : fdQn(list.length)}${list.length > 10 ? _T('، هذي أقربها') : ''} — ${list.length === 1 ? _T('اضغط عليه تفتحه') : _T('اضغط أي سؤال تفتحه')}</small></div></div>
            <div class="fd-list" id="fdl"></div><button type="button" class="btn ghost fd-more" id="fdmore">عرض أسئلة أكثر</button>
            ${fsRepBox(_T('ما لقيت سؤالك؟ اكتبه كامل أو صوّره، أو بلّغنا عنه:'), 1)}</div>`
          : _T`<div class="fd-res no"><div class="fd-h"><span class="ic">✕</span><div><b>ما لقينا أسئلة فيها هالكلام</b><small>جرّب كلمات ثانية، أو اكتب السؤال كامل، أو بلّغ عنه.</small></div></div>${fsRepBox('', 1)}</div>`;
        show(); const mb = $('#fdmore'); if (mb) mb.onclick = () => { shown += 10; show(); };
      }
      fdImgs(R); fsRep(R, { text: q });
      R.scrollIntoView({ behavior: RM() ? 'auto' : 'smooth', block: 'nearest' });
    }
  }

  // ---------- 📐 قوانين الكمي · 📘 قواعد اللفظي (من أسئلة الدورة) ----------
  // 🗑 انشالوا من الموقع بطلب المالك (نوفمبر 2026): RULES_ON = false يقفل الصفحتين وكل روابطهما (الرئيسية، المساعد، «راجع القاعدة»، الخطة).
  // الكود والبيانات باقية هنا مقفلة — لا ترجعها إلا بطلبه.
  const RULES_V = 4, RULES_ON = false, RU_DATA = {};
  // 📐 أي قاعدة تناسب السؤال؟ الكمي من خريطة p/data/rulemap.json (مرجع السؤال → قسم في ملخص القوانين؛ تُبنى في مستودع الـ API بـ tools/rulemap.mjs
  // وتترك السؤال بدون قاعدة لو ما كانت واضحة)، واللفظي من نوع السؤال نفسه (تناظر/إكمال/خطأ/استيعاب)
  const RMAP_V = 1; let RMAP = null, rmapP = null;
  function ruleMapLoad() { if (RMAP) return Promise.resolve(RMAP); if (rmapP) return rmapP; rmapP = fetch('/p/data/rulemap.json?v=' + RMAP_V, { cache: 'force-cache' }).then(r => r.json()).then(j => (RMAP = j)).catch(() => (RMAP = {})); return rmapP; }
  function ruleFor(it, i) {
    if (!RULES_ON || !P || isFree()) return null;
    const src = it.src || P.id, idx = it.sidx != null ? it.sidx : i;
    if (P.set.kind === 'verbal') { const t = it.topic; return t && TOPICS[t] && TOPICS[t].k === 'verbal' ? { href: '#rules-v/' + t, icon: TOPICS[t].i, t: TOPICS[t].t } : null; }
    const id = RMAP && /^q\d{1,2}$/.test(src) ? RMAP[src + ':' + idx] : '', s = id && RU_SEC[id];
    return s ? { href: '#rules/' + id, icon: s.icon, t: s.t } : null;
  }
  // ⏱ وقت السؤال مقارنة بوقت قياس (دقيقة تقريباً لكل سؤال): سريع · ضمن الوقت · أبطأ
  function paceOf(ms) { if (!(ms > 0) || ms >= Q_CAP) return null; const s = ms / 1000; return { s, k: s <= 40 ? 'fast' : s <= 75 ? 'ok' : 'slow', t: s <= 40 ? _T('سريع') : s <= 75 ? _T('ضمن وقت الاختبار') : _T('أبطأ من وقت الاختبار') }; }
  // شريط بعد الإجابة: وقتك في السؤال + القاعدة اللي تراجعها (بعد الإجابة الخاطئة)
  function fbMeta(it, a) {
    const p = paceOf(a.ms), r = a.s !== it.ans ? ruleFor(it, P.cur) : null; if (!p && !r) return '';
    return `<div class="fb-meta">${r ? _T`<a class="fb-r" href="${r.href}"><span aria-hidden="true">${r.icon}</span>راجع القاعدة: <b>${esc(r.t)}</b><span class="go" aria-hidden="true">${EN ? '→' : '←'}</span></a>` : ''}${p ? _T`<span class="fb-t ${p.k}" title="في قياس عندك تقريباً دقيقة لكل سؤال"><span aria-hidden="true">⏱</span><b dir="ltr">${fmtDur(p.s)}</b>${p.t}</span>` : ''}</div>`;
  }
  const RU_CFG = {
    q: { hash: '#rules', ttl: _T('📐 قوانين الكمي'), h1: _T('قوانين الكمي'), file: 'rules.json?v=' + RULES_V,
      ph: _T('ابحث عن قانون: مساحة، نسبة، زاوية، area…'), none: _T('ما لقينا قانون بهالكلمة. جرّب كلمة ثانية بالعربي أو الإنجليزي.'),
      intro: n => _T`${n} قانون وقاعدة تحتاجها أسئلة الدورة، مرتبة حسب الموضوع. تحت كل قانون مثال محلول وسؤال تدريبي تحل فيه بنفسك. تقدر تطبعها أو تحفظها PDF من زر 🖨️.` },
    v: { hash: '#rules-v', ttl: _T('📘 قواعد اللفظي'), h1: _T('قواعد اللفظي'), file: 'rules_v.json?v=1',
      ph: _T('ابحث: سبب ونتيجة، although، main idea…'), none: _T('ما لقينا قاعدة بهالكلمة. جرّب كلمة ثانية بالعربي أو الإنجليزي.'),
      intro: () => _T('طريقة الحل في كل نوع من أسئلة اللفظي، وأنواع العلاقات والقرائن والأسئلة اللي تكررت في أسئلة الدورة. تحت كل نوع مثال محلول وسؤال تدريبي تحل فيه بنفسك. تقدر تطبعها أو تحفظها PDF من زر 🖨️.') } };
  async function renderRules(kind, goTo) {
    kind = kind === 'v' ? 'v' : 'q'; const C = RU_CFG[kind], VB = kind === 'v';
    document.title = C.h1 + ' | Q-Guide';
    const back = _T`<a class="ib" href="#" title="الرئيسية">→</a>`;
    if (!RU_DATA[kind]) { app.innerHTML = topbar(`<span class="ttl">${C.ttl}</span>`, back) + '<div class="center"><div class="spin" style="margin:0 auto"></div></div>'; bindCtl();
      try { RU_DATA[kind] = await (await fetch('/p/data/' + C.file)).json(); } catch (e) { app.innerHTML = topbar('', back) + _T('<div class="center">تعذّر التحميل. <a href="#">رجوع</a></div>'); return; } }
    if (location.hash !== C.hash + (goTo ? '/' + goTo : '')) return;
    const D = RU_DATA[kind], nItems = D.reduce((a, s) => a + s.items.length, 0);
    const tx = VB ? esc : mx;   // اللفظي نص إنجليزي عادي، والكمي نرسم كسوره وأسسه
    app.innerHTML = topbar(_T`<span class="ttl">${C.ttl}</span><span class="sp"></span><button class="ib" id="prn" title="طباعة / حفظ PDF">🖨️</button>`, back) + _T`<main class="wrap rules${VB ? ' rules-v' : ''}">
      <div class="ru-top"><div><h1>${C.h1}</h1><p>${C.intro(nItems)}</p></div></div>
      <div class="ru-bar"><input id="ruq" type="search" placeholder="${C.ph}" autocomplete="off"><span class="mut" id="run"></span></div>
      <nav class="ru-nav" aria-label="المواضيع">${D.map(s => `<a href="${C.hash}" data-go="${s.id}">${s.icon} ${esc(s.t)}</a>`).join('')}</nav>
      <div class="ru-cols" id="ruc">${D.map((s, si) => `<section class="ru-s" id="ru-${s.id}"><h2><span class="ic" aria-hidden="true">${s.icon}</span>${esc(s.t)}<small dir="ltr">${esc(s.en || '')}</small></h2>${s.how ? _T`<div class="ru-how"><h3>طريقة الحل</h3><ol>${s.how.map(t => `<li>${arFx(t)}</li>`).join('')}</ol></div>` : ''}${s.sub ? `<h3 class="ru-sub">${esc(s.sub)}</h3>` : ''}<div class="ru-g">
        ${s.items.map((x, ii) => `<div class="ru-i" data-s="${si}" data-i="${ii}" data-k="${esc((x.a + ' ' + x.f + ' ' + (x.en || '') + ' ' + (x.n || '') + ' ' + (VB ? (x.x || '') + ' ' : '') + s.t + ' ' + (s.en || '')).toLowerCase())}"><div class="ru-a">${esc(x.a)}${x.en ? `<small dir="ltr">${esc(x.en)}</small>` : ''}</div><div class="ru-f${VB ? ' v' : ''}" dir="ltr">${tx(x.f)}</div>${x.x ? `<div class="ru-x" dir="ltr"><span class="eg">e.g.</span> ${tx(x.x)}</div>` : ''}${x.n ? `<div class="ru-n">${arFx(x.n)}</div>` : ''}${x.q ? _T`<div class="ru-qb"><button type="button" class="ru-b" data-m="ex" aria-expanded="false">مثال محلول</button><button type="button" class="ru-b" data-m="pr" aria-expanded="false">سؤال تدريبي</button></div><div class="ru-p" hidden></div>` : ''}</div>`).join('')}</div></section>`).join('')}</div>
      <p class="mut ru-empty" id="rue" hidden>${C.none}</p></main>`;
    bindCtl();
    $('#prn').onclick = () => window.print();
    document.querySelectorAll('.ru-nav a').forEach(a => a.onclick = e => { e.preventDefault(); const el = document.getElementById('ru-' + a.dataset.go); if (el) el.scrollIntoView({ behavior: RM() ? 'auto' : 'smooth', block: 'start' }); });
    if (goTo) { const el = document.getElementById('ru-' + goTo); if (el) { requestAnimationFrame(() => { el.scrollIntoView({ behavior: 'auto', block: 'start' }); el.classList.add('ru-hi'); setTimeout(() => el.classList.remove('ru-hi'), 2600); }); } }
    // مثال محلول / سؤال تدريبي تحت كل قانون (تنبني عند الفتح فقط)
    // سؤال المقارنة: «Quantity A / Quantity B» في عمودين مثل الاختبار
    const ruQ = t => { if (VB) return `<div class="ru-qq" dir="ltr">${esc(t)}</div>`;
      const L = String(t).split('\n'), A = L.find(x => /^Quantity A:/.test(x)), B = L.find(x => /^Quantity B:/.test(x));
      if (!A || !B) return `<div class="ru-qq" dir="ltr">${mx(t)}</div>`;
      const rest = L.filter(x => x !== A && x !== B).join('\n').trim(), v = x => mx(x.replace(/^Quantity [AB]:\s*/, ''));
      return `${rest ? `<div class="ru-qq" dir="ltr">${mx(rest)}</div>` : ''}<div class="ru-cmp" dir="ltr"><div><small>A</small><span>${v(A)}</span></div><div><small>B</small><span>${v(B)}</span></div></div>`; };
    const ruEx = e => _T`${ruQ(e.q)}<div class="ru-h">الحل</div><ol class="ru-st${e.s.length < 2 ? ' one' : ''}">${e.s.map(t => `<li>${arFx(t)}</li>`).join('')}</ol><div class="ru-ans"><span>الجواب</span><b dir="ltr">${tx(e.a)}</b></div>`;
    const ruPr = p => `${ruQ(p.q)}<div class="opts ${p.o.every(o => o.length <= 14) ? 'two' : ''}">${p.o.map((o, k) => `<button type="button" class="opt" data-k="${k}"><span class="L">${LETTERS[k]}</span><span${VB ? ' dir="ltr"' : ''}>${tx(o)}</span></button>`).join('')}</div><div class="ru-fb" aria-live="polite"></div>`;
    $('#ruc').onclick = e => {
      const b = e.target.closest('.ru-b'), o = e.target.closest('.ru-p .opt');
      if (b) {
        const card = b.closest('.ru-i'), p = card.querySelector('.ru-p'), on = b.getAttribute('aria-expanded') === 'true', it = D[+card.dataset.s].items[+card.dataset.i];
        card.querySelectorAll('.ru-b').forEach(x => x.setAttribute('aria-expanded', 'false'));
        if (on) { p.hidden = true; p.innerHTML = ''; return; }
        b.setAttribute('aria-expanded', 'true'); p.className = 'ru-p ' + b.dataset.m;
        p.innerHTML = b.dataset.m === 'ex' ? ruEx(it.q.ex) : ruPr(it.q.pr); p.hidden = false;
        const r = p.getBoundingClientRect(); if (r.bottom > innerHeight) p.scrollIntoView({ behavior: RM() ? 'auto' : 'smooth', block: 'nearest' });
        return;
      }
      if (o && !o.disabled) {
        const card = o.closest('.ru-i'), pr = D[+card.dataset.s].items[+card.dataset.i].q.pr, k = +o.dataset.k, ok = k === pr.k;
        card.querySelectorAll('.ru-p .opt').forEach(x => { x.disabled = true; const j = +x.dataset.k; if (j === pr.k) x.classList.add('ok'); else if (j === k) x.classList.add('bad'); });
        const fb = card.querySelector('.ru-fb'); fb.className = 'ru-fb ' + (ok ? 'ok' : 'bad');
        fb.innerHTML = `<b>${ok ? _T('✓ إجابة صحيحة') : _T`✗ الإجابة الصحيحة ${LETTERS[pr.k]}`}</b><p>${arFx(pr.e)}</p>`;
      }
    };
    const q = $('#ruq'), cnt = $('#run'), paint = () => { const v = q.value.trim().toLowerCase(); let n = 0;
      document.querySelectorAll('.ru-s').forEach(s => { let k = 0; s.querySelectorAll('.ru-i').forEach(i => { const on = !v || i.dataset.k.indexOf(v) >= 0; i.hidden = !on; if (on) k++; }); s.hidden = !k; n += k;
        s.querySelectorAll('.ru-how,.ru-sub').forEach(x => x.hidden = !!v); });   // وقت البحث نعرض النتائج بس
      cnt.textContent = v ? (EN ? enN(n, 'result', 'results') : n + ' نتيجة') : '';   // i18n:skip
       $('#rue').hidden = n > 0; };
    q.oninput = paint;
  }

  // ---------- 🔔 التذكير اليومي (إشعارات الجوال) ----------
  const REM_LS = 'qg_rem';
  const remSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isStandalone = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  const remGet = () => lsGet(REM_LS, null);
  const fmtMins = m => fmtTime(new Date(2000, 0, 1, Math.floor(m / 60), m % 60).getTime());
  function remLabel() { const r = remGet(); return r && r.on ? _T`مفعّل كل يوم الساعة ${fmtMins(r.mins)}` : _T('تنبيه يومي على جوالك بوقت مذاكرتك'); }
  const b64uToU8 = s => { const b = atob((s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, c => c.charCodeAt(0)); };
  async function remSubscribe(mins) {
    const reg = await navigator.serviceWorker.ready;
    const perm = await Notification.requestPermission(); if (perm !== 'granted') throw new Error(perm === 'denied' ? 'denied' : 'dismissed');
    const k = await api({ op: 'push_key', session: auth.session }); if (!k.ok) throw new Error(k.msg || k.error || 'key');
    const key = b64uToU8(k.key); let sub = await reg.pushManager.getSubscription();
    if (sub && sub.options && sub.options.applicationServerKey) { const a = new Uint8Array(sub.options.applicationServerKey); if (a.length !== key.length || a.some((x, i) => x !== key[i])) { await sub.unsubscribe(); sub = null; } }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    const r = await api({ op: 'push_sub', session: auth.session, sub: sub.toJSON(), mins, tz: -new Date().getTimezoneOffset() }); if (!r.ok) throw new Error(r.msg || r.error || 'sub');
    lsSet(REM_LS, { on: 1, mins, ep: sub.endpoint }); remCtx(true); return r;
  }
  async function remOff() { const r = remGet(); try { const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription(); if (sub) { await api({ op: 'push_unsub', session: auth.session, endpoint: sub.endpoint }); await sub.unsubscribe(); } } catch (e) {} lsSet(REM_LS, { on: 0, mins: r ? r.mins : 1200 }); }
  // نص التنبيه يتجهّز على الجهاز (سلسلة الأيام، كم باقي على الاختبار، مهمة اليوم من الخطة) ويقرأه الـ Service Worker وقت التنبيه
  function remCtx(force) {
    const r = remGet(); if (!force && !(r && r.on)) return; if (!('caches' in window)) return;
    try {
      const D = daysGet(), keys = Object.keys(D).filter(k => D[k] > 0).sort(), ex = examGet(), st = planState(), plan = PLANS.find(p => p.id === st.id);
      let task = ''; if (plan) { const I = planInfo(plan, st); if (I.cur) task = [...new Set(I.cur.tasks.map(t => t.set ? SET_NAME(t.set) : t.k === 'rest' ? _T('يوم راحة') : _T('مراجعة أخطائك')))].join(EN ? ' and ' : ' و'); }
      let next = ''; try { if (manifest) next = SET_NAME(pickResume().s.id); } catch (e) {}
      const c = { name: firstName(auth && (auth.display || auth.name)), streak: streakOf(D), last: keys[keys.length - 1] || '', exam: ex ? examAt(ex) : 0, task, next, at: Date.now(), lang: EN ? 'en' : 'ar' };
      caches.open('qg-meta').then(cc => cc.put('/__rem', new Response(JSON.stringify(c), { headers: { 'content-type': 'application/json' } }))).catch(() => {});
    } catch (e) {}
  }
  function remDlg() {
    return new Promise(res => {
      const box = document.createElement('div'); box.className = 'modal'; document.body.appendChild(box);
      const close = () => { box.remove(); document.removeEventListener('keydown', onK); res(); };
      const onK = e => { if (e.key === 'Escape') close(); }; document.addEventListener('keydown', onK);
      box.addEventListener('click', e => { if (e.target === box) close(); });
      const draw = () => {
        const r = remGet(), on = !!(r && r.on), mins = r && r.mins != null ? r.mins : 20 * 60, perm = 'Notification' in window ? Notification.permission : 'default';
        let body;
        if (!remSupported() && isIOS() && !isStandalone()) body = _T`<p>على الآيفون، التنبيهات تشتغل لما تضيف المنصة للشاشة الرئيسية:</p>
          <ol class="rem-ios"><li>افتح المنصة من متصفح <b>Safari</b></li><li>اضغط زر المشاركة <span class="ios-share" aria-hidden="true">⬆︎</span> تحت</li><li>اختر <b>«إضافة إلى الشاشة الرئيسية»</b></li><li>افتح Q-Guide من الأيقونة الجديدة، وسجّل دخولك، ثم فعّل التذكير من هنا</li></ol><p class="mut">يحتاج iOS 16.4 أو أحدث.</p>`;
        else if (!remSupported()) body = _T`<p>متصفحك الحالي ما يدعم التنبيهات. جرّب من Google Chrome على الجوال أو الكمبيوتر.</p>`;
        else if (perm === 'denied') body = _T`<p>التنبيهات مقفلة لهذا الموقع في متصفحك. افتح إعدادات الموقع (🔒 جنب الرابط فوق) ← <b>الإشعارات</b> ${EN ? '→' : '←'} <b>السماح</b>، ثم ارجع هنا وفعّل التذكير.</p>`;
        else body = _T`<p>نرسل لك تنبيه كل يوم بالوقت اللي تختاره، فيه مهمتك من الخطة وكم باقي على اختبارك. <b>وإذا ذاكرت قبل الموعد ما نزعجك.</b></p>
          <div class="exf rem-f"><label><span>وقت التذكير</span><input type="time" id="remt" value="${p2(Math.floor(mins / 60))}:${p2(mins % 60)}" dir="ltr" step="300"></label><div class="rem-st ${on ? 'on' : ''}">${on ? _T('🔔 مفعّل') : _T('🔕 غير مفعّل')}</div></div>
          <div class="acts"><button class="btn" id="remon">${on ? _T('حفظ الوقت') : _T('فعّل التذكير')}</button>${on ? _T('<button class="btn ghost" id="remtest">أرسل تنبيه تجريبي</button><span class="sp"></span><button class="lnk" id="remoff">إيقاف التذكير</button>') : _T('<button class="btn ghost" id="remno">إلغاء</button>')}</div>`;
        box.innerHTML = _T`<div class="m exm rem" role="dialog" aria-modal="true" aria-labelledby="remh"><h3 id="remh">🔔 التذكير اليومي</h3>${body}${body.indexOf('id="remon"') < 0 ? _T('<div class="acts"><button class="btn" id="remno">تمام</button></div>') : ''}</div>`;
        const no = $('#remno'); if (no) no.onclick = close;
        const ob = $('#remon'); if (ob) ob.onclick = async () => {
          const v = ($('#remt').value || '20:00').split(':'), m = (+v[0] || 0) * 60 + (+v[1] || 0);
          ob.disabled = true; ob.textContent = _T('جارٍ التفعيل…');
          try { await remSubscribe(m); toast(_T`🔔 تم! بنذكّرك كل يوم الساعة ${fmtMins(m)}`); draw(); }
          catch (e) { ob.disabled = false; ob.textContent = _T('فعّل التذكير'); toast(e.message === 'denied' ? _T('رفضت التنبيهات من المتصفح') : e.message === 'dismissed' ? _T('لازم توافق على التنبيهات عشان يشتغل التذكير') : _T('تعذّر التفعيل، حاول مرة ثانية')); if (e.message === 'denied') draw(); }
        };
        const tb = $('#remtest'); if (tb) tb.onclick = async () => { tb.disabled = true; remCtx(true); try { const r2 = await api({ op: 'push_test', session: auth.session, endpoint: (remGet() || {}).ep }); toast(r2.ok ? _T('أرسلنا تنبيه تجريبي، بيوصلك خلال ثواني') : (r2.msg || _T('تعذّر الإرسال'))); if (r2.error === 'gone' || r2.error === 'not subscribed') { lsSet(REM_LS, { on: 0, mins: (remGet() || {}).mins || 1200 }); draw(); } } catch (e) { toast(_T('تعذّر الإرسال')); } tb.disabled = false; };
        const fb = $('#remoff'); if (fb) fb.onclick = async () => { await remOff(); toast(_T('أوقفنا التذكير اليومي')); draw(); };
      };
      draw();
    });
  }

  // i18n:off — صفحات المشرفين تبقى عربي (ما تنلف بـ _T)
  // ---------- 🃏 بطاقات الحفظ (نموذج أولي للمشرفين) ----------
  const FC_LS = 'qg_fc', FC_DAYS = [0, 1, 2, 4, 7, 14];
  function fcGet() { return lsGet(FC_LS, { v: 1, w: {}, mode: 'en' }); }
  function fcMerge(rem) { if (!rem || !rem.w) return; const F = fcGet(); let ch = false; for (const k in rem.w) { const r = rem.w[k], l = F.w[k]; if (Array.isArray(r) && (!l || (r[2] || 0) > (l[2] || 0))) { F.w[k] = r; ch = true; } } if (ch) lsSet(FC_LS, F); }
  function fcSentence(txt, at) { let a = at, b = at; while (a > 0 && !/[.!?\n]/.test(txt[a - 1])) a--; while (b < txt.length && !/[.!?\n]/.test(txt[b])) b++; const s = txt.slice(a, b + 1).trim(); return s.length > 170 ? s.slice(Math.max(0, at - a - 70), at - a + 90).trim() + '…' : s; }
  async function fcWords(model) {
    const set = await loadSet(model); await loadVocab(); const seen = new Set(), out = [];
    const add = (txt, src) => { for (const m of (txt || '').matchAll(/[A-Za-z][A-Za-z'’]*/g)) { const w = m[0].toLowerCase().replace(/’/g, "'").replace(/'s$/, ''); if (seen.has(w) || STOP.has(w) || w.length < 3) continue; const ar = vocLook(w); if (!ar) continue; seen.add(w); out.push({ w, ar, ex: fcSentence(txt, m.index), src }); } };
    // كلمات الأسئلة والخيارات (بدون القطع الطويلة). المثال = جملة السؤال، أو الخيار نفسه لو كان زوج كلمات (تناظر)
    set.groups.forEach(g => { if (g.kind !== 'passage') g.items.forEach(it => { add(it.q, model); it.opts.forEach(o => { const n0 = out.length; add(o, model); if (!/:/.test(o)) for (let k = n0; k < out.length; k++) out[k].ex = ''; }); }); });
    return out;
  }
  async function fcMistakeWords() {
    const h = histGet(), out = [], seen = new Set(); await loadVocab();
    for (let m = 1; m <= 14; m++) { const id = 'v' + m, hi = h.items[id]; if (!hi) continue; const wrong = Object.keys(hi).filter(i => !hi[i][2]).map(Number); if (!wrong.length) continue;
      const set = await loadSet(id), flat = flatItems(set);
      wrong.forEach(i => { const f = flat[i]; if (!f) return; const txt = f.it.q + ' ' + f.it.opts.join(' '); for (const mm of txt.matchAll(/[A-Za-z][A-Za-z'’]*/g)) { const w = mm[0].toLowerCase().replace(/’/g, "'").replace(/'s$/, ''); if (seen.has(w) || STOP.has(w) || w.length < 3) continue; const ar = vocLook(w); if (!ar) continue; seen.add(w); out.push({ w, ar, ex: fcSentence(f.it.q, f.it.q.toLowerCase().indexOf(w)) || f.it.q, src: id }); } }); }
    return out;
  }
  const fcDue = (F, w, now) => { const e = F.w[w]; return !e || e[1] <= now; };
  async function renderCards() {
    document.title = 'بطاقات الحفظ | Q-Guide'; document.onkeydown = null;
    const back = `<a class="ib" href="#" title="الرئيسية">→</a>`;
    app.innerHTML = topbar(`<span class="ttl">🃏 بطاقات الحفظ</span>`, back) + '<div class="center"><div class="spin" style="margin:0 auto 12px"></div><span id="ldmsg">تجهيز البطاقات…</span></div>'; bindCtl();
    let decks = await Promise.all(Array.from({ length: 14 }, (_, i) => fcWords('v' + (i + 1)).catch(() => [])));
    if (location.hash !== '#cards') return;
    const inModels = {}; decks.forEach(d => d.forEach(x => { inModels[x.w] = (inModels[x.w] || 0) + 1; }));
    decks = decks.map(d => d.filter(x => inModels[x.w] < 5));   // نشيل الكلمات العامة اللي تتكرر في أغلب النماذج
    const F = fcGet(), now = Date.now();
    const stats = list => { let learned = 0, due = 0, fresh = 0; list.forEach(x => { const e = F.w[x.w]; if (!e) fresh++; else { if (e[0] >= 3) learned++; if (e[1] <= now) due++; } }); return { learned, due, fresh, n: list.length }; };
    const all = []; const seenAll = new Set(); decks.forEach(d => d.forEach(x => { if (!seenAll.has(x.w)) { seenAll.add(x.w); all.push(x); } }));
    const dueAll = all.filter(x => F.w[x.w] && F.w[x.w][1] <= now);
    app.innerHTML = topbar(`<span class="ttl">🃏 بطاقات الحفظ</span>`, back) + `<main class="wrap fcards">
      <div class="fc-top"><div><h1>بطاقات الحفظ <span class="beta">تجريبي</span></h1><p>كلمات النماذج اللفظية على شكل بطاقات: تشوف الكلمة، تتذكّر معناها، وتقلب البطاقة. الكلمة اللي ما عرفتها ترجع لك أسرع، واللي عرفتها تتباعد مراجعتها.</p></div>
        <div class="fc-mode" role="group" aria-label="اتجاه البطاقة"><button data-m="en" class="${F.mode !== 'ar' ? 'on' : ''}">إنجليزي ← عربي</button><button data-m="ar" class="${F.mode === 'ar' ? 'on' : ''}">عربي ← إنجليزي</button></div></div>
      <div class="fc-today"><div><b>مراجعة اليوم</b><span>${dueAll.length ? `${dueAll.length} كلمة جا وقت مراجعتها` : 'ما عندك مراجعات اليوم، ابدأ مجموعة جديدة'}</span></div><button class="btn gold" id="fcdue" ${dueAll.length ? '' : 'disabled'}>راجع الحين</button><button class="btn ghost" id="fcmis">كلمات أسئلتي الغلط</button></div>
      <div class="fc-decks">${decks.map((d, i) => { const s = stats(d); return `<button class="fc-deck" data-d="${i}"><b>النموذج ${i + 1}</b><span class="mut">${d.length} كلمة</span><span class="fc-bar"><i style="width:${s.n ? Math.round(s.learned * 100 / s.n) : 0}%"></i></span><small>${s.learned} محفوظة${s.due ? ` · <em>${s.due} للمراجعة</em>` : ''}</small></button>`; }).join('')}</div></main>`;
    bindCtl();
    document.querySelectorAll('.fc-mode button').forEach(b => b.onclick = () => { const G = fcGet(); G.mode = b.dataset.m; lsSet(FC_LS, G); document.querySelectorAll('.fc-mode button').forEach(x => x.classList.toggle('on', x === b)); });
    const pick = list => { const G = fcGet(), t = Date.now(); const due = list.filter(x => G.w[x.w] && G.w[x.w][1] <= t), fresh = list.filter(x => !G.w[x.w]); return due.concat(fresh).slice(0, 20); };
    document.querySelectorAll('.fc-deck').forEach(b => b.onclick = () => { const s = pick(decks[+b.dataset.d]); if (!s.length) return toast('حفظت كل كلمات هذا النموذج 👏 ارجع لها وقت المراجعة'); fcRun(s, 'النموذج ' + (+b.dataset.d + 1)); });
    $('#fcdue').onclick = () => fcRun(dueAll.slice(0, 30), 'مراجعة اليوم');
    $('#fcmis').onclick = async () => { const l = await fcMistakeWords(); if (!l.length) return toast('ما عندك أسئلة لفظي غلط محفوظة'); fcRun(pick(l).length ? pick(l) : l.slice(0, 20), 'كلمات أسئلتي الغلط'); };
  }
  function fcRun(list, title) {
    const S = { list: list.slice(), i: 0, ok: [], no: [], title };
    const paint = () => {
      const G = fcGet(), arMode = G.mode === 'ar', x = S.list[S.i], n = S.list.length;
      if (!x) return fcDone(S);
      const front = arMode ? `<span class="fc-ar">${esc(x.ar)}</span>` : `<span class="fc-w ltr">${esc(x.w)}</span>${sayBtn(x.w, 'en', '', 'fc-say')}`;
      const back = `<span class="fc-w ltr">${esc(x.w)}</span>${sayBtn(x.w, 'en', '', 'fc-say')}<span class="fc-ar">${esc(x.ar)}</span>${x.ex ? `<p class="fc-ex ltr">${esc(x.ex).replace(new RegExp('\\b(' + x.w.replace(/[^a-z']/g, '') + ')', 'i'), '<mark>$1</mark>')}</p>${sayBtn(x.ex, 'en', 'اسمع الجملة', 'fc-sayx')}` : ''}<small class="mut">${esc(SET_NAME(x.src))}</small>`;
      app.innerHTML = topbar(`<span class="ttl">🃏 ${esc(S.title)}</span><span class="sp"></span><span class="chip cnt" dir="ltr">${S.i + 1} / ${n}</span>`, `<a class="ib" href="#cards" title="رجوع للمجموعات">→</a>`) + `<main class="wrap fcards fc-run">
        <div class="fc-prog"><i style="width:${Math.round(S.i * 100 / n)}%"></i></div>
        <div class="fc-card" id="fcc" tabindex="0" role="button" aria-label="اقلب البطاقة"><div class="fc-in"><div class="fc-f">${front}<span class="fc-hint">اضغط على البطاقة عشان تقلبها</span></div><div class="fc-b" aria-hidden="true">${back}</div></div></div>
        <div class="fc-acts" id="fca"></div><p class="kbd fc-k" id="fck"></p></main>`;
      bindCtl();
      const card = $('#fcc'), acts = $('#fca'), kb = $('#fck');
      const ans = known => { const G2 = fcGet(), e = G2.w[x.w] || [0, 0, 0]; const box = known ? Math.min(5, e[0] + 1) : 0; G2.w[x.w] = [box, Date.now() + FC_DAYS[box] * 864e5 - (known ? 36e5 : 0), Date.now()]; lsSet(FC_LS, G2); skillsPushSoon(8000);
        (known ? S.ok : S.no).push(x); if (!known && S.list.filter(y => y.w === x.w).length < 2) S.list.push(x); S.i++; sayStop(); paint(); };
      const setFlip = on => { card.classList.toggle('flip', on); card.querySelector('.fc-b').setAttribute('aria-hidden', !on); card.querySelector('.fc-f').setAttribute('aria-hidden', on);
        acts.innerHTML = on ? '<button class="btn fc-no" id="fcno">✗ ما عرفتها</button><button class="btn fc-ok" id="fcok">✓ عرفتها</button>' : '<button class="btn" id="fcfl">اقلب البطاقة</button>';
        kb.textContent = on ? 'مفتاح 1 = ما عرفتها · 2 = عرفتها · أو اسحب البطاقة يمين أو يسار' : 'المسافة أو Enter لقلب البطاقة';
        const fl = $('#fcfl'); if (fl) fl.onclick = () => setFlip(true); const ok = $('#fcok'), no = $('#fcno'); if (ok) ok.onclick = () => ans(true); if (no) no.onclick = () => ans(false); };
      setFlip(false);
      card.onclick = e => { if (e.target.closest('.say,.sayb')) return; setFlip(!card.classList.contains('flip')); };
      let sx = null; card.onpointerdown = e => { sx = e.clientX; }; card.onpointerup = e => { if (sx == null) return; const dx = e.clientX - sx; sx = null; if (card.classList.contains('flip') && Math.abs(dx) > 70) ans(dx > 0); };
      document.onkeydown = e => { const k = e.key, on = card.classList.contains('flip'); if (k === ' ' || k === 'Enter') { e.preventDefault(); setFlip(!on); } else if (on && (k === '1' || k === '2')) ans(k === '2'); };
    };
    paint();
  }
  function fcDone(S) {
    document.onkeydown = null; const uniqNo = [...new Map(S.no.map(x => [x.w, x])).values()];
    app.innerHTML = topbar(`<span class="ttl">🃏 ${esc(S.title)}</span>`, `<a class="ib" href="#cards" title="رجوع للمجموعات">→</a>`) + `<main class="wrap fcards"><div class="sum fc-sum"><div style="font-size:44px">🃏</div><h2>خلّصت الجولة!</h2>
      <div class="stats"><div class="ok"><b>${new Set(S.ok.map(x => x.w)).size}</b><span>عرفتها</span></div><div class="bad"><b>${uniqNo.length}</b><span>ما عرفتها</span></div></div>
      ${uniqNo.length ? `<p class="mut">الكلمات اللي ما عرفتها ترجع لك أول البطاقات المرة الجاية:</p><div class="vcs fc-miss">${uniqNo.map(x => vcChip(x.w, x.ar)).join('')}</div>` : '<p class="mut">ممتاز! كل الكلمات عرفتها 👏</p>'}
      <div class="acts sacts">${uniqNo.length ? '<button class="btn gold" id="fcagain">راجع اللي ما عرفتها</button>' : ''}<a class="btn" href="#cards">مجموعات ثانية</a></div></div></main>`;
    bindCtl();
    const a = $('#fcagain'); if (a) a.onclick = () => fcRun(uniqNo, S.title);
  }

  // i18n:on
  // ---------- 🧭 اختبار تحديد المستوى ----------
  const LVL_LS = 'qg_level', LVLRUN_LS = 'qg_level_run';
  const LEVELS = { 1: { t: _T('مبتدئ'), d: _T('تحتاج تبني الأساس: ابدأ بمقاطع القواعد وخطة طويلة، وخذ الأقسام بالترتيب بدون استعجال.') }, 2: { t: _T('متوسط'), d: _T('عندك أساس كويس، والتدريب المنتظم على نقاط ضعفك يرفع مستواك بسرعة.') }, 3: { t: _T('جيد'), d: _T('مستواك جيد! ركّز على أخطائك والأسئلة اللي تاخذ وقت عشان توصل للتسعين.') }, 4: { t: _T('متقدم'), d: _T('ممتاز! حافظ على مستواك بالاختبارات المحاكية ومراجعة أخطائك أول بأول.') } };
  const lvlOf = p => p >= 85 ? 4 : p >= 65 ? 3 : p >= 45 ? 2 : 1;
  const LVPLAN = { 1: 'relaxed', 2: 'balanced', 3: 'intense', 4: 'strong' };
  let LV = null;   // حالة الاختبار الجاري
  async function renderLevel(mode) {
    document.title = _T('تحديد المستوى | Q-Guide'); document.onkeydown = null;
    const back = _T`<a class="ib" href="#" title="الرئيسية">→</a>`;
    app.innerHTML = topbar(_T`<span class="ttl">🧭 تحديد المستوى</span>`, back) + _T('<div class="center"><div class="spin" style="margin:0 auto 12px"></div><span>تجهيز الأسئلة…</span></div>');
    bindCtl();
    let set; try { set = await loadSet('placement'); } catch (e) { app.innerHTML = topbar('', back) + _T('<div class="center">تعذّر تحميل الاختبار. <a href="#">رجوع</a></div>'); return; }
    if (location.hash !== '#level') return;
    if (!skillsPulled) await skillsPull();
    const res = lsGet(LVL_LS, null), run = lsGet(LVLRUN_LS, null);
    if (mode === 'review' && res) return levelReview(set, res);
    if (mode !== 'run' && !run) return levelIntro(set, res);
    LV = { set, a: (run && run.a) || {}, t0: (run && run.t0) || Date.now(), cur: (run && run.cur) || 0 };
    if (!run) lsSet(LVLRUN_LS, { a: {}, t0: LV.t0, cur: 0 });
    levelQ(LV.cur);
  }
  function levelIntro(set, res) {
    const nv = set.items.filter(x => x.k === 'v').length, nq = set.items.length - nv;
    app.innerHTML = topbar(_T`<span class="ttl">🧭 تحديد المستوى</span>`, _T`<a class="ib" href="#" title="الرئيسية">→</a>`) + _T`<main class="wrap lvl">
      <div class="lv-in"><span class="lv-ic" aria-hidden="true">🧭</span><h1>اعرف مستواك قبل لا تبدأ</h1>
        <p>${set.items.length} سؤال من نفس أسئلة الدورة (${nv} لفظي + ${nq} كمي) تغطي كل المهارات. بعدها نعطيك مستواك، ونقاط قوتك وضعفك، والخطة اللي تناسبك.</p>
        <ul class="lv-f"><li><b>⏱ حوالي 20 دقيقة</b><span>خذ وقتك، ما فيه مؤقت يقفل عليك</span></li><li><b>🙈 بدون شرح أثناء الحل</b><span>الإجابات والشرح تطلع لك بعد ما تخلص</span></li><li><b>↺ تقدر تعيده</b><span>بعد ما تذاكر، عشان تشوف كم تحسّنت</span></li></ul>
        <button class="btn gold lv-go" id="lvgo">${res ? _T('أعد الاختبار') : _T('ابدأ الاختبار')}</button>
        ${res ? _T`<p class="lv-prev">نتيجتك السابقة: <b>${res.pct}%</b> (${LEVELS[res.lvl].t}) · ${fmtDay(res.at)} · <a href="#" id="lvres">شوف التفاصيل</a></p>` : ''}</div></main>`;
    bindCtl();
    $('#lvgo').onclick = () => { lsSet(LVLRUN_LS, { a: {}, t0: Date.now(), cur: 0 }); renderLevel('run'); };
    const r = $('#lvres'); if (r) r.onclick = e => { e.preventDefault(); levelResult(set, res); };
  }
  function levelQ(i) {
    const { set } = LV, items = set.items, it = items[i], n = items.length; LV.cur = i;
    lsSet(LVLRUN_LS, { a: LV.a, t0: LV.t0, cur: i });
    const sec = it.k === 'q' ? _T('الكمي') : _T('اللفظي · ') + (TOPICS[it.topic] || {}).t;
    const sel = LV.a[i];
    let body = '';
    if (it.type === 'read') body += _T`<details class="lv-pass" ${i === 0 || items[i - 1].type !== 'read' ? 'open' : ''}><summary>📄 القطعة: ${esc(it.ptitle || '')}</summary><div class="pb ltr">${esc(it.passage)}</div></details>`;
    body += it.k === 'q' ? _T`<img class="qi" src="${it.img}" width="${it.w}" height="${it.h}" alt="سؤال ${i + 1}">` : `<p class="txt ltr">${esc(it.q)}</p>`;
    const two = it.k === 'q' || it.opts.every(o => o.length <= 28);
    body += `<div class="opts ${two ? 'two' : ''}">` + it.opts.map((o, k) => `<button class="opt ${sel === k ? 'sel' : ''}" data-k="${k}"><span class="L">${LETTERS[k]}</span><span>${esc(it.k === 'q' ? o.replace(/^[A-D]\)\s*/, '') : o)}</span></button>`).join('') + '</div>';
    const done = Object.keys(LV.a).length;
    app.innerHTML = topbar(_T`<span class="ttl">🧭 تحديد المستوى</span><span class="sp"></span><span class="chip lv-t" id="lvt" dir="ltr">0:00</span><span class="chip cnt" dir="ltr">${i + 1} / ${n}</span>`, _T`<a class="ib" href="#" title="خروج (يتحفظ وين وقفت)">→</a>`) +
      _T`<div class="sbar" style="--n:${n}" aria-hidden="true">${items.map((x, k) => `<i class="${LV.a[k] != null ? 'ans' : ''}${k === i ? ' cur' : ''}"></i>`).join('')}</div>
      <main class="wrap lvl"><div class="q"><div class="hd"><span class="n">سؤال ${i + 1}<small>من ${n}</small></span><span class="tag">${sec}</span></div>${body}
        <div class="acts"><button class="btn ghost sm" id="lvp" ${i === 0 ? 'disabled' : ''}>→ السابق</button><span class="sp"></span><span class="mut lv-c">جاوبت ${done} من ${n}</span>
          ${i + 1 < n ? `<button class="btn" id="lvn">${sel != null ? _T('التالي ←') : _T('تخطَّ ←')}</button>` : _T`<button class="btn gold" id="lvf">إنهاء الاختبار ✓</button>`}</div></div></main>`;
    bindCtl(); window.scrollTo({ top: 0 });
    const tick = () => { const el = $('#lvt'); if (!el) return; el.textContent = fmtDur(Math.round((Date.now() - LV.t0) / 1000)); };
    tick(); clearInterval(LV.tm); LV.tm = setInterval(tick, 1000);
    document.querySelectorAll('.lvl .opt').forEach(b => b.onclick = () => { LV.a[i] = +b.dataset.k; lsSet(LVLRUN_LS, { a: LV.a, t0: LV.t0, cur: i }); document.querySelectorAll('.lvl .opt').forEach(x => x.classList.toggle('sel', x === b)); const nb = $('#lvn'); if (nb) nb.textContent = _T('التالي ←'); const c = $('.lv-c'); if (c) c.textContent = _T`جاوبت ${Object.keys(LV.a).length} من ${n}`; const s = $('.sbar') && $('.sbar').children[i]; if (s) s.classList.add('ans'); });
    $('#lvp').onclick = () => levelQ(i - 1);
    const nb = $('#lvn'); if (nb) nb.onclick = () => levelQ(i + 1);
    const fb = $('#lvf'); if (fb) fb.onclick = async () => { const un = n - Object.keys(LV.a).length; if (un && !await QGDlg.confirm(_T`باقي ${un} سؤال بدون إجابة وتنحسب خطأ. تنهي الاختبار؟`, { ok: _T('إنهاء') })) return; levelFinish(); };
    document.onkeydown = e => { if (e.ctrlKey || e.metaKey || e.altKey) return; const k = (e.key || '').toLowerCase(), idx = 'abcd'.indexOf(k) >= 0 ? 'abcd'.indexOf(k) : '1234'.indexOf(k); if (idx >= 0) { const b = document.querySelectorAll('.lvl .opt')[idx]; if (b) b.click(); } else if (k === 'enter' || k === 'arrowleft') { const b = $('#lvn') || $('#lvf'); if (b) b.click(); } else if (k === 'arrowright') { const b = $('#lvp'); if (b && !b.disabled) b.click(); } };
  }
  function levelFinish() {
    const { set, a, t0 } = LV; clearInterval(LV.tm); document.onkeydown = null;
    const items = set.items, topics = {}; let ok = 0, v = 0, vn = 0, q = 0, qn = 0;
    const h = histGet();
    items.forEach((it, i) => { const c = a[i] === it.ans; if (c) ok++; if (it.k === 'v') { vn++; if (c) v++; } else { qn++; if (c) q++; }
      itemTopics(it).forEach(t => { const x = topics[t] || (topics[t] = [0, 0]); x[1]++; if (c) x[0]++; });
      if (a[i] != null) histMark(h, it.src, it.sidx, c, itemTopics(it)); });
    histSet(h);
    const pct = Math.round(ok * 100 / items.length), res = { at: Date.now(), pct, ok, n: items.length, v: [v, vn], q: [q, qn], lvl: lvlOf(pct), topics, secs: Math.round((Date.now() - t0) / 1000), a };
    lsSet(LVL_LS, res); lsDel(LVLRUN_LS); daysGet(); skillsPushSoon(1500); setTimeout(badgeCheck, 1800);
    if (isFree() && window.QGT) QGT.ev('level', (LEVELS[res.lvl] || {}).t || '', res.pct, res.ok);
    levelResult(set, res, true);
  }
  function levelResult(set, res, fresh) {
    const L = LEVELS[res.lvl], st = planState(), cur = PLANS.find(p => p.id === st.id);
    const ex = examGet(), exT = ex ? examAt(ex) : 0; let rec = PLANS.find(p => p.id === LVPLAN[res.lvl]);
    if (exT > Date.now()) { const fits = PLANS.filter(p => dayDiff(addDays(day0(), p.days - 1), exT) >= 1); rec = fits.length ? fits.reduce((x, y) => y.days > x.days ? y : x) : PLANS[0]; }
    const tp = TOPIC_ORDER.filter(t => res.topics[t]).map(t => ({ t, ok: res.topics[t][0], n: res.topics[t][1] }));
    const weak = tp.filter(x => x.ok < x.n).sort((x, y) => x.ok / x.n - y.ok / y.n).slice(0, 3);
    app.innerHTML = topbar(_T`<span class="ttl">🧭 نتيجة تحديد المستوى</span>`, _T`<a class="ib" href="#" title="الرئيسية">→</a>`) + _T`<main class="wrap lvl">
      <div class="sum lv-res"><div class="ring" id="ring" style="--p:${fresh ? 0 : res.pct}"><b><span id="rp">${fresh ? 0 : res.pct}</span><small>%</small></b></div>
        <span class="lv-badge l${res.lvl}">مستواك: ${L.t}</span><p class="lv-d">${L.d}</p>
        <div class="lv-split"><div><span>📖 اللفظي</span><b>${res.v[0]}<small>/${res.v[1]}</small></b><div class="bar"><i style="width:${Math.round(res.v[0] * 100 / res.v[1])}%"></i></div></div><div><span>📐 الكمي</span><b>${res.q[0]}<small>/${res.q[1]}</small></b><div class="bar"><i style="width:${Math.round(res.q[0] * 100 / res.q[1])}%"></i></div></div><div><span>⏱ الوقت</span><b class="ltr">${fmtDur(res.secs)}</b></div></div></div>
      <div class="lv-grid">
        <section class="lv-card"><h3>المهارات</h3>${tp.map(x => `<div class="lv-tp ${x.ok === x.n ? 'ok' : x.ok === 0 ? 'bad' : 'mid'}"><span>${TOPICS[x.t].i} ${TOPICS[x.t].t}</span><b>${x.ok}/${x.n}</b></div>`).join('')}</section>
        ${isFree() ? _T`<section class="lv-card lv-sub"><h3>ابدأ من هنا</h3>
          ${weak.length ? _T`<p>أضعف مهاراتك: <b>${weak.map(x => TOPICS[x.t].t).join(_T('، '))}</b>.</p>` : _T('<p>جاوبت كل المهارات صح 👏</p>')}
          <p class="mut">في الدورة تتدرب على كل مهارة بأسئلة من الأقسام كلها، وتمشي على ${rec.name} (${rec.days} يوماً) اللي تناسب مستواك.</p>
          <button class="btn gold" data-sub>اشترك وابدأ خطتك</button></section>` : _T`<section class="lv-card"><h3>ابدأ من هنا</h3>
          ${weak.length ? _T`<p class="mut">أضعف مهاراتك في هذا الاختبار، تدرّب عليها بأسئلة من كل الأقسام:</p><div class="lv-tr">${weak.map(x => `<a class="btn sm ghost" href="#t-${x.t}">${TOPICS[x.t].i} ${TOPICS[x.t].t}</a>`).join('')}</div>` : _T('<p class="mut">جاوبت كل المهارات صح 👏 كمّل على الاختبارات المحاكية.</p>')}
          <div class="lv-plan"><span>الخطة المقترحة${exT > Date.now() ? _T(' لموعد اختبارك') : _T(' لمستواك')}:</span><b>${rec.name} <small>(${rec.days} يوماً · ${rec.daily})</small></b>
            ${cur ? (cur.id === rec.id ? _T('<span class="fit ok">✓ هي نفس خطتك الحالية</span>') : _T`<span class="mut">خطتك الحالية: ${cur.name}</span> <a href="#plan">غيّرها من صفحة الخطة</a>`) : _T`<button class="btn gold sm" id="lvplan">ابدأ ${rec.name}</button>`}</div></section>`}</div>
      <div class="acts lv-acts"><button class="btn" id="lvrev">مراجعة إجاباتك مع الشرح</button><a class="btn ghost" href="#">الرئيسية</a><button class="lnk2" id="lvagain">↻ أعد الاختبار</button></div></main>`;
    bindCtl(); window.scrollTo({ top: 0 });
    if (fresh) { const rp = $('#rp'), ring = $('#ring'); if (RM()) { rp.textContent = res.pct; ring.style.setProperty('--p', res.pct); } else { const t0 = performance.now(); const step = t => { const k = Math.min(1, (t - t0) / 900), v = Math.round(res.pct * (1 - Math.pow(1 - k, 3))); rp.textContent = v; ring.style.setProperty('--p', v); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); } if (res.pct >= 85 && !RM()) setTimeout(confetti, 600); }
    const pb = $('#lvplan'); if (pb) pb.onclick = () => { planStart(rec.id); location.hash = 'plan'; };
    $('#lvrev').onclick = () => levelReview(set, res); bindSub(app);
    $('#lvagain').onclick = () => { lsSet(LVLRUN_LS, { a: {}, t0: Date.now(), cur: 0 }); renderLevel('run'); };
  }
  function levelReview(set, res) {
    app.innerHTML = topbar(_T`<span class="ttl">🧭 مراجعة إجاباتك</span>`, _T`<a class="ib" href="#" title="الرئيسية">→</a>`) + _T`<main class="wrap lvl lv-rv">
      <p class="mut">الأخضر الإجابة الصحيحة، والأحمر إجابتك لو كانت خطأ. كل سؤال معه شرحه.</p>
      ${set.items.map((it, i) => { const a = res.a[i], ok = a === it.ans; return _T`<div class="q"><div class="hd"><span class="n">سؤال ${i + 1}<small>${it.k === 'q' ? _T('الكمي') : (TOPICS[it.topic] || {}).t}</small></span><span class="tag ${ok ? 'ok' : 'bad'}">${ok ? _T('✓ صح') : a == null ? _T('— ما جاوبت') : _T('✗ خطأ')}</span></div>
        ${it.type === 'read' ? _T`<details class="lv-pass"><summary>📄 القطعة: ${esc(it.ptitle || '')}</summary><div class="pb ltr">${esc(it.passage)}</div></details>` : ''}
        ${it.k === 'q' ? `<img class="qi" src="${it.img}" width="${it.w}" height="${it.h}" alt="">` : `<p class="txt ltr">${esc(it.q)}</p>`}
        <div class="opts ${it.k === 'q' || it.opts.every(o => o.length <= 28) ? 'two' : ''}">${it.opts.map((o, k) => `<div class="opt ${k === it.ans ? 'ok' : k === a ? 'bad' : ''}"><span class="L">${LETTERS[k]}</span><span>${esc(it.k === 'q' ? o.replace(/^[A-D]\)\s*/, '') : o)}</span></div>`).join('')}</div>
        ${it.exp ? _T`<div class="fb ${ok ? 'ok' : 'bad'}"><div class="exl">الشرح</div><div class="ex">${fmtExp(it.exp)}</div></div>` : ''}</div>`; }).join('')}
      <div class="acts lv-acts"><a class="btn" href="#">الرئيسية</a><button class="btn ghost" id="lvback">↩ النتيجة</button></div></main>`;
    bindCtl(); window.scrollTo({ top: 0 });
    $('#lvback').onclick = () => levelResult(set, res);
  }

  // ---------- 🏅 الشارات (تنحسب من نشاط الطالب على جهازه وتتزامن مع حسابه) ----------
  const BADGE_LS = 'qg_badges';
  const BADGES = [
    { id: 'first', i: '✏️', t: _T('البداية'), d: _T('جاوبت أول سؤال'), v: S => S.total, n: 1, u: _T('سؤال'), uk: 'q' },
    { id: 'q100', i: '💯', t: _T('100 سؤال'), d: _T('حليت 100 سؤال'), v: S => S.total, n: 100, u: _T('سؤال'), uk: 'q' },
    { id: 'q500', i: '🚀', t: _T('500 سؤال'), d: _T('حليت 500 سؤال'), v: S => S.total, n: 500, u: _T('سؤال'), uk: 'q' },
    { id: 'q1000', i: '🏔️', t: _T('1000 سؤال'), d: _T('حليت 1000 سؤال'), v: S => S.total, n: 1000, u: _T('سؤال'), uk: 'q' },
    { id: 'sheet1', i: '📄', t: _T('أول ورقة'), d: _T('خلّصت أول قسم أو نموذج كامل'), v: S => S.sheets, n: 1, u: _T('ورقة'), uk: 'p' },
    { id: 'sheet5', i: '📚', t: _T('5 أوراق'), d: _T('خلّصت 5 أقسام أو نماذج'), v: S => S.sheets, n: 5, u: _T('ورقة'), uk: 'p' },
    { id: 'allq', i: '📐', t: _T('بطل الكمي'), d: _T('خلّصت أقسام الكمي الـ14 كلها'), v: S => S.qdone, n: 14, u: _T('قسم'), uk: 's' },
    { id: 'allv', i: '📖', t: _T('بطل اللفظي'), d: _T('خلّصت نماذج اللفظي الـ14 كلها'), v: S => S.vdone, n: 14, u: _T('نموذج'), uk: 'm' },
    { id: 'p90', i: '🎯', t: _T('فوق الـ90'), d: _T('خلّصت قسم بنسبة 90% أو أكثر'), v: S => S.best, n: 90, pct: 1 },
    { id: 'p100', i: '👑', t: _T('العلامة الكاملة'), d: _T('جبت 100% في قسم كامل'), v: S => S.best, n: 100, pct: 1 },
    { id: 'st3', i: '🔥', t: _T('3 أيام ورا بعض'), d: _T('ذاكرت 3 أيام متتالية'), v: S => S.streakMax, n: 3, u: _T('يوم'), uk: 'd' },
    { id: 'st7', i: '⚡', t: _T('أسبوع كامل'), d: _T('ذاكرت 7 أيام متتالية'), v: S => S.streakMax, n: 7, u: _T('يوم'), uk: 'd' },
    { id: 'st30', i: '🌙', t: _T('شهر كامل'), d: _T('ذاكرت 30 يوم متتالي'), v: S => S.streakMax, n: 30, u: _T('يوم'), uk: 'd' },
    { id: 'goal1', i: '⭕', t: _T('هدف اليوم'), d: _T('حققت هدفك اليومي أول مرة'), v: S => S.goalDays, n: 1, u: _T('يوم'), uk: 'd' },
    { id: 'goal7', i: '🎖️', t: _T('ملتزم'), d: _T('حققت هدفك اليومي في 7 أيام'), v: S => S.goalDays, n: 7, u: _T('يوم'), uk: 'd' },
    { id: 'fix20', i: '🩹', t: _T('صياد الأخطاء'), d: _T('صحّحت 20 سؤال كنت غلطان فيها'), v: S => S.fixed, n: 20, u: _T('سؤال'), uk: 'q' },
    { id: 'note10', i: '📒', t: _T('صاحب الدفتر'), d: _T('حفظت 10 أسئلة في دفترك'), v: S => S.marks, n: 10, u: _T('سؤال'), uk: 'q' },
    { id: 'level', i: '🧭', t: _T('عرفت مستواك'), d: _T('سويت اختبار تحديد المستوى'), v: S => S.level, n: 1 },
    { id: 'mock1', i: '🧪', t: _T('أول محاكي'), d: _T('خلّصت أول اختبار محاكي'), v: S => S.mocks, n: 1, u: _T('اختبار'), uk: 't' },
    { id: 'plan', i: '🏁', t: _T('الخطة كاملة'), d: _T('خلّصت خطة المذاكرة كاملة'), v: S => S.planDone, n: 1 },
  ];
  function badgeStats() {
    const D = daysGet(), goal = goalGet(); let total = 0, goalDays = 0, best = 0, run = 0, prev = null;
    Object.keys(D).filter(k => D[k] > 0).sort().forEach(k => { total += D[k]; if (D[k] >= goal) goalDays++; const t = new Date(k + 'T12:00:00').getTime(); run = prev != null && Math.round((t - prev) / 864e5) === 1 ? run + 1 : 1; prev = t; if (run > best) best = run; });
    let qdone = 0, vdone = 0, bestPct = 0;
    for (let i = 1; i <= 14; i++) for (const k of ['q', 'v']) { const p = progGet(k + i); if (p.done || p.best != null) { if (k === 'q') qdone++; else vdone++; } if (p.best != null && p.best > bestPct) bestPct = p.best; }
    const h = histGet(); let fixed = 0; for (const s in h.items) for (const i in h.items[s]) { const e = h.items[s][i]; if (e[0] > 0 && e[2]) fixed++; }
    const st = planState(), plan = PLANS.find(p => p.id === st.id), ex = lsGet('qg_ex_state', null);
    return { total, goalDays, streakMax: best, qdone, vdone, sheets: qdone + vdone, best: bestPct, fixed, marks: marksList().filter(x => x.e.s).length, level: lsGet(LVL_LS, null) ? 1 : 0,
      mocks: ex && ex.tests ? Object.values(ex.tests).filter(t => t && t.status === 'done').length : 0, planDone: plan && !planInfo(plan, st).cur ? 1 : 0 };
  }
  function badgesMerge(rem) { if (!rem || typeof rem !== 'object') return; const B = lsGet(BADGE_LS, {}); let ch = false; for (const k in rem) if (BADGES.some(b => b.id === k) && (!B[k] || rem[k] < B[k])) { B[k] = rem[k]; ch = true; } if (ch) lsSet(BADGE_LS, B); }
  function badgeCheck() {
    if (isFree()) return;   // 🆓 الإنجازات للمشتركين
    let S; try { S = badgeStats(); } catch (e) { return []; }
    const B = lsGet(BADGE_LS, {}), first = !Object.keys(B).length, got = [];
    BADGES.forEach(b => { if (!B[b.id] && b.v(S) >= b.n) { B[b.id] = Date.now(); got.push(b); } });
    if (got.length) { lsSet(BADGE_LS, B); skillsPushSoon(5000);
      setTimeout(() => toast(got.length > 1 ? _T`🏅 حصلت على ${got.length} شارات${first ? '' : _T(' جديدة')}! شوفها في «إنجازاتي»` : _T`🏅 شارة جديدة: ${got[0].t}`), 900); }
    return got;
  }
  let badgeT = 0; function badgeCheckSoon() { clearTimeout(badgeT); badgeT = setTimeout(badgeCheck, 1200); }
  async function renderBadges() {
    document.title = _T('إنجازاتي | Q-Guide');
    if (!skillsPulled) { app.innerHTML = topbar(_T`<span class="ttl">🏅 إنجازاتي</span>`, _T`<a class="ib" href="#" title="الرئيسية">→</a>`) + '<div class="center"><div class="spin" style="margin:0 auto"></div></div>'; bindCtl(); await skillsPull(); if (location.hash !== '#badges') return; }
    badgeCheck();
    const S = badgeStats(), B = lsGet(BADGE_LS, {}), n = BADGES.filter(b => B[b.id]).length;
    const left = b => { const v = Math.max(0, b.v(S)); if (b.pct) return _T`أفضل نتيجة لك ${v}%`; if (b.n === 1) return _T('ما حصلت عليها بعد'); const r = b.n - Math.min(v, b.n); if (EN) { const u = BADGE_U_EN[b.uk] || ['', '']; return `${r} ${r === 1 ? u[0] : u[1]} left`.replace('  ', ' '); } return _T`باقي ${r} ${b.u || ''}`; };
    app.innerHTML = topbar(_T`<span class="ttl">🏅 إنجازاتي</span>`, _T`<a class="ib" href="#" title="الرئيسية">→</a>`) + _T`<main class="wrap badges">
      <div class="bd-top"><h1>إنجازاتي</h1><p>كل شارة تنختم لك تلقائياً لما توصل لها. <b>حصلت على ${n} من ${BADGES.length}</b></p><div class="bd-bar"><i style="width:${Math.round(n * 100 / BADGES.length)}%"></i></div></div>
      <div class="bds">${BADGES.map(b => { const on = !!B[b.id], v = Math.max(0, Math.min(b.v(S), b.n)), p = Math.round(v * 100 / b.n);
        return `<div class="bd ${on ? 'on' : ''}"><span class="bd-st" aria-hidden="true"><span>${b.i}</span></span><b>${b.t}</b><small>${b.d}</small>${on ? `<em>✓ ${fmtDay(B[b.id])}</em>` : `<span class="bd-p"><i style="width:${p}%"></i></span><em class="lk">${left(b)}</em>`}</div>`; }).join('')}</div></main>`;
    bindCtl();
  }

  // ---------- ⭐ دفتري: حفظ الأسئلة + ملاحظات ----------
  const MARK_LS = 'qg_marks';
  const STARSVG = '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M12 3.4l2.6 5.4 5.9.8-4.3 4.1 1.1 5.9L12 16.8l-5.3 2.8 1.1-5.9-4.3-4.1 5.9-.8z" fill="currentColor" style="fill-opacity:var(--sf,0)" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
  const NOTESVG = '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h10l4 4v12H5z"/><path d="M15 4v4h4"/><path d="M8.5 12.5h7M8.5 16h5"/></svg>';
  function marksGet() { return lsGet(MARK_LS, { v: 1, items: {} }); }
  function markOf(src, sidx) { const m = marksGet().items[src]; const e = m && m[sidx]; return e && (e.s || e.n) ? e : null; }
  function markSet(src, sidx, patch) { const M = marksGet(); const m = M.items[src] || (M.items[src] = {}); m[sidx] = Object.assign({ s: 0, n: '' }, m[sidx] || {}, patch, { t: Date.now() }); lsSet(MARK_LS, M); skillsPushSoon(4000); return m[sidx]; }
  function marksList() { const M = marksGet(), out = []; for (const src in M.items) for (const i in M.items[src]) { const e = M.items[src][i]; if (e && (e.s || e.n)) out.push({ src, sidx: +i, e }); } return out; }
  function marksMerge(rem) { if (!rem || !rem.items) return; const M = marksGet(); let ch = false; for (const src in rem.items) { const m = M.items[src] || (M.items[src] = {}); for (const i in rem.items[src]) { const r = rem.items[src][i], l = m[i]; if (r && (!l || (r.t || 0) > (l.t || 0))) { m[i] = r; ch = true; } } } if (ch) lsSet(MARK_LS, M); }
  const setOrder = id => (id[0] === 'q' ? 0 : 100) + (+id.slice(1) || 0);
  async function renderNotes() {
    document.title = _T('دفتري | Q-Guide');
    const back = _T`<a class="ib" href="#" title="الرئيسية">→</a>`;
    app.innerHTML = topbar(_T`<span class="ttl">📒 دفتري</span>`, back) + _T('<div class="center"><div class="spin" style="margin:0 auto 12px"></div><span id="ldmsg">تحميل دفترك…</span></div>');
    bindCtl();
    if (!skillsPulled) await skillsPull();   // دفترك من جهازك الثاني
    const L = marksList().sort((a, b) => setOrder(a.src) - setOrder(b.src) || a.sidx - b.sidx);
    await Promise.all([...new Set(L.map(x => x.src))].map(s => loadSet(s).catch(() => null)));
    if (location.hash !== '#notes') return;
    const h = histGet(), tab = lsGet('qg_ntab', 'all');
    const rows = L.map(x => { const set = cache[x.src]; if (!set) return null; const f = flatItems(set)[x.sidx]; return f ? Object.assign(x, { it: f.it, kind: set.kind, g: set.kind === 'verbal' ? set.groups[f.gi] : null }) : null; }).filter(Boolean);
    const nq = rows.filter(r => r.kind === 'quant').length, nv = rows.length - nq;
    const show = rows.filter(r => tab === 'all' || (tab === 'q') === (r.kind === 'quant'));
    const stat = r => { const e = h.items[r.src] && h.items[r.src][r.sidx]; return !e ? _T('<span class="nb-s">ما حليته بعد</span>') : e[2] ? _T('<span class="nb-s ok">✓ آخر مرة صح</span>') : _T('<span class="nb-s bad">✗ آخر مرة غلط</span>'); };
    app.innerHTML = topbar(_T`<span class="ttl">📒 دفتري</span>`, back) + _T`<main class="wrap notes">
      <div class="nb-top"><div><h1>دفتري</h1><p>الأسئلة اللي حفظتها ⭐ وملاحظاتك عليها. ارجع لها قبل الاختبار، أو تدرّب عليها كأنها قسم.</p></div>
        <div class="nb-go">${nq ? _T`<a class="btn sm" href="#t-star-q">🎯 تدرّب على أسئلة الكمي <small>${nq}</small></a>` : ''}${nv ? _T`<a class="btn sm" href="#t-star-v">🎯 تدرّب على أسئلة اللفظي <small>${nv}</small></a>` : ''}</div></div>
      ${rows.length ? _T`<div class="tabs nb-tabs" role="tablist"><button data-t="all" class="${tab === 'all' ? 'on' : ''}">الكل <small>${rows.length}</small></button><button data-t="q" class="${tab === 'q' ? 'on' : ''}">الكمي <small>${nq}</small></button><button data-t="v" class="${tab === 'v' ? 'on' : ''}">اللفظي <small>${nv}</small></button></div>` : ''}
      <div class="nbs">${show.length ? show.map(r => _T`<article class="nb ${r.kind}">
        <div class="nb-h"><b>${SET_NAME(r.src)}</b><span class="mut">سؤال ${r.sidx + 1}</span>${stat(r)}<span class="sp"></span><button type="button" class="mk st ${r.e.s ? 'on' : ''}" data-star="${r.src}:${r.sidx}" title="${r.e.s ? _T('شيله من الدفتر') : _T('احفظه في الدفتر')}" aria-label="نجمة">${STARSVG}</button></div>
        <div class="nb-q">${r.kind === 'quant' ? _T`<img src="${r.it.img}" alt="سؤال ${r.sidx + 1}" loading="lazy">` : `${r.g && r.g.kind === 'passage' ? `<div class="mut nb-pt">📄 ${esc(r.g.title)}</div>` : ''}<p class="ltr">${esc(r.it.q)}</p>`}</div>
        <textarea class="nb-n" dir="auto" data-src="${r.src}" data-i="${r.sidx}" maxlength="600" rows="2" placeholder="أضف ملاحظة على السؤال…">${esc(r.e.n || '')}</textarea>
        <a class="nb-open" href="#${r.src}@${r.sidx}">افتح السؤال مع الشرح ←</a></article>`).join('') : _T`<div class="sum nb-empty"><div style="font-size:42px">📒</div><h2>دفترك فاضي</h2><p class="mut">وأنت تحل، اضغط ⭐ على أي سؤال تبي ترجع له، أو اكتب ملاحظتك عليه من زر 📝. كل شي ينحفظ هنا تلقائياً.</p><a class="btn gold" href="#">ابدأ الحل</a></div>`}</div></main>`;
    bindCtl();
    document.querySelectorAll('.nb-tabs button').forEach(b => b.onclick = () => { lsSet('qg_ntab', b.dataset.t); renderNotes(); });
    document.querySelectorAll('[data-star]').forEach(b => b.onclick = () => { const [src, i] = b.dataset.star.split(':'); const c = markOf(src, +i); const on = !(c && c.s); markSet(src, +i, { s: on ? 1 : 0 }); b.classList.toggle('on', on); toast(on ? _T('⭐ رجع للدفتر') : _T('انشالت النجمة') + (c && c.n ? _T(' (الملاحظة باقية)') : '')); });
    document.querySelectorAll('.nb-n').forEach(t => { let tm = 0; t.oninput = () => { clearTimeout(tm); tm = setTimeout(() => markSet(t.dataset.src, +t.dataset.i, { n: t.value.trim() }), 500); }; });
  }

  // ---------- 🎯 صفحة نقاط القوة والضعف ----------
  function lvl(p, n) { if (n < 3) return { c: 'na', t: _T('بحاجة لمزيد من الأسئلة') }; if (p >= 80) return { c: 'ok', t: _T('قوي 💪') }; if (p >= 60) return { c: 'mid', t: _T('متوسط') }; return { c: 'bad', t: _T('يحتاج تركيز 🎯') }; }
  function skillsBarsHtml(agg, compact) {
    if (!agg) return compact ? _T('<h4>🎯 المهارات</h4><div class="mut" style="margin-bottom:8px">لا يوجد سجل بعد</div>') : '';
    const rows = TOPIC_ORDER.filter(t => agg[t] && (agg[t].w + agg[t].r)).map(t => { const a = agg[t], n = a.w + a.r, p = Math.round(a.r * 100 / n), L = lvl(p, n); return _T`<div class="skrow ${L.c}"><span class="ic">${TOPICS[t].i}</span><span class="nm">${TOPICS[t].t}<small>${TOPICS[t].k === 'quant' ? _T('الكمي') : _T('اللفظي')} · ${n} إجابة · ${a.wrongNow} خطأ حالي</small></span><span class="bar"><i style="width:${p}%"></i></span><b class="pct">${p}%</b><span class="lv">${L.t}</span>${compact ? '' : _T`<a class="btn sm ${L.c === 'bad' ? 'gold' : 'ghost'}" href="#t-${t}">تدرّب</a>`}</div>`; }).join('');
    return (compact ? _T('<h4>🎯 المهارات (من سجل الطالب)</h4>') : '') + (rows ? `<div class="sk">${rows}</div>` : `<div class="mut">${compact ? _T('لا يوجد سجل بعد') : ''}</div>`);
  }
  async function renderSkills() {
    document.title = _T('نقاط القوة والضعف | Q-Guide');
    app.innerHTML = topbar(_T`<span class="ttl">🎯 نقاط القوة والضعف</span>`, _T`<a class="ib" href="#" title="الرئيسية">→</a>`) + _T('<div class="center"><div class="spin" style="margin:0 auto 12px"></div><span id="ldmsg">تحليل إجاباتك…</span></div>');
    bindCtl();
    if (!manifest) { try { manifest = await (await fetch('/p/data/manifest.json')).json(); } catch (e) {} }
    let h = await histMigrate(m => { const e = $('#ldmsg'); if (e) e.textContent = m; });
    h = await skillsPull();
    const agg = histAgg(h); const tot = (manifest && manifest.topics) || {};
    const done = TOPIC_ORDER.filter(t => agg[t].w + agg[t].r);
    const weak = done.map(t => ({ t, n: agg[t].w + agg[t].r, p: Math.round(agg[t].r * 100 / (agg[t].w + agg[t].r)) })).filter(x => x.n >= 3 && x.p < 80).sort((a, b) => a.p - b.p).slice(0, 3);
    const strong = done.map(t => ({ t, n: agg[t].w + agg[t].r, p: Math.round(agg[t].r * 100 / (agg[t].w + agg[t].r)) })).filter(x => x.n >= 3 && x.p >= 80).sort((a, b) => b.p - a.p).slice(0, 3);
    const wrongQ = Object.keys(h.items).filter(k => k[0] === 'q').reduce((a, k) => a + Object.values(h.items[k]).filter(e => !e[2]).length, 0);
    const wrongV = Object.keys(h.items).filter(k => k[0] === 'v').reduce((a, k) => a + Object.values(h.items[k]).filter(e => !e[2]).length, 0);
    const total = done.reduce((a, t) => a + agg[t].w + agg[t].r, 0);
    const card = (t) => _T`<a class="tcard ${TOPICS[t].k}" href="#t-${t}"><span class="ic">${TOPICS[t].i}</span><b>${TOPICS[t].t}</b><small>${tot[t] || '—'} سؤال · ${TOPICS[t].k === 'quant' ? _T('الكمي') : _T('اللفظي')}</small>${agg[t].w + agg[t].r ? `<span class="mini ${lvl(Math.round(agg[t].r * 100 / (agg[t].w + agg[t].r)), agg[t].w + agg[t].r).c}">${Math.round(agg[t].r * 100 / (agg[t].w + agg[t].r))}%</span>` : ''}</a>`;
    app.innerHTML = topbar(_T`<span class="ttl">🎯 نقاط القوة والضعف</span>`, _T`<a class="ib" href="#" title="الرئيسية">→</a>`) + _T`<main class="wrap skills">
      <div class="hero sk"><div><h1>تحليل مهاراتك</h1><p>${total ? _T`حلّلنا <b>${total}</b> إجابة من كل اختباراتك (الأقسام، النماذج، التدريب الموجّه). كل ما حليت أكثر صار التحليل أدق.` : _T('ابدأ بحل أي قسم من الكمي أو اللفظي، وبعدها تظهر لك هنا المواضيع اللي تقوى فيها واللي تحتاج تركيز.')}</p></div></div>
      ${covOn() ? COV_SPIN : ''}
      ${weak.length ? _T`<h2 class="h2">🎯 ركّز على هذي المواضيع</h2><div class="focus">${weak.map(x => _T`<a class="fc bad" href="#t-${x.t}"><span class="ic">${TOPICS[x.t].i}</span><span><b>${TOPICS[x.t].t}</b><small>${x.p}% صحيحة من ${x.n} إجابة · ${agg[x.t].wrongNow} سؤال خطأ حالياً</small></span><span class="btn sm gold">تدرّب الآن</span></a>`).join('')}</div>` : ''}
      ${strong.length ? _T`<h2 class="h2">💪 نقاط قوتك</h2><div class="focus">${strong.map(x => _T`<a class="fc ok" href="#t-${x.t}"><span class="ic">${TOPICS[x.t].i}</span><span><b>${TOPICS[x.t].t}</b><small>${x.p}% صحيحة من ${x.n} إجابة</small></span><span class="btn sm ghost">حافظ عليها</span></a>`).join('')}</div>` : ''}
      <h2 class="h2">🔁 مراجعة أخطائي</h2>
      <div class="wb two">
        <a class="mock ${wrongQ ? '' : 'dim'}" href="#t-wrong-q"><span><b>📐 أخطائي في الكمي</b><br><span class="mut">${wrongQ ? (EN ? enN(wrongQ, 'question', 'questions') : wrongQ + ' سؤال') + _T(' آخر إجابة لك فيه كانت خطأ — حلّها من جديد مع الشرح') : _T('ما فيه أخطاء محفوظة حالياً')}</span></span><span class="btn">${wrongQ || 0} ${EN ? '→' : '←'}</span></a>
        <a class="mock ${wrongV ? '' : 'dim'}" href="#t-wrong-v"><span><b>📖 أخطائي في اللفظي</b><br><span class="mut">${wrongV ? (EN ? enN(wrongV, 'question', 'questions') : wrongV + ' سؤال') + _T(' آخر إجابة لك فيه كانت خطأ — حلّها من جديد مع الترجمة والشرح') : _T('ما فيه أخطاء محفوظة حالياً')}</span></span><span class="btn">${wrongV || 0} ${EN ? '→' : '←'}</span></a>
      </div>
      ${done.length ? _T`<h2 class="h2">📊 كل المواضيع</h2>${skillsBarsHtml(agg, false)}` : ''}
      <h2 class="h2">📚 تدريب حسب الموضوع</h2>
      <p class="mut" style="margin:-4px 0 10px">اختبارات تحتوي على نوع واحد فقط من الأسئلة، مجمّعة من كل النماذج الـ14:</p>
      <div class="tgrid">${TOPIC_ORDER.filter(t => TOPICS[t].k === 'verbal').map(card).join('')}</div>
      <div class="tgrid">${TOPIC_ORDER.filter(t => TOPICS[t].k === 'quant').map(card).join('')}</div>
      <p class="mut" style="font-size:13px;margin-top:14px">ℹ️ تدريب المواضيع ومراجعة الأخطاء يدخل في تحليل مهاراتك فقط ولا يُحتسب في لوحة الصدارة. سجلّك محفوظ على جهازك ومتزامن مع حسابك.</p>
    </main>`;
    bindCtl(); if (covOn()) covPaint();
  }
  // ---------- 📖 قاموس الكلمات ----------
  async function renderVocab(model) {
    document.title = _T('قاموس الكلمات | Q-Guide');
    app.innerHTML = topbar(_T`<span class="ttl">📖 قاموس الكلمات</span>`, _T`<a class="ib" href="#" title="الرئيسية">→</a>`) + _T('<div class="center"><div class="spin" style="margin:0 auto 12px"></div><span id="ldmsg">تحميل القاموس…</span></div>');
    bindCtl(); await loadVocab();
    let rows = [], title = '';
    if (model) {
      let set; try { set = await loadSet(model); } catch (e) { app.innerHTML = topbar('', `<a class="ib" href="#vocab">→</a>`) + _T('<div class="center">تعذّر فتح النموذج. <a href="#vocab">رجوع</a></div>'); return; }
      title = set.title + ' · ' + set.sub.split(' · ').pop();
      const seen = new Set(); const add = (txt, where) => { for (const m of (txt || '').matchAll(/[A-Za-z][A-Za-z'’]*/g)) { const w = m[0].toLowerCase().replace(/’/g, "'").replace(/'s$/, ''); if (seen.has(w) || STOP.has(w) || w.length < 3) continue; const ar = vocLook(w); if (!ar) continue; seen.add(w); rows.push([w, ar, where]); } };
      set.groups.forEach(g => { const where = g.kind === 'passage' ? _T('قطعة: ') + g.title : (EN ? g.title : g.ar || g.title); if (g.kind === 'passage') add(g.passage, where); g.items.forEach(it => add(it.q + ' ' + it.opts.join(' '), where)); });
    } else { rows = Object.keys(VOC).filter(w => !STOP.has(w) && w.length > 2).sort().map(w => [w, VOC[w], '']); title = _T('كل الكلمات (') + rows.length + ')'; }
    const tabs = _T`<div class="vtabs"><a class="${model ? '' : 'on'}" href="#vocab">الكل</a>${Array.from({ length: 14 }, (_, i) => _T`<a class="${model === 'v' + (i + 1) ? 'on' : ''}" href="#vocab-v${i + 1}">نموذج ${i + 1}</a>`).join('')}</div>`;
    app.innerHTML = topbar(_T`<span class="ttl">📖 قاموس الكلمات</span><span class="sp"></span><button class="ib" id="prn" title="طباعة / حفظ PDF">🖨️</button>`, _T`<a class="ib" href="#" title="الرئيسية">→</a>`) + _T`<main class="wrap vocab">
      <div class="hero sk"><div><h1>قاموس الكلمات</h1><p>ترجمة كل كلمة جديدة تمرّ عليك في النماذج اللفظية (${Object.keys(VOC).length} كلمة). اختر نموذجاً لتظهر كلماته بترتيب ورودها، أو ابحث عن أي كلمة. تقدر تطبع القائمة أو تحفظها PDF من زر 🖨️.</p></div></div>
      ${tabs}
      <div class="vsearch"><input id="vq" class="ltr" placeholder="ابحث عن كلمة… search" autocomplete="off"><span class="mut" id="vn"></span></div>
      <h2 class="h2 vt">${esc(title)}</h2>
      <div class="vlist" id="vl"></div></main>`;
    bindCtl();
    const vl = $('#vl'), vn = $('#vn'), vq = $('#vq'); let lastWhere = '';
    const paint = () => { const q = vq.value.trim().toLowerCase(); const list = q ? rows.filter(r => r[0].indexOf(q) >= 0 || r[1].indexOf(q) >= 0) : rows; vn.textContent = EN ? enN(list.length, 'word', 'words') : list.length + ' كلمة';   // i18n:skip
     lastWhere = '';
      vl.innerHTML = list.slice(0, 1500).map(r => { let hd = ''; if (model && r[2] !== lastWhere) { lastWhere = r[2]; hd = `<div class="vh">${esc(r[2])}</div>`; } return hd + `<div class="vr"><b class="ltr">${esc(r[0])}</b><span>${esc(r[1])}</span>${sayBtn(r[0], 'en', '', 'sm')}</div>`; }).join('') + (list.length > 1500 ? _T`<div class="mut" style="padding:10px">… ابحث لعرض المزيد (${list.length - 1500} كلمة أخرى)</div>` : ''); };
    vq.oninput = paint; paint();
    $('#prn').onclick = () => window.print();
  }

  // i18n:off — صفحات المشرفين تبقى عربي (ما تنلف بـ _T)
  // ---------- 🎬 استوديو تيك توك (للمشرفين) ----------
  const ST = { tab: lsGet('qg_stab', 'q'), f: 'all', rf: 'all', rv: null, sts: null, pen: null, reveal: false, panel: true, ui: true, land: false };
  const STL = ['a', 'b', 'c', 'd'];
  function stFont() { if (document.getElementById('stfont')) return; const l = document.createElement('link'); l.id = 'stfont'; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Baloo+Bhaijaan+2:wght@600;700;800&display=swap'; document.head.appendChild(l); }
  async function stData() {   // 📚 v133: سكربتات «✍️ شرح» المكتوبة تجي من الـ API لو موجودة (تغلب اللي داخل studio.bin): تعديل السكربت يطلع بدون مفتاح البيانات
    const d = await loadSet('studio');
    if (!d.__so) { d.__so = 1; try { const M = JSON.parse((await admCall({ op: 'adm_xa', f: 'st-say' })).t || '{}'); [['q', d.quant], ['v', d.verbal]].forEach(([k, a]) => (a || []).forEach(it => { if (M[k + it.n]) it.say = M[k + it.n]; })); } catch (e) {} }
    return d;
  }
  // 🎬 حالة كل سؤال (طلب المالك 15 نوفمبر 2026): تم التصوير ← جاهز للنشر ← تم النشر — في قاعدة البيانات (جدول studio في الـ API، مع وقت كل مرحلة) ومشتركة بين المشرفين
  const ST_ST = [['film', '🎬', 'تم التصوير', 'تصوّر'], ['ready', '📦', 'جاهز للنشر', 'جاهز'], ['post', '📢', 'تم النشر', 'نُشر']];
  const stOf = k => (ST.sts && ST.sts[k] && ST.sts[k].st) || '', stIx = s => ST_ST.findIndex(x => x[0] === s);
  async function stPosted(force) { if (ST.sts && !force) return ST.sts; try { const r = await admCall({ op: 'adm_studio_list' }); ST.sts = {}; (r.st || (r.posted || []).map(x => Object.assign({ st: 'post' }, x))).forEach(x => ST.sts[x.k] = x); } catch (e) { ST.sts = ST.sts || {}; } return ST.sts; }
  // 📝 مراجعة سكربتات «✍️ شرح» (المالك، v133): تعتمد السكربت أو تكتب ملاحظتك — في الـ API (جدول xa_rev، المفتاح st:q12) وتوصل Claude، وردّه يطلع تحتها
  async function stRev(force) { if (!isOwner()) return null; if (ST.rv && !force) return ST.rv; try { const r = await admCall({ op: 'adm_xa_rev', p: 'st:' }); ST.rv = {}; (r.rows || []).forEach(x => { ST.rv[x.k.slice(3)] = x; }); } catch (e) { ST.rv = ST.rv || {}; } return ST.rv; }
  const stRvOf = k => { const R = ST.rv && ST.rv[k]; return R ? R.st || '' : ''; };
  function stRevPaint(k, it) {
    const el = $('#rprv'); if (!el) return; const R = (ST.rv || {})[k], st = R ? R.st || '' : '', has = !!stSayOf(it);
    el.innerHTML = `<div class="rp-lbl">📝 مراجعة سكربت الشرح</div>
      <div class="rp-hint">${has ? 'سكربت هذا السؤال يطلع في قالب ✍️ شرح (شريط السكربت). اعتمده، أو اكتب ملاحظتك وتوصلني مباشرة، وتعديلي يطلع هنا.' : 'هذا السؤال ما له سكربت مكتوب: يتولد تلقائي من الترجمة والشرح.'}</div>
      <div class="rvst rv-${st || 'none'}">${st === 'ok' ? '✓ معتمد' : st === 'note' ? '✍️ ملاحظتك وصلتني، أشتغل عليها' : st === 'done' ? '✓ عدّلته حسب ملاحظتك' : 'ما راجعته للحين'}</div>
      ${R && R.reply ? `<div class="rvrp"><b>${st === 'done' ? 'تعديلي:' : 'ردّي قبل:'}</b> ${esc(R.reply)}</div>` : ''}
      <textarea id="rvnote" rows="3" placeholder="ملاحظتك على السكربت (مثال: السطر 3 طويل، أو غيّر المثال)">${esc(R && st !== 'ok' ? R.note || '' : '')}</textarea>
      <div class="rp-chb"><button type="button" class="btn" id="rvok">${st === 'ok' ? '✓ معتمد · ألغِ' : '✓ أعتمد السكربت'}</button><button type="button" class="btn ghost" id="rvsave">✍️ أرسل الملاحظة</button></div><div class="rvsv" id="rvsv" aria-live="polite"></div>`;
    const put = async (body, msg) => { try { const r = await admCall(Object.assign({ op: 'adm_xa_rev_set', k: 'st:' + k }, body)); if (r.row) ST.rv[k] = r.row; else delete ST.rv[k]; stRevPaint(k, it); const s = $('#rvsv'); if (s) s.textContent = msg; } catch (e) { toast(e.message); } };
    $('#rvok').onclick = () => put({ st: st === 'ok' ? '' : 'ok' }, st === 'ok' ? 'شلت الاعتماد' : '✓ اعتمدت السكربت');
    $('#rvsave').onclick = () => { const v = $('#rvnote').value.trim(); put({ note: v, txt: ((stSayOf(it) || [])[0] || {}).t || '' }, v ? '✓ انحفظت ووصلتني' : '✓ انشالت الملاحظة'); };
  }
  async function stSet(k, st) { try { const r = await admCall({ op: 'adm_studio_set', k, st }); if (st) ST.sts[k] = r.row || { k, st, by_email: auth.email, at: Date.now() }; else delete ST.sts[k]; return true; } catch (e) { toast(e.message); return false; } }
  function stRandom(kind, data, except) {   // 🎲 ما تصوّر — ومقطع التحدي بالكمي: من اللي فيه رسمة أول
    const all = stList(kind, data, stTpl() === 'ch'), left = all.filter(x => !stOf(kind + x.n) && x.n !== except), fig = kind === 'q' && stTpl() === 'ch' ? left.filter(x => x.ch && x.ch.f) : [];
    const pool = fig.length ? fig : left.length ? left : all; return pool[Math.floor(Math.random() * pool.length)].n;
  }
  async function renderStudio() {
    document.title = 'استوديو تيك توك | Q-Guide'; stFont();
    app.innerHTML = admTop('studio'); bindCtl(); $('#admref').onclick = () => { ST.sts = null; ST.rv = null; renderStudio(); };
    let data; try { [data] = await Promise.all([stData(), stPosted(), ADM.role ? null : admLoadStaff().catch(() => null)]); } catch (e) { const a = $('#adm'); if (a) a.innerHTML = `<div class="sum">تعذّر التحميل: ${esc(e.message)}</div>`; return; }
    await stRev();
    if (location.hash !== '#studio') return;
    app.innerHTML = admTop('studio'); bindCtl(); $('#admref').onclick = () => { ST.sts = null; ST.rv = null; renderStudio(); };
    paintStudio(data);
  }
  function paintStudio(data) {
    // 🎯 مقطع التحدي: 📐 الكمي (اللي فيه رسمة أول = الأساس) · 🔗 تجميعات التناظر · 🏆 نتائج طلابنا · 📁 اكتب كلمة — ✍️ شرح: التناظر والكمي مثل قبل
    const W = $('#adm'); if (!W) return; const ez = stTpl() === 'ch', tabs = ez ? ['q', 'c', 'r', 'f'] : ['v', 'q'];
    const k = tabs.includes(ST.tab) ? ST.tab : 'q', list = stList(k, data, ez), N = list.length;   // تبويب قديم (التناظر) → الكمي: هو الأساس
    const cnt = { film: 0, ready: 0, post: 0 }; list.forEach(x => { const s = stOf(k + x.n); if (s) cnt[s]++; });
    const left = N - cnt.film - cnt.ready - cnt.post, pc = c => (c * 100 / N).toFixed(2);
    const F = [['all', 'الكل'], ['none', 'ما تصوّر'], ...ST_ST.map(([s, ic, t]) => [s, ic + ' ' + t])]; if (!F.some(f => f[0] === ST.f)) ST.f = 'all';
    const RV = !ez && (k === 'v' || k === 'q') && isOwner() && ST.rv, RVF = [['all', 'الكل'], ['none', 'ما راجعتها'], ['note', '✍️ ملاحظاتك'], ['done', '🔁 عدّلتها'], ['ok', '✓ معتمدة']];
    if (!RVF.some(f => f[0] === ST.rf)) ST.rf = 'all';
    const rvN = s => list.filter(x => stRvOf(k + x.n) === (s === 'none' ? '' : s)).length;
    const items = list.filter(x => (ST.f === 'all' || (ST.f === 'none' ? !stOf(k + x.n) : stOf(k + x.n) === ST.f)) && (!RV || ST.rf === 'all' || stRvOf(k + x.n) === (ST.rf === 'none' ? '' : ST.rf)));
    const RVM = { ok: '<i class="rvm ok" title="السكربت معتمد">✓</i>', note: '<i class="rvm note" title="ملاحظتك على السكربت">✍️</i>', done: '<i class="rvm done" title="عدّلته حسب ملاحظتك">🔁</i>' };
    const nm = e => esc(String(e || '').split('@')[0]);
    const TABN = { v: '🔗 التناظر اللفظي', q: '📐 الكمي', c: '🔗 تجميعات التناظر', r: '🏆 نتائج طلابنا', f: '📁 اكتب كلمة' };
    const HINT = { q: ez ? ' · مرتبة: اللي فيه رسمة أول (🖼)، وقبلها اللي أغلب الطلاب غلطوا فيه فعلاً (⚠️)' : '', v: '',
      c: ' · كل تجميعة 3 أسئلة تناظر · اللي تكررت فعلاً في أكثر من نموذج (🔁) أول', r: ' · نتائج حقيقية، أصحابها موافقين تنعرض، بدون اسم ولا رقم', f: ' · المقطع يقول «اكتب كلمة»، وأنت ترسل رابط الملف في رسائل تيك توك لكل اللي كتبها' };
    const RND = { q: '🎲 سؤال عشوائي ما تصوّر', v: '🎲 سؤال عشوائي ما تصوّر', c: '🎲 تجميعة ما تصوّرت' };
    const tile = x => {
      if (k === 'c') return `<span class="qn ar">تجميعة ${x.n}${x.rp ? ' · 🔁 تتكرر' : ''}</span><span class="pv pv3 ltr">${x.items.map(y => `<b>${esc(y.q)}</b>`).join('')}</span>`;
      if (k === 'r') return `<span class="qn ar">${x.fem ? 'طالبة' : 'طالب'} · ${x.sc}</span><span class="pi pr"><img src="/assets/results/r${x.sc}.jpg" alt="" loading="lazy"></span>`;
      if (k === 'f') return `<span class="qn ar">اكتب «${esc(chKw())}»</span><span class="pv pf">📁 ملف ${x.count} سؤال تناظر تتكرر في الاختبار، مع معنى كل كلمة</span>`;
      const c = x.ch || {}, mk = ez && k === 'q' ? (c.tr ? ' · ⚠️' : '') + (c.f ? ' · 🖼' : '') : '';
      return `<span class="qn">Q ${x.n}${mk}${RV ? RVM[stRvOf(k + x.n)] || '' : ''}</span>${k === 'v' ? `<span class="pv ltr">${esc(x.q)}</span>` : `<span class="pi"><img src="${x.img}" alt="" loading="lazy"></span>`}`;
    };
    W.innerHTML = `<div class="sth">
        <div class="seg">${tabs.map(t => `<button data-k="${t}" class="${k === t ? 'on' : ''}">${TABN[t]} <small>${t === k ? N : stList(t, data, ez).length}</small></button>`).join('')}</div>
        <div class="stp"><div class="stp-t"><b>نُشر ${cnt.post}</b> من ${N} · 📦 جاهز ${cnt.ready} · 🎬 تصوّر ${cnt.film} · باقي ${left}</div><div class="stp-b"><i class="sp" style="width:${pc(cnt.post)}%"></i><i class="sr" style="width:${pc(cnt.ready)}%"></i><i class="sf" style="width:${pc(cnt.film)}%"></i></div></div>
        ${RND[k] ? `<button class="btn gold" id="strnd">${RND[k]}</button>` : ''}
      </div>
      <div class="stf2"><div class="chips">${F.map(([f, t]) => `<button data-f="${f}" class="${ST.f === f ? 'on' : ''}">${t}</button>`).join('')}</div><span class="mut">اضغط ${k === 'c' ? 'أي تجميعة' : k === 'r' ? 'أي نتيجة' : k === 'f' ? 'المقطع' : 'أي سؤال'} لفتحه بوضع التصوير${HINT[k]} · الحالة (تم التصوير ← جاهز للنشر ← تم النشر) مشتركة بين كل المشرفين عشان ما يتكرر المقطع.</span></div>
      ${RV ? `<div class="strv"><b>📝 مراجعة سكربتات الشرح</b><div class="rvchips">${RVF.map(([f, tt]) => `<button data-rf="${f}" class="${ST.rf === f ? 'on' : ''}">${tt} <small>${f === 'all' ? list.length : rvN(f)}</small></button>`).join('')}</div><span class="mut">افتح أي سؤال: لوحته فيها «📝 مراجعة سكربت الشرح». ملاحظتك توصلني مباشرة، وتعديلي يطلع تحتها.</span></div>` : ''}
      ${ez && isOwner() ? '<div class="strv go"><b>📝 سكربتات الشرح المكتوبة تراجعها من قالب «✍️ شرح»</b><button class="btn ghost" id="strvgo">✍️ افتح قالب الشرح وراجع</button></div>' : ''}
      <div class="stg${k === 'c' || k === 'f' ? ' stg-t' : ''}">${items.map(x => { const P = ST.sts[k + x.n], s = P ? P.st : '', d = ST_ST[stIx(s)]; return `<a class="stc${d ? ' s-' + s : ''}" href="#studio-${k}-${x.n}">${tile(x)}<span class="ft">${d ? `<span class="ok">${d[1]} ${d[2]}</span><small>${nm(P.by_email)} · ${fmtD(P.at)}</small>` : '<span class="rd">جاهز للتصوير</span>'}</span></a>`; }).join('') || '<div class="sempty" style="grid-column:1/-1">لا توجد مقاطع هنا</div>'}</div>`;
    W.querySelectorAll('.seg button').forEach(b => b.onclick = () => { ST.tab = b.dataset.k; lsSet('qg_stab', ST.tab); paintStudio(data); });
    W.querySelectorAll('.chips button').forEach(b => b.onclick = () => { ST.f = b.dataset.f; paintStudio(data); });
    W.querySelectorAll('.rvchips button').forEach(b => b.onclick = () => { ST.rf = b.dataset.rf; paintStudio(data); });
    if ($('#strvgo')) $('#strvgo').onclick = () => { lsSet('qg_sttpl', 'ex'); ST.tab = 'q'; lsSet('qg_stab', 'q'); paintStudio(data); };
    if ($('#strnd')) $('#strnd').onclick = () => { location.hash = `studio-${k}-${stRandom(k, data)}`; };
  }
  // 🎬 بطاقة التصوير: اللوحة جنبها، أو «🎥 وضع التصوير» = البطاقة بالنص والأدوات عمودين حولها:
  // يمين = الكتابة (قلم · تظليل · نص · ممحاة · السماكة · الألوان) · يسار = الأوامر (تراجع · مسح · الإجابة · التنقل · النشر · إخفاء · اللوحة)
  // الجوال بالطول: صف فوق وصف تحت عشان البطاقة تبقى كبيرة · «👁 إخفاء» = البطاقة لحالها للتصوير النظيف (⋯ يرجّع الأدوات)
  const ST_COLS = ['#D62828', '#1F5FBF', '#111111', '#1B9E63', '#E9A23B'];
  const ST_TOOLS = [['pen', '✎', 'قلم'], ['hl', '▬', 'تظليل'], ['text', 'T', 'نص'], ['eraser', '◌', 'ممحاة']];
  const ST_W = [['2.6', '─', 'رفيع', 'خط رفيع · نص عادي'], ['5', '━', 'عريض', 'خط عريض · نص كبير']];
  const SI = d => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ST_IC = {   // أيقونات العمودين (Lucide)
    pen: SI('<path d="M21.17 6.81a1 1 0 0 0-3.99-3.99L3.84 16.17a2 2 0 0 0-.5.83l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5z"/><path d="m15 5 4 4"/>'),
    hl: SI('<path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>'),
    text: SI('<path d="M4 7V4h16v3"/><path d="M9 20h6"/><path d="M12 4v16"/>'),
    eraser: SI('<path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/>'),
    '2.6': SI('<path d="M4 12h16" stroke-width="1.6"/>'), '5': SI('<path d="M4 12h16" stroke-width="4.6"/>'),
    undo: SI('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'),
    clear: SI('<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M10 11v6"/><path d="M14 11v6"/>'),
    ans: SI('<circle cx="12" cy="12" r="10"/><path d="m8.5 12.2 2.4 2.4 4.6-4.8"/>'),
    prev: SI('<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>'), next: SI('<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>'),   // الاتجاه عربي: السابق ← يمين · التالي ← يسار (مثل أسهم الكيبورد)
    rnd: SI('<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 8h.01"/><path d="M16 8h.01"/><path d="M12 12h.01"/><path d="M8 16h.01"/><path d="M16 16h.01"/>'),
    play: SI('<path d="M7 4.5v15l12.5-7.5z"/>'), reset: SI('<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1"/><path d="M3.5 4v4.6h4.6"/>'),
    film: SI('<rect x="2.5" y="6" width="13.5" height="12" rx="2.5"/><path d="m16 10.5 5.5-3.2v9.4L16 13.5"/>'), ready: SI('<path d="M12 15V4"/><path d="m7.5 8.5 4.5-4.5 4.5 4.5"/><path d="M4 14.5V19a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4.5"/>'),
    post: SI('<rect x="3" y="3" width="18" height="18" rx="3"/>'), posted: SI('<rect x="3" y="3" width="18" height="18" rx="3"/><path d="m8.5 12.2 2.4 2.4 4.6-4.8"/>'),
    hide: SI('<path d="M10.73 5.08A10.74 10.74 0 0 1 21.94 11.65a1 1 0 0 1 0 .7 10.75 10.75 0 0 1-1.44 2.49"/><path d="M14.08 14.16a3 3 0 0 1-4.24-4.24"/><path d="M17.48 17.5a10.75 10.75 0 0 1-15.42-5.15 1 1 0 0 1 0-.7 10.75 10.75 0 0 1 4.45-5.14"/><path d="m2 2 20 20"/>'),
    panel: SI('<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M9 3v18"/>'),
    land: SI('<rect x="2" y="6" width="20" height="12" rx="2.5"/>'),
    say: SI('<path d="M5 5h14v10h-8l-4 4v-4H5z"/><path d="M8.5 8.8h7M8.5 11.6h4.5"/>')
  };
  // 🔤 ترجمة الكلمة بالضغط: كل طرف من التناظر وحدة، ترجمته من ترجمة السؤال نفسه (ar) · غيره من القاموس · وخيارات المقارنة في الكمي
  const ST_PHRASE = { 'a is greater': 'A أكبر', 'b is greater': 'B أكبر', equal: 'متساويتان', 'not enough information': 'المعطيات غير كافية', mango: 'مانجو', lemon: 'ليمون', banana: 'موز', peach: 'خوخ', oats: 'شوفان', 'south-west': 'جنوب غرب', 'south-east': 'جنوب شرق', 'north-east': 'شمال شرق', 'north-west': 'شمال غرب' };
  const stTw = (w, ar) => `<span class="tw" data-ar="${esc(ar)}">${esc(w)}</span>`;
  function stTr(en, ar) {   // "SELECT : CHOOSE" + "ينتقي : يختار" → SELECT و CHOOSE ينضغطون
    const a = String(en || '').split(':'), b = ar ? String(ar).split(':') : [];
    return a.map((part, i) => {
      const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(part), w = m[2]; if (!/[A-Za-z]/.test(w)) return esc(part);
      const tr = (b.length === a.length && b[i].trim()) || ST_PHRASE[w.toLowerCase()] || (/^[A-Za-z][A-Za-z'’-]*$/.test(w) ? vocLook(w) : '');
      if (tr) return m[1] + stTw(w, tr) + m[3];
      return m[1] + w.split(/([A-Za-z][A-Za-z'’]*)/).map((x, j) => { if (!(j % 2)) return esc(x); const t = STOP.has(x.toLowerCase()) ? '' : vocLook(x); return t ? stTw(x, t) : esc(x); }).join('') + m[3];
    }).join(':');
  }
  // 🃏 البطاقة نفسها (صفحة التصوير + شاشة التسجيل) · land = بالعرض (16:9) · .tk-cta = بطاقة رقم الواتساب، تطلع على آخر سطر في السكربت (.tk.cta)
  const ST_WA = '050 800 3683';   // رقم الاشتراك بالواتساب (طلب المالك، 15 نوفمبر 2026)
  const ST_PH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const ST_SITE = 'Q-Guide<i>.online</i>';
  function stCard(kind, it, n, land) {
    const itAr = it.ar || {};
    const opts = it.opts.map((o, i) => `<div class="tk-o" data-i="${i}"><span class="tk-l">${STL[i]}</span><span class="tk-t">${stTr(o, (itAr.o || [])[i])}</span></div>`).join('');
    const q = kind === 'v' ? `<div class="tk-kind">Analogy · التناظر اللفظي</div><div class="tk-qv">${stTr(it.q, itAr.q)}</div>` : `<div class="tk-kind">Quant · القسم الكمي</div><div class="tk-qi"><img src="${it.img}" alt=""${it.w > 0 && it.h > 0 ? ` data-ar="${(it.w / it.h).toFixed(4)}"` : ''}></div>`;
    return { hasTw: /class="tw"/.test(q + opts), html: `<div class="tk${land ? ' land' : ''}${kind === 'v' ? '' : ' q'}" id="tk">
        <div class="tk-top"><span class="tk-brand"><img src="/assets/logo.png" alt=""><b>${ST_SITE}</b></span></div>
        <div class="tk-panel"><span class="tk-badge">Q ${n}</span>${q}<div class="tk-opts ${it.opts.some(o => o.length > 13) ? 'one' : ''}">${opts}</div>
          <div class="tk-sol"><span>الحل</span></div></div>
        <div class="tk-cta" aria-hidden="true"><div class="tk-cta-c"><img src="/assets/logo.png" alt=""><div class="tk-cta-b">${ST_SITE}</div><div class="tk-cta-t">للاشتراك في الدورة<b>تواصل واتساب</b></div><div class="tk-cta-n"><i>${ST_PH}</i><b>${ST_WA}</b></div></div></div>
      </div>` };
  }
  // 📏 سؤال التناظر على سطر واحد (طلب المالك 15 نوفمبر: «ليه الكلمات تحت بعض؟»): لو ما دخل يصغر خطه بوحدة cqmin
  // (فيبقى نفس الشكل بكل الأحجام وبالشاشتين) لين يدخل، وأقل شي 55 % من حجمه — بعدها بس ينكسر السطر
  // 🖼 v137 (المالك 26 نوفمبر 2026: «الرسمة جاية بعيدة مرا والسؤال مو واضح بالاستوديو حق التيك توك»): صورة السؤال الكمي (فيها السؤال والرسمة)
  //    تكبر لين تعبّي مكانها — قبل كانت بمقاسها الأصلي، فالصورة الصغيرة والبطاقة الكبيرة يطلع فيها السؤال صغير وبعيد. المقاس بوحدة cqmin
  //    عشان يثبت بكل الأحجام وبالشاشتين (صفحة التصوير وشاشة التسجيل) · بالطول: نفس الحد القديم (46% من البطاقة البيضاء) عشان «الحل» يبقى له مكانه
  function stFitImg(tk) {
    const box = tk && tk.querySelector('.tk-qi'), im = box && box.querySelector('img'); if (!im) return;
    const ar = +im.dataset.ar || (im.naturalWidth && im.naturalHeight ? im.naturalWidth / im.naturalHeight : 0), u = Math.min(tk.clientWidth, tk.clientHeight) / 100; if (!ar || !u) return;
    im.style.width = im.style.height = '0px';   // المكان الفاضي بدون الصورة
    const cs = getComputedStyle(box), px = k => parseFloat(cs[k]) || 0, P = tk.querySelector('.tk-panel'), ps = getComputedStyle(P);
    const w = box.clientWidth - px('paddingLeft') - px('paddingRight');
    const h = (tk.classList.contains('land') ? box.clientHeight : (P.clientHeight - parseFloat(ps.paddingTop) - parseFloat(ps.paddingBottom)) * .46) - px('paddingTop') - px('paddingBottom');
    const iw = Math.max(0, Math.min(w, h * ar)), ih = iw / ar;
    im.style.width = (iw / u).toFixed(2) + 'cqmin'; im.style.height = (ih / u).toFixed(2) + 'cqmin';
  }
  function stFitQ(tk) {
    stFitImg(tk);
    const q = tk && tk.querySelector('.tk-qv'); if (!q) return;
    q.style.fontSize = ''; q.classList.add('one');
    const u = Math.min(tk.clientWidth, tk.clientHeight) / 100, need = q.scrollWidth, have = q.clientWidth;
    if (!u || !have || need <= have) return;
    const base = parseFloat(getComputedStyle(q).fontSize) / u, f = base * have / need * .97, min = base * .55;
    if (f < min) q.classList.remove('one');
    q.style.fontSize = Math.max(f, min).toFixed(2) + 'cqmin';
  }
  // خط البطاقة لازم يكون محمّل قبل القياس (ينحمّل من Google Fonts أول ما ينفتح الاستوديو) · أقصى انتظار 2.5 ثانية
  let stFontP = null;
  function stFontReady() {
    stFont(); const l = document.getElementById('stfont');
    stFontP = stFontP || new Promise(res => {
      const go = () => (document.fonts && document.fonts.load ? document.fonts.load('800 40px "Baloo Bhaijaan 2"', 'AZ') : Promise.resolve()).then(res, res);
      if (l.sheet) go(); else { l.addEventListener('load', go, { once: true }); l.addEventListener('error', () => res(), { once: true }); }
    });
    return Promise.race([stFontP, new Promise(r => setTimeout(r, 2500))]);
  }
  // 🔤 اضغط على كلمة → ترجمتها تحتها (فوقها لو تحتها سطر ثاني من نفس النص) · ضغطة ثانية عليها أو على الترجمة تخفيها · «مسح» يخفي الكل
  function stBubbles(tk) {
    const trl = document.createElement('div'); trl.className = 'tk-trl'; tk.appendChild(trl);
    const TR = new Map();   // الكلمة → فقاعة ترجمتها
    const at = (x, y) => {
      let best = null, bd = 1e9;
      tk.querySelectorAll('.tw').forEach(w => { const r = w.getBoundingClientRect(), pad = Math.max(6, r.height * .18); if (x < r.left - pad || x > r.right + pad || y < r.top - pad || y > r.bottom + pad) return; const d = Math.hypot(x - (r.left + r.right) / 2, y - (r.top + r.bottom) / 2); if (d < bd) { bd = d; best = w; } });
      if (!best) TR.forEach((b, w) => { const r = b.getBoundingClientRect(); if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) best = w; });
      return best;
    };
    const MC = document.createElement('canvas').getContext('2d');
    const glyphs = w => {   // حدود الحروف نفسها (صندوق الخط أطول بكثير): خط الأساس + أعلى الحروف + تحت الخط الذهبي
      const cs = getComputedStyle(w), fs = parseFloat(cs.fontSize), rs = w.getClientRects(); MC.font = cs.font || `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const m = MC.measureText(w.textContent), line = r => { const base = r.top + (m.fontBoundingBoxAscent || r.height * .78); return { r, cx: (r.left + r.right) / 2, top: base - (m.actualBoundingBoxAscent || fs * .72), bot: Math.max(base + (m.actualBoundingBoxDescent || 0), base + fs * .3) }; };
      return { first: line(rs[0]), last: line(rs[rs.length - 1]) };
    };
    const place = () => {
      if (!TR.size || !tk.isConnected) return; const kr = tk.getBoundingClientRect(), cw = kr.width, pad = cw * .025, rows = new Map();
      TR.forEach((b, w) => {
        if (!w.getClientRects().length) return; const g = glyphs(w), bw = b.offsetWidth, bh = b.offsetHeight, ah = parseFloat(getComputedStyle(b).fontSize) * .3 + 2;
        const box = w.closest('.tk-qv,.tk-t'), bs = box && getComputedStyle(box), lh = bs ? parseFloat(bs.lineHeight) || parseFloat(bs.fontSize) * 1.2 : 0;
        const up = !!box && box.getBoundingClientRect().bottom - parseFloat(bs.paddingBottom) - g.last.r.bottom > lh * .45;   // تحت الكلمة سطر ثاني من نفس النص → الترجمة فوقها
        const L = up ? g.first : g.last, y = up ? L.top - kr.top - bh - ah : L.bot - kr.top + ah, cx = L.cx - kr.left, k = Math.round(y);
        b.classList.toggle('up', up); (rows.get(k) || rows.set(k, []).get(k)).push({ b, x: cx - bw / 2, y, bw, cx });
      });
      rows.forEach(l => {   // ترجمتين بنفس السطر ما يركبون على بعض
        l.sort((a, c) => a.x - c.x);
        for (let i = 1; i < l.length; i++) if (l[i].x < l[i - 1].x + l[i - 1].bw + 6) l[i].x = l[i - 1].x + l[i - 1].bw + 6;
        const z = l[l.length - 1], over = z.x + z.bw - (cw - pad); if (over > 0) l.forEach(o => o.x -= over);
        if (l[0].x < pad) { const d = pad - l[0].x; l.forEach(o => o.x += d); }
        l.forEach(o => { o.b.style.left = o.x + 'px'; o.b.style.top = o.y + 'px'; o.b.style.setProperty('--ax', Math.max(12, Math.min(o.bw - 12, o.cx - o.x)) + 'px'); });
      });
    };
    const show = (w, still) => { if (!w || TR.has(w)) return false; const b = document.createElement('div'); b.className = 'tk-trb' + (w.closest('.tk-qv') ? ' big' : '') + (still ? ' still' : ''); b.textContent = w.dataset.ar; trl.appendChild(b); TR.set(w, b); w.classList.add('on'); place(); return true; };
    const hide = w => { const b = TR.get(w); if (!b) return false; b.remove(); TR.delete(w); w.classList.remove('on'); place(); return true; };
    const ro = new ResizeObserver(() => { if (!tk.isConnected) return ro.disconnect(); place(); }); ro.observe(tk); if (document.fonts) document.fonts.ready.then(place);
    return { TR, at, show, hide, place, has: w => TR.has(w), toggle: w => TR.has(w) ? hide(w) : show(w), clear() { TR.forEach((b, w) => { b.remove(); w.classList.remove('on'); }); TR.clear(); } };
  }
  // 🎙️ «الشرح التلقائي» — نفس «عرض شرح قواعد الكمي»: سكربت تقرأه سطر سطر، الكلمة اللي تقولها الحين تنوّر، والقلم يكتب ويرسم على البطاقة بنفس توقيت كلامك.
  // مسافة / Enter / PageDown = السطر الجاي · Backspace / PageUp = اللي قبله · A تلقائي · + − السرعة · S الشريط · W القلم التلقائي · V شاشة التسجيل (البطاقة لحالها في نافذة ثانية)
  // السكربت: it.say (سكربت مكتوب للسؤال، يجي مع ملف الأسئلة المشفّر) وإلا يتولّد من الترجمة والشرح (QGHand.gen) · المحرّك في /p/sthand.js (يتحمّل وقت الحاجة بس)
  const STH_V = 4;
  let stHandP = null;
  const stHandLoad = () => stHandP || (stHandP = new Promise((res, rej) => {
    if (window.QGHand) return res(window.QGHand);
    const s = document.createElement('script'); s.src = '/p/sthand.js?v=' + STH_V;
    s.onload = () => window.QGHand ? res(window.QGHand) : rej(new Error('sthand'));
    s.onerror = () => { stHandP = null; s.remove(); rej(new Error('sthand')); };
    document.head.appendChild(s);
  }));
  const stSayOf = it => { const s = it && it.say, L = Array.isArray(s) ? s : s && s.lines; return L && L.length ? L : null; };
  const stLines = (kind, it) => { const L = stSayOf(it) || QGHand.gen(kind, it); return L.some(l => l && l.cta) ? L : L.concat({ t: QGHand.CTA, cta: 1 }); };   // 📞 آخر سطر دايماً: «تواصل مع الرقم هذا» + بطاقة الرقم
  // أهداف القلم على البطاقة · B = الفقاعات (null = شاشة التسجيل: الفقاعات والإجابة تجيها من الصفحة نفسها) · after = بعد كل تغيير (يوصل لشاشة التسجيل)
  function stHandApi(tk, kind, it, B, rev, after) {
    const nth = (s, i) => tk.querySelectorAll(s)[i] || null, done = r => { if (r && after) after(); return r; };
    return {
      stem: () => tk.querySelector(kind === 'v' ? '.tk-qv' : '.tk-qi img'),
      tw: (k, i, side) => k === 'q' ? nth('.tk-qv .tw', i) : nth(`.tk-o[data-i="${i}"] .tw`, side || 0),
      opt: i => tk.querySelector(`.tk-o[data-i="${i}"]`),
      optText: i => tk.querySelector(`.tk-o[data-i="${i}"] .tk-t`),
      sol: () => tk.querySelector('.tk-sol'),
      tr: (w, still) => !B ? '' : B.has(w) ? 'had' : done(B.show(w, still)) ? 'new' : '',
      trOff: w => !!B && done(B.hide(w)),
      reveal: on => !!rev && rev(on),
      ans: () => it.ans
    };
  }
  const SAY_IC = {
    play: '<svg class="i-play" viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M7.5 4.8v14.4L19 12z" fill="currentColor"/></svg>',
    pause: '<svg class="i-pause" viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z" fill="currentColor"/></svg>',
    back: SI('<path d="m9 18 6-6-6-6"/>'), fwd: SI('<path d="m15 18-6-6 6-6"/>'),
    re: SI('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>'),
    view: SI('<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/>'),
    x: SI('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>')
  };
  // 🖥 شاشة التسجيل (#studio-view): نافذة ثانية فيها البطاقة لحالها، تمشي مع هذي الصفحة (postMessage) · تقول «هلا» كل 1.5 ث، والمخفية تنحسب لين تنقفل
  // المتصفح يوقّف رسم النافذة المغطّاة أو المصغّرة → الزر يصير برتقالي ويطلع تنبيه لين ترجع ظاهرة
  const STV = { win: null, seen: 0, vis: 'visible', cur: null, iv: 0, on: false };
  const stvOn = () => !!STV.win && !STV.win.closed && (STV.vis === 'hidden' || Date.now() - STV.seen < 4000);
  const stvIdle = () => { try { if (STV.win && !STV.win.closed) STV.win.postMessage({ qg: 'stv', kind: null }, location.origin); } catch (e) {} };
  function stvListen() {
    if (STV.on) return; STV.on = true;
    addEventListener('message', e => {
      const m = e.data; if (!m || m.qg !== 'stc' || !e.source || e.origin !== location.origin) return;
      if (STV.win && !STV.win.closed && e.source !== STV.win && stvOn()) return;   // شاشة تسجيل وحدة بس
      const fresh = e.source !== STV.win || !stvOn() || (STV.vis === 'hidden' && m.vis !== 'hidden');
      STV.win = e.source; STV.seen = Date.now(); if (m.t === 'hello') STV.vis = m.vis === 'hidden' ? 'hidden' : 'visible';
      const c = STV.cur; if (c) { c.mark(); if (fresh || m.need) c.cast(true); if (m.t === 'key') c.fromView(m.k); } else if (fresh || m.need) stvIdle();
    });
    STV.iv = setInterval(() => { if (STV.cur) STV.cur.mark(); }, 2000);
  }
  function stSay(o) {   // o = { rec, stage, tk, kind, n, it, B, setRev(on) → تغيّر؟, pen() }
    const P = Object.assign({ on: innerWidth > 820 ? 1 : 0, hand: 1, sp: 1, free: 0, x: 0, y: 0, w: 0, h: 0, dh: 0 }, lsGet('qg_stsay', null) || {}), save = () => lsSet('qg_stsay', P);   // الجوال: الشريط مقفل لين يفتحه
    const lines = stLines(o.kind, o.it), N = lines.length, key = o.kind + o.n, mine = !!stSayOf(o.it);
    const S = { i: -1, auto: false, sp: Math.min(1.6, Math.max(.5, +P.sp || 1)), seq: 0, tm: 0, raf: 0, lit: -2, els: [], ct: 0, ink: '', cur: null, gone: false };
    const bar = document.createElement('div'); bar.className = 'stsay'; bar.id = 'stsay'; bar.dir = 'rtl'; bar.lang = 'ar';
    bar.innerHTML = `<i class="stsay-p" id="stsayp"></i><span class="stsay-g" id="stsayg" title="اسحب الشريط لأي مكان · نقرتين ترجّعه تحت"></span>
      <div class="stsay-t" id="stsayt"><div class="stsay-k"><b id="stsayk"></b><span>${mine ? 'سكربت مكتوب لهذا السؤال' : 'سكربت تلقائي من الترجمة والشرح'}</span><span class="stsay-wn" id="stsayw" hidden>⚠️ شاشة التسجيل مخفية: خلّها ظاهرة عشان يتسجّل اللي ينرسم</span></div><div class="stsay-x" id="stsayx" aria-live="polite"></div></div>
      <div class="stsay-c">
        <div class="stsay-r"><button type="button" class="sb" id="stsayprev" title="السطر اللي قبل · Backspace">${SAY_IC.back}<span>السابق</span></button><button type="button" class="sb pri" id="stsaynext" title="السطر الجاي: القلم يكتب ويرسم مع كلامك · مسافة">${SAY_IC.fwd}<span id="stsaynl">ابدأ</span><kbd>مسافة</kbd></button></div>
        <div class="stsay-r"><button type="button" class="sb" id="stsayauto" aria-pressed="false" title="تشغيل تلقائي: الأسطر تمشي لحالها مع كلامك · A">${SAY_IC.play}${SAY_IC.pause}<span>تلقائي</span><kbd>A</kbd></button><div class="spd" role="group" aria-label="سرعة القراءة"><button type="button" class="sb" id="stsayslow" title="أبطأ · −" aria-label="أبطأ">−</button><output id="stsayspd">1.0×</output><button type="button" class="sb" id="stsayfast" title="أسرع · +" aria-label="أسرع">+</button></div></div>
        <div class="stsay-r ic"><button type="button" class="sb" id="stsayre" title="من البداية: يمسح اللي كتبه القلم ويرجعك لأول سطر" aria-label="من البداية">${SAY_IC.re}</button><button type="button" class="sb" id="stsayview" title="شاشة التسجيل: البطاقة لحالها في نافذة ثانية · V" aria-label="شاشة التسجيل">${SAY_IC.view}</button><button type="button" class="sb" id="stsayhide" title="إخفاء الشريط · S" aria-label="إخفاء الشريط">${SAY_IC.x}</button></div>
      </div><i class="stsay-z" id="stsayz" title="اسحب لتكبير الشريط أو تصغيره"></i>`;
    o.stage.appendChild(bar);
    const Q = s => bar.querySelector(s), R = o.rec;
    const tws = () => [...o.tk.querySelectorAll('.tw')];
    let api = null;
    const hand = QGHand.hand(o.tk, stHandApi(o.tk, o.kind, o.it, o.B, on => o.setRev(on), () => cast()));
    hand.setOn(!!P.hand);
    // 📡 شاشة التسجيل: السطر + وقته (تلحق لو انفتحت متأخرة) + الإجابة + الفقاعات + كتابتك (والخط وهو ينرسم)
    const inkSig = s => s.length + '|' + s.map(x => x.t === 'txt' ? [x.s, (+x.x).toFixed(3), (+x.y).toFixed(3), x.c, x.z].join('~') : (x.p ? x.p.length : 0) + (x.c || '')).join(',');
    const cast = force => {
      if (S.gone || STV.cur !== api || !STV.win || STV.win.closed) return; if (force) S.ink = '';
      if (S.ct) return;
      S.ct = setTimeout(() => {
        S.ct = 0; if (S.gone || STV.cur !== api || !STV.win || STV.win.closed) return;
        const pen = o.pen(), strokes = pen ? pen.getStrokes() : [], sig = inkSig(strokes), all = tws();
        const m = { qg: 'stv', kind: o.kind, n: o.n, i: S.i, seq: S.seq, el: hand.live() ? performance.now() - hand.t0() : -1, sp: S.sp, hand: !!P.hand, rev: !!ST.reveal, land: !!ST.land, trs: [...o.B.TR.keys()].map(w => all.indexOf(w)).filter(i => i >= 0), cur: S.cur };
        if (sig !== S.ink) { m.ink = strokes; S.ink = sig; }
        try { STV.win.postMessage(m, location.origin); } catch (e) {}
      }, 15);
    };
    const mark = () => {
      const on = stvOn(), hid = on && STV.vis === 'hidden', b = Q('#stsayview');
      b.classList.toggle('on', on && !hid); b.classList.toggle('warn', hid); Q('#stsayw').hidden = !hid;
      const rv = $('#rview'); if (rv) rv.classList.toggle('on', on);
    };
    const openView = () => {
      stvListen();
      if (STV.win && !STV.win.closed) { try { STV.win.focus(); } catch (e) {} cast(true); return; }
      let w = null; try { w = window.open('/p/#studio-view', 'qg-stview', ST.land ? 'popup=yes,width=960,height=540' : 'popup=yes,width=540,height=960'); } catch (e) {}
      if (!w) return toast('المتصفح منع فتح شاشة التسجيل. اسمح بالنوافذ المنبثقة لهذا الموقع وجرّب مرة ثانية.');
      STV.win = w; STV.seen = 0; STV.vis = 'visible'; mark();   // أول «هلا» منها تجيب لها البطاقة
    };
    // 📜 الشريط: تحت الصفحة (البطاقة تصغر فوقه) أو حر في أي مكان (اسحبه من مقبضه) · طرفه يكبّره ويصغّره
    const fit = () => {
      if (bar.hidden) return; const t = Q('#stsayt'), x = Q('#stsayx'), k = t.firstElementChild, H = t.clientHeight - k.offsetHeight - 8; if (H < 20) return;
      let f = Math.max(16, Math.min(34, Math.floor(H / 2.7), Math.floor(t.clientWidth / 13)));
      for (; f > 12; f--) { x.style.fontSize = f + 'px'; if (x.offsetHeight <= H) break; }
    };
    const sync = () => R.style.setProperty('--sayh', (P.on && !P.free ? bar.offsetHeight + 12 : 0) + 'px');
    const place = () => {
      bar.hidden = !P.on; bar.classList.toggle('free', !!P.free); R.classList.toggle('sayd', !!P.on && !P.free);
      if (P.free) {
        const w = Math.min(Math.max(320, P.w || 760), innerWidth - 16), h = Math.min(Math.max(96, P.h || 150), innerHeight * .6);
        P.x = Math.min(Math.max(8, P.x), innerWidth - w - 8); P.y = Math.min(Math.max(8, P.y), innerHeight - h - 8);
        Object.assign(bar.style, { left: P.x + 'px', top: P.y + 'px', width: w + 'px', height: h + 'px' });
      } else Object.assign(bar.style, { left: '', top: '', width: '', height: P.dh ? Math.min(Math.max(96, P.dh), innerHeight * .45) + 'px' : '' });
      sync(); fit();
      const l = $('#lsay'); if (l) { l.classList.toggle('on', !!P.on); l.setAttribute('aria-pressed', !!P.on); }
      const rs = $('#rsay'); if (rs) rs.textContent = P.on ? '📜 إخفاء شريط السكربت' : '📜 إظهار شريط السكربت';
    };
    const drag = (el, move) => el.addEventListener('pointerdown', e => {
      if (e.button) return; e.preventDefault(); el.setPointerCapture(e.pointerId);
      const r = bar.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY; let moved = false;
      const mv = ev => { if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return; if (!moved) { moved = true; bar.classList.add('drag'); } move(r, ev.clientX - x0, ev.clientY - y0); place(); };
      const end = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', end); el.removeEventListener('pointercancel', end); bar.classList.remove('drag'); if (moved) save(); };
      el.addEventListener('pointermove', mv); el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    });
    drag(Q('#stsayg'), (r, dx, dy) => { if (!P.free) { P.free = 1; P.w = Math.min(r.width, 820); P.h = r.height; } P.x = r.right - P.w + dx; P.y = r.top + dy; });   // المقبض يمين: يبقى تحت الماوس
    drag(Q('#stsayz'), (r, dx, dy) => { if (P.free) { P.w = Math.max(320, r.width - dx); P.x = r.right - P.w; P.h = Math.max(96, r.height + dy); } else P.dh = Math.max(96, r.height - dy); });
    Q('#stsayg').addEventListener('dblclick', () => { P.free = 0; save(); place(); });
    const bro = new ResizeObserver(() => { sync(); fit(); }); bro.observe(bar);
    addEventListener('resize', place);
    // ✨ الكلمة المنوّرة: نفس ساعة القلم، فاللي يقول كل كلمة وقت ما تنوّر يقولها وقت ما يبدأ رسمها
    const kPaint = () => {
      const ln = lines[S.i]; if (!ln || !S.els.length) return false;
      const c = QGHand.litAt(ln, performance.now() - hand.t0(), S.sp);
      if (c !== S.lit) { S.lit = c; S.els.forEach(e => { const k = +e.dataset.k; e.classList.toggle('said', k < c); e.classList.toggle('now', k === c); }); }
      return c < QGHand.sched(ln).w.length;
    };
    const kLoop = () => { S.raf = 0; if (!S.gone && kPaint()) S.raf = requestAnimationFrame(kLoop); };
    const render = () => {
      const ln = lines[S.i], x = Q('#stsayx');
      Q('#stsayk').textContent = S.i < 0 ? 'جاهز؟' : `السطر ${S.i + 1} من ${N}`;
      x.innerHTML = ln ? QGHand.sayHtml(ln, esc) : `<span class="mute">اضغط مسافة وابدأ: السطر يطلع هنا والكلمة اللي تقولها تنوّر، والقلم يكتب ويرسم على البطاقة مع كلامك.</span>`;
      Q('#stsayprev').disabled = S.i < 0; Q('#stsaynext').disabled = S.i >= N - 1; Q('#stsaynl').textContent = S.i < 0 ? 'ابدأ' : 'التالي';
      S.els = [...x.querySelectorAll('.kw')]; S.lit = -2; fit(); cancelAnimationFrame(S.raf); S.raf = 0; kLoop();
    };
    // ⏱ التشغيل التلقائي: السطر يخلص (وقت قراءته أو رسمه، الأطول) → اللي بعده
    const schedule = () => {
      clearTimeout(S.tm); S.tm = 0; const p = Q('#stsayp'); p.style.transition = 'none'; p.style.width = '0';
      if (!S.auto) return;
      if (S.i < 0) { S.tm = setTimeout(next, 350); return; }
      const d = Math.max(QGHand.dur(lines[S.i]) / S.sp, hand.total() ? hand.total() + 500 / S.sp : 0);
      void p.offsetWidth; p.style.transition = `width ${d}ms linear`; p.style.width = '100%';
      S.tm = setTimeout(() => { if (S.i >= N - 1) setAuto(false); else next(); }, d);
    };
    const go = (i, mode) => {
      S.i = Math.max(-1, Math.min(N - 1, i)); S.seq++;
      hand.enter(lines, key, S.i, mode === 'step' ? 'step' : 'jump', 0, S.sp);
      o.tk.classList.toggle('cta', !!(lines[S.i] && lines[S.i].cta));   // آخر سطر: بطاقة الرقم فوق البطاقة
      render(); schedule(); cast();
    };
    const next = () => { if (S.i >= N - 1) { if (S.auto) setAuto(false); else toast('خلص السكربت · ↺ يرجّعك لأول سطر'); return; } go(S.i + 1, 'step'); };
    const prev = () => { if (S.i >= 0) go(S.i - 1, 'jump'); };
    const setAuto = v => {
      const was = S.auto; S.auto = !!v; const b = Q('#stsayauto'); b.classList.toggle('on', S.auto); b.setAttribute('aria-pressed', S.auto);
      if (S.auto && !was && S.i >= 0) go(S.i, 'step');   // يبدأ السطر من أول كلمة، مع اللي يرسمه
      else schedule();
    };
    const setSpeed = d => { S.sp = Math.min(1.6, Math.max(.5, Math.round((S.sp + d) * 10) / 10)); P.sp = S.sp; save(); Q('#stsayspd').textContent = S.sp.toFixed(1) + '×'; if (S.auto && S.i >= 0) go(S.i, 'step'); else schedule(); };
    const setBar = on => { P.on = on ? 1 : 0; save(); if (!on) setAuto(false); place(); render(); };
    const setHand = on => { P.hand = on ? 1 : 0; save(); hand.setOn(!!on); go(S.i, 'jump'); const c = $('#rhand'); if (c) c.checked = !!on; toast(on ? 'القلم التلقائي شغّال ✓' : 'القلم التلقائي موقّف: السكربت يمشي وأنت ترسم بنفسك'); };
    // الأزرار ما تاخذ التركيز (المسافة بعدها تمشي السكربت، مو تضغط الزر مرة ثانية)
    bar.querySelectorAll('.sb').forEach(b => b.addEventListener('pointerdown', e => e.preventDefault()));
    Q('#stsaynext').onclick = next; Q('#stsayprev').onclick = prev; Q('#stsayauto').onclick = () => setAuto(!S.auto);
    Q('#stsayslow').onclick = () => setSpeed(-.1); Q('#stsayfast').onclick = () => setSpeed(.1);
    Q('#stsayre').onclick = () => { setAuto(false); go(-1, 'jump'); }; Q('#stsayview').onclick = openView; Q('#stsayhide').onclick = () => setBar(false);
    Q('#stsayspd').textContent = S.sp.toFixed(1) + '×';
    const key1 = e => {
      const c = e.code, k = e.key;
      if (c === 'Space' || k === 'Enter' || k === 'PageDown') { e.preventDefault(); if (!e.repeat) next(); return true; }
      if (k === 'Backspace' || k === 'PageUp') { e.preventDefault(); if (!e.repeat) prev(); return true; }
      if (c === 'KeyA') { setAuto(!S.auto); return true; }
      if (c === 'KeyS') { setBar(!P.on); return true; }
      if (c === 'KeyV') { openView(); return true; }
      if (c === 'KeyW') { setHand(!P.hand); return true; }
      if (c === 'Equal' || c === 'NumpadAdd') { setSpeed(.1); return true; }
      if (c === 'Minus' || c === 'NumpadSubtract') { setSpeed(-.1); return true; }
      return false;
    };
    api = {
      key: key1, cast, mark, openView, setBar, setHand, next, prev, go, hand, lines,
      bar: () => P.on, handOn: () => !!P.hand,
      draw(c) { S.cur = c ? { t: c.t, c: c.c, w: c.w, p: c.p } : null; cast(); },
      fromView(k) { if (k === 'next') next(); else if (k === 'prev') prev(); },
      state: () => { kPaint(); return { key, i: S.i, n: N, auto: S.auto, sp: S.sp, seq: S.seq, lit: S.lit, mine, free: !!P.free, on: !!P.on, hand: !!P.hand }; },
      destroy() {
        S.gone = true; clearTimeout(S.tm); clearTimeout(S.ct); cancelAnimationFrame(S.raf); bro.disconnect(); removeEventListener('resize', place);
        hand.destroy(); bar.remove(); o.tk.classList.remove('cta'); R.classList.remove('sayd'); R.style.removeProperty('--sayh');
        if (STV.cur === api) { STV.cur = null; setTimeout(() => { if (!STV.cur) stvIdle(); }, 600); }
      }
    };
    STV.cur = api; stvListen();
    place(); render(); mark(); cast(true);
    return api;
  }
  // 🎯 قالب «مقطع التحدي» (طلب المالك 15 نوفمبر 2026، عشان المقاطع تنتشر): إطار 9:16 — جملة تحدي، السؤال كبير ومعنى كل كلمة تحتها،
  //   عدّ → الجواب بالأخضر وجملة الربط → يرجع لأول لقطة (المقطع يعيد نفسه طبيعي) · مسافة = ابدأ · Backspace = أول لقطة
  //   المقاسات بالبكسل على عرض 1080 (--u) والمحتوى داخل المساحة الآمنة لتيك توك (فوق 160 · تحت 420 · يمين 140 · يسار 60)
  //   الأنواع (طلب المالك 15 نوفمبر، 23:18): q الكمي (اللي فيه رسمة أول = الأساس) · c تجميعة تناظر (3 أسئلة تتكرر) · r نتائج طلابنا · f «اكتب كلمة وأرسل لك الملف»
  //   (v سؤال تناظر لحاله يبقى يفتح، بس ما يطلع بالقائمة) · البيانات it.ch و data.comp من studio_ch.py الخاص · data.mok = 0 لين يوافق المالك على المعاني
  //   قالب «✍️ شرح» = البطاقة القديمة مع السكربت والقلم التلقائي والعرض (q و v بس، مثل ما كانت)
  const CH_COUNT = 5000, CH_HOLD = 11000;
  const CH_LINES = { v: ['عندك 5 ثواني بس', 'سؤال من القدرات، تقدر تحله؟', 'ركّز… وش العلاقة؟', 'جاوب قبل لا يخلص الوقت', 'جرّبها قبل ما يطلع الجواب', 'تحدّى نفسك وجاوب', 'فكّر بالعلاقة مو بالكلمات', 'خلّك سريع… أي خيار؟'],
    q: ['عندك 5 ثواني بس', 'سؤال كمي من القدرات، تقدر تحله؟', 'احسبها بسرعة', 'جاوب قبل لا يخلص الوقت', 'جرّبها قبل ما يطلع الجواب', 'تحدّى نفسك وجاوب', 'خلّك سريع… كم الجواب؟', 'سؤال واحد بس… تقدر عليه؟'],
    c: ['3 أسئلة تناظر تتكرر في الاختبار', 'أسئلة تناظر تتكرر في الاختبار، كم تجيب؟', 'تتكرر في الاختبار… جاوب الثلاثة قبل الوقت',
      'كم سؤال تجيب صح من الثلاثة؟', '3 أسئلة تناظر من القدرات، كم تجيب؟', 'جاوب الثلاثة قبل لا يخلص الوقت', 'تحدّى نفسك في 3 أسئلة تناظر'] };
  // ✅ «تتكرر في الاختبار» (أول 3 جمل التجميعات) بس للتجميعة اللي أسئلتها جت في أكثر من نموذج أو في «الأسئلة الجديدة» (it.rp) — و«تسريبات» ما تنكتب أبداً
  //   الكمي: ولا سؤال منه في أكثر من قسم، فما فيه جملة «يتكرر» للكمي
  const CH_REP = 3;
  // جمل بشرط (رقمها بعد آخر جملة): «فيه خيار يخدعك» لما فيه خيار ترتيبه مقلوب · «ركّز في الرسمة» للكمي اللي فيه رسمة
  //   «أغلب الناس يغلطون فيه» بس لما الفخ حقيقي: أغلب طلاب الموقع غلطوا فيه فعلاً (it.ch.tr = [غلطوا، حلّوه] من سجلهم) — و«تسريبات» ما تنكتب أبداً
  const CH_TRICK = 'فيه خيار يخدعك', CH_FIG = 'ركّز في الرسمة وجاوب', CH_TRAP = 'أغلب الناس يغلطون فيه', CH_TRAP_C = 'فيها سؤال أغلب الناس يغلطون فيه';
  const CH_ASK = 'اكتب حرف إجابتك في التعليقات';
  const CH_IC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 11.6a8.3 8.3 0 0 1-8.4 8.2 8.8 8.8 0 0 1-3.8-.85L3.5 20.5l1.6-4.4a7.9 7.9 0 0 1-1-3.9 8.3 8.3 0 0 1 8.4-8.3 8.3 8.3 0 0 1 8 7.7z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/></svg>';
  const CH_TAGS = '#قياس #قدرات #GAT';   // هاشتاقات المالك (16 نوفمبر 2026)
  const CH_TIPS = ['مقطع واحد كل يوم في وقت ثابت', 'ارفع المقطع بالطول وبجودة 1080', 'رد على التعليقات في أول ساعة، وقول للي جاوب صح إنه صح', 'لا تكتب الجواب في الوصف، ولا تثبّت تعليق فيه الجواب قبل يوم',
    'إذا أكثر الناس اختاروا خيار غلط، سوّ مقطع رد يشرح الفخ', 'بعد 24 ساعة قارن المقاطع في متوسط المشاهدة ونسبة اللي كمّلوا للنهاية', 'جملة التحدي اللي تجيب أعلى متوسط مشاهدة، كرّرها', 'قيس كل مقطع بعدد رسايل الواتساب اللي جابها، مو بالمشاهدات بس'];
  const CH_GIFT = 'https://q-guide.online/f/';   // صفحة الملف (محتواه من الـ API الخاص)
  const CH_KINDS = { q: '📐 الكمي', c: '🔗 تجميعات التناظر', r: '🏆 نتائج طلابنا', f: '📁 اكتب كلمة' };
  const stTpl = () => lsGet('qg_sttpl', 'ch') === 'ex' ? 'ex' : 'ch';
  const chDay = () => Math.max(1, Math.min(9999, parseInt(lsGet('qg_stday', 1), 10) || 1));
  const chKw = () => String(lsGet('qg_stkw', '') || '').trim().slice(0, 20) || 'تناظر';
  const chLines = (kind, it) => {
    const B = CH_LINES[kind] || [], N = B.length, c = it.ch || {}, L = B.map((t, i) => [i, t]).filter(([i]) => kind !== 'c' || it.rp || i >= CH_REP);
    if (kind === 'v') { if ((c.r || []).length) L.push([N, CH_TRICK]); if (c.tr) L.push([N + 1, CH_TRAP]); }
    else if (kind === 'q') { if (c.f) L.push([N, CH_FIG]); if (c.tr) L.push([N + 1, CH_TRAP]); }
    else if (kind === 'c' && (it.items || []).some(x => x.ch && x.ch.tr)) L.push([N, CH_TRAP_C]);
    return L;
  };
  const chLine = (kind, it, n) => { const L = chLines(kind, it); if (!L.length) return [0, '']; const m = lsGet('qg_stline', null) || {}, i = m[kind + n] != null ? m[kind + n] : it.ch ? it.ch.l : it.l || 0; return L.find(x => x[0] === i) || L[0]; };
  const chHook = (kind, it, n) => kind === 'r' ? `${it.fem ? 'طالبتنا جابت' : 'طالبنا جاب'} ${it.sc} في القدرات الإنجليزي` : kind === 'f' ? `اكتب «${chKw()}» في التعليقات وأرسل لك الملف` : chLine(kind, it, n)[1];
  // 📋 الوصف الكامل (طلب المالك 16 نوفمبر 2026: «وصف كامل متكامل فيه كل مميزات الدورة … والهاشتاغات»): جملة المقطع أول · الدورة عن وش · مميزاتها · الضمان · النتائج
  //   · التجربة المجانية · الموقع · الواتساب · الهاشتاقات آخر شي — من نصوص الموقع المعتمدة (الصفحة الرئيسية)، بدون أسعار (العرض ينتهي) وبدون الجواب أبداً
  const CH_ABOUT = ['📚 دورة كيو قايد للقدرات الإنجليزي', 'تجهيز كامل لاختبار القدرات العامة باللغة الإنجليزية: الأسئلة بالإنجليزي، والشرح بالعربي، وكل شي في موقع واحد.', '',
    '✨ وش تاخذ لما تشترك؟',
    '▫️ 14 قسم كمي و14 نموذج لفظي، فيها أكثر من 1500 سؤال ومع كل سؤال شرحه',
    '▫️ شرح كل قسم ونموذج بالفيديو داخل الموقع',
    '▫️ 50 سؤال لفظي من الأسئلة الجديدة',
    '▫️ 17 اختبار محاكي بنفس شكل اختبار قياس المحوسب، بالوقت، وتراجع إجاباتك مع الشرح',
    '▫️ مرشد أكاديمي ذكي يجاوب أسئلتك ويرتّب خطة مذاكرتك على موعد اختبارك',
    '▫️ تدريب مركّز على نقاط ضعفك، ومذكرات باسمك تكتب عليها بالقلم',
    '▫️ باقة التأسيس والتدريب: تأسيس اللفظي بالفيديو من الصفر مع اختبار بعد كل درس، ومذكرة تأسيس للكمي وللفظي',
    '▫️ الساحة: تتحدّى طلاب ثانيين مباشرة، وتصوّر أي سؤال ونقولك إذا هو في الدورة ووين',
    '▫️ تقدّمك يتبعك على كل أجهزتك', '',
    '🛡 ضمان الدرجة: حل كل أسئلة الأقسام والنماذج، وإذا جبت أقل من 90 نرجّع لك اشتراكك (الشروط في الموقع)',
    '🛡 وفي باقة التأسيس والتدريب: خلّص التأسيس كامل مع التدريب، وإذا جبت أقل من 95 نرجّع لك اشتراكك', '',
    '🏆 نتائج طلابنا في نوفمبر: 97 و94 و92', '',
    '🎁 جرّب مجاناً قبل ما تشترك: القسم 1 كمي، والنموذج 1 لفظي، والاختبار المحاكي 1، وتحديد المستوى'];
  const chDesc = (kind, it, n) => [chHook(kind, it, n), '', ...CH_ABOUT, '🌐 q-guide.online', '📲 للاشتراك تواصل واتساب: ' + ST_WA.replace(/\s/g, ''), '', CH_TAGS].join('\n');
  const chDm = () => 'هلا، هذا ملف أسئلة التناظر اللي تتكرر في الاختبار مع معنى كل كلمة:\n' + CH_GIFT;
  // القائمة لكل نوع · مقطع التحدي: الكمي اللي فيه رسمة أول (والفخ الحقيقي قبل) · اللفظي الكلمات السهلة أول · التجميعات: اللي تكرر فعلاً أول (ترتيب البيانات)
  function stList(kind, data, chm) {
    if (kind === 'c') { const vm = new Map(data.verbal.map(x => [x.n, x])); return (data.comp || []).map(c => Object.assign({}, c, { items: c.v.map(v => vm.get(v)).filter(Boolean) })).filter(c => c.items.length === 3); }
    if (kind === 'r') return RES(1).map((r, i) => ({ n: i + 1, sc: r.n, q: r.q, v: r.v, t: r.t, by: r.by, fem: !!r.f }));
    if (kind === 'f') { const C = stList('c', data); return [{ n: 1, items: C.length ? C[0].items.slice(0, 2) : [], count: C.filter(c => c.rp).length * 3 }]; }
    const L = data[kind === 'v' ? 'verbal' : 'quant'].slice(); if (!chm) return L;
    const rk = kind === 'v' ? x => (x.ch && x.ch.e) || 2 : x => { const c = x.ch || {}; return c.f && c.tr ? 0 : c.f ? 1 : c.tr ? 2 : 3; };
    return L.sort((a, b) => rk(a) - rk(b) || a.n - b.n);
  }
  const stOrder = (kind, data) => stList(kind, data, true);
  // wrapMath يرمّز النص قبل ما يدوّر الرياضيات فيكسر < و> («x < 0» تطلع «&lt;») — هنا نبدّلهم مؤقتاً بـ ≤ ≥ (ما تجي بنصوص البطاقات) ونرجّعهم بعد اللف
  const chMath = raw => { const s = String(raw || ''); return /[≤≥]/.test(s) ? wrapMath(s) : wrapMath(s.replace(/</g, '≤').replace(/>/g, '≥')).replace(/≤/g, '&lt;').replace(/≥/g, '&gt;'); };
  const CH_CMP = /^(A is greater|B is greater|Equal|Not enough information)$/i;   // خيارات «قارن» الأربعة
  const chWd = (en, ar) => `<span class="ch-w"><b>${esc(en)}</b>${ar ? `<small>${esc(ar)}</small>` : ''}</span>`;   // الكلمة ومعناها تحتها بالضبط
  const chPair = (en, m) => { const a = String(en).split(':').map(s => s.trim()); return a.length === 2 ? chWd(a[0], (m || [])[0]) + '<span class="ch-c">:</span>' + chWd(a[1], (m || [])[1]) : chWd(en, ''); };
  // بطاقة سؤال (data-q = ترتيبه في التجميعة · data-ans = جوابه) + جملة الربط حقته تحت
  function chQCard(kind, it, q, label) {
    const c = it.ch || {}, on = q ? '' : ' on';
    if (kind === 'v') {
      const m = c.m || [], rv = new Set(c.r || []);
      return `<div class="ch-card${on}" data-q="${q}" data-ans="${it.ans}"><div class="ch-kind">${label}</div><div class="ch-q">${chPair(it.q, m[0])}</div>
        <div class="ch-opts">${it.opts.map((op, i) => `<div class="tk-o ch-o${rv.has(i) ? ' trap' : ''}" data-i="${i}"><span class="ch-l">${STL[i]}</span><span class="ch-p">${chPair(op, m[i + 1])}</span>${rv.has(i) ? '<span class="ch-rv">الترتيب مقلوب</span>' : ''}</div>`).join('')}</div></div>`;
    }
    // الخيارات: عمودين لما تكون قصيرة، أو خيارات «قارن» الأربعة، أو خيارات سؤال فيه رسمة (3 كلمات بالأكثر: تنزل لسطرين داخل خانتها) — عشان الرسمة تاخذ المكان
    const om = c.om || [], wr = it.opts.every(x => CH_CMP.test(x.trim())) || (!!c.f && it.opts.every(x => x.length <= 24 && x.trim().split(/\s+/).length <= 3)), g2 = wr || it.opts.every(x => x.length <= 12);
    return `<div class="ch-card${on}" data-q="${q}" data-ans="${it.ans}"${c.f ? ' data-fig="1"' : ''}><div class="ch-kind">${label}</div><div class="ch-img"><img src="${it.img}" alt="" style="--iw:${it.w || 600};aspect-ratio:${it.w || 600}/${it.h || 400}"></div>${c.a ? `<div class="ch-ar">${chMath(c.a)}</div>` : ''}
      <div class="ch-opts${g2 ? ' g2' : ''}${wr ? ' wr' : ''}">${it.opts.map((op, i) => `<div class="tk-o ch-o" data-i="${i}"><span class="ch-l">${STL[i]}</span><span class="ch-p">${chWd(op, om[i])}</span></div>`).join('')}</div></div>`;
  }
  function chLinkHtml(kind, it, q) {   // ما له شرح في الموقع → بدون جملة (.none): يطلع الجواب بالأخضر بس
    const c = it.ch || {}, ARx = /[؀-ۿ]/;
    const inner = kind === 'v' ? (c.k ? `<span>${esc(c.k)}</span>` : '') : (c.k || []).map(l => ARx.test(l) ? `<span>${chMath(l)}</span>` : `<span dir="ltr">${esc(l)}</span>`).join('');
    return `<span class="ch-link${q ? '' : ' on'}${inner ? '' : ' none'}" data-q="${q}">${inner}</span>`;
  }
  function stChCard(kind, it, n, o) {   // o = { line, day }
    const top = (lbl, num) => `<div class="ch-top"><span class="ch-series">${lbl}</span>${num ? `<span class="ch-num" id="chnum">${num}</span>` : '<span></span>'}<span class="ch-brand"><img src="/assets/logo.png" alt=""><b>${ST_SITE}</b></span></div>${num ? '<div class="ch-bar"><i id="chbar"></i></div>' : ''}`;
    const series = `تحدي القدرات اليومي <b id="chday">${o.day}</b>`, ask = t => `<span class="ch-ask">${CH_IC}<span>${t}</span></span>`;
    const wrap = (cls, head, mid, foot) => ({ hasTw: false, html: `<div class="tk ch${cls}" id="tk" data-kind="${kind}"><div class="ch-safe">${head}<div class="ch-mid">${mid}</div><div class="ch-foot">${foot}</div></div></div>` });
    const line = `<div class="ch-line" id="chline">${esc(o.line)}</div>`, sub = '<div class="ch-sub">اختر الزوج اللي فيه نفس العلاقة</div>';
    if (kind === 'c') return wrap(' cc', top(series, 4), line + sub + `<div class="ch-stack">${it.items.map((x, q) => chQCard('v', x, q, `التناظر اللفظي · السؤال ${q + 1} من 3`)).join('')}</div>`,
      ask('اكتب حروف إجاباتك في التعليقات') + it.items.map((x, q) => chLinkHtml('v', x, q)).join(''));
    if (kind === 'r') {   // 🏆 نتيجة حقيقية (موافقين ينعرضون): الدائرة والدرجات وكلامه · بعدها صفحة النتيجة من قياس (إثبات) · بدون اسم ولا رقم
      const a = `<div class="ch-card chr-a on" data-q="0"><div class="chr-row"><img class="chr-ring" src="/assets/results/r${it.sc}.jpg" alt=""><dl class="chr-sc"><div><dt>الكمي</dt><dd>${esc(it.q)}</dd></div><div><dt>اللفظي</dt><dd>${esc(it.v)}</dd></div></dl></div><blockquote class="chr-qt">${esc(it.t)}</blockquote><div class="chr-by">${esc(it.by)}</div></div>`;
      const b = `<div class="ch-card chr-b" data-q="1"><img class="chr-full" src="/assets/results/r${it.sc}-full.jpg" alt=""><div class="chr-cap">صفحة النتيجة من موقع قياس</div></div>`;
      return wrap(' chr', top('نتائج طلابنا', 0), `<div class="ch-line" id="chline">${esc(chHook(kind, it, n))}</div><div class="ch-stack">${a}${b}</div>`, '<span class="chr-note">النتائج تختلف من طالب لطالب حسب مستواه ومذاكرته</span>');
    }
    if (kind === 'f') {   // 📁 «اكتب كلمة وأرسل لك الملف»: معاينة أول سؤالين من الملف (بدون الجواب) — والملف يوصله فعلاً برابط في الخاص
      const mini = (x, i) => { const m = (x.ch && x.ch.m) || []; return `<div class="chf-q${i ? ' fade' : ''}"><span class="chf-n">${i + 1}</span><div class="chf-st">${chPair(x.q, m[0])}</div><div class="chf-o">${x.opts.map((op, j) => `<div class="chf-oi"><span class="ch-l">${STL[j]}</span><span class="ch-p">${chPair(op, m[j + 1])}</span></div>`).join('')}</div></div>`; };
      return wrap(' chf', top('ملف مجاني', 0), `<div class="ch-line" id="chline">اكتب «<b id="chkwv">${esc(chKw())}</b>» في التعليقات</div><div class="ch-sub">وأرسل لك ملف أسئلة التناظر اللي تتكرر في الاختبار، مع معنى كل كلمة</div>
        <div class="ch-stack"><div class="ch-card chf-doc on" data-q="0"><div class="chf-h"><b>أسئلة تناظر تتكرر في الاختبار</b><span>${it.count} سؤال · معنى كل كلمة · الجواب</span></div>${it.items.map(mini).join('')}</div></div>`, ask('الملف يوصلك في الخاص'));
    }
    return wrap('', top(series, 5), line + (kind === 'v' ? sub : '') + `<div class="ch-stack">${chQCard(kind, it, 0, kind === 'v' ? 'التناظر اللفظي' : 'القسم الكمي')}</div>`, ask(CH_ASK) + chLinkHtml(kind, it, 0));
  }
  // البطاقة الظاهرة (التجميعة: السؤال 1 ثم 2 ثم 3 · النتيجة: الدرجات ثم صفحة قياس) وجملة الربط حقتها · الجواب الأخضر لكل بطاقة من data-ans
  const chShow = (tk, q) => tk.querySelectorAll('[data-q]').forEach(e => e.classList.toggle('on', +e.dataset.q === q));
  const chOk = (tk, on) => tk.querySelectorAll('[data-ans]').forEach(cd => cd.querySelectorAll('.tk-o').forEach(o => o.classList.toggle('ok', !!on && +o.dataset.i === +cd.dataset.ans)));
  // 📏 المقاسات تدخل: جملة التحدي سطر (68 → 52، وإلا سطرين) · السؤال سطر (100 → 70) · الخيارات (52 / 34 → 40) · جملة الربط سطرين (42 → 32) · ترجمة الكمي 3 أسطر (34 → 28)
  //   والرسمة أكبر شي: تكبر لين 2.2 من حجمها (أقصى عرض الإطار) وتصغر لين كل شي يدخل المساحة الآمنة · التجميعة: كل بطاقة لحالها، وأطولها تصغر أول
  //   بوحدة --u (بكسل على عرض 1080) فتطلع نفسها بأي حجم وبالشاشتين · تحتاج الخط محمّل (stFontReady)
  function chFit(tk) {
    if (!tk || !tk.classList.contains('ch')) return;
    const u = Math.min(tk.clientWidth / 1080, tk.clientHeight / 1920); if (!u) return;
    const S = (el, v, x) => el && el.style.setProperty(v, x), wide = el => !!el && el.scrollWidth > el.clientWidth + 1;
    const L = tk.querySelector('.ch-line'), safe = tk.querySelector('.ch-safe'), foot = tk.querySelector('.ch-foot');
    const over = () => foot.getBoundingClientRect().bottom > safe.getBoundingClientRect().bottom + .5;
    if (L) { L.classList.add('one'); let f = 68; S(L, '--fl', f); while (wide(L) && f > 52) S(L, '--fl', f -= 2); if (wide(L)) { L.classList.remove('one'); S(L, '--fl', 60); } }
    const K = [...tk.querySelectorAll('.ch-link:not(.none)')]; let fk = 42;
    const setK = () => K.forEach(k => S(k, '--fk', fk)), kTall = () => K.some(k => k.offsetHeight > (fk * 1.32 * 2 + 44) * u);
    if (K.length) { setK(); while (kTall() && fk > 32) { fk -= 2; setK(); } }   // جملة الربط سطرين بالأكثر (مكانها محجوز تحت حتى وهي مخفية)
    const setO = c => { S(c.O, '--fo', c.fo); S(c.O, '--fa', Math.round(c.fo * 34 / 52)); };
    const cards = [...tk.querySelectorAll('.ch-card')].map(C => {
      const c = { C, Q: C.querySelector('.ch-q'), O: C.querySelector('.ch-opts'), R: C.querySelector('.ch-ar'), I: C.querySelector('.ch-img img'), fq: 100, fo: 52, fr: 34, is: 0 };
      if (c.I) { c.is = Math.min(2.2, c.I.parentElement.clientWidth / u / (parseFloat(c.I.style.getPropertyValue('--iw')) || 600)); S(C, '--is', c.is.toFixed(2)); }
      if (c.Q) { c.Q.classList.remove('two'); S(c.Q, '--fq', c.fq); while (wide(c.Q) && c.fq > 70) S(c.Q, '--fq', c.fq -= 2); if (wide(c.Q)) { c.Q.classList.add('two'); S(c.Q, '--fq', c.fq = 84); } }   // ما دخل بـ 70: الكلمة الثانية تنزل سطر
      if (c.O) { setO(c); const ps = [...c.O.querySelectorAll('.ch-p')]; while (ps.some(wide) && c.fo > 40) { c.fo -= 2; setO(c); } }
      if (c.R) { S(c.R, '--fr', c.fr); while (c.R.offsetHeight > c.fr * 1.45 * 3.2 * u && c.fr > 28) S(c.R, '--fr', c.fr -= 2); }
      return c;
    });
    // كل شي داخل المساحة الآمنة — بالترتيب: الرسمة لين حجمها الأصلي، الخيارات لين 48، السؤال اللي نزل سطرين لين 70، الرسمة لين 75 %، السؤال لين 84،
    //   الترجمة لين 30، جملة الربط لين 34، بعدها أقل الحدود (الخيارات 40 · السؤال 70 · الترجمة 28 · الربط 32 · الرسمة 40 %) — فالرسمة تبقى أكبر شي والخيارات كبيرة قدر ما يمكن
    const stepsOf = c => {
      const img = (min, d) => [() => c.I && c.is > min + .001, () => S(c.C, '--is', (c.is -= d).toFixed(2))];
      const fO = min => [() => c.O && c.fo > min, () => { c.fo -= 2; setO(c); }], fQ = (min, two) => [() => c.Q && (!two || c.Q.classList.contains('two')) && c.fq > min, () => S(c.Q, '--fq', c.fq -= 2)];
      const fR = min => [() => c.R && c.fr > min, () => S(c.R, '--fr', c.fr -= 2)], fK = min => [() => K.length && fk > min, () => { fk -= 2; setK(); }];
      if (c.C.dataset.fig === '1') return [fO(48), fR(30), fK(34), fO(44), fR(28), fK(32), fO(40), img(1.05, .05), img(.75, .05), img(.55, .05), img(.4, .05)];   // 🖼 فيها رسمة: النصوص تصغر لين حدها أول، والرسمة آخر شي
      return [img(1.05, .05), fO(48), fQ(70, 1), img(.75, .05), fQ(84), fR(30), fK(34), fO(44), img(.55, .05), fO(40), fQ(70), fR(28), fK(32), img(.4, .05)];
    };
    const steps = new Map(cards.map(c => [c, stepsOf(c)]));
    for (let g = 400; g-- && over() && cards.length;) {
      const c = cards.reduce((a, b) => b.C.offsetHeight > a.C.offsetHeight ? b : a), s = steps.get(c).find(x => x[0]());
      if (!s) break; s[1]();
    }
    // 🏆 النتيجة و📁 «اكتب كلمة»: كل شي يصغر مع بعض (--rz) لين يدخل المساحة الآمنة
    const st = tk.querySelector('.ch-stack');
    if (st && (tk.classList.contains('chr') || tk.classList.contains('chf'))) { let z = 1; S(st, '--rz', z); while (over() && z > .6) S(st, '--rz', (z -= .04).toFixed(2)); }
  }
  // ⏱ التسلسل على ساعة وحدة (Date.now) — نفس الشي بالصفحة وشاشة التسجيل:
  //   سؤال لحاله: 0–5 ث عدّ (الرقم والشريط) · 5–16 ث الجواب وجملة الربط · تجميعة: لكل سؤال 4 ث عدّ + 2.5 ث جواب (19.5 ث) · نتيجة: 7 ث الدرجات + 9 ث صفحة قياس
  //   وبعدها أول لقطة (المقطع يعيد نفسه طبيعي) · «اكتب كلمة» = لقطة وحدة ثابتة
  const chPlan = kind => kind === 'c' ? [0, 1, 2].reduce((a, q) => a.concat([{ p: 'count', d: 4000, q }, { p: 'rev', d: 2500, q }]), [])
    : kind === 'r' ? [{ p: 'show', d: 7000, q: 0 }, { p: 'proof', d: 9000, q: 1 }] : kind === 'f' ? [] : [{ p: 'count', d: CH_COUNT, q: 0 }, { p: 'rev', d: CH_HOLD, q: 0 }];
  function chSeq(tk, plan, onPhase) {
    const num = tk.querySelector('#chnum'), bar = tk.querySelector('#chbar'), END = plan.reduce((a, s) => a + s.d, 0), cnt = plan.find(x => x.p === 'count');
    let t0 = 0, raf = 0, cur = 'idle:0';
    const at = el => { let a = 0; if (el >= 0 && el < END) for (const s of plan) { if (el < a + s.d) return { p: s.p, q: s.q, e: el - a, d: s.d }; a += s.d; } return { p: 'idle', q: 0, e: 0, d: 1 }; };
    const paint = () => {
      raf = 0; const s = at(t0 ? Date.now() - t0 : -1);
      if (num) num.textContent = s.p === 'rev' ? '✓' : String(s.p === 'count' ? Math.max(1, Math.ceil((s.d - s.e) / 1000)) : cnt ? Math.round(cnt.d / 1000) : '');
      if (bar) bar.style.transform = `scaleX(${s.p === 'count' ? Math.max(0, 1 - s.e / s.d).toFixed(4) : s.p === 'rev' ? 0 : 1})`;
      const k = s.p + ':' + s.q;
      if (k !== cur) { cur = k; tk.classList.toggle('run', s.p !== 'idle'); tk.classList.toggle('done', s.p === 'rev'); if (s.p === 'idle') t0 = 0; if (onPhase) onPhase(s.p, s.q); }
      if (s.p !== 'idle') raf = requestAnimationFrame(paint);
    };
    return { start(a) { if (!END) return; cancelAnimationFrame(raf); t0 = a || Date.now(); cur = ''; paint(); }, stop() { cancelAnimationFrame(raf); t0 = 0; cur = ''; paint(); },
      t0: () => t0, phase: () => cur.split(':')[0] || 'idle', end: END, destroy() { cancelAnimationFrame(raf); raf = 0; t0 = 0; } };
  }
  // 🔊 تكة لكل رقم وصوت لكل جواب (WebAudio: ينجدول من أول ما تضغط، فيطلع بوقته حتى لو الصفحة ورا شاشة التسجيل) · يطلع من صفحة التصوير بس
  const CHA = { ctx: null, nodes: [] };
  const chHush = () => { CHA.nodes.forEach(x => { try { x.stop(); } catch (e) {} }); CHA.nodes = []; };
  function chSounds(plan) {
    chHush(); let ctx = CHA.ctx;
    try { if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ctx = CHA.ctx = new A(); } if (ctx.state === 'suspended') ctx.resume(); } catch (e) { return; }
    const tone = (at, f, d, v, type) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, at); g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(v, at + .006); g.gain.exponentialRampToValueAtTime(.0001, at + d); o.connect(g); g.connect(ctx.destination); o.start(at); o.stop(at + d + .05); CHA.nodes.push(o); };
    let t = ctx.currentTime + .03;
    for (const s of plan) {
      if (s.p === 'count') for (let i = 0; i < Math.round(s.d / 1000); i++) tone(t + i, 1180, .07, .3, 'triangle');
      if (s.p === 'rev') { tone(t, 784, .25, .28, 'sine'); tone(t + .12, 1175, .5, .28, 'sine'); }
      t += s.d / 1000;
    }
  }
  // 🎯 تحكّم مقطع التحدي في صفحة التصوير: ابدأ / أول لقطة + شاشة التسجيل (نفس قناة الشرح التلقائي: STV)
  function stCh(o) {   // o = { tk, kind, n, it, setRev(on), pen(), onPhase(p, q) }
    const S = { ct: 0, ink: '', cur: null, gone: false, snd: lsGet('qg_stsnd', 1) !== 0 }, plan = chPlan(o.kind);
    let api = null;
    const seq = chSeq(o.tk, plan, (p, q) => { chShow(o.tk, q); o.setRev(p === 'rev'); if (o.onPhase) o.onPhase(p, q); cast(); });
    const inkSig = s => s.length + '|' + s.map(x => x.t === 'txt' ? [x.s, (+x.x).toFixed(3), (+x.y).toFixed(3), x.c, x.z].join('~') : (x.p ? x.p.length : 0) + (x.c || '')).join(',');
    const cast = force => {
      if (S.gone || STV.cur !== api || !STV.win || STV.win.closed) return; if (force) S.ink = '';
      if (S.ct) return;
      S.ct = setTimeout(() => {
        S.ct = 0; if (S.gone || STV.cur !== api || !STV.win || STV.win.closed) return;
        const pen = o.pen(), strokes = pen ? pen.getStrokes() : [], sig = inkSig(strokes);
        const m = { qg: 'stv', tpl: 'ch', kind: o.kind, n: o.n, t0: seq.t0(), line: chLine(o.kind, o.it, o.n)[1], day: chDay(), kw: chKw(), rev: !!ST.reveal, land: false, cur: S.cur };
        if (sig !== S.ink) { m.ink = strokes; S.ink = sig; }
        try { STV.win.postMessage(m, location.origin); } catch (e) {}
      }, 15);
    };
    const mark = () => { const on = stvOn(), hid = on && STV.vis === 'hidden', b = $('#chview'); if (b) { b.classList.toggle('on', on && !hid); b.classList.toggle('warn', hid); } const w = $('#chvw'); if (w) w.hidden = !hid; };
    const openView = () => {
      stvListen();
      if (STV.win && !STV.win.closed) { try { STV.win.focus(); } catch (e) {} cast(true); return; }
      let w = null; try { w = window.open('/p/#studio-view', 'qg-stview', 'popup=yes,width=540,height=960'); } catch (e) {}
      if (!w) return toast('المتصفح منع فتح شاشة التسجيل. اسمح بالنوافذ المنبثقة لهذا الموقع وجرّب مرة ثانية.');
      STV.win = w; STV.seen = 0; STV.vis = 'visible'; mark();
    };
    const start = () => { if (seq.t0() || !plan.length) return; if (S.snd) chSounds(plan); seq.start(); cast(); };
    const reset = () => { chHush(); seq.stop(); o.setRev(false); cast(); };
    const key1 = e => {
      if (e.code === 'Space' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) start(); return true; }
      if (e.key === 'Backspace') { e.preventDefault(); if (!e.repeat) reset(); return true; }
      if (e.code === 'KeyV') { openView(); return true; }
      return false;
    };
    api = {
      key: key1, cast, mark, openView, start, reset, running: () => !!seq.t0(), plan,
      setSnd(on) { S.snd = !!on; lsSet('qg_stsnd', on ? 1 : 0); if (!on) chHush(); },
      snd: () => S.snd,
      draw(c) { S.cur = c ? { t: c.t, c: c.c, w: c.w, p: c.p } : null; cast(); },
      fromView(k) { if (k === 'next') start(); else if (k === 'prev') reset(); },
      state: () => ({ t0: seq.t0(), ph: seq.phase(), snd: S.snd }),
      destroy() { S.gone = true; chHush(); seq.destroy(); clearTimeout(S.ct); if (STV.cur === api) { STV.cur = null; setTimeout(() => { if (!STV.cur) stvIdle(); }, 600); } }
    };
    STV.cur = api; stvListen(); mark(); cast(true);
    return api;
  }
  // 🖼 الثمنيل = غلاف المقطع (طلب المالك 16 نوفمبر 2026: «ابغا كل مقطع يكون معه الثمنيل حقه»)
  //   صورة 1080×1920 ترسمها الصفحة (canvas) من بيانات المقطع نفسه وتنزل PNG — يرفعها غلاف في تيك توك من الجوال قبل النشر
  //   العنوان والصورة في المربع اللي بالنص (420 → 1500): هو اللي يبان في شبكة الحساب (مربع أو 3:4) · نفس قواعد الصدق في جمل المقطع
  const TH = { W: 1080, H: 1920, F: '"Baloo Bhaijaan 2", Tajawal, sans-serif', NAVY: '#0E2458', GOLD: '#F5B83D', SOFT: '#DCE4F7' };
  const thLoad = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  const thFont = (g, w, px) => { g.font = `${w} ${px}px ${TH.F}`; };
  const thRound = (g, x, y, w, h, r) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else { g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); } };
  function thWrap(g, s, max) { const L = []; let cur = ''; for (const x of String(s).split(/\s+/)) { const t = cur ? cur + ' ' + x : x; if (cur && g.measureText(t).width > max) { L.push(cur); cur = x; } else cur = t; } if (cur) L.push(cur); return L; }
  // يقيس النص بدون رسم: سطر واحد لو دخل بمقاس قريب من الكبير، وإلا سطرين متوازنين (ما ينتهي السطر الأول بـ «في / من / على…»)
  const TH_SOFT = new Set(['في', 'من', 'على', 'عن', 'مع', 'لك', 'و', 'بس', 'كل']);
  function thLay(g, s, o) {
    const max = o.max || 960, w = o.w || 800, lh = o.lh || 1.2, words = String(s).split(/\s+/), one = Math.round(o.px * (o.one || .84));
    for (let px = o.px; px >= one; px -= 4) { thFont(g, w, px); if (g.measureText(s).width <= max) return { px, L: [s], w, lh: px * lh, h: px * lh }; }
    for (let px = o.px; px >= (o.min || 40); px -= 4) {
      thFont(g, w, px); let best = null;
      for (let k = 1; k < words.length; k++) {
        const a = words.slice(0, k).join(' '), b = words.slice(k).join(' '), m = Math.max(g.measureText(a).width, g.measureText(b).width);
        const sc = m * (TH_SOFT.has(words[k - 1]) ? 1.3 : 1); if (m <= max && (!best || sc < best.sc)) best = { sc, L: [a, b] };
      }
      if (best) return { px, L: best.L, w, lh: px * lh, h: 2 * px * lh };
    }
    const px = o.min || 40; thFont(g, w, px); const L = thWrap(g, s, max); return { px, L, w, lh: px * lh, h: L.length * px * lh };
  }
  function thDraw(g, T, y, c) { thFont(g, T.w, T.px); g.fillStyle = c; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl'; T.L.forEach((l, i) => g.fillText(l, TH.W / 2, y + i * T.lh + T.lh / 2)); return y + T.L.length * T.lh; }
  function thText(g, s, y, o) { return thDraw(g, thLay(g, s, o), y, o.c || '#fff'); }
  function thPill(g, s, cy, o) {
    thFont(g, o.w || 800, o.px || 44); const w = g.measureText(s).width + 2 * (o.pad || 42), h = o.h || 90, x = (TH.W - w) / 2;
    thRound(g, x, cy - h / 2, w, h, h / 2); g.fillStyle = o.bg; g.fill(); if (o.bd) { g.lineWidth = 3; g.strokeStyle = o.bd; g.stroke(); }
    g.fillStyle = o.c; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl'; g.fillText(s, TH.W / 2, cy + 3);
  }
  function thCard(g, x, y, w, h, r) { g.save(); g.shadowColor = 'rgba(3,10,30,.38)'; g.shadowBlur = 50; g.shadowOffsetY = 18; thRound(g, x, y, w, h, r || 44); g.fillStyle = '#fff'; g.fill(); g.restore(); }
  function thPair(g, en, m, cy, px, maxW) {   // الكلمتين بالإنجليزي ومعنى كل وحدة تحتها بالضبط (مثل إطار المقطع) · يرجّع المقاس اللي دخل
    const a = String(en).split(':').map(x => x.trim()); m = m || []; let s = px, wl, wr, wc;
    const mw = () => { thFont(g, 800, s); wl = g.measureText(a[0]).width; wr = a[1] ? g.measureText(a[1]).width : 0; wc = a[1] ? g.measureText(' : ').width : 0; };
    mw(); while (wl + wc + wr > maxW && s > 34) { s -= 2; mw(); }
    const x0 = (TH.W - (wl + wc + wr)) / 2; g.textBaseline = 'middle'; g.textAlign = 'center';
    thFont(g, 800, s); g.direction = 'ltr'; g.fillStyle = TH.NAVY; g.fillText(a[0], x0 + wl / 2, cy);
    if (a[1]) { g.fillText(a[1], x0 + wl + wc + wr / 2, cy); g.fillStyle = '#8592B8'; g.fillText(':', x0 + wl + wc / 2, cy); }
    thFont(g, 700, Math.round(s * .46)); g.direction = 'rtl'; g.fillStyle = '#44558A';
    if (m[0]) g.fillText(m[0], x0 + wl / 2, cy + s * .8); if (a[1] && m[1]) g.fillText(m[1], x0 + wl + wc + wr / 2, cy + s * .8);
    return s;
  }
  async function thBrand(g, cy) {   // شعارنا + Q-Guide.online (فوق، برا المربع)
    let logo = null; try { logo = await thLoad('/assets/logo.png'); } catch (e) {}
    thFont(g, 800, 40); const t1 = 'Q-Guide', t2 = '.online', w1 = g.measureText(t1).width, w2 = g.measureText(t2).width, h = 84, w = 10 + 64 + 14 + w1 + w2 + 34, x = (TH.W - w) / 2;
    thRound(g, x, cy - h / 2, w, h, h / 2); g.fillStyle = '#fff'; g.fill();
    if (logo) { g.save(); g.beginPath(); g.arc(x + 10 + 32, cy, 32, 0, Math.PI * 2); g.clip(); g.drawImage(logo, x + 10, cy - 32, 64, 64); g.restore(); }
    g.direction = 'ltr'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = TH.NAVY; g.fillText(t1, x + 88, cy + 2); g.fillStyle = '#D58E0B'; g.fillText(t2, x + 88 + w1, cy + 2);
  }
  // العنوان والسطر اللي تحته — صادقة: «أغلب الناس يغلطون فيه» بس للفخ الحقيقي · «تتكرر في الاختبار» بس للي تكررت فعلاً · «ركّز في الرسمة» بس لما فيه رسمة
  function thTitle(kind, it, ex) {
    const c = it.ch || {};
    if (kind === 'c') return it.rp ? ['3 أسئلة تتكرر في الاختبار', 'تناظر لفظي، كم تجيب منها؟'] : ['3 أسئلة تناظر', 'كم تجيب منها صح؟'];
    if (kind === 'r') return [`${it.fem ? 'طالبتنا جابت' : 'طالبنا جاب'} ${it.sc}`, 'في القدرات الإنجليزي'];
    if (kind === 'f') return ['ملف مجاني', 'أسئلة تناظر تتكرر في الاختبار، مع معنى كل كلمة'];
    if (c.tr) return ['أغلب الناس يغلطون فيه', ex ? 'الطريقة كاملة في المقطع' : 'تقدر تحله في 5 ثواني؟'];
    if (ex) return [kind === 'q' ? 'شرح سؤال كمي' : 'شرح سؤال تناظر', 'الطريقة كاملة في المقطع'];
    return kind === 'q' ? [c.f ? 'ركّز في الرسمة' : 'سؤال كمي', 'تقدر تحله في 5 ثواني؟'] : ['سؤال تناظر', 'تقدر تحله في 5 ثواني؟'];
  }
  const thName = (kind, it, n) => 'cover-' + (kind === 'r' ? 'r' + it.sc : kind === 'f' ? 'f' : kind + n) + '.png';
  async function stThumb(kind, it, n, ex) {
    try { await Promise.all(['800 100px "Baloo Bhaijaan 2"', '700 100px "Baloo Bhaijaan 2"'].map(f => document.fonts.load(f, 'أبجد هوز ABC 123'))); } catch (e) {}
    const cv = document.createElement('canvas'); cv.width = TH.W; cv.height = TH.H; const g = cv.getContext('2d');
    const bg = g.createRadialGradient(540, 700, 40, 540, 700, 1450); bg.addColorStop(0, '#1D3F8F'); bg.addColorStop(.58, '#0E2458'); bg.addColorStop(1, '#091A44'); g.fillStyle = bg; g.fillRect(0, 0, TH.W, TH.H);
    const [title, sub] = thTitle(kind, it, ex); cv.dataset.t = title; cv.dataset.s = sub;
    // فوق: الشعار + اسم السلسلة (نفسها في كل الأغلفة عشان الحساب يطلع مرتّب)
    await thBrand(g, 310);
    const pill = kind === 'r' ? 'نتائج طلابنا' : kind === 'f' ? 'نرسله لك في الخاص' : ex ? 'شرح بالقلم خطوة خطوة' : `تحدي القدرات اليومي ${chDay()}`;
    thPill(g, pill, 418, { bg: 'rgba(255,255,255,.1)', bd: 'rgba(245,184,61,.75)', c: '#fff', px: 40, h: 80 });
    // تحت: سطر ثابت لكل نوع
    const foot = kind === 'r' ? '' : kind === 'f' ? `اكتب «${chKw()}» في التعليقات` : ex ? '' : 'اكتب جوابك في التعليقات';
    if (foot) thPill(g, foot, 1590, kind === 'f' ? { bg: '#fff', c: TH.NAVY, px: 54, h: 108, pad: 50 } : { bg: 'rgba(255,255,255,.1)', bd: 'rgba(255,255,255,.28)', c: '#fff', px: 44, h: 92 });
    if (kind === 'r') {   // 🏆 الرقم كبير + الدرجتين + مين (بدون اسم) + إن النتائج تختلف
      thText(g, it.fem ? 'طالبتنا جابت' : 'طالبنا جاب', 480, { px: 100, lines: 1, c: '#fff' });
      thFont(g, 800, 380); g.fillStyle = TH.GOLD; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'ltr'; g.fillText(String(it.sc), 540, 800);
      thText(g, sub, 1000, { px: 84, lines: 1, c: '#fff' });
      const box = (x, lb, v) => { thCard(g, x, 1150, 420, 230, 40); thFont(g, 700, 46); g.direction = 'rtl'; g.textAlign = 'center'; g.fillStyle = '#44558A'; g.fillText(lb, x + 210, 1210); thFont(g, 800, 112); g.direction = 'ltr'; g.fillStyle = TH.NAVY; g.fillText(String(v), x + 210, 1305); };
      box(570, 'الكمي', it.q); box(90, 'اللفظي', it.v);
      thText(g, it.by, 1430, { px: 42, w: 700, lines: 1, c: TH.SOFT });
      thText(g, 'النتائج تختلف من طالب لطالب حسب مستواه ومذاكرته', 1560, { px: 38, w: 700, lines: 1, c: 'rgba(220,228,247,.75)' });
      return cv;
    }
    const T = thLay(g, title, { px: kind === 'f' ? 170 : 150, min: 90 }), S = thLay(g, sub, { px: kind === 'f' ? 58 : 64, w: 700, min: 40 });
    const y0 = 490, top = thDraw(g, S, thDraw(g, T, y0, TH.GOLD) + 6, TH.SOFT) + 40, bot = foot ? 1500 : 1600;
    if (kind === 'q') {   // 📐 صورة السؤال (والرسمة فيها) أكبر شي، بالنص
      let im = null; try { im = await thLoad(it.img); } catch (e) {}
      if (im) { const sc = Math.min(910 / im.width, (bot - top - 70) / im.height, 2.2), w = im.width * sc, h = im.height * sc, cw = w + 70, ch = h + 70, cx = (TH.W - cw) / 2, cy = top + Math.max(0, (bot - top - ch) / 2);
        thCard(g, cx, cy, cw, ch, 40); g.imageSmoothingQuality = 'high'; g.drawImage(im, cx + 35, cy + 35, w, h); }
      return cv;
    }
    const items = kind === 'v' ? [it] : it.items;
    const k0 = Math.min(1, (bot - top) / ((kind === 'f' ? 100 : 0) + items.length * (kind === 'c' ? 175 : kind === 'f' ? 165 : 230) + 50));   // ما دخلت: البطاقة كلها تصغر شوي
    const per = (kind === 'c' ? 175 : kind === 'f' ? 165 : 230) * k0, px = Math.round((kind === 'c' ? 92 : kind === 'f' ? 76 : 124) * k0), hd = (kind === 'f' ? 100 : 0) * k0;
    const ch = hd + items.length * per + 50, cy = top + Math.max(0, (bot - top - ch) / 2);
    if (kind === 'f') { g.save(); g.translate(540, cy + ch / 2); g.rotate(-0.035); g.translate(-540, -(cy + ch / 2)); }
    thCard(g, 70, cy, 940, ch, 44);
    if (hd) { thFont(g, 800, 46); g.direction = 'rtl'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = TH.NAVY; g.fillText('أسئلة تناظر تتكرر في الاختبار', 540, cy + 64); g.save(); g.fillStyle = '#EEF1F8'; g.fillRect(130, cy + hd + 6, 820, 3); g.restore(); }
    items.forEach((x, k) => {
      const yy = cy + hd + 25 + k * per + per * .36; thPair(g, x.q, (x.ch && x.ch.m || [])[0], yy, px, 860);
      if (k < items.length - 1) { g.save(); g.setLineDash([10, 10]); g.strokeStyle = '#DDE3EF'; g.lineWidth = 3; const ly = cy + hd + 25 + (k + 1) * per - 6; g.beginPath(); g.moveTo(130, ly); g.lineTo(950, ly); g.stroke(); g.restore(); }
    });
    if (kind === 'f') g.restore();
    return cv;
  }
  async function renderRec(kind, n) {
    stFont(); document.title = 'تصوير Q ' + n + ' | Q-Guide';
    let data, QH = null; try { [data] = await Promise.all([stData(), stPosted(), loadVocab(), stHandLoad().then(h => { QH = h; }, () => {}), stFontReady(), ADM.role ? null : admLoadStaff().catch(() => null)]); await stRev(); } catch (e) { app.innerHTML = '<div class="center">تعذّر التحميل. <a href="#studio">رجوع</a></div>'; return; }
    if (location.hash !== `#studio-${kind}-${n}`) return;   // راح لصفحة ثانية وهو ينتظر التحميل
    // 🎯 مقطع التحدي (الافتراضي) أو ✍️ شرح (البطاقة القديمة) · c تجميعة تناظر · r نتيجة طالب · f «اكتب كلمة» = قالب التحدي بس
    const NEW = kind === 'c' || kind === 'r' || kind === 'f', TPL = NEW ? 'ch' : stTpl(), CHM = TPL === 'ch', NOANS = kind === 'r' || kind === 'f';
    const list = stList(kind, data, CHM); const it = list.find(x => x.n === n); if (!it) { location.hash = 'studio'; return; }   // التحدي: الرسمة أول (الكمي) · السهل أول (اللفظي)
    const TT = { q: `Q ${n} · الكمي`, v: `Q ${n} · التناظر اللفظي`, c: `تجميعة ${n} · 3 أسئلة تناظر`, r: `نتيجة ${it.sc} · ${it.fem ? 'طالبة' : 'طالب'}`, f: 'اكتب كلمة وأرسل لك الملف' }[kind];
    if (NEW) document.title = 'تصوير ' + TT + ' | Q-Guide';
    ST.reveal = false; ST.land = lsGet('qg_stland', 0) === 1; document.body.classList.add('rec-on');
    const key = kind + n, card = CHM ? stChCard(kind, it, n, { line: chLine(kind, it, n)[1], day: chDay() }) : stCard(kind, it, n, ST.land), hasTw = card.hasTw;
    let SAYC = null;
    const ar = kind === 'v' && it.ar && it.ar.q ? `<div class="rp-ar"><b>🇸🇦 الترجمة:</b> ${esc(it.ar.q)}<ol>${(it.ar.o || []).map((o, i) => `<li class="${i === it.ans ? 'k' : ''}">${STL[i]}) ${esc(o)}</li>`).join('')}</ol></div>` : '';
    const prev = list[(list.indexOf(it) - 1 + list.length) % list.length].n, next = list[(list.indexOf(it) + 1) % list.length].n;
    const rb = (attr, ic, lb, tt, cls) => `<button type="button" class="rb${cls ? ' ' + cls : ''}" ${attr} title="${tt || lb}" aria-label="${tt || lb}"><i aria-hidden="true">${ic}</i><small>${lb}</small></button>`;
    const rlink = (h, ic, lb, tt) => `<a class="rb" href="${h}" title="${tt}" aria-label="${tt}"><i aria-hidden="true">${ic}</i><small>${lb}</small></a>`;
    const SKIP = { q: ['سؤال ثاني', 'سؤال ثاني: اللي بعده وما تصوّر (اللي فيه رسمة أول)'], v: ['سؤال ثاني', 'سؤال ثاني: الأسهل اللي ما تصوّر'], c: ['ثانية', 'تجميعة ثانية ما تصوّرت'], r: ['ثانية', 'نتيجة ثانية ما تصوّرت'] }[kind];
    const PLAYT = { c: 'ابدأ المقطع: 3 أسئلة · مسافة', r: 'ابدأ المقطع: الدرجات ثم صفحة قياس · مسافة' }[kind] || 'ابدأ المقطع: عدّ ثم الجواب · مسافة', RS = '<span class="rsep"></span>';
    const railActs = CHM
      ? `<nav class="rail racts" aria-label="أوامر التصوير">${rb('id="lundo"', ST_IC.undo, 'تراجع', 'تراجع · Z')}${rb('id="lclr"', ST_IC.clear, 'مسح', 'مسح الكتابة · C')}${kind === 'f' ? '' : RS + rb('id="lplay"', ST_IC.play, 'ابدأ', PLAYT) + rb('id="lreset"', ST_IC.reset, 'أول لقطة', 'رجّع لأول لقطة · Backspace') + (NOANS ? '' : rb('id="lrev"', ST_IC.ans, 'الإجابة', 'كشف الإجابة · R'))}${kind === 'f' ? '' : RS + rlink(`#studio-${kind}-${prev}`, ST_IC.prev, 'السابق', 'السابق · →') + rlink(`#studio-${kind}-${next}`, ST_IC.next, 'التالي', 'التالي · ←') + rb('id="lskip"', ST_IC.rnd, SKIP[0], SKIP[1])}${RS}${rb('id="lpost"', ST_IC.post, 'الحالة', 'حالة المقطع')}${RS}${rb('id="lbare"', ST_IC.hide, 'إخفاء', 'إخفاء الأدوات للتصوير النظيف · H')}${rb('id="lpanel"', ST_IC.panel, 'اللوحة', 'رجوع للوحة · Esc')}</nav>`
      : `<nav class="rail racts" aria-label="أوامر التصوير">${rb('id="lundo"', ST_IC.undo, 'تراجع', 'تراجع · Z')}${rb('id="lclr"', ST_IC.clear, 'مسح', 'مسح الكتابة · C')}<span class="rsep"></span>${rb('id="lrev"', ST_IC.ans, 'الإجابة', 'كشف الإجابة · R')}${QH ? rb('id="lsay" aria-pressed="false"', ST_IC.say, 'سكربت', 'شريط السكربت · S') : ''}<span class="rsep"></span>${rlink(`#studio-${kind}-${prev}`, ST_IC.prev, 'السابق', 'السؤال السابق · →')}${rlink(`#studio-${kind}-${next}`, ST_IC.next, 'التالي', 'السؤال التالي · ←')}${rb('id="lrnd"', ST_IC.rnd, 'عشوائي', 'سؤال عشوائي لم يُنشر')}<span class="rsep"></span>${rb('id="lpost"', ST_IC.post, 'الحالة', 'حالة السؤال')}<span class="rsep"></span>${rb(`id="lland" aria-pressed="${ST.land}"`, ST_IC.land, 'بالعرض', 'البطاقة بالعرض بدل الطول · L', ST.land ? 'on' : '')}${rb('id="lbare"', ST_IC.hide, 'إخفاء', 'إخفاء الأدوات للتصوير النظيف · H')}${rb('id="lpanel"', ST_IC.panel, 'اللوحة', 'رجوع للوحة والإجابة · Esc')}</nav>`;
    const railDraw = `<nav class="rail rdraw" aria-label="أدوات الكتابة">${ST_TOOLS.map(([t, , lb], i) => rb(`data-tool="${t}" aria-pressed="${!i}"`, ST_IC[t], lb, lb + ({ pen: ' · P', text: ' (اضغط على البطاقة واكتب) · T', eraser: ' · E' }[t] || ''), i ? '' : 'on')).join('')}<span class="rsep"></span>${ST_W.map(([w, , lb, tt], i) => rb(`data-w="${w}" aria-pressed="${!i}"`, ST_IC[w], lb, tt, i ? '' : 'on')).join('')}<span class="rsep"></span><div class="rcols">${ST_COLS.map((c, i) => `<button type="button" class="rsw${i ? '' : ' on'}" data-col="${c}" style="--c:${c}" title="لون" aria-label="لون" aria-pressed="${!i}"></button>`).join('')}</div></nav>`;
    const sayP = lsGet('qg_stsay', null) || {};
    // 👁 الإجابة (لك فقط): سؤال · التجميعة = جواب كل سؤال · النتيجة = بياناتها · «اكتب كلمة» ما فيها جواب
    const srcOf = (k, x) => `من ${k === 'v' ? 'النموذج ' + x.src.slice(1) : 'القسم ' + x.src.slice(1)} · سؤال ${x.qn}`;
    const ansSec = kind === 'c' ? `<details class="rp-sec rp-ans" open><summary>👁 الإجابات (لك فقط — تطلع في المقطع بعد العد)</summary>
          <ol class="rp-cl">${it.items.map(x => `<li><b class="ltr">${esc(x.q)}</b><div class="rp-key">الإجابة: <b class="ltr">${STL[x.ans]}) ${esc(x.opts[x.ans])}</b></div>${x.ch && x.ch.k ? `<div class="rp-k">${esc(x.ch.k)}</div>` : ''}<div class="rp-src">${srcOf('v', x)}${x.ch && x.ch.rp > 1 ? ` · 🔁 جا في ${x.ch.rp} ${x.ch.rp > 2 ? 'نماذج' : 'نموذجين'}` : ''}</div></li>`).join('')}</ol></details>`
      : kind === 'r' ? `<details class="rp-sec rp-ans" open><summary>🏆 النتيجة (حقيقية، وصاحبها موافق تنعرض)</summary>
          <div class="rp-key">الدرجة: <b>${it.sc}</b> · الكمي ${esc(it.q)} · اللفظي ${esc(it.v)}</div><div class="rp-exp">${esc(it.t)}</div><div class="rp-src">${esc(it.by)} · الصور مقصوصة: بدون اسم ولا رقم ولا صورة شخصية.</div></details>`
      : kind === 'f' ? ''
      : `<details class="rp-sec rp-ans" open><summary>👁 الإجابة والشرح (لك فقط — ما تظهر في البطاقة)</summary>
          <div class="rp-key">الإجابة: <b class="ltr">${STL[it.ans]}) ${esc(it.opts[it.ans])}</b></div>${ar}
          ${it.exp ? `<div class="rp-exp">${fmtExp(it.exp)}</div>` : ''}<div class="rp-src">${srcOf(kind, it)}</div></details>`;
    // 🎯 لوحة مقطع التحدي: التشغيل · رقم السلسلة · جملة التحدي · الصوت · سؤال ثاني · شاشة التسجيل — و«📋 قبل النشر»: الوصف الجاهز + قائمة التذكير
    const chk = (lsGet('qg_stchk', null) || {})[key] || 0, lineNow = CHM ? chLine(kind, it, n) : null;
    const CHL = { q: '🎯 مقطع التحدي', v: '🎯 مقطع التحدي', c: '🔗 تجميعة تناظر', r: '🏆 نتيجة طالب', f: '📁 اكتب كلمة وأرسل لك الملف' }[kind];
    const CHH = { c: 'مسافة = ابدأ · Backspace = أول لقطة. 3 أسئلة: لكل سؤال 4 ثواني عدّ وبعدها جوابه، وبعد 19.5 ثانية يرجع لأول لقطة عشان يعيد نفسه طبيعي.',
      r: 'مسافة = ابدأ · Backspace = أول لقطة. 7 ثواني الدرجات وكلام الطالب، بعدها 9 ثواني صفحة النتيجة من قياس، وبعدها يرجع لأول لقطة.',
      f: 'لقطة وحدة ثابتة (ما فيها عدّ). قل الكلمة بصوتك، وكل اللي يكتبها في التعليقات أرسل له الرد اللي تحت في رسائل تيك توك.' }[kind] || 'مسافة = ابدأ · Backspace = أول لقطة. عدّ من 5، بعده الجواب وجملة الربط، وبعد 16 ثانية يرجع لأول لقطة عشان يعيد نفسه طبيعي.';
    const notes = (kind === 'c' ? it.items : [it]).filter(x => x.ch && x.ch.x).map(x => `<div class="rp-warn">⚠️ ${kind === 'c' ? esc(x.q) + ': ' : ''}${esc(x.ch.x)}</div>`).join('');
    const chSec = CHM ? `<div class="rp-sec rp-ch"><div class="rp-lbl">${CHL}</div>
          ${kind === 'f' ? '' : '<div class="rp-chb"><button type="button" class="btn" id="chgo">▶ ابدأ المقطع</button><button type="button" class="btn ghost" id="chre">↺ أول لقطة</button></div>'}
          <div class="rp-hint">${CHH}</div>
          ${NOANS ? '' : `<label class="rp-f"><span>تحدي القدرات اليومي</span><input type="number" id="chdayi" min="1" max="9999" inputmode="numeric" value="${chDay()}"></label>
          <label class="rp-f"><span>جملة التحدي</span><select id="chlinei">${chLines(kind, it).map(([i, t]) => `<option value="${i}"${i === lineNow[0] ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
          <label class="rp-sw"><input type="checkbox" id="chsnd" ${lsGet('qg_stsnd', 1) !== 0 ? 'checked' : ''}><span>صوت العد والجواب</span></label>`}
          ${kind === 'f' ? `<label class="rp-f"><span>الكلمة اللي يكتبونها</span><input type="text" id="chkwi" maxlength="20" value="${esc(chKw())}"></label>` : ''}
          <div class="rp-chb${kind === 'f' ? ' one' : ''}">${kind === 'f' ? '' : `<button type="button" class="btn ghost" id="chskip" title="${SKIP[1]}">⏭ ${kind === 'c' ? 'تجميعة ثانية' : kind === 'r' ? 'نتيجة ثانية' : 'سؤال ثاني'}</button>`}<button type="button" class="btn ghost" id="chview" title="الإطار لحاله في نافذة ثانية: سجّلها هي">🖥 شاشة التسجيل</button></div>
          <div class="rp-warn" id="chvw" hidden>⚠️ شاشة التسجيل مخفية: خلّها ظاهرة عشان يتسجّل المقطع</div>
          ${(kind === 'v' || kind === 'c') && data.mok !== 1 ? '<div class="rp-warn">⚠️ معاني الكلمات تنتظر مراجعتك قبل ما نعتمدها</div>' : ''}
          ${kind === 'r' && EN ? '<div class="rp-warn">⚠️ واجهتك بالإنجليزي، فكلام الطالب يطلع مترجم: رجّع الواجهة للعربي (زر ع) قبل التصوير.</div>' : ''}
          ${notes}</div>` : '';
    // 📁 «اكتب كلمة»: الملف يوصل فعلاً — رابط صفحته (q-guide.online/f/) في رد جاهز تلصقه في رسائل تيك توك
    const fileSec = kind === 'f' ? `<div class="rp-sec rp-file"><div class="rp-lbl">📁 الملف اللي ترسله</div>
          <div class="rp-hint">كل اللي يكتب «<b class="kwv">${esc(chKw())}</b>» في التعليقات: افتح رسائله في تيك توك والصق هذا الرد (فيه رابط الملف). لو ما قدرت ترسل له (بعض الحسابات قافلة الرسائل)، رد على تعليقه وقل له يرسل لك رسالة، أو حط الرابط في البايو لو حسابك يسمح.</div>
          <pre class="rp-dm" id="chdmt">${esc(chDm())}</pre>
          <div class="rp-chb"><button type="button" class="btn" id="chdm">📋 انسخ الرد</button><button type="button" class="btn ghost" id="chlink">🔗 انسخ الرابط بس</button></div>
          <a class="rp-open" href="${CH_GIFT}" target="_blank" rel="noopener">افتح صفحة الملف وشوفها ‹</a>
          <div class="rp-src">${it.count} سؤال تناظر جت في أكثر من نموذج من نماذج الدورة أو في «الأسئلة الجديدة»، مع معنى كل كلمة والجواب.</div></div>` : '';
    // 🖼 الثمنيل (غلاف المقطع): صورة لهذا المقطع بالذات، تتجهّز لحالها، والزر ينزّلها PNG
    const thSec = `<div class="rp-sec rp-thumb"><div class="rp-lbl">🖼 الثمنيل (غلاف المقطع)</div>
          <div class="rp-thw"><img id="chthi" alt="ثمنيل المقطع" hidden><span class="rp-thl" id="chthl">نجهّز الثمنيل…</span></div>
          <button type="button" class="btn" id="chthd" disabled>⬇️ نزّل الثمنيل</button>
          <div class="rp-hint">صورة 1080×1920 لهذا المقطع. في تيك توك من الجوال قبل ما تنشر: افتح تعديل الغلاف واختر الصورة من الاستوديو (بعد النشر ما يتغيّر الغلاف). وتقدر تفتح نفس الصفحة من جوالك وتنزّلها عليه مباشرة.</div></div>`;
    const TIPS = CH_TIPS.map((t, i) => [i, t]).filter(([i]) => !NOANS || (i !== 3 && i !== 4));   // النتيجة و«اكتب كلمة» ما فيها جواب
    const pubSec = CHM ? `<details class="rp-sec rp-pub"><summary>📋 قبل النشر</summary>
          <button type="button" class="btn ghost" id="chdesc">📋 انسخ وصف المقطع</button>
          <pre class="rp-dm rp-desc" id="chdesct">${esc(chDesc(kind, it, n))}</pre>
          <ul class="rp-chk">${TIPS.map(([i, t]) => `<li><label><input type="checkbox" data-tip="${i}" ${chk & (1 << i) ? 'checked' : ''}><span>${t}</span></label></li>`).join('')}</ul></details>` : '';
    const tplSec = NEW ? '' : `<div class="rp-sec"><div class="rp-lbl">🎞 نوع المقطع</div>
          <div class="seg rp-tpl" role="group" aria-label="نوع المقطع"><button type="button" data-tpl="ch" class="${CHM ? 'on' : ''}" aria-pressed="${CHM}">🎯 تحدي</button><button type="button" data-tpl="ex" class="${CHM ? '' : 'on'}" aria-pressed="${!CHM}">✍️ شرح</button></div></div>`;
    const saySec = QH && !CHM ? `<div class="rp-sec rp-say"><div class="rp-lbl">🎙️ الشرح التلقائي</div>
          <div class="rp-hint">اقرأ السكربت من الشريط: كل ما تضغط <b>مسافة</b> يطلع السطر الجاي، والكلمة اللي تقولها الحين تنوّر، والقلم يكتب ويرسم على البطاقة مع كلامك.</div>
          <div class="rp-sayb"><button type="button" class="btn ghost" id="rsay">📜 شريط السكربت</button><button type="button" class="btn ghost" id="rview" title="البطاقة لحالها في نافذة ثانية: سجّلها هي">🖥 شاشة التسجيل</button></div>
          <label class="rp-sw"><input type="checkbox" id="rhand" ${sayP.hand === 0 ? '' : 'checked'}><span>القلم يكتب ويرسم لحاله</span></label>
          <div class="rp-src">${stSayOf(it) ? '✍️ لهذا السؤال سكربت مكتوب' : '⚙️ السكربت تلقائي: من ترجمة السؤال والشرح'}</div></div>` : '';
    app.innerHTML = `<div class="rec ${ST.ui ? '' : 'noui'} ${ST.bare ? 'bare' : ''}">
      <div class="stage">${railActs}${card.html}${railDraw}</div>
      <aside class="rp">
        <div class="rp-h"><a class="ib2" href="#studio" title="رجوع للقائمة">→</a><b>${TT}</b><span class="sp"></span>${kind === 'f' ? '' : `<a class="ib2" href="#studio-${kind}-${prev}" title="السابق">‹</a><a class="ib2" href="#studio-${kind}-${next}" title="التالي">›</a>`}${NOANS ? '' : '<button class="ib2" id="rrnd" title="عشوائي ما تصوّر">🎲</button>'}</div>
        ${chSec}
        ${fileSec}
        ${CHM ? thSec : ''}
        <div class="rp-sec"><div class="rp-lbl">✍️ القلم والنص</div>
          <div class="rp-tools">${ST_TOOLS.map(([t, ic, lb], i) => `<button type="button" data-tool="${t}" class="${i ? '' : 'on'}${t === 'text' ? ' tt' : ''}" title="${t === 'text' ? 'نص: اضغط على البطاقة واكتب' : lb}" aria-pressed="${!i}">${ic}</button>`).join('')}<span class="sep"></span>${ST_COLS.map((c, i) => `<button type="button" data-col="${c}" class="sw ${i ? '' : 'on'}" style="--c:${c}" title="لون" aria-pressed="${!i}"></button>`).join('')}<span class="sep"></span>${ST_W.map(([w, ic, lb, tt], i) => `<button type="button" data-w="${w}" title="${tt}" class="${i ? '' : 'on'}" aria-pressed="${!i}">${ic}</button>`).join('')}<span class="sep"></span><button type="button" id="rundo" title="تراجع">↶</button><button type="button" id="rclr" title="مسح الكتابة">🗑</button></div>
          <label class="rp-sw"><input type="checkbox" id="rpen" checked><span>الكتابة على البطاقة مفعّلة</span></label>
          ${hasTw ? '<div class="rp-hint">🔤 اضغط على أي كلمة في البطاقة تطلع ترجمتها تحتها، واضغطها مرة ثانية تختفي.</div>' : ''}</div>
        ${tplSec}
        ${saySec}
        ${(kind === 'q' || kind === 'v') && isOwner() ? '<div class="rp-sec rp-rv" id="rprv"></div>' : ''}
        ${CHM ? '' : `<div class="rp-sec"><div class="rp-lbl">🖼 شكل البطاقة</div>
          <div class="seg rp-or" role="group" aria-label="شكل البطاقة"><button type="button" data-or="0" class="${ST.land ? '' : 'on'}" aria-pressed="${!ST.land}">▯ بالطول</button><button type="button" data-or="1" class="${ST.land ? 'on' : ''}" aria-pressed="${ST.land}">▭ بالعرض</button></div>
          <div class="rp-hint rp-ortip" id="rortip"${ST.land ? '' : ' hidden'}>📱 تيك توك بالطول: المقطع اللي بالعرض يطلع شريط صغير في نص شاشة الجوال، والرسمة والسؤال يصغرون مرة. للتيك توك رجّعه «▯ بالطول» وصوّر شاشة التسجيل بالطول.</div></div>`}
        <div class="rp-sec rp-acts${NOANS ? ' one' : ''}">${NOANS ? '' : '<button class="btn" id="rrev">✅ كشف الإجابة</button>'}<button class="btn ghost" id="rhide" title="البطاقة بالنص والأدوات على اليمين واليسار">🎥 وضع التصوير</button></div>
        <div class="rp-sec rp-stt"><div class="rp-lbl">🎬 حالة السؤال</div>
          <div class="stst" id="rstt" role="group" aria-label="حالة السؤال">${ST_ST.map(([s, ic, t]) => `<button type="button" data-st="${s}" aria-pressed="false"><i aria-hidden="true">${ic}</i>${t}</button>`).join('')}</div>
          <div class="rp-hint" id="rsth"></div></div>
        ${CHM ? '' : thSec}
        ${pubSec}
        ${ansSec}
        <div class="rp-tip">⌨️ اختصارات: ← → للتنقل · R كشف الإجابة · Z تراجع · C مسح (الكتابة والترجمات) · P قلم · T نص · E ممحاة${CHM ? '' : ' · L بالعرض أو بالطول'} · H وضع التصوير · Esc رجوع للوحة${CHM ? '<br>🎯 مسافة ابدأ المقطع · Backspace أول لقطة · V شاشة التسجيل' : QH ? '<br>🎙️ مسافة السطر الجاي · Backspace اللي قبله · A تلقائي · + − السرعة · S الشريط · W القلم التلقائي · V شاشة التسجيل' : ''}</div>
      </aside>
      <button class="rec-fab" id="rshow" title="إظهار الأدوات" aria-label="إظهار الأدوات">⋯</button>
      <div class="rec-mini"><button id="mpen" title="القلم">✎</button><button id="mtxt" class="tt" title="نص: اضغط على البطاقة واكتب">T</button><button id="mundo" title="تراجع">↶</button><button id="mclr" title="مسح">🗑</button><button id="mrev" title="كشف الإجابة">✅</button><button id="mhide" title="وضع التصوير">🎥</button><button id="mmore" title="الأدوات والإجابة">☰</button></div>
    </div>`;
    const tk = $('#tk'), B = stBubbles(tk), cast = () => { if (SAYC) SAYC.cast(); };
    if (CHM) { chFit(tk); if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (tk.isConnected) chFit(tk); }); } else stFitQ(tk);
    tk.addEventListener('click', e => { if (ST.pen.isOn()) return; const w = B.at(e.clientX, e.clientY); if (w) { B.toggle(w); cast(); } });   // الكتابة مقفلة: الضغط يوصل للكلمة مباشرة
    ST.pen = window.__stPen = QGPen.attach(tk, { bar: false, storageKey: null, text: true, zMin: true, onTap: (x, y) => { const w = B.at(x, y); if (!w) return false; B.toggle(w); cast(); return true; }, onDraw: c => { if (SAYC) SAYC.draw(c); } });
    ST.pen.toggle(true); ST.pen.setColor(ST_COLS[0]); ST.pen.setWidth(2.6);
    ['pointerup', 'keyup', 'focusout'].forEach(t => tk.addEventListener(t, () => setTimeout(cast, 0)));   // كتابتك توصل لشاشة التسجيل
    const rec = $('.rec');
    if ($('#rprv')) stRevPaint(kind + n, it);   // 📝 مراجعة سكربت الشرح (المالك)
    // نفس الأداة/اللون/السماكة تتعلّم في اللوحة والعمودين مع بعض
    const mark = (a, v) => rec.querySelectorAll(`[data-${a}]`).forEach(x => { const on = x.dataset[a] === v; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
    const penOn = on => { ST.pen.toggle(on); $('#rpen').checked = on; $('#mpen').classList.toggle('on', on); };
    const setTool = t => { if (!ST.pen.isOn()) penOn(true); ST.pen.setTool(t); mark('tool', t); $('#mtxt').classList.toggle('on', t === 'text'); };
    const setCol = c => { ST.pen.setColor(c); mark('col', c); if (ST.pen.tool() !== 'text') setTool('pen'); };
    const setW = w => { ST.pen.setWidth(+w); mark('w', w); };
    const setUI = on => { ST.ui = on; rec.classList.toggle('noui', !on); if (!on) rec.classList.remove('sheet'); };
    const setBare = on => { ST.bare = on; rec.classList.toggle('bare', on); };
    const recMode = () => { setUI(false); setBare(false); };
    const setRev = on => {   // يرجّع: تغيّرت؟ (القلم التلقائي يكشفها بنفسه ويرجّعها)
      on = !!on; if (ST.reveal === on) return false; ST.reveal = on;
      tk.classList.toggle('rev', on); if (CHM) chOk(tk, on); else tk.querySelectorAll('.tk-o').forEach(o => o.classList.toggle('ok', on && +o.dataset.i === it.ans));
      const rr = $('#rrev'); if (rr) rr.textContent = on ? '↺ إخفاء الإجابة' : '✅ كشف الإجابة';
      const l = $('#lrev'); if (l) { l.classList.toggle('on', on); l.title = on ? 'إخفاء الإجابة · R' : 'كشف الإجابة · R'; l.setAttribute('aria-label', l.title); }
      B.place(); cast(); return true;
    };
    const reveal = () => { if (!NOANS) setRev(!ST.reveal); };
    const clear = () => { ST.pen.clear(); B.clear(); cast(); }, undo = () => { ST.pen.undo(); cast(); };
    // 🖼 بالطول (9:16) أو بالعرض (16:9): نفس البطاقة، السؤال يسار و«الحل» يمين · الكتابة اليدوية تنمسح (أماكن كل شي تغيّرت) والقلم التلقائي يعيد رسمه لحاله
    const setLand = on => {
      if (CHM) return;   // مقطع التحدي دايم بالطول (9:16)
      on = !!on; if (ST.land === on) return; ST.land = on; lsSet('qg_stland', on ? 1 : 0);
      const had = ST.pen.getStrokes().length; ST.pen.setKey(null, []);
      tk.classList.toggle('land', on); stFitQ(tk); const ot = $('#rortip'); if (ot) ot.hidden = !on;   // 📱 v137: تنبيه تيك توك
      rec.querySelectorAll('[data-or]').forEach(b => { const v = b.dataset.or === '1' ? on : !on; b.classList.toggle('on', v); b.setAttribute('aria-pressed', v); });
      const l = $('#lland'); l.classList.toggle('on', on); l.setAttribute('aria-pressed', on);
      cast(); toast((on ? 'البطاقة صارت بالعرض (للتيك توك خلّها بالطول)' : 'البطاقة رجعت بالطول') + (had ? ' · انمسحت كتابتك لأن أماكن الأسئلة تغيّرت' : ''));
    };
    // الضغط على الأدوات ما ياخذ التركيز من النص اللي ينكتب (عشان اللون والحجم يتغيّرون عليه)
    rec.querySelectorAll('[data-tool],[data-col],[data-w],#rundo,#rclr,#lundo,#lclr,#mtxt,#mundo,#mclr,[data-or],#lland').forEach(b => b.addEventListener('pointerdown', e => e.preventDefault()));
    rec.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => setTool(b.dataset.tool));
    rec.querySelectorAll('[data-col]').forEach(b => b.onclick = () => setCol(b.dataset.col));
    rec.querySelectorAll('[data-w]').forEach(b => b.onclick = () => setW(b.dataset.w));
    $('#rundo').onclick = $('#mundo').onclick = $('#lundo').onclick = undo;
    $('#rclr').onclick = $('#mclr').onclick = $('#lclr').onclick = clear;
    $('#lclr').title = 'مسح الكتابة والترجمات · C'; $('#lclr').setAttribute('aria-label', $('#lclr').title); $('#rclr').title = 'مسح الكتابة والترجمات';
    $('#rpen').onchange = e => penOn(e.target.checked);
    $('#mpen').classList.add('on'); $('#mpen').onclick = () => penOn(!ST.pen.isOn());
    $('#mtxt').onclick = () => setTool(ST.pen.tool() === 'text' ? 'pen' : 'text');
    ['#rrev', '#mrev', '#lrev'].forEach(x => { const b = $(x); if (b) b.onclick = reveal; }); if (NOANS) $('#mrev').hidden = true;
    $('#rhide').onclick = $('#mhide').onclick = recMode;
    $('#lbare').onclick = () => setBare(true);
    rec.querySelectorAll('[data-or]').forEach(b => b.onclick = () => setLand(b.dataset.or === '1'));
    if ($('#lland')) $('#lland').onclick = () => setLand(!ST.land);
    rec.querySelectorAll('[data-tpl]').forEach(b => b.onclick = () => { if (b.dataset.tpl === TPL) return; lsSet('qg_sttpl', b.dataset.tpl); route(); });
    $('#lpanel').onclick = () => setUI(true);
    $('#rshow').onclick = () => setBare(false);
    $('#mmore').onclick = () => rec.classList.toggle('sheet');
    const rnd = () => { location.hash = `studio-${kind}-${stRandom(kind, data, n)}`; };
    if ($('#rrnd')) $('#rrnd').onclick = rnd; if ($('#lrnd')) $('#lrnd').onclick = rnd;
    // ⏭ سؤال ثاني: اللي بعده بترتيب «الأسهل أول» وما تصوّر
    const skip = () => { const i = list.indexOf(it); for (let j = 1; j < list.length; j++) { const x = list[(i + j) % list.length]; if (!stOf(kind + x.n)) { location.hash = `studio-${kind}-${x.n}`; return; } } location.hash = `studio-${kind}-${next}`; };
    if (CHM) {
      ['#chskip', '#lskip'].forEach(x => { const b = $(x); if (b) b.onclick = skip; });
      if ($('#chdayi')) {
        $('#chdayi').oninput = e => { const v = Math.max(1, Math.min(9999, parseInt(e.target.value, 10) || 1)); lsSet('qg_stday', v); const d = $('#chday'); if (d) d.textContent = v; cast(); };
        $('#chdayi').onchange = e => e.target.blur();   // Enter يثبّت الرقم ويرجّع المسافة لتشغيل المقطع
        $('#chlinei').onchange = e => { const m = lsGet('qg_stline', null) || {}; m[key] = +e.target.value; lsSet('qg_stline', m); const l = $('#chline'); if (l) { l.textContent = chLine(kind, it, n)[1]; chFit(tk); } const d = $('#chdesct'); if (d) d.textContent = chDesc(kind, it, n); cast(); e.target.blur(); };
      }
      const copy = async (t, ok) => { try { await navigator.clipboard.writeText(t); toast(ok); } catch (e) { prompt('انسخ:', t); } };
      if (kind === 'f') {   // الكلمة: تتغيّر بالإطار والرد والوصف مع بعض
        $('#chkwi').oninput = e => { lsSet('qg_stkw', String(e.target.value || '').trim().slice(0, 20)); const w = chKw(); const v = $('#chkwv'); if (v) { v.textContent = w; chFit(tk); } rec.querySelectorAll('.kwv').forEach(x => x.textContent = w); const d = $('#chdesct'); if (d) d.textContent = chDesc(kind, it, n); cast(); };
        $('#chkwi').onchange = e => e.target.blur();
        $('#chdm').onclick = () => copy(chDm(), 'انتسخ الرد ✓ الصقه في رسائل تيك توك');
        $('#chlink').onclick = () => copy(CH_GIFT, 'انتسخ الرابط ✓');
      }
      rec.querySelectorAll('[data-tip]').forEach(c => c.onchange = () => { const m = lsGet('qg_stchk', null) || {}; let v = m[key] || 0; v = c.checked ? v | (1 << +c.dataset.tip) : v & ~(1 << +c.dataset.tip); if (v) m[key] = v; else delete m[key]; lsSet('qg_stchk', m); });
      // 📋 الوصف: جملة التحدي أول سطر · سطر عن الدورة · الهاشتاقات · رقم التواصل آخر شي
      $('#chdesc').onclick = () => copy(chDesc(kind, it, n), 'انتسخ وصف المقطع ✓');
    }
    // 🎬 حالة السؤال: اللوحة = ثلاث خطوات (اضغط الخطوة · ضغطة ثانية على الحالية ترجّعها خطوة) · زر العمود = الخطوة الجاية (بعد «تم النشر» يوقف: تغييرها من اللوحة)
    const paintSt = () => {
      const i = stIx(stOf(key)), P = ST.sts[key], d = ST_ST[i], nx = ST_ST[i + 1];
      rec.querySelectorAll('#rstt [data-st]').forEach((b, j) => { b.classList.toggle('on', j === i); b.classList.toggle('past', j < i); b.setAttribute('aria-pressed', j === i); });
      $('#rsth').innerHTML = d ? `${d[1]} ${d[2]} · ${fmtD(P.at)}${nx ? `<br>الخطوة الجاية: «${nx[2]}»` : ''}` : 'لسا ما تصوّر · بعد ما تخلّص التصوير اضغط «تم التصوير».';
      const l = $('#lpost'); l.className = 'rb' + (d ? ' st-' + d[0] : ''); l.querySelector('i').innerHTML = ST_IC[d ? (d[0] === 'post' ? 'posted' : d[0]) : 'post']; l.querySelector('small').textContent = d ? d[3] : 'ما تصوّر';
      l.title = (d ? 'الحالة: ' + d[2] : 'لسا ما تصوّر') + (nx ? ` · اضغط: «${nx[2]}»` : ' · تغييرها من اللوحة'); l.setAttribute('aria-label', l.title);
    };
    const setSt = async st => { const bs = [...rec.querySelectorAll('#rstt [data-st]'), $('#lpost')]; bs.forEach(b => b.disabled = true); if (await stSet(key, st)) { paintSt(); const d = ST_ST[stIx(st)]; toast(d ? `${d[1]} ${d[2]} ✓` : 'رجع «لسا ما تصوّر»'); } bs.forEach(b => b.disabled = false); };
    rec.querySelectorAll('#rstt [data-st]').forEach(b => b.onclick = () => { const i = stIx(stOf(key)), j = stIx(b.dataset.st); setSt(j === i ? (i ? ST_ST[i - 1][0] : '') : b.dataset.st); });
    $('#lpost').onclick = () => { const i = stIx(stOf(key)); if (i >= ST_ST.length - 1) { toast('📢 منشور ✓ · غيّر الحالة من اللوحة'); return; } setSt(ST_ST[i + 1][0]); };
    paintSt();
    // 🖼 الثمنيل: يتجهّز بعد ما تفتح الصفحة، ويتجدد لما يتغيّر رقم السلسلة أو الكلمة
    let thURL = '', thT = 0, thN = 0;
    const thPaint = () => { clearTimeout(thT); thT = setTimeout(async () => {
      const my = ++thN;
      try {
        const cv = await stThumb(kind, it, n, !CHM), b = await new Promise(r => cv.toBlob(r, 'image/png'));
        if (my !== thN || !b || !rec.isConnected) return;
        if (thURL) URL.revokeObjectURL(thURL); thURL = URL.createObjectURL(b);
        const im = $('#chthi'); im.src = thURL; im.dataset.t = cv.dataset.t; im.dataset.s = cv.dataset.s; im.hidden = false; $('#chthl').hidden = true; $('#chthd').disabled = false;
      } catch (e) { const l = $('#chthl'); if (l) { l.hidden = false; l.textContent = 'ما قدرنا نجهّز الثمنيل، حدّث الصفحة'; } CERR('thumb: ' + (e && e.message)); }
    }, 250); };
    $('#chthd').onclick = () => { if (!thURL) return; const a = document.createElement('a'); a.href = thURL; a.download = thName(kind, it, n); document.body.appendChild(a); a.click(); a.remove(); toast('نزل الثمنيل ✓'); };
    thPaint();
    if ($('#chdayi')) $('#chdayi').addEventListener('input', thPaint);
    if ($('#chkwi')) $('#chkwi').addEventListener('input', thPaint);
    // 🎯 مقطع التحدي: ابدأ / أول لقطة / شاشة التسجيل
    if (CHM) {
      try { SAYC = window.__stSay = stCh({ tk, kind, n, it, setRev, pen: () => ST.pen }); } catch (e) { SAYC = null; CERR('stCh: ' + (e && e.message)); }
      if (SAYC) {
        ['#chgo', '#lplay'].forEach(x => { const b = $(x); if (b) b.onclick = () => SAYC.start(); });
        ['#chre', '#lreset'].forEach(x => { const b = $(x); if (b) b.onclick = () => SAYC.reset(); });
        $('#chview').onclick = () => SAYC.openView();
        if ($('#chsnd')) $('#chsnd').onchange = e => { SAYC.setSnd(e.target.checked); e.target.blur(); };
        ['#chgo', '#chre', '#lplay', '#lreset'].forEach(x => { const b = $(x); if (b) b.addEventListener('pointerdown', e => e.preventDefault()); });
      }
    }
    // 🎙️ الشرح التلقائي (لو انحمّل محرّكه)
    else if (QH) {
      try { SAYC = window.__stSay = stSay({ rec, stage: rec.querySelector('.stage'), tk, kind, n, it, B, setRev, pen: () => ST.pen }); }
      catch (e) { SAYC = null; CERR('stSay: ' + (e && e.message)); }
      if (SAYC) {
        $('#lsay').onclick = $('#rsay').onclick = () => SAYC.setBar(!SAYC.bar());
        $('#rview').onclick = () => SAYC.openView();
        $('#rhand').onchange = e => { SAYC.setHand(e.target.checked); e.target.blur(); };
        $('#lsay').addEventListener('pointerdown', e => e.preventDefault());
      } else { const s = $('.rp-say'); if (s) s.remove(); const l = $('#lsay'); if (l) l.remove(); }
    }
    // اختصارات الكيبورد بمكان الزر (تشتغل حتى لو الكيبورد عربي)
    const KEYS = { KeyR: reveal, KeyZ: undo, KeyC: clear, KeyP: () => setTool('pen'), KeyT: () => setTool('text'), KeyE: () => setTool('eraser'), KeyL: () => { if (!CHM) setLand(!ST.land); }, KeyH: () => ST.ui ? recMode() : setBare(!ST.bare) };
    window.__stKey = e => { if (e.target.closest && e.target.closest('input:not([type=checkbox]),textarea,[contenteditable]')) return; if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (SAYC && SAYC.key(e)) return;
      if (e.key === 'ArrowLeft') location.hash = `studio-${kind}-${next}`; else if (e.key === 'ArrowRight') location.hash = `studio-${kind}-${prev}`;
      else if (e.key === 'Escape') setUI(true); else if (KEYS[e.code]) { e.preventDefault(); KEYS[e.code](); } };
    document.addEventListener('keydown', window.__stKey);
  }
  // 🖥 شاشة التسجيل: البطاقة لحالها (بدون أي أدوات)، تمشي مع صفحة التصوير اللي فتحتها: السطر والقلم التلقائي، الإجابة، الترجمات، وكتابتك
  // نقرتين أو F = ملء الشاشة · المسافة / Backspace هنا تمشّي السكربت هناك · سجّل هذي النافذة ببرنامج التسجيل
  async function renderStView() {
    stFont(); document.title = 'شاشة التسجيل | Q-Guide'; document.body.classList.add('rec-on');
    const wait = `<div class="stv-w"><b>🖥 شاشة التسجيل</b><span>${window.opener ? 'افتح سؤال في استوديو تيك توك بالنافذة الثانية، والبطاقة تطلع هنا لحالها. سجّل هذي النافذة.' : 'افتح هذي الشاشة من زر 🖥 في صفحة التصوير، عشان تمشي معها.'}</span><small>نقرتين أو F = ملء الشاشة</small></div>`;
    app.innerHTML = `<div class="stv" id="stv">${wait}</div>`;
    let data; try { [data] = await Promise.all([stData(), stHandLoad(), loadVocab(), stFontReady()]); } catch (e) { const w = $('#stv'); if (w) w.innerHTML = '<div class="stv-w"><b>تعذّر التحميل</b><span>حدّث الصفحة.</span></div>'; return; }
    if (location.hash !== '#studio-view') return;
    const W = $('#stv'), V = { k: '', tk: null, B: null, pen: null, hand: null, lines: null, it: null, seen: '', land: false, ch: false, seq: null, t0: 0, line: '', day: 0, kw: '' };
    const kill = () => { if (V.hand) V.hand.destroy(); if (V.pen) V.pen.destroy(); if (V.seq) V.seq.destroy(); V.hand = V.pen = V.B = V.tk = V.it = V.seq = null; V.k = V.seen = V.line = V.kw = ''; V.ch = false; V.t0 = V.day = 0; };
    const build = (kind, n, m) => {
      kill(); const it = (/^[qv]$/.test(kind) ? data[kind === 'v' ? 'verbal' : 'quant'] || [] : stList(kind, data)).find(x => x.n === n); if (!it) { W.innerHTML = wait; return; }
      V.k = kind + n; V.it = it;
      if (m && m.tpl === 'ch') {   // 🎯 مقطع التحدي: نفس الإطار، والعدّ يمشي على نفس الساعة (t0) — بدون القلم التلقائي ولا الفقاعات
        V.ch = true; V.line = m.line || chLine(kind, it, n)[1]; V.day = m.day || chDay(); V.kw = m.kw || '';
        if (V.kw) lsSet('qg_stkw', V.kw);   // نفس الكلمة اللي بصفحة التصوير
        W.innerHTML = stChCard(kind, it, n, { line: V.line, day: V.day }).html; V.tk = W.querySelector('#tk'); chFit(V.tk);
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (V.tk && V.tk.isConnected && V.ch) chFit(V.tk); });
        V.pen = QGPen.attach(V.tk, { bar: false, storageKey: null, text: true, zMin: true }); V.pen.toggle(false);
        V.seq = chSeq(V.tk, chPlan(kind), (p, q) => { chShow(V.tk, q); setRev(p === 'rev'); });
        return;
      }
      W.innerHTML = stCard(kind, it, n, V.land).html; V.tk = W.querySelector('#tk'); stFitQ(V.tk); V.B = stBubbles(V.tk);
      V.pen = QGPen.attach(V.tk, { bar: false, storageKey: null, text: true, zMin: true }); V.pen.toggle(false);
      V.hand = QGHand.hand(V.tk, stHandApi(V.tk, kind, it, null, null)); V.lines = stLines(kind, it);
    };
    const setRev = on => { V.tk.classList.toggle('rev', on); if (V.ch) chOk(V.tk, on); else V.tk.querySelectorAll('.tk-o').forEach(o => o.classList.toggle('ok', on && +o.dataset.i === V.it.ans)); if (V.B) V.B.place(); };
    const showCh = m => {   // 🎯 مقطع التحدي
      const k = m.kind + m.n; if (k !== V.k || !V.ch) build(m.kind, m.n, m); if (!V.tk) return;
      if (m.line && m.line !== V.line) { V.line = m.line; const l = V.tk.querySelector('#chline'); if (l) { l.textContent = m.line; chFit(V.tk); } }
      if (m.day && m.day !== V.day) { V.day = m.day; const d = V.tk.querySelector('#chday'); if (d) d.textContent = m.day; }
      if (m.kw && m.kw !== V.kw) { V.kw = m.kw; lsSet('qg_stkw', m.kw); const w = V.tk.querySelector('#chkwv'); if (w) { w.textContent = m.kw; chFit(V.tk); } }
      if (m.ink) V.pen.setKey(null, m.ink);
      V.pen.setCur(m.cur || null);
      const t0 = +m.t0 || 0; if (t0 !== V.t0) { V.t0 = t0; if (t0) V.seq.start(t0); else { V.seq.stop(); setRev(false); } }
      if (!V.seq.t0() && V.tk.classList.contains('rev') !== !!m.rev) setRev(!!m.rev);
    };
    // 🖼 البطاقة بالعرض: النافذة تقلب طولها وعرضها (لو كانت بالشكل الثاني) عشان البطاقة تعبّيها
    const fitWin = land => { if (document.fullscreenElement || !window.opener) return; const iw = innerWidth, ih = innerHeight; if ((iw > ih) === land) return; try { resizeTo(ih + outerWidth - iw, iw + outerHeight - ih); } catch (e) {} };
    const show = m => {
      if (!m.kind) { if (V.k) { kill(); W.innerHTML = wait; } return; }
      if (m.tpl === 'ch') { if (V.land) { V.land = false; fitWin(false); } return showCh(m); }
      if (!!m.land !== V.land) { V.land = !!m.land; if (V.tk && !V.ch) { V.tk.classList.toggle('land', V.land); stFitQ(V.tk); } fitWin(V.land); }
      const k = m.kind + m.n; if (k !== V.k || V.ch) build(m.kind, m.n); if (!V.tk) return;
      if (m.ink) V.pen.setKey(null, m.ink);
      V.pen.setCur(m.cur || null);
      if (V.tk.classList.contains('rev') !== !!m.rev) setRev(!!m.rev);
      const all = [...V.tk.querySelectorAll('.tw')], want = new Set((m.trs || []).map(i => all[i]).filter(Boolean));
      want.forEach(w => { if (!V.B.has(w)) V.B.show(w); }); V.B.TR.forEach((b, w) => { if (!want.has(w)) V.B.hide(w); });
      V.hand.setOn(!!m.hand);
      const hk = [k, m.i, m.seq, m.hand ? 1 : 0].join(':');
      if (hk !== V.seen) { V.seen = hk; V.hand.enter(V.lines, k, m.i, m.el >= 0 ? 'step' : 'jump', Math.max(0, m.el || 0), m.sp); }
      V.tk.classList.toggle('cta', !!(V.lines[m.i] && V.lines[m.i].cta));
    };
    const onMsg = e => { if (e.source !== window.opener || e.origin !== location.origin) return; const m = e.data; if (!m || m.qg !== 'stv') return; try { show(m); } catch (err) { CERR('stview: ' + (err && err.message)); } };
    addEventListener('message', onMsg);
    const hello = () => { try { if (window.opener && !window.opener.closed) window.opener.postMessage({ qg: 'stc', t: 'hello', vis: document.visibilityState, need: V.tk ? 0 : 1 }, location.origin); } catch (e) {} };
    hello(); const hi = setInterval(hello, 1500); document.addEventListener('visibilitychange', hello);
    const full = () => { try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen(); } catch (e) {} };
    let idleT = 0; const wake = () => { W.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(() => W.classList.add('idle'), 1800); };
    W.addEventListener('dblclick', () => { try { getSelection().removeAllRanges(); } catch (e) {} full(); }); W.addEventListener('mousemove', wake); wake();
    window.__stKey = e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'KeyF') { e.preventDefault(); return full(); }
      const k = e.key, nx = e.code === 'Space' || k === 'Enter' || k === 'PageDown', pv = k === 'Backspace' || k === 'PageUp'; if (!nx && !pv) return;
      e.preventDefault(); if (e.repeat) return; try { if (window.opener) window.opener.postMessage({ qg: 'stc', t: 'key', k: nx ? 'next' : 'prev' }, location.origin); } catch (err) {}
    };
    document.addEventListener('keydown', window.__stKey);
    window.__stView = { destroy() { clearInterval(hi); clearTimeout(idleT); removeEventListener('message', onMsg); document.removeEventListener('visibilitychange', hello); kill(); } };
  }
  // i18n:on
  // ---------- avatar / profile ----------
  // 🎭 أشكال جاهزة (DiceBear): بذرة عشوائية (مو الإيميل — الرابط يطلع للطلاب في لوحة الصدارة) و«🔀 أشكال ثانية» يغيّرها
  const PRESETS = ['adventurer', 'avataaars', 'big-smile', 'bottts', 'fun-emoji', 'lorelei', 'micah', 'miniavs', 'notionists', 'personas', 'pixel-art', 'thumbs'];
  function avatarHtml(url, name, size) {
    const nm = String(name || '').replace(/[?؟]/g, '').trim(); const init = esc(nm.charAt(0) || '👤'); const sz = size || 40;
    let hsh = 0; for (const ch of nm) hsh = (hsh * 31 + ch.charCodeAt(0)) >>> 0; const hue = hsh % 360;
    const st = `width:${sz}px;height:${sz}px;font-size:${Math.round(sz * .45)}px;background:hsl(${hue} 55% 42%);color:#fff`;
    return url ? `<img class="av" src="${esc(url)}" width="${sz}" height="${sz}" alt="" referrerpolicy="no-referrer" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'av ini',textContent:'${init}',style:'${st}'}))">`
      : `<span class="av ini" style="${st}">${init}</span>`;
  }
  function presetUrl(style, seed) { return `https://api.dicebear.com/9.x/${style}/svg?seed=${encodeURIComponent(seed)}&radius=50&backgroundType=solid&backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf`; }
  const newSeed = () => 'qg' + Math.random().toString(36).slice(2, 8);
  // 👤 «ملفي» (#me): موعد انتهاء الاشتراك · الاسم · المدرسة · الصورة
  const SUB_LBL = { yt: ['▶️', _T('عضوية يوتيوب')], free: ['🎁', _T('اشتراك مجاني')], bank: ['🏦', _T('تحويل بنكي')], pay: ['💳', _T('دفع إلكتروني')] };
  const meDay = (t, wd) => new Date(t).toLocaleDateString(EN ? 'en-GB' : 'ar-SA-u-ca-gregory-nu-latn', Object.assign({ day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Riyadh' }, wd ? { weekday: 'long' } : {}));
  const ME = { seeds: null };
  async function renderProfile() {
    document.title = _T('ملفي | Q-Guide');
    app.innerHTML = topbar(_T`<span class="ttl">👤 ملفي</span><span class="sp"></span>`, _T`<a class="ib" href="#" title="الرئيسية">→</a>`) + '<main class="wrap mepage"><div class="center" style="padding:60px 0"><div class="spin" style="margin:0 auto"></div></div></main>';
    bindCtl();
    let P;
    try { P = await api({ op: 'profile', session: auth.session }); } catch (e) { P = null; }
    if (location.hash !== '#me') return;
    if (!P || !P.ok) { $('.mepage').innerHTML = `<div class="sum">${esc((P && P.msg) || _T('تعذّر تحميل ملفك، تأكد من النت وحدّث الصفحة.'))}</div>`; return; }
    if (!ME.seeds) ME.seeds = PRESETS.map(newSeed);
    meDraw(P);
  }
  function meDraw(P) {
    const W = $('.mepage'); if (!W) return;
    const S = P.sub || {}, now = P.now || Date.now(), name = P.name || auth.display || auth.name || '';
    // 📅 الاشتراك: الأيام الباقية بتقويم الرياض + شريط من البداية للنهاية
    let subHtml = '', chip = '';
    if (S.state === 'staff') { chip = S.role === 'owner' ? _T('👑 المالك') : _T('🛡 مشرف'); subHtml = _T`<p class="msubtx">${S.role === 'owner' ? _T('أنت مالك الموقع، ما تحتاج اشتراك.') : _T('حسابك مشرف، ما يحتاج اشتراك.')}</p>`; }
    else if (S.state === 'free') { chip = _T('🆓 حساب مجاني'); subHtml = _T`<p class="msubtx">حسابك مجاني: تقدر تجرّب القسم 1 والنموذج 1 والاختبار المحاكي 1. اشترك عشان تنفتح لك الدورة.</p><div class="msubact"><button type="button" class="btn gold" data-sub>⭐ اشترك في الدورة</button></div>`; }
    else if (S.state === 'ended') { chip = _T('⛔ اشتراك منتهي'); subHtml = _T`<p class="msubtx">انتهى اشتراكك في الدورة. جدّده وترجع لك كل الأقسام والنماذج مع تقدّمك.</p><div class="msubact"><button type="button" class="btn gold" data-sub>↻ جدّد اشتراكك</button></div>`; }
    else {
      const L = SUB_LBL[S.t] || SUB_LBL.yt; chip = L[0] + ' ' + L[1];
      // 📦 باقته: «التدريب» (مع زر الترقية لو الباقة الثانية تنباع) · «التأسيس والتدريب» · القديم (بدون باقة) = كل المحتوى
      const pkRow = S.plan === 'train' ? _T`<div class="mepk"><span class="mepk-i" aria-hidden="true">📦</span><div class="mepk-t"><b>باقتك: التدريب</b><span>كل الأقسام والنماذج والاختبارات المحاكية، بدون التأسيس.</span></div>${pkTwo() ? _T('<button type="button" class="btn sm" data-up="">⬆️ رقّ للتأسيس والتدريب</button>') : ''}</div>`
        : S.pkg === 'train' && S.fu ? _T`<div class="mepk"><span class="mepk-i" aria-hidden="true">📦</span><div class="mepk-t"><b>باقتك: التدريب</b><span>التأسيس مفتوح لك لين ${meDay(S.fu)}، وبعدها بدون التأسيس.</span></div></div>`
        : S.pkg === 'full' ? _T`<div class="mepk"><span class="mepk-i" aria-hidden="true">📦</span><div class="mepk-t"><b>باقتك: التأسيس والتدريب</b><span>كل المحتوى مفتوح لك: التأسيس والتدريب والاختبارات المحاكية.</span></div></div>`
        : S.plan ? _T`<div class="mepk"><span class="mepk-i" aria-hidden="true">📦</span><div class="mepk-t"><b>كل المحتوى مفتوح لك</b><span>التأسيس والتدريب والاختبارات المحاكية.</span></div></div>` : '';
      if (S.until) {
        const left = rDay(S.until) - rDay(now), span = Math.max(1, S.until - (S.start || S.until - 30 * 864e5)), pct = Math.min(100, Math.max(0, Math.round((now - (S.start || S.until - span)) * 100 / span)));
        const tone = left < 0 ? 'bad' : left <= 3 ? 'warn' : left <= 7 ? 'mid' : 'ok';
        const big = left < 0 ? _T('انتهت المدة') : left === 0 ? _T('آخر يوم') : EN ? enN(left, 'day', 'days') + ' left' : left === 1 ? _T('باقي يوم') : left === 2 ? _T('باقي يومين') : _T`باقي ${left} ${left <= 10 ? _T('أيام') : _T('يوم')}`;
        // 🔁 التجديد من الموقع (نفس نافذة الدفع): زر واضح لما يقرب يخلص، ورابط صغير قبلها — التجديد يضيف الشهر على موعد النهاية
        const soon = left <= 3 || !!(auth.renew && auth.renew.nag);
        subHtml = _T`<div class="msub ${tone}"><div class="msubn"><b>${big}</b><span>${left < 0 ? _T`كان آخر يوم ${meDay(S.until)}` : _T`ينتهي اشتراكك ${meDay(S.until, 1)}`}</span></div>
          <i class="pg" aria-hidden="true"><span style="width:${pct}%"></span></i>
          <div class="msubm"><span>${S.start ? _T`بدأ ${meDay(S.start)}` : ''}</span><span>${L[0]} ${L[1]}</span></div></div>
          ${pkRow}
          ${soon ? _T`<div class="msubact"><p>${left < 0 ? _T('جدّد اشتراكك عشان ما ينقفل حسابك.') : _T('اشتراكك قرب يخلص. جدّده عشان تكمّل بدون انقطاع.')}</p><button type="button" class="btn gold" data-sub>↻ جدّد اشتراكك</button></div>`
            : pkTwo() ? _T`<div class="msubact quiet"><p>تبي تمدّد اشتراكك؟ مدة الباقة تنضاف على تاريخ النهاية.</p><button type="button" class="btn sm ghost" data-sub>↻ جدّد من الحين</button></div>`
            : _T`<div class="msubact quiet"><p>تبي تمدّد اشتراكك؟ التجديد يضيف شهر على تاريخ النهاية.</p><button type="button" class="btn sm ghost" data-sub>↻ جدّد من الحين</button></div>`}`;
      } else subHtml = pkRow + _T`<p class="msubtx">✓ اشتراكك فعّال (${L[0]} ${L[1]}).</p>`;
    }
    // 🎁 «ادعُ صديقك»: للمشترك اشتراكه شغّال والبرنامج شغّال
    const invCard = !['staff', 'free', 'ended'].includes(S.state) && auth.ref > 0 ? _T`<section class="mecard meinv"><a class="meinv-a" href="#invite"><span class="meinv-i" aria-hidden="true">🎁</span><span class="meinv-t"><b>ادعُ صديقك</b><span>${_T`إذا اشترك صديقك من رابطك، تاخذون الاثنين ${refDays(auth.ref)} مجاناً.`}</span></span><span class="meinv-go">رابطك ‹</span></a></section>` : '';
    // 🖼 الصورة: ارفع صورة · صورة قناتك في يوتيوب · أشكال جاهزة · بدون صورة — تتغيّر على طول
    const cur = P.avatar || '', opt = (u, inner, t, cls) => `<button type="button" class="meopt${cls ? ' ' + cls : ''}${u === cur ? ' on' : ''}" data-u="${esc(u)}" title="${t}" aria-label="${t}" aria-pressed="${u === cur}">${inner}</button>`;
    const avs = `<label class="meopt up" title="${_T('ارفع صورة من جهازك')}"><span aria-hidden="true">📷</span><small>${_T('ارفع صورة')}</small><input type="file" id="me-file" accept="image/*" hidden></label>`
      + (P.yt ? opt(P.yt, avatarHtml(P.yt, 'Y', 56), _T('صورة قناتك في يوتيوب')) : '')
      + PRESETS.map((st, i) => { const u = presetUrl(st, ME.seeds[i]); return opt(u, avatarHtml(u, '?', 56), _T('شكل جاهز')); }).join('')
      + (cur && cur.indexOf('dicebear') >= 0 && !PRESETS.some((st, i) => presetUrl(st, ME.seeds[i]) === cur) ? opt(cur, avatarHtml(cur, '?', 56), _T('صورتك الحالية')) : '')
      + (cur && cur.indexOf('/avatar/') >= 0 ? opt(cur, avatarHtml(cur, '?', 56), _T('صورتك المرفوعة')) : '')
      + opt('', `<span class="av ini" style="width:56px;height:56px;font-size:24px">${esc((name || '?').charAt(0))}</span>`, _T('بدون صورة'), 'none');
    W.innerHTML = _T`<section class="mehd">
        <div class="meav">${avatarHtml(cur, name, 96)}<a class="meavb" href="#me-av" title="غيّر صورتك" aria-label="غيّر صورتك">✎</a></div>
        <div class="mehx"><h1>${esc(name)}</h1><span class="memail" dir="ltr">${esc(P.email || auth.email || '')}</span>
          <div class="mechips"><span class="mechip s-${S.state || 'active'}">${chip}</span>${P.school ? `<span class="mechip">🏫 ${esc(P.school)}</span>` : ''}</div></div>
      </section>
      <section class="mecard" aria-labelledby="me-h1"><h2 id="me-h1">📅 اشتراكك</h2>${subHtml}</section>${invCard}
      <section class="mecard" aria-labelledby="me-h2"><h2 id="me-h2">✏️ بياناتك</h2>
        <div class="mefields"><label class="mef"><span>اسمك في لوحة الصدارة</span><input id="me-name" maxlength="30" autocomplete="nickname" value="${esc(name)}"></label>
          <label class="mef"><span>مدرستك</span><input id="me-school" maxlength="60" placeholder="مثال: ثانوية الملك فهد" value="${esc(P.school || '')}"></label></div>
        <p class="mut menote">الاسم والصورة يشوفها الطلاب في لوحة الصدارة والساحة. المدرسة تبقى خاصة فيك.</p>
        <div class="meact"><button type="button" class="btn" id="me-save" disabled>حفظ</button><span class="mut" id="me-st" aria-live="polite"></span></div></section>
      <section class="mecard" id="me-av" aria-labelledby="me-h3"><div class="mecardh"><h2 id="me-h3">🖼 صورتك</h2><button type="button" class="lnk2" id="me-shuf">🔀 أشكال ثانية</button></div>
        <div class="meavs">${avs}</div>
        <p class="mut menote">اضغط على أي صورة وتتغيّر على طول.</p></section>
      <section class="mecard mefoot"><a class="btn ghost" href="${waUrl()}"${TGT}>💬 الدعم الفني على واتساب</a><button type="button" class="btn ghost melo" id="me-lo">${LOSVG} تسجيل الخروج</button></section>`;
    bindSub(W); bindUp(W);
    $('#me-lo').onclick = async () => { if (await QGDlg.confirm(_T('تسجيل الخروج؟'), { ok: _T('خروج') })) logout('', true); };
    // ✏️ الاسم والمدرسة: زر الحفظ يشتغل لما يتغيّر شي
    const nm = $('#me-name'), sc = $('#me-school'), sv = $('#me-save'), stt = $('#me-st');
    const dirty = () => { sv.disabled = nm.value.trim() === name && sc.value.trim() === (P.school || ''); stt.textContent = ''; };
    nm.oninput = dirty; sc.oninput = dirty;
    const save = async (body, okMsg) => {
      try { const r = await api(Object.assign({ op: 'profile_set', session: auth.session }, body)); if (!r.ok) { toast(r.msg || _T('تعذّر الحفظ')); return false; }
        P.name = r.name; P.avatar = r.avatar; P.school = r.school; auth.display = r.name; auth.avatar = r.avatar; lsSet(LS.auth, auth);
        const y = scrollY; meDraw(P); scrollTo({ top: y }); toast(okMsg); return true; } catch (e) { toast(_T('تعذّر الاتصال')); return false; } };
    sv.onclick = async () => { const n2 = nm.value.trim(); if (n2.length < 2) { toast(_T('اكتب اسماً أطول')); nm.focus(); return; }
      sv.disabled = true; stt.textContent = _T('جاري الحفظ…'); if (!await save({ name: n2, school: sc.value.trim() }, _T('تم الحفظ ✓'))) dirty(); };
    [nm, sc].forEach(i => i.onkeydown = e => { if (e.key === 'Enter' && !sv.disabled) sv.click(); });
    // 🖼 الصورة تتغيّر على طول
    W.querySelectorAll('.meopt[data-u]').forEach(b => b.onclick = () => { if (b.dataset.u === cur) return; W.querySelectorAll('.meopt').forEach(x => x.classList.add('dis')); save({ avatar: b.dataset.u }, _T('✓ تغيّرت صورتك')); });
    $('#me-file').onchange = async e => { const f = e.target.files[0]; if (!f) return; if (!/^image\//.test(f.type)) { toast(_T('اختر صورة')); return; }
      const ph = await shrinkImage(f, 160); save({ photo: ph }, _T('✓ تغيّرت صورتك')); };
    $('#me-shuf').onclick = () => { ME.seeds = PRESETS.map(newSeed); const y = scrollY; meDraw(P); scrollTo({ top: y }); };
    const ab = $('.meavb'); if (ab) ab.onclick = e => { e.preventDefault(); $('#me-av').scrollIntoView({ behavior: RM() ? 'auto' : 'smooth', block: 'start' }); };
  }
  function shrinkImage(file, size) {
    return new Promise(res => { const img = new Image(); img.onload = () => { const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'); const s = Math.min(img.width, img.height); x.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size); res(c.toDataURL('image/jpeg', .82)); }; img.src = URL.createObjectURL(file); });
  }

  // ---------- leaderboard ----------
  // i18n:off — صفحات المشرفين تبقى عربي (ما تنلف بـ _T)
  // ---------- 👑 لوحة المشرف ----------
  const SHEET_URL = 'https://docs.google.com/spreadsheets/d/1RaKf8jqdIJ2tsZx95jhxhqyNq0scSvnzPyfttYch8CI';
  const fmtD = t => { if (!t) return '—'; const d = new Date(t); const diff = (Date.now() - t) / 60000; if (diff < 60) return 'قبل ' + Math.max(1, Math.round(diff)) + ' د'; if (diff < 1440) return 'قبل ' + Math.round(diff / 60) + ' س'; return d.toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString('ar-SA-u-nu-latn', { hour: '2-digit', minute: '2-digit' }); };
  // 📅 موعد انتهاء الاشتراك (للمالك): البداية + شهر — الطالب الجديد ياخذ تاريخه تلقائياً، و«+ شهر» يمدّد
  const rDay = t => Math.floor((t + 3 * 3600000) / 864e5);
  const admDay = (t, y) => t ? new Date(t).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', Object.assign({ day: 'numeric', month: 'long', timeZone: 'Asia/Riyadh' }, y ? { year: 'numeric' } : {})) : '—';
  const arDays = n => n === 1 ? 'يوم' : n === 2 ? 'يومين' : n <= 10 ? n + ' أيام' : n + ' يوم';
  function subLeft(until) {   // ok = باقي أكثر من 3 أيام · soon · over = خلصت مدته
    if (!until) return { c: 'na', t: 'بدون تاريخ' };
    const t = Date.now();
    if (until <= t) { const d = rDay(t) - rDay(until); return { c: 'over', t: d ? 'انتهى قبل ' + arDays(d) : 'انتهى اليوم' }; }
    const d = rDay(until) - rDay(t); return { c: d <= 3 ? 'soon' : 'ok', t: d ? 'باقي ' + arDays(d) : 'ينتهي اليوم' };
  }
  const subOver = x => !x.banned && !x.ended && !x.end && x.until > 0 && x.until <= Date.now();
  const subCell = x => { if (x.banned || x.ended || x.end) return '<span class="sdt na">—</span>'; const L = subLeft(x.until); return `<span class="sdt ${L.c}"><b>${x.until ? admDay(x.until) : '—'}</b><small>${L.t}</small></span>`; };
  // اللي خلص موعده: قرار مباشر من الجدول — «＋ شهر» يمدّد على طول، و«⛔ إنهاء» يطلب تأكيد
  // (الكمبيوتر: تحت التاريخ · الجوال: سطر كامل تحت الصف فيه التاريخ والزرين)
  const subOverBtns = x => subOver(x) ? `<span class="sdx"><button type="button" class="sxm" data-sxm="${esc(x.email)}" title="تمديد اشتراكه شهر من اليوم">＋ شهر</button><button type="button" class="sxe" data-sxe="${esc(x.email)}" title="تأكيد إنهاء اشتراكه">⛔ إنهاء</button></span>` : '';
  // «+ شهر» من موعد النهاية (أو من اليوم لو خلص)
  // 🎁 v137 (المالك 26 نوفمبر 2026: «لما اعطي احد شهر مجاناً خل يجيه اشعار بالتطبيق والموقع انه جاه شهر مجاناً تمديد هدية»): يسأل أول —
  //    «🎁 هدية مجانية» (معلّمة من البداية) = تنبيه على أجهزته اللي مفعّل فيها التنبيهات + نافذة «جاك شهر مجاناً» أول ما يفتح الموقع أو التطبيق (API cf-99)
  async function subAddMonth(x, name) {
    const gift = await new Promise(res => {
      const md = document.createElement('div'); md.className = 'modal'; md.innerHTML = `<div class="m sdlg gmq" role="dialog" aria-modal="true" aria-labelledby="gmqh"><h3 id="gmqh">＋ شهر لـ${esc(name)}</h3>
        <p class="mut gmq-t">ينضاف شهر على موعد نهاية اشتراكه، ولو خلص من اليوم.</p>
        <label class="gmq-c"><input type="checkbox" id="gmq_g" checked><span><b>🎁 هدية مجانية</b><small>يوصله إشعار في الموقع والتطبيق إنه جاه شهر مجاناً تمديد هدية.</small></span></label>
        <div class="acts"><button type="button" class="btn sm" id="gmq_ok">＋ أضف الشهر</button><button type="button" class="btn sm ghost" id="gmq_x">إلغاء</button></div></div>`;
      document.body.appendChild(md); const done = v => { md.remove(); res(v); };
      md.onclick = e => { if (e.target === md) done(null); }; md.querySelector('#gmq_x').onclick = () => done(null);
      md.onkeydown = e => { if (e.key === 'Escape') done(null); };
      md.querySelector('#gmq_ok').onclick = () => done(md.querySelector('#gmq_g').checked ? 1 : 0);
      setTimeout(() => md.querySelector('#gmq_ok').focus(), 30);
    });
    if (gift == null) return null;
    try { const r = await admCall({ op: 'adm_sub_dates', email: x.email, add: 1, gift }); x.start = r.start; x.until = r.until; const g = r.gift;
      toast(`📅 ${name}: صار ينتهي ${admDay(r.until, 1)}` + (!gift ? '' : !g ? ' · ما انسجل إشعار الهدية' : g.sent ? ' · 🎁 وصله إشعار الهدية' : ' · 🎁 يشوف الهدية أول ما يفتح الموقع'));
      return r; } catch (e) { toast('ما انحفظ: ' + e.message); return null; }
  }
  // تعديل البداية والنهاية (النهاية الافتراضية = نفس يوم البداية بعد شهر)
  function subDatesDlg(x, name) {
    return new Promise(res => {
      const ymd = t => t ? new Date(t + 3 * 3600000).toISOString().slice(0, 10) : '';
      const nextM = v => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ''); if (!m) return ''; const last = new Date(Date.UTC(+m[1], +m[2] + 1, 0)).getUTCDate(); return new Date(Date.UTC(+m[1], +m[2], Math.min(+m[3], last))).toISOString().slice(0, 10); };
      const md = document.createElement('div'); md.className = 'modal'; md.innerHTML = `<div class="m sdlg" role="dialog" aria-modal="true" aria-labelledby="sdh"><h3 id="sdh">📅 موعد اشتراك ${esc(name)}</h3>
        <div class="sdgrid"><label><span>بداية الاشتراك</span><input type="date" id="sd_s" value="${ymd(x.start)}"></label><label><span>ينتهي في</span><input type="date" id="sd_u" value="${ymd(x.until)}"></label></div>
        <p class="mut sdhelp">لما تغيّر البداية، النهاية تصير نفس اليوم بعد شهر (وتقدر تغيّرها). الاشتراك يبقى شغّال لين آخر يوم النهاية.</p>
        <div class="acts"><button type="button" class="btn sm" id="sd_ok">حفظ</button><button type="button" class="btn sm ghost" id="sd_x">إلغاء</button></div></div>`;
      document.body.appendChild(md); const S = md.querySelector('#sd_s'), U = md.querySelector('#sd_u'), done = v => { md.remove(); res(v); };
      S.onchange = () => { const n = nextM(S.value); if (n) U.value = n; };
      md.onclick = e => { if (e.target === md) done(null); }; md.querySelector('#sd_x').onclick = () => done(null);
      md.onkeydown = e => { if (e.key === 'Escape') done(null); };
      md.querySelector('#sd_ok').onclick = async () => {
        if (!S.value || !U.value) return toast('اختر التاريخين'); if (U.value <= S.value) return toast('تاريخ النهاية لازم يكون بعد البداية');
        const b = md.querySelector('#sd_ok'); b.disabled = true;
        try { const r = await admCall({ op: 'adm_sub_dates', email: x.email, start: S.value, until: U.value }); x.start = r.start; x.until = r.until; toast(`📅 ${name}: ينتهي ${admDay(r.until, 1)}`); done(r); }
        catch (e) { toast('ما انحفظ: ' + e.message); b.disabled = false; }
      };
      setTimeout(() => S.focus(), 30);
    });
  }
  let ADM = { list: null, q: '', f: 'all', role: '', staff: null, members: null, mq: '', draft: '', subs: null, sf: 'all', sq: '', msub: 'free', regs: null, regsSync: null, regsAt: 0, rf: 'wait', rq: '', rt: {}, share: null };
  const isOwner = () => (ADM.role || auth.staff) === 'owner';
  const ROLE_T = { owner: '👑 مالك', admin: '🛡 مشرف كامل', viewer: '👁 متابعة فقط' };
  async function admLoadStaff(force) { if (ADM.staff && !force) { regsSoon(); return ADM.staff; } const r = await admCall({ op: 'adm_staff_list' }); ADM.staff = r; ADM.role = r.myRole || ''; if (auth.staff !== ADM.role) { auth.staff = ADM.role; lsSet(LS.auth, auth); } regsSoon(); return r; }
  async function admCall(body) { const r = await api(Object.assign({ session: auth.session }, body)); if (!r.ok) { if (r.error === 'kicked' || r.error === 'session') return logout(esc(r.msg || '')); throw new Error(r.msg || r.error); } return r; }
  async function renderAdmin() {
    document.title = 'لوحة الإدارة | Q-Guide';
    app.innerHTML = admTop('students');
    bindCtl(); $('#admref').onclick = () => { ADM.list = null; ADM.staff = null; renderAdmin(); };
    try { const [st] = await Promise.all([ADM.list ? null : admCall({ op: 'adm_students' }), admLoadStaff()]); if (st) { ADM.list = st.students; ADM.ever = st.ever; } } catch (e) { const a = $('#adm'); if (a) a.innerHTML = `<div class="sum">تعذّر التحميل: ${esc(e.message)}</div>`; return; }
    if (location.hash !== '#admin') return;
    app.innerHTML = admTop('students'); bindCtl(); $('#admref').onclick = () => { ADM.list = null; ADM.staff = null; renderAdmin(); };
    paintAdmin();
  }
  function paintAdmin() {
    const W = $('#adm'); if (!W) return; const all = ADM.list; const day = Date.now() - 86400000;
    const OW = isOwner(), stats = { n: all.filter(s => !s.banned && !s.ended).length, banned: all.filter(s => s.banned).length, today: all.filter(s => s.lastLogin > day).length, never: all.filter(s => !s.logins && !s.banned).length, over: all.filter(subOver).length };
    if (ADM.f === 'over' && !OW) ADM.f = 'all';
    const q = ADM.q.trim().toLowerCase();
    let list = all.filter(s => !q || [s.name, s.display, s.email, s.typed, s.phone, s.user].some(x => String(x || '').toLowerCase().includes(q)));
    if (ADM.f === 'banned') list = list.filter(s => s.banned); else if (ADM.f === 'today') list = list.filter(s => s.lastLogin > day); else if (ADM.f === 'never') list = list.filter(s => !s.logins && !s.banned); else if (ADM.f === 'over') list = list.filter(subOver);
    if (ADM.f === 'over') list.sort((a, b) => a.until - b.until); else list.sort((a, b) => (b.lastLogin || 0) - (a.lastLogin || 0));   // ⏰ اللي خلص شهره من زمان أول
    W.innerHTML = `<div class="astats${OW ? ' n6' : ''}">${OW && ADM.ever != null ? `<div class="ever" title="كل اللي اشتركوا في الدورة من بدايتها: الحاليين واللي انتهى اشتراكهم أو انحذفوا (ما يحسب المشرفين وحسابات التجربة)"><b>${ADM.ever}</b><span>🎓 كل اللي اشتركوا</span></div>` : ''}<div><b>${stats.n}</b><span>طالب مشترك الحين</span></div><div><b>${stats.today}</b><span>دخل آخر 24 ساعة</span></div><div><b>${stats.never}</b><span>لم يدخل الموقع</span></div>${OW ? `<button type="button" class="over${ADM.f === 'over' ? ' on' : ''}" data-f="${ADM.f === 'over' ? 'all' : 'over'}" title="اللي خلصت مدة اشتراكهم وما جدّدوا"><b>${stats.over}</b><span>⏰ خلصت مدتهم</span></button>` : ''}<div class="bad"><b>${stats.banned}</b><span>محظور</span></div></div>
      <div class="abar"><input id="aq" type="search" placeholder="ابحث بالاسم أو الإيميل أو الجوال أو اليوزر…" value="${esc(ADM.q)}"><div class="tabs sm">${[['all', 'الكل'], ['today', 'نشط اليوم'], ['never', 'لم يدخل']].concat(OW ? [['over', '⏰ خلصت مدتهم']] : [], [['banned', 'محظور']]).map(([k, t]) => `<button data-f="${k}" class="${ADM.f === k ? 'on' : ''}">${t}</button>`).join('')}</div></div>
      ${ADM.f === 'over' ? `<div class="rgsync warn overnote">⏰ هذول مر على اشتراكهم شهر كامل (من وقت تسجيلهم). لو جدّد الطالب اضغط «＋ شهر» تحت تاريخه، ولو ما جدّد اضغط «⛔ إنهاء».</div>` : ''}
      <div class="atable${OW ? ' dt' : ''}"><div class="arow head"><span class="c-st">الطالب</span><span class="c-ph">الجوال</span><span class="c-n">الأقسام</span><span class="c-n">المحاكي</span><span class="c-dt">آخر دخول</span>${OW ? '<span class="c-sub">ينتهي الاشتراك</span>' : ''}<span class="c-act">إجراءات</span></div>
      ${list.map(s => `<div class="arow ${s.banned ? 'banned' : ''}${OW && subOver(s) ? ' hasx' : ''}" data-e="${esc(s.email)}"><span class="c-st">${avatarHtml(s.avatar, s.display || s.name, 36)}<span class="who"><b>${esc(s.display || s.name || '—')}${s.display && s.display !== s.name ? ` <small class="mut">(${esc(s.name)})</small>` : ''}</b><small>${esc(s.typed || s.email)}${s.user ? ' · @' + esc(s.user) : ''}${s.manual ? (s.added_by === 'salla' ? ' · <span class="bdg pay">🛍 دفع عن طريق سلة</span>' : s.added_by === 'tap' ? ' · <span class="bdg pay">💳 دفع من الموقع</span>' : ' · <span class="bdg man">➕ من اللوحة</span>') : ''}${s.banned ? ' · <span class="bdg">⛔ محظور</span>' : s.ended ? ' · <span class="bdg">⛔ اشتراكه منتهي</span>' : s.session ? ' · <span class="bdg on">متصل</span>' : ''}</small>${OW && !s.banned && !s.ended && s.until ? (() => { const L = subLeft(s.until); return `<small class="sdm ${L.c}">⏰ ينتهي ${admDay(s.until)} · ${L.t}</small>`; })() : ''}</span></span><span class="c-ph ltr">${esc(s.phone || '—')}</span><span class="c-n">${s.results}</span><span class="c-n">${s.exams}</span><span class="c-dt">${fmtD(s.lastLogin)}</span>${OW ? `<span class="c-sub">${subCell(s)}${subOverBtns(s)}</span>` : ''}<span class="c-act"><button class="btn sm ghost" data-view="${esc(s.email)}">عرض</button>${OW ? `<a class="btn sm ghost rpb" href="#admin-report/${encodeURIComponent(s.email)}" title="التقرير الشامل" aria-label="التقرير الشامل لـ${esc(s.display || s.name || s.email)}">📊</a>` : ''}${ADM.role === 'viewer' ? '' : s.banned ? `<button class="btn sm" data-unban="${esc(s.email)}">فك الحظر</button>` : OW && s.ended ? `<button class="btn sm gone" data-gone="${esc(s.email)}" title="اشتراكه منتهي: احذفه من القائمة">🗑 حذف</button>` : `<button class="btn sm danger" data-ban="${esc(s.email)}">حظر</button>`}</span>${OW && subOver(s) ? `<div class="sdxrow"><small class="sdt over"><b>⏰ ${admDay(s.until)}</b> · ${subLeft(s.until).t}</small>${subOverBtns(s)}</div>` : ''}</div>`).join('') || '<div class="center mut" style="padding:30px">لا نتائج</div>'}</div>
      <p class="mut" style="font-size:12.5px;margin-top:10px">${list.length} من ${all.length} · الحظر دائم: يمنع دخول الموقع فوراً، ويطرد الجلسة، وخلال دقيقة يتحوّل في الشيت إلى "محظور" مع سحب الوصول لاختبارات الفورمز وملفات المذكرة. ${isOwner() ? 'لإضافة طالب بدون دفع استخدم «➕ إضافة يدوية». بيانات طلاب الشيت القديم تتعدّل من الشيت.' : 'لإضافة طالب أو تعديل بياناته استخدم الشيت.'}</p>`;
    $('#aq').oninput = e => { ADM.q = e.target.value; const pos = e.target.selectionStart; paintAdmin(); const i = $('#aq'); i.focus(); i.setSelectionRange(pos, pos); };
    W.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { ADM.f = b.dataset.f; paintAdmin(); });
    W.querySelectorAll('[data-view]').forEach(b => b.onclick = () => admStudent(b.dataset.view));
    W.querySelectorAll('.arow[data-e]').forEach(r => r.onclick = e => { if (e.target.closest('button,a')) return; admStudent(r.dataset.e); });
    W.querySelectorAll('[data-ban]').forEach(b => b.onclick = () => admBan(b.dataset.ban));
    W.querySelectorAll('[data-unban]').forEach(b => b.onclick = () => admUnban(b.dataset.unban));
    W.querySelectorAll('[data-gone]').forEach(b => b.onclick = async () => { const x = all.find(y => y.email === b.dataset.gone); if (!x) return;
      b.disabled = true; if (await subGoneOne(x.email, x.display || x.name || x.email)) { ADM.list = all.filter(y => y.email !== x.email); paintAdmin(); } else b.disabled = false; });
    // ⏰ خلص موعده: «＋ شهر» مباشر · «⛔ إنهاء» بعد التأكيد — الصف يتحدّث مكانه بدون إعادة تحميل
    const stOf = e => all.find(x => x.email === e), nmOf = x => x.display || x.name || x.email;
    const lock = (e, on) => W.querySelectorAll(`.arow[data-e="${CSS.escape(e)}"] .sdx button`).forEach(b => b.disabled = on);
    W.querySelectorAll('[data-sxm]').forEach(b => b.onclick = async () => {
      const x = stOf(b.dataset.sxm); if (!x) return; lock(x.email, true);
      if (await subAddMonth(x, nmOf(x))) { ADM.subs = null; paintAdmin(); } else lock(x.email, false); });
    W.querySelectorAll('[data-sxe]').forEach(b => b.onclick = async () => {
      const x = stOf(b.dataset.sxe); if (!x) return; lock(x.email, true);
      const at = await subEndOne(x.email, nmOf(x)); ADM.list = all;   // subEndOne يصفّر القائمة — نرجّعها ونعلّم الصف بس
      if (at) { x.ended = 1; x.session = 0; ADM.subs = null; paintAdmin(); } else lock(x.email, false); });
  }
  async function admBan(email) {
    const reason = await QGDlg.prompt('حظر ' + email + ' نهائياً من الدورة والموقع.\nاكتب السبب (اختياري):', '', { ok: 'حظر', danger: true }); if (reason === null) return;
    try { await admCall({ op: 'adm_ban', email, reason }); toast('⛔ تم الحظر'); ADM.list = null; renderAdmin(); } catch (e) { toast('خطأ: ' + e.message); }
  }
  async function admUnban(email) {
    if (!await QGDlg.confirm('فك الحظر عن ' + email + '؟\nملاحظة: في الشيت غيّر حالته إلى "مؤكد" مرة أخرى حتى يرجع يدخل.', { ok: 'فك الحظر' })) return;
    try { await admCall({ op: 'adm_unban', email }); toast('تم فك الحظر'); ADM.list = null; renderAdmin(); } catch (e) { toast('خطأ: ' + e.message); }
  }
  async function admStudent(email) {
    const m = document.createElement('div'); m.className = 'modal'; m.innerHTML = '<div class="m"><div class="center"><div class="spin" style="margin:0 auto"></div></div></div>'; document.body.appendChild(m);
    m.onclick = e => { if (e.target === m) m.remove(); };
    let d; try { d = await admCall({ op: 'adm_student', email }); } catch (e) { m.remove(); toast(e.message); return; }
    const st = d.student || {}, pf = d.profile || {}, mb = !d.student && d.member ? d.member : null; const fmtS = x => { const mm = Math.round(x / 60); return mm ? mm + ' د' : x + ' ث'; };
    const byTest = {}; d.exams.forEach(x => { (byTest[x.test] = byTest[x.test] || []).push(x); });
    m.querySelector('.m').innerHTML = `<h3 style="display:flex;align-items:center;gap:10px">${avatarHtml(pf.avatar || st.yt, pf.name || st.name, 44)}<span>${esc(pf.name || st.name || (mb && mb.name) || email)}<small class="mut" style="display:block;font-weight:400;font-size:13px">${esc((mb && mb.typed) || email)}</small></span></h3>
      ${d.ban ? `<div class="sum bad" style="padding:10px 14px;margin-bottom:10px">⛔ محظور منذ ${fmtD(d.ban.at)} بواسطة ${esc(d.ban.by_email)}${d.ban.reason ? ' — ' + esc(d.ban.reason) : ''}</div>` : ''}
      ${d.ended && !d.ban ? `<div class="sum bad" style="padding:10px 14px;margin-bottom:10px">⛔ اشتراكه منتهي منذ ${fmtD(d.ended.at)}: يدخل بالحساب المجاني بس.${isOwner() ? ' <button class="lnk" id="a_srest">↩️ إرجاع الاشتراك</button> <button class="lnk dng" id="a_gone">🗑 حذف من القائمة</button>' : ''}</div>` : ''}
      ${mb ? `<div class="sum mbox">${mb.added_by === 'salla' ? '🛍 اشترك بالدفع عن طريق سلة' : mb.added_by === 'tap' ? '💳 اشترك بالدفع من الموقع' : '➕ مشترك أُضيف من اللوحة بواسطة ' + esc((mb.added_by || '').split('@')[0])} · ${fmtD(mb.added_at)}${isOwner() ? ' <button class="lnk" id="a_mrm">حذف الاشتراك</button>' : ''}</div>` : ''}
      <div class="kv"><div><span>${mb ? 'الاسم' : 'الاسم في الشيت'}</span><b>${esc((mb ? mb.name : st.name) || '—')}</b></div><div><span>الجوال</span><b class="ltr">${esc(st.phone || '—')}</b></div><div><span>الجنس</span><b>${esc(st.gender || '—')}</b></div><div><span>يوزر يوتيوب</span><b>${esc(st.user || '—')}</b></div><div><span>الاسم المعروض</span><b>${esc(pf.name || '—')}</b></div><div><span>المدرسة</span><b>${esc(pf.school || '—')}</b></div><div><span>آخر دخول</span><b>${d.logins[0] ? fmtD(d.logins[0].ts) : 'لم يدخل'}</b></div></div>
      ${isOwner() && (d.student || d.member) && !d.ban ? (() => { const D = d.dates || {}, L = subLeft(D.until);
        return `<div class="sdbox ${d.ended ? 'na' : L.c}"><div class="sdl"><span>📅 بداية الاشتراك <b>${D.start ? admDay(D.start, 1) : '—'}</b></span><span>⏰ ينتهي <b>${D.until ? admDay(D.until, 1) : '—'}</b>${d.ended ? '' : ` <em>${L.t}</em>`}</span></div>
          <div class="sdb"><button class="btn sm" id="a_sm">＋ شهر</button><button class="btn sm ghost" id="a_sd">تعديل التاريخ</button></div></div>
          ${d.pk ? `<div class="sdpk">📦 الباقة: <b>${d.pk.plan === 'train' ? 'التدريب' : 'التأسيس والتدريب'}</b><small>${d.pk.plan === 'train' ? 'بدون التأسيس' : d.pk.fu ? `اشترى «التدريب»، والتأسيس مفتوح له لين ${admDay(d.pk.fu)}` : d.pk.pkg ? 'كل المحتوى' : 'مشترك من قبل الباقات: كل المحتوى'}</small><a class="lnk" href="#admin-subs" id="a_pk">تغيير الباقة</a></div>` : ''}`; })() : ''}
      <div class="acts">${isOwner() ? `<a class="btn sm gold" href="#admin-report/${encodeURIComponent(email)}" id="a_rep">📊 التقرير الشامل</a>` : ''}<button class="btn sm ghost" id="a_name">✏️ تعديل الاسم المعروض</button><button class="btn sm ghost" id="a_av">🖼 مسح الصورة</button><button class="btn sm ghost" id="a_kick">⎋ طرد الجلسة</button>${isOwner() && !d.ban && !d.ended && (d.student || d.member) ? '<button class="btn sm ghost dang" id="a_send">⛔ إنهاء الاشتراك</button>' : ''}${d.ban ? `<button class="btn sm" id="a_unban">فك الحظر</button>` : `<button class="btn sm danger" id="a_ban">⛔ حظر نهائي</button>`}</div>
      ${skillsBarsHtml(d.skills && d.skills.data ? histAgg(JSON.parse(d.skills.data)) : null, true)}
      <h4>📚 نتائج الأقسام (${d.results.length})${d.results.length ? ' <button class="lnk" id="a_rr">حذف الكل</button>' : ''}</h4>
      <div class="alist">${d.results.slice(0, 40).map(r => `<div><span>${esc(r.set_id)}</span><span>${r.correct}/${r.n} (${r.pct}%)</span><span>${fmtS(r.secs)}</span><span class="mut">${fmtD(r.ts)}</span></div>`).join('') || '<div class="mut">لا توجد</div>'}</div>
      <h4>🧪 الاختبارات المحاكية (${d.exams.length})</h4>
      <div class="alist">${Object.keys(byTest).map(t => byTest[t].map(x => `<div><span>${esc(t)} · م${x.attempt}</span><span>${x.done ? x.total + '/96 (' + x.pct + '%)' : 'لم يكتمل'}</span><span>${x.secs ? fmtS(x.secs) : '—'}</span><span class="mut">${fmtD(x.finished_at || x.started_at)}</span><button class="lnk" data-rx="${esc(t)}">إعادة تعيين</button></div>`).join('')).join('') || '<div class="mut">لا توجد</div>'}</div>
      <h4>🔑 آخر دخول (${d.logins.length})</h4>
      <div class="alist">${d.logins.slice(0, 10).map(l => `<div><span>${fmtD(l.ts)}</span><span>${esc(l.status)}</span><span class="mut ltr" style="font-size:11px">${esc((l.ua || '').replace(/^Mozilla\/5\.0 \(/, '').slice(0, 40))}</span></div>`).join('') || '<div class="mut">لا يوجد</div>'}</div>
      <div class="acts" style="justify-content:flex-end"><button class="btn sm ghost" id="a_close">إغلاق</button></div>`;
    const again = () => { m.remove(); ADM.list = null; renderAdmin(); };
    m.querySelector('#a_close').onclick = () => m.remove();
    m.querySelector('#a_name').onclick = async () => { const nm = await QGDlg.prompt('الاسم المعروض الجديد (اتركه فارغاً ليرجع لاسم الشيت):', pf.name || ''); if (nm === null) return; try { await admCall({ op: 'adm_profile', email, name: nm }); toast('تم'); again(); } catch (e) { toast(e.message); } };
    m.querySelector('#a_av').onclick = async () => { if (!await QGDlg.confirm('مسح صورة الطالب؟', { danger: true })) return; try { await admCall({ op: 'adm_profile', email, clearAvatar: 1 }); toast('تم'); again(); } catch (e) { toast(e.message); } };
    m.querySelector('#a_kick').onclick = async () => { try { await admCall({ op: 'adm_kick', email }); toast('تم طرد الجلسة — يحتاج تسجيل دخول جديد'); } catch (e) { toast(e.message); } };
    const bb = m.querySelector('#a_ban'); if (bb) bb.onclick = () => { m.remove(); admBan(email); };
    const ub = m.querySelector('#a_unban'); if (ub) ub.onclick = () => { m.remove(); admUnban(email); };
    const mr = m.querySelector('#a_mrm'); if (mr) mr.onclick = async () => { m.remove(); if (await admMemberRemove(email)) { ADM.list = null; renderAdmin(); } };
    const se = m.querySelector('#a_send'); if (se) se.onclick = async () => { m.remove(); if (await subEndOne(email, pf.name || st.name || (mb && mb.name) || email)) again(); };
    const sr = m.querySelector('#a_srest'); if (sr) sr.onclick = async () => { m.remove(); if (await subRestoreOne(email, pf.name || st.name || (mb && mb.name) || email)) again(); };
    const sg = m.querySelector('#a_gone'); if (sg) sg.onclick = async () => { m.remove(); if (await subGoneOne(email, pf.name || st.name || (mb && mb.name) || email)) again(); };
    const nmS = pf.name || st.name || (mb && mb.name) || email, dx = Object.assign({ email }, d.dates || {});
    const sm = m.querySelector('#a_sm'); if (sm) sm.onclick = async () => { sm.disabled = true; if (await subAddMonth(dx, nmS)) { m.remove(); ADM.list = null; admStudent(email); } else sm.disabled = false; };
    const sd = m.querySelector('#a_sd'); if (sd) sd.onclick = async () => { if (await subDatesDlg(dx, nmS)) { m.remove(); ADM.list = null; admStudent(email); } };
    const rp = m.querySelector('#a_rep'); if (rp) rp.onclick = () => m.remove();
    const rr = m.querySelector('#a_rr'); if (rr) rr.onclick = async () => { if (!await QGDlg.confirm('حذف كل نتائج الأقسام لهذا الطالب؟ (تؤثر على لوحة الصدارة)', { danger: true })) return; try { await admCall({ op: 'adm_reset_results', email }); toast('تم'); again(); } catch (e) { toast(e.message); } };
    m.querySelectorAll('[data-rx]').forEach(b => b.onclick = async () => { if (!await QGDlg.confirm('حذف كل محاولات ' + b.dataset.rx + ' لهذا الطالب ليبدأه من جديد؟', { danger: true })) return; try { await admCall({ op: 'adm_reset_exam', email, test: b.dataset.rx }); toast('تم'); again(); } catch (e) { toast(e.message); } });
    if (ADM.role === 'viewer') m.querySelectorAll('#a_name,#a_av,#a_kick,#a_ban,#a_unban,#a_rr,[data-rx]').forEach(x => x.remove());
  }
  // ---------- 📊 التقرير الشامل للطالب (المالك): كل اللي يبين هل ذاكر فعلاً ----------
  const RP_TYPE = { yt: '▶️ مشترك يوتيوب', free: '🎁 اشتراك مجاني', bank: '🏦 تحويل بنكي', pay: '💳 دفع من الموقع' };
  const rpSet = id => id === 'qall' ? 'الشامل كمي' : id === 'vall' ? 'الشامل لفظي' : id === 'v15' ? 'الأسئلة الجديدة' : /^q\d+$/.test(id) ? 'القسم ' + id.slice(1) : /^v\d+$/.test(id) ? 'النموذج ' + id.slice(1) : id;
  const rpVid = k => { const m = /^([a-z]+):(.+)$/.exec(k || ''); if (!m) return k; if (m[1] === 'sf') return 'تأسيس الكمي: ' + (QR_L[+m[2] - 1] || [k])[0]; if (m[1] === 'ss') return 'تأسيس الكمي: ' + (QR_S[+m[2] - 1] || [k])[0]; if (m[1] === 'ts' || m[1] === 'tf') return 'طلال · تأسيس الكمي: ' + ((m[1] === 'ts' ? QR_S : QR_L)[+m[2] - 1] || [k])[0]; if (m[1] === 'tb') return 'طلال · تأسيس اللفظي: ' + (PART_AR[+m[2]] || k); if (m[1] === 'tq') return 'طلال · تدريب الكمي: القسم ' + m[2]; if (m[1] === 'tm') return 'طلال · تدريب اللفظي: ' + vLabel('v', +m[2]); if (m[1] === 'af') return 'تأسيس اللفظي: ' + (PART_AR[+m[2]] || k); if (m[1] === 'at') { const x = abdOf(m[2]); return x ? 'تدريب عبدالله: النموذج ' + x.m + ' · ' + abdPart(x.s, 1) : 'تدريب عبدالله: ' + m[2]; }
    return m[2] === 'rules' ? (m[1] === 'q' ? 'قواعد الكمي' : 'قواعد اللفظي') : k === 'v:15' ? 'الأسئلة الجديدة' : (m[1] === 'q' ? 'القسم ' : 'النموذج ') + m[2]; };
  const rpDur = x => { x = Math.max(0, Math.round(x || 0)); const h = Math.floor(x / 3600), m = Math.round(x % 3600 / 60); return h ? h + ' س' + (m ? ' ' + m + ' د' : '') : m ? m + ' د' : x ? 'أقل من دقيقة' : '—'; };
  const rpN = (n, one, two, few, many) => n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? n + ' ' + few : n + ' ' + many;
  const pctC = p => p == null ? 'none' : p >= 80 ? 'hi' : p >= 60 ? 'mid' : 'lo';
  async function renderReport(email) {
    const h0 = location.hash; document.title = 'التقرير الشامل | Q-Guide';
    const top = () => topbar(`<span class="ttl">📊 التقرير الشامل</span><span class="sp"></span><button class="ib" id="rpprint" title="طباعة أو حفظ PDF">🖨</button><button class="ib" id="rpref" title="تحديث">⟳</button>`, `<a class="ib" href="#admin" title="رجوع للطلاب">→</a>`);
    app.innerHTML = top() + '<main class="wrap rpt" id="rpt"><div class="center"><div class="spin" style="margin:0 auto"></div></div></main>';
    bindCtl(); $('#rpref').onclick = () => renderReport(email); $('#rpprint').onclick = () => window.print();
    try { await admLoadStaff(); } catch (e) {}
    const W = () => $('#rpt');
    if (!isOwner()) { if (W()) W().innerHTML = '<div class="sum">🔒 التقرير الشامل للمالك فقط.</div>'; return; }
    let d; try { d = await admCall({ op: 'adm_report', email }); } catch (e) { if (W()) W().innerHTML = `<div class="sum">تعذّر التحميل: ${esc(e.message)}</div>`; return; }
    if (location.hash !== h0 || !W()) return;
    const w = d.who || {}, S = d.sub || {}, T = d.totals || {}, nm = w.display || w.name || email.split('@')[0];
    document.title = 'تقرير ' + nm + ' | Q-Guide';
    // 🧾 الاشتراك
    const L = subLeft(S.until), status = S.ban ? `<span class="rpst bad">⛔ محظور ${fmtD(S.ban.at)}</span>` : S.ended ? `<span class="rpst bad">⛔ اشتراكه منتهي ${fmtD(S.ended.at)}</span>` : L.c === 'over' ? `<span class="rpst warn">⏰ مر على اشتراكه شهر</span>` : `<span class="rpst ok">✅ مشترك</span>`;
    const chips = [w.phone ? `<span class="ltr">📞 ${esc(w.phone)}</span>` : '', w.user ? `<span class="ltr">▶️ @${esc(w.user)}</span>` : '', w.src === 'panel' ? `<span>➕ أضفته من اللوحة${w.added && w.added.at ? ' ' + admDay(w.added.at, 1) : ''}</span>` : w.src === 'sheet' ? '<span>📊 من الشيت</span>' : '', w.gender ? `<span>${esc(w.gender)}</span>` : ''].filter(Boolean).join('');
    // 📚 الأقسام والنماذج: أول محاولة في كل واحد
    const SETS = {}; (d.sets || []).forEach(x => SETS[x.id] = x);
    const cell = (id, lab) => { const x = SETS[id], f = x && x.first, b = x && x.best;
      const tip = x ? `${rpSet(id)}: أول محاولة ${f ? f.pct + '% (' + f.c + '/' + f.n + ')' : '—'} · أفضل ${b ? b.pct + '%' : '—'} · ${rpN(x.att, 'محاولة وحدة', 'محاولتين', 'محاولات', 'محاولة')} · آخر مرة ${admDay(x.last && x.last.ts, 1)}` : rpSet(id) + ': ما حلّه';
      return `<div class="rpc ${pctC(f ? f.pct : b ? b.pct : null)}" title="${esc(tip)}"><b>${lab}</b><span>${f ? f.pct + '%' : b ? b.pct + '%' : '—'}</span><small>${x ? (x.att > 1 ? x.att + ' مرات' : 'مرة') : 'ما حلّه'}</small></div>`; };
    const qIds = Array.from({ length: 14 }, (_, i) => 'q' + (i + 1)), vIds = Array.from({ length: 15 }, (_, i) => 'v' + (i + 1));
    const done = [...qIds, ...vIds].filter(id => SETS[id]).length;
    const allLine = ['qall', 'vall'].filter(id => SETS[id]).map(id => { const x = SETS[id]; return `<span>🧾 ${rpSet(id)}: أفضل ${x.best.pct}% · ${rpN(x.att, 'مرة', 'مرتين', 'مرات', 'مرة')}</span>`; }).join('');
    // 🧪 المحاكي
    const tests = (d.tests || []).slice().sort((a, b) => +a.test.slice(1) - +b.test.slice(1));
    const tDone = tests.filter(t => t.first), avg = tDone.length ? Math.round(tDone.reduce((a, t) => a + t.first.pct, 0) / tDone.length) : null;
    const tRows = tests.map(t => `<div class="rpr"><span><b>الاختبار المحاكي ${esc(t.test.slice(1))}</b></span><span data-l="أول محاولة" class="${pctC(t.first ? t.first.pct : null)}">${t.first ? t.first.pct + '%' : 'ما خلّصه'}</span><span data-l="أفضل">${t.best ? t.best.pct + '%' : '—'}</span><span data-l="اللفظي">${t.first && t.first.vpct != null ? t.first.vpct + '%' : '—'}</span><span data-l="الكمي">${t.first && t.first.qpct != null ? t.first.qpct + '%' : '—'}</span><span data-l="المحاولات">${t.att}</span><span data-l="آخر مرة" class="mut">${admDay(t.last, 1)}</span></div>`).join('');
    // 📅 آخر 5 أسابيع: كل يوم حسب نشاطه
    const cal = d.cal || [], dn = ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'], dn1 = ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'];
    const wd = t => new Date(t + 3 * 3600000).getUTCDay(), pad = cal.length ? wd(cal[0].d) : 0;
    const lvl = x => { const v = x.q + x.e * 40; return v >= 60 ? 4 : v >= 30 ? 3 : v >= 10 ? 2 : v > 0 ? 1 : 0; };
    const calHtml = dn.map((x, i) => `<i class="h" title="${x}"><span class="hl">${x}</span><span class="hs">${dn1[i]}</span></i>`).join('') + '<i class="p"></i>'.repeat(pad) + cal.map(x => { const parts = [x.q ? rpN(x.q, 'سؤال واحد', 'سؤالين', 'أسئلة', 'سؤال') : '', x.e ? (x.e > 1 ? x.e + ' اختبارات محاكية' : 'اختبار محاكي') : '', x.l ? 'دخل الموقع' : ''].filter(Boolean);
      return `<i class="l${lvl(x)}${!x.q && !x.e && x.l ? ' lg' : ''}${rDay(x.d) === rDay(Date.now()) ? ' td' : ''}" title="${esc(new Date(x.d).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Riyadh' }) + ': ' + (parts.join(' · ') || 'ما فيه نشاط'))}"></i>`; }).join('');
    const act5 = cal.filter(x => x.q || x.e || x.l).length, q7 = cal.slice(-7).reduce((a, x) => a + x.q, 0), best = cal.reduce((a, x) => x.q > (a ? a.q : 0) ? x : a, null);
    const calSide = `<div class="rpacts">
        <div><span>✍️ أسئلة آخر 7 أيام</span><b>${q7 ? rpN(q7, 'سؤال واحد', 'سؤالين', 'أسئلة', 'سؤال') : 'ولا سؤال'}</b></div>
        <div><span>📅 أيام فيها نشاط</span><b>${act5} <small>من 35 يوم</small></b></div>
        <div><span>🔥 أكثر يوم</span><b>${best ? rpN(best.q, 'سؤال واحد', 'سؤالين', 'أسئلة', 'سؤال') + ` <small>${admDay(best.d)}</small>` : '—'}</b></div>
        <div><span>⏱ آخر نشاط</span><b>${T.last ? fmtD(T.last) : '—'}</b></div>
        <div><span>🗓 أول نشاط</span><b>${T.first ? admDay(T.first, 1) : '—'}</b></div></div>`;
    // 📱 الدخول والأجهزة · ⚔️ · 🤖 · 🔎 · 🎬 · 🔔
    const LG = d.logins || {}, A = d.arena, AI = d.ai || {}, F = d.find || {}, V = d.vids || [];
    const card = (ic, t, body) => `<section class="rpcard rpu"><h3><span aria-hidden="true">${ic}</span>${t}</h3>${body}</section>`;
    const kv = rows => `<div class="rpkv">${rows.filter(Boolean).map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>`;
    const usage = [
      card('🔑', 'الدخول والأجهزة', LG.n ? kv([['مرات الدخول', LG.n], ['أول دخول', admDay(LG.first, 1)], ['آخر دخول', fmtD(LG.last)]]) + `<div class="rpdev">${(LG.devs || []).map(x => `<span>${esc(x.k)} <small>×${x.n}</small></span>`).join('')}</div>` : '<p class="mut">ما دخل الموقع للحين.</p>'),
      card('⚔️', 'الساحة 1v1', A && A.games ? kv([['التصنيف', A.rating + (A.rank ? ` <small class="mut">(#${A.rank})</small>` : '')], ['المباريات', A.games], ['فوز · خسارة · تعادل', `${A.wins} · ${A.losses} · ${A.draws || 0}`], ['آخر مباراة', fmtD(A.last_at)]]) : '<p class="mut">ما لعب في الساحة.</p>'),
      card('🤖', 'المساعد الذكي', AI.n || AI.f ? kv([['شروحات طلبها', AI.n], ['أسئلة متابعة', AI.f], ['أسئلة مختلفة', AI.q], ['بلاغات «الشرح فيه غلط»', AI.fl || 0], ['لغة الرد', AI.lang === 'en' ? 'English' : 'عربي'], ['آخر مرة', fmtD(AI.last)]]) : `<p class="mut">ما استخدم المساعد.${AI.lang === 'en' ? ' (لغة الرد: English)' : ''}</p>`),
      card('🔎', 'ابحث عن سؤال', F.n ? kv([['عمليات البحث', F.n], ['بلاغات', F.rep || 0], ['آخر بحث', fmtD(F.last)]]) : '<p class="mut">ما استخدم البحث.</p>'),
      card('🎬', 'مقاطع الشرح داخل الموقع', V.length ? `<div class="rpvid">${V.slice().sort((a, b) => b.last - a.last).map(x => `<span>${esc(rpVid(x.v))} <small>${x.n > 1 ? '×' + x.n : ''}</small></span>`).join('')}</div>` : `<p class="mut">${S.t === 'yt' ? 'مشترك يوتيوب: يشوف المقاطع في القناة (ما نقدر نتابعها من هنا).' : 'ما فتح أي مقطع داخل الموقع.'}</p>`),
      card('🔔', 'التذكير اليومي', d.push ? `<p><b>مفعّل</b>${d.push.mins != null ? ` <span class="mut">الساعة <bdi dir="ltr">${String(Math.floor(d.push.mins / 60)).padStart(2, '0')}:${String(d.push.mins % 60).padStart(2, '0')}</bdi></span>` : ''}</p>` : '<p class="mut">مو مفعّل.</p>')].join('');
    W().innerHTML = `<section class="rphead">
        <div class="rpwho">${avatarHtml(w.avatar, nm, 64)}<div class="rpwt"><h1>${esc(nm)}${w.display && w.name && w.display !== w.name ? ` <small>(${esc(w.name)})</small>` : ''}</h1><p class="ltr rpem">${esc(email)}</p><p class="rpch">${status}${chips}</p></div></div>
        <div class="rpsub ${S.ended || S.ban ? 'na' : L.c}"><div><span>نوع الاشتراك</span><b>${RP_TYPE[S.t] || '—'}</b></div><div><span>📦 الباقة</span><b>${S.plan === 'train' ? 'التدريب' : 'التأسيس والتدريب'}</b>${S.plan === 'train' ? '<em>بدون التأسيس</em>' : S.fu ? `<em>التأسيس لين ${admDay(S.fu)}</em>` : ''}</div><div><span>📅 بداية الاشتراك</span><b>${admDay(S.start, 1)}</b></div><div><span>⏰ ينتهي</span><b>${admDay(S.until, 1)}</b>${S.ended || S.ban || !S.until ? '' : `<em>${L.t}</em>`}</div>
          ${S.ban ? '' : '<div class="rpsb"><button class="btn sm" id="rp_sm">＋ شهر</button><button class="btn sm ghost" id="rp_sd">تعديل التاريخ</button></div>'}</div></section>
      <section class="rptiles">
        <div><span class="i" aria-hidden="true">✍️</span><b>${T.answered || 0}</b><span>سؤال حلّه</span></div>
        <div><span class="i" aria-hidden="true">🎯</span><b>${T.answered ? Math.round(T.correct * 100 / T.answered) + '%' : '—'}</b><span>الدقة${T.answered ? ` · ${T.correct} صح` : ''}</span></div>
        <div><span class="i" aria-hidden="true">⏱</span><b>${rpDur(T.secs)}</b><span>وقت الحل</span></div>
        <div><span class="i" aria-hidden="true">📚</span><b><bdi>${done}/29</bdi></b><span>قسم ونموذج حلّها</span></div>
        <div><span class="i" aria-hidden="true">🧪</span><b><bdi>${tDone.length}/17</bdi></b><span>اختبار محاكي${avg != null ? ` · متوسط ${avg}%` : ''}</span></div>
        <div><span class="i" aria-hidden="true">📅</span><b>${T.days || 0}</b><span>يوم نشاط${T.last ? ` · آخر نشاط ${fmtD(T.last)}` : ''}</span></div></section>
      <section class="rpcard"><div class="rph"><h2>📅 النشاط آخر 5 أسابيع</h2><span class="mut">كل مربع يوم، ولونه حسب عدد الأسئلة اللي حلها</span></div>
        <div class="rpactw"><div class="rpcal" role="img" aria-label="نشاط الطالب آخر 5 أسابيع">${calHtml}</div>${calSide}</div>
        <div class="rpleg"><span>أقل</span><i class="l0"></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i><span>أكثر</span><i class="l0 lg"></i><span>دخل بس</span></div></section>
      <div class="rp2">
        <section class="rpcard"><div class="rph"><h2>📐 الكمي</h2><span class="mut">نسبة أول محاولة في كل قسم</span></div><div class="rpgrid">${qIds.map((id, i) => cell(id, i + 1)).join('')}</div></section>
        <section class="rpcard"><div class="rph"><h2>📖 اللفظي</h2><span class="mut">نسبة أول محاولة في كل نموذج</span></div><div class="rpgrid">${vIds.map((id, i) => cell(id, i === 14 ? 'جديدة' : i + 1)).join('')}</div></section></div>
      <div class="rpkey"><span><i class="hi"></i>80% فأكثر</span><span><i class="mid"></i>60–79%</span><span><i class="lo"></i>أقل من 60%</span><span><i class="none"></i>ما حلّه</span>${allLine}</div>
      <section class="rpcard"><div class="rph"><h2>🧪 الاختبارات المحاكية</h2><span class="mut">${tDone.length ? `خلّص ${rpN(tDone.length, 'اختبار واحد', 'اختبارين', 'اختبارات', 'اختبار')} من 17` : 'ما خلّص أي اختبار'}</span></div>
        ${tests.length ? `<div class="rptbl"><div class="rpr head"><span>الاختبار</span><span>أول محاولة</span><span>أفضل</span><span>اللفظي</span><span>الكمي</span><span>المحاولات</span><span>آخر مرة</span></div>${tRows}</div>` : '<p class="mut">ما بدأ أي اختبار محاكي.</p>'}</section>
      ${grtRpt(d)}
      ${engRpt(d.skills)}
      <section class="rpcard rpsk">${skillsBarsHtml(d.skills && d.skills.data ? histAgg(JSON.parse(d.skills.data)) : null, true)}</section>
      <div class="rpus">${usage}</div>
      <p class="mut rpft">التقرير وقت ${new Date(d.t).toLocaleString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Riyadh' })} · الأسئلة والوقت من الأقسام والنماذج اللي خلّصها (المحاكي لحاله).</p>`;
    const x = { email, start: S.start, until: S.until };
    const sm = $('#rp_sm'); if (sm) sm.onclick = async () => { sm.disabled = true; if (await subAddMonth(x, nm)) { ADM.list = null; renderReport(email); } else sm.disabled = false; };
    const sd = $('#rp_sd'); if (sd) sd.onclick = async () => { if (await subDatesDlg(x, nm)) { ADM.list = null; renderReport(email); } };
  }
  // ---------- 🛡 المشرفون ----------
  async function renderStaff() {
    document.title = 'المشرفون | Q-Guide';
    app.innerHTML = admTop('staff'); bindCtl(); $('#admref').onclick = () => { ADM.staff = null; renderStaff(); };
    try { await admLoadStaff(); } catch (e) { const a = $('#adm'); if (a) a.innerHTML = `<div class="sum">تعذّر التحميل: ${esc(e.message)}</div>`; return; }
    if (location.hash !== '#admin-staff') return;
    app.innerHTML = admTop('staff'); bindCtl(); $('#admref').onclick = () => { ADM.staff = null; renderStaff(); };
    paintStaff();
  }
  function paintStaff() {
    const W = $('#adm'); if (!W) return; const S = ADM.staff; const owner = ADM.role === 'owner';
    const row = (x) => `<div class="srow ${x.role}"><span class="c-st">${avatarHtml(x.avatar, x.display || x.name || x.email, 40)}<span class="who"><b>${esc(x.name || x.display || x.email.split('@')[0])}${x.email === S.me ? ' <span class="bdg on">أنت</span>' : ''}</b><small class="ltr">${esc(x.email)}</small>${x.note ? `<small class="note">📝 ${esc(x.note)}</small>` : ''}</span></span>
      <span class="rl"><span class="rbdg ${x.role}">${ROLE_T[x.role]}</span></span>
      <span class="meta"><small>آخر دخول: <b>${x.lastLogin ? fmtD(x.lastLogin) : 'لم يدخل بعد'}</b></small>${x.added_by ? `<small>أضافه ${esc(x.added_by.split('@')[0])} · ${fmtD(x.added_at)}</small>` : ''}</span>
      <span class="c-act">${owner && x.role !== 'owner' ? `<select data-role="${esc(x.email)}" title="تغيير الصلاحية"><option value="admin" ${x.role === 'admin' ? 'selected' : ''}>🛡 مشرف كامل</option><option value="viewer" ${x.role === 'viewer' ? 'selected' : ''}>👁 متابعة فقط</option></select><button class="btn sm danger" data-rm="${esc(x.email)}">حذف</button>` : x.role === 'owner' ? '<small class="mut">لا يُحذف</small>' : ''}</span></div>`;
    W.innerHTML = `<div class="stf">
      <div class="sintro"><div><b>👑 مالك</b><span>كل الصلاحيات + إضافة المشرفين وحذفهم. (إيميلات الشيت الأساسية)</span></div><div><b>🛡 مشرف كامل</b><span>يشوف كل الطلاب ونتائجهم ومهاراتهم، ويحظر ويطرد ويصفّر النتائج ويعدّل الأسماء والصور.</span></div><div><b>👁 متابعة فقط</b><span>يشوف الطلاب ونتائجهم ومهاراتهم بدون أي تعديل — مناسب للمرشد الأكاديمي.</span></div></div>
      ${owner ? `<form class="sadd" id="sadd" autocomplete="off"><h3>➕ إضافة مشرف جديد</h3>
        <div class="sgrid"><label><span>إيميل Google للمشرف *</span><input id="s_em" type="email" class="ltr" placeholder="name@gmail.com" required></label><label><span>الاسم</span><input id="s_nm" placeholder="مثال: محمد العتيبي"></label><label class="wide"><span>ملاحظة (اختياري)</span><input id="s_nt" placeholder="مثال: مرشد الطلاب · مرشدة الطالبات · مدرّس الكمي"></label></div>
        <div class="sroles"><label class="ropt"><input type="radio" name="s_rl" value="admin" checked><span><b>🛡 مشرف كامل</b><small>يقدر يحظر ويطرد ويصفّر</small></span></label><label class="ropt"><input type="radio" name="s_rl" value="viewer"><span><b>👁 متابعة فقط</b><small>عرض بدون تعديل</small></span></label></div>
        <div class="acts"><button class="btn gold" type="submit" id="s_go">إضافة المشرف</button><span class="mut" style="font-size:13px">يدخل الموقع بنفس إيميل Google ويظهر له زر 👑 الإدارة خلال دقيقة. المشرفون ما يظهرون في لوحة الصدارة.</span></div></form>`
        : `<div class="sum" style="padding:12px 16px">🔒 إضافة المشرفين وحذفهم متاحة للمالك فقط.</div>`}
      <h3 class="sh">👑 المالكون <small>${S.owners.length}</small></h3><div class="slist">${S.owners.map(row).join('')}</div>
      <h3 class="sh">🛡 المشرفون <small>${S.staff.length}</small></h3><div class="slist">${S.staff.length ? S.staff.map(row).join('') : `<div class="sempty">ما فيه مشرفين مضافين بعد${owner ? ' — أضف أول مشرف من النموذج فوق.' : '.'}</div>`}</div></div>`;
    const f = $('#sadd'); if (f) f.onsubmit = async e => {
      e.preventDefault(); const em = $('#s_em').value.trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { toast('اكتب إيميل صحيح'); return; }
      const role = (f.querySelector('input[name=s_rl]:checked') || {}).value || 'admin';
      if (!await QGDlg.confirm(`إضافة ${em} بصلاحية «${ROLE_T[role]}»؟`, { ok: 'إضافة' })) return;
      const b = $('#s_go'); b.disabled = true; b.textContent = 'جارٍ الإضافة…';
      try { await admCall({ op: 'adm_staff_add', email: em, name: $('#s_nm').value.trim(), note: $('#s_nt').value.trim(), role }); toast('تمت إضافة المشرف ✓'); await admLoadStaff(true); renderStaff(); }
      catch (err) { toast(err.message); b.disabled = false; b.textContent = 'إضافة المشرف'; }
    };
    W.querySelectorAll('[data-rm]').forEach(b => b.onclick = async () => { const em = b.dataset.rm; if (!await QGDlg.confirm('حذف صلاحية الإشراف من ' + em + '؟ تنتهي جلسته في لوحة الإدارة فوراً.', { ok: 'حذف', danger: true })) return; try { await admCall({ op: 'adm_staff_remove', email: em }); toast('تم الحذف'); await admLoadStaff(true); renderStaff(); } catch (e) { toast(e.message); } });
    W.querySelectorAll('[data-role]').forEach(sel => sel.onchange = async () => { const em = sel.dataset.role; const x = S.staff.find(y => y.email === em) || {}; try { await admCall({ op: 'adm_staff_add', email: em, name: x.name || '', note: x.note || '', role: sel.value }); toast('تم تغيير الصلاحية ✓'); await admLoadStaff(true); paintStaff(); } catch (e) { toast(e.message); } });
  }

  // ---------- ➕ المشتركون: المالك يضيف إيميلات تدخل الدورة مباشرة (بدون الشيت) ----------
  const EM_RE = /[^\s,;:<>"'()]+@[^\s,;:<>"'()]+\.[a-z]{2,}/gi;
  function parseMembers(txt) {   // كل سطر: إيميل وبعده الاسم (اختياري) · سطر فيه أكثر من إيميل = كل واحد لحاله
    const items = [], bad = [], seen = new Set();
    String(txt || '').split(/\n/).forEach(line => {
      const l = line.trim(); if (!l) return; const ems = l.match(EM_RE) || [];
      if (!ems.length) { bad.push(l); return; }
      const name = ems.length > 1 ? '' : l.replace(ems[0], '').replace(/^[\s,;:|\-–—]+|[\s,;:|\-–—]+$/g, '').trim().slice(0, 60);
      ems.forEach(e => { const em = e.toLowerCase(); if (seen.has(em)) return; seen.add(em); items.push({ email: em, name }); });
    });
    return { items, bad };
  }
  // ---------- 🆓 الزوار (حسابات مجانية): للمالك — العدد والإيميلات للتسويق ----------
  // 🔎 عمليات «ابحث عن سؤال»: وش يبحث عنه الطلاب، والأسئلة الجديدة اللي ما هي في الدورة
  // كل بحث: سؤال الطالب (صورته أو كلامه) جنب سؤال الدورة اللي طلع له، عشان المالك يقارن بينهم
  const FL_ST = { exact: ['ok', 'موجود بالضبط'], reorder: ['ok', 'موجود · ترتيب الخيارات غير'], wording: ['ok', 'موجود بصياغة ثانية'], opts_same: ['mid', 'خيارات مختلفة · الإجابة نفسها'],
    opts_diff: ['mid', 'خيارات مختلفة · الإجابة غير'], numbers: ['mid', 'أرقام مختلفة'], new: ['no', 'سؤال جديد'], keywords: ['sim', 'كلمات'] };
  const FL_SRC = { img: '📷 رفع صورة', ocr: '📷 بحث بنص الصورة', text: '⌨️ كتب السؤال' };
  const FL_IMG = new Map(), FL_WAIT = []; let flBusy = 0;
  const flPump = () => { while (flBusy < 3 && FL_WAIT.length) { flBusy++; FL_WAIT.shift()(); } };
  const flImg = id => {   // صورة سؤال الطالب من الخادم: مرة وحدة لكل صورة، وثلاث طلبات بالكثير مع بعض
    if (!FL_IMG.has(id)) FL_IMG.set(id, new Promise(res => { FL_WAIT.push(() => admCall({ op: 'adm_find_img', id }).then(r => r.img || '', () => '').then(v => { flBusy--; flPump(); res(v); })); flPump(); }));
    return FL_IMG.get(id);
  };
  const FL_ZI = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" d="M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM15.3 15.3 20 20M10.5 7.8v5.4M7.8 10.5h5.4"/></svg>';
  function flZoom(src, from) {   // الصورة بحجمها الكامل فوق الصفحة (Esc أو ✕ أو ضغطة برا الصورة تقفلها)
    const d = document.createElement('div'); d.className = 'fl-lb'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', 'الصورة بحجمها الكامل');
    d.innerHTML = '<button type="button" class="fl-lbx" aria-label="إغلاق">✕</button>'; const im = new Image(); im.alt = ''; im.src = src; d.appendChild(im);
    const key = e => { if (e.key === 'Escape') close(); };
    const close = () => { d.remove(); document.removeEventListener('keydown', key); document.documentElement.classList.remove('fl-lbo'); if (from && from.isConnected) from.focus(); };
    d.onclick = e => { if (e.target === d || e.target.closest('.fl-lbx')) close(); };
    document.addEventListener('keydown', key); document.documentElement.classList.add('fl-lbo'); document.body.appendChild(d); d.querySelector('.fl-lbx').focus();
  }
  function flShot(src, label, alt, w, h) {   // صورة تنضغط وتكبر
    const b = document.createElement('button'); b.type = 'button'; b.className = 'fl-shot'; b.setAttribute('aria-label', label);
    const im = new Image(); im.alt = alt; if (w && h) { im.width = w; im.height = h; } im.src = src; b.appendChild(im);
    b.insertAdjacentHTML('beforeend', `<span class="zi">${FL_ZI}</span>`); b.onclick = () => flZoom(src, b); return b;
  }
  function flRow(x, byId, Q) {
    const S = FL_ST[x.status] || ['sim', x.status], L = x.ref ? fsLoc(x.ref) : null, pic = x.src === 'img' || x.src === 'ocr';
    const base = x.src === 'ocr' && x.im ? byId.get(x.im) : null, edited = !!base && String(base.q || '').trim() !== String(x.q || '').trim();
    let me;
    if (pic && x.im) {
      const sum = x.src === 'img' ? 'النص اللي قريناه من الصورة' : edited ? 'النص بعد ما عدّله الطالب' : base ? 'نفس النص اللي قريناه من الصورة' : 'النص اللي بحث فيه';
      me = `<div class="fl-shotw" data-im="${+x.im}"><div class="fl-ph"><span class="spin sm"></span>نحمّل صورة الطالب…</div></div>
        <details class="fl-ocr"${edited ? ' open' : ''}><summary>${sum}</summary><p class="fl-q ltr">${esc(x.q)}</p></details>`;
    } else if (pic) me = `<p class="fl-note">${x.src === 'img' ? 'صورة هذا البحث ما انحفظت لأنه قبل تفعيل حفظ الصور. هذا النص اللي قريناه منها:' : 'بحث بالنص اللي قريناه من صورته:'}</p><p class="fl-q fl-txt ltr">${esc(x.q)}</p>`;
    else me = `<p class="fl-q fl-txt ltr">${esc(x.q)}</p>`;
    let crs;
    if (Q && L) {
      const m = String(x.ref).match(/^([qv]\d+):(\d+)$/), isQ = Q.s === 'q', T = s => isQ ? mx(String(s)) : esc(String(s)), o = Q.o || [];
      crs = `<div class="fd-pv ltr" data-img="${isQ && m ? m[1] + ':' + m[2] : ''}">${Q.pt ? `<p class="fd-pt">📄 ${esc(Q.pt)}</p>` : ''}<p>${T(Q.e || Q.a || '')}</p>
          ${o.length ? `<ol class="fd-o">${o.map((v, j) => `<li class="${j === Q.k ? 'k' : ''}"><span class="L">${LETTERS[j]}</span><span>${T(v)}</span></li>`).join('')}</ol>` : ''}</div>
        ${Q.k != null && o[Q.k] != null ? `<p class="fl-ans">الإجابة الصحيحة: <b><bdi dir="ltr">${LETTERS[Q.k]}) ${T(o[Q.k])}</bdi></b></p>` : ''}
        ${m ? `<a class="fl-open" href="#${m[1]}@${m[2]}">افتح السؤال في الدورة ←</a>` : ''}`;
    } else crs = `<div class="fl-none">${x.status === 'keywords' ? 'كتب كلمات بس، فما قارناه بسؤال معيّن.' : 'ما لقينا هذا السؤال في الدورة.'}</div>`;
    if (x.rep && x.rnote) me += `<p class="fl-rnote"><b>ملاحظة الطالب مع البلاغ</b><span dir="auto">${esc(x.rnote)}</span></p>`;
    return `<article class="fl-row${x.rep ? ' rep' : ''}"><div class="fl-h"><span class="fl-st ${S[0]}">${S[1]}</span>${x.rep ? '<span class="fl-rep">🚩 بلاغ</span>' : ''}<span class="fl-src">${FL_SRC[x.src] || FL_SRC.text}</span><small>${arAgo(x.ts)} · ${esc(x.name || x.email)}${x.free ? ' · زائر' : ''}</small></div>
      <div class="fl-cmp"><section class="fl-col"><h4 class="fl-ttl">سؤال الطالب</h4>${me}</section>
        <section class="fl-col fl-crs"><h4 class="fl-ttl">سؤال الدورة${L && Q ? `<span class="fl-loc">${L.t}</span>` : ''}</h4>${crs}</section></div></article>`;
  }
  function flLazy(W) {   // الصور تنحمّل لما توصل لها (صورة الطالب من الخادم، وصورة سؤال الدورة من ملف القسم)
    const load = row => {
      const w = row.querySelector('[data-im]');
      if (w) flImg(+w.dataset.im).then(src => { if (!w.isConnected) return;
        if (src) w.replaceChildren(flShot(src, 'كبّر صورة سؤال الطالب', 'صورة السؤال اللي رفعها الطالب'));
        else w.innerHTML = '<div class="fl-ph off">الصورة ما عادت محفوظة</div>'; });
      const pv = row.querySelector('.fl-crs .fd-pv'), ref = pv && pv.dataset.img;
      if (ref) { const [sid, i] = ref.split(':');
        loadSet(sid).then(set => { const it = set.items && set.items[+i]; if (!it || !it.img || !pv.isConnected) return;
          pv.classList.add('has-img'); pv.prepend(flShot(it.img, 'كبّر صورة سؤال الدورة', 'سؤال الدورة', it.w, it.h)); }).catch(() => {}); }
    };
    const rows = W.querySelectorAll('.fl-row');
    if (!('IntersectionObserver' in window)) { rows.forEach(load); return; }
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); load(e.target); } }), { rootMargin: '600px 0px' });
    rows.forEach(r => io.observe(r));
  }
  async function renderFindLog() {
    document.title = 'البحث عن الأسئلة | Q-Guide';
    let only = lsGet('qg_fl_only', '');
    const draw = async () => {
      app.innerHTML = admTop('find'); bindCtl(); $('#admref').onclick = draw;
      let r; try { await admLoadStaff(); if (!isOwner()) { location.hash = '#admin'; return; } r = await admCall({ op: 'adm_find_log', only, limit: 150 }); }
      catch (e) { const a = $('#adm'); if (a) a.innerHTML = `<div class="sum">تعذّر التحميل: ${esc(e.message)}</div>`; return; }
      if (location.hash !== '#admin-find') return;
      const c = {}; (r.last30 || []).forEach(x => { c[x.status] = x.n; }); const tot = Object.values(c).reduce((a, x) => a + x, 0);
      const found = (c.exact || 0) + (c.reorder || 0) + (c.wording || 0), near = (c.opts_same || 0) + (c.opts_diff || 0) + (c.numbers || 0);
      const byId = new Map(r.rows.map(x => [x.id, x])), qs = r.qs || {};
      $('#adm').innerHTML = `<div class="fl"><div class="fl-sum"><div><b>${tot}</b><span>بحث في آخر 30 يوم</span></div><div class="ok"><b>${found}</b><span>لقيناها في الدورة</span></div><div class="mid"><b>${near}</b><span>نفسها بأرقام أو خيارات ثانية</span></div><div class="no"><b>${c.new || 0}</b><span>أسئلة جديدة</span></div></div>
        <div class="seg fl-f" role="tablist">${[['', 'كل عمليات البحث'], ['new', 'اللي ما لقيناها بالضبط'], ['rep', `🚩 البلاغات <small>${r.reps || 0}</small>`]].map(([k, t]) => `<button type="button" data-o="${k}" class="${only === k ? 'on' : ''}" aria-selected="${only === k}">${t}</button>`).join('')}</div>
        ${r.rows.length ? `<p class="fl-help mut">${only === 'rep' ? 'أسئلة بحث عنها الطلاب وما لقيناها، وبلّغوا عنها. ' : ''}كل بحث فيه سؤال الطالب مثل ما حطه (صورته أو كلامه)، وجنبه سؤال الدورة اللي طلع له عشان تقارن. اضغط أي صورة تكبر.</p><div class="fl-list">${r.rows.map(x => flRow(x, byId, x.ref && qs[x.ref])).join('')}</div>` : `<div class="sum">${only === 'rep' ? 'ما فيه بلاغات للحين 👌' : only ? 'ما فيه أسئلة جديدة للحين 👌' : 'ما أحد بحث للحين.'}</div>`}</div>`;
      $('#adm').querySelectorAll('.fl-f button').forEach(b => b.onclick = () => { only = b.dataset.o; lsSet('qg_fl_only', only); draw(); });
      flLazy($('#adm'));
    };
    draw();
  }
  async function renderFreeUsers() {
    document.title = 'الزوار | Q-Guide';
    const top = () => { app.innerHTML = admTop('free'); bindCtl(); $('#admref').onclick = () => { ADM.free = null; renderFreeUsers(); }; };
    top();
    try { await admLoadStaff(); if (!isOwner()) { location.hash = '#admin'; return; } if (!ADM.free) ADM.free = await admCall({ op: 'adm_free_list' }); }
    catch (e) { const a = $('#adm'); if (a) a.innerHTML = `<div class="sum">تعذّر التحميل: ${esc(e.message)}</div>`; return; }
    if (location.hash !== '#admin-free') return;
    top(); paintFree();
  }
  // 👀 وش سووا الزوار: مصادرهم وأجهزتهم ومدنهم، وش فتحوا وكم حلوا، ووش حاولوا يفتحون وهو مقفل
  const V_SRC = { TikTok: 'تيك توك', Instagram: 'انستقرام', YouTube: 'يوتيوب', Snapchat: 'سناب شات', X: 'إكس', WhatsApp: 'واتساب', Telegram: 'تيليقرام', Facebook: 'فيسبوك', Google: 'قوقل', Bing: 'بينق' };
  const V_CITY = { Riyadh: 'الرياض', Jeddah: 'جدة', Mecca: 'مكة', Makkah: 'مكة', Medina: 'المدينة', 'Al Madinah': 'المدينة', Dammam: 'الدمام', 'Al Khobar': 'الخبر', Khobar: 'الخبر', Dhahran: 'الظهران',
    Taif: 'الطائف', "Ta'if": 'الطائف', Tabuk: 'تبوك', Buraydah: 'بريدة', Unaizah: 'عنيزة', "Ha'il": 'حائل', Hail: 'حائل', Abha: 'أبها', 'Khamis Mushait': 'خميس مشيط', Jazan: 'جازان', Jizan: 'جازان',
    Najran: 'نجران', Jubail: 'الجبيل', 'Al Jubayl': 'الجبيل', Hofuf: 'الهفوف', 'Al Hufuf': 'الهفوف', 'Al Mubarraz': 'المبرز', 'Al Kharj': 'الخرج', Yanbu: 'ينبع', Qatif: 'القطيف', 'Al Qatif': 'القطيف',
    Sakaka: 'سكاكا', Arar: 'عرعر', 'Al Bahah': 'الباحة', 'Hafar Al-Batin': 'حفر الباطن', "Al Majma'ah": 'المجمعة', 'Az Zulfi': 'الزلفي', 'Ad Dawadimi': 'الدوادمي', 'Ar Rass': 'الرس',
    'Kuwait City': 'الكويت', Dubai: 'دبي', 'Abu Dhabi': 'أبوظبي', Manama: 'المنامة', Doha: 'الدوحة', Muscat: 'مسقط', Cairo: 'القاهرة', Amman: 'عمّان' };
  const V_CC = { SA: 'السعودية', KW: 'الكويت', AE: 'الإمارات', BH: 'البحرين', QA: 'قطر', OM: 'عُمان', EG: 'مصر', JO: 'الأردن', IQ: 'العراق', YE: 'اليمن', US: 'أمريكا', GB: 'بريطانيا' };
  const vSrc = s => !s ? 'مباشر (بدون رابط)' : V_SRC[s] || s;
  const vCity = x => x.city ? (V_CITY[x.city] || x.city) : x.cc ? (V_CC[x.cc] || x.cc) : '';
  const vDev = x => x.os || ({ mobile: 'جوال', desktop: 'كمبيوتر', tablet: 'تابلت' }[x.dev] || '');
  const vDevIc = x => x.dev === 'desktop' ? '💻' : x.dev === 'tablet' ? '📲' : '📱';
  const vMin = s => s < 60 ? 'أقل من دقيقة' : s < 3600 ? Math.round(s / 60) + ' د' : (s / 3600).toFixed(1).replace(/\.0$/, '') + ' س';
  const vCnt = (n, one, two, few, many) => n === 1 ? one : n === 2 ? two : n <= 10 ? n + ' ' + few : n + ' ' + many;
  const vTest = id => 'الاختبار المحاكي ' + String(id || '').replace(/^t/, '');
  const vPage = k => ({ home: 'الرئيسية', arena: 'الساحة 1v1', duel: 'تحدي 1v1 برابط', 'board-arena': 'صدارة الساحة', level: 'تحديد المستوى', find: 'صفحة «ابحث عن سؤال»', test: 'صفحة الاختبارات المحاكية', results: 'صفحة نتائج الطلاب' }[k]
    || (/^test:t\d+$/.test(k) ? vTest(k.slice(5)) : /^[qv]\d+$/.test(k) ? SET_NAME(k) : /^watch-[qv]\d+$/.test(k) ? 'مقطع شرح ' + SET_NAME(k.slice(6)) : k));   // 🆓 watch-q1 = شرح القسم 1 (مجاني للزائر من v115)
  const vTracked = x => !!(x && x.v !== undefined);
  function visChips(x) {
    if (!x) return '';
    const c = [], add = (t, cls) => c.push(`<span class="vc${cls ? ' ' + cls : ''}">${t}</span>`);
    if (x.dev || x.os) add(`${vDevIc(x)} ${esc(vDev(x))}${vCity(x) ? ' · ' + esc(vCity(x)) : ''}`);
    if (x.src0 || x.src) add('↗ من ' + esc(vSrc(x.src0 || x.src)));
    if (x.v) add('🚪 ' + vCnt(x.v, 'زيارة وحدة', 'زيارتين', 'زيارات', 'زيارة'));
    if (x.s) add('⏱ ' + vMin(x.s));
    if (x.an) add(`✍️ ${vCnt(x.an, 'سؤال واحد', 'سؤالين', 'أسئلة', 'سؤال')} · ${Math.round(x.ac * 100 / x.an)}% صح`);
    Object.keys(x.fn || {}).forEach(k => add(`🏁 خلّص ${/^[qv]\d+$/.test(k) ? SET_NAME(k) : esc(k)} · ${x.fn[k]}%`));
    if (x.lv) add('🧭 مستواه ' + esc(x.lv.k));
    if (x.ar) add('⚔️ ' + vCnt(x.ar, 'مباراة وحدة', 'مباراتين', 'مباريات', 'مباراة'));
    if (x.ex && x.ex.att) add('🧪 ' + (x.ex.done ? 'خلّص المحاكي' + (x.ex.best != null ? ' · ' + x.ex.best + '%' : '') : 'بدأ المحاكي وما خلّصه'));
    if (Object.keys(x.fd || {}).length) add('🔎 بحث عن سؤال');
    if (x.ai) add('🤖 ' + vCnt(x.ai, 'شرح واحد', 'شرحين', 'شروحات', 'شرح'));
    const lk = Object.keys(x.lk || {}).length; if (lk) add('🔒 حاول يفتح ' + vCnt(lk, 'شي مقفل', 'شيئين مقفلين', 'أشياء مقفلة', 'شي مقفل'), 'lk');
    const sg = Object.keys(x.sg || {}), paid = (x.pl && x.pl.n) || sg.some(k => /سلة|^دفع$|رقم طلب/.test(k));
    if (paid) add('💳 ضغط «ادفع»' + (x.pl && x.pl.n > 1 ? ' ' + x.pl.n + ' مرات' : ''), 'hot');
    if (sg.indexOf('واتساب') >= 0) add('💬 ضغط واتساب', 'hot'); if (sg.indexOf('يوتيوب') >= 0) add('▶️ ضغط يوتيوب', 'hot'); if (sg.indexOf('رابط لولي الأمر') >= 0) add('👨‍👩‍👦 نسخ رابط الدفع لغيره', 'hot');
    if (!paid && !sg.length && Object.keys(x.sb || {}).length) add('⭐ فتح نافذة الاشتراك', 'sb');
    if (x.why && x.why[0]) add('🗣 ' + (V_WHY[x.why[0].c] || x.why[0].c).replace(/^\S+\s/, ''), 'why');
    return c.length ? `<div class="vact">${c.join('')}</div>` : '';
  }
  function visInsights(F) {
    const A = F.act || {}, base = F.rows.filter(r => vTracked(A[r.email])), n = base.length;
    const since = F.since ? fmtDay(F.since) : '';
    if (!n) return `<h3 class="sh">وش سووا الزوار</h3><div class="vempty">👀 بدأنا نسجّل نشاط الزوار${since ? ' من ' + esc(since) : ' من اليوم'}. أول ما يدخل زائر يطلع لك هنا من وين جاء، وجهازه ومدينته، ووش فتح، وكم سؤال حل، ووش حاول يفتح وهو مقفل.</div>`;
    const has = f => base.filter(r => f(A[r.email], r)).length;
    const F1 = [['✍️', 'حلّوا أسئلة', has(x => x.an > 0)], ['🧭', 'سووا تحديد المستوى', has(x => x.lv)], ['⚔️', 'لعبوا في الساحة 1v1', has(x => x.ar > 0)],
      ['🧪', 'دخلوا الاختبار المحاكي', has(x => x.ex && x.ex.att > 0)], ['🔎', 'بحثوا عن سؤال', has(x => Object.keys(x.fd).length)], ['🤖', 'استخدموا المساعد الذكي', has(x => x.ai > 0), 1],
      ['🔒', 'حاولوا يفتحون شي مقفل', has(x => Object.keys(x.lk).length)], ['⭐', 'فتحوا نافذة الاشتراك', has(x => Object.keys(x.sb).length)],
      ['💬', 'ضغطوا «اشترك» أو «واتساب»', has(x => Object.keys(x.sg).length), 0, 'hot'], ['🎉', 'اشتركوا', has((x, r) => r.conv), 0, 'ok']].filter(r => !r[3] || r[2]);
    const tally = f => { const m = {}; base.forEach(r => { [].concat(f(A[r.email]) || []).forEach(k => { if (k) m[k] = (m[k] || 0) + 1; }); }); return Object.entries(m).sort((a, b) => b[1] - a[1]); };
    const card = (h, L, empty) => { const mx = Math.max(1, ...L.map(x => x[1])); return `<div class="vbc"><h4>${h}</h4>${L.length ? L.slice(0, 6).map(([k, v]) => `<div class="vbr"><span class="vbl">${esc(k)}</span><span class="vbb"><i style="width:${Math.round(v * 100 / mx)}%"></i></span><b>${v}</b></div>`).join('') : `<p class="mut">${empty}</p>`}</div>`; };
    return `<div class="vhd"><h3 class="sh">وش سووا الزوار <small>${n}</small></h3><span class="mut">من ${esc(since || 'اليوم')} · أول ما يدخل الزائر يُسجَّل وش سوّى</span></div>
      <div class="vfun">${F1.map(([ic, t, v, , cls]) => `<div class="vf${cls ? ' ' + cls : ''}"><span class="vfl"><span aria-hidden="true">${ic}</span>${t}</span><span class="vfb"><i style="width:${Math.round(v * 100 / n)}%"></i></span><b>${v} <small>من ${n}</small></b></div>`).join('')}</div>
      <div class="vbreak">${card('↗ من وين جوا', tally(x => vSrc(x.src0 || x.src)), '—')}${card('📱 أجهزتهم', tally(x => vDev(x)), '—')}${card('📍 مدنهم', tally(x => vCity(x)), 'ما وصلتنا مدن للحين')}${card('🔒 وش حاولوا يفتحون', tally(x => Object.keys(x.lk)), 'ما حاول أحد يفتح شي مقفل')}</div>`;
  }
  // 🗣 ليه ما اشتركوا: وين وقف كل زائر (من نشاطه) + السبب اللي قاله بنفسه لما سأله الموقع «وش وقّفك؟» + كم واحد وصل الموقع قبل تسجيل الدخول
  const V_STOP = [['pay', '💳', 'ضغطوا «ادفع» وما كمّلوا', 'hot'], ['wa', '💬', 'راحوا للواتساب وما اشتركوا', 'hot'], ['renew', '⏰', 'مشتركين سابقين ما جددوا', ''], ['dlg', '⭐', 'فتحوا نافذة الاشتراك وطلعوا', ''], ['tried', '✍️', 'جرّبوا المحتوى وما فتحوا الاشتراك', ''], ['bounce', '🚪', 'دخلوا وطلعوا بدون ما يجرّبون', '']];
  const V_WHY = { otp: '📱 ما وصله رمز سلة', err: '⚠️ طلع له خطأ في الدفع', method: '💳 طريقة الدفع مو موجودة', parent: '👨‍👩‍👦 أحد ثاني بيدفع عنه', price: '💰 السعر', later: '⏰ بيدفع بعدين', try: '🧪 يبي يجرّب أكثر', unsure: '🤔 مو متأكد إنها تفيده', far: '📅 اختباره بعيد', done: '✅ خلّص اختباره', nohelp: '🤷 ما استفاد كثير', pay: '💳 مشكلة في الدفع', other: '✍️ سبب ثاني' };
  function vStop(x, r) {
    x = x || {}; const sg = Object.keys(x.sg || {});
    if ((x.pl && x.pl.n) || sg.some(k => /سلة|^دفع$|رقم طلب/.test(k))) return 'pay';
    if (sg.length) return 'wa'; if (r && r.ended) return 'renew';
    if (Object.keys(x.sb || {}).length) return 'dlg';
    if (x.an > 0 || x.lv || x.ar > 0 || (x.ex && x.ex.att) || x.ai > 0 || Object.keys(x.fd || {}).length) return 'tried';
    return 'bounce';
  }
  function visWhyHtml(F) {
    const A = F.act || {}, non = F.rows.filter(r => !r.conv), n = non.length; if (!n) return '';
    const cnt = {}; non.forEach(r => { const k = vStop(A[r.email], r); cnt[k] = (cnt[k] || 0) + 1; });
    const mx = Math.max(1, ...V_STOP.map(x => cnt[x[0]] || 0));
    const said = {}, notes = []; let nSaid = 0;
    non.forEach(r => { const w = (A[r.email] || {}).why || [], seen = new Set(); if (w.length) nSaid++;
      w.forEach(y => { if (!seen.has(y.c)) { seen.add(y.c); said[y.c] = (said[y.c] || 0) + 1; } if (y.t) notes.push({ n: r.name || r.email.split('@')[0], t: y.t, ts: y.ts }); }); });
    const SL = Object.entries(said).sort((a, b) => b[1] - a[1]), smx = Math.max(1, ...SL.map(x => x[1]));
    const d7 = Date.now() - 7 * 864e5, H = { land: 0, login: 0, gift: 0, gcta: 0 }; let h0 = 0;
    (F.hits || []).forEach(h => { if (!h0 || h.day < h0) h0 = h.day; if (h.day >= d7 - 864e5 && H[h.p] != null) H[h.p] += h.n; });
    const c7 = F.rows.filter(r => r.conv && r.conv >= d7).length, step = (v, t, cls) => `<div class="vps${cls ? ' ' + cls : ''}"><b>${v}</b><span>${t}</span></div>`;
    return `<div class="vhd"><h3 class="sh">ليه ما اشتركوا؟ <small>${n}</small></h3><span class="mut">وين وقف كل زائر ما اشترك، ووش قال لما سأله الموقع «وش وقّفك؟»</span></div>
      <div class="vwhy">
        <div class="vbc"><h4>📍 وين وقفوا <small>اضغط السطر وتطلع لك أسماؤهم تحت</small></h4>${V_STOP.map(([k, ic, t, cls]) => `<button type="button" class="vbr vsb${cls ? ' ' + cls : ''}${ADM.fstop === k ? ' on' : ''}" data-stop="${k}" aria-pressed="${ADM.fstop === k}"${cnt[k] ? '' : ' disabled'}><span class="vbl"><span aria-hidden="true">${ic}</span> ${t}</span><span class="vbb"><i style="width:${Math.round((cnt[k] || 0) * 100 / mx)}%"></i></span><b>${cnt[k] || 0}</b></button>`).join('')}</div>
        <div class="vbc"><h4>🗣 وش قالوا${nSaid ? ` <small>${nSaid === 1 ? 'واحد جاوب' : nSaid === 2 ? 'اثنين جاوبوا' : nSaid + ' جاوبوا'}</small>` : ''}</h4>${SL.length ? SL.slice(0, 7).map(([k, v]) => `<div class="vbr"><span class="vbl">${V_WHY[k] || esc(k)}</span><span class="vbb"><i style="width:${Math.round(v * 100 / smx)}%"></i></span><b>${v}</b></div>`).join('')
          + (notes.length ? `<ul class="vnotes">${notes.sort((a, b) => b.ts - a.ts).slice(0, 6).map(x => `<li><b>${esc(x.n)}</b><span dir="auto">«${esc(x.t)}»</span><small>${arAgo(x.ts)}</small></li>`).join('')}</ul>` : '')
          : '<p class="mut vsaid0">ما وصل جواب للحين. الموقع صار يسأل اللي يسكّر نافذة الاشتراك بدون ما يشترك، واللي يضغط «ادفع» وما يكمّل: «وش وقّفك؟»، وجوابه يطلع لك هنا.</p>'}</div>
      </div>
      <div class="vpre"><h4>👣 قبل تسجيل الدخول <small>آخر 7 أيام${h0 ? ' · العدّاد بدأ ' + esc(fmtDay(h0)) : ''}</small></h4>
        <div class="vpsr">${step(H.land, 'فتحوا الصفحة الرئيسية')}<i aria-hidden="true">←</i>${step(H.login, 'وصلوا صفحة الدخول')}<i aria-hidden="true">←</i>${step(F.week, 'سجّلوا دخول (زوار جدد)')}<i aria-hidden="true">←</i>${step(c7, 'اشتركوا', 'ok')}</div>
        ${H.gift || H.gcta ? `<p class="vgift">📁 صفحة ملف التناظر (الرابط اللي ترسله في رسائل تيك توك): فتحوها <b>${H.gift}</b> · ضغطوا «جرّب مجاناً» أو واتساب منها <b>${H.gcta}</b></p>` : ''}
        ${h0 ? '' : '<p class="mut">العدّاد بدأ الحين: أرقام الصفحة الرئيسية وصفحة الدخول تتعبّى مع أول الزيارات (بدون أي بيانات شخصية).</p>'}</div>`;
  }
  function paintFree() {
    const W = $('#adm'); if (!W || !ADM.free) return; const F = ADM.free, A = F.act || {}, q = (ADM.fq || '').trim().toLowerCase(), st = (V_STOP.find(x => x[0] === ADM.fstop) || [])[0] || '';
    const list = F.rows.filter(x => (!q || [x.email, x.name].some(v => String(v || '').toLowerCase().includes(q))) && (!st || (!x.conv && vStop(A[x.email], x) === st)));
    const leads = F.rows.filter(x => !x.conv);
    W.innerHTML = `<div class="stf">
      <div class="fstats"><div><b>${F.total}</b><span>زائر سجّل دخول</span></div><div><b>${F.today}</b><span>اليوم</span></div><div><b>${F.week}</b><span>آخر 7 أيام</span></div><div class="ok"><b>${F.conv}</b><span>اشتركوا بعدها</span></div></div>
      <div class="facts"><button class="btn" id="fcopy" ${leads.length ? '' : 'disabled'}>📋 نسخ إيميلات الزوار (${leads.length})</button><span class="mut">الإيميلات اللي ما اشتركت للحين، كل إيميل في سطر — جاهزة تلصقها في Mailchimp.</span></div>
      ${visInsights(F)}
      ${visWhyHtml(F)}
      <h3 class="sh" id="vlist">${st ? `${V_STOP.find(x => x[0] === st)[2]} <small>${list.length}</small> <button type="button" class="lnk" id="vstopx">✕ اعرض كل الزوار</button>` : `آخر الزوار <small>${F.rows.length}</small>`}</h3>
      ${F.rows.length > 8 ? `<div class="abar"><input id="fq" type="search" placeholder="ابحث بالاسم أو الإيميل…" value="${esc(ADM.fq || '')}"></div>` : ''}
      <div class="slist">${list.slice(0, 300).map(x => `<div class="srow vrow"><span class="c-st">${avatarHtml('', x.name || x.email, 40)}<span class="who"><b>${esc(x.name || x.email.split('@')[0])}</b><small class="ltr">${esc(x.email)}</small></span></span>
        <span class="rl">${x.conv ? '<span class="rbdg viewer">✓ اشترك</span>' : x.ended ? '<span class="rbdg wait">مشترك سابق</span>' : '<span class="rbdg wait">زائر</span>'}</span>
        <span class="meta"><small>أول دخول: ${fmtD(x.created_at)}</small><small>آخر دخول: <b>${fmtD(x.last_at)}</b> (${x.logins} مرة)</small></span>
        <span class="c-act"><button type="button" class="btn sm ghost" data-vd="${esc(x.email)}">وش سوّى؟</button></span>${visChips(A[x.email])}</div>`).join('') || `<div class="sempty">${F.rows.length ? 'لا نتائج' : 'ما دخل أي زائر للحين.'}</div>`}</div></div>`;
    $('#fcopy').onclick = async () => { const em = leads.map(x => x.email).join('\n'); try { await navigator.clipboard.writeText(em); toast('انسخت ' + leads.length + ' إيميل ✓'); } catch (e) { QGDlg.alert(em); } };
    const fq = $('#fq'); if (fq) fq.oninput = e => { ADM.fq = e.target.value; const pos = e.target.selectionStart; paintFree(); const i = $('#fq'); i.focus(); i.setSelectionRange(pos, pos); };
    W.querySelectorAll('[data-vd]').forEach(b => b.onclick = () => visDetail(b.dataset.vd, b));
    W.querySelectorAll('[data-stop]').forEach(b => b.onclick = () => { ADM.fstop = ADM.fstop === b.dataset.stop ? '' : b.dataset.stop; paintFree(); const h = $('#vlist'); if (h && ADM.fstop) h.scrollIntoView({ block: 'start', behavior: RM() ? 'auto' : 'smooth' }); });
    const sx = $('#vstopx'); if (sx) sx.onclick = () => { ADM.fstop = ''; paintFree(); };
  }
  // 👀 كل اللي سواه زائر واحد: خط زمني مرتّب بالأيام (الأحدث فوق)
  function visEvItem(e) {
    const k = e.k || '', n = e.n || 0;
    switch (e.t) {
      case 'visit': return { ic: '🚪', tx: 'دخل الموقع' + (k ? ' من ' + vSrc(k) : ''), cls: 'vis' };
      case 'page': return k === 'home' ? null : { ic: '👀', tx: 'فتح ' + vPage(k) };
      case 'lock': return { ic: '🔒', tx: `حاول يفتح «${k}» وهو للمشتركين`, cls: 'lk' };
      case 'sub': return { ic: '⭐', tx: 'فتح نافذة الاشتراك' + (k && k !== 'زر الاشتراك' ? ` (من ${k})` : ''), cls: 'sb' };
      case 'subgo': return { cls: 'hot', ic: k === 'واتساب' ? '💬' : k === 'يوتيوب' ? '▶️' : k === 'رابط لولي الأمر' ? '👨‍👩‍👦' : k === 'رقم طلب سلة' ? '🔢' : '💳',
        tx: k === 'واتساب' ? 'ضغط «راسلنا على واتساب»' : k === 'يوتيوب' ? 'ضغط «اشترك من يوتيوب»' : k === 'رابط لولي الأمر' ? 'نسخ رابط الدفع عشان أحد ثاني يدفع عنه' : k === 'رقم طلب سلة' ? 'فعّل اشتراكه برقم طلب سلة' : k === 'دفع' ? 'ضغط «ادفع» (بوابة تاب)' : 'ضغط «ادفع» وفتح صفحة الدفع في سلة' };
      case 'fin': return { ic: '🏁', tx: `خلّص ${/^[qv]\d+$/.test(k) ? SET_NAME(k) : k}: ${n}%`, cls: 'ok' };
      case 'ans': return { ic: '✍️', tx: `حل ${vCnt(n, 'سؤال واحد', 'سؤالين', 'أسئلة', 'سؤال')} في ${/^[qv]\d+$/.test(k) ? SET_NAME(k) : k} (${e.c || 0} صح)`, k, n, c: e.c || 0 };
      case 'level': return { ic: '🧭', tx: `خلّص تحديد المستوى: ${k} (${n}%)`, cls: 'ok' };
      case 'find': return { ic: '🔎', tx: ({ 'لقاه في الدورة': 'بحث عن سؤال ولقاه في الدورة', 'لقى سؤال قريب': 'بحث عن سؤال ولقى سؤال قريب منه', 'ما لقاه في الدورة': 'بحث عن سؤال وما لقاه في الدورة', 'بحث بكلمات': 'بحث بكلمات عن أسئلة' }[k] || 'بحث عن سؤال') + (n ? ' (بصورة)' : '') };
    }
    return null;
  }
  async function visDetail(email, from) {
    const m = document.createElement('div'); m.className = 'modal'; m.innerHTML = '<div class="m vdet"><div class="center"><div class="spin" style="margin:0 auto"></div></div></div>'; document.body.appendChild(m);
    const close = () => { m.remove(); document.removeEventListener('keydown', onK); if (from && from.focus) from.focus({ preventScroll: true }); }, onK = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onK); m.onclick = e => { if (e.target === m) close(); };
    let d; try { d = await admCall({ op: 'adm_free_one', email }); } catch (e) { close(); toast(e.message); return; }
    if (!document.body.contains(m)) return;
    const u = d.user || {}, mt = d.meta || {}, x = (ADM.free && ADM.free.act || {})[email] || {};
    // الأحداث (مع دمج الإجابات المتتالية في نفس القسم ونفس الزيارة)
    const T = [], evs = d.ev.slice().sort((a, b) => b.ts - a.ts);
    evs.forEach(e => { const it = visEvItem(e); if (!it) return; it.ts = e.ts; it.vid = e.vid; it.t = e.t;
      const p = T[T.length - 1];
      if (p && it.t === 'ans' && p.t === 'ans' && p.k === it.k && p.vid === it.vid) { p.n += it.n; p.c += it.c; p.tx = visEvItem({ t: 'ans', k: p.k, n: p.n, c: p.c }).tx; return; }
      if (p && it.t === 'page' && p.t === 'page' && p.tx === it.tx && p.vid === it.vid) return;
      T.push(it); });
    d.logins.forEach(l => T.push({ ts: l.ts, ic: '🔑', tx: 'سجّل دخول' + (l.os || l.dev ? ' من ' + (l.os || { mobile: 'جوال', desktop: 'كمبيوتر', tablet: 'تابلت' }[l.dev] || '') + (l.br && l.br !== l.os ? ' · ' + l.br : '') : '') }));
    d.exams.forEach(t => { if (t.started_at) T.push({ ts: t.started_at, ic: '🧪', tx: `بدأ ${vTest(t.test)}${t.attempt > 1 ? ' (المحاولة ' + t.attempt + ')' : ''}` });
      if (t.done && t.finished_at) T.push({ ts: t.finished_at, ic: '🏁', tx: `خلّص ${vTest(t.test)}: ${t.pct}%${t.vpct != null && t.qpct != null ? ` (اللفظي ${t.vpct}% · الكمي ${t.qpct}%)` : ''}`, cls: 'ok' }); });
    d.arena.forEach(a => T.push({ ts: a.ts, ic: '⚔️', tx: `لعب مباراة 1v1 ضد ${a.op}: ${a.res === 'win' ? 'فاز' : a.res === 'loss' ? 'خسر' : 'تعادل'} (${a.my} مقابل ${a.their})` }));
    d.ai.forEach(a => T.push({ ts: a.ts, ic: '🤖', tx: (a.turn ? 'سأل المساعد عن ' : 'طلب شرح من المساعد لـ ') + aiRefLabel(a.ref) }));
    (d.why || []).forEach(w => T.push({ ts: w.ts, ic: '🗣', tx: 'قال وش وقّفه: ' + (V_WHY[w.code] || w.code).replace(/^\S+\s/, '') + (w.txt ? ` — «${w.txt}»` : ''), cls: 'hot' }));
    (d.links || []).forEach(l => T.push({ ts: l.ts, ic: '🔗', tx: 'تجهّزت له صفحة دفع خاصة في سلة ' + (l.paid ? '(ودفع منها ✓)' : '(وما دفع منها)'), cls: l.paid ? 'ok' : 'hot' }));
    T.sort((a, b) => b.ts - a.ts);
    const days = []; T.slice(0, 250).forEach(it => { const dk = fmtDay(it.ts); let g = days[days.length - 1]; if (!g || g.k !== dk) days.push(g = { k: dk, L: [] }); g.L.push(it); });
    const lastAt = Math.max(mt.last_at || 0, u.last_at || 0), pre = !evs.length;
    m.querySelector('.m').innerHTML = `<h3 class="vdh">${avatarHtml('', u.name || email, 44)}<span>${esc(u.name || email.split('@')[0])}<small class="mut ltr">${esc(email)}</small></span>${u.conv ? '<span class="rbdg viewer">✓ اشترك</span>' : ''}</h3>
      <div class="kv"><div><span>أول دخول</span><b>${fmtD(u.created_at)}</b></div><div><span>آخر نشاط</span><b>${fmtD(lastAt)}</b></div>
        <div><span>الزيارات</span><b>${mt.visits || u.logins || 0}</b></div><div><span>الوقت على الموقع</span><b>${mt.secs ? vMin(mt.secs) : '—'}</b></div>
        <div><span>الجهاز</span><b>${x.dev || x.os ? vDevIc(x) + ' ' + esc(vDev(x)) + (x.br && x.br !== x.os ? ' · ' + esc(x.br) : '') : '—'}</b></div><div><span>المدينة</span><b>${esc(vCity(x)) || '—'}</b></div>
        <div><span>جاء من</span><b>${x.src0 || x.src || vTracked(x) ? esc(vSrc(x.src0 || x.src)) : '—'}</b></div><div><span>الأسئلة</span><b>${x.an ? `${vCnt(x.an, 'سؤال واحد', 'سؤالين', 'أسئلة', 'سؤال')} · ${Math.round(x.ac * 100 / x.an)}% صح` : '—'}</b></div></div>
      ${pre ? `<p class="vnote">دخل قبل ما نبدأ نسجّل النشاط، فيطلع لك بس دخوله ومبارياته واختباراته. وأي شي يسويه من الحين يُسجَّل هنا.</p>` : ''}
      <h4>🕒 وش سوّى</h4>
      <div class="vtl">${days.length ? days.map(g => `<div class="vday"><div class="vdk">${esc(g.k)}</div>${g.L.map(it => `<div class="vti${it.cls ? ' ' + it.cls : ''}"><span class="vtt">${fmtTime(it.ts)}</span><span class="vtc" aria-hidden="true">${it.ic}</span><span class="vtx">${esc(it.tx)}</span></div>`).join('')}</div>`).join('') : '<p class="mut">ما فيه نشاط مسجّل.</p>'}</div>
      <div class="acts" style="justify-content:flex-end"><button class="btn sm ghost" id="v_close">إغلاق</button></div>`;
    m.querySelector('#v_close').onclick = close; m.querySelector('#v_close').focus({ preventScroll: true });
  }
  // ---------- 🤖 المساعد الذكي: للمالك — التشغيل والحدود وآخر الشروحات وبلاغات الطلاب ----------
  const AI_MODE = { off: ['⏸ متوقف', 'ما يظهر زر «اشرح لي» لأحد'], owner: ['🧪 تجربة', 'يظهر لك وللمشرفين بس'], on: ['✅ مفتوح للجميع', 'المشتركين والزوار حسب الحد اليومي'] };
  async function renderAiAdmin() {
    document.title = 'المساعد الذكي | Q-Guide';
    const top = () => { app.innerHTML = admTop('ai'); bindCtl(); $('#admref').onclick = () => { ADM.ai = null; renderAiAdmin(); }; };
    top();
    try { await admLoadStaff(); if (!isOwner()) { location.hash = '#admin'; return; } if (!ADM.ai) ADM.ai = await admCall({ op: 'adm_ai', flagged: !!ADM.aiF }); }
    catch (e) { const a = $('#adm'); if (a) a.innerHTML = `<div class="sum">تعذّر التحميل: ${esc(e.message)}</div>`; return; }
    if (location.hash !== '#admin-ai') return;
    top(); paintAi();
  }
  function aiRefLabel(ref) {
    let m = ref.match(/^q(\d+):(\d+)$/); if (m) return `الكمي · القسم ${m[1]} · سؤال ${+m[2] + 1}`;
    m = ref.match(/^v(\d+):(\d+)$/); if (m) return `اللفظي · النموذج ${m[1]} · سؤال ${+m[2] + 1}`;
    m = ref.match(/^t(\d+):(\d):(\d+)$/); if (m) return `المحاكي ${m[1]} · القسم ${m[2]} · سؤال ${+m[3] + 1}`;
    if (ref === 'chat') return '🙋 محادثة عامة (تحتاج مساعدة؟)';
    return ref;
  }
  // 💬 السجل كمحادثات: رسائل الطالب على نفس السؤال ورا بعض (المحادثة الجديدة تبدأ لما يرجع الشرح الأول)
  const AI_IT = { memo: 'يسأل عن الحفظ (يكفي؟ أحفظ ولا أفهم؟)', study: 'يسأل وش يذاكر', weak: 'يسأل عن مستواه وضعفه', tips: 'يبي نصايح للاختبار', solve: 'يبي حل سؤال من برا الدورة', vague: 'ما فهم ويبي شرح أبسط', rule: 'يبي القاعدة اللي يحفظها', step: 'يسأل عن خطوة في الحل', diff: 'يقارن بين خيارين', example: 'يبي مثال مشابه', fast: 'يبي طريقة أسرع', meaning: 'يسأل عن معنى كلمة', key: 'يشك في الإجابة المعتمدة', mine: 'يسأل ليش إجابته غلط', opt: 'يسأل عن خيار معيّن', ack: 'رد بكلمة قصيرة (فهم أو شكر)',
    lang: 'يبي نفس الرد بلغة ثانية', bug: 'يبلّغ عن مشكلة في الموقع', exam: 'يسأل عن نظام الاختبار (الأقسام، الأسئلة، الوقت، الدرجة)', site: 'يسأل وين أو كيف في الموقع', report: 'يبي تقريره', sub: 'يسأل عن اشتراكه', plan: 'يبي خطة تناسبه' };
  function aiConvs(logs) {
    const open = new Map(), out = [];
    for (const l of logs.slice().sort((a, b) => a.id - b.id)) {
      const k = l.email + '|' + l.ref; let c = open.get(k);
      if (!c || l.turn <= c.turn || l.ts - c.last > 12 * 3600e3) { c = { ref: l.ref, who: l.who, msgs: [], turn: 0, last: 0 }; open.set(k, c); out.push(c); }
      c.msgs.push(l); c.turn = l.turn; c.last = l.ts;
    }
    return out.sort((a, b) => b.last - a.last);
  }
  const nReply = n => n === 1 ? 'رد واحد' : n === 2 ? 'ردّين' : n <= 10 ? n + ' ردود' : n + ' رد';
  function aiConvHtml(c, Q, open) {
    const fl = c.msgs.some(m => m.flag === 1), bug = c.msgs.some(m => m.flag === 2), asks = c.msgs.filter(m => m.turn > 1 || c.ref === 'chat'), last = asks.length ? asks[asks.length - 1].q : '';
    const seen = m => m.flag === 1 || m.flag === 2 ? `<button type="button" class="btn sm ghost cvseen" data-seen="${m.id}">✓ راجعته</button>` : '';
    const pk = (c.msgs.find(m => m.pk != null) || {}).pk, mref = c.ref.match(/^([qv]\d+):(\d+)$/);
    const qbox = Q ? `<div class="cvq">${Q.p ? `<div class="cvp">📄 القطعة: ${esc(Q.p)}</div>` : ''}<div class="cvs" dir="ltr">${esc(Q.e || Q.a)}</div>${Q.f ? '<small class="mut">السؤال فيه رسم أو جدول</small>' : ''}
      <ol class="cvo" dir="ltr">${Q.o.map((o, i) => `<li class="${i === Q.k ? 'k' : i === pk ? 'w' : ''}"><b>${LETTERS[i]}</b> ${esc(o)}${i === Q.k ? ' <span dir="rtl">✓ الصحيحة</span>' : i === pk ? ' <span dir="rtl">✗ اختيار الطالب</span>' : ''}</li>`).join('')}</ol></div>` : '';
    const msg = m => (m.turn > 1 || c.ref === 'chat'
      ? `<div class="cvm u${m.flag === 2 ? ' bug' : ''}"><span class="cvl">🧑‍🎓 الطالب كتب</span><p dir="auto">${esc(m.q)}</p>${AI_IT[m.it] ? `<small class="cvit">🧭 فهم المساعد إنه ${AI_IT[m.it]}</small>` : ''}${m.flag === 2 ? `<div class="cvmeta"><b class="cvfl">🛠 الطالب يبلّغ عن مشكلة في الموقع</b>${seen(m)}</div>` : ''}</div>`
      : `<div class="cvm u sys"><span class="cvl">🧑‍🎓 الطالب</span><p>ضغط «اشرح لي أكثر»${m.pk != null && Q ? (m.pk === Q.k ? ' بعد ما جاوب صح' : ` بعد ما اختار ${LETTERS[m.pk]} وهي خطأ`) : ''}</p></div>`)
      + `<div class="cvm a${m.flag === 1 ? ' fl' : ''}"><span class="cvl">🤖 المساعد ردّ</span><div class="aian" dir="${m.lg === 'en' ? 'ltr' : 'rtl'}"${m.lg === 'en' ? ' lang="en"' : ''}>${window.QGAI ? QGAI.render(m.a) : esc(m.a)}</div>
        <div class="cvmeta"><span dir="ltr">${esc(String(m.model || '').split('/').pop())}</span><span>${(m.ms / 1000).toFixed(1)} ث</span><span>${fmtD(m.ts)}</span>${m.flag === 1 ? '<b class="cvfl">🚩 الطالب بلّغ إن هذا الرد فيه غلط</b>' + seen(m) : ''}</div></div>`;
    return `<details class="ailg aicv${fl || bug ? ' fl' : ''}"${open ? ' open' : ''}><summary><span class="who"><b>${esc(c.who)}</b><small>${fmtD(c.last)}</small></span><span class="ref">${esc(aiRefLabel(c.ref))}</span><span class="fq${last ? '' : ' first'}">${last ? `«${esc(last)}»` : 'طلب شرح بس'}</span><span class="cvn">${nReply(c.msgs.length)}</span>${fl ? '<span class="rbdg flg">🚩 بلاغ</span>' : ''}${bug ? '<span class="rbdg flg">🛠 مشكلة في الموقع</span>' : ''}</summary>
      <div class="cvb">${qbox}<div class="cvth">${c.msgs[0].turn > (c.ref === 'chat' ? 2 : 1) ? '<div class="cvcut">… أول المحادثة أقدم من آخر السجل</div>' : ''}${c.msgs.map(msg).join('')}</div>${mref ? `<div class="cvact"><a href="#${mref[1]}@${mref[2]}">افتح السؤال في الدورة ←</a></div>` : ''}</div></details>`;
  }
  function paintAi() {
    const W = $('#adm'); if (!W || !ADM.ai) return; const A = ADM.ai, S = A.set, convs = aiConvs(A.logs || []);
    // 🧮 حد الاستهلاك اليومي (A.cap من الخادم، بيوم كلاود فلير اللي يتصفّر 3:00 الفجر): أول 10,000 وحدة مجانية، وبعدها 0.011$ لكل 1000 — المرشد يوقف لحاله قبل الحد
    const C = A.cap || { nr: A.today.nr || 0, cap: 10000, stop: 9500, pct: Math.min(100, Math.round((A.today.nr || 0) / 100)), left: 0 }, n3 = n => Math.round(n || 0).toLocaleString('en');
    const capSt = C.over || C.stopped ? 'stop' : C.pct >= 80 ? 'warn' : '', capMax = Math.max(0, C.cap - 10000) * 0.011 / 1000;
    const capTxt = (capSt === 'stop' ? 'وصل حد اليوم، فالطلاب يشوفون رسالة «المرشد وصل حدّه اليومي». يرجع لحاله الساعة 3:00 الفجر، وما انحسب عليك شي زيادة.'
      : capSt === 'warn' ? `قرّب يوصل الحد: باقي <b dir="ltr">${n3(C.left)}</b> وحدة، وبعدها يوقف لحاله لين الساعة 3:00 الفجر.`
      : `كلاود فلير يعطيك <span dir="ltr">10,000</span> وحدة مجانية كل يوم وتتصفّر الساعة 3:00 الفجر. المرشد يوقف لحاله عند <span dir="ltr">${n3(C.stop)}</span> عشان ما ينحسب عليك شي.`)
      + (capMax > 0 ? ` حدّك الحين <span dir="ltr">${n3(C.cap)}</span>، يعني أقصى زيادة ممكنة في اليوم <b dir="ltr">$${capMax.toFixed(2)}</b>.` : '');
    W.innerHTML = `<div class="stf aiadm">
      ${A.on ? '' : '<div class="sum warn">⚠️ ربط الذكاء الاصطناعي (Workers AI) ما هو مفعّل في الخادم.</div>'}
      <div class="fstats"><div><b>${A.today.n}</b><span>شرح اليوم</span></div><div><b>${A.today.u}</b><span>طالب استخدمه اليوم</span></div><div><b>${A.week.n}</b><span>شرح آخر 7 أيام</span></div><div class="${A.flagged + (A.bugs || 0) ? 'bad' : ''}"><b>${A.flagged + (A.bugs || 0)}</b><span>${A.bugs ? `بلاغ: ${A.flagged} «الشرح فيه غلط» و${A.bugs} عن مشكلة في الموقع` : 'بلاغ «الشرح فيه غلط»'}</span></div></div>
      <section class="aicap ${capSt}" aria-label="استهلاك المرشد اليوم"><div class="aicap-t"><b>${capSt === 'stop' ? '⛔ المرشد متوقف لليوم' : 'استهلاك المرشد اليوم'}</b><span dir="ltr"><b>${n3(C.nr)}</b> / ${n3(C.cap)}</span></div>
        <div class="aicap-b" role="img" aria-label="${C.pct}%"><i style="width:${Math.max(1, C.pct)}%"></i></div><p>${capTxt}</p></section>
      <section class="aiset"><h3 class="sh">الإعدادات</h3>
        <div class="aimode" role="radiogroup" aria-label="حالة المساعد">${Object.entries(AI_MODE).map(([k, [t, d]]) => `<label class="${S.mode === k ? 'on' : ''}"><input type="radio" name="aimode" value="${k}" ${S.mode === k ? 'checked' : ''}><b>${t}</b><small>${d}</small></label>`).join('')}</div>
        <div class="airow"><label><span>شروحات المشترك في اليوم</span><input type="number" id="aipaid" min="0" max="200" inputmode="numeric" value="${S.paid}"></label><label><span>شروحات الزائر في اليوم</span><input type="number" id="aifree" min="0" max="50" inputmode="numeric" value="${S.free}"></label><label class="capf"><span>حد الاستهلاك اليومي (وحدة)</span><input type="number" id="aicapv" min="1000" max="2000000" step="500" inputmode="numeric" value="${S.cap || 10000}"></label><label class="wide"><span>النموذج</span><select id="aimodel">${Object.entries(A.models).map(([k, v]) => `<option value="${k}" ${k === S.model ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label></div>
        <div class="aiact"><button class="btn" id="aisave">حفظ الإعدادات</button><span class="mut">الشرح الأول للسؤال ينحسب من رصيد الطالب، وأسئلة المتابعة على نفس السؤال (لين ${esc(String(S.follow))}) ما تنحسب. حد الاستهلاك <span dir="ltr">10,000</span> = المجاني؛ لو رفعته ينحسب عليك <span dir="ltr">$0.011</span> لكل ألف وحدة فوقها.</span></div></section>
      <div class="aihd"><h3 class="sh">محادثات الطلاب مع المساعد <small>${convs.length}</small></h3><label class="aiflt"><input type="checkbox" id="aiflg" ${ADM.aiF ? 'checked' : ''}> اللي فيها بلاغ بس</label></div>
      <p class="aihelp mut">كل محادثة فيها السؤال نفسه، ووش كتب الطالب، ووش رد عليه المساعد بالترتيب.</p>
      <div class="ailog">${convs.map(c => aiConvHtml(c, A.qs && A.qs[c.ref], !!ADM.aiF)).join('') || `<div class="sempty">${ADM.aiF ? 'ما فيه بلاغات 👍' : 'ما استخدم أحد المساعد للحين.'}</div>`}</div></div>`;
    W.querySelectorAll('input[name=aimode]').forEach(r => r.onchange = () => W.querySelectorAll('.aimode label').forEach(l => l.classList.toggle('on', l.querySelector('input').checked)));
    $('#aisave').onclick = async e => { const b = e.currentTarget; b.disabled = true;
      try { const mode = (W.querySelector('input[name=aimode]:checked') || {}).value; ADM.ai = await admCall({ op: 'adm_ai_set', flagged: !!ADM.aiF, set: { mode, paid: +$('#aipaid').value, free: +$('#aifree').value, cap: +$('#aicapv').value || 10000, model: $('#aimodel').value } });
        if (window.QGAI) QGAI.status(true); paintAi(); toast('انحفظت إعدادات المساعد ✓'); } catch (er) { toast(er.message); b.disabled = false; } };
    $('#aiflg').onchange = e => { ADM.aiF = e.target.checked; ADM.ai = null; renderAiAdmin(); };
    W.querySelectorAll('[data-seen]').forEach(b => b.onclick = async () => { b.disabled = true; try { ADM.ai = await admCall({ op: 'adm_ai_seen', id: +b.dataset.seen, flagged: !!ADM.aiF }); paintAi(); toast('تمام، انشال من البلاغات ✓'); } catch (er) { toast(er.message); b.disabled = false; } });
  }
  // ---------- 💳 نوع الاشتراك: ▶️ يوتيوب · 🎁 مجاني · 🏦 تحويل بنكي ----------
  // المجاني والتحويل ما يشوفون مقاطع الأعضاء: أزرار يوتيوب في الموقع تفتح لهم النسخ الخاصة، وتشتغل إذا المالك شاركها مع إيميلهم
  const SUB_N = { yt: ['▶️', 'يوتيوب'], free: ['🎁', 'مجاني'], bank: ['🏦', 'تحويل بنكي'], pay: ['💳', 'دفع إلكتروني'] };   // 💳 = دفع من الموقع (Tap)
  // ---------- 📝 التسجيلات (فورم الشيت): تأكيد أو رفض بضغطة — القرار يوصل الشيت خلال دقيقة والشيت يكمّل الباقي ----------
  const regNeed = x => x.status === 'wait' && !x.act;                    // ينتظر قرارك
  const regPending = x => x.status !== 'ok' && x.act && !x.applied;      // قرارك ينتظر الشيت
  const regFinishing = x => x.act === 'confirm' && x.applied && x.status !== 'ok';   // الشيت يكمّل التأكيد
  function regTabLabel() { const n = ADM.regs ? ADM.regs.filter(regNeed).length : 0; return '<span class="i" aria-hidden="true">📝</span> <span class="l">التسجيلات</span>' + (n ? ` <small class="red" title="بانتظار تأكيدك">${n}</small>` : ''); }
  function refreshRegTab() { const a = document.querySelector('.atabs a[href="#admin-regs"]'); if (a) a.innerHTML = regTabLabel(); }
  async function admLoadRegs() { const r = await admCall({ op: 'adm_regs' }); ADM.regs = r.rows || []; ADM.regsSync = r.sync || null; ADM.regsAt = Date.now(); refreshRegTab(); return r; }
  function regsSoon() { if (!isOwner() || (ADM.regs && Date.now() - ADM.regsAt < 60000)) return; ADM.regsAt = Date.now(); admLoadRegs().catch(() => {}); }   // عدّاد التبويب في كل صفحات اللوحة
  let regsT = 0;
  function regsPoll() {   // تحديث تلقائي وأنت على التبويب: كل 15 ثانية لو فيه قرار ينتظر الشيت، وإلا كل دقيقة
    clearTimeout(regsT); if (location.hash !== '#admin-regs') return;
    const busy = (ADM.regs || []).some(x => regPending(x) || regFinishing(x));
    regsT = setTimeout(async () => { if (location.hash !== '#admin-regs') return; try { await admLoadRegs(); if (!document.querySelector('#adm .rgact:focus-within')) paintRegs(); } catch (e) {} regsPoll(); }, busy ? 15000 : 60000);
  }
  async function renderRegs() {
    document.title = 'التسجيلات | Q-Guide';
    const top = () => { app.innerHTML = admTop('regs'); bindCtl(); $('#admref').onclick = () => { ADM.regs = null; renderRegs(); }; };
    top();
    try { await admLoadStaff(); if (!isOwner()) { location.hash = '#admin'; return; } if (!ADM.regs) await admLoadRegs(); }
    catch (e) { const a = $('#adm'); if (a) a.innerHTML = `<div class="sum">تعذّر التحميل: ${esc(e.message)}</div>`; return; }
    if (location.hash !== '#admin-regs') return;
    top(); paintRegs(); regsPoll();
  }
  function paintRegs() {
    const W = $('#adm'); if (!W || !ADM.regs) return;
    const all = ADM.regs, f = ADM.rf, q = ADM.rq.trim().toLowerCase();
    const n = { wait: all.filter(x => x.status === 'wait').length, dup: all.filter(x => x.status === 'dup').length, ok: all.filter(x => x.status === 'ok').length, exp: all.filter(x => x.status === 'exp').length };
    const need = all.filter(regNeed).length;
    let list = all.filter(x => x.status === f && (!q || [x.name, x.email, x.phone, x.raw, x.user, x.school].some(v => String(v || '').toLowerCase().includes(q))));
    const rank = x => regNeed(x) ? 0 : regPending(x) || regFinishing(x) ? 1 : 2;
    list.sort((a, b) => rank(a) - rank(b) || (f === 'ok' ? (b.ca || 0) - (a.ca || 0) : (b.ts || 0) - (a.ts || 0)));
    const nm = x => x.name || (x.email ? x.email.split('@')[0] : '') || 'بدون اسم';
    const S = ADM.regsSync, age = S ? (Date.now() - S.at) / 60000 : 1e9;
    const sync = !S ? '<div class="rgsync warn">⚠️ الشيت ما أرسل الطلبات للحين. افتح الشيت مرة، وتأكد إن «☁️ مزامنة الموقع» مفعّلة.</div>'
      : age > 5 ? `<div class="rgsync warn">⚠️ آخر مزامنة مع الشيت ${fmtD(S.at)}. قراراتك توصل الشيت أول ما ترجع المزامنة.</div>`
      : `<div class="rgsync">🔄 متزامن مع الشيت · آخر تحديث ${fmtD(S.at)}</div>`;
    const tile = (k, ic, b, t, cls) => `<button type="button" class="sbt ${k}${f === k ? ' on' : ''}${cls ? ' ' + cls : ''}" data-rf="${k}" aria-pressed="${f === k}"><span class="i" aria-hidden="true">${ic}</span><b>${b}</b><span>${t}</span></button>`;
    const tsel = x => ADM.rt[x.key] || x.act_t || (/تليقرام|تحويل|بنك/.test(x.src || '') ? 'bank' : 'yt');
    const chips = x => String(x.note || '').split('|').map(v => v.trim()).filter(v => v && !/^(تأكيد يدوي|✅ من الموقع|✕ رفض من الموقع)$/.test(v)).map(v => `<span class="rgchip">${esc(v)}</span>`).join('');
    const side = x => {
      if (x.status === 'ok') return `<span class="rgdone">✅ تأكد ${x.ca ? fmtD(x.ca) : ''}${x.act === 'confirm' ? ' · من الموقع' : ''}</span>`;
      if (regPending(x)) return `<span class="rgwait">${x.act === 'confirm' ? `⏳ يتأكد خلال دقيقة · ${SUB_N[x.act_t || 'yt'][0]} ${SUB_N[x.act_t || 'yt'][1]}` : '⏳ ينرفض خلال دقيقة'}</span><button type="button" class="lnk" data-undo>تراجع</button>`;
      if (regFinishing(x)) return '<span class="rgwait">⏳ الشيت يكمّل التأكيد…</span>';
      const t = tsel(x);
      return `<span class="sbseg" role="radiogroup" aria-label="نوع اشتراك ${esc(nm(x))}">${['yt', 'bank', 'free'].map(k => `<button type="button" role="radio" data-t="${k}" class="${t === k ? 'on ' + k : ''}" aria-checked="${t === k}">${SUB_N[k][0]} ${k === 'bank' ? 'تحويل' : SUB_N[k][1]}</button>`).join('')}</span>
        <span class="rgbtns"><button type="button" class="btn sm" data-ok>✅ تأكيد</button>${x.status === 'exp' ? '' : '<button type="button" class="btn sm ghost" data-no>✕ رفض</button>'}</span>`;
    };
    const why = x => x.status === 'dup' ? '<small class="rgwhy">🔁 اليوزر هذا مستخدم في طلب مؤكد قبل. لو هو نفس الطالب بإيميل جديد أكّده.</small>'
      : x.status === 'exp' ? `<small class="rgwhy">${x.act === 'reject' ? '✕ رفضته' : '⌛ مر عليه 14 يوم بدون تأكيد'}. تقدر تأكده الحين لو تبي.</small>` : '';
    const row = x => `<div class="srow rgrow${regNeed(x) ? ' need' : ''}" data-k="${esc(x.key)}">
      <span class="c-st">${avatarHtml('', nm(x), 40)}<span class="who"><b>${esc(nm(x))}</b><small class="ltr">${esc(x.email || 'بدون إيميل')}</small>
        <small class="rgmeta">${[x.phone ? `<a href="https://wa.me/${esc(String(x.phone).replace(/\D/g, ''))}" target="_blank" rel="noopener" dir="ltr">📱 ${esc(x.phone)}</a>` : '', x.user ? `<a href="https://www.youtube.com/@${encodeURIComponent(x.user)}" target="_blank" rel="noopener" dir="ltr" title="افتح قناته في يوتيوب">▶️ @${esc(x.raw ? String(x.raw).replace(/^@/, '') : x.user)}</a>` : '<span class="rgbad">بدون يوزر يوتيوب</span>', x.gender ? esc(x.gender) : '', x.school ? esc(x.school) : '', 'سجّل ' + fmtD(x.ts)].filter(Boolean).join(' · ')}</small>
        ${chips(x) ? `<span class="rgchips">${chips(x)}</span>` : ''}${why(x)}</span></span>
      <span class="rgact">${side(x)}</span></div>`;
    W.innerHTML = `<div class="stf regs">
      ${sync}
      <div class="sbtiles">${tile('wait', '⏳', n.wait, 'بانتظار التأكيد', need ? 'warn' : '')}${tile('dup', '🔁', n.dup, 'مكرر')}${tile('ok', '✅', n.ok, 'تأكدوا آخر 7 أيام')}${tile('exp', '⌛', n.exp, 'منتهي أو مرفوض')}</div>
      <p class="sbhelp">هذي طلبات فورم «المقدمة». اختر نوع اشتراكه واضغط «تأكيد»: الشيت يأكده خلال دقيقة ويكمّل لحاله (إيميل التأكيد، فتح الاختبارات، ملف المرشد)، وبعدها يدخل الموقع. لو اخترت تحويل أو مجاني، يشوف مقاطع الشرح داخل الموقع.</p>
      <div class="abar"><input id="rgq" type="search" placeholder="ابحث بالاسم أو الإيميل أو الجوال أو اليوزر…" value="${esc(ADM.rq)}"><a class="btn sm ghost" href="${SHEET_URL}" target="_blank" rel="noopener">📊 افتح الشيت</a></div>
      <div class="slist">${list.length ? list.map(row).join('') : `<div class="sempty">${q ? 'لا نتائج' : f === 'wait' ? 'ما فيه طلبات تنتظرك 👍' : 'ما فيه طلبات هنا'}</div>`}</div>
      <p class="mut sbnote">«بانتظار التأكيد» = يوزره ما طلع في قائمة أعضاء القناة. افتح قناته وتأكد إنه عضو، أو اختر تحويل أو مجاني. الطلب اللي ما يتأكد خلال 14 يوم يروح «منتهي».</p></div>`;
    W.querySelectorAll('[data-rf]').forEach(b => b.onclick = () => { ADM.rf = b.dataset.rf; paintRegs(); });
    $('#rgq').oninput = e => { ADM.rq = e.target.value; const pos = e.target.selectionStart; paintRegs(); const i = $('#rgq'); i.focus(); i.setSelectionRange(pos, pos); };
    const send = async (x, body, patch, msg) => {
      const undo = { act: x.act, act_t: x.act_t, applied: x.applied }; Object.assign(x, patch); paintRegs(); refreshRegTab();
      try { await admCall(Object.assign({ op: 'adm_reg_act', key: x.key }, body)); toast(msg); if (body.act === 'confirm' && body.t !== 'yt') ADM.subs = null; regsPoll(); }
      catch (e) { Object.assign(x, undo); paintRegs(); refreshRegTab(); toast('ما انحفظ: ' + e.message); }
    };
    W.querySelectorAll('.rgrow').forEach(r => { const x = all.find(y => y.key === r.dataset.k); if (!x) return;
      r.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { ADM.rt[x.key] = b.dataset.t; paintRegs(); const nb = W.querySelector(`.rgrow[data-k="${CSS.escape(x.key)}"] [data-t="${b.dataset.t}"]`); if (nb) nb.focus(); });
      const ok = r.querySelector('[data-ok]'); if (ok) ok.onclick = () => { const t = tsel(x); send(x, { act: 'confirm', t }, { act: 'confirm', act_t: t, applied: 0 }, `✓ ${nm(x)}: يتأكد خلال دقيقة ويوصله إيميل التأكيد`); };
      const no = r.querySelector('[data-no]'); if (no) no.onclick = async () => { if (await QGDlg.confirm(`رفض طلب ${nm(x)}؟ ما يوصله شي، وتقدر تأكده بعدين من «⌛ منتهي أو مرفوض».`, { ok: 'رفض', danger: true })) send(x, { act: 'reject' }, { act: 'reject', act_t: null, applied: 0 }, `${nm(x)}: انرفض الطلب`); };
      const un = r.querySelector('[data-undo]'); if (un) un.onclick = () => send(x, { act: 'undo' }, { act: null, act_t: null, applied: 0 }, 'تم التراجع ↩︎'); });
  }
  // 💳 الدفع من الموقع (Tap): وضعه (تجربة/شغّال) + آخر العمليات — الضغط على عملية يفتح بطاقة الطالب
  const PB_ST = { PAID: ['ok', '✅ تم الدفع'], INITIATED: ['na', '⏳ ما كمّل الدفع'], NEW: ['na', '⏳ ما كمّل الدفع'], DECLINED: ['bad', '❌ البطاقة مرفوضة'], FAILED: ['bad', '❌ فشل الدفع'], CANCELLED: ['na', '↩️ ألغى الدفع'], ABANDONED: ['na', '↩️ ترك الدفع'], MISMATCH: ['warn', '⚠️ راجعها: المبلغ ما يطابق'], ERROR: ['warn', '⚠️ ما انفتحت صفحة الدفع'] };
  const PB_M = { MADA: 'مدى', VISA: 'فيزا', MASTERCARD: 'ماستركارد', MASTER: 'ماستركارد', APPLE_PAY: 'Apple Pay', APPLEPAY: 'Apple Pay', AMEX: 'أمريكان إكسبريس', AMERICAN_EXPRESS: 'أمريكان إكسبريس', STC_PAY: 'STC Pay', STCPAY: 'STC Pay', GOOGLE_PAY: 'Google Pay' };
  function payBox(PY) {
    if (!PY || (!PY.mode && !PY.rows.length)) return '';
    const mode = PY.mode === 'live' ? (PY.open ? '<span class="pbmode live">🟢 شغّال لكل الزوار</span>' : `<span class="pbmode wait">🔒 دفع حقيقي: يطلع بس لك وللمختبرين${PY.testers.length ? ` (${PY.testers.length})` : ''}</span>`)
      : PY.mode === 'test' ? `<span class="pbmode test">🧪 وضع التجربة: يطلع بس لك وللمختبرين${PY.testers.length ? ` (${PY.testers.length})` : ''}</span>` : '<span class="pbmode off">⏸ متوقف: مفتاح تاب مو موجود</span>';
    // 🚀 بالمفتاح الحقيقي: المالك يفتح الدفع لكل الزوار بعد ما يجرّبه بنفسه (أو يوقفه)
    const openBar = PY.mode !== 'live' ? '' : PY.open ? '<div class="pbopen on"><span>الزوار يشوفون زر «💳 ادفع واشترك» في نافذة الاشتراك.</span><button type="button" class="lnk dng" id="pbclose">⏸ إيقاف الدفع للزوار</button></div>'
      : '<div class="pbopen"><span>جرّب الدفع من حساب التجربة أول، وإذا تمام افتحه للكل.</span><button type="button" class="btn sm gold" id="pbopen">🚀 افتح الدفع لكل الزوار</button></div>';
    const L = ADM.payAll ? PY.rows : PY.rows.slice(0, 6);
    return `<section class="paybox" aria-labelledby="pbh"><div class="pbtop"><h3 id="pbh">💳 الدفع من الموقع</h3>${mode}</div>
      ${openBar}
      <p class="pbsum">${PY.paid ? `${PY.paid === 1 ? 'عملية ناجحة وحدة' : PY.paid === 2 ? 'عمليتين ناجحة' : PY.paid + ' عمليات ناجحة'} · المجموع <b>${PY.total} ريال</b>` : 'ما فيه دفع حقيقي للحين'} · «التدريب» <b>${PY.price} ريال</b>${PY.price2 ? ` · «التأسيس والتدريب» <b>${PY.price2} ريال</b>` : ''}${PY.test_price ? ` · حساب التجربة يدفع <b>${PY.test_price} ريال</b>` : ''}</p>
      ${PY.rows.length ? `<div class="pblist">${L.map(p => { const S = PB_ST[p.status] || ['na', esc(p.status)], m = PB_M[String(p.method || '').toUpperCase()] || p.method || '';
        return `<div class="pbrow" data-e="${esc(p.email)}" role="button" tabindex="0" title="${p.err ? esc('السبب: ' + p.err) : 'بطاقة الطالب'}"><span class="pbwho"><b>${esc(p.display || p.name || p.email.split('@')[0])}</b><small class="ltr">${esc(p.email)}</small></span><span class="pbamt">${p.amount} ريال${m ? `<small>${esc(m)}</small>` : ''}${p.pkg === 'full' ? '<small class="pbpk">📦 تأسيس وتدريب · ' + (p.months > 2 ? p.months + ' شهور' : 'شهرين') + '</small>' : ''}</span><span class="pbst ${S[0]}">${S[1]}${p.live ? '' : '<small>🧪 تجربة</small>'}</span><span class="pbdt">${fmtD(p.paid_at || p.created_at)}</span></div>`; }).join('')}</div>
        ${PY.rows.length > 6 ? `<button type="button" class="lnk" id="pball">${ADM.payAll ? 'عرض أقل' : `عرض كل العمليات (${PY.rows.length})`}</button>` : ''}` : '<p class="mut pbempty">أول ما يدفع أحد من الموقع يطلع هنا.</p>'}
    </section>`;
  }
  // 🛍 الدفع عن طريق سلة: حالة الربط (السر · المتجر · رابط المنتج) + فتحه للزوار + الطلبات (اللي بدون إيميل تربطه أنت بالطالب)
  const SL_PM = { credit_card: 'بطاقة', mada: 'مدى', apple_pay: 'Apple Pay', stc_pay: 'STC Pay', google_pay: 'Google Pay', bank: 'تحويل بنكي', cod: 'عند الاستلام', tabby_installment: 'تابي', tamara_installment: 'تمارا', paypal: 'PayPal', free: 'مجاني' };
  const SL_SRC = { field: '✍️ من خانة المنتج', customer: '📧 إيميل حسابه في سلة', owner: '👤 ربطته أنت', claim: '🔢 كتب رقم الطلب', link: '🔗 من رابطه الخاص' };
  const SL_EV = { 'order.created': 'طلب جديد', 'order.updated': 'تحديث طلب', 'order.status.updated': 'تغيّرت حالة طلب', 'order.payment.updated': 'تحديث الدفع', 'order.cancelled': 'انلغى طلب', 'order.refunded': 'استرجاع مبلغ', 'order.deleted': 'انحذف طلب', 'app.store.authorize': 'ربط المتجر', 'app.installed': 'تثبيت التطبيق', 'app.uninstalled': 'إزالة التطبيق', 'app.updated': 'تحديث التطبيق', pull: 'جلب الطلبات', claim: 'تفعيل برقم الطلب', mail: 'إيميل من سلة', link: 'رابط دفع خاص', cart: 'سلة جديدة' };
  const slState = o => o.applied_at ? (o.bad ? ['warn', '⚠️ انلغى بعد التفعيل', 'راجعه وأنهِ اشتراكه لو لازم'] : ['ok', '✅ تفعّل', o.until ? `لين ${admDay(o.until)}${o.months > 1 ? ` · ${o.months} شهور` : ''}` : ''])
    : o.paid === 1 ? (!o.email || o.note === SL_WAIT ? (slStuck(o) ? ['warn', '⚠️ ما فعّله صاحبه للحين', 'كلّمه على جواله، أو اضغط «🔗 ربط»'] : ['na', '⏳ ينتظر رقم الطلب', 'الطالب يفعّله بنفسه من الموقع']) : ['warn', '⚠️ ما تفعّل', o.note || ''])
    : o.paid === -1 ? ['na', '↩️ ملغي أو مسترجع', o.stn || ''] : ['na', '⏳ بانتظار الدفع', o.stn || ''];
  const SL_WAIT = 'ينتظر الطالب يكتب رقم الطلب', slStuck = o => o.paid === 1 && !o.applied_at && (!o.email || o.note === SL_WAIT) && Date.now() - (o.created_at || 0) > 3 * 3600e3;   // مدفوع من أكثر من 3 ساعات وما كتب أحد رقمه
  // ⚡ نبضة سكربت Gmail (اللي يجيب إيميلات سلة): شغّال لو فحص خلال آخر 3 دقايق وما عنده خطأ · «يفحص كل 3 ثواني» لما طالب يدفع
  const gsOk = g => !!g && !g.err && Date.now() - (g.at || 0) < 180e3;
  const gsLine = g => { const s = Math.max(0, Math.round((Date.now() - (g.at || 0)) / 1000)), ago = s < 90 ? `قبل ${s} ث` : fmtD(g.at);
    return g.err ? `<span class="slerr">خطأ: ${esc(g.err)}</span> · آخر فحص ${ago}` : !gsOk(g) ? `<span class="slerr">واقف: آخر فحص ${ago}</span> · الدفع ما يتفعّل لحاله لين يرجع`
      : `${g.hot ? '⚡ طالب يدفع الحين: يفحص كل 3 ثواني' : 'شغّال: يفحص إيميلات سلة كل 20 ثانية'} · آخر فحص ${ago}`; };
  function sallaBox(SL) {
    if (!SL || !SL.ok) return '';
    const st = SL.store, linked = st && !st.gone, ML = SL.mail || {}, mailOk = ML.at > 0, on = SL.secret || mailOk;
    const mode = !on ? '<span class="pbmode off">⏸ متوقف: ما وصل أي إيميل من سلة</span>' : !SL.url ? '<span class="pbmode wait">🔗 باقي رابط المنتج</span>'
      : SL.open ? '<span class="pbmode live">🟢 شغّال لكل الزوار</span>' : `<span class="pbmode wait">🔒 يطلع بس لك وللمختبرين${SL.testers ? ` (${SL.testers})` : ''}</span>`;
    const chk = (ok, ic, b, t) => `<li class="${ok ? 'ok' : 'no'}"><span aria-hidden="true">${ok ? '✓' : ic}</span><span><b>${b}</b><small>${t}</small></span></li>`;
    const conn = `<ul class="slconn" aria-label="حالة الربط">
      ${linked ? chk(SL.secret, '🔐', 'سر الإشعارات', SL.secret ? 'محفوظ في Cloudflare' : 'حط SALLA_WEBHOOK_SECRET في Cloudflare (Variables and Secrets)') + chk(linked, '🏪', 'تطبيق Q-Guide على متجرك', `مربوط · متجر رقم <bdi>${esc(st.merchant)}</bdi>${st.err ? ` · <span class="slerr">${esc(st.err)}</span>` : ''}`)
        : chk(mailOk, '📧', 'إيميلات سلة', mailOk ? `توصل للموقع · آخر واحد ${fmtD(ML.at)}${ML.store ? ` · متجر رقم <bdi>${esc(ML.store)}</bdi>` : ''}` : 'ما وصل أي إيميل من سلة للحين: سكربت Gmail في حساب سلة لازم يشتغل')
          + (mailOk && ML.gs ? chk(gsOk(ML.gs), '⚠️', 'سكربت Gmail', gsLine(ML.gs)) : '')}
      ${chk(!!SL.url, '🔗', 'رابط المنتج', SL.url ? 'محفوظ: الزر يفتح صفحة الدفع' : 'حطه تحت عشان يطلع زر الدفع')}</ul>`;
    const ready = on && SL.url;
    const openBar = !ready ? '' : SL.open ? '<div class="pbopen on"><span>الزوار يشوفون زر «💳 ادفع واشترك» في نافذة الاشتراك، ويوديهم لصفحة المنتج في سلة.</span><button type="button" class="lnk dng" id="slclose">⏸ إيقاف سلة للزوار</button></div>'
      : '<div class="pbopen"><span>جرّبه قبل: ادخل الموقع بحساب Gmail ثاني (مو حساب المشرف)، اشترِ من الزر، والصق رقم الطلب. لو تفعّل اشتراكه، افتحه للكل.</span><button type="button" class="btn sm gold" id="slopen1">🚀 افتح سلة لكل الزوار</button></div>';
    // 🔗 رابط دفع خاص بكل طالب: الموقع يجهّز للطالب سلة باسمه في المتجر، وطلبه يتفعّل لحاله بدون رقم الطلب
    const LK = SL.link || {};
    const linkBar = !ready || !LK.can ? '' : LK.on ? `<div class="pbopen on"><span>🔗 <b>رابط دفع خاص بكل طالب: شغّال.</b> الطالب يدفع ويتفعّل اشتراكه لحاله بدون رقم الطلب.${LK.n ? ` آخر 30 يوم: ${LK.n === 1 ? 'رابط واحد' : LK.n === 2 ? 'رابطين' : LK.n <= 10 ? LK.n + ' روابط' : LK.n + ' رابط'} · ${LK.orders ? `تفعّل منها ${LK.orders} لحاله` : 'ما تفعّل منها شي لحاله للحين'}${LK.amb ? ` · ${LK.amb} ما انربط (يكتب رقم الطلب)` : ''}.` : ''}</span><button type="button" class="lnk dng" id="sllkoff">⏸ إيقاف</button></div>`
      : '<div class="pbopen"><span>🔗 <b>رابط دفع خاص بكل طالب:</b> الموقع يجهّز للطالب سلة باسمه في متجرك، ويتفعّل اشتراكه لحاله بعد الدفع بدون ما يكتب رقم الطلب.</span><button type="button" class="btn sm" id="sllkon">تشغيل</button></div>';
    const rows = SL.rows || [], miss = rows.filter(slStuck).length, L = ADM.sallaAll ? rows : rows.slice(0, 6);
    const last = (SL.events || []).find(e => e.ok && e.ev !== 'pull' && e.ev !== 'cart'), bad = (SL.events || []).find(e => !e.ok);
    return `<section class="paybox slbox" aria-labelledby="slh"><div class="pbtop"><h3 id="slh">🛍 الدفع عن طريق سلة</h3>${mode}</div>
      ${conn}
      <form class="slset pk2" id="slform">
        <div class="slpk"><b class="slpk-n">📦 التدريب <small>شهر</small></b><label class="slu"><span>رابط المنتج في سلة</span><input id="slurl" type="url" dir="ltr" inputmode="url" placeholder="https://….salla.sa/…" value="${esc(SL.url || '')}" autocomplete="off"></label>
          <label class="slpr"><span>${SL.offer ? 'السعر الأصلي' : 'السعر على الزر'}</span><span class="slpi"><input id="slprice" type="number" min="1" max="5000" step="1" value="${esc(String(SL.price || PRICE))}"><small>ريال</small></span></label></div>
        <div class="slpk"><b class="slpk-n">📦 التأسيس والتدريب <small>شهرين</small></b><label class="slu"><span>رابط منتج «تأسيس وتدريب» في سلة</span><input id="slurl2" type="url" dir="ltr" inputmode="url" placeholder="https://….salla.sa/…" value="${esc(SL.url2 || '')}" autocomplete="off"></label>
          <label class="slpr"><span>${SL.offer ? 'السعر الأصلي' : 'السعر على الزر'}</span><span class="slpi"><input id="slprice2" type="number" min="1" max="5000" step="1" value="${esc(String(SL.price2 || PRICE2))}"><small>ريال</small></span></label></div>
        ${SL.offer ? `<p class="slpk-h slof">🏷 عرض شغّال لين ${new Date(SL.offer.until).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', timeZone: 'Asia/Riyadh' })} الساعة 11:59 الليل: «التدريب» ${SL.offer.p1} بدل ${SL.offer.was1} · «التأسيس والتدريب» ${SL.offer.p2} بدل ${SL.offer.was2}${SL.offer.x > 1 ? ' · 🎁 ومعها شهور مجانية: «التدريب» شهر + شهر، «التأسيس والتدريب» شهرين + شهرين (الموقع يفتح المدة كاملة لحاله)' : ''}. الطلاب يشوفون السعر الأصلي مشطوب و«عرض لفترة محدودة»، وبعد التاريخ يرجع السعر الأصلي والمدة العادية لحالهم هنا وفي سلة.</p>` : ''}
        <p class="slpk-h">${SL.url2 ? 'الطالب يختار بين الباقتين في نافذة الاشتراك. السعر هنا لازم يطابق سعر المنتج في سلة، لأن الموقع يعرف الباقة من مبلغ الطلب.' : 'بدون رابط منتج «تأسيس وتدريب»: الطالب يشوف الباقتين، و«التأسيس والتدريب» يطلبها منك على واتساب وتضيفه أنت من «➕ إضافة يدوية».'}</p>
        <button type="submit" class="btn sm" id="slsave" disabled>حفظ</button></form>
      ${openBar}
      ${linkBar}
      <p class="pbsum">${SL.paid ? `${SL.paid === 1 ? 'طلب واحد تفعّل' : SL.paid === 2 ? 'طلبين تفعّلت' : SL.paid + ' طلبات تفعّلت'} · المجموع <b>${SL.total} ريال</b>` : 'ما تفعّل أي طلب للحين'} · ${last ? `آخر إشعار من سلة ${fmtD(last.at)} (${esc(SL_EV[last.ev] || last.ev)})` : 'ما وصل أي إشعار من سلة للحين'}</p>
      ${bad && (!last || bad.at > last.at) ? `<div class="rgsync warn">⚠️ ${esc(bad.note || bad.ev)} · ${fmtD(bad.at)}</div>` : ML.bad ? `<div class="rgsync warn">⚠️ ${esc(ML.bad.note || 'إيميل من سلة انرفض')} · ${fmtD(ML.bad.at)}</div>` : ''}
      ${miss ? `<div class="rgsync warn">⚠️ ${miss === 1 ? 'فيه طلب مدفوع من أكثر من 3 ساعات وما فعّله صاحبه' : `فيه ${miss} طلبات مدفوعة من أكثر من 3 ساعات وما فعّلها أصحابها`}: كلّمه على جواله (تحت رقم الطلب)، أو اضغط «🔗 ربط» واكتب إيميله.</div>` : ''}
      ${rows.length ? `<div class="pblist">${L.map(o => { const S = slState(o), who = o.display || o.cname || '—', em = o.applied_email || o.email;
        return `<div class="pbrow slrow" data-id="${esc(o.id)}"${em ? ` data-e="${esc(em)}" role="button" tabindex="0" title="بطاقة الطالب"` : ''}><span class="pbwho"><b${o.display && o.cname && o.cname !== o.display ? ` title="اسمه في حساب سلة: ${esc(o.cname)}"` : ''}>${esc(who)}</b><small class="ltr">${em ? esc(em) : o.ftxt ? `«${esc(o.ftxt)}»` : 'بدون إيميل'}</small><small>#<bdi>${esc(o.ref || o.id)}</bdi>${o.esrc && SL_SRC[o.esrc] ? ' · ' + SL_SRC[o.esrc] : ''}${o.cphone ? ` · <bdi dir="ltr">${esc(o.cphone)}</bdi>` : ''}</small></span>
          <span class="pbamt">${o.total ? o.total + ' ريال' : '—'}<small>${esc(SL_PM[o.pm] || o.pm || '')}</small><small class="pbpk"${o.pkg === 'all' ? ' title="دفع من رابط انعمل قبل الباقات: تفعّل له كل المحتوى مثل العرض القديم"' : ''}>📦 ${o.pkg === 'full' ? 'تأسيس وتدريب' : o.pkg === 'all' ? 'كل المحتوى · رابط قبل الباقات' : 'تدريب'}${o.months === 2 ? ' · شهرين' : o.months > 2 ? ' · ' + o.months + ' شهور' : ''}</small></span>
          <span class="pbst ${S[0]}">${S[1]}${S[2] ? `<small>${esc(S[2])}</small>` : ''}${!o.applied_at ? `<span class="slact"><button type="button" class="lnk" data-link="${esc(o.id)}">🔗 ربط</button><button type="button" class="lnk" data-hide="${esc(o.id)}" title="إخفاء الطلب من القائمة">🙈 إخفاء</button></span>` : ''}</span>
          <span class="pbdt">${fmtD(o.created_at)}</span></div>`; }).join('')}</div>
        ${rows.length > 6 ? `<button type="button" class="lnk" id="slall">${ADM.sallaAll ? 'عرض أقل' : `عرض كل الطلبات (${rows.length})`}</button>` : ''}` : `<p class="mut pbempty">${linked || mailOk ? 'أول ما يشتري أحد من متجرك يطلع هنا.' : 'أول ما توصل إيميلات سلة للموقع، الطلبات تطلع هنا.'}</p>`}
      <div class="slfoot">${linked ? '<button type="button" class="lnk" id="slpull" title="لو فات إشعار: نجيب طلبات آخر 7 أيام من سلة نفسها">🔄 جلب طلبات آخر 7 أيام من سلة</button>' : ''}${(SL.events || []).length ? `<details class="slevs"><summary>📜 سجل الإشعارات</summary><ul>${SL.events.map(e => `<li class="${e.ok ? '' : 'bad'}"><span>${esc(SL_EV[e.ev] || e.ev)}${e.oid ? ` <bdi>#${esc(e.oid)}</bdi>` : ''}</span><small>${esc(e.note || '')}</small><time>${fmtD(e.at)}</time></li>`).join('')}</ul></details>` : ''}</div>
    </section>`;
  }
  function sallaBind(W) {
    const SL = ADM.salla; if (!SL || !SL.ok) return;
    const f = W.querySelector('#slform'), u = W.querySelector('#slurl'), pr = W.querySelector('#slprice'), u2 = W.querySelector('#slurl2'), pr2 = W.querySelector('#slprice2'), sv = W.querySelector('#slsave');
    if (f) { const dirty = () => { sv.disabled = u.value.trim() === (SL.url || '') && Number(pr.value) === Number(SL.price || PRICE) && u2.value.trim() === (SL.url2 || '') && Number(pr2.value) === Number(SL.price2 || PRICE2); }; [u, pr, u2, pr2].forEach(i => i.oninput = dirty);
      f.onsubmit = async e => { e.preventDefault(); const url = u.value.trim(), url2 = u2.value.trim();
        if (url && !/^https:\/\/\S+$/.test(url)) { toast('الرابط لازم يبدأ بـ https://'); u.focus(); return; }
        if (url2 && !/^https:\/\/\S+$/.test(url2)) { toast('الرابط لازم يبدأ بـ https://'); u2.focus(); return; }
        if (url2 && url2 === url) { toast('الباقتين لازم لكل وحدة رابط منتجها'); u2.focus(); return; }
        sv.disabled = true; try { ADM.salla = await admCall({ op: 'adm_salla_set', url, price: Number(pr.value) || PRICE, url2, price2: Number(pr2.value) || PRICE2 }); toast('✓ انحفظ'); admRepaint(); } catch (x) { sv.disabled = false; toast('ما انحفظ: ' + x.message); } }; }
    const op1 = W.querySelector('#slopen1'), cl = W.querySelector('#slclose'), setOpen = async (open, btn) => {
      if (!await QGDlg.confirm(open ? 'تفتح الدفع عن طريق سلة لكل الزوار؟\nيطلع لهم زر «💳 ادفع واشترك» في نافذة الاشتراك، ويوديهم لصفحة المنتج في متجرك. اللي يدفع يلصق رقم الطلب في الموقع ويتفعّل اشتراكه على طول.' : 'توقف الدفع عن طريق سلة للزوار؟\nيبقى لهم زر واتساب بس. اللي دفعوا قبل يبقى اشتراكهم.', open ? { ok: '🚀 افتح سلة' } : { ok: '⏸ إيقاف', danger: true })) return;
      btn.disabled = true; try { ADM.salla = await admCall({ op: 'adm_salla_set', open: open ? 1 : 0 }); ADM.home = null; toast(open ? '🚀 سلة صارت مفتوحة لكل الزوار' : '⏸ وقّفت سلة للزوار'); admRepaint(); } catch (x) { btn.disabled = false; toast('ما انحفظ: ' + x.message); } };
    if (op1) op1.onclick = () => setOpen(true, op1); if (cl) cl.onclick = () => setOpen(false, cl);
    const lon = W.querySelector('#sllkon'), lof = W.querySelector('#sllkoff'), setLink = async (on, btn) => {
      btn.disabled = true; try { ADM.salla = await admCall({ op: 'adm_salla_set', link: on ? 1 : 0 }); toast(on ? '🔗 الرابط الخاص شغّال' : '⏸ وقّفت الرابط الخاص: الطالب يكتب رقم الطلب'); admRepaint(); } catch (x) { btn.disabled = false; toast('ما انحفظ: ' + x.message); } };
    if (lon) lon.onclick = () => setLink(true, lon); if (lof) lof.onclick = () => setLink(false, lof);
    const al = W.querySelector('#slall'); if (al) al.onclick = () => { ADM.sallaAll = !ADM.sallaAll; admRepaint(); };
    const pl = W.querySelector('#slpull'); if (pl) pl.onclick = async () => { pl.disabled = true; const t = pl.textContent; pl.textContent = '⏳ نجيب الطلبات من سلة…';
      try { const r = await admCall({ op: 'adm_salla_pull' }); ADM.salla = r; const P = r.pulled || {}; toast(`جبنا ${P.n || 0} طلب من سلة${P.done ? ` · تفعّل منها ${P.done}` : ''}`); if (P.done) { ADM.subs = null; admReload(); } else admRepaint(); }
      catch (x) { pl.disabled = false; pl.textContent = t; toast(x.message); } };
    W.querySelectorAll('.slrow').forEach(r => {
      const o = (SL.rows || []).find(x => x.id === r.dataset.id); if (!o) return;
      if (r.dataset.e) { r.onclick = e => { if (!e.target.closest('button')) admStudent(r.dataset.e); }; r.onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === r) { e.preventDefault(); admStudent(r.dataset.e); } }; }
      const lk = r.querySelector('[data-link]'); if (lk) lk.onclick = async () => {
        const v = await QGDlg.prompt(`طلب #${o.ref || o.id}${o.cname ? ' · ' + o.cname : ''}${o.cphone ? ' · ' + o.cphone : ''}\n${o.ftxt ? `كتب في الخانة: «${o.ftxt}»\n` : ''}\nاكتب إيميل Google اللي يدخل فيه الطالب الموقع${o.paid === 1 ? '، ويتفعّل اشتراكه على طول:' : '، ويتفعّل أول ما يندفع الطلب:'}\n(أو خلّ الطالب يلصق رقم الطلب في الموقع بنفسه)`, o.email || '', { ok: '🔗 اربط', placeholder: 'name@gmail.com' });
        if (v === null) return; const em = v.trim();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { toast('اكتب إيميل صحيح'); return; }
        try { const x = await admCall({ op: 'adm_salla_link', id: o.id, email: em }); ADM.salla = x; toast(/تفعّل/.test(x.note || '') ? `✅ تفعّل اشتراك ${em}` : `انربط الطلب بـ ${em}${x.note ? ' · ' + x.note : ''}`); ADM.subs = null; ADM.list = null; admReload(); }
        catch (x) { toast(x.message); } };
      const hd = r.querySelector('[data-hide]'); if (hd) hd.onclick = async () => { hd.disabled = true; try { ADM.salla = await admCall({ op: 'adm_salla_hide', id: o.id }); toast('🙈 انخفى الطلب'); admRepaint(); } catch (x) { hd.disabled = false; toast(x.message); } };
    });
  }
  async function renderSubs() {
    document.title = 'الاشتراكات | Q-Guide';
    const top = () => { app.innerHTML = admTop('subs'); bindCtl(); $('#admref').onclick = () => { ADM.subs = null; renderSubs(); }; };
    top();
    try { await admLoadStaff(); if (!isOwner()) { location.hash = '#admin'; return; }
      if (!ADM.subs) { const [r, c] = await Promise.all([admCall({ op: 'adm_subs' }), admCall({ op: 'adm_cfg' }).catch(() => null)]); ADM.subs = r.rows; ADM.subsBatch = r.batch || null; ADM.life = c && c.life ? c.life : null; } }
    catch (e) { const a = $('#adm'); if (a) a.innerHTML = `<div class="sum">تعذّر التحميل: ${esc(e.message)}</div>`; return; }
    if (location.hash !== '#admin-subs') return;
    top(); paintSubs();
  }
  function paintSubs() {
    const W = $('#adm'); if (!W || !ADM.subs) return;
    if (ADM.sf === 'need') ADM.sf = 'all';
    const all = ADM.subs, f = ADM.sf, q = ADM.sq.trim().toLowerCase(), alt = x => x.t !== 'yt', on = x => !x.end;
    const n = { yt: all.filter(x => on(x) && x.t === 'yt').length, free: all.filter(x => on(x) && x.t === 'free').length, bank: all.filter(x => on(x) && x.t === 'bank').length, pay: all.filter(x => on(x) && x.t === 'pay').length, end: all.filter(x => x.end).length, over: all.filter(subOver).length };
    const LF = ADM.life;   // ⏰ إعدادات الانتهاء (من «الإعدادات والسجل»)
    if (f === 'end' && !n.end) ADM.sf = 'all';
    let list = all.filter(x => !q || [x.name, x.display, x.email, x.typed, x.user].some(v => String(v || '').toLowerCase().includes(q)));
    if (ADM.sf === 'end') list = list.filter(x => x.end); else if (ADM.sf === 'over') list = list.filter(subOver); else if (ADM.sf !== 'all') list = list.filter(x => on(x) && x.t === ADM.sf);
    if (ADM.sf === 'over') list.sort((a, b) => a.until - b.until); else list.sort((a, b) => (alt(a) ? 0 : 1) - (alt(b) ? 0 : 1) || (b.last || 0) - (a.last || 0));
    const nm = x => x.display || x.name || x.email.split('@')[0];
    const tile = (k, ic, b, t) => `<button type="button" class="sbt ${k}${f === k ? ' on' : ''}" data-sf="${k}" aria-pressed="${f === k}"><span class="i" aria-hidden="true">${ic}</span><b>${b}</b><span>${t}</span></button>`;
    const B = ADM.subsBatch;   // آخر «إنهاء الكل» (للتراجع)
    const row = x => `<div class="srow sbrow${x.end ? ' ended' : ''}" data-e="${esc(x.email)}">
      <span class="c-st">${avatarHtml(x.avatar, nm(x), 40)}<span class="who"><b>${esc(nm(x))}</b><small class="ltr">${esc(x.typed || x.email)}${x.user ? ' · @' + esc(x.user) : ''}</small><small>${x.via === 'salla' ? '🛍 اشترك بالدفع عن طريق سلة' : x.via === 'tap' ? '💳 اشترك بالدفع من الموقع' : x.src === 'panel' ? '➕ أضفته من اللوحة' : '📊 من الشيت'} · آخر دخول ${x.last ? fmtD(x.last) : '—'}</small></span></span>
      ${x.t === 'pay' ? `<span class="sbseg pay" aria-label="نوع اشتراك ${esc(nm(x))}: دفع إلكتروني"><span class="sbpay">💳 دفع إلكتروني</span></span>` : `<span class="sbseg" role="radiogroup" aria-label="نوع اشتراك ${esc(nm(x))}"${x.end ? ' aria-disabled="true"' : ''}>${['yt', 'free', 'bank'].map(t => `<button type="button" role="radio" data-t="${t}" class="${x.t === t ? 'on ' + t : ''}" aria-checked="${x.t === t}"${x.end ? ' disabled' : ''}>${SUB_N[t][0]} ${SUB_N[t][1]}</button>`).join('')}</span>`}
      <span class="sbsh">${x.end ? `<small class="sbendst">⛔ انتهى اشتراكه ${fmtD(x.end)}${x.eb === 'auto' ? ' (تلقائي)' : ''}</small>` : ''}${x.end ? '' : (() => { const L = subLeft(x.until);
        return `<span class="sbdt ${L.c}"><span>📅 ينتهي <b>${x.until ? admDay(x.until) : '—'}</b> · ${L.t}</span><span class="sbdtb"><button type="button" class="lnk" data-add title="يمدّد الاشتراك شهر من موعد نهايته (أو من اليوم لو خلص)">＋ شهر</button><button type="button" class="lnk" data-dates>تعديل</button></span></span>
          <span class="sbpk" role="radiogroup" aria-label="باقة ${esc(nm(x))}"><span class="sbpk-l" aria-hidden="true">📦</span>${[['train', 'التدريب'], ['full', 'التأسيس والتدريب']].map(([k, t]) => `<button type="button" role="radio" data-pk="${k}" class="${(x.plan === 'train' ? 'train' : 'full') === k ? 'on' : ''}" aria-checked="${(x.plan === 'train' ? 'train' : 'full') === k}" title="${k === 'train' ? 'بدون دروس التأسيس واختباراتها ومذكرتي التأسيس' : 'كل المحتوى'}">${t}</button>`).join('')}${x.fu ? `<small>اشترى «التدريب»، والتأسيس مفتوح له لين ${admDay(x.fu)}</small>` : !x.pkg ? '<small>مشترك من قبل الباقات: كل المحتوى</small>' : ''}</span>`; })()}</span>
      <span class="sbend">${x.end ? '<button type="button" class="btn sm ghost" data-restore>↩️ إرجاع الاشتراك</button><button type="button" class="btn sm gone" data-gone title="احذفه من القوائم">🗑 حذف</button>' : '<button type="button" class="btn sm ghost dang" data-end>⛔ إنهاء الاشتراك</button>'}</span></div>`;
    const lifeLine = !LF ? '' : `<div class="rgsync${LF.on ? '' : ' warn'} sblife"><span>${LF.on ? `⏰ الإنهاء التلقائي شغّال: اللي تخلص مدته وما يجدّد ينتهي اشتراكه بعد ${LF.grace ? arDays(LF.grace) : 'نهاية المدة على طول'} (${LF.types.map(t => SUB_N[t] ? SUB_N[t][1] : t).join('، ')}).` : '⏰ الإنهاء التلقائي مطفي: اللي تخلص مدته يبقى مشترك لين تنهيه أنت.'}${LF.remind ? ` الطالب يتذكّر بالتجديد قبل النهاية بـ${arDays(LF.remind)}.` : ''}</span><a class="lnk" href="#admin-settings">⚙️ غيّر الإعداد</a></div>`;
    W.innerHTML = `<div class="stf subs">
      <div class="sbtiles n${5 + (n.end ? 1 : 0)}">${tile('pay', '💳', n.pay, 'دفع من الموقع')}${tile('bank', '🏦', n.bank, 'تحويل بنكي')}${tile('free', '🎁', n.free, 'اشتراك مجاني')}${tile('yt', '▶️', n.yt, 'عضوية يوتيوب (قديم)')}${tile('over', '⏰', n.over, 'خلصت مدتهم')}${n.end ? tile('end', '⛔', n.end, 'اشتراك منتهي') : ''}</div>
      ${lifeLine}
      ${B && B.n ? `<div class="rgsync warn sbundo"><span>⛔ أنهيت كل الاشتراكات ${fmtD(B.at)}، واللي باقي اشتراكهم منتهي منها ${nStu(B.n)}.</span><button type="button" class="lnk" id="sbundo">↩️ تراجع وأرجعهم</button></div>` : ''}
      <div class="abar"><input id="sbq" type="search" placeholder="ابحث بالاسم أو الإيميل أو اليوزر…" value="${esc(ADM.sq)}">${f !== 'all' ? `<button type="button" class="btn sm ghost" id="sball">عرض الكل (${all.length})</button>` : ''}</div>
      <div class="slist">${list.length ? list.map(row).join('') : `<div class="sempty">${q ? 'لا نتائج' : 'ما فيه طلاب هنا'}</div>`}</div>
      <p class="mut sbnote">اللي يدفع من الموقع يطلع «دفع إلكتروني» لحاله وبالباقة اللي دفعها. واللي تضيفه من «➕ إضافة يدوية» يطلع بالنوع والباقة اللي تختارهم هناك. كل المشتركين يشوفون مقاطع الشرح داخل الموقع. 📦 باقة «التدريب» بدون التأسيس (دروس التأسيس واختباراتها ومذكرتي التأسيس)، و«التأسيس والتدريب» تفتح كل شي.</p>
      <section class="sbdz" aria-labelledby="sbdzh"><div class="sbdzt"><h3 id="sbdzh">⛔ إنهاء كل الاشتراكات</h3><p>ينهي اشتراك كل الطلاب دفعة وحدة: يطلعون من الموقع فوراً، ولو دخلوا مرة ثانية يدخلون بالحساب المجاني. أنت والمشرفين ما تتأثرون، وتقدر تتراجع بعدها.</p></div>
        <button type="button" class="btn sm danger" id="sbendall"${all.some(on) ? '' : ' disabled'}>⛔ إنهاء كل الاشتراكات</button></section></div>`;
    W.querySelectorAll('[data-sf]').forEach(b => b.onclick = () => { ADM.sf = ADM.sf === b.dataset.sf ? 'all' : b.dataset.sf; paintSubs(); });
    const ab = $('#sball'); if (ab) ab.onclick = () => { ADM.sf = 'all'; paintSubs(); };
    $('#sbq').oninput = e => { ADM.sq = e.target.value; const pos = e.target.selectionStart; paintSubs(); const i = $('#sbq'); i.focus(); i.setSelectionRange(pos, pos); };
    const save = async (x, patch, undo, msg) => { Object.assign(x, patch); paintSubs();
      try { await admCall(Object.assign({ op: 'adm_sub_set', email: x.email }, patch)); toast(msg); } catch (e) { Object.assign(x, undo); paintSubs(); toast('ما انحفظ: ' + e.message); } };
    W.querySelectorAll('.sbrow').forEach(r => { const x = all.find(y => y.email === r.dataset.e); if (!x) return;
      r.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { const t = b.dataset.t; if (t === x.t || x.end) return; save(x, { t }, { t: x.t }, `${nm(x)}: ${SUB_N[t][0]} ${SUB_N[t][1]} ✓`); });
      r.querySelectorAll('[data-pk]').forEach(b => b.onclick = async () => { const k = b.dataset.pk, cur = x.plan === 'train' ? 'train' : 'full'; if (k === cur && x.pkg && !x.fu) return;   // 📦 باقة الطالب بيد المالك
        if (k === 'train' && !await QGDlg.confirm(`تحوّل ${nm(x)} لباقة «التدريب»؟\nتنقفل عنه دروس التأسيس واختباراتها ومذكرتا التأسيس من الحين، والباقي يبقى مفتوح.`, { ok: 'حوّله للتدريب' })) return;
        const old = { pkg: x.pkg, plan: x.plan, fu: x.fu }; Object.assign(x, { pkg: k, plan: k, fu: 0 }); paintSubs();
        try { await admCall({ op: 'adm_sub_pkg', email: x.email, pkg: k }); toast(`${nm(x)}: باقة «${k === 'train' ? 'التدريب' : 'التأسيس والتدريب'}» ✓`); ADM.home = null; } catch (e) { Object.assign(x, old); paintSubs(); toast('ما انحفظ: ' + e.message); } });
      const e1 = r.querySelector('[data-end]'); if (e1) e1.onclick = async () => { const at = await subEndOne(x.email, nm(x)); if (at) { x.end = at; x.eb = ''; paintSubs(); } };
      const g1 = r.querySelector('[data-gone]'); if (g1) g1.onclick = async () => { g1.disabled = true; if (await subGoneOne(x.email, nm(x))) { ADM.subs = all.filter(y => y.email !== x.email); ADM.list = null; paintSubs(); } else g1.disabled = false; };
      const r1 = r.querySelector('[data-restore]'); if (r1) r1.onclick = async () => { if (await subRestoreOne(x.email, nm(x))) { x.end = 0; x.eb = ''; if (B) B.n = all.filter(y => y.end && y.eb === B.batch).length; ADM.subs = null; renderSubs(); } };
      const ad = r.querySelector('[data-add]'); if (ad) ad.onclick = async () => { ad.disabled = true; if (await subAddMonth(x, nm(x))) { ADM.list = null; paintSubs(); } else ad.disabled = false; };
      const dt = r.querySelector('[data-dates]'); if (dt) dt.onclick = async () => { if (await subDatesDlg(x, nm(x))) { ADM.list = null; paintSubs(); } }; });
    const ea = $('#sbendall'); if (ea) ea.onclick = async () => {
      const k = all.filter(on).length; if (!k) return;
      const v = await QGDlg.prompt(`إنهاء اشتراك كل الطلاب (${nStu(k)})؟\nيطلعون من الموقع فوراً، ولو دخلوا مرة ثانية يدخلون بالحساب المجاني. أنت والمشرفين ما تتأثرون، وتقدر تتراجع بعدها.\n\nللتأكيد اكتب: إنهاء الكل`, '', { ok: '⛔ إنهاء كل الاشتراكات', danger: true, placeholder: 'إنهاء الكل' });
      if (v === null) return;
      if (v.trim().replace(/\s+/g, ' ') !== 'إنهاء الكل') { toast('ما انتهى أي اشتراك: لازم تكتب «إنهاء الكل» بالضبط.'); return; }
      try { const r = await admCall({ op: 'adm_sub_end_all', confirm: 'all' }); toast(`⛔ انتهى اشتراك ${nStu(r.n)}`); ADM.subs = null; ADM.list = null; ADM.sf = 'all'; renderSubs(); }
      catch (e) { toast('ما انحفظ: ' + e.message); } };
    const ub = $('#sbundo'); if (ub) ub.onclick = async () => {
      if (!await QGDlg.confirm(`ترجع اشتراك ${B.n === 1 ? 'الطالب' : B.n === 2 ? 'الطالبين' : 'الـ' + nStu(B.n)} اللي انتهى اشتراكهم في «إنهاء الكل»؟\nيقدرون يدخلون مشتركين من جديد.`, { ok: '↩️ أرجعهم' })) return;
      try { const r = await admCall({ op: 'adm_sub_restore_all', batch: B.batch }); toast(`↩️ رجع اشتراك ${nStu(r.n)}`); ADM.subs = null; ADM.list = null; renderSubs(); }
      catch (e) { toast('ما انحفظ: ' + e.message); } };
  }
  // ⛔ إنهاء اشتراك طالب / ↩️ إرجاعه (المالك) — من «💳 الاشتراكات» ومن بطاقة الطالب
  const nStu = n => n === 1 ? 'طالب واحد' : n === 2 ? 'طالبين' : n >= 3 && n <= 10 ? n + ' طلاب' : n + ' طالب';
  async function subEndOne(email, name) {
    if (!await QGDlg.confirm(`إنهاء اشتراك ${name}؟\nيطلع من الموقع فوراً، ولو دخل مرة ثانية يدخل بالحساب المجاني. تقدر ترجع اشتراكه بعدين.`, { ok: '⛔ إنهاء الاشتراك', danger: true })) return 0;
    try { const r = await admCall({ op: 'adm_sub_end', email }); toast(`⛔ انتهى اشتراك ${name}`); ADM.list = null; return r.at || Date.now(); } catch (e) { toast('ما انحفظ: ' + e.message); return 0; }
  }
  // 🗑 حذف طالب اشتراكه منتهي من القوائم (بياناته تبقى، ولو اشترك من جديد يرجع يطلع)
  async function subGoneOne(email, name) {
    if (!await QGDlg.confirm(`حذف ${name} من قائمة الطلاب؟\nاشتراكه منتهي، فما يقدر يدخل الدورة. نتائجه وتقريره تبقى محفوظة، ولو اشترك من جديد يرجع يطلع في القائمة.`, { ok: '🗑 حذف', danger: true })) return false;
    try { await admCall({ op: 'adm_sub_gone', email }); toast(`🗑 انحذف ${name} من القائمة`); ADM.subs = null; ADM.members = null; return true; } catch (e) { toast('ما انحذف: ' + e.message); return false; }
  }
  async function subRestoreOne(email, name) {
    try { await admCall({ op: 'adm_sub_restore', email }); toast(`↩️ رجع اشتراك ${name}`); ADM.list = null; return true; } catch (e) { toast('ما انحفظ: ' + e.message); return false; }
  }

  // ---------- 👑 هيكل لوحة الإدارة: قائمة جانبية بمجموعات واضحة (الجوال: شريط يتحرك) + عنوان ووصف لكل صفحة ----------
  // كل الصفحات تمر على admTop(tab). «الرئيسية» (#admin-home) = نظرة المالك: وش يحتاج قراره + أرقام اليوم + آخر اللي صار + صحة النظام + طلاب يحتاجون متابعة
  // «الاشتراكات» انقسمت: القائمة والمواعيد (#admin-subs) · المدفوعات: سلة وتاب (#admin-pay) · المقاطع: الرفع وحسابات المدرسين (#admin-vids)
  // «الإعدادات والسجل» (#admin-settings): انتهاء الاشتراكات تلقائياً والتذكير · تنبيهات المالك على جهازه · النسخ الاحتياطي · سجل الإدارة · أخطاء الموقع
  const ADM_PG = {
    home: ['🏠', 'الرئيسية', 'وش يحتاج قرارك اليوم، وأرقام الموقع في نظرة وحدة.'],
    eng: ['🔤', 'مستويات الإنجليزي', 'مستوى كل طالب في إنجليزي الاختبار: بدأ وين ووصل وين، تغطيته لكلام الأسئلة، وكم يتدرّب في «كلماتي».'],
    students: ['👥', 'الطلاب', 'كل المشتركين: دخولهم ونتائجهم وموعد اشتراكهم. اضغط على أي طالب تفتح بطاقته.'],
    ai: ['🎓', 'المرشد الذكي', 'تشغيل المرشد وحدوده اليومية، وآخر شروحاته وبلاغات الطلاب عليها.'],
    find: ['🔎', 'البحث والبلاغات', 'الأسئلة اللي دوّر عنها الطلاب، واللي بلّغوا إنها مو في الدورة.'],
    free: ['🆓', 'الزوار', 'الحسابات المجانية: من وين جاو، وش جرّبوا، ومين اشترك منهم.'],
    subs: ['💳', 'الاشتراكات', 'نوع اشتراك كل طالب وموعد نهايته: مدّد، عدّل، أو أنهِ الاشتراك.'],
    pay: ['💰', 'المدفوعات', 'الدفع من الموقع عن طريق سلة وتاب: الطلبات وحالتها وإعدادات الدفع.'],
    unpaid: ['🛒', 'ما كمّلوا الدفع', 'اللي بدأوا الاشتراك وما دفعوا: رقمهم ووين وقفوا، وتكلّمهم على واتساب بضغطة.'],
    members: ['➕', 'إضافة يدوية', 'أضف طالب بإيميله مباشرة (مجاني أو تحويل) بدون ما يدفع من الموقع.'],
    regs: ['📝', 'التسجيلات', 'طلبات فورم التسجيل القديم (الشيت): أكّد أو ارفض.'],
    vids: ['🎬', 'المقاطع', 'تعليقات الطلاب تحت المقاطع، ورفع مقاطع الشرح والتأسيس للموقع، وربط حسابات المدرسين عشان يرفعون مقاطعهم ويردون.'],
    studio: ['📱', 'استوديو تيك توك', 'بطاقات الأسئلة جاهزة للتصوير، مع القلم والترجمة.'],
    explain: ['📚', 'الشروحات', 'شرح مذكرتي التدريب وتأسيس اللفظي، وعرض تأسيس الكمي: كل الدروس والأسئلة، والسكربت سطر بسطر، وتكتب ملاحظتك على أي سطر.', 'شرح مذكرتي التدريب وتأسيس اللفظي، وعرض تأسيس الكمي: تقرأ كل درس سطر بسطر، وتشغّله كعرض.'],   // [3] = وصف الصفحة للمشرف
    staff: ['🛡', 'الفريق', 'المشرفين وصلاحياتهم.'],
    settings: ['⚙️', 'الإعدادات والسجل', 'انتهاء الاشتراكات، تنبيهاتك، النسخ الاحتياطي، وسجل كل اللي صار في اللوحة.'],
  };
  const ADM_NAV = [['نظرة عامة', ['home']], ['الطلاب', ['students', 'eng', 'ai', 'find', 'free']], ['الاشتراكات', ['subs', 'pay', 'unpaid', 'members', 'regs']], ['المحتوى', ['vids', 'studio', 'explain']], ['النظام', ['staff', 'settings']]];
  const ADM_HREF = { home: '#admin-home', students: '#admin', eng: '#admin-eng', ai: '#admin-ai', find: '#admin-find', free: '#admin-free', subs: '#admin-subs', pay: '#admin-pay', unpaid: '#admin-unpaid', members: '#admin-members', regs: '#admin-regs', vids: '#admin-vids', studio: '#studio', explain: '#admin-explain', staff: '#admin-staff', settings: '#admin-settings' };
  const ADM_ALL = { students: 1, staff: 1, studio: 1, explain: 1 };   // يشوفها كل مشرف (الشروحات: قراءة بس، v134) · الباقي للمالك بس
  function admTop(tab) {
    const OW = isOwner(), pg = ADM_PG[tab] || ADM_PG.students, H = ADM.home;
    const wait = H ? H.need.filter(x => x.k === 'salla_wait' || x.k === 'bank').reduce((a, x) => a + x.n, 0) : 0, unp = H ? H.need.filter(x => x.k === 'unpaid').reduce((a, x) => a + x.n, 0) : 0;
    const cmn = CMR.o === 1 && CMR.d[1] ? CMR.d[1].wait : H ? H.need.filter(x => x.k === 'cm').reduce((a, x) => a + x.n, 0) : 0;   // 💬 تعليقات تنتظر رد
    const badge = k => k === 'students' && ADM.list ? `<small>${ADM.list.length}</small>` : k === 'members' && ADM.members ? `<small>${ADM.members.length}</small>` : k === 'free' && ADM.free ? `<small>${ADM.free.total}</small>`
      : k === 'ai' && ADM.ai && ADM.ai.flagged ? `<small class="red">${ADM.ai.flagged}</small>` : k === 'staff' && ADM.staff ? `<small>${ADM.staff.owners.length + ADM.staff.staff.length}</small>` : k === 'pay' && wait ? `<small class="red" title="طلبات تنتظرك">${wait}</small>` : k === 'unpaid' && unp ? `<small class="red" title="ما تواصلت معهم">${unp}</small>` : k === 'vids' && cmn ? `<small class="red" title="تعليقات طلاب تنتظر رد">${cmn}</small>` : '';
    const item = k => k === 'regs' ? `<a href="#admin-regs" class="${tab === 'regs' ? 'on' : ''}"${tab === 'regs' ? ' aria-current="page"' : ''}>${regTabLabel()}</a>`
      : `<a href="${ADM_HREF[k]}" class="${tab === k ? 'on' : ''}"${tab === k ? ' aria-current="page"' : ''}><span class="i" aria-hidden="true">${ADM_PG[k][0]}</span> <span class="l">${ADM_PG[k][1]}</span>${badge(k) ? ' ' + badge(k) : ''}</a>`;
    const nav = ADM_NAV.map(([g, ks]) => { const L = ks.filter(k => OW || ADM_ALL[k]); return L.length ? `<div class="an-g"><span class="an-h">${g}</span>${L.map(item).join('')}</div>` : ''; }).join('');
    return topbar(`<span class="ttl">👑 لوحة الإدارة</span><span class="sp"></span><button class="ib" id="admref" title="تحديث" aria-label="تحديث">⟳</button>`, `<a class="ib" href="#" title="الرئيسية">→</a>`) +
      `<div class="adm-shell"><nav class="adm-nav atabs" aria-label="أقسام لوحة الإدارة">${nav}${ADM.role ? `<span class="myrole">صلاحيتك: <b>${ROLE_T[ADM.role] || ADM.role}</b></span>` : ''}</nav>
        <main class="adm-main" id="admw"><header class="adm-hd"><h1><span aria-hidden="true">${pg[0]}</span> ${pg[1]}</h1><p>${!OW && pg[3] ? pg[3] : pg[2]}</p></header><div id="adm"><div class="center"><div class="spin" style="margin:0 auto"></div></div></div></main></div>`;
  }
  // صناديق سلة وتاب ورفع المقاطع ترسم صفحتها الحالية بعد كل إجراء
  const admRepaint = () => { const h = location.hash; if (h === '#admin-pay') paintPay(); else if (h === '#admin-unpaid') paintUnpaid(); else if (h === '#admin-vids') paintVids(); else if (h === '#admin-subs') paintSubs(); else if (h === '#my-vids') paintMyVids(); };
  const admReload = () => { const h = location.hash; if (h === '#admin-pay') renderPay(); else if (h === '#admin-vids') renderVids(); else if (h === '#admin-subs') renderSubs(); };
  const waPhone = p => { p = String(p || '').replace(/\D/g, ''); return p.startsWith('966') ? p : /^05\d{8}$/.test(p) ? '966' + p.slice(1) : /^5\d{8}$/.test(p) ? '966' + p : p; };
  const sar = n => (Math.round(n) || 0).toLocaleString('en-US');
  const vidKeyName = k => { const m = /^([a-z]+):(\d+)$/.exec(k) || []; return m[1] === 'q' ? 'القسم ' + m[2] : m[1] === 'v' ? (+m[2] === 15 ? 'الأسئلة الجديدة' : 'النموذج ' + m[2]) : k; };

  // ---------- 🏠 الرئيسية (المالك) ----------
  const OH_NEED = {
    unpaid: x => ['🛒', `${x.n === 1 ? 'واحد ما كمّل الدفع وعندك رقمه' : x.n === 2 ? 'اثنين ما كمّلوا الدفع وعندك رقمهم' : x.n + ' ما كمّلوا الدفع وعندك رقمهم'}`, 'وقفوا عند الدفع وما تواصلت معهم: ' + (x.names || []).join('، ') + '. كلّمهم على واتساب بضغطة.', '#admin-unpaid', 'كلّمهم', 'hi'],
    salla_wait: x => ['🛍', x.n === 1 ? 'طلب مدفوع في سلة وما تفعّل' : `${x.n} طلبات مدفوعة في سلة وما تفعّلت`, 'الطالب دفع وما رجع للموقع. اربط الطلب بإيميله وينفتح اشتراكه.', '#admin-pay', 'افتح المدفوعات', 'hi'],
    bank: x => ['🏦', x.n === 1 ? 'تحويل بنكي ينتظر تأكيدك' : `${x.n} تحويلات بنكية تنتظر تأكيدك`, 'لما يوصلك المبلغ، حوّل الطلب في سلة إلى «قيد التنفيذ» ويتفعّل الاشتراك لحاله.', '#admin-pay', 'افتح المدفوعات', 'hi'],
    over: x => ['⏰', `${nStu(x.n)} خلصت مدة اشتراكهم`, x.auto ? 'الإنهاء التلقائي شغّال: اللي ما يجدّد ينتهي اشتراكه بعد المهلة.' : 'مدّد لهم شهر أو أنهِ اشتراكهم. وتقدر تشغّل الإنهاء التلقائي من الإعدادات.', '#admin-subs', 'راجعهم', 'mid'],
    soon: x => ['⏳', `${x.n === 1 ? 'اشتراك واحد ينتهي' : x.n === 2 ? 'اشتراكين ينتهون' : x.n + ' اشتراكات تنتهي'} خلال 3 أيام`, 'يطلع لهم تذكير بالتجديد في الموقع.', '#admin-subs', 'شوفهم', 'low'],
    rep: x => ['🚩', `${x.n === 1 ? 'بلاغ واحد' : x.n === 2 ? 'بلاغين' : x.n + ' بلاغات'} من الطلاب على أسئلة`, 'أسئلة قالوا إنها مو في الدورة أو نتيجة البحث غلط (آخر 7 أيام).', '#admin-find', 'افتح البلاغات', 'mid'],
    aicap: x => x.stopped ? ['⛔', 'المرشد متوقف لليوم: وصل حد الاستهلاك', `استهلك ${Math.round(x.nr).toLocaleString('en')} من ${Math.round(x.cap).toLocaleString('en')} وحدة، فوقف لحاله عشان ما ينحسب عليك شي. يرجع الساعة 3:00 الفجر.`, '#admin-ai', 'شوف الاستهلاك']
      : ['🧮', `المرشد استهلك ${x.pct}% من حد اليوم`, 'لو وصل الحد يوقف لحاله لين الساعة 3:00 الفجر، وما ينحسب عليك شي زيادة.', '#admin-ai', 'شوف الاستهلاك'],
    aibug: x => ['🛠', `${x.n === 1 ? 'بلاغ واحد وصل' : x.n === 2 ? 'بلاغين وصلوا' : x.n + ' بلاغات وصلت'} للمرشد عن مشكلة في الموقع`, 'طالب كتب للمرشد إن شي ما اشتغل معه. اقرأ وش كتب وكلّمه لو يحتاج.', '#admin-ai', 'شوفها', 'hi'],
    flag: x => ['🤖', `${x.n === 1 ? 'شرح واحد' : x.n === 2 ? 'شرحين' : x.n + ' شروحات'} من المرشد بلّغ عنها الطلاب`, 'راجع الشرح وشوف وين الغلط.', '#admin-ai', 'راجعها', 'mid'],
    regs: x => ['📝', `${x.n === 1 ? 'طلب تسجيل ينتظر' : x.n === 2 ? 'طلبين تسجيل ينتظرون' : x.n + ' طلبات تسجيل تنتظر'} قرارك`, 'من فورم التسجيل القديم (الشيت).', '#admin-regs', 'افتح التسجيلات', 'mid'],
    err: x => ['🐞', `${x.n === 1 ? 'خطأ واحد' : x.n === 2 ? 'خطأين' : x.n + ' أخطاء'} في الموقع آخر 24 ساعة`, 'أخطاء صارت عند الطلاب وانسجلت لحالها.', '#admin-settings', 'شوف السجل', 'low'],
    cm: x => ['💬', x.n === 1 ? 'تعليق واحد من طالب ينتظر رد' : x.n === 2 ? 'تعليقين من الطلاب ينتظرون رد' : x.n <= 10 ? x.n + ' تعليقات من الطلاب تنتظر رد' : x.n + ' تعليق من الطلاب ينتظر رد', 'أسئلة كتبها الطلاب تحت المقاطع وما رد عليها المدرس ولا الفريق للحين' + (x.old ? ` (أقدمها ${fmtD(x.old)})` : '') + '.', '#admin-vids', 'شوفها', 'mid'],
    follow: x => ['👋', `${nStu(x.n)} ما ذاكروا من 4 أيام وأكثر`, 'القائمة تحت: كلّمهم على واتساب، أو افتح تقرير الطالب.', '#oh-follow', 'شوفهم', 'low'],
    vids: x => ['🎬', x.qv ? `${x.qv === 1 ? 'مقطع واحد' : x.qv === 2 ? 'مقطعين' : x.qv + ' مقاطع'} من شرح الأقسام والنماذج ما انرفعت` : `${x.n === 1 ? 'مقطع واحد' : x.n === 2 ? 'مقطعين' : x.n + ' مقطع'} من التأسيس والتدريب ما انرفع`, x.qv ? 'تطلع للطلاب «⏳ قريباً» لين ترتفع: ' + (x.list || []).map(vidKeyName).join('، ') + '.' : 'تطلع للطلاب «⏳ قريباً» لين يرفعها المدرس.', '#admin-vids', x.qv ? 'ارفعها' : 'افتح المقاطع', x.qv ? 'mid' : 'low'],
    backup: x => ['💾', x.at ? 'آخر نسخة احتياطية قديمة' : 'ما فيه نسخة احتياطية للحين', 'النسخ يتم لحاله كل يوم، وتقدر تبدأه الحين من الإعدادات.', '#admin-settings', 'افتح الإعدادات', 'low'],
    gs: x => ['📧', x.err ? 'خطأ في سكربت إيميلات سلة' : 'سكربت إيميلات سلة واقف', (x.err ? x.err + ' — ' : `آخر فحص ${fmtD(x.at)}. `) + 'الدفع من سلة ما يتفعّل لحاله لين يرجع: افتح script.google.com بحساب سلة وشوف «Executions».', '#admin-pay', 'افتح المدفوعات', 'hi'],
    payoff: () => ['💳', 'الدفع من الموقع مقفل على الزوار', 'الزائر ما يشوف زر الدفع ويراسلك على واتساب. افتحه من المدفوعات لما تجهز.', '#admin-pay', 'افتح المدفوعات', 'hi'],
  };
  const EV_T = { paid: ['💰', 'اشتراك جديد'], renew: ['🔁', 'تجديد اشتراك'], auto_end: ['⛔', 'انتهى تلقائياً'], bank_wait: ['🏦', 'تحويل بنكي ينتظر'], stuck: ['⚠️', 'طلب مدفوع ما تفعّل'], gs_down: ['📧', 'سكربت إيميلات سلة واقف'], digest: ['🌙', 'ملخص اليوم'], backup: ['💾', 'نسخة احتياطية'], ai_warn: ['🧮', 'المرشد قرّب يوصل حدّه'], ai_stop: ['⛔', 'المرشد توقّف لليوم'], aband: ['🛒', 'ترك الدفع في سلة'], pf_phone: ['📱', 'زائر يبينا نكلّمه واتساب'], pf_mail: ['📧', 'وصله إيميل «وش وقّفك؟»'], ref: ['🎁', 'اشتراك بدعوة صديق'],
    adm_ban: ['⛔', 'حظر طالب'], adm_unban: ['✅', 'فك الحظر'], adm_kick: ['🚪', 'طرد من الجلسة'], adm_sub_end: ['⛔', 'إنهاء اشتراك'], adm_sub_restore: ['↩️', 'إرجاع اشتراك'], adm_sub_gone: ['🗑', 'حذف من القائمة'], adm_sub_end_all: ['⛔', 'إنهاء كل الاشتراكات'], adm_sub_restore_all: ['↩️', 'تراجع عن إنهاء الكل'],
    adm_sub_set: ['💳', 'تغيير نوع الاشتراك'], adm_sub_pkg: ['📦', 'تغيير باقة طالب'], adm_sub_dates: ['📅', 'تعديل موعد الاشتراك'], adm_members_add: ['➕', 'إضافة مشتركين'], adm_members_remove: ['➖', 'حذف مشترك'], adm_staff_add: ['🛡', 'إضافة مشرف'], adm_staff_remove: ['🛡', 'حذف مشرف'], adm_staff_teach: ['👨‍🏫', 'ربط حساب مدرس'],
    adm_cm_del: ['🗑', 'حذف تعليق تحت مقطع'], adm_reg_act: ['📝', 'قرار على تسجيل'], adm_salla_set: ['🛍', 'إعدادات سلة'], adm_salla_link: ['🔗', 'ربط طلب سلة'], adm_salla_hide: ['🙈', 'إخفاء طلب'], adm_pay_open: ['💳', 'الدفع للزوار'], adm_ai_set: ['🤖', 'إعدادات المرشد'], adm_reset_exam: ['🧪', 'تصفير اختبار محاكي'], adm_reset_results: ['🧹', 'تصفير نتائج'],
    adm_profile: ['👤', 'تعديل ملف طالب'], adm_cfg_set: ['⚙️', 'تغيير الإعدادات'], adm_backup_now: ['💾', 'نسخ احتياطي يدوي'], adm_err_clear: ['🧹', 'مسح سجل الأخطاء'], adm_pf_set: ['📧', 'إيميل «وش وقّفك؟» التلقائي'], adm_pf_wa: ['💬', 'تواصل على واتساب'], adm_pf_hide: ['🙈', 'إخفاء من «ما كمّلوا الدفع»'], adm_ref_set: ['🎁', 'إعدادات «ادعُ صديقك»'], adm_tg_setup: ['🤖', 'ربط بوت تيليقرام'] };
  const evRow = e => { const T = EV_T[e.kind] || ['•', e.kind], sys = !/^adm_/.test(e.kind), who = String(e.who || '');
    const sub = [sys ? '' : who && who.indexOf('@') > 0 ? 'بواسطة ' + who.split('@')[0] : '', e.target, e.note].filter(Boolean).map(esc).join(' · ');
    return `<li class="ev${sys ? ' sys' : ''}"><span class="evi" aria-hidden="true">${T[0]}</span><span class="evx"><b>${T[1]}${sys && who.indexOf('@') > 0 ? ` <small class="ltr">${esc(who)}</small>` : ''}</b><small>${sub || '—'}</small></span>${e.amt ? `<span class="evamt"><bdi>${sar(e.amt)}</bdi> ريال</span>` : ''}<time>${fmtD(e.at)}</time></li>`; };
  async function renderAdmHome() {
    document.title = 'لوحة الإدارة | Q-Guide';
    const top = () => { app.innerHTML = admTop('home'); bindCtl(); $('#admref').onclick = () => { ADM.home = null; renderAdmHome(); }; };
    top();
    try { await admLoadStaff(); if (!isOwner()) { location.replace('#admin'); return; }
      if (!ADM.home || Date.now() - (ADM.homeAt || 0) > 60000) { ADM.home = await admCall({ op: 'adm_home' }); ADM.homeAt = Date.now(); } }
    catch (e) { const a = $('#adm'); if (a) a.innerHTML = `<div class="sum">تعذّر التحميل: ${esc(e.message)}</div>`; return; }
    if (location.hash !== '#admin-home') return;
    top(); paintAdmHome();
  }
  function paintAdmHome() {
    const W = $('#adm'), H = ADM.home; if (!W || !H) return;
    const K = H.kpi, S = H.series, HL = H.health, t = H.t || Date.now();
    const order = { hi: 0, mid: 1, low: 2 }, need = H.need.map(x => OH_NEED[x.k] ? Object.assign({ k: x.k }, { v: OH_NEED[x.k](x) }) : null).filter(Boolean).sort((a, b) => order[a.v[5]] - order[b.v[5]]);
    const needHtml = need.length ? need.map(x => `<li class="ohn ${x.v[5]}" data-k="${x.k}"><span class="ohni" aria-hidden="true">${x.v[0]}</span><span class="ohnx"><b>${x.v[1]}</b><small>${esc(x.v[2])}</small></span><a class="btn sm${x.v[5] === 'hi' ? '' : ' ghost'}" href="${x.v[3]}" data-need="${x.k}">${x.v[4]}</a></li>`).join('')
      : '<li class="ohn none"><span class="ohni" aria-hidden="true">✓</span><span class="ohnx"><b>ما فيه شي ينتظرك</b><small>كل الطلبات مفعّلة، وما فيه بلاغات ولا أخطاء.</small></span></li>';
    const by = K.by || {}, tile = (ic, b, t1, s, href, cls) => `<a class="oht${cls ? ' ' + cls : ''}" href="${href}"><span class="ohti" aria-hidden="true">${ic}</span><b>${b}</b><span class="ohtt">${t1}</span><small>${s}</small></a>`;
    const tiles = tile('👥', K.subs, 'مشترك الحين', `💳 ${by.pay || 0} · 🏦 ${by.bank || 0} · 🎁 ${by.free || 0} · ▶️ ${by.yt || 0}${K.pk ? `<br>📦 تدريب ${K.pk.train || 0} · تأسيس وتدريب ${K.pk.full || 0}` : ''}`, '#admin-subs')
      + tile('💰', `<bdi>${sar(K.rev_m.a)}</bdi>`, 'ريال هالشهر', `${K.rev_m.n === 1 ? 'اشتراك واحد' : K.rev_m.n === 2 ? 'اشتراكين' : K.rev_m.n + ' اشتراك'} مدفوع${K.rev_d.a ? ` · اليوم <bdi>${sar(K.rev_d.a)}</bdi>` : ''}`, '#admin-pay', 'gold')
      + tile('🆕', K.new7, 'اشتركوا آخر 7 أيام', K.soon ? `${K.soon} ينتهي اشتراكهم قريب` : 'ما فيه اشتراك ينتهي قريب', '#admin-subs')
      + tile('🔥', K.active, 'طالب نشط اليوم', K.active_free ? `ومعهم ${K.active_free === 1 ? 'زائر واحد' : K.active_free + ' زوار'}` : `من ${K.subs} مشترك`, '#admin')
      + tile('✍️', sar(K.q), 'سؤال انحل اليوم', K.sets ? `${K.sets === 1 ? 'قسم واحد خلص' : K.sets === 2 ? 'قسمين خلصوا' : K.sets + ' أقسام ونماذج خلصت'}` : 'في الأقسام والنماذج', '#admin')
      + tile('🎓', K.ai, 'رسالة للمرشد اليوم', K.ai_u ? `من ${K.ai_u === 1 ? 'طالب واحد' : K.ai_u + ' طلاب'}` : 'ما أحد سأله اليوم', '#admin-ai')
      + tile('🎬', K.vids, 'مشاهدة مقطع اليوم', `<bdi>${HL.vids}/${HL.vids_total}</bdi> مقطع مرفوع`, '#admin-vids')
      + tile('🆓', K.free.n, 'زائر مجاني', `${K.free.d ? `+${K.free.d} اليوم · ` : ''}${K.free.c30 ? `${K.free.c30} اشتركوا آخر 30 يوم` : `+${K.free.w} آخر 7 أيام`}`, '#admin-free');
    // 📈 14 يوم: الطلاب اللي حلّوا كل يوم · الدخل كل يوم
    const dn = i => new Date(S.days[i]).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'short', timeZone: 'Asia/Riyadh' });
    const chart = (arr, unit, cls, alt) => { const mx = Math.max(1, ...arr), sum = arr.reduce((a, b) => a + b, 0);
      return `<div class="ohbars ${cls}" role="img" aria-label="${alt}">${arr.map((v, i) => `<i class="${i === arr.length - 1 ? 't' : ''}${v ? '' : ' z'}" style="height:${Math.max(v ? 6 : 2, Math.round(v * 100 / mx))}%" title="${dn(i)}: ${sar(v)} ${unit}"></i>`).join('')}</div><div class="ohax"><span>${dn(0)}</span><span>${sum ? 'أعلى يوم ' + sar(mx) + ' ' + unit : 'ما فيه بيانات'}</span><span>اليوم</span></div>`; };
    const dot = (ok, t1, v) => `<li class="${ok === 2 ? 'warn' : ok ? 'ok' : 'off'}"><span class="hd" aria-hidden="true"></span><span>${t1}</span><b>${v}</b></li>`;
    const bk = HL.backup, L = HL.life || {};
    const health = dot(1, 'إصدار الخادم', `<bdi>${esc(HL.v || '—')}</bdi>`)
      + dot(HL.salla_url ? (HL.salla_open ? 1 : 2) : 0, 'سلة للزوار', !HL.salla_url ? 'ما انحط رابط المنتج' : HL.salla_open ? 'مفتوحة' : 'للمختبرين بس')
      + dot(HL.salla_mail ? (t - HL.salla_mail < 7 * 864e5 ? 1 : 2) : 0, 'إيميلات سلة', HL.salla_mail ? 'آخر واحد ' + fmtD(HL.salla_mail) : 'ما وصل شي')
      + (HL.gs ? dot(gsOk(HL.gs) ? 1 : 2, 'سكربت إيميلات سلة', HL.gs.err ? 'خطأ: ' + esc(HL.gs.err) : gsOk(HL.gs) ? 'شغّال · آخر فحص ' + fmtD(HL.gs.at) : 'واقف · آخر فحص ' + fmtD(HL.gs.at)) : '')
      + dot(HL.salla_link ? 1 : 0, 'رابط دفع خاص بكل طالب', HL.salla_link ? 'شغّال' : 'مطفي')
      + dot(HL.tap ? (HL.tap === 'live' && HL.tap_open ? 1 : 2) : 0, 'تاب (الدفع المباشر)', !HL.tap ? 'بدون مفتاح' : HL.tap === 'test' ? 'وضع التجربة' : HL.tap_open ? 'شغّال للكل' : 'للمختبرين بس')
      + dot(HL.ai && HL.ai.on && HL.ai.mode !== 'off' ? 1 : 0, 'المرشد الذكي', HL.ai ? (HL.ai.mode === 'off' ? 'مطفي' : HL.ai.mode === 'all' ? 'شغّال للكل' : 'شغّال (' + esc(HL.ai.mode) + ')') : '—')
      + dot(L.on ? 1 : 2, 'الإنهاء التلقائي للاشتراكات', L.on ? `شغّال · مهلة ${arDays(L.grace || 0) || 'بدون'}` : 'مطفي: أنت تقرر')
      + dot(bk && bk.done && t - bk.done < 40 * 3600e3 ? 1 : bk && bk.run ? 2 : HL.r2 ? 2 : 0, 'النسخ الاحتياطي', !HL.r2 ? 'التخزين مو مربوط' : bk && bk.run ? 'قاعد ينسخ…' : bk && bk.done ? 'آخر نسخة ' + fmtD(bk.done) : 'ما فيه نسخة')
      + dot(HL.push_o ? 1 : 2, 'تنبيهاتك', HL.push_o ? (HL.push_o === 1 ? 'جهاز واحد' : HL.push_o + ' أجهزة') : 'مو مفعّلة على أي جهاز')
      + dot(1, 'تنبيهات الطلاب', HL.push_s === 1 ? 'جهاز واحد' : HL.push_s + ' جهاز')
      + dot(HL.cron && t - HL.cron < 2 * 3600e3 ? 1 : 2, 'المهام التلقائية', HL.cron ? 'آخر تشغيل ' + fmtD(HL.cron) : 'ما اشتغلت للحين')
      + dot(HL.sheet && t - HL.sheet < 15 * 60e3 ? 1 : 2, 'مزامنة الشيت (قديم)', HL.sheet ? fmtD(HL.sheet) : '—');
    const msg = n => 'هلا ' + firstName(n) + '، معك Q-Guide. لاحظنا إنك ما دخلت المنصة من كم يوم، عسى المانع خير؟ لو تحتاج أي مساعدة في المذاكرة حنا موجودين.';
    const FL = H.follow || [], fol = (ADM.folAll ? FL : FL.slice(0, 8)).map(x => { const ago = x.last ? rDay(t) - rDay(x.last) : null, ph = waPhone(x.phone), T = SUB_N[x.t] || SUB_N.yt;
      return `<div class="ohf" data-e="${esc(x.email)}">${avatarHtml(x.avatar, x.name, 36)}<span class="ohfx"><b>${esc(x.name)}</b><small>${ago == null ? 'ما ذاكر من يوم اشترك' : 'آخر نشاط قبل ' + arDays(ago)} · ${T[0]} ${T[1]}${x.until ? ' · ينتهي ' + admDay(x.until) : ''}</small></span>
        <span class="ohfa"><a class="btn sm ghost" href="#admin-report/${encodeURIComponent(x.email)}" title="تقرير الطالب">📊 تقريره</a>${ph ? `<a class="btn sm wa" href="https://wa.me/${ph}?text=${encodeURIComponent(msg(x.name))}" target="_blank" rel="noopener" title="افتح محادثته في واتساب (الرسالة جاهزة وأنت ترسلها)">💬 واتساب</a>` : ''}</span></div>`; }).join('');
    W.innerHTML = `<div class="oh">
      <section class="ohneed" aria-labelledby="ohnh"><h2 id="ohnh">يحتاج قرارك${need.length ? ` <small>${need.length}</small>` : ''}</h2><ul>${needHtml}</ul></section>
      <section class="ohtiles" aria-label="أرقام اليوم">${tiles}</section>
      <div class="ohrow">
        <section class="ohcard" aria-labelledby="ohc1"><h2 id="ohc1">📈 الطلاب اللي حلّوا كل يوم <small>آخر 14 يوم</small></h2>${chart(S.solved, 'طالب', 'blue', 'عدد الطلاب اللي حلّوا أسئلة كل يوم')}</section>
        <section class="ohcard" aria-labelledby="ohc2"><h2 id="ohc2">💰 الدخل كل يوم <small>ريال · آخر 14 يوم</small></h2>${chart(S.rev, 'ريال', 'gold', 'الدخل كل يوم بالريال')}</section>
      </div>
      <div class="ohrow">
        <section class="ohcard" aria-labelledby="ohc3"><h2 id="ohc3">🕒 آخر اللي صار</h2>${H.feed && H.feed.length ? `<ul class="evs">${H.feed.slice(0, 12).map(evRow).join('')}</ul><a class="lnk2" href="#admin-settings">السجل كامل ‹</a>` : '<p class="mut ohempty">أول ما يصير اشتراك أو قرار في اللوحة يطلع هنا.</p>'}</section>
        <section class="ohcard" aria-labelledby="ohc4"><h2 id="ohc4">🩺 حالة الموقع</h2><ul class="ohhealth">${health}</ul></section>
      </div>
      <section class="ohcard" id="oh-follow" aria-labelledby="ohc5"><h2 id="ohc5">👋 يحتاجون متابعة${H.follow && H.follow.length ? ` <small>${H.follow.length}</small>` : ''}</h2>
        <p class="mut ohsub">مشتركين ما ذاكروا من 4 أيام وأكثر. المرشد الذكي يستقبلهم برجعة خفيفة لما يدخلون، وأنت تقدر تكلّمهم.</p>
        ${fol ? `<div class="ohfs">${fol}</div>${FL.length > 8 ? `<button type="button" class="lnk" id="ohfall">${ADM.folAll ? 'عرض أقل' : `عرض الكل (${FL.length})`}</button>` : ''}` : '<p class="mut ohempty">كل المشتركين ذاكروا آخر 4 أيام 👏</p>'}</section>
      <p class="mut ohupd">آخر تحديث ${fmtD(ADM.homeAt)} · الأرقام تتحدث كل دقيقة لما تفتح الصفحة.</p></div>`;
    W.querySelectorAll('[data-need="over"]').forEach(a => a.addEventListener('click', () => { ADM.sf = 'over'; }));
    W.querySelectorAll('[data-need="follow"]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); $('#oh-follow').scrollIntoView({ behavior: RM() ? 'auto' : 'smooth', block: 'start' }); }));
    W.querySelectorAll('.ohf').forEach(r => r.onclick = e => { if (!e.target.closest('a')) admStudent(r.dataset.e); });
    const fa = $('#ohfall'); if (fa) fa.onclick = () => { ADM.folAll = !ADM.folAll; const y = scrollY; paintAdmHome(); scrollTo({ top: y }); };
  }

  // ---------- 💰 المدفوعات: سلة + تاب ----------
  async function renderPay() {
    document.title = 'المدفوعات | Q-Guide';
    const top = () => { app.innerHTML = admTop('pay'); bindCtl(); $('#admref').onclick = () => { ADM.pay = null; ADM.salla = null; renderPay(); }; };
    top();
    try { await admLoadStaff(); if (!isOwner()) { location.hash = '#admin'; return; }
      const [py, sl] = await Promise.all([admCall({ op: 'adm_pay' }).catch(() => null), admCall({ op: 'adm_salla' }).catch(() => null)]); ADM.pay = py; ADM.salla = sl; }
    catch (e) { const a = $('#adm'); if (a) a.innerHTML = `<div class="sum">تعذّر التحميل: ${esc(e.message)}</div>`; return; }
    if (location.hash !== '#admin-pay') return;
    top(); paintPay();
  }
  function paintPay() {
    const W = $('#adm'); if (!W) return;
    const SL = ADM.salla, PY = ADM.pay, sOn = SL && SL.ok && (SL.secret || (SL.mail && SL.mail.at)) && SL.url && SL.open, tOn = PY && PY.mode === 'live' && PY.open;
    const how = sOn ? 'الزائر والمشترك يدفعون عن طريق <b>سلة</b> من نافذة الاشتراك.' : tOn ? 'الزائر والمشترك يدفعون عن طريق <b>تاب</b> من نافذة الاشتراك.' : 'الدفع من الموقع <b>مقفل على الزوار</b> الحين: يطلع لهم زر واتساب بس. افتح سلة أو تاب من تحت.';
    W.innerHTML = `<div class="stf subs paypg">
      <div class="rgsync${sOn || tOn ? '' : ' warn'}">${sOn || tOn ? '🟢' : '⏸'} <span>${how} الاشتراك عن طريق يوتيوب توقف.</span></div>
      ${sallaBox(SL) || '<div class="rgsync warn">⚠️ تعذّر قراءة حالة سلة. حدّث الصفحة.</div>'}
      ${payBox(PY) || '<section class="paybox"><div class="pbtop"><h3>💳 الدفع المباشر (تاب)</h3><span class="pbmode off">⏸ بدون مفتاح</span></div><p class="mut pbempty">تاب يخلي الطالب يدفع داخل الموقع بدون ما يسجل في سلة. يشتغل لما تحط مفتاح تاب في Cloudflare وتتفعّل طرق الدفع في حسابك عندهم.</p></section>'}
    </div>`;
    sallaBind(W); payBind(W);
  }
  function payBind(W) {
    const pa = W.querySelector('#pball'); if (pa) pa.onclick = () => { ADM.payAll = !ADM.payAll; admRepaint(); };
    const po = W.querySelector('#pbopen'), pc = W.querySelector('#pbclose'), payOpen = async (open, btn) => {
      if (!await QGDlg.confirm(open ? 'تفتح الدفع الحقيقي لكل الزوار؟\nيطلع لهم زر «💳 ادفع واشترك» في نافذة الاشتراك، واللي يدفع ينفتح له اشتراكه على طول.' : 'توقف الدفع من الموقع للزوار؟\nيبقى لهم زر واتساب بس. اللي دفعوا قبل يبقى اشتراكهم.', open ? { ok: '🚀 افتح الدفع' } : { ok: '⏸ إيقاف', danger: true })) return;
      btn.disabled = true; try { ADM.pay = await admCall({ op: 'adm_pay_open', open: open ? 1 : 0 }); ADM.home = null; toast(open ? '🚀 الدفع صار مفتوح لكل الزوار' : '⏸ وقّفت الدفع للزوار'); admRepaint(); } catch (e) { btn.disabled = false; toast('ما انحفظ: ' + e.message); } };
    if (po) po.onclick = () => payOpen(true, po); if (pc) pc.onclick = () => payOpen(false, pc);
    W.querySelectorAll('.pbrow[data-e]:not(.slrow)').forEach(r => { r.onclick = () => admStudent(r.dataset.e); r.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); admStudent(r.dataset.e); } }; });
  }

  // ---------- 🛒 ما كمّلوا الدفع (#admin-unpaid · op adm_pf): سلة متروكة فيها جواله + زوار ضغطوا «ادفع» وما اشتركوا ----------
  const PF_HOW = { email: 'إيميله في سلة نفس إيميل حسابه', phone: 'جواله نفس جوال حسابه', link: 'سلّته من رابطه الخاص', time: 'ضغط «ادفع» في الموقع قبلها بدقايق' };
  const pfLocal = p => /^9665\d{8}$/.test(p || '') ? '0' + p.slice(3) : '+' + p;
  const pfMsg = x => `هلا ${firstName(x.name || '') || ''} 👋\nمعك دعم Q-Guide (دورة القدرات).\nشفنا إنك بديت ${x.stage === 'renew' ? 'تجديد اشتراكك' : 'الاشتراك'} وما اكتمل الدفع. وش وقّفك؟\nلو صار معك شي في الدفع أو عندك سؤال، رد علينا هنا ونساعدك على طول.`.replace('هلا  👋', 'هلا 👋');
  // ---------- 🔤 v126 «مستويات الإنجليزي» (المالك 19 نوفمبر 2026: «ابيك تعطيني صلاحية اشوف مستويات الطلاب في الانجليزي وجميع التفاصيل الادارية اللي احتاج اعرفها») ----------
  //   op adm_eng (API cf-93) = لكل طالب من بيانات المهارات المتزامنة: adv (مساره: elv الحين، elv0 بدأ فيه، ed أيام «إنجليزي الاختبار»، es بدايته، mins وقته، goal هدفه)
  //   + cov (ملخص «كلماتي» من الموقع: lv مستواه، a التغطية، p الأسبوع اللي قبله، m [المستويات الثلاث %]، nx/np اللي بعده وكم قطع له، k يعرفها، ms أتقنها، n في قائمته،
  //   wt اختبار الأسبوع، pt اختبار تحديد المستوى، last آخر تدريب، lvh ترقياته، d آخر حساب) · كل الأرقام من حساب الطالب نفسه (طالب ما فتح «كلماتي» من نسخة 124 ما له ملخص)
  const ENGF = { f: 'all', q: '', s: 'lv' };
  const engLv = x => (x.cov && x.cov.lv) || (x.adv && x.adv.elv) || '';
  const engLv0 = x => (x.adv && x.adv.elv0) || (x.cov && x.cov.lv0) || (x.adv && x.adv.elv) || '';
  const engLast = x => x.cov && /^\d{4}-\d{2}-\d{2}$/.test(x.cov.last || '') ? new Date(x.cov.last + 'T12:00:00').getTime() : 0;
  const engWkDay = d => WD_EPOCH + (+d || 0) * DAYMS;   // يوم «كلماتي» (أيام من 1 يناير 2026) ← وقت
  const engAgo = t => { if (!t) return '—'; const n = dayDiff(t, Date.now()); return n <= 0 ? 'اليوم' : n === 1 ? 'أمس' : 'من ' + dLabel(n); };
  function engStage(adv) {   // وين هو في مساره
    if (!adv || !adv.elv) return 'ما جهّز مساره';
    const n = Math.max(1, dayDiff(adv.es || Date.now(), Date.now()) + 1);
    return adv.ed > 0 && n <= adv.ed ? `«إنجليزي الاختبار» · اليوم ${n} من ${adv.ed}` : 'خطة القدرات';
  }
  // ---------- 📚 الشروحات (المالك، v129 · العرض v130 · من الـ API ومراجعتك محفوظة v133 · للمشرفين + عرض تأسيس الكمي v134): شرح مذكرتي التدريب وتأسيس اللفظي ----------
  // المحتوى من الـ API الخاص (cf-95: ملفات xa/ في مستودع الـ API، تنقرأ لجلسات المالك والمشرفين بس، بدون مفتاح): adm_xa {f}. كل تعديل يطلع هنا أول ما ينرفع: تحديث الصفحة بس.
  // اعتمادك وملاحظاتك محفوظة في الـ API (جدول xa_rev): adm_xa_rev / adm_xa_rev_set — xa:<درس> اعتماد الدرس · xa:<درس>:n ملاحظة عامة · xa:<درس>:<شريحة>:<سطر> ملاحظة على سطر
  //   Claude يقرا ملاحظاتك ويعدّل ويكتب ردّه (reply، st = done) فيطلع تحت الملاحظة
  // 👥 v134 (طلب المالك 21 نوفمبر 2026: «ابيك تعطي المشرفين صلاحية يشوفون الدروس والشروح»): كل مشرف (كامل ومتابعة، ومنهم المدرسين) يقرا كل درس ويشغّله كعرض —
  //   بدون اعتماد ولا ملاحظات ولا «يحتاج قرارك» ولا السجل ولا الفحوص (الـ API ما يرسل له إلا اعتماد كل درس، ويشيل «يحتاج قرارك» والسجل من الفهرس)
  // 🎓 v134 «تأسيس الكمي» (للمالك والمشرفين): عرض تأسيس الكمي المنشور — dk = وحداته ودروسه · dk-<درس> = سكربته نص · dp = صفحة العرض · dp-<درس> = شرائحه وسكربته
  const XA = { d: null, L: {}, P: {}, pu: null, rv: null, lf: '', K: null, KL: {}, KP: {}, ku: null, view: lsGet('qg_xa_view', { pn: 0, sh: 0 }), qf: { u: '', n: '', y: '', st: '', t: '', lim: 150 } };
  const XA_U = { vf: ['تأسيس اللفظي', '#7c3aed'], vm: ['مذكرة التدريب اللفظي', '#2563eb'], qs: ['مذكرة التدريب الكمي', '#ea580c'] };
  const XA_ST = { none: 'لم يبدأ', wip: 'قيد الكتابة', written: 'ينتظر مراجعتك', sample: 'عيّنة معتمدة', approved: 'معتمد' };
  const XA_STS = { none: 'لم يبدأ', wip: 'قيد الكتابة', written: 'مكتوب', sample: 'عيّنة معتمدة', approved: 'معتمد' };   // نفس الحالات بكلام المشرف
  const XA_TY = { ana: 'تناظر', sen: 'إكمال جمل', err: 'خطأ سياقي', read: 'قطعة', arith: 'حساب', alg: 'جبر', geo: 'هندسة', stat: 'إحصاء' };
  const XA_KN = { title: 'الافتتاح', words: 'الكلمات', rule: 'بطاقة', passage: 'القطعة', ex: 'سؤال', test: 'اختبر نفسك', sum: 'الملخص', end: 'الختام' };
  const XA_TABS = [['', '🏠 الرئيسية'], ['lessons', '📚 الدروس'], ['deck', '🎓 تأسيس الكمي'], ['notes', '📝 ملاحظاتك', 1], ['q', '🔎 الأسئلة'], ['checks', '✅ الفحوص', 1]];   // 1 = للمالك بس
  const XA_LV = { easy: 'سهل', medium: 'متوسط', hard: 'صعب' };
  const XA_DKC = '#0d9488';   // لون «تأسيس الكمي» في «الدروس» و«الرئيسية» (غير ألوان المجموعات الثلاث)
  const xaRaw = async name => (await admCall({ op: 'adm_xa', f: name })).t;
  const xaGet = async name => JSON.parse(await xaRaw(name));
  async function xaRevLoad() { const R = await Promise.all((isOwner() ? ['xa:', 'st:'] : ['xa:']).map(p => admCall({ op: 'adm_xa_rev', p }).then(r => r.rows || []))); XA.rv = {}; [].concat(...R).forEach(x => { XA.rv[x.k] = x; }); return XA.rv; }
  const xaRv = k => (XA.rv && XA.rv[k]) || null;
  async function xaSave(k, body) { const r = await admCall(Object.assign({ op: 'adm_xa_rev_set', k }, body)); if (!XA.rv) XA.rv = {}; if (r.row) XA.rv[k] = r.row; else delete XA.rv[k]; return r.row; }
  const xaSt = p => (xaRv('xa:' + p.id) || {}).st === 'ok' ? 'approved' : p.state;
  const xaOpen = id => Object.values(XA.rv || {}).filter(x => x.st === 'note' && x.k.indexOf('xa:' + id + ':') === 0).length;
  function xaMigrate() {   // ملاحظات v129–v132 كانت في المتصفح بس → للـ API مرة وحدة
    const N = lsGet('qg_xa_notes', null); if (!N) return; const jobs = [];
    Object.keys(N).forEach(id => Object.keys(N[id] || {}).forEach(pos => { const k = 'xa:' + id + ':' + pos; if (N[id][pos] && !xaRv(k)) jobs.push(xaSave(k, { note: N[id][pos] })); }));
    Promise.all(jobs).then(() => lsDel('qg_xa_notes'), () => {});
  }
  // ▶ تشغيل الدرس كعرض: صفحة العرض (xp = محرك عرض الكمي + قائمة الدروس) وبيانات كل درس (xp-<الدرس>) من الـ API. تنفتح فوق الصفحة في إطار من رابط Blob
  //   (نفس أصل الموقع)، والمحرك يطلب بيانات الدرس من window.__xaDeck بدل ملفات d/ و n/
  //   dk = درس من عرض تأسيس الكمي: صفحته dp وبيانات دروسه dp-<الدرس> (id فاضي = صفحة البداية فيها كل الدروس)
  function xaStop() { const p = $('.xa-play'); if (p) p.remove(); document.documentElement.classList.remove('xa-noscroll'); }
  window.addEventListener('hashchange', xaStop);
  async function xaPlay(id, go, dk) {
    xaStop();
    const p = dk ? null : xaPlan(id), K = dk && id && XA.K ? XA.K.lessons.find(l => l.id === id) : null, ov = document.createElement('div'); ov.className = 'xa-play'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'عرض الدرس');
    ov.innerHTML = `<div class="xa-pbar"><button type="button" class="xa-px">✕ إغلاق العرض</button><b>${esc(dk ? (K ? xaDkTitle(K) : 'عرض تأسيس الكمي') : p ? xaTitle(p) : '')}</b><span>اضغط مسافة للسطر الجاي</span></div><div class="xa-pwait"><div class="spin"></div><p>نجهّز العرض…</p></div>`;
    document.body.appendChild(ov); document.documentElement.classList.add('xa-noscroll'); $('.xa-px', ov).onclick = xaStop;
    const C = dk ? XA.KP : XA.P, pre = dk ? 'dp-' : 'xp-';
    try {
      if (dk) { if (!XA.ku) XA.ku = URL.createObjectURL(new Blob([await xaRaw('dp')], { type: 'text/html;charset=utf-8' })); }
      else if (!XA.pu) XA.pu = URL.createObjectURL(new Blob([await xaRaw('xp')], { type: 'text/html;charset=utf-8' }));
      window.__xaDeck = lid => C[lid] || (C[lid] = xaGet(pre + lid).catch(e => { delete C[lid]; throw e; }));
      if (id) await window.__xaDeck(id);
    } catch (e) { xaStop(); toast('تعذّر فتح العرض: ' + e.message); return; }
    if (!ov.isConnected) return;
    const fr = document.createElement('iframe'); fr.title = 'عرض الدرس'; fr.setAttribute('allow', 'fullscreen'); fr.src = (dk ? XA.ku : XA.pu) + (go || (id ? '#' + id + '-1' : ''));
    fr.onload = () => { try { fr.contentWindow.focus(); } catch (e) {} };
    $('.xa-pwait', ov).replaceWith(fr);
  }
  const xaN = x => Number(x || 0).toLocaleString('en-US');
  const xaBar = (a, b, c) => `<div class="xa-bar" style="--c:${c}"><i class="${a ? '' : 'z'}" style="width:${(b ? 100 * a / b : 0).toFixed(2)}%"></i></div>`;
  const xaChip = st => `<span class="xa-chip xa-st-${st}">${(isOwner() ? XA_ST : XA_STS)[st] || st}</span>`;
  const xaPlan = id => XA.d.plan.find(p => p.id === id);
  const xaTitle = p => { const r = XA.d.rel[p.id]; return p.u === 'vf' ? 'الدرس ' + p.n + ' · ' + p.ar : p.ar + (p.nm ? ' · ' + p.nm : r && r.ar ? ' · ' + r.ar : ''); };
  const xaLesson = async id => XA.L[id] || (XA.L[id] = await xaGet('xa-' + id));
  // 🎓 عرض تأسيس الكمي: الفهرس (وحداته ودروسه) وسكربت كل درس، من الـ API
  const xaDkIdx = async () => XA.K || (XA.K = await xaGet('dk'));
  const xaDkLesson = async id => XA.KL[id] || (XA.KL[id] = await xaGet('dk-' + id));
  const xaDkTitle = K => (K.kind === 'Skill' ? 'المهارة ' : 'الدرس ') + K.n + ' · ' + K.ar;
  const xaDkEn = K => K.kind + ' ' + K.n + ' · ' + K.en;
  const xaPl = (n, few, many) => xaN(n) + ' ' + (n >= 3 && n <= 10 ? few : many);   // 3–10 جمع، والباقي مفرد (5 دروس · 15 درس)
  const xaDkTx = x => typeof x === 'string' ? x : x && x.t ? x.t : x && x.w ? x.w.map(w => w[0] + ': ' + w[1]).join(' · ') : '';
  async function renderExplain(sub) {
    document.title = 'الشروحات | Q-Guide';
    const here = () => location.hash.slice(1) === 'admin-explain' + (sub ? '/' + sub : '');
    const top = () => { app.innerHTML = admTop('explain'); bindCtl(); $('#admref').onclick = () => { XA.d = null; XA.rv = null; XA.L = {}; XA.P = {}; XA.K = null; XA.KL = {}; XA.KP = {}; [XA.pu, XA.ku].forEach(u => { if (u) URL.revokeObjectURL(u); }); XA.pu = XA.ku = null; xaAll = null; renderExplain(location.hash.slice(15)); }; };
    if (!$('#xaw')) top();
    try {
      await admLoadStaff();
      if (!XA.d) [XA.d] = await Promise.all([xaGet('xa'), xaRevLoad()]); else await xaRevLoad();   // اعتمادك وملاحظاتك وردودي: طازجة في كل صفحة
    } catch (e) { const a = $('#adm'); if (a) a.innerHTML = `<div class="sum">تعذّر تحميل الشروحات: ${esc(e.message)}</div>`; return; }
    const OW = isOwner(), m = (sub || '').split('/'), pg = m[0] || '';
    if (OW) xaMigrate();
    if (!here()) return;
    if (!OW && (pg === 'notes' || pg === 'checks')) { location.hash = '#admin-explain'; return; }   // الملاحظات والفحوص للمالك بس
    if (!$('#xaw')) {
      if (!$('#adm')) top();
      const tabs = XA_TABS.filter(t => (OW || !t[2]) && (t[0] !== 'deck' || XA.d.dk));
      $('#adm').innerHTML = `<div class="xa"><div class="xa-top"><nav class="xa-tabs" aria-label="أقسام الشروحات">${tabs.map(t => `<a href="#admin-explain${t[0] ? '/' + t[0] : ''}" data-t="${t[0]}">${t[1]}${t[0] === 'notes' ? '<small id="xant"></small>' : ''}</a>`).join('')}</nav>
        <div class="xa-srch"><input id="xags" type="search" placeholder="ابحث في السكربت أو في الأسئلة" autocomplete="off" aria-label="بحث في السكربت والأسئلة"><div class="xa-sr" id="xasr"></div></div></div>
        <div id="xaw"></div><p class="xa-ft">${OW ? 'المشرفين يشوفون الدروس هنا للقراءة بس، بدون اعتمادك وملاحظاتك و«يحتاج قرارك». كل تعديل يطلع هنا أول ما يخلص: سوّ تحديث للصفحة (⟳).' :'هذي الصفحة للقراءة: تفتح أي درس وتشغّله كعرض. اعتماد الدروس والملاحظات عليها للمالك بس.'} آخر تحديث للمحتوى: <bdi dir="ltr">${esc(XA.d.built)}</bdi></p></div>`;
      const gs = $('#xags'); gs.oninput = gs.onfocus = () => xaSearch(gs.value);
      $('.xa').addEventListener('click', e => { if (!e.target.closest('.xa-srch')) $('#xasr').classList.remove('on'); });
    }
    xaNoteBadge();
    document.querySelectorAll('.xa-tabs a').forEach(a => a.classList.toggle('on', a.dataset.t === (pg === 'l' ? 'lessons' : pg)));
    const tbr = $('.xa-tabs'), ton = $('.xa-tabs a.on'); if (tbr && ton && tbr.scrollWidth > tbr.clientWidth + 2) ton.scrollIntoView({ block: 'nearest', inline: 'nearest' });   // الجوال: الشريط يتحرك، فالقسم المفتوح يبان كامل
    $('#xasr').classList.remove('on');
    if ((pg === '' || pg === 'lessons') && XA.d.dk && !XA.K) { await xaDkIdx().catch(() => null); if (!here() || !$('#xaw')) return; }   // 🎓 دروس تأسيس الكمي في «الرئيسية» و«الدروس»
    const W = $('#xaw');
    if (pg === 'l') { W.innerHTML = '<div class="center"><div class="spin" style="margin:0 auto"></div></div>'; return xaLessonPage(m[1], m[2] != null ? +m[2] : null, here); }
    W.onclick = W.oninput = W.onchange = null;
    if (pg === 'deck') { W.innerHTML = '<div class="center"><div class="spin" style="margin:0 auto"></div></div>'; return m[1] ? xaDkPage(m[1], m[2] != null ? +m[2] : null, here) : xaDkHome(here); }
    if (pg === 'lessons') XA.lf = m[1] === 'wait' ? 'wait' : m[1] === 'ok' ? 'ok' : m[1] === 'rel' ? 'rel' : '';
    if (pg === 'notes') { await Promise.all([...new Set(Object.keys(XA.rv || {}).map(k => (/^xa:([a-z0-9]+)/.exec(k) || [])[1]).filter(id => id && XA.d.rel[id]))].map(id => xaLesson(id).catch(() => null))); if (!here()) return; }
    W.innerHTML = pg === 'lessons' ? xaLessons() : pg === 'notes' ? xaNotes() : pg === 'q' ? xaQuestions() : pg === 'checks' ? xaChecks() : xaHome();
    if (pg === 'q') xaQBind(); else if (pg === 'notes') xaNotesBind(); else W.onclick = e => { const tr = e.target.closest('[data-go]'); if (tr) location.hash = tr.dataset.go; };
    window.scrollTo(0, 0);
  }
  function xaNoteBadge() { const b = $('#xant'); if (!b) return; const R = Object.values(XA.rv || {}), d = R.filter(x => x.st === 'done').length, o = R.filter(x => x.st === 'note').length;
    b.textContent = d ? d : o ? o : ''; b.className = d ? 'dn' : o ? 'op' : ''; b.title = d ? 'عدّلت ' + d + ' من ملاحظاتك' : o ? o + ' ملاحظة أشتغل عليها' : ''; }
  function xaCard(p) {
    const r = XA.d.rel[p.id], u = XA_U[p.u], on = r ? xaOpen(p.id) : 0;
    const body = `<span class="xa-no" style="--c:${u[1]}">${p.n}</span><span class="xa-bd"><b>${esc(p.ar)}</b>${p.nm ? `<span class="xa-pn">${esc(p.nm)}</span>` : `<span class="xa-en">${esc(p.u === 'vf' ? p.en : (r ? r.en : p.en))}</span>`}<span class="xa-mt">${xaChip(xaSt(p))}${on ? `<span class="xa-chip xa-st-wip">✍️ ${on}</span>` : ''}${p.total != null ? `<span class="xa-pg">${xaN(p.done)} من ${xaN(p.total)} سؤال</span>` : ''}${r && r.min ? `<span class="xa-pg">${r.min} د</span>` : ''}</span>${p.total != null ? xaBar(p.done, p.total, u[1]) : ''}</span>`;
    return r ? `<a class="xa-lc" href="#admin-explain/l/${p.id}">${body}</a>` : `<div class="xa-lc off">${body}</div>`;
  }
  function xaHome() {
    const D = XA.d, T = D.tot, a = T.all, o = [], rel = D.plan.filter(p => D.rel[p.id]), R = Object.values(XA.rv || {}), OW = isOwner();
    const wait = rel.filter(p => xaSt(p) === 'written').length, done = R.filter(x => x.st === 'done').length, open = R.filter(x => x.st === 'note').length;
    if (D.dk) o.push(xaDkBand());
    o.push(`<div class="xa-tiles">
      <div class="xa-tile" style="--c:${XA_U.vf[1]}"><div class="lb">تأسيس اللفظي</div><div class="big">${T.vf.done} <small>من ${T.vf.total} دروس</small></div>${xaBar(T.vf.done, T.vf.total, XA_U.vf[1])}<div class="ds">${T.vf.wip ? `تحت الكتابة الحين: <b>${T.vf.wip}</b>` : 'القواعد الأربع، درس لكل قاعدة'}</div></div>
      <div class="xa-tile" style="--c:${XA_U.vm[1]}"><div class="lb">مذكرة التدريب اللفظي</div><div class="big">${xaN(T.vm.done)} <small>من ${xaN(T.vm.total)} سؤال</small></div>${xaBar(T.vm.done, T.vm.total, XA_U.vm[1])}<div class="ds">14 نموذج · ${T.vm.total ? Math.round(1000 * T.vm.done / T.vm.total) / 10 : 0}% مشروح</div></div>
      <div class="xa-tile" style="--c:${XA_U.qs[1]}"><div class="lb">مذكرة التدريب الكمي</div><div class="big">${xaN(T.qs.done)} <small>من ${xaN(T.qs.total)} سؤال</small></div>${xaBar(T.qs.done, T.qs.total, XA_U.qs[1])}<div class="ds">جاهز من عرض التأسيس <b>${xaN(T.qs.deck)}</b> · جديد <b>${xaN(T.qs.new)}</b></div></div>
      <div class="xa-tile" style="--c:var(--gold)"><div class="lb">السكربت المكتوب</div><div class="big">${xaN(a.lines)} <small>سطر</small></div><div class="ds">${xaN(Math.round(a.min))} دقيقة شرح · ${xaN(a.slides)} شريحة · ${xaN(a.pen)} حركة قلم</div>${OW ? `<div class="ds">${D.method ? '<span class="xa-chip xa-st-approved">الطريقة معتمدة</span>' : '<span class="xa-chip xa-st-written">الطريقة تنتظر اعتمادك</span>'}</div>` : ''}</div></div>`);
    const need = [];
    if (OW) {   // «يحتاج قرارك» للمالك بس
      if (wait) need.push({ t: `دروس تنتظر مراجعتك: ${wait}`, d: 'افتح الدرس، واعتمده أو اكتب ملاحظتك على أي سطر. ملاحظتك توصلني مباشرة.', go: '#admin-explain/lessons/wait' });
      if (done) need.push({ t: `عدّلت ${done} من ملاحظاتك`, d: 'شوف التعديل تحت كل ملاحظة: «✓ تمام» أو اكتب ملاحظة ثانية.', go: '#admin-explain/notes' });
      if (open) need.push({ t: `ملاحظاتك اللي أشتغل عليها الحين: ${open}`, d: 'التعديل يطلع تحت كل ملاحظة أول ما يخلص.', go: '#admin-explain/notes' });
      D.needs.forEach(x => need.push(x));
    }
    if (need.length) o.push(`<h2 class="xa-h">يحتاج قرارك <small>${need.length}</small></h2><div class="xa-need">${need.map((x, i) => `<div class="xa-it${x.go ? ' go' : ''}"${x.go ? ` data-go="${x.go}"` : ''}><span class="n">${i + 1}</span><div><b>${esc(x.t)}</b><span>${esc(x.d)}</span></div></div>`).join('')}</div>`);
    if (D.work.length) o.push(`<h2 class="xa-h">تحت الكتابة الحين <small>${D.work.length}</small></h2><div class="xa-grid">${D.work.map(w => xaPlan(w.id)).filter(Boolean).map(xaCard).join('')}</div>`);
    o.push(`<h2 class="xa-h">المكتوب والجاهز للفتح <small>${rel.length}</small></h2><div class="xa-grid">${rel.map(xaCard).join('')}</div>`);
    o.push(`<h2 class="xa-h"><i style="background:${XA_U.vm[1]}"></i>مذكرة اللفظي بالأنواع</h2><div class="xa-rows">${['ana', 'sen', 'err', 'read'].map(y => { const v = T.vm.by[y] || [0, 0]; return `<div class="xa-pr"><div class="hd">${XA_TY[y]}<span>${xaN(v[1])} من ${xaN(v[0])}</span></div>${xaBar(v[1], v[0], XA_U.vm[1])}</div>`; }).join('')}</div>`);
    o.push(`<h2 class="xa-h"><i style="background:${XA_U.qs[1]}"></i>مذكرة الكمي</h2><div class="xa-rows"><div class="xa-pr"><div class="hd">أسئلة لها شرح جاهز في عرض التأسيس<span>${xaN(T.qs.deck_done)} من ${xaN(T.qs.deck)}</span></div>${xaBar(T.qs.deck_done, T.qs.deck, XA_U.qs[1])}</div>
      <div class="xa-pr"><div class="hd">أسئلة جديدة تنكتب من الصفر<span>${xaN(T.qs.new_done)} من ${xaN(T.qs.new)}</span></div>${xaBar(T.qs.new_done, T.qs.new, XA_U.qs[1])}</div></div>`);
    if (OW && D.log.length) o.push(`<h2 class="xa-h">آخر اللي صار</h2><div class="xa-log">${D.log.slice().reverse().map(x => `<div><time dir="ltr">${esc(x.d)}</time><span>${esc(x.t)}</span></div>`).join('')}</div>`);
    return o.join('');
  }
  function xaLessons() {
    const F = XA.lf, ok = p => !F || (F === 'wait' ? XA.d.rel[p.id] && xaSt(p) === 'written' : F === 'rel' ? !!XA.d.rel[p.id] : xaSt(p) === 'approved');
    const chips = `<div class="xa-chips">${(isOwner() ? [['', 'كل الدروس'], ['wait', 'تنتظر مراجعتك'], ['ok', 'معتمدة']] : [['', 'كل الدروس'], ['rel', 'المكتوبة'], ['ok', 'معتمدة']]).map(([f, t]) => `<a href="#admin-explain/lessons${f ? '/' + f : ''}" class="${F === f ? 'on' : ''}">${t}</a>`).join('')}</div>`;
    const body = (!F && XA.d.dk ? xaDkGroup() : '') + ['vf', 'vm', 'qs'].map(k => { const all = XA.d.plan.filter(p => p.u === k), ps = all.filter(ok), done = all.filter(p => XA.d.rel[p.id]).length;   // 🎓 «تأسيس الكمي» أول مجموعة، تحت «كل الدروس» بس
      return ps.length ? `<h2 class="xa-h"><i style="background:${XA_U[k][1]}"></i>${XA_U[k][0]} <small>${done} من ${all.length}</small></h2><div class="xa-grid">${ps.map(xaCard).join('')}</div>` : ''; }).join('');
    return chips + (body || `<div class="sum">${F === 'wait' ? 'ما فيه دروس تنتظر مراجعتك الحين.' : F === 'ok' ? 'ما فيه دروس معتمدة للحين.' : 'ما فيه دروس هنا.'}</div>`);
  }
  // 📝 سطر فيه ملاحظتك: صفراء = تنتظر تعديلي · خضراء = عدّلتها (ردّي تحتها) · «✓ تمام» يقفلها
  function xaLine(k, txt, idx, inner) {
    if (!isOwner()) return `<div class="xa-ln ro"><span class="i">${idx}</span><div>${inner}</div></div>`;   // المشرف: السطر للقراءة بس
    const R = xaRv(k), note =R && R.st !== 'ok' ? R.note || '' : '', cls = R && R.st === 'note' ? ' has' : R && R.st === 'done' ? ' done' : '';
    return `<div class="xa-ln${cls}" data-k="${esc(k)}" data-t="${esc(String(txt || '').slice(0, 160))}"><span class="i">${idx}</span><div>${inner}${R && R.reply ? `<div class="xa-rp"><b>${R.st === 'done' ? '✓ عدّلتها:' : 'ردّي قبل:'}</b> ${esc(R.reply)}</div>` : ''}</div>
      <span class="xa-nbs">${R && R.st === 'done' ? '<button type="button" class="okn">✓ تمام</button>' : ''}<button type="button" class="nb">${note ? '✍️ ملاحظتك' : '＋ ملاحظة'}</button></span><textarea placeholder="اكتب ملاحظتك هنا، وتوصلني مباشرة" aria-label="ملاحظة">${esc(note)}</textarea><span class="sv" aria-live="polite"></span></div>`;
  }
  function xaLineBind(W) {   // حفظ الملاحظة في الـ API: بعد ما توقف عن الكتابة، أو أول ما تطلع من الخانة (المستمعات مرة وحدة لكل #xaw)
    if (W.__xl) return; W.__xl = 1;
    const T = {}, save = ln => { const k = ln.dataset.k, v = $('textarea', ln).value.trim(), sv = $('.sv', ln); clearTimeout(T[k]); T[k] = null;
      const R = xaRv(k); if ((R && R.st !== 'ok' ? R.note || '' : '') === v) return;
      sv.textContent = 'نحفظ…'; xaSave(k, { note: v, txt: ln.dataset.t }).then(row => { sv.textContent = v ? '✓ انحفظت ووصلتني' : '✓ انشالت';
        ln.classList.toggle('has', !!(row && row.st === 'note')); ln.classList.remove('done'); const o = $('.okn', ln); if (o) o.remove(); $('.nb', ln).textContent = v ? '✍️ ملاحظتك' : '＋ ملاحظة'; xaNoteBadge(); setTimeout(() => { if (sv.isConnected) sv.textContent = ''; }, 2500); },
        e => { sv.textContent = ''; toast('ما انحفظت: ' + e.message); }); };
    W.addEventListener('input', e => { if (e.target.tagName !== 'TEXTAREA') return; const ln = e.target.closest('.xa-ln'); if (!ln) return; clearTimeout(T[ln.dataset.k]); T[ln.dataset.k] = setTimeout(() => save(ln), 1200); });
    W.addEventListener('focusout', e => { if (e.target.tagName !== 'TEXTAREA') return; const ln = e.target.closest('.xa-ln'); if (!ln) return; save(ln); if (!e.target.value.trim() && !ln.classList.contains('done')) ln.classList.remove('ed'); });
    W.addEventListener('click', e => { const b = e.target.closest('.xa-ln .nb'); if (b) { const ln = b.closest('.xa-ln'); ln.classList.add('ed'); $('textarea', ln).focus(); return; }
      const ok = e.target.closest('.xa-ln .okn'); if (ok) { const ln = ok.closest('.xa-ln'); xaSave(ln.dataset.k, { note: '' }).then(() => { ln.classList.remove('done', 'has', 'ed'); $('textarea', ln).value = ''; ok.remove(); $('.nb', ln).textContent = '＋ ملاحظة'; const n = ln.closest('.xa-nt'); if (n) n.remove(); xaNoteBadge(); }, er => toast(er.message)); } });
  }
  async function xaLessonPage(id, anchor, here) {
    const W = $('#xaw'), p = xaPlan(id), r = XA.d.rel[id];
    if (!p || !r) { W.innerHTML = '<a class="xa-crumb" href="#admin-explain/lessons">→ كل الدروس</a><div class="sum">هذا الدرس ما انكتب للحين.</div>'; return; }
    let L; try { L = await xaLesson(id); } catch (e) { if (here()) W.innerHTML = `<div class="sum">تعذّر تحميل الدرس: ${esc(e.message)}</div>`; return; }
    if (!here() || !$('#xaw')) return;
    const u = XA_U[p.u], ck = XA.d.checks[id] || {}, apr = (xaRv('xa:' + id) || {}).st === 'ok', o = [], OW = isOwner();
    o.push(`<a class="xa-crumb" href="#admin-explain/lessons">→ كل الدروس</a><div class="xa-lh" style="--c:${u[1]}"><h2>${esc(xaTitle(p))}</h2><div class="t2">${esc(p.u === 'vf' ? 'Verbal Lesson ' + p.n + ' · ' + L.en : p.en + ' · ' + L.en)}</div>
      <div class="xa-mt"><span id="xastc">${xaChip(xaSt(p))}</span><span class="xa-chip">${r.slides} شريحة</span><span class="xa-chip">${r.lines} سطر</span>${r.min ? `<span class="xa-chip">${r.min} دقيقة</span>` : ''}<span class="xa-chip">${r.pen} حركة قلم</span>${p.total != null ? `<span class="xa-chip">${p.done} من ${p.total} سؤال</span>` : ''}${ck.ok === true ? '<span class="xa-chip ok">✓ كل الفحوص ناجحة</span>' : ck.ok === false ? '<span class="xa-chip no">فيه فحص ما نجح</span>' : ''}</div>${r.note ? `<p class="nt">${esc(r.note)}</p>` : ''}
      ${OW ? `<div class="xa-gn">${xaLine('xa:' + id + ':n', 'ملاحظة عامة على الدرس', '✎', '<div class="tx gnl">ملاحظة عامة على الدرس كامل</div>')}</div>` : ''}</div>`);
    o.push(`<div class="xa-acts">${XA.d.px ? '<button type="button" class="xa-btn pri" id="xaplay">▶ افتح العرض</button>' : ''}${OW ? `<button type="button" class="xa-btn ${apr ? 'apr on' : 'apr'}" id="xaapr" aria-pressed="${apr}">${apr ? '✓ معتمد' : '✓ أعتمد الدرس'}</button>` : ''}<button type="button" class="xa-btn tg" id="xatsh" aria-pressed="${!!XA.view.sh}">اللي يظهر على الشريحة</button><button type="button" class="xa-btn tg" id="xatpn" aria-pressed="${!!XA.view.pn}">حركة القلم</button></div>`);
    o.push(`<div class="xa-jump" style="--c:${u[1]}">${L.slides.map((s, i) => `<a class="${s.k === 'ex' || s.k === 'test' ? '' : 'r'}" href="#admin-explain/l/${id}/${i}">${esc(s.k === 'ex' ? s.num : s.k === 'test' ? 'س' + s.num : XA_KN[s.k])}</a>`).join('')}</div>`);
    o.push(`<div id="xasls" class="${XA.view.sh ? 'showsh ' : ''}${XA.view.pn ? 'showpn' : ''}">`);
    L.slides.forEach((s, i) => {
      const q = s.q ? `<div class="xa-q"><div class="en">${esc(s.q.en)}</div>${s.q.ar ? `<div class="ar">${esc(s.q.ar)}</div>` : ''}<div class="os">${s.q.opts.map((t, j) => `<div class="o${'ABCD'[j] === s.ans ? ' a' : ''}">${'ABCD'[j]}) ${esc(t)}${s.q.ao[j] ? `<small>${esc(s.q.ao[j])}</small>` : ''}</div>`).join('')}</div>${s.deck ? `<div class="dk">${esc(s.deck)}</div>` : ''}</div>` : '';
      const lines = s.lines.map((l, j) => xaLine('xa:' + id + ':' + i + ':' + j, l[0], j + 1, `<div class="tx">${esc(l[0])}</div>${l[1] || l[2] ? `<div class="sh">${l[1] ? `<span class="en">${esc(l[1])}</span>` : ''}${l[2] ? `<span>${esc(l[2])}</span>` : ''}</div>` : ''}${l[3] ? `<div class="pn">${esc(l[3].split(' ; ').join(String.fromCharCode(10)))}</div>` : ''}`)).join('');
      o.push(`<section class="xa-sl" id="xas${i}"><div class="hd"><b>${esc(s.nm)}</b>${s.ref ? `<span class="xa-chip" dir="ltr">${esc(s.ref)}</span>` : ''}${s.q && s.q.y ? `<span class="xa-chip">${XA_TY[s.q.y]}</span>` : ''}${s.ans ? `<span class="xa-chip ok">الجواب ${esc(s.ans)}</span>` : ''}${XA.d.px && s.go ? `<button type="button" class="xa-go" data-play="${esc(s.go)}">▶ افتحها في العرض</button>` : ''}</div>${q}${lines}</section>`);
    });
    o.push('</div>');
    W.innerHTML = o.join('');
    const box = $('#xasls'), tg = (b, k, cls) => { b.onclick = () => { XA.view[k] = XA.view[k] ? 0 : 1; lsSet('qg_xa_view', XA.view); b.setAttribute('aria-pressed', !!XA.view[k]); box.classList.toggle(cls, !!XA.view[k]); }; };
    tg($('#xatsh'), 'sh', 'showsh'); tg($('#xatpn'), 'pn', 'showpn');
    if (OW) $('#xaapr').onclick = async () => { const b = $('#xaapr'), on = b.getAttribute('aria-pressed') !== 'true'; b.disabled = true;
      try { await xaSave('xa:' + id, { st: on ? 'ok' : '' }); b.setAttribute('aria-pressed', on); b.classList.toggle('on', on); b.textContent = on ? '✓ معتمد' : '✓ أعتمد الدرس'; $('#xastc').innerHTML = xaChip(xaSt(p)); toast(on ? 'اعتمدت الدرس ✓' : 'شلت الاعتماد'); }
      catch (e) { toast(e.message); } b.disabled = false; };
    W.onchange = W.oninput = null;
    W.onclick = e => { const pl = e.target.closest('[data-play]'); if (pl) return xaPlay(id, pl.dataset.play); if (e.target.closest('#xaplay')) xaPlay(id); };
    if (OW) xaLineBind(W);
    const el = anchor != null && $('#xas' + anchor); if (el) el.scrollIntoView(); else window.scrollTo(0, 0);
  }
  // 🎓 «تأسيس الكمي» (v134): عرض تأسيس الكمي المنشور — دروسه بالوحدات، وسكربت كل درس سطر بسطر، وتشغيله داخل الصفحة (للمالك والمشرفين، قراءة بس)
  async function xaDkHome(here) {
    const W = $('#xaw'); let K; try { K = await xaDkIdx(); } catch (e) { if (here()) W.innerHTML = `<div class="sum">تعذّر تحميل عرض تأسيس الكمي: ${esc(e.message)}</div>`; return; }
    if (!here() || !$('#xaw')) return;
    const L = K.lessons, n = f => L.reduce((a, l) => a + (l[f] || 0), 0), o = [];
    o.push(`<div class="xa-lh" style="--c:${XA_U.qs[1]}"><h2>عرض تأسيس الكمي</h2><div class="t2">Quant Foundation · ${L.length} lessons</div>
      <div class="xa-mt"><span class="xa-chip">${xaPl(L.length, 'دروس', 'درس')}</span><span class="xa-chip">${xaPl(n('slides'), 'شرائح', 'شريحة')}</span><span class="xa-chip">${xaN(n('lines'))} سطر سكربت</span><span class="xa-chip">${xaPl(n('ex'), 'أمثلة', 'مثال')}</span><span class="xa-chip">اختبر نفسك: ${xaN(n('test'))} سؤال</span></div>
      <p class="nt">نفس العرض المنشور بسكربته وقلمه، بدون الأصوات الآلية. افتح أي درس تقرأ سكربته سطر بسطر، أو شغّله كعرض.</p></div>
      <div class="xa-acts"><button type="button" class="xa-btn pri" id="xadkall">▶ افتح العرض من البداية</button></div>`);
    K.units.forEach(u => { const ls = L.filter(l => l.unit === u.n); if (!ls.length) return;
      o.push(`<h2 class="xa-h"><i style="background:${u.color}"></i>${esc(u.ar)} <small>${xaPl(ls.length, 'دروس', 'درس')}</small></h2><div class="xa-grid">${ls.map(l => `<a class="xa-lc" href="#admin-explain/deck/${l.id}"><span class="xa-no" style="--c:${u.color}">${l.n}</span><span class="xa-bd"><b>${esc(l.ar)}</b><span class="xa-en">${esc(xaDkEn(l))}</span><span class="xa-mt"><span class="xa-pg">${xaPl(l.slides, 'شرائح', 'شريحة')}</span><span class="xa-pg">${xaPl(l.ex, 'أمثلة', 'مثال')}</span><span class="xa-pg">اختبر نفسك ${l.test}</span></span></span></a>`).join('')}</div>`); });
    W.innerHTML = o.join('');
    W.onclick = e => { if (e.target.closest('#xadkall')) xaPlay('', '', 1); };
    window.scrollTo(0, 0);
  }
  // 🎓 v135 (المالك دوّر «تأسيس الكمي» في «📚 الدروس» وما لقاه): مجموعة «تأسيس الكمي» أول «الدروس» (بوحداته الخمس) وسطره أول «الرئيسية» — للمالك والمشرفين.
  //   بطاقة الدرس تفتح نفس صفحته في تبويب «🎓 تأسيس الكمي». حالته «منشور» (ما له مراجعة هنا)، فالمجموعة تطلع تحت «كل الدروس» بس
  const xaDkCard = l => `<a class="xa-lc" href="#admin-explain/deck/${l.id}"><span class="xa-no" style="--c:${XA_DKC}">${l.n}</span><span class="xa-bd"><b>${esc(l.ar)}</b><span class="xa-en">${esc(xaDkEn(l))}</span><span class="xa-mt"><span class="xa-chip xa-st-pub">منشور</span><span class="xa-pg">${xaPl(l.slides || 0, 'شرائح', 'شريحة')}</span><span class="xa-pg">${xaN(l.lines)} سطر</span></span></span></a>`;
  function xaDkGroup() {
    const K = XA.K, n = K ? K.lessons.length : XA.d.dk;
    return `<section class="xa-dkg" style="--c:${XA_DKC}"><h2 class="xa-h"><i style="background:${XA_DKC}"></i>تأسيس الكمي <small>${xaPl(n, 'دروس', 'درس')} · منشور</small></h2>${K ? K.units.map(u => { const ls = K.lessons.filter(l => l.unit === u.n);
      return ls.length ? `<h3 class="xa-h3">${esc(u.ar)} <small>${xaPl(ls.length, 'دروس', 'درس')}</small></h3><div class="xa-grid">${ls.map(xaDkCard).join('')}</div>` : ''; }).join('') : '<div class="sum">تعذّر تحميل دروسه الحين: سوّ تحديث (⟳)، أو افتحها من «🎓 تأسيس الكمي».</div>'}</section>`;
  }
  function xaDkBand() {   // «🎓 تأسيس الكمي: 29 درس» أول «الرئيسية» → تبويب «🎓 تأسيس الكمي»
    const K = XA.K, L = K ? K.lessons : null, s = f => L.reduce((a, l) => a + (l[f] || 0), 0);
    return `<a class="xa-dkb" href="#admin-explain/deck" style="--c:${XA_DKC}"><span class="ic" aria-hidden="true">🎓</span><span class="tx"><b>تأسيس الكمي: ${xaPl(L ? L.length : XA.d.dk, 'دروس', 'درس')}<span class="xa-chip xa-st-pub">منشور</span></b>
      <span>${L ? `العرض المنشور بسكربته وقلمه: <i>${xaPl(K.units.length, 'وحدات', 'وحدة')}</i> · <i>${xaPl(s('slides'), 'شرائح', 'شريحة')}</i> · <i>${xaN(s('lines'))} سطر سكربت</i>` : 'العرض المنشور بسكربته وقلمه'}</span></span><span class="go">افتح الدروس ←</span></a>`;
  }
  function xaDkLine(x, j) {   // سطر من سكربت العرض: نص · {t, p} = سطر السؤال ووقت التفكير بعده · {w} = صف كلمات (الكلمة ومعناها)
    const inner = x && x.w ? `<div class="xa-dkw">${x.w.map(w => `<div><span class="en">${esc(w[0])}</span><span>${esc(w[1])}</span></div>`).join('')}</div>`
      : `<div class="tx">${esc(xaDkTx(x))}</div>${x && x.p ? `<span class="xa-chip xa-dkp">⏸ وقت تفكير ${x.p} ث</span>` : ''}`;
    return `<div class="xa-ln ro"><span class="i">${j}</span><div>${inner}</div></div>`;
  }
  async function xaDkPage(id, anchor, here) {
    const W = $('#xaw'), back = '<a class="xa-crumb" href="#admin-explain/deck">→ كل دروس تأسيس الكمي</a>';
    let K, T; try { [K, T] = await Promise.all([xaDkIdx(), xaDkLesson(id)]); } catch (e) { if (here()) W.innerHTML = back + `<div class="sum">تعذّر تحميل الدرس: ${esc(e.message)}</div>`; return; }
    if (!here() || !$('#xaw')) return;
    const l = K.lessons.find(x => x.id === id) || {}, u = K.units.find(x => x.n === T.unit) || { color: XA_U.qs[1], ar: '' }, c = u.color, o = [];
    const ns = T.slides.filter(s => s.k === 'sum').length; let si = 0;
    const nm = T.slides.map(s => s.k === 'title' ? 'الافتتاح' : s.k === 'words' ? 'الكلمات' : s.k === 'rule' ? 'القاعدة ' + s.n : s.k === 'ex' ? 'مثال ' + s.n : s.k === 'test' ? 'اختبر نفسك ' + s.n : s.k === 'sum' ? 'الملخص' + (ns > 1 ? ' ' + (++si) : '') : s.k);
    o.push(back + `<div class="xa-lh" style="--c:${c}"><h2>${esc(xaDkTitle(T))}</h2><div class="t2">${esc(xaDkEn(T) + (T.meta ? ' · ' + T.meta : ''))}</div>
      <div class="xa-mt">${u.ar ? `<span class="xa-chip">${esc(u.ar)}</span>` : ''}<span class="xa-chip">${xaPl(T.slides.length, 'شرائح', 'شريحة')}</span><span class="xa-chip">${xaN(l.lines || 0)} سطر</span><span class="xa-chip">${xaPl(l.ex || 0, 'أمثلة', 'مثال')}</span><span class="xa-chip">اختبر نفسك: ${l.test || 0}</span></div></div>`);
    o.push(`<div class="xa-acts"><button type="button" class="xa-btn pri" id="xaplay">▶ افتح العرض</button></div>`);
    o.push(`<div class="xa-jump" style="--c:${c}">${T.slides.map((s, i) => `<a class="${s.k === 'ex' || s.k === 'test' ? '' : 'r'}" href="#admin-explain/deck/${id}/${i}">${esc(s.k === 'ex' ? s.n : s.k === 'test' ? 'س' + s.n : s.k === 'rule' ? 'ق' + s.n : nm[i])}</a>`).join('')}</div><div id="xasls">`);
    T.slides.forEach((s, i) => o.push(`<section class="xa-sl" id="xas${i}"><div class="hd"><b>${esc(nm[i])}</b>${s.k === 'rule' && s.ar ? `<span class="xa-dkr">${esc(s.ar)}</span>` : ''}${s.ref ? `<span class="xa-chip" dir="ltr">${esc(s.ref)}</span>` : ''}${s.lv ? `<span class="xa-chip">${XA_LV[s.lv] || esc(s.lv)}</span>` : ''}${s.a ? `<span class="xa-chip ok">الجواب ${esc(s.a)}</span>` : ''}<button type="button" class="xa-go" data-play="#${id}-${i + 1}">▶ افتحها في العرض</button></div>${(s.lines || []).map((x, j) => xaDkLine(x, j + 1)).join('')}</section>`));
    o.push('</div>');
    W.innerHTML = o.join('');
    W.onchange = W.oninput = null;
    W.onclick = e => { const pl = e.target.closest('[data-play]'); if (pl) return xaPlay(id, pl.dataset.play, 1); if (e.target.closest('#xaplay')) xaPlay(id, '', 1); };
    const el = anchor != null && $('#xas' + anchor); if (el) el.scrollIntoView(); else window.scrollTo(0, 0);
  }
  // 📝 كل ملاحظاتك في مكان واحد: الشروحات وسكربتات استوديو تيك توك — اللي تنتظر تعديلي أول، ثم اللي عدّلتها
  function xaNotes() {
    const R = Object.values(XA.rv || {}).filter(x => x.st === 'note' || x.st === 'done'), wait = R.filter(x => x.st === 'note'), done = R.filter(x => x.st === 'done');
    const where = x => { const m = /^xa:([a-z0-9]+)(?::n|:(\d+):(\d+))?$/.exec(x.k);
      if (m) { const p = xaPlan(m[1]), L = XA.L[m[1]], s = L && m[2] != null ? L.slides[+m[2]] : null;
        return { t: (p ? xaTitle(p) : m[1]) + (m[2] == null ? ' · ملاحظة عامة' : ' · ' + (s ? s.nm : 'الشريحة ' + (+m[2] + 1)) + ' · السطر ' + (+m[3] + 1)), go: '#admin-explain/l/' + m[1] + (m[2] != null ? '/' + m[2] : '') }; }
      const s = /^st:([qv])(\d+)$/.exec(x.k); return s ? { t: 'استوديو تيك توك · ' + (s[1] === 'q' ? 'الكمي' : 'التناظر') + ' Q ' + s[2] + ' · سكربت الشرح', go: '#studio-' + s[1] + '-' + s[2] } : { t: x.k, go: '' }; };
    const item = x => { const w = where(x);
      return `<div class="xa-nt" data-k="${esc(x.k)}"><div class="hd"><a href="${w.go}">${esc(w.t)}</a><time dir="ltr">${esc(new Date(x.at || 0).toLocaleDateString('en-CA'))}</time></div>${x.txt ? `<div class="q">«${esc(x.txt)}»</div>` : ''}
        ${xaLine(x.k, x.txt, x.st === 'done' ? '✓' : '✍️', '')}</div>`; };
    if (!R.length) return '<div class="sum">ما عندك ملاحظات الحين. افتح أي درس واكتب ملاحظتك على السطر اللي تبيه، أو من لوحة بطاقة التيك توك.</div>';
    return (done.length ? `<h2 class="xa-h">عدّلتها: شوف وقل تمام <small>${done.length}</small></h2><div class="xa-nts">${done.map(item).join('')}</div>` : '') +
      (wait.length ? `<h2 class="xa-h">تنتظر تعديلي <small>${wait.length}</small></h2><div class="xa-nts">${wait.map(item).join('')}</div>` : '');
  }
  function xaNotesBind() { const W = $('#xaw'); W.onclick = null; xaLineBind(W); W.querySelectorAll('.xa-nt .xa-ln').forEach(ln => ln.classList.add('ed')); }
  function xaQRows() { const F = XA.qf, t = F.t.trim().toLowerCase();
    return XA.d.rows.filter(r => (!F.u || r[1] === F.u) && (!F.n || String(r[2]) === F.n) && (!F.y || r[4] === F.y) && (F.st === '' || String(r[6]) === F.st) && (!t || (r[0] + ' ' + r[5] + ' ' + (r[8] || '')).toLowerCase().indexOf(t) >= 0)); }
  function xaQuestions() {
    const sel = (id, first, opts) => `<select id="${id}" aria-label="${first}"><option value="">${first}</option>${opts.map(o => `<option value="${o[0]}">${o[1]}</option>`).join('')}</select>`;
    return `<div class="xa-card"><div class="xa-fl">${sel('xafu', 'المذكرتين', [['vm', 'اللفظي'], ['qs', 'الكمي']])}${sel('xafn', 'كل النماذج والأقسام', Array.from({ length: 14 }, (_, i) => [i + 1, i + 1]))}${sel('xafy', 'كل الأنواع', Object.keys(XA_TY).map(k => [k, XA_TY[k]]))}${sel('xafs', 'كل الحالات', [[2, 'مشروح'], [3, 'مشروح في تأسيس اللفظي'], [1, 'جاهز في عرض التأسيس'], [0, 'ما انكتب']])}
      <input id="xaft" type="search" placeholder="كلمة من السؤال أو رقمه" aria-label="بحث في الأسئلة"><span class="c" id="xaqc"></span></div>
      <div class="xa-tw"><table><thead><tr><th>المرجع</th><th>المكان</th><th>النوع</th><th>السؤال</th><th>الحالة</th></tr></thead><tbody id="xaqb"></tbody></table></div></div><button type="button" class="xa-btn more" id="xaqm">اعرض أكثر</button>`;
  }
  // وين يفتح سؤال الجدول: شريحته في الدرس اللي شرحه، أو (جاهز في عرض التأسيس) شريحته في «تأسيس الكمي» — r[7] = [درس العرض، رقم الشريحة في عنوانه]
  const xaQGo = r => r[6] === 2 || r[6] === 3 ? '#admin-explain/l/' + r[7][0] + '/' + r[7][1] : r[6] === 1 && XA.d.dk && r[7] ? '#admin-explain/deck/' + r[7][0] + '/' + (r[7][1] - 1) : '';
  function xaQTable() {
    const F = XA.qf, rs = xaQRows();
    $('#xaqb').innerHTML = rs.slice(0, F.lim).map(r => { const st = r[6] === 2 ? '<span class="xa-chip xa-st-approved">مشروح</span>' : r[6] === 3 ? '<span class="xa-chip xa-st-sample">مشروح في تأسيس اللفظي</span>' : r[6] === 1 ? '<span class="xa-chip xa-st-written">جاهز في عرض التأسيس</span>' : '<span class="xa-chip xa-st-none">ما انكتب</span>', go = xaQGo(r);
      return `<tr${go ? ` class="go" data-go="${go}"` : ''}><td class="ref">${esc(r[0])}</td><td>${r[1] === 'vm' ? 'النموذج' : 'القسم'} ${r[2]}</td><td>${XA_TY[r[4]]}</td><td><span class="en">${esc(r[5])}</span></td><td class="st">${st}${r[8] && r[6] !== 3 ? `<span class="x">${esc(r[8])}</span>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="5" class="xa-empty">ما فيه أسئلة بهذي الشروط.</td></tr>';
    $('#xaqc').innerHTML = `يعرض <b>${xaN(Math.min(F.lim, rs.length))}</b> من <b>${xaN(rs.length)}</b>`;
    $('#xaqm').style.display = rs.length > F.lim ? '' : 'none';
  }
  function xaQBind() {
    const F = XA.qf, W = $('#xaw');
    [['xafu', 'u'], ['xafn', 'n'], ['xafy', 'y'], ['xafs', 'st']].forEach(([id, k]) => { const e = $('#' + id); e.value = F[k]; e.onchange = () => { F[k] = e.value; F.lim = 150; xaQTable(); }; });
    const ft = $('#xaft'); ft.value = F.t; W.oninput = e => { if (e.target === ft) { F.t = ft.value; F.lim = 150; xaQTable(); } };
    W.onclick = e => { if (e.target.closest('#xaqm')) { F.lim += 300; return xaQTable(); } const tr = e.target.closest('tr.go'); if (tr) location.hash = tr.dataset.go; };
    xaQTable();
  }
  function xaChecks() {
    const ok = (b, t) => `<span class="xa-chip ${b ? 'ok' : 'no'}">${b ? '✓ ' : '✗ '}${t}</span>`;
    const rows = XA.d.plan.filter(p => XA.d.rel[p.id]).map(p => { const c = XA.d.checks[p.id]; if (!c) return `<tr><td><b>${esc(xaTitle(p))}</b></td><td colspan="7" class="x">ما انفحص للحين</td></tr>`;
      const hd = c.hand || [1, 1, 9];
      return `<tr class="go" data-go="#admin-explain/l/${p.id}"><td><b>${esc(xaTitle(p))}</b></td><td>${ok(c.bank && c.bank[1] === 0, (c.bank ? c.bank[0] : 0) + ' سؤال')}</td><td>${ok(c.lint === 0, (c.lines || 0) + ' سطر')}</td><td>${ok(String(c.nar || '').indexOf('ok') === 0, (c.min || 0) + ' دقيقة')}</td><td>${ok(hd[0] === 0 && hd[1] === 0 && hd[2] <= 0.5, 'أقصى تأخير ' + hd[2] + ' ث')}</td><td>${ok(c.voice === 0, 'داخل الصوت')}</td><td>${ok(c.lab === 0, 'ما تتلامس')}</td><td class="dt" dir="ltr">${esc(c.at || '')}</td></tr>`; }).join('');
    return `<div class="xa-card"><div class="xa-tw"><table><thead><tr><th>الدرس</th><th>مطابقة البنك</th><th>قواعد السكربت</th><th>شريط السكربت</th><th>القلم</th><th>القلم مع الصوت</th><th>التسميات</th><th>آخر فحص</th></tr></thead><tbody>${rows}</tbody></table></div></div>
      <h2 class="xa-h">وش يفحص كل واحد</h2><div class="xa-card xa-lg"><b>مطابقة البنك:</b> نص السؤال وخياراته وترجمته ومفتاحه مثل بنك الدورة بالحرف.<br><b>قواعد السكربت:</b> عدد الأسطر على عدد الضغطات، وما فيه رموز ممنوعة، والجواب ينقال بمكانه.<br><b>شريط السكربت:</b> كل سطر يطلع كامل في الشريط على مقاسين، والعرض التلقائي يمر على كل ضغطة.<br><b>القلم:</b> كل حركة تلقى هدفها، وما فيه رسمة تتأخر عن كلمتها أكثر من نص ثانية.<br><b>القلم مع الصوت:</b> ما فيه رسمة تكمّل بعد ما يخلص السطر.<br><b>التسميات:</b> المعاني المكتوبة تحت الكلمات ما تلمس بعض ولا تلمس نص الشريحة.</div>`;
  }
  let xaAll = null;
  function xaSearch(t) {
    const box = $('#xasr'); t = (t || '').trim().toLowerCase(); if (!box) return;
    if (t.length < 2) { box.classList.remove('on'); return; }
    if (!xaAll) xaAll = Promise.all(Object.keys(XA.d.rel).map(id => xaLesson(id).catch(() => null))
      .concat(XA.d.dk ? [xaDkIdx().then(K => Promise.all(K.lessons.map(l => xaDkLesson(l.id).catch(() => null)))).catch(() => null)] : []));   // + سكربت عرض تأسيس الكمي
    xaAll.then(() => {
      if (!$('#xasr') || ($('#xags').value || '').trim().toLowerCase() !== t) return;
      const o = []; let c = 0, d = 0, q = 0;
      Object.keys(XA.d.rel).forEach(id => { const L = XA.L[id], p = xaPlan(id); if (!L) return;
        L.slides.forEach((s, i) => s.lines.forEach((l, j) => { if (c < 14 && l[0].toLowerCase().indexOf(t) >= 0) { c++; o.push(`<a href="#admin-explain/l/${id}/${i}"><span class="k">${esc(xaTitle(p))} · ${esc(s.nm)} · السطر ${j + 1}</span>${esc(l[0].length > 150 ? l[0].slice(0, 150) + '…' : l[0])}</a>`); } })); });
      if (XA.K) XA.K.lessons.forEach(l => { const T = XA.KL[l.id]; if (!T) return;
        T.slides.forEach((s, i) => (s.lines || []).forEach((x, j) => { const tx = xaDkTx(x); if (d < 10 && tx.toLowerCase().indexOf(t) >= 0) { d++; o.push(`<a href="#admin-explain/deck/${l.id}/${i}"><span class="k">تأسيس الكمي · ${esc(xaDkTitle(l))} · السطر ${j + 1}</span>${esc(tx.length > 150 ? tx.slice(0, 150) + '…' : tx)}</a>`); } })); });
      XA.d.rows.forEach(r => { if (q < 12 && (r[0] + ' ' + r[5]).toLowerCase().indexOf(t) >= 0) { q++; const go = xaQGo(r);
        o.push(`<a href="${go || '#admin-explain/q'}"${go ? '' : ` data-q="${esc(r[0])}"`}><span class="k">سؤال · <bdi dir="ltr">${esc(r[0])}</bdi> · ${XA_TY[r[4]]}</span><span class="en">${esc(r[5])}</span></a>`); } });
      box.innerHTML = o.join('') || '<div class="e">ما لقيت شي بهذي الكلمة.</div>'; box.classList.add('on');
      box.onclick = e => { const a = e.target.closest('a[data-q]'); if (a) { XA.qf = { u: '', n: '', y: '', st: '', t: a.dataset.q, lim: 150 }; if (location.hash === '#admin-explain/q') renderExplain('q'); } };
    });
  }
  async function renderEngAdmin() {
    document.title = 'مستويات الإنجليزي | Q-Guide';
    const top = () => { app.innerHTML = admTop('eng'); bindCtl(); $('#admref').onclick = () => { ADM.eng = null; renderEngAdmin(); }; };
    top();
    try { await admLoadStaff(); if (!isOwner()) { location.hash = '#admin'; return; } if (!ADM.eng) ADM.eng = await admCall({ op: 'adm_eng' }); }
    catch (e) { const a = $('#adm'); if (a) a.innerHTML = `<div class="sum">تعذّر التحميل: ${esc(e.message)}</div>`; return; }
    if (location.hash !== '#admin-eng') return;
    top(); paintEng();
  }
  function paintEng() {
    const W = $('#adm'), E = ADM.eng; if (!W || !E) return;
    const now = Date.now(), L = (E.list || []).filter(x => !x.staff), act = x => engLast(x) && dayDiff(engLast(x), now) <= 7;
    const cov = L.filter(x => x.cov && Number.isFinite(+x.cov.a)), avg = cov.length ? Math.round(cov.reduce((s, x) => s + (+x.cov.a), 0) / cov.length) : null;
    const ups = L.filter(x => x.cov && Array.isArray(x.cov.lvh) && x.cov.lvh.length), wt = L.filter(x => x.cov && x.cov.wt && dayDiff(engWkDay(x.cov.wt.d), now) <= 7);
    const tile = (ic, b, t1) => `<div class="sbt"><span class="i" aria-hidden="true">${ic}</span><b>${b}</b><span>${t1}</span></div>`;
    const cnt = (f, k) => L.filter(x => f(x) === k).length, mx = Math.max(1, ...ELV_K.map(k => Math.max(cnt(engLv, k), cnt(engLv0, k))));
    const dist = ELV_K.map(k => `<div class="eng-d"><span class="eng-b">${k}</span><div class="eng-db"><i class="s" style="width:${cnt(engLv0, k) * 100 / mx}%"></i><i style="width:${cnt(engLv, k) * 100 / mx}%"></i></div><small>الحين <b>${cnt(engLv, k)}</b> · بدأوا ${cnt(engLv0, k)}</small></div>`).join('');
    const F = ENGF, q = F.q.trim().toLowerCase();
    let rows = L.filter(x => F.f === 'all' ? true : F.f === 'idle' ? !act(x) : F.f === 'up' ? ups.indexOf(x) >= 0 : F.f === 'nopath' ? !(x.adv && x.adv.elv) : engLv(x) === F.f);
    if (q) rows = rows.filter(x => (x.n || '').toLowerCase().indexOf(q) >= 0 || x.e.indexOf(q) >= 0);
    const by = { lv: (a, b) => elvI(engLv(b)) - elvI(engLv(a)) || (+(b.cov || {}).a || 0) - (+(a.cov || {}).a || 0), cov: (a, b) => (+(b.cov || {}).a || 0) - (+(a.cov || {}).a || 0), last: (a, b) => engLast(b) - engLast(a), name: (a, b) => (a.n || '').localeCompare(b.n || '', 'ar') };
    rows.sort(by[F.s] || by.lv);
    const row = x => { const c = x.cov || {}, a = x.adv || {}, l0 = engLv0(x), l1 = engLv(x), up = l0 && l1 && elvI(l1) > elvI(l0);
      return `<a class="eng-r" href="#admin-report/${encodeURIComponent(x.e)}">
        <span class="eng-n"><b>${esc(x.n)}</b><small dir="ltr">${esc(x.e)}</small>${x.ended ? '<small class="red">اشتراكه منتهي</small>' : x.until ? `<small>اشتراكه لين ${fmtDay(x.until)}</small>` : ''}</span>
        <span class="eng-lv">${l0 ? `<span class="eng-b">${l0}</span>` : ''}${up ? `<span class="eng-ar" aria-hidden="true">←</span><span class="eng-b now">${l1}</span><span class="eng-up">↑ ترقّى</span>` : ''}${!l0 && l1 ? `<span class="eng-b now">${l1}</span>` : ''}${!l0 && !l1 ? '<small class="mut">—</small>' : ''}</span>
        <span class="eng-cv"><b>${Number.isFinite(+c.a) ? c.a + '%' : '—'}</b><small>التغطية${Number.isFinite(+c.p) && c.p !== null ? ` · قبل أسبوع ${c.p}%` : ''}</small></span>
        <span class="eng-np">${c.nx ? `<span class="eng-bar"><i style="width:${+c.np || 0}%"></i></span><small>${+c.np || 0}% للمستوى ${c.nx}</small>` : c.lv === 'C1' ? '<small>أعلى مستوى</small>' : '<small class="mut">—</small>'}</span>
        <span class="eng-k"><b>${Number.isFinite(+c.k) ? c.k : '—'}</b><small>${Number.isFinite(+c.ms) ? `يعرفها · أتقن ${c.ms}` : 'كلمة'}</small></span>
        <span class="eng-l"><b>${engAgo(engLast(x))}</b><small>آخر تدريب${c.wt ? ` · اختبار الأسبوع ${c.wt.s}/${c.wt.n}` : ''}</small></span>
        <span class="eng-p"><b>${engStage(a)}</b><small>${a.mins ? advMinsT(a.mins) + ' باليوم' : ''}${a.goal ? ` · هدفه ${a.goal}+` : ''}</small></span></a>`; };
    const chip = (k, t, n) => `<button type="button" class="${F.f === k ? 'on' : ''}" data-f="${k}">${t}${n != null ? ` <small>${n}</small>` : ''}</button>`;
    W.innerHTML = `<div class="stf subs engpg">
      <div class="sbtiles n5">${tile('🧭', L.filter(x => x.adv && x.adv.elv).length, 'جهّزوا مسارهم')}${tile('📚', L.filter(act).length, 'تدرّبوا في «كلماتي» آخر 7 أيام')}${tile('📖', avg == null ? '—' : avg + '%', 'متوسط التغطية لكلام الأسئلة')}${tile('🎓', ups.length, 'وصلوا مستوى أعلى من بدايتهم')}${tile('🧪', wt.length, 'سوّوا اختبار الأسبوع آخر 7 أيام')}</div>
      <div class="rgsync">ℹ️ <span>المستوى يكبر لما يعرف 50% من كلمات «المستوى الأول» في «كلماتي» (A2)، و75% منها (B1)، و75% من «الثاني» (B2)، و75% من «الثالث» (C1). «يعرف» = آخر إجابة له فيها صح. الأرقام توصل من جهاز الطالب لما يفتح «كلماتي» أو صفحة المهارات أو الرئيسية.</span></div>
      <h3 class="eng-h">المستويات <small>(اللون الفاتح = اللي بدأوا فيه)</small></h3><div class="eng-dist">${dist}</div>
      <div class="eng-f"><div class="seg">${chip('all', 'الكل', L.length)}${ELV_K.map(k => chip(k, k, cnt(engLv, k))).join('')}${chip('up', '🎓 ترقّوا', ups.length)}${chip('idle', '😴 ما تدرّبوا أسبوع', L.filter(x => !act(x)).length)}${chip('nopath', 'ما جهّزوا مسارهم', L.filter(x => !(x.adv && x.adv.elv)).length)}</div>
        <input id="engq" class="eng-q" placeholder="ابحث بالاسم أو الإيميل" value="${esc(F.q)}" autocomplete="off">
        <select id="engs" class="eng-s" aria-label="الترتيب"><option value="lv"${F.s === 'lv' ? ' selected' : ''}>حسب المستوى</option><option value="cov"${F.s === 'cov' ? ' selected' : ''}>حسب التغطية</option><option value="last"${F.s === 'last' ? ' selected' : ''}>آخر تدريب</option><option value="name"${F.s === 'name' ? ' selected' : ''}>الاسم</option></select></div>
      <div class="eng-list">${rows.map(row).join('') || '<p class="mut">ما فيه طلاب هنا.</p>'}</div>
      <p class="mut eng-ft">${L.length} طالب · آخر تحديث ${fmtD(E.t)}</p></div>`;
    W.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { ENGF.f = b.dataset.f; paintEng(); });
    const qi = $('#engq'); qi.oninput = () => { ENGF.q = qi.value; const p = qi.selectionStart; paintEng(); const n = $('#engq'); if (n) { n.focus(); try { n.setSelectionRange(p, p); } catch (e) {} } };
    $('#engs').onchange = e => { ENGF.s = e.target.value; paintEng(); };
  }
  // 🛡 v126: الضمان في التقرير الشامل — 90: حل كل أسئلة الأقسام الـ14 والنماذج الـ14 (عنده نتيجة لكل واحد = خلّص محاولة كاملة)
  //   · 95 (باقة «التأسيس والتدريب»): ونفسها + شاهد كل دروس التأسيس (كل درس عند أي مدرس: ss/ts المهارات 5، sf/tf الدروس 24، af/tb اللفظي 4) من vw المتزامن
  function grtRpt(d) {
    const done = new Set((d.results || []).map(r => r.set_id)), q = [], v = [];
    for (let i = 1; i <= 14; i++) { if (!done.has('q' + i)) q.push(i); if (!done.has('v' + i)) v.push(i); }
    let D = null; try { D = d.skills && d.skills.data ? JSON.parse(d.skills.data) : null; } catch (e) {}
    const W = new Set((D && Array.isArray(D.vw)) ? D.vw : []), miss = [];
    const has = (a, b, n) => W.has(a + ':' + n) || W.has(b + ':' + n);
    for (let n = 1; n <= 5; n++) if (!has('ss', 'ts', n)) miss.push('مهارة ' + n);
    for (let n = 1; n <= 24; n++) if (!has('sf', 'tf', n)) miss.push('درس ' + n);
    for (let n = 1; n <= 4; n++) if (!has('af', 'tb', n)) miss.push('لفظي ' + n);
    const pk = d.pk && d.pk.pkg, t90 = !q.length && !v.length, f95 = !miss.length;
    const st = ok => ok ? '<b class="okt">✓</b>' : '<b class="badt">✗</b>';
    const li = (k, v2) => `<div class="rpr"><span>${k}</span><span>${v2}</span></div>`;
    return `<section class="rpcard"><div class="rph"><h2>🛡 الضمان</h2><span class="mut">من نتائجه المحفوظة والدروس اللي شاهدها كاملة (من نسخة 126 تنزامن مع حسابه)</span></div><div class="rptbl eng-rpt">
      ${li('حل كل الأقسام والنماذج (ضمان 90)', `${st(t90)} الكمي ${14 - q.length} من 14 · اللفظي ${14 - v.length} من 14${q.length ? ` <small>(باقي الأقسام ${q.join('، ')})</small>` : ''}${v.length ? ` <small>(باقي النماذج ${v.join('، ')})</small>` : ''}`)}
      ${li('خلّص التأسيس كامل (ضمان 95)', `${st(f95)} شاهد ${33 - miss.length} من 33 درس${miss.length && miss.length <= 12 ? ` <small>(باقي: ${miss.join('، ')})</small>` : ''}`)}
      ${li('باقته', pk === 'full' ? '«التأسيس والتدريب»: ضمان 95 يشمله' : pk === 'train' ? '«التدريب»: ضمان 90 بس' : 'قبل الباقات (كل المحتوى مفتوح)')}
      </div></section>`;
  }
  // 🔤 قسم الإنجليزي في التقرير الشامل (من نفس البيانات)
  function engRpt(sk) {
    let D = null; try { D = sk && sk.data ? JSON.parse(sk.data) : null; } catch (e) {}
    const a = (D && D.adv) || {}, c = (D && D.cov) || {}; if (!a.elv && !Number.isFinite(+c.a)) return '';
    const l0 = a.elv0 || c.lv0 || a.elv || '', l1 = c.lv || a.elv || '', m = Array.isArray(c.m) ? c.m : [];
    const li = (k, v) => `<div class="rpr"><span>${k}</span><span>${v}</span></div>`;
    return `<section class="rpcard"><div class="rph"><h2>🔤 الإنجليزي</h2><span class="mut">${engStage(a)}${a.mins ? ' · ' + advMinsT(a.mins) + ' باليوم' : ''}${a.goal ? ` · هدفه ${a.goal}+` : ''}</span></div>
      <div class="rptbl eng-rpt">
        ${li('المستوى', l0 && l1 && l0 !== l1 ? `بدأ <b>${l0}</b> ووصل <b>${l1}</b> ${(c.lvh || []).map(x => `<small>(${x[0]} ${fmtDay(x[1])})</small>`).join(' ')}` : `<b>${l1 || l0 || '—'}</b>`)}
        ${c.nx ? li('للمستوى اللي بعده', `${c.nx}: قطع <b>${+c.np || 0}%</b>`) : ''}
        ${Number.isFinite(+c.a) ? li('التغطية لكلام الأسئلة', `<b>${c.a}%</b>${Number.isFinite(+c.p) && c.p !== null ? ` · الأسبوع اللي قبله ${c.p}%` : ''}`) : ''}
        ${m.length ? li('يعرف من كلمات المستويات', `الأول ${m[0]}% · الثاني ${m[1]}% · الثالث ${m[2]}%`) : ''}
        ${Number.isFinite(+c.k) ? li('كلماته', `يعرف ${c.k} · أتقن ${c.ms} · في قائمته ${c.n}`) : ''}
        ${c.pt ? li('اختبار تحديد المستوى', `${(c.pt.s || []).join(' / ')} من 12`) : ''}
        ${c.wt ? li('آخر اختبار أسبوع', `${c.wt.s} من ${c.wt.n} · ${fmtDay(engWkDay(c.wt.d))}`) : ''}
        ${li('آخر تدريب في «كلماتي»', engAgo(engLast({ cov: c })))}
      </div></section>`;
  }

  async function renderUnpaid() {
    document.title = 'ما كمّلوا الدفع | Q-Guide';
    const top = () => { app.innerHTML = admTop('unpaid'); bindCtl(); $('#admref').onclick = () => { ADM.pf = null; renderUnpaid(); }; };
    top();
    try { await admLoadStaff(); if (!isOwner()) { location.hash = '#admin'; return; } ADM.pf = await admCall({ op: 'adm_pf' }); }
    catch (e) { const a = $('#adm'); if (a) a.innerHTML = `<div class="sum">تعذّر التحميل: ${esc(e.message)}</div>`; return; }
    if (location.hash !== '#admin-unpaid') return;
    top(); paintUnpaid();
  }
  function pfCard(x) {
    const nm = x.name || (x.email ? x.email.split('@')[0] : 'عميل في سلة'), ch = [], chip = (t, cls) => ch.push(`<span class="pfc${cls ? ' ' + cls : ''}">${t}</span>`);
    const where = x.src === 'site' ? (x.stage === 'renew' ? 'اشتراكه انتهى وضغط «جدّد» وما كمّل' : 'ضغط «ادفع» في الموقع' + (x.n > 1 ? ` ${x.n} مرات` : '')) : 'وقف عند الدفع في سلة' + (x.total ? ` · <bdi>${sar(x.total)}</bdi> ريال` : '');
    if (x.paid) chip('✅ دفع واشترك', 'ok');
    if (x.mobile) chip(`📱 <bdi dir="ltr">${esc(pfLocal(x.mobile))}</bdi>${x.wa === 1 ? ' · عنده واتساب' : ''}`);
    if (x.phone && x.src !== 'salla') chip('✍️ كتب رقمه بنفسه في «وش وقّفك؟»', 'hot');
    if (x.how && PF_HOW[x.how]) chip('🔗 ' + PF_HOW[x.how]);
    if (x.mail_at) chip(x.mail_err ? '⚠️ ما وصله إيميل «وش وقّفك؟»' : '📧 وصله إيميل «وش وقّفك؟» ' + fmtD(x.mail_at), x.mail_err ? 'bad' : '');
    if (x.stop) chip('🔕 أوقف الرسائل');
    (x.why || []).slice(0, 2).forEach(w => chip('🗣 ' + esc((V_WHY[w.c] || w.c).replace(/^\S+\s/, '')) + (w.src === 'mail' ? ' (من الإيميل)' : '') + (w.t ? ` <span dir="auto">«${esc(w.t.slice(0, 80))}»</span>` : ''), 'why'));
    if (x.wa_at) chip('✓ تواصلت معه ' + fmtD(x.wa_at), 'ok');
    const ks = esc(JSON.stringify(x.ks));
    return `<div class="pfr${x.paid ? ' paid' : ''}${x.wa_at ? ' done' : ''}">
      <span class="pfi" aria-hidden="true">${x.src === 'site' ? '💳' : '🛒'}</span>
      <div class="pfx"><b>${esc(nm)}${x.sname && x.gname && x.sname !== x.gname ? ` <small>في الموقع: ${esc(x.gname)}</small>` : ''}</b>
        <small>${where} · ${fmtD(x.last || x.at)}${x.email ? ` · <bdi class="ltr">${esc(x.email)}</bdi>` : ''}</small>
        ${ch.length ? `<div class="pfcs">${ch.join('')}</div>` : ''}</div>
      <div class="pfa">${x.mobile && !x.paid ? `<a class="btn sm wa" href="https://wa.me/${esc(x.mobile)}?text=${encodeURIComponent(pfMsg(x))}" target="_blank" rel="noopener" data-pfwa="${ks}" title="تنفتح المحادثة والرسالة مكتوبة، وأنت ترسلها">💬 واتساب</a>` : ''}
        ${x.paid ? '' : x.wa_at ? `<button type="button" class="btn sm ghost" data-pfundo="${ks}">تراجع</button>` : `<button type="button" class="btn sm ghost" data-pfdone="${ks}">✓ تواصلت معه</button>`}
        <button type="button" class="btn sm ghost" data-pfhide="${ks}" data-h="${x.hide ? 1 : 0}">${x.hide ? '↩️ إظهار' : '🙈 إخفاء'}</button></div></div>`;
  }
  function paintUnpaid() {
    const W = $('#adm'), F = ADM.pf; if (!W || !F) return;
    const R = F.rows || [], open = R.filter(x => !x.paid && !x.hide), paid = R.filter(x => x.paid && !x.hide), hid = R.filter(x => x.hide && !x.paid);
    const M = F.mail || {}, tile = (ic, b, t1) => `<div class="sbt"><span class="i" aria-hidden="true">${ic}</span><b>${b}</b><span>${t1}</span></div>`;
    W.innerHTML = `<div class="stf subs pfpg">
      <div class="sbtiles n4">${tile('🛒', open.length, 'ما كمّلوا الدفع')}${tile('📱', open.filter(x => x.mobile).length, 'عندك رقمهم')}${tile('📧', R.filter(x => x.mail_at && !x.mail_err).length, 'وصلهم إيميل «وش وقّفك؟»')}${tile('✅', paid.length, 'دفعوا بعدها')}</div>
      <div class="rgsync${M.on && M.ready ? '' : ' warn'}">📧 <span><b>إيميل «وش وقّفك؟» التلقائي: ${M.on ? (M.ready ? 'شغّال' : 'شغّال، بس خدمة الإيميل مو مربوطة') : 'متوقف'}.</b> يوصل بعد ساعة من آخر ضغطة «ادفع» في الموقع، مرة وحدة لكل شخص، وما يوصل اللي تواصلت معه على واتساب ولا اللي قال لنا السبب.</span><button type="button" class="btn sm ghost" id="pfmail">${M.on ? '⏸ إيقاف' : '▶️ تشغيل'}</button></div>
      <p class="mut pfnote">سلة ترسل لنا السلة المتروكة بعد ما يتركها العميل بفترة (نفس وقت تذكير سلة)، ومعها اسمه وجواله. واللي يضغط «ادفع» في الموقع يطلع هنا خلال دقايق. زر «واتساب» يفتح المحادثة والرسالة مكتوبة، وأنت ترسلها.</p>
      <h3 class="sh">🛒 ما كمّلوا الدفع <small>${open.length}</small></h3>
      ${open.length ? `<div class="pfl">${open.map(pfCard).join('')}</div>` : '<p class="mut ohempty">ما فيه أحد الحين. أول ما أحد يترك الدفع يطلع هنا.</p>'}
      ${paid.length ? `<h3 class="sh">✅ دفعوا بعدها <small>${paid.length}</small></h3><div class="pfl">${paid.map(pfCard).join('')}</div>` : ''}
      ${hid.length ? `<details class="pfhid"><summary>🙈 المخفيين (${hid.length})</summary><div class="pfl">${hid.map(pfCard).join('')}</div></details>` : ''}
    </div>`;
    const act = async (body, msg) => { try { ADM.pf = await admCall(body); ADM.home = null; if (msg) toast(msg); paintUnpaid(); } catch (e) { toast('ما انحفظ: ' + e.message); } };
    W.querySelectorAll('[data-pfwa]').forEach(a => a.addEventListener('click', () => { const ks = JSON.parse(a.dataset.pfwa); api({ op: 'adm_pf_wa', session: auth.session, ks }).then(r => { if (r && r.ok) { ADM.pf = r; ADM.home = null; } }).catch(() => {}); }));
    W.querySelectorAll('[data-pfdone]').forEach(b => b.onclick = () => { b.disabled = true; act({ op: 'adm_pf_wa', ks: JSON.parse(b.dataset.pfdone) }, '✓ تمام، علّمته إنك تواصلت معه'); });
    W.querySelectorAll('[data-pfundo]').forEach(b => b.onclick = () => { b.disabled = true; act({ op: 'adm_pf_wa', ks: JSON.parse(b.dataset.pfundo), undo: 1 }); });
    W.querySelectorAll('[data-pfhide]').forEach(b => b.onclick = () => { b.disabled = true; act({ op: 'adm_pf_hide', ks: JSON.parse(b.dataset.pfhide), undo: b.dataset.h === '1' ? 1 : 0 }); });
    const mb = W.querySelector('#pfmail'); if (mb) mb.onclick = async () => {
      if (!await QGDlg.confirm(M.on ? 'توقف إيميل «وش وقّفك؟» التلقائي؟\nاللي يضغط «ادفع» وما يكمّل ما يوصله إيميل، وتقدر تكلّمه من هنا.' : 'تشغّل إيميل «وش وقّفك؟» التلقائي؟\nيوصل بعد ساعة من آخر ضغطة «ادفع»، مرة وحدة لكل شخص.', M.on ? { ok: '⏸ إيقاف', danger: true } : { ok: '▶️ تشغيل' })) return;
      mb.disabled = true; act({ op: 'adm_pf_set', mail: M.on ? 0 : 1 }, M.on ? '⏸ وقّفت الإيميل التلقائي' : '▶️ الإيميل التلقائي شغّال'); };
  }

  // ---------- 🎬 المقاطع: الرفع للموقع + حسابات المدرسين ----------
  async function renderVids() {
    document.title = 'المقاطع | Q-Guide';
    const top = () => { app.innerHTML = admTop('vids'); bindCtl(); $('#admref').onclick = () => { if (VUP.busy) return toast('خلّ الرفع يخلص أول'); ADM.vids = null; CMR.at = {}; renderVids(); }; };
    top();
    try { await admLoadStaff(); if (!isOwner()) { location.hash = '#admin'; return; }
      if (!ADM.vids || !VUP.busy) ADM.vids = await admCall({ op: 'adm_vids' }); }
    catch (e) { const a = $('#adm'); if (a) a.innerHTML = `<div class="sum">تعذّر التحميل: ${esc(e.message)}</div>`; return; }
    if (location.hash !== '#admin-vids') return;
    top(); paintVids();
  }
  function paintVids() {
    const W = $('#adm'), V = ADM.vids; if (!W) return;
    if (!V || !V.map) { W.innerHTML = '<div class="rgsync warn">⚠️ تعذّر قراءة حالة المقاطع. حدّث الصفحة.</div>'; return; }
    const keys = Object.keys(V.map), have = new Set(V.files || []), grp = (re) => { const k = keys.filter(x => re.test(x)); return [k.filter(x => have.has(x)).length, k.length]; };
    const G = [['📐📖', 'شرح سلمان (الأقسام والنماذج)', grp(/^[qv]:/)], ['🧱', 'تأسيس الكمي · سلمان', grp(/^s[fs]:/)], ['🧱', 'تأسيس اللفظي · عبدالله', grp(/^af:/)], ['🏋️', 'تدريب اللفظي · عبدالله', grp(/^at:/)], ['👨‍🏫', 'مقاطع طلال وايل', grp(/^t[sfbqm]:/)]];
    const views = V.views ? V.views.reduce((a, r) => a + r.n, 0) : 0, miss = keys.filter(k => /^[qv]:/.test(k) && !have.has(k));
    VUP.open = 1;
    W.innerHTML = `<div class="stf subs vidpg">
      <div class="sbtiles n${G.length + 1}">${G.map(g => `<div class="sbt vid${g[2][0] >= g[2][1] ? ' full' : ''}"><span class="i" aria-hidden="true">${g[0]}</span><b><bdi>${g[2][0]}/${g[2][1]}</bdi></b><span>${g[1]}</span></div>`).join('')}<div class="sbt vid"><span class="i" aria-hidden="true">👁</span><b>${views}</b><span>مشاهدة آخر 30 يوم</span></div></div>
      ${miss.length ? `<div class="rgsync warn">⚠️ <span>ناقص من شرح الأقسام والنماذج: <b>${miss.map(vidKeyName).join('، ')}</b>. تطلع للطلاب «⏳ قريباً» لين ترتفع (المقاطع داخل الموقع بس، ما فيه يوتيوب).</span></div>` : '<div class="rgsync">🎬 <span>شرح الأقسام والنماذج كله مرفوع. كل المشتركين يشوفون المقاطع هنا داخل الموقع، وإيميل الطالب ظاهر على المقطع.</span></div>'}
      ${cmrHtml(1)}${vupHtml(V)}</div>`;
    vupBind(W, ''); cmrBind(1); cmrLoad(1);
  }

  // ---------- ⚙️ الإعدادات والسجل ----------
  const ownPushEp = async () => { try { if (!remSupported()) return ''; const reg = await navigator.serviceWorker.getRegistration(); const sub = reg && await reg.pushManager.getSubscription(); return sub ? sub.endpoint : ''; } catch (e) { return ''; } };
  async function ownPushSub() {
    const reg = await navigator.serviceWorker.ready;
    const perm = await Notification.requestPermission(); if (perm !== 'granted') throw new Error(perm === 'denied' ? 'رفضت التنبيهات من المتصفح. اسمح بها من إعدادات الموقع (🔒 جنب الرابط).' : 'لازم توافق على التنبيهات.');
    const k = await api({ op: 'push_key', session: auth.session }); if (!k.ok) throw new Error(k.msg || 'تعذّر التفعيل');
    const key = b64uToU8(k.key); let sub = await reg.pushManager.getSubscription();
    if (sub && sub.options && sub.options.applicationServerKey) { const a = new Uint8Array(sub.options.applicationServerKey); if (a.length !== key.length || a.some((x, i) => x !== key[i])) { await sub.unsubscribe(); sub = null; } }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    await admCall({ op: 'own_push_sub', sub: sub.toJSON() }); return sub.endpoint;
  }
  const SET = { cfg: null, audit: null, errs: null, ak: '', aq: '', ep: '', life: null, ref: null, rf: null, tg: null };   // ref = «ادعُ صديقك» من الخادم · rf = التعديل قبل الحفظ
  // ---------- 🎁 «ادعُ صديقك» (المالك، صفحة الإعدادات): تشغيل/إيقاف + أيام الهدية + الأرقام + آخر الدعوات ----------
  const refDaysAr = n => n === 7 ? 'أسبوع' : n === 14 ? 'أسبوعين' : arDays(n);
  function refBox() {
    const R = SET.ref, F = SET.rf; if (!R || !F) return '<section class="setc"><h2>🎁 ادعُ صديقك</h2><p class="mut setd">تعذّر تحميل أرقام الدعوات. حدّث الصفحة.</p></section>';
    const same = F.on === R.on && F.days === R.days, K = R.kpi || {}, opt = v => `<option value="${v}"${v === F.days ? ' selected' : ''}>${refDaysAr(v)}</option>`;
    const st = r => r.why === 'renew' ? ['', '— كان مشترك قبل (ما ينحسب)'] : r.why === 'off' ? ['', '— اشترك والبرنامج موقّف'] : r.paid ? ['ok', `✓ اشترك ${fmtD(r.paid)} · ${refDaysAr(r.days)} لكل واحد${r.rok ? '' : ' · صاحب الرابط ينتظر تجديده'}`] : ['', `⏳ دخل ${fmtD(r.at)} وما اشترك`];
    const row = r => { const [c, t] = st(r); return `<li><span class="rfp"><b>${esc(r.fname || r.friend.split('@')[0])}</b><small class="ltr">${esc(r.friend)}</small></span><span class="rfby">بدعوة من <b>${esc(r.rname || r.ref.split('@')[0])}</b></span><span class="rfs ${c}">${t}</span></li>`; };
    const rows = (R.rows || []).slice(0, 40);
    return `<section class="setc" aria-labelledby="set6"><h2 id="set6">🎁 ادعُ صديقك</h2>
        <p class="mut setd">كل مشترك له رابط في صفحة «ادعُ صديقك». لو فتح صديقه الموقع من رابطه واشترك أول مرة، تنضاف الأيام للاثنين لحالها بعد الدفع.</p>
        <div class="setrow"><div class="setl"><b>البرنامج شغّال</b><small>لو وقّفته يختفي رابط الدعوة من الموقع، واللي ما اشتركوا للحين ما ياخذون شي.</small></div>
          <button type="button" class="sw${F.on ? ' on' : ''}" id="rf-on" role="switch" aria-checked="${!!F.on}" aria-label="«ادعُ صديقك»"><span></span></button></div>
        <div class="setrow"><div class="setl"><b>الهدية لكل واحد</b><small>للصديق ولصاحب الرابط، فوق اشتراكهم.</small></div>
          <label class="setv"><select id="rf-days" aria-label="أيام الهدية">${[3, 5, 7, 10, 14].concat([3, 5, 7, 10, 14].includes(F.days) ? [] : [F.days]).map(opt).join('')}</select></label></div>
        <div class="setact"><button type="button" class="btn sm" id="rf-save"${same ? ' disabled' : ''}>حفظ</button><span class="mut" id="rf-st">${same ? (R.on ? `شغّال: ${refDaysAr(R.days)} مجاناً لكل واحد.` : 'موقّف.') : 'عندك تغيير ما انحفظ.'}</span></div>
        <div class="rfk"><div><b>${K.codes || 0}</b><span>رابط انعمل</span></div><div><b>${K.inv || 0}</b><span>دخلوا من رابط</span></div><div><b>${K.paid || 0}</b><span>اشتركوا</span></div><div><b>${Math.round(K.amt || 0)}</b><span>ريال دخلت منهم</span></div><div><b>${K.given || 0}</b><span>يوم انعطى هدية</span></div></div>
        ${(R.top || []).length ? `<p class="rftop"><b>🏅 أكثر اللي جابوا مشتركين:</b> ${R.top.map(t => `${esc(t.name || t.email.split('@')[0])} (${t.n})`).join('، ')}</p>` : ''}
        ${rows.length ? `<ul class="rfl">${rows.map(row).join('')}</ul>` : '<p class="mut ohempty">ما دخل أحد من رابط دعوة للحين.</p>'}
      </section>`;
  }
  function refBind(repaint, auditReload) {
    const F = SET.rf; if (!F) return;
    const on = $('#rf-on'); if (on) on.onclick = () => { F.on = F.on ? 0 : 1; repaint(); };
    const dy = $('#rf-days'); if (dy) dy.onchange = e => { F.days = +e.target.value; repaint(); };
    const sv = $('#rf-save'); if (sv) sv.onclick = async () => {
      if (!F.on && SET.ref.on && !await QGDlg.confirm('توقّف «ادعُ صديقك»؟\nرابط الدعوة يختفي من الموقع، واللي دخلوا من رابط وما اشتركوا للحين ما ياخذون شي.', { ok: 'إيقاف', danger: true })) return;
      sv.disabled = true;
      try { SET.ref = await admCall({ op: 'adm_ref_set', on: F.on, days: F.days }); SET.rf = { on: SET.ref.on, days: SET.ref.days }; await auditReload(); toast('تم الحفظ ✓'); repaint(); }
      catch (e) { sv.disabled = false; toast('ما انحفظ: ' + e.message); } };
  }

  // ---------- 🤖 بوت كويز تيليقرام (المالك، صفحة الإعدادات): الحالة + «اربط البوت» + الأرقام ----------
  function tgBox() {
    const T = SET.tg; if (!T) return '<section class="setc"><h2>🤖 بوت تيليقرام</h2><p class="mut setd">تعذّر تحميل حالة البوت. حدّث الصفحة.</p></section>';
    const linked = T.on && T.bot && T.hook && /\/tg\/webhook$/.test(T.hook.url || ''), K = T.kpi || {}, pct = K.n ? Math.round(K.ok * 100 / K.n) + '%' : '—';
    const st = !T.on ? ['⚠️ ما فيه توكن للحين', 'أنشئ البوت من BotFather، وحط التوكن في Cloudflare باسم TG_BOT_TOKEN، وبعدها اضغط «اربط البوت».']
      : !linked ? ['🔌 التوكن موجود والبوت ما انربط', 'اضغط «اربط البوت» عشان يبدأ يرد على الطلاب.']
      : [`✓ شغّال: <a dir="ltr" href="https://t.me/${esc(T.bot.username)}" target="_blank" rel="noopener">@${esc(T.bot.username)}</a>`, 'الطلاب يفتحون الرابط ويضغطون «Start».'];
    return `<section class="setc" aria-labelledby="set7"><h2 id="set7">🤖 بوت تيليقرام</h2>
        <p class="mut setd">بوت كويز فيه ${(T.bank && T.bank.q) || 100} سؤال كمي و${(T.bank && T.bank.v) || 100} سؤال لفظي من تجميعات الدورة، وكل سؤال معه الجواب والشرح، وكل 10 أسئلة يذكّرهم بالدورة.</p>
        <div class="setrow"><div class="setl"><b>${st[0]}</b><small>${st[1]}</small>${T.hook && T.hook.err ? `<small class="tgerr">آخر خطأ من تيليقرام: ${esc(T.hook.err)}</small>` : ''}</div>
          <button type="button" class="btn sm${linked ? ' ghost' : ''}" id="tg-link"${T.on ? '' : ' disabled'}>${linked ? '🔄 اربطه من جديد' : '🔗 اربط البوت'}</button></div>
        <div class="rfk"><div><b>${K.users || 0}</b><span>دخلوا البوت</span></div><div><b>${K.week || 0}</b><span>نشطين آخر 7 أيام</span></div><div><b>${K.n || 0}</b><span>سؤال انحل</span></div><div><b>${pct}</b><span>إجابات صحيحة</span></div><div><b>${K.site || 0}</b><span>زيارة للموقع من تيليقرام (30 يوم)</span></div></div>
      </section>`;
  }
  // 💬 دعم واتساب الآلي (v118 · v120): الحالة + آخر الرسائل + «أنا أرد عليه» — API wa.js (adm_wa / adm_wa_human)
  //   mode 'web' (cf-81؛ المالك رفض ميتا 19 نوفمبر 2026) = برنامج wa-web/wa_watch.py على جهازه يفتح واتساب ويب برقم الدعم: نبض كل 5 دقايق
  //     web = {at, st: main · qr · stopped, n = ردوده اليوم, c = أسئلته لكلود اليوم}، و on = آخر نبض قبل أقل من 15 دقيقة وحالته مو qr / stopped
  //   mode 'api' أو فاضي = بوت ميتا (نايم): «ناقص في Cloudflare» + خطوات الربط
  const WA_K = { faq: '📋 جواب جاهز', menu: '📋 القائمة', ai: '🤖 المساعد', human: '🙋 تحوّل لك', 'human-wait': '⏸ ينتظرك', media: '📎 صورة/صوت', 'menu-ai-off': '📋 القائمة (المساعد مشغول)', 'menu-max': '📋 القائمة (حدّه اليومي)', in: '…' };
  // رقم جوال · غيره «t…» = محادثة باسم جهة اتصال محفوظة في جوال الدعم (البرنامج ما يشوف رقمها): بدون رقم ولا رابط واتساب، و«أنا أرد عليه» يشتغل لها من v121 (adm_wa_human ياخذ «t…» من cf-89)
  const waNum = wa => /^\d{6,15}$/.test(wa || '');
  const waT = ms => new Date(ms).toLocaleString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Riyadh' });
  function waBox() {
    const W = SET.wa; if (!W) return '<section class="setc"><h2>💬 دعم واتساب الآلي</h2><p class="mut setd">تعذّر تحميل الحالة. حدّث الصفحة.</p></section>';
    const now = Date.now(), rows = (W.rows || []).filter(r => r.kind !== 'in').slice(0, 25);
    const kpi = `<div><b>${W.users || 0}</b><span>راسلوا البوت</span></div><div><b>${W.d7 || 0}</b><span>آخر 7 أيام</span></div><div><b>${W.human || 0}</b><span>ينتظرون ردّك</span></div>`;
    return `<section class="setc" aria-labelledby="set8"><h2 id="set8">💬 دعم واتساب الآلي</h2>
        ${W.mode === 'web' ? waWebTop(W, now, kpi) : waApiTop(W, kpi)}
        ${rows.length ? `<div class="walog">${rows.map(r => waRow(r, now)).join('')}</div>` : ''}
      </section>`;
  }
  // 🖥 برنامج جهاز المالك (بدون ميتا ولا Cloudflare): وش يسوي + حالته (شغّال · يبي الرمز · واقف) + الأرقام، ومعها ردود اليوم وأسئلة كلود اليوم من آخر نبض (لو كان اليوم)
  function waWebTop(W, now, kpi) {
    const B = W.web || {}, at = Number(B.at) || 0, td = at && rDay(at) === rDay(now), beat = at ? ` آخر نبض: ${waT(at)}.` : '';
    const st = W.on ? ['✓ شغّال على جهازك: يرد على الطلاب لحاله', 'يرسل نبض كل 5 دقايق.' + beat]
      : B.st === 'qr' && now - at < 15 * 60e3 ? ['📵 واقف: واتساب ويب طلع من الحساب', 'افتح نافذة البرنامج في جهازك، وامسح الرمز من جوالك: الأجهزة المرتبطة ← ربط جهاز.' + beat]
      : ['⏹ واقف: البرنامج مو شغّال على جهازك', 'جهازك طافي أو البرنامج مقفّل. شغّله من ملف <bdi dir="ltr">start-wa</bdi> في مجلد <bdi dir="ltr">wa-web</bdi>.' + beat];
    return `<div class="mut setd">برنامج على جهازك يفتح واتساب ويب برقم الدعم، ويرد على أي طالب يراسله:<ul class="wapts">
          <li>الأسعار والباقات والاشتراك والدفع والدخول: أجوبة جاهزة بدون أي تكلفة.</li>
          <li>باقي الأسئلة يجاوبها كلود هايكو من جهازك.</li>
          <li>لو كتب «5» أو طلب يكلّم أحد: يحوّل المحادثة لك، ويخليها غير مقروءة، ويوصلك تنبيه.</li>
          <li>لو رديت أنت من جوالك على أي محادثة: يوقف الرد الآلي فيها 12 ساعة.</li></ul></div>
        <div class="setrow"><div class="setl"><b>${st[0]}</b><small>${st[1]}</small></div></div>
        <div class="rfk">${kpi}<div><b>${td ? B.n || 0 : 0}</b><span>ردود اليوم</span></div><div><b>${td ? B.c || 0 : 0}</b><span>أسئلة لكلود اليوم</span></div></div>`;
  }
  // بوت ميتا (cf-79، نايم): نفس اللوحة القديمة — الحالة + الأسرار الناقصة + خطوات الربط
  function waApiTop(W, kpi) {
    const hook = 'https://q-guide-api.nouom01.workers.dev/wa/webhook';
    const st = W.on ? ['✓ شغّال: يرد على الطلاب لحاله', 'الأسئلة المعروفة لها أجوبة جاهزة، والباقي يجاوبه المساعد من الحصة المجانية، و«5» أو «موظف» يحوّل لك.']
      : ['⚠️ ما انربط للحين', 'ناقص في Cloudflare: ' + (W.missing || []).join('، ')];
    return `<p class="mut setd">يرد على أي طالب يراسل رقم الدعم: الأسعار والباقات والاشتراك والدفع والدخول بأجوبة جاهزة (بدون أي تكلفة)، وغيرها يجاوبه المساعد من حصة اليوم المجانية. لو كتب «5» أو طلب موظف: يوقف الرد الآلي لرقمه 12 ساعة ويوصلك تنبيه.</p>
        <div class="setrow"><div class="setl"><b>${st[0]}</b><small>${esc(st[1])}</small></div></div>
        ${W.on ? `<div class="rfk">${kpi}</div>` : `<details class="wasetup"><summary>خطوات الربط (مرة وحدة)</summary><ol>
          <li>من <a href="https://developers.facebook.com/apps" target="_blank" rel="noopener">Meta for Developers</a>: أنشئ تطبيق نوعه Business وأضف له WhatsApp.</li>
          <li>اربط رقم الدعم (أو رقم جديد للبوت) من WhatsApp → API Setup، وانسخ «Phone number ID».</li>
          <li>من Business Settings → System users: أنشئ مستخدم نظام وأعطه صلاحية whatsapp_business_messaging، وطلّع له توكن دائم.</li>
          <li>من إعدادات التطبيق انسخ «App secret».</li>
          <li>في Cloudflare → Workers → q-guide-api → Settings → Variables and Secrets: أضف WA_TOKEN و WA_PHONE_ID و WA_APP_SECRET، و WA_VERIFY (أي كلمة تختارها).</li>
          <li>في WhatsApp → Configuration → Webhook: الرابط <code dir="ltr">${hook}</code> و Verify token نفس كلمة WA_VERIFY، واشترك في «messages».</li></ol></details>`}`;
  }
  // محادثة: الاسم (أو الرقم لو ما له اسم، مرة وحدة) · نوع الرد · الوقت · «أنا أرد عليه» / «رجّع الرد الآلي» لكل محادثة (v121: والمحفوظة بالاسم، API cf-89) + رابط واتساب للأرقام بس
  function waRow(r, now) {
    const num = waNum(r.wa), key = num || /^t[0-9a-z]+$/i.test(r.wa || '');
    return `<div class="wal"><div class="wah"><b${!r.name && num ? ' dir="ltr"' : ''}>${esc(r.name || (num ? '+' + r.wa : 'جهة اتصال'))}</b>${num ? (r.name ? `<small dir="ltr">+${esc(r.wa)}</small>` : '') : '<small>محفوظ في جوالك</small>'}<span class="wak">${WA_K[r.kind] || esc(r.kind)}</span><small>${waT(r.at)}</small>${key ? `<span class="wabt">
          ${r.human_until > now ? `<button type="button" class="btn sm ghost" data-wah="${esc(r.wa)}" data-on="0">🤖 رجّع الرد الآلي</button>` : `<button type="button" class="btn sm ghost" data-wah="${esc(r.wa)}" data-on="1">🙋 أنا أرد عليه</button>`}
          ${num ? `<a class="btn sm ghost" href="https://wa.me/${esc(r.wa)}" target="_blank" rel="noopener">واتساب</a>` : ''}</span>` : ''}</div>
          <p dir="auto" class="waq">${esc(r.q || '')}</p>${r.a ? `<p dir="auto" class="waa">${esc(r.a)}</p>` : ''}</div>`;
  }
  function waBind(repaint) {
    document.querySelectorAll('[data-wah]').forEach(b => b.onclick = async () => { b.disabled = true;
      try { await admCall({ op: 'adm_wa_human', wa: b.dataset.wah, on: b.dataset.on === '1' ? 1 : 0 }); SET.wa = await admCall({ op: 'adm_wa' }); toast(b.dataset.on === '1' ? '🙋 الرد الآلي واقف في هالمحادثة 12 ساعة' : '🤖 رجع الرد الآلي'); repaint(); }
      catch (e) { toast(e.message); b.disabled = false; } });
  }
  function tgBind(repaint, auditReload) {
    const b = $('#tg-link'); if (!b) return;
    b.onclick = async () => { b.disabled = true; b.textContent = '⏳ نربطه…';
      try { SET.tg = await admCall({ op: 'adm_tg_setup' }); await auditReload(); toast('🤖 البوت مربوط وشغّال'); repaint(); }
      catch (e) { toast(e.message); b.disabled = false; b.textContent = '🔗 اربط البوت'; } };
  }

  async function renderSettings() {
    document.title = 'الإعدادات والسجل | Q-Guide';
    const top = () => { app.innerHTML = admTop('settings'); bindCtl(); $('#admref').onclick = () => { SET.cfg = null; renderSettings(); }; };
    top();
    try { await admLoadStaff(); if (!isOwner()) { location.hash = '#admin'; return; }
      const [c, a, e, ep, rf, tg, wa] = await Promise.all([admCall({ op: 'adm_cfg' }), admCall({ op: 'adm_audit', kind: SET.ak }), admCall({ op: 'adm_errs' }), ownPushEp(), admCall({ op: 'adm_ref' }).catch(() => null), admCall({ op: 'adm_tg' }).catch(() => null), admCall({ op: 'adm_wa' }).catch(() => null)]);
      SET.cfg = c; SET.audit = a.rows || []; SET.errs = e.rows || []; SET.ep = ep; SET.life = Object.assign({}, c.life, { types: (c.life.types || []).slice() }); SET.ref = rf; SET.rf = rf ? { on: rf.on, days: rf.days } : null; SET.tg = tg; SET.wa = wa; }
    catch (e) { const a = $('#adm'); if (a) a.innerHTML = `<div class="sum">تعذّر التحميل: ${esc(e.message)}</div>`; return; }
    if (location.hash !== '#admin-settings') return;
    top(); paintSettings();
  }
  function paintSettings() {
    const W = $('#adm'), C = SET.cfg; if (!W || !C) return;
    const L = SET.life, sv = C.life, same = L.on === sv.on && L.grace === sv.grace && L.remind === sv.remind && L.types.slice().sort().join() === (sv.types || []).slice().sort().join();
    const opt = (v, cur, t) => `<option value="${v}"${v === cur ? ' selected' : ''}>${t}</option>`;
    const TY = [['pay', '💳 دفع إلكتروني'], ['bank', '🏦 تحويل بنكي'], ['free', '🎁 مجاني'], ['yt', '▶️ عضوية يوتيوب']];
    const mine = SET.ep && (C.push || []).some(p => SET.ep.slice(-24) === p.ep), sup = remSupported(), bk = C.backup;
    const kb = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' م.ب' : Math.max(1, Math.round(n / 1024)) + ' ك.ب';
    const q = SET.aq.trim().toLowerCase(), rows = (SET.audit || []).filter(r => !q || [r.who, r.target, r.note, (EV_T[r.kind] || [])[1]].some(v => String(v || '').toLowerCase().includes(q)));
    W.innerHTML = `<div class="setpg">
      <section class="setc" aria-labelledby="set1"><h2 id="set1">⏰ انتهاء الاشتراكات</h2>
        <p class="mut setd">كل اشتراك مدته شهر. الطالب يجدّد من الموقع قبل ما يخلص، والشهر ينضاف على موعد نهايته.</p>
        <div class="setrow"><div class="setl"><b>ذكّر الطالب بالتجديد</b><small>يطلع له شريط في الرئيسية وتنبيه على جواله (لو مفعّل التذكير).</small></div>
          <label class="setv">قبل النهاية بـ <select id="lf-rem" aria-label="التذكير قبل النهاية">${[0, 1, 2, 3, 5, 7].map(v => opt(v, L.remind, v ? arDays(v) : 'بدون تذكير')).join('')}</select></label></div>
        <div class="setrow"><div class="setl"><b>أنهِ الاشتراك لحاله لو ما جدّد</b><small>يرجع حسابه مجاني، ونتائجه وتقدّمه تبقى. لو جدّد بعدها يرجع له كل شي.</small></div>
          <button type="button" class="sw${L.on ? ' on' : ''}" id="lf-on" role="switch" aria-checked="${!!L.on}" aria-label="الإنهاء التلقائي"><span></span></button></div>
        <div class="setsub${L.on ? '' : ' off'}">
          <div class="setrow"><div class="setl"><b>المهلة بعد نهاية المدة</b><small>كم يوم نعطيه قبل ما ينتهي اشتراكه.</small></div>
            <label class="setv"><select id="lf-grace" aria-label="المهلة"${L.on ? '' : ' disabled'}>${[0, 1, 2, 3, 5, 7].map(v => opt(v, L.grace, v ? arDays(v) : 'بدون مهلة')).join('')}</select></label></div>
          <div class="setrow col"><div class="setl"><b>يطبّق على</b><small>الأنواع اللي ما تختارها تبقى لين تنهيها أنت.</small></div>
            <div class="setty" role="group" aria-label="أنواع الاشتراك">${TY.map(([k, t1]) => `<label class="${L.types.includes(k) ? 'on' : ''}"><input type="checkbox" data-ty="${k}"${L.types.includes(k) ? ' checked' : ''}${L.on || L.remind ? '' : ' disabled'}> ${t1}</label>`).join('')}</div></div>
        </div>
        <div class="setact"><button type="button" class="btn sm" id="lf-save"${same ? ' disabled' : ''}>حفظ</button><span class="mut" id="lf-st">${same ? (sv.on ? `شغّال: ينتهي الاشتراك بعد ${sv.grace ? arDays(sv.grace) + ' من' : ''} نهاية المدة.` : 'الإنهاء التلقائي مطفي: أنت تقرر من «الاشتراكات».') : 'فيه تغييرات ما انحفظت'}</span></div></section>

${refBox()}
${tgBox()}
${waBox()}
      <section class="setc" aria-labelledby="set2"><h2 id="set2">🔔 تنبيهاتك</h2>
        <p class="mut setd">يوصلك تنبيه على هذا الجهاز لما: يشترك طالب أو يجدّد · تحويل بنكي ينتظر تأكيدك · طلب مدفوع ما تفعّل · اشتراكات انتهت تلقائياً · وملخص اليوم الساعة 9 الليل.</p>
        <div class="setrow"><div class="setl"><b>${mine ? '🔔 مفعّلة على هذا الجهاز' : '🔕 مو مفعّلة على هذا الجهاز'}</b><small>${(C.push || []).length ? `مفعّلة على ${(C.push || []).length === 1 ? 'جهاز واحد' : (C.push || []).length + ' أجهزة'} من أجهزتك.` : 'ما فعّلتها على أي جهاز للحين.'}${!sup ? (isIOS() && !isStandalone() ? ' على الآيفون: أضف الموقع للشاشة الرئيسية من Safari أول.' : ' المتصفح هذا ما يدعم التنبيهات.') : ''}</small></div>
          <span class="setbtns">${mine ? '<button type="button" class="btn sm ghost" id="op-test">أرسل تنبيه تجريبي</button><button type="button" class="lnk dng" id="op-off">إيقاف</button>' : `<button type="button" class="btn sm" id="op-on"${sup ? '' : ' disabled'}>فعّل التنبيهات هنا</button>`}</span></div></section>

      <section class="setc" aria-labelledby="set3"><h2 id="set3">💾 النسخ الاحتياطي</h2>
        <p class="mut setd">كل يوم ننسخ بيانات الموقع (الطلاب، الاشتراكات، النتائج، المدفوعات…) ونحفظ آخر 14 يوم.</p>
        <div class="setrow"><div class="setl"><b>${!C.r2 ? '⚠️ التخزين مو مربوط' : bk && bk.run ? '⏳ قاعد ينسخ…' : bk && bk.done ? '✓ آخر نسخة ' + fmtD(bk.done) : 'ما فيه نسخة للحين'}</b><small>${bk && bk.done ? `${bk.files} ملف · ${kb(bk.bytes || 0)} · نسخة يوم ${esc(bk.day)}` : bk && bk.err ? esc(bk.err) : 'أول نسخة تبدأ لحالها بعد 3 الفجر.'}</small></div>
          <button type="button" class="btn sm ghost" id="bk-now"${C.r2 ? '' : ' disabled'}>انسخ الحين</button></div></section>

      <section class="setc" aria-labelledby="set4"><div class="seth"><h2 id="set4">📜 سجل الإدارة</h2><div class="tabs sm" role="tablist">${[['', 'الكل'], ['adm', 'قرارات المشرفين'], ['sys', 'النظام']].map(([k, t1]) => `<button type="button" role="tab" data-ak="${k}" class="${SET.ak === k ? 'on' : ''}" aria-selected="${SET.ak === k}">${t1}</button>`).join('')}</div></div>
        <p class="mut setd">كل قرار في اللوحة (مين سواه ومتى)، وكل اشتراك وتجديد وإنهاء تلقائي.</p>
        <div class="abar"><input id="au-q" type="search" placeholder="ابحث بالإيميل أو نوع الإجراء…" value="${esc(SET.aq)}"></div>
        ${rows.length ? `<ul class="evs full">${rows.map(evRow).join('')}</ul>` : `<p class="mut ohempty">${q ? 'لا نتائج' : 'السجل فاضي للحين. يبدأ يتسجّل من الحين.'}</p>`}</section>

      <section class="setc" aria-labelledby="set5"><div class="seth"><h2 id="set5">🐞 أخطاء الموقع</h2>${(SET.errs || []).length ? '<button type="button" class="lnk dng" id="er-clear">مسح السجل</button>' : ''}</div>
        <p class="mut setd">أخطاء صارت في متصفحات الطلاب أو في الخادم وانسجلت لحالها. الخطأ المتكرر ينحسب مرة وحدة مع عدّاده.</p>
        ${(SET.errs || []).length ? `<ul class="errs">${SET.errs.map(e => `<li><span class="errn" title="كم مرة تكرر">${e.n > 1 ? '×' + e.n : '1'}</span><span class="errx"><b class="ltr">${esc(e.msg)}</b><small>${e.src === 'site' ? 'متصفح الطالب' : e.src === 'api' ? 'الخادم' : esc(e.src)}${e.email ? ' · <span class="ltr">' + esc(e.email) + '</span>' : ''}${e.url ? ' · <span class="ltr">' + esc(e.url) + '</span>' : ''}</small></span><time>${fmtD(e.at)}</time></li>`).join('')}</ul>` : '<p class="mut ohempty">ما فيه أخطاء مسجلة 👍</p>'}</section>
    </div>`;
    const repaint = () => { const y = scrollY; paintSettings(); scrollTo({ top: y }); };
    const auditReload = async () => { try { SET.audit = (await admCall({ op: 'adm_audit', kind: SET.ak })).rows || []; } catch (e) {} };   // السجل يبيّن القرار اللي توّه انحفظ
    $('#lf-rem').onchange = e => { L.remind = +e.target.value; repaint(); };
    $('#lf-on').onclick = () => { L.on = L.on ? 0 : 1; repaint(); };
    $('#lf-grace').onchange = e => { L.grace = +e.target.value; repaint(); };
    W.querySelectorAll('[data-ty]').forEach(c => c.onchange = () => { const k = c.dataset.ty; L.types = c.checked ? L.types.concat(k) : L.types.filter(x => x !== k); repaint(); });
    $('#lf-save').onclick = async () => {
      if ((L.on || L.remind) && !L.types.length) return toast('اختر نوع اشتراك واحد على الأقل');
      if (L.on && !sv.on) { const n = ADM.home && ADM.home.kpi ? ADM.home.kpi.over : 0;
        if (!await QGDlg.confirm(`تشغّل الإنهاء التلقائي؟\nأي طالب خلصت مدته من ${L.grace ? 'أكثر من ' + arDays(L.grace) : 'اليوم'} ونوع اشتراكه من اللي اخترتها ينتهي اشتراكه لحاله خلال نص ساعة${n ? `، وفيه الحين ${nStu(n)} خلصت مدتهم` : ''}.\nتقدر ترجّع أي واحد منهم من «الاشتراكات».`, { ok: 'شغّله', danger: true })) return; }
      const b = $('#lf-save'); b.disabled = true;
      try { SET.cfg = await admCall({ op: 'adm_cfg_set', set: { life: { on: L.on, grace: L.grace, remind: L.remind, types: L.types } } }); SET.life = Object.assign({}, SET.cfg.life, { types: (SET.cfg.life.types || []).slice() }); ADM.home = null; ADM.life = SET.cfg.life; await auditReload(); toast('✓ انحفظ'); repaint(); }
      catch (e) { b.disabled = false; toast('ما انحفظ: ' + e.message); } };
    const on = $('#op-on'); if (on) on.onclick = async () => { on.disabled = true; on.textContent = 'جارٍ التفعيل…';
      try { SET.ep = await ownPushSub(); SET.cfg = await admCall({ op: 'adm_cfg' }); ADM.home = null; toast('🔔 التنبيهات مفعّلة على هذا الجهاز'); repaint(); } catch (e) { toast(e.message); on.disabled = false; on.textContent = 'فعّل التنبيهات هنا'; } };
    const ts = $('#op-test'); if (ts) ts.onclick = async () => { ts.disabled = true; try { const r = await api({ op: 'own_push_test', session: auth.session, endpoint: SET.ep }); toast(r.ok ? 'أرسلنا تنبيه تجريبي، بيوصلك خلال ثواني' : (r.msg || 'تعذّر الإرسال')); if (r.error === 'gone' || r.error === 'not subscribed') { SET.cfg = await admCall({ op: 'adm_cfg' }); repaint(); } } catch (e) { toast('تعذّر الإرسال'); } ts.disabled = false; };
    const of = $('#op-off'); if (of) of.onclick = async () => { of.disabled = true; try { await admCall({ op: 'own_push_unsub', endpoint: SET.ep }); SET.cfg = await admCall({ op: 'adm_cfg' }); ADM.home = null; toast('أوقفنا تنبيهاتك على هذا الجهاز'); repaint(); } catch (e) { of.disabled = false; toast(e.message); } };
    $('#bk-now').onclick = async () => { const b = $('#bk-now'); b.disabled = true; let r = null;
      try { for (let i = 0; i < 12; i++) { b.textContent = '⏳ ينسخ…' + (r && r.run && r.run.files ? ' ' + r.run.files + ' ملف' : ''); r = await admCall({ op: 'adm_backup_now' }); if (!r.backup || !r.backup.run) break; }
        SET.cfg = r; ADM.home = null; await auditReload(); toast(r.backup && r.backup.done ? '💾 خلص النسخ الاحتياطي' : 'النسخ بدأ وبيكمل لحاله'); repaint(); }
      catch (e) { toast('تعذّر النسخ: ' + e.message); b.disabled = false; b.textContent = 'انسخ الحين'; } };
    refBind(repaint, auditReload); tgBind(repaint, auditReload); waBind(repaint);
    W.querySelectorAll('[data-ak]').forEach(b => b.onclick = async () => { SET.ak = b.dataset.ak; try { SET.audit = (await admCall({ op: 'adm_audit', kind: SET.ak })).rows || []; } catch (e) {} repaint(); });
    $('#au-q').oninput = e => { SET.aq = e.target.value; const pos = e.target.selectionStart; repaint(); const i = $('#au-q'); i.focus(); i.setSelectionRange(pos, pos); };
    const ec = $('#er-clear'); if (ec) ec.onclick = async () => { if (!await QGDlg.confirm('تمسح سجل الأخطاء؟', { ok: 'مسح', danger: true })) return; try { await admCall({ op: 'adm_err_clear' }); SET.errs = []; ADM.home = null; await auditReload(); toast('انمسح السجل'); repaint(); } catch (e) { toast(e.message); } };
  }

  // ---------- ⬆️ رفع المقاطع للموقع: المالك (كل المقاطع، في «💳 الاشتراكات») والمدرس (مقاطعه هو، «🎬 مقاطعي») — ملف MP4 لكل مقطع، بالأجزاء مع نسبة التقدّم ----------
  const VUP = { busy: 0, st: {}, miss: [], open: 0 };   // st[ملف] = {p: 0..1, err} · miss = ملفات ما عرفنا مقطعها من اسمها · open = صندوق المالك مفتوح
  // المجموعات بالترتيب: سلمان الفرج — تأسيس الكمي (مهارات الوحدة 0 ss + الدروس sf) · تدريب الكمي q · تدريب اللفظي v | عبدالله الشمراني — تأسيس اللفظي af · التدريب على النماذج at
  const VUP_G = { ss: '🧱 سلمان الفرج · التأسيس: الوحدة 0 (مهارات قبل التأسيس)', sf: '🧱 سلمان الفرج · التأسيس (قواعد الكمي)', q: '📐 سلمان الفرج · تدريب الكمي', v: '📖 سلمان الفرج · تدريب اللفظي', af: '🧱 عبدالله الشمراني · التأسيس', at: '🏋️ عبدالله الشمراني · التدريب (النماذج)',
    ts: '🧱 طلال وايل · تأسيس الكمي: الوحدة 0 (مهارات قبل التأسيس)', tf: '🧱 طلال وايل · تأسيس الكمي (قواعد الكمي)', tb: '🧱 طلال وايل · تأسيس اللفظي', tq: '📐 طلال وايل · تدريب الكمي', tm: '📖 طلال وايل · تدريب اللفظي' };
  const VUP_GT = { ss: '🧱 التأسيس · مهارات قبل التأسيس', sf: '🧱 التأسيس · دروس قواعد الكمي', q: '📐 التدريب · أقسام الكمي', v: '📖 التدريب · نماذج اللفظي', af: '🧱 التأسيس · دروس اللفظي', at: '🏋️ التدريب',
    ts: '🧱 التأسيس · مهارات قبل التأسيس', tf: '🧱 التأسيس · دروس قواعد الكمي', tb: '🧱 التأسيس · دروس اللفظي', tq: '📐 التدريب · أقسام الكمي', tm: '📖 التدريب · نماذج اللفظي' };   // «🎬 مقاطعي» (بدون اسم المدرس)
  const VUP_O = { ss: 0, sf: 10, q: 100, v: 200, af: 300, at: 400, ts: 500, tf: 510, tb: 600, tq: 700, tm: 800 };
  const vupLabel = (g, n) => g === 'at' ? (abdOf(n) ? abdOf(n).p + '. ' + abdPart(abdOf(n).s, 1) : 'at:' + n) : g === 'ss' || g === 'ts' ? 'المهارة ' + n + '. ' + QR_S[n - 1][0] : g === 'sf' || g === 'tf' ? n + '. ' + QR_L[n - 1][0] : g === 'af' || g === 'tb' ? n + '. ' + PART_AR[n] : (g === 'v' || g === 'tm') && n === 15 ? 'الأسئلة الجديدة' : (g === 'q' || g === 'tq' ? 'القسم ' : 'النموذج ') + n;
  function vupSlots(V) { const M = (V && V.map) || {}, objs = (V && V.objects) || [];
    return Object.keys(M).map(k => { const f = M[k], o = objs.find(x => x.key === f), m = /^([a-z]+):(\d+)$/.exec(k);
      if (!m || VUP_O[m[1]] == null) return null;
      const at = m[1] === 'at' ? abdOf(m[2]) : null;   // 🏋️ v136: تدريب عبدالله جزء جزء، وعنوان لكل نموذج
      return { k, f, g: m[1], sg: at ? 'at' + at.m : m[1], label: vupLabel(m[1], +m[2]), size: o ? o.size : 0, ord: VUP_O[m[1]] + (at ? +m[2] / 1000 : +m[2]) }; }).filter(Boolean).sort((a, b) => a.ord - b.ord); }
  // نعرف المقطع من اسم الملف: Lesson 7 (تأسيس الكمي) / Section 3 / Model 7 / Extra Questions… — teach = المدرس في «🎬 مقاطعي»؛ عند المالك «عبدالله/الشمراني» في الاسم = مقاطع عبدالله
  const VUP_AF = [[/analog|تناظر/, 1], [/sentence|completion|إكمال|اكمال|الجمل/, 2], [/contextual|context|سياق|الخطأ|الخطا/, 3], [/reading|comprehension|استيعاب|المقروء|مقروء/, 4]];
  function vupGuess(name, teach) { const n = name.toLowerCase().replace(/[_\-–|｜⧸/]+/g, ' ');
    const abd = teach ? teach === 'abdullah' : /shamrani|shmrani|shamrany|الشمراني|عبدالله|abdullah|abdallah/.test(n); let m;
    if (teach ? teach === 'talal' : /talal|طلال|anzi|العنزي/.test(n)) {   // 👨‍🏫 طلال: اسمه في الملف (أو صفحته «مقاطعي») → مقاطعه هو
      m = /(?:skill|مهارة|المهارة)\s*0?(\d)\b/.exec(n); if (m && +m[1] >= 1 && +m[1] <= QR_S.length) return 'talal/s' + m[1].padStart(2, '0') + '.mp4';
      m = /(?:lesson|درس)\s*0?(\d{1,2})\b/.exec(n); if (m && +m[1] >= 1 && +m[1] <= QR_L.length) return 'talal/f' + m[1].padStart(2, '0') + '.mp4';
      m = /(?:section|sec|قسم)\s*0?(\d{1,2})\b/.exec(n); if (m && +m[1] >= 1 && +m[1] <= 14) return 'talal/q' + m[1].padStart(2, '0') + '.mp4';
      if (/(extra|new)\s*(questions?|15)\b|الأسئلة الجديدة|الاسئلة الجديدة|أسئلة جديدة|اسئلة جديدة|(?:model|نموذج)\s*15\b/.test(n)) return 'talal/m15.mp4';
      m = /(?:model|نموذج)\s*0?(\d{1,2})\b/.exec(n); if (m && +m[1] >= 1 && +m[1] <= 14) return 'talal/m' + m[1].padStart(2, '0') + '.mp4';
      for (const [re, i] of VUP_AF) if (re.test(n)) return 'talal/b' + i + '.mp4';
      return ''; }
    if (abd) {   // 👨‍🏫 عبدالله: «Model 3 Part 2» / «Model 3 - 2» / «النموذج 3 الجزء 2» = تدريبه (v136: جزء جزء) · Analogy… = دروس التأسيس
      m = /(?:model|نموذج)\s*0?(\d{1,2})\b/.exec(n);
      if (m && +m[1] >= 1 && +m[1] <= 14) { const pp = /(?:part|جزء|الجزء|p)\s*0?(\d)\b/.exec(n.slice(m.index + m[0].length)) || /^\s+0?(\d)\b/.exec(n.slice(m.index + m[0].length));
        return pp && abdOf(+m[1] * 10 + +pp[1]) ? 'shamrani/m' + m[1].padStart(2, '0') + '-' + pp[1] + '.mp4' : ''; }
      for (const [re, i] of VUP_AF) if (re.test(n)) return 'shamrani/f' + i + '.mp4';
      return ''; }
    if (/(extra|new)\s*(questions?|15)\b|الأسئلة الجديدة|الاسئلة الجديدة|أسئلة جديدة|اسئلة جديدة|(?:model|نموذج)\s*15\b/.test(n)) return 'v/m15.mp4';
    m = /(?:skill|مهارة|المهارة)\s*0?(\d)\b/.exec(n); if (m && +m[1] >= 1 && +m[1] <= QR_S.length) return 'salman/s' + m[1].padStart(2, '0') + '.mp4';   // 🧱 الوحدة 0: Skill 3
    m = /(?:lesson|درس)\s*0?(\d{1,2})\b/.exec(n); if (m && +m[1] >= 1 && +m[1] <= QR_L.length) return 'salman/f' + m[1].padStart(2, '0') + '.mp4';   // 🧱 تأسيس الكمي: Lesson 7
    m = /(?:section|sec|قسم)\s*0?(\d{1,2})\b/.exec(n); if (m && +m[1] >= 1 && +m[1] <= 14) return 'q/s' + m[1].padStart(2, '0') + '.mp4';
    m = /(?:model|نموذج)\s*0?(\d{1,2})\b/.exec(n); if (m && +m[1] >= 1 && +m[1] <= 14) return 'v/m' + m[1].padStart(2, '0') + '.mp4';
    if (!teach) for (const [re, i] of VUP_AF) if (re.test(n)) return 'shamrani/f' + i + '.mp4';   // المالك: دروس تأسيس اللفظي باسمها (مثل قبل)
    return ''; }
  const vupMB = b => '<bdi dir="ltr">' + (b >= 1e9 ? (b / 1e9).toFixed(2) + ' GB' : b >= 1e7 ? Math.round(b / 1e6) + ' MB' : (b / 1e6).toFixed(1) + ' MB') + '</bdi>';
  // 👑 مين يرفع مقاطع كل مدرس (حساب واحد لكل مدرس من المشرفين) — يطلع له «🎬 مقاطعي»
  function vupTeachSet(V) {
    const L = V.staff || [], sel = t => `<select data-teach="${t}" aria-label="حساب ${TEACHERS.find(x => x.id === t).name}"><option value="">— محد</option>${L.map(x => `<option value="${esc(x.email)}"${x.teach === t ? ' selected' : ''}>${esc(x.name || x.email.split('@')[0])} · ${esc(x.email)}</option>`).join('')}</select>`;
    return `<div class="vteach"><div><b>👨‍🏫 المدرسين يرفعون مقاطعهم بأنفسهم</b><span class="mut">اختر حساب كل مدرس من المشرفين: يطلع له «🎬 مقاطعي» ويرفع مقاطعه هو بس (التأسيس والتدريب).</span></div>
      <label><span>سلمان الفرج</span>${sel('salman')}</label><label><span>عبدالله الشمراني</span>${sel('abdullah')}</label><label><span>طلال وايل</span>${sel('talal')}</label></div>`;
  }
  function vupHtml(V, mine) {
    if (!V || !V.map) return '';
    const S = vupSlots(V), up = S.filter(x => x.size).length, G = mine ? VUP_GT : VUP_G;
    const cell = x => { const st = VUP.st[x.f] || {}, run = st.p != null && st.p < 1 && !st.err;
      return `<div class="vslot${x.size ? ' ok' : ''}${run ? ' run' : ''}${st.err ? ' bad' : ''}" data-f="${x.f}"><b title="${esc(x.label)}">${x.label}</b>
        <small>${st.err ? '⚠️ ' + esc(st.err) : run ? 'يرتفع… ' + Math.round(st.p * 100) + '%' : x.size ? '✓ ' + vupMB(x.size) : 'ناقص'}</small>
        <i class="pg" aria-hidden="true"><span style="width:${run ? Math.round(st.p * 100) : x.size ? 100 : 0}%"></span></i>
        <label class="vfile" title="${x.size ? 'استبدل الملف' : 'اختر ملف المقطع'}">${x.size ? 'تغيير' : 'اختر'}<input type="file" accept="video/mp4,.mp4" hidden data-one="${x.f}"${VUP.busy ? ' disabled' : ''}></label></div>`; };
    const bar = `<div class="vupbar"><label class="btn sm${VUP.busy ? ' dis' : ''}">📁 اختر عدة ملفات<input type="file" accept="video/mp4,.mp4" multiple hidden id="vupmany"${VUP.busy ? ' disabled' : ''}></label><span class="mut${VUP.miss.length && !VUP.busy ? ' vmiss' : ''}" id="vupst">${VUP.busy ? 'جاري الرفع…' : VUP.miss.length ? '⚠️ ما عرفت مقطع: ' + esc(VUP.miss.slice(0, 3).join('، ')) + (VUP.miss.length > 3 ? '…' : '') + '. ارفعه من زر «اختر» حق مقطعه.' : ''}</span></div>`;
    const gh = x => G[x.g] + (x.sg !== x.g ? ' · النموذج ' + x.sg.slice(2) : '');   // 🏋️ تدريب عبدالله: عنوان لكل نموذج
    const grid = `<div class="vupgrid">${S.map((x, i) => (i === 0 || S[i - 1].sg !== x.sg ? `<h4 class="vgh">${gh(x)} <small><bdi>${S.filter(y => y.sg === x.sg && y.size).length}/${S.filter(y => y.sg === x.sg).length}</bdi></small></h4>` : '') + cell(x)).join('')}</div>`;
    if (mine) return `<section class="vup mine"><p class="mut">اختر ملفات مقاطعك (MP4)، ونعرف كل ملف من اسمه (${mine === 'salman' ? 'Lesson 3، Section 7، Model 2…' : mine === 'abdullah' ? 'Analogy، Reading، Model 5 Part 2…' : 'Analogy، Reading، Model 5…'})، أو اختر لكل مقطع ملفه. المقطع يطلع للطلاب أول ما يخلص رفعه، فخلّ الصفحة مفتوحة لين يخلص.</p>${bar}${grid}</section>`;
    return `<details class="vup" open><summary>⬆️ رفع المقاطع للموقع <small><bdi>${up}/${S.length}</bdi></small></summary>${vupTeachSet(V)}
      <p class="mut">اختر ملفات المقاطع (MP4) من جهازك، ونعرف كل ملف من اسمه (Lesson 3 = تأسيس الكمي، Section 3، Model 7، Analogy… ومقاطع عبدالله أو طلال لو اسمه في الملف)، أو اختر لكل مقطع ملفه. خلّ الصفحة مفتوحة لين يخلص الرفع.</p>${bar}${grid}</details>`;
  }
  function vupBind(W, teach) {
    const V = teach ? MYV : ADM.vids;
    const det = W.querySelector('details.vup'); if (det) det.ontoggle = () => { VUP.open = det.open ? 1 : 0; };
    const many = W.querySelector('#vupmany'); if (many) many.onchange = () => { const L = [...many.files], plan = [], miss = [];
      const ok = new Set(vupSlots(V).map(x => x.f));
      L.forEach(f => { const g = vupGuess(f.name, teach); if (g && ok.has(g)) plan.push([f, g]); else miss.push(f.name); });
      VUP.miss = miss; if (!plan.length) { vupRepaint(); if (miss.length) toast('ما عرفت مقطع هالملفات من أسمائها. ارفع كل واحد من زر «اختر» حق مقطعه.'); return; }
      vupRun(plan, V); };
    W.querySelectorAll('[data-one]').forEach(i => i.onchange = () => { if (i.files[0]) { VUP.miss = []; vupRun([[i.files[0], i.dataset.one]], V); } });
    W.querySelectorAll('select[data-teach]').forEach(sel => sel.onchange = async () => {   // 👑 حساب المدرس
      sel.disabled = true;
      try { const r = await admCall({ op: 'adm_staff_teach', teach: sel.dataset.teach, email: sel.value }); if (ADM.vids) ADM.vids.staff = r.staff; toast(sel.value ? '✓ انحفظ: يطلع له «🎬 مقاطعي» أول ما يحدّث الصفحة' : '✓ انحفظ'); }
      catch (e) { toast('ما انحفظ: ' + e.message); }
      vupRepaint(); });
  }
  const vupRepaint = () => admRepaint();
  async function vupRun(plan, V) {
    if (!plan.length || VUP.busy) return; VUP.busy = 1; VUP.open = 1;
    plan.forEach(([, f]) => VUP.st[f] = { p: 0 }); vupRepaint();
    let ok = 0;
    for (const [file, key] of plan) {
      try { const size = await vupFile(file, key, p => { VUP.st[key].p = p; const c = document.querySelector(`.vslot[data-f="${key}"]`); if (c) { c.classList.add('run'); c.querySelector('small').textContent = 'يرتفع… ' + Math.round(p * 100) + '%'; c.querySelector('.pg span').style.width = Math.round(p * 100) + '%'; } });
        VUP.st[key] = { p: 1 }; ok++;
        V.objects = (V.objects || []).filter(o => o.key !== key).concat([{ key, size }]); const sk = Object.keys(V.map).find(k => V.map[k] === key); if (sk && (V.files || (V.files = [])).indexOf(sk) < 0) V.files.push(sk);
      } catch (e) { VUP.st[key] = { err: String(e.message || e).slice(0, 60) }; }
      vupRepaint();
    }
    VUP.busy = 0; vupRepaint(); toast((ok === plan.length ? `✓ انرفع ${ok === 1 ? 'مقطع واحد' : ok === 2 ? 'مقطعين' : ok + ' مقاطع'}` : `انرفع ${ok} من ${plan.length}. اللي ما انرفع جرّبه مرة ثانية.`) + (VUP.miss.length ? ` · وفيه ${VUP.miss.length === 1 ? 'ملف' : VUP.miss.length + ' ملفات'} ما عرفت مقطعه` : ''));
  }
  // ---------- 💬 تعليقات الطلاب تحت المقاطع: المدرس في «🎬 مقاطعي» (مقاطعه بس) · المالك في «🎬 المقاطع» (كل المقاطع) — op cm_recent ----------
  // كل تعليق يفتح المقطع عنده (#watch-… + CM_GO) والرد يصير هناك. «ينتظر رد» = تعليق طالب ما رد عليه المدرس ولا الفريق (آخر 90 يوم).
  const CMR = { d: {}, at: {}, w: 1, ld: 0, full: 0 };   // d[w] = آخر رد من الخادم لكل تبويب (1 = ينتظر رد · 0 = الكل) · full = عرض كل الصفوف (أول 12 بس قبله)
  const cmVidName = v => { const m = /^([a-z]+):(\d+)$/.exec(v || '') || [], k = m[1], n = +m[2], X = TK[k]; if (!k || (!X && !YT[k])) return v || '';
    const it = vidList(k).find(x => x.n === n), T = TEACHERS[X ? X.t : 0];
    return `${T ? T.name : ''} · ${X ? X.head : k === 'q' ? '📐 شرح الكمي' : '📖 شرح اللفظي'} · ${X && X.tab === 'f' ? n + '. ' : ''}${it ? it.label : n}`; };
  const cmRc = n => n === 1 ? 'رد واحد' : n === 2 ? 'ردين' : n <= 10 ? n + ' ردود' : n + ' رد';
  function cmrHtml(own) {
    if (CMR.o !== own) Object.assign(CMR, { o: own, d: {}, at: {}, full: 0 });   // «مقاطعي» (مقاطعه) و«المقاطع» (كلها) ما يتشاركون نفس الحفظ
    const D = CMR.d[CMR.w], wait = CMR.d[1] ? CMR.d[1].wait : CMR.d[0] ? CMR.d[0].wait : 0;
    const tab = (w, t) => `<button type="button" role="tab" data-cmw="${w}" class="${CMR.w === w ? 'on' : ''}" aria-selected="${CMR.w === w}">${t}</button>`;
    const row = c => { const m = /^([a-z]+):(\d+)$/.exec(c.v) || [], wt = c.r === 's' && !c.ans;
      return `<li><a class="cmri${wt ? ' wait' : ''}" href="#watch-${m[1]}${m[2]}" data-cmgo="${c.id}">${cmAv(c, 36)}<span class="cmrx"><span class="cmrm"><b>${esc(cmWho(c))}</b><small>${esc(cmVidName(c.v))} · ${cmAgo(c.at)}</small></span><span class="cmrq" dir="auto">${esc(c.x)}</span></span>
        <span class="cmrst">${wt ? '<span class="cmwt">ينتظر رد</span>' : c.ans ? '<span class="cmok">✓ انرد عليه</span>' : ''}${c.rc ? `<small>💬 ${cmRc(c.rc)}</small>` : ''}</span></a></li>`; };
    const body = !D ? '<div class="cmld"><div class="spin"></div></div>' : D.err ? `<p class="mut cmr0">${esc(D.err)}</p>`
      : !D.items.length ? `<p class="mut cmr0">${CMR.w ? 'ما فيه تعليقات تنتظر رد 👌' : 'ما فيه تعليقات على المقاطع آخر 90 يوم.'}</p>`
      : `<ul class="cmrl">${(CMR.full ? D.items : D.items.slice(0, 12)).map(row).join('')}</ul>${!CMR.full && D.items.length > 12 ? `<button type="button" class="btn sm ghost cmmore" id="cmrall">عرض الكل (${D.items.length})</button>` : ''}`;
    return `<section class="cmr" id="cmr" aria-labelledby="cmrh"><div class="cmrhd"><h2 id="cmrh">💬 تعليقات الطلاب</h2>
        <div class="cmrt" role="tablist" aria-label="عرض التعليقات">${tab(1, `${own ? 'ينتظر رد' : 'ينتظر ردّك'}${wait ? ` <small>${wait}</small>` : ''}`)}${tab(0, 'الكل')}</div></div>
      <p class="mut cmrd">${own ? 'أسئلة الطلاب وتعليقاتهم تحت كل المقاطع (آخر 90 يوم). اضغط على التعليق يفتح المقطع عنده، ورد من هناك: ردك يطلع باسم «فريق Q-Guide»، وفي مقاطعك أنت باسمك وشارة «المدرس».' : 'أسئلة الطلاب وتعليقاتهم تحت مقاطعك (آخر 90 يوم). اضغط على التعليق يفتح المقطع عنده، ورد من هناك: ردك يطلع باسمك وشارة «المدرس».'}</p>${body}</section>`;
  }
  function cmrBind(own) {
    const S = $('#cmr'); if (!S) return;
    S.querySelectorAll('[data-cmw]').forEach(b => { b.onclick = () => { CMR.w = +b.dataset.cmw; CMR.full = 0; cmrPaint(own); cmrLoad(own); }; });
    const all = S.querySelector('#cmrall'); if (all) all.onclick = () => { CMR.full = 1; cmrPaint(own); };
    S.querySelectorAll('[data-cmgo]').forEach(a => { a.onclick = () => { try { sessionStorage.setItem(CM_GO, a.dataset.cmgo); } catch (e) {} }; });
  }
  function cmrPaint(own) { const S = $('#cmr'); if (!S) return; S.outerHTML = cmrHtml(own); cmrBind(own); }
  async function cmrLoad(own, force) {
    const w = CMR.w; if (CMR.ld || (!force && CMR.d[w] && Date.now() - (CMR.at[w] || 0) < 60e3)) return;
    CMR.ld = 1; let r = null; try { r = await api({ op: 'cm_recent', session: auth.session, wait: w }); } catch (e) {}
    CMR.ld = 0; CMR.at[w] = Date.now();
    CMR.d[w] = r && r.ok ? r : { err: (r && r.msg) || 'تعذّر تحميل التعليقات. حدّث الصفحة.', items: [] };
    if (r && r.ok) { if (CMR.d[1 - w]) CMR.d[1 - w].wait = r.wait; if (!own && auth.cmw !== r.wait) { auth.cmw = r.wait; lsSet(LS.auth, auth); cmwBadge(); } }
    cmrPaint(own);
    if (CMR.w !== w) cmrLoad(own);   // غيّر التبويب وهو يحمّل
  }
  // ---------- 🎬 «مقاطعي»: المدرس (سلمان الفرج · عبدالله الشمراني) يرفع مقاطعه بنفسه — التأسيس والتدريب ----------
  let MYV = null;
  async function renderMyVids() {
    document.title = 'مقاطعي | Q-Guide';
    app.innerHTML = topbar(`<span class="ttl">🎬 مقاطعي</span><span class="sp"></span>`, `<a class="ib" href="#" title="الرئيسية">→</a>`) + `<main class="wrap myv" id="myv"><div class="center"><div class="spin" style="margin:0 auto"></div></div></main>`;
    bindCtl();
    if (!MYV || !VUP.busy) { try { const r = await api({ op: 'teach_vids', session: auth.session }); if (!r.ok) throw new Error(r.msg || r.error || 'تعذّر'); MYV = r; }
      catch (e) { const w = $('#myv'); if (w) w.innerHTML = `<div class="center mut">${esc(e.message || 'تعذّر تحميل مقاطعك')}</div>`; return; } }
    paintMyVids();
  }
  function paintMyVids() {
    const W = $('#myv'); if (!W || !MYV) return;
    const t = TEACHERS.find(x => x.id === MYV.teach) || { name: '', href: '#sharh' }, S = vupSlots(MYV), up = S.filter(x => x.size).length;
    W.innerHTML = `<div class="tphead"><span class="tav" aria-hidden="true">${esc(t.name[0] || '🎬')}</span><div class="tphx"><h1>مقاطع ${t.name}</h1>
      <p>ارفع مقطع كل درس أو قسم أو نموذج، ويطلع للطلاب في صفحتك أول ما يخلص رفعه. انرفع <bdi>${up}</bdi> من <bdi>${S.length}</bdi> · <a class="lnk2" href="${t.href}">👨‍🏫 صفحتي عند الطلاب</a></p></div></div>${cmrHtml(0)}${vupHtml(MYV, MYV.teach)}`;
    vupBind(W, MYV.teach); cmrBind(0); cmrLoad(0);
  }
  async function vupFile(file, key, onp) {
    const base = window.QG.API.replace(/\/$/, '') + '/vup', H = { 'x-qg-ses': auth.session }, J = Object.assign({ 'content-type': 'application/json' }, H);
    const post = async b => { const r = await (await fetch(base, { method: 'POST', headers: J, body: JSON.stringify(b) })).json(); if (!r.ok) throw new Error(r.msg || r.error || 'تعذّر'); return r; };
    if (!/\.mp4$/i.test(file.name) && file.type !== 'video/mp4') throw new Error('الملف لازم يكون MP4');
    const c = await post({ op: 'create', key }), PART = 32 * 1024 * 1024, parts = [];
    try {
      for (let i = 0, n = 1; i < file.size; i += PART, n++) {
        const blob = file.slice(i, Math.min(file.size, i + PART)); let r = null;
        for (let t = 0; ; t++) { try { r = await (await fetch(`${base}?key=${encodeURIComponent(key)}&id=${encodeURIComponent(c.id)}&n=${n}`, { method: 'PUT', headers: H, body: blob })).json(); if (r.ok) break; throw new Error(r.msg || r.error || 'part'); }
          catch (e) { if (t >= 3) throw e; await new Promise(z => setTimeout(z, 1500 * (t + 1))); } }
        parts.push({ n: r.n, etag: r.etag }); onp(Math.min(.99, (i + blob.size) / file.size));
      }
      const d = await post({ op: 'done', key, id: c.id, parts }); onp(1); return d.size;
    } catch (e) { post({ op: 'abort', key, id: c.id }).catch(() => {}); throw e; }
  }
  function refreshSubTab() {   // تبويب «💳 نوع الاشتراك» ما عليه عدّاد (المقاطع صارت داخل الموقع)
    const a = document.querySelector('.atabs a[href="#admin-subs"]'); if (a) a.innerHTML = '<span class="i" aria-hidden="true">💳</span> <span class="l">الاشتراكات</span>';
  }
  async function renderMembers() {
    document.title = 'إضافة يدوية | Q-Guide';
    const top = () => { app.innerHTML = admTop('members'); bindCtl(); $('#admref').onclick = () => { ADM.members = null; renderMembers(); }; };
    top();
    try { await admLoadStaff(); if (!isOwner()) { location.hash = '#admin'; return; } if (!ADM.members) ADM.members = (await admCall({ op: 'adm_members_list' })).members; }
    catch (e) { const a = $('#adm'); if (a) a.innerHTML = `<div class="sum">تعذّر التحميل: ${esc(e.message)}</div>`; return; }
    if (location.hash !== '#admin-members') return;
    top(); paintMembers();
  }
  async function admMemberRemove(email) {
    if (!await QGDlg.confirm('حذف اشتراك ' + email + '؟\nيطلع من الموقع فوراً وما يقدر يدخل مرة ثانية إلا إذا أضفته من جديد.', { ok: 'حذف الاشتراك', danger: true })) return false;
    try { const r = await admCall({ op: 'adm_members_remove', email }); toast(r.inSheet ? 'تم الحذف — بس الإيميل مسجّل في الشيت فيقدر يدخل منه' : 'تم حذف الاشتراك'); ADM.members = null; return true; } catch (e) { toast(e.message); return false; }
  }
  function paintMembers(res) {
    const W = $('#adm'); if (!W) return; const M = ADM.members || []; const q = ADM.mq.trim().toLowerCase();
    const list = M.filter(x => !q || [x.email, x.typed, x.name, x.display].some(v => String(v || '').toLowerCase().includes(q)));
    const st = x => x.banned ? '<span class="rbdg ban">⛔ محظور</span>' : x.ended ? '<span class="rbdg ban">⛔ اشتراكه منتهي</span>' : x.logins ? '<span class="rbdg viewer">✓ دخل الموقع</span>' : '<span class="rbdg wait">لم يدخل بعد</span>';
    const row = x => `<div class="srow"><span class="c-st">${avatarHtml(x.avatar, x.display || x.name || x.email, 40)}<span class="who"><b>${esc(x.display || x.name || x.email.split('@')[0])}</b><small class="ltr">${esc(x.typed || x.email)}</small></span></span>
      <span class="rl">${st(x)}</span>
      <span class="meta"><small>أضافه ${esc((x.added_by || '').split('@')[0])} · ${fmtD(x.added_at)}</small><small>آخر دخول: <b>${x.lastLogin ? fmtD(x.lastLogin) : '—'}</b></small>${x.inSheet ? '<small>📊 مسجّل في الشيت أيضاً</small>' : ''}</span>
      <span class="c-act"><button class="btn sm danger" data-mrm="${esc(x.email)}">حذف</button></span></div>`;
    const G = [['restored', '↩️ كان اشتراكهم منتهي ورجع', 'ok'], ['added', '✓ أُضيفوا ويقدرون يدخلون الحين', 'ok'], ['updated', '✎ كانوا مضافين وتحدّث اسمهم', 'ok'], ['exists', 'مضافين من قبل', ''], ['sheet', 'مسجّلين في الشيت أصلاً — ما يحتاجون إضافة', ''], ['staff', 'مشرفين — يدخلون بدون إضافة', ''], ['banned', '⛔ محظورين — فك الحظر من تبويب الطلاب أولاً', 'bad'], ['invalid', 'إيميلات غير صحيحة', 'bad']];
    const resHtml = res ? `<div class="mres">${G.filter(([k]) => res[k] && res[k].length).map(([k, t, c]) => `<div class="${c}"><b>${t} <small>${res[k].length}</small></b><span dir="ltr">${res[k].map(esc).join(' · ')}</span></div>`).join('')}</div>` : '';
    W.innerHTML = `<div class="stf">
      <form class="sadd" id="madd" autocomplete="off"><h3>➕ إضافة مشتركين</h3>
        <div class="sgrid"><label class="wide"><span>إيميلات Google — كل إيميل في سطر، وتقدر تكتب اسم الطالب بعد الإيميل</span><textarea id="m_em" rows="5" dir="ltr" spellcheck="false" placeholder="ahmed@gmail.com أحمد محمد&#10;sara@gmail.com"></textarea></label></div>
        <div class="sroles" role="radiogroup" aria-label="نوع اشتراكهم">${[['free', '🎁 مجاني', 'هدية أو استثناء، بدون دفع'], ['bank', '🏦 تحويل بنكي', 'حوّل لك المبلغ على حسابك']].map(([v, b, t]) => `<label class="ropt"><input type="radio" name="m_sub" value="${v}" ${(ADM.msub === 'bank' ? 'bank' : 'free') === v ? 'checked' : ''}><span><b>${b}</b><small>${t}</small></span></label>`).join('')}</div>
        <div class="sroles" role="radiogroup" aria-label="باقتهم">${[['train', '📦 التدريب · شهر', 'كل شي ما عدا التأسيس'], ['full', '📦 التأسيس والتدريب · شهرين', 'كل المحتوى مع دروس التأسيس']].map(([v, b, t]) => `<label class="ropt"><input type="radio" name="m_pkg" value="${v}" ${(ADM.mpkg === 'full' ? 'full' : 'train') === v ? 'checked' : ''}><span><b>${b}</b><small>${t}</small></span></label>`).join('')}</div>
        <div class="acts"><button class="btn gold" type="submit" id="m_go" disabled>إضافة</button><span class="mcnt" id="m_cnt"></span></div>
        ${resHtml}
        <p class="mnote">مدة الاشتراك تبدأ من الحين: شهر لباقة «التدريب» وشهرين لباقة «التأسيس والتدريب»، وتقدر تغيّر الباقة أو التاريخ بعدين من «الاشتراكات». يدخلون الموقع فوراً بنفس إيميل Google، وما يحتاج تضيفهم في الشيت. المذكرة تطلع لهم داخل الموقع (التفاعلية والمحلولة).</p></form>
      <h3 class="sh">المضافون من اللوحة <small>${M.length}</small></h3>
      ${M.length > 8 ? `<div class="abar"><input id="mq" type="search" placeholder="ابحث بالاسم أو الإيميل…" value="${esc(ADM.mq)}"></div>` : ''}
      <div class="slist">${list.length ? list.map(row).join('') : `<div class="sempty">${M.length ? 'لا نتائج' : 'ما أضفت أحد بعد — اكتب الإيميلات فوق واضغط «إضافة».'}</div>`}</div></div>`;
    const ta = $('#m_em'), go = $('#m_go'), cnt = $('#m_cnt');
    const upd = () => { ADM.draft = ta.value; const p = parseMembers(ta.value); go.disabled = !p.items.length;
      go.textContent = p.items.length > 1 ? `إضافة ${p.items.length} إيميلات` : 'إضافة';
      cnt.innerHTML = !ta.value.trim() ? '<span class="mut">اكتب إيميل أو أكثر</span>' : (p.items.length ? `<span class="ok">${p.items.length === 1 ? 'إيميل واحد جاهز' : p.items.length === 2 ? 'إيميلين جاهزين' : p.items.length + ' إيميلات جاهزة'}</span>` : '') + (p.bad.length ? `<span class="bad">${p.bad.length === 1 ? 'سطر واحد' : p.bad.length + ' أسطر'} بدون إيميل صحيح</span>` : ''); };
    ta.value = ADM.draft; ta.oninput = upd; upd();
    $('#madd').onsubmit = async e => {
      e.preventDefault(); const p = parseMembers(ta.value); if (!p.items.length) return;
      go.disabled = true; go.textContent = 'جارٍ الإضافة…';
      const sub = ((W.querySelector('input[name=m_sub]:checked') || {}).value) || 'free'; ADM.msub = sub;
      const pkg = ((W.querySelector('input[name=m_pkg]:checked') || {}).value) === 'full' ? 'full' : 'train'; ADM.mpkg = pkg;   // 📦 الباقة: التدريب (شهر) أو التأسيس والتدريب (شهرين)
      try { const r = await admCall({ op: 'adm_members_add', items: p.items, sub, pkg });
        ADM.draft = p.bad.join('\n'); ADM.members = (await admCall({ op: 'adm_members_list' })).members; ADM.list = null; ADM.subs = null;
        toast(r.added.length ? 'تمت الإضافة ✓' : r.restored && r.restored.length ? '↩️ رجع اشتراكهم ✓' : 'ما فيه إيميلات جديدة'); app.innerHTML = admTop('members'); bindCtl(); $('#admref').onclick = () => { ADM.members = null; renderMembers(); }; paintMembers(r);
      } catch (err) { toast(err.message); upd(); }
    };
    const mq = $('#mq'); if (mq) mq.oninput = e => { ADM.mq = e.target.value; const pos = e.target.selectionStart; paintMembers(res); const i = $('#mq'); i.focus(); i.setSelectionRange(pos, pos); };
    W.querySelectorAll('[data-mrm]').forEach(b => b.onclick = async () => { if (await admMemberRemove(b.dataset.mrm)) { ADM.list = null; renderMembers(); } });
  }

  // i18n:on
  // ---------- ⏳ موعد الاختبار + العدّادات ----------
  const EXAM_LS = 'qg_exam', TRIPX_LS = 'qg_trip_x', DAYMS = 864e5;
  function examGet() { const e = lsGet(EXAM_LS, null); return e && /^\d{4}-\d{2}-\d{2}$/.test(e.d || '') ? e : null; }
  function examAt(e) { e = e || examGet(); if (!e) return 0; const [y, m, d] = e.d.split('-').map(Number); const [hh, mm] = String(e.t || '08:00').split(':').map(Number); return new Date(y, m - 1, d, hh || 0, mm || 0).getTime(); }
  const day0 = t => { const d = new Date(t || Date.now()); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const dayDiff = (a, b) => Math.round((day0(b) - day0(a)) / DAYMS);   // كم يوم تقويمي من a إلى b
  const addDays = (t, n) => { const d = new Date(day0(t)); d.setDate(d.getDate() + n); return d.getTime(); };
  const fmtDay = t => new Date(t).toLocaleDateString(EN ? 'en-GB' : 'ar-SA-u-ca-gregory-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' });
  const fmtTime = t => new Date(t).toLocaleTimeString(EN ? 'en-US' : 'ar-SA-u-nu-latn', { hour: 'numeric', minute: '2-digit' });
  const byDays = n => EN ? 'by ' + enN(n, 'day', 'days') : n === 1 ? 'بيوم' : n === 2 ? 'بيومين' : `بـ${n} ${n <= 10 ? 'أيام' : 'يوم'}`;   // i18n:skip
  const p2 = n => String(n).padStart(2, '0');
  function cdParts(ms) { const s = Math.max(0, Math.floor(ms / 1000)); return { d: Math.floor(s / 86400), h: Math.floor(s % 86400 / 3600), m: Math.floor(s % 3600 / 60), s: s % 60 }; }
  // عدّاد كبير (مربعات) أو صغير (أيام + ساعات:دقائق:ثواني) — يتحدّث كل ثانية
  function cdHtml(at, small) {
    const p = cdParts(at - Date.now());
    if (small) return _T`<span class="cds" data-cd="${at}"><b data-u="d">${p.d}</b><small>يوم</small><span class="hms" dir="ltr" data-u="hms">${p2(p.h)}:${p2(p.m)}:${p2(p.s)}</span></span>`;
    return _T`<div class="cd" data-cd="${at}" role="timer" aria-label="باقي ${p.d} يوم على اختبارك"><span class="cdu"><b data-u="d">${p.d}</b><small>يوم</small></span><span class="cdu"><b data-u="h">${p2(p.h)}</b><small>ساعة</small></span><span class="cdu"><b data-u="m">${p2(p.m)}</b><small>دقيقة</small></span><span class="cdu sec"><b data-u="s">${p2(p.s)}</b><small>ثانية</small></span></div>`;
  }
  setInterval(() => {
    const els = document.querySelectorAll('[data-cd]'); if (!els.length) return; const now = Date.now();
    els.forEach(el => { const p = cdParts(+el.dataset.cd - now); el.querySelectorAll('[data-u]').forEach(b => { const u = b.dataset.u; const v = u === 'd' ? String(p.d) : u === 'hms' ? `${p2(p.h)}:${p2(p.m)}:${p2(p.s)}` : p2(p[u]); if (b.textContent !== v) b.textContent = v; }); });
  }, 1000);
  function examMsg(dl) {   // dl = أيام تقويمية حتى يوم الاختبار
    if (dl < 0) return _T('إن شاء الله أبدعت في اختبارك 🎉 حدّث الموعد إذا عندك اختبار جديد');
    if (dl === 0) return _T('اليوم اختبارك! ثق في تدريبك، وبالتوفيق 🤲');
    if (dl === 1) return _T('بكرة اختبارك: راجع أخطاءك بهدوء ونم بدري');
    if (dl <= 7) return _T('الأسبوع الأخير: ركّز على أخطائك والاختبارات المحاكية');
    if (dl <= 21) return _T('المرحلة المهمة: كل يوم تذاكر فيه يفرق في درجتك');
    return _T('وقتك يكفي إذا مشيت على خطة. الاستمرار أهم من الكمية');
  }
  function fitInfo(end, exT) {   // نهاية الخطة مقابل يوم الاختبار
    const gap = dayDiff(end, exT);
    if (gap >= 1) return { c: 'ok', gap, t: _T`تخلص قبل اختبارك ${byDays(gap)}`, s: _T`✓ قبل اختبارك ${byDays(gap)}` };
    if (gap === 0) return { c: 'warn', gap, t: _T('تخلص يوم اختبارك نفسه'), s: _T('⚠ تخلص يوم اختبارك') };
    return { c: 'bad', gap, t: _T`تخلص بعد اختبارك ${byDays(-gap)}`, s: _T`⚠ بعد اختبارك ${byDays(-gap)}` };
  }
  // نافذة تحديد موعد الاختبار
  function examDlg() {
    return new Promise(res => {
      const ex = examGet(); const box = document.createElement('div'); box.className = 'modal';
      box.innerHTML = _T`<div class="m exm" role="dialog" aria-modal="true" aria-labelledby="exh"><h3 id="exh">🎯 موعد اختبارك</h3>
        <p class="mut">حدّد موعد اختبار القدرات، ونعرض لك عدّاد تنازلي في الصفحة الرئيسية ونعلّم لك الخطة اللي تلحق قبله.</p>
        <div class="exf"><label><span>التاريخ</span><input type="date" id="exd" min="${dayKey()}" value="${ex ? ex.d : ''}" dir="ltr"></label><label><span>الوقت <small>(اختياري)</small></span><input type="time" id="ext" value="${ex ? ex.t || '08:00' : '08:00'}" dir="ltr"></label></div>
        <div class="acts"><button class="btn" id="exok">حفظ الموعد</button><button class="btn ghost" id="exno">إلغاء</button>${ex ? _T('<span class="sp"></span><button class="lnk" id="exdel">حذف الموعد</button>') : ''}</div></div>`;
      document.body.appendChild(box);
      const close = v => { box.remove(); document.removeEventListener('keydown', onK); res(v); };
      const onK = e => { if (e.key === 'Escape') close(false); };
      document.addEventListener('keydown', onK);
      box.addEventListener('click', e => { if (e.target === box) close(false); });
      $('#exno').onclick = () => close(false);
      const del = $('#exdel'); if (del) del.onclick = () => { lsSet(EXAM_LS, { d: '', up: Date.now() }); skillsPushSoon(1500); toast(_T('تم حذف موعد الاختبار')); close(true); };
      $('#exok').onclick = () => {
        const d = $('#exd').value, t = $('#ext').value || '08:00';
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { toast(_T('اختر تاريخ الاختبار')); $('#exd').focus(); return; }
        const at = examAt({ d, t }); if (at < Date.now() - DAYMS) { toast(_T('التاريخ اللي اخترته مضى')); return; }
        lsSet(EXAM_LS, { d, t, up: Date.now() }); lsDel(TRIPX_LS); skillsPushSoon(1500); toast(_T('تم حفظ موعد اختبارك ✓')); close(true);
      };
      setTimeout(() => { const i = $('#exd'); if (i) i.focus(); }, 60);
    });
  }
  function bindExam(root, after) { (root || document).querySelectorAll('[data-exam]').forEach(b => b.onclick = async () => { if (await examDlg()) after(); }); }

  // ---------- 📅 خطة المذاكرة ----------
  // كل مهمة = شاهد مقطع الشرح ثم حل نفس القسم هنا في المنصة (حل القسم هو نفسه اختبار المقطع)
  const pq = i => ({ k: 'q', set: 'q' + i, t: _T`كمي Section ${i}: شاهد المقطع ثم حل القسم ${i}` });
  const pv = i => ({ k: 'v', set: 'v' + i, t: _T`لفظي Model ${i}: شاهد المقطع ثم حل النموذج ${i}` });
  const WQ = ['#t-wrong-q', _T('أخطائي في الكمي')], WV = ['#t-wrong-v', _T('أخطائي في اللفظي')];
  const pr = (t, links, m) => ({ k: 'r', t, links: links || [], m: m || 60 });
  // 🔁 آخر الأيام مراجعة على الـ14 قسم كمي والـ14 نموذج لفظي (الخطط ما فيها اختبارات محاكية)
  const rng = (a, b) => `<bdi dir="ltr">${a}–${b}</bdi>`;
  const RQ = (a, b, m) => pr(_T`مراجعة الكمي، الأقسام ${rng(a, b)}: أعد حل الأسئلة اللي أخطأت فيها`, [WQ], m);
  const RV = (a, b, m) => pr(_T`مراجعة اللفظي، النماذج ${rng(a, b)}: أعد حل الأسئلة اللي أخطأت فيها`, [WV], m);
  const FINAL = m => [[RQ(1, 7, m), RV(1, 7, m)], [RQ(8, 14, m), RV(8, 14, m)]];   // آخر يومين
  const taskMin = t => t.k === 'q' || t.k === 'v' ? 60 : t.k === 'r' ? t.m : 0;
  const durLabel = m => { const h = Math.round(m / 30) / 2, w = Math.floor(h), half = h % 1 ? ' ونص' : '';   // i18n:skip
    if (EN) return !h ? 'Rest' : !w ? '≈ 30 min' : '≈ ' + (h % 1 ? h + ' hours' : enN(w, 'hour', 'hours'));
    return !h ? 'راحة' : !w ? '≈ 30 دقيقة' : '≈ ' + (w === 1 ? 'ساعة' : w === 2 ? 'ساعتين' : w + (w <= 10 ? ' ساعات' : ' ساعة')) + half; };   // i18n:skip
  const timed = d => { d.forEach(x => { if (x.tasks[0].k !== 'rest') x.time = durLabel(x.tasks.reduce((s, t) => s + taskMin(t), 0)); }); return d; };
  // أيام مذاكرة متتالية: [كم قسم كمي، كم نموذج لفظي] لكل يوم، بالترتيب ومتداخلة (كمي، لفظي، كمي…)
  function studyDays(counts) { const d = []; let q = 1, v = 1;
    counts.forEach(([nq, nv], j) => { const t = []; for (let i = 0; i < Math.max(nq, nv); i++) { if (i < nq) t.push(pq(q++)); if (i < nv) t.push(pv(v++)); } d.push({ n: j + 1, tasks: t }); });
    return d; }
  const PCONT = _T('14 مقطع كمي · 14 مقطع لفظي · مراجعة للأقسام كلها آخر الخطة');
  const PLANS = [
    { id: 'strong', name: _T('الخطة القوية'), days: 7, daily: _T('حوالي 4 إلى 5 ساعات يومياً'), fit: _T('للي اختباره بعد أسبوع'), content: PCONT, rev: 1,
      build() { const d = studyDays([[3, 2], [2, 3], [3, 2], [2, 3], [2, 2], [2, 2]]);
        d.push({ n: 7, tasks: [RQ(1, 14, 90), RV(1, 14, 90)] }); return timed(d); } },
    { id: 'intense', name: _T('الخطة المكثفة'), days: 14, daily: _T('حوالي ساعتين إلى 3 ساعات يومياً'), fit: _T('للي اختباره قريب'), content: PCONT, rev: 2,
      build() { const d = studyDays([[2, 1], [1, 1], [1, 1], [1, 2], [1, 1], [1, 1], [2, 1], [1, 1], [1, 1], [1, 2], [1, 1], [1, 1]]);
        FINAL(90).forEach((t, j) => d.push({ n: 13 + j, tasks: t })); return timed(d); } },
    { id: 'balanced', name: _T('الخطة المتوازنة'), days: 19, daily: _T('حوالي ساعتين يومياً · يوم راحة كل أسبوع'), fit: _T('الأنسب لأغلب الطلاب'), content: PCONT, star: true, rev: 2,
      build() { const d = [], W = n => Math.ceil(n / 7); let k = 1;
        const study = n => { d.push({ n, tasks: [pq(k), pv(k)], w: W(n) }); k++; }, rest = n => d.push({ n, time: _T('راحة'), tasks: [{ k: 'rest', t: _T('يوم راحة: استرجع نشاطك') }], w: W(n) });
        for (let n = 1; n <= 5; n++) study(n);
        d.push({ n: 6, tasks: [pr(_T('مراجعة: أعد حل الأسئلة اللي أخطأت فيها هالأسبوع'), [WQ, WV])], w: 1 }); rest(7);
        for (let n = 8; n <= 13; n++) study(n); rest(14);
        for (let n = 15; n <= 17; n++) study(n);
        FINAL(60).forEach((t, j) => d.push({ n: 18 + j, tasks: t, w: 3 })); return timed(d); } },
    { id: 'relaxed', name: _T('الخطة المريحة'), days: 28, daily: _T('حوالي ساعتين يومياً: يوم مذاكرة ويوم مراجعة خفيفة'), fit: _T('للي عنده دوام أو مدرسة'), content: PCONT, rev: 2,
      build() { const d = [], W = n => Math.ceil(n / 7);
        for (let k = 1; k <= 12; k++) { const n = 2 * k - 1;
          d.push({ n, tasks: [pq(k), pv(k)], w: W(n) });
          d.push({ n: n + 1, tasks: [pr(_T('مراجعة خفيفة: أعد حل أخطاء أمس وراجع ملاحظاتك'), [WQ, WV], 30)], w: W(n + 1) }); }
        d.push({ n: 25, tasks: [pq(13), pv(13)], w: 4 }, { n: 26, tasks: [pq(14), pv(14)], w: 4 });
        FINAL(60).forEach((t, j) => d.push({ n: 27 + j, tasks: t, w: 4 })); return timed(d); } },
  ];
  const PLAN_LS = 'qg_plan', PSEEN_LS = 'qg_plan_seen';
  function planState() { return lsGet(PLAN_LS, { id: '', done: {} }); }
  const planUp = p => (p && (p.up || p.started)) || 0;
  function planSave(st) { st.up = Date.now(); lsSet(PLAN_LS, st); skillsPushSoon(2500); remCtx(); }
  // بنية الخطط: 2 = بدون اختبارات محاكية + القسم 14 من الكمي + مراجعة آخر الأيام (sv يمشي مع علامات الخطة وين ما انحفظت)
  const PLAN_SV = 2;
  // تبدأ خطة (أو ترجع لخطة قديمة بعلاماتها)
  function planStart(id) { const a = lsGet('qg_plan_all', {})[id]; planSave(Object.assign({ id, started: Date.now(), mv: 1, lg: [] }, !a ? { done: {}, sv: PLAN_SV } : a.mv ? { done: a.done || {}, sv: a.sv } : { done: a })); }
  function planInfo(plan, st) {   // تواريخ الخطة + موقعك منها + نسبة الإنجاز
    planMig(plan, st);
    const days = plan.build(), done = st.done || {};
    const start = day0(st.started || Date.now()), end = addDays(start, plan.days - 1), today = day0();
    // المهمة تنعلّم ✓ لحالها: حل القسم كامل · يوم الراحة لما يجي تاريخه · المراجعة يعلّمها الطالب
    const auto = (d, t) => t.set ? !!progGet(t.set).done : t.k === 'rest' ? addDays(start, d.n - 1) <= today : false;
    const tDone = (d, i) => !!(done[d.n] && done[d.n][i]) || auto(d, d.tasks[i]);
    const dayDone = d => d.tasks.every((t, i) => tDone(d, i));
    const nDone = days.filter(dayDone).length, cur = days.find(d => !dayDone(d)) || null;
    const work = []; days.forEach(d => d.tasks.forEach((t, i) => { if (t.k !== 'rest') work.push(tDone(d, i)); }));
    const pct = work.length ? Math.round(work.filter(Boolean).length * 100 / work.length) : 0;
    const tn = dayDiff(start, today) + 1, expect = Math.min(plan.days, tn);   // tn = رقم يوم «اليوم» في الخطة حسب التاريخ (يطلع برا 1..days قبل/بعد الخطة)
    // متأخر = أيام قبل اليوم ما خلصت · خلّص مهام اليوم = ماشي على الجدول · متقدم = خلّص أيام بعد اليوم
    return { days, done, auto, tDone, dayDone, nDone, cur, start, end, tn, exp: expect, pct, lag: !cur ? 0 : cur.n > expect ? Math.min(0, expect + 1 - cur.n) : expect - cur.n, left: dayDiff(today, end) };
  }
  // قبل البنية 2: وين كانت مهام الكمي واللفظي في كل يوم (عشان العلامات اليدوية تنتقل لنفس القسم، وعلامات المراجعات والاختبارات القديمة تنشال)
  function planOldSets(id) {
    const M = {}, qv = n => ['q' + n, 'v' + n];
    if (id === 'strong') { for (let i = 1; i <= 6; i++) M[i] = ['q' + (2 * i - 1), 'v' + (2 * i - 1), 'q' + 2 * i, 'v' + 2 * i]; M[7] = ['q13', 'v13', 'v14']; }
    else if (id === 'intense') { for (let i = 1; i <= 13; i++) M[i] = qv(i); M[14] = ['', 'v14']; }
    else if (id === 'balanced') { [1, 2, 3, 4, 5, 8, 9, 10, 11, 12, 15, 16, 17].forEach((n, j) => M[n] = qv(j + 1)); M[18] = ['', 'v14']; }
    else if (id === 'relaxed') { for (let k = 1; k <= 14; k++) M[2 * k - 1] = k <= 13 ? qv(k) : ['', 'v14']; }
    return M;
  }
  function planRemap(id, done) {
    const old = planOldSets(id), keep = {}, plan = PLANS.find(p => p.id === id), nd = {};
    Object.keys(done || {}).forEach(n => Object.keys(done[n] || {}).forEach(i => { const s = (old[n] || [])[+i]; if (s && done[n][i]) keep[s] = 1; }));
    if (plan) plan.build().forEach(d => d.tasks.forEach((t, i) => { if (t.set && keep[t.set]) (nd[d.n] = nd[d.n] || {})[i] = 1; }));
    return nd;
  }
  function planMig(plan, st) {   // مرة وحدة لكل خطة محفوظة بالبنية القديمة (فيها اختبارات محاكية)
    if (!st.id || st.sv === PLAN_SV) return;
    st.done = planRemap(st.id, st.done); st.sv = PLAN_SV; st.mv = 1; st.lg = []; lsSet(PLAN_LS, st); skillsPushSoon(2500);
  }
  // روابط المهمة: المقطع + حل القسم (مع تقدّمك فيه) · المراجعة: أخطاؤك والقوانين
  function taskSolve(t, cls) {
    if (t.set) {
      const p = progGet(t.set), ans = Object.keys(p.a || {}).length, nm = SET_NAME(t.set);
      const tot = manifest ? ((manifest[t.k === 'q' ? 'quant' : 'verbal'] || []).find(s => s.id === t.set) || {}).n : 0;
      const lab = p.done ? `✓ ${nm}${p.best != null ? ` <small>${p.best}%</small>` : ''}` : ans ? _T`كمّل ${nm} <small>${ans}${tot ? '/' + tot : ''}</small>` : _T`حل ${nm}`;
      return `<a class="${cls} ${p.done ? 'ok' : ''}" href="#${t.set}">${lab}</a>`;
    }
    return (t.links || []).map(l => `<a class="${cls}" href="${l[0]}">${l[1]}</a>`).join('');
  }
  function taskLinks(t) {
    const y = t.set ? ytFor(t.set) : null;
    return (y && !y.soon ? _T`<a class="go yt" href="${y.url}"${ytTip()}>${vIcon()}<span>المقطع</span><small>${y.dur}</small></a>` : '') + taskSolve(t, 'go');
  }
  // بطاقة «رحلتك للاختبار» في الرئيسية: عدّاد الاختبار + مهمة اليوم من الخطة
  function tripHtml() {
    const ex = examGet(), exT = ex ? examAt(ex) : 0, now = Date.now();
    const st = planState(), plan = PLANS.find(p => p.id === st.id) || null;
    // المشترك اللي ما حدّد موعده ولا اختار خطة: بطاقة مرشده تحت تسأله عن الموعد والوقت والهدف وتبدأ له الخطة، فما نكرر عليه نفس الطلب مرتين
    if (!ex && !plan && !isFree() && advPick().a.some(x => /data-adv="setup"/.test(x.act || ''))) return '';
    if (!ex && !plan) return lsGet(TRIPX_LS, 0) ? '' : _T`<div class="trip invite"><span class="tr-i" aria-hidden="true">⏳</span><span class="tr-t"><b>متى اختبارك؟</b> حدّد الموعد ونعرض لك عدّاد تنازلي، ونقترح لك خطة مذاكرة تلحق قبله.</span><span class="tr-b"><button class="btn sm" data-exam>حدّد الموعد</button><a class="btn sm ghost" href="#plan">خطط المذاكرة</a></span><button class="tr-x" id="trx" title="إخفاء" aria-label="إخفاء">✕</button></div>`;
    let h = _T('<section class="trip" aria-label="موعد اختبارك وخطتك">');
    if (ex) {
      const dl = dayDiff(now, exT), live = exT > now;
      h += _T`<div class="tr-ex"><div class="tr-l"><span class="tr-k">${live ? (dl === 0 ? _T('⏳ اختبارك اليوم بعد') : _T('⏳ باقي على اختبارك')) : dl === 0 ? _T('🤲 اليوم اختبارك') : _T('🎓 كان اختبارك')}</span><span class="tr-d">${fmtDay(exT)}، الساعة ${fmtTime(exT)} <button class="lnk" data-exam>تعديل</button></span><span class="tr-m">${examMsg(dl)}</span></div>${live ? cdHtml(exT) : ''}</div>`;
    }
    if (plan) {
      const I = planInfo(plan, st);
      if (!I.cur) h += _T`<div class="tr-pl"><span class="tr-pi" aria-hidden="true">🎉</span><div class="tr-pt"><span>خلّصت <b>${plan.name}</b> كاملة${ex && exT > now ? _T('. الحين راجع أخطاءك لين يجي اختبارك') : ''}.</span></div><a class="tr-go" href="#plan">الخطة</a></div>`;
      else {
        const links = I.cur.tasks.map(t => t.k === 'rest' ? _T('<span class="tchip rest">😴 يوم راحة</span>') : taskSolve(t, 'tchip')).join('');
        const fit = ex && exT > now ? fitInfo(I.end, exT) : null;
        const tags = `<span>${I.left >= 0 ? _T('تخلص') : _T('كانت تخلص')} ${fmtDay(I.end)}</span>` + (fit ? `<span class="fit ${fit.c}">${fit.s}</span>` : I.left > 0 ? _T`<span>باقي ${dLabel(I.left)}</span>` : '') + (I.lag > 0 ? _T`<span class="fit warn">متأخر ${I.lag === 1 && !EN ? _T('يوم') : dLabel(I.lag)} عن الجدول</span>` : '') + (ex ? '' : _T('<button class="lnk" data-exam>حدّد موعد اختبارك</button>'));
        const ahead = I.cur.n > I.tn;   // خلّص مهام اليوم، وهذي مهام الأيام الجاية
        h += _T`<div class="tr-pl"><span class="tr-pi" aria-hidden="true">📅</span><div class="tr-pt"><span>${ahead ? _T`<b>خلّصت مهام اليوم ✓</b> <span class="mut">(الجاي: اليوم ${I.cur.n} من ${plan.days})</span>` : _T`<b>خطتك اليوم</b> <span class="mut">(اليوم ${I.cur.n} من ${plan.days})</span>`}</span><span class="tr-lk">${links}</span><small class="tr-end">${tags}</small></div><a class="tr-go" href="#plan">افتح الخطة</a></div>`;
      }
    } else h += _T`<div class="tr-pl"><span class="tr-pi" aria-hidden="true">📅</span><div class="tr-pt"><span>ما اخترت خطة مذاكرة. <a href="#plan">اختر خطة تلحق قبل اختبارك</a></span></div></div>`;
    return h + '</section>';
  }
  let planPctShown = null, planArrive = [], planTok = 0;
  const planCalm = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  function renderPlan(o) {
    o = o || {};
    document.title = _T('خطة المذاكرة | Q-Guide');
    if (!manifest) fetch('/p/data/manifest.json').then(r => r.json()).then(m => { if (!manifest) { manifest = m; if (location.hash === '#plan') renderPlan({ keep: 1 }); } }).catch(() => {});
    const st = planState(); const plan = PLANS.find(p => p.id === st.id) || null;
    app.innerHTML = topbar(_T`<span class="ttl">📅 خطة المذاكرة</span><span class="sp"></span>`, _T`<a class="ib" href="#" title="الرئيسية">→</a>`) + `<main class="wrap" id="planwrap"></main>`;
    bindCtl();
    const W = $('#planwrap'), now = Date.now();
    const ex = examGet(), exT = ex ? examAt(ex) : 0, live = exT > now;
    if (!plan) {   // اختيار الخطة
      const today = day0(), endOf = p => addDays(today, p.days - 1);
      let rec = null;
      if (live) { const fits = PLANS.filter(p => dayDiff(endOf(p), exT) >= 1); rec = fits.length ? fits.reduce((a, b) => b.days > a.days ? b : a) : PLANS[0]; }
      const dl = live ? dayDiff(now, exT) : 0;
      W.innerHTML = _T`<div class="hero"><div><h1>اختر الخطة اللي تناسب وقتك</h1><p>كل خطة تمشي على مقاطع الشرح (14 كمي و14 لفظي): تشاهد المقطع ثم تحل قسمه هنا في المنصة، وآخر أيامها مراجعة على الأقسام والنماذج كلها. تقدر تغيّر الخطة في أي وقت.</p></div></div>
        <div class="exrow"><span class="exi" aria-hidden="true">🎯</span><div class="ext">${ex ? _T`<b>اختبارك ${fmtDay(exT)}</b><span>${live ? (dl ? _T`باقي ${dLabel(dl)}. علّمنا لك بالنجمة ⭐ الخطة اللي تلحق قبله` : _T('اختبارك اليوم! بالتوفيق')) : _T('الموعد المحفوظ مضى. حدّثه إذا عندك اختبار جديد')}</span>` : _T`<b>متى اختبارك؟</b><span>حدّد الموعد ونعلّم لك الخطة اللي تلحق قبله، ونعرض لك عدّاد تنازلي</span>`}</div><button class="btn sm ${ex ? 'ghost' : ''}" data-exam>${ex ? _T('تعديل الموعد') : _T('حدّد الموعد')}</button></div>
        <div class="plans">${PLANS.map(p => { const star = rec ? p === rec : !live && p.star; const end = endOf(p); const f = live ? fitInfo(end, exT) : null;
          return _T`<button class="pcard ${star ? 'star' : ''} ${f && f.c !== 'ok' ? 'late' : ''}" data-p="${p.id}">${star ? `<span class="pstar">⭐ ${rec ? _T('الأنسب لموعد اختبارك') : _T('الأنسب لأغلب الطلاب')}</span>` : ''}<span class="pn">${p.name}</span><span class="pdays">${p.days} يوماً</span><span class="pm">⏱ ${p.daily}</span><span class="pm">🔁 ${p.rev === 1 ? _T('آخر يوم') : _T('آخر يومين')} مراجعة للـ14 قسم والـ14 نموذج</span><span class="pm">🎯 ${p.fit}</span><span class="pm">🏁 تخلص ${fmtDay(end)}</span>${f ? `<span class="pfit ${f.c}">${f.c === 'ok' ? '✓' : '⚠'} ${f.t}</span>` : ''}<span class="btn">ابدأ هذه الخطة</span></button>`; }).join('')}</div>
        ${rec && dayDiff(endOf(rec), exT) < 1 ? _T`<div class="pverd bad">⚠ باقي على اختبارك ${dl ? dLabel(dl) : _T('أقل من يوم')} بس، وأقصر خطة 7 أيام. ابدأ بالخطة القوية وركّز على الأقسام اللي تحس إنك أضعف فيها.</div>` : ''}
        <div class="sum" style="margin-top:16px;text-align:start"><b>طريقة المذاكرة:</b> شاهد المقطع كاملاً ثم حل القسم نفسه هنا في المنصة مباشرة • اقرأ شرح كل سؤال أخطأت فيه، وأخطاؤك تنحفظ لك تلقائياً في «مراجعة أخطائي» • المهام تنعلّم ✓ لحالها لما تحل القسم • إذا فاتك يوم كمّل من مكانك ولا تحاول تعوّض يومين في يوم.</div>`;
      W.querySelectorAll('.pcard').forEach(b => b.onclick = () => { planStart(b.dataset.p); renderPlan(); });
      bindExam(W, () => renderPlan({ keep: 1 }));
      return;
    }
    const I = planInfo(plan, st), { days, done, cur } = I, tok = ++planTok, calm = planCalm();
    // ✅ الأيام اللي خلصت تنزل تحت في «إنجازك». اللي خلص للحين (من هنا أو من حل القسم) يبان مكانه لحظة، يتلاشى وينزل
    const seenK = plan.id + ':' + (st.started || 0); let SN = lsGet(PSEEN_LS, null);
    if (!SN || SN.k !== seenK || !Array.isArray(SN.n)) SN = { k: seenK, n: days.filter(I.dayDone).map(d => d.n) };
    SN.n = SN.n.filter(n => days.some(d => d.n === n && I.dayDone(d)));
    const newly = days.filter(d => I.dayDone(d) && SN.n.indexOf(d.n) < 0).map(d => d.n);
    const fresh = calm ? [] : newly;
    if (calm && newly.length) { SN.n = SN.n.concat(newly); if (o.tick) toast(newly.length === 1 ? _T`🎉 خلّصت اليوم ${newly[0]}، ونزل تحت في «إنجازك»` : _T`🎉 خلّصت ${dLabel(newly.length)}، ونزلت تحت في «إنجازك»`); }
    lsSet(PSEEN_LS, SN);
    const act = days.filter(d => !I.dayDone(d) || fresh.indexOf(d.n) >= 0), fin = days.filter(d => I.dayDone(d) && fresh.indexOf(d.n) < 0).reverse();   // «إنجازك»: الأحدث فوق (يطلع تحت الأيام الباقية مباشرة)
    const pct = I.pct, from = planPctShown != null && planPctShown !== pct && !calm ? planPctShown : pct; planPctShown = pct;
    const icon = { q: '🔵', v: '🟢', r: '🟠', rest: '😴' };
    const autoTip = { q: _T('انعلّمت لحالها لأنك حليت القسم'), v: _T('انعلّمت لحالها لأنك حليت النموذج'), rest: _T('يوم الراحة ينحسب لحاله لما يجي تاريخه') };
    const fit = live ? fitInfo(I.end, exT) : null;
    const lagT = !cur ? _T('خلّصت كل الأيام 🎉') : I.lag > 0 ? _T`<span class="fit warn">متأخر ${I.lag === 1 && !EN ? _T('يوم') : dLabel(I.lag)} عن الجدول</span>` : I.lag < 0 ? _T`<span class="fit ok">متقدم ${-I.lag === 1 && !EN ? _T('يوم') : dLabel(-I.lag)} عن الجدول 👏</span>` : cur.n === I.exp + 1 ? _T('<span class="fit ok">خلّصت مهام اليوم ✓</span>') : _T('<span class="fit ok">ماشي على الجدول ✓</span>');
    const leftT = I.left > 0 ? _T`باقي ${dLabel(I.left)}` : I.left === 0 ? _T('اليوم آخر يوم في الخطة') : _T`كان المفروض تخلص قبل ${dLabel(-I.left)}`;
    let verd = '';
    if (fit) verd = fit.c === 'ok' ? _T`✓ خطتك ${fit.t}${fit.gap >= 3 ? _T('. استغل الأيام الزيادة في مراجعة أخطائك') : _T('. التزم بالجدول عشان تلحق')}.`
      : fit.c === 'warn' ? _T('⚠ خطتك تخلص يوم اختبارك نفسه. حاول تسبق الجدول بيوم أو يومين.')
      : (() => { const sh = PLANS.filter(p => p.days < plan.days && dayDiff(addDays(day0(), p.days - 1), exT) >= 1).sort((a, b) => b.days - a.days)[0]; return _T`⚠ خطتك ${fit.t}. ${sh ? _T`بدّل لـ«${sh.name}» (${dLabel(sh.days)})، أو ضاعف` : _T('حاول تضاعف')} بعض الأيام عشان تلحق.`; })();
    let lastW = 0;
    const dayHtml = d => { const wk = plan.days > 14 && d.w !== lastW ? _T`<div class="wk">الأسبوع ${d.w}</div>` : ''; lastW = d.w || lastW;
      const fr = fresh.indexOf(d.n) >= 0, isCur = cur && cur.n === d.n, isTod = d.n === I.tn;
      // «اليوم» = تاريخ اليوم فعلاً · «كمّل من هنا» = أول يوم ما خلّصته (لو مو هو نفس اليوم) · «✓ خلّصته» = لحظة قبل لا ينزل
      const tag = fr ? _T('<span class="now ok">✓ خلّصته</span>') : isTod ? _T`<span class="now${isCur ? '' : ' td'}" title="تاريخ اليوم">اليوم</span>` : isCur ? _T('<span class="now" title="أول يوم في خطتك ما خلّصته">كمّل من هنا</span>') : '';
      return wk + _T`<section class="day ${fr ? 'fin' : ''} ${isCur ? 'cur' : ''} ${isTod ? 'tod' : ''}" id="day${d.n}"${isTod ? ' aria-current="date"' : ''}><header><label class="dchk"><input type="checkbox" data-day="${d.n}" ${fr ? 'checked' : ''}><span>اليوم ${d.n}</span></label><span class="mut">${d.time} · ${fmtDay(addDays(I.start, d.n - 1))}</span>${tag}</header>
          <ul>${d.tasks.map((t, i) => { const a = I.auto(d, t), ok = I.tDone(d, i); return `<li class="${ok ? 'ok' : ''} k${t.k}"><label${a ? ` title="${autoTip[t.k] || ''}"` : ''}><input type="checkbox" data-day="${d.n}" data-i="${i}" ${ok ? 'checked' : ''}${a ? ' disabled' : ''}><span class="ic" aria-hidden="true">${icon[t.k] || ''}</span><span class="tt">${t.t}</span></label><span class="tl">${taskLinks(t)}</span></li>`; }).join('')}</ul></section>`; };
    const dnChip = (d, t, i) => {   // في «إنجازك» كل مهمة ✓
      if (t.k === 'rest') return _T('<span class="tchip rest">😴 راحة</span>');
      if (!I.tDone(d, i)) return taskSolve(t, 'tchip');
      if (t.set) { const g = progGet(t.set); return `<a class="tchip ok" href="#${t.set}">✓ ${SET_NAME(t.set)}${g.done && g.best != null ? ` <small>${g.best}%</small>` : ''}</a>`; }
      return _T('<span class="tchip ok">✓ مراجعة</span>'); };
    const finHtml = d => _T`<div class="dn ${planArrive.indexOf(d.n) >= 0 ? 'arrive' : ''}" id="dn${d.n}"><label class="dchk" title="شيل العلامة لو علّمته بالغلط"><input type="checkbox" data-day="${d.n}" checked><span>اليوم ${d.n}</span></label><span class="mut">${fmtDay(addDays(I.start, d.n - 1))}${d.n === I.tn ? _T(' · <b class="dtod">اليوم</b>') : ''}</span><span class="dnl">${d.tasks.map((t, i) => dnChip(d, t, i)).join('')}</span></div>`;
    const doneTxt = I.nDone ? _T`خلّصت ${dLabel(I.nDone)} من ${days.length}` : _T`ما خلّصت أي يوم من ${days.length} للحين`;
    W.innerHTML = pathStrip() + _T`<div class="hero"><div><h1>${plan.name}</h1><p>${plan.days} يوماً · ${plan.daily}</p></div>
        <div class="pctl"><button class="btn sm ghost" id="chg">تغيير الخطة</button><button class="btn sm ghost" id="rst" title="يمسح علاماتك ويبدأ الخطة من اليوم">إعادة البدء</button></div></div>
      <div class="pstats">
        <div class="pst pg"><span class="pk">✅ نسبة الإنجاز</span><b class="pgv"><span data-pct>${from}</span>%</b><div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="نسبة إنجازك في الخطة"><i style="width:${from}%"></i></div><span class="ps">${doneTxt}</span><span class="ps2">${lagT}</span></div>
        <div class="pst"><span class="pk">🏁 نهاية الخطة</span><b>${fmtDay(I.end)}</b><span class="ps">${leftT}</span></div>
        <div class="pst ex">${ex ? _T`<span class="pk">🎯 ${live ? _T('باقي على اختبارك') : _T('موعد اختبارك')}</span>${live ? cdHtml(exT, true) : `<b>${fmtDay(exT)}</b>`}<span class="ps">${live ? fmtDay(exT) + _T('، ') + fmtTime(exT) + ' · ' : ''}<button class="lnk" data-exam>تعديل</button></span>` : _T`<span class="pk">🎯 موعد اختبارك</span><b class="none">ما حدّدته</b><span class="ps"><button class="btn sm" data-exam>حدّد الموعد</button></span>`}</div>
      </div>
      ${verd ? `<div class="pverd ${fit.c}">${verd}</div>` : ''}
      <div class="days">${act.length ? act.map(dayHtml).join('') : _T('<div class="pall">🎉 خلّصت كل أيام الخطة! الحين راجع أخطاءك، وأعد حل الأقسام اللي درجتك فيها أقل.</div>')}</div>
      <section class="pdone" aria-labelledby="pdh"><header><h2 id="pdh">✅ إنجازك في الخطة</h2><span class="pdp">${fin.length ? _T`خلّصت ${dLabel(fin.length)} · ` : ''}<b><bdi>${pct}%</bdi></b></span></header>
        ${fin.length ? `<div class="pdl">${fin.map(finHtml).join('')}</div>` : _T('<p class="pde">أول ما تخلّص كل مهام يوم، يتلاشى من فوق وينزل هنا ✓</p>')}</section>
      <div class="sum" style="margin-top:16px;text-align:start">🔵 كمي · 🟢 لفظي · 🟠 مراجعة. المهام تنعلّم ✓ لحالها لما تحل القسم، والمراجعة علّمها أنت. <b>طريقة المذاكرة:</b> شاهد المقطع كاملاً ثم حل القسم نفسه هنا في المنصة، واقرأ شرح كل سؤال أخطأت فيه. إذا فاتك يوم كمّل من مكانك ولا تعوّض يومين في يوم.</div>`;
    planArrive = [];
    const save = () => planSave(Object.assign(st, { done }));
    const re = () => renderPlan({ keep: 1, tick: 1 });
    W.querySelectorAll('input[data-i]').forEach(c => c.onchange = () => { done[c.dataset.day] = done[c.dataset.day] || {}; if (c.checked) done[c.dataset.day][c.dataset.i] = 1; else delete done[c.dataset.day][c.dataset.i]; save(); re(); });
    W.querySelectorAll('input[data-day]:not([data-i])').forEach(c => c.onchange = () => { const d = days.find(x => x.n == c.dataset.day); done[d.n] = {}; if (c.checked) d.tasks.forEach((t, i) => done[d.n][i] = 1); save();
      if (!c.checked) { const J = planInfo(plan, st); if (J.dayDone(J.days.find(x => x.n === d.n))) toast(_T('هذا اليوم محسوب لك لأنك حليت أقسامه ✓')); }
      re(); });
    $('#chg').onclick = async () => { if (await QGDlg.confirm(_T('تغيير الخطة؟ (علاماتك الحالية تُحفظ لو رجعت لنفس الخطة لاحقاً)'), { ok: _T('تغيير') })) { const all = lsGet('qg_plan_all', {}); all[plan.id] = { done, lg: [], mv: 1, sv: PLAN_SV }; lsSet('qg_plan_all', all); planSave({ id: '', done: {} }); renderPlan(); } };
    $('#rst').onclick = async () => { if (await QGDlg.confirm(_T('مسح علاماتك والبدء من اليوم 1؟ (الأقسام اللي حليتها تبقى محسوبة)'), { ok: _T('إعادة البدء'), danger: true })) { planSave({ id: plan.id, done: {}, started: Date.now(), mv: 1, lg: [], sv: PLAN_SV }); renderPlan(); } };
    bindExam(W, () => renderPlan({ keep: 1 }));
    // نسبة الإنجاز تعدّ لين توصل الرقم الجديد
    if (from !== pct) { const pe = W.querySelector('[data-pct]'), bar = W.querySelector('.pst.pg .bar i'), t0 = performance.now();
      requestAnimationFrame(() => requestAnimationFrame(() => { if (bar) bar.style.width = pct + '%'; }));
      const step = ts => { const k = Math.min(1, Math.max(0, (ts - t0) / 750)), e = 1 - Math.pow(1 - k, 3); if (pe) pe.textContent = Math.round(from + (pct - from) * e); if (k < 1 && pe && pe.isConnected) requestAnimationFrame(step); };
      requestAnimationFrame(step); }
    if (fresh.length) setTimeout(() => planOut(fresh, tok), o.tick ? 450 : 900);
    if (!o.keep && cur) { const el = $('#day' + cur.n); if (el && el.getBoundingClientRect().top > innerHeight * .75) setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), 150); }
  }
  // 🎬 اليوم اللي خلص: يخضرّ، يتلاشى وينزل، وبعدها يطلع تحت في «إنجازك»
  function planOut(ns, tok) {
    if (tok !== planTok || location.hash !== '#plan') return;
    ns.map(n => $('#day' + n)).filter(Boolean).forEach(el => { el.style.height = el.offsetHeight + 'px'; el.getBoundingClientRect(); el.classList.add('out'); el.style.height = '0px'; });
    setTimeout(() => {
      if (tok !== planTok || location.hash !== '#plan') return;
      const S = lsGet(PSEEN_LS, null); if (!S || !Array.isArray(S.n)) return;
      ns.forEach(n => { if (S.n.indexOf(n) < 0) S.n.push(n); }); lsSet(PSEEN_LS, S);
      planArrive = ns.slice(); renderPlan({ keep: 1 });
      toast(ns.length === 1 ? _T`🎉 خلّصت اليوم ${ns[0]}، ونزل تحت في «إنجازك»` : _T`🎉 خلّصت ${dLabel(ns.length)}، ونزلت تحت في «إنجازك»`);
    }, 600);
  }

  // ---------- 🏆 لوحة الصدارة ----------
  async function renderBoard(kind) {
    document.title = _T('لوحة الصدارة | Q-Guide');
    const isSet = kind.startsWith('set:'); const setId = isSet ? kind.slice(4) : (lsGet('qg_lb_set', 'q1'));
    if (isSet) lsSet('qg_lb_set', setId);
    const tabK = isSet ? 'set' : kind;
    const setTitle = id => SET_NAME(id) + (id[0] === 'q' ? _T(' (كمي)') : _T(' (لفظي)'));
    const opts = [...Array.from({ length: 14 }, (_, i) => 'q' + (i + 1)), ...Array.from({ length: 15 }, (_, i) => 'v' + (i + 1))];
    app.innerHTML = topbar(_T`<span class="ttl">🏆 لوحة الصدارة</span><span class="sp"></span><button class="ib" id="lbref" title="تحديث">⟳</button>`, _T`<a class="ib" href="#" title="الرئيسية">→</a>`) +
      _T`<main class="wrap"><div class="tabs lbtabs"><button data-k="week" class="${tabK === 'week' ? 'on' : ''}">📆 هذا الأسبوع</button><button data-k="set" class="${tabK === 'set' ? 'on' : ''}">🎯 حسب القسم</button><button data-k="exam" class="${tabK === 'exam' ? 'on' : ''}">🧪 المحاكي</button><button data-k="arena" class="${tabK === 'arena' ? 'on' : ''}">⚔️ الساحة</button></div>
      ${isSet ? _T`<div class="setpick"><label>اختر القسم:</label><select id="lbset">${opts.map(o => `<option value="${o}" ${o === setId ? 'selected' : ''}>${setTitle(o)}</option>`).join('')}</select></div>` : ''}
      <p class="mut lbnote">${kind === 'arena' ? _T('ترتيب <b>الساحة 1v1</b> بالتصنيف: الكل يبدأ من 1000، الفوز يرفعك والخسارة تنزّلك، والفوز على خصم أقوى منك يرفعك أكثر.') : kind === 'exam' ? _T('الترتيب بـ<b>متوسط النسبة المئوية</b> لأول محاولة في كل اختبار محاكي (نفس درجة قياس من 100)، ثم عدد الاختبارات، ثم الأسرع وقتاً.')
        : isSet ? (EN ? `Students in <b>${setTitle(setId)}</b> are ranked by their <b>first attempt</b> score; ties go to the faster time.` : _T`ترتيب الطلاب في <b>${setTitle(setId)}</b> بنسبة <b>أول محاولة</b> فيه، وعند التساوي الأسرع وقتاً.`)
        : _T('أفضل 100 طالب <b>هذا الأسبوع</b> (من الأحد): مجموع الإجابات الصحيحة في أول محاولة لكل قسم ونموذج خلال الأسبوع، وعند التساوي الأسرع وقتاً. اللوحة تبدأ من جديد كل أحد.')}</p>
      <div id="lb"><div class="center"><div class="spin" style="margin:0 auto"></div></div></div></main>`;
    bindCtl(); $('#lbref').onclick = () => renderBoard(kind);
    document.querySelectorAll('.lbtabs button').forEach(b => b.onclick = () => { const k = b.dataset.k; location.hash = k === 'week' ? 'board' : k === 'set' ? 'board-set-' + lsGet('qg_lb_set', 'q1') : 'board-' + k; });
    const sel = $('#lbset'); if (sel) sel.onchange = () => { location.hash = 'board-set-' + sel.value; };
    let r; try { r = await api({ op: 'leaderboard', session: auth.session, kind }); } catch (e) { r = null; }
    const el = $('#lb'); if (!el) return;
    if (!r || !r.ok) { if (r && (r.error === 'kicked' || r.error === 'session')) return logout(esc(r.msg || '')); el.innerHTML = _T('<div class="center">تعذّر تحميل اللوحة</div>'); return; }
    const fmt = s => { s = Math.max(0, Math.round(s || 0)); const m = Math.floor(s / 60), h = Math.floor(m / 60); return h ? _T`${h} س ${m % 60} د` : m ? _T`${m} د` : _T`${s} ث`; };
    const pct = x => x.q ? Math.round(x.correct * 100 / x.q) : 0;
    const isAr = kind === 'arena', unitN = n => EN ? enN(n, kind === 'exam' ? 'test' : 'section', kind === 'exam' ? 'tests' : 'sections') : n + ' ' + (kind === 'exam' ? 'اختبار' : 'قسم');   // i18n:skip
    // عرض الدرجة: المحاكي والقسم = نسبة مئوية؛ الأسبوع = إجابات صحيحة (+ النسبة)
    const scoreHtml = x => isAr ? `<b>${x.r}</b>` : kind === 'exam' ? `<b>${Math.round(x.score)}%</b>` : isSet ? `<b>${Math.round(x.score)}%</b> <small>${x.correct}/${x.q}</small>` : `<b>${x.score}</b> ✓`;
    const subHtml = x => isAr ? _T`${x.w} فوز من ${x.g} ${x.g === 1 ? _T('مباراة') : _T('مباريات')}` : kind === 'exam' ? `${x.done} ${x.done === 1 ? _T('اختبار') : _T('اختبارات')} · ${fmt(x.secs)}` : isSet ? fmt(x.secs) : _T`${pct(x)}% دقة · ${fmt(x.secs)}`;
    const mine = isAr ? (r.me ? _T`<div class="mycard"><div class="myrank">#${r.me.rank}</div><div class="myi"><b>ترتيبك من ${arStu(r.total)}</b><span>تصنيفك ${r.me.r} · ${r.me.w} فوز و${r.me.l} خسارة${r.me.d ? (EN ? ' · ' + enN(r.me.d, 'draw', 'draws') : _T(' و') + r.me.d + _T(' تعادل')) : ''}</span></div><a class="btn sm" href="#arena">العب مباراة</a></div>` : _T`<div class="mycard none"><div class="myi"><b>ما لك ترتيب بعد</b><span>العب مباراة وحدة في الساحة وتظهر هنا.</span></div><a class="btn sm" href="#arena">ادخل الساحة</a></div>`)
      : r.me ? _T`<div class="mycard"><div class="myrank">#${r.me.rank}</div><div class="myi"><b>ترتيبك من ${arStu(r.total)}</b><span>${kind === 'exam' ? Math.round(r.me.score) + _T('% متوسط · ') + unitN(r.me.done) : isSet ? Math.round(r.me.score) + '% (' + r.me.correct + '/' + r.me.q + ')' : r.me.score + _T(' إجابة صحيحة · ') + unitN(r.me.done)} · ${fmt(r.me.secs)}</span></div>${kind === 'exam' ? _T('<a class="btn sm" href="/test/">اختبار جديد</a>') : isSet ? _T`<a class="btn sm" href="#${setId}">افتح القسم</a>` : _T('<a class="btn sm" href="#">تدرّب</a>')}</div>`
      : _T`<div class="mycard none"><div class="myi"><b>ما لك ترتيب بعد</b><span>${kind === 'exam' ? _T('أنهِ اختباراً محاكياً واحداً وتظهر هنا.') : isSet ? _T('حل هذا القسم مرة واحدة وتظهر هنا.') : _T('حل قسماً أو نموذجاً هذا الأسبوع وتظهر هنا.')}</span></div>${kind === 'exam' ? _T('<a class="btn sm" href="/test/">ابدأ اختباراً</a>') : isSet ? _T`<a class="btn sm" href="#${setId}">ابدأ القسم</a>` : _T('<a class="btn sm" href="#">ابدأ قسماً</a>')}</div>`;
    if (!r.top.length) { el.innerHTML = mine + _T`<div class="sum" style="margin-top:12px">🏆 اللوحة فاضية — كن أول من يظهر هنا!</div>`; return; }
    const medal = k => ['🥇', '🥈', '🥉'][k - 1] || '';
    const top3 = r.top.slice(0, 3), rest = r.top.slice(3);
    const podium = top3.length >= 3 ? `<div class="podium">${[1, 0, 2].map(i => { const x = top3[i]; return `<div class="pd p${x.rank} ${x.me ? 'me' : ''}">${avatarHtml(x.a, x.n, x.rank === 1 ? 72 : 60)}<div class="pr">${medal(x.rank)}</div><b title="${esc(x.n)}">${esc(x.n)}</b><span class="pscore">${scoreHtml(x)}</span><span>${subHtml(x)}</span></div>`; }).join('')}</div>` : '';
    const list = top3.length >= 3 ? rest : r.top;
    const cols = isAr ? [_T('التصنيف'), _T('الفوز'), _T('المباريات')] : kind === 'exam' ? [_T('النسبة'), _T('الاختبارات'), _T('الوقت')] : isSet ? [_T('النسبة'), _T('الصحيحة'), _T('الوقت')] : [_T('الصحيحة'), _T('الدقة'), _T('الوقت')];
    const cells = x => isAr ? [`<b>${x.r}</b>`, x.w, x.g] : kind === 'exam' ? [`<b>${Math.round(x.score)}%</b>`, x.done, fmt(x.secs)] : isSet ? [`<b>${Math.round(x.score)}%</b>`, `${x.correct}/${x.q}`, fmt(x.secs)] : [`<b>${x.score}</b> ✓`, pct(x) + '%', fmt(x.secs)];
    el.innerHTML = mine + podium + _T`<div class="lbl-list">
      <div class="lbr head"><span class="rk">#</span><span class="nm">الطالب</span><span class="sc">${cols[0]}</span><span class="ac">${cols[1]}</span><span class="tm">${cols[2]}</span>${!isSet && kind !== 'exam' && !isAr ? _T`<span class="dn">الأقسام</span>` : ''}</div>
      ${list.map(x => { const c = cells(x); return `<div class="lbr ${x.me ? 'me' : ''} ${x.rank <= 3 ? 'top' : ''}"><span class="rk">${x.rank <= 3 ? medal(x.rank) : x.rank}</span>${avatarHtml(x.a, x.n, 38)}<span class="nm">${esc(x.n)}</span>${x.me ? _T('<span class="you">أنت</span>') : ''}<span class="sc">${c[0]}</span><span class="ac">${c[1]}</span><span class="tm">${c[2]}</span>${!isSet && kind !== 'exam' && !isAr ? `<span class="dn">${x.done}</span>` : ''}</div>`; }).join('')}</div>
      <p class="mut" style="font-size:12.5px;margin-top:10px">يُعرض أفضل 100 طالب، واللوحة تتحدث كل دقيقة. تقدر تغيّر اسمك وصورتك من زر اسمك في الصفحة الرئيسية.</p>`;
  }

  // ---------- ⚔️ الساحة 1v1: مباراة مباشرة بين طالبين (WebSocket مع الخادم) ----------
  const AR = { ws: null, st: 'lobby', info: null, m: null, T: null, B: null, items: [], left: null, qc: null, off: 0, tm: 0, stm: 0, since: 0, code: '', join: '', end: null, hist: [], sc: [0, 0], i: -1, dl: 0, lim: 0, mine: null, opA: false, opGone: false, goAt: 0, wantClose: false, retry: 0, err: '' };
  const AR_T = { ana: _T('تناظر لفظي'), sen: _T('إكمال جمل'), err: _T('خطأ سياقي'), quant: _T('كمي') };
  const AR_IN = { ana: 'Choose the pair of words that best expresses a relationship similar to that in the original pair.', sen: 'Choose the word(s) that best complete(s) the sentence.', err: 'Choose the word that is used incorrectly in the context of the sentence.' };
  const AR_LIVE = ['vs', 'q', 'rev'];
  const arNow = () => Date.now() + AR.off;
  const arWsUrl = () => window.QG.API.replace(/^http/, 'ws').replace(/\/$/, '') + '/arena?s=' + encodeURIComponent(auth.session);
  const arMe = () => ({ n: auth.display || auth.name || '', a: auth.avatar || '' });
  function arSend(o) { try { if (AR.ws && AR.ws.readyState === 1) { AR.ws.send(JSON.stringify(o)); return true; } } catch (e) {} return false; }
  function arOpen() {
    return new Promise((res, rej) => {
      if (AR.ws && AR.ws.readyState === 1) return res();
      if (AR.ws) { const o = AR.ws; AR.ws = null; try { o.close(); } catch (e) {} }
      let ws; try { ws = new WebSocket(arWsUrl()); } catch (e) { return rej(e); }
      AR.ws = ws; AR.wantClose = false; let ok = false;
      const to = setTimeout(() => { if (!ok) { try { ws.close(); } catch (e) {} } }, 12000);
      ws.onmessage = ev => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } if (EN && m && typeof m.msg === 'string') m.msg = _T(m.msg); if (m.t === 'hi' && !ok) { ok = true; clearTimeout(to); AR.retry = 0; res(m); } arMsg(m); };
      ws.onclose = () => { clearTimeout(to); if (AR.ws !== ws) return; AR.ws = null; if (!ok) return rej(new Error('closed')); arDropped(); };
    });
  }
  function arClose() { AR.wantClose = true; clearInterval(AR.stm); if (AR.ws) { const o = AR.ws; AR.ws = null; try { o.close(1000); } catch (e) {} } }
  function arStop() { clearInterval(AR.tm); AR.tm = 0; }
  // يُستدعى من route() لما يطلع الطالب من الساحة
  function arLeave() {
    window.onbeforeunload = null; document.onkeydown = null; arStop();
    if (!AR.ws) return;
    if (AR.m && AR_LIVE.includes(AR.st)) arSend({ t: 'quit', m: AR.m.m }); else if (['search', 'room', 'joining'].includes(AR.st)) arSend({ t: 'cancel' });
    AR.st = 'lobby'; AR.m = null; setTimeout(arClose, 150);
  }
  function arDropped() {
    if (AR.wantClose) return;
    if (AR.m && AR_LIVE.includes(AR.st)) {
      if (AR.retry >= 6) { AR.st = 'lobby'; AR.m = null; AR.err = _T('انقطع اتصالك بالساحة، فما قدرنا نكمل المباراة.'); window.onbeforeunload = null; return renderArena(); }
      AR.retry++; arNote(_T('انقطع الاتصال… نحاول نرجعك للمباراة'), 'warn');
      setTimeout(() => { if (AR.wantClose || !AR.m) return; arOpen().then(() => arNote('')).catch(() => {}); }, 1200 + AR.retry * 600);
      return;
    }
    if (['search', 'room', 'joining', 'connecting'].includes(AR.st)) { AR.st = 'lobby'; AR.err = _T('انقطع الاتصال بالساحة. حاول مرة ثانية.'); arPanel(); }
  }
  async function arTest(id) {
    if (cache['ar:' + id]) return cache['ar:' + id];
    const r = await fetch('/test/data/' + id + '.bin?v=3', { cache: 'force-cache' }); if (!r.ok) throw new Error('data ' + r.status);
    const buf = new Uint8Array(await r.arrayBuffer()); const key = await getKey();
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, key, buf.slice(12));
    return (cache['ar:' + id] = JSON.parse(new TextDecoder().decode(plain)));
  }
  // ⚔️ أسئلة الساحة: كل سؤال مشفّر بمفتاح خاص فيه، والخادم يرسل المفتاح مع بداية السؤال (الزائر ما يشوف إلا اللي لعبه)
  const AR_V = 1;
  async function arBlob(id) {
    if (cache['arb:' + id]) return cache['arb:' + id];
    const r = await fetch('/test/data/ar/' + id + '.json?v=' + AR_V, { cache: 'force-cache' }); if (!r.ok) throw new Error('data ' + r.status);
    return (cache['arb:' + id] = (await r.json()).i);
  }
  async function arOpen1(i, k) {
    if (!k || !AR.m || !AR.B || AR.items[i]) return;
    const r = AR.m.refs[i], b64 = AR.B[r[0] + '.' + r[1]]; if (!b64) return;
    const raw = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    const key = await crypto.subtle.importKey('raw', hex2buf(k), 'AES-GCM', false, ['decrypt']);
    AR.items[i] = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12) }, key, raw.slice(12))));
  }
  const arOpenAll = ks => Promise.all((ks || []).map((k, i) => k ? arOpen1(i, k).catch(() => {}) : null));
  const arSeq = f => { AR.qc = (AR.qc || Promise.resolve()).then(f).catch(() => {}); };   // رسائل المباراة بالترتيب (فك السؤال قبل عرضه)
  const arItem = i => AR.items[i];
  const arAgo = t => { const s = Math.max(0, (Date.now() - t) / 1000); if (s < 60) return EN ? 'just now' : 'الحين'; const m = Math.floor(s / 60); if (m < 60) return EN ? m + 'm ago' : 'قبل ' + m + ' د'; const h = Math.floor(m / 60); if (h < 24) return EN ? h + 'h ago' : 'قبل ' + h + ' س'; const d = Math.floor(h / 24); return d === 1 ? (EN ? 'yesterday' : 'أمس') : EN ? d + ' days ago' : 'قبل ' + d + ' أيام'; };   // i18n:skip
  const arRes = { win: [_T('فوز'), 'win'], loss: [_T('خسارة'), 'loss'], draw: [_T('تعادل'), 'draw'] };
  const arStu = n => EN ? enN(n, 'student', 'students') : n === 1 ? 'طالب واحد' : n === 2 ? 'طالبين' : n <= 10 ? n + ' طلاب' : n + ' طالباً';   // i18n:skip

  // ---------- صفحة الساحة ----------
  async function renderArena(join) {
    document.title = _T('الساحة 1v1 | Q-Guide');
    if (join) AR.join = join;
    if (AR.m && AR_LIVE.includes(AR.st)) return arView();
    if (AR.st === 'end') { AR.st = 'lobby'; arClose(); }
    const me = arMe(), I = AR.info;
    app.innerHTML = topbar(_T`<span class="ttl">⚔️ الساحة 1v1</span><span class="sp"></span><nav class="tnav"><a class="tn" href="#board-arena" title="لوحة ترتيب الساحة"><span class="i">🏆</span><span class="l">الترتيب</span></a></nav>`, _T`<a class="ib" href="#" title="الرئيسية">→</a>`) +
      _T`<main class="wrap arena">
        <section class="ar-hero">
          <div class="ar-hl"><h1>الساحة <span dir="ltr">1v1</span></h1>
            <p>تحدَّ طالب من الدورة مباشرة في 20 سؤال: 10 لفظي و10 كمي. الإجابة الصحيحة تجيب 10 نقاط، وكل ما كنت أسرع تزيد لين 20.</p>
            <div id="arp"></div></div>
          <aside class="ar-me" id="arme">${arMeCard(me, I)}</aside>
        </section>
        <ul class="ar-rules">
          <li><b>20</b><span>سؤال بالتناوب: لفظي ثم كمي</span></li>
          <li><b>35 <small>ث</small> · 50 <small>ث</small></b><span>وقت السؤال اللفظي ثم الكمي</span></li>
          <li><b><bdi dir="ltr">+16</bdi></b><span>تقريباً لكل فوز على خصم بنفس مستواك</span></li>
        </ul>
        <div class="ar-cols">
          <section class="ar-box"><div class="ar-bh"><h2>الأعلى تصنيفاً</h2><a href="#board-arena">اللوحة كاملة</a></div><div id="artop"><div class="center"><div class="spin" style="margin:0 auto"></div></div></div></section>
          <section class="ar-box"><div class="ar-bh"><h2>مبارياتك الأخيرة</h2></div><div id="arhist">${arHistHtml(I)}</div></section>
        </div>
      </main>`;
    bindCtl(); arPanel();
    if (AR.join) { const c = AR.join; AR.join = ''; arJoin(c); }
    let r; try { r = await api({ op: 'arena_me', session: auth.session }); } catch (e) { r = null; }
    if (r && !r.ok && (r.error === 'kicked' || r.error === 'session')) return logout(esc(r.msg || ''));
    if (r && r.ok) { AR.info = r; if (r.free) AR.left = r.free.left; const a = $('#arme'), h = $('#arhist'); if (a) a.innerHTML = arMeCard(me, r); if (h) h.innerHTML = arHistHtml(r); if (AR.st === 'lobby') arPanel(); }
    api({ op: 'leaderboard', kind: 'arena', session: auth.session }).then(b => { const el = $('#artop'); if (!el) return; el.innerHTML = b && b.ok ? arTopHtml(b) : _T('<p class="mut">تعذّر تحميل الترتيب.</p>'); }).catch(() => {});
  }
  function arMeCard(me, I) {
    const g = I ? I.g : 0;
    return `<div class="ar-mh">${avatarHtml(me.a, me.n, 46)}<b>${esc(me.n)}</b></div>
      <div class="ar-rt"><b>${I ? I.r : 1000}</b><span>${g ? _T('تصنيفك') : _T('تصنيف البداية')}</span></div>
      ${g ? _T`<div class="ar-wl"><span class="w">${I.w} فوز</span><span class="l">${I.l} خسارة</span>${I.d ? _T`<span>${I.d} تعادل</span>` : ''}</div>
      <p class="ar-rk">${I.rank ? _T`ترتيبك <b>#${I.rank}</b> من ${arStu(I.total)}` : _T('ما تظهر في الترتيب')}${I.best > 1 ? _T` · أطول سلسلة فوز ${I.best}` : ''}</p>`
      : _T`<p class="ar-rk">العب أول مباراة ويطلع لك تصنيف وترتيب بين الطلاب.</p>`}`;
  }
  function arHistHtml(I) {
    if (!I) return '<div class="center"><div class="spin" style="margin:0 auto"></div></div>';
    if (!I.hist || !I.hist.length) return _T('<p class="ar-empty">ما لعبت أي مباراة للحين. أول مباراة تبدأ من زر «ابحث عن خصم».</p>');
    return `<ol class="ar-list">${I.hist.map(h => _T`<li class="ar-hr"><span class="ar-chip ${arRes[h.res][1]}">${arRes[h.res][0]}</span>${avatarHtml(h.op.a, h.op.n, 32)}<span class="ar-hn"><b>${esc(h.op.n || _T('طالب'))}</b><small>${h.kind === 'friend' ? _T('تحدي صديق') : _T('خصم عشوائي')}${h.why === 'quit' ? _T(' · انسحاب') : h.why === 'left' ? _T(' · انقطاع') : ''} · ${arAgo(h.ts)}</small></span><span class="ar-hs" title="نقاطك – نقاط خصمك">${h.sc[0]} – ${h.sc[1]}</span>${h.rated ? `<em class="${h.d >= 0 ? 'up' : 'dn'}" dir="ltr">${h.d >= 0 ? '+' : ''}${h.d}</em>` : _T('<em class="nr">بدون تصنيف</em>')}</li>`).join('')}</ol>`;
  }
  function arTopHtml(b) {
    if (!b.top.length) return _T('<p class="ar-empty">الترتيب فاضي. أول من يفوز يتصدر!</p>');
    const rows = b.top.slice(0, 5); const meIn = rows.some(x => x.me);
    const row = x => _T`<li class="ar-tr ${x.me ? 'me' : ''}"><span class="rk">${x.rank <= 3 ? ['🥇', '🥈', '🥉'][x.rank - 1] : x.rank}</span>${avatarHtml(x.a, x.n, 32)}<span class="ar-hn"><b>${esc(x.n)}</b><small>${x.w} فوز من ${x.g}</small></span><b class="ar-tv">${x.r}</b></li>`;
    return `<ol class="ar-list">${rows.map(row).join('')}${!meIn && b.me ? `<li class="ar-gap" aria-hidden="true">⋯</li>${row(b.me)}` : ''}</ol>`;
  }
  // لوحة الأزرار حسب الحالة: جاهز · يدور · غرفة صديق · ما فيه أحد
  function arPanel() {
    const el = $('#arp'); if (!el) return; clearInterval(AR.stm);
    const live = AR.info && AR.info.live;
    const liveTxt = live && live.online ? `<p class="ar-live"><i></i>${live.waiting ? _T('فيه طالب يدور خصم الحين') : _T`${live.online} في الساحة الحين`}</p>` : '';
    const err = AR.err ? `<p class="ar-err" role="alert">${esc(AR.err)}</p>` : '';
    if (AR.st === 'search') {
      el.innerHTML = _T`<div class="ar-srch"><div class="ar-radar" aria-hidden="true"><i></i><i></i>${avatarHtml(arMe().a, arMe().n, 54)}</div><div><b>ندوّر لك على خصم…</b><span id="arel">0:00</span><small>أول طالب يضغط «ابحث عن خصم» يدخل معك مباشرة.</small></div></div>
        <div class="ar-acts"><button class="ar-gh" id="arcx">إلغاء</button><button class="ar-lk" id="arrm">أو تحدَّ صديقك برابط</button></div>`;
      const tick = () => { const e = $('#arel'); if (e) e.textContent = fmtDur((arNow() - AR.since) / 1000); }; tick(); AR.stm = setInterval(tick, 1000);
    } else if (AR.st === 'room') {
      const link = location.origin + '/p/#duel-' + AR.code;
      const msg = _T`تحداك ${arMe().n} في ساحة Q-Guide ⚔️ 20 سؤال قدرات مباشر. ادخل من الرابط: ${link}`;
      el.innerHTML = _T`<div class="ar-room"><b>أرسل الرابط لصاحبك</b><small>أول ما يفتحه تبدأ المباراة. الرابط صالح 10 دقائق وأنت في هالصفحة.</small>
        <div class="ar-link"><input id="arlk" readonly value="${esc(link)}" dir="ltr" aria-label="رابط التحدي"><button class="ar-cp" id="arcp">نسخ</button></div>
        <div class="ar-acts">${navigator.share ? _T('<button class="rz-go" id="arsh">مشاركة الرابط</button>') : ''}<a class="ar-gh" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">واتساب</a><button class="ar-gh" id="arcx">إلغاء</button></div>
        <p class="ar-wait"><span class="ar-dotsl" aria-hidden="true"><i></i><i></i><i></i></span>بانتظار صاحبك… الرمز <b dir="ltr">${esc(AR.code)}</b></p></div>`;
      $('#arcp').onclick = async () => { const i = $('#arlk'); try { await navigator.clipboard.writeText(i.value); toast(_T('انسخ الرابط ✓')); } catch (e) { i.select(); toast(_T('حدد الرابط وانسخه')); } };
      const sh = $('#arsh'); if (sh) sh.onclick = () => navigator.share({ title: _T('تحدي Q-Guide'), text: msg }).catch(() => {});
    } else if (AR.st === 'connecting' || AR.st === 'joining') {
      el.innerHTML = `<div class="ar-srch"><div class="spin"></div><div><b>${AR.st === 'joining' ? _T('ندخلك لتحدي صاحبك…') : _T('نتصل بالساحة…')}</b></div></div>`;
    } else if (isFree() && AR.left === 0) {   // 🆓 خلصت مبارياته المجانية اليوم
      el.innerHTML = _T`<div class="ar-cap"><b>خلصت مبارياتك المجانية اليوم</b><span>ترجع لك ${FREE_GAMES} مباريات بكرة. اشترك في الدورة والعب بدون حد، بكل أسئلة الاختبارات المحاكية.</span>
        <div class="ar-acts"><button class="rz-go" data-sub>⭐ اشترك والعب بدون حد</button></div></div>`;
      bindSub(el);
    } else {
      el.innerHTML = _T`${err}${AR.st === 'noone' ? _T('<p class="ar-err">ما لقينا أحد يدور خصم الحين. جرّب بعد شوي، أو أرسل رابط تحدي لصاحبك.</p>') : ''}
        <div class="ar-acts"><button class="rz-go" id="arfd">⚔️ ${AR.st === 'noone' ? _T('دوّر مرة ثانية') : _T('ابحث عن خصم')}</button><button class="ar-gh" id="arrm">🔗 تحدَّ صديقك</button></div>${liveTxt}${isFree() && AR.left != null ? _T`<p class="ar-free">باقي لك <b>${AR.left}</b> من ${FREE_GAMES} مباريات مجانية اليوم</p>` : ''}`;
    }
    const f = $('#arfd'); if (f) f.onclick = arFind;
    const rm = $('#arrm'); if (rm) rm.onclick = arRoom;
    const cx = $('#arcx'); if (cx) cx.onclick = arCancel;
  }
  async function arGo(first) {
    AR.err = ''; AR.st = 'connecting'; arPanel();
    try { await arOpen(); } catch (e) { AR.st = 'lobby'; AR.err = _T('تعذّر الاتصال بالساحة. تأكد من الإنترنت وحاول مرة ثانية.'); arPanel(); return false; }
    return first();
  }
  function arFind() { return arGo(() => arSend({ t: 'find' })); }
  function arRoom() { return arGo(() => arSend({ t: 'room' })); }
  function arJoin(code) { AR.err = ''; AR.st = 'joining'; arPanel(); arOpen().then(() => arSend({ t: 'join', code })).catch(() => { AR.st = 'lobby'; AR.err = _T('تعذّر الاتصال بالساحة. افتح الرابط مرة ثانية.'); arPanel(); }); }
  function arCancel() { arSend({ t: 'cancel' }); AR.st = 'lobby'; arPanel(); setTimeout(arClose, 150); }

  function arMsg(m) {
    if (m.now) AR.off = m.now - Date.now();
    switch (m.t) {
      case 'hi': if (m.left != null) AR.left = m.left; return;
      case 'wait': AR.st = 'search'; AR.since = m.since; return arPanel();
      case 'noone': AR.st = 'noone'; arPanel(); return setTimeout(arClose, 100);
      case 'room': AR.st = 'room'; AR.code = m.code; return arPanel();
      case 'roomexp': AR.st = 'lobby'; AR.err = _T('انتهت صلاحية رابط التحدي. سوّ رابط جديد.'); arPanel(); return arClose();
      case 'idle': return;
      case 'err':
        if (m.code === 'limit') {   // 🆓 خلصت مبارياته المجانية (بحث، رابط تحدي، أو إعادة)
          AR.left = 0;
          if (AR.st === 'end') { const n = $('#aragn'); if (n) n.textContent = m.msg; return; }
          AR.st = 'lobby'; AR.err = ''; if ($('#arp')) arPanel(); return arClose();
        }
        if (AR.st === 'end') { const n = $('#aragn'); if (n) n.textContent = m.msg; return; }
        if (AR.m && AR_LIVE.includes(AR.st)) return toast(m.msg);
        AR.st = 'lobby'; AR.err = m.msg; arPanel(); return arClose();
      case 'replaced': AR.wantClose = true; AR.st = 'lobby'; AR.m = null; AR.err = _T('فتحت الساحة في نافذة أو جهاز ثاني، فوقفناها هنا.'); window.onbeforeunload = null; return location.hash === '#arena' ? renderArena() : (location.hash = 'arena');
      case 'match': return arMatch(m);
      case 'go': AR.goAt = m.at; return arCount();
      case 'q': return arSeq(() => arOpen1(m.i, m.k).catch(() => {}).then(() => arQ(m)));
      case 'opans': if (m.i === AR.i) { AR.opA = true; arOpStatus(); } return;
      case 'nudge': return arNudged(m);
      case 'nudged': AR.ndNext = m.next; return arNudgeBtn();   // وقت الخادم (نفس مقياس arNow)
      case 'nudgeno': if (m.why === 'wait') AR.ndNext = m.next; else if (m.why === 'answered' && m.i === AR.i) AR.opA = true; else if (m.why === 'gone') AR.opGone = true; return arOpStatus();
      case 'rev': return arSeq(() => arRev(m));
      case 'opleft': AR.opGone = true; arOpStatus(); return;
      case 'opback': AR.opGone = false; arOpStatus(); return;
      case 'end': if (m.left != null) AR.left = m.left; return arSeq(() => arOpenAll(m.ks).then(() => arEnd(m)));
      case 'void': { if (m.left != null) AR.left = m.left; AR.st = 'lobby'; AR.m = null; AR.err = m.msg || _T('انلغت المباراة.'); window.onbeforeunload = null; arStop(); arClose(); return location.hash === '#arena' ? renderArena() : (location.hash = 'arena'); }
      case 'againwait': { const n = $('#aragn'); if (n) n.textContent = _T('طلبت إعادة المباراة… بانتظار موافقة خصمك.'); const b = $('#arag'); if (b) b.disabled = true; return; }
      case 'againask': { const n = $('#aragn'); if (n) { n.textContent = _T('خصمك يبي إعادة المباراة! اضغط «إعادة المباراة» لو تبي.'); n.classList.add('hot'); } const b = $('#arag'); if (b) b.classList.add('pulse'); return; }
    }
  }

  // ---------- المباراة ----------
  async function arMatch(m) {
    if (!AR.m || AR.m.m !== m.m) { AR.B = null; AR.items = []; AR.T = null; AR.qc = null; AR.pendQ = null; AR.ndNext = 0; }   // مباراة جديدة
    AR.m = m; AR.st = 'vs'; AR.end = null; AR.retry = 0; AR.opGone = false;
    AR.sc = m.sc || [0, 0]; AR.hist = m.hist || m.refs.map(() => null); AR.i = m.resume ? m.i : -1;
    if (location.hash !== '#arena') history.replaceState(null, '', '#arena');
    window.onbeforeunload = e => { if (AR.m && AR_LIVE.includes(AR.st)) { e.preventDefault(); e.returnValue = ''; } };
    arView();
    try { AR.B = await arBlob(m.test); await arOpenAll(m.ks); }
    catch (e) { const v = $('#arvm'); if (v) v.innerHTML = _T('تعذّر تحميل الأسئلة. <button class="ar-lk" id="arrl">حاول مرة ثانية</button>'); const b = $('#arrl'); if (b) b.onclick = () => arMatch(m); return; }
    if (AR.m !== m) return;
    if (AR.pendQ) { const q = AR.pendQ; await arOpen1(q.i, q.k).catch(() => {}); return arQ(q); }
    if (!m.resume || m.phase === 'prep') { arSend({ t: 'ready', m: m.m }); const v = $('#arvm'); if (v) v.textContent = _T('بانتظار خصمك…'); }
    else if (m.phase === 'count') { AR.goAt = m.at; arCount(); }
    else if (m.phase === 'q') arQ({ i: m.i, dl: m.dl, lim: m.qt[m.refs[m.i][2]] * 1000, mine: m.mine, opAns: m.opAns });
    else if (m.phase === 'rev') { arBoard(); const q = $('#arq'); if (q) q.innerHTML = _T('<div class="ar-hold"><div class="spin"></div>السؤال الجاي…</div>'); }
  }
  function arDots(who) { return AR.m.refs.map((r, j) => { const h = AR.hist[j]; const c = h ? (who === 0 ? (h.mo ? 'ok' : h.my == null ? 'na' : 'bad') : (h.oo ? 'ok' : h.op == null ? 'na' : 'bad')) : ''; return `<i class="${c}${j === AR.i ? ' cur' : ''}" title="${r[2] === 'v' ? _T('لفظي') : _T('كمي')}"></i>`; }).join(''); }
  function arView() {
    const m = AR.m, me = m.me, op = m.op, myN = arMe();
    app.innerHTML = topbar(_T`<span class="ttl">⚔️ ${m.kind === 'friend' ? _T('تحدي صديق') : _T('مباراة الساحة')}</span><span class="sp"></span><button class="ar-quit" id="arqt">انسحاب</button>`, `<span class="brand"><img src="/assets/logo.png" alt="">Q-Guide</span>`) +
      _T`<main class="wrap arena arm">
        <div class="ar-sb" id="arsb">
          <div class="ar-pl me">${avatarHtml(me.a || myN.a, myN.n, 44)}<span class="ar-pn"><b>أنت</b><small id="arms">${me.r}</small></span><b class="ar-ps" id="ars0">${AR.sc[0]}</b></div>
          <div class="ar-mid"><span class="ar-qc" id="arqc">${AR.i >= 0 ? AR.i + 1 : '–'}<small>/${m.refs.length}</small></span><span class="ar-tm" id="artm">--</span></div>
          <div class="ar-pl op"><b class="ar-ps" id="ars1">${AR.sc[1]}</b><span class="ar-pn"><b>${esc(op.n || _T('خصمك'))}</b><span class="ar-os"><small id="aros">${op.r}</small><button type="button" class="ar-nd" id="arnd" hidden aria-label="نبّه خصمك يستعجل">⏰ نبّه</button></span></span>${avatarHtml(op.a, op.n, 44)}</div>
          <div class="ar-dots" aria-hidden="true"><div class="r"><span>أنت</span><div id="ard0">${arDots(0)}</div></div><div class="r"><span>خصمك</span><div id="ard1">${arDots(1)}</div></div></div>
          <div class="ar-bar"><i id="arbar"></i></div>
          <div class="ar-ndn" id="arndn" role="status" aria-live="assertive" hidden></div>
        </div>
        <div id="arnote" class="ar-note" hidden></div>
        <div id="arq"><div class="ar-vs"><div class="ar-vp me">${avatarHtml(me.a || myN.a, myN.n, 88)}<b>${esc(myN.n)}</b><span>تصنيف ${me.r}</span></div><div class="ar-vx" id="arvx">VS</div><div class="ar-vp op">${avatarHtml(op.a, op.n, 88)}<b>${esc(op.n || _T('خصمك'))}</b><span>تصنيف ${op.r}</span></div></div>
          <p class="ar-vsm" id="arvm">نحمّل الأسئلة…</p></div>
      </main>`;
    bindCtl();
    $('#arnd').onclick = arNudge;
    $('#arqt').onclick = async () => { if (!AR.m || !AR_LIVE.includes(AR.st)) return; if (await QGDlg.confirm(_T('تنسحب من المباراة؟ تنحسب لك خسارة.'), { ok: _T('انسحاب') })) { arSend({ t: 'quit', m: AR.m.m }); } };
    document.onkeydown = e => { if (AR.st !== 'q' || e.ctrlKey || e.metaKey || e.altKey) return; const k = '1234'.indexOf(e.key) >= 0 ? '1234'.indexOf(e.key) : 'abcd'.indexOf(String(e.key).toLowerCase()); if (k >= 0) { e.preventDefault(); arAns(k); } };
    if (AR.st === 'q') arQ({ i: AR.i, dl: AR.dl, lim: AR.lim, mine: AR.mine, opAns: AR.opA });
  }
  function arNote(t, cls) { const n = $('#arnote'); if (!n) return; n.hidden = !t; n.textContent = t || ''; n.className = 'ar-note ' + (cls || ''); }
  function arCount() {
    AR.st = 'vs'; arStop(); if (!$('#arvx')) arView();
    const v = $('#arvm'), x = $('#arvx');
    const run = () => { const s = Math.ceil((AR.goAt - arNow()) / 1000); if (s <= 0) { arStop(); return; } if (x) { x.textContent = s; x.classList.add('n'); } if (v) v.textContent = _T('المباراة تبدأ بعد'); };
    run(); AR.tm = setInterval(run, 200);
  }
  function arBoard() {
    const d0 = $('#ard0'), d1 = $('#ard1'); if (d0) d0.innerHTML = arDots(0); if (d1) d1.innerHTML = arDots(1);
    const qc = $('#arqc'); if (qc) qc.innerHTML = `${Math.max(1, AR.i + 1)}<small>/${AR.m.refs.length}</small>`;
    const s0 = $('#ars0'), s1 = $('#ars1'); if (s0) s0.textContent = AR.sc[0]; if (s1) s1.textContent = AR.sc[1];
  }
  function arOpStatus() {
    const s = $('#aros'); if (!s || !AR.m) return;
    s.className = AR.opGone ? 'gone' : AR.opA && AR.st === 'q' ? 'done' : '';
    s.textContent = AR.opGone ? _T('انقطع اتصاله…') : AR.st === 'q' ? (AR.opA ? _T('جاوب ✓') : _T('يفكر…')) : AR.m.op.r;
    if (AR.st === 'q' && AR.mine != null) { const st = $('#arst'); if (st) st.innerHTML = AR.opA || AR.opGone ? _T('<span class="spin sm"></span> نكشف الإجابة…') : _T('<span class="spin sm"></span> بانتظار خصمك…'); }
    arNudgeBtn();
  }
  // ⏰ «نبّه خصمك»: يطلع وقت ما خصمك يفكر، وينضغط مرة كل 10 ثواني
  function arNudgeBtn() {
    const b = $('#arnd'); if (!b) return;
    const can = !!AR.m && AR.st === 'q' && !AR.opA && !AR.opGone; b.hidden = !can; if (!can) return;
    const left = Math.ceil(((AR.ndNext || 0) - arNow()) / 1000), wait = left > 0;
    const txt = !wait ? _T('⏰ نبّه') : left >= 9 ? _T('✓ وصل') : '⏰ ' + left;
    if (b.textContent !== txt) b.textContent = txt;
    b.disabled = wait; b.classList.toggle('sent', wait && left >= 9);
    b.title = wait ? _T`تقدر تنبّهه مرة ثانية بعد ${left} ثواني` : _T('نبّه خصمك يستعجل');
  }
  function arNudge() {
    if (!AR.m || AR.st !== 'q' || AR.opA || AR.opGone || (AR.ndNext || 0) > arNow()) return;
    AR.ndNext = arNow() + 10000; arNudgeBtn();
    arSend({ t: 'nudge', m: AR.m.m });
  }
  function arNudged(m) {   // خصمك نبّهك
    if (!AR.m || AR.st !== 'q' || m.i !== AR.i || AR.mine != null) return;
    const n = $('#arndn'); if (n) { n.textContent = _T`⏰ ${(m.n || AR.m.op.n || _T('خصمك')).slice(0, 18)} يستعجلك، جاوب بسرعة!`; n.hidden = false; n.classList.remove('in'); void n.offsetWidth; n.classList.add('in');
      clearTimeout(AR.ndT); AR.ndT = setTimeout(() => { n.hidden = true; }, 3200); }
    const av = $('.ar-pl.op .av'); if (av && !RM()) { av.classList.remove('ar-shk'); void av.offsetWidth; av.classList.add('ar-shk'); }
    try { navigator.vibrate && navigator.vibrate([90, 60, 90]); } catch (e) {}
  }
  function arQ(m) {
    if (!AR.m) return;
    if (!AR.B) { AR.pendQ = m; return; }
    AR.pendQ = null;
    AR.st = 'q'; AR.i = m.i; AR.dl = m.dl; AR.lim = m.lim; AR.mine = m.mine != null ? m.mine : null; AR.opA = !!m.opAns;
    if (!$('#arsb')) arView();
    arBoard(); arNote(''); const nn = $('#arndn'); if (nn) nn.hidden = true;
    const it = arItem(m.i), n = AR.m.refs.length;
    if (!it) { $('#arq').innerHTML = _T('<div class="ar-hold">تعذّر عرض هذا السؤال. ننتقل للي بعده…</div>'); return; }
    const ty = it.type;
    let h = _T`<div class="q ar-q"><div class="hd"><span class="n">سؤال ${m.i + 1}<small>من ${n}</small></span><span class="tag">${AR_T[ty] || ''}</span></div>`;
    if (ty === 'quant') h += _T`<img class="qi" src="${it.img}" width="${it.w}" height="${it.h}" alt="سؤال ${m.i + 1}">`;
    else h += `<p class="ar-in ltr">${AR_IN[ty] || ''}</p><p class="txt ltr">${ty === 'ana' ? '<b>' + esc(it.q) + '</b>' : esc(it.q)}</p>`;
    const two = ty === 'quant' || it.opts.every(o => o.length <= 28);
    h += `<div class="opts ${two ? 'two' : ''}">` + it.opts.map((o, k) => `<button type="button" class="opt${AR.mine === k ? ' sel' : ''}" data-k="${k}" ${AR.mine != null ? 'disabled' : ''}><span class="L">${LETTERS[k]}</span><span class="ot">${esc(ty === 'quant' ? o.replace(/^[A-D]\)\s*/, '') : o)}</span></button>`).join('') + '</div>';
    h += `<div class="ar-st" id="arst">${AR.mine != null ? '' : _T('اختر إجابتك بسرعة<span class="kb">، أو اضغط 1 إلى 4 من الكيبورد</span>')}</div></div>`;
    $('#arq').innerHTML = h;
    document.querySelectorAll('#arq .opt').forEach(b => b.onclick = () => arAns(+b.dataset.k));
    arOpStatus();
    const bar = $('#arbar'), tm = $('#artm');
    const tick = () => {
      const left = Math.max(0, AR.dl - arNow()), s = Math.ceil(left / 1000);
      if (tm) { tm.textContent = fmtDur(s); tm.classList.toggle('low', s <= 5); }
      arNudgeBtn();
      if (bar) { bar.style.width = (left / AR.lim * 100).toFixed(1) + '%'; bar.classList.toggle('low', s <= 5); }
      if (left <= 0) { arStop(); const st = $('#arst'); if (st && AR.mine == null) st.textContent = _T('انتهى الوقت ⏱'); document.querySelectorAll('#arq .opt').forEach(b => b.disabled = true); }
    };
    arStop(); tick(); AR.tm = setInterval(tick, 200);
    window.scrollTo({ top: 0, behavior: RM() ? 'auto' : 'smooth' });
  }
  function arAns(k) {
    if (AR.st !== 'q' || AR.mine != null || !AR.m || arNow() > AR.dl + 500) return;
    AR.mine = k;
    document.querySelectorAll('#arq .opt').forEach(b => { b.disabled = true; b.classList.toggle('sel', +b.dataset.k === k); });
    arSend({ t: 'ans', m: AR.m.m, i: AR.i, c: k });
    arOpStatus();
  }
  function arRev(m) {
    if (!AR.m) return;
    AR.st = 'rev'; arStop(); AR.sc = m.sc;
    AR.hist[m.i] = { k: m.k, my: m.me.c, mo: m.me.ok, op: m.op.c, oo: m.op.ok, mp: m.me.p, opp: m.op.p };
    const op = AR.m.op;
    document.querySelectorAll('#arq .opt').forEach(b => {
      const k = +b.dataset.k; b.disabled = true; b.classList.remove('sel');
      if (k === m.k) b.classList.add('ok'); else if (k === m.me.c) b.classList.add('bad');
      if (k === m.op.c) b.insertAdjacentHTML('beforeend', _T`<span class="ar-om" title="اختيار خصمك">${avatarHtml(op.a, op.n, 24)}</span>`);
    });
    const st = $('#arst');
    if (st) st.innerHTML = `<span class="ar-mine ${m.me.ok ? 'ok' : 'bad'}">${m.me.ok ? _T`صح! <bdi dir="ltr">+${m.me.p}</bdi>` : m.me.c == null ? _T('ما جاوبت') : _T('إجابتك خطأ')}</span><span class="ar-his">${esc(op.n || _T('خصمك'))}: ${m.op.ok ? _T`صح <bdi dir="ltr">+${m.op.p}</bdi>` : m.op.c == null ? _T('ما جاوب') : _T('خطأ')}</span>`;
    if (m.me.ok) arPop('#ars0', m.me.p); if (m.op.ok) arPop('#ars1', m.op.p);
    arBoard(); AR.opA = false; arOpStatus(); const nn = $('#arndn'); if (nn) nn.hidden = true;
    const tm = $('#artm'); if (tm) tm.classList.remove('low');
  }
  function arPop(sel, p) {
    const el = $(sel); if (!el) return; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
    if (RM()) return; const s = document.createElement('span'); s.className = 'ar-pop'; s.textContent = '+' + p; el.parentElement.appendChild(s); setTimeout(() => s.remove(), 1200);
  }
  function arEnd(m) {
    if (!AR.m) return;
    AR.st = 'end'; AR.end = m; arStop(); window.onbeforeunload = null; AR.sc = m.sc;
    AR.done = m.done; m.keys.forEach((k, j) => { if (j < m.done && !AR.hist[j]) AR.hist[j] = { k, my: m.my[j], mo: m.my[j] === k, op: m.op[j], oo: m.op[j] === k, mp: m.pts[0][j], opp: m.pts[1][j] }; });
    AR.i = -1; arBoard(); arOpStatus(); const qc = $('#arqc'); if (qc) qc.innerHTML = `${m.done}<small>/${AR.m.refs.length}</small>`; const tm = $('#artm'); if (tm) tm.textContent = _T('انتهت'); const bar = $('#arbar'); if (bar) bar.style.width = '0%';
    const qt = $('#arqt'); if (qt) qt.remove();
    const op = AR.m.op, win = m.res === 'win', why = m.why;
    const head = { win: _T('فزت!'), loss: _T('خسرت هالمرة'), draw: _T('تعادل') }[m.res];
    const sub = why === 'quit' ? (win ? _T('خصمك انسحب من المباراة.') : _T('انسحبت من المباراة.')) : why === 'left' ? (win ? _T('انقطع اتصال خصمك وما رجع.') : _T('انقطع اتصالك وما رجعت في الوقت.'))
      : win ? _T`جاوبت ${m.cor[0]} صح من 20 وجبت نقاط أكثر من ${esc(op.n || _T('خصمك'))}.` : m.res === 'draw' ? _T('نفس النقاط بالضبط!') : _T`${esc(op.n || _T('خصمك'))} جاب نقاط أكثر. راجع الأسئلة تحت وارجع أقوى.`;
    const rt = m.rated && m.r ? _T`<p class="ar-rtc">تصنيفك <b>${m.r.now}</b> <em class="${m.r.d >= 0 ? 'up' : 'dn'}" dir="ltr">${m.r.d >= 0 ? '+' : ''}${m.r.d}</em></p>` : _T('<p class="ar-rtc">مباراة بدون تصنيف</p>');
    $('#arq').innerHTML = _T`<section class="ar-end ${m.res}">
      <div class="ar-eh"><h2>${head}</h2><p>${sub}</p></div>
      <div class="ar-fin"><div class="me">${avatarHtml(AR.m.me.a || arMe().a, arMe().n, 56)}<b dir="ltr">${m.sc[0]}</b><span>${m.cor[0]} صح</span></div><span class="ar-fx">–</span><div class="op">${avatarHtml(op.a, op.n, 56)}<b dir="ltr">${m.sc[1]}</b><span>${m.cor[1]} صح</span></div></div>
      ${rt}
      ${isFree() && AR.left === 0 ? _T`<div class="ar-acts c"><button class="rz-go" data-sub>⭐ اشترك والعب بدون حد</button><button class="btn ghost" id="arbk">رجوع للساحة</button></div><p class="ar-free">هذي كانت آخر مباراة مجانية لك اليوم، وترجع لك ${FREE_GAMES} مباريات بكرة.</p>`
        : _T`<div class="ar-acts c"><button class="rz-go" id="arag">إعادة المباراة</button><button class="btn" id="arnw">خصم جديد</button><button class="btn ghost" id="arbk">رجوع للساحة</button></div>${isFree() && AR.left != null ? _T`<p class="ar-free">باقي لك <b>${AR.left}</b> من ${FREE_GAMES} مباريات مجانية اليوم</p>` : ''}`}
      <p class="ar-agn" id="aragn" aria-live="polite"></p>
      ${m.done ? _T`<details class="ar-rv" id="arrvd"><summary>${EN ? (m.done === 1 ? 'Review the question and its answer' : `Review the ${m.done} questions and their answers`) : `راجع ${m.done === 20 ? 'الأسئلة الـ20' : m.done === 1 ? 'السؤال' : 'الأسئلة الـ' + m.done} وإجاباتها`}</summary><div id="arrv"></div></details>` : ''}
    </section>`;
    if (win && !RM()) confetti();
    if (AR.info) { if (m.rated && m.r) AR.info.r = m.r.now; AR.info.hist = null; }
    const ag = $('#arag'); if (ag) ag.onclick = () => { arSend({ t: 'again', m: m.m }); };
    const nw = $('#arnw'); if (nw) nw.onclick = () => { AR.st = 'lobby'; AR.m = null; renderArena().then(() => arFind()); };
    bindSub($('#arq'));
    $('#arbk').onclick = () => { AR.st = 'lobby'; AR.m = null; arClose(); renderArena(); };
    const rvd = $('#arrvd'); if (rvd) rvd.addEventListener('toggle', async () => { const r = $('#arrv'); if (!r || r.dataset.on) return; r.dataset.on = 1;
      if (!isFree()) { r.innerHTML = '<div class="center"><div class="spin" style="margin:0 auto"></div></div>'; try { AR.T = await arTest(AR.m.test); } catch (e) {} }   // الشرح من ملف الاختبار (للمشتركين)
      r.innerHTML = arReview(); bindSub(r); }, { once: true });
  }
  function arReview() {
    const op = AR.m.op;
    const full = (r) => AR.T ? AR.T.sections[r[0] - 1].items[r[1]] : null;
    return (isFree() ? _T('<p class="ar-exl">🔒 شرح كل سؤال للمشتركين في الدورة. <button type="button" class="lnk" data-sub>اشترك</button></p>') : '') + AR.m.refs.slice(0, AR.done == null ? AR.m.refs.length : AR.done).map((r, j) => {
      const it = arItem(j), h = AR.hist[j] || {}; if (!it) return ''; const ty = it.type, fx = full(r), exp = fx && fx.exp;
      const lab = o => esc(ty === 'quant' ? o.replace(/^[A-D]\)\s*/, '') : o);
      return _T`<article class="ar-ri"><div class="ar-rih"><b>سؤال ${j + 1}</b><span class="tag">${AR_T[ty] || ''}</span><span class="ar-rir ${h.mo ? 'ok' : 'bad'}">${h.mo ? _T`أنت صح +${h.mp || 0}` : h.my == null ? _T('ما جاوبت') : _T('أنت خطأ')}</span><span class="ar-rio">${esc(op.n || _T('خصمك'))}: ${h.oo ? _T('صح') : h.op == null ? _T('ما جاوب') : _T('خطأ')}</span></div>
        ${ty === 'quant' ? _T`<img src="${it.img}" width="${it.w}" height="${it.h}" alt="سؤال ${j + 1}" loading="lazy">` : `<p class="ltr">${esc(it.q)}</p>`}
        <ul class="ar-ro ltr">${it.opts.map((o, k) => `<li class="${k === h.k ? 'k' : k === h.my ? 'w' : ''}"><b>${LETTERS[k]}</b> ${lab(o)}${k === h.my ? _T(' <small>اختيارك</small>') : ''}${k === h.op ? _T(' <small>خصمك</small>') : ''}</li>`).join('')}</ul>
        ${exp ? _T`<details class="ar-ex"><summary>الشرح</summary><div>${fmtExp(exp)}</div></details>` : ''}</article>`;
    }).join('');
  }

  // 🐞 خطأ ما توقعناه في المتصفح: ينرسل للخادم (cerr) ويطلع للمالك في «الإعدادات والسجل» — أول 5 أخطاء مختلفة في الجلسة، وبدون أي بيانات غير نص الخطأ والصفحة
  { const seen = {}; let n = 0;
    const send = CERR = (msg, src) => { try { msg = String(msg || '').slice(0, 280); if (!msg || seen[msg] || n >= 5 || !auth || !auth.session || /Script error|ResizeObserver|extension:|Load failed|NetworkError|Failed to fetch|AbortError/i.test(msg)) return; seen[msg] = 1; n++;
      api({ op: 'cerr', session: auth.session, msg: msg + (src ? ' @' + src : ''), url: (location.pathname + location.hash).replace(/[?&=].*$/, '').slice(0, 120), ua: navigator.userAgent.slice(0, 150) }).catch(() => {}); } catch (e) {} };
    window.addEventListener('error', e => { if (e && e.message) send(e.message, e.filename ? String(e.filename).split('/').pop().split('?')[0] + ':' + (e.lineno || 0) : ''); });
    window.addEventListener('unhandledrejection', e => { const r = e && e.reason; if (r && (r.stack || r.message) && !/API not configured|locked|bad key/.test(r.message || '')) send((r.name || 'Error') + ': ' + (r.message || ''), String(r.stack || '').split('\n')[1] ? String(r.stack).split('\n')[1].trim().slice(0, 80) : ''); }); }
  // 🤖 المساعد الذكي «اشرح لي» (assets/ai.js): نفس منسّق المعادلات، ونافذة الاشتراك للزائر
  if (window.QGAI) QGAI.init({ api: QG.API, session: () => auth && auth.session, fmt: arFx, free: isFree, onSub: () => subDlg('', 'المساعد الذكي'), onAuth: r => setTimeout(() => { QGAI.close(); logout(esc(r.msg || '')); }, 1800),   // i18n:skip (اسم الإحصائية بالعربي)
    help: { find: helpFind, profile: helpProfile, link: helpLink, act: advAct, name: () => firstName(auth && (auth.display || auth.name)) } });   // 🙋 المساعد العام
  applyFs(); applyTheme();
  // 💳 الرجوع من صفحة الدفع: تاب يضيف ?tap_id=chg_… لرابط الرجوع — نحفظه ونروح لصفحة التحقق
  (function () { const m = /[?&]tap_id=(chg_[A-Za-z0-9]+)/.exec(location.search); if (!m) return; try { sessionStorage.setItem(PAY_SS, m[1]); } catch (e) {} history.replaceState(null, '', location.pathname + '#paid'); })();
  // 🎁 رابط «ادعُ صديقك» (/p/?r=<كود>): نحفظ الكود 30 يوم ونشيله من الرابط — refSend يربطه بحسابه بعد ما يسجّل
  (function () { const m = /[?&]r=([A-Za-z0-9]{4,12})(?:&|$)/.exec(location.search); if (!m) return; lsSet(REF_LS, { c: m[1].toLowerCase(), at: Date.now() }); try { const u = new URL(location.href); u.searchParams.delete('r'); history.replaceState(null, '', u.pathname + u.search + u.hash); } catch (e) {} })();
  if (!gsiFromHash()) route();
})();
