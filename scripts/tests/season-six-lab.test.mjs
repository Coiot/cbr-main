import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {Readable} from 'node:stream';
import {seasonCalendar,seasonActivity} from '../season-six-lab.mjs';
import {exchangeLab} from '../exchange-lab.mjs';
import {memoryAccounts} from './exchange-account-fixture.mjs';
import {canComplete, fantasyPoints, scoreTeam} from '../../src/shared/seasonSixDraft.mjs';

const reader=randomUUID(),other=randomUUID();
const field=['A','B','C','D','E','F','G','H'];
const at=day=>'2027-01-'+String(day).padStart(2,'0')+'T00:00:00Z';
const order=['B','A','C','D','E','F','G','H'];
const team={type:'team',names:['A','C','G'],captain:'A'};
function source() {
  return {mode:'inbox',competitors:field.map(name=>({name,leader:'Leader '+name})),seeds:field,
    episodes:[{episode:'1',releasedAt:at(6)},{episode:'2',scheduledAt:at(13),releasedAt:at(14)},
      {episode:'3',scheduledAt:at(20)}],
    results:{1:{rankings:order,publishedAt:at(10)},2:{eliminated:['G'],events:[['capture','A'],['wonder','B']],
      publishedAt:at(17),rankings:field.filter(n=>n!=='G')}}};
}
function play(data=source()){
  const ledger={};
  return (day,change,id=reader)=>{
    const calendar=seasonCalendar(data,Date.parse(at(day)));
    const current=calendar.weeks.at(-1);
    const revision=ledger.entries?.[id]?.[current?.key]?.revision ?? 0;
    return seasonActivity(calendar,ledger,id,change && {key:current?.key,revision,...change});
  };
}

test('S6 protects official and community results, separates drafts and rejects stale edits',()=>{
  const run=play();
  assert.deepEqual(run(5).body.history,[]);
  const first=run(6,{type:'draft',order}).body.history[0];
  assert.deepEqual(first.draft,order);
  assert.equal(first.count,0);
  assert.deepEqual(first.official,[]);
  assert.equal(run(6,{...team,revision:0}).code,409);
  assert.equal(run(6,{type:'ballot',order:field.slice(0,3)}).code,400);
  assert.equal(run(6,{type:'ballot',order:field.slice(0,5)}).code,400);
  assert.equal(run(6,{type:'draft',order:field.slice(0,5)}).code,400);
  assert.equal(run(6,{type:'ballot',order}).code,200);
  const privateView=run(7,null,other).body.history[0];
  assert.equal(privateView.mine,null);
  assert.equal(privateView.draft,null);
  assert.deepEqual(privateView.rows,[]);
  assert.equal(run(8,{type:'ballot',order},other).code,200);
  const locked=run(9,{type:'ballot',order:null});
  assert.equal(locked.code,409);
  assert.equal(locked.body.history[0].rows.length,8);
  assert.deepEqual(locked.body.history[0].official,[]);
  assert.equal(run(10).body.history[0].official[0].name,'B');
  assert.equal(run(10,team).code,200);
});

test('S6 draft protects the budget, locks through delays, carries teams and applies the released result once',()=>{
  const run=play();
  assert.equal(run(6,{...team,names:['A','B','C']}).code,400);
  assert.equal(run(6,{...team,names:['A','A','C']}).code,400);
  assert.equal(run(6,{...team,captain:'B'}).code,400);
  assert.equal(run(7,team).code,200);
  assert.deepEqual(run(8,null,other).body.history[0].team.names,[]);
  const locked=run(13,team);
  assert.equal(locked.code,409);
  assert.equal(locked.body.history[0].scores,null);
  assert.ok(!JSON.stringify(locked.body).includes('capture'));
  const [prev,next]=run(14).body.history;
  assert.equal(prev.provisional,true);
  assert.equal(prev.scores[0].points,6);
  assert.deepEqual(next.team,{names:team.names,captain:''});
  assert.equal(next.board.find(c=>c.name==='G').out,true);
  assert.equal(run(14,{...team,captain:'G'}).code,400);
  assert.equal(run(14,{...team,names:['A','E','H']}).code,400);
  assert.equal(run(14,{...team,names:['A','C','H']}).code,200);
  const final=run(17).body.history[0];
  assert.equal(final.scores[0].points,8);
  assert.equal(final.scores[2].points,0);
  assert.equal(final.provisional,false);
  assert.deepEqual(run(18).body.history[0],final);
  assert.equal(canComplete(next.board,next.previous,['E','F']),false);
});

