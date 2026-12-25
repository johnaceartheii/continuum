# CONTINUUM

**One galaxy. No loading screens.**

Game Design Document, filled in from the GDD template.

| Document Detail | Specification |
| --- | --- |
| Genre | Procedural space exploration / action-adventure / trading sim |
| Platform | PC (Windows, Linux) via Steam with full controller support; Steam Deck target |
| Mode | Single player, offline-first; optional shared persistent universe post-launch |
| Audience | Fans of No Man's Sky and Elite Dangerous, ages 12+ |
| Camera | First person on foot; cockpit in ship; optional third person in photo mode |
| Monetization | Premium purchase; no microtransactions |
| Art Direction | Painterly sci-fi realism: believable light, atmosphere and scale; no outlines |
| Document Status | Concept Draft v0.1 |

## 1. Game Overview

### 1.1 Game Concept

CONTINUUM is a procedurally generated space exploration game: part No Man's Sky (planets, wildlife, bases, crafting), part Elite Dangerous (smooth 6DOF piloting, combat, trading, FTL), fused into one continuous galaxy with **no loading screens**.

You launch from a station or a planet surface, fly through a star system, cross into hyperspace, and arrive in the next system — without a cut. Every transition is a movement, not a menu. The galaxy map is a holographic overlay on your cockpit, not a separate scene.

### 1.2 Core Gameplay Concept

- **Fly and Fight** — smooth inertial 6DOF flight, dogfights, turrets, shields, docking, FTL jumps.
- **Land and Explore** — descend from orbit through atmosphere and walk the surface in first person, with no cut between space and ground.
- **Gather and Build** — mine resources, harvest flora and fauna, craft modules, build bases.
- **Trade and Travel** — buy and sell cargo between stations, upgrade your ship, jump to new systems.
- **Chart the Galaxy** — plot routes on the in-flight map; the galaxy is a graph of relationships, not a set of levels.

### 1.3 Unique Selling Points

- One continuous galaxy: orbit-to-ground, system-to-system, and map-to-flight are all seamless. No loading screens, ever.
- Procedural generation with authored feel: seeded systems that always contain something worth stopping for.
- Two games in one without a mode switch: piloting and on-foot exploration share the same world, inventory and save state.
- Player agency: fight, trade, explore, or ignore all three. The galaxy offers; you choose.

### 1.4 Design Pillars

1. **Seamless or nothing** — if a transition needs a loading screen, the design is wrong.
2. **Generation with purpose** — every system has a reason to visit; every planet has a vista worth landing for.
3. **Pilot or walk, your choice** — both modes are first class and share inventory and world state.
4. **Freedom over obligation** — no forced story beats; systemic play first, narrative optional.

## 2. The Seamless Rule

The no-loading-screens requirement is the central design constraint of CONTINUUM. It shapes generation, level flow and UI more than any other pillar.

### 2.1 What seamless means

- No loading screens, fades to black, or menu transitions between flight, space and surface.
- Star systems, planets and interiors are one continuous space, or blended continuously.
- Generation happens in the background during normal play (flight, FTL transit), never as a blocking wait.
- The galaxy map is an overlay on live flight, not a separate scene.

### 2.2 Transition types

| Transition | How it stays seamless |
| --- | --- |
| Orbit → atmosphere → surface | Continuous descent along a single spline; terrain LOD rises as you approach; the ship lands or you eject to EVA on foot |
| Surface → orbit | Reverse ascent with the same continuous camera |
| System → system (FTL) | Hyperspace jump with a starfield-stretch effect; the next system generates during the jump, which doubles as the generation window |
| Galaxy map → flight | Map is a cockpit hologram; closing it returns to the identical flight state |
| Station docking | Physical approach and clamp; the interior streams in as you enter |

### 2.3 Technical approach (design constraints)

- Continuous world coordinates with dynamic scale bands; LOD for stars, planets and terrain.
- Background generation pipeline with explicit budgets: a system generates while you travel to it; a planet's terrain streams in chunks as you descend.
- Aggressive despawn of unvisited content; save state is a seed plus player state, never a world dump.
- **Guarantee:** generation never blocks input for more than a frame. The worst case is lowered detail, never a wait.

## 3. Story & Narrative Design

### 3.1 Background Story

The Continuum is a galaxy that generates itself. Surveys disagree about its size; routes change between visits; something at the galactic core may be generating it. You are an independent explorer with a modular ship and a fabricator, free to ignore all of it.

### 3.2 Main Characters

