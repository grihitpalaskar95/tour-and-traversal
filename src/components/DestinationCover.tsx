import { useState } from 'react';
import { Compass } from 'lucide-react';
import type { Destination } from '../types/travel';
import { formatCoordinates } from '../utils/geo';

interface DestinationCoverProps {
  destination: Destination;
  className?: string;
}

/**
 * Renders the destination photograph when available, with a resilient
 * bespoke topographic SVG fallback so no broken image frame can ever appear.
 */
export default function DestinationCover({ destination, className = '' }: DestinationCoverProps) {
  const [failed, setFailed] = useState(false);

  if (destination.image && !failed) {
    return (
      <img
        src={destination.image}
        alt={`${destination.name}, ${destination.country}`}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        draggable={false}
        className={`w-full h-full object-cover ${className}`}
      />
    );
  }

  return (
    <div
      className={`relative w-full h-full overflow-hidden bg-gradient-to-br from-[#0F243D] via-[#0B1728] to-[#060C16] flex flex-col justify-between p-6 ${className}`}
    >
      {/* Topographic contour lines SVG artwork */}
      <svg
        aria-hidden="true"
        viewBox="0 0 400 520"
        fill="none"
        className="pointer-events-none absolute inset-0 w-full h-full opacity-25"
        preserveAspectRatio="xMidYMid slice"
      >
        <path
          d="M-40 340 C60 280, 140 390, 260 310 C340 250, 410 300, 450 260"
          stroke={destination.accentHex}
          strokeWidth="1.2"
        />
        <path
          d="M-40 300 C50 240, 150 350, 250 265 C330 200, 400 250, 450 215"
          stroke={destination.accentHex}
          strokeWidth="1"
        />
        <path
          d="M-40 255 C60 200, 170 295, 270 215 C340 160, 410 200, 450 170"
          stroke={destination.accentHex}
          strokeWidth="0.9"
        />
        <path
          d="M-40 390 C80 340, 180 430, 300 350 C370 305, 420 340, 450 310"
          stroke={destination.accentHex}
          strokeWidth="1"
        />
        <path
          d="M-40 190 C90 130, 180 230, 290 140 C360 90, 410 135, 450 110"
          stroke="#94A3B8"
          strokeWidth="0.8"
        />
        <circle cx="290" cy="140" r="46" stroke={destination.accentHex} strokeWidth="0.7" />
        <circle cx="290" cy="140" r="78" stroke="#94A3B8" strokeWidth="0.5" strokeDasharray="4 6" />
      </svg>

      <div className="relative z-10 flex items-center justify-between text-xs text-[#CBD5E1] font-mono tabular-nums">
        <span>{destination.airportCode}</span>
        <span>{formatCoordinates(destination.lat, destination.lng)}</span>
      </div>

      <div className="relative z-10 flex items-center gap-2 text-[#D4A55A]">
        <Compass className="w-5 h-5" />
        <span className="text-xs font-medium tracking-wide">{destination.continentLabel}</span>
      </div>
    </div>
  );
}
