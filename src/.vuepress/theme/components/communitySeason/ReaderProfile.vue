<template>
  <p class="supporter-eyebrow">Community Profile</p>
  <label v-if="directory.length">View profile<select v-model="visiting"><option value="">My Profile</option>
    <option v-for="[key,p] in directory" :key="key" :value="key">{{ p.name }}</option></select></label>
  <h2>{{ player.name }}</h2>
  <div class="profile-summary"><span v-if="emblem" class="emblem" :style="rosterEmblem(emblem.region, emblem.slot)" />
    <div><strong>{{ player.favorite || 'No favorite civilization yet' }}</strong><p v-if="player.flair">{{ player.flair }}</p></div></div>
  <button v-if="!visiting" :aria-pressed="preview" @click="preview = !preview">{{ preview ? 'Back to My Profile' : 'Preview Shared Profile' }}</button>
  <template v-if="!shared">
    <form @submit.prevent="save({ type: 'profile', favorite, flair, visible }, 'Local profile saved.')">
      <div class="fields"><label>Favorite civilization<FavoriteCivSelect v-model="favorite" :options="favorites" placeholder="None" /></label>
        <label>Custom flair<input v-model="flair" maxlength="80"></label></div>
      <fieldset><legend>Show on Shared Profile</legend>
        <label v-for="[key, label] in visibility" :key="key" class="check"><input type="checkbox" v-model="visible[key]">{{ label }}</label>
      </fieldset><button class="primary">Save Profile</button>
    </form>
  </template>
  <section v-if="!shared || player.visible.scores"><h3>Prediction Record</h3>
    <p>{{ stats.correct }}/{{ stats.answered }} correct <template v-if="stats.answered">· {{ Math.round(100*stats.correct/stats.answered) }}%</template> · {{ stats.streak }} episode streak</p>
    <p v-for="win in upsets" :key="win.ep"><b>Called the Upset</b> · {{ win.name }} · {{ win.support }}/{{ win.picks }} picks · <router-link :to="prLink(win.ep)">Episode {{ win.ep }} PRs</router-link></p>
  </section>
  <section v-if="!shared || player.visible.credits"><h3>Credits and Badges</h3>
    <template v-if="tiles.length"><p><b v-if="tileCount >= 3">Cartographer · </b>{{ tileCount }} credited tiles in the demo.</p>
      <details><summary>View credited tiles</summary><ul><li v-for="credit in tiles" :key="credit.tile + credit.note">Tile {{ credit.tile }} · {{ credit.note }}</li></ul></details></template>
    <p v-for="credit in bylines" :key="credit.episode"><b>At the Mic</b> · <router-link :to="sceneLink(credit.episode)">Episode {{ credit.episode }}, narrated by {{ credit.byline }}</router-link></p>
    <p v-if="!tiles.length && !bylines.length">No credited map edits or narration in this replay.</p>
  </section>
  <section v-if="!shared || player.visible.history"><h3>Participation History</h3>
    <ul v-if="history.length"><li v-for="item in history" :key="item">{{ item }}</li></ul><p v-else>Your first pick or ballot will appear here.</p>
  </section>
</template>
<script setup>
import { computed, ref, watch } from 'vue';
import { answers, competitors, episodes, field, mapCredits, narrationCredits, prLink, sceneLink } from './seasonData.mjs';
import { getEntry, phase, record, rosterFor } from './seasonGame.mjs';
import FavoriteCivSelect from '../account/FavoriteCivSelect.vue';
import { rosterEmblem } from '../voting/rosterEmblem.js';
const props = defineProps({ state: Object, stage: Number, id: String, index: Number, save: Function });
const visiting = ref('');
const directory = computed(() => Object.entries(props.state.players).filter(([key,p]) => key !== props.id && Object.values(p.visible).some(Boolean)));
watch(directory, list => { if (visiting.value && !list.some(([key]) => key === visiting.value)) visiting.value = ''; });
const profileId = computed(() => visiting.value || props.id);
const player = computed(() => props.state.players[profileId.value] || props.state.players[props.id]), stats = computed(() => record(player.value, props.stage));
const emblem = computed(() => field.find(c => c.name === player.value.favorite));
const preview = ref(false), favorite = ref(''), flair = ref(''), visible = ref({});
const visibility = [['scores','Prediction record'], ['credits','Map and narration credits'], ['history','Participation history']];
const shared = computed(() => preview.value || Boolean(visiting.value));
const tiles = computed(() => mapCredits.filter(c => c.author === profileId.value));
const tileCount = computed(() => new Set(tiles.value.map(c => c.tile)).size);
const bylines = computed(() => narrationCredits.filter(c => c.author === profileId.value && episodes.some((ep,i) => ep.number === c.episode && props.stage > i*2)));
const favorites = computed(() => [...new Set([...competitors, player.value.favorite].filter(Boolean))]);
watch(() => JSON.stringify([player.value.favorite, player.value.flair, player.value.visible]), raw => {
  [favorite.value, flair.value, visible.value] = JSON.parse(raw);
}, { immediate: true });
const history = computed(() => episodes.flatMap((ep,i) => {
  if (phase(props.stage,i) === 'upcoming') return [];
  const entry = getEntry(player.value,i);
  return [[Object.keys(entry.predictions).length,'Predictions submitted'], [Object.keys(entry.ballot).length,'Weekly ballot cast'],
    [entry.pool,'Elimination pool entered'], [rosterFor(player.value,i).length,'Fantasy roster entered'], [entry.marks.length,'Bingo played']]
    .filter(([test]) => test).map(([,label]) => 'Episode ' + ep.number + ' · ' + label);
}).concat(Object.keys(player.value.awards).length ? ['Season awards ballot cast'] : []));
const upsets = computed(() => episodes.flatMap((ep,i) => {
  if (phase(props.stage,i) !== 'closed') return [];
  const name = getEntry(player.value,i).predictions.rank;
  if (!answers(i).rank.includes(name)) return [];
  const picks = Object.values(props.state.players).map(p => getEntry(p,i).predictions.rank).filter(Boolean);
  const support = picks.filter(p => p === name).length;
  return picks.length >= 20 && support / picks.length < .1 ? [{ ep: ep.number, name, picks: picks.length, support }] : [];
}));
</script>
