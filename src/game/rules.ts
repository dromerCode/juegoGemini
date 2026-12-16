import {
  ACT3_BEAT_SEC,
  BOSS_ACT_HP,
  COMBO_DAMAGES,
  COYOTE_TIME_SEC,
  DOUBLE_JUMP_VELOCITY,
  INPUT_BUFFER_SEC,
  JUMP_VELOCITY,
  PARRY_REFLECT_DAMAGE,
  PARRY_SPECIAL_GAIN,
  PARRY_WINDOW_EASY_SEC,
  PARRY_WINDOW_SEC,
  PLAYER_MAX_HP_EASY,
  PLAYER_MAX_HP_NORMAL,
  VARIABLE_JUMP_CUT,
} from './constants';
import type { EchoSample, InputActionBuffers, RankGrade, Rect } from './types';

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function damp(current: number, target: number, lambda: number, dt: number): number {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

export function circleIntersectsRect(cx: number, cy: number, r: number, rect: Rect): boolean {
  const closestX = clamp(cx, rect.x, rect.x + rect.w);
  const closestY = clamp(cy, rect.y, rect.y + rect.h);
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy <= r * r;
}

export function createEmptyBuffers(): InputActionBuffers {
  return { jump: 0, attack: 0, parry: 0, dash: 0, special: 0 };
}

export function triggerBuffer(
  buffers: InputActionBuffers,
  action: keyof InputActionBuffers,
  duration = INPUT_BUFFER_SEC
): void {
  buffers[action] = duration;
}

export function tickBuffers(buffers: InputActionBuffers, dt: number): void {
  buffers.jump = Math.max(0, buffers.jump - dt);
  buffers.attack = Math.max(0, buffers.attack - dt);
  buffers.parry = Math.max(0, buffers.parry - dt);
  buffers.dash = Math.max(0, buffers.dash - dt);
  buffers.special = Math.max(0, buffers.special - dt);
}

export function consumeBuffer(
  buffers: InputActionBuffers,
  action: keyof InputActionBuffers
): boolean {
  if (buffers[action] > 0) {
    buffers[action] = 0;
    return true;
  }
  return false;
}

/**
 * Pure jump resolution supporting coyote time (105ms), input buffering (120ms),
 * double jump, and variable jump height cut.
 */
export function resolveJumpAttempt(params: {
  grounded: boolean;
  coyoteTimer: number;
  jumpsRemaining: number;
  jumpBuffered: boolean;
}): { performed: 'none' | 'ground' | 'air'; newVy: number | null; jumpsRemaining: number } {
  if (!params.jumpBuffered) {
    return { performed: 'none', newVy: null, jumpsRemaining: params.jumpsRemaining };
  }
  if (params.grounded || params.coyoteTimer > 0) {
    return {
      performed: 'ground',
      newVy: JUMP_VELOCITY,
      jumpsRemaining: 1,
    };
  }
  if (params.jumpsRemaining > 0) {
    return {
      performed: 'air',
      newVy: DOUBLE_JUMP_VELOCITY,
      jumpsRemaining: params.jumpsRemaining - 1,
    };
  }
  return { performed: 'none', newVy: null, jumpsRemaining: params.jumpsRemaining };
}

export function applyVariableJumpCut(vy: number, jumpHeld: boolean): number {
  if (!jumpHeld && vy < -120) {
    return vy * VARIABLE_JUMP_CUT;
  }
  return vy;
}

export function updateCoyoteTimer(grounded: boolean, currentCoyote: number, dt: number): number {
  return grounded ? COYOTE_TIME_SEC : Math.max(0, currentCoyote - dt);
}

/**
 * Combat & Easy Mode scaling helpers
 */
export function getPlayerMaxHp(easyMode: boolean): number {
  return easyMode ? PLAYER_MAX_HP_EASY : PLAYER_MAX_HP_NORMAL;
}

export function getParryWindow(easyMode: boolean): number {
  return easyMode ? PARRY_WINDOW_EASY_SEC : PARRY_WINDOW_SEC;
}

export function computePlayerDamageToBoss(
  comboStep: 1 | 2 | 3,
  bossStaggered: boolean,
  easyMode: boolean
): number {
  const base = COMBO_DAMAGES[comboStep];
  const staggerMult = bossStaggered ? 1.35 : 1.0;
  const easyMult = easyMode ? 1.2 : 1.0;
  return Math.round(base * staggerMult * easyMult);
}

export function computeParryOutcome(params: {
  parryActive: boolean;
  hazardParryable: boolean;
  bossThreads: number;
  specialGauge: number;
  easyMode: boolean;
}): {
  success: boolean;
  reflectedDamage: number;
  newThreads: number;
  threadBroken: boolean;
  staggerBoss: boolean;
  newSpecialGauge: number;
} {
  if (!params.parryActive || !params.hazardParryable) {
    return {
      success: false,
      reflectedDamage: 0,
      newThreads: params.bossThreads,
      threadBroken: false,
      staggerBoss: false,
      newSpecialGauge: params.specialGauge,
    };
  }
  const newThreads = Math.max(0, params.bossThreads - 1);
  const threadBroken = params.bossThreads > 0;
  const staggerBoss = threadBroken && newThreads === 0;
  const damage = Math.round(PARRY_REFLECT_DAMAGE * (params.easyMode ? 1.2 : 1.0));
  return {
    success: true,
    reflectedDamage: damage,
    newThreads,
    threadBroken,
    staggerBoss,
    newSpecialGauge: clamp(params.specialGauge + PARRY_SPECIAL_GAIN, 0, 100),
  };
}

/**
 * Act progression & victory/defeat evaluation
 */
export function getActBossMaxHp(act: 1 | 2 | 3): number {
  return BOSS_ACT_HP[act];
}

export function resolveBossDefeatPhase(act: 1 | 2 | 3): 'act2_transition' | 'act3_transition' | 'climax' {
  if (act === 1) return 'act2_transition';
  if (act === 2) return 'act3_transition';
  return 'climax';
}

/**
 * Calculates final theatrical grade (S, A, B, C) based on hits taken,
 * parries landed, clear time, and easy mode.
 */
export function calculateRank(params: {
  elapsedTime: number;
  parries: number;
  hitsTaken: number;
  easyMode?: boolean;
}): RankGrade {
  let score = 100;
  // Penalize hits taken
  score -= params.hitsTaken * 10;
  // Reward parries up to +25
  score += Math.min(25, params.parries * 3.5);
  // Target clear time ~240s (4 minutes); slight penalty only if very slow
  if (params.elapsedTime > 300) {
    score -= Math.min(20, Math.floor((params.elapsedTime - 300) / 15) * 3);
  } else if (params.elapsedTime <= 210) {
    score += 6;
  }
  if (params.easyMode) {
    score -= 8;
  }

  if (score >= 95 && params.hitsTaken <= 2 && params.parries >= 4) return 'S';
  if (score >= 76) return 'A';
  if (score >= 52) return 'B';
  return 'C';
}

const RANK_ORDER: Record<RankGrade, number> = { C: 1, B: 2, A: 3, S: 4 };

export function pickHigherRank(a: RankGrade | null, b: RankGrade): RankGrade {
  if (!a) return b;
  return RANK_ORDER[b] >= RANK_ORDER[a] ? b : a;
}

/**
 * Act 3 rhythmic quantization helper: returns beat index and normalized 0..1 phase inside the beat.
 */
export function getBeatState(songTimeSec: number, beatSec = ACT3_BEAT_SEC): {
  beatIndex: number;
  beatInBar: number; // 0, 1, 2, 3
  phase: number; // 0..1
  pulse: number; // 1 at beat onset, decaying sharply
} {
  const safeTime = Math.max(0, songTimeSec);
  const rawBeats = safeTime / beatSec;
  const beatIndex = Math.floor(rawBeats);
  const phase = rawBeats - beatIndex;
  const pulse = Math.pow(1 - phase, 3);
  return {
    beatIndex,
    beatInBar: beatIndex % 4,
    phase,
    pulse,
  };
}

/**
 * Fixed-capacity ring buffer for recording Iris's movements so Act 2 Echo Puppets
 * faithfully copy her actions from ~1.8 seconds earlier.
 */
export class EchoRecorder {
  private readonly buffer: EchoSample[];
  private writeIndex = 0;
  private count = 0;

  constructor(private readonly capacity = 180) {
    this.buffer = new Array<EchoSample>(capacity);
  }

  reset(): void {
    this.writeIndex = 0;
    this.count = 0;
  }

  record(sample: EchoSample): void {
    this.buffer[this.writeIndex] = { ...sample };
    this.writeIndex = (this.writeIndex + 1) % this.capacity;
    if (this.count < this.capacity) {
      this.count++;
    }
  }

  sampleDelayed(framesAgo: number): EchoSample | null {
    if (this.count === 0) return null;
    const clampedDelay = clamp(Math.floor(framesAgo), 1, this.count);
    const idx = (this.writeIndex - clampedDelay + this.capacity) % this.capacity;
    return this.buffer[idx] ?? null;
  }

  getLength(): number {
    return this.count;
  }
}

export function formatTimeClock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
