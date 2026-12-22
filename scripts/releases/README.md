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

Free predictions and optional play-credit trades share the same questions,
deadline and resolution rules.

### Four weekly questions from Season 6 turn logs and stats

Save these three files together under `~/CBRX/Narration/Releases/s6-epN/notifications/`
before reviewing the episode. Choose the same playthrough in both exporters.

- `window.json` gives the inclusive turn bounds. For example, use
  `{"season":6,"episode":"2","first_turn":31,"last_turn":54}` for Episode 2.
- `events.jsonl` is the selected Notification Logger world event export.
- `history.jsonl` is the corresponding InfoAddict player history export.

Use the same game and selected timeline in each tool from one episode to the
next. The tools number their timelines independently. Keep the previous
episode’s last turn immediately before the new episode’s first turn.

Inbox freezes four questions before the following episode. Earlier approvals
from the same playthrough help rotate civilizations, matchups and metrics.
Only the opening episode supplies the scenes, turn log and stats. No model
call is needed.

1. **On the map** uses a recent founding or capture to set a closing city-count
   target. Both rivals need at least one city when picks open. The latest
   city census takes precedence over stale counts for eligibility. A revived
   civilization can qualify again once it holds a city. Rivalries count distinct
   captured sites across all fronts. A complete log also allows a contested
   city to appear in City watch.
2. **Stat race** asks whether a narrow lead holds or changes hands. Races
   rotate through military strength, science, production, game score and
   culture. The named civilization must finish strictly ahead.
3. **Spotlight** asks one civilization to reach a milestone, break into a
   top group or defend its position. Tied scores share a rank. The published
   standings count active civilizations and exclude the observer.
4. **Head to head** compares net city growth, asks a trailing civilization
   to narrow its deficit, or awards a win for leading in two of three stats.
   Each question says whether matching a rival is enough.

With a complete city census, the same four slots can switch to endgame
questions. This happens when a civilization with cities knows at least 120
technologies, or when 2–18 civilizations still hold cities from a roster of
at least 24. Only information available at draft time triggers the change.

Last stand and Last empire check ownership at the close, including revivals.
City share and City duel use closing city counts. A combined city-loss target
can replace a stat race when the last two empires are far apart. The Season 5
map also supports original capitals. The Season 6 exports lack that field.
Tech tree asks about reaching a known technology count during the episode.
A recorded high can confirm Yes. A No requires a closing reading. Reaching
125 alone does not establish that the tree is complete.

An explicit elimination can confirm zero cities until a revival. Missing
rows alone never prove elimination. An eliminated civilization's missing
economic or military readings remain unknown.

If a file is missing from a partial export, the timelines conflict or four
supported questions cannot be drafted, Inbox flags the check as incomplete.
Refresh with `releases:predictions` after fixing the inputs. Review and approve
the questions as usual. Later edits to the exports leave that approval intact.
The next release needs its own matching exports to settle these questions.
A missing pair leaves the check pending. The release itself can still proceed.

### Narration drafts

If neither JSONL export is present, Inbox uses GPT-6.2 Sol to draft preview
copy and questions from the episode. Each import checks the current
narration for developing events such as sieges, peace talks, settlement races
and wonder construction. The model sees episode scenes, event hints, matching
ranker topics when available and the preceding approval’s question wording.
The published closing statistics service currently
covers Season 5. Supporter credits, scenes that explicitly reference a later
episode and future turns stay outside the evidence window.

Each proposal needs named subjects in cited scenes, a case for each side
and a visible way to resolve the question. The review filters duplicate
wording and competing questions on the same front. It recommends a mix of
topics, civilizations and scenes, giving extra weight to corroborating
evidence. Start with the first three suggestions when there are several.
Editors choose the final order. The first approved question leads **This Week**.

