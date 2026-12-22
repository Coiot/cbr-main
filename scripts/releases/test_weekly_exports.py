import json
from pathlib import Path
import tempfile
import unittest

from weekly_exports import load_exports


class WeeklyExportTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.directory = Path(tmp.name) / "s6-ep2"
        self.folder = self.directory / "notifications"
        self.folder.mkdir(parents=True)
        self.bounds = {"season": 6, "episode": "2", "first_turn": 31, "last_turn": 35}
        self.write_window()
        # Both source files span the episode boundaries. Timeline IDs belong
        # to the two independent exporters and need not match one another.
        self.observation = {"Game": 1, "Timeline": 2, "Source timeline": 1, "Player ID": 0,
                            "Civilization": "The Vale", "Civilization type": "CIVILIZATION_VALE",
                            "Status": "Alive", "Score": 212.0, "Cities": 4.0, "Science per turn": 18.5,
                            "Production per turn": 0, "Military might": None, "Leader": "Private name"}
        self.capture = {"game": 4, "timeline": 7, "branch": 6, "category": "city_conquered",
                        "origin": "world", "actor": 0, "target": 1, "city": "Côte", "x": 3, "y": 0,
                        "civ_name": "The Vale", "civ_type": "CIVILIZATION_VALE", "target_name": "Pine",
                        "body": "Private text"}
        self.history = [{**self.observation, "Turn": 30},
                        {**self.observation, "Turn": 35, "Source timeline": 2},
                        {**self.observation, "Turn": 35, "Player ID": 1, "Civilization": "Pine",
                         "Civilization type": "CIVILIZATION_PINE", "Status": "Eliminated"},
                        {**self.observation, "Turn": 36, "Score": 999}]
        self.events = [{**self.capture, "seq": k, "turn": n} for k, n in enumerate((30, 31, 35, 36), 1)]

    def write_window(self, **changes):
        (self.folder / "window.json").write_text(json.dumps({**self.bounds, **changes}))

    def load(self, events=None, history=None):
        for file, records in (("events.jsonl", self.events if events is None else events),
                              ("history.jsonl", self.history if history is None else history)):
            (self.folder / file).write_text("".join(json.dumps(r) + "\n" for r in records))
        return load_exports(self.directory, 6, "2")

    def test_import_bounds_and_private_fields(self):
        window = self.load()
        self.assertEqual((window["start"], window["end"]), (30, 35))
        self.assertTrue(window["complete"])
        self.assertEqual(window["stats"], [{"owner": 0, "civilization": "The Vale", "turn": 35,
                                           "values": {"cities": 4, "science": 18.5, "production": 0,
                                                      "score": 212}}])
        self.assertEqual(window["captures"], [{"turn": t, "site": "3,0", "city": "Côte",
                                              "winner": 0, "loser": 1} for t in (31, 35)])
        self.assertNotIn("Private", json.dumps(window))
        self.assertEqual(window, self.load(events=self.events[:-1], history=self.history[:-1]))
        self.assertNotEqual(window["identity"], self.load(
            events=[{**e, "timeline": 8} for e in self.events])["identity"])

    def test_only_world_conquests_and_missing_endpoint_is_independent(self):
        extra = [{"category": "city_transferred"}, {"origin": "sidebar"}, {"origin": "editor"}]
        events = [self.events[1]] + [{**self.events[2], **detail, "seq": i}
                                    for i, detail in enumerate(extra, 3)]
        window = self.load(events, history=[self.history[0]])
        self.assertEqual(window["stats"], [])
        self.assertTrue(window["complete"])
        self.assertEqual([c["turn"] for c in window["captures"]], [31])

    def test_rebuilt_site_uses_first_founding_and_event_only_winner_must_match(self):
        events = [{**self.capture, "seq": n, "turn": n + 30, "category": category}
                  for n, category in enumerate(("city_conquered", "city_founded", "city_founded",
                                                "city_conquered"), 1)]
        for row in events:
            row.update(actor=2, civ_name="Pond", civ_type="CIVILIZATION_POND")
        history = [{**row, "Culture per turn": 7} for row in self.history]
        window = self.load(events, history)
        self.assertEqual(window["roster"], {"0": "The Vale", "1": "Pine", "2": "Pond"})
        self.assertEqual(window["stats"][0]["values"]["culture"], 7)
        self.assertEqual(window["retired"], {"3,0": 32})
        self.assertEqual([c["turn"] for c in window["captures"]], [31, 34])
        for change in ({"civ_name": "Other"}, {"civ_type": "CIVILIZATION_OTHER"}, {"civ_name": None}):
            with self.assertRaises(ValueError):
                self.load(events=events[:-1] + [{**events[-1], **change}])

    def test_incomplete_log_keeps_positive_records(self):
        a, b = self.events[1:3]
        for records in ([a], [b], [a, {**b, "seq": 4}], [a, {**b, "category": "capture_error"}],
                        [{**self.events[0], "category": "archive_gap", "details": {"last_turn": 31}}, a, b]):
            window = self.load(events=records)
            self.assertFalse(window["complete"])
            self.assertTrue(window["captures"])
            self.assertTrue(window["stats"])

    def test_explicit_eliminations_can_be_reversed_and_unknown_cities_stay_missing(self):
        import weekly_finish
        alive = self.history[1]
        out = self.history[2]
        killed = {**out, "Turn": 32}
        again = {**out, "Status": "Alive", "Cities": 1, "Technologies known": 124}
        gone = self.load(history=[self.history[0], killed, alive])
        self.assertEqual(weekly_finish.field(gone)["counts"], {0: 4, 1: 0})
        back = self.load(history=[self.history[0], killed, alive, again])
        self.assertEqual(weekly_finish.field(back)["counts"], {0: 4, 1: 1})
        self.assertEqual(back["board"]["technologies"], {1: 124})
        self.assertEqual(back["board"]["eliminated"], [])
        missing = self.load(history=[self.history[0], {**again, "Turn": 33}, alive])
        self.assertIsNone(weekly_finish.field(missing))
        future = self.load(history=[self.history[0], alive, again, {**again, "Turn": 36, "Technologies known": 125}])
        self.assertEqual(future["board"]["peaks"][1], (35, 124))

    def test_reject_wrong_snapshots_and_malformed_data(self):
        for change in ({"episode": "1"}, {"season": 5}, {"first_turn": True}, {"last_turn": 12}):
            self.write_window(**change)
            with self.assertRaises(ValueError):
                self.load()
        self.write_window()
        for change in ({"actor": True}, {"civ_name": "Other"}, {"target": 0}, {"seq": 1}, {"timeline": 99}):
            with self.assertRaises(ValueError):
                self.load(events=[self.events[0], {**self.events[1], **change}])
        for change in ({"Game": 3}, {"Cities": 1.5}, {"Score": False}, {"Military might": float("nan")}):
            with self.assertRaises(ValueError):
                self.load(history=[self.history[0], {**self.history[1], **change}])
        with self.assertRaises(ValueError):
            self.load(history=self.history[:2] + [self.history[1]])

    def test_opt_in_requires_both_files_and_never_follows_symlinks(self):
        (self.folder / "notifications_wars.csv").write_text("Turn,Aggressor,Defender\n")
        self.assertIsNone(load_exports(self.directory, 6, "2"))
        (self.folder / "events.jsonl").write_text("{}")
        self.assertIsNone(load_exports(self.directory, 5, "2"))
        with self.assertRaises(ValueError):
            load_exports(self.directory, 6, "2")
        (self.folder / "history.jsonl").symlink_to(self.folder / "window.json")
        with self.assertRaises(ValueError):
            load_exports(self.directory, 6, "2")
