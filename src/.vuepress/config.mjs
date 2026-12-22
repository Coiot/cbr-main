import fs from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createPage } from "vuepress/core";
import { votingPath, votingSeasons } from "../shared/votingSeasons.mjs";
import { defineUserConfig } from "vuepress";
import { viteBundler } from "@vuepress/bundler-vite";
import { localTheme } from "./theme/index.mjs";
import { exchangeLab } from "../../scripts/exchange-lab.mjs";
import { themeHeadScript } from "./theme/themeMode.mjs";
import { spoilerHeadScript } from "./theme/components/spoilers/preferences.mjs";
import { albumDescription } from './data/socialMetadata.mjs';
import { reactions } from './data/reactions.mjs';
import { albumEditions, editions, seasonSixCompetitors } from './data/editions.js';
import { activeSeasonLabel, openingEpisodeNumber, openingEpisodePath, isPublishedAlbum } from '../shared/seasons.mjs';
import { civilizationPages } from './civilizationPages.mjs';
import { rankingRounds } from './theme/components/labs/rankings.mjs';
import { indexEpisode } from "./theme/components/albums/readerModel.mjs";
import { validatePicks } from "./theme/components/spotlight/spotlightModel.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// The VuePress CLI sets NODE_ENV before loading this config. Builds must not
// overwrite the page modules or Vite cache used by a running dev server.
// Share only eligibility with the local vote counter. The published order
// is reserved for comparisons in the reader, never a starting ballot.
const rankingFields = new Map();
const seasonSources = {
  roster:seasonSixCompetitors,
  sample:editions.find(e => e.id === 's5').competitors, sampleRanks:new Map(), official:new Map(),
};
function rememberFields(profiles) {
  rankingFields.clear();
  seasonSources.sampleRanks = rankingRounds(profiles);
  for (const [episode,rows] of seasonSources.sampleRanks) {
    rankingFields.set(episode,rows.map(row => row.name).sort());
  }
}

const workspaceMode = process.env.NODE_ENV === "production" ? "build" : "dev";
const buildId = workspaceMode === "build" ? randomUUID() : "dev";

const ASSET_VERSION =
  process.env.ASSET_VERSION ||
  process.env.VERCEL_GIT_COMMIT_SHA ||
  process.env.BUILD_ID ||
  "dev";
const siteDescription =
  "Image Archive for the Civilization Battle Royale (CBR)";
const SITE_URL = "https://civbattleroyale.tv";
const SITE_NAME = "Civ Battle Royale";
const SITE_LANGUAGE = "en-US";
const OG_LOCALE = "en_US";
const TWITTER_SITE = "@isaacvolpe";
const DEFAULT_SOCIAL_IMAGE = "/social-card.png";
const DEFAULT_SOCIAL_ALT = "Civ Battle Royale";
const EPISODE_SOCIAL_DIR = "/social/episodes";
const ABOUT_PAGE_PATH = "/archive/what-is-the-civ-battle-royale/";
const SOCIAL_LINKS = [
  "https://old.reddit.com/r/civbattleroyale/",
  "https://discord.gg/565JwaMsuQ",
  "https://ko-fi.com/coiot",
];

const viteManualChunks = (id) => {
  const normalized = id.replaceAll("\\", "/");

  if (/\/\.vuepress-temp\/(?:dev\/|build\/)?legacyPages\.js$/.test(normalized)) {
    return "site-index";
  }
  if (
    normalized.includes("/node_modules/@supabase/") ||
    normalized.includes("/node_modules/@realtime/") ||
    normalized.includes("/node_modules/@ecies/") ||
    normalized.includes("/node_modules/eciesjs/")
  ) {
    return "vendor-supabase";
  }
  // Keep the Vue runtime cacheable across archive updates. The VuePress
  // client imports generated routes and must stay with the application.
  if (
    normalized.includes("/node_modules/vue/") ||
    normalized.includes("/node_modules/@vue/") ||
    normalized.includes("/node_modules/vue-router/")
  ) {
    return "vendor-vue";
  }
  if (normalized.includes("/node_modules/nprogress/")) {
    return "vendor-interactions";
  }
};

const toISODateTime = (value) => {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString();
};

const toISODate = (value) => {
  const iso = toISODateTime(value);
  return iso ? iso.slice(0, 10) : "";
};

