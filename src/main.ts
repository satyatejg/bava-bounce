import './style.css';
import type { BavaGame } from './game/BavaGame';
import { GameUI } from './ui/GameUI';

function updateLoader(percent: number, status: string): void {
  const fill = document.getElementById('loading-bar-fill');
  const label = document.getElementById('loading-status');
  if (fill) {
    fill.style.width = `${Math.max(4, Math.min(100, percent))}%`;
  }
  if (label) {
    label.textContent = status;
  }
}

function hideLoader(): void {
  const loader = document.getElementById('loading-screen');
  if (!loader) return;
  loader.classList.add('is-hidden');
  window.setTimeout(() => {
    loader.remove();
  }, 380);
}

async function bootstrap(): Promise<void> {
  const bootStart = performance.now();
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  const uiRoot = document.getElementById('ui-root');

  if (!canvas || !uiRoot) {
    throw new Error('Required game DOM elements (#game-canvas, #ui-root) not found.');
  }

  let game: BavaGame | null = null;
  updateLoader(15, 'Loading 3D arcade engine...');

  const ui = new GameUI(uiRoot, false, {
    onPlay: () => game?.startGame(),
    onPause: () => game?.pauseGame(),
    onResume: () => game?.resumeGame(),
    onRestart: () => game?.startGame(),
    onMainMenu: () => game?.returnToTitle(),
    onToggleMute: () => (game ? game.sound.toggleMute() : false),
    onButtonClick: () => game?.sound.playButtonClick(),
  });

  try {
    const { BavaGame: BavaGameClass } = await import('./game/BavaGame');
    updateLoader(32, 'Starting Vizag 3D scene...');

    game = await BavaGameClass.create(
      canvas,
      {
        onStateChange: (state, stats, reason) => {
          ui.setState(state, stats, reason);
        },
        onStatsUpdate: (stats) => {
          ui.updateStats(stats);
        },
        onCallout: (callout) => {
          ui.showCallout(callout);
        },
        onWarningsUpdate: (warnings) => {
          ui.updateWarnings(warnings);
        },
      },
      (percent, status) => {
        updateLoader(percent, status);
      }
    );

    ui.syncMuteState(game.sound.isMuted());

    const win = window as Window & { __bavaDiagnostics?: Record<string, unknown> };
    if (win.__bavaDiagnostics) {
      win.__bavaDiagnostics.totalBootMs = Math.round(performance.now() - bootStart);
    }

    hideLoader();
  } catch (err) {
    console.error('Failed to initialize Bava Bounce:', err);
    updateLoader(100, 'WebGL could not start. Please reload.');
  }
}

void bootstrap();
