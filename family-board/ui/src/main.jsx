import { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { AppBar, Box, BottomNavigation, BottomNavigationAction, Button, ButtonBase, Container, CssBaseline, IconButton, Paper, Snackbar, Stack, ThemeProvider, Toolbar, Typography, createTheme, Alert } from "@mui/material";
import { FB, useStore, loadData, connect, setToast, myItems, ensureExtras, ensureBets, allLineRows } from "./store.js";
import { PropsView } from "./props.jsx";
import { Icon, P } from "./icons.jsx";
import { ResearchView } from "./research.jsx";
import { HomeView } from "./home.jsx";
import { GameLinesView } from "./gamelines.jsx";
import { DfsView } from "./dfs.jsx";
import { WeekView, TouchdownsView, BoardView, AdminView, ParlaysView, LinesView, DefenseView } from "./views.jsx";

/* Five destinations. Every older page still has its own address (#parlays, #uploads, #touchdowns, ...) and now lives
   inside one of them: SECTION says which tab a page belongs to, SUBNAV lists the pages inside a tab. */
const TABS = [["home", "Home", P.home], ["week", "TD Picks", P.week], ["gamelines", "Lines", P.lines], ["board", "Pick Hub", P.board], ["research", "Research", P.analysis], ["dfs", "DFS", P.dfs]];
const ROUTES = ["home", "week", "parlays", "slip", "props", "uploads", "lines", "defense", "touchdowns", "board", "picks", "admin", "analysis", "research", "gamelines", "dfs", "dfs-players", "dfs-mine", "dfs-results"];
const SECTION = { home: "home", week: "week", parlays: "board", slip: "board", uploads: "week", lines: "week", gamelines: "gamelines", props: "gamelines", board: "board", picks: "board",
  research: "research", analysis: "research", touchdowns: "research", defense: "research", dfs: "dfs", "dfs-players": "dfs", "dfs-mine": "dfs", "dfs-results": "dfs" };
const SUBNAV = { week: ["TD Picks pages", [["week", "Players"], ["uploads", "Prices"]]],
  gamelines: ["Lines pages", [["gamelines", "Games"], ["props", "Props"]]],
  board: ["Pick Hub pages", [["board", "Picks"], ["slip", "Bet slip"]]],
  research: ["Research pages", [["research", "Stats & tests"], ["touchdowns", "TD Log"], ["defense", "Defense"]]],
  // DFS (UX pass, Dec 7 2026): the one long page split by job; the slate, locks and lineups carry across all four
  dfs: ["DFS pages", [["dfs", "Build"], ["dfs-players", "Players"], ["dfs-mine", "My lineups"], ["dfs-results", "Results"]]] };
const PAGE = { lines: "uploads", analysis: "research", parlays: "slip", picks: "board" };   // older addresses for the same page

/* Pages inside a tab: plain links styled as underlined tabs (the current one is marked for screen readers). */
function SubNav({ label, items, value, notes }) {
  return (
    <Box component="nav" aria-label={label} sx={{ display: "flex", borderBottom: 1, borderColor: "divider", mb: 1.5 }}>
      {items.map(([k, l]) => { const on = k === value; const n = notes[k];
        return (
          <ButtonBase key={k} component="a" href={`#${k}`} aria-current={on ? "page" : undefined}
            sx={{ flex: 1, minHeight: 48, px: 0.5, gap: 0.75, fontSize: 15, fontWeight: on ? 700 : 500, color: on ? "text.primary" : "text.secondary",
              borderBottom: 3, borderColor: on ? "primary.main" : "transparent", mb: "-1px", "&:focus-visible": { outline: 2, outlineColor: "primary.main", outlineOffset: -2 } }}>
            {l}{n ? <Box component="span" aria-label={n[1]} sx={{ px: 0.75, minWidth: 22, borderRadius: 5, fontSize: 12, fontWeight: 700, lineHeight: "20px", textAlign: "center", bgcolor: n[2] || "action.selected", color: (t) => (n[2] ? t.palette.getContrastText(n[2]) : t.palette.text.primary) }}>{n[0]}</Box> : null}
          </ButtonBase>
        ); })}
    </Box>
  );
}

/* Follows the viewer's theme: an explicit data-theme on <html>, otherwise the OS setting. */
function useMode() {
  const read = () => {
    const t = document.documentElement.getAttribute("data-theme");
    if (t === "dark" || t === "light") return t;
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  };
  const [mode, setMode] = useState(read);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const on = () => setMode(read());
    mq.addEventListener("change", on);
    const mo = new MutationObserver(on);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => { mq.removeEventListener("change", on); mo.disconnect(); };
  }, []);
  return mode;
}

