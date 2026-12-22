# Regional voting trial

Season 5 has permanent pages at `/voting/s5/` (trial ballot), `/voting/s5/hub/` (public results), and `/voting/s5/results/` (Coiot’s admin counts). The unnumbered voting URLs open the corresponding page for the newest public season. Older hub links that identify a region by its election-prefixed ID keep that public season.

Season 6 starts as a private voting workspace at `/voting/s6/` (ballots), `/voting/s6/hub/` (replays), and `/voting/s6/results/` (admin results). The election ID is `s6`. Voting admins can open it from the season switcher on the Season 5 admin results page. The workspace starts without a schedule, roster, ballots, or releases. Apply the current `season-voting.sql` before deploying the workspace or adding its roster. Public voting shortcuts continue to point to Season 5.

The hosted Season 5 admin results page uses the regional roster from `sql/season-voting-s5-trial.sql`. For a fresh hosted archive, add `set local cbr.voting_seed_mode = 'archive';` immediately after `begin;` when running that file. This inserts closed regions and inactive weeks and preserves any existing ballot and replay data.

## Run locally

Open `/voting/s5/?trial=1` or `/voting/results/` on the localhost VuePress development server for a login-free trial. The Season 5 ballot URL otherwise opens the closed season page with signed-in ballot history. The admin results selector opens on the published Season 5 counts. Choose **Live Trial Votes** to see ballots cast in this browser.

For database integration tests with Docker running, start a disposable Supabase project from the repo root.

```sh
mkdir -p .tools/voting-supabase
npx supabase init --workdir .tools/voting-supabase
npx supabase start --workdir .tools/voting-supabase
```

In the local Studio SQL editor, run `supabase/sql/season-voting.sql`, then `supabase/sql/season-voting-s5-trial.sql`. The region seed can be applied again. The rollback checks are in `supabase/tests/season-voting.sql`. On a fresh local project, the site's account settings also use `tile-map.sql`, `user-settings.sql`, and `account-sync.sql`, in that order.

Start VuePress with the local project's **publishable or anon key**. Use its local email inbox to open sign-in links. Allow the dev site's URL in the local Supabase Auth redirect settings.

```sh
VITE_VOTING_REQUIRE_AUTH=true VITE_LOCAL_SUPABASE_ANON_KEY='<local publishable or anon key>' npm run dev
```

Open `/voting/s5/?trial=1` on the same loopback host to cast a ballot through local Supabase.

The development override points at the default local Supabase API on port 54321. Fresh projects with explicit Data API grants also need `SELECT, INSERT, UPDATE` on `profiles` and `user_settings` for the authenticated role so the existing account menu can save settings. Hosted results access is bound to Coiot's existing account UUID. To test the results screen with a separate local Auth project, set the UUID in its local copy of `is_season_vote_admin()` to the UUID of your local test account after running the SQL checks. Stop the local stack with `npx supabase stop --workdir .tools/voting-supabase`.

## Ballots and counting

The ballot opens on the active week. Returning to an open week resumes the first unfinished region. Rankings in progress are kept on the current browser for that account. **Save ranking** keeps a regional draft in the current browser for the signed-in account. Use **Skip region** to leave a regional ballot blank. The review screen shows ranked and skipped totals and links directly to each skipped region. Casting with any blanks requires confirmation, including when every region is blank. **Cast Week Ballot** submits the reviewed choices together. The receipt shows the database submission time and links to the read-only ballot, which voters can revisit on any device signed into the same account. Earlier receipts without a stored timestamp still open their ballot.

The database requires 24 hours to pass after the account’s email is verified. Voters can prepare and review a draft during that period. The ballot shows the local time when casting becomes available. The database also checks the active week, its exact roster and either a complete ranking or an explicit empty array for each region. The unique account, election and week receipt makes the first committed cast final, including when two devices submit different rankings together. A second attempt loads the original ballot. Apply the current `season-voting.sql` before deploying the ballot UI. Its history function reads eligibility, receipts and rankings together under the caller’s row policies. Coiot’s Auth UUID is checked inside each private results and release function, and on the realtime updates table. The public hub reads released results.

Apply `supabase/sql/season-voting.sql` before the updated Season 5 trial seed. This retires the individually editable regional RPC. Existing trial ballots stay counted and remain available in the voter’s history. Casting an active legacy week reconciles those regional choices in the same transaction. Use a fresh election ID and roster for live voting.

Each ballot counts once for its highest continuing choice. Eliminate the lowest candidate and transfer votes until one candidate remains. The penultimate round usually shows the head-to-head result. The Final column shows votes still assigned after the last transfer. A second slot starts a fresh count of all ballots with the first winner removed.

Equal low counts use earlier rounds, working backwards. Tied candidates can drop together when their combined votes cannot reach the next candidate. If a tie could change the winner, the count pauses for review and shows how many ballots prefer each tied candidate in a direct comparison. Ballots ranking neither candidate abstain. A candidate with an outright majority can still win when a lower-place tie prevents identifying the runner-up.

The trial starts with Europe active. On localhost the login-free sample lets you try each week independently. Hosted voting uses `season_vote_weeks` and each region’s `week_number`. At most one week per election can be active. To switch the trial to Africa in the Supabase SQL editor:

```sql
begin;
update public.season_vote_weeks set active=false where election='s5-trial' and active;
update public.season_vote_weeks set active=true where election='s5-trial' and week_number=2;
commit;
```

