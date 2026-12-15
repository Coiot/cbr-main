<template>
  <Draggable :model-value="items" :tag="ranked ? 'ol' : 'ul'" :item-key="id => id"
    class="choices" :class="{ dropzone: ranked, 'drop-ready': dragging && ranked, empty: !items.length, collapsed: !ranked && !items.length && !dragging }"
    :aria-label="ranked ? 'Your ranking' : 'Available candidates'"
    group="regional-ballot" :sort="ranked" :handle="coarse ? '.touch-grip' : '.grip'" :disabled="!!lockedReason || (compact && !ranked)" :animation="reducedMotion ? 0 : 150"
    ghost-class="drop-slot" chosen-class="picked" fallback-class="drag-copy" :force-fallback="true"
    :fallback-on-body="!compact" :fallback-tolerance="4" :scroll-sensitivity="70"
    @update:model-value="$emit('update:items', $event)" @start="$emit('drag', true)" @end="$emit('drag', false)">
    <template #item="{ element:id, index }">
      <li class="choice" :data-choice="id" @focusin="highlight(id)" @focusout="highlight(null)" @pointerenter="highlight(id)" @pointerleave="highlight(null)">
        <span class="grip" :tabindex="!lockedReason && ranked ? 0 : undefined" :class="{ movable: !lockedReason && (!compact || ranked) }" role="group"
          :aria-label="ranked ? label(id) + '. Use up and down arrows to reorder.' : label(id)"
          @keydown.up.prevent="move(index, -1, $event)" @keydown.down.prevent="move(index, 1, $event)">
          <span v-if="ranked || (coarse && !compact)" aria-hidden="true" class="dots touch-grip">{{ ranked ? '⠿' : '→' }}</span>
          <b v-if="ranked" class="rank">{{ index+1 }}</b>
          <slot name="icon" :candidate="candidates[id-1]">
            <span v-if="emblem" aria-hidden="true" class="vote-crest" :style="emblem(id)" />
          </slot>
          <span><strong>{{ candidates[id-1].name }}</strong><small>{{ candidates[id-1].leader }}</small></span>
        </span>
        <span class="actions">
          <template v-if="ranked">
            <BallotButton :reason="moveReason(index, -1)" :aria-label="'Move '+label(id)+' up'" @activate="move(index,-1, $event)">↑</BallotButton>
            <BallotButton :reason="moveReason(index, 1)" :aria-label="'Move '+label(id)+' down'" @activate="move(index,1, $event)">↓</BallotButton>
          </template>
          <BallotButton data-transfer :reason="lockedReason" :aria-label="(ranked ? 'Remove ' : 'Rank ') + label(id)"
            @activate="transfer(id,index,$event)">{{ ranked ? '×' : '+' }}</BallotButton>
        </span>
      </li>
    </template>
    <template #footer>
      <li v-if="ranked && !items.length" class="empty-message">
        <strong>{{ compact ? 'Your ranking is empty' : 'Drop your first choice here' }}</strong><small>{{ compact ? 'Use + beside a candidate to start.' : 'Or use + beside a candidate.' }}</small>
      </li>
    </template>
  </Draggable>
  <span class="sr-only" role="status">{{ announcement }}</span>
