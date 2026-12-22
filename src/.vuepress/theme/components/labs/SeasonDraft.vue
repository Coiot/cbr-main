<template>
  <div class="draft">
    <section ref="boardEl" class="supporter-panel board">
      <div class="lab-line"><h2>{{ outgoing && !incoming ? 'Replace '+outgoing : 'Draft board' }}</h2><small>{{ matches.length }} civilizations</small></div>
      <p class="price-note">{{ week.usingForm ? 'New picks are priced on up to three recent episodes.' : 'Opening prices apply until recent results are available.' }}
        Held civilizations keep their signing price.</p>
      <div class="filters">
        <input v-model="search" type="search" placeholder="Find a civ or leader" aria-label="Find a civ or leader"/>
        <select v-model="filter" aria-label="Filter by price"><option value="">All costs</option><option value="fits">Can draft</option>
          <option v-for="cost in [2,4,6]" :key="cost" :value="cost">{{ cost }} credits</option></select>
      </div>
      <div class="columns labels"><span>Prior</span><span>Civilization</span><span>Cost</span></div>
      <div ref="entries" class="entries">
        <button v-for="c in matches" :key="c.name" class="columns" :aria-pressed="names.includes(c.name)"
          :aria-label="(names.includes(c.name) ? 'Remove ' : 'Draft ') + c.name + ', '+c.cost+' credits'"
          :disabled="busy || !fits.has(c.name)" @click="toggle(c.name)">
          <small>{{ c.rank ? '#'+c.rank : '—' }}</small>
          <span class="identity"><FavoriteCivIcon :civ="c.name"/><span>{{ c.name }}<small>{{ c.out ? 'Eliminated' : c.leader }}</small></span></span>
          <span class="price"><ExchangeCoin/>{{ c.cost }}</span>
          <ReaderIcon :name="names.includes(c.name)?'check':'plus'" :size="17"/>
        </button>
        <p v-if="!matches.length">No matches. <button @click="filter=''; search=''">Clear filters</button></p>
      </div>
    </section>
    <aside ref="lineup" class="supporter-panel lineup">
      <div class="lab-line"><h2>Your team</h2><strong>{{ names.length }} / 3</strong></div>
      <div class="lab-line funds"><b><ExchangeCoin/> Draft budget</b><span>{{ 12 - cost }} of 12 left</span></div>
      <div class="meter"><i v-for="i in 12" :key="i" :class="{spent:i<=cost}"/></div>
      <div v-for="(c,i) in slots" :key="i" class="slot" :class="{empty:!c}">
        <template v-if="c">
          <FavoriteCivIcon :civ="c.name"/>
          <strong>{{ c.name }}<small>{{ c.out ? 'Out, 0 pts' : c.cost+' credits'+(c.held?', Price kept':'') }}</small></strong>
          <button :aria-label="'Captain '+c.name" :aria-pressed="captain===c.name" :disabled="busy || c.out" @click="captain=c.name">
            <ReaderIcon name="star" :filled="captain===c.name" :size="20"/>
          </button>
          <button v-if="week.previous.length" class="swap" :aria-label="'Swap '+c.name" :disabled="busy || !canDrop(c.name)" @click="replace(c.name)">Swap</button>
          <button v-else :aria-label="'Drop '+c.name" :disabled="busy || !week.open" @click="toggle(c.name)"><ReaderIcon name="close" :size="17"/></button>
        </template>
        <template v-else><ReaderIcon name="plus" :size="18"/> Pick {{ i+1 }}</template>
      </div>
      <div v-if="week.previous.length && week.open" class="transfer" role="status">
        <template v-if="outgoing">{{ outgoing }} → {{ incoming || 'Choose a replacement' }}
          <button :disabled="busy" @click="keepTeam">Keep original three</button>
        </template>
        <template v-else>You can keep your team or swap one civ</template>
      </div>
      <p v-if="!week.open">The team is locked for Episode {{ week.target }}.</p>
      <template v-else>
        <p>{{ captain ? captain+' earns double points.' : 'Star a captain to double their points.' }}</p>
        <div v-if="names.length<3 && !week.previous.length" class="lab-actions">
          <button :disabled="busy" @click="fill(false)">{{ week.prior.length ? 'Top ranked' : 'Fill team' }}</button>
          <button :disabled="busy" @click="fill(true)">Surprise me</button>
        </div>
        <button class="primary" :disabled="busy || !dirty || names.length!==3 || !captain" @click="save">
          {{ busy ? 'Saving…' : !dirty && captain ? 'Team saved' : week.team.captain ? 'Update team' : 'Save team' }}
        </button>
        <button class="reset" v-if="dirty" :disabled="busy" @click="reset">Undo changes</button>
      </template>
      <small>{{ week.previous.length ? 'Choose a captain each episode.' : 'Your team carries over. You get one swap each week.' }} Draft credits are separate from Markets.</small>
      <details><summary>How scoring works</summary>
        <small>Survival +1, Each distinct city captured +2 (up to five cities), Wonder +3, Elimination +4. Gain or lose one point per place through five, then one per two additional places, rounding up. Rank points stop at ±10. Eliminated civs earn zero in later episodes.</small>
      </details>
    </aside>
  </div>
