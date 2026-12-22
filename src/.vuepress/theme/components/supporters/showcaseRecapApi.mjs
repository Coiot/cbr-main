import { validPublicId } from './showcaseModel.mjs';

export async function getShowcaseRecap(client, id) {
  if (!validPublicId(id)) return null;
  const { data, error } = await client.rpc('get_supporter_showcase_recap', { p_showcase_id: id });
  if (error) throw new Error('The showcase recap could not be loaded.');
  return data;
}

export async function getMyShowcaseRecap(client) {
  const { data, error } = await client.rpc('get_my_showcase_recap');
  if (error || !data) throw new Error('Your recap could not be loaded. Try again.');
  return data;
}

export async function setShowcaseRecap(client, scene = null) {
  const { data, error } = await client.rpc('set_supporter_showcase_recap', {
    p_scene_path: scene?.path ?? null, p_scene_number: scene?.sceneNumber ?? null,
  });
  if (error?.code === '42501') throw new Error('Pinning recap cards requires current supporter access.');
  if (error?.code === '22023') throw new Error('Check your favourite civilization and choose a starred or hearted scene.');
  if (error || !data) throw new Error('Your showcase recap could not be updated. Try again.');
  return data;
}

export async function refreshLocalPredictionRecap(client, userId, signal) {
  if (!import.meta.env.DEV || !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) return null;
  const { data } = await client.auth.getSession();
  const session = data?.session;
  if (session?.user?.id !== userId || !session.access_token || signal.aborted) return null;
  const response = await fetch('/labs/prediction-market/recap.json', {
    method: 'POST', headers: { Authorization: `Bearer ${session.access_token}`, 'X-Exchange-Reader': userId }, signal,
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('The latest settled prediction record could not be refreshed.');
  return response.status === 204 ? null : response.json();
}
