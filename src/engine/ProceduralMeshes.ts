import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getCarDef, type CarId } from '../config/cars';
import { CHUNK_LENGTH, LANE_WIDTH, ROAD_WIDTH } from '../config/constants';

export interface PlayerCarRig {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Mesh[];
  frontWheels: THREE.Mesh[];
  leftFlame: THREE.Mesh;
  rightFlame: THREE.Mesh;
  underglow: THREE.Mesh;
  underglowMat: THREE.MeshBasicMaterial;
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
  paintMat: THREE.MeshStandardMaterial;
}

export interface RoadChunkMeshes {
  group: THREE.Group;
  sunsetProps: THREE.Group;
  midnightProps: THREE.Group;
  bridgeProps: THREE.Group;
  desertProps: THREE.Group;
  forestProps: THREE.Group;
  roadMat: THREE.MeshLambertMaterial;
  accentMat: THREE.MeshBasicMaterial;
  waterMat: THREE.MeshStandardMaterial;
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
let _streetGlowTex: THREE.CanvasTexture | null = null;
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

function getStreetGlowTexture(): THREE.CanvasTexture {
  if (_streetGlowTex) return _streetGlowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, 'rgba(255, 224, 150, 0.36)');
    grad.addColorStop(0.6, 'rgba(255, 195, 110, 0.1)');
    grad.addColorStop(1, 'rgba(255, 180, 90, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(26, 0);
    ctx.lineTo(38, 0);
    ctx.lineTo(64, 128);
    ctx.lineTo(0, 128);
    ctx.closePath();
    ctx.fill();
  }
  _streetGlowTex = new THREE.CanvasTexture(canvas);
  return _streetGlowTex;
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
  paintColor: number,
  underglowColor: number
): void {
  rig.paintMat.color.setHex(paintColor);
  if (underglowColor === 0x000000) {
    rig.underglow.visible = false;
  } else {
    rig.underglow.visible = true;
    rig.underglowMat.color.setHex(underglowColor);
  }
}

