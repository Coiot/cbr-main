<template>
  <section class="revision" :aria-label="fronts ? 'Map contests' : 'Rivalry replay'">
    <div class="band">
      <span>{{ fronts ? 'Try a contest' : 'Updated weeks' }}</span>
      <div v-if="fronts" class="weeks contests" role="group" aria-label="Featured episodes">
        <button v-for="[n,label] in examples" :key="n" :aria-pressed="n === target" :disabled="saving"
          @click="$emit('select',n)">{{ label }}, {{ n }}</button>
      </div>
      <div v-else class="weeks" role="group" aria-label="Weeks with revised picks">
        <button v-for="n in weeks" :key="n" :aria-label="'Open Episode ' + n"
          :aria-pressed="n === target" :disabled="saving" @click="$emit('select', n)">{{ n }}</button>
      </div>
      <button v-if="changed.length" class="compare" :aria-expanded="expanded"
        @click="expanded = !expanded">
        {{ expanded ? 'Hide comparison' : fronts ? 'Compare first pick' : 'Compare ' + changed.length + (changed.length === 1 ? ' pick' : ' picks') }}
        <ReaderIcon name="right" :size="16"/>
      </button>
    </div>
    <div v-if="expanded && changed.length" class="changes">
      <p v-if="fronts">Only the first pick changed from the previous rotation. The other three use the same questions and rules.</p>
      <p v-else>Both rivals must hold a city when picks open. A new matchup can change later picks as the rotation makes room for other civilizations.</p>
      <div v-for="item in changed" :key="item.number" class="pair">
        <b>Pick {{ item.number }}</b>
        <div><small>Earlier</small>{{ round.previousQuestions[item.number] }}</div>
        <div><small>Now</small>{{ item.question }}</div>
      </div>
    </div>
  </section>
</template>
<script setup>
import { computed, ref } from 'vue';
import ReaderIcon from '../albums/ReaderIcon.vue';
const props = defineProps({ weeks:Array, round:Object, target:Number, saving:Boolean, fronts:Boolean });
defineEmits(['select']);
const examples = [[15,'Contested city'],[24,'Capture race'],[30,'Border race']];
const expanded = ref(false);
const changed = computed(() => props.round.markets.filter(m => props.round.previousQuestions[m.number]));
</script>
<style scoped>
.band,.weeks,.compare { display:flex; align-items:center; }
.band { gap:.8rem; color:var(--quiet); font-weight:650; flex-wrap:wrap; }
.weeks { gap:.2rem; }
.band button { background:transparent; border:1px solid transparent; color:inherit; font-size:.96rem; min-height:42px; padding:.35rem; }
.contests button { font-size:.88rem; padding-inline:.6rem; }
.weeks button { font-variant-numeric:tabular-nums; min-width:42px; }
.weeks button[aria-pressed=true],.band button:hover { color:var(--field-label-color); border-color:currentColor; background:var(--lab-soft); }
.band .compare { gap:.45rem; margin-left:auto; color:var(--field-label-color); padding-inline:.6rem; }
.compare[aria-expanded=true] svg { transform:rotate(90deg); }
.changes { margin-top:.65rem; padding:.9rem 1.1rem .3rem; background:var(--lab-soft); border-radius:.65rem; }
.changes p { margin:0 0 .75rem; color:var(--quiet); font-size:.95rem; }
.pair { display:grid; grid-template-columns:auto 1fr 1fr; gap:1.5rem; padding:.8rem 0; border-top:var(--lab-rule); line-height:1.35; }
.pair div:first-of-type { color:var(--quiet); }
.pair b,.pair div:last-child small { color:var(--field-label-color); }
.pair small { display:block; font-weight:650; margin-bottom:.18rem; }
@container lab (max-width:48rem) {
  .band { gap:.3rem; font-size:.9rem; }
  .weeks { order:3; width:100%; display:grid; grid-template-columns:repeat(9,1fr); gap:0; }
  .weeks.contests { grid-template-columns:repeat(3,1fr); }
  .contests button { font-size:.82rem; line-height:1.25; text-wrap:balance; }
  .weeks button { min-width:0; padding:.15rem; }
  .pair { grid-template-columns:1fr; gap:.35rem; }
  .band .compare { font-size:.9rem; padding-inline:.15rem; }
}
</style>
