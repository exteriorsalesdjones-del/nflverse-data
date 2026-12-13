// Game tags (Dec 13 2026): "Division game" and "Must win" on the pages that list games, in the browser.
// Three copies of the app are opened:
//   tags/   the live data read on Dec 13 2026 (Week 14) with games.json and slate.json carrying the new fields, written
//           by refresh/race.py the way the refresh will write them;
//   made-up the same, with must-win rows put on two more games on the way to the page, so a game with two tagged teams
//           and a division game with a tagged team are both seen (MADE-UP ROWS, used for layout only);
//   old/    the live data as it is today, with none of the new fields (what the live app has between a publish and the
//           first refresh after it).
// What is expected on each page is worked out here from the data files and this script's own division table, not by
// the page's code. It checks what the page shows, not whether the playoff chances are right (tests/test_race.py and
// research/game_tags/ are for that).
//   ROOT=<folder with tags/ and old/> OUT=<folder for screenshots> node research/experiments/browser_game_tags_check.js
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const ROOT = process.env.ROOT, OUT = process.env.OUT || ".";
const TYPES = { ".html": "text/html", ".json": "application/json", ".js": "text/javascript" };
const NOW = "2026-12-13T15:00:00Z";     // Sunday 10:00 AM Eastern: one Week 14 game final, fourteen still to kick off
const LATER = "2026-12-13T21:10:00Z";   // Sunday 4:10 PM Eastern: the next games to kick off include a division game
const HIST = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "game_tags", "tags_history.json"), "utf8"));   // what past seasons showed
// this script's own division table (not the page's): the four teams of each division, written out by hand
const DIVS = { "AFC East": "BUF MIA NE NYJ", "AFC North": "BAL CIN CLE PIT", "AFC South": "HOU IND JAX TEN", "AFC West": "DEN KC LV LAC",
  "NFC East": "DAL NYG PHI WAS", "NFC North": "CHI DET GB MIN", "NFC South": "ATL CAR NO TB", "NFC West": "ARI LA SEA SF" };
const divOf = (a, h) => { for (const [d, t] of Object.entries(DIVS)) { const s = t.split(" "); if (s.includes(a) && s.includes(h)) return d; } return null; };
const pctWords = (p) => (p < 0.005 ? "under 1%" : p >= 0.995 ? "over 99%" : Math.round(p * 100) + "%");

const serve = (ctx, edit) => ctx.route("http://app.local/**", (route) => { const f = path.join(ROOT, decodeURIComponent(new URL(route.request().url()).pathname));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: "" });
  let body = fs.readFileSync(f); if (edit && path.basename(f) === "slate.json") body = Buffer.from(JSON.stringify(edit(JSON.parse(body.toString("utf8")))));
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
const open = async (b, dir, hash, o = {}) => { const ctx = await b.newContext({ viewport: { width: o.width || 390, height: 844 } }); await serve(ctx, o.edit); const p = await ctx.newPage(); const errs = [];
  p.on("pageerror", (e) => errs.push(String(e))); p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|favicon/.test(m.text())) errs.push(m.text()); });
  await p.addInitScript(clock(o.now || NOW)); if (!o.signedOut) await p.addInitScript(runtime);
  await p.goto(`http://app.local/${dir}/index.html#${hash}`); await p.waitForTimeout(1800); return { ctx, p, errs }; };
const go = async (p, hash) => { await p.evaluate((h) => { location.hash = h; }, hash); await p.waitForTimeout(900); };
const sideScroll = (p) => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
// the tags the page shows, by game: { game_id: { chips: [labels], why: text } }
const shown = (p) => p.evaluate(() => Object.fromEntries([...document.querySelectorAll("[data-testid=game-tags]")].map((e) => [e.getAttribute("data-tags-for"),
  { chips: [...e.querySelectorAll("[data-testid=tag-division], [data-testid=tag-must-win]")].map((c) => c.textContent.trim()), why: (e.querySelector("[data-testid=must-win-why]") || {}).textContent || "" }])));
const expectChips = (g, sg) => [divOf(g.away, g.home) ? `Division game · ${divOf(g.away, g.home)}` : null, ...(((sg || g).must_win) || []).map((m) => `Must win · ${m.team}`)].filter(Boolean);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

