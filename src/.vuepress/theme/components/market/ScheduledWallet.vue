<template>
  <ExchangeDialog title="Wallet" :kicker="slate.replay ? 'Episode ' + (slate.current || slate.previous).target + ', Replay' : 'Season ' + slate.season + ', Play credits'" @dismiss="$emit('dismiss')">
    <template #mark><ExchangeCoin /></template>
    <dl class="funds">
      <div><dt>Available</dt><dd>{{ wallet.cash.toLocaleString('en') }}</dd></div>
      <div><dt>Realized gain or loss</dt><dd :class="{gain:wallet.net>0}">{{ net(wallet.net) }}</dd></div>
    </dl>
    <small v-if="slate.replay">Each replay episode has its own 1,000 play credits. Replaying starts a fresh wallet for this episode. Credits have no cash value.</small>
    <small v-else>You start with {{ wallet.startingCredits.toLocaleString('en') }} play credits for this season. Credits have no cash value. The Season 5 replay has its own wallet.</small>
    <section v-if="positions.length">
      <h3>My shares</h3>
      <div v-for="{market,round} in positions" :key="round.key+'-'+market.number" class="position">
        <b>Episode {{ round.target }}, {{ market.topic }}</b>
        <div class="lab-line">
          <span>{{ holdings(market.trade.held) }}</span>
          <button v-if="round.open" :disabled="disabled" @click="$emit('trade',market)" aria-haspopup="dialog">
            Buy or sell <ReaderIcon name="right" :size="16"/>
          </button>
          <small v-else>{{ round.results ? 'Settled' : 'Awaiting results' }}</small>
        </div>
      </div>
    </section>
    <section>
      <h3>Activity</h3>
      <p v-if="!wallet.activity.length">No trades yet. Choose Trade on a question to review the cost and possible payout. Free picks never spend credits.</p>
      <ol v-else>
        <li v-for="(entry,i) in wallet.activity" :key="entry.id || i">
          <div class="lab-line">
            <b>{{ actions[entry.kind] }}, {{ entry.qty }} {{ entry.side }}</b>
            <strong :class="{gain:entry.amount>0}">{{ signedCredits(entry.amount) }}</strong>
          </div>
          <small>Ep. {{ entry.target }}, {{ entry.question }}</small>
        </li>
      </ol>
    </section>
  </ExchangeDialog>
</template>
<script setup>
import { computed } from 'vue';
import { signedCredits } from './readerApi.mjs';
import ExchangeDialog from './ExchangeDialog.vue';
import ExchangeCoin from './ExchangeCoin.vue';
import ReaderIcon from '../albums/ReaderIcon.vue';

const props = defineProps({ slate:Object, disabled:Boolean });
defineEmits(['dismiss','trade']);
const wallet = computed(() => props.slate.trading);
const net = n => n.toLocaleString('en', { signDisplay:'exceptZero' });
const actions = { purchase:'Bought', sale:'Sold', payout:'Payout', refund:'Void refund' };
const holdings = h => [h.yes && h.yes + ' Yes', h.no && h.no + ' No'].filter(Boolean).join(', ');
const positions = computed(() => [props.slate.current, props.slate.previous, ...(props.slate.history || [])]
  .filter(round => round && !round.results)
  .flatMap(round => round.markets.filter(m => m.trade && holdings(m.trade.held)).map(market => ({market,round}))));
</script>
<style scoped>
.funds { display:flex; gap:1rem; margin:0 0 .85rem; font-variant-numeric:tabular-nums; }
.funds div { flex:1; }
.funds div + div { border-left:var(--lab-rule); padding-left:1rem; }
.funds dt, small, section p { color:var(--color-text-muted); line-height:1.4; }
.funds dd { margin:.15rem 0 0; font-size:1.7rem; font-weight:bold; }
.gain { color:var(--mint); }
section h3 { font-size:1.15rem; margin:1.25rem 0 .35rem; color:var(--field-label-color); }
section p { margin:0; }
ol { margin:0; padding:0; list-style:none; }
li, .position { padding:.7rem 0; border-top:var(--lab-rule); }
li small { display:block; margin-top:.28rem; overflow-wrap:anywhere; }
li .lab-line { row-gap:.15rem; }
.position button { color:var(--field-label-color); background:var(--lab-soft); font-size:.95rem; }
</style>
