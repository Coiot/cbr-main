<template>
  <div class="scene-reactions">
    <div class="reaction-list">
      <button
        v-for="reaction in orderedReactions"
        :key="reaction.key"
        type="button"
        class="reaction-pill"
        :class="{ active: isActiveReaction(reaction.key), extra: !mobileReactions.includes(reaction) }"
        :aria-pressed="isActiveReaction(reaction.key)"
        :aria-label="reaction.label"
        :title="reaction.label"
        :aria-haspopup="!authUser ? 'dialog' : null"
        :aria-expanded="!authUser ? accountOpen && accountAnchorKey === reaction.key : null"
        :aria-controls="accountOpen && accountAnchorKey === reaction.key ? accountPopoverId : null"
        @click.stop="onToggleReaction(reaction.key, $event)"
      >
        <span class="reaction-emoji">{{ reaction.emoji }}</span>
        <span v-if="countFor(reaction)" class="reaction-count">{{ countFor(reaction) }}</span>
      </button>
      <button ref="more" type="button" class="reaction-pill more" aria-haspopup="dialog"
        :aria-label="'React to Scene ' + sceneNumber" :aria-expanded="picker || (accountOpen && accountAnchorKey === 'more')" @click="openPicker">
        <ReaderIcon name="react" :size="17" /> React
      </button>
    </div>
    <dialog v-if="picker" ref="picker" class="reaction-picker" :aria-label="'React to Scene ' + sceneNumber"
      @cancel.prevent="closePicker" @click.self="closePicker" @keydown.stop>
      <div class="picker-body">
        <PanelHeading close-label="Close reactions" @close="closePicker">
          <span>React to Scene {{ sceneNumber }}</span>
        </PanelHeading>
        <div class="picker-grid">
          <button v-for="item of orderedReactions" :key="item.key" type="button" :class="{ favourite: item.key === 'star' }" :aria-label="item.label"
            :aria-pressed="isActiveReaction(item.key)" :title="item.label" @click="choose(item.key)">
            {{ item.emoji }}
            <span v-if="item.key === 'star'">{{ isActiveReaction('star') ? 'Remove star' : 'Star this scene' }}</span>
            <small v-if="countFor(item)">{{ countFor(item) }}</small>
          </button>
        </div>
        <p>Use ⭐ or ❤️ to save this scene to your favourites in Spotlight.</p>
      </div>
    </dialog>
    <div v-if="showSignupPrompt" class="reaction-signup">
      <ReaderIcon name="star" :size="24" filled />
      <div>
        <p class="reaction-signup-title">Have a favourite moment?</p>
        <p>Create an account to react to scenes, revisit your favourites in Spotlight, and sync your reading progress.</p>
      </div>
      <button type="button" class="reaction-signup-button" aria-haspopup="dialog"
        :aria-expanded="accountOpen && accountAnchorKey === 'signup'" :aria-controls="accountOpen ? accountPopoverId : null"
        @click.stop="openAccount($event, 'signup')">Create an account or sign in</button>
    </div>
    <ReactionSignInPopover v-if="accountOpen && !authUser" :anchor="accountAnchor" :scene-number="sceneNumber"
      :popover-id="accountPopoverId" @close="accountOpen = false" />
  </div>
</template>

<script>
import { markRaw, useId } from 'vue';
import PanelHeading from '../PanelHeading.vue';
import ReaderIcon from './ReaderIcon.vue';
import { visibleReactions } from './readerModel.mjs';
import ReactionSignInPopover from './ReactionSignInPopover.vue';

