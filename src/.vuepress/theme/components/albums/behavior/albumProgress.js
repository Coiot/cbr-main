import { SUPABASE_ALBUM_PROGRESS_TABLE } from "../../../supabaseClient";
import { readingLibrary, LIBRARY_FIELDS } from "../library/readingLibrary.js";
import { readingStoragePrefix } from "../library/readingStorage.js";
import { RESUME_SYNC_DEBOUNCE } from "./albumSettings.js";
import { safeLocalStorage, safeSessionStorage } from "../../../browserStorage.mjs";

// album Progress. Methods run on the owning Vue component instance.

export const albumProgressComputed = {
  bookmarkKey() {
    return readingStoragePrefix("albumsBookmark:", this.authUser?.id) + this.$page.path;
  },
  resumeKey() {
    return readingStoragePrefix("albumsResume:", this.authUser?.id) + this.$page.path;
  },
  resumeScene() {
    return this.lastSeenScene > 1 && this.lastSeenScene <= this.sceneCount
      ? this.lastSeenScene : null;
  },
  useCloud() {
    return Boolean(this.supabase && this.authUser);
  },
};

export const albumProgressMethods = {
  getLocalSceneNumber(key) {
    if (typeof window === "undefined") {
      return null;
    }
    const stored = safeLocalStorage.getItem(key);
    if (!stored) {
      return null;
    }
    const sceneNumber = parseInt(stored, 10);
    if (!Number.isFinite(sceneNumber)) {
      return null;
    }
    return sceneNumber;
  },
  getSessionSceneNumber(key) {
    if (typeof window === "undefined") {
      return null;
    }
    const stored = safeSessionStorage.getItem(key);
    if (!stored) {
      return null;
    }
    const sceneNumber = parseInt(stored, 10);
    if (!Number.isFinite(sceneNumber)) {
      return null;
    }
    return sceneNumber;
  },
  setLocalSceneNumber(key, sceneNumber) {
    if (typeof window === "undefined") {
      return;
    }
    // A guest can reread an earlier scene without losing previews already unlocked.
    if (key.startsWith("albumsResume:")) {
      const completedKey = key.replace("albumsResume:", "albumsCompletedCount:");
      if (!Number.isFinite(sceneNumber)) safeLocalStorage.removeItem(completedKey);
      else if (this.sceneCount && (sceneNumber === this.sceneCount ||
        Number(safeLocalStorage.getItem(key)) === this.sceneCount)) {
        safeLocalStorage.setItem(completedKey, String(this.sceneCount));
      }
    }
    const updatedKey = key
      .replace(/^albumsBookmark:/, "albumsBookmarkUpdated:")
      .replace(/^albumsResume:/, "albumsResumeUpdated:");
    if (!Number.isFinite(sceneNumber)) {
      safeLocalStorage.removeItem(key);
      if (updatedKey !== key) {
        safeLocalStorage.removeItem(updatedKey);
      }
      return;
    }
    safeLocalStorage.setItem(key, String(sceneNumber));
    if (updatedKey !== key) {
      safeLocalStorage.setItem(updatedKey, String(Date.now()));
    }
  },
  setSessionSceneNumber(key, sceneNumber) {
    if (typeof window === "undefined") {
      return;
    }
    if (!Number.isFinite(sceneNumber)) {
      safeSessionStorage.removeItem(key);
      return;
    }
    safeSessionStorage.setItem(key, String(sceneNumber));
  },
  async loadCloudState() {
    if (!this.useCloud) {
      return;
    }
    const path = this.$page.path, userId = this.authUser.id;
    const identity = `${userId}:${path}`;
    if (this._cloudLoadPromise && this._cloudLoadIdentity === identity) return this._cloudLoadPromise;
    this._cloudLoadIdentity = identity;
    const isCurrent = () => this.authUser?.id === userId && this.$page.path === path;
    const pending = (async () => {
      try {
        const localBookmark = this.getLocalSceneNumber(this.bookmarkKey);
        const localResume = this.getLocalSceneNumber(this.resumeKey);
        const { data, error } = await this.supabase
          .from(SUPABASE_ALBUM_PROGRESS_TABLE)
          .select("bookmark_scene, resume_scene")
          .eq("user_id", userId)
          .eq("page_path", path)
          .maybeSingle();
        if (!isCurrent()) return;
        if (error) {
          console.warn("Unable to load cloud album state.", error);
          this.loadBookmarkLocal();
          this.loadResumeLocal();
          return;
        }
        const hasCloudRow = Boolean(data);
        const cloudBookmark = data ? parseInt(data.bookmark_scene, 10) : null;
        const cloudResume = data ? parseInt(data.resume_scene, 10) : null;
        const mergedBookmark = Number.isFinite(cloudBookmark)
          ? cloudBookmark
          : hasCloudRow
          ? null
          : localBookmark;
        const mergedResume = Number.isFinite(cloudResume)
          ? cloudResume
          : hasCloudRow
          ? null
          : localResume;
        // A scene jump and a bookmark can change independently during a request.
        if (this.getLocalSceneNumber(this.bookmarkKey) === localBookmark) {
          this.bookmarkedScene = Number.isFinite(mergedBookmark) ? mergedBookmark : null;
          this.setLocalSceneNumber(this.bookmarkKey, this.bookmarkedScene);
        }
        if (this.getLocalSceneNumber(this.resumeKey) === localResume) {
          this.lastSeenScene = Number.isFinite(mergedResume) ? mergedResume : null;
          this.setLocalSceneNumber(this.resumeKey, this.lastSeenScene);
          this._lastCloudResumeScene = this.lastSeenScene;
        }
      } catch (error) {
        if (!isCurrent()) return;
        console.warn("Unable to load cloud album state.", error);
        this.loadBookmarkLocal();
        this.loadResumeLocal();
      }
    })();
    this._cloudLoadPromise = pending;
    try {
      await pending;
    } finally {
      if (this._cloudLoadPromise === pending) this._cloudLoadPromise = null;
    }
  },
  async upsertCloudState(payload, target = {}) {
    if (!this.useCloud) {
      return;
    }
    if (target.userId && target.userId !== this.authUser.id) return false;
    const row = {
      user_id: this.authUser.id,
      page_path: target.path || this.$page.path,
    };
    if (Object.prototype.hasOwnProperty.call(payload, "bookmark_scene")) {
      row.bookmark_scene = payload.bookmark_scene;
    }
    if (Object.prototype.hasOwnProperty.call(payload, "resume_scene")) {
      row.resume_scene = payload.resume_scene;
    }
    try {
      const { data: updatedRows, error: updateError } = await this.supabase
        .from(SUPABASE_ALBUM_PROGRESS_TABLE)
        .update(row)
        .eq("user_id", row.user_id)
        .eq("page_path", row.page_path)
        .select(LIBRARY_FIELDS)
        .limit(1);
      if (updateError) {
        console.warn("Unable to update cloud album state.", updateError);
        return false;
      }
      if (Array.isArray(updatedRows) && updatedRows.length) {
        readingLibrary.publish(updatedRows[0], row.user_id);
        return true;
      }
      const { data: inserted, error: insertError } = await this.supabase
        .from(SUPABASE_ALBUM_PROGRESS_TABLE)
        .insert(row).select(LIBRARY_FIELDS).single();
      if (insertError) {
        // Another tab or the library may have created this episode meanwhile.
        if (insertError.code === '23505') {
          const { data, error } = await this.supabase.from(SUPABASE_ALBUM_PROGRESS_TABLE)
            .update(row).eq('user_id', row.user_id).eq('page_path', row.page_path)
            .select(LIBRARY_FIELDS).single();
          if (!error && data) { readingLibrary.publish(data, row.user_id); return true; }
        }
        console.warn("Unable to insert cloud album state.", insertError);
        return false;
      }
      readingLibrary.publish(inserted, row.user_id);
      return true;
    } catch (error) {
      console.warn("Unable to save cloud album state.", error);
      return false;
    }
  },
  resumePendingKey() {
    return `${this.resumeKey}:pending`;
  },
  clearPendingResume() {
    if (this._resumeSyncTimer) window.clearTimeout(this._resumeSyncTimer);
    this._resumeSyncTimer = null;
    this.setSessionSceneNumber(this._pendingResumeTarget?.key || this.resumePendingKey(), null);
    this._pendingResumeScene = null;
    this._pendingResumeTarget = null;
  },
  async prepareReadingStatusChange(status) {
    const path = this.$page.path, userId = this.authUser?.id;
    if (this._resumeSyncTimer) window.clearTimeout(this._resumeSyncTimer);
    this._resumeSyncTimer = null;
    // Finish older progress requests before an explicit reset or completion.
    await Promise.allSettled([...(this._resumeSaves || [])]);
    if (this.$page.path !== path || this.authUser?.id !== userId) return;
    await this.flushPendingResume(true);
    if (this.$page.path !== path || this.authUser?.id !== userId) return;
    this.clearPendingResume();
  },
  resetReadingPosition(path) {
    if (this.$page.path !== path) return;
    this.lastSeenScene = null;
    this.furthestRead = 1;
    this.setLocalSceneNumber(this.resumeKey, null);
  },
  queueCloudResumeUpdate(sceneNumber) {
    if (!this.useCloud) {
      return;
    }
    this.setSessionSceneNumber(this.resumePendingKey(), sceneNumber);
    this._pendingResumeScene = sceneNumber;
    this._pendingResumeTarget = { path: this.$page.path, userId: this.authUser.id, key: this.resumePendingKey() };
    if (this._resumeSyncTimer) {
      window.clearTimeout(this._resumeSyncTimer);
    }
    this._resumeSyncTimer = window.setTimeout(() => {
      this._resumeSyncTimer = null;
      this.flushPendingResume();
    }, RESUME_SYNC_DEBOUNCE);
  },
  async flushPendingResume(force) {
    if (!this.useCloud) {
      return;
    }
    const userId = this.authUser.id;
    const target = this._pendingResumeTarget?.userId === userId
      ? this._pendingResumeTarget
      : { path: this.$page.path, userId, key: this.resumePendingKey() };
    const pending = this.getSessionSceneNumber(target.key);
    if (!Number.isFinite(pending)) {
      return;
    }
    if (!force && this._lastCloudResumeScene === pending) {
      return;
    }
    const save = this.upsertCloudState({ resume_scene: pending }, target);
    this._resumeSaves ||= new Set();
    this._resumeSaves.add(save);
    let saved;
    try { saved = await save; } finally { this._resumeSaves.delete(save); }
    if (saved && this.authUser?.id === target.userId) {
      if (this.$page.path === target.path) this._lastCloudResumeScene = pending;
      if (this.getSessionSceneNumber(target.key) === pending) this.setSessionSceneNumber(target.key, null);
    }
  },
  bookmarkScene(index) {
    if (typeof window === "undefined" || !Number.isInteger(index) || index < 0 || index >= this.sceneCount) return;
    const previous = this.bookmarkedScene;
    const number = previous === index + 1 ? null : index + 1;
    this.saveBookmark(number);
    const message = !number ? "Bookmark removed" :
      (previous ? "Bookmark moved to Scene " : "Bookmarked Scene ") + number;
    this.notifyReader(message, { previous, number, key: this.bookmarkKey });
  },
  undoBookmark() {
    const change = this.readerNotice?.change;
    if (!change || this.bookmarkKey !== change.key || this.bookmarkedScene !== change.number) return;
    this.saveBookmark(change.previous);
    this.notifyReader(change.previous ? "Restored bookmark at Scene " + change.previous : "Bookmark removed");
  },
  async saveBookmark(sceneNumber) {
    const key = this.bookmarkKey, path = this.$page.path, userId = this.authUser?.id;
    this.bookmarkedScene = sceneNumber;
    this.setLocalSceneNumber(key, sceneNumber);
    // Account keys have a user prefix. Stamp deliberate saves only, never a
    // cloud read of a previously bookmarked page.
    if (userId) {
      const timeKey = readingStoragePrefix("albumsBookmarkUpdated:", userId) + path;
      if (sceneNumber) safeLocalStorage.setItem(timeKey, String(Date.now()));
      else safeLocalStorage.removeItem(timeKey);
    }
    // A quick Undo must reach the server after the original change.
    if (this.useCloud) {
      const save = (this._bookmarkSave || Promise.resolve()).then(() =>
        this.upsertCloudState({ bookmark_scene: sceneNumber }, { path, userId }));
      this._bookmarkSave = save;
      const saved = await save;
      if (this._bookmarkSave !== save) return;
      this._bookmarkSave = null;
      if (this.$page.path !== path || this.authUser?.id !== userId) return;
      if (!saved) {
        this.notifyReader("Bookmark changed on this device. Account sync failed.");
        return;
      }
    }
    window.dispatchEvent(new CustomEvent("albums-bookmark-updated", { detail: { savedKey: key } }));
  },
  loadResume() {
    if (this.useCloud) {
      this.loadCloudState();
      return;
    }
    this.loadResumeLocal();
  },
  loadResumeLocal() {
    const sceneNumber = this.getLocalSceneNumber(this.resumeKey);
    if (!Number.isFinite(sceneNumber)) {
      this.lastSeenScene = null;
      return;
    }
    this.lastSeenScene = sceneNumber;
  },
  saveResumeScene(sceneNumber) {
    if (typeof window === "undefined") {
      return;
    }
    if (!this.sceneCount) {
      return;
    }
    if (!Number.isFinite(sceneNumber)) {
      return;
    }
    const safeScene = Math.min(
      Math.max(sceneNumber, 1),
      this.sceneCount || 1
    );
    if (this.lastSeenScene === safeScene) {
      return;
    }
    this.lastSeenScene = safeScene;
    this.setLocalSceneNumber(this.resumeKey, safeScene);
    window.dispatchEvent(new CustomEvent("albums-reading-progress-updated"));
    if (this.useCloud) {
      this.queueCloudResumeUpdate(safeScene);
    }
  },
  loadBookmark() {
    if (this.useCloud) {
      this.loadCloudState();
      return;
    }
    this.loadBookmarkLocal();
  },
  loadBookmarkLocal() {
    const sceneNumber = this.getLocalSceneNumber(this.bookmarkKey);
    if (!Number.isFinite(sceneNumber)) {
      this.bookmarkedScene = null;
      return;
    }
    this.bookmarkedScene = sceneNumber;
  },
  resumeToScene() {
    const scene = this.resumeScene || this.bookmarkedScene;
    if (scene) this.goToScene(scene);
  },
  isBookmarked(index) {
    return this.bookmarkedScene === index + 1;
  },
  bookmarkAria(index) {
    return this.isBookmarked(index) ? "Remove bookmark" : "Add bookmark";
  },
};
