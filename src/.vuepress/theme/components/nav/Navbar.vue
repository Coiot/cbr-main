<template>
  <header class="navbar" @keydown.esc="closeActiveMenu" @focusout="handleMenuFocusout">
    <SidebarButton :open="sidebarOpen" @toggle-sidebar="toggleNavigation" />

    <router-link :to="$localePath" class="home-link" :aria-label="$siteTitle">
      <img
        class="logo"
        v-if="$site.themeConfig.logo"
        :src="$assetUrl($withBase($site.themeConfig.logo))"
        alt=""
      />
      <span
        class="site-name"
        v-if="$siteTitle"
        :class="{ 'can-hide': $site.themeConfig.logo }"
        >{{ $siteTitle }}</span
      >
    </router-link>

    <div class="links">
      <NavLinks class="can-hide" />
      <QuickJumpPalette ref="quickJump" />
      <a
        class="social-trigger"
        href="https://old.reddit.com/r/civbattleroyale/"
        aria-label="Reddit"
        title="Reddit"
        target="_blank"
        rel="noopener noreferrer"
      >
        <CommunityIcon class="social-icon" name="Reddit" />
      </a>
      <a
        class="social-trigger"
        href="https://discord.gg/565JwaMsuQ"
        aria-label="Discord"
        title="Discord"
        target="_blank"
        rel="noopener noreferrer"
      >
        <CommunityIcon class="social-icon" name="Discord" />
      </a>
      <router-link
        class="community-trigger"
        to="/community-tile-map/"
        aria-label="Season 5 Map"
        title="Season 5 Map"
      >
        <svg
          class="community-icon"
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 640 640"
          aria-hidden="true"
        >
          <path
            transform="rotate(90 320 320)"
            d="M65.5 284.3C52.8 306.5 52.8 333.7 65.5 355.8L161.7 523.9C174.5 546.3 198.4 560.1 224.2 560.1L415.8 560.1C441.6 560.1 465.5 546.3 478.3 523.9L574.5 355.8C587.2 333.6 587.2 306.4 574.5 284.3L478.3 116.2C465.5 93.8 441.6 80 415.8 80L224.2 80C198.4 80 174.5 93.8 161.7 116.2L65.5 284.3zM107.2 332C103 324.6 103 315.5 107.2 308.2L203.4 140.1C207.7 132.6 215.6 128 224.2 128L415.8 128C424.4 128 432.4 132.6 436.6 140.1L532.8 308.2C537 315.6 537 324.7 532.8 332L436.7 500C432.4 507.5 424.5 512.1 415.9 512.1L224.3 512.1C215.7 512.1 207.7 507.5 203.5 500L107.2 332zM296 408C296 421.3 306.7 432 320 432C333.3 432 344 421.3 344 408L344 344L408 344C421.3 344 432 333.3 432 320C432 306.7 421.3 296 408 296L344 296L344 232C344 218.7 333.3 208 320 208C306.7 208 296 218.7 296 232L296 296L232 296C218.7 296 208 306.7 208 320C208 333.3 218.7 344 232 344L296 344L296 408z"
          />
        </svg>
      </router-link>
      <div class="bookmark-wrapper" ref="bookmarkWrapper">
        <button
          ref="bookmarkTrigger"
          type="button"
          class="bookmark-trigger"
          :aria-controls="bookmarkOpen ? 'album-bookmarks' : null"
          aria-label="Album bookmarks"
          :aria-description="bookmarks.length + ' saved'"
          aria-haspopup="dialog"
          :aria-expanded="bookmarkOpen ? 'true' : 'false'"
          @click="toggleBookmarkMenu"
        >
          <svg
            class="bookmark-icon"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 640 640"
            aria-hidden="true"
          >
            <path
              d="M192 64C156.7 64 128 92.7 128 128L128 544C128 555.5 134.2 566.2 144.2 571.8C154.2 577.4 166.5 577.3 176.4 571.4L320 485.3L463.5 571.4C473.4 577.3 485.7 577.5 495.7 571.8C505.7 566.1 512 555.5 512 544L512 128C512 92.7 483.3 64 448 64L192 64z"
            />
          </svg>
          <span v-if="bookmarks.length" class="bookmark-badge" aria-hidden="true">
            {{ bookmarks.length > 99 ? '99+' : bookmarks.length }}
          </span>
        </button>
        <BookmarkMenu v-if="bookmarkOpen" :key="authUser?.id" :items="bookmarks"
          :change="changeBookmark" :loading="bookmarkLoading" :busy="bookmarkBusy"
          @open="openBookmark" @close="closeActiveMenu" />
      </div>

      <div class="user-wrapper" ref="userWrapper">
        <button
          type="button"
          class="user-trigger"
          ref="userTrigger"
          :aria-controls="accountVisited ? 'account-settings' : null"
          aria-label="User menu"
          aria-haspopup="dialog"
          :aria-expanded="userOpen ? 'true' : 'false'"
          @click="toggleUserMenu"
        >
          <svg
            class="user-icon"
            viewBox="0 0 24 24"
            stroke="currentColor"
            stroke-width="2"
            fill="none"
            aria-hidden="true"
          >
            <path d="M18 20a6 6 0 0 0-12 0" />
            <circle cx="12" cy="10" r="4" />
            <circle cx="12" cy="12" r="10" />
          </svg>
          <span
            v-if="userStatusBadge"
            class="user-status-badge"
            :class="{
              'is-supporter': userStatusBadge === 'supporter',
              'is-non-supporter': userStatusBadge === 'non-supporter',
            }"
            :title="userStatusBadgeTitle"
            aria-hidden="true"
          >
            {{ userStatusBadge === "supporter" ? "$" : "!" }}
          </span>
        </button>
        <div v-if="accountVisited" v-show="userOpen" id="account-settings" class="nav-panel user-dropdown"
          :class="{ 'is-floating': accountFloating, 'is-signed-in': !!authUser }" role="dialog" aria-labelledby="account-title" ref="accountPanel">
          <div class="nav-panel-header">
            <ReaderIcon name="profile" class="panel-symbol" :size="25" />
            <h2 id="account-title">{{ authUser ? displayName : 'Sign in to CBR' }}</h2>
            <button ref="accountClose" type="button" class="nav-panel-close" :aria-label="authUser ? 'Close account settings' : 'Close sign-in'"
              @click="closeActiveMenu"><ReaderIcon name="close" :size="19" /></button>
          </div>
          <div v-if="!authUser" class="user-section">
            <p v-if="authMessage" class="user-message" role="status">{{ authMessage }}</p>
            <EmailSignInForm ref="signInForm">
              <template #intro>
                <p class="user-copy">Save your progress, react and star scenes as you read.</p>
              </template>
              <template #note>
                <p class="user-hint">Use your Ko-fi payment email for supporter perks.</p>
              </template>
            </EmailSignInForm>
            <DisplayPreferences :mode="themeMode" @change="setThemeMode" />
            <router-link class="support-link" to="/support/" @click="closeUserMenu">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 5.8a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 1 0-7.8 7.8L12 22l8.8-8.4a5.5 5.5 0 0 0 0-7.8Z" /></svg>
              Support CBR
            </router-link>
          </div>
          <div v-else class="user-section">
            <p v-if="authProfile?.username" class="user-hint">Signed in as {{ authUser.email }}</p>
            <div class="user-field">
              <label class="user-label" for="user-name-input">Username</label>
              <div class="user-row">
                <input
                  id="user-name-input"
                  class="user-input"
                  type="text"
                  placeholder="Set display name"
                  v-model="usernameInput"
                  @input="usernameDirty = true"
                  maxlength="32"
                  autocomplete="nickname"
                />
                <button
                  type="button"
                  class="user-button"
                  :disabled="usernameSaving"
                  @click="saveUsername"
                >
                  {{ usernameSaving ? "Saving..." : "Save" }}
                </button>
              </div>
              <p v-if="usernameMessage" class="user-message">
                {{ usernameMessage }}
              </p>
            </div>
            <div class="user-field">
              <span class="user-label" id="user-reader-mode">View mode</span>
              <div class="user-toggle" role="group" aria-labelledby="user-reader-mode">
                <button
                  type="button"
                  class="user-chip"
                  :class="{ 'is-active': albumsViewMode === 'vertical' }"
                  :aria-pressed="albumsViewMode === 'vertical'"
                  @click="setAlbumsViewMode('vertical')"
                >
                  Scroll
                </button>
                <button
                  type="button"
                  class="user-chip"
                  :class="{ 'is-active': albumsViewMode === 'horizontal' }"
                  :aria-pressed="albumsViewMode === 'horizontal'"
                  @click="setAlbumsViewMode('horizontal')"
                >
                  Slides
                </button>
              </div>
            </div>
            <DisplayPreferences :mode="themeMode" @change="setThemeMode" />
            <div class="user-field">
              <label class="user-label" for="user-civ-select"
                >Favorite civ</label
              >
              <FavoriteCivSelect
                id="user-civ-select"
                class="user-input"
                v-model="favoriteCiv"
                :options="civOptions"
                :disabled="!canEditSupporterFields"
                @change="saveFavoriteCiv"
              />
            </div>
            <div class="user-field">
              <label class="user-label" for="user-flair-input"
                >Custom flair</label
              >
              <input
                id="user-flair-input"
                class="user-input"
                type="text"
                placeholder="Add a short flair"
                v-model="customFlair"
                maxlength="40"
                :disabled="!canEditSupporterFields"
                @change="saveCustomFlair"
              />
              <p class="user-hint">Shown next to your supporter comment.</p>
            </div>
            <p v-if="settingsMessage" class="user-message" role="status">{{ settingsMessage }}</p>
            <button v-if="settingsFailed" type="button" class="user-button" :disabled="settingsSaving" @click="retrySettings">Retry saving preferences</button>
            <p v-if="authMessage" class="user-message" role="status">{{ authMessage }}</p>
            <button v-if="!canEditSupporterFields" type="button" class="user-button" :disabled="supporterChecking" @click="fetchProfile(true)">
              {{ supporterChecking ? 'Checking donation access…' : 'Check donation access' }}
            </button>
            <router-link class="user-button" to="/collections/?view=mine" @click="closeUserMenu">My collections <SpoilerBadge /></router-link>
            <router-link class="user-button" to="/supporters/profile/" @click="closeUserMenu">My showcase</router-link>
            <button type="button" class="user-button" @click="signOut">
              Sign out
            </button>
            <p class="user-cta" v-if="canEditSupporterFields && !authProfile?.site_owner">n.n <3</p>
            <p class="user-cta" v-else-if="!canEditSupporterFields && !supporterChecking && !supporterCheckFailed">
              {{ authProfile?.supporter_status === 'expired' ? 'You’re always welcome back.' : 'Enjoying CBR? Help keep the show going.' }}
              <span> Your account includes reactions, favourites, and synced reading progress. Supporters can also comment on new episodes and edit the live community map.</span>
              <br />
              <router-link to="/support/" @click="closeUserMenu"
                >{{ authProfile?.supporter_status === 'expired' ? 'Support CBR again' : 'Become a supporter' }}</router-link
              >
            </p>
          </div>
        </div>
      </div>
      <div class="help-wrapper" ref="helpWrapper">
        <button
          type="button"
          class="help-trigger"
          ref="helpTrigger"
          :aria-controls="helpOpen ? 'site-help' : null"
          aria-label="Help and keyboard shortcuts"
          aria-haspopup="dialog"
          :aria-expanded="helpOpen ? 'true' : 'false'"
          @click="toggleHelpMenu"
        >
          <svg
            class="help-icon"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 640 640"
            aria-hidden="true"
          >
            <path
              d="M224 224C224 171 267 128 320 128C373 128 416 171 416 224C416 266.7 388.1 302.9 349.5 315.4C321.1 324.6 288 350.7 288 392L288 416C288 433.7 302.3 448 320 448C337.7 448 352 433.7 352 416L352 392C352 390.3 352.6 387.9 355.5 384.7C358.5 381.4 363.4 378.2 369.2 376.3C433.5 355.6 480 295.3 480 224C480 135.6 408.4 64 320 64C231.6 64 160 135.6 160 224C160 241.7 174.3 256 192 256C209.7 256 224 241.7 224 224zM320 576C342.1 576 360 558.1 360 536C360 513.9 342.1 496 320 496C297.9 496 280 513.9 280 536C280 558.1 297.9 576 320 576z"
            />
          </svg>
        </button>
        <section v-if="helpOpen" id="site-help" class="nav-panel help-dropdown"
          role="dialog" aria-labelledby="help-title">
          <div class="nav-panel-header">
            <ReaderIcon name="keyboard" class="panel-symbol" :size="26" />
            <h2 id="help-title">Quick Help</h2>
            <button ref="helpClose" type="button" class="nav-panel-close" aria-label="Close Quick Help"
              @click="closeActiveMenu"><ReaderIcon name="close" :size="19" /></button>
          </div>
          <div class="help-content" tabindex="0" aria-label="Keyboard shortcuts" role="region">
            <button type="button" class="help-jump" @click="openHelpSearch">
              <ReaderIcon name="search" /> Open Quick Jump
              <span class="help-keys"><kbd>{{ $refs.quickJump.commandKey }}</kbd> + <kbd>K</kbd></span>
            </button>
            <section class="help-group" v-for="group in helpGroups" :key="group.title">
              <h3>{{ group.title }}</h3>
              <ul>
                <li v-for="[label, first, second] in group.rows" :key="label">
                  {{ label }}
                  <span class="help-keys"><kbd>{{ first }}</kbd><template v-if="second">
                    or <kbd>{{ second }}</kbd>
                  </template></span>
                </li>
              </ul>
            </section>
            <div class="help-about">
              <div class="help-links">
                <router-link to="/start-here/" @click="closeMenus">
                  <ReaderIcon name="compass" /> Start Here
                </router-link>
                <router-link to="/archive/what-is-the-civ-battle-royale/" @click="closeMenus">
                  <ReaderIcon name="info" /> About Civ Battle Royale
                </router-link>
              </div>
              <p>Follow CPU games of Civilization V through narrated episodes, community power rankings, and years of laughs.</p>
            </div>
          </div>
        </section>
      </div>
    </div>
  </header>
