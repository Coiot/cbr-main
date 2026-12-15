<template>
  <div class="ballot-progress supporter-panel">
    <button ref="anchor" type="button" class="picker" aria-haspopup="dialog" :aria-expanded="open"
      aria-controls="region-choices" @click="open = !open">
      <ReaderIcon name="list" />{{ region.name }}<small>Change region</small>
    </button>
    <div class="progress-count">
      <div class="vote-row">
        <strong>{{ complete }} of {{ regions.length }} reviewed</strong>
        <small>{{ skipped }} skipped</small>
      </div>
      <progress :value="complete" :max="regions.length" aria-label="Regions reviewed" />
    </div>
    <button v-if="next" type="button" @click="$emit('select',next.id)">Next unfinished →</button>
    <button v-else-if="complete === regions.length" type="button" @click="$emit('review')">Review week →</button>
  </div>
  <CollectionPopover v-if="open" :anchor="anchor" title="Voting regions" close-label="Close regions"
    popover-id="region-choices" @close="open = false">
    <button v-for="row in regions" :key="row.id" class="region-item" type="button" :aria-current="region.id === row.id ? 'step' : undefined"
      @click="open = false; $emit('select',row.id)">
      <span>{{ row.number }} · {{ row.name }}</span>
      <small v-if="unfinished(row)">{{ drafts[row.id] ? 'Draft' : 'Not started' }}</small>
      <small v-else>{{ saved[row.id]?.length ? '✓ Ranked' : 'Skipped' }}</small>
    </button>
  </CollectionPopover>
</template>
<script setup>
import { ref } from 'vue';
import ReaderIcon from '../albums/ReaderIcon.vue';
import CollectionPopover from '../collections/CollectionPopover.vue';
defineProps({ region:Object, regions:Array, complete:Number, skipped:Number, next:Object, saved:Object, drafts:Object, unfinished:Function });
defineEmits(['select','review']);
const anchor = ref(), open = ref(false);
</script>
<style scoped>
.ballot-progress { display:flex; align-items:center; flex-wrap:wrap; gap:.9rem; margin-bottom:1rem; padding:.85rem; }
.progress-count { flex:1 1 12rem; min-width:0; }
.progress-count progress { width:100%; display:block; height:.6rem; margin-top:.4rem; border:none; accent-color:var(--accent-color); background:var(--panel-bg-soft-color); border-radius:.3rem; overflow:hidden; }
progress::-moz-progress-bar { background:var(--accent-color); }
progress::-webkit-progress-bar { background:var(--panel-bg-soft-color); }
progress::-webkit-progress-value { background:var(--accent-color); }
.picker small,.progress-count small { font-weight:400; color:var(--color-text-muted); }
.region-item { border:0; border-top:1px solid var(--panel-border-color); background:transparent; color:var(--panel-text-color); padding:.6rem; min-height:44px; display:flex; gap:.7rem; align-items:center; justify-content:space-between; width:100%; font:inherit; cursor:pointer; text-align:left; }
.region-item[aria-current],.region-item:hover { background:var(--panel-bg-soft-color); color:var(--field-label-color); }
.region-item:focus-visible { outline:2px solid var(--field-label-color); outline-offset:-2px; }
.region-item small { white-space:nowrap; }
@container voting (max-width:42rem) {
  .ballot-progress { gap:.6rem; }
  .progress-count { order:-1; flex-basis:100%; }
  .ballot-progress button { flex:1; font-size:.9rem; padding:.4rem; }
  .picker small { display:none; }
}
</style>