| Character | Role | Description |
| --- | --- | --- |
| The Explorer | Protagonist | Silent; defined by what you chart, trade, fight and build. |
| Atlas | Ship AI | Dry, capable companion voice; teaches by osmosis rather than tutorials. |
| Faction contacts | Radio voices | Traders, pirates and researchers; recurring, procedurally varied chatter. |
| The Signal | Optional arc | A repeating transmission from the core; the only authored narrative thread. |

### 3.3 Story Progression (optional arc)

| Leg | Objective |
| --- | --- |
| 1. First Launch | Learn flight, landing and FTL; chart your home system. |
| 2. The Reaches | Trade and explore neighbouring systems; find the first anomaly. |
| 3. Deep Survey | Combat, factions and faction reputation; follow the signal outward. |
| 4. The Core Signal | Optional endgame: reach the galactic core and decide what to do with it. |

## 4. Core Gameplay Mechanics

### 4.1 Piloting (the Elite layer)

- 6DOF flight with inertial damping, throttle, boost and precision landing.
- Shields, hull, turrets, missiles; dogfights are avoidable as often as they are forced.
- FTL travel with charge time that doubles as the generation window.
- Docking is physical: approach, align, clamp.

### 4.2 On Foot (the NMS layer)

- First-person walking, jumping and a rechargeable jetpack.
- Mining tools for ore and harvestable flora; scanning for fauna and anomalies.
- Building: placeable structures, storage and crafting stations on any solid surface.

### 4.3 Shared Systems

- One inventory and one save state across flight and on-foot modes.
- Resources, credits, ship modules (engines, shields, cargo, mining lasers).
- Galaxy map as a cockpit hologram: select a system to set a course; no scene change.

## 5. Procedural World Generation

### 5.1 Galaxy Graph

- About 2,000–5,000 star systems linked by FTL lanes, 3–6 lanes per system.
- Each system is seeded by its id **and** the lane you arrived by, so the same star can differ by route.

### 5.2 System

- One star (spectral class drives color and light), 3–9 bodies, stations, asteroid belts, factions and anomalies.
- Proper orbital mechanics: Keplerian periods, non-overlapping orbits, belts between orbits.

### 5.3 Bodies & Biomes

- Rocky, gas and ice bodies; biomes define surface, liquids, flora, fauna and resources.
- Every visible body can be landed on or physically approached (aerostat stations in gas giants).

### 5.4 Generation Pipeline

| Stage | What Happens |
| --- | --- |
| 1. Galaxy Graph | Systems and lanes created lazily, on demand. |
| 2. System | Generated during FTL transit; seeded by system id and entry lane. |
| 3. Bodies | Orbital parameters, biomes and climate assigned by temperature zone. |
| 4. Points of Interest | Stations, anomalies, wrecks and wildlife placed at scored viewpoints. |
| 5. Validation | Walkability and vista checks; failed bodies are regenerated. |

### 5.5 Guarantees

- Every visible body can be landed on or approached. Nothing in the sky is a backdrop.
- Every system has a route back; no one is ever permanently lost.
- No system generates without at least one point of interest worth visiting.

## 6. Progression & Economy

- **Credits** from trading, mining and bounties; spent on modules and base parts.
- **Modules** change how you fly and mine: engines, shields, cargo racks, mining lasers, FTL drives.
- **Skill trees** in three tracks: Pilot, Explorer, Trader.
- **Bases** provide storage, crafting and a home base with its own procedural surroundings.
- **Faction reputation** opens trade routes, contracts and safe passage.

## 7. Session Structure

1. Undock or launch from the surface.
2. Choose a destination in the current system (map overlay, live flight).
3. Fly or FTL; generation happens during transit.
4. Arrive, scan, choose: land and explore, fight, or trade.
5. Upgrade and depart. Sessions are open-ended; there is no fail state.

## 8. Comfort & Accessibility

- Invertible controls, adjustable FOV and motion damping.
- Comfort options for scale transitions (orbit-to-surface blending styles).
- Subtitles and a full remappable control scheme; controller-first support.

## 9. Monetization

Premium purchase; no microtransactions. An optional free demo covers the home system and one FTL jump.

## Appendix: Sample System — Tern Reach

| Parameter | Specification |
| --- | --- |
| Star | Yellow dwarf, 18-minute local day cycle on planets |
| Bodies | 5: one ocean world, one desert, one tundra, one gas giant with aerostat station, one rocky moon |
| Points of Interest | Trade station, pirate anomaly, wildlife migration, wreck with modules |
| Resources | Ice, silicates, exotic flora |
| Factions | Independent traders and a pirate clan contesting the moon |
| Estimated Visit | 45–90 minutes on foot and in ship |
