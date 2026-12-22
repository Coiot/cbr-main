<template>
  <div class="supporter-page profile-page">
    <AlbumsNav compact label="Showcase navigation" :archive="{ to: '/supporters/', label: 'Meet the supporters' }" />
    <p v-if="loading" role="status">Loading showcase…</p>
    <div v-if="error" class="supporter-panel" role="status"><p>{{ error }}</p><button @click="load">Try again</button></div>
    <template v-else-if="publicId">
      <template v-if="profile"><SupporterShowcaseContent :profile="profile" :episodes="episodes" :client="client" :user="user" /><div class="supporter-actions"><router-link class="supporter-button supporter-primary" to="/support/">Make your mark. Support CBR <ReaderIcon name="next" /></router-link></div></template>
      <div v-else-if="!loading" class="supporter-panel"><h1>Showcase unavailable</h1><p>This showcase may be private or have been removed. You can still meet the current supporters.</p></div>
    </template>
    <div v-else-if="!loading" class="curator">
      <header v-if="user" class="edit-row edit-title">
        <h1>My showcase</h1>
        <span v-if="user && (allowed || own)" class="edit-count">{{ own?.published ? 'Published' : 'Private draft' }}</span>
      </header>
      <section v-if="!user" class="profile-signin" aria-labelledby="showcase-title">
        <div class="showcase-welcome">
          <img src="../assets/navigator.png" width="599" height="562" alt="" />
          <h1 id="showcase-title">Build your supporter <span>profile</span></h1>
          <p>Choose your favourite civilizations and share memorable scenes. Sign in with your Ko-fi payment email to get started.</p>
          <router-link to="/support/">See supporter perks <ReaderIcon name="next" /></router-link>
        </div>
        <div class="showcase-access">
          <h2>Sign in to get started</h2>
          <p>Enter your Ko-fi payment email to access your supporter perks.</p>
          <EmailSignInForm :scene-number="0" />
        </div>
      </section>
      <template v-else>
        <div v-if="accessError" class="edit-panel" role="alert">
          <p>We couldn’t check your supporter access. Your existing showcase is safe.</p>
          <button @click="refreshAccess">Check access again</button>
        </div>
        <p v-else-if="!allowed">{{ expired ? 'Your supporter access has ended. You can still hide or delete your showcase.' : 'Creating a showcase is a supporter perk.' }} <router-link to="/support/">See supporter perks</router-link></p>
        <template v-if="previewing">
          <div class="edit-row edit-panel">
            <strong>Private preview · {{ own?.published ? 'Save changes to update your public profile.' : 'Only you can see this draft.' }}</strong>
            <button ref="back" type="button" @click="togglePreview">Back to editing</button>
          </div>
          <SupporterShowcaseContent :profile="previewProfile" :episodes="episodes" :client="client" :user="user" preview />
        </template>
        <form v-else class="edit-layout" @submit.prevent="save(false)">
          <div class="edit-main" v-if="allowed || own">
            <section class="edit-panel">
              <div class="edit-row">
                <div class="supporter-card-header">
                  <FavoriteCivIcon :civ="identity.favorite_civ"><ReaderIcon name="profile" :size="32" /></FavoriteCivIcon>
                  <h2>{{ identity.display_name }}</h2>
                  <span v-if="identity.flair" class="supporter-flair">{{ identity.flair }}</span>
                </div>
                <button type="button" @click="openAccount"><ReaderIcon name="settings" /> Account preferences</button>
              </div>
              <label class="edit-field">
                <span class="edit-row">Introduction <small>{{ draft.introduction.length }} / 400</small></span>
                <textarea v-model="draft.introduction" :disabled="!allowed || saving" rows="3" maxlength="400"
                  placeholder="Share a favourite CBR memory or a beautifully doomed prediction…"></textarea>
              </label>
            </section>
            <fieldset class="edit-panel" :disabled="!allowed || saving">
              <legend class="edit-heading">Rooting for <span class="edit-count">{{ competitorCount }} / {{ maxCompetitors }}</span></legend>
              <p class="edit-help">{{ identity.favorite_civ ? 'Your account favourite appears first.' : 'Set your favourite in account preferences.' }} Choose up to {{ maxAdditionalCompetitors }} more.</p>
              <ul v-if="competitorCount" class="showcase-competitor-choices" aria-label="Favourite competitors">
                <li v-if="identity.favorite_civ"><FavoriteCivIcon :civ="identity.favorite_civ" />{{ identity.favorite_civ }} <ReaderIcon name="star" filled :size="15" /></li>
                <li v-for="(civ,index) in draft.competitors" :key="civ">
                  <FavoriteCivIcon :civ="civ" />{{ civ }}
                  <button type="button" :aria-label="'Remove ' + civ" @click="draft.competitors.splice(index,1)"><ReaderIcon name="close" /></button>
                </li>
              </ul>
              <label v-if="draft.competitors.length < maxAdditionalCompetitors" class="showcase-add-competitor">Add a competitor
                <FavoriteCivSelect v-model="competitorToAdd" :options="availableCivs" placeholder="Choose a competitor…" @change="addCompetitor" />
              </label>
            </fieldset>
            <SceneSelection :key="editorVersion" v-model="draft.scenes" :limit="6" :disabled="!allowed || saving" :episodes="episodes"
              :favourites="favourites" :loading="favouritesLoading" :failed="favouritesError || metadataError"
              @load="loadFavourites" />
            <ShowcaseRecapEditor :key="user.id" :client="client" :user-id="user.id" :identity="identity"
              :published="own?.published" :disabled="saving" :editable="allowed" :favourites="favourites"
              :favourites-loading="favouritesLoading" :favourites-error="favouritesError || metadataError"
              @account="openAccount" @load-favourites="loadFavourites" @pinned="adoptRecapShowcase" />
            <details class="edit-panel">
              <summary>Shared map pins <span class="edit-count">{{ draft.map_pins.length }} / 100</span></summary>
              <p class="edit-help">Choose which pins to copy from this browser. Unselected pins stay private.</p>
              <div v-if="availablePins.length" class="showcase-picker">
                <label v-for="pin in availablePins" :key="showcasePinKey(pin)">
                  <input type="checkbox" :checked="pinSelected(pin)" :disabled="!allowed || saving || (!pinSelected(pin) && draft.map_pins.length >= 100)" @change="togglePin(pin)" />
                  <span>{{ pin.name }} · Tile {{ pin.tile_key }}</span>
                </label>
              </div>
              <p v-else>Save named pins on the map to add them here.</p>
              <button type="button" @click="readLocalPins"><ReaderIcon name="retry" /> Refresh pins</button>
            </details>
            <section class="edit-panel">
              <h2>Public contributions</h2>
              <p class="edit-help">Your published showcase includes your public collections, map notes and episode comments. Private and hidden contributions stay private.</p>
              <p v-if="mapViewsError" role="status">Your map preview couldn’t load. <button type="button" @click="loadOwnPublicViews()">Try again</button></p>
              <div class="edit-links">
                <router-link to="/spotlight/?view=collections&library=mine">My collections <SpoilerBadge placement="text" /></router-link>
                <router-link to="/community-tile-map/">Map contributions <SpoilerBadge placement="text" /></router-link>
              </div>
            </section>
          </div>
          <aside class="edit-side" aria-label="Showcase settings">
            <section v-if="allowed || own" class="edit-panel edit-save">
              <h2>{{ own?.published ? 'Published showcase' : 'Private draft' }}</h2>
              <p class="edit-help">{{ own?.published ? 'Saving updates your public profile.' : 'Only you can see your draft. Publishing shares your profile, highlights, chosen pins and public contributions.' }}</p>
              <p class="edit-help">Your email, donation amount and reading progress stay private.</p>
              <template v-if="allowed">
                <button type="button" ref="preview" @click="togglePreview" :disabled="saving"><ReaderIcon name="eye" /> Preview showcase</button>
                <button type="submit" :class="{ 'supporter-primary': own?.published }" :disabled="saving">
                  {{ saving ? 'Saving…' : own?.published ? 'Save changes' : 'Save private draft' }}
                </button>
                <button v-if="!own?.published" type="button" class="supporter-primary" :disabled="saving" @click="save(true)">Publish showcase</button>
              </template>
              <router-link v-if="own?.published" :to="showcaseLink(own.id)">View published showcase</router-link>
              <p v-if="dirty" class="edit-help">Unsaved changes</p>
            </section>
            <p v-if="message" class="edit-status" role="status">{{ message }}</p>
            <section class="edit-panel edit-save">
              <h2>Supporter directory</h2>
              <p class="edit-help">{{ directoryHidden ? 'Your name is hidden from the directory and future episode credits.' : 'Your name can appear in the directory and future episode credits, even without a published showcase.' }} Past credits stay unchanged.</p>
              <button type="button" :disabled="saving" @click="toggleDirectory">{{ directoryHidden ? 'Show my directory entry' : 'Hide my directory entry' }}</button>
            </section>
            <details v-if="own" class="edit-panel">
              <summary>Manage showcase</summary>
              <div class="edit-save">
                <button type="button" v-if="own.published" :disabled="saving" @click="unpublish">Unpublish showcase</button>
                <template v-if="confirmDelete">
                  <p>Delete your showcase and its selections permanently? Your account and favourites will stay.</p>
                  <button type="button" :disabled="saving" @click="confirmDelete = false">Keep showcase</button>
                  <button type="button" class="danger" :disabled="saving" @click="remove">Delete permanently</button>
                </template>
                <button v-else type="button" class="danger" :disabled="saving" @click="confirmDelete = true">Delete showcase…</button>
              </div>
            </details>
          </aside>
        </form>
      </template>
    </div>
    <p v-if="metadataError" role="status">Scene previews could not be loaded. <button @click="loadEpisodes">Retry scene previews</button></p>
  </div>
