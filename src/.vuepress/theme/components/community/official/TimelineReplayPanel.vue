<template>
  <section class="explore-panel">
    <MapInspector v-if="t.detail" />
    <MapComparison v-if="t.comparing" v-show="!t.detail" />
    <MapCivilizations v-show="show('Civilizations')" />
    <MapEvents v-if="visited.has('Events')" v-show="show('Events')" />
    <TimelineStatistics v-if="visited.has('Statistics')" v-show="show('Statistics')"
      :active="show('Statistics')" :initial-scroll="mapVisit?.tableTop" :release="release" :release-id="releaseId" :turn="frame.turn" :client="client" :preview="preview" />
  </section>
</template>
<script setup>
import {inject,reactive,watch} from 'vue';
import MapCivilizations from './MapCivilizations.vue';
import MapInspector from './MapInspector.vue';
import MapEvents from './MapEvents.vue';
import MapComparison from './MapComparison.vue';
import TimelineStatistics from './TimelineStatistics.vue';
defineProps({mapVisit:Object,release:Object,frame:Object,releaseId:String,client:Object,preview:Boolean});
const t=inject('mapTimeline');
const visited=reactive(new Set());
const show=tab=>!t.detail && !t.comparing && t.section===tab;
watch(()=>t.section,tab=>visited.add(tab),{immediate:true});
</script>
