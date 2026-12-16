import { readReplayExtraction } from '../../src/.vuepress/theme/components/community/replay/replayExtraction.mjs';
import { baseIdentity, mapCivilizations } from '../../src/.vuepress/theme/components/community/replay/replayModel.mjs';
import { MAP_RELEASE_FORMAT, auditRelease, createTimeline } from '../../src/shared/mapRelease.mjs';
import {prepareStatistics} from './statistics.mjs';
import {observedEvents,checkpointSources,finaleSource} from './observedEvents.mjs';
import {withCityDestructions} from './cityDestructions.mjs';

import plotCheckpoint809 from './s5-t809-plot-checkpoint.json' with {type:'json'};

import plotCheckpoint1328 from './s5-t1328-plot-checkpoint.json' with {type:'json'};

function reconcilePlots(release,turn,checkpoint) {
  const frame = createTimeline(release).frame(turn);
  const byTile = new Map(frame.cities.map(city => [city.index, city]));
  for (const [index, slot] of checkpoint.cities) {
    const city = byTile.get(index);
    if (!city || city.owner !== release.civilizations[slot].ownerId)
      throw new Error(`T${turn} saved city is missing or has a different owner at tile ${index}.`);
    byTile.delete(index);
  }
  const removals = Array.from(byTile.values(), city => ({
    turn, kind:'raze', owner:city.owner, tiles:[city.index]
  }));
  if (checkpoint.owners.length !== frame.owners.length)
    throw new Error('Saved tile count differs from the timeline map.');
  const changedByOwner = new Map();
  checkpoint.owners.forEach((slot, index) => {
    const owner = slot === -1 ? -1 : release.civilizations[slot].ownerId;
    if (owner === frame.owners[index]) return;
    if (!changedByOwner.has(owner)) changedByOwner.set(owner, []);
    changedByOwner.get(owner).push(index);
  });
  const ownershipChanges = Array.from(changedByOwner, ([owner, tiles]) => ({
    turn, kind:'claim', owner, tiles
  }));
  const nextTurn = release.events.findIndex(event => event.turn > turn);
  release.events.splice(nextTurn < 0 ? release.events.length : nextTurn, 0, ...removals, ...ownershipChanges);
}

export function prepareRelease(extraction, base, owners, config, statistics=null) {
  if(config.details||config.detailsFile||config.detailSource)throw new Error('Map releases contain game history only. Maintain editor details in the shared live layer.');
  const replay=readReplayExtraction(extraction,base,owners);
  if(!Number.isInteger(config.endTurn)||config.endTurn<0||config.endTurn>replay.meta.endTurn)throw new Error('Set an explicit safe endTurn within the save.');
  if(config.sourceSha256!==extraction.source.sha256)throw new Error('Review configuration belongs to a different save.');
  const mapping=mapCivilizations(replay.civs,owners);
  const map=baseIdentity(base);delete map.name;
  const release={format:MAP_RELEASE_FORMAT,version:1,history:config.history,map,firstTurn:0,lastTurn:config.endTurn,
    civilizations:mapping.map(({name,ownerId})=>({name,ownerId})),
    bookmarks:config.bookmarks?.filter(b=>b.turn<=config.endTurn).map(({episode,turn})=>({episode:String(episode),turn})),
    events:[],catalog:{wonders:[],religions:[]},availability:'historical-events-with-gaps'};
  const living=new Map(), unclassified=[];
  let extraCity=replay.events.length;
  for(const e of replay.events) {
    if(e.turn>config.endTurn)break;
    const tiles=e.tiles.filter(([x,y])=>x>=0&&y>=0).map(([x,y])=>y*base.width+x);
    const owner=e.civ<0?-1:mapping[e.civ].ownerId;
    const kind={1:'found',2:'claim',3:'capture',4:'raze'}[e.type];
    if(kind) {
      if(!tiles.length)continue;
      if(kind==='found') {
        // The finale groups simultaneous unnamed settlements into one message.
        // Keep original event IDs stable and allocate extra IDs beyond the log.
        if(tiles.length>1 && (e.text!==' is founded.' || new Set(tiles).size!==tiles.length))
          throw new Error('Ambiguous founding event with multiple locations.');
        tiles.forEach((index,i)=>{
          const city=i===0?e.order+1:++extraCity;
          living.set(index,city);
          release.events.push({turn:e.turn,kind,owner,tiles:[index],city,name:e.text.replace(/ is founded\.$/,'').trim()||'Unnamed city'});
        });
      } else {
        release.events.push({turn:e.turn,kind,owner,tiles});
        if(kind==='raze')tiles.forEach(i=>living.delete(i));
      }
    } else {
      const completion=/ completes (.+)!$/.exec(e.text);
      const religion=/ (?:has|have) founded the new religion (.+) in the holy city of .+\.$/.exec(e.text);
      const category=completion&&config.completions?.[completion[1]];
      if(completion&&!['wonder','project','other'].includes(category))unclassified.push(completion[1]);
      if((category==='wonder'||religion)&&tiles.length===1) {
        const city=living.get(tiles[0]);
        if(!city)throw new Error(`Unmatched construction/religion at turn ${e.turn}.`);
        const name=religion?religion[1]:completion[1], kind=religion?'holyCity':'wonder';
        release.events.push({turn:e.turn,kind,owner,tiles,city,name,text:e.text});
        const list=religion?release.catalog.religions:release.catalog.wonders;
        if(!list.includes(name))list.push(name);
      } else if(e.text.trim())release.events.push({turn:e.turn,kind:'message',owner,tiles,text:e.text});
    }
  }
  if(statistics){
    release.statistics=prepareStatistics(statistics,extraction,release);
    release.events.push(...observedEvents(statistics,release));
    release.events.sort((a,b)=>a.turn-b.turn);
  }
  release.events=withCityDestructions(release.events);
  if (checkpointSources.has(config.sourceSha256) && config.endTurn >= 809) reconcilePlots(release,809,plotCheckpoint809);
  if (config.sourceSha256 === finaleSource && config.endTurn >= 1328) reconcilePlots(release,1328,plotCheckpoint1328);
  const report=auditRelease(release), timeline=createTimeline(release);
  const checkpoints=config.checkpoints||[];
  if(!config.branchVerified)report.issues.push('Confirm the game branch against episode evidence.');
  if(!checkpoints.some(c=>c.turn===config.endTurn))report.issues.push('An independently verified city-count checkpoint is required at the release boundary.');
  for(const checkpoint of checkpoints) {
    if(checkpoint.turn>config.endTurn)continue;
    const frame=timeline.frame(checkpoint.turn), actual={};
    mapping.forEach(c=>actual[c.ownerId]=0);
    frame.cities.forEach(c=>actual[c.owner]++);
    if(!checkpoint.evidence || mapping.some(c=>checkpoint.cityCounts?.[c.ownerId]!==actual[c.ownerId]))
      report.issues.push(`City-count evidence is missing or differs at turn ${checkpoint.turn}.`);
  }
  if(unclassified.length)report.issues.push(`Classify completion messages: ${[...new Set(unclassified)].join(', ')}`);
  report.ok=!report.issues.length;
  return {release,report};
}
