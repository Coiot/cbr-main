<template>
  <form class="email-signin" novalidate @submit.prevent="sendLink">
    <template v-if="!sentTo">
      <slot name="intro" />
      <label :for="`${fieldId}-email`">Email address</label>
      <input ref="emailInput" :id="`${fieldId}-email`" v-model="email" type="email"
        required autocomplete="email" autocapitalize="none" spellcheck="false" enterkeyhint="send"
        placeholder="Your email address" :readonly="loading" :aria-invalid="invalidEmail"
        :aria-describedby="`${fieldId}-error ${fieldId}-hint`" @input="clearError" />
    </template>
    <div v-else ref="confirmation" class="email-confirmation" tabindex="-1">
      <strong class="email-title">
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="3" /><path d="m3 6 9 7 9-7" /></svg>
        Check your inbox
      </strong>
      <p>We sent a sign-in link to <strong>{{ sentTo }}</strong>.</p>
      <p>You can keep reading while you wait.</p>
    </div>
    <p :id="`${fieldId}-error`" class="email-error" role="alert">{{ error }}</p>
    <button type="submit" class="email-send" :aria-disabled="loading || secondsLeft > 0" :aria-busy="loading">
      <span v-if="loading" class="email-spinner" aria-hidden="true"></span>
      {{ sendLabel }}
    </button>
    <button v-if="sentTo" type="button" class="email-change" :disabled="loading" @click="changeEmail">Change email address</button>
    <template v-else>
      <p :id="`${fieldId}-hint`">No password needed. Your first sign-in creates a free account.</p>
      <slot name="note" />
    </template>
    <span class="email-status" role="status" aria-live="polite">{{ loading ? 'Sending sign-in link…' : announcement }}</span>
  </form>
</template>

<script>
import { useId } from 'vue';
import { getSupabaseClient } from '../../supabaseClient';
import { createSignInRequests, INVALID_EMAIL_MESSAGE } from '../../account/signIn.mjs';

const requests = createSignInRequests();

export default {
  name: 'EmailSignInForm',
  props: {
    sceneNumber: { type: Number, default: 0 },
    client: Object,
    returnLocation: Function,
  },
  setup() { return { fieldId: useId() }; },
  data: () => ({
    email: '', sentTo: '', loading: false, error: '', invalidEmail: false, announcement: '', secondsLeft: 0,
  }),
  computed: {
    sendLabel() {
      if (this.loading) return 'Sending…';
      if (this.secondsLeft) return `Resend link in ${this.secondsLeft}s`;
      return this.sentTo ? 'Resend link' : 'Email me a sign-in link';
    },
  },
  watch: {
    email() { this.updateCountdown(); },
  },
  beforeUnmount() {
    this._disposed = true;
    clearTimeout(this._countdown);
  },
  methods: {
    focusEmail() {
      (this.$refs.emailInput || this.$refs.confirmation)?.focus({ preventScroll: true });
    },
    clearError() {
      this.error = '';
      this.invalidEmail = false;
    },
    updateCountdown() {
      clearTimeout(this._countdown);
      this.secondsLeft = requests.secondsLeft(this.email);
      if (this.secondsLeft) this._countdown = setTimeout(this.updateCountdown, 1000);
    },
    changeEmail() {
      if (this.loading) return;
      this.sentTo = this.announcement = '';
      this.clearError();
      this.$nextTick(() => {
        this.focusEmail();
        this.$refs.emailInput?.select();
      });
    },
    async sendLink() {
      if (this.loading || this.secondsLeft) return;
      if (this.$refs.emailInput?.validity.typeMismatch) {
        this.error = INVALID_EMAIL_MESSAGE;
        this.invalidEmail = true;
        this.focusEmail();
        return;
      }
      this.loading = true;
      this.clearError();
      this.announcement = '';
      const address = this.email.trim();
      try {
        const result = await requests.send(this.client === undefined ? getSupabaseClient() : this.client, address,
          this.returnLocation ? { location: this.returnLocation() } : {
            location: window.location, history: window.history, scene: this.sceneNumber,
          });
        if (this._disposed) return;
        this.updateCountdown();
        if (!result.ok) {
          this.error = result.message;
          this.invalidEmail = Boolean(result.invalidEmail);
          if (this.invalidEmail) this.focusEmail();
          return;
        }
        const focusInside = this.$el.contains(document.activeElement);
        this.announcement = this.sentTo ? 'New sign-in link sent.' : result.message;
        this.sentTo = address;
        if (focusInside) this.$nextTick(this.focusEmail);
      } catch {
        this.error = 'Sign-in is unavailable. Please try again.';
      } finally {
        this.loading = false;
      }
    },
  },
};
</script>

