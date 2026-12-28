import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getCarDef, type CarCustomization, type CarId } from '../config/cars';
import { CHUNK_LENGTH, LANE_WIDTH, ROAD_WIDTH } from '../config/constants';

export interface PlayerCarRig {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Mesh[];
  frontWheels: THREE.Mesh[];
  leftFlame: THREE.Mesh;
  rightFlame: THREE.Mesh;
  flameMat: THREE.MeshBasicMaterial;
  underglow: THREE.Mesh;
  underglowMat: THREE.MeshBasicMaterial;
  rimGlowMeshes: THREE.Mesh[];
  rimGlowMat: THREE.MeshBasicMaterial;
  sportSpoiler: THREE.Mesh;
  gtSpoiler: THREE.Mesh;
  auraMesh: THREE.Mesh | null;
  paintMat: THREE.MeshStandardMaterial;
  brakeLightMat: THREE.MeshStandardMaterial;
  shieldMesh: THREE.Mesh;
  hoodAnchor: THREE.Object3D;
}

export type TrafficKind = 'sedan' | 'suv' | 'truck' | 'bus';

export interface TrafficSpec {
  kind: TrafficKind;
  halfWidth: number;
  halfLength: number;
  height: number;
  baseSpeedOffset: number;
}

export const TRAFFIC_SPECS: Record<TrafficKind, TrafficSpec> = {
  sedan: {
    kind: 'sedan',
    halfWidth: 0.92,
    halfLength: 2.1,
    height: 1.4,
    baseSpeedOffset: -16,
  },
  suv: {
    kind: 'suv',
    halfWidth: 1.02,
    halfLength: 2.35,
    height: 1.78,
    baseSpeedOffset: -20,
  },
  truck: {
    kind: 'truck',
    halfWidth: 1.18,
    halfLength: 3.6,
    height: 2.85,
    baseSpeedOffset: -28,
  },
  bus: {
    kind: 'bus',
    halfWidth: 1.2,
    halfLength: 4.4,
    height: 2.95,
    baseSpeedOffset: -32,
  },
};

export interface TrafficMeshRig {
  group: THREE.Group;
  leftBlinker: THREE.Mesh;
  rightBlinker: THREE.Mesh;
  highBeamCones: THREE.Mesh;
  bodyMesh: THREE.Mesh;
}

export interface RoadChunkMeshes {
  group: THREE.Group;
  nightCityProps: THREE.Group;
  rainyProps: THREE.Group;
  tunnelProps: THREE.Group;
  bridgeProps: THREE.Group;
  bossProps: THREE.Group;
  roadMat: THREE.MeshPhongMaterial;
  accentMat: THREE.MeshBasicMaterial;
  accentSecondaryMat: THREE.MeshBasicMaterial;
  waterMat: THREE.MeshPhongMaterial;
}

// ---------------------------------------------------------------------------
// Geometry Merge Helper (handles mixed indexed / non-indexed inputs safely)
// ---------------------------------------------------------------------------

function mergeSafe(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized: THREE.BufferGeometry[] = [];
  for (let i = 0; i < parts.length; i++) {
    const src = parts[i]!;
    const nonIdx = src.index ? src.toNonIndexed() : src;
    if (nonIdx !== src) {
      src.dispose();
    }
    normalized.push(nonIdx);
  }
  const merged = mergeGeometries(normalized, false);
  for (let i = 0; i < normalized.length; i++) {
    normalized[i]!.dispose();
  }
  return merged;
}

function boxAt(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  rx = 0
): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx !== 0) g.rotateX(rx);
  g.translate(x, y, z);
  return g;
}

// ---------------------------------------------------------------------------
// Lazily cached procedural CanvasTextures (including scoped envMap)
// ---------------------------------------------------------------------------

let _reflectionEnvMap: THREE.CanvasTexture | null = null;
let _shadowTex: THREE.CanvasTexture | null = null;
let _underglowTex: THREE.CanvasTexture | null = null;
let _asphaltTex: THREE.CanvasTexture | null = null;
let _litWindowTex: THREE.CanvasTexture | null = null;
let _waterTex: THREE.CanvasTexture | null = null;
let _headlightBeamTex: THREE.CanvasTexture | null = null;
let _skidMarkTex: THREE.CanvasTexture | null = null;
let _tireSmokeTex: THREE.CanvasTexture | null = null;
let _sunTex: THREE.CanvasTexture | null = null;
let _sunGlowTex: THREE.CanvasTexture | null = null;
let _chevronTex: THREE.CanvasTexture | null = null;
const _signTextures: THREE.CanvasTexture[] = [];

export function getSharedReflectionEnvMap(): THREE.CanvasTexture {
  if (_reflectionEnvMap) return _reflectionEnvMap;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const skyGrad = ctx.createLinearGradient(0, 0, 0, 64);
    skyGrad.addColorStop(0, '#0f172a');
    skyGrad.addColorStop(0.55, '#334155');
    skyGrad.addColorStop(0.85, '#c26944');
    skyGrad.addColorStop(1, '#ffe4b5');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, 256, 64);

    const sunGrad = ctx.createRadialGradient(128, 56, 2, 128, 56, 46);
    sunGrad.addColorStop(0, 'rgba(255, 248, 220, 0.95)');
    sunGrad.addColorStop(0.4, 'rgba(255, 190, 110, 0.45)');
    sunGrad.addColorStop(1, 'rgba(255, 160, 100, 0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(72, 12, 112, 54);

    const groundGrad = ctx.createLinearGradient(0, 64, 0, 128);
    groundGrad.addColorStop(0, '#2b2d36');
    groundGrad.addColorStop(0.25, '#191b22');
    groundGrad.addColorStop(1, '#090b10');
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, 64, 256, 64);

    ctx.fillStyle = 'rgba(255, 240, 210, 0.55)';
    ctx.fillRect(0, 62, 256, 3);
  }
  _reflectionEnvMap = new THREE.CanvasTexture(canvas);
  _reflectionEnvMap.mapping = THREE.EquirectangularReflectionMapping;
  _reflectionEnvMap.colorSpace = THREE.SRGBColorSpace;
  return _reflectionEnvMap;
}

function getShadowTexture(): THREE.CanvasTexture {
  if (_shadowTex) return _shadowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 6, 32, 32, 32);
    grad.addColorStop(0, 'rgba(2, 2, 6, 0.88)');
    grad.addColorStop(0.65, 'rgba(2, 2, 6, 0.44)');
    grad.addColorStop(1, 'rgba(2, 2, 6, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  _shadowTex = new THREE.CanvasTexture(canvas);
  return _shadowTex;
}

function getUnderglowTexture(): THREE.CanvasTexture {
  if (_underglowTex) return _underglowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.88)');
    grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.34)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  _underglowTex = new THREE.CanvasTexture(canvas);
  return _underglowTex;
}

function getAsphaltTexture(): THREE.CanvasTexture {
  if (_asphaltTex) return _asphaltTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#262930';
    ctx.fillRect(0, 0, 256, 512);

    const laneCenters = [32, 96, 160, 224];
    for (const cx of laneCenters) {
      for (const offset of [-10, 10]) {
        const trackGrad = ctx.createLinearGradient(cx + offset - 8, 0, cx + offset + 8, 0);
        trackGrad.addColorStop(0, 'rgba(14, 16, 20, 0)');
        trackGrad.addColorStop(0.5, 'rgba(14, 16, 20, 0.35)');
        trackGrad.addColorStop(1, 'rgba(14, 16, 20, 0)');
        ctx.fillStyle = trackGrad;
        ctx.fillRect(cx + offset - 8, 0, 16, 512);
      }
    }

    let seed = 1337;
    for (let i = 0; i < 6500; i++) {
      seed = (seed * 16807) % 2147483647;
      const x = (seed % 256) | 0;
      seed = (seed * 16807) % 2147483647;
      const y = (seed % 512) | 0;
      const bright = i % 3 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.13)';
      ctx.fillStyle = bright;
      ctx.fillRect(x, y, 2, 2);
    }

    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(4, 0, 4, 512);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(248, 0, 4, 512);
  }
  _asphaltTex = new THREE.CanvasTexture(canvas);
  _asphaltTex.wrapS = THREE.ClampToEdgeWrapping;
  _asphaltTex.wrapT = THREE.RepeatWrapping;
  _asphaltTex.repeat.set(1, 2);
  _asphaltTex.colorSpace = THREE.SRGBColorSpace;
  return _asphaltTex;
}

function getLitWindowTexture(): THREE.CanvasTexture {
  if (_litWindowTex) return _litWindowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0d1322';
    ctx.fillRect(0, 0, 128, 256);

    let seed = 4242;
    for (let row = 4; row < 252; row += 10) {
      for (let col = 4; col < 124; col += 8) {
        seed = (seed * 16807) % 2147483647;
        const roll = seed % 100;
        if (roll < 36) {
          ctx.fillStyle = roll < 18 ? '#fde68a' : roll < 28 ? '#bae6fd' : '#fed7aa';
          ctx.fillRect(col, row, 5, 6);
        } else {
          ctx.fillStyle = '#141d33';
          ctx.fillRect(col, row, 5, 6);
        }
      }
    }
  }
  _litWindowTex = new THREE.CanvasTexture(canvas);
  _litWindowTex.wrapS = THREE.RepeatWrapping;
  _litWindowTex.wrapT = THREE.RepeatWrapping;
  _litWindowTex.colorSpace = THREE.SRGBColorSpace;
  return _litWindowTex;
}

function getWaterTexture(): THREE.CanvasTexture {
  if (_waterTex) return _waterTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0a2540';
    ctx.fillRect(0, 0, 256, 256);

    let seed = 9001;
    for (let i = 0; i < 420; i++) {
      seed = (seed * 16807) % 2147483647;
      const x = seed % 256;
      seed = (seed * 16807) % 2147483647;
      const y = seed % 256;
      seed = (seed * 16807) % 2147483647;
      const w = 10 + (seed % 34);
      ctx.fillStyle = i % 4 === 0 ? 'rgba(186, 230, 253, 0.22)' : 'rgba(56, 189, 248, 0.14)';
      ctx.fillRect(x, y, w, 2);
    }
  }
  _waterTex = new THREE.CanvasTexture(canvas);
  _waterTex.wrapS = THREE.RepeatWrapping;
  _waterTex.wrapT = THREE.RepeatWrapping;
  _waterTex.repeat.set(16, 4);
  _waterTex.colorSpace = THREE.SRGBColorSpace;
  return _waterTex;
}

function getHeadlightBeamTexture(): THREE.CanvasTexture {
  if (_headlightBeamTex) return _headlightBeamTex;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 128, 0, 0);
    grad.addColorStop(0, 'rgba(255, 250, 230, 0.55)');
    grad.addColorStop(0.45, 'rgba(255, 245, 210, 0.18)');
    grad.addColorStop(1, 'rgba(255, 245, 210, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(24, 128);
    ctx.lineTo(40, 128);
    ctx.lineTo(64, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
  }
  _headlightBeamTex = new THREE.CanvasTexture(canvas);
  return _headlightBeamTex;
}

function getSkidMarkTexture(): THREE.CanvasTexture {
  if (_skidMarkTex) return _skidMarkTex;
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 64);
    grad.addColorStop(0, 'rgba(10, 10, 12, 0.1)');
    grad.addColorStop(0.2, 'rgba(10, 10, 12, 0.92)');
    grad.addColorStop(0.8, 'rgba(10, 10, 12, 0.92)');
    grad.addColorStop(1, 'rgba(10, 10, 12, 0.1)');
    ctx.fillStyle = grad;
    ctx.fillRect(3, 0, 10, 64);
    ctx.fillRect(19, 0, 10, 64);
  }
  _skidMarkTex = new THREE.CanvasTexture(canvas);
  return _skidMarkTex;
}

