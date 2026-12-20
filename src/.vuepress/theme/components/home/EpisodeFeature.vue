<template>
  <section class="home-feature" :class="{ opening }">
    <img v-if="image" :key="image" class="home-artwork spoiler-preview" :src="$assetUrl(image)" alt="" fetchpriority="high" />
    <slot name="controls" />
    <div class="home-caption">
      <div class="home-label">
        {{ activeSeasonLabel }} {{ episode.hidden ? 'Latest episode' : episode.label }}
        <slot name="status" />
      </div>
      <component :is="opening ? 'h2' : 'h1'" class="spoiler-preview">{{ episode.hidden ? episode.label : episode.title }}</component>
      <p v-if="episode.hidden">Finish an episode to reveal its rankings and the next episode.</p>
      <p v-else-if="description" class="spoiler-preview">{{ description }}</p>
      <div class="home-byline">
        <span v-if="meta.narrated_by"><ReaderIcon name="mic" :size="16" />{{ meta.narrated_by }}</span>
        <span v-if="episode.scenes"><ReaderIcon name="layers" :size="16" />{{ episode.scenes }} scenes</span>
        <span v-if="opening && meta.reading_minutes"><ReaderIcon name="clock" :size="16" />{{ meta.reading_minutes }} min read</span>
        <span v-else-if="episode.date"><ReaderIcon name="calendar" :size="16" />{{ episode.date }}</span>
      </div>
      <router-link class="home-feature-link" :to="episode.to || episode.path">
        <span class="home-button">
          {{ action }}
          <SpoilerBadge :placement="opening ? 'corner' : 'inline'" :to="episode.path" label="This episode is ahead of your reading progress" />
          <ReaderIcon name="next" />
        </span>
      </router-link>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import { activeSeasonLabel } from '../../../../shared/seasons.mjs';
import ReaderIcon from '../albums/ReaderIcon.vue';

const props = defineProps({
  episode: { type: Object, required: true },
  image: String,
  description: String,
  action: { type: String, required: true },
  opening: Boolean,
});
const meta = computed(() => props.episode.post.frontmatter);
</script>

<style scoped>
.home-feature {
  isolation: isolate;
  position: relative;
  display: flex;
  align-items: end;
  min-width: 0;
  overflow: hidden;
  color: #fff;
  background: #151515;
  border: 1px solid var(--panel-border-color);
  border-radius: 15px;
  line-height: 1.42;
  text-shadow: none;
}
.home-feature, .home-feature * { box-sizing: border-box; }
.home-label, .home-button, .home-byline, .home-byline span { display: flex; align-items: center; gap: 8px; }
.home-label { font-weight: bold; letter-spacing: .1em; text-transform: uppercase; flex-wrap: wrap; }
.home-feature-link:focus-visible { outline: 3px solid #fff; outline-offset: 3px; }
.home-feature .home-artwork, .home-feature::after {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  z-index: -2;
}
.home-feature::after {
  content: "";
  background: linear-gradient(0deg, rgb(10 11 12 / .98), rgb(9 10 11 / .66) 41%, transparent 93%),
    linear-gradient(62deg, rgb(6 9 11 / .82), transparent 80%);
  z-index: -1;
}
.home-caption .home-label { color: var(--accent-color); font-size: 14px; }
.home-caption :is(h1, h2) {
  font-size: clamp(30px, 3.55vw, 46px);
  line-height: 1.12;
  margin: .15em 0 .3em;
  letter-spacing: -.022em;
}
.home-caption p { margin: 0; max-width: 525px; font-size: 17px; color: #f3f2ee; line-height: 1.47; }
.home-byline { gap: 8px 20px; flex-wrap: wrap; font-size: 14px; color: #eeeded; margin: 16px 0 21px; }
.home-byline span { gap: 6px; }
.home-feature-link { display: block; width: fit-content; }
.home-feature .home-button {
  justify-content: center;
  gap: 12px;
  font-weight: bold;
  font-size: 16px;
  line-height: 1.25;
  min-height: 45px;
  border-radius: 10px;
  padding: 9px 18px;
  background: #151515ba;
  color: white;
  border: 1px solid #ffffff99;
}
.home-feature-link::after { content: ""; position: absolute; inset: 0; }
/* Follow the stretched episode link so the separate spoiler toggle stays independent. */
.home-feature:has(.home-feature-link:is(:hover, :focus-visible)) {
  border-color: var(--accent-color);
}
.home-feature-link:is(:hover, :focus-visible) .home-button {
  background: var(--accent-color);
  border-color: var(--accent-color);
  color: #1b1b1b;
}
@media (prefers-reduced-motion: no-preference) {
  .home-feature { transition: border-color .18s ease; }
  .home-feature .home-button { transition: background-color .18s ease, color .18s ease, border-color .18s ease; }
  .home-feature .home-artwork { transition: transform .35s ease-out; }
  .home-feature .home-button > svg { transition: transform .18s ease-out; }
  .home-feature:has(.home-feature-link:is(:hover, :focus-visible)) .home-artwork { transform: scale(1.025); }
  .home-feature-link:is(:hover, :focus-visible) .home-button > svg { transform: translateX(3px); }
}

.opening {
  align-items: center;
  min-height: 305px;
}
.opening::after {
  background: linear-gradient(90deg, #080b0ef7, #080b0ee0 32%, #080b0e80 58%, transparent 90%);
}
.opening .home-caption { padding: 36px; }
@media (max-width: 760px) {
  .opening { align-items: end; }
  .opening::after {
    background: linear-gradient(0deg, #080b0efc, #080b0edb 55%, #080b0e99 75%, #080b0e18);
  }
  .opening .home-caption { padding: 80px 24px 24px; }
}
@media (max-width: 600px) {
  .opening .home-caption { width: 100%; padding: 72px 17px 17px; }
  .home-feature .home-button { width: 100%; font-size: 15px; }
  .home-caption .home-label { font-size: 12px; }
  .home-caption :is(h1, h2) { font-size: 28px; margin: .2em 0 .3em; }
  .home-caption p { font-size: 15px; }
  .home-byline { gap: 6px 12px; font-size: 13px; margin: 13px 0 16px; }
  .home-byline span { gap: 4px; }
  .home-feature-link { width: 100%; }
}
@media (max-width: 360px) {
  .opening { min-height: auto; }
  .opening .home-caption { padding: 52px 14px 14px; }
  .opening .home-caption h2 { font-size: 1.45rem; }
}
</style>
