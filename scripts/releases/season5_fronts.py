"""Controlled Season 5 experiment replacing only the Front line slot.

Run after --competitive. Freeze every opening before inspecting the next
interval. All three alternatives use the published map's end-of-turn frames.
"""
import argparse
from collections import Counter, defaultdict
from itertools import combinations
import json
from pathlib import Path
import subprocess

import prediction_drafts
import ranking_briefs as sources
from automation_files import atomic_json
from validation import album_data
from season5_competition import History, classify
from season5_map import HERE, ROOT, SITE
from terminology import fingerprint
from weekly_form import trend
from weekly_markets import mention
from weekly_rules import _cite

TITLES = {"territory": "Border race", "siege": "Contested city", "captureRace": "Capture race"}
VOID = "Void if the published map cannot verify the result."


def frames(history):
    data = subprocess.check_output(["node", HERE / "season5-fronts.mjs", ROOT / "timeline.json"])
    rows = [json.loads(line) for line in data.splitlines()]
    if [f["turn"] for f in rows] != list(range(history.ends[42]+1)):
        raise ValueError("Missing map frames.")
    for end in history.ends.values():
        if Counter(c[2] for c in rows[end]["sites"]) != history.cities[end]:
            raise ValueError("Map frames disagree with the published city counts.")
    return rows


def transfers(rows):
    """Distinct sites per taker, including a recapture on a later turn."""
    taken = defaultdict(set)
    for f in rows:
        for site, _, _, owner in f["changes"]:
            if owner is not None:
                taken[owner].add(site)
    return taken


def tiles(frame, owners):
    return tuple(frame["tiles"].get(str(o), 0) for o in owners)


def candidates(n, opening, markets, past, roster):
    """Only the opening episode's frames, article and already selected picks."""
    frame = opening[-1]
    album = SITE / f"src/albums/s5/Episode{n}.md"
    scenes = prediction_drafts.episode_scenes(album_data(album.read_text()),
                                              f"{sources.SITE_URL}/albums/s5/Episode{n}/", str(n))
    alive = {owner for _, _, owner, _ in frame["sites"]}
    used = {name for m in markets[1:] for name in m["subjects"]}
    cites = {o: cite for o in sorted(alive) if o in roster and roster[o] not in used
             and (cite := mention(scenes, roster[o], 5))}
    seen = Counter(o for m in past for o in m["weekly"]["owners"])
    pairs = {frozenset(m["weekly"]["owners"]) for m in past}
    # After the first five weeks of picks, make room
    # for the original subject if they have yet to appear in the new slate.
    original = markets[0]["weekly"]["owners"][0] if n > 5 else None
    proposed = {}
    choices = defaultdict(list)

    def offer(kind, owners, priority, question, reading, yes, no, **kwargs):
        if any(m["question"] == question for m in past):
            return
        w = markets[0]["weekly"]
        proof = _cite({"season": 5}, frame["turn"], "map_tiles" if kind == "territory" else "map_cities",
                      owners=owners, **kwargs)
        item = {"question": question, "yes": yes, "no": no, "void": VOID, "rationale": reading,
                "subjects": [roster[o] for o in owners], "topic": TITLES[kind],
                "evidence": [cites[o] for o in owners] + [proof],
                "weekly": {"kind": kind, "owners": owners, "openingTurn": frame["turn"], "reading": reading,
                           "season": 5, "identity": w["identity"], **kwargs}}
        choices[kind].append(((frozenset(owners) in pairs if len(owners) > 1 else False,
                               not (original in owners and not seen[original]), *priority, sum(seen[o] for o in owners), owners), item))

    # Compare whole territories. Rotate between a leader defending a narrow
    # advantage and a challenger trying to overturn it.
    defend = sum(m["weekly"]["kind"] == "territory" for m in past) % 2
    for a, b in combinations(cites, 2):
        owners = sorted([a, b], key=lambda o: tiles(frame, [o]), reverse=bool(defend))
        x, y = tiles(frame, owners)
        if min(x, y) <= 0 or abs(x-y) <= 2*len(frame["disputed"]) or abs(x-y) > .15*max(x, y):
            continue
        a, b = (roster[o] for o in owners)
        verb = "stay ahead of" if defend else "overtake"
        offer("territory", owners, (abs(x-y)/max(x, y),),
              f"Will {a} {verb} {b} in territory?",
              f"Tiles controlled · {a} {x:,} · {b} {y:,}",
              f"{a} controls more tiles on the closing map, including water.",
              f"{b} has as many or more tiles at the close.", start=[x, y])

    flips = Counter((site, city) for f in opening for site, city, _, o in f["changes"] if o is not None)
    names = Counter(name for _, _, _, name in frame["sites"])
    for site, city, owner, name in frame["sites"]:
        count = flips[site, city]
        if (count < 5 or owner not in cites or frame["disputed"] or not name
                or not any(i == site for f in opening[-2:] for i, _, _, _ in f["changes"])
                or name == "Unnamed city" or names[name] != 1):
            continue
        a = roster[owner]
        offer("siege", [owner], (-count,), f"Will {a} hold {name} at the close?",
              f"{name} changed hands {count} times last episode. {a} holds it now.",
              f"{a} holds the original city on the closing map. Retaking it counts.",
              "Another civilization holds it or the original city has been razed.",
              site=site, city=city, name=name)

    # Match three active captors with comparable recent performances.
    taken = transfers(opening)
    contenders = [o for o in cites if taken[o]]
    for trio in combinations(contenders, 3):
        owners = sorted(trio, key=lambda o: -len(taken[o]))
        x, y, z = [len(taken[o]) for o in owners]
        if y < 2 or x > 2*y or any(f["disputed"] for f in opening):
            continue
        a, b, c = [roster[o] for o in owners]
        offer("captureRace", owners, (abs(x-y), -z, -x),
              f"Will {a} match or beat both {b} and {c} in cities captured?",
              f"Sites taken last episode · {a} {x} · {b} {y} · {c} {z}",
              f"{a} ties or beats each rival individually, even at zero. Count each site once per taker across turn-end maps.",
              "At least one rival takes more sites. Foundings and same-turn reversals do not count.", start=[x, y, z], match=True)

    for kind, pool in choices.items():
        proposed[kind] = min(pool, key=lambda p: p[0])[1]
    return proposed


