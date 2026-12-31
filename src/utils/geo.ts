import * as THREE from 'three';
import type { CurrencyCode } from '../types/travel';

/**
 * Converts geographic latitude & longitude (in degrees) to a 3D Cartesian
 * point aligned with Three.js SphereGeometry UV mapping and equirectangular
 * canvas textures (flipY = true).
 */
export function latLngToVector3(
  lat: number,
  lng: number,
  radius: number,
  target: THREE.Vector3 = new THREE.Vector3()
): THREE.Vector3 {
  const phi = THREE.MathUtils.degToRad(lng + 180);
  const theta = THREE.MathUtils.degToRad(90 - lat);

  target.set(
    -radius * Math.sin(theta) * Math.cos(phi),
    radius * Math.cos(theta),
    radius * Math.sin(theta) * Math.sin(phi)
  );

  return target;
}

/**
 * Generates smooth elevated great-circle arc points between two geographic
 * coordinates for flight/expedition route visualization over the globe.
 */
export function buildGreatCircleArcPoints(
  startLat: number,
  startLng: number,
  endLat: number,
  endLng: number,
  globeRadius: number,
  segments = 64
): THREE.Vector3[] {
  const start = latLngToVector3(startLat, startLng, globeRadius);
  const end = latLngToVector3(endLat, endLng, globeRadius);

  const chordDistance = start.distanceTo(end);
  const peakAltitude = globeRadius + Math.min(0.88, Math.max(0.24, chordDistance * 0.28));

  const mid = start.clone().add(end).multiplyScalar(0.5);
  if (mid.lengthSq() < 0.0001) {
    mid.set(0, 1, 0);
  }
  mid.normalize().multiplyScalar(peakAltitude);

  const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
  return curve.getPoints(segments);
}

/**
 * Formats coordinates as refined editorial DMS-style decimal degrees.
 */
export function formatCoordinates(lat: number, lng: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lngDir = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(2)}° ${latDir}, ${Math.abs(lng).toFixed(2)}° ${lngDir}`;
}

const CURRENCY_CONFIG: Record<CurrencyCode, { symbol: string; rate: number }> = {
  USD: { symbol: '$', rate: 1 },
  EUR: { symbol: '€', rate: 0.92 },
  GBP: { symbol: '£', rate: 0.79 },
};

export function formatPrice(amountUsd: number, currency: CurrencyCode): string {
  const { symbol, rate } = CURRENCY_CONFIG[currency];
  const converted = Math.round((amountUsd * rate) / 10) * 10;
  return `${symbol}${converted.toLocaleString('en-US')}`;
}
