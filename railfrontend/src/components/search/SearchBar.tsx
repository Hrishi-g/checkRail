import React, { useCallback, useEffect, useRef, useState } from 'react'
import type { TrainSummary } from '../../types'
import { SearchIcon, TrainIcon, CloseIcon, ChevronRightIcon, CalendarIcon } from '../common/Icons'
import { trainApi } from '../../services/api'
import { loadRailwayStations, type RailwayStationOption } from '../../utils/stationList'
import { StationAutocompleteInput } from './StationAutocompleteInput'

type SearchMode = 'nameOrNumber' | 'stations'

interface SearchBarProps {
  onSelectTrain: (train: TrainSummary) => void
  initialQuery?: string
  autoFocus?: boolean
}

const WEEK_DAYS = [
  { key: 'MON', label: 'M' },
  { key: 'TUE', label: 'T' },
  { key: 'WED', label: 'W' },
  { key: 'THU', label: 'T' },
  { key: 'FRI', label: 'F' },
  { key: 'SAT', label: 'S' },
  { key: 'SUN', label: 'S' },
] as const

const RunningDaysBoxes: React.FC<{ runsDays?: string[] }> = ({ runsDays }) => {
  if (!runsDays || runsDays.length === 0) return null

  const normalized = runsDays.map((d) => d.trim().toUpperCase())
  const isDaily = normalized.includes('DAILY')
  const activeSet = new Set(normalized.map((d) => d.slice(0, 3)))

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
      {WEEK_DAYS.map((day) => {
        const isActive = isDaily || activeSet.has(day.key)
        return (
          <span
            key={day.key}
            title={day.key}
            style={{
              width: '20px',
              height: '20px',
              borderRadius: '5px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '10px',
              fontWeight: isActive ? 700 : 500,
              backgroundColor: isActive ? 'var(--color-accent-soft)' : 'var(--color-surface)',
              color: isActive ? 'var(--color-accent)' : 'var(--color-text-tertiary)',
              border: isActive ? '1px solid rgba(0, 113, 227, 0.28)' : '1px solid var(--color-border)',
            }}
          >
            {day.label}
          </span>
        )
      })}
    </div>
  )
}

const PAGE_SIZE = 10

