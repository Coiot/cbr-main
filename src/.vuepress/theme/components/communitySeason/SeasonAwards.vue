<template>
  <div class="finale">
    <header class="play-heading">
      <p class="supporter-eyebrow">Replay finale, {{ awardStages[stage-4] || 'Coming up' }}</p>
      <h2>Community Awards</h2>
      <p>This local ceremony covers Episodes 35 and 36. These votes stay separate from the Season 5 awards.</p>
    </header>
    <template v-if="stage >= 4">
      <div class="award-bar">
        <AwardCrest small/>
        <select :value="key" aria-label="Award" @change="change($event)">
          <option v-for="(c,i) in awardCategories" :key="c.key" :value="c.key">
            {{ i+1 }}. {{ c.title }}{{ player.awards[c.key] ? ' ✓' : '' }}
          </option>
        </select>
        <strong>{{ position + 1 }} of {{ awardCategories.length }}</strong>
      </div>
      <div v-if="stage === 4" class="nominations">
        <form v-if="canNominate" class="supporter-panel" @submit.prevent="nominate">
          <h3>Nominate a moment</h3>
          <label>Name<input v-model="name" required maxlength="70" /></label>
          <div class="fields">
            <label>Episode<select v-model.number="episode">
              <option v-for="ep in episodes" :key="ep.number">{{ ep.number }}</option>
            </select></label>
            <label>Scene<input type="number" v-model.number="scene" min="1" :max="episodes.find(e => e.number === episode).scenes" required /></label>
          </div>
          <button class="primary" :disabled="!name.trim()">Submit nomination</button>
        </form>
        <section class="supporter-panel">
          <h3>Shortlist</h3>
          <p v-if="!canNominate">{{ key === 'favorite' ? 'All 61 Season 5 competitors are eligible.' : 'Both credited narrators are on the ballot.' }}</p>
          <ul class="shortlist"><li v-for="[title,ep,number] in names" :key="title">
            <router-link :to="number ? sceneLink(ep,number) : prLink(0)" target="_blank" rel="noopener">
              {{ title }} <ReaderIcon name="outside" :size="15"/>
            </router-link>
          </li></ul>
        </section>
        <details v-if="pending.length" class="supporter-panel" open>
          <summary>Local editor review</summary>
          <div v-for="n in pending" :key="n.name" class="nominee lab-line">
            <span>{{ n.name }}, <router-link :to="sceneLink(n.ep,n.scene)" target="_blank" rel="noopener">Scene {{ n.scene }}</router-link></span>
            <button @click="save({ type:'approve', key, name:n.name }, 'Shortlist updated.')">{{ n.approved ? 'Remove from shortlist' : 'Add to shortlist' }}</button>
          </div>
        </details>
      </div>
      <template v-else-if="stage === 5">
        <p>Rank as many nominees as you like, favorite first. Use the arrows or drag to reorder.</p>
        <div class="ballot-grid award-ranks">
          <section class="supporter-panel">
            <h3>Nominees</h3>
            <input v-if="names.length > 10" v-model="search" type="search" aria-label="Find a nominee" placeholder="Find a nominee">
            <div class="nominee-list">
              <BallotChoices :items="available" :candidates="candidates" :dragging="dragging" @drag="dragging = $event"
                @transfer="ranking = [...ranking, $event]" />
            </div>
            <p v-if="!available.length">{{ search ? 'No matches.' : 'All nominees ranked.' }}</p>
          </section>
          <section class="supporter-panel">
            <h3>Your ranking</h3>
            <div class="nominee-list">
              <BallotChoices ranked :items="ranking" :candidates="candidates" :dragging="dragging" @drag="dragging = $event"
                @update:items="ranking = $event" @transfer="ranking = ranking.filter(n => n !== $event)" />
            </div>
            <div class="lab-actions">
              <button v-if="changed" @click="reset">Undo changes</button>
              <button class="primary" :disabled="!changed || !ranking.length" @click="save({ type:'award', key, ranking }, 'Award ballot saved.')">
                {{ !changed && ranking.length ? 'Ballot saved' : 'Save award ballot' }}
              </button>
            </div>
          </section>
        </div>
      </template>
      <section v-else class="supporter-panel results">
        <h3>{{ result.winners.length > 1 ? 'Joint winners' : result.winners.length ? 'Winner' : 'Runoff' }}</h3>
        <p class="award-winner" v-if="result.winners.length">{{ result.winners.map(id => names[id - 1][0]).join(' and ') }}</p>
        <form v-if="stage === 6 && result.runoff.length" @submit.prevent="save({ type:'runoff', key, pick }, 'Runoff vote saved.')">
          <label>Choose a finalist<select v-model.number="pick" required>
            <option value="" disabled>Select a nominee</option>
            <option v-for="n in result.runoff" :key="n" :value="n">{{ names[n - 1][0] }}</option>
          </select></label>
          <button class="primary" :disabled="!pick || !changed">{{ pick && !changed ? 'Vote saved' : 'Save runoff vote' }}</button>
        </form>
        <p>{{ result.total }} ranked ballots, includes 20 simulated readers</p>
        <details v-for="(round,r) in result.rounds" :key="r"><summary>Round {{ r + 1 }}</summary>
          <ul><li v-for="(votes,n) in round.counts" :key="n">{{ names[n - 1][0] }}, {{ votes }}</li></ul>
        </details>
        <ul v-if="stage === 7 && result.runoff.length"><li v-for="n in result.runoff" :key="n">{{ names[n - 1][0] }}, {{ result.votes[n] }} runoff votes</li></ul>
      </section>
    </template>
  </div>
