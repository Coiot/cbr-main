<template>
  <section class="explore-list map-comparison">
    <h2>Compare episodes</h2>
    <div class="explore-filters">
      <label>From<select :value="t.compareTurn" @change="t.compareEpisodes(Number($event.target.value),t.turn)">
        <option v-for="m in t.ranges.filter(m=>m.turn<t.turn)" :key="m.turn" :value="m.turn">Ep. {{m.episode}} · T{{m.turn}}</option>
      </select></label>
      <label>To<select :value="t.turn" @change="t.compareEpisodes(t.compareTurn,Number($event.target.value))">
        <option v-for="m in t.ranges.filter(m=>m.turn>t.compareTurn)" :key="m.turn" :value="m.turn">Ep. {{m.episode}} · T{{m.turn}}</option>
      </select></label>
    </div>
    <template v-if="diff">
      <p><strong>{{diff.changed.toLocaleString()}} tiles changed</strong> · outlined in gold<br>
        {{diff.founded}} cities founded · {{diff.captured}} captures · {{diff.lost}} destroyed</p>
      <div class="timeline-replay-scroll" @mouseleave="t.hovered=null">
        <div class="civ-line map-sort"><span>Civilization</span><span>Gained</span><span>Lost</span><span>Net</span></div>
        <button v-for="r in changes" :key="r.ownerId" class="civ-line map-row" @mouseenter="t.hovered=r.ownerId" @click="t.inspectCiv(r.ownerId)">
          <span class="row-name"><MapDot :id="r.ownerId" />{{r.name}}</span>
          <span>{{r.gain}}</span><span>{{r.loss}}</span>
          <span :class="r.net>0?'gain':r.net<0?'loss':''">{{signed(r.net)}}</span>
        </button>
      </div>
    </template>
    <p v-else role="status">Comparing territory…</p>
  </section>
</template>
<script setup>
import {computed,inject} from 'vue';
import {signed} from './exploreModel.mjs';
import MapDot from './MapDot.vue';
const t=inject('mapTimeline');
const diff=computed(()=>t.difference);
const changes=computed(()=>t.summary.map(row=>{
  const gain=diff.value.gains.get(row.ownerId)||0,loss=diff.value.losses.get(row.ownerId)||0;
  return {...row,gain,loss,net:gain-loss};
}).filter(r=>r.gain+r.loss).sort((a,b)=>b.net-a.net));
</script>
