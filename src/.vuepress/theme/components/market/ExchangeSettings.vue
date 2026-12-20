<template>
  <ExchangeDialog variant="settings" kicker="Season 5 replay" :title="title" @dismiss="$emit('dismiss')">
    <template #mark><ExchangeGlyph name="settings" /></template>
    <div class="settings">
      <template v-if="!review">
        <section>
          <div class="line">
            <h3><ExchangeGlyph name="wallet" />{{ account ? 'My account' : 'Demo wallet' }}</h3>
            <b v-if="account">{{ account }}</b>
            <label v-else class="picker">
              <select v-model="demo" aria-label="Demo wallet" :disabled="busy" @change="notice = ''">
                <option value="reader">Reader</option><option value="supporter">Supporter</option>
              </select>
              <ReaderIcon name="right" :size="16" />
            </label>
          </div>
          <p v-if="!account">Switch instantly. Each wallet keeps its credits, shares and history.</p>
          <p v-else>This replay uses your wallet in this browser.</p>
        </section>
        <section v-if="open">
          <div class="line">
            <h3><ExchangeGlyph name="trade" />Simulated trading</h3>
            <button class="toggle" type="button" :disabled="busy" :aria-label="paused ? 'Resume simulation' : 'Pause simulation'"
              @click="commit(paused ? 'resume' : 'pause')">
              <ExchangeGlyph :name="paused ? 'play' : 'pause'" />{{ paused ? 'Resume' : 'Pause' }}
            </button>
          </div>
          <p v-if="paused">Paused for everyone in this browser. Resume to let traders place orders every {{ seconds }} seconds while Trading is visible.</p>
          <p v-else>Traders place orders every {{ seconds }} seconds while Trading is visible. Pause stops them for everyone in this browser.</p>
        </section>
        <div v-if="open || !account" class="tools">
          <button v-if="open" ref="roundButton" type="button" :disabled="busy" @click="show('round')">
            <ReaderIcon name="chart" :size="21" />
            <span>Simulate one round</span><ReaderIcon name="right" :size="16" />
          </button>
          <button v-if="!account" ref="monthButton" type="button" :disabled="busy" @click="show('month')">
            <ReaderIcon name="calendar" :size="21" />
            <span>Advance demo month<small>{{ month }} → {{ nextMonth }}</small></span><ReaderIcon name="right" :size="16" />
          </button>
        </div>
        <p class="saved" role="status"><ExchangeCheck />{{ notice || 'This replay is saved in this browser.' }}</p>
        <p v-if="error" role="alert">{{ error }}</p>
        <div class="confirm-actions"><button type="button" class="primary" @click="$emit('dismiss')">Done</button></div>
      </template>
      <template v-else>
        <div v-if="review === 'month'" class="effects">
          <div class="change"><span>{{ month }}</span><ReaderIcon name="next" /><span>{{ nextMonth }}</span></div>
          <p>This moves the demo calendar forward one month for both demo wallets. You can’t move it back.</p>
          <p v-if="hasSupporter">The Supporter wallet gets <b>{{ monthlyCredits }} extra credits</b>. The Reader balance stays the same.</p>
          <p v-else>The Reader balance stays the same. No Supporter wallet has been opened yet, so no bonus is added.</p>
          <p>The episode and your shares stay the same.</p>
        </div>
        <div v-else class="effects">
          <p>Simulated traders will place one batch of orders. Prices can change for everyone in this browser.</p>
          <p>Your credits and shares stay the same. Trading stays open and automatic orders {{ paused ? 'stay paused' : 'continue' }}.</p>
        </div>
        <p v-if="error" role="alert">{{ error }}</p>
        <div class="confirm-actions">
          <button ref="cancelButton" type="button" @click="show('')">Cancel</button>
          <button type="button" class="primary" :disabled="busy" @click="commit(review)">{{ review === 'month' ? 'Advance one month' : 'Run once' }}</button>
        </div>
      </template>
    </div>
  </ExchangeDialog>
</template>

<script setup>
import { computed, nextTick, ref } from 'vue';
import ExchangeDialog from './ExchangeDialog.vue';
import ExchangeCheck from './ExchangeCheck.vue';
import ExchangeGlyph from './ExchangeGlyph.vue';
import ReaderIcon from '../albums/ReaderIcon.vue';
import { monthlyCredits } from './exchange.mjs';

