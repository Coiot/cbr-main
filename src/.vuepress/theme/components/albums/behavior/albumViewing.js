import { CINEMATIC_NARRATION_LAYOUT_KEY } from "./albumSettings.js";
import { signInReturnScene } from '../../../account/signIn.mjs';
import { safeLocalStorage } from '../../../browserStorage.mjs';
import { sceneLabel } from '../../../../../shared/episode.mjs';

// album Viewing. Methods run on the owning Vue component instance.

export const albumViewingComputed = {
  isHorizontalView() {
    return this.isToggle;
  },
  isVerticalView() {
    return !this.isToggle;
  },
  activeScene() {
    if (!this.hasScenes) {
      return null;
    }
    return (
      this.scenes[this.activeSceneIndex] ||
      this.scenes[0] ||
      null
    );
  },
};

export const albumViewingMethods = {
  normalizeViewMode(mode) {
    if (mode === "horizontal" || mode === "vertical") {
      return mode;
    }
    return "vertical";
  },
  applyViewMode(mode) {
    const normalized = this.normalizeViewMode(mode);
    this.isToggle = normalized === "horizontal";
  },
  setViewMode(mode, options = {}) {
    const { persist = true, emit = true } = options;
    const normalized = this.normalizeViewMode(mode);
    this.applyViewMode(normalized);
    if (typeof window !== "undefined" && persist) {
      safeLocalStorage.setItem("albumsViewMode", normalized);
    }
    if (typeof window !== "undefined" && emit) {
      window.dispatchEvent(
        new CustomEvent("user-settings-updated", {
          detail: { albumsViewMode: normalized },
        })
      );
    }
  },
  toggleView() {
    this.setViewMode(this.isToggle ? "vertical" : "horizontal");
  },
  loadCinematicSettings() {
    if (typeof window === "undefined") {
      return;
    }
    const storedLayout = safeLocalStorage.getItem(
      CINEMATIC_NARRATION_LAYOUT_KEY
    );
    if (storedLayout === "side" || storedLayout === "bottom") {
      this.cinematicNarrationLayout = storedLayout;
    }
  },
  setCinematicNarrationLayout(layout) {
    if (layout !== "side" && layout !== "bottom") {
      return;
    }
    this.cinematicNarrationLayout = layout;
    if (typeof window !== "undefined") {
      safeLocalStorage.setItem(CINEMATIC_NARRATION_LAYOUT_KEY, layout);
    }
  },
  handleCinematicFullscreenChange(isFullscreen) {
    const wasOpen = this.isCinematicFullscreen;
    this.isCinematicFullscreen = Boolean(isFullscreen);
    if (isFullscreen && !wasOpen) {
      this._fullscreenStart = this.activeSceneIndex;
      this.$nextTick(this.syncSlidesToActiveScene);
    } else if (!isFullscreen && wasOpen) {
      this.readerPanel = "";
      this.$nextTick(() => {
        if (this._fullscreenStart !== this.activeSceneIndex) {
          this._readingAnchor = null;
          if (this.isToggle) this.scrollReaderTarget(this.$refs.slideView, "instant", true);
          else this.scrollToScene(this.activeSceneIndex, "instant");
          this.focusCurrentScene();
        } else {
          this._fullscreenOpener?.focus({ preventScroll: true });
        }
        this._fullscreenOpener = null;
        this.handleReaderResize();
      });
    }
  },
  notifyReader(message, change = null) {
    clearTimeout(this._noticeTimer);
    this.readerNotice = { message, change };
    this._noticeTimer = window.setTimeout(() => { this.readerNotice = null; }, change ? 6500 : 2600);
  },
  backToTop() {
    this.$el.querySelector(".episode-title")?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
  },
  updateReaderPreferences(preferences) {
    const active = this._sceneElements?.[this.activeSceneIndex];
    const top = active?.getBoundingClientRect().top;
    const stickyChanged = preferences.sticky !== this.readerPrefs.sticky;
    if (preferences.spoilers !== this.readerPrefs.spoilers) this.$spoilers.setHidden(preferences.spoilers);
    this.readerPrefs = preferences;
    if (stickyChanged) this.$nextTick(this.updateReaderPosition);
    safeLocalStorage.setItem("albumsReaderPreferences", JSON.stringify(preferences));
    if (active && this.pastReaderControls && !this.isCinematicFullscreen) {
      this.$nextTick(() => window.scrollBy(0, active.getBoundingClientRect().top - top));
    }
  },
  async toggleCinematicFullscreen() {
    const overlay = this.$refs.cinematicOverlay;
    if (!overlay || typeof overlay.toggleFullscreen !== "function") {
      return;
    }
    if (!this.isCinematicFullscreen) this._fullscreenOpener = document.activeElement;
    await overlay.toggleFullscreen();
  },
  focusCurrentScene() {
    if (this.isCinematicFullscreen) {
      this.$refs.cinematicOverlay.focusSlide();
      return;
    }
    const target = this.isToggle ? this.$refs.horizontalCarousel?.$el : this._sceneElements?.[this.activeSceneIndex];
    target?.focus({ preventScroll: true });
  },
  jumpAndFocus(number) {
    this.goToScene(number, "instant");
    this.$nextTick(() => this.focusCurrentScene());
  },
  handlePrimarySlide(event) {
    const index = Number.isInteger(event)
      ? event
      : Number(event && event.currentSlide && event.currentSlide.index);
    if (!Number.isInteger(index) || index < 0 || index >= this.sceneCount) {
      return;
    }
    this.jumpToScene = index + 1;
    this.setActiveScene(index);
  },
  syncSlidesToActiveScene() {
    if (!this.sceneCount) {
      return;
    }
    const targetIndex = Math.min(
      Math.max(this.activeSceneIndex, 0),
      this.sceneCount - 1
    );
    const overlay = this.$refs.cinematicOverlay;
    if (
      this.isCinematicFullscreen &&
      overlay &&
      typeof overlay.syncToIndex === "function"
    ) {
      overlay.syncToIndex(targetIndex);
    }
    if (this.$refs.horizontalCarousel) {
      this.$refs.horizontalCarousel.goToSlide(targetIndex, { emit: false });
    }
  },
  goToScene(requestedScene, behavior = "smooth") {
    if (!this.sceneCount) {
      return;
    }
    const requested =
      requestedScene === undefined ? this.jumpToScene : requestedScene;
    let target = parseInt(requested, 10);
    if (!Number.isFinite(target)) {
      target = 1;
    }
    target = Math.min(Math.max(target, 1), this.sceneCount);
    this.jumpToScene = target;
    const index = target - 1;
    this.setActiveScene(index);
    if (this.isCinematicFullscreen) {
      this.$nextTick(this.syncSlidesToActiveScene);
      return;
    }
    if (this.isToggle && this.$refs.horizontalCarousel) {
      this.$refs.horizontalCarousel.goToSlide(index, { emit: false });
      this.scrollReaderTarget(this.$refs.slideView, "instant", true);
      return;
    }
    this.scrollToScene(index, behavior);
  },
  setActiveScene(index) {
    if (!this.sceneCount) {
      return;
    }
    const safeIndex = Math.min(Math.max(index, 0), this.sceneCount - 1);
    this.activeSceneIndex = safeIndex;
    this.saveResumeScene(safeIndex + 1);
  },
  sceneAnchor(index) {
    return `scene-${index + 1}`;
  },
  sceneKey(_scene, index) {
    return index + 1;
  },
  sceneAlt(scene, index) {
    return `CBR In-Game Screenshot of ${sceneLabel(scene, index)}`;
  },
  copySceneLink(index) {
    if (typeof window === "undefined") {
      return;
    }
    const anchor = this.sceneAnchor(index);
    const resolved = this.$router.resolve({
      path: this.$page.path,
      hash: `#${anchor}`,
    });
    const url = new URL(resolved.href, window.location.origin).toString();
    const handleCopy = () => {
      this.notifyReader("Scene link copied");
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(url)
        .then(handleCopy)
        .catch(() => {
          this.copyFallback(url, handleCopy);
        });
      return;
    }
    this.copyFallback(url, handleCopy);
  },
  copyFallback(url, onCopied) {
    if (typeof document === "undefined") {
      return;
    }
    const textarea = document.createElement("textarea");
    textarea.value = url;
    textarea.setAttribute("readonly", "true");
    textarea.style.position = "absolute";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand("copy");
    document.body.removeChild(textarea);
    if (copied) onCopied();
    else this.notifyReader("Could not copy the scene link");
  },
  scrollToScene(index, behavior = "smooth") {
    const el = document.getElementById(this.sceneAnchor(index));
    this.scrollReaderTarget(el, behavior);
  },
  scrollReaderTarget(element, behavior, slides = false) {
    if (!element) return;
    const top = element.getBoundingClientRect().top;
    // The toolbar height depends on the viewport.
    const offset = this.readerPrefs.sticky ? this.$refs.readerControls.$el.offsetHeight : 0;
    if (slides && this.pastReaderControls && top >= offset) return;
    const distance = top - offset - 10;
    // Long smooth jumps would load all intermediate images and update progress.
    if (Math.abs(distance) > window.innerHeight * 1.6 ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches) behavior = "instant";
    window.scrollBy({ top: distance, behavior });
  },
  handleKeydown(event) {
    if (!this.hasScenes || this.$el?.closest?.(".sidebar-open") ||
        event.target?.closest?.(".navbar [aria-expanded=true], #site-navigation, .quick-jump-dialog") ||
        event.target?.closest?.(".episode-snapshot")) {
      return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    const key = event.key;
    if (this.readerPanel || event.defaultPrevented ||
        event.target?.closest?.("dialog, [role=dialog]:not(.reader-stage), .reaction-login-popover") ||
        event.target?.matches?.("input, textarea, select") || event.target?.isContentEditable) return;
    if (key === "Escape") {
      if (this.isCinematicFullscreen) {
        event.preventDefault();
        this.toggleCinematicFullscreen();
      }
      return;
    }
    if (["ArrowRight", "ArrowLeft", "J", "j", "K", "k"].includes(key)) {
      event.preventDefault();
      event.stopPropagation();
      this.jumpRelative(key === "ArrowRight" || key.toLowerCase() === "j" ? 1 : -1);
      return;
    }
    if (key === "b" || key === "B") {
      event.preventDefault();
      this.bookmarkScene(this.activeSceneIndex);
      return;
    }
    if (key === "c" || key === "C") {
      event.preventDefault();
      this.copySceneLink(this.activeSceneIndex);
      return;
    }
    if (!this.isCinematicFullscreen && (key === "t" || key === "T")) {
      event.preventDefault();
      this.toggleView();
      return;
    }
    if (key === "f" || key === "F") {
      event.preventDefault();
      this.toggleCinematicFullscreen();
      return;
    }
    if (key === "r" || key === "R") {
      event.preventDefault();
      this.resumeToScene();
      return;
    }
    if (key === "g" || key === "G") {
      event.preventDefault();
      this.readerPanel = "jump";
      return;
    }
    if (key === "Home") {
      event.preventDefault();
      this.jumpAndFocus(1);
      return;
    }
    if (key === "End") {
      event.preventDefault();
      this.jumpAndFocus(this.sceneCount);
      return;
    }
  },
  handleVisibilityChange() {
    if (typeof document === "undefined") {
      return;
    }
    if (document.visibilityState === "hidden") {
      this.flushPendingResume(true);
    } else {
      this.refreshCommentWindow();
    }
  },
  handleBeforeUnload() {
    this.flushPendingResume(true);
  },
  jumpRelative(delta) {
    if (!this.sceneCount) {
      return;
    }
    const nextIndex = Math.min(
      Math.max(this.activeSceneIndex + delta, 0),
      this.sceneCount - 1
    );
    if (!this.isToggle && !this.isCinematicFullscreen && document.activeElement?.closest?.(".scenes")) {
      this.jumpAndFocus(nextIndex + 1);
    } else {
      this.goToScene(nextIndex + 1);
    }
  },
  resetSceneTracking() {
    // During an episode change the old articles detach before the new scenes
    // arrive. Their zero rects would otherwise mark the last scene as read.
    if (this._scrollRaf) window.cancelAnimationFrame(this._scrollRaf);
    this._scrollRaf = null;
    this._sceneElements = [];
    this._readingAnchor = null;
  },
  handleReaderResize() {
    if (this.isCinematicFullscreen) return;
    // Width changes reflow every earlier scene. Restore the reading position
    // before a scroll event can save progress in a completely different scene.
    const anchor = this._readingAnchor;
    if (anchor && anchor.width !== window.innerWidth && !this.isToggle) {
      const rect = anchor.element.getBoundingClientRect();
      const inset = this.readerPrefs.sticky ? this.$refs.readerControls.$el.offsetHeight : 0;
      const top = Math.min(window.innerHeight * 0.3, Math.max(
        inset + anchor.offset * rect.height, Math.max(100, window.innerHeight * 0.35) - rect.height
      ));
      window.scrollBy({ top: rect.top - top, behavior: "instant" });
      anchor.width = window.innerWidth;
    }
    this.handleScroll();
  },
  handleScroll() {
    if (this._scrollRaf || this.isCinematicFullscreen || this.readerPanel) return;
    this._scrollRaf = window.requestAnimationFrame(() => {
      this._scrollRaf = null;
      if (this.isCinematicFullscreen || this.readerPanel) return;
      this.updateReaderPosition();
      if (this.isToggle) return;
      this.updateActiveFromScroll();
      this.checkSnapshotInView();
    });
  },
  updateReaderPosition() {
    const bounds = this.$refs.readerControls?.$el.getBoundingClientRect();
    this.pastReaderControls = (this.readerPrefs.sticky ? bounds?.top : bounds?.bottom) <= 0;
  },
  updateActiveFromScroll() {
    if (this.isCinematicFullscreen || !this._sceneElements?.length || !this._sceneElements[0].isConnected) {
      return;
    }
    const inset = this.readerPrefs.sticky ? this.$refs.readerControls.$el.offsetHeight : 0;
    const offset = Math.max(100, inset + 12, window.innerHeight * 0.35);
    let activeIndex = 0;
    let activeRect;
    for (let i = 0; i < this._sceneElements.length; i++) {
      const rect = this._sceneElements[i].getBoundingClientRect();
      if (rect.top - offset <= 0) {
        activeIndex = i;
        activeRect = rect;
      } else {
        break;
      }
    }
    this._readingAnchor = activeRect?.bottom > inset ? {
      width: window.innerWidth,
      element: this._sceneElements[activeIndex],
      offset: (activeRect.top - inset) / activeRect.height,
    } : null;
    if (activeIndex !== this.activeSceneIndex) {
      this.activeSceneIndex = activeIndex;
      this.jumpToScene = activeIndex + 1;
      if (activeIndex || this.pastReaderControls) this.saveResumeScene(activeIndex + 1);
    }
  },
  cacheSceneElements() {
    this._readingAnchor = null;
    if (typeof document === "undefined") {
      return;
    }
    if (this.isToggle) {
      this._sceneElements = [];
      return;
    }
    this._sceneElements = Array.from(
      this.$el.querySelectorAll(".scenes > article")
    );
  },
  getHashSceneNumber() {
    if (typeof window === "undefined") {
      return null;
    }
    return signInReturnScene(window.location);
  },
  applyHashScene() {
    const sceneNumber = this.getHashSceneNumber();
    if (!sceneNumber) {
      return;
    }
    if (!this.sceneCount) {
      return;
    }
    const target = Math.min(Math.max(sceneNumber, 1), this.sceneCount);
    this.jumpToScene = target;
    this.goToScene(target, "instant");
  },
};
