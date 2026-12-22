"""Closing-map questions. Keep a map count distinct from an economic reading."""

TITLES = {"attrition": "Scorched earth", "survival": "Last stand", "capitals": "Capital race", "tech": "Tech tree",
          "share": "City share", "empire": "City duel", "crown": "Last empire"}
# The observer never participates. Count civilizations with cities, not score rows.
MAP_TYPES = set(TITLES) - {"tech"}


def field(window):
    """Return a complete, named city census, or None if any required row is unknown."""
    board = window.get("board")
    if not board or window.get("source") not in ("map", "exports"):
        return None
    expected = {int(o) for o, name in window["roster"].items() if name.removeprefix("The ") != "Babylon"}
    if (board["turn"] != window["end"] or board["start"] != window["start"]
            or set(board["counts"]) != expected
            or any(type(x) is not int or x < 0 for x in board["counts"].values())
            or not sum(board["counts"].values())):
        return None
    return board


def late(window):
    board = field(window)
    if not board:
        return False
    size = sum(x > 0 for x in board["counts"].values())
    # The first signal is a technology milestone, never a declaration of victory.
    return (len(board["counts"]) >= 24 and 1 < size <= 18
            or any(board["counts"].get(o) and v >= 120 for o, v in board["technologies"].items()))


def opening(kind, names, rule):
    first = names[0]
    x = rule["start"][0]
    if kind == "attrition":
        return f"{first} and {names[1]} hold {sum(rule['start'])} cities between them. Transfers between the two cancel out."
    if kind == "survival":
        if len(names) == 1:
            return f"{first} holds " + ("one city." if x == 1 else f"{x} cities.")
        return "Cities left · " + " · ".join(f"{n} {v}" for n, v in zip(names, rule["start"]))
    if kind == "capitals":
        return f"{first} controls {x} of {rule['total']} original capitals still on the map."
    if kind == "tech":
        return f"{first} knows {x} technologies and needs {rule['target']-x} more."
    if kind == "share":
        return f"{first} holds {x} of {rule['total']} cities ({100*x/rule['total']:.1f}%)."
    if kind == "crown":
        return f"{first} leads with {x} of {rule['total']} cities. {rule['field']} civilizations still hold cities."
    return "Cities · " + " · ".join(f"{n} {v}" for n, v in zip(names, rule["start"]))


def contract(kind, names, rule):
    first = names[0]
    basis = "the published closing map" if rule["season"] == 5 else "the closing city census"
    missing = "The closing city census is incomplete or cannot be matched to this game."
    if kind == "attrition":
        target = rule["target"]
        return (f"Will {first} and {names[1]} fall to {target} cities or fewer combined?",
                f"Their combined city count on {basis} is at most {target}, after losses and gains.",
                f"The two hold more than {target} cities in total.", missing)
    if kind == "survival":
        if len(names) == 1:
            return (f"Will {first} be out of cities at the close?",
                    f"{first} has no cities on {basis}.",
                    f"{first} has at least one city, even after a revival.", missing)
        return (f"Will at least two of {names[0]}, {names[1]} and {names[2]} lose their last city?",
                f"At least two have no cities on {basis}. A revival counts if it holds a city.",
                "At least two still have cities at the close.", missing)
    if kind == "capitals":
        target = rule["target"]
        return (f"Will {first} control at least {target} original capitals?",
                f"{first} holds at least {target} original capitals on {basis}. Each civilization’s first city counts once.",
                f"{first} holds fewer. Razed capitals do not count.", missing)
    if kind == "tech":
        target = rule["target"]
        return (f"Will {first} reach {target} known technologies this episode?",
                f"A published reading in the episode shows at least {target} technologies known, even if {first} later falls.",
                f"{first} finishes below {target} with no earlier reading at or above the target.",
                "There is no qualifying observation and no verified closing technology count.")
    if kind == "share":
        target = rule["target"]
        return (f"Will {first} hold at least {target}% of all cities?",
                f"At least {target}% of the cities on {basis} belong to {first}. The exact ratio decides.",
                f"{first} finishes below {target}%. The total can change as cities are founded or razed.", missing)
    if kind == "crown":
        return (f"Will {first} be the last civilization with cities?",
                f"Every remaining city on {basis} belongs to {first}. Babylon is excluded.",
                "Another civilization holds at least one city at the close.", missing)
    return (f"Will {first} finish with more cities than {names[1]}?",
            f"{first} holds more cities than {names[1]} on {basis}.",
            f"{names[1]} finishes ahead or they tie, including zero each.", missing)


