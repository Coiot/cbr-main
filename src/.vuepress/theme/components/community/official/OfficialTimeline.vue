<template>
  <section class="official-map">
    <div v-if="showTimelineExtras" class="official-card">
      <p class="official-eyebrow">{{preview||turn>publicEndTurn?'Private preview':'Official game timeline'}}</p>
      <h2>{{bookmark ? `Episode ${bookmark.episode}` : 'Season 5'}} · End of turn {{turn}}</h2>
      <p>Available through the end of turn {{displayEnd}}. Terrain, rivers and resources use the Season 5 base geography.</p>
      <label>Compare end of turn<input v-model.number="compareTurn" type="number" :min="release.firstTurn" :max="displayEnd" placeholder="None" @change="compare" /></label>
      <p v-if="comparison">Compared with T{{comparison.turn}}: {{frame?.cities.length-comparison.cities.length}} net city change, {{changedTiles}} territory changes. <button @click="comparison=null;compareTurn=''">Clear comparison</button></p>
    </div>
    <p v-if="error" role="alert">{{error}}</p>
    <p v-if="!source && !error" role="status" class="map-preparing">Drawing the map…</p>
    <CommunityTileMapGrid v-if="source" ref="grid" explore
      :focus-owner="hovered ?? isolated" :baseline="comparison?.owners" @inspect="inspectTile" @locate-former-owner="locateCiv" :isolated-owner="isolated" @restore-isolation="isolated=$event"
      @overlay-selected="changeTab($event,false)" @ready="onGridReady" @restored-view="restoreInspector"
       :horizontal-wrap="horizontalWrap" :official-source="source" :return-view="mapVisit?.view" :view-layer-tools="layerTools" extra-panel-label="Replay" :detail-editing="!!(layersEnabled||localEditing||(canEditDetails&&turn<=publicEndTurn))" :detail-edit-status="detailResult?.message||''" @official-detail-edit="saveDetails" @official-select="selected=$event ? {...$event} : null">
      <template #map-entry><slot name="map-entry" /></template>
      <template #map-status>
        <span class="map-current">{{ currentEpisode ? 'Episode ' + currentEpisode.episode + ' · ' : '' }}Turn {{turn}}</span>
        <slot name="map-status" />
      </template>
      <template #map-tools><MapFinder /></template>
      <template #map-tabs="{tab}">
        <nav class="map-tabs" aria-label="Map details">
          <button v-for="name in tabs" :key="name" :aria-pressed="section===name && !detail" @click="changeTab(name)">{{name}}</button>
        </nav>
        <button v-if="['notes','edit'].includes(tab)" class="map-back" @click="editTile('extra')">← Back to tile</button>
      </template>
      <template #map-timeline><MapTimelineToolbar :turn="turn" :first-turn="release.firstTurn" :last-turn="displayEnd" :playing="playing" :speed="speed" :disabled="!frame"
        :bookmarks="bookmarks" :can-manage="canManageEpisodes" :remote="!!(releaseId&&canManageEpisodes)" :saving="episodeSaving" :message="episodeMessage" :public-turn="publicReleaseId?publicEndTurn:null"
        @turn="navigateTime" @play="togglePlay" @speed="speed=$event" @episode="saveEpisode" /></template>
      <template v-if="layersEnabled" #edit-layer-tools="{tile}">
        <p class="official-muted layer-edit-hint" role="status">{{layerNotice||`Turn ${turn} · Edits are saved on this device.`}}</p>
        <div class="layer-edit-actions">
          <button v-if="showSavedViews && !preview" type="button" @click="$refs.grid.savePersonalMapView()">{{layerViewId&&$refs.grid?.activeSavedView?.user_id===user?.id?'Save changes':'Save view'}}</button>
          <button type="button" :disabled="!tile" title="Reset this tile’s edits at the current turn" @click="resetLayerTile(tileIndex(tile))">Reset tile</button>
          <button v-if="layerDirty" type="button" @click="resetLayerDraft">Reset draft</button>
        </div>
      </template>
      <template v-if="layersEnabled" #tile-notes="{tile}">
        <MapTileNotes :tile="tile?tileIndex(tile):null" :client="client" :user="user" :allowed="canEditDetails" :moderator="notesModerator" :version="notesVersion" :personal-note="tile?viewLayer.notes.find(n=>n.tile===tileIndex(tile))?.text||'':''" @personal="setPersonalNote($event.tile,$event.text)" @changed="refreshNotes" />
      </template>
      <template #extra-panel><TimelineReplayPanel :map-visit="mapVisit" :release="release" :frame="frame" :release-id="dataReleaseId" :client="client" :preview="!!preview" /></template>
    </CommunityTileMapGrid>
    <details v-if="comparison && showTimelineExtras" class="official-card"><summary>View comparison map at the end of turn {{comparison.turn}}</summary>
      <CommunityTileMapGrid :key="comparison.turn" :embedded="true" embedded-mode="snapshot" :official-source="{base,frame:comparison,source:sourceId(comparison.turn),preview:true}" />
    </details>
    <p v-if="showTimelineExtras" class="official-muted">Cities and borders follow game history.<template v-if="editorDetailsEnabled"> Editor updates use one shared live layer across the timeline.</template></p>
    <button v-if="showTimelineExtras&&!preview" @click="download">{{turn>publicEndTurn?'Download private preview':'Download this released turn'}}</button>
    <footer class="official-replay-credit">Replay format credits: <a href="https://github.com/aiwebb/civ5replay" target="_blank" rel="noopener noreferrer">Andrew Webb’s civ5replay</a>.</footer>
  </section>
