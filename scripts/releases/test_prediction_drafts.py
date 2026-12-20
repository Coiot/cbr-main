import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from intake import Intake
import prediction_drafts as drafts
from test_intake import html


def prediction():
    citation = {"id": "E6", "quote": "Tang captured Shuri."}
    return {"headline": "Can Tang hold on?", "preview": [
        {"text": "Tang’s next test is holding Shuri.", "evidence": [citation]},
    ], "markets": [{
        "question": "Will Tang lose Shuri in the next episode?", "rationale": "Tang captured Shuri.",
        "yes": "A rival captures Shuri in the next episode.", "no": "Tang holds Shuri throughout.",
        "void": "The evidence cannot establish whether Shuri changed hands.", "evidence": [citation],
    }]}


class PredictionDraftTests(unittest.TestCase):
    def test_promotes_cited_scene_replacements_and_omits_unsupported_questions(self):
        result = prediction()
        base = result["markets"][0]
        alternative = {**base, "question": "Will Tang take a city from Itelmen in the next episode?"}
        original = {**base, "question": "Will Tang have at least 40 cities at the endpoint?",
                    "yes": "The published city count is at least 40.",
                    "no": "The published city count is less than 40.",
                    "settlement_basis": "scene_event", "scene_alternative": alternative}
        result["markets"] = [original, {**original, "question": "Will Tang have at least 50 cities at the endpoint?",
                                         "scene_alternative": {**alternative, "evidence": [
                                             {"id": "E999", "quote": "Tang captured Shuri."}]}}]
        current = {"E6": {"scene": 6, "title": "Shuri", "url": "episode35/#scene-6",
                          "narration": "Tang captured Shuri."}}
        report = drafts.validated_draft(result, current, {}, "35")
        one, = report["markets"]
        self.assertEqual(one["question"], alternative["question"])
        self.assertEqual(one["replaces"]["question"], original["question"])
        self.assertEqual(one["replaces"]["settlement_basis"], "endpoint_stats")
        self.assertEqual(one["evidence"][0]["scene"], 6)
        self.assertIsNone(drafts.evidence_risk(one))
        self.assertEqual(report["rejected"], 1)
        self.assertEqual(drafts.evidence_risk({**base, "question": "Will Tang still own Shuri at the endpoint?"}),
                         "endpoint_map")

    def test_excludes_later_episode_claims_and_unknown_evidence(self):
        result = prediction()
        result["preview"].extend([
            {"text": "Tang falls in Episode 36.", "evidence": result["preview"][0]["evidence"]},
            {"text": "A second angle.", "evidence": [{"id": "E40", "quote": "Tang fell."}]},
        ])
        report = drafts.validated_draft(result, {
            "E6": {"scene": 6, "title": "Shuri", "url": "episode35/#scene-6", "narration": "Tang captured Shuri."},
        }, {}, "35")
        self.assertEqual(report["rejected"], 2)
        self.assertEqual(len(report["preview"]), 1)
        self.assertEqual(len(report["markets"]), 1)

    def test_inbox_writes_and_reuses_cited_drafts_without_a_prior_ranking(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            config = {"site_root": str(base / "site"), "narration_dir": str(base / "Narration"),
                      "node": "node", "notifications": False, "open_release_in_finder": False,
                      "cdn_config": str(base / "missing-cdn-config.json")}
            intake = Intake(config)
            intake.inbox.mkdir(parents=True)
            (intake.site / "src/albums/s5").mkdir(parents=True)
            source = intake.inbox / "Episode 35 Narration.html"
            source.write_bytes(html().replace(b"<b>Bold</b>", b"<b>Tang captured Shuri.</b>"))
            with (patch.object(Intake, "build_supporters", return_value=b"<svg/>"),
                  patch("intake.ranking_briefs.review", return_value={"status": "waiting"}),
                  patch.object(drafts, "settings", return_value=("test-key", "default", "test-project", "")),
                  patch.object(drafts.sources, "published_statistics", return_value={}) as stats,
                  patch.object(drafts.Client, "structured", return_value=prediction()) as sol,
                  intake.locked()):
                record = intake.process(source)
                self.assertEqual(record["status"], "ready")
                self.assertFalse(source.exists())
                folder = Path(record["folder"])
                result = record["predictions"]
                draft = Path(result["draft"])
                self.assertTrue(draft.is_relative_to(folder))
                self.assertIn("/Episode35/#scene-6", draft.read_text())
                self.assertIn(draft.as_uri(), Path(record["check"]["report"]).read_text())
                self.assertIn(draft.as_uri(), (folder / "index.html").read_text())
                saved = json.loads(Path(result["evidence"]).read_text())
                self.assertEqual(saved["status"], "draft")
                self.assertEqual(saved["window"], "next_episode_same_season")
                self.assertTrue((folder / "Approve market questions.command").is_file())
                *_, shown = intake.market_approval_target(folder)
                approval = intake.approve_market_questions(folder, [1], shown[:2])
                self.assertEqual(json.loads(approval.read_text())["question_numbers"], [1])
                self.assertIn(approval.as_uri(), (folder / "index.html").read_text())
                setup, = folder.glob("market-setup/*/setup.json")
                handoff = json.loads(setup.read_text())
                approved, = json.loads(approval.read_text())["markets"]
                self.assertEqual(handoff["markets"][0]["question"], approved["question"])
                self.assertEqual(handoff["markets"][0]["rules"], {key: approved[key] for key in ("yes", "no", "void")})
                self.assertEqual(handoff["review"]["status"], "pending")
                self.assertIn(setup.as_uri(), (folder / "index.html").read_text())
                self.assertTrue((folder / "Review market setup.command").is_file())
                incoming = intake.inbox / "Episode 36 Narration.html"
                incoming.write_bytes(html(36))
                with self.assertRaisesRegex(ValueError, "already in Inbox"):
                    intake.approve_market_questions(folder, [1], shown[:2])
                incoming.unlink()
                packet = sol.call_args.args[0]
                self.assertEqual(packet["episode"], "35")
                self.assertEqual(set(packet["episode_scenes"]), {f"E{n}" for n in range(1, 7)})
                stats.assert_called_once_with(intake.site, 5, None, "35")
                draft.write_text(draft.read_text() + "Editor note.\n")
                intake.recheck_draft(folder, "predictions")
                sol.assert_called_once()
                self.assertIn("Editor note.", draft.read_text())
