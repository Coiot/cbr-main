<template>
  <div class="start-here">
    <IllustratedIntro class="start-intro">
      <template #title>
        <p class="start-eyebrow">New to Civ Battle Royale?</p>
        <h1>There Can Be Only One</h1>
      </template>
      <template #drawing>
        <img src="../assets/sailor.png" width="565" height="469" alt="" />
      </template>
      <div class="start-description">
        <p>
          Historical civilizations compete in a CPU-only game of Civilization V.
          <span class="intro-detail">Empires fumble, alliances misfire, and the world gradually turns a few colors.</span>
        </p>
        <p>
          Follow the action through screenshots and playful narration.
          <span class="intro-detail">Pick a few favorites and enjoy the chaos.</span>
        </p>
      </div>
    </IllustratedIntro>

    <EpisodeFeature v-if="opening" opening :episode="opening" :image="opening.post.frontmatter.image"
      :description="openingDescription" :action="'Read ' + opening.label" />

    <nav v-if="intro || reading?.to" class="reading-links" aria-label="More ways to start">
      <router-link v-if="intro" :to="intro.path">
        <ReaderIcon name="flag" :size="22" />
        <span>Want to meet the competitors first?<strong>{{ intro.label }} · {{ intro.title }}</strong></span>
        <ReaderIcon name="next" />
      </router-link>
      <router-link v-if="reading?.to" :to="reading.to">
        <span class="spoiler-icon"><ReaderIcon name="book" :size="22" /><SpoilerBadge :to="reading.to" /></span>
        <span>{{ reading.label === 'Return to Bookmark' ? reading.label : 'Continue Reading' }}
          <strong v-if="reading.scene">{{ reading.detail || 'Saved album' }} · Scene {{ reading.scene }}</strong>
          <strong v-else>{{ activeSeasonLabel }} · {{ reading.detail }}</strong>
        </span>
        <ReaderIcon name="next" />
      </router-link>
    </nav>

    <section class="protection" aria-labelledby="spoiler-heading">
      <div>
        <h2 id="spoiler-heading">Following from the beginning?</h2>
        <p id="spoiler-info">Hide future episode titles, screenshots and unread scene previews as you catch up.</p>
        <p class="legend"><SpoilerBadge placement="legend" concealed label="Horus Eye" />
          Look for the Horus Eye on links that may reveal spoilers.</p>
      </div>
      <label>
        Hide spoilers
        <input type="checkbox" role="switch" :checked="spoilers.hidden" aria-describedby="spoiler-info"
          @change="spoilers.setHidden($event.target.checked)" />
      </label>
    </section>

    <section class="guidance" aria-labelledby="start-guidance-title">
      <h2 id="start-guidance-title">How to follow along</h2>
      <div class="steps">
        <div>
          <h3><ReaderIcon name="slides" :size="22" />Read your way</h3>
          <p>Switch between Scroll and Slides, tap a screenshot to enlarge it or adjust the text size in Reading settings.</p>
        </div>
        <div>
          <h3><ReaderIcon name="bookmark" :size="22" />Save your place</h3>
          <p>Pick up where you left off on this device. Bookmark scenes you want to revisit.</p>
        </div>
        <div>
          <h3><ReaderIcon name="react" :size="22" />React to the action</h3>
          <p>Sign in for free to celebrate victories and mourn eliminations with other readers. Choose a reaction below each scene.</p>
        </div>
      </div>
    </section>

    <section class="faq" aria-labelledby="faq-heading">
      <h2 id="faq-heading">Frequently asked questions</h2>
      <div class="questions">
        <details v-for="[question, answer] in questions" :key="question">
          <summary>{{ question }}<ReaderIcon name="right" /></summary>
          <p>{{ answer }}</p>
        </details>
      </div>
      <router-link class="about-link" to="/archive/what-is-the-civ-battle-royale/">
        Learn more about CBR <ReaderIcon name="next" />
      </router-link>
    </section>

    <section class="community" aria-labelledby="start-community-title">
      <h2 id="start-community-title">Join the community</h2>
      <p>Pick a favourite civilization, share your predictions and join the conversation.</p>
      <div class="community-links">
        <a v-for="link in community" :key="link.name" :href="link.url" target="_blank" rel="noopener noreferrer">
          <img :src="link.logo" width="44" height="44" alt="" loading="lazy" />
          <span><strong>{{ link.name }}</strong><small>{{ link.detail }}</small></span>
          <ReaderIcon name="outside" :size="20" />
        </a>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed, inject, onMounted } from 'vue';
