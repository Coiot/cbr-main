// Only list seasons with a configured voting election.
export const votingSeasons = [
  { number:6, election:'s6', adminOnly:true },
  { number:5, election:'s5-trial', archive:true, showAlbumLink:true },
].sort((a,b) => b.number - a.number);

export function votingPath(number, view = 'ballot') {
  return '/voting/s' + number + '/' + (view === 'ballot' ? '' : view + '/');
}

// All public entry points use the same publication gate as the redirects.
export const publicVoting = votingSeasons.filter(s => !s.adminOnly);
export const activeVoting = publicVoting.find(s => !s.archive);

export function votingRegionLink(edition, slot) {
  const season = publicVoting.find(s => s.archive && 's' + s.number === edition);
  if (!season || !Number.isInteger(slot?.[0])) return null;
  return { path:votingPath(season.number,'hub'), query:{ view:'archive', region:season.election + '-' + String(slot[0]).padStart(2,'0') } };
}

// The back link always targets the source of the visit, even after changing
// weeks or regions. Direct and shared links fall back to this season's albums.
export function archivedVotingBackLink(number, origin) {
  const [path, search] = typeof origin === 'string' ? origin.split(/[?#]/, 2) : [];
  if (path?.startsWith('/civilizations/s' + number + '/')) return { to:origin, label:'Back to Civilization History' };
  if (path === '/') return { to:origin, label:'Back to Home' };
  if (path === votingPath(number)) return { to: origin, label: 'Back to voting' };
  if (path === votingPath(number, 'results')) return { to: origin, label: 'Back to results' };
  const edition = 's' + number;
  if (path?.match(/^\/albums\/(s\d+)\/Episode\d+(?:\.\d+)?\/$/i)?.[1] === edition) {
    return { to:origin, label:'Back to episode' };
  }
  if (path?.match(/^\/albums\/pr\/(s\d+)pr\d+(?:\.\d+)?\/$/)?.[1] === edition) {
    return { to:origin, label:'Back to Power Rankings' };
  }
  const selected = new URLSearchParams(search).get('edition');
  const fromAlbums = path === '/albums/' + edition + '/' || (path === '/albums/' && (!selected || selected === edition));
  return {
    to: fromAlbums ? origin : '/albums/?edition=' + edition,
    label: 'Back to Season ' + number + ' albums',
  };
}

export function latestVotingTarget(view, query, hash) {
  // Older shared hub links carry the election in their regional ballot ID.
  const linked = view === 'hub' && typeof query.region === 'string'
    && publicVoting.find(s => query.region.startsWith(s.election + '-'));
  return { path:votingPath((linked || publicVoting[0]).number, view), query, hash };
}
