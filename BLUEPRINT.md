# Cyber Drift: Highway Rush 3D — Complete Game Blueprint

**Target Platform:** Google Play Store (Android APK / AAB via Capacitor) + Web Preview  
**Tech Stack:** Three.js + Vite + TypeScript + Capacitor  
**Visual Style:** Low-Poly 3D Synthwave Cyberpunk (60 FPS Lightweight Architecture)  

---

## 1. Locked Design Decisions (From Pre-Production Grill)

| Pillar | Chosen Design |
| :--- | :--- |
| **Core Mode** | **Endless Highway + Mission Mode** — Dodge multi-lane cyber traffic, chain drifts & near-misses for combo multipliers, trigger Nitro rush, and complete dynamic missions. |
| **Track & Visuals** | **Synthwave Neon City + Dynamic Zones** — Distance-based seamless zone transitions: `Neon Metropolis` → `Cyber Tunnel` → `Ocean Neon Bridge` (looping with escalating speed & traffic density). |
| **Car Garage** | **6 Unique Low-Poly Cyber Cars** + **Speed / Handling / Nitro Upgrades** (5 levels each) + **Body & Neon Underglow/Trim Color Customization**. |
| **Controls & Screen** | **Landscape Locked** — On-screen `Left / Right` steer buttons (left thumb) + `Drift / Nitro` buttons (right thumb), optional **Gyroscope Tilt** in Settings, plus **Keyboard** (`A/D`, `Space`, `W`) for PC testing. |
| **Audio Engine** | **Hybrid Web Audio API + Compact Synthwave Tracks** — Procedural engine RPM, drift screech, nitro burst, near-miss chime, crash, UI sounds + 1–2 lightweight looping tracks with separate Music/SFX sliders. |
| **Save & Monetization** | **Offline Local Save + Ads-Ready Adapter** — `@capacitor/preferences` (with `localStorage` fallback) + clean `AdService` (`MockAdProvider` during dev, ready for AdMob Rewarded Revive / 2x Coins / Banner at Play Store launch). |

---

## 2. Clean Repository & Capacitor Folder Structure

Designed so `01_Games/CyberDrift_3D_Game/` can be pushed directly as a standalone GitHub repository and synced cleanly with Android Studio / Gradle for APK & AAB builds:

```text
CyberDrift_3D_Game/
├── GEMINI.md                     # Project-specific engineering & Play Store rules
├── BLUEPRINT.md                  # This complete game design & architecture blueprint
├── README.md                     # Setup, GitHub, APK & Play Store AAB build guide
├── .gitignore                    # Ignores node_modules, dist, .env, keystores, android build artifacts
├── package.json                  # Minimal deps (three, @types/three, vite, typescript, @capacitor/*)
├── tsconfig.json                 # Strict TypeScript config
├── vite.config.ts                # base: './', clean asset bundling & chunking
├── capacitor.config.ts           # appId: com.cantigravity.cyberdrift, landscape config
├── index.html                    # Mobile viewport (viewport-fit=cover, user-scalable=no)
├── public/
│   ├── manifest.webmanifest
│   ├── icons/                    # App icons & splash assets
│   └── audio/                    # 1-2 compact compressed Synthwave music loops (.ogg / .mp3)
├── src/
│   ├── main.ts                   # Entry point, lifecycle hooks, Capacitor initialization
│   ├── config/
│   │   ├── constants.ts          # Highway dimensions, lane X positions, physics constants
│   │   ├── cars.ts               # 6 Cyber Car definitions, mesh specs, upgrade curves, prices
│   │   ├── zones.ts              # Zone color palettes, fog, lighting & transition distances
│   │   └── missions.ts           # Mission pool & reward templates
│   ├── engine/
│   │   ├── GameEngine.ts         # Three.js WebGLRenderer, fixed-timestep loop, DPR quality scaler
│   │   ├── CameraRig.ts          # Dynamic chase cam (FOV kick on Nitro, subtle tilt on Drift, shake on crash)
│   │   ├── ObjectPool.ts         # Generic reusable pool to prevent GC spikes on 8GB PC / mobile
│   │   └── ProceduralMeshes.ts   # Low-poly geometry builders (cars, traffic, road chunks, arches, bridges)
│   ├── game/
│   │   ├── GameState.ts          # State machine: MENU | GARAGE | PLAYING | PAUSED | CRASHED
│   │   ├── PlayerCar.ts          # Arcade steering, drift angle, speed curve, nitro meter, hitboxes
│   │   ├── HighwayManager.ts     # Endless chunk spawner + Neon City / Tunnel / Ocean Bridge transitions
│   │   ├── TrafficManager.ts     # Pooled cyber traffic (sedans, vans, cyber-trucks) + lane-safe spawning
│   │   ├── PickupManager.ts      # Neon Credits (coins), Nitro Cells, Magnet/Shield pickups
│   │   ├── MissionManager.ts     # Tracks 3 active missions (e.g., "15 Near Misses", "Drift 500m")
│   │   └── ScoreSystem.ts        # Distance, Drift Combo, Near-Miss multiplier, High Score
│   ├── audio/
│   │   ├── AudioManager.ts       # Master Music + SFX gain nodes, app background auto-mute
│   │   └── SynthSfx.ts           # Web Audio API procedural engine RPM, tire screech, nitro, chimes, crash
│   ├── input/
│   │   ├── InputManager.ts       # Unified input state (steer: -1..1, drift: bool, nitro: bool)
│   │   ├── TouchControls.ts      # Multi-touch HUD buttons (Left/Right + Drift/Nitro)
│   │   ├── GyroControls.ts       # Optional DeviceOrientation tilt steering with calibration & deadzone
│   │   └── KeyboardControls.ts   # PC dev/testing bindings (Arrows/WASD + Space)
│   ├── services/
│   │   ├── StorageService.ts     # @capacitor/preferences + localStorage offline persistence
│   │   ├── AdService.ts          # Interface + MockAdProvider (hooks for Revive, 2x Coins, Banner)
│   │   └── HapticsService.ts     # Light/Medium/Heavy vibration via @capacitor/haptics on drift/crash
│   └── ui/
│       ├── UIManager.ts          # Screen router & responsive HUD overlays
│       ├── MainMenu.ts           # Title, Play, Garage, Missions, Settings, Coin counter
│       ├── GarageScreen.ts       # Interactive 3D rotating turntable + stats + upgrades + color picker
│       ├── HudOverlay.ts         # Speedometer (KM/H), Nitro bar, Combo badge, Score, Pause button
│       ├── GameOverModal.ts      # Distance/Coins breakdown, Mission progress, Revive (Ad hook), Retry
│       └── SettingsModal.ts      # Music/SFX sliders, Control mode (Touch/Gyro), Graphics (Low/Med/High)
└── android/                      # Generated via `npx cap add android` (clean Gradle project for APK/AAB)
```

---

## 3. Core Gameplay Loop & Mechanics

### 3.1 Highway & Lane Physics
- **Road Layout:** 4-lane neon highway (`width = 16 units`, lane centers at `-6, -2, +2, +6`).
- **Arcade Smooth Steering:** Responsive lateral movement with subtle body roll (`rotation.z`) and yaw (`rotation.y`) so drifting feels snappy and controllable on touchscreens.
- **Drift Mechanic:**
  - Holding **Drift** while steering kicks the car into a controlled sideways slide (`driftAngle`), emits neon tire trail ribbons + sparks, plays tire screech synth, and rapidly fills the **Nitro Gauge** + **Drift Combo Multiplier** (`x1` → `x2` → `x3` → `x5`).
- **Near-Miss System:**
  - Passing within a close threshold of traffic vehicles at high speed triggers a `"NEAR MISS! +50"` slow-pop HUD toast, plays a synth chime, awards bonus credits, and charges Nitro by `+12%`.
- **Nitro Boost:**
  - Activated when Nitro ≥ 25% (or full surge): boosts max speed by `+40%`, widens camera FOV (`62°` → `78°`), ignites twin cyan/magenta exhaust flames, and grants brief impact invulnerability ("Cyber Shield Ram") or high-speed rush feel.

