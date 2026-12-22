<template>
  <small v-if="Number.isFinite(at)" class="activity-deadline">
    {{ label }} <time :datetime="new Date(at).toISOString()">{{ format.format(at) }}</time>
  </small>
</template>

<script setup>
defineProps({at:Number,label:String});
const format = new Intl.DateTimeFormat('en-US',{
  month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'UTC',timeZoneName:'short',
});
</script>

<style scoped>
.activity-deadline {display:block;font-size:.79rem;line-height:1.35;}
time {font-variant-numeric:tabular-nums;}
</style>
