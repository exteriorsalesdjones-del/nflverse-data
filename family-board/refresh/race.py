"""Game tags: division games and must-win games (the playoff race).   Added Dec 13 2026.

Two tags on each game of the week:

  division   the two teams are in the same division ("AFC East"). A fact from the schedule.
  must win   a team that still has a real chance at the playoffs with a win and next to none with a loss.

The must-win tag comes from playing out the rest of the season many times (a simulation):
  1. Every game already final keeps its real result.
  2. Every game still to play gets a winner at random. The chance comes from the posted point spread when the schedule
     file has one, otherwise from each team's average winning margin so far this season (pulled toward zero, see RATING_K),
     plus home field. Each run also moves every team's rating a little (RATING_SD), because a team's results so far are
     only a rough guide to how good it is.
  3. Each finished season is seeded with the NFL's tiebreakers: head to head, division record, common games, conference
     record, strength of victory, strength of schedule. Ties still unbroken after that are settled by a coin flip (the
     real rules go on to points scored and allowed; that was needed for no playoff spot in 2002-2025).
  4. For each team, the runs are split by whether it won its game this week. The share of each half in which it made
     the playoffs is its chance "with a win" and "with a loss".
A team is tagged when the chance with a win is at least MUST_WIN_AT_LEAST and the chance with a loss is under
MUST_LOSS_BELOW. These are estimates from a simple model, not facts; research/game_tags/ holds the check against
2002-2025 (how often tagged teams that lost still made it, and whether the chances were about right).

Pure functions on plain lists, so they run in tests without the data cache. Nothing here changes a projection, a pick or
a price: the tags are labels.
"""
from __future__ import annotations

import math
import random
from datetime import datetime, timedelta

import numpy as np

# ---------------------------------------------------------------- divisions (the alignment used since 2002)
DIVISIONS = {
    "AFC East": ["BUF", "MIA", "NE", "NYJ"], "AFC North": ["BAL", "CIN", "CLE", "PIT"],
    "AFC South": ["HOU", "IND", "JAX", "TEN"], "AFC West": ["DEN", "KC", "LV", "LAC"],
    "NFC East": ["DAL", "NYG", "PHI", "WAS"], "NFC North": ["CHI", "DET", "GB", "MIN"],
    "NFC South": ["ATL", "CAR", "NO", "TB"], "NFC West": ["ARI", "LA", "SEA", "SF"],
}
# older or alternate abbreviations for the same clubs (the schedule file uses the club's abbreviation of that season)
ALIAS = {"OAK": "LV", "SD": "LAC", "STL": "LA", "LAR": "LA", "JAC": "JAX", "WSH": "WAS"}
DIV_OF = {t: d for d, ts in DIVISIONS.items() for t in ts}


def club(t: str) -> str:
    t = str(t or "").upper()
    return ALIAS.get(t, t)


def division_of(away: str, home: str) -> str | None:
    """'AFC East' when both teams are in that division, else None."""
    a, h = DIV_OF.get(club(away)), DIV_OF.get(club(home))
    return a if a and a == h else None


# ---------------------------------------------------------------- settings
SIMS = 10000            # seasons played out per run
SEED = 20261213         # fixed, so the same results and lines always give the same tags
SIGMA = 12.0            # points: turns an expected margin into a win chance (best fit of 11-16 on 2002-2025 closing spreads)
HFA = 2.0               # points of home-field advantage when no spread is posted (home teams won by 2.1 a game in 2021-2025)
RATING_K = 6.0          # a team's rating = total margin / (games + RATING_K): pulls a short record toward average
RATING_SD = 3.0         # points: each run moves every team's rating by a random amount with this spread
MUST_LOSS_BELOW = 0.05  # must win: under a 5% playoff chance with a loss ...
MUST_WIN_AT_LEAST = 0.10  # ... and at least 10% with a win (below that there is too little left to play for)
KNOWN_AFTER = timedelta(hours=3, minutes=20)   # a game counts as known for kickoffs at least this long after its own
FIRST_WEEK = 8          # no must-win tag before this week: too much season is left, and the check on past seasons starts here


def playoff_spots(season: int) -> int:
    """Playoff teams per conference: 6 through 2019, 7 since 2020."""
    return 7 if season >= 2020 else 6


