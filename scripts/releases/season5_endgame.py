"""Compare the fixed Season 5 questions, supplementary evidence and new endgame slate."""
from collections import Counter
import json
from pathlib import Path

from weekly_finish import field

HERE = Path(__file__).resolve().parent
OBSERVATIONS = HERE / "season5-observations.json"


def add_board(window, observations):
    if window["season"] != 5 or window["identity"] != observations["id"]:
        raise ValueError("Endgame observations do not match the selected map release.")
    row = observations["frames"][window["episode"]]
    board = {key: {int(o): x for o, x in values.items()} if isinstance(values, dict) else values
             for key, values in row.items()}
    result = {**window, "board": board}
    if (not field(result) or set(board["capitals"]) != set(board["counts"])
            or any(type(v) is not int or not 0 <= v <= board["counts"][o] for o, v in board["capitals"].items())
            or any(type(v) is not int or v < 0 for v in board["technologies"].values())
            or any(not window["start"] < turn <= window["end"] or type(value) is not int or value < 0
                   for turn, value in board["peaks"].values())):
        raise ValueError("Incomplete or out-of-window endgame evidence.")
    return result


def check_void(market, window, scenes):
    """Audit the approved wording without changing the reader's prior receipt."""
    from weekly_rules import _stats, _name, valid_market
    if not valid_market(market):
        raise ValueError("Invalid original market.")
    rule = market["weekly"]
    if (rule["identity"], rule["openingTurn"]) != (window["identity"], window["start"]):
        raise ValueError("Wrong episode for evidence review.")
    end, names, owners = window["end"], market["subjects"], rule["owners"]
    stats, board = _stats(window), field(window)
    links = []
    def result(answer, reason):
        return {"answer": answer, "reason": reason, "links": links}
    if rule["kind"] == "rivalry":
        counts = [len({e["site"] for e in window["captures"] if e["winner"] == o}) for o in owners]
        tally = " · ".join(f"{n} {v}" for n, v in zip(names, counts))
        return result("Void", f"Recorded sites · {tally}. The partial log cannot prove a zero. Transfers, "
                      "foundings and recaptures make net city counts inconclusive.")
    if rule["kind"] not in ("land", "front"):
        required = rule.get("metrics", [rule.get("metric")])
        missing = [name for name, o in zip(names, owners)
                   if any(stats.get(o, {}).get("values", {}).get(key) is None for key in required)]
        if not missing:
            raise ValueError("Unexpected Void with complete readings.")
        return result("Void", f"Missing turn {end} readings for {' and '.join(missing)}. "
                      "Earlier values and elimination records cannot supply the closing stats.")
    if not board:
        return result("Void", "Incomplete closing map.")
    totals, notes = [], []
    for name, o in zip(names, owners):
        if window["roster"][str(o)].removeprefix("The ") != name:
            raise ValueError("Roster mismatch.")
        count = board["counts"][o]
        row = stats.get(o)
        reading = row["values"].get("cities") if row and _name(row) == name else None
        if reading is not None:
            if reading != count:
                return result("Void", f"The map and closing city count for {name} disagree.")
            notes.append(f"{name} had {count} cities in both records.")
        elif board["checked"]:
            notes.append(f"The verified turn {end} save accounts for all {sum(board['counts'].values())} "
                         f"cities. {name} had {count}.")
        else:
            # Curated leads refer to the final loss, not a previous elimination
            # before a revival. Both the native history and map must agree.
            reference = {
                ("40", "Rouran"): (57, "Rouran has been re-re-eliminated"),
                ("40", "Ket"): (47, "eliminate Ket"),
            }.get((window["episode"], name))
            zero = board["lastZero"].get(o)
            if count or not reference or not zero or not window["start"] < zero <= end:
                return result("Void", f"No independent confirmation for {name}.")
            number, text = reference
            scene = next((s for s in scenes.values() if s["scene"] == number and text in s["narration"]), None)
            if not scene or any(e["winner"] == o and e["turn"] > zero
                                for e in window["captures"] + window["founded"]):
                return result("Void", f"The loss of {name} needs review.")
            links.extend([{"label": f"Scene {number}", "url": scene["url"]},
                          {"label": f"Turn {zero}", "url": MAP + str(zero)}])
            notes.append(f"{name} had zero cities on turn {zero}. The episode confirms the loss "
                         f"and the turn {end} map still shows none.")
        totals.append(count)
    if rule["kind"] == "front":
        yes = totals[0] >= rule["target"]
    else:
        x, y = [total-start for total, start in zip(totals, rule["start"], strict=True)]
        yes = x > y or (rule["match"] and x == y)
        notes.append(f"Net change · {names[0]} {x:+d} · {names[1]} {y:+d}.")
    return result("Yes" if yes else "No", " ".join(notes))


MAP = "https://civbattleroyale.tv/community-tile-map/?turn="
PLAY = "http://127.0.0.1:8172/labs/prediction-market/?view=markets&season=5&format=endgame&episode="