### 3.2 Dynamic Zone Progression (Seamless Recycling)
Every `1,000 meters` (configurable), the highway transitions smoothly (sky gradient, fog color, road side props) across 3 signature Synthwave zones:

1. **Zone 1 — Neon Metropolis (`0m – 1,000m`, repeats)**
   - Deep purple/indigo sky, glowing pink grid horizon sun, stepped low-poly skyscrapers with emissive cyan/magenta window strips, neon billboards, overhead light arches.
2. **Zone 2 — Hyperlight Cyber Tunnel (`1,000m – 1,800m`)**
   - Enclosed hexagonal low-poly tunnel ribs pulsing in sync, overhead laser strips, higher sense of speed, tighter visibility contrast.
3. **Zone 3 — Ocean Neon Bridge (`1,800m – 2,800m`)**
   - Elevated suspension highway with glowing cable towers over a dark reflective low-poly synthwave water grid, cool cyan/teal horizon glow.

*(After 2,800m, the cycle loops back into Metropolis at higher base traffic speed and tighter wave patterns.)*

### 3.3 Traffic & Fairness Rules
- **Traffic Types:** Cyber Sedan, Neon Delivery Van, Armored Hover-Truck (all pooled low-poly meshes with glowing red taillights & headlights).
- **Anti-Wall Guarantee:** Traffic spawner always guarantees at least **1 open passable lane** across every longitudinal slice so players never face an unavoidable 4-lane blockade.
- **Warning Indicators:** Fast oncoming or lane-changing vehicles flash taillight/lane arrows before shifting.

---

## 4. Car Garage Roster & Upgrade Economy

### 4.1 Six Low-Poly Cyber Cars
| # | Car Name | Archetype | Base Speed | Handling | Nitro | Unlock Cost |
| :-: | :--- | :--- | :---: | :---: | :---: | :---: |
| 1 | **Viper-01 Pulse** | Starter Sport Coupe | 60 | 70 | 60 | Free (Starter) |
| 2 | **Kitsune Drift GT** | Widebody Drift Tuner | 68 | 90 | 72 | 1,500 Cr |
| 3 | **Titan V8 Cyber** | Heavy Neon Muscle | 76 | 65 | 82 | 3,500 Cr |
| 4 | **Spectre Blade** | Low-Slung Interceptor | 85 | 82 | 80 | 7,000 Cr |
| 5 | **Rhino Enforcer** | Armored Cyber SUV/Truck | 78 | 68 | 95 | 11,000 Cr |
| 6 | **Apex Hypernova** | Prototype Hypercar | 96 | 92 | 95 | 18,000 Cr |

### 4.2 Upgrades & Visual Customization
- **3 Stat Tracks per Car (Levels 1 → 5):** `Top Speed`, `Handling`, `Nitro Capacity/Power`.
- **Visual Customization:**
  - **Body Paint Swatches:** Matte Obsidian, Cyber Cyan, Hot Magenta, Solar Gold, Crimson Chrome, Toxic Lime.
  - **Neon Underglow & Trim:** Cyan, Magenta, Electric Violet, Emerald, Amber.
- **3D Garage Preview:** Dedicated lightweight Three.js turntable scene showing the live customized car with smooth drag-to-rotate touch inspection.

---

## 5. Missions, Progression & Economy

- **3 Active Missions at all times** (completing one awards Credits and immediately cycles in a new escalating mission):
  - *"Reach 1,200m in a single run"*
  - *"Score 10 Near Misses"*
  - *"Drift for 300m total"*
  - *"Collect 150 Cyber Credits"*
  - *"Use Nitro Boost 5 times"*
- **Credit Sources:** Distance traveled + Coins collected on highway + Near-Miss bonuses + Drift Combos + Mission completions.
- **Crash / Revive Loop:**
  - On first crash in a run, offer a **"Second Chance Revive"** (connected to `AdService.showRewardedRevive()` — instant mock revive during dev, Rewarded Ad in Play Store build) plus **"2x Run Credits"** button on Game Over.

---

