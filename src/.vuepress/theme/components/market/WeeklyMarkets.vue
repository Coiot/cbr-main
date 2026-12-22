<template>
  <section id="markets" class="weekly-markets" :class="{'compact-markets supporter-panel':compact}" aria-labelledby="weekly-title">
    <div class="lab-line top">
      <div>
        <h2 id="weekly-title" :class="{'sr-only':standalone}">Weekly markets</h2>
        <template v-if="compact && round">
          <span class="pick-progress" :class="{pending:round.open && remaining>0}" role="status">
            {{ !round.open ? 'Picks closed, '+count+' of '+round.markets.length+' saved' :
              remaining ? remaining+' of '+round.markets.length+' free '+(remaining===1?'pick':'picks')+' left' :
              'All '+round.markets.length+' free picks saved' }}
          </span>
          <ActivityDeadline v-if="round.open" :at="round.cutoff" label="Locks"/>
        </template>
        <span v-else-if="round">Episode {{ round.target }}, {{ count }} of {{ round.markets.length }} free picks {{ round.open ? 'saved' : 'locked' }}</span>
        <div v-if="compact && $slots.default" class="market-link"><slot/></div>
      </div>
      <button v-if="slate?.trading" class="wallet" aria-haspopup="dialog" @click="wallet=true">
        <ExchangeCoin/> {{ slate.trading.cash.toLocaleString('en') }} credits <ReaderIcon name="right" :size="16"/>
      </button>
    </div>
    <p v-if="!compact && $slots.default" class="market-links"><slot/></p>
    <p v-if="error" role="alert">{{ error }} <button @click="refresh()">Refresh</button></p>
    <p v-else-if="!slate">Loading questions…</p>
    <p v-else-if="!round">{{ target ? 'Waiting for reviewed questions for Episode '+target+'.' : 'No open markets.' }}</p>
    <template v-if="round">
      <p v-if="slate.tradingUnavailable">Trading is unavailable. Your free picks still work.</p>
      <div class="questions">
        <article v-for="item in round.markets" :key="item.number" :class="['question',{'supporter-panel':!compact}]">
          <div v-if="!compact" class="lab-line">
            <span class="supporter-eyebrow">{{ item.number }}, {{ weeklyTitles[item.weekly?.kind] || item.topic }}</span>
            <span class="icons"><FavoriteCivIcon v-for="name in item.subjects" :key="name" :civ="name"/></span>
          </div>
          <h3 :id="'question-'+item.number">{{ item.question }}</h3>
          <ScheduledActions :item="item" :open="round.open" :compact="compact" :pick="round.picks[item.number]"
            :receipt="receipt?.key===round.key && receipt.number===item.number ? receipt : null"
            :disabled="saving || !!error" @pick="pick(item.number,$event)" @trade="(side,sell)=>trade(item,side,sell)"/>
          <DraftMarketRules :rules="item.rules"/>
        </article>
      </div>
      <small v-if="!compact">Choose Yes or No for free. Trading play credits is optional and leaves your pick unchanged.</small>
    </template>
    <TradingTicket v-if="ticket" :market="ticket" :wallet="slate.trading" :episode="round.target"
      :initial-side="selection.side" :selling="selection.sell" :free-pick="round.picks[ticket.number]"
      :busy="saving || !!error" :error="tradeError || error" @order="place" @revised="tradeError=''" @dismiss="selection=null"/>
    <ScheduledWallet v-if="wallet && slate?.trading" :slate="slate" :disabled="saving || !!error"
      @dismiss="wallet=false" @trade="item=>trade(item,item.trade.held.yes?'Yes':'No',true)"/>
  </section>
</template>
<script setup>
import {computed,ref,shallowRef,onMounted,onBeforeUnmount} from 'vue';
import {useReaderSession} from '../labs/readerSession.mjs';
import {weeklyTitles} from './draftSetup.mjs';
import ScheduledActions from './ScheduledActions.vue';
import TradingTicket from './TradingTicket.vue';
import ScheduledWallet from './ScheduledWallet.vue';
import DraftMarketRules from './DraftMarketRules.vue';
import ActivityDeadline from '../labs/ActivityDeadline.vue';
import ExchangeCoin from './ExchangeCoin.vue';
import ReaderIcon from '../albums/ReaderIcon.vue';
import FavoriteCivIcon from '../account/FavoriteCivIcon.vue';

const props=defineProps({target:Number,preview:String,standalone:Boolean,compact:Boolean});
const emit=defineEmits(['update']);
const store=useReaderSession(), slate=shallowRef(), error=ref(''), saving=ref(false);
const selection=ref(), tradeError=ref(''), receipt=ref(), wallet=ref(false);
const round=computed(()=>slate.value?.current);
const count=computed(()=>Object.keys(round.value?.picks ?? {}).length);
const remaining=computed(()=>round.value.markets.length-count.value);
const ticket=computed(()=>round.value?.open && selection.value?.key===round.value.key &&
  round.value.markets.find(item=>item.number===selection.value.number && item.trade));
