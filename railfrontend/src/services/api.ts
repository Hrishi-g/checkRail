import type {
  LiveStatusResponse,
  TrainSearchResponse,
  TrainSummary,
  StationStatus,
  StopStatus,
  RunningStatusType,
  RecentSearch,
  FavouriteTrain,
  OfflineTrainSnapshot,
} from '../types'
import { interpolateLiveStatusFromTime, timeToMinutes, minutesToTime } from '../utils/telemetryEngine'
import { getCachedStationCoord } from '../utils/stationCoordinates'

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '')

function apiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  return `${API_BASE_URL}${normalizedPath}`
}

function extractApiErrorMessage(status: number, text: string, fallback: string): string {
  try {
    const parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {}
    if (typeof parsed.message === 'string' && parsed.message.trim()) {
      return parsed.message.trim()
    }
    if (typeof parsed.error === 'string' && parsed.error.trim()) {
      return parsed.error.trim()
    }
  } catch {
    // ignore parse failure
  }

  const jsonMatch = text.match(/\{[\s\S]*\}/)
  if (jsonMatch) {
    try {
      const inner = JSON.parse(jsonMatch[0]) as Record<string, unknown>
      if (typeof inner.message === 'string' && inner.message.trim()) return inner.message.trim()
      if (typeof inner.error === 'string' && inner.error.trim()) return inner.error.trim()
    } catch {
      // ignore
    }
  }

  if (status === 404) return 'Requested railway record was not found.'
  if (status === 429) return 'Too many requests. Please wait a moment and try again.'
  if (status === 504) return 'Railway service timed out. Please try again.'
  if (status >= 500) return 'Railway service is temporarily unavailable. Please try again.'
  return fallback
}

async function fetchJsonWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs = 15000
): Promise<{ res: Response; text: string }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, { ...options, signal: controller.signal })
    const text = await res.text()
    return { res, text }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Request timed out. Please try again.')
    }
    throw new Error('Unable to connect to the server. Please check your connection.')
  } finally {
    clearTimeout(timer)
  }
}

