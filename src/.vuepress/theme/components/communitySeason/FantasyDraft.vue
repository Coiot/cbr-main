<template>
  <div class="fantasy">
    <header class="play-heading">
      <span class="supporter-eyebrow">Episode {{ ep.number }}, {{ open ? 'Before release' : pending ? 'Rankings pending' : 'Final scores' }}</span>
      <h2>Fantasy Draft</h2>
      <p v-if="open && prior.length">Your team scored {{ points(previousScore.fantasy) }} in Episode {{ ep.number - 1 }}. Keep all three or make one swap before release.</p>
      <p v-else-if="open">Draft three civilizations, then choose a captain for double points. Your 12 draft credits are separate from your Markets wallet.</p>
      <p v-else-if="pending">Event points are in. Power Rankings can still move your score by up to ten points per pick, or twenty for your captain.</p>
    </header>

    <CivPicker v-if="open" :form="form" :index="index" :prior="prior" :available="available" :selected="picks" :busy="busy"
      :ready="picks.length === 3" :changed="changed" :caption="caption"
      @pick="toggle" @undo="restore" @save="submit">
      <div class="budget" role="status">
        <span><ExchangeCoin />Budget</span>
        <span><strong>{{ 12 - cost }}</strong> / 12 credits left</span>
        <div class="meter" aria-hidden="true"><i v-for="n of 12" :key="n" :class="{ spent: n <= cost }"></i></div>
      </div>
      <div class="lineup" role="group" aria-label="Your roster">
        <button v-for="c in team" :key="c.name" type="button" :disabled="busy"
          :aria-label="'Remove ' + c.name" @click="toggle(c.name)">
          <span class="emblem" :style="rosterEmblem(c.region, c.slot)" aria-hidden="true"></span>
          <span class="name">{{ c.name }}</span>
          <small v-if="!alive.includes(c.name)">Out, 0 pts</small>
          <small v-else-if="!changed && captain === c.name" class="captained">Captain ×2</small>
          <small v-else>{{ c.cost }} credits</small>
          <ReaderIcon name="close" :size="15" />
        </button>
        <div v-for="n of 3 - team.length" :key="n" class="empty-slot">
          <span aria-hidden="true">{{ team.length + n }}</span> Open slot
        </div>
      </div>
      <div class="draft-tools">
        <small role="status">{{ hint }}</small>
        <div v-if="!prior.length && picks.length < 3" class="assist">
          <button type="button" :disabled="busy" @click="suggest(false)"><ReaderIcon name="star" :size="16" />
            {{ index ? 'Best last week' : 'Top ranked' }}
          </button>
          <button type="button" :disabled="busy" @click="suggest(true)"><ReaderIcon name="retry" :size="16" />
            {{ picks.length ? 'Fill at random' : 'Surprise me' }}</button>
        </div>
        <button type="button" v-else-if="prior.length && (swapped || picks.length < 3)" :disabled="busy" @click="picks = [...prior]">
          Restore Episode {{ episodes[index - 1].number }} team
        </button>
        <div v-if="picks.length === 3 && swapped" class="swap">
          <span>{{ outgoing }} <small>{{ points(form[outgoing] ?? 0) }}</small></span>
          <ReaderIcon name="next" />
          <span>{{ incoming }} <small>{{ points(form[incoming] ?? 0) }}</small></span>
        </div>
        <small v-if="picks.length === 3 && swapped">Episode {{ ep.number - 1 }} points before captain bonuses</small>
      </div>
      <template #captain>
        <div class="captain">
          <label :for="saved.length && !changed ? 'fantasy-captain' : undefined">Episode {{ ep.number }} captain <b>×2</b></label>
          <div class="picker" v-if="saved.length && !changed">
            <select id="fantasy-captain" :value="captain" :disabled="busy" @change="chooseCaptain">
              <option value="">No captain</option>
              <option v-for="name in saved.filter(n => alive.includes(n))" :key="name" :value="name">{{ name }}</option>
            </select>
            <ReaderIcon name="right" :size="16" />
          </div>
          <small v-if="!saved.length || changed">{{ captain && !picks.includes(captain) ? 'Saving will remove ' + captain + ' as captain.' : 'Save your roster to choose a captain for double points.' }}</small>
          <small v-else>Both gains and losses double. Changes save immediately.</small>
        </div>
        <router-link v-if="teamMarkets" class="market-link" :to="marketPath + '?view=trading&team=' + ep.number" target="_blank" rel="noopener">
          <ReaderIcon name="chart" /> View team markets <ReaderIcon name="outside" :size="15" />
        </router-link>
      </template>
    </CivPicker>

    <template v-else-if="status !== 'upcoming'">
      <p v-if="!score.roster.length && pending && episodes[index + 1]">
        When voting closes, you can draft a team for Episode {{ episodes[index + 1].number }}. See how the field scored below.
      </p>
      <p v-else-if="!score.roster.length">Follow all the civilizations in Episode {{ ep.number }} below.</p>
      <template v-else>
        <div class="total">
          <span><ReaderIcon name="star" filled />{{ pending ? 'Provisional' : 'Final' }} episode score</span>
          <strong>{{ points(score.fantasy) }}</strong>
        </div>
        <p v-if="impact" class="impact">
          <ReaderIcon name="chart" />
          <span>Before captain bonuses, <b>{{ impact.added }}</b> {{ impactText }} <b>{{ impact.removed }}</b>{{ pending ? ' so far' : '' }}.</span>
        </p>
        <div class="score-grid">
          <article v-for="{ name, points: earned, total, civ, events } in rows" :key="name">
            <div class="contribution">{{ captain === name ? 'Captain ×2' : civ.cost + ' credits' }}<span v-if="total === best">, Top scorer</span></div>
            <div class="team-head">
              <span class="emblem" :style="rosterEmblem(civ.region,civ.slot)" aria-hidden="true"></span>
              <h3>{{ name }}</h3>
              <strong>{{ points(total) }}</strong>
            </div>
            <dl>
              <div><dt>{{ earned.survival ? 'Survived' : alive.includes(name) ? 'Eliminated' : 'Already out' }}</dt><dd>{{ signed(earned.survival) }}</dd></div>
              <div v-for="(label,key) in eventLabels" :key="key"><dt>{{ label }}</dt><dd>{{ signed(earned[key]) }}</dd></div>
              <div>
                <dt>Rankings <template v-if="!pending && alive.includes(name)">#{{ civ.ranks[index] }} → #{{ civ.ranks[index + 1] }}</template></dt>
                <dd>{{ pending && alive.includes(name) ? 'Pending' : signed(earned.ranks) }}</dd>
              </div>
              <div v-if="captain === name"><dt>Captain bonus</dt><dd>{{ signed(total / 2) }}</dd></div>
            </dl>
            <router-link v-for="[kind, ,target,scene] in events" :key="kind+target" :to="sceneLink(ep.number,scene)" target="_blank" rel="noopener">
              {{ verbs[kind] }} {{ target }}, Scene {{ scene }} <ReaderIcon name="outside" :size="14" />
            </router-link>
          </article>
        </div>
      </template>
      <router-link v-if="teamMarkets" class="market-link" :to="marketPath + '?view=trading&team=' + ep.number" target="_blank" rel="noopener">
        <ReaderIcon name="chart" /> View team markets <ReaderIcon name="outside" :size="15" />
      </router-link>
      <details class="sources" :open="!score.roster.length">
        <summary>All {{ results.length }} fantasy scores</summary>
        <small>Scores exclude captain bonuses.{{ pending ? ' Rankings are still pending.' : '' }}</small>
        <div class="results" role="region" tabindex="0" aria-label="All fantasy scores">
          <div class="result labels">
            <span>Civilization</span><span>Events</span><span>PR</span><span>Total</span>
          </div>
          <div v-for="row in results" :key="row.name" class="result" :class="{ mine:saved.includes(row.name) }">
            <span>
              <span class="emblem" :style="rosterEmblem(row.civ.region,row.civ.slot)" aria-hidden="true"></span>
              {{ row.name }}<ReaderIcon v-if="saved.includes(row.name)" name="check" :size="15" />
            </span>
            <span>{{ signed(row.total - row.points.ranks) }}</span>
            <span>{{ pending ? '–' : signed(row.points.ranks) }}</span>
            <strong>{{ row.total }}</strong>
          </div>
        </div>
      </details>
      <details class="sources">
        <summary>Scoring events in Episode {{ ep.number }}</summary>
        <router-link v-for="[kind, name, target, scene] in scoringEvents" :key="kind+name+target"
          :to="sceneLink(ep.number,scene)" target="_blank" rel="noopener">
          {{ name }} {{ verbs[kind].toLowerCase() }} {{ target }}, Scene {{ scene }} <ReaderIcon name="outside" :size="15" />
        </router-link>
        <router-link v-if="!pending" :to="prLink(ep.number)" target="_blank" rel="noopener">
          Official Power Rankings <ReaderIcon name="outside" :size="15" />
        </router-link>
      </details>
    </template>

    <details class="rules">
      <summary>How scoring works</summary>
      <p>Each civilization earns 1 point for surviving, 2 per distinct city captured (up to five cities), 3 per world wonder and 4 per elimination it causes. This replay scores a selection of events from the album.</p>
      <p>Gain or lose a point per place through five, then one per two additional places, rounding up. Rank points stop at ±10. A civilization eliminated in an earlier episode stays on your roster and earns zero until you swap it out.</p>
      <p>Choose one captain from your saved team each episode. Their entire score doubles, even if it’s negative. You can change or clear the captain before release.</p>
      <p>Prices use Episode 34 Power Rankings. The top six cost 6 credits each, places 7–21 cost 4, and everyone else costs 2. Move shows the change in rank since the previous rankings.</p>
      <p>Suggested teams keep your choices. Top ranked fills the open slots with the best combined rank within budget. Once an episode has scored, Best last week uses its fantasy points instead.</p>
      <p>Everyone can draft the same civilizations. Save before release to lock in your three picks. Next episode, your team carries over and you can make one swap within the same 12 credits.</p>
    </details>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import ReaderIcon from '../albums/ReaderIcon.vue';
