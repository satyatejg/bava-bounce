import { TELUGU_LINES } from '../game/constants';
import { CalloutEvent, GameState, GameStats, HazardType, HazardWarning } from '../game/types';

export interface UIActions {
  onPlay: () => void;
  onPause: () => void;
  onResume: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
  onToggleMute: () => boolean;
  onButtonClick?: () => void;
}

/**
 * Manages the redesigned coastal arcade UI overlays (v0.3):
 * Clean Main Menu (no descriptive subtitle badge), cohesive Gameplay HUD with live streak badge,
 * Pause overlay, and expressive Game Over screen with PLAY AGAIN and MAIN MENU navigation.
 */
export class GameUI {
  private readonly root: HTMLElement;
  private readonly actions: UIActions;

  private readonly titleLayer: HTMLDivElement;
  private readonly hudLayer: HTMLDivElement;
  private readonly pauseLayer: HTMLDivElement;
  private readonly gameOverLayer: HTMLDivElement;
  private readonly warningsLayer: HTMLDivElement;
  private readonly calloutLayer: HTMLDivElement;
  private readonly firstHintEl: HTMLDivElement;

  private readonly scoreVal: HTMLSpanElement;
  private readonly heightVal: HTMLSpanElement;
  private readonly bestVal: HTMLSpanElement;
  private readonly streakPill: HTMLDivElement;
  private readonly streakVal: HTMLSpanElement;
  private readonly hudNewBestTag: HTMLSpanElement;
  private readonly titleChallengePill: HTMLDivElement;

  private readonly goReactionEl: HTMLDivElement;
  private readonly goHeadline: HTMLDivElement;
  private readonly goScore: HTMLSpanElement;
  private readonly goHeight: HTMLSpanElement;
  private readonly goBest: HTMLSpanElement;
  private readonly goNewBestBadge: HTMLDivElement;

  private readonly muteButtons: HTMLButtonElement[] = [];
  private hintTimeout: number | null = null;
  private calloutTimeout: number | null = null;

