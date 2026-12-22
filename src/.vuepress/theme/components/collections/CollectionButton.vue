<template>
  <span class="collection-control" v-if="validEntries">
    <button ref="trigger" type="button" class="collection-icon" :class="{ active: contained, unavailable: !state?.allowed }"
      :aria-describedby="hint && !open && !state?.allowed ? `${popoverId}-hint` : undefined" :aria-label="label" :title="label" :aria-expanded="open" aria-haspopup="dialog"
      @click.stop="open = !open" @keydown.stop @keydown.esc.stop.prevent="open=false;hint=false" @mouseenter="hint=true" @mouseleave="hint=false" @focus="hint=true" @blur="hint=false">
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 3h13M3 6h15M3 9h13v12H3zM20 10v8m-4-4h8" /></svg>
      <span v-if="text">{{ text }}</span>
    </button>
    <CollectionPopover v-if="hint && !open && !state?.allowed" :anchor="$refs.trigger" :popover-id="`${popoverId}-hint`" title="Collections" tooltip @close="hint=false"><p>Creating and editing collections is a supporter feature.</p></CollectionPopover>
    <CollectionPopover v-if="open" :anchor="$refs.trigger" :popover-id="popoverId"
      :title="state?.allowed ? 'Add to collection' : 'Collections'" @close="open = false">
      <div class="collection-picker">
        <p v-if="!store">The account connection is unavailable. Please try again.</p>
        <p v-else-if="state.loading" role="status">Loading your collections…</p>
        <template v-else-if="state.accessError"><p>Your supporter access could not be checked.</p><button @click="store.refresh()">Check again</button></template>
        <template v-else-if="!state.allowed">
          <p>{{ state.expired ? 'Your supporter access has ended. Your existing collections are still available.' : 'Creating and editing collections is a supporter feature.' }}</p>
          <router-link to="/support/" class="perks">{{ state.expired ? 'Support CBR again anytime' : 'See supporter perks' }} <ReaderIcon name="next" :size="17" /></router-link>
          <router-link v-if="state.expired" to="/spotlight/?view=collections&library=mine" @click="open=false">My collections</router-link>
          <template v-if="!state.user"><p>Already a supporter? Sign in with your Ko-fi payment email.</p><EmailSignInForm :scene-number="scenes.length === 1 && !mapTurn ? Number(scenes[0].number) : 0" :return-location="mapTurn ? mapReturnLocation : undefined" /></template>
        </template>
        <template v-else-if="state.error"><p role="status">{{ state.error }}</p><button @click="store.refresh()">Try again</button></template>
        <template v-else>
          <p class="picker-meta">{{ mapTurn ? 'Map turn ' + mapTurn.turn : scenes.length === 1 ? 'Scene ' + scenes[0].number : scenes.length + ' selected scenes' }} · {{ state.rows.length }} / 20 collections</p>
          <p v-if="message" role="status" class="picker-feedback">{{ message }}</p>
          <router-link v-if="mapTurn && savedId" :to="collectionLink(savedId, true)">Edit collection and add a note <ReaderIcon name="next" :size="16" /></router-link>
          <input v-if="!creating && state.rows.length > 4" v-model="search" type="search" aria-label="Find a collection" placeholder="Find a collection" />
          <div v-if="!creating && choices.length" class="collection-picker-list">
            <button v-for="{row, missing, fits} in choices" :key="row.id" type="button"
              :aria-disabled="busy || !missing || !fits" @click="missing && fits && add(row)">
              <span>
                <strong>{{ row.title }}</strong>
                <small>{{ row.is_hidden ? 'Hidden' : row.published ? 'Public' : 'Private' }} · {{ row.scenes.length }} / 100 entries</small>
              </span>
              <span v-if="!missing" class="saved"><ReaderIcon name="check" :size="16" /> Added</span>
              <span v-else-if="!fits">{{ row.scenes.length === 100 ? 'Full' : 'Too many entries' }}</span>
              <span v-else><ReaderIcon name="plus" :size="16" /> {{ scenes.length > 1 ? missing : 'Add' }}</span>
            </button>
          </div>
          <p v-else-if="creating || !state.rows.length">Start a private collection. You can publish it later in Spotlight.</p>
          <p v-else>No collections match your search.</p>
          <p v-if="scenes.length > 100">Choose up to 100 scenes to create a collection.</p>
          <template v-else-if="state.rows.length < 20">
            <button v-if="state.rows.length && !creating" ref="newButton" type="button" class="new" @click="startCollection">
              <ReaderIcon name="plus" /> New collection
            </button>
            <form v-else @submit.prevent="add(null)">
              <label>Private collection title
                <input ref="newTitle" v-model="title" maxlength="80" placeholder="Japan’s greatest moments" required :disabled="busy" />
              </label>
              <div class="create-actions">
                <button type="submit" class="primary" :disabled="busy || !title.trim()">Create and add</button>
                <button v-if="state.rows.length" type="button" :disabled="busy" @click="finishCreating">Cancel</button>
              </div>
            </form>
          </template>
          <router-link class="manage" to="/spotlight/?view=collections&library=mine" @click="open=false">
            My collections <ReaderIcon name="next" :size="16" /><SpoilerBadge placement="text" />
          </router-link>
        </template>
      </div>
    </CollectionPopover>
  </span>
