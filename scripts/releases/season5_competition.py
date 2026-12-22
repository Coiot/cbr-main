"""Offline Season 5 competitiveness audit. Only derived summaries leave the replay workspace."""
import argparse
from collections import Counter, defaultdict
from functools import lru_cache
from hashlib import sha256
import json
from pathlib import Path

from season5_map import ROOT, SITE
from weekly_rules import KINDS, map_window, _events
from weekly_report import read_weeks, summary
from weekly_form import BINARY, PERCENT, decision, trend

MAP = BINARY | {"share", "capitals", "empire"}


def tight(kind, margin):
    if kind in BINARY:
        return False
    if kind == "rank":
        return margin in (0, -1)
    return abs(margin) <= (5 if kind in PERCENT else 1)


def classify(rule, values):
    """Classify the finish, keeping missing turns distinct from a No."""
    kind = rule["kind"]
    trace = [decision(rule, v) if v is not None else (None, None) for v in values]
    won, margin = trace[-1]
    if won is None:
        raise ValueError("Missing closing reading.")
    switches = [i for i in range(1, len(trace)) if None not in (trace[i-1][0], trace[i][0])
                and trace[i-1][0] != trace[i][0]]
    last = switches[-1] if switches else None
    late = bool(last and last > (len(trace)-1)*.75 and trace[last][0] == won
                and all(side == won for side, _ in trace[last:]))
    complete = None not in values
    flat = complete and len(set(values)) == 1
    close = tight(kind, margin) and len(set(values)-{None}) > 1
    unopposed = complete and not switches
    label = ("Static" if flat else "Close" if close else "Late swing" if late else
             "Unchallenged" if unopposed else "Other")
    return {"label": label, "late": late, "flips": len(switches), "complete": complete,
            "path": "".join("?" if v is None else "Y" if v else "N" for v, _ in trace),
            "last": rule["openingTurn"] + last if last else None,
            "margin": margin,
            "unit": "%" if kind in PERCENT else " pp" if kind == "share" else ""}


