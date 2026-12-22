<template>
  <header class="season-header" :class="{ upcoming: edition.upcoming, complete: finale, 'marquee-theme': showMarquee, legacy: ['s1','s2','s3','s4','mk2','pr'].includes(edition.id) }">
    <div class="banner">
      <img v-if="cover && !$spoilers.warns(coverEntry.path)" :key="cover" :src="cover" alt=""
        fetchpriority="high" class="cover spoiler-preview" @error="fallbackCover" />

      <svg v-if="showMarquee" class="marquee" aria-hidden="true" aria-focusable="false">
        <defs>
          <linearGradient id="scallop" x1="0" y1="0" x2="0" y2="1">
            <stop stop-color="#ffcd81"/><stop offset=".78" stop-color="#fcac5340"/>
          </linearGradient>
          <g id="shell">
            <path fill="#512513" d="M0 0a65 65 0 0 1 130 0l-65 50Z"/>
            <path fill="url(#scallop)" opacity=".82" d="M0 0a65 65 0 0 1 130 0l-65 50Z"/>
            <path fill="#763d22" d="M2 0a63 63 0 0 1 126 0l-63 47Z"/>
            <path fill="url(#scallop)" opacity=".48" d="m65 21-8-77 8-5 8 5zm0 0L28-38l2-11 12 3zm0 0-54-32-3-12 12 1zm0 0 37-59-2-11-12 3zm0 0 54-32 3-12-12 1z"/>
          </g>
          <pattern id="marquee" width="130" height="94" patternUnits="userSpaceOnUse">
            <use href="#shell" y="0"/>
            <use href="#shell" x="-65" y="47"/>
            <use href="#shell" x="65" y="47"/>
            <use href="#shell" y="94"/>
            <use href="#shell" x="-65" y="141"/>
            <use href="#shell" x="65" y="141"/>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#marquee)"/>
      </svg>
      <div class="kicker">
        <b>{{ edition.id.startsWith('s') ? 'CBRX' : 'CBR' }}</b>
        <span v-if="finale">{{ entries[0].date.replace(/, \d{4}$/, '') }} – {{ latest.date }}</span>
        <span v-else>{{ edition.upcoming ? 'Upcoming Season' : shortDate(edition.subtitle) }}</span>
      </div>
      <h1 v-if="finale || showMarquee" class="season-title">Season <span>{{ finale ? 'Five' : 'Six' }}</span></h1>
      <h1 v-else>{{ edition.title }}</h1>
      <p v-if="edition.upcoming" class="preview-copy">
        <template v-if="!votingLink">Voting to choose the cast is coming soon. Check back for the schedule and how to vote. </template>
        Episodes will appear here when the season begins.
      </p>
      <div v-if="latest" class="actions">
        <router-link v-if="current || opening" class="primary" :to="current ? resume.to : opening.path"
          @click="remember(current || opening, $event)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6C10 4 6 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14"/></svg>
          <span v-if="current">{{ resume.fromStart ? resume.label : 'Continue Reading' }}<small>{{ resumeDetail }}</small></span>
          <span v-else>Start {{ opening.label }}</span>
        </router-link>
        <router-link v-if="current || latest !== opening" :class="{ primary: !opening && !current }"
          :to="latest.path" @click="remember(latest, $event)">
          {{ latestLabel }} <SpoilerBadge :to="latest.path" />
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>
        </router-link>
      </div>
    </div>
    <nav v-if="edition.competitors?.length || votingLink || hasMap" class="resources" aria-label="Season resources">
      <template v-if="edition.competitors?.length">
        <button type="button" aria-haspopup="dialog" @click="$emit('roster')">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.4"/><path d="M2 20v-1a7 5 0 0 1 14 0v1M16 5a3.5 3.5 0 0 1 0 6.5M18 14q4 1 4 6"/></svg>
          Competitors <small>({{ edition.competitors.length }})</small>
        </button>
        <router-link :to="'/civilizations/' + edition.id + '/'">
          <span class="spoiler-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 8L12 3l10 5H2m3 3v6m5-6v6m4-6v6m5-6v6M3 20h18"/></svg><SpoilerBadge /></span>
          Civilization Histories
        </router-link>
      </template>
      <router-link v-if="hasMap" :to="episodeMapRoute(mapEpisode)" :title="'Open the map at the end of Episode ' + mapEpisode">
        <span class="spoiler-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 6l7-3 6 3 7-3v15l-7 3-6-3-7 3zM9 3v15M15 6v15"/></svg></span>
        Season Map <small>Ep. {{ mapEpisode }}</small>
      </router-link>
      <router-link v-if="votingLink" :to="votingLink.to" @click="votingLink.to.path && remember(votingLink.to, $event)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4v16h18M7 15v-4m5 4V5m5 10V8"/></svg>
        {{ votingLink.label }}
      </router-link>
      <router-link v-if="edition.id === 's5'" :to="{ path: awardsPath, query: { from: mounted ? $route.fullPath : $route.path } }"
        @click="remember({path: awardsPath}, $event)">
        <span class="spoiler-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v4c0 6-3 8-6 8s-6-2-6-8zM6 5H2v2q0 5 5 5M18 5h4v2q0 5-5 5M12 15v5M7 21h10"/></svg><SpoilerBadge /></span>
        Community Awards
      </router-link>
    </nav>
    <SeasonSixModset v-if="edition.id === 's6'" />
  </header>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { awardsPath } from '../awards/seasonAwards.mjs';
