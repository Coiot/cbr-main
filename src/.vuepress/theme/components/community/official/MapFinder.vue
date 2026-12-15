<template>
  <div ref="box" class="map-finder" @keydown.esc.stop="close" @focusout="leave">
    <ReaderIcon name="search" />
    <input ref="field" v-model="query" type="search" maxlength="100" role="combobox" aria-label="Search map"
      aria-keyshortcuts="/" aria-controls="map-matches" :aria-expanded="open" autocomplete="off" :aria-activedescendant="open && results.length?'map-match-'+active:undefined"
      placeholder="Search map…" @focus="open=true" @click="open=true" @input="open=true;active=0"
      @keydown.down.prevent="move(1)" @keydown.up.prevent="move(-1)" @keydown.enter.prevent="select(results[active])" />
    <div v-if="open" id="map-matches" role="listbox" class="map-popover">
      <p v-if="!query.trim()">Search for a civilization, leader, city, coordinates (x,y), episode or turn.</p>
      <p v-else-if="!results.length" role="status">No matches through turn {{t.turn}}. Try another name or a turn number.</p>
      <button v-for="(result,i) in results" :key="i" :id="'map-match-'+i" role="option" :aria-selected="active===i"
        tabindex="-1" @pointerdown.prevent @click="select(result)" @mouseover="active=i">
        <MapDot v-if="result.id>=0" :id="result.id" />
        <ReaderIcon v-else :name="result.type==='tile'?'map':result.type==='turn'?'clock':'book'" />
        <span>{{result.name}}<small>{{result.detail}}</small></span>
      </button>
    </div>
  </div>
  <button v-if="t.ranges.length>1" type="button" class="map-toolbar-control compare-toggle"
    :aria-pressed="t.comparing" aria-label="Compare episodes" title="Compare episodes"
    @click="t.comparing?t.closeComparison():t.openComparison()"><ReaderIcon name="chart" /><span>Compare</span></button>
</template>
<script setup>
import { ref, computed, inject, nextTick, onMounted, onBeforeUnmount } from 'vue';
import ReaderIcon from '../../albums/ReaderIcon.vue';
import MapDot from './MapDot.vue';
import { mapResults } from './exploreModel.mjs';
const t=inject('mapTimeline');
const field=ref(), box=ref(), query=ref(''), open=ref(false), active=ref(0);
const results=computed(()=>open.value && query.value.trim() ? mapResults(query.value,t.release,t.turn,t.ranges,t.records,t.displayEnd) : []);
function close(){open.value=false;active.value=0;}
function move(direction){
  open.value=true;
  const count=results.value.length;
  if(!count)return;
  active.value=(active.value+direction+count)%count;
  nextTick(()=>box.value?.querySelector('[aria-selected=true]')?.scrollIntoView({block:'nearest'}));
}
function select(result){
  if(!result)return;
  close();query.value='';field.value.blur();
  t.findResult(result);
}
function leave(e){if(e.relatedTarget && !box.value.contains(e.relatedTarget))close();}
function outside(e){if(!box.value?.contains(e.target))close();}
function searchKey(event){
  if(event.key!=='/' || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey ||
    event.target?.closest('input,select,textarea,[contenteditable],dialog,[role=dialog]'))return;
  if(!box.value?.closest('.community-tile-map') || document.querySelector('dialog[open]'))return;
  event.preventDefault();
  field.value.focus();
}
onMounted(()=>{
  document.addEventListener('pointerdown',outside);
  document.addEventListener('keydown',searchKey);
});
onBeforeUnmount(()=>{
  document.removeEventListener('pointerdown',outside);
  document.removeEventListener('keydown',searchKey);
});
</script>
