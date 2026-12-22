"""Turn evidence, frozen weekly Exchange rules and deterministic settlement."""
import math
import re

import weekly_finish as finish
from continuity import LEADER_NAMES, normalize
from ranking_briefs import SITE_URL

KINDS = {"rivalry": "Rivalry", "stat": "Stat race", "story": "City watch",
         "front": "Front line", "land": "Land grab", "gap": "Closing gap",
         "milestone": "Milestone", "rank": "Standings", "series": "Best of three", **finish.TITLES}
LOG_KINDS = {"rivalry", "story"}
METRICS = {"military": "military strength", "science": "science", "production": "production",
           "score": "game score", "culture": "culture"}
RULE_VERSION = 2

# S5 capture messages identify the defender by a changing title and the in-game
# leader spelling. Use the same aliases as the historical map's event viewer.
MAP_LEADERS = {
    **LEADER_NAMES,
    "Demetrius": "Bactria", "Sheikh Mujibur Rahman": "Bangladesh", "Jandamarra": "Bunuba",
    "Qhapaq": "Caral", "Humabon": "Cebu", "Martín Olleta": "Chono", "Ismail Berzeg": "Circassia",
    "Lennart Meri": "Estonia", "Zara Yaqob": "Ethiopia", "Maximilien Robespierre": "France",
    "Yurii Hlushko": "Green Ukraine", "Eso": "Guaycuru", "Jürgen Wullenwever": "Hansa",
    "Jacob Morenga": "Herero", "Apophis": "Hyksos", "Toyotomi Hideyoshi": "Japan",
    "Margarethe I": "Kalmar Union", "Joseph María": "Karankawa", "Olgit": "Ket", "Togortak": "Kipchaks",
    "Luo Fangbo": "Lanfang", "Ilunga Sungu": "Luba", "Waqah'il Sadiq I": "Ma'in",
    "Kalonga Mazula": "Maravi", "Tipu Sultan": "Mysore", "Tadodaho": "Onondaga", "Julius II": "Papal States",
    "Shin Sawbu": "Pegu", "Hiram I": "Phoenicia", "White Eagle": "Ponca", "João II": "Portugal",
    "Filipe Camarão": "Potiguara", "Yelü Dashi": "Qara Khitai", "Hotu Matu'a": "Rapa Nui",
    "Yujiulü Mugulü": "Rouran", "Sho Shin": "Ryukyu", "Mary I": "Scotland", "Ateas": "Scythia",
    "Eannatum": "Sumer", "Old Sheehays": "Susquehannock", "Spearthrower Owl": "Teotihuacan",
    "Babullah": "Ternate", "Sheiyksh I": "Tlingit", "Grace O'Malley": "Umhaill",
    "Ioann Anikiev Myshkin": "Vyatka", "Vlad III Tepes": "Wallachia", "Samori Ture": "Wassoulou",
    "Anacaona": "Xaragua", "Apoena": "Xavante", "Long Yun": "Yunnan", "Amina": "Zazzau",
}
MAP_RULER = re.compile(r"(?<!\w)(?:" + "|".join(map(re.escape, MAP_LEADERS)) + r")(?!\w)")


def map_window(timeline, stats, episode):
    """Use named capture messages, never infer a capture from the tile layer.

    The recovered S5 map can collapse many flips into a single ownership update.
    A message includes the captor ID, defender title and a site, even when the
    city has since been razed. The same city name can occur at different sites.
    """
    release = timeline["release"]
    markers = {int(b["episode"]): b["turn"] for b in release["bookmarks"]}
    # Episode 00 is the cast introduction. Turn-zero capitals precede the opening story.
    start = release["firstTurn"] if episode == 1 else markers[episode - 1]
    end = markers[episode]
    if not 0 <= start < end <= release["lastTurn"]:
        raise ValueError("Invalid replay interval.")
    owners = {c["ownerId"]: c["name"] for c in release["civilizations"]}
    if any(row["turn"] != end or row["map_release"] != timeline["id"]
           or owners.get(row["owner"]) != row["civilization"] for row in stats.values()):
        raise ValueError("Statistics do not match this map and episode.")
    ids = {name.removeprefix("The "): owner for owner, name in owners.items()}
    rulers = {k: ids[v] for k, label in MAP_LEADERS.items()
              if (v := label.removesuffix(" (NSW)").removeprefix("The ")) in ids}
    captures, founded, retired = [], [], {}
    for event in release["events"]:
        turn = event["turn"]
        if not start < turn <= end:
            continue
        if event["kind"] in ("raze", "found"):
            for tile in event["tiles"]:
                retired.setdefault(str(tile), turn)
        if len(event["tiles"]) != 1:
            continue
        site = str(event["tiles"][0])
        if event["kind"] == "found" and event.get("name") and event["owner"] in owners:
            founded.append({"turn": turn, "site": site, "city": event["name"], "winner": event["owner"]})
        if event["kind"] != "message":
            continue
        match = re.fullmatch(r"(.+?) \((.+?)\) was captured by (.+?)!!!", event["text"])
        if not match or match[3] != owners.get(event["owner"]):
            continue
        defenders = {rulers[name] for name in MAP_RULER.findall(match[2]) if name in rulers}
        loser = next(iter(defenders)) if len(defenders) == 1 else None
        captures.append({"turn": turn, "site": site, "city": match[1], "winner": event["owner"], "loser": loser})
    return {"season": 5, "episode": str(episode), "start": start, "end": end, "source": "map",
            "roster": {str(owner): name for owner, name in owners.items()},
            "stats": list(stats.values()), "captures": captures, "founded": founded, "retired": retired,
            "complete": False, "identity": timeline["id"]}


