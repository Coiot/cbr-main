<template>
  <section ref="root" class="award-ballot" aria-label="Community awards ballot">
    <span class="pick-star" ref="star" aria-hidden="true">★</span>
    <div class="vote-row overview">
      <button class="categories" :disabled="busy" aria-haspopup="dialog" @click="directory.showModal()"><ReaderIcon name="list" />All categories</button>
      <div class="vote-summary">
        <div class="ballot-progress" v-if="signedIn">
          <span>{{ count }} of {{ awards.length }} voted</span>
          <progress :value="count" :max="awards.length" aria-label="Categories voted in" />
        </div>
        <div class="deadline">
          <ReaderIcon name="calendar" :size="17" />
          <span>Voting ends <time :datetime="closesAt || '2026-12-23'">{{ deadline }}</time></span>
        </div>
      </div>
      <button v-if="!signedIn" @click="signIn" class="supporter-primary">Sign in to vote <ReaderIcon name="next" /></button>
      <button v-else :disabled="busy" @click="rules.showModal()" aria-haspopup="dialog"><ReaderIcon name="info" /> How to vote</button>
    </div>
    <div ref="question" class="category-heading vote-target" tabindex="-1">
      <button class="vote-icon" aria-label="Previous category" :disabled="index === 0 || busy" @click="choose(index - 1)"><ReaderIcon name="left" /></button>
      <div>
        <span class="supporter-eyebrow">{{ award.group }} · {{ award.number }} / {{ awards.length }}</span>
        <h2>{{ award.title }}</h2>
        <p>{{ award.prompt }}</p>
      </div>
      <button class="vote-icon" aria-label="Next category" :disabled="busy" @click="next"><ReaderIcon name="right" /></button>
      <div v-if="spotlightLinks.length" class="award-spotlight">
        <span>Need ideas? Revisit top scenes in Spotlight.</span>
        <router-link v-for="link in spotlightLinks" :key="link.to.query.mood" :to="link.to"
          class="spotlight-link" target="_blank" rel="noopener">
          <span aria-hidden="true">{{ link.emoji }}</span>
          <span class="spotlight-label">{{ link.label }}</span>
          <ReaderIcon name="outside" :size="15" />
          <span class="sr"> in Spotlight (opens in a new tab)</span>
        </router-link>
      </div>
    </div>
    <div class="ballot-grid">
      <section class="supporter-panel candidates">
        <div class="vote-row"><h3>{{ label }}</h3><small>{{ available.length }} available</small></div>
        <label class="find"><ReaderIcon name="search" />
          <input type="search" :aria-label="searchLabel" :placeholder="searchLabel" v-model="search">
        </label>
        <div ref="choices" class="scroll-list">
          <BallotChoices :key="'available-' + award.key" :items="available" :candidates="list" :emblem="emblem"
            :compact="compact" :dragging="dragging" :locked-reason="addReason"
            @drag="dragging = $event" @transfer="add">
            <template v-if="hasParticipants" #icon="{ candidate }">
              <MomentEmblems :participants="candidate.participants" :versus="award.type === 'rivalry'" />
            </template>
          </BallotChoices>
          <p v-if="!available.length">No more matches. <button v-if="search" @click="search = ''">Clear search</button></p>
        </div>
      </section>
      <div v-if="compact && signedIn" class="mobile-picks">
        <button data-ranking-toggle class="supporter-primary" @click="rankingPanel.showModal()" aria-haspopup="dialog">
          <ReaderIcon name="list" /> {{ changed ? 'Review ranking' : 'Your ranking' }} · {{ ranking.length }}/3
        </button>
      </div>
      <component :is="compact && signedIn ? 'dialog' : 'section'" ref="rankingPanel" class="supporter-panel ranking" aria-labelledby="your-ranking">
        <div class="vote-row">
          <h3 id="your-ranking">Your ranking</h3>
          <button v-if="compact && signedIn" aria-label="Back to nominees" class="vote-icon" @click="rankingPanel.close()"><ReaderIcon name="close" /></button>
          <small v-else-if="signedIn">{{ ranking.length }} / 3</small>
        </div>
        <template v-if="signedIn">
          <p class="supporter-muted">{{ compact ? 'Drag the grips or use the arrows to reorder.' : 'Drag here or use + to rank up to three nominees.' }}</p>
          <div class="medals"><span>1st · 3 pts</span><span>2nd · 2 pts</span><span>3rd · 1 pt</span></div>
          <BallotChoices :key="award.key" ranked :items="ranking" :candidates="list" :emblem="emblem"
            :compact="compact" :dragging="dragging" :locked-reason="busy ? 'Saving vote…' : ''"
            @drag="dragging = $event" @update:items="edit" @transfer="remove">
            <template v-if="hasParticipants" #icon="{ candidate }">
              <MomentEmblems :participants="candidate.participants" :versus="award.type === 'rivalry'" />
            </template>
          </BallotChoices>
          <div class="rank-status vote-row">
            <small>{{ changed ? 'Unsaved changes' : saved.length ? 'Vote recorded' : 'No vote yet' }}</small>
            <button v-if="changed" class="text-button" @click="restore" :disabled="busy">Undo changes</button>
          </div>
          <p v-if="error" role="alert">{{ error }} <button class="text-button" @click="$emit('reload')">Reload ballot</button></p>
          <button v-if="changed" class="supporter-primary save-vote" :disabled="busy" @click="submit">
            {{ busy ? 'Saving…' : !ranking.length ? 'Withdraw vote' : saved.length ? 'Update vote' : 'Cast vote' }}
            <ReaderIcon v-if="ranking.length" name="check"/>
          </button>
          <button v-else-if="compact && !ranking.length" class="supporter-primary save-vote" @click="rankingPanel.close()">Choose nominees</button>
          <button v-else class="save-vote" :disabled="busy" @click="next">{{ saved.length ? 'Next category' : 'Skip for now' }} <ReaderIcon name="next"/></button>
          <BallotDownload v-if="count" :mine="mine" :catalog="catalog" :busy="busy" :edited="!!editedCount" />
          <p class="supporter-muted">Vote in as many categories as you like. You can revise your votes until voting closes.</p>
        </template>
        <template v-else>
          <p>Rank up to three nominees in each category. Your first choice earns three points, your second earns two and your third earns one.</p>
          <p class="supporter-muted">Sign in with your CBR account to cast or change a vote. Results will appear here after voting closes.</p>
          <button class="supporter-primary" @click="signIn">Sign in to vote</button>
        </template>
      </component>
    </div>

    <dialog ref="directory" class="supporter-panel awards-dialog directory" aria-labelledby="all-categories">
      <div class="vote-row"><h2 id="all-categories">{{ count === awards.length && !editedCount ? 'Your ballot is complete!' : 'All categories' }}</h2>
        <button aria-label="Close" class="vote-icon" @click="directory.close()"><ReaderIcon name="close" /></button>
      </div>
      <p v-if="signedIn">{{ count }} of {{ awards.length }} recorded<span v-if="editedCount"> · {{ editedCount }} with unsaved changes</span></p>
      <BallotDownload v-if="signedIn && count" :mine="mine" :catalog="catalog" :busy="busy" :edited="!!editedCount" />
      <div class="category-list">
        <section v-for="group in groups" :key="group">
          <h3 class="supporter-eyebrow">{{ group }}</h3>
          <template v-for="(item, i) in awards" :key="item.key">
            <button v-if="group === item.group" :aria-current="i === index ? 'step' : undefined" :disabled="busy" @click="choose(i)">
              <span>{{ item.title }}
                <span v-if="mine[item.key]?.length" class="first-pick">
                  <span class="sr">First choice</span>
                  <AwardName :nominee="catalog.nominees[item.type][mine[item.key][0]]" :type="item.type" />
                </span>
              </span>
              <small v-if="isEdited(item.key)">Edited</small>
              <span v-else-if="mine[item.key]?.length" class="vote-accent"><ReaderIcon name="check" /><span class="sr">Voted</span></span>
              <ReaderIcon v-else name="right" :size="15"/>
            </button>
          </template>
        </section>
      </div>
    </dialog>
    <dialog ref="rules" class="supporter-panel awards-dialog" aria-labelledby="award-rules">
      <div class="vote-row"><h2 id="award-rules">How to vote</h2>
        <button aria-label="Close" class="vote-icon" @click="rules.close()"><ReaderIcon name="close" /></button>
      </div>
      <p>Pick any category. Drag your favourites into the ranking or use +. You can reorder them with the arrows or drag the grips.</p>
      <p>Choose one, two or three nominees. Select <strong>Cast vote</strong> to record that category. Only submitted votes count. You can revisit them on any device until voting closes.</p>
      <p>First place gives three points, second gives two and third gives one. Ties go to the most first choices, then second choices. If those also match, the nominees share the award.</p>
      <p>Individual ballots stay private.</p>
    </dialog>
    <div role="status" aria-live="polite" class="receipt">
      <div v-if="notice" :key="notice"><AwardCrest small />{{ notice }}</div>
    </div>
  </section>
