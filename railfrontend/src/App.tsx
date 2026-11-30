import { useState, useEffect } from 'react'
import { TopNav } from './components/layout/TopNav'
import { SearchBar } from './components/search/SearchBar'
import { PnrStatusCard } from './components/search/PnrStatusCard'
import { RecentSearches } from './components/dashboard/RecentSearches'
import { FavouriteSection } from './components/dashboard/FavouriteSection'
import { OfflineSection } from './components/dashboard/OfflineSection'
import { EmptyHero } from './components/dashboard/EmptyHero'
import { LiveTrackingView } from './components/live/LiveTrackingView'
import type { TrainSummary, RecentSearch, FavouriteTrain, OfflineTrainSnapshot } from './types'
import { storage } from './services/api'

export default function App() {
  const [activeTrainNumber, setActiveTrainNumber] = useState<string | null>(() => {
    return new URLSearchParams(window.location.search).get('train')
  })
  const [recents, setRecents] = useState<RecentSearch[]>(() => storage.getRecents())
  const [favourites, setFavourites] = useState<FavouriteTrain[]>(() => storage.getFavourites())
  const [offlineTrains, setOfflineTrains] = useState<OfflineTrainSnapshot[]>(() =>
    storage.getOfflineSavedTrains()
  )
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem('checkrail_theme') === 'dark' ? 'dark' : 'light'
    } catch {
      return 'light'
    }
  })

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    try {
      localStorage.setItem('checkrail_theme', theme)
    } catch {
      // ignore
    }
  }, [theme])

  useEffect(() => {
    const handlePopState = () => {
      const train = new URLSearchParams(window.location.search).get('train')
      setActiveTrainNumber(train)
      setRecents(storage.getRecents())
      setFavourites(storage.getFavourites())
      setOfflineTrains(storage.getOfflineSavedTrains())
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  const reloadStorage = () => {
    setRecents(storage.getRecents())
    setFavourites(storage.getFavourites())
    setOfflineTrains(storage.getOfflineSavedTrains())
  }

  const scrollToSection = (sectionId: string) => {
    if (activeTrainNumber !== null) {
      setActiveTrainNumber(null)
      window.history.pushState({}, '', window.location.pathname)
      reloadStorage()
      setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }, 60)
    } else {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  const handleSelectTrain = (train: TrainSummary) => {
    setActiveTrainNumber(train.trainNumber)
    // Update URL query without full page reload
    window.history.pushState({}, '', `/?train=${train.trainNumber}`)
    reloadStorage()
  }

  const handleSelectTrainNumber = (num: string) => {
    setActiveTrainNumber(num)
    window.history.pushState({}, '', `/?train=${num}`)
    reloadStorage()
  }

  const handleBackToHome = () => {
    setActiveTrainNumber(null)
    window.history.pushState({}, '', window.location.pathname)
    reloadStorage()
  }

  const handleRemoveRecent = (trainNumber: string) => {
    storage.removeRecent(trainNumber)
    setRecents(storage.getRecents())
  }

  const handleClearAllRecents = () => {
    storage.clearRecents()
    setRecents([])
  }

  const handleRemoveFavourite = (trainNumber: string) => {
    storage.removeFavourite(trainNumber)
    setFavourites(storage.getFavourites())
  }

  const handleRemoveOffline = (trainNumber: string) => {
    storage.removeOfflineSnapshot(trainNumber)
    setOfflineTrains(storage.getOfflineSavedTrains())
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        backgroundColor: 'var(--color-bg)',
        display: 'flex',
        flexDirection: 'column',
        paddingBottom: '32px',
      }}
    >
      {/* Top Header */}
      <TopNav
        onBackToHome={handleBackToHome}
        showBackButton={activeTrainNumber !== null}
        favouriteCount={favourites.length}
        offlineCount={offlineTrains.length}
        onFavouritesClick={() => scrollToSection('favourites-section')}
        onOfflineClick={() => scrollToSection('offline-section')}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
      />

      {/* Main Content Area */}
      <main
        style={{
          flex: 1,
          width: '100%',
          padding: '24px 16px',
          boxSizing: 'border-box',
        }}
      >
        {activeTrainNumber ? (
          <LiveTrackingView
            trainNumber={activeTrainNumber}
            onFavouritesChanged={reloadStorage}
            onBackToHome={handleBackToHome}
          />
        ) : (
          <div style={{ maxWidth: '820px', margin: '0 auto', width: '100%' }}>
            {/* Search Bar */}
            <SearchBar
              onSelectTrain={handleSelectTrain}
              autoFocus={true}
            />

            {/* PNR Status Check */}
            <PnrStatusCard onSelectTrainNumber={handleSelectTrainNumber} />

            {/* Recent Searches Chips */}
            <RecentSearches
              recents={recents}
              onSelectRecent={(item) => handleSelectTrainNumber(item.trainNumber)}
              onRemoveRecent={handleRemoveRecent}
              onClearAll={handleClearAllRecents}
            />

            {/* Favourites Section */}
            <FavouriteSection
              favourites={favourites}
              onSelectTrain={handleSelectTrainNumber}
              onRemoveFavourite={handleRemoveFavourite}
            />

            {/* Offline Saved Trains Section */}
            <OfflineSection
              offlineTrains={offlineTrains}
              onSelectTrain={handleSelectTrainNumber}
              onRemoveOffline={handleRemoveOffline}
            />

            {/* Landing Hero (when user hasn't searched or as clean welcome) */}
            <EmptyHero
              onSelectQuickTrain={handleSelectTrainNumber}
            />
          </div>
        )}
      </main>
    </div>
  )
}
