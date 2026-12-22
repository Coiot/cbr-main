<template>
  <span class="collection-count-badge">
    <svg viewBox="0 0 64 72" aria-hidden="true">
      <path d="M1 11 12 11 12 6 22 6 22 1H42V6H52V11H63V57L32 71 1 57Z" />
    </svg>
    <strong>{{ count }}</strong>
    <span>{{ count === 1 ? 'entry' : 'entries' }}</span>
  </span>
</template>

<script setup>
defineProps({ count: { type: Number, required: true } });
</script>

<style scoped>
.collection-count-badge {
  position: relative;
  display: grid;
  place-items: center;
  align-content: center;
  gap: .14rem;
  width: 3.85rem;
  aspect-ratio: 64 / 72;
  flex: none;
  color: #ffdc90;
  line-height: 1;
  isolation: isolate;
}
.collection-count-badge svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: -1;
  fill: var(--stamp-color, #194444);
  stroke: #c49f65;
  stroke-linejoin: round;
  stroke-width: 1.1;
}
.collection-count-badge strong { font-size: 1.55rem; font-variant-numeric: tabular-nums; }
.collection-count-badge span { font-weight: 800; letter-spacing: .07em; font-size: .59rem; text-transform: uppercase; color: #fff5df; }
</style>