const normalizePagePath = (pagePath) => {
  if (!pagePath) return "/";
  let normalized = String(pagePath).trim();
  if (!normalized.startsWith("/")) {
    normalized = `/${normalized}`;
  }
  normalized = normalized.replace(/\.html?$/i, "/").replace(/\/{2,}/g, "/");
  if (normalized !== "/" && !normalized.endsWith("/")) {
    normalized = `${normalized}/`;
  }
  return normalized;
};

const toAbsolutePageUrl = (pagePath) =>
  `${SITE_URL}${normalizePagePath(pagePath)}`;

const readFileLastModISO = (filePath) => {
  if (!filePath || !fs.existsSync(filePath)) return "";
  try {
    return toISODateTime(fs.statSync(filePath).mtime);
  } catch (error) {
    return "";
  }
};

const pickFirstDate = (...values) => {
  for (let i = 0; i < values.length; i += 1) {
    const value = values[i];
    const iso = toISODateTime(value);
    if (iso) return iso;
  }
  return "";
};

const cleanupObject = (value) => {
  if (Array.isArray(value)) {
    return value
      .map(cleanupObject)
      .filter((item) => item !== undefined && item !== null && item !== "");
  }
  if (value && typeof value === "object") {
    const out = {};
    Object.keys(value).forEach((key) => {
      const cleaned = cleanupObject(value[key]);
      const isEmptyArray = Array.isArray(cleaned) && !cleaned.length;
      const isEmptyObject =
        cleaned &&
        typeof cleaned === "object" &&
        !Array.isArray(cleaned) &&
        !Object.keys(cleaned).length;
      if (
        cleaned !== undefined &&
        cleaned !== null &&
        cleaned !== "" &&
        !isEmptyArray &&
        !isEmptyObject
      ) {
        out[key] = cleaned;
      }
    });
    return out;
  }
  return value;
};

const toAbsoluteImageUrl = (frontmatter) => {
  if (frontmatter.image) return toAbsoluteUrl(frontmatter.image);
  if (Array.isArray(frontmatter.scenes) && frontmatter.scenes.length) {
    const firstScene = frontmatter.scenes[0];
    if (firstScene && firstScene.slide_url)
      return toAbsoluteUrl(firstScene.slide_url);
  }
  return toAbsoluteUrl(DEFAULT_SOCIAL_IMAGE);
};

const isAlbumEntryPage = ($page, frontmatter) =>
  Array.isArray(frontmatter.scenes) &&
  frontmatter.scenes.length > 0 &&
  ($page.path.startsWith("/albums/") || frontmatter.edition || frontmatter.pr);

const humanizeSegment = (segment) => {
  const raw = decodeURIComponent(String(segment || "")).replace(
    /\.[^/.]+$/,
    ""
  );
  if (!raw) return "";
  const seasonMatch = raw.match(/^s(\d+)$/i);
  if (seasonMatch) return `Season ${seasonMatch[1]}`;
  if (/^pr$/i.test(raw)) return "Power Rankings";
  if (/^mk2$/i.test(raw)) return "Mk2";
  if (/^albums$/i.test(raw)) return "Albums";
  if (/^archive$/i.test(raw)) return "Archive";
  return raw
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
};

const buildBreadcrumbJsonLd = ($page, frontmatter) => {
  const pagePath = normalizePagePath($page.path);
  if (pagePath === "/" || pagePath === "/404/") return null;
  const segments = pagePath.split("/").filter(Boolean);
  const items = [{ name: "Home", item: `${SITE_URL}/` }];
  let runningPath = "";
  segments.forEach((segment, index) => {
    runningPath += `/${segment}`;
    const isLast = index === segments.length - 1;
    const name = isLast
      ? frontmatter.title || $page.title || humanizeSegment(segment)
      : humanizeSegment(segment);
    items.push({
      name,
      item: `${SITE_URL}${runningPath}/`,
    });
  });
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.item,
    })),
  };
};

