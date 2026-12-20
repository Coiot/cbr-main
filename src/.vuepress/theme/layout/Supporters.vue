<template>
  <div class="supporter-page directory">
    <header class="directory-heading">
      <div>
        <h1>Meet the <span>supporters</span></h1>
        <p>Meet the people who keep the cylinder spinning and explore their favourite scenes and civilizations.</p>
      </div>
      <div class="supporter-actions">
        <router-link class="supporter-button supporter-primary" to="/support/">Join the supporters <ReaderIcon name="next" /></router-link>
        <router-link v-if="user" class="supporter-button" to="/supporters/profile/">{{ allowed ? 'Create or edit your showcase' : 'My showcase' }}</router-link>
      </div>
    </header>
    <p v-if="loading" class="directory-notice waiting" role="status">Loading supporters…</p>
    <div v-if="error" class="supporter-panel directory-notice failure" role="status"><p>{{ error }}</p><button @click="load()">Try again</button></div>
    <template v-else>
      <div v-if="entries.length" class="supporter-grid">
        <article v-for="(entry,index) in entries" :key="`${entry.showcase_id || entry.display_name}-${index}`" class="supporter-panel">
          <div class="supporter-card-header">
            <span class="directory-crest" :style="emblem(entry.favorite_civ)" aria-hidden="true">
              <ReaderIcon v-if="!slotFor(entry.favorite_civ)" name="star" :size="21" />
            </span>
            <div>
              <h2>
                <router-link v-if="entry.showcase_id" :to="showcaseLink(entry.showcase_id)">{{ entry.display_name }}</router-link>
                <template v-else>{{ entry.display_name }}</template>
              </h2>
              <span v-if="entry.flair" class="directory-flair">{{ entry.flair }}</span>
            </div>
          </div>
          <p v-if="entry.favorite_civ" class="civ">Rooting for <strong>{{ entry.favorite_civ }}</strong></p>
          <p v-if="entry.introduction" class="introduction">{{ entry.introduction }}</p>
          <router-link class="showcase" v-if="entry.showcase_id" :to="showcaseLink(entry.showcase_id)">
            Explore showcase →
          </router-link>
        </article>
      </div>
      <p v-else-if="!loading" class="directory-notice no-credits">Public supporter credits will appear here. Thank you to everyone helping keep CBR going.</p>
      <p v-if="anonymousCount" class="supporter-anonymous-thanks">With thanks to {{ anonymousCount === 1 ? 'an anonymous supporter' : `${anonymousCount} anonymous supporters` }} as well.</p>
      <section v-if="showrunners.length" class="showcase-section" aria-labelledby="showrunners-title">
        <h2 id="showrunners-title">Behind the show</h2>
        <div class="supporter-grid showrunner-list">
          <ShowrunnerPreview v-for="entry in showrunners" :key="entry.id || entry.display_name" :profile="entry" :client="client" />
        </div>
      </section>
    </template>
    <!-- <p class="supporter-muted">This list reflects current supporter access. Episode credits preserve the supporters acknowledged when each release was prepared. Publishing a personal showcase is optional.</p> -->
  </div>
