import { readingMarker } from '../../albums/library/readingReturn.js';

// Use the actual release's episode endpoints. A missing endpoint must never
// fall back to a newer map just because it is the first one available.
export function readingTimeline(markers, reached, firstTurn, turn, comparison) {
  const endpoint = readingMarker(markers, reached);
  const limit = endpoint?.turn ?? firstTurn;
  return {
    episode: endpoint?.episode ?? null,
    limit,
    turn: Math.min(turn ?? limit, limit),
    comparison: comparison != null && comparison <= limit ? comparison : null,
  };
}