class History:
    def __init__(self, source):
        self.timeline = json.loads((ROOT / "timeline.json").read_text())
        package = source.read_bytes()
        if sha256(package).hexdigest() != self.timeline["id"]:
            raise ValueError("Choose the matching published Season 5 package.")
        game = json.loads(package)
        self.stats = {p["owner"]: p["values"] for p in game.pop("statistics")["players"]}
        if game != self.timeline["release"]:
            raise ValueError("Wrong map history.")
        self.ends = {int(b["episode"]): b["turn"] for b in game["bookmarks"]}
        self.players = [c["ownerId"] for c in game["civilizations"] if c["name"] != "Babylon"]
        self.cities, self.capitals = {}, {}
        events, living, founded = defaultdict(list), {}, set()
        for e in game["events"]:
            if e["kind"] in ("found", "raze", "capture"):
                events[e["turn"]].append(e)
        for t in range(game["firstTurn"], game["lastTurn"]+1):
            for e in events[t]:
                for site in e["tiles"]:
                    o = e["owner"]
                    if e["kind"] == "found":
                        living[site] = (o, o not in founded)
                        founded.add(o)
                    elif e["kind"] == "raze":
                        living.pop(site, None)
                    else:
                        living[site] = (o, living[site][1])
            self.cities[t] = Counter(o for o, _ in living.values())
            self.capitals[t] = Counter(o for o, capital in living.values() if capital)
        self.events = {n: _events(map_window(self.timeline, {}, n)) for n in self.ends if n >= 2}

    def value(self, o, key, t):
        series = self.stats[o].get(key, [])
        return series[t] if t < len(series) else None

    @lru_cache(maxsize=512)
    def ranks(self, key, t):
        scores = {o: self.value(o, key, t) for o in self.players if (self.value(o, "cities", t) or 0) > 0}
        if None in scores.values():
            return {}
        places = {v: len(scores)-i for i, v in enumerate(sorted(scores.values()))}
        return {o: places[v] for o, v in scores.items()}

    def reading(self, rule, t):
        kind, owners = rule["kind"], rule["owners"]
        a = owners[0]
        if kind in MAP:
            cities = self.cities[t]
            if kind == "share":
                return (100*cities[a]/sum(cities.values()),)
            if kind == "crown":
                return (sum(cities.values())-cities[a],)
            counts = self.capitals[t] if kind == "capitals" else cities
            return tuple(counts[o] for o in owners)
        if kind == "rank":
            values = (self.ranks(rule["metric"], t).get(a),)
        else:
            keys = rule.get("metrics") or ["technologies" if kind == "tech" else rule.get("metric", "cities")]
            values = tuple(self.value(o, key, t) for key in keys for o in owners)
        return None if None in values else values

    def trace(self, rule, n):
        first, last = self.ends[n-1], self.ends[n]
        if rule["openingTurn"] != first:
            raise ValueError("Mismatched opening turn.")
        if rule["kind"] == "rivalry":
            sites = {o: set() for o in rule["owners"]}
            events = defaultdict(list)
            for e in self.events[n]:
                if e["winner"] in sites:
                    events[e["turn"]].append(e)
            for t in range(first, last + 1):
                for e in events[t]:
                    sites[e["winner"]].add(e["site"])
                yield tuple(map(len, sites.values()))
        else:
            reached = None
            for t in range(first, last + 1):
                values = self.reading(rule, t)
                if rule["kind"] == "tech" and t > first and values and values[0] >= rule["target"]:
                    reached = max(reached or values, values)
                yield reached or values

    def score(self, week, market, result):
        n, rule = week["target"], market["weekly"]
        kind = rule["kind"]
        data = {"episode": n, "slot": result["id"], "type": KINDS[kind], "question": market["question"],
                "opening": rule["reading"], "answer": result["outcome"], "reason": result["reason"]}
        if result["outcome"] == "Void":
            return {**data, "label": "Void"}
        past = [] if kind == "rivalry" else [self.reading(rule, self.ends[j]) for j in range(max(1,n-4), n)]
        prediction = trend(rule, past)
        values = list(self.trace(rule, n))
        analysis = classify(rule, values)
        if analysis["path"][-1] != result["outcome"][0]:
            raise ValueError(f"Replay mismatch at {n} · {market['question']} vs {result['reason']}")
        return {**data, **analysis, "start": rule["openingTurn"], "end": week["endpoint"]["turn"],
                "prediction": None if prediction is None else "Yes" if prediction else "No",
                "tested": len(past) == 4 and None not in past and kind not in BINARY}

    def audit(self, archive):
        weeks, _ = read_weeks({**archive, "format": "weekly"}, self.timeline)
        items = []
        if list(weeks) != list(range(2, 43)):
            raise ValueError("Expected all 41 Season 5 rounds.")
        for w in sorted(archive["rounds"], key=lambda row: row["target"]):
            if w["endpoint"]["turn"] != self.ends[w["target"]]:
                raise ValueError("Mismatched endpoint.")
            results = {r["id"]: r for r in w["results"]}
            for i, market in enumerate(w["markets"], 1):
                items.append(self.score(w, market, results[i]))
        return {"summary":summary(weeks), "items":items}


def describe(data):
    items = data["items"]
    print(data["summary"]["rate"], Counter(q["label"] for q in items))
    tense = [q for q in items if q["label"] in ("Close", "Late swing")]
    easy = [q for q in items if q["label"] in ("Static", "Unchallenged") and q["prediction"] == q["answer"]]
    print(f"Close or late: {len(tense)} across {len({q['episode'] for q in tense})} weeks. Likely obvious: {len(easy)}.")
    print("Format / total / close / other late / static / unchallenged / other")
    for name in ["All"] + list(dict.fromkeys(q["type"] for q in items)):
        group = [q for q in items if name in ("All", q["type"])]
        predicted = [q for q in group if q.get("prediction")]
        print(name, len(group), *(sum(q["label"] == label for q in group)
              for label in ("Close", "Late swing", "Static", "Unchallenged", "Other")),
              "predicted/correct/tested", len(predicted), sum(q["prediction"] == q["answer"] for q in predicted),
              sum(bool(q.get("tested")) for q in group))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("--preview", action="store_true", help="Refresh the local review after both full replays")
    args = parser.parse_args()
    history = History(args.source)
    report = {}
    for variant in ("active", "competitive"):
        archive = json.loads((ROOT / f"season5-{variant}.json").read_text())
        if archive["format"] != variant:
            raise ValueError(f"Expected the {variant} rotation.")
        output = history.audit(archive)
        print(variant)
        describe(output)
        (ROOT / f"competition-{variant}.json").write_text(json.dumps(output, ensure_ascii=False, indent=2)+"\n")
        report[variant] = output
    if args.preview:
        if any(data["summary"]["void"] for data in report.values()):
            raise ValueError("Review unresolved questions before replacing the fully settled preview.")
        path = SITE / "design-review/community-season/previews/competition-data.js"
        path.write_text("const replay = " + json.dumps(report, ensure_ascii=False, separators=(",", ":")) + ";\n")
