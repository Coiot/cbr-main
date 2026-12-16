<template>
  <transition name="fade">
    <div class="blog" :style="readerStyle">
      <AlbumsNav :prev="prev" :next="next" :archive="albumArchive" compact episode-links />
      <router-link v-if="spotlightOrigin && pastReaderControls && !isCinematicFullscreen"
        class="return-spotlight" :to="spotlightOrigin" @click.capture="backToSpotlight">← Back to Spotlight</router-link>
      <EpisodeHeading :meta="$page.frontmatter" :heading="heading" :count="sceneCount" :minutes="episodeIndex.minutes"
        :previous-map="previousPublishedMap" :resume="hasScenes && !finished ? resumeScene : null" :bookmark="savedScene"
        @go="jumpAndFocus" />

      <div v-if="scenesLoading" class="album-scenes-status" role="status">
        Loading scenes…
      </div>
      <div v-else-if="scenesLoadError" class="album-scenes-status is-error">
        <span>{{ scenesLoadError }}</span>
        <button type="button" @click="retryAlbumScenes">Retry</button>
      </div>

      <template v-if="hasScenes">
        <EpisodeViewControls ref="readerControls" :current="activeSceneIndex + 1" :count="sceneCount"
          :bookmark="savedScene" :slides="isHorizontalView"
          :sticky="readerPrefs.sticky" :past-controls="pastReaderControls"
          @go="goToScene" @set-view-mode="setViewMode" @fullscreen="toggleCinematicFullscreen"
          @panel="readerPanel = $event" @bookmark="bookmarkScene(activeSceneIndex)" />
        <Teleport v-if="readerPanel || readerNotice" :disabled="!isCinematicFullscreen"
          :to="isCinematicFullscreen ? $refs.cinematicOverlay?.$refs.cinematicStage : 'body'">
          <ReaderDialog v-if="readerPanel" :initial="readerPanel" :prefs="readerPrefs"
            :fullscreen="isCinematicFullscreen" :entries="episodeIndex.entries" :current="activeSceneIndex + 1"
            :through="readThrough" :bookmark="savedScene" @change="updateReaderPreferences"
            @go="jumpAndFocus" @close="readerPanel = ''" />
          <div v-if="readerNotice" class="reader-notice" role="status">
            {{ readerNotice.message }}
            <button v-if="readerNotice.change" type="button" @click="undoBookmark">Undo</button>
          </div>
        </Teleport>
      </template>

      <div v-if="isHorizontalView && hasScenes" ref="slideView" class="slide-view" :key="`slides-${$page.path}`">
        <SceneCarousel
          ref="horizontalCarousel"
          class="cbr-media"
          :scenes="scenes"
          :active-index="activeSceneIndex"
          :scene-key="sceneKey"
          :show-thumbnails="readerPrefs.showThumbnails"
          :visible-through="visibleThrough"
          :show-fraction="false"
          :loop="false"
          @change="handlePrimarySlide"
        >
          <template #content="{ scene, index }">
            <SceneSlideContent
              :key="`slide-content-${sceneKey(scene, index)}`"
              :scene="scene"
              :scene-number="sceneNumber(index)"
              :show-scene-number="!isPowerRanking"
              :bookmarked="isBookmarked(index)"
              :bookmark-aria="bookmarkAria(index)"
              :reaction-display="reactionDisplay(sceneNumber(index))"
              :scene-counts="sceneReactionCounts(sceneNumber(index))"
              :user-reaction="userReaction(sceneNumber(index))"
              :auth-user="authUser"
              :reaction-version="reactionSceneVersion(sceneNumber(index))"
              @toggle-bookmark="bookmarkScene(index)"
              @toggle-reaction="toggleReaction"
            />
          </template>
        </SceneCarousel>
      </div>
      <CinematicFullscreen
        ref="cinematicOverlay"
        :episode-context="episodeContext"
        :visible-through="visibleThrough"
        :show-thumbnails="readerPrefs.showThumbnails"
        @panel="readerPanel = $event"
        :scenes="scenes"
        :is-fullscreen="isCinematicFullscreen"
        :narration-layout="cinematicNarrationLayout"
        :active-scene="activeScene"
        :active-scene-index="activeSceneIndex"
        :active-scene-number="sceneNumber(activeSceneIndex)"
        :show-scene-number="!isPowerRanking"
        :active-bookmarked="isBookmarked(activeSceneIndex)"
        :active-bookmark-aria="bookmarkAria(activeSceneIndex)"
        :active-reaction-display="
          reactionDisplay(sceneNumber(activeSceneIndex))
        "
        :active-scene-counts="
          sceneReactionCounts(sceneNumber(activeSceneIndex))
        "
        :active-user-reaction="userReaction(sceneNumber(activeSceneIndex))"
        :auth-user="authUser"
        :scene-key="sceneKey"
        :reaction-version="reactionSceneVersion(sceneNumber(activeSceneIndex))"
        @set-layout="setCinematicNarrationLayout"
        @toggle-bookmark="bookmarkScene(activeSceneIndex)"
        @toggle-reaction="toggleReaction"
        @slide-change="handlePrimarySlide"
        @fullscreen-change="handleCinematicFullscreenChange"
      />
      <div v-if="isVerticalView" :key="`scenes-${$page.path}`">
        <section class="scenes">
          <SceneCard
            v-for="(scene, index) in scenes"
            v-memo="[scene, isBookmarked(index), authUser, reactionSceneVersion(index + 1)]"
            :key="sceneKey(scene, index)"
            :id="sceneAnchor(index)"
            :scene="scene"
            :scene-alt="sceneAlt(scene, index)"
            :scene-number="sceneNumber(index)"
            :show-scene-number="!isPowerRanking"
            :bookmarked="isBookmarked(index)"
            :bookmark-aria="bookmarkAria(index)"
            :reaction-display="reactionDisplay(sceneNumber(index))"
            :scene-counts="sceneReactionCounts(sceneNumber(index))"
            :user-reaction="userReaction(sceneNumber(index))"
            :auth-user="authUser"
            :reaction-version="reactionSceneVersion(sceneNumber(index))"
            @toggle-bookmark="bookmarkScene(index)"
            @toggle-reaction="toggleReaction"
          />
        </section>
      </div>

      <Content class="custom" />

      <div
        v-if="shouldTrackSnapshot"
        ref="snapshotSentinel"
        class="episode-snapshot-sentinel"
        aria-hidden="true"
      ></div>
      <EpisodeMapSnapshot
        v-if="shouldRenderSnapshot"
        :key="`snapshot-${$page.path}`"
        :episode="episodeSnapshotNumber"
      />

      <CommentsSection
        v-if="shouldShowComments"
        :key="`comments-${$page.path}`"
        :load-failed="commentsError"
        @retry-comments="loadComments"
        @revise-comment="commentPreview = null; clearCommentMessage()"
        :can-supporter-comment="canSupporterComment"
        :access-notice="commentAccessNotice"
        :comment-window-open="commentWindowOpen"
        :comment-window-label="commentWindowLabel"
        :user-comment="userComment"
        :comment-editing="commentEditing"
        :comment-draft="commentDraft"
        :comment-max-length="commentMaxLength"
        :comment-saving="commentSaving"
        :can-submit-comment="canSubmitComment"
        :comment-preview="commentPreview"
        :comment-message="commentMessage"
        :comment-message-type="commentMessageType"
        :comments-loading="commentsLoading"
        :comments="comments"
        :comment-civ-style="commentCivStyle"
        @update:commentDraft="commentDraft = $event"
        @start-edit="startEditComment"
        @delete-comment="deleteComment"
        @preview-comment="previewComment"
        @submit-comment="submitComment"
        @cancel-edit="cancelEditComment"
        @retry-access="fetchProfile(true)"
      >
        <template #before-comments>
          <AwardsBanner v-if="isSeasonFive && hasScenes" :from="$page.path" />
        </template>
      </CommentsSection>

      <template v-if="hasScenes && (!isHorizontalView || isFinalScene)">
        <EpisodeReadingCompletion :key="$page.path"
          :path="$page.path" :next="next" :heading="heading" :archive="albumArchive" :count="sceneCount"
          :current="activeSceneIndex + 1" :prepare-save="prepareReadingStatusChange" @top="backToTop" @reset="resetReadingPosition" />
        <AlbumSupporterThanks :show-invite="showSupportInvite" />
      </template>
    </div>
  </transition>
