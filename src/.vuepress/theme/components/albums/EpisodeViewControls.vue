<template>
  <div class="reader-bar" :class="{ sticky, 'past-controls': pastControls }" aria-label="Reading controls" role="group">
    <div class="reader-row">
      <div class="view-mode-buttons" role="group" aria-label="View mode">
        <button type="button" :aria-pressed="!slides" @click="$emit('set-view-mode','vertical')">
          <ReaderIcon name="scroll" :size="16" /> Scroll
        </button>
        <button type="button" :aria-pressed="slides" @click="$emit('set-view-mode','horizontal')">
          <ReaderIcon name="slides" :size="16" /> Slides
        </button>
      </div>
      <nav class="scene-steps" aria-label="Scene navigation">
        <button type="button" aria-label="Previous scene" :disabled="current === 1" @click="$emit('go', current - 1)">
          <ReaderIcon name="left" /><small>Prev</small>
        </button>
        <button type="button" class="scene-count" :aria-label="`Jump to scene, currently Scene ${current} of ${count}`" aria-haspopup="dialog" title="Jump to scene (G)" @click="$emit('panel','jump')">
          <ReaderIcon name="list" /> Scene {{ current }} <span class="of">of</span><span class="slash">/</span> {{ count }}
        </button>
        <button type="button" class="save" :aria-pressed="current === bookmark" :aria-label="current === bookmark ? 'Remove bookmark' : 'Add bookmark'" @click="$emit('bookmark')">
          <ReaderIcon name="bookmark" :filled="current === bookmark" /><small>{{ current === bookmark ? 'Saved' : 'Bookmark' }}</small>
        </button>
        <button type="button" aria-label="Next scene" :disabled="current === count" @click="$emit('go', current + 1)">
          <ReaderIcon name="right" /><small>Next</small>
        </button>
      </nav>
      <div class="utilities">
        <button type="button" class="letters" aria-label="Reading settings" title="Reading settings" aria-haspopup="dialog" @click="$emit('panel','settings')">Aa</button>
        <button type="button" aria-label="Fullscreen" title="Fullscreen (F)" @click="$emit('fullscreen')">
          <ReaderIcon name="full" />
        </button>
      </div>
    </div>
    <button v-if="pastControls && !sticky" type="button" class="floating-scene-jump" aria-haspopup="dialog"
      :aria-label="`Jump to scene, currently Scene ${current} of ${count}`" @click="$emit('panel', 'jump')">
      <ReaderIcon name="list" :size="21" />
      <span>Jump to scene · {{ current }} / {{ count }}</span>
    </button>
    <div class="progress" :style="{ '--position': position(drag ?? current) }">
      <div class="track">
        <ReaderIcon v-if="bookmark" class="saved-mark" name="bookmark" :size="15" filled :style="{ left: position(bookmark) }" />
        <span class="thumb"></span>
      </div>
      <input type="range" min="1" :max="count" :value="drag ?? current" aria-label="Jump to scene"
        :aria-valuetext="positionLabel"
        @input="drag = $event.target.valueAsNumber" @change="commit" @pointercancel="drag = null" @blur="drag = null" />
      <output v-if="drag" :style="{ left: 'clamp(7rem, var(--position), 100% - 7rem)' }">{{ positionLabel }}</output>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import ReaderIcon from './ReaderIcon.vue';
const props = defineProps({
  current: Number, count: Number, slides: Boolean, sticky: Boolean, pastControls: Boolean,
  bookmark: Number,
});
const emit = defineEmits(['go', 'set-view-mode', 'fullscreen', 'bookmark', 'panel']);
const drag = ref(null);
const positionLabel = computed(() => {
  const scene = drag.value ?? props.current;
  return `Scene ${scene} of ${props.count}` + (scene === props.bookmark ? ' · Bookmark' : '');
});
const position = n => ((n - 1) * 100 / Math.max(props.count - 1, 1)) + '%';
function commit(event) {
  drag.value = null;
  emit('go', event.target.valueAsNumber);
}
</script>