import ExchangeCoin from '../market/ExchangeCoin.vue';
import { emblems as marketEmblems } from '../market/exchange.mjs';
import { rosterEmblem } from '../voting/rosterEmblem.js';
import CivPicker from './CivPicker.vue';
import { draftOptions, draftForm, draftResults, recommendTeam, swapImpact } from './draftRoster.mjs';
import { marketPath } from './week.mjs';
import { episodes, field, living, prLink, sceneLink } from './seasonData.mjs';
import { episodeScore, getEntry, phase, rosterCost, rosterFor } from './seasonGame.mjs';

const props = defineProps({ state:Object, stage:Number, index:Number, id:String, save:Function });
const emit = defineEmits(['edited']);
const ep = computed(() => episodes[props.index]);
const status = computed(() => phase(props.stage, props.index));
const open = computed(() => status.value === 'picks');
const pending = computed(() => status.value === 'ballot');
const alive = computed(() => living(props.index));
const player = computed(() => props.state.players[props.id]);
const form = computed(() => draftForm(props.index,props.stage));
const previousScore = computed(() => props.index && episodeScore(player.value,props.index - 1,props.stage));
const impact = computed(() => swapImpact(player.value,props.index,props.stage));
const impactText = computed(() => {
  const delta = impact.value.difference;
  if (!delta) return 'matched the score of';
  return 'scored ' + points(Math.abs(delta)) + (delta > 0 ? ' more than' : ' less than');
});
const saved = computed(() => rosterFor(player.value, props.index));
const captain = computed(() => getEntry(player.value, props.index).captain || '');
const prior = computed(() => props.index ? rosterFor(player.value, props.index - 1) : []);
const carried = computed(() => prior.value.length && !getEntry(player.value, props.index).roster);
const busy = ref(false), picks = ref([]);
function restore() { picks.value = [...saved.value]; }
watch(() => JSON.stringify([props.id,props.index,...saved.value]), restore, { immediate:true });
const changed = computed(() => open.value && (picks.value.length !== saved.value.length ||
  picks.value.some(name => !saved.value.includes(name))));
