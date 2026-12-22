<template>
  <section class="exchange" :class="embedded ? 'credit-trading' : 'supporter-page lab'">
    <LabHeader v-if="!embedded" editor title="Cylinder Exchange" :season="viewingDraft ? draftPreview.setup.season : 5"
      :description="viewingDraft ? 'Preview questions and results privately.' : 'Predict the next episode. Prices are in play credits per share.'">
      <div class="lab-actions exchange-actions">
        <button aria-haspopup="dialog" @click="dialog = 'rules'"><ReaderIcon name="info" />{{ viewingDraft ? 'How to play' : 'How to trade' }}</button>
        <button v-if="wallet" aria-haspopup="dialog" @click="dialog = 'settings'"><ReaderIcon name="settings" />Settings</button>
        <button v-if="DraftMarketSetup" aria-haspopup="dialog" @click="dialog = 'drafts'"><ReaderIcon name="layers" />Drafts</button>
      </div>
    </LabHeader>
    <DraftMarketSetup v-if="!embedded && DraftMarketSetup" :open="dialog === 'drafts'" @dismiss="closeDialog"
      @draft-preview-change="setDraftPreview" @view-draft="openDraftView" />
    <p v-if="accessMessage" role="status">{{ accessMessage }}</p>
    <p v-if="error && !dialog && !selected" role="alert">{{ error }}</p>
    <p v-else-if="embedded && state && route.query.market && !requestedMarket && view === 'Markets'" role="alert">
      This replay market has closed. The latest questions are below.
    </p>
    <template v-if="state && wallet">
      <section v-if="!viewingDraft" class="balance supporter-panel" :aria-label="embedded ? 'Current replay' : 'Current replay and balance'">
        <div v-if="!embedded" class="funds">
          <ExchangeCoin />
          <div><small>Available credits</small><strong>{{ fmt(wallet.cash) }}</strong></div>
        </div>
        <div v-if="shareCount" class="total"><small>Balance if you sell all</small><strong>≈ {{ fmt(portfolioValue(state,wallet,current)) }}</strong></div>
        <div class="episode">
          <svg v-if="embedded" class="wings" viewBox="0 0 58 32" aria-hidden="true" fill="currentColor">
            <path d="M0 5h17l3 5H5zm7 8h13l3 5H12zm7 8h8l3 5h-6zM58 5H41l-3 5h15zm-7 8H38l-3 5h11zm-7 8h-8l-3 5h6z"/>
            <path fill-rule="evenodd" d="m29 0 8 12-8 20-8-20zm0 8-3 5 3 8 3-8z"/>
          </svg>
          <strong>{{ end ? 'Episode ' + end.episode : 'Replay complete' }}</strong>
          <small v-if="end && (view === 'Results' || view === 'Wallet')">Open for trading</small>
          <small v-else-if="end">Turns {{ start.turn }}–{{ end.turn }}</small>
          <small v-else>Turn {{ start.turn }}</small>
        </div>
        <button v-if="end && view === 'Results' && state.round" @click="view = 'Markets'">View markets <ReaderIcon name="next" /></button>
        <button v-else-if="end" aria-haspopup="dialog" :disabled="busy" @click="dialog = 'settle'"><ReaderIcon name="eye" />{{ embedded ? 'Finish episode' : 'Reveal results' }}</button>
        <button v-else aria-haspopup="dialog" :disabled="busy" @click="dialog = 'replay'">Replay season</button>
      </section>
      <div ref="navigation" class="market-tabs">
        <label v-if="embedded" class="replay-view">
          <ExchangeGlyph :name="sectionIcons[view]" />
          <select v-model="view" aria-label="Replay view">
            <option v-for="name in sections" :key="name" :value="name">{{ name }}{{ name === 'My shares' && shareCount ? ' (' + shareCount + ')' : '' }}</option>
          </select>
          <ReaderIcon name="right" :size="16"/>
        </label>
        <div v-else class="section-tabs" role="group" aria-label="Exchange sections">
          <button v-for="name in sections" :key="name" :aria-pressed="view === name" @click="view = name">
            {{ name }}<span v-if="name === 'My shares' && shareCount">{{ shareCount }}</span>
          </button>
        </div>
        <div v-if="view === 'Markets' && draftPreview" class="lab-switch preview-views" role="group" aria-label="Markets view">
          <button type="button" :aria-pressed="marketsView === 'replay'" @click="marketsView = 'replay'">Replay markets</button>
          <button type="button" :aria-pressed="marketsView === 'draft'" @click="marketsView = 'draft'">Draft preview</button>
        </div>
        <div v-if="view === 'Results' && hasRevealedDraft" class="lab-switch preview-views" role="group" aria-label="Results view">
          <button type="button" :aria-pressed="resultsView === 'replay'" @click="resultsView = 'replay'">Replay results</button>
          <button type="button" :aria-pressed="resultsView === 'draft'" @click="resultsView = 'draft'">Draft preview</button>
        </div>
        <div v-if="end && view === 'Markets' && !viewingDraft" class="market-tools">
          <label><ReaderIcon name="search" /><input type="search" v-model="search" placeholder="Search markets" aria-label="Search markets or civilizations"></label>
          <label class="category">
            <select v-model="category" aria-label="Market category">
              <option value="All Markets">All categories</option><option v-for="group in categories" :key="group">{{ group }}</option>
            </select>
            <ReaderIcon name="right" :size="16" />
          </label>
        </div>
      </div>
      <p v-if="message && view !== 'Markets' && !viewingDraft" class="lab-notice" role="status">{{ message }}</p>
      <DraftMarketPreview v-if="viewingDraftMarkets" :setup="draftPreview.setup" :result-episode="draftPreview.resolution?.episode"
        :picks="draftPicks" :revealed="draftRevealed" @pick="setDraftPick" @reveal="openDraftView('Results')" @reset="resetDraftPreview" />
      <template v-else-if="view === 'Markets'">
        <div v-if="embedded && (hasTeamMarkets || teamIndex >= 0)" class="team-filter">
          <button v-if="hasTeamMarkets" :aria-pressed="teamOnly" @click="teamOnly = !teamOnly">
            <ReaderIcon v-if="teamOnly" name="check" :size="16"/>My team
          </button>
          <small v-if="teamIndex >= 0 && Number(route.query.team) !== end?.episode" role="status">
            Your Episode {{ route.query.team }} team is on a different replay week. Trading {{ end ? 'is on Episode ' + end.episode : 'has finished' }}.
          </small>
          <small v-else-if="hasTeamMarkets">{{ personal.team.join(', ') }}</small>
          <router-link v-if="teamIndex >= 0" :to="weekLocation('Fantasy Draft',teamIndex)">Back to draft</router-link>
        </div>
        <p v-if="end && !end.officialRanks">Episode {{ end.episode }} Power Rankings aren’t available yet. You can still trade on episode predictions.</p>
        <div v-if="filtered.length" class="market-groups">
          <section v-for="group in marketGroups" :key="group.title" class="market-group" :class="{ predictions: !group.stock }">
            <div class="group-heading">
              <h2><ExchangeGlyph :name="group.stock ? 'crown' : 'compass'" />{{ group.title }} <small>{{ group.markets.length }}</small></h2>
              <p>{{ group.hint }}</p>
              <small v-if="group.stock || !embedded" class="unit">Credits per share</small>
              <small v-else-if="pickCount" class="unit" role="status">{{ pickCount }} {{ pickCount === 1 ? 'pick' : 'picks' }} saved</small>
            </div>
            <div class="markets supporter-panel" :class="{ rankings: group.stock }">
              <article v-for="m in group.markets" :key="m.id" class="market" :aria-label="m.title"
                :id="'replay-market-' + m.id" :class="{ featured:requestedMarket === m.id }" tabindex="-1">
                <div class="market-head">
                  <div class="emblems">
                    <span v-for="civ in m.civs" :key="civ" class="emblem" :title="civ" :style="rosterEmblem(...emblems[civ])" aria-hidden="true"></span>
                  </div>
                  <div v-if="m.stock">
                    <h3>{{ m.civs[0] }}</h3>
                    <small v-if="personal.ranks.has(rankKey(m.civs[0]))" class="personal-rank">
                      Your Ep. {{ end.episode }} rank, #{{ personal.ranks.get(rankKey(m.civs[0])) }}
                    </small>
                    <router-link :to="'/albums/pr/s5pr'+start.episode+'/'">#{{ start.officialRanks[m.civs[0]] }} in Episode {{ start.episode }}</router-link>
                  </div>
                  <div v-else>
                    <h3 :id="'replay-question-' + m.id">{{ m.title }}</h3>
                    <small>{{ m.key === 'podium' || m.key === 'crown' ? 'Episode ' + start.episode : 'Turn ' + start.turn }}, {{ m.reading(start) }}</small>
                  </div>
                </div>
                <div v-if="embedded && !m.stock" class="pick-actions">
                  <ExchangeChoices :question-id="'replay-question-' + m.id" :pick="pickFor(m)"
                    :disabled="busy" @pick="answer(m,$event)" />
                  <button class="offer" aria-haspopup="dialog" :aria-label="'Preview a trade on ' + m.title"
                    @click="openTicket(m,pickFor(m)?.toLowerCase() || 'yes')">
                    <span>Trade <ReaderIcon name="right" :size="15" /></span>
                    <small v-if="pickFor(m)">{{ pickFor(m) }}, {{ quote(state,m,pickFor(m).toLowerCase(),1) }} cr</small>
                  </button>
                </div>
                <div v-else class="quotes">
                  <button v-for="side in sides" :key="side" aria-haspopup="dialog"
                    :aria-label="'Buy ' + sideName(m,side) + ' on ' + m.label + ' for ' + quote(state,m,side,1) + ' credits per share'"
                    @click="openTicket(m,side)">
                    <b>{{ sideName(m,side) }}</b><span>{{ quote(state,m,side,1) }}</span>
                  </button>
                </div>
                <div v-if="positions.includes(m) || (message && lastMarket === m.id)" class="trade-footer">
                  <small v-if="message && lastMarket === m.id" role="status"><ExchangeCheck />{{ message }}</small>
                  <div v-if="positions.includes(m)" class="held-actions">
                    <button v-for="side in owned(m)" :key="side" @click="openTicket(m,side,true)" aria-haspopup="dialog"
                      :aria-label="'Sell ' + sideName(m,side) + ' on ' + m.label">
                      Sell {{ Math.min(wallet.positions[m.id][side],100) }} {{ sideName(m,side) }} <ReaderIcon name="next" :size="15" />
                    </button>
                  </div>
                </div>
              </article>
            </div>
          </section>
        </div>
        <ExchangeEmpty v-else-if="end" icon="compass" title="No markets match these filters." action="Clear filters" @action="clearFilters">
          Try another civilization or category.
        </ExchangeEmpty>
        <ExchangeEmpty v-else icon="flag" title="Replay complete" action="View results" @action="view = 'Results'">
          Review your picks and payouts or replay the season with your current balance.
        </ExchangeEmpty>
      </template>
      <DraftMarketResults v-else-if="viewingDraftResults" v-bind="draftPreview" :picks="draftPicks" />
      <TradingAccount v-else :key="[account, state.replay, state.round, view].join('/')" :view="view" :state="state"
        :wallet="wallet" :account="account" :positions="positions" @sell="(market,side) => openTicket(market,side,true)" @go="showExchangeSection" />
      <details v-if="view === 'Markets' && end && state.tape?.length && !viewingDraft" class="tape">
        <summary>Recent trades <ReaderIcon name="right" :size="16" /></summary>
        <ul class="entries supporter-panel"><li v-for="(print,i) in state.tape.slice(0,8)" :key="i">
          <span><strong>{{ activityText(print.label) }}</strong><small>Turn {{ print.id.split('-')[0] }}, {{ print.actor }} {{ print.sell ? 'sold' : 'bought' }} {{ print.qty }} {{ activityText(print.side) }}</small></span><b>{{ fmt(Math.abs(print.delta)) }} {{ Math.abs(print.delta) === 1 ? 'credit' : 'credits' }}</b>
        </li></ul>
      </details>
      <TradingTicket v-if="selected" :key="account + selected.market.id" :state="state" :wallet="wallet"
        v-bind="selected" :busy="busy" :error="error" @dismiss="closeDialog" @order="place"/>
      <ReplayConfirmation v-if="(dialog === 'settle' && end) || (dialog === 'replay' && !end)"
        :finish="dialog === 'settle'" :round="state.round" :balance="wallet.cash" :shares="shareCount"
        :markets="positions.length" :picks="pickCount" :busy="busy" :error="error" @dismiss="closeDialog"
        @confirm="dialog === 'settle' ? advance() : restart()" />
    </template>
    <p v-else-if="!error" role="status">Loading the exchange…</p>
    <ExchangeSettings v-if="dialog === 'settings' && state" v-model:demo="demo" :open="!!end"
      :account="user ? (supporter ? 'Supporter' : 'Reader') : ''" :paused="!!state.paused" :seconds="tickMs / 1000"
      :month="monthLabel(0)" :next-month="monthLabel(1)" :has-supporter="!!state.wallets['demo:supporter']"
      :apply="applySetting" :error="error" @dismiss="closeDialog" />
    <ExchangeGuide v-if="dialog === 'rules'" :mode="viewingDraft ? 'preview' : 'trade'" :picks="embedded" @dismiss="closeDialog" />
  </section>