(async () => {
  const data = (dir, f) => JSON.parse(fs.readFileSync(path.join(ROOT, dir, "data", f), "utf8"));
  const games = data("tags", "games.json"), slate = data("tags", "slate.json"), oldSlate = data("old", "slate.json"), oldGames = data("old", "games.json");
  const wk = slate.week, week = games.filter((g) => g.week === wk), sgOf = Object.fromEntries(slate.games.map((g) => [g.game_id, g]));
  const tagged = slate.games.filter((g) => (g.must_win || []).length), divWeek = week.filter((g) => divOf(g.away, g.home));
  console.log(`Week ${wk}: ${week.length} games, ${divWeek.length} division games (${divWeek.map((g) => `${g.away} at ${g.home}`).join(", ")}), must win: ${tagged.map((g) => g.must_win.map((m) => `${m.team} (${pctWords(m.p_win)} with a win, ${pctWords(m.p_loss)} with a loss)`).join(", ")).join("; ") || "nobody"}`);

  // ---- the data files themselves
  check("the refresh's games file names the division of every division game, as this script's own table has it, and of no other game", games.length === 272 && games.every((g) => (g.division || null) === divOf(g.away, g.home)), `${games.filter((g) => g.division).length} of ${games.length} games are division games`);
  check("the week's games carry a must-win list, and the rule is written beside them", slate.games.every((g) => Array.isArray(g.must_win) && (g.division || null) === divOf(g.away, g.home)) && slate.race && slate.race.rule.loss_below === 0.05 && slate.race.rule.win_at_least === 0.10 && slate.race.sims === 10000, JSON.stringify(slate.race && { sims: slate.race.sims, rule: slate.race.rule }));
  const rows = Object.values(slate.race.teams);
  check("every tagged team meets the rule and no team that meets it is left out", rows.length >= 26 && rows.every((r) => (r.p_win >= 0.10 && r.p_loss < 0.05) === tagged.some((g) => g.must_win.some((m) => m.team === r.team))), `${rows.length} teams with a game this week`);
  check("the data without the new fields has none of them (it is the live data as it is today)", oldGames.every((g) => !("division" in g)) && oldSlate.games.every((g) => !("must_win" in g)) && !oldSlate.race);

  const b = await chromium.launch();

  // ---- 1. Pick Hub > This week
  let { ctx, p, errs } = await open(b, "tags", "week");
  await p.waitForSelector("[data-week-game]");
  let s = await shown(p); const cards = await p.$$eval("[data-week-game]", (els) => els.map((e) => e.getAttribute("data-week-game")));
  const expWeek = Object.fromEntries(slate.games.map((g) => [g.game_id, expectChips(g)]).filter(([, c]) => c.length));
  const notStarted = slate.games.filter((g) => g.status === "upcoming" && g.kickoff_et > "2026-12-13T10:00");
  check("Pick Hub: every game still to kick off is listed", cards.length === notStarted.length && notStarted.every((g) => cards.includes(g.game_id)), `${cards.length} cards, ${slate.games.length - cards.length} started or final`);
  check("Pick Hub: each division game has its tag with the division's name, each must-win team has its tag, and no other game has a tag", same(Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.chips])), expWeek), JSON.stringify(Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.chips]))));
  check("Pick Hub: a closed game shows the tags without the sentence", Object.values(s).every((v) => !v.why));
  const mw = tagged[0];
  if (mw) {
    await p.locator(`[data-week-game="${mw.game_id}"] button[aria-expanded]`).first().click(); await p.waitForTimeout(500);
    s = await shown(p); const m = mw.must_win[0], want = `${m.team} made the playoffs in ${pctWords(m.p_win)} of the season run-throughs where it won this game and ${pctWords(m.p_loss)} where it lost.`;
    check("Pick Hub: opening the game adds one sentence with the team's two playoff chances, as the data has them", s[mw.game_id].why.includes(want), s[mw.game_id].why);
    check("Pick Hub: the sentence says it is an estimate from 10,000 run-throughs and not a prediction of the game", /An estimate from playing out the rest of the season 10,000 times, not a prediction of this game\./.test(s[mw.game_id].why));
    await p.locator(`[data-week-game="${mw.game_id}"]`).screenshot({ path: `${OUT}/tags_pickhub_phone.png` });
  }
  const tagBox = await p.evaluate(() => [...document.querySelectorAll("[data-testid=game-tags]")].every((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 0.5; }));
  check("Pick Hub at 390 px: no tag runs off the side and the page does not scroll sideways", tagBox && !(await sideScroll(p)));
  // How this works
  await p.evaluate(() => scrollTo(0, 0)); await p.getByRole("button", { name: "How this works" }).click(); await p.waitForTimeout(600);
  const how = one(await p.locator("[role=dialog]").innerText());
  const sec = one(await p.locator("[data-testid=tags-how]").innerText()), hist = one(await p.locator("[data-testid=tags-how-history]").innerText());
  check("How this works: the list of row labels points to the two tags", /Division game and Must win: labels on a game\. They change no chance or price/.test(how));
  check("How this works, Game tags: explains both tags, says they change no chance, projection or price, and gives the rule the data carries", /^Game tags/.test(sec) && sec.includes("they change no chance, projection or price in the app") && sec.includes("Division game: the two teams are in the same division")
    && sec.includes(`with a win (at least ${Math.round(slate.race.rule.win_at_least * 100)}%) and next to none with a loss (under ${Math.round(slate.race.rule.loss_below * 100)}%)`) && sec.includes(`plays out the rest of the season ${slate.race.sims.toLocaleString("en-US")} times`) && sec.includes(`Shown from Week ${slate.race.rule.first_week} on`), sec.slice(0, 300));
  // every number in the history paragraph, worked out here from the research file
  const D = HIST.division["2002-2025"], M = HIST.must_win.rules[HIST.must_win.used], pc = (x) => (x * 100).toFixed(1) + "%", n = (x) => x.toLocaleString("en-US");
  const wantDiv = `Division games were not closer than other games: the average winning margin was ${D.division.avg_margin.toFixed(1)} points in ${n(D.division.games)} division games and ${D.other.avg_margin.toFixed(1)} in ${n(D.other.games)} others, and ${pc(D.division.one_score)} against ${pc(D.other.one_score)} were decided by 8 points or fewer. They were lower scoring (${D.division.avg_total.toFixed(1)} total points against ${D.other.avg_total.toFixed(1)}) and the home team won less often (${pc(D.division.home_won)} against ${pc(D.other.home_won)}).`;
  const wantMw = `Of ${M.tagged} teams this rule would have tagged, ${M.won} won (${pc(M.won / M.tagged)}; the point spread expected ${pc(M.expected_win_rate_from_spread)}) and they went ${M.covered}–${M.not_covered} against the spread, so needing the game did not make them a better bet. The label itself held: ${M.losers_made_playoffs[0]} of the ${M.losers_made_playoffs[1]} that lost still made the playoffs, and ${M.winners_made_playoffs[0]} of the ${M.winners_made_playoffs[1]} that won did.`;
  check("How this works: what past seasons showed about division games, every number as in the research file (they were not closer)", hist.includes(wantDiv) && /regular seasons 2002–2025/.test(hist), hist.slice(0, 420));
  check("How this works: what past seasons showed about must-win teams, every number as in the research file (they did not beat the spread)", hist.includes(wantMw), hist.slice(hist.indexOf("Of ")));
  check("the research file is for the rule the app uses", HIST.must_win.used === `loss<${slate.race.rule.loss_below}, win>=${slate.race.rule.win_at_least}` && HIST.checks.seeding.field_byes_and_wildcard_matchups_reproduced === 24 && HIST.checks.division_map.differ_from_schedule_file === 0, HIST.must_win.used);
  await p.locator("[data-testid=tags-how]").scrollIntoViewIfNeeded().catch(() => {}); await p.screenshot({ path: `${OUT}/tags_how_phone.png` });
  await p.keyboard.press("Escape"); await p.waitForTimeout(300);
  // started or final games keep their tags
  const showBtn = p.getByRole("button", { name: /^Show \d+ started or final game/ });
  if (await showBtn.count()) { await showBtn.click(); await p.waitForTimeout(500); const all = await p.$$eval("[data-week-game]", (els) => els.length); s = await shown(p);
    check("Pick Hub: started and final games are listed on request and the tags are still the week's", all === slate.games.length && same(Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.chips])), expWeek), `${all} cards`); }

  // ---- 2. Lines
  await go(p, "gamelines"); await p.waitForSelector("[data-game]");
  s = await shown(p); const lineCards = await p.$$eval("[data-game]", (els) => els.map((e) => e.getAttribute("data-game")));
  const expLines = Object.fromEntries(week.filter((g) => lineCards.includes(g.game_id)).map((g) => [g.game_id, expectChips(g, sgOf[g.game_id])]).filter(([, c]) => c.length));
  check("Lines: this week's games carry the same tags (the must-win tag comes from the week's data, the lines page lists games from the schedule)", lineCards.length === week.length && same(Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.chips])), expLines), JSON.stringify(Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.chips]))));
  check("Lines at 390 px: no sideways scroll", !(await sideScroll(p)));
  const dg = divWeek[0];
  if (dg) await p.locator(`[data-game="${dg.game_id}"]`).screenshot({ path: `${OUT}/tags_lines_phone.png` });
  // a past week: division tags only
  const past = wk - 1, pastGames = games.filter((g) => g.week === past);
  await p.locator("[data-testid=week-picker]").getByRole("button", { name: new RegExp(`^Week ${past}\\b`) }).click(); await p.waitForTimeout(900);
  s = await shown(p); const pastCards = await p.$$eval("[data-game]", (els) => els.map((e) => e.getAttribute("data-game")));
  const expPast = Object.fromEntries(pastGames.map((g) => [g.game_id, expectChips(g, null)]).filter(([, c]) => c.length));
  check(`Lines, Week ${past}: a past week shows its division games and no must-win tag`, pastCards.length === pastGames.length && same(Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.chips])), expPast) && Object.values(s).every((v) => v.chips.every((c) => /^Division game/.test(c))), `${Object.keys(s).length} tagged of ${pastCards.length} games`);

  // ---- 3. Home
  await go(p, "home"); await p.waitForTimeout(600);
  const nextUp = week.filter((g) => g.status === "upcoming").sort((x, y) => (x.kickoff_et < y.kickoff_et ? -1 : x.kickoff_et > y.kickoff_et ? 1 : 0)).slice(0, 3);
  const homeRows = await p.$$eval("ul[aria-label='Next games'] li", (els) => els.map((e) => ({ text: e.innerText, label: (e.querySelector("button") || { getAttribute: () => "" }).getAttribute("aria-label"), chips: [...e.querySelectorAll("[data-testid=tag-division], [data-testid=tag-must-win]")].map((c) => c.textContent.trim()), h: Math.round(e.getBoundingClientRect().height) })));
  check("Home: the next three games carry their tags (none of the three has one at this hour)", homeRows.length === 3 && homeRows.every((r) => { const g = week.find((x) => r.text.includes(`${x.away} at ${x.home}`)); return g && same(r.chips, expectChips(g, sgOf[g.game_id])); }), JSON.stringify(homeRows.map((r) => [one(r.text).slice(0, 40), r.chips])));
  check("Home: a row's spoken name includes its tags, so they are not only visible", homeRows.every((r) => { const g = week.find((x) => r.text.includes(`${x.away} at ${x.home}`)); const d = g && divOf(g.away, g.home); const m = g ? ((sgOf[g.game_id] || {}).must_win || []) : [];
    return g && (!d || r.label.includes(`${d} division game`)) && m.every((x) => r.label.includes(`must win for ${x.team}`)) && (d || m.length || !/division game|must win/.test(r.label)); }), homeRows.map((r) => r.label).join(" | "));
  check("Home at 390 px: no sideways scroll, rows stay at least 56 px tall", !(await sideScroll(p)) && homeRows.every((r) => r.h >= 56), homeRows.map((r) => r.h).join(", "));

  // ---- 4. Props
  await go(p, "props"); await p.waitForTimeout(1500);
  s = await shown(p);
  const propGames = await p.evaluate(() => [...document.querySelectorAll("h3")].map((h) => h.textContent.trim()).filter((t) => / at /.test(t)));
  const expProps = propGames.map((t) => { const [a, h] = t.split(" at "); const g = week.find((x) => x.away === a && x.home === h); return g ? [g.game_id, expectChips(g, sgOf[g.game_id])] : null; }).filter((x) => x && x[1].length);
  check("Props: each listed game carries the same tags", propGames.length > 0 && same(Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.chips])), Object.fromEntries(expProps)), `${propGames.length} games listed, ${Object.keys(s).length} tagged`);
  check("Props at 390 px: no sideways scroll", !(await sideScroll(p)));
  check("no page writes anything for a tag, and no page errors", (await p.evaluate(() => window.__writes.length)) === 0 && errs.length === 0, errs.slice(0, 2).join(" | "));
  await ctx.close();

  // ---- 5. made-up rows: a game with two tagged teams, and a division game with a tagged team
  const upcoming = slate.games.filter((g) => g.status === "upcoming"), plain = upcoming.find((g) => !divOf(g.away, g.home) && !(g.must_win || []).length), dgame = upcoming.find((g) => divOf(g.away, g.home));
  const edit = (sl) => { sl.games.forEach((g) => { if (g.game_id === plain.game_id) g.must_win = [{ team: g.away, p_win: 1, p_loss: 0 }, { team: g.home, p_win: 0.342, p_loss: 0.031 }];
    if (g.game_id === dgame.game_id) g.must_win = [{ team: g.home, p_win: 0.5, p_loss: 0.004 }, { team: "XXX", p_win: 1, p_loss: 0 }, { team: g.away }]; }); return sl; };
  ({ ctx, p, errs } = await open(b, "tags", "week", { edit }));
  await p.waitForSelector("[data-week-game]"); s = await shown(p);
  check("made-up rows: a game with both teams tagged shows both, away team first", same(s[plain.game_id].chips, [`Must win · ${plain.away}`, `Must win · ${plain.home}`]), JSON.stringify(s[plain.game_id]));
  check("made-up rows: a division game with a tagged team shows both tags; a row for a team not in the game and a row with no numbers are left out", same(s[dgame.game_id].chips, [`Division game · ${divOf(dgame.away, dgame.home)}`, `Must win · ${dgame.home}`]), JSON.stringify(s[dgame.game_id]));
  await p.locator(`[data-week-game="${plain.game_id}"] button[aria-expanded]`).first().click(); await p.waitForTimeout(500); s = await shown(p);
  check("made-up rows: the sentence covers both teams and writes 100% and 0% as 'over 99%' and 'under 1%'", s[plain.game_id].why.includes(`${plain.away} made the playoffs in over 99% of the season run-throughs where it won this game and under 1% where it lost.`) && s[plain.game_id].why.includes(`${plain.home} made the playoffs in 34% of the season run-throughs where it won this game and 3% where it lost.`), s[plain.game_id].why);
  await p.locator(`[data-week-game="${plain.game_id}"] [data-testid=game-tags]`).screenshot({ path: `${OUT}/tags_two_teams_phone.png` });
  for (const w of [320, 390]) { await p.setViewportSize({ width: w, height: 800 }); await p.waitForTimeout(400);
    const fit = await p.evaluate(() => [...document.querySelectorAll("[data-testid=game-tags]")].every((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 0.5; }));
    check(`made-up rows at ${w} px: tags wrap inside their game and the page does not scroll sideways`, fit && !(await sideScroll(p))); }
  await p.setViewportSize({ width: 390, height: 844 }); await go(p, "home"); await p.waitForTimeout(600);
  const hr = await p.$$eval("ul[aria-label='Next games'] li", (els) => els.map((e) => ({ text: e.innerText, label: e.querySelector("button").getAttribute("aria-label"), chips: [...e.querySelectorAll("[data-testid=tag-must-win]")].map((c) => c.textContent.trim()), h: Math.round(e.getBoundingClientRect().height) })));
  const row = hr.find((r) => r.text.includes(`${plain.away} at ${plain.home}`));
  check("made-up rows, Home: the game's row shows both tags and says them in its spoken name", !!row && same(row.chips, [`Must win · ${plain.away}`, `Must win · ${plain.home}`]) && row.label.includes(`${plain.away} at ${plain.home}`) && row.label.includes(`, must win for ${plain.away}, must win for ${plain.home}`), row ? row.label : "the game is not among the next three");
  check("made-up rows, Home at 390 px: the row grows to hold the tags, no sideways scroll", !!row && row.h >= 56 && !(await sideScroll(p)), hr.map((r) => r.h).join(", "));
  await p.locator("ul[aria-label='Next games']").screenshot({ path: `${OUT}/tags_home_phone.png` });
  await go(p, "gamelines"); await p.waitForSelector("[data-game]"); await p.locator(`[data-game="${plain.game_id}"] button[aria-expanded]`).first().click(); await p.waitForTimeout(500); s = await shown(p);
  check("made-up rows, Lines: the same two tags, and the sentence once the game is open", same(s[plain.game_id].chips, [`Must win · ${plain.away}`, `Must win · ${plain.home}`]) && /An estimate from playing out/.test(s[plain.game_id].why), s[plain.game_id].why.slice(0, 200));
  check("made-up rows: no page errors", errs.length === 0, errs.slice(0, 2).join(" | "));
  await ctx.close();

  // ---- 5b. later on Sunday: the next games include a real division game
  ({ ctx, p, errs } = await open(b, "tags", "home", { now: LATER }));
  await p.waitForTimeout(600);
  const later = await p.$$eval("ul[aria-label='Next games'] li", (els) => els.map((e) => ({ text: e.innerText, label: e.querySelector("button").getAttribute("aria-label"), chips: [...e.querySelectorAll("[data-testid=tag-division], [data-testid=tag-must-win]")].map((c) => c.textContent.trim()) })));
  const stillOpen = week.filter((g) => g.status === "upcoming" && Date.parse(g.kickoff_et + ":00-05:00") > Date.parse(LATER)).sort((x, y) => (x.kickoff_et < y.kickoff_et ? -1 : 1)).slice(0, 3);
  check("Home at 4:10 PM Eastern: the next games are the ones still to kick off, and the division game among them is tagged and spoken", later.length === stillOpen.length && stillOpen.some((g) => divOf(g.away, g.home)) && stillOpen.every((g, i) => later[i].text.includes(`${g.away} at ${g.home}`) && same(later[i].chips, expectChips(g, sgOf[g.game_id])) && (!divOf(g.away, g.home) || later[i].label.includes(`, ${divOf(g.away, g.home)} division game`))) && errs.length === 0, JSON.stringify(later.map((r) => [one(r.text).slice(0, 24), r.chips])));
  await ctx.close();

  // ---- 6. wide screen
  ({ ctx, p, errs } = await open(b, "tags", "week", { width: 1280 }));
  await p.waitForSelector("[data-week-game]"); s = await shown(p);
  check("1280 px: the same tags, no sideways scroll, no page errors", same(Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.chips])), expWeek) && !(await sideScroll(p)) && errs.length === 0);
  await ctx.close();

  // ---- 7. the live data as it is today (no new fields), and signed out
  ({ ctx, p, errs } = await open(b, "old", "week"));
  await p.waitForSelector("[data-week-game]"); s = await shown(p);
  const expOld = Object.fromEntries(oldSlate.games.map((g) => [g.game_id, divOf(g.away, g.home) ? [`Division game · ${divOf(g.away, g.home)}`] : []]).filter(([, c]) => c.length));
  check("data without the new fields: division games are still tagged (from the teams), nobody is tagged must win, nothing breaks", same(Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.chips])), expOld) && errs.length === 0, JSON.stringify(Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.chips]))));
  await go(p, "gamelines"); await p.waitForSelector("[data-game]"); s = await shown(p);
  check("data without the new fields, Lines: the same", Object.values(s).every((v) => v.chips.length === 1 && /^Division game/.test(v.chips[0])) && Object.keys(s).length === Object.keys(expOld).length && errs.length === 0);
  await ctx.close();
  ({ ctx, p, errs } = await open(b, "tags", "week", { signedOut: true }));
  await p.waitForSelector("[data-week-game]"); s = await shown(p);
  check("signed out: the tags are the same and nothing breaks", same(Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.chips])), expWeek) && errs.length === 0, errs.slice(0, 2).join(" | "));
  await ctx.close();

  await b.close();
  const bad = res.filter((x) => !x).length; console.log(`\n${res.length - bad} of ${res.length} checks passed`); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