test('early releases lock at UTC midnight and postponed releases do not grant another vote',()=>{
  const data=source();
  data.episodes[1].releasedAt='2027-01-08T12:00:00Z';
  const run=play(data);
  assert.equal(run(7,team).code,200);
  assert.equal(run(8,team).code,409);
  assert.equal(run(8,{type:'ballot',order}).code,409);
  assert.equal(run(8).body.history[0].scores,null);
  data.episodes[1].episode='4';
  assert.throws(()=>run(7),/Invalid/);
});

test('localhost S6 middleware uses the staged schedule and personal account, isolated from rehearsal and guest saves',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'s6-activities-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const accounts=memoryAccounts();
  let handle;
  const sources={roster:[],sample:source().competitors,sampleRanks:new Map(),official:new Map()};
  exchangeLab(root,undefined,undefined,accounts,()=>sources).configureServer({
    middlewares:{use(fn){handle=fn;}},config:{logger:{warn(){}}}
  });
  async function send(change,preview=false,id=reader,guest=false,remote=false) {
    const req=Object.assign(Readable.from(change?[JSON.stringify(change)]:[]),{
      url:'/labs/prediction-market/season-six.json'+(preview?'?preview=1':''),
      method:change?'POST':'GET',socket:{remoteAddress:remote?'10.0.0.1':'127.0.0.1'},
      headers:{host:'localhost:8172','x-exchange-reader':id,authorization:guest?undefined:'Bearer '+id},
    });
    let code,body;
    await handle(req,{setHeader(){},writeHead(c){code=c;return this;},end(raw){body=raw&&JSON.parse(raw);}});
    return {code,body};
  }
  assert.equal((await send(null,true,reader,false,true)).code,404);
  assert.equal((await send()).body.waiting,true);
  const demo=(await send(null,true)).body.history[0];
  assert.equal((await send({...team,key:demo.key,revision:0},true)).code,200);
  fs.mkdirSync(path.join(root,'inbox'));
  fs.writeFileSync(path.join(root,'inbox','schedule.json'),JSON.stringify({season:6,status:'draft',episodes:[
    {episode:'1',releasedAt:new Date(Date.now()-60000).toISOString()},{episode:'2',scheduledAt:'2099-01-01T00:00:00Z'}]}));
  assert.equal((await send()).body.waiting,true);
  fs.writeFileSync(path.join(root,'roster-s6.json'),JSON.stringify({season:6,competitors:sources.sample,seeds:field}));
  const first=(await send()).body.history[0];
  assert.notEqual(first.key,demo.key);
  assert.deepEqual(first.team.names,[]);
  assert.equal((await send({...team,revision:0,key:demo.key})).code,409);
  assert.equal((await send({...team,revision:0,key:first.key})).code,200);
  assert.deepEqual((await send()).body.history[0].team.names,team.names);
  assert.deepEqual((await send(null,false,other)).body.history[0].team.names,[]);
  assert.deepEqual((await send(null,false,reader,true)).body.history[0].team.names,[]);
  assert.ok(!fs.readdirSync(root).some(name=>name.startsWith('activities-')));
});

test('rank points taper symmetrically and captures count unique sites before doubling',()=>{
  const scores=[0,1,5,6,7,8,10,11,12,13,14,15,21,50];
  const points=delta=>fantasyPoints({alive:true,delta,sites:0,wonders:0,kills:0}).rank;
  assert.deepEqual(scores.map(points),[0,1,5,6,6,7,8,8,9,9,10,10,10,10]);
  for(const n of scores.slice(1)) assert.equal(points(-n),-points(n));
  const [a,c,g]=scoreTeam(team,field,field.slice().reverse(),[
    ...[0,0,1,2,3,4,5,6].map(tile=>['capture','A',tile]),
    ['capture','C',0],['capture','C',0],['elimination','C'],['wonder','C']
  ],['G']);
  assert.equal(a.captures,10);
  assert.equal(a.points,10);
  assert.equal(c.captures,2);
  assert.equal(c.points,7);
  assert.equal(g.survival,0);
  assert.equal(scoreTeam(team,[],[],[],['G'])[2].points,0);
  assert.equal(scoreTeam(team,[],[],[['capture','A'],['capture','A']],[])[0].points,10);
});

