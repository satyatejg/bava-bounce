# BAVA BOUNCE!

> **"Ekkadiki pothunnav Bava?!"**

A colourful, fast-paced 3D coastal arcade jumper prototype built with **Babylon.js**, **TypeScript**, and **Vite**, set in a playful stylized **Visakhapatnam (Vizag)**.

---

## Overview

Control **The Bava** — an expressive, exaggerated Telugu bava wearing a coastal coral-teal T-shirt, jeans, sneakers, wristwatch, and perched aviator sunglasses — as he automatically bounces skyward above RK Beach, Kailasagiri hills, and the Bay of Bengal. Steer left and right to land on coastal platforms, launch off spring pads, dodge cheeky Andhra hazards, and beat your personal best!

### Features Implemented (Version 0.4)
- **Stylized 3D Protagonist (`BavaCharacter`)**: Proportionate (`~1.52m`, `1:4.3` head-to-body) smooth lofted organic character with woven cotton coral Henley T-shirt, twill denim trousers, contoured sneakers, wristwatch, collar-hooked sunglasses, spring-damped squash-and-stretch, blinking eyes, sculpted facial expressions (`confident`, `surprised`, `focused`, `relieved`, `celebratory`, `embarrassed`), and Main Menu idle animation.
- **Stylized Visakhapatnam World (`VizagWorld`)**: 3/4 side-view coastal world in a cohesive Vizag palette with organic coastal hill ridges, deforming 3D Bay of Bengal waves, stepped coastal architecture, curved palm trees with serrated drooping fronds, curved fishing trawlers, tapered lighthouse, Kailasagiri ropeway, coastal fog, `.env` IBL, and ACES tone-mapped PBR rendering.
- **Distinct Coastal Platforms (`PlatformManager`)**: **Natural Coastal Stone Ledge**, **Mechanical Springboard** (3D helical coils + rubber pad), **Weathered Cracked Concrete** (fractured break-apart chunks), **Wet Glazed Tile** (`clearCoat` water sheen), and **Teak Cable-Ferry Deck**, with landing dip-and-rebound animations.
- **Responsive Camera & Multi-Viewport Playability (`BavaGame`)**: Frustum-derived horizontal playable boundaries, adaptive FOV/camera distance for portrait mobile, tablet, landscape mobile, and desktop, `ResizeObserver` live mid-game clamping, and touch/pointer drag steering.
- **Coastal Hazards, Streaks & Progression (`HazardManager`)**: Pre-entry screen-edge warnings for **Mischievous Crows**, **Flying Chappals**, **Falling Coconuts**, and **Bouncing Beach Balls**, **Near-Miss** bonuses, consecutive **Landing Streaks** (`NICE!`, `GREAT!`, `SUPER!`, `MASS!`), height milestones, and `localStorage` personal-best persistence.
- **Procedural Web Audio (`SoundManager`)**: Zero-dependency Web Audio synthesizer with iOS/Android gesture unlock and mute toggle.
- **Responsive UI (`GameUI`)**: Main Menu (`PLAY`, `BEAT YOUR BEST` challenge), Gameplay HUD (`SCORE`, `HEIGHT`, `BEST`, `STREAK`, Mute, Pause), Pause modal (`RESUME`, `RESTART`, `MAIN MENU`), and Game Over overlay (`PLAY AGAIN`, `MAIN MENU`).

---

## Technologies Used
- [Babylon.js](https://www.babylonjs.com/) (`@babylonjs/core`) — Apache License 2.0
- [TypeScript](https://www.typescriptlang.org/) — Apache License 2.0
- [Vite](https://vitejs.dev/) — MIT License
- Web Audio API & HTML5 Canvas (`DynamicTexture`)

---

## Installation & Running Locally

### Prerequisites
- [Node.js](https://nodejs.org/) v18+ (tested on v22.14.0)
- `npm`

### Steps
```powershell
cd bava-bounce
npm install
npm run dev
```
Then open the local URL printed by Vite (default: `http://localhost:5173`) in your browser.

To create and preview a production build locally:
```powershell
npm run build
npm run preview
```

### Static Hosting (Netlify)
`bava-bounce` is a 100% static client-side bundle with no backend required (`netlify.toml` is included):
- **Base directory**: `bava-bounce` (if deploying from a parent repo)
- **Build command**: `npm run build`
- **Publish directory**: `dist`

---

## Controls
- **Desktop Keyboard**: `←` / `→` or `A` / `D` to steer horizontally. `Space` / `Enter` to start or play again. `P` / `Esc` to pause/resume.
- **Desktop Mouse / Mobile Touch**: Click/touch and drag left or right anywhere on the game screen to steer.

---

## Asset Sources & Licences
- **IBL Environment Texture (`public/textures/coastal.env`)**: `studio.env` from the official [BabylonJS/Assets](https://github.com/BabylonJS/Assets) repository (Apache License 2.0), stored locally for zero external runtime dependency.
- **3D Geometry, PBR Maps & Audio**: Sculpted organic 3D geometry (`src/utils/meshSculptor.ts`), multi-channel procedural PBR albedo & tangent-space normal maps (`src/utils/pbrTextures.ts`), SVG favicon, and Web Audio sound effects were authored specifically for **BAVA BOUNCE!**.
- Google Fonts (`Fredoka` & `Nunito`) are optionally referenced in `index.html` under the SIL Open Font License (with full system font fallbacks when offline).

---

## Known Limitations (Version 0.4)
- Audio is synthesized procedurally via Web Audio API rather than recorded voice lines or studio tracks.
- Character and environment models are procedural stylized 3D meshes; future versions can swap in rigged `.glb` Blender character assets if desired.
- High-score persistence uses browser `localStorage` (local to the current browser/device).
- Offline Google Fonts fallback to system fonts (`Trebuchet MS` / `Segoe UI`) if external font stylesheet is unreachable.
