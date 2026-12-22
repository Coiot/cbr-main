from pathlib import Path
import unittest
from unittest.mock import Mock, patch

from history import Archive, Passage, answer_service, read_passages, terms, validated_query


def passage(episode, scene, text):
    return Passage(f"E{episode}S{scene}", episode, scene, "Recorded scene", text, terms(text), frozenset())


class HistoryTests(unittest.TestCase):
    def test_future_passages_never_enter_search_or_its_model_input(self):
        allowed = passage(40, 8, "Tang surrounded Bogura.")
        current = passage(41, 6, "Pakistan held Bogura.")
        future = passage(42, 90, "Bogura changed hands near the finale.")
        archive = Archive([allowed, current, future])
        picker = Mock(side_effect=lambda q, cutoff, candidates: [future.id, allowed.id, current.id])
        answer = answer_service(archive, picker)("What happened at Bogura?", 41)

        self.assertEqual({p.id for p in picker.call_args.args[2]}, {allowed.id, current.id})
        self.assertEqual([source["episode"] for source in answer["sources"]], [40, 41])
        self.assertTrue(answer["sources"][0]["href"].endswith("/Episode40/#scene-8"))

    def test_identical_question_is_cached_separately_for_each_episode(self):
        older = passage(40, 1, "Tang attacked.")
        newer = passage(42, 4, "Tang was eliminated.")
        archive = Archive([older, newer])
        picker = Mock(side_effect=lambda q, cutoff, rows: [row.id for row in rows])
        answer = answer_service(archive, picker)
        self.assertEqual(len(answer("Tang?", 40)["sources"]), 1)
        self.assertEqual(len(answer("Tang?", 42)["sources"]), 2)
        self.assertEqual(len(answer("Tang?", 40)["sources"]), 1)
        self.assertEqual(picker.call_count, 2)

    def test_citations_use_reader_positions_even_if_source_numbers_differ(self):
        album = {"edition": "S5", "scenes": [
            {"scene_number": "02", "scene_title": "Reported label", "narration": "<p>Exact scene text.</p>"},
        ]}
        with patch("history.album_data", return_value=album), patch.object(Path, "read_text", return_value=""):
            rows = read_passages(Path("."))
        self.assertEqual(rows[0].citation()["href"],
                         "https://civbattleroyale.tv/albums/s5/Episode40/#scene-1")
        self.assertEqual(rows[0].citation()["quote"], "Exact scene text.")

    def test_invalid_cutoff_does_not_fall_back_to_the_latest_episode(self):
        for cutoff in (None, True, "42", 39, 43):
            with self.subTest(cutoff=cutoff), self.assertRaises(ValueError):
                validated_query({"question": "Who won?", "through_episode": cutoff})

    def test_season_outcome_ranks_above_in_game_predictions(self):
        predictions = [passage(40, scene, "Tang might win.") for scene in range(1, 24)]
        conclusion = passage(42, 203, "The Bjarmians are the winners of CBRX Season 5.")
        archive = Archive(predictions + [conclusion])
        question = "Who won Season 5?"
        self.assertEqual(archive.search(question, 42)[0], conclusion)
        self.assertNotIn(conclusion, archive.search(question, 41))


if __name__ == "__main__":
    unittest.main()