def _cite(window, turn, kind="turn_log", **fields):
    cite = {"kind": kind, "turn": turn, "period": "episode", **fields}
    if window["season"] == 5:
        cite["url"] = f"{SITE_URL}/community-tile-map/?turn={turn}"
    return cite


def _stat_cite(window, row, metric):
    return _cite(window, row["turn"], "map_statistics", owner=row["owner"], civilization=row["civilization"],
                 values={metric: row["values"][metric]})


def _scene(scenes, name):
    aliases = [name] + (["NSW"] if name == "New South Wales" else [])
    pattern = re.compile(r"(?<!\w)(?:" + "|".join(map(re.escape, aliases)) + r")(?!\w)", re.I)
    for scene in reversed(list(scenes.values())):
        match = pattern.search(scene["narration"])
        if match:
            return {"kind": "episode_scene", "scene": scene["scene"], "url": scene["url"],
                    "title": scene["title"], "quote": match[0]}


def _stats(window):
    rows = {}
    for row in window["stats"]:
        if row["turn"] != window["end"] or row["owner"] in rows:
            raise ValueError("Expected one observation per owner on the exact closing turn.")
        rows[row["owner"]] = row
    return rows


def _events(window, key="captures"):
    return [e for e in window.get(key, []) if window["start"] < e["turn"] <= window["end"]
            and e["site"] and e["city"].strip() and e["city"] != "Unnamed city"]


def _name(row):
    return row["civilization"].removeprefix("The ")


def _display(n):
    return f"{n:,}"


