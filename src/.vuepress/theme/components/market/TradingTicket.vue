<template>
  <ExchangeDialog :variant="sell ? 'sell' : 'buy'" :title="market.trade ? market.question : market.title"
    :kicker="(sell ? 'Sell' : 'Buy') + ' shares, Episode ' + (market.trade ? episode : frames[market.round + 1].episode)" @dismiss="$emit('dismiss')">
    <template #mark>
      <ExchangeCoin v-if="market.trade" class="ticket-coin" />
      <span v-else class="emblem" :style="rosterEmblem(...emblems[market.civs[0]])"></span>
    </template>
    <form class="ticket" @submit.prevent="place">
      <small v-if="market.trade" class="independent">{{ freePick ? 'Your free pick (' + freePick + ') won’t change.' : 'You can make a free pick separately.' }}</small>
      <div v-if="held.yes || held.no || sell" class="modes" role="group" aria-label="Order type">
        <button type="button" :aria-pressed="!sell" @click="setMode(false)">Buy</button>
        <button type="button" :aria-pressed="sell" @click="setMode(true)">Sell</button>
      </div>
      <div class="sides" role="group" aria-label="Side">
        <button v-for="s in sides" :key="s" type="button" :aria-pressed="side === s"
          :disabled="sell && !held[s]" @click="choose(s)">
          <ExchangeCheck v-if="side === s" />{{ sideName(market,s) }}<span v-if="market.trade && (!sell || held[s])">, {{ unitPrice(s) }} cr</span>
        </button>
      </div>
      <div class="lab-line quantity">
        <label for="trade-quantity">Shares<small v-if="held[side]">{{ held[side] }} owned</small></label>
        <div class="lab-actions">
          <button type="button" aria-label="Remove a share" :disabled="qty <= 1" @click="qty--"><ReaderIcon name="minus" /></button>
          <input v-model.number="qty" id="trade-quantity" type="number" min="1" :max="limit" step="1" inputmode="numeric" required>
          <button type="button" aria-label="Add a share" :disabled="qty >= limit" @click="qty++"><ReaderIcon name="plus" /></button>
        </div>
      </div>
      <div aria-live="polite" aria-atomic="true" class="preview">
        <div class="lab-line total">
          <span>{{ sell ? 'You receive' : 'You pay' }}</span>
          <strong>{{ price == null ? '—' : credits(Math.abs(price)) }}</strong>
        </div>
        <div class="lab-line balance-change">
          <span><ExchangeCoin />Wallet balance</span>
          <span>{{ fmt(wallet.cash) }} <span class="sr-only">to</span><ReaderIcon name="next" :size="16" /> <b>{{ reason ? '—' : fmt(preview.balance) }}</b></span>
        </div>
        <div v-if="!reason && !sell" class="outcomes">
          <h3>{{ held.yes || held.no ? 'Gain or loss on these new shares' : 'Gain or loss at episode end' }}</h3>
          <div class="pair">
            <div v-for="scenario in outcomes" :key="scenario.label" :class="tone(scenario.net)">
              <small>{{ scenario.label }}</small>
              <strong :class="tone(scenario.net)">{{ signed(scenario.net) }}</strong>
              <small>{{ fmt(scenario.payout) }} paid out</small>
            </div>
          </div>
        </div>
        <div v-else-if="!reason" class="outcomes sale">
          <div v-if="preview.cost != null" class="pair">
            <div :class="tone(preview.net)">
              <small>{{ preview.net > 0 ? 'Net gain' : preview.net < 0 ? 'Net loss' : 'Break even' }}</small>
              <strong :class="tone(preview.net)">{{ signed(preview.net) }}</strong>
            </div>
            <div><small>Cost of shares</small><strong>{{ fmt(preview.cost) }}</strong></div>
          </div>
          <small v-else>Original cost unavailable. We can’t calculate the gain or loss.</small>
          <small class="remaining">{{ held[side] - qty }} {{ sideName(market,side) }} {{ held[side] - qty === 1 ? 'share' : 'shares' }} left after this sale</small>
        </div>
      </div>
      <details v-if="market.stock && !sell && !reason" class="payout">
        <summary><span>{{ profitableRanks }}</span><b>All ranks <ReaderIcon name="right" :size="16" /></b></summary>
        <table>
          <thead><tr><th>Finish</th><th>Payout</th><th>Net credits</th></tr></thead>
          <tbody><tr v-for="(row,i) in preview.ranks" :key="i">
            <td>{{ places[i] }}</td><td>{{ fmt(row.payout) }}</td>
            <td :class="tone(row.net)">{{ signed(row.net) }}</td>
          </tr></tbody>
        </table>
      </details>
      <small v-if="market.trade && !reason && !sell" class="hint">A Void result refunds the cost of shares you still hold.</small>
      <small v-if="!reason && sell && preview.cost != null" class="hint">Cost uses your average price, rounded to whole credits.</small>
      <small v-else-if="!reason && !sell && qty > 1" class="hint">Each share changes the price of the next.</small>
      <div v-if="priceChanged && !reason" role="status" class="lab-notice">The price changed. Review the new total before confirming.</div>
      <div v-if="reason || (error && !priceChanged)" role="alert">{{ reason || error }}</div>
      <button v-if="priceChanged && !reason" type="button" @click="priceChanged = false; $emit('revised')">Accept new price</button>
      <button v-else type="submit" class="primary" :disabled="busy || !!reason">
        <template v-if="price != null">{{ sell ? 'Sell' : 'Buy' }} {{ qty }} {{ sideName(market,side) }} {{ qty === 1 ? 'share' : 'shares' }} for {{ credits(Math.abs(price)) }}</template>
        <template v-else>{{ sell ? 'Sell shares' : 'Buy shares' }}</template>
      </button>
    </form>
  </ExchangeDialog>
