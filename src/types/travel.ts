export type ContinentId =
  | 'world'
  | 'europe'
  | 'asia'
  | 'north-america'
  | 'south-america'
  | 'africa'
  | 'oceania';

export type CurrencyCode = 'USD' | 'EUR' | 'GBP';

export type AccommodationTier = 'boutique' | 'signature' | 'villa';

export interface TourDay {
  day: number;
  title: string;
  description: string;
}

export interface TourPackage {
  id: string;
  name: string;
  tierLabel: string;
  days: number;
  nights: number;
  priceUsd: number;
  groupSize: string;
  summary: string;
  inclusions: string[];
  itinerary: TourDay[];
}

export interface Destination {
  id: string;
  name: string;
  country: string;
  continent: Exclude<ContinentId, 'world'>;
  continentLabel: string;
  style: string;
  lat: number;
  lng: number;
  tagline: string;
  description: string;
  bestSeason: string;
  avgTemp: string;
  airportCode: string;
  image?: string;
  accentHex: string;
  featuredInCarousel: boolean;
  startingPriceUsd: number;
  durationRange: string;
  highlights: string[];
  packages: TourPackage[];
}

export interface ContinentPreset {
  id: ContinentId;
  label: string;
  shortLabel: string;
  lat: number;
  lng: number;
  distance: number;
  description: string;
}

export interface BookingAddon {
  id: string;
  label: string;
  detail: string;
  priceUsd: number;
}

export interface BookingRecord {
  reference: string;
  destinationId: string;
  destinationName: string;
  country: string;
  packageId: string;
  packageName: string;
  departureDate: string;
  travelers: number;
  accommodation: AccommodationTier;
  addonIds: string[];
  totalUsd: number;
  guestName: string;
  guestEmail: string;
  createdAt: string;
}