export default {
  name: "ReactionPanel",
  components: { ReactionSignInPopover, ReaderIcon, PanelHeading },
  setup() { return { accountPopoverId: `reaction-signin-${useId()}` }; },
  data() {
    return {
      picker: false,
      accountOpen: false,
      accountAnchor: null,
      accountAnchorKey: null,
      countsInternal: {},
      userReactionInternal: undefined,
    };
  },
  props: {
    reactionDisplay: {
      type: Object,
      required: true,
    },
    userReaction: {
      type: String,
      default: null,
    },
    sceneCounts: {
      type: Object,
      default: () => ({}),
    },
    authUser: {
      type: Object,
      default: null,
    },
    sceneNumber: {
      type: Number,
      required: true,
    },
  },
  computed: {
    showSignupPrompt() {
      return !this.authUser && this.sceneNumber === 1;
    },
    effectiveUserReaction() {
      if (this.userReactionInternal !== undefined) {
        return this.userReactionInternal;
      }
      return this.normalizeReactionKey(this.userReaction);
    },
    mobileReactions() {
      return visibleReactions(this.orderedReactions, this.effectiveUserReaction);
    },
    orderedReactions() {
      const source = [
        ...(this.reactionDisplay && this.reactionDisplay.top
          ? this.reactionDisplay.top
          : []),
        ...(this.reactionDisplay && this.reactionDisplay.rest
          ? this.reactionDisplay.rest
          : []),
      ];
      const seen = new Set();
      return source
        .map((reaction, index) => ({
          ...reaction,
          key: this.normalizeReactionKey(reaction.key),
          _order: index,
        }))
        .filter((reaction) => {
          if (!reaction.key || seen.has(reaction.key)) {
            return false;
          }
          seen.add(reaction.key);
          return true;
        })
        .sort((a, b) => {
          const aCount = this.countFor(a);
          const bCount = this.countFor(b);
          if (aCount !== bCount) {
            return bCount - aCount;
          }
          const aIsUser = this.isActiveReaction(a.key);
          const bIsUser = this.isActiveReaction(b.key);
          if (aIsUser !== bIsUser) {
            return aIsUser ? -1 : 1;
          }
          return a._order - b._order;
        })
        .map(({ _order, ...reaction }) => reaction);
    },
  },
  watch: {
    authUser(next) { if (next) this.accountOpen = false; },
    userReaction: {
      immediate: true,
      handler(next) {
        this.userReactionInternal = this.normalizeReactionKey(next);
      },
    },
    sceneCounts: {
      immediate: true,
      deep: true,
      handler(next) {
        if (!next || typeof next !== "object") {
          this.countsInternal = {};
          return;
        }
        this.countsInternal = { ...next };
      },
    },
  },
  mounted() {
    if (typeof window === "undefined") {
      return;
    }
    window.addEventListener(
      "album-reactions-snapshot",
      this.handleReactionSnapshot
    );
  },
  beforeUnmount() {
    if (typeof window === "undefined") {
      return;
    }
    window.removeEventListener(
      "album-reactions-snapshot",
      this.handleReactionSnapshot
    );
  },
  methods: {
    normalizeReactionKey(rawKey) {
      if (rawKey === null || rawKey === undefined) {
        return "";
      }
      return String(rawKey)
        .trim()
        .toLowerCase()
        .replace(/[\s_-]+/g, "");
    },
    countFor(reaction) {
      const key = this.normalizeReactionKey(reaction && reaction.key);
      if (
        key &&
        this.countsInternal &&
        this.countsInternal[key] !== undefined
      ) {
        return this.countsInternal[key];
      }
      if (key && this.sceneCounts && this.sceneCounts[key] !== undefined) {
        return this.sceneCounts[key];
      }
      return (reaction && reaction.count) || 0;
    },
    isActiveReaction(reactionKey) {
      return (
        this.normalizeReactionKey(reactionKey) === this.effectiveUserReaction
      );
    },
    handleReactionSnapshot(event) {
      const detail = (event && event.detail) || {};
      const countsByScene = detail.reactionCountsByScene;
      const userByScene = detail.userReactionsByScene;
      const scene = parseInt(this.sceneNumber, 10);
      if (!Number.isFinite(scene)) {
        return;
      }
      if (countsByScene && typeof countsByScene === "object") {
        this.countsInternal = { ...(countsByScene[scene] || {}) };
      }
      if (userByScene && typeof userByScene === "object") {
        this.userReactionInternal = this.normalizeReactionKey(
          userByScene[scene]
        );
      }
    },
    openPicker() {
      this.picker = true;
      this.$nextTick(() => this.$refs.picker?.showModal());
    },
    closePicker() {
      this.$refs.picker?.close();
      this.picker = false;
    },
    choose(key) {
      this.closePicker();
      this.onToggleReaction(key, { currentTarget: this.$refs.more });
    },
    openAccount(event, key) {
      const anchor = event?.currentTarget;
      if (!anchor) return;
      this.accountAnchor = markRaw(anchor);
      this.accountAnchorKey = key;
      this.accountOpen = true;
    },
    onToggleReaction(reactionKey, event) {
      if (!this.authUser) {
        this.openAccount(event, event.currentTarget === this.$refs.more ? "more" : reactionKey);
        return;
      }
      this.$emit("toggle-reaction", this.sceneNumber, reactionKey);
    },
  },
};
</script>

