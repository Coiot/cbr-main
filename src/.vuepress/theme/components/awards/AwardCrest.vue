<template>
  <span class="award-crest" aria-hidden="true">
    <img v-if="!small" :src="withBase('/awards/crest.png')" alt="" width="420" height="128">
    <svg viewBox="0 0 64 64" fill="currentColor">
      <path d="M16 13h32l-2 12c-1 9-6 14-11 16v6l7 3v3H22v-3l7-3v-6c-5-2-10-7-11-16Z" />
      <path d="M18 18H8c0 10 4 16 15 17M46 18h10c0 10-4 16-15 17M19 56h26" fill="none" stroke="currentColor" stroke-width="3"/>
      <path d="m32 18 2.6 5.5 6 .7-4.5 4 1.3 6-5.4-3-5.4 3 1.3-6-4.5-4 6-.7Z" fill="#42331d"/>
      <path d="m51 1 1.5 5.5L58 8l-5.5 1.5L51 15l-1.5-5.5L44 8l5.5-1.5ZM11 36l1.5 5.5L18 43l-5.5 1.5L11 50l-1.5-5.5L4 43l5.5-1.5Z" fill="#fff6cf"/>
    </svg>
  </span>
</template>
<script setup>
import { withBase } from 'vuepress/client';
defineProps({ small: Boolean });
</script>
<style scoped>
.award-crest { position:relative; display:inline-grid; place-items:center; color:#ffcf69; flex:none; }
.award-crest img { display:block; width:100%; height:auto; }
.award-crest svg { width:100%; height:100%; display:block; }
.award-crest img + svg { position:absolute; width:17%; height:auto; top:50%; transform:translateY(-50%); }
</style>
