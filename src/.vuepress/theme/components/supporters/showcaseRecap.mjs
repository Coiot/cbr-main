import { sceneAlbumLabel } from '../spotlight/spotlightModel.mjs';
import { civStyle, sceneCards } from './showcaseModel.mjs';

export function recapPalette(civ) {
  const { backgroundColor: primary, borderColor: secondary } = civStyle(civ);
  return { primary, secondary };
}

export function recapScene(episodes, recap) {
  if (!recap) return null;
  return sceneCards(episodes, [{ path: recap.scene_path, number: recap.scene_number }])[0] || null;
}

export function predictionScope(record) {
  if (!record) return 'No settled predictions yet';
  const scope = `Season ${record.season} · Through Episode ${record.through_episode}`;
  if (!record.voids) return scope;
  return `${scope} · ${record.voids} void ${record.voids === 1 ? 'pick' : 'picks'}`;
}

export function showcaseRecapImage(name, recap, scene) {
  const record = recap.prediction_record;
  const score = record?.played ? `${record.correct} / ${record.played}` : 'No scored picks';
  return {
    edition: 'Showcase recap', name, favorite: recap.civ, colors: recapPalette(recap.civ),
    stats: record ? [['Correct predictions', score]] : [],
    predictionNote: predictionScope(record), team: [], highlights: [],
    scene: { title: scene.title, source: `${sceneAlbumLabel(scene, true)} · Scene ${scene.sceneNumber}` },
  };
}
