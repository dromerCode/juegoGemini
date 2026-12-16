export interface VerletNode {
  x: number;
  y: number;
  oldX: number;
  oldY: number;
}

/**
 * Lightweight Verlet chain used for Iris's flowing hair strands, luminous ribbon scarf,
 * and pleated skirt inertia without per-frame allocations.
 */
export class VerletChain {
  readonly nodes: VerletNode[];
  readonly segLength: number;
  readonly gravityY: number;
  readonly drag: number;
  readonly windX: number;

  constructor(
    count: number,
    segLength: number,
    startX: number,
    startY: number,
    options?: { gravityY?: number; drag?: number; windX?: number }
  ) {
    this.segLength = segLength;
    this.gravityY = options?.gravityY ?? 480;
    this.drag = options?.drag ?? 0.92;
    this.windX = options?.windX ?? 0;
    this.nodes = [];
    for (let i = 0; i < count; i++) {
      this.nodes.push({
        x: startX - i * segLength,
        y: startY,
        oldX: startX - i * segLength,
        oldY: startY,
      });
    }
  }

  snapTo(anchorX: number, anchorY: number, dirX: number): void {
    for (let i = 0; i < this.nodes.length; i++) {
      const nx = anchorX - dirX * i * this.segLength;
      const ny = anchorY + i * 2;
      this.nodes[i].x = nx;
      this.nodes[i].y = ny;
      this.nodes[i].oldX = nx;
      this.nodes[i].oldY = ny;
    }
  }

  update(
    anchorX: number,
    anchorY: number,
    dt: number,
    extraForceX = 0,
    extraForceY = 0
  ): void {
    const dtSq = dt * dt;
    const n0 = this.nodes[0];
    n0.x = anchorX;
    n0.y = anchorY;
    n0.oldX = anchorX;
    n0.oldY = anchorY;

    for (let i = 1; i < this.nodes.length; i++) {
      const node = this.nodes[i];
      const vx = (node.x - node.oldX) * this.drag;
      const vy = (node.y - node.oldY) * this.drag;
      node.oldX = node.x;
      node.oldY = node.y;
      node.x += vx + (this.windX + extraForceX) * dtSq;
      node.y += vy + (this.gravityY + extraForceY) * dtSq;
    }

    // Distance constraint relaxation (3 iterations keeps chains crisp & springy)
    for (let iter = 0; iter < 3; iter++) {
      this.nodes[0].x = anchorX;
      this.nodes[0].y = anchorY;
      for (let i = 1; i < this.nodes.length; i++) {
        const prev = this.nodes[i - 1];
        const curr = this.nodes[i];
        const dx = curr.x - prev.x;
        const dy = curr.y - prev.y;
        const dist = Math.hypot(dx, dy) || 0.0001;
        const diff = (dist - this.segLength) / dist;
        if (i === 1) {
          curr.x -= dx * diff;
          curr.y -= dy * diff;
        } else {
          prev.x += dx * diff * 0.25;
          prev.y += dy * diff * 0.25;
          curr.x -= dx * diff * 0.75;
          curr.y -= dy * diff * 0.75;
        }
      }
    }
  }
}
