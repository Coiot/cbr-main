<template>
  <PredictionMarket v-if="editor" />
  <section v-else class="supporter-page lab exchange" aria-label="Cylinder Exchange">
    <header class="reader-head deco">
      <div class="masthead">
        <div class="edition">
          <span>{{ trading ? 'Season 5' : state.season ? 'Season ' + state.season : 'Civ Battle Royale' }}</span>
          <span v-if="trading">Replay</span>
          <span v-else-if="round || state.current">Episode {{ (round || state.current).target }} {{ results ? 'results' : 'picks' }}</span>
          <span v-else-if="state.season">{{ tab }}</span>
        </div>
        <h1>Cylinder <span>Exchange</span></h1>
        <div class="status" role="status">
          <span v-if="trading">Trade with play credits</span>
          <template v-else-if="results && round?.results">
            <span class="context">Picks from Episode {{ round.episode }}</span>
            <span v-if="!count">No picks</span>
            <span v-else-if="voids === count">All picks void</span>
            <template v-else>
              <span :class="{score: correct}"><ExchangeCheck v-if="correct" />{{ correct }} correct</span>
              <span v-if="voids">· {{ voids }} void</span>
            </template>
          </template>
          <span v-else-if="results">{{ round ? 'Checking results' : state.current ? 'Awaiting release' : 'No results yet' }}</span>
          <template v-else-if="round">
            <span class="instructions">{{ round.open ? 'Free picks' : 'Picks locked' }}</span>
            <span v-if="round.markets.length <= 8" class="progress" aria-hidden="true">
              <i v-for="item in round.markets" :key="item.number" :class="{picked: picks[item.number]}"></i>
            </span>
            <span>{{ count }} of {{ round.markets.length }} picked</span>
          </template>
          <span v-else>Free predictions</span>
        </div>
      </div>
      <button type="button" class="wallet" @click="openWallet"
        :aria-label="credits === null ? 'Open Wallet' : 'Open Wallet, ' + balance + ' play credits available'">
        <span class="wallet-label"><ExchangeCoin /> Wallet <ReaderIcon name="right" :size="16" /></span>
        <span class="amount"><strong>{{ balance }}</strong> <span><span class="available">available </span>credits</span></span>
      </button>
    </header>
    <div class="navigation lab-line">
      <div class="tabs" role="group" aria-label="Exchange sections">
        <button v-for="name in ['Markets','Results','Trading']" :key="name"
          :aria-pressed="tab === name" @click="tab = name">{{ name }}</button>
      </div>
      <div class="lab-actions">
        <button v-if="trading" class="help" aria-haspopup="dialog" aria-label="Settings" title="Settings" @click="market?.showSettings()">
          <ReaderIcon name="settings" :size="18" /><span>Settings</span>
        </button>
        <button class="help" aria-haspopup="dialog" :aria-label="trading ? 'How to trade' : 'How to play'" :title="trading ? 'How to trade' : 'How to play'"
          @click="trading ? market?.showHelp() : help = true">
          <ReaderIcon name="info" :size="18" /><span>{{ trading ? 'How to trade' : 'How to play' }}</span>
        </button>
      </div>
    </div>
    <PredictionMarket v-if="trading" ref="market" embedded v-model:demo="demo"
      v-model:wallet-requested="walletRequested" @balance-change="readBalance" />
    <template v-else>
      <p v-if="error" role="alert">{{ error }}</p>
      <div v-if="results && rounds.length > 1" class="history-bar">
        <label>
          <ReaderIcon name="history" :size="18" />
          <select aria-label="Results episode" :value="round.key" @change="selectedRound = $event.target.value">
            <option v-for="entry in rounds" :key="entry.key" :value="entry.key">Episode {{ entry.target }} results</option>
          </select>
        </label>
        <button v-if="state.current?.open" @click="tab = 'Markets'">
          Episode {{ state.current.target }} picks <ReaderIcon name="next" />
        </button>
      </div>
      <div v-if="!round || (results && !round.results)" class="gate" role="status">
        <template v-if="loading">Checking episode releases…</template>
        <ExchangeEmpty v-else-if="results && round" icon="flag" :title="'Episode ' + round.target + ' is out'">
          Results will appear here as soon as they’ve been checked.
        </ExchangeEmpty>
        <ExchangeEmpty v-else-if="results && state.current" icon="horus" :title="'Waiting for Episode ' + state.current.target"
          action="Return to markets" @action="tab = 'Markets'">
          Results will appear here when the episode is released.
        </ExchangeEmpty>
        <ExchangeEmpty v-else-if="!offline" icon="compass" :title="results ? 'No results yet' : 'No open markets'">
          {{ results ? 'Check back when the next episode comes out.' : 'New questions will appear here when the next episode is released.' }}
        </ExchangeEmpty>
      </div>
      <template v-else>
        <div v-if="!results" class="deadline">
          <span v-if="round.open"><ReaderIcon name="clock" :size="17" /> Pick by {{ lastMinute }} UTC</span>
          <span v-else-if="state.current"><ExchangeGlyph name="horus" />Results appear when Episode {{ round.target }} is released.</span>
          <span v-else>Episode {{ round.target }} is out. Your picks are final.</span>
          <span v-if="round.open && !offline && (saving || count || !state.previous)" role="status" class="save-state">
            <ExchangeCheck v-if="count && !saving" />{{ saving ? 'Saving…' : count ? 'Picks saved for this browser' : 'You can change your picks until the deadline.' }}
          </span>
          <button v-if="state.previous" @click="showLatest">Episode {{ state.previous.target }} results <ReaderIcon name="next" /></button>
        </div>
        <div v-else-if="state.current?.open && rounds.length === 1" class="deadline">
          <span><ReaderIcon name="clock" :size="17" />Episode {{ state.current.target }} picks are open</span>
          <button @click="tab = 'Markets'">{{ Object.keys(state.current.picks).length ? 'Review picks' : 'Make your picks' }} <ReaderIcon name="next" /></button>
        </div>
        <div class="market-list">
          <article v-for="(item,index) in round.markets" :key="round.key + '-' + item.number"
            class="market" :aria-labelledby="'question-'+item.number">
            <div class="market-body">
              <div class="topic-line">
                <div class="topic supporter-eyebrow"><span class="symbol" aria-hidden="true">{{ item.number }}</span>{{ item.topic }}</div>
                <div v-if="!results" class="citations">
                  <a v-for="cite in item.scenes" :key="cite.url" :href="cite.url" :aria-label="'Episode '+round.episode+', scene '+cite.scene" :title="cite.title">
                    Scene {{ cite.scene }}<ReaderIcon name="outside" :size="14" /></a>
                </div>
                <span v-else class="verdict">Result <strong class="outcome" :class="round.results[index].outcome">{{ round.results[index].outcome }}</strong></span>
              </div>
              <h2 :id="'question-'+item.number">{{ item.question }}</h2>
              <template v-if="results">
                <div class="comparison">
                  <span v-if="picks[item.number]">Your pick <b>{{ picks[item.number] }}</b></span>
                  <span v-else>No pick</span>
                  <span v-if="round.results[index].outcome === 'Void'">Doesn’t count</span>
                  <span v-else-if="round.results[index].outcome === picks[item.number]" class="correct"><ExchangeCheck />Correct</span>
                  <span v-else-if="picks[item.number]">Incorrect</span>
                </div>
                <p class="reason">{{ round.results[index].reason }}</p>
                <div class="evidence"><a v-for="cite in round.results[index].citations" :key="cite.url" :href="cite.url" :title="cite.quote">
                  <ReaderIcon name="book" :size="16" />{{ cite.label }}<ReaderIcon name="outside" :size="15" /></a></div>
              </template>
              <ExchangeChoices v-else :question-id="'question-'+item.number" :pick="picks[item.number]"
                :disabled="!round.open || saving || offline" @pick="save(item.number,$event)" />
            </div>
            <DraftMarketRules :rules="item.rules" />
          </article>
        </div>
      </template>
      <ExchangeGuide v-if="help" :deadline="offline ? '' : lastMinute" :locked="!!state.current && !state.current.open" @dismiss="help = false" />
    </template>
  </section>
