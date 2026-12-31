import { useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Globe2, Heart } from 'lucide-react';
import type { CurrencyCode, Destination } from '../types/travel';
import { formatPrice } from '../utils/geo';
import DestinationCover from './DestinationCover';

interface DestinationCarouselProps {
  destinations: Destination[];
  wishlistIds: string[];
  currency: CurrencyCode;
  onSelectDestination: (destination: Destination) => void;
  onLocateOnGlobe: (destination: Destination) => void;
  onToggleWishlist: (destinationId: string) => void;
}

const STYLE_FILTERS = ['All', 'Cultural', 'Coastal', 'Alpine', 'Island', 'Desert'] as const;

export default function DestinationCarousel({
  destinations,
  wishlistIds,
  currency,
  onSelectDestination,
  onLocateOnGlobe,
  onToggleWishlist,
}: DestinationCarouselProps) {
  const featured = useMemo(
    () => destinations.filter((d) => d.featuredInCarousel),
    [destinations]
  );

  const [styleFilter, setStyleFilter] = useState<(typeof STYLE_FILTERS)[number]>('All');
  const [activeIndex, setActiveIndex] = useState(0);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, glareX: 50, glareY: 50, hovering: false });
  const dragStartXRef = useRef<number | null>(null);

  const items = useMemo(() => {
    if (styleFilter === 'All') return featured;
    return featured.filter((d) => d.style === styleFilter);
  }, [featured, styleFilter]);

  const safeIndex = items.length ? ((activeIndex % items.length) + items.length) % items.length : 0;
  const activeDest = items[safeIndex];

  const handleFilterChange = (next: (typeof STYLE_FILTERS)[number]) => {
    setStyleFilter(next);
    setActiveIndex(0);
    setTilt({ rx: 0, ry: 0, glareX: 50, glareY: 50, hovering: false });
  };

  const goPrev = () => {
    if (items.length <= 1) return;
    setActiveIndex((prev) => (prev - 1 + items.length) % items.length);
    setTilt({ rx: 0, ry: 0, glareX: 50, glareY: 50, hovering: false });
  };

  const goNext = () => {
    if (items.length <= 1) return;
    setActiveIndex((prev) => (prev + 1) % items.length);
    setTilt({ rx: 0, ry: 0, glareX: 50, glareY: 50, hovering: false });
  };

  const handlePointerMoveCard = (event: React.PointerEvent<HTMLDivElement>) => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width;
    const py = (event.clientY - rect.top) / rect.height;
    const ry = (px - 0.5) * 18; // max ±9 deg
    const rx = (0.5 - py) * 14; // max ±7 deg
    setTilt({
      rx,
      ry,
      glareX: px * 100,
      glareY: py * 100,
      hovering: true,
    });
  };

  const handlePointerLeaveCard = () => {
    setTilt({ rx: 0, ry: 0, glareX: 50, glareY: 50, hovering: false });
  };

  const handleStagePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    dragStartXRef.current = event.clientX;
  };

  const handleStagePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartXRef.current === null) return;
    const dx = event.clientX - dragStartXRef.current;
    dragStartXRef.current = null;
    if (Math.abs(dx) > 55) {
      if (dx > 0) goPrev();
      else goNext();
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goPrev();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      goNext();
    }
  };

  /**
   * Computes shortest signed circular offset from the active card
   * so the 3D carousel wraps symmetrically around both flanks.
   */
  const getCircularOffset = (index: number): number => {
    const n = items.length;
    if (n <= 1) return 0;
    let diff = index - safeIndex;
    if (diff > n / 2) diff -= n;
    if (diff < -n / 2) diff += n;
    return diff;
  };

  return (
    <section
      id="featured"
      className="relative py-24 sm:py-28 bg-gradient-to-b from-[#050A14] via-[#081020] to-[#050A14] overflow-hidden"
    >
      <div className="max-w-7xl mx-auto px-6 sm:px-10">
        {/* Section Heading & Filter Tabs */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8 mb-14">
          <div className="max-w-xl">
            <p className="text-xs font-medium text-[#D4A55A] tracking-wide mb-3">
              Curated Journeys · Interactive Perspective Slider
            </p>
            <h2 className="font-display text-4xl sm:text-5xl font-semibold text-[#F4F1EA] leading-[1.08] mb-3">
              Featured destinations crafted in depth.
            </h2>
            <p className="text-sm sm:text-[15px] text-[#94A3B8] leading-relaxed">
              Tilt the center card to inspect light and texture, drag or use arrow keys to cycle routes, or jump straight back to any pin on the 3D globe.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Filter featured destinations by travel style"
            className="flex flex-wrap items-center gap-1 p-1 bg-[#0B1526] border border-white/10"
          >
            {STYLE_FILTERS.map((style) => {
              const active = styleFilter === style;
              return (
                <button
                  key={style}
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleFilterChange(style)}
                  className={`px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#D4A55A] text-[#050A14]'
                      : 'text-[#CBD5E1] hover:text-[#F4F1EA] hover:bg-white/5'
                  }`}
                >
                  {style}
                </button>
              );
            })}
          </div>
        </div>

        {/* 3D Perspective Carousel Stage */}
        <div
          tabIndex={0}
          onKeyDown={handleKeyDown}
          onPointerDown={handleStagePointerDown}
          onPointerUp={handleStagePointerUp}
          aria-label="Featured destinations 3D perspective carousel"
          className="perspective-stage relative h-[490px] sm:h-[540px] flex items-center justify-center select-none outline-none focus-visible:ring-1 focus-visible:ring-[#D4A55A]/60"
        >
          {items.map((dest, idx) => {
            const offset = getCircularOffset(idx);
            const absOffset = Math.abs(offset);
            const isCenter = offset === 0;
            const isVisible = absOffset <= 2;

            // 3D spatial choreography along X, Z depth, and Y rotation
            const translateX = offset * 285;
            const translateZ = isCenter ? 70 : absOffset === 1 ? -115 : -250;
            const rotateY = isCenter ? tilt.ry : offset * -26;
            const rotateX = isCenter ? tilt.rx : 0;
            const scale = isCenter ? (tilt.hovering ? 1.03 : 1.0) : absOffset === 1 ? 0.86 : 0.72;
            const opacity = !isVisible ? 0 : isCenter ? 1 : absOffset === 1 ? 0.68 : 0.34;
            const zIndex = isCenter ? 30 : 20 - absOffset * 5;

            const isSaved = wishlistIds.includes(dest.id);

            return (
              <div
                key={dest.id}
                onClick={() => {
                  if (isCenter) {
                    onSelectDestination(dest);
                  } else {
                    setActiveIndex(idx);
                    setTilt({ rx: 0, ry: 0, glareX: 50, glareY: 50, hovering: false });
                  }
                }}
                onPointerMove={isCenter ? handlePointerMoveCard : undefined}
                onPointerLeave={isCenter ? handlePointerLeaveCard : undefined}
                style={{
                  transform: `translate3d(${translateX}px, 0, ${translateZ}px) rotateY(${rotateY}deg) rotateX(${rotateX}deg) scale(${scale})`,
                  opacity,
                  zIndex,
                  transition:
                    isCenter && tilt.hovering
                      ? 'transform 90ms linear, opacity 420ms ease'
                      : 'transform 560ms cubic-bezier(0.16, 1, 0.3, 1), opacity 460ms ease',
                  pointerEvents: isVisible ? 'auto' : 'none',
                }}
                className="reduce-motion-none preserve-3d absolute w-[290px] sm:w-[340px] h-[430px] sm:h-[470px] cursor-pointer group"
              >
                {/* Card Body */}
                <div
                  className={`relative w-full h-full overflow-hidden border transition-colors duration-300 shadow-[0_32px_70px_-18px_rgba(0,0,0,0.85)] ${
                    isCenter ? 'border-[#D4A55A]/55' : 'border-white/15'
                  }`}
                >
                  <DestinationCover
                    destination={dest}
                    className={`transition-transform duration-500 ${
                      isCenter ? 'group-hover:scale-105' : ''
                    }`}
                  />

                  {/* Subtle dark contrast scrim ensuring WCAG AA readability */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#050A14]/95 via-[#050A14]/35 to-black/15"
                  />

                  {/* Pointer-driven specular light sheen on active card */}
                  {isCenter && (
                    <div
                      aria-hidden="true"
                      style={{
                        background: `radial-gradient(circle at ${tilt.glareX}% ${tilt.glareY}%, rgba(255,245,220,0.22), transparent 58%)`,
                        opacity: tilt.hovering ? 1 : 0,
                      }}
                      className="pointer-events-none absolute inset-0 transition-opacity duration-200"
                    />
                  )}

                  {/* Top Wishlist Button */}
                  {isCenter && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleWishlist(dest.id);
                      }}
                      aria-label={isSaved ? `Remove ${dest.name} from saved trips` : `Save ${dest.name}`}
                      className="absolute top-4 right-4 z-20 p-2.5 bg-[#07101E]/85 border border-white/15 hover:border-[#D4A55A] text-[#F4F1EA] transition-colors cursor-pointer"
                    >
                      <Heart
                        className={`w-4 h-4 ${isSaved ? 'fill-[#D4A55A] text-[#D4A55A]' : ''}`}
                      />
                    </button>
                  )}

                  {/* Lifted Foreground Typography Layer (parallax translateZ depth) */}
                  <div
                    style={{
                      transform: isCenter ? 'translateZ(26px)' : 'translateZ(0px)',
                    }}
                    className="absolute inset-x-0 bottom-0 p-6 flex flex-col justify-end"
                  >
                    <div className="flex items-center gap-2 text-xs text-[#D4A55A] font-medium mb-1.5">
                      <span>{dest.continentLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>{dest.style}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{dest.durationRange}</span>
                    </div>

                    <h3 className="font-display text-3xl sm:text-[2.15rem] font-semibold text-[#F4F1EA] leading-tight">
                      {dest.name}
                    </h3>
                    <p className="text-xs text-[#CBD5E1] mb-3">{dest.country}</p>

                    <p className="text-sm text-[#CBD5E1] leading-snug line-clamp-2 mb-4">
                      {dest.tagline}
                    </p>

                    <div className="flex items-center justify-between pt-3 border-t border-white/15">
                      <div>
                        <span className="block text-[11px] text-[#94A3B8]">From</span>
                        <span className="font-mono text-sm font-medium text-[#F4F1EA] tabular-nums">
                          {formatPrice(dest.startingPriceUsd, currency)}
                        </span>
                      </div>
                      <span className="text-xs font-medium text-[#D4A55A]">
                        {dest.packages.length} {dest.packages.length === 1 ? 'package' : 'packages'} →
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Active Card Controls & Dual Actions Row */}
        {activeDest && (
          <div className="mt-8 flex flex-col md:flex-row items-center justify-between gap-6 pt-6 border-t border-white/10">
            {/* Step Controls & Counter */}
            <div className="flex items-center gap-4">
              <button
                onClick={goPrev}
                disabled={items.length <= 1}
                aria-label="Previous destination"
                className="p-3 border border-white/15 text-[#F4F1EA] hover:border-[#D4A55A] hover:text-[#D4A55A] disabled:opacity-35 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <button
                onClick={goNext}
                disabled={items.length <= 1}
                aria-label="Next destination"
                className="p-3 border border-white/15 text-[#F4F1EA] hover:border-[#D4A55A] hover:text-[#D4A55A] disabled:opacity-35 transition-colors cursor-pointer"
              >
                <ArrowRight className="w-4 h-4" />
              </button>
              <div className="pl-2 font-mono text-xs text-[#94A3B8] tabular-nums">
                <span className="text-[#F4F1EA]">{String(safeIndex + 1).padStart(2, '0')}</span>
                {' / '}
                {String(items.length).padStart(2, '0')}
              </div>
            </div>

            {/* Progress Rail */}
            <div className="flex items-center gap-2">
              {items.map((dest, idx) => (
                <button
                  key={dest.id}
                  onClick={() => {
                    setActiveIndex(idx);
                    setTilt({ rx: 0, ry: 0, glareX: 50, glareY: 50, hovering: false });
                  }}
                  aria-label={`Jump to ${dest.name}`}
                  className={`h-1.5 transition-all duration-300 cursor-pointer ${
                    idx === safeIndex ? 'w-10 bg-[#D4A55A]' : 'w-4 bg-white/20 hover:bg-white/40'
                  }`}
                />
              ))}
            </div>

            {/* Primary Actions for Active Slide */}
            <div className="flex items-center gap-3">
              <button
                onClick={() => onLocateOnGlobe(activeDest)}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#F4F1EA] border border-white/20 hover:border-[#D4A55A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Globe2 className="w-4 h-4 text-[#D4A55A]" />
                <span>Locate on Globe</span>
              </button>
              <button
                onClick={() => onSelectDestination(activeDest)}
                className="px-5 py-2.5 text-sm font-semibold text-[#050A14] bg-[#D4A55A] hover:bg-[#E2B976] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                View Tour Packages
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
