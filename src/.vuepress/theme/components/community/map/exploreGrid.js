import { safeLocalStorage } from '../../../browserStorage.mjs';

const widthKey = 'cbr:map:panel-width';
const hintKey = 'cbr:map:hint';
const clamp = value => Math.max(340,Math.min(560,value));

export default {
  props:{explore:Boolean,isolatedOwner:Number,focusOwner:Number,baseline:Object},
  data(){
    return {
      sheet:0,panelWidth:clamp(Number(safeLocalStorage.getItem(widthKey)) || 396),
      showHint:this.explore && !safeLocalStorage.getItem(hintKey),
      showLegend:false,locating:false,
    };
  },
  watch:{
    focusOwner(){this.handleOverlayVisualizationChange();},
    baseline(){this.handleOverlayVisualizationChange();},
  },
  mounted(){
    if(!this.explore)return;
    this.$emit('ready');
    this._sizeObserver=new ResizeObserver(()=>{
      if(!this.tiles.length)return;
      const before=this.viewportSize;
      const viewport=this.$refs.viewport;
      if(!viewport || before.width===viewport.clientWidth && before.height===viewport.clientHeight)return;
      if(this.hasUserViewportInteraction && !this.wrapFitted){
        this.updateViewportSize();
        this.translate=this.clampTranslate({
          x:this.translate.x+(this.viewportSize.width-before.width)/2,
          y:this.translate.y+(this.viewportSize.height-before.height)/2,
        },this.scale);
      }else{
        this.handleResize();
        this.fitMobileMap();
      }
    });
    this._sizeObserver.observe(this.$refs.viewport);
    document.addEventListener('pointerdown',this.dismissPanels);
    document.addEventListener('keydown',this.escapePanels,true);
  },
  beforeUnmount(){
    if(!this.explore)return;
    this._sizeObserver?.disconnect();
    clearTimeout(this._locating);
    document.removeEventListener('pointerdown',this.dismissPanels);
    document.removeEventListener('keydown',this.escapePanels,true);
  },
  methods:{
    fitMobileMap(){
      // On portrait screens start with the full north/south extent.
      // Fit is still available to see the whole world.
      if(!this.explore || !this.isMobileView || this.hasUserViewportInteraction || !this.gridHeight)return;
      const scale=this.viewportSize.height/this.gridHeight;
      if(scale>this.scale)this.applyZoom(scale);
    },
    openInspector(){
      if(this.editPanelCollapsed)this.toggleEditPanel();
      if(this.isMobileView){
        this.sheet=1;
        this.$nextTick(()=>{
          if(this._mapDisposed || !this.selectedTile || this.sheet!==1)return;
          this.updateViewportSize();
          this.ensureTileInViewport(this.selectedTile);
        });
      }
    },
    dismissHint(){safeLocalStorage.setItem(hintKey,'1');this.showHint=false;},
    dismissPanels(event){
      if(!this.$refs.legend?.contains(event.target) && !this.$refs.legendButton?.contains(event.target))this.showLegend=false;
      if(!this.$refs.help?.contains(event.target))this.showMapShortcuts=false;
    },
    escapePanels(event){
      if(event.key!=='Escape')return;
      if(this.showLegend||this.showMapShortcuts){
        event.stopPropagation();
        if(this.showLegend)this.$refs.legendButton?.focus();
        this.showLegend=this.showMapShortcuts=false;
      }
    },
    cancelPanelDrag(){this._resize=null;},
    startPanelDrag(event){
      event.currentTarget.setPointerCapture(event.pointerId);
      this._resize={x:event.clientX,y:event.clientY,width:this.panelWidth};
    },
    resizePanel(event){
      if(!this._resize || this.isMobileView)return;
      this.panelWidth=clamp(this._resize.width+this._resize.x-event.clientX);
    },
    endPanelDrag(event){
      if(!this._resize)return;
      const distance=this._resize.y-event.clientY;
      this._resize=null;
      if(!this.isMobileView)safeLocalStorage.setItem(widthKey,String(this.panelWidth));
      else if(Math.abs(distance)>18)this.sheet=Math.min(2,Math.max(0,this.sheet+Math.sign(distance)));
      else this.sheet=this.sheet ? 0 : 1;
    },
    nudgePanel(amount){
      this.panelWidth=clamp(this.panelWidth+amount);
      safeLocalStorage.setItem(widthKey,String(this.panelWidth));
    },
    unchangedTile(tile){
      return this.baseline && this.baseline[(this.mapConfig.rows-1-tile.row)*this.mapConfig.columns+tile.col]===(tile.owner??-1);
    },
    dimTile(tile){
      return (this.focusOwner!=null && tile.owner!==this.focusOwner)||this.unchangedTile(tile);
    },
  },
};
