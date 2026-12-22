"""Replay archived episode pairs in a private workspace. Never approves or publishes."""

import argparse
import json
from itertools import combinations
import re
from pathlib import Path

from continuity import LEADER_NAMES, fetch_public_map, normalize
import market_resolutions
import prediction_drafts
import ranking_briefs as sources
import weekly_markets as weekly
from terminology import fingerprint
from automation_files import atomic_json
from validation import album_data
from workspace import identity


def replay(site, first, last):
    """Generate in chronological order. Only open the next album after freezing a slate."""
    root = site / ".tools" / "exchange" / f"replay-s5-{first}-{last}"
    if not 1 <= first < last <= 42:
        raise ValueError("Use consecutive published Season 5 episodes, up to Episode 42.")
    if root.is_symlink() or root.parent.is_symlink():
        raise ValueError("Use a local replay workspace.")
    automation = root / "automation"
    previous = []
    rounds = []

    def album(number):
        source = site / "src" / "albums" / "s5" / f"Episode{number}.md"
        text = source.read_text(encoding="utf-8")
        if identity(source, album_data(text)) != ("5", str(number), False):
            raise ValueError("Wrong Season 5 album.")
        return text

    def draft(summary):
        if summary.get("status") != "draft":
            raise ValueError(summary.get("message", "The replay did not produce a draft."))
        return json.loads(Path(summary["evidence"]).read_text())

    opening = album(first)
    for number in range(first, last):
        folder = root / f"s5-ep{number}"
        print(f"Drafting from Episode {number}", flush=True)
        summary = prediction_drafts.review(opening, site, automation, folder, 5, str(number), {},
                                           replay_previous=previous)
        questions = draft(summary)
        # A provisional manifest lets the regular checker read the exact validated
        # draft. No editorial approval, website release or reader schedule is written.
        atomic_json(folder / "release.json", {"predictions": summary})
        previous = [m["question"] for m in questions["markets"]]
        for i, question in enumerate(previous, 1):
            print(f"  {i}. {question}", flush=True)
        opening = album(number + 1)
        results, endpoint = [], {}
        if previous:
            check = market_resolutions.review(opening, site, automation, root / f"s5-ep{number + 1}",
                                              5, str(number + 1))
            resolution = draft(check)
            if resolution["approved"] or resolution["previous_episode"] != str(number):
                raise ValueError("Expected the previous provisional draft.")
            results, endpoint = resolution["resolutions"], resolution["endpoint"]
            print(f"Episode {number + 1} · " + ", ".join(r["outcome"] for r in results), flush=True)
        if len(results) != len(previous):
            raise ValueError("The checker did not cover every question.")
        entry = {"episode": number, "target": number + 1, "draft": questions["draft_key"],
                 "rejected": questions["rejected"], "repeated": questions["repeated"],
                 "markets": questions["markets"], "results": results, "endpoint": endpoint}
        rounds.append(entry)
        atomic_json(root / f"round-{number}.json", entry)
    return root, rounds


# A separate comparison, never used for the regular Inbox suggestions or approvals.
# Select close contests from the opening turn alone, then score the frozen pairs.
METRICS = {"cities": "cities", "military": "military strength", "production": "production",
           "science": "science", "score": "game score"}


def contenders(stats, scenes):
    entries = []
    for row in stats.values():
        name = row["civilization"].removeprefix("The ")
        if row["values"].get("cities", 0) < 10 or name == "Babylon":
            continue
        pattern = re.compile(r"(?<!\w)" + re.escape(name) + r"(?!\w)", re.I)
        for scene in reversed(list(scenes.values())):
            match = pattern.search(scene["narration"])
            if match:
                entries.append((name, row, {"kind": "episode_scene", "scene": scene["scene"],
                                            "url": scene["url"], "title": scene["title"], "quote": match[0]}))
                break
    return sorted(entries, key=lambda entry: -entry[1]["values"].get("score", 0))[:8]


