<template>
  <section class="collection-reader" aria-label="Collection reader">
    <div v-if="!metadataLoading && cards.length" class="collection-tools">
      <div class="collection-segments" role="group" aria-label="Collection view">
        <button v-for="view in views" :key="view.id" type="button" :aria-pressed="mode === view.id" @click="setMode(view.id)">
          <ReaderIcon :name="view.icon" :size="16" />{{ view.label }}
        </button>
      </div>
      <button ref="fullscreenButton" type="button" class="collection-fullscreen" aria-label="Fullscreen" :aria-pressed="fullscreen" @click="openFullscreen()">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6" /></svg><span>Fullscreen</span>
      </button>
      <span class="collection-count" aria-live="polite">
        <template v-if="cards.length === collection.scenes.length">Entry {{ position + 1 }} of {{ cards.length }}</template>
        <template v-else>{{ cards.length }} of {{ collection.scenes.length }} shown</template>
      </span>
      <SceneJumpControl :model-value="position + 1" :scene-count="cards.length" :option-labels="jumpLabels" label="Jump to entry" item-label="Entry" select-id="collection-entry-jump" compact @go="jump($event - 1)" />
    </div>
    <p v-if="map?.failed" role="status">Saved map turns could not be checked. <button type="button" @click="map.retry()">Try again</button></p>
    <p v-if="metadataLoading || checkingMap" role="status">Loading collection entries…</p>
    <p v-else-if="!cards.length && !map?.failed" role="status">{{ collection.scenes.length ? 'No entries match these filters. Check your season and episode limits.' : 'This collection is empty.' }}</p>
    <template v-else-if="cards.length">
      <div v-if="mode === 'overview'" ref="overview" class="collection-overview">
        <a v-for="card in cards" :key="card.id" :href="hashFor(card.entryNumber)" class="collection-overview-card" :aria-label="`Read entry ${card.entryNumber}: ${card.title}, ${sourceLabel(card)}`" @click.prevent="openEntry(card)">
          <img v-if="card.previewUrl" :src="$assetUrl(card.previewUrl)" alt="" loading="lazy" decoding="async" />
          <span v-else-if="isMapTurn(card)" class="collection-map-cover" aria-hidden="true"><ReaderIcon name="map" :size="32" /></span>
          <span class="entry-index" aria-hidden="true">{{ card.entryNumber }}</span>
          <span class="collection-overview-text">
            <span class="collection-entry-kicker">S{{ card.season.slice(1) }} · {{ sourceLabel(card) }}</span>
            <strong>{{ card.title }}</strong>
          </span>
        </a>
      </div>
      <div v-else-if="mode === 'horizontal'" ref="horizontal" class="collection-horizontal">
        <SceneCarousel :scenes="viewerScenes" :active-index="position" :scene-key="viewerKey" label="Collection entries" show-thumbnails show-fraction @change="onSlide">
          <template #content="{ scene }"><CollectionEntry :card="scene._entry" :content="stateFor(scene._entry).content" :status="stateFor(scene._entry).status" :narrator="albumFor(scene._entry)?.narrated_by" :media="false" @retry="ensureEntry(scene._entry, true)" /></template>
        </SceneCarousel>
      </div>
      <div v-else ref="vertical" class="collection-vertical">
        <div v-for="card in cards" :id="`entry-${card.entryNumber}`" :key="card.id" :data-entry-id="card.id" class="collection-vertical-entry">
          <CollectionEntry :card="card" :content="stateFor(card).content" :status="stateFor(card).status" :narrator="albumFor(card)?.narrated_by" @retry="ensureEntry(card, true)" @enlarge="openFullscreen(card)" />
        </div>
      </div>
      <CinematicFullscreen ref="fullscreenViewer" :scenes="viewerScenes" :active-scene="viewerScenes[position]" :active-scene-index="position" :active-scene-number="active?.entryNumber || 1" :is-fullscreen="fullscreen" :narration-layout="narrationLayout" :scene-key="viewerKey" :active-reaction-display="{}" label="Fullscreen collection entries" @slide-change="onSlide" @fullscreen-change="onFullscreenChange" @set-layout="setNarrationLayout">
        <template #narration><CollectionEntry v-if="active" :card="active" :content="stateFor(active).content" :status="stateFor(active).status" :narrator="albumFor(active)?.narrated_by" :media="false" @retry="ensureEntry(active, true)" /></template>
      </CinematicFullscreen>
    </template>
  </section>
