<template>
  <div class="showcase-content">
    <header class="showcase-identity">
      <div class="identity-copy">
        <div class="identity-name">
          <FavoriteCivIcon :civ="profile.favorite_civ || ''" class="showcase-crest">
            <span class="showcase-crest fallback" :style="civStyle(profile.favorite_civ)" aria-hidden="true"><ReaderIcon name="star" filled :size="30" /></span>
          </FavoriteCivIcon>
          <div>
            <h1>{{ profile.display_name }}</h1>
            <p>{{ profile.is_showrunner ? 'CBR showrunner' : profile.active ? 'CBR supporter' : 'CBR community' }}<template v-if="profile.flair"> · {{ profile.flair }}</template></p>
          </div>
        </div>
        <p v-if="profile.introduction" class="showcase-introduction">{{ profile.introduction }}</p>
      </div>
      <section v-if="competitors.length" class="showcase-teams">
        <h2>Rooting for</h2>
        <ul class="supporter-chips">
          <li v-for="civ in competitors" :key="civ">
            <FavoriteCivIcon :civ="civ">
              <span class="supporter-dot" :style="civStyle(civ)" aria-hidden="true"></span>
            </FavoriteCivIcon>{{ civ }}
          </li>
        </ul>
      </section>
    </header>
    <section v-if="recap" class="showcase-section">
      <h2>Supporter recap</h2>
      <ShowcaseRecapCard :recap="recap" :name="profile.display_name" :scene="cardScene" :preview="preview" />
    </section>
    <section v-if="allScenes.length" class="showcase-section">
      <div class="highlight-tools">
        <div>
          <h2>Moments worth another look</h2>
          <p class="supporter-muted"><SpoilerBadge placement="legend" concealed label="Spoilers" /> Highlights contain spoilers. Choose the episode you’ve reached to hide later moments.</p>
        </div>
        <div class="supporter-controls">
          <label>Season<select v-model="season"><option v-for="item in seasons" :key="item" :value="item">Season {{ item.slice(1) }}</option></select></label>
          <label>Show through<select v-model="through"><option value="all">All released episodes</option><option v-for="episode in episodeOptions" :key="episode" :value="String(episode)">Episode {{ episode }}</option></select></label>
        </div>
      </div>
      <div v-if="visibleScenes.length" class="showcase-scenes">
        <SpotlightScene v-for="scene in visibleScenes" :key="scene.id" class="is-showcase" :scene="scene" />
      </div>
      <p v-else>No selected moments through this episode. Try another season or episode limit.</p>
    </section>
    <p v-if="contentLoading" role="status">Loading public contributions…</p>
    <p v-else-if="contentError" role="status">Public contributions could not be loaded. <button @click="loadContent">Try again</button></p>
    <section v-if="publicContent?.collections?.length" class="showcase-section">
      <h2>My scene collections</h2>
      <div class="supporter-grid">
        <article v-for="collection in publicContent.collections" :key="collection.id" class="supporter-panel">
          <p class="scene-count"><ReaderIcon name="layers" /> {{ collection.scene_count }} {{ collection.scene_count === 1 ? 'entry' : 'entries' }}</p>
          <h3>{{ collection.title }}</h3>
          <p v-if="collection.description">{{ collection.description }}</p>
          <router-link :to="collectionLink(collection.id)">Read collection → <SpoilerBadge placement="text" /></router-link>
        </article>
      </div>
    </section>
    <section v-if="mapViews.length" class="showcase-section">
      <h2>My map views</h2>
      <article v-for="view in mapViews" :key="view.id" class="supporter-panel showcase-map">
        <h3>{{ view.title }}</h3><p v-if="view.description">{{ view.description }}</p><p class="supporter-muted">{{ savedViewLabel(view.settings) }}</p>
        <div class="supporter-actions"><router-link :to="mapLink(view.id)" class="supporter-button">Open view <SpoilerBadge /></router-link><button v-if="!preview" type="button" :disabled="busy[view.id]" @click="follow(view)">{{ following[view.id] ? 'Following · Unfollow' : 'Follow' }}</button></div>
        <div v-if="signInId === view.id && !user" class="showcase-signin"><p>Follow this view with an account. After signing in, choose Follow to add it to your list.</p><EmailSignInForm :scene-number="0" /><button @click="signInId = ''">Close sign-in</button></div>
      </article>
      <p v-if="message" role="status">{{ message }}</p>
    </section>
    <section v-if="mapPins.length" class="showcase-section">
      <h2>My shared map pins</h2>
      <div class="supporter-grid"><article v-for="pin in mapPins" :key="showcasePinKey(pin)" class="supporter-panel"><h3>{{ pin.name }}</h3><p class="supporter-muted">{{ [pin.city_name, pin.owner_name, `Tile ${pin.tile_key}`].filter(Boolean).join(' · ') }}</p><router-link :to="showcaseMapLink(pin)">Open pin on the map<SpoilerBadge placement="text" /></router-link></article></div>
    </section>
    <section v-if="publicContent?.map_notes?.length" class="showcase-section">
      <h2>My map notes</h2>
      <div class="supporter-grid"><article v-for="(note,index) in publicContent.map_notes" :key="`${note.map_id}:${note.tile_key}:${index}`" class="supporter-panel"><h3>Tile {{ note.tile_key }}</h3><p class="supporter-muted">{{ note.source_label }}</p><p class="showcase-public-text">{{ note.note }}</p><router-link :to="showcaseMapLink(note)">Open location on the map<SpoilerBadge placement="text" /></router-link></article></div>
    </section>
    <section v-if="publicContent?.comments?.length" class="showcase-section">
      <h2>Episode discussions</h2>
      <div class="supporter-grid"><article v-for="comment in publicContent.comments" :key="comment.id" class="supporter-panel"><h3>{{ commentAlbumLabel(comment) }}</h3><p class="showcase-public-text">{{ comment.message }}</p><router-link :to="{ path: comment.page_path, hash: '#comments-title' }">Read discussion<SpoilerBadge placement="text" /></router-link></article></div>
    </section>
  </div>
