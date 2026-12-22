// node scripts/releases/season5-fantasy.mjs > .tools/s5-fantasy.json
// node scripts/releases/fantasy-balance.mjs .tools/s5-fantasy.json > design-review/community-season/season5-fantasy.md
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {canComplete,fantasyPoints,priceField} from '../../src/shared/seasonSixDraft.mjs';

const json=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const {weeks,seeds,id}=json(process.argv[2]);
assert.equal(weeks.length,42);
assert.deepEqual(weeks.slice(0,2).map(week => week.opening),json(new URL('season5-fantasy-opening.json',import.meta.url)));
const costs=new Map(priceField(seeds.map(name=>({name})),seeds).map(c=>[c.name,c.cost]));
const sum=(a,f)=>a.reduce((n,r)=>n+f(r),0);
const fixed=n=>n.toFixed(2);
const avg=(a,f)=>a.length ? fixed(sum(a,f)/a.length) : '—';
const high=(a,f)=>Math.max(...a.map(f));
const count=(a,f)=>a.filter(f).length;
const print=console.log;
const table=(head,lines)=>{
  const row=a=>print('| '+a.join(' | ')+' |');
  row(head);
  row(head.map(()=>'---'));
  lines.forEach(row);
  print('');
};
const all=weeks.flatMap(w=>w.rows);
const playable=weeks.slice(1);
const rows=playable.flatMap(w=>w.rows);
const move=r=>Math.abs(r.delta);
const pts=r=>fantasyPoints(r).total;
const old=r=>+r.alive+2*r.flips+3*r.wonders+4*r.kills+Math.max(-5,Math.min(5,r.delta));
print('# Fantasy Draft · Season 5 replay\n');
print('Release `'+id+'`. One observation per civilization holding cities at the start, including the opening field for Episode 1. The Exchange opens after Episode 1, so the team and price tests cover the '+playable.length+' playable rounds (Episodes 2–42).\n');
print('## Scoring across all 42 episodes\n');
print(all.length+' observations, '+count(all,r=>r.delta!=null)+' comparable rank pairs. The '+count(all,r=>r.delta==null)+' missing pairs include the finale without PR 42. Missing movement scores zero. '+count(all,r=>move(r)>5)+' moves exceeded five places and '+count(all,r=>move(r)>10)+' exceeded ten ('+count(rows,r=>move(r)>10)+' in playable weeks).\n');
print('A capture is worth two points once per map tile per civilization, up to five tiles. The stepped rule gives one point per place through five, then one per additional pair or part thereof, capped at ten. Falls subtract the same amount. Survival adds one, each wonder three and each confirmed elimination four. The captain doubles the entire result.\n');
table(['Rule','Absolute rank points','Capture points','Mean','Low','High','Negative scores'],[
  ['Original ±5, every log',old,r=>Math.min(5,move(r)),r=>2*r.flips],
  ...[5,8,10,12,Infinity].map(cap=>[Number.isFinite(cap)?'Flat ±'+cap:'Unbounded ranks',
    r=>pts(r)-fantasyPoints(r).rank+Math.max(-cap,Math.min(cap,r.delta)),r=>Math.min(cap,move(r)),r=>fantasyPoints(r).captures]),
  ['Stepped ±10',pts,r=>Math.abs(fantasyPoints(r).rank),r=>fantasyPoints(r).captures],
].map(([title,score,rank,capture])=>[title,sum(all,rank),sum(all,capture),avg(all,score),Math.min(...all.map(score)),high(all,score),count(all,r=>score(r)<0)]));
print('All figures above are before captain bonuses. The log baseline gives every matching capture message credit. The remaining rows use the same city limit. '+sum(all,r=>r.flips)+' messages become '+sum(all,r=>r.sites)+' distinct civilization/site pairs before the limit. '+count(all,r=>r.sites>5)+' performances hit more than five sites.\n');
print('## Prices for the 41 playable weeks\n');
print('Fixed PR 0 prices. Season averages give zero for weeks spent without a city at the start. Weekly means include only active starters. A weekly lead is shared in ties, so counts can be fractional.\n');
const leads=new Map(seeds.map(n=>[n,0]));
const teams=new Map(),weekly=[];
for(const w of playable){
  const pool=w.rows.map(r=>({...r,score:pts(r),cost:costs.get(r.name)}));
  const best=high(pool,r=>r.score), winners=pool.filter(r=>r.score===best);
  for(const r of winners) leads.set(r.name,leads.get(r.name)+1/winners.length);
  let max=-Infinity,leaders=new Set(),total=0;
  for(let i=0;i<pool.length;i++) for(let j=i+1;j<pool.length;j++) for(let k=j+1;k<pool.length;k++) {
    const trio=[pool[i],pool[j],pool[k]];
    if(sum(trio,r=>r.cost)>12) continue;
    const type=trio.map(r=>r.cost).sort().reverse().join(' + ');
    const stats=teams.get(type) ?? {count:0,score:0,leads:0};
    const base=sum(trio,r=>r.score), peak=base+high(trio,r=>r.score);
    if(peak>max){max=peak;leaders.clear();}
    if(peak===max) leaders.add(type);
    stats.count++;
    stats.score+=base*4/3;
    teams.set(type,stats);
    total++;
  }
  assert.ok(total>0);
  for(const key of leaders) teams.get(key).leads+=1/leaders.size;
  weekly.push([w.episode,pool.length,count(pool,r=>move(r)>10),high(pool,old),winners.map(r=>r.name+' ('+r.cost+')').join(', '),best,max,total]);
}
const byCiv=seeds.map(name=>{
  const games=rows.filter(r=>r.name===name);
  return {name,cost:costs.get(name),games,points:sum(games,pts),wins:leads.get(name)};
}).sort((a,b)=>b.points-a.points);
table(['Cost','Civs','Active starts','Old per start','New per start','New per credit/start','New per season','Weekly leads','Top total'],[6,4,2].map(cost=>{
  const tier=byCiv.filter(c=>c.cost===cost),a=tier.flatMap(c=>c.games);
  return [cost,tier.length,a.length,avg(a,old),avg(a,pts),avg(a,r=>pts(r)/cost),avg(tier,c=>c.points),fixed(sum(tier,c=>c.wins)),tier[0].name+' '+tier[0].points];
}));
print('The next test enumerates every legal fresh three-civilization lineup under the 12-credit budget. The mean includes all three captain choices equally. Best weeks use the best possible captain in hindsight and split ties across winning compositions. This measures the price constraint in isolation. It ignores carryover and the one-swap limit.\n');
table(['Composition','Team-weeks','Average with captain','Best weeks'],[...teams.entries()].sort().map(([type,t])=>[type,t.count,fixed(t.score/t.count),fixed(t.leads)]));
// At lock for N, the events through N−1 are public but its rankings can
// still be under embargo. Never use N−1 movement for prices or selection.
const lookback=(n,name)=>{
  const seen=weeks.slice(Math.max(0,n-4),n-1);
  return sum(seen,w=>{
    const r=w.rows.find(c=>c.name===name);
    return r ? pts(r)-(w.episode===n-1?fantasyPoints(r).rank:0) : 0;
  });
};
const alternatives=['Opening prices','Last published rank','Last three scores'];
const returns=alternatives.map(()=>new Map([2,4,6].map(k=>[k,[]])));
const strategies=['Opening favorites','Latest rank','Recent points','Recent points / credit'];
const managers=[false,true].flatMap(dynamic=>strategies.map((label,i)=>({
  label,i,dynamic,names:[],paid:new Map(),total:0,swaps:0,captain:0,short:0,
})));
for(const {episode:n,rows:pool} of playable) {
  const prior=weeks[n-2].rows;
  const active=new Set(pool.map(c=>c.name));
  const board=seeds.map((name,i)=>({name,cost:costs.get(name),out:!active.has(name),seed:i+1,
    rank:prior.find(r=>r.name===name)?.rank || 999,form:lookback(n,name)}));
  const order=board.filter(c=>!c.out);
  const compare=[(a,b)=>a.seed-b.seed,(a,b)=>a.rank-b.rank,(a,b)=>b.form-a.form,(a,b)=>b.form/b.cost-a.form/a.cost];
  let recent;
  for (const [i,totals] of returns.entries()) {
    const names=[...order].sort(compare[i]).map(c=>c.name);
    const prices=i===0 ? costs : new Map(priceField(order.map(({name})=>({name})),names).map(c=>[c.name,c.cost]));
    if(i===2) recent=prices;
    for(const row of pool) totals.get(prices.get(row.name)).push(pts(row));
  }
  for(const m of managers){
    // Keep launch prices for the initial draft, then quote new additions
    // using recent form. Existing players keep their actual purchase cost.
    const offers=m.dynamic && n>2 ? board.map(c=>({...c,cost:m.paid.get(c.name) ?? recent.get(c.name) ?? c.cost})) : board;
    const sorted=offers.filter(c=>!c.out).sort(compare[m.i]);
    const eligible=canComplete(sorted,m.names,[]) ? sorted : offers;
    const selected=[];
    for (const {name} of [...sorted,...board.filter(c=>c.out && m.names.includes(c.name))]){
      if(canComplete(eligible,m.names,[...selected,name])) selected.push(name);
      if(selected.length===3) break;
    }
    assert.equal(selected.length,3);
    const scores=selected.map(name=>pool.find(r=>r.name===name)).map(r=>r?pts(r):0);
    m.swaps+=m.names.length && selected.some(name=>!m.names.includes(name)) ? 1 : 0;
    m.short+=selected.some(name=>!active.has(name)) ? 1 : 0;
    m.paid=new Map(offers.filter(c=>selected.includes(c.name)).map(c=>[c.name,c.cost]));
    m.names=selected;
    m.captain+=scores[0];
    m.total+=sum(scores,x=>x)+scores[0];
  }
}
print('## Alternative prices and season-long teams\n');
print('Price test on active starters. Weekly alternatives retier the surviving field at the same proportions, breaking ties by opening order. For Episode N, the latest available rankings are PR N−2. Recent form adds up to three prior event scores plus only the ranking points published through N−2. This test prices new picks only. It does not force repricing of held teams.\n');
table(['Price basis','6 per start','4 per start','2 per start','6 per credit','4 per credit','2 per credit'],returns.map((t,i)=>
  [alternatives[i],...[6,4,2].map(k=>avg(t.get(k),v=>v)),...[6,4,2].map(k=>avg(t.get(k),v=>v/k))]));
