import { onBeforeUnmount, onMounted, ref } from 'vue';
import { getSupabaseClient } from '../../supabaseClient';
import { getAccountSync, subscribeAccountAuth } from '../../account/accountSync.js';
import { supporterState } from './supportPage.mjs';

export function useSupportAccount() {
  const access = ref({ kind: 'guest' });
  const checking = ref(false), message = ref('');
  let user, sync, subscription, generation = 0;

  async function check(force = false) {
    if (!user || checking.value) return;
    const request = generation;
    checking.value = true;
    message.value = '';
    const result = await sync.refreshSupporter(user, { force });
    if (request !== generation) return;
    checking.value = false;
    if (result.error) {
      access.value = { kind: 'unavailable' };
      return;
    }
    const { status, site_owner, expires_at } = result.data || {};
    access.value = supporterState(result.allowed, status, site_owner, expires_at);
    if (force && !result.allowed) message.value = 'No active support found. Check that you signed in with your Ko-fi payment email.';
  }

  // The account menu also publishes manual checks, sign-in updates and expiry.
  function onProfile({ detail }) {
    const profile = detail?.profile;
    if (!user || user.id !== detail?.userId || !profile?.supporter_status) return;
    access.value = supporterState(profile.can_edit, profile.supporter_status, profile.site_owner, profile.supporter_expires_at);
    message.value = '';
  }
  onMounted(() => {
    const client = getSupabaseClient();
    if (!client) return;
    sync = getAccountSync(client);
    window.addEventListener('account-profile-updated', onProfile);
    subscription = subscribeAccountAuth(client, session => {
      if (user?.id === session?.user?.id) return;
      generation++;
      user = session?.user;
      access.value = { kind: user ? 'checking' : 'guest' };
      checking.value = false;
      message.value = '';
      if (user) check();
    });
  });
  onBeforeUnmount(() => {
    generation++;
    subscription?.unsubscribe();
    window.removeEventListener('account-profile-updated', onProfile);
  });

  function openAccount() { window.dispatchEvent(new CustomEvent('open-account-menu')); }
  return { access, checking, message, check, openAccount };
}