const buildArticleJsonLd = ($page, frontmatter) => {
  if (!isAlbumEntryPage($page, frontmatter)) return null;
  const canonicalUrl = toAbsolutePageUrl($page.path);
  const fileLastMod = readFileLastModISO($page.filePath);
  const published = pickFirstDate(
    frontmatter.datePublished,
    frontmatter.date,
    frontmatter.release_date,
    fileLastMod
  );
  const modified = pickFirstDate(
    frontmatter.dateModified,
    frontmatter.lastmod,
    frontmatter.lastModified,
    frontmatter.updated_at,
    frontmatter.updatedAt,
    fileLastMod,
    published
  );
  const authorName = frontmatter.narrated_by || "Civilization Battle Royale";
  return cleanupObject({
    "@context": "https://schema.org",
    "@type": "Article",
    headline: frontmatter.title || $page.title || "Civilization Battle Royale",
    author: {
      "@type": "Person",
      name: authorName,
    },
    datePublished: published,
    dateModified: modified || published,
    image: [toAbsoluteImageUrl(frontmatter)],
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": canonicalUrl,
    },
  });
};

const buildOrganizationJsonLd = ($page, frontmatter) => {
  const pagePath = normalizePagePath($page.path);
  const isHome = frontmatter.home || pagePath === "/";
  const isAbout = pagePath === ABOUT_PAGE_PATH;
  if (!isHome && !isAbout) return null;
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "Blue Cassette",
    url: `${SITE_URL}/`,
    logo: toAbsoluteUrl("/cbr_logo_color.svg"),
    sameAs: SOCIAL_LINKS,
    contactPoint: [
      {
        "@type": "ContactPoint",
        contactType: "support",
        url: "https://ko-fi.com/coiot",
        availableLanguage: ["en"],
      },
    ],
  };
};

const buildWebsiteJsonLd = ($page, frontmatter) => {
  const pagePath = normalizePagePath($page.path);
  const isHome = frontmatter.home || pagePath === "/";
  if (!isHome) return null;
  const description =
    (frontmatter.description && String(frontmatter.description).trim()) ||
    siteDescription;
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: `${SITE_URL}/`,
    description,
    inLanguage: SITE_LANGUAGE,
    publisher: {
      "@type": "Organization",
      name: "Blue Cassette",
      url: `${SITE_URL}/`,
    },
  };
};

const upsertStructuredData = (items, id, payload) => {
  if (!payload) return items;
  const nextItems = Array.isArray(items) ? [...items] : [];
  const existingIndex = nextItems.findIndex((item) => item && item.id === id);
  const entry = { id, payload };
  if (existingIndex === -1) {
    nextItems.push(entry);
  } else {
    nextItems[existingIndex] = entry;
  }
  return nextItems;
};

const buildFallbackDescription = (frontmatter) => {
  const isEpisode =
    Boolean(frontmatter.scenes) ||
    (frontmatter.title && /episode/i.test(frontmatter.title));
  if (isEpisode) {
    const episodeDescription = albumDescription(frontmatter);
    if (episodeDescription) return episodeDescription;
  }
  return siteDescription;
};

