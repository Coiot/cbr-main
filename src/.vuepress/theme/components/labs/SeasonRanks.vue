<template>
  <section v-if="week.status==='open'" class="ranks">
    <CommunityEntry :episode="week.episode" :size="names.length" :round="{...week,closesAt:null}" :order="order"
      ready :saving="busy" :submit="(_,order)=>submit({type:'ballot',order})">
      <div class="lab-actions">
        <button :disabled="busy || !past.length" @click="order=past.pop()">Undo</button>
        <button v-if="week.mine && different" :disabled="busy" @click="restore">Use my ballot</button>
        <button :disabled="busy || !different" @click="submit({type:'draft',order})">Save draft</button>
      </div>
    </CommunityEntry>
    <p class="lab-muted">{{ week.draft && week.draft.length < names.length
      ? 'This draft started with your saved shortlist. Review all '+names.length+' civilizations before submitting.'
      : 'Rank all '+names.length+' civilizations, strongest first. Save a private draft or submit your ranking.' }}</p>
    <RankingList :order="order" :profiles="profiles" :episode="week.episode" :last-draft="previous" :published="week.prior" @edit="change"/>
  </section>
  <section v-else class="supporter-panel">
    <h2>Community rankings, Episode {{ week.episode }}</h2>
    <p v-if="!week.count">Voting closed without any ballots.</p>
    <p v-else>{{ week.count }} {{ week.count===1?'ballot':'ballots' }}, {{ week.official.length?'Official rankings available':'Waiting for the power rankers' }}</p>
    <table v-if="week.rows.length || week.official.length">
      <thead><tr><th>Civilization</th><th>Community</th><th>Mine</th><th>Rankers</th></tr></thead>
      <tbody><tr v-for="row in (week.rows.length ? week.rows : week.official)" :key="row.name"><td>{{ row.name }}</td><td>{{ week.rows.length ? row.rank : '—' }}</td>
        <td>{{ (week.mine?.indexOf(row.name)??-1)+1 || '—' }}</td><td>{{ week.official.find(c=>c.name===row.name)?.rank || '—' }}</td></tr></tbody>
    </table>
  </section>
</template>
<script setup>
import {computed,ref,watch} from 'vue';
import {normalizeName} from '../../../data/historyLinks.mjs';
import RankingList from './RankingList.vue';
import CommunityEntry from './CommunityEntry.vue';
const props=defineProps({week:Object,previous:Array,submit:Function,busy:Boolean});
const emit=defineEmits(['dirty']);
const names=computed(()=>props.week.board.filter(c=>!c.out).map(c=>c.name));
const profiles=computed(()=>new Map(props.week.board.map(c=>[c.name,{...c,search:normalizeName(c.name+' '+c.leader)}])));
const order=ref([]),past=ref([]),initial=ref('');
function seed(source) {
  order.value=[...new Set([...(source || []),...props.previous,...props.week.prior,...names.value])].filter(n=>names.value.includes(n));
}
function reset() {
  seed(props.week.draft ?? props.week.mine);
  initial.value=JSON.stringify(order.value);
  past.value=[];
}
watch(()=>props.week.key,reset,{immediate:true});
watch(()=>props.week.revision,reset);
const different=computed(()=>JSON.stringify(order.value)!==JSON.stringify(props.week.draft));
watch(()=>JSON.stringify(order.value)!==initial.value,dirty=>emit('dirty',dirty));
function restore(){ past.value.push(order.value); seed(props.week.mine); }
function change(next){ if(!props.busy){past.value.push(order.value);order.value=next;} }
</script>
<style scoped>
@container lab (max-width:32rem){
  .ranks :deep(.rank-toolbar select) {padding-inline:.3rem;}
}
.ranks { --rank-blue:linear-gradient(110deg,#122b2b,#1c4a41); --rank-mint:var(--field-label-color); }
table {width:100%; border-collapse:collapse; font-variant-numeric:tabular-nums;}
th,td {text-align:right; padding:.55rem .22rem; border-bottom:var(--lab-rule);}
th:first-child,td:first-child {text-align:left;}
@container lab (max-width:35rem) {table {font-size:.8rem;} .lab-actions button {font-size:.88rem;}}
</style>
