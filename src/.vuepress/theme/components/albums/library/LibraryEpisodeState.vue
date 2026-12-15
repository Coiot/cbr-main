<template>
  <div class="reading-control">
    <select :value="status" :disabled="library.pending[post.path]" :class="{ marked: status !== 'not_started' }"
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
.reading-control { display: grid; gap: .2rem; font-size: .88rem; max-width: 9rem; }
select {
  min-height: 2.5rem;
  width: 100%;
  padding: .35rem .65rem;
  color: var(--archive-muted);
  background: var(--panel-bg-soft-color);
  border: 1px solid var(--panel-border-color);
  border-radius: .55rem;
  font: inherit;
  cursor: pointer;
}
select:hover { border-color: var(--archive-accent); }
.marked, [role="alert"] { color: var(--archive-accent); }
</style>
