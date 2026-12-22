<template>
  <details class="my-changes">
    <summary>
      <span>Since your Episode {{ episode - 1 }} draft</span>
      <span class="medals" aria-hidden="true">
        <i v-for="row in moves" :key="row.name" :title="row.name + ', ' + delta(row)">
          <FavoriteCivIcon :civ="row.name" />
          <b :class="trend(row)">{{ delta(row) }}</b>
        </i>
      </span>
      <ReaderIcon name="down" :size="16" />
    </summary>
    <div class="breakdown">
      <p>Arrows show how many places each pick moved in your rankings.</p>
      <ol>
        <li v-for="row in moves" :key="row.name">
          <span>{{ row.rank }}</span>
          <FavoriteCivIcon :civ="row.name" />
          <strong>{{ row.name }}</strong>
          <span>{{ row.before ? 'Was #' + row.before : '' }}</span>
          <b :class="trend(row)">{{ delta(row) }}</b>
        </li>
      </ol>
    </div>
  </details>
</template>

<script setup>
import FavoriteCivIcon from '../account/FavoriteCivIcon.vue';
import ReaderIcon from '../albums/ReaderIcon.vue';

defineProps({ moves:Array, episode:Number });
function trend({ change }) {
  return change == null ? 'new' : change > 0 ? 'up' : change < 0 ? 'down' : '';
}
function delta({ change }) {
  if (change == null) return 'New';
  return change ? (change > 0 ? '↑' : '↓') + Math.abs(change) : '–';
}
</script>

<style scoped>
.my-changes {
  margin:0 0 .85rem; background:var(--panel-bg-color);
  border:1px solid var(--rank-edge); border-radius:.7rem;
  --up:#8bdabe; --down:#ffb194;
}
:root[data-theme=light] .my-changes { --up:#14684a; --down:#9c3e22; }
.my-changes summary {
  display:flex; align-items:center; gap:.8rem; flex-wrap:wrap;
  padding:.55rem 1rem; min-height:52px; list-style:none;
}
summary::-webkit-details-marker { display:none; }
summary > span:first-child { flex:1 0 auto; }
summary svg { transition:transform .2s; }
[open] summary svg { transform:rotate(180deg); }
.medals, .medals i { display:flex; align-items:center; gap:.35rem; font-style:normal; }
.medals i { padding:0 .8rem; }
.medals i + i { border-left:var(--lab-rule); }
.my-changes b { color:var(--color-text-muted); font-variant-numeric:tabular-nums; }
.my-changes .new { color:var(--field-label-color); }
.my-changes .up { color:var(--up); }
.my-changes .down { color:var(--down); }
.breakdown { border-top:var(--lab-rule); padding:0 1rem .8rem; }
.breakdown p { text-align:center; font-size:.92rem; color:var(--color-text-muted); }
ol { display:grid; gap:.3rem; max-width:29rem; padding:0; margin:0 auto; }
li { display:grid; grid-template-columns:1.2rem auto 1fr auto 2.3rem; gap:.55rem; align-items:center; }
li b { text-align:end; }
li span { font-size:.92rem; color:var(--color-text-muted); }
@container lab (max-width:48rem) {
  .my-changes summary { padding:.6rem .85rem; gap:.4rem; font-size:.92rem; }
  .medals { order:3; flex:0 0 100%; justify-content:space-between; gap:0; }
  .medals i { padding:0; flex:1; justify-content:center; font-size:.84rem; }
  .medals :deep(.favorite-civ-icon) { width:1.35rem; }
}
@container lab (max-width:22rem) {
  .medals i { flex-direction:column; }
  li { gap:.35rem; font-size:.88rem; }
}
</style>
