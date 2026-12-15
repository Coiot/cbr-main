import {statisticsAtTurn} from '../../../../../shared/mapStatistics.mjs';
import {mapReleaseRequest} from './mapReleaseApi.mjs';

export async function readStatistics(release,id,turn,preview,client,signal) {
  const {history}=release;
  let snapshot;
  if(preview)snapshot={history,...statisticsAtTurn(release,turn)};
  else {
    if(!id)throw new Error('No published statistics release.');
    snapshot=await mapReleaseRequest({action:'statistics',id,turn},client,signal);
    if(snapshot.id!==id)throw new Error('The statistics release changed. Reload to retry.');
  }
  if(snapshot.turn!==turn||snapshot.history!==history)throw new Error('Statistics do not match this timeline turn.');
  return snapshot;
}

export const statisticsMethods={
  async load(){
    if(!this._alive)return;
    const request=this._request=(this._request||0)+1,turn=this.turn,id=this.releaseId;
    this._abort?.abort();this._abort=new AbortController();this.snapshot=null;this.error='';this.loading=true;
    try{
      const snapshot=await readStatistics(this.release,id,turn,this.preview,this.client,this._abort.signal);
      if(this._alive&&request===this._request)this.snapshot=snapshot;
    }catch(error){if(this._alive&&request===this._request&&error.name!=='AbortError')this.error='Statistics could not be loaded. Please retry.';}
    finally{if(this._alive&&request===this._request)this.loading=false;}
  }
};
