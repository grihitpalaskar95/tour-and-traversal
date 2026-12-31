import * as THREE from 'three';
import { feature, mesh } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { FeatureCollection, Geometry, Position } from 'geojson';
import worldAtlas from 'world-atlas/countries-110m.json';
import { latLngToVector3 } from './geo';

export interface EarthTextureBundle {
  albedoMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  cloudsMap: THREE.CanvasTexture;
  dispose: () => void;
}

const ATLAS_TOPOLOGY = worldAtlas as unknown as Topology<{
  countries: GeometryCollection;
  land: GeometryCollection;
}>;

/**
 * Deterministic lightweight hash for subtle landmass grain & cloud wisps
 * so procedural textures look identical across renders without Math.random().
 */
function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function projectLon(lon: number, width: number): number {
  return ((lon + 180) / 360) * width;
}

function projectLat(lat: number, height: number): number {
  return ((90 - lat) / 180) * height;
}

/**
 * Draws a single GeoJSON linear ring while guarding against antimeridian
 * jumps (|Δlon| > 180) that would otherwise stretch lines across the map.
 */
function traceRing(
  ctx: CanvasRenderingContext2D,
  ring: Position[],
  width: number,
  height: number
): void {
  if (!ring.length) return;
  let prevLon = ring[0][0];
  ctx.moveTo(projectLon(prevLon, width), projectLat(ring[0][1], height));

  for (let i = 1; i < ring.length; i++) {
    const lon = ring[i][0];
    const lat = ring[i][1];
    if (Math.abs(lon - prevLon) > 180) {
      ctx.moveTo(projectLon(lon, width), projectLat(lat, height));
    } else {
      ctx.lineTo(projectLon(lon, width), projectLat(lat, height));
    }
    prevLon = lon;
  }
}

function drawPolygonCollection(
  ctx: CanvasRenderingContext2D,
  collection: FeatureCollection<Geometry>,
  width: number,
  height: number,
  drawFeature: (geometry: Geometry, index: number) => void
): void {
  collection.features.forEach((feat, index) => {
    if (!feat.geometry) return;
    ctx.beginPath();
    const geom = feat.geometry;
    if (geom.type === 'Polygon') {
      geom.coordinates.forEach((ring) => traceRing(ctx, ring, width, height));
    } else if (geom.type === 'MultiPolygon') {
      geom.coordinates.forEach((poly) =>
        poly.forEach((ring) => traceRing(ctx, ring, width, height))
      );
    }
    drawFeature(geom, index);
  });
}

function computeGeometryCentroidLat(geometry: Geometry): number {
  let sum = 0;
  let count = 0;
  const sampleRing = (ring: Position[]) => {
    for (let i = 0; i < ring.length; i += Math.max(1, Math.floor(ring.length / 8))) {
      sum += ring[i][1];
      count++;
    }
  };
  if (geometry.type === 'Polygon') {
    if (geometry.coordinates[0]) sampleRing(geometry.coordinates[0]);
  } else if (geometry.type === 'MultiPolygon') {
    geometry.coordinates.forEach((poly) => {
      if (poly[0]) sampleRing(poly[0]);
    });
  }
  return count > 0 ? sum / count : 0;
}

/**
 * Generates high-resolution equirectangular PBR Earth maps (albedo, bump,
 * roughness, clouds) entirely client-side from Natural Earth vector topology.
 * Zero external image requests or 404 dependencies.
 */
