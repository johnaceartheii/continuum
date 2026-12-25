import { GalaxyGraph, StarSystem } from './GalaxyGraph';

export class GalaxyMapUI {
  private container: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private galaxy: GalaxyGraph;
  private currentSystemId: string;
  private selectedSystemId: string | null = null;
  private hoveredSystemId: string | null = null;
  private onSelectCallback?: (systemId: string) => void;
  private cameraOffset = { x: 0, y: 0 };
  private zoom = 1;
  private isDragging = false;
  private lastMouse = { x: 0, y: 0 };

  constructor(galaxy: GalaxyGraph, currentSystemId: string) {
    this.galaxy = galaxy;
    this.currentSystemId = currentSystemId;
    this.container = document.getElementById('galaxy-map')!;
    this.canvas = document.getElementById('map-canvas') as HTMLCanvasElement;
    this.ctx = this.canvas.getContext('2d')!;

    this.resize();
    window.addEventListener('resize', () => this.resize());

    this.canvas.addEventListener('mousedown', (e) => this.onMouseDown(e));
    this.canvas.addEventListener('mousemove', (e) => this.onMouseMove(e));
    this.canvas.addEventListener('mouseup', () => { this.isDragging = false; });
    this.canvas.addEventListener('wheel', (e) => this.onWheel(e));
    this.canvas.addEventListener('click', (e) => this.onClick(e));
  }

  setOnSelect(callback: (systemId: string) => void): void {
    this.onSelectCallback = callback;
  }

  private resize(): void {
    const rect = this.container.getBoundingClientRect();
    this.canvas.width = rect.width;
    this.canvas.height = rect.height;
  }

  show(): void {
    this.container.classList.add('active');
    this.resize();
    this.draw();
  }

  hide(): void {
    this.container.classList.remove('active');
  }

  isVisible(): boolean {
    return this.container.classList.contains('active');
  }

  setCurrentSystem(id: string): void {
    this.currentSystemId = id;
    this.draw();
  }

  private worldToScreen(pos: { x: number; y: number; z: number }): { x: number; y: number } {
    const cx = this.canvas.width / 2;
    const cy = this.canvas.height / 2;
    const scale = 0.3 * this.zoom;
    return {
      x: cx + (pos.x + this.cameraOffset.x) * scale,
      y: cy + (pos.z + this.cameraOffset.y) * scale,
    };
  }

  private screenToWorld(sx: number, sy: number): { x: number; z: number } {
    const cx = this.canvas.width / 2;
    const cy = this.canvas.height / 2;
    const scale = 0.3 * this.zoom;
    return {
      x: (sx - cx) / scale - this.cameraOffset.x,
      z: (sy - cy) / scale - this.cameraOffset.y,
    };
  }

  draw(): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    // Background
    ctx.fillStyle = 'rgba(0, 10, 20, 0.95)';
    ctx.fillRect(0, 0, w, h);

