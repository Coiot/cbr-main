<template>
  <div class="account">
    <template v-if="view === 'My shares'">
      <div v-if="positions.length">
        <div class="section-head">
          <h2>Shares you own</h2>
          <small>Check the price and quantity before selling.</small>
        </div>
        <div class="holdings">
          <article v-for="m in positions" :key="m.id" class="position">
            <div class="identity">
              <span class="emblem" aria-hidden="true" :style="emblem(m)"></span>
              <div><h3>{{ m.title }}</h3><small>Episode {{ frames[m.round].episode }}, {{ m.reading(frames[m.round]) }}</small></div>
            </div>
            <div class="orders">
              <div class="order" v-for="order in offers(m)" :key="order.side">
                <div>
                  <strong :class="order.side">{{ order.held }} {{ sideName(m,order.side) }} {{ order.held === 1 ? 'share' : 'shares' }}</strong>
                  <small>{{ order.potential }}</small>
                </div>
                <button aria-haspopup="dialog" @click="$emit('sell', m, order.side)" :aria-label="'Sell ' + sideName(m,order.side) + ' on ' + m.label + ', ' + Math.min(order.held,100) + ' for ' + order.price + ' credits'">
                  {{ order.held > 100 ? 'Sell 100' : 'Sell' }} for {{ order.price }} <ReaderIcon name="next" :size="16" />
                </button>
              </div>
            </div>
          </article>
        </div>
      </div>
      <ExchangeEmpty v-else-if="next" icon="shares" title="No open shares" action="Browse shares" @action="$emit('go','Markets')">
        Buy shares for Episode {{ next.episode }} to track their value here.
      </ExchangeEmpty>
      <ExchangeEmpty v-else icon="flag" title="All shares settled" action="View payouts" @action="$emit('go','Results')" />
    </template>

    <template v-else-if="view === 'Results'">
      <ExchangeEmpty v-if="!state.round" icon="payouts" :title="'Finish Episode ' + next.episode + ' to see results'"
        :action="positions.length ? 'Review shares' : 'Browse markets'" @action="$emit('go',positions.length ? 'My shares' : 'Markets')">
        Check your free picks and any trades here. Trading results include sales and payouts minus what you spent.
      </ExchangeEmpty>
      <template v-else>
        <div class="section-head">
          <h2>{{ 'Episode ' + frame.episode + ' results' }}</h2>
          <label v-if="state.round > 1" class="picker">
            <select v-model.number="round" aria-label="Choose an episode">
              <option v-for="r in state.round" :key="r" :value="state.round-r">Episode {{ frames[state.round-r+1].episode }}</option>
            </select>
            <ReaderIcon name="right" :size="16" />
          </label>
        </div>
        <section v-if="picks.length" class="pick-results supporter-panel" aria-label="Free pick results">
          <div class="pick-total">
            <h3>Free picks</h3>
            <strong>{{ picks.filter(p => p.correct).length }} of {{ picks.length }} correct</strong>
          </div>
          <ul>
            <li v-for="item in picksWithoutTrade" :key="item.market.id">
              <div>
                <b>{{ item.market.title }}</b>
                <small>{{ item.market.reading(frame) }}</small>
              </div>
              <span>Your pick, {{ item.pick }}</span>
              <b :class="item.correct ? 'gain' : 'loss'">{{ item.correct ? 'Correct' : 'Missed' }}, {{ item.outcome }}</b>
            </li>
          </ul>
        </section>
        <template v-if="impact.rows.length">
          <div class="impact supporter-panel" role="status" :class="{ profit: impact.net > 0, deficit: impact.net < 0 }">
            <div class="headline">
              <ExchangeGlyph class="direction" :name="impact.net ? 'rise' : 'level'" />
              <small>{{ impact.net > 0 ? 'You gained' : impact.net < 0 ? 'You lost' : 'You broke even' }}</small>
              <strong :class="tone(impact.net)">{{ fmt(Math.abs(impact.net)) }} {{ Math.abs(impact.net) === 1 ? 'credit' : 'credits' }}</strong>
              <small v-if="impact.balance" class="path">Balance {{ fmt(impact.balance.before) }} <span class="sr-only">to</span><ReaderIcon name="next" :size="15" /> {{ fmt(impact.balance.after) }}</small>
              <small v-else>Trading only. Bonuses are in your wallet.</small>
            </div>
            <dl class="math">
              <div><dt>Spent</dt><dd>{{ signed(impact.purchase) }}</dd></div>
              <div v-if="hasSales"><dt>Sales</dt><dd>{{ signed(impact.sale) }}</dd></div>
              <div><dt>Payouts</dt><dd>{{ signed(impact.payout) }}</dd></div>
            </dl>
          </div>
          <div class="sheet supporter-panel" :key="round">
            <details v-for="row in impact.rows" :key="row.market.id" class="line">
              <summary class="market-outcome">
                <span class="emblem" aria-hidden="true" :style="emblem(row.market)"></span>
                <span class="description">
                  <strong>{{ row.market.title }}</strong>
                  <small>{{ result(row.market) }}</small>
                  <small v-if="tradedPicks.has(row.market.id)" :class="tradedPicks.get(row.market.id).correct ? 'gain' : 'loss'">
                    Free pick, {{ tradedPicks.get(row.market.id).pick }}, {{ tradedPicks.get(row.market.id).correct ? 'Correct' : 'Missed' }}
                  </small>
                </span>
                <span class="held">
                  <span v-for="side in sides.filter(s => row[s])" :key="side" :class="side">{{ row[side] }} {{ sideName(row.market,side) }}</span>
                  <span v-if="!row.yes && !row.no">Sold early</span>
                  <small v-else>{{ fmt(row.payout) }} paid out</small>
                </span>
                <b class="amount" :class="tone(row.net)">{{ signed(row.net) }}<small>net</small></b>
                <ReaderIcon name="right" class="chevron" :size="16" />
              </summary>
              <ul class="receipt">
                <li v-for="(e,i) in row.entries.slice().reverse()" :key="i">
                  <span>{{ e.kind === 'payout' ? payoutText(row) : action(e) }}</span><b>{{ signed(e.amount) }}</b>
                </li>
              </ul>
            </details>
          </div>
        </template>
        <ExchangeEmpty v-else-if="!picks.length" icon="payouts" :title="'No picks or trades in Episode ' + frame.episode">
          Open <b>All market results</b> below to see how each market finished.
        </ExchangeEmpty>
        <details class="all-results" :key="'all'+round">
          <summary>All market results <ReaderIcon class="chevron" name="right" :size="16" /></summary>
          <ul class="sheet supporter-panel">
            <li v-for="m in reviewed" :key="m.id">
              <div><strong>{{ m.title }}</strong><small>{{ m.reading(frame) }}</small></div>
              <div v-if="m.stock" class="rank-result">
                <b v-for="side in sides" :key="side" :class="side">{{ sideName(m,side) }}, {{ rankPayout(frame.officialRanks[m.civs[0]],side) }}</b>
                <small>Credits per share</small>
              </div>
              <b v-else :class="m.wins(frame) ? 'yes' : 'no'">{{ m.wins(frame) ? 'Yes' : 'No' }}</b>
            </li>
          </ul>
        </details>
      </template>
    </template>

    <template v-else>
      <div class="sheet supporter-panel ledger">
        <div class="ledger-head"><h2><ExchangeCoin />Credit history</h2><span>Change</span></div>
        <template v-for="group in history.slice(0,limit)" :key="group.key">
          <details v-if="group.entries" class="line">
            <summary>
              <span class="symbol"><ExchangeGlyph name="trade" /></span>
              <span class="description">
                <strong>{{ group.label }} <span v-if="group.replay !== (state.replay ?? 0)" class="earlier">(earlier replay)</span></strong>
                <small v-if="open(group)">{{ group.net < 0 ? 'Net spending so far' : 'Credit change so far' }}</small>
                <small v-else class="path">Balance {{ fmt(group.before) }} <span class="sr-only">to</span><ReaderIcon name="next" :size="15" /> {{ fmt(group.after) }}</small>
              </span>
              <b class="amount" :class="open(group) ? '' : tone(group.net)">{{ signed(group.net) }}</b>
              <ReaderIcon name="right" class="chevron" :size="16" />
            </summary>
            <ul class="receipt">
              <li v-for="(entry,i) in group.entries" :key="i">
                <span>{{ entry.market.label }}<small>{{ action(entry) }}</small></span>
                <b>{{ signed(entry.amount) }}</b>
              </li>
            </ul>
          </details>
          <div v-else class="line allowance">
            <span class="symbol"><ReaderIcon :name="group.label === 'Starting allowance' ? 'flag' : 'star'" :size="19" /></span>
            <strong>{{ group.label }}</strong>
            <b class="amount" :class="tone(group.net)">{{ signed(group.net) }}</b>
          </div>
        </template>
      </div>
      <button v-if="limit < history.length" class="more" @click="limit += 6">Show earlier activity <ReaderIcon name="down" :size="16" /></button>
    </template>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import ReaderIcon from '../albums/ReaderIcon.vue';
