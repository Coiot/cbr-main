<template>
  <section>
    <AlbumsNav v-if="!release || error || loading || (archive && !$spoilers.hidden)" compact :archive="back" label="Map navigation" />
    <p class="map-wait" v-if="!$spoilers.ready || ($spoilers.hidden && !$spoilers.progressReady)" role="status">Checking reading progress…</p>
    <template v-else-if="!enabled">
      <p v-if="endpointRequested || $spoilers.hidden" role="status">The requested timeline map is unavailable.</p>
      <CommunityTileMapGrid v-else horizontal-wrap />
    </template>
    <p v-else-if="loading" class="map-wait" role="status">{{stage}}</p>
    <section v-else-if="error" class="official-card" role="alert">
      <p>{{error}}</p>
      <div class="official-controls">
        <button type="button" @click="load()">Retry map</button>
        <button v-if="!endpointRequested && ($route.query.snapshot || $route.query.compare || $route.query.saved_view)" type="button" @click="showOfficial">Open Season Map</button>
      </div>
    </section>
    <template v-else-if="release">
      <div v-if="showTimelineExtras && !$spoilers.hidden" class="official-card"><div class="official-controls" role="group" aria-label="Map source">
        <button :aria-pressed="!archive" @click="showOfficial">Official timeline</button>
        <button :aria-pressed="archive" @click="showArchive">Community archive</button>
      </div><p v-if="archive">Earlier maps assembled by community editors. These are preserved as originally published.</p></div>
      <CommunityTileMapGrid horizontal-wrap v-if="archive && !$spoilers.hidden" :key="`archive:${archiveId}`" archive-mode :snapshot-payload="[]" />
      <OfficialTimeline horizontal-wrap v-else :key="releaseId"
        :release="release" :release-id="releaseId" :base="base" :map-visit="visit"
        :initial-turn="protectedView ? protectedView.turn : turn" :turn-limit="protectedView?.limit"
        :initial-compare="protectedView ? protectedView.comparison : compareTurn"
        :episode-markers="markers" :can-manage-episodes="publisher && !$spoilers.hidden"
        :episode-saving="savingEpisode" :episode-message="episodeMessage" :public-release-id="publicReleaseId"
        @turn="turn=$event" @episode="saveEpisode">
        <template #map-entry><AlbumsNav compact :archive="back" label="Map navigation" /></template>
        <template #map-status>
          <div v-if="protectedView" class="reading-limit">
            <SpoilerBadge placement="legend" concealed />
            <span role="status">{{ protectedView.episode != null ? 'Through Episode ' + protectedView.episode : 'Opening map' }}</span>
            <button v-if="protectedView.limit<lastTurn" type="button" @click="revealed=true">Show spoilers on map</button>
          </div>
          <div v-else-if="revealed && $spoilers.hidden" class="reading-limit">
            <button type="button" @click="returnToReading">Return to my reading progress</button>
          </div>
        </template>
      </OfficialTimeline>
    </template>
    <p v-else-if="endpointRequested || $spoilers.hidden" role="status">The requested timeline map is unavailable.</p>
    <CommunityTileMapGrid horizontal-wrap v-else />
    <p v-if="episodeMessage" role="status">{{episodeMessage}}</p>
  </section>
