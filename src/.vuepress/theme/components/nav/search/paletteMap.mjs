import { aliases, normalizeName } from '../../../../data/historyLinks.mjs';
import { normalizeText, parseEpisodeReference } from './sceneSearch.mjs';
import { usesMapSearch } from './paletteFilters.mjs';
import { parseTileQuery, tileQueryError, mapCommand, mapCommandError, mapOwnerRoute } from './mapSearch.mjs';
import publicConfig from "../../../../../shared/publicConfig.json" with { type: 'json' };
import officialMapConfig from "../../../../../shared/officialMapConfig.json" with { type: 'json' };
import {mapReleaseRequest,parseTimelineSource} from "../../community/official/mapReleaseApi.mjs";
import { displayedTimeline, mapSearchSnapshot } from "../../community/official/mapSearchScope.mjs";
import { mapConfig } from "../../../../data/communityTileMap";
import { s5OwnerList } from "../../community/communityTileMapConstants";

import {readingMarker} from '../../albums/library/readingReturn.js';
const MAP_PATH = "/community-tile-map/";
const UNKNOWN_CITY_ID = 65535;
const MAP_PINS_STORAGE_KEY = "cbr.mapPins.v1";
const SUPABASE_URL = publicConfig.SUPABASE_URL;
const SUPABASE_ANON_KEY = publicConfig.SUPABASE_ANON_KEY;
const SNAPSHOT_TABLE = publicConfig.SNAPSHOT_TABLE;
const SNAPSHOT_MAP_ID = publicConfig.MAP_ID;

// Keep one public city index per tab. A fresh manifest selects the cache key.
async function releasedCityIndex(release, key) {
  const storageKey = 'cbr.search.publicCities.v1';
  try {
    const cached = JSON.parse(sessionStorage.getItem(storageKey));
    if (cached?.key === key && Array.isArray(cached.index?.payload)) return cached.index;
  } catch { /* Storage can be unavailable in private browsing. */ }
  const index = await mapReleaseRequest({ action: 'search', id: release.id, turn: release.last_turn });
  try {
    sessionStorage.setItem(storageKey, JSON.stringify({ key, index }));
  } catch { /* The in-memory index still works if storage is full. */ }
  return index;
}

