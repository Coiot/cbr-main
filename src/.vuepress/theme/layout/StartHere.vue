<template>
  <div class="start-here">
    <div class="welcome">
      <header class="start-intro">
        <img class="sailor" src="../assets/sailor.png" width="565" height="469" alt="" />
        <p class="start-eyebrow"><ReaderIcon name="compass" :size="20" /> New to Civ Battle Royale?</p>
        <h1>There Can Be <span>Only One</span></h1>
        <p class="start-description">Historical civilizations compete in a CPU-only game of Civilization V. Empires fumble, alliances misfire, and the world gradually turns a few colors. Follow the action through screenshots and playful narration. Pick a few favorites and enjoy the chaos.</p>
      </header>
      <section class="protection" aria-label="Spoiler settings">
        <label>
          <SpoilerBadge placement="legend" concealed label="Horus Eye" aria-hidden="true" />
          Hide spoilers
          <input type="checkbox" role="switch" :checked="spoilers.hidden" aria-describedby="spoiler-info"
            @change="spoilers.setHidden($event.target.checked)" />
        </label>
        <div class="spoiler-copy">
          <h2>Following from the beginning?</h2>
          <p id="spoiler-info">Hide future episode titles, screenshots and unread scene previews as you catch up.</p>
          <p>Look for the Horus Eye on links that may reveal spoilers.</p>
        </div>
      </section>
    </div>

    <EpisodeFeature v-if="opening" opening :episode="opening" :image="opening.post.frontmatter.image"
      :description="openingDescription" :action="'Read ' + opening.label" />

    <nav v-if="intro || reading?.to" class="reading-links" aria-label="More ways to start">
      <router-link v-if="intro" :to="intro.path">
        <ReaderIcon name="flag" :size="22" />
        <span>Want to meet the competitors first?<strong>{{ intro.label }} {{ intro.title }}</strong></span>
        <ReaderIcon name="next" />
      </router-link>
      <router-link v-if="reading?.to" :to="reading.to">
        <span class="spoiler-icon"><ReaderIcon name="book" :size="22" /><SpoilerBadge :to="reading.to" /></span>
        <span>{{ reading.label === 'Return to Bookmark' ? reading.label : 'Continue Reading' }}
          <strong v-if="reading.scene">{{ reading.detail?.replaceAll(' · ', ' ') || 'Saved album' }} Scene {{ reading.scene }}</strong>
          <strong v-else>{{ activeSeasonLabel }} {{ reading.detail }}</strong>
        </span>
        <ReaderIcon name="next" />
      </router-link>
    </nav>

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
  --edge: color-mix(in srgb, var(--field-label-color) 29%, var(--panel-border-color));
  hyphens: none;
  inline-size: min(1040px, calc(100% - 3rem));
  margin-inline: auto;
  padding-block: 1.65rem 1rem;
}
.welcome {
  --inset: clamp(1.4rem, 3vw, 2.15rem);
  overflow: hidden;
  border-radius: 1rem;
  border: 1px solid #a68c58;
  margin-bottom: 1.1rem;
  background: var(--panel-bg-color);
  color: var(--panel-text-color);
}
.start-intro {
  display: grid;
  grid-template-columns: minmax(0, 1fr) clamp(9rem, 20vw, 13rem);
  column-gap: var(--inset);
  align-items: center;
  padding: 1.12rem var(--inset);
  background:
    linear-gradient(100deg, #102637 4%, #13374bf5 43%, #19556555 93%),
    repeating-conic-gradient(from 262deg at 96% 132%, #ffd9903d 0deg 4deg, transparent 4deg 12deg),
    linear-gradient(110deg, #184555, #286763);
  color: #fff9e9;
}
.sailor {
  grid-column: 2;
  grid-row: 1 / 4;
  display: block;
  width: 100%;
  height: auto;
}
.start-eyebrow {
  display: flex;
  align-items: center;
  gap: .6rem;
  margin: 0 0 .62rem;
  color: #ffdb91;
  font-size: .77rem;
  line-height: 1.25;
  font-weight: 800;
  letter-spacing: .13em;
  text-transform: uppercase;
}
.start-eyebrow svg, .steps svg, .reading-links svg { stroke-width: 2.25; flex: none; }
h1 {
  margin: 0 0 .68rem;
  font-size: clamp(2.1rem, 5vw, 3.45rem);
  line-height: 1.04;
  letter-spacing: -.025em;
  color: inherit;
  text-wrap: pretty;
}
h1 span { color: #ffdb91; white-space: nowrap; }
.start-description { max-inline-size: 63ch; font-size: 1.05rem; line-height: 1.46; margin: 0; text-wrap: pretty; }
.protection {
  display: flex;
  align-items: center;
  gap: 1.4rem;
  padding: .6rem var(--inset);
}
.protection h2 { font-size: 1rem; margin: 0 0 .2rem; line-height: 1.35; }
.protection p { font-size: .93rem; line-height: 1.4; margin: 0; color: var(--color-text-muted); }
.protection label {
  display: flex;
  align-items: center;
  gap: .65rem;
  flex: none;
  min-height: 44px;
  cursor: pointer;
  font-weight: 700;
}
.protection input { margin-left: .22rem; }
.start-here .opening { border-color: #997d4b; }
.start-here .opening :deep(.home-label), .start-here .opening :deep(.home-byline svg) { color: #ffdc95; }
.start-here .opening :deep(.home-button) { background: var(--accent-color); color: #191713; border-color: transparent; }
.start-here .opening :deep(.home-feature-link:hover .home-button) { background: #ffda8c; }
.reading-links, .community-links, .steps {
  display: grid;
  gap: 1rem;
}
.reading-links {
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 23rem), 1fr));
  margin-block-start: .7rem;
}
.reading-links a, .community-links a, .questions {
  border: 1px solid var(--edge);
  border-radius: 14px;
  background: var(--panel-bg-color);
  color: var(--panel-text-color);
}
.reading-links a, .community-links a {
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
.steps p, .community p, details p { margin: .45rem 0 0; line-height: 1.5; color: var(--color-text-muted); }
.steps h3, .about-link, summary { display: flex; align-items: center; gap: .65rem; }
summary { justify-content: space-between; cursor: pointer; font-weight: 700; min-height: 44px; box-sizing: border-box; }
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
.protection input:checked { background: var(--accent-color); }
.protection input:checked::before { background: #191713; transform: translateX(20px); }
.guidance, .faq, .community { margin-block-start: 2rem; }
.guidance h2, .faq h2, .community h2 { margin: 0 0 1rem; font-size: 1.7rem; }
.steps { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .95rem; }
.steps p { font-size: .95rem; }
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
  .start-here { inline-size: calc(100% - 2rem); padding-block-start: 1rem; }
  .welcome { --inset: 1rem; margin-bottom: .85rem; }
  .start-eyebrow { font-size: .71rem; letter-spacing: .1em; }
  h1 { font-size: 2.15rem; }
  .start-description { font-size: .98rem; }
  .steps { grid-template-columns: 1fr; gap: .72rem; }
  .reading-links { gap: .7rem; }
  .reading-links a { font-size: .95rem; gap: .75rem; padding: .95rem; }
  .protection { flex-direction: column; align-items: stretch; gap: .12rem; padding-block: .32rem .88rem; }
  .protection p { font-size: .87rem; text-wrap: pretty; }
  .protection label { width: 100%; }
  .protection input { margin-inline-start: auto; }
  .guidance, .faq, .community { margin-block-start: 2rem; }
  .guidance h2, .faq h2, .community h2 { font-size: 1.5rem; }
}
@media (max-width: 600px) {
  .start-intro { grid-template-columns: minmax(0, 1fr) 25vw; column-gap: .6rem; }
  .sailor { grid-row: 2; }
  .start-eyebrow, .start-description { grid-column: 1 / -1; }
  h1 { font-size: clamp(1.7rem, 8.7vw, 2.35rem); margin: 0; }
  h1 span { display: block; }
  .start-description { margin-top: .6rem; }
  .reading-links a { text-wrap: pretty; }
}
@media (max-width: 360px) {
  .start-here { padding-block-start: 1rem; }
  .start-eyebrow { font-size: .7rem; letter-spacing: .08em; }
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