</template>

<script>
import { supporterMessage, EXPIRED_SUPPORTER_MESSAGE } from "../../account/supporterMessage.mjs";
import EmailSignInForm from "../account/EmailSignInForm.vue";
import DisplayPreferences from "../account/DisplayPreferences.vue";
import { normalizeThemeMode, applyThemeMode } from "../../themeMode.mjs";
import { getAccountSync, subscribeAccountAuth } from "../../account/accountSync.js";
import { getSupabaseClient, SUPABASE_ALBUM_PROGRESS_TABLE } from "../../supabaseClient";
import SidebarButton from "../sidebar/SidebarButton.vue";
import NavLinks from "./NavLinks.vue";
import CommunityIcon from "../CommunityIcon.vue";
import QuickJumpPalette from "./QuickJumpPalette.vue";
import FavoriteCivSelect from "../account/FavoriteCivSelect.vue";
import ReaderIcon from "../albums/ReaderIcon.vue";
import BookmarkMenu from "./BookmarkMenu.vue";
import { bookmarkEntries, cacheAccountBookmarks, changeAccountBookmark, fetchAccountBookmarks,
  localBookmarks, storeBookmark } from "./bookmarkModel.mjs";
import { LIBRARY_FIELDS, readingLibrary } from "../albums/library/readingLibrary.js";
import { favoriteCivilizations } from "../../../data/editions";
import { safeLocalStorage } from "../../browserStorage.mjs";
import { readingStoragePrefix } from "../albums/library/readingStorage.js";