def disputed_margin(frame, counts):
    # Even moving every disputed tile from the winner to the loser must
    # leave the decision unchanged.
    return bool(frame["disputed"]) and abs(counts[0] - counts[1]) <= 2 * len(frame["disputed"])


def trace(rule, rows):
    """Opening through close inclusive. Never infer a transfer from a raze."""
    if not rows or [f["turn"] for f in rows] != list(range(rule["openingTurn"], rows[-1]["turn"]+1)):
        raise ValueError("The map interval is incomplete.")
    kind, owners = rule["kind"], rule["owners"]
    if kind == "territory":
        if tiles(rows[0], owners) != tuple(rule["start"]):
            raise ValueError("Wrong opening territory.")
        for f in rows:
            counts = tiles(f, owners)
            yield None if disputed_margin(f, counts) else counts
    elif kind == "siege":
        site, city = rule["site"], rule["city"]
        owner = owners[0]
        if [site, city, owner, rule["name"]] not in rows[0]["sites"]:
            raise ValueError("Wrong opening city.")
        yield (owner,)
        for f in rows[1:]:
            for index, uid, _, new in f["changes"]:
                if index == site and uid == city and owner is not None:
                    owner = new
            yield (owner,)
    elif kind == "captureRace":
        taken = defaultdict(set)
        yield (0, 0, 0)
        for f in rows[1:]:
            for site, _, _, owner in f["changes"]:
                if owner in owners:
                    taken[owner].add(site)
            yield tuple(len(taken[o]) for o in owners)
    else:
        raise ValueError("Unknown map contest.")


def resolve(market, rows, roster):
    rule = market["weekly"]
    kind = rule["kind"]
    closing = rows[-1]
    values = list(trace(rule, rows))
    final = values[-1]
    names = market["subjects"]
    result = {"id": 1, **{k: market[k] for k in ("question", "yes", "no", "void")}}
    uncertain = False
    if kind == "territory":
        if final is None:
            return {**result, "outcome": "Void", "reason": "Disputed tiles can affect the result.", "evidence": []}, {"label": "Void"}
        reason = "Tiles controlled · " + " · ".join(f"{n} {v:,}" for n, v in zip(names, final))
        won = final[0] > final[1]
    elif kind == "siege":
        site = rule["site"]
        uncertain = any(site in f["disputed"] for f in rows)
        owner = next((o for i, uid, o, _ in closing["sites"] if i == site and uid == rule["city"]), None)
        if (owner,) != final:
            raise ValueError("Closing city disagrees with the transfer history.")
        won = owner == rule["owners"][0]
        reason = f"{roster[owner]} held {rule['name']}." if owner is not None else f"{rule['name']} was razed."
    else:
        uncertain = any(f["disputed"] for f in rows)
        won = final[0] >= max(final[1:])
        reason = "Sites taken · " + " · ".join(f"{n} {v}" for n, v in zip(names, final))
    if uncertain:
        return {**result, "outcome": "Void", "reason": "Map conflicts can affect the result.", "evidence": []}, {"label": "Void"}
    analysis = classify(rule, values)
    if (analysis["path"][-1] == "Y") != won:
        raise ValueError("Turn audit disagrees with settlement.")
    proof = _cite({"season": 5}, closing["turn"], market["evidence"][-1]["kind"], values=final)
    return {**result, "outcome": "Yes" if won else "No",
            "reason": f"Turn {closing['turn']} · {reason}", "evidence": [proof]}, analysis

