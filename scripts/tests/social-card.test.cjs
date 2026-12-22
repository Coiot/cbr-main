const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildCardSvg, typography } = require("../social-card-layout");
const { logoSvg } = require("../logo-art");

test("episode titles wrap within the measured title area without losing words", () => {
  const type = typography();
  const box = { width: 620, height: 276 };
  const titles = [
    "Wastelands of Snow and Fallout",
    "Tippu Tip’s Tip-Top Tin Pot Pit and Other Twisted Tales",
    "Smoke in the Countryside and Debris in the Ocean; Everyone hates White-and-Green Civs",
    "W".repeat(100),
  ];
  for (const title of titles) {
    const layout = type.fit(title, box, 82);
    assert.equal(layout.lines.join("").replaceAll(" ", ""), title.replaceAll(" ", ""));
    assert.ok(layout.height <= box.height);
    for (const line of layout.lines) assert.ok(type.measure(line, layout.size) <= box.width);
    if (title === titles[0]) assert.equal(layout.lines.length, 2);
  }
});

test("social cards use fixed logo artwork for the header and large fallback", () => {
  const svg = buildCardSvg({
    title: "Civ Battle Royale", season: "Civilization V", date: "",
    brand: "Civ Battle Royale", domain: "civbattleroyale.tv",
    width: 1200, height: 630, padding: 50, accent: "#ffbf46",
  });
  const logos = [...svg.matchAll(/data:image\/svg\+xml;base64,([^"]+)"[^>]* width="(\d+)"/g)];
  assert.equal(logos.length, 2);
  for (const [, encoded, width] of logos) {
    const artwork = Buffer.from(encoded, "base64").toString("utf8");
    assert.equal(artwork, logoSvg(width === "46" ? "nav" : "master"));
    assert.doesNotMatch(artwork, /@media|display="none"/);
  }
});
