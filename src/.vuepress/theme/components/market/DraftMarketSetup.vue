<template>
  <ExchangeDialog v-if="open" class="draft-setup" variant="replay" kicker="Private draft" title="Review market setup" @dismiss="emit('dismiss')">
    <template #mark><ExchangeGlyph name="compass" /></template>
    <p class="intro">Choose a setup from your release folder. Only this tab can see the preview.</p>
    <div class="setup-picker">
      <input ref="picker" type="file" accept=".json,application/json" hidden @change="openSetup">
      <button type="button" @click="picker.click()">Choose setup JSON</button>
      <span class="setup-filename" role="status">{{ setup ? 'Loaded setup: ' + setup.filename : 'No setup loaded' }}</span>
    </div>
    <p v-if="error" role="alert">{{ error }}</p>
    <template v-if="setup">
      <p role="status" class="draft-state">
        <strong>Draft, {{ setup.review === 'reviewed' ? 'Reviewed' : 'Awaiting editor review' }}</strong>
        <span>Season {{ setup.season }}, Episode {{ setup.episode }}</span>
      </p>
      <div v-if="setup.review === 'reviewed'" class="setup-picker">
        <input ref="resolutionPicker" type="file" accept=".json,application/json" hidden @change="openResolution">
        <button type="button" @click="resolutionPicker.click()">Choose resolution JSON</button>
        <span class="setup-filename" role="status">{{ resolution ? 'Loaded resolution: ' + resolution.filename : 'No resolution loaded' }}</span>
      </div>
      <p v-if="resolutionError" role="alert">{{ resolutionError }}</p>
      <div v-if="setup.review === 'reviewed'" class="lab-actions draft-actions">
        <button type="button" class="primary" @click="openDraft('Markets')">Preview draft markets</button>
        <button v-if="resolution" type="button" @click="openDraft('Results')">View draft results</button>
      </div>
      <article v-for="(market, index) in setup.markets" :key="market.number">
        <h3>{{ market.number }}. {{ market.question }}</h3>
        <p v-if="market.weekly">Turn {{ market.weekly.openingTurn }}, {{ marketEvidence(market.weekly.reading) }}</p>
        <dl>
          <template v-for="outcome in setupOutcomes" :key="outcome">
            <dt>{{ outcome }}</dt>
            <dd>{{ market.rules[outcome] }}</dd>
          </template>
        </dl>
        <p class="draft-scenes">
          <a v-for="(cite, i) in market.scenes" :key="i" :href="cite.url">Opening scene {{ cite.scene }}</a>
        </p>
        <section v-if="resolution" class="draft-outcome" aria-label="Draft resolution">
          <h4>Episode {{ resolution.episode }} draft outcome, {{ resolution.results[index].outcome }}</h4>
          <p>{{ marketEvidence(resolution.results[index].reason) }}</p>
          <p v-if="resolution.results[index].citations.length" class="draft-scenes">
            <template v-for="(cite, i) in resolution.results[index].citations" :key="i">
              <a v-if="cite.url" :href="cite.url">{{ cite.label }}</a>
              <span v-else>{{ cite.label }}</span>
            </template>
          </p>
        </section>
      </article>
      <p v-if="setup.review === 'pending'">Record editor review from the release folder using <b>Review market setup.command</b>.</p>
    </template>
  </ExchangeDialog>
</template>

<script setup>
import { marketEvidence } from './marketEvidence.mjs';
import { ref, watch } from 'vue';
import ExchangeDialog from './ExchangeDialog.vue';
import ExchangeGlyph from './ExchangeGlyph.vue';
import { parseDraftResolution, parseDraftSetup, setupLimit, setupOutcomes } from './draftSetup.mjs';

defineProps({ open: Boolean });
const emit = defineEmits(['draft-preview-change', 'view-draft', 'dismiss']);
const picker = ref(null);
const resolutionPicker = ref(null);
const setup = ref(null);
const resolution = ref(null);
const error = ref('');
const resolutionError = ref('');
let request = 0;
let resolutionRequest = 0;

watch([setup, resolution], ([marketSetup, result]) => {
  emit('draft-preview-change', marketSetup?.review === 'reviewed' ? { setup: marketSetup, resolution: result } : null);
});

function openDraft(section) {
  emit('dismiss');
  emit('view-draft', section);
}

async function openSetup(event) {
  const file = event.target.files[0];
  const selected = ++request;
  event.target.value = '';
  if (!file) return;
  setup.value = null;
  error.value = '';
  resolutionRequest++;
  resolution.value = null;
  resolutionError.value = '';
  try {
    if (file.size > setupLimit) throw new Error('The draft setup JSON exceeds 256 KB.');
    const preview = parseDraftSetup(await file.text());
    if (selected === request) setup.value = { ...preview, filename: file.name };
  } catch (failure) {
    if (selected === request) error.value = failure.message;
  }
}

async function openResolution(event) {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  const selected = ++resolutionRequest;
  resolution.value = null;
  resolutionError.value = '';
  try {
    if (file.size > setupLimit) throw new Error('The draft resolution JSON exceeds 256 KB.');
    const preview = parseDraftResolution(await file.text(), setup.value);
    if (selected === resolutionRequest) resolution.value = { ...preview, filename: file.name };
  } catch (failure) {
    if (selected === resolutionRequest) resolutionError.value = failure.message;
  }
}
</script>

<style scoped>
.lab .exchange-dialog.draft-setup { width: min(42rem, 100% - 1.5rem); }
.intro { margin-top:0; }
.intro, .setup-filename, dd { color:var(--color-text-muted); }
.draft-state { display:flex; flex-wrap:wrap; gap:.2rem 1rem; }
.draft-state strong, .setup-picker button { color:var(--field-label-color); }
.draft-actions button { flex:auto; }
.draft-setup h3 { margin:0; line-height:1.3; }
.draft-setup dt { color:var(--field-label-color); }
.setup-filename { font-size:.93rem; }
@media (max-width:540px) {
  .draft-actions button, .setup-picker button { width:100%; }
}
.draft-setup article { margin-top: 1rem; padding-top: 1rem; border-top: var(--lab-rule); }
.setup-picker { display: flex; align-items: center; flex-wrap: wrap; gap: .6rem; margin: .85rem 0; }
.setup-filename { overflow-wrap: anywhere; }
h3, dd { white-space: pre-wrap; overflow-wrap: anywhere; }
dt { text-transform: capitalize; font-weight: 650; }
dd { margin: 0 0 .5rem; }
.draft-scenes { display: flex; flex-wrap: wrap; gap: .6rem; }
.draft-outcome { border-top: 1px solid var(--panel-border-color); padding-top: .85rem; }
.draft-outcome h4 { margin-top: 0; }
</style>
