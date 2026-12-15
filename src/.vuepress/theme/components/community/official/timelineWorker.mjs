import {createTimeline} from '../../../../../shared/mapRelease.mjs';
let timeline=null;
self.onmessage=({data})=>{
  try {
    if(data.release)timeline=createTimeline(data.release);
    if(!timeline)throw new Error('Load a published timeline first.');
    if (data.turns) {
      const counts={};
      for(const turn of data.turns) {
        const totals={};
        for(const id of timeline.frame(turn).owners)if(id>=0)totals[id]=(totals[id]||0)+1;
        counts[turn]=totals;
      }
      self.postMessage({request:data.request,frame:counts});
    } else self.postMessage({request:data.request,frame:timeline.frame(data.turn)});
  }catch(error){self.postMessage({request:data.request,error:error.message});}
};
