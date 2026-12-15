/* eslint-disable no-console */
const fs = require("fs");
const { isPublishedAlbum } = require("../src/shared/seasons.mjs");
const path = require("path");
const http = require("http");
const https = require("https");
const yamlFrontMatter = require("yaml-front-matter");

const ROOT_DIR = path.join(__dirname, "..");
const ALBUMS_DIR = path.join(ROOT_DIR, "src/albums");
const PUBLIC_DIR = path.join(ROOT_DIR, "src/.vuepress/public");

const OUTPUT_PATH =
  process.env.SOCIAL_CARD_OUTPUT || path.join(PUBLIC_DIR, "social-card.svg");
const OUTPUT_PNG_PATH =
  process.env.SOCIAL_CARD_OUTPUT_PNG ||
  path.join(PUBLIC_DIR, "social-card.png");
const EPISODE_CARD_DIR =
  process.env.SOCIAL_CARD_EPISODE_DIR ||
  path.join(PUBLIC_DIR, "social/episodes");
const EPISODE_CARD_LIMIT = Number.parseInt(
  process.env.SOCIAL_CARD_EPISODE_LIMIT || "3",
  10
);
const WIDTH = Number.parseInt(process.env.SOCIAL_CARD_WIDTH || "1200", 10);
const HEIGHT = Number.parseInt(process.env.SOCIAL_CARD_HEIGHT || "630", 10);
const PADDING = Number.parseInt(process.env.SOCIAL_CARD_PADDING || "50", 10);
const ACCENT = process.env.SOCIAL_CARD_ACCENT || "#ffbf46";

const SITE_TITLE =
  process.env.SOCIAL_CARD_SITE_TITLE || "Civ Battle Royale";
const KICKER = process.env.SOCIAL_CARD_KICKER || "Latest Episode";
const SITE_URL = process.env.SOCIAL_CARD_SITE_URL || "civbattleroyale.tv";
const sharp = require("sharp");
const { buildCardSvg } = require("./social-card-layout");

function walkMarkdown(dir) {
  if (!fs.existsSync(dir)) {
    return [];
  }
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  entries.forEach((entry) => {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkMarkdown(fullPath));
      return;
    }
    if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) {
      files.push(fullPath);
    }
  });
  return files;
}

function isSeasonAlbum(filePath) {
  const relative = path.relative(ALBUMS_DIR, filePath);
  const [top] = relative.split(path.sep);
  return /^s\d+/i.test(top || "");
}

function parseEpisode(filePath) {
  let frontmatter;
  try {
    frontmatter = yamlFrontMatter.loadFront(fs.readFileSync(filePath, "utf8"));
  } catch (error) {
    return null;
  }
  if (!frontmatter || !frontmatter.title) {
    return null;
  }
  const dateValue = frontmatter.date || frontmatter.release_date || "";
  const timestamp = Date.parse(dateValue);
  if (!Number.isFinite(timestamp)) {
    return null;
  }
  const image =
    frontmatter.image ||
    (Array.isArray(frontmatter.scenes) && frontmatter.scenes.length
      ? frontmatter.scenes[0].slide_url
      : "");
  return {
    filePath,
    title: frontmatter.title,
    edition: frontmatter.edition || "",
    release_date: frontmatter.release_date || "",
    image: image || "",
    timestamp,
  };
}

function fetchBuffer(url, redirectCount = 0) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith("https") ? https : http;
    client
      .get(url, (response) => {
        if (
          response.statusCode &&
          response.statusCode >= 300 &&
          response.statusCode < 400 &&
          response.headers.location &&
          redirectCount < 5
        ) {
          const nextUrl = response.headers.location.startsWith("http")
            ? response.headers.location
            : new URL(response.headers.location, url).toString();
          response.resume();
          fetchBuffer(nextUrl, redirectCount + 1)
            .then(resolve)
            .catch(reject);
          return;
        }
        if (!response.statusCode || response.statusCode >= 400) {
          reject(
            new Error(
              `Failed to fetch ${url} (status ${response.statusCode || "?"})`
            )
          );
          response.resume();
          return;
        }
        const chunks = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () => {
          resolve({
            buffer: Buffer.concat(chunks),
            contentType: response.headers["content-type"],
          });
        });
      })
      .setTimeout(15000, function () { this.destroy(new Error("Cover image request timed out.")); })
      .on("error", reject);
  });
}

