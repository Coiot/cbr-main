<template>
  <div class="supporter-page voting-ui season-awards">
    <AlbumsNav compact label="Awards navigation" :archive="backLink" />
    <header class="awards-hero">
      <AwardCrest />
      <span class="edition">Season 5</span>
      <h1>Community <span>Awards</span></h1>
      <p v-if="phase === 'closed'">The votes are in. Meet the community’s favourites.</p>
      <p v-else-if="phase === 'pending'">Celebrate the season’s heroes, blunders, and best stories.</p>
    </header>
    <div v-if="loading" class="supporter-muted loading" role="status">Checking voting status…</div>
    <p v-else-if="!page" role="alert">{{ error }} <button @click="load">Retry</button></p>
    <template v-else>
      <div v-if="page.owner && phase !== 'closed' && !managing" class="admin-link">
        <button :disabled="busy" @click="openManager"><ReaderIcon name="settings"/> Manage awards</button>
      </div>
      <AwardManagement v-if="managing && page.owner && phase !== 'closed'" :pending="phase === 'pending'" :catalog="catalog"
        :results="results" :busy="busy" :error="error" @manage="changePhase" @refresh="getResults" @back="exitManager" />
      <div v-show="!managing">
        <template v-if="phase === 'pending'">
          <h2 class="upcoming">Voting opens after the season</h2>
          <p>Sign in with any CBR account when voting opens. Here are the {{ awards.length }} awards up for grabs.</p>
          <ol class="award-preview">
            <li v-for="a in awards" :key="a.key" class="supporter-panel">
              <span class="supporter-eyebrow">{{ a.number }} · {{ a.group }}</span><h3>{{ a.title }}</h3><p>{{ a.prompt }}</p>
            </li>
          </ol>
        </template>
        <div v-else-if="spoilers.hidden && !revealed" class="supporter-panel warning">
          <h2>Season 5 spoilers</h2>
          <p>These awards include major events, rivalries and eliminations from across Season 5.</p>
          <button class="supporter-primary" @click="revealed = true">{{ phase === 'closed' ? 'See the winners' : 'See the ballot' }}</button>
        </div>
        <AwardBallot v-else-if="phase === 'open'" :key="page.account || 'guest'" :signed-in="!!page.account" :mine="page.mine"
          :catalog="catalog" :closes-at="page.closes_at" :busy="busy" :error="error" :save="save" @reload="load"/>
        <template v-else>
          <BallotDownload v-if="page.account && awards.some(a => page.mine[a.key]?.length)" :mine="page.mine" :catalog="catalog" />
          <AwardResults v-if="results" :catalog="catalog" :results="results" />
          <p v-else-if="error" role="alert">{{ error }} <button @click="getResults">Retry</button></p>
          <p v-else role="status">Counting the medals…</p>
        </template>
      </div>
    </template>
  </div>
</template>

