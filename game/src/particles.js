// Lantern sparks, coin glints, door dust and portal motes. One small pool,
// updated in cell coordinates so effects sit in the maze, not on the screen.

export class Particles {
  constructor() { this.pool = []; }

  burst(x, y, colour, count = 14, speed = 2.2, life = 0.7, size = 0.09) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const velocity = speed * (0.35 + Math.random() * 0.85);
      this.pool.push({
        x, y,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity - 0.6,
        life: life * (0.6 + Math.random() * 0.7),
        age: 0, colour, size: size * (0.6 + Math.random()),
      });
    }
    if (this.pool.length > 420) this.pool.splice(0, this.pool.length - 420);
  }

  trail(x, y, colour) {
    this.pool.push({
      x: x + (Math.random() - 0.5) * 0.3, y: y + (Math.random() - 0.5) * 0.3,
      vx: (Math.random() - 0.5) * 0.25, vy: -0.55 - Math.random() * 0.4,
      life: 0.55, age: 0, colour, size: 0.055,
    });
  }

  update(dt) {
    for (const p of this.pool) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 2.4 * dt;
      p.vy = p.vy * (1 - 2.4 * dt) - 0.35 * dt;
    }
    this.pool = this.pool.filter((p) => p.age < p.life);
  }

  draw(ctx, toScreen, cellSize) {
    for (const p of this.pool) {
      const fade = 1 - p.age / p.life;
      const { x, y } = toScreen(p.x, p.y);
      ctx.globalAlpha = fade * 0.9;
      ctx.fillStyle = p.colour;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(1, p.size * cellSize), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
