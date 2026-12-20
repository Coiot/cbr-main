# Release inbox

Drop a Google Docs narration `.html` or `.zip` into
`~/CBRX/Narration/Inbox`. Keep the descriptive download filename; spaces and
browser-added duplicate suffixes are supported. ZIPs do not need to be extracted.

Within about 30 seconds, the background job prepares the release. Supporters
fetching can take longer. macOS notifications and `npm run releases:status` show
the output paths and any errors.

## Your release routine

1. Move the downloaded narration into Inbox.
2. Review the generated Markdown in `src/albums/sN/EpisodeN.md` or
   `src/albums/pr/sNprN.md`.
3. Adjust custom image URLs, cover selection, titles, and other editorial details.
   The converter retains standard image naming, episode cover scene 06, PR cover
   scene 01, and episode supporters scene 04.
4. Open `~/CBRX/Narration/Releases/sN-epN/index.html` for the source narration,
   website Markdown, terminology review, and Reddit draft. Power rankings use
   `sN-prN`. Upload your scene images as usual. Starting with Season 5 Episode 42,
   regular episodes need no image or upload for Scene 4.
5. Double-click `Check release.command` in that folder after editorial changes.
   Review its report and copy `Reddit.md`, then preview, commit, and publish using
   your normal workflow.

Release dates use the input file's macOS creation date (normally its download
date), or first-seen date when unavailable. Check this when importing an older
download. Season detection uses headings/filename and otherwise the latest
season directory in the website. The completion report identifies the selected
release. Metadata missing from the source must be corrected before retrying.

Existing albums are never replaced. Revised documents go into
`~/CBRX/Narration/Releases/<release>/revisions/<hash>/` for you to compare and copy
into place. Revised episodes reuse the original supporter credits. Successful inputs move
to `~/CBRX/Narration/Archive`; failed inputs stay in Inbox. Identical downloads
are archived without regenerating files or reversing your edits. A release
whose generated Markdown already matches is treated as already prepared.

The release folder retains a source copy and links to the website Markdown rather
than creating a second editable copy. Older Archive, Review, and Downloads files
remain where they are; duplicate imports are not reprocessed to migrate them.

## Scene 4 credits

From Season 5 Episode 42 onward, the first import reads all pages of the public
supporter directory using the same filters as `/support/`. The episode Markdown
stores the season and each public name, favourite civ and published showcase ID
under `supporter_credits`. The reader renders this list locally. The shared
`/supporter-credits.svg` is only a thumbnail. Keep both fields with the narration
when reviewing an edit. Power rankings still use ordinary scene images.

A revision reads the credits from the original album. A rebuild or a visit to
the episode never refreshes them. Unpublishing a showcase may make its saved
link unavailable. An unsuccessful or empty directory response stops the first
import. Check connectivity and use `npm run releases:retry` with the source path.
If a revision has missing or damaged credits, restore them from the original file.

Earlier regular episodes retain their supporter SVG workflow. The first SVG
sits in the release folder and revised candidates keep theirs beside their
reports. Only these SVGs upload automatically. The existing Bunny
profile, checksum verification, and upload lock are reused. Existing remote names
are skipped: use the Finder uploader to approve a replacement and purge its cache.
Failed or uncertain uploads leave the local release intact and appear in the check
report. Retry with the Finder uploader; importing a duplicate does not retry uploads.
The check records the automatic attempt, not the current CDN state.

The automation does not run Git writes. It stages supporters generation in
temporary files, so it does not alter the shared site supporters SVG. An ordinary
`npm run build:supporters` still behaves as before and does not upload automatically.

## Check release and Reddit draft

```sh
npm run releases:check -- src/albums/s5/Episode35.md --open
# Or use the release folder (checks its current candidate):
npm run releases:check -- "$HOME/CBRX/Narration/Releases/s5-ep35" --open
```