</template>

<script>
import { readingLibrary, readingStatus } from "../components/albums/library/readingLibrary.js";
import { safeLocalStorage } from "../browserStorage.mjs";
import { spotlightVisit } from "../components/spotlight/spotlightState.mjs";
import { archiveReturnFor, carryArchiveReturn } from "../components/albums/library/archiveState.mjs";
import AlbumSupporterThanks from "../components/albums/AlbumSupporterThanks.vue";
import AwardsBanner from "../components/awards/AwardsBanner.vue";
import EpisodeReadingCompletion from "../components/albums/library/EpisodeReadingCompletion.vue";
import { computed, defineAsyncComponent } from "vue";
import { getEdition } from "../../data/editions";
import AlbumsNav from "../components/albums/AlbumsNav.vue";
import SceneCard from "../components/albums/SceneCard.vue";
import SceneCarousel from "../components/albums/SceneCarousel.vue";
import SceneSlideContent from "../components/albums/SceneSlideContent.vue";
import CinematicFullscreen from "../components/albums/CinematicFullscreen.vue";
import EpisodeViewControls from "../components/albums/EpisodeViewControls.vue";
import EpisodeHeading from "../components/albums/EpisodeHeading.vue";
import ReaderDialog from "../components/albums/ReaderDialog.vue";
import { episodeHeading, indexEpisode, readerPreferences } from "../components/albums/readerModel.mjs";
import { pageDir } from "../components/albums/behavior/albumSettings.js";
import { albumSceneMethods } from "../components/albums/behavior/albumScenes.js";
import { albumReactionsComputed, albumReactionsMethods } from "../components/albums/behavior/albumReactions.js";
import { albumCommentsComputed, albumCommentsMethods } from "../components/albums/behavior/albumComments.js";
import { albumProgressComputed, albumProgressMethods } from "../components/albums/behavior/albumProgress.js";
import { albumAccountComputed, albumAccountMethods } from "../components/albums/behavior/albumAccount.js";
import { albumViewingComputed, albumViewingMethods } from "../components/albums/behavior/albumViewing.js";
import { albumSnapshotComputed, albumSnapshotMethods } from "../components/albums/behavior/albumSnapshot.js";