<style scoped>
.email-signin {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  position: relative;
  gap: .65rem;
  margin: 0;
  min-inline-size: 0;
  color: var(--panel-text-color);
  white-space: normal;
  text-align: start;
  text-shadow: none;
  hyphens: none;
  font-size: 1rem;
  font-weight: 400;
  line-height: 1.4;
}
.email-signin label { font-size: .9rem; font-weight: 800; }
.email-signin input {
  box-sizing: border-box;
  inline-size: 100%;
  min-inline-size: 0;
  min-block-size: 46px;
  border: 1px solid color-mix(in srgb, var(--panel-text-color) 40%, var(--panel-bg-color));
  border-radius: 9px;
  background: var(--panel-bg-elevated-color);
  color: var(--panel-text-color);
  padding: .65rem .8rem;
  font: inherit;
  font-size: 1rem;
}
.email-signin input::placeholder { color: color-mix(in srgb, var(--panel-text-color) 65%, var(--panel-bg-color)); }
.email-signin input:focus { outline: 2px solid var(--field-label-color); outline-offset: 1px; border-color: transparent; }
.email-signin p {
  margin: 0;
  font-size: .85rem;
  line-height: 1.45;
  white-space: normal;
  overflow-wrap: anywhere;
  text-wrap: pretty;
  color: color-mix(in srgb, var(--panel-text-color) 78%, var(--panel-bg-color));
}
.email-signin button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: .55rem;
  min-block-size: 44px;
  min-inline-size: 0;
  border: 1px solid transparent;
  border-radius: 9px;
  padding: .6rem .8rem;
  font: inherit;
  font-size: .95rem;
  font-weight: 800;
  white-space: normal;
  cursor: pointer;
}
.email-signin .email-send { background: var(--accent-color); color: #1a1a1a; }
.email-signin .email-send[aria-disabled="false"]:hover { background: color-mix(in srgb, var(--accent-color), white 16%); }
.email-signin .email-send[aria-disabled="true"] { background: var(--panel-bg-soft-color); border-color: var(--panel-border-color); color: var(--panel-text-color); cursor: wait; }
.email-signin .email-change { background: transparent; color: var(--meta-value-color); font-size: .9rem; }
.email-signin .email-change:hover { text-decoration: underline; }
.email-signin button:focus-visible { outline: 3px solid var(--field-label-color); outline-offset: 3px; }
.email-signin .email-error { color: color-mix(in srgb, #f04231 52%, var(--panel-text-color)); font-weight: 700; }
.email-signin .email-error:empty { position: absolute; }
.email-signin .email-status { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); }
.email-confirmation { display: grid; gap: .5rem; outline: none; }
.email-confirmation .email-title { color: var(--panel-text-color); display: flex; align-items: center; gap: .55rem; font-size: 1.1rem; }
.email-confirmation svg { width: 1.35rem; height: 1.35rem; fill: none; stroke: var(--field-label-color); stroke-width: 1.8; }
.email-confirmation p strong { color: var(--panel-text-color); }
.email-spinner { inline-size: .9em; block-size: .9em; border: 2px solid currentColor; border-inline-end-color: transparent; border-radius: 50%; }
@media (prefers-reduced-motion: no-preference) {
  .email-spinner { animation: email-spin .75s linear infinite; }
  @keyframes email-spin { to { transform: rotate(1turn); } }
}
</style>
