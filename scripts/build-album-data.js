const fs = require("fs");
const { isPublishedAlbum } = require("../src/shared/seasons.mjs");
const { spotlightIndexes } = require("../src/.vuepress/theme/components/spotlight/spotlightModel.mjs");
const path = require("path");
const { createHash } = require("node:crypto");
const { albumSeason, sceneSearchPayload } = require("../src/.vuepress/theme/components/nav/search/sceneSearch.mjs");
const { narrationPreview } = require("../src/.vuepress/theme/components/spotlight/spotlightPresentation.mjs");
const { sceneReference } = require("../src/shared/episode.mjs");
const { seasonFiveEpisode } = require("../src/.vuepress/theme/components/nav/search/historySearch.mjs");
const { historyAlbum, historyVocabulary } = require("./season5-history.mjs");
const yamlFront = require("yaml-front-matter");

const ROOT = path.resolve(__dirname, "..");
const ALBUMS_DIR = path.join(ROOT, "src", "albums");
const OUTPUT_DIR = path.join(
  ROOT,
  "src",
  ".vuepress",
  "public",
  "data",
  "albums"
);

function listMarkdownFiles(directory) {
  return fs
    .readdirSync(directory, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name, "en"))
    .flatMap((entry) => {
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        return listMarkdownFiles(fullPath);
      }
      return /\.md$/i.test(entry.name) ? [fullPath] : [];
    });
}

function normalizeRoute(relativeFile) {
  const stem = relativeFile.replace(/\\/g, "/").replace(/\.md$/i, "");
  return `/albums/${stem}/`;
}