def _rules(kind, subjects, params):
    """Build both the wording and the settlement contract from frozen inputs."""
    if kind in finish.TITLES:
        return finish.contract(kind, subjects, params)
    a = subjects[0]
    missing = "The closing snapshot or a required reading is missing."
    if kind == "front":
        goal = params["target"]
        if goal == 1:
            return (f"Will {a} still have a city at the close?",
                    f"{a} controls at least one city on the closing turn, anywhere on the map.",
                    f"{a} has no cities on that turn.", missing)
        return (f"Will {a} finish with at least {goal} cities?",
                f"{a} controls {goal} or more cities on the closing turn, anywhere on the map.",
                f"{a} controls fewer than {goal} cities on that turn.", missing)
    if kind == "land":
        b = subjects[1]
        if params["match"]:
            return (f"Will {a} match or beat {b} in net city growth?",
                    f"{a} gains at least as many cities as {b}, after losses. A tie counts.",
                    f"{b} has the larger net gain. Both totals can fall.", missing)
        return (f"Will {a} gain more cities than {b} after losses?",
                f"{a} has the larger change in city count from opening to close, even if both lose cities.",
                f"{b} gains more or the net changes are equal.", missing)
    if kind == "gap":
        b, label = subjects[1], METRICS[params["metric"]]
        gap = _display(params["gap"])
        return (f"Will {a} narrow the gap to {b} in {label}?",
                f"{a} trails by less than {gap} at the close, draws level or takes the lead.",
                f"{b} still leads by at least {gap}.", missing)
    if kind == "series":
        b = subjects[1]
        x, y, z = [METRICS[key] for key in params["metrics"]]
        return (f"Will {a} beat {b} in at least two of three stats?",
                f"{a} finishes ahead in at least two of {x}, {y} and {z}.",
                f"{a} leads in one or none. A tied stat gives neither side a win.", missing)
    if kind == "milestone":
        label, goal = METRICS[params["metric"]], _display(params["target"])
        mark = f"a game score of {goal}" if params["metric"] == "score" else f"{goal} {label}"
        return (f"Will {a} reach {mark}?",
                f"{a} has at least {goal} in {label} on the closing turn.",
                f"{a} finishes below {goal}, even if it crossed the mark earlier.", missing)
    if kind == "rank":
        label, goal = METRICS[params["metric"]], params["target"]
        verb = "stay in" if params["hold"] else "break into"
        return (f"Will {a} {verb} the top {goal} in {label}?",
                f"Fewer than {goal} active civilizations rank above {a} in the closing table. Ties share a place.",
                f"At least {goal} active civilizations rank higher, or {a} is recorded with zero cities.",
                "The closing table is missing a required reading or has too few competitors to rank.")
    if kind == "rivalry":
        b = subjects[1]
        if params.get("mapCheck"):
            equal = params["match"]
            comparison = "at least as many cities as" if equal else "more cities than"
            return (f"Will {a} capture {comparison} {b}?",
                    f"{a} {'ties or beats' if equal else 'beats'} {b} on distinct captured sites in the log. "
                    "Each site counts once per side. Foundings and transfers without capture notices are excluded.",
                    f"{b} {'beats' if equal else 'ties or beats'} {a}. A zero requires a turn-by-turn check of both rivals.",
                    "A side has no logged captures and the map or city records cannot confirm the score.")
        if params.get("match"):
            return (f"Will {a} capture at least as many cities as {b}?",
                    f"{a} ties or beats {b} on distinct named city sites captured across all fronts. Each site counts once per side.",
                    f"{b} has more distinct sites in the log.",
                    "The log is incomplete and lacks a recorded capture for one or both rivals.")
        if params.get("founding"):
            return (f"Will {a} found more cities than {b}?",
                    f"{a} founds cities at more distinct named sites in the turn log.",
                    f"{b} founds as many or more cities in the log.",
                    "The log is incomplete and lacks a recorded founding for one or both rivals.")
        return (f"Will {a} capture more cities than {b}?",
                f"{a} has more distinct named city sites in the capture log, across all fronts. Each site counts once per side.",
                f"{b} has as many or more distinct sites in the log.",
                "The log is incomplete and lacks a recorded capture for one or both rivals.")
    if kind == "stat":
        b, label = subjects[1], METRICS[params["metric"]]
        ask = f"Will {a} keep its lead over {b} in {label}?" if params.get("hold") else f"Will {a} overtake {b} in {label}?"
        return (ask,
                f"{a} has higher {label} than {b} on the final turn.",
                f"{b} leads or they tie on the final turn.",
                "The closing snapshot or either reading is missing.")
    question = f"Will the new city of {a} fall?" if params.get("newCity") else f"Will {a} change hands again?"
    return (question,
            f"The turn log records a capture of {a} at the original site during the next episode. A quick recapture still counts.",
            "A complete log shows no capture at that site during the episode.",
            "The log has gaps and no qualifying capture, or the city’s identity is ambiguous.")


def _market(window, kind, subjects, reading, evidence, **params):
    version = params.pop("version", 1)
    question, yes, no, void = _rules(kind, subjects, {**params, "season": window["season"]})
    return {"question": question, "yes": yes, "no": no, "void": void, "rationale": reading,
            "topic": KINDS[kind], "subjects": subjects, "evidence": evidence,
            "weekly": {"version": version, "kind": kind, "season": window["season"],
                       "openingTurn": window["end"], "reading": reading,
                       "identity": window["identity"], **params}}


def _number(value):
    return type(value) in (int, float) and math.isfinite(value)


