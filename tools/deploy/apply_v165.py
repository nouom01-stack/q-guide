# v165 for the live site: removes the 99 result (student withdrew consent, 1 Dec 2026) + the phone chat fixes.
# Usage (from the Q-Guide folder):  python apply_v165.py site_restore\dist164 site_restore\dist165
# Copies the first folder to the second, then edits the copy. Stops without writing if any expected text is missing.
import sys, os, re, shutil
src, dst = sys.argv[1], sys.argv[2]
if os.path.exists(dst): sys.exit('stop: ' + dst + ' already exists')
P = lambda *a: os.path.join(dst, *a)
edits = {}
def rd(rel):
    if rel not in edits: edits[rel] = open(os.path.join(src, *rel.split('/')), encoding='utf-8').read()
    return edits[rel]
def rep(rel, old, new, regex=False):
    s = rd(rel)
    if regex:
        s2, n = re.subn(old, new, s, count=1, flags=re.S)
    else:
        n = s.count(old); s2 = s.replace(old, new, 1)
    if n < 1: sys.exit('stop: text not found in ' + rel + ': ' + (old[:80]))
    edits[rel] = s2

# 1) landing page: the 99 card
rep('index.html', r'[ \t]*<li class="rc">\s*<div class="rct">\s*<a class="rim" href="/assets/results/r99-full\.jpg".*?</li>\n', '', regex=True)
for f in ['index.html', 'f/index.html', 'why/index.html']:
    rep(f, r'/assets/land\.css\?v=\d+', '/assets/land.css?v=165', regex=True)
rep('assets/land.css', '.rcs{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr))', '.rcs{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr))')
# 2) the practice app
rep('p/app.js', r"\n[ \t]*\{ n: 99, sn: 4,[^\n]*", '', regex=True)
rep('p/app.js', '<b>99</b><b>97</b>', '<b>97</b>')
rep('p/app.js', "نتائج طلابنا في نوفمبر: 99 و97 و94 و92", "نتائج طلابنا في نوفمبر: 97 و94 و92")
rep('p/app.js', "el.querySelector('#tbadv').onclick = () => { if (isFree()) { if (window.QGAI) QGAI.help(); } else location.hash = 'advisor'; };",
    "el.querySelector('#tbadv').onclick = () => { if (window.QGAI && QGAI.help) QGAI.help(); else location.hash = 'advisor'; };   // v165: «مرشدي» يفتح المحادثة مباشرة")
rep('p/app.css', '.resp .rcs{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr))', '.resp .rcs{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr))')
rep('p/index.html', r'/p/app\.js\?v=\d+', '/p/app.js?v=165', regex=True)
rep('p/index.html', r'/p/app\.css\?v=\d+', '/p/app.css?v=165', regex=True)
# 3) the assistant chat on phones: full screen, 16px field (no iPhone zoom), no scroll bar
rep('assets/ai.js', """  .qgai-p{width:100%;height:min(88vh,100%);height:88dvh;border-radius:22px 22px 0 0;transform:translateY(40px)}
  .qgai-h{padding-top:18px;position:relative}
  .qgai-h:before{content:"";position:absolute;top:7px;left:50%;width:40px;height:4px;margin-left:-20px;border-radius:4px;background:var(--line,#E1E6F0)}""",
"""  .qgai{background:var(--card,#fff)}
  .qgai-p{width:100%;max-width:none;height:100%;height:100dvh;border-radius:0;box-shadow:none;padding-top:env(safe-area-inset-top,0px);transform:translateY(24px)}
  .qgai-h{position:relative}
  .qgai-ht{min-width:0}.qgai-ht b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .qgai-f textarea{font-size:16px}
  .qgai-log{overscroll-behavior:contain;scrollbar-width:none}
  .qgai-log::-webkit-scrollbar{display:none}""")
# 4) bottom bar on the arena page (hidden inside a match) + the Apple / Google buttons (17px bold; Apple black unless the site's dark theme)
rep('p/app.js', "words)$/.test(h) || /^board/.test(h)", "words|arena)$/.test(h) || /^board/.test(h)")
rep('p/app.js', "h === 'advisor' ? 'adv' : h === 'me'", "h === 'advisor' ? 'adv' : h === 'arena' ? 'arena' : h === 'me'")
if 'class="nab' in rd('p/app.js') or '.nab' in rd('p/app.css'):
    pass
s0 = rd('p/app.css')
if '.login .nab{' in s0:
    rep('p/app.css', r'\.login \.nab\{[^}]*\}', '.login .nab{display:flex;align-items:center;justify-content:center;gap:10px;height:52px;border-radius:14px;font-family:inherit;font-size:17px;font-weight:700;line-height:1;cursor:pointer;width:100%;-webkit-appearance:none;appearance:none}', regex=True)
    rep('p/app.css', '@media (prefers-color-scheme:dark){.login .nab.apl{background:#fff;color:#000}}', '[data-theme="dark"] .login .nab.apl{background:#fff;color:#000}')
edits['p/app.css'] = rd('p/app.css') + "\nbody:has(main.arm) .tbar{display:none}\n"
for f in ['p/index.html', 'test/index.html']:
    rep(f, r'/assets/ai\.js\?v=\d+', '/assets/ai.js?v=165', regex=True)

# all edits found: now write
shutil.copytree(src, dst)
for rel, s in edits.items():
    open(P(*rel.split('/')), 'w', encoding='utf-8', newline='').write(s)
for f in ['r99.jpg', 'r99-full.jpg']:
    x = P('assets', 'results', f)
    if os.path.exists(x): os.remove(x)
left = [r for r in edits if 'r99' in open(P(*r.split('/')), encoding='utf-8').read()]
if left: sys.exit('warning: r99 still in ' + ', '.join(left))
print('done: ' + dst + ' (' + str(len(edits)) + ' files edited, 99 removed)')
