<template>
  <article class="about">
    <IllustratedIntro class="intro">
      <template #title>
        <h1 id="what-is-the-civ-battle-royale">What is the <span>Civ Battle Royale?</span></h1>
      </template>
      <template #drawing>
        <img src="../assets/observer.png" width="640" height="468" alt="" />
      </template>
      <p class="summary">
        Hello everyone, welcome to the Civ Battle Royale (<strong>CBR</strong>).
        The Civ Battle Royale is a weekly online show of a massive {{ competitorCount }} CPU-only epic running <i>Civilization V</i>.
        No human intervention in the show as a months-long game is recorded and then curated into episodes across the action.
        Episodes are narrated by members of our 10k+ sized community cheering on the CPUs on their unpredictable path to victory.
      </p>
      <div class="reading-links">
        <router-link class="button primary" :to="openingEpisodePath">
          Start {{ activeSeasonLabel }} <span aria-hidden="true">→</span>
        </router-link>
        <router-link class="button" to="/albums/">Browse albums</router-link>
      </div>
      <p class="schedule" id="how-to-watch-release-schedule">
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
          <circle cx="12" cy="12" r="9.5" /><path d="M12 6.5V12l3.5 2" />
        </svg>
        <span>Weekly at midnight UTC during the season <span v-if="localTime" class="local-time">({{ localTime }})</span></span>
      </p>
    </IllustratedIntro>

    <div class="details">
      <div class="story"><Content custom /></div>
      <aside class="community" aria-labelledby="community-heading">
        <img src="../assets/blue-cassette.jpg" width="1918" height="1318" loading="lazy" decoding="async"
          alt="The Blue Cassette mascot listening to a cassette player through headphones." />
        <div class="community-links">
          <h2 id="community-heading">Join the community</h2>
          <a v-for="link in community" :key="link.name" :href="link.url" target="_blank" rel="noopener noreferrer">
            <img :src="link.logo" width="44" height="44" alt="" />
            <span>{{ link.name }}<small>{{ link.detail }}</small></span>
            <span aria-hidden="true">↗</span>
          </a>
        </div>
      </aside>
    </div>

    <section class="support" id="donations" aria-labelledby="support-heading">
      <div>
        <h2 id="support-heading">Keeping the show Clean</h2>
        <p>
          The Civ Battle Royale runs on no ads, no affiliates, no promotional content, no website trackers, and no compromises that turn viewers’ data into someone else’s product.
          We’re here to enjoy the show together and generous <a href="https://ko-fi.com/coiot">optional donations</a> run everything as contributions continually go to upgrades to the viewing experience.
        </p>
      </div>
      <router-link class="button" to="/support/">
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">
          <path d="M12 21 3.7 12.8C-2.7 5.9 6.4-.1 12 6.1 17.6-.1 26.7 5.9 20.3 12.8Z" />
        </svg>
        Support the show
      </router-link>
    </section>
  </article>
</template>

<script setup>
import IllustratedIntro from '../components/IllustratedIntro.vue';
import { onMounted, ref } from 'vue';
import { activeEditionId, activeSeasonLabel, openingEpisodePath } from '../../../shared/seasons.mjs';
import { getEdition } from '../../data/editions';
import { community } from '../components/community/communityLinks.js';

const competitorCount = getEdition(activeEditionId).competitors.length;

// Convert in the reader’s browser so the build machine’s time zone never appears.
const localTime = ref('');
onMounted(() => {
  const midnight = new Date();
  midnight.setUTCHours(24, 0, 0, 0);
  const offset = midnight.getTimezoneOffset();
  if (!offset) return;
  const time = midnight.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
  localTime.value = offset > 0 ? time + ' the day before' : time;
});
</script>

