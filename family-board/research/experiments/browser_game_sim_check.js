// Game simulation on the bet slip (queue entry game-sim, Dec 20 2026), in the browser.
// The built page is opened on a copy of the live data with a slip already in local storage, in fourteen shapes:
//   used in the headline  a touchdown with the over, with the under, with the scorer's team's spread, with the other
//                         team's moneyline; two teammates' touchdowns with the over; a touchdown with the scorer's team's
//                         spread and the over; and one of those beside a single leg from another game
//   research only         tested and not closer: two teammates' touchdowns; touchdowns on opposite teams; a spread
//                         with the over. Not tested: a touchdown with the OTHER team's spread and the over; a 2+
//                         touchdown leg with the over; three touchdowns across both teams
//   no simulation         single legs from two different games
// What each slip should show is worked out here: the multiplied chance from the legs' own chances, and the simulated
// one by running artifact/game_sim.js in node on the same slate file (the simulation uses a fixed seed, so the page
// and node must agree to the tenth of a percent). So this checks that the page shows the engine's number in the right
// place with the right wording. It does not check that the simulation is right about football (tests/game_sim.test.js
// and research/game_sim/ are for that).
// It also times the simulation in the page, once at full speed and once with the processor slowed four times to stand
// in for a phone, and reports the longest stretch the page was busy.
//   HTML=<built page> DATA=<folder with the live data/*.json> OUT=<folder for screenshots> node research/experiments/browser_game_sim_check.js
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const G = require("../../artifact/game_sim.js"), P = require("../../artifact/game_sim_params.json");
const HTML = process.env.HTML, DATA = process.env.DATA, OUT = process.env.OUT || ".";
const NOW = process.env.NOW || "2026-12-20T15:00:00Z";   // Sunday 10:00 AM Eastern: every Sunday game still to kick off
const slate = JSON.parse(fs.readFileSync(path.join(DATA, "slate.json"), "utf8"));
const open = slate.games.filter((g) => g.status !== "final" && isFinite(g.spread_line) && isFinite(g.total_line) && Date.parse(g.kickoff_et + "-05:00") > Date.parse(NOW));
const g = open.find((x) => x.game_id === process.env.GAME) || open[0], g2 = open.find((x) => x.game_id !== g.game_id);
const side = (gm, tm) => gm.teams.find((t) => t.team === tm).candidates.filter((c) => c.quality !== "unavailable" && c.pos !== "QB" && c.p > 0.08).sort((a, b) => b.p - a.p);
const H = side(g, g.home), A = side(g, g.away), O = side(g2, g2.home);
const td = (c, extra) => ({ gsis_id: c.gsis_id, player: c.full_name || c.player, team: c.team, pos: c.pos, game_id: c.game_id, p: c.p, p_matchup: null, matchup_pct: null, ...(extra || {}) });
const line = (market, sd, ln, p) => ({ kind: "line", leg_id: `L|${g.game_id}|${market}|${sd}`, game_id: g.game_id, week: g.week, away: g.away, home: g.home, market, side: sd, line: ln, american: -110, book: "FanDuel", p });
const over = line("total", "over", g.total_line, 0.5), under = line("total", "under", g.total_line, 0.5);
const homeSpread = line("spread", "home", -g.spread_line, 0.5), awaySpread = line("spread", "away", g.spread_line, 0.5), awayMl = line("ml", "away", null, g.spread_line > 0 ? 0.35 : 0.65);
// what the research line should say: the entry's backtest (research/game_sim/results_2026_w1_15.json) covered two
// touchdown scorers, three teammates, and a spread or moneyline with the total; any other mix was not tested
const TESTED_TDS = "In 2026 testing it wasn't closer than multiplying for touchdown legs together, so the chance above doesn't use it.";
const TESTED_LINES = "In 2026 testing it wasn't closer than multiplying for a spread or moneyline with the total, so the chance above doesn't use it.";
const UNTESTED = "This mix of legs wasn't tested on 2026 games, so the chance above doesn't use it.";
const cases = [
  ["td-over", [td(H[0]), over], "used"],
  ["td-under", [td(H[0]), under], "used"],
  ["td-own-spread", [td(H[0]), homeSpread], "used"],
  ["td-other-moneyline", [td(H[0]), awayMl], "used"],
  ["teammates-over", [td(H[0]), td(H[1]), over], "used"],
  ["td-own-spread-over", [td(H[0]), homeSpread, over], "used"],
  ["td-over-plus-other-game", [td(H[0]), over, td(O[0])], "used"],
  ["teammates-only", [td(H[0]), td(H[1])], "research", TESTED_TDS],
  ["opposite-teams", [td(H[0]), td(A[0])], "research", TESTED_TDS],
  ["spread-over", [homeSpread, over], "research", TESTED_LINES],
  ["td-other-spread-over", [td(H[0]), awaySpread, over], "research", UNTESTED],
  ["two-plus-td-over", [td(H[0], { market: "2plus_td", leg_id: `${H[0].gsis_id}|2plus_td`, p: 0.06 }), over], "research", UNTESTED],
  ["three-tds-both-teams", [td(H[0]), td(H[1]), td(A[0])], "research", UNTESTED],
  ["two-games", [td(H[0]), td(O[0])], "none"],
];
const games = Object.fromEntries(slate.games.map((x) => [x.game_id, x]));
const pc = (p) => (p * 100).toFixed(1) + "%";
const res = []; const check = (n, ok, d = "") => { res.push(!!ok); console.log((ok ? "PASS " : "FAIL ") + n + (d ? " — " + String(d).slice(0, 420) : "")); };
const one = (s) => (s || "").replace(/\s+/g, " ").trim();
// a stand-in for the claude.ai page runtime: one signed-in person and an empty database that records every write
const runtime = () => { window.__writes = []; window.__long = [];
  try { new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push(Math.round(e.duration)))).observe({ entryTypes: ["longtask"] }); } catch (e) { /* not supported */ }
  const docApi = (pth) => ({ get: async () => ({ exists: false, data: () => undefined }), set: async () => { window.__writes.push(pth); }, update: async () => { window.__writes.push(pth); }, delete: async () => { window.__writes.push(pth); }, onSnapshot: (cb) => { setTimeout(() => cb({ exists: false, data: () => undefined }), 10); return () => {}; } });
  const db = { collection: (c) => ({ onSnapshot: (cb) => { setTimeout(() => cb({ docs: [], metadata: { fromCache: false } }), 10); return () => {}; }, doc: (id) => docApi(c + "/" + id) }), doc: docApi };
  const user = { id: async () => "u_test", canEdit: async () => false, isOwner: async () => false, can: async () => true };
  window.claude = { use: async (k) => ({ db, user }[k] || null) }; };
