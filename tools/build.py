#!/usr/bin/env python3
"""Builds usec-worker.js: the live website + sign-in + bot in one file to paste into Cloudflare.
Also writes site_test.html (assets inlined) for checking the look without a server."""
import glob, os, base64, json, re, sys
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = open(f"{ROOT}/design/Main.dc.html").read()

# ---------- assets referenced by the design ----------
ASSET_FILES = {
    "65868f515c67b40c0aa2bff1858a2b05": (f"{ROOT}/assets/logo.png", "image/png"),
    "c3bd3c73104c51bf22783dd046f0f70e": (f"{ROOT}/assets/graphics/deployment-banner.png", "image/png"),  # deployment post banner
    "35bea3bc6df6d035bb1e225310cd54fb": (f"{ROOT}/assets/fonts/korataki.ttf", "font/ttf"),
    "cedc73c63816d7c41aee37c8130c3e69": (f"{ROOT}/assets/fonts/strategycide.otf", "font/otf"),
    "74e1869ae7faac37d0ad8e3ee02eb175": (f"{ROOT}/assets/reference/emoji-reference-sheet.png", "image/png"),
    "1184a2cfaee151267cfb044e64c6d3a4": (f"{ROOT}/assets/reference/factions-logo.png", "image/png"),
    "0336a60023a808d36b0325cd3876d261": (f"{ROOT}/assets/reference/oceanpoint-civilian-operations-logo.png", "image/png"),
}
for name, bid in {'careers-1-now-hiring': '35e658b66e18e07404d95a8df80f549f', 'careers-2-requirements': '088f54b88b4d5f60ac91b0f6ce197a4b', 'careers-3-banner': 'c058de2d5ffbf34f6b68bbe19f5c0912', 'careers-4-story': '05262754e6c2677e025e56fa1fff18fc', 'careers-5-terms': '3eadc0acee17e426401b30c7e76aa802', 'priority-1-membership': 'fe77631f20109fb9090e517420a3d4ad', 'priority-2-savings': '75153639def55f7a7f0a9ed83e4333a1', 'priority-3-banner': 'c377e7c1eebe5db8a1aac73a3e356ea9', 'priority-4-story': 'ab47cf057f45736d06d7dd33bcd749a7', 'priority-5-card': 'd2c3d993d87cac67963a08fc83b0bbfa'}.items():
    ASSET_FILES[bid] = (f"{ROOT}/assets/graphics/{name}.png", "image/png")
for name, bid in {"Trips410": "6b8a0f3adbc288fcd94be90a11316804", "noniesB2": "b223b8cd5e1dde3729818dfb7cc4a43e", "fishyw1mpy": "9c2e51c92228c93559cf3b4c51013193", "TheNathan444": "9d54dbcf87f3fe882d52770419e352e4", "Arxnel": "bc2b6fd050f879a114183c4dab3b21d7", "karuma1471": "7affe63fd2f9570431b691438c186d43", "grumpy_cat563": "8c2b222e6e5e039ff506381f8bd7d6f3"}.items():
    ASSET_FILES[bid] = (f"{ROOT}/assets/avatars/{name}.jpg", "image/jpeg")
for name, bid in {'administration': 'da0f1a85d409c20680eccf0eebf01979'}.items():
    ASSET_FILES[bid] = (f"{ROOT}/assets/ranks/{name}.svg", "image/svg+xml")
for name, bid in {'deploymentlead': '4944e2a4f6525206132bd0dc634454ea', 'advisor': 'b269aa2f72c59fc0ca49cda243e1c7c3'}.items():  # redrawn in the metal style
    ASSET_FILES[bid] = (f"{ROOT}/assets/ranks/{name}.png", "image/png")
for name, bid in {'divisionleader': '35c1a8a1eaba4333e2a9977b3d9e8a76', 'highcommand': 'e4ffff36a3d04a523a31016b12abfcee', 'captain': 'aba56c69054fb8646de16a0576667fee', 'lieutenant': '76703bbfd1959063aa9649a217783cc7', 'sergeant': '776949e0cc0f6e7440ef188c5377a750', 'corporal': 'ddd91bdd379899d7fde716e0e89ab5f1', 'private': '2b662f3b96127e755831789106304944', 'pfc': '6cc8c9220ec511bee50714db1608ee23'}.items():
    ASSET_FILES[bid] = (f"{ROOT}/assets/ranks/{name}.png", "image/png")
used = sorted(set(re.findall(r"/_blob/([0-9a-f]{32})", src)) | {k for k in ASSET_FILES if k in src})  # also ids named only in the script (Assets page)
missing = [u for u in used if u not in ASSET_FILES]
assert not missing, missing
assets = {bid: (ASSET_FILES[bid][1], base64.b64encode(open(ASSET_FILES[bid][0], "rb").read()).decode()) for bid in used}

# ---------- pull the design apart ----------
css = src[src.index("<style>") + 7: src.index("</style>")]
body = src[src.index("</helmet>") + 9: src.index("</x-dc>")]
script = src[src.index("class Component"): src.index("</script>", src.index("class Component"))]

def rep(text, a, b, count=1):
    n = text.count(a)
    assert n == count, (n, a[:90])
    return text.replace(a, b)

# CSS: page entrance animation only when the page changes (the runtime adds .anim)
css = css.replace("main>*{animation", "main.anim>*{animation").replace("main>*:nth-child", "main.anim>*:nth-child")

# Template: selects can't hold <sc-for>, so repeated options become data-for options
body = re.sub(r'<sc-for list="\{\{ ([\w.]+) \}\}" as="(\w+)" hint-placeholder-count="\d+"><option([^>]*)>(.*?)</option></sc-for>',
              r'<option data-for="\1" data-as="\2"\3>\4</option>', body)
assert "<sc-for" not in "".join(re.findall(r"<select.*?</select>", body, re.S))
# live statuses: drop the "preview" note
body = rep(body, "<span>Statuses below are a preview until the site is connected to Roblox.</span>", "")
# contract cards: live Roblox headshot when available
body = rep(body, '<sc-if value="{{ b.hasAvatar }}" hint-placeholder-val="{{ false }}">',
           '<sc-if value="{{ b.hasRbx }}"><img src="{{ b.rbxAvatar }}" alt="" style="display: block; width: 100%; height: 100%; object-fit: cover"></sc-if><sc-if value="{{ b.hasAvatar }}" hint-placeholder-val="{{ false }}">')
