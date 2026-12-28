# Cyber Drift: Highway Rush 3D — Complete Game Blueprint

**Target Platform:** Google Play Store (Android APK / AAB via Capacitor) + Web Preview  
**Tech Stack:** Three.js + Vite + TypeScript (strict) + Capacitor v7  
**Visual Style:** Zero-Blur Low-Poly 3D Synthwave Cyberpunk (60 FPS `InstancedMesh` Architecture)  

---

## 1. Completed Architecture (Phases 1–4)

| Pillar | Shipped Design |
| :--- | :--- |
| **Core Mode** | **Endless Highway + Mission Mode + Final Cyber Boss Chase** — 4-lane highway, traffic weaving, drift combos, near-miss chains, jump ramps, power-ups (Magnet, Shield, Nitro Cells), and Zone 5 Cyber Interceptor laser chase (`+200 BOSS DODGE!`). |
| **5 Dynamic Cyber Zones** | Distance-cycled (`4,000m` loop) with dynamic `GameEngine` lighting (`hemi`, `sunLight`, `rimLight`):<br>1. `Neon Night City` (`0–800m`) — Skyscrapers & cyan/magenta cyber arches<br>2. `Rainy Cyber Highway` (`800–1,600m`) — Wet shiny asphalt & `InstancedMesh` rain<br>3. `Hyperlight Neon Tunnel` (`1,600–2,400m`) — Closed hexagonal ribs & pulsing laser rings<br>4. `Sunset Cyber Bridge` (`2,400–3,200m`) — Cable-stayed bridge, sunset disc & ocean reflection<br>5. `Cyber Boss Interceptor` (`3,200–4,000m`) — Laser lane-lock warnings & dodge bonus |
| **60 FPS Engine & VFX** | `InstancedMesh` rendering for **skid marks (90)**, **tire smoke (48)**, **coins (48)**, **rain drops (140)**, **speed lines (36)**, and **neon sparks (40)** (~7 draw calls total). Shared singleton road/accent/water materials + cached `MeshLambertMaterial` traffic paints. Zero CSS `backdrop-filter: blur(...)`. |
| **Two-Thumb Controls** | Landscape-locked mobile ergonomics with zero `pointerleave` cut-outs:<br>• **Classic Two-Thumb (default):** Left `◀ LEFT` / `▶ RIGHT` pad with seamless **Thumb-Slide**, right `NITRO` / `DRIFT` / `BRAKE` arc<br>• **Swipe / Touch-Drag:** Left-half smooth analog steering with floating knob<br>• **Split-Edge:** `◀` left edge, `▶` right edge, stacked action arc<br>• **Gyro Tilt:** Optional `DeviceOrientation` steering<br>• **PC Keyboard:** `A/D` or `◀/▶` steer, `S`/`Down` Brake, `Shift` Drift, `Space`/`W`/`Up` Nitro, `C` Camera, `Esc`/`P` Pause<br>• **Quick Control Tutorial:** 5-second auto-dismissing guide tailored to the active steering mode |
| **Splash, Menu & Garage** | Instant inline cyberpunk **Splash/Loading screen** (~0.95s smooth fade-out), **open live-3D Main Menu** (100% unobstructed car & highway center), **6 Cyber Cars** with drag inertia + spring-pop Garage turntable, 5-level stat upgrades, paint & underglow customization. |
| **Single-Context Audio** | Single shared `AudioContext` (`AudioCore.ts`) powering both procedural `SynthSfx` and zone-reactive `AudioManager` Synthwave music (`114–134 BPM` mood shifts, pause ducking, instant background suspend/mute). |
| **Save, Ads & Android** | Offline save via `@capacitor/preferences` (`localStorage` fallback), isolated `AdService` (`MockAdProvider` ready for AdMob), `@capacitor/haptics`, `@capacitor/status-bar`, `@capacitor/screen-orientation`, and `@capacitor/app` (**Hardware Back navigation + Exit Confirm + pause/resume lifecycle**). Android release uses `minifyEnabled true` + `shrinkResources true` with Capacitor-safe ProGuard rules. |

---

## 2. Project Structure

