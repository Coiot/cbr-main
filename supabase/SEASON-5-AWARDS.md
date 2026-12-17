# Season 5 Community Awards

## Launch

1. Run [season-5-awards.sql](sql/season-5-awards.sql) in the site's Supabase SQL editor before deploying the matching website. The script creates a pending event. Rerunning it preserves the event and ballots. If you installed the 16- or 17-category version, rerun the latest script once before opening voting to enable all 20 categories. It does not add nominees to an already open vote.
2. Publish the site. The Season 5 Albums link leads to `/awards/s5/` even before voting starts. Readers can preview the categories there.
3. After the finale is published, reload the awards page as Coiot. Choose **Manage awards**. Check the counts for the 61 civilizations, episodes, narration credits, 64 poll moments, 31 storylines and 56 rivalries. Opening locks those nominees from the current build, including Episode 0 and any jointly credited narrators. Power rankings are excluded.
4. Optionally enter a closing time in your local time zone. Leave it blank to close manually on December 30, 2026. The ballot shows that date until you set a closing time, which readers see in their own time zone. Confirm **Open voting** to start accepting ballots and display the Home banner.

## Favourite Moment

The [nominee list](../src/.vuepress/theme/components/awards/pollMoments.mjs) is a snapshot of the first column of [NopeCopter’s popularity polls](https://docs.google.com/spreadsheets/d/1pW0thdm9b1FVIh4sxeI18sHd3aPruGuO0SEY_f9BWpw/edit?gid=0#gid=0). Multiple names for a single moment share one ballot entry. Separate wars, rematches and counterattacks keep their own entries. Each entry has a stable numeric ID, a display title, participating civilizations and an optional subtitle. Add any new nominations before opening the vote.

## Storylines, rivalries and returning civilizations

[Best Storyline and Rivalry of the Season](../src/.vuepress/theme/components/awards/communityPicks.mjs) use editorial shortlists from the Season 5 albums. Review them before opening voting. Each rivalry is one ranked choice, searchable by either civilization or leader in either order. The Encore Award uses the full Season 5 roster.

## Voting and results

Voting closes automatically on December 30, 2026 at 11:59 PM Central (December 31 at 05:59 UTC). The banner and ballot show the scheduled deadline in each reader’s time zone.

Anyone with a CBR account can vote immediately. Each category is optional. **Cast vote** records the current category. Unsubmitted changes stay on that page until the reader leaves or reloads it. Readers can edit or withdraw their own votes until voting ends.

First, second and third choices earn 3, 2 and 1 points. Ties go to the nominee with more first choices, then more second choices. Remaining ties share the award.

During voting, **Manage awards** shows Coiot the totals. **Refresh counts** fetches the latest tally. The database checks the same account ID and confirmed email as [coiot-account.sql](sql/coiot-account.sql). The site never returns a list of individual voters or their ballots.

At the scheduled deadline the database stops accepting votes and makes the results public. To finish manually or early, choose **Close voting and publish** and confirm. **Closing is permanent.** The Home banner disappears and the same awards URL becomes the winners page. Readers can scroll for each reveal, choose **Reveal all**, or view the full tally under each award. No further site build or scheduled job is required.

## Verification

Run `npm run test:site` from the repo root. On a disposable local Supabase project, apply the schema and run [the rollback tests](tests/season-5-awards.sql) with `psql -v ON_ERROR_STOP=1`. These exercise the access rules, vote validation, edits, withdrawals, scoring, joint winners and both paths to publication. The test substitutes an owner and test data inside a transaction and rolls back at the end.
