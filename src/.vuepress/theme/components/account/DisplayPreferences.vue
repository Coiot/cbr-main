<template>
  <div class="preferences">
    <div class="theme-setting" role="group" aria-label="Spoilers">
      <span class="theme-label" aria-hidden="true">Spoilers</span>
      <div class="theme-options spoiler-options">
        <button v-for="choice in spoilerOptions" :key="choice.label" type="button"
          :aria-pressed="$spoilers.hidden === choice.hide" :aria-label="choice.label + ' spoilers'"
          @click="$spoilers.setHidden(choice.hide)">
          <ReaderIcon :name="choice.icon" />{{ choice.label }}
        </button>
      </div>
    </div>
    <div class="theme-setting" role="group" aria-label="Theme">
      <span class="theme-label" aria-hidden="true">Theme</span>
      <div class="theme-options">
        <button v-for="choice in options" :key="choice.value" type="button"
          :aria-pressed="mode === choice.value" :title="choice.title"
          @click="$emit('change', choice.value)">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path v-if="choice.value === 'dark'" d="M21 13a9 9 0 1 1-10-10 7.5 7.5 0 0 0 10 10Z" />
            <template v-else>
              <circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5" />
            </template>
          </svg>
          {{ choice.label }}
        </button>
      </div>
    </div>
    <p v-if="$spoilers.hidden" class="spoiler-hint"><SpoilerBadge placement="legend" /> Links with this Horus Eye may reveal spoilers.</p>
  </div>
</template>

<script setup>
import ReaderIcon from '../albums/ReaderIcon.vue';

const spoilerOptions = [
  { label: 'Hide', hide: true, icon: 'eyeOff' },
  { label: 'Show', hide: false, icon: 'eye' },
];

defineProps({ mode: { type: String, required: true } });
defineEmits(['change']);
const options = [
  { value: 'dark', label: 'Dark', title: 'Use dark theme' },
  { value: 'light', label: 'Light', title: 'Use light theme' },
];
</script>

<style scoped>
.preferences {
  display: grid;
  gap: .55rem;
  border-block-start: 1px solid var(--panel-border-color);
  padding-block-start: .85rem;
  margin-block-start: .25rem;
}
.theme-setting {
  display: grid;
  grid-template-columns: 4.2rem minmax(0, 1fr);
  gap: .3rem;
  align-items: center;
}
.theme-label { font-size: .9rem; font-weight: 700; }
.spoiler-hint {
  display: flex;
  align-items: center;
  gap: .45rem;
  margin: .1rem 0 0;
  font-size: .8rem;
  line-height: 1.35;
}
.theme-options {
  display: flex;
  min-inline-size: 0;
  padding: 3px;
  background: var(--panel-bg-soft-color);
  border: 1px solid var(--panel-edge, var(--panel-border-color));
  border-radius: .75rem;
}
.theme-options button {
  flex: 1 1 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: .3rem;
  min-block-size: 40px;
  padding: .35rem;
  border: 0;
  border-radius: 8px;
  color: var(--panel-text-color);
  background: transparent;
  font: inherit;
  font-size: .85rem;
  font-weight: 700;
  cursor: pointer;
}
.theme-options svg { width: 1rem; height: 1rem; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
.theme-options button:hover { background: var(--panel-border-color); }
.theme-options button[aria-pressed="true"] { background: var(--accent-color); color: #1a1a1a; }
.spoiler-options button[aria-pressed="true"] { background: var(--control-magenta); color: #fff; }
.theme-options button:focus-visible { outline: 2px solid var(--field-label-color); outline-offset: 2px; }
@media (pointer: coarse) {
  .theme-options button { min-block-size: 44px; }
}
@media (max-width: 350px) {
  .preferences { margin-block-start: .2rem; padding-block-start: .65rem; }
  .theme-options button { padding: .35rem .15rem; }
}
@media (max-width: 300px) {
  .theme-setting { grid-template-columns: 1fr; }
}
</style>
