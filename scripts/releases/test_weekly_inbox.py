"""Exercise the release pipeline using real, bounded Season 6 export files."""

import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import market_resolutions as checks
import market_setup
import prediction_drafts as drafts


OPENING = """---
edition: S6
title: The Siege
scenes:
- narration: Pine and Vale keep retaking the city of Northport.
- narration: Ridge and Lake are fighting over the science lead.
- narration: Episode 3 confirms the winner.
---"""


def export(directory, episode, first, last, attacks):
    folder = directory / "notifications"
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "window.json").write_text(json.dumps({
        "season": 6, "episode": episode, "first_turn": first, "last_turn": last,
    }))
    names = ["Pine", "Vale", "Ridge", "Lake"]
    events = [{"turn": turn, "seq": i, "game": 8, "timeline": 3, "origin": "world",
               "category": "city_conquered", "city": city, "x": x, "y": 4,
               "actor": winner, "target": 1 - winner, "civ_name": names[winner],
               "target_name": names[1 - winner], "body": "Private export text"}
              for i, (turn, winner, city, x) in enumerate(attacks, 1)]
    stats = [{"Turn": last, "Game": 2, "Timeline": 1, "Player ID": owner, "Civilization": name,
              "Status": "Alive", "Cities": 12, "Science per turn": 150 + owner}
             for owner, name in enumerate(names)]
    for filename, rows in (("events.jsonl", events), ("history.jsonl", stats)):
        (folder / filename).write_text("".join(json.dumps(row) + "\n" for row in rows))


class WeeklyInboxTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.base = Path(tmp.name)
        self.opening = self.base / "Releases/s6-ep2"
        self.closing = self.base / "Releases/s6-ep3"
        self.automation = self.base / "Automation"
        for module in (drafts, checks):
            blocked = patch.object(module, "settings", side_effect=AssertionError("No model credentials needed"))
            blocked.start()
            self.addCleanup(blocked.stop)
        export(self.opening, "2", 31, 40, [(31, 0, "Northport", 1), (40, 1, "Northport", 1)])

    def predict(self):
        return drafts.review(OPENING, self.base, self.automation, self.opening, 6, "2", {})

    def resolve(self):
        return checks.review("Episode 3", self.base, self.automation, self.closing, 6, "3")

    def approve(self):
        summary = self.predict()
        self.assertEqual(summary["status"], "draft", summary)
        self.assertEqual(summary["markets"], 4)
        (self.opening / "release.json").write_text(json.dumps({"predictions": summary}))
        saved = checks.load_questions(self.opening, 6, "2")
        self.assertEqual({m["weekly"]["kind"] for m in saved[2]}, {"front", "stat", "milestone", "land"})
        self.assertNotIn("Private export text", json.dumps(saved[2]))
        self.assertNotIn("Episode 3 confirms", json.dumps(saved[2]))
        return checks.save_approval(self.opening, 6, "2", saved, [3, 1, 4, 2])

    def test_approves_and_checks_weekly_questions_without_model_or_public_map(self):
        approval = self.approve()
        source = json.loads(approval.read_text())
        setup_path, setup = market_setup.prepare(self.opening)
        self.assertEqual(setup["review"]["status"], "pending")
        self.assertIn("Turn 40", market_setup.preview_body(setup, setup_path))
        self.assertEqual([m["question_number"] for m in setup["markets"]], [3, 1, 4, 2])
        for market, approved in zip(setup["markets"], source["markets"], strict=True):
            self.assertEqual(set(market["weekly"]), {"kind", "openingTurn", "reading"})
            self.assertIn("identity", approved["weekly"])
        market_setup.mark_reviewed(self.opening, setup["approval"]["sha256"])
        export(self.closing, "3", 41, 50, [(41, 0, "Northport", 1), (50, 0, "Bay", 2)])
        summary = self.resolve()
        self.assertEqual(summary["status"], "draft", summary)
        result = json.loads(Path(summary["evidence"]).read_text())
        self.assertTrue(result["approved"])
        self.assertEqual(result["source_sha256"], setup["approval"]["sha256"])
        self.assertEqual(result["endpoint"], {"turn": 50})
        self.assertEqual([r["question"] for r in result["resolutions"]], [r["question"] for r in source["markets"]])
        self.assertEqual([r["outcome"] for r in result["resolutions"]], ["No", "No", "No", "No"])
        rendered = Path(summary["draft"]).read_text()
        self.assertIn("Turn 50 stats", rendered)
        self.assertNotIn("community-tile-map", rendered)
        self.assertNotIn("Private export text", json.dumps(result))
        Path(summary["draft"]).write_text("Editor note")
        self.assertEqual(self.resolve()["evidence"], summary["evidence"])
        self.assertEqual(Path(summary["draft"]).read_text(), "Editor note")

    def test_endgame_draft_reaches_tech_before_elimination_and_keeps_the_census_local(self):
        def save(directory, turn, closed=False):
            data = []
            for owner, name in enumerate(["Pine", "Vale", "Ridge", "Lake"]):
                row = {"Turn": turn, "Game": 2, "Timeline": 1, "Player ID": owner, "Civilization": name,
                       "Status": "Alive", "Cities": [1, 15, 16, 45][owner],
                       "Science per turn": 140+owner, "Technologies known": [73, 112, 124, 125][owner]}
                if closed and owner == 2:
                    data.append({**row, "Turn": turn-4, "Technologies known": 125})
                if closed and owner in (0, 2):
                    row["Status"] = "Eliminated"
                data.append(row)
            history = directory / "notifications/history.jsonl"
            history.write_text("".join(json.dumps(row)+"\n" for row in sorted(data, key=lambda x: x["Turn"])))

        save(self.opening, 40)
        summary = self.predict()
        self.assertEqual(summary["status"], "draft", summary)
        (self.opening / "release.json").write_text(json.dumps({"predictions": summary}))
        saved = checks.load_questions(self.opening, 6, "2")
        self.assertEqual([m["weekly"]["kind"] for m in saved[2]], ["survival", "stat", "tech", "crown"])
        checks.save_approval(self.opening, 6, "2", saved, [1, 2, 3, 4])
        _, setup = market_setup.prepare(self.opening)
        market_setup.mark_reviewed(self.opening, setup["approval"]["sha256"])
        export(self.closing, "3", 41, 50, [(41, 0, "Northport", 1), (50, 1, "Bay", 2)])
        save(self.closing, 50, closed=True)
        summary = self.resolve()
        self.assertEqual(summary["status"], "draft", summary)
        rows = json.loads(Path(summary["evidence"]).read_text())["resolutions"]
        self.assertEqual([r["outcome"] for r in rows], ["Yes", "Void", "Yes", "No"])
        self.assertEqual(rows[2]["evidence"][0]["turn"], 46)
        self.assertNotIn("community-tile-map", Path(summary["draft"]).read_text())

    def test_waits_for_matching_weekly_window_and_never_guesses_from_scenes(self):
        self.approve()
        self.assertEqual(self.resolve()["status"], "incomplete")
        export(self.closing, "3", 42, 51, [(42, 0, "Northport", 1), (51, 1, "Bay", 2)])
        self.assertEqual(self.resolve()["status"], "incomplete")
        export(self.closing, "3", 41, 50, [(41, 0, "Northport", 1), (50, 1, "Bay", 2)])
        events = self.closing / "notifications/events.jsonl"
        events.write_text(events.read_text().replace('"timeline": 3', '"timeline": 4'))
        self.assertEqual(self.resolve()["status"], "incomplete")
        self.assertFalse(list(self.closing.rglob("resolution.json")))

    def test_only_earlier_approvals_on_this_timeline_inform_the_rotation(self):
        approved = json.loads(self.approve().read_text())
        identity = approved["markets"][0]["weekly"]["identity"]
        opening = {"season": 6, "identity": identity, "episode": "3", "start": 40}
        history = market_setup.weekly_history(self.opening.parent, opening)
        self.assertEqual([m["question"] for m in history[0]], [m["question"] for m in approved["markets"]])
        self.assertEqual(set(history[0][0]), {"question", "subjects", "weekly"})
        for change in [{"episode": "1"}, {"episode": "2"}, {"start": 39}, {"identity": "other"}]:
            self.assertEqual(market_setup.weekly_history(self.opening.parent, {**opening, **change}), [])

    def test_insufficient_or_mismatched_exports_do_not_produce_a_slate(self):
        export(self.opening, "2", 31, 40, [(31, 0, "Bay", 2), (40, 0, "Bay", 2)])
        self.assertEqual(self.predict()["status"], "incomplete")
        export(self.opening, "3", 31, 40, [(31, 0, "Northport", 1), (40, 1, "Northport", 1)])
        self.assertIn("window.json", self.predict()["message"])
        self.assertFalse(list(self.opening.rglob("predictions.json")))
