import { normalizeText } from '../../nav/search/sceneSearch.mjs';
import { parseTileQuery } from '../map/mapCoordinates.mjs';
import { civilizationName, roster } from './civilizationDisplay.mjs';
import { timelineEventHistory } from './timelineSummary.mjs';

export function episodeRanges(markers, first, end, pages = []) {
  const metadata = new Map();
  for (const { path, frontmatter: meta } of pages) {
    const match = /^\/albums\/s5\/Episode(\d+(?:\.\d+)?)\/$/i.exec(path);
    if (!match || meta.exclude) continue;
    metadata.set(Number(match[1]), {
      title: meta.title?.replace(/^Episode\s*[\d.]+\s*:\s*/i, '') || '',
      date: meta.release_date || '',
    });
  }
  const visible = markers.filter(m => m.turn >= first && m.turn <= end);
  return visible.map(({episode,turn}, i) => ({
    episode, turn, start: i ? visible[i-1].turn + 1 : first,
    ...metadata.get(Number(episode)),
  }));
}

export const episodeAt = (ranges, turn) => ranges.find(m => turn >= m.start && turn <= m.turn);
export const tileKey = (index, map) => `${index % map.width},${map.height - 1 - Math.floor(index / map.width)}`;
export const signed = value => (value>0?'+':'') + value.toLocaleString('en');
export const civLabel = (release,id) => civilizationName(release.civilizations.find(c => c.ownerId === id)?.name || roster[id]?.name || 'Unclaimed');

// Preserve the distinction between a capture and a later city built on the
// same site. Search and details never use a name from a future turn.
export function cityRecords(release, turn) {
  const byTile = new Map(), cities = [], liberations = new Map();
  for (const event of release.events) {
    if (event.turn > turn) break;
    if (event.kind==='message' && /\bliberat(?:ed|ion)\b/i.test(event.text)) {
      const messages=liberations.get(event.turn)||[];
      messages.push(normalizeText(event.text));
      liberations.set(event.turn,messages);
    }
    if (!['found','capture','raze'].includes(event.kind)) continue;
    for (const index of event.tiles) {
      const last = byTile.get(index);
      if (event.kind === 'found') {
        const record = { index, name: event.name, owner: event.owner, founder: event.owner,
          founded: event.turn, id: event.city, transfers: [], destroyed: null };
        cities.push(record);
        byTile.set(index, record);
      } else if (last && last.destroyed === null) {
        if (event.kind === 'raze') last.destroyed = event.turn;
        else if (event.owner !== last.owner) {
          last.transfers.push({ from: last.owner, to: event.owner, turn: event.turn });
          last.owner = event.owner;
        }
      }
    }
  }
  // A recapture by the founder alone does not establish a liberation.
  for(const city of cities)for(const change of city.transfers){
    if(liberations.get(change.turn)?.some(text=>text.includes(normalizeText(city.name))))change.liberated=true;
  }
  return { cities, byTile };
}

export function tileHistory(release,index,turn) {
  const changes=[];
  for(const event of release.events) {
    if(event.turn>turn)break;
    if(!['claim','found','capture'].includes(event.kind) || !event.tiles.includes(index))continue;
    if(changes.at(-1)?.owner!==event.owner)changes.push({turn:event.turn,owner:event.owner});
  }
  return changes;
}

