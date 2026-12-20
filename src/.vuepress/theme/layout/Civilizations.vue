<template>
  <div class="histories" :class="{directory: !profile}" :key="$page.path">
    <AlbumsNav compact label="History navigation" :archive="backLink" :related="mapReturn || votingReturn ? directoryLink : null" />
    <template v-if="profile">
      <header class="identity">
        <span class="crest" aria-hidden="true" :style="emblem(profile)">{{ profile.emblem ? '' : initials(profile.name) }}</span>
        <div>
          <p class="kicker">{{ edition.navLabel }}</p>
          <h1>{{ profile.name }}</h1>
          <p class="credit">Led by {{ profile.leader }} · Created by {{ profile.author }}</p>
        </div>
      </header>
      <nav class="summary" aria-label="History sections">
        <a href="#appearances"><strong>{{ profile.episodeCount }}</strong> {{ unit }}{{ profile.episodeCount === 1 ? '' : 's' }} with mentions</a>
        <a v-if="profile.ranks.length" href="#history"><strong>#{{ bestRank }}</strong> best recorded rank</a>
        <router-link v-if="votingReplay" :to="votingReplay">Voting replay</router-link>
      </nav>
      <div v-if="profile.ranks.length || hasTerritory" id="history" class="charts">
        <HistoryChart v-if="profile.ranks.length" :rows="profile.ranks" ranking />
        <TerritoryHistory v-if="hasTerritory" :profile="profile" />
      </div>
      <section id="appearances">
        <div class="section-head">
          <h2>{{ unit }} mentions</h2>
          <button v-if="profile.appearances.length > 1" class="sort" @click="reverse = !reverse">
            {{ reverse ? 'Oldest first ↑' : 'Newest first ↓' }}
          </button>
        </div>
        <p class="explanation">Scenes matched by name in titles, narration and reports. Mentions can include references to earlier events.</p>
        <details v-for="entry in ordered" :key="entry.path">
          <summary>
            <strong v-if="$spoilers.warns(entry.path)">{{ unit }} {{ entry.number }}{{ entry.part ? ' · Part ' + entry.part : '' }}<SpoilerBadge placement="text" /></strong>
            <strong v-else class="spoiler-preview">{{ entry.title }}</strong>
            <span>{{ entry.scenes.length }} {{ entry.scenes.length === 1 ? 'scene' : 'scenes' }}</span>
          </summary>
          <div class="scene-links">
            <router-link v-for="scene in entry.scenes" :key="scene.number" :to="entry.path + '#scene-' + scene.number">
              <template v-if="$spoilers.warns(entry.path)">Scene {{ scene.number }}<SpoilerBadge placement="inset" /></template>
              <template v-else><b>{{ scene.number }}</b> <span class="spoiler-preview">{{ scene.title || 'Scene ' + scene.number }}</span></template>
            </router-link>
          </div>
        </details>
        <p v-if="!ordered.length">No published mentions found yet.</p>
      </section>
    </template>
    <template v-else>
      <header class="frieze">
        <p class="kicker">
          <svg viewBox="0 0 32 28" aria-hidden="true"><path d="M16 0 0 8h32zM4 10h5v12H4zm9.5 0h5v12h-5zm9.5 0h5v12h-5zM1 24h30v4H1z"/></svg>
          Civ Battle Royale
        </p>
        <h1>Civilization <span>Histories</span></h1>
        <p class="credit">Find a civilization or leader to explore their history across the season.</p>
      </header>
      <nav class="seasons" aria-label="Choose an edition">
        <router-link v-for="item in editions" :key="item.id" :to="directory(item)"
          :aria-current="item.id === edition.id ? 'page' : null">{{ item.navLabel.replace(/^CBRX? /, '') }}</router-link>
      </nav>
      <div class="section-head directory-head">
        <h2>{{ edition.title }} <span class="count" role="status">{{ filtered.length }} {{ filtered.length === 1 ? 'civilization' : 'civilizations' }}</span></h2>
        <label class="directory-search">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6.5 6.5"/></svg>
          <input type="search" v-model="query" aria-label="Find a civilization or leader" placeholder="Find a civilization or leader" />
        </label>
      </div>
      <ul class="roster">
        <li v-for="civ in filtered" :key="civ.path">
          <router-link :to="civ.path" class="civ">
            <span class="crest" aria-hidden="true" :style="emblem(civ)">{{ civ.emblem ? '' : initials(civ.name) }}</span>
            <span><strong>{{ civ.name }}</strong><small>{{ civ.leader }}</small></span>
            <SpoilerBadge placement="inset" label="Full season history may contain spoilers" />
          </router-link>
        </li>
      </ul>
      <p v-if="!filtered.length" role="status">No matches in {{ edition.navLabel }}. <button class="sort" @click="query = ''">Clear search</button></p>
    </template>
  </div>