</template>

<script setup>
import { scheduledMaxQty, scheduledQuote } from '../../../../shared/scheduledTrading.mjs';
import { computed, ref, watch } from 'vue';
import { emblems, frames, sideName } from './exchange.mjs';
import { rosterEmblem } from '../voting/rosterEmblem.js';
import { orderPreview } from './orderPreview.mjs';
import ExchangeCheck from './ExchangeCheck.vue';
import ExchangeDialog from './ExchangeDialog.vue';
import ExchangeCoin from './ExchangeCoin.vue';
import ReaderIcon from '../albums/ReaderIcon.vue';

const props = defineProps({
  market: Object, state: Object, wallet: Object, busy: Boolean, error: String,
  initialSide: String, selling: Boolean, episode: String, freePick: String,
});
const emit = defineEmits(['order', 'dismiss', 'revised']);
const sides = ['yes', 'no'];
const places = ['1st','2nd','3rd','4th','5th','6th','7th','8th','9th','10th','11th or lower'];
const fmt = value => value.toLocaleString('en');
const signed = value => (value > 0 ? '+' : value < 0 ? '−' : '') + fmt(Math.abs(value));
const tone = value => value > 0 ? 'gain' : value < 0 ? 'loss' : '';
const credits = value => fmt(value) + (value === 1 ? ' credit' : ' credits');
const held = computed(() => props.market.trade?.held || props.wallet.positions[props.market.id] || { yes: 0, no: 0 });
const sell = ref(props.selling), side = ref(props.initialSide);
const maximum = props.market.trade ? scheduledMaxQty : 100;
const limit = computed(() => sell.value ? Math.min(maximum, held.value[side.value]) : maximum);
function unitPrice(s) {
  return Math.abs(scheduledQuote(props.market.trade,sideName(props.market,s),1,sell.value));
}
const qty = ref(sell.value ? limit.value : 1);
function setMode(selling) {
  if (selling === sell.value) return;
  sell.value = selling;
  if (selling && !held.value[side.value]) side.value = held.value.yes ? 'yes' : 'no';
  qty.value = selling ? limit.value : 1;
}
function choose(choice) {
  side.value = choice;
  if (sell.value && qty.value > limit.value) qty.value = limit.value;
}
const preview = computed(() => {
  if (!Number.isSafeInteger(qty.value) || qty.value < 1 || qty.value > limit.value) return null;
  return orderPreview(props.state,props.wallet,props.market,side.value,qty.value,sell.value);
});
const price = computed(() => preview.value?.charge ?? null);
const outcomes = computed(() => {
  const best = side.value === 'yes' ? 0 : 1;
  const labels = props.market.stock ? ['If 1st','If 11th or lower'] : ['If Yes wins','If No wins'];
  return [{ label: labels[best], ...preview.value.best }, { label: labels[1-best], ...preview.value.worst }];
});
const profitableRanks = computed(() => {
  const wins = preview.value.ranks.map((row, i) => row.net > 0 ? places[i] : null).filter(Boolean);
  if (!wins.length) return 'No rank earns a gain';
  if (wins.length === 1) return 'Gain at ' + wins[0];
  return side.value === 'yes' ? 'Gain at ' + wins.at(-1) + ' or higher' : 'Gain at ' + wins[0] + ' or lower';
});
const priceChanged = ref(false);
watch([price, qty, side, sell], ([total, n, choice, mode], [oldTotal, oldN, oldChoice, oldMode]) => {
  const revised = n !== oldN || choice !== oldChoice || mode !== oldMode;
  if (revised && props.market.trade) emit('revised');
  priceChanged.value = total !== oldTotal && !revised;
});
const reason = computed(() => {
  if (sell.value && !held.value[side.value]) return 'You no longer own shares on this side.';
  if (sell.value && qty.value > held.value[side.value]) return 'You own fewer shares than that.';
  if (!preview.value) return limit.value === 1 ? 'You can sell 1 share.' : 'Choose 1–' + limit.value + ' whole shares.';
  if (price.value > props.wallet.cash) return 'You need ' + credits(price.value - props.wallet.cash) + ' more.' + (qty.value > 1 ? ' Try fewer shares.' : '');
  return '';
});
function place() {
  if (!props.busy && !reason.value && !priceChanged.value)
    emit('order', { market: props.market, side: side.value, qty: qty.value, sell: sell.value, expected: price.value });
}
</script>

