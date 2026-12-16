<template>
  <section class="map-timeline" aria-label="Game timeline">
    <div class="timeline-episode" role="group" aria-label="Episode navigation">
      <button :disabled="index<=0 || disabled" aria-label="Previous episode" title="Previous episode" @click="choose(visibleMarkers[index-1].turn)"><ReaderIcon name="left" /></button>
      <details ref="picker" @keydown.down.prevent="stepEpisode(1)" @keydown.up.prevent="stepEpisode(-1)" @keydown.esc.stop="closePicker" @toggle="scrollCurrent" @focusout="leavePicker">
        <summary aria-label="Choose episode">{{currentEpisode?'Episode '+currentEpisode.episode:'Opening map'}} <ReaderIcon name="down" :size="15" /></summary>
        <div class="map-popover episode-picker">
          <button v-for="m in visibleMarkers" :key="m.episode" :aria-current="currentEpisode===m" @click="choose(m.turn);closePicker()">
            <span>Episode {{m.episode}}<template v-if="m.title"> · {{m.title}}</template>
              <small>{{m.date ? m.date+' · ' : ''}}Turns {{m.start}}–{{m.turn}}</small>
            </span>
            <ReaderIcon v-if="currentEpisode===m" name="check" />
          </button>
          <p v-if="!visibleMarkers.length">Only the opening map is available.</p>
        </div>
      </details>
      <button :disabled="index>=visibleMarkers.length-1 || disabled" aria-label="Next episode" title="Next episode" @click="choose(visibleMarkers[index+1].turn)"><ReaderIcon name="right" /></button>
    </div>
    <div class="timeline-playback" role="group" aria-label="Playback controls">
      <button class="timeline-play" type="button" :aria-label="playLabel" :aria-pressed="playing" :disabled="disabled || firstTurn===lastTurn" @click="$emit('play')">
        <svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true"><path :d="playing?'M3 2h4v12H3zm6 0h4v12H9z':'M3 1l11 7-11 7z'" /></svg>
        <span v-if="replayTarget">Replay<span class="replay-word">{{ ' ' + replayTarget }}</span></span>
        <span v-else>{{playLabel}}</span>
      </button>
      <select aria-label="Playback speed in turns per second" title="Turns per second" :value="speed" :disabled="disabled" @change="$emit('speed',Number($event.target.value))">
        <option v-for="n in [0.25,0.5,1,2,5,10]" :key="n" :value="n">{{n}}×</option>
      </select>
      <button type="button" class="timeline-continuous" aria-label="Continuous playback across episodes"
        :aria-pressed="continuous" :disabled="disabled || firstTurn===lastTurn"
        :title="continuous ? 'Continuous playback on · Click to stop at the next episode end' : 'Keep playing across episodes'"
        @click="$emit('update:continuous', !continuous)">
        <svg width="20" height="18" viewBox="0 0 24 20" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
          <path d="M12 10C9 6 8 5 6 5a5 5 0 0 0 0 10c4 0 8-10 12-10a5 5 0 0 1 0 10c-2 0-3-1-6-5Z"/>
        </svg>
      </button>
    </div>
    <div class="timeline-scrub">
      <span aria-hidden="true">T{{firstTurn}}</span>
      <div class="timeline-track" @pointermove="previewTime" @pointerleave="hover=null" @pointerup="hover=null">
        <div class="timeline-ticks" aria-hidden="true"><i v-for="m in visibleMarkers" :key="m.episode" :style="{left:tickPosition(m.turn)}"></i></div>
        <input ref="range" type="range" aria-label="Turn timeline" :aria-valuetext="`End of turn ${visibleTurn}${currentEpisode?`, Episode ${currentEpisode.episode}`:''}`" :min="firstTurn" :max="lastTurn" :value="visibleTurn" :disabled="disabled || firstTurn===lastTurn" @pointerdown="startScrub" @input="scrub" @keydown="stopScrub" />
        <span v-if="hover!=null" class="turn-preview" aria-hidden="true" :style="{left:'clamp(3rem,'+tickPosition(hover)+',100%)'}">
          <template v-if="hoverEpisode">Ep. {{hoverEpisode.episode}} · </template>Turn {{hover}}
        </span>
      </div>
      <span aria-hidden="true">T{{lastTurn}}</span>
    </div>
    <div class="timeline-turn">
      <button :disabled="disabled || turn<=firstTurn" aria-label="Previous turn" title="Previous turn" @click="choose(turn-1)">−</button>
      <label>Turn <input aria-label="Turn" type="number" :min="firstTurn" :max="lastTurn" :value="visibleTurn" :disabled="disabled" @change="choose(Number($event.target.value));$event.target.value=visibleTurn" /></label>
      <button :disabled="disabled || turn>=lastTurn" aria-label="Next turn" title="Next turn" @click="choose(turn+1)">+</button>
    </div>
    <div v-if="canManage" class="timeline-episodes">
      <details ref="manager" class="timeline-manager" @keydown.esc="closeManager" @toggle="managerToggle">
        <summary aria-label="Manage episode endpoints" title="Manage episode endpoints">+</summary>
        <form @submit.prevent="saveMarker">
          <strong>Episode endpoints</strong>
          <p>{{remote?'Saving publishes the episode endpoint for everyone.':'Local preview only. These markers are saved on this device.'}}</p>
          <p v-if="publicTurn!==null">Public through the end of turn {{publicTurn}}.</p>
          <label>Episode<input v-model="episode" type="text" inputmode="numeric" pattern="[0-9]+" required :disabled="saving" @beforeinput="digitsOnly" /></label>
          <label>End turn<input v-model="endTurn" type="text" inputmode="numeric" pattern="[0-9]+" required :disabled="saving" @beforeinput="digitsOnly" /></label>
          <button type="submit" :disabled="saving">{{saving?'Saving…':remote?'Publish endpoint':'Save marker'}}</button>
          <p v-if="formError||message" role="status">{{formError||message}}</p>
        </form>
      </details>
    </div>
  </section>
  <div v-if="t.detour || t.isolated!=null || t.comparing || t.comparison" class="map-return">
    <button v-if="t.detour" @click="t.returnToView()"><ReaderIcon name="back" :size="16" />{{t.detour.event?'Back to events':'Return to previous view'}}</button>
    <template v-if="t.detour?.event">
      <span>Turn {{t.detour.event.turn}}</span>
      <button :disabled="t.detour.event.turn<=firstTurn" :aria-pressed="turn===t.detour.event.turn-1" @click="t.jumpEvent(t.detour.event,true)">Before</button>
      <button :aria-pressed="turn===t.detour.event.turn" @click="t.jumpEvent(t.detour.event)">After</button>
    </template>
    <button v-if="t.isolated!=null" @click="t.isolated=null">{{t.ownerName(t.isolated)}} only <ReaderIcon name="close" :size="16" /></button>
    <button v-if="t.comparing || t.comparison" @click="t.closeComparison()">End comparison <ReaderIcon name="close" :size="16" /></button>
  </div>