function makeTheme(mode) {
  const dark = mode === "dark";
  return createTheme({
    palette: {
      mode,
      primary: { main: dark ? "#3a9d68" : "#1d6b43", contrastText: dark ? "#06110b" : "#ffffff" },
      secondary: { main: dark ? "#c88ee6" : "#8d3fb0" },
      warning: { main: dark ? "#e3a83a" : "#8f5d06" },   // light values chosen for 4.5:1 text contrast on white
      // green and red text also sit on tinted chips and the off-white page: these keep 4.5:1 there (were 4.49 and 4.50)
      success: { main: dark ? "#66bb6a" : "#256b29" },
      error: { main: dark ? "#f6685e" : "#c62828" },
      info: { main: dark ? "#5fb8ea" : "#0b6aa2" },
      background: { default: dark ? "#101512" : "#f3f4ef", paper: dark ? "#171e1a" : "#ffffff" },
      text: { primary: dark ? "#e7ece6" : "#18211b", secondary: dark ? "#9aa79f" : "#5d6a61" },
      divider: dark ? "#2b352f" : "#d9ddd3",
    },
    shape: { borderRadius: 6 },
    typography: {
      fontFamily: 'Inter, system-ui, -apple-system, "Segoe UI", sans-serif',
      h5: { fontFamily: '"Barlow Condensed", "Arial Narrow", sans-serif', fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.03em" },
      h6: { fontFamily: '"Barlow Condensed", "Arial Narrow", sans-serif', fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.03em" },
      button: { fontWeight: 600 },
      caption: { fontSize: "0.8125rem", lineHeight: 1.45 },   // 13px: the smallest size used for anything people read
    },
    components: {
      MuiTableCell: { styleOverrides: { head: { fontFamily: '"Barlow Condensed", sans-serif', fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", whiteSpace: "nowrap" } } },
      MuiTab: { styleOverrides: { root: { fontFamily: '"Barlow Condensed", sans-serif', fontWeight: 600, fontSize: 16, letterSpacing: "0.04em" } } },
      MuiCard: { defaultProps: { variant: "outlined" } },
      MuiButton: { styleOverrides: { root: { minHeight: 44, textTransform: "none", fontSize: 15, borderRadius: 10 }, sizeLarge: { minHeight: 48 } } },
      // a visible keyboard focus ring on every button, tab, chip-button and link (drawn inside so cards don't clip it)
      MuiButtonBase: { styleOverrides: { root: { "&.Mui-focusVisible": { outline: `2px solid ${dark ? "#e7ece6" : "#18211b"}`, outlineOffset: -2 } } } },
      // readable in both themes: unselected uses the secondary text colour, selected the primary text colour (4.5:1 or better)
      MuiToggleButton: { styleOverrides: { root: { color: dark ? "#a9b5ad" : "#55625a", "&.Mui-selected": { color: dark ? "#e7ece6" : "#123f28" } } } },
      MuiChip: { styleOverrides: { root: { fontWeight: 600 } } },
      // five tabs: 13px labels fit down to a 320px-wide phone (64px per tab)
      MuiBottomNavigationAction: { styleOverrides: { root: { minWidth: 0, padding: "6px 4px" }, label: { fontSize: 13, "&.Mui-selected": { fontSize: 13, fontWeight: 700 } } } },
    },
  });
}

const hashTab = () => { const t = (location.hash || "#home").slice(1); return ROUTES.includes(t) ? t : "home"; };

function SlateBar({ showPicks }) {
  const S = useStore();
  if (!S.slate) return null;
  const mine = S.uid && showPicks ? Object.values(myItems()).filter((p) => p.week === S.slate.week && p.status === "submitted") : [];
  const legs = S.draft.length;
  if (!mine.length && !legs) return null;
  const bar = { justifyContent: "space-between", px: 2, py: 1.25, borderRadius: 3, boxShadow: 3, minHeight: 48 };
  return (
    <Stack direction="row" sx={{ gap: 1 }}>
      {mine.length > 0 && <ButtonBase onClick={() => { location.hash = "picks"; }} sx={{ ...bar, flex: 1, minWidth: 0, bgcolor: "primary.main", color: "primary.contrastText" }}>
        <Typography sx={{ fontWeight: 700 }} noWrap>{legs ? "" : `My week ${S.slate.week} slate · `}{mine.length} pick{mine.length > 1 ? "s" : ""}</Typography>
        {!legs && <Typography variant="body2" noWrap sx={{ opacity: 0.9, ml: 1, maxWidth: "55%" }}>{mine.map((p) => p.player.split(" ").slice(-1)[0]).join(", ")}</Typography>}
      </ButtonBase>}
      {legs > 0 && <ButtonBase onClick={() => { location.hash = "slip"; }} sx={{ ...bar, flex: 1, minWidth: 0, bgcolor: "secondary.main", color: "secondary.contrastText" }}>
        <Typography sx={{ fontWeight: 700 }} noWrap>Bet slip · {legs} leg{legs > 1 ? "s" : ""}</Typography>
        {!mine.length && <Typography variant="body2" sx={{ opacity: 0.9, ml: 1 }}>Open ›</Typography>}
      </ButtonBase>}
    </Stack>
  );
}

function App() {
  const S = useStore(); const mode = useMode(); const theme = useMemo(() => makeTheme(mode), [mode]);
  const [tab, setTab] = useState(hashTab); const [msg, setMsg] = useState(null);
  useEffect(() => {
    setToast((text, action) => setMsg(text ? { text, action, k: Date.now() } : null));
    loadData().then(connect);
    const on = () => { setTab(hashTab()); setMsg(null); window.scrollTo(0, 0); };
    window.addEventListener("hashchange", on); return () => window.removeEventListener("hashchange", on);
  }, []);
  useEffect(() => { if (["home", "touchdowns", "defense", "board", "picks", "admin", "slip", "parlays"].includes(tab)) ensureExtras(); if (["props", "slip", "parlays", "board", "picks"].includes(tab)) ensureBets(); }, [tab]);
  // prices older than 2 hours for games kicking off in the next 24 hours (worth refreshing before lock)
  const soon = new Set(S.slate ? S.slate.games.filter((g) => { const k = FB.etToUtcMs(g.kickoff_et) - Date.now(); return k > 0 && k < 864e5; })
    .flatMap((g) => g.teams.flatMap((t) => t.candidates.map((c) => c.gsis_id))) : []);
  const stale = S.slate ? allLineRows(S.slate.week).filter((r) => soon.has(r.gsis_id) && !FB.priceFresh(r, Date.now())).length : 0;
  const tabs = TABS; const navValue = SECTION[tab] || false; const sub = SUBNAV[navValue]; const page = PAGE[tab] || tab;
  const subNotes = { slip: S.draft.length ? [S.draft.length, `${S.draft.length} leg${S.draft.length > 1 ? "s" : ""} in your bet slip`] : null,
    uploads: stale > 0 ? [stale > 99 ? "99+" : stale, `${stale} price${stale > 1 ? "s" : ""} over 2 hours old for games in the next day`, theme.palette.warning.main] : null };
  const fresh = S.meta && `Updated ${FB.fmtEt(Date.parse(S.meta.refreshed_at), { month: "short", day: "numeric" })} ET${(Date.now() - Date.parse(S.meta.refreshed_at)) / 3600e3 > 36 ? " · may be out of date" : ""}`;
  const View = { home: HomeView, week: WeekView, parlays: ParlaysView, slip: ParlaysView, props: PropsView, uploads: LinesView, lines: LinesView, defense: DefenseView, touchdowns: TouchdownsView, board: BoardView, picks: () => <BoardView mine />, admin: AdminView, analysis: ResearchView, research: ResearchView, gamelines: GameLinesView, dfs: DfsView }[tab];
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Box component="a" href="#main-nav" onClick={(e) => { e.preventDefault(); const el = document.querySelector("#main-nav .Mui-selected") || document.querySelector("#main-nav button"); if (el) el.focus(); }}
        sx={{ position: "absolute", left: 8, top: -60, zIndex: 2000, px: 2, py: 1.25, borderRadius: 2, bgcolor: "background.paper", color: "text.primary", fontWeight: 700, boxShadow: 4, "&:focus": { top: 8 } }}>Skip to the tab bar</Box>
      <AppBar position="static" elevation={0}>
        <Toolbar sx={{ minHeight: 52, px: "max(16px, env(safe-area-inset-left, 0px))", gap: 1 }}>
          <Typography component="h1" sx={{ fontFamily: '"Barlow Condensed", sans-serif', fontWeight: 700, fontSize: 22, textTransform: "uppercase", letterSpacing: "0.02em", flex: 1 }} noWrap>NFL Anytime TD Research</Typography>
          <Typography variant="caption" sx={{ opacity: 0.85, display: { xs: "none", sm: "block" } }}>{fresh}</Typography>
          {S.isAdmin && <Button color="inherit" startIcon={<Icon d={P.admin} />} onClick={() => { location.hash = "admin"; }} sx={{ minHeight: 44 }}>Admin</Button>}
        </Toolbar>
      </AppBar>
      <Container component="main" maxWidth={navValue === "dfs" ? "lg" : "md"} sx={{ pt: 2, pb: "calc(150px + env(safe-area-inset-bottom, 0px))", px: "max(16px, env(safe-area-inset-left, 0px))" }}>
        {S.meta && S.meta.health && !S.meta.health.ok && <Alert severity="warning" sx={{ mb: 1.5, borderRadius: 2 }}>The last data refresh had a problem: {S.meta.health.problems.join(" ")}</Alert>}
        {S.loadError ? <Alert severity="error">The season data didn't load. Reload the page; if it keeps failing, the last refresh may be incomplete.</Alert>
          : !S.meta ? <Box sx={{ p: 2, color: "text.secondary" }}>Loading the 2026 season…</Box>
          : <>{sub && <SubNav label={sub[0]} items={sub[1]} value={page} notes={subNotes} />}{navValue === "dfs" ? <DfsView page={tab} /> : <View />}</>}
        {S.meta && <Typography variant="caption" color="text.secondary" sx={{ display: { xs: "block", sm: "none" }, mt: 3, textAlign: "center" }}>{fresh}</Typography>}
      </Container>
      <Box component="nav" aria-label="Main" id="main-nav" sx={{ position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 1100 }}>
        {["week", "gamelines", "props"].includes(tab) && <Box sx={{ px: "max(12px, env(safe-area-inset-left, 0px))", pb: 1, maxWidth: 900, mx: "auto" }}><SlateBar showPicks={tab === "week"} /></Box>}
        <Paper elevation={8} square sx={{ pb: "env(safe-area-inset-bottom, 0px)" }}>
          <BottomNavigation showLabels value={navValue} onChange={(e, v) => { location.hash = v; }} sx={{ height: 60, maxWidth: 900, mx: "auto" }}>
            {tabs.map(([k, l, d]) => <BottomNavigationAction key={k} value={k} label={l} icon={<Icon d={d} />} />)}
          </BottomNavigation>
        </Paper>
      </Box>
      <Snackbar key={msg && msg.k} open={!!msg} autoHideDuration={msg && msg.action ? 6000 : 3500} onClose={(e, r) => { if (r !== "clickaway") setMsg(null); }}
        message={msg ? msg.text : ""} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
        sx={{ bottom: "calc(140px + env(safe-area-inset-bottom, 0px)) !important" }}
        action={msg && msg.action ? <Button color="warning" size="small" onClick={() => { msg.action.run(); setMsg(null); }}>{msg.action.label}</Button> : null} />
    </ThemeProvider>
  );
}

if (!document.documentElement.lang) document.documentElement.lang = "en"; // screen readers pick the right voice
createRoot(document.getElementById("root")).render(<App />);
