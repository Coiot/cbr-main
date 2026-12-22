import { newPlayer, newSeason, restoreSeason } from './seasonGame.mjs';
import { seasonKey } from './week.mjs';

export function readSeason(store) {
  const raw = store.getItem(seasonKey);
  if (raw === null) return null;
  try { return restoreSeason(raw); }
  catch { throw new Error('The saved replay is damaged. Restart to clear it and play again.'); }
}

// Always re-read within the shared lock. Voting inline and editing a roster
// in another tab must never restore an older copy of the rest of the season.
export async function writeSeason(store, update, reset = false) {
  const write = async () => {
    const state = (!reset && readSeason(store)) || newSeason(Date.now());
    if (store.user) state.players['account:'+store.user.id] ??= newPlayer(...store.profile);
    const result = update(state);
    if (result === false) return null;
    const next = result ?? state;
    await store.save(seasonKey, JSON.stringify(next));
    return next;
  };
  return navigator.locks ? navigator.locks.request(seasonKey,write) : write();
}
