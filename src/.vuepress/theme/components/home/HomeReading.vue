<template>
  <section class="home-panel home-reading" aria-label="Your reading">
    <template v-if="reading?.scene">
      <div class="home-label">
        <ReaderIcon :name="reading.label === 'Return to Bookmark' ? 'bookmark' : 'book'" />{{ reading.label }}
      </div>
      <h2>{{ hideSpoilers ? (reading.detail || 'Saved album') : reading.title }}</h2>
      <div class="home-stats">
        <span v-if="!hideSpoilers">{{ reading.detail }}</span>
        <span>Scene {{ reading.scene }} of {{ reading.scenes }}</span>
      </div>
      <div class="home-progress" aria-hidden="true">
        <span :style="{ width: (reading.scene / reading.scenes * 100) + '%' }"></span>
      </div>
      <router-link class="home-button" :to="reading.to">Resume at Scene {{ reading.scene }}<SpoilerBadge :to="reading.to" /><ReaderIcon name="next" /></router-link>
    </template>
    <template v-else-if="reading?.caughtUp">
      <div class="home-label"><ReaderIcon name="check" />All caught up</div>
      <h2>You’ve finished the latest episode</h2>
      <p>Revisit the {{ activeSeasonLabel }} archive or pick up an earlier season.</p>
      <router-link class="home-button" to="/albums/">Browse albums<ReaderIcon name="next" /></router-link>
    </template>
    <template v-else-if="reading">
      <div class="home-label"><ReaderIcon name="book" />{{ reading.label }}</div>
      <h2>{{ hideSpoilers ? activeSeasonLabel + ' · ' + reading.detail : reading.title }}</h2>
      <p>{{ reading.remaining }} {{ reading.remaining === 1 ? 'episode' : 'episodes' }} to catch up on</p>
      <router-link class="home-button" :to="reading.to">Read {{ reading.detail }}<SpoilerBadge :to="reading.to" /><ReaderIcon name="next" /></router-link>
    </template>
    <p v-else-if="loading && !error" role="status">Loading your reading progress…</p>
    <template v-else-if="!error">
      <div class="home-label"><ReaderIcon name="compass" />New to CBR?</div>
      <h2>Start with {{ activeSeasonLabel }}</h2>
      <p>{{ competitors }} civilizations face off in a CPU-only game of Civilization V. Follow the action through narrated screenshots.</p>
      <router-link v-if="opening" class="home-button" :to="opening.path">Read {{ opening.label }}<ReaderIcon name="next" /></router-link>
      <router-link v-else class="home-button" to="/start-here/">Start here<ReaderIcon name="next" /></router-link>
    </template>
    <div v-if="error" class="home-error" role="status">
      Your reading progress couldn’t refresh.
      <button type="button" class="home-link" @click="$emit('retry')"><ReaderIcon name="retry" :size="16" />Retry</button>
    </div>
  </section>
</template>

<script setup>
import { activeSeasonLabel } from '../../../../shared/seasons.mjs';
import ReaderIcon from '../albums/ReaderIcon.vue';

defineProps({ reading: Object, opening: Object, competitors: Number, hideSpoilers: Boolean, loading: Boolean, error: Boolean });
defineEmits(['retry']);
</script>
