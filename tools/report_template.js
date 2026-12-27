
// ======================================================================================================
// Monthly activity reports
// The numbers come from the site's own records (shifts, deployments, the bank, civ-ops logs, events, trainings, awards,
// promotions, applications, requests, the audit log and the analytics). The pictures are drawn here, pixel by pixel,
// into PNGs and a PDF, inside the Analytics Durable Object (it has 30 seconds of CPU per request; the worker has 10 ms).
// Nothing is sent by itself: on the 1st, the admin gets a DM reminder, and the report goes out from Manage → Reports.
// ======================================================================================================
const REPORT_ASSETS = /*REPORT_ASSETS*/null;
const REPORT_CHANNEL = "1386976942036877331";
const NY = "America/New_York";
const REPORT_DEFAULTS = { channel: REPORT_CHANNEL, extra: "", dm: true, minHours: 3, minDeps: 1, showInactive: true, highlights: "", remind: true, remindHour: 10, gdocUrl: "", gdocKey: "", ping: false, note: "" };

// ---------- time: months run by New York time ----------
const nyParts = (t) => { const p = {}; new Intl.DateTimeFormat("en-US", { timeZone: NY, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date(t)).forEach((x) => (p[x.type] = Number(x.value))); return p; };
function nyMidnight(y, m, d = 1) { // the UTC time of midnight, New York time, on that day
  let t = Date.UTC(y, m - 1, d, 5);
  for (let i = 0; i < 3; i++) { const p = nyParts(t); const diff = (Date.UTC(p.year, p.month - 1, p.day, p.hour) - Date.UTC(y, m - 1, d, 0)) / 3600000; if (!diff) break; t -= diff * 3600000; }
  return t;
}
const mkOf = (t) => { const p = nyParts(t); return p.year + "-" + String(p.month).padStart(2, "0"); };
const mkShift = (mk, n) => { let [y, m] = mk.split("-").map(Number); m += n; while (m < 1) { m += 12; y--; } while (m > 12) { m -= 12; y++; } return y + "-" + String(m).padStart(2, "0"); };
const mkRange = (mk) => { const [y, m] = mk.split("-").map(Number), n = mkShift(mk, 1).split("-").map(Number); return [nyMidnight(y, m), nyMidnight(n[0], n[1])]; };
const mkName = (mk) => monthLabel(mk);
const nyDay = (t) => nyParts(t).day;
const shortDate = (t) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: NY });
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

async function reportCfg(env) { try { return { ...REPORT_DEFAULTS, ...(JSON.parse((await env.USEC.get("reportCfg")) || "{}") || {}) }; } catch (e) { return { ...REPORT_DEFAULTS }; } }
function cleanReportCfg(b, old) {
  const t = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").trim().slice(0, n);
  const num = (v, lo, hi, d) => { const n = Number(v); return isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n * 10) / 10)) : d; };
  const chan = (v) => { const m = String(v || "").match(/(\d{15,25})\D*$/); return m ? m[1] : ""; };
  const c = { ...old };
  if ("channel" in b) c.channel = chan(b.channel);
  if ("extra" in b) c.extra = String(b.extra || "").split(/[\s,]+/).map(chan).filter(Boolean).slice(0, 4).join(", ");
  for (const k of ["dm", "showInactive", "remind", "ping"]) if (k in b) c[k] = b[k] === true;
  if ("minHours" in b) c.minHours = num(b.minHours, 0, 200, 3);
  if ("minDeps" in b) c.minDeps = num(b.minDeps, 0, 60, 1);
  if ("remindHour" in b) c.remindHour = Math.round(num(b.remindHour, 0, 23, 10));
  if ("highlights" in b) c.highlights = t(String(b.highlights || "").replace(/\r/g, ""), 1500).split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 12).join("\n");
  if ("note" in b) c.note = t(b.note, 600);
  if ("gdocUrl" in b) { const u = t(b.gdocUrl, 300); if (u && !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u)) return { error: "The Google link should be the web app link from Apps Script: https://script.google.com/macros/s/…/exec" }; c.gdocUrl = u; }
  if (!c.gdocKey) c.gdocKey = [...crypto.getRandomValues(new Uint8Array(18))].map((x) => x.toString(36).padStart(2, "0")).join("").slice(0, 28);
  return { cfg: c };
}

