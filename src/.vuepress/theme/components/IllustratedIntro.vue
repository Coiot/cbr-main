<template>
  <header class="illustrated-intro">
    <div class="title"><slot name="title" /></div>
    <div class="drawing"><slot name="drawing" /></div>
    <div class="copy"><slot /></div>
  </header>
</template>

<style scoped>
.illustrated-intro {
  display: grid;
  hyphens: none;
  grid-template-columns: minmax(0, 1fr) var(--drawing-width, 23%);
  column-gap: clamp(1.5rem, 4vw, 3.5rem);
}
.title { align-self: end; text-wrap: balance; }
.copy { align-self: start; }
.drawing {
  grid-column: 2;
  grid-row: 1 / 3;
  align-self: center;
}
.drawing :slotted(img) {
  display: block;
  width: 100%;
  height: auto;
}
@media (max-width: 54rem) {
  .illustrated-intro {
    grid-template-columns: minmax(0, 1fr) min(26%, 8rem);
    column-gap: 1rem;
    align-items: center;
  }
  .title { align-self: center; }
  .drawing { grid-row: 1; }
  .copy { grid-column: 1 / -1; }
}
</style>