</template>
<script>
import { getSupabaseClient } from '../supabaseClient';
import { getAccountSync, subscribeAccountAuth } from '../account/accountSync.js';
import { favoriteCivilizations } from '../../data/editions';
import { loadCollectionEpisodes } from '../components/collections/collectionModel.mjs';
import { buildFavourites } from '../components/spotlight/spotlightModel.mjs';
import { fetchReactionRows } from '../components/spotlight/spotlightData.mjs';
import { listSavedViews } from '../components/community/map/savedViewsApi.mjs';
import { getShowcase, loadOwnShowcase, saveShowcase, unpublishShowcase, deleteShowcase, setDirectoryHidden, loadShowcaseAccess } from '../components/supporters/showcaseApi.mjs';
import { showcaseLink, additionalCompetitors, MAX_SHOWCASE_COMPETITORS, MAX_ADDITIONAL_COMPETITORS, localShowcasePins, showcasePinKey } from '../components/supporters/showcaseModel.mjs';
import SupporterShowcaseContent from '../components/supporters/SupporterShowcaseContent.vue';
import ShowcaseRecapEditor from '../components/supporters/ShowcaseRecapEditor.vue';
import editorGuard from '../components/supporters/editorGuard.js';
import ReaderIcon from '../components/albums/ReaderIcon.vue';
import SceneSelection from '../components/supporters/SceneSelection.vue';
import AlbumsNav from '../components/albums/AlbumsNav.vue';
import FavoriteCivIcon from '../components/account/FavoriteCivIcon.vue';
import FavoriteCivSelect from '../components/account/FavoriteCivSelect.vue';
import EmailSignInForm from '../components/account/EmailSignInForm.vue';
import officialMapConfig from '../../../shared/officialMapConfig.json' with { type: 'json' };
import publicConfig from '../../../shared/publicConfig.json' with { type: 'json' };
import '../components/supporters/supporterPages.css';
const blank = () => ({ introduction: '', competitors: [], scenes: [], map_views: [], map_pins: [], published: false });
export default {
  mixins: [editorGuard],
  components: { ReaderIcon, SceneSelection, FavoriteCivIcon, FavoriteCivSelect, SupporterShowcaseContent, ShowcaseRecapEditor, EmailSignInForm, AlbumsNav },
  data: () => ({ client: null, user: null, loading: true, error: '', message: '', profile: null, own: null,
    episodes: [], editorVersion: 0, metadataError: false, allowed: false, isShowrunner: false, expired: false, accessError: false, saving: false, directoryHidden: false,
    maxCompetitors: MAX_SHOWCASE_COMPETITORS, maxAdditionalCompetitors: MAX_ADDITIONAL_COMPETITORS, competitorToAdd: '',
    identity: { display_name: 'CBR supporter', flair: '', favorite_civ: '' }, draft: blank(), favourites: [], favouritesError: false, favouritesLoading: false,
    mapViews: null, mapViewsError: false, localPins: [], previewing: false, confirmDelete: false }),
  computed: {
    availablePins() { return [...new Map([...this.draft.map_pins,...this.localPins].map(pin=>[showcasePinKey(pin),pin])).values()]; },
    publicId() { return this.$route.query.id ? String(this.$route.query.id) : ''; },
    civOptions() { return favoriteCivilizations(this.identity.favorite_civ, ...this.draft.competitors); },
    availableCivs() { return this.civOptions.filter(civ=>civ!==this.identity.favorite_civ && !this.draft.competitors.includes(civ)); },
    competitorCount() { return this.draft.competitors.length + (this.identity.favorite_civ ? 1 : 0); },
    dirty() {
      if (!this.user || this.loading || this.publicId || this.error) return false;
      const saved = this.own || blank();
      return this.draft.introduction !== saved.introduction ||
        JSON.stringify(this.draft.competitors) !== JSON.stringify(additionalCompetitors(this.identity.favorite_civ, saved.competitors)) ||
        JSON.stringify(this.draft.scenes) !== JSON.stringify(saved.scenes) ||
        JSON.stringify(this.draft.map_pins) !== JSON.stringify(saved.map_pins);
    },
    previewProfile() { return { ...this.identity, id: this.own?.id || '', active: this.allowed && !this.isShowrunner, is_showrunner: this.isShowrunner, introduction: this.draft.introduction, competitors: this.draft.competitors.filter(Boolean), scenes: this.draft.scenes, map_views: this.mapViews || [], map_pins: this.draft.map_pins }; },
  },
  watch: { '$route.query.id'() { this.load(); }, draft: { deep: true, handler() { if (this.dirty && !this.saving) this.message = ''; } } },
  mounted() {
    this._alive=true; this.client=getSupabaseClient();
    this._identityUpdate=event=>{ if(event.detail?.userId===this.user?.id) { if(event.detail.profile?.supporter_status) this.refreshAccess(); this.readIdentity(); } };
    this._visibility=()=>{ if(!document.hidden && this.user && !this.publicId) this.refreshAccess(); };
    window.addEventListener('account-profile-updated',this._identityUpdate); window.addEventListener('user-settings-synced',this._identityUpdate); document.addEventListener('visibilitychange',this._visibility);
    this.readLocalPins(); this.loadEpisodes();
    if(this.client) this._auth=subscribeAccountAuth(this.client,session=>{ const user=session?.user||null; if(this._authReady && this.user?.id===user?.id) return; this._authReady=true; this.user=user; this.load(); });
    else { this.loading=false; this.error='The account connection is unavailable. Please try again.'; }
  },
  beforeUnmount() { this._alive=false; this._request++; this._auth?.unsubscribe(); window.removeEventListener('account-profile-updated',this._identityUpdate); window.removeEventListener('user-settings-synced',this._identityUpdate); document.removeEventListener('visibilitychange',this._visibility); },
  methods: {
    adoptRecapShowcase(showcase) { if (!this.own) this.own = showcase; },
    togglePreview() {
      this.previewing = !this.previewing;
      this.$nextTick(() => (this.previewing ? this.$refs.back : this.$refs.preview)?.focus());
    },
    showcaseLink, showcasePinKey, openAccount() { window.dispatchEvent(new CustomEvent('open-account-menu')); },
    readLocalPins() { try { this.localPins=localShowcasePins(window.localStorage.getItem('cbr.mapPins.v1'),publicConfig.MAP_ID); } catch { this.localPins=[]; } },
    pinSelected(pin) { return this.draft.map_pins.some(row=>showcasePinKey(row)===showcasePinKey(pin)); },
    togglePin(pin) { const index=this.draft.map_pins.findIndex(row=>showcasePinKey(row)===showcasePinKey(pin)); if(index>=0) this.draft.map_pins.splice(index,1); else if(this.draft.map_pins.length<100) this.draft.map_pins.push({...pin}); },
    addCompetitor() {
      if(this.allowed && this.availableCivs.includes(this.competitorToAdd) && this.draft.competitors.length < MAX_ADDITIONAL_COMPETITORS) this.draft.competitors.push(this.competitorToAdd);
      this.competitorToAdd='';
    },
    async loadEpisodes() {
      this.metadataError = false;
      try {
        this._metadata = loadCollectionEpisodes(this.$withBase);
        const albums = await this._metadata;
        // Showcases accept season episodes only, while collections also accept rankings.
        if (this._alive) this.episodes = albums.filter(album => !album.path.startsWith('/albums/pr/'));
      } catch {
        if (this._alive) this.metadataError = true;
      }
    },
    async readIdentity() {
      const user=this.user; if(!user) return;
      const sync=getAccountSync(this.client), [p,s]=await Promise.all([sync.loadProfile(user),sync.loadSettings(user)]);
      if(!this._alive || this.user?.id!==user.id) return;
      if(p.error || s.error) return;
      this.identity={ display_name: p.data?.username && !p.data.username.includes('@') ? p.data.username : 'CBR supporter', flair: s.data?.customFlair || '', favorite_civ: s.data?.favoriteCiv || '' };
      this.draft.competitors=additionalCompetitors(this.identity.favorite_civ,this.draft.competitors);
    },
    async refreshAccess() {
      const user=this.user; if(!user) return;
      try {
        const result=await loadShowcaseAccess(this.client);
        if(!this._alive || this.user?.id!==user.id) return;
        this.accessError=false; this.allowed=result.allowed===true; this.isShowrunner=result.is_showrunner===true;
        this.expired=!this.allowed && result.status==='expired';
      } catch {
        if(this._alive && this.user?.id===user.id) { this.accessError=true; this.allowed=false; this.isShowrunner=false; }
      }
    },
    async load() {
      const request=this._request=(this._request||0)+1, userId=this.user?.id; this.loading=true; this.error=''; this.message=''; this.profile=null; this.own=null; this.allowed=false; this.isShowrunner=false; this.previewing=false; this.confirmDelete=false; this.draft=blank(); this.competitorToAdd=''; this.favourites=[]; this.favouritesError=false; this.favouritesLoading=false; this.mapViews=null; this.mapViewsError=false; this.saving=false; this.accessError=false; this.expired=false; this.identity={display_name:'CBR supporter',flair:'',favorite_civ:''};
      try {
        if(this.publicId) { const profile=await getShowcase(this.client,this.publicId); if(this._alive && request===this._request) this.profile=profile; }
        else if(userId) {
          const [result]=await Promise.all([loadOwnShowcase(this.client,userId),this.refreshAccess(),this.readIdentity()]);
          if(!this._alive || request!==this._request || userId!==this.user?.id) return;
          this.own=result.showcase; this.directoryHidden=result.hidden; this.draft={...blank(),...JSON.parse(JSON.stringify(result.showcase || {}))}; this.draft.competitors=additionalCompetitors(this.identity.favorite_civ,this.draft.competitors);
          await this.loadOwnPublicViews(request);
        }
      } catch(error) { if(this._alive && request===this._request) this.error=error.message; }
      finally { if(this._alive && request===this._request) this.loading=false; }
    },
    async loadFavourites() {
      const request = this._request, userId = this.user?.id;
      if (!userId || this.favouritesLoading || this.favourites.length) return;
      const current = () => this._alive && request === this._request && userId === this.user?.id;
      this.favouritesLoading = true;
      this.favouritesError = false;
      try {
        if (this.metadataError) await this.loadEpisodes();
        await this._metadata;
        if (!current()) return;
        const rows = await fetchReactionRows(this.client, 'all', { userId });
        if (current()) this.favourites = buildFavourites(this.episodes, rows);
      } catch {
        if (current()) this.favouritesError = true;
      } finally {
        if (current()) this.favouritesLoading = false;
      }
    },
    async loadOwnPublicViews(request=this._request) {
      if (officialMapConfig.showSavedViews !== true) return;
      const userId=this.user?.id; if(!userId) return;
      const run=this._mapViewsRun=(this._mapViewsRun||0)+1;
      const isCurrent=()=>this._alive && request===this._request && userId===this.user?.id && run===this._mapViewsRun;
      try {
        const views=[]; let offset=0,rows;
        do {
          rows=await listSavedViews(this.client,{mapId:null,section:'mine',offset});
          if(!isCurrent()) return;
          views.push(...rows.filter(view=>view.visibility==='public' && !view.is_hidden)); offset+=rows.length;
        } while(rows.length===20);
        this.mapViews=views;
        this.mapViewsError=false;
      } catch {
        if(isCurrent()) this.mapViewsError=true;
      }
    },
    async mutate(action) { if(this.saving||!this.user) return; const request=this._request,userId=this.user.id; this.saving=true; this.message=''; try { await action(userId,()=>this._alive&&request===this._request&&userId===this.user?.id); } catch(error) { if(this._alive&&request===this._request) this.message=error.message; } finally { if(this._alive&&request===this._request) this.saving=false; } },
    async save(publish) { if(!this.allowed) return; await this.mutate(async(userId,current)=>{ const draft={...this.draft,map_views:this.mapViews ? this.draft.map_views.filter(id=>this.mapViews.some(v=>v.id===id)) : this.draft.map_views,published:publish||this.own?.published===true}; const row=await saveShowcase(this.client,userId,draft,this.own); if(current()) { this.own=row; this.editorVersion++; this.draft={...this.draft,...JSON.parse(JSON.stringify(row)),competitors:additionalCompetitors(this.identity.favorite_civ,row.competitors)}; this.message=row.published?'Your showcase is published.':'Private draft saved. Publish when you’re ready.'; } }); },
    async toggleDirectory() { await this.mutate(async(userId,current)=>{ const hidden=!this.directoryHidden; await setDirectoryHidden(this.client,userId,hidden); if(current()) { this.directoryHidden=hidden; this.message=hidden?'Your directory entry is hidden. Existing episode credits stay unchanged.':'Your public credit name can appear while your supporter access is active.'; } }); },
    async unpublish() { await this.mutate(async(userId,current)=>{ await unpublishShowcase(this.client,userId,this.own.id); if(current()) { this.own.published=false; this.draft.published=false; this.message='Your showcase is now private. Your directory preference is unchanged.'; } }); },
    async remove() { await this.mutate(async(userId,current)=>{ await deleteShowcase(this.client,userId,this.own.id); if(current()) { this.own=null; this.editorVersion++; this.draft=blank(); this.previewing=false; this.confirmDelete=false; this.message='Your showcase was deleted. Your account and favourites are unchanged.'; } }); },
  },
};
</script>

