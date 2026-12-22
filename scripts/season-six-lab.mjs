import fs from 'node:fs';
import path from 'node:path';
import openingResult from './releases/season5-fantasy-opening.json' with {type:'json'};
import { createHash } from 'node:crypto';
import { aggregateRankings, validRankingOrder } from '../src/shared/communityRankings.mjs';
import { canComplete, priceField, recentPrices, scoreTeam } from '../src/shared/seasonSixDraft.mjs';

const day = 86400000;
const check = ok => { if (!ok) throw new Error('Invalid Season 6 release or field.'); };
const date = value => {
  check(typeof value === 'string' && value.endsWith('Z') && Number.isFinite(Date.parse(value)));
  return Date.parse(value);
};
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0,24);
const orderOf = rows => rows?.map(row => row.name) || [];
const ranked = names => names.map((name,i) => ({name,rank:i+1}));
const fullRanking = (field,order) => field.length === order?.length && validRankingOrder(field,order);

// Only an explicit rehearsal uses historical data. Its clock never opens a real poll.
export function seasonSource(directory, read, sources, preview) {
  if (preview) {
    const finalized = preview === '2-final';
    const second = preview === '2' || finalized;
    const episodes = [{episode:'1',releasedAt:'2027-01-06T00:00:00Z'}, {episode:'2',scheduledAt:'2027-01-13T00:00:00Z'}];
    const results = {};
    if (second) {
      episodes[1].releasedAt = episodes[1].scheduledAt;
      episodes.push({episode:'3',scheduledAt:'2027-01-20T00:00:00Z'});
      results[1] = {...openingResult[0], publishedAt:'2027-01-10T00:00:00Z', rankings:orderOf(sources.sampleRanks.get(1))};
      results[2] = {...openingResult[1]};
      if (finalized) Object.assign(results[2],{publishedAt:'2027-01-17T00:00:00Z',rankings:orderOf(sources.sampleRanks.get(2))});
    }
    return {
      mode:'preview', competitors:sources.sample, seeds:orderOf(sources.sampleRanks.get(0)),
      clock:Date.parse('2027-01-08T12:00:00Z') + (finalized ? 9*day : second ? 7*day : 0), results, episodes,
    };
  }
  const inbox = path.join(directory,'inbox');
  const staged = fs.existsSync(path.join(inbox,'schedule.json'));
  const folder = staged ? inbox : directory;
  const readJSON = (file, root) => fs.existsSync(path.join(root,file)) ? JSON.parse(read(file,root)) : null;
  const schedule = readJSON('schedule.json',folder);
  const local = readJSON('roster-s6.json',directory);
  if (local) check(local.season === 6 && Array.isArray(local.competitors));
  const competitors = local?.competitors ?? sources.roster;
  if (!competitors.length || schedule?.season !== 6) return null;
  check(schedule.status === 'draft');
  return {
    mode:staged ? 'inbox' : 'manual', competitors, episodes:schedule.episodes,
    seeds:local?.seeds ?? orderOf(sources.official.get(0)), official:sources.official,
    results:local?.results ?? {},
  };
}