</template>

<script setup>
import { computed, nextTick, onMounted, onBeforeUnmount, ref } from 'vue';
import BallotChoices from '../voting/BallotChoices.vue';
import { rosterEmblem } from '../voting/rosterEmblem.js';
import ReaderIcon from '../albums/ReaderIcon.vue';
import MomentEmblems from './MomentEmblems.vue';
import AwardCrest from './AwardCrest.vue';
import BallotDownload from './BallotDownload.vue';
import AwardName from './AwardName.vue';
import { availableChoices, awards, nextUnvoted, nominees, sameRanking, spotlightLinksForAward } from './seasonAwards.mjs';

const props = defineProps({ catalog: Object, closesAt: String, signedIn: Boolean, mine: Object, save: Function, busy: Boolean, error: String });
defineEmits(['reload']);
// Manual closing has an announced date. A scheduled close takes precedence in the reader’s time zone.
const deadline = computed(() => props.closesAt ? new Date(props.closesAt).toLocaleString(undefined, {
  month:'long', day:'numeric', hour:'numeric', minute:'2-digit', timeZoneName:'short',
}) : 'December 23');
const groups = [...new Set(awards.map(item => item.group))];
const star = ref(null), root = ref(null), directory = ref(null), rules = ref(null), question = ref(null), choices = ref(null), rankingPanel = ref(null);
const compact = ref(false), dragging = ref(false), search = ref(''), notice = ref('');
const drafts = ref({});
const index = ref(Math.max(0, awards.findIndex(a => !props.mine[a.key]?.length)));
const award = computed(() => awards[index.value]);
const spotlightLinks = computed(() => spotlightLinksForAward(award.value.key));
const hasParticipants = computed(() => ['moment', 'story', 'rivalry'].includes(award.value.type));
const label = computed(() => ({ civ:'Civilizations', episode:'Episodes', voice:'Narrators', moment:'Moments', story:'Storylines', rivalry:'Rivalries' })[award.value.type]);
const searchLabel = computed(() => ({ civ:'Find a civilization or leader', episode:'Find an episode or narrator', voice:'Find a narrator', moment:'Find a moment, civ or leader', story:'Find a story, civ or leader', rivalry:'Find either civ or leader' })[award.value.type]);
const list = computed(() => nominees(props.catalog, award.value.type));
const emblem = computed(() => award.value.type === 'civ' ? id => rosterEmblem(...list.value[id - 1].icon) : undefined);
const count = computed(() => awards.filter(item => props.mine[item.key]?.length).length);
const saved = computed(() => props.mine[award.value.key] || []);
const keys = computed(() => drafts.value[award.value.key] || saved.value);
const ranking = computed(() => keys.value.map(key => list.value.findIndex(item => item.key === key) + 1));
const available = computed(() => availableChoices(list.value, ranking.value, search.value));
const addReason = computed(() => !props.signedIn ? 'Sign in to vote.' : props.busy ? 'Saving vote…' :
  ranking.value.length >= 3 ? 'Remove a pick before adding another.' : '');
