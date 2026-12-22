"""Package an approved release slate for editorial review in Cylinder Exchange."""

from datetime import datetime, timezone
from decimal import Decimal
import hashlib
from html import escape
import json
from math import isfinite
import re

from automation_files import atomic_json, publish_file

OUTCOMES = ("yes", "no", "void")


def episode_numbers(site, releases, season):
    paths = (site / f"src/albums/s{season}").glob("Episode*.md")
    folders = releases.glob(f"s{season}-ep*")
    names = [p.stem.removeprefix("Episode") for p in paths]
    names += [p.name.removeprefix(f"s{season}-ep") for p in folders if p.is_dir()]
    return [(Decimal(n), n) for n in names if re.fullmatch(r"\d+(?:\.\d+)?", n)]


def previous_episode(site, releases, season, episode):
    current = Decimal(episode)
    earlier = [(number, name) for number, name in episode_numbers(site, releases, season)
               if number < current]
    if earlier:
        number, name = max(earlier)
        # If an episode was skipped locally, avoid grading its predecessor
        # against a narration outside the original next-episode window.
        if current - number <= 1:
            return name
    return None


def latest_approval(directory):
    approvals = (directory / "predictions" / "approvals").glob("*.json")
    return max((p for p in approvals if p.is_file() and not p.is_symlink()), default=None)


def previous_questions(site, releases, season, episode):
    """Carry forward wording only. No results or previous editorial notes."""
    previous = previous_episode(site, releases, season, episode)
    if previous is None:
        return []
    directory = releases / f"s{season}-ep{previous}"
    try:
        path = latest_approval(directory)
        if path and path.resolve().is_relative_to(releases.resolve()):
            return [m["question"] for m in approved_setup(directory, path)["markets"]]
    except (OSError, ValueError, TypeError, KeyError, AttributeError):
        # An unusable prior draft should not block the new episode.
        pass
    return []


def weekly_history(releases, window):
    """Use prior selections on this playthrough, with no scores or future slates."""
    from weekly_rules import valid_market

    history = []
    season = window["season"]
    for directory in releases.glob(f"s{season}-ep*"):
        episode = directory.name.split("-ep")[-1]
        if (directory.is_symlink() or not re.fullmatch(r"\d+(?:\.\d+)?", episode)
                or Decimal(episode) >= Decimal(window["episode"])):
            continue
        try:
            path = latest_approval(directory)
            if not path or not path.resolve().is_relative_to(directory.resolve()):
                continue
            approval = json.loads(path.read_bytes())
            if (approval["status"], approval["season"], approval["episode"]) != ("draft", season, episode):
                continue
            picks = []
            for m in approval["markets"]:
                rule = m.get("weekly")
                if (rule and valid_market(m) and rule["identity"] == window["identity"]
                        and rule["openingTurn"] <= window["start"] and rule["season"] == season):
                    picks.append({k: m[k] for k in ("question", "subjects", "weekly")})
            if picks:
                history.append((Decimal(episode), picks))
        except (OSError, ValueError, TypeError, KeyError, AttributeError):
            continue
    return [picks for _, picks in sorted(history, key=lambda item: item[0])]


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
        market = {"question_number": number, "question": row["question"], "rules": rules,
                  "evidence": evidence}
        if "weekly" in row:
            # The underlying scoring parameters stay on the editorial approval.
            if (row["weekly"]["season"] != season or type(row["weekly"]["openingTurn"]) is not int
                    or not isinstance(row["weekly"]["reading"], str)):
                raise ValueError("Invalid weekly market observation.")
            market["weekly"] = {key: row["weekly"][key] for key in ("kind", "openingTurn", "reading")}
        markets.append(market)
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
            "<p>Free picks and optional play-credit trades use the same questions and rules.</p>"
            f'<p><a href="{escape(path.as_uri(), quote=True)}">Market setup JSON</a></p>'
            "<p>Use <b>Review market setup.command</b> in the release folder to record editor review.</p>")
    for market in setup["markets"]:
        body += f"<h2>{market['question_number']}. {escape(market['question'])}</h2>"
        if "weekly" in market:
            info = market["weekly"]
            body += f"<p>Turn {info['openingTurn']} · {escape(info['reading'])}</p>"
        body += "<dl>"
        body += "".join(f"<dt>{outcome.title()}</dt><dd>{escape(market['rules'][outcome])}</dd>"
                        for outcome in OUTCOMES)
        body += "</dl><p>" + " · ".join(
            f'<a href="{escape(source["url"], quote=True)}">Opening scene {source["scene"]}</a>'
            for source in market["evidence"] if source.get("kind") == "episode_scene") + "</p>"
    return body
