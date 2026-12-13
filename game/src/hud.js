// Everything around the maze: the header with the run's timer and step
// count, the side panel whose map fills in as you explore, and the screens
// (title, pause, depth cleared, game over, victory) over the dimmed maze.

import { LEVELS, PANEL, VIEW } from './config.js';
import { cellIndex } from './maze-gen.js';
import { drawLanternView } from './raycast.js';
import { drawKeyShape, roundRect } from './render.js';

export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export function drawBackground(ctx, pal) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, '#131a26');
  grad.addColorStop(1, '#0a0e15');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = pal.fog;
  ctx.globalAlpha = 0.35;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.globalAlpha = 1;
}

export function drawHeader(ctx, game) {
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe9a8';
  ctx.font = '700 40px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'left';
  ctx.fillText('GLOAMWICK', 26, 34);
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillStyle = '#9fb4c8';
  ctx.fillText('THE LANTERN MAZE', 28, 62);

  const { spec } = game.level;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e8eef6';
  ctx.font = '700 24px Georgia, serif';
  ctx.fillText(`Depth ${game.level.levelIndex + 1} · ${spec.name}`, 500, 34);
  // Depth pips
  for (let i = 0; i < LEVELS.length; i++) {
    const x = 500 + (i - (LEVELS.length - 1) / 2) * 26;
    ctx.beginPath();
    ctx.arc(x, 62, i === game.level.levelIndex ? 7 : 5, 0, Math.PI * 2);
    ctx.fillStyle = i < game.level.levelIndex ? '#8fe3b0' : i === game.level.levelIndex ? '#ffe9a8' : '#33445c';
    ctx.fill();
  }

  ctx.textAlign = 'right';
  ctx.fillStyle = '#9fb4c8';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText('TIME', 820, 22);
  ctx.fillText('STEPS', 940, 22);
  ctx.fillText('SCORE', 1254, 22);
  ctx.fillStyle = game.elapsed > spec.par ? '#ffb08a' : '#ffffff';
  ctx.font = '700 32px system-ui, sans-serif';
  ctx.fillText(formatTime(game.elapsed), 820, 52);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(game.steps), 940, 52);
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText(game.score.toLocaleString('en-US'), 1254, 52);
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillStyle = '#7d92ab';
  ctx.fillText(`par ${formatTime(spec.par)}`, 820, 74);
}

export function drawPanel(ctx, game, time = 0) {
  const pal = game.level.spec.palette;
  roundRect(ctx, PANEL.x, PANEL.y, PANEL.w, PANEL.h, 14);
  ctx.fillStyle = 'rgba(13,19,29,0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.3)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe9a8';
  ctx.font = '700 17px Georgia, serif';
  ctx.fillText('MAP OF THE DEPTH', PANEL.x + 18, PANEL.y + 26);
  const exploredShare = Math.round((game.explored.size / game.level.maze.cells.length) * 100);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#9fb4c8';
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText(`${exploredShare}% charted`, PANEL.x + PANEL.w - 18, PANEL.y + 26);

  drawMinimap(ctx, game, pal);
  drawLanternView(ctx, game, { x: PANEL.x + 14, y: PANEL.y + 228, w: PANEL.w - 28, h: 158 }, time);
  drawStats(ctx, game, pal);
}

