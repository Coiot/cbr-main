<template>
  <section class="explore-list">
    <div class="explore-filters">
      <input v-model.trim="query" type="search" aria-label="Filter civilizations" placeholder="Civilization or leader" />
      <select v-model="status" aria-label="Civilization status">
        <option>All</option><option>Alive</option><option>Eliminated</option>
      </select>
    </div>
    <div ref="table" class="timeline-replay-scroll" @mouseleave="t.hovered=null">
      <div class="civ-line map-sort">
        <button v-for="[key,label] in columns" :key="key" :title="key==='change'?'Territory change since previous episode':'Sort by '+label" @click="sort(key)">
          {{label}}<span v-if="column===key">{{ascending?'↑':'↓'}}</span>
        </button>
      </div>
      <button v-for="row in rows" :key="row.ownerId" class="civ-line map-row"
        @mouseenter="t.hovered=row.tiles?row.ownerId:null" @focus="t.hovered=row.tiles?row.ownerId:null" @blur="t.hovered=null" @click="t.inspectCiv(row.ownerId)">
        <span class="row-name"><MapDot :id="row.ownerId" />{{row.name}}{{row.observer?' (observer)':''}}</span>
        <span>{{row.cities}}</span><span>{{row.tiles.toLocaleString()}}</span>
        <span :class="deltaClass(row.change)">{{row.change==null?'—':signed(row.change)}}</span>
      </button>
      <p v-if="!rows.length" role="status">No matching civilizations.</p>
    </div>
    <small>{{count}} · {{t.previousEpisode?'Tile change since Ep. '+t.previousEpisode.episode:'No previous episode'}}</small>
  </section>
</template>
<script setup>
import {computed, inject, ref, onMounted} from 'vue';
import {normalizeText} from '../../nav/search/sceneSearch.mjs';
import {signed} from './exploreModel.mjs';
import MapDot from './MapDot.vue';
const t=inject('mapTimeline');
const status=ref('All'), query=ref(''), column=ref('cities'), ascending=ref(false), table=ref();
const columns=[['name','Civilization'],['cities','Cities'],['tiles','Tiles'],['change','Change']];
const deltaClass=n=>n>0?'gain':n<0?'loss':'';
const rows=computed(()=>t.summary.filter(r=>{
  const alive=r.cities>0 || r.tiles>0;
  return (status.value==='All'||(!r.observer && alive===(status.value==='Alive'))) &&
    normalizeText([r.name,r.leader].join(' ')).includes(normalizeText(query.value));
}).sort((a,b)=>(ascending.value?1:-1)*(column.value==='name'?a.name.localeCompare(b.name):a[column.value]-b[column.value])));
const count=computed(()=>{
  const observer=rows.value.some(r=>r.observer);
  const total=rows.value.length-Number(observer);
  if(!total && observer)return 'Observer';
  return total+' competitor'+(total===1?'':'s')+(observer?' + observer':'');
});
function sort(key){
  ascending.value=key===column.value?!ascending.value:key==='name';
  column.value=key;
  table.value.scrollTop=0;
}
onMounted(()=>{if(!t.mapVisit?.metric)table.value.scrollTop=t.mapVisit?.tableTop||0;});
</script>
