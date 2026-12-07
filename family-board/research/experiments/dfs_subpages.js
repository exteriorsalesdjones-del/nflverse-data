// Browser-check helper for the DFS layout of Dec 7 2026. The older checks (runs 12 to 18) were written for one long DFS
// page. Since then the tab has four sub-pages (Build, Players, My lineups, Results) and some settings sit in folds
// (More settings, the contest's fee and payouts, the contest finder, "Why" notes). wrap(page) returns the same page,
// except that before an element is used, the helper goes to the sub-page that holds it and opens the fold around it,
// as a person would. The checks themselves stay as written.
//   const NAV = require("<repo>/family-board/research/experiments/dfs_subpages.js"); const p = NAV.wrap(await ctx.newPage());
// - A selector naming a data-testid that exists on one sub-page only goes to that sub-page first (table below).
// - An action (click, fill, read a value...) on something not on the current sub-page looks for it on the other three.
//   Checks that something is absent ($, $$, count, isVisible) are answered where the check already is.
// - Clicking the old "dfs-pool-toggle" (the player list used to be folded) goes to the Players page instead.

const PAGES = { build: ["#dfs", "Build"], players: ["#dfs-players", "Players"], mine: ["#dfs-mine", "My lineups"], results: ["#dfs-results", "Results"] };
const ONLY = {
  players: [/^dfs-pool(-list|-toggle|-sort)?$/, /^dfs-upload-proj$/, /^dfs-hidden$/, /^dfs-hv-/],
  mine: [/^dfs-mine(-|$)/, /^dfs-saved/, /^dfs-set-scored$/, /^dfs-swap(-fix)?$/, /^dfs-scored$/],
  results: [/^dfs-learn/, /^dfs-win-/, /^dfs-report/],
  build: [/^dfs-go$/, /^dfs-intro$/, /^dfs-results$/, /^dfs-room$/, /^dfs-score-rule/, /^dfs-stack/, /^dfs-inj-line$/, /^dfs-qcut$/, /^dfs-wind-line$/, /^dfs-wcut$/,
    /^dfs-props-/, /^dfs-back-line$/, /^dfs-rules$/, /^dfs-slate-games/, /^dfs-style/, /^dfs-spread-limit$/, /^dfs-ownlimit$/, /^dfs-ownfield$/, /^dfs-leverage$/,
    /^dfs-top3$/, /^dfs-player-pool$/, /^dfs-around/, /^dfs-contest/, /^dfs-cost$/, /^dfs-upload-entries$/, /^dfs-fit-line$/, /^dfs-finder$/, /^dfs-fee/, /^dfs-max/,
    /^dfs-have$/, /^dfs-kind$/, /^dfs-field$/, /^dfs-lineup/, /^dfs-why$/, /^dfs-dup-line$/, /^dfs-edited-/, /^dfs-own-line$/, /^dfs-script/, /^dfs-auto-/, /^dfs-edit/,
    /^dfs-swap-err$/, /^dfs-built-for$/, /^dfs-diversity$/, /^dfs-export/, /^dfs-pairs$/, /^dfs-rescore/, /^dfs-save$/, /^dfs-set$/, /^dfs-best-/, /^dfs-spot/, /^dfs-mode$/,
    /^dfs-n$/, /^dfs-goal$/, /^dfs-onerb$/, /^dfs-nodstqb$/, /^dfs-single-rules$/, /^dfs-more/, /^dfs-build$/, /^dfs-risk/, /^dfs-value/],
};
const pageOf = (id) => Object.keys(ONLY).find((k) => ONLY[k].some((re) => re.test(id))) || null;
const idsIn = (sel) => (typeof sel === "string" ? [...sel.matchAll(/data-testid[\^*$]?=["']?([a-z0-9-]+)/g)].map((m) => m[1]) : []);
const onDfs = (p) => p.evaluate(() => /^#dfs(-|$)/.test(location.hash) && !!document.querySelector("nav[aria-label='DFS pages']")).catch(() => false);

async function go(p, which) {
  const [hash, name] = PAGES[which];
  if (!(await onDfs(p)) || (await p.evaluate(() => location.hash)) === hash) return;
  await p.click(`nav[aria-label='DFS pages'] a:has-text('${name}')`); await p.waitForFunction((h) => location.hash === h, hash); await p.waitForTimeout(200);
}
const here = (p) => p.evaluate(() => location.hash).then((h) => Object.keys(PAGES).find((k) => PAGES[k][0] === h) || null).catch(() => null);

// Open every closed fold around an element (More settings, the two contest folds, a "Why" or "Details" note).
async function unfoldHandle(p, h) {
  const n = await h.evaluate((el) => {
    let k = 0, node = el;
    while (node && node !== document.body) {
      if (node.classList && node.classList.contains("MuiCollapse-root") && !node.classList.contains("MuiCollapse-entered")) {
        const box = node.getAttribute("data-testid"); let b = null;
        if (box === "dfs-contest-find-box") b = document.querySelector("[data-testid=dfs-contest-find]");
        else if (box === "dfs-contest-edit-box") b = document.querySelector("[data-testid=dfs-contest-edit]");
        else b = node.previousElementSibling;
        if (b && b.getAttribute("aria-expanded") === "false") { b.setAttribute("data-unfold", String(++k)); }
      }
      node = node.parentElement;
    }
    return k;
  }).catch(() => 0);
  for (let i = n; i >= 1; i--) { const b = await p.$(`[data-unfold='${i}']`); if (b) { await b.click(); await p.waitForTimeout(350); } }
  if (n) await p.evaluate(() => document.querySelectorAll("[data-unfold]").forEach((e) => e.removeAttribute("data-unfold")));
}

// Before using a target: its sub-page by test id; else, for an action, the sub-page where it is; then its folds.
async function prep(p, ids, loc, search) {
  for (const id of ids) { const w = pageOf(id); if (w) { await go(p, w); break; } }
  if (search && (await onDfs(p)) && (await loc.count().catch(() => 1)) === 0) {
    const from = await here(p);
    for (const w of Object.keys(PAGES)) { if (w === from) continue; await go(p, w); await p.waitForTimeout(200); if ((await loc.count()) > 0) break; }
    if ((await loc.count()) === 0 && from) await go(p, from);
  }
  const h = (await loc.count().catch(() => 0)) ? await loc.first().elementHandle({ timeout: 1000 }).catch(() => null) : null;
  if (h) await unfoldHandle(p, h);
}

const ACTIONS = ["click", "dblclick", "fill", "check", "uncheck", "setChecked", "tap", "hover", "press", "type", "selectOption", "setInputFiles", "focus", "textContent", "innerText",
  "innerHTML", "inputValue", "getAttribute", "scrollIntoViewIfNeeded", "$eval", "isEnabled", "isDisabled", "boundingBox", "screenshot", "evaluate", "elementHandle", "allTextContents"];
const PASSIVE = ["waitForSelector", "waitFor", "$", "$$", "$$eval", "count", "isVisible", "isHidden", "isChecked"];
const CHAIN = ["first", "last", "nth", "locator", "filter", "getByRole", "getByText", "getByLabel", "getByTestId", "getByPlaceholder", "getByTitle", "and", "or"];

function wrapLoc(loc, p, ids) {
  return new Proxy(loc, { get(t, k) {
    const v = t[k]; if (typeof v !== "function") return v;
    if (CHAIN.includes(k)) return (...a) => wrapLoc(v.apply(t, a), p, ids.concat(idsIn(a[0])));
    if (!ACTIONS.includes(k) && !PASSIVE.includes(k)) return v.bind(t);
    return async (...a) => { await prep(p, ids, t, ACTIONS.includes(k) && k !== "allTextContents"); return v.apply(t, a); };
  } });
}

function wrap(p) {
  return new Proxy(p, { get(t, k) {
    const v = t[k]; if (typeof v !== "function") return v;
    if (["locator", "getByRole", "getByText", "getByLabel", "getByTestId", "getByPlaceholder", "getByTitle"].includes(k)) return (...a) => wrapLoc(v.apply(t, a), t, idsIn(a[0]));
    if (!ACTIONS.includes(k) && !PASSIVE.includes(k)) return v.bind(t);
    return async (sel, ...rest) => {
      if (typeof sel !== "string") return v.call(t, sel, ...rest);
      if (k === "click" && /data-testid=["']?dfs-pool-toggle/.test(sel)) { await go(t, "players"); await t.waitForSelector("[data-testid=dfs-pool-list]"); return; }
      const ids = idsIn(sel);
      if (k === "waitForSelector" || k === "$" || k === "$$" || k === "$$eval") { for (const id of ids) { const w = pageOf(id); if (w) { await go(t, w); break; } }
        if (k !== "$$" && k !== "$$eval") { const h = await t.$(sel).catch(() => null); if (h) await unfoldHandle(t, h); } return v.call(t, sel, ...rest); }
      await prep(t, ids, t.locator(sel), ACTIONS.includes(k)); return v.call(t, sel, ...rest);
    };
  } });
}

module.exports = { wrap, go, unfoldHandle, pageOf };