Set the week’s optional `closes_at` timestamp with an explicit UTC offset when scheduling it. The ballot displays that instant in local time and UTC. The database rejects casts at or after the deadline, even while the week is active.

When voting ends, clear the active week and set the election’s regions to `accepting_votes=false` to mark the season closed for the hub. Keep week assignments and candidate positions stable after opening a ballot.

The Season 5 map coordinates in `s5MapIcons.json` follow each region's candidate order. Each entry gives the center of an emblem in the regional WebP's original pixels. Shared emblems add a zero-based vertical slice index and slice count. The regional offsets in `s5WeekMaps.json` place these same emblems on the seven weekly map crops.

Saving the last regional ballot opens the week review. It highlights the first one or two saved choices for each region according to its slot count. Voters can revise each draft until they cast the week. The admin overview uses the regional counts already on screen and highlights each resolved slot winner.

The trial contains the 55 Season 5 regional rosters. Reapplying its seed removes the former generated votes from the trial and invalidates stale previews. Releases containing generated votes are superseded on the hub by the archive until an admin publishes a fresh trial count. For a new election, use a new election ID and new region IDs, define its candidates and seats, and configure its weeks, and add its season number and election ID to `src/shared/votingSeasons.mjs`. Rebuild the site to generate its pages, season switcher and album link. Only enable the archive album link for a season with published results. Candidate positions in an open roster are persistent IDs. Set a region's `accepting_votes` to false to close submissions.

### Published Season 5 Counts

The archive covers 55 regions and 61 slots. The **Season 5** tab supplies the official results. Each object in `s5HistoricalRounds.json` represents one published round, keyed by the candidate’s one-based trial roster ID. The second counts include the opening column from the sheet, followed by the redistribution of the first winner’s votes.

For 45 regions, the archive also shows recorded first choices from the regional survey exports. Each replay counts one regional first choice per beat in RecordedDate order, then switches to the published rounds. The results table shows both counts. Early eliminations move quickly, transfer gains appear beside the surviving candidates, and the player holds a close head-to-head before awarding the seat. Official rounds determine placements and the final lineup. The ten South Asia and Pacific regions open on the first published round.

Run `python3 scripts/import-s5-vote-arrivals.py ~/Downloads/CBRX\ S5\ Voting*.xlsx` with openpyxl installed to regenerate `s5HistoricalArrivals.json`. Pass `--check` to verify the checked-in data. Each regional worksheet identifies its survey columns and independently supplies the expected totals for each candidate. A survey response counts wherever it has a first choice, including partially completed surveys. The West Asia export repeats the Africa data. The importer accepts identical regional sequences once and rejects conflicts. The generated file contains only regional candidate IDs in arrival order.

Roster matching uses the candidates and leaders. The two counts headed “Northern China R1/R2” belong to South China. The untitled block beginning at row 528 belongs to Northern Andes. Four trial roster entries have no published line: South Korea, Wabanaki, and the Eastern Indonesia entries for Sarawak and Srivijaya. The archive preserves the displayed numbers, including the one-vote column discrepancies in Central Europe and Brazil. The Balkans ends with Wallachia winning 80–74.

Among the 30 visible tied-low eliminations, comparing prior rounds backwards reproduces 16 decisions, differs on four, and leaves ten tied. In Brazil’s second count, Grão-Pará and Potiguara reached 55 apiece after Potiguara led 48–35. Italy’s recorded elimination of Sardinia-Piedmont at 33 apiece with Tuscany goes against countback. Cell L11 in the Lower Nile template selects the first row matching the minimum, which makes roster order decisive for an opening tie in that template. The archive follows the observed decisions. For future votes, the admin can inspect head-to-head preferences when countback leaves a consequential tie.

## Results replays

Apply the current `season-voting.sql` for the admin week dashboard. In live mode, **Week ballots cast** counts submission receipts, including ballots with skipped regions. Each region’s ranked-ballot total excludes sample votes. The historical view shows published regional totals. **Needs attention** filters for unsettled ties, stale previews or releases, count errors, and eligible unpublished results. The database tracks the source revision for new releases, so a release created before the update can appear as published without a freshness comparison.

Open a region on `/voting/results/` and choose **Preview results replay**. **Release to hub** makes that version available without signing in at `/voting/hub/`. Later votes leave the released version intact. Refresh and release again to replace it. For a final result, close the regional ballot before releasing.

Apply the updated `season-voting.sql` to enable arrival tracking and release storage. The database records anonymous, ordered changes to first-choice counts. New votes, revisions and withdrawals appear in arrival order. The final transfer rounds use each voter’s latest ranking. Older ballots contribute opening totals. Playback shows cumulative first choices followed by each slot’s ranked-choice transfers. The hub reads only released presentations, which contain aggregate counts and placements. Localhost trial releases are stored in the preview browser.

The Season 5 trial hub opens with published regional counts for all 55 regions. Explicitly released counts replace the archived replay for their region. Standard replays last 50 seconds and close finishes last 60 seconds. Once releases begin, Lineup So Far shows the published winners, including a decided first place in a partially resolved two-slot count. Final Lineup appears once all 55 ballots are closed and every place is filled. The historical archive also shows its final lineup. It reads the elected IDs from the last released frame, including both winners of two-slot regions. The candidate emblems come from the Season 5 roster workbook. Regional and weekly maps place candidates who share a starting location side by side. The lineup uses their original map coordinates. Releasing a revised result updates the lineup independently of the replay being watched.
