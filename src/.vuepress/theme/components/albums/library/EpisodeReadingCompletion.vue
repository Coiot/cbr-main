<template>
  <section class="episode-ending" aria-labelledby="ending-title">
    <div class="summary">
      <div class="eyebrow"><ReaderIcon name="flag" :size="16" /> End of {{ heading.label || 'album' }}</div>
      <h2 id="ending-title">{{ heading.title }}</h2>
      <div class="progress"><progress :value="current" :max="count" aria-label="Scene progress" /> {{ current }} / {{ count }} scenes</div>
      <div class="actions">
        <template v-if="library.userId">
          <template v-if="library.loaded">
            <span v-if="finished" class="reading-finished"><ReaderIcon name="check" /> Finished</span>
            <button type="button" :disabled="busy" @click="saveStatus(finished ? 'not_started' : 'finished')">
              <ReaderIcon v-if="!finished" name="check" />
              {{ busy ? 'Saving…' : finished ? 'Mark not started' : 'Mark finished' }}
            </button>
            <p v-if="library.errors[path]" role="alert">{{ library.errors[path] }}</p>
          </template>
          <template v-else>
            <span role="status">{{ library.error || 'Loading your reading library…' }}</span>
            <button v-if="library.error" type="button" @click="readingLibrary.refresh()">Retry</button>
          </template>
        </template>
        <button type="button" @click="$emit('top')"><ReaderIcon name="top" :size="16" /> Back to top</button>
      </div>
    </div>
    <div class="next">
      <template v-if="next">
        <div class="preview">
          <img v-if="!$spoilers.warns(next.path) && meta.image && !failed" class="spoiler-preview" :src="$assetUrl(meta.image)" alt="" loading="lazy" @error="failed=true" />
          <div>
            <div class="eyebrow">Next{{ nextHeading.label ? ' up — ' + nextHeading.label : '' }}</div>
            <h3 v-if="$spoilers.warns(next.path)">Title hidden</h3>
            <h3 v-else class="spoiler-preview">{{ nextHeading.title || next.title }}</h3>
            <small>{{ [meta.narrated_by, meta.scene_count && meta.scene_count + ' scenes'].filter(Boolean).join(', ') }}</small>
          </div>
        </div>
        <router-link class="primary" :to="next.path">
          {{ nextHeading.label ? 'Continue to ' + nextHeading.label : 'Continue to next album' }} <SpoilerBadge :to="next.path" /><ReaderIcon name="next" />
        </router-link>
      </template>
      <router-link v-else class="primary" :to="archive.to" @click.capture="archive.onClick?.($event)">
        <ReaderIcon name="back" /> {{ archive.label }}
      </router-link>
    </div>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue';
import { readingLibrary, readingStatus } from './readingLibrary.js';
import { episodeHeading } from '../readerModel.mjs';
import ReaderIcon from '../ReaderIcon.vue';

const props = defineProps({
  path: { type: String, required: true }, next: Object, heading: Object, archive: Object,
  current: Number, count: Number, prepareSave: { type: Function, required: true },
});
const emit = defineEmits(['top','reset']);
const meta = computed(() => props.next?.frontmatter || {});
const nextHeading = computed(() => episodeHeading(props.next));
const library = readingLibrary.state;
const saving = ref(false), failed = ref(false);
const busy = computed(() => saving.value || library.pending[props.path]);
const finished = computed(() => readingStatus(library.records[props.path]) === 'finished');
async function saveStatus(status) {
  if (busy.value) return;
  const path = props.path, userId = library.userId;
  saving.value = true;
  try {
    await props.prepareSave(status);
    if (props.path !== path || library.userId !== userId) return;
    const saved = await readingLibrary.setStatus(path, status);
    if (saved && status === 'not_started' && props.path === path && library.userId === userId) emit('reset', path);
  } finally { saving.value = false; }
}
</script>
<style scoped>
.episode-ending {
  display: grid; grid-template-columns: 1fr 1fr; gap: 2rem;
  margin-block: 2rem; padding: 1.8rem; color: var(--panel-text-color); background: var(--panel-bg-color);
  border: 1px solid var(--panel-border-color); border-radius: 1rem;
  text-shadow: none;
}
.eyebrow, .progress, .actions, button, .primary, .preview { display: flex; align-items: center; gap: .45rem; }
.eyebrow { font-size: .77rem; font-weight: 700; letter-spacing: .1em; color: var(--field-label-color); text-transform: uppercase; }
h2, h3 { color: inherit; font-weight: 700; text-wrap: balance; line-height: 1.22; }
h2 { margin: .65rem 0 1rem; font-size: 1.65rem; }
h3 { font-size: 1.16rem; margin: .35rem 0 .2rem; }
small, .progress { color: color-mix(in srgb, var(--panel-text-color) 78%, transparent); font-size: .9rem; }
.actions { margin-top: .6rem; flex-wrap: wrap; gap: .4rem 1.2rem; }
.actions p { flex-basis: 100%; margin: 0; }
button, .primary { font: inherit; font-weight: 700; border: none; cursor: pointer; min-height: 42px; }
button { font-size: .92rem; padding: 0; color: var(--field-label-color); background: transparent; }
button:hover { text-decoration: underline; }
button:disabled { cursor: wait; opacity: .6; }
.next { display: flex; flex-direction: column; gap: 1.2rem; justify-content: center; padding-inline-start: 2rem; border-inline-start: 1px solid var(--panel-border-color); }
.preview { gap: 1rem; }
.preview img { width: 28%; aspect-ratio: 16/10; object-fit: cover; border-radius: .5rem; }
.primary { padding: .25rem 1rem; justify-content: center; border-radius: .7rem; background: var(--accent-color); color: #191919; text-decoration: none; }
.primary:hover { filter: brightness(1.08); color: #181818; }
@media(max-width: 720px) {
  .episode-ending { grid-template-columns: 1fr; gap: .7rem; padding: 1.15rem; }
  .next { padding: 1.1rem 0 0; border-inline: 0; border-top: 1px solid var(--panel-border-color); }
  .actions { justify-content: space-between; }
}

.summary .progress { color:var(--panel-text-color); gap:.85rem; font-weight:600; font-variant-numeric:tabular-nums; }
.summary progress {
  flex:1; width:100%; min-width:0; accent-color:var(--accent-color);
  appearance:none; border:0; height:.57rem; border-radius:2px; overflow:hidden;
  background:color-mix(in srgb,var(--panel-text-color) 18%,var(--panel-bg-color));
  clip-path:polygon(4px 0,calc(100% - 4px) 0,100% 50%,calc(100% - 4px) 100%,4px 100%,0 50%);
  --fill:linear-gradient(90deg,#c9892e,#ffce65);
}
.summary progress::-webkit-progress-bar { background:transparent; }
.summary progress::-webkit-progress-value { background:var(--fill); }
.summary progress::-moz-progress-bar { background:var(--fill); }
.summary:has(.reading-finished) progress { --fill:linear-gradient(90deg,#3e9685,#85d8a4); }
.summary .reading-finished { color:color-mix(in srgb,#17ae86 54%,var(--panel-text-color)); font-weight:700; }
.summary .reading-finished svg { stroke-width:3; }
</style>
