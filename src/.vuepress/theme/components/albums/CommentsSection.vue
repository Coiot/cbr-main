<template>
  <slot name="before-comments" />
  <section class="album-comments" aria-labelledby="comments-title">
    <h2 id="comments-title">
      <button type="button" class="comments-toggle" :aria-expanded="expanded" aria-controls="comments-content" @click="expanded = !expanded">
        <span>Supporter Comments</span>
        <span v-if="!commentsLoading && !loadFailed" class="count">{{ comments.length }}</span>
        <ReaderIcon :name="expanded ? 'minus' : 'plus'" />
      </button>
    </h2>
    <div id="comments-content" v-show="expanded">
      <p class="hint" v-if="!commentWindowOpen">
        Closed{{ commentWindowLabel ? ' on ' + commentWindowLabel : '' }}.
      </p>
      <p class="hint" v-else>
        One public comment per supporter. {{ commentWindowLabel ? 'Post or edit by ' + commentWindowLabel + '.' : '' }}
      </p>
      <p v-if="loadFailed" class="actions" role="alert">
        Comments couldn’t be loaded. <button type="button" @click="$emit('retry-comments')">Try again</button>
      </p>
      <p v-else-if="commentsLoading" role="status" class="hint">Loading comments…</p>
      <template v-else-if="commentWindowOpen">
        <FeatureNotice v-if="accessNotice" :notice="accessNotice" @action="handleAccessAction" />
        <div v-else-if="!userComment || commentEditing" class="composer">
          <template v-if="canSubmitComment && commentPreview">
            <strong ref="review" tabindex="-1">Preview · Only you can see this</strong>
            <CommentCard :comment="commentPreview" :civ-style="commentCivStyle" preview />
            <div class="actions">
              <button type="button" :disabled="commentSaving" @click="$emit('revise-comment')">Keep writing</button>
              <button type="button" class="primary" :disabled="commentSaving || !canSupporterComment" @click="$emit('submit-comment')">
                {{ commentSaving ? 'Saving…' : userComment ? 'Save changes' : 'Post comment' }}
              </button>
            </div>
          </template>
          <template v-else>
            <label for="comment-draft">
              {{ userComment ? 'Edit your comment' : 'Your comment' }}
              <small>{{ commentDraft.length }} / {{ commentMaxLength }}</small>
            </label>
            <textarea id="comment-draft" ref="draft" :value="commentDraft" :maxlength="commentMaxLength" rows="4"
              placeholder="Which moment stood out to you?" @input="$emit('update:commentDraft', $event.target.value)"
              :disabled="commentSaving || !canSupporterComment"></textarea>
            <div class="actions">
              <button v-if="userComment" type="button" :disabled="commentSaving" @click="$emit('cancel-edit')">Cancel</button>
              <button type="button" class="primary" :disabled="commentSaving || !commentDraft.trim() || !canSupporterComment"
                @click="$emit('preview-comment')"><ReaderIcon name="eye" /> Preview comment</button>
            </div>
          </template>
        </div>
      </template>
      <p v-if="commentMessage" class="result" :role="commentMessageType === 'error' ? 'alert' : 'status'">{{ commentMessage }}</p>
      <CommentCard v-for="comment in comments" :key="comment.id" :comment="comment" :civ-style="commentCivStyle"
        :mine="comment.id === userComment?.id">
        <div v-if="comment.id === userComment?.id && !accessNotice && commentWindowOpen && !commentEditing && !loadFailed" class="actions own">
          <button type="button" :disabled="commentSaving || commentsLoading" @click="$emit('start-edit')">Edit comment</button>
          <button type="button" :disabled="commentSaving || commentsLoading" @click="$emit('delete-comment')">Delete</button>
        </div>
      </CommentCard>
      <p v-if="!commentsLoading && !loadFailed && !comments.length" class="empty">
        {{ commentWindowOpen ? 'No comments yet.' : 'No comments were posted.' }}
      </p>
    </div>
  </section>
</template>