</template>
<script setup>
import { computed, defineAsyncComponent, nextTick, onMounted, onBeforeUnmount, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { replayPick, setReplayPick } from '../components/market/replayPicks.mjs';
import ExchangeChoices from '../components/market/ExchangeChoices.vue';
import { readerReplay } from '../components/market/readerReplay.mjs';
import { rankKey, rankingKey } from '../components/labs/rankings.mjs';
import { seasonKey, weekLocation } from '../components/communitySeason/week.mjs';
import { episodes } from '../components/communitySeason/seasonData.mjs';
import { getSupabaseClient } from '../supabaseClient.js';
import { useReaderSession } from '../components/labs/readerSession.mjs';
import { rosterEmblem } from '../components/voting/rosterEmblem.js';
import ExchangeCheck from '../components/market/ExchangeCheck.vue';
import ExchangeCoin from '../components/market/ExchangeCoin.vue';
import ExchangeGlyph from '../components/market/ExchangeGlyph.vue';
import ExchangeGuide from '../components/market/ExchangeGuide.vue';
import TradingAccount from '../components/market/TradingAccount.vue';
import TradingTicket from '../components/market/TradingTicket.vue';
import {
  frames, markets, emblems, exchangeStoreKey as storeKey, walletId,
  quote, grant, trade, settle, freshExchange, simulate, reopen, sideName, activityText, portfolioValue,
} from '../components/market/exchange.mjs';
import LabHeader from '../components/labs/LabHeader.vue';
import ExchangeSettings from '../components/market/ExchangeSettings.vue';
import ExchangeEmpty from '../components/market/ExchangeEmpty.vue';
import ReplayConfirmation from '../components/market/ReplayConfirmation.vue';
import ReaderIcon from '../components/albums/ReaderIcon.vue';
import { normalizeName } from '../../data/historyLinks.mjs';

const props = defineProps({ embedded: Boolean });
const route = useRoute(), router = useRouter();
const demo = defineModel('demo', { type: String, default: 'reader' });
const walletRequested = defineModel('walletRequested', { type: Boolean, default: false });
const emit = defineEmits(['balance-change']);
defineExpose({ showHelp: () => { dialog.value = 'rules'; }, showSettings: () => { if (wallet.value) dialog.value = 'settings'; } });
const DraftMarketSetup = import.meta.env.DEV
  ? defineAsyncComponent(() => import('../components/market/DraftMarketSetup.vue'))
  : null;
const DraftMarketPreview = import.meta.env.DEV
  ? defineAsyncComponent(() => import('../components/market/DraftMarketPreview.vue'))
  : null;
const DraftMarketResults = import.meta.env.DEV
  ? defineAsyncComponent(() => import('../components/market/DraftMarketResults.vue'))
  : null;
const user=ref(null), supporter=ref(false), state=ref(null), ready=ref(false);
const busy=ref(false), message=ref(''), error=ref(''), accessMessage=ref(''), selected=ref(null);
const account=computed(()=>walletId(user.value, demo.value));
const wallet=computed(()=>state.value?.wallets[account.value]);
const start=computed(()=>frames[state.value.round]), end=computed(()=>frames[state.value.round+1]);
const current=computed(()=>state.value ? markets(state.value.round) : []);
const category=ref('All Markets');
const pickFor = market => replayPick(state.value,account.value,market);
const pickCount = computed(() => current.value.filter(m => !m.stock && pickFor(m)).length);
const requestedMarket = computed(() => {
  const id = route.query.market;
  if (!props.embedded || !state.value || !id || !current.value.some(m => m.id === id)) return null;
  if (route.query.replay != null && String(state.value.replay ?? 0) !== route.query.replay) return null;
  return id;
});
const categories=computed(()=>[...new Set(current.value.map(m=>m.category))].sort());
const sectionIcons = { Markets:'trade', 'My shares':'shares', Results:'payouts', Wallet:'wallet' };
const sections = Object.keys(sectionIcons);
const sectionQueries = { 'My shares':'holdings', Results:'payouts', Wallet:'wallet' };
const sides = ['yes', 'no'];
const view = ref('Markets'), search = ref(''), dialog = ref('');
const draftPreview = ref(null), draftPicks = ref({}), draftRevealed = ref(false);
const marketsView = ref('replay'), resultsView = ref('replay');
const hasRevealedDraft = computed(() => draftRevealed.value && Boolean(draftPreview.value?.resolution));
const viewingDraftMarkets = computed(() => view.value === 'Markets' && marketsView.value === 'draft' && draftPreview.value !== null);
const viewingDraftResults = computed(() => view.value === 'Results' && resultsView.value === 'draft' && hasRevealedDraft.value);
const viewingDraft = computed(() => viewingDraftMarkets.value || viewingDraftResults.value);
const personal = ref({ team:[], ranks:new Map() });
const teamIndex = computed(() => episodes.findIndex(ep => ep.number === Number(route.query.team)));
const teamOnly = ref(false);
const matchesTeam = market => market.civs.some(civ => personal.value.team.includes(civ));
const hasTeamMarkets = computed(() => current.value.some(matchesTeam));
function readPersonal() {
  if (!props.embedded || !state.value) return;
  personal.value = readerReplay(store,end.value?.episode,Date.now(),user.value?.id);
  if (!hasTeamMarkets.value) teamOnly.value = false;
}
watch([() => state.value?.round, () => route.query.team, () => user.value?.id], () => {
  readPersonal();
  teamOnly.value = hasTeamMarkets.value && Number(route.query.team) === end.value?.episode;
});
const filtered = computed(() => {
  const term = normalizeName(search.value);
  return current.value.filter(m => (!teamOnly.value || matchesTeam(m)) && (category.value === 'All Markets' || m.category === category.value)
    && normalizeName([m.title, m.label, m.category, ...m.civs, m.stock ? 'rank shares stock' : ''].join(' ')).includes(term));
});
const marketGroups = computed(() => {
  const rankShares = {
    title: 'Power Rankings', stock: true, markets: filtered.value.filter(m => m.stock),
    hint: 'High rank pays 100 for 1st. Low rank pays 100 for 11th or lower.',
  };
  const predictions = {
    title: 'Episode predictions', stock: false, markets: filtered.value.filter(m => !m.stock),
    hint: props.embedded ? 'Pick Yes or No for free. Trade shares on the same question if you like.'
      : 'Each winning share pays 100 credits. A losing share pays 0.',
  };
  return (props.embedded ? [predictions,rankShares] : [rankShares,predictions]).filter(group => group.markets.length);
});
const owned = m => sides.filter(side => wallet.value.positions[m.id]?.[side] > 0);
const lastMarket = ref(''), navigation = ref(null);
watch(() => wallet.value?.cash, () => emit('balance-change'));
// A header click can arrive before the lazy trading view has loaded its account.
watch([walletRequested, wallet], ([requested, currentWallet]) => {
  if (!requested || !currentWallet) return;
  walletRequested.value = false;
  view.value = 'Wallet';
  nextTick(() => navigation.value?.querySelector('.replay-view select,[aria-pressed=true]')?.focus({ preventScroll:true }));
});
watch(requestedMarket, async id => {
  if (!id || view.value !== 'Markets') return;
  clearFilters();
  await nextTick();
  const question = document.getElementById('replay-market-' + id);
  question?.focus({preventScroll:true});
  question?.scrollIntoView({block:'center'});
});
function setDraftPreview(preview) {
  const changedSetup = preview?.setup !== draftPreview.value?.setup;
  if (changedSetup) resetDraftPreview();
  else if (preview?.resolution !== draftPreview.value?.resolution) hideDraftResults();
  if (!preview) marketsView.value = 'replay';
  draftPreview.value = preview;
}
function resetDraftPreview() {
  draftPicks.value = {};
  hideDraftResults();
}
function hideDraftResults() {
  draftRevealed.value = false;
  resultsView.value = 'replay';
}
function setDraftPick(number, side) {
  if (!draftRevealed.value) draftPicks.value[number] = side;
}
function openDraftView(section) {
  if (section === 'Markets') {
    marketsView.value = 'draft';
  } else {
    if (!draftPreview.value?.resolution) return;
    draftRevealed.value = true;
    resultsView.value = 'draft';
  }
  showExchangeSection(section);
}
async function showExchangeSection(section) {
  view.value = section;
  await nextTick();
  navigation.value?.querySelector('.replay-view select,[aria-pressed=true]')?.focus({ preventScroll: true });
  navigation.value?.scrollIntoView({ block: 'start' });
}
function clearFilters() {
  teamOnly.value = false;
  category.value = 'All Markets';
  search.value = '';
}
function openTicket(market, initialSide, selling = false) {
  message.value = error.value = '';
  selected.value = { market, initialSide, selling };
}
function closeDialog() {
  selected.value = null;
  dialog.value = error.value = '';
}
watch(view, name => {
  message.value = '';
  if (!props.embedded || route.query.view !== 'trading' || sectionQueries[name] === route.query.section) return;
  router.replace({path:route.path, query:{ ...route.query, section:sectionQueries[name], market:undefined, replay:undefined }});
});
watch(() => route.query.section, section => {
  if (props.embedded && route.query.view === 'trading' && state.value) {
    view.value = sections.find(name => sectionQueries[name] === section) ?? 'Markets';
  }
});
const positions=computed(()=>current.value.filter(m=>{const p=wallet.value?.positions[m.id];return p && (p.yes || p.no)}));
const shareCount = computed(() => positions.value.reduce((sum,m) => {
  const { yes, no } = wallet.value.positions[m.id];
  return sum + yes + no;
}, 0));
const fmt=n=>n.toLocaleString('en');
function monthIndex(offset=0) {
  const date=new Date();
  return date.getUTCFullYear()*12+date.getUTCMonth()+offset;
}
function monthLabel(offset) {
  const month = monthIndex((state.value?.demoMonth || 0) + offset);
  return new Date(Date.UTC(Math.floor(month/12),month%12)).toLocaleDateString('en',{month:'short',year:'numeric',timeZone:'UTC'});
}
const store=useReaderSession();
let client,epoch=0,alive=true,lastVerifiedMonth=-1;
function read() {
  const raw=store.getItem(storeKey);
  return raw ? JSON.parse(raw) : freshExchange();
}
function show(next) {
  const initial = !state.value;
  if (next.round !== state.value?.round) {
    marketsView.value = 'replay';
    resultsView.value = 'replay';
    closeDialog();
    clearFilters();
    message.value = '';
    view.value = frames[next.round + 1] ? 'Markets' : 'Results';
    if (initial && props.embedded) {
      const section = sections.find(name => sectionQueries[name] === route.query.section);
      if (section && section !== 'Markets') view.value = section;
    }
  }
  state.value=next;
  if (!categories.value.includes(category.value)) category.value='All Markets';
}
// Reload and commit inside the same origin lock so two tabs cannot spend the same credits.
async function update(edit) {
  const id=account.value,version=epoch;
  if(!ready.value)return;
  try {
    if(!navigator.locks)throw new Error('Open this lab on localhost with browser storage enabled.');
    await navigator.locks.request(storeKey,async ()=>{
      if(!alive || version!==epoch || id!==account.value)return;
      const next=read();
      grant(next,id,user.value ? supporter.value && lastVerifiedMonth===monthIndex() : demo.value==='supporter',monthIndex(user.value?0:next.demoMonth));
      if (edit?.(next,id) === false) return;
      await store.save(storeKey,JSON.stringify(next));
      show(next);
      if (edit && !selected.value) error.value = '';
    });
    return alive && version===epoch && id===account.value;
  } catch(e){error.value=e.message;return false}
}
async function answer(market,side) {
  if (busy.value || !ready.value) return;
  busy.value = true;
  const replay = state.value.replay ?? 0;
  const next = pickFor(market) === side ? null : side;
  await update((state,id) => setReplayPick(state,id,market.id,replay,next));
  busy.value = false;
}
async function place(order) {
  if(busy.value)return;
  busy.value=true;
  if (await update((s,id) => trade(s,id,order.market,order.side,order.qty,order.sell,order.expected))) {
    closeDialog();
    lastMarket.value = order.market.id;
    message.value = (order.sell ? 'Sold ' : 'Bought ') + order.qty + ' ' + sideName(order.market, order.side)
      + (view.value === 'Markets' ? '' : ' on ' + order.market.label) + ' for ' + fmt(Math.abs(order.expected)) + ' credits.';
  }
  busy.value = false;
}
async function advance() {
  const round = state.value.round;
  if (busy.value) return;
  busy.value = true;
  if (await update(s => settle(s,round))) view.value = 'Results';
  busy.value = false;
}
const tickMs=12000;
function tick(manual=false) {
  if (!state.value || !end.value || busy.value || document.hidden || !ready.value) return;
  if (!manual && (state.value.paused || Date.now()-(state.value.lastTick || 0)<tickMs)) return;
  const round=state.value.round;
  return update(s=>{
    if (s.round!==round || (!manual && (s.paused || Date.now()-(s.lastTick || 0)<tickMs))) return false;
    simulate(s,round);
    s.lastTick=Date.now();
  });
}
async function restart() {
  if (busy.value) return;
  busy.value = true;
  await update(s => reopen(s));
  busy.value = false;
}
async function applySetting(action) {
  if (action === 'round') return tick(true);
  if (action === 'pause' || action === 'resume') {
    return update(s => {
      s.paused = action === 'pause';
      s.lastTick = Date.now();
    });
  }
  if (action === 'month' && !user.value) {
    const expected = state.value.demoMonth;
    return update(s => {
      if (s.demoMonth !== expected) throw new Error('The demo month changed. Check the new date and try again.');
      s.demoMonth++;
      if (s.wallets['demo:supporter']) grant(s,'demo:supporter',true,monthIndex(s.demoMonth));
    });
  }
}
async function identify(session) {
  const version=++epoch;
  user.value=session?.user || null;
  supporter.value=false;accessMessage.value='';ready.value=false;message.value='';selected.value=null;
  if(user.value){
    try{
      const {data,error:err}=await client.rpc('has_supporter_access');
      if(!alive || version!==epoch)return;
      if(err)throw err;
      supporter.value=data===true;
      lastVerifiedMonth=monthIndex();
    }catch{
      if(!alive || version!==epoch)return;
      accessMessage.value='Supporter access could not be verified. Your reader allowance is available.';
    }
  }
  ready.value=true;
  await update();
}
watch(demo, () => { message.value = ''; selected.value = null; update(); });
function changed(e) {
  if (e.key === storeKey) {
    try { show(read()); } catch { error.value = 'Could not read the local exchange.'; }
  }
  if (e.key === null || e.key === seasonKey || e.key === rankingKey(end.value?.episode)) readPersonal();
}
function refresh(){if(!document.hidden && user.value)identify({user:user.value});}
let timer, marketTimer;
onMounted(()=>{
  client=getSupabaseClient();
  identify({user:store.user});
  window.addEventListener('storage',changed);
  document.addEventListener('visibilitychange',refresh);
  marketTimer=setInterval(()=>tick(),tickMs);
  timer=setInterval(()=>{if(!document.hidden && user.value && lastVerifiedMonth!==monthIndex())refresh()},60000);
});
onBeforeUnmount(()=>{alive=false;epoch++;clearInterval(timer);clearInterval(marketTimer);window.removeEventListener('storage',changed);document.removeEventListener('visibilitychange',refresh)});
</script>

<style scoped>
.exchange {
  --brass:color-mix(in srgb,#b38c49 63%,var(--panel-bg-color));
  --etch:color-mix(in srgb,var(--brass) 62%,var(--panel-bg-color));
  --paper:color-mix(in srgb,#987136 6%,var(--panel-bg-color));
  --edge-radius:.65rem;
}
.exchange-actions button { font-size:.93rem; background:transparent; padding-inline:.7rem; }
.exchange .balance { display:flex; align-items:center; gap:var(--lab-space); padding-block:1rem; font-variant-numeric:tabular-nums; }
.balance > div { display:grid; line-height:1.25; }
.balance strong { font-size:1.35rem; }
.balance .funds { grid-template-columns:auto 1fr; align-items:center; gap:.8rem; }
.funds svg { width:2.65rem; color:var(--field-label-color); }
.funds strong { display:block; font-size:1.7rem; }
.balance .total { border-inline-start:var(--lab-rule); padding-inline-start:var(--lab-space); }
.balance .episode { margin-left:auto; text-align:right; }
.balance button { color:var(--field-label-color); border-color:var(--field-label-color); }
.credit-trading .balance { border:0; padding:0; background:transparent; }
.credit-trading .balance .episode {
  display:flex; align-items:center; gap:.8rem; order:-1; margin:0; text-align:left;
}
.wings { width:2.8rem; color:var(--field-label-color); }
.credit-trading .episode small { padding-left:.85rem; border-left:1px solid var(--brass); }
.credit-trading .balance .total { display:flex; align-items:center; gap:.6rem; margin-left:auto; border:none; padding:0; }
.balance .total strong { white-space:nowrap; font-variant-numeric:tabular-nums; }
.credit-trading .episode + button { margin-left:auto; }
.credit-trading .balance:has(.total) .episode + button { margin-left:0; }
.credit-trading .balance button { border-radius:.46rem; border-color:var(--brass); }
.credit-trading .balance button:hover { border-color:var(--field-label-color); }
.market-tabs {
  display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:.7rem;
  margin:1.1rem 0 1.45rem; scroll-margin-top:calc(var(--navbar-height) + 1rem);
}
.replay-view { display:flex; position:relative; align-items:center; }
.replay-view svg { position:absolute; color:var(--field-label-color); left:.8rem; width:1.3rem; height:1.3rem; pointer-events:none; }
.replay-view svg:last-child { left:auto; right:.7rem; width:.95rem; transform:rotate(90deg); stroke-width:3; }
.replay-view select { appearance:none; font-weight:700; min-width:12.75rem; padding-inline:2.7rem 2.15rem; cursor:pointer; }
.section-tabs {
  display:flex; gap:.22rem; padding:.22rem; border:var(--lab-rule); border-radius:.65rem; background:var(--panel-bg-color);
}
.market-tabs .section-tabs button {
  min-height:44px; padding:.45rem .92rem; gap:.5rem; border:none; border-radius:.43rem;
  background:transparent; color:var(--color-text-muted);
}
.section-tabs svg { width:1.2rem; height:1.2rem; }
.market-tabs .section-tabs button:hover { color:var(--field-label-color); background:var(--lab-soft); }
.market-tabs .section-tabs button[aria-pressed=true] { color:#171713; background:var(--accent-color); }
.section-tabs span, .group-heading h2 small {
  font-size:.81rem; font-weight:700; color:inherit; padding:.06rem .36rem; border-radius:.28rem;
  background:color-mix(in srgb,currentColor 12%,transparent); font-variant-numeric:tabular-nums;
}
.market-tools { display:grid; grid-template-columns:minmax(0,1fr) 11.4rem; width:min(100%,26rem); gap:.6rem; }
.preview-views + .market-tools { flex:1 0 min(100%,21rem); margin-block:.25rem; }
.market-tools label { display:flex; align-items:center; position:relative; font-weight:400; }
.market-tools svg { position:absolute; left:.75rem; color:var(--color-text-muted); pointer-events:none; }
.market-tools input[type=search] { padding-inline-start:2.25rem; }
.market-tools input::placeholder { color:var(--color-text-muted); opacity:1; }
.market-tools :is(input,select) { font-size:.94rem; }
.exchange h2 { font-size:1.35rem; margin:0; }
.market-tools .category { display:block; position:relative; }
.market-tools .category svg { left:auto; right:.8rem; top:50%; transform:translateY(-50%) rotate(90deg); color:var(--field-label-color); stroke-width:3; }
.market-tools .category select { appearance:none; cursor:pointer; padding-right:2rem; }
.team-filter { display:flex; flex-wrap:wrap; gap:.45rem .85rem; align-items:center; margin:-.25rem 0 1rem; }
.team-filter button[aria-pressed=true] { border-color:var(--accent-color); background:var(--lab-soft); color:var(--field-label-color); }
.team-filter a { font-weight:700; margin-left:auto; }
.market-head .personal-rank { display:block; color:var(--season-mint,var(--field-label-color)); }
.market-groups { display:grid; gap:1.45rem; }
.market-group {
  --enamel:#202e40; --rim:#495366;
  border:1px solid var(--rim); border-radius:var(--edge-radius); background:var(--panel-bg-color);
}
.market-group.predictions { --enamel:#302936; --rim:#635567; }
.group-heading {
  display:flex; align-items:center; flex-wrap:wrap; gap:.3rem 1rem;
  padding:.88rem var(--lab-space); background:var(--enamel); color:#fff8e9;
  border-radius:calc(var(--edge-radius) - 1px) calc(var(--edge-radius) - 1px) 0 0;
  border-bottom:1px solid #ae8b50;
}
.group-heading h2 { display:flex; align-items:center; gap:.65rem; font-size:1.24rem; }
.group-heading h2 svg { width:1.65rem; height:1.65rem; color:#ffd07a; }
.group-heading p { color:#e1e5eb; font-size:.91rem; line-height:1.4; margin:0; }
.group-heading .unit { margin-left:auto; font-size:.9rem; color:#ffda91; }
.market-group .markets { padding:0 var(--lab-space); border:0; background:transparent; }
.market { display:grid; grid-template-columns:minmax(0,1fr) 23rem; column-gap:1rem; align-items:center; padding:.92rem 0; }
.market + .market { border-top:var(--lab-rule); }
.market-head, .emblems, .trade-footer, .held-actions { display:flex; align-items:center; }
.market-head { gap:1rem; }
.emblems { flex:none; }
.emblem {
  width:2.55rem; aspect-ratio:1; background-repeat:no-repeat; border-radius:50%;
  box-shadow:0 0 0 2px var(--panel-bg-color),0 0 0 3px var(--brass);
}
.emblem + .emblem { margin-left:-.55rem; }
.market h3 { margin:0; font-size:1.08rem; line-height:1.25; }
.market-head :is(small,a) { display:block; font-size:.91rem; margin-top:.18rem; line-height:1.35; color:var(--color-text-muted); }
.market-head a:hover { text-decoration:underline; color:var(--field-label-color); }
.credit-trading .market.featured { background:var(--lab-soft); margin-inline:calc(-1 * var(--lab-space)); padding-inline:var(--lab-space); }
.pick-actions { display:grid; align-items:stretch; grid-template-columns:minmax(0,1fr) 7rem; gap:.85rem; }
.pick-actions .choices { margin-top:0; gap:.4rem; }
.pick-actions .offer { background:transparent; border-color:var(--brass); padding:.32rem; gap:.1rem; display:grid; align-content:center; }
.offer span { display:flex; align-items:center; justify-content:center; gap:.14rem; line-height:1.15; }
.offer small { font-size:.81rem; font-weight:500; line-height:1.25; color:var(--color-text-muted); }
.pick-actions .offer:hover { border-color:var(--field-label-color); color:var(--field-label-color); }
.quotes { display:grid; grid-template-columns:1fr 1fr; gap:.65rem; }
.quotes button {
  --choice:color-mix(in srgb,#669ef5 56%,var(--panel-text-color));
  --line:color-mix(in srgb,var(--choice) 46%,var(--panel-bg-color));
  display:flex; justify-content:space-between; gap:.3rem; min-height:2.95rem;
  padding:0 0 0 .85rem; color:var(--choice); border-radius:.42rem;
  background:color-mix(in srgb,var(--choice) 6%,var(--panel-bg-color)); border-color:var(--line);
}
.quotes button:first-child { --choice:var(--field-label-color); }
:global(html[data-theme="light"] .exchange) { --field-label-color:#805009; }
.quotes button:enabled:hover { border-color:var(--choice); background:color-mix(in srgb,var(--choice) 16%,var(--panel-bg-color)); }
.quotes span {
  align-self:stretch; display:grid; place-items:center; min-width:3.3rem; padding:.35rem;
  border-left:1px solid var(--line); background:color-mix(in srgb,var(--choice) 8%,transparent);
  color:var(--panel-text-color); font-variant-numeric:tabular-nums; font-size:1.1rem;
}
.trade-footer { grid-column:1/-1; margin-top:.35rem; margin-bottom:-.55rem; gap:.2rem .8rem; flex-wrap:wrap; }
.trade-footer small { display:flex; align-items:center; gap:.35rem; color:var(--panel-text-color); font-size:.9rem; }
.trade-footer .exchange-check { color:var(--field-label-color); }
.held-actions { margin-left:auto; gap:.4rem; flex-wrap:wrap; }
.trade-footer button { padding:.3rem .6rem; background:transparent; font-size:.93rem; color:var(--field-label-color); border-color:transparent; }
.tape .entries { list-style:none; padding:.15rem var(--lab-space); margin:.15rem 0; border-radius:var(--edge-radius); font-variant-numeric:tabular-nums; }
.entries li { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:.5rem; padding:.8rem 0; }
.entries li + li { border-top:var(--lab-rule); }
.entries li > :first-child { flex:1 1 12rem; }
.entries small { display:block; margin-top:.2rem; }
.entries b { color:var(--field-label-color); }
.tape { margin-top:1rem; }
.tape summary { display:flex; align-items:center; gap:.45rem; width:fit-content; color:var(--field-label-color); list-style:none; }
.tape summary::-webkit-details-marker { display:none; }
.tape summary svg { stroke-width:2.75; }
.tape[open] summary svg { transform:rotate(90deg); }
@container lab (max-width:60rem) {
  .market { grid-template-columns:1fr 20rem; }
  .exchange .market-tabs { margin:.85rem 0 1rem; }
  .section-tabs { width:100%; }
  .section-tabs button { flex:auto; }
  .group-heading p { order:3; flex-basis:100%; }
  .market-tabs .section-tabs button { min-height:46px; }
  .market-tabs :is(.lab-switch,.market-tools) { width:100%; }
  .credit-trading .market-tools { flex:1 0 min(100%,24rem); max-width:26rem; }
}
@container lab (max-width:43rem) {
  .replay-view { width:100%; }
  .credit-trading .market-tools { max-width:none; }
  .exchange .balance { display:grid; grid-template-columns:1fr auto; gap:.75rem; }
  .exchange:not(.credit-trading) > .balance { padding:.9rem; }
  .balance button { grid-row:1; grid-column:2; font-size:.92rem; padding-inline:.55rem; }
  .balance .episode { grid-area:1/1; margin:0; text-align:left; }
  .credit-trading .balance .episode { display:grid; grid-template-columns:auto 1fr; gap:.1rem .7rem; }
  .wings { grid-row:span 2; width:2.35rem; }
  .credit-trading .episode small { padding:0; border:0; }
  .balance .funds { gap:.55rem; }
  .funds svg { width:2rem; }
  .balance strong { font-size:1.3rem; }
  .balance .total { padding-left:.85rem; }
  .credit-trading .balance .total { grid-column:1/-1; margin:0; justify-content:space-between; padding:.6rem 0 0; border-left:0; border-top:var(--lab-rule); }
  .balance:not(:has(.total)) .funds { grid-column:1/-1; border-top:var(--lab-rule); padding-top:.55rem; }
  .balance:not(:has(.total)) .funds div { display:flex; align-items:center; justify-content:space-between; }
  .market-tabs .section-tabs button { font-size:.93rem; padding:.4rem .25rem; }
  .group-heading { gap:.45rem; padding-block:.72rem; }
  .group-heading h2 { font-size:1.11rem; gap:.4rem; }
  .group-heading h2 svg { width:1.32rem; height:1.32rem; }
  .group-heading p { font-size:.89rem; }
  .group-heading .unit { font-size:.84rem; }
  .market { grid-template-columns:1fr; row-gap:.7rem; }
  .market-head { gap:.85rem; }
  .pick-actions { grid-template-columns:minmax(0,1fr) 6rem; gap:.6rem; }
  .pick-actions .choices :deep(button) { padding:.35rem; }
  .emblem { width:2.15rem; }
  .market h3 { font-size:1.02rem; }
  .quotes button { padding-left:.7rem; }
  .quotes span { min-width:2.85rem; }
  .trade-footer { margin-top:-.3rem; }
  .market-groups { gap:1.2rem; }
  .market-tools { grid-template-columns:minmax(0,1.1fr) minmax(0,1fr); gap:.45rem; }
  .market-tools :is(input,select) { font-size:.9rem; padding-inline:.4rem; }
}
@container lab (max-width:32rem) {
  .section-tabs { gap:.12rem; }
  .market-tabs .section-tabs button { flex-direction:column; gap:.22rem; padding:.45rem .14rem; font-size:.88rem; }
  .section-tabs button:has(span) { position:relative; }
  .section-tabs span { position:absolute; left:calc(50% + .75rem); top:.55rem; font-size:.73rem; padding:.02rem .2rem; }
  .exchange-actions { width:100%; }
  .exchange-actions button { flex:1 1 auto; font-size:.9rem; padding-inline:.35rem; }
}
@container lab (max-width:22rem) {
  .funds svg, .section-tabs span, .exchange-actions svg, .balance button svg, .market-tools label:not(.category) svg { display:none; }
  .market-tabs .section-tabs button { font-size:.86rem; }
  .market-tools input[type=search] { padding-inline-start:.5rem; }
  .market-tools .category select { padding-right:1.35rem; font-size:.83rem; }
  .market-tools .category svg { right:.35rem; }
  .pick-actions { grid-template-columns:minmax(0,1fr) 5.6rem; gap:.38rem; }
  .pick-actions .choices :deep(button) { padding:.15rem; gap:.16rem; }
  .pick-actions .offer small { font-size:.76rem; }
  .quotes button { padding-left:.45rem; font-size:.91rem; }
  .quotes span { min-width:2.25rem; font-size:1rem; }
  .wings { display:none; }
  .credit-trading .balance .episode { grid-template-columns:1fr; }
  .group-heading .unit { font-size:.8rem; }
  .group-heading h2 { font-size:1.03rem; }
  .group-heading small:not(.unit) { display:none; }
  .exchange .balance { gap:.45rem; }
  .exchange:not(.credit-trading) > .balance { padding:.7rem; }
  .balance .funds { grid-template-columns:1fr; }
  .exchange .balance small { font-size:.82rem; }
}
</style>