export function seasonCalendar(source, time) {
  if (!source) return null;
  const { mode, competitors, seeds, episodes, results, official } = source;
  const now = source.clock ?? time;
  check(competitors.length >= 3 && competitors.length <= 128 && Array.isArray(episodes));
  const names = competitors.map(c => c.name);
  check(new Set(names).size === names.length && competitors.every(c =>
    typeof c.name === 'string' && c.name.trim() && (!c.leader || typeof c.leader === 'string') &&
    (c.cost == null || [2,4,6].includes(c.cost))));
  check(Array.isArray(seeds) && (!seeds.length || fullRanking(names,seeds)));
  const field = priceField(competitors,seeds).sort((a,b)=>a.name.localeCompare(b.name,'en'));
  check(canComplete(field,[],[]));
  const id = mode+'-'+digest(field.map(c=>[c.name,c.cost]));
  const weeks = [], form = [], eliminated = new Set();
  let starters = names;
  let prior = seeds, priorRanks = seeds, upcoming = null;
  for (const [index,opening] of episodes.entries()) {
    const episode = Number(opening.episode);
    const gap = index ? episode-Number(episodes[index-1].episode) : 1;
    check(/^\d+(?:\.\d+)?$/.test(opening.episode) && Number.isFinite(episode) && gap>0 && gap<=1);
    const start = opening.releasedAt ? date(opening.releasedAt) : null;
    if (start === null || start > now) {
      upcoming = opening.scheduledAt ? date(opening.scheduledAt) : start;
      break;
    }
    const result = results[episode] ?? {};
    const events = result.events ?? [];
    check(Array.isArray(events) && events.every(([type,name,site]) =>
      ['capture','wonder','elimination'].includes(type) && names.includes(name) &&
      (type !== 'capture' || site === undefined || Number.isSafeInteger(site) && site >= 0)));
    for (const name of result.eliminated ?? []) {
      check(names.includes(name));
      eliminated.add(name);
    }
    const alive = names.filter(name => !eliminated.has(name));
    const published = result.publishedAt ? date(result.publishedAt) : null;
    const publishedRanks = published === null ? orderOf(official?.get(episode)) : published <= now ? result.rankings : [];
    // The album may include graveyard entries. Use its exact positions for
    // scoring the episode, but only survivors are eligible for the next poll.
    check(Array.isArray(publishedRanks) && publishedRanks.every(name=>names.includes(name)) &&
      new Set(publishedRanks).size === publishedRanks.length);
    const visible = publishedRanks.filter(name=>!eliminated.has(name));
    check(!publishedRanks.length || fullRanking(alive,visible));
    const outcome = Array.isArray(result.events) && Array.isArray(result.eliminated)
      ? {before:priorRanks, after:publishedRanks, events, eliminated:[...eliminated], starters}
      : null;
    form.push(outcome);
    starters = alive;
    if (weeks.length) {
      const prev = weeks.at(-1);
      check(start > prev.start);
      prev.score = outcome;
    }
    const next = episodes[index+1];
    if (!next || (!next.scheduledAt && !next.releasedAt)) break;
    const target = Number(next.episode);
    check(target > episode && target-episode <= 1);
    const planned = next.scheduledAt ? date(next.scheduledAt) : Infinity;
    const released = next.releasedAt ? date(next.releasedAt) : Infinity;
    // Same start-of-UTC-day lock as scheduled predictions, even after a delay.
    const lock = Math.floor(Math.min(planned,released)/day)*day;
    const closesAt = Math.min(lock, result.rankingsCloseAt ? date(result.rankingsCloseAt) : start + 3*day,
      published ?? (visible.length ? now : Infinity));
    const key = digest([id,episode,target,alive.slice().sort()]);
    const recent = form.slice(-3);
    const usingForm = index > 0 && recent.some(Boolean);
    const quotes = usingForm ? recentPrices(field.filter(civ => alive.includes(civ.name)), seeds, recent) : field;
    weeks.push({ key, quotes, usingForm, episode, target, field:alive, start, lock, closesAt,
      open:now < lock && alive.length >= 3, status:now < closesAt ? 'open' : 'closed',
      official:visible, prior, released:released <= now });
    prior = visible;
    priorRanks = publishedRanks;
  }
  return { id, field, weeks, upcoming, preview:mode === 'preview', now };
}

function teamAt(weeks, entries, index) {
  for (let i=index;i>=0;i--) {
    const team = entries[weeks[i].key]?.team;
    if (team) return {...team, captain:i === index ? team.captain : ''};
  }
  return {names:[],captain:''};
}

function draftBoard(field, week, previous, current) {
  return field.map(civ => {
    const {name} = civ;
    const held = previous.names.includes(name) ? previous : current.names.includes(name) ? current : null;
    const offer = week.quotes.find(quote => quote.name === name);
    // Older saves used fixed opening costs. Only a new signing uses this week's quote.
    const cost = held ? held.costs?.[name] ?? civ.cost : offer?.cost ?? civ.cost;
    return {...civ, cost, held:!!held, out:!week.field.includes(name)};
  });
}

