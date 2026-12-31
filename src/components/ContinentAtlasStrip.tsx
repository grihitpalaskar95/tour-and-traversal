import { ArrowUpRight } from 'lucide-react';
import { CONTINENT_PRESETS } from '../data/destinations';
import type { ContinentId, CurrencyCode, Destination } from '../types/travel';
import { formatPrice } from '../utils/geo';

interface ContinentAtlasStripProps {
  destinations: Destination[];
  currency: CurrencyCode;
  onZoomToContinent: (continentId: ContinentId) => void;
  onSelectDestination: (destination: Destination) => void;
}

export default function ContinentAtlasStrip({
  destinations,
  currency,
  onZoomToContinent,
  onSelectDestination,
}: ContinentAtlasStripProps) {
  const regionalPresets = CONTINENT_PRESETS.filter((c) => c.id !== 'world');

  return (
    <section id="continents" className="py-24 bg-[#070E1B] border-t border-white/10">
      <div className="max-w-7xl mx-auto px-6 sm:px-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-14">
          <div className="max-w-xl">
            <p className="text-xs font-medium text-[#D4A55A] tracking-wide mb-3">
              Regional Directory · Six Continents
            </p>
            <h2 className="font-display text-4xl sm:text-5xl font-semibold text-[#F4F1EA] leading-[1.08]">
              Navigate directly by continent.
            </h2>
          </div>
          <p className="text-sm text-[#94A3B8] max-w-sm">
            Select any region below to fly the 3D globe directly above its landmarks, or open an itinerary package immediately.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-10">
          {regionalPresets.map((continent, idx) => {
            const regionDestinations = destinations.filter((d) => d.continent === continent.id);
            const totalPackages = regionDestinations.reduce(
              (sum, d) => sum + d.packages.length,
              0
            );
            const lowestPrice = regionDestinations.length
              ? Math.min(...regionDestinations.map((d) => d.startingPriceUsd))
              : 0;

            return (
              <div
                key={continent.id}
                className="flex flex-col justify-between pt-6 border-t border-white/15 group"
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-[#94A3B8] font-mono tabular-nums mb-3">
                    <span>{String(idx + 1).padStart(2, '0')}</span>
                    <span>
                      {totalPackages} {totalPackages === 1 ? 'package' : 'packages'} · From{' '}
                      {formatPrice(lowestPrice, currency)}
                    </span>
                  </div>

                  <h3 className="font-display text-3xl font-semibold text-[#F4F1EA] mb-2">
                    {continent.label}
                  </h3>
                  <p className="text-sm text-[#94A3B8] leading-relaxed mb-5">
                    {continent.description}
                  </p>

                  {/* Direct clickable destination links inside this continent */}
                  <div className="space-y-2 mb-6">
                    {regionDestinations.map((dest) => (
                      <button
                        key={dest.id}
                        onClick={() => onSelectDestination(dest)}
                        className="w-full flex items-center justify-between py-2 border-b border-white/8 text-left hover:border-[#D4A55A]/50 transition-colors cursor-pointer"
                      >
                        <div>
                          <span className="text-sm font-medium text-[#F4F1EA]">{dest.name}</span>
                          <span className="text-xs text-[#94A3B8] ml-2">{dest.country}</span>
                        </div>
                        <span className="font-mono text-xs text-[#CBD5E1] tabular-nums">
                          {formatPrice(dest.startingPriceUsd, currency)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  onClick={() => onZoomToContinent(continent.id)}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#D4A55A] hover:text-[#E8C587] transition-colors w-fit cursor-pointer"
                >
                  <span>Zoom globe to {continent.label}</span>
                  <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
