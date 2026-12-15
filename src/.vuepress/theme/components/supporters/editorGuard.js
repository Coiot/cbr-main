// Only protect local edits. A save, a discarded draft or an account switch clears the guard.
export default {
  watch: {
    dirty(value) {
      if (value) window.addEventListener('beforeunload', this.warnBeforeUnload);
      else window.removeEventListener('beforeunload', this.warnBeforeUnload);
    },
  },
  mounted() {
    this._stopEditGuard = this.$router.beforeEach((to, from) => {
      if (!this.dirty || to.fullPath.split('#')[0] === from.fullPath.split('#')[0]) return;
      return window.confirm('Leave this page and discard your unsaved changes?');
    });
  },
  beforeUnmount() {
    this._stopEditGuard?.();
    window.removeEventListener('beforeunload', this.warnBeforeUnload);
  },
  methods: {
    warnBeforeUnload(event) {
      event.preventDefault();
      event.returnValue = true;
    },
  },
};