export function createPlayerCarRig(
  carId: CarId = 'viper',
  paintColor?: number,
  underglowColor?: number
): PlayerCarRig {
  const carDef = getCarDef(carId);
  const resolvedPaint = paintColor ?? carDef.defaultPaint;
  const resolvedUnderglow = underglowColor ?? carDef.defaultUnderglow;

  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const hoodAnchor = new THREE.Object3D();
  hoodAnchor.position.set(
    0,
    carId === 'rhino' ? 1.44 : carId === 'spectre' || carId === 'apex' ? 1.08 : 1.15,
    -0.15
  );
  bodyGroup.add(hoodAnchor);

  const envMap = getSharedReflectionEnvMap();

  // Dark contact shadow
  const shadowGeo = new THREE.PlaneGeometry(
    carId === 'kitsune' || carId === 'rhino' ? 2.75 : 2.55,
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
  const underglowGeo = new THREE.PlaneGeometry(2.65, 4.65);
  underglowGeo.rotateX(-Math.PI / 2);
  const underglowMat = new THREE.MeshBasicMaterial({
    color: resolvedUnderglow === 0 ? 0xffffff : resolvedUnderglow,
    map: getUnderglowTexture(),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.72,
  });
  const underglow = new THREE.Mesh(underglowGeo, underglowMat);
  underglow.position.set(0, 0.022, 0);
  underglow.visible = resolvedUnderglow !== 0;
  group.add(underglow);

  // Materials
  const paintMat = new THREE.MeshStandardMaterial({
    color: resolvedPaint,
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

  // Build silhouette-specific chassis, canopy, aero, and trim
  const profile = new THREE.Shape();
  const glassProfile = new THREE.Shape();
  let bodyWidth = 1.72;
  let glassWidth = 1.38;
  let wheelScale = 1.0;
  let wheelXFront = 0.92;
  let wheelXRear = 0.95;
  let exhaustY = 0.28;

  if (carId === 'kitsune') {
    // Widebody Drift Tuner with twin-deck wing & front canards
    bodyWidth = 1.88;
    glassWidth = 1.42;
    wheelXFront = 0.99;
    wheelXRear = 1.02;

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
      paintParts.push(boxAt(0.26, 0.36, 1.18, side * 1.02, 0.44, -1.28));
      paintParts.push(boxAt(0.3, 0.44, 1.36, side * 1.04, 0.5, 1.28));
      paintParts.push(boxAt(0.16, 0.08, 0.14, side * 1.03, 0.77, -0.56));
      paintParts.push(boxAt(0.05, 0.42, 0.46, side * 1.04, 1.08, 1.92));
      carbonParts.push(boxAt(0.14, 0.14, 2.55, side * 1.05, 0.22, 0.02));
      carbonParts.push(boxAt(0.18, 0.12, 0.32, side * 1.02, 0.28, -2.02)); // canards
      carbonParts.push(boxAt(0.06, 0.42, 0.22, side * 0.58, 0.94, 1.88));
    }
    carbonParts.push(boxAt(2.12, 0.06, 0.36, 0, 1.0, 1.92, -0.06));
    carbonParts.push(boxAt(2.14, 0.06, 0.34, 0, 1.24, 1.98, -0.1)); // twin-deck upper wing
    carbonParts.push(boxAt(2.1, 0.07, 0.42, 0, 0.18, -2.16));
    carbonParts.push(boxAt(1.88, 0.16, 0.32, 0, 0.24, 2.16));
  } else if (carId === 'titan') {
    // Heavy Neon Muscle with hood supercharger blower & rear louvers
    bodyWidth = 1.82;
    glassWidth = 1.44;
    wheelXFront = 0.96;
    wheelXRear = 0.98;

    profile.moveTo(-2.22, 0.26);
    profile.lineTo(-2.14, 0.58);
    profile.lineTo(-0.88, 0.72);
    profile.lineTo(-0.24, 1.12);
    profile.lineTo(0.84, 1.1);
    profile.lineTo(1.86, 0.82);
    profile.lineTo(2.2, 0.86); // ducktail kick
    profile.lineTo(2.22, 0.34);
    profile.lineTo(1.9, 0.22);
    profile.lineTo(-1.92, 0.22);
    profile.closePath();

    glassProfile.moveTo(-0.8, 0.74);
    glassProfile.lineTo(-0.22, 1.13);
    glassProfile.lineTo(0.78, 1.11);
    glassProfile.lineTo(1.38, 0.84);
    glassProfile.closePath();

    // Supercharger hood blower scoop
    chromeParts.push(boxAt(0.56, 0.22, 0.68, 0, 0.78, -1.32));
    carbonParts.push(boxAt(0.48, 0.1, 0.14, 0, 0.88, -1.64));
    // Rear window louver slats
    for (const lz of [0.95, 1.15, 1.35]) {
      carbonParts.push(boxAt(1.34, 0.05, 0.12, 0, 1.0 - (lz - 0.95) * 0.25, lz));
    }
    for (const side of [-1, 1] as const) {
      paintParts.push(boxAt(0.2, 0.38, 1.15, side * 0.94, 0.48, -1.32));
      paintParts.push(boxAt(0.24, 0.44, 1.35, side * 0.96, 0.54, 1.32));
      paintParts.push(boxAt(0.16, 0.08, 0.14, side * 0.98, 0.8, -0.58));
      carbonParts.push(boxAt(0.12, 0.12, 2.6, side * 0.98, 0.24, 0.02));
    }
    carbonParts.push(boxAt(1.98, 0.08, 0.32, 0, 0.21, -2.18));
    carbonParts.push(boxAt(1.86, 0.18, 0.3, 0, 0.26, 2.18));
  } else if (carId === 'spectre') {
    // Low-Slung Wedge Interceptor with twin vertical rear aero fins
    bodyWidth = 1.76;
    glassWidth = 1.28;
    exhaustY = 0.26;

    profile.moveTo(-2.26, 0.18);
    profile.lineTo(-1.72, 0.42);
    profile.lineTo(-0.78, 0.58);
    profile.lineTo(-0.1, 0.96);
    profile.lineTo(0.72, 0.94);
    profile.lineTo(1.68, 0.68);
    profile.lineTo(2.22, 0.64);
    profile.lineTo(2.24, 0.3);
    profile.lineTo(1.92, 0.18);
    profile.lineTo(-1.92, 0.18);
    profile.closePath();

    glassProfile.moveTo(-0.72, 0.6);
    glassProfile.lineTo(-0.08, 0.98);
    glassProfile.lineTo(0.68, 0.95);
    glassProfile.lineTo(1.26, 0.72);
    glassProfile.closePath();

    for (const side of [-1, 1] as const) {
      paintParts.push(boxAt(0.2, 0.28, 1.15, side * 0.92, 0.36, -1.28));
      paintParts.push(boxAt(0.24, 0.34, 1.32, side * 0.94, 0.42, 1.28));
      paintParts.push(boxAt(0.08, 0.44, 0.76, side * 0.74, 0.88, 1.78)); // twin aero fins
      carbonParts.push(boxAt(0.12, 0.1, 2.65, side * 0.96, 0.19, 0.02));
    }
    carbonParts.push(boxAt(2.0, 0.06, 0.38, 0, 0.16, -2.22));
    carbonParts.push(boxAt(1.8, 0.16, 0.32, 0, 0.22, 2.2));
  } else if (carId === 'rhino') {
    // Armored Cyber SUV / Interceptor with bash bar, roof light bar, & big wheels
    bodyWidth = 1.92;
    glassWidth = 1.62;
    wheelScale = 1.16;
    wheelXFront = 1.0;
    wheelXRear = 1.02;
    exhaustY = 0.34;

    profile.moveTo(-2.14, 0.34);
    profile.lineTo(-2.0, 0.76);
    profile.lineTo(-0.98, 0.94);
    profile.lineTo(-0.46, 1.48);
    profile.lineTo(1.56, 1.46);
    profile.lineTo(2.08, 0.98);
    profile.lineTo(2.14, 0.42);
    profile.lineTo(1.86, 0.32);
    profile.lineTo(-1.86, 0.32);
    profile.closePath();

    glassProfile.moveTo(-0.9, 0.95);
    glassProfile.lineTo(-0.42, 1.49);
    glassProfile.lineTo(1.48, 1.47);
    glassProfile.lineTo(1.94, 1.0);
    glassProfile.closePath();

    // Heavy front bash-bar & roof pod
    chromeParts.push(boxAt(1.82, 0.12, 0.16, 0, 0.56, -2.26));
    chromeParts.push(boxAt(0.1, 0.36, 0.14, -0.58, 0.46, -2.26));
    chromeParts.push(boxAt(0.1, 0.36, 0.14, 0.58, 0.46, -2.26));
    carbonParts.push(boxAt(1.46, 0.16, 0.44, 0, 1.58, -0.18));
    headlightParts.push(boxAt(1.24, 0.08, 0.08, 0, 1.58, -0.41));

    for (const side of [-1, 1] as const) {
      paintParts.push(boxAt(0.22, 0.44, 1.15, side * 0.98, 0.62, -1.28));
      paintParts.push(boxAt(0.24, 0.48, 1.28, side * 1.0, 0.66, 1.28));
      paintParts.push(boxAt(0.16, 0.12, 0.16, side * 1.04, 1.02, -0.62));
      carbonParts.push(boxAt(0.14, 0.14, 2.45, side * 1.04, 0.34, 0.02));
    }
    carbonParts.push(boxAt(2.04, 0.12, 0.32, 0, 0.3, -2.14));
    carbonParts.push(boxAt(1.92, 0.2, 0.28, 0, 0.34, 2.14));
  } else if (carId === 'apex') {
    // Prototype Hypercar with dorsal shark fin & split dual-plane active rear wing
    bodyWidth = 1.84;
    glassWidth = 1.24;
    wheelXFront = 0.96;
    wheelXRear = 0.99;

    profile.moveTo(-2.24, 0.2);
    profile.lineTo(-1.8, 0.42);
    profile.lineTo(-0.88, 0.58);
    profile.lineTo(-0.22, 1.0);
    profile.lineTo(0.58, 0.98);
    profile.lineTo(1.66, 0.68);
    profile.lineTo(2.2, 0.66);
    profile.lineTo(2.24, 0.32);
    profile.lineTo(1.9, 0.18);
    profile.lineTo(-1.9, 0.18);
    profile.closePath();

    glassProfile.moveTo(-0.8, 0.6);
    glassProfile.lineTo(-0.2, 1.02);
    glassProfile.lineTo(0.55, 0.99);
    glassProfile.lineTo(1.18, 0.74);
    glassProfile.closePath();

    // Central Le Mans dorsal shark fin
    paintParts.push(boxAt(0.08, 0.38, 1.48, 0, 1.02, 1.22));
    // Split active rear wings flanking the fin
    carbonParts.push(boxAt(0.84, 0.06, 0.38, -0.58, 1.08, 1.95, -0.09));
    carbonParts.push(boxAt(0.84, 0.06, 0.38, 0.58, 1.08, 1.95, -0.09));

    for (const side of [-1, 1] as const) {
      paintParts.push(boxAt(0.24, 0.36, 1.18, side * 0.96, 0.42, -1.3));
      paintParts.push(boxAt(0.28, 0.42, 1.32, side * 0.98, 0.48, 1.28));
      paintParts.push(boxAt(0.05, 0.24, 0.46, side * 1.02, 1.06, 1.95));
      carbonParts.push(boxAt(0.12, 0.12, 2.6, side * 1.0, 0.2, 0.02));
      carbonParts.push(boxAt(0.06, 0.32, 0.22, side * 0.56, 0.9, 1.9));
    }
    carbonParts.push(boxAt(2.08, 0.07, 0.4, 0, 0.18, -2.2));
    carbonParts.push(boxAt(1.86, 0.16, 0.34, 0, 0.23, 2.2));
  } else {
    // 'viper' — Starter Sport Coupe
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
      paintParts.push(boxAt(0.04, 0.2, 0.44, side * 0.98, 1.03, 1.92));
      carbonParts.push(boxAt(0.12, 0.12, 2.55, side * 0.97, 0.22, 0.02));
      carbonParts.push(boxAt(0.08, 0.24, 0.58, side * 0.96, 0.46, 0.52));
      carbonParts.push(boxAt(0.16, 0.05, 0.06, side * 0.88, 0.74, -0.58));
      carbonParts.push(boxAt(0.06, 0.28, 0.22, side * 0.54, 0.89, 1.88));
    }
    carbonParts.push(boxAt(1.98, 0.07, 0.36, 0, 0.19, -2.14));
    carbonParts.push(boxAt(1.76, 0.16, 0.32, 0, 0.24, 2.16));
    carbonParts.push(boxAt(1.94, 0.06, 0.36, 0, 1.04, 1.92, -0.07));
  }

  const bodyGeo = new THREE.ExtrudeGeometry(profile, {
    depth: bodyWidth,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.07,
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

  // Headlights & Road Light Projection Cones
  const headY = carId === 'rhino' ? 0.68 : 0.42;
  headlightParts.push(boxAt(0.42, 0.08, 0.1, -0.64, headY, -2.2));
  headlightParts.push(boxAt(0.42, 0.08, 0.1, 0.64, headY, -2.2));
  bodyGroup.add(new THREE.Mesh(mergeSafe(headlightParts), headlightLedMat));

  const beamGeo = createDualBeamGeo(0.66, 0.04, -2.25, 16, 2.3);
  const beamMat = new THREE.MeshBasicMaterial({
    map: getHeadlightBeamTexture(),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.55,
  });
  bodyGroup.add(new THREE.Mesh(beamGeo, beamMat));

  // Taillights (brakeLightMat)
  const tailY = carId === 'rhino' ? 0.86 : 0.58;
  taillightParts.push(boxAt(1.76, 0.08, 0.08, 0, tailY, 2.22));
  taillightParts.push(boxAt(0.36, 0.14, 0.08, -0.68, tailY, 2.23));
  taillightParts.push(boxAt(0.36, 0.14, 0.08, 0.68, tailY, 2.23));
  bodyGroup.add(new THREE.Mesh(mergeSafe(taillightParts), brakeLightMat));

  // Exhausts + Nitro Flame Cones
  for (const side of [-1, 1] as const) {
    const pipe = new THREE.CylinderGeometry(0.095, 0.115, 0.22, 8);
    pipe.rotateX(Math.PI / 2);
    pipe.translate(side * 0.42, exhaustY, 2.2);
    chromeParts.push(pipe);
  }
  bodyGroup.add(new THREE.Mesh(mergeSafe(chromeParts), chromeMat));

  const flameGeo = new THREE.ConeGeometry(0.15, 1.45, 8);
  flameGeo.translate(0, 0.725, 0);
  flameGeo.rotateX(Math.PI / 2);

  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const leftFlame = new THREE.Mesh(flameGeo, flameMat);
  leftFlame.position.set(-0.42, exhaustY, 2.24);
  leftFlame.visible = false;
  bodyGroup.add(leftFlame);

  const rightFlame = new THREE.Mesh(flameGeo, flameMat);
  rightFlame.position.set(0.42, exhaustY, 2.24);
  rightFlame.visible = false;
  bodyGroup.add(rightFlame);

  // 4 Animated 5-Spoke Alloy Wheels + Merged Static Brake Calipers
  const wheelAssets = getSharedWheelAssets();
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
  shieldGeo.scale(1.48, 0.92, 2.75);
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

  return {
    group,
    bodyGroup,
    wheels,
    frontWheels,
    leftFlame,
    rightFlame,
    underglow,
    underglowMat,
    paintMat,
    brakeLightMat,
    shieldMesh,
    hoodAnchor,
  };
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
let _trafficGlassMat: THREE.MeshStandardMaterial | null = null;
let _trafficDarkMat: THREE.MeshLambertMaterial | null = null;
let _trafficChromeMat: THREE.MeshStandardMaterial | null = null;
let _trafficTrailerMat: THREE.MeshLambertMaterial | null = null;
let _taillightMat: THREE.MeshBasicMaterial | null = null;
let _headlightMat: THREE.MeshBasicMaterial | null = null;
let _blinkerMat: THREE.MeshBasicMaterial | null = null;
let _highBeamMat: THREE.MeshBasicMaterial | null = null;
let _busWindowMat: THREE.MeshBasicMaterial | null = null;
let _chevronMat: THREE.MeshBasicMaterial | null = null;

function getTrafficSharedMats() {
  if (!_trafficShadowMat) {
    const envMap = getSharedReflectionEnvMap();
    _trafficShadowMat = new THREE.MeshBasicMaterial({
      map: getShadowTexture(),
      transparent: true,
      depthWrite: false,
    });
    _trafficGlassMat = new THREE.MeshStandardMaterial({
      color: 0x09111d,
      metalness: 0.9,
      roughness: 0.1,
      envMap,
      envMapIntensity: 0.95,
    });
    _trafficDarkMat = new THREE.MeshLambertMaterial({ color: 0x16181f });
    _trafficChromeMat = new THREE.MeshStandardMaterial({
      color: 0xdbe2ea,
      metalness: 0.9,
      roughness: 0.18,
      envMap,
      envMapIntensity: 0.85,
    });
    _trafficTrailerMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
    _taillightMat = new THREE.MeshBasicMaterial({ color: 0xff1e38 });
    _headlightMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    _blinkerMat = new THREE.MeshBasicMaterial({ color: 0xffa500 });
    _highBeamMat = new THREE.MeshBasicMaterial({
      map: getHeadlightBeamTexture(),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.68,
    });
    _busWindowMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });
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

  const paintMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    metalness: 0.8,
    roughness: 0.24,
    envMap: getSharedReflectionEnvMap(),
    envMapIntensity: 0.9,
  });

  group.add(new THREE.Mesh(geos.shadowGeo, mats.shadowMat));
  group.add(new THREE.Mesh(geos.paintGeo, paintMat));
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
    paintMat,
  };
}