// ---------- gathering the numbers ----------
const lc = (s) => String(s || "").trim().toLowerCase();
async function reportData(env, mk, sqlAnalytics, liveDeploys) {
  const [from, end] = mkRange(mk), now = Date.now(), to = Math.min(end, now), partial = now < end;
  const inR = (iso) => { const t = Date.parse(iso || ""); return t >= from && t < to; };
  const days = Math.max(1, Math.ceil((to - from) / 86400000)), monthDays = Math.round((end - from) / 86400000);
  const J = async (k, d) => { try { return JSON.parse((await env.USEC.get(k)) || "null") || d; } catch (e) { return d; } };
  const [roster, shifts, events, certs, awardsGiven, awards, leave, ann, logs, promos, apps, reqs, prio, records, audits, guests, clients, ledger, contracts] = await Promise.all([
    J("roster", []), hubGet(env, "shifts"), hubGet(env, "events"), hubGet(env, "certs"), hubGet(env, "awardsGiven"), hubGet(env, "awards"), hubGet(env, "leave"), hubGet(env, "announcements"),
    hubGet(env, "deployLogs"), J("promotions", []), J("applications", []), J("requests", []), J("prioReqs", []), J("records", []), J("audit", []), J("guests", []), J("clients", []), J("ledger", null), J("contracts", null)]);
  const ledgerRows = ledger || SEED.ledger || [], deps = liveDeploys || [];
  // Mercenaries: everyone on the roster with a rank, except Advisors (they aren't mercenaries)
  const people = roster.filter((m) => isId(m.discordId) && m.rank && m.rank !== "Advisor").map((m) => ({
    uid: m.discordId, name: m.roblox || m.nick || m.discord || "Member", nick: m.nick || "", handle: m.discord || "", rank: m.rank, avatar: m.discordAvatar || "", joined: m.joined || "",
    names: [...new Set([m.roblox, m.nick, m.discord].map(lc).filter(Boolean))],
    shiftMin: 0, shifts: 0, perDay: new Array(monthDays).fill(0), deps: 0, depMin: 0, led: 0, supd: 0, tLogs: 0, tAssoc: 0, tIn: 0, tOut: 0, cLogs: 0, events: 0, certs: 0, awards: 0, promoted: "", siteDays: 0, visits: 0, views: 0, leaveDays: 0, changes: 0, requests: 0 }));
  const byUid = new Map(people.map((p) => [p.uid, p]));
  const byName = (n) => { const k = lc(n); return k ? people.find((p) => p.names.includes(k)) : null; };
  const T = { shiftMin: 0, shifts: 0, perDay: new Array(monthDays).fill(0), deps: 0, depMin: 0, depPeople: new Set(), depJoins: 0, depMoney: 0, mIn: 0, mOut: 0, entries: 0, biggest: null,
    arrests: 0, attacks: 0, deals: 0, dealValue: 0, cLogs: 0, submitted: 0, events: 0, rsvps: 0, certs: 0, awards: 0, promos: 0, demotions: 0, apps: 0, accepted: 0, denied: 0, bountyReq: 0, intelReq: 0,
    prioReq: 0, prioDone: 0, records: 0, recordKinds: {}, changes: 0, changeKinds: {}, announcements: 0, leaveReq: 0, onLeave: 0, newGuests: 0, guestSignins: 0, views: 0, visits: 0, visitors: 0, memberVisitors: 0, guestVisitors: 0, prioMembers: 0, prioPaid: 0, openContracts: 0 };
  // shifts (on-shift time: the shift clock, deployments start it too)
  for (const s of shifts) {
    const st = Date.parse(s.start), en = s.end ? Date.parse(s.end) : Math.min(now, st + 12 * 3600000);
    const a = Math.max(st, from), b = Math.min(en, to); if (!(b > a)) continue;
    const mins = Math.round((b - a) / 60000); if (mins < 1) continue;
    const d = Math.min(monthDays, nyDay(a)) - 1, p = byUid.get(String(s.uid));
    T.shiftMin += mins; T.shifts++; T.perDay[d] += mins;
    if (p) { p.shiftMin += mins; p.shifts++; p.perDay[d] += mins; }
  }
  // deployments
  for (const d of deps) {
    if (!inR(d.startedAt)) continue;
    T.deps++; const en = d.endedAt ? Date.parse(d.endedAt) : now; T.depMin += Math.max(0, Math.round((en - Date.parse(d.startedAt)) / 60000));
    for (const [uid, j] of Object.entries(d.joined || {})) {
      T.depPeople.add(uid); T.depJoins++;
      const p = byUid.get(uid); if (!p) continue;
      p.deps++; p.depMin += Math.round((j.mins || 0) + (!j.left && d.status === "live" ? (now - Date.parse(j.at)) / 60000 : 0));
    }
    const lead = d.lead && byUid.get(String(d.lead.uid)); if (lead) lead.led++;
    for (const uid of Object.keys({ ...(d.sups || {}), ...(d.coLeads || {}) })) { const p = byUid.get(uid); if (p) p.supd++; }
    T.depMoney += (d.log || []).reduce((n, e) => n + (e.dir === "out" ? -e.amount : e.amount), 0);
  }
  // the bank
  const rowTime = (r) => { const meta = r[7] || {}; if (meta.at) return Date.parse(meta.at); const m = String(r[3] || "").match(/^([A-Z][a-z]{2}) (\d{1,2})$/); if (!m) return NaN;
    const mi = MON.indexOf(m[1]); if (mi < 0) return NaN; const [y, mm] = mk.split("-").map(Number); const yr = mi + 1 > mm ? y - 1 : y; return nyMidnight(yr, mi + 1, Number(m[2])) + 12 * 3600000; };
  for (const r of ledgerRows) {
    const t = rowTime(r); if (!(t >= from && t < to)) continue;
    const amt = (Number(r[4]) || 0) * (Number(r[5]) || 0), meta = r[7] || {};
    T.entries++; if (amt >= 0) T.mIn += amt; else T.mOut -= amt;
    if (!T.biggest || Math.abs(amt) > Math.abs(T.biggest.amt)) T.biggest = { name: String(r[0] || "").slice(0, 40), amt };
    const by = byName(meta.by); if (by) { by.tLogs++; if (amt >= 0) by.tIn += amt; else by.tOut -= amt; }
    for (const n of meta.mercs || []) { const p = byName(n); if (p && p !== by) p.tAssoc++; }
  }
  // civ-ops logs (arrests, attacks, deals)
  for (const l of logs) {
    if (!inR(l.at)) continue;
    T.cLogs++; if (l.kind === "arrest") T.arrests++; else if (l.kind === "attack") T.attacks++; else if (l.kind === "deal") { T.deals++; T.dealValue += (l.deal && l.deal.total) || 0; }
    if (l.submitted) T.submitted++;
    const by = byName(l.by); if (by) by.cLogs++;
  }
  // events, trainings, awards, promotions
  for (const e of events) {
    const t = Date.parse(e.start); if (!(t >= from && t < to)) continue; T.events++;
    for (const [uid, r] of Object.entries(e.rsvps || {})) if (r && r.status === "going") { T.rsvps++; const p = byUid.get(uid); if (p) p.events++; }
  }
  for (const c of certs) if (inR(c.at)) { T.certs++; const p = byUid.get(String(c.uid)); if (p) p.certs++; }
  const awardName = new Map(awards.map((a) => [a.id, a.name]));
  for (const g of awardsGiven) if (inR(g.at)) { T.awards++; const p = byUid.get(String(g.uid)); if (p) { p.awards++; p.awardNames = [...(p.awardNames || []), awardName.get(g.aid) || "Award"]; } }
  for (const x of promos) if (inR(x.at)) { if (x.up === false) T.demotions++; else T.promos++; const p = byUid.get(String(x.discordId)); if (p && x.up !== false) p.promoted = x.to; }
  // people coming in, requests, Priority
  for (const a of apps) { if (inR(a.at)) T.apps++; if (inR(a.decidedAt)) { if (a.status === "accepted") T.accepted++; else if (a.status === "denied") T.denied++; } }
  for (const r of reqs) if (inR(r.at)) { if (r.kind === "bounty") T.bountyReq++; else T.intelReq++; const p = r.by && byUid.get(String(r.by.id)); if (p) p.requests++; }
  for (const r of prio) { if (inR(r.at)) T.prioReq++; if (CLOSED.includes(r.status) && inR(r.updated || r.at)) T.prioDone++; }
  T.prioMembers = clients.filter((c) => c.status !== "ended").length; T.prioPaid = clients.filter((c) => (c.months || []).includes(mk)).length;
  T.openContracts = (contracts || SEED.contracts || []).length;
  for (const r of records) { const t = Date.parse((r.date || "") + "T12:00:00Z"); if (t >= from && t < to) { T.records++; const k = r.action || "Other"; T.recordKinds[k] = (T.recordKinds[k] || 0) + 1; } }
  // the website: changes made by staff (the audit log), announcements, leave
  const CAT = { people: "People", operations: "Operations", finance: "Finance", content: "Content", settings: "Settings", signin: "Sign-ins", intel: "Intel", members: "People", applications: "People", other: "Other" };
  for (const a of audits) if (inR(a.at)) { T.changes++; const k = CAT[a.cat] || "Other"; T.changeKinds[k] = (T.changeKinds[k] || 0) + 1; const p = a.by && byUid.get(String(a.by.id)); if (p) p.changes++; }
  for (const a of ann) if (inR(a.at)) T.announcements++;
  for (const l of leave) {
    if (inR(l.at)) T.leaveReq++;
    if (l.status !== "approved") continue;
    const a = Math.max(Date.parse(l.from + "T00:00:00Z"), from), b = Math.min(Date.parse(l.to + "T23:59:59Z"), to); if (!(b > a)) continue;
    const n = Math.max(1, Math.round((b - a) / 86400000)); T.onLeave++; const p = byUid.get(String(l.uid)); if (p) p.leaveDays += n;
  }
  for (const g of guests) if (inR(g.first)) T.newGuests++;
  // the analytics: page views, visits (each time someone comes to the site) and days active
  if (sqlAnalytics) {
    const q = (s, ...a) => sqlAnalytics.exec(s, ...a).toArray();
    const tot = q(`SELECT COUNT(*) AS views, SUM(newvisit) AS visits, COUNT(DISTINCT visitor) AS visitors FROM hits WHERE ts >= ? AND ts < ?`, from, to)[0] || {};
    T.views = tot.views || 0; T.visits = tot.visits || 0; T.visitors = tot.visitors || 0;
    T.memberVisitors = (q(`SELECT COUNT(DISTINCT uid) AS n FROM hits WHERE ts >= ? AND ts < ? AND uid != '' AND rank != 'Guest'`, from, to)[0] || {}).n || 0;
    T.guestVisitors = (q(`SELECT COUNT(DISTINCT uid) AS n FROM hits WHERE ts >= ? AND ts < ? AND rank = 'Guest'`, from, to)[0] || {}).n || 0;
    for (const r of q(`SELECT uid, COUNT(*) AS views, SUM(newvisit) AS visits, COUNT(DISTINCT day) AS days FROM hits WHERE ts >= ? AND ts < ? AND uid != '' GROUP BY uid`, from, to)) {
      const p = byUid.get(String(r.uid)); if (p) { p.views = r.views || 0; p.visits = r.visits || 0; p.siteDays = r.days || 0; }
    }
  }
  return { mk, from, to, end, partial, days, monthDays, T: { ...T, depPeople: T.depPeople.size }, people, rosterSize: roster.filter((m) => m.rank && m.rank !== "Advisor").length };
}
// The score: one number to rank people by. Time on shift counts most, then deployments, logging and the rest.
const reportScore = (p) => Math.round(p.shiftMin / 6 + p.deps * 15 + p.led * 20 + p.supd * 8 + (p.tLogs + p.cLogs) * 5 + p.tAssoc * 2 + p.events * 5 + p.certs * 10 + p.awards * 10 + p.requests * 3 + p.siteDays);
function reportStanding(p, cfg, partial) {
  const hours = p.shiftMin / 60, meets = hours >= cfg.minHours || p.deps >= cfg.minDeps;
  if (meets) return { key: "active", label: "Active", text: partial ? "Meets the minimum so far this month." : "Met the activity minimum." };
  if (p.leaveDays >= 7) return { key: "leave", label: "On leave", text: "On approved leave for " + p.leaveDays + " days." };
  if (p.score > 0) return { key: "low", label: "Low activity", text: "Below the minimum of " + cfg.minHours + "h on shift or " + cfg.minDeps + " deployment" + (cfg.minDeps === 1 ? "" : "s") + "." };
  return { key: "inactive", label: "Inactive", text: "No shifts, deployments or logs " + (partial ? "yet this month." : "this month.") };
}
async function reportBuild(env, mk, sql, deploys) {
  const cfg = await reportCfg(env);
  const [cur, prev] = await Promise.all([reportData(env, mk, sql, deploys), reportData(env, mkShift(mk, -1), sql, deploys)]);
  const prevBy = new Map(prev.people.map((p) => [p.uid, p]));
  prev.people.forEach((p) => (p.score = reportScore(p)));
  cur.people.forEach((p) => { p.score = reportScore(p); const q = prevBy.get(p.uid); p.prev = q ? { score: q.score, shiftMin: q.shiftMin, deps: q.deps } : { score: 0, shiftMin: 0, deps: 0 }; });
  cur.people.sort((a, b) => b.score - a.score || b.shiftMin - a.shiftMin || a.name.localeCompare(b.name));
  cur.people.forEach((p, i) => { p.place = i + 1; p.standing = reportStanding(p, cfg, cur.partial); });
  const n = (k) => cur.people.filter((p) => p.standing.key === k).length;
  cur.T.active = n("active"); cur.T.low = n("low"); cur.T.inactive = n("inactive"); cur.T.leaveN = n("leave");
  cur.prevT = prev.T; cur.prevActive = prev.people.filter((p) => reportStanding(p, cfg, false).key === "active").length;
  cur.balance = await bankBalance(env).catch(() => 0);
  cur.cfg = cfg;
  return cur;
}