const clock = (iso) => `(() => { const real = Date.now.bind(Date); const off = Date.parse("${iso}") - real(); Date.now = () => real() + off; })();`;

async function openSlip(b, legs, o = {}) {
  const ctx = await b.newContext({ viewport: { width: o.width || 390, height: 900 }, deviceScaleFactor: 1 }); const pg = await ctx.newPage(); const errs = [];
  pg.on("pageerror", (e) => errs.push("pageerror " + e.message)); pg.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|favicon/.test(m.text())) errs.push("console " + m.text().slice(0, 200)); });
  await pg.addInitScript(clock(NOW)); await pg.addInitScript(runtime); await pg.addInitScript((d) => { localStorage.setItem("fb_parlay_draft", d); }, JSON.stringify(legs));
  await pg.route("**/*", async (r) => { const u = new URL(r.request().url()); if (u.hostname !== "app.local") return r.abort();
    if (u.pathname === "/" || u.pathname === "/index.html") return r.fulfill({ body: fs.readFileSync(HTML), contentType: "text/html; charset=utf-8" });
    if (u.pathname.startsWith("/data/")) { const f = path.join(DATA, path.basename(u.pathname)); if (fs.existsSync(f)) return r.fulfill({ body: fs.readFileSync(f), contentType: "application/json" }); }
    return r.fulfill({ status: 404, body: "" }); });
  if (o.slow) { const cdp = await ctx.newCDPSession(pg); await cdp.send("Emulation.setCPUThrottlingRate", { rate: o.slow }); }
  await pg.goto("http://app.local/index.html#slip"); await pg.getByText("Chance every leg wins").first().waitFor({ timeout: 60000 });
  return { ctx, pg, errs };
}

