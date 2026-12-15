import { territoryByOwner } from './territory.mjs';
import { mapReleaseRequest } from '../community/official/mapReleaseApi.mjs';

self.onmessage = async ({ data: active }) => {
  try {
    const { release } = await mapReleaseRequest({ action: 'release', id: active.id });
    self.postMessage(territoryByOwner(active, release));
  } catch {
    self.postMessage(null);
  }
};