<script>
import CommentCard from './CommentCard.vue';
import ReaderIcon from './ReaderIcon.vue';
import FeatureNotice from '../FeatureNotice.vue';
export default {
  name: 'CommentsSection',
  data: () => ({ expanded: true }),
  components: { CommentCard, ReaderIcon, FeatureNotice },
  props: {
    loadFailed: Boolean,
    accessNotice: Object,
    canSupporterComment: Boolean,
    commentWindowOpen: Boolean,
    commentWindowLabel: String,
    userComment: Object,
    commentEditing: Boolean,
    commentDraft: { type: String, default: '' },
    commentMaxLength: { type: Number, required: true },
    commentSaving: Boolean,
    canSubmitComment: Boolean,
    commentPreview: Object,
    commentMessage: String,
    commentMessageType: String,
    commentsLoading: Boolean,
    comments: { type: Array, default: () => [] },
    commentCivStyle: { type: Function, required: true },
  },
  watch: {
    commentPreview(value, previous) {
      if (value || (previous && this.commentDraft)) this.$nextTick(() => (value ? this.$refs.review : this.$refs.draft)?.focus());
    },
    commentEditing(value) {
      if (value) this.$nextTick(() => this.$refs.draft?.focus());
    },
  },
  methods: {
    handleAccessAction(action) {
      if (action === 'retry-access') this.$emit('retry-access');
      else if (action === 'account') window.dispatchEvent(new CustomEvent('open-account-menu'));
    },
  },
};
</script>

<style scoped>
.album-comments {
  container:comments / inline-size; margin:1.5rem 0; --gutter:clamp(1rem,3vw,1.6rem); padding-inline:var(--gutter);
  border:1px solid var(--panel-border-color); border-radius:1rem; background:var(--panel-bg-color);
  color:var(--panel-text-color); overflow-wrap:anywhere; text-shadow:none;
}
.album-comments h2 { margin:0 calc(-1 * var(--gutter)); scroll-margin-top:calc(var(--navbar-height) + 1rem); font-size:clamp(1.1rem,2.6cqi,1.45rem); line-height:1.2; color:inherit; }
.album-comments button { cursor:pointer; color:inherit; font:inherit; min-height:44px; display:flex; align-items:center; gap:.6rem; }
.album-comments button:disabled { opacity:.55; cursor:default; }
.album-comments :is(button,textarea):focus-visible { outline:2px solid var(--field-label-color); outline-offset:3px; }
.album-comments .comments-toggle {
  width:100%; box-sizing:border-box; border:0; padding:.92rem var(--gutter); text-align:start;
  background:linear-gradient(104deg,#2b2940,#44374e); color:#fff7e8; border-radius:.94rem;
  --field-label-color:var(--accent-color);
}
.comments-toggle[aria-expanded="true"] { border-radius:.94rem .94rem 0 0; }
#comments-content { padding-block:1rem; }
.comments-toggle svg { margin-left:auto; }
.count { padding:.18rem .6rem; border-radius:2rem; background:color-mix(in srgb,var(--accent-color) 12%,transparent); font-size:.9rem; color:var(--field-label-color); }
.album-comments .hint, .empty, small { font-size:.94rem; font-weight:400; color:var(--color-text-muted); margin:0 0 .8rem; }
.empty { border-top:1px solid var(--panel-border-color); padding-top:1rem; margin-bottom:.25rem; }
.composer { background:var(--panel-bg-soft-color); border-radius:.85rem; padding:1rem; margin-block:1rem; }
.composer > strong { color:var(--color-meta); }
.composer label { display:flex; align-items:baseline; justify-content:space-between; gap:.5rem; font-weight:700; }
.composer textarea {
  display:block; resize:vertical; width:100%; box-sizing:border-box; color:inherit; font:inherit; font-size:1rem; line-height:1.5;
  border:1px solid var(--panel-border-color); padding:.75rem; border-radius:.65rem; background:var(--panel-bg-color);
}
.actions, .album-comments :deep(.feature-notice) { display:flex; align-items:center; flex-wrap:wrap; gap:.65rem; justify-content:space-between; }
.album-comments :deep(.feature-notice) { border:1px solid var(--panel-border-color); box-shadow:none; }
.album-comments :deep(.feature-notice button), .album-comments :deep(.feature-notice a), .actions button {
  margin:0; background:var(--panel-bg-color); color:inherit; border:1px solid var(--panel-border-color);
  padding:.55rem .9rem; border-radius:.65rem; font-size:.94rem; font-weight:700;
}
.composer .actions { margin-top:.8rem; }
.actions .primary { margin-left:auto; background:var(--accent-color); color:#191919; border-color:transparent; }
.actions button:hover:not(:disabled) { border-color:var(--field-label-color); }
.actions.own { justify-content:start; margin-top:.6rem; }
.album-comments .result { color:var(--field-label-color); margin:.7rem 0; }
.album-comments .result[role=alert] { color:color-mix(in srgb,#e85050 55%,var(--panel-text-color)); }
#comments-content > .comment-card { border-top:1px solid var(--panel-border-color); }
@container comments (max-width: 24rem) {
  .composer { padding:.7rem; }
  .composer .actions button { flex:1 0 auto; justify-content:center; }
}
</style>
