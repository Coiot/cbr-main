"""Summarize the frozen Season 5 Markets replay. Reads local files only."""

import argparse
from collections import Counter
from dataclasses import dataclass
import json
from pathlib import Path
from statistics import mean

from weekly_markets import KINDS, METRICS, SLOTS, SLOT_TITLES

BASE = Path(__file__).resolve().parents[2]
PLAY = "http://127.0.0.1:8172/labs/prediction-market/?view=markets&season=5&format=weekly&episode="


@dataclass
class Pick:
    question: str
    rule: dict
    subjects: list
    result: dict

    @property
    def kind(self):
        return self.rule["kind"]

    @property
    def civs(self):
        # The first City watch subject is always a place, even if the city
        # shares its name with a civilization.
        return self.subjects[1:] if self.kind == "story" else self.subjects

    @property
    def outcome(self):
        return self.result["outcome"]


def read_weeks(archive, timeline, *, original=False):
    slots = (("rivalry",), ("stat",), ("story",)) if original else SLOTS
    if archive.get("season") != 5 or archive.get("format") != "weekly" or not archive["rounds"]:
        raise ValueError("Choose a Season 5 weekly replay with results.")
    roster = {c["name"].removeprefix("The ") for c in timeline["release"]["civilizations"]} - {"Babylon"}
    weeks = {}
    for row in archive["rounds"]:
        n = row["target"]
        markets = row["markets"]
        results = {r["id"]: r for r in row["results"]}
        if (row["episode"] != n-1 or n in weeks or len(markets) != len(slots)
                or len(markets) != len(row["results"])
                or set(results) != set(range(1, len(markets)+1))):
            raise ValueError(f"Check Episode {n} and its question numbers.")
        week = {}
        for i, market in enumerate(markets, 1):
            pick = Pick(market["question"], market["weekly"], market["subjects"], results[i])
            if (pick.question != pick.result["question"] or pick.outcome not in ("Yes", "No", "Void")
                    or pick.kind not in slots[i-1] or pick.rule["identity"] != timeline["id"]
                    or pick.rule["openingTurn"] != markets[0]["weekly"]["openingTurn"]
                    or not set(pick.civs) <= roster):
                raise ValueError(f"Check Episode {n}, question {i} against the selected timeline and results.")
            week[pick.kind] = pick
        weeks[n] = week
    return dict(sorted(weeks.items())), roster


def settled(picks):
    return sum(p.outcome != "Void" for p in picks)


def rate(picks):
    count = settled(picks)
    return f"{count}/{len(picks)} ({count/len(picks):.1%})"


def appearances(weeks):
    return {n: {c for p in week.values() for c in p.civs} for n, week in weeks.items()}


def summary(weeks):
    picks = [p for w in weeks.values() for p in w.values()]
    civs = appearances(weeks)
    counts = Counter(p.outcome for p in picks)
    metrics = {n: w["stat"].rule["metric"] for n, w in weeks.items() if "stat" in w}
    pairs = [tuple(sorted(p.civs)) for p in picks if len(p.civs) == 2 and p.kind != "story"]
    adjacent = [n for n in weeks if n-1 in weeks]
    return {
        "total": len(picks), "settled": settled(picks), "yes": counts["Yes"], "no": counts["No"],
        "void": counts["Void"], "rate": rate(picks),
        "full": sum(settled(w.values()) == len(w) for w in weeks.values()),
        "kinds": len({p.kind for p in picks}), "wordings": len({p.question for p in picks}),
        "civs": len(set().union(*civs.values())), "average": round(mean(map(len, civs.values())), 2),
        "pairs": len(pairs), "uniquePairs": len(set(pairs)),
        "adjacent": len(adjacent), "returning": sum(bool(civs[n] & civs[n-1]) for n in adjacent),
        "repeatStat": sum(metrics[n] == metrics[n-1] for n in adjacent if n in metrics and n-1 in metrics),
        "metrics": Counter(metrics.values()),
    }


