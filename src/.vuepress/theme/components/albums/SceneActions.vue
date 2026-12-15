<template>
  <div class="scene-actions">
    <BookmarkButton :active="bookmarked" :aria-pressed="bookmarked" :aria-label="bookmarkAria" :title="bookmarkAria" @toggle="$emit('toggle-bookmark')" />
    <CollectionButton :scenes="[{ path:$route.path,number:sceneNumber }]" />
  </div>
</template>
<script setup>
import BookmarkButton from '../../layout/BookmarkButton.vue';
import CollectionButton from '../collections/CollectionButton.vue';
defineProps({ bookmarked: Boolean, bookmarkAria: String, sceneNumber: Number });
defineEmits(['toggle-bookmark']);
</script>
<style scoped>
.scene-actions { display: flex; align-items: center; gap: .4rem; }
.scene-actions :deep(:where(button)) {
  display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box;
  color: color-mix(in srgb, var(--panel-text-color) 82%, transparent); background: var(--panel-bg-color);
  width: 39px; height: 39px; border-radius: .62rem; border: 1px solid var(--panel-border-color);
  padding: 0; cursor: pointer;
}
.scene-actions :deep(button:is(:hover,.active,[aria-pressed=true])) {
  color: var(--field-label-color); border-color: var(--field-label-color);
  background: color-mix(in srgb,var(--accent-color) 9%,var(--panel-bg-color));
}
.scene-actions :deep(.bookmark-icon) { width: 1.35rem; height: 1.35rem; }
@media(max-width: 700px) {
  .scene-actions :deep(.bookmark-button) { display: none; }
  .scene-actions { gap: .28rem; }
  .scene-actions :deep(:where(button)) { width: 44px; height: 44px; }
}
</style>
