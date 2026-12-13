// Four notes from the research routine (queue entries twoplus-note, model-only-tag, props-age-note, marker-caption;
// Dec 2026), in the browser on a phone-size screen:
//   A. the 2+ TD cost note on the Week tab and under 2+ TD legs on the bet slip        (twoplus-note)
//   B. the "Model only" tag on Week tab player rows                                    (model-only-tag)
//   C. the old-prices note at the top of Lines > Props                                 (props-age-note)
//   D. the "Above fair" caption with the marker's own record on the player sheet       (marker-caption)
// What each page should show is worked out here from the data files (the slate, the sportsbook feed, the props file,
// the grades file) and the clock this script sets, not by the page's code. It checks that the notes appear when and
// where they should and say what the files say. It does not test the research behind them.
//   ROOT=<folder with tags/: the built page + the live data read on Dec 13 2026 (Week 14)> OUT=<folder for screenshots>
//   node research/experiments/browser_notes_check.js
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const ROOT = process.env.ROOT, DIR = process.env.DIR || "tags", OUT = process.env.OUT || ".";
const TYPES = { ".html": "text/html", ".json": "application/json", ".js": "text/javascript" };
const data = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, DIR, "data", f), "utf8"));
const slate = data("slate.json"), feed = data("odds_feed.json"), bets = data("bets.json"), grades = data("grades.json");
// the clocks: every sportsbook price and prop in this data was pulled on Thursday Dec 10 at 7:09 PM Eastern
const PULL = Date.parse(feed.pulled_at);
const SOON = new Date(PULL + 31 * 60000).toISOString();          // Thursday 7:40 PM ET: prices 31 minutes old, no game started
const LATE_THU = new Date(PULL + 141 * 60000).toISOString();     // Thursday 9:30 PM ET: prices 2 h 21 min old, the Thursday game under way
const JUST_OVER = new Date(PULL + 121 * 60000).toISOString();    // 2 hours and 1 minute after the pull
const SUNDAY = "2026-12-13T15:00:00Z";                           // Sunday 10:00 AM ET: prices almost 3 days old, 14 games still to start
const AFTER = "2026-12-15T02:00:00Z";                            // Monday 9:00 PM ET: every game has kicked off
const kick = (g) => Date.parse(g.kickoff_et + ":00-05:00");      // December: Eastern time is UTC-5
const cands = {}; slate.games.forEach((g) => g.teams.forEach((t) => t.candidates.forEach((c) => { cands[c.gsis_id] = { ...c, kick: kick(g), game: g.game_id }; })));
const amOk = (a) => isFinite(parseFloat(String(a).replace("+", "")));
// "Model only": the blend covers the position, the game has not started, and no anytime price is under 2 hours old
const freshPrice = (id, now) => feed.rows.some((r) => r.gsis_id === id && r.market === "anytime_td" && amOk(r.american) && Date.parse(r.captured_at) <= now && now - Date.parse(r.captured_at) <= 2 * 3600e3);
const expectTag = (id, now) => { const c = cands[id], b = slate.blend; return !!(c && b && b.enabled && b.positions.includes(c.pos) && c.p > 0 && now < c.kick && !freshPrice(id, now)); };
// how the Props page words an age (its own wording, written out again here)
const age = (iso, now) => { const m = (now - Date.parse(iso)) / 60000; return m < 90 ? `${Math.max(1, Math.round(m))} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} hours ago` : `${Math.round(m / 1440)} days ago`; };

const serve = (ctx, edit) => ctx.route("http://app.local/**", (route) => { const f = path.join(ROOT, decodeURIComponent(new URL(route.request().url()).pathname));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: "" });
  let body = fs.readFileSync(f); if (edit && edit[path.basename(f)]) body = Buffer.from(JSON.stringify(edit[path.basename(f)](JSON.parse(body.toString("utf8")))));
  return route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || "application/octet-stream", body }); });
