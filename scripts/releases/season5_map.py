"""Audit a full Season 5 map replay and publish only the local replay differences."""
from collections import Counter
import json
from pathlib import Path

from terminology import fingerprint
from weekly_report import read_weeks, summary

HERE = Path(__file__).resolve().parent
SITE = HERE.parents[1]
ROOT = SITE / ".tools/exchange/replay-s5-1-42"
PLAY = "http://127.0.0.1:8172/labs/prediction-market/?view=markets&season=5&format=map&episode="


def archive(replay, base):
    rows, changes = [], []
    if replay["format"] != "map" or [r["target"] for r in replay["rounds"]] != list(range(2, 43)):
        raise ValueError("Run the full season with --map-check first.")
    for row in replay["rounds"]:
        n = row["target"]
        old, source = base[n]
        if (old["endpoint"] != row["endpoint"] or old["markets"][1:] != row["markets"][1:]
                or old["results"][1:] != row["results"][1:] or row["draft"] != fingerprint(row["markets"])
                or old["draft"] != fingerprint(old["markets"])):
            raise ValueError(f"Episode {n} differs beyond its rivalry.")
        entry = {"target": n, "source": source, "draft": old["draft"]}
        pick, result = row["markets"][0], row["results"][0]
        prior = old["results"][0]
        if pick["weekly"].get("mapCheck"):
            original = old["markets"][0]
            if ({**original, "weekly": {**original["weekly"], "mapCheck": True}, "yes": pick["yes"],
                 "no": pick["no"], "void": pick["void"]} != pick or original["weekly"]["kind"] != "rivalry"):
                raise ValueError(f"Episode {n} changed its matchup or question.")
            if prior["outcome"] == "Void" and result["outcome"] != "Void":
                if not result["evidence"][0].get("mapCheck"):
                    raise ValueError("Missing turn evidence.")
                changes.append((n, result))
            elif prior["outcome"] != result["outcome"]:
                raise ValueError("A settled answer changed.")
            entry.update(market=pick, result=result)
        elif old != row:
            raise ValueError(f"Episode {n} changed outside a capture contest.")
        rows.append(entry)
    return {"season": 5, "format": "map", "rounds": rows}, changes


def main():
    base = {}
    for source in ("weekly", "endgame"):
        for row in json.loads((HERE / f"season5-{source}.json").read_text())["rounds"]:
            base[row["target"]] = row, source
    replay = json.loads((ROOT / "season5-map.json").read_text())
    data, changes = archive(replay, base)
    weeks, _ = read_weeks({**replay, "format": "weekly"}, json.loads((ROOT / "timeline.json").read_text()))
    totals = summary(weeks)
    previous = Counter(q["outcome"] for row, _ in base.values() for q in row["results"])
    lines = ["# Season 5 · Turn-by-turn map review", "", "Spoilers through Episode 42.", "",
             f"The previous run had {previous['Void']} Voids. The map replay settled {totals['rate']}. "
             f"{totals['yes']} Yes · {totals['no']} No · {totals['void']} Void · {totals['full']} complete weeks.",
             f"All {totals['total']-previous['Void']} earlier decisions stand. The replay uses {totals['kinds']} "
             f"question types and features {totals['civs']} civilizations.", "",
             "Each matchup keeps its original question and tie rule. The revised evidence rule allows a zero "
             "when both rivals’ distinct logged sites match the map and the city records agree on each turn. "
             "Foundings never score. A map transfer alone cannot establish a conquest. The published replay "
             "has gaps, so the answers concern recorded play. Earlier attempts and refunds stay intact.", ""]
    for n, result in changes:
        log = result["turnLog"]
        lines += [f"## [Episode {n} in Markets]({PLAY}{n})", "", result["question"], "",
                  f"**{result['outcome']}** · {result['reason']}", ""]
        if result.get("reviewNote"):
            lines.extend([result["reviewNote"], ""])
        turns = sorted({log["first"]-1, log["last"], *(e["turn"] for e in log["events"])})
        lines.extend([f"Checked {log['last']-log['first']+1} turns · " + " · ".join(
            f"[Turn {t}](https://civbattleroyale.tv/community-tile-map/?turn={t})" for t in turns), ""])
    lines += ["## All 41 rounds", "", "| Episode | On the map | Second pick | Third pick | Fourth pick |",
              "|---|---|---|---|---|"]
    for row in replay["rounds"]:
        n = row["target"]
        lines.append(f"| [{n}]({PLAY}{n}) | " + " | ".join(r["outcome"] for r in row["results"]) + " |")
    (SITE / "design-review/community-season/season5-map.md").write_text("\n".join(lines)+"\n")
    (HERE / "season5-map.json").write_text(json.dumps(data, ensure_ascii=False, indent=2)+"\n")


if __name__ == "__main__":
    main()
