<template>
  <router-link class="rank-result" :class="{ spotlight }" :to="story?.to || board.to" data-score="rankings">
    <span class="supporter-eyebrow">S5, Episode {{ story?.episode ?? board.episode }}, Rankings</span>
    <strong>{{ headline }}</strong>
    <template v-if="story">
      <span class="gaps">
        <span class="community"><b>{{ story.community }}</b> Community</span>
        <span class="official"><b>{{ story.official }}</b> Power rankers</span>
      </span>
      <small>Average gap in places (0 is a perfect match)</small>
      <span v-if="story.biggest" class="biggest">
        <FavoriteCivIcon :civ="story.biggest"/>
        <span>You ranked <b>{{ story.biggest }}</b> {{ Math.abs(story.gap) }}
          {{ Math.abs(story.gap) === 1 ? 'place' : 'places' }} {{ story.gap > 0 ? 'higher' : 'lower' }} than the power rankers.</span>
      </span>
    </template>
    <div v-if="!story && !board.leader && board.podium?.length" class="podium">
      <span v-for="(name,i) in board.podium" :key="name"><b>#{{ i + 1 }}</b> <FavoriteCivIcon :civ="name"/> {{ name }}</span>
    </div>
    <div v-if="board?.leader && (!story || spotlight)" class="leaders">
      <span v-for="row in leaders" :key="row.name" :class="row.key">
        <small>{{ row.name }}, #1</small>
        <b><FavoriteCivIcon :civ="row.civ"/>{{ row.civ }}{{ row.ties ? ' +' + row.ties : '' }}</b>
      </span>
    </div>
    <span class="link">{{ story ? 'Compare my rankings' : 'View rankings' }} <ReaderIcon name="right" :size="16" /></span>
  </router-link>
</template>
<script setup>
import { computed } from 'vue';
import FavoriteCivIcon from '../account/FavoriteCivIcon.vue';
import ReaderIcon from '../albums/ReaderIcon.vue';
const props = defineProps({ board:Object,story:Object,spotlight:Boolean });
const headline = computed(() => {
  const { story,board } = props;
  if (!story) {
    if (!board.leader) return 'The power rankers’ top three';
    if (board.ties) return 'A tie at the top of the community rankings';
    if (board.leader === board.official) return 'Both lists put ' + board.leader + ' first';
    return 'Readers and power rankers disagree on #1';
  }
  if (!story.match) return 'How you compared with the power rankers';
  if (story.match === 'Tie') return 'You were equally close to both lists';
  return 'Closer to the ' + story.match.toLowerCase() + (story.run > 1 ? ' for ' + story.run + ' weeks in a row' : '');
});
const leaders = computed(() => [
  { key:'community', name:'Community', civ:props.board.leader, ties:props.board.ties },
  { key:'official', name:'Rankers', civ:props.board.official },
].filter(row => row.civ));
</script>
<style scoped>
.rank-result { display:grid; gap:.65rem; color:var(--panel-text-color); padding:var(--gap); }
.rank-result.spotlight { padding:0; gap:1rem; }
.rank-result > strong { font-size:1.35rem; letter-spacing:-.02em; line-height:1.2; text-wrap:pretty; }
.spotlight > strong { font-size:clamp(1.5rem,3cqi,2.15rem); }
.rank-result:hover { text-decoration:none; }
.rank-result:hover .link { text-decoration:underline; }
.gaps,.leaders { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:.6rem; }
.gaps > span,.leaders > span { display:grid; gap:.15rem; font-weight:700; font-size:.94rem; line-height:1.26; }
.gaps b { font-size:1.9rem; letter-spacing:-.04em; line-height:1.1; font-variant-numeric:tabular-nums; }
.spotlight .gaps b { font-size:2.35rem; }
.gaps > span + span,.leaders > span + span { border-left:var(--lab-rule); padding-left:.85rem; }
.podium { display:grid; gap:.5rem; font-weight:700; }
.podium b { min-width:1.65rem; color:var(--mint); }
.podium span,.biggest,.leaders b,.link { display:flex; gap:.5rem; align-items:center; }
.biggest { color:var(--color-text-muted); font-size:.96rem; border-top:var(--lab-rule); padding-top:.7rem; }
.biggest :deep(.favorite-civ-icon),.leaders :deep(.favorite-civ-icon) { width:2rem; flex:none; }
.biggest b { color:var(--panel-text-color); }
.community,.link { color:var(--field-label-color); }
.link { font-weight:700; }
.official { color:var(--mint); }
.leaders small { font-weight:500; }
.leaders b { margin-top:.15rem; overflow-wrap:anywhere; }
@container lab (max-width:24rem) {
  .leaders b { align-items:flex-start; flex-direction:column; }
  .gaps > span + span,.leaders > span + span { padding-left:.6rem; }
  .gaps > span { font-size:.87rem; }
}
</style>
