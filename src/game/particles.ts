export type ParticleShape = 'spark' | 'circle' | 'paper' | 'petal' | 'ring' | 'thread' | 'star';

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ax: number;
  ay: number;
  size: number;
  endSize: number;
  life: number;
  maxLife: number;
  color: string;
  rotation: number;
  vRot: number;
  shape: ParticleShape;
  drag: number;
}

export interface FloatingNumber {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
  isParry: boolean;
}

/**
 * Zero-GC fixed-capacity ring-buffer particle & floating combat number manager.
 */
export class EffectsPool {
  readonly particles: Particle[];
  readonly numbers: FloatingNumber[];
  private pCursor = 0;
  private nCursor = 0;

  // Screen juice state (camera shake, zoom, flash, hitstop)
  trauma = 0;
  cameraZoom = 1;
  targetZoom = 1;
  cameraFocusX = 640;
  cameraFocusY = 360;
  flashAlpha = 0;
  flashColor = '#ffffff';
  hitstopTimer = 0;
  timeScale = 1;

  constructor(particleCapacity = 480, numberCapacity = 40) {
    this.particles = Array.from({ length: particleCapacity }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      ax: 0,
      ay: 0,
      size: 4,
      endSize: 0,
      life: 0,
      maxLife: 1,
      color: '#ffffff',
      rotation: 0,
      vRot: 0,
      shape: 'circle',
      drag: 0.96,
    }));

    this.numbers = Array.from({ length: numberCapacity }, () => ({
      active: false,
      x: 0,
      y: 0,
      vy: 0,
      text: '',
      color: '#fff6d6',
      scale: 1,
      life: 0,
      maxLife: 0.75,
      isParry: false,
    }));
  }

  reset(): void {
    for (let i = 0; i < this.particles.length; i++) {
      this.particles[i].active = false;
    }
    for (let i = 0; i < this.numbers.length; i++) {
      this.numbers[i].active = false;
    }
    this.trauma = 0;
    this.cameraZoom = 1;
    this.targetZoom = 1;
    this.flashAlpha = 0;
    this.hitstopTimer = 0;
    this.timeScale = 1;
  }

  addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  triggerFlash(color: string, alpha: number, reduceFlashes: boolean): void {
    const capped = reduceFlashes ? alpha * 0.22 : alpha;
    if (capped > this.flashAlpha) {
      this.flashAlpha = capped;
      this.flashColor = color;
    }
  }

  triggerHitstop(seconds: number): void {
    if (seconds > this.hitstopTimer) {
      this.hitstopTimer = seconds;
    }
  }

  triggerZoomPulse(zoom: number, focusX: number, focusY: number): void {
    this.targetZoom = Math.max(this.targetZoom, zoom);
    this.cameraFocusX = focusX;
    this.cameraFocusY = focusY;
  }

  spawnParticle(cfg: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    ax?: number;
    ay?: number;
    size: number;
    endSize?: number;
    life: number;
    color: string;
    shape?: ParticleShape;
    rotation?: number;
    vRot?: number;
    drag?: number;
  }): void {
    const p = this.particles[this.pCursor];
    this.pCursor = (this.pCursor + 1) % this.particles.length;
    p.active = true;
    p.x = cfg.x;
    p.y = cfg.y;
    p.vx = cfg.vx;
    p.vy = cfg.vy;
    p.ax = cfg.ax ?? 0;
    p.ay = cfg.ay ?? 0;
    p.size = cfg.size;
    p.endSize = cfg.endSize ?? 0;
    p.life = cfg.life;
    p.maxLife = cfg.life;
    p.color = cfg.color;
    p.shape = cfg.shape ?? 'circle';
    p.rotation = cfg.rotation ?? Math.random() * Math.PI * 2;
    p.vRot = cfg.vRot ?? (Math.random() - 0.5) * 8;
    p.drag = cfg.drag ?? 0.96;
  }

  spawnBurst(
    x: number,
    y: number,
    count: number,
    color: string,
    speedMin: number,
    speedMax: number,
    shape: ParticleShape = 'spark',
    size = 6
  ): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const speed = speedMin + Math.random() * (speedMax - speedMin);
      this.spawnParticle({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        ay: shape === 'paper' || shape === 'petal' ? 240 : 120,
        size: size * (0.7 + Math.random() * 0.6),
        endSize: 0.5,
        life: 0.28 + Math.random() * 0.36,
        color,
        shape,
        drag: shape === 'paper' ? 0.92 : 0.95,
      });
    }
  }

  spawnRing(x: number, y: number, color: string, startSize = 18, endSize = 120, life = 0.28): void {
    this.spawnParticle({
      x,
      y,
      vx: 0,
      vy: 0,
      size: startSize,
      endSize,
      life,
      color,
      shape: 'ring',
      vRot: 0,
      drag: 1,
    });
  }

  spawnDamageNumber(
    x: number,
    y: number,
    text: string,
    color = '#fff4d2',
    scale = 1,
    isParry = false
  ): void {
    const n = this.numbers[this.nCursor];
    this.nCursor = (this.nCursor + 1) % this.numbers.length;
    n.active = true;
    n.x = x + (Math.random() - 0.5) * 24;
    n.y = y;
    n.vy = isParry ? -115 : -82;
    n.text = text;
    n.color = color;
    n.scale = scale;
    n.life = isParry ? 0.92 : 0.72;
    n.maxLife = n.life;
    n.isParry = isParry;
  }

  updateRealTime(dt: number): void {
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
    }
    this.trauma = Math.max(0, this.trauma - dt * 2.15);
    this.flashAlpha = Math.max(0, this.flashAlpha - dt * 3.6);

    // Smooth camera zoom easing back to 1
    this.targetZoom += (1 - this.targetZoom) * Math.min(1, dt * 4.5);
    this.cameraZoom += (this.targetZoom - this.cameraZoom) * Math.min(1, dt * 14);
  }

  updateParticles(dt: number): void {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      const dragFactor = Math.pow(p.drag, dt * 60);
      p.vx = (p.vx + p.ax * dt) * dragFactor;
      p.vy = (p.vy + p.ay * dt) * dragFactor;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.vRot * dt;
    }

    for (let i = 0; i < this.numbers.length; i++) {
      const n = this.numbers[i];
      if (!n.active) continue;
      n.life -= dt;
      if (n.life <= 0) {
        n.active = false;
        continue;
      }
      n.y += n.vy * dt;
      n.vy *= Math.pow(0.92, dt * 60);
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      const t = 1 - p.life / p.maxLife;
      const alpha = Math.max(0, 1 - t * t);
      const sz = p.size + (p.endSize - p.size) * t;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);

      if (p.shape === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.5, 5 * (1 - t));
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(1, sz), 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.shape === 'spark') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(sz * 1.9, 0);
        ctx.lineTo(0, sz * 0.45);
        ctx.lineTo(-sz * 1.2, 0);
        ctx.lineTo(0, -sz * 0.45);
        ctx.closePath();
        ctx.fill();
      } else if (p.shape === 'paper') {
        ctx.fillStyle = p.color;
        ctx.fillRect(-sz, -sz * 0.65, sz * 2, sz * 1.3);
        ctx.strokeStyle = 'rgba(30, 18, 28, 0.35)';
        ctx.lineWidth = 1;
        ctx.strokeRect(-sz, -sz * 0.65, sz * 2, sz * 1.3);
      } else if (p.shape === 'petal') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, sz * 1.15, sz * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'thread') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-sz * 2.2, -sz * 0.4);
        ctx.quadraticCurveTo(0, sz * 0.9, sz * 2.2, -sz * 0.3);
        ctx.stroke();
      } else if (p.shape === 'star') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        for (let s = 0; s < 4; s++) {
          const a = (s * Math.PI) / 2;
          ctx.lineTo(Math.cos(a) * sz * 1.6, Math.sin(a) * sz * 1.6);
          ctx.lineTo(Math.cos(a + Math.PI / 4) * sz * 0.45, Math.sin(a + Math.PI / 4) * sz * 0.45);
        }
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(0.5, sz), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Floating damage & parry numbers
    for (let i = 0; i < this.numbers.length; i++) {
      const n = this.numbers[i];
      if (!n.active) continue;
      const t = 1 - n.life / n.maxLife;
      const alpha = t < 0.7 ? 1 : (1 - t) / 0.3;
      const pop = t < 0.14 ? 0.7 + (t / 0.14) * 0.48 : 1.18 - Math.min(0.18, (t - 0.14) * 0.6);

      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.translate(n.x, n.y);
      ctx.scale(n.scale * pop, n.scale * pop);
      ctx.font = n.isParry
        ? '700 26px "Cormorant Garamond", Georgia, serif'
        : '700 22px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(11, 7, 16, 0.92)';
      ctx.strokeText(n.text, 0, 0);
      ctx.fillStyle = n.color;
      ctx.fillText(n.text, 0, 0);
      ctx.restore();
    }
  }
}