export function createEarthTextures(maxAnisotropy: number): EarthTextureBundle {
  const width = 2048;
  const height = 1024;
  const countries = feature(
    ATLAS_TOPOLOGY,
    ATLAS_TOPOLOGY.objects.countries
  ) as unknown as FeatureCollection<Geometry>;

  // --- 1. ALBEDO MAP ---
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = width;
  albedoCanvas.height = height;
  const actx = albedoCanvas.getContext('2d')!;

  // Deep ocean bathymetric gradient
  const oceanGrad = actx.createLinearGradient(0, 0, 0, height);
  oceanGrad.addColorStop(0.0, '#0E243B');
  oceanGrad.addColorStop(0.18, '#0B2340');
  oceanGrad.addColorStop(0.5, '#091E38');
  oceanGrad.addColorStop(0.82, '#0B2340');
  oceanGrad.addColorStop(1.0, '#0E243B');
  actx.fillStyle = oceanGrad;
  actx.fillRect(0, 0, width, height);

  // Subtle oceanic bathymetry mottling
  const rand = seededRandom(4207);
  for (let i = 0; i < 95; i++) {
    const cx = rand() * width;
    const cy = rand() * height;
    const r = 40 + rand() * 190;
    const grad = actx.createRadialGradient(cx, cy, 0, cx, cy, r);
    const bright = rand() > 0.45;
    grad.addColorStop(0, bright ? 'rgba(30, 74, 114, 0.16)' : 'rgba(4, 12, 24, 0.18)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    actx.fillStyle = grad;
    actx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }

  // Faint cartographic graticule lines over ocean
  actx.strokeStyle = 'rgba(130, 174, 212, 0.08)';
  actx.lineWidth = 1;
  for (let lon = -180; lon <= 180; lon += 15) {
    const x = projectLon(lon, width);
    actx.beginPath();
    actx.moveTo(x, 0);
    actx.lineTo(x, height);
    actx.stroke();
  }
  for (let lat = -75; lat <= 75; lat += 15) {
    const y = projectLat(lat, height);
    actx.beginPath();
    actx.moveTo(0, y);
    actx.lineTo(width, y);
    actx.stroke();
  }

  // Shallow turquoise coastal shelf halo behind landmasses
  actx.lineJoin = 'round';
  actx.lineCap = 'round';
  drawPolygonCollection(actx, countries, width, height, () => {
    actx.strokeStyle = 'rgba(56, 134, 168, 0.28)';
    actx.lineWidth = 10;
    actx.stroke();
    actx.strokeStyle = 'rgba(94, 174, 201, 0.22)';
    actx.lineWidth = 4;
    actx.stroke();
  });

  // Landmasses shaded subtly by biome latitude + country index variation
  drawPolygonCollection(actx, countries, width, height, (geometry, idx) => {
    const absLat = Math.abs(computeGeometryCentroidLat(geometry));
    const toneShift = ((idx * 17) % 14) - 7;

    if (absLat > 67) {
      // Polar ice & tundra
      actx.fillStyle = `rgb(${112 + toneShift}, ${132 + toneShift}, ${152 + toneShift})`;
    } else if (absLat > 48) {
      // Boreal / cool temperate olive-slate
      actx.fillStyle = `rgb(${38 + toneShift}, ${58 + toneShift}, ${58 + toneShift})`;
    } else if (absLat > 18 && absLat < 33) {
      // Subtropical arid / warm sandstone-olive hint
      actx.fillStyle = `rgb(${64 + toneShift}, ${68 + toneShift}, ${54 + toneShift})`;
    } else {
      // Equatorial / temperate deep botanical olive
      actx.fillStyle = `rgb(${36 + toneShift}, ${62 + toneShift}, ${52 + toneShift})`;
    }
    actx.fill('evenodd');

    // Subtle crisp country borders
    actx.strokeStyle = 'rgba(212, 165, 90, 0.22)';
    actx.lineWidth = 0.8;
    actx.stroke();
  });

  // Subtle continental topographic texture grain
  const grainRand = seededRandom(8891);
  actx.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 600; i++) {
    const gx = grainRand() * width;
    const gy = grainRand() * height;
    const gr = 1 + grainRand() * 3.5;
    actx.fillStyle = grainRand() > 0.5 ? 'rgba(255, 240, 200, 0.03)' : 'rgba(0, 0, 0, 0.05)';
    actx.fillRect(gx, gy, gr, gr);
  }
  actx.globalCompositeOperation = 'source-over';

  // --- 2. BUMP MAP (linear) ---
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 1024;
  bumpCanvas.height = 512;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#0c0c0c';
  bctx.fillRect(0, 0, 1024, 512);
  drawPolygonCollection(bctx, countries, 1024, 512, () => {
    bctx.fillStyle = '#8b8b8b';
    bctx.fill('evenodd');
    bctx.strokeStyle = '#cfcfcf';
    bctx.lineWidth = 1.2;
    bctx.stroke();
  });

  // --- 3. ROUGHNESS MAP (linear: oceans reflective, land matte) ---
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 1024;
  roughCanvas.height = 512;
  const rctx = roughCanvas.getContext('2d')!;
  rctx.fillStyle = '#484848'; // ~0.28 roughness for oceans
  rctx.fillRect(0, 0, 1024, 512);
  drawPolygonCollection(rctx, countries, 1024, 512, () => {
    rctx.fillStyle = '#dcdcdc'; // ~0.86 roughness for matte continents
    rctx.fill('evenodd');
  });

  // --- 4. CLOUD LAYER ---
  const cloudsCanvas = document.createElement('canvas');
  cloudsCanvas.width = 1024;
  cloudsCanvas.height = 512;
  const cctx = cloudsCanvas.getContext('2d')!;
  cctx.clearRect(0, 0, 1024, 512);
  const cloudRand = seededRandom(1337);
  for (let i = 0; i < 160; i++) {
    const x = cloudRand() * 1024;
    // Concentrate wisps along trade wind and mid-latitude bands
    const band = Math.sin(cloudRand() * Math.PI);
    const y = 30 + band * 452;
    const rx = 22 + cloudRand() * 88;
    const ry = 6 + cloudRand() * 20;
    const alpha = 0.04 + cloudRand() * 0.085;

    const drawWisp = (offsetX: number) => {
      cctx.save();
      cctx.translate(x + offsetX, y);
      cctx.scale(1, ry / rx);
      const g = cctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      g.addColorStop(0, `rgba(226, 238, 250, ${alpha})`);
      g.addColorStop(0.55, `rgba(205, 224, 242, ${alpha * 0.45})`);
      g.addColorStop(1, 'rgba(205, 224, 242, 0)');
      cctx.fillStyle = g;
      cctx.beginPath();
      cctx.arc(0, 0, rx, 0, Math.PI * 2);
      cctx.fill();
      cctx.restore();
    };

    drawWisp(0);
    if (x < rx) drawWisp(1024);
    if (x > 1024 - rx) drawWisp(-1024);
  }

  const anisotropy = Math.min(8, Math.max(1, maxAnisotropy));

  const albedoMap = new THREE.CanvasTexture(albedoCanvas);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.anisotropy = anisotropy;
  albedoMap.wrapS = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.anisotropy = anisotropy;
  bumpMap.wrapS = THREE.RepeatWrapping;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = anisotropy;
  roughnessMap.wrapS = THREE.RepeatWrapping;

  const cloudsMap = new THREE.CanvasTexture(cloudsCanvas);
  cloudsMap.colorSpace = THREE.SRGBColorSpace;
  cloudsMap.anisotropy = anisotropy;
  cloudsMap.wrapS = THREE.RepeatWrapping;

  return {
    albedoMap,
    bumpMap,
    roughnessMap,
    cloudsMap,
    dispose: () => {
      albedoMap.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
      cloudsMap.dispose();
    },
  };
}

/**
 * Builds crisp 3D coastline LineSegments directly on the sphere surface
 * from Natural Earth land topology so continents remain razor-sharp at close zoom.
 */
export function buildCoastlineGeometry(radius: number): THREE.BufferGeometry {
  const landMesh = mesh(ATLAS_TOPOLOGY, ATLAS_TOPOLOGY.objects.land);
  const positions: number[] = [];
  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();

  landMesh.coordinates.forEach((line) => {
    for (let i = 1; i < line.length; i++) {
      const [lon1, lat1] = line[i - 1];
      const [lon2, lat2] = line[i];
      if (Math.abs(lon2 - lon1) > 180) continue;
      latLngToVector3(lat1, lon1, radius, pA);
      latLngToVector3(lat2, lon2, radius, pB);
      positions.push(pA.x, pA.y, pA.z, pB.x, pB.y, pB.z);
    }
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return geometry;
}
