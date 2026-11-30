import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import assert from 'node:assert/strict';
import { buildVoteReveal } from '../../src/shared/seasonVoteReveal.mjs';
import { countRegionalVote, trialWeeks } from '../../src/shared/seasonVoting.mjs';

import { regionEmblems, weekEmblems } from '../../src/.vuepress/theme/components/voting/mapEmblems.mjs';

const region = { seats: 1, candidates: ['A', 'B', 'C', 'D'] };
const ballot = (weight, ...ranking) => ({ ranking, weight });

test('one vote per active ballot, transfers, exhaustion and a strict majority', () => {
  const { seats, winners } = countRegionalVote(region, [ballot(4,1), ballot(3,2), ballot(1,3,2), ballot(1,3), ballot(1,4,2)]);
  const rounds = seats[0];
  assert.deepEqual(rounds[0].eliminated, [4]);
  assert.deepEqual(rounds[1].eliminated, [3]);
  assert.equal(rounds[2].exhausted, 1);
  assert.deepEqual(rounds[2].counts, { 1:4, 2:5 });
  assert.deepEqual(winners, [2]);
});
test('second seat restarts with every ballot and skips the first winner', () => {
  const result = countRegionalVote({ ...region, seats:2 }, [ballot(8,1,3), ballot(3,2), ballot(1,3)]);
  assert.deepEqual(result.winners, [1,3]);
  assert.deepEqual(result.seats[1][0].counts, { 2:3, 3:9, 4:0 });
});
test('zero counts drop safely, true ties stay undecided, and empty regions have no winner', () => {
  const tied = countRegionalVote(region, [ballot(1,2), ballot(1,4)]);
  assert.deepEqual(tied.seats[0][0].eliminated, [1,3]);
  assert.deepEqual(tied.seats[0][1].tied, [2,4]);
  assert.deepEqual(tied.winners, []);
  assert.deepEqual(countRegionalVote(region, []), { total:0, winners:[], seats:[] });
  const exhausted = countRegionalVote({ ...region, seats:2 }, [ballot(2,1)]);
  assert.deepEqual(exhausted.winners, [1]);
  assert.equal(exhausted.seats[1][0].exhausted, 2);
});
test('tie for last is resolved by the most recent earlier round with distinct counts', () => {
  const result = countRegionalVote(region, [ballot(4,1), ballot(3,2), ballot(2,3,1), ballot(1,4,3)]);
  assert.deepEqual(result.seats[0][1].eliminated, [3]);
  assert.deepEqual(result.winners, [1]);
});

test('continues past a first-round majority and identifies the runner-up after transfers', () => {
  const { seats } = countRegionalVote(region, [ballot(12,1), ballot(4,2,1), ballot(3,3,1), ballot(2,4,3,1)]);
  const rounds = seats[0];
  assert.deepEqual(rounds.map(round => Object.keys(round.counts).length), [4,3,2,1]);
  assert.deepEqual(rounds.at(-2).counts, { 1:16, 3:5 });
  assert.deepEqual(rounds.at(-1), { counts:{ 1:21 }, exhausted:0, runnerUp:3, winner:1 });
});

test('low ties preserve guaranteed placements and never invent a runner-up', () => {
  const safe = countRegionalVote(region, [ballot(5,1), ballot(4,2), ballot(1,3,2), ballot(1,4,2)]);
  assert.deepEqual(safe.seats[0][0].eliminated, [3,4]);
  assert.deepEqual(safe.winners, [2]);
  assert.equal(safe.seats[0].at(-1).runnerUp, 1);
  const unresolved = countRegionalVote(region, [ballot(12,1), ballot(4,2), ballot(3,3), ballot(3,4)]);
  assert.deepEqual(unresolved.winners, [1]);
  assert.deepEqual(unresolved.seats[0][0].lowerPlaceTie, [3,4]);
  assert.equal(unresolved.seats[0].at(-1).runnerUp, undefined);
});

test('trial weeks cover each scheduled region once, including split Asian groups', () => {
  assert.deepEqual(trialWeeks.map(group => group.numbers.length), [10,8,7,7,10,6,7]);
  assert.deepEqual(trialWeeks[6].numbers, [49,50,51,52,53,54,55]);
  assert.deepEqual(trialWeeks[2].numbers, [11,12,13,14,23,24,25]);
  assert.deepEqual(trialWeeks[3].numbers, [26,27,31,32,33,34,35]);
  assert.deepEqual(trialWeeks[4].numbers, [28,29,30,36,37,38,39,40,41,42]);
  assert.deepEqual(trialWeeks.flatMap(group => group.numbers).sort((a,b) => a-b), Array.from({ length:55 }, (_,i) => i+1));
});

