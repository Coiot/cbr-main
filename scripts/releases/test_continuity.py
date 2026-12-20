import json
from pathlib import Path
import unittest
from unittest.mock import patch

import continuity


class ContinuityTests(unittest.TestCase):
    def test_published_episode_end_bounds_every_record(self):
        public_map = {"id": "release", "release": {
            "firstTurn": 0, "lastTurn": 932,
            "bookmarks": [{"episode": "40", "turn": 900}, {"episode": "41", "turn": 914}],
            "civilizations": [{"ownerId": 0, "name": "Anishinaabe"}],
            "events": [
                {"turn": turn, "kind": "found", "name": "Miskwaadesi", "owner": 0, "tiles": [turn]}
                for turn in (897, 914, 915)
            ],
        }}
        scenes = [{"id": "S1", "scene": 1, "title": "Settling Miskwaadesi", "narration": "Miskwaadesi."}]
        with patch.object(continuity, "episode_at", return_value=("Episode 41", scenes)):
            packet = continuity.make_packet(Path("."), public_map, 41)
        self.assertEqual(packet["scenes"][0]["reference_ids"], ["EP", "M0", "M1"])
        self.assertEqual(packet["evidence"]["EP"]["published_end_turn"], 914)
        self.assertEqual(packet["evidence"]["M1"]["turn"], 914)
        self.assertNotIn("M2", packet["evidence"])

    def test_city_name_regression_requires_earlier_anishinaabe_founding(self):
        fixtures = Path(continuity.__file__).with_name("continuity_regressions.json")
        problem, clean = json.loads(fixtures.read_text())["42"]
        flags = [{"case_id": problem["id"], "verified_quote": True, "valid_references": True,
                  "finding": "Anishinaabe founded Miskwaadesi first.", "evidence_ids": ["M1"]}]
        report = {"flags": flags, "evidence": {"M1": problem["required_citation"].copy()}}
        self.assertEqual([item["passed"] for item in continuity.grade_regressions(report, [problem, clean])],
                         [True, True])
        report["evidence"]["M1"]["owner"] = "Seychelles"
        self.assertFalse(continuity.grade_regressions(report, [problem])[0]["passed"])


if __name__ == "__main__":
    unittest.main()
