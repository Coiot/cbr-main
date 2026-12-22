<template>
  <section
    class="scene-carousel"
    :class="{ 'scene-carousel--fill': fillHeight }"
    aria-roledescription="carousel"
    :aria-label="label"
    tabindex="0"
    @keydown.left.prevent="previous"
    @keydown.right.prevent="next"
  >
    <div
      v-if="showThumbnails && scenes.length > 1"
      ref="thumbnailTrack"
      class="scene-carousel-thumbnails"
      role="group"
      aria-label="Scene thumbnails"
    >
      <button
        v-for="(scene, index) in scenes"
        :key="`thumbnail-${sceneKey(scene, index)}`"
        type="button"
        class="scene-carousel-thumbnail"
        :class="{ 'is-active': index === normalizedActiveIndex }"
        :tabindex="index === normalizedActiveIndex ? 0 : -1"
        :aria-current="index === normalizedActiveIndex ? 'true' : null"
        :aria-label="index < visibleThrough ? `Show ${sceneLabel(scene, index)}` : `Show Scene ${index + 1}`"
        @click="goToSlide(index)"
      >
        <span v-if="index >= visibleThrough" class="concealed"><SpoilerBadge concealed placement="inline" label="Unread scene" /> {{ index + 1 }}</span>
        <ReaderIcon v-else-if="scene.media_placeholder" :name="scene.media_placeholder.icon" :size="24" />
        <img v-else
          :src="sceneImage(scene)"
          alt=""
          loading="lazy"
          decoding="async"
          draggable="false"
        />
      </button>
    </div>

    <div
      class="scene-carousel-stage"
      :class="{ civdeathBorder: activeScene?.death, 'credits-stage': activeScene?.supporter_credits,
        'credits-arrows': activeScene?.supporter_credits && showArrows && scenes.length > 1 }"
      @pointerdown="onPointerDown"
      @pointerup="onPointerUp"
      @pointercancel="clearPointer"
      @click.capture="ignoreSwipeClick"
    >
      <button
        v-if="showArrows && scenes.length > 1"
        type="button"
        class="scene-carousel-arrow scene-carousel-arrow--previous"
        :disabled="!loop && normalizedActiveIndex === 0"
        aria-label="Previous scene"
        @click="previous"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="m15 18-6-6 6-6" />
        </svg>
      </button>

      <Transition :name="transitionName" mode="out-in">
        <div
          v-if="activeScene"
          :key="sceneKey(activeScene, normalizedActiveIndex)"
          class="scene-carousel-active"
        >
          <SupporterRecognition v-if="activeScene.supporter_credits" v-bind="activeScene.supporter_credits"
            class="scene-credits" />
          <div v-else-if="activeScene.media_placeholder" class="scene-media-placeholder">
            <ReaderIcon :name="activeScene.media_placeholder.icon" :size="42" />
            <span>{{ activeScene.media_placeholder.label }}</span>
          </div>
          <slot v-else
            name="media"
            :scene="activeScene"
            :index="normalizedActiveIndex"
          >
            <SceneImage class="scene-carousel-image" :src="sceneImage(activeScene)"
              :alt="sceneLabel(activeScene, normalizedActiveIndex)" zoom eager />
          </slot>
        </div>
      </Transition>

      <span
        v-if="showFraction && scenes.length && !activeScene?.supporter_credits"
        class="scene-carousel-fraction"
        aria-live="polite"
      >
        {{ normalizedActiveIndex + 1 }} / {{ scenes.length }}
      </span>

      <button
        v-if="showArrows && scenes.length > 1"
        type="button"
        class="scene-carousel-arrow scene-carousel-arrow--next"
        :disabled="!loop && normalizedActiveIndex === scenes.length - 1"
        aria-label="Next scene"
        @click="next"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="m9 18 6-6-6-6" />
        </svg>
      </button>
    </div>

    <div v-if="$slots.content && activeScene" class="scene-carousel-content">
      <slot
        name="content"
        :scene="activeScene"
        :index="normalizedActiveIndex"
      />
    </div>
  </section>
</template>