The release folder and **Check release.html** link to the local Markdown and
evidence JSON under `predictions/<version>/`. Questions cover the next episode
of the same season and include Yes, No, and Void conditions for editor review.
In this mode, when a proposed question needs closing
stats or final map ownership, a cited scene-based replacement takes its place.
The earlier proposal stays visible with its evidence warning.

### Reviewing and approving questions

Before the next narration arrives, double-click **Approve market
questions.command** in the release folder and enter the numbers to keep.
Approval saves the exact wording and Yes, No, and Void rules for the selected
questions as a versioned local draft. To change the selection before intake,
approve the full revised list. The terminal equivalent is:

```sh
npm run releases:approve-markets -- "$HOME/CBRX/Narration/Releases/s6-ep1" --questions 1 3
```

Drafting and approval leave the reader schedule unchanged. A season opener
can generate questions before the first power rankings.

Refresh the prediction draft after editing the candidate or after a failed request:

```sh
npm run releases:predictions -- "$HOME/CBRX/Narration/Releases/s6-ep1"
```

Identical evidence reuses the saved draft and preserves edits. Changed evidence
creates a new version. Usage is recorded under `Automation/prediction-usage/`.

### Optional CSV hints for narration drafts

To use the local NotificationParser exports, place one or more of
`notifications_cityCaptured.csv`, `notifications_wars.csv` and
`notifications_peace.csv` in the release folder’s `notifications/` directory.
Keep the original headers. Supply `notifications/window.json` for the same
season and episode with the inclusive range of turns covered by the narration.
For example, a fictional Season 6 Episode 2 spans turns 31 through 54.

```json
{"season":6,"episode":"2","first_turn":31,"last_turn":54}
```

If the exports arrive after intake, rerun `releases:predictions` on the folder.
A matching captured city or pair of rivals can move an already cited proposal
up the list. The draft marks these local matches. A missing or mismatched window
disables this step. Each CSV has a 1 MiB limit. Local exports stay out of the
model request, reader data and settlement. Changing only the exports reuses
the cached model response and leaves earlier approvals intact.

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
It displays each draft outcome with scene links, turn records or closing stats.
Season openers use their own season's setup sequence.

## Local Exchange reader

Open `/labs/prediction-market/` on the loopback development server for the
weekly overview. **This Week** starts the local Season 5 clock for a new reader.
It features a prediction before release, a single civilization vote for 72
hours after release, then the ranking comparison for a day when available.
Fantasy Draft gets the next 24 hours on This Week, followed by predictions
until release. In **My profile**, open **Replay schedule** and choose
**Skip to draft day** to try the Episode 36 team selection.
The finale brings back Community Awards and Season Recap. To try another
stage, open your reader profile, then skip ahead in the replay header.

Fantasy Draft is optional. Saving a first team enters that reader in the
season game. Choose a starter trio based on last week’s points within the
12-credit roster limit or build a team. Returning teams carry over automatically.
One swap and a fresh captain choice are available before release. Both gains
and losses count twice for the captain. Drafting never spends market credits.
The replay’s **Play as**
selection follows the current tab. Ranking drafts are shared in this browser.

**Markets** includes scheduled picks (`?view=markets`), their results
(`?view=results`), and Season 5 replay markets (`?view=trading`).
Both seasons offer a free answer and optional play-credit trades on the same
binary question. Each scheduled market opens on release. Free picks, buys
and sales close together on the server clock. Picking or changing an answer
never places a trade. The Season 5 replay has its own wallet and manual
settlement. Editor file previews leave the reader schedule unchanged.

Scheduled wallets start with 1,000 play credits per season and browser.
Prices move with confirmed orders across readers on the same server. The
ticket shows the cost of the whole order. The server rechecks price, funds,
shares, approval and deadline before accepting it. A winning share pays 100
credits and a losing share pays zero. A Void refunds the remaining cost of
unsold shares. Prior sales stand. Wallet history lists sales, payouts and
refunds. Results count free picks separately from net trading gains.

### Replaying Season 5

