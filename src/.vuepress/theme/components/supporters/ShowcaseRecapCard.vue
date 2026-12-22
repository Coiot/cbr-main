<template>
  <article class="showcase-recap-card" :style="palette" aria-label="Showcase recap card">
    <div v-if="hidden" class="recap-hidden">
      <SpoilerBadge concealed placement="inline" label="Recap may contain spoilers" />
      <button type="button" @click="revealed = true">Show supporter recap</button>
    </div>
    <template v-else>
      <header class="recap-identity">
        <FavoriteCivIcon :civ="recap.civ" class="recap-crest">
          <span class="recap-crest recap-crest-fallback" aria-hidden="true"><ReaderIcon name="star" /></span>
        </FavoriteCivIcon>
        <div><h3>{{ name }}</h3><p>{{ recap.civ }}</p></div>
      </header>
      <div class="recap-record">
        <div v-if="recap.prediction_record?.played">
          <strong>{{ recap.prediction_record.correct }} / {{ recap.prediction_record.played }}</strong>
          <span> correct predictions</span>
        </div>
        <p>{{ predictionScope(recap.prediction_record) }}</p>
      </div>
      <router-link v-if="scene" :to="scene.to" class="recap-scene">
        <img v-if="scene.previewUrl" :src="$assetUrl(scene.previewUrl)" loading="lazy" decoding="async" alt="" />
        <div><span>Favourite scene</span><strong>{{ scene.title }}</strong><small>{{ sceneAlbumLabel(scene, true) }} · Scene {{ scene.sceneNumber }}</small></div>
        <ReaderIcon name="next" :size="18" />
      </router-link>
    </template>
  </article>
</template>

<script>
import FavoriteCivIcon from '../account/FavoriteCivIcon.vue';
import ReaderIcon from '../albums/ReaderIcon.vue';
import SpoilerBadge from '../spoilers/SpoilerBadge.vue';
import { sceneAlbumLabel } from '../spotlight/spotlightModel.mjs';
import { predictionScope, recapPalette } from './showcaseRecap.mjs';

export default {
  components: { FavoriteCivIcon, ReaderIcon, SpoilerBadge },
  props: { recap: { type: Object, required: true }, name: String, scene: Object, preview: Boolean },
  data: () => ({ revealed: false }),
  computed: {
    palette() {
      const { primary, secondary } = recapPalette(this.recap.civ);
      return { '--recap-primary': primary, '--recap-secondary': secondary };
    },
    hidden() {
      if (this.preview || this.revealed || !this.$spoilers.hidden) return false;
      const record = this.recap.prediction_record;
      return !this.scene || this.$spoilers.warns(this.scene.to) ||
        !!record && record.through_episode > (this.$spoilers.reached['s' + record.season] ?? -1);
    },
  },
  watch: { recap() { this.revealed = false; }, '$spoilers.hidden'() { this.revealed = false; } },
  methods: { predictionScope, sceneAlbumLabel },
};
</script>

<style scoped>
.showcase-recap-card {
  min-width: 0;
  overflow: hidden;
  border: 1px solid var(--panel-border-color);
  border-radius: .9rem;
  background: var(--panel-bg-color);
  box-shadow: inset 0 3px var(--recap-secondary);
  color: var(--panel-text-color);
}
.recap-identity {
  display: flex;
  align-items: center;
  gap: .8rem;
  padding: 1rem 1.1rem;
  border-inline-start: .45rem solid var(--recap-primary);
  background: color-mix(in srgb, var(--recap-primary) 19%, var(--panel-bg-color));
}
.recap-identity .recap-crest { inline-size: 3rem; flex: none; }
.recap-crest-fallback { display: grid; place-items: center; aspect-ratio: 1; border-radius: 50%; background: var(--recap-primary); color: var(--recap-secondary); }
.recap-identity h3 { margin: 0; font-size: clamp(1.2rem, 4vw, 1.6rem); overflow-wrap: anywhere; }
.recap-identity p, .recap-record p { margin: 0; color: var(--color-text-muted); }
.recap-record { padding: .85rem 1.1rem; }
.recap-record strong { font-size: 1.5rem; font-variant-numeric: tabular-nums; }
.recap-record p { font-size: .88rem; }
.recap-scene {
  display: flex;
  align-items: center;
  gap: .75rem;
  padding: .8rem 1.1rem;
  border-top: 1px solid var(--panel-border-color);
  color: inherit;
  text-decoration: none;
}
.recap-scene img { inline-size: clamp(3rem, 12vw, 7rem); aspect-ratio: 16/9; object-fit: cover; border-radius: .35rem; }
.recap-scene div { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.recap-scene span, .recap-scene small { display: block; font-size: .85rem; color: var(--color-text-muted); }
.recap-scene:hover strong { text-decoration: underline; }
.recap-scene:focus-visible { outline: 2px solid var(--field-label-color); outline-offset: -3px; }
.recap-hidden { display: flex; flex-wrap: wrap; align-items: center; gap: .65rem; padding: 1rem; }
</style>
