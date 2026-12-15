<template>
  <section class="recognition" :aria-labelledby="headingId">
    <div class="recognition-heading">
      <div>
        <h2 :id="headingId">Made possible by our supporters</h2>
        <p>Thank you to everyone keeping the cylinder spinning, including those who stay anonymous.</p>
      </div>
      <router-link class="directory" to="/supporters/">Meet the supporters <ReaderIcon name="next" /></router-link>
    </div>
    <ul v-if="credits.length">
      <li v-for="(entry, index) in credits" :key="index">
        <component :is="entry.link ? 'router-link' : 'span'" :to="entry.link || undefined" class="credit">
          <span v-if="entry.emblem" class="crest" :style="entry.emblem" aria-hidden="true"></span>
          <span v-else class="crest fallback" aria-hidden="true"><ReaderIcon name="star" :size="16" /></span>
          <span><strong>{{ entry.name }}</strong><small v-if="entry.civ">{{ entry.civ }}</small></span>
        </component>
      </li>
    </ul>
  </section>
</template>

<script setup>
import { computed, useId } from 'vue';
import emblems from '@temp/quickJumpEmblems.js';
import { historyPath } from '../../../data/historyLinks.mjs';
import ReaderIcon from '../albums/ReaderIcon.vue';
import { rosterEmblem } from '../voting/rosterEmblem.js';
import { showcaseLink } from './showcaseModel.mjs';

const props = defineProps({ edition: { type: String, required: true }, entries: { type: Array, required: true } });
const headingId = 'recognition-' + useId();
const credits = computed(() => props.entries.map(entry => {
  const slot = emblems[historyPath(props.edition, entry.civ)];
  return { ...entry, link: showcaseLink(entry.showcase), emblem: slot && rosterEmblem(...slot) };
}));
</script>

<style scoped>
.recognition { container-type: inline-size; box-sizing: border-box; color: var(--panel-text-color); padding: clamp(1rem, 2.2vw, 1.4rem); background: var(--panel-bg-color); border: 1px solid var(--panel-border-color); border-radius: 1rem; }
.recognition-heading, .directory, .credit { display: flex; align-items: center; gap: .75rem; }
.recognition-heading { justify-content: space-between; flex-wrap: wrap; }
.recognition-heading h2 { font-size: 1.35rem; margin: 0 0 .3rem; }
.recognition-heading p { font-size: .95rem; color: var(--panel-muted-color); margin: 0; }
.directory { min-height: 44px; color: var(--field-label-color); font-weight: 700; gap: .4rem; }
ul { list-style: none; margin: 1rem 0 0; padding: 1rem 0 0; border-top: 1px solid var(--panel-border-color);
  display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .9rem; }
.credit { color: inherit; line-height: 1.3; min-height: 44px; overflow-wrap: anywhere; }
.credit strong { color: var(--panel-text-color); }
a:hover, a.credit strong { text-decoration: underline; text-underline-offset: .2em; }
a.credit strong { color: var(--field-label-color); }
a:focus-visible { outline: 2px solid var(--field-label-color); outline-offset: 3px; }
.crest { display: grid; place-items: center; flex: none; width: 2.15rem; aspect-ratio: 1; border-radius: 50%; background-repeat: no-repeat; }
.fallback { background: var(--panel-bg-soft-color); color: var(--field-label-color); }
small { display: block; font-size: .86rem; color: var(--panel-muted-color); margin-top: .15rem; }
@container (max-width: 760px) {
  ul { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@container (max-width: 540px) {
  .recognition-heading { gap: .25rem; }
  .recognition-heading h2 { font-size: 1.15rem; }
  ul { grid-template-columns: minmax(0, 1fr); gap: 0; padding-top: .5rem; margin-top: .45rem; }
  .credit { gap: .65rem; font-size: .94rem; }
  .credit > span:last-child { display: flex; flex: 1; flex-wrap: wrap; align-items: center; gap: .1rem .5rem; }
  small { margin: 0 0 0 auto; }
  .crest { width: 1.7rem; }
}
</style>
