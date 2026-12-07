import { useMemo, useState } from "react";
import { Autocomplete, Box, Button, ButtonBase, Collapse, MenuItem, Stack, TextField, Typography } from "@mui/material";
import DFS from "../../artifact/dfs.js";
import { Why } from "./dfs_ux.jsx";

/* Player limits for a set of lineups (Dec 7 2026, new file on top of live Version 232; Derek's "exposure controls for
   multi-entry"). The most lineups any one player may be in, as a share of the set; the most lineups with the same
   captain (Showdown); and limits for single players: a share, left out, never captain, or captain at most so many
   times. The builder never loosens these: if no lineup fits, it makes fewer and says why. Kept while you move between
   tabs, not saved on the device (they belong to one slate). They apply to every way of building and to Your contests
   tonight. Nothing here is sent anywhere. */
export const LIM = { pct: null, cpt: null, players: {}, open: false };

// what the builders get: only players on this slate, nothing when no limit is set
export function limitsArg(pool) {
  const ids = pool ? new Set(pool.players.map((p) => p.id)) : null, players = {};
  Object.entries(LIM.players).forEach(([id, x]) => { if (ids && !ids.has(id)) return; const o = {};
    if (x.pct !== null && x.pct !== undefined) o.pct = x.pct; if (x.cpt !== null && x.cpt !== undefined) o.cpt = x.cpt; if (Object.keys(o).length) players[id] = o; });
  const out = {}; if (LIM.pct) out.pct = LIM.pct; if (LIM.cpt) out.cpt = LIM.cpt; if (Object.keys(players).length) out.players = players;
  return Object.keys(out).length ? out : undefined;
}

