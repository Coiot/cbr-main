export function marketRecord(slate, picksByRound) {
  const record = { played: 0, correct: 0, voids: 0 };
  for (const round of [slate.previous, ...(slate.history || [])]) {
    if (!round?.results) continue;
    const picks = picksByRound ? picksByRound[round.key] : round.picks;
    round.markets.forEach(({ number }, index) => {
      const side = picks?.[number];
      const outcome = round.results[index]?.outcome;
      if (side !== 'Yes' && side !== 'No') return;
      if (outcome === 'Void') record.voids++;
      if (outcome === 'Yes' || outcome === 'No') {
        record.played++;
        if (side === outcome) record.correct++;
      }
    });
  }
  return record;
}

export function predictionRecap(slate, picksByRound) {
  const rounds = [slate.previous, ...(slate.history || [])].filter(round =>
    round?.results && round.markets.some(({ number }, index) =>
      ['Yes', 'No'].includes(picksByRound?.[round.key]?.[number]) &&
      ['Yes', 'No', 'Void'].includes(round.results[index]?.outcome)));
  if (!rounds.length) return null;
  return {
    season: slate.season,
    through: Math.max(...rounds.map(round => Number(round.target))),
    ...marketRecord({ history: rounds }, picksByRound),
  };
}