// ---------------------------------------------------------------------------
// Pickups (Coins & Nitro Cells)
// ---------------------------------------------------------------------------

let _coinRimGeo: THREE.CylinderGeometry | null = null;
let _coinCoreGeo: THREE.OctahedronGeometry | null = null;
let _coinRimMat: THREE.MeshStandardMaterial | null = null;
let _coinCoreMat: THREE.MeshBasicMaterial | null = null;

export function createCoinMesh(): THREE.Group {
  if (!_coinRimGeo) {
    _coinRimGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.14, 12);
    _coinRimGeo.rotateX(Math.PI / 2);
    _coinCoreGeo = new THREE.OctahedronGeometry(0.26, 0);
    _coinRimMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0x6b4500,
      metalness: 0.9,
      roughness: 0.18,
      envMap: getSharedReflectionEnvMap(),
      envMapIntensity: 0.85,
    });
    _coinCoreMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  }

  const group = new THREE.Group();
  const rim = new THREE.Mesh(_coinRimGeo, _coinRimMat!);
  rim.position.y = 0.85;
  group.add(rim);

  const core = new THREE.Mesh(_coinCoreGeo!, _coinCoreMat!);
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

// ---------------------------------------------------------------------------
// Skid Marks & Tire Smoke (Pooled Effect Meshes)
// ---------------------------------------------------------------------------

