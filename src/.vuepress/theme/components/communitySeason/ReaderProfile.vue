<template>
  <div class="reader-profile">
    <div class="lab-line profile-head">
      <div class="play-heading">
        <p class="supporter-eyebrow">Season 5</p>
        <h2>Reader Profile</h2>
      </div>
      <div v-if="myRankings && !shared" class="lab-switch" role="group" aria-label="My profile">
        <button :aria-pressed="!historyOnly" @click="switchHistory(false)">Overview</button>
        <button :aria-pressed="historyOnly" @click="switchHistory(true)">Ranking history</button>
      </div>
      <label v-if="directory.length" class="directory">View profile
        <span>
          <select v-model="visiting" @change="preview = false">
            <option value="">My profile</option>
            <option v-for="[key, p] in directory" :key="key" :value="key">{{ p.name }}</option>
          </select>
        </span>
      </label>
      <button v-else :aria-pressed="preview" @click="preview = !preview">
        <ReaderIcon :name="preview ? 'back' : 'eye'" />{{ preview ? 'Back to my profile' : 'Preview shared profile' }}
      </button>
    </div>
    <div v-if="shared" class="lab-line preview-note">
      <span v-if="preview">{{ listed ? 'This preview is visible within this replay' : 'This profile is private. Other readers won’t see it in the list.' }}</span>
      <span v-else>Shared within this replay</span>
      <button v-if="visiting || directory.length" @click="visiting = ''; preview = false"><ReaderIcon name="back" />Back to my profile</button>
    </div>

    <RankingHistory v-if="historyOnly" :stage="stage" expanded />
    <div v-else-if="!preview || listed" class="profile-layout" :class="{ shared }">
      <div class="identity">
        <FavoriteCivIcon :civ="identity.favorite"><ReaderIcon name="profile" :size="50" /></FavoriteCivIcon>
        <div>
          <h3>{{ identity.name?.trim() || player.name }}</h3>
          <b v-if="identity.favorite">Team {{ identity.favorite }}</b>
          <p v-if="identity.flair">{{ identity.flair }}</p>
        </div>
      </div>

      <button v-if="!shared" class="edit-toggle" :aria-expanded="editing" aria-controls="reader-editor" @click="editing = !editing">
        <ReaderIcon name="settings" /> Edit profile and sharing
        <ReaderIcon :name="editing ? 'minus' : 'plus'" />
      </button>
      <form v-if="!shared" id="reader-editor" class="supporter-panel profile-editor" :class="{ editing }" @submit.prevent="saveProfile">
        <div class="lab-line">
          <h3>Edit profile</h3>
          <button v-if="directory.length" type="button" @click="preview = true"><ReaderIcon name="eye" /> Preview</button>
        </div>
        <label v-if="id === 'reader'">Replay display name
          <input v-model="draft.name" maxlength="32" required pattern="[^@]+" title="Choose a name without an @ sign" autocomplete="off" placeholder="Local Reader">
        </label>
        <label>Favorite civilization
          <FavoriteCivSelect v-model="draft.favorite" :options="favorites" placeholder="No favorite" />
        </label>
        <label>Custom flair
          <input v-model="draft.flair" maxlength="80" placeholder="A rallying cry for your civ">
        </label>
        <fieldset>
          <legend>Shared profile</legend>
          <p>Choose which sections appear in the replay directory. This preview stays private.</p>
          <label v-for="[key, title, description] in visibilityOptions" :key="key" class="permission">
            <input type="checkbox" v-model="draft.visible[key]">
            <span>{{ title }}<small>{{ description }}</small></span>
          </label>
        </fieldset>
        <div class="lab-actions">
          <button type="submit" class="primary" :disabled="saving || !changed || !draft.name.trim()">{{ saving ? 'Saving…' : 'Save profile' }}</button>
          <button v-if="changed" type="button" :disabled="saving" @click="reset">Discard changes</button>
          <small v-else><ReaderIcon :name="listed ? 'eye' : 'eyeOff'" :size="16" /> {{ listed ? 'Shared locally' : 'Only me' }}</small>
        </div>
      </form>

      <section v-if="stats && (stats.team.length || stats.scores.length || (!shared && !seasonOver))" class="draft">
        <div class="lab-line">
          <h3>Fantasy Draft</h3>
          <strong v-if="stats.scores.length">{{ stats.total }} pts</strong>
        </div>
        <template v-if="stats.scores.length">
          <table v-if="stats.team.length" aria-label="Points by civilization">
            <thead>
              <tr>
                <th scope="col">Team</th>
                <th v-for="week in stats.scores" :key="week.number" scope="col">Ep. {{ week.number }}</th>
                <th scope="col">Total</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in stats.team" :key="row.name">
                <th scope="row"><span><FavoriteCivIcon :civ="row.name" />{{ row.name }}</span></th>
                <td v-for="{ number } in stats.scores" :key="number">
                  <abbr v-if="row.weeks[number]?.captain" title="Captain (double points)" aria-label="Captain">C</abbr>
                  {{ row.weeks[number]?.points ?? '—' }}
                </td>
                <td>{{ row.total }}</td>
              </tr>
            </tbody>
          </table>
          <p v-else>{{ stats.scores.map(s => 'Ep. ' + s.number + ', ' + s.points + ' pts').join('  /  ') }}</p>
          <p v-if="stats.captains"><abbr title="Captain">C</abbr> Captain points count twice ({{ stats.bonus > 0 ? '+' : '' }}{{ stats.bonus }} pts included).</p>
          <p v-if="stats.scores.some(w => w.pending)">Points may change when rankings come out.</p>
        </template>
        <p v-else-if="!team.length">Optional season game. Draft three civilizations and follow their score across episodes. Your lineup carries over each week.</p>
        <p v-else>Points appear when the episode is released.</p>
        <template v-if="!shared && !seasonOver && stage % 2 === 0">
          <div v-if="team.length" class="lineup">
            <b>Episode {{ episodes[active].number }} team</b>
            <span v-for="civ in team" :key="civ">
              <FavoriteCivIcon :civ="civ" /> {{ civ }}
              <abbr v-if="captain === civ" title="Captain (double points)" aria-label="Captain">C</abbr>
            </span>
          </div>
          <button @click="emit('navigate','Fantasy Draft',active)">
            {{ !team.length ? 'Join Fantasy Draft' : captain ? 'Review team' : 'Choose captain' }} <ReaderIcon name="next" />
          </button>
        </template>
      </section>

      <section v-if="sections.history" class="history">
        <h3>Participation</h3>
        <div v-for="row in sections.history" :key="row.index" class="lab-line">
          <b>Episode {{ row.number }}</b>
          <span>{{ [row.drafted && 'Fantasy Draft', row.votes && 'Weekly vote'].filter(Boolean).join(', ') }}</span>
        </div>
        <p v-if="sections.voted">Voted in the Community Awards</p>
        <p v-else-if="!sections.history.length">No activities entered yet.</p>
        <button v-if="!shared && !seasonOver && stage % 2" @click="emit('navigate','Weekly Ballot',active)">Weekly vote <ReaderIcon name="next" /></button>
      </section>

      <section v-if="tileCount || sections.bylines?.length || (shared && sections.tiles)" class="credits">
        <h3>Contributor credits</h3>
        <details v-if="tileCount">
          <summary>{{ tileCount }} credited map {{ tileCount === 1 ? 'tile' : 'tiles' }} in this replay</summary>
          <router-link v-for="c in sections.tiles" :key="c.tile + c.note"
            :to="{ path: '/community-tile-map/', query: { episode: mapEpisode, tile: c.tile } }" target="_blank" rel="noopener">
            {{ c.note }}, {{ c.tile }} <ReaderIcon name="outside" />
          </router-link>
        </details>
        <router-link v-for="credit in sections.bylines" :key="credit.episode" :to="sceneLink(credit.episode)" target="_blank" rel="noopener">
          Narrated Episode {{ credit.episode }}, {{ credit.byline }} <ReaderIcon name="outside" />
        </router-link>
        <p v-if="!tileCount && !sections.bylines.length">No credits yet.</p>
      </section>
      <div v-if="!shared" class="markets">
        <RankingHistory v-if="myRankings" :stage="stage" />
        <slot />
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import RankingHistory from '../labs/RankingHistory.vue';
import { getEntry, rosterFor } from './seasonGame.mjs';
import { finale } from './week.mjs';
import { competitors, episodes, sceneLink } from './seasonData.mjs';
import { isListed, ownProfile, profileSections, visibilityOptions } from './readerSeason.mjs';
import FavoriteCivIcon from '../account/FavoriteCivIcon.vue';
import FavoriteCivSelect from '../account/FavoriteCivSelect.vue';
import ReaderIcon from '../albums/ReaderIcon.vue';

