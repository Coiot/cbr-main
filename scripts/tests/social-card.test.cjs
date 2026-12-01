const { test } = require("node:test");
const assert = require("node:assert/strict");
const { typography } = require("../social-card-layout");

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
