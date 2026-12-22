# Private Cylinder Exchange

The Exchange runs only through the VuePress development server on loopback. The static build omits the pages, navigation and client modules. Open `/labs/prediction-market/` on the local site and use the usual CBR sign-in menu. Guest progress stays separate. Signing out unmounts the reader views and clears the in-memory save cache.

## Storage

Apply [exchange-lab-state.sql](sql/exchange-lab-state.sql) once per project. The table has row-level security and no browser grants or policies. Only the server can access it. The middleware checks the bearer token with Supabase Auth and rejects a mismatched reader ID. It never substitutes guest data for an unsuccessful sign-in.

The server uses the project's existing `.env.supporters` credentials or a server-only `EXCHANGE_SERVICE_ROLE_KEY`. For a local Supabase instance, pair `VITE_LOCAL_SUPABASE_ANON_KEY` with `LOCAL_SUPABASE_SERVICE_ROLE_KEY`. Keep all service keys out of Vite client variables.

| Scope | Contents |
| --- | --- |
| Scheduled markets | One ledger per season and schedule source. Picks, positions, receipts and balances belong to a verified reader. Prices are shared. The server checks deadlines and settles results. |
| Episode replays | A private ledger per reader, question format and target. Each attempt has its own wallet, reveal state and picks. |
| Community rankings | Separate archive and scheduled ballots. Only explicit submissions count. A response contains the reader's own ballot and permitted aggregates. |
| Personal practice | Per-reader Season 5 ranking drafts, fantasy rosters and captains, replay profile, votes, clock and classic trading simulation. Practice balances never fund scheduled trades. |

Personal rows reference the Auth user and cascade on deletion. Shared ledgers retain reader IDs for accounting and ballot attribution. Before a public rollout, define retention and account deletion for those entries and split the shared season records for higher write volume. Season 5 practice stays separate from Season 6.

The showcase recap editor can refresh a signed-in reader’s aggregate with `POST /labs/prediction-market/recap.json` on loopback. The server uses the released, reviewed Inbox schedule and the reader’s own picks. It stores the resulting counts through `save_showcase_prediction_record` from [supporter-showcase-recaps.sql](sql/supporter-showcase-recaps.sql). The public showcase includes the counts when that supporter explicitly pins their card.

## Season 6 activities

Use `/labs/prediction-market/?season=6` for the schedule and `&preview=1` for an isolated opening-week rehearsal. The rehearsal borrows the Season 5 roster, rankings, historical market questions and results. Week 1 simulates January 8, 2027. Switch to `&preview=2` for January 15 or `&preview=2-final` for January 17 after PR 2. All dates are examples. The Week 2 sample team is used only if the reader has no Week 1 team. The first saved Week 2 lineup fixes its starting three. Open the Markets tab for the full slate, or use the same four questions on This Week. Rehearsal picks and trades use a per-reader wallet. Week 2 settles a copy of Week 1 and keeps that copy from the first Week 2 pick or trade. Neither week affects a scheduled season or an archive replay.

The server reads the same `.tools/exchange/inbox/schedule.json` as Markets, with the same fallback to `.tools/exchange/schedule.json` for local trials. A week starts at an explicit release and requires a following scheduled or released episode. Fantasy locks at midnight UTC on the earlier of the planned and actual release days. The ranking poll closes after 72 hours by default, or earlier if an official ranking appears or the fantasy deadline passes. A delayed release never reopens either window.

The server reads the prepared Season 6 competitors in `src/.vuepress/data/editions.js` and published ranking albums as they become available. Before publication, confidential inputs belong in the ignored file `.tools/exchange/roster-s6.json`. An example with a miniature field follows.

```json
{
  "season": 6,
  "competitors": [
    {"name":"A","leader":"One"},
    {"name":"B","leader":"Two"},
    {"name":"C","leader":"Three"}
  ],
  "seeds": ["A","B","C"],
  "results": {
    "1": {
      "rankingsCloseAt": "2027-01-09T00:00:00Z",
      "publishedAt": "2027-01-10T00:00:00Z",
      "rankings": ["B","A","C"],
      "eliminated": [],
      "events": [["capture","B",5959],["wonder","C"]]
    }
  }
}
```

The private file takes precedence. Use exact civ names throughout. Optional seeds set opening prices, with a flat four-credit cost if absent. Each competitor can have an opening `cost` of 2, 4 or 6. Keep the field and opening prices stable as they identify the season ledger. After the opening week, new picks are priced by fantasy points from up to three released episodes with confirmed results. The newest episode contributes event and survival points. Earlier episodes can also contribute published rank points. Ties follow opening seed order, then alphabetical order. Held civilizations retain their signing costs. Teams saved before this change retain opening prices. Report newly eliminated civs and confirmed events by episode. Report `capture` with the credited civilization and numeric map tile, or `wonder` and `elimination` with the credited civilization. Legacy capture pairs must be deduplicated at source. Each distinct city tile earns two points once per civ per week, up to five tiles. Survival adds one, a wonder three and a confirmed elimination four. Official moves score one point per place through five and one for each further pair or part thereof, capped at ten in either direction. Captain scores double, including losses. Empty arrays confirm zero events. Missing evidence leaves fantasy points pending. PR adjustments remain provisional until publication.

Readers rank every surviving civilization from the released episode and draft for the following one. Teams carry over, one swap is allowed per week, and the captain is chosen anew. The server checks the reader, week, saved revision, budget and eligibility on every save. Private drafts do not enter the community average. Only closed polls return aggregate ranks.

## Verification

Run `npm run test:site`. The account tests use isolated sessions and disposable ledgers. They exercise concurrent orders, season rollover, payment retries, stale drafts, ranking privacy, fantasy carryover and replay isolation without live reader credentials.