<style scoped>
.profile-page { --showcase-edge: color-mix(in srgb, var(--field-label-color) 31%, var(--panel-border-color)); padding-top: 1.5rem; hyphens: none; }
.profile-page .supporter-panel { border: 1px solid var(--showcase-edge); border-radius: 1rem; }
.profile-page .supporter-primary { gap: .6rem; border-radius: .65rem; }
.profile-page .profile-signin {
  display: grid;
  grid-template-columns: 1.15fr 1fr;
  margin-block: .5rem 0;
  border: 1px solid var(--showcase-edge);
  border-radius: 1rem;
  overflow: hidden;
  background: var(--panel-bg-color);
  max-width: none;
}
.showcase-welcome, .showcase-access { padding: clamp(1.2rem, 3.1cqi, 2.3rem); min-inline-size: 0; }
.showcase-welcome {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 31%;
  align-content: center;
  align-items: center;
  gap: .7rem;
  background: linear-gradient(120deg, #112839, #17454e 70%, #1c5658);
  color: #fff8eb;
}
.showcase-welcome img { grid-column: 2; grid-row: 1; width: 100%; height: auto; }
.showcase-welcome h1 { color: inherit; font-size: clamp(2rem, 4.15cqi, 3rem); letter-spacing: -.025em; line-height: 1.04; margin: 0; text-wrap: balance; }
.showcase-welcome :is(span,a) { color: #ffdb92; }
.showcase-welcome p, .showcase-welcome a { grid-column: 1 / -1; margin: 0; }
.showcase-welcome p { font-size: 1.08rem; max-width: 42ch; text-wrap: pretty; }
.showcase-welcome a { display: inline-flex; align-items: center; gap: .55rem; justify-self: start; min-height: 44px; font-weight: 700; text-decoration: none; }
.showcase-welcome a:hover { text-decoration: underline; text-underline-offset: .2rem; }
.showcase-welcome a:focus-visible { outline-color: #ffdb92; }
.showcase-access { align-self: center; }
.showcase-access h2 { margin: 0; line-height: 1.15; font-size: clamp(1.4rem, 2.65cqi, 1.85rem); }
.showcase-access p { margin: .6rem 0 .95rem; color: var(--color-text-muted); text-wrap: pretty; }
@container editor (max-width: 49rem) {
  .profile-page .profile-signin { grid-template-columns: 1fr; }
  .showcase-welcome { grid-template-columns: minmax(0,1fr) min(29%, 7rem); gap: .6rem; padding-block: 1.1rem .55rem; }
  .showcase-welcome h1 { font-size: clamp(1.65rem, 7.8cqi, 2.55rem); }
  .showcase-welcome p { font-size: 1rem; }
}
@media(max-width: 600px) {
  .profile-page { padding-top: 1rem; padding-bottom: 1.5rem; }
  .showcase-access, .showcase-welcome { padding-inline: 1rem; }
}
</style>
