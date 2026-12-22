<template>
  <div class="draft-day">
    <div class="lab-line">
      <span class="supporter-eyebrow">Fantasy Draft, Episode {{ episode }}</span>
      <time :datetime="new Date(deadline).toISOString()"><ReaderIcon name="clock" :size="16"/> Locks {{ lockTime }}</time>
    </div>
    <h2>{{ fantasy ? 'Who gets double points?' : 'Draft your first team' }}</h2>
    <p v-if="fantasy">Choose a captain for this episode. Both gains and losses double.</p>
    <p v-else>Try last week’s best trio within the 12-credit budget, or build your own. Drafting is free.</p>
    <div class="team-list" role="group" :aria-label="fantasy ? 'Choose a captain' : 'Suggested team'">
      <div v-for="name in team" :key="name" class="member" :class="{selected:captain === name}">
        <FavoriteCivIcon :civ="name"/>
        <div class="name">
          <b>{{ name }}</b>
          <small v-if="!alive.includes(name)">Eliminated, Swap available</small>
          <small v-else>{{ form[name] }} {{ form[name] === 1 ? 'pt' : 'pts' }} last week</small>
        </div>
        <span v-if="!fantasy" class="cost">{{ rosterCost([name]) }} credits</span>
        <button v-else type="button" :disabled="saving || !alive.includes(name)" :aria-pressed="captain === name"
          :aria-label="name + ' as captain'" @click="choose(name)">
          <ReaderIcon name="star" :size="17" :filled="captain === name" />
          {{ captain === name ? 'Captain ×2' : 'Captain' }}
        </button>
      </div>
    </div>
    <div v-if="fantasy" class="lab-line footer">
      <span role="status" :class="{saved:captain}">
        <template v-if="saving">Saving…</template>
        <template v-else-if="captain"><ReaderIcon name="check" />{{ captain }} saved as captain</template>
        <template v-else>{{ fantasy.swapped ? 'Swap saved' : fantasy.returning ? 'Team carried over' : 'Team saved' }}</template>
      </span>
      <router-link :to="fantasy.to">
        {{ fantasy.swapped ? 'Review swap' : fantasy.returning ? 'Make a swap' : 'Edit team' }} <ReaderIcon name="right" :size="16"/>
      </router-link>
    </div>
    <div v-else class="lab-line footer">
      <button type="button" class="primary" @click="save({type:'roster',index,names:team})" :disabled="saving">Draft this team</button>
      <router-link :to="join">Choose my own <ReaderIcon name="right" :size="16"/></router-link>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import FavoriteCivIcon from '../account/FavoriteCivIcon.vue';
import ReaderIcon from '../albums/ReaderIcon.vue';
import { draftForm, draftOptions, recommendTeam } from '../communitySeason/draftRoster.mjs';
import { living } from '../communitySeason/seasonData.mjs';
import { rosterCost } from '../communitySeason/seasonGame.mjs';

const props = defineProps({
  index:Number, stage:Number, episode:Number, deadline:Number, fantasy:Object, join:Object, saving:Boolean, save:Function,
});
const form = computed(() => draftForm(props.index,props.stage));
const alive = computed(() => living(props.index));
const team = computed(() => props.fantasy?.team ||
  recommendTeam(draftOptions(props.index,[],[]),props.index,form.value));
const captain = computed(() => props.fantasy?.captain);
const lockTime = computed(() => new Date(props.deadline).toLocaleString('en-US',{
  month:'short', day:'numeric', hour:'numeric', minute:'2-digit', timeZoneName:'short',
}));
function choose(name) {
  props.save({ type:'captain', index:props.index, value:captain.value === name ? '' : name });
}
</script>

<style scoped>
.draft-day .supporter-eyebrow { margin:0; }
.draft-day time,.member,.footer a,.footer > span,.cost { display:flex; align-items:center; gap:.42rem; }
.draft-day time,.footer > span { color:var(--color-text-muted); font-size:.91rem; }
.draft-day h2 { margin:.9rem 0 .36rem; font-size:clamp(1.48rem,4.8cqi,1.95rem); line-height:1.2; letter-spacing:-.02em; text-wrap:pretty; }
.draft-day p { margin:0 0 1.1rem; color:var(--color-text-muted); line-height:1.42; }
.team-list { border-block:var(--lab-rule); }
.member { padding:.85rem .1rem; gap:.85rem; }
.member + .member { border-top:var(--lab-rule); }
.member :deep(.favorite-civ-icon) { width:2.55rem; }
.name { display:grid; flex:1; gap:.2rem; overflow-wrap:anywhere; line-height:1.24; }
.name b { font-size:1.14rem; }
.name small { font-size:.93rem; }
.member button { color:var(--field-label-color); background:transparent; min-width:8.2rem; }
.member button[aria-pressed=true] { background:var(--accent-color); color:#171717; border-color:var(--accent-color); }
.member.selected .name b,.cost { color:var(--field-label-color); }
.cost { font-weight:700; }
.footer { margin-top:.9rem; }
.footer a { min-height:44px; font-weight:700; }
.footer > .saved { color:var(--mint); font-weight:700; }
@container activity (max-width:26rem) {
  .draft-day time { font-size:.86rem; }
  .member { gap:.55rem; }
  .member :deep(.favorite-civ-icon) { width:2rem; }
  .member button { min-width:6.3rem; padding:.4rem; font-size:.9rem; }
  .member button svg { display:none; }
  .name b { font-size:1rem; }
  .name small,.cost { font-size:.86rem; }
  .draft-day .footer { gap:.15rem .7rem; }
}
@container activity (max-width:18rem) {
  .member button { min-width:5.2rem; padding-inline:.2rem; }
  .member :deep(.favorite-civ-icon) { width:1.6rem; }
  .footer button.primary { width:100%; }
}
</style>
