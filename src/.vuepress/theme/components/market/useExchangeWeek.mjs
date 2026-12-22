import { useReaderSession } from '../labs/readerSession.mjs';
import { computed, inject, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import loaders from '@temp/spotlightStats.js';
import { writeSeason, readSeason } from '../communitySeason/seasonStorage.mjs';
import { saveFeatured } from './replayPicks.mjs';
import { applyAction, getEntry, rosterFor, stageAt, timeAt, milestones } from '../communitySeason/seasonGame.mjs';
import { activeReader, seasonKey } from '../communitySeason/week.mjs';
import { episodes } from '../communitySeason/seasonData.mjs';
import { useCommunityRankings } from '../labs/useCommunityRankings.mjs';
import { rankingKey, rankingRounds } from '../labs/rankings.mjs';
import { exchangeStoreKey } from './exchange.mjs';
import { exchangeWeek } from './exchangeWeek.mjs';
import { tradingSummary } from './tradingSummary.mjs';

export function useExchangeWeek(home, slate, offline, account, user) {
  const store = useReaderSession();
  const spoilers = inject('spoilers');
  const season = shallowRef(null), profiles = shallowRef(null), saved = shallowRef({});
  const { data:votes } = useCommunityRankings(home);
  const official = computed(() => profiles.value ? rankingRounds(profiles.value) : null);
  const damaged = ref(false), now = ref(Date.now()), revealed = ref(false);
  const stage = computed(() => season.value ? stageAt(season.value, now.value) : 0);
  const trade = computed(() => tradingSummary(saved.value.wallet,account.value,true));
  const reader = computed(() => activeReader(season.value,user.value?.id));
  const voteError = ref(''), busy = ref(false);
  const keys = computed(() => official.value ? [...official.value.keys()] : [episodes[0].number - 1,...episodes.map(ep => ep.number)]);
  const week = computed(() => {
    const concealed = !spoilers.ready || (spoilers.hidden && !revealed.value);
    return exchangeWeek({
      reader:reader.value, season:season.value, slate:slate.value, trade:trade.value, now:now.value,
      votes:votes.value, official:official.value, damaged:damaged.value, offline:offline.value, concealed,
      drafts:saved.value,
    });
  });
  watch([stage, () => season.value?.start, () => slate.value.previous?.key, () => trade.value.lastEpisode,
    () => votes.value?.rounds.findLast(r => r.status === 'closed')?.episode, () => spoilers.hidden, account, home], () => { revealed.value = false; });

  async function save(action) {
    if (busy.value || !active || !home.value || week.value.concealed) return false;
    const start = season.value?.start, id = reader.value;
    busy.value = true;
    voteError.value = '';
    try {
      if (['ballot','roster','captain'].includes(action.type) && start != null) {
        const previous = week.value.fantasy;
        await writeSeason(store,next => {
          if (!active || !home.value || next.start !== start || activeReader(next,user.value?.id) !== id)
            throw new Error('The replay or reader changed. Check your choice and try again.');
          if (action.type !== 'ballot') {
            const player = next.players[id], team = rosterFor(player,action.index);
            if (action.type === 'roster' ? team.length : !previous ||
                previous.team.some((name,i) => team[i] !== name) ||
                previous.captain !== getEntry(player,action.index).captain)
              throw new Error('Your team changed in another tab. Review the new lineup and try again.');
          }
          applyAction(next,id,action,Date.now());
        });
      } else if (action.type === 'pick' && week.value.pick?.local) {
        await saveFeatured(store,account.value,week.value.pick,action.side);
      } else throw new Error('This question is no longer open.');
      return true;
    } catch (e) {
      voteError.value = e.message || 'Couldn’t save your choice.';
      return false;
    } finally {
      busy.value = false;
      sync();
    }
  }
  let timer, active = false, requested = false;
  function sync() {
    clearTimeout(timer);
    if (!active || !home.value) return;
    now.value = Date.now();
    try {
      season.value = readSeason(store);
      damaged.value = false;
    } catch {
      season.value = null;
      damaged.value = true;
    }
    try {
      const data = { wallet:store.getItem(exchangeStoreKey) };
      for (const n of keys.value) data[n] = store.getItem(rankingKey(n));
      saved.value = data;
    } catch { saved.value = {}; }

    if (!requested && !profiles.value) {
      requested = true;
      loaders.s5().then(m => { if (active) { profiles.value = m.default; sync(); } })
        .catch(() => { requested = false; });
    }
    if (season.value && stage.value < milestones.length) {
      const end = timeAt(season.value,stage.value) - season.value.offset;
      timer = setTimeout(sync,Math.max(1,Math.min(end,week.value.nextChange ?? Infinity) - Date.now()));
    }
  }
  function changed(event) {
    if (!event.key || event.key === seasonKey || event.key === exchangeStoreKey || keys.value.some(n => rankingKey(n) === event.key)) sync();
  }
  function resume() { if (!document.hidden) sync(); }
  // The replay clock runs for readers who skip Fantasy too. Merely opening
  // This Week creates no team, ballot, ranking, wallet or trade.
  async function enter() {
    voteError.value = '';
    sync();
    if (!active || !home.value || season.value || damaged.value) return;
    try {
      await writeSeason(store,() => active && home.value ? undefined : false);
      sync();
    } catch { damaged.value = true; }
  }
  watch(home,enter);
  watch(() => week.value.nextChange,sync);
  onMounted(() => {
    active = true;
    enter();
    window.addEventListener('storage',changed);
    window.addEventListener('focus',resume);
    document.addEventListener('visibilitychange',resume);
  });
  onBeforeUnmount(() => {
    active = false;
    clearTimeout(timer);
    window.removeEventListener('storage',changed);
    window.removeEventListener('focus',resume);
    document.removeEventListener('visibilitychange',resume);
  });
  return { week, season, reader, save, busy, voteError, retry:enter, reveal:() => { revealed.value = true; } };
}
