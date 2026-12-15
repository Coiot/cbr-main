<template>
  <section class="explore-list map-events">
    <div class="explore-filters">
      <select v-model="scope" aria-label="Event period">
        <option value="episode">{{current?'Episode '+current.episode:'This episode'}}</option>
        <option value="all">Through turn {{t.eventView}}</option>
      </select>
      <select v-model="type" aria-label="Event type">
        <option v-for="[key,label] in eventCategories" :key="key" :value="key">{{label}}</option>
      </select>
      <select v-model="civilization" aria-label="Civilization in event">
        <option value="">All civilizations</option>
        <option v-for="civ in civilizations" :key="civ.ownerId" :value="civ.ownerId">{{civ.name}}</option>
      </select>
      <input v-model.trim="city" type="search" placeholder="City name" aria-label="City in event" />
      <input class="search-events" v-model.trim="query" type="search" maxlength="100" placeholder="Search events…" aria-label="Search events" />
    </div>
    <small role="status">{{matches.length.toLocaleString()}} events · Newest first
      <button v-if="civilization!=='' || city || query || type!=='all'" class="reset-events" @click="civilization=city=query='';type='all'">Clear filters</button>
    </small>
    <div ref="list" class="event-scroll">
      <template v-for="(event,i) in page" :key="event.order">
        <h3 v-if="!i || page[i-1].turn!==event.turn">Turn {{event.turn}} <small v-if="event.episode!=null">Episode {{event.episode}}</small></h3>
        <button class="event-line" :title="'View turn '+event.turn" @click="t.jumpEvent(event)">
          <ReaderIcon :name="icons[event.category]||'clock'" />
          <span><span class="event-kind">
            <MapDot v-for="id in event.owners" :key="id" :id="id" />{{labels[event.category]}}
          </span>{{event.text.replace(/^Observed: /,'')}}</span>
          <ReaderIcon name="right" :size="14" />
        </button>
      </template>
      <p v-if="!matches.length">No matching events.</p>
      <button class="map-back" v-if="limit<matches.length" @click="limit+=80">Show earlier events</button>
    </div>
  </section>
</template>
<script setup>
import {computed,inject,ref,watch} from 'vue';
import {exploreEvents,episodeAt} from './exploreModel.mjs';
import {eventCategories} from './timelineSummary.mjs';
import {normalizeText} from '../../nav/search/sceneSearch.mjs';
import MapDot from './MapDot.vue';
import ReaderIcon from '../../albums/ReaderIcon.vue';
const t=inject('mapTimeline');
const scope=ref('episode'),type=ref('all'),civilization=ref(''),query=ref(''),city=ref(''),limit=ref(80),list=ref();
const icons={cities:'history',diplomacy:'flag',research:'book',religion:'star',completions:'check',milestones:'calendar',civilization:'chart'};
const labels=Object.fromEntries(eventCategories);
const current=computed(()=>episodeAt(t.ranges,t.eventView));
const civilizations=computed(()=>t.release.civilizations.map(c=>({...c,name:t.ownerName(c.ownerId)})).sort((a,b)=>a.name.localeCompare(b.name)));
const events=computed(()=>exploreEvents(t.release,t.displayEnd,t.ranges));
const matches=computed(()=>{
  const terms=normalizeText(query.value).split(/\s+/),place=normalizeText(city.value);
  const start=scope.value==='episode'?current.value?.start??t.release.firstTurn:t.release.firstTurn;
  return events.value.filter(e=>e.turn<=t.eventView && e.turn>=start && (type.value==='all'||type.value===e.category) &&
    (civilization.value===''||e.owners.includes(civilization.value)) && (!place||e.city.includes(place)) &&
    terms.every(term=>e.search.includes(term)));
});
const page=computed(()=>matches.value.slice(0,limit.value));
watch([scope,type,civilization,query,city,()=>t.eventView],()=>{limit.value=80;if(list.value)list.value.scrollTop=0;});
</script>
