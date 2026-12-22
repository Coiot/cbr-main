"""Read a frozen pair of S6 Notification Logger and InfoAddict exports."""

import hashlib
import json
from math import isfinite


METRICS = {"Cities": "cities", "Score": "score", "Production per turn": "production",
           "Military might": "military", "Science per turn": "science", "Culture per turn": "culture",
           "Technologies known": "technologies"}


def integer(value, minimum=0):
    if type(value) is not int or not minimum <= value <= 2**53 - 1:
        raise ValueError("Expected an integer in the weekly exports.")
    return value


def name(value):
    if not isinstance(value, str) or not value.strip() or len(value) > 160 or not value.isprintable():
        raise ValueError("Invalid name in the weekly exports.")
    return value.strip()


def rows(path, end, turn_key, game_key, timeline_key, streams):
    # Both exporters include inherited records. Only check the selected timeline,
    # never the individual row's source branch. A later turn cannot prove coverage.
    last_turn = -1
    with path.open("rb") as stream:
        for line in stream:
            item = json.loads(line)
            if not isinstance(item, dict):
                raise ValueError("Expected one JSON object per line.")
            turn = integer(item[turn_key])
            if turn > end:
                break
            if turn < last_turn:
                raise ValueError("Weekly export turns are out of order.")
            last_turn = turn
            identity = (integer(item[game_key], 1), integer(item[timeline_key], 1))
            if streams.setdefault(game_key, identity) != identity:
                raise ValueError("Mixed games or timelines in a weekly export.")
            yield turn, item
    if game_key not in streams:
        raise ValueError("No export records through this episode.")


def snapshot(history, first, end, streams):
    roster, stats = {}, []
    last_turn = {}
    peaks, eliminated = {}, set()
    for turn, row in rows(history, end, "Turn", "Game", "Timeline", streams):
        owner = integer(row["Player ID"])
        civ = name(row["Civilization"])
        info = (civ, row.get("Civilization type"))
        if roster.setdefault(owner, info) != info:
            raise ValueError("InfoAddict player changed civilization.")
        if last_turn.get(owner) == turn or row.get("Status") not in ("Alive", "Eliminated"):
            raise ValueError("Duplicate or invalid player history record.")
        last_turn[owner] = turn
        # InfoAddict emits a status change on elimination, then omits that
        # player until revival. Never convert a gap in a living series to zero.
        if row.get("Status") == "Eliminated":
            # Ignore any stale values still attached to the eliminated row.
            eliminated.add(owner)
        else:
            eliminated.discard(owner)
            tech = row.get("Technologies known")
            if turn >= first and tech is not None:
                if type(tech) not in (float, int) or not isfinite(tech) or tech < 0 or tech != int(tech):
                    raise ValueError("Invalid technology count.")
                if owner not in peaks or tech > peaks[owner][1]:
                    peaks[owner] = (turn, int(tech))
        if turn != end:
            continue
        if row["Status"] == "Eliminated":
            continue
        values = {}
        for field, key in METRICS.items():
            value = row.get(field)
            if value is None:
                continue
            if type(value) not in (float, int) or not isfinite(value):
                raise ValueError("Invalid InfoAddict metric.")
            if key == "cities" and (value < 0 or value != int(value)):
                raise ValueError("Invalid InfoAddict city count.")
            values[key] = int(value) if value == int(value) else value
        stats.append({"owner": owner, "civilization": civ, "turn": end, "values": values})
    return roster, stats, peaks, eliminated


