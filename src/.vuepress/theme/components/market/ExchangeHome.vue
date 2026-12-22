<template>
  <div class="exchange-home">
    <p v-if="error || offline" role="alert" class="warning">{{ error || 'Couldn’t check scheduled markets.' }}
      <button @click="$emit('retry')">Retry</button>
    </p>
    <p v-if="week.damaged" role="alert" class="warning">
      Couldn’t read your saved replay. <router-link :to="profilePath">Check replay settings</router-link>
    </p>
    <p v-if="loading" role="status">Checking releases…</p>
    <section v-else-if="week.concealed" class="panel lead">
      <h2>This week is hidden</h2>
      <p>Questions, civilizations and scores can reveal episode outcomes.</p>
      <button @click="$emit('reveal')"><ReaderIcon name="eye"/> Show this week</button>
    </section>
    <div v-else class="weekly-layout">
      <div class="focus">
        <section class="panel lead" :data-feature="week.feature">
          <WeeklyBallot v-if="week.feature === 'vote'" :key="season.start + ':' + reader + ':' + week.index"
            compact :state="season" :stage="week.stage" :index="week.index" :id="reader" :save="save" />
          <WeeklyRankingResult v-else-if="week.feature === 'results'" :story="week.story" :board="week.community" spotlight />
          <WeeklyFantasy v-else-if="week.feature === 'fantasy'" :index="week.index" :stage="week.stage"
            :episode="week.episode" :deadline="week.deadline" :fantasy="week.fantasy" :join="week.join"
            :save="save" :saving="saving" />
          <template v-else-if="week.feature === 'finale'">
            <div class="lab-line">
              <span class="supporter-eyebrow">Season 5, Community Awards</span>
              <time v-if="week.deadline" :datetime="iso(week.deadline)">Until {{ date(week.deadline) }}</time>
            </div>
            <h2>{{ finaleHeading }}</h2>
            <div class="lab-actions">
              <router-link class="primary" :to="week.finale.awards">{{ week.finale.label }} <ReaderIcon name="next"/></router-link>
              <router-link :to="week.finale.recap">My season recap <ReaderIcon name="right"/></router-link>
            </div>
          </template>
          <template v-else-if="pick">
            <div class="lab-line">
              <span class="supporter-eyebrow">Featured prediction</span>
              <time v-if="pick.deadline" :datetime="iso(pick.deadline)"><ReaderIcon name="clock" :size="16"/> Pick by {{ date(pick.deadline) }}</time>
              <small v-else>Season 5 replay</small>
            </div>
            <h2 id="featured-question">{{ pick.question }}</h2>
            <ExchangeChoices question-id="featured-question" :pick="pick.pick" :disabled="saving" @pick="choose"/>
            <div class="lab-line receipt">
              <span v-if="saving" role="status">Saving…</span>
              <span v-else-if="pick.pick" class="saved" role="status"><ReaderIcon name="check"/> Pick saved, {{ pick.pick }}</span>
              <small v-else>You can change your free pick until {{ pick.local ? 'you finish the episode' : 'picks close' }}</small>
              <router-link :to="pick.to">{{ (pick.local || pick.canTrade) && pick.pick ? 'Trade on this question' : 'More markets' }} <ReaderIcon name="right" :size="16"/></router-link>
            </div>
          </template>
          <template v-else>
            <span class="supporter-eyebrow">Between episodes</span>
            <h2>{{ week.locked ? 'Picks are locked for Episode ' + week.locked : 'Waiting for the next release' }}</h2>
            <router-link :to="marketPath + '?view=markets'">View markets <ReaderIcon name="right"/></router-link>
          </template>
        </section>
        <div v-if="week.finale && week.feature !== 'finale'" class="lab-line finale-links">
          <router-link :to="week.finale.awards">Season 5 winners <ReaderIcon name="right"/></router-link>
          <router-link :to="week.finale.recap">My season recap <ReaderIcon name="right"/></router-link>
        </div>
        <router-link v-if="week.rankings.editing" class="extra" :to="week.rankings.to">
          <ReaderIcon name="list" :size="22"/>
          <span>
            <b>{{ week.rankings.submitted ? 'Your ranking is in' : 'Rank the civilizations' }}</b>
            <small>Episode {{ week.rankings.episode }}, {{ week.rankings.submitted ? 'Review your ballot' : 'Submit a top five or the full roster' }}</small>
          </span>
          <ReaderIcon name="right"/>
        </router-link>
        <router-link v-if="pick && (!pick.local || pick.episode === week.episode) && (week.feature === 'fantasy' || (week.feature === 'results' && !pick.pick))" class="extra" :to="pick.to">
          <ReaderIcon name="compass" :size="22"/>
          <span><b>{{ pick.pick ? 'You picked ' + pick.pick : 'Predict Episode ' + pick.episode }}</b>
            <small>Season {{ pick.season }}{{ pick.local ? ' replay' : '' }}, {{ pick.deadline ? 'Picks close ' + date(pick.deadline) : 'Open markets' }}</small>
          </span>
          <ReaderIcon name="right"/>
        </router-link>
        <template v-if="week.feature !== 'fantasy'">
          <router-link v-if="week.fantasy" :to="week.fantasy.to" class="extra lineup">
            <ReaderIcon name="star" :size="22"/>
            <span><b>Fantasy Draft</b><small><template v-if="pick && !pick.local && week.feature === 'prediction'">S5 replay, </template>{{ week.fantasy.detail }}</small></span>
            <span class="team"><FavoriteCivIcon v-for="name in week.fantasy.team" :key="name" :civ="name" :title="name"/></span>
            <ReaderIcon name="right"/>
          </router-link>
          <router-link v-else-if="week.join" :to="week.join" class="extra join">
            <ReaderIcon name="star" :size="22"/>
            <span><b>Fantasy Draft</b>
              <small>In the S5 replay, draft three civilizations for free. Pick a captain for double points.</small>
            </span>
            <ReaderIcon name="right"/>
          </router-link>
          <router-link v-else-if="week.followDraft && week.vote" :to="week.followDraft" class="extra">
            <ReaderIcon name="star" :size="22"/>
            <span><b>Fantasy Draft</b><small>See who scored in Episode {{ week.episode }}</small></span>
            <ReaderIcon name="right"/>
          </router-link>
        </template>
      </div>

      <aside class="panel highlights" aria-labelledby="highlights">
        <div class="lab-line">
          <h2 id="highlights">{{ hasScores ? (pick && !pick.local && week.feature === 'prediction' ? 'Recent results' : 'Last week') : 'On the Cylinder' }}</h2>
          <router-link v-if="week.story" :to="rankingProfile">My history <ReaderIcon name="right" :size="15"/></router-link>
        </div>
        <WeeklyRankingResult v-if="showBoard" :story="week.story" :board="week.community"/>
        <router-link v-for="item in week.scores" :key="item.id" :to="item.to" class="result" :data-score="item.id">
          <span><small>{{ item.season ? 'S' + item.season + ', ' : '' }}Ep. {{ item.episode }}, {{ item.title }}</small>
            <b>{{ item.detail }}</b>
          </span>
          <strong><FavoriteCivIcon v-if="item.civ" :civ="item.civ"/>{{ item.value }}</strong>
          <ReaderIcon name="right" :size="16"/>
        </router-link>
        <router-link v-if="showWinner" class="result" :to="week.winner.to">
          <span><small>Ep. {{ week.winner.episode }}, {{ week.winner.label }}</small><b>{{ week.winner.names.join(' & ') }}</b></span>
          <ReaderIcon name="right" :size="16" />
        </router-link>
        <p v-if="week.pending">Episode {{ week.pending }} picks are locked. Results are being checked.</p>
        <template v-if="!hasScores && !showBoard && !showWinner && !week.pending">
          <p v-if="week.feature === 'results'">Your weekly ranking comparisons are saved in your reader profile.</p>
          <p v-else>After each release, see how your picks did and where readers disagreed with the power rankers.</p>
          <router-link class="browse" :to="week.feature === 'results' ? rankingProfile : week.rankings.to">
            {{ week.feature === 'results' ? 'Ranking history' : 'Explore rankings' }} <ReaderIcon name="right"/>
          </router-link>
        </template>
      </aside>
    </div>

    <ExchangeDialog v-if="help" title="This week" kicker="Cylinder Exchange" @dismiss="$emit('dismiss')">
      <template #mark><ReaderIcon name="calendar" :size="25"/></template>
      <div class="instructions">
        <h3>Before release</h3>
        <p>Answer a prediction here or open Markets for more. Making a pick is always free. You can also trade play credits on the same question.</p>
        <h3>After release</h3>
        <p>Vote for one civilization. The question changes each episode. If you want to help rank the field, submit a top five or full list in Rankings.</p>
        <h3>When voting closes</h3>
        <p>See the winner and compare your picks with other readers and the power rankers. Your reader profile keeps your season history.</p>
        <h3>Fantasy Draft day</h3>
        <p>The day after the ranking comparison, draft three civilizations here or choose a captain for double points. Joining is optional. Your team carries over with one swap available each week. Make changes until release.</p>
        <small>Season 5 uses simulated votes and a local replay clock. Scheduled picks and trades close together before the next release.</small>
      </div>
    </ExchangeDialog>
  </div>