<style scoped>
.scene-reactions {
  --brass: color-mix(in srgb, var(--field-label-color) 38%, var(--panel-border-color));
  margin-top: 1.2rem;
  padding-top: 1rem;
  border-top: 1px solid var(--panel-border-color);
}
.reaction-list { display: flex; flex-wrap: wrap; align-items: center; gap: .35rem; }
.reaction-pill, .picker-grid button {
  display: inline-flex; align-items: center; justify-content: center; cursor: pointer; font: inherit;
  gap: .32rem; border: 1px solid var(--panel-border-color); color: var(--panel-text-color);
  background: var(--panel-bg-soft-color); border-radius: .62rem;
  min-height: 42px; min-width: 40px; padding: .28rem .55rem; line-height: 1.1;
}
.scene-reactions button:focus-visible { outline: 2px solid var(--field-label-color); outline-offset: 2px; }
.reaction-pill:hover, .picker-grid button:hover { border-color: var(--field-label-color); }
.reaction-pill.active, .picker-grid button[aria-pressed=true] {
  border-color: var(--field-label-color); background: color-mix(in srgb, var(--accent-color) 14%,var(--panel-bg-color));
  color: var(--field-label-color);
}
.reaction-emoji { font-size: 1.12rem; }
.reaction-count, .reaction-picker small { font-weight: 700; font-size: .8rem; }
.more { display: none; }
@container (min-width: 790px) {
  .reaction-list { gap: .25rem; }
  .reaction-pill { flex: 1 0 auto; min-width: 38px; padding-inline: .3rem; gap: .2rem; }
}
:global(html:has(.reaction-picker[open])) { overflow: hidden; }
.reaction-picker {
  position: fixed; margin: auto 0 0; width: 100%; max-width: none; max-height: 92dvh; box-sizing: border-box;
  border: 1px solid #a98a54;
  border-radius: 1rem 1rem 0 0; padding: 0; color: var(--panel-text-color); background: var(--panel-bg-color);
}
.reaction-picker::backdrop { background: #0009; backdrop-filter: blur(2px); }
.picker-body { padding-bottom: calc(1.1rem + env(safe-area-inset-bottom)); }
.picker-body > header { padding-inline: max(1rem, (100% - 26rem) / 2); }
.picker-grid { display: grid; grid-template-columns: repeat(4, minmax(0,1fr)); gap: .46rem; margin: 1rem auto; max-width: min(26rem, 100% - 2rem); }
.picker-grid .favourite {
  order: 1;
  grid-column: 1/-1;
  gap: .6rem;
  border-color: var(--brass);
  color: var(--field-label-color);
  background: color-mix(in srgb, var(--accent-color) 9%, var(--panel-bg-soft-color));
}
.picker-grid .favourite span { font-size: .95rem; font-weight: 700; }
.picker-grid button { padding: 0; min-height: 48px; border-radius: .6rem; font-size: 1.35rem; }
.reaction-picker p {
  text-align: center;
  color: var(--panel-muted-color);
  margin: 0 auto;
  text-wrap: balance;
  max-width: min(38ch, 100% - 2rem);
  font-size: .93rem;
  line-height: 1.4;
}
@media(max-width: 700px) {
  .reaction-pill.extra { display: none; }
  .reaction-pill { flex: 1; padding-inline: .3rem; min-height: 42px; }
  .reaction-pill.more { display: inline-flex; flex: 1.5; min-width: 5rem; background: transparent; color: var(--field-label-color); border-color: var(--brass); font-size: .89rem; font-weight: 700; }
}
.reaction-signup {
  margin-top: .85rem;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: .75rem 1rem;
  padding: .95rem 1rem;
  background: var(--panel-bg-soft-color);
  color: var(--panel-text-color);
  border: 1px solid var(--brass);
  border-radius: .8rem;
  font-size: .92rem;
}
.reaction-signup > svg { color: var(--field-label-color); }
.reaction-signup p { margin: 0; line-height: 1.4; color: var(--panel-muted-color); }
.reaction-signup .reaction-signup-title { color: var(--panel-text-color); font-weight: 800; font-size: 1.04rem; margin-bottom: .18rem; }
.reaction-signup-button {
  min-height: 44px;
  padding: .55rem .95rem;
  border: none;
  border-radius: .58rem;
  background: var(--accent-color);
  color: #1a1a1a;
  font: inherit;
  font-weight: 800;
  cursor: pointer;
}
.reaction-signup-button:hover { filter: brightness(1.05); }
@container (max-width: 43rem) {
  .reaction-signup { grid-template-columns: auto 1fr; gap: .7rem; }
  .reaction-signup > svg { align-self: start; }
  .reaction-signup-button { grid-column: 1/-1; }
}

</style>