    // Grid
    ctx.strokeStyle = 'rgba(68, 170, 255, 0.05)';
    ctx.lineWidth = 1;
    const gridSize = 50 * this.zoom;
    for (let x = 0; x < w; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const systems = this.galaxy.getAllSystems();

    // Draw lanes (connections)
    ctx.strokeStyle = 'rgba(68, 170, 255, 0.15)';
    ctx.lineWidth = 1;
    for (const sys of systems) {
      const from = this.worldToScreen(sys.position);
      for (const neighborId of sys.neighbors) {
        const neighbor = this.galaxy.getSystem(neighborId);
        if (!neighbor) continue;
        // Only draw each lane once (from lower id)
        if (sys.id < neighborId) {
          const to = this.worldToScreen(neighbor.position);
          ctx.beginPath();
          ctx.moveTo(from.x, from.y);
          ctx.lineTo(to.x, to.y);
          ctx.stroke();
        }
      }
    }

    // Draw systems
    for (const sys of systems) {
      const screen = this.worldToScreen(sys.position);
      const isCurrent = sys.id === this.currentSystemId;
      const isSelected = sys.id === this.selectedSystemId;
      const isHovered = sys.id === this.hoveredSystemId;
      const isNeighbor = this.galaxy.getSystem(this.currentSystemId)?.neighbors.includes(sys.id);

      let radius = 3;
      let color = 'rgba(68, 170, 255, 0.4)';

      if (sys.discovered) {
        color = this.galaxy.getStarColor(sys.starClass);
        radius = 4;
      }
      if (isNeighbor) {
        radius = 5;
        color = '#4af';
      }
      if (isCurrent) {
        radius = 7;
        color = '#4f8';
      }
      if (isSelected) {
        radius = 8;
        color = '#fd4';
      }
      if (isHovered) {
        radius += 2;
      }

      // Glow
      ctx.beginPath();
      ctx.arc(screen.x, screen.y, radius * 2, 0, Math.PI * 2);
      ctx.fillStyle = color.replace(')', ', 0.2)').replace('rgb', 'rgba');
      if (color.startsWith('#')) {
        ctx.fillStyle = color + '33';
      }
      ctx.fill();

      // Core
      ctx.beginPath();
      ctx.arc(screen.x, screen.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();

      // Current system indicator
      if (isCurrent) {
        ctx.beginPath();
        ctx.arc(screen.x, screen.y, radius + 4, 0, Math.PI * 2);
        ctx.strokeStyle = '#4f8';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Label for discovered/neighbor systems
      if (sys.discovered || isNeighbor || isCurrent || isHovered) {
        ctx.font = '10px monospace';
        ctx.fillStyle = 'rgba(200, 220, 255, 0.8)';
        ctx.textAlign = 'center';
        ctx.fillText(sys.name, screen.x, screen.y - radius - 6);
      }
    }

    // Crosshair at center
    ctx.strokeStyle = 'rgba(68, 170, 255, 0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w / 2 - 10, h / 2);
    ctx.lineTo(w / 2 + 10, h / 2);
    ctx.moveTo(w / 2, h / 2 - 10);
    ctx.lineTo(w / 2, h / 2 + 10);
    ctx.stroke();
  }

  private onMouseDown(e: MouseEvent): void {
    this.isDragging = true;
    this.lastMouse = { x: e.offsetX, y: e.offsetY };
  }

  private onMouseMove(e: MouseEvent): void {
    if (this.isDragging) {
      const dx = e.offsetX - this.lastMouse.x;
      const dy = e.offsetY - this.lastMouse.y;
      const scale = 0.3 * this.zoom;
      this.cameraOffset.x -= dx / scale;
      this.cameraOffset.y -= dy / scale;
      this.lastMouse = { x: e.offsetX, y: e.offsetY };
      this.draw();
    } else {
      // Hover detection
      const world = this.screenToWorld(e.offsetX, e.offsetY);
      let hovered: StarSystem | null = null;
      let minDist = 15 / this.zoom;
      for (const sys of this.galaxy.getAllSystems()) {
        const dx = sys.position.x - world.x;
        const dz = sys.position.z - world.z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        if (dist < minDist) {
          minDist = dist;
          hovered = sys;
        }
      }
      const newHovered = hovered?.id ?? null;
      if (newHovered !== this.hoveredSystemId) {
        this.hoveredSystemId = newHovered;
        this.canvas.style.cursor = hovered ? 'pointer' : 'default';
        this.draw();
      }
    }
  }

  private onWheel(e: WheelEvent): void {
    e.preventDefault();
    this.zoom *= e.deltaY > 0 ? 0.9 : 1.1;
    this.zoom = Math.max(0.2, Math.min(5, this.zoom));
    this.draw();
  }

  private onClick(e: MouseEvent): void {
    if (this.isDragging) return;
    const world = this.screenToWorld(e.offsetX, e.offsetY);
    let clicked: StarSystem | null = null;
    let minDist = 15 / this.zoom;
    for (const sys of this.galaxy.getAllSystems()) {
      const dx = sys.position.x - world.x;
      const dz = sys.position.z - world.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < minDist) {
        minDist = dist;
        clicked = sys;
      }
    }
    if (clicked) {
      this.selectedSystemId = clicked.id;
      this.draw();
      if (this.onSelectCallback) {
        this.onSelectCallback(clicked.id);
      }
    }
  }

  getSelectedSystem(): StarSystem | null {
    if (!this.selectedSystemId) return null;
    return this.galaxy.getSystem(this.selectedSystemId) ?? null;
  }

  canJumpTo(systemId: string): boolean {
    const current = this.galaxy.getSystem(this.currentSystemId);
    if (!current) return false;
    return current.neighbors.includes(systemId);
  }
}
