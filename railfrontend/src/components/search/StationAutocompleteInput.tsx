import React, { useMemo, useState } from 'react'
import { MapPinIcon } from '../common/Icons'
import { searchRailwayStations, type RailwayStationOption } from '../../utils/stationList'

interface StationAutocompleteInputProps {
  label: string
  placeholder: string
  iconColor: string
  value: string
  selectedCode: string
  stations: RailwayStationOption[]
  onChangeText: (text: string) => void
  onSelectStation: (station: RailwayStationOption) => void
  onSubmitSearch: () => void
  onFocusLoad?: () => void
}

export const StationAutocompleteInput: React.FC<StationAutocompleteInputProps> = ({
  label,
  placeholder,
  iconColor,
  value,
  selectedCode,
  stations,
  onChangeText,
  onSelectStation,
  onSubmitSearch,
  onFocusLoad,
}) => {
  const [isOpen, setIsOpen] = useState(false)
  const [highlightedIdx, setHighlightedIdx] = useState(0)

  const matches = useMemo(() => {
    if (!isOpen || selectedCode) return []
    return searchRailwayStations(stations, value, 30)
  }, [isOpen, selectedCode, stations, value])

  const handleSelect = (station: RailwayStationOption) => {
    onSelectStation(station)
    setIsOpen(false)
    setHighlightedIdx(0)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (isOpen && matches.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setHighlightedIdx((prev) => (prev + 1) % matches.length)
        return
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        setHighlightedIdx((prev) => (prev - 1 + matches.length) % matches.length)
        return
      }
      if (e.key === 'Enter') {
        e.preventDefault()
        const picked = matches[highlightedIdx] || matches[0]
        if (picked) {
          handleSelect(picked)
          return
        }
      }
      if (e.key === 'Escape') {
        setIsOpen(false)
        return
      }
    }

    if (e.key === 'Enter') {
      e.preventDefault()
      onSubmitSearch()
    }
  }

  return (
    <div style={{ position: 'relative', width: '100%' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          backgroundColor: 'var(--color-surface)',
          borderRadius: 'var(--radius-base)',
          padding: '8px 14px',
          border: '1px solid var(--color-border)',
        }}
      >
        <MapPinIcon size={18} style={{ color: iconColor, flexShrink: 0 }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontSize: '10px',
              fontWeight: 600,
              color: 'var(--color-text-tertiary)',
              textTransform: 'uppercase',
            }}
          >
            {label}
          </div>
          <input
            type="text"
            value={value}
            onFocus={() => {
              onFocusLoad?.()
              setIsOpen(true)
            }}
            onBlur={() => {
              setIsOpen(false)
            }}
            onChange={(e) => {
              onChangeText(e.target.value)
              setIsOpen(true)
              setHighlightedIdx(0)
            }}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            autoComplete="off"
            style={{
              width: '100%',
              border: 'none',
              outline: 'none',
              backgroundColor: 'transparent',
              fontSize: '14px',
              fontWeight: 600,
              color: 'var(--color-text-primary)',
            }}
          />
        </div>
        {selectedCode && (
          <span
            style={{
              fontSize: '11px',
              fontWeight: 700,
              padding: '2px 7px',
              borderRadius: '6px',
              backgroundColor: 'var(--color-accent-soft)',
              color: 'var(--color-accent)',
              fontFamily: 'monospace',
              flexShrink: 0,
            }}
          >
            {selectedCode}
          </span>
        )}
      </div>

      {isOpen && matches.length > 0 && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            right: 0,
            zIndex: 50,
            backgroundColor: 'var(--color-card)',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-base)',
            boxShadow: 'var(--shadow-lg)',
            maxHeight: '260px',
            overflowY: 'auto',
            padding: '4px',
          }}
        >
          {matches.map((station, idx) => {
            const isActive = idx === highlightedIdx
            const showCity =
              station.city && station.city.toLowerCase() !== station.name.toLowerCase()
            return (
              <button
                key={`${station.code}-${station.name}`}
                type="button"
                onMouseDown={(e) => {
                  // Prevent input blur before selection completes
                  e.preventDefault()
                  handleSelect(station)
                }}
                onMouseEnter={() => setHighlightedIdx(idx)}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  padding: '8px 10px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: isActive ? 'var(--color-surface)' : 'transparent',
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      fontSize: '13px',
                      fontWeight: 600,
                      color: 'var(--color-text-primary)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {station.name}
                  </div>
                  {showCity && (
                    <div
                      style={{
                        fontSize: '11px',
                        color: 'var(--color-text-tertiary)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {station.city}
                    </div>
                  )}
                </div>
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    padding: '2px 7px',
                    borderRadius: '6px',
                    backgroundColor: 'var(--color-accent-soft)',
                    color: 'var(--color-accent)',
                    fontFamily: 'monospace',
                    flexShrink: 0,
                  }}
                >
                  {station.code}
                </span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