</template>
<script>
import AlbumsNav from '../../albums/AlbumsNav.vue';
import {mapBack} from './mapEntry.mjs';
import {markRaw} from 'vue';
import CommunityTileMapGrid from '../CommunityTileMapGrid.vue';
import OfficialTimeline from './OfficialTimeline.vue';
import config from '../../../../../shared/officialMapConfig.json' with { type: 'json' };
import {timelineLastTurn,defaultEpisodeMarkers} from '../../../../../shared/mapTimelineDisplay.mjs';
import {MAP_PUBLISHER_ID} from '../../../../../shared/mapRelease.mjs';
import {readingTimeline} from './readingTimeline.mjs';
import {mapVisit} from './mapReturn.mjs';
import {episodeMapTurn,publishedMapTurn} from '../../../../../shared/episodeMap.mjs';
import {loadOfficialMap} from './loadOfficialMap.mjs';
import {mapReleaseRequest,parseTimelineSource} from './mapReleaseApi.mjs';
import {getSavedView} from '../map/savedViewsApi.mjs';
import {getSupabaseClient} from '../../../supabaseClient';
import {subscribeAccountAuth} from '../../../account/accountSync.js';
export default {
  components:{AlbumsNav,CommunityTileMapGrid,OfficialTimeline},
  data:()=>({clientReady:false,revealed:false,stage:'Checking the latest release…',enabled:config.enabled,showTimelineExtras:config.showTimelineExtras,loading:true,error:'',release:null,releaseId:'',sourceId:'',base:null,turn:null,compareTurn:null,archive:false,archiveId:'',client:null,user:null,markers:defaultEpisodeMarkers.map(m=>({...m})),publicReleaseId:'',savingEpisode:false,episodeMessage:''}),
  computed:{
    back(){
      return mapBack(this.$router,this.clientReady && this.$route.path==='/community-tile-map/'?window.history.state:null);
    },
    visit(){return this.clientReady ? mapVisit(this.$route, window.history.state) : null;},
    protectedView(){
      if(this.revealed || !this.$spoilers.hidden || !this.release)return null;
      return readingTimeline(this.markers,this.$spoilers.reached.s5,this.release.firstTurn,this.turn,this.compareTurn);
    },
    publisher(){return this.user?.id===MAP_PUBLISHER_ID;},
    lastTurn(){return this.release?timelineLastTurn(this.release.lastTurn,this.markers):0;},
    endpointRequested(){return 'episode' in this.$route.query || 'turn' in this.$route.query;}
  },
  watch:{'$spoilers.hidden'(){this.revealed=false;},'$route.query'(){this.revealed=false;if(this.enabled)this.resolveSource();}},
  mounted(){this.clientReady=true;this._alive=true;if(!this.enabled)return;
    this.client=getSupabaseClient();if(this.client)this._auth=subscribeAccountAuth(this.client,session=>{const user=session?.user||null;if(!this._authReady||user?.id!==this.user?.id){this._authReady=true;this.user=user;this.release=null;this.load();}});else this.load();
    this._poll=setInterval(async()=>{if(document.hidden||this.loading||this.savingEpisode)return;try{const {active}=await mapReleaseRequest({action:'manifest'});if(this._alive&&(active?.id||'')!==this.publicReleaseId)this.load(this.turn);}catch{}},60000);
  },
  beforeUnmount(){this._alive=false;this._auth?.unsubscribe();clearInterval(this._poll);this._abort?.abort();},
  methods:{
    returnToReading(){
      this.turn=readingTimeline(this.markers,this.$spoilers.reached.s5,this.release.firstTurn,null,null).limit;
      this.compareTurn=null;
      this.revealed=false;
    },
    async load(preserveTurn=null){
      this.stage='Checking the latest release…';
      const request=this._loadRequest=(this._loadRequest||0)+1;
      this._sourceRequest=(this._sourceRequest||0)+1;
      this.loading=true;this.error='';this._abort?.abort();
      const controller=this._abort=new AbortController();
      const publisher=this.publisher;
      try {
        const manifest=await mapReleaseRequest({action:'manifest'},null,controller.signal);
        if(controller.signal.aborted)return;
        if(!manifest.active){this.release=null;this.publicReleaseId='';return;}
        this.stage='Loading geography and game history…';
        const {active,base,release,sourceId}=await loadOfficialMap(manifest.active,this.$withBase,controller.signal,publisher?this.client:null);
        if(!this._alive||request!==this._loadRequest)return;
        this._manifest=active;this.publicReleaseId=active.id;this.sourceId=sourceId;
        this.markers=active?.bookmarks?.length?active.bookmarks:defaultEpisodeMarkers.filter(m=>m.turn<=release.lastTurn);
        if(!this.markers.length)this.markers=[{episode:'0',turn:release.firstTurn}];
        this.base=markRaw(base);this.release=markRaw(release);this.releaseId=active.id;await this.resolveSource(preserveTurn);
      }catch(error){if(this._alive&&request===this._loadRequest&&error.name!=='AbortError')this.error=error.message;}
      finally{if(this._alive&&request===this._loadRequest)this.loading=false;}
    },
    async saveEpisode(marker){
      if(!this.publisher||!config.enabled)return;this.savingEpisode=true;this.episodeMessage='';
      try{await mapReleaseRequest({action:'set-episode',sourceId:this.sourceId,expected:this.publicReleaseId||null,marker},this.client);await this.load(this.turn);this.episodeMessage=`Episode ${marker.episode} endpoint published at the end of turn ${marker.turn}.`;}
      catch(error){this.episodeMessage=error.message;}finally{this.savingEpisode=false;}
    },
    async resolveSource(preserveTurn=null){
      if(!this.release)return;
      const request=this._sourceRequest=(this._sourceRequest||0)+1;
      const current=()=>this._alive&&request===this._sourceRequest;
      try {
        // Scrubbing does not change the original URL. On return, validate
        // the captured turn against the current release like any shared view.
        const query=this.visit?.view || this.$route.query;
        if(!this.visit && this.endpointRequested){
          const byTurn='turn' in query;
          if((byTurn && 'episode' in query) || query.snapshot || query.saved_view || query.compare)throw new Error('Choose a single turn, episode, snapshot or saved view.');
          const turn=byTurn ? publishedMapTurn(query.turn,this._manifest,this.release) : episodeMapTurn(query.episode,this._manifest,this.release);
          if(turn===null || turn>this.lastTurn)throw new Error(byTurn ? 'That timeline turn has not been released.' : 'No map has been published for this episode.');
          this.archive=false;this.archiveId='';this.turn=turn;this.compareTurn=null;this.error='';
          return;
        }
        let snapshot=query.snapshot||'',compare=query.compare||'';
        if(query.saved_view){
          const view=await getSavedView(this.client,query.saved_view);
          if(!current())return;
          if(!view)throw new Error('This saved view is unavailable.');
          snapshot=view.settings?.snapshot||'';
          compare=view.settings?.compare||'';
        }
        const source=parseTimelineSource(snapshot);
        if(String(snapshot).startsWith('timeline:')&&!source)throw new Error('Invalid timeline link.');
        if(source&&(source.history!==this.release.history||source.turn<this.release.firstTurn||source.turn>this.lastTurn))throw new Error('That timeline turn has not been released.');
        const archive=!!snapshot&&!source;
        const comparison=parseTimelineSource(compare);
        if(!archive&&compare&&(!comparison||comparison.history!==this.release.history||comparison.turn>this.lastTurn||comparison.turn<this.release.firstTurn))throw new Error('That comparison turn has not been released.');
        this.archive=archive;this.archiveId=archive?snapshot:'';
        // Community snapshots use the matching official endpoint in protected mode.
        const archivedEpisode = /^s5-episode-([0-9-]+)$/.exec(snapshot)?.[1].replace('-', '.');
        const archiveTurn = snapshot === 'episode-0-base' ? this.release.firstTurn :
          this.markers.find(m => m.episode === archivedEpisode)?.turn;
        const fallback = Number.isInteger(preserveTurn) ? Math.max(this.release.firstTurn, preserveTurn) : this.lastTurn;
        this.turn = source?.turn ?? archiveTurn ?? Math.min(fallback, this.lastTurn);
        this.compareTurn=comparison?.turn??null;
        this.error='';
      }catch(error){
        if(current())this.error=error.message;
      }
    },
    showOfficial(){this.$router.replace({path:'/community-tile-map/',query:{}});},
    showArchive(){this.$router.replace({path:'/community-tile-map/',query:{snapshot:'episode-0-base'}});}
  }
};
</script>

<style scoped>
.reading-limit { display: flex; align-items: center; flex-wrap: wrap; gap: .5rem .75rem; margin-inline-start: auto; font-size: .94rem; }
.official-map .reading-limit button {
  padding: .45rem .8rem; border: 0; border-radius: .5rem; background: var(--control-magenta);
  color: white; font: inherit; font-weight: 700; cursor: pointer;
}
.map-wait { display:grid; place-content:center; gap:1rem; min-height:65vh; color:var(--color-text-muted); background:var(--panel-bg-color); border-radius:1rem; }
.map-wait::before {content:""; justify-self:center; width:2rem; height:2rem; background:var(--accent-color); clip-path:polygon(50% 0,95% 25%,95% 75%,50% 100%,5% 75%,5% 25%); animation:pulse-map .9s alternate infinite;}
@keyframes pulse-map { to { opacity:.35; } }
@media (prefers-reduced-motion:reduce){.map-wait::before {animation:none}}
</style>