<style scoped>
.reader-bar {
  padding: .64rem .85rem .16rem;
  border: 1px solid color-mix(in srgb, var(--field-label-color) 30%, var(--panel-border-color));
  border-radius: .9rem;
  background: var(--panel-bg-color);
  margin: 0 0 1rem;
  color: var(--panel-text-color);
  text-shadow: none;
}
.reader-bar.sticky { position: sticky; top: 0; z-index: 8; }
.reader-bar.sticky.past-controls { box-shadow: 0 4px 18px #0003; border-start-start-radius: 0; border-start-end-radius: 0; }
.reader-row { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; }
.view-mode-buttons, .scene-steps, .utilities, button { display: flex; align-items: center; }
button {
  min-height: 38px;
  min-width: 36px;
  color: inherit;
  background: transparent;
  border: 1px solid transparent;
  border-radius: .55rem;
  padding: 0 .45rem;
  font: inherit;
  font-weight: 700;
  font-size: .92rem;
  justify-content: center;
  gap: .45rem;
  cursor: pointer;
  touch-action: manipulation;
}
button:hover:enabled, button[aria-pressed=true] { border-color: var(--panel-border-color); color: var(--field-label-color); background: var(--panel-bg-soft-color); }
button:disabled { opacity: .36; cursor: default; }
.view-mode-buttons { gap: 2px; padding: 3px; background: var(--panel-bg-soft-color); border-radius: .65rem; border: 1px solid var(--panel-border-color); justify-self: start; }
.view-mode-buttons button { min-height: 34px; padding: 0 .9rem; font-size: .88rem; border-radius: .43rem; }
.view-mode-buttons button[aria-pressed=true] { background: var(--accent-color); border-color: var(--accent-color); color: #181512; }
.utilities { gap: .35rem; justify-content: end; }
.letters { font-size: 1.14rem; letter-spacing: -.04em; }
.scene-steps { gap: 3px; }
.scene-count { padding: 0 .9rem; border-color: var(--panel-border-color); background: var(--panel-bg-soft-color); font-variant-numeric: tabular-nums; gap: .28rem; }
.scene-count svg { color: var(--field-label-color); margin-right: .25rem; }
.scene-steps small, .save, .slash { display: none; }
.progress { position: relative; height: 24px; }
.track { position: absolute; inset: 10px 7px; background: color-mix(in srgb,var(--panel-text-color) 21%,var(--panel-bg-soft-color)); border-radius: 4px; }
.track::before { content: ""; display: block; width: var(--position); height: 100%; border-radius: inherit; background: var(--accent-color); }
.thumb, .saved-mark { position: absolute; top: 50%; transform: translate(-50%, -50%); }
.thumb { left: var(--position); width: 13px; height: 13px; border-radius: 50%; background: var(--accent-color); box-shadow: 0 0 0 2px var(--panel-bg-color); }
.saved-mark { color: var(--field-label-color); background: var(--panel-bg-color); }
input { position: absolute; inset: 0; margin: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
.progress:focus-within .track { outline: 2px solid var(--field-label-color); outline-offset: 4px; }
output { position: absolute; bottom: 100%; transform: translateX(-50%); padding: .35rem .6rem; color: #141414; background: var(--accent-color); border-radius: .4rem; font-size: .82rem; pointer-events: none; width: max-content; max-width: 13rem; text-align: center; }
.floating-scene-jump {
  position: fixed;
  right: calc(.85rem + env(safe-area-inset-right));
  bottom: calc(.85rem + env(safe-area-inset-bottom));
  z-index: 7;
  width: 44px;
  height: 44px;
  border-radius: .75rem;
  color: var(--field-label-color);
  border-color: var(--panel-border-color);
  background: var(--panel-bg-color);
  box-shadow: 0 4px 18px #0004;
}
.floating-scene-jump span {
  display: none;
  position: absolute;
  right: calc(100% + .5rem);
  width: max-content;
  padding: .65rem .85rem;
  color: var(--panel-text-color);
  background: var(--panel-bg-color);
  border: 1px solid var(--panel-border-color);
  border-radius: .7rem;
  box-shadow: 0 4px 18px #0004;
  pointer-events: none;
}
.floating-scene-jump:is(:hover, :focus-visible) span { display: block; }
@media (max-width: 1130px) {
  .floating-scene-jump { right: calc(.25rem + env(safe-area-inset-right)); width: 38px; height: 40px; }
}
@media (max-width: 830px) {
  .view-mode-buttons button { padding-inline: .55rem; }
}
@media (max-width: 700px) {
  .floating-scene-jump { display: none; }
  .reader-bar { padding: .45rem .45rem 0; margin-block-end: .7rem; }
  .reader-row { display: flex; justify-content: space-between; gap: .35rem; }
  .view-mode-buttons button { font-size: .84rem; padding-inline: .45rem; gap: .3rem; }
  .utilities { gap: .1rem; }
  .utilities button { padding: 0 .3rem; min-width: 44px; }
  .utilities button, .view-mode-buttons button { min-height: 44px; }
  .scene-steps {
    position: fixed; inset: auto 0 0; z-index: 8;
    display: grid; grid-template-columns: .72fr 1.95fr 1fr .72fr;
    background: color-mix(in srgb, var(--panel-bg-color) 96%, transparent);
    padding: .3rem .45rem calc(.3rem + env(safe-area-inset-bottom)); border-top: 1px solid var(--panel-border-color);
    box-shadow: 0 -4px 15px #0003; backdrop-filter: blur(12px);
  }
  .scene-steps button { flex-direction: column; gap: .27rem; min-height: 49px; padding: 0; }
  .scene-steps .scene-count { flex-direction: row; min-height: 44px; font-size: .87rem; color: var(--field-label-color); border-color: var(--panel-border-color); }
  .scene-steps small, .slash { display: inline; }
  .scene-steps .save { display: flex; }
  .of { display: none; }
}
@media (max-width: 365px) {
  .view-mode-buttons svg, .scene-count svg { display: none; }
  .scene-steps button.scene-count { font-size: .8rem; }
}
</style>
