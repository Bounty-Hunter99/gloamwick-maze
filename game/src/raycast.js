// The Lantern View: a first-person raycast of the same maze the keeper
// walks top-down. Cast one ray per screen column through the cell walls,
// shade by distance and lantern oil, then hang the exit portal, keys,
// wraiths and rune portals in the corridor as sprites. Press V to blow
// it up over the maze; the side panel always carries the small version.

import { roundRect } from './render.js';

const FOV = Math.PI / 2.6;

// March a ray cell by cell; a wall stops it at the boundary it crosses.
export function castRay(level, px, py, angle) {
  const { maze } = level;
  const dx = Math.cos(angle), dy = Math.sin(angle);
  let cx = Math.floor(px), cy = Math.floor(py);
  const stepX = dx > 0 ? 1 : -1, stepY = dy > 0 ? 1 : -1;
  const tDeltaX = Math.abs(1 / (dx || 1e-9)), tDeltaY = Math.abs(1 / (dy || 1e-9));
  let tMaxX = dx === 0 ? Infinity : ((dx > 0 ? cx + 1 - px : px - cx) * tDeltaX);
  let tMaxY = dy === 0 ? Infinity : ((dy > 0 ? cy + 1 - py : py - cy) * tDeltaY);
  let side = 0, dist = 0;
  for (let i = 0; i < 64; i++) {
    const cell = maze.cells[cy * maze.cols + cx];
    if (!cell) break;
    if (tMaxX < tMaxY) {
      const wall = dx > 0 ? cell.walls[1] : cell.walls[3];
      dist = tMaxX; side = 0;
      if (wall) return { dist, side, hit: py + dy * dist };
      cx += stepX; tMaxX += tDeltaX;
    } else {
      const wall = dy > 0 ? cell.walls[2] : cell.walls[0];
      dist = tMaxY; side = 1;
      if (wall) return { dist, side, hit: py + dy * dist };
      cy += stepY; tMaxY += tDeltaY;
    }
    if (cx < 0 || cy < 0 || cx >= maze.cols || cy >= maze.rows) break;
  }
  return { dist: Math.max(dist, 0.01), side };
}

function shade(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) * factor);
  const g = Math.min(255, ((n >> 8) & 255) * factor);
  const b = Math.min(255, (n & 255) * factor);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

export function drawLanternView(ctx, game, box, time) {
  const { level, player } = game;
  const pal = level.spec.palette;
  ctx.save();
  roundRect(ctx, box.x, box.y, box.w, box.h, 10);
  ctx.clip();
  // Ceiling and floor fall away into the dark.
  const sky = ctx.createLinearGradient(0, box.y, 0, box.y + box.h / 2);
  sky.addColorStop(0, '#05070c'); sky.addColorStop(1, shade(pal.floorB, 0.8));
  ctx.fillStyle = sky;
  ctx.fillRect(box.x, box.y, box.w, box.h / 2);
  const floor = ctx.createLinearGradient(0, box.y + box.h / 2, 0, box.y + box.h);
  floor.addColorStop(0, shade(pal.floorA, 0.7)); floor.addColorStop(1, '#03050a');
  ctx.fillStyle = floor;
  ctx.fillRect(box.x, box.y + box.h / 2, box.w, box.h / 2);

  const facing = Math.atan2(player.facing.dy, player.facing.dx);
  const px = player.px + 0.5, py = player.py + 0.5;
  const cols = Math.floor(box.w / 3);
  const depths = [];
  for (let i = 0; i < cols; i++) {
    const angle = facing - FOV / 2 + (i / cols) * FOV;
    const hit = castRay(level, px, py, angle);
    const corrected = Math.max(0.05, hit.dist * Math.cos(angle - facing));
    depths.push(corrected);
    const wallH = Math.min(box.h * 1.6, box.h / corrected);
    const light = Math.max(0.12, 1.15 - corrected / (game.sightRadius + 2.5));
    ctx.fillStyle = shade(hit.side ? pal.wall : pal.wallTop, light * (hit.side ? 0.75 : 1));
    ctx.fillRect(box.x + (i / cols) * box.w, box.y + (box.h - wallH) / 2, box.w / cols + 1, wallH);
    // Torch-bright cap line so corridor depth reads at thumbnail size.
    ctx.fillStyle = shade(pal.accent, light * 0.55);
    ctx.fillRect(box.x + (i / cols) * box.w, box.y + (box.h - wallH) / 2, box.w / cols + 1, Math.max(1.5, wallH * 0.03));
    // Brick seams along the wall face.
    const frac = ((hit.hit ?? 0) % 0.5 + 0.5) % 0.5;
    if (frac < 0.035) {
      ctx.fillStyle = `rgba(0,0,0,${0.35 * light})`;
      ctx.fillRect(box.x + (i / cols) * box.w, box.y + (box.h - wallH) / 2, box.w / cols + 1, wallH);
    }
    ctx.fillStyle = `rgba(0,0,0,${0.22 * light})`;
    for (const band of [0.33, 0.66]) {
      ctx.fillRect(box.x + (i / cols) * box.w, box.y + (box.h - wallH) / 2 + wallH * band, box.w / cols + 1, Math.max(1, wallH * 0.015));
    }
  }

  drawSprites(ctx, game, box, facing, px, py, depths, time);

  // Lantern vignette: the keeper's own light pool.
  const glow = ctx.createRadialGradient(box.x + box.w / 2, box.y + box.h * 0.62, 8, box.x + box.w / 2, box.y + box.h * 0.62, box.w * 0.62);
  glow.addColorStop(0, 'rgba(255,217,138,0.20)');
  glow.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = glow;
  ctx.fillRect(box.x, box.y, box.w, box.h);
  ctx.restore();

  roundRect(ctx, box.x, box.y, box.w, box.h, 10);
  ctx.strokeStyle = 'rgba(255,217,138,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = 'rgba(5,8,13,0.72)';
  roundRect(ctx, box.x + 8, box.y + 8, 196, 24, 12);
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('LANTERN VIEW · FIRST-PERSON', box.x + 18, box.y + 21);
}