</template>
<script setup>
import { nextTick, onMounted, onBeforeUnmount, ref } from 'vue';
import BallotButton from './BallotButton.vue';
import Draggable from 'vuedraggable';
const props = defineProps({ emblem:Function, compact:Boolean, items:Array, candidates:Array, lockedReason:String, ranked:Boolean, dragging:Boolean });
const emit = defineEmits(['update:items','transfer','drag','highlight']);
const reducedMotion = ref(false), coarse = ref(false), announcement = ref('');
function highlight(id) { if (props.emblem) emit('highlight',id); }
let pointer;
function updatePointer() { coarse.value = pointer.matches; }
onMounted(() => {
  reducedMotion.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  pointer = window.matchMedia('(any-pointer: coarse)');
  updatePointer();
  pointer.addEventListener('change', updatePointer);
});
onBeforeUnmount(() => pointer?.removeEventListener('change', updatePointer));
function label(id) { const c = props.candidates[id-1]; return [c.name, c.leader].filter(Boolean).join(', '); }
function moveReason(index, offset) {
  if (props.lockedReason) return props.lockedReason;
  if (props.items.length === 1) return 'Add a second candidate to change the order.';
  if (index + offset < 0) return 'Already first. Use the down arrow to move this choice lower.';
  if (index + offset >= props.items.length) return 'Already last. Use the up arrow to move this choice higher.';
  return '';
}
function transfer(id, index, event) {
  const list = event.currentTarget.closest('.choices');
  const grid = list.closest('.ballot-grid');
  emit('transfer', id);
  if (event.detail !== 0) return;
  announcement.value = props.ranked ? label(id) + ' removed from ranking.' : label(id) + ' added to ranking.';
  nextTick(() => {
    const controls = list.querySelectorAll('[data-transfer]');
    const next = controls[Math.min(index, controls.length - 1)] || grid?.querySelector('[data-ranking-toggle]') || grid?.querySelector('[data-choice="'+id+'"] [data-transfer]');
    if (list.closest('dialog') && !controls.length) list.closest('dialog').querySelector('button')?.focus();
    else next?.focus();
  });
}
function move(index, offset, event) {
  const target = index + offset;
  if (!props.ranked || props.lockedReason || target < 0 || target >= props.items.length) return;
  const next = [...props.items];
  next.splice(target, 0, next.splice(index, 1)[0]);
  const control = event.currentTarget;
  emit('update:items', next);
  announcement.value = label(next[target]) + ', rank ' + (target + 1) + ' of ' + next.length;
  nextTick(() => {
    const target = control.getAttribute('aria-disabled') === 'true' ? control.closest('li')?.querySelector('.grip') : control;
    target?.focus({ preventScroll:true });
  });
}
</script>
<style scoped>
.choices { container:choices / inline-size; padding:0; margin:.8rem 0 0; list-style:none; min-height:3.5rem; }
.choices.collapsed { display:none; }
.empty-message { padding:1rem .25rem; color:var(--color-text-muted); pointer-events:none; }
.dropzone.empty { display:grid; align-content:center; min-height:9rem; padding:.75rem; border:2px dashed var(--panel-border-color); border-radius:.65rem; }
.dropzone .empty-message { text-align:center; }
.dropzone .empty-message strong { display:block; color:var(--panel-text-color); }
.dropzone .empty-message small { margin-top:.25rem; }
.choices:has(.drop-slot) .empty-message { display:none; }
.choices.drop-ready { outline:2px dashed var(--accent-color); outline-offset:2px; background:var(--panel-bg-soft-color); }
.choice { display:flex; align-items:center; gap:.5rem; padding:.5rem .2rem; border-top:1px solid var(--panel-border-color); background:var(--panel-bg-color); }
.grip { display:flex; align-items:center; gap:.5rem; flex:1; min-width:0; }
/* Sortable moves the drag copy outside the .voting-ui container. */
.choice .vote-crest { flex:none; width:2.25rem; height:2.25rem; border-radius:50%; background-repeat:no-repeat; pointer-events:none; }
.grip.movable { cursor:grab; user-select:none; }

.dots { touch-action:none; padding:.4rem .15rem; color:var(--color-text-muted); font-size:1.25rem; }
.grip:focus-visible { outline:2px solid var(--accent-color); }
:root[data-theme="light"] .choice strong { color:var(--panel-text-color); }
small { display:block; color:var(--color-text-muted); line-height:1.3; }
.rank { color:var(--field-label-color); }
.actions { display:flex; gap:.15rem; }
.actions :deep(button) { min-height:44px; min-width:44px; padding:.2rem; }
.sr-only { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap; }
@media (any-pointer:coarse) {
  .grip.movable { cursor:auto; }
  .dots { display:grid; place-items:center; min-height:44px; min-width:44px; }
  .grip.movable .dots { cursor:grab; }
}
@container choices (max-width:26rem) {
  .dropzone .grip { flex-basis:100%; }
  .dropzone .actions { gap:.45rem; }
  .choice .dots { min-width:1.8rem; }
  .choice .vote-crest { width:1.75rem; height:1.75rem; }
  .choice { flex-wrap:wrap; }
  .grip { flex:1 1 8rem; }
  .actions { margin-inline-start:auto; }
}
.choice.drop-slot { outline:2px dashed var(--accent-color); outline-offset:-2px; background:var(--panel-bg-soft-color); }
.drop-slot > * { opacity:.35; }
.choice.drag-copy { background:var(--panel-bg-color); color:var(--panel-text-color); border:2px solid var(--accent-color); border-radius:.5rem; box-shadow:0 5px 16px #0006; opacity:.95 !important; cursor:grabbing; }
.drag-copy .actions { visibility:hidden; }
.choice:focus-within,.choice:hover { background:var(--panel-bg-soft-color); }
</style>
