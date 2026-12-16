import {validateStatistics,statisticsThroughTurn} from '../../src/shared/mapStatistics.mjs';

export function prepareStatistics(input,extraction,release) {
  if(!input||Object.keys(input).some(k=>!['format','version','sourceSha256','firstTurn','lastTurn','players'].includes(k))||
    input.format!=='cbr-save-statistics'||input.version!==1||input.sourceSha256!==extraction.source.sha256||
    input.firstTurn!==0||input.lastTurn!==extraction.source.turn||!Array.isArray(input.players)||input.players.length!==release.civilizations.length)
    throw new Error('Statistics must match the exact source save and civilization roster.');
  const owners=new Map(release.civilizations.map(c=>[c.name,c.ownerId]));
  // Keep existing small packages byte-compatible. The finale would otherwise
  // exceed the sample limit because of empty turns after eliminations.
  const compact=input.players.reduce((n,p)=>n+Object.keys(p.values).length,0)*(input.lastTurn+1)>3000000;
  const statistics={version:compact?2:1,firstTurn:0,lastTurn:input.lastTurn,players:input.players.map(p=>{
    if(!p||Object.keys(p).some(k=>!['name','values','alive'].includes(k))||!owners.has(p.name))throw new Error('Unknown statistics civilization.');
    if('alive' in p&&(!Array.isArray(p.alive)||p.alive.length!==input.lastTurn+1||p.alive.some(v=>v!==null&&v!==0&&v!==1)))throw new Error('Invalid civilization survival history.');
    const values=compact?Object.fromEntries(Object.entries(p.values).map(([key,series])=>{
      if(!Array.isArray(series)||series.length!==input.lastTurn+1)throw new Error('Invalid extracted statistics range.');
      return [key,series.slice(0,series.findLastIndex(value=>value!==null)+1)];
    })):p.values;
    return {owner:owners.get(p.name),values};
  })};
  const full={...release,lastTurn:input.lastTurn};
  validateStatistics(statistics,full);
  return statisticsThroughTurn(statistics,full,release.lastTurn);
}
