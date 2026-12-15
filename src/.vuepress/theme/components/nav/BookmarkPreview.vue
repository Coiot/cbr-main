<template>
  <span class="bookmark-preview" aria-hidden="true">
    <img v-if="image" :src="image" alt="" decoding="async" @error="fallback" />
    <ReaderIcon v-else :name="fallbackIcon" :size="21" />
  </span>
</template>

<script>
import ReaderIcon from '../albums/ReaderIcon.vue';
import { thumbnailUrl } from '../spotlight/spotlightPresentation.mjs';
import { albumImages } from '../albums/albumImages.mjs';

export default {
  components: { ReaderIcon },
  props: { item: { type: Object, required: true }, fallbackIcon: { type: String, default: "bookmark" } },
  data: () => ({ original: '', image: '' }),
  mounted() {
    if (!window.IntersectionObserver) return this.load();
    this._observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        this._observer.disconnect();
        this.load();
      }
    });
    this._observer.observe(this.$el);
  },
  beforeUnmount() { this._observer?.disconnect(); },
  methods: {
    async load() {
      const { dataUrl, image, scene } = this.item;
      this.original = image || (dataUrl && (await albumImages(this.$withBase(dataUrl)))[scene - 1]) || '';
      this.image = thumbnailUrl(this.original);
    },
    fallback() { this.image = this.image === this.original ? '' : this.original; },
  },
};
</script>

<style scoped>
.bookmark-preview {
  display: grid;
  place-items: center;
  aspect-ratio: 16 / 10;
  overflow: hidden;
  border-radius: .42rem;
  background: var(--panel-bg-soft-color);
  color: var(--muted);
}
.bookmark-preview img { display: block; width: 100%; height: 100%; min-height: 0; object-fit: cover; }
</style>
