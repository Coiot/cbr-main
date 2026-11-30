// Only list seasons with a configured voting election.
export const votingSeasons = [
  { number:5, election:'s5-trial', archive:true, showAlbumLink:true },
].sort((a,b) => b.number - a.number);

export function votingPath(number, view = 'ballot') {
  return '/voting/s' + number + '/' + (view === 'ballot' ? '' : view + '/');
}

export function latestVotingTarget(view, query, hash) {
  // Older shared hub links carry the election in their regional ballot ID.
  const linked = view === 'hub' && typeof query.region === 'string'
    && votingSeasons.find(s => query.region.startsWith(s.election + '-'));
  return { path:votingPath((linked || votingSeasons[0]).number, view), query, hash };
}
