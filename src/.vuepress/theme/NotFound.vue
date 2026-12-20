<template>
  <Layout>
    <section class="not-found" aria-labelledby="not-found-title">
      <AlbumsNav compact label="Page recovery navigation" :archive="{ to: '/', label: 'Back to the homepage' }" />
      <div class="recovery">
        <img class="navigator" src="./assets/navigator.png" width="599" height="562" alt="" />
        <p class="not-found-code">404 · Page not found</p>
        <h1 id="not-found-title">Lost in the fog of war?</h1>
        <p class="not-found-intro">We couldn’t find this page. Search for an episode, scene, or civilization, or find your way back to the show.</p>
        <form class="not-found-search" role="search" @submit.prevent="search">
          <label for="recovery-search">Search the archive</label>
          <div class="not-found-search-row">
            <input id="recovery-search" v-model="query" type="search" placeholder="Episode title, narrator, civilization…" />
            <button type="submit">Search</button>
          </div>
        </form>
      </div>
      <div class="not-found-links">
        <router-link to="/albums/" class="recovery-card">
          <strong>Browse the archive <span aria-hidden="true">→</span></strong>
          <span>Find episodes and power rankings from every season.</span>
        </router-link>
        <router-link v-if="latest" :to="latest.path" class="recovery-card">
          <strong>Read the latest <span aria-hidden="true">→</span></strong>
          <span v-if="$spoilers.warns(latest.path)">May contain spoilers</span>
          <span v-else class="spoiler-preview">{{ latest.frontmatter.title }}</span>
          <SpoilerBadge :to="latest.path" />
        </router-link>
        <router-link to="/start-here/" class="recovery-card">
          <strong>New? Start here <span aria-hidden="true">→</span></strong>
          <span>Meet Civ Battle Royale and start watching.</span>
        </router-link>
      </div>
    </section>
  </Layout>
</template>

<script>
import Layout from './Layout.vue';
import AlbumsNav from './components/albums/AlbumsNav.vue';
import { latestEpisode } from './components/home/latestEpisode.js';

export default {
  components: { Layout, AlbumsNav },
  data: () => ({ query: '' }),
  computed: {
    latest() { return latestEpisode(this.$site?.pages || []); },
  },
  methods: {
    search() {
      window.dispatchEvent(new CustomEvent('open-site-search', { detail: { query: this.query.trim() } }));
    },
  },
};
</script>

<style scoped>
.not-found {
  --edge: color-mix(in srgb,var(--meta-value-color) 36%,var(--panel-border-color));
  max-inline-size: 960px;
  margin-inline: auto;
  padding: 1.45rem 1.25rem 2rem;
  hyphens: none;
}
.recovery {
  display:grid;
  grid-template-columns:minmax(0,1fr) 25%;
  align-items:center;
  gap:0 2rem;
  padding:clamp(1.25rem,3.25vw,2.4rem);
  isolation:isolate;
  border:1px solid #ac915e;
  border-radius:1rem;
  position:relative;
  overflow:hidden;
  background:linear-gradient(112deg,#11283c 20%,#14444e 68%,#216660);
  color:#fff8ea;
}
.recovery::before {
  position:absolute;
  content:"";
  inset:0;
  z-index:-1;
  background:
    repeating-linear-gradient(42deg,transparent 0 53px,#ffdd922b 53px 54px),
    repeating-linear-gradient(-42deg,transparent 0 53px,#ffdd922b 53px 54px);
  mask-image:linear-gradient(90deg,transparent 40%,black);
}
.navigator { grid-area:1 / 2 / 5; display:block; width:100%; height:auto; }
.not-found-code { color:#ffdc91; font-size:.8rem; font-weight:800; letter-spacing:.12em; text-transform:uppercase; margin:0; }
.not-found h1 { color:inherit; margin:.6rem 0 .85rem; font-size:clamp(2.15rem,4.3vw,3.35rem); line-height:1.02; letter-spacing:-.03em; }
.not-found-intro { margin:0; font-size:1.08rem; max-width:56ch; line-height:1.5; text-wrap:pretty; }
.not-found-search { margin-top:1.4rem; color:#ffde9d; }
.not-found-search label { display: block; margin-block-end: 0.75rem; font-weight: 800; }
.not-found-search-row { display: flex; gap: 0.75rem; }
.not-found-search input {
  flex: 1;
  min-inline-size: 0;
  inline-size: 100%;
  box-sizing: border-box;
  padding: 0.8rem;
  color: #fff9ef;
  background: #101e2c;
  border: 1px solid #a3b5b8;
  border-radius: 8px;
  font: inherit;
}
.not-found-search input::placeholder { color:#c7ced4; }
.not-found-search button:hover { background:#ffdb90; }
.not-found-search button {
  padding: 0.75rem 1.25rem;
  font: inherit;
  font-weight: 800;
  color: #1a1a1a;
  background: var(--accent-color);
  border: 1px solid var(--accent-color);
  border-radius: .6rem;
  cursor: pointer;
}
.not-found-links { margin-top:1rem; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1rem; margin-block-end: 2rem; }
.recovery-card {
  display: grid;
  align-content: start;
  gap: 0.55rem;
  padding: 1.25rem;
  color: var(--panel-text-color);
  background: var(--panel-bg-color);
  border: 1px solid var(--edge);
  border-radius: 12px;
  text-decoration: none;
}
.recovery-card strong {
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:.5rem;
  color:var(--meta-value-color);
  font-size:1.12rem;
}
.recovery-card:has(.spoiler-badge) strong { padding-right:2rem; }
.recovery-card :deep(.spoiler-badge) { inset:1.3rem 1.2rem auto auto; --spoiler-size:19px; }
.recovery-card > span { color: var(--color-text-muted); line-height: 1.5; }
.recovery-card:hover { border-color: var(--accent-color); }
.not-found :is(a, button, input):focus-visible { outline: 3px solid var(--accent-color); outline-offset: 4px; }
@media (max-width: 760px) {
  .not-found { padding:1rem; }
  .not-found-links { grid-template-columns:1fr; gap:.7rem; }
  .recovery { grid-template-columns:minmax(0,1fr) min(27%,7rem); column-gap:.7rem; }
  .navigator { grid-row:1 / 3; }
  .not-found-intro,.not-found-search { grid-column:1 / -1; }
  .not-found-intro { font-size:1rem; }
  .not-found-search { margin-top:1.1rem; }
  .not-found h1 { font-size:clamp(1.9rem,7.6vw,2.6rem); text-wrap:balance; }
  .not-found-code { font-size:.72rem; letter-spacing:.08em; }
  .not-found-links a { padding:1rem 1.1rem; gap:.35rem; }
  .recovery-card :deep(.spoiler-badge) { top:1rem; }
}
@media (max-width: 480px) { .not-found-search-row { flex-direction:column; gap:.65rem; } }
</style>
