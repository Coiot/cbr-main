// Shape once with the website font and draw the same outlines in both SVG and PNG.
const fontkit = require("fontkit");
const path = require("node:path");

const publicDir = path.join(__dirname, "../src/.vuepress/public");
const font = fontkit.openSync(
  process.env.SOCIAL_CARD_FONT_FILE || path.join(publicDir, "fonts/Futura.woff2")
);
const { logoSvg } = require("./logo-art");
const logoData = artwork => "data:image/svg+xml;base64," + Buffer.from(artwork).toString("base64");
const masterLogo = logoSvg("master");
const logoBackground = masterLogo.match(/<rect[^>]*\bfill="([^"]+)"/)[1];
const headerLogo = logoData(logoSvg("nav"));
const largeLogo = logoData(masterLogo);

function xml(text) {
  return String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function typography() {
  const runs = new Map(), glyphs = new Map();
  function shape(text) {
    if (!runs.has(text)) runs.set(text, font.layout(text));
    return runs.get(text);
  }
  function measure(text, size) {
    const run = shape(text);
    return (Math.max(run.advanceWidth, run.bbox.maxX) - Math.min(0, run.bbox.minX)) * size / font.unitsPerEm;
  }
  function wrap(text, size, width) {
    const lines = [];
    let current = "";
    for (const word of text.split(/\s+/u)) {
      const candidate = current ? current + " " + word : word;
      if (measure(candidate, size) <= width) { current = candidate; continue; }
      if (current) lines.push(current);
      current = word;
      if (measure(word, size) <= width) continue;
      current = "";
      for (const { segment } of new Intl.Segmenter().segment(word)) {
        if (current && measure(current + segment, size) > width) {
          lines.push(current);
          current = "";
        }
        current += segment;
      }
    }
    if (current) lines.push(current);
    return lines;
  }
  function fit(text, box, preferred) {
    // Try whole-word layouts first. Split an oversized word only at smaller sizes.
    let best;
    for (let size = preferred; size >= 1; size--) {
      if (best && size < best.size * .84) break;
      if (size > 35 && text.split(/\s+/u).some(word => measure(word, size) > box.width)) continue;
      const lines = wrap(text, size, box.width);
      const scale = size / font.unitsPerEm;
      const ascent = Math.max(...lines.map(line => shape(line).bbox.maxY)) * scale;
      const descent = -Math.min(...lines.map(line => shape(line).bbox.minY)) * scale;
      const step = Math.max(size * 1.06, ascent + descent + size * 0.08);
      const height = ascent + descent + step * (lines.length - 1);
      if (height <= box.height && lines.every(line => measure(line, size) <= box.width)) {
        if (!best || lines.length < best.lines.length) best = { lines, size, ascent, height, step };
        if (lines.length === 1) break;
      }
    }
    if (best) return best;
    throw new Error("Social card title cannot fit: " + text);
  }
  function draw(text, x, baseline, size, color, maxWidth, bold = false) {
    if (!text) return "";
    const run = shape(text);
    const scale = Math.min(size, size * maxWidth / measure(text, size)) / font.unitsPerEm;
    let pen = -Math.min(0, run.bbox.minX);
    const uses = run.glyphs.map((glyph, i) => {
      if (!glyphs.has(glyph.id)) glyphs.set(glyph.id, glyph.path.toSVG());
      const pos = run.positions[i];
      const use = '<use xlink:href="#glyph' + glyph.id + '" x="' + (pen + pos.xOffset) + '" y="' + pos.yOffset + '"/>';
      pen += pos.xAdvance;
      return use;
    });
    return '<g fill="' + color + '" ' + (bold ? 'stroke="' + color + '" stroke-width="23" stroke-linejoin="round" ' : '') +
      'transform="translate(' + x + ' ' + baseline + ') scale(' + scale + ' ' + -scale + ')">' + uses.join("") + '</g>';
  }
  function definitions() {
    return Array.from(glyphs, ([id, d]) => '<path id="glyph' + id + '" d="' + d + '"/>').join("");
  }
  return { fit, draw, definitions, measure };
}

function buildCardSvg({ title, season, date, imageData, homepage, siteCard, width, height, padding, accent, brand, kicker, domain }) {
  // Work in a 630-unit-high canvas so all spacing scales with the output.
  const w = width * 630 / height;
  const p = Math.min(padding * 630 / height, w * .065, 58);
  const type = typography();
  const episode = title.match(/^(Episode\s+[\d.]+)\s*[:–—-]\s*(.+)$/iu);
  const heading = (episode ? episode[2] : title).trim();
  const label = [season.replace(/^S(\d+)$/i, "Season $1"), episode?.[1]].filter(Boolean).join("   /   ").toUpperCase();
  const panel = w * .585;
  const textWidth = panel - p * 1.6;
  const titleBox = { width: textWidth - 2, height: 276 };
  const layout = type.fit(heading, titleBox, Number(process.env.SOCIAL_CARD_TITLE_SIZE) || 82);
  const titleTop = (siteCard ? 291 : 315) - (layout.height - 35) / 2;
  const logoSize = 46;
  const brandX = p + logoSize + 14;
  const text = [
    siteCard ? "" : type.draw(brand, brandX, 78, 30, "#fff7e9", Math.max(1, panel - brandX - p), true),
    type.draw(label, p, titleTop - 28, 23, accent, textWidth, true),
    ...layout.lines.map((line, i) => type.draw(line, p, titleTop + layout.ascent + i * layout.step, layout.size, "#fff9ed", textWidth, true)),
    type.draw(date, p, 600, 26, "#eadfce", w * .43),
  ];
  const domainSize = Math.min(23, 23 * w * .43 / type.measure(domain, 23));
  text.push(type.draw(domain, w - p - type.measure(domain, domainSize), 599, domainSize, "#eadfce", w * .43));
  let kickerPlate = "";
  if (homepage && kicker) {
    const size = Math.min(21, 21 * w * .28 / type.measure(kicker, 21));
    const x = w - p - type.measure(kicker, size);
    kickerPlate = `<rect x="${x - 12}" y="48" width="${w - p - x + 24}" height="39" rx="3" fill="#191714"/>`;
    text.push(type.draw(kicker, x, 75, size, "#fff9ed", w * .28, true));
  }
  const image = (href, x, y, iw, ih, mode) =>
    '<image xlink:href="' + href + '" x="' + x + '" y="' + y + '" width="' + iw + '" height="' + ih + '" preserveAspectRatio="xMidYMid ' + mode + '"/>';
  const artWidth = w - panel;
  const emblemSize = Math.min(440, Math.round(artWidth * .87));
  const emblemX = w - artWidth * .46 - emblemSize / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${w} 630" role="img" aria-labelledby="description">
  <title id="description">${xml([brand, season, title, date].filter(Boolean).join(", "))}</title>
  <defs>${type.definitions()}
    ${imageData ? `<g id="art">${image(imageData,0,0,w,558,"slice")}</g>` : ""}
    <clipPath id="window"><path d="M${panel + 78} 0 H${w} V558 H${panel - 8}Z"/></clipPath>
    <linearGradient id="shade"><stop stop-color="#13110e" stop-opacity=".98"/><stop offset=".75" stop-color="#181511" stop-opacity=".94"/><stop offset="1" stop-color="#211c15" stop-opacity=".92"/></linearGradient>
    <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#100f0d" stop-opacity=".72"/><stop offset="1" stop-color="#100f0d" stop-opacity="0"/></linearGradient>
  </defs>
  <rect width="${w}" height="630" fill="#392e20"/>
  ${imageData ? `<use xlink:href="#art"/><g clip-path="url(#window)"><use xlink:href="#art" x="${panel / 2}"/></g>` : ""}
  <rect width="${w}" height="170" fill="url(#sky)"/>
  ${imageData ? "" : `<g clip-path="url(#window)">
    <rect width="${w}" height="558" fill="${logoBackground}"/>
    ${image(largeLogo, emblemX, (558 - emblemSize) / 2, emblemSize, emblemSize, "meet")}
  </g>`}
  <path d="M0 0 H${panel + 78} L${panel - 8} 558 H0Z" fill="url(#shade)"/>
  <path d="M${panel + 78} 0 L${panel - 8} 558" stroke="${accent}" stroke-opacity=".65" stroke-width="2"/>
  ${siteCard ? "" : image(headerLogo,p,45,logoSize,logoSize,"meet")}
  <rect y="558" width="${w}" height="72" fill="#191714"/>
  <path d="M0 558 H${w}" stroke="#86734f"/>
  ${kickerPlate}
  ${text.join("\n")}
</svg>`;
}

module.exports = { buildCardSvg, typography };
