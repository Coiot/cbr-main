import { mapConfig } from '../../../../data/communityTileMap.js';
import { validateRelease } from '../../../../../shared/mapRelease.mjs';
import { baseIdentity } from '../replay/replayModel.mjs';
import { mapReleaseRequest } from './mapReleaseApi.mjs';

// Geography is independent of the published history, so both can load together.
export async function loadOfficialMap(active, withBase, signal, adminClient = null) {
  const [result, base] = await Promise.all([
    mapReleaseRequest(adminClient ? { action: 'timeline-admin' } : { action: 'release', id: active.id }, adminClient, signal),
    fetch(withBase(mapConfig.baseCacheUrl), { signal }).then(response => {
      if (!response.ok) throw new Error('Season 5 geography is unavailable.');
      return response.json();
    }),
  ]);
  const release = validateRelease(result.release);
  if (baseIdentity(base).fingerprint !== release.map.fingerprint) throw new Error('The released map uses different geography.');
  return { active: result.active ?? active, base, release, sourceId: result.sourceId ?? '' };
}
