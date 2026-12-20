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
.favorite-civ-field {
  --edge: color-mix(in srgb, var(--field-label-color) 53%, var(--panel-border-color));
  display: flex;
  align-items: center;
  position: relative;
  gap: .75rem;
}
.favorite-civ-field > .favorite-civ-icon { box-shadow:0 0 0 1px var(--edge); border-radius:50%; width:2rem; height:2rem; }
.favorite-civ-field select { flex:1; min-inline-size:0; box-sizing:border-box; }

/* Keep the native text menu on browsers without customizable selects. */
@supports (appearance: base-select) {
  .favorite-civ-field select, .favorite-civ-field select::picker(select) { appearance: base-select; }
  .favorite-civ-field select::picker-icon { display:none; }
  .favorite-civ-field::after {
    content:""; pointer-events:none; position:absolute; inset-inline-end:.9rem; top:calc(50% - .28rem);
    width:.74rem; height:.49rem; background:var(--field-label-color);
    clip-path:polygon(0 23%,17% 0,50% 56%,83% 0,100% 23%,50% 100%);
  }
  .favorite-civ-field select::picker(select) {
    max-block-size:min(22rem,50dvh);
    background:var(--panel-bg-elevated-color);
    color:var(--panel-text-color);
    border:1px solid var(--edge);
    border-radius:.8rem;
    padding:.3rem;
    box-shadow:0 .7rem 2rem #0005;
  }
  option {
    display:flex; align-items:center; box-sizing:border-box; gap:.75rem;
    min-block-size:44px; padding:.42rem .65rem; border-radius:.5rem; font-weight:600;
  }
  option:is(:hover,:focus) { background:var(--panel-bg-soft-color); }
  option:checked { background:color-mix(in srgb,var(--field-label-color) 17%,var(--panel-bg-color)); color:var(--field-label-color); }
  option::checkmark {
    content:""; order:1; margin-inline-start:auto; width:1.06rem; height:.87rem;
    background:currentColor; clip-path:polygon(0 48%,17% 30%,40% 57%,83% 0,100% 18%,40% 100%);
  }
  @media(forced-colors:active) { option::checkmark {content:"✓";clip-path:none;background:none} }
}
</style>
