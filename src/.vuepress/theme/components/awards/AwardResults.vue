<template>
  <section class="ceremony" ref="stage" aria-label="Award winners">
    <div class="vote-row ceremony-heading">
      <p><strong>{{ results.voters }} {{ results.voters === 1 ? 'reader' : 'readers' }} voted</strong> · Scroll to meet the winners</p>
      <button v-if="!allVisible" @click="showAll">Reveal all <ReaderIcon name="down" /></button>
    </div>
    <details class="scoring">
      <summary>How the votes were counted</summary>
      <p>Each voter could rank up to three nominees per category. First choices earned three points, second choices two and third choices one. Ties went to the most first choices, then second choices. Any remaining ties share the award.</p>
    </details>
    <article v-for="{award, rows, winners, ballots} of entries" :key="award.key" :data-award="award.key"
      class="supporter-panel result" :class="{ revealed: revealed.has(award.key) }">
      <div class="stage">
        <span class="supporter-eyebrow">Award {{ String(award.number).padStart(2, '0') }} · {{ award.group }}</span>
        <h2>{{ award.title }}</h2>
        <p v-if="!winners.length">No votes in this category.</p>
        <template v-else>
          <div v-if="revealed.has(award.key) && !instant" class="confetti" aria-hidden="true">
            <i v-for="n of 32" :key="n" :style="{ '--x':(n * 37) % 99 + '%', '--delay':(n * 139) % 670 + 'ms',
              '--drift':((n * 23) % 145 - 72) + 'px', '--turn':(n % 2 ? -1 : 1) * (120 + n * 18) + 'deg' }"></i>
          </div>
          <div class="podium">
            <div class="winner" v-for="row in winners" :key="row.candidate">
              <span v-if="row.icon" class="medallion" aria-hidden="true">
                <span class="vote-crest" :style="rosterEmblem(...row.icon)"/>
                <img :src="withBase('/awards/medallion.png')" alt="" width="64" height="64">
              </span>
              <MomentEmblems v-else-if="row.participants" :participants="row.participants" :versus="award.type === 'rivalry'" />
              <AwardCrest v-else small />
              <strong>{{ row.name }}</strong><span v-if="row.leader">{{ row.leader }}</span>
              <small>{{ winners.length > 1 ? 'Joint winner · ' : '' }}{{ row.points }} {{ row.points === 1 ? 'point' : 'points' }}</small>
            </div>
          </div>
        </template>
      </div>
      <details v-if="rows.length" @toggle="reveal(award.key)">
        <summary>Full results · {{ ballots }} {{ ballots === 1 ? 'ballot' : 'ballots' }}</summary>
        <AwardTally :rows="rows" :type="award.type"/>
      </details>
    </article>
    <button @click="top">Back to the top <ReaderIcon name="top"/></button>
  </section>
</template>
<script setup>
import { computed, onMounted, onBeforeUnmount, ref } from 'vue';
import { withBase } from 'vuepress/client';
import ReaderIcon from '../albums/ReaderIcon.vue';
import { rosterEmblem } from '../voting/rosterEmblem.js';
import { awards, resultRows } from './seasonAwards.mjs';
import AwardTally from './AwardTally.vue';
import MomentEmblems from './MomentEmblems.vue';
import AwardCrest from './AwardCrest.vue';

const props = defineProps({ catalog: Object, results: Object });
const stage = ref(null), revealed = ref(new Set()), instant = ref(false);
const entries = computed(() => awards.map(award => {
  const rows = resultRows(award, props.catalog, props.results);
  return { award, rows, winners:rows.filter(r => r.place === 1), ballots:rows.reduce((n,r) => n + r.gold, 0) };
}));
const allVisible = computed(() => revealed.value.size === awards.length);
function reveal(key) { revealed.value.add(key); }
function top() {
  document.querySelector('#main-content')?.focus({ preventScroll:true });
  window.scrollTo({ top:0, behavior:'instant' });
}
function showAll() {
  instant.value = true;
  observer?.disconnect();
  awards.forEach(award => reveal(award.key));
}
let observer;
onMounted(() => {
  if (!window.IntersectionObserver || matchMedia('(prefers-reduced-motion: reduce)').matches) return showAll();
  observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      reveal(entry.target.dataset.award);
      observer.unobserve(entry.target);
    }
  }, { rootMargin: '0px 0px -15% 0px' });
  stage.value.querySelectorAll('[data-award]').forEach(article => observer.observe(article));
});
onBeforeUnmount(() => observer?.disconnect());
</script>
<style scoped>
.ceremony { max-width:52rem; margin:1.25rem auto; }
.ceremony-heading p { color:var(--color-text-muted); }
.ceremony article { position:relative; margin:1rem 0 2rem; text-align:center; background:radial-gradient(ellipse at top,var(--award-tint),transparent 75%),var(--panel-bg-color); }
.stage { position:relative; isolation:isolate; overflow:hidden; padding:1rem 0; }
.stage h2 { font-size:clamp(1.55rem,4.7cqi,2.4rem); margin:.3rem auto 1rem; }
.stage h2::after { content:""; display:block; width:8rem; margin:1.1rem auto 0; height:4px; border-block:1px solid var(--field-label-color); opacity:.65; }
.podium { display:flex; align-items:start; justify-content:center; flex-wrap:wrap; gap:1rem; }
.winner { display:grid; justify-items:center; flex:1 0 min(13rem,100%); gap:.35rem; }
.winner .moment-emblems { font-size:2.25rem; margin-block:.7rem; }
.winner strong { font-size:clamp(1.6rem,4cqi,2.1rem); line-height:1.15; color:var(--field-label-color); }
.winner small { color:var(--color-text-muted); font-size:.98rem; }
.winner .award-crest,.medallion { width:6.8rem; aspect-ratio:1; position:relative; display:grid; place-items:center; filter:drop-shadow(0 4px 5px #0003); }
.medallion img { position:absolute; inset:0; width:100%; height:100%; }
.medallion .vote-crest { z-index:1; width:68%; height:68%; }
.result details { border-top:var(--rule); text-align:left; }
.ceremony summary { cursor:pointer; padding:.8rem 0; font-weight:700; }
.result summary { text-align:center; padding-bottom:0; }
.confetti { position:absolute; inset:0; z-index:-1; pointer-events:none; }
.confetti i { position:absolute; left:var(--x); top:-1.5rem; width:7px; height:13px; background:#e7ad43; animation:shower 1.6s ease-in var(--delay) both; }
.confetti i:nth-child(3n) { background:#41b9ac; clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%); }
.confetti i:nth-child(4n) { background:#db6385; width:6px; height:7px; }
.confetti i:nth-child(5n) { background:#ffdf7e; clip-path:polygon(50% 0,63% 37%,100% 50%,63% 63%,50% 100%,37% 63%,0 50%,37% 37%); width:14px; height:14px; }
@media(prefers-reduced-motion:no-preference) {
  .result:not(.revealed) .podium { opacity:0; transform:translateY(20px) scale(.92); }
  .result.revealed .podium { transition:transform .58s cubic-bezier(.16,1.42,.55,1),opacity .48s; }
}
@media(prefers-reduced-motion:reduce) { .confetti { display:none; } }
@keyframes shower { 0% { opacity:0; } 12% { opacity:1; } 100% { top:100%; transform:translateX(var(--drift)) rotate(var(--turn)); opacity:0; } }
</style>
