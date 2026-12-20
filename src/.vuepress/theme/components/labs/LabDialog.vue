<template>
  <dialog ref="dialog" class="lab-dialog" :aria-label="title" @close="$emit('dismiss')"
    @click.self="dialog.close()">
    <div>
      <div class="lab-line lab-dialog-title">
        <slot name="heading"><h2>{{ title }}</h2></slot>
        <button type="button" aria-label="Close" autofocus @click="dialog.close()"><ReaderIcon name="close" /></button>
      </div>
      <slot />
    </div>
  </dialog>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';
import ReaderIcon from '../albums/ReaderIcon.vue';

defineProps({ title: String });
defineEmits(['dismiss']);
const dialog = ref(null);
onMounted(() => dialog.value.showModal());
onBeforeUnmount(() => dialog.value.close());
</script>