function readMapPinsFromStorage() {
  if (typeof window === "undefined") {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(MAP_PINS_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed;
  } catch (error) {
    return [];
  }
}

function parseSnapshotId(value) {
  const raw = String(value || "").trim();
  if (!raw) {
    return "";
  }
  try {
    return decodeURIComponent(raw);
  } catch (error) {
    return raw;
  }
}

function ownerNameForId(ownerId) {
  if (!Number.isFinite(ownerId) || ownerId < 0) {
    return "";
  }
  const owner = Array.isArray(s5OwnerList) ? s5OwnerList[ownerId] : null;
  return owner && owner.name ? String(owner.name).trim() : "";
}


const ownerNames = owner => [owner, ...(aliases.s5[owner] || [])];
const ownerByName = new Map(s5OwnerList.flatMap(({ name }) =>
  ownerNames(name.trim()).map(alias => [normalizeName(alias), name.trim()])));

function ownerItem(name, snapshotId = '', label = '') {
  const ownerName = name.trim();
  return {
    id: 'map-owner:' + snapshotId + ':' + ownerName,
    type: 'mapOwner', title: ownerName, subtitle: label || 'Season 5 · Map owner', ownerName, snapshotId,
    to: mapOwnerRoute(ownerName, snapshotId),
    searchText: normalizeText(['owner', ...ownerNames(ownerName), 'map civ', label].join(' ')),
  };
}

export function mapItems() {
  return [{
    id: 'map:overview', type: 'map', title: 'Season 5 Map',
    subtitle: 'Season 5 · Timeline, civilizations and contrast', path: MAP_PATH,
    searchText: normalizeText('community tile map live overlays snapshots'),
  }, ...s5OwnerList.map(owner => ownerItem(owner.name))];
}

export const paletteMapComputed = {
    protectedMarker() {
      if(!this.hideSpoilers)return null;
      return readingMarker(officialMapConfig.episodeMarkers,this.$spoilers.reached.s5);
    },
    displayedSnapshot() {
      if (!this.isOpen || this.selectedScope || !this.$route.path.includes(MAP_PATH) || !displayedTimeline.value) return null;
      if (this.hideSpoilers && !(displayedTimeline.value.frame.turn<=this.protectedMarker?.turn))return null;
      return mapSearchSnapshot(displayedTimeline.value);
    },
    displayedMapItems() {
      return this.displayedSnapshot ? this.buildSnapshotScopedItems(this.displayedSnapshot) : [];
    },
    snapshotScope() {
      if (this.selectedScope && !this.hideSpoilers) return this.selectedScope;
      const snapshot = this.displayedSnapshot;
      if (snapshot) return { mode: "snapshot", id: snapshot.id, label: snapshot.episode_label };
      if (this.hideSpoilers) return {mode:'protected',id:'',label:'Season 5 · Through Episode '+this.protectedMarker?.episode};
      if (this.$route.path.includes(MAP_PATH)) {
        const query = this.$route.query;
        if ("episode" in query || "turn" in query) return { mode: "pending", id: "", label: "" };
        const id = parseSnapshotId(query.snapshot);
        if (id) return { mode: "snapshot", id, label: "" };
      }
      return { mode: "live", id: "", label: "" };
    },

    explicitOwner() {
      return /^owner\s*:\s*(.+)$/i.exec(this.query.trim())?.[1] || '';
    },
    mapError() {
      if (this.explicitOwner && !ownerByName.has(normalizeName(this.explicitOwner))) return 'Unknown Season 5 map owner.';
      return tileQueryError(this.query) || mapCommandError(this.query);
    },
    mapShortcut() {
      const command = mapCommand(this.query);
      if (command && this.hideSpoilers) {
        if(command.id==='map:latest' && this.protectedMarker)return mapCommand('map episode '+this.protectedMarker.episode);
        return command.turn<=this.protectedMarker?.turn ? command : null;
      }
      if (command) return command;
      if (this.snapshotScope.mode === 'pending') return null;
      const { id, label } = this.snapshotScope;
      const tile = parseTileQuery(this.query);
      if (tile) return {
        id: 'map-tile:' + tile.key, type: 'mapTile', title: 'Tile ' + tile.key, score: 9999,
        subtitle: label || 'Season 5 · Community tile map', tileKey: tile.key, snapshotId: id,
        to: { path: MAP_PATH, query: { tile: tile.key }, hash: '#tile-' + tile.key },
      };
      const owner = ownerByName.get(normalizeName(this.explicitOwner));
      return owner ? { ...ownerItem(owner, id, label), score: 9800 } : null;
    },
    mapIntent() {
      return Boolean(this.explicitOwner || parseTileQuery(this.query) || this.mapError || mapCommand(this.query));
    },
    mapAvailable() {
      return (!this.hideSpoilers || !!this.protectedMarker) && (!this.season || this.season === 's5') && !this.episodePath;
    },
    wantsMap() {
      if (!this.isOpen || this.hideSpoilers || !this.mapAvailable || !usesMapSearch(this.activeCategory) || this.mapIntent) return false;
      const text = this.query.trim();
      if (this.activeCategory === 'map') return true;
      return text.length >= 2 && !parseEpisodeReference(text) &&
        !/^(?:(?:season|s)\s*\d+|(?:episode|ep|part|pr)\s*\d+|\w+ \d+, \d{4}$)/i.test(text);
    },
};

export const paletteMapMethods = {
    mapAction(item) {
      if (item.type !== 'competitor' || item.season !== 's5' || !this.mapAvailable || this.snapshotScope.mode === 'pending') return null;
      return { ...ownerItem(item.title, this.snapshotScope.id, this.snapshotScope.label), id: 'focus:' + item.id };
    },
    isMapScopedItem(item) {
      if (!item || !item.type) {
        return false;
      }
      return item.type === "mapCity" || item.type === "mapOwner";
    },

    activeSearchItems() {
      // Never mix a live city index, saved pins or a previous snapshot into
      // protected results. On the map we can search the safe displayed frame.
      if(this.hideSpoilers){
        const safe=this.allItems.filter(item=>!item.type.startsWith('map') || item.id==='map:overview' ||
          (item.type==='mapOwner' && !item.snapshotId));
        return [...safe,...this.displayedMapItems.filter(item=>item.type==='mapCity')];
      }
      if (!this.mapAvailable || this.snapshotScope.mode === "pending") return this.allItems.filter(item => !item.type.startsWith("map"));
      if (this.snapshotScope.mode !== "snapshot" || !this.snapshotScope.id) {
        return this.allItems;
      }
      const scopedMapItems = this.displayedSnapshot ? this.displayedMapItems :
        this.snapshotIndexesById[this.snapshotScope.id] || [];
      const baseItems = this.allItems.filter(
        (item) => !this.isMapScopedItem(item)
      );
      return [...baseItems, ...scopedMapItems];
    },

    syncScopeFromRoute() {
      this._snapshotScopeRequestId = (this._snapshotScopeRequestId || 0) + 1;
      this.selectedScope = null;
    },

    async ensureSnapshotScope(snapshotId) {
      const requestId = (this._snapshotScopeRequestId || 0) + 1;
      this._snapshotScopeRequestId = requestId;
      const nextId = String(snapshotId || "").trim();
      if (!nextId) {
        return;
      }
      if(officialMapConfig.enabled&&nextId.startsWith('timeline:')) {
        const source=parseTimelineSource(nextId);
        this.selectedScope={mode:'snapshot',id:nextId,label:source?`Turn ${source.turn}`:'Unavailable turn'};
        await this.loadSnapshotIndex(nextId);return;
      }
      await this.loadSnapshotList();
      if (requestId !== this._snapshotScopeRequestId) return;
      const snapshot = this.snapshotList.find((entry) => entry.id === nextId);
      const staticMatch = nextId.match(
        /^s5-episode-([0-9]+(?:-[0-9]+)?)$/i
      );
      const label = snapshot
        ? this.formatSnapshotTitle(snapshot)
        : staticMatch
        ? `Episode ${staticMatch[1].replace(/-/g, ".")} Snapshot`
        : this.snapshotScope.label || "Snapshot";
      this.selectedScope = {
        mode: "snapshot",
        id: nextId,
        label,
      };
      await this.loadSnapshotIndex(nextId);
    },

    clearSnapshotScope() {
      this._snapshotScopeRequestId = (this._snapshotScopeRequestId || 0) + 1;
      this.activeIndex = 0;
      this.selectedScope = {
        mode: "live",
        id: "",
        label: "",
      };
      if (this.wantsMap) this.loadMapCities();
      if (this.$refs.searchInput) {
        this.$refs.searchInput.focus();
      }
    },

    formatSnapshotTitle(snapshot) {
      if (!snapshot) {
        return "Snapshot";
      }
      const label = String(snapshot.episode_label || "Snapshot").trim();
      return label || "Snapshot";
    },

    async loadSnapshotList(force = false) {
      if (
        this.snapshotListLoading ||
        (!force && this.snapshotListLoaded)
      ) {
        return;
      }
      this.snapshotListLoading = true;
      if (typeof window === "undefined") {
        this.snapshotListLoading = false;
        return;
      }
      try {
        const endpoint = `${SUPABASE_URL}/rest/v1/${SNAPSHOT_TABLE}?map_id=eq.${SNAPSHOT_MAP_ID}&is_published=eq.true&select=id,episode_label,episode_at,created_at&order=episode_at.desc.nullslast,created_at.desc`;
        const response = await fetch(endpoint, {
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          },
        });
        if (!response.ok) {
          throw new Error("Snapshot list request failed");
        }
        const data = await response.json();
        this.snapshotList = Array.isArray(data) ? data : [];
        this.snapshotListLoaded = true;
        this.snapshotSearchItems = this.snapshotList.map((entry) => ({
          id: `snapshot:${entry.id}`,
          type: "mapSnapshot",
          title: this.formatSnapshotTitle(entry),
          subtitle: "Set search scope to snapshot",
          snapshotId: entry.id,
          snapshotLabel: this.formatSnapshotTitle(entry),
          searchText: normalizeText(
            `snapshot ${entry.episode_label || ""} ${entry.episode_at || ""} ${
              entry.created_at || ""
            } ${entry.id}`
          ),
        }));
      } catch (error) {
        this.snapshotListLoaded = false;
      } finally {
        this.snapshotListLoading = false;
      }
    },

    async loadSnapshotIndex(snapshotId) {
      const id = String(snapshotId || "").trim();
      if (!id || this.snapshotIndexesById[id] || this.snapshotIndexLoading) {
        return;
      }
      this.snapshotIndexLoading = true;
      try {
        if(officialMapConfig.enabled&&id.startsWith('timeline:')) {
          const source=parseTimelineSource(id);
          if(!source)return;
          const result=await mapReleaseRequest({action:'search',history:source.history,turn:source.turn});
          this.snapshotIndexesById={...this.snapshotIndexesById,[id]:this.buildSnapshotScopedItems(result)};
          return;
        }
        const staticMatch = id.match(
          /^s5-episode-([0-9]+(?:-[0-9]+)?)$/i
        );
        if (staticMatch) {
          const response = await fetch(`/community/snapshots/${id}.json`);
          if (!response.ok) {
            return;
          }
          const payload = await response.json();
          const snapshot = {
            id,
            episode_label: `Episode ${staticMatch[1].replace(
              /-/g,
              "."
            )} Snapshot`,
            payload,
          };
          this.snapshotIndexesById = {
            ...this.snapshotIndexesById,
            [id]: this.buildSnapshotScopedItems(snapshot),
          };
          return;
        }
        const endpoint = `${SUPABASE_URL}/rest/v1/${SNAPSHOT_TABLE}?id=eq.${encodeURIComponent(
          id
        )}&map_id=eq.${SNAPSHOT_MAP_ID}&is_published=eq.true&select=id,episode_label,payload&limit=1`;
        const response = await fetch(endpoint, {
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          },
        });
        if (!response.ok) {
          return;
        }
        const rows = await response.json();
        const snapshot = Array.isArray(rows) && rows.length ? rows[0] : null;
        if (!snapshot) {
          return;
        }
        const scopedItems = this.buildSnapshotScopedItems(snapshot);
        this.snapshotIndexesById = {
          ...this.snapshotIndexesById,
          [id]: scopedItems,
        };
      } catch (error) {
        // No-op: fall back to live map index.
      } finally {
        this.snapshotIndexLoading = false;
      }
    },

    buildSnapshotScopedItems(snapshot) {
      const payload = Array.isArray(snapshot && snapshot.payload)
        ? snapshot.payload
        : [];
      const snapshotId = String((snapshot && snapshot.id) || "").trim();
      const snapshotLabel = this.formatSnapshotTitle(snapshot);
      if (!snapshotId || !payload.length) {
        return [];
      }
      const cityItems = [];
      const ownerItems = [];
      const ownerSet = new Set();
      const citySeen = new Set();
      payload.forEach((entry, index) => {
        if (!entry || typeof entry !== "object") {
          return;
        }
        const tileKey = parseTileQuery(entry.tile_key || entry.tileKey);
        const normalizedTileKey = tileKey ? tileKey.key : "";
        const rowPayload =
          entry.payload && typeof entry.payload === "object"
            ? entry.payload
            : {};
        const city =
          rowPayload.city && typeof rowPayload.city === "object"
            ? rowPayload.city
            : null;
        if (city && city.name && normalizedTileKey) {
          const cityName = String(city.name || "").trim();
          if (cityName) {
            const cityId = `snapshot-city:${snapshotId}:${cityName}:${normalizedTileKey}`;
            if (!citySeen.has(cityId)) {
              citySeen.add(cityId);
              cityItems.push({
                id: cityId,
                type: "mapCity",
                title: cityName,
                subtitle: `${snapshotLabel} · Tile ${normalizedTileKey}`,
                tileKey: normalizedTileKey,
                cityName,
                snapshotId,
                snapshotLabel,
                to: {
                  path: MAP_PATH,
                  query: {
                    snapshot: snapshotId,
                    city: cityName,
                    tile: normalizedTileKey,
                  },
                  hash: `#tile-${normalizedTileKey}`,
                },
                searchText: normalizeText(
                  `city ${cityName} map tile ${normalizedTileKey} ${snapshotLabel}`
                ),
              });
            }
          }
        }
        const ownerId =
          Number.isFinite(rowPayload.owner) && rowPayload.owner >= 0
            ? rowPayload.owner
            : city && Number.isFinite(city.owner)
            ? city.owner
            : null;
        if (Number.isFinite(ownerId)) {
          ownerSet.add(ownerId);
        }
      });
      Array.from(ownerSet)
        .sort((a, b) => a - b)
        .forEach((ownerId) => {
          const ownerName = ownerNameForId(ownerId);
          if (!ownerName) {
            return;
          }
          ownerItems.push(ownerItem(ownerName, snapshotId, snapshotLabel));
        });
      return [...cityItems, ...ownerItems];
    },

    async loadMapCities() {
      if (this.mapLoading || (this.mapCitiesLoaded && !officialMapConfig.enabled) || typeof window === "undefined") {
        return;
      }
      this.mapLoading = true;
      try {
        if (officialMapConfig.enabled) {
          const { active } = await mapReleaseRequest({ action: 'manifest' });
          const releaseKey = active && `${active.id}:${active.last_turn}`;
          if (releaseKey && releaseKey === this._cityReleaseKey) return;
          this.allItems = this.allItems.filter(item => item.type !== 'mapCity');
          this._cityReleaseKey = null;
          if (!active) return;
          const result = await releasedCityIndex(active, releaseKey);
          this.allItems.push(...this.buildSnapshotScopedItems(result).filter(item => item.type === 'mapCity'));
          this._cityReleaseKey = releaseKey;
          return;
        }
        const sourceUrl =
          this.$withBase && mapConfig && mapConfig.stateCacheUrl
            ? this.$withBase(mapConfig.stateCacheUrl)
            : mapConfig.stateCacheUrl;
        if (!sourceUrl) {
          return;
        }
        const response = await fetch(sourceUrl);
        if (!response.ok) {
          return;
        }
        const data = await response.json();
        const cityItems = this.buildMapCityItems(data);
        if (!cityItems.length) {
          return;
        }
        this.allItems = [...this.allItems, ...cityItems];
        this.mapCitiesLoaded = true;
      } catch (error) {
        this.mapCitiesLoaded = false;
      } finally {
        this.mapLoading = false;
      }
    },

    loadMapPins() {
      const pinItems = this.buildMapPinItems(readMapPinsFromStorage());
      const nonPinItems = this.allItems.filter(
        (item) => item.type !== "mapPin"
      );
      this.allItems = [...nonPinItems, ...pinItems];
    },

    buildMapPinItems(pins) {
      if (!Array.isArray(pins) || !pins.length) {
        return [];
      }
      const items = [];
      const seen = new Set();
      pins.forEach((pin, index) => {
        if (!pin || typeof pin !== "object") {
          return;
        }
        const name = String(pin.name || "").trim();
        if (!name) {
          return;
        }
        const primaryTile = parseTileQuery(pin.tileKey);
        const fallbackTile = primaryTile ? null : parseTileQuery(pin.tile);
        const tileKey = primaryTile
          ? primaryTile.key
          : fallbackTile
          ? fallbackTile.key
          : "";
        const cityName = this.parseCityName(String(pin.cityName || ""));
        const ownerName = this.parseCityName(String(pin.ownerName || ""));
        const normalizedName = normalizeText(name);
        if (!normalizedName || seen.has(normalizedName)) {
          return;
        }
        seen.add(normalizedName);
        const subtitleBits = ["Saved map pin"];
        if (cityName) {
          subtitleBits.push(cityName);
        } else if (ownerName) {
          subtitleBits.push(ownerName);
        }
        if (tileKey) {
          subtitleBits.push(`Tile ${tileKey}`);
        }
        const query = {};
        if (ownerName) {
          query.owner = ownerName;
        }
        if (cityName) {
          query.city = cityName;
        }
        if (tileKey) {
          query.tile = tileKey;
        }
        items.push({
          id: `map-pin:${index}:${normalizedName}`,
          type: "mapPin",
          title: name,
          subtitle: subtitleBits.join(" · "),
          tileKey,
          cityName,
          ownerName,
          to: {
            path: MAP_PATH,
            query,
            hash: tileKey ? `#tile-${tileKey}` : "",
          },
          searchText: normalizeText(
            `pin ${name} ${cityName} ${ownerName} tile ${tileKey}`
          ),
        });
      });
      return items;
    },

    buildMapCityItems(data) {
      const width = Number(data && data.width);
      const cityIdArray = Array.isArray(data && data.cityId) ? data.cityId : [];
      const cities = Array.isArray(data && data.cities) ? data.cities : [];
      if (!Number.isFinite(width) || width <= 0 || !cityIdArray.length) {
        return [];
      }
      const tileByCityId = new Map();
      for (let index = 0; index < cityIdArray.length; index += 1) {
        const cityId = cityIdArray[index];
        if (!Number.isFinite(cityId) || cityId === UNKNOWN_CITY_ID) {
          continue;
        }
        if (tileByCityId.has(cityId)) {
          continue;
        }
        const col = index % width;
        const row = Math.floor(index / width);
        tileByCityId.set(cityId, `${col},${row}`);
      }

      const items = [];
      const dedupe = new Set();
      cities.forEach((city) => {
        if (!city || !Number.isFinite(city.id)) {
          return;
        }
        const cityName = String(city.name || "").trim();
        if (!cityName) {
          return;
        }
        const tileKey = tileByCityId.get(city.id);
        if (!tileKey) {
          return;
        }
        const id = `map-city:${city.id}:${cityName}`;
        if (dedupe.has(id)) {
          return;
        }
        dedupe.add(id);
        items.push({
          id,
          type: "mapCity",
          title: cityName,
          subtitle: `Map city · Tile ${tileKey}`,
          tileKey,
          cityName,
          to: {
            path: MAP_PATH,
            query: { city: cityName, tile: tileKey },
            hash: `#tile-${tileKey}`,
          },
          searchText: normalizeText(`city ${cityName} map tile ${tileKey}`),
        });
      });
      return items;
    },

    async selectSnapshotScope(item) {
      const snapshotId =
        item && item.snapshotId ? String(item.snapshotId).trim() : "";
      if (!snapshotId) {
        return;
      }
      await this.ensureSnapshotScope(snapshotId);
      if (!this.isOpen) return;
      this.query = '';
      this.activeCategory = 'map';
      this.activeIndex = 0;
      if (this.$refs.searchInput) {
        this.$refs.searchInput.focus();
        this.$refs.searchInput.select();
      }
    },

    withSnapshotScope(target, item) {
      if (!target || item?.directMap) {
        return target;
      }
      const snapshotId =
        (item && item.snapshotId) ||
        (this.snapshotScope.mode === "snapshot" ? this.snapshotScope.id : "");
      if (!snapshotId || typeof target !== "object") {
        return target;
      }
      const path = String(target.path || "");
      if (!path.includes("/community-tile-map")) {
        return target;
      }
      return {
        ...target,
        query: {
          ...(target.query || {}),
          snapshot: snapshotId,
        },
      };
    },

    parseCityName(value) {
      const raw = String(value || "").trim();
      if (!raw) {
        return "";
      }
      try {
        return decodeURIComponent(raw);
      } catch (error) {
        return raw;
      }
    },
};