def contests(stats, scenes, limit):
    pool = []
    for left, right in combinations(contenders(stats, scenes), 2):
        for key in METRICS:
            a, b = left[1]["values"].get(key), right[1]["values"].get(key)
            if a and b and a != b:
                pool.append((abs(a - b) / max(a, b), key, left if a < b else right, right if a < b else left))
    used, questions = set(), []
    for _, key, challenger, leader in sorted(pool, key=lambda pair: pair[0]):
        a, b = challenger[0], leader[0]
        if len(questions) >= limit:
            break
        if used.intersection((a, b, key)):
            continue
        used.update((a, b, key))
        metric = METRICS[key]
        start = challenger[1]["turn"]
        va, vb = challenger[1]["values"][key], leader[1]["values"][key]
        prefix = "more" if key == "cities" else "higher"
        questions.append({
            "topic": metric.capitalize(), "question": f"Will {a} finish the episode with {prefix} {metric} than {b}?",
            "subjects": [a, b], "experiment": True, "metric": key,
            "reading": f"{a} {va:,} · {b} {vb:,}", "openingTurn": start,
            "yes": f"{a} leads {b} in {metric} on the official closing turn.",
            "no": f"{b} leads {a} or they tie on that turn.",
            "void": "The closing snapshot or either civilization’s value is missing.",
            "evidence": [challenger[2], leader[2],
                         *[{"kind": "map_statistics", **r[1]} for r in (challenger, leader)]],
        })
    return questions


def settle_contest(question, number, stats):
    key = question["metric"]
    a, b = question["subjects"]
    closing = {r["owner"]: r for r in stats.values()}
    observations = []
    for ref in question["evidence"]:
        if ref["kind"] == "map_statistics":
            row = closing.get(ref["owner"])
            if (row and row["civilization"] == ref["civilization"] and row["turn"] > question["openingTurn"]
                    and row["map_release"] == ref["map_release"] and key in row["values"]):
                observations.append({"kind": "map_statistics", **row})
    outcome = "Void"
    reason = "The official closing stats do not include both civilizations. Missing values cannot be counted as zero."
    if len(observations) == 2 and observations[0]["turn"] == observations[1]["turn"]:
        va, vb = [r["values"][key] for r in observations]
        outcome = "Yes" if va > vb else "No"
        reason = f"Turn {observations[0]['turn']} · {a} {va:,} · {b} {vb:,}."
    return {"id": number, **{k: question[k] for k in ("question", "yes", "no", "void")},
            "outcome": outcome, "reason": reason, "evidence": observations}


def matching_events(events, start, end, market):
    """Find corroborating records only. Missing events never imply a negative answer."""
    names = {normalize(n).removeprefix("the ") for n in market["subjects"]}
    if "nsw" in names:
        names.add("new south wales")
    leaders = {leader: civ.removesuffix(" (NSW)").removeprefix("The ") for leader, civ in LEADER_NAMES.items()}
    leaders.update({"Martín Olleta": "Chono", "Maximilien Robespierre": "France", "Yujiulü Mugulü": "Rouran"})
    general = re.search(r"\b(?:a (?:\w+ )?city|first city capture)\b", market["question"], re.I)
    records, sites, seen = [], {}, set()
    first_city = None

    def record(turn, label, identity):
        if identity not in seen:
            records.append({"turn": turn, "label": label})
            seen.add(identity)

    for event in events:
        turn, kind = event["turn"], event["kind"]
        if turn > end:
            continue
        if kind == "found":
            sites[event["tiles"][0]] = event.get("name", "")
        elif kind == "raze":
            name = sites.pop(event["tiles"][0], "")
            if turn > start and normalize(name) in names:
                record(turn, f"City removed at the site of {name}.", ("raze", name))
        if turn <= start or kind != "message":
            continue
        message = event["text"]
        if " has made peace with " in message and "peace" in market["question"].lower():
            parties = [civ for leader, civ in leaders.items() if leader in message and normalize(civ) in names]
            if len(parties) == 2:
                record(turn, f"{parties[0]} and {parties[1]} made peace.", ("peace", *sorted(parties)))
        match = re.fullmatch(r"(.+?) \((.+?)\) was captured by (.+?)!!!", message)
        if not match:
            continue
        city, ruler, winner = match.groups()
        winner = winner.removeprefix("The ")
        loser = next((civ for leader, civ in leaders.items() if ruler.endswith(leader)), "")
        named = normalize(city) in names
        # Also show the first reported capture in each direction for questions
        # about any city between two parties. Retain same-turn countercaptures.
        if named or (general and {normalize(winner), normalize(loser)} <= names):
            if not named and first_city is None:
                first_city = city
            source = f" from {loser}" if loser else ""
            record(turn, f"{winner} captured {city}{source}.", (city if named or city == first_city else "*", winner, loser))
    return records[:6]


def attach_log(weeks, timeline):
    """Only annotate checked results, never expose the next turn to question drafting."""
    release = timeline["release"]
    markers = {int(row["episode"]): row["turn"] for row in release["bookmarks"]}
    for week in weeks:
        start, end = markers[week["episode"]], markers[week["target"]]
        if end != week["endpoint"]["turn"] or end > release["lastTurn"] or start >= end:
            raise ValueError("Episode markers disagree with the published closing turn.")
        for result in week["results"]:
            market = week["markets"][result["id"] - 1]
            if market.get("experiment"):
                continue
            result["turnLog"] = {"first": start + 1, "last": end,
                                 "events": matching_events(release["events"], start, end, market)}