export function mapResults(query, release, turn, ranges, records, end) {
  const q = normalizeText(query);
  if (!q) return [];
  const key = parseTileQuery(q)?.key;
  if (key) return [{ type:'tile', key, name:'Tile ' + key, detail:'Turn ' + turn }];
  const command = /^(ep(?:isode)?|e|turn|t)?\s*#?(\d+(?:\.\d+)?)$/.exec(q);
  const results = [];
  if (command) {
    const number = Number(command[2]);
    const episode = ranges.find(m => Number(m.episode) === number);
    if (episode && !command[1]?.startsWith('t')) results.push(episodeResult(episode));
    if (!command[1]?.startsWith('e') && Number.isInteger(number) && number >= release.firstTurn && number <= end) {
      const marker = episodeAt(ranges, number);
      results.push({type:'turn', turn:number, name:'Turn ' + number, detail:marker ? 'Episode ' + marker.episode : 'Game turn'});
    }
    return results;
  }
  for (const {ownerId:id} of release.civilizations) {
    const name = civLabel(release,id), leader = roster[id]?.leader;
    if (normalizeText([name,roster[id]?.name,leader].join(' ')).includes(q))
      results.push({type:'civilization',id,name,detail:leader || 'Civilization'});
  }
  const terms=q.split(/\s+/);
  for (const city of records.cities) {
    const owner=civLabel(release,city.owner);
    const matches=normalizeText(city.name+' '+owner);
    if (!terms.every(word=>matches.includes(word))) continue;
    results.push({type:'city', id:city.owner, name:city.name, key:tileKey(city.index,release.map),
      turn:city.destroyed == null ? turn : Math.max(city.founded, city.destroyed - 1),
      detail:city.destroyed == null ? 'City · ' + owner : owner + ' · Destroyed T' + city.destroyed});
  }
  for (const marker of ranges) {
    if (normalizeText('Episode ' + marker.episode + ' ' + marker.title).includes(q)) results.push(episodeResult(marker));
  }
  const score = r => normalizeText(r.name) === q ? 0 : normalizeText(r.name).startsWith(q) ? 1 : 2;
  return results.sort((a,b) => score(a)-score(b)).slice(0,30);
}

function episodeResult(m) {
  return { type:'episode',name:'Episode '+m.episode,detail:[m.title,'Turn '+m.turn].filter(Boolean).join(' · '),turn:m.turn };
}

// Index locations and participants in event order, before ownership changes.
export function exploreEvents(release, end, ranges) {
  const events = release.events.filter(e => e.turn <= end);
  const history = timelineEventHistory({...release,events});
  const owners = new Map();
  const aliases = release.civilizations.map(({ownerId:id, name}) => [id, [...new Set([name,roster[id]?.name]
    .filter(Boolean).map(n => ' '+normalizeText(civilizationName(n))+' '))]]);
  const prior = new Map(), names = new Map(), locations = new Map();
  events.forEach((event,i) => {
    if (event.kind==='found')for(const tile of event.tiles)names.set(tile,event.name);
    if (event.kind!=='claim' && event.tiles.length)locations.set(i,event.tiles.map(tile=>names.get(tile)).filter(Boolean));
    if (!['found','capture','raze'].includes(event.kind)) return;
    for (const tile of event.tiles) {
      prior.set(i,owners.get(tile));
      if (event.kind === 'raze') {owners.delete(tile);names.delete(tile);}
      else owners.set(tile,event.owner);
    }
  });
  return history.filter(row=>!['claims','sessions'].includes(row.category)).map(row => {
    const raw = events[row.order];
    const words = ' '+normalizeText(row.text).replace(/[^\p{L}\p{N}]+/gu,' ')+' ';
    const ids = new Set([prior.get(row.order),raw.owner].filter(id=>id>=0));
    for (const [id,names] of aliases) if (names.some(name=>words.includes(name))) ids.add(id);
    return { ...row, tiles:raw.tiles, city:normalizeText(locations.get(row.order)?.join(' ') || (row.category==='cities'?row.text:'')), owners:[...ids], episode:episodeAt(ranges,row.turn)?.episode,
      search:normalizeText('Turn '+row.turn+' '+row.text+' '+[...ids].map(id=>roster[id]?.name).join(' ')) };
  });
}

export function compareFrames(from, to, events) {
  let changed = 0, founded = 0, captured = 0, lost = 0;
  const gains = new Map(), losses = new Map();
  for (let i=0;i<to.owners.length;i++) {
    const a=from.owners[i], b=to.owners[i];
    if (a===b) continue;
    changed++;
    if (a>=0) losses.set(a,(losses.get(a)||0)+1);
    if (b>=0) gains.set(b,(gains.get(b)||0)+1);
  }
  for (const e of events) {
    if (e.turn>to.turn) break;
    if (e.turn<=from.turn) continue;
    if (e.kind==='found') founded+=e.tiles.length;
    if (e.kind==='capture') captured+=e.tiles.length;
    if (e.kind==='raze') lost+=e.tiles.length;
  }
  return { changed, founded, captured, lost, gains, losses };
}
