<template>
  <article class="comment-card">
    <span class="comment-emblem" :title="comment.civ_label || undefined"
      :role="comment.civ_label ? 'img' : undefined" :aria-label="comment.civ_label || undefined">
      <FavoriteCivIcon :civ="comment.civ_label">
        <span class="avatar" :style="civStyle(comment)" aria-hidden="true">{{ name[0].toUpperCase() }}</span>
      </FavoriteCivIcon>
    </span>
    <div class="comment-copy">
      <header>
        <strong v-if="preview">{{ name }}</strong>
        <strong v-else><SupporterName :user-id="comment.user_id" :name="name" /></strong>
        <span v-if="mine" class="you">You</span>
        <span v-if="comment.flair" class="flair">{{ comment.flair }}</span>
        <time v-if="!preview && date" :datetime="comment.created_at">{{ date }}</time>
      </header>
      <p>{{ comment.message }}</p>
      <slot />
    </div>
  </article>
</template>

<script setup>
import { computed } from 'vue';
import FavoriteCivIcon from '../account/FavoriteCivIcon.vue';
import SupporterName from '../supporters/SupporterName.vue';
import { publicCommentName } from './behavior/albumComments.js';

const props = defineProps({ comment: Object, mine: Boolean, preview: Boolean, civStyle: Function });
const name = computed(() => publicCommentName(props.comment.username));
const date = computed(() => {
  const value = new Date(props.comment.created_at);
  return Number.isFinite(value.getTime()) ? value.toLocaleDateString(undefined, { dateStyle: 'medium' }) : '';
});
</script>

<style scoped>
.comment-card { display:flex; gap:.85rem; padding:1.1rem 0; overflow-wrap:anywhere; }
.comment-emblem { display:flex; align-self:flex-start; }
.comment-card :deep(.favorite-civ-icon), .avatar { inline-size:2.3rem; block-size:2.3rem; flex:none; }
.avatar {
  display:grid; place-items:center; border-radius:50%; font-weight:700; background:var(--panel-bg-soft-color);
  border:2px solid var(--civ-primary); box-shadow:inset 0 0 0 2px var(--civ-secondary);
}
.comment-copy { flex:1; min-width:0; }
header { display:flex; align-items:center; flex-wrap:wrap; gap:.35rem .7rem; font-size:.87rem; color:var(--color-text-muted); }
strong { color:var(--field-label-color); font-size:1.1rem; }
.flair, .you { border:1px solid var(--panel-border-color); border-radius:.6rem; padding:.08rem .5rem; }
.you { color:var(--field-label-color); font-weight:bold; }
time { margin-inline-start:auto; font-size:.82rem; }
.comment-card p { margin:.4rem 0 0; line-height:1.55; white-space:pre-wrap; max-inline-size:80ch; color:inherit; }
@container comments (max-width: 30rem) {
  .comment-card { gap:.6rem; }
  .comment-card :deep(.favorite-civ-icon), .avatar { inline-size:1.8rem; block-size:1.8rem; }
  time { margin-inline-start:0; }
}
</style>