const props = defineProps({ state: Object, stage: Number, id: String, index: Number, save: Function });
const emit = defineEmits(['edited', 'navigate']);
const visiting = ref(''), preview = ref(false), saving = ref(false), editing = ref(false);
const directory = computed(() => Object.entries(props.state.players).filter(([id, p]) => id !== props.id && isListed(p.visible)));
watch(directory, list => {
  if (visiting.value && !list.some(([id]) => id === visiting.value)) visiting.value = '';
});

// Keep the local draft separate from any profile opened in the directory.
const me = computed(() => props.state.players[props.id]);
const favorites = computed(() => [...new Set([...competitors, me.value.favorite].filter(Boolean))]);
const saved = computed(() => JSON.stringify({
  name: me.value.name, favorite: me.value.favorite, flair: me.value.flair, visible: me.value.visible,
}));
const draft = ref({});
function reset() { draft.value = JSON.parse(saved.value); }
watch(saved, reset, { immediate: true });
const changed = computed(() => JSON.stringify(draft.value) !== saved.value);
watch(changed, value => emit('edited', 'Profile', value));
async function saveProfile() {
  if (saving.value || !changed.value) return;
  saving.value = true;
  try {
    const ok = await props.save({ type: 'profile', ...draft.value }, 'Profile saved in this browser.');
    if (ok) reset();
  } finally {
    saving.value = false;
  }
}

