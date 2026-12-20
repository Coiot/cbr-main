<template>
  <ExchangeDialog :title="trade ? 'How to trade' : 'How to play'" :variant="trade ? 'trade' : 'play'"
    :kicker="trade ? 'Play credits' : preview ? 'Draft preview' : 'Free predictions'" @dismiss="$emit('dismiss')">
    <template #mark>
      <ExchangeCoin v-if="trade" />
      <ExchangeGlyph v-else name="compass" />
    </template>
    <div class="guide">
      <template v-if="trade">
        <ol>
          <li>
            <h3>Preview a trade</h3>
            <p>Start with {{ startingCredits.toLocaleString('en') }} play credits. Pick a price and quantity to preview your gain or loss.</p>
          </li>
          <li>
            <h3>Sell early or hold</h3>
            <p>Sell in <b>My shares</b> or hold until you finish the episode. See your net result in <b>Payouts</b>.</p>
          </li>
        </ol>
        <figure>
          <figcaption>Example · One winning Yes share</figcaption>
          <dl>
            <div><dt>You pay</dt><dd>{{ exampleCost }}</dd></div>
            <div><dt>Payout</dt><dd>{{ shareValue }}</dd></div>
            <div><dt>Net gain</dt><dd class="profit">+{{ shareValue - exampleCost }}</dd></div>
          </dl>
        </figure>
        <div class="more">
          <details>
            <summary>What does each share pay?<ReaderIcon name="right" :size="16" /></summary>
            <p><b>Episode predictions</b> pay {{ shareValue }} credits for a correct answer and 0 for a miss. Stats use the final turn. Tied scores share a rank, and the observer is excluded.</p>
            <p><b>High rank</b> pays 100 for 1st, 90 for 2nd and 10 fewer per place down to 0 for 11th or lower. <b>Low rank</b> pays the reverse. Both pay 50 for 6th.</p>
          </details>
          <details>
            <summary>How do prices and sales work?<ReaderIcon name="right" :size="16" /></summary>
            <p>Each price covers one share. Buying raises the price on that side and selling lowers it. Changing the quantity updates your total.</p>
            <p>When you sell, the quantity starts at all your shares on that side, up to 100. You can sell fewer. The cost estimate uses your average purchase price, rounded to whole credits.</p>
            <p>Your net result is what you received from sales and payouts minus what you spent.</p>
          </details>
          <details>
            <summary>What’s in my wallet?<ReaderIcon name="right" :size="16" /></summary>
            <p><b>Wallet</b> shows the credits you can spend and your transaction history. <b>Balance if you sell all</b> estimates how many credits you’d have after selling every share at current prices.</p>
            <p>Supporters receive {{ supporterWelcome }} extra credits once, then {{ monthlyCredits }} each active month. Play credits have no cash value.</p>
          </details>
        </div>
      </template>
      <template v-else>
        <ol>
          <li>
            <h3>{{ locked ? 'Review the questions' : 'Choose Yes or No' }}</h3>
            <p>Read the linked scenes in <b>Markets</b>. Open <b>Resolution rules</b> to see what counts.</p>
          </li>
          <li v-if="preview">
            <h3>Reveal the results</h3>
            <p>Compare your picks with the deciding scenes. A Void result means the evidence didn’t settle the question.</p>
          </li>
          <li v-else-if="locked">
            <h3>Picks are locked</h3>
            <p>The deadline has passed. You can still review your picks in <b>Markets</b>.</p>
          </li>
          <li v-else>
            <h3>Change your pick</h3>
            <p>{{ deadline ? 'Switch answers as often as you like before the deadline.' : 'Pick by 11:59 PM UTC the day before release.' }}</p>
            <div v-if="deadline" class="deadline-note"><ReaderIcon name="clock" :size="17" />Pick by {{ deadline }} UTC</div>
          </li>
          <li v-if="preview">
            <h3>Try again</h3>
            <p>Choose <b>Reset preview</b> in Markets to start over. Picks stay in this tab and cost no credits.</p>
          </li>
          <li v-else>
            <h3>Check results</h3>
            <p>After release, see the deciding scenes. If the episode doesn’t settle a question, it’s <b>Void</b> and doesn’t count.</p>
          </li>
        </ol>
        <p v-if="!preview" class="note"><ExchangeCheck />Picks are free and saved for this browser.</p>
      </template>
      <button class="primary done" type="button" @click="$emit('dismiss')">Got it</button>
    </div>
  </ExchangeDialog>
</template>

<script setup>
import { computed } from 'vue';
import ReaderIcon from '../albums/ReaderIcon.vue';
import ExchangeDialog from './ExchangeDialog.vue';
import ExchangeGlyph from './ExchangeGlyph.vue';
import ExchangeCoin from './ExchangeCoin.vue';
import ExchangeCheck from './ExchangeCheck.vue';
import { startingCredits, shareValue, supporterWelcome, monthlyCredits } from './exchange.mjs';

