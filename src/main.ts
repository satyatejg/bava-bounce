import './style.css';
import { BavaGame } from './game/BavaGame';
import { GameUI } from './ui/GameUI';

function bootstrap(): void {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  const uiRoot = document.getElementById('ui-root');

  if (!canvas || !uiRoot) {
    throw new Error('Required game DOM elements (#game-canvas, #ui-root) not found.');
  }

  let game: BavaGame | null = null;

  const ui = new GameUI(uiRoot, false, {
    onPlay: () => game?.startGame(),
    onPause: () => game?.pauseGame(),
    onResume: () => game?.resumeGame(),
    onRestart: () => game?.startGame(),
    onMainMenu: () => game?.returnToTitle(),
    onToggleMute: () => (game ? game.sound.toggleMute() : false),
    onButtonClick: () => game?.sound.playButtonClick(),
  });

  game = new BavaGame(canvas, {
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
  });

  ui.syncMuteState(game.sound.isMuted());
}

bootstrap();
