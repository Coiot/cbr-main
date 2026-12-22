"""Release folders, local checks, Reddit drafts, and supporters upload receipts."""

from datetime import datetime
import hashlib
from html import escape
import json
from pathlib import Path
import re
import shlex
import sys
from urllib.parse import urlparse

import yaml

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from cdn import uploader
from automation_files import atomic_json, write_text
import market_setup
from validation import (CREDITS_PREVIEW, album_data, has_conflict_markers, uses_episode_credits,
                        saved_credits, validate_structure)

MEGATHREADS = {"5": "https://www.reddit.com/r/civbattleroyale/comments/1jalax7/cbrx_season_5_megathread/"}


def sha(content):
    return hashlib.sha256(content).hexdigest()


def identity(source, data):
    episode = re.fullmatch(r"Episode(\d+(?:\.\d+)?)\.md", source.name)
    ranking = re.fullmatch(r"s([1-9]\d*)pr(\d+(?:\.\d+)?)\.md", source.name)
    season = re.fullmatch(r"S([1-9]\d*)", str(data.get("pr" if ranking else "edition", "")))
    if not season or not (episode or ranking):
        raise ValueError("Expected EpisodeN.md with edition: SN, or sNprN.md with pr: SN.")
    if ranking and season[1] != ranking[1]:
        raise ValueError("Season in filename and metadata disagree.")
    if episode and re.fullmatch(r"s\d+", source.parent.name) and source.parent.name != "s" + season[1]:
        raise ValueError("Season folder and metadata disagree.")
    return season[1], ranking[2] if ranking else episode[1], bool(ranking)


def folder(root, season, episode, ranking):
    return root / "Releases" / f"s{season}-{'pr' if ranking else 'ep'}{episode}"


def upload_supporters(path, directory, config):
    """Use the Finder uploader's checksum and lock, always preserving existing assets."""
    receipt = directory / "supporters-upload.json"
    digest = sha(path.read_bytes())
    if receipt.exists():
        previous = json.loads(receipt.read_text())
        if previous.get("sha256") == digest and previous.get("status") == "uploaded":
            return previous
    result = {"source": str(path), "sha256": digest}
    try:
        config_path = Path(config.get("cdn_config", uploader.CONFIG))
        settings = uploader.load_config(config_path)
        if settings["cdn_url"].rstrip("/") != "https://cdn.civbattleroyale.tv":
            raise uploader.UploadError("Configured CDN does not match the release's CDN.")
        with uploader.batch_lock(config_path.parent):
            batch = uploader.Batch(settings, directory / "uploads")
            report = batch.run(batch.plan([path]), "skip")
        row = report["files"][0]
        result.update(status=row["status"], message=row["message"],
                      report=report["report"], url=row.get("url"))
    except (OSError, ValueError, KeyError, uploader.UploadError):
        result.update(status="failed", message="Automatic upload could not complete. Use the Finder uploader to retry; the local SVG is preserved.")
    atomic_json(receipt, result)
    return result


def md_text(value):
    value = " ".join(str(value).split())
    return re.sub(r"([\\`*_{}\[\]<>])", r"\\\1", value)


def reddit_text(data, season, episode, ranking, config):
    title = md_text(data["title"])
    narrator = md_text(data["narrated_by"])
    route = f"pr/s{season}pr{episode}" if ranking else f"s{season}/Episode{episode}"
    thread = config.get("season_megathreads", MEGATHREADS).get(str(season))
    text = (f"## CBRX Season {season}: {title}\n\n---\n\n"
            f"## **[Image Album Narrated by {narrator}](https://civbattleroyale.tv/albums/{route}/)**\n\n"
            "---\n\n[Support us on Ko-Fi](https://ko-fi.com/coiot)\n")
    if thread and urlparse(thread).scheme == "https":
        text += f"\n[Season {season} Megathread]({thread})\n"
    return text, bool(thread and urlparse(thread).scheme == "https")


def ranker_links(briefs, markdown_sha):
    if briefs.get("status") != "draft" or briefs.get("markdown_sha256") != markdown_sha:
        return []
    return [("Power-ranking brief (draft)", briefs.get("draft")),
            ("Cited evidence (draft JSON)", briefs.get("evidence"))]

def prediction_links(draft, markdown_sha):
    if draft.get("status") != "draft" or draft.get("markdown_sha256") != markdown_sha:
        return []
    return [("Prediction copy and market questions (draft)", draft.get("draft")),
            ("Prediction evidence (draft JSON)", draft.get("evidence"))]


def resolution_links(draft, markdown_sha):
    if draft.get("status") != "draft" or draft.get("markdown_sha256") != markdown_sha:
        return []
    return [("Market resolution check (draft)", draft.get("draft")),
            ("Resolution evidence (draft JSON)", draft.get("evidence"))]


def file_links(links):
    return "".join(f'<li><a href="{escape(Path(path).as_uri(), quote=True)}">{escape(label)}</a></li>'
                   for label, path in links if path)