</template>

<script>
import { votingRegionLink } from '../../../shared/votingSeasons.mjs';
import { mapReturnLink, plainClick } from '../components/community/official/mapReturn.mjs';
import mapConfig from '../../../shared/officialMapConfig.json' with { type: 'json' };
import { editions, getEdition } from '../../data/editions.js';
import { normalizeName } from '../../data/historyLinks.mjs';
import { rosterEmblem } from '../components/voting/rosterEmblem.js';
import AlbumsNav from '../components/albums/AlbumsNav.vue';
import TerritoryHistory from '../components/history/TerritoryHistory.vue';
import HistoryChart from '../components/history/HistoryChart.vue';

export default {
  components: { AlbumsNav, HistoryChart, TerritoryHistory },
  data: () => ({ query: '', reverse: false, mapReturn: null, votingReturn:null }),
  mounted() { this.readMapReturn(); },
  computed: {
    editions() { return editions.filter(item => item.competitors?.length); },
    edition() { return getEdition(this.$page.frontmatter.seasonId); },
    profile() { return this.$page.frontmatter.profile; },
    directoryLink() {
      return { to: this.directory(this.edition), label: this.edition.navLabel + ' civilizations' };
    },
    votingReplay() { return votingRegionLink(this.edition.id, this.profile?.emblem); },
    backLink() {
      if (this.votingReturn) return { to:this.votingReturn, label:'Back to voting results', onClick:this.backToResults };
      if (this.mapReturn) return {
        to: this.mapReturn.to, protectedMap:true, label: 'Back to map · Turn ' + this.mapReturn.turn, onClick: this.returnToMap,
      };
      if (this.profile) return this.directoryLink;
      return { to: { path: '/albums/', query: { edition: this.edition.id } }, label: this.edition.navLabel + ' albums' };
    },
    hasTerritory() { return mapConfig.enabled && this.edition.id === 's5'; },
    unit() { return this.edition.id === 'mk2' ? 'Part' : 'Episode'; },
    bestRank() { return Math.min(...this.profile.ranks.map(row => row.rank)); },
    ordered() {
      const list = this.profile.appearances;
      return this.reverse ? [...list].reverse() : list;
    },
    filtered() {
      const query = normalizeName(this.query);
      return this.$page.frontmatter.roster.map((item, i) => ({ ...item, leader: this.edition.competitors[i].leader }))
        .filter(civ => normalizeName(civ.name + ' ' + civ.leader).includes(query))
        .sort((a,b) => a.name.localeCompare(b.name, 'en'));
    },
  },
  watch: {
    '$page.path'() { this.reverse = false; this.query = ''; this.readMapReturn(); },
  },
  methods: {
    readMapReturn() {
      const from = window.history.state?.back;
      this.votingReturn = this.votingReplay && from?.split(/[?#]/)[0] === this.votingReplay.path ? from : null;
      this.mapReturn = mapReturnLink(this.$route, window.history.state);
    },
    backToResults(event) {
      if (!plainClick(event) || window.history.state?.back !== this.votingReturn) return;
      event.preventDefault();
      this.$router.back();
    },
    returnToMap(event) {
      if (!plainClick(event) || !this.mapReturn.origin || window.history.state?.back !== this.mapReturn.origin) return;
      event.preventDefault();
      this.$router.back();
    },
    directory(edition) { return '/civilizations/' + edition.id + '/'; },
    initials(name) { return name.replace(/^The /, '').split(/[- ]/).slice(0, 2).map(w => w[0]).join(''); },
    emblem(civ) { return civ.emblem ? rosterEmblem(...civ.emblem) : null; },
  },
};
</script>

<style scoped>
.histories { max-width:1140px; margin:auto; padding:clamp(1rem,4vw,3.5rem) 1.15rem 3rem; color:var(--page-text-color); }
.histories * { box-sizing:border-box; }
.charts :deep(.history-chart) { margin-bottom:0; }
header, section, .charts, .seasons { margin-bottom:2rem; }
h1, h2, p { margin:0; }
h1 { font-size:clamp(2.35rem,6vw,4.3rem); line-height:1.07; letter-spacing:-.035em; overflow-wrap:anywhere; }
h2 { font-size:clamp(1.4rem,3vw,2rem); line-height:1.25; }
.kicker { color:var(--field-label-color); font-size:.8rem; font-weight:800; text-transform:uppercase; letter-spacing:.13em; margin-bottom:.55rem; }
.credit, .explanation, small, .count { color:var(--panel-muted-color); line-height:1.5; }
.credit { margin-top:.75rem; font-size:1.1rem; }
.seasons, .summary, .section-head, .identity, .civ { display:flex; align-items:center; }
.seasons, .summary { flex-wrap:wrap; gap:.5rem; }
a { text-decoration:none; color:inherit; }
.seasons a, .sort, input { background:var(--panel-bg-color); color:var(--panel-text-color); border:1px solid var(--panel-border-color); border-radius:.6rem; padding:.68rem 1rem; font:inherit; }
.seasons a, .sort, summary { cursor:pointer; font-weight:700; }
.seasons [aria-current=page] { color:#171717; background:var(--accent-color); border-color:var(--accent-color); }
input { width:min(100%,20rem); }
input::placeholder { color:var(--panel-muted-color); }
.section-head { justify-content:space-between; gap:.8rem; flex-wrap:wrap; margin-bottom:.75rem; }
.directory-head { margin-bottom:1.25rem; }
.count { font-size:1rem; font-weight:400; display:inline-block; margin-left:.5rem; }
.roster, .charts, .scene-links { display:grid; gap:1rem; }
.roster { padding:0; list-style:none; grid-template-columns:repeat(auto-fill,minmax(min(100%,245px),1fr)); }
.civ { height:100%; border-radius:.85rem; border:1px solid var(--panel-border-color); background:var(--panel-bg-color); }
.civ { gap:.85rem; padding:1rem; }
.crest { flex:none; display:grid; place-items:center; width:3.2rem; aspect-ratio:1; border-radius:50%; background-color:var(--panel-bg-soft-color); box-shadow:0 0 0 1px var(--panel-border-color); font-size:1.12rem; color:var(--field-label-color); font-weight:800; }
.civ > span:nth-child(2), .identity > div { min-width:0; overflow-wrap:anywhere; }
.civ strong { font-size:1.08rem; overflow-wrap:anywhere; }
small { display:block; overflow-wrap:anywhere; margin-top:.12rem; font-size:.94rem; }
.histories:not(.directory) {
  --edge:color-mix(in srgb,var(--meta-value-color) 30%,var(--panel-border-color));
  --gutter:clamp(1rem,2.7vw,1.9rem);
  padding-block-start:1.5rem;
  hyphens:none;
}
.identity {
  gap:clamp(1rem,2.3vw,1.55rem);
  margin-bottom:0;
  padding:var(--gutter);
  background:linear-gradient(112deg,#1b2337 10%,#392c46 62%,#654057);
  border:1px solid #a78a56;
  border-radius:1rem 1rem 0 0;
  color:#fff8ec;
}
.identity .crest {
  width:clamp(4.4rem,9vw,6.6rem);
  box-shadow:0 0 0 1px #e3bd74;
  font-size:1.9rem;
}
.identity .kicker { color:#ffdc97; margin-bottom:.4rem; }
.identity h1 { font-size:clamp(2.1rem,4.7vw,3.45rem); color:inherit; text-wrap:balance; }
.identity .credit { margin-top:.5rem; font-size:1.03rem; color:#f2e9eb; }
.summary {
  gap:.3rem clamp(1rem,3vw,2.2rem);
  margin-bottom:1.25rem;
  padding:.45rem var(--gutter);
  border:1px solid var(--edge);
  border-top:none;
  border-radius:0 0 1rem 1rem;
  background:var(--panel-bg-color);
}
.summary a { display:flex; align-items:center; gap:.4rem; min-height:44px; font-size:1rem; }
.summary a:last-child:not(:has(strong)) { margin-left:auto; font-weight:700; color:var(--meta-value-color); }
.summary strong { color:var(--meta-value-color); font-size:1.2rem; }
.charts { grid-template-columns:repeat(auto-fit,minmax(min(100%,330px),1fr)); }
.explanation { margin-bottom:1rem; text-wrap:pretty; color:var(--color-text-muted); }
#appearances .section-head { margin-bottom:.45rem; }
.sort { border-color:var(--edge); min-height:44px; color:var(--meta-value-color); }
details {
  margin-bottom:.56rem;
  border:1px solid var(--panel-border-color);
  border-radius:.7rem;
  background:var(--panel-bg-color);
}
details[open], details:has(summary:hover) { border-color:var(--edge); }
summary {
  display:flex; gap:.85rem; align-items:center;
  list-style:none; border-radius:inherit;
  min-height:3.5rem; padding:.72rem 1.1rem; line-height:1.35;
}
summary::-webkit-details-marker { display:none; }
summary::before {
  content:""; flex:none; width:.5rem; height:.5rem;
  border:solid var(--meta-value-color); border-width:0 3px 3px 0;
  transform:rotate(-45deg);
}
details[open] summary::before { transform:translateY(-2px) rotate(45deg); }
summary strong { display:flex; align-items:center; gap:.65rem; min-width:0; overflow-wrap:anywhere; color:var(--panel-text-color); }
summary strong :deep(.spoiler-badge) { position:relative; inset:auto; --spoiler-size:18px; }
details[open] summary strong, summary:hover strong { color:var(--meta-value-color); }
summary > span { flex:none; margin-left:auto; font-size:.94rem; color:var(--color-text-muted); font-weight:400; }
.scene-links {
  padding:0 1rem 1rem; grid-template-columns:repeat(auto-fill,minmax(min(100%,220px),1fr)); gap:.6rem;
}
.scene-links a {
  display:flex; align-items:center; gap:.65rem;
  overflow-wrap:anywhere;
  min-height:44px; padding:.65rem .8rem;
  background:var(--panel-bg-soft-color);
  border:1px solid var(--edge);
  border-radius:.54rem;
}
.scene-links a :deep(.spoiler-badge) { position:relative; inset:auto; margin-left:auto; --spoiler-size:18px; }
.scene-links b { color:var(--meta-value-color); }
:is(.civ,.seasons a,.scene-links a,.sort):hover { border-color:var(--field-label-color); }
.summary a:hover { text-decoration:underline; }
:focus-visible { outline:3px solid var(--field-label-color); outline-offset:3px; }
@media(max-width:650px) {
  .directory-head input { width:100%; }
  .histories:not(.directory) { padding:1rem .92rem 2rem; }
  .identity { padding:1.12rem .95rem; gap:.8rem; }
  .identity .crest { width:clamp(3.2rem,15vw,4.4rem); }
  .identity .credit { font-size:.94rem; line-height:1.4; }
  .summary { gap:0 .9rem; padding:.4rem .84rem; }
  .summary a { font-size:.92rem; }
  .summary strong { font-size:1.05rem; }
  summary { padding:.74rem .78rem; gap:.72rem; }
  summary > span { font-size:.85rem; }
  .scene-links { padding:0 .72rem .72rem; }
  #appearances h2 { font-size:1.32rem; }
  .sort { font-size:.9rem; padding-inline:.65rem; }
  #appearances .section-head { gap:.4rem; }
  .seasons a { padding:.6rem .8rem; }
}

/* Civilization directory, separate from the individual history pages. */
.directory { --gilt:color-mix(in srgb,var(--field-label-color) 44%,var(--panel-bg-color)); padding-top:1.35rem; }
.directory .frieze {
  position:relative; overflow:hidden; isolation:isolate;
  background:linear-gradient(105deg,#251e33,#402941 58%,#654052);
  color:#fff9ec; padding:1.55rem 1.88rem; border-radius:.82rem .82rem 0 0;
  border:1px solid #aa8852; border-bottom:0; margin-bottom:0;
}
.frieze::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  background: url("../components/history/palmette.svg") right center / 6.25rem auto repeat;
  mask-image: linear-gradient(90deg, transparent 5%, #0002 46%, #000 89%);
}

.frieze .kicker { display:flex; align-items:center; gap:.5rem; color:#ffdb98; margin-bottom:.52rem; font-size:.75rem; }
.frieze .kicker svg { width:1.38rem; height:1.25rem; fill:currentColor; }
.frieze h1 { font-size:clamp(2.35rem,4.8vw,3.55rem); letter-spacing:-.032em; line-height:1.03; color:inherit; padding:0; }
.frieze h1 span { color:#ffdb98; }
.frieze .credit { color:#f3e8ee; font-size:1.06rem; margin-top:.52rem; }
.directory .seasons {
  display:grid; grid-template-columns:repeat(6,minmax(0,1fr)); padding:.35rem; gap:.25rem;
  background:var(--panel-bg-color); border:1px solid var(--gilt); border-radius:0 0 .82rem .82rem; margin-bottom:1.45rem;
}
.directory .seasons a {
  min-height:2.75rem; display:grid; place-items:center; text-align:center; padding:.25rem;
  border:0; border-radius:.44rem; color:var(--panel-text-color); font-size:1rem;
}
.directory .seasons a:hover { background:var(--panel-bg-soft-color); color:var(--field-label-color); }
.directory .seasons [aria-current=page] { color:#21171d; background:var(--accent-color); }
.directory .directory-head { margin-bottom:.88rem; }
.directory-head h2 { display:flex; align-items:center; gap:.85rem; }
.directory-head .count { margin-left:0; font-size:1rem; }
.directory-search {
  display:flex; align-items:center; gap:.58rem; width:min(100%,22rem); min-height:2.85rem;
  background:var(--panel-bg-elevated-color); border:1px solid var(--panel-border-color); border-radius:.55rem;
  color:var(--field-label-color); padding:0 .86rem;
}
.directory-search:focus-within { border-color:var(--field-label-color); }
.directory-search svg { flex:none; width:1.16rem; height:1.16rem; stroke:currentColor; fill:none; stroke-width:3; }
.directory-search input { width:100%; min-width:0; padding:0; min-height:2.6rem; border:0; background:none; outline:none; }
.directory .roster {
  gap:1px; margin:0; border:1px solid var(--panel-border-color);
  background:var(--panel-bg-soft-color); border-radius:.8rem; overflow:hidden;
}
.directory .roster:empty { display:none; }
.directory .roster li { background:var(--panel-bg-color); box-shadow:0 0 0 1px var(--panel-border-color); }
.directory .civ {
  padding:.85rem 1rem; gap:.87rem; border-radius:0; border:0;
  color:var(--panel-text-color); min-height:4.88rem;
}
.directory .civ strong { color:inherit; font-size:1.12rem; }
.directory :is(.civ small,.count), .directory-search input::placeholder {
  color:color-mix(in srgb, var(--panel-text-color) 75%, var(--panel-bg-color));
}
.directory .civ small { line-height:1.28; margin-top:.18rem; font-size:.94rem; }
.directory .crest { width:2.92rem; box-shadow:0 0 0 1px #b18e50; }
.directory .civ:after {
  content:""; margin-left:auto; margin-right:.3rem; flex:none; transform:rotate(45deg);
  width:.48rem; height:.48rem; border:solid var(--gilt); border-width:2px 2px 0 0;
}
.directory .civ:has(.spoiler-badge):after { content:none; }
.directory .civ > :deep(.spoiler-badge) { position:relative; inset:auto; margin-left:auto; --spoiler-size:1.28rem; }
.directory .civ:is(:hover,:focus-visible) {
  background:color-mix(in srgb,var(--panel-bg-color) 91%,var(--field-label-color)); color:var(--field-label-color);
}
.directory .civ:focus-visible, .directory .seasons a:focus-visible { outline-offset:-3px; }
@media(max-width:650px) {
  .histories.directory { padding:1rem .95rem 2rem; }

  .frieze .kicker { font-size:.7rem; margin-bottom:.39rem; }
  .frieze .credit { display:none; }
  .directory .seasons { grid-template-columns:repeat(3,minmax(0,1fr)); margin-bottom:1.25rem; gap:.1rem; }
  .directory .seasons a { font-size:.96rem; }
  .directory .directory-head { gap:.68rem; margin-bottom:.78rem; }
  .directory-head h2 { width:100%; justify-content:space-between; }
  .directory-search { width:100%; }
  .directory .civ { padding:.68rem .98rem; min-height:4.3rem; }
  .directory .crest { width:2.8rem; }
  .directory .civ:after { border-color:var(--field-label-color); }
}

.directory .frieze .credit { max-width: 54%; hyphens: none; text-wrap: balance; }
@media (min-width: 651px) and (max-width: 950px) {
  .frieze h1 { font-size: clamp(2rem, 4.45vw, 3rem); }
  .directory .frieze { padding: 1.3rem 1.45rem; }
  .directory .frieze .credit { max-width: 52%; font-size: .98rem; }
}
@media (max-width: 650px) {
  .directory .frieze { padding: 1.03rem 1rem; }
  .directory .frieze::before {
    background-size: 4.6875rem auto;
    mask-image: linear-gradient(90deg, transparent 13%, #0002 46%, #000 86%);
  }
  .directory .frieze h1 { line-height: .99; font-size: clamp(1.7rem, 8.2vw, 2.3rem); }
  .directory .frieze h1 span { display: block; }
  .directory .frieze .kicker { font-size: clamp(.61rem, 2.68vw, .72rem); gap: .37rem; }
  .directory .seasons { margin-bottom: 1rem; }
  .directory .civ { padding-block: .58rem; }
}
</style>
