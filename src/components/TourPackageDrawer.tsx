import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  Globe2,
  Heart,
  Minus,
  Plus,
  X,
} from 'lucide-react';
import { BOOKING_ADDONS } from '../data/destinations';
import type {
  AccommodationTier,
  BookingRecord,
  CurrencyCode,
  Destination,
} from '../types/travel';
import { formatCoordinates, formatPrice } from '../utils/geo';
import DestinationCover from './DestinationCover';

interface TourPackageDrawerProps {
  destination: Destination | null;
  currency: CurrencyCode;
  isSaved: boolean;
  onClose: () => void;
  onToggleWishlist: (destinationId: string) => void;
  onLocateOnGlobe: (destination: Destination) => void;
  onConfirmBooking: (booking: BookingRecord) => void;
}

const ACCOMMODATION_OPTIONS: Array<{
  id: AccommodationTier;
  label: string;
  detail: string;
  multiplier: number;
}> = [
  { id: 'boutique', label: 'Boutique', detail: 'Curated design hotels', multiplier: 1.0 },
  { id: 'signature', label: 'Signature', detail: 'Suite upgrades & lounge access', multiplier: 1.28 },
  { id: 'villa', label: 'Private Villa', detail: 'Dedicated host & residence', multiplier: 1.65 },
];

