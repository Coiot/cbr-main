<template>
  <div class="collections-page">
    <CollectionLibrary v-if="!id" :mine="mine" :state="state" :busy="busy" :rows="rows"
      :total="total" :offset="offset" :error="error" :loading="loading" @retry="mine ? store.refresh() : load()"
      @create="create" @open-account="$emit('open-account')" />
    <template v-else>
      <AlbumsNav compact label="Collection navigation"
        :archive="{ to: collectionLink(editing ? id : null), label: editing ? 'Back to collection' : mine ? 'My collections' : 'All collections' }"
        :related="own && !editing ? { to: collectionLink(id, true), label: 'Manage collection' } : null" />
      <p v-if="error" role="alert">{{ error }} <button @click="load">Try again</button></p>
      <p v-if="loading || (state?.loading && !collection)" role="status">Loading collection…</p>
      <section v-else-if="editing && own" class="supporter-page editor curator">
        <header class="edit-row edit-title">
          <h2>Edit collection</h2>
          <span class="edit-count">{{ own.is_hidden ? 'Hidden' : own.published ? 'Published' : 'Private draft' }}</span>
        </header>
        <p v-if="own.is_hidden">This collection is hidden from public browsing.</p>
        <p v-if="!state.allowed">{{ state.accessError ? 'Your supporter access could not be checked.' : state.expired ? 'Your supporter access has ended. You can still make this collection private or delete it.' : 'Editing collections is a supporter feature.' }} <router-link to="/support/">See supporter perks</router-link></p>
        <form class="edit-layout" @submit.prevent="save">
          <div class="edit-main">
            <fieldset class="edit-panel" :disabled="busy || !state.allowed">
              <legend class="edit-heading">Collection details</legend>
              <label class="edit-field">
                <span class="edit-row">Title <small>{{ draft.title.length }} / 80</small></span>
                <input v-model="draft.title" maxlength="80" required placeholder="Give your collection a title" />
              </label>
              <label class="edit-field">
                <span class="edit-row">Description <small>{{ draft.description.length }} / 600</small></span>
                <textarea v-model="draft.description" maxlength="600" rows="3" placeholder="What connects these scenes?"></textarea>
              </label>
            </fieldset>
            <p v-if="metadataError" role="status">{{ metadataError }} <button type="button" @click="loadMetadata">Retry previews</button></p>
            <SceneSelection :key="editorVersion" v-model="draft.scenes" :episodes="editorAlbums" :limit="100" notes
              :disabled="busy || !state.allowed" :favourites="favourites" :loading="favouritesLoading || metadataLoading"
              :failed="favouritesError || !!metadataError" @load="loadFavourites" />
          </div>
          <aside class="edit-side" aria-label="Collection settings">
            <section class="edit-panel edit-save">
              <h3>Visibility</h3>
              <div class="edit-switch" role="group" aria-label="Visibility after saving">
                <button v-for="choice in [false,true]" :key="String(choice)" type="button" :disabled="busy || !state.allowed"
                  :aria-pressed="draft.published === choice" @click="draft.published = choice">
                  <ReaderIcon :name="choice ? 'eye' : 'eyeOff'" /> {{ choice ? 'Public' : 'Private' }}
                </button>
              </div>
              <p class="edit-help">{{ draft.published ? 'Anyone can read the scenes, notes and your display name. Keep spoilers out of the title and description.' : 'Only you can read this collection and its notes.' }}</p>
              <label v-if="draft.published" class="feature-choice">
                <input type="checkbox" v-model="draft.featured" :disabled="busy || !state.allowed" />
                Feature on my showcase (up to three)
              </label>
              <button type="submit" class="supporter-primary" :disabled="busy || !state.allowed || !draft.title.trim()">
                {{ busy ? 'Saving…' : !own.published && draft.published ? 'Publish collection' : own.published && !draft.published ? 'Save as private' : 'Save collection' }}
              </button>
              <p v-if="dirty" class="edit-help">Unsaved changes</p>
              <p v-if="message" class="edit-status" role="status">{{ message }}</p>
              <router-link :to="collectionLink(id)">View saved collection</router-link>
            </section>
            <details class="edit-panel">
              <summary>Manage collection</summary>
              <div class="edit-save">
                <button type="button" @click="reloadDraft" :disabled="busy">Reload saved version</button>
                <button v-if="own.published && !state.allowed" type="button" :disabled="busy" @click="makePrivate">Make private</button>
                <template v-if="confirmDelete">
                  <p>Delete this collection and all its notes permanently?</p>
                  <button type="button" :disabled="busy" @click="confirmDelete=false">Keep collection</button>
                  <button type="button" class="danger" :disabled="busy" @click="remove">Delete permanently</button>
                </template>
                <button type="button" v-else class="danger" :disabled="busy" @click="confirmDelete=true">Delete collection…</button>
              </div>
            </details>
          </aside>
        </form>
      </section>
      <template v-else-if="collection">
        <header class="collection-heading">
          <h2>{{ collection.title }}</h2>
          <p class="collection-byline">Curated by <router-link v-if="collection.showcase_id" :to="`/supporters/profile/?id=${collection.showcase_id}`">{{ collection.display_name }}</router-link><span v-else>{{ own ? 'you' : collection.display_name || 'CBR reader' }}</span><span aria-hidden="true"> · </span>{{ collectionEntryCount(collection.scenes.length) }}{{ own && !own.published ? ' · Private' : '' }}</p>
          <p v-if="collection.description" class="collection-description">{{ collection.description }}</p>
        </header>
        <p v-if="previewError" role="alert">{{ previewError.message }} <button @click="previewError.retry()">Retry</button></p>
        <CollectionReader v-else :key="collection.id" :collection="collection" :episodes="episodes" :map="map" :metadata-loading="previewLoading" />
      </template>
      <section v-else-if="!error" class="unavailable">
        <h2>Collection unavailable</h2><p>This collection may be private or have been removed.</p>
        <button v-if="!state?.user" @click="$emit('open-account')">Sign in to view your collections</button>
      </section>
    </template>
    <p v-if="message && !(editing && own)" role="status" aria-live="polite">{{ message }}</p>
  </div>