export const trainApi = {
  async searchTrains(query: string): Promise<TrainSearchResponse> {
    const q = query.trim()
    if (!q) return { results: [], total: 0 }

    const { res, text } = await fetchJsonWithTimeout(apiUrl('/api/search'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nameNum: q }),
    })

    if (!res.ok) {
      throw new Error(extractApiErrorMessage(res.status, text, 'Train search failed. Please try again.'))
    }

    const json = text ? JSON.parse(text) : {}
    if (json?.success === false) {
      throw new Error(extractApiErrorMessage(res.status, text, 'No matching trains found.'))
    }

    if (json?.success && Array.isArray(json?.data?.results)) {
      const mapped: TrainSummary[] = json.data.results.map(
        (item: {
          train_number: string
          train_name: string
          source_station_code: string
          destination_station_code: string
          train_type?: string
          running_days?: string[]
        }) => ({
          trainNumber: item.train_number,
          trainName: item.train_name,
          source: item.source_station_code,
          sourceCode: item.source_station_code,
          destination: item.destination_station_code,
          destinationCode: item.destination_station_code,
          runsDays: item.running_days || [],
          trainType: item.train_type,
        })
      )
      return { results: mapped, total: mapped.length }
    }
    if (Array.isArray(json?.results)) {
      return json
    }

    return { results: [], total: 0 }
  },

  async searchByNumber(number: string): Promise<TrainSearchResponse> {
    const num = number.trim()
    if (!num) return { results: [], total: 0 }

    try {
      const res = await fetch(apiUrl(`/api/v1/trains/search/number?number=${encodeURIComponent(num)}`))
      if (res.ok) {
        return await res.json()
      }
    } catch {
      // fallback
    }
    return trainApi.searchTrains(num)
  },

  async searchByName(name: string): Promise<TrainSearchResponse> {
    const n = name.trim()
    if (!n) return { results: [], total: 0 }

    try {
      const res = await fetch(apiUrl(`/api/v1/trains/search/name?name=${encodeURIComponent(n)}`))
      if (res.ok) {
        return await res.json()
      }
    } catch {
      // fallback
    }
    return trainApi.searchTrains(n)
  },

  async searchBetweenStations(from: string, to: string, date?: string): Promise<TrainSearchResponse> {
    const f = from.trim().toUpperCase()
    const t = to.trim().toUpperCase()
    if (!f || !t) return { results: [], total: 0 }

    const journeyDate = date || new Date().toLocaleDateString('en-CA')

    const { res, text } = await fetchJsonWithTimeout(apiUrl('/api/train/between/station'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        srcStnCd: f,
        dstnStnCd: t,
        date: journeyDate,
      }),
    })

    if (!res.ok) {
      throw new Error(extractApiErrorMessage(res.status, text, 'Could not fetch trains between stations.'))
    }

    const json = text ? JSON.parse(text) : {}
    if (json?.success === false) {
      throw new Error(extractApiErrorMessage(res.status, text, 'No trains found between these stations.'))
    }

    const rawList = Array.isArray(json)
      ? json
      : Array.isArray(json?.data?.results)
        ? json.data.results
        : Array.isArray(json?.data?.trains)
          ? json.data.trains
          : Array.isArray(json?.data)
            ? json.data
            : Array.isArray(json?.results)
              ? json.results
              : Array.isArray(json?.trains)
                ? json.trains
                : []

    const mapped: TrainSummary[] = rawList.map((item: Record<string, unknown>) => {
      const trainNumber = String(item.trainNumber ?? item.train_number ?? '')
      const trainName = String(item.trainName ?? item.train_name ?? '')
      const sourceCode = String(
        item.sourceCode ?? item.source_station_code ?? item.from_station_code ?? item.from ?? f
      )
      const source = String(
        item.source ?? item.source_station_name ?? item.from_station_name ?? sourceCode
      )
      const destinationCode = String(
        item.destinationCode ?? item.destination_station_code ?? item.to_station_code ?? item.to ?? t
      )
      const destination = String(
        item.destination ?? item.destination_station_name ?? item.to_station_name ?? destinationCode
      )
      const runsDaysRaw = item.runsDays ?? item.running_days ?? item.run_days
      const runsDays = Array.isArray(runsDaysRaw) ? runsDaysRaw.map(String) : []

      return {
        trainNumber,
        trainName,
        source,
        sourceCode,
        destination,
        destinationCode,
        runsDays,
        trainType: (item.trainType ?? item.train_type) as string | undefined,
        departureTime: (item.departureTime ?? item.departure_time ?? item.from_std) as string | undefined,
        arrivalTime: (item.arrivalTime ?? item.arrival_time ?? item.to_sta) as string | undefined,
        duration: (item.duration ?? item.travel_time) as string | undefined,
      }
    })
    return { results: mapped, total: mapped.length }
  },

  async checkPnrStatus(pnrNo: string): Promise<Record<string, unknown>> {
    const cleanPnr = pnrNo.trim()
    const { res, text } = await fetchJsonWithTimeout(apiUrl('/api/train/pnr/status'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pnrNo: cleanPnr }),
    })

    let parsed: Record<string, unknown> = {}
    try {
      parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {}
    } catch {
      parsed = { raw: text }
    }

    if (!res.ok) {
      throw new Error(extractApiErrorMessage(res.status, text, `PNR lookup failed (${res.status})`))
    }

    return parsed
  },

  async getLiveStatus(trainNumber: string, date?: string): Promise<LiveStatusResponse> {
    const journeyDate = date || new Date().toLocaleDateString('en-CA')

    try {
      const { res, text } = await fetchJsonWithTimeout(apiUrl('/api/live/train/running/status'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          trainNumber: trainNumber.trim(),
          date: journeyDate,
        }),
      })

      if (!res.ok) {
        throw new Error(extractApiErrorMessage(res.status, text, 'Unable to fetch live train status.'))
      }

      const json = text ? JSON.parse(text) : {}
      if (json?.success === false) {
        throw new Error(extractApiErrorMessage(res.status, text, 'Live status unavailable for this train.'))
      }
      if (json?.success && json?.data && Array.isArray(json.data.stops)) {
        const mapped = mapNewLiveApiResponse(json.data, journeyDate)
        storage.saveOfflineSnapshot(mapped, false)
        return mapped
      }
      if (json?.stations) {
        storage.saveOfflineSnapshot(json, false)
        return json
      }
      throw new Error('Unexpected live status response from server.')
    } catch (err) {
      // Check offline snapshot before surfacing error
      const cached = storage.getOfflineSnapshot(trainNumber)
      if (cached) {
        return interpolateLiveStatusFromTime(cached.data, new Date())
      }
      throw err instanceof Error ? err : new Error('Unable to fetch live train status.')
    }
  },
}

