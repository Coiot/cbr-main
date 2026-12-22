<template>
  <nav class="exchange-nav" aria-label="Cylinder Exchange">
    <router-link v-for="item in items" :key="item.name" custom :to="item.to" v-slot="{ href, navigate }">
      <a :href="href" :aria-current="item.name === current ? 'page' : undefined" @click="navigate">{{ item.label }}</a>
    </router-link>
  </nav>
  <router-link v-if="!hideProfile" class="reader" aria-label="My reader profile" :aria-current="section === 'Profile' ? 'page' : undefined"
    :to="six ? '/labs/community-season/?season=6&activity=profile' : weekLocation('Profile',0)">
    <FavoriteCivIcon :civ="profile?.favorite"><ReaderIcon name="profile" :size="20" /></FavoriteCivIcon>
    <span class="name">{{ profile?.name || 'My profile' }}</span>
  </router-link>
</template>
<script setup>
import { useReaderSession } from './readerSession.mjs';
const store = useReaderSession();
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { readLocation, weekLocation, marketPath, seasonKey } from '../communitySeason/week.mjs';
import FavoriteCivIcon from '../account/FavoriteCivIcon.vue';
import ReaderIcon from '../albums/ReaderIcon.vue';
import { phase, stageAt } from '../communitySeason/seasonGame.mjs';

const props = defineProps({ six:Boolean, section:String, stage:Number, index:Number, profile:Object, rankings:Object, hideProfile:Boolean });
// The trading, live market and replay clocks are independent. Only the replay
// determines which field is safe to show on the Rankings shortcut.
const savedStage = ref(0);
function sync() {
  try {
    const replay = JSON.parse(store.getItem(seasonKey));
    savedStage.value = replay ? stageAt(replay,Date.now()) : 0;
  } catch { savedStage.value = 0; }
}
let timer;
onMounted(() => {
  if (props.stage != null) return;
  sync();
  window.addEventListener('storage',sync);
  timer = setInterval(sync,30000);
});
onBeforeUnmount(() => { window.removeEventListener('storage',sync); clearInterval(timer); });
const current = computed(() => ['Trading','Results'].includes(props.section) ? 'Markets'
  : ['Markets','Rankings','Profile'].includes(props.section) ? props.section : 'Home');
const items = computed(() => {
  if (props.six) return [
    { name:'Home',label:'This Week',to:marketPath+'?season=6' },
    { name:'Markets',label:'Markets',to:marketPath+'?season=6&view=markets' },
    { name:'Rankings',label:'Rankings',to:'/labs/my-power-rankings/?season=6' },
    { name:'Fantasy',label:'Fantasy',to:'/labs/community-season/?season=6&activity=fantasy' },
  ];
  const stage = props.stage ?? savedStage.value;
  const i = props.index ?? readLocation({},stage).active;
  const status = phase(stage,i);
  return [
    { name:'Home', label:'This Week', to:marketPath },
    { name:'Markets', label:'Markets', to:marketPath + '?view=markets' },
    { name:'Rankings', label:'Rankings', to:props.rankings || weekLocation('Rankings',i,status) },
  ];
});
</script>
<style scoped>
.exchange-nav { display:flex; align-items:center; gap:clamp(.65rem,3cqi,2rem); margin-right:auto; }
.exchange-nav a,.reader {
  display:flex; align-items:center; justify-content:center; padding:.3rem .1rem;
  min-height:3rem; border-bottom:3px solid transparent; font-weight:700; font-size:1rem;
  color:var(--color-text-muted); line-height:1.2; white-space:nowrap;
}
.exchange-nav a:is([aria-current],:hover),.reader:is([aria-current],:hover) { color:var(--field-label-color); border-color:var(--accent-color); text-decoration:none; }
.reader { gap:.45rem; padding-inline:.55rem; }
.reader :deep(.favorite-civ-icon) { width:1.65rem; }
.reader .name { max-width:min(15rem,18cqi); text-overflow:ellipsis; overflow:hidden; }
@container lab (max-width:44rem) {
  .reader .name { display:none; }
  .reader { width:44px; padding:0; }
}
@container lab (max-width:30rem) {
  .exchange-nav { gap:clamp(.5rem,3.4cqi,1rem); }
  .exchange-nav a { font-size:clamp(.83rem,4cqi,.98rem); padding-inline:0; }
}
</style>
