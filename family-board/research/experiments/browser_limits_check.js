// Queue entry "exposure" (Dec 7 2026): the Player limits box in the four-page DFS layout, in the browser, on the live
// data of Dec 7. It reads every built lineup off the page and counts players and captains against the limits that
// were set. It checks what the page does, not whether limits make lineups better (research/exposure/ covers that).
//   ROOT=<test root> DIR=<built page + the live data of Dec 7> OUT=<folder for screenshots>
//   node research/experiments/browser_limits_check.js
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const ROOT = process.env.ROOT, DIR = process.env.DIR || "livenow", OUT = process.env.OUT || ".", TYPES = { ".html": "text/html", ".json": "application/json", ".js": "text/javascript" };
const serve = (ctx) => ctx.route("http://app.local/**", (route) => { const f = path.join(ROOT, decodeURIComponent(new URL(route.request().url()).pathname)); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: "" }); return route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || "application/octet-stream", body: fs.readFileSync(f) }); });
const res = []; const check = (n, ok, d = "") => { res.push(!!ok); console.log((ok ? "PASS " : "FAIL ") + n + (d ? " — " + String(d).slice(0, 420) : "")); };
const one = (s) => (s || "").replace(/\s+/g, " ").trim();
const txt = async (p, sel) => one(await p.textContent(sel).catch(() => ""));
const sub = async (p, name) => { await p.click(`nav[aria-label='DFS pages'] a:has-text('${name}')`); await p.waitForTimeout(300); };
const sideScroll = (p) => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
const pickSlate = async (p, text) => { await p.evaluate(() => scrollTo(0, 0)); await p.click("[data-testid=dfs-slate] [role=combobox]"); await p.locator("[role=option]", { hasText: text }).first().click(); await p.waitForSelector("[data-testid=dfs-slate-summary]"); await p.waitForTimeout(1200); };
const sel = async (p, testid, option) => { await p.locator(`[data-testid=${testid}]`).locator("xpath=..").click(); const o = typeof option === "string" ? p.locator(`li[role=option][data-value="${option}"]`) : p.getByRole("option", { name: option }).first(); await o.click(); await p.waitForTimeout(300); };
const options = async (p, testid) => { await p.locator(`[data-testid=${testid}]`).locator("xpath=..").click(); const t = await p.$$eval("li[role=option]", (os) => os.map((o) => o.textContent)); await p.keyboard.press("Escape"); await p.waitForTimeout(200); return t; };
const head = (p) => txt(p, "[data-testid=dfs-limits-head]");
const openBox = async (p) => { const t = p.locator("[data-testid=dfs-limits-toggle]"); if ((await t.getAttribute("aria-expanded")) !== "true") { await t.click(); await p.waitForTimeout(400); } };
const addPlayer = async (p, name) => { await p.fill("[data-testid=dfs-limit-add]", name); await p.waitForTimeout(300); await p.locator("li[role=option]", { hasText: name }).first().click(); await p.waitForTimeout(300); };
// the Build button gives way to a progress bar while a build runs, and the last lineups stay on the page until the new
// ones are ready: wait for the button to go and come back before reading anything
const build = async (p) => { const t0 = Date.now(); await p.click("[data-testid=dfs-go]"); await p.waitForSelector("[data-testid=dfs-go]", { state: "detached", timeout: 5000 }).catch(() => {});
  await p.waitForSelector("[data-testid=dfs-go]", { timeout: 900000 }); await p.waitForSelector("[data-testid=dfs-set], [data-testid=dfs-error]", { timeout: 60000 }); await p.waitForTimeout(300); return ((Date.now() - t0) / 1000).toFixed(1) + " s"; };
// every lineup on the page: [[spot, player], ...]
const lineups = (p) => p.$$eval("[data-testid=dfs-lineup]", (cs) => cs.map((c) => [...c.querySelectorAll("table tbody tr")].map((r) => [r.cells[0].textContent.trim(), r.cells[1].querySelector("b").textContent.trim()])));
const tally = (L) => { const e = {}, c = {}; L.forEach((l) => l.forEach(([spot, nm]) => { e[nm] = (e[nm] || 0) + 1; if (spot === "CPT") c[nm] = (c[nm] || 0) + 1; })); return { e, c, most: Math.max(0, ...Object.values(e)), mostC: Math.max(0, ...Object.values(c)) }; };
const warnings = (p) => p.$$eval("[data-testid=dfs-results] .MuiAlert-message, [data-testid=dfs-build] .MuiAlert-message", (xs) => xs.map((x) => x.textContent.replace(/\s+/g, " ")));
const open = async (b, o = {}) => { const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, ...o }); await serve(ctx); const p = await ctx.newPage(); const errs = [];
  p.on("pageerror", (e) => errs.push(String(e))); p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|favicon/.test(m.text())) errs.push(m.text()); });
  await p.goto(`http://app.local/${DIR}/index.html#dfs`); await p.waitForSelector("[data-testid=dfs-slate-summary]"); await p.waitForTimeout(1200); return { ctx, p, errs }; };