def run(history, board, archive, baseline, mode="mixed"):
    roster = {c["ownerId"]: c["name"].removeprefix("The ")
              for c in history.timeline["release"]["civilizations"] if c["name"] != "Babylon"}
    rounds, past, modified = [], [], []
    played = []
    for row in archive["rounds"]:
        n, old = row["episode"], row["markets"][0]
        if row["target"] != n+1 or n != len(rounds)+1 or row["draft"] != fingerprint(row["markets"]):
            raise ValueError("Stale comparison draft.")
        if old["weekly"]["kind"] != "front":
            past.extend(row["markets"])
            rounds.append(row)
            continue
        start = history.ends[n]
        opening = board[history.ends.get(n-1, 0)+1:start+1]
        options = candidates(n, opening, row["markets"], past, roster)
        if mode == "mixed":
            # Prefer borders while cities are still being founded. Once the
            # front is active, rotate through all eligible question types.
            if "siege" in options and "siege" not in played[-5:]:
                kind = "siege"
            elif "captureRace" in options and "captureRace" not in played[-1:]:
                kind = "captureRace"
            else:
                kind = "territory"
        elif mode in options:
            kind = mode
        else:
            past.extend(row["markets"])
            rounds.append(row)
            continue
        played.append(kind)
        markets = [options[kind], *row["markets"][1:]]
        digest = fingerprint(markets)
        past.extend(markets)
        stop = history.ends[n+1]
        result, analysis = resolve(markets[0], board[start:stop+1], roster)
        if fingerprint(markets) != digest:
            raise ValueError("Opening changed during resolution.")
        new = {**row, "draft": digest, "markets": markets, "results": [result, *row["results"][1:]],
               "earlier": old["question"]}
        rounds.append(new)
        item = {"episode": n+1, "slot": 1, "type": TITLES[kind], "question": markets[0]["question"],
                "opening": markets[0]["rationale"], "answer": result["outcome"], "reason": result["reason"],
                "start": start, "end": stop, "tested": False, "prediction": None, **analysis}
        if kind == "territory" and n >= 4:
            readings = [tiles(board[history.ends[j]], markets[0]["weekly"]["owners"]) for j in range(n-3, n+1)]
            if all(min(x) > 0 for x in readings):
                pick = trend(markets[0]["weekly"], readings)
                item.update(tested=True, prediction=None if pick is None else "Yes" if pick else "No")
        modified.append(item)
    replacements = {q["episode"]: q for q in modified}
    items = [replacements.get(q["episode"], q) if q["slot"] == 1 else q for q in baseline]
    return rounds, items, modified


def stats(items):
    return (len(items), Counter(q["label"] for q in items),
            len({q["episode"] for q in items if q["label"] in ("Close", "Late swing")}),
            Counter(q["answer"] for q in items))


def publish(rounds, items, changes, archive, trials):
    """Publish a local lab fixture only after verifying the controlled swap."""
    original = archive["rounds"]
    if (len(items) != 164 or len(changes) != 26 or any(q["answer"] == "Void" for q in items)
            or len({q["question"] for q in items}) != len(items)):
        raise ValueError("Review the incomplete or repeated picks before updating Markets.")
    for row, old in zip(rounds, original, strict=True):
        first = int(old["markets"][0]["weekly"]["kind"] == "front")
        if (row["target"] != old["target"] or row["markets"][first:] != old["markets"][first:]
                or row["results"][first:] != old["results"][first:]
                or (first and row["markets"][0]["weekly"]["kind"] not in TITLES)):
            raise ValueError("Only the original Front line slots can change.")
    # Compact lab edition. The full reproducible drafts remain in the local workspace.
    lab = []
    for w in rounds:
        row = {k: w[k] for k in ("episode", "target", "endpoint")}
        if "earlier" in w:
            row["earlier"] = w["earlier"]
        row["markets"], row["results"] = [], []
        for m, r in zip(w["markets"], w["results"], strict=True):
            q = items[(w["episode"]-1)*4+r["id"]-1]
            if q["question"] != m["question"] or q["answer"] != r["outcome"]:
                raise ValueError("Wrong comparison slot.")
            rule = {k: v for k, v in m["weekly"].items() if k in ("kind", "openingTurn", "reading", "mapCheck")}
            row["markets"].append({k: m[k] for k in ("question", "yes", "no", "void", "evidence", "subjects")})
            row["markets"][-1]["weekly"] = rule
            row["results"].append({**r, "path": q["path"], "finish": q["label"]})
        lab.append(row)
    fixture = {"season": 5, "format": "fronts", "rounds": lab}
    (HERE / "season5-fronts.json").write_text(json.dumps(fixture, ensure_ascii=False, separators=(",", ":"))+"\n")
    write_report(items, changes, trials)


