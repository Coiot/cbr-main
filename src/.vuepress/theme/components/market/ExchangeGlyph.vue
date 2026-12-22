<template>
  <!-- These states always show the site’s Horus Eye, independent of spoiler preferences. -->
  <SpoilerBadge v-if="name === 'horus'" placement="legend" concealed label="Horus Eye" aria-hidden="true" />
  <svg v-else viewBox="0 0 32 32" width="22" height="22" aria-hidden="true" fill="currentColor" fill-rule="evenodd">
    <path :d="paths[name]" />
  </svg>
</template>

<script setup>
defineProps({ name: { type:String, required:true } });
const paths = {
  trade: 'M3 8h17V3l10 7-10 7v-5H3zM29 24H12v5L2 22l10-7v5h17z',
  shares: 'M2 5h23v17H2zM5 8v11h17V8zM7 24h20V10h3v17H7zM8 17v-5h2v5zm4 0V10h3v7zm5 0v-4h2v4z',
  payouts: 'M9 3h14l7 8-14 14L2 11zm2 8 5 8 5-8-5-5zM4 26h24v3H4z',
  wallet: 'M2 8l21-6v6h6v5h-3v-2H5v14h21v-2h3v5H2zm5 0h13V6zM18 18l4-4h9v8h-9zm4 0 2 2 2-2-2-2z',
  crown: 'M2 7l8 7 6-11 6 11 8-7-4 15H6zM13 16l3 4 3-4-3-4zM6 24h20v3H6z',
  compass: 'M16 0l3 9 8-4-4 8 9 3-9 3 4 8-8-4-3 9-3-9-8 4 4-8-9-3 9-3-4-8 8 4zM10 16l6 6 6-6-6-6z',
  rise: 'M2 15 16 2l14 13v6L16 8 2 21zm5 6 9-8 9 8v6l-9-8-9 8zm6 6 3-3 3 3-3 3z',
  level: 'M2 10h28v4H2zm0 8h28v4H2z',
  flag: 'M4 2h4v28H4zm6 2h18l-6 7 6 7H10z',
  replay: 'M3 3l4 4a13 13 0 1 1-3 15l4-2a9 9 0 1 0 2-10l5 5H3z',
  pause: 'M6 4h7v24H6zm13 0h7v24h-7z',
  play: 'M7 3l21 13L7 29z',
  settings: 'M2 7h6V4h6v10H8v-3H2zm14 0h14v4H16zM2 21h14v4H2zm16-3h6v3h6v4h-6v3h-6z',
};
</script>
