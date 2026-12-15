<template>
  <section class="supporter-page lab exchange">
    <LabHeader title="Cylinder Exchange" description="Use play credits to trade rank shares and predict episode outcomes.">
      <div class="lab-actions">
        <button @click="dialog = 'rules'"><ReaderIcon name="info" />How it works</button>
        <button v-if="wallet" @click="dialog = 'settings'"><ReaderIcon name="settings" />{{ user ? 'My account' : 'Demo ' + demo }}</button>
      </div>
    </LabHeader>
    <p v-if="accessMessage" role="status">{{ accessMessage }}</p>
    <p v-if="error && !dialog && !selected" role="alert">{{ error }}</p>
    <template v-if="state && wallet">
      <section class="balance supporter-panel" aria-label="Current replay and balance">
        <div>
          <span class="supporter-eyebrow">{{ end ? 'Episode ' + end.episode : 'Replay complete' }}</span>
          <b v-if="end">Turn {{ start.turn }} → {{ end.turn }}</b>
          <b v-else>Turn {{ start.turn }}</b>
        </div>
        <div><small>Available credits</small><strong>{{ fmt(wallet.cash) }}</strong></div>
        <div><small>Est. portfolio</small><strong>{{ fmt(portfolioValue(state,wallet,current)) }}</strong></div>
        <button v-if="end" :disabled="busy" @click="dialog = 'settle'">Reveal results <ReaderIcon name="next" :size="16" /></button>
        <button v-else :disabled="busy" @click="dialog = 'replay'">Replay season</button>
      </section>
      <div ref="navigation" class="lab-line market-tabs">
        <div class="lab-switch" role="group" aria-label="Exchange sections">
          <button v-for="name in sections" :key="name" :aria-pressed="view === name" @click="view = name">
            {{ name }}<span v-if="name === 'Positions' && positions.length">{{ positions.length }}</span>
          </button>
        </div>
        <button v-if="end" class="simulation" @click="dialog = 'settings'">
          <i :class="{paused: state.paused}"></i>{{ state.paused ? 'Simulation paused' : 'Simulated trading' }}
        </button>
      </div>
      <p v-if="message && view !== 'Markets'" class="lab-notice" role="status">{{ message }}</p>
      <template v-if="view === 'Markets'">
        <div v-if="end" class="market-tools">
          <label><ReaderIcon name="search" /><input type="search" v-model="search" placeholder="Search markets or civilizations" aria-label="Search markets or civilizations"></label>
          <select v-model="category" aria-label="Market category">
            <option>All Markets</option><option v-for="group in categories" :key="group">{{ group }}</option>
          </select>
        </div>
        <p v-if="end && !end.officialRanks">Episode {{ end.episode }} Power Rankings are pending. Stat markets are open.</p>
        <div class="lab-line">
          <h2>{{ end ? 'Open markets' : 'Trading closed' }} <small v-if="end">· {{ filtered.length }}</small></h2>
          <small v-if="end">Choose a side · Prices in credits per share</small>
        </div>
        <div v-if="filtered.length" class="markets">
          <article v-for="m in filtered" :key="m.id" class="supporter-panel market" :aria-label="m.title">
            <div class="market-head">
              <div class="emblems"><span v-for="civ in m.civs" :key="civ" class="emblem" :title="civ" :style="rosterEmblem(...emblems[civ])" aria-hidden="true"></span></div>
              <span class="supporter-eyebrow">{{ m.stock ? 'Power Rankings' : m.label }}</span>
            </div>
            <h3>{{ m.title }}</h3>
            <p v-if="m.stock"><router-link :to="'/albums/pr/s5pr'+start.episode+'/'">Ep. {{ start.episode }} · {{ m.reading(start) }}</router-link></p>
            <p v-else>{{ m.key==='podium' || m.key==='crown' ? 'Ep. ' + start.episode : 'T' + start.turn }} · {{ m.reading(start) }}</p>
            <small class="movement">{{ sideName(m,'yes') }} price {{ movement(m) }} since open</small>
            <div class="quotes">
              <button v-for="side in sides" :key="side" :aria-label="'Buy ' + sideName(m,side) + ' on ' + m.label + ' for ' + quote(state,m,side,1) + ' credits per share'" @click="openTicket(m,side)">
                {{ sideName(m,side) }} <b>{{ quote(state,m,side,1) }}</b>
              </button>
            </div>
            <small v-if="message && lastMarket === m.id" class="lab-notice" role="status">{{ message }}</small>
            <button v-if="positions.includes(m)" class="manage" @click="managePositions">
              {{ holdings(m) }} held · Manage <ReaderIcon name="next" :size="14" />
            </button>
          </article>
        </div>
        <div v-else-if="end" class="empty supporter-panel">
          <p>No markets match these filters.</p>
          <button @click="clearFilters">Clear filters</button>
        </div>
        <p v-else>All markets have settled. Review the results or start another replay with your current balance.</p>
      </template>
      <template v-else-if="view === 'Positions'">
        <h2>My positions</h2>
        <div class="supporter-panel">
          <ul v-if="positions.length" class="entries">
            <li v-for="m in positions" :key="m.id">
              <div><strong>{{ m.title }}</strong><small>{{ holdings(m) }} held</small></div>
              <div class="lab-actions">
                <button v-for="side in owned(m)" :key="side" :aria-label="'Sell ' + sideName(m,side) + ' on ' + m.label" @click="openTicket(m,side,true)">Sell {{ sideName(m,side) }}</button>
              </div>
            </li>
          </ul>
          <div v-else class="empty">
            <p>{{ end ? 'Choose a market and a side to open your first position.' : 'All positions have settled.' }}</p>
            <button @click="view = end ? 'Markets' : 'Results'">{{ end ? 'Browse markets' : 'View results' }}</button>
          </div>
        </div>
      </template>
      <template v-else-if="view === 'Results'">
        <div class="lab-line result-head">
          <h2>Settled markets</h2>
          <select v-if="state.round" aria-label="Settled episode" v-model.number="reviewRound">
            <option v-for="r in state.round" :key="r" :value="r-1">Episode {{ frames[r].episode }} · Turn {{ frames[r].turn }}</option>
          </select>
          <button v-if="end" class="primary" @click="view = 'Markets'">Episode {{ end.episode }} markets <ReaderIcon name="next" /></button>
        </div>
        <ul v-if="state.round" class="supporter-panel entries">
          <li v-for="m in markets(reviewRound)" :key="m.id">
            <div><strong>{{ m.title }}</strong><small>{{ m.reading(frames[reviewRound+1]) }}</small></div>
            <b>{{ m.stock ? 'Back ' + redemption(m,frames[reviewRound+1]) + ' · Fade ' + (100-redemption(m,frames[reviewRound+1])) : (m.wins(frames[reviewRound+1]) ? 'Yes' : 'No') }}</b>
          </li>
        </ul>
        <p v-else>Reveal the first episode to see the results here.</p>
      </template>
      <template v-else>
        <h2>Wallet activity</h2>
        <ul class="entries supporter-panel">
          <li v-for="(entry,i) in wallet.activity" :key="i"><span>{{ entry.label }}</span>
            <b>{{ entry.amount>0?'+':'' }}{{ fmt(entry.amount) }}</b></li>
        </ul>
      </template>
      <details v-if="end && state.tape?.length" class="tape">
        <summary>Recent trades</summary>
        <ul class="entries"><li v-for="(print,i) in state.tape.slice(0,8)" :key="i">
          <span>T{{ print.id.split('-')[0] }} · {{ print.actor }} {{ print.sell ? 'sold' : 'bought' }} {{ print.qty }} {{ print.side }} · {{ print.label }}</span><b>{{ Math.abs(print.delta) }} credits</b>
        </li></ul>
      </details>
      <TradingTicket v-if="selected" :key="account + selected.market.id" :state="state" :wallet="wallet"
        v-bind="selected" :busy="busy" :error="error" @dismiss="closeDialog" @order="place"/>
      <LabDialog v-if="dialog === 'settings'" title="Exchange settings" @dismiss="closeDialog">
        <p>{{ clockLabel }} · This replay is saved in your browser.</p>
        <label v-if="!user">Demo wallet
          <select v-model="demo"><option value="reader">Reader</option><option value="supporter">Supporter</option></select>
        </label>
        <p v-else>My account · {{ supporter ? 'Supporter' : 'Reader' }}</p>
        <p v-if="end">Simulated traders place orders about every 12 seconds while this page is visible. Pausing affects everyone in this browser.</p>
        <div class="lab-actions">
          <template v-if="end">
            <button @click="toggleSimulation">{{ state.paused ? 'Resume simulation' : 'Pause simulation' }}</button>
            <button @click="tick(true)">Run one round of trades</button>
          </template>
          <button v-if="!user" :disabled="busy" @click="advanceMonth">Advance demo month</button>
          <button class="primary" @click="closeDialog">Done</button>
        </div>
        <p v-if="error" role="alert">{{ error }}</p>
      </LabDialog>
      <LabDialog v-if="dialog === 'settle' && end" :title="'Reveal Episode ' + end.episode + '?'" @dismiss="closeDialog">
        <p>Close trading at turn {{ end.turn }} and settle every wallet in this browser. This reveals the episode results and can’t be undone.</p>
        <p v-if="positions.length" class="lab-notice">You hold shares in {{ positions.length }} {{ positions.length === 1 ? 'market' : 'markets' }}.</p>
        <p v-if="error" role="alert">{{ error }}</p>
        <div class="lab-actions"><button @click="closeDialog">Cancel</button><button class="primary" :disabled="busy" @click="advance">Reveal and settle</button></div>
      </LabDialog>
      <LabDialog v-if="dialog === 'replay'" title="Start another replay?" @dismiss="closeDialog">
        <p>Return to turn {{ frames[0].turn }} and clear the market results. All readers keep their current balances.</p>
        <p v-if="error" role="alert">{{ error }}</p>
        <div class="lab-actions"><button @click="closeDialog">Cancel</button><button class="primary" :disabled="busy" @click="restart">Start replay</button></div>
      </LabDialog>
    </template>
    <p v-else-if="!error" role="status">Loading the exchange…</p>
    <LabDialog v-if="dialog === 'rules'" title="How the exchange works" @dismiss="closeDialog">
      <p>Choose a side and review the total before you buy. Sell from Positions or reveal the episode to collect any payouts.</p>
      <h3>Predictions</h3>
      <p>Each correct Yes or No share pays 100 credits. Stat markets use the saved game at the closing turn. Tied scores share a rank and the observer is excluded.</p>
      <h3>Rank shares</h3>
      <p>Back pays 100 for first in the official Power Rankings, 90 for second, down to zero at 11th or lower. Fade pays the remainder.</p>
      <h3>Credits and prices</h3>
      <p>Start with {{ fmt(startingCredits) }} play credits. Supporters receive {{ supporterWelcome }} extra once and {{ monthlyCredits }} in each subsequent active month. Credits have no cash value.</p>
      <p>Buying raises a side’s price and selling lowers it. The total includes the price change across your order, rounded to whole credits. Portfolio value includes available credits and the estimated proceeds from selling all shares.</p>
    </LabDialog>
  </section>