const changed = computed(() => isEdited(award.value.key));
const editedCount = computed(() => awards.filter(item => isEdited(item.key)).length);
function isEdited(key) {
  return drafts.value[key] && !sameRanking(drafts.value[key], props.mine[key] || []);
}
function signIn() { window.dispatchEvent(new CustomEvent('open-account-menu')); }
async function add(id) {
  const from = choices.value.querySelector('[data-choice="' + id + '"] [data-transfer]')?.getBoundingClientRect();
  edit([...ranking.value, id]);
  if (!from || matchMedia('(prefers-reduced-motion: reduce)').matches || !star.value.animate) return;
  await nextTick();
  const target = root.value?.querySelector(compact.value ? '[data-ranking-toggle]' : '.dropzone .choice:last-child .rank');
  if (!target) return;
  const to = target.getBoundingClientRect();
  const x = from.x + from.width / 2, y = from.y + from.height / 2;
  const dx = to.x + to.width / 2 - x, dy = to.y + to.height / 2 - y;
  star.value.animate([
    { transform:'translate(' + x + 'px,' + y + 'px) scale(.55)', opacity:1 },
    { transform:'translate(' + (x + dx / 2) + 'px,' + (y + dy / 2 - 42) + 'px) rotate(90deg) scale(1.25)', opacity:1 },
    { transform:'translate(' + (x + dx) + 'px,' + (y + dy) + 'px) rotate(180deg) scale(.45)', opacity:0 },
  ], { duration:490, easing:'ease-in-out' });
}
function remove(id) { edit(ranking.value.filter(item => item !== id)); }
function restore() { delete drafts.value[award.value.key]; }
function edit(ids) {
  if (!props.signedIn || props.busy || ids.length > 3 || new Set(ids).size !== ids.length) return;
  if (ids.length > ranking.value.length && search.value) search.value = '';
  drafts.value[award.value.key] = ids.map(id => list.value[id - 1].key);
}
function next() {
  if (index.value < awards.length - 1) choose(index.value + 1);
  else {
    rankingPanel.value?.close?.();
    directory.value.showModal();
  }
}
async function choose(i) {
  directory.value.close();
  rankingPanel.value?.close?.();
  search.value = '';
  index.value = i;
  await nextTick();
  choices.value.scrollTop = 0;
  question.value.focus({ preventScroll:true });
  if (root.value.getBoundingClientRect().top < 52) root.value.scrollIntoView({ block:'start' });
}
let observer, timeout;
async function submit() {
  const selection = [...keys.value], category = award.value;
  if (!await props.save(category.key, selection) || !root.value) return;
  restore();
  notice.value = category.title + (selection.length ? ' · Vote recorded!' : ' · Vote withdrawn');
  clearTimeout(timeout);
  timeout = setTimeout(() => { notice.value = ''; }, 2700);
  rankingPanel.value?.close?.();
  if (!selection.length || !root.value) return;
  const i = nextUnvoted(index.value, props.mine);
  if (i < 0) directory.value.showModal();
  else choose(i);
}
onMounted(() => {
  observer = new ResizeObserver(([entry]) => { compact.value = entry.contentRect.width < 780; });
  observer.observe(root.value);
});
onBeforeUnmount(() => { observer?.disconnect(); clearTimeout(timeout); });
</script>

