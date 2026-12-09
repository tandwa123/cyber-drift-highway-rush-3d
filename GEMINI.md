# Cyber Drift: Highway Rush 3D — Project Rules (`GEMINI.md`)

This is a **standalone game project** (`01_Games/CyberDrift_3D_Game`) built for **Google Play Store** release and designed to be pushed independently to its own **GitHub repository** and packaged via **Capacitor** into Android **APK** (testing) and **AAB** (Play Store production).

---

## 1. Core Identity & Tech Stack
- **Game Title:** Cyber Drift: Highway Rush 3D
- **Engine & Build:** `Three.js` + `Vite` + `TypeScript` (strict mode, modular ES modules)
- **Mobile Wrapper:** `@capacitor/core`, `@capacitor/cli`, `@capacitor/android` (+ lightweight plugins like `@capacitor/preferences`, `@capacitor/haptics`, `@capacitor/status-bar`, `@capacitor/screen-orientation`)
- **Visual Style:** Low-Poly 3D Synthwave / Cyberpunk Neon (procedural & lightweight instanced geometry)
- **Target Platform:** Android (Landscape-locked Play Store mobile game) + Desktop browser preview (Keyboard controls for fast local testing)

---

## 2. Hardware-Aware Performance Rules (8GB RAM Windows PC & Mid-Range Android)
1. **Zero Heavy Dependencies:** Never install Playwright, Puppeteer, OpenCV, Electron, or heavy physics engines (no Ammo.js / Rapier WASM unless strictly needed — use custom lightweight AABB + lane/drift arcade physics).
2. **Low-Poly & Draw-Call Budget:**
   - Target **60 FPS** on mid-range Android devices and smooth low-CPU preview on 8GB RAM Windows.
   - Use `InstancedMesh` / object pooling for highway segments, streetlights, neon arches, buildings, traffic vehicles, coins, and particles.
   - Never allocate new `THREE.Vector3`, `THREE.Mesh`, or geometries inside the `requestAnimationFrame` loop (pre-allocate and reuse pools).
   - Cap `renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))` (with an in-game Quality toggle: `Low` = 1.0 DPR / no bloom, `Medium` = 1.5 DPR, `High` = up to 2.0 DPR).
   - Avoid expensive real-time shadow maps on mobile; use baked/faked contact shadow planes under cars and emissive neon materials instead.
3. **Asset Size Budget:**
   - Keep total web bundle (`dist/`) lightweight (target `< 15 MB`) so APK/AAB stays fast to download on Play Store.
   - Prefer procedural Three.js meshes + vertex colors + lightweight canvas textures over large `.glb` or uncompressed `.png`/`.mp3` files.

---

## 3. Standalone GitHub & Capacitor Build Rules
1. **Self-Contained Project Root:** All source code, `package.json`, `vite.config.ts`, `capacitor.config.ts`, assets, and docs must live cleanly inside `01_Games/CyberDrift_3D_Game/` with zero relative imports pointing outside this folder.
2. **Git Hygiene (`.gitignore`):**
   - Always ignore `node_modules/`, `dist/`, `.env`, `*.keystore`, `*.jks`, `android/app/build/`, `android/.gradle/`, and `android/local.properties`.
   - Never commit signing keystores, AdMob production App IDs (if sensitive), or API keys.
3. **Capacitor Android / Play Store Readiness:**
   - `vite.config.ts` must use `base: './'` (or Capacitor-compatible relative asset paths) so `dist/` loads properly inside `android/app/src/main/assets/public`.
   - Lock screen orientation to **Landscape** in both AndroidManifest / Capacitor config and Web ScreenOrientation API.
   - Support Android hardware back button (pause race / navigate back / confirm exit) and lifecycle events (`pause` / `resume` to auto-pause race and mute audio).
   - Keep `android/` synced cleanly via `npx cap sync android`, ready for:
     - Debug/Test APK: `cd android && ./gradlew assembleDebug`
     - Play Store Release AAB: `cd android && ./gradlew bundleRelease`

---

## 4. Gameplay, Controls, Audio & Architecture Rules
1. **Game Mode:** Endless Highway + Mission Mode (traffic weaving, near-miss bonus, drift combo multiplier charging Nitro, daily/stage missions).
2. **Track & Environments:** Synthwave Neon City with **Dynamic Zones** cycling by distance (Neon City -> Cyber Tunnel -> Ocean Neon Bridge) using seamless chunk recycling.
3. **Garage & Progression:** 5–6 distinct Low-Poly Cyber Cars with stat upgrades (`Top Speed`, `Handling`, `Nitro`) and Neon Body/Glow color customization.
4. **Controls:**
   - **Mobile Primary:** Landscape on-screen touch HUD — Left side (`Left` / `Right` steering buttons), Right side (`Drift` / `Nitro` buttons).
   - **Mobile Optional:** Toggleable Gyroscope / Tilt steering in Settings.
   - **Desktop Dev Controls:** `A/D` or `Left/Right` arrows to steer, `Space` or `Shift` to Drift, `W` / `Up` for Nitro, `Esc` / `P` to Pause.
5. **Hybrid Audio Engine:**
   - Procedural **Web Audio API** synthesizer for dynamic engine RPM hum, tire drift screech, nitro whoosh, coin pickup, near-miss chime, crash thud, and UI clicks.
   - 1–2 compact looping Synthwave music tracks (`.ogg` / `.mp3` or Web Audio fallback) with independent **Music** and **SFX** volume controls and instant mute on tab/app backgrounding.
6. **Save & Play Store Ads-Ready Adapter:**
   - Save coins, unlocked cars, upgrades, selected colors, high scores, missions, and settings offline via `@capacitor/preferences` (with `localStorage` fallback for browser).
   - Isolate monetization behind a clean `AdService` interface (`showBanner`, `hideBanner`, `showRewardedRevive`, `showRewardedDoubleCoins`) with a `MockAdProvider` during development/testing (zero intrusive pop-ups) so real AdMob (`@capacitor-community/admob`) plugs in cleanly before Play Store launch.

---

## 5. Development & Verification Workflow
1. **Docs First:** Check up-to-date Three.js, Vite, and Capacitor docs via `context7` MCP before implementing API-sensitive features.
2. **Code Quality:** Strict TypeScript, clean separation between `engine/` (Three.js scene, loop, pool), `game/` (physics, traffic, missions, garage), `audio/`, `services/` (storage, ads, haptics), and `ui/` (HUD, menus).
3. **Mandatory Verification:**
   - Run TypeScript typecheck (`npx tsc --noEmit`) and production build (`npm run build`) after milestones.
   - Verify live gameplay, HUD responsiveness (mobile landscape aspect ratios like 16:9 and 20:9), garage, and zero console errors using Antigravity's built-in browser before marking any milestone complete.