function getTireSmokeTexture(): THREE.CanvasTexture {
  if (_tireSmokeTex) return _tireSmokeTex;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const blobs = [
      { x: 32, y: 32, r: 28 },
      { x: 22, y: 28, r: 18 },
      { x: 42, y: 30, r: 18 },
      { x: 32, y: 22, r: 16 },
    ];
    for (const b of blobs) {
      const grad = ctx.createRadialGradient(b.x, b.y, 2, b.x, b.y, b.r);
      grad.addColorStop(0, 'rgba(235, 240, 245, 0.55)');
      grad.addColorStop(1, 'rgba(235, 240, 245, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  _tireSmokeTex = new THREE.CanvasTexture(canvas);
  return _tireSmokeTex;
}

function getChevronTexture(): THREE.CanvasTexture {
  if (_chevronTex) return _chevronTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, 128, 32);
    ctx.fillStyle = '#f8fafc';
    for (let x = -16; x < 144; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 32);
      ctx.lineTo(x + 12, 0);
      ctx.lineTo(x + 22, 0);
      ctx.lineTo(x + 10, 32);
      ctx.closePath();
      ctx.fill();
    }
  }
  _chevronTex = new THREE.CanvasTexture(canvas);
  _chevronTex.colorSpace = THREE.SRGBColorSpace;
  return _chevronTex;
}

function getSignTextures(): THREE.CanvasTexture[] {
  if (_signTextures.length > 0) return _signTextures;
  const configs = [
    { top: 'BAY BRIDGE  2 KM', sub: 'COASTAL EXPRESSWAY', bg: '#065f46' },
    { top: 'DOWNTOWN EXPY', sub: 'ALL LANES THRU  ▲', bg: '#1e3a8a' },
    { top: 'COASTAL HWY  EXIT 4', sub: 'KEEP CLEAR  •  110 KM/H', bg: '#065f46' },
  ];
  for (const cfg of configs) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = cfg.bg;
      ctx.fillRect(0, 0, 256, 96);
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 4;
      ctx.strokeRect(5, 5, 246, 86);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(cfg.top, 128, 42);

      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText(cfg.sub, 128, 70);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    _signTextures.push(tex);
  }
  return _signTextures;
}

function getSunTexture(): THREE.CanvasTexture {
  if (_sunTex) return _sunTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 256);
    const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 124);
    grad.addColorStop(0, '#fff9db');
    grad.addColorStop(0.35, '#ffd166');
    grad.addColorStop(0.75, '#f97316');
    grad.addColorStop(1, 'rgba(234, 88, 12, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(128, 128, 124, 0, Math.PI * 2);
    ctx.fill();
  }
  _sunTex = new THREE.CanvasTexture(canvas);
  _sunTex.colorSpace = THREE.SRGBColorSpace;
  return _sunTex;
}

function getSunGlowTexture(): THREE.CanvasTexture {
  if (_sunGlowTex) return _sunGlowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 18, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255, 183, 77, 0.55)');
    grad.addColorStop(0.5, 'rgba(212, 107, 66, 0.22)');
    grad.addColorStop(1, 'rgba(212, 107, 66, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  _sunGlowTex = new THREE.CanvasTexture(canvas);
  return _sunGlowTex;
}

// ---------------------------------------------------------------------------
// Shared Wheel & Beam Geometries
// ---------------------------------------------------------------------------

let _alloySpokeGeo: THREE.BufferGeometry | null = null;
let _wheelTireGeo: THREE.CylinderGeometry | null = null;
let _wheelTireMat: THREE.MeshLambertMaterial | null = null;
let _alloyRimMat: THREE.MeshStandardMaterial | null = null;
let _caliperMat: THREE.MeshLambertMaterial | null = null;

function createWheelTireGeo(scale = 1, x = 0, y = 0, z = 0): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0.35 * scale, 0.35 * scale, 0.27 * scale, 12);
  g.rotateZ(Math.PI / 2);
  if (x !== 0 || y !== 0 || z !== 0) g.translate(x, y, z);
  return g;
}

function createWheelAlloyGeo(scale = 1, x = 0, y = 0, z = 0): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const hub = new THREE.CylinderGeometry(0.08 * scale, 0.08 * scale, 0.285 * scale, 8);
  hub.rotateZ(Math.PI / 2);
  parts.push(hub);

  const barrel = new THREE.CylinderGeometry(0.23 * scale, 0.23 * scale, 0.24 * scale, 10, 1, true);
  barrel.rotateZ(Math.PI / 2);
  parts.push(barrel);

  for (let i = 0; i < 5; i++) {
    const angle = (i * Math.PI * 2) / 5;
    const spoke = new THREE.BoxGeometry(0.28 * scale, 0.21 * scale, 0.045 * scale);
    spoke.translate(0, 0.11 * scale, 0);
    spoke.rotateX(angle);
    parts.push(spoke);
  }

  const merged = mergeSafe(parts);
  if (x !== 0 || y !== 0 || z !== 0) merged.translate(x, y, z);
  return merged;
}

function getSharedWheelAssets() {
  if (!_wheelTireGeo) {
    _wheelTireGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.27, 14);
    _wheelTireGeo.rotateZ(Math.PI / 2);
    _alloySpokeGeo = createWheelAlloyGeo(1);

    _wheelTireMat = new THREE.MeshLambertMaterial({ color: 0x14161b });
    _alloyRimMat = new THREE.MeshStandardMaterial({
      color: 0xdbe2ea,
      metalness: 0.9,
      roughness: 0.18,
      envMap: getSharedReflectionEnvMap(),
      envMapIntensity: 0.9,
    });
    _caliperMat = new THREE.MeshLambertMaterial({ color: 0xdc2626 });
  }

  return {
    tireGeo: _wheelTireGeo,
    alloyGeo: _alloySpokeGeo!,
    tireMat: _wheelTireMat!,
    alloyMat: _alloyRimMat!,
    caliperMat: _caliperMat!,
  };
}

function create5SpokeWheelMesh(): THREE.Mesh {
  const assets = getSharedWheelAssets();
  const wheel = new THREE.Mesh(assets.tireGeo, assets.tireMat);
  const alloy = new THREE.Mesh(assets.alloyGeo, assets.alloyMat);
  wheel.add(alloy);
  return wheel;
}

function createDualCornerBoxGeo(
  x: number,
  yFront: number,
  yRear: number,
  zFront: number,
  zRear: number,
  w: number,
  h: number,
  d: number
): THREE.BufferGeometry {
  return mergeSafe([
    boxAt(w, h, d, x, yFront, zFront),
    boxAt(w, h, d, x, yRear, zRear),
  ]);
}

function createDualBeamGeo(
  xOffset: number,
  y: number,
  zStart: number,
  beamLength: number,
  beamWidth: number
): THREE.BufferGeometry {
  const left = new THREE.PlaneGeometry(beamWidth, beamLength);
  left.rotateX(-Math.PI / 2);
  left.translate(-xOffset, y, zStart - beamLength * 0.5);

  const right = new THREE.PlaneGeometry(beamWidth, beamLength);
  right.rotateX(-Math.PI / 2);
  right.translate(xOffset, y, zStart - beamLength * 0.5);

  return mergeSafe([left, right]);
}

// ---------------------------------------------------------------------------
// Player Cars (6 Sculpted Silhouettes + Live Paint/Underglow + Energy Shield)
// ---------------------------------------------------------------------------

export function applyPlayerCarAppearance(
  rig: PlayerCarRig,
  cust: CarCustomization
): void {
  rig.paintMat.color.setHex(cust.paintHex);

  if (cust.finish === 'matte') {
    rig.paintMat.metalness = 0.14;
    rig.paintMat.roughness = 0.82;
    rig.paintMat.emissive.setHex(0x000000);
    rig.paintMat.emissiveIntensity = 0;
  } else if (cust.finish === 'neon') {
    rig.paintMat.metalness = 0.48;
    rig.paintMat.roughness = 0.22;
    rig.paintMat.emissive.setHex(cust.paintHex);
    rig.paintMat.emissiveIntensity = 0.48;
  } else {
    // metallic
    rig.paintMat.metalness = 0.86;
    rig.paintMat.roughness = 0.18;
    rig.paintMat.emissive.setHex(0x000000);
    rig.paintMat.emissiveIntensity = 0;
  }

  if (cust.underglowHex === 0x000000) {
    rig.underglow.visible = false;
  } else {
    rig.underglow.visible = true;
    rig.underglowMat.color.setHex(cust.underglowHex);
  }

  rig.flameMat.color.setHex(cust.nitroFlameHex);

  const showRimGlow = cust.rimGlowHex !== 0x000000;
  rig.rimGlowMat.color.setHex(showRimGlow ? cust.rimGlowHex : 0xffffff);
  for (let i = 0; i < rig.rimGlowMeshes.length; i++) {
    rig.rimGlowMeshes[i]!.visible = showRimGlow;
  }

  rig.sportSpoiler.visible = cust.spoiler === 'sport';
  rig.gtSpoiler.visible = cust.spoiler === 'gt';
}