<style scoped>
.award-ballot { scroll-margin-top:calc(var(--navbar-height) + .6rem); }
.overview { padding-block:1rem; border-bottom:var(--rule); }
.overview button { font-size:.96rem; }
.vote-summary { display:grid; justify-items:center; gap:.25rem; }
.deadline { display:flex; align-items:center; gap:.45rem; color:var(--color-text-muted); text-align:center; }
.deadline svg { flex:none; color:var(--field-label-color); }
.deadline time { font-weight:700; color:var(--panel-text-color); }
.ballot-progress + .deadline { font-size:.9rem; }
.ballot-progress { display:flex; align-items:center; gap:.8rem; font-weight:700; }
progress { appearance:none; border:0; height:6px; width:clamp(5rem,14vw,11rem); background:var(--panel-border-color); border-radius:6px; overflow:hidden; }
progress::-webkit-progress-bar { background:transparent; }
progress::-webkit-progress-value { background:var(--field-label-color); }
progress::-moz-progress-bar { background:var(--field-label-color); }
.category-heading { display:grid; grid-template-columns:44px minmax(0,1fr) 44px; column-gap:1rem; align-items:center; text-align:center; margin:1.35rem 0; outline:none; }
.category-heading h2 { font-size:clamp(1.55rem,3.3cqi,2.15rem); margin:.22rem 0; }
.category-heading p { color:var(--color-text-muted); margin:0; }
.award-spotlight { grid-column:1/-1; display:flex; flex-wrap:wrap; justify-content:center; align-items:center; column-gap:1rem; font-size:.95rem; }
.award-spotlight > span { color:var(--color-text-muted); text-wrap:balance; }
.spotlight-link { display:flex; align-items:center; gap:.35rem; min-height:44px; color:var(--field-label-color); font-weight:700; line-height:1.25; }
.spotlight-link:is(:hover, :focus-visible) .spotlight-label { text-decoration:underline; text-underline-offset:.2em; }
.ballot-grid { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1fr); align-items:start; gap:1rem; }
.ballot-grid h3 { font-size:1.25rem; }
.ballot-grid small, .category-list small { color:var(--color-text-muted); }
.find { margin-top:.7rem; position:relative; align-items:center; }
.find svg { position:absolute; left:.8rem; color:var(--color-text-muted); }
.find input { padding-left:2.35rem; font-weight:500; }
/* Keep the ballot’s absolutely positioned screen reader status inside this scroll area. */
.scroll-list { position:relative; max-height:clamp(17rem,44vh,31rem); overflow-y:auto; scrollbar-width:thin; padding-right:.45rem; margin-top:.5rem; }
.scroll-list :deep(.choices) { margin-top:0; }
.ballot-grid :deep(.choice strong) { line-height:1.25; display:block; }
.ballot-grid :deep(.choice button:focus-visible) { outline-offset:-3px; }
.ballot-grid :deep(.choice button[data-transfer]) { font-size:1.3rem; line-height:1; }
.ballot-grid :deep(.choice button[aria-disabled=true]) { color:var(--color-text-muted); border-style:solid; }
.ballot-grid :deep(.choice .actions) { gap:.25rem; }
.ballot-grid :deep(.rank) { display:grid; place-items:center; border-radius:50%; color:#2d1e0d; width:1.65rem; height:1.65rem; flex:none; }
.medals { display:flex; align-items:center; gap:.5rem; margin-top:.6rem; }
.medals span { font-size:.84rem; font-weight:700; padding:.25rem .65rem; border-radius:2rem; color:#201c18; }
.medals span:first-child,.ballot-grid :deep(.choice:first-child .rank) { background:#ffd475; }
.medals span:nth-child(2),.ballot-grid :deep(.choice:nth-child(2) .rank) { background:#d1d9e5; }
.medals span:nth-child(3),.ballot-grid :deep(.choice:nth-child(3) .rank) { background:#eda978; }
.rank-status { min-height:3.4rem; }
.award-ballot .text-button { color:var(--field-label-color); background:none; border:none; padding:.25rem; font-size:.92rem; }
.save-vote { width:100%; }
.ranking p:last-child { margin-bottom:0; }
.ranking :deep(.choice) { padding-block:.55rem; }
.ranking :deep(.dropzone.empty) { background:var(--panel-bg-elevated-color); min-height:11rem; }
.ranking :deep(.dropzone.drop-ready) { background:var(--award-tint); }
.mobile-picks { position:sticky; bottom:.5rem; z-index:3; padding:.4rem; background:var(--panel-bg-color); border:var(--rule); border-radius:.95rem; box-shadow:0 4px 16px #0005; }
.mobile-picks button { width:100%; }
dialog.ranking { width:min(31rem,95%); max-height:90dvh; margin:auto; color:inherit; overflow:auto; }
.award-ballot .directory { width:min(46rem,94%); }
.category-list { display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:1.2rem; margin-top:.75rem; }
.category-list button { width:100%; text-align:left; justify-content:space-between; margin-top:.28rem; padding:.5rem .8rem; font-size:.95rem; }
.first-pick { display:block; margin-top:.35rem; font-weight:400; font-size:.88rem; }
.first-pick :deep(.vote-crest) { width:1.65rem; height:1.65rem; }
.category-list button[aria-current] { border-color:var(--field-label-color); background:var(--award-tint); }
.category-list h3 { font-size:.78rem; margin:.45rem 0; color:var(--field-label-color); }
.sr { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
.pick-star { position:fixed; width:32px; height:32px; top:-16px; left:-16px; pointer-events:none; opacity:0; z-index:12; color:#ffd16e; font-size:30px; text-align:center; line-height:32px; filter:drop-shadow(0 2px 3px #472e14a6); }
.receipt { position:fixed; bottom:1.2rem; left:50%; transform:translateX(-50%); z-index:20; pointer-events:none; width:max-content; max-width:92vw; }
.receipt > div { display:flex; align-items:center; gap:.55rem; padding:.6rem 1rem; background:#142e2b; color:#fff6d4; border:1px solid #e0b557; border-radius:.85rem; font-weight:700; box-shadow:0 .3rem 1rem #0005; }
.receipt .award-crest { width:2.1rem; }
.directory .vote-row { position:sticky; top:calc(-1 * clamp(.9rem,2.2cqi,1.4rem)); z-index:1; background:var(--panel-bg-color); padding-block:.35rem; }
.directory .vote-row h2 { flex:1; }
@container voting (max-width:660px) {
  .award-spotlight > span { flex-basis:100%; margin-top:.6rem; font-size:.85rem; }
  .award-spotlight { column-gap:.85rem; font-size:.9rem; }
}
@container voting (max-width:779px) {
  .ballot-grid { grid-template-columns:minmax(0,1fr); gap:.6rem; }
  .category-heading { column-gap:.45rem; margin:1rem 0; }
  .category-heading p { font-size:.95rem; }
  .category-heading .supporter-eyebrow { font-size:.7rem; }
  .overview button { font-size:.88rem; padding:.5rem .6rem; }
  .vote-summary { order:3; width:100%; }
  .ballot-progress { width:100%; }
  .ballot-progress progress { flex:1; }
  .deadline { font-size:.94rem; }
  .scroll-list { max-height:45dvh; }
  .receipt { bottom:5.5rem; }
  .medals { gap:.3rem; }
  .medals span { padding:.2rem .45rem; }
}
@container voting (max-width:35rem) { .category-list { grid-template-columns:1fr; gap:.6rem; } }
@container voting (max-width:19rem) {
  .overview button { padding-inline:.4rem; gap:.25rem; }
  .overview .supporter-primary svg { display:none; }
}
@media(prefers-reduced-motion:no-preference) {
  .ranking :deep(.rank) { animation:stamp .42s cubic-bezier(.17,.88,.32,1.4); }
  .ranking :deep(.choice:first-child .vote-crest) { animation:stamp .42s ease-out; }
  .receipt > div { animation:pop-in .35s cubic-bezier(.18,1.4,.4,1); }
  .receipt .award-crest { animation:stamp .55s cubic-bezier(.17,.88,.32,1.4); }
}
@keyframes stamp { from { transform:scale(.35) rotate(-35deg); opacity:0; } 70% { transform:scale(1.2) rotate(8deg); } to { transform:none; opacity:1; } }
@keyframes pop-in { from { opacity:0; transform:translateY(12px) scale(.9); } }
</style>
