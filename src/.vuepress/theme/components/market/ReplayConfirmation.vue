<template>
  <ExchangeDialog :variant="finish ? 'settle' : 'replay'" :kicker="finish ? 'Season 5 replay' : 'Replay complete'"
    :title="finish ? 'Finish Episode ' + end.episode + '?' : 'Replay Season 5?'" @dismiss="$emit('dismiss')">
    <template #mark><ExchangeGlyph :name="finish ? 'flag' : 'replay'" /></template>
    <div class="review">
      <template v-if="finish">
        <div class="summary" role="status">
          <ExchangeGlyph name="shares" />
          <div>
            <small>Your position</small>
            <strong v-if="shares">{{ count(shares, 'share') }} in {{ count(markets, 'market') }}</strong>
            <strong v-else-if="!picks">No open shares</strong>
            <strong v-if="picks">{{ count(picks, 'free pick') }}</strong>
          </div>
        </div>
        <div class="effect">
          <ExchangeGlyph name="horus" />
          <div>
            <h3>Picks and trades close</h3>
            <p>All Episode {{ end.episode }} replay picks and shares lock for this replay when you confirm.</p>
          </div>
        </div>
        <div class="effect">
          <ExchangeCoin />
          <div>
            <h3>Results and payouts</h3>
            <p>Check <b>Results</b> for your correct picks and any gains or losses. The Exchange settles shares in every wallet.</p>
          </div>
        </div>
        <p class="next"><ReaderIcon name="next" />{{ following ? 'Markets open for Episode ' + following.episode + '.' : 'This ends the Season 5 replay.' }}</p>
      </template>
      <template v-else>
        <div class="summary">
          <ExchangeGlyph name="replay" />
          <div><small>Restart at turn {{ frames[0].turn }}</small><strong>Episode {{ frames[1].episode }}</strong></div>
        </div>
        <div class="effect">
          <ExchangeGlyph name="trade" />
          <div>
            <h3>Markets start fresh</h3>
            <p>This clears replay picks, recent trades and results for this replay. Prices and simulated traders reset.</p>
          </div>
        </div>
        <div class="effect">
          <ExchangeGlyph name="wallet" />
          <div>
            <h3>You keep your credits</h3>
            <p>All players keep their balance and <b>Wallet</b> history. Live season picks stay unchanged.</p>
          </div>
        </div>
        <p class="next"><ExchangeCoin />You carry over {{ count(balance, 'credit') }}.</p>
      </template>
      <p class="warning"><ExchangeGlyph name="horus" />{{ finish ? 'You can’t undo this.' : 'You can’t return to this replay.' }}</p>
      <p v-if="error" role="alert">{{ error }}</p>
      <div class="confirm-actions">
        <button type="button" @click="$emit('dismiss')">Cancel</button>
        <button type="button" class="primary" :disabled="busy" @click="$emit('confirm')">{{ finish ? 'Reveal and pay out' : 'Start replay' }}</button>
      </div>
    </div>
  </ExchangeDialog>
</template>

<script setup>
import { computed } from 'vue';
import ExchangeDialog from './ExchangeDialog.vue';
import ExchangeCoin from './ExchangeCoin.vue';
import ExchangeGlyph from './ExchangeGlyph.vue';
import ReaderIcon from '../albums/ReaderIcon.vue';
import { frames } from './exchange.mjs';

const props = defineProps({
  finish:Boolean, round:Number, shares:Number, markets:Number, picks:Number,
  balance:Number, busy:Boolean, error:String,
});
defineEmits(['dismiss','confirm']);
const end = computed(() => frames[props.round + 1]);
const following = computed(() => frames[props.round + 2]);
const count = (value, unit) => value.toLocaleString('en') + ' ' + unit + (value === 1 ? '' : 's');
</script>

<style scoped>
.review { line-height:1.4; }
.review p, .review h3 { margin:0; }
.review h3 { font-size:1.12rem; margin-bottom:.2rem; }
.review p { line-height:1.42; font-size:1rem; color:var(--color-text-muted); }
.review b, .review strong { color:var(--panel-text-color); }
.summary, .effect, .review .next, .review .warning { display:flex; align-items:center; gap:.85rem; }
.summary {
  padding:.85rem 1rem; border:1px solid var(--line); background:var(--paper); border-radius:.55rem;
}
.summary svg { width:2.2rem; height:2.2rem; }
.summary small { display:block; color:var(--field-label-color); font-weight:700; }
.summary strong { display:block; font-size:1.38rem; line-height:1.25; }
.review svg { flex:none; color:var(--field-label-color); }
.effect { margin-top:1.15rem; align-items:flex-start; }
.effect svg { width:1.55rem; height:1.55rem; }
.effect .spoiler-badge { --spoiler-size:1.35rem; margin:.1rem; }
.review .next { margin-top:1rem; padding-top:.85rem; border-top:var(--lab-rule); font-weight:650; color:var(--panel-text-color); }
.next svg { width:1.55rem; height:1.4rem; stroke-width:2.6; }
.review .warning { margin-top:.4rem; font-size:.96rem; color:var(--field-label-color); }
.warning .spoiler-badge { --spoiler-size:1.1rem; margin-inline:.225rem; }
.review [role=alert] { margin-top:.65rem; color:var(--field-label-color); }
@media (max-width:500px), (max-height:700px) {
  .effect, .review .next, .review .warning { gap:.6rem; }
  .effect { margin-top:.88rem; }
  .review h3 { font-size:1.05rem; }
  .review p { font-size:.94rem; }
  .summary { padding:.7rem .8rem; }
  .summary strong { font-size:1.24rem; }
  .review .next { margin-top:.8rem; padding-top:.7rem; }
}
@media (max-width:360px) {
  .summary { padding:.6rem; gap:.6rem; }
  .summary svg { width:1.75rem; height:1.75rem; }
  .summary strong { font-size:1.1rem; }
  .review p { line-height:1.32; }
  .effect { margin-top:.7rem; }
  .review .next { padding-top:.55rem; margin-top:.6rem; }
}
</style>
