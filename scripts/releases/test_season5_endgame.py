"""Check the extra evidence independently of the redesigned weekly selection."""

import copy
import json
from pathlib import Path
import unittest

from season5_endgame import add_board, check_void, OBSERVATIONS
import weekly_markets as weekly
from weekly_finish import late


def load_rounds(label):
    file = Path(__file__).with_name(f"season5-{label}.json")
    return {r["target"]: r for r in json.loads(file.read_text())["rounds"]}


class EndgameTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.original = load_rounds("weekly")
        cls.endgame = load_rounds("endgame")
        cls.observations = json.loads(OBSERVATIONS.read_text())
        cls.roster = {}
        for row in cls.original.values():
            for m in row["markets"]:
                cls.roster.update({str(o): name for o, name in zip(m["weekly"]["owners"], m["subjects"])})

    def window(self, n):
        row = self.original[n]
        base = {"season": 5, "episode": str(n), "identity": self.observations["id"],
                "roster": self.roster, "source": "map", "stats": [], "captures": [], "founded": [],
                "start": row["markets"][0]["weekly"]["openingTurn"], "end": row["endpoint"]["turn"]}
        return add_board(base, self.observations)

    def test_rotation_begins_with_opening_evidence_and_keeps_four_picks(self):
        self.assertEqual([n for n in range(2, 42) if late(self.window(n))], list(range(35, 42)))
        self.assertEqual(sorted(self.endgame), list(range(36, 43)))
        for n, row in self.endgame.items():
            opening, closing = self.window(n-1), self.window(n)
            self.assertEqual(len(row["markets"]), 4)
            for i, (m, r, kinds) in enumerate(zip(row["markets"], row["results"], weekly.SLOTS, strict=True), 1):
                self.assertTrue(weekly.valid_market(m))
                self.assertIn(m["weekly"]["kind"], kinds)
                self.assertTrue(all(e.get("turn", 0) <= opening["end"] for e in m["evidence"]))
                self.assertNotEqual(r["outcome"], "Void")
                if m["weekly"]["kind"] not in weekly.REGULAR[i-1]:
                    self.assertEqual(weekly.settle(m, i, closing), r)

    def test_recover_city_only_when_map_native_zero_and_named_scene_agree(self):
        row = self.original[40]
        opening = self.window(40)
        m = row["markets"][0]
        scenes = {"E57": {"scene": 57, "url": "test", "narration": "Rouran has been re-re-eliminated"}}
        self.assertEqual(check_void(m, opening, {})["answer"], "Void")
        self.assertEqual(check_void(m, opening, scenes)["answer"], "No")
        opening["board"]["counts"][41] = 1
        self.assertEqual(check_void(m, opening, scenes)["answer"], "Void")
        opening["board"]["counts"][41] = 0
        opening["board"]["lastZero"].clear()
        self.assertEqual(check_void(m, opening, scenes)["answer"], "Void")
        # The same confirmation cannot substitute for a science reading.
        self.assertEqual(check_void(row["markets"][2], opening, scenes)["answer"], "Void")

    def test_mixed_map_and_economy_records_require_agreement(self):
        closing = self.window(40)
        closing["stats"] = [{"owner": 8, "civilization": "The Chono", "turn": 900, "values": {"cities": 20}}]
        m = self.original[40]["markets"][3]
        scenes = {"E47": {"scene": 47, "url": "test", "narration": "eliminate Ket"}}
        self.assertEqual(check_void(m, closing, scenes)["answer"], "Yes")
        closing["stats"][0]["values"]["cities"] = 21
        self.assertEqual(check_void(m, closing, scenes)["answer"], "Void")

    def test_no_inferred_stat_zero_or_capture_zero(self):
        finale = self.window(42)
        self.assertEqual(sum(finale["board"]["counts"].values()), 631)
        for m, answer in zip(self.original[42]["markets"], ["No", "Void", "Void", "Void"], strict=True):
            self.assertEqual(check_void(m, finale, {})["answer"], answer)
        finale["board"]["checked"] = False
        self.assertEqual(check_void(self.original[42]["markets"][0], finale, {})["answer"], "Void")
        self.assertEqual(check_void(self.original[11]["markets"][0], self.window(11), {})["answer"], "Void")

    def test_technology_positive_can_precede_elimination_but_no_needs_a_close(self):
        m = self.endgame[42]["markets"][2]
        win = self.window(42)
        self.assertEqual(weekly.settle(m, 3, win)["outcome"], "Yes")
        owner = m["weekly"]["owners"][0]
        for time in (win["start"], win["end"]+1):
            win["board"]["peaks"][owner] = (time, 125)
            self.assertEqual(weekly.settle(m, 3, win)["outcome"], "Void")
        win["board"]["peaks"].clear()
        win["board"]["technologies"][owner] = 119
        self.assertEqual(weekly.settle(m, 3, win)["outcome"], "No")

    def test_revival_or_missing_census_changes_the_sweep(self):
        last, _, _, crown = self.endgame[42]["markets"]
        win = self.window(42)
        who = last["weekly"]["owners"][0]
        self.assertEqual(weekly.settle(crown, 4, win)["outcome"], "Yes")
        win["board"]["counts"][who] = 1
        self.assertEqual(weekly.settle(last, 1, win)["outcome"], "No")
        self.assertEqual(weekly.settle(crown, 4, win)["outcome"], "No")
        del win["board"]["counts"][who]
        self.assertEqual(weekly.settle(crown, 4, win)["outcome"], "Void")
        self.assertEqual(weekly.settle(last, 1, win)["outcome"], "Void")

    def test_reject_changed_evidence_or_wrong_turn(self):
        m = copy.deepcopy(self.endgame[42]["markets"][3])
        m["weekly"]["total"] += 1
        self.assertFalse(weekly.valid_market(m))
        for overrides in ({"identity": "wrong"}, {"end": 1327}):
            with self.assertRaises(ValueError):
                add_board({**self.window(42), **overrides}, self.observations)