const USER_SETTINGS_KEYS = [
  "albumsViewMode",
  "favoriteCiv",
  "customFlair",
  "themeMode",
];
const THEME_STORAGE_KEY = "themeMode";
const DEFAULT_THEME_MODE = "dark";

export default {
  props: { sidebarOpen: Boolean },
  emits: ['toggle-sidebar'],
  components: {
    SidebarButton,
    NavLinks,
    CommunityIcon,
    QuickJumpPalette,
    BookmarkMenu,
    ReaderIcon,
    EmailSignInForm,
    DisplayPreferences,
    FavoriteCivSelect,
  },

  data() {
    return {
      bookmarks: [],
      bookmarkOpen: false,
      bookmarkBusy: false,
      bookmarkLoading: false,
      helpOpen: false,
      helpGroups: [
        { title: "Scene navigation", rows: [
          ["Next scene", "→", "J"], ["Previous scene", "←", "K"],
          ["First scene", "Home"], ["Last scene", "End"], ["Jump to scene", "G"], ["Resume reading", "R"],
        ] },
        { title: "Reading controls", rows: [
          ["Add or remove bookmark", "B"], ["Copy scene link", "C"],
          ["Switch between Scroll and Slides", "T"], ["Toggle fullscreen", "F"],
        ] },
      ],
      userOpen: false,
      supabase: null,
      authUser: null,
      authProfile: null,
      userSettings: {},
      accountVisited: false,
      accountFloating: false,
      usernameInput: "",
      usernameDirty: false,
      usernameSaving: false,
      usernameMessage: "",
      supporterChecking: false,
      supporterCheckFailed: false,
      settingsMessage: "",
      settingsSaving: false,
      settingsFailed: false,
      albumsViewMode: "vertical",
      themeMode: DEFAULT_THEME_MODE,
      favoriteCiv: "",
      customFlair: "",
      authMessage: "",
    };
  },

  mounted() {
    window.addEventListener("open-account-menu", this.openAccountMenu);
    window.addEventListener("account-profile-updated", this.handleAccountProfile);
    document.addEventListener("visibilitychange", this.refreshVisibleSupporter);
    window.addEventListener("focus", this.refreshVisibleSupporter);
    window.addEventListener("user-settings-synced", this.handleAccountSettings);
    this.initSupabase();
    this.loadViewMode();
    this._bookmarkUpdateHandler = (event) => {
      if (event.detail?.menuKey) return;
      const prefix = readingStoragePrefix("albumsBookmark:", this.authUser?.id);
      if (event.type !== "storage" || !event.key || event.key.startsWith(prefix)) this.loadBookmarks();
    };
    if (typeof window !== "undefined") {
      window.addEventListener(
        "albums-bookmark-updated",
        this._bookmarkUpdateHandler
      );
      window.addEventListener("storage", this._bookmarkUpdateHandler);
      this._themeStorageHandler = (event) =>
        this.handleThemeStorageUpdate(event);
      window.addEventListener("storage", this._themeStorageHandler);
      window.addEventListener(
        "user-settings-updated",
        this.handleSettingsUpdate
      );
      window.addEventListener("click", this.handleOutsideClick, true);
    }
  },

  beforeUnmount() {
    if (typeof window !== "undefined") {
      window.removeEventListener("open-account-menu", this.openAccountMenu);
      window.removeEventListener("account-profile-updated", this.handleAccountProfile);
      document.removeEventListener("visibilitychange", this.refreshVisibleSupporter);
      window.removeEventListener("focus", this.refreshVisibleSupporter);
      window.removeEventListener("user-settings-synced", this.handleAccountSettings);
      window.removeEventListener(
        "albums-bookmark-updated",
        this._bookmarkUpdateHandler
      );
      window.removeEventListener("storage", this._bookmarkUpdateHandler);
      if (this._themeStorageHandler) {
        window.removeEventListener("storage", this._themeStorageHandler);
        this._themeStorageHandler = null;
      }
      window.removeEventListener(
        "user-settings-updated",
        this.handleSettingsUpdate
      );
      window.removeEventListener("click", this.handleOutsideClick, true);
    }
    this.teardownSupabase();
  },

  computed: {
    useCloud() {
      return Boolean(this.supabase && this.authUser);
    },
    displayName() {
      if (this.authProfile && this.authProfile.username) {
        return this.authProfile.username;
      }
      return (this.authUser && this.authUser.email) || "";
    },
    civOptions() {
      return favoriteCivilizations(this.favoriteCiv);
    },
    userStatusBadge() {
      if (!this.authUser || !this.authProfile || this.authProfile.site_owner) {
        return "";
      }
      if (this.authProfile.can_edit === true) return "supporter";
      if (this.supporterChecking || this.supporterCheckFailed) return "";
      return this.authProfile.can_edit === true ? "supporter" : "non-supporter";
    },
    canEditSupporterFields() {
      return Boolean(
        this.authUser && this.authProfile && this.authProfile.can_edit === true
      );
    },
    userStatusBadgeTitle() {
      if (this.userStatusBadge === "supporter") {
        return "Supporter account. Thank you!";
      }
      if (this.userStatusBadge === "non-supporter") {
        return "Signed in (non-supporter)";
      }
      return "";
    },
  },

  watch: {
    $route() {
      this.bookmarkOpen = false;
      this.helpOpen = false;
      this.userOpen = false;
      this.accountVisited = false;
      this.loadBookmarks();
    },
  },

  methods: {
    toggleNavigation() {
      this.closeMenus();
      this.$emit('toggle-sidebar');
    },
    closeMenus() {
      this.bookmarkOpen = this.userOpen = this.helpOpen = false;
    },
    closeActiveMenu(event) {
      const active = ['bookmark', 'user', 'help'].find(name => this[`${name}Open`]);
      if (!active) return;
      event.preventDefault();
      event.stopPropagation();
      this.closeMenus();
      const trigger = active === 'user' && this._accountOpener?.isConnected
        ? this._accountOpener : this.$refs[`${active}Trigger`];
      trigger?.focus();
    },
    handleMenuFocusout(event) {
      // Clicking a label or replacing the email field can temporarily leave focus on the document.
      if (!event.relatedTarget && (this.$refs.userWrapper?.contains(event.target) ||
          this.$refs.bookmarkWrapper?.contains(event.target) ||
          this.$refs.helpWrapper?.contains(event.target))) return;
      for (const name of ['bookmark', 'user', 'help']) {
        const wrapper = this.$refs[`${name}Wrapper`];
        if (wrapper?.contains(event.target) && !wrapper.contains(event.relatedTarget)) this[`${name}Open`] = false;
      }
    },
    broadcastAuthSession(session) {
      if (typeof window === "undefined") {
        return;
      }
      window.dispatchEvent(
        new CustomEvent("supabase-auth-session", {
          detail: {
            session: session || null,
            user: session && session.user ? session.user : null,
          },
        })
      );
    },
    initSupabase() {
      if (this.supabase || typeof window === "undefined") {
        return;
      }
      this.supabase = getSupabaseClient();
      if (!this.supabase) {
        this.loadBookmarks();
        return;
      }
      this._accountSync = getAccountSync(this.supabase);
      this._authSubscription = subscribeAccountAuth(this.supabase, this.handleAuthSession);
    },
    teardownSupabase() {
      this._bookmarkRequest = (this._bookmarkRequest || 0) + 1;
      if (this._authSubscription) {
        this._authSubscription.unsubscribe();
        this._authSubscription = null;
      }
    },
    handleAuthSession(session) {
      const previousId = this.authUser?.id, user = session?.user || null;
      this.authUser = user;
      if (this._authInitialized && previousId === user?.id) return;
      this._authInitialized = true;
      if (previousId) this._accountSync?.clear(previousId);
      this.bookmarks = [];
      this.bookmarkBusy = false;
      this.authProfile = null;
      this.userSettings = {};
      this.usernameInput = "";
      this.usernameDirty = false;
      this.usernameMessage = "";
      this.usernameSaving = false;
      this.settingsMessage = "";
      this.settingsSaving = false;
      this.settingsFailed = false;
      this.supporterChecking = false;
      this.supporterCheckFailed = false;
      this.broadcastAuthSession(session || null);
      if (user) {
        this.authMessage = "Checking donation access…";
        this.fetchProfile();
        this.loadBookmarks();
        this.syncLocalSettingsToCloud();
      } else {
        if (this.authMessage !== "Signed out.") this.authMessage = "";
        this.favoriteCiv = "";
        this.customFlair = "";
        this.loadBookmarks();
      }
    },
    handleAccountProfile(event) {
      const { userId, profile } = event.detail || {};
      if (userId !== this.authUser?.id || !profile) return;
      this.authProfile = { ...this.authProfile, ...profile };
      if (profile.supporter_status === 'expired') this.authMessage = EXPIRED_SUPPORTER_MESSAGE;
      if (!this.usernameDirty && !this.usernameSaving) this.usernameInput = this.authProfile.username || "";
    },
    refreshVisibleSupporter() {
      if (document.visibilityState === 'visible' && this.authUser) this.fetchProfile();
    },
    async fetchProfile(force = false) {
      if (!this.useCloud || !this._accountSync) return;
      const user = this.authUser;
      this.supporterChecking = true;
      this.supporterCheckFailed = false;
      try {
        const result = await this._accountSync.refreshSupporter(user, { force: force === true });
        if (this.authUser?.id !== user.id) return;
        this.supporterCheckFailed = Boolean(result.error);
        this.authMessage = result.error
          ? result.error.message || "Donation access could not be verified. Please retry."
          : supporterMessage({ ...result.data, allowed: result.allowed });
      } finally { if (this.authUser?.id === user.id) this.supporterChecking = false; }
    },
    collectLocalUserSettings() {
      if (typeof window === "undefined") {
        return {};
      }
      const settings = {};
      USER_SETTINGS_KEYS.forEach((key) => {
        const value = safeLocalStorage.getItem(key);
        if (!value) {
          return;
        }
        if (key === "albumsViewMode") {
          if (value === "horizontal" || value === "vertical") {
            settings[key] = value;
          }
          return;
        }
        if (key === "favoriteCiv") {
          settings[key] = value;
          return;
        }
        if (key === "customFlair") {
          settings[key] = value;
          return;
        }
        if (key === "themeMode") {
          settings[key] = normalizeThemeMode(value);
          return;
        }
        settings[key] = value;
      });
      return settings;
    },
    applyUserSettings(settings, emit = false) {
      if (typeof window === "undefined") {
        return;
      }
      if (!settings || typeof settings !== "object") {
        return;
      }
      USER_SETTINGS_KEYS.forEach((key) => {
        if (!Object.prototype.hasOwnProperty.call(settings, key)) {
          return;
        }
        const value = settings[key];
        if (key === "albumsViewMode") {
          if (value === "horizontal" || value === "vertical") {
            safeLocalStorage.setItem(key, value);
          } else {
            safeLocalStorage.setItem(key, "vertical");
          }
          return;
        }
        if (key === "favoriteCiv") {
          if (value) {
            safeLocalStorage.setItem(key, value);
          } else {
            safeLocalStorage.removeItem(key);
          }
          return;
        }
        if (key === "customFlair") {
          if (value) {
            safeLocalStorage.setItem(key, value);
          } else {
            safeLocalStorage.removeItem(key);
          }
          return;
        }
        if (key === "themeMode") {
          const mode = normalizeThemeMode(value);
          safeLocalStorage.setItem(THEME_STORAGE_KEY, mode);
          this.updateTheme(mode);
          return;
        }
        if (value == null) {
          return;
        }
        safeLocalStorage.setItem(key, String(value));
      });
      if (emit) {
        window.dispatchEvent(
          new CustomEvent("user-settings-synced", { detail: settings })
        );
      }
    },
    async syncLocalSettingsToCloud() {
      if (!this.useCloud || !this._accountSync) return;
      const user = this.authUser;
      const { error } = await this._accountSync.loadSettings(user, this.collectLocalUserSettings());
      if (this.authUser?.id !== user.id) return;
      if (error) {
        this.settingsMessage = "Your saved settings could not load. Please retry.";
        this.settingsFailed = true;
      }
    },
    handleAccountSettings(event) {
      const { userId, ...settings } = event.detail || {};
      if (userId !== this.authUser?.id) return;
      this.userSettings = settings;
      this.applyUserSettings(settings, false);
      this.loadViewMode();
    },
    async saveUserSettings(patch, retry = false) {
      if (!this.useCloud || !this._accountSync || !patch || typeof patch !== "object") return;
      const user = this.authUser, version = (this._settingsSaveVersion || 0) + 1;
      this._settingsSaveVersion = version;
      this.settingsSaving = true;
      this.settingsMessage = "Saving preferences…";
      const result = retry
        ? await this._accountSync.retrySettings(user)
        : await this._accountSync.saveSettings(user, patch);
      if (this.authUser?.id !== user.id || this._settingsSaveVersion !== version) return;
      this.settingsSaving = false;
      this.settingsFailed = Boolean(result.error) || this._accountSync.hasUnsavedSettings(user);
      this.settingsMessage = this.settingsFailed ? "Some preferences could not be saved. Please retry." : "Preferences saved.";
    },
    async retrySettings() {
      await this.saveUserSettings({}, true);
      if (!this.settingsFailed) await this.syncLocalSettingsToCloud();
    },
    handleSettingsUpdate(event) {
      if (!event || !event.detail) {
        return;
      }
      const settings = event.detail;
      this.applyUserSettings(settings, true);
      if (Object.prototype.hasOwnProperty.call(settings, "albumsViewMode")) {
        this.albumsViewMode = settings.albumsViewMode;
      }
      if (Object.prototype.hasOwnProperty.call(settings, "favoriteCiv")) {
        this.favoriteCiv = settings.favoriteCiv || "";
      }
      if (Object.prototype.hasOwnProperty.call(settings, "customFlair")) {
        this.customFlair = settings.customFlair || "";
      }
      this.saveUserSettings(settings);
    },
    loadViewMode() {
      if (typeof window === "undefined") {
        return;
      }
      const stored = safeLocalStorage.getItem("albumsViewMode");
      this.albumsViewMode = stored === "horizontal" ? "horizontal" : "vertical";
      const storedCiv = safeLocalStorage.getItem("favoriteCiv");
      this.favoriteCiv = storedCiv || "";
      const storedFlair = safeLocalStorage.getItem("customFlair");
      this.customFlair = storedFlair || "";
      this.updateTheme(safeLocalStorage.getItem(THEME_STORAGE_KEY));
    },
    updateTheme(mode) {
      this.themeMode = normalizeThemeMode(mode);
      applyThemeMode(this.themeMode);
    },
    setThemeMode(mode) {
      if (typeof window === "undefined") {
        return;
      }
      const normalized = normalizeThemeMode(mode);
      window.dispatchEvent(
        new CustomEvent("user-settings-updated", {
          detail: { themeMode: normalized },
        })
      );
    },
    handleThemeStorageUpdate(event) {
      if (
        !event ||
        !safeLocalStorage.matchesArea(event.storageArea) ||
        event.key !== THEME_STORAGE_KEY
      ) {
        return;
      }
      this.updateTheme(event.newValue);
    },
    setAlbumsViewMode(mode) {
      if (typeof window === "undefined") {
        return;
      }
      if (mode !== "horizontal" && mode !== "vertical") {
        return;
      }
      this.albumsViewMode = mode;
      safeLocalStorage.setItem("albumsViewMode", mode);
      window.dispatchEvent(
        new CustomEvent("user-settings-updated", {
          detail: { albumsViewMode: mode },
        })
      );
    },
    saveFavoriteCiv() {
      if (this.authUser && !this.canEditSupporterFields) {
        return;
      }
      if (typeof window === "undefined") {
        return;
      }
      const value = String(this.favoriteCiv || "").trim();
      if (value) {
        safeLocalStorage.setItem("favoriteCiv", value);
      } else {
        safeLocalStorage.removeItem("favoriteCiv");
      }
      window.dispatchEvent(
        new CustomEvent("user-settings-updated", {
          detail: { favoriteCiv: value },
        })
      );
    },
    saveCustomFlair() {
      if (this.authUser && !this.canEditSupporterFields) {
        return;
      }
      if (typeof window === "undefined") {
        return;
      }
      const value = String(this.customFlair || "").trim();
      if (value) {
        safeLocalStorage.setItem("customFlair", value);
      } else {
        safeLocalStorage.removeItem("customFlair");
      }
      window.dispatchEvent(
        new CustomEvent("user-settings-updated", {
          detail: { customFlair: value },
        })
      );
    },
    async saveUsername() {
      if (!this.useCloud || this.usernameSaving) {
        return;
      }
      const trimmed = String(this.usernameInput || "").trim();
      if (!trimmed) {
        this.usernameMessage = "Enter a username to save.";
        return;
      }
      if (trimmed.length > 32) {
        this.usernameMessage = "Username must be 32 characters or less.";
        return;
      }
      if (this.authProfile && this.authProfile.username === trimmed) {
        this.usernameMessage = "Username is already set.";
        return;
      }
      this.usernameSaving = true;
      this.usernameMessage = "";
      const user = this.authUser;
      const { data, error } = await this._accountSync.saveUsername(user, trimmed);
      if (this.authUser?.id !== user.id) return;
      this.usernameSaving = false;
      if (error) {
        this.usernameMessage = error.code === "23514" && error.message?.includes("profiles_reserved_coiot")
          ? "Coiot is reserved for the site owner."
          : "Unable to save username. Please try again.";
        return;
      }
      this.authProfile = { ...this.authProfile, ...data };
      if (this.usernameInput.trim() === trimmed) this.usernameDirty = false;
      this.usernameMessage = "Username saved.";
    },
    toggleBookmarkMenu() {
      const open = !this.bookmarkOpen;
      this.closeMenus();
      this.bookmarkOpen = open;
      this.$emit('toggle-sidebar', false);
    },
    openBookmark(bookmark, event) {
      this.closeBookmarkMenu();
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      // Re-selecting the same URL after scrolling doesn't trigger the hash watcher.
      if (this.$route.path === bookmark.path && this.$route.hash === '#scene-' + bookmark.scene) {
        window.dispatchEvent(new Event("quick-jump-scene"));
      }
    },
    closeBookmarkMenu() {
      this.bookmarkOpen = false;
    },
    openAccountMenu(event) {
      // Readers can also open this from a sign-in prompt well below the navbar.
      this._accountOpener = event && document.activeElement !== document.body ? document.activeElement : null;
      this.accountFloating = this.$refs.userTrigger.getBoundingClientRect().top < 0;
      this.userOpen = this.accountVisited = true;
      this.bookmarkOpen = this.helpOpen = false;
      this.$emit('toggle-sidebar', false);
      if (this.authUser) this.fetchProfile(true);
      this.$nextTick(() => {
        if (!this.userOpen) return;
        this.$refs.accountPanel.scrollTop = 0;
        if (this.authUser) this.$refs.accountClose.focus({ preventScroll: true });
        else this.$refs.signInForm?.focusEmail();
      });
    },
    toggleUserMenu() {
      if (this.userOpen) this.closeUserMenu();
      else this.openAccountMenu();
    },
    closeUserMenu() {
      this.userOpen = false;
    },
    toggleHelpMenu() {
      const open = !this.helpOpen;
      this.closeMenus();
      this.helpOpen = open;
      this.$emit('toggle-sidebar', false);
      if (open) this.$nextTick(() => this.$refs.helpClose?.focus({ preventScroll: true }));
    },
    openHelpSearch() {
      this.closeMenus();
      this.$refs.helpTrigger.focus({ preventScroll: true });
      this.$refs.quickJump.openPalette();
    },
    async signOut() {
      if (!this.supabase) {
        return;
      }
      const { error } = await this.supabase.auth.signOut();
      if (error) { this.authMessage = "Unable to sign out. Please retry."; return; }
      this.handleAuthSession(null);
      this.authMessage = "Signed out.";
      this.$nextTick(() => this.$refs.signInForm?.focusEmail());
    },
    async changeBookmark(item, restore) {
      if (this.bookmarkBusy) return false;
      const userId = this.authUser?.id;
      this.bookmarkBusy = true;
      try {
        if (this.useCloud) {
          const row = await changeAccountBookmark(this.supabase.from(SUPABASE_ALBUM_PROGRESS_TABLE),
            userId, item, restore, LIBRARY_FIELDS);
          if (this.authUser?.id !== userId) return false;
          if (!row) {
            await this.loadBookmarks();
            return false;
          }
          readingLibrary.publish(row, userId);
        } else {
          const scene = safeLocalStorage.getItem(readingStoragePrefix("albumsBookmark:", userId) + item.path);
          if (restore ? scene !== null : Number(scene) !== item.scene) {
            await this.loadBookmarks();
            return false;
          }
        }
        // Supersede any list fetch started before this write completed.
        this._bookmarkRequest++;
        this.bookmarkLoading = false;
        storeBookmark(safeLocalStorage, userId, item.path, restore ? item : null);
        this.bookmarks = this.bookmarks.filter(entry => entry.path !== item.path);
        if (restore) this.bookmarks.push(item);
        const menuKey = readingStoragePrefix("albumsBookmark:", userId) + item.path;
        window.dispatchEvent(new CustomEvent("albums-bookmark-updated", { detail: { menuKey } }));
        return true;
      } finally {
        if (this.authUser?.id === userId) this.bookmarkBusy = false;
      }
    },
    handleOutsideClick(event) {
      const wrapper = this.$refs.bookmarkWrapper;
      if (this.bookmarkOpen && wrapper && !wrapper.contains(event.target)) {
        this.bookmarkOpen = false;
      }
      const userWrapper = this.$refs.userWrapper;
      if (this.userOpen && userWrapper && !userWrapper.contains(event.target)) {
        this.userOpen = false;
      }
      const helpWrapper = this.$refs.helpWrapper;
      if (this.helpOpen && helpWrapper && !helpWrapper.contains(event.target)) {
        this.helpOpen = false;
      }
    },
    async loadBookmarks() {
      const request = this._bookmarkRequest = (this._bookmarkRequest || 0) + 1;
      const userId = this.authUser?.id;
      this.bookmarkLoading = this.useCloud;
      if (this.useCloud) {
        try {
          const rows = await fetchAccountBookmarks(() => this.supabase.from(SUPABASE_ALBUM_PROGRESS_TABLE), userId);
          if (request !== this._bookmarkRequest) return;
          this.bookmarks = bookmarkEntries(cacheAccountBookmarks(safeLocalStorage, userId, rows), this.$site.pages);
          return;
        } catch (error) {
          if (request !== this._bookmarkRequest) return;
          console.warn("Unable to load cloud bookmarks.", error);
        } finally {
          if (request === this._bookmarkRequest) this.bookmarkLoading = false;
        }
      }
      this.bookmarks = bookmarkEntries(localBookmarks(safeLocalStorage, userId), this.$site.pages);
    },
  },
};
</script>

