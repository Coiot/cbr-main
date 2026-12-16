export const playbackMethods = {
  pause(refresh=true) {
    clearTimeout(this._timer);
    const wasPlaying=this.playing;
    this.playing=false;
    if(wasPlaying && refresh && this._alive)this.loadDetails();
  },
  async togglePlay() {
    if(this.playing){this.pause();return;}
    this.closeComparison();
    this.playing=true;
    const end=this.continuous ? this.displayEnd : this.currentEpisode?.turn ?? this.displayEnd;
    if(this.turn===end && end>this.release.firstTurn){
      const start=this.continuous ? this.release.firstTurn : this.previousEpisode?.turn ?? this.release.firstTurn;
      await this.choose(start,false,true);
    }
    const tick=async()=>{
      if(!this.playing || document.hidden)return;
      if(this.turn>=this.displayEnd){this.pause();return;}
      await this.choose(this.turn+1,false,true);
      if(!this.playing)return;
      // Read the mode after each frame so switching never rewinds or skips a turn.
      if(this.error || this.turn>=this.displayEnd || (!this.continuous && this.bookmark))this.pause();
      else this._timer=setTimeout(tick,1000/this.speed);
    };
    if(this.error)this.pause();
    else if(this.playing)this._timer=setTimeout(tick,1000/this.speed);
  },
};