import { withBase } from 'vuepress/client';
import { albumImages, randomCover } from './albumImages.mjs';
import SeasonSixModset from './SeasonSixModset.vue';
import { episodeMapRoute } from '../../../../shared/episodeMap.mjs';
import { publicVoting, votingPath } from '../../../../shared/votingSeasons.mjs';
import mapConfig from '../../../../shared/officialMapConfig.json' with { type: 'json' };
import { activeEditionId, openingEpisodePath } from '../../../../shared/seasons.mjs';
import { shortDate } from './archiveModel.mjs';
import { archiveMapEpisode } from './library/readingReturn.js';

const props = defineProps({
  edition: { type: Object, required: true },
  entries: { type: Array, required: true },
  records: { type: Object, required: true },
  resume: Object,
});
const emit = defineEmits(['roster', 'read']);
const remember = (entry, event) => emit('read', entry, event);
const latest = computed(() => props.entries.at(-1));
const finale = computed(() => props.edition.id === 's5' && Number(latest.value?.number) === 42);
const showMarquee = computed(() => props.edition.id === 's6');
const opening = computed(() => {
  if (['pr', 'others'].includes(props.edition.id)) return null;
  if (props.edition.id === activeEditionId) {
    const configured = props.entries.find(entry => entry.path === openingEpisodePath);
    if (configured) return configured;
  }
  return props.entries.find(entry => !entry.intro) || props.entries[0];
});
// The first album can be an introduction, even when Start opens Episode 1.
const coverEntry = computed(() => opening.value ? props.entries[0] : latest.value);
const cover = ref('');
// The static Albums page has no query string. Restore the reader's filters after hydration.
const mounted = ref(false);
onMounted(() => {
  mounted.value = true;
  watch(() => coverEntry.value?.path, async (path, _, onCleanup) => {
    cover.value = '';
    if (!path) return;
    const { image, scene_data_url } = coverEntry.value.post.frontmatter;
    if (!opening.value || !scene_data_url) {
      cover.value = image;
      return;
    }
    let current = true;
    onCleanup(() => { current = false; });
    const images = await albumImages(withBase(scene_data_url));
    if (current) cover.value = randomCover(images, image);
  }, { immediate: true });
});
function fallbackCover() {
  const image = coverEntry.value?.post.frontmatter.image;
  cover.value = cover.value === image ? '' : image;
}

