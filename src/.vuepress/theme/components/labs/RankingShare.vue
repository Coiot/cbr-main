<template>
  <LabDialog title="Share my rankings" @dismiss="$emit('dismiss')">
    <div class="lab-switch" v-if="order.length > 5" role="group" aria-label="Ranks to share">
      <button :aria-pressed="!all" @click="all = false">Top five</button>
      <button :aria-pressed="all" @click="all = true">Full list</button>
    </div>
    <label v-if="!all && moves.length" class="with-moves">
      <input v-model="includeMoves" type="checkbox"> Include changes since Episode {{ episode - 1 }}
    </label>
    <p v-if="failed" role="alert">Preview unavailable. You can still copy the text.</p>
    <canvas ref="card" v-show="ready" role="img" :aria-label="text" />
    <small>Only your rankings are shared. Official results stay hidden.</small>
    <div class="lab-actions">
      <button @click="copy">Copy text</button>
      <button class="primary" @click="download" :disabled="!ready">Download PNG</button>
    </div>
    <p v-if="notice" role="status">{{ notice }}</p>
    <textarea ref="fallback" v-if="manual" readonly rows="6" :value="text" aria-label="Your rankings as text" />
  </LabDialog>
</template>

<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { withBase } from 'vuepress/client';
import LabDialog from './LabDialog.vue';
import atlas from '../voting/s5FinalMap.json';

defineEmits(['dismiss']);
const props = defineProps({ order: Array, profiles: Map, episode: Number, moves: Array });
const all = ref(false), ready = ref(false), failed = ref(false), manual = ref(false);
const includeMoves = ref(false);
const changes = computed(() => includeMoves.value && !all.value ? props.moves.map(({ change }) =>
  change == null ? 'New' : change === 0 ? '–' : (change > 0 ? '↑' : '↓') + Math.abs(change)) : []);
const notice = ref(''), card = ref(null), fallback = ref(null);
const picks = computed(() => all.value ? props.order : props.order.slice(0, 5));
const title = computed(() => 'My Power Rankings' + (all.value ? '' : ', Top five'));
const text = computed(() => ['CBR Season 5, Episode ' + props.episode + ', ' + title.value,
  ...picks.value.map((name, i) => (i + 1) + '. ' + name + (changes.value.length ? '  ' + changes.value[i] : '')),
  ...(changes.value.length ? ['Changes from my Episode ' + (props.episode - 1) + ' draft'] : [])].join('\n'));
let sprite;
onMounted(async () => {
  const image = new Image();
  image.src = withBase('/voting/s5/roster-emblems.webp');
  [sprite] = await Promise.all([image.decode().then(() => image, () => null), document.fonts.ready]);
  if (card.value) draw();
});
watch([all, changes], () => { manual.value = false; notice.value = ''; if (ready.value) draw(); });
function draw() {
  const canvas = card.value, ctx = canvas.getContext('2d');
  if (!ctx) { failed.value = true; return; }
  const count = picks.value.length, columns = Math.ceil(count / 21), rows = Math.ceil(count / columns);
  const width = canvas.width = columns === 1 ? 850 : columns * 440 + 80;
  const step = count <= 5 ? 135 : 68;
  const height = canvas.height = 222 + rows * step + (changes.value.length ? 54 : 0);
  const col = (width - 80) / columns;
  const gold = '#ffda8d', ivory = '#fff9e9';
  ctx.fillStyle = '#0e1c38'; ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#204480'; ctx.fillRect(22, 22, width - 44, 147);
  ctx.strokeStyle = '#c59f59';
  ctx.lineWidth = 3; ctx.strokeRect(12, 12, width - 24, height - 24);
  ctx.lineWidth = 1; ctx.strokeRect(21, 21, width - 42, height - 42);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  function label(value, x, y, size, tone, max = width - 100) {
    ctx.fillStyle = tone;
    ctx.font = 'bold ' + size + 'px Futura, Arial, sans-serif';
    ctx.fillText(value, x, y, max);
  }
  label('CIV BATTLE ROYALE    ◆    SEASON 5    ◆    EPISODE ' + props.episode, width / 2, 67, 26, gold);
  label(title.value, width / 2, 125, 45, ivory);
  picks.value.forEach((name, i) => {
    const x = 40 + Math.floor(i / rows) * col, y = 184 + (i % rows + .5) * step;
    const size = count <= 5 ? 92 : 48;
    const iconX = x + size * 1.4;
    if (i % rows) { ctx.fillStyle = '#2f4b75'; ctx.fillRect(x + 12, y - step / 2, col - 24, 1); }
    ctx.textAlign = 'center';
    label(i + 1, x + size * .42, y, count <= 5 ? 44 : 26, gold);
    const slot = props.profiles.get(name).emblem;
    if (sprite && slot) {
      const w = sprite.naturalWidth / atlas.columns, h = sprite.naturalHeight / atlas.rows;
      ctx.save(); ctx.beginPath(); ctx.arc(iconX, y, size / 2, 0, Math.PI * 2); ctx.clip();
      ctx.drawImage(sprite, (slot[1] - 1) * w, (slot[0] - 1) * h, w, h, iconX - size / 2, y - size / 2, size, size);
      ctx.restore();
    }
    ctx.textAlign = 'left';
    label(name, x + size * 2.25, y, count <= 5 ? 44 : 27, i ? ivory : gold, col - size * 2.25 - (changes.value.length ? 134 : 14));
    if (changes.value.length) {
      ctx.textAlign = 'right';
      label(changes.value[i], x + col - 12, y, 38, gold);
    }
  });
  if (changes.value.length) {
    ctx.textAlign = 'center';
    label('Changes from my Episode ' + (props.episode - 1) + ' draft', width / 2, height - 58, 27, gold);
  }
  ready.value = true;
}
async function copy() {
  try { await navigator.clipboard.writeText(text.value); notice.value = 'Copied your rankings.'; }
  catch {
    notice.value = 'Select and copy your rankings below.';
    manual.value = true;
    await nextTick();
    fallback.value?.select();
  }
}
function download() {
  const filename = 'cbr-s5-ep' + props.episode + (all.value ? '-rankings' : '-top-five') + '.png';
  card.value.toBlob(blob => {
    if (!blob) { notice.value = 'Could not create the PNG. Try copying the text.'; return; }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob); link.download = filename; link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }, 'image/png');
}
</script>

<style scoped>
.with-moves { display:flex; align-items:center; gap:.65rem; font-size:.92rem; margin-top:.5rem; }
canvas { display:block; width:100%; height:auto; margin:.9rem auto; }
.lab-switch { margin-top:.6rem; }
textarea { margin-top:.7rem; }
</style>