</template>

<script setup>
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { getSupabaseClient } from '../supabaseClient.js';
import { subscribeAccountAuth } from '../account/accountSync.js';
import ReaderIcon from '../components/albums/ReaderIcon.vue';
import ExchangeGuide from '../components/market/ExchangeGuide.vue';
import ExchangeEmpty from '../components/market/ExchangeEmpty.vue';
import ExchangeChoices from '../components/market/ExchangeChoices.vue';
import ExchangeGlyph from '../components/market/ExchangeGlyph.vue';
import DraftMarketRules from '../components/market/DraftMarketRules.vue';
import ExchangeCheck from '../components/market/ExchangeCheck.vue';
import ExchangeCoin from '../components/market/ExchangeCoin.vue';
import { availableCredits, exchangeStoreKey, freshExchange, walletId } from '../components/market/exchange.mjs';
import '../components/supporters/supporterPages.css';
import '../components/labs/labs.css';

const PredictionMarket = defineAsyncComponent(() => import('./PredictionMarket.vue'));
const editor = import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).get('editor') === '1';
const tab = ref('Markets'), market = ref(null), help = ref(false);
const state = ref({}), error = ref(''), loading = ref(true), saving = ref(false), offline = ref(false);
const trading = computed(() => tab.value === 'Trading');
const demo = ref('reader'), walletRequested = ref(false), credits = ref(null);
const balance = computed(() => credits.value?.toLocaleString('en') ?? '—');
let auth, reader;
function readBalance() {
  if (reader === undefined) return;
  try {
    const raw = localStorage.getItem(exchangeStoreKey);
    credits.value = availableCredits(raw ? JSON.parse(raw) : freshExchange(), walletId(reader, demo.value));
  } catch {
    credits.value = null;
  }
}
function syncBalance(event) {
  if (event.key === exchangeStoreKey || event.key === null) readBalance();
}
function openWallet() {
  walletRequested.value = true;
  tab.value = 'Trading';
}
watch(demo, readBalance);
watch(trading, active => { if (!active) walletRequested.value = false; });
const results = computed(() => tab.value === 'Results');
const selectedRound = ref('');
const rounds = computed(() => state.value.previous ? [state.value.previous, ...(state.value.history || [])] : []);
const round = computed(() => results.value
  ? rounds.value.find(entry => entry.key === selectedRound.value) || state.value.previous
  : state.value.current || state.value.previous);