let _skidGeo: THREE.PlaneGeometry | null = null;
let _smokeGeo: THREE.PlaneGeometry | null = null;

export function createSkidMarkMesh(): THREE.Mesh {
  if (!_skidGeo) {
    _skidGeo = new THREE.PlaneGeometry(0.36, 1.35);
    _skidGeo.rotateX(-Math.PI / 2);
  }
  const mat = new THREE.MeshBasicMaterial({
    map: getSkidMarkTexture(),
    transparent: true,
    depthWrite: false,
    opacity: 0.68,
  });
  const mesh = new THREE.Mesh(_skidGeo, mat);
  mesh.visible = false;
  return mesh;
}

export function createTireSmokeMesh(): THREE.Mesh {
  if (!_smokeGeo) {
    _smokeGeo = new THREE.PlaneGeometry(1.15, 1.15);
  }
  const mat = new THREE.MeshBasicMaterial({
    map: getTireSmokeTexture(),
    color: 0xe2e8f0,
    transparent: true,
    depthWrite: false,
    opacity: 0.45,
  });
  const mesh = new THREE.Mesh(_smokeGeo, mat);
  mesh.visible = false;
  return mesh;
}

// ---------------------------------------------------------------------------
// Realistic Asphalt Road & Merged 3-Zone Chunks
// ---------------------------------------------------------------------------

