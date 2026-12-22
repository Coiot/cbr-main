"""Regression tests for the offline competitiveness experiment."""

import unittest

from season5_competition import classify, tight
from weekly_form import Form, decision, trend


def window(n, production):
    return {"identity": "game", "start": n - 1, "end": n,
            "stats": [{"turn": n, "owner": 1, "civilization": "Test",
                       "values": {"cities": 3, "production": production}}]}


class CompetitionTests(unittest.TestCase):
    def test_history_ends_at_opening(self):
        with self.assertRaises(ValueError):
            Form([window(3, 100), window(2, 100)])
        with self.assertRaises(ValueError):
            Form([window(1, 100), window(3, 100)])
        with self.assertRaises(ValueError):
            Form([window(1, 100), dict(window(2, 100), identity="other")])
        with self.assertRaises(ValueError):
            Form([dict(window(1, 100), stats=window(2, 100)["stats"])])

    def test_target_uses_typical_growth_with_clamps(self):
        def target(values):
            return Form([window(i, v) for i, v in enumerate(values)]).target(1, "production", 110)
        self.assertEqual(target([90, 100]), 110)
        self.assertEqual(target([50, 50, 50, 50]), 52)
        self.assertEqual(target([100, 200, 400, 800]), 1000)
        self.assertEqual(target([40, 60, 72, 86]), 100)

    def test_trend_requires_three_usable_moves_and_agreement(self):
        rule = {"kind": "front", "target": 5}
        self.assertIsNone(trend(rule, [(1,), (2,), (4,)]))
        self.assertIsNone(trend(rule, [(1,), None, (3,), (4,)]))
        self.assertIsNone(trend(rule, [(1,), (1,), (3,), (4,)]))
        self.assertIs(trend(rule, [(1,), (2,), (3,), (4,)]), True)
        self.assertIs(trend(rule, [(4,)] * 4), False)
        self.assertIsNone(trend({"kind": "stat"}, [(0, 5), (1, 6), (2, 7), (3, 8)]))
        self.assertIsNone(trend({"kind": "rivalry"}, [(2, 1)] * 4))

    def test_margins_and_tie_rules(self):
        self.assertEqual(decision({"kind": "series"}, (10, 8, 7, 7, 3, 5)), (False, 0))
        self.assertEqual(decision({"kind": "gap", "gap": 10}, (40, 50)), (False, 0))
        self.assertEqual(decision({"kind": "land", "start": [1, 3], "match": True}, (2, 4)), (True, 0))
        self.assertTrue(tight("stat", -5))
        self.assertFalse(tight("stat", 5.01))
        self.assertTrue(tight("rank", -1))
        self.assertFalse(tight("rank", 1))
        self.assertFalse(tight("crown", None))

    def test_only_count_a_finish_once(self):
        rule = {"kind": "rivalry", "openingTurn": 30, "match": True}
        self.assertEqual(classify(rule, [(0, 0)] * 5)["label"], "Static")
        close = classify(rule, [(0, 0)] * 4 + [(0, 1)])
        self.assertTrue(close["late"])
        self.assertEqual(close["label"], "Close")
        self.assertEqual(close["last"], 34)
        self.assertEqual(classify(rule, [(0, 0)] * 4 + [(0, 2)])["label"], "Late swing")
        self.assertEqual(classify(rule, [(0, 0)] + [(2, 0)] * 4)["label"], "Unchallenged")

    def test_missing_turns_are_never_assumed_to_be_switches_or_static(self):
        rule = {"kind": "front", "openingTurn": 40, "target": 2}
        result = classify(rule, [(1,), (1,), (1,), None, (5,)])
        self.assertEqual(result["path"], "NNN?Y")
        self.assertEqual(result["flips"], 0)
        self.assertEqual(result["label"], "Other")
        with self.assertRaises(ValueError):
            classify(rule, [(1,), None])
