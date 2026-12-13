// The maze itself, drawn in layers: stone floor, treasure, locked doors,
// the exit portal, wraiths, the lantern keeper, then fog over everything
// the lantern has not reached. Explored cells stay dimly remembered;
// unexplored ones are near-black silhouettes, so the maze reads at a glance
// while the map still has to be earned by walking it.

import { MAZE_BOX } from './config.js';
import { cellIndex } from './maze-gen.js';
import { tileHash } from './rng.js';

export function mazeGeometry(level) {
  const { cols, rows } = level.maze;
  const cell = Math.min(MAZE_BOX.w / cols, MAZE_BOX.h / rows);
  const ox = MAZE_BOX.x + (MAZE_BOX.w - cell * cols) / 2;
  const oy = MAZE_BOX.y + (MAZE_BOX.h - cell * rows) / 2;
  return {
    cell, ox, oy,
    toScreen: (cx, cy) => ({ x: ox + (cx + 0.5) * cell, y: oy + (cy + 0.5) * cell }),
    cellAt: (sx, sy) => ({ x: Math.floor((sx - ox) / cell), y: Math.floor((sy - oy) / cell) }),
  };
}

function lightAt(game, x, y) {
  const dx = x - game.player.px, dy = y - game.player.py;
  const dist = Math.hypot(dx, dy);
  const sight = game.sightRadius;
  if (dist <= sight) return 1 - 0.32 * (dist / sight) ** 2;
  return game.explored.has(cellIndex(game.level.maze.cols, x, y)) ? 0.74 : 0.3;
}

export function drawMaze(ctx, game, time) {
  const { level } = game;
  const pal = level.spec.palette;
  const geo = mazeGeometry(level);
  const { cell } = geo;

  ctx.save();
  roundRect(ctx, MAZE_BOX.x - 6, MAZE_BOX.y - 6, MAZE_BOX.w + 12, MAZE_BOX.h + 12, 14);
  ctx.fillStyle = '#0b0f16';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.clip();

  drawFloor(ctx, game, geo, pal);
  drawTrail(ctx, game, geo);
  drawPathPreview(ctx, game, geo);
  drawPortals(ctx, game, geo, time);
  drawTraps(ctx, game, geo, time);
  drawItems(ctx, game, geo, time);
  drawGhost(ctx, game, geo, time);
  drawWalls(ctx, game, geo, pal);
  for (const wraith of level.wraiths) drawWraith(ctx, game, geo, wraith, time);
  drawPlayer(ctx, game, geo, pal, time);
  drawExit(ctx, game, geo, pal, time);
  drawDoors(ctx, game, geo);
  game.particles.draw(ctx, geo.toScreen, cell);
  drawLanternGlow(ctx, game, geo, pal, time);
  drawCompass(ctx, game, geo, pal);
  ctx.restore();
  return geo;
}

