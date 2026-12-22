"""Rank verified Exchange proposals against the opening episode only."""

import csv
import json
import re
import unicodedata


# These are leads for the editor and model, never criteria for settling a bet.
TOPICS = {
    "City battles": r"besieg\w*|siege|(?:re)?captur\w*|retak\w*|flips?|flipp\w*|chang\w* hands",
    "Diplomacy": r"peace|negotiat\w*|truce|alliances?|declar\w* war",
    "Expansion": r"settlers?|settling|settlements?|frontier|coloniz\w*",
    "Survival": r"(?:last|only|final|one remaining) city|on the brink|last stand",
    "Wonders": r"(?:world|national|the|a|this|new|another|first|few|more) wonders?|wonder race",
    "Science": r"technolog\w*|beakers?|science|tech race|spaceship",
    "Victory": r"victory (?:screen|condition)|(?:last|final|original) capital|domination",
    "Warfare": r"counterattack\w*|offensive|invasion|stalemate|reinforcements?",
}
SIGNALS = {topic: re.compile(rf"\b(?:{pattern})\b", re.I) for topic, pattern in TOPICS.items()}


def scene_signals(scenes):
    return {key: hits for key, scene in scenes.items()
            if (hits := [topic for topic, pattern in SIGNALS.items() if pattern.search(scene["narration"])])}


def normalized(value):
    text = unicodedata.normalize("NFKC", value.casefold()).replace("’", "'")
    return " ".join(re.findall(r"\w+(?:'\w+)*", text))


def local_notifications(directory, season, episode):
    """Opt-in NotificationParser exports. These names stay outside the model packet."""
    folder = directory / "notifications"
    window = folder / "window.json"
    if (directory.name != f"s{season}-ep{episode}" or directory.is_symlink()
            or folder.is_symlink() or window.is_symlink()):
        return {}
    try:
        if not window.is_file() or window.stat().st_size > 1024:
            return {}
        bounds = json.loads(window.read_text(encoding="utf-8"))
        first, last = bounds["first_turn"], bounds["last_turn"]
        if (bounds != {"season": season, "episode": episode, "first_turn": first, "last_turn": last}
                or any(type(n) is not int for n in (bounds["season"], first, last))
                or not 0 <= first <= last <= 65535):
            return {}
    except (OSError, ValueError, KeyError, TypeError):
        return {}

    events = {}
    for name, header in (("cityCaptured", "Turn,City,Defender,Aggressor,X,Y"),
                         ("wars", "Turn,Aggressor,Defender"), ("peace", "Turn,Peace1,Peace2")):
        path = folder / f"notifications_{name}.csv"
        try:
            if path.is_symlink() or not path.is_file() or path.stat().st_size > 1024 * 1024:
                continue
            with path.open(encoding="utf-8-sig", newline="") as stream:
                rows = csv.reader(stream, strict=True)
                columns = header.split(",")
                if next(rows, None) != columns:
                    continue
                matches = set()
                for row in rows:
                    if (len(row) != len(columns) or any(not field.strip() or len(field) > 128 for field in row)
                            or not re.fullmatch(r"[0-9]{1,5}", row[0].strip())
                            or not first <= int(row[0]) <= last):
                        continue
                    names = row[1:2] if name == "cityCaptured" else row[1:3]
                    key = frozenset(normalized(n).removeprefix("the ") for n in names)
                    if "" not in key and len(key) == len(names):
                        matches.add(key)
                events[name] = matches
        except (OSError, ValueError, csv.Error):
            continue
    return events


def prioritize_local(markets, events):
    """Only boost an already verified city or both sides of a verified rivalry."""
    if not events:
        return markets
    candidates = []
    for row in markets:
        names = [normalized(n).removeprefix("the ") for n in row.get("subjects", ())]
        topic = row.get("topic")
        if (names and topic == "City battles" and frozenset(names[:1]) in events.get("cityCaptured", ())):
            row = {**row, "local_match": "City capture"}
        elif (topic in ("Warfare", "Diplomacy") and len(names) == 2
              and any(frozenset(names) in events.get(key, ()) for key in ("wars", "peace"))):
            row = {**row, "local_match": "Diplomacy"}
        candidates.append(row)
    return select(candidates, ()) if any("local_match" in row for row in candidates) else markets


def verify_subjects(row, entry):
    """Keep topic metadata local until an editor approves the wording."""
    if "topic" not in row and "subjects" not in row:
        return  # Older drafts have only question text, rules and citations.
    subjects = row["subjects"]
    if row["topic"] not in TOPICS or not isinstance(subjects, list) or not 1 <= len(subjects) <= 4:
        raise ValueError("Expected a market topic and named subjects.")
    quotes = [normalized(e["quote"]) for e in entry["evidence"] if e["kind"] == "episode_scene"]
    for subject in subjects:
        name = normalized(subject)
        match = re.compile(rf"(?<![\w']){re.escape(name)}(?:'s)?(?![\w'])")
        if (not name or len(subject) > 100 or not match.search(normalized(entry["question"]))
                or not any(match.search(quote) for quote in quotes)):
            raise ValueError("Each subject needs to appear in the question and a cited quote.")
    if len(set(map(normalized, subjects))) != len(subjects):
        raise ValueError("A subject was listed twice.")
    entry.update(topic=row["topic"], subjects=subjects)


def question_key(question):
    # Formatting, word order and standard next-episode phrasing are incidental.
    words = re.sub(r"\b(?:in |during )?(?:the )?next episode\b", "", normalized(question))
    words = re.sub(r"\b(?:take|capture|seize|conquer)\b", "capture", words)
    words = re.sub(r"\b(?:retake|recapture|reclaim)\b", "recapture", words)
    return frozenset(words.split()) - {"the", "will", "can"}


def select(markets, previous):
    """Put the strongest evidence first, then broaden the slate across fronts."""
    def scenes(row):
        return {c["scene"] for c in row["evidence"] if c["kind"] == "episode_scene"}

    def subjects(row):
        return tuple(map(normalized, row.get("subjects", ())))

    def priority(row):
        topic = row.get("topic")
        evidence = [e["quote"] for e in row["evidence"] if e["kind"] == "episode_scene"]
        signals = [
            topic in TOPICS and any(SIGNALS[topic].search(quote) for quote in evidence),
            len(scenes(row)) > 1,
            len(subjects(row)) > 1,
        ]
        return (topic not in covered, not actors.intersection(subjects(row)),
                not cited.intersection(scenes(row)), "local_match" in row, sum(signals))

    covered, actors, cited = set(), set(), set()
    seen = {question_key(question) for question in previous}
    fronts, selected = set(), []
    remaining = list(markets)
    while remaining:
        row = max(remaining, key=priority)
        remaining.remove(row)
        key, names, topic = question_key(row["question"]), subjects(row), row.get("topic")
        # Reversing a question about a single contested city or pair of
        # opponents should not take another slot in the same week's slate.
        front = (topic, names[0] if topic == "City battles" and names else frozenset(names))
        if key in seen or (names and front in fronts):
            continue
        seen.add(key)
        fronts.add(front)
        covered.add(topic)
        actors.update(names)
        cited.update(scenes(row))
        selected.append(row)
    return selected