test('every Season 5 candidate has an emblem inside its regional crop', async () => {
  const source = relative => new URL('../../' + relative, import.meta.url);
  const sql = await readFile(source('supabase/sql/season-voting-s5-trial.sql'), 'utf8');
  const roster = JSON.parse(sql.split('$roster$')[1]);
  const maps = JSON.parse(await readFile(source('src/.vuepress/theme/components/voting/s5MapIcons.json'), 'utf8'));
  const atlas = JSON.parse(await readFile(source('src/.vuepress/theme/components/voting/s5FinalMap.json'), 'utf8'));
  const sprite = source('src/.vuepress/public/voting/s5/roster-emblems.webp');
  const { data:alpha, info } = await sharp(fileURLToPath(sprite)).extractChannel('alpha').raw().toBuffer({resolveWithObject:true});
  const cell = info.width / atlas.columns;
  assert.equal(cell * atlas.rows, info.height);
  for (const region of roster) {
    const { icons, width, height } = maps[region.number];
    const file = source('src/.vuepress/public/voting/s5/region-' + region.number + '.webp');
    const image = await sharp(fileURLToPath(file)).metadata();
    assert.deepEqual([width, height], [image.width, image.height], region.name);
    assert.equal(icons.length, region.candidates.length, region.name);
    for (const [i, [x, y, diameter]] of icons.entries()) {
      // All four quadrants must contain artwork, including formerly split emblems.
      for (const dx of [.25, .75]) for (const dy of [.25, .75]) {
        const px = Math.floor((i + dx) * cell), py = Math.floor((region.number - 1 + dy) * cell);
        assert.ok(alpha[py * info.width + px] > 200, region.candidates[i].leader);
      }
      const r = diameter / 2;
      assert.ok(r > 0 && x >= r && y >= r && x + r <= width && y + r <= height, region.name);
      for (const [otherX, otherY, otherDiameter] of icons.slice(i+1)) {
        assert.ok(Math.hypot(x-otherX, y-otherY) >= r + otherDiameter/2, region.name);
      }
    }
  }
});

test('each weekly map contains the emblems for every region in its schedule', async () => {
  const source = path => new URL('../../src/.vuepress/' + path, import.meta.url);
  const load = async file => JSON.parse(await readFile(source('theme/components/voting/' + file), 'utf8'));
  const [maps, weeks] = await Promise.all([load('s5MapIcons.json'), load('s5WeekMaps.json')]);
  for (const [index, group] of trialWeeks.entries()) {
    const { width, height, offsets } = weeks[index + 1];
    const image = await sharp(fileURLToPath(source('public/voting/s5/week-' + (index + 1) + '.webp'))).metadata();
    assert.deepEqual([image.width, image.height], [width, height]);
    assert.deepEqual(Object.keys(offsets).map(Number), group.numbers);
    const regions = group.numbers.map(number => ({ number, id:String(number) }));
    for (const { x, y, diameter } of weekEmblems(regions, maps, offsets, {})) {
      const r = diameter / 2;
      assert.ok(x >= r && x <= width - r && y >= r && y <= height - r, group.name);
    }
  }
});

test('weekly highlights include every picked slot and preserve distinct emblems and shared locations', () => {
  const regions = [{ id:'a', number:1 }, { id:'b', number:2 }];
  const maps = { 1:{ icons:[[14,20,12],[26,20,12],[30,30,8]] }, 2:{ icons:[[10,10,8],[40,40,12]] } };
  const offsets = { 1:[0,0], 2:[20,20] };
  const icons = weekEmblems(regions, maps, offsets, { a:[2,3], b:[2] });
  assert.equal(icons.length, 4);
  assert.deepEqual(icons.map(i => i.picked), [false,true,true,true]);
  const ranked = regionEmblems(maps[1].icons, { ranking:[3,1] });
  assert.ok(ranked[2].light > 1.2 && ranked[0].light < 1 && ranked[1].light < ranked[0].light);
});