def _valid_inputs(market):
    """Bind cutoffs and opening differences to the exact cited readings."""
    rule, evidence = market["weekly"], market["evidence"]
    kind, opening = rule["kind"], rule["openingTurn"]
    logs = [e for e in evidence if e["kind"] == "turn_log"]
    if any(not 0 <= e["turn"] <= opening for e in logs):
        return False
    if kind in LOG_KINDS:
        return bool(logs) and (kind == "story" or type(rule["match"]) is bool)
    if kind in ("front", "land") and not logs:
        return False
    if kind == "series":
        keys = rule["metrics"]
        if not isinstance(keys, list) or len(keys) != 3 or len(set(keys)) != 3 or not set(keys) <= METRICS.keys():
            return False
    else:
        keys = ["cities" if kind in ("front", "land") else rule["metric"]]
        if kind not in ("front", "land") and keys[0] not in METRICS:
            return False
    stats = [e for e in evidence if e["kind"] == "map_statistics"]
    if len(stats) != len(rule["owners"]) * len(keys):
        return False
    values = {}
    for row in stats:
        owner = row["owner"]
        if (row["turn"] != opening or owner not in rule["owners"]
                or _name(row) != market["subjects"][rule["owners"].index(owner)]):
            return False
        if len(row["values"]) != 1:
            return False
        for key, value in row["values"].items():
            if key not in keys or not _number(value) or value <= 0 or (owner, key) in values:
                return False
            values[owner, key] = value
    start = [values[owner, keys[0]] for owner in rule["owners"]]
    if kind == "front":
        return type(rule["target"]) is int and rule["target"] in (start[0], start[0]+1)
    if kind == "land":
        return start == rule["start"] and type(rule["match"]) is bool
    if kind == "series":
        return all((owner, key) in values for owner in rule["owners"] for key in keys)
    if kind == "gap":
        return rule["gap"] == start[1] - start[0] > 0
    if kind == "stat":
        return type(rule["hold"]) is bool and start[0] != start[1] and (start[0] > start[1]) == rule["hold"]
    if kind == "rank":
        return type(rule["target"]) is int and rule["target"] in (3, 5, 10, 20) and type(rule["hold"]) is bool
    return kind == "milestone" and type(rule["target"]) is int and rule["target"] > start[0]


def valid_market(market):
    """Only let generated, evidence-backed contracts use deterministic grading."""
    try:
        rule, names = market["weekly"], market["subjects"]
        kind, opening = rule["kind"], rule["openingTurn"]
        if (type(rule["version"]) is not int or rule["version"] not in (1, RULE_VERSION)
                or rule["season"] not in (5, 6)
                or type(opening) is not int or opening < 0 or not rule["identity"]
                or not rule["reading"] or market["topic"] != KINDS[kind]
                or not names or not all(isinstance(n, str) and n.strip() for n in names)
                or len(set(names)) != len(names)
                or not any(e["kind"] == "episode_scene" for e in market["evidence"])):
            return False
        if "mapCheck" in rule and (rule["mapCheck"] is not True or kind != "rivalry" or rule["season"] != 5
                                   or rule["version"] != 2 or rule.get("founding") is not False):
            return False
        if kind in finish.TITLES:
            return finish.valid(market)
        if rule["version"] == 1:
            if kind not in ("stat", "story", "rivalry") or "hold" in rule or "match" in rule:
                return False
        elif not _valid_inputs(market):
            return False
        if kind == "story":
            if not isinstance(rule["site"], str) or not rule["site"]:
                return False
        else:
            count = 1 if kind in ("front", "rank", "milestone") else 2
            if (len(names) != count or len(rule["owners"]) != count or len(set(rule["owners"])) != count
                    or any(type(o) is not int or o < 0 for o in rule["owners"])):
                return False
        return tuple(market[key] for key in ("question", "yes", "no", "void")) == _rules(kind, names, rule)
    except (ValueError, TypeError, IndexError, KeyError, AttributeError):
        return False


def _grade_stat(rule, subjects, window):
    stats, metric = _stats(window), rule["metric"]
    rows = [stats.get(o) for o in rule["owners"]]
    if any(not row or _name(row) != name or not _number(row["values"].get(metric))
           for row, name in zip(rows, subjects)):
        return "Void", "The closing stats don’t include both civilizations. Missing readings stay unknown.", [], []
    x, y = [row["values"][metric] for row in rows]
    reason = f"Turn {window['end']} · {subjects[0]} {_display(x)} · {subjects[1]} {_display(y)}."
    return "Yes" if x > y else "No", reason, [_stat_cite(window, r, metric) for r in rows], []


def standings(rows, metric):
    """Rank the active field in the published snapshot, with shared places."""
    field = {}
    for row in rows:
        if _name(row) == "Babylon":
            continue
        values = row["values"]
        if not _number(values.get("cities")):
            return {}
        if values["cities"] > 0:
            if not _number(values.get(metric)):
                return {}
            field[row["owner"]] = values[metric]
    places = {score: len(field)-i for i, score in enumerate(sorted(field.values()))}
    return {owner: places[value] for owner, value in field.items()}


