import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Input } from './Input';
import { SaveSystem } from './Save';
import { GalaxyGraph, StarSystem, CelestialBodyData, BodyType, Biome, StationData, hashString } from '../galaxy/GalaxyGraph';
import { GalaxyMapUI } from '../galaxy/GalaxyMapUI';
import { StarSystemRenderer } from '../space/StarSystemRenderer';
import { Ship } from '../space/Ship';
import { PlanetSurface } from '../planet/PlanetSurface';
import { HUD } from '../ui/HUD';
import { Trader } from '../economy/Trader';
import { StationMarket } from '../economy/Market';
import { CommodityCategory } from '../economy/Commodities';
import { StationUI } from '../ui/StationUI';
import { MiningSystem } from '../mining/MiningSystem';
import { Asteroid } from '../mining/Asteroid';
import { AudioSystem } from '../audio/AudioSystem';

type GameMode = 'flight' | 'map' | 'ftl_charge' | 'ftl_jump' | 'surface' | 'docked';

export class Game {
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private input: Input;
  private hud: HUD;
  private galaxy: GalaxyGraph;
  private systemRenderer: StarSystemRenderer;
  private ship: Ship;
  private galaxyMap: GalaxyMapUI;
  private planetSurface: PlanetSurface;
  private landedBody: CelestialBodyData | null = null;
  private trader: Trader;
  private stationUI: StationUI;
  private dockedStation: StationData | null = null;
  private stationMarkets = new Map<string, StationMarket>();
  private miningSystem: MiningSystem;
  private miningTarget: Asteroid | null = null;
  private hasMined = false;
  private tutorialMiningSeen = false;
  private audio = new AudioSystem();

  // Retro render scale (PS3/X360-era softness). The composer renders at
  // scale × CSS resolution and the final OutputPass upscales to the canvas.
  private renderScale = 0.75;
  private static RENDER_SCALES = [1, 0.75, 0.5];

  private mode: GameMode = 'flight';
  private currentSystem: StarSystem;
  private clock = new THREE.Clock();

  // FTL state
  private ftlChargeTime = 3.0;
  private ftlChargeProgress = 0;
  private ftlCooldown = 5.0;
  private ftlCooldownTimer = 0;
  private ftlJumpDuration = 2.0;
  private ftlJumpTimer = 0;
  private ftlTargetSystem: StarSystem | null = null;

  // Camera shake during FTL
  private cameraShake = 0;

  constructor(container: HTMLElement) {
    // Renderer
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(1);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    container.appendChild(this.renderer.domElement);
    this.applyRenderSize();

    // Scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x000005);

    // Camera
    this.camera = new THREE.PerspectiveCamera(
      70,
      window.innerWidth / window.innerHeight,
      0.5,
      60000,
    );
    // YXZ Euler order is required for FPS-style look controls: with the
    // default XYZ order, yawing while pitched tilts/snaps the horizon.
    this.camera.rotation.order = 'YXZ';

    // Post-processing: bloom for glow, then OutputPass for correct tone
    // mapping + sRGB conversion (and full-screen upscale from render scale).
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    const bloom = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.5,  // strength
      0.4,  // radius
      0.85, // threshold — only true emissives (stars, sun, engines) bloom,
            // not sunlit terrain
    );
    this.composer.addPass(bloom);
    this.composer.addPass(new OutputPass());
    this.applyRenderSize();

    // Core systems
    this.input = new Input(this.renderer.domElement);
    this.hud = new HUD();
    this.galaxy = new GalaxyGraph(1337);
    this.systemRenderer = new StarSystemRenderer(this.scene, this.galaxy);
    this.ship = new Ship(this.scene);
    this.planetSurface = new PlanetSurface(this.scene, this.audio);
    this.trader = new Trader(1000, 100);
    this.stationUI = new StationUI(this.trader, {
      onUndock: () => this.undock(),
      onTrade: (msg) => {
        this.hud.showMessage(msg);
        this.audio.click();
      },
    });
    this.miningSystem = new MiningSystem(this.scene);

    // Starting system
    const systems = this.galaxy.getAllSystems();
    this.currentSystem = systems[0];
    this.galaxy.discoverSystem(this.currentSystem.id);

    // Galaxy map UI
    this.galaxyMap = new GalaxyMapUI(this.galaxy, this.currentSystem.id);
    this.galaxyMap.setOnSelect((systemId) => this.onMapSelect(systemId));