export function createPlayerCarRig(
  carId: CarId = 'viper',
  initialCust?: CarCustomization
): PlayerCarRig {
  const carDef = getCarDef(carId);
  const cust: CarCustomization = initialCust ?? {
    paintHex: carDef.defaultPaint,
    finish: carDef.defaultFinish,
    spoiler: carDef.defaultSpoiler,
    underglowHex: carDef.defaultUnderglow,
    nitroFlameHex: carDef.defaultNitroFlame,
    rimGlowHex: carDef.defaultRimGlow,
  };

  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const hoodAnchor = new THREE.Object3D();
  hoodAnchor.position.set(
    0,
    carId === 'titan' ? 1.44 : carId === 'phantom' || carId === 'nova' ? 1.04 : 1.15,
    -0.15
  );
  bodyGroup.add(hoodAnchor);

  const envMap = getSharedReflectionEnvMap();

  // Dark contact shadow
  const shadowGeo = new THREE.PlaneGeometry(
    carId === 'kitsune' || carId === 'titan' ? 2.85 : carId === 'phantom' ? 2.95 : 2.55,
    4.95
  );
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: getShadowTexture(),
    transparent: true,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.set(0, 0.015, 0);
  group.add(contactShadow);

  // Tinted neon underglow quad
  const underglowGeo = new THREE.PlaneGeometry(2.75, 4.75);
  underglowGeo.rotateX(-Math.PI / 2);
  const underglowMat = new THREE.MeshBasicMaterial({
    color: cust.underglowHex === 0 ? 0xffffff : cust.underglowHex,
    map: getUnderglowTexture(),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.72,
  });
  const underglow = new THREE.Mesh(underglowGeo, underglowMat);
  underglow.position.set(0, 0.022, 0);
  underglow.visible = cust.underglowHex !== 0;
  group.add(underglow);

  // Materials
  const paintMat = new THREE.MeshStandardMaterial({
    color: cust.paintHex,
    metalness: 0.85,
    roughness: 0.2,
    envMap,
    envMapIntensity: 0.95,
  });
  const carbonMat = new THREE.MeshLambertMaterial({ color: 0x16181f });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x08101c,
    metalness: 0.92,
    roughness: 0.08,
    envMap,
    envMapIntensity: 1.0,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.94,
    roughness: 0.14,
    envMap,
    envMapIntensity: 0.95,
  });
  const headlightLedMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0x880814,
    emissive: 0xff1a2b,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  const paintParts: THREE.BufferGeometry[] = [];
  const carbonParts: THREE.BufferGeometry[] = [];
  const chromeParts: THREE.BufferGeometry[] = [];
  const glassParts: THREE.BufferGeometry[] = [];
  const headlightParts: THREE.BufferGeometry[] = [];
  const taillightParts: THREE.BufferGeometry[] = [];

  const profile = new THREE.Shape();
  const glassProfile = new THREE.Shape();
  let bodyWidth = 1.72;
  let glassWidth = 1.38;
  let wheelScale = 1.0;
  let wheelXFront = 0.92;
  let wheelXRear = 0.95;
  let exhaustY = 0.28;
  let spoilerY = 1.02;
  let spoilerZ = 1.92;
  let auraMesh: THREE.Mesh | null = null;

  if (carId === 'kitsune') {
    // Widebody Drift GT with flared fenders & front canards
    bodyWidth = 1.88;
    glassWidth = 1.42;
    wheelXFront = 1.0;
    wheelXRear = 1.03;
    spoilerY = 1.02;
    spoilerZ = 1.92;

    profile.moveTo(-2.16, 0.22);
    profile.lineTo(-1.82, 0.48);
    profile.lineTo(-0.82, 0.68);
    profile.lineTo(-0.18, 1.08);
    profile.lineTo(0.7, 1.05);
    profile.lineTo(1.58, 0.78);
    profile.lineTo(2.14, 0.72);
    profile.lineTo(2.16, 0.32);
    profile.lineTo(1.86, 0.2);
    profile.lineTo(-1.86, 0.2);
    profile.closePath();

    glassProfile.moveTo(-0.76, 0.7);
    glassProfile.lineTo(-0.16, 1.09);
    glassProfile.lineTo(0.65, 1.06);
    glassProfile.lineTo(1.22, 0.8);
    glassProfile.closePath();

    for (const side of [-1, 1] as const) {
      paintParts.push(boxAt(0.28, 0.38, 1.2, side * 1.03, 0.44, -1.28));
      paintParts.push(boxAt(0.32, 0.46, 1.38, side * 1.06, 0.5, 1.28));
      paintParts.push(boxAt(0.16, 0.08, 0.14, side * 1.03, 0.77, -0.56));
      carbonParts.push(boxAt(0.14, 0.14, 2.55, side * 1.05, 0.22, 0.02));
      carbonParts.push(boxAt(0.2, 0.12, 0.32, side * 1.04, 0.28, -2.02)); // canards
    }
    carbonParts.push(boxAt(2.12, 0.07, 0.42, 0, 0.18, -2.16));
    carbonParts.push(boxAt(1.88, 0.16, 0.32, 0, 0.24, 2.16));
  } else if (carId === 'titan') {
    // Heavy Armored Cyber-SUV Shield Rig
    bodyWidth = 1.94;
    glassWidth = 1.62;
    wheelScale = 1.18;
    wheelXFront = 1.02;
    wheelXRear = 1.04;
    exhaustY = 0.36;
    spoilerY = 1.48;
    spoilerZ = 1.88;

    profile.moveTo(-2.14, 0.34);
    profile.lineTo(-2.0, 0.78);
    profile.lineTo(-0.98, 0.96);
    profile.lineTo(-0.46, 1.5);
    profile.lineTo(1.56, 1.48);
    profile.lineTo(2.08, 0.98);
    profile.lineTo(2.14, 0.42);
    profile.lineTo(1.86, 0.32);
    profile.lineTo(-1.86, 0.32);
    profile.closePath();

    glassProfile.moveTo(-0.9, 0.97);
    glassProfile.lineTo(-0.42, 1.51);
    glassProfile.lineTo(1.48, 1.49);
    glassProfile.lineTo(1.94, 1.0);
    glassProfile.closePath();

    chromeParts.push(boxAt(1.86, 0.12, 0.16, 0, 0.56, -2.28));
    chromeParts.push(boxAt(0.11, 0.38, 0.14, -0.58, 0.46, -2.28));
    chromeParts.push(boxAt(0.11, 0.38, 0.14, 0.58, 0.46, -2.28));
    carbonParts.push(boxAt(1.5, 0.16, 0.44, 0, 1.6, -0.18));
    headlightParts.push(boxAt(1.26, 0.08, 0.08, 0, 1.6, -0.41));

    for (const side of [-1, 1] as const) {
      paintParts.push(boxAt(0.24, 0.44, 1.15, side * 1.0, 0.62, -1.28));
      paintParts.push(boxAt(0.26, 0.48, 1.28, side * 1.02, 0.66, 1.28));
      paintParts.push(boxAt(0.16, 0.12, 0.16, side * 1.06, 1.02, -0.62));
      carbonParts.push(boxAt(0.14, 0.14, 2.45, side * 1.06, 0.34, 0.02));
    }
    carbonParts.push(boxAt(2.06, 0.12, 0.32, 0, 0.3, -2.14));
    carbonParts.push(boxAt(1.94, 0.2, 0.28, 0, 0.34, 2.14));
  } else if (carId === 'phantom') {
    // True Open-Wheel F1 Racer! Narrow monocoque nose, wide front wing, sidepods, cockpit halo & airbox
    bodyWidth = 0.72;
    glassWidth = 0.58;
    wheelScale = 1.06;
    wheelXFront = 1.12;
    wheelXRear = 1.14;
    exhaustY = 0.32;
    spoilerY = 1.04;
    spoilerZ = 2.02;

    profile.moveTo(-2.36, 0.2);
    profile.lineTo(-1.35, 0.46);
    profile.lineTo(-0.55, 0.58);
    profile.lineTo(0.1, 0.62);
    profile.lineTo(0.42, 1.06); // tall airbox intake
    profile.lineTo(1.55, 0.78);
    profile.lineTo(2.05, 0.52);
    profile.lineTo(2.05, 0.2);
    profile.closePath();

    glassProfile.moveTo(-0.55, 0.58);
    glassProfile.lineTo(-0.22, 0.86);
    glassProfile.lineTo(0.24, 0.86);
    glassProfile.lineTo(0.32, 0.62);
    glassProfile.closePath();

    // Wide sculpted F1 front wing + endplates
    carbonParts.push(boxAt(2.38, 0.07, 0.48, 0, 0.16, -2.28));
    carbonParts.push(boxAt(0.08, 0.26, 0.52, -1.19, 0.26, -2.28));
    carbonParts.push(boxAt(0.08, 0.26, 0.52, 1.19, 0.26, -2.28));
    // Floor plank & suspension wishbones connecting open wheels
    carbonParts.push(boxAt(1.82, 0.06, 2.35, 0, 0.15, 0.22));
    for (const side of [-1, 1] as const) {
      // Sculpted sidepods
      paintParts.push(boxAt(0.48, 0.36, 1.65, side * 0.62, 0.36, 0.25));
      carbonParts.push(boxAt(0.44, 0.26, 0.12, side * 0.62, 0.36, -0.58));
      // Open-wheel suspension arms
      carbonParts.push(boxAt(0.72, 0.06, 0.12, side * 0.72, 0.36, -1.3));
      carbonParts.push(boxAt(0.72, 0.06, 0.12, side * 0.72, 0.36, 1.3));
      // Halo pillar
      chromeParts.push(boxAt(0.07, 0.07, 0.62, side * 0.28, 0.84, -0.1));
    }
    chromeParts.push(boxAt(0.62, 0.07, 0.08, 0, 0.84, -0.38)); // front halo arch
    carbonParts.push(boxAt(1.0, 0.14, 0.3, 0, 0.22, 2.1));
  } else if (carId === 'nova') {
    // Ultimate Hypercar Wedge with dorsal shark fin & pulsing neon aura ring
    bodyWidth = 1.88;
    glassWidth = 1.24;
    wheelXFront = 0.98;
    wheelXRear = 1.01;
    spoilerY = 1.08;
    spoilerZ = 1.98;

    profile.moveTo(-2.28, 0.18);
    profile.lineTo(-1.78, 0.4);
    profile.lineTo(-0.88, 0.56);
    profile.lineTo(-0.18, 0.98);
    profile.lineTo(0.6, 0.96);
    profile.lineTo(1.7, 0.66);
    profile.lineTo(2.24, 0.64);
    profile.lineTo(2.26, 0.3);
    profile.lineTo(1.92, 0.18);
    profile.lineTo(-1.92, 0.18);
    profile.closePath();

    glassProfile.moveTo(-0.8, 0.58);
    glassProfile.lineTo(-0.18, 1.0);
    glassProfile.lineTo(0.56, 0.98);
    glassProfile.lineTo(1.18, 0.72);
    glassProfile.closePath();

    // Central Le Mans dorsal shark fin
    paintParts.push(boxAt(0.08, 0.38, 1.52, 0, 1.02, 1.22));
    for (const side of [-1, 1] as const) {
      paintParts.push(boxAt(0.24, 0.34, 1.22, side * 0.98, 0.4, -1.3));
      paintParts.push(boxAt(0.28, 0.4, 1.35, side * 1.0, 0.46, 1.28));
      carbonParts.push(boxAt(0.14, 0.12, 2.65, side * 1.02, 0.19, 0.02));
    }
    carbonParts.push(boxAt(2.12, 0.07, 0.42, 0, 0.17, -2.22));
    carbonParts.push(boxAt(1.88, 0.16, 0.34, 0, 0.22, 2.2));

    // Signature Nova Hypercar neon ground aura ring
    const auraGeo = new THREE.RingGeometry(1.78, 2.18, 32);
    auraGeo.rotateX(-Math.PI / 2);
    auraGeo.scale(0.86, 1, 1.34);
    const auraMat = new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    auraMesh = new THREE.Mesh(auraGeo, auraMat);
    auraMesh.position.set(0, 0.03, 0);
    group.add(auraMesh);
  } else {
    // 'viper' — Starter Sport Coupe
    spoilerY = 1.02;
    spoilerZ = 1.92;

    profile.moveTo(-2.18, 0.24);
    profile.lineTo(-1.82, 0.46);
    profile.lineTo(-0.85, 0.66);
    profile.lineTo(-0.22, 1.07);
    profile.lineTo(0.68, 1.05);
    profile.lineTo(1.56, 0.78);
    profile.lineTo(2.14, 0.74);
    profile.lineTo(2.18, 0.34);
    profile.lineTo(1.88, 0.2);
    profile.lineTo(-1.88, 0.2);
    profile.closePath();

    glassProfile.moveTo(-0.78, 0.68);
    glassProfile.lineTo(-0.2, 1.08);
    glassProfile.lineTo(0.62, 1.05);
    glassProfile.lineTo(1.18, 0.8);
    glassProfile.closePath();

    for (const side of [-1, 1] as const) {
      paintParts.push(boxAt(0.22, 0.34, 1.1, side * 0.91, 0.44, -1.28));
      paintParts.push(boxAt(0.26, 0.42, 1.28, side * 0.93, 0.5, 1.28));
      paintParts.push(boxAt(0.16, 0.08, 0.14, side * 0.98, 0.77, -0.56));
      carbonParts.push(boxAt(0.12, 0.12, 2.55, side * 0.97, 0.22, 0.02));
      carbonParts.push(boxAt(0.08, 0.24, 0.58, side * 0.96, 0.46, 0.52));
      carbonParts.push(boxAt(0.16, 0.05, 0.06, side * 0.88, 0.74, -0.58));
    }
    carbonParts.push(boxAt(1.98, 0.07, 0.36, 0, 0.19, -2.14));
    carbonParts.push(boxAt(1.76, 0.16, 0.32, 0, 0.24, 2.16));
  }

  const bodyGeo = new THREE.ExtrudeGeometry(profile, {
    depth: bodyWidth,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  bodyGeo.translate(0, 0, -bodyWidth * 0.5);
  bodyGeo.rotateY(-Math.PI / 2);
  paintParts.unshift(bodyGeo);
  bodyGroup.add(new THREE.Mesh(mergeSafe(paintParts), paintMat));

  const glassGeo = new THREE.ExtrudeGeometry(glassProfile, {
    depth: glassWidth,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 1,
  });
  glassGeo.translate(0, 0, -glassWidth * 0.5);
  glassGeo.rotateY(-Math.PI / 2);
  glassParts.push(glassGeo);
  bodyGroup.add(new THREE.Mesh(mergeSafe(glassParts), glassMat));

  bodyGroup.add(new THREE.Mesh(mergeSafe(carbonParts), carbonMat));

  // Toggleable Spoilers (Sport lip vs GT Wing) for instant zero-rebuild customization!
  const sportGeo = mergeSafe([
    boxAt(1.9, 0.06, 0.3, 0, spoilerY, spoilerZ, -0.06),
    boxAt(0.06, 0.24, 0.2, -0.56, spoilerY - 0.13, spoilerZ - 0.04),
    boxAt(0.06, 0.24, 0.2, 0.56, spoilerY - 0.13, spoilerZ - 0.04),
  ]);
  const sportSpoiler = new THREE.Mesh(sportGeo, carbonMat);
  bodyGroup.add(sportSpoiler);

  const gtGeo = mergeSafe([
    boxAt(2.22, 0.07, 0.42, 0, spoilerY + 0.26, spoilerZ + 0.06, -0.1),
    boxAt(0.05, 0.4, 0.54, -1.1, spoilerY + 0.24, spoilerZ + 0.06),
    boxAt(0.05, 0.4, 0.54, 1.1, spoilerY + 0.24, spoilerZ + 0.06),
    boxAt(0.07, 0.48, 0.24, -0.56, spoilerY + 0.02, spoilerZ - 0.02),
    boxAt(0.07, 0.48, 0.24, 0.56, spoilerY + 0.02, spoilerZ - 0.02),
  ]);
  const gtSpoiler = new THREE.Mesh(gtGeo, carbonMat);
  bodyGroup.add(gtSpoiler);

  // Headlights & Road Light Projection Cones
  const headY = carId === 'titan' ? 0.68 : 0.42;
  const headX = carId === 'phantom' ? 0.28 : 0.64;
  headlightParts.push(boxAt(0.36, 0.08, 0.1, -headX, headY, -2.2));
  headlightParts.push(boxAt(0.36, 0.08, 0.1, headX, headY, -2.2));
  bodyGroup.add(new THREE.Mesh(mergeSafe(headlightParts), headlightLedMat));

  const beamGeo = createDualBeamGeo(0.66, 0.04, -2.25, 16, 2.3);
  const beamMat = new THREE.MeshBasicMaterial({
    map: getHeadlightBeamTexture(),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.52,
  });
  bodyGroup.add(new THREE.Mesh(beamGeo, beamMat));

  // Taillights (brakeLightMat)
  const tailY = carId === 'titan' ? 0.86 : 0.56;
  const tailW = carId === 'phantom' ? 0.72 : 1.76;
  taillightParts.push(boxAt(tailW, 0.08, 0.08, 0, tailY, carId === 'phantom' ? 2.08 : 2.22));
  if (carId !== 'phantom') {
    taillightParts.push(boxAt(0.36, 0.14, 0.08, -0.68, tailY, 2.23));
    taillightParts.push(boxAt(0.36, 0.14, 0.08, 0.68, tailY, 2.23));
  }
  bodyGroup.add(new THREE.Mesh(mergeSafe(taillightParts), brakeLightMat));

  // Exhausts + Customizable Nitro Flame Cones
  const pipeX = carId === 'phantom' ? 0.2 : 0.42;
  const pipeZ = carId === 'phantom' ? 2.06 : 2.2;
  for (const side of [-1, 1] as const) {
    const pipe = new THREE.CylinderGeometry(0.095, 0.115, 0.22, 8);
    pipe.rotateX(Math.PI / 2);
    pipe.translate(side * pipeX, exhaustY, pipeZ);
    chromeParts.push(pipe);
  }
  bodyGroup.add(new THREE.Mesh(mergeSafe(chromeParts), chromeMat));

  const flameGeo = new THREE.ConeGeometry(0.16, 1.55, 8);
  flameGeo.translate(0, 0.775, 0);
  flameGeo.rotateX(Math.PI / 2);

  const flameMat = new THREE.MeshBasicMaterial({
    color: cust.nitroFlameHex,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const leftFlame = new THREE.Mesh(flameGeo, flameMat);
  leftFlame.position.set(-pipeX, exhaustY, pipeZ + 0.04);
  leftFlame.visible = false;
  bodyGroup.add(leftFlame);

  const rightFlame = new THREE.Mesh(flameGeo, flameMat);
  rightFlame.position.set(pipeX, exhaustY, pipeZ + 0.04);
  rightFlame.visible = false;
  bodyGroup.add(rightFlame);

  // 4 Animated 5-Spoke Alloy Wheels + Glowing Rim Rings + Calipers
  const wheelAssets = getSharedWheelAssets();
  const rimGlowGeo = new THREE.TorusGeometry(0.25, 0.032, 6, 14);
  rimGlowGeo.rotateY(Math.PI / 2);
  const rimGlowMat = new THREE.MeshBasicMaterial({ color: cust.rimGlowHex || 0x00f0ff });
  const rimGlowMeshes: THREE.Mesh[] = [];

  const wheels: THREE.Mesh[] = [];
  const frontWheels: THREE.Mesh[] = [];
  const caliperParts: THREE.BufferGeometry[] = [];

  const wheelPositions: Array<{ x: number; z: number; isFront: boolean }> = [
    { x: -wheelXFront, z: -1.3, isFront: true },
    { x: wheelXFront, z: -1.3, isFront: true },
    { x: -wheelXRear, z: 1.3, isFront: false },
    { x: wheelXRear, z: 1.3, isFront: false },
  ];

  const wheelY = 0.35 * wheelScale;
  for (const wp of wheelPositions) {
    const wheel = create5SpokeWheelMesh();
    wheel.position.set(wp.x, wheelY, wp.z);
    if (wheelScale !== 1) {
      wheel.scale.setScalar(wheelScale);
    }
    const rimRing = new THREE.Mesh(rimGlowGeo, rimGlowMat);
    rimRing.position.x = wp.x > 0 ? 0.14 : -0.14;
    wheel.add(rimRing);
    rimGlowMeshes.push(rimRing);

    bodyGroup.add(wheel);
    wheels.push(wheel);
    if (wp.isFront) {
      frontWheels.push(wheel);
    }

    caliperParts.push(
      boxAt(0.14, 0.18, 0.14, wp.x * 0.86, wheelY + 0.01, wp.z + (wp.isFront ? 0.14 : -0.14))
    );
  }
  bodyGroup.add(new THREE.Mesh(mergeSafe(caliperParts), wheelAssets.caliperMat));

  // Translucent cyan energy shield dome (hidden by default)
  const shieldGeo = new THREE.SphereGeometry(1, 16, 12);
  shieldGeo.scale(1.52, 0.96, 2.8);
  const shieldMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.26,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
  shieldMesh.position.set(0, 0.65, 0);
  shieldMesh.visible = false;
  group.add(shieldMesh);

  const rig: PlayerCarRig = {
    group,
    bodyGroup,
    wheels,
    frontWheels,
    leftFlame,
    rightFlame,
    flameMat,
    underglow,
    underglowMat,
    rimGlowMeshes,
    rimGlowMat,
    sportSpoiler,
    gtSpoiler,
    auraMesh,
    paintMat,
    brakeLightMat,
    shieldMesh,
    hoodAnchor,
  };
  applyPlayerCarAppearance(rig, cust);
  return rig;
}

// ---------------------------------------------------------------------------
// Realistic Traffic Vehicles (Cached Merged Geometries per TrafficKind)
// ---------------------------------------------------------------------------

interface CachedTrafficGeos {
  shadowGeo: THREE.BufferGeometry;
  paintGeo: THREE.BufferGeometry;
  darkGeo: THREE.BufferGeometry;
  glassGeo: THREE.BufferGeometry;
  chromeGeo: THREE.BufferGeometry;
  headlightGeo: THREE.BufferGeometry;
  taillightGeo: THREE.BufferGeometry;
  leftBlinkerGeo: THREE.BufferGeometry;
  rightBlinkerGeo: THREE.BufferGeometry;
  highBeamGeo: THREE.BufferGeometry;
  trailerGeo: THREE.BufferGeometry | null;
  chevronGeo: THREE.BufferGeometry | null;
  busWindowGeo: THREE.BufferGeometry | null;
  destLedGeo: THREE.BufferGeometry | null;
}

const _trafficGeoCache: Partial<Record<TrafficKind, CachedTrafficGeos>> = {};

let _trafficShadowMat: THREE.MeshBasicMaterial | null = null;
let _trafficGlassMat: THREE.MeshLambertMaterial | null = null;
let _trafficDarkMat: THREE.MeshLambertMaterial | null = null;
let _trafficChromeMat: THREE.MeshLambertMaterial | null = null;
let _trafficTrailerMat: THREE.MeshLambertMaterial | null = null;
let _taillightMat: THREE.MeshBasicMaterial | null = null;
let _headlightMat: THREE.MeshBasicMaterial | null = null;
let _blinkerMat: THREE.MeshBasicMaterial | null = null;
let _highBeamMat: THREE.MeshBasicMaterial | null = null;
let _busWindowMat: THREE.MeshBasicMaterial | null = null;
let _chevronMat: THREE.MeshBasicMaterial | null = null;
const _trafficPaintCache = new Map<number, THREE.MeshLambertMaterial>();

export function getSharedTrafficPaintMaterial(hex: number): THREE.MeshLambertMaterial {
  let mat = _trafficPaintCache.get(hex);
  if (!mat) {
    mat = new THREE.MeshLambertMaterial({ color: hex });
    _trafficPaintCache.set(hex, mat);
  }
  return mat;
}

function getTrafficSharedMats() {
  if (!_trafficShadowMat) {
    _trafficShadowMat = new THREE.MeshBasicMaterial({
      map: getShadowTexture(),
      transparent: true,
      depthWrite: false,
    });
    _trafficGlassMat = new THREE.MeshLambertMaterial({ color: 0x0b1628 });
    _trafficDarkMat = new THREE.MeshLambertMaterial({ color: 0x16181f });
    _trafficChromeMat = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });
    _trafficTrailerMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
    _taillightMat = new THREE.MeshBasicMaterial({ color: 0xff1e42 });
    _headlightMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
    _blinkerMat = new THREE.MeshBasicMaterial({ color: 0xffa500 });
    _highBeamMat = new THREE.MeshBasicMaterial({
      map: getHeadlightBeamTexture(),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.62,
    });
    _busWindowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    _chevronMat = new THREE.MeshBasicMaterial({ map: getChevronTexture() });
  }
  return {
    shadowMat: _trafficShadowMat,
    glassMat: _trafficGlassMat!,
    darkMat: _trafficDarkMat!,
    chromeMat: _trafficChromeMat!,
    trailerMat: _trafficTrailerMat!,
    taillightMat: _taillightMat!,
    headlightMat: _headlightMat!,
    blinkerMat: _blinkerMat!,
    highBeamMat: _highBeamMat!,
    busWindowMat: _busWindowMat!,
    chevronMat: _chevronMat!,
  };
}

function getCachedTrafficGeos(kind: TrafficKind): CachedTrafficGeos {
  const cached = _trafficGeoCache[kind];
  if (cached) return cached;

  const spec = TRAFFIC_SPECS[kind];
  const shadowGeo = new THREE.PlaneGeometry(spec.halfWidth * 2.45, spec.halfLength * 2.25);
  shadowGeo.rotateX(-Math.PI / 2);
  shadowGeo.translate(0, 0.015, 0);

  const paintParts: THREE.BufferGeometry[] = [];
  const darkParts: THREE.BufferGeometry[] = [];
  const glassParts: THREE.BufferGeometry[] = [];
  const chromeParts: THREE.BufferGeometry[] = [];
  const headlightParts: THREE.BufferGeometry[] = [];
  const taillightParts: THREE.BufferGeometry[] = [];

  let trailerGeo: THREE.BufferGeometry | null = null;
  let chevronGeo: THREE.BufferGeometry | null = null;
  let busWindowGeo: THREE.BufferGeometry | null = null;
  let destLedGeo: THREE.BufferGeometry | null = null;

  let blinkerX = spec.halfWidth - 0.12;
  let blinkerYFront = 0.48;
  let blinkerYRear = 0.56;
  let blinkerZFront = -spec.halfLength + 0.04;
  let blinkerZRear = spec.halfLength - 0.04;
  let beamX = spec.halfWidth * 0.65;

  if (kind === 'sedan') {
    const s = new THREE.Shape();
    s.moveTo(-2.08, 0.24);
    s.lineTo(-1.92, 0.56);
    s.lineTo(-0.92, 0.72);
    s.lineTo(-0.35, 1.24);
    s.lineTo(0.75, 1.24);
    s.lineTo(1.52, 0.8);
    s.lineTo(2.06, 0.74);
    s.lineTo(2.08, 0.28);
    s.closePath();

    const bodyGeo = new THREE.ExtrudeGeometry(s, {
      depth: 1.66,
      bevelEnabled: true,
      bevelThickness: 0.07,
      bevelSize: 0.05,
      bevelSegments: 1,
    });
    bodyGeo.translate(0, 0, -0.83);
    bodyGeo.rotateY(-Math.PI / 2);
    paintParts.push(bodyGeo);

    glassParts.push(boxAt(1.42, 0.44, 1.85, 0, 1.0, 0.15));
    darkParts.push(boxAt(0.9, 0.22, 0.08, 0, 0.42, -2.1));

    for (const side of [-1, 1] as const) {
      headlightParts.push(boxAt(0.32, 0.1, 0.08, side * 0.64, 0.48, -2.1));
      taillightParts.push(boxAt(0.38, 0.12, 0.08, side * 0.6, 0.62, 2.1));
    }
    for (const wx of [-0.84, 0.84]) {
      for (const wz of [-1.26, 1.26]) {
        darkParts.push(createWheelTireGeo(0.95, wx, 0.34, wz));
        chromeParts.push(createWheelAlloyGeo(0.95, wx, 0.34, wz));
      }
    }

    blinkerX = 0.82;
    blinkerYFront = 0.48;
    blinkerYRear = 0.62;
    blinkerZFront = -2.1;
    blinkerZRear = 2.1;
    beamX = 0.64;
  } else if (kind === 'suv') {
    const s = new THREE.Shape();
    s.moveTo(-2.32, 0.32);
    s.lineTo(-2.15, 0.78);
    s.lineTo(-1.05, 0.92);
    s.lineTo(-0.55, 1.62);
    s.lineTo(1.85, 1.62);
    s.lineTo(2.28, 0.96);
    s.lineTo(2.32, 0.34);
    s.closePath();

    const bodyGeo = new THREE.ExtrudeGeometry(s, {
      depth: 1.86,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 1,
    });
    bodyGeo.translate(0, 0, -0.93);
    bodyGeo.rotateY(-Math.PI / 2);
    paintParts.push(bodyGeo);

    glassParts.push(boxAt(1.68, 0.56, 2.65, 0, 1.3, 0.42));
    darkParts.push(boxAt(1.0, 0.26, 0.08, 0, 0.62, -2.35));

    for (const side of [-1, 1] as const) {
      chromeParts.push(boxAt(0.08, 0.07, 2.2, side * 0.68, 1.72, 0.5));
      headlightParts.push(boxAt(0.36, 0.14, 0.08, side * 0.7, 0.66, -2.35));
      taillightParts.push(boxAt(0.38, 0.18, 0.08, side * 0.72, 0.88, 2.35));
    }
    for (const wx of [-0.94, 0.94]) {
      for (const wz of [-1.42, 1.42]) {
        darkParts.push(createWheelTireGeo(1.12, wx, 0.39, wz));
        chromeParts.push(createWheelAlloyGeo(1.12, wx, 0.39, wz));
      }
    }

    blinkerX = 0.92;
    blinkerYFront = 0.66;
    blinkerYRear = 0.88;
    blinkerZFront = -2.35;
    blinkerZRear = 2.35;
    beamX = 0.7;
  } else if (kind === 'truck') {
    paintParts.push(boxAt(2.14, 1.75, 1.95, 0, 1.24, -2.55));
    glassParts.push(boxAt(1.88, 0.72, 0.12, 0, 1.56, -3.52));
    chromeParts.push(boxAt(2.2, 0.28, 0.22, 0, 0.44, -3.55));

    trailerGeo = boxAt(2.3, 2.25, 5.15, 0, 1.66, 0.98);
    chevronGeo = boxAt(2.24, 0.26, 0.08, 0, 0.72, 3.58);
    headlightParts.push(boxAt(0.42, 0.18, 0.06, 0, 0.46, 3.58));

    for (const side of [-1, 1] as const) {
      darkParts.push(boxAt(0.14, 0.34, 0.12, side * 1.18, 1.54, -3.15));
      headlightParts.push(boxAt(0.32, 0.18, 0.08, side * 0.78, 0.62, -3.56));
      taillightParts.push(boxAt(0.32, 0.22, 0.08, side * 0.92, 0.98, 3.58));
    }
    for (const wx of [-1.02, 1.02]) {
      for (const wz of [-2.45, 1.25, 2.35]) {
        darkParts.push(createWheelTireGeo(1.18, wx, 0.41, wz));
        chromeParts.push(createWheelAlloyGeo(1.18, wx, 0.41, wz));
      }
    }

    blinkerX = 1.04;
    blinkerYFront = 0.62;
    blinkerYRear = 0.98;
    blinkerZFront = -3.57;
    blinkerZRear = 3.59;
    beamX = 0.78;
  } else {
    // Bus
    paintParts.push(boxAt(2.36, 2.35, 8.65, 0, 1.55, 0));
    darkParts.push(boxAt(2.4, 0.45, 8.7, 0, 0.6, 0));
    glassParts.push(boxAt(2.14, 1.25, 0.12, 0, 1.78, -4.33));
    destLedGeo = boxAt(1.35, 0.22, 0.08, 0, 2.54, -4.34);

    const winParts: THREE.BufferGeometry[] = [];
    for (const side of [-1, 1] as const) {
      winParts.push(boxAt(0.08, 0.78, 7.6, side * 1.18, 1.88, 0.1));
      headlightParts.push(boxAt(0.36, 0.18, 0.08, side * 0.82, 0.72, -4.36));
      taillightParts.push(boxAt(0.28, 0.65, 0.08, side * 0.96, 1.05, 4.35));
    }
    busWindowGeo = mergeSafe(winParts);

    for (const az of [-2.0, 0.6, 2.6]) {
      chromeParts.push(boxAt(1.35, 0.24, 1.15, 0, 2.84, az));
    }
    for (const wx of [-1.06, 1.06]) {
      for (const wz of [-2.85, 1.95, 3.05]) {
        darkParts.push(createWheelTireGeo(1.18, wx, 0.41, wz));
        chromeParts.push(createWheelAlloyGeo(1.18, wx, 0.41, wz));
      }
    }

    blinkerX = 1.08;
    blinkerYFront = 0.72;
    blinkerYRear = 1.48;
    blinkerZFront = -4.37;
    blinkerZRear = 4.36;
    beamX = 0.82;
  }

  const built: CachedTrafficGeos = {
    shadowGeo,
    paintGeo: mergeSafe(paintParts),
    darkGeo: mergeSafe(darkParts),
    glassGeo: mergeSafe(glassParts),
    chromeGeo: mergeSafe(chromeParts),
    headlightGeo: mergeSafe(headlightParts),
    taillightGeo: mergeSafe(taillightParts),
    leftBlinkerGeo: createDualCornerBoxGeo(
      -blinkerX,
      blinkerYFront,
      blinkerYRear,
      blinkerZFront,
      blinkerZRear,
      0.2,
      0.16,
      0.1
    ),
    rightBlinkerGeo: createDualCornerBoxGeo(
      blinkerX,
      blinkerYFront,
      blinkerYRear,
      blinkerZFront,
      blinkerZRear,
      0.2,
      0.16,
      0.1
    ),
    highBeamGeo: createDualBeamGeo(beamX, 0.05, blinkerZFront - 0.05, 13, 2.1),
    trailerGeo,
    chevronGeo,
    busWindowGeo,
    destLedGeo,
  };

  _trafficGeoCache[kind] = built;
  return built;
}

export function createTrafficMesh(kind: TrafficKind): TrafficMeshRig {
  const group = new THREE.Group();
  const geos = getCachedTrafficGeos(kind);
  const mats = getTrafficSharedMats();

  const bodyMesh = new THREE.Mesh(geos.paintGeo, getSharedTrafficPaintMaterial(0x475569));

  group.add(new THREE.Mesh(geos.shadowGeo, mats.shadowMat));
  group.add(bodyMesh);
  group.add(new THREE.Mesh(geos.darkGeo, mats.darkMat));
  group.add(new THREE.Mesh(geos.glassGeo, mats.glassMat));
  group.add(new THREE.Mesh(geos.chromeGeo, mats.chromeMat));
  group.add(new THREE.Mesh(geos.headlightGeo, mats.headlightMat));
  group.add(new THREE.Mesh(geos.taillightGeo, mats.taillightMat));

  if (geos.trailerGeo) {
    group.add(new THREE.Mesh(geos.trailerGeo, mats.trailerMat));
  }
  if (geos.chevronGeo) {
    group.add(new THREE.Mesh(geos.chevronGeo, mats.chevronMat));
  }
  if (geos.busWindowGeo) {
    group.add(new THREE.Mesh(geos.busWindowGeo, mats.busWindowMat));
  }
  if (geos.destLedGeo) {
    group.add(new THREE.Mesh(geos.destLedGeo, mats.blinkerMat));
  }

  const leftBlinker = new THREE.Mesh(geos.leftBlinkerGeo, mats.blinkerMat);
  leftBlinker.visible = false;
  group.add(leftBlinker);

  const rightBlinker = new THREE.Mesh(geos.rightBlinkerGeo, mats.blinkerMat);
  rightBlinker.visible = false;
  group.add(rightBlinker);

  const highBeamCones = new THREE.Mesh(geos.highBeamGeo, mats.highBeamMat);
  highBeamCones.visible = false;
  group.add(highBeamCones);

  return {
    group,
    leftBlinker,
    rightBlinker,
    highBeamCones,
    bodyMesh,
  };
}

// ---------------------------------------------------------------------------
// Pickups (Instanced Coins & Pooled Power-Ups)
// ---------------------------------------------------------------------------

let _coinRimGeo: THREE.CylinderGeometry | null = null;
let _coinCoreGeo: THREE.OctahedronGeometry | null = null;
let _coinRimMat: THREE.MeshLambertMaterial | null = null;
let _coinCoreMat: THREE.MeshBasicMaterial | null = null;

export function getCoinInstancedAssets(): {
  rimGeo: THREE.CylinderGeometry;
  coreGeo: THREE.OctahedronGeometry;
  rimMat: THREE.MeshLambertMaterial;
  coreMat: THREE.MeshBasicMaterial;
} {
  if (!_coinRimGeo) {
    _coinRimGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.14, 10);
    _coinRimGeo.rotateX(Math.PI / 2);
    _coinCoreGeo = new THREE.OctahedronGeometry(0.26, 0);
    _coinRimMat = new THREE.MeshLambertMaterial({
      color: 0xfbbf24,
      emissive: 0x996500,
    });
    _coinCoreMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  }
  return {
    rimGeo: _coinRimGeo,
    coreGeo: _coinCoreGeo!,
    rimMat: _coinRimMat!,
    coreMat: _coinCoreMat!,
  };
}

