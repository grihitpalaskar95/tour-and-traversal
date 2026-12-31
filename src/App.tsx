/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import ContinentAtlasStrip from './components/ContinentAtlasStrip';
import DestinationCarousel from './components/DestinationCarousel';
import Footer from './components/Footer';
import GlobeExplorer from './components/GlobeExplorer';
import Navbar from './components/Navbar';
import TourPackageDrawer from './components/TourPackageDrawer';
import TripsDrawer from './components/TripsDrawer';
import { CONTINENT_PRESETS, DESTINATIONS } from './data/destinations';
import type {
  BookingRecord,
  ContinentId,
  CurrencyCode,
  Destination,
} from './types/travel';

const STORAGE_KEYS = {
  wishlist: 'meridian_wishlist_v1',
  bookings: 'meridian_bookings_v1',
  currency: 'meridian_currency_v1',
};

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [activeContinent, setActiveContinent] = useState<ContinentId>('world');
  const [selectedDestination, setSelectedDestination] = useState<Destination | null>(null);
  const [tripsDrawerOpen, setTripsDrawerOpen] = useState(false);
  const [focusRequest, setFocusRequest] = useState<{
    lat: number;
    lng: number;
    distance: number;
    nonce: number;
  } | null>(null);

  const [wishlistIds, setWishlistIds] = useState<string[]>(() =>
    readJsonStorage<string[]>(STORAGE_KEYS.wishlist, [])
  );
  const [bookings, setBookings] = useState<BookingRecord[]>(() =>
    readJsonStorage<BookingRecord[]>(STORAGE_KEYS.bookings, [])
  );
  const [currency, setCurrency] = useState<CurrencyCode>(() => {
    const saved = readJsonStorage<CurrencyCode>(STORAGE_KEYS.currency, 'USD');
    return saved === 'USD' || saved === 'EUR' || saved === 'GBP' ? saved : 'USD';
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.wishlist, JSON.stringify(wishlistIds));
    } catch {
      // Ignore storage quota errors
    }
  }, [wishlistIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.bookings, JSON.stringify(bookings));
    } catch {
      // Ignore storage quota errors
    }
  }, [bookings]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.currency, JSON.stringify(currency));
    } catch {
      // Ignore storage quota errors
    }
  }, [currency]);

  const handleToggleWishlist = useCallback((destinationId: string) => {
    setWishlistIds((prev) =>
      prev.includes(destinationId)
        ? prev.filter((id) => id !== destinationId)
        : [...prev, destinationId]
    );
  }, []);

  const handleConfirmBooking = useCallback((booking: BookingRecord) => {
    setBookings((prev) => [booking, ...prev]);
  }, []);

  const handleRemoveBooking = useCallback((reference: string) => {
    setBookings((prev) => prev.filter((b) => b.reference !== reference));
  }, []);

  const handleSelectDestination = useCallback((destination: Destination) => {
    setSelectedDestination(destination);
    setActiveContinent(destination.continent);
  }, []);

  const handleLocateOnGlobe = useCallback((destination: Destination) => {
    setActiveContinent(destination.continent);
    setFocusRequest({
      lat: destination.lat,
      lng: destination.lng,
      distance: 3.45,
      nonce: Date.now(),
    });
    const globeEl = document.getElementById('globe');
    if (globeEl) {
      globeEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const handleZoomToContinent = useCallback((continentId: ContinentId) => {
    setActiveContinent(continentId);
    const preset = CONTINENT_PRESETS.find((c) => c.id === continentId);
    if (preset) {
      setFocusRequest({
        lat: preset.lat,
        lng: preset.lng,
        distance: preset.distance,
        nonce: Date.now(),
      });
    }
    const globeEl = document.getElementById('globe');
    if (globeEl) {
      globeEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const handleScrollToCarousel = useCallback(() => {
    const el = document.getElementById('featured');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const handlePlanTrip = useCallback(() => {
    if (selectedDestination) return;
    setSelectedDestination(DESTINATIONS[0]);
  }, [selectedDestination]);

  return (
    <div className="min-h-screen bg-[#050A14] text-[#F4F1EA]">
      <Navbar
        savedCount={wishlistIds.length + bookings.length}
        onOpenTrips={() => setTripsDrawerOpen(true)}
        onPlanTrip={handlePlanTrip}
      />

      <main>
        <GlobeExplorer
          destinations={DESTINATIONS}
          activeDestinationId={selectedDestination?.id ?? null}
          activeContinent={activeContinent}
          currency={currency}
          focusRequest={focusRequest}
          onSelectContinent={setActiveContinent}
          onSelectDestination={handleSelectDestination}
          onScrollToCarousel={handleScrollToCarousel}
        />

        <DestinationCarousel
          destinations={DESTINATIONS}
          wishlistIds={wishlistIds}
          currency={currency}
          onSelectDestination={handleSelectDestination}
          onLocateOnGlobe={handleLocateOnGlobe}
          onToggleWishlist={handleToggleWishlist}
        />

        <ContinentAtlasStrip
          destinations={DESTINATIONS}
          currency={currency}
          onZoomToContinent={handleZoomToContinent}
          onSelectDestination={handleSelectDestination}
        />
      </main>

      <Footer
        currency={currency}
        onChangeCurrency={setCurrency}
        onOpenTrips={() => setTripsDrawerOpen(true)}
      />

      <TourPackageDrawer
        destination={selectedDestination}
        currency={currency}
        isSaved={selectedDestination ? wishlistIds.includes(selectedDestination.id) : false}
        onClose={() => setSelectedDestination(null)}
        onToggleWishlist={handleToggleWishlist}
        onLocateOnGlobe={handleLocateOnGlobe}
        onConfirmBooking={handleConfirmBooking}
      />

      <TripsDrawer
        open={tripsDrawerOpen}
        destinations={DESTINATIONS}
        wishlistIds={wishlistIds}
        bookings={bookings}
        currency={currency}
        onChangeCurrency={setCurrency}
        onClose={() => setTripsDrawerOpen(false)}
        onOpenDestination={handleSelectDestination}
        onLocateOnGlobe={handleLocateOnGlobe}
        onRemoveWishlist={handleToggleWishlist}
        onRemoveBooking={handleRemoveBooking}
      />
    </div>
  );
}
