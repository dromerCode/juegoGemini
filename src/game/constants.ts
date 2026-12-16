import type { GameSettings } from './types';

// Fixed-timestep simulation & logical 16:9 theatre stage coordinates
export const STAGE_W = 1280;
export const STAGE_H = 720;
export const GROUND_Y = 610;
export const FIXED_DT = 1 / 60;
export const MAX_RAW_DT = 0.05;

// Player movement & feel constants
export const PLAYER_W = 36;
export const PLAYER_H = 66;
export const PLAYER_MAX_SPEED = 430;
export const PLAYER_GROUND_ACCEL = 3600;
export const PLAYER_GROUND_DECEL = 3400;
export const PLAYER_AIR_ACCEL = 2500;
export const PLAYER_AIR_DECEL = 1100;
export const GRAVITY = 2150;
export const FALL_GRAVITY_MULT = 1.24;
export const MAX_FALL_SPEED = 980;
export const JUMP_VELOCITY = -760;
export const DOUBLE_JUMP_VELOCITY = -690;
export const VARIABLE_JUMP_CUT = 0.46;

// Buffers & responsiveness (requested: 120ms input buffer, coyote time)
export const INPUT_BUFFER_SEC = 0.12;
export const COYOTE_TIME_SEC = 0.105;

// Combat feel: hitstop (60-120ms), combo, parry, dash, final
export const HITSTOP_LIGHT = 0.062; // 62ms
export const HITSTOP_HEAVY = 0.088; // 88ms
export const HITSTOP_PARRY = 0.115; // 115ms
export const HITSTOP_FINAL = 0.12; // 120ms

export const COMBO_DAMAGES = [0, 18, 22, 34] as const;
export const COMBO_DURATIONS = [0, 0.24, 0.26, 0.34] as const;
export const COMBO_WINDOW_SEC = 0.42;

export const PARRY_WINDOW_SEC = 0.24;
export const PARRY_WINDOW_EASY_SEC = 0.34;
export const PARRY_COOLDOWN_SEC = 0.36;
export const PARRY_REFLECT_DAMAGE = 58;
export const PARRY_SPECIAL_GAIN = 24;
export const HIT_SPECIAL_GAIN = 6;

export const DASH_SPEED = 860;
export const DASH_DURATION = 0.16;
export const DASH_COOLDOWN = 0.46;

export const SPECIAL_DAMAGE = 125;
export const SPECIAL_DURATION = 0.85;

// Player vitality
export const PLAYER_MAX_HP_NORMAL = 6;
export const PLAYER_MAX_HP_EASY = 9;
export const PLAYER_INVULN_SEC = 1.05;

// Boss HP tuned for a tight, thrilling ~3.5-4 minute complete fight across 3 acts
export const BOSS_ACT_HP: Record<1 | 2 | 3, number> = {
  1: 420,
  2: 520,
  3: 560,
};

export const BOSS_ACT_THREADS: Record<1 | 2 | 3, number> = {
  1: 3,
  2: 4,
  3: 4,
};

export const ACT_TITLES: Record<1 | 2 | 3, string> = {
  1: 'Acto I · El ensayo',
  2: 'Acto II · La función',
  3: 'Acto III · Sin hilos',
};

// Act 3 musical synchronization
export const ACT3_BPM = 128;
export const ACT3_BEAT_SEC = 60 / ACT3_BPM; // ~0.46875s

// Stop-motion framerate for La Marionetista (contrast against Iris's smooth 60fps anime motion)
export const BOSS_STOP_MOTION_FPS = 8.5;

// Concise, poetic Castilian Spanish story lines (5 lines total, zero text walls)
export const STORY_LINES = {
  intro: '«Aquí cuelgan todas las palabras que nunca osaste pronunciar.»',
  act2: '«Qué aburrido el ensayo… ¡Que entre el público!»',
  act3: '«¿Cortar mis hilos? ¡Entonces caeremos sin escenario!»',
  climax: '«¡Un último hilo…!»',
  epilogue: '«Al fin… el telón se abre al amanecer.»',
} as const;

export const DEFAULT_SETTINGS: GameSettings = {
  volume: 0.72,
  muted: false,
  easyMode: false,
  reduceFlashes: false,
};

export const SETTINGS_STORAGE_KEY = 'medianoche_teatro_settings_v1';
export const BEST_RANK_STORAGE_KEY = 'medianoche_teatro_best_rank_v1';