def comparison(weeks, previous):
    old, new = summary(previous), summary(weeks)
    change = 100*(new["settled"]/new["total"] - old["settled"]/old["total"])
    lines = [f"Settlement changed by **{change:+.1f} percentage points** over the same {len(weeks)} weeks. "
             f"The four-question rotation settled {new['settled']-old['settled']} more questions "
             f"and left {old['void']-new['void']} fewer unresolved.", "",
             "| Measure | Three picks | Four picks |", "|---|---:|---:|"]
    for label, fmt in (
            ("Settled", "{rate}"), ("Yes / No / Void", "{yes} / {no} / {void}"),
            ("Weeks with every question settled", "{full}"), ("Question types", "{kinds}"),
            ("Distinct question wordings", "{wordings}/{total}"), ("Civilizations featured", "{civs}"),
            ("Average civilizations per week", "{average:.2f}"), ("Unique head-to-head pairs", "{uniquePairs}/{pairs}"),
            ("Weeks bringing back any civilization from the previous week", "{returning}/{adjacent}"),
            ("Stat race repeats the previous metric", "{repeatStat}/{adjacent}")):
        lines.append(f"| {label} | {fmt.format(**old)} | {fmt.format(**new)} |")
    lines += ["", "## Stat race rotation", "", "| Metric | Three picks | Four picks |", "|---|---:|---:|"]
    for key, name in METRICS.items():
        lines.append(f"| {name.capitalize()} | {old['metrics'][key]} | {new['metrics'][key]} |")
    lines += ["", "## Season by phase", "",
              "| Episodes scored | Three picks | Four picks | Unique civs before | Unique civs now |",
              "|---|---:|---:|---:|---:|"]
    for start, end in [(2, 14), (15, 28), (29, 42)]:
        phase = [i for i in weeks if start <= i <= end]
        if phase:
            a, b = [summary({n: data[n] for n in phase}) for data in (previous, weeks)]
            lines.append(f"| {phase[0]}–{phase[-1]} | {a['rate']} | {b['rate']} | {a['civs']} | {b['civs']} |")
    return lines


def load_pair(archive, timeline, baseline):
    weeks, roster = read_weeks(archive, timeline)
    previous, _ = read_weeks(baseline, timeline, original=True)
    if (weeks.keys() != previous.keys()
            or any(weeks[n]["stat"].rule["openingTurn"] != w["stat"].rule["openingTurn"]
                   for n, w in previous.items())
            or {r["target"]: r["endpoint"] for r in archive["rounds"]}
            != {r["target"]: r["endpoint"] for r in baseline["rounds"]}):
        raise ValueError("Weekly archives must cover the same turns and episodes.")
    return weeks, roster, previous