<script>
import SceneImage from "./SceneImage.vue";
import SupporterRecognition from "../supporters/SupporterRecognition.vue";
import { sceneLabel } from "../../../../shared/episode.mjs";
import ReaderIcon from './ReaderIcon.vue';

export default {
  name: "SceneCarousel",
  components: { ReaderIcon, SceneImage, SupporterRecognition },
  emits: ["change"],
  props: {
    scenes: {
      type: Array,
      default: () => [],
    },
    activeIndex: {
      type: Number,
      default: 0,
    },
    visibleThrough: { type: Number, default: Infinity },
    showThumbnails: {
      type: Boolean,
      default: false,
    },
    showFraction: {
      type: Boolean,
      default: true,
    },
    showArrows: {
      type: Boolean,
      default: true,
    },
    touchable: {
      type: Boolean,
      default: true,
    },
    loop: {
      type: Boolean,
      default: true,
    },
    fillHeight: {
      type: Boolean,
      default: false,
    },
    label: {
      type: String,
      default: "Episode scenes",
    },
    sceneKey: {
      type: Function,
      default: (scene, index) =>
        `${index}-${String((scene && scene.scene_title) || "")}`,
    },
  },
  data() {
    return {
      pointerStart: null,
      transitionDirection: 1,
    };
  },
  computed: {
    normalizedActiveIndex() {
      if (!this.scenes.length) {
        return 0;
      }
      const index = Number.isInteger(this.activeIndex) ? this.activeIndex : 0;
      return Math.min(Math.max(index, 0), this.scenes.length - 1);
    },
    activeScene() {
      return this.scenes[this.normalizedActiveIndex] || null;
    },
    transitionName() {
      return this.transitionDirection < 0
        ? "scene-carousel-previous"
        : "scene-carousel-next";
    },
  },
  watch: {
    showThumbnails() { this.$nextTick(this.scrollActiveThumbnailIntoView); },
    normalizedActiveIndex() {
      this.$nextTick(this.scrollActiveThumbnailIntoView);
    },
    scenes() {
      this.$nextTick(this.scrollActiveThumbnailIntoView);
    },
  },
  mounted() {
    this.scrollActiveThumbnailIntoView();
  },
  methods: {
    sceneImage(scene) {
      const url = scene && (scene.slide_svg || scene.slide_url);
      return this.$assetUrl ? this.$assetUrl(url) : url;
    },
    sceneLabel,
    normalizeTarget(index) {
      const count = this.scenes.length;
      if (!count) {
        return 0;
      }
      if (this.loop) {
        return ((index % count) + count) % count;
      }
      return Math.min(Math.max(index, 0), count - 1);
    },
    goToSlide(index, options = {}) {
      if (!this.scenes.length) {
        return;
      }
      const target = this.normalizeTarget(Number(index) || 0);
      this.transitionDirection =
        target === this.normalizedActiveIndex
          ? this.transitionDirection
          : target > this.normalizedActiveIndex
          ? 1
          : -1;
      if (options.emit === false || target === this.normalizedActiveIndex) {
        this.$nextTick(this.scrollActiveThumbnailIntoView);
        return;
      }
      this.$emit("change", target);
    },
    previous() {
      this.transitionDirection = -1;
      this.goToSlide(this.normalizedActiveIndex - 1);
    },
    next() {
      this.transitionDirection = 1;
      this.goToSlide(this.normalizedActiveIndex + 1);
    },
    onPointerDown(event) {
      this._swiped = false;
      if (
        !this.touchable || !event.isPrimary ||
        (event.pointerType === "mouse" && event.button !== 0)
      ) {
        return;
      }
      this.pointerStart = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
      };
    },
    onPointerUp(event) {
      if (
        !this.pointerStart ||
        this.pointerStart.id !== event.pointerId ||
        !this.touchable
      ) {
        this.clearPointer();
        return;
      }
      const deltaX = event.clientX - this.pointerStart.x;
      const deltaY = event.clientY - this.pointerStart.y;
      this.clearPointer();
      if (
        Math.abs(deltaX) >= 48 &&
        Math.abs(deltaX) > Math.abs(deltaY) * 1.25
      ) {
        this._swiped = true;
        deltaX < 0 ? this.next() : this.previous();
      }
    },
    ignoreSwipeClick(event) {
      // A swipe that ends on the image can also dispatch a click to enlarge it.
      if (this._swiped && event.detail) {
        event.preventDefault();
        event.stopPropagation();
        this._swiped = false;
      }
    },
    clearPointer() {
      this.pointerStart = null;
    },
    scrollActiveThumbnailIntoView() {
      const track = this.$refs.thumbnailTrack;
      const target = track?.children[this.normalizedActiveIndex];
      if (!target) return;
      if (track.contains(document.activeElement)) target.focus({ preventScroll: true });
      const bounds = track.getBoundingClientRect(), rect = target.getBoundingClientRect();
      // Only move the filmstrip. scrollIntoView also shifts the reading page.
      track.scrollLeft += (rect.left + rect.right - bounds.left - bounds.right) / 2;
    },
  },
};
</script>