## 6. Mobile Touch Controls & UX Layout (Landscape)

```text
+-------------------------------------------------------------------+
| [|| PAUSE]   1,420m | x3 DRIFT!     [NITRO: ████████░░]   🪙 420  |
|                                                                   |
|                                                                   |
|                       [ 3D HIGHWAY VIEW ]                         |
|                       [   PLAYER CAR    ]                         |
|                                                                   |
|  [  ◀  ]  [  ▶  ]                             [DRIFT]   [NITRO]   |
+-------------------------------------------------------------------+
```

- **Safe-Area Insets:** Respect `env(safe-area-inset-*)` for notched / punch-hole Android screens.
- **Haptic Feedback:** Subtle tap via `@capacitor/haptics` on Nitro activation, Near Miss, and heavy thud on Crash (toggleable in Settings).
- **Settings Options:**
  - Music Volume (`0–100%`) & SFX Volume (`0–100%`)
  - Steering Mode: `Touch Buttons` (default) / `Gyroscope Tilt`
  - Graphics Preset: `Low` (1x DPR, minimal particles) / `Medium` / `High`
  - Haptics: `On / Off`

---

## 7. Hybrid Audio Architecture

1. **Procedural SFX (`SynthSfx.ts` via Web Audio API):**
   - **Engine Hum:** Sawtooth + lowpass filter whose frequency & gain smoothly track car speed + Nitro state.
   - **Drift Screech:** Bandpass-filtered white noise modulated during active drift angle.
   - **Nitro Surge:** Sub-bass punch + rising filtered sweep.
   - **Coin & Near-Miss:** Crisp retro FM/sine arpeggio chimes (`C6 → E6 → G6`).
   - **Crash:** Low-frequency noise burst + pitch-drop thud.
2. **Music Player (`AudioManager.ts`):**
   - Lightweight looping Synthwave track(s) preloaded safely on first user gesture (satisfying browser/WebView autoplay rules).
   - Automatic pause/mute when app goes to background (`visibilitychange` & Capacitor `appStateChange`).

---

## 8. Play Store & GitHub Delivery Pipeline

1. **Local Development (8GB RAM Friendly):**
   - `npm run dev` → Fast Vite HMR preview in browser with Keyboard controls & responsive mobile emulation.
2. **GitHub Push:**
   - Independent repo initialized inside `01_Games/CyberDrift_3D_Game/` with clean commit history and `.gitignore`.
3. **Android APK & Play Store AAB:**
   - `npm run build` → outputs optimized `dist/`
   - `npx cap sync android` → copies `dist/` to Android WebView assets
   - `cd android && ./gradlew assembleDebug` → generates testable `.apk`
   - Configure `keystore.properties` (excluded from Git) + `versionCode` / `versionName` → `./gradlew bundleRelease` → generates signed `.aab` for Google Play Console.

---

## 9. Implementation Roadmap (Milestones)

- **Milestone 1 — Project Scaffold & Core 3D Engine:**
  - Initialize Vite + TS + Three.js + Capacitor config, `.gitignore`, object pool, basic highway chunk scrolling, and starter low-poly car with keyboard/touch steering.
- **Milestone 2 — Gameplay Depth & Dynamic Zones:**
  - Add Drift + Nitro mechanics, TrafficManager (anti-wall logic), PickupManager (Coins/Nitro), Near-Miss detection, and Metropolis → Tunnel → Ocean Bridge transitions.
- **Milestone 3 — Garage, Progression & UI Polish:**
  - Build 6 low-poly cars, 3D turntable Garage screen, upgrades, Neon color picker, MissionManager, Offline StorageService, and AdService adapter.
- **Milestone 4 — Hybrid Audio, Mobile Controls & Verification:**
  - Implement Web Audio `SynthSfx`, looping music, Gyroscope option, Haptics, Quality presets (`Low/Med/High`), and full browser + mobile-viewport testing.
- **Milestone 5 — Android Capacitor Build & Play Store Prep:**
  - `npx cap add android`, landscape lock, app icons/splash, Gradle debug APK build check, and Play Store AAB release checklist.
