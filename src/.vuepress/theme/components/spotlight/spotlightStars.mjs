import { normalizePath, normalizeReaction } from './spotlightModel.mjs';

export const isFavourite = key => key === 'star' || key === 'heart';
export const reactionId = row => normalizePath(row.page_path) + '#scene-' + row.scene_number;

export function personalReactions(rows) {
  const reactions = new Map();
  for (const row of rows) {
    const id = reactionId(row);
    if (!isFavourite(reactions.get(id))) reactions.set(id, normalizeReaction(row.reaction_key));
  }
  return reactions;
}

// Keep legacy page spellings on update. A scene allows a single reaction,
// so replacing another reaction is always an explicit choice.
export async function toggleFavourite(client, table, userId, scene, rows) {
  const previous = rows.filter(row => reactionId(row) === scene.id);
  const favourites = previous.filter(row => isFavourite(normalizeReaction(row.reaction_key)));
  const removing = favourites.length > 0;
  const path = previous.at(-1)?.page_path || scene.path;
  const next = { page_path: path, scene_number: scene.sceneNumber, reaction_key: 'star' };
  const write = removing
    ? client.from(table).delete().eq('user_id', userId).in('page_path', favourites.map(r => r.page_path))
      .eq('scene_number', scene.sceneNumber).in('reaction_key', favourites.map(r => r.reaction_key))
    : client.from(table).upsert({ ...next, user_id: userId }, { onConflict: 'user_id,page_path,scene_number' });
  const { error } = await write;
  if (error) throw error;
  // The database keys paths verbatim. A legacy .html row and a canonical
  // path may coexist, and a different reaction on the other row must survive.
  if (removing) return rows.filter(row => !favourites.includes(row));
  return [...rows.filter(row => row !== previous.at(-1)), next];
}
