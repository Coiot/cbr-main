<template>
  <span v-if="id!=null && id>=0" class="map-dot" :style="civilizationStyle(id)" aria-hidden="true"></span>
</template>
<script setup>
import { civilizationStyle } from './civilizationDisplay.mjs';
defineProps({id:Number});
</script>