let _roadDeckGeo: THREE.PlaneGeometry | null = null;
let _laneDashesGeo: THREE.BufferGeometry | null = null;
let _guardrailGeo: THREE.BufferGeometry | null = null;
let _reflectorGeo: THREE.BufferGeometry | null = null;
let _mergedShoulderGeo: THREE.BufferGeometry | null = null;
let _palmTrunksGeo: THREE.BufferGeometry | null = null;
let _palmCrownsGeo: THREE.BufferGeometry | null = null;
let _lampPoleGeo: THREE.BufferGeometry | null = null;
let _lampBulbGeo: THREE.BufferGeometry | null = null;
let _lampGlowGeo: THREE.BufferGeometry | null = null;
let _gantryFrameGeo: THREE.BufferGeometry | null = null;
let _signBoardGeo: THREE.BoxGeometry | null = null;
let _bridgeWaterGeo: THREE.PlaneGeometry | null = null;
let _bridgeStructGeo: THREE.BufferGeometry | null = null;
let _bridgeSteelGeo: THREE.BufferGeometry | null = null;
let _bridgeAccentsGeo: THREE.BufferGeometry | null = null;
let _desertCactiGeo: THREE.BufferGeometry | null = null;
let _forestBanksGeo: THREE.BufferGeometry | null = null;
let _forestLakeGeo: THREE.BufferGeometry | null = null;
let _forestPineTrunksGeo: THREE.BufferGeometry | null = null;
let _forestPineCrownsGeo: THREE.BufferGeometry | null = null;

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
      parts.push(boxAt(0.08, 0.14, 0.16, side * (halfRoad + 0.45), 0.64, z));
    }
  }
  return mergeSafe(parts);
}