import ExchangeGlyph from './ExchangeGlyph.vue';
import ExchangeCoin from './ExchangeCoin.vue';
import ExchangeEmpty from './ExchangeEmpty.vue';
import { rosterEmblem } from '../voting/rosterEmblem.js';
import { frames, markets, emblems, quote, sideName, rankPayout, shareValue, redemption } from './exchange.mjs';
import { replayResults } from './replayPicks.mjs';
import { episodeImpact, walletHistory } from './tradingHistory.mjs';

const props = defineProps({ state: Object, wallet: Object, view: String, positions: Array, account: String });
defineEmits(['go', 'sell']);
const sides = ['yes', 'no'];
const limit = ref(6);
const round = ref(Math.max(0, props.state.round - 1));
const next = computed(() => frames[props.state.round + 1]);
const frame = computed(() => frames[round.value + 1]);
const picks = computed(() => replayResults(props.state,props.account,round.value));
const reviewed = computed(() => markets(round.value).sort((a,b) => Number(!!b.stock) - Number(!!a.stock)));
const history = computed(() => walletHistory(props.state, props.wallet));
const impact = computed(() => episodeImpact(history.value, props.state.replay ?? 0, round.value));
const tradedPicks = computed(() => {
  const ids = new Set(impact.value.rows.map(row => row.market.id));
  return new Map(picks.value.filter(row => ids.has(row.market.id)).map(row => [row.market.id,row]));
});
const picksWithoutTrade = computed(() => picks.value.filter(row => !tradedPicks.value.has(row.market.id)));
const hasSales = computed(() => impact.value.rows.some(row => row.entries.some(e => e.kind === 'sale')));
const fmt = n => n.toLocaleString('en');
const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(Math.abs(n));
const tone = n => n > 0 ? 'gain' : n < 0 ? 'loss' : '';
const emblem = m => rosterEmblem(...emblems[m.civs[0]]);
const open = group => group.round === props.state.round && group.replay === (props.state.replay ?? 0);

