import { countRegionalVote } from './seasonVoting.mjs';

// Give trial ballots a repeatable simulated arrival order. Real arrivals already have an order.
function simulatedArrivals(regionNumber, first) {
  const ids = Object.keys(first).map(Number).sort((a,b) => a-b);
  const sequence = ids.flatMap(id => Array(first[id]).fill(id));
  let seed = regionNumber;
  for (let i = sequence.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = Math.floor(seed / 4294967296 * (i + 1));
    [sequence[i], sequence[j]] = [sequence[j], sequence[i]];
  }
  return sequence;
}

export function buildVoteReveal(region, source) {
  const count = countRegionalVote(region, source.ballots);
  if (!count.total) return null;
  const sequence = simulatedArrivals(region.number, source.sampleFirst).map(id => [null,id]).concat(source.arrivals);
  const counts = { ...count.seats[0][0].counts };
  for (const [before, after] of sequence) {
    if (after != null) counts[after]--;
    if (before != null) counts[before]++;
  }
  const opening = Object.values(counts).reduce((sum, n) => sum+n, 0);
  let votes = opening;
  const close = count.seats.some(rounds => {
    const last = rounds.at(-1);
    if (last.tied) return true;
    const decisive = rounds.at(-2);
    if (!decisive || !last.runnerUp) return false;
    const margin = decisive.counts[last.winner] - decisive.counts[last.runnerUp];
    return margin <= Math.max(1, (count.total - decisive.exhausted) * .05);
  });
  const frames = [];
  function add(at, label, votes, scores, elected = []) {
    frames.push({ at:Math.round(at), label, votes, counts:{ ...scores }, elected:[...elected] });
  }
  add(0, opening ? 'Opening totals' : 'First choices', opening, counts);
  const tail = close ? Math.min(5, sequence.length) : 0;
  const middle = sequence.length - tail;
  const arrivalEnd = sequence.length ? (close ? 42000 : 32000) : 5000;
  const batch = Math.max(1, Math.ceil(middle / 50));
  const middleFrames = Math.ceil(middle / batch);
  // A close finish gives the last five arrivals progressively longer beats.
  const tailWeight = tail * 2 + tail * (tail + 1) / 4;
  const beat = arrivalEnd / Math.max(1, middleFrames + tailWeight);
  sequence.forEach(([before, after], index) => {
    if (before != null) { counts[before]--; votes--; }
    if (after != null) { counts[after]++; votes++; }
    const n = index + 1;
    if (n < middle && n % batch !== 0) return;
    const late = Math.max(0, n - middle);
    const at = beat * (Math.ceil(Math.min(n, middle) / batch) + late * 2 + late * (late + 1) / 4);
    add(at, 'First choices', votes, counts);
  });
  const elected = [], transfers = [];
  count.seats.forEach((rounds, slot) => {
    rounds.forEach((round, i) => {
      if (round.winner) elected.push(round.winner);
      if (slot === 0 && i === 0 && rounds.length > 1) return;
      let label = (slot ? 'Second Count, ' : '') + 'Round ' + (i+1);
      if (round.winner) label = '';
      else if (round.tied) label = 'Tie Needs a Ruling';
      // The preceding contested round shows the margin before the last transfer.
      transfers.push({ label, scores:round.counts, elected:[...elected] });
    });
  });
  const duration = close ? 60000 : 50000;
  transfers.forEach(({ label, scores, elected }, i) => add(arrivalEnd + (duration-arrivalEnd) * (i+1) / transfers.length, label, count.total, scores, elected));
  return { version:1, regionId:region.id, name:region.name, candidates:region.candidates,
    seats:region.seats, total:count.total, samples:source.samples, opening, duration, frames, breakdown:count };
}

// The final arrival tally is the first count in a legacy live replay.
function liveRoundFrames(frames) {
  const opening = frames.findLastIndex(frame => /^(first choices|opening totals)$/i.test(frame.label));
  if (opening < 0) return frames;
  const first = frames[opening].counts, next = frames[opening + 1]?.counts;
  const ids = Object.keys(first);
  const repeated = next && ids.length === Object.keys(next).length && ids.every(id => first[id] === next[id]);
  return frames.slice(repeated ? opening + 1 : opening);
}

