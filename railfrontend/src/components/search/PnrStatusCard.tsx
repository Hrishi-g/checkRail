import React, { useState } from 'react'
import { SearchIcon, TrainIcon } from '../common/Icons'
import { trainApi } from '../../services/api'

interface PnrStatusCardProps {
  onSelectTrainNumber?: (trainNumber: string) => void
}

interface StationStopInfo {
  code: string
  time?: string
}

interface ParsedPassenger {
  number: string
  status: string
  coach?: string
  seat?: string
  berth?: string
  raw?: string
  bookingStatus?: string
}

interface ParsedPnrResult {
  pnr: string
  trainNumber?: string
  trainName?: string
  doj?: string
  from?: StationStopInfo
  to?: StationStopInfo
  journeyClass?: string
  quota?: string
  expectedPlatform?: string
  chartStatus?: string
  passengers: ParsedPassenger[]
  updatedAt?: string
  errorMessage?: string
}

function asString(val: unknown): string | undefined {
  if (typeof val === 'string' && val.trim()) return val.trim()
  if (typeof val === 'number') return String(val)
  return undefined
}

function parseStationStop(val: unknown): StationStopInfo | undefined {
  if (typeof val === 'string' && val.trim()) {
    return { code: val.trim() }
  }
  if (val && typeof val === 'object') {
    const obj = val as Record<string, unknown>
    const code = asString(obj.code) || asString(obj.stationCode) || asString(obj.name)
    const time = asString(obj.time) || asString(obj.departureTime) || asString(obj.arrivalTime)
    if (code) return { code, time }
  }
  return undefined
}

function getStatusBadgeColors(status: string): { bg: string; color: string; border: string } {
  const upper = status.toUpperCase()
  if (upper.includes('CNF') || upper.includes('CONFIRM')) {
    return { bg: '#ECFDF5', color: '#047857', border: 'rgba(16, 185, 129, 0.3)' }
  }
  if (upper.includes('RAC')) {
    return { bg: '#FFFBEB', color: '#B45309', border: 'rgba(245, 158, 11, 0.35)' }
  }
  if (upper.includes('WL') || upper.includes('CAN')) {
    return { bg: '#FEF2F2', color: '#B91C1C', border: 'rgba(239, 68, 68, 0.3)' }
  }
  return { bg: 'var(--color-accent-soft)', color: 'var(--color-accent)', border: 'rgba(0, 113, 227, 0.25)' }
}

function formatFriendlyTime(raw?: string): string | undefined {
  if (!raw) return undefined
  const parsed = new Date(raw)
  if (isNaN(parsed.getTime())) return raw
  return parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })
}

function parsePnrResponse(raw: Record<string, unknown>, fallbackPnr: string): ParsedPnrResult {
  const data =
    raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data)
      ? (raw.data as Record<string, unknown>)
      : raw

  if (raw.success === false || raw.status === false) {
    return {
      pnr: fallbackPnr,
      passengers: [],
      errorMessage:
        asString(raw.message) ||
        asString(raw.error) ||
        asString(data.message) ||
        'Unable to fetch PNR status.',
    }
  }

  const pnr =
    asString(data.pnr) ||
    asString(data.pnrNumber) ||
    asString(data.pnrNo) ||
    asString(data.pnr_number) ||
    fallbackPnr

  const trainNumber =
    asString(data.trainNumber) ||
    asString(data.trainNo) ||
    asString(data.train_number) ||
    asString(data.train_no)

  const trainName = asString(data.trainName) || asString(data.train_name)

  const doj =
    asString(data.journeyDate) ||
    asString(data.doj) ||
    asString(data.dateOfJourney) ||
    asString(data.date_of_journey)

  const from =
    parseStationStop(data.from) ||
    parseStationStop(data.boardingPoint) ||
    parseStationStop(data.sourceStation) ||
    parseStationStop(data.source_station)

  const to =
    parseStationStop(data.to) ||
    parseStationStop(data.reservationUpto) ||
    parseStationStop(data.destinationStation) ||
    parseStationStop(data.destination_station)

  const journeyClass =
    asString(data.class) ||
    asString(data.journeyClass) ||
    asString(data.className) ||
    asString(data.journey_class)

  const quota = asString(data.quota)
  const expectedPlatform = asString(data.expectedPlatform)
  const updatedAt = asString(data.updatedAt) || asString(raw.cachedAt)

  let chartStatus = asString(data.chartStatus) || asString(data.chart_status)
  if (!chartStatus && typeof data.chartPrepared === 'boolean') {
    chartStatus = data.chartPrepared ? 'Chart Prepared' : 'Chart Not Prepared'
  }

  const rawPassengers =
    (Array.isArray(data.passengers) && data.passengers) ||
    (Array.isArray(data.passengerList) && data.passengerList) ||
    (Array.isArray(data.passenger_list) && data.passenger_list) ||
    []

  const passengers: ParsedPassenger[] = rawPassengers.map((item, idx) => {
    const p = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>
    const number =
      asString(p.number) || asString(p.passengerSerialNumber) || String(idx + 1)
    const status =
      asString(p.status) ||
      asString(p.currentStatusDetails) ||
      asString(p.currentStatus) ||
      asString(p.current_status) ||
      '—'
    const bookingStatus =
      asString(p.bookingStatusDetails) ||
      asString(p.bookingStatus) ||
      asString(p.booking_status)

    return {
      number,
      status,
      coach: asString(p.coach),
      seat: asString(p.seat),
      berth: asString(p.berth),
      raw: asString(p.raw),
      bookingStatus,
    }
  })

  return {
    pnr,
    trainNumber,
    trainName,
    doj,
    from,
    to,
    journeyClass,
    quota,
    expectedPlatform,
    chartStatus,
    passengers,
    updatedAt,
  }
}

