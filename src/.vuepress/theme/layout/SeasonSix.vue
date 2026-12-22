<template>
  <section class="supporter-page lab six" :class="{'dashboard':section==='home'}">
    <header class="lab-header">
      <div class="lab-line lab-masthead">
        <div>
          <div class="lab-edition">Season 6, {{ week ? 'Week '+history.length : 'Preseason' }}{{ preview ? ', Rehearsal' : '' }}</div>
          <h1>{{ heading[0] }} <span>{{ heading[1] }}</span></h1>
          <p v-if="week">{{ section==='rank' ? 'Rank the field after Episode '+week.episode+'.' :
            section==='draft' ? 'Pick three civilizations for Episode '+week.target+'.' :
            section==='markets' ? 'Make free predictions and trade play credits.' :
            section==='record' ? 'Your season in picks, places and points.' :
            'Episode '+week.episode+' → '+week.target+', '+field.length+' civilizations in play' }}</p>
        </div>
        <div v-if="week && !['record','markets'].includes(section)" class="deadline">
          <template v-if="section==='home'">
            <b v-if="!concealed && weekProgress" class="week-progress" role="status">{{ weekProgress }}</b>
          </template>
          <template v-else><b>{{ section==='rank' ? week.status==='open' ? 'Voting closes' : 'Voting closed' : week.open ? 'Team locks' : 'Team locked' }}</b>
            {{ date(section==='rank'?week.closesAt:week.lock) }}</template>
        </div>
      </div>
    </header>
    <nav class="lab-navigation" aria-label="Cylinder Exchange">
      <router-link v-for="link in links" :key="link.id" :to="link.to" :aria-current="section===link.id?'page':undefined">
        <ReaderIcon v-if="link.id==='record'" name="profile" :size="18"/>{{ link.label }}
      </router-link>
    </nav>
    <div v-if="preview" class="sample"><ReaderIcon name="clock" :size="16"/> <span>Season 5 roster and results, Example dates, Rehearsal saves only</span>
      <router-link v-if="preview!=='1'" :to="path(section,preview==='2'?'2-final':'2')">{{ preview==='2'?'After rankings':'Before rankings' }}</router-link>
      <router-link :to="path(section,preview==='1'?'2':'1')">{{ preview==='1'?'Preview Week 2 →':'← Week 1' }}</router-link></div>
    <p v-if="error" role="alert">{{ error }} <button @click="reload">Reload</button></p>
    <template v-if="section==='markets'">
      <div v-if="concealed" class="supporter-panel">
        <h2>Markets hidden</h2><p>Questions can reveal what happened in the latest episode.</p>
        <button class="primary" @click="revealed=true">Show markets</button>
      </div>
      <WeeklyMarkets v-else key="markets" :preview="marketPreview" standalone>
        <router-link v-if="!preview" :to="{path:marketPath,query:{season:'6',view:'results'}}">Market results →</router-link>
      </WeeklyMarkets>
    </template>
    <p v-else-if="!data && !error" role="status">Checking the release schedule…</p>
    <div v-else-if="data && !week" class="supporter-panel">
      <h2>{{ data.waiting?'Season 6 is being prepared':'Waiting for the opening release' }}</h2>
      <p>{{ data.upcoming ? 'Next release, '+date(data.upcoming) : 'Rankings and fantasy open once the roster, release and next deadline are confirmed.' }}</p>
      <router-link :to="path('home','1')">Try the opening week rehearsal →</router-link>
    </div>
    <template v-else-if="week">
      <p v-if="message" class="lab-notice" role="status">{{ message }}</p>
      <div v-if="concealed" class="supporter-panel">
        <h2>Roster hidden</h2><p>This week can reveal eliminations and rankings.</p>
        <button class="primary" @click="revealed=true">Show this week</button>
      </div>
      <div v-else-if="section==='home'" class="week-grid">
        <section class="supporter-panel activities" aria-labelledby="activities-title">
          <h2 id="activities-title">This week</h2>
          <router-link v-for="activity in activities" :key="activity.id" :to="path(activity.id)" class="activity">
            <ExchangeGlyph :name="activity.id==='rank'?'rise':'crown'" />
            <span class="activity-copy">
              <strong>{{ activity.label }}</strong>
              <small>{{ activity.caption }}<template v-if="activity.optional && activity.open && !activity.done">, Optional</template></small>
              <ActivityDeadline v-if="activity.open" :at="activity.deadline" :label="activity.deadlineLabel"/>
            </span>
            <span class="activity-status" :class="{pending:activity.open && !activity.done,saved:activity.done}">
              <ReaderIcon v-if="activity.done" name="check" :size="14"/>
              {{ activity.done ? 'Saved' : activity.open ? 'To do' : 'Closed' }}
            </span>
            <ReaderIcon name="right" :size="16"/>
          </router-link>
        </section>
        <WeeklyMarkets :key="week.key" :target="week.target" :preview="marketPreview" compact @update="showMarkets">
          <router-link :to="path('markets')">Open Markets <ReaderIcon name="right" :size="16"/></router-link>
        </WeeklyMarkets>
        <LastWeek v-if="last" :row="last" :round="markets.previous" compact>
          <router-link :to="path('record')">Season record →</router-link>
        </LastWeek>
        <details class="supporter-panel schedule">
          <summary>Week {{ history.length }} schedule</summary>
          <div v-for="item in schedule" :key="item[0]" class="step">
            <ReaderIcon :name="item[1]<=data.now?'check':'clock'" :size="16"/><span>{{ item[0] }}</span><time>{{ date(item[1]) }}</time>
          </div>
        </details>
      </div>
      <template v-else-if="section==='draft'">
        <LastWeek v-if="last && last.scores" class="last-draft" :row="last" draft/>
        <SeasonDraft :key="week.key" :week="week" :busy="busy" :submit="submit" @dirty="dirty=$event"/>
      </template>
      <SeasonRanks v-else-if="section==='rank'" :key="week.key" :week="week" :busy="busy" :submit="submit" :previous="history.at(-2)?.mine || []" @dirty="dirty=$event"/>
      <section v-else class="supporter-panel">
        <h2>Season record</h2>
        <ExchangeRecord v-if="!preview" />
        <div class="lab-line stats">
          <div v-for="item in stats" :key="item[0]"><small>{{ item[0] }}</small><b>{{ item[1] }}</b></div>
        </div>
        <p>Ranking gaps show how many places your picks differed from each list on average. Lower is closer.</p>
        <article v-for="row in records" :key="row.key" class="past">
          <h3>Episode {{row.episode}} → {{row.target}}</h3>
          <p>{{ row.sample?'Sample team, ':'' }}{{ row.mine ? row.mine.length+' ranked' : 'No ballot' }}, {{ row.team.names.join(', ') || 'No fantasy team' }}{{row.team.captain?', Captain '+row.team.captain:''}}</p>
          <small v-if="row.scores">{{ row.scores.map(c=>c.name+' '+c.points+' pts').join(', ') }}{{ row.provisional?', Provisional':'' }}</small>
          <p v-if="row.gap">Community gap {{ format(row.gap.community?.average) }}, Power rankers gap {{ format(row.gap.official.average) }}</p>
          <details v-if="row.rows.length"><summary>Compare rankings</summary>
            <div class="compare"><b>Civilization</b><b>Mine</b><b>Readers</b><b>Rankers</b></div>
            <div v-for="c in row.rows" :key="c.name" class="compare">
              <span>{{ c.name }}</span><span>{{ (row.mine?.indexOf(c.name)??-1)+1 || '—' }}</span><span>{{ c.rank }}</span>
              <span>{{ row.official.find(r=>r.name===c.name)?.rank || '—' }}</span>
            </div>
          </details>
        </article>
      </section>
    </template>
    <footer><router-link :to="preview?path('home',false):marketPath">{{ preview?'Back to Season 6':'Back to the Exchange' }}</router-link></footer>
  </section>