const current = computed(() => props.resume && props.entries.find(entry => entry.path === props.resume.to.path));
const resumeDetail = computed(() => {
  const entry = current.value;
  const scene = props.resume.to.hash.replace('#scene-', '');
  const label = entry.label.replace(/^Episode /, 'Ep. ').replace(/^Season /, 'S');
  return props.resume.fromStart ? label : label + ', Scene ' + scene;
});
const latestLabel = computed(() => {
  if (finale.value) return 'Finale (Ep. ' + latest.value.number + ')';
  if (props.edition.id === 'others') return 'Latest album';
  if (latest.value.number === null) return props.edition.id === 'pr' ? 'Latest ranking' : 'Latest episode';
  return 'Latest ' + latest.value.label.replace(/^Episode /, 'Ep. ').replace(/^Season /, 'S');
});
const hasMap = computed(() => mapConfig.enabled && props.edition.id === 's5');
const mapEpisode = computed(() => archiveMapEpisode(props.entries, props.records, mapConfig.episodeMarkers));
const votingLink = computed(() => {
  const season = publicVoting.find(s => 's' + s.number === props.edition.id);
  if (!season || season.showAlbumLink === false) return null;
  return season.archive
    ? { to: { path: votingPath(season.number, 'hub'), query: { view: 'archive' } }, label: 'Voting Results' }
    : { to: votingPath(season.number), label: 'Vote for civilizations' };
});
</script>

