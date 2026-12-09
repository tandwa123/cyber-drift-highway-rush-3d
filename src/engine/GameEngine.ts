import * as THREE from 'three';
import { QUALITY_DPR, type QualityPreset } from '../config/constants';
import { ZONES } from '../config/zones';
import { CameraRig } from './CameraRig';

export class GameEngine {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly cameraRig: CameraRig;
  readonly fog: THREE.FogExp2;

  private _quality: QualityPreset = 'medium';
  private readonly _canvas: HTMLCanvasElement;
  private readonly _handleResizeBound: () => void;

  constructor(canvas: HTMLCanvasElement) {
    this._canvas = canvas;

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
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = false;

    this.setupLighting();

    this._handleResizeBound = this.handleResize.bind(this);
    window.addEventListener('resize', this._handleResizeBound);

    this.setQuality(this._quality);
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight(0xffd6b8, 0x1c202b, 1.1);
    this.scene.add(hemi);

    const sunLight = new THREE.DirectionalLight(0xffcf99, 1.85);
    sunLight.position.set(16, 18, -32);
    this.scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.8);
    rimLight.position.set(-16, 10, 14);
    this.scene.add(rimLight);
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
