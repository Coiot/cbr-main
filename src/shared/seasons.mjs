// This is the published show season. Voting opens independently of the show.
export const currentSeason = { number: 5, openingEpisode: 'Episode1' };
export const activeEditionId = 's' + currentSeason.number;
export const activeSeasonLabel = 'Season ' + currentSeason.number;
export const openingEpisodeNumber = Number(currentSeason.openingEpisode.match(/^episode(\d+)$/i)[1]);
export const openingEpisodePath = '/albums/' + activeEditionId + '/' + currentSeason.openingEpisode + '/';

export function publishedEditions(editions, active = currentSeason.number) {
  const visible = editions.filter(({ id }) => !/^s\d+$/.test(id) || Number(id.slice(1)) <= active);
  const current = visible.find(e => e.id === 's' + active);
  if (!current?.competitors?.length) throw new Error('Missing roster for Season ' + active);
  return [current, ...visible.filter(e => e !== current)];
}

export function isPublishedAlbum(path) {
  const season = /^\/albums\/(?:pr\/)?s(\d+)(?:\/|pr)/i.exec(path);
  return !season || Number(season[1]) <= currentSeason.number;
}
