<template>
  <div class="support-page">
    <section class="support-hero" aria-labelledby="support-title">
      <header>
        <p class="support-eyebrow"><ReaderIcon name="heart" :size="18" filled /> Support CBR</p>
        <template v-if="hasAccess">
          <h1 id="support-title">{{ owner ? 'Welcome back, showrunner' : 'Thank you for supporting CBR' }}</h1>
          <p class="support-intro">{{ owner ? 'Your site owner account includes all supporter features.' : 'You help keep the archive online, the screenshots loading, and new episodes coming.' }}</p>
        </template>
        <template v-else-if="expired">
          <h1 id="support-title">Welcome back!</h1>
          <p class="support-intro">Your supporter access has ended. Your preferences and past comments are still here. Support CBR again to bring back your perks.</p>
        </template>
        <template v-else>
          <h1 id="support-title">Help keep<br /><span>the show going</span></h1>
          <p class="support-intro">The CPU mad lads supply the chaos. You help keep the archive online, the screenshots loading, and new episodes coming.</p>
        </template>
        <div class="support-actions">
          <a href="#support-perks" class="support-explore"><span>Explore <span class="long-label">supporter </span>perks</span> <ReaderIcon name="down" :size="16" /></a>
          <button v-if="guest" type="button" class="support-link" @click="openAccount">Already donated? Sign in</button>
          <button v-else-if="!hasAccess && access.kind !== 'checking'" type="button" class="support-link" @click="openAccount">Account settings</button>
        </div>
      </header>

      <section v-if="hasAccess" class="support-choice" aria-labelledby="support-tools-title">
        <h2 id="support-tools-title">Your supporter tools</h2>
        <p class="support-status">
          <ReaderIcon name="check" />
          <span v-if="owner">Site owner access</span>
          <span v-else-if="access.expiry">Supporter access until <time :datetime="access.expiry">{{ expiryLabel }}</time></span>
          <span v-else>Supporter access is active</span>
        </p>
        <nav class="support-tools" aria-label="Supporter tools">
          <router-link v-for="tool in tools" :key="tool.label" :to="tool.to">
            <span class="spoiler-icon"><ReaderIcon :name="tool.icon" /><SpoilerBadge :to="tool.to" /></span> {{ tool.label }} <ReaderIcon name="right" />
          </router-link>
          <button type="button" @click="openAccount">
            <ReaderIcon name="settings" /> Account settings <ReaderIcon name="right" />
          </button>
        </nav>
      </section>
      <div v-else-if="access.kind === 'checking'" class="support-choice" role="status">Checking your supporter access…</div>
      <section v-else class="support-choice" aria-labelledby="support-choice-title">
        <h2 id="support-choice-title">{{ expired ? 'Renew your support' : 'Choose how to support' }}</h2>
        <div class="support-frequency" role="group" aria-label="Support frequency">
          <button v-for="option in plans" :key="option.id" type="button"
            :aria-pressed="plan.id === option.id" @click="plan = option">{{ option.label }}</button>
        </div>
        <div class="support-description" aria-live="polite" aria-atomic="true">
          <div v-for="option in plans" :key="option.id" :aria-hidden="option.id !== plan.id">
            <h3>{{ option.heading }}</h3>
            <p>{{ option.copy }}</p>
          </div>
        </div>
        <a class="support-primary" :href="plan.href" target="_blank" rel="noopener noreferrer">
          {{ plan.action }} <ReaderIcon name="outside" :size="18" />
        </a>
        <p class="support-checkout-note">{{ guest ? 'After donating, sign in here with your Ko-fi payment email.' : 'Use the same email on Ko-fi as your CBR account to connect your perks.' }}</p>
        <div v-if="!guest" class="support-verify">
          <p v-if="access.kind === 'unavailable'" role="alert">We couldn’t verify your access. If you’ve already donated, check again before paying.</p>
          <button class="support-link" type="button" :disabled="checking" @click="check(true)">
            {{ checking ? 'Checking donation access…' : 'Check donation access' }}
          </button>
          <p role="status">{{ message }}</p>
        </div>
      </section>
    </section>

    <section class="support-section support-funding" aria-labelledby="support-funding-title">
      <div>
        <p class="support-eyebrow">What your support makes possible</p>
        <h2 id="support-funding-title">A home for all<br />this glorious chaos.</h2>
        <p>Every episode joins a growing archive. Support helps keep that archive available and the next release moving.</p>
      </div>
      <ul>
        <li><ReaderIcon name="book" :size="21" /><div><h3>Keep the website running</h3><p>An interactive archive readers can return to without ads or trackers.</p></div></li>
        <li><ReaderIcon name="slides" :size="21" /><div><h3>Keep the screenshots flowing</h3><p>Paid CDN network storing and delivering the images super fast.</p></div></li>
        <li><ReaderIcon name="mic" :size="21" /><div><h3>Keep releases coming</h3><p>The long hours and hoops we jump through that goes into running this.</p></div></li>
      </ul>
    </section>

    <section id="support-perks" class="support-section" aria-labelledby="support-perks-title" tabindex="-1">
      <h2 id="support-perks-title">Supporter perks</h2>
      <p class="support-section-intro">One-time and monthly support unlock the same perks.</p>
      <div class="support-perks">
        <article v-for="perk in perks" :key="perk.title" class="support-perk">
          <h3><ReaderIcon :name="perk.icon" :size="21" /> {{ perk.title }}</h3>
          <p>{{ perk.copy }}</p>
          <router-link v-if="perk.to" :to="perk.to" class="support-link">{{ perk.action }} <SpoilerBadge placement="text" :to="perk.to" /> <ReaderIcon name="next" :size="16" /></router-link>
          <button v-else type="button" class="support-link" @click="showCredits">{{ perk.action }} <ReaderIcon name="down" :size="16" /></button>
        </article>
      </div>
      <p class="support-account-features"><strong>Free with a CBR account</strong> · React to scenes, save Spotlight favourites and sync your reading progress.</p>
    </section>

    <SupporterRecognition class="support-section" :edition="activeEditionId" :entries="supporters" />

    <section class="support-section support-questions" aria-labelledby="support-questions-title">
      <h2 id="support-questions-title">Frequently asked questions</h2>
      <details>
        <summary>Do I need a CBR account to donate?</summary>
        <p>No. Donate on Ko-fi whenever you like. To use your perks, sign in to CBR with the email you used for payment.</p>
      </details>
      <details>
        <summary>How do I activate my supporter perks?</summary>
        <p>Sign in with your Ko-fi payment email and open the link in your inbox. CBR matches the payment automatically. If your perks haven’t appeared, choose “Check donation access” in your account menu.</p>
        <button type="button" class="support-link" @click="openAccount">{{ guest ? 'Sign in to CBR' : 'Open your account' }} <ReaderIcon name="next" /></button>
      </details>
      <details>
        <summary>How long does supporter access last?</summary>
        <p>One-time support lasts 32 days from payment. Each successful monthly payment gives you a calendar month of access plus three extra days to cover payment delays.</p>
      </details>
      <details>
        <summary>What happens when my support expires?</summary>
        <p>Your comments, preferences and saved work stay in place. You can still hide or delete your collections and showcase. Support again to create or edit them and post new episode comments.</p>
      </details>
      <details ref="credits">
        <summary>Can I donate anonymously?</summary>
        <p>CBR handles public credits separately from Ko-fi. A private Ko-fi payment can still appear under your CBR username, a previous credit name or your Ko-fi display name. Credits without a usable name appear anonymously.</p>
        <p>To hide your listing on this page and in the supporters directory, open <router-link to="/supporters/profile/">My showcase</router-link> and choose “Hide my directory entry” under Visibility. This also leaves your name out of future episode credits. Existing credits stay as published.</p>
      </details>
      <details>
        <summary>Will I appear in every episode’s credits?</summary>
        <p>Each episode credits the supporters listed publicly when it’s created. Set your username and favourite civ in your account to personalise future credits. If your showcase is published, your name will link to it.</p>
      </details>
      <details>
        <summary>Why can’t I comment on an older episode or edit a snapshot?</summary>
        <p>Each supporter can post one comment during the first week after an episode comes out. {{ officialMap ? 'The official map preserves the game history. You can add details on your device and post public notes on individual tiles.' : 'Archived snapshots are read-only. Supporters can edit the live community map.' }}</p>
      </details>
      <details>
        <summary>Do I need an account to follow the show?</summary>
        <p>No. You can read the archive, browse Spotlight and explore the map without signing in. With an account, you can react to scenes, save favourites and sync your reading progress across devices.</p>
      </details>
    </section>
    <p class="support-thanks"><strong>Thank you for helping keep CBR going.</strong><br />Every contribution helps make the next episode possible.</p>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { activeEditionId } from '../../../shared/seasons.mjs';