</template>
<script setup>
import {computed,nextTick,ref,watch} from 'vue';
import {canComplete,teamCost} from '../../../../shared/seasonSixDraft.mjs';
import {normalizeName} from '../../../data/historyLinks.mjs';
import FavoriteCivIcon from '../account/FavoriteCivIcon.vue';
import ExchangeCoin from '../market/ExchangeCoin.vue';
import ReaderIcon from '../albums/ReaderIcon.vue';

const props=defineProps({week:Object,busy:Boolean,submit:Function});
const emit=defineEmits(['dirty']);
const names=ref([]), captain=ref(''), search=ref(''), filter=ref('');
const boardEl=ref(), entries=ref(), lineup=ref();
const outgoing=computed(()=>props.week.previous.find(name=>!names.value.includes(name)));
const incoming=computed(()=>props.week.previous.length && names.value.find(name=>!props.week.previous.includes(name)));
const canDrop=name=>props.week.open && (!outgoing.value || incoming.value===name);
async function replace(name) {
  search.value='';
  filter.value='fits';
  toggle(name);
  await nextTick();
  entries.value.scrollTop=0;
  if (window.matchMedia('(pointer:fine)').matches) boardEl.value.querySelector('input').focus({preventScroll:true});
  boardEl.value.scrollIntoView({block:'start'});
}
function keepTeam() {
  names.value=[...props.week.previous];
  if (!names.value.includes(captain.value)) captain.value='';
  filter.value='';
  search.value='';
}
function reset() {
  filter.value='';
  search.value='';
  names.value=[...props.week.team.names];
  captain.value=props.week.team.captain;
}
watch(()=>[props.week.key,props.week.revision].join(':'),reset,{immediate:true});
const dirty=computed(()=>captain.value!==props.week.team.captain || JSON.stringify(names.value)!==JSON.stringify(props.week.team.names));
watch(dirty,value=>emit('dirty',value));
const board=computed(()=>props.week.board.map(c=>({...c,rank:props.week.prior.indexOf(c.name)+1}))
  .sort((a,b)=>(a.rank||Infinity)-(b.rank||Infinity)));
const slots=computed(()=>[0,1,2].map(i=>board.value.find(c=>c.name===names.value[i])));
const cost=computed(()=>teamCost(board.value,names.value));
const fits=computed(()=>new Set(props.week.open ? board.value.filter(c=>names.value.includes(c.name) ? canDrop(c.name) :
  canComplete(board.value,props.week.previous,[...names.value,c.name])).map(c=>c.name) : []));
const matches=computed(()=>board.value.filter(c=>(!c.out || props.week.previous.includes(c.name)) &&
  normalizeName(c.name+' '+c.leader).includes(normalizeName(search.value)) &&
  (!filter.value || (filter.value==='fits' ? fits.value.has(c.name) && !names.value.includes(c.name) && c.name!==outgoing.value : c.cost===filter.value))));