export function createCoinMesh(): THREE.Group {
  const assets = getCoinInstancedAssets();
  const group = new THREE.Group();
  const rim = new THREE.Mesh(assets.rimGeo, assets.rimMat);
  rim.position.y = 0.85;
  group.add(rim);

  const core = new THREE.Mesh(assets.coreGeo, assets.coreMat);
  core.position.y = 0.85;
  group.add(core);

  return group;
}

let _nitroBodyGeo: THREE.CylinderGeometry | null = null;
let _nitroCapGeo: THREE.CylinderGeometry | null = null;
let _nitroRingGeo: THREE.TorusGeometry | null = null;
let _nitroCoreMat: THREE.MeshBasicMaterial | null = null;
let _nitroCapMat: THREE.MeshBasicMaterial | null = null;

export function createNitroCellMesh(): THREE.Group {
  if (!_nitroBodyGeo) {
    _nitroBodyGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.88, 8);
    _nitroCapGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.14, 8);
    _nitroRingGeo = new THREE.TorusGeometry(0.46, 0.05, 6, 12);
    _nitroCoreMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    _nitroCapMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  }

  const group = new THREE.Group();
  const core = new THREE.Mesh(_nitroBodyGeo, _nitroCoreMat!);
  core.position.y = 0.95;
  core.rotation.z = 0.25;
  group.add(core);

  const topCap = new THREE.Mesh(_nitroCapGeo!, _nitroCapMat!);
  topCap.position.set(-0.11, 1.38, 0);
  topCap.rotation.z = 0.25;
  group.add(topCap);

  const botCap = new THREE.Mesh(_nitroCapGeo!, _nitroCapMat!);
  botCap.position.set(0.11, 0.52, 0);
  botCap.rotation.z = 0.25;
  group.add(botCap);

  const ring = new THREE.Mesh(_nitroRingGeo!, _nitroCapMat!);
  ring.position.y = 0.95;
  ring.rotation.x = Math.PI / 2;
  group.add(ring);

  return group;
}