function showLatest() {
  selectedRound.value = '';
  tab.value = 'Results';
}
const picks = computed(() => round.value?.picks || {});
const count = computed(() => Object.keys(picks.value).length);
const correct = computed(() => round.value.results.filter((r,i) => r.outcome === picks.value[round.value.markets[i].number]).length);
const voids = computed(() => round.value.results.filter((r,i) => r.outcome === 'Void' && picks.value[round.value.markets[i].number]).length);
const lastMinute = computed(() => state.value.current?.open ? new Date(state.value.current.cutoff - 60_000).toLocaleString('en-US', {
  timeZone:'UTC', month:'short', day:'numeric', hour:'numeric', minute:'2-digit',
}) : '');

// The browser keeps only an anonymous local ID. The dev server owns the clock,
// saves picks under the approved slate and withholds all unreleased answers.
const readerKey = 'cbr.localExchange.reader.v1';
function readerId() {
  let id = localStorage.getItem(readerKey);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(readerKey, id);
  }
  return id;
}
let timer, controller;
async function refresh(pick) {
  if (saving.value) return;
  clearTimeout(timer);
  controller?.abort();
  controller = new AbortController();
  const { signal } = controller;
  saving.value = !!pick;
  let delay = 10000;
  try {
    const response = await fetch('/labs/prediction-market/reader.json', {
      method: pick ? 'POST' : 'GET', cache:'no-store', signal,
      headers:{ 'X-Exchange-Reader':readerId(), 'Content-Type':'application/json' },
      body:pick ? JSON.stringify(pick) : undefined,
    });
    if (!response.ok && response.status !== 409) throw new Error();
    const next = response.status === 204 ? {} : await response.json();
    if (signal.aborted) return;
    const justReleased = next.previous && next.previous.key === state.value.current?.key;
    if (!trading.value && (justReleased || (loading.value && next.previous && !next.current))) showLatest();
    state.value = next;
    offline.value = false;
    error.value = response.status === 409 ? 'This market has closed or changed. Your last change wasn’t saved.' : '';
    delay = next.refreshIn ?? 30000;
  } catch {
    if (signal.aborted) return;
    offline.value = true;
    error.value = pick ? 'Couldn’t confirm your pick. Check again when the Exchange reconnects.' : 'Can’t check the release schedule. Retrying…';
  } finally {
    if (!signal.aborted) {
      saving.value = loading.value = false;
      timer = setTimeout(() => refresh(), Math.max(50,delay));
    }
  }
}
function save(number,side) {
  if (!results.value && state.value.current?.open && !offline.value)
    refresh({ key:state.value.current.key, number, side });
}
function resume() { if (!document.hidden) { readBalance(); refresh(); } }
onMounted(() => {
  if (editor) return;
  auth = subscribeAccountAuth(getSupabaseClient(), session => {
    reader = session?.user ?? null;
    readBalance();
  });
  window.addEventListener('storage',syncBalance);
  refresh();
  window.addEventListener('focus',resume);
  document.addEventListener('visibilitychange',resume);
});
onBeforeUnmount(() => {
  auth?.unsubscribe();
  window.removeEventListener('storage',syncBalance);
  clearTimeout(timer);
  controller?.abort();
  window.removeEventListener('focus',resume);
  document.removeEventListener('visibilitychange',resume);
});
</script>