# roster cards: Roblox avatar + Discord picture when synced
body = rep(body, 'font-size: 20px; font-weight: 700" title="Roblox avatar">{{ m.initial }}</span>',
           'font-size: 20px; font-weight: 700; overflow: hidden" title="Roblox avatar"><sc-if value="{{ m.hasRbx }}"><img src="{{ m.robloxAvatar }}" alt="" style="width: 100%; height: 100%; object-fit: cover"></sc-if><sc-if value="{{ m.noRbx }}">{{ m.initial }}</sc-if></span>', 2)
disc_svg_start = '<span title="{{ m.discordLabel }}" style="position: absolute; right: -6px; bottom: -6px; width: 26px; height: 26px; display: flex; align-items: center; justify-content: center; border-radius: 999px; background: var(--text); color: var(--bg); border: 3px solid var(--surface)">'
assert body.count(disc_svg_start) == 2
body = body.replace(disc_svg_start, disc_svg_start.replace('border: 3px solid var(--surface)">', 'border: 3px solid var(--surface); overflow: hidden"><sc-if value="{{ m.hasDisc }}"><img src="{{ m.discordAvatar }}" alt="" style="width: 100%; height: 100%; object-fit: cover"></sc-if><sc-if value="{{ m.noDisc }}">'))
body = body.replace('</svg></span></sc-if>\n</span>\n<div style="min-width: 0"><p style="margin: 0; font-weight: 700; font-size: 16px; overflow-wrap: anywhere">',
                    '</svg></sc-if></span></sc-if>\n</span>\n<div style="min-width: 0"><p style="margin: 0; font-weight: 700; font-size: 16px; overflow-wrap: anywhere">')
assert body.count('</svg></sc-if></span>') == 2
# header: show the signed-in person's initial

# Script: real sign-in, live Roblox data, admin-only Manage
script = rep(script, "signIn: set({ authed: true, page: 'home' }), signOut: set({ authed: false }),",
             "signIn: () => { location.href = '/auth/login?next=' + encodeURIComponent(location.pathname === '/' ? '/portal' : location.pathname); }, signOut: () => { location.href = '/auth/logout'; },")
script = rep(script, "    const SL = {", "    const RBX = (n) => (s.rbx || {})[String(n).toLowerCase()] || {};\n    const SL = {")
script = rep(script, "]; const B = (s.bRaw || BRAW).map(", "]; const B = (s.bRaw || BRAW).map((r) => (RBX(r[2]).status ? [...r.slice(0, 8), RBX(r[2]).status] : r)).map(")
script = rep(script, "avClass: 'av av-' + roblox, hasAvatar: !!RID[roblox], noAvatar: !RID[roblox],",
             "avClass: 'av av-' + roblox, rbxAvatar: RBX(roblox).avatar || '', hasRbx: !!RBX(roblox).avatar, hasAvatar: !!RID[roblox] && !RBX(roblox).avatar, noAvatar: !RID[roblox] && !RBX(roblox).avatar,")
script = rep(script, "profile: RID[roblox] ?", "profile: RBX(roblox).profile ? RBX(roblox).profile : RID[roblox] ?")
script = rep(script, "discordLabel: m.discord ? '@' + m.discord : 'Discord not linked', isLinked: !!m.discord, profile: 'https://www.roblox.com/user.aspx?username=' + encodeURIComponent(m.roblox || '') });",
             "...(() => { const me = s.me || {}; const mine = !!me.id && (m.discordId === me.id || String(m.roblox || '').toLowerCase() === String(me.name || '').split(/[\\s|(]/)[0].toLowerCase());"
             " const handle = m.discord || (mine ? me.handle : ''), dav = m.discordAvatar || (mine ? me.avatar : ''), rav = m.robloxAvatar || RBX(m.roblox).avatar || '';"
             " return { isLinked: !!(handle || dav || m.discordId), discordLabel: handle ? '@' + handle : 'Discord not linked', robloxAvatar: rav, discordAvatar: dav, hasRbx: !!rav, noRbx: !rav, hasDisc: !!dav, noDisc: !dav,"
             " profile: m.robloxProfile || RBX(m.roblox).profile || 'https://www.roblox.com/user.aspx?username=' + encodeURIComponent(m.roblox || '') }; })() });")
# sheet members are seeds: never saved as manual members
script = re.sub(r"(\{ id: \d+, discord: '', roblox: '[^']+', rank: '[^']+', joined: '[^']+')( \})", r"\1, seed: true\2", script)
assert script.count("seed: true") == 16, script.count("seed: true")
# Manage tab only for admins; non-admins who land on it go home

# seed lists for the server (so bot commands keep the existing entries)
def grab(name):
    i = script.index(f"const {name} = ")
    j = script.index("]; const", i)
    return script[i + len(f"const {name} = "): j + 1]
seeds = {"contracts": grab("BRAW"), "ledger": grab("LRAW")}
import json as _json
seeds["names"] = _json.dumps(sorted(set(re.findall(r"roblox: '([^']+)', rank: '[^']+', joined:", script))))
assert len(_json.loads(seeds["names"])) > 5, seeds["names"]
gi = script.index("const GRAW = "); gj = script.index(";", gi)
seeds["groups"] = script[gi + len("const GRAW = "): gj]
ii = script.index("const INVRAW = "); ij = script.index("}];", ii) + 2
seeds["inventory"] = script[ii + len("const INVRAW = "): ij]