def check(source, directory, config, record=None):
    """No network requests, AI calls, uploads, Git writes, or image existence checks."""
    record = record or {}
    raw = source.read_bytes()
    markdown_sha = sha(raw)
    errors, warnings = [], []
    draft = None
    scene_count = 0
    try:
        text = raw.decode("utf-8")
        if has_conflict_markers(text):
            errors.append("Unresolved merge conflict markers.")
        data = album_data(text)
        season, episode, ranking = identity(source, data)
        structural_errors, structural_warnings, scene_count = validate_structure(data)
        errors.extend(structural_errors)
        warnings.extend(structural_warnings)
        if not errors and uses_episode_credits(season, episode, ranking):
            saved_credits(data, season)
            scene = data["scenes"][3]
            if scene.get("slide_url") != CREDITS_PREVIEW or scene.get("slide_svg"):
                errors.append("Scene 4 needs the local supporter credits thumbnail.")
        expected = f"Power Rankings: Episode {episode}" if ranking else f"Episode {episode}"
        if not re.match(re.escape(expected) + r"(?:\s*:|$)", str(data.get("title", ""))):
            errors.append("Episode number in title does not match the album filename.")
        try:
            date = datetime.fromisoformat(str(data["date"]).replace("Z", "+00:00")).date()
            friendly = datetime.strptime(str(data["release_date"]), "%B %d, %Y").date()
            if date != friendly:
                errors.append("date and release_date disagree.")
        except (ValueError, KeyError, TypeError):
            errors.append("Release dates are missing or invalid.")
        if data.get("title") and data.get("narrated_by"):
            draft, has_thread = reddit_text(data, season, episode, ranking, config)
            if not has_thread:
                warnings.append(f"No Season {season} megathread configured; add its link to the Reddit draft.")
    except (ValueError, TypeError, yaml.YAMLError) as exc:
        errors.append(str(exc))
    review = record.get("terminology")
    if not review:
        warnings.append("No terminology review is recorded for this Markdown.")
    elif review.get("markdown_sha256") != markdown_sha:
        warnings.append("Markdown has changed since its terminology review; recheck terminology if narration or titles changed.")
    elif review.get("status") != "complete" or review.get("unresolved", 0):
        warnings.append(f"Terminology review: {review.get('status')}, {review.get('unresolved', 0)} unresolved passages.")
    briefs = record.get("power_rankings", {})
    if briefs and briefs.get("markdown_sha256") != markdown_sha:
        warnings.append("The power-ranking brief is for an older candidate. Refresh it for this Markdown.")
    elif briefs.get("status") in ("waiting", "incomplete"):
        warnings.append(briefs["message"])
    elif briefs.get("rejected"):
        warnings.append(f"{briefs['rejected']} Sol power-ranking briefs were withheld after citation validation.")
    predictions = record.get("predictions", {})
    if predictions and predictions.get("markdown_sha256") != markdown_sha:
        warnings.append("The prediction draft is for an older candidate. Refresh it for this Markdown.")
    elif predictions.get("status") == "incomplete":
        warnings.append(predictions["message"])
    elif predictions.get("rejected"):
        warnings.append(f"{predictions['rejected']} prediction items were withheld during validation.")
    if (predictions.get("status") == "draft" and predictions.get("markdown_sha256") == markdown_sha
            and predictions.get("evidence_risks")):
        warnings.append(f"{predictions['evidence_risks']} market questions depend on closing data that may be missing. "
                        "Review the flags and scene-based alternatives in the prediction draft.")
    resolution = record.get("market_resolution", {})
    if resolution.get("status") == "draft" and resolution.get("markdown_sha256") != markdown_sha:
        warnings.append("The market resolution draft is for an older candidate. Refresh it for this Markdown.")
    elif resolution.get("status") == "incomplete":
        warnings.append(resolution["message"])
    upload = record.get("supporters_upload")
    if upload and upload.get("status") != "uploaded":
        warnings.append("Supporters upload needs attention: " + upload.get("message", upload["status"]))
    if record.get("status") == "review":
        warnings.append("This is a revised candidate. Compare it with the website Markdown before applying it.")
    # Preserve each generated version so edited Reddit drafts are never overwritten.
    result = {"markdown": str(source), "sha256": markdown_sha, "errors": errors,
              "warnings": warnings, "scene_count": scene_count,
              "status": "errors" if errors else "review" if warnings else "passed"}
    links = ranker_links(briefs, markdown_sha) + prediction_links(predictions, markdown_sha)
    links.extend(resolution_links(resolution, markdown_sha))
    version = sha(json.dumps([result, draft, links] if links else [result, draft], sort_keys=True).encode())[:16]
    output = directory / "checks" / version
    atomic_json(output / "check.json", result)
    if draft is not None and not (output / "reddit.md").exists():
        write_text(output / "reddit.md", draft)
    items = "".join(f"<li>{escape(message)}</li>" for message in errors + warnings)
    body = (f"<h1>Check release: {escape(result['status'])}</h1><p>{scene_count} scenes. "
            "CDN image availability is not checked.</p><ul>" + items + "</ul>")
    if links:
        body += "<h2>Editorial drafts</h2><ul>" + file_links(links) + "</ul>"
    if draft is not None:
        body += ('<h2>Reddit post</h2><p><a href="reddit.md">Open Markdown</a> · '
                 'Select and copy the text below.</p><textarea readonly rows="17" style="width:100%">' +
                 escape((output / "reddit.md").read_text()) + '</textarea>')
    write_text(output / "check.html", page("Check release", body))
    return dict(result, report=str(output / "check.html"),
                reddit=str(output / "reddit.md") if draft is not None else None)


