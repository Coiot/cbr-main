import hashlib
import json
from pathlib import Path
import tempfile
import unittest

from workspace import market_setup


class MarketSetupTests(unittest.TestCase):
    def test_only_approved_wording_enters_setup_and_review_is_version_specific(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp) / "s5-ep41"
            self.assertIsNone(market_setup.prepare(directory))
            approvals = directory / "predictions" / "approvals"
            approvals.mkdir(parents=True)
            question = {
                "question": "Will Ka’tuuli fall before  Tlingit?",
                "yes": "The episode explicitly confirms Ka’tuuli fell first.\nA later revival is irrelevant.",
                "no": "The episode confirms Tlingit fell first.",
                "void": "The order of events is unclear.",
                "evidence": [{"kind": "episode_scene", "scene": 62,
                              "url": "https://civbattleroyale.tv/albums/s5/Episode41/#scene-62",
                              "quote": "Ka’tuuli stands UNTOUCHED!"}],
            }
            approval = {"status": "draft", "season": 5, "episode": "41", "approved_at": 1,
                        "window": "next_episode_same_season", "question_numbers": [5],
                        "markets": [question]}
            path = approvals / "1.json"
            path.write_text(json.dumps(approval))
            source_bytes = path.read_bytes()
            draft_path, setup = market_setup.prepare(directory)
            self.assertEqual(setup["status"], "draft")
            self.assertEqual(setup["review"]["status"], "pending")
            self.assertEqual(setup["approval"]["sha256"], hashlib.sha256(source_bytes).hexdigest())
            self.assertEqual(setup["markets"], [
                {"question_number": 5, "question": question["question"], "evidence": question["evidence"],
                 "rules": {key: question[key] for key in ("yes", "no", "void")}},
            ])
            reviewed_path, reviewed = market_setup.mark_reviewed(directory, setup["approval"]["sha256"])
            self.assertEqual(reviewed_path, draft_path)
            self.assertEqual(reviewed["status"], "draft")
            self.assertEqual(reviewed["review"]["status"], "reviewed")
            self.assertEqual(reviewed["markets"], setup["markets"])
            self.assertEqual(path.read_bytes(), source_bytes)
            self.assertEqual(market_setup.prepare(directory), (reviewed_path, reviewed))

            question["question"] = "Will Tlingit fall before Ka’tuuli?"
            (approvals / "2.json").write_text(json.dumps({**approval, "approved_at": 2}))
            with self.assertRaisesRegex(ValueError, "setup changed"):
                market_setup.mark_reviewed(directory, setup["approval"]["sha256"])
            new_path, new_setup = market_setup.prepare(directory)
            self.assertNotEqual(new_path, draft_path)
            self.assertEqual(new_setup["review"]["status"], "pending")
            self.assertEqual(json.loads(draft_path.read_text())["review"]["status"], "reviewed")
