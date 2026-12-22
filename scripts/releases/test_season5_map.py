"""The alternate replay verifies absent captures without editing older attempts."""
import copy
import json
from pathlib import Path
import unittest

from weekly_rules import settle, valid_market


def data(name):
    return json.loads(Path(__file__).with_name(f"season5-{name}.json").read_text())


class MapChecks(unittest.TestCase):
    def setUp(self):
        self.reviewed = {row["target"]: row for row in data("map")["rounds"] if "market" in row}
        self.original = {row["target"]: row for row in data("weekly")["rounds"]}
        self.ownership = data("ownership")

    def closing(self, n):
        row = self.reviewed[n]
        proof = self.ownership["windows"][str(n)]
        roster = {str(o): name for o, name in zip(row["market"]["weekly"]["owners"], row["market"]["subjects"])}
        return {"start": proof["start"], "end": proof["turn"], "identity": self.ownership["id"],
                "episode": str(n), "season": 5, "source": "map", "complete": False, "roster": roster,
                "captures": [], "ownership": {**proof, "identity": self.ownership["id"]}}

    def test_site_and_turn_agreement_required_for_a_zero(self):
        for n, turn, site, name, answer in [(11, 146, "4585", "Mindi Rardi", "No"),
                                            (27, 395, "97", "Mont Fleuri", "Yes")]:
            win = self.closing(n)
            m = self.reviewed[n]["market"]
            winner = m["weekly"]["owners"][int(n == 11)]
            self.assertEqual(settle(m, 1, win)["outcome"], "Void")  # map transfer alone
            event = {"turn": turn, "site": site, "winner": winner, "city": name}
            win["captures"] = [event, event]
            self.assertEqual(settle(m, 1, win), self.reviewed[n]["result"])
            self.assertEqual(settle(self.original[n]["markets"][0], 1, win)["outcome"], "Void")
            for change in [{"start": 0}, {"turn": turn}, {"identity": "other"}, {"checked": [winner]},
                           {"incoming": {str(winner): [999]}}]:
                bad = dict(win, ownership={**win["ownership"], **change})
                self.assertEqual(settle(m, 1, bad)["outcome"], "Void")

    def test_ties_ignore_foundings_and_preceding_capture(self):
        for n in (29, 33):
            win = self.closing(n)
            m = self.reviewed[n]["market"]
            owner = m["weekly"]["owners"][1]
            event = {"turn": win["start"], "site": "1", "winner": owner, "city": "Opening city"}
            win["captures"] = [event]
            win["founded"] = [dict(event, turn=win["start"]+1)]
            self.assertEqual(settle(m, 1, win)["outcome"], "Yes")
            win["ownership"]["incoming"][str(owner)] = [1]
            self.assertEqual(settle(m, 1, win)["outcome"], "Void")
            del win["ownership"]
            self.assertEqual(settle(m, 1, win)["outcome"], "Void")

    def test_only_new_season_five_capture_contracts_accept_the_check(self):
        m = copy.deepcopy(self.reviewed[11]["market"])
        for field, value in (("season", 6), ("mapCheck", False), ("founding", True), ("version", 1)):
            self.assertFalse(valid_market({**m, "weekly": {**m["weekly"], field: value}}))
        old = self.original[11]["markets"][0]
        old["weekly"]["mapCheck"] = True
        self.assertFalse(valid_market(old))