const teamMarkets = computed(() => (props.id === 'reader' || props.id.startsWith('account:')) && status.value !== 'upcoming' &&
  !changed.value && saved.value.some(name => Object.hasOwn(marketEmblems, name)));
watch(changed, value => emit('edited', 'Fantasy Draft', value));

const civ = name => field.find(c => c.name === name);
const team = computed(() => picks.value.map(civ));
const cost = computed(() => rosterCost(picks.value));
const options = computed(() => draftOptions(props.index, prior.value, picks.value));
const available = computed(() => new Set(options.value.flat()));
const incoming = computed(() => picks.value.find(name => !prior.value.includes(name)));
const outgoing = computed(() => prior.value.find(name => !picks.value.includes(name)));
const swapped = computed(() => !!prior.value.length && !!incoming.value);
const caption = computed(() => {
  if (changed.value || !saved.value.length) return saved.value.length ? 'Update roster' : 'Save roster';
  return carried.value ? 'Roster carried over' : 'Roster saved';
});
const hint = computed(() => {
  if (picks.value.length === 3) {
    const out = picks.value.find(name => !alive.value.includes(name));
    if (out) return out + ' is out. Select it to free up a slot.';
    if (swapped.value) return 'One swap used. You can revise it until release.';
    if (changed.value) return 'Ready to save. You can edit until release.';
    return 'Select a pick to remove it.';
  }
  if (swapped.value) return 'One swap used. Restore a previous pick.';
  if (picks.value.length === 2) {
    const count = alive.value.filter(name => available.value.has(name) && !picks.value.includes(name)).length;
    if (!count) return 'Restore the previous team or choose another swap.';
    return count + (count === 1 ? ' choice fits' : ' choices fit') + ' the last slot.';
  }
  if (picks.value.length) {
    const choices = field.filter(c => alive.value.includes(c.name) && available.value.has(c.name) && !picks.value.includes(c.name));
    if (!choices.length) return 'Restore your previous picks to try another swap.';
    const max = Math.max(...choices.map(c => c.cost));
    return 'Two slots left. Your next pick can cost up to ' + max + ' credits.';
  }
  return prior.value.length ? 'Keep two of your previous picks.' : 'Pick your own team or try a suggested lineup.';
});
function toggle(name) {
  picks.value = picks.value.includes(name) ? picks.value.filter(c => c !== name) : [...picks.value,name];
}
function suggest(random) {
  const teams = options.value;
  if (teams.length) picks.value = random ? teams[Math.floor(Math.random() * teams.length)]
    : recommendTeam(teams,props.index,form.value);
}
async function submit() {
  busy.value = true;
  try { await props.save({ type:'roster', names:[...picks.value] }, 'Fantasy roster saved.'); }
  finally { busy.value = false; }
}

