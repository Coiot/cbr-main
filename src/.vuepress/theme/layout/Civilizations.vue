<template>
  <div class="histories" :key="$page.path">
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
        <router-link v-if="votingReplay" :to="votingReplay">Voting replay →</router-link>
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
      <header>
        <p class="kicker">Civ Battle Royale</p>
        <h1>Civilization Histories</h1>
        <p class="credit">Find a civilization or leader to explore their history across the season.</p>
      </header>
      <nav class="seasons" aria-label="Choose an edition">
        <router-link v-for="item in editions" :key="item.id" :to="directory(item)"
          :aria-current="item.id === edition.id ? 'page' : null">{{ item.navLabel.replace(/^CBRX? /, '') }}</router-link>
      </nav>
      <div class="section-head directory-head">
        <h2>{{ edition.title }} <span class="count" role="status">{{ filtered.length }} {{ filtered.length === 1 ? 'civilization' : 'civilizations' }}</span></h2>
        <input type="search" v-model="query" aria-label="Find a civilization or leader" placeholder="Find a civilization or leader" />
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
.identity { gap:clamp(1rem,3vw,1.75rem); margin-bottom:1.25rem; }
.identity .crest { width:clamp(4.5rem,11vw,8rem); font-size:2rem; }
.summary { margin-bottom:1.8rem; gap:1.5rem; padding-block:1rem; border-block:1px solid var(--panel-border-color); }
.summary strong { color:var(--field-label-color); font-size:1.2rem; }
.charts { grid-template-columns:repeat(auto-fit,minmax(min(100%,330px),1fr)); }
.explanation { margin-bottom:1.15rem; }
details { border-top:1px solid var(--panel-border-color); }
summary { padding:1rem .15rem; line-height:1.5; }
summary span { float:right; color:var(--panel-muted-color); font-weight:400; }
.scene-links { padding-bottom:1rem; grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr)); gap:.5rem; }
.scene-links a { padding:.65rem; border:1px solid var(--panel-border-color); background:var(--panel-bg-color); border-radius:.45rem; }
.scene-links b { color:var(--field-label-color); margin-right:.4rem; }
:is(.civ,.seasons a,.scene-links a,.sort):hover { border-color:var(--field-label-color); }
.summary a:hover { text-decoration:underline; }
:focus-visible { outline:3px solid var(--field-label-color); outline-offset:3px; }
@media(max-width:650px) {
  .directory-head input { width:100%; }
  .summary { gap:.7rem 1rem; }
  summary span { float:none; display:block; font-size:.88rem; margin-left:1rem; }
  .seasons a { padding:.6rem .8rem; }
}
</style>