export const SearchBar: React.FC<SearchBarProps> = ({
  onSelectTrain,
  initialQuery = '',
}) => {
  const [mode, setMode] = useState<SearchMode>('nameOrNumber')
  const [queryInput, setQueryInput] = useState(initialQuery)
  const [fromStationInput, setFromStationInput] = useState('')
  const [fromStationCode, setFromStationCode] = useState('')
  const [toStationInput, setToStationInput] = useState('')
  const [toStationCode, setToStationCode] = useState('')
  const [journeyDate, setJourneyDate] = useState(() => new Date().toLocaleDateString('en-CA'))
  const dateInputRef = useRef<HTMLInputElement | null>(null)
  const [stationsList, setStationsList] = useState<RailwayStationOption[]>([])

  const getOffsetDate = (daysAhead: number): string => {
    const d = new Date()
    d.setDate(d.getDate() + daysAhead)
    return d.toLocaleDateString('en-CA')
  }

  const formatDateDisplay = (isoDate: string): { primary: string; tag: string | null } => {
    const today = getOffsetDate(0)
    const tomorrow = getOffsetDate(1)
    const parsed = new Date(`${isoDate}T00:00:00`)
    if (isNaN(parsed.getTime())) {
      return { primary: isoDate, tag: null }
    }
    const formatted = parsed.toLocaleDateString('en-IN', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
    })
    if (isoDate === today) return { primary: formatted, tag: 'Today' }
    if (isoDate === tomorrow) return { primary: formatted, tag: 'Tomorrow' }
    return { primary: formatted, tag: null }
  }

  const ensureStationsLoaded = useCallback(() => {
    if (stationsList.length > 0) return
    loadRailwayStations()
      .then((list) => setStationsList(list))
      .catch(() => {
        // Ignore load errors; user can still type station code manually
      })
  }, [stationsList.length])

  useEffect(() => {
    if (mode === 'stations') {
      ensureStationsLoaded()
    }
  }, [mode, ensureStationsLoaded])

  const [isLoading, setIsLoading] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)
  const [results, setResults] = useState<TrainSummary[]>([])
  const [currentPage, setCurrentPage] = useState(1)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const totalPages = Math.max(1, Math.ceil(results.length / PAGE_SIZE))
  const startIndex = (currentPage - 1) * PAGE_SIZE
  const paginatedResults = results.slice(startIndex, startIndex + PAGE_SIZE)

  // Trigger search on explicit click or Enter
  const handleExecuteSearch = async () => {
    setErrorMessage(null)
    setIsLoading(true)
    setHasSearched(true)
    setCurrentPage(1)

    try {
      if (mode === 'nameOrNumber') {
        const q = queryInput.trim()
        if (q.length < 2) {
          setErrorMessage('Please enter at least 2 characters or a train number (e.g. 12951, gor)')
          setIsLoading(false)
          return
        }
        const res = await trainApi.searchTrains(q)
        setResults(res.results || [])
      } else {
        const from = (fromStationCode || fromStationInput).trim().toUpperCase()
        const to = (toStationCode || toStationInput).trim().toUpperCase()
        if (!from || !to) {
          setErrorMessage('Please enter both From and To stations (e.g. NDLS to MMCT)')
          setIsLoading(false)
          return
        }
        const res = await trainApi.searchBetweenStations(from, to, journeyDate)
        setResults(res.results || [])
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Search failed. Please try again.')
      setResults([])
    } finally {
      setIsLoading(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      handleExecuteSearch()
    }
  }

  const handleClear = () => {
    setQueryInput('')
    setFromStationInput('')
    setFromStationCode('')
    setToStationInput('')
    setToStationCode('')
    setJourneyDate(new Date().toLocaleDateString('en-CA'))
    setResults([])
    setHasSearched(false)
    setErrorMessage(null)
  }

  return (
    <div
      style={{
        width: '100%',
        maxWidth: '720px',
        margin: '0 auto',
        display: 'flex',
        flexDirection: 'column',
        gap: '14px',
      }}
    >
      {/* Search Mode Options Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '8px',
          flexWrap: 'wrap',
        }}
      >
        <button
          type="button"
          onClick={() => {
            setMode('nameOrNumber')
            setErrorMessage(null)
          }}
          style={{
            padding: '8px 18px',
            borderRadius: '999px',
            fontSize: '13px',
            fontWeight: 600,
            border: '1px solid',
            borderColor: mode === 'nameOrNumber' ? 'var(--color-accent)' : 'var(--color-border)',
            backgroundColor: mode === 'nameOrNumber' ? 'var(--color-accent)' : 'var(--color-card)',
            color: mode === 'nameOrNumber' ? '#FFFFFF' : 'var(--color-text-secondary)',
            boxShadow: mode === 'nameOrNumber' ? '0 2px 8px rgba(0, 113, 227, 0.25)' : 'var(--shadow-xs)',
            transition: 'all 0.18s ease',
            cursor: 'pointer',
          }}
        >
          Train Name or Number
        </button>

        <button
          type="button"
          onClick={() => {
            setMode('stations')
            setErrorMessage(null)
          }}
          style={{
            padding: '8px 18px',
            borderRadius: '999px',
            fontSize: '13px',
            fontWeight: 600,
            border: '1px solid',
            borderColor: mode === 'stations' ? 'var(--color-accent)' : 'var(--color-border)',
            backgroundColor: mode === 'stations' ? 'var(--color-accent)' : 'var(--color-card)',
            color: mode === 'stations' ? '#FFFFFF' : 'var(--color-text-secondary)',
            boxShadow: mode === 'stations' ? '0 2px 8px rgba(0, 113, 227, 0.25)' : 'var(--shadow-xs)',
            transition: 'all 0.18s ease',
            cursor: 'pointer',
          }}
        >
          Between Stations
        </button>
      </div>

      {/* Main Search Input Container */}
      <div
        style={{
          backgroundColor: 'var(--color-card)',
          borderRadius: 'var(--radius-xl)',
          border: '1.5px solid var(--color-border)',
          boxShadow: 'var(--shadow-md)',
          padding: mode === 'stations' ? '12px 16px' : '6px 8px 6px 20px',
          display: 'flex',
          flexDirection: mode === 'stations' ? 'column' : 'row',
          alignItems: 'center',
          gap: '12px',
          transition: 'all 0.2s ease',
        }}
      >
        {/* Mode 1: Search Train by Name or Number */}
        {mode === 'nameOrNumber' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1, width: '100%', minWidth: 0 }}>
            <span style={{ color: 'var(--color-accent)', display: 'flex', flexShrink: 0 }}>
              <TrainIcon size={20} />
            </span>
            <input
              type="text"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Search train by Name or Number (e.g. 12951, Rajdhani)..."
              style={{
                flex: 1,
                minWidth: 0,
                height: '46px',
                fontSize: '15px',
                fontWeight: 500,
                border: 'none',
                outline: 'none',
                color: 'var(--color-text-primary)',
                backgroundColor: 'transparent',
              }}
            />
            {queryInput && (
              <button
                type="button"
                onClick={handleClear}
                style={{ color: 'var(--color-text-tertiary)', padding: '6px', cursor: 'pointer', flexShrink: 0 }}
              >
                <CloseIcon size={18} />
              </button>
            )}
            <button
              type="button"
              onClick={handleExecuteSearch}
              disabled={isLoading}
              className="search-submit-btn"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                height: '46px',
                padding: '0 22px',
                borderRadius: '999px',
                backgroundColor: 'var(--color-accent)',
                color: '#FFFFFF',
                fontSize: '14px',
                fontWeight: 600,
                cursor: 'pointer',
                boxShadow: '0 2px 8px rgba(0, 113, 227, 0.3)',
                whiteSpace: 'nowrap',
                flexShrink: 0,
                transition: 'all 0.15s ease',
              }}
            >
              {isLoading ? (
                <div
                  className="animate-spin"
                  style={{
                    width: '16px',
                    height: '16px',
                    borderRadius: '50%',
                    border: '2px solid rgba(255,255,255,0.4)',
                    borderTopColor: '#fff',
                  }}
                />
              ) : (
                <SearchIcon size={18} />
              )}
              <span>{isLoading ? 'Searching...' : 'Search Train'}</span>
            </button>
          </div>
        )}

        {/* Mode 2: Search Between Stations */}
        {mode === 'stations' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', width: '100%' }}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: '10px',
                width: '100%',
              }}
            >
              {/* From Station */}
              <StationAutocompleteInput
                label="From Station"
                placeholder="e.g. NDLS or New Delhi"
                iconColor="var(--color-accent)"
                value={fromStationInput}
                selectedCode={fromStationCode}
                stations={stationsList}
                onFocusLoad={ensureStationsLoaded}
                onChangeText={(text) => {
                  setFromStationInput(text)
                  setFromStationCode('')
                }}
                onSelectStation={(station) => {
                  setFromStationInput(`${station.name} (${station.code})`)
                  setFromStationCode(station.code)
                }}
                onSubmitSearch={handleExecuteSearch}
              />

              {/* To Station */}
              <StationAutocompleteInput
                label="To Station"
                placeholder="e.g. MMCT or Mumbai"
                iconColor="#10b981"
                value={toStationInput}
                selectedCode={toStationCode}
                stations={stationsList}
                onFocusLoad={ensureStationsLoaded}
                onChangeText={(text) => {
                  setToStationInput(text)
                  setToStationCode('')
                }}
                onSelectStation={(station) => {
                  setToStationInput(`${station.name} (${station.code})`)
                  setToStationCode(station.code)
                }}
                onSubmitSearch={handleExecuteSearch}
              />

              {/* Journey Date */}
              {(() => {
                const todayIso = getOffsetDate(0)
                const tomorrowIso = getOffsetDate(1)
                const dayAfterIso = getOffsetDate(2)
                const display = formatDateDisplay(journeyDate)

                return (
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                    }}
                  >
                    <div
                      onClick={() => {
                        const input = dateInputRef.current
                        if (!input) return
                        if (typeof input.showPicker === 'function') {
                          input.showPicker()
                        } else {
                          input.focus()
                          input.click()
                        }
                      }}
                      style={{
                        position: 'relative',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        backgroundColor: 'var(--color-surface)',
                        borderRadius: 'var(--radius-base)',
                        padding: '8px 14px',
                        border: '1px solid var(--color-border)',
                        cursor: 'pointer',
                      }}
                    >
                      <CalendarIcon size={18} style={{ color: '#f59e0b', flexShrink: 0 }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: '10px',
                            fontWeight: 600,
                            color: 'var(--color-text-tertiary)',
                            textTransform: 'uppercase',
                          }}
                        >
                          Journey Date
                        </div>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            fontSize: '14px',
                            fontWeight: 600,
                            color: 'var(--color-text-primary)',
                          }}
                        >
                          <span>{display.primary}</span>
                          {display.tag && (
                            <span
                              style={{
                                fontSize: '10px',
                                fontWeight: 700,
                                padding: '1px 6px',
                                borderRadius: '999px',
                                backgroundColor: 'var(--color-accent-soft)',
                                color: 'var(--color-accent)',
                              }}
                            >
                              {display.tag}
                            </span>
                          )}
                        </div>
                      </div>
                      <input
                        ref={dateInputRef}
                        type="date"
                        min={todayIso}
                        value={journeyDate}
                        onChange={(e) => {
                          if (e.target.value) setJourneyDate(e.target.value)
                        }}
                        onKeyDown={handleKeyDown}
                        aria-label="Journey Date"
                        style={{
                          position: 'absolute',
                          inset: 0,
                          opacity: 0,
                          cursor: 'pointer',
                          width: '100%',
                          height: '100%',
                        }}
                      />
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', paddingLeft: '2px' }}>
                      {[
                        { label: 'Today', value: todayIso },
                        { label: 'Tomorrow', value: tomorrowIso },
                        { label: '+2 Days', value: dayAfterIso },
                      ].map((opt) => {
                        const active = journeyDate === opt.value
                        return (
                          <button
                            key={opt.label}
                            type="button"
                            onClick={() => setJourneyDate(opt.value)}
                            style={{
                              padding: '3px 9px',
                              borderRadius: '999px',
                              fontSize: '11px',
                              fontWeight: 600,
                              cursor: 'pointer',
                              border: active
                                ? '1px solid var(--color-accent)'
                                : '1px solid var(--color-border)',
                              backgroundColor: active ? 'var(--color-accent-soft)' : 'var(--color-card)',
                              color: active ? 'var(--color-accent)' : 'var(--color-text-secondary)',
                            }}
                          >
                            {opt.label}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )
              })()}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              {(fromStationInput || toStationInput) && (
                <button
                  type="button"
                  onClick={handleClear}
                  style={{
                    padding: '8px 16px',
                    borderRadius: '999px',
                    fontSize: '13px',
                    color: 'var(--color-text-secondary)',
                    cursor: 'pointer',
                  }}
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={handleExecuteSearch}
                disabled={isLoading}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  height: '42px',
                  padding: '0 24px',
                  borderRadius: '999px',
                  backgroundColor: 'var(--color-accent)',
                  color: '#FFFFFF',
                  fontSize: '14px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  boxShadow: '0 2px 8px rgba(0, 113, 227, 0.3)',
                }}
              >
                {isLoading ? (
                  <div
                    className="animate-spin"
                    style={{
                      width: '16px',
                      height: '16px',
                      borderRadius: '50%',
                      border: '2px solid rgba(255,255,255,0.4)',
                      borderTopColor: '#fff',
                    }}
                  />
                ) : (
                  <SearchIcon size={16} />
                )}
                <span>{isLoading ? 'Finding Trains...' : 'Find Trains'}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Inline Error Message */}
      {errorMessage && (
        <div
          style={{
            backgroundColor: 'var(--color-danger-soft)',
            color: '#b91c1c',
            padding: '10px 16px',
            borderRadius: 'var(--radius-base)',
            fontSize: '13px',
            fontWeight: 500,
            border: '1px solid rgba(255, 59, 48, 0.25)',
            textAlign: 'center',
          }}
        >
          {errorMessage}
        </div>
      )}

      {/* Search Results Display Section */}
      {hasSearched && (
        <div
          style={{
            backgroundColor: 'var(--color-card)',
            borderRadius: 'var(--radius-xl)',
            border: '1px solid var(--color-border)',
            boxShadow: 'var(--shadow-md)',
            padding: '16px',
            animation: 'fadeSlideUp 0.2s var(--ease-spring)',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0 4px 6px',
              borderBottom: '1px solid var(--color-surface)',
            }}
          >
            <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-text-secondary)' }}>
              Search Results ({results.length})
            </span>
            <button
              onClick={() => {
                setHasSearched(false)
                setResults([])
              }}
              style={{ fontSize: '12px', color: 'var(--color-text-tertiary)', cursor: 'pointer' }}
            >
              Dismiss
            </button>
          </div>

          {results.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '24px 16px', color: 'var(--color-text-secondary)' }}>
              <div style={{ fontSize: '15px', fontWeight: 600, color: 'var(--color-text-primary)' }}>
                No trains found
              </div>
              <div style={{ fontSize: '13px', marginTop: '4px' }}>
                Please verify the train name, number, or station code and try again.
              </div>
            </div>
          ) : (
            <>
              {paginatedResults.map((train) => {
              const sourceLabel =
                train.source && train.source !== train.sourceCode
                  ? `${train.source} (${train.sourceCode})`
                  : train.sourceCode
              const destLabel =
                train.destination && train.destination !== train.destinationCode
                  ? `${train.destination} (${train.destinationCode})`
                  : train.destinationCode

              return (
                <div
                  key={train.trainNumber}
                  onClick={() => onSelectTrain(train)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                    padding: '12px 14px',
                    borderRadius: 'var(--radius-base)',
                    backgroundColor: 'var(--color-surface)',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                    border: '1px solid transparent',
                    flexWrap: 'wrap',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = 'var(--color-card)'
                    e.currentTarget.style.borderColor = 'var(--color-accent)'
                    e.currentTarget.style.transform = 'translateY(-1px)'
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = 'var(--color-surface)'
                    e.currentTarget.style.borderColor = 'transparent'
                    e.currentTarget.style.transform = 'translateY(0)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        width: '38px',
                        height: '38px',
                        borderRadius: '10px',
                        backgroundColor: 'var(--color-card)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'var(--color-accent)',
                        boxShadow: 'var(--shadow-xs)',
                        flexShrink: 0,
                      }}
                    >
                      <TrainIcon size={19} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '15px', fontWeight: 700, color: 'var(--color-text-primary)' }}>
                          {train.trainName}
                        </span>
                        <span
                          style={{
                            fontSize: '12px',
                            fontWeight: 700,
                            backgroundColor: 'var(--color-accent-soft)',
                            color: 'var(--color-accent)',
                            padding: '1px 8px',
                            borderRadius: '6px',
                          }}
                        >
                          #{train.trainNumber}
                        </span>
                        {train.trainType && (
                          <span
                            style={{
                              fontSize: '10px',
                              fontWeight: 600,
                              backgroundColor: '#E2E8F0',
                              color: '#475569',
                              padding: '1px 6px',
                              borderRadius: '5px',
                            }}
                          >
                            {train.trainType}
                          </span>
                        )}
                      </div>
                      <div
                        style={{
                          fontSize: '13px',
                          color: 'var(--color-text-secondary)',
                          marginTop: '4px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          flexWrap: 'wrap',
                        }}
                      >
                        <span style={{ fontWeight: 500 }}>
                          {sourceLabel} → {destLabel}
                        </span>
                        <RunningDaysBoxes runsDays={train.runsDays} />
                      </div>
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      color: 'var(--color-accent)',
                      fontSize: '13px',
                      fontWeight: 600,
                      flexShrink: 0,
                    }}
                  >
                    <span>Track Live</span>
                    <ChevronRightIcon size={16} />
                  </div>
                </div>
              )
            })}

              {results.length > PAGE_SIZE && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingTop: '10px',
                    marginTop: '4px',
                    borderTop: '1px solid var(--color-surface)',
                    flexWrap: 'wrap',
                    gap: '8px',
                  }}
                >
                  <span style={{ fontSize: '12px', color: 'var(--color-text-tertiary)' }}>
                    Showing {startIndex + 1}–{Math.min(startIndex + PAGE_SIZE, results.length)} of {results.length} (Page {currentPage} of {totalPages})
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                      style={{
                        padding: '6px 14px',
                        borderRadius: '999px',
                        fontSize: '12px',
                        fontWeight: 600,
                        border: '1px solid var(--color-border)',
                        backgroundColor: currentPage === 1 ? 'var(--color-surface)' : 'var(--color-card)',
                        color: currentPage === 1 ? 'var(--color-text-tertiary)' : 'var(--color-text-primary)',
                        cursor: currentPage === 1 ? 'not-allowed' : 'pointer',
                      }}
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      disabled={currentPage === totalPages}
                      style={{
                        padding: '6px 14px',
                        borderRadius: '999px',
                        fontSize: '12px',
                        fontWeight: 600,
                        border: '1px solid',
                        borderColor: currentPage === totalPages ? 'var(--color-border)' : 'var(--color-accent)',
                        backgroundColor: currentPage === totalPages ? 'var(--color-surface)' : 'var(--color-accent)',
                        color: currentPage === totalPages ? 'var(--color-text-tertiary)' : '#FFFFFF',
                        cursor: currentPage === totalPages ? 'not-allowed' : 'pointer',
                      }}
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}