async function chooseCaptain(event) {
  const select = event.target;
  busy.value = true;
  try {
    const value = select.value;
    await props.save({ type:'captain', value }, value ? value + ' is your captain.' : 'Captain cleared.');
  } finally {
    select.value = captain.value;
    busy.value = false;
  }
}

const score = computed(() => episodeScore(player.value, props.index, props.stage));
const results = computed(() => draftResults(props.index,props.stage).map(row => ({ ...row, civ:civ(row.name) })));
const best = computed(() => Math.max(...score.value.roster.map(row => row.total)));
const eventLabels = { captures:'Captures', wonders:'Wonders', eliminations:'Eliminations' };
const verbs = { capture:'Captured', wonder:'Built', elimination:'Eliminated' };
const scoringEvents = computed(() => ep.value.events.filter(([kind]) => Object.hasOwn(verbs, kind)));
const rows = computed(() => score.value.roster.map(row => ({
  ...row, civ:civ(row.name), events:scoringEvents.value.filter(([,name]) => name === row.name),
})));
const points = n => n + (Math.abs(n) === 1 ? ' pt' : ' pts');
const signed = n => n > 0 ? '+' + n : n;
</script>

<style scoped>
.fantasy { font-variant-numeric:tabular-nums; }
.budget, .budget span, .total, .total span, .team-head, dl div, .captain label { display:flex; align-items:center; gap:.45rem; }
.budget, .total, dl div, .captain label { justify-content:space-between; flex-wrap:wrap; }
.budget { margin-top:.75rem; font-size:.95rem; }
.budget svg { width:1.15rem; }
.budget svg, .budget strong, .captain b, .lineup .captained { color:var(--field-label-color); }
.meter { width:100%; display:flex; gap:.2rem; }
.meter i { flex:1; height:.36rem; background:var(--panel-border-color); border-radius:.1rem; }
.meter .spent { background:var(--accent-color); }
.lineup { display:grid; gap:.45rem; margin:.9rem 0 .7rem; }
.lineup button, .empty-slot {
  display:flex; gap:.55rem; min-height:3.65rem; align-items:center; justify-content:flex-start;
  text-align:left; font-size:.95rem; border-radius:.6rem; padding:.4rem .65rem;
}
.lineup button .emblem, .empty-slot span { width:2rem; height:2rem; }
.lineup button small { margin-left:auto; flex:none; font-size:.82rem; }
.lineup button svg { color:var(--color-text-muted); }
.empty-slot { border:1px dashed var(--panel-border-color); color:var(--color-text-muted); }
.empty-slot span { display:grid; place-items:center; border:var(--lab-rule); border-radius:50%; font-size:.83rem; font-weight:700; }
.draft-tools { display:grid; gap:.6rem; }
.draft-tools small { line-height:1.35; color:var(--color-text-muted); }
.draft-tools button { font-size:.91rem; padding:.5rem .25rem; }
.assist { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:.55rem; }
.swap { display:grid; gap:.45rem; grid-template-columns:1fr auto 1fr; align-items:center; text-align:center; color:var(--field-label-color); }
.swap small { display:block; }
.captain { display:grid; gap:.4rem; padding-top:.8rem; border-top:var(--lab-rule); margin-top:.85rem; }
.captain .picker { position:relative; }
.picker svg { position:absolute; right:.7rem; top:50%; transform:translateY(-50%) rotate(90deg); color:var(--field-label-color); pointer-events:none; }
.captain select { width:100%; cursor:pointer; appearance:none; padding-right:2rem; }
.captain label { font-weight:700; }
.captain small { line-height:1.3; }
.impact { display:flex; gap:.6rem; align-items:center; }
.impact svg { color:var(--field-label-color); }
.fantasy details { border-top:var(--lab-rule); margin-top:1rem; }
.fantasy details + details { margin-top:.3rem; }
.rules p { max-width:80ch; color:var(--color-text-muted); }
.total, .empty-state { border:var(--lab-rule); background:var(--lab-soft); color:var(--field-label-color); padding:.75rem 1rem; border-radius:.7rem; font-weight:700; }
.total strong { font-size:1.25rem; }
.score-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:.8rem; margin-top:.85rem; }
.score-grid article { background:var(--panel-bg-color); border:var(--lab-rule); border-radius:.7rem; padding:1rem; overflow:hidden; }
.contribution { margin:-1rem -1rem 1rem; background:var(--lab-soft); color:var(--field-label-color); padding:.5rem 1rem; text-transform:uppercase; letter-spacing:.12em; font-size:.8rem; font-weight:700; }
.team-head { gap:.6rem; }
.team-head h3 { font-size:1.1rem; margin:0; }
.team-head strong { flex:none; margin-left:auto; color:var(--field-label-color); }
dl { margin:.65rem 0; }
dl div { padding:.35rem 0; border-top:var(--lab-rule); }
dt { color:var(--color-text-muted); font-size:.94rem; }
dd { margin:0; font-weight:700; }
.fantasy a { display:block; width:fit-content; font-size:.92rem; padding:.4rem 0; }
.results { overflow:auto; max-height:24rem; margin-top:.65rem; }
.result { display:grid; grid-template-columns:minmax(0,1fr) repeat(3,4rem); align-items:center; padding:.4rem .55rem; text-align:center; border-bottom:var(--lab-rule); font-size:.94rem; }
.result span:first-child { display:flex; gap:.5rem; align-items:center; text-align:left; }
.result .emblem { width:1.65rem; height:1.65rem; }
.result.labels { position:sticky; top:0; background:var(--panel-bg-elevated-color); color:var(--color-text-muted); font-size:.84rem; }
.result.mine { background:var(--lab-soft); color:var(--field-label-color); }
@container activity (max-width:30rem) {
  .result { grid-template-columns:minmax(0,1fr) repeat(3,3.1rem); padding-inline:.15rem; font-size:.88rem; }
  .result span:first-child { gap:.3rem; }
}
@container activity (max-width:20rem) {
  .result { grid-template-columns:minmax(0,1fr) 3.1rem 2.2rem 2.4rem; }
  .result .emblem { display:none; }
}
.fantasy a.market-link { display:flex; gap:.4rem; align-items:center; font-weight:700; margin-top:.65rem; }
@container activity (max-width:22rem) {
  .lineup button, .empty-slot { font-size:.88rem; padding-inline:.45rem; gap:.4rem; }
  .assist button { font-size:.85rem; }
}
@container activity (max-width:52rem) {
  .score-grid { grid-template-columns:minmax(0,1fr); }
}
</style>