RUNTIME = r"""
(function(){
const LIVE = !window.__TEST__;
const tpl = document.getElementById('tpl'), app = document.getElementById('app');
const WHOLE = /^\{\{\s*([^}]+?)\s*\}\}$/, HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
const lookup = (p, sc) => { p = p.trim(); if (p === 'true') return true; if (p === 'false') return false; if (/^-?\d+(\.\d+)?$/.test(p)) return Number(p); return p.split('.').reduce((o, k) => (o == null ? undefined : o[k]), sc); };
const interp = (str, sc) => str.replace(HOLE, (_, p) => { const v = lookup(p, sc); return v == null ? '' : String(v); });
const child = (sc, k, v) => { const c = Object.create(sc); c[k] = v; return c; };
function build(node, sc, out) {
  if (node.nodeType === 3) { out.push(document.createTextNode(interp(node.data, sc))); return; }
  if (node.nodeType !== 1) return;
  const tag = node.localName;
  if (tag === 'sc-if') { const m = WHOLE.exec(node.getAttribute('value') || ''); if (m && lookup(m[1], sc)) node.childNodes.forEach((c) => build(c, sc, out)); return; }
  if (tag === 'sc-for') { const m = WHOLE.exec(node.getAttribute('list') || ''); const list = (m && lookup(m[1], sc)) || []; const as = node.getAttribute('as'); list.forEach((it, i) => { const c = child(sc, as, it); c.$index = i; node.childNodes.forEach((n) => build(n, c, out)); }); return; }
  if (node.hasAttribute('data-for')) { const list = lookup(node.getAttribute('data-for'), sc) || []; const as = node.getAttribute('data-as'); list.forEach((it) => out.push(el(node, child(sc, as, it)))); return; }
  out.push(el(node, sc));
}
function el(node, sc) {
  const e = document.createElementNS(node.namespaceURI, node.localName);
  let value; const evs = [];
  for (const a of node.attributes) {
    const n = a.name, v = a.value;
    if (n === 'data-for' || n === 'data-as' || n.startsWith('hint-')) continue;
    if (n.startsWith('on')) { const m = WHOLE.exec(v); if (m) { const fn = lookup(m[1], sc); if (typeof fn === 'function') evs.push([n.slice(2), fn]); } continue; }
    if (n === 'value' && /^(select|input|textarea)$/.test(node.localName)) { value = interp(v, sc); continue; }
    if (/^(checked|selected|disabled|open|multiple|readonly)$/.test(n) && v.includes('{{')) { const bv = interp(v, sc); if (!bv || bv === 'false') continue; }
    e.setAttribute(n, interp(v, sc));
  }
  node.childNodes.forEach((c) => { const o = []; build(c, sc, o); o.forEach((x) => e.appendChild(x)); });
  evs.forEach(([ev, fn]) => e.addEventListener(ev === 'change' && /^(input|textarea)$/.test(node.localName) ? 'input' : ev, fn));
  if (value !== undefined) e.value = value;
  return e;
}
let comp, lastKey, frame, seenAnim = new Set();
// The top bar shows every page when they fit on one line (tightening the spacing if that helps), and the menu only when they don't
function fitNav() {
  const root = document.documentElement, hdr = app.querySelector('.hrow'), nav = hdr && hdr.querySelector('.nav-full');
  if (!nav) return;
  const first = hdr.firstElementChild;
  const fits = () => nav.offsetWidth > 0 && nav.scrollWidth <= nav.clientWidth + 1 && [...hdr.children].every((el) => !el.offsetWidth || Math.abs(el.offsetTop - first.offsetTop) < 8);
  root.classList.remove('nav-menu', 'nav-tight', 'nav-tighter'); root.classList.add('nav-fit');
  if (fits()) return;
  root.classList.add('nav-tight'); if (fits()) return;
  root.classList.add('nav-tighter'); if (fits()) return;
  root.classList.remove('nav-fit', 'nav-tight', 'nav-tighter'); root.classList.add('nav-menu');
}
let fitFrame; window.addEventListener('resize', () => { cancelAnimationFrame(fitFrame); fitFrame = requestAnimationFrame(fitNav); });
// Text boxes grow with what's typed (browsers without CSS field-sizing: Safari, Firefox)
const GROWS = typeof CSS !== 'undefined' && CSS.supports && CSS.supports('field-sizing', 'content');
function grow(t) {
  if (GROWS || !t || t.tagName !== 'TEXTAREA') return;
  const min = parseFloat(getComputedStyle(t).minHeight) || 0, max = window.innerHeight * 0.7;
  t.style.height = 'auto';
  const h = Math.max(min, t.scrollHeight + t.offsetHeight - t.clientHeight);
  t.style.height = Math.min(h, max) + 'px';
}
document.addEventListener('input', (e) => grow(e.target));
window.addEventListener('resize', () => document.querySelectorAll('textarea').forEach(grow));
const toast = (msg) => comp.setState({ toast: msg });
const KMAP = { bRaw: 'contracts', gRaw: 'groups', lRaw: 'ledger', extraRules: 'rules', invRaw: 'inventory', rbxNames: 'rbxnames', hbDocs: 'handbook' };
window.USEC_LOG = (entry) => fetch('/api/ledger-entry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(entry) })
  .then((r) => r.json().catch(() => ({})).then((j) => { if (!r.ok) throw new Error(j.error || "Couldn't log that entry"); return j; }));
window.USEC_ADDITEM = (item) => fetch('/api/inventory-item', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(item) })
  .then((r) => r.json().catch(() => ({})).then((j) => { if (!r.ok) throw new Error(j.error || "Couldn't add that item"); return j; }));
window.USEC_DECIDE = (id, status) => fetch('/api/manage/requests', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, status }) })
  .then((r) => r.json().catch(() => ({})).then((j) => { if (!r.ok) throw new Error(j.error || "Couldn't save that decision"); return j; }));
window.USEC_RBX = (names) => fetch('/api/roblox?users=' + encodeURIComponent(names.join(','))).then((r) => r.json()).then((list) => {
  const rbx = Object.assign({}, comp.state.rbx || {});
  names.forEach((n) => { const x = (list || []).find((y) => y.found && String(y.name).toLowerCase() === n.toLowerCase()); rbx[n.toLowerCase()] = x || { found: false }; });
  comp.setState({ rbx }, true);
}).catch(() => {});
const postJSON = (url, body, fail) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })
  .then((r) => r.json().catch(() => ({})).then((j) => { if (!r.ok) throw new Error(j.error || fail); return j; }));
window.USEC_PROMOTE = (body) => postJSON('/api/manage/promote', body, "Couldn't promote them");
window.USEC_PROMOSETUP = () => postJSON('/api/manage/promosetup', {}, "Couldn't load Discord settings");
window.USEC_PROMOCFG = (config) => postJSON('/api/manage/promoconfig', { config }, "Couldn't save settings");
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && comp && comp.state.mercPop) { comp.setState({ mercPop: false }, true); return; } if (e.key === 'Escape' && comp && comp.state.celebrate) comp.setState({ celebrate: null }, true); else if (e.key === 'Escape' && comp && comp.state.bSlug && !comp.state.searchOpen) comp.setState({ bSlug: null }); });
// "/" or Ctrl+K opens the site search (not while typing in a box)
document.addEventListener('keydown', (e) => {
  if (!comp || !comp.state.authed || (comp.state.me && comp.state.me.guest)) return;
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '') || (document.activeElement && document.activeElement.isContentEditable);
  if ((e.key === '/' && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) { e.preventDefault(); lastVals.openSearch && lastVals.openSearch(); }
  else if (e.key === 'Escape' && comp.state.searchOpen) comp.setState({ searchOpen: false }, true);
});
window.USEC_APPLY = (type, answers) => postJSON('/api/apply', { type, answers }, "Couldn't send your application");
window.USEC_APPLY_EDIT = (id, answers) => postJSON('/api/apply-edit', { id, answers }, "Couldn't save your answers");
window.USEC_APPLY_WITHDRAW = (id) => postJSON('/api/apply-withdraw', { id }, "Couldn't withdraw it");
window.USEC_APPDECIDE = (id, status, note) => postJSON('/api/manage/appdecide', { id, status, note }, "Couldn't save that decision");
window.USEC_REMOVEMEMBER = (discordId) => postJSON('/api/manage/removemember', { discordId }, "Couldn't remove them").then((j) => { refreshHub(); return j; });
const refreshHub = () => fetch('/api/hub').then((r) => r.json()).then((j) => { if (j && j.hub) comp.setState({ hub: j.hub }, true); }).catch(() => {});
// The official ER:LC map comes on a light grey background: swap that for the site's black (flood fill from the edges, so nothing inside the island changes)
const mapCache = {};
window.USEC_MAPIMG = (url) => { if (mapCache[url]) return mapCache[url]; mapCache[url] = new Promise((done) => {
  const img = new Image(); img.decoding = 'async';
  img.onload = () => { try {
    const k = Math.min(1, 4096 / Math.max(img.naturalWidth, img.naturalHeight)), w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0, w, h);
    const id = cx.getImageData(0, 0, w, h), px = new Uint32Array(id.data.buffer), seen = new Uint8Array(w * h), st = new Int32Array(w * h); let sp = 0;
    const bg = (v) => { const r = v & 255, g = (v >> 8) & 255, b = (v >> 16) & 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mn > 165 && mx - mn < 22; };
    const push = (i) => { if (!seen[i] && bg(px[i])) { seen[i] = 1; st[sp++] = i; } };
    for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); } for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
    const BLACK = 0xFF0F0E0E;
    while (sp) { const i = st[--sp]; px[i] = BLACK; const x = i % w; if (x > 0) push(i - 1); if (x < w - 1) push(i + 1); if (i >= w) push(i - w); if (i < w * (h - 1)) push(i + w); }
    cx.putImageData(id, 0, 0); cv.toBlob((bl) => done(bl ? URL.createObjectURL(bl) : url), 'image/png');
  } catch (e) { done(url); } };
  img.onerror = () => done(url); img.src = url; }); return mapCache[url]; };
window.USEC_DEPLOY = (body) => postJSON('/api/deploy', body, "Couldn't do that").then((j) => { const o = {}; if (j.deploy) { o.deploy = j.deploy; lastDeploy = JSON.stringify(j.deploy); } if (j.hub) o.hub = j.hub; comp.setState(o, true); return j; });
window.USEC_EVUP = (dep, file) => fetch('/api/deploy-ev?dep=' + encodeURIComponent(dep) + '&name=' + encodeURIComponent(file.name || 'file'), { method: 'POST', headers: { 'Content-Type': file.type || 'application/octet-stream' }, body: file })
  .then((r) => r.json().catch(() => ({})).then((j) => { if (!r.ok) throw new Error(j.error || (r.status === 413 ? 'That file is too big (24 MB at most).' : "Couldn't upload it")); return j.file; }));
window.USEC_REPORTS = (month) => fetch('/api/reports?month=' + encodeURIComponent(month || '')).then((r) => r.json().then((j) => { if (!r.ok) throw new Error(j.error || "Couldn't load the report"); return j; }));
window.USEC_MYREPORT = (month) => fetch('/api/my-report?month=' + encodeURIComponent(month || '')).then((r) => r.json().then((j) => { if (!r.ok) throw new Error(j.error || "Couldn't load your statement"); return j; }));
window.USEC_YEAR = (y, fresh) => fetch('/api/year-stats?year=' + encodeURIComponent(y) + (fresh ? '&fresh=1' : '')).then((r) => r.text().then((t) => { if (!r.ok) { let m = "Couldn't load the yearly stats"; try { m = JSON.parse(t).error || m; } catch (e) {} throw new Error(m); } return t; }));
window.USEC_PUNISH = () => fetch('/api/punish').then((r) => r.json().then((j) => { if (!r.ok) throw new Error(j.error || "Couldn't load punishments"); return j; }));
window.USEC_PUNISHPOST = (body) => postJSON('/api/punish', body, "That didn't work");
window.USEC_REPORTPOST = (body) => postJSON('/api/reports', body, "That didn't work");
window.USEC_DEPLOYCFG = (body) => postJSON('/api/manage/deploycfg', body, "Couldn't save that").then((j) => { if (j.deploy) comp.setState({ deploy: j.deploy }, true); return j; });
// Live deployments: every 4 seconds on the control panel (the shared map), every 30 seconds elsewhere for the banner
let lastDeploy = '', lastPoll = 0;
setInterval(() => {
  const s = comp && comp.state; if (!LIVE || !s || !s.authed || (s.me && s.me.guest) || window.__usecDrawing || document.hidden) return;
  const onPanel = s.page === 'deploy';
  if (Date.now() - lastPoll < (onPanel ? 4000 : 30000)) return; lastPoll = Date.now();
  fetch('/api/deploy').then((r) => r.json()).then((j) => { if (!j.deploy) return; const t = JSON.stringify(j.deploy); if (t === lastDeploy) return; lastDeploy = t;
    const ae = document.activeElement; if (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) && ae.value) { comp.state.deploy = j.deploy; return; } comp.setState({ deploy: j.deploy }, true); }).catch(() => {});
}, 1000);
window.USEC_HUB = (body) => postJSON('/api/hub', body, "Couldn't save that").then((j) => {
  const o = {}; if (j.hub) o.hub = j.hub; if (Array.isArray(j.records)) o.records = j.records;
  const r = j.restored || {}; if (r.contracts) o.bRaw = r.contracts; if (r.groups) o.gRaw = r.groups;
  comp.setState(o, true);
  if (r.type === 'member' || r.type === 'handmember') fetch('/api/data').then((x) => x.json()).then((d) => { const m = rosterMembers(d); if (m) comp.setState({ members: m }, true); }).catch(() => {});
  return j;
});
window.USEC_RECORDS = (op, id, record) => postJSON('/api/manage/records', { op, id, record }, "Couldn't save that record").then((j) => { refreshHub(); return j; });
window.USEC_APPBLOCK = (op, id, reason, name) => postJSON('/api/manage/appblock', { op, id, reason, name }, "Couldn't save that");
window.USEC_APPCONFIG = (config) => postJSON('/api/manage/appconfig', { config }, "Couldn't save the settings");
window.USEC_GUESTS = () => fetch('/api/guests').then((r) => r.json().then((j) => { if (!r.ok) throw new Error(j.error || "Couldn't load guests"); return j; }));
window.USEC_GUEST_ACTIVITY = (id) => fetch('/api/guest-activity?id=' + encodeURIComponent(id)).then((r) => r.json().then((j) => { if (!r.ok) throw new Error(j.error || "Couldn't load their activity"); return j; }));
window.USEC_CLIENT = () => fetch('/api/client').then((r) => r.json().then((j) => { if (!r.ok) throw new Error(j.error || "Couldn't load your portal"); return j; }));
window.USEC_CLIENT_ACT = (body) => postJSON('/api/client', body, "Couldn't send that");
window.USEC_PRIO = (body) => postJSON('/api/priority/act', body, "Couldn't save that");
window.USEC_CLIENTS = (body) => postJSON('/api/manage/clients', body, "Couldn't save that");
window.USEC_SEARCH_AI = (q, items) => postJSON('/api/search-ai', { q, items }, "AI search didn't answer");
function rosterMembers(d) { // Discord roster → members list (null: keep what's there)
  const o = {};
  const synced = (d.roster || []).filter((m) => m && m.rank && m.discordId).map((m) => ({ id: m.discordId, discordId: m.discordId, discord: m.discord, roblox: m.roblox, rank: m.rank, joined: fmtDate(m.joined), discordAvatar: m.discordAvatar, robloxAvatar: m.robloxAvatar, robloxProfile: m.robloxProfile, nick: m.nick }));
  if (synced.length && d.rosterFull) { // someone added by hand who is now on Discord: fold their hand-added row into their Discord entry (same Roblox name, Discord name or a word of their nickname)
    const low = (v) => String(v || '').toLowerCase().replace(/^@/, ''), words = (y) => String(y.nick || '').split(/[^A-Za-z0-9_]+/).map(low).filter(Boolean);
    const hand = (d.members || []).filter((h) => { const r = low(h.roblox), dc = low(h.discord); const x = synced.find((y) => (r && (low(y.roblox) === r || low(y.discord) === r || words(y).includes(r))) || (dc && low(y.discord) === dc));
      if (x && !x.joined && h.joined) x.joined = h.joined; return !x; });
    o.members = synced.concat(hand);
  }
  else if (synced.length) { // only some people known from Discord: lay them over the roster sheet by Roblox name
    const used = new Set(); const low = (v) => String(v || '').toLowerCase();
    const merged = (comp.state.members || []).map((m) => { const x = synced.find((y) => !used.has(y.id) && (low(y.roblox) === low(m.roblox) || low(y.discord) === low(m.discord) && m.discord)); if (!x) return m; used.add(x.id); return { ...m, ...x, joined: m.joined || x.joined, rank: x.rank || m.rank }; });
    o.members = merged.concat(synced.filter((y) => !used.has(y.id))).concat(d.members || []);
  }
  return o.members || null;
}
window.USEC_SYNC = () => postJSON('/api/manage/sync', {}, "Couldn't reach Discord").then((d) => { const m = rosterMembers(d); comp.setState(Object.assign({ rosterUpdated: d.rosterUpdated }, m ? { members: m } : {}), true); return d; });
window.USEC_COMMENT = (group, text) => postJSON('/api/comment', { group, text }, "Couldn't post that comment");
window.USEC_UNCOMMENT = (group, id) => postJSON('/api/comment-delete', { group, id }, "Couldn't delete that comment");
window.USEC_EMOJI = (body) => postJSON('/api/manage/emoji', body, "Couldn't upload that emoji");
window.USEC_FEEDSETUP = () => postJSON('/api/manage/feedsetup', {}, "Couldn't load Discord channels");
window.USEC_FEEDS = (config) => postJSON('/api/manage/feeds', { config }, "Couldn't save the channels");
window.USEC_FEEDTEST = (feed) => postJSON('/api/manage/feedtest', { feed }, "Couldn't send the test");
window.USEC_AUDIT = () => fetch('/api/audit').then((r) => r.json());
window.USEC_OPENING = (amount) => postJSON('/api/manage/opening', { amount }, "Couldn't save the starting balance");
window.USEC_SEND = (req) => fetch('/api/request', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(req) })
  .then((r) => r.json().catch(() => ({})).then((j) => { if (!r.ok) throw new Error(j.error || "Couldn't send that request"); return j; }));
function save(kind, payload) {
  if (!LIVE) return;
  fetch('/api/manage/' + kind, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
    .then((r) => { if (!r.ok) toast("Couldn't save that change"); else if (['contracts', 'groups', 'members'].includes(kind)) refreshHub(); }).catch(() => toast("Couldn't save that change"));
}
function persist(prev, next, changed) {
  for (const k in changed) if (KMAP[k] && prev[k] !== next[k]) save(KMAP[k], { list: next[k] });
  if ('shield' in changed && prev.shield !== next.shield) save('settings', { shield: next.shield !== false });
  if ('permsCfg' in changed && prev.permsCfg !== next.permsCfg) save('permissions', { config: next.permsCfg });
  if (changed.members && prev.members !== next.members) {
    next.members.forEach((m) => { const old = (prev.members || []).find((x) => x.id === m.id); if (old && old.rank !== m.rank && m.discordId) save('promote', { discordId: m.discordId, rank: m.rank }); });
    const manual = (ms) => JSON.stringify(ms.filter((m) => !m.discordId && !m.seed));
    if (manual(prev.members || []) !== manual(next.members)) save('members', { list: next.members.filter((m) => !m.discordId && !m.seed) });
  }
}
class DCLogic {
  constructor(props) { this.props = props || {}; this.state = {}; }
  setState(o, quiet) { const prev = this.state; this.state = Object.assign({}, prev, o); if (!quiet) persist(prev, this.state, o); schedule(); }
  forceUpdate() { schedule(); }
}
window.DCLogic = DCLogic;
function schedule() { cancelAnimationFrame(frame); frame = requestAnimationFrame(render); }
let renderFailed = false;
function guardPage() { // only admins can open Manage, even from a link; visitors have no profile
  const s = comp.state;
  if (!s.authed || FRONT_IDS.includes(s.page)) return;
  if (s.page === 'manage') {
    const allowed = s.admin ? MANAGE_TABS : MANAGE_TABS.filter((t) => (TAB_AREAS[t] || [t]).some((a) => (s.perms || []).includes(a)));
    if (!allowed.length) s.page = 'home';
    else if (!allowed.includes(s.mt)) s.mt = allowed[0];
  }
  if ((s.page === 'profile' || s.page === 'unit' || s.page === 'deploy') && s.me && s.me.guest) s.page = 'home';
  if (['contracts', 'intel', 'clients', 'treasury', 'inventory', 'handbook'].includes(s.page) && !s.admin && !(s.me && s.me.guest) && !(s.perms || []).includes('view:' + s.page)) s.page = 'home';
}
function render() {
  if (window.__usecDrawing) { setTimeout(schedule, 250); return; } // don't redraw the page mid-stroke on the deployment map
  if (LIVE) guardPage();
  let vals;
  try { vals = comp.renderVals(); } catch (e) {
    console.error(e);
    if (!renderFailed) { renderFailed = true; const n = document.createElement('div'); n.setAttribute('role', 'alert'); n.textContent = 'Something on this page failed to load. Try refreshing.'; n.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:99;padding:12px 20px;border-radius:999px;background:#111;color:#fff;font:600 14px Inter,sans-serif'; document.body.appendChild(n); }
    return;
  }
  const out = [];
  tpl.content.childNodes.forEach((c) => build(c, vals, out));
  const ae = document.activeElement, key = ae && ae.getAttribute && (ae.getAttribute('aria-label') || ae.getAttribute('name'));
  const sel = ae && typeof ae.selectionStart === 'number' ? [ae.selectionStart, ae.selectionEnd] : null;
  const typed = {}; app.querySelectorAll('form [name]').forEach((f) => { if (f.value) typed[f.name] = f.value; });
  const kept = {}; app.querySelectorAll('[data-keepscroll]').forEach((x) => { kept[x.getAttribute('data-keepscroll')] = [x.scrollLeft, x.scrollTop]; });
  app.replaceChildren(...out);
  const over = window.__usecKeep || {}; window.__usecKeep = null;
  app.querySelectorAll('[data-keepscroll]').forEach((x) => { const k = over[x.getAttribute('data-keepscroll')] || kept[x.getAttribute('data-keepscroll')]; if (k) { x.scrollLeft = k[0]; x.scrollTop = k[1]; } });
  app.querySelectorAll('form [name]').forEach((f) => { if (typed[f.name] && f.tagName !== 'SELECT') f.value = typed[f.name]; });
  const s = comp.state, k = [s.authed, s.page].join('|'); // only a new page plays the entrance animation, not tabs or docs inside it
  if (k !== lastKey) { app.querySelectorAll('main').forEach((m) => m.classList.add('anim')); lastKey = k; }
  // popups and the toast play their entrance once, not again on every redraw (like each typed letter)
  const shown = new Set();
  app.querySelectorAll('.pop, .toast').forEach((el) => { const id = (el.classList.contains('toast') ? 'toast|' + el.textContent : 'pop|' + (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || '')); if (seenAnim.has(id)) el.style.animation = 'none'; shown.add(id); });
  seenAnim = shown;
  fitNav();
  app.querySelectorAll('textarea').forEach(grow);
  lastVals = vals;
  if (LIVE) syncAddress();
  if (comp.state.hbScroll && comp.state.hbSec && comp.state.page === 'handbook') {
    const el = document.getElementById(comp.state.hbSec);
    if (el) { comp.state.hbScroll = false; requestAnimationFrame(() => el.scrollIntoView({ block: 'start' })); }
    else if (Date.now() - BOOT_AT > 4000) comp.state.hbScroll = false; // the section no longer exists
  }
  if (key) { const t = app.querySelector('[aria-label="' + CSS.escape(key) + '"],[name="' + CSS.escape(key) + '"]'); if (t) { t.focus({ preventScroll: true }); if (sel && t.setSelectionRange) try { t.setSelectionRange(sel[0], sel[1]); } catch (e) {} } }
}
const fmtDate = (iso) => { try { const d = new Date(iso); return iso && !isNaN(d) ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : ''; } catch (e) { return ''; } };
// ---------- page addresses: usec-orp.com/handbook, /treasury, /manage/requests ... ----------
window.USEC_LIVE = LIVE;
const BOOT_AT = Date.now();
const PAGE_IDS = ['home', 'contracts', 'intel', 'clients', 'treasury', 'inventory', 'handbook', 'roster', 'profile', 'manage', 'unit', 'deploy'];
const UNIT_TABS = ['announcements', 'activity', 'leave'];
const FRONT_IDS = ['front', 'apply', 'priority', 'status', 'client', 'database', 'about']; // the public side: '/' is its home, the portal's home is /portal
const MANAGE_TABS = ['members', 'records', 'promotions', 'deployments', 'announcements', 'activity', 'reports', 'punishments', 'leave', 'applications', 'guests', 'priority', 'requests', 'contracts', 'intel', 'treasury', 'inventory', 'handbook', 'assets', 'settings', 'audit', 'analytics', 'yearstats', 'permissions'];
const TAB_AREAS = { deployments: ['deploysettings'], promotions: ['promotions', 'promosettings'], guests: ['applications'], priority: ['clients'], permissions: [] }; // which permissions open each Manage tab (default: its own name)
function routeFromPath(path) {
  const seg = path.toLowerCase().split('/').filter(Boolean);
  if (seg[0] === 'deployments' || seg[0] === 'deploy') return { page: 'deploy', depView: seg[1] === 'logs' ? 'logs' : 'live' };
  if (UNIT_TABS.includes(seg[0]) || seg[0] === 'unit') return { page: 'unit', ut: UNIT_TABS.includes(seg[0]) ? seg[0] : UNIT_TABS.includes(seg[1]) ? seg[1] : 'announcements' }; // /events, /announcements …
  if (seg[0] === 'client') return { page: 'client', cpOpen: seg[1] && /^[a-z0-9]{3,40}$/.test(seg[1]) ? seg[1] : null }; // /client/<request>
  if (!seg.length || FRONT_IDS.includes(seg[0]) || !(PAGE_IDS.includes(seg[0]) || seg[0] === 'portal')) return { page: FRONT_IDS.includes(seg[0]) ? seg[0] : 'front' };
  const page = seg[0] === 'portal' ? 'home' : seg[0];
  const o = { page };
  if (page === 'manage') o.mt = MANAGE_TABS.includes(seg[1]) ? seg[1] : 'members';
  if (page === 'intel') o.grpSlug = seg[1] && /^[a-z0-9-]{1,70}$/.test(seg[1]) ? seg[1] : null; // /intel/<group>
  if (page === 'clients') o.prOpen = seg[1] === 'r' && seg[2] && /^[a-z0-9]{3,40}$/.test(seg[2]) ? seg[2] : null; // /clients/r/<request>
  if (page === 'contracts') o.bSlug = seg[1] && /^[a-z0-9-]{1,70}$/.test(seg[1]) ? seg[1] : null; // /contracts/<contract>
  if (page === 'handbook') { // /handbook/<doc>/<section>
    const ok = (x) => x && /^[a-z0-9-]{1,60}$/.test(x);
    o.hb = ok(seg[1]) ? seg[1] : undefined;
    o.hbSec = ok(seg[2]) ? seg[2] : null;
    o.hbScroll = !!o.hbSec;
  }
  return o;
}
let lastVals = {};
function pathFromState(s) {
  if (s.page === 'client') return '/client' + (s.cpOpen ? '/' + s.cpOpen : '');
  if (FRONT_IDS.includes(s.page)) return s.page === 'front' ? '/' : '/' + s.page;
  if (s.page === 'clients') return '/clients' + (s.prOpen ? '/r/' + s.prOpen : '');
  if (!s.page || s.page === 'home') return '/portal';
  if (s.page === 'deploy') return '/deployments' + (s.depView === 'logs' ? '/logs' : '');
  if (s.page === 'unit') return '/' + (UNIT_TABS.includes(s.ut) ? s.ut : 'announcements');
  if (s.page === 'intel') return '/intel' + (s.grpSlug ? '/' + s.grpSlug : '');
  if (s.page === 'contracts') return '/contracts' + (s.bSlug ? '/' + s.bSlug : '');
  if (s.page === 'manage') return '/manage' + (s.mt && s.mt !== 'members' ? '/' + s.mt : '');
  if (s.page === 'handbook' && !s.hbEdit) return '/handbook' + (s.hb || s.hbSec ? '/' + (lastVals.hbDocSlug || s.hb) : '') + (s.hbSec ? '/' + s.hbSec : '');
  return '/' + s.page;
}
let routing = false;
function syncAddress() {
  const s = comp.state;
  if (!s.authed && !FRONT_IDS.includes(s.page)) return; // keep the link they opened while the sign-in screen shows
  const want = pathFromState(comp.state);
  if (location.pathname !== want) {
    try { history[routing ? 'replaceState' : 'pushState']({}, '', want + location.search.replace(/[?&]denied=[^&]*/, '').replace(/^&/, '?')); } catch (e) {}
    if (!routing) window.scrollTo(0, 0);
  }
  routing = false;
  reportView(want);
}
// Analytics: tell the server once per page shown (not for every redraw). No cookies, nothing third-party.
let lastViewed = '', firstView = true;
function reportView(path) {
  if (path === lastViewed) return; lastViewed = path;
  const w = window.innerWidth, body = JSON.stringify({ path, device: w < 700 ? 'phone' : w < 1100 ? 'tablet' : 'desktop', ref: firstView ? document.referrer : '' });
  firstView = false;
  try { if (navigator.sendBeacon) navigator.sendBeacon('/api/hit', new Blob([body], { type: 'application/json' })); else fetch('/api/hit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }); } catch (e) {}
}
window.USEC_ANALYTICS = (days) => fetch('/api/analytics?days=' + days + '&tz=' + (-new Date().getTimezoneOffset())).then((r) => r.json().then((j) => { if (!r.ok) throw new Error(j.error || "Couldn't load analytics"); return j; }));
// keep the clock on Home current (only redraw when nothing is being typed or opened)
setInterval(() => { const s = comp && comp.state; if (!s || !s.authed || (s.page !== 'home' && s.page !== 'unit' && s.page !== 'deploy') || s.bDraft || s.iDraft || s.logOpen || s.flogD) return; const ae = document.activeElement; if (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return; comp.setState({ now: Date.now() }, true); }, 15000);
// Hide the top bar while scrolling down, bring it back when scrolling up, near the top, or when its menu is open or focused
(function () {
  let lastY = window.scrollY, ticking = false;
  const root = document.documentElement;
  const update = () => {
    ticking = false;
    const y = Math.max(0, window.scrollY), hdr = document.querySelector('.sitehdr');
    const busy = hdr && (hdr.querySelector('[aria-expanded="true"]') || hdr.contains(document.activeElement) && document.activeElement !== document.body);
    if (busy || y < 90) root.classList.remove('navhide');
    else if (y > lastY + 6) root.classList.add('navhide');
    else if (y < lastY - 6) root.classList.remove('navhide');
    if (Math.abs(y - lastY) > 6 || y < 90) lastY = y;
  };
  window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  document.addEventListener('focusin', (e) => { if (e.target.closest && e.target.closest('.sitehdr')) root.classList.remove('navhide'); });
})();
window.addEventListener('popstate', () => { routing = true; comp.setState(Object.assign({ menu: false, openGroup: null, openEntry: null }, routeFromPath(location.pathname)), true); });
window.__boot = function (Component) {
  const denied = new URLSearchParams(location.search).get('denied');
  comp = new Component({ signInScreen: denied === 'norole' ? 'Missing role' : denied === 'noserver' ? 'Not in server' : 'Sign in' });
  try { const t = localStorage.getItem('usec-theme'); if (t) comp.state.theme = t; } catch (e) {}
  const origSet = comp.setState.bind(comp);
  comp.setState = (o, q) => { if (o && o.theme) { try { localStorage.setItem('usec-theme', o.theme); } catch (e) {} } origSet(o, q); };
  Object.assign(comp.state, routeFromPath(location.pathname)); routing = true;
  if (denied && FRONT_IDS.includes(comp.state.page)) comp.state.fNotice = "You're signed in, but the mercenary portal is only for USEC mercenaries. You can apply and check your applications here.";
  render();
  if (!LIVE) return;
  fetch('/api/front').then((r) => r.json()).then((f) => {
    // every time a mercenary opens the site on the public side, offer the portal
    comp.setState({ front: f, mercPop: !!(f.me && (f.me.merc || f.me.nowMerc)) && FRONT_IDS.includes(comp.state.page) }, true);
  }).catch(() => {});
  fetch('/api/me').then((r) => r.json().then((j) => (r.ok ? j : { guest: true, shield: j && j.shield }))).catch(() => null).then((me) => {
    if (!me) return;
    if (me.guest && me.shield !== false) return; // shield on: show the sign-in screen
    if (me.guest) me = { guest: true, name: 'Guest', initial: 'G', rank: '' };
    comp.setState({ authed: true, admin: !!me.admin, perms: me.perms || [], me }, true);
    if (me.promotion && me.promotion.to) { // first visit since their promotion: celebrate once, then it's marked seen
      fetch('/api/promotion-seen', { method: 'POST' }).catch(() => {});
      setTimeout(() => { comp.setState({ celebrate: me.promotion }, true); comp.party(); }, 400);
    }
    return fetch('/api/data').then((r) => r.json()).then((d) => {
      const o = {};
      if (d.hub) o.hub = d.hub; if (d.deploy) o.deploy = d.deploy; if (d.contracts) o.bRaw = d.contracts; if (d.groups) o.gRaw = d.groups; if (d.ledger) o.lRaw = d.ledger; if (d.rules) o.extraRules = d.rules; if (d.inventory) o.invRaw = d.inventory; if (d.rbxnames) o.rbxNames = d.rbxnames; if (d.shield === false) o.shield = false; if (d.requests) o.requests = d.requests; if (d.permissions) o.permsCfg = d.permissions; if (Array.isArray(d.promotions)) o.promos = d.promotions; if (d.comments) o.comments = d.comments; if (typeof d.openingBalance === 'number') o.openingBalance = d.openingBalance; if (Array.isArray(d.audit)) o.auditLog = d.audit; if (d.rosterUpdated) o.rosterUpdated = d.rosterUpdated; if (Array.isArray(d.handbook) && d.handbook.length) o.hbDocs = d.handbook; if (Array.isArray(d.applications)) o.apps = d.applications; if (Array.isArray(d.appBlocks)) o.appBlocks = d.appBlocks; if (Array.isArray(d.records)) o.records = d.records; if (d.mercCap) o.mercCap = { n: d.mercCount, cap: d.mercCap }; if (d.appConfig) o.appCfg = d.appConfig; if (Array.isArray(d.clients)) o.clients = d.clients; if (Array.isArray(d.prioReqs)) o.prioReqs = d.prioReqs; if (d.monthKey) o.monthKey = d.monthKey; if (d.priorityPrice != null) o.prioPrice = d.priorityPrice; if (Array.isArray(d.priorityBenefits)) o.prioBenefits = d.priorityBenefits;
      const m2 = rosterMembers(d); if (m2) o.members = m2;
      comp.setState(o, true);
      const names = [...new Set(comp.renderVals().contractRows.map((b) => b.roblox).concat((comp.state.members || []).map((m) => m.roblox).filter(Boolean)))].slice(0, 50);
      return fetch('/api/roblox?users=' + encodeURIComponent(names.join(','))).then((r) => r.json()).then((list) => {
        const rbx = {}; (list || []).forEach((x) => { if (x.found) rbx[String(x.name).toLowerCase()] = x; });
        names.forEach((n) => { const x = (list || []).find((y) => y.found && String(y.name).toLowerCase() === n.toLowerCase()); rbx[n.toLowerCase()] = x || rbx[n.toLowerCase()] || { found: false }; });
        comp.setState({ rbx }, true);
      });
    });
  }).catch(() => {});
};
})();
"""

