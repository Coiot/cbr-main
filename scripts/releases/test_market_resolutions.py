import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock, patch

from intake import Intake
import market_resolutions as checks
from test_intake import html


def market(question, yes="The event occurs.", no="The event does not occur."):
    return {"question": question, "yes": yes, "no": no, "void": "The evidence is insufficient."}


def evidence(number, outcome, quote):
    return {"id": number, "outcome": outcome, "reason": quote,
            "evidence": [{"id": "E6", "quote": quote}]}


class MarketResolutionTests(unittest.TestCase):
    def test_only_approvals_before_the_frozen_arrival_are_eligible(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp) / "s5-ep34"
            incoming = Path(tmp) / "s5-ep35"
            alternative = {**market("Did Tang capture Shuri?"), "rationale": "Tang approached Shuri.",
                           "evidence": [{"kind": "episode_scene", "scene": 6}]}
            original = {**market("Did Tang have more cities at the endpoint?", "Tang's city count was higher."),
                        "settlement_basis": "endpoint_stats", "scene_alternative": alternative}
            with patch.object(checks.time, "time_ns", return_value=1_000_000_000):
                eligible = checks.save_approval(directory, 5, "34", (Path(tmp)/"predictions.json", "v1",
                                                                      [original]), [1])
            self.assertEqual(checks.resolution_cutoff(incoming, 2), 2)
            with patch.object(checks.time, "time_ns", return_value=3_000_000_000):
                checks.save_approval(directory, 5, "34", (Path(tmp)/"predictions.json", "v2",
                    [{**alternative, "question": "Was there a later change?"}]), [1])
            active, _, questions = checks.load_questions(directory, 5, "34", cutoff=checks.resolution_cutoff(incoming, 9))
            self.assertEqual(active, eligible)
            self.assertEqual(questions[0]["question"], alternative["question"])
            self.assertEqual(questions[0]["yes"], alternative["yes"])

    def test_previous_episode_does_not_skip_an_intervening_release(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for name in ("s5-ep39", "s5-ep40", "s5-ep41", "s6-ep1"):
                (root / "Releases" / name).mkdir(parents=True)
            albums = root / "src/albums/s5"
            albums.mkdir(parents=True)
            (albums / "Episode41.5.md").touch()
            self.assertEqual(checks.previous_episode(root, root / "Releases", 5, "42"), "41.5")
            self.assertIsNone(checks.previous_episode(root, root / "Releases", 5, "43"))
            self.assertIsNone(checks.previous_episode(root, root / "Releases", 6, "1"))

    def test_marks_yes_no_and_void_with_bounded_evidence(self):
        markets = [market("Did Tang capture Shuri?"), market("Did Tang retain Busan?"),
                   market("Did Pakistan have zero cities at the published endpoint?"),
                   market("Was there a domination victory?")]
        current = {"E6": {"scene": 6, "title": "News", "url": "episode/#scene-6",
                          "narration": "Tang captured Shuri. Tang lost Busan."}}
        client = Mock()
        client.structured.return_value = {"resolutions": [
            evidence(1, "Yes", "Tang captured Shuri."),
            evidence(2, "No", "Tang lost Busan."),
            evidence(4, "Yes", "Invented victory notification."),
        ]}
        result = checks.resolve_draft(markets, current, {}, "42", client, {})
        self.assertEqual([r["outcome"] for r in result], ["Yes", "No", "Void", "Void"])
        self.assertEqual(result[0]["evidence"][0]["scene"], 6)
        self.assertIn("endpoint statistics", result[2]["reason"])
        self.assertEqual([q["id"] for q in client.structured.call_args.args[0]["questions"]], [1, 2, 4])

    def test_resolves_saved_questions_on_intake_and_reuses_draft(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            intake = Intake({"site_root": str(base / "site"), "narration_dir": str(base / "Narration"),
                             "node": "node", "notifications": False, "open_release_in_finder": False,
                             "cdn_config": str(base / "missing.json")})
            prior = intake.root / "Releases/s5-ep34"
            saved = prior / "predictions/version/predictions.json"
            saved.parent.mkdir(parents=True)
            approved = {**market("Did Tang capture Shuri?"), "rationale": "Tang approached Shuri.",
                        "evidence": [{"kind": "episode_scene", "scene": 6}]}
            saved.write_text(json.dumps({"status": "draft", "season": 5, "episode": "34",
                                         "window": "next_episode_same_season", "markdown_sha256": "prior",
                                         "markets": [market("Was Suzhou captured instead?")]}))
            checks.save_approval(prior, 5, "34", (saved, "older-version", [approved]), [1])
            (prior / "release.json").write_text(json.dumps({"predictions": {
                "status": "draft", "evidence": str(saved), "markdown_sha256": "prior"}}))
            intake.inbox.mkdir(parents=True)
            (intake.site / "src/albums/s5").mkdir(parents=True)
            source = intake.inbox / "Episode 35 Narration.html"
            source.write_bytes(html().replace(b"<b>Bold</b>", b"<b>Tang captured Shuri.</b>"))
            prediction = {"status": "skipped"}
            with (patch.object(Intake, "build_supporters", return_value=b"<svg/>"),
                  patch("intake.ranking_briefs.review", return_value=prediction),
                  patch("intake.prediction_drafts.review", return_value=prediction),
                  patch.object(checks.sources, "published_statistics", return_value={}),
                  patch.object(checks, "settings", return_value=("test-key", "default", "project", "")),
                  patch.object(checks.Client, "structured", return_value={"resolutions": [
                      evidence(1, "Yes", "Tang captured Shuri.")],
                  }) as sol, intake.locked()):
                record = intake.process(source)
                self.assertEqual(record["status"], "ready")
                result = record["market_resolution"]
                self.assertTrue(result["approved"])
                self.assertEqual(sol.call_args.args[0]["questions"][0]["question"], approved["question"])
                folder = Path(record["folder"])
                draft = Path(result["draft"])
                self.assertTrue(draft.is_relative_to(folder))
                self.assertIn("/Episode35/#scene-6", draft.read_text())
                self.assertIn(draft.as_uri(), Path(record["check"]["report"]).read_text())
                self.assertIn(draft.as_uri(), (folder / "index.html").read_text())
                draft.write_text(draft.read_text() + "Editor note.\n")
                intake.recheck_draft(folder, "market_resolution")
                self.assertIn("Editor note.", draft.read_text())
                sol.assert_called_once()
