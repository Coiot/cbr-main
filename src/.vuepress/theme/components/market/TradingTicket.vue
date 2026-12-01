<template>
  <form class="ticket" @submit.prevent="place">
    <fieldset>
      <legend>{{ market.label }} Order</legend>
      <div class="switches">
        <div><button v-for="mode in ['Buy','Sell']" :key="mode" type="button" :aria-pressed="action===mode" @click="action=mode">{{ mode }}</button></div>
        <div><button v-for="s in ['yes','no']" :key="s" type="button" :aria-pressed="side===s" @click="side=s">{{ sideName(market,s) }}</button></div>
      </div>
      <label>Shares<input v-model.number="qty" type="number" min="1" max="100" step="1" required></label>
      <p v-if="market.stock">Back pays 100 at #1, dropping 10 per rank to zero. Fade pays the remainder.</p>
      <p>Held: {{ held.yes }} {{ sideName(market,"yes") }} · {{ held.no }} {{ sideName(market,"no") }}</p>
      <button :disabled="busy || !!reason" class="supporter-primary">{{ action }} {{ qty || 0 }} for {{ price === null ? '—' : Math.abs(price) }} credits</button>
      <p v-if="reason">{{ reason }}</p>
    </fieldset>
  </form>
</template>
<script setup>
import { computed, ref } from 'vue';
import { quote, sideName } from './exchange.mjs';
const props = defineProps({market:Object,state:Object,wallet:Object,busy:Boolean});
const emit = defineEmits(['order']);
const action=ref('Buy'),side=ref('yes'),qty=ref(1);
const held=computed(()=>props.wallet.positions[props.market.id] || {yes:0,no:0});
const price=computed(()=>{try{return quote(props.state,props.market,side.value,qty.value,action.value==='Sell')}catch{return null}});
const reason=computed(()=>{
  if(price.value===null)return 'Choose 1–100 whole shares.';
  if(action.value==='Sell' && held.value[side.value]<qty.value)return 'You do not hold enough shares.';
  if(price.value>props.wallet.cash)return 'Insufficient credits.';
  return '';
});
function place(){
  if(!reason.value)emit('order',{market:props.market,side:side.value,qty:qty.value,sell:action.value==='Sell',expected:price.value});
}
</script>
<style scoped>
.ticket {margin-top:.8rem}
.ticket fieldset {min-width:0;margin:0;padding:.8rem;border:1px solid var(--panel-border-color);border-radius:6px}
.ticket legend {padding:0 .4rem;font-weight:bold}
.switches,.switches>div {display:flex;gap:.3rem;flex-wrap:wrap}
.switches {justify-content:space-between;margin-bottom:.6rem}
.ticket button[aria-pressed=true]{background:var(--accent-color);color:#171717}
.ticket label {display:flex;align-items:center;gap:.5rem}
.ticket input {width:5rem}
</style>