function stripHtml(value) {
  return String(value || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanMetadata(frontmatter, route, dataUrl, count) {
  const keys = [
    "title",
    "edition",
    "pr",
    "release_date",
    "date",
    "narrated_by",
    "image",
    "description",
    "exclude",
    "episode_number",
  ];
  const metadata = { path: route, scene_count: count, scene_data_url: dataUrl };
  keys.forEach((key) => {
    if (frontmatter[key] !== undefined && frontmatter[key] !== null) {
      metadata[key] = frontmatter[key];
    }
  });
  return metadata;
}

function removeStaleJsonFiles(directory, expectedFiles) {
  if (!fs.existsSync(directory)) return;
  fs.readdirSync(directory, { withFileTypes: true }).forEach((entry) => {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      removeStaleJsonFiles(fullPath, expectedFiles);
      if (!fs.readdirSync(fullPath).length) fs.rmdirSync(fullPath);
      return;
    }
    if (/\.json$/i.test(entry.name) && !expectedFiles.has(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  });
}

function run() {
  const files = listMarkdownFiles(ALBUMS_DIR);
  const catalog = [];
  const sceneAlbums = [];
  const narrationAlbums = new Map();
  const historyAlbums = [];
  const excerpts = new Map();
  const expectedFiles = new Set();
  let sceneTotal = 0;

  files.forEach((filePath) => {
    const relativeFile = path.relative(ALBUMS_DIR, filePath);
    const route = normalizeRoute(relativeFile);
    if (!isPublishedAlbum(route)) return;
    const frontmatter = yamlFront.loadFront(fs.readFileSync(filePath, "utf8"));
    const scenes = Array.isArray(frontmatter.scenes) ? frontmatter.scenes : [];
    if (!scenes.length) return;

    const relativeJson = relativeFile.replace(/\.md$/i, ".json");
    const outputPath = path.join(OUTPUT_DIR, relativeJson);
    const dataUrl = `/data/albums/${relativeJson.replace(/\\/g, "/")}`;
    const title = String(frontmatter.title || path.basename(relativeFile, ".md"));
    const sortDateValue = new Date(
      frontmatter.date || frontmatter.release_date || 0
    ).getTime();
    const sortDate = Number.isFinite(sortDateValue) ? sortDateValue : 0;
    const subtitle = [
      frontmatter.edition,
      frontmatter.release_date,
      frontmatter.narrated_by,
    ]
      .filter(Boolean)
      .map(String)
      .join(" · ");

    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(
      outputPath,
      `${JSON.stringify({ version: 1, path: route, scenes })}\n`,
      "utf8"
    );
    expectedFiles.add(outputPath);
    sceneTotal += scenes.length;
    catalog.push(cleanMetadata(frontmatter, route, dataUrl, scenes.length));
    sceneAlbums.push({
      path: route,
      title,
      subtitle,
      sortDate,
      scenes: scenes.map((scene, index) => ({
        ...sceneReference(scene, index),
        previewUrl: String(scene.slide_url || scene.slide_svg || "").trim(),
      })),
    });
    excerpts.set(route, scenes.map(scene => narrationPreview(scene.narration)));
    const metadata = { path: route, title, subtitle, sortDate };
    const narrationAlbum = {
      ...metadata,
      scenes: scenes.map((scene, i) => ({
        ...sceneReference(scene, i),
        narration: stripHtml(scene.narration),
      })),
    };
    // Keep the rankings-only scope while including the matching rankings in
    // each season. Season search never has to download the entire PR archive.
    const edition = relativeFile.split(path.sep)[0];
    const scopes = edition === 'pr' ? ['pr', albumSeason(route)] : [edition];
    for (const scope of scopes.filter(Boolean)) {
      if (!narrationAlbums.has(scope)) narrationAlbums.set(scope, []);
      narrationAlbums.get(scope).push(narrationAlbum);
    }
    const episode = seasonFiveEpisode(route);
    if (episode !== null && !frontmatter.exclude) {
      historyAlbums.push({ episode, album: historyAlbum(metadata, episode, scenes) });
    }
  });

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const indexPath = path.join(OUTPUT_DIR, "index.json");
  const sceneIndexPath = path.join(OUTPUT_DIR, "scene-index.json");
  expectedFiles.add(indexPath);
  expectedFiles.add(sceneIndexPath);
  catalog.sort((a, b) => a.path.localeCompare(b.path, "en"));
  sceneAlbums.sort((a, b) => a.path.localeCompare(b.path, "en"));
  const spotlight = {};
  fs.mkdirSync(path.join(OUTPUT_DIR, "spotlight"), { recursive: true });
  for (const [season, albums] of spotlightIndexes(sceneAlbums, { includePersonal: true })) {
    const previews = albums.map(album => ({ ...album, scenes: album.scenes.map((scene, index) =>
      ({ ...scene, excerpt: excerpts.get(album.path)[index] })) }));
    const data = JSON.stringify({ version: 1, albums: previews });
    const hash = createHash("sha256").update(data).digest("hex").slice(0, 20);
    spotlight[season] = `spotlight/${season}-${hash}.json`;
    const file = path.join(OUTPUT_DIR, spotlight[season]);
    fs.writeFileSync(file, data);
    expectedFiles.add(file);
  }
  fs.writeFileSync(
    indexPath,
    `${JSON.stringify({ version: 1, albums: catalog, spotlight })}\n`,
    "utf8"
  );
  fs.writeFileSync(
    sceneIndexPath,
    `${JSON.stringify({ version: 1, albums: sceneAlbums })}\n`,
    "utf8"
  );
  const searchData = `${JSON.stringify(sceneSearchPayload(sceneAlbums))}\n`;
  const searchHash = createHash("sha256").update(searchData).digest("hex").slice(0, 20);
  const searchFile = path.join(OUTPUT_DIR, "search", `${searchHash}.json`);
  const searchManifest = path.join(OUTPUT_DIR, "search-manifest.json");
  fs.mkdirSync(path.dirname(searchFile), { recursive: true });
  fs.writeFileSync(searchFile, searchData, "utf8");
  const narration = {};
  for (const [edition, albums] of narrationAlbums) {
    const data = JSON.stringify({ version: 1, albums });
    const hash = createHash("sha256").update(data).digest("hex").slice(0, 20);
    narration[edition] = `search/${hash}.json`;
    const file = path.join(OUTPUT_DIR, narration[edition]);
    fs.writeFileSync(file, data);
    expectedFiles.add(file);
  }
  const history = { vocabulary: historyVocabulary, episodes: [] };
  for (const { episode, album } of historyAlbums) {
    const data = JSON.stringify({ version: 1, albums: [album] });
    const hash = createHash("sha256").update(data).digest("hex").slice(0, 20);
    const url = `search/history-${hash}.json`;
    const file = path.join(OUTPUT_DIR, url);
    fs.writeFileSync(file, data);
    expectedFiles.add(file);
    history.episodes.push({ episode, path: album.path, url });
  }
  history.episodes.sort((a, b) => a.episode - b.episode);
  fs.writeFileSync(searchManifest, `${JSON.stringify({ version: 1, narration, history, url: `search/${searchHash}.json` })}\n`, "utf8");
  expectedFiles.add(searchFile);
  expectedFiles.add(searchManifest);
  removeStaleJsonFiles(OUTPUT_DIR, expectedFiles);

  const bytes = Array.from(expectedFiles).reduce(
    (total, filePath) => total + fs.statSync(filePath).size,
    0
  );
  console.log(
    `Generated ${catalog.length} album files with ${sceneTotal} scenes (${(
      bytes /
      1024 /
      1024
    ).toFixed(2)} MB).`
  );
}

run();