def site(inline_assets):
    c, b = css, body
    if inline_assets:
        for bid, (typ, data) in assets.items():
            c = c.replace(f"/_blob/{bid}", f"data:{typ};base64,{data}")
            b = b.replace(f"/_blob/{bid}", f"data:{typ};base64,{data}")
    else:
        c = re.sub(r"/_blob/([0-9a-f]{32})", r"/assets/\1", c)
        b = re.sub(r"/_blob/([0-9a-f]{32})", r"/assets/\1", b)
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>United Security</title>
<link rel="icon" href="{'data:image/png;base64,' + assets['65868f515c67b40c0aa2bff1858a2b05'][1] if inline_assets else '/assets/65868f515c67b40c0aa2bff1858a2b05'}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>{c}</style>
</head>
<body>
<div id="app"></div>
<template id="tpl">{b}</template>
<script>{'window.__TEST__=true;' if inline_assets else ''}{RUNTIME}
{script}
window.__boot(Component);
</script>
</body>
</html>
"""

open(f"{ROOT}/tools/site_test.html", "w").write(site(True))
html = site(False)

worker = open(f"{ROOT}/tools/worker_template.js").read() + open(f"{ROOT}/tools/report_template.js").read()
worker = worker.replace("/*REPORT_ASSETS*/null", open(f"{ROOT}/tools/report_assets.json").read())
worker = worker.replace("/*SITE_HTML*/null", json.dumps(html))
import sys as _s; _s.path.insert(0, f"{ROOT}/tools"); from handbook_extra import EXTRA as _HB_EXTRA
worker = worker.replace("/*HB_EXTRA*/null", json.dumps(_HB_EXTRA))
worker = worker.replace("/*ASSETS*/null", json.dumps({k: [t, d] for k, (t, d) in assets.items()}))
worker = worker.replace("/*ROLE_ICONS*/null", json.dumps({os.path.basename(f)[:-4]: base64.b64encode(open(f, "rb").read()).decode() for f in sorted(glob.glob(f"{ROOT}/assets/roleicons/*.png"))}))
worker = worker.replace("/*EMOJIS*/null", json.dumps({os.path.basename(f)[:-4]: base64.b64encode(open(f, "rb").read()).decode() for f in sorted(glob.glob(f"{ROOT}/assets/emojis/usec_*.png"), key=lambda f: (0 if "/usec_logo" in f else 1 if "/usec_rank_" in f else 2 + ["", "_wh", "_w", "_k"].index(next((x for x in ["_wh", "_w", "_k"] if f.endswith(x + ".png")), "")), f))}))
worker = worker.replace("/*SEED_CONTRACTS*/null", seeds["contracts"]).replace("/*SEED_GROUPS*/null", seeds["groups"]).replace("/*SEED_LEDGER*/null", seeds["ledger"]).replace("/*SEED_NAMES*/null", seeds["names"]).replace("/*SEED_INVENTORY*/null", seeds["inventory"])
open(f"{ROOT}/src/worker.js", "w").write(worker)
print("ok", len(html), len(worker))
