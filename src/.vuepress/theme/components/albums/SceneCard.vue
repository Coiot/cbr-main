<template>
  <article class="cbr-media" :id="id" :aria-label="`Scene ${sceneNumber}`" tabindex="-1">
    <SupporterRecognition v-if="scene.supporter_credits" v-bind="scene.supporter_credits" class="scene-credits" />
    <object v-else-if="scene.slide_svg" class="scene-image scene-image--svg" :data="scene.slide_svg"
      type="image/svg+xml" tabindex="-1" :aria-label="sceneAlt"></object>
    <SceneImage v-else :src="$assetUrl(scene.slide_url)" :alt="sceneAlt"
      class="scene-image" zoom :eager="sceneNumber === 1" />
    <SceneSlideContent v-bind="$attrs" :scene="scene" :scene-number="sceneNumber" />
  </article>
</template>
<script setup>
import SupporterRecognition from '../supporters/SupporterRecognition.vue';
import SceneSlideContent from './SceneSlideContent.vue';
import SceneImage from './SceneImage.vue';
defineOptions({ inheritAttrs: false });
defineProps({ scene: Object, sceneNumber: Number, sceneAlt: String, id: String });
</script>
<style scoped>
.cbr-media { min-width: 0; max-width: 100%; overflow: clip; border: 1px solid var(--panel-border-color); border-radius: .9rem; background: var(--panel-bg-color); }
.scene-credits { border: 0; border-bottom: 1px solid var(--panel-border-color); border-radius: 0; }
.scene-image { display: block; width: 100%; height: auto; }
.scene-image--svg { min-height: 12rem; border: none; }
</style>