import { getSupabaseClient } from '../supabaseClient';
import { listFullDirectory } from '../components/supporters/showcaseApi.mjs';
import officialMapConfig from '../../../shared/officialMapConfig.json' with { type: 'json' };
import ReaderIcon from '../components/albums/ReaderIcon.vue';
import SupporterRecognition from '../components/supporters/SupporterRecognition.vue';
import { plans, publicThanks } from '../components/supporters/supportPage.mjs';
import { useSupportAccount } from '../components/supporters/useSupportAccount.js';
import { collectionRoute } from '../components/spotlight/collectionRoutes.mjs';

const officialMap = officialMapConfig.enabled;
const { access, checking, message, check, openAccount } = useSupportAccount();
const guest = computed(() => access.value.kind === 'guest');
const expired = computed(() => access.value.kind === 'expired');
const owner = computed(() => access.value.kind === 'owner');
const hasAccess = computed(() => owner.value || access.value.kind === 'active');
const expiryLabel = computed(() => new Date(access.value.expiry).toLocaleString('en', {
  month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
}));
const plan = ref(plans.find(option => option.id === 'monthly'));
const supporters = ref([]);
onMounted(async () => {
  try {
    const { entries } = await listFullDirectory(getSupabaseClient());
    supporters.value = publicThanks(entries);
  } catch { /* Keep the thank-you and directory link if public credits are unavailable. */ }
});

