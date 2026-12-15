<template>
  <span v-if="concealed || $spoilers.warns(to)" class="spoiler-badge" :data-placement="placement"
    role="img" :aria-label="label" :title="label">
    <svg aria-hidden="true" viewBox="0 0 40 40">
      <path fill="#fff" d="M4 19Q19 1 33 17l3-1Q21 39 4 19Z"/>
      <circle cx="19.5" cy="19" r="6.4" fill="#230b23"/>
      <circle cx="21.5" cy="17" r="2" fill="white"/>
      <path fill="#ffdf91" d="M13 27l4 1-4 5zm7 1 4-1q2 4 5 0c0 6-7 6-9 1Z"/>
    </svg>
  </span>
</template>

<script setup>
defineProps({
  to: [String, Object],
  // The reader can conceal unread slides before a site-wide preference is set.
  concealed: Boolean,
  label: { type: String, default: 'May contain spoilers' },
  placement: { type: String, default: 'corner' },
});
</script>

<style>
/* Anchor to the nearest label, icon or control without adding a flex/grid item.
   Keep existing positioned containers and their stretched link targets intact. */
:where(a, button, span, strong):where(:has(> .spoiler-badge)) { position: relative; }
.spoiler-icon { display: inline-flex; flex: none; }
span.spoiler-badge {
  position: relative;
  z-index: 1;
  display: block;
  flex: none;
  width: var(--spoiler-size, 24px);
  height: var(--spoiler-size, 24px);
  filter: drop-shadow(0 1px 1px #0005);
}
/* Grow the disc independently of the eye and the anchor's footprint. */
.spoiler-badge::before {
  content: "";
  position: absolute;
  inset: -1px;
  border-radius: 50%;
  background: linear-gradient(#fa7bc6, var(--control-magenta) 35%, #790057 77%, #dc0082);
}
span.spoiler-badge > svg {
  /* The eye is filled artwork. Button and link icon strokes distort the pupil. */
  stroke: none;
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
span.spoiler-badge:where([data-placement="corner"], [data-placement="text"], [data-placement="inset"]) {
  position: absolute;
  top: -9px;
  right: -9px;
}
.spoiler-icon > .spoiler-badge { --spoiler-size: 21px; top: -13px; right: -8px; }
.spoiler-badge[data-placement="text"] { --spoiler-size: 21px; top: -11px; right: -19px; }
.spoiler-badge[data-placement="inset"] { top: 6px; right: 6px; }
.spoiler-badge[data-placement="inline"] { --spoiler-size: 18px; }
.spoiler-badge[data-placement="thumbnail"] {
  --spoiler-size: var(--preview-eye-size, 34px);
  place-self: center;
}
@media (forced-colors: active) {
  span.spoiler-badge { forced-color-adjust: none; }
}
</style>
