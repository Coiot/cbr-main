<template>
  <component :is="compact ? 'details' : 'section'" class="supporter-panel recap" :class="{'compact-recap':compact}">
    <summary v-if="compact">
      <span>Last week <small>Episode {{ row.target }}</small></span>
      <small v-if="row.scores">{{ total }} {{ row.sample ? 'sample' : 'fantasy' }} pts{{ row.provisional ? ' (provisional)' : '' }}<template v-if="results.played">, {{ results.correct }}/{{ results.played }} picks</template></small>
      <small v-else-if="results.played">{{ results.correct }}/{{ results.played }} picks correct</small>
      <small v-else>View results</small>
    </summary>
    <div class="lab-line">
      <h2 v-if="!compact">Last week <span>(Episode {{ row.target }})</span></h2>
      <slot/>
    </div>
    <div class="results">
      <div v-if="row.scores" class="total">
        <b>{{ total }} pts</b>
        <small>{{ row.sample ? 'Sample team' : 'Fantasy' }}{{ row.provisional ? ', Provisional' : '' }}</small>
      </div>
      <div v-for="c in row.scores" :key="c.name" class="player">
        <FavoriteCivIcon :civ="c.name"/>
        <div><b>{{ c.name }}, {{ c.points }}</b><small>{{ reason(c) }}{{ row.team.captain===c.name?', 2× captain':'' }}</small></div>
      </div>
      <small v-if="!row.scores">{{ row.team.names.length ? 'Fantasy results pending' : 'No fantasy team last week' }}</small>
    </div>
    <small v-if="row.provisional">Rank points follow the official Episode {{row.target}} rankings.</small>
    <div v-if="!draft" class="lab-line record">
      <details v-if="round?.results">
        <summary>{{ results.played ? results.correct+' of '+results.played+' picks correct' : 'Market results' }}{{ profit==null?'':', '+signedCredits(profit) }}</summary>
        <div v-for="(item,i) in round.markets" :key="item.number" class="outcome">
          <span>{{ item.question }}</span>
          <small>{{ round.picks[item.number] ? 'You picked '+round.picks[item.number] : 'No pick' }}, <b>{{ round.results[i].outcome }}</b>{{ item.trade?.traded ? ', '+signedCredits(item.trade.net) : '' }}</small>
        </div>
      </details>
      <small v-if="row.gap">Average gap, Rankers {{ row.gap.official.average.toFixed(1) }}{{row.gap.community?', Readers '+row.gap.community.average.toFixed(1):''}}</small>
      <small v-else-if="row.official.length">PR {{ row.episode }} leader, {{ row.official[0].name }}</small>
    </div>
  </component>
</template>
<script setup>
import {computed} from 'vue';
import FavoriteCivIcon from '../account/FavoriteCivIcon.vue';
import {marketRecord,roundProfit,signedCredits} from '../market/readerApi.mjs';
const props=defineProps({row:Object,round:Object,draft:Boolean,compact:Boolean});
const results=computed(()=>marketRecord({previous:props.round}));
const profit=computed(()=>roundProfit(props.round));
const total=computed(()=>props.row.scores?.reduce((sum,c)=>sum+c.points,0));
function reason(c) {
  const extra=[['Cities',c.captures],['Wonder',c.wonders],['Elimination',c.eliminations],['Rank '+(c.delta>0?'↑':'↓')+Math.abs(c.delta),c.rank]]
    .filter(([,n])=>n).map(([label,n])=>label+' '+(n>0?'+':'')+n);
  return [c.survival?'Survival +1':'Out',...extra].join(', ');
}
</script>
<style scoped>
.lab .recap {padding-block:1rem;}
.lab .compact-recap {padding:.15rem .85rem;}
.lab .compact-recap[open] {padding-bottom:.8rem;}
.compact-recap > summary {font-size:.95rem;}
.compact-recap > summary > small {display:block;padding-left:1rem;font-weight:500;}
.compact-recap .results {display:flex;flex-wrap:wrap;gap:.55rem .8rem;}
.compact-recap .total {width:100%;}
.compact-recap .player :deep(.favorite-civ-icon) {width:1.4rem;}
h2 {margin:0;font-size:1.2rem;}
h2 span {font-weight:400;color:var(--color-text-muted);}
.total b {color:var(--field-label-color);font-size:1.32rem;}
.results {display:grid;grid-template-columns:auto repeat(3,1fr);gap:1.1rem;margin:.65rem 0 .3rem;}
.player {display:flex;align-items:center;gap:.55rem;}
.player :deep(.favorite-civ-icon) {width:2rem;flex:none;}
.results small,.outcome small {display:block;font-size:.84rem;}
.record:not(:empty) {margin-top:.65rem;padding-top:.6rem;border-top:var(--lab-rule);}
.record details[open] {width:100%;}
.outcome {margin-top:.5rem;}
@container lab (max-width:57rem){
  .results {grid-template-columns:1fr 1fr;gap:.65rem;}
}
@container lab (max-width:33rem){
  .results {grid-template-columns:1fr;}
  .total {display:flex;align-items:baseline;gap:.65rem;}
}
</style>
