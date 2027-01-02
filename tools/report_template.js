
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
const INFRACTIONS = ["Deployment dismissal", "Warning", "Strike", "Suspension", "Probation", "Termination", "Blacklist"];
const repModGet = async (env, mk) => { try { return JSON.parse((await env.USEC.get("reportMod:" + mk)) || "{}") || {}; } catch (e) { return {}; } };
const repModPut = (env, mk, m) => env.USEC.put("reportMod:" + mk, JSON.stringify(m));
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

// ---------- Discord activity: messages (Discord's message search) and time in voice (sampled every 5 minutes) ----------
const snowAt = (ms) => ((BigInt(Math.max(0, ms - 1420070400000))) << 22n).toString();
const sqlGet = (sql, k) => { try { const row = sql && sql.exec(`SELECT v FROM live WHERE k = ?`, k).toArray()[0]; return row ? JSON.parse(row.v) : null; } catch (e) { return null; } };
const sqlPut = (sql, k, v) => { try { sql && sql.exec(`INSERT OR REPLACE INTO live (k, v) VALUES (?, ?)`, k, JSON.stringify(v)); } catch (e) {} };
async function discordMsgCounts(env, sql, mk, uids, from, to) { // { uid: messages sent in the USEC server that month } — cached: an hour for this month, for good once a month is over
  const key = "dmsg:" + mk, c = sqlGet(sql, key) || { n: {}, at: 0 }, done = c.final || Date.now() - c.at < 3600000;
  const missing = uids.filter((u) => !(u in c.n));
  if (done && !missing.length) return c.n;
  const need = done ? missing : uids, out = { ...c.n }; let ok = 0, pending = false;
  for (let i = 0; i < need.length; i += 5) {
    await Promise.all(need.slice(i, i + 5).map(async (uid) => {
      const r = await discord(env, `/guilds/${GUILD_ID}/messages/search?author_id=${uid}&min_id=${snowAt(from)}&max_id=${snowAt(to)}&limit=1&include_nsfw=true`).catch(() => null);
      if (!r) return; if (r.status === 202) { pending = true; return; } if (!r.ok) return;
      const j = await r.json().catch(() => null); if (j && typeof j.total_results === "number") { out[uid] = j.total_results; ok++; }
    }));
  }
  if (ok) sqlPut(sql, key, { n: out, at: Date.now(), final: Date.now() > to + 3600000 && !pending });
  return out;
}
// Discord points: small next to deployments and shifts, unless Discord is all someone did that month
const discordPts = (p) => Math.min(40, (p.dMsgs || 0) / 2) + Math.min(40, (p.vcMin || 0) / 15);
// ---------- gathering the numbers ----------
const lc = (s) => String(s || "").trim().toLowerCase();
async function reportData(env, mk, sqlAnalytics, liveDeploys, range) { // range: { from, end, noDiscord } for a span other than a month (the year in review)
  const [from, end] = range ? [range.from, range.end] : mkRange(mk), now = Date.now(), to = Math.min(end, now), partial = now < end;
  const inR = (iso) => { const t = Date.parse(iso || ""); return t >= from && t < to; };
  const days = Math.max(1, Math.ceil((to - from) / 86400000)), monthDays = Math.round((end - from) / 86400000);
  const J = async (k, d) => { try { return JSON.parse((await env.USEC.get(k)) || "null") || d; } catch (e) { return d; } };
  const [roster, shifts, events, certs, awardsGiven, awards, leave, ann, logs, promos, apps, reqs, prio, records, audits, guests, clients, ledger, contracts] = await Promise.all([
    J("roster", []), hubGet(env, "shifts"), hubGet(env, "events"), hubGet(env, "certs"), hubGet(env, "awardsGiven"), hubGet(env, "awards"), hubGet(env, "leave"), hubGet(env, "announcements"),
    hubGet(env, "deployLogs"), J("promotions", []), Promise.resolve([]), J("requests", []), J("prioReqs", []), J("records", []), J("audit", []), J("guests", []), J("clients", []), J("ledger", null), J("contracts", null)]);
  const ledgerRows = ledger || SEED.ledger || [], deps = liveDeploys || [];
  // Mercenaries: everyone on the roster with a rank, except Advisors (they aren't mercenaries)
  const people = roster.filter((m) => isId(m.discordId) && m.rank && m.rank !== "Advisor").map((m) => ({
    uid: m.discordId, name: m.roblox || m.nick || m.discord || "Member", nick: m.nick || "", handle: m.discord || "", rank: m.rank, avatar: m.discordAvatar || "", joined: m.joined || "",
    names: [...new Set([m.roblox, m.nick, m.discord].map(lc).filter(Boolean))],
    shiftMin: 0, shifts: 0, perDay: new Array(monthDays).fill(0), deps: 0, depMin: 0, led: 0, supd: 0, tLogs: 0, tAssoc: 0, tIn: 0, tOut: 0, cLogs: 0, events: 0, certs: 0, awards: 0, promoted: "", siteDays: 0, visits: 0, views: 0, leaveDays: 0, changes: 0, requests: 0 }));
  const byUid = new Map(people.map((p) => [p.uid, p]));
  const byName = (n) => { const k = lc(n); return k ? people.find((p) => p.names.includes(k)) : null; };
  const T = { shiftMin: 0, shifts: 0, perDay: new Array(monthDays).fill(0), deps: 0, depMin: 0, depPeople: new Set(), depJoins: 0, depMoney: 0, mIn: 0, mOut: 0, entries: 0, biggest: null,
    arrests: 0, attacks: 0, deals: 0, dealValue: 0, cLogs: 0, submitted: 0, events: 0, rsvps: 0, certs: 0, awards: 0, promos: 0, demotions: 0, bountyReq: 0, intelReq: 0,
    prioReq: 0, prioDone: 0, records: 0, recordKinds: {}, changes: 0, changeKinds: {}, announcements: 0, leaveReq: 0, onLeave: 0, newGuests: 0, guestSignins: 0, views: 0, visits: 0, visitors: 0, memberVisitors: 0, guestVisitors: 0, prioMembers: 0, prioPaid: 0, openContracts: 0, dMsgs: 0, vcMin: 0, dKnown: false };
  // shifts (on-shift time: the shift clock, deployments start it too)
  for (const s of shifts) {
    const st = Date.parse(s.start), en = s.end ? Date.parse(s.end) : now - st <= 12 * 3600000 ? now : st; // a shift never ended and over 12 hours old was forgotten: it counts for nothing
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
      const m = Math.round((j.mins || 0) + (!j.left && d.status === "live" ? (now - Date.parse(j.at)) / 60000 : 0)); p.depMin += m;
      if (m >= 15 || (d.status === "live" && !j.left)) p.deps++; // joining for a minute doesn't count as a deployment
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
  // applications (received, accepted, denied) are confidential: not counted in reports
  // bounty, intel and Priority requests are left out of the reports
  T.prioMembers = clients.filter((c) => c.status !== "ended").length; T.prioPaid = clients.filter((c) => (c.months || []).includes(mk)).length;
  T.openContracts = (contracts || SEED.contracts || []).length;
  for (const r of records) { const t = Date.parse((r.date || "") + "T12:00:00Z"); if (t >= from && t < to) { T.records++; const k = r.action || "Other"; T.recordKinds[k] = (T.recordKinds[k] || 0) + 1;
    if (INFRACTIONS.includes(r.action)) { const p = byName(r.member); if (p) (p.infr = p.infr || []).push({ id: r.id, date: r.date, action: r.action, description: r.description || "", by: r.issuedBy || r.by || "" }); } } }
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
  // Discord: messages sent and time in voice channels
  if (!range || !range.noDiscord) { const uids = people.map((p) => p.uid), counts = await discordMsgCounts(env, sqlAnalytics, mk, uids, from, to).catch(() => ({})), vc = sqlGet(sqlAnalytics, "vcl:" + mk) || {};
    for (const p of people) { p.dMsgs = counts[p.uid] || 0; p.vcMin = vc[p.uid] || 0; T.dMsgs += p.dMsgs; T.vcMin += p.vcMin; }
    T.dKnown = Object.keys(counts).length > 0; }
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
const reportScore = (p) => { const main = p.shiftMin / 6 + p.deps * 15 + p.led * 20 + p.supd * 8 + (p.tLogs + p.cLogs) * 5 + p.tAssoc * 2 + p.siteDays, d = discordPts(p);
  return Math.round(main + (main >= 15 ? d * 0.5 : d)); }; // Discord counts half once they've done anything else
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
  const mod = await repModGet(env, mk); cur.people.forEach((p) => { const m = mod[p.uid] || {}; p.note = m.note || ""; p.noteBy = m.noteBy || ""; p.sent = m.sent || null; p.infr = p.infr || []; });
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
const C = { bg: hex("#FAFAF8"), ink: hex("#111111"), sub: hex("#5C5C5C"), faint: hex("#8C8C8A"), rule: hex("#E3E3E1"), bar: hex("#2B2B2E"), barLow: hex("#CFCFCC"), soft: hex("#EFEFEC"),
  active: hex("#15803D"), low: hex("#B45309"), inactive: hex("#B91C1C"), leave: hex("#1D4ED8") };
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
  card(x, y, w, h, r = 14, fill = C.bg, border = C.rule) { this.rrect(x, y, w, h, r, border); this.rrect(x + 1, y + 1, w - 2, h - 2, r - 1, fill); }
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
const ord = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
const reportNo = (mk) => "AR-" + mk.slice(2, 4) + mk.slice(5, 7);
const period = (R) => { const [y, m] = R.mk.split("-").map(Number), mon = MON[m - 1]; return R.partial ? mon + " 1–" + nyDay(R.to - 1) + ", " + y + " (month in progress)" : mon + " 1–" + R.monthDays + ", " + y; };
function docHeader(g, R, kind) {
  g.image(g.asset("logo"), 40, 38, 42, 42);
  g.text("UNITED SECURITY", 96, 62, "k22", C.ink); g.text("Oceanpoint Roleplay · usec-orp.com", 97, 80, "r13", C.sub);
  g.text(kind, g.w - 40, 54, "k12", C.sub, { align: "right" }); g.text("No. " + reportNo(R.mk), g.w - 40, 76, "s15", C.ink, { align: "right" });
  g.text("Period: " + period(R), g.w - 40, 95, "r13", C.sub, { align: "right" });
  g.rect(40, 114, g.w - 80, 2, C.ink);
  return 114;
}
function figures(g, y, items) { // a row of key numbers, no boxes: label, value, small line under it
  const n = items.length, w = (g.w - 80) / n;
  items.forEach(([label, value, note, col], i) => { const x = 40 + i * w + (i ? 20 : 0);
    if (i) g.rect(40 + i * w, y + 6, 1, 82, C.rule);
    g.text(label, x, y + 22, "m13", C.sub, { max: w - 30 }); g.text(value, x, y + 62, "b34", col || C.ink, { max: w - 30 }); if (note) g.text(note, x, y + 86, "r13", C.faint, { max: w - 30 }); });
  g.rect(40, y + 106, g.w - 80, 1, C.rule);
  return y + 140;
}
function ledger(g, x, y, w, title, rows) { // a printed-statement list: label on the left, figure on the right
  g.text(title, x, y + 16, "s15", C.ink); g.rect(x, y + 28, w, 1, C.ink); y += 28;
  for (const [label, value, col] of rows) { g.text(label, x, y + 23, "r15", C.sub, { max: w - 150 }); g.text(value, x + w, y + 23, "s15", col || C.ink, { align: "right", max: 200 }); y += 34; g.rect(x, y, w, 1, C.rule); }
  return y;
}
function pair(g, y, left, right) { const w = (g.w - 80 - 48) / 2; const a = ledger(g, 40, y, w, ...left), b = right ? ledger(g, 40 + w + 48, y, w, ...right) : y; return Math.max(a, b) + 44; }
function bars(g, y, perDay, title, monthDays, mk, h = 150) { // minutes per day
  g.text(title, 40, y + 16, "s15", C.ink); g.rect(40, y + 28, g.w - 80, 1, C.ink);
  const max = Math.max(...perDay, 0), maxI = perDay.indexOf(max);
  if (max > 0) g.text("Busiest day: " + MON[Number(mk.slice(5, 7)) - 1] + " " + (maxI + 1) + ", " + fmtH(max), g.w - 40, y + 16, "r13", C.sub, { align: "right" });
  const top = Math.max(60, Math.ceil(max / 60) * 60), px = 76, pw = g.w - 40 - px, py = y + 50, ph = h;
  [0, 0.5, 1].forEach((k) => { const yy = py + ph - ph * k; g.rect(px, Math.round(yy), pw, 1, k ? C.soft : C.rule); g.text(fmtH(top * k).replace(/ 0m$/, ""), px - 8, yy + 4, "r11", C.faint, { align: "right" }); });
  const slot = pw / monthDays, bw = Math.max(3, Math.min(14, slot * 0.55));
  perDay.forEach((v, i) => { const bx = px + i * slot + (slot - bw) / 2; if (v > 0) { const bh = Math.max(2, (v / top) * ph); g.rect(bx, py + ph - bh, bw, bh, i === maxI ? C.ink : C.bar); }
    if (i === 0 || (i + 1) % 5 === 0) g.text(String(i + 1), bx + bw / 2, py + ph + 18, "r11", C.faint, { align: "center" }); });
  return py + ph + 50;
}
function docFooter(g, y, R, link) {
  g.rect(40, y, g.w - 80, 1, C.ink);
  g.text("Issued by " + (R.signer || "United Security Command"), 40, y + 26, "s13", C.ink);
  g.text("Figures are taken from the USEC website's records (shift clock, deployments, bank ledger, civ-ops logs, audit log). New York time.", 40, y + 46, "r11", C.faint, { max: g.w - 300 });
  if (link) g.text(link, g.w - 40, y + 26, "r13", C.sub, { align: "right" });
  return y + 70;
}
const standCol = (k) => C[k] || C.ink;
function usecSummary(R) {
  const T = R.T, mon = mkName(R.mk).split(" ")[0], s = [];
  s.push((R.partial ? "So far in " + mon + ", " : "In " + mon + ", ") + "USEC logged " + fmtH(T.shiftMin) + " on shift across " + plural(T.shifts, "shift") + (T.deps ? " and ran " + plural(T.deps, "deployment") + ", " + fmtH(T.depMin) + " in total." : ". No deployments were run."));
  if (T.entries || T.mIn || T.mOut) s.push("The bank took in " + fmtMoney(T.mIn) + " and paid out " + fmtMoney(T.mOut) + ", leaving a balance of " + fmtMoney(R.balance) + ".");
  if (T.cLogs) s.push(plural(T.cLogs, "civ-ops log") + " " + (T.cLogs === 1 ? "was" : "were") + " filed (" + [T.arrests && plural(T.arrests, "arrest"), T.attacks && plural(T.attacks, "attack"), T.deals && plural(T.deals, "deal")].filter(Boolean).join(", ") + ").");
  s.push(T.active + " of " + R.people.length + " mercenaries " + (R.partial ? "have met" : "met") + " the activity minimum.");
  return s.join(" ");
}
function drawUsec(g, R, link) {
  const T = R.T, P = R.prevT, cfg = R.cfg, prevMon = mkName(mkShift(R.mk, -1)).split(" ")[0].slice(0, 3);
  let y = docHeader(g, R, "ACTIVITY REPORT");
  g.text(mkName(R.mk), 40, y + 72, "b52", C.ink);
  y = g.para(usecSummary(R), 40, y + 112, "r15", C.ink, 780, 24) + 18;
  y = figures(g, y, [["Time on shift", fmtH(T.shiftMin), prevMon + ": " + fmtH(P.shiftMin)], ["Deployments", fmtN(T.deps), prevMon + ": " + fmtN(P.deps)],
    ["Net income", fmtMoney(T.mIn - T.mOut), prevMon + ": " + fmtMoney(P.mIn - P.mOut)], ["Met the minimum", T.active + " of " + R.people.length, prevMon + ": " + R.prevActive]]);
  y = pair(g, y, ["Operations", [["Deployments hosted", fmtN(T.deps)], ["Time deployed", fmtH(T.depMin)], ["Average turnout", T.deps ? (T.depJoins / T.deps).toFixed(1) + " people" : "—"], ["Shifts logged", fmtN(T.shifts)], ["Average shift", T.shifts ? fmtH(T.shiftMin / T.shifts) : "—"], ["Arrests logged", fmtN(T.arrests)], ["Attacks logged", fmtN(T.attacks)], ["Deals logged", fmtN(T.deals)], ["Logs submitted to Civ Ops", T.cLogs ? T.submitted + " of " + T.cLogs : "—"]]],
    ["Treasury", [["Money in", fmtMoney(T.mIn)], ["Money out", fmtMoney(T.mOut)], ["Net", fmtMoney(T.mIn - T.mOut)], ["Bank balance", fmtMoney(R.balance)], ["Bank entries", fmtN(T.entries)], ["Largest entry", T.biggest ? fmtMoney(Math.abs(T.biggest.amt)) : "—"], ["Logged during deployments", fmtMoney(T.depMoney)], ["Civ-ops deal value", fmtMoney(T.dealValue)], ["Priority members paid", T.prioPaid + " of " + T.prioMembers]]]);
  y = pair(g, y, ["People", [["Mercenaries", fmtN(R.people.length)], ["Met the minimum", fmtN(T.active)], ["Below the minimum", fmtN(T.low + T.inactive)], ["On leave", fmtN(T.leaveN)], ["Promotions", fmtN(T.promos)], ["Records logged", fmtN(T.records)]]],
    ["Website and Discord", [["Discord messages", T.dKnown ? fmtN(T.dMsgs) : "—"], ["Time in voice channels", fmtH(T.vcMin)], ["Page views", fmtN(T.views)], ["Visits", fmtN(T.visits)], ["Members who visited", fmtN(T.memberVisitors)], ["Guests who visited", fmtN(T.guestVisitors)], ["New guest sign-ins", fmtN(T.newGuests)], ["Changes made on the site", fmtN(T.changes)], ["Announcements posted", fmtN(T.announcements)], ["Leave requests", fmtN(T.leaveReq)]]]);
  y = bars(g, y, T.perDay.slice(0, R.days), "Time on shift by day", R.monthDays, R.mk);
  // the whole roster
  g.text("Members", 40, y + 16, "s15", C.ink); g.text("Ordered by activity score", g.w - 40, y + 16, "r13", C.sub, { align: "right" }); g.rect(40, y + 28, g.w - 80, 1, C.ink); y += 28;
  const cols = [["", 40], ["Name", 70], ["Rank", 300], ["On shift", 520, "right"], ["Shifts", 590, "right"], ["Deploys", 670, "right"], ["Logs", 740, "right"], ["Site days", 830, "right"], ["Standing", 960, "right"]];
  cols.forEach(([l, x, a]) => g.text(l, x, y + 22, "m13", C.sub, { align: a })); y += 32; g.rect(40, y, g.w - 80, 1, C.rule);
  for (const p of R.people) { const v = [String(p.place), p.name, p.rank, fmtH(p.shiftMin), fmtN(p.shifts), fmtN(p.deps), fmtN(p.tLogs + p.cLogs), fmtN(p.siteDays), p.standing.label];
    v.forEach((t, i) => { const [, x, a] = cols[i]; g.text(t, x, y + 22, i === 1 ? "s13" : "r13", i === 8 ? standCol(p.standing.key) : i === 0 || i === 2 ? C.sub : C.ink, { align: a, max: i === 1 ? 220 : i === 2 ? 190 : 120 }); });
    y += 32; g.rect(40, y, g.w - 80, 1, C.rule); }
  g.text("Minimum: " + cfg.minHours + "h on shift or " + plural(cfg.minDeps, "deployment") + " in the month. Approved leave is noted.", 40, y + 24, "r13", C.faint); y += 64;
  const hl = String(cfg.highlights || "").split("\n").filter(Boolean);
  if (hl.length) { g.text("Notes from Command", 40, y + 16, "s15", C.ink); g.rect(40, y + 28, g.w - 80, 1, C.ink); y += 56;
    hl.forEach((l, i) => { g.text((i + 1) + ".", 40, y, "s15", C.ink); y = g.para(l, 66, y, "r15", C.ink, g.w - 120, 23) + 8; }); y += 22; }
  return docFooter(g, y, R, link);
}
function drawMerc(g, R, p, avatar, link) {
  const cfg = R.cfg, mon = mkName(R.mk).split(" ")[0], prevMon = mkName(mkShift(R.mk, -1)).split(" ")[0].slice(0, 3);
  let y = docHeader(g, R, "ACTIVITY STATEMENT");
  let nx = 40; if (avatar) { g.image(avatar, 40, y + 30, 64, 64, true); nx = 122; }
  g.text(p.name, nx, y + 70, "b34", C.ink, { max: 600 });
  const ri = g.asset("rank_" + ({ "Private First Class": "pfc" }[p.rank] || lc(p.rank).replace(/\s+/g, ""))); let rx = nx + 1;
  if (ri) { const w = (ri.w / ri.h) * 18; g.image(ri, rx, y + 80, w, 18); rx += w + 8; } g.text(p.rank, rx, y + 95, "r15", C.sub);
  y += 146;
  const st = p.standing.key, met = st === "active";
  const sent = [(R.partial ? "So far in " + mon + ", you have" : "In " + mon + " you") + " spent " + fmtH(p.shiftMin) + " on shift across " + plural(p.shifts, "shift") + (p.deps ? " and joined " + plural(p.deps, "deployment") + "." : " and didn't join a deployment."),
    met ? (R.partial ? "You've met" : "You met") + " the monthly minimum (" + cfg.minHours + "h on shift or " + plural(cfg.minDeps, "deployment") + ")." : st === "leave" ? "You were on approved leave for " + plural(p.leaveDays, "day") + "." : "That's below the monthly minimum of " + cfg.minHours + "h on shift or " + plural(cfg.minDeps, "deployment") + ".",
    p.score ? "You placed " + ord(p.place) + " of " + R.people.length + " on the activity score." : ""].filter(Boolean).join(" ");
  y = g.para(sent, 40, y, "r15", C.ink, 780, 24) + 18;
  y = figures(g, y, [["Time on shift", fmtH(p.shiftMin), prevMon + ": " + fmtH(p.prev.shiftMin)], ["Deployments", fmtN(p.deps), prevMon + ": " + fmtN(p.prev.deps)], ["Activity score", fmtN(p.score), ord(p.place) + " of " + R.people.length], ["Standing", p.standing.label, met ? "Minimum met" : "Minimum not met", standCol(st)]]);
  y = pair(g, y, ["Time and deployments", [["Shifts", fmtN(p.shifts)], ["Average shift", p.shifts ? fmtH(p.shiftMin / p.shifts) : "—"], ["Deployments joined", fmtN(p.deps)], ["Time deployed", fmtH(p.depMin)], ["Deployments led", fmtN(p.led)], ["Deployments supervised", fmtN(p.supd)], ["Approved leave", plural(p.leaveDays, "day")]]],
    ["Logs and record", [["Bank entries logged", fmtN(p.tLogs)], ["Named on other entries", fmtN(p.tAssoc)], ["Civ-ops logs", fmtN(p.cLogs)], ["Promotion", p.promoted || "None"], ["Days on the site", fmtN(p.siteDays)], ["Discord messages", R.T.dKnown ? fmtN(p.dMsgs) : "—"], ["Time in voice channels", fmtH(p.vcMin)]]]);
  y = bars(g, y, p.perDay.slice(0, R.days), "Your time on shift by day", R.monthDays, R.mk, 120);
  if (p.infr && p.infr.length) {
    g.text("Infractions this month", 40, y + 16, "s15", C.ink); g.rect(40, y + 28, g.w - 80, 1, C.ink); y += 28;
    for (const x of p.infr) { const d = x.date ? MON[Number(x.date.slice(5, 7)) - 1] + " " + Number(x.date.slice(8, 10)) : "";
      g.text(d, 40, y + 23, "r15", C.sub); g.text(x.action, 120, y + 23, "s15", C.inactive); const ny = g.para(x.description, 260, y + 23, "r15", C.ink, g.w - 300, 22); y = Math.max(y + 34, ny - 10); g.rect(40, y, g.w - 80, 1, C.rule); }
    y += 40;
  }
  const notes = [p.note, cfg.note].filter(Boolean);
  if (notes.length) { g.text("Note from Command", 40, y + 16, "s15", C.ink); if (p.note && p.noteBy) g.text(p.noteBy, g.w - 40, y + 16, "r13", C.sub, { align: "right" }); g.rect(40, y + 28, g.w - 80, 1, C.ink); y += 58;
    for (const n of notes) y = g.para(n, 40, y, "r15", C.ink, g.w - 80, 23) + 12; y += 12; }
  return docFooter(g, y, R, link);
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
    plural(T.cLogs, "civ-ops log") + " · " + plural(T.promos, "promotion"), T.active + " of " + R.people.length + " mercenaries active"];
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
    TXT("### " + (test ? "[Test] " : "") + "Activity report, " + mkName(R.mk) + (R.partial ? " (month in progress)" : "") + "\n" + usecSummary(R) + (cfg.ping && !test ? "\n<@&" + MERCENARY_ROLE + ">" : "")),
    { type: 12, items: [{ media: { url: "attachment://usec-report.png" } }] }, { type: 13, file: { url: "attachment://usec-report.pdf" } },
    TXT("-# Report " + reportNo(R.mk) + ". Each mercenary can see their own statement on the Activity page. Questions go to Command."), { type: 1, components: btns }] }] };
}
function mercPayload(R, p, f, test) {
  return { flags: 1 << 15, allowed_mentions: { parse: [] }, components: [{ type: 17, accent_color: { active: 0x4ADE80, low: 0xFBBF24, inactive: 0xF87171, leave: 0x60A5FA }[p.standing.key], components: [
    TXT("### " + (test ? "[Test] " : "") + "Your activity statement, " + mkName(R.mk) + (R.partial ? " (month in progress)" : "") + "\nStanding: **" + p.standing.label + "**. " + fmtH(p.shiftMin) + " on shift, " + plural(p.deps, "deployment") + ", " + ord(p.place) + " of " + R.people.length + " on the activity score."),
    { type: 12, items: [{ media: { url: "attachment://my-report.png" } }] },
    TXT("-# If you'll be away, request leave on the site beforehand."), { type: 1, components: [{ type: 2, style: 5, label: "Full USEC report", url: SITE_URL + "/r/" + f.id }, { type: 2, style: 5, label: "Open on the site", url: SITE_URL + "/activity" }] }] }] };
}
async function googleDoc(env, cfg, R, f) { // the Apps Script on the admin's Google account makes a Doc (and a PDF of it) and gives back links
  if (!cfg.gdocUrl) return null;
  try {
    const T = R.T, b64 = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
    const sections = [["Summary", [usecSummary(R)]], ["Operations", [fmtH(T.depMin) + " deployed across " + plural(T.deps, "deployment"), plural(T.cLogs, "civ-ops log") + ": " + T.arrests + " arrests, " + T.attacks + " attacks, " + T.deals + " deals (" + fmtMoney(T.dealValue) + ")"]],
      ["Treasury", ["Money in: " + fmtMoney(T.mIn), "Money out: " + fmtMoney(T.mOut), "Bank balance: " + fmtMoney(R.balance), plural(T.entries, "bank entry", "bank entries")]],
      ["People", [R.people.length + " mercenaries: " + T.active + " active, " + T.low + " low, " + T.inactive + " inactive", plural(T.promos, "promotion")]],
      ["Website and Discord", [fmtN(T.dMsgs) + " Discord messages, " + fmtH(T.vcMin) + " in voice channels", fmtN(T.views) + " page views, " + fmtN(T.visits) + " visits", plural(T.changes, "site change"), plural(T.newGuests, "new guest")]],
      ["Highlights", String(R.cfg.highlights || "").split("\n").filter(Boolean)]].filter((s) => s[1].length);
    const table = [["#", "Name", "Rank", "On shift", "Deployments", "Logs", "Score", "Standing"], ...R.people.map((p) => [String(p.place), p.name, p.rank, fmtH(p.shiftMin), String(p.deps), String(p.tLogs + p.cLogs), String(p.score), p.standing.label])];
    const r = await fetch(cfg.gdocUrl, { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify({ key: cfg.gdocKey, title: "USEC Activity Report · " + mkName(R.mk) + (R.partial ? " (so far)" : ""), sections, table, png: b64(f.png), pw: (f.png[16] << 24) | (f.png[17] << 16) | (f.png[18] << 8) | f.png[19], ph: (f.png[20] << 24) | (f.png[21] << 16) | (f.png[22] << 8) | f.png[23], link: SITE_URL + "/r/" + f.id }) });
    const j = await r.json().catch(() => ({})); return j && /^https:\/\/docs\.google\.com\//.test(j.url || "") ? { url: j.url, pdf: /^https:\/\/drive\.google\.com\//.test(j.pdf || "") ? j.pdf : "" } : { error: j.error || "Google said no (" + r.status + ")" };
  } catch (e) { return { error: "Couldn't reach the Google script." }; }
}
// The job, run by the Durable Object. op: preview (PNG back), stats (JSON), send (to a channel / me / everyone), step (more DMs)
async function reportJob(env, sql, deploys, b) {
  const mk = /^\d{4}-\d{2}$/.test(b.month || "") ? b.month : mkOf(Date.now());
  const signer = b.by ? b.by + (b.rank ? ", " + b.rank : "") : "";
  if (b.op === "preview") {
    const R = await reportBuild(env, mk, sql, deploys); R.signer = signer;
    if (b.who && b.who !== "usec") { const p = R.people.find((x) => x.uid === String(b.who)); if (!p) return new Response("Not found", { status: 404 }); const g = await renderPic((g) => drawMerc(g, R, p, null, "usec-orp.com")); return new Response(await picPng(g), { headers: { "Content-Type": "image/png" } }); }
    return new Response(await picPng(await renderPic((g) => drawUsec(g, R, "usec-orp.com"))), { headers: { "Content-Type": "image/png" } });
  }
  if (b.op === "vclog") return Response.json(await vcLogScan(env, sql));
  if (b.op === "year") { // cached 15 minutes: it makes ~40 Discord calls
    const y = Number(b.year) || 2026, k = "year:" + y, c = sqlGet(sql, k);
    if (c && !b.fresh && Date.now() - c.at < 900000) return new Response(c.text);
    const text = yearText(await yearStats(env, sql, deploys, y)); sqlPut(sql, k, { text, at: Date.now() }); return new Response(text);
  }
  if (b.op === "stats") {
    const R = await reportBuild(env, mk, sql, deploys);
    return Response.json({ month: mk, label: mkName(mk), partial: R.partial, T: R.T, people: R.people.map((p) => ({ uid: p.uid, name: p.name, rank: p.rank, avatar: p.avatar, score: p.score, place: p.place, standing: p.standing, shiftMin: p.shiftMin, shifts: p.shifts, deps: p.deps, depMin: p.depMin, led: p.led, supd: p.supd, tLogs: p.tLogs, tAssoc: p.tAssoc, cLogs: p.cLogs, siteDays: p.siteDays, visits: p.visits, dMsgs: p.dMsgs, vcMin: p.vcMin, leaveDays: p.leaveDays, prevScore: p.prev.score, note: p.note, infr: p.infr, sent: p.sent })) });
  }
  if (b.op === "send") { // b.to: "me" (a test DM to whoever pressed it), "test-channel", or "all" (the real thing)
    const R = await reportBuild(env, mk, sql, deploys), cfg = R.cfg, test = b.to !== "all"; R.signer = signer;
    const f = await reportFiles(env, R, { allPages: b.to === "all" || b.to === "test-channel" });
    await env.USEC.put("reportFile:" + f.id + ".png", f.png, { expirationTtl: 400 * 86400 }); await env.USEC.put("reportFile:" + f.id + ".pdf", f.pdf, { expirationTtl: 400 * 86400 });
    const doc = !test || b.doc ? await googleDoc(env, cfg, R, f) : null;
    await env.USEC.put("reportPub:" + f.id, JSON.stringify({ id: f.id, mk, label: mkName(mk), partial: R.partial, at: new Date().toISOString(), T: R.T, prevT: R.prevT, balance: R.balance, highlights: cfg.highlights, doc: doc && doc.url ? doc.url : "", docPdf: doc && doc.pdf ? doc.pdf : "", test,
      people: R.people.map((p) => ({ name: p.name, rank: p.rank, score: p.score, place: p.place, standing: p.standing.label, shiftMin: p.shiftMin, deps: p.deps, logs: p.tLogs + p.cLogs })) }), { expirationTtl: 400 * 86400 });
    const files = [["usec-report.png", f.png, "image/png"], ["usec-report.pdf", f.pdf, "application/pdf"]];
    const run = { id: f.id, mk, to: b.to, by: b.by || "", signer, at: new Date().toISOString(), posted: [], errors: [], queue: [], dmDone: 0, dmTotal: 0, doc: doc && doc.url ? doc.url : "", docError: doc && doc.error ? doc.error : "", partial: R.partial };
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
      // DMs are sent one by one from Manage → Monthly reports
    }
    await env.USEC.put("reportRun:" + f.id, JSON.stringify(run), { expirationTtl: 400 * 86400 });
    const hist = JSON.parse((await env.USEC.get("reportRuns")) || "[]"); hist.unshift({ id: f.id, mk, to: b.to, by: run.by, at: run.at, partial: R.partial }); await env.USEC.put("reportRuns", JSON.stringify(hist.slice(0, 40)));
    if (run.queue.length) { await env.USEC.put("reportQueue", f.id); await reportStep(env, sql, deploys, f.id, R); }
    return Response.json({ ok: true, run: JSON.parse((await env.USEC.get("reportRun:" + f.id)) || "null") || run });
  }
  if (b.op === "dm") { // send one mercenary their statement
    const R = await reportBuild(env, mk, sql, deploys); R.signer = signer;
    const p = R.people.find((x) => x.uid === String(b.uid)); if (!p) return Response.json({ error: "They aren't on the roster." }, { status: 404 });
    const runs = JSON.parse((await env.USEC.get("reportRuns")) || "[]"), last = runs.find((x) => x.mk === mk && x.to === "all"), f = { id: last ? last.id : "" };
    const av = await fetchAvatar(p.avatar), g = await renderPic((x) => drawMerc(x, R, p, av, f.id ? "usec-orp.com/r/" + f.id : "usec-orp.com"));
    const ch = await dmChannel(env, p.uid); if (!ch) return Response.json({ error: p.name + " has DMs from the server turned off." }, { status: 400 });
    const r = await sendFiles(env, ch, mercPayload(R, p, f, false), [["my-report.png", await picPng(g), "image/png"]]);
    if (r.error) return Response.json({ error: r.error }, { status: 502 });
    const mod = await repModGet(env, mk); mod[p.uid] = { ...(mod[p.uid] || {}), sent: { at: new Date().toISOString(), by: b.by || "" } }; await repModPut(env, mk, mod);
    return Response.json({ ok: true, sent: mod[p.uid].sent });
  }
  if (b.op === "mine" || b.op === "mine-info") { // a mercenary's own statement, for their Activity page
    const R = await reportBuild(env, mk, sql, deploys); const p = R.people.find((x) => x.uid === String(b.uid));
    if (!p) return b.op === "mine" ? new Response("Not found", { status: 404 }) : Response.json({ none: true });
    if (b.op === "mine-info") return Response.json({ month: mk, label: mkName(mk), partial: R.partial, standing: p.standing, score: p.score, place: p.place, of: R.people.length, shiftMin: p.shiftMin, deps: p.deps, note: p.note, noteBy: p.noteBy, commandNote: R.cfg.note || "", infr: p.infr });
    const g = await renderPic((x) => drawMerc(x, R, p, null, "usec-orp.com")); return new Response(await picPng(g), { headers: { "Content-Type": "image/png" } });
  }
  if (b.op === "step") { const id = await env.USEC.get("reportQueue"); if (!id) return Response.json({ idle: true }); await reportStep(env, sql, deploys, id); return Response.json({ ok: true }); }
  return Response.json({ error: "Unknown" }, { status: 400 });
}
async function reportStep(env, sql, deploys, id, R) { // sends the next few DMs (Workers can only make ~45 requests at once)
  const run = JSON.parse((await env.USEC.get("reportRun:" + id)) || "null"); if (!run || !run.queue.length) { await env.USEC.delete("reportQueue"); return; }
  if (!R) { R = await reportBuild(env, run.mk, sql, deploys); R.signer = run.signer || ""; } const f = { id };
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
    TXT("**" + mkName(last) + " activity report**\n" + mkName(last).split(" ")[0] + " has ended. The report is ready to check from Manage → Monthly reports: post it to <#" + (cfg.channel || REPORT_CHANNEL) + ">, add notes or infractions, and send each mercenary their statement."),
    { type: 1, components: [{ type: 2, style: 5, label: "Open Monthly reports", url: SITE_URL + "/manage/reports" }] }] }] }).catch(() => {});
}
// /r/<id>: the report as a page anyone with the link can open (for Civilian Operations inspectors, too)
function reportPage(d) {
  const e = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const T = d.T, row = (l, v) => "<div class=t><span>" + e(l) + "</span><b>" + e(v) + "</b></div>";
  const people = (d.people || []).map((p) => "<tr><td>" + p.place + "</td><td>" + e(p.name) + "</td><td>" + e(p.rank) + "</td><td>" + e(fmtH(p.shiftMin)) + "</td><td>" + p.deps + "</td><td>" + p.logs + "</td><td>" + p.score + "</td><td>" + e(p.standing) + "</td></tr>").join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>United Security · ${e(d.label)} report</title><meta name="robots" content="noindex">
<style>body{margin:0;background:#FAFAF8;color:#111;font:15px/1.5 Inter,system-ui,sans-serif}main{max-width:1000px;margin:0 auto;padding:32px 20px 60px}h1{font-size:28px;margin:0}h2{font-size:16px;margin:36px 0 10px;padding-bottom:8px;border-bottom:1px solid #111}p{color:#5C5C5C}
.acts{display:flex;gap:10px;flex-wrap:wrap;margin:18px 0}.acts a{color:#fff;background:#111;border-radius:999px;padding:10px 18px;text-decoration:none;font-weight:600}.acts a.g{background:#ECECEB;color:#111}
img{width:100%;border:1px solid #E3E3E1}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:0 40px}.t{border-top:1px solid #E3E3E1;padding:10px 0;display:flex;justify-content:space-between;gap:12px}.t span{color:#5C5C5C}.t b{font-weight:600}
table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:left;padding:9px 8px;border-bottom:1px solid #E3E3E1}th{color:#5C5C5C;font-weight:500}.wrap{overflow-x:auto}@media print{.acts{display:none}body{background:#fff}}</style></head>
<body><main><h1>United Security activity report, ${e(d.label)}${d.partial ? " (month in progress)" : ""}</h1><p>Issued ${e(shortDate(Date.parse(d.at)))}. Figures are taken from the USEC website's records.</p>
<div class=acts><a href="/r/${e(d.id)}.pdf">Download PDF</a><a class=g href="/r/${e(d.id)}.png">Download image</a>${d.doc ? `<a class=g href="${e(d.doc)}" rel="noopener">Google Doc</a>` : ""}</div>
<img src="/r/${e(d.id)}.png" alt="The ${e(d.label)} report">
<h2>Figures</h2><div class=grid>${[["Time on shift", fmtH(T.shiftMin)], ["Shifts", fmtN(T.shifts)], ["Deployments", fmtN(T.deps)], ["Deployment time", fmtH(T.depMin)], ["Civ-ops logs", fmtN(T.cLogs)], ["Arrests", fmtN(T.arrests)], ["Attacks", fmtN(T.attacks)], ["Deals", fmtN(T.deals)], ["Money in", fmtMoney(T.mIn)], ["Money out", fmtMoney(T.mOut)], ["Net", fmtMoney(T.mIn - T.mOut)], ["Bank balance", fmtMoney(d.balance)], ["Bank entries", fmtN(T.entries)], ["Promotions", fmtN(T.promos)], ["Discord messages", fmtN(T.dMsgs)], ["Time in voice", fmtH(T.vcMin)], ["Page views", fmtN(T.views)], ["Visits", fmtN(T.visits)], ["Site changes", fmtN(T.changes)], ["Active members", T.active + " of " + (d.people || []).length]].map(([l, v]) => row(l, v)).join("")}</div>
${d.highlights ? "<h2>Notes from Command</h2><ol>" + String(d.highlights).split("\n").map((l) => "<li>" + e(l) + "</li>").join("") + "</ol>" : ""}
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

// ---------- the year in review: one year of the site and the Discord server, as text to post ----------
async function yearStats(env, sql, deploys, year) {
  const from = nyMidnight(year, 1), end = nyMidnight(year + 1, 1), now = Date.now(), to = Math.min(end, now);
  const R = await reportData(env, year + "-12", sql, deploys, { from, end, noDiscord: true });
  const T = R.T, people = R.people, J = async (k, d) => { try { return JSON.parse((await env.USEC.get(k)) || "null") || d; } catch (e) { return d; } };
  const inY = (iso) => { const t = Date.parse(iso || ""); return t >= from && t < to; };
  const roster = await J("roster", []), clients = await J("clients", []), records = await J("records", []);
  const mercs = roster.filter((m) => m.rank && m.rank !== "Advisor");
  const ranks = {}; for (const m of mercs) ranks[m.rank] = (ranks[m.rank] || 0) + 1;
  const yDeps = (deploys || []).filter((d) => inY(d.startedAt));
  const depLen = (d) => Math.max(0, ((d.endedAt ? Date.parse(d.endedAt) : now) - Date.parse(d.startedAt)) / 60000);
  const longest = yDeps.reduce((a, d) => (!a || depLen(d) > depLen(a) ? d : a), null), biggest = yDeps.reduce((a, d) => (!a || Object.keys(d.joined || {}).length > Object.keys(a.joined || {}).length ? d : a), null);
  const top = (k, n = 3) => people.filter((p) => p[k] > 0).sort((a, b) => b[k] - a[k]).slice(0, n).map((p) => ({ name: p.name, v: p[k] }));
  people.forEach((p) => (p.logsAll = p.tLogs + p.cLogs, p.vcY = 0)); let vcAll = 0;
  for (let m = 1; m <= 12; m++) { const v = sqlGet(sql, "vcl:" + year + "-" + String(m).padStart(2, "0")) || {}; for (const [uid, min] of Object.entries(v)) { vcAll += min; const p = people.find((x) => x.uid === uid); if (p) p.vcY += min; } }
  const out = { year, partial: now < end, asOf: new Date(to).toISOString(),
    site: { mercenariesNow: mercs.length, ranks, newMercenaries: mercs.filter((m) => inY(m.joined)).length,
      shifts: T.shifts, shiftHours: Math.round(T.shiftMin / 60), deployments: T.deps, deploymentHours: Math.round(T.depMin / 60), deploymentJoins: T.depJoins, peopleDeployed: T.depPeople,
      longestDeployment: longest ? { hours: Math.round(depLen(longest) / 6) / 10, date: longest.startedAt.slice(0, 10) } : null,
      biggestDeployment: biggest ? { people: Object.keys(biggest.joined || {}).length, date: biggest.startedAt.slice(0, 10) } : null,
      moneyIn: T.mIn, moneyOut: T.mOut, net: T.mIn - T.mOut, bankEntries: T.entries, biggestEntry: T.biggest, balance: await bankBalance(env).catch(() => 0), deploymentMoney: T.depMoney,
      civOpsLogs: T.cLogs, arrests: T.arrests, attacks: T.attacks, deals: T.deals, dealValue: T.dealValue, submittedToCivOps: T.submitted,
      promotions: T.promos, demotions: T.demotions, records: T.records, recordKinds: T.recordKinds, allRecords: records.length,
      announcements: T.announcements, leaveRequests: T.leaveReq, siteChanges: T.changes, changeKinds: T.changeKinds, newGuests: T.newGuests,
      pageViews: T.views, visits: T.visits, visitors: T.visitors, memberVisitors: T.memberVisitors, guestVisitors: T.guestVisitors,
      priorityMembersNow: clients.filter((c) => c.status !== "ended").length, priorityMembersEver: clients.length, openContracts: T.openContracts,
      topShift: top("shiftMin").map((x) => ({ name: x.name, hours: Math.round(x.v / 60) })), topDeps: top("deps"), topLed: top("led"), topLogs: top("logsAll"), voiceHours: Math.round(vcAll / 60), topVoice: top("vcY").map((x) => ({ name: x.name, hours: Math.round(x.v / 60) })), voiceLog: vcLogStatus(sql) },
    discord: {} };
  // Discord: the server, its members, messages sent this year, and what its audit log still holds (Discord keeps about 45 days)
  const D = out.discord, get = async (path) => { const r = await discord(env, path).catch(() => null); if (!r) return { status: 0 }; const j = await r.json().catch(() => null); return { status: r.status, j }; };
  D.serverCreated = new Date(Number(BigInt(GUILD_ID) >> 22n) + 1420070400000).toISOString().slice(0, 10);
  const g = await get(`/guilds/${GUILD_ID}?with_counts=true`); if (g.j) { D.members = g.j.approximate_member_count; D.online = g.j.approximate_presence_count; D.roles = (g.j.roles || []).length; D.boosts = g.j.premium_subscription_count || 0; D.emojis = (g.j.emojis || []).length; }
  const ch = await get(`/guilds/${GUILD_ID}/channels`); if (Array.isArray(ch.j)) { D.textChannels = ch.j.filter((c) => c.type === 0 || c.type === 5).length; D.voiceChannels = ch.j.filter((c) => c.type === 2 || c.type === 13).length; D.forums = ch.j.filter((c) => c.type === 15).length; }
  let after = "0", joined = 0, all = 0, bots = 0; for (let i = 0; i < 5; i++) { const r = await get(`/guilds/${GUILD_ID}/members?limit=1000&after=${after}`); if (!Array.isArray(r.j) || !r.j.length) break;
    for (const m of r.j) { all++; if (m.user && m.user.bot) bots++; else if (inY(m.joined_at)) joined++; } after = r.j[r.j.length - 1].user.id; if (r.j.length < 1000) break; }
  if (all) { D.humans = all - bots; D.bots = bots; D.joinedThisYear = joined; }
  const search = async (q) => { for (let i = 0; i < 3; i++) { const r = await get(`/guilds/${GUILD_ID}/messages/search?min_id=${snowAt(from)}&max_id=${snowAt(to)}&limit=1&include_nsfw=true${q}`);
    if (r.status === 202) { await new Promise((s) => setTimeout(s, 3000)); continue; } return r.j && typeof r.j.total_results === "number" ? r.j.total_results : r.status === 403 ? "no access" : null; } return "still indexing"; };
  D.messages = await search(""); D.messagesWithFiles = await search("&has=file");
  D.messagesByMonth = {}; if (typeof D.messages === "number") for (let m = 1; m <= 12; m++) { const a = nyMidnight(year, m), b = Math.min(nyMidnight(m === 12 ? year + 1 : year, m === 12 ? 1 : m + 1), to); if (a >= to) break;
    const r = await get(`/guilds/${GUILD_ID}/messages/search?min_id=${snowAt(a)}&max_id=${snowAt(b)}&limit=1&include_nsfw=true`); if (r.j && typeof r.j.total_results === "number") D.messagesByMonth[MON[m - 1]] = r.j.total_results; }
  const AL = { 1: "Server settings changed", 10: "Channels created", 11: "Channels changed", 12: "Channels deleted", 20: "Kicks", 22: "Bans", 23: "Unbans", 24: "Member changes (nicknames, timeouts)", 25: "Role changes on members", 30: "Roles created", 31: "Roles changed", 32: "Roles deleted", 40: "Invites created", 50: "Webhooks created", 72: "Messages deleted", 73: "Bulk deletes", 74: "Messages pinned", 110: "Threads created", 112: "Threads deleted", 121: "Commands' permissions changed", 140: "AutoMod rules created", 143: "AutoMod blocks", 145: "AutoMod timeouts" };
  const kinds = {}; let before = "", oldest = null, entries = 0;
  for (let i = 0; i < 10; i++) { const r = await get(`/guilds/${GUILD_ID}/audit-logs?limit=100${before ? "&before=" + before : ""}`); if (!r.j || !Array.isArray(r.j.audit_log_entries)) { if (r.status === 403) D.auditLog = "no access"; break; }
    const es = r.j.audit_log_entries; if (!es.length) break;
    for (const e of es) { const t = Number(BigInt(e.id) >> 22n) + 1420070400000; if (t < from) { i = 99; break; } entries++; oldest = t; const k = AL[e.action_type] || "Other"; kinds[k] = (kinds[k] || 0) + 1; }
    before = es[es.length - 1].id; if (es.length < 100) break; }
  if (entries) D.auditLog = { entries, since: new Date(oldest).toISOString().slice(0, 10), kinds };
  return out;
}
function yearText(S) {
  const n = (x) => (typeof x === "number" ? x.toLocaleString("en-US") : x == null ? "unknown" : String(x)), $ = (x) => "$" + Math.round(x || 0).toLocaleString("en-US");
  const s = S.site, d = S.discord, L = [], kv = (o) => Object.entries(o || {}).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + " " + n(v)).join(", ") || "none";
  const who = (a, u = "") => a.map((x) => x.name + " (" + n(x.hours != null ? x.hours : x.v) + u + ")").join(", ") || "none";
  L.push("USEC " + S.year + " in review" + (S.partial ? " (so far)" : "") + " — as of " + S.asOf.slice(0, 16).replace("T", " ") + " UTC", "");
  L.push("PEOPLE", "Mercenaries now: " + n(s.mercenariesNow), "New mercenaries (joined the server in " + S.year + ", on the roster now): " + n(s.newMercenaries), "By rank: " + kv(s.ranks),
    "Promotions: " + n(s.promotions) + " · Demotions: " + n(s.demotions), "Records logged: " + n(s.records) + " (" + kv(s.recordKinds) + ")", "Leave requests: " + n(s.leaveRequests), "");
  L.push("OPERATIONS", "Shifts: " + n(s.shifts) + " · Hours on shift: " + n(s.shiftHours), "Deployments: " + n(s.deployments) + " · Hours deployed: " + n(s.deploymentHours),
    "Times mercenaries joined a deployment: " + n(s.deploymentJoins) + " · Different people deployed: " + n(s.peopleDeployed),
    "Longest deployment: " + (s.longestDeployment ? s.longestDeployment.hours + "h on " + s.longestDeployment.date : "none") + " · Biggest: " + (s.biggestDeployment ? s.biggestDeployment.people + " people on " + s.biggestDeployment.date : "none"),
    "Civ-ops logs: " + n(s.civOpsLogs) + " (arrests " + n(s.arrests) + ", attacks " + n(s.attacks) + ", deals " + n(s.deals) + ") · Sent to Civ Ops: " + n(s.submittedToCivOps), "Value of deals: " + $(s.dealValue),
    "Contracts on the board: " + n(s.openContracts), "");
  L.push("TREASURY", "Money in: " + $(s.moneyIn) + " · Money out: " + $(s.moneyOut) + " · Net: " + $(s.net), "Bank entries: " + n(s.bankEntries) + (s.biggestEntry ? " · Largest: " + s.biggestEntry.name + " " + $(s.biggestEntry.amt) : ""),
    "Made on deployments: " + $(s.deploymentMoney) + " · Bank balance now: " + $(s.balance), "Priority members now: " + n(s.priorityMembersNow) + " (ever: " + n(s.priorityMembersEver) + ")", "");
  L.push("WEBSITE", "Page views: " + n(s.pageViews) + " · Visits: " + n(s.visits) + " · Visitors: " + n(s.visitors), "Members who used the site: " + n(s.memberVisitors) + " · Guests who signed in: " + n(s.guestVisitors) + " · New guests: " + n(s.newGuests),
    "Changes made by staff: " + n(s.siteChanges) + " (" + kv(s.changeKinds) + ")", "Announcements: " + n(s.announcements), "");
  L.push("TOP MERCENARIES", "Most time on shift: " + who(s.topShift, "h"), "Most deployments: " + who(s.topDeps), "Led the most deployments: " + who(s.topLed), "Most logs: " + who(s.topLogs), "Most time in voice: " + who(s.topVoice, "h"), "");
  L.push("DISCORD", "Server made: " + d.serverCreated, "Members: " + n(d.members) + (d.humans != null ? " (" + n(d.humans) + " people, " + n(d.bots) + " bots)" : "") + " · Joined in " + S.year + ": " + n(d.joinedThisYear),
    "Time in voice channels: " + n(s.voiceHours) + " hours (from the misc voice logs: " + s.voiceLog + ")",
    "Messages sent in " + S.year + ": " + n(d.messages) + " · With files: " + n(d.messagesWithFiles),
    "By month: " + (Object.entries(d.messagesByMonth || {}).map(([m, v]) => m + " " + n(v)).join(", ") || "unknown"),
    "Channels: " + n(d.textChannels) + " text, " + n(d.voiceChannels) + " voice, " + n(d.forums) + " forums · Roles: " + n(d.roles) + " · Emojis: " + n(d.emojis) + " · Boosts: " + n(d.boosts),
    "Audit log (Discord keeps ~45 days): " + (d.auditLog && d.auditLog.entries ? n(d.auditLog.entries) + " actions since " + d.auditLog.since + " — " + kv(d.auditLog.kinds) : n(d.auditLog)));
  return L.join("\n");
}

// ---------- Time in voice channels, from the voice logs a logging bot posts in the misc channel ----------
// Reads the channel forward from Jan 1, a few pages a minute (Discord keeps these messages, so past months count too), pairs each
// person's join with their next leave and adds the minutes to vcl:<month>. A session with no "left" message is cut at 12 hours.
const VC_LOG_CH = "1386976942221295722", VC_LOG_FROM = Date.UTC(2026, 0, 1), VC_CAP = 12 * 3600000;
function vcLogEvent(msg) { // { uid, kind: "join" | "leave" | "move" } or null
  const e = msg.embeds || [], parts = [msg.content || ""];
  for (const x of e) parts.push(x.title || "", x.description || "", (x.author && x.author.name) || "", (x.footer && x.footer.text) || "", ...(x.fields || []).flatMap((f) => [f.name || "", f.value || ""]));
  const text = parts.join("\n"), low = text.toLowerCase();
  if (!/voice|\bvc\b|🔊|stage/.test(low)) return null;
  if (/joined the server|left the server|member joined$|member left$/m.test(low) && !/voice/.test(low)) return null;
  const id = (text.match(/<@!?(\d{17,20})>/) || text.match(/\b(?:user\s*)?id[:\s]*`?(\d{17,20})/i) || [])[1]; if (!id) return null;
  const kind = /\b(switched|moved|changed)\b/.test(low) ? "move" : /\b(left|leave|disconnected|disconnect)\b/.test(low) ? "leave" : /\b(joined|join|connected)\b/.test(low) ? "join" : null;
  return kind ? { uid: id, kind } : null;
}
function vcAdd(sql, uid, a, b) { // add the minutes of [a, b) to each month they fall in
  b = Math.min(b, a + VC_CAP); if (b <= a) return;
  while (a < b) { const mk = mkOf(a), [, end] = mkRange(mk), upto = Math.min(b, end), k = "vcl:" + mk, tally = sqlGet(sql, k) || {};
    tally[uid] = Math.round(((tally[uid] || 0) + (upto - a) / 60000) * 10) / 10; sqlPut(sql, k, tally); a = upto; }
}
async function vcLogScan(env, sql, pages = 4) {
  const busy = sqlGet(sql, "vclog:busy"); if (busy && Date.now() - busy < 50000) return { busy: true };
  sqlPut(sql, "vclog:busy", Date.now());
  const st = sqlGet(sql, "vclog:state") || { after: snowAt(VC_LOG_FROM), open: {}, read: 0, joins: 0, leaves: 0, moves: 0, skipped: 0, hidden: 0 };
  try {
    for (let i = 0; i < pages; i++) {
      const r = await discord(env, `/channels/${VC_LOG_CH}/messages?limit=100&after=${st.after}`).catch(() => null);
      if (!r || !r.ok) { st.error = !r ? "Couldn't reach Discord" : r.status === 403 || r.status === 50001 ? "The bot can't read the misc channel (it needs View Channel and Read Message History there)" : "Discord answered " + r.status; break; }
      const list = (await r.json()).sort((x, y) => (BigInt(x.id) < BigInt(y.id) ? -1 : 1)); if (!list.length) { st.caughtUp = true; break; }
      st.error = "";
      for (const m of list) {
        st.after = m.id; st.read++; const at = Date.parse(m.timestamp);
        if (!m.content && !(m.embeds || []).length && !(m.attachments || []).length) { st.hidden++; continue; } // Message Content Intent off: Discord hides what bots post
        const ev = vcLogEvent(m); if (!ev) { st.skipped++; continue; }
        const open = st.open[ev.uid];
        if (ev.kind === "leave") { st.leaves++; if (open) { vcAdd(sql, ev.uid, open, at); delete st.open[ev.uid]; } }
        else { ev.kind === "join" ? st.joins++ : st.moves++; if (open && ev.kind === "join") vcAdd(sql, ev.uid, open, at); if (!open || ev.kind === "join") st.open[ev.uid] = at; }
        st.upTo = m.timestamp;
      }
      st.caughtUp = list.length < 100; if (st.caughtUp) break;
    }
    for (const [uid, at] of Object.entries(st.open)) if (Date.now() - at > VC_CAP) { vcAdd(sql, uid, at, at + VC_CAP); delete st.open[uid]; } // never saw them leave
    st.at = Date.now(); sqlPut(sql, "vclog:state", st);
    return { read: st.read, joins: st.joins, leaves: st.leaves, moves: st.moves, skipped: st.skipped, hidden: st.hidden, upTo: st.upTo || null, caughtUp: !!st.caughtUp, error: st.error || "" };
  } finally { sqlPut(sql, "vclog:busy", 0); }
}
function vcLogStatus(sql) { const st = sqlGet(sql, "vclog:state"); if (!st) return "not started yet";
  if (st.error) return st.error; if (st.hidden && !st.joins && !st.leaves) return "the log messages are hidden from the bot — turn on Message Content Intent in the Discord Developer Portal";
  return "read " + st.read.toLocaleString("en-US") + " messages (" + st.joins + " joins, " + st.leaves + " leaves, " + st.moves + " moves)" + (st.upTo ? ", up to " + String(st.upTo).slice(0, 10) : "") + (st.caughtUp ? "" : " — still catching up"); }