// ---------- drawing: a tiny canvas, glyph text, PNG in and out, PDF ----------
let RA = null;
const zrun = async (u8, s) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(s)).arrayBuffer());
async function reportAssets() {
  if (!RA) { const raw = Uint8Array.from(atob(REPORT_ASSETS.data), (c) => c.charCodeAt(0)); RA = { ...REPORT_ASSETS, buf: await zrun(raw, new DecompressionStream("deflate")) }; }
  return RA;
}
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const C = { bg: hex("#0E0E0F"), surface: hex("#161618"), soft: hex("#1F1F22"), border: hex("#2B2B2E"), text: hex("#F3F3F2"), muted: hex("#A0A0A3"), dim: hex("#6A6A6E"),
  bar: hex("#60A5FA"), barSoft: hex("#1E3A5F"), up: hex("#4ADE80"), down: hex("#F87171"), warn: hex("#FBBF24"), info: hex("#60A5FA"), gold: hex("#D9A441") };
class Pic {
  constructor(ra, w, h, dry) {
    this.ra = ra; this.S = ra.S; this.w = w; this.h = h; this.dry = !!dry;
    this.W = Math.round(w * this.S); this.H = Math.round(h * this.S);
    if (!dry) { this.p = new Uint8Array(this.W * this.H * 3); for (let i = 0; i < this.p.length; i += 3) { this.p[i] = C.bg[0]; this.p[i + 1] = C.bg[1]; this.p[i + 2] = C.bg[2]; } }
  }
  px(x, y, c, a) { if (x < 0 || y < 0 || x >= this.W || y >= this.H || a <= 0) return; const i = (y * this.W + x) * 3, p = this.p; if (a >= 1) { p[i] = c[0]; p[i + 1] = c[1]; p[i + 2] = c[2]; return; } p[i] += (c[0] - p[i]) * a; p[i + 1] += (c[1] - p[i + 1]) * a; p[i + 2] += (c[2] - p[i + 2]) * a; }
  rect(x, y, w, h, c, a = 1) { if (this.dry) return; const S = this.S, x0 = Math.max(0, Math.round(x * S)), y0 = Math.max(0, Math.round(y * S)), x1 = Math.min(this.W, Math.round((x + w) * S)), y1 = Math.min(this.H, Math.round((y + h) * S)); for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) this.px(i, j, c, a); }
  rrect(x, y, w, h, r, c, a = 1) {
    if (this.dry) return; const S = this.S, X = x * S, Y = y * S, Wd = w * S, Hd = h * S, R = Math.min(r * S, Wd / 2, Hd / 2);
    const y0 = Math.max(0, Math.floor(Y)), y1 = Math.min(this.H, Math.ceil(Y + Hd)), x0 = Math.max(0, Math.floor(X)), x1 = Math.min(this.W, Math.ceil(X + Wd));
    for (let j = y0; j < y1; j++) { const py = j + 0.5;
      for (let i = x0; i < x1; i++) { const pxx = i + 0.5;
        const cx = pxx < X + R ? X + R : pxx > X + Wd - R ? X + Wd - R : pxx, cy = py < Y + R ? Y + R : py > Y + Hd - R ? Y + Hd - R : py;
        let cov; if (cx !== pxx && cy !== py) { const d = Math.hypot(pxx - cx, py - cy); cov = Math.min(1, Math.max(0, R - d + 0.5)); }
        else cov = Math.min(1, pxx - X + 0.5, X + Wd - pxx + 0.5, py - Y + 0.5, Y + Hd - py + 0.5);
        if (cov > 0) this.px(i, j, c, cov * a); } }
  }
  card(x, y, w, h, r = 14, fill = C.surface, border = C.border) { this.rrect(x, y, w, h, r, border); this.rrect(x + 1, y + 1, w - 2, h - 2, r - 1, fill); }
  circle(cx, cy, r, c, a = 1) { this.rrect(cx - r, cy - r, r * 2, r * 2, r, c, a); }
  vgrad(x, y, w, h, c0, c1) { if (this.dry) return; const S = this.S, y0 = Math.round(y * S), y1 = Math.round((y + h) * S); for (let j = y0; j < y1; j++) { const t = (j - y0) / Math.max(1, y1 - y0 - 1), c = [0, 1, 2].map((k) => c0[k] + (c1[k] - c0[k]) * t); for (let i = Math.round(x * S); i < Math.round((x + w) * S); i++) this.px(i, j, c, 1); } }
  font(f) { return this.ra.fonts[f]; }
  measure(str, f) { const F = this.font(f); let w = 0; for (const ch of String(str)) { const g = F.g[ch.codePointAt(0)] || F.g[63]; w += g ? g[0] : 0; } return w / this.S; }
  fit(str, f, maxW) { str = String(str); if (!maxW || this.measure(str, f) <= maxW) return str; while (str.length > 1 && this.measure(str + "…", f) > maxW) str = str.slice(0, -1); return str.trimEnd() + "…"; }
  // y is the baseline. align: left, right, center. Returns the width drawn.
  text(str, x, y, f, c, opt = {}) {
    str = this.fit(clean(str, this.font(f)), f, opt.max); const w = this.measure(str, f), S = this.S;
    let X = (opt.align === "right" ? x - w : opt.align === "center" ? x - w / 2 : x) * S; const B = Math.round(y * S), F = this.font(f), buf = this.ra.buf, a0 = opt.a == null ? 1 : opt.a;
    if (!this.dry) for (const ch of str) { const g = F.g[ch.codePointAt(0)]; if (!g) continue; const [adv, bx, by, gw, gh, off] = g; const ox = Math.round(X + bx), oy = B + by;
      for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const v = buf[off + j * gw + i]; if (v) this.px(ox + i, oy + j, c, (v / 255) * a0); } X += adv; }
    else for (const ch of str) { const g = F.g[ch.codePointAt(0)]; if (g) X += g[0]; }
    return w;
  }
  // wraps words to lines no wider than maxW; returns the y after the last line
  para(str, x, y, f, c, maxW, lh) { let line = ""; for (const word of clean(str, this.font(f)).split(/\s+/)) { const t = line ? line + " " + word : word; if (this.measure(t, f) > maxW && line) { this.text(line, x, y, f, c); y += lh; line = word; } else line = t; } if (line) { this.text(line, x, y, f, c); y += lh; } return y; }
  image(img, x, y, w, h, round) { // img: { w, h, rgba (Uint8Array), off }
    if (this.dry || !img) return; const S = this.S, X = Math.round(x * S), Y = Math.round(y * S), Wd = Math.round(w * S), Hd = Math.round(h * S), src = img.rgba || this.ra.buf, base = img.off || 0;
    for (let j = 0; j < Hd; j++) for (let i = 0; i < Wd; i++) {
      const sx = Math.min(img.w - 1, Math.floor((i + 0.5) * img.w / Wd)), sy = Math.min(img.h - 1, Math.floor((j + 0.5) * img.h / Hd)), k = base + (sy * img.w + sx) * 4;
      let a = src[k + 3] / 255; if (!a) continue;
      if (round) { const d = Math.hypot(i + 0.5 - Wd / 2, j + 0.5 - Hd / 2); a *= Math.min(1, Math.max(0, Wd / 2 - d + 0.5)); }
      this.px(X + i, Y + j, [src[k], src[k + 1], src[k + 2]], a);
    }
  }
  asset(name) { const a = this.ra.images[name]; return a ? { w: a[0], h: a[1], off: a[2] } : null; }
}
function clean(str, F) { return String(str == null ? "" : str).replace(/[\u2018\u2019]/g, "’").replace(/[^\S\n]+/g, " ").split("").filter((ch) => F.g[ch.codePointAt(0)] || /\s/.test(ch)).join(""); }
let CRC = null;
function crc32(u8, c = 0xffffffff) { if (!CRC) { CRC = new Uint32Array(256); for (let n = 0; n < 256; n++) { let k = n; for (let i = 0; i < 8; i++) k = k & 1 ? 0xedb88320 ^ (k >>> 1) : k >>> 1; CRC[n] = k >>> 0; } } for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return c; }
const be32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
async function picPng(pic) {
  const row = pic.W * 3, raw = new Uint8Array((row + 1) * pic.H);
  for (let y = 0; y < pic.H; y++) { const o = y * (row + 1); raw[o] = 2; for (let i = 0; i < row; i++) raw[o + 1 + i] = (pic.p[y * row + i] - (y ? pic.p[(y - 1) * row + i] : 0)) & 255; } // filter: Up
  const z = await zrun(raw, new CompressionStream("deflate"));
  const chunk = (type, data) => { const t = new TextEncoder().encode(type), body = new Uint8Array(t.length + data.length); body.set(t); body.set(data, t.length); return [...be32(data.length), ...body, ...be32((crc32(body) ^ 0xffffffff) >>> 0)]; };
  const ihdr = new Uint8Array([...be32(pic.W), ...be32(pic.H), 8, 2, 0, 0, 0]);
  const head = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, ...chunk("IHDR", ihdr)]), tail = new Uint8Array(chunk("IEND", new Uint8Array(0)));
  const idat = chunk("IDAT", z), out = new Uint8Array(head.length + idat.length + tail.length); out.set(head); out.set(idat, head.length); out.set(tail, head.length + idat.length); return out;
}
async function decodePng(u8) { // 8-bit PNGs, not interlaced: what Discord sends for avatars. Gives { w, h, rgba }.
  if (!u8 || u8.length < 30 || u8[0] !== 137 || u8[1] !== 80) return null;
  let i = 8, w = 0, h = 0, ct = 0, bd = 0, il = 0, pal = null, trns = null; const idat = [];
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  while (i + 8 <= u8.length) { const len = dv.getUint32(i), type = String.fromCharCode(u8[i + 4], u8[i + 5], u8[i + 6], u8[i + 7]), d = u8.subarray(i + 8, i + 8 + len);
    if (type === "IHDR") { w = dv.getUint32(i + 8); h = dv.getUint32(i + 12); bd = d[8]; ct = d[9]; il = d[12]; } else if (type === "PLTE") pal = d; else if (type === "tRNS") trns = d; else if (type === "IDAT") idat.push(d); else if (type === "IEND") break; i += 12 + len; }
  if (bd !== 8 || il || !w || !h || w > 1024 || h > 1024) return null;
  const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ct]; if (!ch) return null;
  const all = new Uint8Array(idat.reduce((n, d) => n + d.length, 0)); let o = 0; for (const d of idat) { all.set(d, o); o += d.length; }
  const raw = await zrun(all, new DecompressionStream("deflate")), stride = w * ch, out = new Uint8Array(w * h * ch);
  for (let y = 0; y < h; y++) { const f = raw[y * (stride + 1)], s = y * (stride + 1) + 1, d = y * stride;
    for (let x = 0; x < stride; x++) { const a = x >= ch ? out[d + x - ch] : 0, b = y ? out[d - stride + x] : 0, c = x >= ch && y ? out[d - stride + x - ch] : 0; let v = raw[s + x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1; else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[d + x] = v & 255; } }
  const rgba = new Uint8Array(w * h * 4);
  for (let k = 0; k < w * h; k++) { let r, g, b, a = 255;
    if (ct === 6) { r = out[k * 4]; g = out[k * 4 + 1]; b = out[k * 4 + 2]; a = out[k * 4 + 3]; } else if (ct === 2) { r = out[k * 3]; g = out[k * 3 + 1]; b = out[k * 3 + 2]; }
    else if (ct === 0) { r = g = b = out[k]; } else if (ct === 4) { r = g = b = out[k * 2]; a = out[k * 2 + 1]; } else { const ix = out[k]; r = pal[ix * 3]; g = pal[ix * 3 + 1]; b = pal[ix * 3 + 2]; a = trns && ix < trns.length ? trns[ix] : 255; }
    rgba.set([r, g, b, a], k * 4); }
  return { w, h, rgba };
}
async function fetchAvatar(url) {
  if (!/^https:\/\/cdn\.discordapp\.com\//.test(url || "")) return null;
  try { const u = new URL(url); u.pathname = u.pathname.replace(/\.(webp|gif|jpg|jpeg)$/i, ".png"); u.search = "?size=128"; const r = await fetch(u.toString()); if (!r.ok) return null; return await decodePng(new Uint8Array(await r.arrayBuffer())); } catch (e) { return null; }
}
async function picsPdf(pics, title) { // each picture becomes one page, as wide as US Letter
  const enc = (s) => new TextEncoder().encode(s), parts = [], offs = []; let size = 0;
  const put = (u8) => { parts.push(u8); size += u8.length; };
  put(enc("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n"));
  const n = pics.length, obj = (id, body) => { offs[id] = size; put(enc(id + " 0 obj\n")); body.forEach((b) => put(typeof b === "string" ? enc(b) : b)); put(enc("\nendobj\n")); };
  const kids = pics.map((_, i) => (3 + i * 3) + " 0 R").join(" ");
  obj(1, ["<< /Type /Catalog /Pages 2 0 R >>"]); obj(2, ["<< /Type /Pages /Kids [" + kids + "] /Count " + n + " >>"]);
  for (let i = 0; i < n; i++) {
    const p = pics[i], pw = 612, ph = Math.round((612 * p.H) / p.W * 100) / 100, id = 3 + i * 3, z = await zrun(p.p, new CompressionStream("deflate"));
    const cs = "q " + pw + " 0 0 " + ph + " 0 0 cm /Im0 Do Q";
    obj(id, ["<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + pw + " " + ph + "] /Resources << /XObject << /Im0 " + (id + 2) + " 0 R >> >> /Contents " + (id + 1) + " 0 R >>"]);
    obj(id + 1, ["<< /Length " + cs.length + " >>\nstream\n" + cs + "\nendstream"]);
    obj(id + 2, ["<< /Type /XObject /Subtype /Image /Width " + p.W + " /Height " + p.H + " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length " + z.length + " >>\nstream\n", z, "\nendstream"]);
  }
  const info = 3 + n * 3; obj(info, ["<< /Title (" + String(title).replace(/[()\\]/g, "") + ") /Producer (usec-orp.com) >>"]);
  const xref = size; let x = "xref\n0 " + (info + 1) + "\n0000000000 65535 f \n"; for (let i = 1; i <= info; i++) x += String(offs[i]).padStart(10, "0") + " 00000 n \n";
  put(enc(x + "trailer\n<< /Size " + (info + 1) + " /Root 1 0 R /Info " + info + " 0 R >>\nstartxref\n" + xref + "\n%%EOF\n"));
  const out = new Uint8Array(size); let o = 0; for (const u of parts) { out.set(u, o); o += u.length; } return out;
}

// ---------- the layouts ----------
const fmtH = (mins) => { mins = Math.round(mins || 0); if (mins < 60) return mins + "m"; const h = Math.floor(mins / 60), m = mins % 60; return h + "h" + (m ? " " + m + "m" : ""); };
const fmtMoney = (n) => { n = Math.round(n || 0); const a = Math.abs(n), s = n < 0 ? "-$" : "$"; return a >= 1e6 ? s + (a / 1e6).toFixed(a >= 1e7 ? 1 : 2).replace(/\.?0+$/, "") + "M" : a >= 1e4 ? s + (a / 1e3).toFixed(a >= 1e5 ? 0 : 1).replace(/\.0$/, "") + "K" : s + a.toLocaleString("en-US"); };
const fmtN = (n) => Math.round(n || 0).toLocaleString("en-US");
const plural = (n, one, many) => fmtN(n) + " " + (n === 1 ? one : many || one + "s");
function delta(cur, prev, money) { // "▲ 12% vs Nov" style
  if (!prev && !cur) return { t: "Same as last month", c: C.dim };
  if (!prev) return { t: "▲ New this month", c: C.up };
  const d = cur - prev, pc = Math.round((d / Math.abs(prev)) * 100);
  if (!d) return { t: "Same as last month", c: C.dim };
  return { t: (d > 0 ? "▲ " : "▼ ") + (Math.abs(pc) >= 1 ? Math.abs(pc) + "%" : money ? fmtMoney(Math.abs(d)) : fmtN(Math.abs(d))) + " vs last month", c: d > 0 ? C.up : C.down };
}
const STAND = { active: [C.up, "✓"], low: [C.warn, "!"], inactive: [C.down, "×"], leave: [C.info, "·"] };
function header(g, R, title, subtitle) {
  g.vgrad(0, 0, g.w, 150, hex("#1A1A1D"), C.bg); g.rect(0, 0, g.w, 3, C.gold);
  g.image(g.asset("logo"), 40, 44, 64, 64);
  g.text(title, 124, 82, "k34", C.text, { max: g.w - 400 }); g.text(subtitle, 125, 110, "r15", C.muted, { max: g.w - 400 });
  g.text(R.partial ? "MONTH SO FAR" : "MONTHLY REPORT", g.w - 40, 74, "k12", C.muted, { align: "right" });
  g.text(R.partial ? "Through " + shortDate(R.to) : mkName(R.mk), g.w - 40, 100, "s18", C.text, { align: "right" });
  g.text(R.partial ? "Sent as a test" : "Issued " + shortDate(Date.now()), g.w - 40, 122, "r13", C.dim, { align: "right" });
  g.rect(40, 149, g.w - 80, 1, C.border);
}
function section(g, y, label, right) { g.text(label, 40, y + 12, "k12", C.muted); if (right) g.text(right, g.w - 40, y + 12, "r13", C.dim, { align: "right" }); g.rect(40, y + 22, g.w - 80, 1, C.border); return y + 40; }
function tiles(g, y, items, cols, h = 100) { // items: [label, value, sub, subColour]
  const gap = 14, w = (g.w - 80 - gap * (cols - 1)) / cols;
  items.forEach((it, i) => { const x = 40 + (i % cols) * (w + gap), yy = y + Math.floor(i / cols) * (h + gap);
    g.card(x, yy, w, h); g.text(it[0], x + 18, yy + 28, "m13", C.muted, { max: w - 36 }); g.text(it[1], x + 18, yy + 64, h >= 120 ? "b34" : "b24", C.text, { max: w - 36 });
    if (it[2]) g.text(it[2], x + 18, yy + h - 16, "r11", it[3] || C.dim, { max: w - 36 }); });
  return y + Math.ceil(items.length / cols) * (h + gap) - gap + 30;
}
function bars(g, y, perDay, label, h = 200) { // minutes per day, as hours
  const x0 = 40, w = g.w - 80; g.card(x0, y, w, h + 70); g.text(label, x0 + 20, y + 32, "s15", C.text);
  const max = Math.max(60, ...perDay), top = Math.ceil(max / 60 / 2) * 2 * 60 || 120, px = x0 + 56, pw = w - 76, py = y + 52, ph = h - 10;
  for (let k = 0; k <= 2; k++) { const v = (top * k) / 2, yy = py + ph - (ph * k) / 2; g.rect(px, Math.round(yy), pw, 1, k ? C.soft : C.border); g.text(Math.round(v / 60) + "h", px - 10, yy + 4, "r11", C.dim, { align: "right" }); }
  const n = perDay.length, slot = pw / n, bw = Math.max(4, Math.min(18, slot - 4));
  perDay.forEach((v, i) => { const bh = (v / top) * ph, bx = px + i * slot + (slot - bw) / 2; if (v > 0) { g.rrect(bx, py + ph - Math.max(bh, 3), bw, Math.max(bh, 3), Math.min(4, bw / 2), C.bar); g.rect(bx, py + ph - Math.min(Math.max(bh, 3), 4), bw, Math.min(Math.max(bh, 3), 4), C.bar); }
    if (i === 0 || (i + 1) % 5 === 0) g.text(String(i + 1), bx + bw / 2, py + ph + 18, "r11", C.dim, { align: "center" }); });
  return y + h + 70 + 30;
}
function footer(g, y, R, link) {
  g.rect(40, y, g.w - 80, 1, C.border);
  g.text("United Security · usec-orp.com", 40, y + 28, "s13", C.muted);
  g.text("Made from the website's own records: shifts, deployments, the bank, logs and the audit log. New York time.", 40, y + 48, "r11", C.dim, { max: g.w - 80 });
  if (link) g.text(link, g.w - 40, y + 28, "r13", C.info, { align: "right" });
  return y + 72;
}
function drawUsec(g, R, link) {
  const T = R.T, P = R.prevT, cfg = R.cfg;
  header(g, R, "UNITED SECURITY", "Monthly activity report · " + mkName(R.mk));
  let y = 176;
  const net = T.mIn - T.mOut, pnet = P.mIn - P.mOut;
  y = tiles(g, y, [
    ["Time on shift", fmtH(T.shiftMin), delta(T.shiftMin, P.shiftMin).t, delta(T.shiftMin, P.shiftMin).c],
    ["Deployments hosted", fmtN(T.deps), delta(T.deps, P.deps).t, delta(T.deps, P.deps).c],
    ["Money made (net)", fmtMoney(net), delta(net, pnet, true).t, delta(net, pnet, true).c],
    ["Active members", T.active + " of " + R.people.length, delta(T.active, R.prevActive).t, delta(T.active, R.prevActive).c]], 4, 124);
  y = section(g, y, "OPERATIONS", R.partial ? "Day " + R.days + " of " + R.monthDays : "");
  y = tiles(g, y, [
    ["Deployment time", fmtH(T.depMin), plural(T.depJoins, "join") + " · " + plural(T.depPeople, "person", "people")],
    ["Average deployment", T.deps ? fmtH(T.depMin / T.deps) : "—", T.deps ? (T.depJoins / T.deps).toFixed(1) + " people each" : "No deployments yet"],
    ["Shifts logged", fmtN(T.shifts), T.shifts ? "Average " + fmtH(T.shiftMin / T.shifts) : ""],
    ["Civ-ops logs", fmtN(T.cLogs), T.arrests + " arrests · " + T.attacks + " attacks · " + T.deals + " deals"],
    ["Logs submitted", fmtN(T.submitted), T.cLogs ? Math.round((T.submitted / T.cLogs) * 100) + "% of civ-ops logs" : ""],
    ["Bounty and intel requests", fmtN(T.bountyReq + T.intelReq), T.bountyReq + " bounty · " + T.intelReq + " intel"],
    ["Priority requests", fmtN(T.prioReq), T.prioDone + " handled · " + T.prioPaid + " paid members"],
    ["Events held", fmtN(T.events), plural(T.rsvps, "RSVP") + " going"]], 4);
  y = section(g, y, "TREASURY");
  y = tiles(g, y, [
    ["Money in", fmtMoney(T.mIn), plural(T.entries, "bank entry", "bank entries")],
    ["Money out", fmtMoney(T.mOut), delta(T.mOut, P.mOut, true).t],
    ["Bank balance", fmtMoney(R.balance), "As of " + shortDate(Date.now())],
    ["Deal value (civ-ops)", fmtMoney(T.dealValue), T.biggest ? "Biggest entry: " + fmtMoney(Math.abs(T.biggest.amt)) : "No bank entries yet"]], 4);
  y = bars(g, y, T.perDay.slice(0, R.days), "Time on shift each day (hours)");
  y = section(g, y, "PEOPLE");
  y = tiles(g, y, [
    ["Mercenaries", fmtN(R.people.length), T.active + " active · " + T.low + " low · " + T.inactive + " inactive"],
    ["Applications", fmtN(T.apps), T.accepted + " accepted · " + T.denied + " denied"],
    ["Promotions", fmtN(T.promos), T.demotions ? plural(T.demotions, "demotion") : "No demotions"],
    ["Records logged", fmtN(T.records), Object.entries(T.recordKinds).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k, n]) => n + " " + k.toLowerCase()).join(" · ")],
    ["Certifications passed", fmtN(T.certs), "Trainings marked passed"],
    ["Awards given", fmtN(T.awards), "Medals and awards"],
    ["Leave", fmtN(T.leaveReq) + " asked", T.onLeave + " on approved leave"],
    ["Announcements", fmtN(T.announcements), "Posted on the site"]], 4);
  y = section(g, y, "WEBSITE AND SYSTEMS");
  const ck = Object.entries(T.changeKinds).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => n + " " + k.toLowerCase()).join(" · ");
  y = tiles(g, y, [
    ["Page views", fmtN(T.views), plural(T.visitors, "visitor")],
    ["Visits (log-ons)", fmtN(T.visits), plural(T.memberVisitors, "member") + " came"],
    ["Site changes", fmtN(T.changes), ck || "From the audit log"],
    ["New guests", fmtN(T.newGuests), plural(T.guestVisitors, "guest") + " visited"]], 4);
  // top performers
  y = section(g, y, "TOP PERFORMERS", "Ranked by activity score");
  const top = R.people.filter((p) => p.score > 0).slice(0, 8);
  const cols = [["Name", 72], ["Rank", 340], ["On shift", 520, "right"], ["Deploys", 630, "right"], ["Logs", 720, "right"], ["Score", 960, "right"]];
  g.card(40, y, g.w - 80, 46 + Math.max(1, top.length) * 40);
  cols.forEach(([l, x, a]) => g.text(l, x, y + 30, "m13", C.muted, { align: a }));
  top.forEach((p, i) => { const yy = y + 46 + i * 40; g.rect(56, yy, g.w - 112, 1, C.soft);
    g.text(String(i + 1), 56, yy + 26, "s15", i < 3 ? C.gold : C.dim); g.text(p.name, 72, yy + 26, "s15", C.text, { max: 250 }); g.text(p.rank, 340, yy + 26, "r13", C.muted, { max: 150 });
    g.text(fmtH(p.shiftMin), 520, yy + 26, "r15", C.text, { align: "right" }); g.text(fmtN(p.deps), 630, yy + 26, "r15", C.text, { align: "right" }); g.text(fmtN(p.tLogs + p.cLogs), 720, yy + 26, "r15", C.text, { align: "right" });
    const bw = Math.max(2, (p.score / Math.max(1, top[0].score)) * 120); g.rrect(760, yy + 14, 120, 8, 4, C.soft); g.rrect(760, yy + 14, bw, 8, 4, C.bar); g.text(fmtN(p.score), 960, yy + 26, "s15", C.text, { align: "right" }); });
  if (!top.length) g.text("Nobody has logged activity yet.", 72, y + 72, "r15", C.muted);
  y += 46 + Math.max(1, top.length) * 40 + 30;
  // highlights written on Manage → Reports
  const hl = String(cfg.highlights || "").split("\n").filter(Boolean);
  if (hl.length) {
    y = section(g, y, "HIGHLIGHTS");
    const lines = (pic) => { let yy = y + 34; for (const l of hl) yy = pic.para(l, 74, yy, "r15", C.text, g.w - 150, 22) + 8; return yy; };
    const endY = lines(new Pic(g.ra, g.w, 8000, true)); g.card(40, y, g.w - 80, endY - y + 4);
    let yy = y + 34; for (const l of hl) { g.circle(60, yy - 5, 3, C.gold); yy = g.para(l, 74, yy, "r15", C.text, g.w - 150, 22) + 8; }
    y = endY + 34;
  }
  if (cfg.showInactive) {
    const low = R.people.filter((p) => p.standing.key === "inactive" || p.standing.key === "low");
    y = section(g, y, "NEEDS ATTENTION", low.length ? plural(low.length, "member") + " below the minimum" : "");
    if (!low.length) { g.text("Everyone met the activity minimum. ✓", 40, y + 6, "r15", C.up); y += 40; }
    else { let x = 40, yy = y; for (const p of low) { const label = p.name + " · " + (p.standing.key === "low" ? fmtH(p.shiftMin) : "inactive"), w = g.measure(label, "m13") + 40;
      if (x + w > g.w - 40) { x = 40; yy += 44; } g.rrect(x, yy, w, 34, 17, C.soft); g.circle(x + 16, yy + 17, 4, STAND[p.standing.key][0]); g.text(label, x + 28, yy + 22, "m13", C.text); x += w + 10; } y = yy + 34 + 30; }
    g.text("Minimum: " + cfg.minHours + "h on shift or " + plural(cfg.minDeps, "deployment") + " a month. Leave counts for people on approved leave.", 40, y - 6, "r13", C.dim, { max: g.w - 80 }); y += 26;
  }
  return footer(g, y, R, link);
}
function drawMerc(g, R, p, avatar, link) {
  const cfg = R.cfg, st = STAND[p.standing.key];
  g.vgrad(0, 0, g.w, 170, hex("#1A1A1D"), C.bg); g.rect(0, 0, g.w, 3, st[0]);
  if (avatar) g.image(avatar, 40, 44, 84, 84, true); else { g.circle(82, 86, 42, C.soft); g.text((p.name[0] || "?").toUpperCase(), 82, 98, "b34", C.text, { align: "center" }); }
  g.text(p.name, 146, 82, "b34", C.text, { max: 520 });
  const ri = g.asset("rank_" + ({ "Private First Class": "pfc" }[p.rank] || lc(p.rank).replace(/\s+/g, "")));
  let rx = 147; if (ri) { const w = (ri.w / ri.h) * 22; g.image(ri, rx, 96, w, 22); rx += w + 10; } g.text(p.rank + " · United Security", rx, 113, "r15", C.muted);
  g.text(R.partial ? "MONTH SO FAR" : "ACTIVITY REPORT", g.w - 40, 74, "k12", C.muted, { align: "right" });
  g.text(R.partial ? "Through " + shortDate(R.to) : mkName(R.mk), g.w - 40, 100, "s18", C.text, { align: "right" });
  const bl = st[1] + "  " + p.standing.label, bw = g.measure(bl, "s15") + 36; g.rrect(g.w - 40 - bw, 112, bw, 34, 17, C.soft); g.circle(g.w - 40 - bw + 16, 129, 5, st[0]); g.text(p.standing.label, g.w - 40 - bw + 28, 134, "s15", C.text);
  g.rect(40, 169, g.w - 80, 1, C.border);
  let y = 196;
  // score
  g.card(40, y, g.w - 80, 120); g.text("Activity score", 62, y + 34, "m13", C.muted); g.text(fmtN(p.score), 62, y + 92, "b52", C.text);
  const sw = g.measure(fmtN(p.score), "b52"); const d = delta(p.score, p.prev.score); g.text(d.t, 62 + sw + 18, y + 90, "r13", d.c);
  g.text("#" + p.place + " of " + R.people.length, g.w - 62, y + 60, "b24", C.text, { align: "right" }); g.text("in USEC this month", g.w - 62, y + 84, "r13", C.muted, { align: "right" });
  y += 150;
  y = section(g, y, "YOUR MONTH");
  y = tiles(g, y, [
    ["Time on shift", fmtH(p.shiftMin), delta(p.shiftMin, p.prev.shiftMin).t, delta(p.shiftMin, p.prev.shiftMin).c],
    ["Shifts", fmtN(p.shifts), p.shifts ? "Average " + fmtH(p.shiftMin / p.shifts) : ""],
    ["Deployments joined", fmtN(p.deps), delta(p.deps, p.prev.deps).t, delta(p.deps, p.prev.deps).c],
    ["Time deployed", fmtH(p.depMin), p.led || p.supd ? p.led + " led · " + p.supd + " supervised" : "Joined as a mercenary"],
    ["Treasury entries", fmtN(p.tLogs), p.tAssoc ? "Named on " + plural(p.tAssoc, "other entry", "other entries") : p.tIn ? fmtMoney(p.tIn) + " in" : ""],
    ["Civ-ops logs", fmtN(p.cLogs), "Arrests, attacks and deals"],
    ["Events going", fmtN(p.events), "RSVPs to events this month"],
    ["Days on the site", fmtN(p.siteDays), plural(p.visits, "visit") + " · " + plural(p.views, "page")],
    ["Certifications", fmtN(p.certs), p.certs ? "Passed this month" : "None this month"],
    ["Awards", fmtN(p.awards), (p.awardNames || []).slice(0, 2).join(", ") || "None this month"],
    ["Requests sent", fmtN(p.requests), "Bounty and intel requests"],
    [p.promoted ? "Promoted" : "Leave", p.promoted ? p.promoted : fmtN(p.leaveDays) + (p.leaveDays === 1 ? " day" : " days"), p.promoted ? "Congratulations!" : "Approved leave this month", p.promoted ? C.gold : null]], 4);
  // the minimum
  y = section(g, y, "THE MINIMUM", p.standing.text);
  const ok1 = p.shiftMin / 60 >= cfg.minHours, ok2 = p.deps >= cfg.minDeps;
  [[cfg.minHours + "h on shift", fmtH(p.shiftMin), ok1, Math.min(1, p.shiftMin / 60 / Math.max(0.1, cfg.minHours))], [plural(cfg.minDeps, "deployment"), fmtN(p.deps), ok2, Math.min(1, p.deps / Math.max(1, cfg.minDeps))]].forEach(([l, v, ok, f], i) => {
    const w = (g.w - 94) / 2, x = 40 + i * (w + 14); g.card(x, y, w, 76); g.circle(x + 30, y + 38, 12, ok ? C.up : C.soft); g.text(ok ? "✓" : "", x + 30, y + 43, "s15", C.bg, { align: "center" });
    g.text(l, x + 54, y + 32, "s15", C.text); g.text(v + " so far", x + w - 20, y + 32, "r13", C.muted, { align: "right" }); g.rrect(x + 54, y + 46, w - 74, 8, 4, C.soft); g.rrect(x + 54, y + 46, Math.max(8, (w - 74) * f), 8, 4, ok ? C.up : C.warn); });
  y += 106;
  y = bars(g, y, p.perDay.slice(0, R.days), "Your time on shift each day (hours)", 170);
  if (cfg.note) { y = section(g, y, "FROM COMMAND"); y = g.para(cfg.note, 40, y + 4, "r15", C.text, g.w - 80, 22) + 20; }
  return footer(g, y, R, link);
}
async function renderPic(draw) { // lays out once to find the height, then draws for real
  const ra = await reportAssets(); const dry = new Pic(ra, 1000, 6000, true); const h = Math.ceil(draw(dry)); const g = new Pic(ra, 1000, h); draw(g); return g;
}