export default function TourPackageDrawer({
  destination,
  currency,
  isSaved,
  onClose,
  onToggleWishlist,
  onLocateOnGlobe,
  onConfirmBooking,
}: TourPackageDrawerProps) {
  const [selectedPackageId, setSelectedPackageId] = useState<string>('');
  const [expandedDay, setExpandedDay] = useState<number>(1);
  const [step, setStep] = useState<'packages' | 'booking' | 'confirmed'>('packages');

  // Booking form state
  const [departureDate, setDepartureDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 45);
    return d.toISOString().split('T')[0];
  });
  const [travelers, setTravelers] = useState(2);
  const [accommodation, setAccommodation] = useState<AccommodationTier>('boutique');
  const [addonIds, setAddonIds] = useState<string[]>([]);
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [formError, setFormError] = useState('');
  const [lastBooking, setLastBooking] = useState<BookingRecord | null>(null);

  // Reset drawer state when switching destinations
  useEffect(() => {
    if (!destination) return;
    setSelectedPackageId(destination.packages[0]?.id ?? '');
    setExpandedDay(1);
    setStep('packages');
    setAddonIds([]);
    setAccommodation('boutique');
    setFormError('');
    setLastBooking(null);
  }, [destination]);

  // Escape key closes drawer
  useEffect(() => {
    if (!destination) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [destination, onClose]);

  const activePackage = useMemo(() => {
    if (!destination) return null;
    return (
      destination.packages.find((pkg) => pkg.id === selectedPackageId) ??
      destination.packages[0] ??
      null
    );
  }, [destination, selectedPackageId]);

  const pricing = useMemo(() => {
    if (!activePackage) return { base: 0, tierDelta: 0, addonsTotal: 0, total: 0 };
    const option =
      ACCOMMODATION_OPTIONS.find((opt) => opt.id === accommodation) ?? ACCOMMODATION_OPTIONS[0];
    const base = activePackage.priceUsd * travelers;
    const tierTotal = Math.round(base * option.multiplier);
    const tierDelta = tierTotal - base;
    const addonsTotal = addonIds.reduce((sum, id) => {
      const addon = BOOKING_ADDONS.find((a) => a.id === id);
      return sum + (addon ? addon.priceUsd : 0);
    }, 0);
    return {
      base,
      tierDelta,
      addonsTotal,
      total: tierTotal + addonsTotal,
    };
  }, [activePackage, travelers, accommodation, addonIds]);

  if (!destination || !activePackage) return null;

  const toggleAddon = (id: string) => {
    setAddonIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmitBooking = (event: React.FormEvent) => {
    event.preventDefault();
    if (!guestName.trim()) {
      setFormError('Please enter your full name to reserve.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail.trim())) {
      setFormError('Please enter a valid email address for your itinerary.');
      return;
    }
    setFormError('');

    const reference = `MV-${destination.airportCode}-${Math.floor(100000 + Math.random() * 900000)}`;
    const record: BookingRecord = {
      reference,
      destinationId: destination.id,
      destinationName: destination.name,
      country: destination.country,
      packageId: activePackage.id,
      packageName: activePackage.name,
      departureDate,
      travelers,
      accommodation,
      addonIds,
      totalUsd: pricing.total,
      guestName: guestName.trim(),
      guestEmail: guestEmail.trim(),
      createdAt: new Date().toISOString(),
    };

    onConfirmBooking(record);
    setLastBooking(record);
    setStep('confirmed');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#02060E]/75"
      role="dialog"
      aria-modal="true"
      aria-label={`${destination.name} tour packages`}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-xl h-full bg-[#08101E] border-l border-white/15 flex flex-col shadow-2xl overflow-hidden"
      >
        {/* Top Hero Image Header */}
        <div className="relative h-56 shrink-0 overflow-hidden">
          <DestinationCover destination={destination} />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#08101E] via-[#08101E]/45 to-black/25"
          />

          <div className="absolute top-4 right-4 flex items-center gap-2 z-10">
            <button
              type="button"
              onClick={() => onToggleWishlist(destination.id)}
              aria-label={isSaved ? 'Remove from saved trips' : 'Save destination'}
              className="p-2.5 bg-[#07101E]/90 border border-white/15 hover:border-[#D4A55A] text-[#F4F1EA] transition-colors cursor-pointer"
            >
              <Heart className={`w-4 h-4 ${isSaved ? 'fill-[#D4A55A] text-[#D4A55A]' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close tour packages panel"
              className="p-2.5 bg-[#07101E]/90 border border-white/15 hover:border-[#D4A55A] text-[#F4F1EA] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="absolute bottom-5 inset-x-6 z-10">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#D4A55A] font-medium mb-1">
              <span>{destination.continentLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{destination.style}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {formatCoordinates(destination.lat, destination.lng)}
              </span>
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#F4F1EA] leading-tight">
              {destination.name}, {destination.country}
            </h2>
          </div>
        </div>

        {/* Scrollable Content Body */}
        <div className="drawer-scroll flex-1 overflow-y-auto px-6 py-6 space-y-7">
          {step === 'packages' && (
            <>
              <div>
                <p className="text-sm text-[#CBD5E1] leading-relaxed mb-4">
                  {destination.description}
                </p>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#94A3B8] border-y border-white/10 py-3">
                  <span>
                    Best Season:{' '}
                    <span className="text-[#F4F1EA] font-medium">{destination.bestSeason}</span>
                  </span>
                  <span>
                    Typical Climate:{' '}
                    <span className="text-[#F4F1EA] font-medium tabular-nums">
                      {destination.avgTemp}
                    </span>
                  </span>
                  <span>
                    Gateway:{' '}
                    <span className="text-[#F4F1EA] font-mono">{destination.airportCode}</span>
                  </span>
                </div>
              </div>

              {/* Package Switcher */}
              <div>
                <h3 className="text-xs font-medium text-[#D4A55A] mb-3">
                  Select a Tour Package ({destination.packages.length})
                </h3>
                <div className="space-y-3">
                  {destination.packages.map((pkg) => {
                    const selected = pkg.id === activePackage.id;
                    return (
                      <button
                        key={pkg.id}
                        type="button"
                        onClick={() => {
                          setSelectedPackageId(pkg.id);
                          setExpandedDay(1);
                        }}
                        className={`w-full text-left p-4 border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#0E192D] border-[#D4A55A]'
                            : 'bg-[#0A1324] border-white/10 hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-4 mb-1">
                          <div>
                            <div className="text-xs text-[#94A3B8] mb-0.5">
                              {pkg.tierLabel} · {pkg.days} Days / {pkg.nights} Nights ·{' '}
                              {pkg.groupSize}
                            </div>
                            <div className="font-display text-2xl font-semibold text-[#F4F1EA]">
                              {pkg.name}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="block text-[11px] text-[#94A3B8]">Per guest</span>
                            <span className="font-mono text-base font-medium text-[#D4A55A] tabular-nums">
                              {formatPrice(pkg.priceUsd, currency)}
                            </span>
                          </div>
                        </div>
                        <p className="text-xs text-[#B6C2D4] leading-relaxed">{pkg.summary}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Package Inclusions */}
              <div>
                <h3 className="text-xs font-medium text-[#D4A55A] mb-3">What Is Included</h3>
                <ul className="space-y-2">
                  {activePackage.inclusions.map((inc) => (
                    <li key={inc} className="flex items-start gap-2.5 text-sm text-[#CBD5E1]">
                      <Check className="w-4 h-4 text-[#D4A55A] shrink-0 mt-0.5" />
                      <span>{inc}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Day-by-Day Expandable Itinerary */}
              <div>
                <h3 className="text-xs font-medium text-[#D4A55A] mb-3">Itinerary Preview</h3>
                <div className="divide-y divide-white/10 border-y border-white/10">
                  {activePackage.itinerary.map((dayItem) => {
                    const isOpen = expandedDay === dayItem.day;
                    return (
                      <div key={dayItem.day}>
                        <button
                          type="button"
                          onClick={() => setExpandedDay(isOpen ? 0 : dayItem.day)}
                          className="w-full py-3.5 flex items-center justify-between gap-4 text-left cursor-pointer"
                        >
                          <div className="flex items-baseline gap-3">
                            <span className="font-mono text-xs text-[#D4A55A] tabular-nums">
                              Day {String(dayItem.day).padStart(2, '0')}
                            </span>
                            <span className="text-sm font-medium text-[#F4F1EA]">
                              {dayItem.title}
                            </span>
                          </div>
                          <ChevronDown
                            className={`w-4 h-4 text-[#94A3B8] shrink-0 transition-transform ${
                              isOpen ? 'rotate-180 text-[#D4A55A]' : ''
                            }`}
                          />
                        </button>
                        {isOpen && (
                          <p className="pb-4 pl-14 pr-2 text-xs text-[#B6C2D4] leading-relaxed">
                            {dayItem.description}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Destination Highlights */}
              <div>
                <h3 className="text-xs font-medium text-[#D4A55A] mb-3">Signature Highlights</h3>
                <ul className="space-y-1.5 text-sm text-[#B6C2D4]">
                  {destination.highlights.map((item) => (
                    <li key={item}>— {item}</li>
                  ))}
                </ul>
              </div>
            </>
          )}

          {step === 'booking' && (
            <form id="booking-form" onSubmit={handleSubmitBooking} className="space-y-6">
              <div>
                <button
                  type="button"
                  onClick={() => setStep('packages')}
                  className="text-xs text-[#D4A55A] hover:text-[#E8C587] mb-2 cursor-pointer"
                >
                  ← Back to package details
                </button>
                <h3 className="font-display text-3xl font-semibold text-[#F4F1EA]">
                  Configure your reservation
                </h3>
                <p className="text-xs text-[#94A3B8] mt-1">
                  {activePackage.name} · {activePackage.days} Days / {activePackage.nights} Nights
                </p>
              </div>

              {/* Date & Guests */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block">
                  <span className="block text-xs text-[#CBD5E1] mb-1.5">Preferred Departure</span>
                  <input
                    type="date"
                    value={departureDate}
                    onChange={(e) => setDepartureDate(e.target.value)}
                    required
                    className="w-full px-3.5 py-2.5 text-sm bg-[#0D182B] border border-white/15 text-[#F4F1EA] focus:outline-none focus:border-[#D4A55A] font-mono tabular-nums"
                  />
                </label>

                <div>
                  <span className="block text-xs text-[#CBD5E1] mb-1.5">Travelers</span>
                  <div className="flex items-center justify-between px-3 py-1.5 bg-[#0D182B] border border-white/15">
                    <button
                      type="button"
                      onClick={() => setTravelers((n) => Math.max(1, n - 1))}
                      aria-label="Decrease travelers"
                      className="p-1.5 text-[#CBD5E1] hover:text-[#F4F1EA] cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="font-mono text-sm text-[#F4F1EA] tabular-nums">
                      {travelers} {travelers === 1 ? 'Guest' : 'Guests'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setTravelers((n) => Math.min(8, n + 1))}
                      aria-label="Increase travelers"
                      className="p-1.5 text-[#CBD5E1] hover:text-[#F4F1EA] cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Accommodation Tier */}
              <div>
                <span className="block text-xs text-[#CBD5E1] mb-2">Accommodation Tier</span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {ACCOMMODATION_OPTIONS.map((opt) => {
                    const active = accommodation === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setAccommodation(opt.id)}
                        className={`p-3 border text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#0F1C33] border-[#D4A55A]'
                            : 'bg-[#0B1424] border-white/10 hover:border-white/25'
                        }`}
                      >
                        <div className="text-sm font-medium text-[#F4F1EA]">{opt.label}</div>
                        <div className="text-[11px] text-[#94A3B8] mt-0.5">{opt.detail}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional Add-ons */}
              <div>
                <span className="block text-xs text-[#CBD5E1] mb-2">Optional Experiences</span>
                <div className="space-y-2">
                  {BOOKING_ADDONS.map((addon) => {
                    const checked = addonIds.includes(addon.id);
                    return (
                      <button
                        key={addon.id}
                        type="button"
                        onClick={() => toggleAddon(addon.id)}
                        className={`w-full flex items-center justify-between gap-4 p-3 border text-left transition-colors cursor-pointer ${
                          checked
                            ? 'bg-[#0F1C33] border-[#D4A55A]'
                            : 'bg-[#0B1424] border-white/10 hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <span
                            className={`mt-0.5 w-4 h-4 flex items-center justify-center border shrink-0 ${
                              checked
                                ? 'bg-[#D4A55A] border-[#D4A55A] text-[#050A14]'
                                : 'border-white/30'
                            }`}
                          >
                            {checked && <Check className="w-3 h-3" />}
                          </span>
                          <div>
                            <div className="text-sm text-[#F4F1EA] font-medium">{addon.label}</div>
                            <div className="text-[11px] text-[#94A3B8]">{addon.detail}</div>
                          </div>
                        </div>
                        <span className="font-mono text-xs text-[#D4A55A] tabular-nums shrink-0">
                          +{formatPrice(addon.priceUsd, currency)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Guest Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-white/10">
                <label className="block">
                  <span className="block text-xs text-[#CBD5E1] mb-1.5">Primary Guest Name</span>
                  <input
                    type="text"
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Elena Rostova"
                    required
                    className="w-full px-3.5 py-2.5 text-sm bg-[#0D182B] border border-white/15 text-[#F4F1EA] placeholder:text-[#64748B] focus:outline-none focus:border-[#D4A55A]"
                  />
                </label>
                <label className="block">
                  <span className="block text-xs text-[#CBD5E1] mb-1.5">Email Address</span>
                  <input
                    type="email"
                    value={guestEmail}
                    onChange={(e) => setGuestEmail(e.target.value)}
                    placeholder="elena@example.com"
                    required
                    className="w-full px-3.5 py-2.5 text-sm bg-[#0D182B] border border-white/15 text-[#F4F1EA] placeholder:text-[#64748B] focus:outline-none focus:border-[#D4A55A]"
                  />
                </label>
              </div>

              {formError && <p className="text-xs text-[#F87171]">{formError}</p>}

              {/* Live Price Summary */}
              <div className="p-4 bg-[#0B1526] border border-white/10 space-y-2 text-xs">
                <div className="flex justify-between text-[#CBD5E1]">
                  <span>
                    Base Package ({travelers} × {formatPrice(activePackage.priceUsd, currency)})
                  </span>
                  <span className="font-mono tabular-nums">{formatPrice(pricing.base, currency)}</span>
                </div>
                {pricing.tierDelta > 0 && (
                  <div className="flex justify-between text-[#CBD5E1]">
                    <span>Accommodation Upgrade</span>
                    <span className="font-mono tabular-nums">
                      +{formatPrice(pricing.tierDelta, currency)}
                    </span>
                  </div>
                )}
                {pricing.addonsTotal > 0 && (
                  <div className="flex justify-between text-[#CBD5E1]">
                    <span>Selected Experiences</span>
                    <span className="font-mono tabular-nums">
                      +{formatPrice(pricing.addonsTotal, currency)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between pt-2 border-t border-white/10 text-sm font-semibold text-[#F4F1EA]">
                  <span>Estimated Total</span>
                  <span className="font-mono text-[#D4A55A] tabular-nums">
                    {formatPrice(pricing.total, currency)}
                  </span>
                </div>
              </div>
            </form>
          )}

          {step === 'confirmed' && lastBooking && (
            <div className="py-6 space-y-6">
              <div className="w-12 h-12 bg-[#D4A55A]/20 border border-[#D4A55A] flex items-center justify-center text-[#D4A55A]">
                <Check className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-mono text-[#D4A55A] mb-1">
                  Reference {lastBooking.reference}
                </p>
                <h3 className="font-display text-3xl font-semibold text-[#F4F1EA] mb-2">
                  Itinerary request confirmed
                </h3>
                <p className="text-sm text-[#B6C2D4] leading-relaxed">
                  We have saved your {lastBooking.packageName} reservation for{' '}
                  <span className="text-[#F4F1EA] font-medium">{lastBooking.guestName}</span> to
                  your trips library.
                </p>
              </div>

              <div className="p-4 bg-[#0B1526] border border-white/10 space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#94A3B8]">Destination</span>
                  <span className="text-[#F4F1EA]">
                    {lastBooking.destinationName}, {lastBooking.country}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#94A3B8]">Departure</span>
                  <span className="font-mono text-[#F4F1EA] tabular-nums">
                    {lastBooking.departureDate}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#94A3B8]">Guests</span>
                  <span className="font-mono text-[#F4F1EA] tabular-nums">
                    {lastBooking.travelers}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-white/10 font-semibold">
                  <span className="text-[#CBD5E1]">Estimated Total</span>
                  <span className="font-mono text-[#D4A55A] tabular-nums">
                    {formatPrice(lastBooking.totalUsd, currency)}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Bottom Drawer Actions */}
        <div className="shrink-0 px-6 py-4 bg-[#060C18] border-t border-white/10 flex items-center justify-between gap-4">
          {step === 'packages' && (
            <>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onLocateOnGlobe(destination);
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-medium text-[#CBD5E1] border border-white/15 hover:border-[#D4A55A] hover:text-[#F4F1EA] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Globe2 className="w-4 h-4 text-[#D4A55A]" />
                <span>Focus Globe</span>
              </button>
              <button
                type="button"
                onClick={() => setStep('booking')}
                className="px-6 py-2.5 text-sm font-semibold text-[#050A14] bg-[#D4A55A] hover:bg-[#E2B976] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Customize & Reserve
              </button>
            </>
          )}

          {step === 'booking' && (
            <>
              <div>
                <span className="block text-[11px] text-[#94A3B8]">Total Estimate</span>
                <span className="font-mono text-base font-medium text-[#F4F1EA] tabular-nums">
                  {formatPrice(pricing.total, currency)}
                </span>
              </div>
              <button
                type="submit"
                form="booking-form"
                className="px-6 py-2.5 text-sm font-semibold text-[#050A14] bg-[#D4A55A] hover:bg-[#E2B976] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Confirm Reservation
              </button>
            </>
          )}

          {step === 'confirmed' && (
            <button
              type="button"
              onClick={onClose}
              className="w-full px-6 py-2.5 text-sm font-semibold text-[#050A14] bg-[#D4A55A] hover:bg-[#E2B976] transition-colors cursor-pointer"
            >
              Return to Atlas
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
