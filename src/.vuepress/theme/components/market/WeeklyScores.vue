<template>
  <table class="scores" :aria-label="'Episode ' + episode + ' scores'">
    <thead>
      <tr>
        <th scope="col">Ep. {{ episode }}</th>
        <th v-for="name in matchup.names" :key="name" scope="col">{{ name }}</th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="row in matchup.rows" :key="row.label">
        <th scope="row">{{ row.label }}</th>
        <td v-for="(value,i) in row.values" :key="i" :class="{leader:value > row.values[1-i]}">
          {{ value.toLocaleString('en') }}
        </td>
      </tr>
    </tbody>
  </table>
</template>

<script setup>
defineProps({ matchup:{ type:Object,required:true }, episode:[String,Number] });
</script>

<style scoped>
table.scores {
  width:100%; display:table; margin:.65rem 0 .55rem; border-collapse:collapse;
  font-size:.84rem; line-height:1.25; font-variant-numeric:tabular-nums; color:var(--quiet);
}
.scores tr { background:none; border:none; }
.scores th,.scores td { border:none; padding:.17rem 0 .17rem .27rem; text-align:right; }
.scores thead th { color:var(--panel-text-color); vertical-align:bottom; overflow-wrap:anywhere; }
.scores th:first-child { text-align:left; padding-left:0; font-weight:500; }
.scores tbody tr { border-top:var(--lab-rule); }
.scores td.leader { color:var(--field-label-color); font-weight:700; }
</style>