def _ncdf(x: np.ndarray) -> np.ndarray:
    """Normal curve: the share below x (Abramowitz and Stegun 7.1.26, good to 7 decimal places)."""
    z = np.abs(x) / math.sqrt(2.0)
    t = 1.0 / (1.0 + 0.3275911 * z)
    e = 1.0 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * np.exp(-z * z)
    return 0.5 * (1.0 + np.sign(x) * e)


def win_chance(expected_margin: float) -> float:
    """Chance the home team wins when it is expected to win by this many points."""
    return float(_ncdf(np.array([expected_margin / SIGMA]))[0])


# ---------------------------------------------------------------- one season's schedule
class Season:
    """games: list of dicts {id, week, away, home, away_score, home_score, spread (home favored by, or None), final}.
    Only regular-season games. A game with final False is still to play."""

    def __init__(self, games: list[dict], season: int):
        self.season = season
        self.games = games
        teams = sorted({club(g["away"]) for g in games} | {club(g["home"]) for g in games})
        self.teams = teams
        self.ix = {t: i for i, t in enumerate(teams)}
        self.div = [DIV_OF.get(t) for t in teams]
        self.conf = [d.split()[0] if d else None for d in self.div]
        G, T = len(games), len(teams)
        self.h = np.array([self.ix[club(g["home"])] for g in games], dtype=np.int64)
        self.a = np.array([self.ix[club(g["away"])] for g in games], dtype=np.int64)
        self.final = np.array([bool(g.get("final")) for g in games])
        res = np.full(G, np.nan)
        for k, g in enumerate(games):
            if g.get("final"):
                d = g["home_score"] - g["away_score"]
                res[k] = 1.0 if d > 0 else 0.0 if d < 0 else 0.5
        self.res = res                                   # home result: 1 win, 0 loss, 0.5 tie
        self.H = np.zeros((G, T), dtype=np.float32); self.H[np.arange(G), self.h] = 1
        self.A = np.zeros((G, T), dtype=np.float32); self.A[np.arange(G), self.a] = 1
        self.is_div = np.array([self.div[h] == self.div[a] for h, a in zip(self.h, self.a)])
        self.is_conf = np.array([self.conf[h] == self.conf[a] for h, a in zip(self.h, self.a)])
        self.ngames = (self.H + self.A).sum(0)           # scheduled games per team
        self.ndiv = ((self.H + self.A) * self.is_div[:, None]).sum(0)
        self.nconf = ((self.H + self.A) * self.is_conf[:, None]).sum(0)
        # per team: (game, opponent, team is home)
        self.sched = [[] for _ in teams]
        for k in range(G):
            h, a = int(self.h[k]), int(self.a[k])
            self.sched[h].append((k, a, True)); self.sched[a].append((k, h, False))
        self.opps = [frozenset(o for _, o, _ in s) for s in self.sched]

    # ---- ratings from the games already final
    def ratings(self) -> np.ndarray:
        tot = np.zeros(len(self.teams)); n = np.zeros(len(self.teams))
        for k, g in enumerate(self.games):
            if g.get("final"):
                d = g["home_score"] - g["away_score"]
                tot[self.h[k]] += d; tot[self.a[k]] -= d; n[self.h[k]] += 1; n[self.a[k]] += 1
        return tot / (n + RATING_K)

    def play(self, n: int, seed: int, rating_sd: float = RATING_SD, flat: bool = False) -> np.ndarray:
        """n finished seasons: (n, games) home results. Final games keep their result. flat=True: every game still
        to play is a coin flip with home field only (used to compare against the rating method in research)."""
        rng = np.random.default_rng(seed)
        G = len(self.games)
        out = np.empty((n, G), dtype=np.float32)
        todo = np.where(~self.final)[0]
        out[:, self.final] = self.res[self.final].astype(np.float32)
        if len(todo):
            r = self.ratings() if not flat else np.zeros(len(self.teams))
            noise = rng.normal(0.0, rating_sd, size=(n, len(self.teams))) if (rating_sd and not flat) else None
            exp = np.empty((n, len(todo)))
            for j, k in enumerate(todo):
                sp = self.games[k].get("spread")
                if sp is not None and not flat:
                    exp[:, j] = float(sp)
                else:
                    base = r[self.h[k]] - r[self.a[k]] + HFA
                    exp[:, j] = base + (noise[:, self.h[k]] - noise[:, self.a[k]] if noise is not None else 0.0)
            p = _ncdf(exp / SIGMA)
            out[:, todo] = (rng.random((n, len(todo))) < p).astype(np.float32)
        return out