    // Load system
    this.systemRenderer.loadSystem(this.currentSystem);
    this.hud.setSystem(this.currentSystem.name);
    this.hud.setCredits(this.trader.getCredits());

    // Events
    window.addEventListener('resize', () => this.onResize());
    window.addEventListener('keydown', (e) => this.onKeyDown(e));
    // AudioContext requires a user gesture to start
    this.renderer.domElement.addEventListener('click', () => this.audio.ensureStarted());

    // Hide loading screen
    const loading = document.getElementById('loading');
    if (loading) loading.style.display = 'none';

    // Try to load saved game
    this.loadGame();

    this.hud.showMessage(`Welcome to ${this.currentSystem.name}`, 4000);
  }

  private loadGame(): void {
    const save = SaveSystem.load();
    if (!save) return;

    const system = this.galaxy.getSystem(save.currentSystemId);
    if (system) {
      this.currentSystem = system;
      this.systemRenderer.loadSystem(system);
      this.hud.setSystem(system.name);
      this.galaxyMap.setCurrentSystem(system.id);
      this.ship.setPosition(new THREE.Vector3(
        save.playerPosition.x,
        save.playerPosition.y,
        save.playerPosition.z,
      ));
    }

    this.trader.deserialize({ credits: save.credits, cargo: save.cargo });
    this.ship.hull = save.hull;
    this.ship.shield = save.shield;

    for (const systemId of save.visitedSystems) {
      this.galaxy.discoverSystem(systemId);
    }

    this.tutorialMiningSeen = save.tutorialMiningSeen ?? false;
    // If the player has cargo from mining, consider tutorial eligible
    const cargo = this.trader.getCargo().getAllItems();
    this.hasMined = cargo.some((item) => item.commodity.category === CommodityCategory.Raw);

    this.hud.setCredits(this.trader.getCredits());
    this.hud.showMessage('Save loaded', 2000);
  }

  private applyRenderSize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h);
    // Composer renders at reduced resolution; OutputPass upscales to canvas.
    this.composer?.setSize(Math.floor(w * this.renderScale), Math.floor(h * this.renderScale));
  }

  private cycleRenderScale(): void {
    const current = Game.RENDER_SCALES.indexOf(this.renderScale);
    this.renderScale = Game.RENDER_SCALES[(current + 1) % Game.RENDER_SCALES.length];
    this.applyRenderSize();
    this.hud.showMessage(`Render scale: ${Math.round(this.renderScale * 100)}%`);
  }

  private onResize(): void {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.applyRenderSize();
  }

  private onKeyDown(e: KeyboardEvent): void {
    this.audio.ensureStarted();
    if (e.code === 'KeyV') {
      this.cycleRenderScale();
    }
    if (e.code === 'KeyN') {
      const muted = this.audio.toggleMute();
      this.hud.showMessage(muted ? 'Sound muted' : 'Sound on');
    }
    if (e.code === 'KeyM' || e.code === 'Escape') {
      if (this.mode === 'flight') {
        this.openMap();
      } else if (this.mode === 'map') {
        this.closeMap();
      } else if (this.mode === 'docked') {
        this.undock();
      }
    }
    if (e.code === 'KeyJ' && this.mode === 'flight' && this.ftlCooldownTimer <= 0) {
      this.tryFTLJump();
    }
    if (e.code === 'KeyL' && this.mode === 'flight') {
      this.tryLand();
    }
    if (e.code === 'KeyK' && this.mode === 'flight') {
      this.tryDock();
    }
    if (e.code === 'KeyT' && this.mode === 'surface') {
      this.takeOff();
    }
    if (e.code === 'KeyU' && this.mode === 'docked') {
      this.undock();
    }
    if (e.code === 'KeyP') {
      this.saveGame();
    }
  }

  private updateMining(deltaTime: number): void {
    if (this.mode !== 'flight') {
      this.miningSystem.setMining(false);
      this.audio.setMining(false);
      this.miningTarget = null;
      this.hud.hideMiningTarget();
      return;
    }

    const field = this.systemRenderer.getAsteroidField();
    if (!field) {
      this.miningTarget = null;
      this.hud.hideMiningTarget();
      return;
    }

    const shipPos = this.ship.getPosition();
    const forward = this.ship.getForward();

    // Update target based on crosshair
    const target = this.miningSystem.updateTarget(field, shipPos, forward);
    this.miningTarget = target?.asteroid ?? null;

    // Hold X to mine
    const wantsMining = this.input.isKeyDown('KeyX');
    this.miningSystem.setMining(wantsMining && this.miningTarget !== null);
    this.audio.setMining(this.miningSystem.isMiningActive());

    // Update mining HUD
    if (this.miningTarget) {
      this.hud.showMiningTarget(
        this.miningTarget.commodity.name,
        this.miningTarget.remainingYield,
        this.miningTarget.maxYield,
        this.miningSystem.isMiningActive(),
      );
    } else {
      this.hud.hideMiningTarget();
    }

    if (this.miningSystem.isMiningActive()) {
      const result = this.miningSystem.mineTick(deltaTime, this.trader.getCargo());
      if (result) {
        this.hasMined = true;
        this.hud.showMiningYield(result.name, result.extracted);
      }
      if (this.miningTarget?.isDepleted()) {
        this.hud.showMessage('Asteroid depleted', 1500);
        this.miningTarget = null;
      }
    }

    // Position laser beam
    this.miningSystem.positionLaser(shipPos, forward);
  }

  private tryDock(): void {
    if (!this.currentSystem.station) {
      this.hud.showMessage('No station in this system');
      return;
    }

    const shipPos = this.ship.getPosition();
    const stationPos = this.systemRenderer.getStationWorldPosition();
    if (!stationPos) return;

    const dist = shipPos.distanceTo(stationPos);
    const dockRange = this.currentSystem.station.radius * 4;

    if (dist <= dockRange) {
      this.dock();
    } else {
      this.hud.showMessage(`Station out of range. Fly within ${Math.round(dockRange)}m of the station.`);
    }
  }

  private dock(): void {
    if (!this.currentSystem.station) return;

    this.mode = 'docked';
    this.dockedStation = this.currentSystem.station;
    this.input.exitPointerLock();

    // Get or create market for this station
    const stationId = this.dockedStation.id;
    let market = this.stationMarkets.get(stationId);
    if (!market) {
      market = new StationMarket(stationId, this.currentSystem.id);
      this.stationMarkets.set(stationId, market);
    }

    this.stationUI.show(market, this.dockedStation.name, this.currentSystem.name);
    this.hud.showMessage(`Docked at ${this.dockedStation.name}`);
    this.audio.thump();

    // First dock after mining: show trading tutorial
    if (this.hasMined && !this.tutorialMiningSeen) {
      this.tutorialMiningSeen = true;
      this.stationUI.showMiningTutorial();
      this.saveGame();
    }
  }

  private undock(): void {
    if (this.mode !== 'docked') return;

    this.stationUI.hide();
    this.mode = 'flight';
    this.hud.showMessage(`Undocked from ${this.dockedStation?.name ?? 'station'}`);
    this.dockedStation = null;
    this.hud.setCredits(this.trader.getCredits());
    this.audio.thump();
  }

  private tryLand(): void {
    // Find the nearest landable body
    const shipPos = this.ship.getPosition();
    let nearestBody: CelestialBodyData | null = null;
    let minDist = Infinity;

    for (const body of this.currentSystem.bodies) {
      if (!body.hasLandableSurface || body.type === BodyType.Star) continue;
      const bodyPos = this.systemRenderer.getBodyWorldPosition(body.id);
      if (!bodyPos) continue;
      const dist = shipPos.distanceTo(bodyPos);
      // Must be within landing range (body radius * 5)
      if (dist < body.radius * 5 && dist < minDist) {
        minDist = dist;
        nearestBody = body;
      }
    }

    if (nearestBody) {
      this.landedBody = nearestBody;
      this.mode = 'surface';
      this.systemRenderer.getGroup().visible = false;
      this.ship.setVisible(false);
      this.planetSurface.loadPlanet(
        nearestBody.biome ?? Biome.Barren,
        hashString(nearestBody.id),
        200 + nearestBody.radius * 4,
      );
      // Reset the camera to a level horizon, keeping the current yaw, so the
      // view doesn't start rolled/pitched from the ship's flight orientation.
      const forward = this.ship.getForward();
      const yaw = Math.atan2(-forward.x, -forward.z);
      this.camera.rotation.set(0, yaw, 0);
      this.systemRenderer.setSpaceBackgroundVisible(false);
      this.hud.setSystem(`${nearestBody.name} — Surface`);
      this.hud.showMessage(`Landed on ${nearestBody.name}. Press T to take off.`, 5000);
      this.input.exitPointerLock();
    } else {
      this.hud.showMessage('No landable body in range. Fly closer to a planet or moon.');
    }
  }

  private takeOff(): void {
    if (!this.landedBody) return;
    this.mode = 'flight';
    this.planetSurface.clear();
    this.systemRenderer.getGroup().visible = true;
    this.systemRenderer.setSpaceBackgroundVisible(true);
    this.ship.setVisible(true);

    // Place ship above the body
    const bodyPos = this.systemRenderer.getBodyWorldPosition(this.landedBody.id);
    if (bodyPos) {
      const above = bodyPos.clone().add(new THREE.Vector3(0, this.landedBody.radius + 50, 0));
      this.ship.setPosition(above);
    }

    this.hud.setSystem(this.currentSystem.name);
    this.hud.showMessage(`Launched from ${this.landedBody.name}`);
    this.landedBody = null;
  }

  private openMap(): void {
    this.mode = 'map';
    this.galaxyMap.show();
    this.input.exitPointerLock();
  }

  private closeMap(): void {
    this.mode = 'flight';
    this.galaxyMap.hide();
  }

  private onMapSelect(systemId: string): void {
    const target = this.galaxy.getSystem(systemId);
    if (!target) return;

    if (systemId === this.currentSystem.id) {
      this.hud.showMessage('You are already in this system');
      return;
    }

    if (this.galaxyMap.canJumpTo(systemId)) {
      this.hud.showMessage(`Course set: ${target.name} — Press J to jump`);
      this.ftlTargetSystem = target;
    } else {
      this.hud.showMessage(`${target.name} is not adjacent. Plot a course through linked systems.`);
      this.ftlTargetSystem = null;
    }
  }

  private tryFTLJump(): void {
    if (!this.ftlTargetSystem) {
      this.hud.showMessage('No destination set. Open galaxy map (M) and select a connected system.');
      return;
    }
    this.mode = 'ftl_charge';
    this.ftlChargeProgress = 0;
    this.hud.setFTL('CHARGING', 0);
    this.hud.showMessage(`FTL charge initiated → ${this.ftlTargetSystem.name}`);
    this.audio.ftlCharge(this.ftlChargeTime);
  }

  private updateFTL(deltaTime: number): void {
    if (this.mode === 'ftl_charge') {
      this.ftlChargeProgress += deltaTime / this.ftlChargeTime;
      this.hud.setFTL('CHARGING', Math.min(1, this.ftlChargeProgress));

      // Camera vibration during charge
      this.cameraShake = this.ftlChargeProgress * 0.5;

      if (this.ftlChargeProgress >= 1) {
        this.mode = 'ftl_jump';
        this.ftlJumpTimer = 0;
        this.hud.setFTL('JUMP');
        this.audio.ftlJump(this.ftlJumpDuration);
      }
    } else if (this.mode === 'ftl_jump') {
      this.ftlJumpTimer += deltaTime;
      const t = this.ftlJumpTimer / this.ftlJumpDuration;
      this.cameraShake = Math.max(0, 1 - t) * 2;

      // Starfield warp effect: scale stars outward for a streak effect
      const starfield = this.scene.children.find(
        (c) => c instanceof THREE.Points,
      ) as THREE.Points | undefined;
      if (starfield) {
        const scale = 1 + t * t * 3;
        starfield.scale.setScalar(scale);
        starfield.rotation.z += deltaTime * t * 2;
      }

      if (t >= 1) {
        this.completeJump();
      }
    }

    if (this.ftlCooldownTimer > 0) {
      this.ftlCooldownTimer -= deltaTime;
      this.hud.setFTL('COOLDOWN', 1 - this.ftlCooldownTimer / this.ftlCooldown);
      if (this.ftlCooldownTimer <= 0) {
        this.hud.setFTL('READY');
      }
    }
  }

  private completeJump(): void {
    if (!this.ftlTargetSystem) return;

    // Reset starfield warp
    const starfield = this.scene.children.find(
      (c) => c instanceof THREE.Points,
    ) as THREE.Points | undefined;
    if (starfield) {
      starfield.scale.setScalar(1);
      starfield.rotation.z = 0;
    }

    // Switch systems
    this.currentSystem = this.ftlTargetSystem;
    this.galaxy.discoverSystem(this.currentSystem.id);
    this.systemRenderer.loadSystem(this.currentSystem);
    this.hud.setSystem(this.currentSystem.name);
    this.galaxyMap.setCurrentSystem(this.currentSystem.id);

    // Reset ship position near the star
    this.ship.setPosition(new THREE.Vector3(0, 0, 800));

    this.mode = 'flight';
    this.ftlTargetSystem = null;
    this.ftlChargeProgress = 0;
    this.cameraShake = 0;
    this.ftlCooldownTimer = this.ftlCooldown;
    this.hud.setFTL('COOLDOWN', 0);
    this.hud.showMessage(`Arrived: ${this.currentSystem.name}`, 4000);

    this.saveGame();
  }

  private updateCamera(deltaTime: number): void {
    const shipObj = this.ship.getObject();

    if (this.mode === 'surface' || this.mode === 'docked') {
      // First-person camera on surface is handled by PlanetSurface
      // Docked mode keeps the last camera position
      return;
    }

    if (this.mode === 'ftl_jump') {
      // Wild camera during jump
      const t = this.ftlJumpTimer / this.ftlJumpDuration;
      this.camera.position.copy(shipObj.position);
      this.camera.position.x += (Math.random() - 0.5) * this.cameraShake * 10;
      this.camera.position.y += (Math.random() - 0.5) * this.cameraShake * 10;
      this.camera.position.z += (Math.random() - 0.5) * this.cameraShake * 10;
      this.camera.quaternion.copy(shipObj.quaternion);
      this.camera.rotateZ(t * Math.PI * 4); // Spin during jump
    } else {
      // Chase camera behind ship
      const offset = new THREE.Vector3(0, 3, 15);
      offset.applyQuaternion(shipObj.quaternion);
      const targetPos = shipObj.position.clone().add(offset);

      // Smooth camera follow
      this.camera.position.lerp(targetPos, 1 - Math.pow(0.001, deltaTime));
      this.camera.quaternion.slerp(shipObj.quaternion, 1 - Math.pow(0.001, deltaTime));

      // Charge vibration
      if (this.mode === 'ftl_charge') {
        this.camera.position.x += (Math.random() - 0.5) * this.cameraShake;
        this.camera.position.y += (Math.random() - 0.5) * this.cameraShake;
      }
    }
  }

  private updateHUD(): void {
    this.hud.setVelocity(this.ship.getSpeed());
    this.hud.setHull(this.ship.hull);
    this.hud.setShield(this.ship.shield);
    this.hud.setCredits(this.trader.getCredits());
  }

  private updateEngineAudio(): void {
    if (this.mode === 'flight') {
      const throttle = this.input.isKeyDown('Space') ? 1 : 0;
      const speedRatio = Math.min(1, this.ship.getSpeed() / 500);
      this.audio.setEngine(throttle, this.ship.isBoosting(), speedRatio);
    } else {
      this.audio.setEngine(0, false, 0);
    }
  }

  private saveGame(): void {
    const pos = this.ship.getPosition();
    const rot = this.ship.getObject().rotation;
    const traderData = this.trader.serialize();
    SaveSystem.save({
      currentSystemId: this.currentSystem.id,
      playerPosition: { x: pos.x, y: pos.y, z: pos.z },
      playerRotation: { x: rot.x, y: rot.y, z: rot.z },
      credits: traderData.credits,
      cargo: traderData.cargo,
      hull: this.ship.hull,
      shield: this.ship.shield,
      visitedSystems: this.galaxy.getAllSystems()
        .filter((s) => s.discovered)
        .map((s) => s.id),
      tutorialMiningSeen: this.tutorialMiningSeen,
    });
    this.hud.showMessage('Game saved');
  }

  start(): void {
    this.clock.start();
    this.renderer.setAnimationLoop(() => this.loop());
  }

  private loop(): void {
    const deltaTime = Math.min(this.clock.getDelta(), 0.1);

    if (this.mode === 'flight') {
      this.ship.update(deltaTime, this.input);
    } else if (this.mode === 'surface') {
      this.planetSurface.update(deltaTime, this.input, this.camera);
    }
    // 'docked' mode: no ship/surface updates, UI handles interaction

    if (this.mode !== 'surface' && this.mode !== 'docked') {
      this.systemRenderer.update(deltaTime);
    }
    this.updateMining(deltaTime);
    this.updateFTL(deltaTime);
    this.updateCamera(deltaTime);
    this.updateHUD();
    this.updateEngineAudio();

    if (this.mode === 'map') {
      this.galaxyMap.draw();
    }

    this.composer.render();
  }

  dispose(): void {
    this.systemRenderer.dispose();
    this.planetSurface.dispose();
    this.miningSystem.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }
}
