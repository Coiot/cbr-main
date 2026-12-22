<template>
  <div v-if="edition" class="album-list">
    <ArchiveNavigation :edition="edition" />
    <div v-if="edition.upcoming" class="archive-width">
      <ArchiveHeader :edition="edition" :entries="[]" :records="{}" />
    </div>
    <div v-else class="archive-width">
      <ArchiveHeader :edition="edition" :entries="seasonEntries" :resume="readingReturn" :records="records"
        @read="rememberReadingLocation" @roster="rosterOpen = true" />

      <div v-if="seasons.length" class="ranking-seasons" role="group" aria-label="Filter Power Rankings by season">
        <button type="button" :aria-pressed="!season" @click="change({ rankingSeason: '' })">All seasons</button>
        <button v-for="id in seasons" :key="id" type="button" :aria-pressed="season === id"
          @click="change({ rankingSeason: id })">Season {{ id.slice(1) }}</button>
      </div>

      <div class="archive-controls">
        <div class="list-heading">
          <h2>{{ listLabel }}</h2>
          <span v-if="hasSeasonIntro" class="count with-intro" role="status" aria-atomic="true">{{ filtered.length - 1 }}<span class="sr"> episodes</span> + intro</span>
          <span v-else class="count" role="status" aria-atomic="true">{{ filtered.length }}<span class="sr"> {{ filtered.length === 1 ? listLabel.slice(0, -1) : listLabel }}</span></span>
          <button v-if="ready && library.authReady && !library.userId" class="sign-in" type="button"
            aria-label="Sign in to track your reading" title="Sign in to track your reading" @click="openLibrarySignIn">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"/></svg>
            <span>Track reading</span>
          </button>
        </div>
        <label class="archive-search">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7"/><path d="M16 16l5 5"/></svg>
          <input ref="search" type="search" :aria-label="'Search ' + listLabel.toLowerCase()"
            :placeholder="searchPlaceholder" :value="episodeQuery" @input="change({ episodeQuery: $event.target.value })" />
        </label>
        <div class="sort" role="group" :aria-label="'Sort ' + listLabel.toLowerCase()">
          <button type="button" :aria-pressed="order === 'asc'" @click="sort('asc')">Oldest</button>
          <button type="button" :aria-pressed="order === 'desc'" @click="sort('desc')">Newest</button>
        </div>
      </div>

      <div v-if="signedIn || hasFilter" class="library-summary">
        <template v-if="signedIn">
          <select ref="readingFilter" aria-label="Reading status" :value="readingFilter" :disabled="!library.loaded"
            @change="change({ readingFilter: $event.target.value })">
            <option value="all">All reading statuses</option>
            <option value="unread">Unread</option>
            <option value="not_started">Not started</option>
            <option value="in_progress">In progress</option>
            <option value="finished">Finished</option>
          </select>
          <span v-if="library.error" role="status">{{ library.error }}
            <button type="button" @click="refresh">Retry</button>
          </span>
          <span v-else-if="!library.loaded" role="status">Loading your reading library…</span>
          <span v-else>{{ librarySummary }}</span>
        </template>
        <button v-if="hasFilter" class="clear" type="button" @click="clearFilters">Clear filters</button>
      </div>

      <p v-if="!filtered.length" class="empty">
        {{ episodeQuery ? 'No matches for “' + episodeQuery + '”.' : 'No matches for these filters.' }}
      </p>
      <section v-for="group in groups" :key="group.arc?.range[0] ?? 'ungrouped'" class="episode-group">
        <h3 v-if="group.cycle && !group.entries[0].hidden" class="cycle spoiler-preview">{{ group.cycle }}</h3>
        <div v-if="!group.entries[0].hidden && (group.arc?.title || group.arc?.label)" class="arc spoiler-preview">
          <h4><span>{{ group.arc.label }}</span> {{ group.arc.title }}</h4>
          <span v-if="group.arc.note">{{ group.arc.note }}</span>
        </div>
        <ul class="episodes">
          <li v-for="entry in group.entries" :key="entry.path" class="episode"
            :class="{ 'has-status': canTrack, 'has-number': entry.displayNumber }" :data-reading-path="entry.path">
            <router-link class="episode-link" :to="entry.target" @click="rememberReadingLocation(entry, $event)">
              <span v-if="entry.displayNumber" class="number" :class="{ long: entry.displayNumber.length > 2 }"><span class="sr">{{ entry.unit }} </span>{{ entry.displayNumber }}</span>
              <span class="thumbnail spoiler-preview" :class="{ concealed: entry.hidden }">
                <SpoilerBadge v-if="entry.hidden" placement="thumbnail" />
                <img v-else-if="entry.post.frontmatter.image" loading="lazy" decoding="async" :src="entry.post.frontmatter.image"
                  alt="" @error="$event.target.hidden = true" />
              </span>
              <span class="episode-content">
                <strong class="spoiler-preview">
                  <span v-if="entry.part" class="part">Part {{ entry.part }} — </span>{{ entry.title }}
                  <span v-if="entry.intro" class="intro">Intro</span>
                </strong>
                <span class="byline">
                  <span v-if="editionId === 'others' && entry.post.frontmatter.edition">{{ entry.post.frontmatter.edition }}</span>
                  <span v-if="entry.post.frontmatter.narrated_by">{{ entry.post.frontmatter.narrated_by }}</span>
                  <span v-if="entry.scenes">{{ entry.scenes }} {{ entry.scenes === 1 ? 'scene' : 'scenes' }}</span>
                  <span class="short-date">{{ editionId === 'others' || editionId === 'pr' ? entry.date : entry.date.replace(/, \d{4}$/, '') }}</span>
                </span>
                <span v-if="entry.scene" class="progress">
                  <progress :value="entry.scene" :max="entry.scenes" aria-label="Reading progress"></progress>
                  Resume at Scene {{ entry.scene }} of {{ entry.scenes }}
                </span>
              </span>
              <span class="date">{{ entry.date }}</span>
            </router-link>
            <LibraryEpisodeState v-if="canTrack" :post="entry.post" :label="entry.hidden ? entry.title : null" />
          </li>
        </ul>
      </section>

      <ArchiveDialog v-if="rosterOpen" :edition="edition" @close="rosterOpen = false" />
    </div>
  </div>
