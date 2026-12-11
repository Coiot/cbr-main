import published from './s5HistoricalRounds.json' with { type:'json' };
import arrivals from './s5HistoricalArrivals.json' with { type:'json' };

function zeroCounts(region) {
  return Object.fromEntries(region.candidates.map((_, i) => [i + 1, 0]));
}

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
  const sequence = arrivals[region.number];
  let recorded = null;
  if (sequence) {
    const counts = zeroCounts(region);
    for (const id of sequence) counts[id]++;
    recorded = { total:sequence.length, counts };
  }
  return { seats, total, winners:seats.map(rounds => rounds.at(-1).winner), recorded };
}

export function historicalReplay(region) {
  const breakdown = historicalCount(region);
  const { seats, total, recorded } = breakdown;
  const frames = [], elected = [];
  // Use the largest contested tally for each seat. The sole-survivor
  // totals would leave the earlier bars unnecessarily short.
  const seatScales = seats.map((rounds, slot) => Math.max(1,
    ...rounds.filter(({ counts }) => Object.keys(counts).length > 1)
      .flatMap(({ counts }) => Object.entries(counts)
        .filter(([id]) => slot === 0 || Number(id) !== seats[0].at(-1).winner)
        .map(([, votes]) => votes)),
    ...Object.values(slot === 0 ? recorded?.counts ?? {} : {}),
  ));
  let at = 0;
  if (recorded) {
    const counts = zeroCounts(region);
    const beat = Math.min(600, Math.max(400, 60000 / recorded.total));
    function addArrival(votes, arrival) {
      frames.push({ at:Math.round(votes * beat), phase:'recorded', votes, counts:{ ...counts }, elected:[], arrival, scale:seatScales[0],
        label:'Recorded first choices · ' + votes + ' of ' + recorded.total });
    }
    addArrival(0);
    arrivals[region.number].forEach((id, i) => { counts[id]++; addArrival(i + 1, id); });
    at = frames.at(-1).at + 1600;
  }
  for (const [slot, rounds] of seats.entries()) {
    const scale = seatScales[slot];
    let decisive;
    for (const [index, { counts, winner }] of rounds.entries()) {
      const label = (slot ? 'Published second count · Round ' : 'Published round ') + (index + 1);
      const scores = Object.values(counts);
      const frame = { at, counts, votes:total, elected:[...elected], label, seat:slot + 1, scale };
      if (index && scores.length > 1) {
        const previous = rounds[index - 1].counts;
        frame.previousCounts = previous;
        frame.eliminated = Object.keys(previous).map(Number).filter(id => !(id in counts) && !elected.includes(id));
        frame.gains = {};
        for (const [id, score] of Object.entries(counts)) {
          const gain = score - previous[id];
          if (gain > 0) frame.gains[id] = gain;
        }
        const continuing = Object.keys(counts).map(Number).filter(id => !elected.includes(id));
        const max = Math.max(...continuing.map(id => counts[id]));
        const leaders = continuing.filter(id => counts[id] === max);
        const previousMax = Math.max(...Object.entries(previous).filter(([id]) => !elected.includes(Number(id))).map(([,n]) => n));
        if (leaders.length === 1 && previous[leaders[0]] < previousMax) frame.newLeader = leaders[0];
      }
      let hold = 1850;
      if (!slot && !index && recorded) {
        frame.phase = 'published-opening';
        frame.previousCounts = recorded.counts;
        hold = 2350;
      }
      if (scores.length === 3) {
        frame.cue = 'Final three';
        hold = 3000;
      } else if (scores.length === 2) {
        const margin = Math.abs(scores[0] - scores[1]);
        frame.cue = margin ? margin + (margin === 1 ? ' vote apart' : ' votes apart') : 'Tied at ' + scores[0];
        hold = margin <= (scores[0] + scores[1]) * .05 ? 6600 : 4800;
        frame.headToHeadMs = hold;
        decisive = frame;
        // The Balkans ends on the head-to-head. Hold that tally before declaring the winner.
        if (winner) {
          frames.push({ ...frame, phase:'head-to-head' });
          at += hold;
        }
      }
      if (winner) {
        elected.push(winner);
        const label = 'Seat ' + (slot + 1) + ' decided';
        if (decisive) {
          frames.push({ at, counts:decisive.counts, cue:decisive.cue, winner, phase:'winner-reveal',
            votes:total, elected:[...elected], label, seat:slot + 1, scale });
          at += 1400;
        }
        frames.push({ at, counts, votes:total, elected:[...elected], label, seat:slot + 1, scale:Math.max(scale, ...scores) });
        hold = 3200;
      } else {
        frames.push(frame);
      }
      at += hold;
    }
  }
  return { version:1, historical:true, regionId:region.id, name:region.name, candidates:historicalCandidates(region),
    seats:region.seats, total, duration:frames.at(-1).at, frames, breakdown };
}
