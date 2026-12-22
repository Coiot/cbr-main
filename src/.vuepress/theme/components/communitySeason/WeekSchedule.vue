<template>
  <LabDialog title="Replay schedule" @dismiss="$emit('dismiss')">
    <div class="lab-line now">
      <span class="supporter-eyebrow">Replay clock</span>
      <button :aria-pressed="utc" @click="utc = !utc">{{ utc ? 'Use local time' : 'Show UTC' }}</button>
    </div>
    <strong>{{ format(now + state.offset) }}</strong>
    <p>Play the week between two Season 5 releases. Your entries and the replay clock are saved together.</p>
    <ol>
      <li v-for="(item, i) in schedule" :key="item.title" :aria-current="i === current ? 'step' : undefined">
        <span class="node"><ReaderIcon v-if="i < current" name="check" :size="16"/><span v-else>{{ i + 1 }}</span></span>
        <div>
          <strong>{{ item.title }}</strong>
          <span v-if="i === current" class="now-label">Now</span>
          <time :datetime="new Date(item.start).toISOString()">{{ format(item.start) }}</time>
          <p>{{ item.detail }}</p>
          <button v-if="item.draft && i === current + 1 && stage === item.index * 2" @click="$emit('draft')">
            Skip to draft day <ReaderIcon name="next" :size="16"/>
          </button>
        </div>
      </li>
    </ol>
  </LabDialog>
</template>
<script setup>
import { computed, ref } from 'vue';
import LabDialog from '../labs/LabDialog.vue';
import ReaderIcon from '../albums/ReaderIcon.vue';
import { draftDay, timeAt } from './seasonGame.mjs';
import { episodes } from './seasonData.mjs';

const props = defineProps({ state:Object, stage:Number, now:Number });
defineEmits(['dismiss','draft']);
const utc = ref(false);
const format = value => new Date(value).toLocaleString(undefined, {
  weekday:'short', month:'short', day:'numeric', hour:'numeric', minute:'2-digit',
  timeZoneName:'short', timeZone:utc.value ? 'UTC' : undefined,
});
const schedule = computed(() => {
  const entries = [];
  for (const [i,{number}] of episodes.entries()) {
    const day = draftDay(props.state,i);
    if (day) {
      entries.push({ title:'Episode ' + episodes[i-1].number + ' results', start:timeAt(props.state,i*2-1),
        detail:'See who won the vote and compare rankings. Team changes reopen.' });
      entries.push({ title:'Episode ' + number + ', Fantasy Draft day', start:day.start, draft:true, index:i,
        detail:'Draft a team or choose a captain for double points on This Week.' });
    }
    entries.push({ title:'Episode ' + number + ' predictions', start:day?.end ?? props.state.start,
      detail:'Make a free pick. Fantasy teams can still change until release.' });
    entries.push({ title:'Episode ' + number + ' release', start:timeAt(props.state,i*2),
      detail:'Fantasy teams lock. The weekly vote opens for 72 hours.' });
  }
  const awards = [
    ['Final scores and nominations', 'Make a season recap and nominate your favorite moments.'],
    ['Awards voting', 'Rank nominees in five categories.'],
    ['Award results', 'Check the winners and break any ties.'],
    ['Season complete', 'Revisit your scores and the final awards.'],
  ];
  return entries.concat(awards.map(([title,detail],i) => ({ title, detail, start:timeAt(props.state,episodes.length*2-1+i) })));
});
const current = computed(() => schedule.value.findLastIndex(item => item.start <= props.now + props.state.offset));
</script>
<style scoped>
.now { margin:.65rem 0 .15rem; }
.now button { font-size:.9rem; }
ol { padding:0; margin:1.2rem 0 0; }
li { position:relative; list-style:none; display:flex; gap:.85rem; padding-bottom:1rem; }
li:last-child { padding-bottom:0; }
li:not(:last-child)::before { content:""; position:absolute; left:.9rem; top:1.8rem; height:calc(100% - 1.8rem); border-left:1px solid var(--season-edge); }
.node { flex:none; display:grid; place-items:center; width:1.8rem; height:1.8rem; border:1px solid var(--season-edge); border-radius:50%; font-size:.93rem; color:var(--field-label-color); }
.now-label, li[aria-current] .node { color:#201d12; background:var(--accent-color); font-weight:800; }
.now-label { margin-left:.45rem; padding:.08rem .4rem; border-radius:.3rem; font-size:.82rem; display:inline-block; }
time { display:block; color:var(--field-label-color); font-size:.93rem; }
li p { font-size:.94rem; color:var(--color-text-muted); line-height:1.4; margin:.28rem 0 0; }
</style>
