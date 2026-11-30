<template>
  <button v-bind="$attrs" ref="trigger" type="button" :aria-disabled="reason ? 'true' : undefined"
    :aria-describedby="reason ? (open ? tipId : descriptionId) : undefined"
    @pointerenter="hover" @pointerleave="leave" @focus="show" @blur="close" @click="activate">
    <slot />
  </button>
  <span v-if="reason" :id="descriptionId" hidden>{{ reason }}</span>
  <CollectionPopover v-if="open && reason" tooltip title="" :anchor="trigger" :popover-id="tipId" @close="close">
    {{ reason }}
  </CollectionPopover>
</template>

<script setup>
import { ref, useId, watch } from 'vue';
import CollectionPopover from '../collections/CollectionPopover.vue';

defineOptions({ inheritAttrs:false });
const props = defineProps({ reason:String });
const emit = defineEmits(['activate']);
const trigger = ref(null), open = ref(false);
const tipId = 'ballot-tip-' + useId(), descriptionId = tipId + '-description';
let timer;

function show() { if (props.reason) open.value = true; }
function close() { open.value = false; }
function hover(event) { if (event.pointerType !== 'touch') show(); }
function leave() {
  clearTimeout(timer);
  if (document.activeElement !== trigger.value) timer = setTimeout(close, 250);
}
function activate(event) {
  if (props.reason) show();
  else emit('activate', event);
}
watch(() => props.reason, close);
watch(open, (visible, _, cleanup) => {
  if (!visible) return;
  const inside = target => trigger.value?.contains(target) || document.getElementById(tipId)?.contains(target);
  const outside = event => { if (!inside(event.target)) close(); };
  const over = event => { if (inside(event.target)) clearTimeout(timer); else leave(); };
  const key = event => { if (event.key === 'Escape') close(); };
  document.addEventListener('pointerdown', outside, true);
  document.addEventListener('pointerover', over);
  document.addEventListener('keydown', key, true);
  cleanup(() => {
    clearTimeout(timer);
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('pointerover', over);
    document.removeEventListener('keydown', key, true);
  });
});
</script>

<style scoped>
button[aria-disabled=true] { cursor:help; border-style:dashed; }
.supporter-page button.supporter-primary[aria-disabled=true] { color:var(--panel-text-color); background:var(--panel-bg-soft-color); }
</style>
