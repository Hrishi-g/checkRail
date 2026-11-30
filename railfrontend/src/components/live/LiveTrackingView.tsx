import React, { useState, useEffect, useCallback } from 'react'
import type { LiveStatusResponse } from '../../types'
import { trainApi, storage } from '../../services/api'
import { interpolateLiveStatusFromTime } from '../../utils/telemetryEngine'
import { resolveTrainRouteCoordinatesDynamic } from '../../utils/stationCoordinates'
import { TrainHeaderCard } from './TrainHeaderCard'
import { TrainMap } from './TrainMap'
import { JourneyProgressBar } from './JourneyProgressBar'
import { StatCardGrid } from './StatCardGrid'
import { CurrentNextStation } from './CurrentNextStation'
import { StationTimeline } from './StationTimeline'
import { ShareModal } from './ShareModal'
import { Skeleton } from '../common/Skeleton'

interface LiveTrackingViewProps {
  trainNumber: string
  onFavouritesChanged?: () => void
  onBackToHome?: () => void
}

export const LiveTrackingView: React.FC<LiveTrackingViewProps> = ({
  trainNumber,
  onFavouritesChanged,
  onBackToHome,
}) => {
  // Load any existing cached snapshot immediately for zero-delay offline rendering
  const [baseSnapshot, setBaseSnapshot] = useState<LiveStatusResponse | null>(() => {
    const cached = storage.getOfflineSnapshot(trainNumber)
    return cached ? cached.data : null
  })

  const [liveData, setLiveData] = useState<LiveStatusResponse | null>(() => {
    const cached = storage.getOfflineSnapshot(trainNumber)
    return cached ? interpolateLiveStatusFromTime(cached.data, new Date()) : null
  })

  const [isLoading, setIsLoading] = useState(() => !baseSnapshot)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [fetchError, setFetchError] = useState<string | null>(null)
  const [isFavourite, setIsFavourite] = useState(() => storage.isFavourite(trainNumber))
  const [isOfflineSaved, setIsOfflineSaved] = useState(() => storage.isOfflineSaved(trainNumber))
  const [isShareModalOpen, setIsShareModalOpen] = useState(false)
  const [lastSyncedAt, setLastSyncedAt] = useState<number>(() => {
    const cached = storage.getOfflineSnapshot(trainNumber)
    return cached ? cached.lastSyncedAt : Date.now()
  })
  const [currentTime, setCurrentTime] = useState<Date>(() => new Date())
  const [coordProgress, setCoordProgress] = useState<{ resolved: number; total: number }>({
    resolved: 0,
    total: 0,
  })

  const needsCoordResolution = Boolean(
    baseSnapshot?.stations?.some((s) => !s.coordinates || s.coordinates.lat <= 0 || s.coordinates.lng <= 0)
  )

  const fetchLiveStatus = useCallback(
    async (isManual = false) => {
      if (isManual) {
        setIsRefreshing(true)
      }
      try {
        setFetchError(null)
        const data = await trainApi.getLiveStatus(trainNumber)
        setBaseSnapshot(data)
        setLiveData(interpolateLiveStatusFromTime(data, new Date()))
        setLastSyncedAt(Date.now())
        setIsFavourite(storage.isFavourite(trainNumber))
        setIsOfflineSaved(storage.isOfflineSaved(trainNumber))

        // Save to recents
        storage.addRecent({
          trainNumber: data.trainNumber,
          trainName: data.trainName,
          source: data.source.name,
          destination: data.destination.name,
        })
      } catch (err) {
        setFetchError(
          err instanceof Error ? err.message : 'Unable to load live train status. Please try again.'
        )
      } finally {
        setIsLoading(false)
        setIsRefreshing(false)
      }
    },
    [trainNumber]
  )

  // Initial fetch on mount (single network call, no 30s auto-polling)
  useEffect(() => {
    let cancelled = false
    queueMicrotask(() => {
      if (!cancelled) {
        void fetchLiveStatus(false)
      }
    })
    return () => {
      cancelled = true
    }
  }, [fetchLiveStatus])

  // Dynamically resolve real GPS coordinates for any uncached stations in this train's route
  useEffect(() => {
    if (!baseSnapshot || !needsCoordResolution) return

    let cancelled = false

    resolveTrainRouteCoordinatesDynamic(
      baseSnapshot.stations,
      (resolved, total) => {
        if (!cancelled) {
          setCoordProgress({ resolved, total })
        }
      },
      () => cancelled
    ).then((resolvedStations) => {
      if (cancelled) return

      const curIdx = Math.max(
        0,
        resolvedStations.findIndex((s) => s.code === baseSnapshot.currentStation?.code && s.name === baseSnapshot.currentStation?.name)
      )
      const nextIdx = Math.min(curIdx + 1, resolvedStations.length - 1)
      const first = resolvedStations[0]
      const last = resolvedStations[resolvedStations.length - 1]
      const cur = resolvedStations[curIdx] || first
      const next = resolvedStations[nextIdx] || last

      const updatedSnapshot: LiveStatusResponse = {
        ...baseSnapshot,
        source: { ...baseSnapshot.source, coordinates: first?.coordinates },
        destination: { ...baseSnapshot.destination, coordinates: last?.coordinates },
        currentStation: cur,
        nextStation: next,
        currentPosition: {
          ...baseSnapshot.currentPosition,
          lat: cur?.coordinates.lat || baseSnapshot.currentPosition.lat,
          lng: cur?.coordinates.lng || baseSnapshot.currentPosition.lng,
        },
        stations: resolvedStations,
      }

      setBaseSnapshot(updatedSnapshot)
      setLiveData(interpolateLiveStatusFromTime(updatedSnapshot, new Date()))
      storage.saveOfflineSnapshot(updatedSnapshot, storage.isOfflineSaved(updatedSnapshot.trainNumber))
    })

    return () => {
      cancelled = true
    }
  }, [baseSnapshot, needsCoordResolution])

  // Real-time local clock telemetry:
  // Every 1 second, re-interpolate train location & station times using device clock.
  // 0 API calls are consumed!
  useEffect(() => {
    if (!baseSnapshot) return

    const timer = setInterval(() => {
      const now = new Date()
      setCurrentTime(now)
      setLiveData(interpolateLiveStatusFromTime(baseSnapshot, now))
    }, 1000)

    return () => clearInterval(timer)
  }, [baseSnapshot])

  const handleToggleFavourite = () => {
    if (!liveData) return
    const newState = storage.toggleFavourite({
      trainNumber: liveData.trainNumber,
      trainName: liveData.trainName,
      source: liveData.source.name,
      destination: liveData.destination.name,
    })
    setIsFavourite(newState)
    onFavouritesChanged?.()
  }

  const handleToggleOffline = () => {
    if (!baseSnapshot) return
    const newState = storage.toggleOffline(baseSnapshot)
    setIsOfflineSaved(newState)
    onFavouritesChanged?.()
  }

  // Format the last sync time
  const formatLastSync = (): string => {
    if (!lastSyncedAt) {
      return liveData?.lastUpdatedAt || 'Just now'
    }
    const diffSec = Math.floor((currentTime.getTime() - lastSyncedAt) / 1000)
    if (diffSec < 60) return 'Just now'
    const diffMin = Math.floor(diffSec / 60)
    if (diffMin < 60) return `${diffMin}m ago`
    const d = new Date(lastSyncedAt)
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }

  if (!isLoading && !liveData && fetchError) {
    return (
      <div
        style={{
          width: '100%',
          maxWidth: '640px',
          margin: '48px auto',
          padding: '24px',
          borderRadius: 'var(--radius-xl)',
          backgroundColor: 'var(--color-card)',
          border: '1px solid rgba(255, 59, 48, 0.25)',
          boxShadow: 'var(--shadow-sm)',
          textAlign: 'center',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '12px',
        }}
      >
        <div style={{ fontSize: '16px', fontWeight: 700, color: '#b91c1c' }}>
          Unable to load live status for Train {trainNumber}
        </div>
        <div style={{ fontSize: '14px', color: 'var(--color-text-secondary)' }}>
          {fetchError}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '4px' }}>
          {onBackToHome && (
            <button
              type="button"
              onClick={onBackToHome}
              style={{
                padding: '8px 20px',
                borderRadius: '999px',
                backgroundColor: 'var(--color-surface)',
                color: 'var(--color-text-primary)',
                fontSize: '14px',
                fontWeight: 600,
                border: '1px solid var(--color-border)',
                cursor: 'pointer',
              }}
            >
              Go Back
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setIsLoading(true)
              fetchLiveStatus(true)
            }}
            style={{
              padding: '8px 20px',
              borderRadius: '999px',
              backgroundColor: 'var(--color-accent)',
              color: '#FFFFFF',
              fontSize: '14px',
              fontWeight: 600,
              border: 'none',
              cursor: 'pointer',
            }}
          >
            Retry
          </button>
        </div>
      </div>
    )
  }

  if (isLoading || !liveData) {
    return (
      <div
        style={{
          width: '100%',
          maxWidth: '1040px',
          margin: '28px auto',
          padding: '0 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '20px',
          animation: 'fadeSlideUp 0.3s ease',
        }}
      >
        <Skeleton height="140px" borderRadius="var(--radius-xl)" />
        <div className="live-skeleton-grid">
          <Skeleton height="420px" borderRadius="var(--radius-xl)" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <Skeleton height="90px" borderRadius="var(--radius-xl)" />
            <Skeleton height="110px" borderRadius="var(--radius-xl)" />
            <Skeleton height="180px" borderRadius="var(--radius-xl)" />
          </div>
        </div>
      </div>
    )
  }

  return (
    <div
      style={{
        width: '100%',
        maxWidth: '1080px',
        margin: '24px auto',
        padding: '0 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: '20px',
        animation: 'fadeSlideUp 0.3s var(--ease-spring)',
      }}
    >
      {/* Train Header Info & Actions */}
      <TrainHeaderCard
        liveData={liveData}
        isFavourite={isFavourite}
        onToggleFavourite={handleToggleFavourite}
        onRefresh={() => fetchLiveStatus(true)}
        isRefreshing={isRefreshing}
        isOfflineSaved={isOfflineSaved}
        onToggleOffline={handleToggleOffline}
        lastSyncedText={formatLastSync()}
        onOpenShareModal={() => setIsShareModalOpen(true)}
      />

      {/* Main Grid: Map on left, Live Stats on right */}
      <div className="live-main-grid">
        {/* Left column: Interactive Map + Station Timeline */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <TrainMap
            currentPosition={liveData.currentPosition}
            stations={liveData.stations}
            sourceCode={liveData.source.code}
            destinationCode={liveData.destination.code}
            isResolvingCoords={needsCoordResolution}
            coordProgress={coordProgress}
          />

          <StationTimeline
            stations={liveData.stations}
            currentStationCode={liveData.currentStation.code}
          />
        </div>

        {/* Right column: Journey Progress Bar, 4-Card Stats, Current & Next Station */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <JourneyProgressBar
            source={liveData.source}
            destination={liveData.destination}
            runningStatus={liveData.runningStatus}
          />

          <StatCardGrid
            runningStatus={liveData.runningStatus}
            destination={liveData.destination}
          />

          <CurrentNextStation
            currentStation={liveData.currentStation}
            nextStation={liveData.nextStation}
          />
        </div>
      </div>

      {/* Share Modal Dialog */}
      <ShareModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        liveData={liveData}
      />
    </div>
  )
}
