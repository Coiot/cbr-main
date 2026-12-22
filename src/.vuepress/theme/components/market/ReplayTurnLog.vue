<template>
  <details class="turn-log">
    <summary>
      {{ kind === 'rivalry' ? 'Sample events' : 'Turn log' }}, {{ log.first }}–{{ log.last }}
      <ReaderIcon name="right" :size="16"/>
    </summary>
    <ul v-if="log.events.length">
      <li v-for="(entry,i) in log.events" :key="i">
        <a v-if="map" :href="'/community-tile-map/?turn=' + entry.turn" :aria-label="'View map at turn ' + entry.turn">
          T{{ entry.turn }} <ReaderIcon name="outside" :size="13"/>
        </a>
        <b v-else>T{{ entry.turn }}</b>
        <span>{{ entry.label }}</span>
      </li>
    </ul>
    <p v-else>No matching event was recorded.</p>
    <p v-if="kind === 'rivalry'">Up to three examples per side are shown. Each named location counts once per civilization across all fronts.</p>
    <p v-if="kind && map">The archived log has gaps. Only recorded events count.</p>
    <p v-else-if="!kind">The log has gaps. These records help check the scenes and don’t change the payout.</p>
  </details>
</template>
<script setup>
import ReaderIcon from '../albums/ReaderIcon.vue';
defineProps({ log:{type:Object,required:true}, map:Boolean, kind:String });
</script>
<style scoped>
.turn-log { width:100%; margin-top:.35rem; font-size:.94rem; }
summary { cursor:pointer; min-height:44px; font-weight:650; gap:.5rem; }
summary svg { color:var(--field-label-color); stroke-width:2.75; }
[open] summary svg { transform:rotate(90deg); }
ul { padding:0; margin:0; }
li { display:grid; margin-top:.35rem; grid-template-columns:4.2rem 1fr; align-items:baseline; gap:.35rem; line-height:1.4; }
a { display:inline-flex; align-items:center; gap:.15rem; color:var(--field-label-color); min-height:2.45rem; }
p { margin:.45rem 0; color:var(--color-text-muted); line-height:1.4; }
</style>
