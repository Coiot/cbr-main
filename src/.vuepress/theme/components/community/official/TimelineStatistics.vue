<template>
  <section class="explore-list timeline-statistics">
    <div class="explore-filters">
      <input type="search" aria-label="Find statistic" placeholder="Find statistic…" v-model="search" />
      <select v-model="t.metric" aria-label="Statistic" :disabled="!options.length">
        <optgroup v-for="group in groups" :key="group" :label="group">
          <option v-for="item in options.filter(m=>m.group===group)" :key="item.key" :value="item.key">{{item.label}}</option>
        </optgroup>
      </select>
    </div>
    <small v-if="!options.length" role="status">No matching statistics.</small>
    <small v-else>Turn {{turn}} · {{selected.label}}<template v-if="previous && numeric"> · Change since Ep. {{previous.episode}}</template></small>
    <p v-if="loading" role="status">Loading statistics…</p>
    <p v-else-if="error" role="status">{{error}} <button @click="load">Retry</button></p>
    <p v-else-if="!snapshot?.available">Historical statistics are unavailable for this release.</p>
    <p v-else-if="!rows.some(r=>r.value!=null)">No observations recorded for this statistic at T{{turn}}.</p>
    <div v-else ref="table" class="timeline-statistics-scroll">
      <div class="stat-line map-sort">
        <span>#</span><span>Civilization</span>
        <button aria-label="Reverse ranking" @click="reverse=!reverse">Value {{reverse?'↑':'↓'}}</button>
        <span v-if="numeric">Change</span>
      </div>
      <template v-for="row in rows" :key="row.ownerId">
        <button class="stat-line map-row" :aria-expanded="expanded===row.ownerId" @click="toggle(row.ownerId)">
          <small>{{row.rank}}</small>
          <span class="row-name"><MapDot :id="row.ownerId" />{{t.ownerName(row.ownerId)}}</span>
          <span>{{formatStatistic(row.value,t.metric)}}</span>
          <span v-if="numeric" :class="row.delta>0?'gain':row.delta<0?'loss':''">{{row.delta==null?'—':(row.delta>0?'+':'')+formatStatistic(row.delta,t.metric)}}</span>
          <i v-if="numeric && row.value!=null" :style="{width:100*Math.abs(row.value)/max+'%'}"></i>
        </button>
        <div v-if="expanded===row.ownerId" class="stat-detail">
          <MapTrend v-if="numeric && trend.filter(v=>v.value!=null).length>1" :label="selected.label" :values="trend" />
          <small v-else-if="numeric">{{pending?'Loading trend…':'No earlier observations'}}</small>
          <button class="map-back" @click="t.inspectCiv(row.ownerId)">View {{t.ownerName(row.ownerId)}} →</button>
        </div>
      </template>
    </div>
  </section>
</template>
<script setup>
import {computed,inject,ref,shallowRef,watch,nextTick,onBeforeUnmount} from 'vue';
import {mapStatisticsMetrics,statisticsRows,formatStatistic} from '../../../../../shared/mapStatistics.mjs';
import {readStatistics} from './statisticsSession.mjs';
import {roster} from './civilizationDisplay.mjs';
import MapDot from './MapDot.vue';
import MapTrend from './MapTrend.vue';
const props=defineProps({active:Boolean,initialScroll:Number,release:Object,releaseId:String,turn:Number,client:Object,preview:Boolean});
const t=inject('mapTimeline');
const table=ref(null),search=ref(''),reverse=ref(false),loading=ref(false),error=ref(''),pending=ref(false),expanded=ref(null);
const cache=shallowRef(new Map());
const selected=computed(()=>mapStatisticsMetrics.find(m=>m.key===t.metric));
const options=computed(()=>mapStatisticsMetrics.filter(m=>m.label.toLowerCase().includes(search.value.trim().toLowerCase())));
const groups=computed(()=>[...new Set(options.value.map(m=>m.group))]);
const numeric=computed(()=>t.metric!=='research');
const snapshot=computed(()=>cache.value.get(props.turn));
const previous=computed(()=>t.previousEpisode);
const metricRows=turn=>statisticsRows(cache.value.get(turn),props.release,turn,t.metric);
const rows=computed(()=>{
  const prior=new Map(metricRows(previous.value?.turn).map(r=>[r.ownerId,r.value]));
  const all=metricRows(props.turn).filter(r=>!roster[r.ownerId]?.observer).map((row,i)=>{
    const before=prior.get(row.ownerId);
    const delta=numeric.value && row.value!=null && before!=null?row.value-before:null;
    return {...row,delta,rank:row.value==null?'—':i+1};
  });
  return reverse.value?[...all.filter(r=>r.value!=null).reverse(),...all.filter(r=>r.value==null)]:all;
});
const max=computed(()=>Math.max(1,...rows.value.map(r=>Math.abs(r.value||0))));
const recent=computed(()=>t.ranges.filter(m=>m.turn<props.turn).slice(-5));
const trend=computed(()=>[...recent.value,{turn:props.turn,episode:t.bookmark?.episode}].map(m=>({
  name:m.episode!=null?'Ep. '+m.episode:'T'+m.turn,
  value:metricRows(m.turn).find(r=>r.ownerId===expanded.value)?.value,
})));
let timer,controller,initial=props.initialScroll;
async function fetchTurn(turn,signal){
  if(turn==null || turn>props.turn || turn>t.displayEnd || cache.value.has(turn))return;
  const data=await readStatistics(props.release,props.releaseId,turn,props.preview,props.client,signal);
  if(signal.aborted)return;
  const next=new Map(cache.value);
  next.set(turn,data);
  if(next.size>18)next.delete(next.keys().next().value);
  cache.value=next;
}
async function load(){
  controller?.abort();
  const {signal}=controller=new AbortController();
  error.value='';loading.value=!snapshot.value;
  try{await fetchTurn(props.turn,signal);}
  catch{if(!signal.aborted)error.value='Statistics could not be loaded.';}
  if(signal.aborted)return;
  loading.value=false;
  if(initial){await nextTick();if(table.value){table.value.scrollTop=initial;initial=0;}}
  if(!snapshot.value?.available)return;
  pending.value=true;
  const markers=expanded.value!=null && numeric.value ? [...recent.value].reverse() : [previous.value];
  for(const m of markers){
    if(signal.aborted)return;
    try{await fetchTurn(m?.turn,signal);}catch{ /* Unavailable observations remain gaps. */ }
  }
  if(!signal.aborted)pending.value=false;
}
function toggle(id){expanded.value=expanded.value===id?null:id;load();}
watch(options,list=>{if(list.length && !list.includes(selected.value))t.metric=list[0].key;});
watch(()=>t.metric,()=>{expanded.value=null;if(table.value)table.value.scrollTop=0;});
watch(()=>props.releaseId,()=>{cache.value=new Map();});
watch([()=>props.turn,()=>props.releaseId,()=>props.active,()=>t.playing,()=>t.displayEnd],()=>{
  clearTimeout(timer);controller?.abort();
  if(!props.active)return;
  loading.value=!snapshot.value;
  timer=setTimeout(load,120);
},{immediate:true});
onBeforeUnmount(()=>{clearTimeout(timer);controller?.abort();});
</script>
