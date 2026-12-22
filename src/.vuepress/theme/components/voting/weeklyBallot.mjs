// Use the one-based candidate slots both for the roster and the emblem atlas.
export function weeklyBallotRows(regions, rankings, week, name) {
  const rows = regions.map(region => {
    const ranking = rankings[region.id];
    const picks = (ranking ?? []).map(id => {
      const candidate = region.candidates[id - 1];
      return { name:candidate.name, detail:candidate.leader || '', icons:[[region.number, id]] };
    });
    return { title:region.name, picks, status:ranking ? (picks.length ? '' : 'Skipped') : 'No ballot on record' };
  });
  const weekTitle = 'Week ' + week + ', ' + name;
  const ranked = rows.filter(row => row.picks.length).length;
  const skipped = regions.filter(region => rankings[region.id]?.length === 0).length;
  const summary = ranked + ' ranked, ' + skipped + ' skipped';
  if (rows.length <= 5) return rows.map(row => ({ ...row, group:weekTitle + ', ' + summary }));

  // The card header takes roughly one pick's height. Balance the columns
  // without splitting a region or reordering the ballot.
  const total = rows.reduce((sum, row) => sum + row.picks.length + 1, 0);
  let height = 0;
  return rows.map(row => {
    const size = row.picks.length + 1;
    const group = height + size / 2 <= total / 2 ? weekTitle : summary;
    height += size;
    return { ...row, group };
  });
}