Choose **Season 5 · Weekly** in Markets or open
`/labs/prediction-market/?view=markets&season=5&format=weekly&episode=2`.
The episode selector and arrows cover all 41 rounds from Episode 2 through 42.
Episode 00 introduces the cast. Episode 1 supplies the first closing stats and
turn log, so the first set of four questions predicts Episode 2.
Free picks and 1,000 play credits are separate for each reader, format, episode
and attempt. **Reveal results** locks that attempt and settles shares.
**Replay episode** starts fresh. Results stay off the reader API until reveal.

Replay both formats without a model call from the project root. The baseline
uses the original three-question selector and its original scoring rules.

```sh
npm run releases:replay-markets -- --weekly --first 1 --last 42 --baseline
npm run releases:replay-markets -- --weekly --first 1 --last 42
```

The command pins the public Season 5 timeline and reads one statistics snapshot
per closing turn, reusing cached files. Each slate is saved before the next
episode is scored. The rotation uses all earlier selections, so use the
complete run for the season archive.

Review `season5-three.json` and `season5-weekly.json` under
`.tools/exchange/replay-s5-1-42/`. The commands leave reader attempts,
schedules and the frozen copies in `scripts/releases/` unchanged. Markets
reads the frozen four-question archive. The three-question copy is for
the comparison only.

Rebuild the [week-by-week report](../../design-review/community-season/season5-weekly-markets.md)
and [interactive results](../../design-review/community-season/previews/season5.html)
from the two frozen archives and matching cached timeline. Both contain spoilers.
Keep the results gallery separate from the playable reader.

```sh
.venv-release/bin/python scripts/releases/weekly_report.py \
  --output design-review/community-season/season5-weekly-markets.md \
  --preview-data design-review/community-season/previews/season5-data.js
```

The archived log has gaps. Rivalries require recorded sites for both sides.
The four-question rotation skips City watch when the opening log is incomplete.
A missing closing reading always means Void. The report counts each civilization
once per week and excludes city names, the observer and names appearing only
in the outcome. The replay measures historical coverage. The same season
informed the design of the rotation.

#### Endgame replay and evidence review

After the full four-question run, replay the season with the endgame rotation.
Use the checked-in public counts in `season5-observations.json`. The second
command checks the 16 original Voids separately, then rebuilds the
[review](../../design-review/community-season/season5-endgame.md), the gallery
data and the seven changed rounds in `season5-endgame.json`. Earlier rounds
reuse the frozen weekly questions. Original results, credits and refunds stay
unchanged.

```sh
npm run releases:replay-markets -- --weekly --first 1 --last 42 --endgame
.venv-release/bin/python scripts/releases/season5_endgame.py
```

