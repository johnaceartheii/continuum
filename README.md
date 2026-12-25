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

## Features Implemented

- **Procedural galaxy**: 120 star systems in a spiral galaxy, connected by FTL lanes
- **6DOF space flight**: inertial flight with damping, boost, strafe
- **Star systems**: procedurally generated stars (O-M spectral classes), orbiting planets with Keplerian periods
- **Galaxy map**: holographic overlay with live flight, click to plot courses
- **FTL travel**: charge-up, hyperspace jump effect, generation during transit
- **Planet surfaces**: procedural terrain with 7 biomes, first-person walking, jetpack
- **Landing/takeoff**: fly close to a landable body and press L
- **HUD**: system name, velocity, hull/shield, FTL status
- **Save system**: localStorage persistence

## Project Structure

```
src/
  core/          Game loop, input, save system, orchestration
  galaxy/        Procedural galaxy graph + map UI
  space/         Ship (6DOF flight) + star system renderer
  planet/        Procedural terrain + first-person surface mode
  ui/            HUD
```

## Roadmap

- [ ] Trading and economy (credits, cargo, stations)
- [ ] Mining and resources
- [ ] Combat (turrets, shields, enemies)
- [ ] Bases and building
- [ ] Fauna and flora scanning
- [ ] Faction reputation
- [ ] Skill trees (Pilot / Explorer / Trader)
- [ ] Controller support
- [ ] Steam deployment
