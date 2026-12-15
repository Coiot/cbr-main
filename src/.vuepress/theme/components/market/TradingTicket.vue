<template>
  <LabDialog :title="market.title" @dismiss="$emit('dismiss')">
    <form class="ticket" @submit.prevent="place">
      <div class="lab-switch" role="group" aria-label="Order type">
        <button v-for="mode in ['Buy','Sell']" :key="mode" type="button" :aria-pressed="action === mode" @click="action = mode">{{ mode }}</button>
      </div>
      <div class="lab-switch" role="group" aria-label="Side">
        <button v-for="s in ['yes','no']" :key="s" type="button" :aria-pressed="side === s" @click="side = s">
          {{ sideName(market,s) }} · {{ held[s] }} held
        </button>
      </div>
      <small v-if="market.stock">Back pays 100 credits for first, then 10 less per rank down to zero. Fade pays the rest.</small>
      <small v-else>Each winning share pays 100 credits. Other shares pay zero.</small>
      <div class="lab-line">
        <label for="trade-quantity">Shares</label>
        <div class="lab-actions">
          <button type="button" aria-label="Remove a share" :disabled="qty <= 1" @click="qty--"><ReaderIcon name="minus" /></button>
          <input v-model.number="qty" id="trade-quantity" type="number" min="1" max="100" step="1" inputmode="numeric" required>
          <button type="button" aria-label="Add a share" :disabled="qty >= 100" @click="qty++"><ReaderIcon name="plus" /></button>
        </div>
      </div>
      <div class="summary" aria-live="polite">
        <div class="lab-line"><span>Available credits</span><b>{{ wallet.cash.toLocaleString('en') }}</b></div>
        <div class="lab-line"><span>{{ action === 'Sell' ? 'Sale proceeds' : 'Total cost' }}</span><b>{{ price === null ? '—' : Math.abs(price).toLocaleString('en') }}</b></div>
        <div class="lab-line"><span>Credits after trade</span><b>{{ reason ? '—' : (wallet.cash - price).toLocaleString('en') }}</b></div>
      </div>
      <small>Totals include the price change from your order.</small>
      <div v-if="priceChanged && !reason" role="status" class="lab-notice">The quote changed. Review the new total before placing the order.</div>
      <div v-if="error || reason" role="alert">{{ reason || error }}</div>
      <button v-if="priceChanged && !reason" type="button" @click="priceChanged = false">Accept new quote</button>
      <button v-else class="primary" :disabled="busy || !!reason">
        {{ action }} {{ qty || 0 }} {{ sideName(market,side) }} for {{ price === null ? '—' : Math.abs(price).toLocaleString('en') }} credits
      </button>
    </form>
  </LabDialog>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { quote, sideName } from './exchange.mjs';
import LabDialog from '../labs/LabDialog.vue';
import ReaderIcon from '../albums/ReaderIcon.vue';

const props = defineProps({
  market: Object, state: Object, wallet: Object, busy: Boolean, error: String,
  initialSide: String, selling: Boolean,
});
const emit = defineEmits(['order', 'dismiss']);
const action = ref(props.selling ? 'Sell' : 'Buy'), side = ref(props.initialSide), qty = ref(1);
const held = computed(() => props.wallet.positions[props.market.id] || { yes: 0, no: 0 });
const price = computed(() => {
  try { return quote(props.state, props.market, side.value, qty.value, action.value === 'Sell'); }
  catch { return null; }
});
const priceChanged = ref(false);
watch([price, qty, side, action], ([total, n, choice, mode], [oldTotal, oldN, oldChoice, oldMode]) => {
  priceChanged.value = total !== oldTotal && n === oldN && choice === oldChoice && mode === oldMode;
});
const reason = computed(() => {
  if (price.value === null) return 'Choose 1–100 whole shares.';
  if (action.value === 'Sell' && held.value[side.value] < qty.value) return 'You do not hold enough shares.';
  if (price.value > props.wallet.cash) return 'Insufficient credits. Try fewer shares.';
  return '';
});
function place() {
  if (!reason.value && !priceChanged.value) emit('order', { market: props.market, side: side.value, qty: qty.value, sell: action.value === 'Sell', expected: price.value });
}
</script>

<style scoped>
.ticket { display:grid; gap:.7rem; margin-top:.9rem; }
.ticket small { line-height:1.35; }
.ticket input { width:4.2rem; text-align:center; appearance:textfield; }
.ticket input::-webkit-inner-spin-button { appearance:none; }
.ticket .lab-actions button { width:44px; padding:0; }
.summary { display:grid; gap:.3rem; background:var(--panel-bg-elevated-color); border-radius:.65rem; padding:.85rem; font-variant-numeric:tabular-nums; }
.summary div:last-child { padding-top:.4rem; border-top:var(--lab-rule); }
</style>