</template>
<script setup>
import { computed } from 'vue';
import { marketPath, weekLocation } from '../communitySeason/week.mjs';
import { rankingProfile } from '../labs/rankingRecord.mjs';
import WeeklyBallot from '../communitySeason/WeeklyBallot.vue';
import ReaderIcon from '../albums/ReaderIcon.vue';
import FavoriteCivIcon from '../account/FavoriteCivIcon.vue';
import ExchangeDialog from './ExchangeDialog.vue';
import ExchangeChoices from './ExchangeChoices.vue';
import WeeklyFantasy from './WeeklyFantasy.vue';
import WeeklyRankingResult from './WeeklyRankingResult.vue';

const props = defineProps({ week:Object, season:Object, reader:String, save:Function, loading:Boolean, offline:Boolean, saving:Boolean, error:String, help:Boolean });
const emit = defineEmits(['dismiss','retry','reveal','pick']);
const pick = computed(() => props.week.pick);
const profilePath = weekLocation('Profile',0);
const showBoard = computed(() => props.week.feature !== 'results' && (props.week.story || props.week.community));
const hasScores = computed(() => !!props.week.scores.length || (showBoard.value && props.week.story));
const showWinner = computed(() => props.week.winner && !props.week.vote && !props.week.scores.some(s => s.id === 'ballot'));
const finaleHeading = computed(() => ['Nominate your favorite moments','Vote for the season’s best','See the winners and settle any ties','The season winners are in'][props.week.stage-4]);
const iso = time => new Date(time).toISOString();
const date = time => new Date(time).toLocaleString('en-US',{ month:'short', day:'numeric', hour:'numeric', minute:'2-digit', timeZoneName:'short' });
function choose(side) {
  if (pick.value.local) props.save({type:'pick',side});
  else emit('pick',pick.value.number,side);
}
</script>