<style scoped>
.scene-carousel {
  inline-size: 100%;
  min-inline-size: 0;
}

.scene-carousel:focus-visible {
  outline: 2px solid var(--page-text-color);
  outline-offset: -2px;
}

.scene-carousel--fill {
  block-size: 100%;
  min-block-size: 0;
}

.scene-carousel-thumbnails {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(112px, 1fr);
  gap: 0.7rem;
  margin-block-end: 1rem;
  padding-block: 0.2rem 0.45rem;
  overflow-x: auto;
  overscroll-behavior-inline: contain;
  scrollbar-width: thin;
  scroll-snap-type: inline proximity;
}

.scene-carousel-thumbnail {
  position: relative;
  min-inline-size: 0;
  aspect-ratio: 16 / 9;
  padding: 0;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--accent-color), transparent 62%);
  border-radius: 4px;
  background: #111;
  opacity: 0.72;
  cursor: pointer;
  scroll-snap-align: center;
  transition:
    border-color 160ms ease,
    opacity 160ms ease,
    transform 160ms ease;
}

.scene-carousel-thumbnail:hover,
.scene-carousel-thumbnail:focus-visible,
.scene-carousel-thumbnail.is-active {
  border-color: var(--accent-color);
  opacity: 1;
}

.scene-carousel-thumbnail.is-active {
  box-shadow: inset 0 4px 0 var(--accent-color);
  transform: translateY(-2px);
}

.scene-carousel-thumbnail img {
  display: block;
  inline-size: 100%;
  block-size: 100%;
  object-fit: cover;
}

.scene-carousel-stage {
  position: relative;
  inline-size: 100%;
  min-inline-size: 0;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  background: #050505;
  touch-action: pan-y pinch-zoom;
}

.scene-carousel--fill .scene-carousel-stage,
.scene-carousel--fill .scene-carousel-active {
  block-size: 100%;
  min-block-size: 0;
  aspect-ratio: auto;
}

.scene-carousel-active {
  inline-size: 100%;
  block-size: 100%;
}

.scene-carousel-thumbnail > svg { color: var(--accent-color); vertical-align: middle; }
.scene-media-placeholder {
  display: grid;
  place-content: center;
  justify-items: center;
  gap: .55rem;
  block-size: 100%;
  background: var(--panel-bg-soft-color);
  color: var(--field-label-color);
  font-weight: 700;
}

/* Credits replace the image slot, including the fullscreen zoom surface. */
.credits-stage { aspect-ratio: auto; background: var(--panel-bg-color); }
.credits-arrows { box-sizing: border-box; padding-inline: 2.6rem; }
.credits-arrows .scene-carousel-arrow { inline-size: 2.6rem; color: var(--panel-text-color); }
.credits-arrows .scene-carousel-arrow svg { inline-size: 1.7rem; }
.credits-stage .scene-credits { border: 0; border-radius: 0; border-bottom: 1px solid var(--panel-border-color); }
.scene-carousel--fill .scene-credits { block-size: 100%; overflow-y: auto; overscroll-behavior: contain; }
.scene-carousel:not(.scene-carousel--fill) .credits-stage .scene-carousel-active { block-size: auto; }