const episodeSlugFromPath = (pagePath) => {
  if (!pagePath) return "";
  return String(pagePath)
    .replace(/^\/+/, "")
    .replace(/\/$/, "")
    .replace(/\.html?$/i, "")
    .replace(/\//g, "-")
    .replace(/^albums-/, "")
    .toLowerCase();
};

const toAbsoluteUrl = (value) => {
  if (!value) return "";
  if (/^https?:\/\//i.test(value)) return value;
  return `${SITE_URL}${value.startsWith("/") ? "" : "/"}${value}`;
};

const addMetaOnce = (meta, entry, key) => {
  if (!entry || !entry.content) return;
  const exists = meta.some((item) => item && item[key] === entry[key]);
  if (!exists) {
    meta.push(entry);
  }
};

const addHeadOnce = (head, tagName, attrs, matcher) => {
  if (!Array.isArray(head)) return;
  const exists = head.some(
    (item) =>
      Array.isArray(item) &&
      item[0] === tagName &&
      matcher &&
      matcher(item[1] || {})
  );
  if (!exists) {
    head.push([tagName, attrs]);
  }
};

const assetVersions = new Map();
const versionedAsset = (asset) => {
  if (!assetVersions.has(asset)) {
    const bytes = fs.readFileSync(path.join(__dirname, "public", asset));
    assetVersions.set(asset, createHash("sha256").update(bytes).digest("hex").slice(0, 12));
  }
  return asset + "?v=" + assetVersions.get(asset);
};
const socialCardUrl = asset => toAbsoluteUrl(versionedAsset(asset));

const socialMetaEnhancer = () => ({
  name: "social-meta-enhancer",
  extendsPage($page) {
    const frontmatter = $page.frontmatter || {};
    if (frontmatter.votingAdminOnly) return;
    if ($page.path === '/404.html') {
      frontmatter.head = [['meta', { name: 'robots', content: 'noindex' }]];
      return;
    }

    const pagePath = normalizePagePath($page.path);
    const isHome = frontmatter.home || pagePath === "/";
    const canonicalUrl = toAbsolutePageUrl($page.path);
    const meta = frontmatter.meta || [];
    const head = Array.isArray(frontmatter.head) ? [...frontmatter.head] : [];
    let structuredData = Array.isArray(frontmatter.structuredData)
      ? [...frontmatter.structuredData]
      : [];
    const defaultCard = isHome ? DEFAULT_SOCIAL_IMAGE : "/social/site.png";
    const socialImage = socialCardUrl(frontmatter.image?.startsWith("/social/") ? frontmatter.image : defaultCard);
    const episodeSlug = episodeSlugFromPath($page.path);
    const episodeCard = `${EPISODE_SOCIAL_DIR}/${episodeSlug}.png`;
    const isAlbum = pagePath.startsWith("/albums/");
    const hasEpisodeCard = isAlbum && fs.existsSync(path.join(__dirname, "public", episodeCard));
    const socialAlt =
      frontmatter.image_alt ||
      frontmatter.imageAlt ||
      frontmatter.title ||
      DEFAULT_SOCIAL_ALT;

    if (!frontmatter.image) {
      if (
        Array.isArray(frontmatter.scenes) &&
        frontmatter.scenes.length &&
        frontmatter.scenes[0].slide_url
      ) {
        frontmatter.image = frontmatter.scenes[0].slide_url;
      } else {
        frontmatter.image = socialImage;
      }
    }

    const albumCard = hasEpisodeCard ? episodeCard : frontmatter.image;
    const preferredSocialImage = isAlbum && albumCard.startsWith("/social/")
      ? socialCardUrl(albumCard)
      : isAlbum ? toAbsoluteUrl(albumCard) : socialImage;

    if (!frontmatter.description || !String(frontmatter.description).trim()) {
      const fallbackDescription = buildFallbackDescription(frontmatter);
      if (frontmatter.home) {
        frontmatter.description = fallbackDescription;
      } else {
        addMetaOnce(
          meta,
          { name: "description", content: fallbackDescription },
          "name"
        );
        addMetaOnce(
          meta,
          { property: "og:description", content: fallbackDescription },
          "property"
        );
        addMetaOnce(
          meta,
          { name: "twitter:description", content: fallbackDescription },
          "name"
        );
      }
      frontmatter.descriptionAuto = true;
    } else {
      frontmatter.descriptionAuto = false;
    }
    const socialDescription =
      (frontmatter.description && String(frontmatter.description).trim()) ||
      siteDescription;
    const socialTitle =
      isHome ? SITE_NAME : frontmatter.title || $page.title || SITE_NAME;

    addMetaOnce(meta, { property: "og:locale", content: OG_LOCALE }, "property");
    addMetaOnce(
      meta,
      { property: "og:type", content: isHome ? "website" : "article" },
      "property"
    );
    addMetaOnce(
      meta,
      { property: "og:site_name", content: SITE_NAME },
      "property"
    );
    addMetaOnce(meta, { property: "og:title", content: socialTitle }, "property");
    addMetaOnce(
      meta,
      { property: "og:description", content: socialDescription },
      "property"
    );
    addMetaOnce(meta, { property: "og:url", content: canonicalUrl }, "property");
    addMetaOnce(
      meta,
      { property: "og:image", content: preferredSocialImage },
      "property"
    );
    addMetaOnce(
      meta,
      {
        property: "og:image:secure_url",
        content: preferredSocialImage,
      },
      "property"
    );
    if (hasEpisodeCard || albumCard === "/social/archive.png" || preferredSocialImage === socialImage) {
      addMetaOnce(meta, { property: "og:image:width", content: "1200" }, "property");
      addMetaOnce(meta, { property: "og:image:height", content: "630" }, "property");
    }
    addMetaOnce(
      meta,
      { name: "twitter:card", content: "summary_large_image" },
      "name"
    );
    addMetaOnce(meta, { name: "twitter:site", content: TWITTER_SITE }, "name");
    addMetaOnce(meta, { name: "twitter:title", content: socialTitle }, "name");
    addMetaOnce(
      meta,
      { name: "twitter:description", content: socialDescription },
      "name"
    );
    addMetaOnce(meta, { name: "twitter:url", content: canonicalUrl }, "name");
    addMetaOnce(
      meta,
      { name: "twitter:image", content: preferredSocialImage },
      "name"
    );

    if (isHome) {
      addMetaOnce(
        meta,
        {
          name: "robots",
          content:
            "index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1",
        },
        "name"
      );
      addMetaOnce(
        meta,
        {
          name: "googlebot",
          content:
            "index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1",
        },
        "name"
      );
      addMetaOnce(
        meta,
        { property: "og:locale", content: OG_LOCALE },
        "property"
      );
      addMetaOnce(
        meta,
        { property: "og:type", content: "website" },
        "property"
      );
      addMetaOnce(
        meta,
        { property: "og:site_name", content: SITE_NAME },
        "property"
      );
      addMetaOnce(
        meta,
        { property: "og:title", content: SITE_NAME },
        "property"
      );
      addMetaOnce(
        meta,
        { property: "og:description", content: socialDescription },
        "property"
      );
      addMetaOnce(
        meta,
        { property: "og:url", content: canonicalUrl },
        "property"
      );
      addMetaOnce(
        meta,
        { property: "og:image", content: socialImage },
        "property"
      );
      addMetaOnce(
        meta,
        { property: "og:image:secure_url", content: socialImage },
        "property"
      );
      addMetaOnce(
        meta,
        { property: "og:image:type", content: "image/png" },
        "property"
      );
      addMetaOnce(
        meta,
        { property: "og:image:width", content: "1200" },
        "property"
      );
      addMetaOnce(
        meta,
        { property: "og:image:height", content: "630" },
        "property"
      );
      addMetaOnce(
        meta,
        { name: "twitter:card", content: "summary_large_image" },
        "name"
      );
      addMetaOnce(
        meta,
        { name: "twitter:site", content: TWITTER_SITE },
        "name"
      );
      addMetaOnce(meta, { name: "twitter:title", content: SITE_NAME }, "name");
      addMetaOnce(
        meta,
        { name: "twitter:description", content: socialDescription },
        "name"
      );
      addMetaOnce(meta, { name: "twitter:url", content: canonicalUrl }, "name");
      addMetaOnce(
        meta,
        { name: "twitter:image", content: socialImage },
        "name"
      );

      addHeadOnce(
        head,
        "link",
        {
          rel: "alternate",
          hreflang: SITE_LANGUAGE,
          href: canonicalUrl,
        },
        (attrs) => attrs.rel === "alternate" && attrs.hreflang === SITE_LANGUAGE
      );
      addHeadOnce(
        head,
        "link",
        {
          rel: "alternate",
          hreflang: "x-default",
          href: `${SITE_URL}/`,
        },
        (attrs) => attrs.rel === "alternate" && attrs.hreflang === "x-default"
      );
    }

    addMetaOnce(
      meta,
      { property: "og:image:alt", content: socialAlt },
      "property"
    );
    addMetaOnce(
      meta,
      { name: "twitter:image:alt", content: socialAlt },
      "name"
    );

    if (frontmatter.image === socialImage) {
      addMetaOnce(
        meta,
        { property: "og:image:width", content: "1200" },
        "property"
      );
      addMetaOnce(
        meta,
        { property: "og:image:height", content: "630" },
        "property"
      );
    }

    frontmatter.canonicalUrl = canonicalUrl;

    const breadcrumbJsonLd = buildBreadcrumbJsonLd($page, frontmatter);
    if (breadcrumbJsonLd) {
      structuredData = upsertStructuredData(
        structuredData,
        "breadcrumbs-jsonld",
        breadcrumbJsonLd
      );
    }

    const articleJsonLd = buildArticleJsonLd($page, frontmatter);
    if (articleJsonLd) {
      structuredData = upsertStructuredData(
        structuredData,
        "article-jsonld",
        articleJsonLd
      );
    }

    const organizationJsonLd = buildOrganizationJsonLd($page, frontmatter);
    if (organizationJsonLd) {
      structuredData = upsertStructuredData(
        structuredData,
        "organization-jsonld",
        organizationJsonLd
      );
    }
    const websiteJsonLd = buildWebsiteJsonLd($page, frontmatter);
    if (websiteJsonLd) {
      structuredData = upsertStructuredData(
        structuredData,
        "website-jsonld",
        websiteJsonLd
      );
    }

    const fileLastMod = readFileLastModISO($page.filePath);
    const modifiedISO = pickFirstDate(
      frontmatter.dateModified,
      frontmatter.lastmod,
      frontmatter.lastModified,
      frontmatter.updated_at,
      frontmatter.updatedAt,
      fileLastMod,
      frontmatter.date,
      frontmatter.release_date
    );
    if (modifiedISO) {
      frontmatter.lastmod = modifiedISO;
      frontmatter.dateModified = modifiedISO;
    }

    addHeadOnce(
      head,
      "link",
      { rel: "canonical", href: canonicalUrl },
      (attrs) => attrs.rel === "canonical"
    );
    meta.forEach((entry) => {
      const identifier = entry.name
        ? `name:${entry.name}`
        : `property:${entry.property}`;
      addHeadOnce(
        head,
        "meta",
        entry,
        (attrs) =>
          (attrs.name ? `name:${attrs.name}` : `property:${attrs.property}`) ===
          identifier
      );
    });
    structuredData.forEach((item, index) => {
      const payload =
        item && item.payload && typeof item.payload === "object"
          ? item.payload
          : item;
      if (!payload || typeof payload !== "object") return;
      head.push([
        "script",
        {
          type: "application/ld+json",
          "data-vuepress-jsonld": String(index),
        },
        JSON.stringify(payload).replace(/</g, "\\u003c"),
      ]);
    });

    frontmatter.meta = meta;
    frontmatter.head = head;
    frontmatter.structuredData = structuredData;
    $page.data.frontmatter = frontmatter;
    $page.frontmatter = frontmatter;
  },
});

const sitemapEnhancer = () => ({
  name: "sitemap-enhancer",
  async onGenerated(app) {
    const pages = Array.isArray(app.pages) ? app.pages : [];
    const urls = pages
      .filter((page) => page && page.path && page.path !== "/404.html")
      .filter(
        (page) =>
          !(
            page.frontmatter &&
            Object.prototype.hasOwnProperty.call(page.frontmatter, "sitemap") &&
            page.frontmatter.sitemap === false
          )
      )
      .map((page) => {
        const frontmatter = page.frontmatter || {};
        const fileLastMod = readFileLastModISO(page.filePath);
        const lastmod =
          toISODate(
            pickFirstDate(
              frontmatter.lastmod,
              frontmatter.dateModified,
              frontmatter.lastModified,
              frontmatter.updated_at,
              frontmatter.updatedAt,
              frontmatter.date,
              frontmatter.release_date,
              fileLastMod
            )
          ) || toISODate(new Date());
        return {
          loc: toAbsolutePageUrl(page.path),
          lastmod,
        };
      })
      .sort((a, b) => a.loc.localeCompare(b.loc));

    const lines = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...urls.map(
        (url) =>
          `  <url><loc>${url.loc}</loc><lastmod>${url.lastmod}</lastmod></url>`
      ),
      "</urlset>",
      "",
    ];
    const sitemapXml = lines.join("\n");
    const outDir = app.dir.dest();
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, "sitemap.xml"), sitemapXml, "utf8");
  },
});

