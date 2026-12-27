# GTA Kathmandu — 1:1 Real-World Digital Twin

An open-world **26.76 km²** 1:1 digital twin of **Kathmandu, Nepal** anchored strictly to UTM Zone 45N (`EPSG:32645`, locked origin at New Baneshwor Chowk `27.69034° N, 85.33590° E, 1308.0 m`). Built for instant browser play on PC (`Three.js` WebGPU / WebGL2 + Rapier3D physics) alongside Unreal Engine 5.8 modules.

## Play on PC (Windows / macOS / Linux)

### Prerequisites
- **Node.js 18+** (for runtime dependency `three`, and optional zero-dependency server)
- **Python 3** *(optional; used automatically if present)*
- A modern hardware-accelerated desktop browser (**Chrome**, **Edge**, or **Brave**)

### Option 1 — One-Click / Single Command (Recommended)

**Windows:**
```bat
git clone https://github.com/sonusah88/GTA-Kathmandu.git
cd GTA-Kathmandu
Play_GTA_Kathmandu.bat
```
*(Or double-click `Play_GTA_Kathmandu.bat` in File Explorer.)*

**macOS / Linux:**
```bash
git clone https://github.com/sonusah88/GTA-Kathmandu.git
cd GTA-Kathmandu
./play_pc.sh
```

**Any OS with Node.js (`npm start`):**
```bash
cd web_twin
npm install --omit=dev
npm start
```

The launcher installs `three`, starts the local game server on `http://127.0.0.1:4173/`, and opens the game automatically in your browser.

---

## Controls

| Action | Key / Input |
| :--- | :--- |
| Drive / Steer | `W` `A` `S` `D` or Arrow Keys |
| Handbrake / Drift | `Space` |
| Horn / AI Yield | `H` |
| Headlights / Signals View | `L` / `C` (Camera Cycle) |
| Exit / Enter Vehicle (On Foot as Balen Shah) | `F` |
| Live Nepali FM Radio Wheel | Hold `Q` / `R` |
| In-Game Smartphone | `Up Arrow` / `D-Pad Up` |
| Cycle Vehicle (Fortuner / Scorpio / Bus / Tempo / Bike) | `V` |
| Toggle HUD / Collapse | `G` |

---

## Featured Real-World Kathmandu Areas
- **Arterials & Bridges:** Koteshwor Chowk, Tinkune Park (`OSM way 120031045`), New Baneshwor, Bijulibazar Twin Arch Bridge, Babar Mahal, Maitighar Mandala, Ratna Park, Dharahara, Gaushala, and Pashupatinath.
- **Tribhuvan International Airport (VNKT / KTM):** Golden Gate, International/Domestic terminals, parking decks, parallel taxiway, and `1.2%` sloped Runway `02/20` (`3,350 m`).
- **Left-Hand Traffic (LHT) & RHD Vehicles:** Authentic Nepal Left-Hand Traffic lanes, clockwise chowk roundabouts, Right-Hand Drive player SUVs, Sajha/Nepal Yatayat buses, Toyota HiAce microbuses, Safa Tempos, taxis, and motorcycles.
