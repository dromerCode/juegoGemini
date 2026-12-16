import { TheatreAudioEngine, type MusicMood } from './audio';
import {
  ACT_TITLES,
  BEST_RANK_STORAGE_KEY,
  BOSS_ACT_HP,
  BOSS_ACT_THREADS,
  BOSS_STOP_MOTION_FPS,
  COMBO_DURATIONS,
  COMBO_WINDOW_SEC,
  DASH_COOLDOWN,
  DASH_DURATION,
  DASH_SPEED,
  DEFAULT_SETTINGS,
  FALL_GRAVITY_MULT,
  FIXED_DT,
  GRAVITY,
  GROUND_Y,
  HIT_SPECIAL_GAIN,
  HITSTOP_FINAL,
  HITSTOP_HEAVY,
  HITSTOP_LIGHT,
  HITSTOP_PARRY,
  MAX_FALL_SPEED,
  MAX_RAW_DT,
  PARRY_COOLDOWN_SEC,
  PLAYER_AIR_ACCEL,
  PLAYER_AIR_DECEL,
  PLAYER_GROUND_ACCEL,
  PLAYER_GROUND_DECEL,
  PLAYER_H,
  PLAYER_INVULN_SEC,
  PLAYER_MAX_SPEED,
  PLAYER_W,
  SETTINGS_STORAGE_KEY,
  SPECIAL_DAMAGE,
  SPECIAL_DURATION,
  STAGE_H,
  STAGE_W,
  STORY_LINES,
} from './constants';
import { EffectsPool } from './particles';
import { renderHazards, renderIris, renderMarionetista, type IrisRig } from './renderer/characters';
import { renderPlatforms, renderTheatreBackground, renderTheatreCurtains } from './renderer/stage';
import {
  applyVariableJumpCut,
  calculateRank,
  circleIntersectsRect,
  clamp,
  computeParryOutcome,
  computePlayerDamageToBoss,
  consumeBuffer,
  createEmptyBuffers,
  damp,
  EchoRecorder,
  getBeatState,
  getParryWindow,
  getPlayerMaxHp,
  pickHigherRank,
  rectsOverlap,
  resolveBossDefeatPhase,
  resolveJumpAttempt,
  tickBuffers,
  triggerBuffer,
  updateCoyoteTimer,
} from './rules';
import type {
  BattlePhase,
  BossState,
  GameSettings,
  Hazard,
  HudSnapshot,
  InputSnapshot,
  Platform,
  PlayerState,
  RankGrade,
  Rect,
  RunStats,
  ShellState,
} from './types';
import { VerletChain } from './verlet';

export type TouchAction = 'left' | 'right' | 'jump' | 'attack' | 'parry' | 'dash' | 'special';

