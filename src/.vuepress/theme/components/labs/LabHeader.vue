<template>
  <header class="lab-header">
    <div class="lab-bar">
      <span class="supporter-eyebrow">Season {{ season }} · Local preview</span>
      <nav aria-label="Local previews">
        <router-link v-for="item in pages" :key="item.slug" :to="'/labs/' + item.slug + '/'">
          <ReaderIcon :name="item.icon" :size="16" />{{ item.label }}
        </router-link>
      </nav>
    </div>
    <div class="lab-line">
      <div><h1>{{ title }}</h1><p>{{ description }}</p></div>
      <slot />
    </div>
  </header>
</template>

<script setup>
import ReaderIcon from '../albums/ReaderIcon.vue';
import '../supporters/supporterPages.css';
import './labs.css';

defineProps({ title: String, description: String, season: { type: Number, default: 5 } });
const pages = [
  { slug: 'my-power-rankings', icon: 'list', label: 'Rankings' },
  { slug: 'community-season', icon: 'calendar', label: 'Season' },
  { slug: 'prediction-market', icon: 'chart', label: 'Exchange' },
];
</script>