let _magnetBodyGeo: THREE.BufferGeometry | null = null;
let _magnetTipsGeo: THREE.BufferGeometry | null = null;
let _magnetRedMat: THREE.MeshStandardMaterial | null = null;
let _magnetTipMat: THREE.MeshBasicMaterial | null = null;

export function createMagnetMesh(): THREE.Group {
  if (!_magnetBodyGeo) {
    _magnetBodyGeo = mergeSafe([
      boxAt(0.22, 0.65, 0.22, -0.34, 0.92, 0),
      boxAt(0.22, 0.65, 0.22, 0.34, 0.92, 0),
      boxAt(0.9, 0.22, 0.22, 0, 0.52, 0),
    ]);
    _magnetTipsGeo = mergeSafe([
      boxAt(0.24, 0.22, 0.24, -0.34, 1.34, 0),
      boxAt(0.24, 0.22, 0.24, 0.34, 1.34, 0),
    ]);
    _magnetRedMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      metalness: 0.72,
      roughness: 0.26,
      envMap: getSharedReflectionEnvMap(),
      envMapIntensity: 0.85,
    });
    _magnetTipMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  }

  const group = new THREE.Group();
  group.add(new THREE.Mesh(_magnetBodyGeo, _magnetRedMat!));
  group.add(new THREE.Mesh(_magnetTipsGeo!, _magnetTipMat!));
  return group;
}

