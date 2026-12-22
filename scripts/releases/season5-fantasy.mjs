// Rebuild the compact fantasy observations from the same map as the markets.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {rankingRounds} from '../../src/.vuepress/theme/components/labs/rankings.mjs';

export function observeFantasy(timeline, observations, profiles) {
  const {id,release} = timeline;
  const rounds = rankingRounds(profiles);
  const players = [...profiles].sort((a,b)=>a.owner-b.owner);
  const owners = new Map(release.civilizations.map(c=>[c.ownerId,c.name]));
  assert.equal(id,observations.id);
  assert.equal(release.bookmarks.length,42);
  assert.equal(players.length,61);
  players.forEach((p,i)=>assert.equal(p.owner,i));
  const ranked = episode => (rounds.get(episode) || []).map(row=>row.name);
  assert.equal(ranked(0).length,61);
  const cities = new Map(), weeks=[];

  let cursor=0, alive=players.map(p=>p.owner);
  for (const {episode,turn} of release.bookmarks) {
    const n=Number(episode), frame=observations.frames[n];
    assert.equal(frame.turn,turn);
    assert.equal(frame.start,weeks.at(-1)?.turn || 0);
    const log=[], losses=new Map(), captures=new Set();
    while (cursor<release.events.length && release.events[cursor].turn<=turn) {
      const event=release.events[cursor++];
      const {kind,tiles,owner,text}=event;
      if (kind==='message' && event.turn>frame.start) {
        if (text.endsWith(' was captured by '+owners.get(owner)+'!!!')) {
          log.push(['capture',owner,tiles.length===1 ? tiles[0] : null]);
          if (tiles.length===1) captures.add([event.turn,tiles[0],owner].join('/'));
        }
        if (text.includes(' completes ') && !text.endsWith(' completes Manhattan Project!')) log.push(['wonder',owner]);
      }
      if (!['capture','raze','found'].includes(kind)) continue;
      for (const tile of tiles) {
        const old=cities.get(tile);
        if (kind==='raze') cities.delete(tile);
        else cities.set(tile,owner);
        if (old!=null && ![...cities.values()].includes(old)) losses.set(old,{kind,owner,tile,turn:event.turn});
      }
    }
    const closing=players.filter(p=>frame.counts[p.owner]>0).map(p=>p.owner);
    const unknown=[];
    for (const {owner} of players)
      assert.equal([...cities.values()].filter(o=>o===owner).length,frame.counts[owner]);
    for (const out of alive.filter(o=>!closing.includes(o))) {
      const loss=losses.get(out);
      // A raze, unexplained map edit or temporary disappearance earns no elimination.
      if (loss?.kind==='capture' && captures.has([loss.turn,loss.tile,loss.owner].join('/')))
        log.push(['elimination',loss.owner,out]);
      else unknown.push(players[out].name);
    }
    const after=ranked(n);
    if (n!==42) assert.ok(after.length>0);
    const rows=alive.map(owner=>{
      const {name}=players[owner], list=log.filter(e=>e[1]===owner);
      const flips=list.filter(e=>e[0]==='capture');
      const sites=new Set(flips.map(e=>e[2]).filter(x=>x!==null));
      const rank=ranked(n-1).indexOf(name)+1, end=after.indexOf(name)+1;
      return {name,rank,end,delta:rank && end ? rank-end : null,alive:closing.includes(owner),
        flips:flips.length,sites:sites.size,wonders:list.filter(e=>e[0]==='wonder').length,
        kills:list.filter(e=>e[0]==='elimination').length};
    });
    const opening=n<=2 ? {events:log.filter(([type,id,site])=>alive.includes(id) && (type!=='capture' || site!==null))
      .map(([type,id,site])=>[type,players[id].name,...(type==='capture'?[site]:[])]),
      eliminated:rows.filter(r=>!r.alive).map(r=>r.name)} : undefined;
    weeks.push({episode:n,turn,unknown,rows,opening,excluded:log.filter(e=>!alive.includes(e[1])).length});
    alive=closing;
  }
  return {id,seeds:ranked(0),weeks};
}

if (process.argv[1]===fileURLToPath(import.meta.url)) {
  const json=file=>JSON.parse(fs.readFileSync(file,'utf8'));
  const input=process.argv[2] || '.tools/exchange/replay-s5-1-42/timeline.json';
  const profiles=JSON.parse(fs.readFileSync('.vuepress-temp/dev/spotlightStats-s5.js','utf8').replace('export default ',''));
  const data=observeFantasy(json(input),json(new URL('season5-observations.json',import.meta.url)),profiles);
  console.log(JSON.stringify(data));
}
