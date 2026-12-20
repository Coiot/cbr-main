<template>
  <article class="spotlight-scene" :data-scene="scene.to"
    :class="{ 'is-featured': featured, 'is-selected': selecting && selected }">
    <div class="artwork">
      <img v-if="image" :key="image" :src="image" alt="" width="640" height="360"
        :loading="featured ? 'eager' : 'lazy'" decoding="async" @error="imageError" />
      <span v-else class="missing">Scene preview unavailable</span>
      <div v-if="canPreview && !expanded" class="hover-preview" aria-hidden="true"><span>{{ scene.excerpt }}</span></div>
      <span v-if="viewed" class="viewed">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" />
        </svg>
        Viewed
      </span>
      <span class="scene-label">{{ label }}</span>
      <span v-if="selecting" class="tick" aria-hidden="true">
        <svg v-if="selected" viewBox="0 0 24 24"><path d="m5 12 5 5L19 7" /></svg>
      </span>
      <button v-else-if="image" ref="expandButton" class="enlarge" type="button"
        aria-haspopup="dialog" :aria-label="'Enlarge image for ' + label" title="Enlarge image" @click="enlarged = true">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />
        </svg>
      </button>
    </div>

    <div class="scene-info">
      <div v-if="featured" class="feature-top">
        <span>{{ featureLabel || (scene.editorial ? 'Editor’s Pick' : 'Community Pick') }}</span>
        <div class="controls"><slot name="controls" /></div>
      </div>
      <div class="scene-copy">
        <h2>
          <button v-if="selecting" type="button" class="spotlight-scene-link" :aria-pressed="selected"
            :aria-label="'Select ' + description" @click="emit('toggle-select', scene)">{{ scene.title }}</button>
          <a v-else class="spotlight-scene-link" :href="router.resolve(scene.to).href" :aria-label="'Read ' + description"
            @click="read">{{ scene.title }}</a>
        </h2>
        <p v-if="(featured || !onOpenScene) && scene.episodeTitle" class="album">{{ scene.episodeTitle }}</p>
        <p v-if="scene.excerpt && (featured || (canPreview && expanded))" class="excerpt">{{ scene.excerpt }}</p>
      </div>

      <div v-if="badges.length" class="feedback">
        <ul :aria-label="scene.personal ? 'Your reactions' : 'Community reactions'">
          <li v-for="badge in badges" :key="badge.key" :class="{ match: badge.match }" :title="badge.label">
            <span aria-hidden="true">{{ badge.emoji }}</span>
            <span :class="{ hidden: !scene.personal }">{{ badge.label }}</span>
            <span v-if="!scene.personal">{{ badge.count.toLocaleString() }}</span>
          </li>
        </ul>
        <span v-if="!scene.personal" class="total">{{ total.toLocaleString() }} {{ total === 1 ? 'reaction' : 'reactions' }}</span>
      </div>
      <div v-if="!selecting && onOpenScene" class="scene-actions">
        <span v-if="featured" class="read" aria-hidden="true">Read scene <span aria-hidden="true">→</span></span>
        <button v-else-if="canPreview" class="preview" type="button" :aria-expanded="expanded"
          :aria-label="(expanded ? 'Hide narration for ' : 'Preview narration for ') + label" @click="expanded = !expanded">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10" /></svg>
          {{ expanded ? 'Hide' : 'Preview' }}
        </button>
        <div class="actions">
          <button v-if="onToggleStar" ref="starButton" type="button" :aria-label="favouriteTitle + ' · ' + label" :title="favouriteTitle"
            :aria-pressed="signedIn ? starred : null" :aria-haspopup="signedIn ? null : 'dialog'"
            :aria-expanded="signedIn ? null : signInOpen" :aria-controls="signInOpen ? signInId : null"
            :disabled="starPending" @click.stop="handleStar">
            <svg viewBox="0 0 24 24" aria-hidden="true" :class="{ saved: starred }">
              <path v-if="myReaction === 'heart'" d="M12 21 3.7 12.8C-2.7 5.9 6.4-.1 12 6.1 17.6-.1 26.7 5.9 20.3 12.8Z" />
              <path v-else d="m12 2 3 6.4 7 .9-5.1 5 1.2 7-6.1-3.4-6.1 3.4 1.2-7-5.1-5 7-.9Z" />
            </svg>
          </button>
          <CollectionPopover v-if="signInOpen" :anchor="starButton" :popover-id="signInId"
            title="Star this scene" close-label="Close sign-in" @close="signInOpen = false">
            <p class="star-intro">Sign in with a free account to save this scene to My favourites.</p>
            <EmailSignInForm :scene-number="0" />
          </CollectionPopover>
          <CollectionButton v-if="collectionScenes.length" :scenes="collectionScenes" />
        </div>
      </div>
    </div>
    <SpotlightImageDialog v-if="enlarged" :src="scene.previewUrl || image" :fallback="image"
      :title="scene.title" :label="label" @close="closeImage" />
  </article>