def conquests(events, first, end, streams, roster):
    captures, founded, retired = [], [], {}
    start_seen = end_seen = False
    gap = False
    seq = None
    for turn, row in rows(events, end, "turn", "game", "timeline", streams):
        number = integer(row["seq"], 1)
        if seq is not None:
            if number <= seq:
                raise ValueError("Duplicate or reversed Notification Logger sequence.")
            if turn >= first and number != seq + 1:
                gap = True
        seq = number
        start_seen |= turn <= first
        end_seen |= turn == end
        category = name(row["category"])
        if category == "archive_gap":
            details = row.get("details") or {}
            if not isinstance(details, dict) or integer(details.get("last_turn", end)) >= first:
                gap = True
        if turn < first:
            continue
        if category == "capture_error":
            gap = True
        if name(row["origin"]) != "world" or category not in ("city_conquered", "city_founded"):
            continue
        site = f'{integer(row["x"])},{integer(row["y"])}'
        winner = integer(row["actor"])
        participants = [(winner, "civ_name", "civ_type")]
        if category == "city_founded":
            # A rebuild ends the prior city's lifetime even if the name was reused.
            retired.setdefault(site, turn)
            founded.append({"turn": turn, "site": site, "city": name(row["city"]), "winner": winner})
        else:
            loser = integer(row["target"])
            if winner == loser:
                raise ValueError("A civilization cannot capture a city from itself.")
            participants.append((loser, "target_name", "target_civ"))
            captures.append({"turn": turn, "site": site, "city": name(row["city"]),
                             "winner": winner, "loser": loser})
        for owner, label, code in participants:
            # A conquest can involve a player missing from the stats at the end.
            # Require one stable ID/name/type association throughout both exports.
            civ, kind = name(row[label]), row.get(code)
            known_civ, known_kind = roster.get(owner, (civ, kind))
            if known_civ != civ or (known_kind and kind and known_kind != kind):
                raise ValueError("The weekly exports identify different civilizations for a player.")
            roster[owner] = (civ, known_kind or kind)
    return captures, founded, retired, start_seen and end_seen and not gap


def load_exports(directory, season, episode):
    """Read only explicit snapshots. Legacy CSV-only releases retain their existing workflow."""
    if season != 6:
        return None
    folder = directory / "notifications"
    events, history = folder / "events.jsonl", folder / "history.jsonl"
    bounds = folder / "window.json"
    if not any(path.is_symlink() or path.exists() for path in (events, history)):
        return None
    if (directory.name != f"s6-ep{episode}" or directory.is_symlink() or folder.is_symlink()
            or any(path.is_symlink() or not path.is_file() for path in (bounds, events, history))
            or bounds.stat().st_size > 1024):
        raise ValueError("Provide window.json, events.jsonl and history.jsonl together in this release.")
    try:
        window = json.loads(bounds.read_text(encoding="utf-8"))
        first, end = integer(window["first_turn"]), integer(window["last_turn"])
        if (integer(window["season"]) != season or window["episode"] != episode
                or not first <= end <= 65535):
            raise ValueError("The turn window does not match the episode.")
        streams = {}
        roster, stats, peaks, eliminated = snapshot(history, first, end, streams)
        captures, founded, retired, complete = conquests(events, first, end, streams, roster)
    except (KeyError, TypeError, OverflowError, json.JSONDecodeError, UnicodeError) as exc:
        raise ValueError("Check the weekly export format and episode window.") from exc
    # The two mods assign their own game and branch numbers. Never infer a
    # matching playthrough by comparing the two numbers to each other.
    identity = hashlib.sha256(json.dumps(streams, sort_keys=True).encode()).hexdigest()
    counts = {o: 0 for o in eliminated if roster[o][0].removeprefix("The ") != "Babylon"}
    tech = {}
    for row in stats:
        if row["civilization"].removeprefix("The ") == "Babylon":
            continue
        for key, series in (("cities", counts), ("technologies", tech)):
            if key in row["values"]:
                series[row["owner"]] = row["values"][key]
    board = {"start": first-1, "turn": end, "counts": counts, "peaks": peaks,
             "technologies": tech, "eliminated": sorted(eliminated)}
    return {"season": season, "episode": episode, "start": first - 1, "end": end, "board": board,
            "source": "exports", "stats": stats, "captures": captures,
            "roster": {str(owner): civ for owner, (civ, _) in roster.items()},
            "retired": retired, "founded": founded, "complete": complete, "identity": identity}