const PCTS = [0.1, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
const pctLab = (p) => `${Math.round(p * 100)}%`;
const countOf = (p, n) => Math.max(1, Math.floor(p * n + 1e-9));
const Est = ({ children, ...p }) => <Typography variant="caption" color="text.secondary" sx={{ display: "block" }} {...p}>{children}</Typography>;

export function LimitsBox({ pool, rl, n, re }) {
  const [, force] = useState(0), open = LIM.open, set = () => { force((k) => k + 1); re(); };
  const names = useMemo(() => Object.fromEntries(pool.players.map((p) => [p.id, p])), [pool]);
  const opts = useMemo(() => pool.players.filter((p) => p.proj !== null && !p.out).slice().sort((a, b) => (b.proj || 0) - (a.proj || 0)), [pool]);
  const arg = limitsArg(pool), L = DFS.limitsFor(arg, n), text = DFS.limitsText(L, Object.fromEntries(pool.players.map((p) => [p.id, p.name])));
  const rows = Object.keys(LIM.players).filter((id) => names[id]);
  const [pick, setPick] = useState(null);
  const head = text ? `Player limits: ${text}` : "Player limits: none set";
  return (<Box sx={{ border: 1, borderColor: "divider", borderRadius: 2 }} data-testid="dfs-limits">
    <ButtonBase onClick={() => { LIM.open = !open; force((k) => k + 1); }} aria-expanded={open} data-testid="dfs-limits-toggle" sx={{ width: "100%", justifyContent: "space-between", alignItems: "center", gap: 1, px: 1.5, py: 1, minHeight: 48, borderRadius: 2, textAlign: "left" }}>
      <Typography variant="body2" sx={{ fontWeight: 700, minWidth: 0 }} data-testid="dfs-limits-head">{head}</Typography>
      <Typography variant="body2" color="primary.main" sx={{ fontWeight: 700, flexShrink: 0 }}>{open ? "Hide" : arg ? "Change" : "Set"}</Typography></ButtonBase>
    <Collapse in={open}><Box sx={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 1.25, px: 1.5, pb: 1.5 }}>
      <Stack direction="row" sx={{ gap: 1.5, flexWrap: "wrap" }}>
        <TextField select label="Most lineups any one player is in" value={LIM.pct || 0} onChange={(e) => { LIM.pct = +e.target.value || null; set(); }} sx={{ minWidth: 240 }} slotProps={{ htmlInput: { "data-testid": "dfs-limit-pct" } }}>
          <MenuItem value={0}>No limit of mine</MenuItem>
          {PCTS.map((p) => <MenuItem key={p} value={p}>{pctLab(p)} ({countOf(p, n)} of {n})</MenuItem>)}</TextField>
        {rl.single && <TextField select label="Most lineups with the same captain" value={LIM.cpt || 0} onChange={(e) => { LIM.cpt = +e.target.value || null; set(); }} sx={{ minWidth: 240 }} slotProps={{ htmlInput: { "data-testid": "dfs-limit-cpt" } }}>
          <MenuItem value={0}>No limit of mine</MenuItem>
          {Array.from({ length: Math.max(1, Math.min(n, 10)) }, (_, i) => i + 1).map((k) => <MenuItem key={k} value={k}>{k === 1 ? "1 (a different captain in each)" : k}</MenuItem>)}</TextField>}
      </Stack>
      <Typography variant="subtitle2">Limits for one player</Typography>
      {rows.map((id) => { const p = names[id], x = LIM.players[id];
        return (<Box key={id} data-testid="dfs-limit-row" sx={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 0.75, py: 0.75, borderTop: 1, borderColor: "divider" }}>
          <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center", gap: 1 }}>
            <Typography variant="body2" sx={{ fontWeight: 600, minWidth: 0 }}>{p.name} · {p.pos} {p.team}</Typography>
            <Button size="small" onClick={() => { const c = { ...LIM.players }; delete c[id]; LIM.players = c; set(); }} data-testid={`dfs-limit-del-${id}`} sx={{ minHeight: 36 }}>Remove</Button></Stack>
          <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
            <TextField select size="small" label="In at most" value={x.pct === null || x.pct === undefined ? "any" : x.pct} onChange={(e) => { const v = e.target.value; LIM.players = { ...LIM.players, [id]: { ...x, pct: v === "any" ? null : +v } }; set(); }} sx={{ minWidth: 160 }} slotProps={{ htmlInput: { "data-testid": `dfs-limit-ppct-${id}` } }}>
              <MenuItem value="any">No limit</MenuItem><MenuItem value={0}>None (leave out)</MenuItem>
              {PCTS.map((q) => <MenuItem key={q} value={q}>{pctLab(q)} ({countOf(q, n)} of {n})</MenuItem>)}</TextField>
            {rl.single && <TextField select size="small" label="As captain" value={x.cpt === null || x.cpt === undefined ? "any" : x.cpt} onChange={(e) => { const v = e.target.value; LIM.players = { ...LIM.players, [id]: { ...x, cpt: v === "any" ? null : +v } }; set(); }} sx={{ minWidth: 160 }} slotProps={{ htmlInput: { "data-testid": `dfs-limit-pcpt-${id}` } }}>
              <MenuItem value="any">No limit</MenuItem><MenuItem value={0}>Never captain</MenuItem>
              {Array.from({ length: Math.max(1, Math.min(n, 10)) }, (_, i) => i + 1).map((k) => <MenuItem key={k} value={k}>At most {k}</MenuItem>)}</TextField>}
          </Stack></Box>); })}
      <Autocomplete key={"add" + rows.length} options={opts.filter((p) => !LIM.players[p.id])} value={pick} onChange={(e, v) => { if (v) { LIM.players = { ...LIM.players, [v.id]: { pct: rl.single ? null : 0.5, cpt: rl.single ? 1 : null } }; setPick(null); set(); } }}
        getOptionLabel={(p) => `${p.name} · ${p.pos} ${p.team}`} isOptionEqualToValue={(a, b) => a.id === b.id}
        renderInput={(params) => <TextField {...params} size="small" label="Add a player" placeholder="Type a name" slotProps={{ ...params.slotProps, htmlInput: { ...params.slotProps?.htmlInput, ...params.inputProps, "data-testid": "dfs-limit-add" } }} />} />
      <Est>A share becomes a number of lineups, rounded down: 40% of {n} is {countOf(0.4, n)}. These are never loosened: if no lineup fits them, you get fewer lineups and a note says why. Players you lock are not held to them. They also apply in Your contests tonight: to each multi-entry contest's lineups, and to the single-entry lineups as one set.</Est>
      {(arg) && <Button size="small" onClick={() => { LIM.pct = null; LIM.cpt = null; LIM.players = {}; set(); }} data-testid="dfs-limit-clear" sx={{ justifySelf: "start", minHeight: 36 }}>Clear all limits</Button>}
      <Why label="What limits did on past slates" testid="dfs-limits-why">{LIMIT_TEST}</Why>
    </Box></Collapse>
  </Box>);
}

// filled from research/exposure/exposure_replay.js (Dec 7 2026); see the queue entry's NOTES.md
export const LIMIT_TEST = "Rebuilt 24 past DraftKings Showdown slates (Weeks 12 and 13) from the app's pregame projections and scored them with real points. With 10 lineups, the builder's own spread got its best lineup to 82% of the best possible lineup on average and a lineup to 85% or more on 10 slates. Limits of 60% and a captain at most 3 times: 83% and 9 slates. 40% and at most 2: 82% and 8 slates, and the average lineup fell from 67% to 59% of the best possible. 30% and a different captain each: 81% and 8 slates. With 20 lineups: builder 88% and 16 slates, 60% 87% and 13, 40% 85% and 10. So limits did not raise results on these slates; light ones cost little, tight ones cost more. Use them to spread risk the way you want, not as an edge.";
