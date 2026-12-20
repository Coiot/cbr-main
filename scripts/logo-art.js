// Rasterizers don't reliably apply SVG viewport media queries. Use the same
// artwork as the browser, selected for the final display size of the mark.
const fs = require("node:fs");
const path = require("node:path");

const logo = fs.readFileSync(path.join(__dirname, "../src/.vuepress/public/cbr_logo_color.svg"), "utf8");
const viewBox = logo.match(/viewBox="[^"]+"/)[0];

function logoSvg(layer) {
  const group = logo.match(new RegExp('^  <g class="cbr-' + layer + '"[^>]*>\\n([\\s\\S]*?)^  </g>', 'm'));
  if (!group) throw new Error("Missing logo layer: " + layer);
  return '<svg xmlns="http://www.w3.org/2000/svg" ' + viewBox + '>\n' + group[1] + '</svg>\n';
}

module.exports = { logoSvg };