def valid(market):
    rule, names = market["weekly"], market["subjects"]
    kind, owners = rule["kind"], rule["owners"]
    sizes = {"survival": (1, 3), "empire": (2,), "attrition": (2,)}
    if (rule["version"] != 2 or len(names) not in sizes.get(kind, (1,))
            or len(owners) != len(names) or len(set(owners)) != len(owners)
            or any(type(o) is not int or o < 0 for o in owners)
            or len(rule["start"]) != len(names) or any(type(v) is not int or v <= 0 for v in rule["start"])):
        return False
    key = "technologies" if kind == "tech" else "capitals" if kind == "capitals" else "cities"
    observations = [e for e in market["evidence"] if e["kind"] != "episode_scene"]
    if len(observations) != 1:
        return False
    obs = observations[0]
    if (obs["kind"] != evidence_kind(rule) or obs["turn"] != rule["openingTurn"]
            or obs["period"] != "episode" or obs["key"] != key or obs["names"] != names
            or obs["owners"] != owners or obs["values"] != rule["start"]):
        return False
    if kind in ("share", "capitals", "crown"):
        if (type(rule["total"]) is not int or rule["total"] != obs["total"]
                or not rule["start"][0] <= rule["total"]):
            return False
    if kind == "crown" and (type(rule["field"]) is not int or rule["field"] < 2 or rule["field"] != obs["field"]):
        return False
    if kind == "attrition" and (type(rule["target"]) is not int or rule["target"] != sum(rule["start"])*9//10):
        return False
    if kind == "capitals" and rule["season"] != 5:
        return False
    if kind in ("capitals", "tech", "share"):
        if type(rule["target"]) is not int or rule["target"] <= 0:
            return False
        if kind == "tech" and rule["target"] <= rule["start"][0]:
            return False
        if kind == "share" and rule["target"] > 100:
            return False
    return (rule["reading"] == opening(kind, names, rule)
            and tuple(market[k] for k in ("question", "yes", "no", "void")) == contract(kind, names, rule))


def evidence_kind(rule):
    return "map_cities" if rule["season"] == 5 and rule["kind"] in MAP_TYPES else "map_statistics"


def settle(rule, names, window, cite):
    kind, end = rule["kind"], window["end"]
    owners = rule["owners"]
    first, who = names[0], owners[0]
    if any(window["roster"].get(str(o), "").removeprefix("The ") != n for o, n in zip(owners, names)):
        return "Void", "The roster no longer matches the opening observations.", [], []
    board = window.get("board")
    if kind == "tech":
        if not board or board["start"] != window["start"] or board["turn"] != end:
            return "Void", "No matching technology observations.", [], []
        peak = board["peaks"].get(who)
        turn, count = end, board["technologies"].get(who)
        if peak and window["start"] < peak[0] <= end and peak[1] >= rule["target"]:
            turn, count = peak
        if type(count) is not int or count < 0:
            return "Void", "No target reading or closing technology count was recorded.", [], []
        yes = count >= rule["target"]
        reason = f"Turn {turn} · {first} knew {count} technologies. The target was {rule['target']}."
        proof = cite(window, turn, "map_statistics", key="technologies", values=[count], owners=owners)
    else:
        board = field(window)
        if not board:
            return "Void", "The closing city census is incomplete.", [], []
        key = "capitals" if kind == "capitals" else "cities"
        counts = board.get("capitals") if kind == "capitals" else board["counts"]
        if not counts or set(counts) != set(board["counts"]) or not sum(counts.values()):
            return "Void", "There is no verified count on the closing map.", [], []
        values = [counts[o] for o in owners]
        total = sum(counts.values())
        proof = cite(window, end, evidence_kind(rule), key=key, owners=owners, values=values, total=total)
        if kind == "attrition":
            yes = sum(values) <= rule["target"]
            reason = f"{first} {values[0]} · {names[1]} {values[1]} · {sum(values)} cities combined."
        elif kind == "survival":
            yes = values.count(0) > len(values)//2
            reason = "Cities at the close · " + " · ".join(f"{n} {v}" for n, v in zip(names, values))
        elif kind == "capitals":
            yes = values[0] >= rule["target"]
            reason = f"{first} held {values[0]} of {total} original capitals."
        elif kind == "share":
            yes = 100*values[0] >= rule["target"]*total
            reason = f"{first} held {values[0]} of {total} cities ({100*values[0]/total:.2f}%)."
        elif kind == "crown":
            yes = values[0] == total
            holders = sum(x > 0 for x in counts.values())
            reason = (f"{first} held all {total} cities." if yes else
                      f"{first} held {values[0]} of {total} cities. {holders} civilizations held cities.")
        else:
            yes = values[0] > values[1]
            reason = f"Cities at the close · {first} {values[0]} · {names[1]} {values[1]}"
        reason = f"Turn {end} · {reason}"
    return ("Yes" if yes else "No"), reason, [proof], []