def _grade_table(rule, subjects, window):
    stats, kind = _stats(window), rule["kind"]
    metric = "cities" if kind in ("front", "land") else rule.get("metric")
    keys = rule["metrics"] if kind == "series" else [metric]
    # A confirmed elimination is evidence of no cities, never of zero
    # production, military strength, science or score. A revival supersedes it.
    confirmed = set()
    if window.get("source") == "exports" and kind in ("front", "land"):
        board = finish.field(window)
        for owner in board.get("eliminated", []) if board else ():
            if owner in rule["owners"] and owner not in stats and board["counts"].get(owner) == 0:
                confirmed.add(owner)
                stats[owner] = {"turn": window["end"], "civilization": window["roster"][str(owner)],
                                "owner": owner, "values": {"cities": 0}}
    rows = [stats.get(o) for o in rule["owners"]]
    for name, row in zip(subjects, rows):
        if not row or _name(row) != name or any(not _number(row["values"].get(k)) for k in keys):
            return "Void", f"Turn {window['end']} has no verified closing reading for {name}.", [], []
    cites = [_stat_cite(window, row, k) for row in rows for k in keys]
    end = f"Turn {window['end']} · "
    if kind == "series":
        pairs = [(rows[0]["values"][k], rows[1]["values"][k]) for k in keys]
        wins = sum(x > y for x, y in pairs)
        scores = " · ".join(f"{METRICS[k].capitalize()} {_display(x)}–{_display(y)}"
                            for k, (x, y) in zip(keys, pairs))
        return ("Yes" if wins >= 2 else "No"), f"{subjects[0]} won {wins} of 3. {scores}.", cites, []
    values = [row["values"][metric] for row in rows]
    name, value = subjects[0], values[0]
    if kind == "rank":
        table = standings(stats.values(), metric)
        if len(table) <= rule["target"]:
            return "Void", "The closing standings are incomplete or too small for this cutoff.", [], []
        rank = table.get(rule["owners"][0])
        if rank is None:
            return "No", f"{end}{name} had no cities and dropped out of the active field.", cites, []
        yes = rank <= rule["target"]
        reason = f"{end}{name} ranked #{rank} of {len(table)} in {METRICS[metric]} with {_display(value)}."
    elif kind == "land":
        changes = [v - before for v, before in zip(values, rule["start"])]
        yes = changes[0] > changes[1] or rule["match"] and changes[0] == changes[1]
        reason = end + " · ".join(f"{civ} {int(v)} ({int(d):+d})" for civ, v, d in zip(subjects, values, changes)) + " cities."
    elif kind == "gap":
        yes = values[1] - values[0] < rule["gap"]
        reason = end + " · ".join(f"{civ} {_display(v)}" for civ, v in zip(subjects, values)) + "."
    else:
        yes = value >= rule["target"]
        unit = ("city" if value == 1 else "cities") if kind == "front" else METRICS[metric]
        reason = f"{end}{name} finished with {_display(value)} {unit}."
    if confirmed:
        for cite in cites:
            if cite["owner"] in confirmed:
                cite["status"] = "Eliminated"
        reason += " The export confirms elimination for " + ", ".join(
            _name(stats[o]) for o in rule["owners"] if o in confirmed) + "."
    return ("Yes" if yes else "No"), reason, cites, []


def _map_agrees(window, locations):
    """Confirm a recorded zero only when both rivals' site sets and censuses agree."""
    data = window.get("ownership")
    if (not data or window["source"] != "map" or window["season"] != 5
            or data["identity"] != window["identity"] or data["start"] != window["start"]
            or data["turn"] != window["end"]):
        return False
    return all(o in data["checked"] and set(map(str, data["incoming"].get(str(o), []))) == sites
               for o, sites in locations.items())


