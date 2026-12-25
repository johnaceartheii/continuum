import { Game } from './core/Game';

const container = document.getElementById('app')!;
const game = new Game(container);
game.start();

// Expose for debugging
declare global {
  interface Window {
    game: Game;
  }
}
window.game = game;