Open **Season 5 · Endgame** in [Markets](http://127.0.0.1:8172/labs/prediction-market/?view=markets&season=5&format=endgame&episode=42)
or compare the [results with spoilers](http://127.0.0.1:8173/season5.html?review=endgame#42)
when the local gallery is running. The three supported answers on the original
questions overlap with the improvements from the new selection.

To verify the observations offline, use the matching published map release
package. The extractor checks its digest and timeline before reading the city
markers, original capitals and native turn series. Keep the package local.

```sh
node scripts/releases/season5-observations.mjs \
  .tools/exchange/replay-s5-1-42/timeline.json /path/to/matching-release.json \
  > .tools/season5-observations.json
cmp .tools/season5-observations.json scripts/releases/season5-observations.json
```

#### Turn-by-turn ownership review

Open [Season 5 · Prior map picks](http://127.0.0.1:8172/labs/prediction-market/?view=markets&season=5&format=map&episode=11)
for all 41 rounds. The four shortcuts jump to Episodes 11, 27, 29 and 33.
[Desktop and phone previews](http://127.0.0.1:8173/?preview=map-checks) include spoilers.
Rebuild the [comparison](../../design-review/community-season/season5-map.md)
from the pinned observations after caching the weekly replay.

```sh
npm run releases:replay-markets -- --weekly --first 1 --last 42 --map-check
.venv-release/bin/python scripts/releases/season5_map.py
```

The map replay includes the endgame rotation. It keeps the rivalries and tie
rules and changes the evidence needed for a zero. Each named site counts once
per captor. A capture notice is still required for a positive score. If one
side has no notices, both rivals' logged sites must match the distinct sites
gained on the map. Check transient ownership as well as end-of-turn changes,
and exclude founding, rebuilding and changes to borders. A mismatch leaves
the question Void. This tests recorded play in an archive with known gaps.

In this release the native city census on turn T precedes the ownership events
on T. Compare it to the preceding map frame. Stop accepting missing samples
unless a zero was observed in the window and the map still shows no cities.
A missing turn, map warning or conflicting census prevents a zero ruling.
To reproduce the offline check with the same local release package, run

```sh
node scripts/releases/season5-observations.mjs \
  .tools/exchange/replay-s5-1-42/timeline.json /path/to/matching-release.json \
  --ownership > .tools/season5-ownership.json
cmp .tools/season5-ownership.json scripts/releases/season5-ownership.json
```

The generator checks the timeline and observation digests. The comparison
checks every unchanged pick against the frozen weekly and endgame files.
`season5-map.json` references those rounds by draft and stores only the
revised rivalries. The local server uses a separate attempt and wallet.

#### Active rivals

Open [Season 5 · Map replay](http://127.0.0.1:8172/labs/prediction-market/?view=markets&season=5&format=active&episode=33).
The Updated weeks buttons jump to rounds where the prompts changed.
Compare picks shows only the earlier and current wording. Each rivalry lists
cities held on the opening map and distinct sites captured in that episode.

The previous commands reproduce the archived rotations. After the full map
check, regenerate the current rotation in chronological order and audit the
[changes and eligibility records](../../design-review/community-season/season5-active.md).

```sh
npm run releases:replay-markets -- --weekly --first 1 --last 42 --active-rivals
.venv-release/bin/python scripts/releases/season5_active.py
```

The comparison checks the original map run against the frozen archives and
verifies both rivals' city counts at each opening turn. It writes only revised
slots and opening rivalry data to `season5-active.json`. The local reader
keeps this replay's attempts and credits separate from the earlier run.
The same eligibility filter applies to new Season 6 drafts using the closing
export from the episode that supplies the picks.

#### How competitive were the picks?

Open the [local comparison](../../design-review/community-season/previews/competition.html)
or [inspect Episode 29](http://127.0.0.1:8173/competition.html#episode=29&run=competitive).
**Original** is the active-rivals replay above. **Revised** is an opt-in Season 5
experiment. It keeps the four slots and settlement rules. It changes the
opening selection priorities for closing gaps, best of three and standings,
and adjusts milestone targets to typical recent growth. In the endgame it
skips city thresholds when the opening map and economic snapshot disagree.
It does not change Season 6 drafts.

After reproducing the full active-rivals run above, use the same published
Season 5 map release that supplied the timeline, including its statistics.

```sh
npm run releases:replay-markets -- --weekly --first 1 --last 42 --competitive
.venv-release/bin/python scripts/releases/season5_competition.py /path/to/matching-release.json --preview
```

The generator sees up to three prior snapshots and the opening snapshot,
then freezes each slate before scoring. The separate audit verifies the
release digest and reconstructs the answers from individual turns. It writes
two local reports under `.tools/exchange/replay-s5-1-42`. The optional
`--preview` refreshes the derived review data only after both full runs settle.
The HTML and its sibling data file can be opened directly.

The review counts each finish once. It also estimates predictability from
three prior weekly moves. These estimates overlap the finish categories.
No player forecasts or prices were available for this replay. See the
expandable methodology for thresholds and exclusions. Both design and
evaluation used Season 5, so validate on new releases before promotion.

#### Replacing Front line

Open [Season 5 · Map contests](http://127.0.0.1:8172/labs/prediction-market/?view=markets&season=5&format=fronts&episode=15)
in the local Markets reader. The three shortcuts lead to a contested city,
a capture race and a border race. **Compare first pick** shows the previous
wording. Only **Reveal results** returns the answer histories.

After the full competitive replay, use the same published package as above.

```sh
.venv-release/bin/python scripts/releases/season5_fronts.py /path/to/matching-release.json --preview
```

This tests each format independently, then mixes the three. A siege requires
at least five changes in control of the same city, including a transfer in the
last two turns. Leave at least five replacement slots between sieges. A
three-way race requires two civilizations with at least two captures each,
plus another active captor. Rotate these races with another format. Border
races use territories within 15% at opening. Each candidate has a city at
opening and an episode citation. No closing evidence goes to the selector.

The script checks the pinned source and the city counts at every bookmark.
It uses the map viewer’s turn frames for all three alternatives. The optional
flag refreshes the local Markets fixture and the
[per-episode report](../../design-review/community-season/season5-fronts.md)
only after verifying all 164 results and the 138 unchanged slots. This
experiment does not generate scheduled questions or modify live balances.

#### Original comparison

Choose **Season 5 · Original** or open
`/labs/prediction-market/?view=markets&season=5&episode=39` for the earlier run.
The two closing-stat questions in each original round are a separate experiment.
The classic Season 5 replay still drives the weekly activities and Draft Day.

The server reads the frozen `scripts/releases/season5-markets.json` locally.
To run another retrospective with the existing release API configuration, use
`npm run releases:replay-markets -- --first 38 --last 42`. The last episode is
the closing album. This command can incur model usage. It saves a provisional
draft before reading each subsequent album, checks that draft with the normal
resolution workflow and caches the raw rounds and published map statistics
under `.tools/exchange/replay-s5-38-42/`. It writes a separate
`season5-markets.json` there for review. It never replaces the frozen file,
approves a market or updates a schedule. Preserve any editorial review notes
when refreshing the frozen snapshot. Both Episode 41 rulings are flagged.
The log check uses the same published map release and stops at the closing
turn. It shows selected matching records and leaves payouts unchanged.
The historical timeline has gaps, city names can recur and two captures on
the same turn may not have a reliable order. See the [week-by-week report](../../design-review/community-season/season5-market-replay.md).

### Community power rankings

Use `/labs/my-power-rankings/?episode=35&view=community` to compare the two
lists. The Season 5 archive uses the eligible civilizations in each published
ranking album. The server gets their names in alphabetical order. The rankers’
positions are used only in the comparison view. A private draft counts only
when the reader explicitly submits a full order or top five. With a short
ballot, places 6 through the end are averaged for each unlisted civilization.
The community order uses mean position, with shared places for ties. The
display score is 100 × (field size − mean place) / (field size − 1).

Open `/labs/my-power-rankings/?episode=34&view=compare` to see a reader’s
ranks alongside both lists. The private history at
`/labs/community-season/?activity=profile&view=rankings` uses each submitted
ballot, falling back to the saved draft on that browser. Shared profiles omit
this history. A top five contributes only five positions to the reader’s gap.
Each gap is the mean absolute difference in places. Season averages give each
scored week equal weight. A lone voter gets no community gap. The comparison
uses the published community order, which includes the reader’s own vote.

By default the loopback server accepts revisions for all archived episodes.
For a scheduled competition, create a private `.tools/exchange/rankings.json`
listing the episodes to include, with UTC opening and closing times.

```json
{
  "season": 5,
  "windows": [
    { "episode": 35, "opensAt": "2026-12-16T12:00:00Z", "closesAt": "2026-12-19T12:00:00Z" },
    { "episode": 36, "opensAt": "2026-12-23T12:00:00Z", "closesAt": "2026-12-26T12:00:00Z" }
  ]
}
```

The server accepts one ballot per browser ID per episode. A reader can
replace or withdraw that ballot until close. The scheduled results stay
hidden until the server clock reaches the cutoff. Skipping a replay stage
does not change the server clock. The two modes use separate private files
under `.tools/exchange/rankings/`. Multiple local browser profiles can test
a shared vote. Browser identity is for local rehearsal only. Public voting
would need persistent accounts and a shared production store.

### Stage a reviewed release in the local Exchange

After **Review market setup.command**, double-click **Stage Exchange.command**
in that episode’s release folder. The same shortcut appears when Inbox has a
resolution for a previously approved set of questions. Read that report before
including results. Enter the following episode number and scheduled UTC time to
stage new questions. Leave the current episode’s publication time blank until it
has been released. Review the local plan and type `stage` to save. Reopen the
shortcut to supply the confirmed publication time or attach results later.

The equivalent batch commands default to a dry run. The example below uses
a fictional two-episode schedule. Add `--write` to each command to record
that step after checking the plan.

```sh
releases="$HOME/CBRX/Narration/Releases"
npm run releases:stage-exchange -- "$releases/s6-ep2" --next-episode 3 --scheduled-at 2026-12-23T00:00:00Z
npm run releases:stage-exchange -- "$releases/s6-ep2" --released-at 2026-12-16T00:00:00Z
npm run releases:stage-exchange -- "$releases/s6-ep3" --include-results --released-at 2026-12-24T12:00:00Z
```

The command checks the current release, evidence and approval, matches the website
Markdown on release, and preserves previously staged files and dates. The site’s
private `.tools/exchange/inbox/` folder holds the imported schedule. Saving
the first plan switches local Markets to that schedule even while the first
release is pending. A manual rehearsal in `.tools/exchange/` retains its
own picks, wallets and prices. Staging cannot replace an imported question
or outcome in an existing slot.

### Schedule file format

The command writes a gitignored `.tools/exchange/inbox/schedule.json` and the
reviewed files it references. The manual fallback `.tools/exchange/schedule.json`
uses the same format. Put the files alongside their schedule, using filenames
without subdirectories. This example holds
results during a publication delay.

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
delay. The server locks picks and trades at 00:00 UTC on the scheduled release day even
if publication comes later. Neither importing a narration nor attaching
answers counts as a release. If the episode is out and the resolution is still
pending, omit `resolution` until the matching file is ready.

To open the next round, add its reviewed `setup` on Episode 3 and append the
Episode 4 schedule. The reader shows the current markets and the latest
released results. In Results, the episode selector also shows earlier rounds
from the same season and restores each browser's original picks. Keep past
schedule entries and their matching files in place for that history.
Optional `topics` map approved question numbers to short
card headings. The browser stores an anonymous ID. Each schedule’s `picks/`
directory stores choices by ID, season, episode and approval. The server saves
shared prices and per-reader wallets in `trading/season-6.json` for Season 6. It applies a released,
matching result once per wallet on the next request. The loopback lab uses
one server process and anonymous browser IDs. It is excluded from the public
build. Public play would need authenticated accounts and shared transactional
storage.

## Market resolution checks

When a narration arrives, Inbox checks the preceding release's last approval
saved before that arrival. It checks that selected slate using the approved
wording and rules, even if predictions were regenerated. With no timely
approval, the resolution check uses the saved questions as a provisional slate.
The weekly questions use their saved turn boundaries, subjects, metrics
and settlement rules with the next release’s paired exports. Narration drafts
use the incoming episode's exact scenes and its official closing stats where
available. Missing required readings and insufficient evidence produce Void.
A gap in the episode sequence or an absent prior draft skips the check.

Find the draft Markdown and evidence JSON under `market-resolution/<version>/`
in the new episode's release folder. The release index and check report link to
both files. Sol assists only with narration drafts. These files are editorial drafts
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
