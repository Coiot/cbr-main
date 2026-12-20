<template>
  <div class="reading-control">
    <select :value="status" :disabled="library.pending[post.path]" :class="{ marked: status !== 'not_started', done: status === 'finished' }"
      :aria-label="'Reading status for ' + (label || post.frontmatter.title || post.title)" @change="changeStatus">
      <option value="not_started">Not started</option>
      <option value="in_progress">In progress</option>
      <option value="finished">✓ Finished</option>
    </select>
    <span v-if="library.pending[post.path]" role="status">Saving…</span>
    <span v-if="library.errors[post.path]" role="alert">{{ library.errors[post.path] }}</span>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { readingLibrary, readingStatus } from './readingLibrary.js';

const props = defineProps({ label: String, post: { type: Object, required: true } });
const library = readingLibrary.state;
const status = computed(() => readingStatus(library.records[props.post.path]));
async function changeStatus(event) {
  const select = event.target;
  await readingLibrary.setStatus(props.post.path, select.value);
  select.value = status.value;
}
</script>

<style scoped>
.reading-control {display:grid; gap:.2rem; font-size:.88rem; width:min(100%,8.8rem)}
[role="alert"] {color:var(--archive-accent)}
.reading-control select {
  width:100%; padding-block:.35rem; border:1px solid var(--panel-border-color); font:inherit; cursor:pointer;
  --ink:var(--archive-muted); --base:var(--panel-bg-elevated-color);
  color:var(--ink); background:var(--base); font-weight:600; border-radius:.58rem;
  min-height:2.65rem; padding-inline:.72rem 1.6rem; appearance:none;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 8' width='12' height='8'%3E%3Cpath d='M1 1l5 5 5-5' fill='none' stroke='%23c29348' stroke-width='2.4'/%3E%3C/svg%3E");
  background-repeat:no-repeat; background-position:right .65rem center;
}
.reading-control select.marked { --ink:var(--archive-accent); --base:var(--archive-tint); border-color:color-mix(in srgb,currentColor 48%,var(--panel-border-color)); }
.reading-control select.done { --ink:color-mix(in srgb,#17ae86 54%,var(--panel-text-color)); --base:color-mix(in srgb,#1ba884 14%,var(--panel-bg-color)); }
.reading-control select:hover { border-color:var(--ink); }
.reading-control option { background:var(--panel-bg-color); color:var(--panel-text-color); }
@media (forced-colors:active){ .reading-control select {appearance:auto;background-image:none} }
</style>