// Keep drafts, submitted orders and fantasy choices distinct. Only release
// aggregate positions after voting closes. Never return another reader's entry.
export function seasonActivity(calendar, ledger, reader, action) {
  if (!calendar) return {code:200,body:{waiting:true}};
  const {field,weeks,preview,now,upcoming} = calendar;
  const saved = ledger.entries?.[reader] ?? {};
  const current = weeks.at(-1);
  const entries = {...saved};
  // Snapshot the rehearsal roster on the first saved swap. Returning to
  // opening week for another trial must not invalidate an existing team.
  const second = preview && weeks.length === 2;
  const firstKey = weeks[0]?.key;
  if (second) {
    const example = {names:['Wassoulou','Tlingit','Luba'],captain:'Tlingit',sample:true};
    const team = saved[current.key]?.openingTeam ?? saved[firstKey]?.team ?? example;
    entries[firstKey] = {...saved[firstKey],team};
  }
  const index = weeks.length - 1;
  const previous = teamAt(weeks,entries,index-1);
  const board = current ? draftBoard(field,current,previous,teamAt(weeks,entries,index)) : [];
  const quoteFor = board => digest(board.map(civ => [civ.name,civ.cost]));
  let code = 200;
  if (action !== undefined) {
    const {type,key,revision,order,names,captain,quote:expectedQuote} = action ?? {};
    const entry = entries[key] ?? {};
    if (!current || key !== current.key || revision !== (entry.revision ?? 0)) code = 409;
    else if (type === 'team') {
      if (!current.open || (expectedQuote !== undefined && expectedQuote !== quoteFor(board))) code = 409;
      else if (!Array.isArray(names) || names.length !== 3 || !canComplete(board,previous.names,names) ||
          !names.includes(captain) || !current.field.includes(captain)) code = 400;
      else {
        if (second) entry.openingTeam = entries[firstKey].team;
        const costs = Object.fromEntries(names.map(name => [name,board.find(civ => civ.name === name).cost]));
        entry.team = {names,captain,costs};
      }
    } else if (type === 'ballot' || type === 'draft') {
      if (current.status !== 'open') code = 409;
      else if (order !== null && !fullRanking(current.field,order)) code = 400;
      else {
        entry[type] = order;
        if (type === 'ballot' && order) entry.draft = order;
      }
    } else code = 400;
    if (code === 200) {
      entry.revision = revision+1;
      entries[key] = entry;
      (ledger.entries ??= {})[reader] = {...saved,[key]:entry};
    }
  }
  const history = weeks.map((week,index) => {
    const {key,episode,target,start,lock,closesAt,open,status,official,prior} = week;
    const entry = entries[key] ?? {};
    const team = teamAt(weeks,entries,index);
    const votes = Object.values(ledger.entries ?? {}).map(person=>person[key]?.ballot)
      .filter(order=>fullRanking(week.field,order));
    const mine = fullRanking(week.field,entry.ballot) ? entry.ballot : null;
    const scores = week.score && team.names.length ?
      scoreTeam(team,week.score.before,week.score.after,week.score.events,week.score.eliminated,week.score.starters) : null;
    const offers = week === current ? draftBoard(field,week,previous,team) : null;
    return {key,episode,target,start,lock,closesAt,open,status,team:{names:team.names,captain:team.captain},scores,sample:!!entry.team?.sample,provisional:!!scores && !week.score.after.length,
      revision:entry.revision ?? 0, mine, count:votes.length,
      rows:status === 'closed' ? aggregateRankings(week.field,votes) : [], official:ranked(official),
      ...(week === current && {
        draft:entry.draft ?? entry.ballot ?? null, prior, previous:previous.names, usingForm:week.usingForm,
        board:offers, quote:quoteFor(offers),
      })};
  });
  return {code,body:{preview,now,upcoming,history}};
}