def audit(site, root, replay):
    from prediction_drafts import episode_scenes
    from validation import album_data
    from terminology import fingerprint
    from weekly_rules import map_window
    original = json.loads((HERE / "season5-weekly.json").read_text())
    timeline = json.loads((root / "timeline.json").read_text())
    observations = json.loads(OBSERVATIONS.read_text())
    checks, changed = [], []
    for old, new in zip(original["rounds"], replay["rounds"], strict=True):
        n = old["target"]
        win = add_board(map_window(timeline, json.loads((root / f"stats-{n}.json").read_text()), n), observations)
        if (n != new["target"] or old["endpoint"] != new["endpoint"] or win["end"] != old["endpoint"]["turn"]
                or any(row["draft"] != fingerprint(row["markets"]) for row in (new, old))):
            raise ValueError("The original picks and the new run must cover the same episodes and turns.")
        if old["markets"] != new["markets"]:
            changed.append(new)
        elif old["results"] != new["results"]:
            raise ValueError("An unchanged question has changed its settlement.")
        if not any(r["outcome"] == "Void" for r in old["results"]):
            continue
        album = album_data((site / f"src/albums/s5/Episode{n}.md").read_text())
        scenes = episode_scenes(album, f"https://civbattleroyale.tv/albums/s5/Episode{n}/", str(n))
        for index, (m, r) in enumerate(zip(old["markets"], old["results"], strict=True), 1):
            if r["outcome"] != "Void":
                continue
            check = check_void(m, win, scenes)
            check["links"].append({"label": f"Turn {win['end']}", "url": MAP + str(win["end"])})
            checks.append({"episode": n, "number": index, "question": m["question"], **check})
    if [r["target"] for r in changed] != list(range(36, 43)):
        raise ValueError("Review the preview range before replacing the archive.")
    return checks, changed


def report(replay, checks, changed):
    total = sum(len(w["markets"]) for w in replay["rounds"])
    old = total-len(checks)
    recovered = sum(q["answer"] != "Void" for q in checks)
    totals = Counter(r["outcome"] for w in replay["rounds"] for r in w["results"])
    lines = ["# Season 5 · Checking the 16 unresolved questions", "",
             "Spoilers through the finale. The original picks, payouts and refunds are unchanged.", "",
             "| Test | Settled | Rate | Void |", "|---|---:|---:|---:|"]
    for label, count in (("Original four questions", old), ("Same questions with corroborating records", old+recovered),
                         ("Replacement endgame questions", total-totals["Void"])):
        lines.append(f"| {label} | {count}/{total} | {count/total:.1%} | {total-count} |")
    lines += ["", "The replacement run uses different questions. Its gains overlap with the evidence review.",
              "Both runs use the same historical season, which also informed the design.", "",
              "## Review of each original Void", "",
              "| Episode | Original question | Supported answer | Evidence |", "|---|---|---|---|"]
    for q in sorted(checks, key=lambda q: q["answer"] == "Void"):
        refs = " · ".join(f"[{r['label']}]({r['url']})" for r in q["links"])
        lines.append(f"| {q['episode']} | {q['question']} | **{q['answer']}** | {q['reason']} {refs} |")
    lines += ["", "## Endgame replay", "",
              "The rotation activates from opening data when a civilization with cities reaches 120 technologies "
              "or at most 18 of a roster of at least 24 still hold cities. A count of 125 is a milestone. "
              "The archive cannot verify completion of the technology tree from that number alone.", "",
              "Territorial markets explicitly measure the published closing map. Its city markers can differ from "
              "the economy snapshot taken during the same turn. Last stand counts city ownership after revivals. "
              "For Season 6, the census requires a city count or an explicit elimination record for every player.", ""]
    for w in changed:
        n = w["target"]
        lines += [f"### [Episode {n} on Markets]({PLAY}{n})", "",
                  "| Pick | Answer | Evidence |", "|---|---|---|"]
        for r in w["results"]:
            refs = dict.fromkeys(e["url"] for e in r["evidence"] if e.get("url"))
            links = " ".join(f"[Turn {url.split('=')[-1]}]({url})" for url in refs)
            lines.append(f"| {r['question']} | **{r['outcome']}** | {r['reason']} {links} |")
        lines.append("")
    return "\n".join(lines)


def main():
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    site = HERE.parents[1]
    parser.add_argument("--root", type=Path, default=site / ".tools/exchange/replay-s5-1-42")
    args = parser.parse_args()
    replay = json.loads((args.root / "season5-endgame.json").read_text())
    checks, changed = audit(site, args.root, replay)
    output = site / "design-review/community-season"
    (output / "season5-endgame.md").write_text(report(replay, checks, changed), encoding="utf-8")
    preview = {"season": 5, "format": "endgame", "rounds": changed}
    (HERE / "season5-endgame.json").write_text(json.dumps(preview, ensure_ascii=False, indent=2)+"\n")
    # Only the separate, spoiler-marked review receives the old answers.
    from weekly_report import read_weeks, summary
    timeline = json.loads((args.root / "timeline.json").read_text())
    weeks, _ = read_weeks({**replay, "format": "weekly"}, timeline)
    data = {"checks": checks, "play": PLAY, "current": summary(weeks), "rounds": [
        {"episode": w["target"], "questions": [
            {"kind": m["topic"], "text": m["question"], "opening": m["weekly"]["reading"],
             "civs": m["subjects"], "reason": r["reason"], "answer": r["outcome"]}
            for m, r in zip(w["markets"], w["results"], strict=True)]} for w in changed]}
    (output / "previews/endgame-data.js").write_text("const endgame = "+json.dumps(data, ensure_ascii=False, indent=2)+";\n")


if __name__ == "__main__":
    main()
