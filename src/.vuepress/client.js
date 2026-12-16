import { defineClientConfig } from "@vuepress/client";
import { defineAsyncComponent } from "vue";
import { legacyPages } from "@temp/legacyPages.js";
import Layout from "./theme/Layout.vue";
import { createSpoilers } from "./theme/components/spoilers/spoilers.js";
import SpoilerBadge from "./theme/components/spoilers/SpoilerBadge.vue";
import NotFound from "./theme/NotFound.vue";
import { installChunkLoadRecovery } from "./chunkLoadRecovery";
import { installUpdateCheck } from "./updateCheck.mjs";
import { applyThemeMode } from "./theme/themeMode.mjs";
import { safeLocalStorage } from "./theme/browserStorage.mjs";

const markdownComponents = {
  "albums-Editions": () => import("./components/albums/Editions.vue"),
  "albums-Mk2List": () => import("./components/albums/Mk2List.vue"),
  "albums-OthersList": () => import("./components/albums/OthersList.vue"),
  "albums-PRList": () => import("./components/albums/PRList.vue"),
  "albums-S1List": () => import("./components/albums/S1List.vue"),
  "albums-S2List": () => import("./components/albums/S2List.vue"),
  "albums-S3List": () => import("./components/albums/S3List.vue"),
  "albums-S4List": () => import("./components/albums/S4List.vue"),
  "albums-S5List": () => import("./components/albums/S5List.vue"),
};

const withAssetVersion = (url) => {
  if (!url || typeof url !== "string") return url;
  return url.trim();
};

const retireLegacyServiceWorkers = async () => {
  if (!("serviceWorker" in navigator)) return;

  try {
    const registrations = await navigator.serviceWorker.getRegistrations();
    if (!registrations.length) return;

    const wasControlled = Boolean(navigator.serviceWorker.controller);
    const results = await Promise.all(
      registrations.map((registration) => registration.unregister())
    );

    if ("caches" in window) {
      const cacheNames = await window.caches.keys();
      await Promise.all(cacheNames.map((name) => window.caches.delete(name)));
    }

    if (wasControlled && results.some(Boolean)) {
      const reloadKey = "cbr.legacyServiceWorkerReloaded.v1";
      try {
        if (!window.sessionStorage.getItem(reloadKey)) {
          window.sessionStorage.setItem(reloadKey, "true");
          window.location.reload();
        }
      } catch (error) {
        // Safari private browsing can deny storage access.
      }
    }
  } catch (error) {
    console.warn("Unable to retire a legacy service worker.", error);
  }
};

const installLegacyGlobals = (app, siteData) => {
  const properties = app.config.globalProperties;
  siteData.value.pages = legacyPages;
  siteData.value.themeConfig = __CBR_THEME_CONFIG__;

  const defineLegacyProperty = (name, getter) => {
    if (Object.getOwnPropertyDescriptor(properties, name)) return;
    Object.defineProperty(properties, name, { get: getter });
  };
  defineLegacyProperty("$themeConfig", () => __CBR_THEME_CONFIG__);
  defineLegacyProperty("$themeLocaleConfig", () => __CBR_THEME_CONFIG__);
  defineLegacyProperty("$localeConfig", () => ({
    path: "/",
    lang: siteData.value.lang || "en-US",
  }));
  defineLegacyProperty("$localePath", () => "/");
  defineLegacyProperty("$siteTitle", () => siteData.value.title || "");
  defineLegacyProperty("$title", () => siteData.value.title || "");
  defineLegacyProperty(
    "$description",
    () => siteData.value.description || ""
  );
  properties.$assetUrl = withAssetVersion;
};

export default defineClientConfig({
  layouts: {
    Layout,
    NotFound,
    Page: Layout,
    About: Layout,
    Other: Layout,
    CommunitySpotlight: Layout,
    CommunityTileMap: Layout,
    MapReleaseAdmin: Layout,
    StartHere: Layout,
    SeasonArchive: Layout,
    Civilizations: Layout,
    Support: Layout,
    Supporters: Layout,
    VotingLatest: Layout,
    SeasonVoting: Layout,
    SeasonAwards: Layout,
    VotingHub: Layout,
    VotingAdminWorkspace: Layout,
    SupporterProfile: Layout,
    SceneCollections: Layout,
    // Standalone local tool: do not mount the account-enabled site navigation.
    ...(import.meta.env.DEV ? { MyPowerRankings: Layout, PredictionMarket: Layout, CommunitySeason: Layout } : {}),
    ReplayLab: defineAsyncComponent(() => import('./theme/layout/ReplayLab.vue')),
  },

  enhance({ app, router, siteData }) {
    router.addRoute({ path: '/archive/', redirect: '/albums/' });
    installLegacyGlobals(app, siteData);
    const spoilers = createSpoilers(legacyPages);
    app.config.globalProperties.$spoilers = spoilers;
    app.provide('spoilers', spoilers);
    app.component('SpoilerBadge', SpoilerBadge);
    installChunkLoadRecovery({ app, router });
    Object.entries(markdownComponents).forEach(([name, loader]) => {
      app.component(name, defineAsyncComponent(loader));
    });

    if (typeof window === "undefined") return;

    if (import.meta.env.PROD) installUpdateCheck(router, __CBR_BUILD_ID__);

    const defaultScrollBehavior = router.options.scrollBehavior;
    router.options.scrollBehavior = (to, from, savedPosition) => {
      // The album reader resolves scene anchors after its asynchronous scene
      // data has rendered, including in horizontal and cinematic views.
      if (/^\/albums\/[^/]+\/[^/]+\/$/.test(to.path) && /^#scene-\d+$/.test(to.hash)) return false;
      // Collection entries are mounted after the collection and its album
      // previews arrive. The reader positions both old and new entry links.
      if ((to.path === '/collections/' || (to.path === '/spotlight/' && to.query.view === 'collections'))
          && /^#entry-[1-9]\d*$/.test(to.hash)) return false;
      if (to.path === '/spotlight/' && from.path === to.path && !savedPosition &&
          (to.query.id !== from.query.id || to.query.edit !== from.query.edit)) return { top: 0 };
      // Voting controls preserve the current scroll position. The ballot and
      // results components focus the selected region after it has rendered.
      if (!savedPosition && !to.hash && to.path === from.path && /^\/voting\/s\d+\/(?:hub\/)?$/.test(to.path)) return false;
      if (!savedPosition && to.path === from.path && to.path === '/collections/' && to.query.id === from.query.id) return false;
      if (!savedPosition && to.path === from.path && (to.path === '/community-tile-map/' || to.path === '/spotlight/' || to.path === '/supporters/' || /^\/albums\/(?:(?:s\d+|mk2|pr|others)\/)?$/.test(to.path))) return false;
      return defaultScrollBehavior?.(to, from, savedPosition);
    };

    applyThemeMode(safeLocalStorage.getItem("themeMode"));

    if (document.readyState === "complete") {
      retireLegacyServiceWorkers();
    } else {
      window.addEventListener("load", retireLegacyServiceWorkers, {
        once: true,
      });
    }
  },
});