</template>

<script setup>
import { computed, ref, useId, watch } from 'vue';
import { useRouter } from 'vue-router';
import EmailSignInForm from '../account/EmailSignInForm.vue';
import CollectionButton from '../collections/CollectionButton.vue';
import CollectionPopover from '../collections/CollectionPopover.vue';
import { validCollectionPath } from '../collections/collectionModel.mjs';
import { MOODS, normalizeReaction, sceneAlbumLabel } from './spotlightModel.mjs';
import SpotlightImageDialog from './SpotlightImageDialog.vue';

const props = defineProps({
  scene: { type: Object, required: true },
  reactions: { type: Array, default: () => [] },
  featured: Boolean, featureLabel: String, mood: String, viewed: Boolean,
  signedIn: Boolean, starred: Boolean, myReaction: String, starPending: Boolean, selecting: Boolean, selected: Boolean,
  // Supporter showcases reuse the scene card without Spotlight's account or navigation handlers.
  onOpenScene: Function, onToggleStar: Function,
});
const router = useRouter();
const emit = defineEmits(['open-scene', 'toggle-star', 'toggle-select']);
const label = computed(() => sceneAlbumLabel(props.scene, true) + ' · Scene ' + props.scene.sceneNumber);
const description = computed(() => props.scene.title + ', ' + label.value);
const canPreview = computed(() => !props.featured && !props.selecting && !!props.scene.excerpt);
const collectionScenes = computed(() => validCollectionPath(props.scene.path)
  ? [{ path: props.scene.path, number: props.scene.sceneNumber }] : []);

const expanded = ref(false);
const enlarged = ref(false);
const expandButton = ref(null);
const failed = ref(false);
const useOriginal = ref(false);
const image = computed(() => {
  if (failed.value) return '';
  if (!props.featured && !useOriginal.value && props.scene.thumbnailUrl) return props.scene.thumbnailUrl;
  return props.scene.previewUrl;
});
function imageError() {
  if (image.value !== props.scene.previewUrl && props.scene.previewUrl) useOriginal.value = true;
  else failed.value = true;
}
function closeImage() {
  enlarged.value = false;
  expandButton.value?.focus({ preventScroll: true });
}
function read(event) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
  event.preventDefault();
  if (props.onOpenScene) emit('open-scene', props.scene.to);
  else router.push(props.scene.to);
}

const starButton = ref(null);
const signInId = `star-signin-${useId()}`;
const signInOpen = ref(false);
function handleStar() {
  if (props.signedIn) emit('toggle-star', props.scene);
  else signInOpen.value = !signInOpen.value;
}
watch(() => props.signedIn, () => { signInOpen.value = false; });

function reaction(key) { return props.reactions.find(r => normalizeReaction(r.key) === key); }
const favouriteTitle = computed(() => {
  if (props.starred) return props.myReaction === 'heart' ? 'Remove your heart' : 'Remove your star';
  if (props.myReaction) return 'Replace your ' + (reaction(props.myReaction)?.label || props.myReaction) + ' reaction with a star';
  return 'Star this scene';
});
const total = computed(() => props.scene.total ?? Object.values(props.scene.reactions || {}).reduce((a,b) => a + b, 0));
const badges = computed(() => {
  const keys = !props.scene.personal && MOODS.find(mood => mood.key === props.mood)?.reactions;
  return Object.entries(props.scene.reactions || {}).filter(([,count]) => count > 0).map(([key, count]) => {
    const info = reaction(key);
    return { key, count, match: !!keys && keys.includes(key), emoji: info?.emoji || '✦', label: info?.label || key };
  }).sort((a,b) => Number(b.match) - Number(a.match) || b.count - a.count || a.key.localeCompare(b.key)).slice(0, 3);
});

