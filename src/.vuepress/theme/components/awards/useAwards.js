import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import { subscribeAccountAuth } from '../../account/accountSync.js';
import { getSupabaseClient } from '../../supabaseClient.js';

// The server owns the clock, account, ballot and visibility of the tally.
// Do not retain private counts or votes in browser storage across sessions.
export function useAwards() {
  const page = shallowRef(null), results = shallowRef(null);
  const error = ref(''), busy = ref(false), loading = ref(true);
  const phase = computed(() => page.value?.phase);
  let client, auth, account, version = 0, timer, deadline;
  let active = true;

  function clear() {
    version++;
    page.value = results.value = null;
    busy.value = false;
    error.value = '';
    clearTimeout(deadline);
  }
  async function load() {
    clear();
    loading.value = true;
    const request = version;
    const { data, error: problem } = await client.rpc('s5_awards_page');
    if (!active || request !== version) return;
    loading.value = false;
    if (problem || !data || data.account !== account) {
      error.value = 'Could not load the awards. Please try again.';
      return;
    }
    page.value = data;
    if (data.phase === 'closed') await getResults();
    else scheduleDeadline(data.closes_at);
  }
  function scheduleDeadline(closesAt) {
    clearTimeout(deadline);
    if (closesAt) {
      const wait = Date.parse(closesAt) - Date.now();
      if (wait > 0 && wait < 2147483000) deadline = setTimeout(check, wait + 250);
    }
  }
  async function check() {
    if (!active || document.hidden || !page.value || phase.value === 'closed' || busy.value) return;
    const request = version;
    const { data } = await client.rpc('s5_awards_status');
    if (!active || request !== version || !data) return;
    if (data.phase !== phase.value) await load();
    else if (data.closes_at !== page.value.closes_at) {
      page.value = { ...page.value, closes_at: data.closes_at };
      scheduleDeadline(data.closes_at);
    }
  }
  async function run(method, args, fallback) {
    if (busy.value) return;
    const request = version;
    error.value = '';
    busy.value = true;
    const reply = await client.rpc(method, args);
    if (!active || request !== version) return;
    busy.value = false;
    if (reply.error) {
      error.value = reply.error.code === 'P0001' ? reply.error.message : fallback;
      check();
      return;
    }
    return reply;
  }
  async function save(key, choices) {
    if (!account || phase.value !== 'open') return false;
    const ok = await run('s5_awards_vote', {
      p_account: account, p_category: key, p_choices: choices, p_previous: page.value.mine[key] || [],
    }, 'Your vote could not be saved. Please try again.');
    if (!ok) return false;
    page.value = { ...page.value, mine: { ...page.value.mine, [key]: choices } };
    results.value = null;
    return true;
  }
  async function manage(action, options) {
    if (!page.value?.owner) return;
    const ok = await run('s5_awards_' + action, options, 'Could not update voting. Please try again.');
    if (ok) await load();
    return !!ok;
  }
  async function getResults() {
    if (phase.value !== 'closed' && !page.value?.owner) return;
    const reply = await run('s5_awards_results', {}, 'Could not load the results. Please try again.');
    if (reply) results.value = reply.data;
  }
  onMounted(() => {
    client = getSupabaseClient();
    auth = subscribeAccountAuth(client, session => {
      const id = session?.user?.id || null;
      if (account === id && page.value) return;
      account = id;
      load();
    });
    timer = setInterval(check, 30000);
    document.addEventListener('visibilitychange', check);
  });
  onBeforeUnmount(() => {
    active = false;
    clear();
    auth?.unsubscribe();
    clearInterval(timer);
    document.removeEventListener('visibilitychange', check);
  });
  return { page, phase, results, loading, busy, error, load, save, manage, getResults };
}