<style scoped>
.ticket-coin { width:2rem; }
.independent { text-align:center; }
.emblem {
  width:2.95rem; aspect-ratio:1; border-radius:50%; background-repeat:no-repeat;
  box-shadow:0 0 0 3px var(--banner),0 0 0 4px #d8b465;
}
.ticket {
  --gain:#86e1bc; --loss:#ffa498;
  display:grid; gap:1rem; font-variant-numeric:tabular-nums;
}
:global(html[data-theme="light"] .ticket) { --gain:#146540; --loss:#a43128; }
.ticket .gain { --tone:var(--gain); }
.ticket .loss { --tone:var(--loss); }
.ticket :is(strong,td):is(.gain,.loss) { color:var(--tone); }
.ticket small { line-height:1.35; font-weight:400; }
.modes, .sides, .pair { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); }
.modes { margin-top:-.6rem; }
.modes button { border:0; border-radius:0; background:transparent; color:var(--color-text-muted); border-bottom:3px solid transparent; }
.modes button[aria-pressed=true] { border-color:var(--accent-color); color:var(--field-label-color); }
.sides { gap:.68rem; }
.sides button {
  --tone:var(--field-label-color); color:var(--tone); font-size:1.05rem; min-height:2.95rem; border-radius:.42rem;
  background:color-mix(in srgb,var(--tone) 7%,var(--panel-bg-color));
  border-color:color-mix(in srgb,var(--tone) 48%,var(--panel-bg-color));
}
.sides button:last-child { --tone:color-mix(in srgb,#669ef5 56%,var(--panel-text-color)); }
.sides button[aria-pressed=true] { background:var(--tone); color:var(--panel-bg-color); border-color:var(--tone); }
.sides button:enabled:hover { border-color:var(--tone); }
.sides button[aria-pressed=true]:hover { background:var(--tone); }
.ticket .primary { width:100%; font-size:1.05rem; padding-inline:.35rem; min-height:3.1rem; text-wrap:balance; border-radius:.48rem; }
.ticket .sr-only { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
.quantity label { gap:0; font-size:1.06rem; font-weight:700; }
.quantity label small { display:block; }
.ticket .quantity .lab-actions {
  display:grid; grid-template-columns:2.8rem 4.4rem 2.8rem; gap:0; margin-top:0;
  border:1px solid var(--line); border-radius:.42rem; background:var(--lab-soft);
}
.ticket .quantity button {
  background:transparent; color:var(--field-label-color); width:100%; padding:0; border:none; border-radius:.38rem;
}
.ticket .quantity button:enabled:hover { background:var(--accent-color); color:#171713; }
.quantity button svg { stroke-width:3; }
.ticket .quantity input {
  width:100%; padding:.35rem .1rem; text-align:center; appearance:textfield; font-size:1.13rem; font-weight:700;
  border:0; border-inline:1px solid var(--line); border-radius:0;
}
.ticket input::-webkit-inner-spin-button { appearance:none; }
.preview { position:relative; border-top:1px solid var(--line); padding-top:1rem; }
.preview::before {
  position:absolute; content:""; left:50%; top:-.5px; width:.56rem; height:.56rem;
  background:var(--line); box-shadow:0 0 0 5px var(--panel-bg-color); transform:translate(-50%,-50%) rotate(45deg);
}
.ticket .total { font-size:1.13rem; font-weight:700; }
.total strong { font-size:1.34rem; }
.balance-change { color:var(--color-text-muted); font-size:.95rem; margin-top:.3rem; }
.balance-change span { display:flex; align-items:center; gap:.4rem; }
.balance-change svg { color:var(--field-label-color); }
.balance-change span:first-child svg { width:1.25rem; }
.balance-change b { color:var(--panel-text-color); }
.outcomes { margin-top:1.08rem; text-align:center; }
.outcomes h3 { font-size:1rem; margin:0 0 .65rem; line-height:1.35; }
.pair { gap:.68rem; }
.pair div {
  display:grid; align-content:start; justify-items:center; gap:.14rem; border-radius:.45rem; padding:.8rem .25rem;
  border:1px solid color-mix(in srgb,var(--tone,var(--line)) 40%,var(--panel-bg-color));
  background:color-mix(in srgb,var(--tone,var(--line)) 9%,var(--panel-bg-color));
}
.pair small:first-child { font-weight:600; color:var(--panel-text-color); font-size:.96rem; }
.pair strong { font-size:1.85rem; line-height:1.2; letter-spacing:-.02em; }
.sale .remaining { display:block; margin-top:.7rem; color:var(--panel-text-color); }
.ticket .hint { font-size:.9rem; margin-top:-.3rem; text-align:center; }
.payout { margin:-.55rem 0; }
.payout summary { display:flex; align-items:center; justify-content:space-between; gap:.3rem; font-size:.92rem; list-style:none; }
.payout summary span { font-weight:400; }
.payout summary b { color:var(--field-label-color); white-space:nowrap; }
.payout summary::-webkit-details-marker { display:none; }
.payout summary svg { stroke-width:2.6; }
.payout[open] summary svg { transform:rotate(90deg); }
.ticket:has(.payout[open]) .outcomes { display:none; }
.payout table { display:table; width:100%; font-size:.9rem; text-align:right; margin:0 0 .7rem; }
.payout tr { border:0; background:transparent; }
.payout :is(th,td) { border:0; border-bottom:var(--lab-rule); text-align:right; padding:.15rem .3rem; }
.payout th { color:var(--color-text-muted); }
.payout :is(th,td):first-child { text-align:left; }
.payout td:last-child { font-weight:700; }
@media (max-width:500px), (max-height:740px) {
  .ticket { gap:.85rem; }
  .emblem { width:2.3rem; }
  .ticket .sides button, .ticket .primary { font-size:1rem; padding-inline:.3rem; }
  .ticket .total { font-size:1.05rem; }
  .total strong { font-size:1.2rem; }
  .preview { padding-top:.82rem; }
  .outcomes { margin-top:.85rem; }
  .pair div { padding-block:.65rem; }
  .ticket .balance-change, .ticket small { font-size:.88rem; }
}
@media (max-width:370px), (max-height:680px) {
  .ticket { gap:.7rem; }
  .ticket .sides button, .ticket .primary { font-size:.92rem; }
  .ticket .quantity .lab-actions { grid-template-columns:2.75rem 3.4rem 2.75rem; }
  .ticket .balance-change, .ticket small, .pair small:first-child { font-size:.83rem; }
  .ticket .total strong { font-size:1.08rem; }
  .pair { gap:.45rem; }
  .pair strong { font-size:1.5rem; }
  .pair div { padding-block:.5rem; }
  .outcomes h3 { font-size:.93rem; margin-bottom:.5rem; }
}
@media (max-height:600px) {
  .ticket { gap:.55rem; }
  .ticket .sides button, .ticket .primary { min-height:44px; }
  .outcomes { margin-top:.6rem; }
  .preview { padding-top:.65rem; }
  .sale .remaining { margin-top:.45rem; }
}
</style>
