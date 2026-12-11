<template>
  <component v-if="access === 'allowed'" :is="workspace" :key="page.votingView" />
  <div v-else class="supporter-page">
    <h1>Voting workspace</h1>
    <div class="supporter-panel">
      <p v-if="access === 'checking'" role="status">Checking voting access…</p>
      <template v-else-if="access === 'error'">
        <p role="alert">Couldn’t check voting access.</p>
        <button type="button" @click="check">Retry</button>
      </template>
      <template v-else>
        <p>Voting administrators only.</p>
        <button v-if="access === 'signed-out'" type="button" @click="signIn">Sign in</button>
      </template>
    </div>
  </div>
</template>

<script setup>
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref } from 'vue';
import { usePageFrontmatter } from 'vuepress/client';
import { getSupabaseClient } from '../supabaseClient.js';
import { subscribeAccountAuth } from '../account/accountSync.js';
import '../components/supporters/supporterPages.css';

const page = usePageFrontmatter();
const Hub = defineAsyncComponent(() => import('./VotingHub.vue'));
const Ballots = defineAsyncComponent(() => import('./SeasonVoting.vue'));
const workspace = computed(() => page.value.votingView === 'hub' ? Hub : Ballots);
const access = ref('checking');
let client, subscription, accountId, request = 0;

async function check() {
  const run = ++request;
  access.value = accountId ? 'checking' : 'signed-out';
  if (!accountId) return;
  try {
    const { data, error } = await client.rpc('is_season_vote_admin');
    if (run === request) access.value = error ? 'error' : data === true ? 'allowed' : 'denied';
  } catch {
    if (run === request) access.value = 'error';
  }
}

function signIn() { window.dispatchEvent(new CustomEvent('open-account-menu')); }

onMounted(() => {
  client = getSupabaseClient();
  subscription = subscribeAccountAuth(client, session => {
    const next = session?.user?.id ?? null;
    if (next === accountId) return;
    accountId = next;
    check();
  });
});
onBeforeUnmount(() => {
  request++;
  subscription?.unsubscribe();
});
</script>