interface RawLiveStop {
  stationName: string
  day: number
  date: string
  arrives: string | null
  departs: string | null
  delayMin: number
  delayStr?: string
  isOnTime?: boolean
  status: string
  distanceKm: number | null
}

interface RawLiveData {
  trainNumber: string
  trainName: string
  currentLocation?: string
  locationStatus?: string
  currentDelayMin?: number
  lastUpdated?: string
  updatedAt?: string
  totalDistanceKm?: number
  stops: RawLiveStop[]
}

function deriveStationCode(name: string): string {
  const cleaned = name
    .replace(/\b(jn|junction|trm|terminus|nr|cantt|ctl|central)\b/gi, '')
    .trim()
  const words = cleaned.split(/\s+/).filter(Boolean)
  if (words.length >= 2) {
    return words
      .map((w) => w[0])
      .join('')
      .toUpperCase()
      .slice(0, 4)
  }
  return (words[0] || name).replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 4) || 'STN'
}

function subtractMinutes(timeStr: string | null, mins: number): string | null {
  if (!timeStr || !mins) return timeStr
  const m = timeToMinutes(timeStr)
  if (m === null) return timeStr
  return minutesToTime(m - mins)
}

function mapNewLiveApiResponse(d: RawLiveData, journeyDate: string): LiveStatusResponse {
  const rawStops = d.stops || []

  // Fill any null distanceKm values (e.g. current stop) by interpolating between neighbors
  const filledDistances: number[] = rawStops.map((s) => (s.distanceKm !== null && s.distanceKm !== undefined ? s.distanceKm : -1))
  for (let i = 0; i < filledDistances.length; i++) {
    if (filledDistances[i] < 0) {
      let prevIdx = i - 1
      while (prevIdx >= 0 && filledDistances[prevIdx] < 0) prevIdx--
      let nextIdx = i + 1
      while (nextIdx < filledDistances.length && filledDistances[nextIdx] < 0) nextIdx++

      if (prevIdx >= 0 && nextIdx < filledDistances.length) {
        const span = nextIdx - prevIdx
        filledDistances[i] = Math.round(
          filledDistances[prevIdx] + ((i - prevIdx) / span) * (filledDistances[nextIdx] - filledDistances[prevIdx])
        )
      } else if (prevIdx >= 0) {
        filledDistances[i] = filledDistances[prevIdx]
      } else if (nextIdx < filledDistances.length) {
        filledDistances[i] = filledDistances[nextIdx]
      } else {
        filledDistances[i] = 0
      }
    }
  }

  const departedFromCurrent = (d.locationStatus || '').toLowerCase().includes('departed')
  let currentIdx = rawStops.findIndex((s) => s.status === 'current')
  if (currentIdx === -1) {
    // Fall back to last passed stop
    for (let i = rawStops.length - 1; i >= 0; i--) {
      if (rawStops[i].status === 'passed') {
        currentIdx = i
        break
      }
    }
    if (currentIdx === -1) currentIdx = 0
  }

  const stations: StationStatus[] = rawStops.map((s, idx) => {
    const lowerStatus = (s.status || '').toLowerCase()
    let status: StopStatus = 'UPCOMING'
    if (lowerStatus === 'passed') {
      status = 'DEPARTED'
    } else if (lowerStatus === 'current') {
      status = departedFromCurrent ? 'DEPARTED' : 'AT_STATION'
    }

    const delay = s.delayMin || 0
    const arrMins = timeToMinutes(s.arrives)
    const depMins = timeToMinutes(s.departs)
    const haltMinutes =
      arrMins !== null && depMins !== null ? Math.max(0, Math.min(120, (depMins - arrMins + 1440) % 1440)) : 0

    const cachedCoord = getCachedStationCoord(s.stationName)

    return {
      sequenceNumber: idx + 1,
      name: s.stationName,
      code: deriveStationCode(s.stationName),
      scheduledArrival: subtractMinutes(s.arrives, delay),
      scheduledDeparture: subtractMinutes(s.departs, delay),
      actualArrival: s.arrives,
      actualDeparture: s.departs,
      platformNumber: '-',
      haltMinutes,
      distanceFromSourceKm: filledDistances[idx],
      status,
      coordinates: cachedCoord || { lat: 0, lng: 0 },
      minutesAway: null,
    }
  })

  const firstStation = stations[0]
  const lastStation = stations[stations.length - 1]
  const currentStation = stations[currentIdx] || firstStation
  const nextStation = stations[Math.min(currentIdx + 1, stations.length - 1)] || lastStation

  const delayMinutes = d.currentDelayMin ?? 0
  const runningStatusType: RunningStatusType =
    delayMinutes > 0 ? 'DELAYED' : delayMinutes < 0 ? 'EARLY' : 'ON_TIME'

  const totalDistanceKm = d.totalDistanceKm || lastStation?.distanceFromSourceKm || 0

  return {
    trainNumber: d.trainNumber,
    trainName: d.trainName,
    source: {
      name: firstStation?.name || '',
      code: firstStation?.code || '',
      scheduledTime: firstStation?.scheduledDeparture || firstStation?.actualDeparture || '--:--',
      coordinates: firstStation?.coordinates,
    },
    destination: {
      name: lastStation?.name || '',
      code: lastStation?.code || '',
      scheduledTime: lastStation?.scheduledArrival || lastStation?.actualArrival || '--:--',
      coordinates: lastStation?.coordinates,
    },
    currentPosition: {
      lat: currentStation?.coordinates.lat || 22.5,
      lng: currentStation?.coordinates.lng || 79.5,
      nearestStation: d.currentLocation || currentStation?.name || '',
      nearestStationCode: currentStation?.code || '',
    },
    runningStatus: {
      status: runningStatusType,
      delayMinutes,
      speedKmh: currentStation?.status === 'AT_STATION' ? 0 : 85,
      distanceCoveredKm: currentStation?.distanceFromSourceKm || 0,
      totalDistanceKm,
    },
    currentStation,
    nextStation,
    stations,
    lastUpdatedAt: d.lastUpdated || d.updatedAt || new Date().toLocaleString(),
    journeyDate,
  }
}