<script setup>
import { computed, inject, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { legacyPages } from '@temp/legacyPages.js';
import emblems from '@temp/quickJumpEmblems.js';
import { getEdition } from '../../data/editions.js';
import { archivedVotingBackLink } from '../../../shared/votingSeasons.mjs';
import AlbumsNav from '../components/albums/AlbumsNav.vue';
import ReaderIcon from '../components/albums/ReaderIcon.vue';
import { releases } from '../components/home/latestEpisode.js';
import AwardCrest from '../components/awards/AwardCrest.vue';
import AwardBallot from '../components/awards/AwardBallot.vue';
import BallotDownload from '../components/awards/BallotDownload.vue';
import AwardResults from '../components/awards/AwardResults.vue';
import AwardManagement from '../components/awards/AwardManagement.vue';
import { awards, buildCatalog } from '../components/awards/seasonAwards.mjs';
import { useAwards } from '../components/awards/useAwards.js';
import '../components/supporters/supporterPages.css';
import '../components/voting/voting.css';

const route = useRoute();
const mounted = ref(false);
onMounted(() => { mounted.value = true; });
const backLink = computed(() => archivedVotingBackLink(5, mounted.value ? route.query.from : undefined));
const spoilers = inject('spoilers'), revealed = ref(false), managing = ref(false);
const { page, phase, results, busy, loading, error, load, getResults, save, manage } = useAwards();
const catalog = computed(() => page.value?.catalog ||
  buildCatalog(getEdition('s5').competitors, releases(legacyPages, 's5'), emblems));
watch(loading, () => { managing.value = false; });
function openManager() {
  managing.value = true;
  if (phase.value === 'open') getResults();
}
function exitManager() {
  managing.value = false;
  results.value = null;
  error.value = '';
}
async function changePhase(action, params) {
  if (await manage(action, params)) managing.value = false;
}
</script>

<style>
.season-awards {
  --rule:1px solid var(--panel-border-color);
  --award-tint:color-mix(in srgb,var(--accent-color) 9%,var(--panel-bg-color));
  max-width:1080px;
  overflow-wrap:anywhere;
}
.season-awards .supporter-panel { padding:clamp(.9rem,2.2cqi,1.4rem); }
.season-awards .page-nav { margin:0 0 clamp(4rem, 8cqi, 5rem); }
.season-awards h2 { margin:0; font-size:1.55rem; }
.season-awards :is(button,summary):focus-visible { outline:3px solid var(--field-label-color); outline-offset:2px; }
.season-awards dialog { color:var(--panel-text-color); }
.season-awards dialog::backdrop { background:#000a; }
.season-awards .awards-dialog { width:min(28rem,94%); max-height:90dvh; margin:auto; box-shadow:0 1rem 4rem #0005; }
.season-awards .loading,.season-awards .warning,.season-awards .management { margin-top:1.15rem; }
.season-awards .upcoming { margin:1.65rem 0 .55rem; }
.award-preview { list-style:none; display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr)); padding:0; gap:1rem; }
.award-preview p { color:var(--color-text-muted); margin:.4rem 0 0; }
.award-preview h3 { margin-top:.3rem; }
.admin-link { display:flex; justify-content:end; margin-top:.8rem; }
.awards-hero {
  position:relative; isolation:isolate; text-align:center; border-radius:1rem; padding:1.55rem .9rem 1.55rem;
  color:#ffdf9d; border:1px solid #b58c49; background:radial-gradient(ellipse at 50% 0%,#224941,#112d2c 56%,#101e22);
}
.awards-hero::before,.awards-hero::after {
  position:absolute; z-index:-1; content:""; pointer-events:none;
}
.awards-hero::before {
  inset:0; border-radius:inherit; opacity:.36;
  background:repeating-conic-gradient(from 0deg at 50% 130%, #eac27745 0deg .35deg, #b4a15a14 .45deg 3.2deg, transparent 3.3deg 6.5deg);
  mask-image:linear-gradient(90deg,black,transparent 41%,transparent 59%,black);
}
.awards-hero::after { inset:6px; border:1px solid #dcb27069; border-radius:.65rem; }
.awards-hero .award-crest {
  position:absolute; top:-2px; left:50%; width:clamp(11.5rem,24cqi,15rem);
  /* The wings meet the frame just above the bottom of the image. */
  transform:translate(-50%,-84%);
}
.awards-hero .edition { display:block; font-size:.83rem; font-weight:800; text-transform:uppercase; letter-spacing:.24em; }
.season-awards .awards-hero h1 { color:#fff9ec; margin:.2rem 0 .45rem; font-size:clamp(1.9rem,5.7cqi,3.55rem); }
.awards-hero h1 span { color:#ffd17d; }
.awards-hero p { color:#f1e8d5; margin:.18rem 0 0; font-size:1rem; }
@container voting (max-width:32rem) {
  .awards-hero p { font-size:.91rem; }
  .awards-hero .edition { font-size:.72rem; }
}
</style>