function createMergedStreetlightAssets() {
  const halfRoad = ROAD_WIDTH * 0.5;
  const poleParts: THREE.BufferGeometry[] = [];
  const bulbParts: THREE.BufferGeometry[] = [];
  const glowParts: THREE.BufferGeometry[] = [];

  for (const side of [-1, 1] as const) {
    for (const z of [-10, 10]) {
      const xBase = side * (halfRoad + 1.15);
      const pole = new THREE.CylinderGeometry(0.1, 0.14, 7.6, 6);
      pole.translate(xBase, 3.8, z);
      poleParts.push(pole);

      poleParts.push(boxAt(2.1, 0.12, 0.14, xBase - side * 1.0, 7.55, z));
      bulbParts.push(boxAt(0.55, 0.12, 0.24, xBase - side * 1.85, 7.46, z));

      const glow = new THREE.PlaneGeometry(3.8, 7.2);
      glow.translate(xBase - side * 1.85, 3.85, z);
      glowParts.push(glow);
    }
  }

  return {
    poleGeo: mergeSafe(poleParts),
    bulbGeo: mergeSafe(bulbParts),
    glowGeo: mergeSafe(glowParts),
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

    // Merged left + right ground shoulders
    const shoulderParts: THREE.BufferGeometry[] = [];
    for (const side of [-1, 1] as const) {
      const sh = new THREE.PlaneGeometry(65, CHUNK_LENGTH);
      sh.rotateX(-Math.PI / 2);
      sh.translate(side * (halfRoad + 33), -0.04, 0);
      shoulderParts.push(sh);
    }
    _mergedShoulderGeo = mergeSafe(shoulderParts);

    // Merged 4 palm trunks & 4 palm crowns
    const trunkParts: THREE.BufferGeometry[] = [];
    const crownParts: THREE.BufferGeometry[] = [];
    for (const side of [-1, 1] as const) {
      for (const tz of [-14, 6]) {
        const trunk = new THREE.CylinderGeometry(0.14, 0.22, 6.5, 6);
        trunk.translate(side * (halfRoad + 3.4), 3.2, tz);
        trunkParts.push(trunk);

        const crown = new THREE.ConeGeometry(2.1, 1.9, 7);
        crown.translate(side * (halfRoad + 3.4), 6.8, tz);
        crownParts.push(crown);
      }
    }
    _palmTrunksGeo = mergeSafe(trunkParts);
    _palmCrownsGeo = mergeSafe(crownParts);

    const lightAssets = createMergedStreetlightAssets();
    _lampPoleGeo = lightAssets.poleGeo;
    _lampBulbGeo = lightAssets.bulbGeo;
    _lampGlowGeo = lightAssets.glowGeo;

    // Merged highway gantry frame
    _gantryFrameGeo = mergeSafe([
      boxAt(0.42, 7.8, 0.42, -(halfRoad + 1.4), 3.9, 0),
      boxAt(0.42, 7.8, 0.42, halfRoad + 1.4, 3.9, 0),
      boxAt(ROAD_WIDTH + 3.4, 0.45, 0.45, 0, 7.55, 0),
    ]);
    _signBoardGeo = new THREE.BoxGeometry(9.6, 2.3, 0.18);

    // Bridge merged props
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
      accentParts.push(boxAt(0.45, 0.35, 0.45, side * (halfRoad + 1.45), 15.6, 0));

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

    // Desert merged saguaro cacti
    const cactiParts: THREE.BufferGeometry[] = [];
    for (const side of [-1, 1] as const) {
      for (const cz of [-13, 7]) {
        const cx = side * (halfRoad + 4.8);
        cactiParts.push(boxAt(0.45, 3.6, 0.45, cx, 1.8, cz));
        cactiParts.push(boxAt(0.75, 0.34, 0.34, cx - 0.5, 2.1, cz));
        cactiParts.push(boxAt(0.32, 1.1, 0.32, cx - 0.85, 2.55, cz));
        cactiParts.push(boxAt(0.75, 0.34, 0.34, cx + 0.5, 1.75, cz));
        cactiParts.push(boxAt(0.32, 1.0, 0.32, cx + 0.85, 2.15, cz));
      }
    }
    _desertCactiGeo = mergeSafe(cactiParts);

    // Forest grassy banks, lakeside water planes, and 2-tier pine trees
    const bankParts: THREE.BufferGeometry[] = [];
    const lakeParts: THREE.BufferGeometry[] = [];
    const pineTrunkParts: THREE.BufferGeometry[] = [];
    const pineCrownParts: THREE.BufferGeometry[] = [];
    for (const side of [-1, 1] as const) {
      const bank = new THREE.PlaneGeometry(11, CHUNK_LENGTH);
      bank.rotateX(-Math.PI / 2);
      bank.translate(side * (halfRoad + 6.0), -0.03, 0);
      bankParts.push(bank);

      const lake = new THREE.PlaneGeometry(70, CHUNK_LENGTH);
      lake.rotateX(-Math.PI / 2);
      lake.translate(side * (halfRoad + 46), -0.35, 0);
      lakeParts.push(lake);

      for (const pz of [-15, -5, 5, 15]) {
        const px = side * (halfRoad + 3.6 + ((Math.abs(pz) % 10) === 5 ? 2.4 : 0));
        const trunk = new THREE.CylinderGeometry(0.18, 0.28, 3.2, 6);
        trunk.translate(px, 1.6, pz);
        pineTrunkParts.push(trunk);

        const c1 = new THREE.ConeGeometry(2.1, 4.4, 7);
        c1.translate(px, 4.6, pz);
        pineCrownParts.push(c1);

        const c2 = new THREE.ConeGeometry(1.55, 3.6, 7);
        c2.translate(px, 6.7, pz);
        pineCrownParts.push(c2);
      }
    }
    _forestBanksGeo = mergeSafe(bankParts);
    _forestLakeGeo = mergeSafe(lakeParts);
    _forestPineTrunksGeo = mergeSafe(pineTrunkParts);
    _forestPineCrownsGeo = mergeSafe(pineCrownParts);
  }

  return {
    roadDeckGeo: _roadDeckGeo,
    laneDashesGeo: _laneDashesGeo!,
    guardrailGeo: _guardrailGeo!,
    reflectorGeo: _reflectorGeo!,
    mergedShoulderGeo: _mergedShoulderGeo!,
    palmTrunksGeo: _palmTrunksGeo!,
    palmCrownsGeo: _palmCrownsGeo!,
    lampPoleGeo: _lampPoleGeo!,
    lampBulbGeo: _lampBulbGeo!,
    lampGlowGeo: _lampGlowGeo!,
    gantryFrameGeo: _gantryFrameGeo!,
    signBoardGeo: _signBoardGeo!,
    bridgeWaterGeo: _bridgeWaterGeo!,
    bridgeStructGeo: _bridgeStructGeo!,
    bridgeSteelGeo: _bridgeSteelGeo!,
    bridgeAccentsGeo: _bridgeAccentsGeo!,
    desertCactiGeo: _desertCactiGeo!,
    forestBanksGeo: _forestBanksGeo!,
    forestLakeGeo: _forestLakeGeo!,
    forestPineTrunksGeo: _forestPineTrunksGeo!,
    forestPineCrownsGeo: _forestPineCrownsGeo!,
  };
}

let _dashMat: THREE.MeshBasicMaterial | null = null;
let _steelMat: THREE.MeshLambertMaterial | null = null;
let _reflectorMat: THREE.MeshBasicMaterial | null = null;
let _lampGlowMat: THREE.MeshBasicMaterial | null = null;
let _sunsetShoulderMat: THREE.MeshLambertMaterial | null = null;
let _sunsetBuildingMat: THREE.MeshLambertMaterial | null = null;
let _palmTrunkMat: THREE.MeshLambertMaterial | null = null;
let _palmCrownMat: THREE.MeshLambertMaterial | null = null;
let _midnightShoulderMat: THREE.MeshLambertMaterial | null = null;
let _midnightBuildingMat: THREE.MeshLambertMaterial | null = null;
let _bridgeStructureMat: THREE.MeshLambertMaterial | null = null;
let _desertShoulderMat: THREE.MeshLambertMaterial | null = null;
let _desertMesaMat: THREE.MeshLambertMaterial | null = null;
let _desertCactusMat: THREE.MeshLambertMaterial | null = null;
let _forestBankMat: THREE.MeshLambertMaterial | null = null;
let _forestPineTrunkMat: THREE.MeshLambertMaterial | null = null;
let _forestPineCrownMat: THREE.MeshLambertMaterial | null = null;
let _signMats: THREE.MeshBasicMaterial[] = [];