const props = defineProps({
  account:String, open:Boolean, paused:Boolean, seconds:Number, month:String, nextMonth:String,
  hasSupporter:Boolean, apply:Function, error:String,
});
const demo = defineModel('demo', { type:String, required:true });
defineEmits(['dismiss']);
const review = ref(''), busy = ref(false), notice = ref('');
const cancelButton = ref(null), roundButton = ref(null), monthButton = ref(null);
const title = computed(() => review.value === 'month' ? 'Advance one month?'
  : review.value === 'round' ? 'Simulate one round?' : 'Exchange settings');

async function show(action) {
  const previous = review.value;
  review.value = action;
  notice.value = '';
  await nextTick();
  const focus = action ? cancelButton : previous === 'month' ? monthButton : roundButton;
  focus.value?.focus();
}

async function commit(action) {
  if (busy.value) return;
  busy.value = true;
  notice.value = '';
  try {
    if (!await props.apply(action)) return;
  } finally {
    busy.value = false;
  }
  if (review.value) await show('');
  if (action === 'round') notice.value = 'One round of simulated trades completed.';
  if (action === 'month') notice.value = 'Demo calendar advanced to ' + props.month + '.';
}
</script>

<style scoped>
.settings h3, .line, .toggle, .settings .saved, .change { display:flex; align-items:center; gap:.65rem; }
.settings h3 { font-size:1.12rem; line-height:1.15; margin:0; }
.settings svg { flex:none; color:var(--field-label-color); }
.line { justify-content:space-between; }
.settings p { margin:.5rem 0 0; font-size:1rem; color:var(--color-text-muted); line-height:1.42; }
.settings section + section { border-top:var(--lab-rule); margin-top:1rem; padding-top:.85rem; }
.picker { position:relative; }
.picker svg { pointer-events:none; position:absolute; top:50%; right:.65rem; transform:translateY(-50%) rotate(90deg); stroke-width:3; }
.settings .picker select { appearance:none; cursor:pointer; min-width:8.5rem; padding-right:2rem; font-size:.97rem; }
.settings button.toggle {
  padding:.45rem .8rem; min-width:8.5rem; font-size:.97rem; background:var(--lab-soft); color:var(--field-label-color); border-color:var(--line);
}
.toggle svg { width:1.08rem; height:1.08rem; }
.tools { margin-top:1.05rem; border:1px solid var(--line); padding-inline:1rem; border-radius:.55rem; background:var(--paper); }
.tools button {
  display:grid; grid-template-columns:auto 1fr auto; align-items:center;
  width:100%; gap:.8rem; padding:.9rem 0; border-radius:0; text-align:left; border:none; background:transparent;
}
.tools button + button { border-top:var(--lab-rule); }
.tools button:enabled:hover { color:var(--field-label-color); background:transparent; border-color:var(--panel-border-color); }
.tools svg { stroke-width:2.4; }
.tools small { display:block; font-weight:400; margin-top:.15rem; }
.settings .saved { font-size:.94rem; margin-top:1rem; }
.settings [role=alert] { color:var(--field-label-color); }
.effects p { margin:0; }
.effects p + p, .effects .change + p { margin-top:1rem; }
.effects b { color:var(--panel-text-color); }
.change {
  justify-content:space-evenly; background:var(--paper); border:1px solid var(--line);
  border-radius:.55rem; padding:.9rem .5rem; font-size:1.18rem; font-weight:700;
}
@media (max-width:500px), (max-height:700px) {
  .settings h3 { font-size:1.04rem; gap:.45rem; }
  .settings p, .tools button { font-size:.95rem; }
  .settings .picker select, .settings button.toggle { min-width:7.35rem; font-size:.9rem; padding-left:.55rem; }
  .tools { padding-inline:.75rem; }
  .tools button { padding:.8rem 0; gap:.6rem; }
  .settings .saved { font-size:.88rem; }
}
@media (max-width:370px) {
  .settings h3 svg { display:none; }
  .settings .picker select, .settings button.toggle { min-width:6.65rem; }
  .settings .picker select { padding-right:1.55rem; }
  .settings h3 { font-size:.98rem; }
}
@media (max-height:600px) {
  .settings p { margin-top:.35rem; line-height:1.32; }
  .settings section + section { margin-top:.6rem; padding-top:.6rem; }
  .tools, .settings .saved { margin-top:.65rem; }
  .tools button { padding-block:.55rem; }
}
</style>
