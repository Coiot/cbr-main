<template>
  <span class="favorite-civ-field">
    <FavoriteCivIcon :civ="favorite" />
    <select v-bind="$attrs" v-model="favorite">
      <option value="">{{ placeholder }}</option>
      <option v-for="civ in options" :key="civ" :value="civ">
        <FavoriteCivIcon v-if="richOptions" :civ="civ" />{{ civ }}
      </option>
    </select>
  </span>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import FavoriteCivIcon from './FavoriteCivIcon.vue';

defineOptions({ inheritAttrs: false });
defineProps({ options: { type: Array, required: true }, placeholder: { type: String, default: 'No preference' } });
const favorite = defineModel({ type: String });
const richOptions = ref(false);
onMounted(() => { richOptions.value = CSS.supports('appearance', 'base-select'); });
</script>

<style scoped>
.favorite-civ-field { display: flex; align-items: center; gap: .5rem; }
.favorite-civ-field select { flex: 1; min-inline-size: 0; box-sizing: border-box; }

/* Keep the native text menu on browsers without customizable selects. */
@supports (appearance: base-select) {
  .favorite-civ-field select, .favorite-civ-field select::picker(select) { appearance: base-select; }
  .favorite-civ-field select::picker-icon { display: none; }
  .favorite-civ-field select::picker(select) {
    max-block-size: min(22rem, 50dvh);
    background: var(--panel-bg-elevated-color);
    color: var(--panel-text-color);
    border: 1px solid var(--panel-border-color);
    border-radius: .5rem;
  }
  option { display: flex; align-items: center; gap: .5rem; padding: .4rem .7rem; }
  option:is(:hover, :focus, :checked) { background: var(--panel-bg-soft-color); }
  option::checkmark { order: 1; margin-inline-start: auto; color: var(--field-label-color); }
}
</style>
