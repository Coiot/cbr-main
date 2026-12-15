<template>
  <dialog ref="screen" class="vote-screen" :aria-label="label" @close="restore" />
  <Teleport :to="screen" :disabled="!expanded">
    <slot :expanded="expanded" :toggle="toggle" />
  </Teleport>
</template>
<script setup>
import { nextTick, onBeforeUnmount, ref } from 'vue';
defineProps({ label:String });
const expanded = ref(false), screen = ref(null);
let trigger;
async function toggle(event) {
  if (expanded.value) return screen.value.close();
  trigger = event.currentTarget;
  expanded.value = true;
  await nextTick();
  screen.value?.showModal();
  trigger?.focus({ preventScroll:true });
}
async function restore() {
  expanded.value = false;
  await nextTick();
  trigger?.focus({ preventScroll:true });
}
onBeforeUnmount(() => screen.value?.close());
</script>
<style>
html:has(.vote-screen[open]) { overflow:hidden; }
dialog.vote-screen {
  position:fixed; inset:0; margin:auto; max-width:none; width:100%; height:100dvh; max-height:none;
  padding:clamp(.65rem,2.5vw,2rem); background:var(--panel-bg-color); color:var(--panel-text-color);
  border:none; overflow:auto; overscroll-behavior:contain;
}
.vote-screen::backdrop { background:#111; }
.vote-screen > section { width:min(100%,100rem); margin:auto; }
</style>
