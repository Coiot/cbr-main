const fs = require("node:fs/promises");
const path = require("node:path");
const sharp = require("sharp");
const frontMatter = require("yaml-front-matter");
const { buildCardSvg } = require("./social-card-layout");

async function buildVotingCards() {
  const src = path.resolve(__dirname, "../src");
  const publicDir = path.join(src, ".vuepress/public");
  const map = await sharp(path.join(publicDir, "voting/s5/final-terrain.webp"))
    .resize(1200, 558, { fit: "cover" }).jpeg().toBuffer();

  for (const folder of ["", "hub", "results"]) {
    const page = await fs.readFile(path.join(src, "voting", folder, "README.md"), "utf8");
    const { title, image } = frontMatter.loadFront(page);
    const svg = buildCardSvg({
      title, season: "Community Voting", date: "", brand: "Civ Battle Royale",
      domain: "civbattleroyale.tv", width: 1200, height: 630, padding: 50,
      accent: "#ffbf46", imageData: "data:image/jpeg;base64," + map.toString("base64"),
    });
    const file = path.join(publicDir, image);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await sharp(Buffer.from(svg)).png({ palette: true }).toFile(file);
  }
}

buildVotingCards().catch(error => { console.error(error); process.exitCode = 1; });
