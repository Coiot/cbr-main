// Season 5 preview schedule.
export const trialWeeks = [
  { name:'Europe', numbers:[1,2,3,4,5,6,7,8,9,10] },
  { name:'Africa', numbers:[15,16,17,18,19,20,21,22] },
  { name:'West Asia', numbers:[11,12,13,14,23,24,25] },
  { name:'East Asia', numbers:[26,27,31,32,33,34,35] },
  { name:'South Asia/Pacific', numbers:[28,29,30,36,37,38,39,40,41,42] },
  { name:'North America', numbers:[43,44,45,46,47,48] },
  { name:'Latin America', numbers:[49,50,51,52,53,54,55] },
];

export function releasedVotingWeeks(entries, trialSchedule = []) {
  const groups = new Map();
  for (const entry of entries) {
    const number = entry.week_number;
    if (!Number.isInteger(number) || number < 1) continue;
    const name = trialSchedule[number - 1]?.name ?? entry.week?.name;
    if (!name) continue;
    if (!groups.has(number)) groups.set(number, { number, name, regions:[] });
    groups.get(number).regions.push(entry);
  }
  const weeks = [...groups.values()].sort((a,b) => a.number - b.number);
  for (const week of weeks) week.regions.sort((a,b) => a.number - b.number);
  return weeks;
}

export function completeRanking(region, ranking) {
  const count = region?.candidates.length;
  return Array.isArray(ranking) && count > 0 && ranking.length === count &&
    new Set(ranking).size === count && ranking.every(id => Number.isInteger(id) && id >= 1 && id <= count);
}

// Report the voters' preferences without breaking a consequential tie on roster order.
function compareTiedCandidates(ids, ballots) {
  const pairs = ids.flatMap((a,i) => ids.slice(i+1).map(b => ({ a, b, aVotes:0, bVotes:0 })));
  for (const { ranking, weight } of ballots) {
    const places = new Map(ranking.map((id,i) => [id,i]));
    for (const pair of pairs) {
      const a = places.get(pair.a) ?? Infinity, b = places.get(pair.b) ?? Infinity;
      if (a < b) pair.aVotes += weight;
      if (b < a) pair.bVotes += weight;
    }
  }
  return pairs;
}

// Candidate IDs are one-based positions in the region's fixed roster.
export function countRegionalVote(region, ballots) {
  const ids = region.candidates.map((_, index) => index + 1);
  const total = ballots.reduce((sum, ballot) => sum + ballot.weight, 0);
  const winners = [], seats = [];
  for (let seat = 0; seat < region.seats && total; seat++) {
    const continuing = new Set(ids.filter(id => !winners.includes(id)));
    const rounds = [];
    while (continuing.size) {
      const counts = Object.fromEntries([...continuing].map(id => [id, 0]));
      let active = 0;
      for (const { ranking, weight } of ballots) {
        const choice = ranking.find(id => continuing.has(id));
        if (choice !== undefined) {
          counts[choice] += weight;
          active += weight;
        }
      }
      const round = { counts, exhausted: total - active };
      rounds.push(round);
      if (!active) break;
      if (continuing.size === 1) {
        const [winner] = continuing;
        const eliminated = rounds.at(-2)?.eliminated;
        if (eliminated?.length === 1) round.runnerUp = eliminated[0];
        round.winner = winner;
        winners.push(winner);
        break;
      }
      const fewest = Math.min(...Object.values(counts));
      let lowest = [...continuing].filter(id => counts[id] === fewest);
      if (fewest > 0) {
        // Compare prior rounds backwards. An unresolved tie needs a ruling.
        for (let i = rounds.length - 2; lowest.length > 1 && i >= 0; i--) {
          const previous = rounds[i].counts;
          const min = Math.min(...lowest.map(id => previous[id]));
          lowest = lowest.filter(id => previous[id] === min);
        }
        if (lowest.length > 1) {
          const higher = [...continuing].filter(id => counts[id] > fewest);
          const allLowest = [...continuing].filter(id => counts[id] === fewest);
          // Their combined votes cannot catch the next candidate, even if
          // every transfer stays inside this group.
          if (higher.length && allLowest.length * fewest < Math.min(...higher.map(id => counts[id]))) {
            lowest = allLowest;
          } else {
            const majority = [...continuing].find(id => counts[id] * 2 > active);
            if (majority === undefined) {
              round.tied = lowest;
              round.comparisons = compareTiedCandidates(lowest, ballots);
              break;
            }
            // A lower-place tie cannot overturn this majority. The runner-up
            // is unknown, so advance only the guaranteed winner.
            round.lowerPlaceTie = lowest;
            lowest = [...continuing].filter(id => id !== majority);
          }
        }
      }
      round.eliminated = lowest;
      for (const id of lowest) continuing.delete(id);
    }
    seats.push(rounds);
    if (!rounds.at(-1)?.winner) break;
  }
  return { seats, winners, total };
}
