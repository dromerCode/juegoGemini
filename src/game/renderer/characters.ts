import { STAGE_W } from '../constants';
import type { BossState, Hazard, PlayerState } from '../types';
import type { VerletChain } from '../verlet';

export interface IrisRig {
  hairLeft: VerletChain;
  hairRight: VerletChain;
  ribbonTop: VerletChain;
  ribbonBottom: VerletChain;
  skirtBack: VerletChain;
}

/**
 * Renders IRIS: Clean, luminous anime vector character with smooth 60fps cel-shaded curves,
 * Verlet-simulated flowing hair/ribbons/skirt, expressive face, 3-hit light-ribbon slash arcs,
 * parry ward, and special attack radiance.
 */
export function renderIris(
  ctx: CanvasRenderingContext2D,
  player: PlayerState,
  rig: IrisRig,
  time: number,
  reduceFlashes: boolean
): void {
  const cx = player.x + player.w * 0.5;
  const bottomY = player.y + player.h;

  // 1. Dash / Special Afterimages
  for (const ghost of player.afterimages) {
    ctx.save();
    ctx.globalAlpha = ghost.alpha * 0.45;
    ctx.translate(ghost.x + player.w * 0.5, ghost.y + player.h);
    ctx.scale(ghost.facing * ghost.scaleX, ghost.scaleY);
    ctx.fillStyle = ghost.color;
    // Luminous anime silhouette
    ctx.beginPath();
    ctx.moveTo(0, -64);
    ctx.quadraticCurveTo(15, -52, 12, -32);
    ctx.lineTo(22, -8);
    ctx.lineTo(-20, -8);
    ctx.lineTo(-12, -34);
    ctx.quadraticCurveTo(-15, -52, 0, -64);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 2. Flowing luminous magical ribbons (Verlet chains) behind Iris
  drawLuminousRibbon(ctx, rig.ribbonBottom, '#6ee7ff', '#ffffff', 7.5, player.transformProgress);
  drawLuminousRibbon(ctx, rig.hairRight, '#263a72', '#648ce8', 8.5, 1);

  // Invulnerability blink
  const blinkAlpha = player.invulnTimer > 0 && Math.floor(time * 24) % 2 === 0 ? 0.45 : 1;

  ctx.save();
  ctx.globalAlpha = blinkAlpha;
  ctx.translate(cx, bottomY);

  // Subtle breathing + run bob + squash-and-stretch
  const speedRatio = Math.min(1, Math.abs(player.vx) / 360);
  const runBob = player.grounded ? Math.abs(Math.sin(player.runCycle)) * 4.5 * speedRatio : 0;
  const lean = (player.vx / 460) * 0.13;
  ctx.translate(0, -runBob);
  ctx.rotate(lean);
  ctx.scale(player.facing * player.scaleX * 1.18, player.scaleY * 1.18);

  // Ground contact glow beneath Iris
  if (player.grounded) {
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 28);
    glow.addColorStop(0, 'rgba(130, 232, 255, 0.34)');
    glow.addColorStop(1, 'rgba(130, 232, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(0, 2, 28, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Legs with crisp anime boots (synced to distance runCycle)
  const stride = player.grounded ? Math.sin(player.runCycle) * 11 * speedRatio : 7;
  const backLegAngle = player.grounded ? -stride * 0.04 : 0.22;
  const frontLegAngle = player.grounded ? stride * 0.04 : -0.18;

  // Back leg
  drawIrisLeg(ctx, -4, -22, backLegAngle, '#d9d8ea', '#27305c');
  // Front leg
  drawIrisLeg(ctx, 4, -22, frontLegAngle, '#f7f5fc', '#334282');

  // Pleated magical-girl skirt with Verlet hem sway
  const skirtSway = Math.max(-12, Math.min(12, (rig.skirtBack.nodes[rig.skirtBack.nodes.length - 1].x - cx) * player.facing * 0.35));
  const skirtGrad = ctx.createLinearGradient(0, -34, 0, -11);
  if (player.transformProgress > 0.5) {
    skirtGrad.addColorStop(0, '#eef7ff');
    skirtGrad.addColorStop(0.55, '#7cc6ff');
    skirtGrad.addColorStop(1, '#3c68c8');
  } else {
    skirtGrad.addColorStop(0, '#363b5c');
    skirtGrad.addColorStop(1, '#232742');
  }

  ctx.fillStyle = skirtGrad;
  ctx.beginPath();
  ctx.moveTo(-9, -33);
  ctx.lineTo(9, -33);
  ctx.quadraticCurveTo(18 + skirtSway * 0.3, -21, 22 + skirtSway * 0.4, -12);
  ctx.lineTo(8 + skirtSway * 0.2, -15);
  ctx.lineTo(0 + skirtSway * 0.2, -11);
  ctx.lineTo(-9 + skirtSway * 0.2, -15);
  ctx.lineTo(-22 + skirtSway * 0.5, -11);
  ctx.quadraticCurveTo(-18 + skirtSway * 0.3, -22, -9, -33);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#182144';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Golden star hem trim
  ctx.strokeStyle = '#ffe599';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-19 + skirtSway * 0.45, -14);
  ctx.quadraticCurveTo(0 + skirtSway * 0.2, -11, 19 + skirtSway * 0.35, -14);
  ctx.stroke();

  // Bodice / sailor-theatre blouse
  ctx.fillStyle = player.transformProgress > 0.5 ? '#fcfdff' : '#d8dce8';
  ctx.beginPath();
  ctx.moveTo(-8, -46);
  ctx.lineTo(8, -46);
  ctx.lineTo(9, -31);
  ctx.lineTo(-9, -31);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#1d274c';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Luminous golden chest bow / brooch
  ctx.fillStyle = '#ffd66b';
  ctx.beginPath();
  ctx.moveTo(2, -40);
  ctx.lineTo(10, -44);
  ctx.lineTo(10, -36);
  ctx.closePath();
  ctx.moveTo(2, -40);
  ctx.lineTo(-5, -44);
  ctx.lineTo(-5, -36);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#7bf0ff';
  ctx.beginPath();
  ctx.arc(2.5, -40, 3.2, 0, Math.PI * 2);
  ctx.fill();

  // Arm pose (attack windup/swing, parry guard, or dynamic run)
  let armAngle = 0.25 + Math.sin(player.runCycle) * 0.35 * speedRatio;
  if (player.attackTimer > 0) {
    const p = 1 - player.attackTimer / Math.max(0.01, player.attackDuration);
    armAngle = player.comboStep === 2 ? -1.4 + p * 2.6 : 1.1 - p * 2.5;
  } else if (player.parryTimer > 0) {
    armAngle = -0.65;
  } else if (player.specialTimer > 0) {
    armAngle = -1.45;
  }

  ctx.save();
  ctx.translate(4, -43);
  ctx.rotate(armAngle);
  ctx.strokeStyle = '#fff3e8';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(13, 3);
  ctx.stroke();
  // Luminous ribbon wand / baton in hand
  ctx.strokeStyle = '#ffe596';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(12, 3);
  ctx.lineTo(24, 1);
  ctx.stroke();
  ctx.restore();

  // Head (clean anime proportions, subtle warm skin & crisp dark linework)
  ctx.save();
  ctx.translate(1, -55);

  // Face silhouette
  ctx.fillStyle = '#fff2e6';
  ctx.beginPath();
  ctx.arc(0, 0, 11.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#241b35';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Expressive anime eye (blinks periodically, fierce during parry/combo)
  const blinking = Math.sin(time * 1.4) > 0.985 && player.attackTimer <= 0 && player.parryTimer <= 0;
  if (blinking) {
    ctx.strokeStyle = '#1f2854';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(2.5, 0);
    ctx.lineTo(8.5, 0);
    ctx.stroke();
  } else {
    // Eye white + sky-cyan anime iris + crisp catchlight
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(5.6, 0.2, 3.1, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2ea9f2';
    ctx.beginPath();
    ctx.ellipse(6.1, 0.5, 2.2, 3.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#14204a';
    ctx.beginPath();
    ctx.arc(6.3, 0.6, 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(5.4, -1.2, 1.1, 0, Math.PI * 2);
    ctx.fill();
    // Upper eyelash / determined brow
    ctx.strokeStyle = '#181e42';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(2.2, -3.2);
    ctx.lineTo(9.1, player.attackTimer > 0 || player.parryTimer > 0 ? -2.0 : -3.4);
    ctx.stroke();
  }

  // Anime bangs & crown hair (midnight sapphire with luminous cel highlight)
  ctx.fillStyle = '#283d78';
  ctx.beginPath();
  ctx.arc(-1, -2.5, 11.8, Math.PI * 0.85, Math.PI * 2.12);
  ctx.lineTo(11, 2);
  ctx.lineTo(6, -3);
  ctx.lineTo(2, 2);
  ctx.lineTo(-2, -3);
  ctx.lineTo(-7, 4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#152046';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Cel-shaded anime hair halo highlight
  ctx.strokeStyle = '#89c9ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(-1, -4, 8.5, Math.PI * 1.15, Math.PI * 1.82);
  ctx.stroke();

  // Golden star hair clip
  if (player.transformProgress > 0.3) {
    ctx.fillStyle = '#ffe27a';
    drawStar(ctx, -6, -7, 4.8, 2.1, 4);
  }

  ctx.restore(); // end head

  // Hit white flash overlay (fast direct ellipse flash without source-atop pipeline stall)
  if (player.flashTimer > 0 && !reduceFlashes) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.beginPath();
    ctx.ellipse(0, -34, 22, 34, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore(); // end Iris body transform

  // 3. Foreground flowing hair twin-tail & primary light ribbon (world coordinates)
  drawLuminousRibbon(ctx, rig.hairLeft, '#2d4486', '#84bfff', 7.5, 1);
  drawLuminousRibbon(ctx, rig.ribbonTop, '#fff4b8', '#7cf3ff', 6.2, player.transformProgress);

  // 4. 3-Hit Luminous Ribbon Slash Arcs!
  if (player.attackTimer > 0) {
    const progress = 1 - player.attackTimer / Math.max(0.01, player.attackDuration);
    if (progress >= 0.1 && progress <= 0.85) {
      renderIrisSlashArc(ctx, player, progress);
    }
  }

  // 5. Parry Luminous Ward (hexagonal crescent halo)
  if (player.parryTimer > 0 || player.parrySuccessTimer > 0) {
    renderParryWard(ctx, player, time, reduceFlashes);
  }

  // 6. Final Attack ("Lazo del Alba") dazzling light-ribbon storm
  if (player.specialTimer > 0) {
    renderSpecialBeam(ctx, player, time, reduceFlashes);
  }
}

function drawIrisLeg(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  sockColor: string,
  bootColor: string
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.strokeStyle = sockColor;
  ctx.lineWidth = 4.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 14);
  ctx.stroke();

  ctx.fillStyle = bootColor;
  ctx.beginPath();
  ctx.roundRect(-3.5, 11, 9, 10, 3);
  ctx.fill();
  ctx.restore();
}

function drawLuminousRibbon(
  ctx: CanvasRenderingContext2D,
  chain: VerletChain,
  outerColor: string,
  coreColor: string,
  baseWidth: number,
  alphaScale: number
): void {
  if (alphaScale <= 0.05 || chain.nodes.length < 2) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, alphaScale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 0; i < chain.nodes.length - 1; i++) {
    const a = chain.nodes[i];
    const b = chain.nodes[i + 1];
    const taper = 1 - i / chain.nodes.length;

    ctx.strokeStyle = outerColor;
    ctx.lineWidth = Math.max(1.5, baseWidth * taper);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();

    ctx.strokeStyle = coreColor;
    ctx.lineWidth = Math.max(0.8, baseWidth * 0.42 * taper);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.restore();
}

function renderIrisSlashArc(ctx: CanvasRenderingContext2D, player: PlayerState, progress: number): void {
  const cx = player.x + player.w * 0.5 + player.facing * 26;
  const cy = player.y + player.h * 0.44;
  const radius = player.comboStep === 3 ? 108 : player.comboStep === 2 ? 84 : 74;
  const fade = Math.sin(Math.min(1, progress / 0.85) * Math.PI);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(player.facing, 1);
  ctx.globalAlpha = Math.max(0, fade);

  const startA = player.comboStep === 2 ? 0.95 : -1.15;
  const endA = player.comboStep === 2 ? -1.15 : 1.05;
  const anticlockwise = player.comboStep === 2;

  // Outer luminous cyan-gold ribbon wave
  ctx.strokeStyle = player.comboStep === 3 ? '#ffe078' : '#7ae9ff';
  ctx.lineWidth = player.comboStep === 3 ? 18 * fade : 13 * fade;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, radius, startA, endA, anticlockwise);
  ctx.stroke();

  // Crisp pure white core
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = player.comboStep === 3 ? 7 * fade : 5 * fade;
  ctx.beginPath();
  ctx.arc(0, 0, radius - 3, startA * 0.9, endA * 0.9, anticlockwise);
  ctx.stroke();

  // Combo 3 extra double cross-ribbon ring
  if (player.comboStep === 3) {
    ctx.strokeStyle = 'rgba(124, 240, 255, 0.85)';
    ctx.lineWidth = 4 * fade;
    ctx.beginPath();
    ctx.ellipse(18, 0, radius * 1.15, 28, -0.18, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function renderParryWard(
  ctx: CanvasRenderingContext2D,
  player: PlayerState,
  time: number,
  reduceFlashes: boolean
): void {
  const cx = player.x + player.w * 0.5;
  const cy = player.y + player.h * 0.48;
  const isSuccess = player.parrySuccessTimer > 0;
  const r = isSuccess ? 68 : 48;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(time * 4.2);

  if (!reduceFlashes) {
    const glow = ctx.createRadialGradient(0, 0, 8, 0, 0, r + 14);
    glow.addColorStop(0, isSuccess ? 'rgba(255, 236, 150, 0.48)' : 'rgba(130, 238, 255, 0.26)');
    glow.addColorStop(1, 'rgba(130, 238, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, r + 14, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = isSuccess ? '#ffe680' : '#96f0ff';
  ctx.lineWidth = isSuccess ? 4.5 : 3;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();

  // Ornate ribbon compass points
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    drawStar(ctx, Math.cos(a) * r, Math.sin(a) * r, isSuccess ? 8 : 5, 2.2, 4);
  }
  ctx.restore();
}

function renderSpecialBeam(
  ctx: CanvasRenderingContext2D,
  player: PlayerState,
  time: number,
  reduceFlashes: boolean
): void {
  const cx = player.x + player.w * 0.5;
  const cy = player.y + player.h * 0.42;
  const intensity = Math.min(1, player.specialTimer / 0.25);

  ctx.save();
  ctx.globalAlpha = intensity * (reduceFlashes ? 0.55 : 0.92);
  // Sweeping twin ribbons of dawn light across the whole stage
  for (let i = -2; i <= 2; i++) {
    ctx.strokeStyle = i % 2 === 0 ? '#ffe794' : '#7ef2ff';
    ctx.lineWidth = i === 0 ? 18 : 9;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    const endX = cx + player.facing * STAGE_W;
    ctx.bezierCurveTo(
      cx + player.facing * 280,
      cy + Math.sin(time * 18 + i) * 95 + i * 32,
      cx + player.facing * 680,
      cy - Math.cos(time * 16 + i) * 110 + i * 24,
      endX,
      cy + i * 48
    );
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Renders LA MARIONETISTA: Stop-motion collage of torn paper, stitched velvet fabric,
 * brass safety pins, wooden crossbars, and cracked glossy porcelain mask animated at
 * stepped stop-motion keyframes (~8.5 FPS) to create striking contrast against Iris.
 */
export function renderMarionetista(
  ctx: CanvasRenderingContext2D,
  boss: BossState,
  actNumber: 1 | 2 | 3,
  beatPulse: number,
  reduceFlashes: boolean
): void {
  if (!boss.visible) return;

  // Deterministic stop-motion paper jitter based on quantized stopMotionPose
  const pose = boss.stopMotionPose;
  const jitterX = Math.sin(pose * 12.9898) * 2.2;
  const jitterY = Math.cos(pose * 78.233) * 2.4;
  const stepTilt = boss.tiltAngle + Math.sin(pose * 1.9) * 0.055;
  const beatScale = actNumber === 3 ? 1 + beatPulse * 0.065 : 1;

  const bx = boss.x + jitterX;
  const by = boss.y + jitterY;

  ctx.save();

  // 1. Taut Marionette Control Crossbar & Glowing Crimson-Gold Threads ascending to ceiling
  if (actNumber < 3 || boss.threads > 0) {
    const barY = by - 142;
    ctx.strokeStyle = boss.staggerTimer > 0 ? 'rgba(130, 232, 255, 0.35)' : 'rgba(232, 184, 108, 0.62)';
    ctx.lineWidth = 1.6;
    const threadOffsets = [-56, -24, 0, 24, 56];
    for (let i = 0; i < threadOffsets.length; i++) {
      const intact = i < boss.threads + 1;
      if (!intact) continue;
      ctx.beginPath();
      ctx.moveTo(bx + threadOffsets[i], -20);
      ctx.lineTo(bx + threadOffsets[i] * 0.85, barY);
      ctx.lineTo(bx + threadOffsets[i] * 0.65, by - 44);
      ctx.stroke();
    }

    // Wooden puppeteer crossbar (cruceta)
    ctx.save();
    ctx.translate(bx, barY);
    ctx.rotate(Math.sin(pose * 1.1) * 0.09);
    ctx.fillStyle = '#5e3927';
    ctx.strokeStyle = '#1d0e0a';
    ctx.lineWidth = 2.2;
    ctx.fillRect(-68, -6, 136, 12);
    ctx.strokeRect(-68, -6, 136, 12);
    ctx.fillStyle = '#d4a65e';
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.translate(bx, by);
  ctx.rotate(stepTilt);
  ctx.scale(beatScale, beatScale);

  // Stagger vulnerability aura
  if (boss.staggerTimer > 0) {
    ctx.strokeStyle = 'rgba(126, 238, 255, 0.72)';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, 96, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 2. Torn Collage Paper Skirt (layered newsprint, parchment & crimson velvet cutouts)
  const skirtSway = Math.sin(pose * 1.4) * 7;

  // Back parchment paper layer (irregular torn polygon)
  ctx.fillStyle = '#dfd0b8';
  ctx.strokeStyle = '#25171c';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-26, -12);
  ctx.lineTo(26, -12);
  ctx.lineTo(74 + skirtSway, 74);
  ctx.lineTo(42 + skirtSway, 88);
  ctx.lineTo(14 + skirtSway, 72);
  ctx.lineTo(-10 + skirtSway, 92);
  ctx.lineTo(-46 + skirtSway, 78);
  ctx.lineTo(-76 + skirtSway, 68);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Printed sheet-music / newspaper collage lines on paper skirt
  ctx.strokeStyle = 'rgba(65, 48, 38, 0.34)';
  ctx.lineWidth = 1.2;
  for (let row = 10; row <= 64; row += 13) {
    ctx.beginPath();
    ctx.moveTo(-42 + row * 0.2, row);
    ctx.lineTo(44 - row * 0.15, row + 3);
    ctx.stroke();
  }

  // Mid stitched crimson velvet patchwork apron
  ctx.fillStyle = '#6c1228';
  ctx.beginPath();
  ctx.moveTo(-22, -16);
  ctx.lineTo(22, -16);
  ctx.lineTo(48 + skirtSway * 0.6, 56);
  ctx.lineTo(0 + skirtSway * 0.4, 68);
  ctx.lineTo(-46 + skirtSway * 0.6, 52);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#1b0710';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Cross-stitch thread marks along the velvet hem
  ctx.strokeStyle = '#ead3a2';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.moveTo(-38 + skirtSway * 0.5, 45);
  ctx.lineTo(0 + skirtSway * 0.4, 58);
  ctx.lineTo(40 + skirtSway * 0.5, 48);
  ctx.stroke();
  ctx.setLineDash([]);

  // 3. Patchwork Corset Torso & Paper Ruffle Collar
  ctx.fillStyle = '#261423';
  ctx.beginPath();
  ctx.moveTo(-22, -52);
  ctx.lineTo(22, -52);
  ctx.lineTo(16, -12);
  ctx.lineTo(-16, -12);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#d4a65e';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Accordion folded paper neck ruff
  ctx.fillStyle = '#f2e8d7';
  ctx.beginPath();
  for (let i = -4; i <= 4; i++) {
    const rx = i * 9;
    const ry = -50 + (i % 2 === 0 ? 7 : -3);
    if (i === -4) ctx.moveTo(rx, ry);
    else ctx.lineTo(rx, ry);
  }
  ctx.lineTo(36, -60);
  ctx.lineTo(-36, -60);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#2c1e24';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // 4. Cracked Glossy Porcelain Theatre Mask Head (tilts in discrete stop-motion snaps)
  ctx.save();
  ctx.translate(0, -82);
  const maskTilt = Math.sin(pose * 0.85) * 0.14 + (boss.staggerTimer > 0 ? 0.25 : 0);
  ctx.rotate(maskTilt);

  // Dark theatrical hood / velvet bonnet behind mask
  ctx.fillStyle = '#1d0d1d';
  ctx.beginPath();
  ctx.arc(0, -4, 38, Math.PI * 0.85, Math.PI * 2.15);
  ctx.lineTo(32, 24);
  ctx.lineTo(-32, 24);
  ctx.closePath();
  ctx.fill();

  // Golden paper crown cutout
  ctx.fillStyle = '#d9ac5e';
  ctx.strokeStyle = '#29170f';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-24, -26);
  ctx.lineTo(-28, -50);
  ctx.lineTo(-10, -36);
  ctx.lineTo(0, -56);
  ctx.lineTo(10, -36);
  ctx.lineTo(28, -50);
  ctx.lineTo(24, -26);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Porcelain oval mask with subtle sheen
  const maskGrad = ctx.createRadialGradient(-8, -10, 4, 0, 0, 34);
  maskGrad.addColorStop(0, '#fffdf9');
  maskGrad.addColorStop(0.7, '#ece2d6');
  maskGrad.addColorStop(1, '#c6b4a4');
  ctx.fillStyle = maskGrad;
  ctx.beginPath();
  ctx.ellipse(0, 0, 27, 33, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#24141c';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Rosy painted theatrical cheeks
  ctx.fillStyle = 'rgba(186, 46, 74, 0.28)';
  ctx.beginPath();
  ctx.ellipse(-15, 7, 5.5, 3.5, 0, 0, Math.PI * 2);
  ctx.ellipse(15, 7, 5.5, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Hollow dark porcelain eye sockets with glowing red pinpricks / stitched button eye
  ctx.fillStyle = '#140912';
  ctx.beginPath();
  ctx.ellipse(-10.5, -4, 6.2, 5.2, -0.12, 0, Math.PI * 2);
  ctx.ellipse(10.5, -4, 6.2, 5.2, 0.12, 0, Math.PI * 2);
  ctx.fill();

  // Crimson button-thread gleam inside eyes
  const eyeColor = boss.staggerTimer > 0 ? '#78e8ff' : boss.expression === 'furious' ? '#ff4264' : '#f0b85d';
  ctx.fillStyle = eyeColor;
  ctx.beginPath();
  ctx.arc(-10.5, -4, 2.5, 0, Math.PI * 2);
  ctx.arc(10.5, -4, 2.5, 0, Math.PI * 2);
  ctx.fill();

  // Stitched smile / tragedy curve
  ctx.strokeStyle = '#241019';
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (boss.expression === 'furious' || boss.expression === 'cracked') {
    ctx.moveTo(-11, 16);
    ctx.quadraticCurveTo(0, 9, 11, 16);
  } else {
    ctx.moveTo(-11, 13);
    ctx.quadraticCurveTo(0, 22, 11, 13);
  }
  ctx.stroke();

  // Porcelain fracture lines increasing across Acts 1 -> 2 -> 3
  if (boss.maskCrackLevel >= 1 || actNumber >= 2) {
    ctx.strokeStyle = '#2a111a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(14, -28);
    ctx.lineTo(8, -14);
    ctx.lineTo(13, -4);
    ctx.stroke();
  }
  if (boss.maskCrackLevel >= 2 || actNumber >= 3) {
    ctx.strokeStyle = '#2a111a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-18, -22);
    ctx.lineTo(-10, -8);
    ctx.lineTo(-14, 10);
    ctx.lineTo(-4, 22);
    ctx.stroke();
  }
  ctx.restore(); // end mask head

  // Hit flash on boss when struck
  if (boss.hitFlashTimer > 0 && !reduceFlashes) {
    ctx.fillStyle = 'rgba(255, 250, 240, 0.62)';
    ctx.beginPath();
    ctx.ellipse(0, -18, 66, 98, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Renders all boss attacks & hazards with unmistakable visual telegraphs (red/gold sightlines,
 * spotlight beams, parry gleam rings) and stop-motion paper/porcelain craft.
 */
export function renderHazards(
  ctx: CanvasRenderingContext2D,
  hazards: Hazard[],
  time: number,
  reduceFlashes: boolean
): void {
  for (const h of hazards) {
    if (h.state === 'dying') continue;

    if (h.kind === 'giant_hand') {
      renderGiantHand(ctx, h, time, reduceFlashes);
    } else if (h.kind === 'scissors') {
      renderTailorScissors(ctx, h, time, reduceFlashes);
    } else if (h.kind === 'spotlight') {
      renderFallingSpotlight(ctx, h, time, reduceFlashes);
    } else if (h.kind === 'crowd_prop') {
      renderCrowdProp(ctx, h, time);
    } else if (h.kind === 'echo_puppet') {
      renderEchoPuppet(ctx, h, time);
    } else if (h.kind === 'rhythm_lance') {
      renderRhythmLance(ctx, h, time, reduceFlashes);
    } else if (h.kind === 'rhythm_orb') {
      renderRhythmOrb(ctx, h, time);
    } else if (h.kind === 'climax_thread') {
      renderClimaxThread(ctx, h, time);
    }
  }
}

function renderGiantHand(
  ctx: CanvasRenderingContext2D,
  h: Hazard,
  time: number,
  reduceFlashes: boolean
): void {
  const cx = h.x + h.w * 0.5;
  const cy = h.y + h.h * 0.5;

  // Telegraph danger zone & taut glowing puppet strings
  if (h.state === 'telegraph') {
    const progress = Math.min(1, h.timer / Math.max(0.01, h.telegraphDuration));
    ctx.save();
    ctx.strokeStyle = `rgba(244, 72, 98, ${(0.25 + progress * 0.65).toFixed(2)})`;
    ctx.fillStyle = `rgba(244, 72, 98, ${(0.08 + progress * 0.14).toFixed(2)})`;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([8, 6]);
    ctx.fillRect(h.targetX - h.w * 0.5, h.targetY - h.h * 0.5, h.w, h.h);
    ctx.strokeRect(h.targetX - h.w * 0.5, h.targetY - h.h * 0.5, h.w, h.h);
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Puppet strings above fingers
  ctx.strokeStyle = h.parryable ? 'rgba(255, 214, 114, 0.68)' : 'rgba(220, 180, 140, 0.35)';
  ctx.lineWidth = 1.6;
  for (let f = -2; f <= 2; f++) {
    ctx.beginPath();
    ctx.moveTo(cx + f * 18, 0);
    ctx.lineTo(cx + f * 15, cy - 22);
    ctx.stroke();
  }

  // Stop-motion articulated porcelain-and-wood giant hand
  const jitter = Math.sin(h.stopMotionFrame * 17.1) * 1.8;
  ctx.save();
  ctx.translate(cx + jitter, cy);
  ctx.rotate(h.angle);

  // Parryable golden rim halo when active
  if (h.state === 'active' && h.parryable && !reduceFlashes) {
    ctx.strokeStyle = 'rgba(255, 218, 120, 0.55)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(-45, -35, 90, 60, 16);
    ctx.stroke();
  }

  // Palm (glossy cracked porcelain)
  ctx.fillStyle = h.state === 'reflected' ? '#8bf2ff' : '#f1e6d8';
  ctx.strokeStyle = '#24131c';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.roundRect(-42, -32, 84, 54, 14);
  ctx.fill();
  ctx.stroke();

  // Jointed wooden wrist cuff
  ctx.fillStyle = '#6c1328';
  ctx.fillRect(-30, -48, 60, 18);
  ctx.strokeRect(-30, -48, 60, 18);

  // 4 jointed doll fingers pointing down/forward
  for (let i = 0; i < 4; i++) {
    const fx = -32 + i * 21;
    const curl = h.state === 'telegraph' ? -6 : 4;
    ctx.fillStyle = '#efe2d2';
    ctx.beginPath();
    ctx.roundRect(fx - 7, 16, 14, 34 + curl, 6);
    ctx.fill();
    ctx.stroke();
    // Wooden knuckle ball joint
    ctx.fillStyle = '#b98d59';
    ctx.beginPath();
    ctx.arc(fx, 28, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Parry glint star on palm during active strike
  if (h.state === 'active' && h.parryable) {
    ctx.fillStyle = '#ffe582';
    drawStar(ctx, 0, -4, 12 + Math.sin(time * 25) * 3, 4.5, 4);
  }
  ctx.restore();
}

function renderTailorScissors(
  ctx: CanvasRenderingContext2D,
  h: Hazard,
  time: number,
  reduceFlashes: boolean
): void {
  const cx = h.x + h.w * 0.5;
  const cy = h.y + h.h * 0.5;

  // Clear glowing sightline during telegraph!
  if (h.state === 'telegraph') {
    const prog = Math.min(1, h.timer / Math.max(0.01, h.telegraphDuration));
    ctx.save();
    ctx.strokeStyle = `rgba(255, 76, 108, ${(0.35 + prog * 0.6).toFixed(2)})`;
    ctx.lineWidth = 2 + prog * 3;
    ctx.setLineDash([14, 8]);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(h.targetX, h.targetY);
    ctx.stroke();
    ctx.setLineDash([]);
    // Warning glint at scissor hinge
    ctx.fillStyle = '#ffe484';
    drawStar(ctx, cx, cy, 16 * (1 - prog * 0.4), 5, 4);
    ctx.restore();
  }

  const snipAngle = h.state === 'active'
    ? 0.08 + Math.abs(Math.sin(h.stopMotionFrame * 2.2)) * 0.34
    : 0.42;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(h.angle);
  if (h.state === 'active' && h.parryable && !reduceFlashes) {
    ctx.fillStyle = 'rgba(255, 224, 116, 0.22)';
    ctx.beginPath();
    ctx.ellipse(12, 0, 56, 26, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Two silver-collage blades snapping open/shut
  for (const dir of [-1, 1]) {
    ctx.save();
    ctx.rotate(dir * snipAngle);
    ctx.fillStyle = h.state === 'reflected' ? '#8bf2ff' : '#dad5de';
    ctx.strokeStyle = '#1f121e';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-16, 0);
    ctx.lineTo(66, dir * -5);
    ctx.lineTo(14, dir * 13);
    ctx.lineTo(-22, dir * 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Brass scissor ring handle
    ctx.strokeStyle = '#d4a14d';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(-34, dir * 14, 15, 10, dir * 0.25, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Center brass rivet
  ctx.fillStyle = '#f8d47c';
  ctx.beginPath();
  ctx.arc(0, 0, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#241418';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  if (h.state === 'active' && h.parryable) {
    ctx.fillStyle = '#fff3b8';
    drawStar(ctx, 22, 0, 9 + Math.sin(time * 28) * 2.5, 3, 4);
  }
  ctx.restore();
}

function renderFallingSpotlight(
  ctx: CanvasRenderingContext2D,
  h: Hazard,
  time: number,
  reduceFlashes: boolean
): void {
  const cx = h.x + h.w * 0.5;
  const cy = h.y + h.h * 0.5;

  // Vertical warning light cone from lamp to stage floor during telegraph
  if (h.state === 'telegraph') {
    const prog = Math.min(1, h.timer / Math.max(0.01, h.telegraphDuration));
    const flicker = reduceFlashes ? 1 : (Math.sin(time * 38) > -0.2 ? 1 : 0.4);
    ctx.save();
    const beamGrad = ctx.createLinearGradient(cx, cy, cx, h.targetY);
    beamGrad.addColorStop(0, `rgba(255, 228, 130, ${(0.4 * prog * flicker).toFixed(2)})`);
    beamGrad.addColorStop(1, `rgba(255, 92, 92, ${(0.28 * prog * flicker).toFixed(2)})`);
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(cx - 18, cy + 16);
    ctx.lineTo(cx + 18, cy + 16);
    ctx.lineTo(cx + 46, h.targetY);
    ctx.lineTo(cx - 46, h.targetY);
    ctx.closePath();
    ctx.fill();

    // Floor impact marker ring
    ctx.strokeStyle = `rgba(255, 118, 108, ${(0.45 + prog * 0.5).toFixed(2)})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(cx, h.targetY, 42 * (1.15 - prog * 0.25), 9, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Brass theatre lamp housing
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(h.state === 'telegraph' ? Math.sin(time * 30) * 0.14 : h.angle);
  ctx.fillStyle = '#2c2026';
  ctx.strokeStyle = '#d4a65e';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(-22, -24, 44, 34, 6);
  ctx.fill();
  ctx.stroke();

  // Glowing glass lens
  ctx.fillStyle = h.state === 'reflected' ? '#8bf2ff' : '#fff0a8';
  ctx.beginPath();
  ctx.ellipse(0, 12, 18, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function renderCrowdProp(ctx: CanvasRenderingContext2D, h: Hazard, time: number): void {
  const cx = h.x + h.w * 0.5;
  const cy = h.y + h.h * 0.5;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(h.angle);

  // Subtle parryable golden ring around thrown audience objects
  ctx.strokeStyle = h.state === 'reflected' ? '#7ef0ff' : 'rgba(255, 214, 120, 0.72)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 22 + Math.sin(time * 16) * 2, 0, Math.PI * 2);
  ctx.stroke();

  if (h.propType === 'mask') {
    ctx.fillStyle = '#f2e8da';
    ctx.strokeStyle = '#24111b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 15, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1d0a14';
    ctx.beginPath();
    ctx.arc(-5, -3, 2.8, 0, Math.PI * 2);
    ctx.arc(5, -3, 2.8, 0, Math.PI * 2);
    ctx.fill();
  } else if (h.propType === 'fan') {
    ctx.fillStyle = '#a31c3c';
    ctx.strokeStyle = '#e7c074';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 14);
    ctx.arc(0, 14, 24, Math.PI * 1.18, Math.PI * 1.82);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Paper crimson theatre rose
    ctx.fillStyle = '#d1264b';
    ctx.strokeStyle = '#2a0814';
    ctx.lineWidth = 1.8;
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 7, Math.sin(a) * 7, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#f5d27b';
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Renders Act 2 Echo Puppet: A stitched paper-collage ragdoll copying Iris's recorded movements!
 */
function renderEchoPuppet(ctx: CanvasRenderingContext2D, h: Hazard, time: number): void {
  const cx = h.x + h.w * 0.5;
  const bottomY = h.y + h.h;
  const jitter = Math.sin(h.stopMotionFrame * 19.3) * 1.6;

  // Marionette thread holding the echo doll
  ctx.strokeStyle = 'rgba(244, 108, 128, 0.58)';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(cx, 0);
  ctx.lineTo(cx, h.y + 8);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.save();
  ctx.translate(cx + jitter, bottomY);
  const dir = h.vx < -10 ? -1 : 1;
  ctx.scale(dir, 1);

  const isTelegraph = h.state === 'telegraph';
  ctx.globalAlpha = isTelegraph ? 0.5 + Math.sin(time * 20) * 0.25 : 0.94;

  // Stitched kraft-paper dress copying Iris's silhouette
  ctx.fillStyle = (h.flashTimer ?? 0) > 0 ? '#ffffff' : '#cbb494';
  ctx.strokeStyle = '#28131d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-10, -46);
  ctx.lineTo(10, -46);
  ctx.lineTo(20, -10);
  ctx.lineTo(-20, -10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Button-eyed cloth doll head
  ctx.fillStyle = '#e8dac4';
  ctx.beginPath();
  ctx.arc(0, -54, 11.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cross-stitched crimson button eyes
  ctx.strokeStyle = '#c82042';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(2, -57);
  ctx.lineTo(7, -52);
  ctx.moveTo(7, -57);
  ctx.lineTo(2, -52);
  ctx.stroke();

  // Red yarn echo ribbon
  ctx.strokeStyle = '#e03556';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-8, -48);
  ctx.quadraticCurveTo(-24, -40 + Math.sin(time * 12) * 8, -36, -24);
  ctx.stroke();

  ctx.restore();
}

function renderRhythmLance(
  ctx: CanvasRenderingContext2D,
  h: Hazard,
  time: number,
  reduceFlashes: boolean
): void {
  const cx = h.x + h.w * 0.5;
  const cy = h.y + h.h * 0.5;

  if (h.state === 'telegraph') {
    const prog = Math.min(1, h.timer / Math.max(0.01, h.telegraphDuration));
    ctx.save();
    ctx.strokeStyle = `rgba(255, 212, 116, ${(0.35 + prog * 0.6).toFixed(2)})`;
    ctx.lineWidth = 2 + prog * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(h.targetX, h.targetY);
    ctx.stroke();
    // Converging beat ring
    ctx.strokeStyle = '#ff6b8b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 42 * (1 - prog * 0.65), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(h.angle);
  if (!reduceFlashes && h.state === 'active') {
    ctx.fillStyle = 'rgba(255, 213, 110, 0.24)';
    ctx.beginPath();
    ctx.ellipse(4, 0, 52, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = h.state === 'reflected' ? '#8bf2ff' : '#f7d37c';
  ctx.strokeStyle = '#2d0c1c';
  ctx.lineWidth = 2;
  // Golden sewing-needle lance
  ctx.beginPath();
  ctx.moveTo(46, 0);
  ctx.lineTo(-34, -8);
  ctx.lineTo(-44, 0);
  ctx.lineTo(-34, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Needle eye hole
  ctx.fillStyle = '#1b0915';
  ctx.beginPath();
  ctx.ellipse(-28, 0, 5, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();
  if (h.state === 'active') {
    ctx.fillStyle = '#ffffff';
    drawStar(ctx, 16, 0, 7 + Math.sin(time * 24) * 2, 2.5, 4);
  }
  ctx.restore();
}

function renderRhythmOrb(ctx: CanvasRenderingContext2D, h: Hazard, time: number): void {
  const cx = h.x + h.w * 0.5;
  const cy = h.y + h.h * 0.5;
  ctx.save();
  ctx.translate(cx, cy);
  const pulse = 1 + Math.sin(time * 18) * 0.12;
  ctx.scale(pulse, pulse);

  ctx.fillStyle = h.state === 'reflected' ? '#7df2ff' : '#ff4d72';
  ctx.beginPath();
  ctx.arc(0, 0, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffe294';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  drawStar(ctx, 0, 0, 8, 3, 4);
  ctx.restore();
}

function renderClimaxThread(ctx: CanvasRenderingContext2D, h: Hazard, time: number): void {
  const cx = h.x + h.w * 0.5;
  const cy = h.y + h.h * 0.5;
  ctx.save();
  // Taut luminous thread from boss to advancing needle point
  ctx.strokeStyle = '#ff4d6d';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(h.targetX, h.targetY);
  ctx.lineTo(cx, cy);
  ctx.stroke();

  ctx.strokeStyle = '#ffe999';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(h.targetX, h.targetY);
  ctx.lineTo(cx, cy);
  ctx.stroke();

  // Pulsing Parry Target Halo right on the tip!
  const ringR = 26 + Math.sin(time * 16) * 8;
  ctx.strokeStyle = '#ffe582';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  drawStar(ctx, cx, cy, 18, 6, 4);
  ctx.restore();
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outerR: number,
  innerR: number,
  points: number
): void {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / points;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}
