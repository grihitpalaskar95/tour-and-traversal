import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Globe2,
  Pause,
  Play,
  RotateCcw,
  Route,
} from 'lucide-react';
import { CONTINENT_PRESETS, ROUTE_CORRIDORS } from '../data/destinations';
import type { ContinentId, CurrencyCode, Destination } from '../types/travel';
import {
  buildGreatCircleArcPoints,
  formatCoordinates,
  formatPrice,
  latLngToVector3,
} from '../utils/geo';
import { buildCoastlineGeometry, createEarthTextures } from '../utils/earthTextures';

interface GlobeExplorerProps {
  destinations: Destination[];
  activeDestinationId: string | null;
  activeContinent: ContinentId;
  currency: CurrencyCode;
  focusRequest: { lat: number; lng: number; distance: number; nonce: number } | null;
  onSelectContinent: (continentId: ContinentId) => void;
  onSelectDestination: (destination: Destination) => void;
  onScrollToCarousel: () => void;
}

const GLOBE_RADIUS = 1.65;
const DEFAULT_CAMERA_DISTANCE = 5.4;

// Reusable module-scoped math helpers (zero GC inside animation loop)
const _camGoal = new THREE.Vector3();
const _tmpVec = new THREE.Vector3();
const _worldPos = new THREE.Vector3();
const _markerDir = new THREE.Vector3();
const _camDir = new THREE.Vector3();
const _upVec = new THREE.Vector3(0, 1, 0);
const _markerQuat = new THREE.Quaternion();

interface MarkerEntry {
  destination: Destination;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  beaconStem: THREE.Mesh;
  jewel: THREE.Mesh;
  ring: THREE.Mesh;
  surfacePos: THREE.Vector3;
}

