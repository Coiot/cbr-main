import published from './s5HistoricalRounds.json' with { type:'json' };

export function historicalCandidates(region) {
  // The trial roster gives the Hōjō clan a different leader from the results sheet.
  return region.number === 35 ? region.candidates.map((candidate, i) =>
    i === 5 ? { ...candidate, leader:'Hōjō Ujiyasu' } : candidate) : region.candidates;
}

// Counts are transcribed from the Season 5 sheet, keyed by the ballot roster's
// one-based IDs. An absent key means the sheet has no value for that round.
export function historicalCount(region) {
  const seats = published[region.number].map(columns => {
    const rounds = columns.map(counts => ({ counts }));
    const final = rounds.at(-1);
    const byVotes = counts => Object.keys(counts).map(Number).sort((a,b) => counts[b] - counts[a]);
    const finalOrder = byVotes(final.counts);
    const finalists = finalOrder.length === 2 ? finalOrder : byVotes(rounds.at(-2).counts);
    final.winner = finalOrder[0];
    final.runnerUp = finalists.find(id => id !== final.winner);
    return rounds;
  });
  // The last column includes every ballot, including in the Balkans where
  // the published count stops at the head-to-head rather than a sole survivor.
  const total = Object.values(seats[0].at(-1).counts).reduce((sum,n) => sum+n, 0);
  return { seats, total, winners:seats.map(rounds => rounds.at(-1).winner) };
}

export function historicalReplay(region) {
  const { seats, total } = historicalCount(region);
  const frames = [], elected = [];
  for (const [slot, rounds] of seats.entries()) {
    for (const [index, { counts, winner }] of rounds.entries()) {
      if (winner) elected.push(winner);
      frames.push({ counts, votes:total, elected:[...elected], label:(slot ? 'Second Count · ' : '') + 'Round ' + (index+1) });
    }
  }
  const duration = Math.min(60000, (frames.length-1)*4000);
  frames.forEach((frame,i) => { frame.at = Math.round(duration*i/(frames.length-1)); });
  return { version:1, historical:true, regionId:region.id, name:region.name, candidates:historicalCandidates(region),
    seats:region.seats, total, duration, frames };
}