</template>
<script>
import {markRaw} from 'vue';
import {timelineLastTurn,timelineBookmarks,defaultEpisodeMarkers} from '../../../../../shared/mapTimelineDisplay.mjs';
import MapTimelineToolbar from './MapTimelineToolbar.vue';
import TimelineReplayPanel from './TimelineReplayPanel.vue';
import CommunityTileMapGrid from '../CommunityTileMapGrid.vue';
import {emptyDetails,mergeDetails,putDetail,detailKey} from '../../../../../shared/mapDetails.mjs';
import {mapReleaseRequest,timelineSource} from './mapReleaseApi.mjs';
import {displayedTimeline} from './mapSearchScope.mjs';
import {getSupabaseClient} from '../../../supabaseClient';
import config from '../../../../../shared/officialMapConfig.json' with { type: 'json' };
import {subscribeAccountAuth} from '../../../account/accountSync.js';
import MapTileNotes from './MapTileNotes.vue';
import {viewLayerMethods} from './viewLayerSession.mjs';
import {emptyViewLayer} from '../../../../../shared/mapViewLayers.mjs';
import exploreSession from './exploreSession.js';
import MapFinder from './MapFinder.vue';
import './explorer.css';
export default {
  mixins:[exploreSession],
  components:{MapFinder,CommunityTileMapGrid,MapTimelineToolbar,TimelineReplayPanel,MapTileNotes},
  provide() {
    return { mapTimeline:this, historyMap: {
      source: () => this.source?.preview ? null : this.source?.source,
      capture: () => this.source?.preview ? null : this.$refs.grid?.captureMapViewSettings(),
    } };
  },
  props:['mapVisit','horizontalWrap','release','releaseId','base','initialTurn','turnLimit','initialCompare','preview','localEditing','episodeMarkers','canManageEpisodes','episodeSaving','episodeMessage','publicReleaseId'],
  emits:['turn','episode'],
  data:()=>({showSavedViews:config.showSavedViews===true,layersEnabled:config.viewLayersEnabled===true,viewLayer:null,savedLayer:null,layerViewId:'',layerRevision:0,layerDirty:false,layerNotice:'',noteCounts:[],notesVersion:0,notesModerator:false,showTimelineExtras:config.showTimelineExtras,editorDetailsEnabled:config.editorDetailsEnabled,turn:0,frame:null,detailRows:[],detailLayer:null,canEditDetails:false,savingDetail:false,detailResult:null,source:null,selected:null,error:'',busy:false,playing:false,speed:2,localMarkers:defaultEpisodeMarkers.map(m=>({...m})),compareTurn:'',comparison:null,client:null,user:null}),
  computed:{
    layerTools(){return this.layersEnabled&&!this.preview?{capture:()=>JSON.parse(JSON.stringify(this.viewLayer)),read:row=>this.layerForForm(row),save:(draft,row)=>this.saveViewLayer(draft,row),open:(row,reset)=>this.loadViewLayer(row,reset),close:()=>this.closeViewLayer(),allowed:this.canEditDetails}:null;},
    lastTurn(){return timelineLastTurn(this.release.lastTurn,this.confirmedMarkers);},
    // Keep layer storage and release validation on the full published range.
    displayEnd(){return Math.min(this.lastTurn,this.turnLimit??this.lastTurn);},
    confirmedMarkers(){return this.episodeMarkers||this.localMarkers;},
    publicEndTurn(){return Math.min(this.release.lastTurn,this.confirmedMarkers.at(-1)?.turn??0);},
    bookmarks(){return timelineBookmarks(this.confirmedMarkers,this.displayEnd);},
    dataReleaseId(){return this.publicReleaseId||this.releaseId;},
    bookmark(){return this.bookmarks.find(b=>b.turn===this.turn);},
    changedTiles(){return this.comparison&&this.frame?this.frame.owners.reduce((n,o,i)=>n+Number(o!==this.comparison.owners[i]),0):0;}
  },
  watch:{


    initialTurn(v){if(v!==this.turn)this.choose(v);},
    initialCompare(v){this.compareTurn=v??'';this.compare();},
    comparison(value){
      if(!value)this.comparing=false;
      else if(value.turn<this.turn && this.ranges.some(m=>m.turn===value.turn) && this.bookmark)this.comparing=true;
      if(this.frame)this.updateSource();
    }
  },
  mounted(){
    this._alive=true;this.localMarkers=this.episodeMarkers||defaultEpisodeMarkers;if(!this.localMarkers.length)this.localMarkers=[{episode:'0',turn:this.release.firstTurn}];this._requests=new Map();this._sequence=0;
    this.detailLayer=markRaw(emptyDetails(this.release.history));this.viewLayer=markRaw(emptyViewLayer(this.release.history));this.savedLayer=emptyViewLayer(this.release.history);
    this._worker=new Worker(new URL('./timelineWorker.mjs',import.meta.url),{type:'module'});
    this._worker.onmessage=({data})=>{const pending=this._requests.get(data.request);if(!pending)return;this._requests.delete(data.request);data.error?pending.reject(new Error(data.error)):pending.resolve(data.frame);};
    this._worker.onerror=()=>{for(const p of this._requests.values())p.reject(new Error('Timeline worker failed. Reload to retry.'));this._requests.clear();};
    if(!this.preview&&(this.editorDetailsEnabled||this.layersEnabled)){this.client=getSupabaseClient();this._auth=subscribeAccountAuth(this.client,session=>{const user=session?.user||null;const changed=this.user?.id!==user?.id;this.user=user;this.canEditDetails=false;if(this.layersEnabled){if(changed||!this._layerAuthReady){this._layerAuthReady=true;this._loadedLayer='';this.layerViewId='';this.restoreLayerDraft();}this.checkLayerAccess();}else if(this.user)this.checkEditAccess(this.user.id);});
      this._refresh=setInterval(()=>{if(!document.hidden&&!this.playing&&!this.busy){this.loadDetails();this.refreshNotes();}},60000);
    }
    this._visibility=()=>{if(document.hidden)this.pause();};document.addEventListener('visibilitychange',this._visibility);
    this.choose(this.initialTurn??this.publicEndTurn,true).then(async()=>{if(!this._alive)return;this.loadHistoryCounts();await this.loadDetails();await this.refreshNotes();if(this.initialCompare!=null){this.compareTurn=this.initialCompare;this.compare();}});
  },
  beforeUnmount(){
    if(this.frame && displayedTimeline.value?.frame===this.frame)displayedTimeline.value=null;
    this._alive=false;this._choose++;this.pause();clearInterval(this._refresh);this._worker?.terminate();this._auth?.unsubscribe();document.removeEventListener('visibilitychange',this._visibility);
  },
  methods:{
    ...viewLayerMethods,
    restoreInspector(tile){
      const detail=this.mapVisit?.detail;
      if(detail==='tile' && tile)this.inspectTile(tile);
      else if(Number.isInteger(detail) && this.summary.some(row=>row.ownerId===detail))this.inspectCiv(detail);
    },
    onGridReady(){
      if(!this.detail)this.changeTab(this.section,false);
      if(this.mapVisit?.pageTop)window.scrollTo({top:this.mapVisit.pageTop,behavior:'instant'});
    },
    navigateTime(turn){this.closeComparison();this.choose(turn);},
    tileIndex(tile){const [x,y]=tile.key.split(',').map(Number);return (this.release.map.height-1-y)*this.release.map.width+x;},
    sourceId(turn){return timelineSource(this.release.history,turn);},
    jumpFromSearch(query) {
      const turn = query.episode ? this.bookmarks.find(item => item.episode === query.episode)?.turn
        : query.turn != null ? Number(query.turn) : this.displayEnd;
      if (turn <= this.displayEnd) this.navigateTime(turn);
    },
    requestFrame(turn,initialize=false){if(!Number.isInteger(turn)||turn<this.release.firstTurn||turn>this.displayEnd)return Promise.reject(new Error('That turn is outside the available timeline.'));return new Promise((resolve,reject)=>{const request=++this._sequence;this._requests.set(request,{resolve,reject});this._worker.postMessage({request,turn,...(initialize?{release:JSON.parse(JSON.stringify(this.release))}:{})});});},
    async choose(turn,initialize=false,playback=false){
      if(!playback)this.pause(false);
      if(!Number.isInteger(turn)||turn<this.release.firstTurn||turn>this.displayEnd){this.error='That turn has not been released.';return;}
      const request=this._choose=(this._choose||0)+1;this.busy=true;this.error='';
      try{const frame=await this.requestFrame(turn,initialize);if(!this._alive||request!==this._choose)return;
        this.turn=turn;this.frame=markRaw(frame);this.updateSource();this.$emit('turn',turn);
        if (!this.preview) displayedTimeline.value = turn <= this.publicEndTurn ? {
          frame, history: this.release.history, map: this.release.map,
          capture: () => this.$refs.grid?.captureMapViewSettings(),
          jump: this.jumpFromSearch,
        } : null;
      }catch(error){if(this._alive&&request===this._choose)this.error=error.message;}
      finally{if(this._alive&&request===this._choose)this.busy=false;}
    },
    updateSource(){this.source=markRaw({base:this.base,turnLimit:this.turnLimit,frame:this.layersEnabled?this.mergePersonalFrame(this.frame):mergeDetails(this.frame,[...this.detailRows.map(r=>r.record),...this.detailLayer.records]),source:this.sourceId(this.turn),compareSource:this.comparison?this.sourceId(this.comparison.turn):'',preview:!!this.preview||this.turn>this.publicEndTurn});},
    setDetails(layer){this.pause(false);this.detailLayer=markRaw(layer);this.updateSource();if(this.comparison)this.compare();},
    async checkEditAccess(userId){try{const result=await mapReleaseRequest({action:'detail-access'},this.client);if(this._alive&&this.user?.id===userId)this.canEditDetails=result.allowed===true;}catch{this.canEditDetails=false;}},
    saveEpisode(marker){if(this.canManageEpisodes)this.$emit('episode',marker);},
    async saveDetails(records){
      if(this.layersEnabled){try{this.changeLayer(records);}catch(error){this.error=error.message;}return;}
      if(this.localEditing){let layer=this.detailLayer;for(const record of records)layer=putDetail(layer,record);this.setDetails(layer);return;}
      if(!this.canEditDetails||this.turn>this.publicEndTurn)return;this.pause(false);this._detailQueue??=new Map();this._detailRevisions??=new Map();
      for(const record of records){const key=detailKey(record),previous=this.detailRows.find(r=>detailKey(r.record)===key);this._detailQueue.set(key,{record,turn:this.turn,revision:previous?.revision||0});}
      if(this.savingDetail)return;this.savingDetail=true;
      try{while(this._detailQueue.size&&this._alive){
        const [key,entry]=this._detailQueue.entries().next().value;this._detailQueue.delete(key);
        const expected=Math.max(entry.revision,this._detailRevisions.get(key)||0);
        await mapReleaseRequest({action:'edit-detail',id:this.dataReleaseId,turn:entry.turn,record:entry.record,expectedRevision:expected},this.client);
        this._detailRevisions.set(key,expected+1);
        await this.loadDetails();
      }this.detailResult={message:'Saved.'};}
      catch(error){this._detailQueue.clear();this.error=error.message;this.detailResult={message:error.message};if(this.frame)this.updateSource();}
      finally{this.savingDetail=false;}
    },
    async loadDetails(){
      if(this.preview||!this.frame||!this.dataReleaseId||!this.editorDetailsEnabled)return;
      const request=this._detailRead=(this._detailRead||0)+1;
      try{const details=await mapReleaseRequest({action:'details',id:this.dataReleaseId,turn:Math.min(this.turn,this.publicEndTurn)},this.client);
        if(!this._alive||request!==this._detailRead)return;this.detailRows=details.rows;this.updateSource();if(this.comparison)this.compare();
      }catch(error){if(this._alive&&request===this._detailRead)this.error=`Editor updates could not be loaded. ${error.message}`;}
    },
    async compare(){
      const request=this._comparisonRequest=(this._comparisonRequest||0)+1;
      const turn=this.compareTurn;
      if(turn===''){this.comparison=null;return;}
      const current=()=>this._alive&&request===this._comparisonRequest&&turn===this.compareTurn;
      try{
        const frame=await this.requestFrame(turn);
        if(current())this.comparison=markRaw(this.layersEnabled?this.mergePersonalFrame(frame):mergeDetails(frame,[...this.detailRows.map(r=>r.record),...this.detailLayer.records]));
      }catch(error){
        if(current()){this.error=error.message;this.comparison=null;}
      }
    },
    pause(refresh=true){clearTimeout(this._timer);const wasPlaying=this.playing;this.playing=false;if(wasPlaying&&refresh&&this._alive)this.loadDetails();},
    async togglePlay(){
      if(this.playing){this.pause();return;}
      this.closeComparison();
      this.playing=true;
      const end=this.currentEpisode?.turn ?? this.displayEnd;
      if(this.turn===end && end>this.release.firstTurn){
        const start=this.previousEpisode?.turn ?? this.release.firstTurn;
        await this.choose(start,false,true);
      }
      const tick=async()=>{
        if(!this.playing||document.hidden)return;
        await this.choose(this.turn+1,false,true);
        if(!this.playing)return;
        if(this.turn>=end||this.error)this.pause();
        else this._timer=setTimeout(tick,1000/this.speed);
      };
      if(this.playing)this._timer=setTimeout(tick,1000/this.speed);
    },
    download(){if(!this.source)return;const data={format:'cbr-published-map-frame',version:1,history:this.release.history,turn:this.turn,map:this.release.map,
      owners:Array.from(this.frame.owners),cities:this.source.frame.cities,ruins:this.source.frame.ruins,details:this.source.frame.details,availability:this.release.availability};
      const url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=`cbr-s5-turn-${this.turn}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  }
};
</script>
<style>
.official-map{min-width:0}.official-card{padding:1rem;margin:1rem 0;border:1px solid var(--panel-border-color);border-top:3px solid var(--accent-color);border-radius:0 0 12px 12px;background:var(--panel-bg-color);color:var(--panel-text-color);overflow-wrap:anywhere}
.layer-edit-hint{font-size:.8rem;line-height:1.4;margin:0 0 .55rem}.layer-edit-actions{display:flex;flex-wrap:wrap;gap:.35rem;margin-bottom:.7rem}
.official-replay-credit{margin-top:2rem;color:var(--color-text-muted);font-size:.8rem}
.official-card h2{font-size:1.25rem;margin:.3rem 0 .6rem}.official-muted{color:var(--color-text-muted);font-size:.9rem}.official-eyebrow{color:var(--field-label-color);font-size:.8rem;text-transform:uppercase;font-weight:800;letter-spacing:.08em}
.official-controls{display:flex;gap:1rem;flex-wrap:wrap;align-items:end}.official-range{flex:1 1 200px}.official-controls input[type=number]{max-width:7rem}
.official-card label{display:grid;gap:.35rem;margin:.65rem 0;font-weight:700;font-size:.9rem}
.official-card input,.official-card select{box-sizing:border-box;min-width:0;max-width:100%;padding:.45rem;border:1px solid var(--panel-border-color);border-radius:6px;background:var(--panel-bg-elevated-color);color:var(--panel-text-color);font:inherit}
.official-card dl{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.4fr);gap:.6rem}.official-card dt{font-weight:bold}.official-card dd{margin:0}.official-card small{display:block;color:var(--field-label-color)}
.official-map button,.official-card button{border:1px solid var(--accent-color);border-radius:999px;background:var(--panel-bg-color);color:var(--panel-text-color);font:inherit;font-weight:700;padding:.5rem .9rem;cursor:pointer}
.official-map button:disabled,.official-card button:disabled{opacity:.45;cursor:default}.official-card :is(a,button,input,select,summary):focus-visible{outline:3px solid var(--accent-color);outline-offset:3px}
.official-map .layer-edit-actions{gap:.2rem .5rem}
.official-map .layer-edit-actions button{min-height:28px;border:1px solid transparent;border-radius:4px;background:transparent;color:var(--panel-muted-color);font-size:.75rem;font-weight:600;line-height:1.3;padding:.2rem .3rem}
.official-map .layer-edit-actions button:hover:not(:disabled){color:var(--panel-text-color);background:var(--panel-bg-elevated-color);border-color:var(--panel-border-color)}
.official-map .layer-edit-actions button:focus-visible{outline:2px solid var(--accent-color);outline-offset:2px}
.official-card summary{cursor:pointer;font-weight:700}.official-card form{display:grid;gap:.5rem}.official-card p{line-height:1.5}
</style>