</template>
<script>
import ReaderIcon from '../albums/ReaderIcon.vue';
import SceneCarousel from '../albums/SceneCarousel.vue';
import CinematicFullscreen from '../albums/CinematicFullscreen.vue';
import SceneJumpControl from '../albums/SceneJumpControl.vue';
import CollectionEntry from './CollectionEntry.vue';
import { sceneAlbumLabel } from '../spotlight/spotlightModel.mjs';
import { isMapTurn } from './collectionModel.mjs';
import { safeLocalStorage } from '../../browserStorage.mjs';
import { collectionEntries, createCollectionSceneLoader, entryHash, entryNumberFromHash, retainedEntryIndex, readingMode } from './collectionReading.mjs';
const emptyState = Object.freeze({ status: 'idle', content: null });
export default {
  components: { ReaderIcon, SceneCarousel, CinematicFullscreen, SceneJumpControl, CollectionEntry },
  props: { collection: Object, episodes: Array, map: Object, metadataLoading: Boolean },
  data: () => ({ mode: 'vertical', lastReadingMode: 'vertical', position: 0, fullscreen: false, narrationLayout: 'side', sceneStates: {}, views: [{ id: 'vertical', label: 'Scroll', icon: 'scroll' }, { id: 'horizontal', label: 'Slides', icon: 'slides' }, { id: 'overview', label: 'Overview', icon: 'layers' }] }),
  computed: {
    checkingMap() { return !this.map?.active && !this.map?.failed && this.collection.scenes.some(isMapTurn); },
    cards() { return this.checkingMap ? [] : collectionEntries(this.episodes, this.collection.scenes, '', 'all', this.map); },
    active() { return this.cards[this.position]; },
    jumpLabels() { return this.cards.map(card => `${card.entryNumber}. ${this.sourceLabel(card)} · ${card.title}`); },
    viewerScenes() {
      return this.cards.map(card => {
        const content = this.stateFor(card).content;
        return { ...content, slide_url: content?.slide_url || card.previewUrl,
          scene_title: `${card.title} · Season ${card.season.slice(1)}, ${this.sourceLabel(card)}`,
          ...(isMapTurn(card) ? { media_placeholder: { icon: 'map', label: `Map turn ${card.turn}` } } : {}), _entry: card };
      });
    },
  },
  watch: {
    cards(next, previous) { this.reconcileCards(next, previous); },
    'active.id'() { if (this._alive) this.loadActive(); },
    '$route.hash'(hash) { if (entryNumberFromHash(hash) && hash !== entryHash(this.active?.entryNumber)) this.restoreHash(hash); },
  },
  mounted() {
    this._alive = true;
    this._loader = createCollectionSceneLoader(async (album, signal) => {
      const response = await fetch(this.$withBase(album.scene_data_url), { signal });
      if (!response.ok) throw new Error('Album unavailable.');
      return response.json();
    });
    this.mode = this.lastReadingMode = readingMode(safeLocalStorage.getItem('albumsViewMode'));
    const layout = safeLocalStorage.getItem('albumsCinematicNarrationLayout');
    if (layout === 'side' || layout === 'bottom') this.narrationLayout = layout;
    window.addEventListener('scroll', this.onScroll, { passive: true });
    window.addEventListener('resize', this.onScroll, { passive: true });
    window.addEventListener('user-settings-updated', this.onSettings);
    document.addEventListener('keydown', this.onViewerKeydown);
    this.reconcileCards(this.cards, []);
  },
  beforeUnmount() {
    this.releaseAnchor();
    this._alive = false; this._observer?.disconnect(); this._loader?.dispose();
    cancelAnimationFrame(this._scrollFrame);
    window.removeEventListener('scroll', this.onScroll); window.removeEventListener('resize', this.onScroll);
    window.removeEventListener('user-settings-updated', this.onSettings); document.removeEventListener('keydown', this.onViewerKeydown);
  },
  methods: {
    isMapTurn, hashFor: entryHash,
    sourceLabel(card) { return isMapTurn(card) ? `Episode ${card.episode} · Map` : `${sceneAlbumLabel(card)} · Scene ${card.sceneNumber}`; },
    viewerKey(scene) { return scene._entry.id; },
    stateFor(card) { return this.sceneStates[card?.id] || emptyState; },
    albumFor(card) { return this.episodes.find(album => album.path === card?.path); },
    reconcileCards(next, previous = []) {
      if (!this._alive) return;
      this.releaseAnchor();
      const previousId = previous[this.position]?.id;
      this.position = retainedEntryIndex(next, previousId, !this._hashRestored ? this.$route.hash : '');
      const restore = !this._hashRestored && next.length && entryNumberFromHash(this.$route.hash);
      if (next.length) this._hashRestored = true;
      this.$nextTick(() => {
        if (!this._alive) return;
        this.observeEntries(); this.loadActive();
        if (restore) this.scrollToActive();
        else if (previous.length && this.active && entryNumberFromHash(this.$route.hash)) this.updateHash();
      });
    },
    async ensureEntry(card, retry = false) {
      if (!this._alive || !card || isMapTurn(card) || !this.cards.some(item => item.id === card.id)) return;
      const existing = this.stateFor(card);
      if (existing.status === 'ready' || existing.status === 'loading' || (existing.status === 'error' && !retry)) return;
      this.sceneStates[card.id] = { status: 'loading', content: null };
      const state = this.sceneStates[card.id];
      try {
        const content = await this._loader.load(this.albumFor(card), card.sceneNumber);
        if (this._alive && this.sceneStates[card.id] === state) this.sceneStates[card.id] = { status: 'ready', content };
      } catch (error) {
        if (this._alive && error.name !== 'AbortError' && this.sceneStates[card.id] === state) this.sceneStates[card.id] = { status: 'error', content: null };
      }
    },
    loadActive() {
      this.ensureEntry(this.active);
      if (this.mode === 'horizontal' || this.fullscreen) {
        this.ensureEntry(this.cards[this.position - 1]); this.ensureEntry(this.cards[this.position + 1]);
      }
    },
    observeEntries() {
      this._observer?.disconnect();
      if (this.mode !== 'vertical' || !this.$refs.vertical) return;
      if (typeof IntersectionObserver !== 'undefined') {
        this._observer = new IntersectionObserver(entries => {
          for (const entry of entries) if (entry.isIntersecting) this.ensureEntry(this.cards.find(card => card.id === entry.target.dataset.entryId));
        }, { rootMargin: '450px 0px' });
        this.$refs.vertical.querySelectorAll('.collection-vertical-entry').forEach(node => this._observer.observe(node));
      }
      this.onScroll();
    },
    onScroll() {
      if (this._scrollFrame || this.mode !== 'vertical' || this.fullscreen) return;
      this._scrollFrame = requestAnimationFrame(() => {
        this._scrollFrame = null;
        if (!this._alive || this.mode !== 'vertical' || this.fullscreen) return;
        const nodes = [...(this.$refs.vertical?.children || [])];
        let candidate = -1;
        nodes.forEach((node, index) => {
          const rect = node.getBoundingClientRect();
          if (rect.top < window.innerHeight + 450 && rect.bottom > -450) this.ensureEntry(this.cards[index]);
          if (candidate === -1 && rect.bottom > 130 && rect.top < window.innerHeight) candidate = index;
        });
        if (!this._anchor && candidate >= 0 && candidate !== this.position) { this.position = candidate; this.updateHash(); }
      });
    },
    updateHash() {
      if (!this.active) return;
      const hash = entryHash(this.active.entryNumber);
      if (this.$route.hash !== hash) this.$router.replace({ path: this.$route.path, query: this.$route.query, hash });
    },
    restoreHash(hash) {
      if (!this._alive || !this.cards.length) return;
      this.position = retainedEntryIndex(this.cards, this.active?.id, hash); this.loadActive();
      if (this.mode === 'overview') this.mode = this.lastReadingMode;
      this.$nextTick(() => { this.observeEntries(); this.scrollToActive(); });
    },
    setMode(mode, persist = true) {
      if (this.mode === mode) return;
      this.mode = mode;
      if (mode !== 'overview') {
        this.lastReadingMode = mode;
        if (persist) {
          safeLocalStorage.setItem('albumsViewMode', mode);
          window.dispatchEvent(new CustomEvent('user-settings-updated', { detail: { albumsViewMode: mode } }));
        }
      }
      this.$nextTick(() => { this.observeEntries(); this.loadActive(); this.scrollToActive(); });
    },
    onSettings(event) { if (event.detail?.albumsViewMode && readingMode(event.detail.albumsViewMode) !== this.lastReadingMode) { this.lastReadingMode = readingMode(event.detail.albumsViewMode); if (this.mode !== 'overview') this.setMode(this.lastReadingMode, false); } },
    openEntry(card) { this.position = this.cards.findIndex(item => item.id === card.id); this.mode = this.lastReadingMode; this.loadActive(); this.updateHash(); this.$nextTick(() => { this.observeEntries(); this.scrollToActive(true); }); },
    jump(index) { if (!this.cards[index]) return; this.position = index; if (this.mode === 'overview') this.mode = this.lastReadingMode; this.loadActive(); this.updateHash(); this.$nextTick(() => { this.observeEntries(); this.scrollToActive(true); }); },
    onSlide(event) { const index = Number.isInteger(event) ? event : event?.currentSlide?.index; if (!this.cards[index]) return; this.position = index; this.loadActive(); this.updateHash(); },
    scrollToActive(focus = false) {
      if (this.fullscreen || !this.active) return;
      const node = this.mode === 'vertical' ? this.$refs.vertical?.querySelector(`#entry-${this.active.entryNumber}`) : this.mode === 'overview' ? this.$refs.overview : this.$refs.horizontal;
      if (!node) return;
      this.releaseAnchor();
      node.scrollIntoView({ block: 'start', behavior: 'instant' });
      if (this.mode === 'vertical' && this.position > 0) this.anchorEntry(node);
      if (focus) (node.querySelector('h2') || node.querySelector('a,button'))?.focus({ preventScroll: true });
    },
    // Earlier entries can grow when their images and narration arrive.
    // Keep a requested entry in place until the reader takes over scrolling.
    anchorEntry(node) {
      const controller = new AbortController();
      const observer = new ResizeObserver(() => {
        if (this._anchor?.node === node && node.isConnected) {
          node.scrollIntoView({ block: 'start', behavior: 'instant' });
        }
      });
      this._anchor = { node, controller, observer };
      for (const prior of this.$refs.vertical.children) {
        if (prior === node) break;
        observer.observe(prior);
      }
      for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
        window.addEventListener(type, this.releaseAnchor, { signal: controller.signal, capture: true, passive: true });
      }
    },
    releaseAnchor() {
      this._anchor?.controller.abort();
      this._anchor?.observer.disconnect();
      this._anchor = null;
    },
    async openFullscreen(card) {
      this._fullscreenReturn = document.activeElement;
      if (card) { this.position = this.cards.findIndex(item => item.id === card.id); this.updateHash(); }
      this.loadActive(); await this.$nextTick();
      await this.$refs.fullscreenViewer?.toggleFullscreen();
    },
    onFullscreenChange(value) {
      const wasFullscreen = this.fullscreen; this.fullscreen = value;
      if (value) { this.loadActive(); this.$nextTick(() => this.$refs.fullscreenViewer?.$el.querySelector('button')?.focus()); }
      else if (wasFullscreen) this.$nextTick(() => requestAnimationFrame(() => { if (!this._alive) return; this.scrollToActive(); const target = this._fullscreenReturn?.isConnected ? this._fullscreenReturn : this.$refs.fullscreenButton; target?.focus({ preventScroll: true }); }));
    },
    setNarrationLayout(layout) { this.narrationLayout = layout; safeLocalStorage.setItem('albumsCinematicNarrationLayout', layout); },
    onViewerKeydown(event) {
      if (!this.fullscreen || event.defaultPrevented) return;
      if (event.key === 'Escape' && this.$refs.fullscreenViewer?.pseudoFullscreen) { event.preventDefault(); this.$refs.fullscreenViewer.toggleFullscreen(); return; }
      if (event.key === 'Tab') {
        const nodes = [...this.$refs.fullscreenViewer.$el.querySelectorAll('button,a[href],select,[tabindex="0"]')].filter(node => node.getClientRects().length);
        const first = nodes[0], last = nodes.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
        return;
      }
      if (event.target.closest('input,textarea,select,[contenteditable="true"]')) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); this.onSlide((this.position + (event.key === 'ArrowLeft' ? -1 : 1) + this.cards.length) % this.cards.length); }
    },
  },
};
</script>
<style scoped>
.collection-reader { margin-block-start:1.25rem; }
.collection-reader > p { margin:0; color:var(--soft); }
.collection-tools {
  display:flex;
  align-items:center;
  flex-wrap:wrap;
  gap:.65rem 1rem;
  margin-block-end:1rem;
}
.collection-tools .scene-jump {
  flex-direction:row;
  align-items:center;
  flex:1 1 18rem;
  max-inline-size:25rem;
  min-inline-size:0;
}
.collection-tools :deep(.jump-controls) { min-inline-size:0; flex:1; }
.collection-tools :deep(.scene-jump.compact .jump-controls select) {
  max-inline-size:none;
  min-inline-size:0;
  inline-size:100%;
  min-block-size:44px;
  border-color:var(--edge);
  border-radius:.65rem;
  font:inherit;
  font-size:.92rem;
  text-overflow:ellipsis;
}
.collection-tools :deep(.scene-jump.compact .jump-controls select:hover) { border-color:var(--field-label-color); }
.collection-tools :deep(.scene-jump.compact .jump-label), .collection-count {
  font-size:.88rem;
  color:var(--soft);
  white-space:nowrap;
  font-weight:400;
  text-transform:none;
  letter-spacing:normal;
}
.collection-count { margin-inline-start:auto; font-variant-numeric:tabular-nums; }
.collection-tools .collection-segments button, .collection-fullscreen { gap:.45rem; }
.collection-tools .collection-segments svg { stroke-width:2.2; }
.collection-fullscreen svg { inline-size:1.08rem; block-size:1.08rem; fill:none; stroke:currentColor; stroke-width:1.9; stroke-linecap:round; stroke-linejoin:round; }
.collection-overview { display:grid; grid-template-columns:repeat(auto-fill,minmax(min(100%,16rem),1fr)); gap:1rem; scroll-margin-block-start:6rem; }
.collection-overview-card { display:block; position:relative; overflow:hidden; border:var(--line); border-radius:.95rem; background:var(--panel-bg-color); color:var(--panel-text-color); text-decoration:none; }
.collection-overview-card:hover { border-color:var(--field-label-color); }
.collection-overview-card img { display:block; inline-size:100%; aspect-ratio:16/9; object-fit:cover; }
.collection-map-cover { display:grid; place-items:center; inline-size:100%; aspect-ratio:16/9; background:var(--panel-bg-soft-color); color:var(--field-label-color); }
.collection-overview-text { display:grid; gap:.5rem; padding:1rem; overflow-wrap:anywhere; }
.entry-index {
  position:absolute; inset: .65rem auto auto .65rem; display:grid; place-items:center;
  min-width:2rem; padding:.25rem; color:#1a1924; background:#ffd98a;
  font-size:.97rem; font-weight:800; font-variant-numeric:tabular-nums;
  clip-path:polygon(20% 0,80% 0,100% 20%,100% 80%,80% 100%,20% 100%,0 80%,0 20%);
}
.collection-overview-card:not(:has(img, .collection-map-cover)) .collection-overview-text { padding-inline-start:3.6rem; }
.collection-entry-kicker { font-size:.8rem; color:var(--field-label-color); font-weight:700; letter-spacing:.045em; text-transform:uppercase; }
.collection-overview-text strong { font-size:1.24rem; line-height:1.18; color:var(--panel-text-color); }
.collection-vertical-entry { scroll-margin-block-start:6rem; min-block-size:24rem; border-block-end:1px solid var(--panel-border-color); margin-block-end:2rem; }
.collection-horizontal { scroll-margin-block-start:6rem; }
.collection-reader :is(a,button,select):focus-visible { outline:2px solid var(--field-label-color); outline-offset:3px; }
@media(max-width:64rem) {
  .collection-tools .scene-jump { flex:1 1 16rem; max-inline-size:none; }
  .collection-tools :deep(.jump-label) { position:absolute; inline-size:1px; block-size:1px; overflow:hidden; clip-path:inset(50%); }
}
@media(max-width:56rem) {
  .collection-tools { display:grid; grid-template-columns:auto minmax(0,1fr) auto; }
  .collection-tools .collection-segments, .collection-tools .scene-jump { grid-column:span 2; }
  .collection-segments button { flex:1; }
  .collection-count { margin-inline-start:0; }
}
@media(max-width:36rem) {
  .collection-tools .collection-segments svg { display:none; }
  .collection-tools { gap:.55rem; }
  .collection-tools .collection-fullscreen { inline-size:2.75rem; block-size:2.75rem; padding:0; }
  .collection-fullscreen span { display:none; }
  .collection-tools .collection-segments button { padding-inline:.25rem; font-size:.88rem; }
  .collection-tools .collection-segments button:last-child { flex-grow:1.35; }
}
@media(max-width:360px) {
  .collection-tools .collection-segments button { font-size:.81rem; padding-inline:.12rem; }
}
</style>
