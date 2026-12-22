// Regenerate the static assets from the responsive color SVG with npm run build:logos.
const fs = require("node:fs/promises");
const path = require("node:path");
const sharp = require("sharp");
const { logoSvg } = require("./logo-art");

const site = path.resolve(__dirname, "../src/.vuepress/public");
const community = path.resolve(__dirname, "../src/.vuepress/theme/assets");

function png(svg, size) {
  // Supersample diagonal lines, especially at 16 and 32 px.
  const scaled = svg.replace("<svg ", `<svg width="${size * 4}" height="${size * 4}" `);
  return sharp(Buffer.from(scaled)).resize(size, size).png({ compressionLevel: 9 }).toBuffer();
}

function ico(frames) {
  // Each 16-byte directory entry points to one complete 32-bit PNG.
  const directory = Buffer.alloc(6 + 16 * frames.length);
  directory.writeUInt16LE(1, 2);
  directory.writeUInt16LE(frames.length, 4);
  let offset = directory.length;
  for (const [index, { size, data }] of frames.entries()) {
    const start = 6 + 16 * index;
    directory[start] = directory[start + 1] = size;
    directory.writeUInt16LE(1, start + 4);
    directory.writeUInt16LE(32, start + 6);
    directory.writeUInt32LE(data.length, start + 8);
    directory.writeUInt32LE(offset, start + 12);
    offset += data.length;
  }
  return Buffer.concat([directory, ...frames.map(frame => frame.data)]);
}

// Punch the light artwork out of the hexagon so it works on any background.
function monochrome() {
  const mask = logoSvg("nav").split("\n").slice(2, -2).join("\n")
    .replaceAll(/fill="(#[a-f0-9]+)"/g, (_, color) => color === "#080a0f" ? 'fill="white"' : 'fill="black"');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-150 -150 300 300" role="img">
  <title>Civ Battle Royale</title>
  <mask id="badge" maskUnits="userSpaceOnUse" x="-150" y="-150" width="300" height="300">
${mask}
  </mask>
  <rect x="-150" y="-150" width="300" height="300" fill="black" mask="url(#badge)"/>
</svg>
`;
}

// The pinned tab uses the 16 px symbol as a single black compound path.
function pinnedTab() {
  const symbol = logoSvg("symbol");
  const outer = symbol.match(/<path [^>]*d="([^"]+)"/)[1];
  const hex = symbol.match(/<path fill="#ffffff" d="([^"]+)"/)[1];
  const holes = [0, 120, -120].map(degrees => {
    const angle = degrees * Math.PI / 180;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    return hex.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x, y) =>
      (x * cos - y * sin).toFixed(3) + " " + (x * sin + y * cos).toFixed(3));
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-150 -150 300 300">
  <title>Civ Battle Royale</title>
  <path fill="#000" fill-rule="evenodd" d="${outer}${holes.join("")}"/>
</svg>
`;
}

// Preserve the Discord community's Progress Pride flag behind the badge.
function discordLogo() {
  const stripes = ["#fa1e28", "#f48f1b", "#fbfb04", "#0cb310", "#011992", "#720185"];
  const chevrons = ["#080809", "#5e3919", "#79d3e8", "#faadc4", "#f6f3f1"];
  const flag = [
    ...stripes.map((color, i) => `<rect x="-150" y="${i * 50 - 150}" width="300" height="50" fill="${color}"/>`),
    ...chevrons.map((color, i) => `<path d="M-275 -150 H${-63 - i * 43} l160 150 -160 150 H-275Z" fill="${color}"/>`),
  ];
  return logoSvg("nav").replace(/<rect [^>]*\/>/, flag.join("\n"));
}

async function build() {
  const write = (file, data) => fs.writeFile(path.join(site, file), data);
  const nav = logoSvg("nav");
  const frames = [];
  for (const [size, layer] of [[48, "nav"], [32, "compact"], [16, "symbol"]]) {
    const data = await png(logoSvg(layer), size);
    frames.push({ size, data });
    if (size < 48) await write(`favicon-${size}x${size}.png`, data);
  }
  await write("favicon.ico", ico(frames));
  await write("cbr_logo.svg", monochrome());
  await write("safari-pinned-tab2.svg", pinnedTab());
  // High-density app icons and community avatars are displayed at header size.
  for (const size of [192, 512]) {
    await write(`android-chrome-${size}x${size}.png`, await png(nav, size));
  }
  await write("apple-touch-icon.png", await png(nav, 180));
  await write("mstile-150x150.png", await png(logoSvg("master"), 150));
  await fs.writeFile(path.join(community, "cbr-reddit.png"), await png(nav, 256));
  await fs.writeFile(path.join(community, "cbr-discord.png"), await png(discordLogo(), 128));
}

build().catch(error => { console.error(error); process.exitCode = 1; });
