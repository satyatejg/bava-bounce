export const GAME_CONSTANTS = {
  // Playable horizontal arena limits
  ARENA_HALF_WIDTH: 5.8,
  PLATFORM_SPAWN_HALF_WIDTH: 4.5,

  // Bounce & Gravity Physics (units ~ meters, crisp arcade feel)
  GRAVITY: -29.5,
  BOUNCE_VELOCITY: 14.8,
  SPRING_VELOCITY: 24.5,
  MAX_FALL_SPEED: -21.0,

  // Horizontal Steering
  MAX_MOVE_SPEED: 9.6,
  GROUND_AIR_ACCEL: 56.0,
  AIR_DRAG: 9.5,
  SLIPPERY_DURATION: 1.35,
  SLIPPERY_ACCEL_MULTIPLIER: 0.36,

  // Player Collision Bounds (forgiving arcade hitbox matching ~1.52m Bava)
  PLAYER_HALF_WIDTH: 0.38,
  PLAYER_FEET_OFFSET: 0.0,
  PLAYER_HIT_RADIUS: 0.37,
  PLAYER_HIT_CENTER_Y: 0.72,

  // Camera
  CAMERA_X_FOLLOW: 0.22,
  CAMERA_Z_OFFSET: -15.6,
  CAMERA_Y_OFFSET: 2.8,
  CAMERA_LOOK_Y_OFFSET: 2.2,
  CAMERA_LOOK_Z: 1.2,
  FALL_GAMEOVER_MARGIN: 8.6,

  // Scoring & Rewards
  POINTS_PER_METER: 10,
  CENTER_LANDING_BONUS: 20,
  SPRING_BONUS: 45,
  NEAR_MISS_BONUS: 60,
  MILESTONE_BONUS: 50,

  // Storage Keys
  STORAGE_BEST_SCORE: 'bava_bounce_best_score_v1',
  STORAGE_BEST_HEIGHT: 'bava_bounce_best_height_v1',
  STORAGE_MUTED: 'bava_bounce_muted_v1',
} as const;

export const TELUGU_LINES = {
  TITLE: 'Ready aa Bava?!',
  FIRST_HINT: 'Move left & right!',
  SPRING: ['Abba, em jump ra!', 'Super Mawa!', 'Rocket Bava!'],
  ACCURATE: ['Mass!', 'Perfect Bava!', 'Sema!'],
  NEAR_MISS: ['CLOSE CALL!', 'Thappinchukunnam ra!'],
  MILESTONE: ['Inka konchem!', 'Super Mawa!', 'Mass climb!'],
  SLIPPERY: ['Ayyo, jarruthundi!', 'Careful Bava!'],
  GAMEOVER_FALL: ['Ayyo!', 'Ekkadiki pothunnav Bava?!', 'Beach sand calling!'],
  GAMEOVER_HAZARD: ['Ayyo, tagilindi!', 'Chappal attack!', 'Kaaki got you!'],
  NEW_BEST: ['NEW BEST!', 'Mass Mawa!'],
  STREAKS: {
    NICE: 'NICE!',
    GREAT: 'GREAT!',
    SUPER: 'SUPER!',
    MASS: 'MASS!',
  },
} as const;