</template>
<script setup>
import {computed,inject,onMounted,onBeforeUnmount,ref,shallowRef,watch} from 'vue';
import {useRoute,useRouter} from 'vue-router';
import {marketPath} from '../components/communitySeason/week.mjs';
import {useReaderSession} from '../components/labs/readerSession.mjs';
import {distanceSummary,rankDistance} from '../components/labs/rankDistance.mjs';
import WeeklyMarkets from '../components/market/WeeklyMarkets.vue';
import LastWeek from '../components/labs/LastWeek.vue';
import ActivityDeadline from '../components/labs/ActivityDeadline.vue';
import SeasonDraft from '../components/labs/SeasonDraft.vue';
import SeasonRanks from '../components/labs/SeasonRanks.vue';
import ReaderIcon from '../components/albums/ReaderIcon.vue';
import ExchangeRecord from '../components/market/ExchangeRecord.vue';
import ExchangeGlyph from '../components/market/ExchangeGlyph.vue';
import '../components/supporters/supporterPages.css';
import '../components/labs/labs.css';

const props=defineProps({layout:String});
const store=useReaderSession(),route=useRoute(),router=useRouter(),spoilers=inject('spoilers');
const preview=['1','2','2-final'].includes(route.query.preview)?route.query.preview:undefined;
const markets=shallowRef({});
const marketPreview = preview==='2-final'?'2':preview;
const section=computed(()=>props.layout==='MyPowerRankings'?'rank':props.layout==='CommunitySeason'?
  route.query.activity==='profile'?'record':'draft':route.query.view==='markets'?'markets':'home');