<style scoped>
.about {
  --muted: color-mix(in srgb, var(--page-text-color) 76%, var(--page-background-color));
  --gold: var(--meta-value-color);
  width: min(70rem, calc(100% - 4rem));
  margin-inline: auto;
  hyphens: none;
}
h1, h2, p, .story :deep(h2), .story :deep(p) { margin: 0; text-wrap: pretty; }
.about h2, .story :deep(h2) { font-size: clamp(1.5rem, 2.6vw, 1.85rem); line-height: 1.2; }
.about [id] { scroll-margin-block-start: 1.5rem; }
.about :deep(a:focus-visible) {
  outline: 3px solid var(--field-label-color);
  outline-offset: 4px;
}
.intro {
  --drawing-width: 28%;
  padding-block: clamp(2rem, 4vw, 3.75rem);
  text-align: start;
}
h1 {
  font-size: clamp(2.5rem, 4.45vw, 3.45rem);
  font-weight: 800;
  letter-spacing: -.035em;
  line-height: 1.08;
}
h1 span { display: inline-block; color: var(--field-label-color); }
.summary {
  margin-top: 1.25rem;
  max-width: 68ch;
  font-size: clamp(1.05rem, 1.52vw, 1.2rem);
  line-height: 1.6;
}
.reading-links, .schedule { display: flex; }
.reading-links { gap: .8rem; flex-wrap: wrap; margin-block: 1.55rem 1rem; }
.button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 3rem;
  box-sizing: border-box;
  padding: .65rem 1.4rem;
  border: 1px solid var(--panel-border-color);
  color: inherit;
  font-size: 1rem;
  font-weight: 700;
  line-height: 1.35;
  gap: .65rem;
  border-radius: 999px;
}
.button span { font-size: 1.22rem; line-height: 1; }
.button.primary, .button:hover {
  background: var(--accent-color);
  color: #1a1a1a;
  border-color: var(--accent-color);
}
.button.primary:hover { background: #ffd173; }
.schedule { align-items: baseline; gap: .45rem; font-size: .88rem; color: var(--muted); line-height: 1.55; }
.schedule svg, .button svg { width: 1.1rem; height: 1.1rem; flex: none; }
.schedule svg { align-self: start; margin-top: .12rem; color: var(--gold); }
.local-time { display: inline-block; color: var(--gold); }

.details, .support { border-top: 1px solid var(--panel-border-color); }
.details {
  container: about-details / inline-size;
  display: grid;
  grid-template-columns: 1.45fr 1fr;
  align-items: center;
  gap: clamp(1.5rem, 4vw, 4rem);
  padding-block: clamp(2rem, 4vw, 3.4rem);
}
.story :deep(p), .support p { font-size: 1.03rem; line-height: 1.68; margin-top: .85rem; }
.story :deep(.credit-name) { white-space: nowrap; }
.story :deep(.credit-name img) {
  display: inline-block;
  height: 2ch;
  width: auto;
  margin-inline-start: .22em;
  vertical-align: calc(.35em - 1ch);
}
.story :deep(h2:not(:first-child)) { margin-top: 1.85rem; }
.story :deep(a), .support p a { color: var(--gold); text-decoration: underline; text-underline-offset: .18em; text-decoration-thickness: 1px; }
.support p a { white-space: nowrap; }
.story :deep(.spoiler-badge) { --spoiler-size: 16px; top: -12px; right: -8px; }
.story :deep(a:hover), .support p a:hover { color: inherit; }
.community {
  overflow: hidden;
  background: var(--panel-bg-color);
  border: 1px solid var(--panel-border-color);
  border-radius: .9rem;
}
.community > img { display: block; width: 100%; height: auto; }
.community-links { padding: 1.5rem 1.7rem .55rem; }
.community h2 { font-size: 1.5rem; margin-bottom: .65rem; }
.community a { display: flex; align-items: center; gap: 1rem; padding-block: 1rem; font-weight: 700; color: inherit; }
.community a + a { border-top: 1px solid var(--panel-border-color); }
.community a img { flex: none; border-radius: .65rem; object-fit: cover; }
.community small { display: block; font-size: .89rem; font-weight: 400; margin-top: .28rem; color: var(--muted); }
.community a > span:last-child { margin-left: auto; color: var(--gold); font-size: 1.2rem; }
.community a:hover { color: var(--gold); }
.support { display: flex; align-items: center; gap: 1.5rem 3rem; justify-content: space-between; padding-block: 2.5rem 1rem; }
.support p { max-width: 74ch; }
.support .button { flex: none; border-color: var(--field-label-color); }
@media (max-width: 54rem) {
  .about { width: min(39rem, calc(100% - 3rem)); }
  .details { grid-template-columns: 1fr; gap: 2rem; }
  h1 { font-size: clamp(2.1rem, 9vw, 3.1rem); }
  .summary { max-width: none; }
  .support { flex-direction: column; align-items: start; padding-block-start: 2rem; }
}
@media (max-width: 30rem) {
  .about { width: calc(100% - 2.25rem); }
  .reading-links { gap: .6rem; }
  .reading-links .button { padding-inline: .9rem; flex: auto; font-size: .95rem; }
}

/* When the card sits below the story, share its width with the artwork. */
@container about-details (max-width: 39rem) {
  .community {
    display: grid;
    grid-template-columns: 36% minmax(0, 1fr);
    align-items: center;
    column-gap: 4cqi;
    padding: 1.25rem;
  }
  .community > img { border-radius: .6rem; }
  .community-links { padding: 0; }
  .community h2 { margin-bottom: .25rem; }
  .community a { gap: .75rem; padding-block: .85rem; }
  .community a:last-child { padding-bottom: 0; }
  .community a img { width: 38px; height: 38px; }
}
@container about-details (max-width: 31rem) {
  .community { grid-template-columns: minmax(0, 1fr) 26%; padding: 1rem; }
  .community > img { grid-area: 1 / 2; }
  .community-links { display: contents; }
  .community h2 { grid-area: 1 / 1; margin: 0; font-size: clamp(1.25rem, 6cqi, 1.5rem); }
  .community a { grid-column: 1 / -1; }
}
</style>
