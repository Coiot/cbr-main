const albumSceneCache = new Map();

export const albumSceneMethods = {
  cancelAlbumSceneLoad() {
    this._albumSceneRequest?.abort();
    this._albumSceneRequest = null;
  },
  async loadAlbumScenes() {
    this.cancelAlbumSceneLoad();
    const { frontmatter = {}, path } = this.$page || {};
    this.scenesLoading = false;
    this.scenesLoadError = "";
    if (Array.isArray(frontmatter.scenes)) {
      this.albumScenes = frontmatter.scenes;
      return true;
    }
    const dataUrl = String(frontmatter.scene_data_url || "").trim();
    if (!dataUrl || typeof window === "undefined") {
      this.albumScenes = [];
      return false;
    }
    if (albumSceneCache.has(dataUrl)) {
      this.albumScenes = albumSceneCache.get(dataUrl);
      return true;
    }
    const request = new AbortController();
    this._albumSceneRequest = request;
    const isCurrent = () => this._albumSceneRequest === request && this.$page.path === path;
    this.scenesLoading = true;
    try {
      const response = await fetch(this.$withBase(dataUrl), {
        credentials: "same-origin",
        signal: request.signal,
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = await response.json();
      const scenes = Array.isArray(payload) ? payload : payload?.scenes;
      if (!Array.isArray(scenes)) throw new Error("Invalid scene data");
      if (!isCurrent()) return false;
      albumSceneCache.set(dataUrl, scenes);
      this.albumScenes = scenes;
      return true;
    } catch {
      if (isCurrent()) {
        this.albumScenes = [];
        this.scenesLoadError = "Scenes could not be loaded.";
      }
      return false;
    } finally {
      if (isCurrent()) {
        this._albumSceneRequest = null;
        this.scenesLoading = false;
      }
    }
  },
};
