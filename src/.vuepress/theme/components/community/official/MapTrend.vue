<template>
  <figure v-if="values.length>1" class="map-trend">
    <figcaption>{{label}} <span>{{values[0].name}} – {{values.at(-1).name}}</span></figcaption>
    <svg viewBox="0 0 300 56" role="img" :aria-label="values.map(p=>p.name+' '+(p.value??'unavailable')).join(', ')">
      <path d="M4 52H296" stroke="currentColor" opacity=".25" />
      <path :d="path" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
      <circle v-for="p in points.filter(p=>p.value!=null)" :key="p.name" :cx="p.x" :cy="p.y" r="3" fill="currentColor"><title>{{p.name}} · {{p.value}}</title></circle>
    </svg>
  </figure>
</template>
<script setup>
import {computed} from 'vue';
const props=defineProps({label:String,values:Array});
const points=computed(()=>{
  const min=Math.min(...props.values.filter(p=>p.value!=null).map(p=>p.value),0);
  const range=Math.max(...props.values.filter(p=>p.value!=null).map(p=>p.value))-min || 1;
  return props.values.map((p,i)=>({...p,x:4+i*292/(props.values.length-1),y:52-48*(p.value-min)/range}));
});
const path=computed(()=>points.value.map((p,i)=>p.value==null?'':(points.value[i-1]?.value==null?'M':'L')+p.x+','+p.y).join(' '));
</script>
