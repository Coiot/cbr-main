<template>
  <div class="counts">
    <div class="count labels" aria-hidden="true"><span>Place</span><span>Nominee</span><span>1st</span><span>2nd</span><span>3rd</span><span>Pts</span></div>
    <div v-for="item in rows" :key="item.candidate" class="count">
      <b>#{{ item.place }}</b><AwardName :nominee="item" :type="type" />
      <span><span class="hidden-label">First choices </span>{{ item.gold }}</span>
      <span><span class="hidden-label">Second choices </span>{{ item.silver }}</span>
      <span><span class="hidden-label">Third choices </span>{{ item.bronze }}</span>
      <b><span class="hidden-label">Points </span>{{ item.points }}</b>
    </div>
  </div>
</template>
<script setup>
import AwardName from './AwardName.vue';
defineProps({ rows: Array, type: String });
</script>
<style scoped>
.counts { container:counts / inline-size; }
.count { display:grid; grid-template-columns:3rem 1fr repeat(4, minmax(3.6rem, 8%)); align-items:center; gap:.35rem; font-variant-numeric:tabular-nums; padding:.65rem 0; text-align:right; border-top:var(--rule); }
.count > :first-child,.count > :nth-child(2) { text-align:left; }
.labels { color:var(--color-text-muted); font-size:.84rem; border:none; }
.count b:last-child { color:var(--field-label-color); }
.hidden-label { position:absolute; clip-path:inset(50%); width:1px; height:1px; overflow:hidden; }
@container counts (max-width:34rem) {
  .count { grid-template-columns:1.95rem repeat(4, minmax(0,1fr)); font-size:.9rem; }
  .count > :nth-child(2) { grid-column:2/-1; font-size:1rem; }
  .count > :nth-child(3) { grid-column:2; }
  .count > :nth-child(n+3) { text-align:center; }
  .labels > :nth-child(-n+2) { display:none; }
}
</style>