function getChunkSharedMaterials() {
  if (!_dashMat) {
    _dashMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9 });
    _steelMat = new THREE.MeshLambertMaterial({ color: 0x64748b });
    _reflectorMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    _lampGlowMat = new THREE.MeshBasicMaterial({
      map: getStreetGlowTexture(),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      opacity: 0.52,
    });
    _sunsetShoulderMat = new THREE.MeshLambertMaterial({ color: 0x2d2424 });
    _sunsetBuildingMat = new THREE.MeshLambertMaterial({ color: 0x251b29 });
    _palmTrunkMat = new THREE.MeshLambertMaterial({ color: 0x2a1f1d });
    _palmCrownMat = new THREE.MeshLambertMaterial({ color: 0x1e2c22 });
    _midnightShoulderMat = new THREE.MeshLambertMaterial({ color: 0x0d121d });
    _midnightBuildingMat = new THREE.MeshLambertMaterial({ map: getLitWindowTexture() });
    _bridgeStructureMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
    _desertShoulderMat = new THREE.MeshLambertMaterial({ color: 0xc28542 });
    _desertMesaMat = new THREE.MeshLambertMaterial({ color: 0x9e5633 });
    _desertCactusMat = new THREE.MeshLambertMaterial({ color: 0x2f6b3c });
    _forestBankMat = new THREE.MeshLambertMaterial({ color: 0x244c2e });
    _forestPineTrunkMat = new THREE.MeshLambertMaterial({ color: 0x3f2a1d });
    _forestPineCrownMat = new THREE.MeshLambertMaterial({ color: 0x1b5e38 });
    _signMats = getSignTextures().map((tex) => new THREE.MeshBasicMaterial({ map: tex }));
  }

  return {
    dashMat: _dashMat,
    steelMat: _steelMat!,
    reflectorMat: _reflectorMat!,
    lampGlowMat: _lampGlowMat!,
    sunsetShoulderMat: _sunsetShoulderMat!,
    sunsetBuildingMat: _sunsetBuildingMat!,
    palmTrunkMat: _palmTrunkMat!,
    palmCrownMat: _palmCrownMat!,
    midnightShoulderMat: _midnightShoulderMat!,
    midnightBuildingMat: _midnightBuildingMat!,
    bridgeStructureMat: _bridgeStructureMat!,
    desertShoulderMat: _desertShoulderMat!,
    desertMesaMat: _desertMesaMat!,
    desertCactusMat: _desertCactusMat!,
    forestBankMat: _forestBankMat!,
    forestPineTrunkMat: _forestPineTrunkMat!,
    forestPineCrownMat: _forestPineCrownMat!,
    signMats: _signMats,
  };
}

let _chunkBuildCounter = 0;

