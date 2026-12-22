<template>
  <div class="supporter-panel empty">
    <ExchangeGlyph :name="icon" />
    <h2>{{ title }}</h2>
    <p v-if="$slots.default"><slot /></p>
    <button v-if="action" type="button" @click="$emit('action')">{{ action }} <ReaderIcon name="next" :size="17" /></button>
  </div>
</template>

<script setup>
import ExchangeGlyph from './ExchangeGlyph.vue';
import ReaderIcon from '../albums/ReaderIcon.vue';

defineProps({ icon:String, title:String, action:String });
defineEmits(['action']);
</script>

<style scoped>
.lab .supporter-panel.empty {
  padding:clamp(1.35rem,4cqi,2rem) 1rem; text-align:center;
  border-color:color-mix(in srgb,#ac8449 50%,var(--panel-bg-color)); border-radius:.65rem;
}
.empty > svg { width:2.25rem; height:2.25rem; color:var(--field-label-color); }
.empty > .spoiler-badge { --spoiler-size:2.15rem; margin:0 auto .8rem; }
.empty h2 { font-size:clamp(1.14rem,2.4cqi,1.35rem); line-height:1.25; margin:.55rem 0 0; text-wrap:balance; }
.empty p { color:var(--color-text-muted); max-width:46ch; margin:.5rem auto 0; line-height:1.45; text-wrap:pretty; }
.empty button {
  margin:1rem auto 0; color:var(--field-label-color); background:var(--lab-soft); border-radius:.46rem;
  border-color:color-mix(in srgb,currentColor 42%,transparent);
}
.empty button:enabled:hover { color:#171713; background:var(--accent-color); }
</style>
