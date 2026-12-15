<template>
  <CommunityTileMapGrid v-if="ready" ref="map" embedded :embedded-mode="episode ? 'snapshot' : 'live'" :official-source="source" />
  <p v-else-if="error" role="status">{{ error }} <button type="button" @click="load">Retry</button></p>
  <p v-else role="status">Loading the released map…</p>
</template>

<script>
import { markRaw } from 'vue';
import CommunityTileMapGrid from '../CommunityTileMapGrid.vue';
import config from '../../../../../shared/officialMapConfig.json' with { type: 'json' };
import { episodeMapTurn } from '../../../../../shared/episodeMap.mjs';
import { mergeDetails } from '../../../../../shared/mapDetails.mjs';
import { mapReleaseRequest, timelineSource } from './mapReleaseApi.mjs';
import { loadOfficialMap } from './loadOfficialMap.mjs';

export default {
  components: { CommunityTileMapGrid },
  props: { episode: { type: String, default: '' } },
  emits: ['ready', 'unavailable'],
  data: () => ({ source: null, ready: false, error: '' }),
  mounted() { this.load(); },
  beforeUnmount() {
    this._abort?.abort();
    this._worker?.terminate();
  },
  methods: {
    zoomIn() { this.$refs.map?.zoomIn(); },
    zoomOut() { this.$refs.map?.zoomOut(); },
    fitToView() { this.$refs.map?.fitToView(); },
    async load() {
      this.error = '';
      this._abort?.abort();
      const { signal } = this._abort = new AbortController();
      try {
        const { active } = config.enabled ? await mapReleaseRequest({ action: 'manifest' }, null, signal) : {};
        if (signal.aborted) return;
        if (this.episode && episodeMapTurn(this.episode, active) === null) {
          this.error = 'No map has been published for this episode.';
          this.$emit('unavailable');
          return;
        }
        if (!active) { this.ready = true; return; }
        const { base, release } = await loadOfficialMap(active, this.$withBase, signal);
        if (signal.aborted) return;
        const turn = this.episode ? episodeMapTurn(this.episode, active, release) : release.lastTurn;
        if (turn === null) {
          this.error = 'The episode map could not be verified.';
          this.$emit('unavailable');
          return;
        }
        let frame = await new Promise((resolve, reject) => {
          const worker = this._worker = new Worker(new URL('./timelineWorker.mjs', import.meta.url), { type: 'module' });
          worker.onmessage = ({ data }) => {
            worker.terminate();
            data.error ? reject(new Error(data.error)) : resolve(data.frame);
          };
          worker.onerror = () => { worker.terminate(); reject(new Error('Map reader failed.')); };
          worker.postMessage({ request: 1, release, turn });
        });
        if (signal.aborted || frame.turn !== turn) throw new Error('Unexpected map turn.');
        // The public frame contains only events through this turn. Live edits can include later events.
        if (!this.episode && config.editorDetailsEnabled) {
          const details = await mapReleaseRequest({ action: 'details', id: active.id, turn }, null, signal);
          if (signal.aborted) return;
          frame = mergeDetails(frame, details.rows.map(row => row.record));
        }
        this.source = markRaw({ base, frame, source: timelineSource(release.history, turn), preview: true });
        this.ready = true;
        this.$emit('ready', turn);
      } catch {
        if (!signal.aborted) this.error = 'Map preview unavailable.';
      }
    },
  },
};
</script>