(async () => {
  const b = await chromium.launch();
  let { ctx, p, errs } = await open(b);
  await pickSlate(p, "Showdown");

  // 1. where the box is and when it shows
  await sel(p, "dfs-n", "1");
  check("with one lineup there is no Player limits box", !(await p.$("[data-testid=dfs-limits]")));
  await sel(p, "dfs-n", "10");
  check("with 10 lineups it shows, folded, and says no limit is set", (await p.$("[data-testid=dfs-limits]")) && (await p.locator("[data-testid=dfs-limits-toggle]").getAttribute("aria-expanded")) !== "true" && /^Player limits: none set$/.test(await head(p)) && /Set$/.test(await txt(p, "[data-testid=dfs-limits-toggle]")), await txt(p, "[data-testid=dfs-limits-toggle]"));
  const pos = await p.evaluate(() => { const y = (id) => { const e = document.querySelector(`[data-testid=${id}]`); return e ? Math.round(e.getBoundingClientRect().top + scrollY) : -1; }; const bx = document.querySelector("[data-testid=dfs-limits]"), bd = document.querySelector("[data-testid=dfs-build]"); return { inBuild: !!(bd && bd.contains(bx)), mode: y("dfs-mode"), box: y("dfs-limits"), go: y("dfs-go"), h: Math.round(document.querySelector("[data-testid=dfs-limits-toggle]").getBoundingClientRect().height) }; });
  check("it sits in the Build lineups step, under How to build and above the Build button, with a 44 px or taller row to tap", pos.inBuild && pos.mode < pos.box && pos.box < pos.go && pos.h >= 44, JSON.stringify(pos));
  const elsewhere = []; for (const n of ["Players", "My lineups", "Results"]) { await sub(p, n); if (await p.$("[data-testid=dfs-limits]")) elsewhere.push(n); } await sub(p, "Build");
  check("it is on the Build page only", elsewhere.length === 0, elsewhere.join(", "));

  // 2. setting limits
  await openBox(p);
  const pcts = await options(p, "dfs-limit-pct"), caps = await options(p, "dfs-limit-cpt");
  check("shares are offered as a share and a count of the 10 lineups, rounded down", pcts[0] === "No limit of mine" && pcts.includes("40% (4 of 10)") && pcts.includes("25% (2 of 10)") && pcts.includes("10% (1 of 10)"), pcts.join(" | "));
  check("Showdown: the same-captain limit is offered, 1 to 10", caps[0] === "No limit of mine" && /^1 \(a different captain in each\)$/.test(caps[1]) && caps.length === 11, caps.join(" | "));
  await sel(p, "dfs-limit-pct", "0.4"); await sel(p, "dfs-limit-cpt", "2"); await addPlayer(p, "Lamb");
  const h1 = await head(p);
  check("the heading states the limits in words", /^Player limits: any one player in at most 4 of 10, the same captain in at most 2, CeeDee Lamb captain at most 1$/.test(h1), h1);
  check("a player added on a Showdown starts as captain at most once, with no share limit", (await p.$$("[data-testid=dfs-limit-row]")).length === 1 && /CeeDee Lamb · WR DAL/.test(await txt(p, "[data-testid=dfs-limit-row]")));
  const whyFolded = !/Rebuilt 24 past/.test(await p.evaluate(() => document.querySelector("[data-testid=dfs-limits]").innerText));
  await p.locator("[data-testid=dfs-limits]").getByText("What limits did on past slates").click(); await p.waitForTimeout(400);
  const why = one(await p.evaluate(() => document.querySelector("[data-testid=dfs-limits]").innerText));
  check("the test note is folded; opened, it names the slates and says limits did not raise results", whyFolded && /Rebuilt 24 past DraftKings Showdown slates \(Weeks 12 and 13\)/.test(why) && /limits did not raise results on these slates/.test(why) && /not as an edge/.test(why), (why.match(/Rebuilt 24[^.]*\./) || [""])[0]);
  check("phone width: nothing scrolls sideways with the box open", !(await sideScroll(p)));
  await p.locator("[data-testid=dfs-limits]").screenshot({ path: path.join(OUT, "limits_phone_box.png") });

  // 3. the builds keep them. The page's lineups are read back and counted.
  let took = await build(p), L = await lineups(p), t = tally(L), used = await txt(p, "[data-testid=dfs-limits-used]");
  check("automatic build, 10 lineups: nobody is in more than 4, no captain more than twice, Lamb captain at most once", L.length === 10 && t.most <= 4 && t.mostC <= 2 && (t.c["CeeDee Lamb"] || 0) <= 1 && !(await p.$("[data-testid=dfs-error]")), `${took} · ${L.length} lineups · most-used player in ${t.most} · most-used captain ${t.mostC} · Lamb captain ${t.c["CeeDee Lamb"] || 0}`);
  check("the results say which limits were used", /^Your player limits: any one player in at most 4 of 10, the same captain in at most 2, CeeDee Lamb captain at most 1\.$/.test(used), used);
  const expo = await p.evaluate(() => { const e = [...document.querySelectorAll("[data-testid=dfs-set] p")].find((x) => /^Player exposure:/.test(x.textContent)); return e ? e.textContent : ""; }), counts = [...expo.matchAll(/ (\d+)\/10/g)].map((m) => +m[1]);
  check("the page's own exposure line agrees", counts.length > 0 && Math.max(...counts) <= 4, expo.slice(0, 200));
  await p.screenshot({ path: path.join(OUT, "limits_phone_results.png") });
  // leave a player out, never captain
  const topName = Object.entries(t.e).sort((x, y) => y[1] - x[1])[0][0], capName = Object.entries(t.c).sort((x, y) => y[1] - x[1])[0][0];
  await p.evaluate(() => document.querySelector("[data-testid=dfs-limits]").scrollIntoView({ block: "center" })); await openBox(p);
  const lambId = await p.$eval("[data-testid=dfs-limit-row] input[data-testid^=dfs-limit-ppct-]", (e) => e.getAttribute("data-testid").replace("dfs-limit-ppct-", ""));
  await sel(p, `dfs-limit-ppct-${lambId}`, "0");
  if (capName !== "CeeDee Lamb") { await addPlayer(p, capName); const ids = await p.$$eval("[data-testid=dfs-limit-row] input[data-testid^=dfs-limit-pcpt-]", (es) => es.map((e) => e.getAttribute("data-testid").replace("dfs-limit-pcpt-", ""))); await sel(p, `dfs-limit-pcpt-${ids.find((i) => i !== lambId)}`, "0"); }
  const h2 = await head(p);
  check("the heading follows: one player left out, one never captain", /CeeDee Lamb left out/.test(h2) && (capName === "CeeDee Lamb" || new RegExp(`${capName} never captain`).test(h2)), h2);
  const held = () => !t.e["CeeDee Lamb"] && (capName === "CeeDee Lamb" || !t.c[capName]), say = () => `${took} · ${L.length} lineups · most-used player in ${t.most} · most-used captain ${t.mostC} · Lamb in ${t.e["CeeDee Lamb"] || 0} · ${capName} captain ${t.c[capName] || 0}`;
  for (const [mode, label] of [[/I'll set goal and risk/, "set goal and risk yourself"], [/Build styles/, "build styles"]]) { await sel(p, "dfs-mode", mode); took = await build(p); L = await lineups(p); t = tally(L);
    check(`${label}, 10 lineups: Lamb is in no lineup and ${capName} is never captain; the other limits still hold`, L.length === 10 && held() && t.most <= 4 && t.mostC <= 2 && /CeeDee Lamb left out/.test(await txt(p, "[data-testid=dfs-limits-used]")), say()); }
  await sel(p, "dfs-mode", /Game scripts/); await sel(p, "dfs-n", "5"); took = await build(p); L = await lineups(p); t = tally(L); const usedS = await txt(p, "[data-testid=dfs-limits-used]");
  check(`game scripts, 5 lineups: nobody is in more than 2 (40% of 5), no captain more than twice, Lamb left out, ${capName} never captain`, L.length === 5 && held() && t.most <= 2 && t.mostC <= 2, say());
  check("a game-script build also says which limits were used (added at the merge)", /^Your player limits: any one player in at most 2 of 5, the same captain in at most 2, CeeDee Lamb left out/.test(usedS), usedS);
  await sel(p, "dfs-mode", /Builder decides/); await sel(p, "dfs-n", "10");

  // 4. limits nothing can meet: fewer lineups and a reason, never a looser limit
  await p.evaluate(() => document.querySelector("[data-testid=dfs-limits]").scrollIntoView({ block: "center" })); await openBox(p);
  await p.click("[data-testid=dfs-limit-clear]"); await p.waitForTimeout(300);
  check("Clear all limits empties the box", /^Player limits: none set$/.test(await head(p)) && (await p.$$("[data-testid=dfs-limit-row]")).length === 0);
  await sel(p, "dfs-n", "20"); await openBox(p); await sel(p, "dfs-limit-pct", "0.1");
  check("with 20 lineups, 10% reads as 2 of 20", /^Player limits: any one player in at most 2 of 20$/.test(await head(p)), await head(p));
  took = await build(p); L = await lineups(p); t = tally(L); const w = await warnings(p);
  check("10% of 20: fewer than 20 lineups, nobody in more than 2, and a note says the limits are why", L.length > 0 && L.length < 20 && t.most <= 2 && w.some((x) => /could be built from this slate with these locks and exclusions and your player limits \(any one player in at most 2 of 20\)/.test(x)), `${took} · ${L.length} lineups · most-used player in ${t.most} · ${w.find((x) => /player limits/.test(x)) || "no note"}`);

  // 5. kept while moving around, not across slates' players, not on the device
  await p.evaluate(() => document.querySelector("[data-testid=dfs-limits]").scrollIntoView({ block: "center" })); await openBox(p); await sel(p, "dfs-limit-pct", "0.5"); await addPlayer(p, "Lamb");
  await sub(p, "Players"); await sub(p, "Build");
  check("limits are kept while moving between the DFS pages", /any one player in at most 10 of 20, CeeDee Lamb captain at most 1/.test(await head(p)), await head(p));
  await pickSlate(p, "Classic"); await sel(p, "dfs-n", "10");
  const hC = await head(p); await openBox(p);
  check("Classic slate: no captain limit is offered, and a player who is not on this slate is not listed or counted", !(await p.$("[data-testid=dfs-limit-cpt]")) && /^Player limits: any one player in at most 5 of 10/.test(hC) && !/captain/.test(hC), hC);
  await addPlayer(p, "Charbonnet");
  check("a player added on a Classic slate starts at 50%", /Zach Charbonnet in at most 5$/.test(await head(p)), await head(p));
  took = await build(p); L = await lineups(p); t = tally(L);
  check("Classic, automatic, 10 lineups: nobody is in more than 5", L.length === 10 && t.most <= 5 && /Your player limits: any one player in at most 5 of 10/.test(await txt(p, "[data-testid=dfs-limits-used]")), `${took} · most-used player in ${t.most}`);
  // one lineup for each contest: the share is of the contests picked
  await pickSlate(p, "Showdown"); await sel(p, "dfs-mode", /One lineup for each/i);
  const nPicked = +((await txt(p, "[data-testid=dfs-multi]")).match(/Picked (\d+) of/) || [0, 0])[1]; await openBox(p); const pm = await options(p, "dfs-limit-pct");
  check("one lineup for each contest: the box shows and counts shares of the contests picked", nPicked >= 2 && pm.some((x) => new RegExp(` of ${nPicked}\\)$`).test(x)), `${nPicked} picked · ${pm.slice(1, 4).join(" | ")}`);
  await sel(p, "dfs-limit-pct", "0.7"); took = await build(p); L = await lineups(p); t = tally(L); const lim3 = Math.max(1, Math.floor(0.7 * nPicked + 1e-9)), lamb3 = t.c["CeeDee Lamb"] || 0;
  check(`one lineup for each of ${nPicked} contests at 70%: nobody is in more than ${lim3}, Lamb captain at most once`, L.length === nPicked && t.most <= lim3 && lamb3 <= 1 && /Your player limits:/.test(await txt(p, "[data-testid=dfs-limits-used]")), `${took} · most-used player in ${t.most} · ${await txt(p, "[data-testid=dfs-limits-used]")}`);
  await p.reload(); await p.waitForSelector("[data-testid=dfs-slate-summary]"); await p.waitForTimeout(1200); await pickSlate(p, "Showdown"); await sel(p, "dfs-mode", /Builder decides/); await sel(p, "dfs-n", "10");
  const afterReload = (await p.$("[data-testid=dfs-limits-head]")) ? await head(p) : "(box not shown)";
  check("limits are not saved on the device: after a reload none is set", /none set|not shown/.test(afterReload), afterReload);
  check("no page errors on the phone run", errs.length === 0, errs.slice(0, 3).join(" | "));
  await ctx.close();

  // 6. Your contests tonight: limits set in the box reach the plan
  ({ ctx, p, errs } = await open(b)); await pickSlate(p, "Showdown"); await sel(p, "dfs-n", "10"); await openBox(p); await sel(p, "dfs-limit-pct", "0.4"); await addPlayer(p, "Lamb");
  await p.evaluate(() => scrollTo(0, 0)); await p.click("[data-testid=dfs-night-pick]"); await p.waitForSelector("[data-testid=dfs-night-list]");
  const labels = await p.$$eval("[data-testid=dfs-night-list] label", (ls) => ls.map((l) => l.textContent));
  const singles = labels.map((l, i) => [l, i]).filter(([l]) => /single entry/.test(l)), multis = labels.map((l, i) => [l, i, +(l.match(/(\d+) max/) || [0, 0])[1]]).filter((x) => x[2] >= 5);
  for (const [, i] of [singles[0], singles[singles.length - 1], multis[0]].filter(Boolean)) await p.locator("[data-testid=dfs-night-list] label").nth(i).click();
  await p.click("[data-testid=dfs-night-pick]"); await p.waitForTimeout(300);
  const t0 = Date.now(); await p.click("[data-testid=dfs-night-go]"); await p.waitForSelector("[data-testid=dfs-night-card], [data-testid=dfs-night-error]", { timeout: 900000 });
  const plan = await txt(p, "[data-testid=dfs-night-plan]"), nl = await txt(p, "[data-testid=dfs-night-limits]"), gs = await txt(p, "[data-testid=dfs-night-gpp-set]");
  check("tonight's plan: the single-entry lineups say the limits held as one set", /Single-entry lineups, as one set: your player limits held \(any one player in at most 1 of 2, CeeDee Lamb captain at most 1\)/.test(nl), nl || plan.slice(0, 200));
  check("tonight's plan: the multi-entry contest's card names the limits", multis.length ? /Your player limits: any one player in at most \d+ of \d+, CeeDee Lamb captain at most 1\./.test(gs) : true, `${((Date.now() - t0) / 1000).toFixed(1)} s · ${gs.slice(0, 260)}`);
  const nightCards = await p.$$eval("[data-testid=dfs-night-card]", (cs) => cs.map((c) => c.textContent.replace(/\s+/g, " ")));
  check("tonight's plan builds with no error", nightCards.length >= 2 && !(await p.$("[data-testid=dfs-night-error]")), `${nightCards.length} cards`);
  check("no page errors on the tonight run", errs.length === 0, errs.slice(0, 3).join(" | "));
  await ctx.close();

  // 7. wide screen
  ({ ctx, p, errs } = await open(b, { viewport: { width: 1280, height: 900 } })); await pickSlate(p, "Showdown"); await sel(p, "dfs-n", "10"); await openBox(p); await sel(p, "dfs-limit-pct", "0.4"); await sel(p, "dfs-limit-cpt", "2"); await addPlayer(p, "Lamb");
  const wide = await p.evaluate(() => { const r = document.querySelector("[data-testid=dfs-limits]").getBoundingClientRect(), bd = document.querySelector("[data-testid=dfs-build]").getBoundingClientRect(); return { w: Math.round(r.width), inside: r.left >= bd.left - 1 && r.right <= bd.right + 1 }; });
  check("1280 px: the box stays inside the Build step and nothing scrolls sideways", wide.inside && !(await sideScroll(p)), JSON.stringify(wide));
  await p.locator("[data-testid=dfs-limits]").screenshot({ path: path.join(OUT, "limits_wide_box.png") });
  check("no page errors on the wide run", errs.length === 0, errs.slice(0, 3).join(" | "));
  await b.close();
  const bad = res.filter((x) => !x).length; console.log(`\n${res.length - bad} of ${res.length} checks passed`); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