import { legacyPages as pages } from '@temp/legacyPages.js';
import { activeSeasonLabel } from '../../../shared/seasons.mjs';
import IllustratedIntro from '../components/IllustratedIntro.vue';
import ReaderIcon from '../components/albums/ReaderIcon.vue';
import { readingLibrary } from '../components/albums/library/readingLibrary.js';
import { community } from '../components/community/communityLinks.js';
import EpisodeFeature from '../components/home/EpisodeFeature.vue';
import { homeFeed, homeReading, openingExcerpt } from '../components/home/homeModel.mjs';

const { opening, intro, episodes } = homeFeed(pages);
const openingDescription = openingExcerpt(opening?.post.frontmatter.description);
const spoilers = inject('spoilers');
const reading = computed(() => spoilers.progressReady
  ? homeReading(pages, episodes, spoilers.records, readingLibrary.state.userId) : null);
onMounted(() => readingLibrary.initialize());

const questions = [
  ['Do I need to own Civilization V?', 'No. You can read every episode in your browser. The narrators explain the action as you go, even if you’ve never played.'],
  ['Do I need to read previous seasons?', 'No. Each season starts with a new lineup and a fresh game. You can jump straight into ' + activeSeasonLabel + '.'],
  ['Can I participate in the game?', 'The CPUs make every decision once the game starts. Before a season begins, you can help vote on which civilizations compete.'],
  ['What are Power Rankings?', 'After each episode, community members rank the civilizations by their chances of winning. Read the matching episode first to avoid spoilers.'],
  ['What is the Cylinder?', 'It’s our nickname for the world map. Travel far enough east and you’ll come back around from the west.'],
  ['How often are episodes released?', 'New episodes come out weekly at midnight UTC during the season.'],
  ['Do I need an account?', 'No. You can read, bookmark scenes and save progress on this device without signing in. A free account lets you react and sync your progress across devices.'],
];
</script>

<style scoped>
.start-here {
  --link: var(--meta-value-color);
  hyphens: none;
  inline-size: min(1040px, calc(100% - 3rem));
  margin-inline: auto;
  padding-block: 3rem 1rem;
}
.start-intro {
  margin-block-end: 2rem;
}
.start-eyebrow {
  margin-block: 0 0.75rem;
  color: var(--field-label-color);
  font-size: 0.85rem;
  font-weight: 800;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}
