# Search and Quick Jump

Open Search with Cmd+K or Ctrl+K. From the input, use the up and down arrows
to select a result, Enter to open it, Cmd/Ctrl+Enter to open a destination in a
new tab, and Escape to close. The initial view offers a reading shortcut when
progress is available, recent destinations and the latest releases.

| Search | Destination |
| --- | --- |
| `Episode 15` | Matching episodes across the selected seasons |
| `S5E15` | Season 5 Episode 15, followed by its scenes in reader order |
| `S5E15 #6`, `S5E15:6`, `S5E15 scene 6` | Scene 6 of that episode |
| `S4E41.5`, `S2E20 part 2` | A decimal episode or one part of a split episode |
| `S5PR15` | The corresponding Power Rankings album |
| `Who captured Kellog?` in History | A matching Season 5 narration passage and its exact scene |
| `NSW` | New South Wales, using the Civilization Histories aliases |
| `S5E15 map`, `turn 205` | An official Season 5 map frame |
| `tile 72,32`, `owner: Tang` | A tile or owner in the current map scope |

## Results and scope

`QuickJumpPalette.vue` manages the dialog, keyboard selection and navigation.
`paletteResults.mjs` builds local results and groups matches by category.
The best match determines the first section. Each matching group gets space
on the first page. More results expands the 40-item limit. Name matching folds
accents and apostrophes, and `typo.mjs` checks for a single spelling error.
`searchHighlights` returns plain text chunks so Vue can mark matching words
without interpreting search input or archive titles as HTML.

`paletteFilters.mjs` handles categories, retry actions and scene requests.
All and Scenes can include narration. Choose a season, Rankings only, or This episode
while reading an album. Enabling narration with no season selected searches
the current or active edition. The worker searches the selected scope and
returns short excerpts containing matching text. Scene links use positions
in the reader, including albums with missing or duplicate source numbers.

`readingSearch.mjs` combines the reading library or guest progress with
recent internal album and civilization links stored on the device. Recent
destinations are account-specific and exclude search queries and map state.
Hide spoilers is a local preference. Quick Jump limits album and scene results
to reading progress and hides map results while keeping civilization links.
The worker applies the per-album scene limits before ranking and pagination.
The palette checks visibility again when combining results. This setting
applies to search results only.

### Season 5 History

Choose **History** in Search and set **Read through** to the last episode you
want results from. The initial selection comes from completed reading
progress, starting at Episode 0 for a new reader. When Hide spoilers is on,
the result list also respects the reader's saved scene position. Lowering
either limit removes out-of-range excerpts and links from the results.

History matches local narration using the roster, its historical names and
abbreviations, and event tags such as city captures, peace deals, and
eliminations. Search results quote the narration and open the original scene.
For the season outcome shortcut, the build tags the passages that announce
the result in the finale. Questions about the winner return those passages
only when they are in range.

`mapSearch.mjs` handles direct map commands and return links to the displayed
timeline. `paletteMap.mjs` handles pins, owners, cities and snapshot selection.
Choosing a snapshot changes the scope for map destinations. Explicit turn and
episode map commands select their own frame. Exact archive shortcuts skip
city lookups. Official city results are cached by release ID and public end turn.

## Scene index and verification

Run `npm run build:album-data` after updating the albums. It writes
`data/albums/search-manifest.json` and immutable, content-hashed JSON files
under `data/albums/search/`. The default index contains scene titles and
metadata. Each season's narration index includes its Power Rankings so a
single search only needs one download. The separate rankings index is still
available for rankings-only searches.

The same build creates one History index per published Season 5 episode.
`scripts/season5-history.mjs` contains the local tag vocabulary and the
confirmed finale passages. The worker downloads History indexes only up to
the selected cutoff and applies saved scene limits before matching. Tagging,
indexing, and searching run locally without an OpenAI API request.

Season 5 narration prepared by the release Inbox enters History after the
reviewed album Markdown is published. The normal site build tags the new
scenes and publishes their search index. Inbox review and archival of source
uploads run independently of the public index.

`sceneSearchClient.mjs` starts the worker after a 150 ms typing delay on the
first eligible query. Closing search cancels pending requests. Request IDs
prevent stale responses from replacing newer results. Unmounting terminates
the worker. A failed download can be retried while local results remain usable.
`sceneSearch.worker.js` loads each requested index once and shares pending
downloads. `sceneSearch.mjs` retains one extra match to indicate whether more
results are available. Full narration and the search index stay in the worker.

Run `npm run test:site` for search and navigation regressions. The production
VuePress build bundles the worker as a separate asset.