.scene-carousel-image {
  display: block;
  inline-size: 100%;
  block-size: 100%;
  object-fit: contain;
  background: #050505;
}

.scene-carousel-arrow {
  position: absolute;
  inset-block: 0;
  z-index: 5;
  inline-size: clamp(3rem, 8vw, 6rem);
  padding: 0;
  border: 0;
  color: rgba(255, 255, 255, 0.78);
  background: transparent;
  cursor: pointer;
  opacity: 0.7;
  transition:
    color 160ms ease,
    opacity 160ms ease,
    background 160ms ease;
}

.scene-carousel-arrow:hover,
.scene-carousel-arrow:focus-visible {
  color: #fff;
  background: linear-gradient(
    90deg,
    rgba(0, 0, 0, 0.36),
    rgba(0, 0, 0, 0)
  );
  opacity: 1;
}

.scene-carousel-arrow--previous {
  inset-inline-start: 0;
}

.scene-carousel-arrow--next {
  inset-inline-end: 0;
}

.scene-carousel-arrow--next:hover,
.scene-carousel-arrow--next:focus-visible {
  background: linear-gradient(
    270deg,
    rgba(0, 0, 0, 0.36),
    rgba(0, 0, 0, 0)
  );
}

.scene-carousel-arrow svg {
  inline-size: clamp(2rem, 5vw, 4rem);
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.scene-carousel-fraction {
  position: absolute;
  inset-block-start: 0.75rem;
  inset-inline-start: 0.75rem;
  z-index: 6;
  border: 1px solid var(--accent-color);
  border-radius: 0.3em;
  padding: 0.5em 1em;
  color: #fff;
  background: color-mix(in srgb, var(--accent-color), #6b5a34 52%);
  box-shadow: 2px 2px 2px rgba(45, 40, 5, 0.3);
  font-weight: 800;
  text-shadow: var(--narration-shadow);
  transition: opacity 180ms ease;
}

.scene-carousel-fraction:hover {
  opacity: 0;
}

.scene-carousel-content {
  min-inline-size: 0;
}

.scene-carousel-next-enter-active,
.scene-carousel-next-leave-active,
.scene-carousel-previous-enter-active,
.scene-carousel-previous-leave-active {
  transition:
    opacity 180ms ease,
    transform 220ms ease;
}

.scene-carousel-next-enter-from,
.scene-carousel-previous-leave-to {
  opacity: 0;
  transform: translateX(2%);
}

.scene-carousel-next-leave-to,
.scene-carousel-previous-enter-from {
  opacity: 0;
  transform: translateX(-2%);
}

@media (max-width: 600px) {
  .scene-carousel-thumbnails {
    grid-auto-columns: minmax(92px, 28vw);
    gap: 0.45rem;
  }

  .scene-carousel-fraction {
    display: none;
  }

  .scene-carousel-arrow {
    inline-size: 3rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .scene-carousel-next-enter-active,
  .scene-carousel-next-leave-active,
  .scene-carousel-previous-enter-active,
  .scene-carousel-previous-leave-active {
    transition: none;
  }
}
.concealed { display: flex; align-items: center; justify-content: center; gap: .45rem; color: #ddd; font: 700 .88rem Futura,sans-serif; }
.scene-carousel-arrow:disabled { visibility: hidden; }
.scene-carousel--fill { display: flex; flex-direction: column; }
.scene-carousel--fill .scene-carousel-stage { flex: 1; }
.scene-carousel--fill .scene-carousel-thumbnails { flex: none; order: 2; grid-auto-columns: 5.6rem; padding: .55rem; margin: 0; }
@media (max-height: 560px), (max-width: 700px) {
  .scene-carousel--fill .scene-carousel-thumbnails {
    grid-auto-columns: 4.5rem;
    gap: .4rem;
    padding: .3rem;
  }
}
@media (prefers-reduced-motion: reduce) {
  .scene-carousel-active { transition: none !important; animation: none !important; }
}
</style>