test('ballot and review maps fade brightness and color down the ranking', () => {
  const points = Array.from({ length:6 }, (_, i) => [i * 48, 24]);
  const ranking = [4,6,2,1,5,3];
  for (const seats of [1,2]) {
    const region = { id:'a', number:1, seats };
    const icons = regionEmblems(points, { region, ranking });
    const weekly = weekEmblems([region], { 1:{ icons:points } }, { 1:[0,0] }, { a:ranking.slice(0,seats) }, { a:ranking });
    for (const map of [icons, weekly]) {
      const ordered = ranking.map(id => map[id-1]);
      assert.ok(ordered.slice(0,seats).every(icon => icon.light > 1 && icon.saturation === 1));
      for (let i = seats; i < ordered.length; i++) {
        assert.ok(ordered[i].light < ordered[i-1].light);
        assert.ok(ordered[i].saturation < ordered[i-1].saturation);
      }
      assert.ok(ordered.at(-1).saturation < .1);
    }
  }
  assert.ok(regionEmblems(points, {}).every(icon => icon.light === 1 && icon.saturation === 1));
});

test('reveals preserve arrivals, legacy opening totals and the ranked-choice outcome for both slots', () => {
  const roster = { ...region, id:'demo', number:1, seats:2 };
  const ballots = [ballot(4,1,3), ballot(3,2,3), ballot(1,3,2)];
  const source = { ballots, arrivals:[[null,2],[null,1],[null,2]], samples:2, sampleFirst:{ 3:1, 1:1 } };
  const replay = buildVoteReveal(roster,source);
  assert.equal(replay.total,8);
  assert.equal(replay.opening,3);
  assert.deepEqual(replay.frames[0].counts,{ 1:2, 2:1, 3:0, 4:0 });
  const arrivals = replay.frames.filter(f => f.label === 'First choices');
  assert.deepEqual(arrivals.slice(-3).map(f => f.counts[2]),[2,2,3]);
  assert.deepEqual(arrivals.at(-1).counts,{1:4,2:3,3:1,4:0});
  assert.deepEqual(replay.frames.at(-1).elected,countRegionalVote(roster,ballots).winners);
  assert.equal(replay.frames.at(-1).at,replay.duration);
  assert.equal(JSON.stringify(replay).includes('"ranking"'),false);
  assert.deepEqual(replay,buildVoteReveal(roster,source));
});
test('tight counts slow down for the final votes and exact ties stay unresolved', () => {
  const roster = { ...region,id:'demo',number:1 };
  const source = { ballots:[ballot(21,1,2),ballot(20,2,1)], arrivals:[...Array(21).fill([null,1]),...Array(20).fill([null,2])], samples:0, sampleFirst:{} };
  const replay = buildVoteReveal(roster,source);
  const arrivals = replay.frames.filter(f => f.label === 'First choices');
  assert.equal(replay.duration,60000);
  assert.ok(arrivals.at(-1).at-arrivals.at(-2).at > arrivals[2].at-arrivals[1].at);
  const tied = buildVoteReveal(roster,{ ...source,ballots:[ballot(1,1),ballot(1,2)], arrivals:[[null,1],[null,2]] });
  assert.deepEqual(tied.frames.at(-1).elected,[]);
  assert.match(tied.frames.at(-1).label,/Tie/);
  assert.equal(buildVoteReveal(roster,{ ballots:[] }),null);
});

test('a revised or withdrawn ballot moves the bars at the time of the change', () => {
  const replay = buildVoteReveal({ ...region, id:'demo', number:1 }, {
    ballots:[ballot(1,2)], samples:0, sampleFirst:{}, arrivals:[[null,1],[1,2],[null,3],[3,null]],
  });
  assert.deepEqual(replay.frames.slice(0,5).map(f=>[f.votes,f.counts[1],f.counts[2],f.counts[3]]),
    [[0,0,0,0],[1,1,0,0],[1,0,1,0],[2,0,1,1],[1,0,1,0]]);
});

test('the lineup follows released progress and becomes final once every ballot is closed and resolved', async () => {
  const { lineupProgress } = await import('../../src/shared/seasonVoteFinalMap.mjs');
  const seed = await readFile(new URL('../../supabase/sql/season-voting-s5-trial.sql',import.meta.url), 'utf8');
  const rows = JSON.parse(seed.split('$roster$')[1]).map(r => ({ ...r, accepting_votes:false, elected:Array.from({length:r.seats},(_,i)=>i+1) }));
  const two = rows.find(r=>r.seats===2);
  const samples = rows.map(r=>({...r,sample:true,accepting_votes:true}));
  assert.equal(lineupProgress(samples).final,true);
  const partial = lineupProgress([...samples,{...two,elected:[2]}]);
  assert.deepEqual(partial.winners.map(w=>w.id),[2]);
  assert.equal(partial.resolved,0);
  assert.equal(partial.final,false);
  assert.equal(lineupProgress(rows.slice(1)).resolved,54);
  for (const elected of [[1,1],[0,2],null]) assert.equal(lineupProgress([{...two,elected}]).winners.length,0);
  assert.equal(lineupProgress(rows).winners.length,61);
  assert.equal(lineupProgress(rows).final,true);
  assert.equal(lineupProgress(rows.map(r=>r===two?{...r,accepting_votes:true}:r)).final,false);
});