# ---------------------------------------------------------------- seeding one finished season
class _Table:
    """One finished season's results with the NFL tiebreakers. w, wd, wc: wins (a tie counts half) overall, in the
    division and in the conference; r: every game's home result."""

    def __init__(self, S: Season, r, w, wd, wc, rnd: random.Random):
        self.S, self.r, self.w, self.wd, self.wc, self.rnd = S, r, w, wd, wc, rnd
        self.pct = [round(w[t] / S.ngames[t], 9) if S.ngames[t] else 0.0 for t in range(len(S.teams))]

    def _won(self, k, home):
        v = self.r[k]
        return v if home else 1.0 - v

    def vs(self, t, others):                       # (wins, games) of t against the teams in others
        w = n = 0.0
        for k, o, home in self.S.sched[t]:
            if o in others:
                w += self._won(k, home); n += 1
        return w, n

    # each step returns {team: value}, or None when the step does not apply
    def h2h(self, ts):
        out = {}
        for t in ts:
            w, n = self.vs(t, [x for x in ts if x != t])
            if n == 0:
                return None
            out[t] = round(w / n, 9)
        return out

    def div_pct(self, ts):
        return {t: round(self.wd[t] / self.S.ndiv[t], 9) for t in ts}

    def conf_pct(self, ts):
        return {t: round(self.wc[t] / self.S.nconf[t], 9) for t in ts}

    def common(self, ts, minimum=0):
        opp = frozenset.intersection(*[self.S.opps[t] for t in ts]) - frozenset(ts)
        out = {}
        for t in ts:
            w, n = self.vs(t, opp)
            if n == 0 or n < minimum:
                return None
            out[t] = round(w / n, 9)
        return out

    def sov(self, ts):
        out = {}
        for t in ts:
            w = n = 0.0
            for k, o, home in self.S.sched[t]:
                if self._won(k, home) == 1.0:
                    w += self.w[o]; n += self.S.ngames[o]
            out[t] = round(w / n, 9) if n else 0.0
        return out

    def sos(self, ts):
        out = {}
        for t in ts:
            w = n = 0.0
            for k, o, home in self.S.sched[t]:
                w += self.w[o]; n += self.S.ngames[o]
            out[t] = round(w / n, 9) if n else 0.0
        return out

    def sweep(self, ts):
        """Three or more clubs from different divisions: a club that beat each of the others wins; a club that lost
        to each of the others drops out. Returns the clubs still tied."""
        best = worst = None
        for t in ts:
            beat_all = lost_all = True
            for o in ts:
                if o == t:
                    continue
                w, n = self.vs(t, (o,))
                if n == 0:
                    beat_all = lost_all = False; break
                if w < n: beat_all = False
                if w > 0: lost_all = False
            if beat_all: best = t
            if lost_all: worst = t
        if best is not None:
            return [best]
        if worst is not None:
            return [t for t in ts if t != worst]
        return ts

    @staticmethod
    def _keep(ts, vals):
        if vals is None:
            return ts
        top = max(vals[t] for t in ts)
        return [t for t in ts if vals[t] == top]

    def div_top(self, ts):
        """The best of clubs tied in one division."""
        ts = list(ts)
        steps = (self.h2h, self.div_pct, self.common, self.conf_pct, self.sov, self.sos)
        while len(ts) > 1:
            for step in steps:
                keep = self._keep(ts, step(ts))
                if len(keep) < len(ts):
                    ts = keep; break               # a club dropped out: start again with the ones still tied
            else:
                return self.rnd.choice(ts)
        return ts[0]

    def wild_top(self, ts):
        """The best of clubs tied across divisions (one club from each division)."""
        ts = list(ts)
        while len(ts) > 1:
            if len(ts) == 2:
                steps = (lambda x: self._keep(x, self.h2h(x)),)
            else:
                steps = (self.sweep,)
            steps += (lambda x: self._keep(x, self.conf_pct(x)), lambda x: self._keep(x, self.common(x, 4)),
                      lambda x: self._keep(x, self.sov(x)), lambda x: self._keep(x, self.sos(x)))
            for step in steps:
                keep = step(ts)
                if len(keep) < len(ts):
                    ts = keep; break
            else:
                return self.rnd.choice(ts)
        return ts[0]

    def _order(self, ts, top):
        """Full order of ts, best first: by record, ties settled one place at a time with top()."""
        left, out = list(ts), []
        while left:
            best = max(self.pct[t] for t in left)
            tied = [t for t in left if self.pct[t] == best]
            pick = tied[0] if len(tied) == 1 else top(tied)
            out.append(pick); left.remove(pick)
        return out

    def seeds(self, spots: int) -> dict:
        """{conference: [team index for seeds 1..spots]}"""
        S, out = self.S, {}
        for conf in ("AFC", "NFC"):
            divs = {}
            for t in range(len(S.teams)):
                if S.conf[t] == conf:
                    divs.setdefault(S.div[t], []).append(t)
            order = {d: self._order(ts, self.div_top) for d, ts in divs.items()}
            seeds = self._order([o[0] for o in order.values()], self.wild_top)       # the four division winners
            at = {d: 1 for d in order}
            while len(seeds) < spots:
                cands = [order[d][at[d]] for d in order if at[d] < len(order[d])]     # the best club left in each division
                if not cands:
                    break
                best = max(self.pct[t] for t in cands)
                tied = [t for t in cands if self.pct[t] == best]
                pick = tied[0] if len(tied) == 1 else self.wild_top(tied)
                seeds.append(pick); at[S.div[pick]] += 1
            out[conf] = seeds
        return out


