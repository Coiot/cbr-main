<template>
  <router-link v-if="open" :to="{ path: awardsPath, query: { from } }" class="awards-banner">
    <span class="spoiler-icon"><AwardCrest small /><SpoilerBadge /></span>
    <span class="invitation">{{ from === '/' ? 'Season 5' : 'End of Season 5' }} Community Awards <span>Voting ends {{ deadline }}</span></span>
    <span class="go">Vote now</span>
  </router-link>
</template>
<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';
import { getSupabaseClient } from '../../supabaseClient.js';
import { awardsPath, formatAwardsDeadline } from './seasonAwards.mjs';
import AwardCrest from './AwardCrest.vue';

defineProps({ from: { type: String, default: '/' } });
const open = ref(false);
const deadline = ref('');
let polling, expires, active = false;
async function check() {
  if (document.hidden) return;
  const { data } = await getSupabaseClient().rpc('s5_awards_status');
  if (!active) return;
  clearTimeout(expires);
  if (data?.phase === 'closed') {
    clearInterval(polling);
    document.removeEventListener('visibilitychange', check);
  }
  open.value = data?.phase === 'open';
  if (open.value) deadline.value = formatAwardsDeadline(data.closes_at);
  const ms = Date.parse(data?.closes_at) - Date.now();
  if (open.value && ms > 0 && ms < 90000) expires = setTimeout(() => { open.value = false; }, ms);
}
onMounted(() => {
  active = true;
  check();
  polling = setInterval(check, 60000);
  document.addEventListener('visibilitychange', check);
});
onBeforeUnmount(() => {
  active = false;
  clearInterval(polling);
  clearTimeout(expires);
  document.removeEventListener('visibilitychange', check);
});
</script>
<style scoped>
.awards-banner {
  box-sizing:border-box; display:flex; align-items:center; justify-content:center; gap:1rem;
  width:min(1140px,94%); margin:1.2rem auto 0; padding:.65rem 1rem;
  color:#fff9e8; background:linear-gradient(105deg,#122525,#174039 45%,#112626);
  border:1px solid #ad883b; border-radius:.85rem; font-weight:700; line-height:1.2;
}
.awards-banner:hover { border-color:#ffe8a2; color:white; text-decoration:none; }
.awards-banner:focus-visible { outline:3px solid var(--field-label-color); outline-offset:3px; }
.award-crest { width:2.45rem; }
.invitation { font-size:1.16rem; }
.invitation span { margin-left:.65rem; color:#ffdc8b; font-weight:500; font-size:1rem; }
.go { background:var(--accent-color); color:#171717; padding:.6rem .95rem; border-radius:.55rem; white-space:nowrap; }
.awards-banner:hover .go { background:#ffdd8a; }
@media(max-width:900px) {
  .awards-banner { width:min(93%,780px); gap:.65rem; }
  .invitation { flex:1; font-size:1rem; }
  .invitation span { display:block; margin:.2rem 0 0; font-size:.9rem; }
  .go { padding:.6rem; font-size:.9rem; }
}
@media(max-width:420px) {
  .awards-banner { padding:.75rem; gap:.4rem; }
  .award-crest { width:1.9rem; }
  .invitation span { font-size:.82rem; text-wrap:balance; }
}
</style>
