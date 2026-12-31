import { useEffect } from 'react';
import { Globe2, Trash2, X } from 'lucide-react';
import type { BookingRecord, CurrencyCode, Destination } from '../types/travel';
import { formatPrice } from '../utils/geo';

interface TripsDrawerProps {
  open: boolean;
  destinations: Destination[];
  wishlistIds: string[];
  bookings: BookingRecord[];
  currency: CurrencyCode;
  onChangeCurrency: (currency: CurrencyCode) => void;
  onClose: () => void;
  onOpenDestination: (destination: Destination) => void;
  onLocateOnGlobe: (destination: Destination) => void;
  onRemoveWishlist: (destinationId: string) => void;
  onRemoveBooking: (reference: string) => void;
}

const CURRENCIES: CurrencyCode[] = ['USD', 'EUR', 'GBP'];

export default function TripsDrawer({
  open,
  destinations,
  wishlistIds,
  bookings,
  currency,
  onChangeCurrency,
  onClose,
  onOpenDestination,
  onLocateOnGlobe,
  onRemoveWishlist,
  onRemoveBooking,
}: TripsDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const savedDestinations = destinations.filter((d) => wishlistIds.includes(d.id));

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#02060E]/75"
      role="dialog"
      aria-modal="true"
      aria-label="Saved trips and reservations"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md h-full bg-[#08101E] border-l border-white/15 flex flex-col shadow-2xl"
      >
        <div className="px-6 py-5 border-b border-white/10 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#F4F1EA]">My Trips</h2>
            <p className="text-xs text-[#94A3B8]">
              {savedDestinations.length} saved · {bookings.length} reservations
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close my trips"
            className="p-2 text-[#CBD5E1] hover:text-[#F4F1EA] border border-white/15 hover:border-[#D4A55A] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="drawer-scroll flex-1 overflow-y-auto px-6 py-6 space-y-8">
          {/* Currency Preference */}
          <div className="flex items-center justify-between pb-4 border-b border-white/10">
            <span className="text-xs text-[#CBD5E1]">Display Currency</span>
            <div className="flex items-center gap-1 p-0.5 bg-[#0C1628] border border-white/10">
              {CURRENCIES.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => onChangeCurrency(code)}
                  className={`px-2.5 py-1 text-xs font-mono transition-colors cursor-pointer ${
                    currency === code
                      ? 'bg-[#D4A55A] text-[#050A14]'
                      : 'text-[#94A3B8] hover:text-[#F4F1EA]'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>
          </div>

          {/* Reservations */}
          <div>
            <h3 className="text-xs font-medium text-[#D4A55A] mb-3">Confirmed Reservations</h3>
            {bookings.length === 0 ? (
              <p className="text-xs text-[#94A3B8] py-4 border border-dashed border-white/10 px-4">
                No tour reservations yet. Click any glowing marker on the globe or open a card from the slider to reserve a journey.
              </p>
            ) : (
              <div className="space-y-3">
                {bookings.map((booking) => (
                  <div
                    key={booking.reference}
                    className="p-4 bg-[#0B1526] border border-white/10 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-mono text-[11px] text-[#D4A55A]">
                          {booking.reference}
                        </div>
                        <div className="font-display text-xl text-[#F4F1EA]">
                          {booking.destinationName}
                        </div>
                        <div className="text-xs text-[#94A3B8]">{booking.packageName}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveBooking(booking.reference)}
                        aria-label={`Remove reservation ${booking.reference}`}
                        className="p-1.5 text-[#94A3B8] hover:text-[#F87171] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-white/10 text-xs font-mono tabular-nums text-[#CBD5E1]">
                      <span>
                        {booking.departureDate} · {booking.travelers} guest
                        {booking.travelers > 1 ? 's' : ''}
                      </span>
                      <span className="text-[#F4F1EA]">
                        {formatPrice(booking.totalUsd, currency)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Saved Wishlist */}
          <div>
            <h3 className="text-xs font-medium text-[#D4A55A] mb-3">Saved Destinations</h3>
            {savedDestinations.length === 0 ? (
              <p className="text-xs text-[#94A3B8] py-4 border border-dashed border-white/10 px-4">
                Tap the heart icon on any featured card or destination drawer to shortlist it here.
              </p>
            ) : (
              <div className="space-y-2.5">
                {savedDestinations.map((dest) => (
                  <div
                    key={dest.id}
                    className="p-3.5 bg-[#0B1526] border border-white/10 flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenDestination(dest);
                      }}
                      className="text-left flex-1 cursor-pointer"
                    >
                      <div className="font-display text-xl text-[#F4F1EA] leading-tight">
                        {dest.name}
                      </div>
                      <div className="text-xs text-[#94A3B8]">
                        {dest.country} · From {formatPrice(dest.startingPriceUsd, currency)}
                      </div>
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onLocateOnGlobe(dest);
                        }}
                        aria-label={`Locate ${dest.name} on globe`}
                        className="p-2 text-[#CBD5E1] hover:text-[#D4A55A] transition-colors cursor-pointer"
                      >
                        <Globe2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveWishlist(dest.id)}
                        aria-label={`Remove ${dest.name}`}
                        className="p-2 text-[#94A3B8] hover:text-[#F87171] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
