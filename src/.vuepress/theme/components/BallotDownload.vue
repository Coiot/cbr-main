<template>
  <div class="ballot-download">
    <button type="button" :disabled="busy || creating" @click="download">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>
      </svg>
      {{ creating ? 'Creating PNG…' : 'Download my Ballot (PNG)' }}
    </button>
    <slot />
    <small v-if="failed" role="alert">Couldn’t create your PNG. Please try again.</small>
  </div>
</template>

<script setup>
import { ref, onBeforeUnmount } from 'vue';
import { renderBallot } from './awards/ballotPng.mjs';
import { downloadRecapPng } from './supporters/recapPng.mjs';

const props = defineProps({ rows:Function, title:String, filename:String, atlas:Object, spriteUrl:String, busy:Boolean });
const creating = ref(false), failed = ref(false);
let active = true;
onBeforeUnmount(() => { active = false; });

async function download() {
  creating.value = true;
  failed.value = false;
  try {
    const rows = props.rows();
    const image = new Image();
    if (props.spriteUrl) image.src = props.spriteUrl;
    // The rankings remain readable even if the optional artwork is unavailable.
    const [sprite] = await Promise.all([
      props.spriteUrl ? image.decode().then(() => image, () => null) : null,
      document.fonts.load('25px Futura').catch(() => []),
    ]);
    if (!active) return;
    const canvas = renderBallot(rows, sprite, props.atlas, props.title);
    await downloadRecapPng(canvas, props.filename, () => active);
  } catch {
    failed.value = true;
  } finally {
    creating.value = false;
  }
}
</script>

<style scoped>
.ballot-download { display:flex; flex-wrap:wrap; justify-content:center; align-items:center; gap:.6rem; }
.ballot-download button { color:var(--field-label-color); background:var(--award-tint,var(--panel-bg-color)); }
small { color:var(--color-text-muted); }
</style>
