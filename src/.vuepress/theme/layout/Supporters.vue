<template>
  <div class="supporter-page">
    <IllustratedIntro style="--drawing-width: 20%">
      <template #title>
        <h1>Meet the supporters</h1>
      </template>
      <template #drawing>
        <img src="../assets/navigator.png" width="599" height="562" alt="" />
      </template>
      <p>Meet the people who keep the cylinder spinning and explore their favourite scenes and civilizations.</p>
      <div class="supporter-actions"><router-link class="supporter-button supporter-primary" to="/support/">Join the supporters</router-link><router-link v-if="user" class="supporter-button" to="/supporters/profile/">{{ allowed ? 'Create or edit your showcase' : 'My showcase' }}</router-link></div>
    </IllustratedIntro>
    <p v-if="loading" role="status">Loading supporters…</p>
    <div v-if="error" class="supporter-panel" role="status"><p>{{ error }}</p><button @click="load()">Try again</button></div>
    <template v-else>
      <div v-if="entries.length" class="supporter-grid">
        <article v-for="(entry,index) in entries" :key="`${entry.showcase_id || entry.display_name}-${index}`" class="supporter-panel">
          <div class="supporter-card-header"><span class="supporter-dot" :style="civStyle(entry.favorite_civ)" aria-hidden="true"></span><h2><router-link v-if="entry.showcase_id" :to="showcaseLink(entry.showcase_id)">{{ entry.display_name }}</router-link><template v-else>{{ entry.display_name }}</template></h2></div>
          <p v-if="entry.flair" class="supporter-flair">{{ entry.flair }}</p><p v-if="entry.favorite_civ" class="supporter-muted">Rooting for {{ entry.favorite_civ }}</p><p v-if="entry.introduction">{{ entry.introduction }}</p><router-link v-if="entry.showcase_id" :to="showcaseLink(entry.showcase_id)">Explore showcase →</router-link>
        </article>
      </div>
      <p v-else-if="!loading">Public supporter credits will appear here. Thank you to everyone helping keep CBR going.</p>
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
import IllustratedIntro from '../components/IllustratedIntro.vue';
import { getSupabaseClient } from '../supabaseClient';
import { subscribeAccountAuth } from '../account/accountSync.js';
import { listFullDirectory, listShowrunners, loadShowcaseAccess } from '../components/supporters/showcaseApi.mjs';
import { civStyle, showcaseLink } from '../components/supporters/showcaseModel.mjs';
import ShowrunnerPreview from '../components/supporters/ShowrunnerPreview.vue';
import '../components/supporters/supporterPages.css';
export default {
  components: { IllustratedIntro, ShowrunnerPreview },
  data: () => ({ client: null, user: null, allowed: false, entries: [], showrunners: [], anonymousCount: 0, loading: false, error: '' }),
  mounted() {
    this._alive = true; this.client = getSupabaseClient(); this.load();
    if (this.client) this._auth = subscribeAccountAuth(this.client, async session => { const user = session?.user || null; this.user = user; this.allowed = false; if (user) { try { const result = await loadShowcaseAccess(this.client); if (this._alive && user.id === this.user?.id) this.allowed = result.allowed === true; } catch { /* The editor offers an access retry. */ } } });
  },
  beforeUnmount() { this._alive = false; this._request++; this._auth?.unsubscribe(); },
  methods: {
    civStyle, showcaseLink,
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
