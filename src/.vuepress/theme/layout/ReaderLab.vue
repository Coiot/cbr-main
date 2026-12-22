<template>
  <section v-if="failure || !store" class="account-check" role="status">
    {{ failure || 'Opening Cylinder Exchange…' }}
    <button v-if="failure" @click="retry">Retry</button>
  </section>
  <template v-else>
    <div v-if="store.user" class="account-banner" role="status">
      {{ warning || (pending ? 'Saving to your account…' : 'Private preview, Signed in with your reader account') }}
      <button v-if="warning" @click="sync">Refresh</button>
    </div>
    <div v-else class="account-banner guest">
      In guest preview. <button type="button" @click="signIn">Sign in</button> to save new activity to your account. Guest progress stays in this browser.
    </div>
    <SeasonSix v-if="six" :key="[store.user?.id,route.query.preview].join(':')" :layout="$page.frontmatter.layout" />
    <component v-else :is="layouts[$page.frontmatter.layout]" :key="store.user?.id ?? 'guest'" />
  </template>
</template>
<script setup>
import { computed, defineAsyncComponent, onMounted, onBeforeUnmount, provide, ref, shallowRef } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { seasonKey } from '../components/communitySeason/week.mjs';
import { getSupabaseClient } from '../supabaseClient.js';
import { subscribeAccountAuth } from '../account/accountSync.js';
import { createReaderStore, readerSession } from '../components/labs/readerSession.mjs';

const route = useRoute();
const six = computed(() => route.query.season === '6' &&
  !['results','trading'].includes(route.query.view));
const SeasonSix = defineAsyncComponent(() => import('./SeasonSix.vue'));
const layouts = {
  MyPowerRankings:defineAsyncComponent(() => import('./MyPowerRankings.vue')),
  CommunitySeason:defineAsyncComponent(() => import('./CommunitySeason.vue')),
  PredictionMarket:defineAsyncComponent(() => import('./ExchangeReader.vue')),
};
const client = getSupabaseClient();
const store = shallowRef(null), pending = ref(0), failure = ref(''), warning = ref('');
// Descendants capture their own store at mount. Pending requests can never
// acquire the next account's token when a login changes in another tab.
provide(readerSession, () => store.value);
let subscription, current, timer;
async function identify(session) {
  const user = session?.user ?? null;
  if (current && current.user?.id === user?.id && !failure.value) return;
  current?.dispose();
  store.value = null;
  pending.value = 0;
  failure.value = warning.value = '';
  const next = current = createReaderStore(user,client,{
    changed(key) { if (store.value === next) window.dispatchEvent(new StorageEvent('storage',{ key })); },
    pending(count) { if (store.value === next) pending.value = count; },
  });
  try {
    await next.refresh();
    const saved = current === next && user && next.getItem(seasonKey);
    if (saved) {
      const player = JSON.parse(saved).players['account:'+user.id];
      if (player) next.profile = [player.name,player.favorite,player.flair];
    } else if (user && current === next) {
      const [profile, prefs] = await Promise.all([
        client.from('profiles').select('username').eq('id',user.id).maybeSingle(),
        client.from('user_settings').select('settings').eq('user_id',user.id).maybeSingle(),
      ]);
      const name = profile.data?.username, settings = prefs.data?.settings;
      next.profile = [name && !name.includes('@') ? name : 'Member',settings?.favoriteCiv,settings?.customFlair];
    }
    if (current === next) store.value = next;
  } catch {
    if (current === next) failure.value = 'Couldn’t load your private saves. Your guest session is separate.';
  }
}
function signIn() {
  window.dispatchEvent(new CustomEvent('open-account-menu'));
}
async function retry() {
  const { data, error } = await client.auth.getSession();
  if (error) failure.value = 'Couldn’t check your account.';
  else await identify(data.session);
}
async function sync() {
  const active = store.value;
  if (document.hidden || !active?.user) return;
  try {
    await active.refresh();
    if (store.value === active) warning.value = '';
  } catch {
    if (store.value === active) warning.value = 'Account sync unavailable. Check for newer changes before editing.';
  }
}
const removeGuard = useRouter().beforeEach(async (to,from) => {
  if (to.fullPath !== from.fullPath && pending.value) return store.value?.flush();
});
function unload(event) {
  if (pending.value) { event.preventDefault(); event.returnValue = ''; }
}
onMounted(() => {
  subscription = subscribeAccountAuth(client,identify);
  window.addEventListener('beforeunload',unload);
  window.addEventListener('focus',sync);
  timer = setInterval(sync,60000);
});
onBeforeUnmount(() => {
  current?.dispose();
  removeGuard();
  current = null;
  subscription?.unsubscribe();
  clearInterval(timer);
  window.removeEventListener('focus',sync);
  window.removeEventListener('beforeunload',unload);
});
</script>
<style scoped>
.account-banner,.account-check { color:var(--quiet); text-align:center; padding:.7rem 1rem; font-size:.92rem; }
.account-check { padding:4rem 1rem; }
button { color:inherit; cursor:pointer; text-decoration:underline; background:none; border:0; }
</style>