def report(archive, timeline, baseline):
    weeks, roster, previous = load_pair(archive, timeline, baseline)
    picks = [p for w in weeks.values() for p in w.values()]
    civs, past = appearances(weeks), appearances(previous)
    frequencies = Counter(c for names in civs.values() for c in names)
    newcomers = sorted(frequencies.keys() - set().union(*past.values()))
    lines = [
        "# Cylinder Exchange · Season 5 weekly replay", "",
        "[Explore all results](previews/season5.html) · [Play the opening week on Markets](" + PLAY + "2)", "",
        *comparison(weeks, previous), "",
        "## Which questions settled?", "",
        "| Question | Settled | Yes | No | Void |", "|---|---:|---:|---:|---:|"]
    for slot in SLOTS:
        for k in slot:
            subset = [p for p in picks if p.kind == k]
            if subset:
                c = Counter(p.outcome for p in subset)
                lines.append(f"| {KINDS[k]} | {rate(subset)} | {c['Yes']} | {c['No']} | {c['Void']} |")
    lines += ["", "A city changing hands can now set up a question about the next closing city count. "
              "Both answers can be verified even when the capture log has gaps. "
              "Rivalries still need recorded activity from each side when that log is incomplete.", "",
              "| Episode | Voids | Missing evidence |", "|---|---:|---|"]
    for n, week in weeks.items():
        voids = [p for p in week.values() if p.outcome == "Void"]
        if voids:
            reasons = dict.fromkeys(p.result["reason"] for p in voids)
            lines.append(f"| [{n}]({PLAY}{n}) | {len(voids)} | {' '.join(reasons)} |")
    lines += ["", "## Who featured?", "",
              f"{len(frequencies)} of {len(roster)} civilizations appeared. "
              f"Each week featured {min(map(len, civs.values()))} to {max(map(len, civs.values()))}. "
              + (f"New appearances included {', '.join(newcomers)}." if newcomers else ""), "",
              "| Weeks featured | Count | Civilizations |", "|---|---:|---|"]
    for count in sorted({frequencies[c] for c in roster}, reverse=True):
        names = sorted(c for c in roster if frequencies[c] == count)
        lines.append(f"| {count or '**Never**'} | {len(names)} | {', '.join(names)} |")
    lines += ["", "## Method", "",
              "Episode 1 supplies the first opening. Each round uses only the opening episode’s scenes, turn log, "
              "statistics and earlier selections. The questions are frozen before reading the next interval. "
              "Both versions use the same map release and endpoints. The rotation was developed on Season 5, "
              "so this historical result does not predict Season 6 settlement.", "",
              "Each civilization counts once per week. Babylon is excluded. City watch counts civilizations "
              "mentioned on its card and excludes the city itself. Pair counts include only direct two-civilization "
              "contests, in either order. Wordings are exact question texts. A Void returns play credits.", "",
              "## Every week on Markets", "",
              "| Episode | Settled before | Settled now | Civs | " + " | ".join(SLOT_TITLES) + " |",
              "|---|---:|---:|---:|---|---|---|---|"]
    for n, week in weeks.items():
        cells = [f"**{p.outcome}** · {p.question}" for p in week.values()]
        lines.append(f"| [{n}]({PLAY}{n}) | {settled(previous[n].values())}/3 | {settled(week.values())}/4 "
                     f"| {len(civs[n])} | " + " | ".join(cells) + " |")
    return "\n".join(lines) + "\n"


def preview_data(archive, timeline, baseline):
    """Only for the local results gallery. The playable page withholds the answers."""
    weeks, roster, previous = load_pair(archive, timeline, baseline)

    def questions(week):
        return [{"kind": KINDS[p.kind], "civs": p.civs, "text": p.question, "answer": p.outcome,
                 "reason": p.result["reason"], "opening": p.rule["reading"]} for p in week.values()]

    return {
        "play": PLAY, "roster": sorted(roster), "slots": SLOT_TITLES,
        "current": summary(weeks), "baseline": summary(previous),
        "notes": [
            "Recent captures and settlements set up city targets. Rivalries need evidence for both sides in a partial log.",
            "Close contests rotate through science, production, game score, culture and military strength.",
            "Can a civilization hit a milestone or move into the top standings? Tied scores share a rank.",
            "Compare net city gains, close a deficit or win two of three stats. A missing closing reading voids the pick.",
        ],
        "weeks": [{"episode": n, "questions": questions(week), "previous": questions(previous[n])}
                  for n, week in weeks.items()],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, default=Path(__file__).with_name("season5-weekly.json"))
    parser.add_argument("--baseline", type=Path, default=Path(__file__).with_name("season5-three.json"))
    parser.add_argument("--timeline", type=Path, default=BASE / ".tools/exchange/replay-s5-1-42/timeline.json")
    parser.add_argument("--output", type=Path, help="Write Markdown to this file. Defaults to standard output.")
    parser.add_argument("--preview-data", type=Path, help="Write the spoiler gallery’s season5-data.js.")
    args = parser.parse_args()
    archive = json.loads(args.archive.read_text(encoding="utf-8"))
    timeline = json.loads(args.timeline.read_text(encoding="utf-8"))
    baseline = json.loads(args.baseline.read_text(encoding="utf-8"))
    content = report(archive, timeline, baseline)
    if args.preview_data:
        data = json.dumps(preview_data(archive, timeline, baseline), ensure_ascii=False, indent=2)
        args.preview_data.write_text("const replay = " + data + ";\n", encoding="utf-8")
    if args.output:
        args.output.write_text(content, encoding="utf-8")
    else:
        print(content, end="")


if __name__ == "__main__":
    main()
