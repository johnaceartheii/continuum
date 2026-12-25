# CONTINUUM

**One galaxy. No loading screens.**

A procedural space exploration game built with Three.js + TypeScript, running in the browser.
Inspired by the GDD: part No Man's Sky (planets, exploration), part Elite Dangerous (6DOF flight, FTL, trading).

## Quick Start

```bash
npm install
npm run dev
```

Open http://localhost:3000

## Controls

### Space Flight
| Input | Action |
| --- | --- |
| `W` / `S` | Pitch down / up |
| `A` / `D` | Yaw left / right |
| `Q` / `E` | Roll left / right |
| Mouse | Steer (click canvas to lock pointer) |
| `Space` | Main thrust |
| `Shift` | Boost |
| `Ctrl` / `C` | Retro thrust |
| `R` / `F` | Strafe up / down |
| `M` | Toggle galaxy map |
| `J` | FTL jump (when charged and destination set) |
| `L` | Land on nearby body |
| `K` | Dock at station (when in range) |
| `X` | Mine asteroid (hold, when target acquired) |
| `V` | Cycle render scale (100% / 75% / 50%) |
| `N` | Mute / unmute audio |
| `P` | Save game |

### Galaxy Map
| Input | Action |
| --- | --- |
| Click system | Select as destination |
| Drag | Pan map |
| Scroll | Zoom |
| `M` / `Escape` | Close map |

### Planet Surface
| Input | Action |
| --- | --- |
| `W` / `A` / `S` / `D` | Walk |
| Mouse | Look |
| `Space` | Jump / jetpack |
| `T` | Take off to orbit |

### Station Trading
| Input | Action |
| --- | --- |
| `K` | Dock at station (when in range) |
| Tabs | Filter commodities by category |
| Buy buttons | Purchase goods with credits |
| Sell buttons | Sell cargo at market prices |
| `U` / `Escape` | Undock and return to flight |

## Features Implemented

- **Procedural galaxy**: 120 star systems in a spiral galaxy, connected by FTL lanes
- **6DOF space flight**: inertial flight with damping, boost, strafe
- **Star systems**: procedurally generated stars (O-M spectral classes), orbiting planets with Keplerian periods
- **Space stations**: procedurally placed stations with rotating habitat rings and navigation lights
- **Galaxy map**: holographic overlay with live flight, click to plot courses
- **FTL travel**: charge-up, hyperspace jump effect, generation during transit
- **Planet surfaces**: procedural terrain with 7 biomes, first-person walking, jetpack
- **Landing/takeoff**: fly close to a landable body and press L
- **Trading & economy**: 18 commodities across 7 categories, dynamic station markets with supply/demand pricing, cargo hold with capacity, buy low/sell high gameplay
- **Mining**: procedural asteroid belts between planetary orbits, 6 ore types (ice, silicates, ferrite, iridium, platinum, exotic matter), crosshair targeting, hold-to-mine laser with visual beam, depleting asteroid yields
- **Spherical planets**: seamless procedural terrain wrapped around a sphere, spherical walking physics, water spheres, day/night sky with sun and atmospheric fog
- **Procedural assets**: all textures generated at runtime on canvas (metal panels, rock mottling, terrain variation) and all audio synthesized with Web Audio (engine drone, mining laser, footsteps, FTL sweeps, UI clicks) — zero image or sound files
- **Retro render pipeline**: bloom + ACES tone mapping via OutputPass, adjustable render scale (default 75%) for a PS3/X360-era softness
- **HUD**: system name, velocity, credits, hull/shield, FTL status, mining target panel with yield bar
- **Save system**: localStorage persistence of position, credits, cargo, and ship state

## Project Structure

```
src/
  core/          Game loop, input, save system, orchestration
  audio/         Procedural Web Audio synthesis (engine, mining, footsteps, FTL)
  economy/       Commodities, station markets, cargo hold, trader
  galaxy/        Procedural galaxy graph + map UI
  mining/        Asteroids, asteroid belts, mining laser system
  render/        Procedural canvas textures (panels, rock)
  space/         Ship (6DOF flight) + star system + station renderer
  planet/        Spherical procedural terrain + first-person surface mode
  ui/            HUD + station trading interface
```

## Roadmap

- [x] Trading and economy (credits, cargo, stations)
- [x] Mining and resources
- [ ] Combat (turrets, shields, enemies)
- [ ] Bases and building
- [ ] Fauna and flora scanning
- [ ] Faction reputation
- [ ] Skill trees (Pilot / Explorer / Trader)
- [ ] Controller support
- [ ] Steam deployment
