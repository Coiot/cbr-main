"""Check settlement, participant counts and repeat handling in the weekly report."""

import json
from pathlib import Path
import unittest

import weekly_report as report


class WeeklyReportTests(unittest.TestCase):
    def setUp(self):
        self.archive = json.loads(Path(__file__).with_name("season5-weekly.json").read_text())
        self.original = json.loads(Path(__file__).with_name("season5-three.json").read_text())
        names = set()
        for row in self.archive["rounds"]:
            for m in row["markets"]:
                names.update(m["subjects"][1:] if m["weekly"]["kind"] == "story" else m["subjects"])
        # Keep tests offline. The real roster comes from the matching public timeline.
        source = self.archive["rounds"][0]["markets"][0]["weekly"]["identity"]
        self.timeline = {"id": source, "release": {"civilizations":
                         [{"name": c} for c in sorted(names | {"Babylon", "Unfeatured"})]}}

    def test_frozen_season_totals_and_links(self):
        summary = report.report(self.archive, self.timeline, self.original)
        self.assertIn("85/123 (69.1%) | 148/164 (90.2%)", summary)
        self.assertIn("+21.1 percentage points", summary)
        self.assertIn("61 of 62 civilizations", summary)
        self.assertIn("116/123 | 164/164", summary)
        self.assertIn("74/82 | 94/94", summary)
        self.assertIn("| **Never** | 1 | Unfeatured |", summary)
        for row in self.archive["rounds"]:
            n = row["target"]
            self.assertIn(f"| [{n}]({report.PLAY}{n}) |", summary)
            for m in row["markets"]:
                self.assertIn(m["question"], summary)

    def test_city_names_do_not_count_and_players_count_once_per_week(self):
        first, second = self.original["rounds"][:2]
        self.original["rounds"] = [second, first]
        first["markets"][2]["subjects"] = ["Unfeatured", "Itelmen", "Bangladesh"]
        second["markets"][0]["subjects"] = ["Ket", "Itelmen"]
        second["results"].reverse()
        weeks, _ = report.read_weeks(self.original, self.timeline, original=True)
        self.assertEqual(report.appearances(weeks)[2], {"Itelmen", "Ket", "Bangladesh", "Onondaga"})
        self.assertEqual(weeks[3]["stat"].outcome, "Yes")
        totals = report.summary(weeks)
        self.assertEqual((totals["uniquePairs"], totals["pairs"]), (3, 4))
        self.assertEqual(totals["returning"], 1)

    def test_comparison_rejects_mismatched_episodes_and_endpoints(self):
        self.original["rounds"][0]["endpoint"]["turn"] += 1
        with self.assertRaises(ValueError):
            report.report(self.archive, self.timeline, self.original)
        self.original["rounds"].pop(0)
        with self.assertRaises(ValueError):
            report.report(self.archive, self.timeline, self.original)

    def test_interactive_results_match_the_archive_in_question_order(self):
        self.archive["rounds"][0]["results"].reverse()
        data = report.preview_data(self.archive, self.timeline, self.original)
        self.assertNotIn("Babylon", data["roster"])
        self.assertEqual([w["episode"] for w in data["weeks"]], list(range(2, 43)))
        first = data["weeks"][0]["questions"]
        self.assertEqual([q["answer"] for q in first], ["Yes", "Yes", "Yes", "No"])
        self.assertEqual([q["answer"] for q in data["weeks"][0]["previous"]], ["No", "Yes", "Void"])
        self.assertEqual(first[0]["civs"], ["Ma'in"])
        self.assertNotIn("site", first[2])
        current, old = data["current"], data["baseline"]
        self.assertEqual((current["settled"], old["settled"]), (148, 85))
        self.assertEqual((current["full"], old["full"]), (32, 16))
        self.assertEqual((current["kinds"], old["kinds"]), (8, 3))
        self.assertEqual((current["repeatStat"], old["repeatStat"]), (0, 15))
        self.assertEqual((current["returning"], old["returning"]), (3, 23))

    def test_wrong_timeline_and_mismatched_results_are_rejected(self):
        with self.assertRaises(ValueError):
            report.read_weeks(self.archive, dict(self.timeline, id="other"))
        self.archive["rounds"][0]["results"][1]["question"] = "Changed"
        with self.assertRaises(ValueError):
            report.read_weeks(self.archive, self.timeline)
