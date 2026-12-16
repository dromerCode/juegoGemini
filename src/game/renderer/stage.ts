import { GROUND_Y, STAGE_H, STAGE_W } from '../constants';
import type { BattlePhase, Platform } from '../types';

export interface StageRenderContext {
  time: number;
  phase: BattlePhase;
  actNumber: 1 | 2 | 3;
  cameraX: number; // parallax offset from player X
  curtainOpen: number; // 0 = closed, 1 = fully open
  beatPulse: number; // 0..1 musical pulse for Act 3
  fallScroll: number; // continuous vertical scroll for Act 3 freefall
  playerX: number;
  playerY: number;
  bossX: number;
  bossY: number;
  bossVisible: boolean;
  reduceFlashes: boolean;
  crowdExcitement: number; // 0..1 for Act 2 audience sway
}

interface DustMote {
  x: number;
  y: number;
  r: number;
  speedY: number;
  phase: number;
}

interface PaperScrap {
  x: number;
  y: number;
  w: number;
  h: number;
  speed: number;
  rot: number;
  vRot: number;
  color: string;
  layer: number; // 0 = far, 1 = mid, 2 = near
}

const DUST_MOTES: DustMote[] = Array.from({ length: 46 }, (_, i) => ({
  x: (i * 197.3) % STAGE_W,
  y: (i * 113.7) % (GROUND_Y - 30),
  r: 1.2 + (i % 4) * 0.65,
  speedY: 8 + (i % 5) * 4,
  phase: i * 1.17,
}));

const PAPER_SCRAPS: PaperScrap[] = Array.from({ length: 42 }, (_, i) => {
  const palette = ['#ede2d2', '#d7c3aa', '#7a192a', '#2c1f3a', '#f2e8d9', '#b89468'];
  return {
    x: (i * 173.9) % STAGE_W,
    y: (i * 97.1) % STAGE_H,
    w: 18 + (i % 6) * 12,
    h: 14 + (i % 5) * 10,
    speed: 140 + (i % 3) * 145 + (i % 7) * 20,
    rot: (i * 0.7) % (Math.PI * 2),
    vRot: ((i % 2 === 0 ? 1 : -1) * (0.6 + (i % 4) * 0.45)),
    color: palette[i % palette.length],
    layer: i % 3,
  };
});

const skyCache = new Map<string, HTMLCanvasElement>();

function getSkyCanvas(key: 'act1' | 'act2' | 'victory'): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const existing = skyCache.get(key);
  if (existing) return existing;

  const off = document.createElement('canvas');
  off.width = STAGE_W;
  off.height = STAGE_H;
  const octx = off.getContext('2d');
  if (!octx) return null;

  const bgGrad = octx.createLinearGradient(0, 0, 0, STAGE_H);
  if (key === 'victory') {
    bgGrad.addColorStop(0, '#1d1c3c');
    bgGrad.addColorStop(0.5, '#593657');
    bgGrad.addColorStop(0.88, '#c77d64');
    bgGrad.addColorStop(1, '#f0c693');
  } else if (key === 'act2') {
    bgGrad.addColorStop(0, '#0a0510');
    bgGrad.addColorStop(0.45, '#1d0d22');
    bgGrad.addColorStop(0.82, '#2d0f1d');
    bgGrad.addColorStop(1, '#09040b');
  } else {
    bgGrad.addColorStop(0, '#090612');
    bgGrad.addColorStop(0.55, '#171026');
    bgGrad.addColorStop(0.85, '#25152c');
    bgGrad.addColorStop(1, '#120a14');
  }
  octx.fillStyle = bgGrad;
  octx.fillRect(0, 0, STAGE_W, STAGE_H);
  skyCache.set(key, off);
  return off;
}

/**
 * Renders the multi-layer parallax theatrical backdrop, dynamic lighting,
 * Act-specific set pieces, platforms, and foreground velvet curtains.
 */
