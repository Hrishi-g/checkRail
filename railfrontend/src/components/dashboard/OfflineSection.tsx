import React, { useEffect, useState } from 'react'
import type { OfflineTrainSnapshot, RunningStatusType } from '../../types'
import { BoltIcon, ChevronRightIcon, TrainIcon } from '../common/Icons'
import { StatusBadge } from '../common/Badge'
import { interpolateLiveStatusFromTime } from '../../utils/telemetryEngine'

interface OfflineSectionProps {
  offlineTrains: OfflineTrainSnapshot[]
  onSelectTrain: (trainNumber: string) => void
  onRemoveOffline: (trainNumber: string) => void
}

interface OfflineStatusMap {
  [trainNumber: string]: {
    status: RunningStatusType
    delayMinutes: number
  }
}

export const OfflineSection: React.FC<OfflineSectionProps> = ({
  offlineTrains,
  onSelectTrain,
  onRemoveOffline,
}) => {
  const [statuses, setStatuses] = useState<OfflineStatusMap>({})

  useEffect(() => {
    const compute = () => {
      const next: OfflineStatusMap = {}
      const now = new Date()
      for (const snap of offlineTrains) {
        try {
          const interpolated = interpolateLiveStatusFromTime(snap.data, now)
          next[snap.trainNumber] = {
            status: interpolated.runningStatus.status,
            delayMinutes: interpolated.runningStatus.delayMinutes,
          }
        } catch {
          next[snap.trainNumber] = {
            status: snap.data.runningStatus?.status || 'ON_TIME',
            delayMinutes: snap.data.runningStatus?.delayMinutes || 0,
          }
        }
      }
      setStatuses(next)
    }

    compute()
    const interval = setInterval(compute, 15000)
    return () => clearInterval(interval)
  }, [offlineTrains])

  if (offlineTrains.length === 0) return null

  return (
    <div
      id="offline-section"
      style={{
        marginTop: '36px',
        width: '100%',
        maxWidth: '680px',
        marginInline: 'auto',
        scrollMarginTop: '80px',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          marginBottom: '16px',
          padding: '0 4px',
        }}
      >
        <BoltIcon size={16} style={{ color: '#059669' }} />
        <span
          style={{
            fontSize: '13px',
            fontWeight: 600,
            color: 'var(--color-text-secondary)',
            textTransform: 'uppercase',
            letterSpacing: '0.4px',
          }}
        >
          Offline Saved Trains ({offlineTrains.length})
        </span>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
          gap: '12px',
        }}
      >
        {offlineTrains.map((snap) => {
          const st = statuses[snap.trainNumber] || { status: 'ON_TIME' as RunningStatusType, delayMinutes: 0 }
          return (
            <div
              key={snap.trainNumber}
              onClick={() => onSelectTrain(snap.trainNumber)}
              style={{
                backgroundColor: 'var(--color-card)',
                borderRadius: 'var(--radius-lg)',
                border: '1px solid var(--color-border)',
                padding: '16px',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
                boxShadow: 'var(--shadow-sm)',
                transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-2px)'
                e.currentTarget.style.boxShadow = 'var(--shadow-md)'
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'translateY(0)'
                e.currentTarget.style.boxShadow = 'var(--shadow-sm)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                  <div
                    style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '10px',
                      backgroundColor: '#ECFDF5',
                      color: '#059669',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <TrainIcon size={18} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: '15px',
                        fontWeight: 700,
                        color: 'var(--color-text-primary)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {snap.trainName}
                    </div>
                    <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-accent)' }}>
                      #{snap.trainNumber}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    onRemoveOffline(snap.trainNumber)
                  }}
                  aria-label="Remove offline train"
                  title="Remove offline train"
                  style={{
                    width: '26px',
                    height: '26px',
                    borderRadius: '50%',
                    border: 'none',
                    backgroundColor: 'var(--color-surface)',
                    color: 'var(--color-text-tertiary)',
                    fontSize: '14px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  ×
                </button>
              </div>

              <div style={{ fontSize: '13px', color: 'var(--color-text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span>{snap.data.source.name}</span>
                <span style={{ color: 'var(--color-text-tertiary)' }}>→</span>
                <span>{snap.data.destination.name}</span>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingTop: '10px',
                  borderTop: '1px solid var(--color-surface)',
                }}
              >
                <StatusBadge status={st.status} delayMinutes={st.delayMinutes} />
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontSize: '12px',
                    fontWeight: 600,
                    color: 'var(--color-accent)',
                  }}
                >
                  Track <ChevronRightIcon size={14} />
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