function drawFloor(ctx, game, geo, pal) {
  const { maze } = game.level;
  for (const c of maze.cells) {
    const light = lightAt(game, c.x, c.y);
    const x = geo.ox + c.x * geo.cell, y = geo.oy + c.y * geo.cell;
    ctx.fillStyle = (c.x + c.y) % 2 ? pal.floorA : pal.floorB;
    ctx.fillRect(x, y, geo.cell + 1, geo.cell + 1);
    if (light > 0.3 && tileHash(c.x, c.y, game.level.levelIndex) > 0.72) {
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.beginPath();
      ctx.arc(x + geo.cell * (0.25 + tileHash(c.x, c.y, 7) * 0.5), y + geo.cell * (0.25 + tileHash(c.y, c.x, 9) * 0.5), geo.cell * 0.07, 0, Math.PI * 2);
      ctx.fill();
    }
    if (light > 0.55 && tileHash(c.x, c.y, game.level.levelIndex + 31) > 0.86) {
      ctx.strokeStyle = pal.accent; ctx.globalAlpha = 0.35; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(x + geo.cell/2, y + geo.cell/2, geo.cell*0.3, 0, Math.PI*2); ctx.stroke();
      ctx.beginPath(); ctx.arc(x + geo.cell/2, y + geo.cell/2, geo.cell*0.18, 0, Math.PI*2); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = pal.fog;
    ctx.globalAlpha = 1 - light;
    ctx.fillRect(x, y, geo.cell + 1, geo.cell + 1);
    ctx.globalAlpha = 1;
  }
}

function drawWalls(ctx, game, geo, pal) {
  const { maze } = game.level;
  ctx.lineCap = 'round';
  for (const pass of [{ width: 0.52, colour: '#0a0d12', dy: 0.05 }, { width: 0.42, colour: pal.wall, dy: 0 }, { width: 0.2, colour: pal.wallTop, dy: -0.07 }]) {
    ctx.strokeStyle = pass.colour;
    ctx.lineWidth = Math.max(2, geo.cell * pass.width);
    for (const c of maze.cells) {
      const light = Math.max(lightAt(game, c.x, c.y), 0.12);
      ctx.globalAlpha = pass.colour === '#0a0d12' ? Math.min(1, light + 0.25) : light;
      const x = geo.ox + c.x * geo.cell, y = geo.oy + c.y * geo.cell + pass.dy * geo.cell;
      ctx.beginPath();
      if (c.walls[0]) { ctx.moveTo(x, y); ctx.lineTo(x + geo.cell, y); }
      if (c.walls[3]) { ctx.moveTo(x, y); ctx.lineTo(x, y + geo.cell); }
      if (c.x === maze.cols - 1 && c.walls[1]) { ctx.moveTo(x + geo.cell, y); ctx.lineTo(x + geo.cell, y + geo.cell); }
      if (c.y === maze.rows - 1 && c.walls[2]) { ctx.moveTo(x, y + geo.cell); ctx.lineTo(x + geo.cell, y + geo.cell); }
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  // Brick joints + rivets so walls read as built stone, not flat lines.
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = Math.max(1, geo.cell*0.045);
  ctx.fillStyle = 'rgba(255,233,168,0.8)';
  for (const c of maze.cells) {
    const light = lightAt(game, c.x, c.y); if (light < 0.45) continue;
    const x = geo.ox + c.x*geo.cell, y = geo.oy + c.y*geo.cell;
    ctx.globalAlpha = light*0.8; ctx.beginPath();
    if (c.walls[0]) { ctx.moveTo(x+geo.cell*0.5, y-geo.cell*0.14); ctx.lineTo(x+geo.cell*0.5, y+geo.cell*0.14); }
    if (c.walls[3]) { ctx.moveTo(x-geo.cell*0.14, y+geo.cell*0.5); ctx.lineTo(x+geo.cell*0.14, y+geo.cell*0.5); }
    ctx.stroke();
    if ((c.x*3+c.y*5)%7===0 && c.walls[0]) { ctx.beginPath(); ctx.arc(x+geo.cell*0.5, y-geo.cell*0.07, Math.max(1.2,geo.cell*0.045),0,Math.PI*2); ctx.fill(); }
  }
  ctx.globalAlpha = 1;
}

function seen(game, x, y) {
  return lightAt(game, x, y) > 0.2;
}

function drawItems(ctx, game, geo, time) {
  for (const item of game.level.items) {
    if (item.taken || !seen(game, item.x, item.y)) continue;
    const { x, y } = geo.toScreen(item.x, item.y);
    const s = geo.cell;
    const bob = Math.sin(time * 3 + item.x * 1.3 + item.y) * s * 0.05;
    ctx.save();
    ctx.translate(x, y + bob);
    if (item.kind === 'coin') drawCoin(ctx, s, time + item.x);
    else if (item.kind === 'gem') drawGem(ctx, s);
    else if (item.kind === 'heart') drawHeart(ctx, s);
    else if (item.kind === 'oil') drawOilFlask(ctx, s);
    else if (item.kind === 'scroll') drawScroll(ctx, s);
    ctx.restore();
  }
  for (const key of game.level.keys) {
    if (key.taken || !seen(game, key.x, key.y)) continue;
    const { x, y } = geo.toScreen(key.x, key.y);
    const pulse = 1 + Math.sin(time * 4) * 0.12;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(pulse, pulse);
    ctx.shadowColor = key.colour;
    ctx.shadowBlur = 14;
    drawKeyShape(ctx, geo.cell, key.colour, key.dark);
    ctx.restore();
  }
}

export function drawKeyShape(ctx, s, colour, dark) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = Math.max(2.4, s * 0.11);
  ctx.beginPath();
  ctx.arc(-s * 0.16, 0, s * 0.17, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(s * 0.34, 0);
  ctx.moveTo(s * 0.22, 0); ctx.lineTo(s * 0.22, s * 0.16);
  ctx.moveTo(s * 0.34, 0); ctx.lineTo(s * 0.34, s * 0.2);
  ctx.stroke();
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.arc(-s * 0.16, 0, s * 0.06, 0, Math.PI * 2);
  ctx.fill();
}

function drawCoin(ctx, s, time) {
  const squash = Math.abs(Math.cos(time * 2.6)) * 0.75 + 0.25;
  ctx.fillStyle = '#f2c14e';
  ctx.strokeStyle = '#8a6414';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, 0, s * 0.2 * squash, s * 0.2, 0, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.ellipse(-s * 0.05 * squash, -s * 0.06, s * 0.07 * squash, s * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawGem(ctx, s) {
  ctx.fillStyle = '#4ee8d8';
  ctx.strokeStyle = '#177a6e';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.26); ctx.lineTo(s * 0.2, -s * 0.05); ctx.lineTo(0, s * 0.28); ctx.lineTo(-s * 0.2, -s * 0.05);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.moveTo(-s * 0.2, -s * 0.05); ctx.lineTo(s * 0.2, -s * 0.05);
  ctx.moveTo(0, -s * 0.26); ctx.lineTo(0, s * 0.28);
  ctx.stroke();
}

function drawHeart(ctx, s) {
  ctx.fillStyle = '#f2506e';
  ctx.strokeStyle = '#8a1f36';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, s * 0.24);
  ctx.bezierCurveTo(-s * 0.34, -s * 0.02, -s * 0.2, -s * 0.3, 0, -s * 0.12);
  ctx.bezierCurveTo(s * 0.2, -s * 0.3, s * 0.34, -s * 0.02, 0, s * 0.24);
  ctx.fill(); ctx.stroke();
}

function drawOilFlask(ctx, s) {
  ctx.fillStyle = '#e8873a';
  ctx.strokeStyle = '#7a3c10';
  ctx.lineWidth = 1.6;
  roundRect(ctx, -s * 0.14, -s * 0.08, s * 0.28, s * 0.36, s * 0.08);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#5a3a1a';
  ctx.fillRect(-s * 0.07, -s * 0.24, s * 0.14, s * 0.16);
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath();
  ctx.arc(0, s * 0.1, s * 0.07, 0, Math.PI * 2);
  ctx.fill();
}

function drawScroll(ctx, s) {
  ctx.fillStyle = '#efe3c2';
  ctx.strokeStyle = '#9a7f4a';
  ctx.lineWidth = 1.6;
  roundRect(ctx, -s * 0.24, -s * 0.16, s * 0.48, s * 0.32, s * 0.08);
  ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#b09a68';
  for (const dy of [-0.06, 0.02, 0.1]) {
    ctx.beginPath();
    ctx.moveTo(-s * 0.15, s * dy); ctx.lineTo(s * 0.15, s * dy);
    ctx.stroke();
  }
}

function drawExit(ctx, game, geo, pal, time) {
  const { exit } = game.level;
  if (!seen(game, exit.x, exit.y)) return;
  const { x, y } = geo.toScreen(exit.x, exit.y);
  const s = geo.cell;
  const pulse = 0.5 + Math.sin(time * 3.2) * 0.5;
  ctx.save();
  ctx.translate(x, y);
  ctx.shadowColor = pal.accent;
  ctx.shadowBlur = 18 + pulse * 14;
  const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, s * 0.52);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.35, pal.accent);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  // Beacon of light so the way out is unmissable across the whole maze.
  const beam = ctx.createLinearGradient(0, -s * 3.4, 0, 0);
  beam.addColorStop(0, 'rgba(255,255,255,0)');
  beam.addColorStop(1, pal.accent);
  ctx.globalAlpha = 0.55 + pulse * 0.3;
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(-s * 0.42, 0); ctx.lineTo(-s * 0.14, -s * 3.6); ctx.lineTo(s * 0.14, -s * 3.6); ctx.lineTo(s * 0.42, 0);
  ctx.closePath(); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, 0, s * 0.42, s * 0.58, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(2, s * 0.07);
  ctx.beginPath();
  ctx.ellipse(0, 0, s * 0.3, s * 0.44, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Exit flag so the way out reads even shrunk to a thumbnail.
  ctx.strokeStyle = '#e8e2d0';
  ctx.lineWidth = Math.max(2, s * 0.06);
  ctx.beginPath();
  ctx.moveTo(s * 0.18, -s * 0.44); ctx.lineTo(s * 0.18, s * 0.1);
  ctx.stroke();
  ctx.fillStyle = '#f2506e';
  ctx.beginPath();
  ctx.moveTo(s * 0.18, -s * 0.44);
  ctx.lineTo(s * 0.52, -s * 0.34);
  ctx.lineTo(s * 0.18, -s * 0.24);
  ctx.closePath(); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(10,16,24,0.82)';
  roundRect(ctx, -s * 0.85, -s * 1.08, s * 1.7, s * 0.62, s * 0.3);
  ctx.fill();
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = Math.max(1.6, s * 0.05);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.max(15, s * 0.62)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = pal.accent;
  ctx.shadowBlur = 8;
  ctx.fillText('EXIT', 0, -s * 0.76);
  ctx.restore();
}

function drawDoors(ctx, game, geo) {
  for (const door of game.level.doors) {
    if (door.open) continue;
    if (!seen(game, door.a.x, door.a.y) && !seen(game, door.b.x, door.b.y)) continue;
    const a = geo.toScreen(door.a.x, door.a.y);
    const b = geo.toScreen(door.b.x, door.b.y);
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const vertical = door.a.x !== door.b.x;
    const s = geo.cell;
    ctx.save();
    ctx.translate(mx, my);
    if (!vertical) ctx.rotate(Math.PI / 2);
    ctx.fillStyle = '#2a1f16';
    ctx.fillRect(-s * 0.11, -s * 0.5, s * 0.22, s);
    ctx.strokeStyle = door.colour.colour;
    ctx.lineWidth = Math.max(2.4, s * 0.09);
    for (const dy of [-0.36, -0.12, 0.12, 0.36]) {
      ctx.beginPath();
      ctx.moveTo(0, s * dy - s * 0.1);
      ctx.lineTo(0, s * dy + s * 0.1);
      ctx.stroke();
    }
    ctx.fillStyle = door.colour.colour;
    ctx.strokeStyle = door.colour.dark;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.16, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = door.colour.dark;
    ctx.beginPath();
    ctx.arc(0, -s * 0.03, s * 0.055, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-s * 0.028, 0, s * 0.056, s * 0.1);
    ctx.restore();
  }
}

function drawWraith(ctx, game, geo, wraith, time) {
  if (!seen(game, Math.round(wraith.px), Math.round(wraith.py))) return;
  const { x, y } = geo.toScreen(wraith.px, wraith.py);
  const s = geo.cell * (wraith.boss ? 3.9 : 1.9);
  const bob = Math.sin(time * 4 + wraith.phase) * s * 0.06;
  ctx.save();
  ctx.translate(x, y + bob);
  if (wraith.boss) { // pulsing dread aura so the Warden reads at thumbnail size
    const aura = ctx.createRadialGradient(0, 0, s * 0.2, 0, 0, s * 0.95);
    aura.addColorStop(0, 'rgba(168,132,224,0.5)'); aura.addColorStop(1, 'rgba(168,132,224,0)');
    ctx.fillStyle = aura; ctx.beginPath(); ctx.arc(0, 0, s * 0.95, 0, Math.PI * 2); ctx.fill();
  }
  // Bat wings behind the robe.
  ctx.fillStyle = 'rgba(58,36,96,0.9)';
  for (const dir of [-1,1]) {
    ctx.beginPath();
    ctx.moveTo(dir*s*0.18, -s*0.18);
    ctx.quadraticCurveTo(dir*s*0.72, -s*0.55, dir*s*0.86, -s*0.1);
    ctx.quadraticCurveTo(dir*s*0.62, -s*0.16, dir*s*0.66, s*0.08);
    ctx.quadraticCurveTo(dir*s*0.45, -s*0.02, dir*s*0.3, s*0.18);
    ctx.closePath(); ctx.fill();
  }
  ctx.shadowColor = '#a884e0';
  ctx.shadowBlur = 22;
  ctx.fillStyle = wraith.stun > 0 ? 'rgba(150,140,180,0.75)' : 'rgba(96,64,160,0.92)';
  ctx.beginPath();
  ctx.moveTo(-s * 0.3, s * 0.34);
  ctx.quadraticCurveTo(-s * 0.38, -s * 0.3, 0, -s * 0.38);
  ctx.quadraticCurveTo(s * 0.38, -s * 0.3, s * 0.3, s * 0.34);
  for (let i = 0; i < 4; i++) {
    const wx = s * (0.3 - i * 0.2);
    ctx.quadraticCurveTo(wx - s * 0.1, s * (0.34 + Math.sin(time * 9 + wraith.phase + i) * 0.08), wx - s * 0.2, s * 0.34);
  }
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  // Robe folds + chest gem + claw hands.
  ctx.strokeStyle = 'rgba(216,194,255,0.55)'; ctx.lineWidth = Math.max(1.4, s*0.035);
  for (const dx of [-0.16,0,0.16]) { ctx.beginPath(); ctx.moveTo(s*dx, -s*0.05); ctx.quadraticCurveTo(s*(dx*1.4), s*0.16, s*(dx*1.7), s*0.33); ctx.stroke(); }
  ctx.fillStyle = '#f2506e'; ctx.beginPath();
  ctx.moveTo(0,-s*0.2); ctx.lineTo(s*0.07,-s*0.11); ctx.lineTo(0,-s*0.02); ctx.lineTo(-s*0.07,-s*0.11); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#d8c2ff'; ctx.lineWidth = Math.max(1.6, s*0.04);
  for (const dir of [-1,1]) for (let i=0;i<3;i++) { ctx.beginPath(); ctx.moveTo(dir*s*0.3, s*0.12); ctx.lineTo(dir*s*(0.42+i*0.05), s*(0.2+i*0.05)); ctx.stroke(); }
  ctx.fillStyle = '#ffdf6b';
  for (const dx of [-0.13, 0.13]) {
    ctx.beginPath();
    ctx.ellipse(s * dx, -s * 0.12, s * 0.055, s * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#1a0f2e';
  ctx.beginPath();
  ctx.ellipse(0, s * 0.08, s * 0.07, s * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  if (wraith.boss) {
    // The Gloam Warden wears a crown and carries its name.
    ctx.fillStyle = '#f2c14e';
    ctx.strokeStyle = '#8a6414';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-s * 0.22, -s * 0.34);
    ctx.lineTo(-s * 0.22, -s * 0.52); ctx.lineTo(-s * 0.08, -s * 0.4);
    ctx.lineTo(0, -s * 0.58); ctx.lineTo(s * 0.08, -s * 0.4);
    ctx.lineTo(s * 0.22, -s * 0.52); ctx.lineTo(s * 0.22, -s * 0.34);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(16,8,32,0.78)';
    roundRect(ctx, -s * 0.78, -s * 0.92, s * 1.56, s * 0.34, s * 0.17);
    ctx.fill();
    ctx.fillStyle = '#e8d8ff';
    ctx.font = `900 ${Math.max(13, s * 0.24)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.shadowColor = '#a884e0';
    ctx.shadowBlur = 8;
    ctx.fillText('GLOAM WARDEN', 0, -s * 0.74);
    ctx.shadowBlur = 0;
  }
  ctx.restore();
}

function drawPlayer(ctx, game, geo, pal, time) {
  const { x, y } = geo.toScreen(game.player.px, game.player.py);
  const s = geo.cell;
  const bob = game.player.moving ? Math.abs(Math.sin(time * 11)) * s * 0.06 : Math.sin(time * 2.4) * s * 0.02;
  const blink = game.player.invulnerable > 0 && Math.floor(time * 10) % 2 === 0;
  ctx.save();
  ctx.translate(x, y - bob);
  ctx.globalAlpha = blink ? 0.45 : 1;
  ctx.strokeStyle = 'rgba(255,233,168,0.85)';
  ctx.lineWidth = Math.max(2, s * 0.07);
  ctx.beginPath();
  ctx.arc(0, s * 0.02, s * 0.78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.scale(2.3, 2.3);
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(0, s * 0.36 + bob, s * 0.3, s * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak
  ctx.fillStyle = '#2e6e8e';
  ctx.strokeStyle = '#173a4d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.42);
  ctx.quadraticCurveTo(s * 0.36, -s * 0.3, s * 0.32, s * 0.36);
  ctx.quadraticCurveTo(0, s * 0.46, -s * 0.32, s * 0.36);
  ctx.quadraticCurveTo(-s * 0.36, -s * 0.3, 0, -s * 0.42);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#3f8fb5';
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.42);
  ctx.quadraticCurveTo(s * 0.2, -s * 0.34, s * 0.18, s * 0.3);
  ctx.quadraticCurveTo(0, s * 0.38, -s * 0.05, s * 0.3);
  ctx.quadraticCurveTo(-s * 0.12, -s * 0.3, 0, -s * 0.42);
  ctx.fill();
  // Hood and face
  ctx.fillStyle = '#f2c99a';
  ctx.beginPath();
  ctx.arc(0, -s * 0.2, s * 0.17, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#245a75';
  ctx.beginPath();
  ctx.arc(0, -s * 0.24, s * 0.21, Math.PI * 1.02, Math.PI * 1.98);
  ctx.quadraticCurveTo(0, -s * 0.52, -s * 0.21, -s * 0.24);
  ctx.fill();
  ctx.fillStyle = '#20242c';
  const look = game.player.facing || { dx: 1, dy: 0 };
  for (const dx of [-0.06, 0.06]) {
    ctx.beginPath();
    ctx.arc(s * (dx + look.dx * 0.04), s * (-0.2 + look.dy * 0.04), s * 0.028, 0, Math.PI * 2);
    ctx.fill();
  }
  // Lantern in hand
  const lx = s * 0.34, ly = s * 0.08 + Math.sin(time * 3.4) * s * 0.03;
  ctx.strokeStyle = '#173a4d';
  ctx.lineWidth = Math.max(2, s * 0.07);
  ctx.beginPath();
  ctx.moveTo(s * 0.16, s * 0.02);
  ctx.lineTo(lx, ly - s * 0.12);
  ctx.stroke();
  ctx.shadowColor = pal.glow;
  ctx.shadowBlur = 22;
  ctx.fillStyle = pal.glow;
  roundRect(ctx, lx - s * 0.1, ly - s * 0.12, s * 0.2, s * 0.26, s * 0.05);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#7a5a1a';
  ctx.lineWidth = 1.8;
  roundRect(ctx, lx - s * 0.1, ly - s * 0.12, s * 0.2, s * 0.26, s * 0.05);
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.translate(x, y - bob);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = `900 ${Math.max(12, s * 0.5)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.shadowColor = '#000'; ctx.shadowBlur = 6;
  ctx.fillText('YOU', 0, -s * 1.18);
  ctx.restore();
}

function drawLanternGlow(ctx, game, geo, pal, time) {
  const { x, y } = geo.toScreen(game.player.px, game.player.py);
  const radius = geo.cell * (game.sightRadius + 0.7) * (1 + Math.sin(time * 5.1) * 0.02);
  const grad = ctx.createRadialGradient(x, y, geo.cell * 0.4, x, y, radius);
  grad.addColorStop(0, 'rgba(255,217,138,0.20)');
  grad.addColorStop(0.55, 'rgba(255,190,90,0.07)');
  grad.addColorStop(1, 'rgba(255,190,90,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function drawPathPreview(ctx, game, geo) {
  if (!game.pathPreview || game.pathPreview.length < 2) return;
  ctx.strokeStyle = 'rgba(255,233,168,0.75)';
  ctx.lineWidth = Math.max(2, geo.cell * 0.09);
  ctx.setLineDash([geo.cell * 0.22, geo.cell * 0.18]);
  ctx.beginPath();
  game.pathPreview.forEach((cell, i) => {
    const { x, y } = geo.toScreen(cell.x, cell.y);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.stroke();
  ctx.setLineDash([]);
  const end = game.pathPreview[game.pathPreview.length - 1];
  const { x, y } = geo.toScreen(end.x, end.y);
  ctx.strokeStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.arc(x, y, geo.cell * 0.3, 0, Math.PI * 2);
  ctx.stroke();
}

function drawCompass(ctx, game, geo, pal) {
  const { exit } = game.level;
  if (seen(game, exit.x, exit.y) || game.screen !== 'play') return;
  const from = geo.toScreen(game.player.px, game.player.py);
  const angle = Math.atan2(exit.y - game.player.py, exit.x - game.player.px);
  const rx = from.x + Math.cos(angle) * geo.cell * 0.95;
  const ry = from.y + Math.sin(angle) * geo.cell * 0.95;
  ctx.save();
  ctx.translate(rx, ry);
  ctx.rotate(angle);
  ctx.fillStyle = pal.accent;
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.moveTo(geo.cell * 0.22, 0);
  ctx.lineTo(-geo.cell * 0.14, -geo.cell * 0.13);
  ctx.lineTo(-geo.cell * 0.14, geo.cell * 0.13);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// Breadcrumb trail: every cell the keeper has walked, fading with age.
function drawTrail(ctx, game, geo) {
  if (!game.trail || game.trail.length < 2) return;
  ctx.lineCap = 'round';
  for (let i = 1; i < game.trail.length; i++) {
    const a = geo.toScreen(game.trail[i - 1].x, game.trail[i - 1].y);
    const b = geo.toScreen(game.trail[i].x, game.trail[i].y);
    if (Math.hypot(a.x - b.x, a.y - b.y) > geo.cell * 1.6) continue; // portal hop
    ctx.strokeStyle = `rgba(255,217,138,${0.08 + 0.3 * (i / game.trail.length)})`;
    ctx.lineWidth = Math.max(2, geo.cell * 0.16);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
}

// The par ghost: a translucent keeper racing the true route at par pace.
function drawGhost(ctx, game, geo, time) {
  const g = game.ghost;
  if (!g || !seen(game, Math.round(g.x), Math.round(g.y))) return;
  const { x, y } = geo.toScreen(g.x, g.y);
  const s = geo.cell;
  ctx.save();
  ctx.translate(x, y + Math.sin(time * 3) * s * 0.04);
  ctx.globalAlpha = 0.55;
  ctx.shadowColor = '#9fe8ff';
  ctx.shadowBlur = 14;
  ctx.fillStyle = '#bfeaff';
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.4);
  ctx.quadraticCurveTo(s * 0.34, -s * 0.28, s * 0.3, s * 0.36);
  ctx.quadraticCurveTo(0, s * 0.46, -s * 0.3, s * 0.36);
  ctx.quadraticCurveTo(-s * 0.34, -s * 0.28, 0, -s * 0.4);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#173a4d';
  for (const dx of [-0.07, 0.07]) {
    ctx.beginPath(); ctx.arc(s * dx, -s * 0.16, s * 0.035, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#dff4ff';
  ctx.font = `800 ${Math.max(9, s * 0.34)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('PAR GHOST', 0, -s * 0.56);
  ctx.restore();
}

function drawPortals(ctx, game, geo, time) {
  for (const portal of game.level.portals || []) {
    if (!seen(game, portal.x, portal.y)) continue;
    const { x, y } = geo.toScreen(portal.x, portal.y);
    const s = geo.cell;
    ctx.save();
    ctx.translate(x, y);
    ctx.shadowColor = '#b89ae8';
    ctx.shadowBlur = 16;
    for (let ring = 0; ring < 3; ring++) {
      ctx.strokeStyle = ring % 2 ? '#e8d8ff' : '#8a5ad8';
      ctx.lineWidth = Math.max(2, s * 0.07);
      ctx.beginPath();
      ctx.ellipse(0, 0, s * (0.34 - ring * 0.08), s * (0.44 - ring * 0.09), Math.sin(time * 2.4 + ring) * 0.35, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#e8d8ff';
    ctx.font = `800 ${Math.max(9, s * 0.36)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('PORTAL', 0, -s * 0.62);
    ctx.restore();
  }
}

function drawTraps(ctx, game, geo, time) {
  for (const trap of game.level.traps || []) {
    if (!seen(game, trap.x, trap.y)) continue;
    const { x, y } = geo.toScreen(trap.x, trap.y);
    const s = geo.cell;
    const armed = (Math.sin(time * 2.2 + trap.phase) + 1) / 2;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#241a12';
    roundRect(ctx, -s * 0.36, -s * 0.36, s * 0.72, s * 0.72, s * 0.08);
    ctx.fill();
    ctx.strokeStyle = trap.sprung ? '#5a4a3a' : '#c85a3a';
    ctx.lineWidth = Math.max(1.6, s * 0.05);
    roundRect(ctx, -s * 0.36, -s * 0.36, s * 0.72, s * 0.72, s * 0.08);
    ctx.stroke();
    ctx.fillStyle = trap.sprung ? '#8a7a68' : '#e8e2d0';
    for (const [dx, dy] of [[-0.2, -0.2], [0, -0.2], [0.2, -0.2], [-0.2, 0], [0, 0], [0.2, 0], [-0.2, 0.2], [0, 0.2], [0.2, 0.2]]) {
      const h = s * (0.1 + armed * 0.14);
      ctx.beginPath();
      ctx.moveTo(s * dx - s * 0.06, s * dy + s * 0.08);
      ctx.lineTo(s * dx, s * dy + s * 0.08 - h);
      ctx.lineTo(s * dx + s * 0.06, s * dy + s * 0.08);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
