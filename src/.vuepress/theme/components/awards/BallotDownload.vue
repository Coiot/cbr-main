<template>
  <div class="ballot-download">
    <button type="button" :disabled="busy || creating" @click="download">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>
      </svg>
      {{ creating ? 'Creating PNG…' : 'Download my ballot (PNG)' }}
    </button>
    <small v-if="edited">Only saved votes are included.</small>
    <small v-if="failed" role="alert">Couldn’t create your PNG. Please try again.</small>
  </div>
</template>

<script setup>
import { ref, onBeforeUnmount } from 'vue';
import { withBase } from 'vuepress/client';
import atlas from '../voting/s5FinalMap.json';
import { awards } from './seasonAwards.mjs';
import { ballotRows, renderBallot } from './ballotPng.mjs';

const props = defineProps({ mine:Object, catalog:Object, busy:Boolean, edited:Boolean });
const creating = ref(false), failed = ref(false);
let active = true;
onBeforeUnmount(() => { active = false; });

async function download() {
  creating.value = true;
  failed.value = false;
  try {
    const rows = ballotRows(awards, props.mine, props.catalog);
    const image = new Image();
    image.src = withBase('/voting/s5/roster-emblems.webp');
    // The rankings remain readable even if the optional artwork is unavailable.
    const [sprite] = await Promise.all([
      image.decode().then(() => image, () => null),
      document.fonts.load('25px Futura').catch(() => []),
    ]);
    if (!active) return;
    const canvas = renderBallot(rows, sprite, atlas);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!active) return;
    if (!blob) throw new Error('PNG unavailable');
    const link = document.createElement('a');
    link.download = 'cbr-season-5-community-awards-ballot.png';
    link.href = URL.createObjectURL(blob);
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    link.click();
  } catch {
    failed.value = true;
  } finally {
    creating.value = false;
  }
}
</script>

<style scoped>
.ballot-download { display:flex; flex-wrap:wrap; justify-content:center; align-items:center; gap:.6rem; margin:1rem 0; }
.ballot-download button { color:var(--field-label-color); background:var(--award-tint); }
small { color:var(--color-text-muted); }
</style>
