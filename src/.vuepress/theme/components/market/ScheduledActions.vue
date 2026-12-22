<template>
  <div class="scheduled-actions" :class="{'compact-actions':compact}">
    <ExchangeChoices :question-id="'question-'+item.number" :pick="pick" :disabled="disabled || !open" @pick="$emit('pick',$event)" />
    <div v-if="trade && open" class="trade-row">
      <div v-if="!compact" class="prices">
        <ExchangeCoin />
        <span><b>Yes {{ price('Yes') }}</b> <b>No {{ price('No') }}</b></span>
        <span>per share</span>
      </div>
      <button type="button" aria-haspopup="dialog" :aria-label="'Preview a trade on ' + item.question"
        :disabled="disabled" @click="$emit('trade',pick || 'Yes',false)">
        Trade <ReaderIcon name="right" :size="15"/>
      </button>
    </div>
    <div v-if="trade?.traded" class="positions">
      <span v-if="receipt" role="status" class="receipt">
        <ExchangeCheck />{{ receipt.kind === 'sale' ? 'Sold' : 'Bought' }} {{ receipt.qty }} {{ receipt.side }} for {{ Math.abs(receipt.amount) }} credits
      </span>
      <span v-if="!owned.length">All shares sold, {{ signedCredits(trade.net) }}</span>
      <span v-for="side in owned" :key="side" class="holding">
        {{ trade.held[side.toLowerCase()] }} {{ side }} held
        <button v-if="open" type="button" :disabled="disabled" aria-haspopup="dialog"
          :aria-label="'Sell ' + side + ' on ' + item.question" @click="$emit('trade',side,true)">Sell <ReaderIcon name="next" :size="15"/></button>
      </span>
    </div>
  </div>
</template>
<script setup>
import { computed } from 'vue';
import { scheduledQuote } from '../../../../shared/scheduledTrading.mjs';
import { signedCredits } from './readerApi.mjs';
import ReaderIcon from '../albums/ReaderIcon.vue';
import ExchangeCheck from './ExchangeCheck.vue';
import ExchangeChoices from './ExchangeChoices.vue';
import ExchangeCoin from './ExchangeCoin.vue';

const props = defineProps({ item:Object, pick:String, receipt:Object, open:Boolean, disabled:Boolean, compact:Boolean });
defineEmits(['pick','trade']);
const trade = computed(() => props.item.trade);
const owned = computed(() => ['Yes','No'].filter(s => trade.value?.held[s.toLowerCase()]));
const price = side => scheduledQuote(trade.value,side,1,false);
</script>
<style scoped>
.scheduled-actions { margin-top:auto; }
.compact-actions {display:flex;align-items:flex-start;flex-wrap:wrap;gap:.38rem;}
.compact-actions .trade-row {margin:0;}
.compact-actions .trade-row button {min-width:0;padding-inline:.55rem;font-size:.88rem;}
.compact-actions .trade-row svg {display:none;}
.compact-actions .choices {gap:.28rem;margin:0;}
.compact-actions :deep(.choices button) {font-size:.88rem;min-height:44px;padding:.28rem .48rem;}
.compact-actions :deep(.choices .exchange-check) {width:.75rem;}
.compact-actions .positions {flex-basis:100%;margin-top:0;font-size:.8rem;}
.trade-row, .prices, .positions, .positions span { display:flex; align-items:center; gap:.55rem; }
.trade-row { margin-top:.85rem; justify-content:space-between; flex-wrap:wrap; }
.prices { color:var(--color-text-muted); font-size:.92rem; font-variant-numeric:tabular-nums; }
.prices svg { width:1.35rem; color:var(--field-label-color); }
.prices b { font-size:1rem; color:var(--panel-text-color); }
.prices b + b { margin-left:.6rem; padding-left:.6rem; border-left:var(--lab-rule); }
.trade-row button { min-width:7rem; border-radius:.45rem; border-color:var(--edge); color:var(--field-label-color); background:transparent; }
.trade-row button svg { stroke-width:2.8; }
.positions { margin-top:.6rem; flex-wrap:wrap; gap:.25rem 1rem; color:var(--color-text-muted); font-size:.93rem; }
.receipt { width:100%; color:var(--mint); }
.holding button { padding:.15rem .35rem; background:transparent; border-color:transparent; color:var(--field-label-color); font-size:inherit; }
@container lab (max-width:60rem) {
  .trade-row { margin-top:.65rem; }
  .trade-row button { min-width:0; }
  .prices { gap:.4rem; }
  .prices b { font-size:.93rem; }
}
@container lab (max-width:25rem) {
  .prices { display:grid; grid-template-columns:auto 1fr; gap:.04rem .5rem; font-size:.82rem; }
  .prices svg { grid-row:span 2; }
  .trade-row button { padding-inline:.65rem; }
}
@container lab (max-width:19rem) {
  .prices svg { display:none; }
  .prices { grid-template-columns:1fr; }
}
</style>
