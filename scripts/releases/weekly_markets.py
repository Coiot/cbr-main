"""Select four markets from an opening window and earlier approved questions only."""

from collections import Counter, defaultdict
from itertools import combinations
import math
import re

from continuity import normalize
import weekly_finish as finish
from weekly_form import Form
from weekly_exports import load_exports
from weekly_rules import (KINDS, METRICS, RULE_VERSION, _cite, _display, _events, _market, _name,
                          _scene, _stat_cite, _stats, map_window, settle, standings, valid_market)

# Match the published name as well as the spellings used in the S5 albums.
ALIASES = {
    "New South Wales": ("NSW",), "Kalmar Union": ("Kalmar",), "Bjarmia": ("Bjarmians",),
    "Hansa": ("Hanseatic League", "Hanse"), "Qara Khitai": ("Qara-Khitai",),
    "Papal States": ("Papacy", "Papal State"), "Aurès": ("Aures",), "Ma'in": ("Ma’in", "Ma‘in"),
    "Teotihuacan": ("Teotihuacán", "Teo"), "Sumer": ("Sumeria",), "Wassoulou": ("Wassalou",),
    "Onondaga": ("Onodaga",), "Kipchaks": ("Kipchaps",),
}

# Four slots, with alternatives for sparse logs and small fields.
REGULAR = (("front", "rivalry", "story"), ("stat",), ("milestone", "rank"), ("land", "gap", "series"))
FINISH = (("survival",), ("capitals",), ("tech", "share"), ("crown", "empire"))
FALLBACK = ((), ("attrition",), (), ())
SLOTS = tuple(a+b+c for a, b, c in zip(REGULAR, FINISH, FALLBACK, strict=True))
SLOT_TITLES = ("On the map", "Stat race", "Spotlight", "Head to head")
WEEK_SIZE = len(SLOTS)


def load_window(site, directory, season, episode):
    return load_exports(directory, season, episode) if season == 6 else None


def mention(scenes, name, season):
    words = [name, *(ALIASES.get(name, ()) if season == 5 else ())]
    pattern = re.compile(r"(?<!\w)(?:" + "|".join(map(re.escape, words)) + r")(?!\w)", re.I)
    # Prefer an actual scene about a civ over a closing list of names.
    matches = [(len(row["narration"]), -row["scene"], row, match[0])
               for row in scenes.values() if (match := pattern.search(row["narration"]))]
    if matches:
        _, _, row, quote = min(matches, key=lambda m: m[:2])
        return {"kind": "episode_scene", "scene": row["scene"], "url": row["url"],
                "title": row["title"], "quote": quote}


def participants(market):
    start = 1 if market["weekly"]["kind"] == "story" else 0
    return market["subjects"][start:]


def _positive(number):
    return type(number) in (float, int) and math.isfinite(number) and number > 0