<style scoped>
.season-header {
  margin-top: 1.35rem;
  border: 1px solid var(--panel-border-color);
  border-radius: 1rem;
  background: var(--panel-bg-color);
  overflow: hidden;
}
.banner {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  padding: 1.55rem 2rem 1.65rem;
  background: #141716;
  color: #fafafa;
}
.cover, .banner::after {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: -1;
}
.banner .cover {
  max-width: none;
  object-fit: cover;
  object-position: 50% 58%;
  left: 11%;
  width: 96%;
}
.banner::after {
  content: "";
  background: linear-gradient(90deg, #141716 10%, #141716f5 23%, #141716d1 35%, #14171640 62%, transparent 82%),
    linear-gradient(0deg, #13161437, transparent 70%);
}
.upcoming .banner {
  background: linear-gradient(115deg, #211b18 12%, #4e3021 72%, #73491f);
}
.preview-copy {
  max-width: 47ch;
  margin: 0;
  color: #ffecce;
  line-height: 1.6;
}
.kicker { display: flex; align-items: center; gap: .65rem; font-size: .88rem; letter-spacing: .012em; color: #fff1d6; font-weight: 500; }
.kicker b { display: inline-flex; align-items: center; gap: .65rem; color: #ffd180; letter-spacing: .12em; }
.kicker b::after { content: ""; width: .36rem; height: .36rem; transform: rotate(45deg); background: currentColor; }
h1 {
  margin: .38rem 0 1.35rem;
  padding: 0;
  font-size: clamp(2.5rem, 4.4vw, 3.25rem);
  letter-spacing: -.025em;
  line-height: 1.13;
  color: inherit;
  font-weight: 900;
}
.actions, .resources { display: flex; align-items: stretch; }
.actions { gap: .75rem; }
.actions a {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: .6rem;
  padding: .45rem 1.05rem;
  min-height: 2.8rem;
  min-width: 0;
  color: #fafafa;
  background: #181818e8;
  border: 1px solid #aaa;
  border-radius: .6rem;
  font-weight: 700;
  line-height: 1.15;
}
.actions a:hover { color: var(--accent-color); border-color: var(--accent-color); }
.actions .primary { background: var(--accent-color); border-color: var(--accent-color); color: #191919; }
.actions .primary:hover { background: #ffcf76; color: #171717; }
.actions small { display: block; margin-top: .15rem; font-weight: 400; font-size: .86em; }
.actions svg { stroke-width: 2; }
.resources { background: color-mix(in srgb, var(--panel-bg-color), var(--panel-text-color) 2%); padding: .3rem .7rem; }
.resources > * {
  position: relative;
  display: flex;
  gap: .6rem;
  justify-content: center;
  align-items: center;
  flex: auto;
  font-size: .98rem;
  color: var(--panel-text-color);
  min-height: 2.8rem;
}
.resources > * + *::before { content: ""; position: absolute; left: 0; height: 1.3rem; border-left: 1px solid var(--panel-border-color); }
.resources small { font-size: .9em; color: var(--archive-muted); white-space: nowrap; }
.resources svg, .resources > *:hover { color: var(--archive-accent); }

@media (max-width: 850px) {
  .season-header { margin-top: .95rem; border-radius: .85rem; }
  .banner { padding: 1.3rem 1rem 1.1rem; }
  .banner .cover { width: 165%; left: -28%; object-position: 50% 49%; }
  .banner::after { background: linear-gradient(90deg,#121514f0,#12151482 55%,#1111),linear-gradient(0deg,#12151488,transparent 66%); }
  h1 { font-size: clamp(2rem, 9.8vw, 2.6rem); }
  .kicker { font-size: .82rem; gap: .45rem; }
  .kicker b { gap: .45rem; }
  .actions { gap: .55rem; }
  .actions a { gap: .4rem; padding-inline: .4rem; font-size: .9rem; }
  .actions svg, .resources svg { width: 1.05rem; height: 1.05rem; }
  .resources { display: grid; grid-template-columns: 48% 52%; padding: 0; }
  .resources > * { justify-content: start; text-align: left; font-size: .88rem; gap: .38rem; padding: .25rem .1rem .25rem .7rem; }
  .resources > * + *::before { content: none; }
  .resources .spoiler-badge { --spoiler-size: 19px; right: -3px; top: -13px; }
  .resources > :last-child:nth-child(odd) { grid-column: 1 / -1; }
}
@media (max-width: 520px) {
  .actions a { flex: 1; text-align: center; }
  .resources > * { column-gap: .26rem; padding-left: .48rem; font-size: .84rem; }
}
@media (max-width: 372px) {
  .actions a { font-size: .84rem; }
  .actions svg { display: none; }
  .resources > * { padding-left: .4rem; font-size: .81rem; gap: .25rem; }
  .resources svg { width: .9rem; height: .9rem; }
}

/* Season Six banner background */
.marquee-theme .banner { background:linear-gradient(115deg,#271c1a 5%,#643724 63%,#9c6332); }
.marquee-theme .marquee {
  display:block; z-index:-2; position:absolute; inset:0; height:100%; width:100%;
  opacity:.59; pointer-events:none; stroke:none;
}
.marquee-theme .banner::after {
  background:linear-gradient(90deg,#291b1a 9%,#42261efe 24%,#4f2c21a3 49%,#88471c14 78%),
    linear-gradient(0deg,#2e181991,transparent 73%);
}
/* Season Five finale styling */
.season-header.complete { border-color:color-mix(in srgb,var(--archive-accent) 42%,var(--panel-bg-color)); border-radius:.82rem; }
.complete .banner { border-bottom:1px solid #ad8040; }
h1.season-title { font-size:clamp(2.4rem,5vw,3.95rem); line-height:1.02; margin:.48rem 0 1.2rem; color:#fffaee; }
h1.season-title span { color:#ffdb94; }
.complete .actions a { border-radius:.46rem; min-height:2.88rem; }
.complete .actions a:not(.primary) { background:#2a1c18de; color:#ffdf9e; border-color:#c4985d; }
.complete .actions a:not(.primary):hover { background:#1d1613; color:white; }
.complete .actions svg, .complete .resources svg:not(.marquee) { stroke-width:2.35; }
.complete .resources > * { font-weight:600; }
.complete .resources small { font-weight:400; }
@media (max-width:850px) {
 .marquee-theme .marquee { width:138%; left:-38%; }
 .marquee-theme .banner::after { background:linear-gradient(90deg,#2e1c1a 0%,#3e251de8 34%,#66321c3b 85%),linear-gradient(0deg,#3018199e,transparent 72%); }
 h1.season-title { font-size:clamp(2.3rem,11vw,3.25rem); margin-bottom:1.08rem; }
 .complete .resources { padding:.22rem .14rem; }
 .complete .resources > * { gap:.36rem; padding-left:.68rem; }
 .complete .resources > :last-child:nth-child(odd) { justify-content:center; }
}
@media (max-width:372px) {
 .complete .resources > * { gap:.25rem; font-size:.81rem; padding-left:.33rem; }
 .complete .banner { padding-inline:.75rem; }
}

.season-header.legacy {
  border-color:color-mix(in srgb,#caa35c 57%,var(--panel-border-color));
}
.legacy h1 { color:#fff8e8; letter-spacing:-.02em; }
.legacy .actions a:not(.primary) { border-color:#c8aa72; color:#ffe4ac; }
.legacy .actions a:not(.primary):hover { color:white; border-color:white; }
@media(max-width:680px) {
}
</style>