def write_report(items, changes, trials):
    previous = trials["baseline"]
    old = [q for q in previous if q["type"] == "Front line"]
    play = "http://127.0.0.1:8172/labs/prediction-market/?view=markets&season=5&format=fronts&episode="
    lines = ["# Season 5 · Replacing Front line", "",
             "Each experiment starts with the same four weekly questions from the competitive replay. "
             "Only the 26 single-civilization city targets can change. All 138 other questions and results stay fixed.", "",
             "## Which questions moved?", "",
             "| Experiment | Replacements | Close | Late only | Answer changed | Static | Voids |",
             "|---|---:|---:|---:|---:|---:|---:|"]
    for name in ["Prior Front line", *TITLES.values(), "Mixed"]:
        group = old if name == "Prior Front line" else trials[name]
        c = Counter(q["label"] for q in group)
        lines.append(f"| {name} | {len(group)} | {c['Close']} | {c['Late swing']} | "
                     f"{sum(q.get('flips', 0)>0 for q in group)} | {c['Static']} | {c['Void']} |")
    lines += ["", "Individual trials use all eligible openings for that format. Ineligible weeks retain the original pick. "
              "The mixed rotation chooses a format from opening evidence only. The same season informed the design and the evaluation.",
              "", "## Mixed rotation", "",
              "Border races compare all controlled tiles, including water. A close finish is within 5% of the larger territory. "
              "Disputed tiles must be unable to change the result even if they all moved from winner to loser. "
              "Three-way races count each site once per taker across successive turn-end maps. "
              "The featured civilization must tie or beat each rival individually. A margin of one or less is close. "
              "A city question follows the original city through losses, recaptures and razing. "
              "This binary question can swing late but has no numerical close margin.",
              "", "Static requires no movement. A late swing is a final answer change in the last quarter. "
              "Close finishes take priority over late swings. Switches count changes to the Yes or No answer, including ties under each contract.",
              "", "| Episode | Format | Question | Result | Switches | Evidence |", "|---|---|---|---|---:|---|"]
    for q in changes:
        n = q["episode"]
        lines.append(f"| [{n}]({play}{n}) | {q['type']} | {q['question']} | {q['answer']} | {q['flips']} | {q['reason']} |")
    lines += ["", "## Whole season", ""]
    for title, group in [("Competitive", previous), ("Mixed", items)]:
        counts = Counter(q["label"] for q in group)
        weeks = {q["episode"] for q in group if q["label"] in ("Close", "Late swing")}
        lines.append(f"- {title} · {len(group)-counts['Void']}/{len(group)} settled · {counts['Close']} close · "
                     f"{counts['Late swing']} additional late swings · {counts['Static']} static · {len(weeks)}/41 weeks with either kind of finish")
    (SITE / "design-review/community-season/season5-fronts.md").write_text("\n".join(lines)+"\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("--preview", action="store_true")
    args = parser.parse_args()
    history = History(args.source)
    board = frames(history)
    archive = json.loads((ROOT / "season5-competitive.json").read_text())
    if archive["format"] != "competitive":
        raise ValueError("Run the competitive rotation first.")
    trials = {"baseline": history.audit(archive)["items"]}
    for mode in [*TITLES, "mixed"]:
        rounds, items, changes = run(history, board, archive, trials["baseline"], mode)
        trials[TITLES.get(mode, "Mixed")] = changes
        print(mode, *stats(changes))
    print("Whole season", *stats(items))
    print("Roster", len({s for w in rounds for m in w["markets"] for s in m["subjects"]}))
    for q in changes:
        print(q["episode"], q["label"], q["answer"], q["question"], q["reason"])
    atomic_json(ROOT / "season5-fronts.json", {"season": 5, "format": "fronts", "rounds": rounds})
    atomic_json(ROOT / "competition-fronts.json", {"items": items})
    if args.preview:
        publish(rounds, items, changes, archive, trials)
