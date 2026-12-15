# Spotlight

The Discover gallery starts with the newest released episodes. Most reacted
ranks scenes by total votes or the selected reaction.
Community Pick uses the highest score for the selected reaction, Latest
Highlight draws from the newest matching episode, and Random Moment uses
a shuffle that stays stable on return from the reader. The feature controls
skip duplicate scenes. Only the current feature is removed from the grid.
The count on each reaction filter includes the feature and counts scenes.
A scene with more than one type of reaction can appear in multiple counts.
More reactions offers individual filters alongside the main buttons. Heartbreak
combines Tears and RIP, while Community favourites combines Star and Heart.
The awards ballot can link directly to each reaction. For example,
`/spotlight/?season=s5&mood=rip&sort=popular` ranks scenes by RIP count alone.

## Optional editorial pick

Set up to one scene per season in `src/.vuepress/data/spotlightPicks.json`.

```json
{
  "s5": { "path": "/albums/s5/Episode34/", "scene": 12 }
}
```

An Editor’s Pick is eligible without votes under All moments. It must match
active filters, including reaction type and spoiler limits. Invalid paths
and scene numbers fail the site build. Leave the file as `{}` for automatic
picks only.

## Data and access

- The album builder writes hashed previews with short narration excerpts
  for each season, Mark 2 and Power Rankings. The catalog names these files
  under `spotlight`. Older catalogs and missing files fall back to
  `scene-index.json`. Full-text search uses Quick Jump’s narration files.
- Discover and Statistics read the public `album_reaction_spotlight` view.
  Public results are cached for ten minutes per season. Refresh bypasses
  the cache. Hosted gallery images use Netlify resizing with the original
  CDN image as a fallback.
- My favourites uses the reader’s own stars and hearts. Personal reaction
  rows stay in memory and are cleared when the account changes. Each scene
  supports one reaction, so replacing a different reaction requires confirmation.
  Collection actions use the existing supporter checks and album eligibility.
- The history generator supplies separate, lazy season files for civilization
  matches and statistics. Comparisons use published Power Rankings. Season 5
  also has territory and city counts from the official map timeline.
- A reader’s episode ceiling and reading-progress preference are saved per
  season and account on this device. Quick Jump’s spoiler setting supplies
  the initial preference. All seasons honours individual limits. An incomplete
  episode can contribute read scenes to community counts. End-of-episode
  comparisons require all parts to be complete.
- Collections opens in Spotlight. Existing `/collections/` links, including
  private library, edit and `#entry-N` links, resolve to the corresponding tab.
  Each reader keeps curator order and entry numbers after filtering.
- The browser history entry stores the gallery position, page depth and
  featured pick for the return trip. Viewed badges cover the last 500 scenes
  opened from Spotlight on this device.

## URL options

| Key | Values |
| --- | --- |
| `view` | `discover`, `favourites`, `collections`, `statistics` |
| `season` | A released season such as `s5`. My favourites also accepts `all` and `mk2`. |
| `from`, `through`, `episode` | Episode numbers for a range or a single episode. `through=all` removes the ceiling. |
| `progress` | `1` limits scenes to reading progress. `0` disables that limit. |
| `q`, `civ` | Search text or an episode reference, and a civilization name |
| `mood` | `all`, `surprises`, `facepalms`, `funny`, `heartbreak`, `favourites` |
| `library`, `search`, `offset` | `mine` selects personal collections. Title search and page offset apply to collections. |
| `id`, `edit` | Collection ID and optional `edit=1` for the owner |
| `sort` | `newest` (default), `popular`, `oldest`, `mixed` or `random` with optional `seed` |
| `reaction` | Statistics category of `all`, `funny`, `surprises` or `heartbreak` |
| `metric`, `firstCiv`, `secondCiv`, `at` | Comparison metric of `rank`, `tiles` or `cities`, civilization slugs and episode number |