```text
cyber-drift-highway-rush-3d/
├── GEMINI.md                     # Engineering, performance & Play Store rules
├── BLUEPRINT.md                  # Updated game design & completed architecture guide
├── .gitignore                    # Protects keystores, build artifacts, dist & node_modules
├── package.json                  # Lightweight deps (three, vite, ts, @capacitor/*)
├── tsconfig.json                 # Strict TypeScript config
├── vite.config.ts                # base: './', manual three chunk
├── capacitor.config.ts           # com.antigravity.cyberdrift, landscape config
├── index.html                    # Mobile viewport, inline SVG favicon & instant Splash screen
├── src/
│   ├── main.ts                   # Bootstrap, loop, Splash fade-out, Capacitor lifecycle & back button
│   ├── style.css                 # Zero-blur neon UI, Two-Thumb/Swipe/Split controls, open Menu
│   ├── config/
│   │   ├── constants.ts          # Road, physics (incl. brake), SteeringMode & VFX pool sizes
│   │   ├── cars.ts               # 6 Cyber Cars, upgrades, paint & underglow swatches
│   │   ├── zones.ts              # 5 Cyber Zones & dynamic lighting palettes
│   │   └── missions.ts           # Mission pool & reward templates
│   ├── engine/
│   │   ├── GameEngine.ts         # WebGLRenderer, dynamic zone lighting & DPR quality scaling
│   │   ├── CameraRig.ts          # Chase & Hood cams, FOV kick, roll & shake
│   │   ├── ObjectPool.ts         # Reusable object pool
│   │   └── ProceduralMeshes.ts   # Shared mats, cars, traffic cache, 5-zone chunks & Boss rig
│   ├── game/
│   │   ├── GameState.ts          # Phase types, InputState (incl. brake) & RunSnapshot
│   │   ├── PlayerCar.ts          # Arcade steering/drift/brake/nitro + InstancedMesh skid/smoke
│   │   ├── HighwayManager.ts     # 5-zone chunk recycler + dynamic lighting & wet road sheen
│   │   ├── TrafficManager.ts     # Lane-safe cyber traffic with shared Lambert paint cache
│   │   ├── PickupManager.ts      # InstancedMesh coins + Nitro, Magnet, Shield & Jump Ramps
│   │   ├── VfxManager.ts         # InstancedMesh rain drops, speed lines & neon sparks
│   │   ├── BossManager.ts        # Zone 5 Cyber Boss Interceptor, laser lane-alerts & dodge bonus
│   │   ├── MissionManager.ts     # 3 active rotating missions
│   │   └── ScoreSystem.ts        # Score, drift combo, near-miss combo & high score
│   ├── audio/
│   │   ├── AudioCore.ts          # Single shared AudioContext & noise buffer + suspend/resume
│   │   ├── AudioManager.ts       # Zone-reactive Synthwave music (114–134 BPM) + pause ducking
│   │   └── SynthSfx.ts           # Engine RPM, drift, nitro, whoosh, horn, shield, jump & crash
│   ├── input/
│   │   ├── InputManager.ts       # Unified input state across touch, swipe, split, gyro & keyboard
│   │   ├── TouchControls.ts      # Classic Two-Thumb + Slide, Swipe, Split-Edge & Right Action Arc
│   │   ├── GyroControls.ts       # Optional tilt steering with calibration & deadzone
│   │   └── KeyboardControls.ts   # PC bindings (A/D, S Brake, Shift Drift, Space Nitro, C, Esc/P)
│   ├── services/
│   │   ├── StorageService.ts     # @capacitor/preferences + localStorage persistence + tutorialSeen
│   │   ├── AdService.ts          # Clean AdService interface + MockAdProvider
│   │   └── HapticsService.ts     # @capacitor/haptics wrapper
│   └── ui/
│       ├── UIManager.ts          # Screen router, Exit Confirm modal & toast coordinator
│       ├── MainMenu.ts           # Open live-3D Main Menu
│       ├── GarageScreen.ts       # 3D turntable Garage with upgrades & swatches
│       ├── HudOverlay.ts         # HUD pills, Zone Entry Banner, Boss Alert & toasts
│       ├── ControlTutorial.ts    # 5-second first-time steering tutorial
│       ├── GameOverModal.ts      # Run summary, Revive, 2x Coins, Retry & Menu
│       └── SettingsModal.ts      # Audio, 4 Steering Modes, Quality & Haptics
└── android/                      # Capacitor Android project (R8 minify + shrinkResources enabled)
```

---

## 3. Build & Play Store Release Pipeline

```bash
# 1. Install dependencies
npm install

# 2. Typecheck + production web build (~730 KB dist/)
npm run typecheck && npm run build

# 3. Sync web assets & Capacitor plugins into Android
npx cap sync android

# 4. Build Debug APK (testing on phone)
cd android && ./gradlew assembleDebug

# 5. Build Signed Release AAB (Google Play Store)
# Place keystore.properties (git-ignored) inside android/ first
cd android && ./gradlew bundleRelease
```

### Pre-Launch Play Store Checklist
- Swap `MockAdProvider` in `src/services/AdService.ts` with `@capacitor-community/admob` production IDs (or keep ad-free).
- Replace default launcher PNG icons / splash PNGs with final branded store artwork if desired (adaptive `#070312` background & splash handoff theme are already configured).
- Increment `versionCode` and `versionName` inside `android/app/build.gradle` before each Play Console upload.
- Test hardware Back navigation, app background/resume audio silence, and Two-Thumb/Swipe ergonomics on a physical Android device.