// Older releases published the round totals in frames, before snapshots included a breakdown.
export function releasedVoteBreakdown(replay) {
  if (replay.breakdown) return replay.breakdown;
  const frames = replay.historical
    ? replay.frames.filter(frame => !['recorded','head-to-head','winner-reveal'].includes(frame.phase))
    : liveRoundFrames(replay.frames);
  const seats = [];
  let elected = 0;
  for (const frame of frames) {
    const slot = frame.seat ? frame.seat - 1 : elected;
    const seat = seats[slot] ??= [];
    const round = { counts:frame.counts };
    if (!replay.historical) {
      round.exhausted = replay.total - Object.values(round.counts).reduce((sum, n) => sum + n, 0);
    }
    if (frame.elected.length > elected) {
      round.winner = frame.elected[slot];
      const decisive = Object.keys(round.counts).length === 2 ? round : seat.at(-1);
      const finalists = Object.keys(decisive?.counts ?? {}).map(Number);
      if (finalists.length === 2 || replay.historical) {
        round.runnerUp = finalists.filter(id => id !== round.winner).sort((a,b) => decisive.counts[b] - decisive.counts[a])[0];
      }
    } else if (/tie needs a ruling/i.test(frame.label)) {
      round.unresolvedTie = true;
    }
    seat.push(round);
    elected = frame.elected.length;
  }
  const recorded = replay.historical && replay.frames.findLast(frame => frame.phase === 'recorded');
  return { seats, total:replay.total, winners:replay.frames.at(-1).elected,
    recorded:recorded ? { counts:recorded.counts, total:recorded.votes } : null };
}

// Older published snapshots retain their original timestamps in storage.
export function playbackReplay(replay) {
  if (replay.duration <= 60000 || replay.frames[0].phase === 'recorded') return replay;
  const scale = 60000 / replay.duration;
  return { ...replay, duration:60000, frames:replay.frames.map(frame => ({ ...frame, at:Math.round(frame.at * scale) })) };
}

// Replay snapshots retain the continuing candidates in every transfer round.
// Read backwards so a second count supersedes the first for the remaining field.
export function finishingPlaces(replay) {
  const last = replay.frames.at(-1);
  const places = new Map(last.elected.map((id, i) => [id, i + 1]));
  for (let i = replay.frames.length - 1; i >= 0 && places.size < replay.candidates.length; i--) {
    if (replay.frames[i].phase === 'recorded') break;
    if (replay.frames[i].phase === 'winner-reveal') continue;
    const ids = Object.keys(replay.frames[i].counts).map(Number).filter(id => !places.has(id));
    const place = places.size + 1;
    for (const id of ids) {
      // A count awaiting a ruling still has live standings.
      const ahead = i === replay.frames.length - 1 ? ids.filter(other => last.counts[other] > last.counts[id]).length : 0;
      places.set(id, place + ahead);
    }
  }
  return places;
}

export function revealStageLabel(label) {
  if (/^Slot \d+ winner$/i.test(label)) return '';
  const round = /^Slot (\d+) · Round (\d+)$/.exec(label);
  if (round) return (round[1] === '1' ? '' : 'Second Count, ') + 'Round ' + round[2];
  if (label.includes('Tie needs a ruling')) return 'Tie Needs a Ruling';
  return ({ 'First choices':'First Choices', 'Opening totals':'Opening Totals' })[label] ?? label.replaceAll(' · ', ', ');
}

// Split the published round's existing hold into elimination, transfer and settled standings.
// Deriving the display from replay time keeps pauses and seeks on the same beat.
export function rankedRoundView(frame, elapsed) {
  const previous = frame.previousCounts;
  const transferAt = frame.eliminated?.length ? 850 : 0;
  const eliminating = !!previous && elapsed < transferAt;
  const settleAt = frame.phase === 'published-opening' ? 800 : previous ? transferAt + 550 : 0;
  const duel = !!frame.headToHeadMs && elapsed >= settleAt;
  return {
    counts:eliminating ? previous : frame.counts,
    order:elapsed < settleAt ? previous : frame.counts,
    eliminating,
    // Fade the outgoing score across the transfer, before the row moves.
    exitScoreOpacity:Math.max(0, Math.min(1, (transferAt + 350 - elapsed) / 550)),
    leader:elapsed >= settleAt && elapsed < settleAt + 850 ? frame.newLeader : null,
    duel,
    duelProgress:duel ? Math.min(1, (elapsed - settleAt) / (frame.headToHeadMs - settleAt)) : 0,
    scale:frame.scale ?? Math.max(1, ...Object.values(frame.counts), ...Object.values(previous ?? {})),
  };
}
