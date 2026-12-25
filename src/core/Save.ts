export interface SaveState {
  version: number;
  currentSystemId: string;
  playerPosition: { x: number; y: number; z: number };
  playerRotation: { x: number; y: number; z: number };
  credits: number;
  cargo: Record<string, number>;
  hull: number;
  shield: number;
  visitedSystems: string[];
  tutorialMiningSeen?: boolean;
  timestamp: number;
}

const SAVE_KEY = 'continuum_save';
const SAVE_VERSION = 1;

export class SaveSystem {
  static save(state: Omit<SaveState, 'version' | 'timestamp'>): void {
    const full: SaveState = {
      ...state,
      version: SAVE_VERSION,
      timestamp: Date.now(),
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(full));
  }

  static load(): SaveState | null {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    try {
      const data = JSON.parse(raw) as SaveState;
      if (data.version !== SAVE_VERSION) return null;
      return data;
    } catch {
      return null;
    }
  }

  static clear(): void {
    localStorage.removeItem(SAVE_KEY);
  }

  static hasSave(): boolean {
    return localStorage.getItem(SAVE_KEY) !== null;
  }
}
