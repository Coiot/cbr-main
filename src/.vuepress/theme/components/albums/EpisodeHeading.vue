<template>
  <header class="episode-heading">
    <p class="kicker">{{ heading.label || heading.edition }}</p>
    <h1 tabindex="-1" class="episode-title">{{ heading.title }}</h1>
    <div class="byline">
      <span v-if="meta.narrated_by"><ReaderIcon name="mic" :size="16" /> {{ meta.narrated_by }}</span>
      <span v-if="meta.release_date"><ReaderIcon name="calendar" :size="16" /> {{ shortDate(meta.release_date) }}</span>
      <span v-if="count"><ReaderIcon name="layers" :size="16" /> {{ count }} {{ count === 1 ? 'scene' : 'scenes' }}</span>
      <span v-if="minutes" class="duration" title="Estimated reading time"><ReaderIcon name="clock" :size="16" /> {{ minutes }} min read</span>
      <span v-if="meta.starting_turn">Starting turn {{ meta.starting_turn }}</span>
      <a v-if="meta.audio_narration" :href="meta.audio_narration" target="_blank" rel="noopener noreferrer">Audio narration</a>
      <a v-if="meta.fullvideo" :href="meta.fullvideo" target="_blank" rel="noopener noreferrer">Full in-game turns</a>
      <router-link v-if="previousMap" :to="episodeMapRoute(previousMap)"><ReaderIcon name="map" :size="16" /> Episode {{ previousMap }} map</router-link>
    </div>
    <p v-if="meta.description" class="abstract">{{ meta.description }}</p>
    <div v-if="resume || bookmark" class="return">
      <button v-if="resume" type="button" @click="$emit('go',resume)"><ReaderIcon name="book" /> Continue at Scene {{ resume }}</button>
      <button v-if="bookmark" type="button" class="bookmark" :aria-label="'Return to bookmark at Scene ' + bookmark" @click="$emit('go',bookmark)">
        <ReaderIcon name="bookmark" filled /><span>Bookmark · </span> Scene {{ bookmark }}
      </button>
    </div>
  </header>
</template>
<script setup>
import ReaderIcon from './ReaderIcon.vue';
import { shortDate } from './archiveModel.mjs';
import { episodeMapRoute } from '../../../../shared/episodeMap.mjs';
defineProps({ meta: Object, heading: Object, minutes: Number, count: Number, resume: Number, bookmark: Number, previousMap: String });
defineEmits(['go']);
</script>
<style scoped>
.episode-heading { margin: 1.65rem 0 1.55rem; }
.kicker { color: var(--field-label-color); font-size: .82rem; text-transform: uppercase; font-weight: 700; letter-spacing: .12em; margin: 0; }
.episode-title { margin: .44rem 0 .8rem; padding: 0; font-size: clamp(2rem, 3.6vw, 2.75rem); font-weight: 800; line-height: 1.14; letter-spacing: -.018em; text-wrap: balance; }
.byline, .byline span, .byline a, .return, button { display: flex; align-items: center; }
.byline { flex-wrap: wrap; gap: .55rem 1.45rem; font-size: .94rem; color: color-mix(in srgb, var(--panel-text-color) 78%, transparent); text-shadow: none; }
.byline span, .byline a { gap: .38rem; }
.byline a { color: var(--field-label-color); text-decoration: none; }
.byline a:hover { text-decoration: underline; }
.abstract { max-width: 53rem; margin: .9rem 0 0; line-height: 1.5; font-size: 1.075rem; text-wrap: pretty; }
.return { flex-wrap: wrap; gap: .8rem; margin-top: 1.1rem; }
button { min-height: 45px; border-radius: .65rem; padding: .4rem 1.1rem; gap: .55rem; border: 1px solid var(--accent-color); background: var(--accent-color); color: #181818; font: inherit; font-weight: 700; cursor: pointer; }
.bookmark { color: var(--panel-text-color); background: var(--panel-bg-color); border-color: var(--panel-border-color); }
.bookmark svg { color: var(--field-label-color); }
button:hover { filter: brightness(1.08); border-color: var(--field-label-color); }
@media(max-width: 700px) {
  .episode-heading { margin: 1.3rem 0 1rem; }
  .kicker { font-size: .74rem; }
  .episode-title { margin: .4rem 0 .68rem; font-size: 1.94rem; }
  .abstract { font-size: 1rem; margin-top: .7rem; line-height: 1.43; }
  .byline { font-size: .83rem; gap: .44rem .9rem; }
  .byline span { gap: .25rem; }
  .byline a { min-height: 36px; }
  .byline .duration, .bookmark span { display: none; }
  .return { gap: .5rem; margin-top: .85rem; }
  button { flex: 1 1 auto; padding: .4rem .6rem; justify-content: center; gap: .35rem; font-size: .92rem; }
}
</style>