def _grade_rivalry(rule, subjects, window):
    # Count sites, not messages. Taking one city back several times does not
    # inflate the score. The archive contract explicitly measures *recorded* sites.
    locations = {owner: set() for owner in rule["owners"]}
    labels = dict(zip(rule["owners"], subjects))
    examples = []
    for owner, name in labels.items():
        current = window.get("roster", {}).get(str(owner))
        if current and current.removeprefix("The ") != name:
            raise ValueError("A rival’s ID now identifies a different civilization.")
    action = "founded" if rule.get("founding") else "captured"
    for e in _events(window, "founded" if rule.get("founding") else "captures"):
        winner = e["winner"]
        if winner in locations and e["site"] not in locations[winner]:
            locations[winner].add(e["site"])
            if len(locations[winner]) <= 3:
                examples.append({"turn": e["turn"], "label": f"{labels[winner]} {action} {e['city']}."})
    a, b = subjects
    x, y = map(len, locations.values())
    checked = rule.get("mapCheck") and (not x or not y)
    if checked:
        if not _map_agrees(window, locations):
            return "Void", "The map and turn records cannot confirm the missing side of this contest.", [], examples
    elif not window["complete"] and (not x or not y):
        return "Void", "The incomplete log lacks an observation for one or both rivals.", [], examples
    reason = f"Distinct cities {action} in the log · {a} {x} · {b} {y}."
    answer = "Yes" if x > y or (x == y and rule.get("match")) else "No"
    if x == y:
        reason += f" A tie counts as {answer}."
    proof = _cite(window, window["end"], counts=[x, y])
    if checked:
        proof["mapCheck"] = True
        reason = f"Captures · {a} {x} · {b} {y}. " + (f"A tie counts as {answer}. " if x == y else "")
        if examples:
            reason += f"Turn {examples[0]['turn']} · {examples[0]['label']}"
        else:
            founded = [e for e in _events(window, "founded") if e["winner"] in locations]
            examples += [{"turn": e["turn"], "label": f"{labels[e['winner']]} founded {e['city']}."} for e in founded]
            if founded:
                founders = {labels[e["winner"]] for e in founded}
                subject = next(iter(founders)) if len(founders) == 1 else "The rivals"
                reason += f"{subject} founded {len(founded)} new cities. Foundings don’t count."
            else:
                reason += "Neither rival gained an existing city during the round."
    return answer, reason, [proof], examples


def _grade_story(rule, subjects, window):
    city, site = subjects[0], rule["site"]
    events = [e for e in _events(window) if e["site"] == site]
    restored = window.get("retired", {}).get(site)
    earlier = [e for e in events if restored is None or e["turn"] < restored]
    hits = [e for e in earlier if normalize(e["city"]) == normalize(city)]
    owners = {**window.get("roster", {}), **{str(r["owner"]): _name(r) for r in window["stats"]}}
    examples = []
    for event in hits[:6]:
        winner = owners.get(str(event["winner"]), "").removeprefix("The ")
        label = f"{winner} took {city}." if winner else f"{city} changed hands."
        examples.append({"turn": event["turn"], "label": label})
    if len(hits) != len(earlier) or (not hits and any(e["turn"] == restored for e in events)):
        return "Void", "The site has conflicting city names during this episode.", [], []
    if hits:
        turn = hits[0]["turn"]
        reason = f"Turn {turn} · {examples[0]['label']}"
        if len(hits) > 1:
            reason += f" The log records {len(hits)} captures at this site."
        return "Yes", reason, [_cite(window, turn, site=site)], examples
    if not window["complete"]:
        return "Void", f"No verified capture of {city} at this site. The turn log has gaps.", [], []
    return "No", f"The complete episode log shows no capture of {city} at this site.", [_cite(window, window["end"])], []


def settle(market, number, window):
    """Apply the saved contract against just the following published interval."""
    if not valid_market(market):
        raise ValueError("Unrecognized weekly question or edited rule.")
    rule = market["weekly"]
    if (rule["season"] != window["season"] or rule["identity"] != window["identity"]
            or rule["openingTurn"] != window["start"] or window["end"] <= window["start"]):
        raise ValueError("Weekly questions need the same timeline and the next consecutive turn interval.")
    grade = {"rivalry": _grade_rivalry, "stat": _grade_stat, "story": _grade_story}.get(rule["kind"], _grade_table)
    if rule["kind"] in finish.TITLES:
        outcome, reason, evidence, events = finish.settle(rule, market["subjects"], window, _cite)
    else:
        outcome, reason, evidence, events = grade(rule, market["subjects"], window)
    result = {"id": number, **{key: market[key] for key in ("question", "yes", "no", "void")},
              "outcome": outcome, "reason": reason, "evidence": evidence}
    if rule["kind"] in LOG_KINDS:
        result["turnLog"] = {"first": window["start"] + 1, "last": window["end"], "events": events}
    return result
