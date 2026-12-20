<template>
  <div class="choices" role="group" :aria-labelledby="questionId">
    <button v-for="side in ['Yes','No']" :key="side" type="button" :aria-pressed="pick === side"
      :disabled="disabled" @click="$emit('pick', side)">
      <ExchangeCheck v-if="pick === side" />{{ side }}
    </button>
  </div>
</template>

<script setup>
import ExchangeCheck from './ExchangeCheck.vue';

defineProps({ questionId:String, pick:String, disabled:Boolean });
defineEmits(['pick']);
</script>

<style scoped>
.choices { display:grid; grid-template-columns:1fr 1fr; gap:.65rem; margin-top:auto; }
.choices button {
  --tone:var(--field-label-color); color:var(--tone); background:color-mix(in srgb,var(--tone) 7%,var(--panel-bg-color));
  border-color:color-mix(in srgb,var(--tone) 52%,var(--panel-bg-color)); border-radius:.45rem; font-size:1.08rem; min-height:3.2rem;
}
.choices button:last-child { --tone:color-mix(in srgb,#669ef5 56%,var(--panel-text-color)); }
.choices button[aria-pressed=true] { border-color:var(--tone); background:var(--tone); color:var(--panel-bg-color); opacity:1; }
.choices .exchange-check { width:1.22em; height:1.22em; }
.choices button:enabled:hover { border-color:var(--tone); }
.choices button[aria-pressed=true]:enabled:hover { background:var(--tone); }
@container lab (max-width:33rem) {
  .choices button { min-height:2.8rem; font-size:1rem; }
}
</style>
