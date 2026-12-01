<template>
  <section class="supporter-page exchange">
    <header class="mast">
      <div><p class="supporter-eyebrow">Season 5 · Local Lab</p><h1>Cylinder Exchange</h1>
        <p>Trade civilization rank shares and predict the next episode with play credits.</p></div>
      <div v-if="wallet" class="balance"><span>Available credits</span><strong>{{ fmt(wallet.cash) }}</strong><small>Est. portfolio · {{ fmt(portfolioValue(state,wallet,current)) }}</small></div>
    </header>
    <div class="context">
      <label v-if="!user">Test account
        <select v-model="demo"><option value="reader">Reader</option><option value="supporter">Supporter</option></select>
      </label>
      <span v-else>My account · {{ supporter ? 'Supporter' : 'Reader' }}</span>
      <span>{{ clockLabel }} · Browser-local market</span>
    </div>
    <p v-if="accessMessage" role="status">{{ accessMessage }}</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <template v-if="state && wallet">
      <div class="board-head"><h2>{{ end ? 'Episode ' + end.episode + ' Markets' : 'Season Replay Complete' }}</h2>
        <span v-if="end">T{{ start.turn }} → T{{ end.turn }}</span></div>
      <div v-if="end" class="market-controls">
        <label>Market Category
          <select v-model="category" @change="selected=''"><option>All Markets</option>
            <option v-for="group in categories" :key="group">{{ group }}</option>
          </select>
        </label>
        <button type="button" @click="toggleSimulation">{{ state.paused ? 'Resume Simulated Trading' : 'Pause Simulated Trading' }}</button>
        <button type="button" @click="tick(true)">Run Trading Tick</button>
      </div>
      <p v-if="end && !end.officialRanks">Episode {{ end.episode }} Power Rankings are pending. Stat markets are open.</p>
      <details v-if="end && state.tape?.length" class="tape">
        <summary>Latest Trade · {{ state.tape[0].label }} · {{ state.tape[0].qty }} {{ state.tape[0].side }}</summary>
        <ul class="entries"><li v-for="(print,i) in state.tape.slice(0,8)" :key="i">
          <span>T{{ print.id.split('-')[0] }} · {{ print.actor }} {{ print.sell ? 'sold' : 'bought' }} {{ print.qty }} {{ print.side }} · {{ print.label }}</span><b>{{ Math.abs(print.delta) }} credits</b>
        </li></ul>
      </details>
      <div v-if="end" class="markets">
        <article v-for="m in filtered" :key="m.id" class="supporter-panel market">
          <div class="market-head"><div class="emblems"><span v-for="civ in m.civs" :key="civ" class="emblem"
            :title="civ" :style="rosterEmblem(...emblems[civ])" aria-hidden="true"></span></div>
            <span class="supporter-eyebrow">{{ m.label }}</span></div>
          <h3>{{ m.title }}</h3>
          <p v-if="m.stock">Episode {{ start.episode }} · <router-link :to="'/albums/pr/s5pr'+start.episode+'/'">{{ m.reading(start) }}</router-link></p>
          <p v-else-if="m.key==='podium' || m.key==='crown'">Episode {{ start.episode }} · {{ m.reading(start) }}</p>
          <p v-else>T{{ start.turn }} · {{ m.reading(start) }}</p>
          <p v-if="m.stock" class="contract-detail">At this rank: Back {{ m.value(start) }} · Fade {{ 100-m.value(start) }}.</p>
          <small class="movement">{{ sideName(m,'yes') }} price · {{ movement(m) }} since open</small>
          <button class="quote" :aria-expanded="selected===m.id" :aria-label="'Trade ' + m.label" @click="selected=selected===m.id?'':m.id">
            <span>{{ sideName(m,'yes') }} <b>{{ quote(state,m,'yes',1) }}</b></span><span>{{ sideName(m,'no') }} <b>{{ quote(state,m,'no',1) }}</b></span><strong>Trade</strong>
          </button>
          <TradingTicket v-if="selected===m.id" :key="account + m.id" :state="state" :wallet="wallet" :market="m" :busy="busy" @order="place"/>
        </article>
      </div>
      <div class="round-actions" v-if="end">
        <p>Reveal T{{ end.turn }} to close trading and settle every wallet in this replay.</p>
        <button :disabled="busy" @click="advance">Reveal Episode {{ end.episode }} Results</button>
      </div>
      <button v-if="!end" @click="restart">Replay From T595 With Current Balance</button>
      <p role="status">{{ message }}</p>
      <div v-if="state.round">
        <label class="results-select">Settled Markets
          <select v-model.number="reviewRound"><option v-for="r in state.round" :key="r" :value="r-1">Episode {{ frames[r].episode }} · T{{ frames[r].turn }}</option></select>
        </label>
        <ul class="entries"><li v-for="m in markets(reviewRound)" :key="m.id">
          <div><strong>{{ m.title }}</strong><small>{{ m.reading(frames[reviewRound+1]) }}</small></div>
          <b>{{ m.stock ? 'Back ' + redemption(m,frames[reviewRound+1]) + ' · Fade ' + (100-redemption(m,frames[reviewRound+1])) : (m.wins(frames[reviewRound+1]) ? 'Yes' : 'No') }}</b>
        </li></ul>
      </div>
      <h2>My Positions</h2>
      <ul v-if="positions.length" class="entries"><li v-for="m in positions" :key="m.id">
        <strong>{{ m.label }}</strong><span>{{ wallet.positions[m.id].yes }} {{ sideName(m,'yes') }} · {{ wallet.positions[m.id].no }} {{ sideName(m,'no') }}</span>
      </li></ul><p v-else>No open positions.</p>
      <details><summary>Wallet Activity ({{ wallet.activity.length }})</summary>
        <ul class="entries"><li v-for="(entry,i) in wallet.activity" :key="i"><span>{{ entry.label }}</span>
          <b>{{ entry.amount>0?'+':'' }}{{ fmt(entry.amount) }}</b></li></ul>
      </details>
      <details><summary>Market Rules</summary>
        <p>Each account starts with {{ fmt(startingCredits) }} credits. Supporters get {{ supporterWelcome }} extra once and {{ monthlyCredits }} in each subsequent active month. Credits have no cash value.</p>
        <p>Buying a side raises its price. Selling shares you own lowers it. The quote includes the price movement of the whole order, rounded to whole credits. All prices and portfolios are shared only within this browser.</p>
        <p>Simulated desks place orders about every 12 seconds while the lab is visible. Rank shares settle using the official Power Rankings for the closing episode. Back pays 100 for first, 90 for second, down to 0 at eleventh or lower. Fade pays the remainder. Yes/No predictions pay 100 credits on the winning side.</p>
        <p>Stat markets use Season 5 save statistics at the displayed turn. Score rank counts competitors with higher scores, excluding the observer. Tied scores share a rank.</p>
        <button v-if="!user" :disabled="busy" @click="advanceMonth">Advance Test Month</button>
      </details>
    </template>
    <router-link to="/labs/community-season/">Community Season Lab →</router-link>
  </section>
