// Server only. The browser sends a short-lived reader token, never a database key.
import { readFileSync } from 'node:fs';
import { parse } from 'dotenv';
import path from 'node:path';
import config from '../src/shared/publicConfig.json' with { type:'json' };
import { restoreSeason } from '../src/.vuepress/theme/components/communitySeason/seasonGame.mjs';

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const prefix = 'cbr.localPowerRankings.v1.s5.';
const seasonKey = 'cbr.localCommunitySeason.v1', classicKey = 'cbr.localExchange.v1';

// Compare and swap the entire season ledger, including prices and receipts.
// A concurrent request must re-run settlement and validation on the winning state.
export async function transact(store, scope, owner, apply) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const { version, data } = await store.load(scope,owner);
    const before = JSON.stringify(data);
    const response = apply(data);
    if (before === JSON.stringify(data) || await store.save(scope,owner,version,data)) return response;
  }
  throw new Error('The Exchange is busy. Please refresh.');
}

export function accountDatabase(directory, send = fetch) {
  const local = process.env.VITE_LOCAL_SUPABASE_ANON_KEY;
  const url = local ? 'http://127.0.0.1:54321' : config.SUPABASE_URL;
  const anon = local || config.SUPABASE_ANON_KEY;
  function serviceKey() {
    if (local) return process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY;
    if (process.env.EXCHANGE_SERVICE_ROLE_KEY) return process.env.EXCHANGE_SERVICE_ROLE_KEY;
    const env = parse(readFileSync(path.resolve(directory,'../../.env.supporters')));
    if (env.SUPABASE_URL !== url) throw new Error('Mismatched account project.');
    return env.SUPABASE_SERVICE_ROLE_KEY;
  }
  async function request(query, method, data, endpoint = 'exchange_lab_state') {
    const key = serviceKey();
    if (!key) throw new Error('Missing private account configuration.');
    const headers = { apikey:key, 'Content-Type':'application/json', Prefer:'return=representation' };
    if (!key.startsWith('sb_secret_')) headers.Authorization = 'Bearer '+key;
    const res = await send(url+'/rest/v1/'+endpoint+'?'+query,{
      method, headers, signal:AbortSignal.timeout(12000), redirect:'error',
      body:data ? JSON.stringify(data) : undefined,
    });
    if (endpoint === 'exchange_lab_state' && method === 'POST' && res.status === 409) return [];
    if (!res.ok) throw new Error('Private Exchange storage unavailable.');
    return res.json();
  }
  const filter = (scope,owner) => new URLSearchParams({
    scope:'eq.'+scope, reader_id:owner ? 'eq.'+owner : 'is.null',
  });
  return {
    async verify(authorization) {
      if (!/^Bearer [^\s]+$/.test(authorization)) return null;
      const response = await send(url+'/auth/v1/user',{
        headers:{ apikey:anon, Authorization:authorization }, redirect:'error', signal:AbortSignal.timeout(10000),
      });
      if ([401,403].includes(response.status)) return null;
      if (!response.ok) throw new Error('Account verification unavailable.');
      const user = await response.json();
      return uuid.test(user.id) && !user.is_anonymous && user.role === 'authenticated' ? user.id : null;
    },
    async load(scope, owner) {
      const query = filter(scope,owner);
      query.set('select','version,data');
      const rows = await request(query,'GET');
      return rows[0] ?? { version:0, data:{} };
    },
    async save(scope, owner, version, data) {
      const query = filter(scope,owner);
      query.set('version','eq.'+version);
      const rows = version
        ? await request(query,'PATCH',{ data, version:version+1, updated_at:new Date().toISOString() })
        : await request('','POST',{ scope, reader_id:owner, data });
      return rows.length === 1;
    },
    savePredictionRecap(reader, record, sampledAt) {
      return request('', 'POST', { p_user_id: reader, p_record: record, p_sampled_at: sampledAt }, 'rpc/save_showcase_prediction_record');
    },
  };
}

// Personal practice data never enters the server-priced book or counts as a submitted ballot.
export function practiceSave(data, reader, change) {
  if (change === undefined) return { code:200, body:data };
  const { key, value, revision } = change ?? {};
  if (typeof key !== 'string' || !Number.isSafeInteger(revision) || revision < 0 ||
      (value !== null && typeof value !== 'string')) return { code:400 };
  try {
    if (key === seasonKey) {
      const season = restoreSeason(value);
      if (!season.players['account:'+reader] || Object.keys(season.players).some(id => id.startsWith('account:') && id !== 'account:'+reader)) return { code:400 };
    } else if (key === classicKey) {
      const state = JSON.parse(value);
      if (!Number.isSafeInteger(state?.round) || state.round < 0 ||
          ![state.wallets,state.pools,state.replayPicks ?? {}].every(group => group && typeof group === 'object' && !Array.isArray(group)) ||
          Object.keys(state.wallets).some(id => id !== 'user:'+reader && !id.startsWith('desk:')) ||
          Object.keys(state.replayPicks ?? {}).some(id => id !== 'user:'+reader)) return { code:400 };
    } else if (key === prefix+'last') {
      if (!/^\d{1,3}$/.test(value)) return { code:400 };
    } else if (key.startsWith(prefix) && /^\d{1,3}$/.test(key.slice(prefix.length))) {
      if (value !== null) {
        const order = JSON.parse(value);
        const names = Array.isArray(order) ? order : order?.five;
        if (!Array.isArray(names) || names.length > 100 || !names.every(n => typeof n === 'string' && n.length <= 100))
          return { code:400 };
      }
    } else return { code:400 };
  } catch { return { code:400 }; }
  const previous = data[key] ?? { revision:0, value:null };
  if (previous.value === value) return { code:200, body:previous };
  if (previous.revision !== revision) return { code:409, body:previous };
  data[key] = { revision:revision+1, value };
  return { code:200, body:data[key] };
}