def page(title, body):
    return ('<!doctype html><meta charset="utf-8"><title>' + escape(title) + '</title>'
            '<style>body{font:16px/1.6 system-ui;max-width:960px;margin:40px auto;padding:0 20px}'
            'textarea{box-sizing:border-box;font:14px/1.6 monospace}a{overflow-wrap:anywhere}</style>' + body)


def save_folder(directory, record, config, config_path):
    directory.mkdir(parents=True, exist_ok=True)
    atomic_json(directory / "release.json", record)
    check = record.get("check", {})
    links = [("Website Markdown", record.get("website_markdown")),
             ("Markdown to review", record.get("markdown")), ("Original source", record.get("source_copy")),
             ("Supporters SVG", record.get("supporters")),
             ("Terminology review", record.get("terminology", {}).get("report")),
             ("Supporters upload", record.get("supporters_upload", {}).get("report")),
             ("Release check", check.get("report")),
             ("Reddit Markdown", check.get("reddit"))]
    briefs = record.get("power_rankings", {})
    links.extend(ranker_links(briefs, check.get("sha256")))
    links.extend(prediction_links(record.get("predictions", {}), check.get("sha256")))
    links.extend(resolution_links(record.get("market_resolution", {}), check.get("sha256")))
    approval = market_setup.latest_approval(directory)
    setup_issue = ""
    reviewed = False
    if approval:
        links.append(("Approved market wording (draft JSON)", str(approval)))
        try:
            setup_path, setup = market_setup.prepare(directory)
            reviewed = setup["review"]["status"] == "reviewed"
            preview = setup_path.with_name("review.html")
            write_text(preview, page("Market setup draft", market_setup.preview_body(setup, setup_path)))
            review_action = directory / "Review market setup.command"
            command = [str(Path(sys.executable).absolute()), str(Path(__file__).with_name("intake.py")),
                       "review-market-setup", str(directory), "--config", str(config_path)]
            write_text(review_action, "#!/bin/sh\nexec " + shlex.join(command) + "\n")
            review_action.chmod(0o755)
            links.extend([("Market setup preview (draft)", str(preview)),
                          ("Market setup JSON (draft)", str(setup_path)),
                          ("Record editor review", str(review_action))])
        except (OSError, KeyError, TypeError, ValueError, AttributeError):
            setup_issue = "<p>Market setup could not be prepared. Check the saved approval and run the release check again.</p>"
    prediction = record.get("predictions", {})
    if prediction.get("markets") and prediction_links(prediction, check.get("sha256")):
        approval_action = directory / "Approve market questions.command"
        command = [str(Path(sys.executable).absolute()), str(Path(__file__).with_name("intake.py")),
                   "approve-markets", str(directory), "--config", str(config_path)]
        write_text(approval_action, "#!/bin/sh\nexec " + shlex.join(command) + "\n")
        approval_action.chmod(0o755)
        links.append(("Approve market questions", str(approval_action)))
    if reviewed or record.get("market_resolution", {}).get("approved"):
        action = directory / "Stage Exchange.command"
        command = [config.get("node", "node"), str(Path(__file__).with_name("stage-exchange.mjs")),
                   "--interactive", str(directory)]
        write_text(action, "#!/bin/sh\nexec " + shlex.join(command) + "\n")
        action.chmod(0o755)
        links.append(("Stage questions or results in the local Exchange", str(action)))
    body = f"<h1>{escape(record.get('release', directory.name))}</h1><ul>"
    body += file_links(links)
    body += "</ul>" + setup_issue + "<p>Double-click <b>Check release.command</b> in this folder after editing the Markdown to refresh the check and Reddit draft.</p>"
    if briefs.get("status") in ("waiting", "incomplete") and briefs.get("markdown_sha256") == check.get("sha256"):
        body += f"<p><strong>Power-ranking brief</strong> · {escape(briefs['message'])}</p>"
    write_text(directory / "index.html", page("CBR release", body))
    command = [str(Path(sys.executable).absolute()), str(Path(__file__).with_name("intake.py")),
               "check", str(directory), "--config", str(config_path), "--open"]
    action = directory / "Check release.command"
    write_text(action, "#!/bin/sh\nexec " + shlex.join(command) + "\n")
    action.chmod(0o755)
    shortcuts = {"Reddit.md": record.get("check", {}).get("reddit"),
                 "Check release.html": record.get("check", {}).get("report")}
    for name, destination in shortcuts.items():
        link = directory / name
        if link.is_symlink():
            link.unlink()
        if destination and not link.exists():
            link.symlink_to(destination)
    website = record.get("website_markdown")
    if website:
        link = directory / Path(website).name
        if not link.exists() and not link.is_symlink():
            link.symlink_to(website)
