<template>
  <p class="supporter-eyebrow">Season 5 · Replay Finale</p><h2>Community Awards</h2>
  <p v-if="stage < 4">Nominations open after the Episode 36 ballot closes.</p>
  <template v-else><label>Award<select v-model="key"><option v-for="c in awardCategories" :key="c.key" :value="c.key">{{ c.title }}</option></select></label>
    <template v-if="stage === 4"><h3>Nominees</h3>
      <details><summary>{{ names.length }} on the shortlist</summary><ul><li v-for="[name,ep,scene] in names" :key="name">{{ name }} · <router-link :to="source(ep,scene)">Source</router-link></li></ul></details>
      <form v-if="key !== 'favorite' && key !== 'narrator'" @submit.prevent="nominate">
        <label>Nominate a moment<input v-model.trim="name" required maxlength="70"></label>
        <div class="fields"><label>Episode<select v-model.number="episode"><option v-for="ep in episodes" :key="ep.number">{{ ep.number }}</option></select></label>
          <label>Scene<input type="number" v-model.number="scene" min="1" :max="episodes.find(e => e.number === episode).scenes" required></label></div>
        <button class="primary">Submit Nomination</button></form>
      <p v-else>{{ key === 'favorite' ? 'All 61 Season 5 competitors are eligible.' : 'Both credited narrators are on the ballot.' }}</p>
      <details v-if="pending.length" open><summary>Local Editor Review</summary>
        <div v-for="n in pending" :key="n.name" class="nominee"><span>{{ n.name }} · <router-link :to="sceneLink(n.ep,n.scene)">Scene {{ n.scene }}</router-link></span>
          <button @click="save({ type:'approve', key, name:n.name }, 'Shortlist updated.')">{{ n.approved ? 'Remove from Shortlist' : 'Add to Shortlist' }}</button></div></details>
    </template>
    <template v-else-if="stage === 5"><p>Rank as many nominees as you like, favorite first.</p>
      <div class="ballot-grid award-ranks"><div><h3>Nominees</h3>
        <BallotChoices :items="available" :candidates="candidates" :dragging="dragging" @drag="dragging = $event" @transfer="ranking = [...ranking, $event]" /></div>
        <div><h3>Your Ranking</h3><BallotChoices ranked :items="ranking" :candidates="candidates" :dragging="dragging" @drag="dragging = $event"
          @update:items="ranking = $event" @transfer="ranking = ranking.filter(n => n !== $event)" /></div></div>
      <button class="primary" @click="save({ type:'award', key, ranking }, 'Award ballot saved.')">Save Award Ballot</button>
    </template>
    <template v-else>
      <h3>{{ result.winners.length > 1 ? 'Joint Winners' : result.winners.length ? 'Winner' : 'Runoff' }}</h3>
      <p class="award-winner" v-if="result.winners.length">{{ result.winners.map(id => names[id - 1][0]).join(' and ') }}</p>
      <form v-if="stage === 6 && result.runoff.length" @submit.prevent="save({ type:'runoff', key, pick }, 'Runoff vote saved.')">
        <label>Choose a finalist<select v-model.number="pick" required><option value="" disabled>Select a nominee</option><option v-for="n in result.runoff" :key="n" :value="n">{{ names[n - 1][0] }}</option></select></label>
        <button class="primary">Save Runoff Vote</button></form>
      <p>{{ result.total }} ranked ballots · includes 20 simulated readers</p>
      <details v-for="(round,r) in result.rounds" :key="r"><summary>Round {{ r + 1 }}</summary>
        <ul><li v-for="(votes,n) in round.counts" :key="n">{{ names[n - 1][0] }} · {{ votes }}</li></ul></details>
      <ul v-if="stage === 7 && result.runoff.length"><li v-for="n in result.runoff" :key="n">{{ names[n - 1][0] }} · {{ result.votes[n] }} runoff votes</li></ul>
    </template>
  </template>
</template>
<script setup>
import { computed, ref, watch } from 'vue';
import BallotChoices from '../voting/BallotChoices.vue';
import { awardCategories, episodes, prLink, sceneLink } from './seasonData.mjs';
import { awardCount, shortlist } from './seasonGame.mjs';
const props = defineProps({ state:Object, stage:Number, id:String, index:Number, save:Function });
const key = ref('war'), name = ref(''), episode = ref(35), scene = ref(1), ranking = ref([]), pick = ref(''), dragging = ref(false);
const names = computed(() => shortlist(props.state,key.value));
const candidates = computed(() => names.value.map(([,ep,scene], i) => ({ name:names.value[i][0], leader:scene ? 'Ep. ' + ep + ' · Scene ' + scene : 'Season 5' })));
const available = computed(() => names.value.map((_,i) => i + 1).filter(id => !ranking.value.includes(id)));
const pending = computed(() => props.state.nominations[key.value] || []);
const result = computed(() => awardCount(props.state, props.stage, key.value));
const player = computed(() => props.state.players[props.id]);
const source = (ep, scene) => scene ? sceneLink(ep,scene) : prLink(0);
watch([key, () => JSON.stringify(player.value.awards[key.value] || []), () => player.value.runoffs[key.value]], () => {
  ranking.value = [...(player.value.awards[key.value] || [])]; pick.value = player.value.runoffs[key.value] || ''; name.value = '';
}, { immediate:true });
async function nominate() {
  if (await props.save({ type:'nominate', key:key.value, name:name.value, ep:episode.value, scene:scene.value }, 'Nomination submitted.')) name.value = '';
}
</script>
