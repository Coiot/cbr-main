<template>
  <nav class="edition-nav" aria-label="Albums">
    <div class="archive-width">
      <div class="desktop" @keydown="moveFocus">
        <router-link v-for="item in albumNavItems" :key="item.id" :to="target(item)" custom v-slot="{ href, navigate }">
          <a :href="href" @click="navigate" :aria-current="item.id === edition.id ? 'page' : null"
            :class="{ rankings: item.id === 'pr' }">{{ label(item) }}<SpoilerBadge v-if="item.id === 'pr'" /></a>
        </router-link>
      </div>
      <div class="compact">
        <router-link :to="target(first)" custom v-slot="{ href, navigate }">
          <a :href="href" @click="navigate" :aria-current="first.id === edition.id ? 'page' : null">{{ label(first) }}</a>
        </router-link>
        <details ref="menu" @keydown.esc.prevent="closeMenu(true)" @focusout="leaveMenu">
          <summary>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z" /></svg>
            All seasons
          </summary>
          <div class="menu">
            <router-link v-for="item in albumNavItems" :key="item.id" :to="target(item)" custom v-slot="{ href, navigate }">
              <a :href="href" @click="closeMenu(true); navigate($event)" :aria-current="item.id === edition.id ? 'page' : null">
                {{ item.navLabel }} <SpoilerBadge v-if="item.id === 'pr'" />
              </a>
            </router-link>
          </div>
        </details>
        <router-link :to="target(rankings)" custom v-slot="{ href, navigate }">
          <a :href="href" @click="navigate" :aria-current="edition.id === 'pr' ? 'page' : null">Power Rankings <SpoilerBadge /></a>
        </router-link>
      </div>
    </div>
  </nav>
</template>

<script setup>
import { computed, onMounted, onBeforeUnmount, ref } from 'vue';
import { useRoute } from 'vue-router';
import { albumNavItems, editionNavItems } from '../../../data/editions';

const props = defineProps({ edition: { type: Object, required: true } });
const route = useRoute();
const menu = ref(null);
const mounted = ref(false);
const first = computed(() => props.edition.id === 'pr' ? editionNavItems[0] : props.edition);
const rankings = albumNavItems.find(item => item.id === 'pr');
const label = item => item.navLabel.replace(/^CBRX /, '');
function target(item) {
  if (item.id === props.edition.id) return mounted.value ? route.fullPath : route.path;
  return route.path === '/albums/' ? { path: '/albums/', query: { edition: item.id } } : '/albums/' + item.id + '/';
}
function moveFocus(event) {
  const links = [...event.currentTarget.querySelectorAll('a')];
  const index = links.indexOf(event.target);
  if (index === -1) return;
  const position = { ArrowRight: (index + 1) % links.length, ArrowLeft: (index + links.length - 1) % links.length,
    Home: 0, End: links.length - 1 }[event.key];
  if (position == null) return;
  event.preventDefault();
  links[position].focus();
}
function closeMenu(restore = false) {
  if (!menu.value?.open) return;
  menu.value.open = false;
  if (restore) menu.value.querySelector('summary').focus();
}
function leaveMenu(event) {
  if (event.relatedTarget && !menu.value.contains(event.relatedTarget)) closeMenu();
}
function outside(event) {
  if (!menu.value?.contains(event.target)) closeMenu();
}
onMounted(() => {
  mounted.value = true;
  document.addEventListener('pointerdown', outside);
});
onBeforeUnmount(() => document.removeEventListener('pointerdown', outside));
</script>

<style scoped>
.edition-nav {
  background: var(--panel-bg-color);
  border-bottom: 1px solid var(--panel-border-color);
  color: var(--archive-muted);
}
.desktop, .compact { display: flex; align-items: stretch; justify-content: space-between; gap: .5rem; }
.compact { display: none; }
a, summary {
  display: flex;
  position: relative;
  align-items: center;
  justify-content: center;
  min-height: 3.4rem;
  padding: 0 .375rem;
  color: inherit;
  font-size: 1rem;
  font-weight: 700;
  text-decoration: none;
  cursor: pointer;
}
.edition-nav .spoiler-badge { --spoiler-size: 21px; top: 1px; right: -9px; }
.rankings::before {
  position: absolute;
  left: -1.6vw;
  height: 1.25rem;
  border-left: 1px solid var(--panel-border-color);
  content: "";
}
a:hover, summary:hover, [open] summary, [aria-current="page"] { color: var(--archive-accent); }
[aria-current="page"]::after {
  content: "";
  position: absolute;
  bottom: -1px;
  inset-inline: 0;
  height: 3px;
  background: var(--accent-color);
}
@media (max-width: 930px) {
  .desktop { display: none; }
  .compact { display: flex; gap: .25rem; }
  a, summary { font-size: clamp(.79rem, 3.74vw, .95rem); min-height: 3.1rem; padding: 0 .15rem; }
  details { position: relative; }
  summary { list-style: none; gap: .35rem; }
  summary::-webkit-details-marker { display: none; }
  summary svg { width: 1.05rem; }
  .menu {
    position: absolute;
    z-index: 5;
    top: calc(100% - .2rem);
    left: 50%;
    transform: translateX(-50%);
    width: min(15rem, 76vw);
    max-height: 70dvh;
    overflow: auto;
    background: var(--panel-bg-color);
    color: var(--panel-text-color);
    border: 1px solid var(--panel-border-color);
    border-top: 3px solid var(--accent-color);
    border-radius: .75rem;
    padding: .4rem;
    box-shadow: 0 .75rem 2rem #0006;
  }
  .menu a { min-height: 2.8rem; font-size: 1rem; justify-content: flex-start; padding-inline: .8rem; }
  .menu [aria-current="page"] { background: var(--archive-tint); border-radius: .5rem; }
  .menu [aria-current="page"]::after { display: none; }
}
</style>