function offers(m) {
  const held = props.wallet.positions[m.id];
  return sides.filter(side => held[side]).map(side => {
    const qty = held[side];
    const target = m.stock ? (side === 'yes' ? '1st' : '11th or lower') : sideName(m,side);
    return { side, held: qty, price: fmt(-quote(props.state,m,side,Math.min(qty,100),true)),
      potential: (m.stock ? 'Up to ' : 'Pays ') + fmt(qty * shareValue) + (m.stock ? ' for ' : ' if ') + target };
  });
}

function result(m) {
  return (m.stock ? '' : 'Result ' + (m.wins(frame.value) ? 'Yes' : 'No') + ', ') + m.reading(frame.value);
}

function payoutText(row) {
  const value = redemption(row.market,frame.value);
  return sides.filter(side => row[side]).map(side =>
    row[side] + ' ' + sideName(row.market,side) + ' × ' + (side === 'yes' ? value : shareValue - value)
  ).join(' + ') + ' per share';
}

function action(entry) {
  if (entry.kind === 'payout') return 'Payout';
  return (entry.kind === 'sale' ? 'Sold ' : 'Bought ') + entry.qty + ' ' + sideName(entry.market, entry.side);
}

</script>

<style scoped>
.account {
  --positive:#80d9b4; --negative:#ffa498;
  --ice:color-mix(in srgb,#669ef5 56%,var(--panel-text-color));
  --muted:var(--color-text-muted);
  font-variant-numeric:tabular-nums;
}
:global(html[data-theme="light"] .account) { --positive:#12613d; --negative:#a53429; }
.account .gain { color:var(--positive); }
.account .loss { color:var(--negative); }
.account .yes { color:var(--field-label-color); }
.account .no { color:var(--ice); }
.account :is(h2,h3,ul,dl,dd) { margin:0; }
.account h2 { font-size:1.32rem; }
.account h3, .description strong { font-size:1.08rem; line-height:1.25; }
.account small { display:block; line-height:1.35; }
.account ul { list-style:none; }
.section-head, .order, .identity, .impact, .math, .all-results li, .receipt li {
  display:flex; align-items:center; gap:.85rem; justify-content:space-between;
}
.section-head { margin-bottom:.85rem; flex-wrap:wrap; gap:.45rem 1rem; }
.picker { position:relative; }
.picker svg { position:absolute; right:.7rem; top:50%; transform:translateY(-50%) rotate(90deg); color:var(--field-label-color); pointer-events:none; stroke-width:3; }
.section-head select { width:auto; font-size:.94rem; padding-right:2rem; appearance:none; cursor:pointer; }
.account .sheet { padding:0 var(--lab-space); border-radius:var(--edge-radius); }
.sheet > * + *, .receipt li + li { border-top:var(--lab-rule); }
.all-results li { padding:1rem 0; }
.holdings { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:1rem; }
.position {
  display:flex; flex-direction:column; align-items:stretch; gap:1rem;
  border:1px solid var(--brass); border-radius:var(--edge-radius);
  background:var(--paper); padding:1.35rem 1.5rem 1.1rem;
}
.identity { justify-content:start; gap:1rem; }
.identity small, .description small, .order small { margin-top:.22rem; }
.emblem, .symbol { display:grid; place-items:center; flex:none; width:2.55rem; aspect-ratio:1; background-repeat:no-repeat; }
.emblem { border-radius:50%; box-shadow:0 0 0 2px var(--panel-bg-color),0 0 0 3px var(--brass); }
.orders { margin-top:auto; position:relative; padding-top:.9rem; border-top:1px solid var(--etch); }
.orders::before {
  content:""; position:absolute; top:0; left:50%; width:.48rem; height:.48rem;
  transform:translate(-50%,-55%) rotate(45deg); background:var(--brass); box-shadow:0 0 0 .28rem var(--paper);
}
.order + .order { margin-top:.55rem; padding-top:.55rem; border-top:var(--lab-rule); }
.order strong { font-size:1.09rem; }
.order button {
  min-width:8rem; border-radius:.4rem; color:var(--field-label-color); background:var(--lab-soft);
  border-color:var(--brass); font-variant-numeric:tabular-nums;
}
.order button:enabled:hover { background:var(--accent-color); color:#171713; }
.order button svg { stroke-width:2.6; }
.account .pick-results { padding-block:0; margin-bottom:1rem; }
.pick-total { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:.5rem; padding-block:.9rem; }
.pick-total strong { color:var(--field-label-color); }
.pick-results ul { padding:0; }
.pick-results li { display:grid; grid-template-columns:minmax(0,1fr) 8rem 8rem; align-items:center; gap:.65rem; padding-block:.85rem; border-top:var(--lab-rule); }
.pick-results li b:last-child { text-align:right; }
.pick-results li span,.pick-results li small { color:var(--muted); }
@container lab (max-width:40rem) {
  .pick-results li { grid-template-columns:1fr auto; gap:.4rem; }
  .pick-results li div { grid-column:1/-1; }
  .pick-results li span,.pick-results li b:last-child { font-size:.9rem; }
}
.account .impact {
  --result:var(--field-label-color);
  margin-bottom:.95rem; padding:0; gap:0; align-items:stretch;
  border-color:color-mix(in srgb,var(--result) 44%,var(--panel-bg-color)); border-radius:var(--edge-radius);
}
.impact.profit { --result:var(--positive); }
.impact.deficit { --result:var(--negative); }
.headline {
  display:grid; grid-template-columns:auto 1fr; align-items:center; column-gap:1.05rem;
  padding:1.2rem clamp(1rem,2.6cqi,2rem); flex:1;
  background:color-mix(in srgb,var(--result) 10%,var(--panel-bg-color));
  border-radius:var(--edge-radius) 0 0 var(--edge-radius);
  border-right:1px solid color-mix(in srgb,var(--result) 37%,transparent);
}
.direction { grid-row:span 3; color:var(--result); width:clamp(2.4rem,5cqi,3.6rem); height:auto; }
.deficit .direction { transform:rotate(180deg); }
.headline > small:first-of-type { font-size:.8rem; font-weight:700; text-transform:uppercase; letter-spacing:.1em; }
.headline strong { font-size:clamp(1.7rem,4cqi,2.25rem); line-height:1.2; letter-spacing:-.02em; }
.math { gap:0; padding:1rem .65rem; }
@container lab (min-width:55rem) {
  .math { min-width:45%; justify-content:space-evenly; }
  .math div { flex:1; text-align:center; }
}
.math div { padding:0 clamp(1rem,3cqi,2.5rem); line-height:1.45; }
.math div + div { border-inline-start:var(--lab-rule); }
.math dt { color:var(--muted); font-size:.93rem; }
.math dd { font-size:1.32rem; font-weight:700; }
.line summary, .line.allowance {
  display:grid; grid-template-columns:auto 1fr auto 1rem; gap:.9rem; align-items:center;
  padding:1rem 0; line-height:1.35; cursor:pointer;
}
.line.allowance { cursor:default; }
.account .path { display:flex; flex-wrap:wrap; align-items:center; gap:.3rem; }
.account .sr-only { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
.headline .path { margin-top:.2rem; }
.line .market-outcome { grid-template-columns:auto 1fr 11rem 4.6rem 1rem; }
.held { display:flex; gap:.1rem .55rem; flex-wrap:wrap; }
.held small { width:100%; font-weight:400; }
.account summary { list-style:none; }
.account summary::-webkit-details-marker { display:none; }
.account summary:hover .description strong, .account summary:hover .chevron { color:var(--field-label-color); }
.description small, .amount small { font-weight:400; }
.amount { font-size:1.22rem; text-align:right; white-space:nowrap; }
.amount small { font-size:.82rem; }
.chevron { color:var(--muted); stroke-width:2.75; }
details[open] > summary .chevron { transform:rotate(90deg); }
.account .ledger { border-color:var(--brass); }
.ledger-head {
  display:flex; align-items:center; justify-content:space-between; gap:.35rem;
  margin-inline:calc(-1 * var(--lab-space)); padding:.9rem var(--lab-space);
  color:#fff6e6; background:#352c22; border-radius:var(--edge-radius) var(--edge-radius) 0 0;
  border-bottom:1px solid #b38c49;
}
.ledger-head h2 { display:flex; align-items:center; gap:.78rem; font-size:1.22rem; }
.ledger-head svg { color:#ffd07a; width:2.25rem; height:1.8rem; }
.ledger-head span { margin-right:1.9rem; color:#ffda91; font-size:.93rem; }
.ledger-head + .line { border-top:0; }
.symbol {
  width:2.25rem; color:var(--field-label-color); position:relative; isolation:isolate;
}
.symbol::before, .symbol::after {
  content:""; position:absolute; z-index:-1; inset:0; background:var(--brass);
  clip-path:polygon(26% 0,74% 0,100% 26%,100% 74%,74% 100%,26% 100%,0 74%,0 26%);
}
.symbol::after { inset:1.5px; background:var(--paper); }
.symbol svg { width:1.12rem; height:1.12rem; }
.allowance .symbol { color:var(--muted); }
.allowance .symbol::before { background:var(--muted); }
.allowance .symbol::after { background:var(--panel-bg-color); }
.earlier { color:var(--muted); font-size:.93rem; }
.account .receipt { margin:0 1.9rem .95rem 3.4rem; padding:0 .9rem; background:var(--panel-bg-elevated-color); border-radius:.35rem; border-left:2px solid var(--brass); }
.receipt li { padding:.58rem 0; font-size:.95rem; }
.receipt b { white-space:nowrap; }
.all-results { margin-top:1rem; }
.all-results summary { display:flex; gap:.45rem; align-items:center; color:var(--field-label-color); width:fit-content; }
.rank-result { text-align:right; }
.rank-result b + b { margin-left:1rem; }
.account .more { margin:1rem auto; display:flex; color:var(--field-label-color); }
@container lab (max-width:47rem) {
  .line .market-outcome { grid-template-columns:auto 1fr auto 1rem; row-gap:.3rem; }
  .held { grid-area:2/2/auto/-1; font-size:.9rem; align-items:baseline; }
  .held small { width:auto; }
  .all-results li { flex-direction:column; align-items:stretch; gap:.75rem; }
  .holdings { grid-template-columns:1fr; gap:.85rem; }
  .position { padding:1.1rem 1.15rem .95rem; gap:.85rem; }
  .orders { padding-top:.75rem; }
  .line summary, .line.allowance { gap:.75rem; }
  .ledger-head span { margin-right:1.75rem; }
  .rank-result { text-align:left; }
  .account h3, .description strong { font-size:1rem; }
  .emblem, .symbol { width:2.1rem; }
  .account .receipt { margin-inline:0; }
  .amount { font-size:1.1rem; }
}
@container lab (max-width:40rem) {
  .account .impact { flex-direction:column; }
  .headline {
    padding:.95rem var(--lab-space); border-radius:var(--edge-radius) var(--edge-radius) 0 0;
    border-right:0; border-bottom:1px solid color-mix(in srgb,var(--result) 37%,transparent);
  }
  .direction { width:2.6rem; }
  .math { padding:.75rem 0; }
  .math div { text-align:center; flex:1; padding:0 .5rem; }
  .math dd { font-size:1.14rem; }
  .section-head small { width:100%; }
}
@container lab (max-width:34rem) {
  .account h2 { font-size:1.18rem; }
  .ledger-head span { font-size:.86rem; }
  .ledger-head h2 { gap:.6rem; }
  .order strong { font-size:1rem; }
  .ledger-head { padding-block:.7rem; }
  .account .section-head select { font-size:.87rem; padding-left:.45rem; }
  .line summary, .line.allowance { padding-block:.85rem; }
  .account small { font-size:.87rem; }
  .description small { margin-top:.12rem; }
  .line summary .emblem { align-self:start; margin-top:.15rem; }
  .order button { min-width:6.4rem; padding-inline:.55rem; }
}
@container lab (max-width:21rem) {
  .line summary, .line.allowance, .line .market-outcome { grid-template-columns:1fr auto 1rem; gap:.45rem; }
  .held { grid-column:1/-1; }
  .line .emblem, .line .symbol { display:none; }
  .math div { padding:0 .45rem; }
  .order { gap:.4rem; }
  .order button svg { display:none; }
  .order button { flex:none; }
  .ledger-head span { margin-right:0; }
  .ledger-head svg { display:none; }
  .position { padding-inline:.95rem; }
  .position .emblem { width:1.9rem; }
}
</style>
