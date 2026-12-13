/* Lines > Props: this week's main player props at FanDuel and DraftKings (refresh/bets.py -> data/bets.json), each side
   with its no-margin chance from the sharp books and the best price, and a button to put it on the bet slip. The app's
   own projection chance is shown beside it, labelled untested, with the running check of how it has done. */
import { useMemo, useState } from "react";
import { Alert, Box, Button, Card, CardContent, Chip, MenuItem, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from "@mui/material";
import { FB, useStore, addPropLeg, inSlip, STAT_LABEL } from "./store.js";
import { GameTags } from "./shared.jsx";

const pct = (p) => (p == null || isNaN(p) ? "—" : Math.round(p * 100) + "%");
const am = (a) => (a == null || isNaN(a) ? "—" : (a > 0 ? "+" : "") + a);
const kick = (g) => { const k = FB.etToUtcMs(g.kickoff_et); return isNaN(k) ? g.kickoff_et : FB.fmtEt(k, {}) + " ET"; };
const ago = (iso) => { const m = (Date.now() - Date.parse(iso)) / 60000; return !isFinite(m) ? "" : m < 90 ? `${Math.max(1, Math.round(m))} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} hours ago` : `${Math.round(m / 1440)} days ago`; };
const sharpOver = (r) => (r.rf != null && r.rl === r.l ? r.rf : r.f);
const STATS = ["rec", "rec_yds", "rush_yds", "rush_att", "pass_yds", "pass_att", "pass_cmp", "pass_td"];

/* What the running check says, in one line. */
function CheckNote({ c }) {
  if (!c || !c.n) return <Alert severity="info" sx={{ borderRadius: 2 }}>Props are graded as games finish. No graded props yet, so neither chance has a track record here.</Alert>;
  const mc = c.model_vs_coin, ms = c.model_vs_sharp, sc = c.sharp_vs_coin, fb = c.model_edge_flat_bets;
  const beat = (x) => x && x.ci90_x1000 && x.ci90_x1000[0] > 0, lost = (x) => x && x.ci90_x1000 && x.ci90_x1000[1] < 0;
  const model = beat(ms) ? "beat the sharp books' chance" : lost(ms) ? "did worse than the sharp books' chance" : "was not clearly better or worse than the sharp books' chance";
  const coin = beat(mc) ? "and beat a coin flip" : lost(mc) ? "and worse than a coin flip" : "";
  return (
    <Alert severity={lost(ms) || lost(mc) ? "warning" : "info"} sx={{ borderRadius: 2 }}>
      <b>How the chances have done:</b> {c.n} props graded in {c.games} game{c.games === 1 ? "" : "s"} (week{c.weeks.length > 1 ? "s" : ""} {c.weeks.join(", ")}){c.thin ? ", a first look only" : ""}.
      {" "}The app's projection {model}{coin ? ` ${coin}` : ""}.{fb && fb.n ? ` Backing every side where it was 5+ points over the price: ${fb.n} bets, ${fb.units >= 0 ? "+" : "−"}${Math.abs(fb.units).toFixed(1)} units.` : ""}
      {" "}The sharp chance {beat(sc) ? "beat a coin flip" : "was about a coin flip"}, as a fair price should be. Treat any gap between them as research, not a pick.
    </Alert>
  );
}

function PropRow({ r, g, locked }) {
  useStore(); const over = sharpOver(r);
  const side = (s) => {
    const o = r[s]; const p = over == null ? null : s === "over" ? over : 1 - over;
    const on = inSlip(FB.propLegId(r.g, r.id || r.fid, r.s, s, r.l));
    const v = o && p != null ? FB.betValue(p, o.a) : null;
    return (
      <Button key={s} variant={on ? "contained" : "outlined"} color="secondary" disabled={!o || (locked && !on)} onClick={() => addPropLeg(r, s)} aria-pressed={on}
        aria-label={`${on ? "Remove" : "Add"} ${r.p} ${s} ${r.l} ${STAT_LABEL[r.s]} ${on ? "from" : "to"} your bet slip${p != null ? `, fair chance ${pct(p)}` : ""}${o ? `, ${am(o.a)} at ${o.b}` : ""}`}
        sx={{ minHeight: 48, px: 0.5, lineHeight: 1.15, display: "flex", flexDirection: "column", fontSize: 13 }}>
        <span>{on ? "✓ " : "+ "}{s === "over" ? "Over" : "Under"} {r.l}</span>
        <Box component="span" sx={{ fontSize: 12, fontWeight: 400 }}>{p != null ? `${pct(p)} fair · ` : ""}{o ? `${am(o.a)} ${o.b}` : "no price"}{v != null && v >= 0 ? " ✓" : ""}</Box>
      </Button>
    );
  };
  return (
    <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr 1fr", sm: "minmax(0, 1.4fr) 1fr 1fr" }, gap: 0.75, alignItems: "center", py: 0.75, borderTop: 1, borderColor: "divider" }}>
      <Box sx={{ gridColumn: { xs: "1 / -1", sm: "auto" }, minWidth: 0 }}>
        <Typography sx={{ fontWeight: 600 }} noWrap>{r.p} <Typography component="span" variant="caption" color="text.secondary">{[r.pos, r.t].filter(Boolean).join(" ")}</Typography></Typography>
        <Typography variant="caption" color="text.secondary" component="div">{STAT_LABEL[r.s]}{r.model != null ? ` · app projection ${pct(r.model)} over (untested)` : ""}{r.rb && r.rl != null && r.rl !== r.l ? ` · ${r.rb} line ${r.rl}` : ""}</Typography>
      </Box>
      {side("over")}{side("under")}
    </Box>
  );
}

export function PropsView() {
  const S = useStore(); const b = S.bets;
  const [stat, setStat] = useState(""); const [q, setQ] = useState(""); const [showStarted, setShowStarted] = useState(false);
  const now = Date.now();
  const games = useMemo(() => {
    if (!b || !b.props) return [];
    const by = {};
    b.props.forEach((r) => { if (stat && r.s !== stat) return; if (q && !String(r.p || "").toLowerCase().includes(q.toLowerCase())) return; (by[r.g] = by[r.g] || []).push(r); });
    return Object.keys(by).map((gid) => ({ g: S.gameById[gid] || { game_id: gid }, rows: by[gid] }))
      .sort((x, y) => (FB.etToUtcMs(x.g.kickoff_et) || 0) - (FB.etToUtcMs(y.g.kickoff_et) || 0));
  }, [b, stat, q, S.gameById]);
  if (S.bets === undefined) return <Box sx={{ p: 2, color: "text.secondary" }}>Loading props…</Box>;
  const open = games.filter((x) => !FB.isLocked(x.g, now)); const shown = showStarted ? games : open;
  const pulled = b && b.props && b.props.length ? b.props.reduce((a, r) => (r.at && r.at > a ? r.at : a), "") : null;
  /* Old-prices note (research routine, Dec 11 2026): props are pulled only about an hour before each kickoff window
     (plus Thursday night), so from Thursday night to Sunday's first pull the open games show Thursday prices. In Weeks 12
     and 13 the pregame price beat the Thursday price (+5.3 log loss per 1000, 90% range +2.6 to +8.0) and 40% of lines
     changed between pulls. Same 2-hour rule as the Week tab's "Model only" tag. */
  const stale = !!pulled && open.length > 0 && Date.now() - Date.parse(pulled) > 2 * 3600 * 1000;
  return (
    <Stack spacing={1.5}>
      <Typography variant="h5" component="h2">Player props{b && b.week ? ` · Week ${b.week}` : ""}</Typography>
      {!b ? <Alert severity="info" sx={{ borderRadius: 2 }}>Props aren't set up yet. They come from the sportsbook feed's pulls, and the next refresh adds them.</Alert> : <>
        {stale && <Alert severity="warning" sx={{ borderRadius: 2 }} data-testid="props-stale">
          <b>These prices are from {ago(pulled)}.</b> Prop prices are pulled about an hour before each kickoff window, and the pregame ones have been the better guide. Lines often move in between, so a fair chance here may no longer match the book's current line.</Alert>}
        <CheckNote c={b.checks && b.checks.props} />
        <Typography variant="body2" color="text.secondary">Each side shows its fair chance (the sharp books' and exchanges' price with the margin removed, at that number) and the better price of FanDuel and DraftKings. ✓ marks a price better than fair. The app's projection chance comes from its weekly stat model.{pulled ? ` Prices as of ${ago(pulled)}.` : ""}</Typography>
        <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
          <TextField select size="small" label="Stat" value={stat} onChange={(e) => setStat(e.target.value)} sx={{ minWidth: 160, flex: "1 1 160px" }}>
            <MenuItem value="">All stats</MenuItem>{STATS.map((s) => <MenuItem key={s} value={s}>{STAT_LABEL[s]}</MenuItem>)}
          </TextField>
          <TextField size="small" label="Player" value={q} onChange={(e) => setQ(e.target.value)} sx={{ minWidth: 160, flex: "1 1 160px" }} />
          {games.length > open.length && <ToggleButtonGroup exclusive size="small" value={showStarted ? "all" : "open"} onChange={(e, v) => v && setShowStarted(v === "all")} sx={{ "& .MuiToggleButton-root": { minHeight: 40, textTransform: "none" } }}>
            <ToggleButton value="open">Open games</ToggleButton><ToggleButton value="all">All games</ToggleButton>
          </ToggleButtonGroup>}
        </Stack>
        {!shown.length && <Box sx={{ p: 2, border: 1, borderStyle: "dashed", borderColor: "divider", borderRadius: 2, color: "text.secondary" }}>
          {games.length ? "Every game with props has kicked off. Next week's props arrive with the feed's first pull for those games." : stat || q ? "No props match." : "No props from the feed this week yet."}</Box>}
        {shown.map(({ g, rows }) => { const locked = FB.isLocked(g, now); return (
          <Card key={g.game_id} variant="outlined" sx={{ borderRadius: 2 }}><CardContent sx={{ p: 1.5, "&:last-child": { pb: 1.5 } }}>
            <Stack direction="row" sx={{ alignItems: "center", gap: 1, mb: 0.5 }}>
              <Typography variant="h6" component="h3" sx={{ flex: 1 }}>{g.away ? `${g.away} at ${g.home}` : g.game_id}</Typography>
              <Chip size="small" variant="outlined" color={locked ? "default" : "success"} label={locked ? (g.status === "final" ? "Final" : "Started") : kick(g)} />
            </Stack>
            <GameTags g={g} sx={{ mt: 0, mb: 0.5 }} />
            {rows.map((r) => <PropRow key={r.k} r={r} g={g} locked={locked} />)}
          </CardContent></Card>); })}
      </>}
    </Stack>
  );
}