const credits = ref();
function showCredits() {
  credits.value.open = true;
  credits.value.querySelector('summary').focus({ preventScroll: true });
  credits.value.scrollIntoView({ block: 'center' });
}

const showcase = '/supporters/profile/';
const collections = collectionRoute({}, { library: 'mine' });
const map = '/community-tile-map/';
const tools = [
  { icon: 'profile', label: 'My showcase', to: showcase },
  { icon: 'layers', label: 'My collections', to: collections },
  { icon: 'map', label: 'Explore the map', to: map },
];
const perks = computed(() => [
  { icon: 'comment', title: 'Join the discussion',
    copy: 'Post one comment per episode in its first week, with your favourite civ’s flair beside your name.',
    action: 'Browse episodes', to: '/albums/' },
  { icon: 'map', title: 'Contribute to the map',
    copy: officialMap ? 'Leave public notes on individual tiles to share what happened there. The official game history stays intact.'
      : 'Update borders, cities and units on the live map. Add notes to explain what happened.',
    action: 'Explore the map', to: map },
  { icon: 'heart', title: 'Get your name in the credits',
    copy: 'See your public name and favourite civ in new episode credits while your support is active.',
    action: 'Credit visibility' },
  { icon: 'layers', title: 'Curate collections',
    copy: 'Arrange favourite scenes and exact map turns, add your own notes and publish a collection or keep it private.',
    action: hasAccess.value ? 'My collections' : 'Browse collections', to: hasAccess.value ? collections : collectionRoute({}, {}) },
  { icon: 'profile', title: 'Create your showcase',
    copy: 'Give your favourite scenes, civs and public collections a home on your own supporter profile.',
    action: hasAccess.value ? 'My showcase' : 'Explore showcases', to: hasAccess.value ? showcase : '/supporters/' },
]);
</script>

