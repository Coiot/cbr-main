<template>
  <LabDialog class="exchange-dialog" :class="variant" :title="title" @dismiss="$emit('dismiss')">
    <template #heading>
      <div class="mark" :class="{ badge: variant !== 'buy' && variant !== 'sell' }" aria-hidden="true"><slot name="mark" /></div>
      <div class="heading">
        <div class="kicker">{{ kicker }}</div>
        <h2>{{ title }}</h2>
      </div>
    </template>
    <div class="contents"><slot /></div>
  </LabDialog>
</template>

<script setup>
import LabDialog from '../labs/LabDialog.vue';

defineProps({ title: String, kicker: String, variant: String });
defineEmits(['dismiss']);
</script>

<style scoped>
.lab .exchange-dialog {
  --banner:#153431;
  --line:color-mix(in srgb,#b38c49 63%,var(--panel-bg-color));
  --inset:clamp(1rem,4.5vw,1.5rem);
  width:min(31rem,100% - 1.5rem); max-height:min(94dvh,100dvh - 1.5rem);
  border:1px solid #aa8849; border-radius:.85rem; overflow:auto;
  box-shadow:0 16px 70px #0009;
}
.exchange-dialog.trade { --banner:#372d21; }
.exchange-dialog.buy { --banner:#202e40; }
.exchange-dialog.sell { --banner:#342b3a; }
.exchange-dialog.settings { --banner:#203440; }
.exchange-dialog.settle { --banner:#412b2b; }
.exchange-dialog.replay { --banner:#183832; }
.exchange-dialog::backdrop { background:#07090abe; backdrop-filter:blur(3px); }
.lab .exchange-dialog :deep(> div) { padding:0; }
.exchange-dialog :deep(.lab-dialog-title) {
  display:flex; flex-wrap:nowrap; gap:1rem; color:#fff8e9;
  padding:1.1rem var(--inset); padding-right:calc(var(--inset) - .4rem);
  background:var(--banner); border-bottom:1px solid #b58f4d;
}
.mark { display:flex; align-items:center; flex:none; color:#ffd17d; }
.badge { display:grid; place-items:center; width:2.8rem; height:2.8rem; position:relative; }
.badge::before, .badge::after { content:""; position:absolute; inset:4%; border:1px solid #d3a957; }
.badge::after { inset:9%; transform:rotate(45deg); }
.badge :deep(svg) { width:1.75rem; height:1.75rem; }
.heading { flex:1; min-width:0; }
.kicker {
  margin-bottom:.22rem;
  font-size:.78rem; line-height:1.3; text-transform:uppercase;
  font-weight:700; letter-spacing:.13em; color:#ffda91;
}
.heading h2 { font-size:1.65rem; line-height:1.15; color:inherit; overflow-wrap:anywhere; text-wrap:pretty; }
:is(.buy,.sell) .heading h2 { font-size:1.35rem; line-height:1.22; }
.exchange-dialog :deep(.lab-dialog-title button) {
  flex:none; background:transparent; color:#ffda91; border:1px solid #daa85775; border-radius:.48rem;
}
.exchange-dialog :deep(.lab-dialog-title button:hover) { background:#fbdc9717; border-color:#ffda91; }
.exchange-dialog :deep(.lab-dialog-title button:focus-visible) { outline-color:#ffe1a6; }
.exchange-dialog :deep(.lab-dialog-title button svg) { stroke-width:3; }
.contents { padding:1.2rem var(--inset) 1.35rem; }
.contents :deep(.confirm-actions) {
  display:flex; gap:.65rem; margin-top:1.2rem;
}
.contents :deep(.confirm-actions button) { min-height:3rem; border-radius:.48rem; }
.contents :deep(.confirm-actions .primary) { flex:1; }
.contents :deep(.confirm-actions button:not(.primary)) { min-width:28%; color:var(--panel-text-color); }
@media (min-height:35rem) {
  .exchange-dialog :deep(.lab-dialog-title) { position:sticky; top:0; z-index:2; }
  .lab .exchange-dialog { scroll-padding-top:8rem; }
}
@media (max-width:500px), (max-height:700px) {
  .badge { width:2.35rem; height:2.35rem; }
  .badge :deep(svg) { width:1.45rem; height:1.45rem; }
  .exchange-dialog :deep(.lab-dialog-title) { gap:.75rem; padding-block:.9rem; }
  .contents { padding-block:1rem; }
  .heading h2 { font-size:1.46rem; }
  :is(.buy,.sell) .heading h2 { font-size:1.14rem; }
  .kicker { font-size:.7rem; letter-spacing:.09em; }
}
@media (max-width:360px) {
  .contents :deep(.confirm-actions button) { font-size:.92rem; padding-inline:.4rem; }
  .lab .exchange-dialog { --inset:.85rem; }
  :is(.settings,.settle,.replay) .heading h2 { font-size:1.15rem; }
  .badge { width:2rem; height:2rem; }
  .badge :deep(svg) { width:1.2rem; height:1.2rem; }
  :is(.buy,.sell) .mark { display:none; }
}
@media (max-height:600px) {
  .contents :deep(.confirm-actions) { margin-top:.7rem; }
}
@media (max-height:710px) {
  .exchange-dialog :deep(.lab-dialog-title) { padding-block:.6rem; }
  .contents { padding-block:.78rem; }
}
</style>