export function renderTheatreBackground(ctx: CanvasRenderingContext2D, rc: StageRenderContext): void {
  const px = (rc.cameraX - STAGE_W * 0.5) * 0.08;

  if (rc.phase === 'climax') {
    renderClimaxBackdrop(ctx, rc);
    return;
  }

  if (rc.actNumber === 3 && (rc.phase === 'act3' || rc.phase === 'act3_transition')) {
    renderAct3FallingVoid(ctx, rc, px);
    return;
  }

  // Deep midnight theatrical sky/backstage (cached offscreen canvas!)
  const skyKey = rc.phase === 'victory' ? 'victory' : rc.actNumber === 2 ? 'act2' : 'act1';
  const cachedSky = getSkyCanvas(skyKey);
  if (cachedSky) {
    ctx.drawImage(cachedSky, 0, 0);
  } else {
    ctx.fillStyle = '#120b1e';
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  }

  // Layer 1 (Far parallax): Painted theatre flats — crescent moon & hanging paper clouds
  ctx.save();
  ctx.translate(-px * 0.35, 0);

  // Subtle vertical backstage rigging ropes
  ctx.strokeStyle = 'rgba(214, 179, 128, 0.12)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 9; i++) {
    const rx = 110 + i * 135;
    ctx.beginPath();
    ctx.moveTo(rx, 0);
    ctx.lineTo(rx + Math.sin(rc.time * 0.7 + i) * 3, GROUND_Y);
    ctx.stroke();
  }

  // Cardboard crescent moon suspended on two taut strings
  const moonX = 960;
  const moonY = 162 + Math.sin(rc.time * 0.9) * 5;
  ctx.strokeStyle = 'rgba(235, 207, 152, 0.32)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(moonX - 18, 0);
  ctx.lineTo(moonX - 18, moonY - 32);
  ctx.moveTo(moonX + 26, 0);
  ctx.lineTo(moonX + 26, moonY - 12);
  ctx.stroke();

  // Layered soft moon halo (zero per-frame radial gradient allocation)
  ctx.fillStyle = rc.phase === 'victory' ? 'rgba(255, 232, 178, 0.12)' : 'rgba(246, 224, 172, 0.08)';
  ctx.beginPath();
  ctx.arc(moonX, moonY, 132, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = rc.phase === 'victory' ? 'rgba(255, 232, 178, 0.18)' : 'rgba(246, 224, 172, 0.12)';
  ctx.beginPath();
  ctx.arc(moonX, moonY, 82, 0, Math.PI * 2);
  ctx.fill();

  // Painted cardboard crescent shape
  ctx.save();
  ctx.translate(moonX, moonY);
  ctx.rotate(-0.18 + Math.sin(rc.time * 0.6) * 0.03);
  ctx.fillStyle = '#efe0be';
  ctx.beginPath();
  ctx.arc(0, 0, 56, 0.35, Math.PI * 1.78, false);
  ctx.arc(18, -8, 44, Math.PI * 1.68, 0.52, true);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#6f5539';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // Painted paper cutout clouds hanging from fly-lines
  const clouds = [
    { x: 260, y: 150, s: 1.05, ph: 0 },
    { x: 560, y: 118, s: 0.85, ph: 1.8 },
    { x: 810, y: 205, s: 0.72, ph: 3.1 },
    { x: 1110, y: 145, s: 0.9, ph: 4.5 },
  ];
  for (const c of clouds) {
    const cy = c.y + Math.sin(rc.time * 0.85 + c.ph) * 4;
    ctx.strokeStyle = 'rgba(220, 194, 150, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(c.x, 0);
    ctx.lineTo(c.x, cy - 16 * c.s);
    ctx.stroke();

    ctx.fillStyle = rc.actNumber === 2 ? '#251529' : '#241c38';
    ctx.strokeStyle = 'rgba(229, 200, 155, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(c.x, cy, 62 * c.s, 20 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(c.x - 30 * c.s, cy - 8 * c.s, 32 * c.s, 18 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(c.x + 28 * c.s, cy - 6 * c.s, 36 * c.s, 16 * c.s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Layer 2 (Mid parallax): Backstage proscenium arches & gothic balconies
  ctx.save();
  ctx.translate(-px * 0.65, 0);

  // Draped crimson side wings (backstage flats)
  drawSideWingFlat(ctx, -20, 0, 150, STAGE_H, false, rc.actNumber === 2);
  drawSideWingFlat(ctx, STAGE_W - 130, 0, 150, STAGE_H, true, rc.actNumber === 2);

  // Hanging ornate brass rigging catwalk at top
  ctx.fillStyle = '#140c1a';
  ctx.fillRect(-80, 0, STAGE_W + 160, 48);
  ctx.strokeStyle = 'rgba(204, 160, 96, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-80, 48);
  ctx.lineTo(STAGE_W + 80, 48);
  ctx.stroke();

  // Overhead theatre spotlights fixtures
  for (let i = 0; i < 5; i++) {
    const lx = 200 + i * 220;
    ctx.fillStyle = '#2d2028';
    ctx.fillRect(lx - 14, 34, 28, 18);
    ctx.fillStyle = '#f8dea0';
    ctx.beginPath();
    ctx.ellipse(lx, 52, 10, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Dynamic Volumetric Spotlight Cones (reacting to Iris and La Marionetista!)
  ctx.save();
  // Warm ivory spotlight gently tracking Iris
  const irisSpotTopX = 320 + (rc.playerX - 320) * 0.35;
  drawSpotlightCone(
    ctx,
    irisSpotTopX,
    46,
    rc.playerX,
    GROUND_Y + 20,
    130,
    rc.phase === 'title' ? 'rgba(248, 224, 174, 0.16)' : 'rgba(182, 232, 255, 0.11)'
  );

  // Haunting crimson-amber spotlight tracking La Marionetista
  if (rc.bossVisible) {
    const bossSpotTopX = 960 + (rc.bossX - 960) * 0.35;
    drawSpotlightCone(
      ctx,
      bossSpotTopX,
      46,
      rc.bossX,
      Math.max(GROUND_Y, rc.bossY + 120),
      180,
      rc.actNumber === 2 ? 'rgba(218, 52, 82, 0.16)' : 'rgba(235, 178, 108, 0.12)'
    );
  }
  ctx.restore();

  // Act 2 Shadow Audience Silhouettes in the foreground/pit below!
  if (rc.actNumber === 2) {
    renderShadowAudience(ctx, rc, px);
  }

  // Layer 3: Stage Floor (Act 1 solid wooden proscenium; Act 2 broken abyss edge)
  if (rc.actNumber === 1 || rc.phase === 'title' || rc.phase === 'intro' || rc.phase === 'victory') {
    renderWoodenStageFloor(ctx, rc);
  } else if (rc.actNumber === 2) {
    ctx.fillStyle = 'rgba(135, 20, 48, 0.24)';
    ctx.fillRect(0, STAGE_H - 96, STAGE_W, 96);
  }

  // Floating dust motes caught in the theatre lights
  ctx.save();
  for (const m of DUST_MOTES) {
    const mx = (m.x + Math.sin(rc.time * 0.6 + m.phase) * 24 - px * 0.4 + STAGE_W) % STAGE_W;
    const my = (m.y - rc.time * m.speedY + GROUND_Y * 10) % (GROUND_Y - 20);
    const twinkle = 0.25 + 0.45 * Math.sin(rc.time * 2.1 + m.phase);
    ctx.fillStyle = `rgba(252, 236, 198, ${twinkle.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(mx, my, m.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawSideWingFlat(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  flip: boolean,
  crimsonTint: boolean
): void {
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  if (!flip) {
    grad.addColorStop(0, crimsonTint ? '#2b0915' : '#240b18');
    grad.addColorStop(0.75, crimsonTint ? '#4a1122' : '#3a1122');
    grad.addColorStop(1, 'rgba(30, 8, 18, 0)');
  } else {
    grad.addColorStop(0, 'rgba(30, 8, 18, 0)');
    grad.addColorStop(0.25, crimsonTint ? '#4a1122' : '#3a1122');
    grad.addColorStop(1, crimsonTint ? '#2b0915' : '#240b18');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  // Vertical velvet fold highlights
  ctx.strokeStyle = 'rgba(180, 56, 84, 0.16)';
  ctx.lineWidth = 4;
  for (let i = 1; i <= 3; i++) {
    const fx = flip ? x + w - i * 28 : x + i * 28;
    ctx.beginPath();
    ctx.moveTo(fx, y);
    ctx.quadraticCurveTo(fx + (flip ? -6 : 6), h * 0.5, fx, h);
    ctx.stroke();
  }
}

function drawSpotlightCone(
  ctx: CanvasRenderingContext2D,
  topX: number,
  topY: number,
  botX: number,
  botY: number,
  spread: number,
  color: string
): void {
  const grad = ctx.createLinearGradient(topX, topY, botX, botY);
  grad.addColorStop(0, color);
  grad.addColorStop(0.75, color.replace(/[\d.]+\)$/, '0.04)'));
  grad.addColorStop(1, 'rgba(0,0,0,0)');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(topX - 14, topY);
  ctx.lineTo(topX + 14, topY);
  ctx.lineTo(botX + spread, botY);
  ctx.lineTo(botX - spread, botY);
  ctx.closePath();
  ctx.fill();
}

function renderWoodenStageFloor(ctx: CanvasRenderingContext2D, rc: StageRenderContext): void {
  // Stage deck bevel & warm wood planks
  const woodGrad = ctx.createLinearGradient(0, GROUND_Y, 0, STAGE_H);
  woodGrad.addColorStop(0, '#472a24');
  woodGrad.addColorStop(0.18, '#301a19');
  woodGrad.addColorStop(1, '#12080c');
  ctx.fillStyle = woodGrad;
  ctx.fillRect(0, GROUND_Y, STAGE_W, STAGE_H - GROUND_Y);

  // Golden proscenium trim line at top edge
  ctx.fillStyle = '#c89e5a';
  ctx.fillRect(0, GROUND_Y, STAGE_W, 4);

  // Perspective wooden floorboards
  ctx.strokeStyle = 'rgba(18, 8, 12, 0.52)';
  ctx.lineWidth = 1.5;
  for (let i = -8; i <= 8; i++) {
    const topX = STAGE_W * 0.5 + i * 86;
    const botX = STAGE_W * 0.5 + i * 116;
    ctx.beginPath();
    ctx.moveTo(topX, GROUND_Y + 4);
    ctx.lineTo(botX, STAGE_H);
    ctx.stroke();
  }

  // Warm theatre footlights along the front lip (layered translucent halos, zero per-lamp gradient alloc)
  for (let i = 0; i < 8; i++) {
    const fx = 110 + i * 150;
    const flicker = 0.85 + Math.sin(rc.time * 6 + i * 2.1) * 0.15;
    ctx.fillStyle = `rgba(255, 222, 150, ${(0.11 * flicker).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(fx, GROUND_Y + 6, 36, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(255, 236, 178, ${(0.22 * flicker).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(fx, GROUND_Y + 8, 16, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Brass hood
    ctx.fillStyle = '#261414';
    ctx.beginPath();
    ctx.arc(fx, GROUND_Y + 12, 10, Math.PI, 0);
    ctx.fill();
  }
}

function renderShadowAudience(ctx: CanvasRenderingContext2D, rc: StageRenderContext, px: number): void {
  ctx.save();
  ctx.translate(-px * 0.9, 0);

  // Two rows of eerie shadowy theatregoers cheering & swaying in the pit
  const rows = [
    { y: STAGE_H - 72, count: 16, scale: 0.84, color: '#140915', eyeAlpha: 0.45 },
    { y: STAGE_H - 34, count: 14, scale: 1.04, color: '#0c050e', eyeAlpha: 0.72 },
  ];

  for (const row of rows) {
    for (let i = 0; i < row.count; i++) {
      const sx = (i / (row.count - 1)) * (STAGE_W + 120) - 60;
      const sway = Math.sin(rc.time * (2.6 + rc.crowdExcitement * 2) + i * 1.4) * (4 + rc.crowdExcitement * 6);
      const bob = Math.abs(Math.sin(rc.time * 3.2 + i * 0.9)) * (3 + rc.crowdExcitement * 7);
      const sy = row.y - bob;

      ctx.fillStyle = row.color;
      // Shoulders
      ctx.beginPath();
      ctx.ellipse(sx + sway * 0.4, sy + 28 * row.scale, 34 * row.scale, 28 * row.scale, 0, Math.PI, 0);
      ctx.fill();
      // Head
      ctx.beginPath();
      ctx.arc(sx + sway, sy - 4 * row.scale, 15 * row.scale, 0, Math.PI * 2);
      ctx.fill();

      // Subtle glowing pale-crimson eyes watching the stage
      if ((i + Math.floor(row.scale * 10)) % 2 === 0) {
        ctx.fillStyle = `rgba(248, 118, 134, ${row.eyeAlpha})`;
        ctx.beginPath();
        ctx.arc(sx + sway - 4.5 * row.scale, sy - 6 * row.scale, 1.8 * row.scale, 0, Math.PI * 2);
        ctx.arc(sx + sway + 4.5 * row.scale, sy - 6 * row.scale, 1.8 * row.scale, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

function renderAct3FallingVoid(ctx: CanvasRenderingContext2D, rc: StageRenderContext, px: number): void {
  // Deep indigo-to-crimson vertiginous abyss
  const grad = ctx.createLinearGradient(0, 0, 0, STAGE_H);
  grad.addColorStop(0, '#070512');
  grad.addColorStop(0.5, '#190c26');
  grad.addColorStop(1, '#300d24');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  // Beat-synced radial moonlight pulse
  const beatAlpha = (rc.reduceFlashes ? 0.05 : 0.14) * rc.beatPulse;
  const pulseGrad = ctx.createRadialGradient(STAGE_W * 0.5, STAGE_H * 0.42, 40, STAGE_W * 0.5, STAGE_H * 0.42, 620);
  pulseGrad.addColorStop(0, `rgba(235, 198, 126, ${beatAlpha.toFixed(3)})`);
  pulseGrad.addColorStop(0.6, `rgba(196, 48, 86, ${(beatAlpha * 0.6).toFixed(3)})`);
  pulseGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = pulseGrad;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  // Flowing golden musical staff ribbons pulsing with the 128 BPM soundtrack
  ctx.save();
  ctx.strokeStyle = `rgba(238, 200, 124, ${(0.14 + rc.beatPulse * 0.24).toFixed(3)})`;
  ctx.lineWidth = 1.4;
  for (let s = 0; s < 5; s++) {
    ctx.beginPath();
    const baseY = 140 + s * 110;
    for (let x = 0; x <= STAGE_W; x += 64) {
      const wave = Math.sin(x * 0.008 + rc.time * 3.2 + s * 0.7) * (16 + rc.beatPulse * 14);
      const y = (baseY + wave - (rc.fallScroll * 0.15) % STAGE_H + STAGE_H) % STAGE_H;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();

  // Rising vertical wind / speed streaks conveying intense freefall
  ctx.save();
  ctx.strokeStyle = 'rgba(244, 224, 196, 0.12)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 24; i++) {
    const lx = ((i * 89.3 - px * 0.5) % STAGE_W + STAGE_W) % STAGE_W;
    const ly = ((i * 131 - rc.fallScroll * (1.2 + (i % 3) * 0.4)) % (STAGE_H + 200) + STAGE_H + 200) % (STAGE_H + 200) - 100;
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(lx, ly + 55 + (i % 4) * 28);
    ctx.stroke();
  }
  ctx.restore();

  // Swirling torn theatre paper cutouts, velvet scraps & clock faces rushing upward
  for (const scrap of PAPER_SCRAPS) {
    const sy = ((scrap.y - rc.fallScroll * (0.4 + scrap.layer * 0.42)) % (STAGE_H + 140) + STAGE_H + 140) % (STAGE_H + 140) - 70;
    const sx = ((scrap.x - px * (0.2 + scrap.layer * 0.35) + Math.sin(rc.time * 1.4 + scrap.rot) * 24) % STAGE_W + STAGE_W) % STAGE_W;

    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(scrap.rot + rc.time * scrap.vRot);
    ctx.globalAlpha = 0.28 + scrap.layer * 0.22;
    ctx.fillStyle = scrap.color;
    // Torn irregular paper polygon
    ctx.beginPath();
    ctx.moveTo(-scrap.w * 0.5, -scrap.h * 0.45);
    ctx.lineTo(scrap.w * 0.48, -scrap.h * 0.52);
    ctx.lineTo(scrap.w * 0.54, scrap.h * 0.38);
    ctx.lineTo(0, scrap.h * 0.52);
    ctx.lineTo(-scrap.w * 0.48, scrap.h * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(14, 8, 18, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }
}

function renderClimaxBackdrop(ctx: CanvasRenderingContext2D, rc: StageRenderContext): void {
  // Dramatic desaturated theatre eclipse for the slow-motion final parry
  const grad = ctx.createRadialGradient(STAGE_W * 0.5, STAGE_H * 0.48, 30, STAGE_W * 0.5, STAGE_H * 0.48, 760);
  grad.addColorStop(0, '#2a1624');
  grad.addColorStop(0.55, '#120812');
  grad.addColorStop(1, '#050308');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  // Subtle concentric slow-motion time ripples
  ctx.save();
  ctx.strokeStyle = 'rgba(245, 212, 146, 0.16)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 4; i++) {
    const r = ((rc.time * 65 + i * 160) % 640) + 40;
    ctx.beginPath();
    ctx.arc(STAGE_W * 0.5, STAGE_H * 0.48, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Renders interactive platforms for Act 2 (broken stage planks) & Act 3 (falling set pieces).
 */
export function renderPlatforms(ctx: CanvasRenderingContext2D, platforms: Platform[], time: number): void {
  for (const p of platforms) {
    if (p.style === 'stage') continue; // Solid stage floor already drawn by backdrop

    ctx.save();
    ctx.translate(p.x + p.w * 0.5, p.y + p.h * 0.5);
    ctx.rotate(p.tilt + Math.sin(time * 2.2 + p.x * 0.01) * 0.014);

    if (p.style === 'plank') {
      // Suspended wooden theatre plank held by golden rigging cords
      ctx.strokeStyle = 'rgba(222, 182, 114, 0.36)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-p.w * 0.42, -p.h * 0.5);
      ctx.lineTo(-p.w * 0.42, -620);
      ctx.moveTo(p.w * 0.42, -p.h * 0.5);
      ctx.lineTo(p.w * 0.42, -620);
      ctx.stroke();

      ctx.fillStyle = '#4f2c27';
      ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
      ctx.fillStyle = '#d4a65e';
      ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, 4);
      ctx.strokeStyle = '#1b0d10';
      ctx.lineWidth = 2;
      ctx.strokeRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
    } else if (p.style === 'moon' || p.style === 'chandelier' || p.style === 'box') {
      // Falling theatrical cardboard/gilded set cutout platform for Act 3
      const baseColor = p.style === 'moon' ? '#e7d5b2' : p.style === 'chandelier' ? '#c89b52' : '#5e1a2b';
      const trimColor = p.style === 'moon' ? '#7a5c3a' : '#f7e0a8';
      ctx.fillStyle = baseColor;
      ctx.beginPath();
      ctx.roundRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h, 6);
      ctx.fill();
      ctx.fillStyle = trimColor;
      ctx.fillRect(-p.w * 0.48, -p.h * 0.5, p.w * 0.96, 4);
      ctx.strokeStyle = '#180c16';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h, 6);
      ctx.stroke();

      // Decorative paper-craft stitch marks along bottom
      ctx.strokeStyle = 'rgba(255, 245, 224, 0.45)';
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(-p.w * 0.42, 2);
      ctx.lineTo(p.w * 0.42, 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();
  }
}

/**
 * Renders foreground heavy velvet curtains & golden proscenium valance.
 */
export function renderTheatreCurtains(
  ctx: CanvasRenderingContext2D,
  curtainOpen: number,
  actNumber: 1 | 2 | 3,
  phase: BattlePhase
): void {
  // In Act 3 freefall & Climax, curtains are torn away!
  if (actNumber === 3 && (phase === 'act3' || phase === 'climax')) return;

  const openEased = Math.max(0, Math.min(1, curtainOpen));
  const panelWidth = STAGE_W * 0.54 * (1 - openEased * 0.86);

  // Left velvet curtain
  drawVelvetCurtainSide(ctx, 0, panelWidth, false);
  // Right velvet curtain
  drawVelvetCurtainSide(ctx, STAGE_W - panelWidth, panelWidth, true);

  // Top crimson velvet valance with golden tassels
  const valanceH = 38;
  ctx.fillStyle = '#4a0d1d';
  ctx.fillRect(0, 0, STAGE_W, valanceH);
  ctx.fillStyle = '#310713';
  for (let x = 0; x < STAGE_W; x += 64) {
    ctx.beginPath();
    ctx.arc(x + 32, valanceH, 32, 0, Math.PI, false);
    ctx.fill();
  }
  ctx.strokeStyle = '#d4aa60';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let x = 0; x < STAGE_W; x += 64) {
    ctx.arc(x + 32, valanceH, 32, 0.08 * Math.PI, 0.92 * Math.PI, false);
  }
  ctx.stroke();
}

function drawVelvetCurtainSide(
  ctx: CanvasRenderingContext2D,
  startX: number,
  width: number,
  isRight: boolean
): void {
  if (width <= 2) return;
  const grad = ctx.createLinearGradient(startX, 0, startX + width, 0);
  if (!isRight) {
    grad.addColorStop(0, '#360715');
    grad.addColorStop(0.6, '#621026');
    grad.addColorStop(0.92, '#7d1731');
    grad.addColorStop(1, '#320612');
  } else {
    grad.addColorStop(0, '#320612');
    grad.addColorStop(0.08, '#7d1731');
    grad.addColorStop(0.4, '#621026');
    grad.addColorStop(1, '#360715');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(startX, 0, width, STAGE_H);

  // Vertical pleat shadows
  const folds = Math.max(2, Math.floor(width / 46));
  for (let i = 1; i < folds; i++) {
    const fx = startX + (width / folds) * i;
    ctx.fillStyle = 'rgba(18, 2, 8, 0.34)';
    ctx.fillRect(fx - 6, 0, 12, STAGE_H);
    ctx.fillStyle = 'rgba(218, 92, 118, 0.12)';
    ctx.fillRect(fx + 6, 0, 5, STAGE_H);
  }

  // Golden braided inner hem
  const edgeX = isRight ? startX + 3 : startX + width - 3;
  ctx.strokeStyle = '#d8b068';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(edgeX, 0);
  ctx.lineTo(edgeX, STAGE_H);
  ctx.stroke();
}