test('Week 2 rehearsal carries the saved roster, enforces one swap and waits for PR 2',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'s6-week-two-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const accounts=memoryAccounts();
  const names=['Wassoulou','Tlingit','Umhaill','Luba','Green Ukraine','Bunuba','Wallachia','Caral','Chono','Itelmen','Qara-Khitai','Rapa Nui'];
  const sample=names.map(name=>({name,cost:4}));
  const ranks=new Map([[0,sample],[1,sample],[2,[...sample.slice(0,10).reverse(),...sample.slice(10)]]]);
  let handle;
  exchangeLab(root,undefined,path.resolve('scripts/releases/season5-markets.json'),accounts,()=>({sample,sampleRanks:ranks})).configureServer({
    middlewares:{use(fn){handle=fn;}},config:{logger:{warn(){}}}
  });
  async function send(preview,body,endpoint='season-six',id=reader) {
    const req=Object.assign(Readable.from(body?[JSON.stringify(body)]:[]),{
      url:'/labs/prediction-market/'+endpoint+'.json?preview='+preview,
      method:body?'POST':'GET',socket:{remoteAddress:'127.0.0.1'},
      headers:{host:'localhost:8172','x-exchange-reader':id,authorization:'Bearer '+id},
    });
    let code,result;
    await handle(req,{setHeader(){},writeHead(c){code=c;return this;},end(raw){result=raw&&JSON.parse(raw);}});
    return {code,...result};
  }
  const [week]=(await send(1)).history;
  const [example]= (await send(2)).history;
  assert.equal(example.sample,true);
  assert.equal(example.scores.reduce((n,c)=>n+c.points,0),12);
  assert.deepEqual(week.team.names,[]);
  const first={key:week.key,type:'team',revision:0,names:names.slice(1,4),captain:'Umhaill'};
  assert.equal((await send(1,first)).code,200);
  const [prev,current]=(await send(2)).history;
  assert.equal(prev.provisional,true);
  assert.equal(prev.scores[1].points,6);
  assert.equal(prev.sample,false);
  assert.deepEqual(current.official,[]);
  assert.deepEqual(current.previous,first.names);
  assert.equal(current.team.captain,'');
  assert.equal((await send(2,{...first,key:current.key,names:['Chono','Itelmen','Umhaill']})).code,400);
  assert.equal((await send(2,{...first,key:current.key,names:['Tlingit','Luba','Chono'],captain:'Chono'})).code,200);
  assert.equal((await send(1,{...first,revision:1,names:['Umhaill','Bunuba','Caral']})).code,200);
  const final=await send('2-final');
  assert.equal(final.history[0].provisional,false);
  assert.equal(final.history[0].scores[1].points,-4);
  assert.deepEqual(final.history[1].previous,first.names);
  assert.equal(final.history[1].status,'closed');
  assert.equal(final.history[1].open,true);
  const before = await send(2);
  assert.equal(final.history[1].quote,before.history[1].quote);
  assert.equal((await send('2-final',{key:current.key,type:'ballot',revision:1,order:names})).code,409);
  assert.equal((await send('3')).code,400);

  const play=(n,body,id)=>send(n,body,'reader',id);
  const opening=await play(1);
  assert.equal(opening.current.markets.length,4);
  assert.equal(opening.current.results,null);
  assert.equal(opening.previous,null);
  const pick={key:opening.current.key,number:1,side:'No'};
  await play(1,pick);
  const buy={...pick,action:'trade',id:randomUUID(),qty:1,expected:52,sell:false};
  assert.equal((await play(1,buy)).trading.cash,948);
  const second=await play(2);
  assert.equal(second.current.markets.length,4);
  assert.equal(second.current.results,null);
  assert.equal(second.previous.picks[1],'No');
  assert.equal(second.previous.results[0].outcome,'No');
  assert.equal(second.trading.cash,1048);
  assert.equal((await play(2,pick)).code,409);
  await play(2,{...pick,key:second.current.key});
  await play(1,{...pick,side:'Yes'});
  assert.equal((await play(2)).previous.picks[1],'No');
  assert.equal((await play(1)).current.results,null);
  assert.equal((await play(1)).trading.cash,948);
  assert.equal((await play(2)).trading.cash,1048);
  const isolated=await play(2,null,other);
  assert.deepEqual(isolated.previous.picks,{});
  assert.equal(isolated.trading.cash,1000);
});