const CommentsSection = defineAsyncComponent(() =>
  import("../components/albums/CommentsSection.vue")
);
const EpisodeMapSnapshot = defineAsyncComponent(() =>
  import("../components/albums/EpisodeMapSnapshot.vue")
);

export default {
  name: "Albums",
  data() {
    return {
      spotlightOrigin: "",
      isToggle: false,
      jumpToScene: 1,
      bookmarkedScene: null,
      lastSeenScene: null,
      activeSceneIndex: 0,
      cinematicNarrationLayout: "side",
      isCinematicFullscreen: false,
      readerPrefs: readerPreferences(),
      readerPanel: "",
      readerNotice: null,
      pastReaderControls: false,
      furthestRead: 1,
      supabase: null,
      authReady: false,
      authUser: null,
      authSession: null,
      authProfile: null,
      supporterChecking: false,
      supporterCheckFailed: false,
      reactionCounts: {},
      userReactions: {},
      reactionLoading: false,
      reactionUpdating: false,
      comments: [],
      commentsLoading: false,
      commentsError: false,
      commentDraft: "",
      commentPreview: null,
      commentMessage: "",
      commentMessageType: "info",
      commentSaving: false,
      commentEditing: false,
      commentNow: Date.now(),
      favoriteCiv: "",
      customFlair: "",
      siblingPagesCache: [],
      snapshotInView: false,
      albumScenes: [],
      scenesLoading: false,
      scenesLoadError: "",
    };
  },
  components: {
    AlbumSupporterThanks,
    AwardsBanner,
    EpisodeReadingCompletion,
    AlbumsNav,
    SceneCard,
    SceneCarousel,
    SceneSlideContent,
    CinematicFullscreen,
    EpisodeViewControls,
    EpisodeHeading,
    ReaderDialog,
    CommentsSection,
    EpisodeMapSnapshot,
  },
  created() {
    this.rebuildPageCaches();
  },
  provide() {
    // Let the credit link update independently of the memoized scene cards.
    return { showSupportInvite: computed(() => this.showSupportInvite) };
  },
  computed: {
    ...albumAccountComputed,
    ...albumReactionsComputed,
    ...albumCommentsComputed,
    ...albumProgressComputed,
    ...albumViewingComputed,
    ...albumSnapshotComputed,
    isPowerRanking() {
      const frontmatter = (this.$page && this.$page.frontmatter) || {};
      const pagePath = (this.$page && this.$page.path) || "";
      return Boolean(frontmatter.pr) || /^\/albums\/pr\//i.test(pagePath);
    },
    albumArchive() {
      if (this.spotlightOrigin) return { to: this.spotlightOrigin, label: "Back to Spotlight", onClick: this.backToSpotlight };
      const id = String(this.$page?.path || "").split("/").filter(Boolean)[1];
      const edition = getEdition(id);
      if (!edition) return { to: "/albums/", label: "Back to Albums" };
      const season = id.match(/^s(\d+)$/);
      const label = season ? `Season ${season[1]}` : edition.title;
      const back = archiveReturnFor(this.$page.path);
      if (back) return { to: back.to, label: `Back to ${label}` };
      return { to: { path: "/albums/", query: { edition: id } }, label: `Back to ${label}` };
    },
    heading() { return episodeHeading(this.$page); },
    episodeContext() {
      return this.heading.label || this.heading.edition || "Albums";
    },
    episodeIndex() { return indexEpisode(this.scenes); },
    readerStyle() {
      return {
        "--reader-size": this.readerPrefs.size ? this.readerPrefs.size + "px" : undefined,
        "--reader-inset": { Narrow: "3.6rem", Standard: "2.75rem", Wide: "1.85rem" }[this.readerPrefs.width],
        "--reader-width": { Narrow: "38rem", Standard: "50.4rem", Wide: "100%" }[this.readerPrefs.width],
      };
    },
    savedScene() {
      return this.hasScenes && this.bookmarkedScene > 0 && this.bookmarkedScene <= this.sceneCount ? this.bookmarkedScene : null;
    },
    finished() {
      const library = readingLibrary.state;
      return library.userId && library.userId === this.authUser?.id && readingStatus(library.records[this.$page.path]) === 'finished';
    },
    readThrough() {
      if (this.finished) return this.sceneCount;
      return Math.min(this.sceneCount, Math.max(this.activeSceneIndex + 1, this.furthestRead, this.resumeScene || 0, this.savedScene || 0));
    },
    visibleThrough() { return this.readerPrefs.spoilers ? this.readThrough : this.sceneCount; },
    siblingPages() {
      return this.siblingPagesCache;
    },
    prev() {
      const index = this.siblingPages.findIndex(
        (page) => page.path === this.$page.path
      );
      if (index > 0) {
        return this.siblingPages[index - 1];
      }
    },
    next() {
      const index = this.siblingPages.findIndex(
        (page) => page.path === this.$page.path
      );
      if (index !== -1 && index < this.siblingPages.length - 1) {
        return this.siblingPages[index + 1];
      }
    },
    scenes() {
      const inlineScenes = this.$page.frontmatter.scenes;
      return Array.isArray(inlineScenes) ? inlineScenes : this.albumScenes;
    },
    hasScenes() {
      return this.scenes.length > 0;
    },
    sceneCount() {
      if (this.hasScenes) return this.scenes.length;
      const count = Number(this.$page.frontmatter.scene_count);
      return Number.isFinite(count) && count > 0 ? count : 0;
    },
  },
  watch: {
    "$spoilers.choice"(value) {
      if (value !== null) this.readerPrefs.spoilers = value;
    },
    lastSeenScene(number) {
      if (number > 0 && number <= this.sceneCount) this.furthestRead = Math.max(this.furthestRead, number);
    },
    commentWindowEndsAt() { this.refreshCommentWindow(); },
    "$page.path"(path, previousPath) {
      this.readSpotlightOrigin();
      carryArchiveReturn(previousPath, path);
      this.flushPendingResume(true);
      this.albumScenes = [];
      this.jumpToScene = 1;
      this.bookmarkedScene = null;
      this.lastSeenScene = null;
      this.resetSceneTracking();
      this.activeSceneIndex = 0;
      this.readerNotice = null;
      this.readerPanel = "";
      this.furthestRead = 1;
      this.pastReaderControls = false;
      this.snapshotInView = false;
      this.rebuildPageCaches();
      this.teardownSnapshotObserver();
      this.resetReactions();
      this.comments = [];
      this.commentsLoading = this.commentsError = this.commentSaving = false;
      this.commentDraft = "";
      this.commentPreview = null;
      this.clearCommentMessage();
      this.commentEditing = false;
      this.loadAlbumScenes().then((loaded) => {
        if (!loaded) return;
        this.initializeAlbumScenes();
        this.loadReactionCounts();
        if (this.showComments) {
          this.loadComments();
        }
      });
    },
    isToggle() {
      const index = this.activeSceneIndex;
      const focusInScene = document.activeElement?.closest(".scenes, .slide-view");
      const withinReader = this.pastReaderControls || index > 0 || focusInScene;
      this.$nextTick(() => {
        this.cacheSceneElements();
        this.syncSlidesToActiveScene();
        if (withinReader && this.hasScenes && !this.isCinematicFullscreen) {
          this.goToScene(index + 1, "instant");
          if (focusInScene) this.focusCurrentScene();
        }
        this.setupSnapshotObserver();
      });
    },
    "$route.hash"() {
      this.applyHashScene();
    },
    commentDraft(value) {
      if (value && !this.commentSaving) this.clearCommentMessage();
      if (
        this.commentPreview &&
        this.commentPreview.message !== String(this.commentDraft || "").trim()
      ) {
        this.commentPreview = null;
      }
    },
  },
  mounted() {
    this._stopMapSlide=this.$router.beforeEach((to,from)=>{
      if(to.path==='/community-tile-map/' && this.hasScenes && this.isHorizontalView){
        this.$router.options.history.replace(from.fullPath,{mapSlide:this.activeSceneIndex+1});
      }
    });
    readingLibrary.initialize();
    if (typeof window === "undefined") {
      return;
    }
    this.readSpotlightOrigin();
    this.initSupabase();
    this.refreshCommentWindow();
    this.initReactions();
    this.loadLocalUserSettings();
    this.loadCinematicSettings();
    this.readerPrefs = readerPreferences(safeLocalStorage.getItem("albumsReaderPreferences"));
    if (this.$spoilers.choice !== null) this.readerPrefs.spoilers = this.$spoilers.hidden;
    if (this.showComments) {
      this.loadComments();
    }
    const saved = safeLocalStorage.getItem("albumsViewMode");
    this.applyViewMode(saved);
    this.loadAlbumScenes().then((loaded) => {
      if (loaded) this.initializeAlbumScenes();
    });
    window.addEventListener("scroll", this.handleScroll, { passive: true });
    window.addEventListener("resize", this.handleReaderResize);
    window.addEventListener("keydown", this.handleKeydown, true);
    window.addEventListener("quick-jump-scene", this.applyHashScene);
    window.addEventListener("visibilitychange", this.handleVisibilityChange);
    window.addEventListener("beforeunload", this.handleBeforeUnload);
    window.addEventListener(
      "albums-bookmark-updated",
      this.handleBookmarkUpdate
    );
    window.addEventListener("user-settings-synced", this.handleSettingsSync);
    window.addEventListener("supabase-auth-session", this.handleExternalAuth);
  },
  beforeUnmount() {
    this._stopMapSlide?.();
    if (typeof window === "undefined") {
      return;
    }
    window.clearTimeout(this._commentWindowTimer);
    window.removeEventListener("scroll", this.handleScroll);
    window.removeEventListener("resize", this.handleReaderResize);
    window.removeEventListener("keydown", this.handleKeydown, true);
    window.removeEventListener("quick-jump-scene", this.applyHashScene);
    window.removeEventListener("visibilitychange", this.handleVisibilityChange);
    window.removeEventListener("beforeunload", this.handleBeforeUnload);
    window.removeEventListener(
      "albums-bookmark-updated",
      this.handleBookmarkUpdate
    );
    window.removeEventListener("user-settings-synced", this.handleSettingsSync);
    window.removeEventListener(
      "supabase-auth-session",
      this.handleExternalAuth
    );
    this.teardownSnapshotObserver();
    window.clearTimeout(this._noticeTimer);
    this.teardownReactions();
    this.cancelAlbumSceneLoad();
    this.flushPendingResume(true);
    this.teardownSupabase();
    this.resetSceneTracking();
  },
  methods: {
    ...albumReactionsMethods,
    ...albumCommentsMethods,
    ...albumProgressMethods,
    ...albumAccountMethods,
    ...albumViewingMethods,
    ...albumSnapshotMethods,
    ...albumSceneMethods,
    readSpotlightOrigin() {
      this.spotlightOrigin = spotlightVisit(this.$route, window.history.state)?.origin || "";
    },
    backToSpotlight(event) {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
          window.history.state?.back !== this.spotlightOrigin) return;
      event.preventDefault();
      this.$router.back();
    },
    async retryAlbumScenes() {
      const loaded = await this.loadAlbumScenes();
      if (loaded) this.initializeAlbumScenes();
    },
    initializeAlbumScenes() {
      this.rebuildPageCaches();
      this.loadBookmark();
      this.loadResume();
      this.$nextTick(() => {
        this.cacheSceneElements();
        const slide=window.history.state?.mapSlide;
        if(this.isHorizontalView && Number.isInteger(slide) && slide>0 && slide<=this.sceneCount){
          this.goToScene(slide,'instant');
          this.$router.options.history.replace(this.$route.fullPath,{mapSlide:null});
        }else this.applyHashScene();
        this.updateActiveFromScroll();
        this.updateReaderPosition();
        this.setupSnapshotObserver();
      });
    },
    rebuildPageCaches() {
      this.siblingPagesCache = this.computeSiblingPages();
    },
    computeSiblingPages() {
      const dir = pageDir(this.$page.path);
      return this.$site.pages
        .filter((page) => {
          if (page.frontmatter.exclude) {
            return false;
          }
          return pageDir(page.path) === dir;
        })
        .sort((a, b) => {
          const aDate = new Date(a.frontmatter.date || a.frontmatter.release_date || 0);
          const bDate = new Date(b.frontmatter.date || b.frontmatter.release_date || 0);
          return aDate - bDate;
        });
    },
  },
};
</script>