test('finishing places use the last count, preserving the first winner and simultaneous eliminations', async () => {
  const { finishingPlaces, revealStageLabel } = await import('../../src/shared/seasonVoteReveal.mjs');
  const replay = { candidates:Array(6), frames:[
    {counts:{1:4,2:5,3:3,4:1,5:3,6:2},elected:[]},{counts:{2:18},elected:[2]},
    {counts:{1:4,3:6,4:2,5:2,6:4},elected:[2]},{counts:{1:4,3:10,6:4},elected:[2]},
    {counts:{3:12,6:6},elected:[2]},{counts:{3:18},elected:[2,3]},
  ] };
  assert.deepEqual([...finishingPlaces(replay).entries()],[[2,1],[3,2],[6,3],[1,4],[4,5],[5,5]]);
  assert.equal(revealStageLabel('Slot 2 winner'),'');
  assert.equal(revealStageLabel('Slot 2 · Round 4'),'Second Count · Round 4');
});

test('older published replays fit one minute and retain their final frame', async () => {
  const { playbackReplay } = await import('../../src/shared/seasonVoteReveal.mjs');
  const old = {duration:105000,frames:[{at:0},{at:52500},{at:105000,elected:[3,2]}]};
  const timed = playbackReplay(old);
  assert.equal(timed.duration,60000);
  assert.deepEqual(timed.frames.map(frame=>frame.at),[0,30000,60000]);
  assert.deepEqual(timed.frames.at(-1).elected,[3,2]);
  assert.equal(old.frames.at(-1).at,105000);
  assert.equal(playbackReplay(timed),timed);
});

test('Season 5 archive replays the published regional columns and all 61 winning slots', async () => {
  const { regions, historicalCount, historicalReplay } = await import('../../src/.vuepress/theme/components/voting/s5TrialSamples.js');
  assert.equal(regions.length,55);
  let slots = 0;
  for (const region of regions) {
    const count = historicalCount(region), replay = historicalReplay(region);
    assert.equal(count.seats.length, region.seats);
    assert.equal(new Set(count.winners).size, region.seats);
    assert.deepEqual(replay.frames.at(-1).elected,count.winners);
    assert.deepEqual(replay.frames.map(f => f.counts),count.seats.flat().map(r => r.counts));
    assert.equal(replay.frames[0].at,0);
    assert.equal(replay.frames.at(-1).at,replay.duration);
    assert.ok(replay.duration <= 60000);
    for (const { counts } of replay.frames) {
      for (const [id,n] of Object.entries(counts)) {
        assert.ok(region.candidates[id-1] && Number.isInteger(n) && n >= 0);
      }
    }
    slots += count.winners.length;
  }
  assert.equal(slots,61);
  const northAtlantic = historicalCount(regions[0]);
  assert.equal(northAtlantic.total,159);
  assert.deepEqual(northAtlantic.seats[0].at(-2).counts,{ 1:69, 3:90 });
  const brazil = historicalCount(regions[50]);
  assert.deepEqual(brazil.winners,[8,6]);
  assert.deepEqual(brazil.seats[1].at(-2).counts,{ 3:55, 6:55 });
  assert.deepEqual(historicalCount(regions[7]).seats[0].at(-1),{ counts:{ 7:74, 10:80 }, winner:10, runnerUp:7 });
  assert.equal(8 in historicalCount(regions[31]).seats[0][0].counts,false);
});

test('an unresolved live tie shows weighted head-to-head preferences and leaves the decision open', () => {
  const result = countRegionalVote({ seats:1, candidates:['A','B','C'] },
    [ballot(3,1,2,3),ballot(3,2,3,1),ballot(3,3,2,1),ballot(1,3)]);
  assert.deepEqual(result.seats[0].at(-1).comparisons,[{ a:1, b:2, aVotes:3, bVotes:6 }]);
  assert.deepEqual(result.winners,[]);
});