watch(() => props.scene.to, () => {
  failed.value = useOriginal.value = enlarged.value = expanded.value = signInOpen.value = false;
});
</script>

<style scoped>
.spotlight-scene {
  --muted: color-mix(in srgb, var(--panel-text-color) 73%, var(--panel-bg-color));
  --tint: color-mix(in srgb, var(--accent-color) 12%, var(--panel-bg-color));
  position: relative;
  isolation: isolate;
  container: scene-card / inline-size;
  display: flex;
  flex-direction: column;
  min-width: 0;
  color: var(--panel-text-color);
  background: var(--panel-bg-color);
  border: 1px solid var(--edge, var(--panel-border-color));
  border-radius: .95rem;
  scroll-margin-block: calc(var(--navbar-height) + 1rem) 5rem;
}
.spotlight-scene, .spotlight-scene * { box-sizing: border-box; }
.spotlight-scene.is-selected { border-color: var(--field-label-color); background: var(--tint); }
.spotlight-scene.is-featured {
  display: grid;
  grid-template-columns: minmax(0, 1.24fr) minmax(0, 1fr);
  border-radius: 1.15rem;
  border-color: color-mix(in srgb, var(--field-label-color) 50%, var(--panel-border-color));
}
.spotlight-scene.is-showcase {
  display: grid;
  grid-template-columns: min(46%, 22rem) minmax(0, 1fr);
}
.spotlight-scene p, .spotlight-scene h2, .spotlight-scene ul { margin: 0; padding: 0; }
.spotlight-scene button {
  font: inherit;
  color: inherit;
  border: none;
  background: none;
  padding: 0;
  cursor: pointer;
}
.spotlight-scene button:disabled { opacity: .6; cursor: wait; }
svg {
  width: 1.18rem;
  height: 1.18rem;
  stroke: currentColor;
  stroke-width: 1.8;
  fill: none;
  stroke-linejoin: round;
  stroke-linecap: round;
}
.artwork {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
  background: #101010;
  color: white;
  border-radius: .9rem .9rem 0 0;
  overflow: hidden;
}
.is-featured .artwork, .is-showcase .artwork {
  height: 100%;
  min-width: 0;
  border-radius: inherit;
  border-top-right-radius: 0;
  border-bottom-right-radius: 0;
}
.artwork img, .missing { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.is-featured img, .is-showcase img { object-fit: contain; }
.missing { display: grid; place-items: center; color: #ccc; font-size: .88rem; }
.viewed, .scene-label, .spotlight-scene .enlarge, .tick {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: .35rem;
  position: absolute;
  background: rgb(10 10 10 / 88%);
  color: #fff;
  border: 1px solid rgb(255 255 255 / 18%);
  border-radius: .5rem;
  font-size: .76rem;
  font-weight: 700;
  line-height: 1.3;
}
.viewed, .scene-label { left: .6rem; padding: .3rem .52rem; max-width: calc(100% - 1.2rem); }
.scene-label { bottom: .6rem; }
.is-featured .scene-label { font-size: .9rem; left: 1rem; bottom: 1rem; padding: .42rem .65rem; }
.viewed { top: .6rem; color: #f4f4f4; }
.viewed svg { width: .94rem; height: .94rem; }
.spotlight-scene .enlarge, .tick { z-index: 2; top: .55rem; right: .55rem; width: 2.25rem; height: 2.25rem; }
.is-showcase .enlarge { min-width: 44px; }
.tick { pointer-events: none; border: 2px solid white; width: 1.65rem; height: 1.65rem; }
.is-selected .tick { color: #171717; background: var(--accent-color); border-color: var(--accent-color); }
.spotlight-scene .enlarge:hover { background: var(--accent-color); color: #171717; }
.hover-preview {
  position: absolute;
  inset: 0;
  padding: 2.75rem 1rem 2.6rem;
  display: grid;
  align-content: center;
  background: rgb(11 11 11 / 86%);
  opacity: 0;
  pointer-events: none;
}
.hover-preview span {
  display: -webkit-box;
  font-size: .94rem;
  line-height: 1.4;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  overflow: hidden;
  overflow-wrap: anywhere;
}
@container (max-width: 17rem) {
  .hover-preview span { -webkit-line-clamp: 2; }
}
@container (max-width: 14.5rem) {
  .hover-preview { display: none; }
}
.spotlight-scene:has(.spotlight-scene-link:focus-visible) .hover-preview { opacity: 1; }
@media (hover: hover) {
  .spotlight-scene:has(.spotlight-scene-link:hover) {
    border-color: color-mix(in srgb, var(--field-label-color) 68%, var(--panel-border-color));
  }
  .spotlight-scene:has(.spotlight-scene-link:hover) .hover-preview { opacity: 1; transition-delay: .3s; }
}
@media (prefers-reduced-motion: no-preference) {
  .hover-preview { transition: opacity .15s; }
}
.scene-info {
  min-width: 0;
  display: flex;
  flex-direction: column;
  flex: 1;
  padding: 1rem 1rem .6rem;
  gap: .8rem;
  overflow-wrap: anywhere;
}
.is-featured .scene-info {
  justify-content: center;
  gap: clamp(.7rem, 1.1cqi, 1.15rem);
  padding: clamp(1rem, 2.2cqi, 2rem) clamp(1rem, 2.6cqi, 2.25rem);
}
.is-showcase .scene-info { justify-content: center; padding: clamp(1rem, 3cqi, 2rem); }
.scene-copy { display: flex; flex-direction: column; gap: inherit; }
.feature-top, .feedback, .feedback ul, .feedback li, .actions, .scene-actions, .controls {
  display: flex;
  align-items: center;
}
.feature-top { gap: .5rem; justify-content: space-between; flex-wrap: wrap; }
.feature-top > span::before { content: ""; width: .52rem; height: .52rem; background: currentColor; transform: rotate(45deg); }
.feature-top > span { display: inline-flex; gap: .52rem; align-items: center; color: var(--field-label-color); font-weight: 800; font-size: .81rem; letter-spacing: .09em; text-transform: uppercase; }
.controls { gap: .45rem; }
.spotlight-scene h2 { font-size: 1.2rem; line-height: 1.25; font-weight: 700; letter-spacing: -.012em; text-shadow: none; }
.is-featured h2 { font-size: clamp(1.65rem, 2.85cqi, 2.55rem); line-height: 1.09; letter-spacing: -.035em; }
.spotlight-scene .spotlight-scene-link {
  color: inherit;
  text-decoration: none;
  font: inherit;
  text-align: left;
  text-shadow: none;
}
/* The single scene link covers the card. Secondary actions sit above it. */
.spotlight-scene-link::after { content: ''; position: absolute; inset: 0; z-index: 1; border-radius: .95rem; }
.spotlight-scene .spotlight-scene-link:focus-visible { outline: none; }
.spotlight-scene-link:focus-visible::after,
.spotlight-scene button:not(.spotlight-scene-link):focus-visible { outline: 3px solid var(--field-label-color); outline-offset: 3px; }
.spotlight-scene .album { color: var(--muted); font-size: .9rem; margin-top: -.3rem; }
.spotlight-scene .excerpt { font-size: .95rem; line-height: 1.48; color: var(--muted); }
.is-featured .excerpt {
  font-size: 1.03rem;
  color: var(--panel-text-color);
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 4;
  overflow: hidden;
}
.feedback { flex-wrap: wrap; gap: .55rem; color: var(--muted); font-size: .8rem; }
.spotlight-scene:not(.is-featured) .feedback { margin-top: auto; }
.feedback ul { list-style: none; flex-wrap: wrap; gap: .32rem; }
.feedback li {
  gap: .28rem;
  color: var(--panel-text-color);
  background: var(--panel-bg-soft-color);
  border: 1px solid var(--panel-border-color);
  border-radius: .48rem;
  padding: .17rem .37rem;
  line-height: 1.4;
  font-variant-numeric: tabular-nums;
}
.feedback li.match { border-color: var(--field-label-color); background: var(--tint); }
.feedback li span:first-child { font-size: .9rem; }
.hidden { position: absolute; width: 1px; height: 1px; padding: 0; clip-path: inset(50%); overflow: hidden; }
.scene-actions { gap: .4rem; flex-wrap: wrap; padding-top: .48rem; border-top: 1px solid var(--panel-border-color); }
.is-featured .scene-actions { border: none; padding-top: .25rem; }
.actions { margin-left: auto; gap: .2rem; }
.scene-actions button, .actions :deep(.collection-icon) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  position: relative;
  z-index: 2;
  min-width: 2.3rem;
  min-height: 2.3rem;
  color: var(--muted);
  background: transparent;
  border-radius: .6rem;
  border: none;
  padding: 0;
}
.actions .saved { color: var(--field-label-color); fill: currentColor; }
.star-intro { margin: 0 0 1rem; font-size: .95rem; }
.controls { position: relative; z-index: 2; }
.scene-actions .preview { gap: .35rem; padding: 0 .38rem; margin-left: -.38rem; font-size: .86rem; }
.preview svg { width: 1rem; height: 1rem; }
.scene-actions button:hover, .scene-actions button[aria-expanded=true], .actions :deep(.collection-icon.active),
.actions :deep(.collection-icon:hover) { color: var(--field-label-color); background: var(--tint); }
.read { padding: .72rem 1.2rem; font-size: .95rem; font-weight: 800; color: #191919; background: var(--accent-color); border-radius: .6rem; }
.spotlight-scene:has(.spotlight-scene-link:hover) .read { background: color-mix(in srgb, var(--accent-color) 83%, white); }
@media (pointer: coarse) {
  .spotlight-scene .enlarge, .scene-actions button, .actions :deep(.collection-icon) { min-width: 44px; min-height: 44px; }
}
/* At intermediate widths, let the controls span the card so the image stays 16:9. */
@container scene-card (29rem < width <= 52rem) {
  .is-featured .scene-info { display: contents; }
  .is-featured .feature-top { grid-area: 1 / 1 / 2 / -1; margin: .75rem 1rem; }
  .is-featured .artwork {
    grid-area: 2 / 1;
    align-self: center;
    width: calc(100% - 2rem);
    height: auto;
    margin-inline: 1rem;
    border-radius: .65rem;
  }
  .is-featured .scene-label { left: .55rem; bottom: .55rem; font-size: .76rem; padding: .3rem .52rem; }
  .is-featured .scene-copy { grid-area: 2 / 2; justify-content: center; margin-right: 1rem; }
  .is-featured h2 { font-size: clamp(1.3rem, 3.7cqi, 1.65rem); }
  .is-featured .excerpt { font-size: .96rem; }
  .is-featured .feedback { grid-area: 3 / 1; margin: .75rem 1rem; }
  .is-featured .scene-actions { grid-area: 3 / 2; margin: .75rem 1rem .75rem 0; padding: 0; gap: .2rem; }
  .read { padding-inline: clamp(.5rem, 5cqi - 1rem, 1.2rem); }
}
@container scene-card (max-width: 29rem) {
  .is-featured .artwork, .is-featured .scene-info { grid-column: 1 / -1; }
  .is-featured .artwork { height: auto; border-radius: 1.1rem 1.1rem 0 0; }
}
@container scene-card (max-width: 31rem) {
  .is-showcase .artwork, .is-showcase .scene-info { grid-column: 1 / -1; }
  .is-showcase .artwork { height: auto; border-radius: .9rem .9rem 0 0; }
}
@container scene-card (max-width: 19rem) {
  .feature-top { gap: .3rem; }
  .feature-top > span { font-size: .72rem; gap: .34rem; letter-spacing: .055em; }
}
@container scene-card (max-width: 26rem) {
  .scene-info, .is-featured .scene-info { padding: .9rem; }
  .scene-actions { gap: .15rem; }
  .read { padding-inline: .85rem; }
}
</style>
