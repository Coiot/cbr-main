"""Map-only replacement questions follow the published turn boundaries."""
import unittest

from season5_fronts import resolve, trace


def frame(turn, *, disputed=(), changes=(), sites=(), counts=(10, 11)):
    return dict(turn=turn, disputed=disputed, changes=changes, sites=sites,
                tiles={str(i): v for i, v in enumerate(counts)})


def market(kind, n=2, **params):
    return dict(question="Q", yes="Y", no="N", void="V", subjects=["A", "B", "C"][:n],
                weekly=dict(kind=kind, owners=list(range(n)), openingTurn=4, **params),
                evidence=[{"kind": "map_tiles" if kind == "territory" else "map_cities"}])


class FrontTests(unittest.TestCase):
    roster = {0: "A", 1: "B", 2: "C"}

    def test_tie_and_site_counting(self):
        race = market("captureRace", 3, match=True)
        rows = [frame(4, changes=[[9, 1, 2, 0]]), frame(5, changes=[[3, 2, 2, 0]]),
                frame(6, changes=[[3, 2, 0, 1], [9, 1, 0, None]]),
                frame(7, changes=[[3, 2, 1, 0], [4, 3, 1, 2]])]
        self.assertEqual(list(trace(race["weekly"], rows)), [(0, 0, 0), (1, 0, 0), (1, 1, 0), (1, 1, 1)])
        result, analysis = resolve(race, rows, self.roster)
        self.assertEqual((result["outcome"], analysis["label"]), ("Yes", "Close"))
        rows.append(frame(8, changes=[[5, 4, 2, 1]]))
        self.assertEqual(resolve(race, rows, self.roster)[0]["outcome"], "No")
        rows.append(frame(9, disputed=[2]))
        self.assertEqual(resolve(race, rows, self.roster)[0]["outcome"], "Void")

    def test_razing_breaks_a_city_lifetime(self):
        siege = market("siege", 1, name="Port", site=4, city=10)
        port = [4, 10, 0, "Port"]
        rows = [frame(4, sites=[port]), frame(5, changes=[[4, 10, 0, 1]]),
                frame(6, changes=[[4, 10, 1, 0]], sites=[port])]
        answer, audit = resolve(siege, rows, self.roster)
        self.assertEqual((answer["outcome"], audit["path"]), ("Yes", "YNY"))
        rows.append(frame(7, changes=[[4, 10, 0, None]], sites=[[4, 11, 0, "Port"]]))
        self.assertEqual(resolve(siege, rows, self.roster)[0]["outcome"], "No")

    def test_disputed_tile_cannot_decide_a_border_race(self):
        race = market("territory", start=[10, 11])
        for counts, expected in [((12, 10), "Void"), ((13, 10), "Yes"), ((4, 12), "No")]:
            rows = [frame(4), frame(5, counts=counts, disputed=[5])]
            self.assertEqual(resolve(race, rows, self.roster)[0]["outcome"], expected)
        with self.assertRaises(ValueError):
            resolve(race, [frame(4), frame(6)], self.roster)
        with self.assertRaises(ValueError):
            resolve(race, [frame(4, counts=(11, 10)), frame(5)], self.roster)