const player = computed(() => props.state.players[visiting.value || props.id]);
const identity = computed(() => visiting.value ? player.value : draft.value);
const shared = computed(() => preview.value || Boolean(visiting.value));
const route = useRoute(), router = useRouter();
const myRankings = computed(() => props.id === 'reader' || props.id?.startsWith('account:'));
const historyOnly = computed(() => myRankings.value && !shared.value && route.query.view === 'rankings');
function switchHistory(show) {
  router.push({ path:route.path, query:{ ...route.query, view:show ? 'rankings' : undefined } });
}
const listed = computed(() => isListed(identity.value.visible));
const sections = computed(() => shared.value
  ? profileSections(props.state, props.stage, visiting.value || props.id, identity.value.visible)
  : ownProfile(props.state, props.stage, props.id));
const stats = computed(() => sections.value.stats);
const mapEpisode = computed(() => episodes.findLast((ep, i) => props.stage > 2 * i)?.number ?? episodes[0].number - 1);
const tileCount = computed(() => new Set(sections.value.tiles?.map(c => c.tile)).size);
const seasonOver = computed(() => finale(props.stage));
const active = computed(() => Math.min(episodes.length - 1, Math.floor(props.stage / 2)));
const team = computed(() => rosterFor(me.value, active.value));
const captain = computed(() => getEntry(me.value, active.value).captain);
</script>

