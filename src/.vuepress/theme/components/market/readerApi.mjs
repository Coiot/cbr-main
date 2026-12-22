// Only guests use a local browser identity.
const readerKey = 'cbr.localExchange.reader.v1';
export function readerId() {
  let id = localStorage.getItem(readerKey);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(readerKey, id);
  }
  return id;
}

export async function fetchSlate(store, signal, submission, target = null, format = null) {
  const endpoint = target ? 'replay.json?target=' + encodeURIComponent(target) + (format ? '&format=' + encodeURIComponent(format) : '') : 'reader.json';
  const { result, conflict } = await store.submit(endpoint,submission,signal);
  return { slate:result, conflict };
}

export { marketRecord } from '../../../../shared/settledPredictions.mjs';

export function roundProfit(round) {
  if (!round?.results) return null;
  const played = round.markets.filter(m => m.trade?.traded);
  return played.length ? played.reduce((n, m) => n + m.trade.net, 0) : null;
}

export function signedCredits(amount) {
  return amount.toLocaleString('en', { signDisplay:'exceptZero' }) + (Math.abs(amount) === 1 ? ' credit' : ' credits');
}