// Local Storage & Cookie Helpers
const RECENTS_KEY = 'checkrail_recents'
const FAVOURITES_KEY = 'checkrail_favourites'
const OFFLINE_SNAPSHOTS_KEY = 'checkrail_offline_snapshots'
const OFFLINE_COOKIE_INDEX_KEY = 'checkrail_offline_trains'

function setCookie(name: string, value: string, days = 365): void {
  try {
    const expires = new Date(Date.now() + days * 86400 * 1000).toUTCString()
    document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax`
  } catch {
    // ignore cookie errors
  }
}

function getCookie(name: string): string | null {
  try {
    const target = `${encodeURIComponent(name)}=`
    const parts = document.cookie.split(';')
    for (const part of parts) {
      const trimmed = part.trim()
      if (trimmed.startsWith(target)) {
        return decodeURIComponent(trimmed.slice(target.length))
      }
    }
  } catch {
    // ignore
  }
  return null
}

function deleteCookie(name: string): void {
  try {
    document.cookie = `${encodeURIComponent(name)}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; SameSite=Lax`
  } catch {
    // ignore
  }
}

function readJsonWithCookieFallback<T>(key: string, fallback: T): T {
  try {
    const lsRaw = localStorage.getItem(key)
    if (lsRaw) return JSON.parse(lsRaw) as T
  } catch {
    // ignore
  }
  try {
    const cookieRaw = getCookie(key)
    if (cookieRaw) {
      const parsed = JSON.parse(cookieRaw) as T
      try {
        localStorage.setItem(key, cookieRaw)
      } catch {
        // ignore
      }
      return parsed
    }
  } catch {
    // ignore
  }
  return fallback
}

function writeJsonWithCookie(key: string, value: unknown): void {
  const serialized = JSON.stringify(value)
  try {
    localStorage.setItem(key, serialized)
  } catch {
    // ignore
  }
  setCookie(key, serialized)
}

function syncOfflineCookieIndex(snapshots: OfflineTrainSnapshot[]): void {
  const compact = snapshots
    .filter((s) => s.isOfflineExplicit)
    .map((s) => ({
      t: s.trainNumber,
      n: s.trainName,
      s: s.data?.source?.name || '',
      d: s.data?.destination?.name || '',
      at: s.savedAt,
    }))
  setCookie(OFFLINE_COOKIE_INDEX_KEY, JSON.stringify(compact))
}

export const storage = {
  getRecents(): RecentSearch[] {
    return readJsonWithCookieFallback<RecentSearch[]>(RECENTS_KEY, [])
  },

  addRecent(search: Omit<RecentSearch, 'timestamp'>): void {
    try {
      let list = storage.getRecents()
      list = list.filter((item) => item.trainNumber !== search.trainNumber)
      list.unshift({ ...search, timestamp: Date.now() })
      if (list.length > 5) list = list.slice(0, 5)
      writeJsonWithCookie(RECENTS_KEY, list)
    } catch {
      // ignore
    }
  },

  removeRecent(trainNumber: string): void {
    try {
      const list = storage.getRecents().filter((item) => item.trainNumber !== trainNumber)
      writeJsonWithCookie(RECENTS_KEY, list)
    } catch {
      // ignore
    }
  },

  clearRecents(): void {
    try {
      localStorage.removeItem(RECENTS_KEY)
      deleteCookie(RECENTS_KEY)
    } catch {
      // ignore
    }
  },

  getFavourites(): FavouriteTrain[] {
    return readJsonWithCookieFallback<FavouriteTrain[]>(FAVOURITES_KEY, [])
  },

  isFavourite(trainNumber: string): boolean {
    return storage.getFavourites().some((f) => f.trainNumber === trainNumber)
  },

  toggleFavourite(train: Omit<FavouriteTrain, 'addedAt'>): boolean {
    try {
      let list = storage.getFavourites()
      const exists = list.some((item) => item.trainNumber === train.trainNumber)
      if (exists) {
        list = list.filter((item) => item.trainNumber !== train.trainNumber)
        writeJsonWithCookie(FAVOURITES_KEY, list)
        return false
      } else {
        if (list.length >= 10) return false
        list.unshift({
          ...train,
          addedAt: Date.now(),
          isOfflineAvailable: storage.isOfflineSaved(train.trainNumber),
        })
        writeJsonWithCookie(FAVOURITES_KEY, list)
        return true
      }
    } catch {
      return false
    }
  },

  removeFavourite(trainNumber: string): void {
    try {
      const list = storage.getFavourites().filter((item) => item.trainNumber !== trainNumber)
      writeJsonWithCookie(FAVOURITES_KEY, list)
    } catch {
      // ignore
    }
  },

  // --- Offline Train Snapshots & Cookies Storage ---
  getAllOfflineSnapshots(): OfflineTrainSnapshot[] {
    try {
      const raw = localStorage.getItem(OFFLINE_SNAPSHOTS_KEY)
      return raw ? JSON.parse(raw) : []
    } catch {
      return []
    }
  },

  getOfflineSavedTrains(): OfflineTrainSnapshot[] {
    return storage.getAllOfflineSnapshots().filter((item) => item.isOfflineExplicit)
  },

  getOfflineSnapshot(trainNumber: string): OfflineTrainSnapshot | null {
    try {
      const all = storage.getAllOfflineSnapshots()
      return all.find((item) => item.trainNumber === trainNumber) || null
    } catch {
      return null
    }
  },

  isOfflineSaved(trainNumber: string): boolean {
    const snap = storage.getOfflineSnapshot(trainNumber)
    return !!snap && snap.isOfflineExplicit
  },

  saveOfflineSnapshot(data: LiveStatusResponse, isExplicit = false, forceExplicitValue?: boolean): void {
    try {
      let all = storage.getAllOfflineSnapshots()
      const existing = all.find((item) => item.trainNumber === data.trainNumber)
      const now = Date.now()
      const explicitFlag =
        typeof forceExplicitValue === 'boolean'
          ? forceExplicitValue
          : isExplicit || (existing ? existing.isOfflineExplicit : false)

      const updatedSnapshot: OfflineTrainSnapshot = {
        trainNumber: data.trainNumber,
        trainName: data.trainName,
        data,
        savedAt: existing?.savedAt || now,
        lastSyncedAt: now,
        isOfflineExplicit: explicitFlag,
      }

      all = all.filter((item) => item.trainNumber !== data.trainNumber)
      all.unshift(updatedSnapshot)
      if (all.length > 15) all = all.slice(0, 15)
      localStorage.setItem(OFFLINE_SNAPSHOTS_KEY, JSON.stringify(all))
      syncOfflineCookieIndex(all)

      let favs = storage.getFavourites()
      let updatedFavs = false
      favs = favs.map((f) => {
        if (f.trainNumber === data.trainNumber) {
          updatedFavs = true
          return {
            ...f,
            isOfflineAvailable: updatedSnapshot.isOfflineExplicit,
            lastSyncedAt: new Date(now).toISOString(),
          }
        }
        return f
      })
      if (updatedFavs) {
        writeJsonWithCookie(FAVOURITES_KEY, favs)
      }

      try {
        const cookiePayload = encodeURIComponent(
          JSON.stringify({
            train: data.trainNumber,
            lastAt: data.currentPosition?.nearestStation || '',
            delay: data.runningStatus?.delayMinutes || 0,
            synced: now,
          })
        )
        document.cookie = `checkrail_${data.trainNumber}=${cookiePayload}; path=/; max-age=2592000; SameSite=Lax`
      } catch {
        // ignore cookie write restriction
      }
    } catch {
      // ignore
    }
  },

  toggleOffline(data: LiveStatusResponse): boolean {
    const currentlySaved = storage.isOfflineSaved(data.trainNumber)
    const nextState = !currentlySaved
    storage.saveOfflineSnapshot(data, nextState, nextState)
    return nextState
  },

  removeOfflineSnapshot(trainNumber: string): void {
    try {
      const all = storage.getAllOfflineSnapshots().filter((item) => item.trainNumber !== trainNumber)
      localStorage.setItem(OFFLINE_SNAPSHOTS_KEY, JSON.stringify(all))
      syncOfflineCookieIndex(all)
      deleteCookie(`checkrail_${trainNumber}`)
    } catch {
      // ignore
    }
  },
}