</template>
<script>
import { getSupabaseClient } from '../supabaseClient';
import { getCollectionStore } from '../components/collections/collectionStore.js';
import { getCollection, listCollections } from '../components/collections/collectionApi.mjs';
import { blankCollection, collectionEntryCount, loadCollectionEpisodes } from '../components/collections/collectionModel.mjs';
import { buildFavourites } from '../components/spotlight/spotlightModel.mjs';
import { fetchReactionRows } from '../components/spotlight/spotlightData.mjs';
import { collectionRoute } from '../components/spotlight/collectionRoutes.mjs';
import editorGuard from '../components/supporters/editorGuard.js';
import ReaderIcon from '../components/albums/ReaderIcon.vue';
import SceneSelection from '../components/supporters/SceneSelection.vue';
import AlbumsNav from '../components/albums/AlbumsNav.vue';
import CollectionLibrary from '../components/collections/CollectionLibrary.vue';
import CollectionReader from '../components/collections/CollectionReader.vue';
import '../components/supporters/supporterPages.css';
import '../components/collections/collectionPresentation.css';
export default {
  mixins: [editorGuard],
  components: { SceneSelection, ReaderIcon, AlbumsNav, CollectionReader, CollectionLibrary },
  props: { episodes: Array, map: Object, previewLoading: Boolean, previewError: Object },
  emits: ['collection', 'open-account'],
  data:()=>({store:null,state:null,client:null,loading:true,error:'',metadataError:'',metadataLoading:false,editorAlbums:[],rows:[],total:0,publicCollection:null,draft:blankCollection(),busy:false,message:'',confirmDelete:false,editorVersion:0,savedDraft:'',favourites:[],favouritesLoading:false,favouritesError:false}),
  computed:{
    id(){return String(this.$route.query.id||'');}, mine(){return this.$route.query.library==='mine';}, editing(){return !!this.id && this.$route.query.edit==='1';}, offset(){return Math.max(0,Number.parseInt(this.$route.query.offset,10)||0);},
    own(){return this.state?.rows.find(r=>r.id===this.id);}, collection(){return this.own || this.publicCollection;},
    loadKey(){return JSON.stringify([this.id,this.mine,this.editing,this.offset,String(this.$route.query.search||'')]);},
    dirty(){return this.editing && !!this.own && JSON.stringify(this.draft) !== this.savedDraft;},
  },
  watch:{
    collection(value) { this.$emit('collection', value || null); },
    editing(value) { if (value && !this.editorAlbums.length) this.loadMetadata(); },
    loadKey(){this.load();},'state.user.id'(){this.load();},'own.id'(){if(this.own)this.setDraft();},draft:{deep:true,handler(){if(this.dirty && !this.busy)this.message='';}}},
  mounted(){this._alive=true;this.client=getSupabaseClient();this.store=getCollectionStore();if(this.store){this.state=this.store.state;this._release=this.store.retain();}if(this.editing)this.loadMetadata();this.load();},
  beforeUnmount(){this._alive=false;this._request++;this._release?.();},
  methods:{
    collectionEntryCount,
    collectionLink(id, edit = false) {
      return collectionRoute(this.$route.query, { id, edit: edit ? '1' : null });
    },
    async loadMetadata(){this.metadataLoading=true;this.metadataError='';try{this._metadata=loadCollectionEpisodes(this.$withBase);const rows=await this._metadata;if(this._alive)this.editorAlbums=rows;}catch(e){if(this._alive)this.metadataError=e.message;}finally{if(this._alive)this.metadataLoading=false;}},
    setDraft(){this.draft=JSON.parse(JSON.stringify(this.own||blankCollection()));this._revision=this.own?.revision;this.savedDraft=JSON.stringify(this.draft);this.editorVersion++;},
    async load(){
      const req=this._request=(this._request||0)+1;this.loading=true;this.error='';this.message='';this.publicCollection=null;this.confirmDelete=false;this.favourites=[];this.favouritesLoading=false;this.favouritesError=false;this.busy=false;this.setDraft();
      try{if(this.id){const row=await getCollection(this.client,this.id);if(this._alive&&req===this._request)this.publicCollection=row;}
      else if(!this.mine){const result=await listCollections(this.client,{search:String(this.$route.query.search||''),offset:this.offset});if(this._alive&&req===this._request){this.rows=result.entries;this.total=result.total;}}}
      catch(e){if(this._alive&&req===this._request)this.error=e.message;}
      finally{if(this._alive&&req===this._request)this.loading=false;}
    },
    async mutate(action){if(this.busy||!this.store)return;const req=this._request;this.busy=true;this.message='';try{await action(()=>this._alive&&req===this._request);}catch(e){if(this._alive&&req===this._request)this.message=e.message;}finally{if(this._alive&&req===this._request)this.busy=false;}},
    async create(title){await this.mutate(async current=>{const row=await this.store.change('save',null,{...blankCollection(),title});if(current())await this.$router.push(this.collectionLink(row.id,true));});},
    async save(){if(!this.state.allowed || !this.draft.title.trim())return;const draft=JSON.parse(JSON.stringify(this.draft)),row={id:this.id,revision:this._revision};await this.mutate(async current=>{await this.store.change('save',row,draft);if(current()){this.setDraft();this.message=draft.published?'Collection published.':'Private collection saved.';}});},
    async makePrivate(){await this.mutate(async current=>{await this.store.change('private',this.own);if(current()){this.setDraft();this.message='Collection is now private.';}});},
    async remove(){await this.mutate(async current=>{await this.store.change('delete',this.own);if(current())await this.$router.push(collectionRoute(this.$route.query,{id:null, edit:null, library:'mine', search:null, offset:null}));});},
    async reloadDraft(){
      if(this.dirty && !window.confirm('Discard your unsaved changes and reload this collection?')) return;
      await this.mutate(async current => {
        await this.store.refresh();
        if(!current()) return;
        if(this.state.error){this.message=this.state.error;return;}
        this.setDraft();
        this.message='Loaded the saved version.';
      });
    },
    async loadFavourites(){
      if(this.favouritesLoading || !this.state.user || this.favourites.length) return;
      const req=this._request, uid=this.state.user.id;
      this.favouritesLoading=true;
      this.favouritesError=false;
      try {
        if(this.metadataError) await this.loadMetadata();
        const rows=await fetchReactionRows(this.client,'all',{userId:uid});
        await this._metadata;
        if(this._alive && req===this._request && uid===this.state.user?.id)
          this.favourites=buildFavourites(this.editorAlbums,rows);
      } catch {
        if(this._alive && req===this._request) this.favouritesError=true;
      } finally {
        if(this._alive && req===this._request) this.favouritesLoading=false;
      }
    },
  },
};
</script>
<style scoped>
.collections-page { overflow-wrap:anywhere; }
.collections-page .editor { width:100%; padding:0; }
.collection-heading h2, .unavailable h2 { font-size:clamp(1.5rem,2.5vw,2rem); text-wrap:balance; margin:0; line-height:1.22; }
.collection-byline { font-size:.92rem; color:var(--soft); margin:.55rem 0; }
.collection-description { hyphens:none; white-space:pre-wrap; max-inline-size:75ch; margin:0; }
.unavailable, .collections-page > [role=alert] { padding:1.5rem; background:var(--panel-bg-color); border:var(--line); border-radius:1rem; }
.unavailable button, p[role=alert] button { background:var(--panel-bg-color); color:var(--gold); border:var(--line); border-radius:.65rem; padding:.6rem .9rem; cursor:pointer; font:inherit; }
.editor .feature-choice { display:flex; align-items:start; gap:.6rem; font-size:.95rem; }
</style>