export const PnrStatusCard: React.FC<PnrStatusCardProps> = ({ onSelectTrainNumber }) => {
  const [pnrInput, setPnrInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ParsedPnrResult | null>(null)

  const handleCheckPnr = async () => {
    const clean = pnrInput.replace(/\D/g, '')
    if (clean.length !== 10) {
      setError('Please enter a valid 10-digit PNR number')
      setResult(null)
      return
    }

    setError(null)
    setIsLoading(true)
    try {
      const raw = await trainApi.checkPnrStatus(clean)
      const parsed = parsePnrResponse(raw, clean)
      if (parsed.errorMessage) {
        setError(parsed.errorMessage)
        setResult(null)
      } else {
        setResult(parsed)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch PNR status')
      setResult(null)
    } finally {
      setIsLoading(false)
    }
  }

  const isChartPrepared = result?.chartStatus
    ? result.chartStatus.toLowerCase().includes('prepared') &&
      !result.chartStatus.toLowerCase().includes('not')
    : false

  return (
    <div
      style={{
        width: '100%',
        maxWidth: '720px',
        margin: '16px auto 0',
        backgroundColor: 'var(--color-card)',
        borderRadius: 'var(--radius-xl)',
        border: '1px solid var(--color-border)',
        boxShadow: 'var(--shadow-sm)',
        padding: '16px',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
        <div>
          <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--color-text-primary)' }}>
            Check PNR Status
          </div>
          <div style={{ fontSize: '12px', color: 'var(--color-text-tertiary)' }}>
            Enter your 10-digit PNR number for live booking &amp; chart status
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        <input
          type="text"
          inputMode="numeric"
          maxLength={10}
          value={pnrInput}
          onChange={(e) => {
            setPnrInput(e.target.value.replace(/\D/g, '').slice(0, 10))
            if (error) setError(null)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              handleCheckPnr()
            }
          }}
          placeholder="Enter 10-digit PNR (e.g. 8356186174)"
          style={{
            flex: 1,
            minWidth: '200px',
            height: '42px',
            padding: '0 14px',
            borderRadius: 'var(--radius-base)',
            border: '1px solid var(--color-border)',
            backgroundColor: 'var(--color-surface)',
            fontSize: '14px',
            fontWeight: 600,
            letterSpacing: '0.5px',
            color: 'var(--color-text-primary)',
            outline: 'none',
          }}
        />
        <button
          type="button"
          onClick={handleCheckPnr}
          disabled={isLoading}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            height: '42px',
            padding: '0 20px',
            borderRadius: '999px',
            backgroundColor: 'var(--color-accent)',
            color: '#FFFFFF',
            fontSize: '14px',
            fontWeight: 600,
            cursor: 'pointer',
            border: 'none',
          }}
        >
          <SearchIcon size={15} />
          <span>{isLoading ? 'Checking...' : 'Check PNR'}</span>
        </button>
      </div>

      {error && (
        <div
          style={{
            backgroundColor: 'var(--color-danger-soft)',
            color: '#b91c1c',
            padding: '10px 14px',
            borderRadius: 'var(--radius-base)',
            fontSize: '13px',
            fontWeight: 500,
            border: '1px solid rgba(255, 59, 48, 0.25)',
          }}
        >
          {error}
        </div>
      )}

      {result && (
        <div
          style={{
            borderRadius: 'var(--radius-lg, 14px)',
            backgroundColor: 'var(--color-surface)',
            border: '1px solid var(--color-border)',
            overflow: 'hidden',
          }}
        >
          {/* Ticket Header */}
          <div
            style={{
              padding: '14px 16px',
              backgroundColor: 'var(--color-card)',
              borderBottom: '1px dashed var(--color-border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '10px',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span
                  style={{
                    fontSize: '12px',
                    fontWeight: 700,
                    fontFamily: 'monospace',
                    color: 'var(--color-text-secondary)',
                    backgroundColor: 'var(--color-surface)',
                    padding: '2px 8px',
                    borderRadius: '6px',
                    border: '1px solid var(--color-border)',
                  }}
                >
                  PNR {result.pnr}
                </span>
                {result.journeyClass && (
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 700,
                      padding: '2px 8px',
                      borderRadius: '6px',
                      backgroundColor: 'var(--color-accent-soft)',
                      color: 'var(--color-accent)',
                    }}
                  >
                    Class {result.journeyClass}
                  </span>
                )}
                {result.quota && (
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 700,
                      padding: '2px 8px',
                      borderRadius: '6px',
                      backgroundColor: 'var(--color-surface)',
                      color: 'var(--color-text-secondary)',
                    }}
                  >
                    Quota {result.quota}
                  </span>
                )}
                {result.chartStatus && (
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 700,
                      padding: '2px 8px',
                      borderRadius: '6px',
                      textTransform: 'capitalize',
                      backgroundColor: isChartPrepared ? '#ECFDF5' : '#FFFBEB',
                      color: isChartPrepared ? '#047857' : '#B45309',
                    }}
                  >
                    {result.chartStatus}
                  </span>
                )}
              </div>

              {(result.trainNumber || result.trainName) && (
                <div style={{ fontSize: '16px', fontWeight: 700, color: 'var(--color-text-primary)' }}>
                  {result.trainNumber ? `${result.trainNumber} · ` : ''}
                  {result.trainName || ''}
                </div>
              )}
            </div>

            {result.trainNumber && onSelectTrainNumber && (
              <button
                type="button"
                onClick={() => onSelectTrainNumber(result.trainNumber!)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '7px 14px',
                  borderRadius: '999px',
                  backgroundColor: 'var(--color-accent)',
                  border: 'none',
                  color: '#FFFFFF',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <TrainIcon size={13} />
                Track Live
              </button>
            )}
          </div>

          {/* Route Strip */}
          {(result.from || result.to) && (
            <div
              style={{
                padding: '14px 16px',
                display: 'grid',
                gridTemplateColumns: '1fr auto 1fr',
                alignItems: 'center',
                gap: '12px',
                borderBottom: '1px solid var(--color-border)',
              }}
            >
              <div>
                <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--color-text-tertiary)', textTransform: 'uppercase' }}>
                  Boarding
                </div>
                <div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--color-text-primary)', letterSpacing: '-0.5px' }}>
                  {result.from?.code || '—'}
                </div>
                {result.from?.time && (
                  <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>
                    {formatFriendlyTime(result.from.time)}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
                <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--color-accent)' }}>
                  ━━━▶
                </div>
                {result.expectedPlatform && (
                  <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--color-text-tertiary)' }}>
                    PF {result.expectedPlatform}
                  </span>
                )}
              </div>

              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--color-text-tertiary)', textTransform: 'uppercase' }}>
                  Destination
                </div>
                <div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--color-text-primary)', letterSpacing: '-0.5px' }}>
                  {result.to?.code || '—'}
                </div>
                {result.to?.time && (
                  <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>
                    {formatFriendlyTime(result.to.time)}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Passengers */}
          <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-text-tertiary)', textTransform: 'uppercase' }}>
              Passengers ({result.passengers.length})
            </div>

            {result.passengers.map((p) => {
              const badge = getStatusBadgeColors(p.status)
              return (
                <div
                  key={p.number}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '10px',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    backgroundColor: 'var(--color-card)',
                    border: '1px solid var(--color-border)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span
                      style={{
                        width: '26px',
                        height: '26px',
                        borderRadius: '50%',
                        backgroundColor: 'var(--color-surface)',
                        border: '1px solid var(--color-border)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '12px',
                        fontWeight: 700,
                        color: 'var(--color-text-primary)',
                      }}
                    >
                      {p.number}
                    </span>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        <span
                          style={{
                            fontSize: '12px',
                            fontWeight: 700,
                            padding: '2px 8px',
                            borderRadius: '6px',
                            backgroundColor: badge.bg,
                            color: badge.color,
                            border: `1px solid ${badge.border}`,
                          }}
                        >
                          {p.status}
                        </span>
                        {p.coach && (
                          <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-text-primary)' }}>
                            Coach {p.coach}
                          </span>
                        )}
                        {p.seat && (
                          <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-text-secondary)' }}>
                            · Seat {p.seat}
                          </span>
                        )}
                      </div>
                      {p.berth && (
                        <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--color-text-tertiary)', marginTop: '2px' }}>
                          {p.berth}
                        </div>
                      )}
                      {!p.berth && p.bookingStatus && (
                        <div style={{ fontSize: '11px', color: 'var(--color-text-tertiary)', marginTop: '2px' }}>
                          Booked: {p.bookingStatus}
                        </div>
                      )}
                    </div>
                  </div>

                  {p.raw && (
                    <span
                      style={{
                        fontSize: '12px',
                        fontWeight: 700,
                        fontFamily: 'monospace',
                        color: 'var(--color-text-secondary)',
                        backgroundColor: 'var(--color-surface)',
                        padding: '4px 8px',
                        borderRadius: '6px',
                        border: '1px solid var(--color-border)',
                      }}
                    >
                      {p.raw}
                    </span>
                  )}
                </div>
              )
            })}

            {result.updatedAt && (
              <div style={{ fontSize: '11px', color: 'var(--color-text-tertiary)', textAlign: 'right', marginTop: '2px' }}>
                Updated: {formatFriendlyTime(result.updatedAt)}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
