export interface RailwayStationOption {
  code: string
  name: string
  city: string
  codeLower: string
  nameLower: string
  cityLower: string
}

interface RawStationEntry {
  stnCode?: string
  stnName?: string
  stnCity?: string
}

let cachedStations: RailwayStationOption[] | null = null
let loadPromise: Promise<RailwayStationOption[]> | null = null

/**
 * Lazily fetches and indexes `/railwayStationsList.json` once per session.
 * Subsequent calls resolve immediately from memory.
 */
export function loadRailwayStations(): Promise<RailwayStationOption[]> {
  if (cachedStations) {
    return Promise.resolve(cachedStations)
  }
  if (loadPromise) {
    return loadPromise
  }

  loadPromise = fetch('/railwayStationsList.json')
    .then((res) => {
      if (!res.ok) {
        throw new Error(`Failed to load stations list: ${res.status}`)
      }
      return res.json() as Promise<{ stations?: RawStationEntry[] }>
    })
    .then((data) => {
      const rawList = Array.isArray(data.stations) ? data.stations : []
      const normalized: RailwayStationOption[] = []

      for (const item of rawList) {
        const code = (item.stnCode || '').trim().toUpperCase()
        const name = (item.stnName || '').trim()
        const city = (item.stnCity || '').trim()
        if (!code || !name) continue

        normalized.push({
          code,
          name,
          city,
          codeLower: code.toLowerCase(),
          nameLower: name.toLowerCase(),
          cityLower: city.toLowerCase(),
        })
      }

      cachedStations = normalized
      return normalized
    })
    .catch((err) => {
      loadPromise = null
      throw err
    })

  return loadPromise
}

/**
 * Fast single-pass ranked search over pre-normalized stations.
 * Prioritizes exact code match -> code prefix -> name prefix -> city prefix -> substring.
 */
export function searchRailwayStations(
  stations: RailwayStationOption[],
  rawQuery: string,
  limit = 30
): RailwayStationOption[] {
  const q = rawQuery.trim().toLowerCase()
  if (!q || stations.length === 0) return []

  const exactCode: RailwayStationOption[] = []
  const codePrefix: RailwayStationOption[] = []
  const namePrefix: RailwayStationOption[] = []
  const cityPrefix: RailwayStationOption[] = []
  const substringMatch: RailwayStationOption[] = []

  for (let i = 0; i < stations.length; i++) {
    const s = stations[i]
    if (s.codeLower === q) {
      exactCode.push(s)
    } else if (s.codeLower.startsWith(q)) {
      if (codePrefix.length < limit) codePrefix.push(s)
    } else if (s.nameLower.startsWith(q)) {
      if (namePrefix.length < limit) namePrefix.push(s)
    } else if (s.cityLower.startsWith(q)) {
      if (cityPrefix.length < limit) cityPrefix.push(s)
    } else if (
      substringMatch.length < limit &&
      (s.codeLower.includes(q) || s.nameLower.includes(q) || s.cityLower.includes(q))
    ) {
      substringMatch.push(s)
    }
  }

  return [
    ...exactCode,
    ...codePrefix,
    ...namePrefix,
    ...cityPrefix,
    ...substringMatch,
  ].slice(0, limit)
}