<style scoped>
:global(html:has(.reader-bar)) { scrollbar-gutter: stable; }
.blog {
  max-width: var(--content-width);
  margin: 1.15rem auto 2rem;
  padding-inline: 1.15rem;
  color: var(--page-text-color);
  hyphens: none;
  overflow-wrap: anywhere;
}
.return-spotlight {
  position: fixed; bottom: 1rem; left: 1rem; z-index: 7; background: var(--panel-bg-color);
  color: var(--field-label-color); padding: .75rem; border: 1px solid var(--panel-border-color);
  border-radius: .75rem; box-shadow: 0 4px 18px #0004; font-size: .9rem; text-decoration: none; font-weight: 700;
}
@media(max-width: 700px) { .return-spotlight { display: none; } }
.scenes { display: grid; grid-template-columns: minmax(0,1fr); gap: 2rem; }
.scenes > *, .slide-view { min-width: 0; }
.slide-view { border-radius: .85rem; overflow: clip; border: 1px solid var(--panel-border-color); background: var(--panel-bg-color); }
.episode-snapshot-sentinel { height: 1px; }
.album-scenes-status { display: flex; align-items: center; justify-content: center; gap: .75rem; margin: 1.2rem 0; min-height: 8rem; }
.album-scenes-status button, .reader-notice button {
  font: inherit; color: var(--field-label-color); background: transparent; border: none; font-weight: 700; cursor: pointer; min-height: 40px;
}
.reader-notice {
  position: fixed; inset: auto auto 1.3rem 50%; transform: translateX(-50%); z-index: 25;
  width: max-content; max-width: 92vw; min-height: 44px; box-sizing: border-box; display: flex; align-items: center; gap: .8rem;
  padding: .25rem 1rem; font-size: .94rem; color: var(--panel-text-color); background: var(--panel-bg-elevated-color);
  border: 1px solid var(--panel-border-color); border-radius: .8rem; box-shadow: 0 8px 25px #0005;
}
@media (max-width: 700px) {
  .blog { margin-block: .65rem 0; padding-inline: .9rem; padding-bottom: calc(4.25rem + env(safe-area-inset-bottom)); }
  .blog :deep(.page-nav--compact) { gap: .4rem; margin-bottom: 1rem; font-size: .81rem; }
  .blog :deep(.page-nav--compact a) { padding-inline: .47rem; gap: .3rem; min-height: 40px; }
  .blog :deep(.compact-neighbors) { gap: .38rem; }
  .blog :deep(.page-nav--compact a > span[aria-hidden]) { width: 1.15rem; height: 1.15rem; }
  .reader-notice { bottom: calc(4.7rem + env(safe-area-inset-bottom)); }
  .scenes { gap: 1.3rem; }
  /* The fixed mobile navigation already provides Previous and Next. */
  .slide-view :deep(.credits-arrows) { padding-inline: 0; }
  .slide-view :deep(.credits-arrows .scene-carousel-arrow) { display: none; }
}
</style>

<style>
/* Small scene labels and helper text need more contrast on light panels. */
:root[data-theme="light"] :is(.blog, .reader-dialog, .reader-notice, .reaction-login-popover) {
  --field-label-color: var(--link-hover-color);
  --panel-muted-color: var(--color-text-muted);
}
/* Leave keyboard focus clear of the sticky toolbar and the phone navigation. */
.blog:has(.reader-bar.sticky) :is(.scenes, .slide-view) :focus { scroll-margin-top: 6rem; }
@media (max-width: 700px) {
  .blog :focus { scroll-margin-bottom: calc(4.25rem + env(safe-area-inset-bottom)); }
}
.blog :is(a, button, input, select, textarea, [tabindex]):focus-visible {
  outline: 3px solid var(--field-label-color);
  outline-offset: 3px;
}
</style>