const props = defineProps({ mode: { type:String, default:'play' }, deadline:String, locked:Boolean });
defineEmits(['dismiss']);
const trade = computed(() => props.mode === 'trade');
const preview = computed(() => props.mode === 'preview');
const exampleCost = 52;
</script>

<style scoped>
.guide { display:grid; gap:1.05rem; line-height:1.42; }
.guide ol { list-style:none; margin:0; padding:0; counter-reset:step; }
.guide li { position:relative; margin:0; padding:0 0 0 2.85rem; counter-increment:step; }
.guide li + li { margin-top:1.1rem; }
.guide li::before {
  content:counter(step); position:absolute; left:0; top:.06rem;
  display:grid; place-items:center; width:1.95rem; height:1.95rem;
  color:#171713; background:var(--accent-color); font-weight:800; font-size:1.05rem;
  clip-path:polygon(26% 0,74% 0,100% 26%,100% 74%,74% 100%,26% 100%,0 74%,0 26%);
}
.guide li:not(:last-child)::after {
  content:""; position:absolute; left:.96rem; top:2.4rem; bottom:-.7rem; border-left:1px solid var(--line);
}
.guide h3 { margin:0 0 .22rem; font-size:1.16rem; line-height:1.25; }
.guide p { margin:0; color:var(--color-text-muted); font-size:1rem; line-height:1.45; }
.guide p b { color:var(--panel-text-color); font-weight:600; }
.guide .note, .deadline-note { display:flex; align-items:center; gap:.55rem; }
.guide .note { font-size:.95rem; padding-top:.9rem; border-top:1px solid var(--line); color:var(--panel-text-color); }
.guide .note svg { color:var(--field-label-color); width:1.32rem; height:1.32rem; }
.deadline-note { font-size:.93rem; margin-top:.5rem; color:var(--field-label-color); font-weight:700; }
.deadline-note svg { flex:none; }
.guide figure { margin:0; padding:.8rem .4rem; border:1px solid var(--line); border-radius:.5rem; background:var(--paper); }
.guide figcaption { text-align:center; padding:0 .55rem; font-size:.93rem; font-weight:700; color:var(--field-label-color); }
.guide dl { display:grid; grid-template-columns:repeat(3,1fr); text-align:center; margin:.6rem 0 0; }
.guide dl div + div { border-left:1px solid var(--line); }
.guide dt { font-size:.88rem; color:var(--color-text-muted); }
.guide dd { margin:0; font-size:1.42rem; font-weight:700; line-height:1.2; }
.profit { color:var(--mint,#80d9b4); }
:global(html[data-theme="light"] .guide .profit) { color:#12613d; }
.guide summary { display:flex; justify-content:space-between; align-items:center; gap:.6rem; list-style:none; min-height:44px; }
.guide summary::-webkit-details-marker { display:none; }
.guide summary svg { flex:none; color:var(--field-label-color); stroke-width:3; }
.guide summary:hover { color:var(--field-label-color); }
.guide details[open] svg { transform:rotate(90deg); }
.guide details + details { border-top:var(--lab-rule); }
.guide details p { margin-bottom:.7rem; font-size:.95rem; }
.more { margin-block:-.55rem; }
.guide .done { width:100%; min-height:3rem; border-radius:.48rem; }
@media (max-width:500px), (max-height:700px) {
  .guide { gap:.9rem; }
  .guide li { padding-left:2.45rem; }
  .guide li::before { width:1.7rem; height:1.7rem; font-size:.98rem; }
  .guide li:not(:last-child)::after { left:.82rem; top:2.18rem; bottom:-.5rem; }
  .guide li + li { margin-top:.9rem; }
  .guide p, .guide summary { font-size:.95rem; }
  .guide h3 { font-size:1.08rem; }
  .guide figcaption { padding-inline:.2rem; font-size:.88rem; }
  .guide .note, .deadline-note { font-size:.89rem; }
}
@media (max-width:360px) {
  .deadline-note { font-size:.84rem; gap:.25rem; }
  .deadline-note svg { display:none; }
}
@media (max-height:710px) {
  .guide { gap:.75rem; }
  .guide li + li { margin-top:.65rem; }
  .guide li:not(:last-child)::after { bottom:-.25rem; }
  .guide p { line-height:1.36; }
  .guide figure { padding-block:.6rem; }
  .guide summary { padding-block:.55rem; }
  .more { margin-block:-.35rem; }
}
@media (max-height:600px) {
  .guide { gap:.45rem; }
  .guide li + li { margin-top:.5rem; }
  .guide li { padding-left:2rem; }
  .guide figure { padding-block:.4rem; }
  .guide dl { margin-top:.3rem; }
  .guide p, .guide summary { font-size:.9rem; line-height:1.28; }
  .guide h3 { font-size:1rem; margin-bottom:.1rem; }
  .guide .done { min-height:44px; }
  .guide dd { font-size:1.25rem; }
}
</style>