The check validates required metadata, matching dates and album identity, and
consecutive scene numbers. Empty scene text, reused image URLs, incomplete or
outdated terminology reviews, revision candidates, and automatic supporters upload
issues are flagged for review. It makes no network or AI requests and does not
check whether any image or cover is available on the CDN. Warnings do not block
draft generation; structural errors exit with code 1.

The generated Reddit Markdown follows the release title and narrator in the
current Markdown, with the season/episode album URL, Ko-Fi link, and Season 5
megathread. Other seasons need a `season_megathreads` mapping in the automation
config (season numbers as string keys, HTTPS links as values); an unknown season
gets a warning and no incorrect megathread link. Each changed check gets a new
`checks/<hash>/` folder. Hand-edited Reddit drafts are preserved when rerunning the
same check. `Reddit.md` and `Check release.html` shortcuts point to the latest
outputs. Nothing posts to Reddit automatically.

## Setup and operation

Run these commands from the website repository with its Node 20.19–22.x
environment active and npm dependencies installed:

```sh
npm run releases:setup
npm run releases:status
npm run releases:scan
npm run releases:retry -- "$HOME/CBRX/Narration/Inbox/Episode 35 Narration.zip"
npm run releases:test
npm run releases:uninstall
```

Setup creates `.venv-release`, installs the Python requirements, and installs the
current user's `tv.civbattleroyale.release-inbox` LaunchAgent. It runs every 15
seconds while logged in, including after login, without needing a terminal.
The first scan observes a file; a later scan processes it once unchanged for at
least 10 seconds. Downloads outside Inbox are not processed.

Each completed import opens its release folder in Finder after the source has
been archived. The folder contains the candidate and links to the review
reports and drafts. Set `open_release_in_finder` to `false` in `config.json`
to turn off automatic folder opening.

Setup records explicit Python, Node, and repository paths. Run setup again after
moving the repository or replacing the selected Node installation. Existing
history is preserved. Uninstall removes only the background job.

Configuration, state, and logs are in `~/CBRX/Narration/Automation/`. Set
`notifications` to `false` in `config.json` to silence notifications. Detailed
history is in `state.json`; startup errors appear in `intake-error.log`.
No credentials are copied into these files. New Scene 4 credits use the site's
public Supabase configuration. Only the legacy SVG generator needs the existing
`.env.supporters` credentials (see `scripts/supporters/README.md`). If it fails, fix connectivity/configuration
and use the retry command. Errors do not trigger automatic repeated requests.

For alternate folders, setup accepts `--narration-dir` and `--downloads-dir`.
Manual scan/retry/status commands then need
`--config /path/to/Narration/Automation/config.json`; the installed job already
uses that path. Do not place unrelated HTML in Inbox. Archives containing
multiple narration documents need the intended HTML placed in Inbox separately.

The legacy SVG generator also accepts explicit episode numbers for manual use.

```sh
SUPPORTERS_SEASON=5 SUPPORTERS_EPISODE=35 npm run build:supporters
```

The original `CBRX Narration Converter.py` remains available. The maintained
automation copy is `scripts/releases/converter.py`; update that copy when
changing automated conversion behavior.

## Searchable history pilot

