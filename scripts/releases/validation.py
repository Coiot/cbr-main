"""Shared structural checks, with strict import and editorial-review policies."""

import re
from decimal import Decimal

import yaml

CREDITS_PREVIEW = "/supporter-credits.svg"


def uses_episode_credits(season, episode, ranking=False):
    return not ranking and (int(season), Decimal(episode)) >= (5, 42)


def saved_credits(data, season):
    scenes = data.get("scenes")
    scene = scenes[3] if isinstance(scenes, list) and len(scenes) >= 4 else None
    snapshot = scene.get("supporter_credits") if isinstance(scene, dict) else None
    validate_credits(snapshot, season)
    return snapshot


def validate_credits(snapshot, season):
    if (not isinstance(snapshot, dict) or set(snapshot) != {"edition", "entries"}
            or snapshot["edition"] != f"s{season}" or not isinstance(snapshot["entries"], list)
            or not snapshot["entries"]):
        raise ValueError("Scene 4 needs the original supporter credits for this season.")
    for entry in snapshot["entries"]:
        if (not isinstance(entry, dict) or set(entry) != {"name", "civ", "showcase"}
                or not isinstance(entry["name"], str) or not entry["name"].strip()
                or not isinstance(entry["civ"], str) or "@" in entry["name"] + entry["civ"]
                or (entry["showcase"] is not None and not re.fullmatch(
                    r"[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}", str(entry["showcase"]), re.I))):
            raise ValueError("Invalid public supporter credit in Scene 4.")


REQUIRED_METADATA = ("title", "narrated_by", "description", "image", "release_date", "date")


def has_conflict_markers(markdown):
    return any(line.startswith(("<<<<<<<", "=======", ">>>>>>>")) for line in markdown.splitlines())


def album_data(markdown, *, generated=False):
    lines = markdown.splitlines()
    if not lines or lines[0] != "---":
        raise ValueError("Missing opening front matter delimiter.")
    try:
        end = lines.index("---", 1)
    except ValueError:
        raise ValueError("Missing closing front matter delimiter.") from None
    if generated and end != len(lines) - 1:
        raise ValueError("Generated album contains content outside its front matter.")
    data = yaml.safe_load("\n".join(lines[1:end]))
    if not isinstance(data, dict):
        raise ValueError("Album front matter must be a mapping.")
    return data


def validate_structure(data, *, generated=False, ranking=False):
    errors, warnings = [], []
    for field in REQUIRED_METADATA:
        if not data.get(field):
            errors.append(f"Missing {field}.")
    scenes = data.get("scenes")
    if not isinstance(scenes, list) or not scenes:
        errors.append("No scenes found.")
        return errors, warnings, 0
    if generated and len(scenes) < (1 if ranking else 6):
        errors.append("Too few scenes for the standard cover/supporters layout.")
    seen = {}
    for index, scene in enumerate(scenes, 1):
        if not isinstance(scene, dict):
            errors.append(f"Scene {index} is not a mapping.")
            continue
        try:
            valid_number = int(str(scene.get("scene_number", ""))) == index
        except ValueError:
            valid_number = False
        if not valid_number:
            errors.append(f"Scene {index} has a missing, duplicate, or out-of-order number.")
        for field in ("scene_title", "narration"):
            if not str(scene.get(field) or "").strip():
                warnings.append(f"Scene {index}: empty {field}.")
        url = scene.get("slide_svg") or scene.get("slide_url")
        if not url:
            (errors if generated else warnings).append(f"Scene {index}: image URL still needs to be entered.")
        elif str(url) in seen:
            warnings.append(f"Scenes {seen[str(url)]} and {index} share an image URL; confirm this is intentional.")
        else:
            seen[str(url)] = index
    return errors, warnings, len(scenes)
