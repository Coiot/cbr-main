<template>
  <p class="supporter-eyebrow">Episode {{ ep.number }}</p><h2>My Recap Card</h2>
  <p v-if="!settled">Your recap opens when voting closes and the Power Rankings are in.</p>
  <template v-else>
    <canvas ref="canvas" class="recap" role="img" :aria-label="summary"></canvas>
    <fieldset><legend>Include on My Card</legend>
      <label class="check"><input v-model="withPicks" type="checkbox">My prediction picks</label>
      <label class="check"><input v-model="withVotes" type="checkbox">My ballot choices</label>
      <label class="check"><input v-model="withReaction" type="checkbox">My episode reaction</label>
      <label v-if="withReaction">Reaction<input v-model="reaction" maxlength="70" placeholder="What a final turn!"></label>
      <button v-if="withReaction" @click="save({ type: 'reaction', text: reaction }, 'Reaction saved.')">Save Reaction</button>
    </fieldset>
    <div class="actions"><button class="primary" @click="download">Download PNG</button><button @click="copy">Copy Summary</button></div>
    <small role="status">{{ feedback }}</small><p v-if="copyFallback" class="copy-summary">{{ summary }}</p>
  </template>
</template>
<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { withBase } from 'vuepress/client';
import atlas from '../voting/s5FinalMap.json';
import { episodes, field, polls } from './seasonData.mjs';
import { episodeScore, getEntry, phase } from './seasonGame.mjs';
const props = defineProps({ state:Object, stage:Number, index:Number, id:String, save:Function });
const ep = computed(() => episodes[props.index]), player = computed(() => props.state.players[props.id]);
const entry = computed(() => getEntry(player.value, props.index)), score = computed(() => episodeScore(player.value, props.index, props.stage));
const settled = computed(() => phase(props.stage,props.index) === 'closed');
const withPicks = ref(false), withVotes = ref(false), withReaction = ref(false), reaction = ref(entry.value.reaction);
const canvas = ref(null), feedback = ref(''), copyFallback = ref(false);
const lines = computed(() => {
  const details = ['Favorite civ · ' + (player.value.favorite || 'Undeclared'), score.value.correct + ' of ' + score.value.answered + ' predictions correct'];
  if (withPicks.value) for (const [key, label] of Object.entries({ elimination:'Elimination', capture:'City capture', war:'War', rank:'PR climber' })) {
    if (entry.value.predictions[key]) details.push(label + ' · ' + entry.value.predictions[key]);
  }
  if (withVotes.value) for (const q of polls(props.index)) {
    if (entry.value.ballot[q.key]) details.push(q.label + ' · ' + entry.value.ballot[q.key]);
  }
  if (withReaction.value && reaction.value.trim()) details.push('My reaction · ' + reaction.value.trim());
  return details;
});
const summary = computed(() => ['CBR · Season 5 · Episode ' + ep.value.number, player.value.name, ...lines.value].join('\n'));
let atlasImage;
function draw() {
  const el = canvas.value;
  if (!el) return;
  el.width = 960;
  const ctx = el.getContext('2d');
  ctx.font = '32px Futura, sans-serif';
  const wrapped = [];
  for (const line of lines.value) {
    let row = '';
    for (const char of line) {
      if (row && ctx.measureText(row + char).width > 840) { wrapped.push(row.trim()); row = ''; }
      row += char;
    }
    wrapped.push(row.trim());
  }
  el.height = 224 + 50 * wrapped.length;
  ctx.fillStyle = '#201e1a'; ctx.fillRect(0,0,el.width,el.height);
  ctx.fillStyle = '#ffc154'; ctx.fillRect(0,0,960,8);
  ctx.font = 'bold 26px Futura, sans-serif'; ctx.fillText('CIV BATTLE ROYALE   /   S5   /   EPISODE ' + ep.value.number,48,68);
  ctx.fillStyle = '#fff6de'; ctx.font = 'bold 60px Futura, sans-serif'; ctx.fillText(player.value.name,48,154,735);
  const civ = field.find(c => c.name === player.value.favorite);
  if (atlasImage?.naturalWidth && civ) {
    const w = atlasImage.naturalWidth / atlas.columns, h = atlasImage.naturalHeight / atlas.rows;
    ctx.drawImage(atlasImage, (civ.slot - 1)*w, (civ.region - 1)*h, w, h, 820, 76, 82, 82);
  }
  ctx.fillStyle = '#d6cdb8'; ctx.font = '32px Futura, sans-serif';
  wrapped.forEach((line,i) => ctx.fillText(line,48,223 + 50*i));
}
watch([summary,canvas], draw, { flush:'post' });
onMounted(() => {
  atlasImage = new Image(); atlasImage.onload = draw; atlasImage.src = withBase('/voting/s5/roster-emblems.webp');
  document.fonts.ready.then(draw); draw();
});
function download() {
  draw();
  canvas.value.toBlob(blob => {
    if (!blob) { feedback.value = 'Could not create the PNG.'; return; }
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = 'cbr-s5-episode-' + ep.value.number + '-recap.png'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }, 'image/png');
}
async function copy() {
  try { await navigator.clipboard.writeText(summary.value); feedback.value = 'Summary copied.'; }
  catch { copyFallback.value = true; feedback.value = 'Select the summary below to copy it.'; }
}
</script>