let _shieldCoreGeo: THREE.OctahedronGeometry | null = null;
let _shieldShellGeo: THREE.IcosahedronGeometry | null = null;
let _shieldRingGeo: THREE.TorusGeometry | null = null;
let _shieldCoreMat: THREE.MeshBasicMaterial | null = null;
let _shieldShellMat: THREE.MeshBasicMaterial | null = null;

export function createShieldMesh(): THREE.Group {
  if (!_shieldCoreGeo) {
    _shieldCoreGeo = new THREE.OctahedronGeometry(0.36, 0);
    _shieldShellGeo = new THREE.IcosahedronGeometry(0.58, 0);
    _shieldRingGeo = new THREE.TorusGeometry(0.64, 0.05, 6, 14);
    _shieldCoreMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    _shieldShellMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
  }

  const group = new THREE.Group();
  const core = new THREE.Mesh(_shieldCoreGeo, _shieldCoreMat!);
  core.position.y = 0.95;
  group.add(core);

  const shell = new THREE.Mesh(_shieldShellGeo!, _shieldShellMat!);
  shell.position.y = 0.95;
  group.add(shell);

  const ring = new THREE.Mesh(_shieldRingGeo!, _shieldCoreMat!);
  ring.position.y = 0.95;
  ring.rotation.x = Math.PI / 3;
  group.add(ring);

  return group;
}

let _turboCoreGeo: THREE.OctahedronGeometry | null = null;
let _turboRingGeo: THREE.TorusGeometry | null = null;
let _turboFinGeo: THREE.BufferGeometry | null = null;
let _turboGoldMat: THREE.MeshBasicMaterial | null = null;
let _turboMagentaMat: THREE.MeshBasicMaterial | null = null;

export function createMegaTurboMesh(): THREE.Group {
  if (!_turboCoreGeo) {
    _turboCoreGeo = new THREE.OctahedronGeometry(0.42, 0);
    _turboRingGeo = new THREE.TorusGeometry(0.72, 0.065, 6, 16);
    _turboFinGeo = mergeSafe([
      boxAt(0.14, 0.42, 0.55, -0.52, 0, 0, 0.4),
      boxAt(0.14, 0.42, 0.55, 0.52, 0, 0, -0.4),
    ]);
    _turboGoldMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
    _turboMagentaMat = new THREE.MeshBasicMaterial({
      color: 0xff2a85,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
  }

  const group = new THREE.Group();
  const core = new THREE.Mesh(_turboCoreGeo, _turboGoldMat!);
  core.position.y = 0.98;
  group.add(core);

  const ringA = new THREE.Mesh(_turboRingGeo!, _turboMagentaMat!);
  ringA.position.y = 0.98;
  ringA.rotation.x = Math.PI / 4;
  group.add(ringA);

  const ringB = new THREE.Mesh(_turboRingGeo!, _turboGoldMat!);
  ringB.position.y = 0.98;
  ringB.scale.setScalar(0.8);
  ringB.rotation.y = Math.PI / 2;
  group.add(ringB);

  const fins = new THREE.Mesh(_turboFinGeo!, _turboGoldMat!);
  fins.position.y = 0.98;
  group.add(fins);

  return group;
}

// ---------------------------------------------------------------------------
// Skid Marks & Tire Smoke (Pooled Effect Meshes)
// ---------------------------------------------------------------------------

let _skidGeo: THREE.PlaneGeometry | null = null;
let _skidMat: THREE.MeshBasicMaterial | null = null;
let _smokeGeo: THREE.PlaneGeometry | null = null;
let _smokeMat: THREE.MeshBasicMaterial | null = null;

export function getSkidMarkInstancedAssets(): {
  geo: THREE.PlaneGeometry;
  mat: THREE.MeshBasicMaterial;
} {
  if (!_skidGeo) {
    _skidGeo = new THREE.PlaneGeometry(0.36, 1.35);
    _skidGeo.rotateX(-Math.PI / 2);
    _skidMat = new THREE.MeshBasicMaterial({
      map: getSkidMarkTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.62,
    });
  }
  return { geo: _skidGeo, mat: _skidMat! };
}

export function getTireSmokeInstancedAssets(): {
  geo: THREE.PlaneGeometry;
  mat: THREE.MeshBasicMaterial;
} {
  if (!_smokeGeo) {
    _smokeGeo = new THREE.PlaneGeometry(1.15, 1.15);
    _smokeMat = new THREE.MeshBasicMaterial({
      map: getTireSmokeTexture(),
      color: 0xdbeafe,
      transparent: true,
      depthWrite: false,
      opacity: 0.42,
    });
  }
  return { geo: _smokeGeo, mat: _smokeMat! };
}

export function createSkidMarkMesh(): THREE.Mesh {
  const assets = getSkidMarkInstancedAssets();
  const mesh = new THREE.Mesh(assets.geo, assets.mat);
  mesh.visible = false;
  return mesh;
}

export function createTireSmokeMesh(): THREE.Mesh {
  const assets = getTireSmokeInstancedAssets();
  const mesh = new THREE.Mesh(assets.geo, assets.mat);
  mesh.visible = false;
  return mesh;
}

// ---------------------------------------------------------------------------
// Shared Cyberpunk Highway Materials & 5-Zone Low-Poly Chunks
// ---------------------------------------------------------------------------

let _sharedRoadMat: THREE.MeshPhongMaterial | null = null;
let _sharedAccentMat: THREE.MeshBasicMaterial | null = null;
let _sharedAccentSecondaryMat: THREE.MeshBasicMaterial | null = null;
let _sharedWaterMat: THREE.MeshPhongMaterial | null = null;

let _roadDeckGeo: THREE.PlaneGeometry | null = null;
let _laneDashesGeo: THREE.BufferGeometry | null = null;
let _guardrailGeo: THREE.BufferGeometry | null = null;
let _reflectorGeo: THREE.BufferGeometry | null = null;
let _mergedShoulderGeo: THREE.BufferGeometry | null = null;
let _neonArchGeo: THREE.BufferGeometry | null = null;
let _neonCurbGeo: THREE.BufferGeometry | null = null;
let _tunnelShellGeo: THREE.BufferGeometry | null = null;
let _tunnelRingGeo: THREE.BufferGeometry | null = null;
let _tunnelLaserStripGeo: THREE.BufferGeometry | null = null;
let _bossArchGeo: THREE.BufferGeometry | null = null;
let _bossPylonGeo: THREE.BufferGeometry | null = null;
let _lampPoleGeo: THREE.BufferGeometry | null = null;
let _lampBulbGeo: THREE.BufferGeometry | null = null;
let _gantryFrameGeo: THREE.BufferGeometry | null = null;
let _signBoardGeo: THREE.BoxGeometry | null = null;
let _bridgeWaterGeo: THREE.PlaneGeometry | null = null;
let _bridgeStructGeo: THREE.BufferGeometry | null = null;
let _bridgeSteelGeo: THREE.BufferGeometry | null = null;
let _bridgeAccentsGeo: THREE.BufferGeometry | null = null;

function createMergedLaneDashesGeometry(): THREE.BufferGeometry {
  const laneDividers = [-LANE_WIDTH, 0, LANE_WIDTH];
  const dashZs = [-15, -5, 5, 15];
  const parts: THREE.BufferGeometry[] = [];

  for (const lx of laneDividers) {
    for (const lz of dashZs) {
      const dash = new THREE.PlaneGeometry(0.16, 4.2);
      dash.rotateX(-Math.PI / 2);
      dash.translate(lx, 0.015, lz);
      parts.push(dash);
    }
  }
  return mergeSafe(parts);
}

function createMergedGuardrailGeometry(): THREE.BufferGeometry {
  const halfRoad = ROAD_WIDTH * 0.5;
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1] as const) {
    parts.push(boxAt(0.14, 0.28, CHUNK_LENGTH, side * (halfRoad + 0.55), 0.62, 0));
    for (let z = -16; z <= 16; z += 8) {
      parts.push(boxAt(0.16, 0.78, 0.16, side * (halfRoad + 0.62), 0.39, z));
    }
  }
  return mergeSafe(parts);
}

function createMergedReflectorsGeometry(): THREE.BufferGeometry {
  const halfRoad = ROAD_WIDTH * 0.5;
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1] as const) {
    for (const z of [-15, -5, 5, 15]) {
      parts.push(boxAt(0.1, 0.16, 0.24, side * (halfRoad + 0.45), 0.66, z));
    }
  }
  return mergeSafe(parts);
}

function createMergedStreetlightAssets() {
  const halfRoad = ROAD_WIDTH * 0.5;
  const poleParts: THREE.BufferGeometry[] = [];
  const bulbParts: THREE.BufferGeometry[] = [];

  for (const side of [-1, 1] as const) {
    for (const z of [-10, 10]) {
      const xBase = side * (halfRoad + 1.15);
      const pole = new THREE.CylinderGeometry(0.1, 0.14, 7.6, 5);
      pole.translate(xBase, 3.8, z);
      poleParts.push(pole);
      poleParts.push(boxAt(2.1, 0.12, 0.14, xBase - side * 1.0, 7.55, z));
      bulbParts.push(boxAt(0.62, 0.14, 0.28, xBase - side * 1.85, 7.46, z));
    }
  }

  return {
    poleGeo: mergeSafe(poleParts),
    bulbGeo: mergeSafe(bulbParts),
  };
}

function createNeonArchGeometry(): THREE.BufferGeometry {
  const halfRoad = ROAD_WIDTH * 0.5;
  const parts: THREE.BufferGeometry[] = [];
  for (const z of [-12, 12]) {
    parts.push(boxAt(0.32, 9.8, 0.32, -(halfRoad + 1.4), 4.9, z));
    parts.push(boxAt(0.32, 9.8, 0.32, halfRoad + 1.4, 4.9, z));
    parts.push(boxAt(ROAD_WIDTH + 3.1, 0.34, 0.34, 0, 9.8, z));
  }
  return mergeSafe(parts);
}

function createNeonCurbGeometry(): THREE.BufferGeometry {
  const halfRoad = ROAD_WIDTH * 0.5;
  return mergeSafe([
    boxAt(0.22, 0.1, CHUNK_LENGTH, -(halfRoad + 0.15), 0.06, 0),
    boxAt(0.22, 0.1, CHUNK_LENGTH, halfRoad + 0.15, 0.06, 0),
  ]);
}