export function createRoadChunkMeshes(): RoadChunkMeshes {
  const chunkIdx = _chunkBuildCounter++;
  const geo = getSharedChunkGeometries();
  const shared = getChunkSharedMaterials();

  const group = new THREE.Group();

  const roadMat = new THREE.MeshLambertMaterial({
    map: getAsphaltTexture(),
    color: 0xffffff,
  });
  const accentMat = new THREE.MeshBasicMaterial({ color: 0xffb74d });
  const waterMat = new THREE.MeshStandardMaterial({
    map: getWaterTexture(),
    color: 0x1e4e6e,
    metalness: 0.82,
    roughness: 0.2,
    envMap: getSharedReflectionEnvMap(),
    envMapIntensity: 0.9,
  });

  // Base highway deck + dashes + guardrails + reflectors (4 draw calls)
  group.add(new THREE.Mesh(geo.roadDeckGeo, roadMat));
  group.add(new THREE.Mesh(geo.laneDashesGeo, shared.dashMat));
  group.add(new THREE.Mesh(geo.guardrailGeo, shared.steelMat));
  group.add(new THREE.Mesh(geo.reflectorGeo, shared.reflectorMat));

  const hasGantry = chunkIdx % 3 === 1;
  const signMat = shared.signMats[chunkIdx % shared.signMats.length]!;

  // -------------------------------------------------------------------------
  // 1. Sunset Golden Highway Props (merged shoulders, buildings, palms)
  // -------------------------------------------------------------------------
  const sunsetProps = new THREE.Group();
  sunsetProps.add(new THREE.Mesh(geo.mergedShoulderGeo, shared.sunsetShoulderMat));

  const sunsetBuildingParts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1] as const) {
    const bH = 14 + ((chunkIdx * 7 + (side > 0 ? 5 : 0)) % 14);
    sunsetBuildingParts.push(boxAt(9, bH, 12, side * 24, bH * 0.5, -8));

    const b2H = 18 + ((chunkIdx * 11 + (side > 0 ? 3 : 7)) % 16);
    sunsetBuildingParts.push(boxAt(11, b2H, 14, side * 30, b2H * 0.5, 11));
  }
  sunsetProps.add(new THREE.Mesh(mergeSafe(sunsetBuildingParts), shared.sunsetBuildingMat));
  sunsetProps.add(new THREE.Mesh(geo.palmTrunksGeo, shared.palmTrunkMat));
  sunsetProps.add(new THREE.Mesh(geo.palmCrownsGeo, shared.palmCrownMat));

  sunsetProps.add(new THREE.Mesh(geo.lampPoleGeo, shared.steelMat));
  sunsetProps.add(new THREE.Mesh(geo.lampBulbGeo, accentMat));
  sunsetProps.add(new THREE.Mesh(geo.lampGlowGeo, shared.lampGlowMat));

  if (hasGantry) {
    sunsetProps.add(new THREE.Mesh(geo.gantryFrameGeo, shared.steelMat));
    const board = new THREE.Mesh(geo.signBoardGeo, signMat);
    board.position.set(0, 7.6, 0.22);
    sunsetProps.add(board);
  }
  group.add(sunsetProps);

  // -------------------------------------------------------------------------
  // 2. Midnight Express City Props (merged shoulders, skyscrapers)
  // -------------------------------------------------------------------------
  const midnightProps = new THREE.Group();
  midnightProps.visible = false;

  midnightProps.add(new THREE.Mesh(geo.mergedShoulderGeo, shared.midnightShoulderMat));

  const midnightBuildingParts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1] as const) {
    const t1H = 22 + ((chunkIdx * 9 + (side > 0 ? 6 : 2)) % 18);
    midnightBuildingParts.push(boxAt(8.5, t1H, 10.5, side * 16.5, t1H * 0.5, -10));

    const t2H = 28 + ((chunkIdx * 13 + (side > 0 ? 2 : 9)) % 20);
    midnightBuildingParts.push(boxAt(9.5, t2H, 11.5, side * 20.5, t2H * 0.5, 10));
  }
  midnightProps.add(
    new THREE.Mesh(mergeSafe(midnightBuildingParts), shared.midnightBuildingMat)
  );

  midnightProps.add(new THREE.Mesh(geo.lampPoleGeo, shared.steelMat));
  midnightProps.add(new THREE.Mesh(geo.lampBulbGeo, accentMat));
  midnightProps.add(new THREE.Mesh(geo.lampGlowGeo, shared.lampGlowMat));

  if (hasGantry) {
    midnightProps.add(new THREE.Mesh(geo.gantryFrameGeo, shared.steelMat));
    const board = new THREE.Mesh(geo.signBoardGeo, signMat);
    board.position.set(0, 7.6, 0.22);
    midnightProps.add(board);
  }
  group.add(midnightProps);

  // -------------------------------------------------------------------------
  // 3. Coastal Sea Bridge Props (merged structure, steel cables+poles, beacons)
  // -------------------------------------------------------------------------
  const bridgeProps = new THREE.Group();
  bridgeProps.visible = false;

  const water = new THREE.Mesh(geo.bridgeWaterGeo, waterMat);
  water.position.set(0, -3.8, 0);
  bridgeProps.add(water);

  bridgeProps.add(new THREE.Mesh(geo.bridgeStructGeo, shared.bridgeStructureMat));
  bridgeProps.add(new THREE.Mesh(geo.bridgeSteelGeo, shared.steelMat));
  bridgeProps.add(new THREE.Mesh(geo.bridgeAccentsGeo, accentMat));
  group.add(bridgeProps);

  // -------------------------------------------------------------------------
  // 4. Golden Desert Canyon Props (sand shoulders, stepped mesas, saguaro cacti)
  // -------------------------------------------------------------------------
  const desertProps = new THREE.Group();
  desertProps.visible = false;

  desertProps.add(new THREE.Mesh(geo.mergedShoulderGeo, shared.desertShoulderMat));
  const mesaParts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1] as const) {
    const mH = 10 + ((chunkIdx * 5 + (side > 0 ? 4 : 1)) % 10);
    mesaParts.push(boxAt(14, mH, 16, side * 26, mH * 0.5, -8));
    mesaParts.push(boxAt(9, mH * 0.45, 10, side * 26, mH + mH * 0.22, -8));

    const m2H = 13 + ((chunkIdx * 9 + (side > 0 ? 2 : 6)) % 12);
    mesaParts.push(boxAt(16, m2H, 18, side * 32, m2H * 0.5, 11));
    mesaParts.push(boxAt(10, m2H * 0.4, 11, side * 32, m2H + m2H * 0.2, 11));
  }
  desertProps.add(new THREE.Mesh(mergeSafe(mesaParts), shared.desertMesaMat));
  desertProps.add(new THREE.Mesh(geo.desertCactiGeo, shared.desertCactusMat));
  desertProps.add(new THREE.Mesh(geo.lampPoleGeo, shared.steelMat));
  desertProps.add(new THREE.Mesh(geo.lampBulbGeo, accentMat));
  group.add(desertProps);

  // -------------------------------------------------------------------------
  // 5. Emerald Lake & Forest Props (grassy banks, pine trees, shimmering lake)
  // -------------------------------------------------------------------------
  const forestProps = new THREE.Group();
  forestProps.visible = false;

  forestProps.add(new THREE.Mesh(geo.forestBanksGeo, shared.forestBankMat));
  forestProps.add(new THREE.Mesh(geo.forestLakeGeo, waterMat));
  forestProps.add(new THREE.Mesh(geo.forestPineTrunksGeo, shared.forestPineTrunkMat));
  forestProps.add(new THREE.Mesh(geo.forestPineCrownsGeo, shared.forestPineCrownMat));
  forestProps.add(new THREE.Mesh(geo.lampPoleGeo, shared.steelMat));
  forestProps.add(new THREE.Mesh(geo.lampBulbGeo, accentMat));
  forestProps.add(new THREE.Mesh(geo.lampGlowGeo, shared.lampGlowMat));
  group.add(forestProps);

  return {
    group,
    sunsetProps,
    midnightProps,
    bridgeProps,
    desertProps,
    forestProps,
    roadMat,
    accentMat,
    waterMat,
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