</template>
<script setup>
import { computed, nextTick, onMounted, onBeforeUnmount, ref, watch } from 'vue';
import { getSupabaseClient } from '../supabaseClient.js';
import { subscribeAccountAuth } from '../account/accountSync.js';
import { rosterEmblem } from '../components/voting/rosterEmblem.js';
import TradingTicket from '../components/market/TradingTicket.vue';
import { frames, markets, emblems, startingCredits, monthlyCredits, supporterWelcome, quote, grant, trade, settle, freshExchange, simulate, reopen, redemption, sideName, portfolioValue } from '../components/market/exchange.mjs';
import LabHeader from '../components/labs/LabHeader.vue';
import LabDialog from '../components/labs/LabDialog.vue';
import ReaderIcon from '../components/albums/ReaderIcon.vue';
import { normalizeName } from '../../data/historyLinks.mjs';

const storeKey = 'cbr.localExchange.v1';
const demo=ref('reader'), user=ref(null), supporter=ref(false), state=ref(null), ready=ref(false);
const busy=ref(false), message=ref(''), error=ref(''), accessMessage=ref(''), selected=ref(null), reviewRound=ref(0);
const account=computed(()=>user.value ? 'user:'+user.value.id : 'demo:'+demo.value);
const wallet=computed(()=>state.value?.wallets[account.value]);
const start=computed(()=>frames[state.value.round]), end=computed(()=>frames[state.value.round+1]);
const current=computed(()=>state.value ? markets(state.value.round) : []);
const category=ref('All Markets');
const categories=computed(()=>[...new Set(current.value.map(m=>m.category))].sort());
const sections = ['Markets', 'Positions', 'Results', 'Wallet'];
const sides = ['yes', 'no'];
const view = ref('Markets'), search = ref(''), dialog = ref('');
const filtered = computed(() => {
  const term = normalizeName(search.value);
  return current.value.filter(m => (category.value === 'All Markets' || m.category === category.value)
    && normalizeName([m.title, m.label, m.category, ...m.civs].join(' ')).includes(term))
    .sort((a,b) => Number(!!b.stock) - Number(!!a.stock));
});
const owned = m => sides.filter(side => wallet.value.positions[m.id]?.[side] > 0);
const holdings = m => owned(m).map(side => wallet.value.positions[m.id][side] + ' ' + sideName(m,side)).join(' · ');
const lastMarket = ref(''), navigation = ref(null);
async function managePositions() {
  view.value = 'Positions';
  await nextTick();
  navigation.value.querySelector('[aria-pressed=true]')?.focus({ preventScroll: true });
  navigation.value.scrollIntoView({ block: 'start' });
}
function clearFilters() {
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
watch(view, () => { message.value = ''; }, { flush: 'sync' });
function movement(m) {
  const delta=quote(state.value,m,'yes',1)-quote({pools:{}},m,'yes',1);
  return delta ? (delta > 0 ? '+' : '') + delta : 'unchanged';
}
const positions=computed(()=>current.value.filter(m=>{const p=wallet.value?.positions[m.id];return p && (p.yes || p.no)}));
const fmt=n=>n.toLocaleString('en');
function monthIndex(offset=0) {
  const date=new Date();
  return date.getUTCFullYear()*12+date.getUTCMonth()+offset;
}
const clockLabel=computed(()=>{
  const month=monthIndex(user.value?0:state.value?.demoMonth || 0);
  return new Date(Date.UTC(Math.floor(month/12),month%12)).toLocaleDateString('en',{month:'short',year:'numeric',timeZone:'UTC'});
});
let auth,client,epoch=0,alive=true,lastVerifiedMonth=-1;
function read() {
  const raw=localStorage.getItem(storeKey);
  return raw ? JSON.parse(raw) : freshExchange();
}
function show(next) {
  if (next.round !== state.value?.round) {
    reviewRound.value = Math.max(0, next.round - 1);
    closeDialog();
    clearFilters();
    message.value = '';
    view.value = frames[next.round + 1] ? 'Markets' : 'Results';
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
    await navigator.locks.request(storeKey,()=>{
      if(!alive || version!==epoch || id!==account.value)return;
      const next=read();
      grant(next,id,user.value ? supporter.value && lastVerifiedMonth===monthIndex() : demo.value==='supporter',monthIndex(user.value?0:next.demoMonth));
      if (edit?.(next,id) === false) return;
      localStorage.setItem(storeKey,JSON.stringify(next));
      show(next);
      if (edit && !selected.value) error.value = '';
    });
    return alive && version===epoch && id===account.value;
  } catch(e){error.value=e.message;return false}
}
async function place(order) {
  if(busy.value)return;
  busy.value=true;
  if (await update((s,id) => trade(s,id,order.market,order.side,order.qty,order.sell,order.expected))) {
    closeDialog();
    lastMarket.value = order.market.id;
    message.value = (order.sell ? 'Sold ' : 'Bought ') + order.qty + ' ' + sideName(order.market, order.side)
      + ' · ' + order.market.label + ' · ' + fmt(Math.abs(order.expected)) + ' credits.';
  }
  busy.value = false;
}
async function advance() {
  const round = state.value.round;
  if (busy.value) return;
  busy.value = true;
  let payout = 0;
  if (await update((s,id) => {
    const before = s.wallets[id].cash;
    settle(s,round);
    payout = s.wallets[id].cash - before;
  })) {
    view.value = 'Results';
    message.value = 'Episode ' + frames[round+1].episode + ' settled. Your payout was ' + fmt(payout) + ' credits.';
  }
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
function toggleSimulation(){
  update(s=>{s.paused=!s.paused;s.lastTick=Date.now()});
}
async function restart() {
  if (busy.value) return;
  busy.value = true;
  await update(s => reopen(s));
  busy.value = false;
}
function advanceMonth(){
  if(user.value)return;
  update(s=>{
    s.demoMonth++;
    if(s.wallets['demo:supporter'])grant(s,'demo:supporter',true,monthIndex(s.demoMonth));
  });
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
function changed(e){if(e.key===storeKey){try{show(read())}catch{error.value='Could not read the local exchange.'}}}
function refresh(){if(!document.hidden && user.value)identify({user:user.value});}
let timer, marketTimer;
onMounted(()=>{
  client=getSupabaseClient();
  if(client) auth=subscribeAccountAuth(client,identify);
  else identify(null);
  window.addEventListener('storage',changed);
  document.addEventListener('visibilitychange',refresh);
  marketTimer=setInterval(()=>tick(),tickMs);
  timer=setInterval(()=>{if(!document.hidden && user.value && lastVerifiedMonth!==monthIndex())refresh()},60000);
});
onBeforeUnmount(()=>{alive=false;epoch++;auth?.unsubscribe();clearInterval(timer);clearInterval(marketTimer);window.removeEventListener('storage',changed);document.removeEventListener('visibilitychange',refresh)});
</script>

<style scoped>
.balance { display:grid; grid-template-columns:1.1fr 1fr 1fr auto; align-items:center; gap:1rem; font-variant-numeric:tabular-nums; }
.balance > div { display:grid; line-height:1.35; }
.balance strong { font-size:1.75rem; }
.balance > div + div { border-inline-start:var(--lab-rule); padding-inline-start:var(--lab-space); }
.balance button { border-color:var(--accent-color); }
.market-tabs { margin-block:1.1rem; scroll-margin-top:calc(var(--navbar-height) + 1rem); }
.market .lab-notice { margin-top:.55rem; color:var(--panel-text-color); }
.market-tabs button span { font-size:.8rem; }
.exchange .simulation { min-height:38px; font-size:.9rem; color:var(--color-text-muted); background:transparent; border-color:transparent; }
.simulation i { width:.5rem; aspect-ratio:1; border-radius:50%; background:#51be93; }
.simulation i.paused { background:var(--accent-color); }
.market-tools { display:grid; grid-template-columns:minmax(0,1fr) minmax(11rem,23%); gap:.65rem; margin-bottom:1.4rem; }
.market-tools label { display:flex; align-items:center; position:relative; }
.market-tools svg { position:absolute; left:.75rem; color:var(--color-text-muted); }
.market-tools input { padding-inline-start:2.3rem; }
.exchange h2 { font-size:1.35rem; margin:0; }
.markets { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,19rem),1fr)); gap:.85rem; margin-block:1rem; align-items:stretch; }
.exchange .market { display:flex; flex-direction:column; padding:1.1rem; }
.market-head, .emblems { display:flex; align-items:center; }
.market-head { gap:.65rem; }
.emblem { flex:none; width:2.2rem; aspect-ratio:1; background-repeat:no-repeat; border-radius:50%; }
.emblem + .emblem { margin-left:-.35rem; }
.market h3 { margin-top:.6rem; font-size:1.2rem; line-height:1.25; }
.market p { color:var(--color-text-muted); font-size:.94rem; margin:.35rem 0 .9rem; line-height:1.35; }
.movement { margin-top:auto; font-size:.83rem; }
.quotes { display:grid; grid-template-columns:1fr 1fr; gap:.55rem; margin-top:.4rem; }
.quotes button { background:var(--panel-bg-elevated-color); justify-content:space-between; }
.quotes button:first-child { color:var(--field-label-color); background:var(--lab-soft); }
.quotes b { font-variant-numeric:tabular-nums; font-size:1.18rem; }
.exchange .manage { margin-top:.55rem; font-size:.92rem; }
.entries { list-style:none; padding-block:.3rem; margin:.8rem 0; padding-inline:var(--lab-space); font-variant-numeric:tabular-nums; }
.entries li { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:.5rem; padding:.8rem 0; }
.entries li + li { border-top:var(--lab-rule); }
.entries li > :first-child { flex:1 1 12rem; }
.entries small { display:block; }
.entries b { color:var(--field-label-color); }
.empty { text-align:center; margin-top:.7rem; padding:.75rem; }
.result-head select { width:auto; }
.tape { border-top:var(--lab-rule); margin-top:1rem; }
@container lab (max-width:43rem) {
  .exchange .balance { grid-template-columns:1fr 1fr; padding:1rem; gap:.75rem; }
  .balance button { grid-row:1; grid-column:2; font-size:.92rem; padding-inline:.35rem; }
  .balance > div:nth-child(2) { padding:0; border:none; }
  .balance strong { font-size:1.45rem; }
  .market-tabs .lab-switch { width:100%; }
  .exchange .simulation { padding:0; min-height:30px; }
  .market-tools { grid-template-columns:1fr; margin-bottom:.75rem; gap:.45rem; }
  .exchange .market-tabs { margin:.75rem 0 .45rem; gap:.25rem; }
  .markets { margin-top:.7rem; }
}
@container lab (max-width:22rem) {
  .exchange .market-tabs .lab-switch button { padding-inline:.2rem; font-size:.84rem; }
  .exchange .lab-header button { padding-inline:.5rem; font-size:.9rem; }
  .exchange .balance { padding:.7rem; gap:.45rem; }
  .exchange .balance b { font-size:.88rem; }
  .exchange .balance button svg { display:none; }
}
</style>