</template>
<script setup>
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue';
import { getSupabaseClient } from '../supabaseClient.js';
import { subscribeAccountAuth } from '../account/accountSync.js';
import { rosterEmblem } from '../components/voting/rosterEmblem.js';
import TradingTicket from '../components/market/TradingTicket.vue';
import { frames, markets, emblems, startingCredits, monthlyCredits, supporterWelcome, quote, grant, trade, settle, freshExchange, simulate, reopen, redemption, sideName, portfolioValue } from '../components/market/exchange.mjs';
import '../components/supporters/supporterPages.css';

const storeKey = 'cbr.localExchange.v1';
const demo=ref('reader'), user=ref(null), supporter=ref(false), state=ref(null), ready=ref(false);
const busy=ref(false), message=ref(''), error=ref(''), accessMessage=ref(''), selected=ref(''), reviewRound=ref(0);
const account=computed(()=>user.value ? 'user:'+user.value.id : 'demo:'+demo.value);
const wallet=computed(()=>state.value?.wallets[account.value]);
const start=computed(()=>frames[state.value.round]), end=computed(()=>frames[state.value.round+1]);
const current=computed(()=>state.value ? markets(state.value.round) : []);
const category=ref('All Markets');
const categories=computed(()=>[...new Set(current.value.map(m=>m.category))].sort());
const filtered=computed(()=>{
  const list=current.value.filter(m=>category.value==='All Markets'||m.category===category.value);
  return list.sort((a,b)=>Number(!!b.stock)-Number(!!a.stock));
});
function movement(m) {
  const delta=quote(state.value,m,'yes',1)-quote({pools:{}},m,'yes',1);
  return (delta>0?'+':'')+delta;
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
  if(next.round !== state.value?.round) reviewRound.value=Math.max(0,next.round-1);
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
      error.value='';
    });
    return alive && version===epoch && id===account.value;
  } catch(e){error.value=e.message;return false}
}
async function place(order) {
  if(busy.value)return;
  busy.value=true;
  if(await update((s,id)=>trade(s,id,order.market,order.side,order.qty,order.sell,order.expected)))
    message.value=`${order.sell?'Sold':'Bought'} ${order.qty} ${sideName(order.market,order.side)} · ${Math.abs(order.expected)} credits.`;
  busy.value=false;
}
async function advance() {
  const round=state.value.round;
  if(busy.value)return;
  busy.value=true;
  if(await update(s=>settle(s,round))){selected.value='';message.value='Episode settled. Wallets updated.'}
  busy.value=false;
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
function restart(){
  update(s=>reopen(s));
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
  supporter.value=false;accessMessage.value='';ready.value=false;message.value='';selected.value='';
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
watch(demo,()=>{message.value='';selected.value='';update()});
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
.exchange {max-width:62rem}
.mast,.context,.board-head,.market-head,.round-actions,.entries li {display:flex;justify-content:space-between;align-items:center;gap:.8rem;flex-wrap:wrap}
.mast {border-block-end:1px solid var(--panel-border-color);padding-block-end:.8rem}
.balance {display:grid;color:var(--field-label-color);font-weight:700}
.balance strong {font-size:2rem;line-height:1.1;font-variant-numeric:tabular-nums}
.context,.board-head,.round-actions {margin-block:1rem}
.exchange h2 {margin:.8rem 0}
.markets {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,22rem),1fr));gap:.8rem;align-items:start}
.market-controls {display:flex;align-items:end;flex-wrap:wrap;gap:.6rem;margin-bottom:1rem}
.tape {margin-bottom:1rem}
.movement {display:block;margin:.6rem 0;color:var(--color-text-muted)}
.contract-detail {font-size:.9rem}
.market-head {margin-bottom:.75rem}
.emblems {display:flex;gap:.25rem}
.emblem {width:44px;height:44px;border-radius:50%;display:inline-block;background-repeat:no-repeat}
.quote {width:100%;justify-content:space-around;border-radius:5px}
.quote b {color:var(--field-label-color)}
.results-select {max-width:16rem}
.entries {padding:0;list-style:none}
.entries li {border-bottom:1px solid var(--panel-border-color);padding:.55rem 0}
.entries small {display:block;color:var(--color-text-muted)}
.exchange details {border-top:1px solid var(--panel-border-color);padding:.65rem 0}
.exchange summary {font-weight:bold;cursor:pointer}
</style>
