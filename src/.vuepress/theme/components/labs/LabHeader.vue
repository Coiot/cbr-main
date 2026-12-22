<template>
  <header class="lab-header">
    <div class="lab-line lab-masthead">
      <div class="lab-intro">
        <div class="lab-edition">
          <template v-if="title !== 'Cylinder Exchange'">Cylinder Exchange, </template>
          Season {{ season }} {{ editor ? '' : 'replay' }}<template v-if="edition && edition !== 'Replay'">, {{ edition }}</template>
        </div>
        <h1>{{ title.split(' ').slice(0,-1).join(' ') }} <span>{{ title.split(' ').at(-1) }}</span></h1>
        <p v-if="description">{{ description }}</p>
      </div>
      <slot />
    </div>
    <div v-if="!editor" class="lab-line lab-navigation">
      <ExchangeNav :section="section" :profile="profile" :stage="stage" :index="index" />
      <slot name="tools" />
    </div>
  </header>
</template>

<script setup>
import ExchangeNav from './ExchangeNav.vue';
import '../supporters/supporterPages.css';
import './labs.css';

defineProps({
  title:String, description:String, edition:String, season:{ type:Number, default:5 }, editor:Boolean,
  profile:Object, section:{ type:String, default:'Rankings' }, stage:Number, index:Number,
});
</script>
