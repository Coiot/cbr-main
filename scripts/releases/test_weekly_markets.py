"""Weekly settlement, archived three-question approvals and the four-question replay."""

import json
from pathlib import Path
import tempfile
import unittest

from test_weekly_inbox import export
import weekly_markets as weekly
import weekly_baseline as baseline
from weekly_rules import MAP_LEADERS


class WeeklyMarketTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name) / "s6-ep2"
        export(self.folder, "2", 31, 40, [(31, 0, "Northport", 1), (40, 1, "Northport", 1)])
        self.scenes = {"E1": {"scene": 1, "title": "The frontier", "url": "/albums/s6/Episode2/#scene-1",
                              "narration": "Pine and Vale contest Northport and Southport. Ridge leads Lake."}}
        self.opening = weekly.load_window(None, self.folder, 6, "2")
        self.markets = baseline.generate(self.opening, self.scenes)
        self.closing = {**self.opening, "episode": "3", "start": 40, "end": 50, "captures": [],
                        "stats": [dict(row, turn=50) for row in self.opening["stats"]]}

    def grade(self, i, **changes):
        return weekly.settle(self.markets[i], i+1, {**self.closing, **changes})

    def test_rivals_need_cities_on_the_opening_board_even_when_stats_still_show_them(self):
        window = self.opening
        window["captures"] = [dict(e, site=str(x), city=city) for e in window["captures"]
                              for x, city in enumerate(("Northport", "Southport", "Eastport"))]
        board = window["board"]

        def rivalry():
            return weekly.Rotation(window, self.scenes, []).rivalry()

        self.assertEqual(rivalry()["subjects"], ["Pine", "Vale"])
        for owner in (0, 1):
            board["counts"][owner] = 0
            self.assertIsNone(rivalry())
            self.assertEqual(len(weekly.generate(window, self.scenes)), 4)
            del board["counts"][owner]
            self.assertIsNone(rivalry())
            board["counts"][owner] = 1
            board["eliminated"] = [owner]
            self.assertIsNone(rivalry())
            board["eliminated"] = []
            self.assertIsNotNone(rivalry())
        board["turn"] -= 1
        self.assertIsNone(rivalry())
        del window["board"]
        self.assertIsNone(rivalry())

    def test_lopsided_final_two_can_still_play_without_a_close_stat_race(self):
        window = {**self.opening, "stats": self.opening["stats"][:2],
                  "roster": {"0": "Pine", "1": "Vale"},
                  "board": {**self.opening["board"], "counts": {0: 80, 1: 20},
                            "technologies": {0: 125, 1: 120}}}
        for row, cities, science in zip(window["stats"], [80, 20], [1200, 150]):
            row["values"] = {"cities": cities, "science": science}
        picks = weekly.generate(window, self.scenes)
        self.assertEqual([m["weekly"]["kind"] for m in picks], ["survival", "attrition", "tech", "crown"])
        self.assertTrue(all(weekly.valid_market(m) for m in picks))
        end = {**window, "start": 40, "end": 50, "board": {**window["board"], "start": 40, "turn": 50}}
        end["board"]["counts"] = {0: 85, 1: 15}
        self.assertEqual(weekly.settle(picks[1], 2, end)["outcome"], "No")
        end["board"]["counts"] = {0: 85, 1: 5}
        self.assertEqual(weekly.settle(picks[1], 2, end)["outcome"], "Yes")

    def test_explicit_elimination_can_settle_a_city_target_only(self):
        self.markets = weekly.generate(self.opening, self.scenes)
        who = self.markets[0]["weekly"]["owners"][0]
        rows = [row for row in self.closing["stats"] if row["owner"] != who]
        board = {**self.opening["board"], "start": 40, "turn": 50}
        self.assertEqual(self.grade(0, stats=rows, board=board)["outcome"], "Void")
        board = {**board, "counts": {**board["counts"], who: 0}, "eliminated": [who]}
        result = self.grade(0, stats=rows, board=board)
        self.assertEqual(result["outcome"], "No")
        self.assertEqual(result["evidence"][0]["status"], "Eliminated")
        board["counts"].pop(who)
        self.assertEqual(self.grade(0, stats=rows, board=board)["outcome"], "Void")

    def test_peaceful_episode_uses_founding_and_new_city(self):
        events = self.folder / "notifications/events.jsonl"
        rows = [dict(json.loads(row), category="city_founded") for row in events.read_text().splitlines()]
        rows[-1].update(city="Southport", x=2)
        events.write_text("".join(json.dumps(row) + "\n" for row in rows))
        opening = weekly.load_window(None, self.folder, 6, "2")
        self.markets = baseline.generate(opening, self.scenes)
        self.assertEqual([m["weekly"]["kind"] for m in self.markets], ["rivalry", "stat", "story"])
        self.assertEqual(self.markets[0]["question"], "Will Pine found more cities than Vale?")
        self.assertEqual(self.markets[2]["question"], "Will the new city of Southport fall?")
        self.assertEqual(self.grade(0)["outcome"], "No")
        self.assertEqual(self.grade(0, complete=False)["outcome"], "Void")
        self.assertEqual(self.grade(0, founded=[dict(opening["founded"][0], turn=45)])["outcome"], "Yes")
        self.assertEqual(self.grade(2, captures=[dict(opening["founded"][1], winner=0, turn=41)])["outcome"], "Yes")

    def test_distinct_sites_per_side_ignore_opening_and_future_turns(self):
        a, b = self.opening["captures"]
        captures = [a, b, dict(a, turn=41), dict(b, turn=42), dict(a, turn=43), dict(a, turn=51, site="8,4")]
        score = self.grade(0, captures=captures, complete=False)
        self.assertEqual(score["evidence"][0]["counts"], [1, 1])
        self.assertEqual(score["outcome"], "No")
        self.assertEqual(len(score["turnLog"]["events"]), 2)
        self.assertEqual(self.grade(0, captures=captures[:3], complete=False)["outcome"], "Void")
        self.assertEqual(self.grade(2, captures=captures, complete=False)["outcome"], "Yes")
        self.assertEqual(self.grade(2, captures=captures)["evidence"][0]["turn"], 41)

    def test_same_city_name_at_another_site_or_after_rebuilding(self):
        hit = dict(self.opening["captures"][0], turn=45)
        elsewhere = dict(hit, site="5,4")
        self.assertEqual(self.grade(2, captures=[elsewhere])["outcome"], "No")
        self.assertEqual(self.grade(2, captures=[elsewhere], complete=False)["outcome"], "Void")
        self.assertEqual(self.grade(2, captures=[hit], retired={hit["site"]: 44})["outcome"], "No")
        self.assertEqual(self.grade(2, captures=[hit], retired={hit["site"]: 45})["outcome"], "Void")
        self.assertEqual(self.grade(2, captures=[dict(hit, city="Newport")])["outcome"], "Void")

    def test_stat_requires_both_readings_on_the_last_turn(self):
        a, b = self.markets[1]["weekly"]["owners"]
        rows = [r for r in self.closing["stats"] if r["owner"] in (a, b)]
        for row in rows:
            row["values"]["science"] = 123
        self.assertEqual(self.grade(1, stats=rows)["outcome"], "No")
        self.assertEqual(self.grade(1, stats=rows[:1])["outcome"], "Void")
        rows[1]["values"].pop("science")
        self.assertEqual(self.grade(1, stats=rows)["outcome"], "Void")
        with self.assertRaises(ValueError):
            self.grade(1, stats=[dict(rows[0], turn=49)])

    def test_requires_three_supported_questions_and_same_timeline(self):
        self.assertEqual(baseline.generate(self.opening, {}), [])
        self.assertEqual(baseline.generate(dict(self.opening, captures=[]), self.scenes), [])
        for change in ({"start": 39}, {"identity": "other"}, {"season": 5}):
            with self.assertRaises(ValueError):
                self.grade(0, **change)
        self.markets[0]["yes"] = "Changed after drafting."
        with self.assertRaises(ValueError):
            self.grade(0)

    def test_map_uses_episode_one_and_defender_titles_and_closes_rebuilt_sites(self):
        timeline = {"id": "s5", "release": {
            "firstTurn": 0, "lastTurn": 45,
            "civilizations": [{"ownerId": 2, "name": "Estonia"}, {"ownerId": 5, "name": "The Hansa"}],
            "bookmarks": [{"turn": 30, "episode": "1"}, {"turn": 45, "episode": "2"}],
            "events": [
                {"turn": 0, "kind": "found", "tiles": [1], "owner": 2, "name": "Capital"},
                {"turn": 7, "kind": "found", "tiles": [2], "owner": 5, "name": "Rostock"},
                {"turn": 30, "kind": "message", "tiles": [2], "owner": 2,
                 "text": "Rostock (King Jürgen Wullenwever) was captured by Estonia!!!"},
                {"turn": 31, "kind": "raze", "tiles": [2, 3]},
            ]}}
        first = weekly.map_window(timeline, {}, 1)
        self.assertEqual([row["city"] for row in first["founded"]], ["Rostock"])
        self.assertEqual(first["captures"][0]["loser"], 5)
        self.assertEqual(first["start"], 0)
        self.assertNotIn("3", first["retired"])
        second = weekly.map_window(timeline, {}, 2)
        self.assertFalse(second["captures"])
        self.assertEqual(second["retired"], {"2": 31, "3": 31})
        self.assertEqual(len(set(MAP_LEADERS.values())), 61)

    def test_saved_rounds_have_the_expected_contracts_and_results(self):
        rounds = json.loads(Path(__file__).with_name("season5-three.json").read_text())["rounds"]
        self.assertEqual([row["target"] for row in rounds], list(range(2, 43)))
        self.assertTrue(rounds[0]["markets"][0]["weekly"]["founding"])
        for row in rounds:
            self.assertEqual([m["weekly"]["kind"] for m in row["markets"]], ["rivalry", "stat", "story"])
            self.assertTrue(all(weekly.valid_market(m) for m in row["markets"]))
            self.assertEqual([r["id"] for r in row["results"]], [1, 2, 3])
        # Extending the run backwards must preserve the original four weekly rounds.
        expected = [("Yes", "Yes", "Yes"), ("No", "Yes", "Void"),
                    ("No", "No", "Void"), ("Yes", "Void", "Yes")]
        for row, outcomes in zip(rounds[-4:], expected):
            self.assertEqual(tuple(r["outcome"] for r in row["results"]), outcomes)


class RotationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rounds = json.loads(Path(__file__).with_name("season5-weekly.json").read_text())["rounds"]

    def card(self, kind, **params):
        return next(m for r in self.rounds for m in r["markets"] if m["weekly"]["kind"] == kind
                    and all(m["weekly"][k] == v for k, v in params.items()))

    def grade(self, market, *values, extra=(), complete=False, events=()):
        rule = market["weekly"]
        end = rule["openingTurn"] + 5
        stats = [{"owner": o, "turn": end, "civilization": name, "values": data}
                 for o, name, data in zip(rule["owners"], market["subjects"], values)]
        stats.extend({"owner": 100+i, "turn": end, "civilization": str(i), "values": data}
                     for i, data in enumerate(extra))
        window = {"identity": rule["identity"], "season": 5, "start": rule["openingTurn"], "end": end,
                  "stats": stats, "captures": list(events), "complete": complete}
        return weekly.settle(market, 1, window)["outcome"]

    def test_four_distinct_slots_frozen_before_the_next_turn(self):
        seen = set()
        for r in self.rounds:
            self.assertEqual(len(r["markets"]), 4)
            people = set()
            for m, slot, result in zip(r["markets"], weekly.SLOTS, r["results"], strict=True):
                rule = m["weekly"]
                self.assertIn(rule["kind"], slot)
                self.assertTrue(weekly.valid_market(m))
                self.assertEqual(rule["version"], 2)
                self.assertNotIn(m["question"], seen)
                seen.add(m["question"])
                self.assertTrue(people.isdisjoint(weekly.participants(m)))
                people.update(weekly.participants(m))
                self.assertTrue(all(e.get("turn", 0) <= rule["openingTurn"] for e in m["evidence"]))
                self.assertEqual(m["question"], result["question"])
                for e in result["evidence"]:
                    self.assertLess(rule["openingTurn"], e["turn"])
                    self.assertLessEqual(e["turn"], r["endpoint"]["turn"])
                    if e["kind"] == "map_statistics":
                        self.assertEqual(e["turn"], r["endpoint"]["turn"])
            self.assertIn(len(people), (6, 7))
        self.assertEqual(len(seen), 164)

    def test_closing_targets_are_inclusive_and_absence_is_not_zero(self):
        for kind in ("front", "milestone"):
            m = self.card(kind)
            key = m["weekly"].get("metric", "cities")
            target = m["weekly"]["target"]
            self.assertEqual(self.grade(m, {key: target}), "Yes")
            self.assertEqual(self.grade(m, {key: target-1}), "No")
            self.assertEqual(self.grade(m, {}), "Void")
            self.assertEqual(self.grade(m), "Void")

    def test_net_growth_including_losses_and_ties(self):
        for tie in (False, True):
            m = self.card("land", match=tie)
            start, other = m["weekly"]["start"]
            self.assertEqual(self.grade(m, {"cities": start-1}, {"cities": other-2}), "Yes")
            self.assertEqual(self.grade(m, {"cities": start}, {"cities": other}), "Yes" if tie else "No")
            self.assertEqual(self.grade(m, {"cities": start}), "Void")

    def test_narrowing_or_overtaking_uses_the_frozen_gap(self):
        m = self.card("gap")
        key, gap = m["weekly"]["metric"], m["weekly"]["gap"]
        for value, expected in [(gap, "No"), (gap-1, "Yes"), (0, "Yes"), (-1, "Yes")]:
            self.assertEqual(self.grade(m, {key: 20}, {key: 20+value}), expected)
        changed = {**m, "weekly": {**m["weekly"], "gap": gap+1}}
        self.assertFalse(weekly.valid_market(changed))

    def test_rank_cutoff_counts_ties_and_requires_a_full_field(self):
        m = self.card("rank", target=3)
        key = m["weekly"]["metric"]
        other = [{"cities": 1, key: n} for n in [80, 90, 100]]
        self.assertEqual(self.grade(m, {"cities": 1, key: 80}, extra=other), "Yes")
        self.assertEqual(self.grade(m, {"cities": 1, key: 79}, extra=other), "No")
        self.assertEqual(self.grade(m, {"cities": 1, key: 90}, extra=other[:2]), "Void")
        self.assertEqual(self.grade(m, {"cities": 1, key: 90}, extra=other+[{"cities": 1}]), "Void")

    def test_series_requires_all_six_readings_and_two_outright_wins(self):
        m = self.card("series")
        a, b, c = m["weekly"]["metrics"]
        opponent = {a: 1, b: 1, c: 1}
        self.assertEqual(self.grade(m, {a: 2, b: 1, c: 2}, opponent), "Yes")
        self.assertEqual(self.grade(m, {a: 2, b: 1, c: 1}, opponent), "No")
        self.assertEqual(self.grade(m, {a: 2, b: 2}, opponent), "Void")
        changed = {**m, "evidence": m["evidence"][:-1]}
        self.assertFalse(weekly.valid_market(changed))

    def test_rivalry_partial_log_needs_two_observations_even_when_a_tie_counts(self):
        for tie in (True, False):
            m = self.card("rivalry", match=tie)
            self.assertEqual(self.grade(m), "Void")
            self.assertEqual(self.grade(m, complete=True), "Yes" if tie else "No")