(async () => {
  console.log(`game ${g.game_id} (home spread ${-g.spread_line}, total ${g.total_line}); other game ${g2.game_id}; clock ${NOW}`);
  console.log(`players: ${H[0].full_name} ${pc(H[0].p)}, ${H[1].full_name} ${pc(H[1].p)} (${g.home}); ${A[0].full_name} ${pc(A[0].p)} (${g.away}); ${O[0].full_name} ${pc(O[0].p)} (${g2.home})`);
  const b = await chromium.launch();
  for (const [name, legs, kind, words] of cases) {
    const want = G.slipChance(P, legs, games), plain = legs.reduce((a, l) => a * l.p, 1);
    const { ctx, pg, errs } = await openSlip(b, legs);
    if (kind === "none") await pg.waitForTimeout(2500);
    else await pg.locator(kind === "used" ? '[data-testid="slip-sim-chance"]' : '[data-testid="slip-sim-research"]').waitFor({ timeout: 60000 });
    const text = one(await pg.locator("main").innerText()), at = text.indexOf("Chance every leg wins"), box = text.slice(at, at + 420);
    const head = one(await pg.getByText("Chance every leg wins").first().locator("xpath=..").innerText());
    const n = async (id) => pg.locator(`[data-testid="${id}"]`).count();
    if (kind === "used") {
      check(`${name}: the simulation would be used (worked out in node)`, want.used && want.p != null && Math.abs(want.p - plain) > 0.0005, `sim ${pc(want.p)} multiplied ${pc(plain)}`);
      check(`${name}: headline is the simulated chance ${pc(want.p)} with the "game simulation" tag`, head.includes(`Chance every leg wins: ${pc(want.p)}`) && /game simulation/.test(head), head);
      check(`${name}: "Multiplied as unrelated: ${pc(plain)}" underneath`, box.includes(`Multiplied as unrelated: ${pc(plain)}`), box);
      check(`${name}: the note about the simulation is shown, the research line is not`, (await n("slip-sim-note")) === 1 && (await n("slip-sim-research")) === 0 && /10,000 simulated games/.test(text) && /Weeks 1 to 15, 210 games/.test(text));
      check(`${name}: no "per unit on average" line and no "is rough" or opposite-teams warning`, !/per unit on average/.test(text) && !/is rough/.test(text) && !/on opposite teams/.test(text));
    } else if (kind === "research") {
      check(`${name}: not a tested shape (worked out in node), a research figure exists`, !want.used && want.research != null && Math.abs(want.p - plain) < 1e-12, `research ${pc(want.research)} multiplied ${pc(plain)}`);
      check(`${name}: headline stays the multiplied chance ${pc(plain)}, no "game simulation" tag`, head.includes(`Chance every leg wins: ${pc(plain)}`) && (await n("slip-sim-chance")) === 0 && !/Multiplied as unrelated/.test(text), head);
      const r = one(await pg.locator('[data-testid="slip-sim-research"]').innerText());
      check(`${name}: "Game simulation, research only: ${pc(want.research)}" and the right reason (${words === UNTESTED ? "not tested" : "tested, not closer"})`, r === `Game simulation, research only: ${pc(want.research)}. ${words}` && (await n("slip-sim-note")) === 0, r);
    } else {
      check(`${name}: nothing about a simulation, headline ${pc(plain)}`, !/simulat/i.test(text) && head.includes(`Chance every leg wins: ${pc(plain)}`), head);
    }
    const sw = await pg.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth, window.__writes.length]);
    check(`${name}: no sideways scroll at 390, no page errors, nothing written to the database`, sw[0] <= sw[1] && !errs.length && sw[2] === 0, JSON.stringify({ sw, errs }));
    await pg.getByText("Chance every leg wins").first().scrollIntoViewIfNeeded(); await pg.screenshot({ path: path.join(OUT, `slip-sim-${name}-w390.png`) });
    await ctx.close();
  }
  // a wide window, one used shape
  { const legs = cases.find((c) => c[0] === "teammates-over")[1], want = G.slipChance(P, legs, games); const { ctx, pg, errs } = await openSlip(b, legs, { width: 1280 });
    await pg.locator('[data-testid="slip-sim-chance"]').waitFor({ timeout: 60000 }); const head = one(await pg.locator('[data-testid="slip-sim-chance"]').innerText());
    const sw = await pg.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    check(`wide window (1280): teammates with the over shows ${pc(want.p)}, no sideways scroll, no errors`, head.includes(pc(want.p)) && sw[0] <= sw[1] && !errs.length, head);
    await pg.screenshot({ path: path.join(OUT, "slip-sim-teammates-over-w1280.png") }); await ctx.close(); }
  // removing a leg in the page takes the simulation away again
  { const { ctx, pg } = await openSlip(b, cases[0][1]); await pg.locator('[data-testid="slip-sim-chance"]').waitFor({ timeout: 60000 });
    const rm = pg.getByRole("button", { name: /remove/i }).first(); const had = await rm.count();
    if (had) { await rm.click(); await pg.waitForTimeout(1200); }
    const text = one(await pg.locator("main").innerText());
    check("taking a leg off the slip in the page removes the simulated chance and its note", had > 0 && (await pg.locator('[data-testid="slip-sim-chance"]').count()) === 0 && (await pg.locator('[data-testid="slip-sim-note"]').count()) === 0, text.slice(text.indexOf("Chance every leg wins"), text.indexOf("Chance every leg wins") + 160));
    await ctx.close(); }
  // how long the page is busy
  for (const slow of [0, 4]) {
    const { ctx, pg } = await openSlip(b, cases[0][1], { slow }); const t0 = Date.now();
    await pg.locator('[data-testid="slip-sim-chance"]').waitFor({ timeout: 120000 }); const waited = Date.now() - t0;
    const long = await pg.evaluate(() => window.__long.slice().sort((x, y) => y - x).slice(0, 3));
    console.log(`TIMING ${slow ? "processor slowed " + slow + " times" : "full speed"}: simulated chance appeared ${waited} ms after the slip drew; longest busy stretches ${JSON.stringify(long)} ms`);
    await ctx.close();
  }
  await b.close();
  const bad = res.filter((x) => !x).length; console.log(`${res.length - bad} of ${res.length} checks passed`); process.exit(bad ? 1 : 0);
})();