def archive(site, root, weeks):
    """Export only reader-facing questions and evidence. Preserve the unmodified raw rounds."""
    def stats(n):
        path = root / f"stats-{n}.json"
        if not path.is_file():
            data = sources.published_statistics(site, 5, None, str(n))
            if not data:
                raise ValueError(f"No closing statistics for Episode {n}.")
            atomic_json(path, data)
        return json.loads(path.read_text())

    rows = []
    for raw in weeks:
        number = raw["episode"]
        album = album_data((site / f"src/albums/s5/Episode{number}.md").read_text())
        scenes = prediction_drafts.episode_scenes(album, f"{sources.SITE_URL}/albums/s5/Episode{number}/", str(number))
        markets, results = list(raw["markets"]), list(raw["results"])
        bonus = contests(stats(number), scenes, min(2, 6 - len(markets)))
        closing = stats(raw["target"])
        turn = next(iter(closing.values()))["turn"]
        if raw.get("endpoint") and raw["endpoint"]["turn"] != turn:
            raise ValueError("Resolution and comparison use different closing turns.")
        for question in bonus:
            markets.append(question)
            results.append(settle_contest(question, len(markets), closing))
        rows.append({**raw, "markets": markets, "results": results, "endpoint": {"turn": turn}})
    log_file = root / "timeline.json"
    if not log_file.is_file():
        atomic_json(log_file, fetch_public_map(site))
    timeline = json.loads(log_file.read_text())
    if any(row["map_release"] != timeline["id"]
           for n in range(weeks[0]["episode"], weeks[-1]["target"] + 1) for row in stats(n).values()):
        raise ValueError("Turn log and statistics are from different map releases.")
    attach_log(rows, timeline)
    output = root / "season5-markets.json"
    atomic_json(output, {"season": 5, "model": prediction_drafts.MODEL, "rounds": rows})
    return output


def ownership_checks(timeline):
    """Use only observations extracted from the exact public event stream."""
    import hashlib
    data = Path(__file__).with_name("season5-ownership.json").read_bytes()
    if (fingerprint(timeline["release"]) != "de959ebe32016f73927624c514304f6af30e7a1f094cb97e0a75cdbbab7281b6"
            or hashlib.sha256(data).hexdigest() != "5c7ba8192200d09da6b2273529464045bb6e3d4a8b7172d9d0dd3169695ccf22"):
        raise ValueError("Ownership review requires the pinned Season 5 timeline and turn checks.")
    verified = json.loads(data)
    if verified["id"] != timeline["id"]:
        raise ValueError("Ownership checks belong to a different map release.")
    return verified["windows"]