<style scoped>
.profile-head { margin-bottom:1rem; }
.profile-head .play-heading { margin:0; }
.profile-head .directory { display:flex; flex-wrap:wrap; gap:.6rem; align-items:center; }
.directory span { position:relative; max-width:100%; }
.directory span::after {
  content:""; position:absolute; inset-inline-end:.95rem; top:calc(50% - .4rem); width:.55rem; height:.55rem;
  border:solid var(--field-label-color); border-width:0 .16rem .16rem 0; transform:rotate(45deg); pointer-events:none;
}
.directory select { width:auto; max-inline-size:min(100%,19rem); padding-inline-end:2.35rem; }
.preview-note { margin-bottom:1rem; background:var(--lab-soft); border-radius:.65rem; padding:.8rem 1rem; }
.profile-layout { display:grid; grid-template-columns:minmax(0,1.3fr) minmax(19rem,1fr); column-gap:clamp(1rem,3cqi,2rem); grid-template-rows:auto auto auto auto 1fr; align-items:start; margin-bottom:1.5rem; }
.profile-layout.shared { display:block; max-width:42rem; margin:auto; }
.identity { display:flex; align-items:center; gap:1rem; overflow-wrap:anywhere; padding-block:.55rem; }
.identity :deep(.favorite-civ-icon), .identity > svg { flex:none; width:clamp(3.5rem,7cqi,5rem); }
.reader-profile h3, .profile-editor legend { font-size:1.2rem; font-weight:700; margin:0; line-height:1.25; }
.reader-profile .identity h3 { font-size:clamp(1.42rem,3cqi,2rem); letter-spacing:-.02em; }
.identity b, .draft strong { color:var(--field-label-color); }
.identity p { margin:.15rem 0 0; }
.profile-layout section { grid-column:1; margin-top:1.2rem; padding-top:1rem; border-top:var(--lab-rule); }
.profile-layout section p { color:var(--color-text-muted); margin:.55rem 0 0; }
.profile-layout section button { margin-top:.75rem; }
.draft strong { font-size:1.45rem; }
.lineup { display:flex; flex-wrap:wrap; gap:.65rem 1rem; margin:.8rem 0 .3rem; }
.lineup b { width:100%; }
.lineup span { display:inline-flex; gap:.35rem; align-items:center; }
.markets { grid-area:5 / 1; min-width:0; }
.markets:empty { display:none; }
.draft table { display:table; width:100%; margin:.5rem 0; border-collapse:collapse; font-variant-numeric:tabular-nums; }
.draft table :is(th,td) { padding:.5rem .3rem; border:0; text-align:right; white-space:nowrap; }
.draft table tr { border:0; border-bottom:var(--lab-rule); background:none; }
.draft table th:first-child { padding-left:0; text-align:left; white-space:normal; }
.draft table tr > :last-child { padding-right:0; font-weight:700; }
.draft table thead th { font-size:.9rem; color:var(--color-text-muted); }
.draft table th span { display:flex; gap:.5rem; align-items:center; }
.draft table :deep(.favorite-civ-icon) { width:1.9rem; }
.draft abbr { display:inline-block; text-decoration:none; color:var(--field-label-color); border:1px solid; border-radius:50%; font-size:.72rem; line-height:1.35; width:1.35em; text-align:center; font-weight:700; vertical-align:.1rem; }
.draft p { font-size:.94rem; }
.history .lab-line { gap:.4rem; padding-top:.65rem; }
.credits a { display:flex; align-items:center; gap:.35rem; width:fit-content; font-weight:700; min-height:44px; }
.reader-profile .edit-toggle { display:none; }
.reader-profile .profile-editor { grid-area:1 / 2 / 6 / 3; display:grid; grid-template-columns:minmax(0,1fr); gap:1rem; }
.reader-profile fieldset { padding:0; border:0; min-width:0; margin:0; }
.profile-editor legend { padding:0; }
.profile-editor fieldset p, .permission small { display:block; font-weight:400; color:var(--color-text-muted); line-height:1.45; text-wrap:pretty; }
.profile-editor fieldset p { margin:.5rem 0 .65rem; font-size:.93rem; }
.profile-editor .permission { display:flex; align-items:start; gap:.7rem; padding:.75rem 0; cursor:pointer; border-top:var(--lab-rule); }
.permission input { margin:.15rem 0 0; }
.permission small { margin-top:.2rem; }
@container activity (max-width:46rem) {
  .profile-layout { display:block; }
  .reader-profile .profile-editor { margin-top:.8rem; }
  .reader-profile .edit-toggle { display:flex; margin:.8rem 0; width:100%; justify-content:start; color:var(--field-label-color); }
  .edit-toggle svg:last-child { margin-left:auto; }
  .reader-profile .profile-editor:not(.editing) { display:none; }
}
@container activity (max-width:25rem) {
  .profile-head .directory { width:100%; }
  .directory span { flex:1; min-width:0; }
  .directory select { width:100%; max-width:100%; }
  .draft table { font-size:.9rem; }
  .draft table th span { overflow-wrap:anywhere; }
  .draft table thead th { font-size:.83rem; }
  .draft table :is(th,td) { padding-inline:.18rem; }
  .draft table :deep(.favorite-civ-icon) { width:1.5rem; }
  .draft table th span { gap:.3rem; }
}
</style>