const res = []; const check = (n, ok, d = "") => { res.push(!!ok); console.log((ok ? "PASS " : "FAIL ") + n + (d ? " — " + String(d).slice(0, 460) : "")); };
const one = (s) => (s || "").replace(/\s+/g, " ").trim();
const clock = (iso) => `(() => { const real = Date.now.bind(Date); let off = Date.parse("${iso}") - real(); Date.now = () => real() + off; })();`;
// a stand-in for the claude.ai page runtime: one signed-in person and an empty database that records every write
const runtime = () => { window.__writes = [];
  const docApi = (pth) => ({ get: async () => ({ exists: false, data: () => undefined }), set: async () => { window.__writes.push(pth); }, onSnapshot: (cb) => { setTimeout(() => cb({ exists: false, data: () => undefined }), 10); return () => {}; } });
  const db = { collection: (c) => ({ onSnapshot: (cb) => { setTimeout(() => cb({ docs: [], metadata: { fromCache: false } }), 10); return () => {}; }, doc: (id) => docApi(c + "/" + id) }), doc: docApi };
  const user = { id: async () => "u_test", canEdit: async () => false, isOwner: async () => false, can: async () => true };
  window.claude = { use: async (k) => ({ db, user }[k] || null) }; };
const open = async (b, hash, now, o = {}) => { const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); await serve(ctx, o.edit); const p = await ctx.newPage(); const errs = [];
  p.on("pageerror", (e) => errs.push(String(e))); p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|favicon/.test(m.text())) errs.push(m.text()); });
  await p.addInitScript(clock(now)); await p.addInitScript(runtime);
  await p.goto(`http://app.local/${DIR}/index.html#${hash}`); await p.waitForTimeout(o.wait || 3800); return { ctx, p, errs }; };   // 3.8 s: the grades file loads 2.5 s after the first screen
const go = async (p, hash) => { await p.evaluate((h) => { location.hash = h; }, hash); await p.waitForTimeout(1000); };
const sideScroll = (p) => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
const mainText = (p) => p.evaluate(() => document.querySelector("main").innerText.replace(/\s+/g, " "));
const market = async (p, name) => { await p.getByRole("button", { name, exact: true }).click(); await p.waitForTimeout(400); };
// every player row on the Week tab: its player and whether it carries the tag
const rows = (p) => p.$$eval("[data-player]", (rs) => rs.map((r) => ({ id: r.getAttribute("data-player"), tag: !!r.querySelector("[data-testid=model-only]"), title: (r.querySelector("[data-testid=model-only]") || { getAttribute: () => "" }).getAttribute("title") || "" })));
const openGames = async (p, n) => { for (let i = 0; i < n; i++) { const s = p.locator("button[aria-expanded=false]", { hasText: / at [A-Z]{2,3}/ }).first(); if (!(await s.count())) break; await s.click(); await p.waitForTimeout(350); } };
const sheetOf = async (p, id) => { await p.locator(`[data-player="${id}"] button`).first().click(); await p.waitForTimeout(1000); const t = await p.evaluate(() => { const d = document.querySelector("[role=dialog]"); return d ? d.innerText.replace(/\s+/g, " ") : ""; });
  await p.keyboard.press("Escape"); await p.waitForTimeout(500); return t; };
const tagCheck = (rs, now) => { const wrong = rs.filter((r) => r.tag !== expectTag(r.id, now)); return { ok: wrong.length === 0, wrong: wrong.map((r) => `${(cands[r.id] || {}).player || r.id} ${(cands[r.id] || {}).pos}: shown ${r.tag}, expected ${!r.tag}`).slice(0, 4).join("; ") }; };
const posOf = (rs) => { const n = {}; rs.forEach((r) => { const k = (cands[r.id] || {}).pos || "?"; n[k] = n[k] || [0, 0]; n[k][r.tag ? 0 : 1]++; }); return Object.entries(n).map(([k, v]) => `${k} ${v[0]} tagged, ${v[1]} not`).join(" · "); };