async function loadImageData(source) {
  if (!source) return "";
  const buffer = /^https?:\/\//i.test(source)
    ? (await fetchBuffer(source)).buffer
    : await fs.promises.readFile(source.startsWith("/") ? path.join(PUBLIC_DIR, source) : source);
  const artwork = await sharp(buffer).rotate().resize(WIDTH, Math.round(HEIGHT * 558 / 630), {
    fit: "cover", position: "centre",
  }).jpeg({ quality: 87, mozjpeg: true }).toBuffer();
  return "data:image/jpeg;base64," + artwork.toString("base64");
}

function writeChanged(destination, data) {
  const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data);
  if (fs.existsSync(destination) && fs.readFileSync(destination).equals(buffer)) return;
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, buffer);
  console.log("Wrote " + path.relative(ROOT_DIR, destination));
}

function toEpisodeSlug(filePath) {
  const relative = path.relative(ALBUMS_DIR, filePath);
  const noExt = relative.replace(path.extname(relative), "");
  return noExt.split(path.sep).join("-").toLowerCase();
}

function renderPng(svg) {
  return sharp(Buffer.from(svg)).png({ palette: true, dither: 0.55, effort: 4 }).toBuffer();
}

async function buildSocialCard() {
  const published = walkMarkdown(ALBUMS_DIR).filter(file =>
    isPublishedAlbum('/albums/' + path.relative(ALBUMS_DIR, file).split(path.sep).join('/')));
  const allAlbums = published
    .filter(file => path.basename(file).toLowerCase() !== "readme.md")
    .map(parseEpisode).filter(Boolean).sort((a, b) => b.timestamp - a.timestamp);
  const episodes = allAlbums.filter(album => isSeasonAlbum(album.filePath));
  const covers = new Map();
  function coverFor(album) {
    if (!covers.has(album.image)) covers.set(album.image, loadImageData(album.image));
    return covers.get(album.image);
  }
  const defaults = { width: 1200, height: 630, padding: 50, accent: ACCENT, brand: SITE_TITLE, domain: SITE_URL };
  const site = buildCardSvg({ ...defaults, title: "Civ Battle Royale", season: "Civilization V", date: "" });
  writeChanged(path.join(PUBLIC_DIR, "social/site.png"), await renderPng(site));

  const indexes = published.filter(file => path.basename(file).toLowerCase() === "readme.md");
  for (const file of indexes) {
    const index = yamlFrontMatter.loadFront(fs.readFileSync(file, "utf8"));
    if (!index.image?.startsWith("/social/archive")) continue;
    const album = allAlbums.find(item => item.image && item.filePath.startsWith(path.dirname(file) + path.sep));
    if (!album) continue;
    const destination = path.join(PUBLIC_DIR, index.image);
    let imageData;
    try {
      imageData = await coverFor(album);
    } catch (error) {
      if (!fs.existsSync(destination)) throw error;
      console.warn("Keeping existing archive card for " + index.title + ": " + error.message);
      continue;
    }
    const svg = buildCardSvg({ ...defaults, title: file === path.join(ALBUMS_DIR, "README.md") ? "Episode Archive" : index.title,
      season: "Album Archive", date: "", imageData });
    writeChanged(destination, await renderPng(svg));
  }
  const latest = episodes[0];
  const selected = episodes.slice(0, Math.max(0, EPISODE_CARD_LIMIT));
  // The homepage still features the latest release when episode generation is disabled.
  for (const episode of selected.length ? selected : [latest]) {
    let imageData = "";
    try {
      imageData = episode ? await coverFor(episode) : "";
    } catch (error) {
      console.warn("Cover unavailable for " + episode.title + ": " + error.message);
    }
    const data = {
      title: episode?.title || SITE_TITLE, season: episode?.edition || "",
      date: String(episode?.release_date || "").replace(/\b0(\d),/, "$1,"),
      imageData, width: WIDTH, height: HEIGHT, padding: PADDING, accent: ACCENT,
      brand: SITE_TITLE, kicker: KICKER, domain: SITE_URL,
    };
    if (episode === latest && (imageData || !fs.existsSync(OUTPUT_PNG_PATH) || !fs.existsSync(OUTPUT_PATH))) {
      const svg = buildCardSvg({ ...data, homepage: true });
      const png = await renderPng(svg);
      writeChanged(OUTPUT_PATH, svg);
      writeChanged(OUTPUT_PNG_PATH, png);
    }
    if (episode && selected.length && (imageData || !fs.existsSync(path.join(EPISODE_CARD_DIR, toEpisodeSlug(episode.filePath) + ".png")))) {
      const svg = buildCardSvg(data);
      const png = await renderPng(svg);
      writeChanged(path.join(EPISODE_CARD_DIR, toEpisodeSlug(episode.filePath) + ".png"), png);
    }
  }
}

buildSocialCard().catch(error => { console.error(error); process.exitCode = 1; });
