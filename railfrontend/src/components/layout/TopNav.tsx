import React, { useState } from 'react'
import { TrainIcon, StarIcon, ArrowLeftIcon, BoltIcon, SunIcon, MoonIcon } from '../common/Icons'

interface TopNavProps {
  onBackToHome?: () => void
  showBackButton?: boolean
  favouriteCount?: number
  offlineCount?: number
  onFavouritesClick?: () => void
  onOfflineClick?: () => void
  theme?: 'light' | 'dark'
  onToggleTheme?: () => void
}

interface NavPillWithPopoverProps {
  label: string
  count: number
  icon: React.ReactNode
  emptyMessage: string
  onActionClick?: () => void
}

const NavPillWithPopover: React.FC<NavPillWithPopoverProps> = ({
  label,
  count,
  icon,
  emptyMessage,
  onActionClick,
}) => {
  const [showPopover, setShowPopover] = useState(false)

  return (
    <div
      style={{ position: 'relative' }}
      onMouseEnter={() => {
        if (count === 0) setShowPopover(true)
      }}
      onMouseLeave={() => setShowPopover(false)}
    >
      <button
        type="button"
        onClick={() => {
          if (count === 0) {
            setShowPopover((prev) => !prev)
          } else {
            setShowPopover(false)
            onActionClick?.()
          }
        }}
        className="topnav-pill"
        style={{
          display: 'flex',
          alignItems: 'center',
          borderRadius: '999px',
          backgroundColor: 'var(--color-surface)',
          border: '1px solid var(--color-border)',
          fontWeight: 500,
          color: 'var(--color-text-primary)',
          cursor: 'pointer',
          transition: 'all 0.2s',
          whiteSpace: 'nowrap',
        }}
        onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--color-surface-hover)')}
        onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'var(--color-surface)')}
      >
        {icon}
        <span className="topnav-pill-label">{label}</span>
        <span
          style={{
            backgroundColor: count > 0 ? 'var(--color-accent-soft)' : '#E2E8F0',
            color: count > 0 ? 'var(--color-accent)' : '#64748B',
            fontSize: '11px',
            fontWeight: 600,
            padding: '1px 6px',
            borderRadius: '999px',
          }}
        >
          {count}
        </span>
      </button>

      {count === 0 && showPopover && (
        <div
          role="tooltip"
          style={{
            position: 'absolute',
            top: 'calc(100% + 8px)',
            right: 0,
            width: '230px',
            padding: '10px 12px',
            borderRadius: '10px',
            backgroundColor: '#0F172A',
            color: '#F8FAFC',
            fontSize: '12px',
            lineHeight: 1.45,
            boxShadow: '0 10px 25px rgba(15, 23, 42, 0.22)',
            zIndex: 200,
          }}
        >
          {emptyMessage}
        </div>
      )}
    </div>
  )
}

export const TopNav: React.FC<TopNavProps> = ({
  onBackToHome,
  showBackButton = false,
  favouriteCount = 0,
  offlineCount = 0,
  onFavouritesClick,
  onOfflineClick,
  theme = 'light',
  onToggleTheme,
}) => {
  return (
    <header
      className="topnav-header"
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 100,
        height: '64px',
        backgroundColor: 'var(--color-nav-bg)',
        backdropFilter: 'blur(20px) saturate(180%)',
        WebkitBackdropFilter: 'blur(20px) saturate(180%)',
        borderBottom: '1px solid var(--color-border)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        transition: 'all 0.2s ease',
      }}
    >
      <div className="topnav-left" style={{ display: 'flex', alignItems: 'center', gap: '14px', minWidth: 0 }}>
        {showBackButton && (
          <button
            type="button"
            onClick={onBackToHome}
            aria-label="Back to dashboard"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '34px',
              height: '34px',
              borderRadius: '50%',
              backgroundColor: 'var(--color-surface)',
              color: 'var(--color-text-primary)',
              transition: 'background 0.2s',
              cursor: 'pointer',
              flexShrink: 0,
            }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--color-surface-hover)')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'var(--color-surface)')}
          >
            <ArrowLeftIcon size={17} />
          </button>
        )}

        <div
          onClick={onBackToHome}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            cursor: 'pointer',
            userSelect: 'none',
            minWidth: 0,
          }}
        >
          <div
            className={showBackButton ? 'topnav-brand-icon--with-back' : undefined}
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              backgroundColor: 'var(--color-accent-soft)',
              color: 'var(--color-accent)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <TrainIcon size={20} />
          </div>
          <div>
            <span
              className="topnav-logo-text"
              style={{
                fontSize: '18px',
                fontWeight: 700,
                letterSpacing: '-0.3px',
                color: 'var(--color-text-primary)',
              }}
            >
              check<span style={{ color: 'var(--color-accent)' }}>Rail</span>
            </span>
          </div>
        </div>
      </div>

      <div className="topnav-actions">
        <NavPillWithPopover
          label="Offline"
          count={offlineCount}
          icon={<BoltIcon size={15} style={{ color: '#059669' }} />}
          emptyMessage="No offline trains saved yet. Search for a train and click Save Offline to access it without internet."
          onActionClick={onOfflineClick}
        />
        <NavPillWithPopover
          label="Favourites"
          count={favouriteCount}
          icon={<StarIcon size={15} filled={favouriteCount > 0} />}
          emptyMessage="No favourites yet. Search for a train and click the star icon to add it to Favourites."
          onActionClick={onFavouritesClick}
        />
        {onToggleTheme && (
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '34px',
              height: '34px',
              borderRadius: '999px',
              backgroundColor: 'var(--color-surface)',
              border: '1px solid var(--color-border)',
              color: theme === 'dark' ? '#FBBF24' : 'var(--color-text-primary)',
              cursor: 'pointer',
              flexShrink: 0,
              transition: 'all 0.2s',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--color-surface-hover)')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'var(--color-surface)')}
          >
            {theme === 'dark' ? <SunIcon size={16} /> : <MoonIcon size={16} />}
          </button>
        )}
      </div>
    </header>
  )
}
