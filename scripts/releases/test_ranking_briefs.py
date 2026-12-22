from pathlib import Path
import json
import tempfile
import unittest
from unittest.mock import patch

from intake import Intake
import ranking_briefs as briefs
from test_intake import html
from terminology import ReviewUnavailable


def catalog_row(slug, **fields):
    return {"path": f"/albums/pr/{slug}/", "date": "2026-01-01", **fields}


def model_brief(citation=None):
    return {"civilization": "Tang", "prior_id": "P2", "change": "Tang captured Shuri.",
            "question": "Can Tang hold Shuri next episode?",
            "evidence": [citation or {"id": "E6", "quote": "Tang captured Shuri."}]}


def ranking_album(slug):
    return {"path": f"/albums/pr/{slug}/", "scenes": [
        {"scene_title": "The Graveyard P1", "narration": "Earlier eliminations."},
        {"scene_title": "Tang", "narration": "Tang was holding its border."},
    ]}


class RankingBriefTests(unittest.TestCase):
    def test_published_predecessor_uses_numeric_episode_and_skips_other_releases(self):
        archive = {"albums": [catalog_row(slug) for slug in
                              ("s5pr9", "s5pr10", "s5pr10.5", "s5pr11", "s6pr10.9")]}
        archive["albums"] += [{"path": "/albums/pr/s5pr10.8/", "date": "2099-01-01"},
                              catalog_row("s5pr10.9", exclude=True)]
        with patch.object(briefs, "public_json", side_effect=[archive, ranking_album("s5pr10.5")]) as fetch:
            baseline = briefs.published_ranking(5, "11")
        self.assertEqual(baseline["episode"], "10.5")
        self.assertEqual(fetch.call_args.args[0], briefs.SITE_URL + "/data/albums/pr/s5pr10.5.json")
        self.assertEqual(set(baseline["entries"]), {"P2"})
        self.assertEqual(baseline["entries"]["P2"]["rank"], 1)
        self.assertTrue(baseline["entries"]["P2"]["url"].endswith("/s5pr10.5/#scene-2"))

    def test_ranker_evidence_must_be_a_real_quote_or_a_current_stat(self):
        baseline = {"P2": {"title": "Tang", "rank": 1, "scene": 2, "url": "prior"}}
        episode = {"E6": {"title": "Capture", "scene": 6, "url": "episode",
                           "narration": "Tang captured Shuri."}}
        stats = {"T100-48": {"period": "episode", "values": {"cities": 10}, "turn": 100},
                 "T90-48": {"period": "baseline", "values": {"cities": 8}, "turn": 90}}
        rows = {"briefs": [model_brief({"id": "E6", "quote": "Invented quote"}), model_brief(),
                           model_brief({"id": "E999", "quote": "Tang captured Shuri."})]}
        valid, rejected = briefs.validated_briefs(rows, baseline, episode, stats)
        self.assertEqual(rejected, [1, 3])
        self.assertEqual(valid[0]["evidence"][0]["quote"], "Tang captured Shuri.")
        with self.assertRaises(ReviewUnavailable):
            briefs.validated_briefs({"briefs": [model_brief({"id": "T90-48", "quote": None})]},
                                    baseline, episode, stats)
        with self.assertRaises(ValueError):
            briefs.validate_brief({**model_brief(), "change": "Tang finished ninth."},
                                  baseline, episode, stats)
        stat_brief = briefs.validate_brief(model_brief({"id": "T100-48", "quote": None}),
                                           baseline, episode, stats)
        self.assertEqual(stat_brief["evidence"][0]["values"], {"cities": 10})

    def test_map_observations_preserve_observed_zero_and_verify_turn_identity(self):
        with tempfile.TemporaryDirectory() as tmp:
            site = Path(tmp)
            (site / "src/shared").mkdir(parents=True)
            (site / "src/shared/publicConfig.json").write_text(json.dumps({
                "SUPABASE_URL": "https://example.test", "SUPABASE_ANON_KEY": "public-test-key",
            }))
            identity = {"id": "release", "history": "timeline"}
            manifest = {"active": {**identity, "bookmarks": [
                {"episode": "34", "turn": 90}, {"episode": "35", "turn": 100},
                {"episode": "36", "turn": 101},
            ]}}
            current = {**identity, "turn": 100, "rows": [{"owner": 48, "values": {
                "cities": 0, "military": None,
            }}]}
            prior = {**identity, "turn": 90, "rows": [{"owner": 48, "values": {"cities": 8}}]}
            roster = {"id": "release", "release": {"history": "timeline", "civilizations": [
                {"ownerId": 48, "name": "Tang"},
            ]}}
            with patch.object(briefs, "public_json", side_effect=[manifest, current, prior, roster]) as fetch:
                stats = briefs.published_statistics(site, 5, "34", "35")
                self.assertEqual(stats["T100-48"]["values"], {"cities": 0})
                self.assertEqual(stats["T90-48"]["period"], "baseline")
                self.assertEqual(stats["T100-48"]["url"], briefs.SITE_URL + "/community-tile-map/?turn=100")
                self.assertEqual(briefs.published_statistics(site, 6, "34", "35"), {})
                self.assertEqual(fetch.call_count, 4)
            roster["release"]["bookmarks"] = manifest["active"]["bookmarks"]
            with patch.object(briefs, "public_json", return_value=current) as fetch:
                pinned = briefs.published_statistics(site, 5, None, "35", timeline=roster)
                self.assertEqual(pinned["T100-48"], stats["T100-48"])
                self.assertEqual(fetch.call_count, 1)
                self.assertEqual(fetch.call_args.args[1], {"action": "statistics", "id": "release", "turn": 100})
            with patch.object(briefs, "public_json", side_effect=[manifest, {**current, "turn": 101}]):
                with self.assertRaises(ReviewUnavailable):
                    briefs.published_statistics(site, 5, "34", "35")

    def test_inbox_writes_private_draft_reuses_it_and_preserves_intake_on_failure(self):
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
            prior = {"episode": "34", "url": briefs.SITE_URL + "/albums/pr/s5pr34/",
                     "entries": {"P2": {"title": "Tang", "rank": 1, "scene": 2,
                                        "url": briefs.SITE_URL + "/albums/pr/s5pr34/#scene-2",
                                        "narration": "Tang held its border."}}}
            with (patch.object(Intake, "build_supporters", return_value=b"<svg/>"),
                  patch.object(briefs, "settings", return_value=("test-key", "astra", "test-project", "")),
                  patch.object(briefs, "published_ranking", return_value=prior),
                  patch.object(briefs.Client, "structured", return_value={"briefs": [model_brief()]}) as sol):
                with intake.locked():
                    outcome = intake.process(source)
                    self.assertEqual(outcome["status"], "ready")
                    self.assertFalse(source.exists())
                    self.assertTrue(Path(outcome["archive"]).is_file())
                    summary = outcome["power_rankings"]
                    self.assertEqual(summary["status"], "draft")
                    self.assertEqual(summary["model"], briefs.MODEL)
                    self.assertEqual(summary["baseline_episode"], "34")
                    draft = Path(summary["draft"])
                    evidence = Path(summary["evidence"])
                    folder = Path(outcome["folder"])
                    self.assertTrue(draft.is_relative_to(folder))
                    self.assertTrue(evidence.is_relative_to(folder))
                    self.assertIn("/albums/s5/Episode35/#scene-6", draft.read_text())
                    self.assertIn("/albums/pr/s5pr34/#scene-2", draft.read_text())
                    self.assertEqual(json.loads(evidence.read_text())["status"], "draft")
                    self.assertIn(draft.as_uri(), (folder / "index.html").read_text())
                    self.assertIn(evidence.as_uri(), Path(outcome["check"]["report"]).read_text())
                    original = Path(outcome["markdown"]).read_bytes()
                    draft.write_text(draft.read_text() + "Ranker edit.\n")
                    intake.recheck_power_rankings(folder)
                    sol.assert_called_once()
                    self.assertIn("Ranker edit.", draft.read_text())
                    self.assertEqual(Path(outcome["markdown"]).read_bytes(), original)

                    candidate = Path(outcome["markdown"])
                    candidate.write_bytes(original + b"\n")
                    check = intake.check_release(folder)
                    self.assertTrue(any("older candidate" in w for w in check["warnings"]))
                    self.assertNotIn(draft.as_uri(), Path(check["report"]).read_text())
                    self.assertNotIn(evidence.as_uri(), (folder / "index.html").read_text())

                    next_source = intake.inbox / "Episode 36 Narration.html"
                    next_source.write_bytes(html(36))
                    sol.side_effect = ReviewUnavailable("OpenAI request timed out.")
                    failed = intake.process(next_source)
                    self.assertEqual(failed["status"], "ready")
                    self.assertEqual(failed["power_rankings"]["status"], "incomplete")
                    self.assertTrue(Path(failed["archive"]).is_file())
                    self.assertIn("OpenAI request timed out.", failed["check"]["warnings"])
                    self.assertFalse(list(Path(failed["folder"]).glob("power-rankings/*/briefs.json")))
            usage = [json.loads(p.read_text()) for p in
                     (intake.automation / "power-ranking-usage").glob("*.json")]
            self.assertEqual(sum(row["status"] == "draft" for row in usage), 2)
            self.assertEqual(sum(row["cache_hit"] for row in usage), 1)
            self.assertNotIn("test-key", json.dumps(usage))

    def test_ranking_uploads_skip_sol_and_unpublished_baselines_wait(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            intake = Intake({"site_root": str(base / "site"), "narration_dir": str(base / "narration"),
                             "notifications": False, "open_release_in_finder": False})
            intake.inbox.mkdir(parents=True)
            source = intake.inbox / "PR 1.html"
            source.write_bytes(html(1, ranking=True))
            with patch.object(briefs, "review") as review, intake.locked():
                rankings = intake.process(source)
            review.assert_not_called()
            self.assertNotIn("power_rankings", rankings)
            with (patch.object(briefs, "settings", return_value=("test-key", "astra", "", "")),
                  patch.object(briefs, "public_json", return_value={"albums": []}),
                  patch.object(briefs.Client, "structured") as sol):
                result = briefs.review("", intake.site, intake.automation, base / "release", 6, "1")
            self.assertEqual(result["status"], "waiting")
            self.assertFalse((base / "release").exists())
            sol.assert_not_called()