const spotlightPickValidation = () => {
  const albums = new Map();
  return {
    name: "spotlight-pick-validation",
    extendsPage(page) {
      const scenes = page.frontmatter?.scenes;
      if (!Array.isArray(scenes) || page.frontmatter.pr || page.frontmatter.exclude) return;
      albums.set(page.path, { path: page.path, scenes: scenes.map((_, index) => ({ number: index + 1 })) });
    },
    onPrepared() {
      const picks = JSON.parse(fs.readFileSync(path.join(__dirname, "data/spotlightPicks.json"), "utf8"));
      validatePicks(picks, [...albums.values()]);
    },
  };
};

const albumSceneDataExtractor = () => ({
  name: "album-scene-data-extractor",
  extendsPage($page) {
    const frontmatter = $page.frontmatter || {};
    if (!Array.isArray(frontmatter.scenes) || !frontmatter.scenes.length) {
      return;
    }
    const relativePath = String($page.path || "")
      .replace(/^\/albums\//, "")
      .replace(/\/$/, "");
    if (!relativePath) return;
    // Start Here can display the reader's estimate without downloading the album.
    if ($page.path === openingEpisodePath) {
      frontmatter.reading_minutes = indexEpisode(frontmatter.scenes).minutes;
    }
    frontmatter.scene_count = frontmatter.scenes.length;
    frontmatter.scene_data_url = `/data/albums/${relativePath}.json`;
    delete frontmatter.scenes;
    $page.data.frontmatter = frontmatter;
    $page.frontmatter = frontmatter;
  },
});

const cleanUrls = () => ({
  name: "clean-urls",
  extendsPageOptions(options, app) {
    if (!options.filePath || options.path) return;
    const relativePath = path.relative(app.dir.source(), options.filePath);
    const parsed = path.parse(relativePath);
    const directory = parsed.dir.split(path.sep).join("/");
    const isReadme = parsed.name.toLowerCase() === "readme";
    const routePath = isReadme
      ? `/${directory}${directory ? "/" : ""}`
      : `/${directory ? `${directory}/` : ""}${parsed.name}/`;
    options.path = routePath.replace(/\/{2,}/g, "/");
  },
});

const legacyPageIndex = () => ({
  name: "legacy-page-index",
  async onPrepared(app) {
    const frontmatterKeys = [
      "audio_narration",
      "date",
      "description",
      "edition",
      "episode",
      "episodeNumber",
      "episode_number",
      "exclude",
      "fullvideo",
      "image",
      "narrated_by",
      "pr",
      "release_date",
      "reading_minutes",
      "scene_count",
      "scene_data_url",
      "starting_turn",
      "title",
    ];
    // Civilization histories have their own directory and are loaded per route.
    // Local lab routes are direct-link previews, never navigation or search entries.
    const pages = app.pages.filter(page => !page.frontmatter.localLab && !page.path.startsWith('/civilizations/')).map((page) => ({
      path: page.path,
      title: page.title,
      frontmatter: Object.fromEntries(
        frontmatterKeys
          .filter((key) => page.frontmatter[key] !== undefined)
          .map((key) => [key, page.frontmatter[key]])
      ),
    }));
    await app.writeTemp(
      "legacyPages.js",
      `export const legacyPages = JSON.parse(${JSON.stringify(
        JSON.stringify(pages)
      )})\n`
    );
  },
});

// Stage future albums without including them in routes or the sitemap.
const albumRoot = path.join(__dirname, '../albums');
const unpublishedAlbums = [
  ...fs.readdirSync(albumRoot).map(name => 'albums/' + name),
  ...fs.readdirSync(path.join(albumRoot, 'pr')).map(name => 'albums/pr/' + name),
].filter(file => !isPublishedAlbum('/' + file + '/')).map(file => '!' + file);

export default defineUserConfig({
  pagePatterns: ['**/*.md', '!.vuepress', '!node_modules', ...unpublishedAlbums],
  title: "Civ Battle Royale",
  description: siteDescription,
  // Keep stable, separate workspaces for development and production builds.
  temp: path.resolve(__dirname, "../../.vuepress-temp", workspaceMode),
  cache: path.resolve(__dirname, ".cache", workspaceMode),
  dest: path.resolve(__dirname, "../../public"),
  shouldPrefetch: false,
  markdown: {
    anchor: false,
  },
  bundler: viteBundler({
    viteOptions: {
      plugins: [exchangeLab(path.resolve(__dirname, "../../.tools/exchange"), () => rankingFields, undefined, undefined, () => seasonSources)],
      define: {
        __CBR_BUILD_ID__: JSON.stringify(buildId),
        __ASSET_VERSION__: JSON.stringify(ASSET_VERSION),
        __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: true,
      },
      build: {
        emptyOutDir: true,
        target: "es2020",
        rollupOptions: {
          output: {
            manualChunks: viteManualChunks,
          },
        },
      },
    },
  }),
  theme: localTheme({
    nav: [
      { text: "About", link: "/archive/what-is-the-civ-battle-royale/" },
      { text: "Albums", link: "/albums/" },
      { text: "Map", link: "/community-tile-map/" },
      { text: "Spotlight", link: "/spotlight/" },
    ],
    logo: "/cbr_logo_color.svg",
    assetVersion: ASSET_VERSION,
    socialImage: DEFAULT_SOCIAL_IMAGE,
    socialImageAlt: DEFAULT_SOCIAL_ALT,
    docsDir: "src",
    serviceWorker: false,
    reactions,
  }),
  plugins: [
    cleanUrls(),
    {
      name: "deployment-version",
      onGenerated(app) {
        fs.writeFileSync(app.dir.dest("version.json"), JSON.stringify({ version: buildId }));
      },
    },
    {
      name: "local-lab-pages",
      async onInitialized(app) {
        if (app.env.isBuild) return;
        for (const [slug, title, layout] of [
          ["my-power-rankings", "My Power Rankings", "MyPowerRankings"],
          ["community-season", "Community Season", "CommunitySeason"],
          ["prediction-market", "Cylinder Exchange", "PredictionMarket"],
        ]) {
          app.pages.push(await createPage(app, {
            path: `/labs/${slug}/`,
            frontmatter: { title, layout, localLab: true, sidebar: false, exclude: true, sitemap: false },
          }));
        }
      },
    },
    {
      name: "season-voting-pages",
      async onInitialized(app) {
        const entries = app.pages.filter(page => page.frontmatter.layout === "VotingLatest");
        for (const season of votingSeasons) {
          for (const entry of entries) {
            const { votingView, title, description, image } = entry.frontmatter;
            app.pages.push(await createPage(app, {
              path: votingPath(season.number, votingView),
              frontmatter: {
                title: season.adminOnly ? 'Voting workspace' : `Season ${season.number}, ${title}`, votingView,
                description: season.adminOnly ? undefined : description,
                image: season.adminOnly ? undefined : image,
                head: [["meta", { name: "robots", content: "noindex,nofollow" }]],
                layout: season.adminOnly ? "VotingAdminWorkspace" : votingView === "hub" ? "VotingHub" : "SeasonVoting",
                results: votingView === "results", election: season.election, seasonNumber: season.number,
                votingBase: votingPath(season.number), votingArchived: season.archive === true, votingAdminOnly: season.adminOnly === true,
                sidebar: false, exclude: true, sitemap: false,
              },
            }));
          }
        }
      },
    },
    {
      name: 'current-show-season',
      extendsPage(page) {
        if (page.frontmatter.layout === 'StartHere') {
          Object.assign(page.frontmatter, {
            image_alt: 'The opening world of Civ Battle Royale ' + activeSeasonLabel,
            description: page.frontmatter.description + ' Start with ' + activeSeasonLabel + ', Episode ' + openingEpisodeNumber + '.',
          });
        }
      },
      async onInitialized(app) {
        const opening = app.pages.find(page => page.path === openingEpisodePath);
        if (!opening?.frontmatter.scene_count || opening.frontmatter.exclude) {
          throw new Error('Missing opening episode: ' + openingEpisodePath);
        }
        for (const { id, title, upcoming } of albumEditions.filter(e => /^s\d+$/.test(e.id))) {
          const path = '/albums/' + id + '/';
          if (app.pages.some(page => page.path === path)) continue;
          app.pages.push(await createPage(app, { path, frontmatter: {
            title, layout: 'SeasonArchive', archiveEdition: id,
            description: upcoming ? 'Voting and episode updates for ' + title + ' of Civ Battle Royale.'
              : 'Episodes and competitors from ' + title + ' of Civ Battle Royale.',
            exclude: true, sidebar: false,
          } }));
        }
      },
    },
    civilizationPages(workspaceMode === "dev" ? rememberFields : undefined,
      workspaceMode === "dev" ? profiles => { seasonSources.official = rankingRounds(profiles); } : undefined),
    socialMetaEnhancer(),
    spotlightPickValidation(),
    albumSceneDataExtractor(),
    legacyPageIndex(),
    sitemapEnhancer(),
  ],
  head: [
    ["script", {}, themeHeadScript],
    ["script", {}, spoilerHeadScript],
    [
      "link",
      {
        rel: "apple-touch-icon",
        sizes: "180x180",
        href: versionedAsset("/apple-touch-icon.png"),
      },
    ],
    ["link", { rel: "icon", sizes: "32x32", href: versionedAsset("/favicon-32x32.png") }],
    ["link", { rel: "icon", sizes: "16x16", href: versionedAsset("/favicon-16x16.png") }],
    ["link", { rel: "mask-icon", href: versionedAsset("/safari-pinned-tab2.svg"), color: "#FFBF46" }],
    ["link", { rel: "manifest", href: versionedAsset("/manifest.json") }],
    ["meta", { name: "msapplication-config", content: versionedAsset("/browserconfig.xml") }],
    ["meta", { name: "msapplication-TileColor", content: "#FFBF46" }],
    ["meta", { name: "theme-color", content: "#FFBF46" }],
  ],
});