def _milestone(value):
    # A round mark within reach, roughly one tenth above the current value.
    step = 10 ** max(0, math.floor(math.log10(value)) - 1)
    thresholds = [int((value // unit + 1) * unit) for unit in (step, 2*step, 5*step, 10*step)]
    return min(thresholds, key=lambda n: abs(n/value - 1.1))


class Rotation:
    def __init__(self, window, scenes, history, *, historical_rivals=False, recent=None):
        self.window, self.scenes = window, scenes
        self.historical_rivals = historical_rivals
        self.form = Form([*recent[-3:], window]) if recent is not None else None
        self.stats = _stats(window)
        self.late = finish.late(window)
        self.cites = {owner: cite for owner, row in self.stats.items()
                      if _positive(row["values"].get("cities")) and _name(row) != "Babylon"
                      and (cite := mention(scenes, _name(row), window["season"]))}
        self.players = sorted(self.cites)
        self.pairs = list(combinations(self.players, 2))
        self.played, self.last, self.rematches = Counter(), {}, Counter()
        self.counts, self.last_kind, self.last_metric = Counter(), {}, {}
        self.history, self.used, self.metrics, self.goals = set(), set(), set(), set()
        self.round = len(history)
        for week, slate in enumerate(history):
            weekly = set()
            for market in slate:
                rule = market["weekly"]
                kind = rule["kind"]
                self.counts[kind] += 1
                self.last_kind[kind] = week
                names = participants(market)
                weekly.update(names)
                if len(names) == 2:
                    self.rematches[frozenset(names)] += 1
                self.history.add(market["question"])
                if kind in ("rank", "milestone"):
                    self.goals.add((kind, names[0], rule["metric"], rule["target"]))
                if "metric" in rule:
                    self.last_metric[kind, rule["metric"]] = week
            self.played.update(weekly)
            self.last.update(dict.fromkeys(weekly, week))

        self.sites, self.attacks, self.activity = defaultdict(set), Counter(), Counter()
        self.under_pressure = set()
        self.captures, self.founded = _events(window), _events(window, "founded")
        for event in self.captures:
            a, b = event["winner"], event["loser"]
            self.sites[a].add(event["site"])
            self.attacks[a, b] += 1
            if b in self.cites and self.value(b, "cities") <= 2 and not self.played[self.name(b)]:
                self.under_pressure.add(b)
            self.activity.update([a, b])
        self.activity.update(e["winner"] for e in self.founded)
        self.balance = Counter(e["winner"] for e in self.captures + self.founded)
        self.balance.subtract(e["loser"] for e in self.captures)
        self.table = {key: standings(self.stats.values(), key) for key in METRICS}

    def name(self, owner):
        return _name(self.stats[owner])

    def value(self, owner, metric):
        return self.stats[owner]["values"].get(metric)

    def order(self, kind):
        # Time since the last use is more important than the number of digits in a stat.
        keys = list(METRICS)
        turn = self.counts[kind] + list(KINDS).index(kind)
        return sorted(keys, key=lambda k: (k in self.metrics, self.last_metric.get((kind, k), -1),
                                          (keys.index(k) - turn) % len(keys)))

    def priority(self, owners):
        names = [self.name(o) for o in owners]
        last = [self.last.get(n, -10) for n in names]
        return (len(self.used.intersection(names)), self.rematches[frozenset(names)],
                -len(self.under_pressure.intersection(owners)), sum(w >= self.round-2 for w in last), sum(self.played[n] for n in names), max(last))

    def contest(self, owners, preference):
        priority = self.priority(owners)
        return (*priority[:2], *preference, *priority[2:])

    def make(self, kind, owners, reading, *, keys=(), extra=(), **params):
        evidence = [self.cites[o] for o in owners] + list(extra)
        evidence += [_stat_cite(self.window, self.stats[o], k) for o in owners for k in keys]
        return _market(self.window, kind, [self.name(o) for o in owners], reading, evidence,
                       version=RULE_VERSION, owners=list(owners), **params)

    def city(self, kind):
        if kind == "story" and not self.window["complete"]:
            return
        events = self.captures + self.founded
        by_site, sites = defaultdict(list), defaultdict(set)
        for e in events:
            by_site[e["site"]].append(e)
            sites[normalize(e["city"])].add(e["site"])
        eligible = []
        for site, entries in by_site.items():
            last = max(entries, key=lambda e: e["turn"])
            city = last["city"]
            founded = "loser" not in last
            if (len(sites[normalize(city)]) > 1 or any(e["city"] != city for e in entries)
                    or self.window["retired"].get(site, -1) > last["turn"]):
                continue
            cite = _scene(self.scenes, city)
            if not cite:
                continue
            if kind == "story":
                if founded or len(entries) < 2 or self.window["retired"].get(site, -1) == last["turn"]:
                    continue
                actors = [o for o in [last["winner"], last["loser"]] if o in self.cites]
                if not actors:
                    continue
                names = [city, *[self.name(o) for o in actors]]
                line = f"The log shows {len(entries)} changes at {city}, most recently on turn {last['turn']}."
                m = _market(self.window, kind, names, line, [cite, _cite(self.window, last["turn"], site=site)],
                            version=RULE_VERSION, site=site)
                eligible.append(((m["question"] in self.history, -len(entries), self.priority(actors)), m))
                continue
            for role, verb in [("winner", "founded" if founded else "took"), ("loser", "lost")]:
                owner = last.get(role)
                if owner not in self.cites:
                    continue
                n = self.value(owner, "cities")
                # Late-game transfers can make a city threshold stale before
                # it opens. Require agreement with the closing city census.
                if self.form and self.late and self.window["board"]["counts"].get(owner) != n:
                    continue
                # Alternate adding a city with holding ground after a loss.
                defend = role == "loser"
                goal = n if defend else n + 1
                line = f"{self.name(owner)} {verb} {city} on turn {last['turn']} and ended with {n} " + ("city." if n == 1 else "cities.")
                m = self.make(kind, [owner], line, keys=["cities"], target=goal,
                              extra=[cite, _cite(self.window, last["turn"], site=site)])
                priority = (m["question"] in self.history, owner not in self.under_pressure,
                            defend != bool(self.counts[kind] % 2),
                            self.priority([owner]), -len(entries), -last["turn"], city)
                eligible.append((priority, m))
        if eligible:
            return min(eligible, key=lambda item: item[0])[1]

    def rivalry(self):
        # A turn's statistics can predate the loss of a final city on that turn.
        # Check both rivals on the opening board, after captures and revivals.
        pairs = self.pairs
        if not self.historical_rivals:
            board = self.window.get("board")
            if not board or board["turn"] != self.window["end"] or board["start"] != self.window["start"]:
                return
            active = [o for o in self.players if _positive(board["counts"].get(o))
                      and o not in board.get("eliminated", ())]
            pairs = combinations(active, 2)
        candidates = []
        for a, b in pairs:
            x, y = len(self.sites[a]), len(self.sites[b])
            direct = self.attacks[a, b] + self.attacks[b, a]
            if min(x, y) < 3 or not direct or max(x, y) > min(x, y)*2:
                continue
            candidates.append((self.priority([a, b]), -direct, abs(x-y), a, b))
        if not candidates:
            return
        _, _, _, a, b = min(candidates)
        match = bool(self.counts["rivalry"] % 2)
        a, b = sorted((a, b), key=lambda o: len(self.sites[o]), reverse=not match)
        line = f"Distinct cities captured last week · {self.name(a)} {len(self.sites[a])} · {self.name(b)} {len(self.sites[b])}"
        return self.make("rivalry", [a, b], line, extra=[_cite(self.window, self.window["end"])],
                         match=match, founding=False, **({"mapCheck": True} if "ownership" in self.window else {}))

    def race(self, kind):
        for metric in self.order(kind):
            candidates = []
            for a, b in self.pairs:
                if self.late and min(self.value(a, "cities"), self.value(b, "cities")) < 4:
                    continue
                x, y = self.value(a, metric), self.value(b, metric)
                if not _positive(x) or not _positive(y) or x == y:
                    continue
                gap = abs(x-y) / max(x, y)
                if kind == "stat" and gap > .12 or kind == "gap" and not .05 <= gap <= .30:
                    continue
                preference = ()
                if self.form and kind == "gap":
                    owners = [a, b] if x < y else [b, a]
                    preference = (*self.form.risk(kind, owners, [metric], gap=abs(x - y)), gap > .15)
                candidates.append((self.contest([a, b], preference), gap, a, b))
            if not candidates:
                continue
            _, _, a, b = min(candidates)
            hold = kind == "stat" and bool(self.counts[kind] % 2)
            a, b = sorted((a, b), key=lambda o: self.value(o, metric), reverse=hold)
            x, y = self.value(a, metric), self.value(b, metric)
            line = f"{self.name(a)} {_display(x)} · {self.name(b)} {_display(y)}"
            params = {"hold": hold} if kind == "stat" else {"gap": y-x}
            return self.make(kind, [a, b], line, keys=[metric], metric=metric, **params)

    def solo(self, kind):
        for metric in self.order(kind):
            candidates = []
            for owner in self.players:
                value = self.value(owner, metric)
                if not _positive(value):
                    continue
                if kind == "milestone":
                    target = _milestone(value)
                    if self.form:
                        target = self.form.target(owner, metric, target)
                    change = (target-value)/value
                    if .035 <= change <= (.30 if self.form else .20) and (kind, self.name(owner), metric, target) not in self.goals:
                        pref = self.form.risk(kind, [owner], [metric], target=target) if self.form else ()
                        candidates.append((self.contest([owner], pref), abs(change-.1), owner, target))
                else:
                    ranks = self.table[metric]
                    hold = bool(self.counts[kind] % 2)
                    for target in (3, 5, 10, 20):
                        rank = ranks.get(owner)
                        if not rank or len(ranks) < target*2 or (rank <= target) != hold:
                            continue
                        distance = abs(rank - (target if hold else target+1))
                        if distance <= 1 and (kind, self.name(owner), metric, target) not in self.goals:
                            pref = self.form.standing(owner, metric, target) if self.form else ()
                            candidates.append((self.contest([owner], pref), distance, owner, target))
            if not candidates:
                continue
            _, _, owner, target = min(candidates)
            value = self.value(owner, metric)
            if kind == "rank":
                line = f"{self.name(owner)} ranks #{ranks[owner]} of {len(ranks)} with {_display(value)}."
                return self.make(kind, [owner], line, keys=[metric], metric=metric, target=target, hold=hold)
            line = f"{self.name(owner)} has {_display(value)} {METRICS[metric]} and needs {_display(target-value)} more."
            return self.make(kind, [owner], line, keys=[metric], metric=metric, target=target)

    def land(self):
        candidates = []
        for a, b in self.pairs:
            if not self.activity[a] or not self.activity[b]:
                continue
            x, y = self.value(a, "cities"), self.value(b, "cities")
            if min(x, y)*2 < max(x, y):
                continue
            candidates.append((self.priority([a, b]), -min(self.activity[a], self.activity[b]), abs(x-y), a, b))
        if not candidates:
            return
        _, _, _, a, b = min(candidates)
        # A strict win goes to the side with stronger recent expansion. The
        # other side gets the tie when the question asks it to keep pace.
        match = bool(self.counts["land"] % 2)
        a, b = sorted((a, b), key=lambda o: self.balance[o], reverse=not match)
        start = [self.value(o, "cities") for o in (a, b)]
        line = f"Cities at the start · {self.name(a)} {start[0]} · {self.name(b)} {start[1]}"
        return self.make("land", [a, b], line, keys=["cities"], start=start,
                         match=match, extra=[_cite(self.window, self.window["end"])])

    def series(self):
        candidates = []
        for keys in combinations(self.order("series"), 3):
            for a, b in self.pairs:
                if self.late and min(self.value(a, "cities"), self.value(b, "cities")) < 4:
                    continue
                x, y = [[self.value(o, k) for k in keys] for o in (a, b)]
                if not all(_positive(v) for v in x+y):
                    continue
                diffs = [(left-right)/max(left, right) for left, right in zip(x, y)]
                if min(diffs) >= 0 or max(diffs) <= 0 or 0 in diffs or max(map(abs, diffs)) > .45:
                    continue
                if (sum(d > 0 for d in diffs) == 2) != bool(self.counts["series"] % 2):
                    a, b = b, a
                priority = self.priority([a, b])
                pref = ()
                if self.form:
                    pref = (sorted(map(abs, diffs))[1] > .10, *self.form.risk("series", [a, b], keys),
                            max(map(abs, diffs)) > .25)
                candidates.append(((*priority[:2], *pref), len(self.metrics.intersection(keys)), priority[2:],
                                   sum(map(abs, diffs)), a, b, keys))
        if not candidates:
            return
        _, _, _, _, a, b, keys = min(candidates)
        line = " · ".join(f"{METRICS[k].capitalize()} {_display(self.value(a,k))}–{_display(self.value(b,k))}" for k in keys)
        return self.make("series", [a, b], line, keys=keys, metrics=list(keys))

    def finish_pick(self, kind, owners, **params):
        board = self.window["board"]
        source = {"capitals": "capitals", "tech": "technologies"}.get(kind, "counts")
        key = "cities" if source == "counts" else source
        start = [board[source][o] for o in owners]
        names = [self.name(o) for o in owners]
        rule = {"start": start, **params}
        reading = finish.opening(kind, names, rule)
        proof = _cite(self.window, self.window["end"],
                      finish.evidence_kind({"kind": kind, "season": self.window["season"]}),
                      key=key, owners=owners, names=names, values=start,
                      **{k: v for k, v in params.items() if k in ("total", "field")})
        pick = self.make(kind, owners, reading, extra=[proof], **rule)
        if pick["question"] not in self.history:
            return pick

    def endgame(self, kind):
        board = self.window["board"]
        counts = board["counts"]
        size = sum(v > 0 for v in counts.values())
        total = sum(counts.values())
        # With only a few contenders left, a leader can feature in both a
        # close stat race and a different question about outright victory.
        players = [o for o in self.players if counts[o] > 0
                   and (self.name(o) not in self.used or size <= 5)]
        if kind == "attrition":
            # No close stat contest and no reliable capital history. A change
            # in the combined total can still be scored in a two-player game.
            contenders = sorted((o for o in self.players if counts[o]), key=counts.get, reverse=True)
            for a, b in combinations(contenders, 2):
                if pick := self.finish_pick(kind, [a, b], target=(counts[a]+counts[b])*9//10):
                    return pick
            return
        if not players:
            return
        leader = max(counts, key=counts.get)
        # Reserve the leader for a possible clean sweep only after it owns a
        # quarter of all cities. The number of episodes remaining is unknown.
        crown = (1 < size <= 12 and 4*counts[leader] >= total and leader in self.cites
                 and sum(v == counts[leader] for v in counts.values()) == 1)
        if kind == "crown":
            if crown and leader in players:
                return self.finish_pick(kind, [leader], total=total, field=size)
            return
        if crown:
            players = [o for o in players if o != leader]
        if kind == "survival":
            fragile = [o for o in players if counts[o] <= 3 or size <= 5]
            fragile.sort(key=lambda o: (counts[o], self.priority([o]), -self.activity[o]))
            if len(fragile) >= 3 and self.counts[kind] % 2 == 0:
                pick = self.finish_pick(kind, fragile[:3])
                if pick:
                    return pick
            for owner in fragile:
                pick = self.finish_pick(kind, [owner])
                if pick:
                    return pick
        if kind == "capitals":
            capitals = board.get("capitals", {})
            total = sum(capitals.values())
            for o in sorted(players, key=lambda o: (-capitals.get(o, 0), self.priority([o]))):
                if capitals.get(o, 0) >= 2:
                    target = capitals[o] + int(self.counts[kind] % 2 == 0)
                    if target <= total and (pick := self.finish_pick(kind, [o], target=target, total=total)):
                        return pick
        if kind == "tech":
            tech = board["technologies"]
            # A five-tech marker can be verified from counts alone. The cap
            # varies by modset, so never equate a count with a finished tree.
            candidates = []
            for o in players:
                current = tech.get(o, 0)
                goal = 5 * (current//5 + 1)
                if current < 100 or counts[o] < 4 or goal > max(125, max(tech.values())):
                    continue
                candidates.append((goal < 125, goal-current, self.priority([o]), -current, o, goal))
            for _, _, _, _, o, goal in sorted(candidates):
                if pick := self.finish_pick(kind, [o], target=goal):
                    return pick
        if kind == "share":
            candidates = []
            for o in players:
                percentage = 100*counts[o]/total
                if percentage < 4:
                    continue
                target = max(5, 5*round(percentage/5))
                candidates.append((self.priority([o]), abs(percentage-target), -percentage, o, target))
            for _, _, _, o, target in sorted(candidates):
                if pick := self.finish_pick(kind, [o], total=total, target=target):
                    return pick
        if kind == "empire":
            candidates = []
            for a, b in combinations(players, 2):
                if min(counts[a], counts[b]) < 4:
                    continue
                diff = abs(counts[a]-counts[b])/max(counts[a], counts[b])
                if diff <= .3:
                    candidates.append((self.priority([a, b]), diff, a, b))
            for _, _, a, b in sorted(candidates):
                pair = sorted([a, b], key=counts.get, reverse=bool(self.counts[kind] % 2))
                if pick := self.finish_pick(kind, pair):
                    return pick

    def choose(self):
        options = {"front": self.city, "story": self.city, "rivalry": lambda _: self.rivalry(),
                   "stat": self.race, "gap": self.race, "land": lambda _: self.land(),
                   "series": lambda _: self.series(), "rank": self.solo, "milestone": self.solo}
        picks = []
        for i, kinds in enumerate(REGULAR):
            # Avoid two city-count duels on one card when another contest fits.
            war = picks and picks[0]["weekly"]["kind"] == "rivalry"
            pick = None
            if self.late:
                variants = FINISH[i]
                if i == 2 and self.last_kind.get("tech", -2) == self.round-1:
                    variants = tuple(reversed(variants))
                if i == 1 and self.last_kind.get("capitals", -2) == self.round-1:
                    variants = ()
                # Break up consecutive city duels with a best-of-three
                # between established powers, unless a sweep is in play.
                for kind in variants:
                    if kind == "empire" and self.last_kind.get(kind, -2) == self.round-1:
                        pick = self.series()
                        if pick and not self.used.intersection(participants(pick)):
                            break
                    pick = self.endgame(kind)
                    if pick:
                        break
            if not pick:
                for kind in sorted(kinds, key=lambda k: (bool(war) and k == "land", self.last_kind.get(k, -1))):
                    pick = options[kind](kind)
                    if pick:
                        break
            if not pick and self.late:
                for kind in FALLBACK[i]:
                    pick = self.endgame(kind)
                    if pick:
                        break
            if not pick:
                return []
            self.used.update(participants(pick))
            if "metric" in pick["weekly"]:
                self.metrics.add(pick["weekly"]["metric"])
            picks.append(pick)
        return picks


def generate(window, current, history=(), *, historical_rivals=False, recent=None):
    """No closing evidence or result metadata is passed into this rotation."""
    return Rotation(window, current, history, historical_rivals=historical_rivals, recent=recent).choose()