function toggle(name) {
  if (!names.value.includes(name) && props.week.previous.length) {
    filter.value='';
    search.value='';
    nextTick(()=>lineup.value?.scrollIntoView({block:'nearest'}));
  }
  if (captain.value===name) captain.value='';
  names.value=names.value.includes(name) ? names.value.filter(n=>n!==name) : [...names.value,name];
}
function fill(random) {
  while (names.value.length<3) {
    const options=[...fits.value].filter(n=>!names.value.includes(n));
    if (!options.length) return;
    toggle(options[random ? Math.floor(Math.random()*options.length) : 0]);
  }
  captain.value ||= names.value.find(name=>!board.value.find(c=>c.name===name).out) || '';
}
function save() { props.submit({type:'team',names:names.value,captain:captain.value,quote:props.week.quote}); }
</script>
<style scoped>
.draft { display:grid; grid-template-columns:minmax(0,1.56fr) minmax(19rem,1fr); gap:1rem; align-items:start; }
h2 { margin:0; font-size:1.38rem; }
.board>.lab-line { align-items:baseline; }
.price-note { margin:.4rem 0 0; color:var(--color-text-muted); font-size:.9rem; }
.filters { display:grid; grid-template-columns:1fr 9rem; gap:.55rem; margin:.85rem 0; }
.columns { display:grid; grid-template-columns:3rem 1fr 3.6rem 1.4rem; gap:.5rem; align-items:center; text-align:left; padding:.6rem .35rem; }
.labels { font-size:.75rem; text-transform:uppercase; font-weight:800; letter-spacing:.08em; color:var(--field-label-color); }
.entries { overflow:auto; max-height:clamp(23rem,55vh,44rem); }
.entries .columns { display:grid; justify-content:normal; text-align:left; border:0; border-top:var(--lab-rule); border-radius:0; width:100%; font-size:1.04rem; padding:.6rem .3rem; }
.entries .columns[aria-pressed=true],.slot button[aria-pressed=true] { background:var(--lab-soft); color:var(--field-label-color); }
.identity,.price,.slot,.funds b { display:flex; align-items:center; gap:.6rem; }
.identity { line-height:1.35; }
:deep(.favorite-civ-icon) { width:2.15rem; }
.price svg,.funds svg {width:1.15rem;height:1.15rem;color:var(--field-label-color);}
.price,.funds b { gap:.35rem; }
small { display:block; font-weight:400; }
.funds { margin:.9rem 0 .4rem; }
.meter { display:flex; gap:4px; margin-bottom:1rem; }
.meter i { height:6px; flex:1; background:var(--panel-border-color); border-radius:3px; }
.meter .spent { background:var(--accent-color); }
.slot { border:var(--lab-rule); border-radius:.65rem; padding:.42rem .6rem; margin-top:.5rem; min-height:4.25rem; gap:.3rem; }
.slot.empty { border-style:dashed; color:var(--color-text-muted); justify-content:center; }
.slot strong { flex:1; margin-left:.3rem; line-height:1.4; }
.slot button { width:42px; padding:0; background:none; border-color:transparent; }
.slot strong {min-width:0;overflow-wrap:anywhere;}
.slot .swap {width:auto;padding:.25rem .4rem;color:var(--field-label-color);font-size:.9rem;}
.transfer {padding:.65rem .75rem;margin-top:.7rem;border-radius:.55rem;background:var(--lab-soft);font-size:.94rem;}
.transfer button {display:block;margin-top:.25rem;background:transparent;border:0;color:var(--field-label-color);padding:0;}
.board,.lineup {scroll-margin-top:6rem;}
.lineup .primary { width:100%; margin:.85rem 0; }
.lineup .reset { width:100%; margin-bottom:.8rem; }
.lineup .lab-actions button { flex:1; }
@container lab (max-width:48rem) {
 .draft {grid-template-columns:1fr;}
 .lineup {grid-row:1;}
 .slot {min-height:3rem; padding-block:.15rem;}
 .lineup details {font-size:.9rem;}
 .lineup>small {font-size:.83rem;}
 .filters {grid-template-columns:minmax(0,1fr) 7.7rem;}
 .columns {grid-template-columns:2rem minmax(0,1fr) 2.4rem 1rem;gap:.3rem;}
 .identity {gap:.35rem;}
 .entries .columns {font-size:.92rem;}
 .columns small {font-size:.8rem;}
 :deep(.favorite-civ-icon) {width:1.55rem;}
}
</style>