export class TheatreGameEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly audio = new TheatreAudioEngine();
  private readonly effects = new EffectsPool();
  private readonly echoRecorder = new EchoRecorder(180);
  private readonly onHudChange: (snapshot: HudSnapshot) => void;

  private rafId: number | null = null;
  private lastFrameMs = 0;
  private accumulator = 0;
  private realTime = 0;
  private hudThrottleTimer = 0;
  private hazardCounter = 0;
  private resizeObserver: ResizeObserver | null = null;
  private destroyed = false;

  // Game State Machine
  private shellState: ShellState = 'title';
  private phase: BattlePhase = 'title';
  private actNumber: 1 | 2 | 3 = 1;
  private phaseTimer = 0;
  private curtainOpen = 0.88; // Elegantly parted on title screen to reveal Iris and La Marionetista
  private fallScroll = 0;
  private act3FallbackTime = 0;
  private lastAct3BeatIndex = -1;
  private beatPulse = 0;
  private crowdExcitement = 0;
  private bossNameVisible = false;
  private dialogueText: string | null = null;
  private dialogueSpeaker: 'Iris' | 'La Marionetista' | null = null;
  private dialogueTimer = 0;

  // Player, Boss, World
  private player: PlayerState;
  private rig: IrisRig;
  private boss: BossState;
  private platforms: Platform[] = [];
  private hazards: Hazard[] = [];

  // Stats & Settings
  private settings: GameSettings;
  private bestRank: RankGrade | null = null;
  private runStats: RunStats;
  private comboCount = 0;
  private comboDecayTimer = 0;
  private defeatDelayTimer = 0;
  private climaxResolved = false;

  // Unified Input State
  private keysDown = new Set<string>();
  private touchHeld = new Set<TouchAction>();
  private input: InputSnapshot = {
    left: false,
    right: false,
    up: false,
    down: false,
    jumpHeld: false,
    buffers: createEmptyBuffers(),
  };

  constructor(canvas: HTMLCanvasElement, onHudChange: (snapshot: HudSnapshot) => void) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('No se pudo inicializar el contexto Canvas 2D.');
    }
    this.ctx = context;
    this.onHudChange = onHudChange;

    this.settings = this.loadSettings();
    this.bestRank = this.loadBestRank();
    this.audio.setVolume(this.settings.volume);
    this.audio.setMuted(this.settings.muted);

    this.player = this.createPlayer(330, GROUND_Y - PLAYER_H);
    this.rig = this.createIrisRig(this.player.x + PLAYER_W * 0.5, this.player.y + 14);
    this.boss = this.createBoss(1);
    this.boss.x = 920;
    this.boss.y = 335;
    this.boss.visible = true;
    this.platforms = this.buildActPlatforms(1);

    this.runStats = this.createInitialStats();

    this.bindEvents();
    this.resizeCanvas();
    this.syncBodyAttributes();
    this.emitHud();
    this.startLoop();
  }

  private loadSettings(): GameSettings {
    try {
      const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      const parsed = JSON.parse(raw) as Partial<GameSettings>;
      return {
        volume: typeof parsed.volume === 'number' ? clamp(parsed.volume, 0, 1) : DEFAULT_SETTINGS.volume,
        muted: Boolean(parsed.muted),
        easyMode: Boolean(parsed.easyMode),
        reduceFlashes: Boolean(parsed.reduceFlashes),
      };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  private saveSettings(): void {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // Ignore storage quota errors
    }
  }

  private loadBestRank(): RankGrade | null {
    try {
      const raw = localStorage.getItem(BEST_RANK_STORAGE_KEY);
      if (raw === 'S' || raw === 'A' || raw === 'B' || raw === 'C') return raw;
      return null;
    } catch {
      return null;
    }
  }

  private saveBestRank(rank: RankGrade): void {
    this.bestRank = pickHigherRank(this.bestRank, rank);
    try {
      localStorage.setItem(BEST_RANK_STORAGE_KEY, this.bestRank);
    } catch {
      // Ignore
    }
  }

  private createInitialStats(): RunStats {
    return {
      elapsedTime: 0,
      parries: 0,
      hitsTaken: 0,
      maxCombo: 0,
      threadsCut: 0,
      currentAct: 1,
      bossHpPercent: 100,
      rank: 'B',
      bestRank: this.bestRank,
    };
  }

  private createPlayer(x: number, y: number): PlayerState {
    const maxHp = getPlayerMaxHp(this.settings.easyMode);
    return {
      x,
      y,
      vx: 0,
      vy: 0,
      w: PLAYER_W,
      h: PLAYER_H,
      facing: 1,
      grounded: true,
      coyoteTimer: 0,
      jumpsRemaining: 1,
      hp: maxHp,
      maxHp,
      invulnTimer: 0,
      hurtTimer: 0,
      flashTimer: 0,
      attackTimer: 0,
      attackDuration: 0.24,
      attackActiveStart: 0.04,
      attackActiveEnd: 0.16,
      comboStep: 0,
      comboWindowTimer: 0,
      attackHitIds: new Set<string>(),
      parryTimer: 0,
      parryCooldown: 0,
      parrySuccessTimer: 0,
      dashTimer: 0,
      dashCooldown: 0,
      dashDir: 1,
      specialGauge: 0,
      specialTimer: 0,
      scaleX: 1,
      scaleY: 1,
      runCycle: 0,
      transformProgress: 1,
      afterimages: [],
    };
  }

  private createIrisRig(anchorX: number, anchorY: number): IrisRig {
    return {
      hairLeft: new VerletChain(6, 7.5, anchorX, anchorY, { gravityY: 460, drag: 0.91 }),
      hairRight: new VerletChain(6, 7.5, anchorX, anchorY, { gravityY: 440, drag: 0.91 }),
      ribbonTop: new VerletChain(9, 9.5, anchorX, anchorY + 14, { gravityY: 180, drag: 0.93 }),
      ribbonBottom: new VerletChain(9, 9.5, anchorX, anchorY + 20, { gravityY: 220, drag: 0.93 }),
      skirtBack: new VerletChain(4, 7, anchorX, anchorY + 34, { gravityY: 620, drag: 0.88 }),
    };
  }

  private createBoss(act: 1 | 2 | 3): BossState {
    const maxHp = BOSS_ACT_HP[act];
    return {
      x: 920,
      y: act === 3 ? 250 : 300,
      homeX: 920,
      homeY: act === 3 ? 250 : 300,
      vx: 0,
      vy: 0,
      w: 112,
      h: 176,
      hp: maxHp,
      maxHp,
      ghostHp: maxHp,
      threads: BOSS_ACT_THREADS[act],
      maxThreads: BOSS_ACT_THREADS[act],
      staggerTimer: 0,
      hitFlashTimer: 0,
      stopMotionClock: 0,
      stopMotionPose: 0,
      tiltAngle: 0,
      attackTimer: 1.55, // Generous breathing room so player survives opening seconds without input
      attackIndex: 0,
      vulnerable: true,
      maskCrackLevel: act - 1,
      visible: true,
      expression: act === 3 ? 'furious' : act === 2 ? 'amused' : 'serene',
    };
  }

  private buildActPlatforms(act: 1 | 2 | 3): Platform[] {
    if (act === 1) {
      return [
        {
          id: 'main_stage',
          x: 0,
          y: GROUND_Y,
          w: STAGE_W,
          h: 120,
          vx: 0,
          vy: 0,
          oneWay: false,
          style: 'stage',
          tilt: 0,
          broken: false,
        },
      ];
    }
    if (act === 2) {
      // Stage shattered into 3 suspended wooden theatrical planks + wide center safety deck
      return [
        {
          id: 'plank_left',
          x: 110,
          y: 545,
          w: 270,
          h: 22,
          vx: 0,
          vy: 0,
          oneWay: true,
          style: 'plank',
          tilt: -0.02,
          broken: false,
        },
        {
          id: 'plank_mid',
          x: 455,
          y: 465,
          w: 360,
          h: 22,
          vx: 0,
          vy: 0,
          oneWay: true,
          style: 'plank',
          tilt: 0,
          broken: false,
        },
        {
          id: 'plank_right',
          x: 890,
          y: 545,
          w: 275,
          h: 22,
          vx: 0,
          vy: 0,
          oneWay: true,
          style: 'plank',
          tilt: 0.02,
          broken: false,
        },
        {
          id: 'plank_low_center',
          x: 470,
          y: 600,
          w: 340,
          h: 20,
          vx: 0,
          vy: 0,
          oneWay: true,
          style: 'plank',
          tilt: 0.01,
          broken: false,
        },
      ];
    }

    // Act 3: Falling theatrical cardboard set pieces gliding across the freefall abyss
    return [
      {
        id: 'fall_left',
        x: 160,
        y: 520,
        w: 250,
        h: 22,
        vx: 0,
        vy: 0,
        oneWay: true,
        style: 'moon',
        tilt: -0.03,
        broken: false,
      },
      {
        id: 'fall_center',
        x: 500,
        y: 440,
        w: 290,
        h: 22,
        vx: 0,
        vy: 0,
        oneWay: true,
        style: 'chandelier',
        tilt: 0,
        broken: false,
      },
      {
        id: 'fall_right',
        x: 870,
        y: 530,
        w: 250,
        h: 22,
        vx: 0,
        vy: 0,
        oneWay: true,
        style: 'box',
        tilt: 0.03,
        broken: false,
      },
    ];
  }

  // --- Public API for React Shell ---

  startGame(skipIntro = false, fromUserGesture = true): void {
    if (fromUserGesture) {
      this.audio.unlock();
    }
    this.clearHeldInputs();
    this.effects.reset();
    this.echoRecorder.reset();
    this.hazards = [];
    this.comboCount = 0;
    this.comboDecayTimer = 0;
    this.defeatDelayTimer = 0;
    this.climaxResolved = false;

    this.shellState = 'playing';
    this.actNumber = 1;
    this.runStats = this.createInitialStats();
    this.platforms = this.buildActPlatforms(1);
    this.player = this.createPlayer(250, GROUND_Y - PLAYER_H);
    this.boss = this.createBoss(1);
    this.rig.hairLeft.snapTo(this.player.x + 18, this.player.y + 12, 1);
    this.rig.hairRight.snapTo(this.player.x + 18, this.player.y + 12, 1);
    this.rig.ribbonTop.snapTo(this.player.x + 18, this.player.y + 24, 1);
    this.rig.ribbonBottom.snapTo(this.player.x + 18, this.player.y + 30, 1);

    if (skipIntro) {
      this.curtainOpen = 1;
      this.player.transformProgress = 1;
      this.phase = 'act1';
      this.phaseTimer = 0;
      this.bossNameVisible = false;
      this.dialogueText = null;
      this.audio.setMood('act1');
    } else {
      this.curtainOpen = 0.1;
      this.player.x = 120;
      this.player.transformProgress = 0;
      this.boss.y = -110;
      this.boss.visible = true;
      this.phase = 'intro';
      this.phaseTimer = 0;
      this.bossNameVisible = false;
      this.dialogueText = null;
      this.audio.setMood('intro');
      this.audio.playCurtainOpen();
    }

    this.audio.setPaused(false);
    this.syncBodyAttributes();
    this.emitHud();
  }

  skipIntro(): void {
    if (this.phase !== 'intro') return;
    this.curtainOpen = 1;
    this.player.x = Math.max(this.player.x, 260);
    this.player.transformProgress = 1;
    this.boss.x = 920;
    this.boss.y = 300;
    this.bossNameVisible = false;
    this.dialogueText = null;
    this.phase = 'act1';
    this.phaseTimer = 0;
    this.audio.setMood('act1');
    this.syncBodyAttributes();
    this.emitHud();
  }

  /**
   * Instant retry of the CURRENT act upon defeat or from pause menu.
   */
  retryCurrentAct(): void {
    this.audio.unlock();
    this.clearHeldInputs();
    this.effects.reset();
    this.echoRecorder.reset();
    this.hazards = [];
    this.comboCount = 0;
    this.comboDecayTimer = 0;
    this.defeatDelayTimer = 0;
    this.climaxResolved = false;

    const act = this.actNumber;
    this.shellState = 'playing';
    this.platforms = this.buildActPlatforms(act);
    const spawnX = act === 1 ? 260 : 590;
    const spawnY = act === 1 ? GROUND_Y - PLAYER_H : act === 2 ? 465 - PLAYER_H : 440 - PLAYER_H;
    this.player = this.createPlayer(spawnX, spawnY);
    this.player.specialGauge = act === 1 ? 0 : 35;
    this.boss = this.createBoss(act);
    this.curtainOpen = 1;
    this.bossNameVisible = false;
    this.dialogueText = null;
    this.phase = act === 1 ? 'act1' : act === 2 ? 'act2' : 'act3';
    this.phaseTimer = 0;
    this.act3FallbackTime = 0;
    this.lastAct3BeatIndex = -1;

    this.rig.hairLeft.snapTo(spawnX + 18, spawnY + 12, 1);
    this.rig.hairRight.snapTo(spawnX + 18, spawnY + 12, 1);
    this.rig.ribbonTop.snapTo(spawnX + 18, spawnY + 24, 1);
    this.rig.ribbonBottom.snapTo(spawnX + 18, spawnY + 30, 1);

    this.audio.setPaused(false);
    this.audio.setMood(act === 1 ? 'act1' : act === 2 ? 'act2' : 'act3');
    this.syncBodyAttributes();
    this.emitHud();
  }

  returnToTitle(): void {
    this.clearHeldInputs();
    this.effects.reset();
    this.hazards = [];
    this.shellState = 'title';
    this.phase = 'title';
    this.actNumber = 1;
    this.curtainOpen = 0.88;
    this.bossNameVisible = false;
    this.dialogueText = null;
    this.platforms = this.buildActPlatforms(1);
    this.player = this.createPlayer(330, GROUND_Y - PLAYER_H);
    this.boss = this.createBoss(1);
    this.boss.x = 920;
    this.boss.y = 335;
    this.audio.setPaused(false);
    this.audio.setMood('title');
    this.syncBodyAttributes();
    this.emitHud();
  }

  togglePause(): void {
    if (this.shellState === 'playing') {
      this.shellState = 'paused';
      this.clearHeldInputs();
      this.audio.setPaused(true);
      this.syncBodyAttributes();
      this.emitHud();
    } else if (this.shellState === 'paused') {
      this.resumeGame();
    }
  }

  resumeGame(): void {
    if (this.shellState !== 'paused') return;
    this.clearHeldInputs();
    this.shellState = 'playing';
    this.audio.setPaused(false);
    this.syncBodyAttributes();
    this.emitHud();
  }

  updateSettings(partial: Partial<GameSettings>): void {
    const prevEasy = this.settings.easyMode;
    this.settings = { ...this.settings, ...partial };
    this.audio.setVolume(this.settings.volume);
    this.audio.setMuted(this.settings.muted);
    this.saveSettings();

    // Immediately adjust max HP if Easy Mode toggled mid-run
    if (prevEasy !== this.settings.easyMode) {
      const nextMax = getPlayerMaxHp(this.settings.easyMode);
      const diff = nextMax - this.player.maxHp;
      this.player.maxHp = nextMax;
      this.player.hp = clamp(this.player.hp + Math.max(0, diff), 1, nextMax);
    }

    this.emitHud();
  }

  toggleMute(): void {
    this.audio.unlock();
    this.updateSettings({ muted: !this.settings.muted });
  }

  setTouchAction(action: TouchAction, pressed: boolean): void {
    this.audio.unlock();
    if (pressed) {
      this.touchHeld.add(action);
      if (action === 'jump') triggerBuffer(this.input.buffers, 'jump');
      if (action === 'attack') triggerBuffer(this.input.buffers, 'attack');
      if (action === 'parry') triggerBuffer(this.input.buffers, 'parry');
      if (action === 'dash') triggerBuffer(this.input.buffers, 'dash');
      if (action === 'special') triggerBuffer(this.input.buffers, 'special');
    } else {
      this.touchHeld.delete(action);
    }
  }

  destroy(): void {
    this.destroyed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.unbindEvents();
    this.resizeObserver?.disconnect();
    this.audio.destroy();
  }

  // --- Event Binding & Input Hygiene ---

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    if (e.repeat) return;
    this.audio.unlock();

    // Global utility shortcuts
    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (this.shellState === 'title') {
      if (code === 'Enter' || code === 'Space') {
        this.startGame(false);
      }
      return;
    }

    if (this.phase === 'intro' && (code === 'Space' || code === 'Escape' || code === 'Enter')) {
      this.skipIntro();
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.shellState === 'playing' || this.shellState === 'paused') {
        this.togglePause();
      }
      return;
    }

    if (code === 'KeyR' && (this.shellState === 'playing' || this.shellState === 'paused')) {
      this.retryCurrentAct();
      return;
    }

    if (this.shellState !== 'playing') return;

    this.keysDown.add(code);

    if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp') {
      triggerBuffer(this.input.buffers, 'jump');
    } else if (code === 'KeyJ') {
      triggerBuffer(this.input.buffers, 'attack');
    } else if (code === 'KeyK') {
      triggerBuffer(this.input.buffers, 'parry');
    } else if (code === 'ShiftLeft' || code === 'ShiftRight') {
      triggerBuffer(this.input.buffers, 'dash');
    } else if (code === 'KeyL') {
      triggerBuffer(this.input.buffers, 'special');
    }
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keysDown.delete(e.code);
  };

  private readonly onMouseDown = (e: MouseEvent): void => {
    if (this.shellState !== 'playing') return;
    // Ignore clicks on overlay buttons
    if ((e.target as HTMLElement)?.closest('button, input, [data-ui-control="true"]')) return;
    this.audio.unlock();
    if (this.phase === 'intro') {
      this.skipIntro();
      return;
    }
    if (e.button === 0) {
      triggerBuffer(this.input.buffers, 'attack');
    } else if (e.button === 2) {
      e.preventDefault();
      triggerBuffer(this.input.buffers, 'parry');
    }
  };

  private readonly onContextMenu = (e: MouseEvent): void => {
    if (this.shellState === 'playing') {
      e.preventDefault();
    }
  };

  private readonly onWindowBlur = (): void => {
    this.clearHeldInputs();
  };

  private readonly onVisibilityChange = (): void => {
    if (document.hidden) {
      this.clearHeldInputs();
    }
  };

  private clearHeldInputs(): void {
    this.keysDown.clear();
    this.touchHeld.clear();
    this.input.left = false;
    this.input.right = false;
    this.input.up = false;
    this.input.down = false;
    this.input.jumpHeld = false;
    this.input.buffers = createEmptyBuffers();
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.canvas.addEventListener('mousedown', this.onMouseDown);
    this.canvas.addEventListener('contextmenu', this.onContextMenu);

    if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
      this.resizeObserver = new ResizeObserver(() => this.resizeCanvas());
      this.resizeObserver.observe(this.canvas.parentElement);
    }
    window.addEventListener('resize', this.resizeCanvas);
  }

  private unbindEvents(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.canvas.removeEventListener('mousedown', this.onMouseDown);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('resize', this.resizeCanvas);
  }

  private readonly resizeCanvas = (): void => {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const aspect = Math.max(0.4, rect.width / Math.max(1, rect.height));
    // Keep internal canvas crisp and bounded around our 1280x720 logical stage for silky 60 FPS everywhere
    const targetW = Math.min(Math.max(360, Math.floor(rect.width)), 1280);
    const targetH = Math.min(Math.max(240, Math.floor(targetW / aspect)), 900);
    this.canvas.width = targetW;
    this.canvas.height = targetH;
  };

  private syncBodyAttributes(): void {
    document.body.dataset.state = this.shellState;
    document.body.dataset.phase = this.phase;
    document.body.dataset.act = String(this.actNumber);
  }

  private lastHudKey = '';

  private emitHud(force = false): void {
    const bossHpRounded = Math.max(0, Math.round(this.boss.hp));
    const bossGhostRounded = Math.max(0, Math.round(this.boss.ghostHp));
    const specialRounded = Math.round(this.player.specialGauge);
    const bossHpPercent = Math.max(0, Math.round((this.boss.hp / Math.max(1, this.boss.maxHp)) * 100));
    const climaxPromptVisible = this.phase === 'climax' && !this.climaxResolved;
    const introSkippable = this.phase === 'intro';

    const key = `${this.shellState}|${this.phase}|${this.actNumber}|${this.player.hp}/${this.player.maxHp}|${specialRounded}|${this.comboCount}|${bossHpRounded}|${bossGhostRounded}|${this.boss.threads}|${this.bossNameVisible}|${this.dialogueText ?? ''}|${climaxPromptVisible}|${introSkippable}|${this.settings.volume.toFixed(2)}|${this.settings.muted}|${this.settings.easyMode}|${this.settings.reduceFlashes}|${this.bestRank ?? ''}`;

    if (!force && key === this.lastHudKey) {
      return;
    }
    this.lastHudKey = key;

    this.runStats.currentAct = this.actNumber;
    this.runStats.bossHpPercent = bossHpPercent;
    this.runStats.bestRank = this.bestRank;

    this.onHudChange({
      shellState: this.shellState,
      phase: this.phase,
      actNumber: this.actNumber,
      actTitle: ACT_TITLES[this.actNumber],
      playerHp: this.player.hp,
      playerMaxHp: this.player.maxHp,
      specialGauge: specialRounded,
      comboCount: this.comboCount,
      bossHp: bossHpRounded,
      bossMaxHp: this.boss.maxHp,
      bossGhostHp: bossGhostRounded,
      bossThreads: this.boss.threads,
      bossMaxThreads: this.boss.maxThreads,
      bossNameVisible: this.bossNameVisible,
      dialogueText: this.dialogueText,
      dialogueSpeaker: this.dialogueSpeaker,
      climaxPromptVisible,
      introSkippable,
      runStats: { ...this.runStats },
      settings: { ...this.settings },
    });
  }

  // --- Main Fixed-Timestep Loop (60 FPS) ---

  private startLoop(): void {
    this.lastFrameMs = performance.now();
    const tick = (nowMs: number) => {
      if (this.destroyed) return;
      const frameStart = performance.now();
      const rawDt = Math.min(MAX_RAW_DT, Math.max(0, (nowMs - this.lastFrameMs) / 1000));
      this.lastFrameMs = nowMs;

      if (this.shellState !== 'paused') {
        this.realTime += rawDt;
        this.effects.updateRealTime(rawDt);

        if (this.effects.hitstopTimer <= 0) {
          this.accumulator += rawDt * this.effects.timeScale;
          let steps = 0;
          while (this.accumulator >= FIXED_DT && steps < 4) {
            this.fixedUpdate(FIXED_DT);
            this.accumulator -= FIXED_DT;
            steps++;
          }
        }

        // Throttled HUD emission (~15Hz max, diffed by discrete key)
        this.hudThrottleTimer += rawDt;
        if (this.hudThrottleTimer >= 0.066) {
          this.hudThrottleTimer = 0;
          this.emitHud();
        }
      }

      this.render();

      // If running on a slow CPU software rasterizer (>14ms per frame), yield a brief macrotask
      // so compositor paints and user input events stay responsive; hardware GPUs stay locked at 60 FPS.
      const frameCost = performance.now() - frameStart;
      if (frameCost > 14) {
        window.setTimeout(() => {
          if (!this.destroyed) {
            this.rafId = requestAnimationFrame(tick);
          }
        }, 16);
      } else {
        this.rafId = requestAnimationFrame(tick);
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private pollContinuousInputs(): void {
    this.input.left =
      this.keysDown.has('KeyA') ||
      this.keysDown.has('ArrowLeft') ||
      this.touchHeld.has('left');
    this.input.right =
      this.keysDown.has('KeyD') ||
      this.keysDown.has('ArrowRight') ||
      this.touchHeld.has('right');
    this.input.jumpHeld =
      this.keysDown.has('Space') ||
      this.keysDown.has('KeyW') ||
      this.keysDown.has('ArrowUp') ||
      this.touchHeld.has('jump');
  }

  private fixedUpdate(dt: number): void {
    this.pollContinuousInputs();
    this.effects.updateParticles(dt);

    // Boss delayed ghost HP bar smoothly trails actual HP
    this.boss.ghostHp = damp(this.boss.ghostHp, this.boss.hp, 4.2, dt);

    // Boss stop-motion clock (~8.5 FPS stepped pose index!)
    this.boss.stopMotionClock += dt;
    const nextPose = Math.floor(this.boss.stopMotionClock * BOSS_STOP_MOTION_FPS);
    if (nextPose !== this.boss.stopMotionPose) {
      this.boss.stopMotionPose = nextPose;
    }

    if (this.dialogueTimer > 0) {
      this.dialogueTimer -= dt;
      if (this.dialogueTimer <= 0 && this.phase !== 'climax') {
        this.dialogueText = null;
        this.dialogueSpeaker = null;
      }
    }

    if (this.comboDecayTimer > 0) {
      this.comboDecayTimer -= dt;
      if (this.comboDecayTimer <= 0) {
        this.comboCount = 0;
      }
    }

    if (this.phase === 'title') {
      this.updateTitleScene(dt);
      return;
    }

    if (this.phase === 'intro') {
      this.updateIntroCinematic(dt);
      return;
    }

    if (this.phase === 'act2_transition' || this.phase === 'act3_transition') {
      this.updateActTransition(dt);
      return;
    }

    if (this.phase === 'victory') {
      this.updateVictoryScene(dt);
      return;
    }

    if (this.phase === 'defeat') {
      this.updateDefeatBeat(dt);
      return;
    }

    // Active gameplay phases: act1, act2, act3, climax
    if (this.phase !== 'climax') {
      this.runStats.elapsedTime += dt;
    }

    if (this.phase === 'act3') {
      this.act3FallbackTime += dt;
      this.fallScroll += 310 * dt;
      const songTime = this.audio.getAct3SongTime(this.act3FallbackTime);
      const beat = getBeatState(songTime);
      this.beatPulse = beat.pulse;
      if (beat.beatIndex !== this.lastAct3BeatIndex) {
        this.lastAct3BeatIndex = beat.beatIndex;
        this.onAct3MusicalBeat(beat.beatIndex, beat.beatInBar);
      }
    } else {
      this.beatPulse = damp(this.beatPulse, 0, 8, dt);
    }

    this.updatePlatforms(dt);
    this.updatePlayer(dt);
    this.updateIrisVerlet(dt);
    this.updateBoss(dt);
    this.updateHazards(dt);
    this.checkCombatCollisions();
  }

  private updateTitleScene(dt: number): void {
    this.curtainOpen = damp(this.curtainOpen, 0.88, 2.5, dt);
    this.player.x = 330;
    this.player.y = GROUND_Y - PLAYER_H;
    this.player.facing = 1;
    this.player.transformProgress = 1;
    this.boss.x = 920 + Math.sin(this.realTime * 0.7) * 18;
    this.boss.y = 335 + Math.sin(this.realTime * 1.1) * 14;
    this.updateIrisVerlet(dt, 45);
  }

  private updateIntroCinematic(dt: number): void {
    this.phaseTimer += dt;
    const t = this.phaseTimer;

    // 0.0 - 1.4s: Velvet curtains part dramatically & Iris walks onto center-left stage
    if (t < 1.4) {
      this.curtainOpen = clamp(t / 1.3, 0.1, 1);
      this.player.x = damp(this.player.x, 275, 3.2, dt);
      this.player.vx = 140;
      this.player.runCycle += dt * 11;
    } else {
      this.curtainOpen = 1;
      this.player.vx = 0;
    }

    // 1.4 - 2.3s: Iris Magical Girl Ribbon Transformation!
    if (t >= 1.35 && t < 2.3) {
      if (this.player.transformProgress < 0.1) {
        this.audio.playTransformChime();
        this.effects.spawnBurst(this.player.x + 18, this.player.y + 32, 26, '#84efff', 110, 340, 'star', 7);
        this.effects.spawnRing(this.player.x + 18, this.player.y + 32, '#ffe794', 14, 150, 0.45);
        this.effects.triggerFlash('#c8f4ff', 0.45, this.settings.reduceFlashes);
      }
      this.player.transformProgress = clamp((t - 1.35) / 0.55, 0, 1);
    }

    // 2.0 - 4.5s: La Marionetista descends on taut golden strings + Boss Nameplate + Poetic Line 1
    if (t >= 1.9) {
      this.boss.y = damp(this.boss.y, 300, 3.4, dt);
      this.boss.x = 920;
    }
    if (t >= 2.3 && t < 4.5) {
      this.bossNameVisible = true;
      if (!this.dialogueText) {
        this.showDialogue('La Marionetista', STORY_LINES.intro, 2.9);
      }
    }

    this.updateIrisVerlet(dt, 90);

    // 4.8s: Seamless start into Act 1!
    if (t >= 4.85) {
      this.bossNameVisible = false;
      this.phase = 'act1';
      this.phaseTimer = 0;
      this.audio.setMood('act1');
      this.syncBodyAttributes();
      this.emitHud();
    }
  }

  private updateActTransition(dt: number): void {
    this.phaseTimer += dt;
    this.hazards = [];
    this.effects.timeScale = 1;
    this.updateIrisVerlet(dt, this.phase === 'act3_transition' ? -180 : 60);

    if (this.phase === 'act2_transition') {
      this.crowdExcitement = clamp(this.phaseTimer / 1.8, 0, 1);
      // Float Iris gently onto the center plank
      this.player.x = damp(this.player.x, 595, 4, dt);
      this.player.y = damp(this.player.y, 465 - PLAYER_H, 4, dt);
      this.player.vx = 0;
      this.player.vy = 0;
      this.boss.x = damp(this.boss.x, 930, 3, dt);
      this.boss.y = damp(this.boss.y, 240, 3, dt);

      if (this.phaseTimer >= 2.2) {
        this.actNumber = 2;
        this.platforms = this.buildActPlatforms(2);
        this.boss = this.createBoss(2);
        this.boss.y = 250;
        this.echoRecorder.reset();
        // Heal Iris slightly between acts (+2 HP) for fair 4-min pacing
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 2);
        this.phase = 'act2';
        this.phaseTimer = 0;
        this.audio.setMood('act2');
        this.syncBodyAttributes();
        this.emitHud();
      }
    } else if (this.phase === 'act3_transition') {
      this.fallScroll += 420 * dt;
      this.player.x = damp(this.player.x, 610, 4, dt);
      this.player.y = damp(this.player.y, 440 - PLAYER_H, 4, dt);
      this.player.vx = 0;
      this.player.vy = 0;
      this.boss.x = damp(this.boss.x, 920, 3, dt);
      this.boss.y = damp(this.boss.y, 235, 3, dt);

      if (this.phaseTimer >= 2.3) {
        this.actNumber = 3;
        this.platforms = this.buildActPlatforms(3);
        this.boss = this.createBoss(3);
        this.boss.y = 240;
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 2);
        this.act3FallbackTime = 0;
        this.lastAct3BeatIndex = -1;
        this.phase = 'act3';
        this.phaseTimer = 0;
        this.audio.setMood('act3');
        this.syncBodyAttributes();
        this.emitHud();
      }
    }
  }

  private updateVictoryScene(dt: number): void {
    this.phaseTimer += dt;
    this.effects.timeScale = 1;
    this.player.x = damp(this.player.x, 420, 2.4, dt);
    this.player.y = damp(this.player.y, GROUND_Y - PLAYER_H, 3.2, dt);
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.facing = 1;
    this.boss.visible = false;
    this.updateIrisVerlet(dt, 90);

    // Gentle celebratory dawn paper butterflies drifting upward
    if (Math.random() < 0.25) {
      this.effects.spawnParticle({
        x: Math.random() * STAGE_W,
        y: STAGE_H - 20,
        vx: (Math.random() - 0.5) * 40,
        vy: -55 - Math.random() * 55,
        size: 6,
        endSize: 4,
        life: 3.2,
        color: Math.random() > 0.5 ? '#ffe49e' : '#f7ede0',
        shape: 'petal',
        drag: 0.99,
      });
    }
  }

  private updateDefeatBeat(dt: number): void {
    this.defeatDelayTimer -= dt;
    this.updateIrisVerlet(dt, 10);
    if (this.defeatDelayTimer <= 0 && this.shellState !== 'gameover') {
      this.shellState = 'gameover';
      this.audio.setMood('defeat');
      this.syncBodyAttributes();
      this.emitHud();
    }
  }

  private updatePlatforms(dt: number): void {
    if (this.actNumber === 2) {
      // Gentle theatrical sway on suspended stage planks
      for (let i = 0; i < this.platforms.length; i++) {
        const p = this.platforms[i];
        p.y += Math.sin(this.realTime * 1.9 + i * 1.7) * 14 * dt;
      }
    } else if (this.actNumber === 3 && this.phase === 'act3') {
      // Falling set pieces bob smoothly across the air stream so Iris always has reliable footing
      const anchors = [
        { baseX: 170, baseY: 515, ampX: 48, ampY: 36, freq: 1.1 },
        { baseX: 500, baseY: 435, ampX: 60, ampY: 32, freq: 0.95 },
        { baseX: 860, baseY: 520, ampX: 48, ampY: 38, freq: 1.25 },
      ];
      for (let i = 0; i < this.platforms.length && i < anchors.length; i++) {
        const a = anchors[i];
        const p = this.platforms[i];
        p.x = a.baseX + Math.sin(this.realTime * a.freq + i * 2.1) * a.ampX;
        p.y = a.baseY + Math.cos(this.realTime * (a.freq * 1.2) + i) * a.ampY;
      }
    }
  }

  // --- Iris Movement, Combo, Dash, Parry & Final Attack ---

  private updatePlayer(dt: number): void {
    const p = this.player;

    tickBuffers(this.input.buffers, dt);

    // Timers
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.hurtTimer > 0) p.hurtTimer = Math.max(0, p.hurtTimer - dt);
    if (p.flashTimer > 0) p.flashTimer = Math.max(0, p.flashTimer - dt);
    if (p.parryTimer > 0) p.parryTimer = Math.max(0, p.parryTimer - dt);
    if (p.parryCooldown > 0) p.parryCooldown = Math.max(0, p.parryCooldown - dt);
    if (p.parrySuccessTimer > 0) p.parrySuccessTimer = Math.max(0, p.parrySuccessTimer - dt);
    if (p.dashTimer > 0) p.dashTimer = Math.max(0, p.dashTimer - dt);
    if (p.dashCooldown > 0) p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    if (p.attackTimer > 0) p.attackTimer = Math.max(0, p.attackTimer - dt);
    if (p.comboWindowTimer > 0) {
      p.comboWindowTimer = Math.max(0, p.comboWindowTimer - dt);
      if (p.comboWindowTimer <= 0) p.comboStep = 0;
    }
    if (p.specialTimer > 0) p.specialTimer = Math.max(0, p.specialTimer - dt);

    // Decay afterimages
    for (let i = p.afterimages.length - 1; i >= 0; i--) {
      p.afterimages[i].alpha -= dt * 5.2;
      if (p.afterimages[i].alpha <= 0) {
        p.afterimages.splice(i, 1);
      }
    }

    // Damped squash-and-stretch return to 1.0
    p.scaleX = damp(p.scaleX, 1, 15, dt);
    p.scaleY = damp(p.scaleY, 1, 15, dt);

    // During Climax slow-mo, Iris stands poised ready for the final parry!
    if (this.phase === 'climax') {
      p.vx = damp(p.vx, 0, 12, dt);
      p.vy = 0;
      p.facing = this.boss.x >= p.x ? 1 : -1;
      if (consumeBuffer(this.input.buffers, 'parry') && p.parryCooldown <= 0) {
        this.activateParry();
      }
      return;
    }

    // 1. Final Attack ("Lazo del Alba") [L]
    if (p.specialGauge >= 100 && p.specialTimer <= 0 && consumeBuffer(this.input.buffers, 'special')) {
      this.activateSpecialFinal();
    }

    // 2. Parry [K / Right Click] — highest priority defensive cancel!
    if (p.parryCooldown <= 0 && p.parryTimer <= 0 && consumeBuffer(this.input.buffers, 'parry')) {
      this.activateParry();
    }

    // 3. Dash [Shift] with invulnerability and luminous silk trail
    if (p.dashCooldown <= 0 && p.dashTimer <= 0 && consumeBuffer(this.input.buffers, 'dash')) {
      const moveDir = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
      p.dashDir = (moveDir !== 0 ? moveDir : p.facing) as 1 | -1;
      p.facing = p.dashDir;
      p.dashTimer = DASH_DURATION;
      p.dashCooldown = DASH_COOLDOWN;
      p.invulnTimer = Math.max(p.invulnTimer, DASH_DURATION + 0.06);
      p.vx = p.dashDir * DASH_SPEED;
      p.vy = 0;
      p.scaleX = 1.28;
      p.scaleY = 0.78;
      this.audio.playDash();
      this.effects.spawnBurst(p.x + p.w * 0.5, p.y + p.h * 0.5, 9, '#88efff', 80, 220, 'spark', 5);
    }

    // 4. 3-Hit Light-Ribbon Combo [J / Left Click]
    if (p.attackTimer <= 0 && p.dashTimer <= 0 && p.parryTimer <= 0 && consumeBuffer(this.input.buffers, 'attack')) {
      const nextStep = (p.comboWindowTimer > 0 ? ((p.comboStep % 3) + 1) : 1) as 1 | 2 | 3;
      p.comboStep = nextStep;
      p.attackDuration = COMBO_DURATIONS[nextStep];
      p.attackTimer = p.attackDuration;
      p.attackActiveStart = 0.04;
      p.attackActiveEnd = p.attackDuration * 0.72;
      p.comboWindowTimer = p.attackDuration + COMBO_WINDOW_SEC;
      p.attackHitIds.clear();

      // Snappy forward combat lunge
      const lungeDir = this.input.right ? 1 : this.input.left ? -1 : p.facing;
      p.facing = lungeDir as 1 | -1;
      p.vx += p.facing * (nextStep === 3 ? 230 : 120);
      p.scaleX = nextStep === 3 ? 1.24 : 1.14;
      p.scaleY = nextStep === 3 ? 0.84 : 0.92;
      this.audio.playSlash(nextStep);
    }

    // 5. Horizontal Movement Physics
    const moveAxis = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
    if (p.dashTimer > 0) {
      p.vx = p.dashDir * DASH_SPEED;
      p.vy = 0;
      p.afterimages.push({
        x: p.x,
        y: p.y,
        facing: p.facing,
        alpha: 0.85,
        color: '#80ecff',
        scaleX: p.scaleX,
        scaleY: p.scaleY,
      });
    } else {
      const targetVx = moveAxis * PLAYER_MAX_SPEED;
      const accel = p.grounded
        ? moveAxis !== 0
          ? PLAYER_GROUND_ACCEL
          : PLAYER_GROUND_DECEL
        : moveAxis !== 0
          ? PLAYER_AIR_ACCEL
          : PLAYER_AIR_DECEL;

      if (p.vx < targetVx) {
        p.vx = Math.min(targetVx, p.vx + accel * dt);
      } else if (p.vx > targetVx) {
        p.vx = Math.max(targetVx, p.vx - accel * dt);
      }

      if (moveAxis !== 0 && p.attackTimer <= 0) {
        p.facing = moveAxis > 0 ? 1 : -1;
      }

      // 6. Coyote Time + Buffered Jump + Double Jump + Variable Jump Cut
      p.coyoteTimer = updateCoyoteTimer(p.grounded, p.coyoteTimer, dt);
      const jumpOutcome = resolveJumpAttempt({
        grounded: p.grounded,
        coyoteTimer: p.coyoteTimer,
        jumpsRemaining: p.jumpsRemaining,
        jumpBuffered: this.input.buffers.jump > 0,
      });

      if (jumpOutcome.performed !== 'none' && jumpOutcome.newVy !== null) {
        consumeBuffer(this.input.buffers, 'jump');
        p.vy = jumpOutcome.newVy;
        p.grounded = false;
        p.coyoteTimer = 0;
        p.jumpsRemaining = jumpOutcome.jumpsRemaining;
        p.scaleX = 0.82;
        p.scaleY = 1.22;
        this.audio.playJump(jumpOutcome.performed === 'air');
        if (jumpOutcome.performed === 'air') {
          this.effects.spawnRing(p.x + p.w * 0.5, p.y + p.h, '#9ef0ff', 10, 56, 0.24);
          this.effects.spawnBurst(p.x + p.w * 0.5, p.y + p.h, 8, '#ffe696', 50, 140, 'star', 5);
        } else {
          this.effects.spawnBurst(p.x + p.w * 0.5, p.y + p.h, 5, '#e8d8c4', 40, 120, 'circle', 4);
        }
      }

      // Variable jump height cut on early release
      p.vy = applyVariableJumpCut(p.vy, this.input.jumpHeld);

      // Gravity (slightly floatier during Act 3 freefall so aerial fighting feels dreamy & agile)
      const actGravityScale = this.actNumber === 3 ? 0.84 : 1;
      const gMult = p.vy > 0 ? FALL_GRAVITY_MULT : 1;
      p.vy = Math.min(MAX_FALL_SPEED, p.vy + GRAVITY * gMult * actGravityScale * dt);
    }

    // Integrate Position & Resolve Platform Collisions
    const prevBottom = p.y + p.h;
    const wasGrounded = p.grounded;
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Stage side walls
    p.x = clamp(p.x, 32, STAGE_W - 32 - p.w);

    // Distance-synced run cycle (zero skating!)
    if (p.grounded) {
      p.runCycle += Math.abs(p.vx) * dt * 0.042;
    }

    p.grounded = false;
    for (const plat of this.platforms) {
      const horizOverlap = p.x + p.w > plat.x + 4 && p.x < plat.x + plat.w - 4;
      if (!horizOverlap) continue;
      if (p.vy >= 0 && prevBottom <= plat.y + 18 && p.y + p.h >= plat.y) {
        p.y = plat.y - p.h;
        p.vy = 0;
        p.grounded = true;
        p.jumpsRemaining = 1;
        if (!wasGrounded) {
          p.scaleX = 1.24;
          p.scaleY = 0.78;
          this.effects.spawnBurst(p.x + p.w * 0.5, plat.y, 4, '#ead9c4', 30, 95, 'circle', 3.5);
        }
        break;
      }
    }

    // Fair ribbon updraft safety cushion in Act 2 & Act 3 if Iris slips below the floating platforms
    if (p.y > STAGE_H - 36) {
      p.y = STAGE_H - 42;
      p.vy = -790;
      p.jumpsRemaining = 1;
      p.scaleX = 0.84;
      p.scaleY = 1.22;
      this.audio.playJump(true);
      this.effects.spawnRing(p.x + p.w * 0.5, STAGE_H - 18, '#7cf0ff', 14, 90, 0.32);
    }

    // Record player trajectory for Act 2 Echo Puppets!
    this.echoRecorder.record({
      x: p.x,
      y: p.y,
      facing: p.facing,
      attacking: p.attackTimer > 0,
      comboStep: p.comboStep,
      grounded: p.grounded,
    });
  }

  private activateParry(): void {
    const p = this.player;
    p.parryTimer = getParryWindow(this.settings.easyMode);
    p.parryCooldown = PARRY_COOLDOWN_SEC;
    p.attackTimer = 0;
    p.scaleX = 1.15;
    p.scaleY = 0.92;
    this.audio.playParryStance();
    this.effects.spawnRing(p.x + p.w * 0.5, p.y + p.h * 0.48, '#96f0ff', 16, 62, 0.18);
  }

  private activateSpecialFinal(): void {
    const p = this.player;
    p.specialGauge = 0;
    p.specialTimer = SPECIAL_DURATION;
    p.invulnTimer = Math.max(p.invulnTimer, SPECIAL_DURATION + 0.25);
    p.facing = this.boss.x >= p.x ? 1 : -1;

    this.audio.playSpecialFinal();
    this.effects.triggerHitstop(HITSTOP_FINAL);
    this.effects.addTrauma(0.55);
    this.effects.triggerZoomPulse(1.09, this.boss.x, this.boss.y);
    this.effects.triggerFlash('#fff6cc', 0.55, this.settings.reduceFlashes);
    this.effects.spawnBurst(p.x + p.w * 0.5, p.y + 30, 32, '#ffe582', 140, 420, 'star', 8);

    // Clear enemy projectiles & deal massive radiant damage to La Marionetista!
    for (const h of this.hazards) {
      if (h.kind !== 'climax_thread' && h.state !== 'reflected') {
        h.state = 'dying';
        this.effects.spawnBurst(h.x + h.w * 0.5, h.y + h.h * 0.5, 10, '#8bf2ff', 80, 220, 'spark', 5);
      }
    }

    const dmg = Math.round(SPECIAL_DAMAGE * (this.settings.easyMode ? 1.2 : 1));
    this.damageBoss(dmg, true, '¡LAZO DEL ALBA!');
  }

  private updateIrisVerlet(dt: number, windBias = 0): void {
    const p = this.player;
    const cx = p.x + p.w * 0.5;
    const headY = p.y + 12;
    const backDir = -p.facing;
    const windX = backDir * (65 + Math.abs(p.vx) * 0.4) + windBias;
    const windY = this.actNumber === 3 && this.phase === 'act3' ? -520 : 0;

    this.rig.hairLeft.update(cx + backDir * 8, headY, dt, windX * 1.1, windY * 0.7);
    this.rig.hairRight.update(cx + backDir * 4, headY + 2, dt, windX * 0.85, windY * 0.6);
    this.rig.ribbonTop.update(cx + backDir * 5, p.y + 24, dt, windX * 1.6, windY * 0.9 + Math.sin(this.realTime * 6) * 80);
    this.rig.ribbonBottom.update(cx + backDir * 7, p.y + 30, dt, windX * 1.4, windY * 0.85 + Math.cos(this.realTime * 5) * 90);
    this.rig.skirtBack.update(cx, p.y + 38, dt, windX * 0.6, windY * 0.4);
  }

  // --- La Marionetista Boss AI & 3-Act Choreography ---

  private updateBoss(dt: number): void {
    const b = this.boss;
    if (b.hitFlashTimer > 0) b.hitFlashTimer = Math.max(0, b.hitFlashTimer - dt);

    if (this.phase === 'climax') {
      b.x = damp(b.x, 860, 4, dt);
      b.y = damp(b.y, 355, 4, dt);
      b.expression = 'furious';
      return;
    }

    // Stagger state (after cutting all threads with parries — descends right into melee reach!)
    if (b.staggerTimer > 0) {
      b.staggerTimer = Math.max(0, b.staggerTimer - dt);
      const staggerY = this.actNumber === 1 ? GROUND_Y - 110 : 380;
      b.y = damp(b.y, staggerY, 5.5, dt);
      b.x = damp(b.x, clamp(this.player.x + (this.player.x < 640 ? 190 : -190), 210, STAGE_W - 210), 2.5, dt);
      b.expression = 'cracked';
      if (b.staggerTimer <= 0) {
        b.threads = b.maxThreads;
        b.expression = this.actNumber === 3 ? 'furious' : this.actNumber === 2 ? 'amused' : 'serene';
        this.effects.spawnBurst(b.x, b.y - 60, 12, '#e8be72', 80, 200, 'thread', 6);
      }
      return;
    }

    // Graceful theatrical hover with periodic low dips so melee players can always punish!
    const hoverPeriod = this.actNumber === 3 ? 2.4 : 3.2;
    const dipWave = Math.sin(this.realTime * (Math.PI * 2 / hoverPeriod));
    const targetSideX = Math.sin(this.realTime * 0.45) > 0 ? 890 : 390;
    const hoverBaseY = this.actNumber === 1 ? 375 : this.actNumber === 2 ? 320 : 280;
    const targetY = hoverBaseY + dipWave * 108;

    b.x = damp(b.x, targetSideX, 1.35, dt);
    b.y = damp(b.y, targetY, 2.2, dt);
    b.tiltAngle = clamp((targetSideX - b.x) * 0.0004, -0.16, 0.16);

    // Act 3 attacks are triggered exclusively on the 128 BPM musical beats!
    if (this.phase === 'act3') return;

    b.attackTimer -= dt;
    if (b.attackTimer <= 0) {
      if (this.phase === 'act1') {
        this.triggerAct1Attack();
        b.attackTimer = this.settings.easyMode ? 2.55 : 2.05;
      } else if (this.phase === 'act2') {
        this.triggerAct2Attack();
        b.attackTimer = this.settings.easyMode ? 2.4 : 1.9;
      }
    }
  }

  /**
   * ACTO I · "El ensayo": Giant Puppet Hands, Tailor's Scissors, and Falling Theatre Spotlights.
   */
  private triggerAct1Attack(): void {
    const pattern = this.boss.attackIndex % 4;
    this.boss.attackIndex++;

    if (pattern === 0) {
      // Giant Puppet Hand Slam tracking Iris's current zone with generous 0.72s telegraph
      const tx = clamp(this.player.x + this.player.w * 0.5, 140, STAGE_W - 140);
      this.audio.playTelegraph('hand');
      this.hazards.push({
        id: `h_${++this.hazardCounter}`,
        kind: 'giant_hand',
        x: tx - 52,
        y: 120,
        vx: 0,
        vy: 0,
        w: 104,
        h: 92,
        angle: 0,
        targetX: tx,
        targetY: GROUND_Y - 46,
        state: 'telegraph',
        timer: 0,
        telegraphDuration: this.settings.easyMode ? 0.85 : 0.68,
        activeDuration: 0.72,
        parryable: true,
        damage: 1,
        hitPlayer: false,
        parried: false,
        stopMotionFrame: 0,
      });
    } else if (pattern === 1) {
      // Tailor's Shears aiming along a glowing sightline across the stage (parryable!)
      const fromRight = this.boss.x > STAGE_W * 0.5;
      const sx = fromRight ? STAGE_W - 110 : 110;
      const sy = GROUND_Y - 56;
      const tx = fromRight ? 60 : STAGE_W - 60;
      this.audio.playTelegraph('scissors');
      this.hazards.push({
        id: `h_${++this.hazardCounter}`,
        kind: 'scissors',
        x: sx - 44,
        y: sy - 28,
        vx: 0,
        vy: 0,
        w: 88,
        h: 56,
        angle: fromRight ? Math.PI : 0,
        targetX: tx,
        targetY: sy,
        state: 'telegraph',
        timer: 0,
        telegraphDuration: this.settings.easyMode ? 0.76 : 0.58,
        activeDuration: 1.5,
        parryable: true,
        damage: 1,
        hitPlayer: false,
        parried: false,
        stopMotionFrame: 0,
        side: fromRight ? 'right' : 'left',
      });
    } else if (pattern === 2) {
      // Falling Theatre Spotlights (3 staggered lamps with flickering floor cone warnings)
      const count = this.settings.easyMode ? 2 : 3;
      const basePositions = [
        clamp(this.player.x + 18, 160, STAGE_W - 160),
        clamp(this.player.x + 260, 180, STAGE_W - 160),
        clamp(this.player.x - 240, 160, STAGE_W - 180),
      ];
      this.audio.playTelegraph('spotlight');
      for (let i = 0; i < count; i++) {
        const lx = basePositions[i];
        this.hazards.push({
          id: `h_${++this.hazardCounter}`,
          kind: 'spotlight',
          x: lx - 24,
          y: 62,
          vx: 0,
          vy: 0,
          w: 48,
          h: 48,
          angle: 0,
          targetX: lx,
          targetY: GROUND_Y - 12,
          state: 'telegraph',
          timer: -i * 0.24,
          telegraphDuration: this.settings.easyMode ? 0.92 : 0.76,
          activeDuration: 1.2,
          parryable: true,
          damage: 1,
          hitPlayer: false,
          parried: false,
          stopMotionFrame: 0,
        });
      }
    } else {
      // Sweeping Giant Hand along stage floor (inviting Jump OR glorious Parry!)
      const fromRight = this.player.x < STAGE_W * 0.5;
      const startX = fromRight ? STAGE_W - 130 : 130;
      const targetX = fromRight ? 120 : STAGE_W - 120;
      this.audio.playTelegraph('hand');
      this.hazards.push({
        id: `h_${++this.hazardCounter}`,
        kind: 'giant_hand',
        x: startX - 52,
        y: GROUND_Y - 96,
        vx: 0,
        vy: 0,
        w: 104,
        h: 92,
        angle: fromRight ? 0.35 : -0.35,
        targetX,
        targetY: GROUND_Y - 50,
        state: 'telegraph',
        timer: 0,
        telegraphDuration: this.settings.easyMode ? 0.8 : 0.64,
        activeDuration: 1.5,
        parryable: true,
        damage: 1,
        hitPlayer: false,
        parried: false,
        stopMotionFrame: 0,
        side: fromRight ? 'right' : 'left',
      });
    }
  }

  /**
   * ACTO II · "La función": Shadow Audience throwing objects, Echo Puppets copying Iris's moves,
   * and sweeping Tailor's Scissors across the broken platforms.
   */
  private triggerAct2Attack(): void {
    const pattern = this.boss.attackIndex % 3;
    this.boss.attackIndex++;

    if (pattern === 0) {
      // Shadow Audience erupts and lobs 3 parriable roses/masks/fans from the orchestra pit!
      this.crowdExcitement = 1;
      this.audio.playTelegraph('crowd');
      const props: Array<'mask' | 'rose' | 'fan'> = ['mask', 'rose', 'fan'];
      const count = this.settings.easyMode ? 2 : 3;
      for (let i = 0; i < count; i++) {
        const launchX = 220 + i * 380 + (Math.random() - 0.5) * 120;
        const dx = this.player.x - launchX;
        this.hazards.push({
          id: `h_${++this.hazardCounter}`,
          kind: 'crowd_prop',
          x: launchX,
          y: STAGE_H - 35,
          vx: clamp(dx * 0.68, -320, 320),
          vy: -760 - i * 45,
          w: 36,
          h: 36,
          angle: 0,
          targetX: this.player.x,
          targetY: this.player.y,
          state: 'active',
          timer: 0,
          telegraphDuration: 0,
          activeDuration: 3.5,
          parryable: true,
          damage: 1,
          hitPlayer: false,
          parried: false,
          stopMotionFrame: 0,
          propType: props[i % props.length],
        });
      }
    } else if (pattern === 1) {
      // Spawn an Echo Puppet copying Iris's movements from ~1.5 seconds ago!
      const activeEchoes = this.hazards.filter((h) => h.kind === 'echo_puppet' && h.state !== 'dying').length;
      if (activeEchoes < 2) {
        const sample = this.echoRecorder.sampleDelayed(85) ?? {
          x: this.player.x,
          y: this.player.y,
          facing: this.player.facing,
          attacking: false,
          comboStep: 0,
          grounded: true,
        };
        this.audio.playTelegraph('hand');
        this.hazards.push({
          id: `h_${++this.hazardCounter}`,
          kind: 'echo_puppet',
          x: sample.x,
          y: sample.y,
          vx: 0,
          vy: 0,
          w: PLAYER_W,
          h: PLAYER_H,
          angle: 0,
          targetX: sample.x,
          targetY: sample.y,
          state: 'telegraph',
          timer: 0,
          telegraphDuration: 0.72,
          activeDuration: 5.5,
          parryable: true,
          damage: 1,
          hitPlayer: false,
          parried: false,
          stopMotionFrame: 0,
          echoIndex: 85,
          hp: 40,
          maxHp: 40,
          flashTimer: 0,
        });
      }
    } else {
      // Platform-level Scissors Snip aimed at Iris's current height
      const fromRight = this.player.x < STAGE_W * 0.5;
      const sx = fromRight ? STAGE_W - 90 : 90;
      const sy = clamp(this.player.y + 24, 240, 560);
      this.audio.playTelegraph('scissors');
      this.hazards.push({
        id: `h_${++this.hazardCounter}`,
        kind: 'scissors',
        x: sx - 44,
        y: sy - 28,
        vx: 0,
        vy: 0,
        w: 88,
        h: 56,
        angle: fromRight ? Math.PI : 0,
        targetX: fromRight ? 60 : STAGE_W - 60,
        targetY: sy,
        state: 'telegraph',
        timer: 0,
        telegraphDuration: this.settings.easyMode ? 0.74 : 0.56,
        activeDuration: 1.5,
        parryable: true,
        damage: 1,
        hitPlayer: false,
        parried: false,
        stopMotionFrame: 0,
        side: fromRight ? 'right' : 'left',
      });
    }
  }

  /**
   * ACTO III · "Sin hilos": Rhythm-synchronized freefall attacks aligned to the 128 BPM soundtrack!
   * Beat 0/1/2: telegraph rings & rhythmic pulses; Beat 3/0: launch sewing-needle lances & orbs on-beat!
   */
  private onAct3MusicalBeat(beatIndex: number, beatInBar: number): void {
    if (this.boss.staggerTimer > 0) return;

    // Emit subtle rhythmic ring around La Marionetista every beat
    this.effects.spawnRing(
      this.boss.x,
      this.boss.y,
      beatInBar === 0 ? '#ffe582' : 'rgba(244, 108, 138, 0.5)',
      24,
      beatInBar === 0 ? 145 : 95,
      0.32
    );

    // Every 4 beats (bar downbeat = beatInBar === 0), telegraph a rhythm needle lance!
    if (beatInBar === 0 && beatIndex % 4 === 0) {
      const barNum = Math.floor(beatIndex / 4);
      if (barNum % 2 === 0) {
        // Golden Rhythm Sewing-Needle Lance aimed at Iris (telegraphs for 2 beats, launches on beat 3!)
        const angle = Math.atan2(
          this.player.y + 30 - this.boss.y,
          this.player.x + 18 - this.boss.x
        );
        this.audio.playTelegraph('rhythm');
        this.hazards.push({
          id: `h_${++this.hazardCounter}`,
          kind: 'rhythm_lance',
          x: this.boss.x - 32,
          y: this.boss.y - 16,
          vx: 0,
          vy: 0,
          w: 64,
          h: 28,
          angle,
          targetX: this.boss.x + Math.cos(angle) * 1100,
          targetY: this.boss.y + Math.sin(angle) * 1100,
          state: 'telegraph',
          timer: 0,
          telegraphDuration: this.settings.easyMode ? 0.92 : 0.72,
          activeDuration: 1.9,
          parryable: true,
          damage: 1,
          hitPlayer: false,
          parried: false,
          stopMotionFrame: 0,
          beatTag: beatIndex,
        });
      } else {
        // Musical Porcelain Orb Fan (3 slow rhythmic parriable orbs!)
        const baseAngle = Math.atan2(
          this.player.y + 24 - this.boss.y,
          this.player.x + 18 - this.boss.x
        );
        const spreads = this.settings.easyMode ? [-0.22, 0.22] : [-0.28, 0, 0.28];
        this.audio.playTelegraph('rhythm');
        for (const offset of spreads) {
          const a = baseAngle + offset;
          this.hazards.push({
            id: `h_${++this.hazardCounter}`,
            kind: 'rhythm_orb',
            x: this.boss.x - 16,
            y: this.boss.y - 16,
            vx: Math.cos(a) * 350,
            vy: Math.sin(a) * 350,
            w: 32,
            h: 32,
            angle: a,
            targetX: this.player.x,
            targetY: this.player.y,
            state: 'active',
            timer: 0,
            telegraphDuration: 0,
            activeDuration: 3.4,
            parryable: true,
            damage: 1,
            hitPlayer: false,
            parried: false,
            stopMotionFrame: 0,
          });
        }
      }
    }
  }

  private updateHazards(dt: number): void {
    this.crowdExcitement = damp(this.crowdExcitement, 0, 1.5, dt);

    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.timer += dt;
      h.stopMotionFrame = Math.floor(this.realTime * 9.5);
      if (h.flashTimer && h.flashTimer > 0) {
        h.flashTimer = Math.max(0, h.flashTimer - dt);
      }

      if (h.state === 'dying') {
        this.hazards.splice(i, 1);
        continue;
      }

      // Reflected attacks home right back into La Marionetista!
      if (h.state === 'reflected') {
        const dx = this.boss.x - (h.x + h.w * 0.5);
        const dy = this.boss.y - (h.y + h.h * 0.5);
        const dist = Math.hypot(dx, dy) || 1;
        const speed = 1150;
        h.vx = (dx / dist) * speed;
        h.vy = (dy / dist) * speed;
        h.x += h.vx * dt;
        h.y += h.vy * dt;
        h.angle = Math.atan2(dy, dx);

        if (dist < 78) {
          this.effects.spawnBurst(this.boss.x, this.boss.y, 18, '#8af2ff', 100, 320, 'star', 7);
          h.state = 'dying';
        }
        continue;
      }

      if (h.kind === 'giant_hand') {
        if (h.state === 'telegraph') {
          if (h.timer >= h.telegraphDuration) {
            h.state = 'active';
            h.timer = 0;
            if (h.side) {
              // Sweeping hand across stage floor
              const dir = h.side === 'right' ? -1 : 1;
              h.vx = dir * (this.settings.easyMode ? 520 : 640);
              h.vy = 0;
            } else {
              // Slamming hand straight down
              h.vx = 0;
              h.vy = 1280;
            }
          }
        } else if (h.state === 'active') {
          h.x += h.vx * dt;
          h.y += h.vy * dt;
          if (!h.side && h.y + h.h >= GROUND_Y) {
            h.y = GROUND_Y - h.h;
            h.vy = 0;
            this.effects.addTrauma(0.32);
            this.audio.playHitImpact(true);
            this.effects.spawnBurst(h.x + h.w * 0.5, GROUND_Y, 12, '#e2cfb4', 90, 260, 'paper', 6);
            h.state = 'recover';
            h.timer = 0;
          } else if (h.timer >= h.activeDuration || h.x < -160 || h.x > STAGE_W + 160) {
            h.state = 'dying';
          }
        } else if (h.state === 'recover') {
          if (h.timer > 0.45) {
            h.y -= 420 * dt;
            if (h.y < -140) h.state = 'dying';
          }
        }
      } else if (h.kind === 'scissors') {
        if (h.state === 'telegraph') {
          if (h.timer >= h.telegraphDuration) {
            h.state = 'active';
            h.timer = 0;
            const dir = h.side === 'right' ? -1 : 1;
            h.vx = dir * (this.settings.easyMode ? 690 : 840);
          }
        } else if (h.state === 'active') {
          h.x += h.vx * dt;
          if (h.x < -140 || h.x > STAGE_W + 140 || h.timer > h.activeDuration) {
            h.state = 'dying';
          }
        }
      } else if (h.kind === 'spotlight') {
        if (h.state === 'telegraph') {
          if (h.timer >= h.telegraphDuration) {
            h.state = 'active';
            h.timer = 0;
            h.vy = 110;
          }
        } else if (h.state === 'active') {
          h.vy += 1780 * dt;
          h.y += h.vy * dt;
          h.angle += 2.6 * dt;
          if (h.y + h.h >= GROUND_Y) {
            this.effects.addTrauma(0.24);
            this.audio.playHitImpact(false);
            this.effects.spawnBurst(h.x + h.w * 0.5, GROUND_Y - 8, 14, '#ffe794', 80, 280, 'spark', 6);
            h.state = 'dying';
          }
        }
      } else if (h.kind === 'crowd_prop') {
        h.vy += 1180 * dt;
        h.x += h.vx * dt;
        h.y += h.vy * dt;
        h.angle += 5.4 * dt;
        if (h.y > STAGE_H + 80 || h.x < -80 || h.x > STAGE_W + 80) {
          h.state = 'dying';
        }
      } else if (h.kind === 'echo_puppet') {
        const delayed = this.echoRecorder.sampleDelayed(h.echoIndex ?? 85);
        if (delayed) {
          const prevX = h.x;
          h.x = damp(h.x, delayed.x, 14, dt);
          h.y = damp(h.y, delayed.y, 14, dt);
          h.vx = (h.x - prevX) / Math.max(0.001, dt);
        }
        if (h.state === 'telegraph' && h.timer >= h.telegraphDuration) {
          h.state = 'active';
          h.timer = 0;
        } else if (h.state === 'active' && h.timer >= h.activeDuration) {
          this.effects.spawnBurst(h.x + h.w * 0.5, h.y + h.h * 0.5, 10, '#d8c3a5', 60, 170, 'paper', 6);
          h.state = 'dying';
        }
      } else if (h.kind === 'rhythm_lance') {
        if (h.state === 'telegraph') {
          if (h.timer >= h.telegraphDuration) {
            h.state = 'active';
            h.timer = 0;
            const spd = this.settings.easyMode ? 700 : 860;
            h.vx = Math.cos(h.angle) * spd;
            h.vy = Math.sin(h.angle) * spd;
          }
        } else if (h.state === 'active') {
          h.x += h.vx * dt;
          h.y += h.vy * dt;
          if (h.x < -120 || h.x > STAGE_W + 120 || h.y < -120 || h.y > STAGE_H + 120) {
            h.state = 'dying';
          }
        }
      } else if (h.kind === 'rhythm_orb') {
        h.x += h.vx * dt;
        h.y += h.vy * dt;
        if (h.x < -80 || h.x > STAGE_W + 80 || h.y < -80 || h.y > STAGE_H + 80) {
          h.state = 'dying';
        }
      } else if (h.kind === 'climax_thread') {
        // Moves gently toward Iris in slow motion so the player can land the unforgettable Final Parry!
        const targetX = this.player.x + this.player.w * 0.5;
        const targetY = this.player.y + this.player.h * 0.48;
        const dx = targetX - (h.x + h.w * 0.5);
        const dy = targetY - (h.y + h.h * 0.5);
        const dist = Math.hypot(dx, dy) || 1;
        const speed = 340;
        h.x += (dx / dist) * speed * dt;
        h.y += (dy / dist) * speed * dt;

        // If player misses the timing, rebound the lunge smoothly so the climax stays dramatic & fair
        if (dist < 18 && this.player.parryTimer <= 0 && !this.climaxResolved) {
          this.audio.playPlayerHurt();
          this.effects.addTrauma(0.35);
          h.x = this.boss.x - 40;
          h.y = this.boss.y - 10;
        }
      }
    }
  }

  // --- Combat Collisions, Parry Resolution & Act Win Checks ---

  private checkCombatCollisions(): void {
    const p = this.player;
    const playerRect: Rect = {
      x: p.x + 5,
      y: p.y + 6,
      w: p.w - 10,
      h: p.h - 10,
    };

    // 1. Iris 3-Hit Light-Ribbon Slash vs Boss & Echo Puppets
    if (p.attackTimer > 0 && p.comboStep > 0) {
      const elapsed = p.attackDuration - p.attackTimer;
      if (elapsed >= p.attackActiveStart && elapsed <= p.attackActiveEnd) {
        const reach = p.comboStep === 3 ? 132 : 104;
        const slashRect: Rect = {
          x: p.facing === 1 ? p.x + 12 : p.x + p.w - 12 - reach,
          y: p.y - 24,
          w: reach,
          h: p.h + 44,
        };

        // Check Boss hit
        const bossRect: Rect = {
          x: this.boss.x - this.boss.w * 0.55,
          y: this.boss.y - this.boss.h * 0.55,
          w: this.boss.w * 1.1,
          h: this.boss.h * 1.1,
        };

        if (
          this.phase !== 'climax' &&
          !p.attackHitIds.has('boss') &&
          rectsOverlap(slashRect, bossRect)
        ) {
          p.attackHitIds.add('boss');
          const dmg = computePlayerDamageToBoss(
            p.comboStep as 1 | 2 | 3,
            this.boss.staggerTimer > 0,
            this.settings.easyMode
          );
          p.specialGauge = clamp(p.specialGauge + HIT_SPECIAL_GAIN, 0, 100);
          this.damageBoss(dmg, p.comboStep === 3);
        }

        // Check Echo Puppets & destroyable hazards
        for (const h of this.hazards) {
          if (h.kind === 'echo_puppet' && h.state === 'active' && !p.attackHitIds.has(h.id)) {
            if (rectsOverlap(slashRect, { x: h.x, y: h.y, w: h.w, h: h.h })) {
              p.attackHitIds.add(h.id);
              const dmg = computePlayerDamageToBoss(p.comboStep as 1 | 2 | 3, false, this.settings.easyMode);
              h.hp = (h.hp ?? 35) - dmg;
              h.flashTimer = 0.1;
              this.audio.playHitImpact(false);
              this.effects.triggerHitstop(HITSTOP_LIGHT);
              this.effects.spawnDamageNumber(h.x + h.w * 0.5, h.y, String(dmg), '#ffeeb0', 0.9);
              this.effects.spawnBurst(h.x + h.w * 0.5, h.y + h.h * 0.5, 10, '#dfd0b8', 70, 220, 'paper', 6);
              if ((h.hp ?? 0) <= 0) {
                h.state = 'dying';
                p.specialGauge = clamp(p.specialGauge + 10, 0, 100);
              }
            }
          }
        }
      }
    }

    // 2. Hazards vs Iris Parry Ward & Hurtbox
    const parryCenterX = p.x + p.w * 0.5;
    const parryCenterY = p.y + p.h * 0.48;
    const parryRadius = this.phase === 'climax' ? 96 : 64;

    for (const h of this.hazards) {
      if (h.state !== 'active') continue;
      const hRect: Rect = { x: h.x, y: h.y, w: h.w, h: h.h };

      // Check Parry First! Generous circular ward around Iris
      if (p.parryTimer > 0 && h.parryable && circleIntersectsRect(parryCenterX, parryCenterY, parryRadius, hRect)) {
        this.resolveSuccessfulParry(h);
        continue;
      }

      // Check Hurtbox Damage
      if (
        !h.hitPlayer &&
        p.invulnTimer <= 0 &&
        this.phase !== 'climax' &&
        rectsOverlap(playerRect, hRect)
      ) {
        h.hitPlayer = true;
        this.damagePlayer(h.damage);
      }
    }
  }

  private resolveSuccessfulParry(h: Hazard): void {
    const p = this.player;
    p.parryTimer = 0;
    p.parryCooldown = 0.12; // Fast reset so consecutive parries feel godlike!
    p.parrySuccessTimer = 0.34;
    p.invulnTimer = Math.max(p.invulnTimer, 0.55);

    this.runStats.parries++;
    this.comboCount++;
    this.comboDecayTimer = 3.5;
    this.runStats.maxCombo = Math.max(this.runStats.maxCombo, this.comboCount);

    // Special handling for the slow-motion Final Climax Parry!
    if (h.kind === 'climax_thread' && this.phase === 'climax' && !this.climaxResolved) {
      this.climaxResolved = true;
      h.state = 'dying';
      this.runStats.threadsCut++;
      this.effects.timeScale = 1;
      this.audio.playParrySuccess(true);
      this.effects.triggerHitstop(HITSTOP_FINAL);
      this.effects.addTrauma(0.85);
      this.effects.triggerZoomPulse(1.18, this.boss.x, this.boss.y);
      this.effects.triggerFlash('#fff8dc', 0.85, this.settings.reduceFlashes);
      this.effects.spawnRing(p.x + p.w * 0.5, p.y + 30, '#ffe794', 24, 340, 0.55);
      this.effects.spawnBurst(this.boss.x, this.boss.y, 44, '#f5ebd8', 120, 440, 'petal', 8);
      this.effects.spawnBurst(this.boss.x, this.boss.y, 28, '#ffe27a', 150, 480, 'star', 7);
      this.effects.spawnDamageNumber(p.x + 20, p.y - 24, '¡HILO FINAL CORTADO!', '#ffe78a', 1.25, true);

      // Compute final Rank & transition to Victory!
      const grade = calculateRank({
        elapsedTime: this.runStats.elapsedTime,
        parries: this.runStats.parries,
        hitsTaken: this.runStats.hitsTaken,
        easyMode: this.settings.easyMode,
      });
      this.runStats.rank = grade;
      this.saveBestRank(grade);
      this.showDialogue('Iris', STORY_LINES.epilogue, 6.0);
      this.phase = 'victory';
      this.phaseTimer = 0;
      this.shellState = 'gameover';
      this.audio.setMood('victory');
      this.syncBodyAttributes();
      this.emitHud();
      return;
    }

    // Standard Combat Parry: cut thread, reflect attack, freeze time, zoom camera!
    const outcome = computeParryOutcome({
      parryActive: true,
      hazardParryable: h.parryable,
      bossThreads: this.boss.threads,
      specialGauge: p.specialGauge,
      easyMode: this.settings.easyMode,
    });

    if (!outcome.success) return;

    h.state = 'reflected';
    h.parried = true;
    p.specialGauge = outcome.newSpecialGauge;
    this.boss.threads = outcome.newThreads;
    if (outcome.threadBroken) {
      this.runStats.threadsCut++;
    }

    this.audio.playParrySuccess(false);
    this.effects.triggerHitstop(HITSTOP_PARRY);
    this.effects.addTrauma(0.48);
    this.effects.triggerZoomPulse(1.11, p.x + p.w * 0.5, p.y + 28);
    this.effects.triggerFlash('#dff8ff', 0.42, this.settings.reduceFlashes);
    this.effects.spawnRing(p.x + p.w * 0.5, p.y + 30, '#ffe680', 16, 175, 0.34);
    this.effects.spawnBurst(p.x + p.w * 0.5, p.y + 30, 20, '#ffe680', 120, 360, 'star', 6.5);
    this.effects.spawnBurst(this.boss.x, this.boss.y - 75, 10, '#e6b86a', 90, 240, 'thread', 6);
    this.effects.spawnDamageNumber(p.x + p.w * 0.5, p.y - 26, '¡PARRY!', '#ffe788', 1.15, true);

    if (outcome.staggerBoss) {
      this.boss.staggerTimer = 3.8;
      this.effects.spawnDamageNumber(this.boss.x, this.boss.y - 96, '¡HILOS ROTOS!', '#8bf2ff', 1.1, true);
    }

    // Apply reflected parry damage directly to La Marionetista
    this.damageBoss(outcome.reflectedDamage, true);
  }

  private damageBoss(amount: number, isHeavy: boolean, label?: string): void {
    const b = this.boss;
    if (b.hp <= 0 || this.phase === 'climax') return;

    b.hp = Math.max(0, b.hp - amount);
    b.hitFlashTimer = 0.085;
    this.comboCount++;
    this.comboDecayTimer = 3.2;
    this.runStats.maxCombo = Math.max(this.runStats.maxCombo, this.comboCount);

    this.audio.playHitImpact(isHeavy);
    this.effects.triggerHitstop(isHeavy ? HITSTOP_HEAVY : HITSTOP_LIGHT);
    this.effects.addTrauma(isHeavy ? 0.32 : 0.16);
    this.effects.spawnBurst(
      b.x + (Math.random() - 0.5) * 40,
      b.y + (Math.random() - 0.5) * 40,
      isHeavy ? 18 : 10,
      isHeavy ? '#ffe582' : '#96f0ff',
      90,
      280,
      isHeavy ? 'star' : 'spark',
      isHeavy ? 6.5 : 5
    );
    this.effects.spawnDamageNumber(
      b.x,
      b.y - 54,
      label ?? String(amount),
      isHeavy ? '#ffe582' : '#ffffff',
      isHeavy ? 1.18 : 1.0,
      Boolean(label)
    );

    if (b.hp <= 0) {
      this.onActCleared();
    }
  }

  private onActCleared(): void {
    this.hazards = [];
    const nextPhase = resolveBossDefeatPhase(this.actNumber);

    this.effects.addTrauma(0.68);
    this.effects.triggerFlash('#fff4dc', 0.65, this.settings.reduceFlashes);
    this.effects.spawnBurst(this.boss.x, this.boss.y, 32, '#efe2d0', 110, 380, 'paper', 7.5);
    this.boss.maskCrackLevel = Math.min(3, this.boss.maskCrackLevel + 1);

    if (nextPhase === 'act2_transition') {
      this.phase = 'act2_transition';
      this.phaseTimer = 0;
      this.showDialogue('La Marionetista', STORY_LINES.act2, 2.5);
    } else if (nextPhase === 'act3_transition') {
      this.phase = 'act3_transition';
      this.phaseTimer = 0;
      this.showDialogue('La Marionetista', STORY_LINES.act3, 2.5);
    } else {
      // Enter Final Slow-Motion Parry Climax!
      this.phase = 'climax';
      this.phaseTimer = 0;
      this.climaxResolved = false;
      this.effects.timeScale = 0.24;
      this.effects.triggerZoomPulse(1.12, STAGE_W * 0.5, 360);
      this.player.x = 390;
      this.player.y = 355;
      this.player.vx = 0;
      this.player.vy = 0;
      this.player.facing = 1;
      this.player.parryCooldown = 0;
      this.boss.x = 880;
      this.boss.y = 355;

      this.showDialogue('La Marionetista', STORY_LINES.climax, 4.0);
      this.audio.setMood('climax');
      this.audio.playTelegraph('scissors');

      this.hazards.push({
        id: `h_climax_${++this.hazardCounter}`,
        kind: 'climax_thread',
        x: 820,
        y: 350,
        vx: 0,
        vy: 0,
        w: 44,
        h: 44,
        angle: Math.PI,
        targetX: 880,
        targetY: 355,
        state: 'active',
        timer: 0,
        telegraphDuration: 0,
        activeDuration: 99,
        parryable: true,
        damage: 0,
        hitPlayer: false,
        parried: false,
        stopMotionFrame: 0,
      });
    }

    this.syncBodyAttributes();
    this.emitHud();
  }

  private damagePlayer(amount: number): void {
    const p = this.player;
    p.hp = Math.max(0, p.hp - amount);
    p.invulnTimer = PLAYER_INVULN_SEC;
    p.hurtTimer = 0.28;
    p.flashTimer = 0.14;
    p.vx = -p.facing * 260;
    p.vy = -280;
    this.comboCount = 0;
    this.runStats.hitsTaken++;

    this.audio.playPlayerHurt();
    this.effects.triggerHitstop(HITSTOP_HEAVY);
    this.effects.addTrauma(0.5);
    this.effects.triggerFlash('#ff4d6d', 0.36, this.settings.reduceFlashes);
    this.effects.spawnBurst(p.x + p.w * 0.5, p.y + 30, 14, '#ff6882', 90, 260, 'spark', 5.5);

    if (p.hp <= 0) {
      this.phase = 'defeat';
      this.defeatDelayTimer = 0.5;
      this.hazards = [];
      this.syncBodyAttributes();
    }
    this.emitHud();
  }

  private showDialogue(speaker: 'Iris' | 'La Marionetista', text: string, duration: number): void {
    this.dialogueSpeaker = speaker;
    this.dialogueText = text;
    this.dialogueTimer = duration;
    this.emitHud();
  }

  // --- Full-Viewport Responsive Rendering ---

  private render(): void {
    const ctx = this.ctx;
    const cw = this.canvas.width;
    const ch = this.canvas.height;

    ctx.save();
    ctx.fillStyle = '#09050e';
    ctx.fillRect(0, 0, cw, ch);

    // Maintain crisp 16:9 theatre stage framing centered inside any desktop or mobile viewport
    const scale = Math.min(cw / STAGE_W, ch / STAGE_H);
    const drawW = STAGE_W * scale;
    const drawH = STAGE_H * scale;
    const offsetX = (cw - drawW) * 0.5;
    const offsetY = (ch - drawH) * 0.5;

    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    // Clip to theatre proscenium frame
    ctx.beginPath();
    ctx.rect(0, 0, STAGE_W, STAGE_H);
    ctx.clip();

    // Apply decaying trauma^2 camera shake + parry zoom!
    const shakeMag = this.effects.trauma * this.effects.trauma;
    const shakeX = (Math.sin(this.realTime * 68) * 18 + Math.cos(this.realTime * 47) * 8) * shakeMag;
    const shakeY = (Math.cos(this.realTime * 59) * 14 + Math.sin(this.realTime * 41) * 7) * shakeMag;

    ctx.save();
    if (this.effects.cameraZoom > 1.001) {
      ctx.translate(this.effects.cameraFocusX, this.effects.cameraFocusY);
      ctx.scale(this.effects.cameraZoom, this.effects.cameraZoom);
      ctx.translate(-this.effects.cameraFocusX, -this.effects.cameraFocusY);
    }
    ctx.translate(shakeX, shakeY);

    // 1. Multi-layer Parallax Theatre Backdrop & Dynamic Lighting
    renderTheatreBackground(ctx, {
      time: this.realTime,
      phase: this.phase,
      actNumber: this.actNumber,
      cameraX: this.player.x + this.player.w * 0.5,
      curtainOpen: this.curtainOpen,
      beatPulse: this.beatPulse,
      fallScroll: this.fallScroll,
      playerX: this.player.x + this.player.w * 0.5,
      playerY: this.player.y + this.player.h * 0.5,
      bossX: this.boss.x,
      bossY: this.boss.y,
      bossVisible: this.boss.visible,
      reduceFlashes: this.settings.reduceFlashes,
      crowdExcitement: this.crowdExcitement,
    });

    // 2. Interactive Platforms (Act 2 & Act 3)
    renderPlatforms(ctx, this.platforms, this.realTime);

    // 3. La Marionetista (Stop-Motion Paper, Cloth & Porcelain Collage)
    renderMarionetista(ctx, this.boss, this.actNumber, this.beatPulse, this.settings.reduceFlashes);

    // 4. Hazards & Telegraphs
    renderHazards(ctx, this.hazards, this.realTime, this.settings.reduceFlashes);

    // 5. Iris (Clean Luminous Anime Vector + Verlet Hair/Ribbons)
    renderIris(ctx, this.player, this.rig, this.realTime, this.settings.reduceFlashes);

    // 6. Pooled Particles & Floating Combat Numbers
    this.effects.render(ctx);

    ctx.restore(); // end camera shake/zoom

    // 7. Foreground Heavy Velvet Curtains
    renderTheatreCurtains(ctx, this.curtainOpen, this.actNumber, this.phase);

    // 8. Critical low-HP subtle peripheral crimson vignette (gaze-routed cue!)
    if (this.shellState === 'playing' && this.player.hp <= 2 && this.player.hp > 0) {
      const vig = ctx.createRadialGradient(STAGE_W * 0.5, STAGE_H * 0.5, STAGE_W * 0.34, STAGE_W * 0.5, STAGE_H * 0.5, STAGE_W * 0.62);
      const pulse = 0.22 + Math.sin(this.realTime * 6) * 0.08;
      vig.addColorStop(0, 'rgba(180, 18, 46, 0)');
      vig.addColorStop(1, `rgba(180, 18, 46, ${pulse.toFixed(3)})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    }

    // 9. Screen Flash Overlay (respects Reducir destellos)
    if (this.effects.flashAlpha > 0.01) {
      ctx.fillStyle = this.effects.flashColor;
      ctx.globalAlpha = this.effects.flashAlpha;
      ctx.fillRect(0, 0, STAGE_W, STAGE_H);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }
}
