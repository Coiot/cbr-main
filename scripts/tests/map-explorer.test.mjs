import { test } from 'node:test';
import assert from 'node:assert/strict';
import { episodeRanges,episodeAt,tileKey,tileHistory,cityRecords,mapResults,exploreEvents,compareFrames } from '../../src/.vuepress/theme/components/community/official/exploreModel.mjs';
import { roster } from '../../src/.vuepress/theme/components/community/official/civilizationDisplay.mjs';
import { entryLabel,mapBack } from '../../src/.vuepress/theme/components/community/official/mapEntry.mjs';
import { paletteMapComputed,paletteMapMethods } from '../../src/.vuepress/theme/components/nav/search/paletteMap.mjs';
import {mapNavigationMethods} from '../../src/.vuepress/theme/components/community/map/mapNavigation.js';
import exploreGrid from '../../src/.vuepress/theme/components/community/map/exploreGrid.js';
import { playbackMethods } from '../../src/.vuepress/theme/components/community/official/timelinePlayback.mjs';

const markers=[{episode:'1',turn:30},{episode:'2',turn:45},{episode:'3',turn:60}];
const release={
  map:{width:180,height:94},firstTurn:0,
  civilizations:roster.slice(0,2).map(({name},ownerId)=>({ownerId,name})),
  events:[
    {turn:2,kind:'found',tiles:[1],name:'Tenochtitlán',city:1,owner:0},
    {turn:3,kind:'claim',tiles:[2,3],owner:0},
    {turn:31,kind:'capture',tiles:[1],city:1,owner:1},
    {turn:32,kind:'capture',tiles:[1],city:1,owner:0},
    {turn:39,kind:'raze',tiles:[1],owner:0},
    {turn:49,kind:'found',tiles:[1],name:'New capital',city:2,owner:1},
  ],
};
const ranges=episodeRanges(markers,0,45,[{path:'/albums/s5/Episode2/',frontmatter:{title:'Episode 2: Borders',release_date:'January 5'}}]);
test('continuous playback crosses episode markers, respects the reading limit and can change mid-play',async t=>{
  let tick;
  t.mock.method(globalThis,'setTimeout',callback=>{tick=callback;});
  const previous=globalThis.document;
  globalThis.document={hidden:false};
  t.after(()=>{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;});
  const player={
    ...playbackMethods,release,turn:29,displayEnd:45,speed:10,continuous:false,
    get currentEpisode(){return episodeAt(ranges,this.turn);},
    get previousEpisode(){return ranges.findLast(m=>m.turn<this.turn);},
    get bookmark(){return markers.find(m=>m.turn===this.turn);},
    closeComparison(){},async choose(turn){assert.ok(turn<=this.displayEnd);this.turn=turn;},
  };
  await player.togglePlay();
  await tick();
  assert.equal(player.turn,30);
  assert.equal(player.playing,false);
  player.continuous=true;
  await player.togglePlay();
  await tick();
  assert.equal(player.turn,31);
  for(let i=32;i<=45;i++)await tick();
  assert.equal(player.turn,45);
  assert.equal(player.playing,false);
  await player.togglePlay();
  assert.equal(player.turn,0);
  player.pause();
  player.turn=29;
  player.continuous=false;
  await player.togglePlay();
  player.continuous=true;
  await tick();
  assert.equal(player.playing,true);
  player.continuous=false;
  for(let i=31;i<=45;i++)await tick();
  assert.equal(player.playing,false);
  await player.togglePlay();
  assert.equal(player.turn,30);
  player.pause();
});
test('episode intervals include the endpoint and exclude unavailable titles',()=>{
  assert.equal(episodeAt(ranges,0).episode,'1');
  assert.equal(episodeAt(ranges,30).episode,'1');
  assert.equal(episodeAt(ranges,31).episode,'2');
  assert.equal(episodeAt(ranges,44).title,'Borders');
  assert.equal(episodeAt(ranges,45).date,'January 5');
  assert.equal(episodeAt(ranges,46),undefined);
});
test('city inspection distinguishes captures, destruction and a second founding',()=>{
  const first=cityRecords(release,31).byTile.get(1);
  assert.equal(first.owner,1);
  assert.equal(first.founder,0);
  assert.equal(first.destroyed,null);
  const records=cityRecords(release,50);
  assert.equal(records.cities.length,2);
  assert.deepEqual(records.cities[0].transfers,[{from:0,to:1,turn:31},{from:1,to:0,turn:32}]);
  assert.equal(records.cities[0].destroyed,39);
  assert.equal(records.byTile.get(1).founded,49);
  assert.deepEqual(tileHistory(release,1,31),[{turn:2,owner:0},{turn:31,owner:1}]);
  assert.deepEqual(tileHistory(release,2,31),[{turn:3,owner:0}]);
  const liberated={...release,events:[...release.events.slice(0,4),{turn:32,kind:'message',text:'Tenochtitlán was liberated!',tiles:[],owner:0}]};
  assert.equal(cityRecords(liberated,32).cities[0].transfers[1].liberated,true);
});
test('map search respects the current turn for city data and reading limit for time jumps',()=>{
  const find=(q,turn=45)=>mapResults(q,release,turn,ranges,cityRecords(release,turn),45);
  assert.equal(find('TenochTITLAN')[0].turn,38);
  assert.equal(find('Tenochtitlan',30)[0].turn,30);
  assert.equal(find('Tenochtitlan '+roster[1].name,31)[0].id,1);
  assert.equal(find(roster[0].leader)[0].id,0);
  assert.equal(find('1,93')[0].key,tileKey(1,release.map));
  assert.equal(find('episode 2')[0].turn,45);
  assert.equal(find('turn 44')[0].detail,'Episode 2');
  assert.equal(find('Borders')[0].turn,45);
  for(const q of ['new capital','episode 3','turn 46','180,90'])assert.deepEqual(find(q),[]);
});
test('map events keep both sides of a capture, matching place and episode, without future events',()=>{
  const events=exploreEvents(release,31,ranges);
  assert.deepEqual(events.map(e=>e.turn),[31,2]);
  assert.equal(events[0].episode,'2');
  assert.deepEqual(events[0].tiles,[1]);
  assert.deepEqual(events[0].owners,[0,1]);
  assert.match(events[0].search,/tenochtitlan/);
  assert.equal(events[0].city,'tenochtitlan');
});
test('episode comparisons count only net changed tiles, but include multiple transfers and razes',()=>{
  const diff=compareFrames({turn:30,owners:[0,0,-1,1]},{turn:45,owners:[0,1,1,-1]},release.events);
  assert.equal(diff.changed,3);
  assert.equal(diff.founded,0);
  assert.equal(diff.captured,2);
  assert.equal(diff.lost,1);
  assert.equal(diff.gains.get(1),2);
  assert.equal(diff.losses.get(1),1);
  assert.equal(diff.losses.get(0),1);
  const grid={mapConfig:{rows:release.map.height,columns:release.map.width},baseline:new Int16Array([0,0,-1,1])};
  assert.equal(exploreGrid.methods.unchangedTile.call(grid,{row:93,col:2,owner:null}),true);
  assert.equal(exploreGrid.methods.unchangedTile.call(grid,{row:93,col:1,owner:1}),false);
});
test('protected Quick Jump cannot reuse a cached future city, snapshot or later turn',()=>{
  const ctx={hideSpoilers:true,protectedMarker:markers[0],
    allItems:[{type:'mapCity',id:'future'},{type:'mapOwner',id:'owner'},{type:'mapSnapshot',id:'future-map'},{type:'mapPin',id:'pin'}],
    displayedMapItems:[{type:'mapCity',id:'safe'}]};
  assert.deepEqual(paletteMapMethods.activeSearchItems.call(ctx).map(r=>r.id),['owner','safe']);
  assert.equal(paletteMapComputed.mapShortcut.call({...ctx,query:'turn 31'}),null);
  assert.equal(paletteMapComputed.mapShortcut.call({...ctx,query:'latest map'}).turn,30);
});
test('a destroyed original capital can still be focused at its known site',()=>{
  const owner=0;
  const records=cityRecords(release,45);
  const grid={
    tiles:[],explore:true,officialSource:{},buildOwnerFocusTargets:()=>[],
    $emit(name,id){
      assert.equal(name,'locate-former-owner');
      assert.equal(id,owner);
      const site=records.cities.find(c=>c.founder===id);
      assert.equal(site.destroyed,39);
      assert.equal(tileKey(site.index,release.map),'1,93');
    },
  };
  assert.equal(mapNavigationMethods.focusOwnerByName.call(grid,roster[owner].name,{enforceSearchZoom:true}),true);
  assert.equal(mapNavigationMethods.focusOwnerByName.call({...grid,explore:false},roster[owner].name,{enforceSearchZoom:true}),false);
});

test('map return links retain entry filters and reject external or recursive destinations',()=>{
  const router={resolve:origin=>({path:origin.split('?')[0]})};
  const origin='/spotlight/?season=s5&at=19';
  const back=path=>mapBack(router,{cbrMapEntry:{origin:path,label:entryLabel('/spotlight/')}});
  assert.equal(back(origin).to,origin);
  assert.equal(back(origin).label,'Back to Spotlight');
  assert.equal(entryLabel('/albums/s5/Episode1/'),'Back to episode');
  for(const path of ['https://example.org/','//example.org','/\\invalid','/community-tile-map/?turn=3'])assert.equal(back(path).to,'/albums/s5/');
});
