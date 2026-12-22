"""Opening-only selection preferences for the experimental weekly rotation."""
from statistics import median

from weekly_rules import METRICS, _stats, standings

BINARY = {"survival", "crown", "siege"}
PERCENT = {"stat", "gap", "milestone", "series", "territory"}


def decision(rule, values):
    """Return the Yes decision and the signed distance from the decision line."""
    kind = rule["kind"]
    a = values[0]
    if kind == "series":
        # The middle signed margin decides two of three, including tied stats.
        margin = median(100 * (x - y) / max(1, abs(x), abs(y)) for x, y in zip(values[::2], values[1::2]))
    elif kind in ("stat", "gap", "territory"):
        b = values[1]
        margin = 100 * (a - b + rule.get("gap", 0)) / max(1, abs(a), abs(b))
    elif kind == "milestone":
        margin = 100 * (a - rule["target"]) / rule["target"]
    elif kind == "rank":
        margin = rule["target"] - a
    elif kind == "land":
        x, y = rule["start"]
        margin = (a - x) - (values[1] - y)
    elif kind in ("empire", "rivalry"):
        margin = a - values[1]
    elif kind == "captureRace":
        margin = a - max(values[1:])
    elif kind == "siege":
        return a == rule["owners"][0], None
    elif kind == "survival":
        return sum(x == 0 for x in values) > len(values) // 2, None
    elif kind == "crown":
        return a == 0, None
    elif kind in ("front", "capitals", "tech", "share"):
        margin = a - rule["target"]
    else:
        raise ValueError(f"Unsupported question {kind}")
    tie = kind in ("milestone", "rank", "front", "capitals", "tech", "share") or rule.get("match")
    return bool(margin > 0 or (tie and margin == 0)), margin


def trend(rule, past):
    """Try the last three *completed* weekly moves at today's starting point."""
    if rule["kind"] in BINARY | {"rivalry"} or len(past) < 4 or None in past:
        return None
    sides = []
    for before, after in zip(past, past[1:]):
        projected = []
        for x, y, now in zip(before, after, past[-1], strict=True):
            if rule["kind"] in PERCENT:
                if x <= 0 or y <= 0:
                    return None
                projected.append(now * y / x)
            else:
                projected.append(max(0, now + y - x))
        sides.append(decision(rule, projected)[0])
    return sides[0] if len(set(sides)) == 1 else None


class Form:
    """Last four published snapshots, ending at the opening of this round."""
    def __init__(self, windows):
        if not 1 <= len(windows) <= 4:
            raise ValueError("Expected the opening and up to three earlier snapshots.")
        self.stats, self.ranks = [], []
        for i, w in enumerate(windows):
            if (w["identity"] != windows[-1]["identity"] or w["end"] <= w["start"]
                    or (i and w["start"] != windows[i-1]["end"])):
                raise ValueError("Form requires consecutive snapshots from this game.")
            stats = _stats(w)
            self.stats.append({o: row["values"] for o, row in stats.items()})
            self.ranks.append({k: standings(stats.values(), k) for k in METRICS})
        self.now = self.stats[-1]

    def risk(self, kind, owners, keys, *, target=None, gap=0):
        """Prefer mixed directions and rivals with a similar economic base."""
        if kind == "rank":
            past = [(r[keys[0]].get(owners[0]),) for r in self.ranks]
        else:
            past = [tuple(s.get(o, {}).get(k) for k in keys for o in owners) for s in self.stats]
        unanimous = False
        if len(past) == 4 and all(None not in row for row in past):
            unanimous = trend(dict(kind=kind, target=target, gap=gap), past) is not None
        if len(owners) == 2:
            a, b = [self.now[o]["cities"] for o in owners]
            return (unanimous, min(a, b) < 0.65 * max(a, b))
        return (unanimous,)

    def standing(self, owner, key, cutoff):
        # Measure distance to the rival directly across the line. A #4 can
        # still be hundreds of points away from a protected top three.
        ranks = self.ranks[-1][key]
        value = self.now[owner][key]
        gap = min((abs(self.now[o][key] - value) / value for o in ranks
                   if (ranks[owner] <= cutoff) != (ranks[o] <= cutoff)), default=1)
        return (gap > .05, *self.risk("rank", [owner], [key], target=cutoff), gap > .02)

    def target(self, owner, key, default):
        # Adjust the round number to the typical recent growth, rather than
        # always requiring a 10% increase in both slow and fast eras.
        rates = [b[owner][key] / a[owner][key] - 1 for a, b in zip(self.stats, self.stats[1:])
                 if a.get(owner, {}).get(key, 0) > 0 and b.get(owner, {}).get(key, 0) > 0]
        if len(rates) < 2:
            return default
        value = self.now[owner][key]
        goal = value * (1 + min(.25, max(.04, median(rates))))
        step = 10 ** max(0, len(str(int(goal))) - 2)
        return max(int(value) + 1, round(goal / step) * step)