// ---------- running a report (inside the Durable Object) ----------
const rid = () => [...crypto.getRandomValues(new Uint8Array(12))].map((x) => x.toString(36).padStart(2, "0")).join("").slice(0, 16);
async function reportFiles(env, R, opts = {}) { // the USEC report's PNG, and a PDF of it plus (optionally) every mercenary's page
  const id = opts.id || rid(), link = "usec-orp.com/r/" + id;
  const usec = await renderPic((g) => drawUsec(g, R, link)), png = await picPng(usec);
  const pages = [usec];
  if (opts.allPages) for (const p of R.people) pages.push(await renderPic((g) => drawMerc(g, R, p, null, link)));
  const pdf = await picsPdf(pages, "United Security activity report - " + mkName(R.mk));
  return { id, link, png, pdf };
}
function reportSummary(R) {
  const T = R.T;
  return [fmtH(T.shiftMin) + " on shift across " + plural(T.shifts, "shift"), plural(T.deps, "deployment") + " hosted (" + fmtH(T.depMin) + ")", fmtMoney(T.mIn - T.mOut) + " net · " + fmtMoney(T.mIn) + " in, " + fmtMoney(T.mOut) + " out",
    plural(T.cLogs, "civ-ops log") + " · " + plural(T.events, "event") + " · " + plural(T.promos, "promotion"), T.active + " of " + R.people.length + " mercenaries active"];
}
async function sendFiles(env, ch, payload, files) { // files: [[name, bytes, type]]
  const form = new FormData(); payload.attachments = files.map(([name], i) => ({ id: i, filename: name }));
  form.append("payload_json", JSON.stringify(payload)); files.forEach(([name, bytes, type], i) => form.append("files[" + i + "]", new Blob([bytes], { type }), name));
  const r = await fetch(`https://discord.com/api/v10/channels/${ch}/messages`, { method: "POST", headers: { Authorization: `Bot ${env.DISCORD_BOT_TOKEN}` }, body: form });
  if (r.ok) return { ok: true, id: (await r.json().catch(() => ({}))).id };
  const j = await r.json().catch(() => ({})); return { error: r.status === 403 || r.status === 404 ? "The bot can't post there. Give it View Channel, Send Messages and Attach Files." : (j.message || "Discord said no") + " (" + r.status + ")", retry: r.status === 429 };
}
async function dmChannel(env, uid) { const r = await discord(env, "/users/@me/channels", { method: "POST", body: JSON.stringify({ recipient_id: uid }) }); return r.ok ? (await r.json()).id : null; }
function usecPayload(R, f, cfg, doc, test) {
  const btns = [{ type: 2, style: 5, label: "View online", url: SITE_URL + "/r/" + f.id }]; if (doc) btns.push({ type: 2, style: 5, label: "Google Doc", url: doc });
  return { flags: 1 << 15, allowed_mentions: cfg.ping ? { parse: [], roles: [MERCENARY_ROLE] } : { parse: [] }, components: [{ type: 17, accent_color: 0xD9A441, components: [
    TXT("## " + (test ? "Test · " : "") + "United Security · " + mkName(R.mk) + (R.partial ? " (so far)" : "") + "\n" + reportSummary(R).map((x) => "- " + x).join("\n") + (cfg.ping && !test ? "\n<@&" + MERCENARY_ROLE + ">" : "")),
    { type: 12, items: [{ media: { url: "attachment://usec-report.png" } }] }, { type: 13, file: { url: "attachment://usec-report.pdf" } },
    TXT("-# Every mercenary's own report is in their DMs. Questions about it go to Command."), { type: 1, components: btns }] }] };
}
function mercPayload(R, p, f, test) {
  return { flags: 1 << 15, allowed_mentions: { parse: [] }, components: [{ type: 17, accent_color: { active: 0x4ADE80, low: 0xFBBF24, inactive: 0xF87171, leave: 0x60A5FA }[p.standing.key], components: [
    TXT("## " + (test ? "Test · " : "") + "Your " + mkName(R.mk) + " activity report" + (R.partial ? " (so far)" : "") + "\n**" + p.standing.label + "** · " + p.standing.text + "\nScore **" + fmtN(p.score) + "** · #" + p.place + " of " + R.people.length + " · " + fmtH(p.shiftMin) + " on shift · " + plural(p.deps, "deployment")),
    { type: 12, items: [{ media: { url: "attachment://my-report.png" } }] },
    TXT("-# Going to be away? Ask for leave on the site before you go, so it counts."), { type: 1, components: [{ type: 2, style: 5, label: "USEC's report", url: SITE_URL + "/r/" + f.id }, { type: 2, style: 5, label: "Ask for leave", url: SITE_URL + "/unit" }] }] }] };
}
async function googleDoc(env, cfg, R, f) { // the Apps Script on the admin's Google account makes a Doc (and a PDF of it) and gives back links
  if (!cfg.gdocUrl) return null;
  try {
    const T = R.T, b64 = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
    const sections = [["Summary", reportSummary(R)], ["Operations", [fmtH(T.depMin) + " deployed across " + plural(T.deps, "deployment"), plural(T.cLogs, "civ-ops log") + ": " + T.arrests + " arrests, " + T.attacks + " attacks, " + T.deals + " deals (" + fmtMoney(T.dealValue) + ")", plural(T.bountyReq, "bounty request") + ", " + plural(T.intelReq, "intel report"), plural(T.prioReq, "Priority request") + ", " + T.prioDone + " handled", plural(T.events, "event") + " held"]],
      ["Treasury", ["Money in: " + fmtMoney(T.mIn), "Money out: " + fmtMoney(T.mOut), "Bank balance: " + fmtMoney(R.balance), plural(T.entries, "bank entry", "bank entries")]],
      ["People", [R.people.length + " mercenaries: " + T.active + " active, " + T.low + " low, " + T.inactive + " inactive", T.apps + " applications, " + T.accepted + " accepted", plural(T.promos, "promotion"), plural(T.certs, "certification"), plural(T.awards, "award")]],
      ["Website", [fmtN(T.views) + " page views, " + fmtN(T.visits) + " visits", plural(T.changes, "site change"), plural(T.newGuests, "new guest")]],
      ["Highlights", String(R.cfg.highlights || "").split("\n").filter(Boolean)]].filter((s) => s[1].length);
    const table = [["#", "Name", "Rank", "On shift", "Deployments", "Logs", "Score", "Standing"], ...R.people.map((p) => [String(p.place), p.name, p.rank, fmtH(p.shiftMin), String(p.deps), String(p.tLogs + p.cLogs), String(p.score), p.standing.label])];
    const r = await fetch(cfg.gdocUrl, { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify({ key: cfg.gdocKey, title: "USEC Activity Report · " + mkName(R.mk) + (R.partial ? " (so far)" : ""), sections, table, png: b64(f.png), pw: (f.png[16] << 24) | (f.png[17] << 16) | (f.png[18] << 8) | f.png[19], ph: (f.png[20] << 24) | (f.png[21] << 16) | (f.png[22] << 8) | f.png[23], link: SITE_URL + "/r/" + f.id }) });
    const j = await r.json().catch(() => ({})); return j && /^https:\/\/docs\.google\.com\//.test(j.url || "") ? { url: j.url, pdf: /^https:\/\/drive\.google\.com\//.test(j.pdf || "") ? j.pdf : "" } : { error: j.error || "Google said no (" + r.status + ")" };
  } catch (e) { return { error: "Couldn't reach the Google script." }; }
}
// The job, run by the Durable Object. op: preview (PNG back), stats (JSON), send (to a channel / me / everyone), step (more DMs)
async function reportJob(env, sql, deploys, b) {
  const mk = /^\d{4}-\d{2}$/.test(b.month || "") ? b.month : mkOf(Date.now());
  if (b.op === "preview") {
    const R = await reportBuild(env, mk, sql, deploys);
    if (b.who && b.who !== "usec") { const p = R.people.find((x) => x.uid === String(b.who)); if (!p) return new Response("Not found", { status: 404 }); const g = await renderPic((g) => drawMerc(g, R, p, null, "usec-orp.com")); return new Response(await picPng(g), { headers: { "Content-Type": "image/png" } }); }
    return new Response(await picPng(await renderPic((g) => drawUsec(g, R, "usec-orp.com"))), { headers: { "Content-Type": "image/png" } });
  }
  if (b.op === "stats") {
    const R = await reportBuild(env, mk, sql, deploys);
    return Response.json({ month: mk, label: mkName(mk), partial: R.partial, T: R.T, people: R.people.map((p) => ({ uid: p.uid, name: p.name, rank: p.rank, avatar: p.avatar, score: p.score, place: p.place, standing: p.standing, shiftMin: p.shiftMin, shifts: p.shifts, deps: p.deps, depMin: p.depMin, led: p.led, supd: p.supd, tLogs: p.tLogs, tAssoc: p.tAssoc, cLogs: p.cLogs, events: p.events, certs: p.certs, awards: p.awards, siteDays: p.siteDays, visits: p.visits, leaveDays: p.leaveDays, prevScore: p.prev.score })) });
  }
  if (b.op === "send") { // b.to: "me" (a test DM to whoever pressed it), "test-channel", or "all" (the real thing)
    const R = await reportBuild(env, mk, sql, deploys), cfg = R.cfg, test = b.to !== "all";
    const f = await reportFiles(env, R, { allPages: b.to === "all" || b.to === "test-channel" });
    await env.USEC.put("reportFile:" + f.id + ".png", f.png, { expirationTtl: 400 * 86400 }); await env.USEC.put("reportFile:" + f.id + ".pdf", f.pdf, { expirationTtl: 400 * 86400 });
    const doc = !test || b.doc ? await googleDoc(env, cfg, R, f) : null;
    await env.USEC.put("reportPub:" + f.id, JSON.stringify({ id: f.id, mk, label: mkName(mk), partial: R.partial, at: new Date().toISOString(), T: R.T, prevT: R.prevT, balance: R.balance, highlights: cfg.highlights, doc: doc && doc.url ? doc.url : "", docPdf: doc && doc.pdf ? doc.pdf : "", test,
      people: R.people.map((p) => ({ name: p.name, rank: p.rank, score: p.score, place: p.place, standing: p.standing.label, shiftMin: p.shiftMin, deps: p.deps, logs: p.tLogs + p.cLogs })) }), { expirationTtl: 400 * 86400 });
    const files = [["usec-report.png", f.png, "image/png"], ["usec-report.pdf", f.pdf, "application/pdf"]];
    const run = { id: f.id, mk, to: b.to, by: b.by || "", at: new Date().toISOString(), posted: [], errors: [], queue: [], dmDone: 0, dmTotal: 0, doc: doc && doc.url ? doc.url : "", docError: doc && doc.error ? doc.error : "", partial: R.partial };
    if (b.to === "me") {
      const ch = await dmChannel(env, b.uid); if (!ch) return Response.json({ error: "Couldn't open a DM with you. Let the bot message you (Privacy settings for the server)." }, { status: 400 });
      const r1 = await sendFiles(env, ch, usecPayload(R, f, { ...cfg, ping: false }, run.doc, true), files); if (r1.error) run.errors.push("USEC report: " + r1.error);
      const me = R.people.find((p) => p.uid === String(b.uid)) || R.people[0];
      if (me) { const av = await fetchAvatar(me.avatar), g2 = await renderPic((x) => drawMerc(x, R, me, av, f.link));
        const r2 = await sendFiles(env, ch, mercPayload(R, me, f, true), [["my-report.png", await picPng(g2), "image/png"]]); if (r2.error) run.errors.push("Your report: " + r2.error); }
      run.posted.push("your DMs");
    } else {
      const chans = [cfg.channel, ...(b.to === "all" ? String(cfg.extra || "").split(/[\s,]+/) : [])].filter(isId);
      if (!chans.length) return Response.json({ error: "Set the channel first." }, { status: 400 });
      for (const ch of [...new Set(chans)]) { const r = await sendFiles(env, ch, usecPayload(R, f, test ? { ...cfg, ping: false } : cfg, run.doc, test), files); if (r.ok) run.posted.push(ch); else run.errors.push("Channel " + ch + ": " + r.error); }
      if (b.to === "all" && cfg.dm) { run.queue = R.people.map((p) => p.uid); run.dmTotal = run.queue.length; }
    }
    await env.USEC.put("reportRun:" + f.id, JSON.stringify(run), { expirationTtl: 400 * 86400 });
    const hist = JSON.parse((await env.USEC.get("reportRuns")) || "[]"); hist.unshift({ id: f.id, mk, to: b.to, by: run.by, at: run.at, partial: R.partial }); await env.USEC.put("reportRuns", JSON.stringify(hist.slice(0, 40)));
    if (run.queue.length) { await env.USEC.put("reportQueue", f.id); await reportStep(env, sql, deploys, f.id, R); }
    return Response.json({ ok: true, run: JSON.parse((await env.USEC.get("reportRun:" + f.id)) || "null") || run });
  }
  if (b.op === "step") { const id = await env.USEC.get("reportQueue"); if (!id) return Response.json({ idle: true }); await reportStep(env, sql, deploys, id); return Response.json({ ok: true }); }
  return Response.json({ error: "Unknown" }, { status: 400 });
}
async function reportStep(env, sql, deploys, id, R) { // sends the next few DMs (Workers can only make ~45 requests at once)
  const run = JSON.parse((await env.USEC.get("reportRun:" + id)) || "null"); if (!run || !run.queue.length) { await env.USEC.delete("reportQueue"); return; }
  R = R || (await reportBuild(env, run.mk, sql, deploys)); const f = { id };
  for (let n = 0; n < 7 && run.queue.length; n++) {
    const uid = run.queue[0], p = R.people.find((x) => x.uid === uid); run.queue.shift();
    if (!p) continue;
    const av = await fetchAvatar(p.avatar), g = await renderPic((x) => drawMerc(x, R, p, av, "usec-orp.com/r/" + id));
    const ch = await dmChannel(env, uid); if (!ch) { run.errors.push(p.name + ": their DMs are closed"); continue; }
    const r = await sendFiles(env, ch, mercPayload(R, p, f, false), [["my-report.png", await picPng(g), "image/png"]]);
    if (r.retry) { run.queue.unshift(uid); break; } if (r.error) run.errors.push(p.name + ": " + r.error); else run.dmDone++;
  }
  await env.USEC.put("reportRun:" + id, JSON.stringify(run), { expirationTtl: 400 * 86400 });
  if (!run.queue.length) { await env.USEC.delete("reportQueue"); await audit(env, { name: run.by || "The site" }, "Sent the monthly report", mkName(run.mk) + " · " + run.dmDone + " of " + run.dmTotal + " DMs", "people").catch(() => {}); }
}
const reportStub = (env) => env.ANALYTICS.get(env.ANALYTICS.idFromName("main"));
async function reportCall(env, body) { return reportStub(env).fetch("https://analytics/report", { method: "POST", body: JSON.stringify(body) }); }
// Every 15 minutes: on the 1st (New York time), from the hour picked, DM the admin that last month's report is ready to send
async function reportReminder(env) {
  const cfg = await reportCfg(env); if (!cfg.remind) return;
  const p = nyParts(Date.now()); if (p.day !== 1 || p.hour < cfg.remindHour) return;
  const last = mkShift(mkOf(Date.now()), -1), key = "reportRemind:" + last; if (await env.USEC.get(key)) return;
  await env.USEC.put(key, new Date().toISOString(), { expirationTtl: 90 * 86400 });
  for (const uid of ADMIN_USER_IDS) await dmDeploy(env, uid, { flags: 1 << 15, allowed_mentions: { parse: [] }, components: [{ type: 17, accent_color: 0xD9A441, components: [
    TXT("## 📊 " + mkName(last) + " report is ready\nThe month is over. Look it over, add highlights if you want, then send it from **Manage → Reports**: the USEC report goes to <#" + (cfg.channel || REPORT_CHANNEL) + ">" + (cfg.dm ? " and every mercenary gets their own in their DMs." : ".")),
    { type: 1, components: [{ type: 2, style: 5, label: "Open Reports", url: SITE_URL + "/manage/reports" }] }] }] }).catch(() => {});
}
// /r/<id>: the report as a page anyone with the link can open (for Civilian Operations inspectors, too)
function reportPage(d) {
  const e = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const T = d.T, row = (l, v) => "<div class=t><span>" + e(l) + "</span><b>" + e(v) + "</b></div>";
  const people = (d.people || []).map((p) => "<tr><td>" + p.place + "</td><td>" + e(p.name) + "</td><td>" + e(p.rank) + "</td><td>" + e(fmtH(p.shiftMin)) + "</td><td>" + p.deps + "</td><td>" + p.logs + "</td><td>" + p.score + "</td><td>" + e(p.standing) + "</td></tr>").join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>United Security · ${e(d.label)} report</title><meta name="robots" content="noindex">
<style>body{margin:0;background:#0E0E0F;color:#F3F3F2;font:15px/1.5 Inter,system-ui,sans-serif}main{max-width:1000px;margin:0 auto;padding:32px 20px 60px}h1{font-size:28px;margin:0}h2{font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#A0A0A3;margin:36px 0 12px}p{color:#A0A0A3}
.acts{display:flex;gap:10px;flex-wrap:wrap;margin:18px 0}.acts a{color:#0E0E0F;background:#F3F3F2;border-radius:999px;padding:10px 18px;text-decoration:none;font-weight:600}.acts a.g{background:#222224;color:#F3F3F2}
img{width:100%;border-radius:14px;border:1px solid #2B2B2E}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px}.t{background:#171718;border:1px solid #2B2B2E;border-radius:12px;padding:14px 16px;display:flex;flex-direction:column}.t span{color:#A0A0A3;font-size:13px}.t b{font-size:20px}
table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:left;padding:9px 8px;border-bottom:1px solid #2B2B2E}th{color:#A0A0A3;font-weight:500}.wrap{overflow-x:auto}@media print{.acts{display:none}body{background:#fff;color:#111}.t{background:#fff}}</style></head>
<body><main><h1>United Security · ${e(d.label)}${d.partial ? " (so far)" : ""}</h1><p>Monthly activity report, made from the USEC website's own records. Issued ${e(shortDate(Date.parse(d.at)))}.</p>
<div class=acts><a href="/r/${e(d.id)}.pdf">Download PDF</a><a class=g href="/r/${e(d.id)}.png">Download image</a>${d.doc ? `<a class=g href="${e(d.doc)}" rel="noopener">Google Doc</a>` : ""}</div>
<img src="/r/${e(d.id)}.png" alt="The ${e(d.label)} report">
<h2>In numbers</h2><div class=grid>${[["Time on shift", fmtH(T.shiftMin)], ["Shifts", fmtN(T.shifts)], ["Deployments", fmtN(T.deps)], ["Deployment time", fmtH(T.depMin)], ["Civ-ops logs", fmtN(T.cLogs)], ["Arrests", fmtN(T.arrests)], ["Attacks", fmtN(T.attacks)], ["Deals", fmtN(T.deals)], ["Money in", fmtMoney(T.mIn)], ["Money out", fmtMoney(T.mOut)], ["Net", fmtMoney(T.mIn - T.mOut)], ["Bank balance", fmtMoney(d.balance)], ["Bank entries", fmtN(T.entries)], ["Events", fmtN(T.events)], ["Applications", fmtN(T.apps)], ["Promotions", fmtN(T.promos)], ["Certifications", fmtN(T.certs)], ["Awards", fmtN(T.awards)], ["Page views", fmtN(T.views)], ["Visits", fmtN(T.visits)], ["Site changes", fmtN(T.changes)], ["Active members", T.active + " of " + (d.people || []).length]].map(([l, v]) => row(l, v)).join("")}</div>
${d.highlights ? "<h2>Highlights</h2><ul>" + String(d.highlights).split("\n").map((l) => "<li>" + e(l) + "</li>").join("") + "</ul>" : ""}
<h2>Members</h2><div class=wrap><table><thead><tr><th>#</th><th>Name</th><th>Rank</th><th>On shift</th><th>Deployments</th><th>Logs</th><th>Score</th><th>Standing</th></tr></thead><tbody>${people}</tbody></table></div></main></body></html>`;
}
// The Google Apps Script the admin puts in their own Google account (Manage → Reports shows it with a copy button)
const GDOC_SCRIPT = `// USEC monthly report → Google Doc (and a PDF of it). Paste into script.google.com, set KEY, then Deploy → New deployment → Web app.
// Execute as: Me. Who has access: Anyone. Copy the web app link (ending in /exec) into Manage → Reports on usec-orp.com.
const KEY = "PASTE_THE_KEY_FROM_MANAGE_REPORTS";
function doPost(e) {
  const d = JSON.parse(e.postData.contents);
  if (d.key !== KEY) return out({ error: "Wrong key" });
  const folders = DriveApp.getFoldersByName("USEC Reports"), folder = folders.hasNext() ? folders.next() : DriveApp.createFolder("USEC Reports");
  const doc = DocumentApp.create(d.title), body = doc.getBody();
  body.appendParagraph(d.title).setHeading(DocumentApp.ParagraphHeading.TITLE);
  body.appendParagraph("Made from the USEC website's own records. Online version: " + d.link);
  if (d.png) body.appendImage(Utilities.newBlob(Utilities.base64Decode(d.png), "image/png", "report.png")).setWidth(468).setHeight(Math.round(468 * (d.ph / d.pw)));
  d.sections.forEach(function (s) { body.appendParagraph(s[0]).setHeading(DocumentApp.ParagraphHeading.HEADING2); s[1].forEach(function (l) { body.appendListItem(l); }); });
  body.appendParagraph("Members").setHeading(DocumentApp.ParagraphHeading.HEADING2);
  if (d.table && d.table.length) body.appendTable(d.table);
  doc.saveAndClose();
  const file = DriveApp.getFileById(doc.getId()); file.moveTo(folder); file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  const pdf = folder.createFile(file.getAs("application/pdf")).setName(d.title + ".pdf"); pdf.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return out({ url: doc.getUrl(), pdf: pdf.getUrl() });
}
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }`;