</template>

<script>
import { albumEditions } from '../../../data/editions';
import { safeLocalStorage } from '../../browserStorage.mjs';
import ArchiveNavigation from './ArchiveNavigation.vue';
import ArchiveHeader from './ArchiveHeader.vue';
import ArchiveDialog from './ArchiveDialog.vue';
import LibraryEpisodeState from './library/LibraryEpisodeState.vue';
import { archiveEntries, archiveGroups, concealEntry, filterArchive } from './archiveModel.mjs';
import { readingLibrary, readingTarget, matchesReadingFilter, readingStatus } from './library/readingLibrary.js';
import { archiveReadingReturn, guestReadingReturn } from './library/readingReturn.js';
import { guestProgress } from './library/readingStorage.js';
import { archiveControls, archiveQuery, rememberArchive, takeArchiveScroll } from './library/archiveState.mjs';

export default {
  name: 'EditionList',
  components: { ArchiveNavigation, ArchiveHeader, ArchiveDialog, LibraryEpisodeState },
  props: { editionId: { type: String, required: true } },
  data() {
    return {
      ...archiveControls(),
      library: readingLibrary.state,
      ready: false,
      savedSort: '',
      guestRecords: {},
      rosterOpen: false,
    };
  },
  computed: {
    edition() { return albumEditions.find(edition => edition.id === this.editionId); },
    listLabel() {
      return { pr: 'Rankings', others: 'Albums', mk2: 'Parts' }[this.editionId] || 'Episodes';
    },
    searchPlaceholder() {
      if (this.editionId === 'others') return 'Title, narrator, or date';
      if (this.editionId === 'mk2') return 'Part number, title, or narrator';
      return 'Episode number, title, or narrator';
    },
    entries() { return this.edition?.upcoming ? [] : archiveEntries(this.$site.pages, this.edition); },
    seasons() {
      if (this.editionId !== 'pr') return [];
      return [...new Set(this.entries.map(entry => entry.season).filter(Boolean))]
        .sort((a, b) => Number(b.slice(1)) - Number(a.slice(1)));
    },
    season() { return this.seasons.includes(this.rankingSeason) ? this.rankingSeason : ''; },
    seasonEntries() { return this.season ? this.entries.filter(entry => entry.season === this.season) : this.entries; },
    preferenceKey() { return 'cbr.albums.sort.' + this.editionId; },
    order() { return this.albumSort || this.savedSort || this.edition.sortOrder || 'asc'; },
    signedIn() { return this.ready && !!this.library.userId; },
    canTrack() { return this.signedIn && this.library.loaded; },
    effectiveFilter() { return this.canTrack ? this.readingFilter : 'all'; },
    hasFilter() { return !!(this.episodeQuery || this.effectiveFilter !== 'all'); },
    records() { return this.signedIn ? this.library.records : this.guestRecords; },
    readingReturn() {
      if (!this.ready || !this.library.authReady) return null;
      if (this.signedIn) return archiveReadingReturn(this.seasonEntries, this.library.records);
      return guestReadingReturn(this.seasonEntries.map(entry => entry.post), this.guestRecords);
    },
    librarySummary() {
      const statuses = this.seasonEntries.map(entry => readingStatus(this.records[entry.path]));
      return statuses.filter(status => status === 'finished').length + ' finished, ' +
        statuses.filter(status => status === 'in_progress').length + ' in progress';
    },
    filtered() {
      const entries = this.seasonEntries.map(entry => this.$spoilers.warns(entry.path) ? concealEntry(entry) : entry);
      return filterArchive(entries, this.episodeQuery)
        .filter(entry => matchesReadingFilter(this.records[entry.path], this.effectiveFilter))
        .map(entry => {
          const record = this.records[entry.path];
          const row = record?.bookmarkTime > (record?.resumeTime || 0)
            ? { bookmark_scene: record.bookmark_scene } : record;
          const status = readingStatus(row);
          const target = this.canTrack || status === 'in_progress' ? readingTarget(entry.post, row) : entry.path;
          const scene = status === 'in_progress' ? target.hash.slice('#scene-'.length) : '';
          return { ...entry, target, scene };
        });
    },
    hasSeasonIntro() {
      return this.editionId === 's5' && this.filtered.length === this.seasonEntries.length &&
        this.seasonEntries[0]?.intro && this.seasonEntries.length > 1;
    },
    groups() { return archiveGroups(this.filtered, this.order); },
  },
  watch: {
    '$route.query'(query) { Object.assign(this, archiveControls(query)); },
    'library.userId': 'readGuestProgress',
    'library.authReady': 'readGuestProgress',
    filtered(items) {
      const path = this.$el?.querySelector('.episode:focus-within')?.dataset.readingPath;
      if (path && !items.some(entry => entry.path === path)) this.$nextTick(() => this.$refs.readingFilter?.focus());
    },
  },
  mounted() {
    if (this.edition?.upcoming) return;
    this.ready = true;
    Object.assign(this, archiveControls(this.$route.query));
    const stored = safeLocalStorage.getItem(this.preferenceKey);
    if (['asc', 'desc'].includes(stored)) this.savedSort = stored;
    this.readGuestProgress();
    const loading = this.library.authReady ? readingLibrary.refresh() : readingLibrary.initialize();
    loading.finally(async () => {
      await this.$nextTick();
      if (this.disposed) return;
      const top = takeArchiveScroll(this.$route, this.editionId);
      if (top !== null) this.scrollFrame = requestAnimationFrame(() => window.scrollTo({ top }));
    });
    window.addEventListener('focus', this.refresh);
    window.addEventListener('storage', this.readGuestProgress);
  },
  beforeUnmount() {
    if (!this.ready) return;
    this.disposed = true;
    cancelAnimationFrame(this.scrollFrame);
    window.removeEventListener('focus', this.refresh);
    window.removeEventListener('storage', this.readGuestProgress);
  },
  methods: {
    readGuestProgress() {
      this.guestRecords = !this.library.userId && this.library.authReady ? guestProgress(safeLocalStorage) : {};
    },
    refresh() { this.readGuestProgress(); readingLibrary.refresh(); },
    openLibrarySignIn() { window.dispatchEvent(new CustomEvent('open-account-menu')); },
    sort(order) {
      this.savedSort = order;
      safeLocalStorage.setItem(this.preferenceKey, order);
      this.change({ albumSort: order });
    },
    clearFilters() {
      this.change({ episodeQuery: '', readingFilter: 'all' });
      this.$refs.search.focus();
    },
    change(controls) {
      Object.assign(this, controls);
      const query = archiveQuery(this.$route, this, this.editionId);
      this.$router.replace({ path: this.$route.path, query });
    },
    rememberReadingLocation(entry, event) {
      if (event?.metaKey || event?.ctrlKey || event?.altKey || event?.shiftKey) return;
      const query = archiveQuery(this.$route, this, this.editionId);
      rememberArchive(entry.path, { path: this.$route.path, query }, window.scrollY);
    },
  },
};
</script>

<style src="./archive.css"></style>
