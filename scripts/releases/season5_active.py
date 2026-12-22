"""Compare the same Season 5 map replay before and after filtering rivals."""
import json

from season5_map import HERE, SITE, ROOT, PLAY, archive
from terminology import fingerprint
from weekly_report import read_weeks, summary
from weekly_rules import _events, valid_market, map_window


def load(path):
    return json.loads(path.read_text())


def compare(old, new, frames):
    changes, rivals = [], []
    if new["format"] != "active" or len(new["rounds"]) != 41:
        raise ValueError("Run all 41 weeks with --active-rivals.")
    for prior, current in zip(old["rounds"], new["rounds"], strict=True):
        n = current["target"]
        frame = frames[str(n-1)]
        if (n != prior["target"] or current["endpoint"] != prior["endpoint"]
                or current["draft"] != fingerprint(current["markets"])):
            raise ValueError(f"Mismatched draft or target in Episode {n}.")
        patch = []
        for i, (before, after, previous, result) in enumerate(zip(
                prior["markets"], current["markets"], prior["results"], current["results"], strict=True), 1):
            rule = after["weekly"]
            if not valid_market(after) or rule["openingTurn"] != frame["turn"] or result["id"] != i:
                raise ValueError(f"Invalid Episode {n} market.")
            if rule["kind"] == "rivalry":
                counts = [frame["counts"][str(o)] for o in rule["owners"]]
                if min(counts) <= 0:
                    raise ValueError(f"Episode {n} has a rival with no cities.")
                rivals.append((n, frame["turn"], *[f"{name} · {count}" for name, count in
                                                 zip(after["subjects"], counts, strict=True)]))
            if before == after:
                if previous != result:
                    raise ValueError("Unchanged question received a different result.")
                continue
            patch.append({"market": after, "result": result})
        if patch:
            changes.append({"target": n, "draft": current["draft"], "picks": patch})
    return changes, rivals


def main():
    old, new = (load(ROOT / f"season5-{variant}.json") for variant in ("map", "active"))
    # Verify every reference against the frozen archives used by the local reader.
    base = {r["target"]: (r, source) for source in ("weekly", "endgame")
            for r in load(HERE / f"season5-{source}.json")["rounds"]}
    frozen = load(HERE / "season5-map.json")
    if archive(old, base)[0] != frozen:
        raise ValueError("The comparison needs the frozen map replay.")
    timeline = load(ROOT / "timeline.json")
    observations = load(HERE / "season5-observations.json")
    if observations["id"] != timeline["id"]:
        raise ValueError("Mismatched ownership evidence.")
    changes, rivals = compare(old, new, observations["frames"])
    tables = {}
    for n, turn, *_ in rivals:
        opening = map_window(timeline, {}, n-1)
        captures = _events(opening)
        census = observations["frames"][str(n-1)]["counts"]
        owners = new["rounds"][n-2]["markets"][0]["weekly"]["owners"]
        tables[n] = {"turn": turn, "owners": owners, "cities": [census[str(o)] for o in owners],
                     "captures": [len({e["site"] for e in captures if e["winner"] == o}) for o in owners]}
    for change in changes:
        change["original"] = base[change["target"]][0]["draft"]
    totals = summary(read_weeks({**new, "format": "weekly"}, timeline)[0])
    by_target = {r["target"]: r for r in old["rounds"]}
    link = PLAY.replace("format=map", "format=active")
    lines = ["# Season 5 · Active rivals", "", "Spoilers through the finale.", "",
             f"{totals['rate']} settled · {totals['yes']} Yes · {totals['no']} No · {totals['void']} Void. "
             f"All four picks settled in {totals['full']} of 41 rounds.",
             f"The rotation features {totals['civs']} civilizations, {totals['kinds']} question types and "
             f"{totals['uniquePairs']} distinct matchups across {totals['pairs']} paired questions.", "",
             "Both rivals must hold cities on the opening map. A revival restores eligibility. "
             "The rotation uses the new choices when selecting later weeks. A change in the order of names "
             "alone is marked below.", "", "## Opening city counts", "",
             "| Episode | Turn | First rival | Second rival |", "|---|---|---|---|"]
    for n, turn, left, right in rivals:
        lines.append(f"| [{n}]({link}{n}) | [{turn}](https://civbattleroyale.tv/community-tile-map/?turn={turn}) | {left} | {right} |")
    lines += ["", "## Revised picks", ""]
    for change in changes:
        n = change["target"]
        lines += [f"### [Episode {n} in Markets]({link}{n})", "",
                  "| Pick | Earlier question | Updated question | Answer |", "|---|---|---|---|"]
        for item in change["picks"]:
            new_pick, result = item["market"], item["result"]
            i = result["id"]
            before = by_target[n]["markets"][i-1]
            order = (new_pick["weekly"]["kind"] == "survival" and
                     sorted(before["subjects"]) == sorted(new_pick["subjects"]))
            note = " (order only)" if order else ""
            lines.append(f"| {i} | {before['question']} | {new_pick['question']}{note} | {result['outcome']} |")
        lines.append("")
    (SITE / "design-review/community-season/season5-active.md").write_text("\n".join(lines)+"\n")
    (HERE / "season5-active.json").write_text(json.dumps(
        {"season": 5, "format": "active", "rounds": changes, "rivals": tables}, ensure_ascii=False, indent=2)+"\n")


if __name__ == "__main__":
    main()
