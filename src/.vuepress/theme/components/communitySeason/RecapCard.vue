<template>
  <div v-if="card" class="reader-recap">
    <div class="play-heading">
      <h2>Season Recap</h2>
      <p>Choose what to include in your Season 5 replay. Nothing posts automatically.</p>
    </div>
    <div class="recap-layout">
      <div class="recap-preview">
        <canvas v-show="!failed" ref="canvas" tabindex="-1" role="img" :aria-label="summary" />
        <p v-if="failed" role="alert">The image preview is unavailable. You can still copy the text.</p>
        <div class="lab-actions">
          <button class="primary" :disabled="busy || failed" @click="download">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>
            </svg>{{ busy ? 'Creating PNG…' : 'Download PNG' }}
          </button>
          <button @click="copy"><ReaderIcon name="layers" />Copy summary</button>
        </div>
        <p v-if="feedback" role="status">{{ feedback }}</p>
        <details ref="textPreview" :open="failed">
          <summary>Text preview</summary>
          <p ref="plainText" tabindex="-1" class="summary">{{ summary }}</p>
        </details>
      </div>
      <section class="supporter-panel card-options">
        <h3>Include on my card</h3>
        <p>The image and text use the same details. Your individual votes stay private.</p>
        <label v-for="[key, title] in options" :key="key" class="check">
          <input type="checkbox" v-model="include[key]">{{ title }}
        </label>
        <div class="lab-actions profile-link">
          <button v-if="!failed" class="preview-link" @click="preview"><ReaderIcon name="top" /> View card</button>
          <button @click="emit('navigate', 'Profile')"><ReaderIcon name="profile" /> Reader profile <ReaderIcon name="right" :size="16" /></button>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onDeactivated, ref, watch } from 'vue';
import { withBase } from 'vuepress/client';
import { favoriteCivSlot } from '../account/favoriteCivSlot.js';
import ReaderIcon from '../albums/ReaderIcon.vue';
import atlas from '../voting/s5FinalMap.json';
import { record } from './seasonGame.mjs';
import { recapFor, recapSummary } from './readerSeason.mjs';
import { drawRecap, downloadRecapPng } from '../supporters/recapPng.mjs';

const props = defineProps({ state: Object, stage: Number, index: Number, id: String, save: Function });
const emit = defineEmits(['edited', 'navigate']);
const player = computed(() => props.state.players[props.id]);
const defaults = () => ({ scores: true, ballots: true, highlights: true });
const include = ref(defaults());
watch(() => props.id, () => { include.value = defaults(); });
const card = computed(() => recapFor(player.value, props.stage, include.value));
const summary = computed(() => card.value ? recapSummary(card.value) : '');
const options = computed(() => {
  const { ballots } = record(player.value, props.stage);
  const items = [['identity', 'Name and favorite civilization']];
  if (player.value.flair) items.push(['flair', 'Profile flair']);
  if (Object.values(player.value.entries).some(entry => entry.roster?.length)) {
    items.push(['scores', 'Fantasy points and captain bonus']);
    if (include.value.scores) items.push(['team', 'Team and captain picks']);
  }
  if (ballots) items.push(['ballots', 'Weekly vote participation']);
  items.push(['highlights', 'Episode highlights']);
  return items;
});

const canvas = ref(null), plainText = ref(null), failed = ref(false), busy = ref(false);
const feedback = ref(''), textPreview = ref(null);
function preview() {
  canvas.value.focus({ preventScroll: true });
  canvas.value.scrollIntoView({ block: 'start' });
}
let art;
function image(path) {
  const img = new Image();
  img.src = withBase(path);
  return img.decode().then(() => img, () => null);
}
function draw() {
  if (!canvas.value || !card.value) return;
  try {
    drawRecap(canvas.value, card.value, { sprite: art, atlas, favoriteCivSlot });
    failed.value = false;
  } catch { failed.value = true; }
}
let ready;
watch([card, canvas], () => {
  if (!canvas.value || !card.value) return;
  if (!ready) {
    ready = Promise.all([
      image('/voting/s5/roster-emblems.webp'),
      document.fonts.load('32px Futura').catch(() => []),
    ]).then(([sprite]) => { art = sprite; draw(); });
  }
  draw();
}, { flush: 'post' });

let revision = 0;
function invalidate() { revision++; feedback.value = ''; }
watch(summary, invalidate);
onBeforeUnmount(invalidate);
onDeactivated(invalidate);
async function download() {
  const current = revision;
  busy.value = true;
  feedback.value = '';
  try {
    await ready;
    if (current !== revision) return;
    if (failed.value) throw new Error('Unavailable');
    if (await downloadRecapPng(canvas.value, 'cbr-s5-season-recap.png', () => current === revision)) {
      feedback.value = 'PNG ready. Check your downloads.';
    }
  } catch {
    if (current === revision) feedback.value = 'Couldn’t create the PNG. Try again or copy the text.';
  } finally {
    busy.value = false;
  }
}
async function copy() {
  const current = revision;
  try {
    await navigator.clipboard.writeText(summary.value);
    if (current === revision) feedback.value = 'Summary copied.';
  } catch {
    if (current !== revision) return;
    feedback.value = 'Copy the selected text below.';
    textPreview.value.open = true;
    await nextTick();
    plainText.value?.focus();
    if (plainText.value) window.getSelection()?.selectAllChildren(plainText.value);
  }
}
</script>

<style scoped>
.recap-layout { display:grid; align-items:start; gap:clamp(1rem,3cqi,2rem); grid-template-columns:minmax(0,1.6fr) minmax(20rem,1fr); }
.reader-recap h3 { margin:0; line-height:1.25; font-size:1.25rem; }
.recap-preview canvas { width:100%; height:auto; display:block; border-radius:.6rem; outline:1px solid var(--season-edge); scroll-margin-top:calc(var(--navbar-height) + 1rem); }
.recap-preview .lab-actions { margin-block:1rem .6rem; }
.recap-preview details { color:var(--field-label-color); }
.recap-preview [role=status] { color:var(--season-mint); }
.summary { overflow-wrap:anywhere; color:var(--panel-text-color); white-space:pre-line; user-select:all; }
.card-options p, .card-options > small { font-size:.94rem; color:var(--color-text-muted); margin:.6rem 0 1rem; display:block; }
.card-options label.check { padding:.65rem 0; border-top:var(--lab-rule); cursor:pointer; gap:.7rem; }
.card-options input[type=checkbox] { margin:0; }
.card-options .profile-link { margin-top:.75rem; }
.profile-link button { color:var(--field-label-color); }
.profile-link .preview-link { display:none; }
@container activity (max-width:48rem) {
  .recap-layout { grid-template-columns:minmax(0,1fr); }
  .profile-link .preview-link { display:flex; }
  .recap-preview .lab-actions button { flex:1 1 9rem; }
}
@container activity (max-width:25rem) {
  .recap-preview .lab-actions button { font-size:.9rem; padding-inline:.4rem; flex-basis:8rem; }
}
</style>