<style scoped>
.exchange { --mint:#80d9b4; --quiet:var(--color-text-muted); }
.deco {
  position:relative; isolation:isolate;
  background:linear-gradient(105deg,#122525,#174039 45%,#112626);
  color:#fff9e8;
}
.reader-head::before {
  content:""; position:absolute; inset:0; z-index:-1; pointer-events:none;
  border-radius:inherit;
  background:repeating-conic-gradient(from 0deg at 50% 135%, #eac27740 0deg .27deg, #eac27711 .36deg 3.2deg, transparent 3.3deg 6.5deg);
  mask-image:linear-gradient(90deg,#0004,transparent 32%,#000 65%,#0002);
}
.reader-head {
  display:flex; align-items:center; justify-content:space-between; gap:.5rem;
  min-height:clamp(9.25rem,16.5cqi,11.5rem); margin-top:.35rem; padding:1.15rem clamp(1.1rem,3.5cqi,2.5rem);
  border:1px solid #ad883b; border-radius:.85rem;
}
.edition, .edition span, .status .score { display:flex; align-items:center; }
.edition { font-size:.81rem; letter-spacing:.13em; color:#ffda8d; text-transform:uppercase; font-weight:700; }
.edition span + span::before {
  content:""; width:.42rem; aspect-ratio:1; background:#ffc458;
  margin:0 .85rem; transform:rotate(45deg);
}
.reader-head h1 {
  margin:.35rem 0 .75rem; font-size:clamp(2rem,5.3cqi,3.55rem);
  letter-spacing:-.035em; line-height:1.07; color:#fffbf0;
}
.reader-head h1 span { color:#ffcf76; }
.reader-head .status { color:#f2eee4; font-size:1rem; gap:.55rem; line-height:1.4; flex-wrap:wrap; }
.status :is(.context,.instructions) { margin-right:.4rem; padding-right:1rem; border-right:1px solid #ffffff50; }
.status .score { color:#8be3bc; gap:.35rem; font-weight:700; }
.status .progress { gap:.21rem; width:3.25rem; }
.progress i { flex:1; height:.36rem; border-radius:1rem; background:#ffffff42; }
.progress i.picked { background:#ffc150; }
.reader-head .wallet {
  display:grid; flex:none; gap:.4rem; text-align:left; padding:.85rem 1.25rem;
  color:#ffda8d; background:#0c2221d9; border:1px solid #dcaf60a8; border-radius:.65rem;
}
.reader-head .wallet:enabled:hover { background:#1b463f; border-color:#ffda8d; }
.reader-head .wallet:focus-visible { outline-color:#ffda8d; }
.wallet-label, .amount { display:flex; align-items:center; gap:.5rem; }
.wallet-label { font-size:.9rem; letter-spacing:.09em; text-transform:uppercase; }
.wallet-label svg:first-child { width:1.55rem; }
.wallet-label svg:last-child { margin-left:auto; stroke-width:3; }
.amount { align-items:baseline; font-size:.95rem; font-weight:500; color:#f5efe0; }
.amount strong { color:#fffbf0; font-size:2rem; line-height:1; font-variant-numeric:tabular-nums; }
.navigation { margin:.55rem 0 1.4rem; }
.navigation .help { font-size:.93rem; padding:.4rem .55rem; background:transparent; color:var(--quiet); border:0; }
.navigation .help:enabled:hover { color:var(--field-label-color); }
.tabs { display:flex; gap:1.5rem; }
.tabs button { background:transparent; min-height:3.25rem; padding:.4rem .1rem; border:0; border-radius:0; border-bottom:3px solid transparent; color:var(--quiet); font-size:1.05rem; }
.tabs button:is(:enabled:hover,[aria-pressed=true]) { background:transparent; color:var(--field-label-color); border-color:var(--accent-color); }
.status, .progress, .topic, .citations, .comparison, .comparison span, .correct, a, .deadline span { display:flex; align-items:center; gap:.35rem; }
.market-list { display:grid; gap:1.15rem; grid-template-columns:repeat(2,minmax(0,1fr)); }
.market {
  --edge:#a98747;
  --gutter:clamp(1rem,2.4cqi,1.65rem); min-width:0;
}
.market-body, .market :deep(details) {
  background:var(--panel-bg-color); padding-inline:var(--gutter);
  border:1px solid color-mix(in srgb,var(--edge) 65%,var(--panel-bg-color));
}
.market-body {
  display:flex; flex-direction:column; border-radius:.8rem .8rem 0 0; border-bottom:0; padding-bottom:1.25rem;
}
.market-body:has(.comparison) { padding-bottom:.7rem; }
.topic-line, .deadline { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:.35rem; }
.topic-line {
  padding:.7rem var(--gutter); margin-inline:calc(-1 * var(--gutter));
  border-radius:.74rem .74rem 0 0; border-bottom:1px solid var(--edge);
  isolation:isolate; background:#153431;
}
.topic { color:#ffda8d; gap:.85rem; font-size:.86rem; overflow-wrap:anywhere; }
.symbol {
  position:relative; display:grid; place-items:center; flex:none;
  width:1.95rem; height:1.95rem; color:#ffda8d; letter-spacing:0; font-size:.99rem;
}
.symbol::before, .symbol::after { content:""; position:absolute; z-index:-1; border:1px solid currentColor; }
.symbol::before { inset:15%; transform:rotate(45deg); background:#0f2925; }
.symbol::after { inset:8%; opacity:.76; }
.market .citations { gap:1rem; margin-left:auto; flex-wrap:wrap; }
.market a { gap:.2rem; font-size:.93rem; width:fit-content; min-height:44px; }
.market .citations a { color:#ffdf9e; font-weight:600; }
.market a:hover { text-decoration:underline; }
.market .citations a:focus-visible { outline-color:#ffdf9e; }
.market h2 { font-size:clamp(1.13rem,2cqi,1.35rem); line-height:1.34; text-wrap:pretty; margin:1.15rem 0 1.25rem; overflow-wrap:anywhere; }
.market :deep(details) { align-self:start; margin:0; border-top:0; border-radius:0 0 .8rem .8rem; padding-block:0 .6rem; }
.market :deep(summary) {
  display:flex; align-items:center; justify-content:space-between; list-style:none;
  border-top:var(--lab-rule); color:var(--quiet); font-size:.96rem; line-height:1.5;
}
.market :deep(summary::-webkit-details-marker) { display:none; }
.market :deep(summary:hover) { color:var(--panel-text-color); }
.market :deep(dl) { line-height:1.48; margin:.1rem 0 .65rem; color:var(--quiet); }
.market :deep(dt) { color:var(--panel-text-color); }
.deadline { --spoiler-size:1.25rem; margin:-.25rem 0 1.1rem; gap:.5rem 1.25rem; }
.deadline svg { flex:none; }
.deadline .save-state svg { color:var(--field-label-color); width:1.1rem; }
.deadline :last-child:is(button,.save-state) { margin-left:auto; }
.deadline span:first-child { font-weight:650; color:var(--panel-text-color); }
.deadline span { color:var(--quiet); font-size:.93rem; gap:.55rem; }
.deadline button { font-size:.95rem; gap:.4rem; color:var(--field-label-color); }
.deadline button:not(:hover) { background:var(--lab-soft); }
.history-bar { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:.5rem; margin:-.25rem 0 1.1rem; }
.history-bar label { display:flex; gap:.6rem; align-items:center; position:relative; }
.history-bar label::after { content:''; position:absolute; right:.95rem; top:50%; width:.48rem; height:.48rem; border:solid var(--field-label-color); border-width:0 .16rem .16rem 0; transform:translateY(-70%) rotate(45deg); pointer-events:none; }
.history-bar button { color:var(--field-label-color); background:var(--lab-soft); }
.history-bar label select { appearance:none; cursor:pointer; width:auto; padding-inline-end:2.35rem; }
@container lab (max-width:33rem) {
  .history-bar { margin:0 0 .85rem; }
  .history-bar label svg { display:none; }
  .history-bar :is(button,select) { font-size:.9rem; padding-inline:.5rem; }
}
@container lab (max-width:21rem) {
  .history-bar :is(button,label), .history-bar label select { width:100%; }
}
.verdict { display:flex; align-items:center; gap:.65rem; color:#f3e9d3; font-size:.96rem; margin-left:auto; }
.verdict .outcome {
  --tone:#ffce73; min-width:3.6rem; text-align:center; background:var(--tone); color:#142021;
  padding:.28rem .75rem; border-radius:.38rem; font-size:1.08rem; line-height:1.45;
}
.outcome.No { --tone:#a3c3f4; }
.outcome.Void { --tone:#d6ddda; }
.comparison { gap:.8rem; color:var(--quiet); margin-bottom:.8rem; }
.comparison b { color:var(--panel-text-color); }
.comparison span + span { border-left:var(--lab-rule); padding-left:.8rem; line-height:1; }
.correct { color:var(--mint); font-weight:700; }
.market .reason { margin:0 0 .65rem; color:var(--quiet); font-size:1.01rem; line-height:1.5; }
.market .evidence { margin-top:auto; }
.evidence a { gap:.48rem; }
.gate { text-align:center; }
:global(html[data-theme="light"] .exchange) { --field-label-color:#805009; --mint:#12613d; }
.exchange .credit-trading { width:100%; }
@supports (grid-template-rows:subgrid) {
  @container lab (min-width:49.01rem) {
    /* Share question and action rows but let each set of rules open independently. */
    .market, .market-body { display:grid; grid-template-rows:subgrid; row-gap:0; }
    .market { grid-row:span 4; }
    .market-body { grid-row:1/-2; }
    .market:has(.comparison) { grid-row:span 6; }
  }
}
@container lab (max-width:49rem) {
  .market-list { grid-template-columns:1fr; gap:.85rem; }
  .deadline { flex-wrap:wrap; gap:.65rem; }
}
@container lab (max-width:47rem) {
  .reader-head { min-height:9rem; padding:1.15rem; }
  .reader-head .context, .amount .available { display:none; }
  .reader-head h1 { font-size:5.45cqi; }
  .edition { font-size:.74rem; }
  .reader-head .status { font-size:.94rem; }
  .reader-head .wallet { padding:.75rem 1rem; }
  .amount strong { font-size:1.7rem; }
}
@container lab (max-width:33rem) {
  .reader-head { display:grid; grid-template-columns:1fr auto; gap:0 .45rem; margin-top:0; padding:.95rem 1.1rem; min-height:8.95rem; }
  .masthead { display:contents; }
  .reader-head::before { mask-image:linear-gradient(90deg,transparent 0%,#000b 62%,#0002); }
  .edition { grid-column:1/-1; font-size:clamp(.68rem,3.1cqi,.76rem); letter-spacing:.065em; }
  .edition span + span::before { width:.33rem; margin-inline:.5rem; }
  .reader-head h1 { margin:.4rem 0 .55rem; font-size:clamp(1.9rem,9.6cqi,2.55rem); line-height:.98; }
  .reader-head h1 span { display:block; }
  .reader-head .status { font-size:.85rem; gap:.42rem; }
  .status .progress { display:none; }
  .status .instructions { margin:0; padding-right:.48rem; }
  .reader-head .wallet { grid-area:2/2/4; padding:.6rem .7rem; gap:.35rem; border-radius:.5rem; }
  .wallet-label { gap:.28rem; font-size:.7rem; letter-spacing:.06em; }
  .wallet-label svg:first-child { width:1.15rem; }
  .wallet-label svg:last-child { width:.8rem; }
  .amount { flex-direction:column; align-items:center; font-size:.86rem; gap:.12rem; }
  .amount strong { font-size:1.55rem; }
  .navigation { margin:.2rem 0 .8rem; }
  .navigation .help { padding:0; font-size:.86rem; }
  .navigation .help:first-child:not(:last-child) span { display:none; }
  .navigation .help:first-child:not(:last-child) { width:44px; }
  .navigation .lab-actions { gap:0; }
  .tabs button { min-height:2.9rem; font-size:1rem; }
  .tabs { gap:1rem; }
  .market { --gutter:.95rem; }
  .market-body { padding-bottom:.85rem; }
  .topic-line { padding-block:.38rem; }
  .market h2 { margin:.85rem 0 .95rem; }
  .market .citations { gap:.65rem; }
  .market a { font-size:.86rem; }
  .symbol { width:1.75rem; height:1.75rem; font-size:.87rem; }
  .topic { gap:.65rem; font-size:.78rem; }
  .verdict { font-size:.86rem; gap:.45rem; }
  .verdict .outcome { font-size:1rem; min-width:3.2rem; padding:.2rem .55rem; }
  .market :deep(details) { padding-bottom:.25rem; }
  .market :deep(summary) { font-size:.9rem; }
  .market .reason { font-size:.96rem; margin-bottom:.28rem; }
  .comparison { font-size:.92rem; margin-bottom:.5rem; }
  .deadline { margin:0 0 .85rem; gap:.25rem; }
  .deadline .save-state { width:100%; }
  .deadline span { font-size:.87rem; }
  .deadline button { margin-top:.35rem; width:100%; }
}
@container lab (max-width:25rem) {
  .navigation .help:nth-child(2) span { display:none; }
  .navigation .help:nth-child(2) { width:44px; }
}
@container lab (max-width:20rem) {
  .reader-head { padding:.9rem .8rem; }
  .reader-head .wallet { padding:.55rem .4rem; }
  .wallet-label svg:last-child { display:none; }
  .amount strong { font-size:1.3rem; }
  .edition { letter-spacing:.03em; }
  .edition span + span::before { margin-inline:.35rem; }
  .citations svg { display:none; }
  .market .citations { gap:.4rem; }
  .tabs { gap:.65rem; }
  .tabs button { font-size:.92rem; }
  .reader-head .status { font-size:.8rem; }
  .navigation .help { width:44px; }
  .navigation .help span { display:none; }
}
</style>
