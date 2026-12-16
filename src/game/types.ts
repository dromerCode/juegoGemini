export type ShellState = 'title' | 'playing' | 'paused' | 'gameover';

export type BattlePhase =
  | 'title'
  | 'intro'
  | 'act1'
  | 'act2_transition'
  | 'act2'
  | 'act3_transition'
  | 'act3'
  | 'climax'
  | 'victory'
  | 'defeat';

export type RankGrade = 'S' | 'A' | 'B' | 'C';

export interface GameSettings {
  volume: number; // 0 to 1
  muted: boolean;
  easyMode: boolean;
  reduceFlashes: boolean;
}

export interface RunStats {
  elapsedTime: number;
  parries: number;
  hitsTaken: number;
  maxCombo: number;
  threadsCut: number;
  currentAct: 1 | 2 | 3;
  bossHpPercent: number;
  rank: RankGrade;
  bestRank: RankGrade | null;
}

export interface HudSnapshot {
  shellState: ShellState;
  phase: BattlePhase;
  actNumber: 1 | 2 | 3;
  actTitle: string;
  playerHp: number;
  playerMaxHp: number;
  specialGauge: number; // 0 to 100
  comboCount: number;
  bossHp: number;
  bossMaxHp: number;
  bossGhostHp: number;
  bossThreads: number;
  bossMaxThreads: number;
  bossNameVisible: boolean;
  dialogueText: string | null;
  dialogueSpeaker: 'Iris' | 'La Marionetista' | null;
  climaxPromptVisible: boolean;
  introSkippable: boolean;
  runStats: RunStats;
  settings: GameSettings;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Platform {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  oneWay: boolean;
  style: 'stage' | 'plank' | 'moon' | 'chandelier' | 'box';
  tilt: number;
  broken: boolean;
}

export interface InputActionBuffers {
  jump: number;
  attack: number;
  parry: number;
  dash: number;
  special: number;
}

export interface InputSnapshot {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jumpHeld: boolean;
  buffers: InputActionBuffers;
}

export interface EchoSample {
  x: number;
  y: number;
  facing: 1 | -1;
  attacking: boolean;
  comboStep: number;
  grounded: boolean;
}

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  facing: 1 | -1;
  grounded: boolean;
  coyoteTimer: number;
  jumpsRemaining: number;
  hp: number;
  maxHp: number;
  invulnTimer: number;
  hurtTimer: number;
  flashTimer: number;

  // Attack combo (3-hit ribbon slash)
  attackTimer: number;
  attackDuration: number;
  attackActiveStart: number;
  attackActiveEnd: number;
  comboStep: 0 | 1 | 2 | 3;
  comboWindowTimer: number;
  attackHitIds: Set<string>;

  // Parry
  parryTimer: number;
  parryCooldown: number;
  parrySuccessTimer: number;

  // Dash
  dashTimer: number;
  dashCooldown: number;
  dashDir: 1 | -1;

  // Final attack ("Lazo del Alba")
  specialGauge: number;
  specialTimer: number;

  // Animation kinematics
  scaleX: number;
  scaleY: number;
  runCycle: number;
  transformProgress: number; // 0 = silhouette/civilian, 1 = luminous magical girl
  afterimages: Array<{
    x: number;
    y: number;
    facing: 1 | -1;
    alpha: number;
    color: string;
    scaleX: number;
    scaleY: number;
  }>;
}

export type HazardKind =
  | 'giant_hand'
  | 'scissors'
  | 'spotlight'
  | 'crowd_prop'
  | 'echo_puppet'
  | 'rhythm_lance'
  | 'rhythm_orb'
  | 'climax_thread';

export interface Hazard {
  id: string;
  kind: HazardKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  angle: number;
  targetX: number;
  targetY: number;
  state: 'telegraph' | 'active' | 'recover' | 'reflected' | 'dying';
  timer: number;
  telegraphDuration: number;
  activeDuration: number;
  parryable: boolean;
  damage: number;
  hitPlayer: boolean;
  parried: boolean;
  stopMotionFrame: number;
  // Extra metadata for specific hazards
  side?: 'left' | 'right';
  propType?: 'mask' | 'rose' | 'fan';
  echoIndex?: number;
  hp?: number;
  maxHp?: number;
  flashTimer?: number;
  beatTag?: number;
}

export interface BossState {
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  ghostHp: number;
  threads: number;
  maxThreads: number;
  staggerTimer: number;
  hitFlashTimer: number;
  stopMotionClock: number;
  stopMotionPose: number;
  tiltAngle: number;
  attackTimer: number;
  attackIndex: number;
  vulnerable: boolean;
  maskCrackLevel: number; // 0..3
  visible: boolean;
  expression: 'serene' | 'amused' | 'furious' | 'cracked';
}