<style>
.navbar {
  position: relative;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 1rem;
  inline-size: 100%;
  min-block-size: var(--navbar-height);
  background-color: var(--nav-color);
  padding-block: 0;
}
.navbar a,
.navbar span,
.navbar img {
  display: inline-block;
}
.navbar .logo {
  block-size: 3.5em;
  vertical-align: top;
  margin-inline-end: 0.9rem;
}
.navbar .home-link {
  display: inline-flex;
  align-items: center;
  flex: 0 0 auto;
  text-decoration: none;
}
.navbar .site-name {
  position: relative;
  margin: 0;
  color: var(--back-color);
  font-size: 1.6rem;
  font-weight: 900;
  line-height: 1;
  text-shadow: var(--site-title-shadow);
}
.navbar .links {
  box-sizing: border-box;
  display: flex;
  align-items: center;
  flex: 1 1 auto;
  flex-wrap: nowrap;
  justify-content: flex-end;
  gap: 0.8rem;
  min-block-size: var(--navbar-height);
  font-size: 1rem;
  font-weight: 700;
  white-space: nowrap;
  background-color: var(--nav-color);
  margin-inline-start: auto;
  min-inline-size: 0;
  padding-block: 0.35rem;
  padding-inline: 0.5rem;
}
.navbar .links > * {
  flex: 0 0 auto;
}
.navbar .links .search-box {
  min-inline-size: 0;
  flex: 0 0 auto;
  vertical-align: top;
}
.navbar .links .nav-links {
  display: flex;
  align-items: center;
  gap: 0;
  flex: 0 1 auto;
  flex-wrap: nowrap;
  min-inline-size: 0;
}
/* The navbar stays light in both themes. Keep a dark ring on every trigger. */
.navbar :is(.home-link, .sidebar-button, .links .nav-link, .quick-jump-trigger,
  .links .community-trigger, .links .social-trigger, .links .bookmark-trigger,
  .links .user-trigger, .links .help-trigger):focus-visible {
  color: var(--back-color);
  outline: 2px solid var(--back-color);
  outline-offset: var(--nav-ring-offset, 1px);
  box-shadow: none;
}
.navbar .home-link:focus-visible { --nav-ring-offset: -3px; border-radius: .25rem; }
.navbar .links .bookmark-wrapper {
  position: relative;
}
.navbar .links .user-wrapper {
  position: relative;
}
.navbar .links .help-wrapper {
  position: relative;
}
.navbar .links .bookmark-trigger {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  inline-size: 2.4rem;
  block-size: 2.4rem;
  color: var(--back-color);
  background: transparent;
  border: 1px solid transparent;
  border-radius: 999px;
  padding: 0.3rem;
  cursor: pointer;
  transition: all 0.2s ease-in-out;
}
.navbar .links .bookmark-trigger[aria-expanded=true],
.navbar .links .bookmark-trigger:hover {
  border-color: var(--accent-color);
  color: var(--accent-color);
}
.navbar .links .community-trigger .spoiler-badge { --spoiler-size: 21px; top: -4px; right: -5px; }
.navbar .links .community-trigger {
  position: relative;
  /* The desktop navigation already has a Map link. */
  display: none;
  align-items: center;
  justify-content: center;
  inline-size: 1.75rem;
  block-size: 1.75rem;
  color: var(--back-color);
  background: transparent;
  border: 1px solid transparent;
  border-radius: 999px;
  padding: 0.3rem;
  cursor: pointer;
  transition: all 0.2s ease-in-out;
}
.navbar .links .community-trigger:hover {
  border-color: var(--accent-color);
  color: var(--accent-color);
}
.navbar .links .community-icon {
  inline-size: 1.2rem;
  block-size: 1.2rem;
  fill: currentColor;
}
.navbar .links .social-trigger {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  inline-size: 1.75rem;
  block-size: 1.75rem;
  color: var(--back-color);
  background: transparent;
  border: 1px solid transparent;
  border-radius: 999px;
  padding: 0.3rem;
  cursor: pointer;
  transition: all 0.2s ease-in-out;
}
.navbar .links .social-trigger:hover {
  border-color: var(--accent-color);
  color: var(--accent-color);
}
.navbar .links .social-icon {
  display: block;
  inline-size: 1.2rem;
  block-size: 1.2rem;
  fill: currentColor;
}
.navbar .links .user-trigger {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  inline-size: 2.4rem;
  block-size: 2.4rem;
  padding: 0.3rem;
  border: 1px solid transparent;
  border-radius: 999px;
  background: transparent;
  color: var(--back-color);
  cursor: pointer;
  transition: all 0.2s ease-in-out;
}
.navbar .links .user-trigger:hover {
  border-color: var(--accent-color);
  color: var(--accent-color);
}
.navbar .links .user-icon {
  display: block;
  inline-size: 1.15rem;
  block-size: 1.15rem;
  stroke: currentColor;
}
.navbar .links .user-status-badge {
  position: absolute;
  inset-block-start: -0.2rem;
  inset-inline-end: -0.2rem;
  font-size: 0.7rem;
  font-weight: 800;
  border-radius: 999px;
  padding: 0.1rem 0.375rem;
}
.navbar .links .user-status-badge.is-supporter {
  color: #1a1a1a;
  background: #f4c14f;
}
.navbar .links .user-status-badge.is-non-supporter {
  color: #f7f8fb;
  background: #444;
}
.navbar .links .bookmark-icon {
  inline-size: 1.2rem;
  block-size: 1.2rem;
  fill: currentColor;
}
.navbar .links .help-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  inline-size: 2.2rem;
  block-size: 2.2rem;
  color: var(--back-color);
  background: transparent;
  border: 1px solid transparent;
  border-radius: 999px;
  padding: 0.3rem;
  cursor: pointer;
  transition: all 0.2s ease-in-out;
}
.navbar .links .help-trigger[aria-expanded=true],
.navbar .links .help-trigger:hover {
  color: var(--accent-color);
  border-color: var(--accent-color);
}
.navbar .links .help-icon {
  inline-size: 1.15rem;
  block-size: 1.15rem;
  fill: currentColor;
}
.navbar .links .bookmark-badge {
  position: absolute;
  inset-block-start: 1px;
  inset-inline-start: 58%;
  display: inline-grid;
  place-items: center;
  box-sizing: border-box;
  min-inline-size: 1.05rem;
  block-size: 1.05rem;
  padding-inline: .22rem;
  border-radius: 999px;
  color: #1a1a1a;
  background: var(--accent-color);
  box-shadow: 0 0 0 2px var(--nav-color);
  font: 800 .7rem/1 Futura, sans-serif;
  font-variant-numeric: tabular-nums;
  pointer-events: none;
}
.navbar .links .nav-panel {
  position: absolute;
  z-index: 20;
  inset-block-start: calc(100% + .8rem);
  inset-inline-end: 0;
  inline-size: 24rem;
  max-inline-size: calc(100vw - 1.5rem);
  max-block-size: calc(100dvh - var(--navbar-height) - 1.25rem);
  overflow-y: auto;
  overflow-x: hidden;
  white-space: normal;
  overflow-wrap: anywhere;
  overscroll-behavior: contain;
  box-sizing: border-box;
  text-align: start;
  font-weight: 400;
  line-height: 1.45;
  text-shadow: none;
  color: var(--panel-text-color);
  background: var(--panel-bg-color);
  --panel-edge: color-mix(in srgb, var(--field-label-color) 32%, var(--panel-border-color));
  border: 1px solid #a68a54;
  border-radius: .95rem;
  box-shadow: 0 10px 32px #0004;
  padding: 0;
  hyphens: none;
  --account-muted: color-mix(in srgb, var(--panel-text-color) 78%, var(--panel-bg-color));
}
.navbar .links .user-dropdown.is-floating {
  position: fixed;
  inset-block-start: .75rem;
  inset-inline-end: .75rem;
}
.navbar .links .nav-panel :is(.nav-panel-close, .help-jump, .user-button, .user-input, .user-chip, a):focus-visible {
  outline: 3px solid var(--field-label-color);
  outline-offset: 3px;
}
.navbar .links .nav-panel-header {
  display: flex;
  align-items: center;
  gap: .7rem;
  flex: none;
  padding: .65rem 1rem;
  background: linear-gradient(110deg, #192743, #274c63);
  color: #fff8ea;
}
.navbar .links .help-dropdown .nav-panel-header { background: linear-gradient(110deg, #123330, #225045); }
.navbar .links .panel-symbol { color: #ffda91; stroke-width: 2.2; }
.navbar .links .nav-panel-header h2 {
  flex: 1;
  min-inline-size: 0;
  margin: 0;
  padding: 0;
  border: 0;
  font-size: 1.35rem;
  line-height: 1.25;
  font-weight: 800;
  color: inherit;
  text-shadow: none;
}
.navbar .links .nav-panel-close {
  display: grid;
  place-items: center;
  box-sizing: border-box;
  flex: 0 0 44px;
  block-size: 44px;
  border: 1px solid #ffda9388;
  border-radius: 50%;
  padding: 0;
  background: #0b192770;
  color: #ffda93;
  cursor: pointer;
}
.navbar .links .nav-panel-close svg { stroke-width: 2.5; }
.navbar .links .nav-panel-close:hover { background: #ffda93; color: #152e38; }
.navbar .links .nav-panel .nav-panel-close:focus-visible { outline-color: #fff6e6; outline-offset: 2px; }
.navbar .links .user-section {
  padding: 1rem 1.1rem .62rem;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.6rem;
  min-inline-size: 0;
}
.navbar .links .user-section > *, .navbar .links .user-field > * { min-inline-size: 0; max-inline-size: 100%; box-sizing: border-box; }
.navbar .links .user-copy {
  color: var(--account-muted);
  font-size: .95rem;
  line-height: 1.45;
  margin: 0 0 .3rem;
  text-wrap: balance;
}
.navbar .links .user-input {
  inline-size: 100%;
  font-size: 0.95rem;
  font-weight: 600;
  color: var(--panel-text-color);
  background: var(--panel-bg-elevated-color);
  border: 1px solid var(--panel-border-color);
  border-radius: 6px;
  padding: 0.5rem 0.7rem;
}
.navbar .links .user-input:disabled {
  color: var(--account-muted);
  background: var(--panel-bg-soft-color);
  border-color: var(--panel-border-color);
  opacity: 0.75;
  cursor: not-allowed;
}
.navbar .links .user-label {
  color: var(--account-muted);
  font-size: 0.7rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}
.navbar .links .user-field {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.5rem;
}
.navbar .links .user-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.navbar .links .user-row .user-input {
  flex: 1;
  min-inline-size: 0;
}
.navbar .links .user-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: #1a1a1a;
  font-size: 0.9rem;
  font-weight: 800;
  background: var(--accent-color);
  border: 1px solid var(--accent-color);
  border-radius: 6px;
  padding: 0.45rem 0.8rem;
  cursor: pointer;
  white-space: normal;
  transition: all 0.2s ease-in-out;
}
.navbar .links .user-button--ghost {
  color: var(--accent-color);
  background: var(--panel-bg-elevated-color);
}
.navbar .links .user-button--ghost:hover {
  background: color-mix(in srgb, var(--accent-color), white 38%);
}
.navbar .links .user-button:hover {
  background: color-mix(in srgb, var(--accent-color), white 10%);
  border-color: color-mix(in srgb, var(--accent-color), white 10%);
}
.navbar .links .user-button:disabled {
  opacity: 0.7;
  cursor: not-allowed;
}
.navbar .links .user-toggle {
  display: flex;
  gap: 0.5rem;
}
.navbar .links .user-chip {
  flex: 1;
  color: var(--panel-text-color);
  font-size: 0.8rem;
  font-weight: 700;
  padding: 0.35rem 0.6rem;
  border: 1px solid var(--panel-border-color);
  border-radius: 999px;
  background: var(--panel-bg-soft-color);
  cursor: pointer;
  transition: all 0.2s ease-in-out;
}
.navbar .links .user-chip.is-active {
  color: #fff;
  border-color: #d20083;
  background: #d20083;
}
.navbar .links .user-message,
.navbar .links .user-hint,
.navbar .links .user-cta {
  color: var(--account-muted);
  font-size: .85rem;
  line-height: 1.45;
  margin: 0;
}
.navbar .links .user-hint { text-wrap: pretty; }
.navbar .links .user-cta a,
.navbar .links .support-link {
  display: inline-flex;
  justify-self: center;
  align-items: center;
  gap: .4rem;
  color: var(--meta-value-color);
  font-size: .9rem;
  font-weight: 700;
  min-block-size: 36px;
}
.navbar .links .support-link svg {
  inline-size: 1rem;
  block-size: 1rem;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linejoin: round;
}
.navbar .links .support-link:hover { text-decoration: underline; }
.navbar .links .nav-panel.help-dropdown {
  display: flex;
  flex-direction: column;
  inline-size: min(24rem, calc(100vw - 1.5rem));
  overflow: hidden;
  padding: 0;
}
.help-content {
  padding: 1rem;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
}
.help-content:focus-visible { outline: 2px solid var(--field-label-color); outline-offset: -2px; }
.help-jump, .help-group li, .navbar .help-keys, .navbar .help-about a {
  display: flex;
  align-items: center;
  gap: .55rem;
}
.help-jump {
  width: 100%;
  padding: .65rem .75rem;
  border: 1px solid var(--panel-edge);
  border-radius: .65rem;
  font: inherit;
  font-weight: 700;
  text-align: start;
  color: inherit;
  background: var(--panel-bg-soft-color);
  cursor: pointer;
}
.help-jump:hover { border-color: var(--field-label-color); }
.help-jump svg, .help-group h3 { color: var(--field-label-color); }
.help-group { margin-top: .85rem; }
.help-group h3 {
  margin: 0 0 .45rem;
  font-size: .8rem;
  text-transform: uppercase;
  letter-spacing: .08em;
}
.help-group ul { margin: 0; padding: 0; list-style: none; }
.help-group li { min-height: 2.12rem; font-size: .94rem; font-weight: 500; }
.help-keys {
  margin-inline-start: auto;
  gap: .35rem;
  color: var(--account-muted);
  font-size: .8rem;
  flex-shrink: 0;
}
.help-keys kbd {
  display: grid;
  place-items: center;
  box-sizing: border-box;
  min-width: 1.8rem;
  min-height: 1.55rem;
  padding-inline: .45rem;
  font-family: inherit;
  font-size: .82rem;
  font-weight: 700;
  color: var(--panel-text-color);
  background: var(--panel-bg-soft-color);
  border: 1px solid var(--panel-border-color);
  border-radius: .38rem;
}
.help-jump kbd { background: var(--panel-bg-color); }
.help-group + .help-group { border-top: 1px solid var(--panel-border-color); padding-top: .8rem; }
.help-about { margin-top: .8rem; }
.help-about p { margin: .65rem 0 0; line-height: 1.45; font-size: .92rem; color: var(--color-text-muted); white-space: normal; }
.help-links { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: .65rem; }
.navbar .links .help-about a {
  justify-content: center;
  text-align: center;
  white-space: normal;
  line-height: 1.25;
  padding: .25rem;
  min-height: 44px;
  color: var(--field-label-color);
  font-size: .95rem;
  font-weight: 700;
  text-decoration: none;
  border-radius: .65rem;
  background: var(--panel-bg-soft-color);
}
.navbar .links .help-about a:hover { text-decoration: underline; text-underline-offset: .2rem; }
/* Keep the text links on tablets, with the logo alone as the home link. */
@media (max-width: 70rem) {
  .navbar .site-name.can-hide {
    display: none;
  }
  .navbar .logo {
    margin-inline-end: 0;
  }
  .navbar .links {
    gap: 0.45rem;
  }
}
@media (max-width: 799px) {
  .navbar {
    gap: 0.25rem;
    padding-inline: 3.4rem 0.4rem;
  }
  .navbar .can-hide,
  .navbar .links .can-hide {
    display: none;
  }
  .navbar .links {
    gap: 0;
    min-block-size: 0;
    padding-block: 0.2rem;
    padding-inline: 0;
  }
  .navbar .logo {
    block-size: 3.2rem;
    min-inline-size: 3rem;
    margin-inline-end: 0;
  }
  .navbar .links .community-trigger { display: inline-flex; }
  .navbar .links .bookmark-trigger,
  .navbar .links .community-trigger,
  .navbar .links .user-trigger,
  .navbar .links .help-trigger {
    inline-size: 2.75rem;
    block-size: 2.75rem;
    box-sizing: border-box;
  }
  .navbar .links .nav-panel {
    position: fixed;
    inset-block-start: calc(var(--navbar-height, 3.6rem) + 0.4rem);
    inset-inline: 0.75rem;
    inline-size: auto;
    max-inline-size: 24rem;
    min-inline-size: 0;
    margin-inline-start: auto;
    box-sizing: border-box;
    max-block-size: calc(100dvh - var(--navbar-height) - 1.5rem);
    overflow-y: auto;
    overscroll-behavior: contain;
    white-space: normal;
  }
  .navbar .links .social-trigger {
    display: none;
  }
}
@media (max-width: 375px), (max-height: 600px) {
  .navbar .links .user-dropdown .user-section { padding: .75rem .9rem .5rem; }
  .help-content { padding: .72rem; }
  .help-group li { font-size: .88rem; }
  .navbar .links .help-about a { font-size: .87rem; gap: .4rem; }
  .navbar .links .user-copy { margin-bottom: 0; }
  .navbar .links .user-section { gap: .4rem; }
}
@media (max-width: 359px) {
  .navbar .links .community-trigger { display: none; }
}

/* Keep account controls separate from the shared navigation. */
.navbar .links .user-status-badge.is-supporter {
  display:grid; place-items:center; width:1.2rem; aspect-ratio:1; padding:0;
  clip-path:polygon(50% 0,86% 14%,100% 50%,86% 86%,50% 100%,14% 86%,0 50%,14% 14%);
  background:linear-gradient(135deg,#ffdf8c,#ffb62c); color:#251808; font-weight:900;
}
.navbar .links #account-settings.is-signed-in {
  --brass:color-mix(in srgb,var(--field-label-color) 45%,var(--panel-border-color));
  --wash:color-mix(in srgb,var(--field-label-color) 7%,var(--panel-bg-color));
}
#account-settings.is-signed-in .nav-panel-header {
  position:relative; isolation:isolate; background:linear-gradient(112deg,#18263e,#234653 77%,#285963);
}
#account-settings.is-signed-in .nav-panel-header::before {
  content:""; position:absolute; inset:0; z-index:-1; pointer-events:none;
  background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 92 108' width='92' height='108'%3E%3Cg stroke='%23ffd790' fill='none'%3E%3Cpath d='M0 54h10V40h11V26h11V12h14V0m0 12h14v14h11v14h11v14h10M0 54h10v14h11v14h11v14h14v12m0-12h14V82h11V68h11V54'/%3E%3Cpath fill='%23f7be6c' fill-opacity='.19' d='m46 23 21 31-21 31-21-31z'/%3E%3Cpath fill='%23ffd790' d='m46 36 6 18-6 18-6-18zM0 0h14L0 22ZM92 0H78l14 22zM0 108h14L0 86zM92 108H78L92 86z'/%3E%3C/g%3E%3C/svg%3E") right center / 65px auto;
  mask-image:linear-gradient(100deg,transparent 34%,black); opacity:.22;
}
#account-settings.is-signed-in .nav-panel-header h2 { color:#fff8e8; }
#account-settings.is-signed-in .nav-panel-header :is(.panel-symbol,.nav-panel-close) { color:#ffda90; }
#account-settings.is-signed-in .user-section {
  grid-template-columns:repeat(2,minmax(0,1fr)); gap:.67rem .55rem; padding-block-end:.85rem;
}
#account-settings.is-signed-in .user-section>:not(a.user-button) {grid-column:1/-1}
#account-settings.is-signed-in .user-field { gap:.35rem; }
#account-settings.is-signed-in .user-label { color:var(--field-label-color); font-weight:700; letter-spacing:.1em; font-size:.74rem; }
#account-settings.is-signed-in :is(.user-input,.user-button,.user-chip) { border-radius:.6rem; min-height:2.55rem; box-sizing:border-box; font-family:inherit; }
#account-settings.is-signed-in .user-input:not(:disabled) { border-color:color-mix(in srgb,var(--brass) 61%,var(--panel-border-color)); }
#account-settings.is-signed-in .favorite-civ-field select {padding-inline-end:2.25rem;}
#account-settings.is-signed-in .user-toggle { gap:.35rem; }
#account-settings.is-signed-in .user-chip { font-size:.93rem; }
#account-settings.is-signed-in .user-chip.is-active {background:var(--accent-color);color:#201706;border-color:var(--accent-color)}
#account-settings.is-signed-in a.user-button { border-color:var(--brass); color:var(--field-label-color); background:var(--wash); }
#account-settings.is-signed-in .user-section>button.user-button:not(:disabled) { color:var(--panel-text-color); background:var(--panel-bg-elevated-color); border-color:var(--panel-border-color); }
#account-settings.is-signed-in .user-section>.user-button:hover:not(:disabled) { color:var(--panel-text-color); border-color:var(--field-label-color); background:var(--wash); }
@media(max-width:355px) {
  #account-settings.is-signed-in .user-section>a.user-button {grid-column:1/-1}
}
#account-settings.is-signed-in :is(.user-input,.user-chip,.user-button,.nav-panel-close):focus-visible { outline-offset:-3px; }
#account-settings.is-signed-in :is(.user-chip.is-active,.user-row .user-button):focus-visible { outline-color:var(--panel-text-color); }
</style>