test('a graveyard rank counts once without adding a dead civilization to a ballot',()=>{
  const data=source();
  data.results[2].rankings=['A','B','C','D','E','F','H','G'];
  data.episodes[2].releasedAt=at(20);
  data.results[3]={events:[['capture','G',7]],eliminated:[],publishedAt:at(24),rankings:field};
  const run=play(data);
  assert.equal(run(7,team).code,200);
  const [first,second]=run(24).body.history;
  assert.equal(first.scores[2].rank,-1);
  assert.equal(first.scores[2].points,-1);
  assert.equal(second.scores[2].points,0);
  assert.ok(!second.official.some(row=>row.name==='G'));
  assert.equal(second.official.length,7);
});

test('draft offers use three released episodes and keep purchase costs across saves',()=>{
  const ledger={};
  const seed=['A','B','C','D','E','F','G','H'];
  const events=name=>({events:[['wonder',name],['wonder',name]],eliminated:[]});
  const data={mode:'manual',competitors:seed.map(name=>({name})),seeds:seed,episodes:[
    {episode:'1',releasedAt:at(1)},
    {episode:'2',releasedAt:at(8)},
    {episode:'3',releasedAt:at(15)},
    {episode:'4',releasedAt:at(22)},
    {episode:'5',releasedAt:at(29)},
    {episode:'6',scheduledAt:'2027-02-05T00:00:00Z'},
  ],results:{1:events('G'),2:events('B'),3:events('B'),4:events('H'),5:events('H')}};
  const current=(day,change,id=reader)=>{
    const calendar=seasonCalendar(data,Date.parse(at(day)));
    const state=seasonActivity(calendar,ledger,id);
    const week=state.body.history.at(-1);
    if (!change) return week;
    const response=seasonActivity(calendar,ledger,id,{type:'team',key:week.key,revision:week.revision,quote:week.quote,...change});
    return response.code;
  };
  const cost=(day,name,id=reader)=>current(day,null,id).board.find(civ=>civ.name===name).cost;
  const opening=current(1);
  // Stored before dynamic pricing was added.
  ledger.entries={[reader]:{[opening.key]:{team:{names:['A','E','G'],captain:'A'}}}};
  assert.equal(cost(8,'G',other),4);
  assert.equal(cost(8,'G'),2);
  assert.equal(cost(8,'B',other),6);
  assert.equal(current(8,{names:['A','E','B'],captain:'A'}),400);
  assert.equal(current(8,{names:['B','E','G'],captain:'B',quote:'stale'}),409);
  assert.equal(current(8,{names:['B','E','G'],captain:'B'}),200);
  assert.equal(cost(8,'B'),6);
  assert.equal(cost(22,'G',other),2); // Episode 1 has aged out.
  assert.equal(cost(22,'H',other),4);
  assert.equal(cost(22,'E'),4); // A legacy 4-credit signing still costs 4.
  assert.equal(cost(22,'E',other),2);
  assert.equal(current(22,{names:['B','G','H'],captain:'B'}),200);
  assert.equal(cost(22,'H'),4);
  assert.equal(cost(29,'B',other),4);
  assert.equal(cost(29,'B'),6);
  assert.equal(cost(29,'H',other),6);
  assert.equal(cost(29,'H'),4);
});

test('Season 6 keeps legacy top fives as editor input without counting them as full ballots',()=>{
  const calendar=seasonCalendar(source(),Date.parse(at(7)));
  const key=calendar.weeks[0].key;
  const oldOrder=field.slice(0,5).reverse();
  const ledger={entries:{[reader]:{[key]:{ballot:oldOrder,revision:1}}}};
  const open=seasonActivity(calendar,ledger,reader).body.history[0];
  assert.deepEqual(open.draft,oldOrder);
  assert.equal(open.mine,null);
  assert.equal(open.count,0);
  const complete=[...oldOrder,...field.slice(5)];
  const saved=seasonActivity(calendar,ledger,reader,{type:'ballot',key,revision:1,order:complete});
  assert.equal(saved.code,200);
  assert.equal(saved.body.history[0].count,1);
  assert.deepEqual(saved.body.history[0].mine,complete);
});
