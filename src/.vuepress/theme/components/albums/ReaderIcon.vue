<template>
  <svg viewBox="0 0 24 24" aria-hidden="true" :width="size" :height="size" :fill="filled ? 'currentColor' : 'none'"
    stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <path :d="paths[name]" />
  </svg>
</template>
<script setup>
defineProps({ name: { type: String, required: true }, size: { type: Number, default: 18 }, filled: Boolean })
const paths = {
 info:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 11v6m0-10v.25',
 back:'M20 12H4 M11 5l-7 7 7 7', next:'M4 12h16m-7-7 7 7-7 7', left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',
 compass:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 0 1 19 0ZM16.5 7.5l-2.8 6.2-6.2 2.8 2.8-6.2z',
 history:'M2 8L12 3l10 5H2m3 3v6m5-6v6m5-6v6m4-6v6M3 20h18',
 chart:'M3 4v16h18M7 15v-4m5 4V5m5 10v-8',
 eye:'M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 eyeOff:'M3 3l18 18M10 5q7-1 12 7l-3 4M6 6q-2 2-4 6 7 10 15 5M9 9a4 4 0 0 0 6 6',
 audio:'M3 14v-2a9 9 0 0 1 18 0v7q0 2-2 2h-3v-8h5M3 13h5v8H5q-2 0-2-2z',
 outside:'M5 19L19 5M6 5h13v13',
 top:'M5 12l7-7 7 7M12 5v15', close:'M6 6l12 12M6 18 18 6',
 plus:'M5 12h14M12 5v14',minus:'M5 12h14',
 calendar:'M6 5h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3ZM8 3v4m8-4v4M3 10h18m-14 4h1m3 0h1m3 0h1m-9 3h1m3 0h1',
 clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2',
 mic:'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0ZM5 10v1a7 7 0 0 0 14 0v-1M12 18v4M9 22h6',
 layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5m-20 5 10 5 10-5',
 map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16',
 book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
 bookmark:'M6 4q0-1 1-1h10q1 0 1 1v17l-6-4.5L6 21z',
 star:'M12 2.5l3.02 6.1 6.73.98-4.87 4.73 1.15 6.7L12 17.85 5.97 21l1.15-6.69-4.87-4.73 6.73-.98z',
 full:'M3 9V4a1 1 0 0 1 1-1h5m6 0h5a1 1 0 0 1 1 1v5M3 15v5a1 1 0 0 0 1 1h5m6 0h5a1 1 0 0 0 1-1v-5',
 minimize:'M9 3v6H3m12-6v6h6M9 21v-6H3m12 6v-6h6',
 scroll:'M5 2h14M5 22h14M4 6h16v12H4z',
 slides:'M2 5v14m20-14v14M6 4h12v16H6z',
 list:'M8 5h13M8 12h13M8 19h13M3 5h.5M3 12h.5M3 19h.5',
 search:'M17.5 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM16 16l5 5',
 react:'M21.8 12a9.8 9.8 0 1 1-9.8-9.8m6 0v7m-3.5-3.5h7M8 14.5q4 5 8 0M9 10h.1M15 10h.1',
 check:'m4 12 5 5L20 6', first:'M5 5v14m14-13-8 6 8 6',last:'M19 5v14M5 6l8 6-8 6',
 down:'M12 4v16m-7-7 7 7 7-7',
 settings:'M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0m7 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
 comment:'M8 10h8M8 14h5M21 11a9 9 0 0 1-9 9 10 10 0 0 1-4-.9L3 21l1.9-5A9 9 0 1 1 21 11Z',
 heart:'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z',
 profile:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a8 8 0 0 1 16 0v2Z',
 keyboard:'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM6 9h.1m3.9 0h.1m3.9 0h.1m3.9 0h.1M6 12h.1m3.9 0h.1m3.9 0h.1m3.9 0h.1M8 15h8',
 retry:'M3 12a9 9 0 1 0 3-6.7L3 8m0-6v6h6',
 flag:'M5 22V4c6-5 9 4 15-1v11c-6 5-9-4-15 1',
}
</script>
<style scoped>svg { flex-shrink: 0; vertical-align: middle; }</style>
