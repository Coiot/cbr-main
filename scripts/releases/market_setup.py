"""Package an approved release slate for editorial review in Cylinder Exchange."""

from datetime import datetime, timezone
import hashlib
from html import escape
import json
from math import isfinite
import re

from automation_files import atomic_json, publish_file

OUTCOMES = ("yes", "no", "void")


def latest_approval(directory):
    approvals = (directory / "predictions" / "approvals").glob("*.json")
    return max((p for p in approvals if p.is_file() and not p.is_symlink()), default=None)


def approved_setup(directory, approval_path):
    raw = approval_path.read_bytes()
    approval = json.loads(raw)
    season, episode = approval["season"], approval["episode"]
    window = "next_episode_same_season"
    if (type(season) is not int or season < 1 or not re.fullmatch(r"\d+(?:\.\d+)?", episode)
            or directory.name != f"s{season}-ep{episode}" or approval["status"] != "draft"
            or approval["window"] != window):
        raise ValueError("The saved approval does not match this episode release.")
    if type(approval["approved_at"]) not in (int, float) or not isfinite(approval["approved_at"]):
        raise ValueError("The saved approval has an invalid timestamp.")
    numbers, slate = approval["question_numbers"], approval["markets"]
    if (not isinstance(numbers, list) or not isinstance(slate, list)
            or not 1 <= len(numbers) == len(slate) <= 6
            or any(type(n) is not int or not 1 <= n <= 6 for n in numbers)
            or len(set(numbers)) != len(numbers)):
        raise ValueError("The saved approval has invalid question numbers.")
    scene_base = f"https://civbattleroyale.tv/albums/s{season}/Episode{episode}/#scene-"
    markets = []
    for number, row in zip(numbers, slate, strict=True):
        rules = {outcome: row[outcome] for outcome in OUTCOMES}
        if any(not isinstance(value, str) or not value.strip() for value in (row["question"], *rules.values())):
            raise ValueError("An approved question or settlement rule is empty.")
        evidence = row["evidence"]
        scenes = [source for source in evidence if source.get("kind") == "episode_scene"]
        if not scenes or any(type(source["scene"]) is not int or source["scene"] < 1
                             or source.get("url") != scene_base + str(source["scene"]) for source in scenes):
            raise ValueError("An approved question is missing a matching opening scene citation.")
        markets.append({"question_number": number, "question": row["question"], "rules": rules,
                        "evidence": evidence})
    digest = hashlib.sha256(raw).hexdigest()
    return {"version": 1, "kind": "cbrx_market_setup", "status": "draft",
            "season": season, "opening_episode": episode, "window": window,
            "approval": {"version": approval_path.name, "sha256": digest, "approved_at": approval["approved_at"]},
            "markets": markets}


def prepare(directory):
    approval = latest_approval(directory)
    if approval is None:
        return None
    expected = approved_setup(directory, approval)
    path = directory / "market-setup" / expected["approval"]["sha256"][:20] / "setup.json"
    if path.exists():
        setup = json.loads(path.read_text())
        review = setup.pop("review")
        if setup != expected or review.get("status") not in ("pending", "reviewed"):
            raise ValueError("The saved setup differs from the approved slate.")
    else:
        review = {"status": "pending"}
        publish_file(path, (json.dumps({**expected, "review": review}, ensure_ascii=False, indent=2) + "\n").encode())
    return path, {**expected, "review": review}


def mark_reviewed(directory, approval_sha):
    current = prepare(directory)
    if current is None or current[1]["approval"]["sha256"] != approval_sha:
        raise ValueError("The market setup changed. Review the current approval before recording a decision.")
    path, setup = current
    if setup["review"]["status"] == "pending":
        setup["review"] = {"status": "reviewed", "reviewed_at": datetime.now(timezone.utc).isoformat()}
        atomic_json(path, setup)
    return path, setup


def preview_body(setup, path):
    status = "Reviewed" if setup["review"]["status"] == "reviewed" else "Awaiting editor review"
    body = ("<style>h2,dd{white-space:pre-wrap;overflow-wrap:anywhere}dt{font-weight:650}dd{margin:0 0 .5em}</style>"
            f"<h1>Market setup · Season {setup['season']}, Episode {setup['opening_episode']}</h1>"
            f"<p><strong>Draft · {status}</strong></p>"
            "<p>Play-credit questions for the next episode in this season.</p>"
            f'<p><a href="{escape(path.as_uri(), quote=True)}">Market setup JSON</a></p>'
            "<p>Use <b>Review market setup.command</b> in the release folder to record editor review.</p>")
    for market in setup["markets"]:
        body += f"<h2>{market['question_number']}. {escape(market['question'])}</h2><dl>"
        body += "".join(f"<dt>{outcome.title()}</dt><dd>{escape(market['rules'][outcome])}</dd>"
                        for outcome in OUTCOMES)
        body += "</dl><p>" + " · ".join(
            f'<a href="{escape(source["url"], quote=True)}">Opening scene {source["scene"]}</a>'
            for source in market["evidence"] if source.get("kind") == "episode_scene") + "</p>"
    return body
