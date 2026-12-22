from contextlib import redirect_stdout
from io import StringIO
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock, patch

import market_replay as replay


def observation(owner, civ, turn, cities=15, **values):
    return {"owner": owner, "civilization": civ, "turn": turn, "map_release": "sample",
            "values": {"cities": cities, **values}}


def scene(number, text):
    return {"scene": number, "title": "A frontier", "narration": text, "url": f"#scene-{number}"}


class MarketReplayTests(unittest.TestCase):
    def test_replay_freezes_provisional_questions_before_opening_the_next_album(self):
        with tempfile.TemporaryDirectory() as tmp:
            site = Path(tmp)
            albums = site / "src/albums/s5"
            albums.mkdir(parents=True)
            text = {40: "Vale besieges Port.", 41: "Vale captures Port. Cedar besieges Bay.",
                    42: "Cedar retreats from Bay."}
            questions = {40: "Will Vale capture Port?", 41: "Will Cedar capture Bay?"}
            calls = []

            def publish(n):
                (albums / f"Episode{n}.md").write_text(
                    f"---\nedition: S5\ntitle: Coast\nscenes:\n- narration: {text[n]}\n---\n")

            def answer(packet, *, name, **kwargs):
                n = int(packet["episode"])
                calls.append((name, n))
                self.assertEqual(packet["episode_scenes"]["E1"]["narration"], text[n])
                citation = [{"id": "E1", "quote": text[n]}]
                if name == "prediction_drafts":
                    self.assertEqual(packet["preceding_questions"], [] if n == 40 else [questions[40]])
                    # A future album isn't even present on disk when its question is requested.
                    publish(n + 1)
                    return {"headline": "Siege", "preview": [], "markets": [{
                        "question": questions[n], "topic": "City battles", "subjects": ["Port" if n == 40 else "Bay"],
                        "rationale": "The siege is ongoing.", "yes": "The city falls.",
                        "no": "The besiegers retreat.", "void": "The outcome is unclear.",
                        "settlement_basis": "scene_event", "scene_alternative": None, "evidence": citation,
                    }]}
                self.assertEqual(packet["questions"][0]["question"], questions[n - 1])
                return {"resolutions": [{"id": 1, "outcome": "Yes" if n == 41 else "No",
                                         "reason": text[n], "evidence": citation}]}

            publish(40)
            client = Mock()
            client.return_value.structured.side_effect = answer
            stub = ("offline", "", "", "")
            with (patch.object(replay.prediction_drafts, "settings", return_value=stub),
                  patch.object(replay.market_resolutions, "settings", return_value=stub),
                  patch.object(replay.prediction_drafts, "Client", client),
                  patch.object(replay.market_resolutions, "Client", client),
                  patch.object(replay.sources, "published_statistics", return_value={}),
                  redirect_stdout(StringIO())):
                root, rounds = replay.replay(site, 40, 42)
            self.assertEqual(calls, [("prediction_drafts", 40), ("market_resolution_check", 41),
                                     ("prediction_drafts", 41), ("market_resolution_check", 42)])
            self.assertEqual([r["results"][0]["outcome"] for r in rounds], ["Yes", "No"])
            self.assertFalse((root.parent / "schedule.json").exists())
            self.assertFalse(list(root.rglob("approvals")))

    def test_contests_prefer_close_margins_and_diverse_eligible_subjects(self):
        stats = {
            1: observation(1, "The Vale", 100, science=100),
            2: observation(2, "Bay", 100, science=101),
            3: observation(3, "Hill", 100, cities=60, science=99),
            4: observation(4, "Cape", 100, cities=64),
            5: observation(5, "Babylon", 100, cities=61),
            6: observation(6, "Minnow", 100, cities=1, science=100.1),
            7: observation(7, "Unseen", 100, cities=65),
        }
        scenes = {"E1": scene(1, "Babylon, Minnow, Vale, Bay and Cape."),
                  "E2": scene(2, "Vale attacks Hill.")}
        picks = replay.contests(stats, scenes, 2)
        self.assertEqual([(q["metric"], q["subjects"]) for q in picks],
                         [("science", ["Vale", "Bay"]), ("cities", ["Hill", "Cape"])])
        self.assertEqual(picks[0]["evidence"][0]["scene"], 2)
        self.assertEqual(picks[0]["openingTurn"], 100)
        self.assertEqual(replay.contests(stats, scenes, 1), picks[:1])
        self.assertEqual(replay.contests(stats, scenes, 0), [])

    def test_settlement_tie_is_no_and_missing_stale_or_mismatched_data_is_void(self):
        opening = {1: observation(1, "Vale", 100, 14), 2: observation(2, "Bay", 100, 15)}
        question, = replay.contests(opening, {"E1": scene(1, "Vale and Bay.")}, 1)
        a, b = observation(1, "Vale", 110, 16), observation(2, "Bay", 110, 15)
        for label, rows, expected in [
            ("overtake", [a, b], "Yes"),
            ("tie", [a, {**b, "values": a["values"]}], "No"),
            ("missing owner", [a], "Void"),
            ("missing value", [a, {**b, "values": {}}], "Void"),
            ("reused opening snapshot", list(opening.values()), "Void"),
            ("different turns", [a, {**b, "turn": 111}], "Void"),
            ("different release", [a, {**b, "map_release": "other"}], "Void"),
            ("different civilization", [a, {**b, "civilization": "Cape"}], "Void"),
        ]:
            with self.subTest(label):
                result = replay.settle_contest(question, 5, {r["owner"]: r for r in rows})
                self.assertEqual(result["id"], 5)
                self.assertEqual(result["outcome"], expected)

    def test_turn_log_is_bounded_and_does_not_regrade_same_turn_captures(self):
        def message(turn, text):
            return {"turn": turn, "kind": "message", "text": text}
        market = {"question": "Will Pakistan make the first city capture?", "subjects": ["Pakistan", "NSW"]}
        week = {"episode": 40, "target": 41, "endpoint": {"turn": 914}, "markets": [market],
                "results": [{"id": 1, "outcome": "Yes"}]}
        timeline = {"release": {
            "bookmarks": [{"episode": "40", "turn": 900}, {"episode": "41", "turn": 914}],
            "lastTurn": 1328,
            "events": [message(900, "Before (Muhammad Ali Jinnah) was captured by New South Wales!!!"),
                       message(901, "Lumar (Devaraja Muhammad Ali Jinnah) was captured by New South Wales!!!"),
                       message(901, "Lumar (Shahanshah John Macarthur) was captured by Pakistan!!!"),
                       message(902, "Other (Taizong) was captured by Pakistan!!!"),
                       message(915, "After (John Macarthur) was captured by Pakistan!!!")]}}
        replay.attach_log([week], timeline)
        result = week["results"][0]
        self.assertNotIn("turnLog", market)
        self.assertEqual(result["outcome"], "Yes")
        self.assertEqual(result["turnLog"], {"first": 901, "last": 914, "events": [
            {"turn": 901, "label": "New South Wales captured Lumar from Pakistan."},
            {"turn": 901, "label": "Pakistan captured Lumar from New South Wales."}]})
        timeline["release"]["lastTurn"] = 913
        with self.assertRaises(ValueError):
            replay.attach_log([week], timeline)

    def test_frozen_rounds_match_their_rules_and_published_evidence(self):
        base = Path(__file__).resolve().parent
        archive = json.loads((base / "season5-markets.json").read_text())
        self.assertEqual(archive["season"], 5)
        self.assertEqual([(r["episode"], r["target"]) for r in archive["rounds"]],
                         [(38, 39), (39, 40), (40, 41), (41, 42)])
        albums = {}
        for n in range(38, 43):
            source = base.parents[1] / f"src/albums/s5/Episode{n}.md"
            url = f"{replay.sources.SITE_URL}/albums/s5/Episode{n}/"
            albums[n] = replay.prediction_drafts.episode_scenes(replay.album_data(source.read_text()), url, str(n))
        for week in archive["rounds"]:
            self.assertLessEqual(len(week["markets"]), 6)
            self.assertEqual(len(week["markets"]), len(week["results"]))
            results = {row["id"]: row for row in week["results"]}
            for i, market in enumerate(week["markets"], 1):
                with self.subTest(week=week["target"], question=i):
                    result = results[i]
                    for field in ("question", "yes", "no", "void"):
                        self.assertEqual(market[field], result[field])
                    self.assertIn(result["outcome"], ("Yes", "No", "Void"))
                    if result["outcome"] != "Void":
                        self.assertTrue(result["evidence"])
                    for item, episode in ((market, week["episode"]), (result, week["target"])):
                        for ref in item["evidence"]:
                            if ref["kind"] == "episode_scene":
                                cited = albums[episode][f'E{ref["scene"]}']
                                self.assertEqual(ref["url"], cited["url"])
                                self.assertIn(ref["quote"], cited["narration"])
                            else:
                                self.assertEqual(ref["kind"], "map_statistics")
                                turn = week["endpoint"]["turn"]
                                if item is result:
                                    self.assertEqual(ref["turn"], turn)
                                else:
                                    self.assertLess(ref["turn"], turn)
                    if not market.get("experiment"):
                        log = result["turnLog"]
                        self.assertEqual(log["last"], week["endpoint"]["turn"])
                        self.assertTrue(all(log["first"] <= e["turn"] <= log["last"] for e in log["events"]))
                    if market.get("experiment"):
                        closing = {e["owner"]: e for e in result["evidence"] if e["kind"] == "map_statistics"}
                        self.assertEqual(replay.settle_contest(market, i, closing)["outcome"], result["outcome"])
