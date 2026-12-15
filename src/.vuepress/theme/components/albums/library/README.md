# Reading library

Signed-in readers have an account-owned status for each album: `not_started`,
`in_progress`, or `finished`. No reading-library status is stored in localStorage.
The existing anonymous resume and manual bookmark conveniences remain separate.

Apply `supabase/sql/album-reading-library.sql` before deploying the client. The
additive, rerunnable migration backfills existing progress as **in progress**;
it never infers completion. It retains owner-only row-level security. The trigger
updates status when reading resumes or a bookmark is added, while preserving
explicit completion. A reset clears automatic resume without clearing bookmarks.

The same migration adds `bookmark_updated_at` for the navigation popover. It
uses the last progress update as an estimate for older bookmarks. Until the
migration runs, the client caches the first observed time for each saved scene
on the device. Guest bookmarks use the local save time.

`readingLibrary.js` owns the reactive account state, paginated reads and status
saves. It clears records on account changes, rejects stale account responses,
and protects newer saves from pending refreshes and late progress responses.
The archive refreshes on return and window focus. Failed saves keep the prior
status and expose a retryable error.

`EditionList.vue` shows the reading position on each episode link and
`LibraryEpisodeState.vue` provides a status selector. The season header resumes
the most recent unfinished episode in that archive. After the opening episodes
are finished, it offers the first unread episode or a reread of a completed season.
Season map starts at Episode 1 and advances to the latest available map up to
the highest episode started or finished in the season. Sorting and filtering
the archive have no effect on this limit.
`EpisodeReadingCompletion.vue` provides explicit
completion at the end of an episode; reaching the final scene alone does not
mark it finished. Progress saves are drained before an explicit status change.

`archiveState.mjs` stores only transient navigation context in memory. Search,
sort and reading filters live in URL query parameters (`q`, `sort`, `reading`),
alongside the selected edition and the optional rankings filter (`season`).
The last chosen sort order is stored per archive on the device. An explicit
URL sort takes priority. Following an episode and returning through the season
link restores these controls and the scroll position, including after following
adjacent episodes. Voting results carries the originating archive in browser
history through week and region changes. Direct links return to that season's
albums. Query-only archive navigation retains focus and scroll.

Run `npm run test:site` for status, filtering, navigation, save failure and
concurrent-response regression coverage. Also verify the archive signed out,
signed in, with Unread selected, and after opening and returning from an episode.