</template>
<script>
import ReaderIcon from '../components/albums/ReaderIcon.vue';
import emblems from '@temp/quickJumpEmblems.js';
import { historyPath } from '../../data/historyLinks.mjs';
import { activeEditionId } from '../../../shared/seasons.mjs';
import { rosterEmblem } from '../components/voting/rosterEmblem.js';
import { getSupabaseClient } from '../supabaseClient';
import { subscribeAccountAuth } from '../account/accountSync.js';
import { listFullDirectory, listShowrunners, loadShowcaseAccess } from '../components/supporters/showcaseApi.mjs';
import { civStyle, showcaseLink } from '../components/supporters/showcaseModel.mjs';
import ShowrunnerPreview from '../components/supporters/ShowrunnerPreview.vue';
import '../components/supporters/supporterPages.css';
export default {
  components: { ReaderIcon, ShowrunnerPreview },
  data: () => ({ client: null, user: null, allowed: false, entries: [], showrunners: [], anonymousCount: 0, loading: false, error: '' }),
  mounted() {
    this._alive = true; this.client = getSupabaseClient(); this.load();
    if (this.client) this._auth = subscribeAccountAuth(this.client, async session => { const user = session?.user || null; this.user = user; this.allowed = false; if (user) { try { const result = await loadShowcaseAccess(this.client); if (this._alive && user.id === this.user?.id) this.allowed = result.allowed === true; } catch { /* The editor offers an access retry. */ } } });
  },
  beforeUnmount() { this._alive = false; this._request++; this._auth?.unsubscribe(); },
  methods: {
    showcaseLink,
    slotFor(civ) { return civ && emblems[historyPath(activeEditionId, civ.trim())]; },
    emblem(civ) {
      const slot = this.slotFor(civ);
      return slot ? rosterEmblem(...slot) : civ ? civStyle(civ) : null;
    },
    async load() {
      const request = this._request = (this._request || 0) + 1; this.loading = true; this.error = '';
      this.entries = []; this.showrunners = []; this.anonymousCount = 0;
      try { const [result, showrunners] = await Promise.all([listFullDirectory(this.client), listShowrunners(this.client)]); if (!this._alive || request !== this._request) return; this.entries = result.entries; this.showrunners = showrunners; this.anonymousCount = result.anonymous_count; }
      catch(error) { if (this._alive && request === this._request) this.error = error.message; }
      finally { if (this._alive && request === this._request) this.loading = false; }
    },
  },
};
</script>