def tables(S: Season, res: np.ndarray, seed: int = 0):
    """One _Table per finished season in res (n, games)."""
    res = np.asarray(res, dtype=np.float32)
    if res.ndim == 1:
        res = res[None, :]
    away = 1.0 - res
    w = res @ S.H + away @ S.A
    wd = (res * S.is_div) @ S.H + (away * S.is_div) @ S.A
    wc = (res * S.is_conf) @ S.H + (away * S.is_conf) @ S.A
    rnd = random.Random(seed)
    W, WD, WC, R = w.tolist(), wd.tolist(), wc.tolist(), res.tolist()
    for i in range(res.shape[0]):
        yield _Table(S, R[i], W[i], WD[i], WC[i], rnd)


def seed_season(S: Season, spots: int | None = None, seed: int = 0) -> dict:
    """Seeds of a season whose games are all final: {conference: [team, ...]}."""
    if not S.final.all():
        raise ValueError("seed_season needs every game final")
    t = next(tables(S, S.res, seed))
    return {c: [S.teams[i] for i in v] for c, v in t.seeds(spots or playoff_spots(S.season)).items()}


# ---------------------------------------------------------------- the playoff race
def race(S: Season, targets: dict | None = None, n: int = SIMS, seed: int = SEED, spots: int | None = None,
         rating_sd: float = RATING_SD, flat: bool = False) -> dict:
    """Play out the season n times. targets: {team: index of its game to split on} (default: each team's first game
    still to play). Returns {team: {p, p_win, p_loss, n_win, n_loss, game}}: the share of runs in which the team
    made the playoffs, overall and split by whether it won that game. A team with no game left has p only."""
    spots = spots or playoff_spots(S.season)
    T = len(S.teams)
    res = S.play(n, seed, rating_sd, flat)
    made = np.zeros((n, T), dtype=bool)
    for i, tb in enumerate(tables(S, res, seed + 1)):
        for v in tb.seeds(spots).values():
            made[i, v] = True
    if targets is None:
        targets = {}
        for t in range(T):
            nxt = [k for k, _, _ in S.sched[t] if not S.final[k]]
            if nxt:
                targets[S.teams[t]] = min(nxt, key=lambda k: (S.games[k]["week"], k))
    out = {}
    for t, name in enumerate(S.teams):
        row = {"p": float(made[:, t].mean())}
        k = targets.get(name)
        if k is not None and not S.final[k]:
            home = int(S.h[k]) == t
            won = (res[:, k] == 1.0) if home else (res[:, k] == 0.0)
            nw, nl = int(won.sum()), int((~won).sum())
            row.update({"game": S.games[k]["id"], "n_win": nw, "n_loss": nl,
                        "p_win": float(made[won, t].mean()) if nw else None,
                        "p_loss": float(made[~won, t].mean()) if nl else None})
        out[name] = row
    return out


def is_must_win(row: dict) -> bool:
    pw, pl = row.get("p_win"), row.get("p_loss")
    return pw is not None and pl is not None and pw >= MUST_WIN_AT_LEAST and pl < MUST_LOSS_BELOW


