<template>
  <div class="h-narration">
    <div class="scene-heading">
      <h2>
        <span v-if="showSceneNumber || (!scene.scene_title && !scene.scene_title_html)" class="scene-number">Scene {{ sceneNumber }}</span>
        <span v-if="scene.scene_title_html" v-html="scene.scene_title_html"></span>
        <template v-else-if="scene.scene_title && scene.scene_number != scene.scene_title">{{ scene.scene_title }}</template>
      </h2>
      <SceneActions :bookmarked="bookmarked" :bookmark-aria="bookmarkAria" :scene-number="sceneNumber"
        @toggle-bookmark="$emit('toggle-bookmark')" />
    </div>
    <div class="narrations" v-html="scene.narration"></div>
    <div class="narrations reporter" v-if="scene.reporter" v-html="scene.reporter"></div>
    <SupportersCreditLink :scene="scene" />
    <ReactionPanel :key="sceneNumber" :scene-number="sceneNumber"
      :reaction-display="reactionDisplay" :scene-counts="sceneCounts" :user-reaction="userReaction"
      :auth-user="authUser" @toggle-reaction="(number, key) => $emit('toggle-reaction', number, key)" />
  </div>
</template>

<script setup>
import SceneActions from './SceneActions.vue';
import SupportersCreditLink from '../supporters/SupportersCreditLink.vue';
import ReactionPanel from './ReactionPanel.vue';

defineProps({
  scene: Object, sceneNumber: Number, showSceneNumber: Boolean, bookmarked: Boolean,
  bookmarkAria: String, reactionDisplay: Object, sceneCounts: Object, userReaction: String,
  authUser: Object, reactionVersion: [String, Number],
});
defineEmits(['toggle-bookmark', 'toggle-reaction']);
</script>

<style scoped>
.h-narration {
  min-width: 0;
  width: min(var(--reader-width, 100%), calc(100% - 3rem));
  margin-inline: auto;
  padding-block: 1.55rem;
  color: var(--panel-text-color);
  overflow-wrap: anywhere;
  text-shadow: none;
  container-type: inline-size;
}
.scene-heading { display: flex; align-items: start; justify-content: space-between; gap: .6rem; }
.scene-heading h2 { margin: 0; padding: 0; border: 0; font-size: 1.65rem; letter-spacing: -.012em; line-height: 1.22; font-weight: 700; color: inherit; }
.scene-number { display: block; margin-bottom: .33rem; font-size: .76rem; letter-spacing: .11em; text-transform: uppercase; color: var(--field-label-color); }
.narrations {
  font-size: var(--reader-size, 18px);
  font-weight: 400;
  line-height: 1.58;
  padding: 0;
  margin-top: .85rem;
  text-wrap: pretty;
}
.narrations :deep(p) { font: inherit; margin: .65em 0 0; line-height: inherit; }
.narrations :deep(img) { max-inline-size: 100%; height: auto; }
.reporter { color: color-mix(in srgb, var(--panel-text-color) 84%, transparent); }
@container (max-width: 455px) {
  .scene-heading h2 { font-size: 1.23rem; }
  .scene-number { font-size: .72rem; }
}
@container (max-width: 255px) {
  .scene-heading { gap: .4rem; }
  .scene-heading h2 { min-width: 0; }
}
@media (max-width: 700px) {
  .h-narration { width: calc(100% - var(--reader-inset, 1.85rem)); padding-block: 1rem; }
  .narrations { font-size: var(--reader-size, 16px); line-height: 1.5; margin-top: .7rem; }
}
:deep(.narrations details) {
  margin: 0.75rem 0 0;
  border: 1px solid color-mix(in srgb, var(--accent-color), transparent 72%);
  border-radius: 0.6rem;
  background: color-mix(in srgb, var(--panel-bg-color), white 4%);
  overflow: hidden;
}
:deep(.narrations details > summary) {
  position: relative;
  padding: 0.55rem 0.85rem;
  font-weight: 700;
  text-shadow: none;
  letter-spacing: 0.01em;
  cursor: pointer;
  list-style: none;
  background: color-mix(in srgb, var(--accent-color), transparent 88%);
  transition: background-color 0.2s ease;
}
:deep(.narrations details > summary:hover),
:deep(.narrations details[open] > summary) {
  background: color-mix(in srgb, var(--accent-color), transparent 82%);
}
:deep(.narrations details > summary::-webkit-details-marker) {
  display: none;
}
:deep(.narrations details > summary::before) {
  content: "▸";
  display: inline-block;
  margin-inline-end: 0.45rem;
  color: color-mix(in srgb, var(--accent-color), white 24%);
  transform-origin: 45% 55%;
  transition: transform 0.2s ease;
}
:deep(.narrations details[open] > summary::before) {
  transform: rotate(90deg);
}
:deep(.narrations details > :not(summary)) {
  margin: 0;
  padding: 0.7rem 0.85rem 0.85rem;
}
</style>