function trade(item,side,sell) {
  if (!round.value?.open || !round.value.markets.includes(item)) return;
  wallet.value=false;
  tradeError.value='';
  selection.value={number:item.number,key:round.value.key,side:side.toLowerCase(),sell};
}
function place({side,qty,sell,expected}) {
  if (ticket.value) refresh({action:'trade',id:crypto.randomUUID(),number:ticket.value.number,key:round.value.key,
    side:side==='yes'?'Yes':'No',qty,sell,expected});
}
function pick(number,side) {
  refresh({key:round.value.key,number,side:round.value.picks[number]===side?null:side});
}
let timer, active=true;
const controller=new AbortController();
async function refresh(change) {
  if (saving.value) return;
  clearTimeout(timer);
  saving.value=true;
  try {
    const endpoint='reader.json'+(props.preview?'?preview='+props.preview:'');
    const {result,conflict}=await store.submit(endpoint,change,change?undefined:controller.signal);
    if (!active) return;
    const next=result.season===6 && !!result.preview===!!props.preview ? result : {};
    slate.value=props.target && next.current && Number(next.current.target)!==props.target ? {} : next;
    emit('update',{
      previous:slate.value.previous,
      count:count.value,
      total:round.value?.markets.length ?? 0,
      open:round.value?.open ?? false,
      cutoff:round.value?.cutoff,
    });
    error.value='';
    if (change?.action==='trade') {
      if (next.trading?.receipt) {
        receipt.value=next.trading.receipt;
        selection.value=null;
      } else tradeError.value=next.trading?.error || 'Trade unconfirmed. Check your wallet before trying again.';
    } else if (conflict) error.value='The questions changed. Check your picks.';
    if (selection.value && !ticket.value) {
      selection.value=null;
      error.value='Trading closed or the question changed. Check your wallet.';
    }
  } catch {
    error.value=change?'Save unconfirmed. Refresh to check your picks and wallet.':'Couldn’t load markets.';
  } finally {
    saving.value=false;
    if (active) timer=setTimeout(poll,Math.max(1000,slate.value?.refreshIn ?? 30000));
  }
}
function poll() {
  if (!document.hidden) refresh();
  else timer=setTimeout(poll,30000);
}
onMounted(()=>{refresh();window.addEventListener('focus',poll);});
onBeforeUnmount(()=>{active=false;controller.abort();clearTimeout(timer);window.removeEventListener('focus',poll);});
</script>
<style scoped>
.weekly-markets {--edge:#a98747;--mint:#80d9b4;scroll-margin-top:6rem;}
:global(html[data-theme="light"] .weekly-markets) {--mint:#12613d;}
.top {margin:.5rem 0 1rem;}
.sr-only {position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;}
.market-links {margin:-.4rem 0 1rem;}
.top span {color:var(--color-text-muted);}
h2 {margin:0 0 .2rem;}
.wallet svg:first-child {width:1.35rem;color:var(--field-label-color);}
.questions {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1rem;margin-bottom:.6rem;}
.question {display:flex;flex-direction:column;min-width:0;}
.question h3 {font-size:1.16rem;line-height:1.4;margin:.6rem 0 1.1rem;}
.icons {display:flex;gap:.25rem;}
.icons :deep(.favorite-civ-icon) {width:1.85rem;}
.lab .compact-markets {padding:.72rem .85rem;}
.compact-markets .top {margin:0 0 .45rem;}
.compact-markets h2 {font-size:1.15rem;margin:0;}
.compact-markets .top span,.compact-markets .wallet {font-size:.84rem;}
.compact-markets .pick-progress.pending,.compact-markets :deep(.activity-deadline) {color:var(--field-label-color);}
.compact-markets .pick-progress.pending {font-weight:700;}
.compact-markets .wallet {min-height:44px;padding:.3rem .55rem;}
.compact-markets .market-link {font-size:.84rem;}
.compact-markets .market-link :deep(a) {display:inline-flex;align-items:center;gap:.25rem;min-height:30px;}
.compact-markets .questions {display:block;margin:0;}
.compact-markets .question {
  display:grid;grid-template-columns:minmax(0,1fr) auto;
  gap:0 .65rem;align-items:center;border-top:var(--lab-rule);padding:.35rem 0;
}
.compact-markets .question h3 {font-size:.99rem;line-height:1.35;margin:0;}
.compact-markets .question :deep(.scheduled-actions) {
  grid-column:2;grid-row:1/3;margin:0;justify-content:flex-end;
}
.compact-markets .question:has(details[open]) :deep(.scheduled-actions) {grid-row:1;}
.compact-markets .question :deep(details) {
  grid-column:1;margin:0;padding:0;border:0;font-size:.81rem;
}
.compact-markets .question :deep(details[open]) {grid-column:1/-1;}
.compact-markets .question :deep(summary) {
  display:inline-flex;min-height:34px;padding:.27rem 0;color:var(--field-label-color);
}
.compact-markets .question :deep(summary svg) {width:.75rem;}
@container lab (max-width:37rem) {
  .compact-markets .question {grid-template-columns:minmax(0,1fr);gap:.25rem;padding:.58rem 0 .3rem;}
  .compact-markets .question :deep(.scheduled-actions),
  .compact-markets .question:has(details[open]) :deep(.scheduled-actions) {grid-column:auto;grid-row:auto;justify-content:flex-start;}
}
@container lab (max-width:46rem) {
  .questions {grid-template-columns:minmax(0,1fr);}
  .question :deep(.trade-row button) {min-width:0;padding-inline:.5rem;}
  .top {gap:.65rem;}
}
</style>