const heading=computed(()=>({rank:['Power','Rankings'],draft:['Fantasy','Draft'],home:['Cylinder','Exchange'],markets:['Weekly','Markets'],record:['My','Season']})[section.value]);
function path(id,sample=preview) {
  return {path:id==='rank'?'/labs/my-power-rankings/':id==='draft'||id==='record'?'/labs/community-season/':marketPath,
    query:{season:'6',preview:sample||undefined,activity:id==='draft'?'fantasy':id==='record'?'profile':undefined,view:id==='markets'?'markets':undefined}};
}
const links=[['home','This Week'],['markets','Markets'],['rank','Rankings'],['draft','Fantasy'],['record','My record']]
  .map(([id,label])=>({id,label,to:path(id)}));
const data=shallowRef(),error=ref(''),message=ref(''),busy=ref(false),dirty=ref(false),revealed=ref(false);
function showMarkets(state) {
  if (markets.value.total==null && route.hash==='#markets') {
    requestAnimationFrame(()=>document.getElementById('markets')?.scrollIntoView());
  }
  markets.value=state;
}
const history=computed(()=>data.value?.history || []);
const week=computed(()=>history.value.at(-1));
const field=computed(()=>week.value.board.filter(c=>!c.out));
const concealed=computed(()=>!spoilers.ready || (!preview && spoilers.hidden && !revealed.value));
const date=time=>new Date(time).toLocaleString('en-US',{timeZone:'UTC',month:'short',day:'numeric',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})+' UTC';
const schedule=computed(()=>{
  const {episode,start,closesAt,lock}=week.value;
  const marketLock=markets.value.cutoff;
  return [
    ['Episode '+episode+' released',start],
    ['Community rankings close',closesAt],
    [marketLock===lock ? 'Fantasy and markets lock' : 'Fantasy teams lock',lock],
    ...(Number.isFinite(marketLock) && marketLock!==lock ? [['Markets lock',marketLock]] : []),
  ].sort((a,b)=>a[1]-b[1]);
});
const activities=computed(()=>{
  const {mine,team,status,open,draft,closesAt,lock}=week.value;
  return [
    {id:'rank',label:'Power rankings',done:!!mine,open:status==='open',deadline:closesAt,deadlineLabel:'Closes',
      caption:mine ? mine.length+' civilizations ranked' :
        status==='closed' ? 'View standings' : draft ? 'Finish your draft' : 'Rank all '+field.value.length+' civilizations'},
    {id:'draft',label:'Fantasy draft',done:!!team.captain,open,optional:true,deadline:lock,deadlineLabel:'Locks',
      caption:team.captain ? 'Captain, '+team.captain :
        !open ? 'View team' : team.names.length ? 'Choose a captain' : 'Pick three civilizations'},
  ];
});
const weekProgress=computed(()=>{
  const pending=activities.value.filter(activity=>activity.open && !activity.done);
  const picksLeft=markets.value.open && markets.value.count<markets.value.total;
  const left=pending.length+Number(!!picksLeft);
  if (!left) return markets.value.total===undefined ? '' : 'You’re caught up';
  return left+' '+(left===1?'activity':'activities')+' left'+(pending.some(activity=>activity.optional)?', 1 optional':'');
});
const records=computed(()=>history.value.map(row=>({...row,gap:rankDistance(row.mine,row.official,row.rows)})).reverse());
const last=computed(()=>records.value[1]);
const format=n=>n==null?'—':n.toFixed(2);
const stats=computed(()=>{
  const avg=distanceSummary(records.value.map(row=>row.gap));
  return [['Fantasy points',records.value.reduce((sum,r)=>sum+(r.scores?.reduce((n,c)=>n+c.points,0)??0),0)],
    ['Ballots',records.value.filter(r=>r.mine).length],['Community gap',format(avg.community.average)],['Power rankers gap',format(avg.official.average)]];
});
let timer,active=true;
async function load(change) {
  if (busy.value) return false;
  busy.value=true;
  try {
    const {result,conflict}=await store.submit('season-six.json'+(preview?'?preview='+preview:''),change);
    if (!active) return false;
    if (!change && dirty.value && week.value?.key===result.history?.at(-1)?.key &&
        week.value?.revision!==result.history?.at(-1)?.revision) {
      error.value='Your entry changed elsewhere. Reload to see that version.';
      return false;
    }
    data.value=result;
    error.value=conflict?'The deadline, saved entry or draft prices changed. Review the latest version.':'';
    if (change && !conflict || week.value?.status==='closed' && section.value==='rank') dirty.value=false;
    return !conflict;
  } catch {
    error.value=change?'Couldn’t confirm this save. Check your choices and retry.':'Couldn’t load the Season 6 schedule.';
    return false;
  } finally {
    busy.value=false;
    if (active) {
      clearTimeout(timer);
      const until=scheduleTimes().filter(t=>t>data.value?.now).map(t=>t-data.value.now+100);
      timer=setTimeout(refresh,Math.min(60000,...until));
    }
  }
}
function scheduleTimes(){return [week.value?.lock,week.value?.closesAt,data.value?.upcoming];}
async function submit(action) {
  message.value='';
  const ok=await load({...action,key:week.value.key,revision:week.value.revision});
  if(ok && action.type!=='ballot') message.value=action.type==='team'?'Team saved for Episode '+week.value.target+'.':'Private draft saved.';
  return ok;
}
function reload(){dirty.value=false;load();}
function refresh(){if(!document.hidden)load();}
function unload(e){if(dirty.value){e.preventDefault();e.returnValue='';}}
const remove=router.beforeEach(()=>!dirty.value || window.confirm('Leave without saving your changes?'));
watch(section,()=>{dirty.value=false;message.value='';markets.value={};});
watch(()=>week.value?.key,()=>{revealed.value=false;dirty.value=false;message.value='';});
onMounted(()=>{load();window.addEventListener('focus',refresh);window.addEventListener('beforeunload',unload);});
onBeforeUnmount(()=>{active=false;clearTimeout(timer);remove();window.removeEventListener('focus',refresh);window.removeEventListener('beforeunload',unload);});
</script>
<style scoped>
.six {--rank-mint:var(--field-label-color);}
.lab-navigation,.lab-navigation a,.sample,.step {display:flex;align-items:center;gap:.6rem;}
.lab-navigation {gap:1.65rem;}
.lab-navigation a {min-height:3.2rem;border-bottom:3px solid transparent;font-weight:700;color:var(--color-text-muted);}
.lab-navigation a:last-child {margin-left:auto;}
.lab-navigation a[aria-current] {color:var(--field-label-color);border-color:var(--accent-color);}
.deadline {color:#ffecbf;text-align:right;}
.deadline b,.stats b {display:block;font-size:1.25rem;}
.sample {font-size:.91rem;color:var(--color-text-muted);margin-bottom:1rem;}
.sample svg {flex:none;}
.sample {display:flex;}
.sample span {flex:1;}
.sample a + a {margin-left:.6rem;}
.sample a {margin-left:auto;font-weight:700;}
.deadline a {color:inherit;}
.last-draft {margin-bottom:1rem;}
.dashboard {padding-bottom:1.2rem;}
.dashboard .lab-masthead {padding:.8rem 1.15rem;gap:.55rem 1rem;}
.dashboard .lab-header h1 {font-size:clamp(1.65rem,3.9cqi,2.35rem);margin:.16rem 0 .25rem;}
.dashboard .lab-navigation {margin-bottom:.7rem;gap:clamp(.6rem,3cqi,1.65rem);}
.dashboard .lab-navigation a {min-height:2.75rem;}
.dashboard .deadline b {font-size:.93rem;}
.dashboard .week-progress {margin:0;}
.dashboard .sample {font-size:.82rem;margin-bottom:.75rem;}
.week-grid {
  display:grid;
  grid-template-columns:minmax(15rem,.8fr) minmax(0,1.7fr);
  grid-template-areas:"activities markets" "recap markets" "schedule markets";
  grid-template-rows:auto auto 1fr;
  gap:.75rem 1rem;align-items:start;
}
.week-grid :deep(.weekly-markets) {grid-area:markets;}
.week-grid :deep(.recap) {grid-area:recap;}
.lab .activities,.lab .schedule {padding:0 .85rem;}
.activities {grid-area:activities;}
.activities h2 {font-size:1.05rem;margin:.66rem 0 .45rem;}
.lab .activity {
  display:grid;grid-template-columns:auto minmax(0,1fr) auto auto;gap:.5rem;
  align-items:center;min-height:3.65rem;padding:.55rem 0;border-top:var(--lab-rule);
  text-decoration:none;color:inherit;
}
.activity:hover strong {color:var(--field-label-color);}
.activity svg {color:var(--field-label-color);}
.activity svg:first-child {width:1.15rem;}
.activity-copy {display:grid;line-height:1.25;gap:.16rem;}
.activity-copy small {font-size:.79rem;}
.activity-status {
  display:flex;align-items:center;gap:.2rem;font-size:.75rem;color:var(--color-text-muted);white-space:nowrap;
}
.activity-status.pending {
  padding:.13rem .38rem;border-radius:.3rem;background:var(--lab-soft);color:var(--field-label-color);font-weight:700;
}
.activity-status.saved svg {color:var(--field-label-color);}
.activity-copy :deep(.activity-deadline) {color:var(--field-label-color);}
.schedule {grid-area:schedule;}
.lab .schedule > summary {min-height:44px;font-size:.92rem;}
.step {border-top:var(--lab-rule);padding:.45rem 0;font-size:.85rem;}
.step svg {color:var(--field-label-color);}
.step time {margin-left:auto;text-align:right;font-variant-numeric:tabular-nums;}
footer {padding:1.1rem 0;}
.past {padding-top:1rem;margin-top:1rem;border-top:var(--lab-rule);}
.compare {display:grid;grid-template-columns:2fr repeat(3,1fr);gap:.5rem;text-align:right;border-top:var(--lab-rule);padding:.5rem 0;font-size:.9rem;}
.compare :first-child {text-align:left;}
@container lab (max-width:48rem){
 .week-grid {grid-template-columns:minmax(0,1fr);grid-template-areas:"activities" "markets" "recap" "schedule";grid-template-rows:auto;}
 .dashboard .lab-navigation {gap:clamp(.24rem,2cqi,.75rem);}
 .dashboard .lab-masthead {padding:.65rem .8rem;}
 .dashboard .sample {margin-bottom:.55rem;}
 .activity-copy small {font-size:.78rem;}
}
@container lab (max-width:43rem){
 .sample {font-size:.8rem;line-height:1.35;}
 .sample svg,.lab-navigation a:last-child svg {display:none;}
 .sample {flex-wrap:wrap;}
 .sample span {flex-basis:100%;}
 .sample a:first-of-type {margin-left:0;}
 .sample a {text-align:right;}
 .lab-navigation {gap:clamp(.3rem,2.3cqi,.9rem);font-size:clamp(.72rem,3.55cqi,.94rem);flex-wrap:wrap;}
 .lab-navigation a:last-child {gap:.2rem;}
 .deadline {text-align:left;font-size:.86rem;}
 .deadline b {display:inline;font-size:inherit;margin-right:.35rem;}
 .deadline a {display:inline-block;}
 .lab .lab-masthead {gap:.5rem;}
 .step {display:grid;grid-template-columns:auto 1fr;}
 .step time {grid-column:2;margin:0;text-align:left;font-size:.86rem;}
 .compare {font-size:.78rem;}
}
</style>
