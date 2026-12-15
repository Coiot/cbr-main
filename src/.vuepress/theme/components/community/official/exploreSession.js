import { legacyPages } from '@temp/legacyPages.js';
import { safeLocalStorage } from '../../../browserStorage.mjs';
import { episodeRanges, episodeAt, cityRecords, compareFrames, civLabel, tileKey } from './exploreModel.mjs';
import { timelineSummary } from './timelineSummary.mjs';
import { roster } from './civilizationDisplay.mjs';

const tabs = ['Civilizations','Events','Statistics','Contrast'];
const tabKey = 'cbr:map:section';
export default {
  data() {
    const stored = safeLocalStorage.getItem(tabKey);
    const saved = stored==='Overlays' ? 'Contrast' : stored;
    return {
      tabs, section:this.mapVisit?.metric ? 'Statistics' : tabs.includes(saved) ? saved : tabs[0],
      detail:null, hovered:null, detour:null, metric:this.mapVisit?.metric || 'score',
      comparing:false, historyCounts:{}, isolated:null,
    };
  },
  computed:{
    ranges(){return episodeRanges(this.bookmarks,this.release.firstTurn,this.displayEnd,legacyPages);},
    currentEpisode(){return episodeAt(this.ranges,this.turn);},
    previousEpisode(){return this.ranges.findLast(m=>m.turn<this.turn);},
    summary(){
      if(!this.frame)return [];
      const before=this.historyCounts[this.previousEpisode?.turn];
      return timelineSummary(this.frame,this.release).map(row=>({
        ...row,name:this.ownerName(row.ownerId),leader:roster[row.ownerId]?.leader,
        observer:!!roster[row.ownerId]?.observer,
        change:before ? row.tiles-(before[row.ownerId]||0) : null,
      }));
    },
    records(){return cityRecords(this.release,this.turn);},
    difference(){return this.comparison && this.frame && compareFrames(this.comparison,this.frame,this.release.events);},
    eventView(){return this.detour?.event ? this.detour.turn : this.turn;},
  },
  watch:{
    ranges(){if(this.frame)this.loadHistoryCounts();},
    displayEnd(value){
      if(!this.frame)return;
      if(this.detour?.turn>value || this.detour?.event?.turn>value)this.detour=null;
      if(this.compareTurn>value || this.turn>value)this.closeComparison();
      if(this.turn>value){this.detail=null;this.choose(value);}
      else this.updateSource();
    },
  },
  methods:{
    ownerName(id){return civLabel(this.release,id);},
    async loadHistoryCounts(){
      const turns=this.ranges.map(m=>m.turn);
      const request=++this._sequence;
      try {
        const counts=await new Promise((resolve,reject)=>{
          this._requests.set(request,{resolve,reject});
          this._worker.postMessage({request,turns});
        });
        if(this._alive && turns.at(-1)<=this.displayEnd)this.historyCounts=counts;
      } catch { /* Individual turns are still usable without the trend. */ }
    },
    changeTab(tab,remember=true){
      const grid=this.$refs.grid;
      if(remember && this.comparing)this.closeComparison();
      this.section=tab;
      this.hovered=null;
      this.detail=null;
      if(remember)safeLocalStorage.setItem(tabKey,tab);
      if(grid.$refs.inspector)grid.$refs.inspector.scrollTop=0;
      grid.editPanelTab=tab==='Contrast'?'overlays':'extra';
      if(remember)grid.openInspector();
    },
    showDetail(detail){
      this.hovered=null;
      this.detail=detail;
      const grid=this.$refs.grid;
      grid.editPanelTab='extra';
      if(grid.$refs.inspector)grid.$refs.inspector.scrollTop=0;
      grid.openInspector();
    },
    inspectTile(tile,owner){
      if(!tile)return;
      if(owner>=0 && owner!=null)this.showDetail({type:'civilization',id:owner});
      else this.showDetail({type:'tile',key:tile.key});
    },
    inspectCiv(id){this.showDetail({type:'civilization',id});},
    editTile(tab){
      this.$refs.grid.editPanelTab=tab;
      this.$refs.grid.$refs.inspector.scrollTop=0;
    },
    rememberView(event=null){
      const grid=this.$refs.grid;
      if(event && this.detour && !this.detour.event)this.detour=null;
      if(!this.detour)this.detour={
        turn:this.turn,section:this.section,detail:this.detail,view:grid.captureMapViewSettings(),
        isolated:this.isolated,panel:grid.editPanelTab,sheet:grid.sheet,collapsed:grid.editPanelCollapsed,
        scroll:grid.$refs.inspector?.scrollTop || 0, event,
        eventScroll:event ? grid.$refs.inspector?.querySelector('.event-scroll')?.scrollTop : null,
      };
      else if(event)this.detour.event=event;
    },
    async returnToView(){
      const origin=this.detour;
      if(!origin)return;
      this.closeComparison();
      await this.choose(origin.turn);
      const grid=this.$refs.grid;
      if(!grid || this.turn!==origin.turn)return;
      this.detour=null;
      this.hovered=null;
      grid.sheet=origin.sheet;
      grid.editPanelCollapsed=origin.collapsed;
      await this.$nextTick();
      grid.applyMapViewSettings(origin.view);
      this.section=origin.section;
      this.detail=origin.detail;
      grid.editPanelTab=origin.panel;
      this.isolated=origin.isolated;
      await this.$nextTick();
      const panel=grid.$refs.inspector;
      if(panel)panel.scrollTop=origin.scroll;
      const list=panel?.querySelector('.event-scroll');
      if(list && origin.eventScroll!=null)list.scrollTop=origin.eventScroll;
    },
    locate(key,ownerId){
      const grid=this.$refs.grid;
      if(!grid)return;
      grid.hasUserViewportInteraction=true;
      grid.locating=true;
      clearTimeout(grid._locating);
      grid._locating=setTimeout(()=>{grid.locating=false;},350);
      grid.focusTileByKey(key,{forceCenter:true,enforceSearchZoom:true,ownerId});
    },
    capital(id){
      const cities=this.source.frame.cities.filter(c=>c.owner===id);
      return cities.find(c=>c.isCapital) || cities.find(c=>c.isOriginalCapital && c.originalOwner===id) || cities[0];
    },
    locateCiv(id){
      const city=this.capital(id);
      const original=this.frame.cities.find(c=>c.originalOwner===id && c.isOriginalCapital);
      const index=city?.index ?? original?.index ?? this.frame.owners.indexOf(id);
      if(index<0){
        const site=this.records.cities.find(c=>c.founder===id);
        if(site)this.locate(tileKey(site.index,this.release.map),id);
        else {
          this.$refs.grid.fitToView();
          this.inspectCiv(id);
        }
        return;
      }
      this.rememberView();
      this.locate(tileKey(index,this.release.map),id);
    },
    async findResult(result){
      this.rememberView();
      this.closeComparison();
      if(result.turn!=null)await this.choose(result.turn);
      if(!this._alive)return;
      if(result.type==='civilization')this.locateCiv(result.id);
      else if(result.key)this.locate(result.key);
    },
    async jumpEvent(event,before=false){
      this.rememberView(event);
      this.closeComparison();
      const turn=Math.max(this.release.firstTurn,event.turn-Number(before));
      await this.choose(turn);
      if(!this._alive||this.turn!==turn)return;
      if(event.tiles?.length)this.locate(tileKey(event.tiles[0],this.release.map));
      else if(event.owners.length)this.locateCiv(event.owners[0]);
      if(this.$refs.grid?.isMobileView)this.$refs.grid.sheet=0;
    },
    async compareEpisodes(from,to){
      if(from>=to || to>this.displayEnd)return;
      this.pause();
      this.comparing=true;
      this.compareTurn=from;
      await Promise.all([this.choose(to),this.compare()]);
    },
    closeComparison(){this.comparing=false;this.compareTurn='';this.comparison=null;},
    openComparison(){
      this.changeTab('Statistics');
      const end=Math.max(1,this.ranges.findIndex(m=>m.turn===this.currentEpisode?.turn));
      this.compareEpisodes(this.ranges[end-1].turn,this.ranges[end].turn);
    },
  },
};