def weekly_replay(site, first, last, *, baseline=False, endgame=False, map_check=False, active_rivals=False, competitive=False):
    """Run the Inbox generator and grader on published map data, without a model call."""
    if not 1 <= first < last <= 42:
        raise ValueError("Select consecutive Season 5 episodes through Episode 42.")
    root = site / ".tools" / "exchange" / f"replay-s5-{first}-{last}"
    if root.is_symlink() or root.parent.is_symlink():
        raise ValueError("Use a local replay workspace.")
    log = root / "timeline.json"
    if not log.exists():
        atomic_json(log, fetch_public_map(site))
    timeline = json.loads(log.read_text())

    if competitive:
        active_rivals = True
    if active_rivals:
        map_check = True
    if map_check:
        endgame = True
        ownership = ownership_checks(timeline)
    if endgame:
        from season5_endgame import OBSERVATIONS, add_board
        observations = json.loads(OBSERVATIONS.read_text())

    def window(episode):
        path = root / f"stats-{episode}.json"
        if not path.exists():
            stats = sources.published_statistics(site, 5, None, str(episode), timeline=timeline)
            if not stats:
                raise ValueError(f"No published statistics for Episode {episode}.")
            atomic_json(path, stats)
        result = weekly.map_window(timeline, json.loads(path.read_text()), episode)
        if map_check:
            result["ownership"] = {**ownership[str(episode)], "identity": timeline["id"]}
        return add_board(result, observations) if endgame else result

    rows, history, previous = [], [], []
    if baseline:
        from weekly_baseline import generate as generate_three
    recent = []
    opening = window(first)
    for episode in range(first, last):
        path = site / f"src/albums/s5/Episode{episode}.md"
        album = album_data(path.read_text(encoding="utf-8"))
        if identity(path, album) != ("5", str(episode), False):
            raise ValueError("Wrong Season 5 album.")
        scenes = prediction_drafts.episode_scenes(album, f"{sources.SITE_URL}/albums/s5/Episode{episode}/",
                                                 str(episode))
        # Keep earlier Season 5 comparisons reproducible. New drafts use the
        # opening city census by default, including the active-rivals replay.
        markets = (generate_three(opening, scenes, previous) if baseline else
                   weekly.generate(opening, scenes, history, historical_rivals=not active_rivals,
                                   recent=recent if competitive else None))
        expected = 3 if baseline else weekly.WEEK_SIZE
        if len(markets) != expected or not all(map(weekly.valid_market, markets)):
            raise ValueError(f"Insufficient opening data for {expected} Episode {episode} questions.")
        digest = fingerprint(markets)
        saved = root / "weekly" / f"{episode}-{digest[:16]}.json"
        atomic_json(saved, markets)
        previous = [market["question"] for market in markets]
        print(f"Episode {episode} · frozen through turn {opening['end']}", flush=True)
        for question in previous:
            print("  " + question, flush=True)
        closing = window(episode + 1)
        frozen = json.loads(saved.read_text())
        if fingerprint(frozen) != digest:
            raise ValueError("Opening questions changed before grading.")
        history.append(frozen)
        results = [weekly.settle(market, i, closing) for i, market in enumerate(frozen, 1)]
        if map_check and results[0]["evidence"] and results[0]["evidence"][0].get("mapCheck"):
            # Show why a capture visible on the opening map is outside the bet.
            owners = frozen[0]["weekly"]["owners"]
            for e in opening["captures"]:
                if (e["turn"] == opening["end"] and e["winner"] in owners and e["loser"] in owners
                        and opening["board"]["counts"][e["loser"]] == 0):
                    victor = opening["roster"][str(e["winner"])].removeprefix("The ")
                    lost = opening["roster"][str(e["loser"])].removeprefix("The ")
                    results[0]["reviewNote"] = (f"{victor} took {lost}’s last city on turn {e['turn']}. "
                                                f"Scoring starts on turn {e['turn']+1}.")
        rows.append({"episode": episode, "target": episode + 1, "draft": digest, "markets": frozen,
                     "endpoint": {"turn": closing["end"]}, "results": results})
        for result in results:
            print(f"  {result['outcome']} · {result['reason']}")
        recent = [*recent[-2:], opening]
        opening = closing
    label = "map" if map_check else "endgame" if endgame else "three" if baseline else "weekly"
    if active_rivals:
        label = "competitive" if competitive else "active"
    output = root / f"season5-{label}.json"
    atomic_json(output, {"season": 5, "format": label if endgame else "weekly", "rounds": rows})
    outcomes = [q["outcome"] for row in rows for q in row["results"]]
    settled = len(outcomes) - outcomes.count("Void")
    print(f"{len(rows)} weeks · {settled}/{len(outcomes)} settled ({settled / len(outcomes):.1%}) · "
          f"{outcomes.count('Yes')} Yes · {outcomes.count('No')} No · {outcomes.count('Void')} Void")
    return output


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--first", type=int, default=38)
    parser.add_argument("--last", type=int, default=42)
    parser.add_argument("--weekly", action="store_true", help="Four markets from the turn log and statistics")
    variants = parser.add_mutually_exclusive_group()
    variants.add_argument("--endgame", action="store_true", help="Try endgame picks using the verified city map and tech counts")
    variants.add_argument("--competitive", action="store_true", help="Prefer close matchups using recent opening snapshots")
    variants.add_argument("--active-rivals", action="store_true", help="Map replay with both rivals holding cities when picks open")
    variants.add_argument("--map-check", action="store_true", help="Check zero captures against every turn of the S5 map, including the endgame rotation")
    variants.add_argument("--baseline", action="store_true", help="Reproduce the previous three-question weekly replay")
    args = parser.parse_args()
    try:
        site = Path(__file__).resolve().parents[2]
        if (args.baseline or args.endgame or args.map_check or args.active_rivals or args.competitive) and not args.weekly:
            parser.error("Replay variants require --weekly")
        if args.weekly:
            print(weekly_replay(site, args.first, args.last, baseline=args.baseline, endgame=args.endgame,
                                map_check=args.map_check, active_rivals=args.active_rivals, competitive=args.competitive))
        else:
            root, weeks = replay(site, args.first, args.last)
            print(f"{len(weeks)} replay rounds saved in {root}")
            print(archive(site, root, weeks))
    except ValueError as exc:
        parser.error(str(exc))
