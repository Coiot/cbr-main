<template>
  <header class="panel-heading">
    <div class="caption"><slot /></div>
    <button type="button" :aria-label="closeLabel" @click="$emit('close')">
      <ReaderIcon name="close" :size="19" />
    </button>
  </header>
</template>

<script setup>
import ReaderIcon from './albums/ReaderIcon.vue';
defineProps({ closeLabel: { type: String, required: true } });
defineEmits(['close']);
</script>

<style scoped>
.panel-heading {
  display: flex;
  align-items: center;
  gap: .65rem;
  justify-content: space-between;
  padding: .68rem 1rem;
  color: #fff7e8;
  background:
    linear-gradient(105deg, #152b36 12%, #193b46e8 56%, transparent),
    repeating-linear-gradient(55deg, transparent 0 25px, #edc68425 25px 27px),
    repeating-linear-gradient(-55deg, transparent 0 25px, #edc68425 25px 27px), #204857;
}
.panel-heading.plain { background: linear-gradient(105deg, #152b36 12%, #193b46e8 56%, transparent), #204857; }
.caption { flex: 1; min-width: 0; }
.caption :slotted(*) { color: inherit; margin: 0; padding: 0; font-size: 1.23rem; font-weight: 800; line-height: 1.18; }
.panel-heading button {
  cursor: pointer;
  display: grid;
  place-items: center;
  flex: 0 0 44px;
  box-sizing: border-box;
  min-height: 44px;
  padding: 0;
  background: #0b19278c;
  color: #ffda93;
  border: 1px solid #ffda9388;
  border-radius: 50%;
}
.panel-heading button:hover { color: #122737; background: #ffda93; }
.panel-heading button:focus-visible { outline: 2px solid white; outline-offset: 2px; }
.panel-heading svg { stroke-width: 2.5; }
</style>
