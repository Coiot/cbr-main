"""Import first-choice arrival order from the Season 5 survey workbooks (openpyxl)."""

import argparse
from collections import Counter
from datetime import datetime
import json
from pathlib import Path
import re
import unicodedata

from openpyxl import load_workbook


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "src/.vuepress/theme/components/voting/s5HistoricalArrivals.json"
SHEET_NAMES = {
    "Iran and Meso": "Iran",
    "South Africa": "Southern Africa",
    "Southwest Desert": "Southwestern US",
    "Xinjiang": "Xiyu",
}
# Alternate names in the survey. Preserve the site's persistent candidate IDs.
LEADER_ALIASES = {
    ("North China", "Zhao Kuangyin"): "Taizu of Song",
    ("North China", "Taizong"): "Taizong of Tang",
    ("Japan", "Hōjō Ujiyasu"): "Hōjō Ieyasu",
    ("Pacific Northwest", "Joseph"): "Chief Joseph",
    ("Pacific Northwest", "Sheiyksh"): "Sheiyksh I",
    ("Central Andes", "Victor Paz"): "Víctor Paz Estenssoro",
    ("Central Andes", "Qhapaq"): "Capac",
}


def decoded_label(label):
    # Some exports decoded UTF-8 as Windows-1252, retaining undefined bytes
    # as C1 controls (e.g. the second byte of the ō in Hōjō).
    try:
        data = b"".join(bytes([ord(c)]) if 0x80 <= ord(c) <= 0x9f else c.encode("cp1252") for c in label)
        label = data.decode("utf8")
    except UnicodeError:
        pass
    return unicodedata.normalize("NFKC", label).strip()


def candidate_id(region, label):
    leader = re.search(r"\(([^()]*)\)$", decoded_label(label))
    if leader:
        name = leader[1].strip()
        name = LEADER_ALIASES.get((region["name"], name), name)
        matches = [i for i, c in enumerate(region["candidates"], 1) if c["leader"].casefold() == name.casefold()]
        if len(matches) == 1:
            return matches[0]
    raise ValueError(f"Unmatched candidate in {region['name']}: {label}")


def import_workbook(path, regions):
    workbook = load_workbook(path, read_only=True, data_only=True)
    try:
        rows = iter(workbook["Data (Paste raw results here)"].values)
        fields, labels = next(rows), next(rows)
        next(rows)  # Qualtrics import IDs
        date_column = fields.index("RecordedDate")
        columns = {labels[i]: i for i, field in enumerate(fields) if re.fullmatch(r"Q\d+_\d+", str(field))}
        responses = []
        for row in rows:
            when = row[date_column]
            if when is None and not any(row[i] is not None for i in columns.values()):
                continue
            if not isinstance(when, datetime) or when.year != 2025:
                raise ValueError(f"{path.name} contains records outside the Season 5 survey dates")
            responses.append(row)
        responses.sort(key=lambda row: row[date_column])  # Stable for simultaneous submissions.

        result = {}
        for sheet in workbook.worksheets[1:]:
            if sheet.title in ("Sheet2", "Copy of Template"):
                continue
            region = regions[SHEET_NAMES.get(sheet.title, sheet.title)]
            summary = iter(sheet.values)
            round_one = next(summary).index("Round 1")
            candidates = {}
            expected = {}
            # The regional calculation sheet identifies the actual survey columns.
            # Japan shares a question ID with an unrelated Central Siberia column.
            for _ in region["candidates"]:
                row = next(summary)
                label = row[round_one - 1]
                cid = candidate_id(region, label)
                candidates[cid] = columns[label]
                expected[cid] = row[round_one]
            if len(candidates) != len(region["candidates"]):
                raise ValueError(f"Duplicate candidate in {sheet.title}")
            arrivals = []
            for row in responses:
                first = [cid for cid, col in candidates.items() if row[col] in (1, "1")]
                if len(first) > 1:
                    raise ValueError(f"Multiple first choices in {sheet.title}")
                arrivals.extend(first)
            if Counter(arrivals) != Counter(expected):
                raise ValueError(f"{sheet.title} arrivals differ from the regional sheet's Round 1 tally")
            result[region["number"]] = arrivals
        return result
    finally:
        workbook.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workbooks", nargs="+", type=Path)
    parser.add_argument("--check", action="store_true", help="compare with the checked-in data without writing")
    args = parser.parse_args()
    seed = (ROOT / "supabase/sql/season-voting-s5-trial.sql").read_text()
    regions = {r["name"]: r for r in json.loads(seed.split("$roster$")[1])}
    arrivals = {}
    for path in args.workbooks:
        for number, sequence in import_workbook(path, regions).items():
            if number in arrivals and arrivals[number] != sequence:
                raise ValueError(f"Conflicting arrival sequences for region {number}")
            arrivals[number] = sequence
    if OUTPUT.exists() and set(map(int, json.loads(OUTPUT.read_text()))) - arrivals.keys():
        raise ValueError("The inputs omit previously imported regions. Pass the full source set.")
    lines = [f'  "{n}": {json.dumps(ids, separators=(",", ":"))}' for n, ids in sorted(arrivals.items())]
    contents = "{\n" + ",\n".join(lines) + "\n}\n"
    if args.check:
        if contents != OUTPUT.read_text():
            raise ValueError("Checked-in arrivals differ from the source workbooks")
    else:
        OUTPUT.write_text(contents)
    print(f"{len(arrivals)} regions, {sum(map(len, arrivals.values()))} regional first choices")


if __name__ == "__main__":
    main()