</template>
<script>
import FavoriteCivIcon from '../account/FavoriteCivIcon.vue';
import ReaderIcon from '../albums/ReaderIcon.vue';
import { collectionLink } from '../collections/collectionModel.mjs';
import { getShowcaseContent } from './showcaseApi.mjs';
import { getShowcaseRecap } from './showcaseRecapApi.mjs';
import { recapScene } from './showcaseRecap.mjs';
import ShowcaseRecapCard from './ShowcaseRecapCard.vue';
import SpotlightScene from '../spotlight/SpotlightScene.vue';
import EmailSignInForm from '../account/EmailSignInForm.vue';
import { sceneCards, civStyle, showcasePinKey, showcaseMapLink, showcaseMapViews } from './showcaseModel.mjs';
import { setSavedViewFollow } from '../community/map/savedViewsApi.mjs';
import { savedViewLabel } from '../community/map/savedViewSettings.mjs';
export default {
  components: { SpotlightScene, EmailSignInForm, FavoriteCivIcon, ReaderIcon, ShowcaseRecapCard },
  props: { profile: Object, episodes: { type: Array, default: () => [] }, client: Object, user: Object, preview: Boolean },
  data: () => ({ publicContent: null, recap: null, contentLoading: false, contentError: false, season: '', through: 'all', following: {}, busy: {}, message: '', signInId: '' }),
  computed: {
    cardScene() { return recapScene(this.episodes, this.recap); },
    mapViews() { return showcaseMapViews(this.preview ? this.profile : null, this.publicContent); },
    mapPins() { return this.preview ? this.profile.map_pins || [] : this.publicContent?.map_pins || this.profile.map_pins || []; },
    competitors() { return [...new Set([this.profile.favorite_civ, ...(this.profile.competitors || [])].filter(Boolean))]; },
    allScenes() { return sceneCards(this.episodes, this.profile.scenes || []); },
    seasons() { return [...new Set(this.allScenes.map(s => s.season))].sort((a,b) => Number(b.slice(1))-Number(a.slice(1))); },
    episodeOptions() { return [...new Set(this.episodes.filter(e => e.season === this.season).map(e => e.number))].sort((a,b) => b-a); },
    visibleScenes() { return sceneCards(this.episodes, this.profile.scenes || [], this.through, this.season); },
  },
  watch: { seasons: { immediate: true, handler(items) { if (!items.includes(this.season)) this.season = items[0] || ''; } }, season() { this.through = 'all'; }, 'user.id'() { this.loadFollows(); }, 'profile.id'() { this.loadContent(); this.loadFollows(); }, mapViews() { if(this._alive) this.loadFollows(); } },
  mounted() { this._alive = true; this.loadContent(); this.loadFollows(); }, beforeUnmount() { this._alive = false; this._contentRequest++; this._followRequest++; },
  methods: {
    civStyle, savedViewLabel, collectionLink, showcasePinKey, showcaseMapLink,
    commentAlbumLabel(comment) { return this.episodes.find(episode=>episode.path===comment.page_path)?.title || 'Episode discussion'; },
    async loadContent() {
      const request=this._contentRequest=(this._contentRequest||0)+1;
      this.publicContent=null; this.recap=null; this.contentError=false; this.contentLoading=!!this.profile.id;
      if(!this.profile.id) return;
      getShowcaseRecap(this.client,this.profile.id).then(card=>{
        if(this._alive && request===this._contentRequest) this.recap=card;
      }).catch(()=>{});
      try { const content=await getShowcaseContent(this.client,this.profile.id); if(this._alive && request===this._contentRequest) this.publicContent=content; }
      catch { if(this._alive && request===this._contentRequest) this.contentError=true; }
      finally { if(this._alive && request===this._contentRequest) this.contentLoading=false; }
    }, mapLink(id) { return `/community-tile-map/?saved_view=${encodeURIComponent(id)}`; },
    async loadFollows() {
      const request = this._followRequest = (this._followRequest || 0) + 1, userId = this.user?.id;
      this.following = {}; this.busy = {}; this.signInId = ''; this.message = '';
      const ids = this.mapViews.map(v => v.id);
      if (!userId || !ids.length || this.preview) return;
      const { data, error } = await this.client.from('map_view_follows').select('view_id').eq('user_id', userId).in('view_id', ids);
      if (!this._alive || request !== this._followRequest || userId !== this.user?.id) return;
      if (error) { this.message = 'Your followed views could not be checked. Try reopening this page.'; return; }
      this.following = Object.fromEntries((data || []).map(row => [row.view_id, true]));
    },
    async follow(view) {
      if (!this.user) { this.signInId = view.id; return; }
      if (this.busy[view.id]) return;
      const userId = this.user.id, request = this._followRequest, next = !this.following[view.id]; this.busy[view.id] = true;
      try { await setSavedViewFollow(this.client, userId, view.id, next); if (this._alive && request === this._followRequest && userId === this.user?.id) { this.following[view.id] = next; this.message = next ? 'View added to Following on the community map.' : 'View removed from Following.'; } }
      catch(error) { if (this._alive && request === this._followRequest) this.message = error.message; }
      finally { if (this._alive && request === this._followRequest) this.busy[view.id] = false; }
    },
  },
};
</script>