function createTunnelGeometries(): {
  shellGeo: THREE.BufferGeometry;
  ringGeo: THREE.BufferGeometry;
  stripGeo: THREE.BufferGeometry;
} {
  // Low-poly enclosed hexagonal cyber tunnel roof + walls
  const shellParts: THREE.BufferGeometry[] = [];
  const halfW = 10.6;
  const wallH = 6.2;
  // Side walls
  shellParts.push(boxAt(0.6, wallH, CHUNK_LENGTH, -halfW, wallH * 0.5, 0));
  shellParts.push(boxAt(0.6, wallH, CHUNK_LENGTH, halfW, wallH * 0.5, 0));
  // Sloped upper shoulders
  const leftSlope = new THREE.BoxGeometry(0.6, 7.6, CHUNK_LENGTH);
  leftSlope.rotateZ(-0.62);
  leftSlope.translate(-8.2, 8.6, 0);
  shellParts.push(leftSlope);
  const rightSlope = new THREE.BoxGeometry(0.6, 7.6, CHUNK_LENGTH);
  rightSlope.rotateZ(0.62);
  rightSlope.translate(8.2, 8.6, 0);
  shellParts.push(rightSlope);
  // Flat ceiling deck
  shellParts.push(boxAt(13.2, 0.6, CHUNK_LENGTH, 0, 11.4, 0));

  // Pulsing laser rings inside tunnel
  const ringParts: THREE.BufferGeometry[] = [];
  for (const z of [-15, -5, 5, 15]) {
    ringParts.push(boxAt(0.28, 6.0, 0.42, -(halfW - 0.5), 3.0, z));
    ringParts.push(boxAt(0.28, 6.0, 0.42, halfW - 0.5, 3.0, z));
    const ls = new THREE.BoxGeometry(0.28, 7.2, 0.42);
    ls.rotateZ(-0.62);
    ls.translate(-7.8, 8.2, z);
    ringParts.push(ls);
    const rs = new THREE.BoxGeometry(0.28, 7.2, 0.42);
    rs.rotateZ(0.62);
    rs.translate(7.8, 8.2, z);
    ringParts.push(rs);
    ringParts.push(boxAt(12.2, 0.28, 0.42, 0, 10.95, z));
  }

  // Overhead continuous hyperlight laser strips
  const stripParts: THREE.BufferGeometry[] = [
    boxAt(0.32, 0.14, CHUNK_LENGTH, -3.5, 10.9, 0),
    boxAt(0.32, 0.14, CHUNK_LENGTH, 3.5, 10.9, 0),
    boxAt(0.24, 0.14, CHUNK_LENGTH, -(halfW - 0.45), 1.4, 0),
    boxAt(0.24, 0.14, CHUNK_LENGTH, halfW - 0.45, 1.4, 0),
  ];

  return {
    shellGeo: mergeSafe(shellParts),
    ringGeo: mergeSafe(ringParts),
    stripGeo: mergeSafe(stripParts),
  };
}

function createBossArenaGeometries(): {
  archGeo: THREE.BufferGeometry;
  pylonGeo: THREE.BufferGeometry;
} {
  const halfRoad = ROAD_WIDTH * 0.5;
  const archParts: THREE.BufferGeometry[] = [];
  const pylonParts: THREE.BufferGeometry[] = [];

  for (const z of [-10, 10]) {
    archParts.push(boxAt(0.5, 9.2, 0.55, -(halfRoad + 1.5), 4.6, z));
    archParts.push(boxAt(0.5, 9.2, 0.55, halfRoad + 1.5, 4.6, z));
    archParts.push(boxAt(ROAD_WIDTH + 3.8, 0.5, 0.55, 0, 9.2, z));

    pylonParts.push(boxAt(2.4, 18, 2.8, -(halfRoad + 6.5), 9, z));
    pylonParts.push(boxAt(2.4, 18, 2.8, halfRoad + 6.5, 9, z));
  }
  return {
    archGeo: mergeSafe(archParts),
    pylonGeo: mergeSafe(pylonParts),
  };
}

function getSharedChunkGeometries() {
  if (!_roadDeckGeo) {
    const halfRoad = ROAD_WIDTH * 0.5;

    _roadDeckGeo = new THREE.PlaneGeometry(ROAD_WIDTH, CHUNK_LENGTH);
    _roadDeckGeo.rotateX(-Math.PI / 2);

    _laneDashesGeo = createMergedLaneDashesGeometry();
    _guardrailGeo = createMergedGuardrailGeometry();
    _reflectorGeo = createMergedReflectorsGeometry();

    const shoulderParts: THREE.BufferGeometry[] = [];
    for (const side of [-1, 1] as const) {
      const sh = new THREE.PlaneGeometry(65, CHUNK_LENGTH);
      sh.rotateX(-Math.PI / 2);
      sh.translate(side * (halfRoad + 33), -0.04, 0);
      shoulderParts.push(sh);
    }
    _mergedShoulderGeo = mergeSafe(shoulderParts);

    _neonArchGeo = createNeonArchGeometry();
    _neonCurbGeo = createNeonCurbGeometry();

    const tunnel = createTunnelGeometries();
    _tunnelShellGeo = tunnel.shellGeo;
    _tunnelRingGeo = tunnel.ringGeo;
    _tunnelLaserStripGeo = tunnel.stripGeo;

    const boss = createBossArenaGeometries();
    _bossArchGeo = boss.archGeo;
    _bossPylonGeo = boss.pylonGeo;

    const lightAssets = createMergedStreetlightAssets();
    _lampPoleGeo = lightAssets.poleGeo;
    _lampBulbGeo = lightAssets.bulbGeo;

    _gantryFrameGeo = mergeSafe([
      boxAt(0.42, 7.8, 0.42, -(halfRoad + 1.4), 3.9, 0),
      boxAt(0.42, 7.8, 0.42, halfRoad + 1.4, 3.9, 0),
      boxAt(ROAD_WIDTH + 3.4, 0.45, 0.45, 0, 7.55, 0),
    ]);
    _signBoardGeo = new THREE.BoxGeometry(9.6, 2.3, 0.18);

    _bridgeWaterGeo = new THREE.PlaneGeometry(240, CHUNK_LENGTH);
    _bridgeWaterGeo.rotateX(-Math.PI / 2);

    const structParts: THREE.BufferGeometry[] = [
      boxAt(ROAD_WIDTH + 4.2, 0.8, 1.1, 0, 14.2, 0),
    ];
    const steelParts: THREE.BufferGeometry[] = [_lampPoleGeo.clone()];
    const accentParts: THREE.BufferGeometry[] = [_lampBulbGeo.clone()];

    for (const side of [-1, 1] as const) {
      structParts.push(boxAt(0.32, 1.35, CHUNK_LENGTH, side * (halfRoad + 0.95), 0.65, 0));
      structParts.push(boxAt(1.05, 16.5, 1.2, side * (halfRoad + 1.45), 7.2, 0));
      accentParts.push(boxAt(0.55, 0.45, 0.55, side * (halfRoad + 1.45), 15.6, 0));

      for (const dir of [-1, 1] as const) {
        const cable = new THREE.CylinderGeometry(0.06, 0.06, 21.6, 5);
        cable.rotateX(-dir * 0.91);
        cable.translate(side * (halfRoad + 1.15), 7.45, dir * 8.5);
        steelParts.push(cable);
      }
    }

    _bridgeStructGeo = mergeSafe(structParts);
    _bridgeSteelGeo = mergeSafe(steelParts);
    _bridgeAccentsGeo = mergeSafe(accentParts);
  }

  return {
    roadDeckGeo: _roadDeckGeo,
    laneDashesGeo: _laneDashesGeo!,
    guardrailGeo: _guardrailGeo!,
    reflectorGeo: _reflectorGeo!,
    mergedShoulderGeo: _mergedShoulderGeo!,
    neonArchGeo: _neonArchGeo!,
    neonCurbGeo: _neonCurbGeo!,
    tunnelShellGeo: _tunnelShellGeo!,
    tunnelRingGeo: _tunnelRingGeo!,
    tunnelLaserStripGeo: _tunnelLaserStripGeo!,
    bossArchGeo: _bossArchGeo!,
    bossPylonGeo: _bossPylonGeo!,
    lampPoleGeo: _lampPoleGeo!,
    lampBulbGeo: _lampBulbGeo!,
    gantryFrameGeo: _gantryFrameGeo!,
    signBoardGeo: _signBoardGeo!,
    bridgeWaterGeo: _bridgeWaterGeo!,
    bridgeStructGeo: _bridgeStructGeo!,
    bridgeSteelGeo: _bridgeSteelGeo!,
    bridgeAccentsGeo: _bridgeAccentsGeo!,
  };
}

let _dashMat: THREE.MeshBasicMaterial | null = null;
let _steelMat: THREE.MeshLambertMaterial | null = null;
let _nightShoulderMat: THREE.MeshLambertMaterial | null = null;
let _nightBuildingMat: THREE.MeshLambertMaterial | null = null;
let _rainShoulderMat: THREE.MeshLambertMaterial | null = null;
let _rainBuildingMat: THREE.MeshLambertMaterial | null = null;
let _tunnelShellMat: THREE.MeshLambertMaterial | null = null;
let _bridgeStructureMat: THREE.MeshLambertMaterial | null = null;
let _bossGroundMat: THREE.MeshLambertMaterial | null = null;
let _bossPylonMat: THREE.MeshLambertMaterial | null = null;
let _signMats: THREE.MeshBasicMaterial[] = [];

function getChunkSharedMaterials() {
  if (!_sharedRoadMat) {
    _sharedRoadMat = new THREE.MeshPhongMaterial({
      map: getAsphaltTexture(),
      color: 0xffffff,
      specular: 0x2a5a99,
      shininess: 32,
    });
    _sharedAccentMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
    _sharedAccentSecondaryMat = new THREE.MeshBasicMaterial({ color: 0xff2a85 });
    _sharedWaterMat = new THREE.MeshPhongMaterial({
      map: getWaterTexture(),
      color: 0x162447,
      specular: 0xff9e44,
      shininess: 68,
    });

    _dashMat = new THREE.MeshBasicMaterial({ color: 0xe2f3ff });
    _steelMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
    _nightShoulderMat = new THREE.MeshLambertMaterial({ color: 0x090b1a });
    _nightBuildingMat = new THREE.MeshLambertMaterial({ map: getLitWindowTexture() });
    _rainShoulderMat = new THREE.MeshLambertMaterial({ color: 0x0c1926 });
    _rainBuildingMat = new THREE.MeshLambertMaterial({ color: 0x102536, map: getLitWindowTexture() });
    _tunnelShellMat = new THREE.MeshLambertMaterial({ color: 0x130b26 });
    _bridgeStructureMat = new THREE.MeshLambertMaterial({ color: 0x261a3b });
    _bossGroundMat = new THREE.MeshLambertMaterial({ color: 0x17060d });
    _bossPylonMat = new THREE.MeshLambertMaterial({ color: 0x2b0b18 });
    _signMats = getSignTextures().map((tex) => new THREE.MeshBasicMaterial({ map: tex }));
  }

  return {
    roadMat: _sharedRoadMat,
    accentMat: _sharedAccentMat!,
    accentSecondaryMat: _sharedAccentSecondaryMat!,
    waterMat: _sharedWaterMat!,
    dashMat: _dashMat!,
    steelMat: _steelMat!,
    nightShoulderMat: _nightShoulderMat!,
    nightBuildingMat: _nightBuildingMat!,
    rainShoulderMat: _rainShoulderMat!,
    rainBuildingMat: _rainBuildingMat!,
    tunnelShellMat: _tunnelShellMat!,
    bridgeStructureMat: _bridgeStructureMat!,
    bossGroundMat: _bossGroundMat!,
    bossPylonMat: _bossPylonMat!,
    signMats: _signMats,
  };
}

let _chunkBuildCounter = 0;