</template>
<script setup>
import { computed, ref, watch } from 'vue';
import BallotChoices from '../voting/BallotChoices.vue';
import AwardCrest from '../awards/AwardCrest.vue';
import ReaderIcon from '../albums/ReaderIcon.vue';
import { awardCategories, episodes, prLink, sceneLink } from './seasonData.mjs';
import { awardCount, shortlist } from './seasonGame.mjs';
import { awardStages } from './week.mjs';
const props = defineProps({ state:Object, stage:Number, id:String, index:Number, save:Function });
const emit = defineEmits(['edited']);
const key = ref('war'), name = ref(''), episode = ref(35), scene = ref(1), ranking = ref([]), pick = ref(''), dragging = ref(false), search = ref('');
const position = computed(() => awardCategories.findIndex(c => c.key === key.value));
const canNominate = computed(() => !['narrator','favorite'].includes(key.value));
const names = computed(() => shortlist(props.state,key.value));
const candidates = computed(() => names.value.map(([name,ep,scene]) => ({ name, leader:scene ? 'Ep. ' + ep + ', Scene ' + scene : 'Season 5' })));
const available = computed(() => candidates.value.flatMap((c,i) => !ranking.value.includes(i+1) &&
  c.name.toLowerCase().includes(search.value.toLowerCase().trim()) ? [i+1] : []));
const pending = computed(() => props.state.nominations[key.value] || []);
const result = computed(() => awardCount(props.state, props.stage, key.value));
const player = computed(() => props.state.players[props.id]);
const saved = computed(() => JSON.stringify(player.value.awards[key.value] || []));
const savedPick = computed(() => player.value.runoffs[key.value] || '');
const changed = computed(() => !!name.value.trim() || saved.value !== JSON.stringify(ranking.value) || pick.value !== savedPick.value);
function reset() {
  ranking.value = JSON.parse(saved.value);
  pick.value = savedPick.value;
  name.value = search.value = '';
}
function change(event) {
  if (changed.value && !window.confirm('Discard your unsaved changes to this category?')) event.target.value = key.value;
  else key.value = event.target.value;
}
watch([key,saved,savedPick], reset, { immediate:true });
watch(changed, value => emit('edited','Awards',value));
async function nominate() {
  if (await props.save({ type:'nominate', key:key.value, name:name.value, ep:episode.value, scene:scene.value }, 'Nomination submitted.')) name.value = '';
}
</script>
<style scoped>
.award-ranks, .nominations { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr)); gap:1rem; }
.award-crest { width:2.55rem; }
.award-bar { display:flex; gap:1rem; align-items:center; padding:.75rem 1rem; background:#153431; color:var(--season-gold); border:1px solid var(--season-edge); border-radius:.8rem; margin-bottom:1rem; }
.award-bar select { width:auto; flex:1; }
.finale .supporter-panel { border-color:var(--season-edge); }
form { display:grid; gap:.85rem; align-content:start; }
.nominations details { grid-column:1/-1; }
.nominee-list,.shortlist { max-height:40dvh; overflow:auto; }
.shortlist { list-style:none; padding:0; margin:.4rem 0 0; }
.shortlist a { display:flex; align-items:center; gap:.55rem; min-height:44px; }
.lab-actions, input[type="search"] { margin-top:.85rem; }
.award-winner { font-size:1.45rem; font-weight:800; color:var(--field-label-color); }
@container activity (max-width:30rem) { .award-bar strong { display:none; } }
</style>
