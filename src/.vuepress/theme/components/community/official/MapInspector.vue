<template>
  <section class="map-inspector">
    <button class="map-back" @click="t.changeTab(t.section,false)"><ReaderIcon name="back" :size="16" />{{t.section}}</button>
    <template v-if="row">
      <h2><MapDot :id="row.ownerId" />{{row.name}}</h2>
      <p>{{row.observer?'Observer':row.leader}}<template v-if="!row.observer && !row.cities && !row.tiles"> · Eliminated</template></p>
      <dl class="inspect-numbers">
        <div><dt>Cities</dt><dd>{{row.cities}}</dd></div>
        <div><dt>Tiles</dt><dd>{{row.tiles.toLocaleString()}}</dd></div>
        <div><dt>Land rank</dt><dd>{{row.tiles && !row.observer?'#'+rank:'—'}}</dd></div>
      </dl>
      <p v-if="row.change!=null">{{signed(row.change)}} tiles since Episode {{t.previousEpisode.episode}}</p>
      <MapTrend label="Territory" :values="trend" />
      <div class="inspect-actions">
        <button v-if="capital || original" @click="t.locateCiv(row.ownerId)"><ReaderIcon name="compass" :size="16" />{{!capital?'Original capital':capital.isCapital?'Locate capital':'Locate city'}}</button>
        <button v-if="row.tiles" :aria-pressed="t.isolated===row.ownerId" @click="t.isolated=t.isolated===row.ownerId?null:row.ownerId">
          {{t.isolated===row.ownerId?'Show all':'Isolate territory'}}
        </button>
      </div>
      <TimelineCivilization v-if="published && civilizationHistoryPath(row.ownerId)" :owner-id="row.ownerId" :name="row.name" published :metric="t.section==='Statistics'?t.metric:''" />
      <details v-if="cities.length" class="inspect-cities">
        <summary>Cities ({{cities.length}})</summary>
        <button v-for="city in cities" :key="city.index" @click="t.rememberView();t.locate(tileKey(city.index,t.release.map))">
          {{city.name}}{{city.isCapital?' · Capital':''}}
        </button>
      </details>
    </template>
    <template v-else-if="tile">
      <h2>{{city?.name || (record?.destroyed!=null ? record.name+' · Ruins' : 'Tile '+tile.key)}}</h2>
      <p v-if="city?.isCapital || city?.isOriginalCapital">
        {{city.isCapital?'Capital of '+t.ownerName(city.owner):''}}
        {{city.isCapital && city.isOriginalCapital?' · ':''}}
        {{city.isOriginalCapital?'Original capital of '+t.ownerName(city.originalOwner):''}}
      </p>
      <p>{{terrain}} · {{tile.key}} · Turn {{t.turn}}</p>
      <button v-if="owner>=0" class="tile-owner" @click="t.inspectCiv(owner)"><MapDot :id="owner" />{{t.ownerName(owner)}} <ReaderIcon name="right" /></button>
      <p v-else>Unclaimed</p>
      <p v-if="city?.size">Population {{city.size}}</p>
      <p v-if="city?.worldWonders?.length">{{city.worldWonders.join(' · ')}}</p>
      <template v-if="record">
        <h3>City history</h3>
        <ol class="transfer-list">
          <li><button @click="jump(record.founded)">{{when(record.founded)}}</button>Founded by <MapDot :id="record.founder" /> {{t.ownerName(record.founder)}}</li>
          <li v-for="(item,i) in record.transfers" :key="i">
            <button @click="jump(item.turn)">{{when(item.turn)}}</button>
            {{item.liberated?'Liberated for':item.to===record.founder?'Returned to':'Captured by'}} <MapDot :id="item.to" /> {{t.ownerName(item.to)}} from <MapDot :id="item.from" /> {{t.ownerName(item.from)}}
          </li>
          <li v-if="record.destroyed!=null"><button @click="jump(record.destroyed)">{{when(record.destroyed)}}</button>Destroyed</li>
        </ol>
      </template>
      <template v-else-if="ownership.length">
        <h3>Territory history</h3>
        <ol class="transfer-list">
          <li v-for="(change,i) in ownership" :key="i">
            <button @click="jump(change.turn)">{{when(change.turn)}}</button>
            <span class="row-name"><MapDot :id="change.owner" />{{t.ownerName(change.owner)}}</span>
          </li>
        </ol>
      </template>
      <TimelineCivilization v-if="published && civilizationHistoryPath(owner)" :owner-id="owner" :name="t.ownerName(owner)" published />
      <div class="inspect-actions" v-if="t.$refs.grid?.detailEditing">
        <button @click="t.editTile('edit')">Edit tile</button>
        <button v-if="t.$refs.grid?.showNotesTab" @click="t.editTile('notes')">Notes</button>
      </div>
    </template>
    <p v-else>Select a tile on the map.</p>
  </section>
</template>
<script setup>
import {computed,inject} from 'vue';
import {episodeAt,signed,tileKey,tileHistory} from './exploreModel.mjs';
import {civilizationHistoryPath} from './civilizationDisplay.mjs';
import ReaderIcon from '../../albums/ReaderIcon.vue';
import MapDot from './MapDot.vue';
import MapTrend from './MapTrend.vue';
import TimelineCivilization from './TimelineCivilization.vue';
const t=inject('mapTimeline');
const published=computed(()=>!t.source.preview && !!t.dataReleaseId);
const row=computed(()=>t.summary.find(r=>r.ownerId===t.detail?.id));
const rank=computed(()=>1+t.summary.filter(r=>!r.observer && r.tiles>row.value.tiles).length);
const cities=computed(()=>t.source.frame.cities.filter(c=>c.owner===row.value.ownerId));
const capital=computed(()=>t.capital(row.value.ownerId));
const original=computed(()=>t.records.cities.some(c=>c.founder===row.value.ownerId));
const trend=computed(()=>[
  ...t.ranges.filter(m=>m.turn<t.turn && t.historyCounts[m.turn]).map(m=>({name:'Ep. '+m.episode,value:t.historyCounts[m.turn][row.value.ownerId]||0})),
  {name:t.bookmark?'Ep. '+t.bookmark.episode:'T'+t.turn,value:row.value.tiles},
]);
const tile=computed(()=>t.selected);
const index=computed(()=>tile.value?t.tileIndex(tile.value):-1);
const city=computed(()=>t.source.frame.cities.find(c=>c.index===index.value));
const ownership=computed(()=>tileHistory(t.release,index.value,t.turn));
const record=computed(()=>t.records.byTile.get(index.value));
const owner=computed(()=>t.frame.owners[index.value]??-1);
const terrain=computed(()=>[tile.value?.terrain,tile.value?.feature,tile.value?.resource,tile.value?.improvement].filter(Boolean)
  .map(s=>String(s).replace(/^(TERRAIN|FEATURE|RESOURCE|IMPROVEMENT)_/,'').replaceAll('_',' ').toLowerCase().replace(/^./,l=>l.toUpperCase())).join(' · ') || 'Terrain');
function when(turn){
  const marker=episodeAt(t.ranges,turn);
  return (marker?'Ep. '+marker.episode+' · ':'')+'Turn '+turn;
}
function jump(turn){t.rememberView();t.navigateTime(turn);}
</script>
