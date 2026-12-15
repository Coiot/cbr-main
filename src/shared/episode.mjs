// Episode labels also support decimal installments such as 12.5.
export const normalizeEpisodeNumber = (value) => {
  if (value === null || value === undefined) {
    return "";
  }
  const raw = String(value).trim();
  if (!raw) {
    return "";
  }
  if (raw.includes(".")) {
    const numeric = Number.parseFloat(raw);
    return Number.isFinite(numeric) ? String(numeric) : raw;
  }
  const numeric = Number.parseInt(raw, 10);
  return Number.isFinite(numeric) ? String(numeric) : raw;
};

// Scene links, saved positions and reactions count the visible slides. The
// original scene_number can contain gaps or duplicates in historical albums.
export function sceneReference(scene, index) {
  const title = String(scene.scene_title || scene.scene_title_html || "")
    .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const placeholder = /^\d+$/.test(title) && Number(title) === Number(scene.scene_number);
  return { number: index + 1, title: placeholder ? "" : title };
}

export function sceneLabel(scene, index) {
  const { number, title } = sceneReference(scene, index);
  return title ? `Scene ${number}: ${title}` : `Scene ${number}`;
}

