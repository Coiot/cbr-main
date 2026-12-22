import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { useReaderSession } from './readerSession.mjs';

// The private draft and the ballot submitted to the group are separate.
// Only a confirmed submit, replace or withdraw action sends an order.
export function useCommunityRankings(enabled) {
  const store = useReaderSession();
  const data = shallowRef(null), saving = ref(false), failure = ref('');
  let active = false, request, timer, channel;

  function schedule() {
    clearTimeout(timer);
    if (!active || !enabled.value || document.hidden) return;
    const now = Date.now();
    let delay = 30000;
    for (const round of data.value?.rounds || []) {
      const end = round.status === 'pending' ? round.opensAt : round.closesAt;
      if (end > now) delay = Math.min(delay,end - now + 100);
    }
    timer = setTimeout(refresh,delay);
  }

  async function load(ballot) {
    if (!active || !enabled.value || saving.value) return false;
    clearTimeout(timer);
    request?.abort();
    request = new AbortController();
    const { signal } = request;
    saving.value = !!ballot;
    failure.value = '';
    try {
      const { result:next, conflict } = await store.submit('rankings.json',ballot,signal);
      if (signal.aborted) return false;
      if (!Array.isArray(next.rounds)) throw new Error();
      data.value = next;
      if (conflict) {
        failure.value = 'Voting changed before your ballot arrived. Check the current round.';
        return false;
      }
      if (ballot) channel?.postMessage('changed');
      return true;
    } catch {
      if (!signal.aborted) failure.value = ballot
        ? 'Couldn’t confirm your submission. Refresh to check your ballot.'
        : 'Couldn’t refresh the community rankings. You can still edit your draft.';
      return false;
    } finally {
      if (!signal.aborted) {
        saving.value = false;
        schedule();
      }
    }
  }

  function refresh() { if (!document.hidden) load(); }
  watch(enabled, on => {
    if (on) refresh();
    else {
      clearTimeout(timer);
      if (!saving.value) request?.abort();
    }
  });
  onMounted(() => {
    active = true;
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel('cbr.localCommunityRankings.v1');
      channel.onmessage = refresh;
    }
    document.addEventListener('visibilitychange',refresh);
    window.addEventListener('focus',refresh);
    refresh();
  });
  onBeforeUnmount(() => {
    active = false;
    request?.abort();
    channel?.close();
    clearTimeout(timer);
    document.removeEventListener('visibilitychange',refresh);
    window.removeEventListener('focus',refresh);
  });
  return { data, saving, failure, refresh, submit:(episode,order) => load({episode,order}) };
}