<style scoped>
.directory {
  --edge: color-mix(in srgb, var(--field-label-color) 32%, var(--panel-border-color));
  padding-top: clamp(1rem, 3.3vw, 2.5rem);
  hyphens: none;
}
.directory-heading { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
.directory h1 { margin: 0 0 .55rem; line-height: 1.06; letter-spacing: -.026em; }
.directory h1 span { color: var(--field-label-color); }
.directory-heading p { margin: 0; color: var(--color-text-muted); max-width: 57ch; text-wrap: pretty; }
.directory .supporter-actions { margin: 0; }
.directory :is(.supporter-button,button) { border-radius: .62rem; gap: .65rem; }
.directory .supporter-grid { gap: .92rem; }
.directory .supporter-panel {
  border: 1px solid var(--edge);
  border-radius: .95rem;
}
.directory .supporter-panel[role="status"] { margin-top: 1rem; }
.directory article.supporter-panel { padding: 1.2rem; display: flex; flex-direction: column; gap: .75rem; }
.directory .supporter-card-header { gap: .87rem; }
.directory-crest {
  flex: none;
  width: 3rem;
  aspect-ratio: 1;
  display: grid;
  place-items: center;
  border-radius: 50%;
  border: 1px solid #bc9759;
  background-color: var(--panel-bg-soft-color);
  color: var(--field-label-color);
}
.directory-crest svg { fill: #ffe4a2; stroke: #322615; }
.directory .supporter-card-header h2 { font-size: 1.35rem; line-height: 1.15; margin: 0; color: var(--panel-text-color); }
.directory h2 a { color: inherit; font-weight: 800; }
.directory h2 a:hover { color: var(--field-label-color); }
.directory article p { text-wrap: pretty; margin: 0; line-height: 1.4; font-size: .97rem; }
.directory article .civ { font-size: .91rem; color: var(--color-text-muted); }
.civ strong { color: var(--field-label-color); }
.directory .showcase {
  width: fit-content;
  display: flex;
  align-items: center;
  gap: .55rem;
  color: var(--field-label-color);
  font-weight: 700;
  font-size: .94rem;
  margin-top: auto;
  min-height: 2.35rem;
}
.directory .showcase:hover { text-decoration: underline; text-underline-offset: .18rem; }
.showcase svg, .supporter-actions svg { stroke-width: 2.35; }
.directory .supporter-anonymous-thanks { color: var(--color-text-muted); font-size: 1rem; text-align: center; }
@media (max-width: 800px) {
  .directory-heading { align-items: start; flex-direction: column; }
  .directory h1 { font-size: clamp(1.8rem, 8.1vw, 2.65rem); }
  .directory .supporter-grid { margin-block: 1.1rem; }
  .directory article.supporter-panel { padding: 1rem; gap: .64rem; }
}

.directory-flair {
  font-size:.85rem; display:inline-flex; align-items:center; gap:.4rem; margin-top:.36rem; font-weight:600;
  color:var(--field-label-color); line-height:1.25; text-wrap:pretty; overflow-wrap:anywhere;
}
.directory-flair::before {
  content:""; width:1rem; aspect-ratio:1; flex-shrink:0; background:currentColor;
  clip-path:polygon(50% 0,60% 29%,86% 14%,71% 40%,100% 50%,71% 60%,86% 86%,60% 71%,50% 100%,40% 71%,14% 86%,29% 60%,0 50%,29% 40%,14% 14%,40% 29%);
}
.directory > .directory-notice {
  --tone:#6796af;
  display:flex; align-items:center; gap:1rem; border-radius:.87rem; margin-top:1.25rem;
  padding:1.15rem 1.3rem; color:var(--panel-text-color); box-sizing:border-box;
  border:1px solid color-mix(in srgb,var(--tone) 62%,var(--panel-border-color));
  background:linear-gradient(106deg,color-mix(in srgb,var(--tone) 17%,var(--panel-bg-color)),var(--panel-bg-color) 82%);
  line-height:1.5; text-wrap:pretty; font-weight:500;
}
.directory-notice::before {
  content:""; display:block; flex-shrink:0; width:1.9rem; height:1.9rem; background:color-mix(in srgb,var(--tone) 65%,var(--panel-text-color));
  mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32' width='32' height='32'%3E%3Cpath fill='none' stroke='black' stroke-width='2.2' d='M16 2 29 16 16 30 3 16ZM16 10v12M10 16h12'/%3E%3C/svg%3E") center/contain no-repeat;
}
.directory .directory-notice.waiting::before {
  mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32' width='32' height='32'%3E%3Cpath d='m16 1 4 9-4 4-4-4zM31 16l-9 4-4-4 4-4zM16 31l-4-9 4-4 4 4zM1 16l9-4 4 4-4 4z'/%3E%3C/svg%3E") center/contain no-repeat;
}
@media(prefers-reduced-motion:no-preference){ .directory-notice.waiting::before { animation:turn-rose 3s linear infinite; } }
@keyframes turn-rose { to {transform:rotate(1turn)} }
.directory .directory-notice.failure { --tone:#cc7258; display:grid; grid-template-columns:auto 1fr auto; }
.directory .directory-notice.failure::before { mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32' width='32' height='32'%3E%3Cpath d='M16 2 30 16 16 30 2 16Zm0 7v9m0 2v3' fill='none' stroke='black' stroke-width='2.5'/%3E%3C/svg%3E") center/contain no-repeat; }
.directory .directory-notice.failure p { margin:0; }
.directory .directory-notice.failure button { min-height:44px; padding-inline:1rem; color:var(--field-label-color); border:1px solid var(--edge); background:var(--panel-bg-elevated-color); }
.directory .directory-notice.failure button:hover {border-color:var(--field-label-color)}
.directory .directory-notice.no-credits { --tone:#b79758; }
@media(max-width:600px){
  .directory > .directory-notice { padding:1rem; gap:.8rem; }
  .directory .directory-notice.failure {grid-template-columns:auto 1fr}
  .directory .directory-notice.failure button {grid-column:1/-1}
}
</style>
