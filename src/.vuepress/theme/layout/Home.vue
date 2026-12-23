<template>
  <AwardsBanner />
  <div class="home-feed" :class="{ ready, 'no-ranking': !ranking }">
    <HomeLatestEpisode v-if="latest" :episode="latest" :cover="feed.cover" :hide-spoilers="spoilers.hidden"
      @toggle="spoilers.setHidden(!spoilers.hidden)" />

    <HomeReading :reading="reading" :opening="feed.opening" :hide-spoilers="!!reading?.to && spoilers.warns(reading.to)"
      :competitors="edition.competitors.length" :loading="ready && !progressReady"
      :error="!!(library.userId && library.error)" @retry="readingLibrary.refresh()" />

    <HomePowerRankings v-if="ranking" :ranking="ranking" :episode="feed.rankedEpisode" />

    <nav class="home-panel home-resources" aria-label="Season and community links">
      <router-link to="/start-here/"><ReaderIcon name="compass" :size="21" />New? Start here</router-link>
      <router-link v-if="hasMap" :to="episodeMapRoute(mapEpisode)"
        :title="'Open the map at the end of Episode ' + mapEpisode">
        <span class="spoiler-icon"><ReaderIcon name="map" :size="21" /></span>Season Map <small>Ep. {{ mapEpisode }}</small>
      </router-link>
      <router-link v-if="edition.competitors.length" :to="'/civilizations/' + activeEditionId + '/'">
        <span class="spoiler-icon"><ReaderIcon name="history" :size="21" /><SpoilerBadge label="Histories cover the entire season" /></span>Civilization Histories
      </router-link>
      <router-link to="/support/"><ReaderIcon name="heart" :size="21" />Support CBR</router-link>
    </nav>

    <router-link v-if="activeVoting" class="home-panel home-heading home-vote" :to="votingPath(activeVoting.number)">
      <span class="home-label"><ReaderIcon name="chart" :size="20"/>Season {{ activeVoting.number }} voting</span>
      <span class="home-link">View regional ballots <ReaderIcon name="next" /></span>
    </router-link>

    <HomeRecentEpisodes v-if="recent.length" :episodes="recent" />

    <nav class="home-audio" aria-label="Audio narrations">
      <a href="https://www.youtube.com/@docido3976">
        <ReaderIcon name="audio" :size="20" />Episode audio<ReaderIcon name="outside" :size="15" />
      </a>
      <a href="https://www.youtube.com/@iniocl">
        <ReaderIcon name="audio" :size="20" />Rankings audio<ReaderIcon name="outside" :size="15" />
      </a>
    </nav>
  </div>
  <Content custom />
</template>

<script setup>
import { computed, inject, onBeforeUnmount, onMounted, ref, watchEffect } from 'vue';
import { legacyPages as pages } from '@temp/legacyPages.js';
import { getEdition } from '../../data/editions.js';
import { activeEditionId } from '../../../shared/seasons.mjs';
import { activeVoting, votingPath } from '../../../shared/votingSeasons.mjs';
import { episodeMapRoute } from '../../../shared/episodeMap.mjs';
import mapConfig from '../../../shared/officialMapConfig.json' with { type: 'json' };
import { safeLocalStorage } from '../browserStorage.mjs';
import ReaderIcon from '../components/albums/ReaderIcon.vue';
import { readingLibrary } from '../components/albums/library/readingLibrary.js';
import { archiveMapEpisode } from '../components/albums/library/readingReturn.js';
import AwardsBanner from '../components/awards/AwardsBanner.vue';
import HomeLatestEpisode from '../components/home/HomeLatestEpisode.vue';
import HomeReading from '../components/home/HomeReading.vue';
import HomePowerRankings from '../components/home/HomePowerRankings.vue';
import HomeRecentEpisodes from '../components/home/HomeRecentEpisodes.vue';
import { homeCard, homeFeed, homeReading, newReleases } from '../components/home/homeModel.mjs';
import '../components/home/home.css';

const edition = getEdition(activeEditionId);
const feed = homeFeed(pages);
const library = readingLibrary.state;
const ready = ref(false);
const spoilers = inject('spoilers');
const fresh = ref([]);
const progressReady = computed(() => ready.value && spoilers.ready && library.authReady && (!library.userId || library.loaded));
const records = computed(() => spoilers.records);
const reading = computed(() => progressReady.value ? homeReading(pages, feed.episodes, records.value, library.userId) : null);
const hasMap = mapConfig.enabled && activeEditionId === 's5';
const mapEpisode = computed(() => archiveMapEpisode(feed.episodes, records.value, mapConfig.episodeMarkers));
const card = entry => homeCard(entry, records.value, spoilers.warns(entry?.path), fresh.value);
const latest = computed(() => card(feed.latest));
const ranking = computed(() => card(feed.ranking));
const recent = computed(() => feed.recent.map(card));

watchEffect(() => {
  fresh.value = progressReady.value
    ? newReleases(feed.visiblePaths, records.value, library.userId, safeLocalStorage) : [];
});

let lastRefresh;
function refreshCloud() {
  if (document.hidden || !library.userId || Date.now() - lastRefresh < 60000) return;
  lastRefresh = Date.now();
  readingLibrary.refresh();
}

onMounted(() => {
  ready.value = true;
  lastRefresh = Date.now();
  const alreadyLoaded = library.loaded;
  readingLibrary.initialize();
  if (alreadyLoaded) readingLibrary.refresh();
  window.addEventListener('focus', refreshCloud);
  document.addEventListener('visibilitychange', refreshCloud);
});

onBeforeUnmount(() => {
  window.removeEventListener('focus', refreshCloud);
  document.removeEventListener('visibilitychange', refreshCloud);
});
</script>
