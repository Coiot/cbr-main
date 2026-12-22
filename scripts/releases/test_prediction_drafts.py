import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from intake import Intake
import market_resolutions
import market_selection
import market_setup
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
    def test_rejects_unsupported_names_and_preserves_unicode_city_names(self):
        quote = "The Aurès are besieging Ka’tuuli."
        scenes = {"E6": {"scene": 6, "title": "Siege", "url": "episode/#scene-6", "narration": quote}}
        result = prediction()
        question = {**result["markets"][0], "topic": "City battles",
                    "subjects": ["Ka'tuuli", "Aurès"], "question": "Can the Aurès take Ka’tuuli?",
                    "evidence": [{"id": "E6", "quote": quote}]}
        result["preview"] = []
        result["markets"] = [question,
                             {**question, "subjects": ["Ka"], "question": "Will Ka fall?"},
                             {**question, "subjects": ["Aurès"], "question": "Will a city fall?"},
                             {**question, "subjects": [], "question": "Will Ka’tuuli be captured?"}]
        report = drafts.validated_draft(result, scenes, {}, "3")
        self.assertEqual(report["rejected"], 3)
        self.assertEqual(report["markets"][0]["subjects"], question["subjects"])

    def test_season_six_uses_only_current_scenes_and_prior_approved_wording(self):
        markdown = """---
edition: S6
title: The siege continues
scenes:
- narration: Episode 4 confirms the winner.
- narration: The settlers from Vale have reached the delta.
- narration: Negotiations between Vale and Cedar continue.
- narration: Supporter names
  supporter_credits: {edition: s6}
- narration: Ironford is laying siege to Gullport.
- narration: Gullport has received reinforcements.
- narration: Cedar is laying siege to Torch Bay.
---"""
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            releases = base / "Releases"
            prior = "Will Vale found a city in the delta in the next episode?"
            for season, episode, wording in [(6, "2", prior), (6, "4", "Later"), (5, "2", "Other season")]:
                folder = releases / f"s{season}-ep{episode}"
                url = f"https://civbattleroyale.tv/albums/s{season}/Episode{episode}/#scene-1"
                row = {**prediction()["markets"][0], "question": wording,
                       "evidence": [{"kind": "episode_scene", "scene": 1, "url": url}]}
                market_resolutions.save_approval(folder, season, episode, (folder / "old.json", "hash", [row]), [1])
            candidate = releases / "s6-ep3"
            candidate.mkdir()

            def proposal(topic, subjects, question, *scenes):
                citations = [{"id": f"E{n}", "quote": album["scenes"][n - 1]["narration"]} for n in scenes]
                return {"topic": topic, "subjects": subjects, "question": question, "evidence": citations,
                        "settlement_basis": "scene_event", "scene_alternative": None,
                        "rationale": "The outcome is uncertain.", "yes": "The event is confirmed.",
                        "no": "The opposite is confirmed.", "void": "The event is unconfirmed."}

            album = drafts.album_data(markdown)
            response = {"headline": "Contested coasts", "preview": [], "markets": [
                proposal("City battles", ["Torch Bay", "Cedar"], "Will Cedar take Torch Bay?", 7),
                proposal("City battles", ["Gullport"], "Will Gullport fall?", 5),
                proposal("Expansion", ["Vale"], "Can Vale found a city in the delta?", 2),
                proposal("City battles", ["Gullport", "Ironford"], "Will Ironford take Gullport?", 5, 6),
                proposal("Diplomacy", ["Vale", "Cedar"], "Will Vale and Cedar sign a truce?", 3),
                proposal("Science", ["Atlantis"], "Will Atlantis discover navigation?", 3),
            ]}
            with (patch.object(drafts, "settings", return_value=("test", "", "", "")),
                  patch.object(drafts.sources, "public_json", side_effect=AssertionError),
                  patch.object(drafts.Client, "structured", return_value=response) as request):
                summary = drafts.review(markdown, base, base / "Automation", candidate, 6, "3", {})
                folder = candidate / "notifications"
                folder.mkdir()
                (folder / "window.json").write_text('{"season":6,"episode":"3","first_turn":31,"last_turn":54}')
                (folder / "notifications_cityCaptured.csv").write_text(
                    "Turn,City,Defender,Aggressor,X,Y\n30,Gullport,X,Y,1,2\n54,Torch Bay,LocalOnly,Y,3,4\n")
                updated = drafts.review(markdown, base, base / "Automation", candidate, 6, "3", {})
            request.assert_called_once()
            packet = request.call_args.args[0]
            self.assertEqual(packet["preceding_questions"], [prior])
            self.assertEqual(packet["episode_end_statistics"], {})
            self.assertEqual(set(packet["episode_scenes"]), {"E2", "E3", "E5", "E6", "E7"})
            self.assertEqual(packet["scene_signals"]["E5"], ["City battles"])
            self.assertEqual(summary["status"], "draft")
            self.assertEqual(summary["rejected"], 1)
            report = json.loads(Path(summary["evidence"]).read_text())
            self.assertEqual(report["repeated"], 2)
            self.assertEqual([m["question"] for m in report["markets"]],
                             [response["markets"][i]["question"] for i in (3, 4, 0)])
            self.assertNotEqual(summary["evidence"], updated["evidence"])
            ordered = json.loads(Path(updated["evidence"]).read_text())
            self.assertEqual(ordered["markets"][0], {**report["markets"][2], "local_match": "City capture"})
            self.assertNotIn("LocalOnly", json.dumps(ordered))
            self.assertNotIn("LocalOnly", json.dumps(packet))
            self.assertIn("**City battles** · Gullport · Ironford", Path(summary["draft"]).read_text())
            self.assertIsNone(market_setup.prepare(candidate))
            saved = Path(summary["evidence"]), "hash", report["markets"]
            approval = market_resolutions.save_approval(candidate, 6, "3", saved, [2, 1])
            self.assertEqual([m["topic"] for m in json.loads(approval.read_text())["markets"]],
                             ["Diplomacy", "City battles"])
            _, setup = market_setup.prepare(candidate)
            self.assertEqual(setup["review"]["status"], "pending")
            self.assertEqual([m["question_number"] for m in setup["markets"]], [2, 1])
            self.assertTrue(setup["markets"][1]["evidence"][0]["url"].endswith("/s6/Episode3/#scene-5"))

    def test_notification_matches_require_both_names_and_an_explicit_bounded_window(self):
        with tempfile.TemporaryDirectory() as tmp:
            release = Path(tmp) / "s6-ep2"
            folder = release / "notifications"
            folder.mkdir(parents=True)
            window = folder / "window.json"
            wars = folder / "notifications_wars.csv"
            wars.write_text("Turn,Aggressor,Defender\n31,Vale,Cedar\n55,A,B\nbad,C,D\n42,,B\n")
            (folder / "notifications_peace.csv").symlink_to(wars)
            (folder / "notifications_cityCaptured.csv").write_text("Turn,City\n32,Gullport\n")
            valid = {"season": 6, "episode": "2", "first_turn": 31, "last_turn": 54}

            def read():
                return market_selection.local_notifications(release, 6, "2")

            self.assertFalse(read())
            for change in [{"episode": "3"}, {"season": 5}, {"first_turn": True}, {"last_turn": 30}]:
                window.write_text(json.dumps({**valid, **change}))
                self.assertFalse(read())
            window.write_text(json.dumps(valid))
            self.assertEqual(read(), {"wars": {frozenset(("vale", "cedar"))}})
            options = [{"topic": "Diplomacy", "subjects": [name, "Vale"], "question": name, "evidence": []}
                       for name in ("Gullport", "Cedar")]
            first, second = market_selection.prioritize_local(options, read())
            self.assertEqual(first["local_match"], "Diplomacy")
            self.assertEqual(second, options[0])
            wars.rename(folder / "old.csv")
            wars.symlink_to(folder / "old.csv")
            self.assertFalse(read())
            window.rename(folder / "old.json")
            window.symlink_to(folder / "old.json")
            self.assertFalse(read())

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