</template>
<script>
import {upsertEpisodeMarker} from '../../../../../shared/mapEpisodeMarkers.mjs';
import {createMarkerScrubber} from './markerScrub.mjs';
import { episodeAt } from './exploreModel.mjs';
import ReaderIcon from '../../albums/ReaderIcon.vue';
export default {
  components:{ReaderIcon},
  inject:{t:{from:'mapTimeline'}},
  props:{turn:Number,firstTurn:Number,lastTurn:Number,bookmarks:{type:Array,default:()=>[]},playing:Boolean,continuous:Boolean,disabled:Boolean,speed:{type:Number,default:2},canManage:Boolean,remote:Boolean,saving:Boolean,message:String,publicTurn:{type:Number,default:null}},
  emits:['turn','play','update:continuous','speed','episode'],
  data:()=>({hover:null,draftTurn:null,episode:'',endTurn:0,formError:''}),
  computed:{
    replayTarget(){
      if(this.playing)return '';
      if(this.continuous)return this.turn===this.lastTurn?'timeline':'';
      return this.turn===this.currentEpisode?.turn?'episode':'';
    },
    playLabel(){return this.playing?'Pause':this.replayTarget?'Replay '+this.replayTarget:'Play';},
    visibleTurn(){return this.draftTurn??this.turn;},
    visibleMarkers(){return this.t.ranges;},
    currentEpisode(){return episodeAt(this.visibleMarkers,this.visibleTurn);},
    index(){return this.visibleMarkers.indexOf(this.currentEpisode);},
    hoverEpisode(){return episodeAt(this.visibleMarkers,this.hover);}
  },
  watch:{turn(){if(!this._pointer||this.turn===this.draftTurn)this.draftTurn=null;},lastTurn(){this.stopScrub();this.draftTurn=null;},message(){this.formError='';}},
  mounted(){this.endTurn=this.turn;this.episode=String(Math.floor(Math.max(0,...this.bookmarks.map(m=>Number(m.episode))))+1);window.addEventListener('pointerup',this.stopScrub);window.addEventListener('pointercancel',this.stopScrub);document.addEventListener('pointerdown',this.outsideManager);},
  beforeUnmount(){this.stopScrub();window.removeEventListener('pointerup',this.stopScrub);window.removeEventListener('pointercancel',this.stopScrub);document.removeEventListener('pointerdown',this.outsideManager);},
  methods:{
    tickPosition(turn){const fraction=(turn-this.firstTurn)/(this.lastTurn-this.firstTurn||1);return `calc(8px + (100% - 16px) * ${fraction})`;},
    choose(value){this.stopScrub();const turn=Math.max(this.firstTurn,Math.min(this.lastTurn,Math.round(Number(value)||0)));this.draftTurn=turn;this.$emit('turn',turn);},
    startScrub(){this.stopScrub();this._pointer=true;this._raw=null;this._scrubber=createMarkerScrubber(this.visibleMarkers.filter(m=>m.turn>this.firstTurn&&m.turn<this.lastTurn).map(m=>m.turn),{tolerance:Math.max(1,(this.lastTurn-this.firstTurn)*7/Math.max(1,this.$refs.range.clientWidth-16))});},
    scrub(event){const raw=Number(event.target.value);if(!this._pointer){this.choose(raw);return;}this._raw=raw;this.pointerValue(raw);},
    pointerValue(raw){const result=this._scrubber.step(raw,performance.now()),changed=result.turn!==this.visibleTurn;this.draftTurn=result.turn;this.$refs.range.value=result.turn;if(changed)this.$emit('turn',result.turn);clearTimeout(this._hold);if(result.until)this._hold=setTimeout(()=>{if(this._pointer)this.pointerValue(this._raw);},Math.max(1,result.until-performance.now()));},
    stopScrub(event){if(event?.type==='pointerup'&&this._pointer&&Number.isFinite(this._raw)){const turn=this._scrubber.finish(this._raw);if(turn!==this.visibleTurn){this.draftTurn=turn;this.$emit('turn',turn);}}this._pointer=false;clearTimeout(this._hold);this._scrubber=null;},
    digitsOnly(event){
      if(event.data && /\D/.test(event.data)){
        event.preventDefault();
        this.formError='Use whole numbers only.';
      }else this.formError='';
    },
    saveMarker(){
      this.formError='';
      if(!/^\d+$/.test(this.episode)||!/^\d+$/.test(this.endTurn)){
        this.formError='Use whole numbers only.';
        return;
      }
      try{
        const marker={episode:String(Number(this.episode)),turn:Number(this.endTurn)};
        upsertEpisodeMarker(this.bookmarks,marker,{firstTurn:this.firstTurn,lastTurn:this.lastTurn});
        this.$emit('episode',marker);
      }catch(error){this.formError=error.message;}
    },
    managerToggle(event){if(event.target.open){this.endTurn=this.turn;this.formError='';}},
    closeManager(){if(this.$refs.manager)this.$refs.manager.open=false;},
    stepEpisode(direction){
      const picker=this.$refs.picker;
      const choices=Array.from(picker.querySelectorAll('button'));
      if(!choices.length)return;
      const index=choices.indexOf(document.activeElement);
      picker.open=true;
      const next=index<0 ? Math.max(this.index,0) : (index+direction+choices.length)%choices.length;
      choices[next].focus();
    },
    closePicker(){this.$refs.picker.open=false;this.$refs.picker.querySelector('summary').focus({preventScroll:true});},
    scrollCurrent(){
      const item=this.$refs.picker?.querySelector('[aria-current=true]');
      if(item && this.$refs.picker.open)item.parentElement.scrollTop=item.offsetTop-item.parentElement.clientHeight/2;
    },
    leavePicker(e){if(e.relatedTarget&&!e.currentTarget.contains(e.relatedTarget))e.currentTarget.open=false;},
    previewTime(e){
      const rect=this.$refs.range.getBoundingClientRect();
      const fraction=Math.min(1,Math.max(0,(e.clientX-rect.left-8)/Math.max(1,rect.width-16)));
      this.hover=Math.round(this.firstTurn+fraction*(this.lastTurn-this.firstTurn));
    },
    outsideManager(event){if(!this.$refs.picker.contains(event.target))this.$refs.picker.open=false;if(this.$refs.manager&&!this.$refs.manager.contains(event.target))this.closeManager();}
  }
};
</script>
<style scoped>
.timeline-manager{flex:0 0 auto}
.timeline-manager>summary{display:flex;align-items:center;justify-content:center;width:32px;min-height:32px;list-style:none;border:1px solid var(--panel-border-color);border-radius:50%;background:var(--panel-bg-elevated-color);font-size:1.1rem}
.timeline-manager>summary:hover{background:var(--accent-color);color:#171717}
.timeline-manager form{position:absolute;z-index:10;right:0;top:calc(100% + .4rem);width:min(22rem,100%);padding:1rem;border:1px solid var(--panel-border-color);border-top:3px solid var(--accent-color);border-radius:0 0 12px 12px;background:var(--panel-bg-color);box-shadow:0 8px 24px rgb(0 0 0/.3);font-size:.9rem}
.timeline-manager p{font-size:.8rem;line-height:1.5;margin:.5rem 0}
.timeline-manager form label{display:grid;gap:.3rem;margin:.7rem 0;font-size:.85rem}
.timeline-manager form input{border-radius:7px}
.timeline-manager form button{padding:.5rem .8rem;min-height:40px;border:1px solid var(--accent-color);border-radius:999px;background:var(--accent-color);color:#171717}
.timeline-manager>summary{min-height:40px;width:32px}
</style>
