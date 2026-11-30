import type { GeoCoordinate, StationStatus } from '../types'

const STATION_GPS_CACHE_KEY = 'checkrail_station_gps_cache_v2'

interface NominatimCandidate {
  coord: GeoCoordinate
  cls?: string
  type?: string
  displayName?: string
}

function normalizeKey(name: string): string {
  return name.toLowerCase().replace(/\s+/g, ' ').trim()
}

function cleanForSearch(name: string): string {
  return name
    .replace(/\./g, '')
    .replace(/\b(jn|junction|terminus|trm|ctl|central|cantt|nr|ne|mcs|mcsc)\b/gi, '')
    .replace(/\s+[a-zA-Z]$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function haversineKm(a: GeoCoordinate, b: GeoCoordinate): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const sinLat = Math.sin(dLat / 2)
  const sinLng = Math.sin(dLng / 2)
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
}

export function loadStationGpsCache(): Record<string, GeoCoordinate> {
  try {
    const raw = localStorage.getItem(STATION_GPS_CACHE_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

export function getCachedStationCoord(stationName: string): GeoCoordinate | null {
  const cache = loadStationGpsCache()
  return cache[normalizeKey(stationName)] || null
}

function saveStationGpsCache(cache: Record<string, GeoCoordinate>): void {
  try {
    localStorage.setItem(STATION_GPS_CACHE_KEY, JSON.stringify(cache))
  } catch {
    // ignore storage quota errors
  }
}

interface NominatimResult {
  candidates: NominatimCandidate[]
  rateLimited: boolean
}

async function queryNominatimCandidates(query: string): Promise<NominatimResult> {
  try {
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&countrycodes=in&limit=5`
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
      },
    })
    if (res.status === 429) {
      return { candidates: [], rateLimited: true }
    }
    if (!res.ok) return { candidates: [], rateLimited: false }
    const data = await res.json()
    if (!Array.isArray(data)) return { candidates: [], rateLimited: false }

    const results: NominatimCandidate[] = []
    for (const item of data) {
      const lat = parseFloat(item.lat)
      const lng = parseFloat(item.lon)
      if (!isNaN(lat) && !isNaN(lng)) {
        results.push({
          coord: { lat, lng },
          cls: typeof item.class === 'string' ? item.class : undefined,
          type: typeof item.type === 'string' ? item.type : undefined,
          displayName: typeof item.display_name === 'string' ? item.display_name : undefined,
        })
      }
    }
    return { candidates: results, rateLimited: false }
  } catch {
    // ignore network/rate-limit error
  }
  return { candidates: [], rateLimited: false }
}

function pickBestCandidate(
  candidates: NominatimCandidate[],
  anchor: GeoCoordinate | null
): GeoCoordinate | null {
  if (candidates.length === 0) return null

  // Prefer mainline railway stations over metro/subway hits when available
  const nonMetro = candidates.filter(
    (c) =>
      c.type !== 'subway' &&
      !(c.displayName && /\bmetro\b/i.test(c.displayName))
  )
  const pool = nonMetro.length > 0 ? nonMetro : candidates

  if (!anchor) {
    const railwayHit = pool.find((c) => c.cls === 'railway')
    return (railwayHit || pool[0]).coord
  }

  let best = pool[0]
  let bestDist = haversineKm(anchor, best.coord)
  for (let i = 1; i < pool.length; i++) {
    const dist = haversineKm(anchor, pool[i].coord)
    if (dist < bestDist) {
      bestDist = dist
      best = pool[i]
    }
  }
  return best.coord
}

function getAnchorCoord(
  idx: number,
  resolved: Array<GeoCoordinate | null>,
  stations: StationStatus[]
): GeoCoordinate | null {
  let prevIdx = -1
  let nextIdx = -1
  for (let i = idx - 1; i >= 0; i--) {
    if (resolved[i] !== null) {
      prevIdx = i
      break
    }
  }
  for (let i = idx + 1; i < resolved.length; i++) {
    if (resolved[i] !== null) {
      nextIdx = i
      break
    }
  }

  if (prevIdx !== -1 && nextIdx !== -1) {
    const prevCoord = resolved[prevIdx]!
    const nextCoord = resolved[nextIdx]!
    const span = stations[nextIdx].distanceFromSourceKm - stations[prevIdx].distanceFromSourceKm
    const frac =
      span > 0
        ? Math.max(0, Math.min(1, (stations[idx].distanceFromSourceKm - stations[prevIdx].distanceFromSourceKm) / span))
        : (idx - prevIdx) / (nextIdx - prevIdx)
    return {
      lat: prevCoord.lat + frac * (nextCoord.lat - prevCoord.lat),
      lng: prevCoord.lng + frac * (nextCoord.lng - prevCoord.lng),
    }
  }

  if (prevIdx !== -1) return resolved[prevIdx]
  if (nextIdx !== -1) return resolved[nextIdx]
  return null
}

function isOutlierBetweenNeighbors(
  coord: GeoCoordinate,
  idx: number,
  resolved: Array<GeoCoordinate | null>,
  stations: StationStatus[]
): boolean {
  let prevIdx = -1
  let nextIdx = -1
  for (let i = idx - 1; i >= 0; i--) {
    if (resolved[i] !== null) {
      prevIdx = i
      break
    }
  }
  for (let i = idx + 1; i < resolved.length; i++) {
    if (resolved[i] !== null) {
      nextIdx = i
      break
    }
  }

  if (prevIdx !== -1 && nextIdx !== -1) {
    const prevCoord = resolved[prevIdx]!
    const nextCoord = resolved[nextIdx]!
    const directKm = haversineKm(prevCoord, nextCoord)
    const viaCurKm = haversineKm(prevCoord, coord) + haversineKm(coord, nextCoord)
    const railSpanKm = Math.max(
      0,
      stations[nextIdx].distanceFromSourceKm - stations[prevIdx].distanceFromSourceKm
    )
    const maxAllowedKm = Math.max(directKm * 1.8, railSpanKm * 1.5) + 120
    return viaCurKm > maxAllowedKm
  }

  if (prevIdx !== -1) {
    const railGapKm = Math.max(
      0,
      stations[idx].distanceFromSourceKm - stations[prevIdx].distanceFromSourceKm
    )
    if (railGapKm > 0 && haversineKm(resolved[prevIdx]!, coord) > railGapKm * 1.8 + 150) {
      return true
    }
  }

  return false
}

async function fetchRealStationCoord(
  stationName: string,
  anchor: GeoCoordinate | null
): Promise<{ coord: GeoCoordinate | null; rateLimited: boolean }> {
  const cleaned = cleanForSearch(stationName)
  // 1. Try railway station search first
  const railRes = await queryNominatimCandidates(`${cleaned || stationName} railway station`)
  if (railRes.rateLimited) return { coord: null, rateLimited: true }
  const railHit = pickBestCandidate(railRes.candidates, anchor)
  if (railHit) return { coord: railHit, rateLimited: false }

  // 2. Fallback to city/town name in India
  if (cleaned) {
    await sleep(1100)
    const placeRes = await queryNominatimCandidates(`${cleaned}, India`)
    if (placeRes.rateLimited) return { coord: null, rateLimited: true }
    const placeHit = pickBestCandidate(placeRes.candidates, anchor)
    if (placeHit) return { coord: placeHit, rateLimited: false }
  }
  return { coord: null, rateLimited: false }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Dynamically fetches real GPS coordinates for a train's stations via OpenStreetMap Nominatim,
 * caching each resolved station in browser storage so repeat visits require 0 lookups.
 * Any station that cannot be geocoded (or fails route continuity checks) is interpolated
 * between its nearest resolved neighbors.
 */
export async function resolveTrainRouteCoordinatesDynamic(
  stations: StationStatus[],
  onProgress?: (resolvedCount: number, totalCount: number) => void,
  isCancelled?: () => boolean
): Promise<StationStatus[]> {
  const cache = loadStationGpsCache()
  const resolved: Array<GeoCoordinate | null> = stations.map((s) => {
    if (s.coordinates && s.coordinates.lat > 0 && s.coordinates.lng > 0) {
      return s.coordinates
    }
    return cache[normalizeKey(s.name)] || null
  })

  let completed = resolved.filter((c) => c !== null).length
  onProgress?.(completed, stations.length)

  for (let i = 0; i < stations.length; i++) {
    if (isCancelled?.()) return stations
    if (resolved[i] !== null) continue

    const anchor = getAnchorCoord(i, resolved, stations)
    const { coord, rateLimited } = await fetchRealStationCoord(stations[i].name, anchor)
    if (rateLimited) {
      // Stop hammering Nominatim when rate-limited; remaining stations will be interpolated
      break
    }
    if (coord && !isOutlierBetweenNeighbors(coord, i, resolved, stations)) {
      resolved[i] = coord
      cache[normalizeKey(stations[i].name)] = coord
      saveStationGpsCache(cache)
    }

    completed++
    onProgress?.(Math.min(completed, stations.length), stations.length)

    // Respect Nominatim 1 req/sec rate limit between uncached requests
    if (i < stations.length - 1) {
      await sleep(1100)
    }
  }

  // Prune any cached/pre-supplied station coordinates that are clear geographic outliers
  let cacheDirty = false
  for (let i = 0; i < stations.length; i++) {
    const coord = resolved[i]
    if (coord && isOutlierBetweenNeighbors(coord, i, resolved, stations)) {
      resolved[i] = null
      const key = normalizeKey(stations[i].name)
      if (cache[key]) {
        delete cache[key]
        cacheDirty = true
      }
    }
  }
  if (cacheDirty) {
    saveStationGpsCache(cache)
  }

  // Interpolate any remaining unresolved stations between nearest resolved neighbors
  const knownIndices: number[] = []
  resolved.forEach((c, idx) => {
    if (c !== null) knownIndices.push(idx)
  })

  return stations.map((s, idx) => {
    if (resolved[idx]) {
      return { ...s, coordinates: resolved[idx]! }
    }

    if (knownIndices.length === 0) {
      return s
    }

    let prevIdx = -1
    let nextIdx = -1
    for (const k of knownIndices) {
      if (k < idx) prevIdx = k
      else if (k > idx && nextIdx === -1) nextIdx = k
    }

    if (prevIdx !== -1 && nextIdx !== -1) {
      const prevCoord = resolved[prevIdx]!
      const nextCoord = resolved[nextIdx]!
      const prevDist = stations[prevIdx].distanceFromSourceKm
      const nextDist = stations[nextIdx].distanceFromSourceKm
      const curDist = stations[idx].distanceFromSourceKm
      const span = nextDist - prevDist
      const frac =
        span > 0 ? Math.max(0, Math.min(1, (curDist - prevDist) / span)) : (idx - prevIdx) / (nextIdx - prevIdx)
      return {
        ...s,
        coordinates: {
          lat: prevCoord.lat + frac * (nextCoord.lat - prevCoord.lat),
          lng: prevCoord.lng + frac * (nextCoord.lng - prevCoord.lng),
        },
      }
    }

    const fallback = prevIdx !== -1 ? resolved[prevIdx]! : resolved[nextIdx]!
    return { ...s, coordinates: fallback }
  })
}
