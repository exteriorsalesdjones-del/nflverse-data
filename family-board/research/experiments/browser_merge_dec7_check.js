// Merge check (Mon Dec 7 2026): the other session's work of that day ("Your contests tonight", one lineup for each
// contest, the stack rule in the automatic build, the narrowed missed-games rule) inside the four-page DFS layout.
// It checks that each piece is where the layout puts it and still does its job in the browser. It does not judge a
// projection or a lineup's quality (tests/dfs.test.js and the replay scripts do that).
//   ROOT=<test root> DIR=<built page + today's live data> DIR2=<built page + the Week 12 test data with missed games>
//   OUT=<folder for screenshots> node research/experiments/browser_merge_dec7_check.js
// DIR needs a Showdown slate and a Classic slate with imported tournaments (the live data of Dec 7 has both).
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const ROOT = process.env.ROOT, DIR = process.env.DIR || "livenow", DIR2 = process.env.DIR2 || "dfs2", OUT = process.env.OUT || ".", TYPES = { ".html": "text/html", ".json": "application/json", ".js": "text/javascript" };
const serve = (ctx) => ctx.route("http://app.local/**", (route) => { const f = path.join(ROOT, decodeURIComponent(new URL(route.request().url()).pathname)); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: "" }); return route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || "application/octet-stream", body: fs.readFileSync(f) }); });
const res = []; const check = (n, ok, d = "") => { res.push(!!ok); console.log((ok ? "PASS " : "FAIL ") + n + (d ? " — " + String(d).slice(0, 420) : "")); };
const one = (s) => (s || "").replace(/\s+/g, " ").trim();
const txt = async (p, sel) => one(await p.textContent(sel).catch(() => ""));
const sub = async (p, name) => { await p.click(`nav[aria-label='DFS pages'] a:has-text('${name}')`); await p.waitForTimeout(300); };
const sideScroll = (p) => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
const pickSlate = async (p, text) => { await p.evaluate(() => scrollTo(0, 0)); await p.click("[data-testid=dfs-slate] [role=combobox]"); await p.locator("[role=option]", { hasText: text }).first().click(); await p.waitForSelector("[data-testid=dfs-slate-summary]"); await p.waitForTimeout(1200); };
const pickMode = async (p, name) => { await p.locator("[data-testid=dfs-mode]").locator("xpath=..").click(); await p.getByRole("option", { name }).first().click(); await p.waitForTimeout(300); };
const openMore = async (p) => { const m = p.locator("[data-testid=dfs-more]"); if ((await m.getAttribute("aria-expanded")) !== "true") { await m.click(); await p.waitForTimeout(400); } };
const snack = async (p) => one(await p.locator(".MuiSnackbarContent-message").last().textContent().catch(() => ""));
const cards = (p) => p.$$eval("[data-testid=dfs-night-card]", (cs) => cs.map((c) => c.textContent.replace(/\s+/g, " ")));
const leads = (c) => [...c.matchAll(/([A-Z][\w.' -]+?) captain with/g)].map((m) => m[1].replace(/^.*(shootout|game|runs|tonight) ?/, "").replace(/^\d+\.\s*/, "").trim());
const open = async (b, dir, o = {}) => { const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, ...o }); await serve(ctx); const p = await ctx.newPage(); const errs = [];
  p.on("pageerror", (e) => errs.push(String(e))); p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|favicon/.test(m.text())) errs.push(m.text()); });
  await p.goto(`http://app.local/${dir}/index.html#dfs`); await p.waitForSelector("[data-testid=dfs-slate-summary]"); await p.waitForTimeout(1200); return { ctx, p, errs }; };