  constructor(root: HTMLElement, initialMuted: boolean, actions: UIActions) {
    this.root = root;
    this.actions = actions;

    // 1. Main Menu Overlay (clean, no generic subtitle badge)
    this.titleLayer = document.createElement('div');
    this.titleLayer.className = 'ui-layer title-layer';
    this.titleLayer.innerHTML = `
      <div class="top-right-controls">
        <button class="icon-btn mute-btn" aria-label="Toggle Sound" title="Toggle Sound"></button>
      </div>
      <div class="title-header">
        <h1 class="game-logo">BAVA BOUNCE!</h1>
        <p class="tagline">"Ekkadiki pothunnav Bava?!"</p>
      </div>
      <div class="bava-speech-bubble">
        <span>${TELUGU_LINES.TITLE}</span>
      </div>
      <div class="title-footer">
        <div class="challenge-pill hidden" id="title-challenge-pill"></div>
        <button class="primary-btn play-btn" id="play-btn">PLAY</button>
        <div class="control-hint-row">
          <span class="key-chip">← →</span>
          <span class="key-chip">A / D</span>
          <span class="hint-sep">•</span>
          <span class="key-chip">Drag</span>
        </div>
      </div>
    `;

    // 2. Gameplay HUD
    this.hudLayer = document.createElement('div');
    this.hudLayer.className = 'ui-layer hud-layer hidden';
    this.hudLayer.innerHTML = `
      <div class="hud-top">
        <div class="hud-stats">
          <div class="stat-pill score-pill">
            <span class="stat-label">SCORE</span>
            <span class="stat-value" id="hud-score">0</span>
          </div>
          <div class="stat-pill height-pill">
            <span class="stat-label">HEIGHT</span>
            <span class="stat-value" id="hud-height">0m</span>
          </div>
          <div class="stat-pill best-pill">
            <span class="stat-label">BEST <span class="hud-nb-tag hidden" id="hud-nb-tag">NEW!</span></span>
            <span class="stat-value" id="hud-best">0</span>
          </div>
          <div class="stat-pill streak-pill hidden" id="hud-streak-pill">
            <span class="stat-label">STREAK</span>
            <span class="stat-value" id="hud-streak">x2</span>
          </div>
        </div>
        <div class="hud-actions">
          <button class="icon-btn mute-btn" aria-label="Toggle Sound" title="Toggle Sound"></button>
          <button class="icon-btn pause-btn" id="pause-btn" aria-label="Pause Game" title="Pause">❚❚</button>
        </div>
      </div>
    `;

    this.warningsLayer = document.createElement('div');
    this.warningsLayer.className = 'warnings-layer';
    this.hudLayer.appendChild(this.warningsLayer);

    this.calloutLayer = document.createElement('div');
    this.calloutLayer.className = 'callout-layer';
    this.hudLayer.appendChild(this.calloutLayer);

    this.firstHintEl = document.createElement('div');
    this.firstHintEl.className = 'first-hint hidden';
    this.firstHintEl.textContent = `← ${TELUGU_LINES.FIRST_HINT} →`;
    this.hudLayer.appendChild(this.firstHintEl);

    // 3. Pause Modal (Resume, Restart, Main Menu)
    this.pauseLayer = document.createElement('div');
    this.pauseLayer.className = 'ui-layer modal-layer hidden';
    this.pauseLayer.innerHTML = `
      <div class="modal-card pause-card">
        <div class="modal-header-pill">PAUSED</div>
        <p class="modal-sub">Tea break aa Bava?</p>
        <div class="modal-buttons">
          <button class="primary-btn" id="resume-btn">RESUME</button>
          <button class="secondary-btn" id="pause-restart-btn">RESTART</button>
          <button class="menu-btn" id="pause-menu-btn">MAIN MENU</button>
        </div>
      </div>
    `;

    // 4. Redesigned Game Over Overlay (GAME OVER heading, reaction, PLAY AGAIN + MAIN MENU)
    this.gameOverLayer = document.createElement('div');
    this.gameOverLayer.className = 'ui-layer modal-layer hidden';
    this.gameOverLayer.innerHTML = `
      <div class="modal-card gameover-card">
        <div class="go-top-bar">
          <span class="go-title-tag">GAME OVER</span>
          <span class="new-best-badge hidden" id="go-new-best">★ NEW PERSONAL BEST! ★</span>
        </div>
        <div class="go-reaction-row">
          <div class="go-avatar-medallion" id="go-reaction-icon"></div>
          <div class="go-reaction-copy">
            <h2 class="go-headline" id="go-headline">Ayyo!</h2>
          </div>
        </div>
        <div class="go-stats-grid">
          <div class="go-stat-box">
            <span class="go-label">FINAL SCORE</span>
            <span class="go-val" id="go-score">0</span>
          </div>
          <div class="go-stat-box">
            <span class="go-label">HEIGHT</span>
            <span class="go-val" id="go-height">0m</span>
          </div>
          <div class="go-stat-box wide">
            <span class="go-label">BEST SCORE</span>
            <span class="go-val best" id="go-best">0</span>
          </div>
        </div>
        <div class="modal-buttons">
          <button class="primary-btn" id="play-again-btn">PLAY AGAIN</button>
          <button class="secondary-btn" id="go-menu-btn">MAIN MENU</button>
        </div>
      </div>
    `;

    this.root.appendChild(this.titleLayer);
    this.root.appendChild(this.hudLayer);
    this.root.appendChild(this.pauseLayer);
    this.root.appendChild(this.gameOverLayer);

    this.scoreVal = this.hudLayer.querySelector('#hud-score')!;
    this.heightVal = this.hudLayer.querySelector('#hud-height')!;
    this.bestVal = this.hudLayer.querySelector('#hud-best')!;
    this.streakPill = this.hudLayer.querySelector('#hud-streak-pill')!;
    this.streakVal = this.hudLayer.querySelector('#hud-streak')!;
    this.hudNewBestTag = this.hudLayer.querySelector('#hud-nb-tag')!;
    this.titleChallengePill = this.titleLayer.querySelector('#title-challenge-pill')!;

    this.goReactionEl = this.gameOverLayer.querySelector('#go-reaction-icon')!;
    this.goHeadline = this.gameOverLayer.querySelector('#go-headline')!;
    this.goScore = this.gameOverLayer.querySelector('#go-score')!;
    this.goHeight = this.gameOverLayer.querySelector('#go-height')!;
    this.goBest = this.gameOverLayer.querySelector('#go-best')!;
    this.goNewBestBadge = this.gameOverLayer.querySelector('#go-new-best')!;

    // Bind Mute buttons once
    this.root.querySelectorAll('.mute-btn').forEach((btn) => {
      const b = btn as HTMLButtonElement;
      this.muteButtons.push(b);
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        this.actions.onButtonClick?.();
        const muted = this.actions.onToggleMute();
        this.updateMuteButtons(muted);
        b.blur();
      });
    });
    this.updateMuteButtons(initialMuted);

    // Bind navigation buttons once with click SFX + blur to prevent Space key double-fire
    const bindBtn = (selector: string, handler: () => void) => {
      const el = this.root.querySelector(selector) as HTMLButtonElement | null;
      if (!el) return;
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        this.actions.onButtonClick?.();
        el.blur();
        handler();
      });
    };

    bindBtn('#play-btn', () => this.actions.onPlay());
    bindBtn('#pause-btn', () => this.actions.onPause());
    bindBtn('#resume-btn', () => this.actions.onResume());
    bindBtn('#pause-restart-btn', () => this.actions.onRestart());
    bindBtn('#pause-menu-btn', () => this.actions.onMainMenu());
    bindBtn('#play-again-btn', () => this.actions.onRestart());
    bindBtn('#go-menu-btn', () => this.actions.onMainMenu());
  }

  public syncMuteState(muted: boolean): void {
    this.updateMuteButtons(muted);
  }

  private updateMuteButtons(muted: boolean): void {
    const icon = muted ? '🔇' : '🔊';
    for (const btn of this.muteButtons) {
      btn.textContent = icon;
      btn.classList.toggle('is-muted', muted);
    }
  }

  public setState(state: GameState, stats: GameStats, reason?: 'fall' | 'hazard'): void {
    this.titleLayer.classList.toggle('hidden', state !== 'title');
    this.hudLayer.classList.toggle('hidden', state !== 'playing' && state !== 'paused');
    this.pauseLayer.classList.toggle('hidden', state !== 'paused');
    this.gameOverLayer.classList.toggle('hidden', state !== 'gameover');

    this.updateStats(stats);

    if (state === 'title') {
      if (stats.bestScore > 0) {
        this.titleChallengePill.textContent = `BEAT YOUR BEST: ${stats.bestScore.toLocaleString()}`;
        this.titleChallengePill.classList.remove('hidden');
      } else {
        this.titleChallengePill.classList.add('hidden');
      }
    }

    if (state === 'playing' && stats.bounces <= 1) {
      this.calloutLayer.innerHTML = '';
      this.showFirstHint();
    } else if (state !== 'playing') {
      this.firstHintEl.classList.add('hidden');
      this.warningsLayer.innerHTML = '';
      if (state === 'title') {
        this.calloutLayer.innerHTML = '';
      }
    }

    if (state === 'gameover') {
      this.goScore.textContent = stats.score.toLocaleString();
      this.goHeight.textContent = `${stats.maxHeightMeters}m`;
      this.goBest.textContent = stats.bestScore.toLocaleString();

      const achievedNewBest = stats.isNewBest && stats.score > 0;
      this.goNewBestBadge.classList.toggle('hidden', !achievedNewBest);
      this.gameOverLayer.querySelector('.gameover-card')?.classList.toggle('is-record', achievedNewBest);

      if (achievedNewBest) {
        this.goHeadline.textContent = TELUGU_LINES.NEW_BEST[1];
        this.goReactionEl.innerHTML = this.renderBavaMedallion('celebrate');
      } else if (reason === 'hazard') {
        const lines = TELUGU_LINES.GAMEOVER_HAZARD;
        this.goHeadline.textContent = lines[Math.floor(Math.random() * lines.length)];
        this.goReactionEl.innerHTML = this.renderBavaMedallion('oops');
      } else {
        const lines = TELUGU_LINES.GAMEOVER_FALL;
        this.goHeadline.textContent = lines[Math.floor(Math.random() * lines.length)];
        this.goReactionEl.innerHTML = this.renderBavaMedallion('oops');
      }
    }
  }

  private renderBavaMedallion(mood: 'oops' | 'celebrate'): string {
    if (mood === 'celebrate') {
      return `
        <svg viewBox="0 0 64 64" width="46" height="46" aria-hidden="true">
          <circle cx="32" cy="34" r="24" fill="#c9875e" stroke="#143344" stroke-width="3"/>
          <path d="M11 26 C12 10, 52 10, 53 26 C46 18, 30 16, 17 22 Z" fill="#1d1a22"/>
          <path d="M21 29 Q24 25 27 29" stroke="#1d1a22" stroke-width="2.6" fill="none" stroke-linecap="round"/>
          <path d="M37 29 Q40 25 43 29" stroke="#1d1a22" stroke-width="2.6" fill="none" stroke-linecap="round"/>
          <path d="M22 39 Q32 35 42 39" stroke="#1d1a22" stroke-width="3.4" fill="none" stroke-linecap="round"/>
          <path d="M24 44 Q32 51 40 44" stroke="#faf6ee" stroke-width="3" fill="none" stroke-linecap="round"/>
        </svg>
      `;
    }
    return `
      <svg viewBox="0 0 64 64" width="46" height="46" aria-hidden="true">
        <circle cx="32" cy="34" r="24" fill="#c9875e" stroke="#143344" stroke-width="3"/>
        <path d="M11 26 C12 10, 52 10, 53 26 C46 18, 30 16, 17 22 Z" fill="#1d1a22"/>
        <path d="M20 27 L27 31 M27 27 L20 31" stroke="#1d1a22" stroke-width="2.4" stroke-linecap="round"/>
        <circle cx="40" cy="29" r="3" fill="#1d1a22"/>
        <path d="M22 39 Q32 35 42 39" stroke="#1d1a22" stroke-width="3.2" fill="none" stroke-linecap="round"/>
        <path d="M25 47 Q32 43 39 47" stroke="#4d1c20" stroke-width="2.8" fill="none" stroke-linecap="round"/>
      </svg>
    `;
  }

  private showFirstHint(): void {
    if (this.hintTimeout !== null) window.clearTimeout(this.hintTimeout);
    this.firstHintEl.classList.remove('hidden');
    this.hintTimeout = window.setTimeout(() => {
      this.firstHintEl.classList.add('hidden');
    }, 3000);
  }

  public updateStats(stats: GameStats): void {
    this.scoreVal.textContent = stats.score.toLocaleString();
    this.heightVal.textContent = `${stats.maxHeightMeters}m`;
    this.bestVal.textContent = stats.bestScore.toLocaleString();

    const showNew = stats.isNewBest && stats.previousBestScore > 0;
    this.hudNewBestTag.classList.toggle('hidden', !showNew);

    if (stats.streak >= 2) {
      this.streakPill.classList.remove('hidden');
      this.streakVal.textContent = `x${stats.streak}`;
    } else {
      this.streakPill.classList.add('hidden');
    }
  }

  public showCallout(callout: CalloutEvent): void {
    if (this.calloutTimeout !== null) {
      window.clearTimeout(this.calloutTimeout);
    }
    this.calloutLayer.innerHTML = '';
    const el = document.createElement('div');
    el.className = 'callout-popup';
    el.style.borderColor = callout.color;
    el.innerHTML = `
      <div class="callout-main" style="color: ${callout.color}">${callout.text}</div>
      ${callout.subtext ? `<div class="callout-sub">${callout.subtext}</div>` : ''}
    `;
    this.calloutLayer.appendChild(el);

    this.calloutTimeout = window.setTimeout(() => {
      this.calloutLayer.innerHTML = '';
    }, 1150);
  }

  public updateWarnings(warnings: HazardWarning[]): void {
    if (warnings.length === 0) {
      if (this.warningsLayer.childElementCount > 0) {
        this.warningsLayer.innerHTML = '';
      }
      return;
    }

    const iconMap: Record<HazardType, string> = {
      crow: '🐦',
      chappal: '🩴',
      coconut: '🥥',
      beachball: '🏖️',
    };

    this.warningsLayer.innerHTML = warnings
      .map(
        (w) => `
      <div class="hazard-warning side-${w.side}" style="left:${w.screenXPercent}%; top:${w.screenYPercent}%">
        <span class="warn-bang">!</span>
        <span class="warn-icon">${iconMap[w.type]}</span>
      </div>
    `
      )
      .join('');
  }
}