function drawSprites(ctx, game, box, facing, px, py, depths, time) {
  const { level } = game;
  const pal = level.spec.palette;
  const sprites = [
    { x: level.exit.x + 0.5, y: level.exit.y + 0.5, kind: 'exit', colour: pal.accent, scale: 1.15 },
    ...level.keys.filter((k) => !k.taken).map((k) => ({ x: k.x + 0.5, y: k.y + 0.5, kind: 'key', colour: k.colour, scale: 0.55 })),
    ...(level.portals || []).map((p) => ({ x: p.x + 0.5, y: p.y + 0.5, kind: 'portal', colour: '#b89ae8', scale: 0.95 })),
    ...level.wraiths.map((w) => ({ x: w.px + 0.5, y: w.py + 0.5, kind: w.boss ? 'boss' : 'wraith', colour: '#a884e0', scale: w.boss ? 1.7 : 0.95 })),
  ];
  const projected = [];
  for (const s of sprites) {
    const dx = s.x - px, dy = s.y - py;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.4 || dist > 14) continue;
    let rel = Math.atan2(dy, dx) - facing;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    if (Math.abs(rel) > FOV / 2 + 0.25) continue;
    const screenX = box.x + box.w * (0.5 + rel / FOV);
    const col = Math.max(0, Math.min(depths.length - 1, Math.floor((screenX - box.x) / box.w * depths.length)));
    if (dist > depths[col] + 0.4) continue; // hidden behind the wall
    projected.push({ ...s, dist, screenX });
  }
  projected.sort((a, b) => b.dist - a.dist);
  for (const s of projected) {
    const size = Math.min(box.h * 1.25, (box.h / s.dist) * s.scale);
    const cx = s.screenX, cy = box.y + box.h / 2 + size * 0.08;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.shadowColor = s.colour;
    ctx.shadowBlur = 18;
    if (s.kind === 'exit' || s.kind === 'portal') {
      const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, size * 0.5);
      grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.4, s.colour); grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.ellipse(0, 0, size * 0.3, size * 0.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.5, size * 0.03);
      ctx.beginPath(); ctx.ellipse(0, 0, size * 0.26, size * 0.46, 0, 0, Math.PI * 2); ctx.stroke();
      if (s.kind === 'exit') {
        ctx.fillStyle = '#ffffff';
        ctx.font = `800 ${Math.max(9, size * 0.16)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('EXIT', 0, -size * 0.62);
      }
    } else if (s.kind === 'key') {
      ctx.strokeStyle = s.colour; ctx.lineWidth = Math.max(2, size * 0.09);
      ctx.beginPath(); ctx.arc(-size * 0.14, 0, size * 0.2, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(size * 0.04, 0); ctx.lineTo(size * 0.42, 0);
      ctx.moveTo(size * 0.42, 0); ctx.lineTo(size * 0.42, size * 0.22);
      ctx.stroke();
    } else {
      // Wraith / Warden silhouette with burning eyes.
      ctx.fillStyle = s.kind === 'boss' ? 'rgba(70,32,120,0.96)' : 'rgba(96,64,160,0.92)';
      const bob = Math.sin(time * 4 + s.x) * size * 0.03;
      ctx.translate(0, bob);
      ctx.beginPath();
      ctx.moveTo(-size * 0.32, size * 0.48);
      ctx.quadraticCurveTo(-size * 0.42, -size * 0.42, 0, -size * 0.5);
      ctx.quadraticCurveTo(size * 0.42, -size * 0.42, size * 0.32, size * 0.48);
      ctx.quadraticCurveTo(0, size * 0.34, -size * 0.32, size * 0.48);
      ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ffdf6b';
      for (const ex of [-0.14, 0.14]) {
        ctx.beginPath(); ctx.ellipse(size * ex, -size * 0.16, size * 0.055, size * 0.1, 0, 0, Math.PI * 2); ctx.fill();
      }
      if (s.kind === 'boss') {
        ctx.fillStyle = '#f2c14e';
        ctx.beginPath();
        ctx.moveTo(-size * 0.24, -size * 0.44);
        ctx.lineTo(-size * 0.24, -size * 0.66); ctx.lineTo(-size * 0.08, -size * 0.5);
        ctx.lineTo(0, -size * 0.72); ctx.lineTo(size * 0.08, -size * 0.5);
        ctx.lineTo(size * 0.24, -size * 0.66); ctx.lineTo(size * 0.24, -size * 0.44);
        ctx.closePath(); ctx.fill();
      }
    }
    ctx.restore();
  }
}