<style scoped>
.support-page { --edge: color-mix(in srgb, var(--field-label-color) 29%, var(--panel-border-color)); --panel-muted-color: var(--color-text-muted); inline-size: min(1040px, calc(100% - 3rem)); margin-inline: auto; padding-block: 1.65rem 1.5rem; color: var(--panel-text-color); line-height: 1.55; }
.support-page :is(h1, h2, h3, p) { margin: 0; }
.support-page :is(h1, h2, h3, p, a, button, summary) { hyphens: none; }
.support-page p { line-height: 1.6; }
.support-page h1 { font-size: clamp(2.5rem, 5vw, 3.5rem); line-height: 1.08; letter-spacing: -0.025em; margin-block: .6rem 1.2rem; }
.support-page h2 { font-size: 1.7rem; line-height: 1.25; margin-block-end: .75rem; }
.support-page h3 { font-size: 1.1rem; line-height: 1.35; margin-block-end: .6rem; }
.support-eyebrow { color: var(--field-label-color); font-size: .75rem; font-weight: 800; letter-spacing: .1em; text-transform: uppercase; }

.support-hero { display: grid; grid-template-columns: 1.12fr 1fr; gap: 1.1rem; }
.support-hero header {
  display: flex;
  flex-direction: column;
  justify-content: center;
}
.support-hero header .support-eyebrow { display: flex; align-items: center; gap: .58rem; letter-spacing: .15em; }
.support-hero header h1 span { color: var(--field-label-color); }
.support-hero header h1 { font-size: clamp(2.2rem, 4.4vw, 3.35rem); color: inherit; text-wrap: balance; }
.support-page svg { flex: none; stroke-width: 2.2; }
.support-hero > * { min-width: 0; }
.support-page .support-intro { line-height: 1.5; font-size: 1.1rem; color: var(--panel-muted-color); max-inline-size: 41ch; }
.support-actions { display: flex; flex-wrap: wrap; align-items: center; gap: .35rem 1.2rem; margin-top: 1.3rem; }
.support-page :is(button, a) { box-sizing: border-box; font-family: inherit; text-decoration: none; }
.support-page button { cursor: pointer; }
.support-page button:disabled { cursor: wait; opacity: .75; }
.support-link, .support-explore, .support-primary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: .5rem;
  min-height: 44px;
  padding: 0;
  background: transparent;
  border: none;
  color: var(--field-label-color);
  font-size: .95rem;
  font-weight: 700;
  line-height: 1.3;
}
.support-page .support-link:hover, .support-questions p a { text-decoration: underline; text-underline-offset: .18em; }
.support-explore { color: var(--panel-text-color); border: 1px solid var(--edge); padding: .65rem .95rem; border-radius: .65rem; }
.support-explore svg { color: var(--field-label-color); }
.support-explore:hover { border-color: var(--field-label-color); }
.support-choice {
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 1.4rem;
  background: var(--panel-bg-color);
  border: 1px solid var(--edge);
  border-radius: 1rem;
}
.support-choice h2 { font-size: 1.4rem; margin-bottom: 1rem; }
.support-frequency {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  padding: 4px;
  border: 1px solid var(--panel-border-color);
  border-radius: .8rem;
  background: var(--panel-bg-soft-color);
}
.support-frequency button {
  min-height: 44px;
  padding: .4rem;
  border: 0;
  border-radius: .55rem;
  background: transparent;
  color: inherit;
  font-size: 1rem;
  font-weight: 700;
}
.support-frequency button[aria-pressed="false"]:hover { color: var(--field-label-color); }
.support-frequency button[aria-pressed="true"] { background: color-mix(in srgb, var(--accent-color) 18%, var(--panel-bg-color)); color: var(--field-label-color); box-shadow: inset 0 0 0 1px var(--field-label-color); }
.support-primary { background: var(--accent-color); color: #191919; }
/* Reserve the taller of the two descriptions at every viewport and font size. */
.support-description { display: grid; margin-block: 1.2rem; }
.support-description > div { grid-area: 1 / 1; }
.support-description [aria-hidden="true"] { visibility: hidden; }
.support-description h3 { font-size: 1.15rem; margin-bottom: .28rem; }
.support-description p { color: var(--panel-muted-color); font-size: .98rem; }
.support-primary { display: flex; padding: .75rem 1rem; min-height: 48px; border-radius: .7rem; font-size: 1.03rem; }
.support-primary:hover { background: #ffd173; color: #191919; }
.support-page .support-checkout-note, .support-verify p {
  text-align: center;
  color: var(--panel-muted-color);
  font-size: .9rem;
  line-height: 1.45;
  margin-top: .8rem;
  text-wrap: balance;
}
.support-verify { text-align: center; }
.support-verify p:empty { margin: 0; }
.support-choice .support-status { display: flex; align-items: center; gap: .45rem; color: var(--panel-muted-color); font-size: .95rem; }
.support-tools { display: grid; margin-top: 1rem; }
.support-tools :is(a, button) {
  border: 0;
  border-top: 1px solid var(--panel-border-color);
  background: transparent;
  display: flex;
  align-items: center;
  padding: .75rem 0;
  min-height: 48px;
  gap: .8rem;
  color: var(--panel-text-color);
  font-size: 1rem;
  font-weight: 700;
}
.support-tools :is(a, button):hover, .support-tools svg:first-child, .support-status svg { color: var(--field-label-color); }
.support-tools svg:last-child { margin-inline-start: auto; }
.support-section { margin-block-start: 2.1rem; }
.support-section.recognition { border-color: var(--edge); }
#support-perks { scroll-margin-top: calc(var(--navbar-height) + 1.25rem); outline: none; }
#support-perks h2 { margin-bottom: .3rem; }
.support-page .support-section-intro { color: var(--panel-muted-color); margin-bottom: 1.15rem; }
.support-perks { display: grid; grid-template-columns: repeat(6, minmax(0,1fr)); gap: 1rem; }
.support-perk:nth-last-child(-n+2) { grid-column: span 3; }
.support-perk {
  grid-column: span 2;
  display: flex;
  flex-direction: column;
  padding: 1.15rem 1.15rem .55rem;
  border: 1px solid var(--edge);
  border-radius: .9rem;
  background: var(--panel-bg-color);
}
.support-perk h3 { display: flex; align-items: center; gap: .6rem; font-size: 1.05rem; }
.support-perk h3 svg {
  padding: .45rem;
  background: color-mix(in srgb, var(--field-label-color) 11%, var(--panel-bg-soft-color));
  color: var(--field-label-color);
  border-radius: .58rem;
  box-sizing: content-box;
}
.support-perk p { color: var(--panel-muted-color); font-size: .96rem; margin-bottom: .4rem; }
.support-perk .support-link { align-self: flex-start; margin-top: auto; }
.support-page .support-account-features { font-size: .95rem; margin-top: 1rem; color: var(--panel-muted-color); }
.support-account-features strong { color: var(--panel-text-color); }

.support-funding { display: grid; grid-template-columns: 1fr 1.05fr; gap: 2rem; padding: 1.6rem; border: 1px solid var(--edge); border-radius: 1rem; background: var(--panel-bg-color); align-items: center; }
.support-funding h2 { margin-block-start: .5rem; text-wrap: balance; }
.support-funding > div > p:not(.support-eyebrow) { color: var(--panel-muted-color); font-size: .95rem; }
.support-funding ul { display: grid; gap: 1rem; list-style: none; padding: 0; margin: 0; }
.support-funding li { display: flex; align-items: start; gap: .85rem; }
.support-funding li svg { margin-top: .1rem; color: var(--field-label-color); }
.support-funding h3 { font-size: 1rem; margin-block-end: .25rem; }
.support-funding li p { font-size: .92rem; color: var(--panel-muted-color); }

.support-questions details { background: var(--panel-bg-color); padding-inline: 1.15rem; border: 1px solid var(--edge); border-radius: .75rem; }
.support-questions details + details { margin-top: .53rem; }
.support-questions summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding-block: 1rem;
  list-style: none;
  cursor: pointer;
  font-weight: 700;
}
.support-questions summary::-webkit-details-marker { display: none; }
.support-questions summary::after {
  content: '';
  flex: none;
  width: 1rem;
  height: 1rem;
  background: linear-gradient(currentColor 0 0) center / 100% 2px no-repeat,
              linear-gradient(currentColor 0 0) center / 2px 100% no-repeat;
  color: var(--field-label-color);
}
.support-questions details[open] summary::after { background-size: 100% 2px, 0 0; }
.support-questions summary:hover, .support-questions details[open] summary { color: var(--field-label-color); }
.support-questions details[open] { padding-bottom: 1rem; }
.support-questions details p { max-width: 78ch; color: var(--panel-muted-color); font-size: .97rem; }
.support-questions p + p { margin-top: .7rem; }
.support-questions .support-link { margin-top: .35rem; }
.support-page .support-thanks { text-align: center; font-size: .95rem; color: var(--panel-muted-color); margin-top: 2rem; }
.support-thanks strong { color: var(--panel-text-color); }
.support-page :is(a, button, summary):focus-visible { outline: 2px solid var(--field-label-color); outline-offset: 3px; }
@media (max-width: 960px) {
  .support-perks { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .support-perks .support-perk { grid-column: auto; }
  .support-perks .support-perk:last-child { grid-column: 1 / -1; }
  .support-hero { gap: 1rem; grid-template-columns: 1fr 1fr; }
  .support-choice { padding: 1.1rem; }
  .support-actions .long-label { display: none; }
}
@media (max-width: 760px) {
  .support-hero { grid-template-columns: 1fr; gap: 1rem; }
  .support-page .support-intro { max-inline-size: 60ch; font-size: 1rem; }
  .support-page { padding-block-start: 1rem; }
  .support-hero header h1 { font-size: clamp(1.95rem, 8.8vw, 2.4rem); margin: .5rem 0 .58rem; }
  .support-page h1 { margin-block: 0 .75rem; }
  .support-actions { margin-top: .8rem; gap: .2rem 1rem; }
  .support-section { margin-top: 2rem; }
}
@media (max-width: 600px) {
  .support-page { inline-size: calc(100% - 2rem); }
  .support-funding { grid-template-columns: 1fr; gap: 1.5rem; padding: 1.25rem; }
  .support-choice { padding: 1rem; }
  .support-choice h2 { font-size: 1.25rem; margin-bottom: .75rem; }
  .support-actions { justify-content: flex-start; gap: .3rem .78rem; }
  .support-actions :is(a,button) { font-size: .88rem; gap: .3rem; }
  .support-explore { padding-inline: .65rem; }
  .support-description { margin-block: .85rem; }
  .support-perks { grid-template-columns: 1fr; gap: .75rem; }
  .support-perk { padding: 1rem 1rem .35rem; }
  .support-perk p { margin-bottom: .12rem; }
  #support-perks { margin-top: 1.6rem; }
  .support-questions summary { padding-block: .85rem; }
}
</style>
