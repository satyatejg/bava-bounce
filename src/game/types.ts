export type GameState = 'title' | 'playing' | 'paused' | 'gameover';

export type PlatformType = 'normal' | 'spring' | 'crumbling' | 'slippery' | 'moving';

export type HazardType = 'crow' | 'chappal' | 'coconut' | 'beachball';

export type BavaExpression =
  | 'confident'
  | 'surprised'
  | 'focused'
  | 'relieved'
  | 'celebratory'
  | 'embarrassed';

export interface GameStats {
  score: number;
  bonusScore: number;
  heightMeters: number;
  maxHeightMeters: number;
  bestScore: number;
  bestHeight: number;
  previousBestScore: number;
  isNewBest: boolean;
  bounces: number;
  nearMisses: number;
  streak: number;
  bestStreak: number;
}

export interface CalloutEvent {
  text: string;
  subtext?: string;
  color: string;
  worldX?: number;
  worldY?: number;
}

export interface HazardWarning {
  id: number;
  type: HazardType;
  side: 'left' | 'right' | 'top';
  screenYPercent: number;
  screenXPercent: number;
}
