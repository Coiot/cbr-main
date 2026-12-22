import { inject } from 'vue';
import { readerId } from '../market/readerApi.mjs';

export const readerSession = Symbol('Exchange reader');
export function useReaderSession() {
  return inject(readerSession)();
}

// The store is owned by one mounted identity. No signed-in record is written
// to browser storage. Guest play retains its existing independent local save.
export function createReaderStore(user, client, { send = fetch, changed = () => {}, pending = () => {} } = {}) {
  const id = user?.id;
  const values = new Map(), queues = new Map(), generations = new Map();
  const submissions = new Set();
  const report = () => pending(queues.size + submissions.size);
  let disposed = false;
  async function headers() {
    const { data, error } = await client.auth.getSession();
    const session = data?.session;
    if (disposed || error || session?.user?.id !== id || (id && !session.access_token))
      throw new Error('Your reader account changed. Reopen the Exchange.');
    return { 'Content-Type':'application/json', 'X-Exchange-Reader':id || readerId(),
      ...(id ? { Authorization:'Bearer '+session.access_token } : {}) };
  }
  async function request(endpoint, change, signal) {
    const timeout = AbortSignal.timeout(30000);
    const response = await send('/labs/prediction-market/'+endpoint,{
      headers:await headers(), cache:'no-store', method:change ? 'POST' : 'GET', redirect:'error',
      signal:signal ? AbortSignal.any([signal,timeout]) : timeout, body:change ? JSON.stringify(change) : undefined,
    });
    if (!response.ok && response.status !== 409) throw new Error('Could not sync your account. Check your connection and retry.');
    const result = response.status === 204 ? {} : await response.json();
    return { result, conflict:response.status === 409 };
  }
  // Wait for a receipt before route changes can unmount the market or ballot.
  async function submit(endpoint, change, signal) {
    const response = request(endpoint,change,signal);
    if (!change || !id) return response;
    submissions.add(response);
    report();
    try { return await response; }
    finally { submissions.delete(response); report(); }
  }
  async function refresh() {
    if (!id || disposed) return;
    const { result } = await request('account.json');
    if (disposed) return;
    for (const [key,entry] of Object.entries(result)) {
      if (queues.has(key) || (values.get(key)?.revision ?? 0) >= entry.revision) continue;
      values.set(key,entry);
      changed(key);
    }
  }
  function getItem(key) {
    if (disposed) throw new Error('Reader changed.');
    return id ? values.get(key)?.value ?? null : localStorage.getItem(key);
  }
  async function save(key, value) {
    if (disposed) throw new Error('Reader changed.');
    if (!id) {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key,value);
      return;
    }
    const generation = generations.get(key) ?? 0;
    const task = async () => {
      if ((generations.get(key) ?? 0) !== generation) throw new Error('This save changed elsewhere. Reload before editing.');
      const prior = values.get(key) ?? { revision:0, value:null };
      if (prior.value === value) return;
      const { result, conflict } = await request('account.json',{ key, value, revision:prior.revision });
      if (disposed) return;
      values.set(key,result);
      if (conflict) {
        generations.set(key,generation+1);
        changed(key);
        throw new Error('Another session saved changes first. Review the latest save and retry.');
      }
    };
    const next = (queues.get(key) ?? Promise.resolve()).then(task,task).finally(() => {
      if (queues.get(key) === next) queues.delete(key);
      report();
    });
    queues.set(key,next);
    report();
    return next;
  }
  async function flush() {
    try {
      while (queues.size || submissions.size) await Promise.all([...queues.values(),...submissions]);
      return true;
    } catch { return false; }
  }
  return { user, profile:['Member'], submit, getItem, save, refresh, flush, dispose() { disposed = true; values.clear(); } };
}
