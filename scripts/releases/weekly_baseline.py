"""Reproduce the original three picks for an identical-input comparison."""
from collections import Counter, defaultdict
from itertools import combinations
import math
from continuity import normalize
from market_selection import question_key
from weekly_rules import (METRICS, _cite, _display, _events, _market, _name, _scene, _stats, _stat_cite)


def generate(window, current, previous=()):
    """Prefer active rivals, a close non-tied race and a frequently contested city.
    Use diverse civilizations and avoid repeating the same contest when possible.
    """
    stats, events = _stats(window), _events(window)
    citations = {owner: cite for owner, row in stats.items()
                 if row["values"].get("cities", 0) > 0 and _name(row) != "Babylon"
                 and (cite := _scene(current, _name(row)))}
    prior = [question_key(q) for q in previous]
    sites, cities = defaultdict(set), defaultdict(list)
    attacks = Counter()
    for event in events:
        winner, loser = event["winner"], event["loser"]
        sites[winner].add(event["site"])
        attacks[winner, loser] += 1
        cities[event["site"]].append(event)

    # A peaceful opening can still have a settlement race and a new city to watch.
    founded = _events(window, "founded")
    settlements = defaultdict(set)
    for e in founded:
        settlements[e["winner"]].add(e["site"])
    rivals, races, stories, builders = [], [], [], []
    for left, right in combinations(sorted(citations), 2):
        pair = [left, right]
        names = [_name(stats[o]) for o in pair]
        rematch = any(all(set(normalize(n).split()) <= words for n in names) for words in prior)
        if settlements[left] and settlements[right]:
            a, b = sorted(pair, key=lambda o: (len(settlements[o]), o))
            builders.append(((rematch, -len(settlements[a]), len(settlements[b]), a, b), a, b))
        if sites[left] and sites[right]:
            a, b = sorted(pair, key=lambda o: (len(sites[o]), o))
            x, y = attacks[a, b], attacks[b, a]
            rivals.append(((rematch, -min(x, y), -x-y, abs(len(sites[a])-len(sites[b])), a, b), a, b))
        for metric in METRICS:
            va, vb = [stats[o]["values"].get(metric) for o in pair]
            if not all(type(n) in (float, int) and math.isfinite(n) and n > 0 for n in (va, vb)) or va == vb:
                continue
            a, b = pair if va < vb else pair[::-1]
            races.append((rematch, abs(va - vb) / max(va, vb), metric, a, b))

    conflicts = defaultdict(set)
    for site, rows in cities.items():
        for event in rows:
            conflicts[normalize(event["city"])].add(site)
    for site, rows in cities.items():
        last = rows[-1]
        city = last["city"]
        if (len(conflicts[normalize(city)]) != 1 or any(e["city"] != city for e in rows)
                or window.get("retired", {}).get(site, -1) >= last["turn"]):
            continue
        cite = _scene(current, city)
        if not cite:
            continue
        repeat = question_key(f"Will {city} change hands again?") in prior
        stories.append(((repeat, -len(set(e["turn"] for e in rows)), -len(rows), -last["turn"], city),
                        site, cite))
    if not (rivals or builders) or not races:
        return []
    _, a, b = min(rivals or builders)
    left, right = _name(stats[a]), _name(stats[b])
    counts = sites if rivals else settlements
    unit = "city" if len(counts[a]) == 1 else "cities"
    reading = (f"Across all fronts, {left} took {len(sites[a])} distinct {unit} and {right} took {len(sites[b])}."
               if rivals else f"{left} founded {len(counts[a])} {unit} and {right} founded {len(counts[b])}.")
    rivalry = _market(window, "rivalry", [left, right], reading, [citations[a], citations[b],
                      _cite(window, window["end"])], owners=[a, b], founding=not rivals)

    def priority(race):
        repeat, gap, metric, first, second = race
        return (repeat, len({first, second} & {a, b}), gap, metric, first, second)

    _, _, metric, i, j = min(races, key=priority)
    x, y = _name(stats[i]), _name(stats[j])
    one, two = [stats[o]["values"][metric] for o in (i, j)]
    reading = f"{x} {_display(one)} · {y} {_display(two)}"
    stat = _market(window, "stat", [x, y], reading, [citations[i], citations[j],
                   _stat_cite(window, stats[i], metric), _stat_cite(window, stats[j], metric)],
                   owners=[i, j], metric=metric)

    if not stories:
        counts = Counter(normalize(e["city"]) for e in founded)
        for e in reversed(founded):
            city, owner = e["city"], e["winner"]
            cite = _scene(current, city)
            if (cite and owner in citations and e["site"] not in cities and counts[normalize(city)] == 1
                    and normalize(city) not in conflicts):
                founder = _name(stats[owner])
                reading = f"{founder} founded {city} on turn {e['turn']}."
                story = _market(window, "story", [city, founder], reading,
                                [cite, _cite(window, e["turn"])], site=e["site"], newCity=True)
                return [rivalry, stat, story]
        return []

    _, site, cite = min(stories)
    rows = cities[site]
    latest = rows[-1]
    actors = []
    for row in reversed(rows):
        for owner in (row["winner"], row["loser"]):
            if owner in stats and _name(stats[owner]) not in actors:
                actors.append(_name(stats[owner]))
    city, turn = latest["city"], latest["turn"]
    captor = stats.get(latest["winner"])
    line = f"{_name(captor)} took {city}" if captor else f"{city} changed hands"
    reading = f"{line} on turn {turn}."
    if len(rows) > 1:
        reading += f" The log shows {len(rows)} captures at this site."
    story = _market(window, "story", [city, *actors[:2]], reading,
                    [cite, _cite(window, turn, site=site)], site=site)
    return [rivalry, stat, story]
