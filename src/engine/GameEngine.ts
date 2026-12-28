import * as THREE from 'three';
import { QUALITY_DPR, type QualityPreset } from '../config/constants';
import { ZONES, type ZonePalette } from '../config/zones';
import { CameraRig } from './CameraRig';

export class GameEngine {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly cameraRig: CameraRig;
  readonly fog: THREE.FogExp2;

  private readonly _hemi: THREE.HemisphereLight;
  private readonly _sunLight: THREE.DirectionalLight;
  private readonly _rimLight: THREE.DirectionalLight;
  private readonly _colorA = new THREE.Color();
  private readonly _colorB = new THREE.Color();

  private _quality: QualityPreset = 'medium';
  private readonly _canvas: HTMLCanvasElement;
  private readonly _handleResizeBound: () => void;

  constructor(canvas: HTMLCanvasElement, initialQuality: QualityPreset = 'medium') {
    this._canvas = canvas;
    this._quality = initialQuality;

    const initialZone = ZONES[0]!;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(initialZone.skyColor);
    this.fog = new THREE.FogExp2(initialZone.fogColor, initialZone.fogDensity);
    this.scene.fog = this.fog;

    const width = canvas.clientWidth || window.innerWidth || 1280;
    const height = canvas.clientHeight || window.innerHeight || 720;

    this.camera = new THREE.PerspectiveCamera(60, width / height, 0.2, 500);
    this.cameraRig = new CameraRig(this.camera);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: initialQuality !== 'low',
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = false;

    this._hemi = new THREE.HemisphereLight(
      initialZone.hemiSky,
      initialZone.hemiGround,
      initialZone.hemiIntensity
    );
    this.scene.add(this._hemi);

    this._sunLight = new THREE.DirectionalLight(
      initialZone.sunColor,
      initialZone.sunIntensity
    );
    this._sunLight.position.set(16, 18, -32);
    this.scene.add(this._sunLight);

    this._rimLight = new THREE.DirectionalLight(
      initialZone.rimColor,
      initialZone.rimIntensity
    );
    this._rimLight.position.set(-16, 10, 14);
    this.scene.add(this._rimLight);

    this._handleResizeBound = this.handleResize.bind(this);
    window.addEventListener('resize', this._handleResizeBound);

    this.setQuality(this._quality);
  }

  /**
   * Smoothly blends Hemisphere, Key (Sun), and Rim lighting between two zones with zero allocations.
   */
  applyZoneLighting(current: ZonePalette, next: ZonePalette, blend: number): void {
    this._colorA.setHex(current.hemiSky);
    this._colorB.setHex(next.hemiSky);
    this._hemi.color.copy(this._colorA).lerp(this._colorB, blend);

    this._colorA.setHex(current.hemiGround);
    this._colorB.setHex(next.hemiGround);
    this._hemi.groundColor.copy(this._colorA).lerp(this._colorB, blend);

    this._hemi.intensity =
      current.hemiIntensity + (next.hemiIntensity - current.hemiIntensity) * blend;

    this._colorA.setHex(current.sunColor);
    this._colorB.setHex(next.sunColor);
    this._sunLight.color.copy(this._colorA).lerp(this._colorB, blend);
    this._sunLight.intensity =
      current.sunIntensity + (next.sunIntensity - current.sunIntensity) * blend;

    this._colorA.setHex(current.rimColor);
    this._colorB.setHex(next.rimColor);
    this._rimLight.color.copy(this._colorA).lerp(this._colorB, blend);
    this._rimLight.intensity =
      current.rimIntensity + (next.rimIntensity - current.rimIntensity) * blend;
  }

  private handleResize(): void {
    const width = this._canvas.clientWidth || window.innerWidth || 1280;
    const height = this._canvas.clientHeight || window.innerHeight || 720;
    if (width <= 0 || height <= 0) return;

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  setQuality(preset: QualityPreset): void {
    this._quality = preset;
    const maxDpr = QUALITY_DPR[preset];
    const deviceDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    this.renderer.setPixelRatio(Math.min(deviceDpr, maxDpr));
    this.handleResize();
  }

  getQuality(): QualityPreset {
    return this._quality;
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    window.removeEventListener('resize', this._handleResizeBound);
    this.renderer.dispose();
  }
}