export function createRoadChunkMeshes(): RoadChunkMeshes {
  const chunkIdx = _chunkBuildCounter++;
  const geo = getSharedChunkGeometries();
  const shared = getChunkSharedMaterials();

  const group = new THREE.Group();

  // Base highway deck + dashes + guardrails + glowing curbs (shared singleton mats)
  group.add(new THREE.Mesh(geo.roadDeckGeo, shared.roadMat));
  group.add(new THREE.Mesh(geo.laneDashesGeo, shared.dashMat));
  group.add(new THREE.Mesh(geo.guardrailGeo, shared.steelMat));
  group.add(new THREE.Mesh(geo.reflectorGeo, shared.accentMat));
  group.add(new THREE.Mesh(geo.neonCurbGeo, shared.accentMat));

  const hasGantry = chunkIdx % 3 === 1;
  const signMat = shared.signMats[chunkIdx % shared.signMats.length]!;

  // 1. Neon Night City (Skyscrapers + Overhead Cyber Neon Arches)
  const nightCityProps = new THREE.Group();
  nightCityProps.add(new THREE.Mesh(geo.mergedShoulderGeo, shared.nightShoulderMat));
  const nightBParts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1] as const) {
    const h1 = 22 + ((chunkIdx * 9 + (side > 0 ? 6 : 2)) % 18);
    nightBParts.push(boxAt(9, h1, 11, side * 17.5, h1 * 0.5, -10));
    const h2 = 28 + ((chunkIdx * 13 + (side > 0 ? 2 : 9)) % 20);
    nightBParts.push(boxAt(10.5, h2, 12, side * 23, h2 * 0.5, 10));
  }
  nightCityProps.add(new THREE.Mesh(mergeSafe(nightBParts), shared.nightBuildingMat));
  nightCityProps.add(new THREE.Mesh(geo.neonArchGeo, chunkIdx % 2 === 0 ? shared.accentMat : shared.accentSecondaryMat));
  if (hasGantry) {
    nightCityProps.add(new THREE.Mesh(geo.gantryFrameGeo, shared.steelMat));
    const board = new THREE.Mesh(geo.signBoardGeo, signMat);
    board.position.set(0, 7.6, 0.22);
    nightCityProps.add(board);
  }
  group.add(nightCityProps);

  // 2. Rainy Cyber Highway (Storm skyline + tall neon lamps)
  const rainyProps = new THREE.Group();
  rainyProps.visible = false;
  rainyProps.add(new THREE.Mesh(geo.mergedShoulderGeo, shared.rainShoulderMat));
  const rainBParts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1] as const) {
    const h1 = 16 + ((chunkIdx * 7 + (side > 0 ? 5 : 1)) % 14);
    rainBParts.push(boxAt(10, h1, 12, side * 19, h1 * 0.5, -9));
    const h2 = 20 + ((chunkIdx * 11 + (side > 0 ? 3 : 6)) % 15);
    rainBParts.push(boxAt(11, h2, 13, side * 25, h2 * 0.5, 11));
  }
  rainyProps.add(new THREE.Mesh(mergeSafe(rainBParts), shared.rainBuildingMat));
  rainyProps.add(new THREE.Mesh(geo.lampPoleGeo, shared.steelMat));
  rainyProps.add(new THREE.Mesh(geo.lampBulbGeo, shared.accentSecondaryMat));
  group.add(rainyProps);

  // 3. Hyperlight Neon Tunnel (Closed hexagonal shell + pulsing Laser Rings)
  const tunnelProps = new THREE.Group();
  tunnelProps.visible = false;
  tunnelProps.add(new THREE.Mesh(geo.tunnelShellGeo, shared.tunnelShellMat));
  tunnelProps.add(new THREE.Mesh(geo.tunnelRingGeo, chunkIdx % 2 === 0 ? shared.accentMat : shared.accentSecondaryMat));
  tunnelProps.add(new THREE.Mesh(geo.tunnelLaserStripGeo, shared.accentSecondaryMat));
  group.add(tunnelProps);

  // 4. Sunset Cyber Bridge (Cable towers + glowing ocean deck)
  const bridgeProps = new THREE.Group();
  bridgeProps.visible = false;
  const water = new THREE.Mesh(geo.bridgeWaterGeo, shared.waterMat);
  water.position.set(0, -3.8, 0);
  bridgeProps.add(water);
  bridgeProps.add(new THREE.Mesh(geo.bridgeStructGeo, shared.bridgeStructureMat));
  bridgeProps.add(new THREE.Mesh(geo.bridgeSteelGeo, shared.steelMat));
  bridgeProps.add(new THREE.Mesh(geo.bridgeAccentsGeo, shared.accentMat));
  group.add(bridgeProps);

  // 5. Final Cyber Boss Arena (Hazard arches + towering monolith pylons)
  const bossProps = new THREE.Group();
  bossProps.visible = false;
  bossProps.add(new THREE.Mesh(geo.mergedShoulderGeo, shared.bossGroundMat));
  bossProps.add(new THREE.Mesh(geo.bossPylonGeo, shared.bossPylonMat));
  bossProps.add(new THREE.Mesh(geo.bossArchGeo, chunkIdx % 2 === 0 ? shared.accentMat : shared.accentSecondaryMat));
  group.add(bossProps);

  return {
    group,
    nightCityProps,
    rainyProps,
    tunnelProps,
    bridgeProps,
    bossProps,
    roadMat: shared.roadMat,
    accentMat: shared.accentMat,
    accentSecondaryMat: shared.accentSecondaryMat,
    waterMat: shared.waterMat,
  };
}

// ---------------------------------------------------------------------------
// Final Cyber Boss Interceptor & Laser Lane Warning Beam
// ---------------------------------------------------------------------------

export interface BossInterceptorRig {
  group: THREE.Group;
  visorMat: THREE.MeshBasicMaterial;
  coreLeft: THREE.Mesh;
  coreRight: THREE.Mesh;
  warningBeam: THREE.Mesh;
  warningMat: THREE.MeshBasicMaterial;
  laserBeam: THREE.Mesh;
  laserMat: THREE.MeshBasicMaterial;
}

export function createBossInterceptorMesh(): BossInterceptorRig {
  const group = new THREE.Group();

  const hullMat = new THREE.MeshLambertMaterial({ color: 0x160a14 });
  const trimMat = new THREE.MeshBasicMaterial({ color: 0xff2e55 });
  const visorMat = new THREE.MeshBasicMaterial({ color: 0xff1e42 });
  const coreMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });

  const hullParts: THREE.BufferGeometry[] = [
    boxAt(3.6, 0.9, 5.4, 0, 1.05, 0),
    boxAt(2.4, 0.65, 2.8, 0, 1.72, 0.2),
    boxAt(0.75, 0.5, 4.8, -2.05, 0.95, 0.1),
    boxAt(0.75, 0.5, 4.8, 2.05, 0.95, 0.1),
    boxAt(4.8, 0.18, 0.9, 0, 1.85, 2.2),
  ];
  group.add(new THREE.Mesh(mergeSafe(hullParts), hullMat));

  const trimParts: THREE.BufferGeometry[] = [
    boxAt(4.85, 0.08, 0.18, 0, 1.94, 2.65),
    boxAt(0.12, 0.12, 4.9, -2.44, 1.0, 0.1),
    boxAt(0.12, 0.12, 4.9, 2.44, 1.0, 0.1),
  ];
  group.add(new THREE.Mesh(mergeSafe(trimParts), trimMat));

  const visor = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.24, 0.2), visorMat);
  visor.position.set(0, 1.24, 2.72);
  group.add(visor);

  const coreGeo = new THREE.BoxGeometry(0.65, 0.42, 0.3);
  const coreLeft = new THREE.Mesh(coreGeo, coreMat);
  coreLeft.position.set(-1.15, 0.95, 2.72);
  const coreRight = new THREE.Mesh(coreGeo, coreMat);
  coreRight.position.set(1.15, 0.95, 2.72);
  group.add(coreLeft, coreRight);

  // Road warning lane beam (shown before laser fires)
  const warningGeo = new THREE.PlaneGeometry(3.4, 72);
  warningGeo.rotateX(-Math.PI / 2);
  const warningMat = new THREE.MeshBasicMaterial({
    color: 0xff2e55,
    transparent: true,
    opacity: 0.35,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const warningBeam = new THREE.Mesh(warningGeo, warningMat);
  warningBeam.position.set(0, 0.06, 36);
  warningBeam.visible = false;

  // Firing cyber laser beam
  const laserGeo = new THREE.BoxGeometry(1.4, 0.7, 72);
  const laserMat = new THREE.MeshBasicMaterial({
    color: 0x00f0ff,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const laserBeam = new THREE.Mesh(laserGeo, laserMat);
  laserBeam.position.set(0, 0.9, 36);
  laserBeam.visible = false;

  return {
    group,
    visorMat,
    coreLeft,
    coreRight,
    warningBeam,
    warningMat,
    laserBeam,
    laserMat,
  };
}

// ---------------------------------------------------------------------------
// Jump Ramp Mesh (Low-Poly Metallic Wedge + Glowing Chevron Slope)
// ---------------------------------------------------------------------------

let _rampBaseGeo: THREE.BufferGeometry | null = null;
let _rampSlopeGeo: THREE.PlaneGeometry | null = null;
let _rampRailsGeo: THREE.BufferGeometry | null = null;
let _rampBaseMat: THREE.MeshLambertMaterial | null = null;
let _rampSlopeMat: THREE.MeshBasicMaterial | null = null;
let _rampRailMat: THREE.MeshBasicMaterial | null = null;
let _rampArrowTex: THREE.CanvasTexture | null = null;

function getRampArrowTexture(): THREE.CanvasTexture {
  if (_rampArrowTex) return _rampArrowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 128, 256);

    // Side caution stripes
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 0, 10, 256);
    ctx.fillRect(118, 0, 10, 256);

    // 3 bright glowing amber/cyan launch chevrons pointing forward (-Z = top of canvas)
    const colors = ['#38bdf8', '#fbbf24', '#38bdf8'];
    for (let i = 0; i < 3; i++) {
      const cy = 54 + i * 76;
      ctx.fillStyle = colors[i]!;
      ctx.beginPath();
      ctx.moveTo(64, cy - 26);
      ctx.lineTo(106, cy + 14);
      ctx.lineTo(90, cy + 28);
      ctx.lineTo(64, cy + 2);
      ctx.lineTo(38, cy + 28);
      ctx.lineTo(22, cy + 14);
      ctx.closePath();
      ctx.fill();
    }
  }
  _rampArrowTex = new THREE.CanvasTexture(canvas);
  _rampArrowTex.colorSpace = THREE.SRGBColorSpace;
  return _rampArrowTex;
}

export function createJumpRampMesh(): THREE.Group {
  if (!_rampBaseGeo) {
    const wedge = new THREE.Shape();
    wedge.moveTo(-3.4, 0);
    wedge.lineTo(-3.4, 1.35);
    wedge.lineTo(3.4, 0.04);
    wedge.lineTo(3.4, 0);
    wedge.closePath();

    const extrude = new THREE.ExtrudeGeometry(wedge, {
      depth: 2.8,
      bevelEnabled: false,
    });
    extrude.translate(0, 0, -1.4);
    extrude.rotateY(-Math.PI / 2);
    _rampBaseGeo = extrude;

    const slopeAngle = Math.atan2(1.31, 6.8);
    _rampSlopeGeo = new THREE.PlaneGeometry(2.45, 6.75);
    _rampSlopeGeo.rotateX(-Math.PI / 2 + slopeAngle);
    _rampSlopeGeo.translate(0, 0.71, 0);

    _rampRailsGeo = mergeSafe([
      boxAt(0.14, 0.12, 6.85, -1.36, 0.72, 0, slopeAngle),
      boxAt(0.14, 0.12, 6.85, 1.36, 0.72, 0, slopeAngle),
    ]);

    _rampBaseMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
    _rampSlopeMat = new THREE.MeshBasicMaterial({ map: getRampArrowTexture() });
    _rampRailMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  }

  const group = new THREE.Group();
  group.add(new THREE.Mesh(_rampBaseGeo, _rampBaseMat!));
  group.add(new THREE.Mesh(_rampSlopeGeo!, _rampSlopeMat!));
  group.add(new THREE.Mesh(_rampRailsGeo!, _rampRailMat!));
  return group;
}

// ---------------------------------------------------------------------------
// Horizon Dusk / Sunset Sun Disc
// ---------------------------------------------------------------------------

export function createHorizonSun(): THREE.Group {
  const group = new THREE.Group();
  group.position.set(0, 22, -360);

  const glowGeo = new THREE.PlaneGeometry(240, 240);
  const glowMat = new THREE.MeshBasicMaterial({
    map: getSunGlowTexture(),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const glow = new THREE.Mesh(glowGeo, glowMat);
  glow.position.z = -1;
  group.add(glow);

  const discGeo = new THREE.CircleGeometry(52, 36);
  const discMat = new THREE.MeshBasicMaterial({
    map: getSunTexture(),
    transparent: true,
    depthWrite: false,
    fog: false,
  });
  group.add(new THREE.Mesh(discGeo, discMat));

  return group;
}
