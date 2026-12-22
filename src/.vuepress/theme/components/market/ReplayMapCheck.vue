<template>
  <section class="map-proof" aria-label="Rivalry map evidence">
    <div class="heading">
      <h3>Rivalry, {{ log.last - log.first + 1 }} turns checked</h3>
      <a :href="mapUrl(log.first - 1)">Opening map, T{{ log.first - 1 }} <ReaderIcon name="outside" :size="14"/></a>
      <a :href="mapUrl(log.last)">Closing map, T{{ log.last }} <ReaderIcon name="outside" :size="14"/></a>
    </div>
    <p>{{ note }} The map shows no additional sites taken by {{ rivals.join(' or ') }}. The recorded city counts agree with the map.</p>
    <ol v-if="log.events.length">
      <li v-for="(event,i) in log.events" :key="i">
        <a :href="mapUrl(event.turn)">T{{ event.turn }} <ReaderIcon name="outside" :size="13"/></a>
        {{ event.label }}
      </li>
    </ol>
  </section>
</template>
<script setup>
import ReaderIcon from '../albums/ReaderIcon.vue';
defineProps({ log:{type:Object,required:true}, note:String, rivals:{type:Array,required:true} });
const mapUrl = turn => '/community-tile-map/?turn=' + turn;
</script>
<style scoped>
.map-proof { margin-top:1.2rem; background:var(--lab-soft); border-radius:.65rem; padding:.7rem 1rem; }
.heading,ol,li,a { display:flex; align-items:center; }
.heading,ol { flex-wrap:wrap; column-gap:1.2rem; }
h3 { margin:.35rem auto .35rem 0; font-size:1.05rem; }
a { gap:.3rem; font-weight:650; min-height:2.5rem; color:var(--field-label-color); }
ol { list-style:none; margin:0; padding:0; }
li { gap:.5rem; }
p { margin:.25rem 0; color:var(--quiet); line-height:1.45; }
</style>