</template>
<script>
import ReaderIcon from '../albums/ReaderIcon.vue';
import { useId } from 'vue';
import CollectionPopover from './CollectionPopover.vue';
import EmailSignInForm from '../account/EmailSignInForm.vue';
import { getCollectionStore } from './collectionStore.js';
import { collectionEntryKey, collectionLink, collectionMapLink, isMapTurn, validCollectionPath, validMapTurn } from './collectionModel.mjs';
export default {
  components: { ReaderIcon, CollectionPopover, EmailSignInForm },
  props: { scenes: { type: Array, required: true }, text: { type: String, default: '' } },
  emits: ['open'],
  setup() { return { popoverId: `collection-${useId()}` }; },
  data: () => ({ store: null, state: null, open: false, creating: false, search: '', hint: false, busy: false, title: '', message: '', savedId: '' }),
  computed: {
    validEntries() { return this.scenes.length > 0 && this.scenes.every(entry => isMapTurn(entry) ? validMapTurn(entry) : validCollectionPath(entry.path)); },
    mapTurn() { return this.scenes.length === 1 && isMapTurn(this.scenes[0]) ? this.scenes[0] : null; },
    contained() { return this.state?.rows.some(this.includesAll) || false; },
    choices() {
      const query = this.search.trim().toLowerCase();
      const keys = new Set(this.scenes.map(collectionEntryKey));
      return this.state.rows.filter(row => row.title.toLowerCase().includes(query)).map(row => {
        const missing = [...keys].filter(key => !this.state.memberships.get(key)?.has(row.id)).length;
        return { row, missing, fits: row.scenes.length + missing <= 100 };
      });
    },
    label() {
      if (this.mapTurn) return `Save turn ${this.mapTurn.turn} to a collection`;
      if (!this.state?.user) return 'Sign in for scene collections';
      if (!this.state.allowed) return 'Scene collections and supporter perks';
      return this.contained ? 'In a collection · Add to another collection' : 'Add to collection';
    },
  },
  watch: {
    open(value) {
      this.hint = false;
      if (value) { this.message = ''; this.savedId = ''; this.search = ''; this.creating = false; this.$emit('open'); }
    },
    'state.user.id'() { this.open = false; this.title = ''; this.message = ''; this.savedId = ''; },
    scenes(next, previous) {
      if (next.length !== previous.length || next.some((entry, i) => collectionEntryKey(entry) !== collectionEntryKey(previous[i]))) {
        this.message = '';
        this.savedId = '';
        if (this.mapTurn) this.open = false;
      }
    },
  },
  mounted() { this.store = getCollectionStore(); if(this.store) { this.state = this.store.state; this._release = this.store.retain(); } },
  beforeUnmount() { this._release?.(); },
  methods: {
    collectionLink,
    mapReturnLocation() { return new URL(this.$router.resolve(collectionMapLink(this.mapTurn)).href, window.location.origin); },
    includesAll(row) { return this.scenes.every(entry => this.state?.memberships.get(collectionEntryKey(entry))?.has(row.id)); },
    startCollection() {
      this.message = '';
      this.creating = true;
      this.$nextTick(() => this.$refs.newTitle?.focus());
    },
    finishCreating() {
      this.creating = false;
      this.$nextTick(() => this.$refs.newButton?.focus());
    },
    async add(row) {
      if (this.busy || !this.state.allowed || (!row && !this.title.trim())) return;
      const owner = this.state.user.id;
      const entries = this.scenes;
      this.busy = true;
      this.message = '';
      try {
        const saved = await this.store.change('add', row, { title: this.title }, entries);
        if (owner !== this.state.user?.id) return;
        if (this.mapTurn && collectionEntryKey(entries[0]) !== collectionEntryKey(this.mapTurn)) return;
        this.message = 'Added to ' + saved.title + '.';
        this.savedId = saved.id;
        if (!row) { this.title = ''; this.search = ''; this.finishCreating(); }
      } catch (error) {
        if (owner === this.state.user?.id) this.message = error.message;
      } finally { this.busy = false; }
    },
  },
};
</script>
<style scoped>
.collection-control { display: inline-flex; vertical-align: middle; }
.collection-icon { display: inline-flex; align-items: center; gap: .4rem; padding: .15rem .35rem; border: 1px solid #ffbf46; border-radius: 999px; background: transparent; color: #ffbf46; cursor: pointer; font: inherit; }
.collection-icon svg { width: 1.1rem; height: 1.1rem; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linejoin: round; }
.collection-icon.active, .collection-icon:hover:not(.unavailable) { background: #ffbf46; color: #1b1b1b; }
.collection-icon.unavailable { color: var(--panel-muted-color); border-color: var(--panel-border-color); }
.collection-icon:focus-visible { outline: 3px solid var(--field-label-color); outline-offset: 3px; }
.collection-picker { display:grid; gap:.75rem; grid-template-columns:minmax(0,1fr); font-size:.96rem; font-weight:400; }
.collection-picker p { margin:0; line-height:1.4; text-wrap:pretty; }
.collection-picker .perks { display:inline-flex; align-items:center; gap:.6rem; justify-self:start; min-height:40px; margin-block:-.35rem; text-decoration:none; }
.collection-picker .perks:hover { text-decoration:underline; text-underline-offset:.2em; }
.collection-picker .perks svg { stroke-width:2.25; }
.collection-picker a, .saved, .picker-feedback { color:var(--field-label-color); font-weight:700; }
.picker-meta, .collection-picker small { color:var(--color-text-muted); font-size:.86rem; }
.collection-picker :is(button,input) {
  box-sizing:border-box; font:inherit; max-width:100%; min-width:0; min-height:44px;
  color:var(--panel-text-color); border:1px solid var(--panel-border-color); background:var(--panel-bg-soft-color);
  border-radius:.65rem; padding:.55rem .7rem;
}
.collection-picker input { display:block; width:100%; font-size:1rem; }
.collection-picker button { cursor:pointer; font-weight:700; }
.collection-picker button:hover:not(:disabled,[aria-disabled=true]) { border-color:var(--field-label-color); }
.collection-picker button:disabled { opacity:.55; cursor:default; }
.collection-picker button[aria-disabled=true] { cursor:default; }
.collection-picker-list { display:grid; grid-auto-rows:max-content; grid-template-columns:minmax(0,1fr); gap:.4rem; max-height:min(19rem,40dvh); overflow:auto; padding:.25rem; margin:-.25rem; }
.collection-picker-list button { display:flex; align-items:center; gap:.6rem; justify-content:space-between; text-align:start; overflow-wrap:anywhere; line-height:1.35; }
.collection-picker-list button > span:first-child { min-width:0; }
.collection-picker-list strong { color:var(--panel-text-color); font-size:1rem; }
.collection-picker-list button > span:last-child { flex:none; font-size:.85rem; }
.collection-picker-list small { display:block; font-weight:400; }
.collection-picker .new { background:transparent; }
.collection-picker form { display:grid; gap:.7rem; }
.collection-picker label { font-weight:bold; }
.collection-picker label input { margin-top:.35rem; font-weight:400; }
.create-actions { display:flex; gap:.4rem; flex-wrap:wrap; }
.collection-picker .primary { background:var(--accent-color); color:#191919; flex:1; }
.collection-picker .manage { justify-self:center; padding-block:.35rem; }
.collection-picker :is(a,button,input):focus-visible { outline:2px solid var(--field-label-color); outline-offset:2px; }
</style>