Run `npm run releases:history` and open
[CBRX History](http://127.0.0.1:8794/). The loopback preview searches the local
Season 5 Episode 40–42 narration. Use the episode selector for the last episode
you have finished. Search, model context, and returned excerpts all use that
inclusive limit. Scene links open the corresponding positions in the public
reader.

The preview uses GPT-6.2 Sol and the release API credential and project. Sol
selects excerpts from eligible scenes. The server returns the original archive
wording and creates the scene links itself. Usage and request IDs appear in the
terminal. Restart the preview after editing the archive sources to refresh the
in-memory search index.

## Continuity review

Continuity review compares a published Season 5 episode's narration with dated
records from the public map through that episode's endpoint. It writes a new
JSON report with quoted claims, cited events, and API usage for editorial review.
Use the same API credential and project ID as the terminology reviewer.

```sh
npm run releases:continuity -- 41 --report /tmp/cbrx-episode-41.json
npm run releases:continuity -- 41 --model gpt-6.3-astra --report /tmp/cbrx-episode-41-astra.json
npm run releases:continuity -- 42 --regressions --report /tmp/cbrx-city-name-regressions.json
```

GPT-6.2 Sol is the continuity default. The JSON fields `verified_quote` and
`valid_references` verify the quote and citation IDs. Read the actual evidence
before adopting a finding, especially for same-turn captures or reused names.

## Power-ranking briefs

New episode imports also draft a power-ranking review with GPT-6.2 Sol using
the CBRX Reviewer connection in `.env.releases`. The baseline is the most
recent earlier ranking from the live archive for that season. A locally staged
ranking can join the baseline after it appears in the live archive. A season
with no published prior ranking shows a waiting status in the release folder.

The release folder and **Check release.html** link to the draft Markdown and
its cited evidence under `power-rankings/<version>/`. Sol sees the current
narration candidate after terminology review, the published ranking scenes, and
matching public map stats when available. Each brief carries an exact episode
scene link with a checked narration excerpt or a published turn-stat citation.
Scene links for an Inbox candidate target the public reader once that episode is
published. Missing stat samples remain unknown. The current public map stats
source covers Season 5, and later seasons can be reviewed from narration.

The versioned `briefs.json` records the candidate's Markdown digest, prior
ranking, evidence, and open questions. Editors can reuse that evidence for
prediction copy or market setup. The file has draft status. Market settlement
uses the exchange's official rankings and stats.
The automation saves both draft files locally in the release folder.

Refresh a draft after editing the narration, after the prior ranking is
published, or after a failed request:

```sh
npm run releases:power-rankings -- "$HOME/CBRX/Narration/Releases/s6-ep1"
```

An identical candidate and evidence packet reuses its draft. Changed inputs
create a new folder, preserving prior drafts and edits. Unavailable briefs or
invalid citations appear in the release check while the episode proceeds
through intake. API usage and request IDs are logged in
`~/CBRX/Narration/Automation/power-ranking-usage/`.

## Prediction drafts and market questions

Inbox episode reviews also use GPT-6.2 Sol to draft preview copy and proposed
play-credit questions. The source packet contains the reviewed episode narration
and its published closing stats where available. A matching power-ranking draft
can suggest topics. Every paragraph and question needs a verified scene excerpt
or a reference to the exact stat snapshot. Later episodes and later turns stay
outside the source packet.

The release folder and **Check release.html** link to the local Markdown and
evidence JSON under `predictions/<version>/`. Questions cover the next episode
of the same season and include Yes, No, and Void conditions for editor review.
Scene-based questions are the default. When a proposed question needs closing
stats or final map ownership, a cited scene-based replacement takes its place.
The earlier proposal stays visible with its evidence warning.

Before the next narration arrives, double-click **Approve market
questions.command** in the release folder and enter the numbers to keep.
Approval saves the exact wording and Yes, No, and Void rules for the selected
questions as a versioned local draft. To change the selection before intake,
approve the full revised list. The terminal equivalent is:

```sh
npm run releases:approve-markets -- "$HOME/CBRX/Narration/Releases/s6-ep1" --questions 1 3
```
Drafts have no connection to live market creation or settlement. The draft can
still be generated in a new season before any power rankings have been published.

Refresh the prediction draft after editing the candidate or after a failed request:

```sh
npm run releases:predictions -- "$HOME/CBRX/Narration/Releases/s6-ep1"
```

Identical evidence reuses the saved draft and preserves edits. Changed evidence
creates a new version. Usage is recorded under `Automation/prediction-usage/`.

## Draft market setup

Approving a slate creates a versioned setup JSON and preview in
`market-setup/<version>/` inside the release folder. Each entry carries the
approved question number, exact wording, Yes, No and Void rules, and opening
scene citations for the next episode. The release index links to both drafts.

Editors can open the preview directly or load the setup JSON under **Drafts**
at `/labs/prediction-market/?editor=1` on the local development server. Use **Review market
setup.command** in the release folder, or `npm run releases:review-market-setup --
<release-folder>`, to record editor review for the displayed approval version.
An updated approval creates a fresh draft pending its own review. Both pending
and reviewed setups retain draft status. This workflow prepares play-credit
market definitions for editorial handoff.

After opening a reviewed setup in the lab, use **Choose resolution JSON** to
attach the following episode's approved `market-resolution` draft. The preview
checks the approval digest, season, question wording, and all settlement rules.
It displays each draft outcome and its exact scene or endpoint-stat links.
Season openers use their own season's setup sequence.

## Local Exchange reader

Open `/labs/prediction-market/` on the loopback development server. Markets
is the free prediction view. Trading has a separate Season 5 replay wallet.
Editor file previews stay separate and cannot change the reader's schedule.

This rehearsal uses a private, gitignored `.tools/exchange/schedule.json`.
Place copies of the reviewed setup JSON and the matching resolution JSON in
that same folder. Use filenames without subdirectories. The example below
uses simulated dates and withholds results during a publication delay.

```json
{
  "status": "draft",
  "season": 6,
  "episodes": [
    { "episode": "2", "releasedAt": "2026-12-16T00:00:00Z", "setup": "s6-2-setup.json" },
    { "episode": "3", "scheduledAt": "2026-12-23T00:00:00Z", "resolution": "s6-3-resolution.json" }
  ]
}
```

Keep entries in episode order within one season. Set `releasedAt` on Episode 3
to its confirmed UTC publication time to show the results. A future value
simulates an automatic release during a rehearsal. Leave it absent during a
delay. The server locks picks at 00:00 UTC on the scheduled release day even
if publication comes later. Neither importing a narration nor attaching
answers counts as a release. If the episode is out and the resolution is still
pending, omit `resolution` until the matching file is ready.

To open the next round, add its reviewed `setup` on Episode 3 and append the
Episode 4 schedule. The reader shows the current markets and the latest
released results. In Results, the episode selector also shows earlier rounds
from the same season and restores each browser's original picks. Keep past
schedule entries and their matching files in place for that history.
Optional `topics` map approved question numbers to short
card headings. The browser stores an anonymous ID. Local picks in
`.tools/exchange/picks/` are specific to that ID, season, episode and approval.
There is no connection to live settlement, publication or reader accounts.

## Market resolution checks

When a narration arrives, Inbox checks the preceding release's last approval
saved before that arrival. It checks that selected slate using the approved
wording and rules, even if predictions were regenerated. With no timely
approval, the resolution check uses the saved questions as a provisional slate.
It uses the saved Yes, No, and Void rules,
the incoming episode's exact scenes, and its official closing stats where
available. Missing required stats and insufficient evidence produce Void.
A gap in the episode sequence or an absent prior draft skips the check.

Find the draft Markdown and evidence JSON under `market-resolution/<version>/`
in the new episode's release folder. The release index and check report link to
both files. Sol assists with evidence review. These files are editorial drafts
and have no connection to live settlement. To refresh after an edit or when the
official stats become available, run:

```sh
.venv-release/bin/python scripts/releases/intake.py market-resolution "$HOME/CBRX/Narration/Releases/s6-ep2"
```

Usage is recorded under `Automation/market-resolution-usage/`.

## Context-aware terminology review

New imports check `scene_title` and `narration` for whole-word uses of part,
parts, mark, marks, and Mk. The OpenAI review identifies clear release references
and the importer replaces only those exact words with episode or season.
Capitalization, plurals, and possessives are preserved. Historical Mark I/II
names, ordinary meanings, and uncertain cases are retained. Links and HTML
attributes are excluded; words spanning markup/entities are flagged for manual
editing. The model cannot rewrite sentences or other fields.

Casual installment references follow the same rule as formal episode titles:
“next part”, “this part”, “15 parts”, and “in a few parts” become episode/episodes
when discussing the show, including in power rankings. Ordinary uses such as
“thanks in part”, “part of the world”, and “mark the death” stay unchanged.
“Launch a part two against” can refer to a second in-game confrontation,
and “Mark is our guest narrator” names a person. Both usages are preserved.
Every candidate includes its own marked target sentence so decisions and reasons
refer to that occurrence, even when a scene contains several uses of the word.
Numbered scene headings such as “Valhalla (Part 1)” and “Stats (part 2)” keep
their segment numbering. Scene headings that explicitly name a CBRX release,
such as “Previously on CBRX Season 5, Part 41”, use episode terminology.

To enable AI review, set `OPENAI_API_KEY` in the gitignored `.env.releases` file
in the repository root (setup creates an empty template). You can also copy
`.env.releases.example` there if needed. Enter the key locally, not in chat or
Git. This file is read on every job, so the background job needs no restart.
The optional `CBR_TERMINOLOGY_MODEL` setting defaults to
`gpt-6.3-astra` with low reasoning effort. Set `OPENAI_PROJECT_ID` to the CBRX Reviewer project
ID to route requests explicitly. Set `OPENAI_ORG_ID` if the credential needs an
organization selector. Environment variables take precedence over the file.
Only simple literal KEY=value entries are supported, with optional quotes and
comments; shell expansion is never performed.

Candidate scene text and release identity are sent to the OpenAI API, which has
its own usage charges. Releases without candidate terms make no API request.
Requests use structured decisions, no tools, and `store: false`; narration is
treated as data rather than instructions. Each request has a 30-second timeout
and one retry for transient errors. Oversized reviews (over 150 occurrences or
180,000 serialized characters) produce a manual-review report instead.

Each review or forced evaluation writes a JSON usage record under
`~/CBRX/Narration/Automation/terminology-usage/`. The record includes the model,
project, outcome, cache status, and each HTTP attempt's request IDs and available
token counts. Cache hits and skipped reviews have an empty request list unless
the same run needed a separate evaluation request. Logs exclude the API key,
prompt, and narration body.

Before automatic changes are permitted, the selected model must pass the labeled
cases in `terminology_examples.json`. This evaluation runs automatically on the
first review with a key, and again after the project, model, prompt, or policy changes.
It must match every labeled decision, including all clear corrections and the
explicitly uncertain examples. The examples include the missed Season 5 PR34
references and similar ordinary usages. This is a regression check,
not a guarantee that the model will never misclassify a new sentence. Review the
correction report before publishing. A failed evaluation is remembered until you
explicitly re-run it:

```sh
npm run releases:terminology-eval
```

Reports live inside `~/CBRX/Narration/Releases/<release>/`, under the import's
revision folder or a `terminology-<hash>/` folder for manual rechecks:

- `terminology.html` lists automatic corrections and uncertain passages, with
  scene numbers, field names, context, and explanations.
- `terminology.json` contains all decisions, including preserved usages.

The release notification and `releases:status` include counts and a report path.
If the key is absent, the API fails, the evaluation fails, or any response is
invalid, the release is generated without terminology changes and the report
says **AI review incomplete**. Fix the issue and recheck the generated file:

```sh
npm run releases:terminology -- src/albums/s5/Episode35.md
```

This command preserves the supplied file and writes a corrected candidate beside
its report in the release folder, only when corrections are needed. Compare and apply that
candidate manually. It does not rebuild supporters or publish anything. It exits
with code 1 when the AI review is incomplete and code 0 for a complete review,
even if some passages still need your judgment. It accepts `--config` for an
alternate Narration directory just like the other intake commands.

Successful decisions are cached in `Automation/terminology-cache` using content,
release context, model, prompt, and policy. Policy v2 bypasses old cached decisions
and requires a fresh evaluation. Corrected imports retain the original duplicate
protection. Adding a key or upgrading the checker does not retroactively reprocess
archived documents; use the explicit recheck command for those releases.