print('Each simulated manager plays 41 weeks. The transfer test starts with the same opening prices, then uses recent form for new signings and keeps the original purchase price while a civilization is held. Replace inactive slots first where possible. In priority order, take the first three names that allow a legal team and double the first pick. The server’s same 12-credit, one-swap and inactive-slot rules apply. Ties use opening order. These are example strategies with information available at the time.\n');
table(['Price basis','Selection priority','Total','Per week','Captain bonus','Swaps','Weeks carrying inactive civs'],managers.map(m=>
  [m.dynamic?'Recent on acquisition':'Fixed',m.label,m.total,fixed(m.total/playable.length),m.captain,m.swaps,m.short]));
print('The last-three approach puts all three price groups in order, though cheap picks still earn more per credit. The one short-handed week followed a double elimination before Episode 41. A single historical season is insufficient to justify changing existing teams’ prices.\n');
print('## Weekly extremes\n');
table(['Episode','Starters','Moves >10','Old high','New leaders (cost)','New high','Best team','Legal teams'],weekly);
print('## Civilization totals\n');
table(['Civilization','Cost','Starts','Survival','Rank','Cities','Wonders','Eliminations','Total','Per start'],byCiv.map(({name,cost,games,points})=>
  [name,cost,games.length,count(games,r=>r.alive),sum(games,r=>fantasyPoints(r).rank),sum(games,r=>fantasyPoints(r).captures),sum(games,r=>3*r.wonders),sum(games,r=>4*r.kills),points,avg(games,pts)]));
print('## Evidence and limits\n');
print('Published rank orders, episode turn boundaries, map ownership and turn messages. '+sum(all,r=>r.wonders)+' wonder completions exclude Manhattan Project. '+sum(all,r=>r.kills)+' elimination credits required a final city loss and a matching capture message on that tile and turn. '+sum(weeks,w=>w.unknown.length)+' losses lacked that evidence. '+sum(weeks,w=>w.excluded)+' events involved a civilization without a city at the start and were excluded. A return to the map can restore eligibility in later weeks.\n');
print('The results describe a single historical season. Preseason favorites have less room to climb and surprise contenders can remain cheap. Price changes based on final results would give drafters information they could not have had.\n');
print('To reproduce with the frozen timeline and generated development profiles, run the two commands in `scripts/releases/fantasy-balance.mjs`.');