# ---------------------------------------------------------------- the refresh: tags on games.json and slate.json
def _kick(g: dict):
    try:
        s = str(g.get("kickoff_et") or "")
        return datetime.fromisoformat(s if "T" in s else s + "T13:00")
    except ValueError:
        return None


def season_from(games_out: list[dict], season: int, known=None, spreads=None) -> Season:
    """A Season from games.json rows. known: ids of the final games to count (default: every final game).
    spreads: ids of the games whose posted spread is used (default: every game still to play that has one)."""
    rows = []
    for g in games_out:
        fin = g.get("status") == "final" and g.get("home_score") is not None and (known is None or g["game_id"] in known)
        sp = g.get("spread_line")
        use = isinstance(sp, (int, float)) and not fin and (spreads is None or g["game_id"] in spreads)
        rows.append({"id": g["game_id"], "week": g["week"], "away": g["away"], "home": g["home"],
                     "away_score": g.get("away_score"), "home_score": g.get("home_score"),
                     "spread": float(sp) if use else None, "final": fin})
    return Season(rows, season)


def annotate(slate: dict, games_out: list[dict], season: int, n: int = SIMS, seed: int = SEED) -> dict:
    """Adds 'division' to every game (games_out and the slate's games) and 'must_win' to the slate's games, and puts
    a 'race' block on the slate. Returns a short summary for the refresh log.

    Games that kick off at the same time are worked out together, from only what does not change once they start:
    the results of games that ended before that kickoff (KNOWN_AFTER), and the posted spread of the games in that
    same kickoff slot (every later game uses team ratings). So a tag can move with the line until kickoff and stays
    as it was from then on, including after the week is over."""
    for g in games_out:
        g["division"] = division_of(g["away"], g["home"])
    sg = slate.get("games") or []
    for g in sg:
        g["division"] = division_of(g["away"], g["home"])
        g["must_win"] = []
    if not sg:
        return {"division_games": 0, "must_win": []}
    week = slate.get("week") or min(g["week"] for g in sg)
    if week < FIRST_WEEK:
        return {"division_games": sum(1 for g in sg if g["division"]), "must_win": [], "note": f"no must-win tags before Week {FIRST_WEEK}"}
    kicks = {g["game_id"]: _kick(g) for g in games_out}
    finals = [g for g in games_out if g.get("status") == "final" and g.get("home_score") is not None]
    slots: dict = {}
    for g in sg:
        slots.setdefault(kicks.get(g["game_id"]), []).append(g)
    teams_out, tagged = {}, []
    for k, gs in slots.items():
        # known before this kickoff: games that ended by then (a final game of an earlier week with no kickoff time on
        # file counts too; one of this week without a time does not, so a tag never leans on a result it cannot place)
        def ended(f):
            fk = kicks.get(f["game_id"])
            return f["week"] < week if fk is None else fk + KNOWN_AFTER <= k
        known = frozenset(f["game_id"] for f in finals if k is None or ended(f))
        S = season_from(games_out, season, known, spreads={g["game_id"] for g in gs})
        ids = {g["id"]: i for i, g in enumerate(S.games)}
        targets = {}
        for g in gs:
            for t in (g["away"], g["home"]):
                targets[club(t)] = ids[g["game_id"]]
        # a slate game that is already final still gets its pregame tag: it is not in 'known', so it is played out
        R = race(S, targets, n, seed)
        for g in gs:
            for t in (g["away"], g["home"]):
                row = R.get(club(t)) or {}
                if row.get("p_win") is None or row.get("p_loss") is None:     # no run-through on one side: nothing to say
                    continue
                rec = {"team": t, "p": round(row["p"], 3), "p_win": round(row["p_win"], 3), "p_loss": round(row["p_loss"], 3),
                       "n_win": row["n_win"], "n_loss": row["n_loss"], "game_id": g["game_id"]}
                teams_out[t] = rec
                if is_must_win(row):
                    g["must_win"].append({f: rec[f] for f in ("team", "p_win", "p_loss")})
                    tagged.append(t)
    slate["race"] = {"sims": n, "spots": playoff_spots(season), "slots": len(slots), "rule": {"loss_below": MUST_LOSS_BELOW, "win_at_least": MUST_WIN_AT_LEAST, "first_week": FIRST_WEEK},
                     "teams": teams_out,
                     "note": "Chance to make the playoffs from playing out the rest of the season; a simple model, not a fact. See docs/METHOD.md."}
    return {"division_games": sum(1 for g in sg if g["division"]), "must_win": tagged}
