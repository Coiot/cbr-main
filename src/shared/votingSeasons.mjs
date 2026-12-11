// Only list seasons with a configured voting election.
export const votingSeasons = [
  { number:6, election:'s6', adminOnly:true },
  { number:5, election:'s5-trial', archive:true, showAlbumLink:true },
].sort((a,b) => b.number - a.number);

export function votingPath(number, view = 'ballot') {
  return '/voting/s' + number + '/' + (view === 'ballot' ? '' : view + '/');
}

export function latestVotingTarget(view, query, hash) {
  const publicSeasons = votingSeasons.filter(season => !season.adminOnly);
  // Older shared hub links carry the election in their regional ballot ID.
  const linked = view === 'hub' && typeof query.region === 'string'
    && publicSeasons.find(s => query.region.startsWith(s.election + '-'));
  return { path:votingPath((linked || publicSeasons[0]).number, view), query, hash };
}