(async () => {
  const b = await chromium.launch();
  let { ctx, p, errs } = await open(b, DIR);

  // 1. where "Your contests tonight" sits
  await pickSlate(p, "Showdown");
  const order = await p.evaluate(() => ["dfs-slate", "dfs-night", "dfs-contest", "dfs-spotlight", "dfs-build"].map((id) => { const e = document.querySelector(`[data-testid=${id}]`); return e ? Math.round(e.getBoundingClientRect().top + scrollY) : -1; }));
  check("Build page, phone: slate, then Your contests tonight, then contest, players to know, build", order.every((y) => y >= 0) && order.every((y, i) => !i || y > order[i - 1]), order.join(" < "));
  const nightIdle = await txt(p, "[data-testid=dfs-night]");
  check("it points at the layout's own steps, not at step numbers from the old page", /use the Contest and Build steps below/.test(nightIdle) && !/steps 2 and 3/.test(nightIdle), nightIdle.slice(0, 200));
  const idleH = await p.evaluate(() => Math.round(document.querySelector("[data-testid=dfs-night]").getBoundingClientRect().height));
  check("before any contest is loaded it is a short section (three buttons and a hint)", idleH < 420 && (await p.$$("[data-testid=dfs-night] button, [data-testid=dfs-night] label[role=button], [data-testid=dfs-night] .MuiButton-root")).length <= 4, `${idleH}px tall`);
  const elsewhere = []; for (const n of ["Players", "My lineups", "Results"]) { await sub(p, n); if (await p.$("[data-testid=dfs-night]")) elsewhere.push(n); } await sub(p, "Build");
  check("it is on the Build page only", elsewhere.length === 0, elsewhere.join(", "));

  // 2. three single-entry contests from the lobby list
  await p.click("[data-testid=dfs-night-pick]"); await p.waitForSelector("[data-testid=dfs-night-list]");
  const labels = await p.$$eval("[data-testid=dfs-night-list] label", (ls) => ls.map((l) => l.textContent));
  const singles = labels.map((l, i) => [l, i]).filter(([l]) => /single entry/.test(l)), multis = labels.map((l, i) => [l, i]).filter(([l]) => /(\d+) max/.test(l) && +l.match(/(\d+) max/)[1] >= 3);
  check("the lobby list offers this slate's tournaments, single-entry and multi-entry", singles.length >= 3 && multis.length >= 1, `${labels.length} listed, ${singles.length} single entry, ${multis.length} with 3+ entries each`);
  const picks = [singles[0], singles[Math.floor(singles.length / 2)], singles[singles.length - 1]];
  for (const [, i] of picks) await p.locator("[data-testid=dfs-night-list] label").nth(i).click();
  await p.click("[data-testid=dfs-night-pick]"); await p.waitForTimeout(300);
  const why = await p.$$eval("[data-testid=dfs-night-why]", (ws) => ws.map((x) => x.textContent));
  check("each contest gets a risk level with its reason, and says when the payout is assumed", why.length === 3 && why.every((w) => /^(Safer|Balanced|Bold): /.test(w) && /payout/.test(w)), why[0]);
  let t0 = Date.now(); await p.click("[data-testid=dfs-night-go]"); await p.waitForSelector("[data-testid=dfs-night-card], [data-testid=dfs-night-error]", { timeout: 600000 });
  let cs = await cards(p); const lead = cs.map((c) => (c.match(/([A-Z][\w.' -]+?) captain with/) || [])[1]);
  check("one build gives each single-entry contest its own lineup with its own captain", cs.length === 3 && new Set(lead).size === 3 && !(await p.$("[data-testid=dfs-night-error]")), `${((Date.now() - t0) / 1000).toFixed(1)} s · captains: ${lead.join(", ")}`);
  check("every lineup is within the cap and says how many players it shares with the others", cs.every((c) => { const m = c.match(/\$([\d,]+) (?:\(|·)/); return m && +m[1].replace(/,/g, "") <= 50000 && /shares at most \d players with your other lineups tonight/.test(c); }), (cs[0].match(/\$[\d,]+[^·]*· [\d.]+ projected[^B]*/) || [""])[0]);
  const sheet = await txt(p, "[data-testid=dfs-night-sheet]");
  check("tonight's sheet gives the lock time, the inactives time and every lineup", /3 lineups in 3 contests\. Lineups lock at .* ET\. Teams name their inactive players about 90 minutes before kickoff: check at .* ET\./.test(sheet) && lead.every((n) => sheet.includes(n + " (CPT)")), sheet.slice(0, 190));
  const nightAll = await txt(p, "[data-testid=dfs-night]");
  check("honest wording is kept: simulated rates are not odds, and nothing is entered on DraftKings", /rough guides, not odds/.test(nightAll) && /Nothing is entered until DraftKings confirms it/.test(nightAll));
  await p.locator("[data-testid=dfs-night]").screenshot({ path: `${OUT}/merge_night_phone.png` });

  // 3. Bolder / Safer. Each needs a lineup with a higher ceiling (floor) that stays apart from the other contests'
  //    lineups, so a press can truthfully find none. Since Dec 13 two of these three lineups are the lead-back and the
  //    low-scoring one, and on the Dec 7 data the bolder lineup for the first card is also the highest-floor one left.
  //    So: a press either swaps and says so, or changes nothing and says none is left; Safer must swap on some card.
  const press = async (card, dir) => { const word = dir === "bold" ? "bolder" : "safer", was = (await cards(p))[card];
    await p.locator("[data-testid=dfs-night-card]").nth(card).locator(`[data-testid=dfs-night-${word}]`).click(); await p.waitForTimeout(1500);
    const now = (await cards(p))[card], msg = await snack(p);
    return { msg, swapped: now !== was && new RegExp(`Swapped in a ${word} lineup`).test(msg), none: now === was && new RegExp(`No ${word} lineup left that stays apart`).test(msg) }; };
  const bold = await press(0, "bold"), safes = [await press(0, "safe")];
  for (let c = 1; c < 3 && !safes.some((t) => t.swapped); c++) safes.push(await press(c, "safe"));
  check("Bolder swaps that contest's lineup and says so", bold.swapped, bold.msg);
  check("Safer swaps a lineup and says so, or changes nothing and says none is left; it does swap on one of tonight's cards", safes.every((t) => t.swapped || t.none) && safes.some((t) => t.swapped), safes.map((t) => t.msg).join(" / "));

  // 4. widths
  const wide = []; for (const w of [320, 820, 1440, 390]) { await p.setViewportSize({ width: w, height: 844 }); await p.waitForTimeout(350); if (await sideScroll(p)) wide.push(w); if (w === 1440) await p.screenshot({ path: `${OUT}/merge_night_desktop.png`, fullPage: false }); }
  check("no sideways scroll at 320, 390, 820 or 1440 px with the plan on screen", wide.length === 0, wide.join(", "));
  const tiny = await p.$$eval("[data-testid=dfs-night] button, [data-testid=dfs-night] [role=combobox], [data-testid=dfs-night] label", (els) => els.map((e) => { const r = e.getBoundingClientRect(); return [e.textContent.trim().slice(0, 24), Math.round(r.height)]; }).filter((x) => x[1] > 0 && x[1] < 24));
  const noName = await p.$$eval("[data-testid=dfs-night] button, [data-testid=dfs-night] input:not([type=hidden]):not([type=file]), [data-testid=dfs-night] [role=combobox]", (els) => els.filter((e) => { const r = e.getBoundingClientRect(); if (!r.width && !(e.parentElement && e.parentElement.getBoundingClientRect().width)) return false; const lb = e.getAttribute("aria-labelledby"); const n = e.getAttribute("aria-label") || (lb && lb.split(" ").map((i) => (document.getElementById(i) || {}).textContent || "").join("")) || (e.closest("label") || {}).textContent || (e.id && (document.querySelector(`label[for="${e.id}"]`) || {}).textContent) || (e.tagName !== "INPUT" && e.textContent) || ""; return !String(n).trim(); }).map((e) => e.outerHTML.slice(0, 90)));
  check("every control in the section has a name and none is under 24 px tall", tiny.length === 0 && noName.length === 0, JSON.stringify(tiny.slice(0, 3)) + " " + noName.slice(0, 2).join(" | "));

  // 5. saving with no database (the test page has none): a plain message, nothing thrown
  await p.click("[data-testid=dfs-night-save]"); await p.waitForTimeout(800);
  check("Save all with no sign-in says so and writes nothing", /Sign in to save lineups/.test(await snack(p)), await snack(p));

  // 6. a multi-entry contest: three lineups go around the game scripts
  await p.click("[data-testid=dfs-night-pick]"); await p.waitForSelector("[data-testid=dfs-night-list]"); await p.locator("[data-testid=dfs-night-list] label").nth(multis[0][1]).click(); await p.click("[data-testid=dfs-night-pick]"); await p.waitForTimeout(300);
  await p.locator("[data-testid=dfs-night-n]").first().locator("xpath=..").click(); await p.getByRole("option", { name: "3", exact: true }).click(); await p.waitForTimeout(400);
  const gpp = await txt(p, "[data-testid=dfs-night-gpp]");
  check("asking for three lineups in it shows the game scripts, the captains to avoid and why", /Game scripts \(\d picked; 3 lineups go around them in turn\)/.test(gpp) && /Captains to avoid/.test(gpp) && /can't be estimated|most-owned captains/.test(gpp), gpp.slice(0, 160));
  await p.click("[data-testid=dfs-night-go]"); await p.waitForFunction(() => document.querySelectorAll("[data-testid=dfs-night-card]").length === 4 || document.querySelector("[data-testid=dfs-night-error]"), null, { timeout: 600000 });
  cs = await cards(p); const mc = cs.find((c) => /1\. .*2\. .*3\. /.test(c)) || ""; const ml = [...mc.matchAll(/\d\. [^$]*?([A-Z][\w.' -]+?) captain with/g)].map((m) => m[1].split(/shootout|controls the game|low-scoring game/).pop().trim());
  check("that contest gets three script lineups, each with its own captain; the single-entry ones keep theirs", cs.length === 4 && ml.length === 3 && new Set(ml).size === 3 && /if the script happens/.test(mc) && /As a set: at least one of the 3 reached the top 1%/.test(mc), `captains: ${ml.join(", ")}`);

  // 7. "One lineup for each of my contests" as a way to build, and the Build bar
  await pickMode(p, "One lineup for each of my contests");
  const multiBox = await txt(p, "[data-testid=dfs-multi]"), nPicked = +(multiBox.match(/Picked (\d+) of/) || [0, 0])[1];
  check("the build step offers one lineup for each contest and lists the tournaments", nPicked >= 2 && /tournaments on this slate/.test(multiBox), multiBox.slice(0, 120));
  check("its long test note is folded, not spread on the page", !/On 24 past Showdowns/.test(await p.evaluate(() => document.querySelector("[data-testid=dfs-multi]").innerText)) && (await p.locator("[data-testid=dfs-multi]").getByText("How this works and how it was tested").count()) === 1);
  await p.locator("[data-testid=dfs-multi]").getByText("How this works and how it was tested").click(); await p.waitForTimeout(400);
  check("opened, it gives the replay result with its cost", /best of the three lineups reached 77% of the best possible score, against 73%/.test(await p.evaluate(() => document.querySelector("[data-testid=dfs-multi]").innerText)) && /That is the cost of spreading out/.test(multiBox));
  const goText = await txt(p, "[data-testid=dfs-go]"); const bar = await txt(p, "[data-testid=dfs-buildbar]");
  check("the Build button counts the picked contests at once, with no box ticked first, and the Build bar agrees", new RegExp(`Build ${nPicked} lineups, one for each contest`).test(goText) && !(await p.locator("[data-testid=dfs-go]").isDisabled()) && (!bar || new RegExp(`${nPicked} lineups, one for each contest`).test(bar)), `${goText} | bar: ${bar.slice(0, 90) || "(not on screen: the button is)"}`);
  t0 = Date.now(); await p.click("[data-testid=dfs-go]"); await p.waitForSelector("[data-testid=dfs-set], [data-testid=dfs-error]", { timeout: 600000 });
  const multiLine = await txt(p, "[data-testid=dfs-multi-line]"), nLu = (await p.$$("[data-testid=dfs-lineup]")).length, chips = (await p.$$("[data-testid=dfs-for-chip]")).length;
  check("the build gives one lineup per picked contest, each marked with its contest", nLu === nPicked && chips === nPicked && new RegExp(`One lineup for each of ${nPicked} contests`).test(multiLine), `${nLu} lineups in ${((Date.now() - t0) / 1000).toFixed(1)} s · ${multiLine.slice(0, 150)}`);
  const titles = await p.evaluate(() => [...document.querySelectorAll("main h3, main h2")].map((e) => e.textContent.trim()).filter((t) => /^\d\. /.test(t)));
  check("step numbers follow the layout: lineups are step 5", titles.includes("4. Build lineups") && titles.includes("5. Lineups"), titles.join(" | "));
  await sub(p, "My lineups"); await sub(p, "Build");
  check("the lineups are still there after a visit to another DFS page", (await p.$$("[data-testid=dfs-lineup]")).length === nLu);

  // 7b. the picks belong to their slate: another slate gets its own first picks, and going back keeps what was ticked
  await p.evaluate(() => scrollTo(0, 0)); await pickMode(p, "One lineup for each of my contests");
  const firstLabel = p.locator("[data-testid=dfs-multi] label").first(); await firstLabel.click(); await p.waitForTimeout(300);
  const showPicked = +((await txt(p, "[data-testid=dfs-multi]")).match(/Picked (\d+) of/) || [0, -1])[1];
  await pickSlate(p, "Classic"); const cBox = await txt(p, "[data-testid=dfs-multi]"), cPicked = +(cBox.match(/Picked (\d+) of/) || [0, -1])[1], cGo = await txt(p, "[data-testid=dfs-go]");
  check("a change of slate gives that slate its own first picks, and the button counts them", cPicked >= 2 && new RegExp(`Build ${cPicked} lineups, one for each contest`).test(cGo), `${cBox.slice(0, 60)} | ${cGo}`);
  await pickSlate(p, "Showdown"); const backPicked = +((await txt(p, "[data-testid=dfs-multi]")).match(/Picked (\d+) of/) || [0, -2])[1];
  check("going back to the first slate keeps what was ticked there", backPicked === showPicked && showPicked === nPicked - 1, `${nPicked} at first, ${showPicked} after unticking one, ${backPicked} after coming back`);

  // 8. the stack rule: a Classic choice in the automatic build, under More settings, its measurements folded
  await pickMode(p, "Builder decides for this contest"); await openMore(p);
  check("on a Showdown slate there is no stack rule", (await p.$("[data-testid=dfs-stack]")) === null);
  await pickSlate(p, "Classic"); await openMore(p);
  const stackBox = p.locator("[data-testid=dfs-more-box]");
  check("on a Classic slate the automatic build has the stack rule under More settings, builder decides by default", (await p.locator("[data-testid=dfs-stack]").inputValue()) === "none" && /Applies to the aggressive and highest-ceiling lineups the builder makes\./.test(await txt(p, "[data-testid=dfs-more-box]")));
  check("its measurements are folded", !/Rebuilt on 7 past Classic slates/.test(await stackBox.evaluate((e) => e.innerText)));
  await stackBox.getByText("What stacks did on real results").click(); await p.waitForTimeout(400);
  const sm = await txt(p, "[data-testid=dfs-stack-measured]");
  check("opened, they give the replay on real results and why the default stays", /Rebuilt on 7 past Classic slates \(Weeks 12 and 13\) and scored with real points, 420 lineups per choice/.test(sm) && /so letting it decide stays the default/.test(sm) && /Measured on real results/.test(sm), sm.slice(0, 150));
  await p.locator("[data-testid=dfs-stack]").locator("xpath=..").click(); await p.getByRole("option", { name: "Quarterback + 2 of his pass catchers" }).click(); await p.waitForTimeout(300);
  check("choosing a rule shows in the More settings count", /More settings \(1 changed\)/.test(await txt(p, "[data-testid=dfs-more]")), await txt(p, "[data-testid=dfs-more]"));
  await p.click("[data-testid=dfs-go]"); await p.waitForSelector("[data-testid=dfs-set], [data-testid=dfs-error]", { timeout: 600000 });
  const stacked = await p.$$eval("[data-testid=dfs-lineup]", (ls) => ls.map((l) => l.textContent.replace(/\s+/g, " ")));
  check("an automatic build with the rule on still builds five valid lineups", stacked.length === 5 && !(await p.$("[data-testid=dfs-error]")), `${stacked.length} lineups`);
  check("no page errors on the live data", errs.length === 0, errs.join(" | ")); await ctx.close();

  // 9. the missed-games rule on the Week 12 test data: two or more missed games are left out, one is a flag only
  ({ ctx, p, errs } = await open(b, DIR2)); await pickSlate(p, "Classic · Main");
  const head = await p.evaluate(() => { const e = document.querySelector("[data-testid=dfs-back-line]"); return e ? e.innerText.split("\n")[0] : ""; });
  check("the slate step has one line for missed games that names who is left out, with its switch", /^Missed games: left out: .+; \d+ back, a flag only/.test(head) && (await p.locator("[data-testid=dfs-missout]").isChecked()), head);
  await p.locator("[data-testid=dfs-back-line]").getByText("Details").click(); await p.waitForTimeout(400);
  const back = await txt(p, "[data-testid=dfs-back-line]"), outPart = (back.match(/not on this week's injury report: left out: (.*?)\.The switch/) || ["", ""])[1], flagPart = (back.match(/Back from missed games: (.*?)\. In real results/) || ["", ""])[1];
  const missedOf = (s) => [...s.matchAll(/missed (\d+)\)/g)].map((m) => +m[1]);
  check("everyone left out missed two or more games; a player who missed one stays in, flagged", missedOf(outPart).length >= 1 && missedOf(outPart).every((n) => n >= 2) && missedOf(flagPart).includes(1), `left out: ${outPart} | flagged: ${flagPart}`);
  check("the note gives the 2+ numbers and the one-game number, and how to switch it off", /players like these \(61 player-weeks\) played 20% of the time/.test(back) && /cut the projection miss from 10\.1 to 2\.4 points per player/.test(back) && /missed only one game stays in and is flagged \(41% of those played\)/.test(back) && /Switch it off when you know he plays/.test(back), (back.match(/In Weeks 1 to 13[^.]*\.[^.]*\./) || [""])[0]);
  const withP = await txt(p, "[data-testid=dfs-slate-summary]");
  await p.locator("[data-testid=dfs-missout]").click(); await p.waitForTimeout(900);
  const head2 = await p.evaluate(() => document.querySelector("[data-testid=dfs-back-line]").innerText.split("\n")[0]);
  check("switching it off puts them back and the line says so", /nobody left out \(the switch is off\)/.test(head2) && /not left out \(the switch is off\)/.test(await txt(p, "[data-testid=dfs-missed-line]")), head2);
  await p.reload(); await p.waitForSelector("[data-testid=dfs-slate-summary]"); await p.waitForTimeout(1200); await pickSlate(p, "Classic · Main");
  check("the switch is not remembered: a new visit leaves them out again", await p.locator("[data-testid=dfs-missout]").isChecked());
  check("no page errors on the test data", errs.length === 0, errs.join(" | ")); await ctx.close();

  const ok = res.filter(Boolean).length; console.log(`${ok} of ${res.length} checks passed`); await b.close(); process.exit(ok === res.length ? 0 : 1);
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
