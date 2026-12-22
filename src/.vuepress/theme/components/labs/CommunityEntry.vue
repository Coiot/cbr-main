<template>
  <div class="community-entry">
    <div class="entry-line">
      <slot />
      <div class="entry-actions">
        <span v-if="failure" role="alert">{{ failure }} <button @click="$emit('retry')">Refresh</button></span>
        <small v-else-if="!ready" role="status">Checking ballots…</small>
        <small v-else-if="!round">No community vote this episode</small>
        <template v-else>
          <small v-if="round.status === 'pending'">Opens {{ date(round.opensAt) }}</small>
          <template v-else>
            <button v-if="round.mine" class="receipt" aria-haspopup="dialog" @click="review('receipt')">
              <ReaderIcon name="check" :size="17"/> My ballot
            </button>
            <small v-if="locked && !round.mine">Voting closed</small>
            <template v-if="!locked">
              <button v-if="!same && complete" class="primary" aria-haspopup="dialog" :disabled="saving" @click="review('submit')">
                {{ round.mine ? 'Update' : 'Submit' }} {{ order.length < size ? 'top five' : 'ranking' }}
              </button>
            </template>
          </template>
        </template>
        <slot name="actions" />
      </div>
    </div>
    <small v-if="round?.status === 'open' && round.closesAt" class="closing">Community voting closes {{ date(round.closesAt) }}</small>
    <p v-if="message" class="lab-notice" role="status">{{ message }}</p>

    <LabDialog v-if="mode" :title="heading" @dismiss="mode = ''">
      <p><strong>Episode {{ episode }}, {{ ballot.length < size ? 'Top five' : 'Full roster' }}</strong></p>
      <ol>
        <li v-for="name in ballot" :key="name"><FavoriteCivIcon :civ="name"/>{{ name }}</li>
      </ol>
      <p v-if="mode === 'withdraw'">Remove this ballot from the community ranking? You keep your private draft.</p>
      <template v-else-if="mode === 'submit'">
        <p>Each reader gets one ballot per episode. {{ round.mine ? 'This replaces your previous ballot.' : 'The results show averages without voter names.' }}</p>
        <p v-if="ballot.length < size">The remaining civilizations share the average of places 6 through {{ size }}.</p>
      </template>
      <p v-else>Editing your private draft leaves this ballot unchanged.</p>
      <p v-if="failure" role="alert">{{ failure }}</p>
      <div class="lab-actions">
        <button :disabled="saving" @click="mode = ''">{{ mode === 'receipt' ? 'Done' : 'Cancel' }}</button>
        <button v-if="mode === 'receipt' && !locked" @click="mode = 'withdraw'">Withdraw…</button>
        <button v-else-if="mode !== 'receipt' && !locked" :disabled="saving" class="primary" @click="confirm">
          {{ saving ? 'Saving…' : mode === 'withdraw' ? 'Withdraw ballot' : round.mine ? 'Replace ballot' : 'Submit ballot' }}
        </button>
      </div>
    </LabDialog>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import LabDialog from './LabDialog.vue';
import FavoriteCivIcon from '../account/FavoriteCivIcon.vue';
import ReaderIcon from '../albums/ReaderIcon.vue';

const props = defineProps({
  episode:Number, order:Array, size:Number, round:Object, ready:Boolean,
  failure:String, saving:Boolean, locked:Boolean, submit:Function,
});
const emit = defineEmits(['retry','submitted']);
const mode = ref(''), ballot = ref([]), message = ref('');
const date = t => new Date(t).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
const same = computed(() => props.round?.mine && props.round.mine.length === props.order.length &&
  props.order.every((name,i) => props.round.mine[i] === name));
const complete = computed(() => props.order.length === 5 || props.order.length === props.size);
const heading = computed(() => mode.value === 'receipt' ? 'My submitted ballot'
  : mode.value === 'withdraw' ? 'Withdraw ballot?' : 'Submit to Community Rankings?');

function review(view) {
  ballot.value = [...(view === 'receipt' ? props.round.mine : props.order)];
  mode.value = view;
  message.value = '';
}
async function confirm() {
  const episode = props.episode;
  const withdraw = mode.value === 'withdraw';
  const saved = await props.submit(episode,withdraw ? null : ballot.value);
  if (!saved || episode !== props.episode) return;
  mode.value = '';
  message.value = withdraw ? 'Ballot withdrawn. Your private draft is unchanged.'
    : 'Ballot submitted. Results appear when voting closes.';
  if (!withdraw) emit('submitted');
}
watch(() => props.episode, () => { mode.value = ''; message.value = ''; });
watch(() => props.order, () => { message.value = ''; if (mode.value === 'submit') mode.value = ''; });
watch(() => props.round?.status, () => { mode.value = ''; });
</script>

<style scoped>
.entry-line,.entry-actions,.receipt { display:flex; align-items:center; flex-wrap:wrap; gap:.5rem; }
.entry-line { justify-content:space-between; }
.entry-actions small { font-size:.9rem; }
.entry-actions .receipt { color:var(--rank-mint); background:transparent; border-color:transparent; padding-inline:.32rem; }
.entry-line button { font-size:.96rem; }
.entry-actions [role=alert] { max-width:32rem; }
.closing { display:block; margin-top:.35rem; text-align:right; }
.lab-notice { margin:.7rem 0 0; font-size:.9rem; }
ol { margin:0; max-height:32dvh; overflow:auto; padding-left:2rem; }
li { padding-block:.2rem; font-weight:600; }
li :deep(.favorite-civ-icon) { vertical-align:middle; margin-inline:.25rem .5rem; }
@container lab (max-width:43rem) {
  .entry-line button { font-size:.91rem; padding-inline:.65rem; }
  .entry-actions { gap:.25rem; }
  .closing { text-align:left; }
}
</style>