<style scoped>
.exchange-home {
  --edge:color-mix(in srgb,#ad883b 55%,var(--panel-border-color));
  --gap:clamp(1rem,2cqi,1.45rem);
  --season-mint:var(--mint); --season-edge:var(--edge); --season-gold:var(--field-label-color);
}
.weekly-layout { display:grid; grid-template-columns:minmax(0,1.42fr) minmax(0,1fr); align-items:start; gap:clamp(1rem,2.8cqi,2rem); padding-top:.25rem; }
.panel { background:var(--panel-bg-color); border:1px solid var(--edge); border-radius:.9rem; }
.lead { padding:clamp(1rem,2.7cqi,1.8rem); border-top:3px solid var(--field-label-color); container:activity / inline-size; }
.lead h2 { line-height:1.22; font-size:clamp(1.4rem,4.8cqi,1.9rem); text-wrap:pretty; margin:1.05rem 0 1.4rem; letter-spacing:-.02em; }
.lead p { margin-bottom:1rem; }
time,.saved,.result,.extra,.team,.result strong,.lab-line a,.lead .lab-actions a,.lead > a:not(.rank-result),.browse { display:flex; align-items:center; gap:.42rem; }
.exchange-home a { font-weight:700; min-height:44px; }
.exchange-home .rank-result { font-weight:400; }
.exchange-home .supporter-eyebrow { margin:0; }
time, .receipt { color:var(--color-text-muted); font-size:.91rem; font-weight:500; }
.saved { color:var(--mint); font-weight:700; }
.receipt { margin-top:.9rem; padding-top:.65rem; border-top:var(--lab-rule); margin-bottom:-.65rem; }
.receipt a { font-size:.98rem; }
.lead a.primary { background:var(--accent-color); color:#171717; padding:.55rem 1rem; border-radius:.55rem; margin-right:.7rem; }
.finale-links { padding:.75rem 0; }
.extra { padding:1.1rem .65rem; gap:1rem; }
.extra + .extra { border-top:var(--lab-rule); }
.extra span:not(.team),.result > span { display:grid; gap:.25rem; }
.extra b,.result b { color:var(--panel-text-color); }
.extra b { font-size:1.18rem; }
.extra small,.result small { color:var(--color-text-muted); font-weight:500; line-height:1.34; }
.extra > svg,.result > svg { flex:none; }
.extra > span:nth-child(2),.result > span { flex:1; }
.extra:hover,.result:hover { background:var(--lab-soft); text-decoration:none; }
.extra.join b { color:var(--field-label-color); }
.team { gap:.2rem; }
.team :deep(.favorite-civ-icon) { width:1.9rem; }
.highlights { overflow:hidden; }
.highlights > .lab-line { padding:.8rem var(--gap); min-height:4.25rem; }
.highlights h2 { margin:0; font-size:1.48rem; letter-spacing:-.025em; }
.highlights > .lab-line a { font-size:.94rem; }
.highlights > :not(:first-child,.browse) { border-top:var(--lab-rule); }
.highlights > p,.browse { padding:var(--gap); line-height:1.48; color:var(--color-text-muted); }
.browse { padding-top:0; }
.result { padding:1rem var(--gap); gap:.75rem; line-height:1.32; }
.result strong { font-size:1.18rem; font-variant-numeric:tabular-nums; overflow-wrap:anywhere; max-width:44%; }
.result strong :deep(.favorite-civ-icon) { width:1.35rem; flex:none; }
.result b { font-size:.98rem; }
.instructions h3 { margin:1rem 0 .25rem; }
.instructions p,.instructions small { display:block; margin:0 0 .8rem; }
.warning { margin-bottom:1rem; }
@container lab (max-width:54rem) {
  .weekly-layout { grid-template-columns:minmax(0,1fr); gap:1rem; }
  .extra { padding-block:.95rem; }
}
@container lab (max-width:30rem) {
  .result { gap:.45rem; }
  .result strong { font-size:1.02rem; }
  .team { gap:0; }
  .team :deep(.favorite-civ-icon) { width:1.55rem; }
  .extra { gap:.55rem; padding-inline:.2rem; }
  .extra b { font-size:1.06rem; }
  .lead .receipt { gap:0; }
  .extra small,.result small,.receipt small { font-size:.85rem; }
}
</style>
