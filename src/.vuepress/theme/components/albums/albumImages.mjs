export function sceneImage(scenes, number) {
  // Historical scene_number values can repeat. Use the reader's visible position.
  const scene = scenes?.[number - 1];
  return scene?.slide_svg || scene?.slide_url || '';
}

// Cache just the image URLs, not full narration for every album.
const previews = new Map();
export function albumImages(url) {
  if (!previews.has(url)) {
    const request = fetch(url).then(async response => {
      if (!response.ok) throw new Error('Scene preview unavailable');
      const data = await response.json();
      const scenes = data.scenes || data;
      return scenes.map((_, index) => sceneImage(scenes, index + 1));
    }).catch(() => {
      previews.delete(url);
      return [];
    });
    previews.set(url, request);
  }
  return previews.get(url);
}

export function randomCover(images, fallback, random = Math.random) {
  const available = images.filter(Boolean);
  return available.length ? available[Math.floor(random() * available.length)] : fallback;
}