h1 {
  margin-block: 0 1.25rem;
  font-size: clamp(2.15rem, 5.4vw, 4rem);
  line-height: 1.06;
  letter-spacing: -0.025em;
}
.start-description {
  max-inline-size: 75ch;
  font-size: 1.1rem;
  line-height: 1.65;
}
.start-description p {
  margin-block: 0 0.75rem;
}
.reading-links, .community-links, .steps {
  display: grid;
  gap: 1rem;
}
.reading-links {
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 23rem), 1fr));
  margin-block-start: .7rem;
}
.reading-links a, .community-links a, .protection, .questions {
  border: 1px solid var(--panel-border-color);
  border-radius: 14px;
  background: var(--panel-bg-color);
  color: var(--panel-text-color);
}
.reading-links a, .community-links a, .protection {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1rem 1.25rem;
}
.reading-links a, .community-links a { line-height: 1.4; text-wrap: pretty; }
.reading-links strong, .community-links small { display: block; margin-top: .2rem; }
.reading-links a > svg, .reading-links .spoiler-icon, .reading-links strong,
.community-links svg, .steps svg, .about-link, summary svg { color: var(--link); }
.reading-links a > svg:last-child, .community-links svg { margin-inline-start: auto; }
.reading-links a:is(:hover, :focus-visible), .community-links a:is(:hover, :focus-visible) {
  border-color: var(--link);
  background: var(--panel-bg-soft-color);
}
.protection {
  justify-content: space-between;
  padding: 1.3rem 1.5rem;
  margin-block-start: 1.35rem;
}
.protection h2 { font-size: 1.25rem; margin: 0; }
.protection p, .steps p, .community p, details p {
  margin: .45rem 0 0;
  line-height: 1.55;
  color: var(--color-text-muted);
}
.protection .legend, .protection label, .steps h3, .about-link, summary {
  display: flex;
  align-items: center;
  gap: .65rem;
}
.protection .legend { font-size: .93rem; margin-block-start: .7rem; }
.protection label { flex: none; }
.protection label, summary {
  box-sizing: border-box;
  justify-content: space-between;
  cursor: pointer;
  font-weight: bold;
  min-height: 44px;
}
.protection input {
  appearance: none;
  margin: 0;
  width: 46px;
  height: 26px;
  border-radius: 99px;
  background: #707070;
  cursor: pointer;
  border: 1px solid transparent;
  box-sizing: border-box;
}
.protection input::before {
  content: "";
  display: block;
  width: 18px;
  height: 18px;
  margin: 3px;
  background: white;
  border-radius: 50%;
}
.protection input:checked { background: var(--control-magenta); }
.protection input:checked::before { transform: translateX(20px); }
.guidance, .faq, .community { margin-block-start: 2.75rem; }
.guidance h2, .faq h2, .community h2 { margin: 0 0 1rem; font-size: 1.7rem; }
.steps { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 2rem; }
.steps h3 { margin: 0; font-size: 1.15rem; }
details + details { border-top: 1px solid var(--panel-border-color); }
summary {
  list-style: none;
  line-height: 1.35;
  padding: .9rem 1.2rem;
}
summary::-webkit-details-marker { display: none; }
summary:hover, details[open] summary { color: var(--link); }
details[open] summary svg { transform: rotate(90deg); }
details p { margin: 0 1.2rem 1.1rem; max-width: 75ch; }
.about-link { width: fit-content; min-height: 44px; margin-top: .5rem; font-weight: bold; }
.about-link:hover { color: var(--link); text-decoration: underline; text-underline-offset: .2em; }
.community h2 { margin-bottom: .5rem; }
.community { container: start-community / inline-size; }
.community-links { grid-template-columns: repeat(auto-fit, minmax(min(100%, 19rem), 1fr)); margin-top: 1.1rem; }
.community-links img { flex: none; border-radius: .65rem; object-fit: cover; }
.community-links strong { color: var(--link); font-size: 1.15rem; }
.community-links small { color: var(--color-text-muted); font-size: .92rem; }
@container start-community (max-width: 44rem) {
  .community-links { gap: .7rem; }
  .community-links a { gap: .75rem; padding: 1rem; }
  .community-links img { width: 38px; height: 38px; }
}
.start-here :is(a, input, summary):focus-visible {
  outline: 3px solid var(--page-text-color);
  outline-offset: 3px;
}
.start-here summary:focus-visible { outline-offset: -4px; border-radius: 12px; }
@media (max-width: 760px) {
  .start-here { inline-size: calc(100% - 2rem); padding-block-start: 1.5rem; }
  .start-intro { margin-block-end: 1rem; }
  .start-eyebrow { font-size: .75rem; margin-bottom: .45rem; }
  h1 { margin-bottom: .85rem; }
  .start-description { font-size: 1rem; line-height: 1.5; }
  .steps { grid-template-columns: 1fr; gap: 1.25rem; }
  .reading-links { gap: .7rem; }
  .reading-links a, .protection { gap: .75rem; padding: 1rem; }
  .reading-links a { font-size: .95rem; }
  .protection { flex-direction: column; align-items: stretch; }
  .protection label { width: 100%; border-top: 1px solid var(--panel-border-color); padding-top: .7rem; }
  .guidance, .faq, .community { margin-block-start: 2rem; }
  .guidance h2, .faq h2, .community h2 { font-size: 1.5rem; }
}
@media (max-width: 600px) {
  .start-description p { display: inline; }
  .start-description .intro-detail { display: none; }
  .reading-links a { text-wrap: balance; }
}
@media (max-width: 360px) {
  .start-here { padding-block-start: 1rem; }
  .start-eyebrow { font-size: .7rem; letter-spacing: .08em; }
  h1 { font-size: 1.7rem; }
}
@media (prefers-reduced-motion: no-preference) {
  .reading-links a, .community-links a { transition: border-color .18s ease, background-color .18s ease; }
  .protection input::before, summary svg { transition: transform .15s ease-out; }
}
@media (forced-colors: active) {
  .protection input { appearance: auto; }
  .protection input::before { display: none; }
}
</style>
