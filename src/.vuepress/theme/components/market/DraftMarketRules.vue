<template>
  <details>
    <summary>Resolution rules <ReaderIcon name="right" :size="16" /></summary>
    <dl>
      <template v-for="outcome in setupOutcomes" :key="outcome">
        <dt>{{ outcome }}</dt>
        <dd>{{ rules[outcome] }}</dd>
      </template>
    </dl>
  </details>
</template>

<script setup>
import { setupOutcomes } from './draftSetup.mjs';
import ReaderIcon from '../albums/ReaderIcon.vue';

defineProps({ rules: { type: Object, required: true } });
</script>

<style scoped>
details { margin-top: .7rem; padding-top: .65rem; border-top: var(--lab-rule); }
summary, dt { font-weight: 650; }
summary { display:flex; align-items:center; justify-content:space-between; gap:.5rem; cursor:pointer; min-height:44px; list-style:none; }
summary::-webkit-details-marker { display:none; }
summary svg { color:var(--field-label-color); stroke-width:2.75; }
details[open] summary svg { transform:rotate(90deg); }
dl { margin: .65rem 0 0; }
dt { text-transform: capitalize; }
dd { margin: 0 0 .55rem; white-space: pre-wrap; overflow-wrap: anywhere; }
dd:last-child { margin-bottom: 0; }
</style>