interface ArcEntry {
  curvePoints: THREE.Vector3[];
  pulse: THREE.Mesh;
  phase: number;
  speed: number;
  line: THREE.Line;
}

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export default function GlobeExplorer({
  destinations,
  activeDestinationId,
  activeContinent,
  currency,
  focusRequest,
  onSelectContinent,
  onSelectDestination,
  onScrollToCarousel,
}: GlobeExplorerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);

  const [hoveredDest, setHoveredDest] = useState<Destination | null>(null);
  const [autoRotate, setAutoRotate] = useState(true);
  const [showArcs, setShowArcs] = useState(true);
  const [controlsCollapsed, setControlsCollapsed] = useState(false);
  const [webglFallback, setWebglFallback] = useState(false);

  // Refs synced to latest React props/state so the Three.js loop never tears down
  const autoRotateRef = useRef(autoRotate);
  const showArcsRef = useRef(showArcs);
  const activeDestIdRef = useRef<string | null>(activeDestinationId);
  const onSelectDestRef = useRef(onSelectDestination);
  const cameraFlightRef = useRef<{ target: THREE.Vector3; active: boolean }>({
    target: new THREE.Vector3(),
    active: false,
  });
  const hoveredIdRef = useRef<string | null>(null);
  const wakeRenderRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
    wakeRenderRef.current?.();
  }, [autoRotate]);

  useEffect(() => {
    showArcsRef.current = showArcs;
    wakeRenderRef.current?.();
  }, [showArcs]);

  useEffect(() => {
    activeDestIdRef.current = activeDestinationId;
    wakeRenderRef.current?.();
  }, [activeDestinationId]);

  useEffect(() => {
    onSelectDestRef.current = onSelectDestination;
  }, [onSelectDestination]);

  // Fly camera when focusRequest changes (continent preset, carousel locate, reset)
  useEffect(() => {
    if (!focusRequest) return;
    latLngToVector3(
      focusRequest.lat,
      focusRequest.lng,
      focusRequest.distance,
      cameraFlightRef.current.target
    );
    cameraFlightRef.current.active = true;
    wakeRenderRef.current?.();
  }, [focusRequest]);

  // Keyboard shortcut 'H' toggles bottom dock collapse
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (event.key === 'h' || event.key === 'H') {
        setControlsCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Main Three.js scene initialization (mounted once)
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglFallback(true);
      return;
    }

    const width = mount.clientWidth || window.innerWidth;
    const height = mount.clientHeight || window.innerHeight;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x050a14, 1);
    renderer.shadowMap.enabled = false;
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050a14);
    scene.fog = new THREE.FogExp2(0x050a14, 0.032);

    // Studio environment reflection for brass meridian rings & ocean specular sheen
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    latLngToVector3(24, 14, DEFAULT_CAMERA_DISTANCE, camera.position);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableZoom = true;
    controls.minDistance = 2.45;
    controls.maxDistance = 8.4;
    controls.rotateSpeed = 0.65;
    controls.zoomSpeed = 0.85;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.065;
    controls.autoRotate = false; // Handled manually inside loop with respect to idle/hover/focus
    controls.target.set(0, 0, 0);

    // Cancel scripted fly-to the instant the user drags or zooms manually
    const onControlStart = () => {
      cameraFlightRef.current.active = false;
    };
    controls.addEventListener('start', onControlStart);

    // --- Three-point warm/cool studio lighting rig ---
    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.35);
    keyLight.position.set(7.5, 4.5, 6.2);
    scene.add(keyLight);

    const hemiFill = new THREE.HemisphereLight(0x78b2e6, 0x0b172b, 0.85);
    scene.add(hemiFill);

    const rimLight = new THREE.DirectionalLight(0x5ec6f2, 1.15);
    rimLight.position.set(-7.0, 2.0, -5.8);
    scene.add(rimLight);

    // --- Starfield background (Instanced/Points, lightweight) ---
    const starCount = 1100;
    const starPositions = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    let seed = 918273;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < starCount; i++) {
      const r = 18 + rand() * 30;
      const theta = Math.acos(2 * rand() - 1);
      const phi = rand() * Math.PI * 2;
      starPositions[i * 3] = r * Math.sin(theta) * Math.cos(phi);
      starPositions[i * 3 + 1] = r * Math.cos(theta);
      starPositions[i * 3 + 2] = r * Math.sin(theta) * Math.sin(phi);

      const tint = rand();
      const bright = 0.55 + rand() * 0.45;
      if (tint > 0.78) {
        starColors[i * 3] = bright;
        starColors[i * 3 + 1] = bright * 0.9;
        starColors[i * 3 + 2] = bright * 0.72;
      } else {
        starColors[i * 3] = bright * 0.82;
        starColors[i * 3 + 1] = bright * 0.9;
        starColors[i * 3 + 2] = bright;
      }
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    const starMat = new THREE.PointsMaterial({
      size: 0.085,
      vertexColors: true,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    // --- Composite Earth Group (multi-layer cartographic model) ---
    const globeGroup = new THREE.Group();
    scene.add(globeGroup);

    const textures = createEarthTextures(renderer.capabilities.getMaxAnisotropy());

    // 1. Primary Earth sphere (PBR with real bathymetry, continent albedo, bump & ocean specular)
    const earthGeo = new THREE.SphereGeometry(GLOBE_RADIUS, 72, 72);
    const earthMat = new THREE.MeshStandardMaterial({
      map: textures.albedoMap,
      bumpMap: textures.bumpMap,
      bumpScale: 0.032,
      roughnessMap: textures.roughnessMap,
      roughness: 0.92,
      metalness: 0.14,
    });
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    globeGroup.add(earthMesh);

    // 2. Crisp vector coastline overlay hugging the sphere
    const coastlineGeo = buildCoastlineGeometry(GLOBE_RADIUS + 0.004);
    const coastlineMat = new THREE.LineBasicMaterial({
      color: 0xd4a55a,
      transparent: true,
      opacity: 0.42,
    });
    const coastlineLines = new THREE.LineSegments(coastlineGeo, coastlineMat);
    globeGroup.add(coastlineLines);

    // 3. Soft drifting procedural cloud layer
    const cloudGeo = new THREE.SphereGeometry(GLOBE_RADIUS + 0.026, 48, 48);
    const cloudMat = new THREE.MeshStandardMaterial({
      map: textures.cloudsMap,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      roughness: 1.0,
      metalness: 0.0,
    });
    const cloudsMesh = new THREE.Mesh(cloudGeo, cloudMat);
    cloudsMesh.renderOrder = 1;
    globeGroup.add(cloudsMesh);

    // 4. Custom GLSL Fresnel Atmosphere Rim Glow
    const atmosGeo = new THREE.SphereGeometry(GLOBE_RADIUS + 0.16, 48, 48);
    const atmosMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        glowColor: { value: new THREE.Color(0x4ba3e3) },
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewPosition;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          vViewPosition = -mvPosition.xyz;
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform vec3 glowColor;
        varying vec3 vNormal;
        varying vec3 vViewPosition;
        void main() {
          vec3 viewDir = normalize(vViewPosition);
          float intensity = pow(0.68 - dot(vNormal, viewDir), 3.6);
          intensity = clamp(intensity, 0.0, 1.0);
          gl_FragColor = vec4(glowColor, intensity * 0.72);
        }
      `,
    });
    const atmosMesh = new THREE.Mesh(atmosGeo, atmosMat);
    atmosMesh.renderOrder = 2;
    globeGroup.add(atmosMesh);

    // 5. Outer precision brushed-brass equatorial & meridian rings (cartographic armillary touch)
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xc99c58,
      metalness: 0.9,
      roughness: 0.24,
      transparent: true,
      opacity: 0.42,
    });
    const equatorRingGeo = new THREE.TorusGeometry(GLOBE_RADIUS + 0.24, 0.0045, 12, 128);
    const equatorRing = new THREE.Mesh(equatorRingGeo, ringMat);
    equatorRing.rotation.x = Math.PI / 2;
    scene.add(equatorRing);

    const meridianRingGeo = new THREE.TorusGeometry(GLOBE_RADIUS + 0.31, 0.003, 12, 128);
    const meridianRing = new THREE.Mesh(meridianRingGeo, ringMat);
    meridianRing.rotation.y = Math.PI / 6;
    meridianRing.rotation.z = Math.PI / 14;
    scene.add(meridianRing);

    // --- Composite 3D Destination Markers ---
    const markers: MarkerEntry[] = [];
    const hitTargets: THREE.Object3D[] = [];

    const baseDiscGeo = new THREE.CylinderGeometry(0.036, 0.044, 0.012, 20);
    const ringGeo = new THREE.RingGeometry(0.044, 0.068, 28);
    ringGeo.rotateX(-Math.PI / 2);
    const stemGeo = new THREE.CylinderGeometry(0.0055, 0.008, 0.145, 12);
    stemGeo.translate(0, 0.0725, 0);
    const collarGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.01, 16);
    const jewelGeo = new THREE.OctahedronGeometry(0.028, 1);
    const hitGeo = new THREE.SphereGeometry(0.115, 12, 12);

    const brassCollarMat = new THREE.MeshStandardMaterial({
      color: 0xd4a55a,
      metalness: 0.92,
      roughness: 0.22,
    });
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });

    destinations.forEach((destination) => {
      const group = new THREE.Group();
      const surfacePos = latLngToVector3(destination.lat, destination.lng, GLOBE_RADIUS + 0.003);
      group.position.copy(surfacePos);

      // Orient marker normal radially outward from Earth center
      _markerDir.copy(surfacePos).normalize();
      _markerQuat.setFromUnitVectors(_upVec, _markerDir);
      group.quaternion.copy(_markerQuat);

      const accentColor = new THREE.Color(destination.accentHex);

      const baseDisc = new THREE.Mesh(
        baseDiscGeo,
        new THREE.MeshStandardMaterial({
          color: 0x162235,
          metalness: 0.72,
          roughness: 0.3,
        })
      );
      baseDisc.position.y = 0.006;
      group.add(baseDisc);

      const ringMatLocal = new THREE.MeshBasicMaterial({
        color: accentColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMatLocal);
      ring.position.y = 0.014;
      group.add(ring);

      const stemMat = new THREE.MeshStandardMaterial({
        color: 0xf4e3be,
        emissive: accentColor,
        emissiveIntensity: 0.45,
        metalness: 0.65,
        roughness: 0.22,
      });
      const beaconStem = new THREE.Mesh(stemGeo, stemMat);
      beaconStem.position.y = 0.012;
      group.add(beaconStem);

      const collar = new THREE.Mesh(collarGeo, brassCollarMat);
      collar.position.y = 0.145;
      group.add(collar);

      const jewelMat = new THREE.MeshStandardMaterial({
        color: 0xfff6e3,
        emissive: accentColor,
        emissiveIntensity: 1.05,
        roughness: 0.14,
        metalness: 0.25,
      });
      const jewel = new THREE.Mesh(jewelGeo, jewelMat);
      jewel.position.y = 0.18;
      group.add(jewel);

      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.position.y = 0.1;
      hitMesh.layers.set(1);
      hitMesh.userData.destinationId = destination.id;
      group.add(hitMesh);

      hitTargets.push(hitMesh);
      globeGroup.add(group);

      markers.push({
        destination,
        group,
        hitMesh,
        beaconStem,
        jewel,
        ring,
        surfacePos,
      });
    });

    // --- Great-Circle Curved Route Arcs ---
    const arcsGroup = new THREE.Group();
    globeGroup.add(arcsGroup);
    const arcs: ArcEntry[] = [];
    const pulseGeo = new THREE.SphereGeometry(0.018, 10, 10);
    const destMap = new Map(destinations.map((d) => [d.id, d]));

    ROUTE_CORRIDORS.forEach(([fromId, toId], idx) => {
      const from = destMap.get(fromId);
      const to = destMap.get(toId);
      if (!from || !to) return;

      const pts = buildGreatCircleArcPoints(from.lat, from.lng, to.lat, to.lng, GLOBE_RADIUS, 56);
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const lineMat = new THREE.LineBasicMaterial({
        color: 0xd4a55a,
        transparent: true,
        opacity: 0.34,
      });
      const line = new THREE.Line(lineGeo, lineMat);
      arcsGroup.add(line);

      const pulseMat = new THREE.MeshBasicMaterial({
        color: 0xffe4ad,
      });
      const pulse = new THREE.Mesh(pulseGeo, pulseMat);
      pulse.position.copy(pts[0]);
      arcsGroup.add(pulse);

      arcs.push({
        curvePoints: pts,
        pulse,
        phase: (idx * 0.17) % 1,
        speed: 0.11 + (idx % 3) * 0.025,
        line,
      });
    });

    // Pre-warm shaders on real GPUs
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // --- Raycasting for Marker Hover & Click ---
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    let isPointerInside = false;
    let lastRaycastTime = 0;

    const updatePointerNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const pickMarker = (): MarkerEntry | null => {
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(hitTargets, false);
      if (!hits.length) return null;

      // Ignore markers occluded on the far side of the Earth
      _camDir.copy(camera.position).normalize();
      for (const hit of hits) {
        const id = hit.object.userData.destinationId as string;
        const entry = markers.find((m) => m.destination.id === id);
        if (!entry) continue;
        entry.group.getWorldPosition(_worldPos);
        _markerDir.copy(_worldPos).normalize();
        if (_markerDir.dot(_camDir) > 0.05) {
          return entry;
        }
      }
      return null;
    };

    const onPointerDown = (event: PointerEvent) => {
      pointerDownPos = { x: event.clientX, y: event.clientY };
    };

    const onPointerMove = (event: PointerEvent) => {
      isPointerInside = true;
      updatePointerNdc(event.clientX, event.clientY);
      const now = performance.now();
      if (now - lastRaycastTime < 40) return;
      lastRaycastTime = now;

      const hit = pickMarker();
      const nextId = hit ? hit.destination.id : null;
      if (nextId !== hoveredIdRef.current) {
        hoveredIdRef.current = nextId;
        setHoveredDest(hit ? hit.destination : null);
        renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
      }
    };

    const onPointerLeave = () => {
      isPointerInside = false;
      hoveredIdRef.current = null;
      setHoveredDest(null);
      renderer.domElement.style.cursor = 'grab';
    };

    const onPointerUp = (event: PointerEvent) => {
      const dx = event.clientX - pointerDownPos.x;
      const dy = event.clientY - pointerDownPos.y;
      // Treat as click only if drag distance < 6px
      if (dx * dx + dy * dy > 36) return;

      updatePointerNdc(event.clientX, event.clientY);
      const hit = pickMarker();
      if (hit) {
        // Fly camera directly toward the clicked destination pin
        latLngToVector3(
          hit.destination.lat,
          hit.destination.lng,
          3.45,
          cameraFlightRef.current.target
        );
        cameraFlightRef.current.active = true;
        onSelectDestRef.current(hit.destination);
      }
    };

    renderer.domElement.style.cursor = 'grab';
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // WebGL context safety
    const onContextLost = (event: Event) => {
      event.preventDefault();
      setWebglFallback(true);
    };
    const onContextRestored = () => {
      setWebglFallback(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // Responsive ResizeObserver
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = entry.contentRect.width;
      const h = entry.contentRect.height;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(mount);

    // --- Animation Loop (software-WebGL safe pacing) ---
    let frameId = 0;
    let isDisposed = false;
    let lastTime = performance.now();
    let elapsed = 0;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (isDisposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (isDisposed) return;

      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;

      // Subtle cloud drift
      if (!prefersReducedMotion) {
        cloudsMesh.rotation.y += dt * 0.012;
      }

      // Toggle great-circle arcs visibility
      arcsGroup.visible = showArcsRef.current;

      // Advance route arc light pulses
      if (arcsGroup.visible) {
        for (let i = 0; i < arcs.length; i++) {
          const arc = arcs[i];
          if (!prefersReducedMotion) {
            arc.phase = (arc.phase + dt * arc.speed) % 1;
          }
          const idx = Math.min(
            arc.curvePoints.length - 1,
            Math.floor(arc.phase * (arc.curvePoints.length - 1))
          );
          arc.pulse.position.copy(arc.curvePoints[idx]);
        }
      }

      // Scripted camera fly-to with exponential damping
      if (cameraFlightRef.current.active) {
        _camGoal.copy(cameraFlightRef.current.target);
        const curRadius = camera.position.length();
        const goalRadius = _camGoal.length();
        const newRadius = THREE.MathUtils.damp(curRadius, goalRadius, 4.4, dt);

        // Spherical direction interpolation so the camera glides around Earth instead of slicing through it
        const curDir = _tmpVec.copy(camera.position).normalize();
        const goalDir = _camDir.copy(_camGoal).normalize();
        const slerpFactor = 1 - Math.exp(-4.6 * dt);
        curDir.lerp(goalDir, slerpFactor).normalize();
        camera.position.copy(curDir).multiplyScalar(newRadius);

        if (
          Math.abs(newRadius - goalRadius) < 0.025 &&
          curDir.distanceTo(goalDir) < 0.008
        ) {
          camera.position.copy(_camGoal);
          cameraFlightRef.current.active = false;
        }
      } else if (autoRotateRef.current && !isPointerInside && !prefersReducedMotion) {
        // Gentle orbital rotation when idle
        const angle = dt * 0.095;
        const x = camera.position.x;
        const z = camera.position.z;
        camera.position.x = x * Math.cos(angle) - z * Math.sin(angle);
        camera.position.z = x * Math.sin(angle) + z * Math.cos(angle);
      }

      controls.update();

      // Update marker scale & beacon emphasis for hovered / selected destination
      const hoveredId = hoveredIdRef.current;
      const selectedId = activeDestIdRef.current;
      for (let i = 0; i < markers.length; i++) {
        const m = markers[i];
        const isHovered = m.destination.id === hoveredId;
        const isSelected = m.destination.id === selectedId;
        const targetScale = isHovered ? 1.48 : isSelected ? 1.32 : 1.0;
        const s = THREE.MathUtils.damp(m.group.scale.x, targetScale, 10, dt);
        m.group.scale.setScalar(s);

        const ringTargetScale = isSelected || isHovered ? 1.45 + Math.sin(elapsed * 3.0 + i) * 0.12 : 1.0;
        m.ring.scale.setScalar(THREE.MathUtils.damp(m.ring.scale.x, ringTargetScale, 8, dt));
        m.jewel.rotation.y += dt * (isHovered || isSelected ? 1.8 : 0.7);
      }

      // Project hovered marker world coordinates into 2D tooltip DOM transform
      const tooltipEl = tooltipRef.current;
      if (tooltipEl) {
        if (hoveredId) {
          const hoveredEntry = markers.find((m) => m.destination.id === hoveredId);
          if (hoveredEntry) {
            hoveredEntry.jewel.getWorldPosition(_worldPos);
            _worldPos.project(camera);
            const rect = mount.getBoundingClientRect();
            const tx = ((_worldPos.x + 1) / 2) * rect.width;
            const ty = (-(_worldPos.y - 1) / 2) * rect.height;
            tooltipEl.style.transform = `translate3d(${tx}px, ${ty - 24}px, 0) translate(-50%, -100%)`;
            tooltipEl.style.opacity = '1';
          }
        } else {
          tooltipEl.style.opacity = '0';
        }
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    wakeRenderRef.current = () => {
      // Continuous loop naturally picks up updated refs on the next tick
    };

    tick();

    return () => {
      isDisposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      textures.dispose();
      earthGeo.dispose();
      earthMat.dispose();
      coastlineGeo.dispose();
      coastlineMat.dispose();
      cloudGeo.dispose();
      cloudMat.dispose();
      atmosGeo.dispose();
      atmosMat.dispose();
      equatorRingGeo.dispose();
      meridianRingGeo.dispose();
      ringMat.dispose();
      starGeo.dispose();
      starMat.dispose();
      baseDiscGeo.dispose();
      ringGeo.dispose();
      stemGeo.dispose();
      collarGeo.dispose();
      jewelGeo.dispose();
      hitGeo.dispose();
      brassCollarMat.dispose();
      hitMat.dispose();
      pulseGeo.dispose();
      arcs.forEach((a) => {
        a.line.geometry.dispose();
        (a.line.material as THREE.Material).dispose();
        (a.pulse.material as THREE.Material).dispose();
      });
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, [destinations]);

  const handleContinentClick = (continentId: ContinentId) => {
    onSelectContinent(continentId);
    const preset = CONTINENT_PRESETS.find((c) => c.id === continentId);
    if (preset) {
      latLngToVector3(preset.lat, preset.lng, preset.distance, cameraFlightRef.current.target);
      cameraFlightRef.current.active = true;
    }
  };

  const handleResetView = () => {
    onSelectContinent('world');
    latLngToVector3(24, 14, DEFAULT_CAMERA_DISTANCE, cameraFlightRef.current.target);
    cameraFlightRef.current.active = true;
    setAutoRotate(true);
  };

  return (
    <section
      id="globe"
      ref={containerRef}
      className="relative w-full h-screen min-h-[700px] max-h-[1040px] bg-[#050A14] overflow-hidden"
    >
      {/* Isolated WebGL Mount Container (never contains React HUD siblings) */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {/* Subtle radial vignette edges to blend Earth cleanly into the dark canvas */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_40%,rgba(5,10,20,0.68)_100%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-[#050A14] via-[#050A14]/60 to-transparent"
      />

      {/* Fallback view if WebGL context cannot be created */}
      {webglFallback && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#060D1A] px-6 text-center">
          <Globe2 className="w-12 h-12 text-[#D4A55A] mb-4" />
          <h2 className="font-display text-3xl text-[#F4F1EA] mb-2">Interactive Globe Unavailable</h2>
          <p className="text-sm text-[#94A3B8] max-w-md mb-6">
            WebGL hardware or software rendering is disabled in this browser. Explore every destination below directly.
          </p>
          <div className="flex flex-wrap justify-center gap-3 max-w-2xl">
            {destinations.map((dest) => (
              <button
                key={dest.id}
                onClick={() => onSelectDestination(dest)}
                className="px-4 py-2 text-sm text-[#F4F1EA] bg-[#101C31] border border-white/15 hover:border-[#D4A55A] transition-colors cursor-pointer"
              >
                {dest.name} · {dest.country}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Minimal Editorial Hero Copy (Top-Left, leaving central 3D Earth unobstructed) */}
      <div className="pointer-events-none absolute top-24 left-6 sm:left-10 lg:left-14 z-10 max-w-md">
        <p className="text-xs font-medium text-[#D4A55A] tracking-wide mb-3">
          Interactive 3D Travel Atlas · Eight Signature Routes
        </p>
        <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-semibold leading-[1.06] text-[#F4F1EA] mb-4">
          Chart your next horizon in three dimensions.
        </h1>
        <p className="text-sm sm:text-[15px] leading-relaxed text-[#B6C2D4] max-w-sm mb-6">
          Spin the globe, zoom into any continent, and click a golden beacon to inspect tailored tour packages and departure dates.
        </p>
        <div className="pointer-events-auto flex flex-wrap items-center gap-3">
          <button
            onClick={onScrollToCarousel}
            className="px-5 py-2.5 text-sm font-semibold text-[#050A14] bg-[#D4A55A] hover:bg-[#E2B976] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Explore Featured Slider
          </button>
          <button
            onClick={() => onSelectDestination(destinations[0])}
            className="px-5 py-2.5 text-sm font-medium text-[#F4F1EA] border border-white/20 bg-[#0A1322]/90 hover:border-[#D4A55A]/70 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            View Kyoto Tours
          </button>
        </div>
      </div>

      {/* Screen-Projected Floating Marker Tooltip (solid surface, zero backdrop-blur over WebGL) */}
      <div
        ref={tooltipRef}
        style={{ opacity: 0 }}
        className="pointer-events-none absolute top-0 left-0 z-30 transition-opacity duration-150"
      >
        {hoveredDest && (
          <div className="min-w-[200px] px-4 py-3 bg-[#091221] border border-[#D4A55A]/55 shadow-2xl">
            <div className="text-xs text-[#D4A55A] font-medium mb-0.5">
              {hoveredDest.continentLabel} · {hoveredDest.style}
            </div>
            <div className="font-display text-xl font-semibold text-[#F4F1EA] leading-tight">
              {hoveredDest.name}, {hoveredDest.country}
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-4 text-xs text-[#94A3B8] font-mono tabular-nums">
              <span>{formatCoordinates(hoveredDest.lat, hoveredDest.lng)}</span>
              <span className="text-[#F4F1EA]">{formatPrice(hoveredDest.startingPriceUsd, currency)}+</span>
            </div>
            <div className="mt-1.5 text-[11px] text-[#CBD5E1]">Click beacon to view tour packages</div>
          </div>
        )}
      </div>

      {/* Unified Collapsible Bottom Control Dock (Zero Mid-Screen Occlusion) */}
      <div
        className={`absolute bottom-5 left-1/2 -translate-x-1/2 z-20 w-[min(960px,94vw)] transition-transform duration-300 ease-out ${
          controlsCollapsed ? 'translate-y-[calc(100%-34px)]' : 'translate-y-0'
        }`}
      >
        <div className="flex justify-center">
          <button
            onClick={() => setControlsCollapsed((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-[#CBD5E1] hover:text-[#F4F1EA] bg-[#091221]/95 border border-b-0 border-white/15 rounded-t-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
            aria-expanded={!controlsCollapsed}
            title="Toggle globe controls (H)"
          >
            {controlsCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5 text-[#D4A55A]" />
                <span>Show Globe Controls</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5 text-[#D4A55A]" />
                <span>Hide Controls</span>
              </>
            )}
          </button>
        </div>

        <div className="flex flex-col md:flex-row items-center justify-between gap-3 px-4 py-3 bg-[#08101E]/95 border border-white/15 shadow-2xl">
          {/* Continent Zoom Controls */}
          <div className="flex items-center gap-1 overflow-x-auto max-w-full pb-1 md:pb-0">
            <span className="hidden lg:inline-flex items-center gap-1.5 pr-2 mr-1 border-r border-white/10 text-xs text-[#94A3B8] whitespace-nowrap shrink-0">
              <Compass className="w-3.5 h-3.5 text-[#D4A55A]" />
              Zoom
            </span>
            {CONTINENT_PRESETS.map((continent) => {
              const isActive = activeContinent === continent.id;
              return (
                <button
                  key={continent.id}
                  onClick={() => handleContinentClick(continent.id)}
                  className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-[#D4A55A] text-[#050A14]'
                      : 'text-[#CBD5E1] hover:text-[#F4F1EA] hover:bg-white/10'
                  }`}
                >
                  {continent.shortLabel}
                </button>
              );
            })}
          </div>

          {/* Interactive Globe Utility Actions */}
          <div className="flex items-center gap-1.5 shrink-0 md:border-l md:border-white/10 md:pl-3">
            <button
              onClick={() => setShowArcs((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showArcs ? 'text-[#D4A55A] bg-[#D4A55A]/15' : 'text-[#94A3B8] hover:text-[#F4F1EA]'
              }`}
              aria-pressed={showArcs}
            >
              <Route className="w-3.5 h-3.5" />
              <span>Routes</span>
            </button>
            <button
              onClick={() => setAutoRotate((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                autoRotate ? 'text-[#F4F1EA] bg-white/10' : 'text-[#94A3B8] hover:text-[#F4F1EA]'
              }`}
              aria-pressed={autoRotate}
            >
              {autoRotate ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{autoRotate ? 'Pause Spin' : 'Spin'}</span>
            </button>
            <button
              onClick={handleResetView}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#CBD5E1] hover:text-[#F4F1EA] hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Reset globe view"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </div>

      {/* Subtle interaction hint bottom-left on desktop */}
      <div className="pointer-events-none hidden xl:block absolute bottom-6 left-10 z-10 text-xs text-[#94A3B8]">
        Drag to spin · Scroll to zoom · Click beacons to inspect tours
      </div>
    </section>
  );
}
