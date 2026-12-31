import { useEffect, useState } from 'react';

interface NavbarProps {
  savedCount: number;
  onOpenTrips: () => void;
  onPlanTrip: () => void;
}

/**
 * Strict 3-zone top navigation bar:
 * [Single-element Brand Wordmark] — [4 single-line links] — [1 primary CTA]
 */
export default function Navbar({ savedCount, onOpenTrips, onPlanTrip }: NavbarProps) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={`fixed top-0 inset-x-0 z-40 flex items-center justify-between gap-8 px-6 sm:px-10 lg:px-14 py-4 transition-colors duration-200 ${
        scrolled
          ? 'bg-[#050A14]/95 border-b border-white/10'
          : 'bg-gradient-to-b from-[#050A14]/85 to-transparent border-b border-transparent'
      }`}
    >
      {/* Zone 1: Brand Wordmark */}
      <a
        href="#globe"
        className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-[#F4F1EA] whitespace-nowrap shrink-0"
      >
        Meridian Voyages
      </a>

      {/* Zone 2: Clean single-line navigation links */}
      <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#CBD5E1]">
        <a
          href="#globe"
          className="hover:text-[#F4F1EA] transition-colors whitespace-nowrap shrink-0"
        >
          Globe Explorer
        </a>
        <a
          href="#featured"
          className="hover:text-[#F4F1EA] transition-colors whitespace-nowrap shrink-0"
        >
          Featured Tours
        </a>
        <a
          href="#continents"
          className="hover:text-[#F4F1EA] transition-colors whitespace-nowrap shrink-0"
        >
          Continents
        </a>
        <button
          type="button"
          onClick={onOpenTrips}
          className="hover:text-[#F4F1EA] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {savedCount > 0 ? `My Trips (${savedCount})` : 'My Trips'}
        </button>
      </nav>

      {/* Zone 3: Single Primary Action */}
      <button
        type="button"
        onClick={onPlanTrip}
        className="px-4 py-2 text-xs sm:text-sm font-semibold text-[#050A14] bg-[#D4A55A] hover:bg-[#E2B976] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        Plan Trip
      </button>
    </header>
  );
}