(async () => {
  const b = await chromium.launch(); let ctx, p, errs;
  const NOTE = "2+ TD prices have paid back far less than anytime prices for the same players this season (Weeks 10 to 13).";

  // ---- A. the 2+ TD cost note ----
  ({ ctx, p, errs } = await open(b, "week", SUNDAY));
  check("A. Week tab, Anytime TD: the 2+ TD note is not shown", !(await mainText(p)).includes(NOTE));
  await market(p, "2+ TDs");
  const cap = one(await p.locator("main p, main span", { hasText: "2+ TD chances are estimates" }).first().textContent());
  check("A. Week tab, 2+ TDs: the caption keeps what it said and ends with the cost note", cap.startsWith("2+ TD chances are estimates from each player's anytime chance") && cap.includes("Picks you make here are 2+ TD picks.") && cap.endsWith(NOTE), cap.slice(-200));
  const first = (await rows(p))[0].id, second = (await rows(p))[1].id;
  await p.locator(`[data-player="${first}"]`).getByRole("button", { name: /bet slip/i }).click(); await p.waitForTimeout(300);
  await market(p, "Anytime TD"); check("A. back on Anytime TD the note is gone again", !(await mainText(p)).includes(NOTE));
  await p.locator(`[data-player="${second}"]`).getByRole("button", { name: /bet slip/i }).click(); await p.waitForTimeout(300);
  await go(p, "slip"); await p.waitForTimeout(600);
  const legs = await p.evaluate(() => [...document.querySelectorAll("main button")].filter((x) => x.textContent.trim() === "Remove").map((x) => x.parentElement.innerText.replace(/\s+/g, " ")));
  const two = legs.filter((l) => / scores 2\+ TDs /.test(l)), any = legs.filter((l) => / scores a TD /.test(l));
  check("A. bet slip with one 2+ TD leg and one anytime leg: the note sits under the 2+ leg only", legs.length === 2 && two.length === 1 && any.length === 1 && two[0].includes(NOTE) && !any[0].includes(NOTE) && two[0].startsWith(cands[first].full_name || cands[first].player), legs.map((l) => l.slice(0, 60)).join(" | "));
  check("A. the note changes no number on the leg: chance, price and value are still there", /\d+% model chance \(estimate\) · price [+−-]\d+/.test(two[0]), two[0].slice(0, 200));
  check("A. no sideways scroll on the bet slip", !(await sideScroll(p))); await p.screenshot({ path: `${OUT}/notes_slip_phone.png`, fullPage: true });
  check("A. no page errors", errs.length === 0, errs.join(" | ")); await ctx.close();

  // ---- B. the "Model only" tag ----
  // Sunday morning: every price is days old
  ({ ctx, p, errs } = await open(b, "week", SUNDAY)); await openGames(p, 3); let rs = await rows(p), now = Date.parse(SUNDAY), t = tagCheck(rs, now);
  check("B. Sunday morning, prices 3 days old: every running back, receiver and tight end row in an open game is tagged, no quarterback is", t.ok && rs.some((r) => r.tag) && rs.some((r) => !r.tag && cands[r.id].pos === "QB"), t.wrong || `${rs.length} rows · ${posOf(rs)}`);
  const tagged = rs.find((r) => r.tag);
  check("B. the tag explains itself on hover", /No sportsbook price in the last 2 hours, so this chance is the model's alone\./.test(tagged.title) && /less accurate than the price/.test(tagged.title), tagged.title);
  let sh = await sheetOf(p, tagged.id);
  check("B. that player's sheet agrees: its chance is \"model only\"", /Chance and value Fair odds [+−-]?\d+ · model only/.test(sh), (sh.match(/Chance and value[^U]*/) || [""])[0]);
  await market(p, "2+ TDs"); const rs2 = await rows(p);
  check("B. the tag is the same on the 2+ TDs view (those chances come from the anytime chance)", JSON.stringify(rs2.map((r) => [r.id, r.tag])) === JSON.stringify(rs.map((r) => [r.id, r.tag])));
  check("B. no sideways scroll with the tags on a phone", !(await sideScroll(p))); await p.locator("[data-player]").first().scrollIntoViewIfNeeded(); await p.screenshot({ path: `${OUT}/notes_model_only_phone.png` });
  check("B. no page errors (Sunday)", errs.length === 0, errs.join(" | ")); await ctx.close();
  // Thursday, half an hour after the pull: a player with a fresh price is not tagged
  ({ ctx, p, errs } = await open(b, "week", SOON)); await openGames(p, 3); rs = await rows(p); now = Date.parse(SOON); t = tagCheck(rs, now);
  const priced = rs.filter((r) => freshPrice(r.id, now)), unpriced = rs.filter((r) => !freshPrice(r.id, now) && slate.blend.positions.includes(cands[r.id].pos) && cands[r.id].p > 0);
  check("B. 31 minutes after a pull: rows with a fresh price are not tagged; covered rows with no price at all are", t.ok && priced.length > 0 && priced.every((r) => !r.tag) && unpriced.every((r) => r.tag), t.wrong || `${rs.length} rows · ${priced.length} with a fresh price, none tagged · ${unpriced.length} covered with no price, all tagged`);
  sh = await sheetOf(p, priced.find((r) => slate.blend.positions.includes(cands[r.id].pos)).id);
  check("B. a fresh-priced player's sheet says \"model and prices combined\"", /Chance and value Fair odds [+−-]?\d+ · model and prices combined/.test(sh), (sh.match(/Chance and value[^U]*/) || [""])[0]);
  check("B. no page errors (Thursday)", errs.length === 0, errs.join(" | ")); await ctx.close();
  // Thursday 9:30 PM: prices just over 2 hours old, the Thursday game has started
  ({ ctx, p, errs } = await open(b, "week", LATE_THU)); now = Date.parse(LATE_THU);
  const showBtn = p.getByRole("button", { name: /Show 1 started or final game/ }); const hadBtn = await showBtn.count(); if (hadBtn) { await showBtn.click(); await p.waitForTimeout(400); }
  await openGames(p, 16); rs = await rows(p); t = tagCheck(rs, now); const started = rs.filter((r) => cands[r.id].kick <= now);
  check("B. prices 2 h 21 min old: open games are tagged, and rows of the game that has started are not", t.ok && hadBtn === 1 && started.length > 0 && started.every((r) => !r.tag) && rs.some((r) => r.tag), t.wrong || `${rs.length} rows · ${started.length} in the started game (${[...new Set(started.map((r) => cands[r.id].game))].join(", ")}), none tagged · ${posOf(rs)}`);
  check("B. no page errors (Thursday night)", errs.length === 0, errs.join(" | ")); await ctx.close();
  // the blend switched off in the slate: no tag anywhere
  ({ ctx, p, errs } = await open(b, "week", SUNDAY, { edit: { "slate.json": (s) => ({ ...s, blend: { ...s.blend, enabled: false } }) } })); await openGames(p, 2); rs = await rows(p);
  check("B. with the blend switched off in the slate file, no row is tagged (the chance is the model's everywhere, as before)", rs.length > 0 && rs.every((r) => !r.tag), `${rs.length} rows`); await ctx.close();

  // ---- C. the old-prices note on the Props page ----
  const pulled = bets.props.reduce((a, r) => (r.at && r.at > a ? r.at : a), "");
  const stale = async (when) => { const o = await open(b, "props", when, { wait: 2500 }); const e = await o.p.$("[data-testid=props-stale]"); const text = e ? one(await e.textContent()) : null;
    const order = e ? await o.p.evaluate(() => { const a = document.querySelector("[data-testid=props-stale]").getBoundingClientRect().top, t = [...document.querySelectorAll("main p")].find((x) => /Each side shows its fair chance/.test(x.textContent)); return t ? a < t.getBoundingClientRect().top : null; }) : null;
    return { ...o, text, order, intro: (await mainText(o.p)).match(/Prices as of [^.]*\./) }; };
  const full = (when) => `These prices are from ${age(pulled, Date.parse(when))}. Prop prices are pulled about an hour before each kickoff window, and the pregame ones have been the better guide. Lines often move in between, so a fair chance here may no longer match the book's current line.`;
  let s = await stale(SUNDAY);
  check("C. Sunday morning, props pulled Thursday night: the note is at the top of the page, above the explanation", s.text === full(SUNDAY) && s.order === true, s.text);
  check("C. its age matches the page's own \"Prices as of\" line, and both are worked out from the props file", s.intro && s.intro[0] === `Prices as of ${age(pulled, Date.parse(SUNDAY))}.` && age(pulled, Date.parse(SUNDAY)) === "3 days ago", `${s.intro && s.intro[0]} · newest pull ${pulled}`);
  check("C. no sideways scroll with the note on a phone", !(await sideScroll(s.p))); await s.p.screenshot({ path: `${OUT}/notes_props_phone.png` });
  check("C. no page errors (Sunday)", s.errs.length === 0, s.errs.join(" | ")); await s.ctx.close();
  s = await stale(SOON); check("C. 31 minutes after the pull: no note", s.text === null && s.intro && s.intro[0] === "Prices as of 31 min ago.", s.intro && s.intro[0]); await s.ctx.close();
  s = await stale(JUST_OVER); check("C. 2 hours and 1 minute after the pull: the note is there", s.text === full(JUST_OVER) && /from 2 hours ago/.test(s.text), (s.text || "").slice(0, 60)); await s.ctx.close();
  s = await stale(AFTER); check("C. once every game has kicked off: no note, however old the prices", s.text === null, s.intro && s.intro[0]); check("C. no page errors (after the last kickoff)", s.errs.length === 0, s.errs.join(" | ")); await s.ctx.close();

  // ---- D. the "Above fair" caption ----
  const m = grades.betting.rules.find((x) => x.key === "marker"), wk = grades.betting.weeks[0];
  const record = `Since Week ${wk}, marked players scored ${m.wins} of ${m.n} times; the price said about ${Math.round(m.avg_implied * m.n)}, the model about ${Math.round(m.avg_model * m.n)}.`;
  const caption = (text) => (text.match(/Above fair = .*?sportsbook prices predicted better than the model\./) || [""])[0];
  ({ ctx, p, errs } = await open(b, "week", SUNDAY)); const who = (await rows(p))[0].id; let c = caption(await sheetOf(p, who));
  check("D. player sheet: the caption gives the marker's record from the grades file", c === `Above fair = an anytime price under 2 hours old whose implied chance is 3+ points below the model's chance. ${record} It's the model's view, not a proven edge: in testing, sportsbook prices predicted better than the model.`, c);
  check("D. \"the book pays clearly more than fair odds\" is gone", c.length > 0 && !/pays clearly more than fair odds/.test(c), record);
  check("D. no page errors", errs.length === 0, errs.join(" | ")); await ctx.close();
  ({ ctx, p, errs } = await open(b, "week", SUNDAY, { edit: { "grades.json": (g) => { const x = { ...g }; delete x.betting; return x; } } })); c = caption(await sheetOf(p, who));
  check("D. with no betting record in the grades file, the caption falls back to its plain sentence", /below the model's chance\. Marked players have scored about as often as the price said, not as often as the model said\. It's the model's view/.test(c) && !/Since Week/.test(c), c.slice(90, 260));
  check("D. no page errors (no record)", errs.length === 0, errs.join(" | ")); await ctx.close();

  await b.close();
  console.log(`\n${res.filter(Boolean).length} of ${res.length} checks passed`); process.exit(res.every(Boolean) ? 0 : 1);
})().catch((e) => { console.log("FAIL the check script stopped: " + String(e && e.stack || e).slice(0, 900)); process.exit(1); });