function drawMinimap(ctx, game, pal) {
  const { maze, exit } = game.level;
  const box = { x: PANEL.x + 18, y: PANEL.y + 46, w: PANEL.w - 36, h: 172 };
  roundRect(ctx, box.x, box.y, box.w, box.h, 10);
  ctx.fillStyle = '#070b11';
  ctx.fill();
  ctx.strokeStyle = '#26344a';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const cell = Math.min(box.w / maze.cols, box.h / maze.rows);
  const ox = box.x + (box.w - cell * maze.cols) / 2;
  const oy = box.y + (box.h - cell * maze.rows) / 2;
  for (const c of maze.cells) {
    if (!game.explored.has(cellIndex(maze.cols, c.x, c.y))) continue;
    ctx.fillStyle = (c.x + c.y) % 2 ? '#24344a' : '#1d2c40';
    ctx.fillRect(ox + c.x * cell, oy + c.y * cell, cell + 0.5, cell + 0.5);
  }
  ctx.strokeStyle = pal.wallTop;
  ctx.lineWidth = Math.max(1, cell * 0.16);
  ctx.beginPath();
  for (const c of maze.cells) {
    if (!game.explored.has(cellIndex(maze.cols, c.x, c.y))) continue;
    const x = ox + c.x * cell, y = oy + c.y * cell;
    if (c.walls[0]) { ctx.moveTo(x, y); ctx.lineTo(x + cell, y); }
    if (c.walls[3]) { ctx.moveTo(x, y); ctx.lineTo(x, y + cell); }
    if (c.x === maze.cols - 1 && c.walls[1]) { ctx.moveTo(x + cell, y); ctx.lineTo(x + cell, y + cell); }
    if (c.y === maze.rows - 1 && c.walls[2]) { ctx.moveTo(x, y + cell); ctx.lineTo(x + cell, y + cell); }
  }
  ctx.stroke();
  const dot = (cx, cy, colour, r) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(ox + (cx + 0.5) * cell, oy + (cy + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const key of game.level.keys) {
    if (!key.taken && game.explored.has(cellIndex(maze.cols, key.x, key.y))) dot(key.x, key.y, key.colour, Math.max(2.5, cell * 0.3));
  }
  if (game.explored.has(cellIndex(maze.cols, exit.x, exit.y))) {
    dot(exit.x, exit.y, pal.accent, Math.max(3.5, cell * 0.42));
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(ox + (exit.x + 0.5) * cell, oy + (exit.y + 0.5) * cell, Math.max(5, cell * 0.55), 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const portal of game.level.portals || []) {
    if (game.explored.has(cellIndex(maze.cols, portal.x, portal.y))) dot(portal.x, portal.y, '#b89ae8', Math.max(2.5, cell * 0.32));
  }
  for (const wraith of game.level.wraiths) {
    if (game.explored.has(cellIndex(maze.cols, Math.round(wraith.px), Math.round(wraith.py)))) {
      dot(wraith.px, wraith.py, wraith.boss ? '#f2506e' : '#a884e0', Math.max(2.5, cell * (wraith.boss ? 0.5 : 0.3)));
    }
  }
  if (game.ghost) dot(game.ghost.x, game.ghost.y, '#9fe8ff', Math.max(2.5, cell * 0.3));
  dot(game.player.px, game.player.py, '#ffe9a8', Math.max(3, cell * 0.36));
  ctx.strokeStyle = '#7a5a1a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(ox + (game.player.px + 0.5) * cell, oy + (game.player.py + 0.5) * cell, Math.max(3, cell * 0.36), 0, Math.PI * 2);
  ctx.stroke();
}

function drawStats(ctx, game, pal) {
  const x = PANEL.x + 18;
  let y = PANEL.y + 392;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffe9a8';
  ctx.font = '700 16px Georgia, serif';
  ctx.fillText('OBJECTIVE', x, y);
  ctx.fillStyle = '#e8eef6';
  ctx.font = '600 17px system-ui, sans-serif';
  wrapText(ctx, game.objective, x, y + 24, PANEL.w - 36, 20);
  y += 66;

  // Hearts, coins, keys on one row each with big readable glyphs.
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillStyle = '#9fb4c8';
  ctx.fillText('HEARTS', x, y);
  for (let i = 0; i < game.player.maxHearts; i++) {
    ctx.save();
    ctx.translate(x + 92 + i * 30, y);
    ctx.fillStyle = i < game.player.hearts ? '#f2506e' : '#33445c';
    heartPath(ctx, 22);
    ctx.fill();
    ctx.restore();
  }
  y += 27;
  ctx.fillStyle = '#9fb4c8';
  ctx.fillText('COINS', x, y);
  ctx.fillStyle = '#f2c14e';
  ctx.beginPath();
  ctx.arc(x + 92, y, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 19px system-ui, sans-serif';
  ctx.fillText(`${game.coins} / ${game.level.spec.coins}`, x + 112, y);
  ctx.fillStyle = '#9fb4c8';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText('GEMS', x + 196, y);
  ctx.fillStyle = '#4ee8d8';
  ctx.beginPath();
  ctx.moveTo(x + 248, y - 10); ctx.lineTo(x + 258, y); ctx.lineTo(x + 248, y + 10); ctx.lineTo(x + 238, y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 19px system-ui, sans-serif';
  ctx.fillText(String(game.gems), x + 266, y);
  y += 29;
  ctx.fillStyle = '#9fb4c8';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText('KEYS', x, y);
  game.level.keys.forEach((key, i) => {
    ctx.save();
    ctx.translate(x + 100 + i * 52, y);
    ctx.globalAlpha = game.player.keys.has(key.id) ? 1 : 0.28;
    drawKeyShape(ctx, 34, key.colour, key.dark);
    ctx.restore();
  });
  if (!game.level.keys.length) {
    ctx.fillStyle = '#5f748e';
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillText('none needed', x + 92, y);
  }
  y += 30;
  ctx.fillStyle = '#9fb4c8';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText('LANTERN OIL', x, y);
  const barW = PANEL.w - 36;
  roundRect(ctx, x, y + 14, barW, 16, 8);
  ctx.fillStyle = '#1d2c40';
  ctx.fill();
  const oilShare = Math.max(0, Math.min(1, game.player.oil / 100));
  if (oilShare > 0.01) {
    roundRect(ctx, x, y + 14, barW * oilShare, 16, 8);
    const grad = ctx.createLinearGradient(x, 0, x + barW, 0);
    grad.addColorStop(0, '#e8873a');
    grad.addColorStop(1, '#ffd98a');
    ctx.fillStyle = game.player.oil < 22 ? '#f2506e' : grad;
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.round(game.player.oil)}%`, x + barW / 2, y + 22);
  ctx.textAlign = 'left';
  y += 46;
  drawAchievements(ctx, game, x, y);
  y += 40;
  ctx.fillStyle = '#7d92ab';
  ctx.font = '600 13.5px system-ui, sans-serif';
  ctx.fillStyle = '#ffd98a';
  ctx.font = '800 13.5px system-ui, sans-serif';
  ctx.fillText(game.modeLabel || '12 DEPTHS · BOSS · GHOST RACE · PORTALS', x, y);
  ctx.fillStyle = '#7d92ab';
  ctx.font = '600 13.5px system-ui, sans-serif';
  ctx.fillText('WASD/click walk · V first-person · T time trial', x, y + 20);
  ctx.fillText('Y daily seed · Shift dash · P pause · M mute', x, y + 40);
  void pal;
}

// Achievement badges earned this run, lit as they unlock.
function drawAchievements(ctx, game, x, y) {
  const badges = [
    ['KEY', game.achievements?.key], ['DOOR', game.achievements?.door],
    ['PORTAL', game.achievements?.portal], ['GEM×3', game.achievements?.gems],
    ['CHART 75%', game.achievements?.chart], ['WARDEN', game.achievements?.warden],
  ];
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillStyle = '#9fb4c8';
  ctx.fillText('BADGES', x, y);
  badges.forEach(([label, lit], i) => {
    const bx = x + 62 + (i % 3) * 68, by = y - 11 + Math.floor(i / 3) * 24;
    roundRect(ctx, bx, by, 62, 20, 10);
    ctx.fillStyle = lit ? 'rgba(242,193,78,0.9)' : 'rgba(51,68,92,0.55)';
    ctx.fill();
    ctx.fillStyle = lit ? '#2a1c05' : '#7d92ab';
    ctx.font = '800 10.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, bx + 31, by + 11);
    ctx.textAlign = 'left';
  });
}

function heartPath(ctx, s) {
  ctx.beginPath();
  ctx.moveTo(0, s * 0.36);
  ctx.bezierCurveTo(-s * 0.52, -s * 0.04, -s * 0.3, -s * 0.46, 0, -s * 0.18);
  ctx.bezierCurveTo(s * 0.3, -s * 0.46, s * 0.52, -s * 0.04, 0, s * 0.36);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '', cursorY = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, cursorY);
      line = word;
      cursorY += lineHeight;
    } else line = trial;
  }
  if (line) ctx.fillText(line, x, cursorY);
}

export function drawToast(ctx, game) {
  if (!game.toast || game.toastT <= 0) return;
  const alpha = Math.min(1, game.toastT / 0.4);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = '700 22px Georgia, serif';
  const w = ctx.measureText(game.toast).width + 56;
  roundRect(ctx, (VIEW.width - w) / 2, 96, w, 46, 23);
  ctx.fillStyle = 'rgba(10,15,23,0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.65)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#ffe9a8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(game.toast, VIEW.width / 2, 120);
  ctx.restore();
}

function overlayPanel(ctx, w, h) {
  ctx.fillStyle = 'rgba(5,8,13,0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const x = (VIEW.width - w) / 2, y = (VIEW.height - h) / 2;
  roundRect(ctx, x, y, w, h, 20);
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, '#1a2536');
  grad.addColorStop(1, '#101826');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  return { x, y, w, h };
}

export function drawTitleScreen(ctx, game, time) {
  const { x, y, w } = overlayPanel(ctx, 720, 520);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe9a8';
  ctx.font = '700 64px Georgia, serif';
  ctx.fillText('GLOAMWICK', VIEW.width / 2, y + 86);
  ctx.fillStyle = '#9fe8ff';
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillText('T H E   L A N T E R N   M A Z E', VIEW.width / 2, y + 132);
  ctx.fillStyle = '#d7e3f0';
  ctx.font = '500 19px system-ui, sans-serif';
  const lines = [
    'Twelve depths of shifting stone. One lantern,',
    'a pocket of keys, portals, traps and the Warden.',
    'Chart the map as you walk — find the exit portal',
    'before your oil runs dry.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, y + 186 + i * 28));
  const pulse = 0.75 + Math.sin(time * 3.4) * 0.25;
  ctx.save();
  ctx.globalAlpha = pulse;
  roundRect(ctx, VIEW.width / 2 - 170, y + 330, 340, 58, 29);
  ctx.fillStyle = '#e8873a';
  ctx.fill();
  ctx.fillStyle = '#1a1005';
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillText('▶  ENTER THE MAZE', VIEW.width / 2, y + 360);
  ctx.restore();
  ctx.fillStyle = '#8fa6bd';
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText('WASD / arrows to walk · click to pathfind · Shift to dash', VIEW.width / 2, y + 432);
  ctx.fillText(`Best score ${game.bestScore.toLocaleString('en-US')} · press Enter or click to begin`, VIEW.width / 2, y + 462);
  void x; void w;
}

export function drawSummaryScreen(ctx, game, kind) {
  const { y } = overlayPanel(ctx, 640, 480);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const titles = {
    cleared: `Depth ${game.level.levelIndex + 1} Cleared!`,
    victory: 'The Lantern Heart is Lit!',
    gameover: 'The Dark Takes You',
    paused: 'Paused',
  };
  ctx.fillStyle = kind === 'gameover' ? '#f28a9a' : '#ffe9a8';
  ctx.font = '700 44px Georgia, serif';
  ctx.fillText(titles[kind], VIEW.width / 2, y + 70);
  if (kind === 'cleared' || kind === 'victory') {
    for (let i = 0; i < 3; i++) {
      ctx.save();
      ctx.translate(VIEW.width / 2 + (i - 1) * 74, y + 138);
      ctx.fillStyle = i < game.lastStars ? '#f2c14e' : '#33445c';
      starPath(ctx, 30);
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.font = '600 21px system-ui, sans-serif';
  const rows = [
    ['Time', `${formatTime(game.elapsed)}  (par ${formatTime(game.level.spec.par)})`],
    ['Steps counted', String(game.steps)],
    ['Coins & gems', `${game.coins} coins · ${game.gems} gems`],
    ['Map charted', `${Math.round((game.explored.size / game.level.maze.cells.length) * 100)}%`],
    ['Score', game.score.toLocaleString('en-US')],
  ];
  rows.forEach(([label, value], i) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#9fb4c8';
    ctx.fillText(label, VIEW.width / 2 - 220, y + 206 + i * 38);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(value, VIEW.width / 2 + 220, y + 206 + i * 38);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9a8';
  ctx.font = '700 22px system-ui, sans-serif';
  const prompt = {
    cleared: 'Enter — descend to the next depth',
    victory: 'Enter — play again from Depth 1',
    gameover: 'Enter — try this depth again',
    paused: 'P or Enter — keep walking',
  }[kind];
  ctx.fillText(prompt, VIEW.width / 2, y + 432);
}

function starPath(ctx, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 ? r * 0.45 : r;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = Math.cos(angle) * radius, y = Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}
