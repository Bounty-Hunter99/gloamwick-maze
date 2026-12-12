// Gloamwick — The Lantern Maze. The game loop: walk the depths with a
// lantern that burns oil, chart the map as you go, take keys through locked
// doors, dodge the wraiths that hunt by sound, and reach each exit portal
// against the clock. Keyboard walks cell to cell; a click pathfinds there.

import { isMuted, setMuted, sfx } from './audio.js';
import { LEVELS, OIL_DRAIN, PLAYER_SPEED, SCORE, SIGHT_RADIUS, VIEW, WRAITH_SPEED } from './config.js';
import { drawBackground, drawHeader, drawPanel, drawSummaryScreen, drawTitleScreen, drawToast } from './hud.js';
import { Input } from './input.js';
import { DIRS, cellIndex, edgeKey, openNeighbours } from './maze-gen.js';
import { Particles } from './particles.js';
import { bfsDistances, bfsPath } from './pathfind.js';
import { drawLanternView } from './raycast.js';
import { drawMaze, mazeGeometry } from './render.js';
import { stageShot } from './shots.js';
import { blockedEdges, createLevel } from './state.js';
import { dailySeed, modeLabel, recordTime, timeTrialBonus } from './modes.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const input = new Input(canvas, VIEW);
const statusEl = document.getElementById('status');

const game = {
  screen: 'title',
  level: null,
  player: null,
  explored: new Set(),
  particles: new Particles(),
  elapsed: 0, steps: 0, score: 0, coins: 0, gems: 0,
  objective: '', toast: '', toastT: 0, lastStars: 0,
  sightRadius: SIGHT_RADIUS,
  pathQueue: [], pathPreview: null, trail: [], ghost: null, bigView: false,
  achievements: {}, portalCooldown: 0, mode: 'descent', modeLabel: modeLabel('descent'),
  bestScore: Number(localStorage.getItem('gloamwick-best') || 0),
  runSeed: (Date.now() % 100000000) + 17,
  shake: 0, lockedToastAt: -9, wraithCryAt: -9, oilWarned: false,
  startLevel, updateObjective, refreshSight,
};

function freshPlayer(start) {
  return {
    x: start.x, y: start.y, px: start.x, py: start.y,
    fromX: start.x, fromY: start.y, toX: start.x, toY: start.y,
    moveT: 1, moving: false, facing: { dx: 1, dy: 0 },
    hearts: 3, maxHearts: 3, oil: 100, keys: new Set(), invulnerable: 0,
  };
}

function startLevel(levelIndex, seed) {
  const keep = game.player
    ? { hearts: game.player.hearts, oil: Math.max(45, game.player.oil) }
    : { hearts: 3, oil: 100 };
  game.level = createLevel(levelIndex, seed ?? (game.runSeed + levelIndex * 7919));
  game.player = freshPlayer(game.level.start);
  game.player.hearts = keep.hearts;
  game.player.oil = keep.oil;
  game.explored = new Set();
  game.trail = [{ ...game.level.start }];
  game.ghost = { x: game.level.start.x, y: game.level.start.y };
  game.portalCooldown = 0;
  game.pathQueue = [];
  game.pathPreview = null;
  game.oilWarned = false;
  revealAroundPlayer(3.4);
  refreshSight();
  updateObjective();
  announce(`Depth ${levelIndex + 1}: ${game.level.spec.name}. ${game.objective}`);
}

function refreshSight() {
  game.sightRadius = 2.1 + (SIGHT_RADIUS - 2.1) * Math.max(0, Math.min(1, game.player.oil / 100));
}

function updateObjective() {
  const { level, player } = game;
  const shut = level.doors.filter((d) => !d.open);
  const missingKey = level.keys.find((k) => !k.taken && shut.some((d) => d.colour.id === k.id));
  if (missingKey && !player.keys.has(missingKey.id)) {
    game.objective = `Find the ${missingKey.name} — a locked door bars the way on.`;
  } else if (shut.length) {
    game.objective = 'Key in hand — open the locked door and reach the exit portal.';
  } else {
    game.objective = 'The way is open — reach the glowing exit portal.';
  }
}

function announce(text) { if (statusEl) statusEl.textContent = text; }
function toast(text) { game.toast = text; game.toastT = 2.6; announce(text); }

function revealAroundPlayer(radius) {
  const { maze } = game.level;
  const cx = Math.round(game.player.px), cy = Math.round(game.player.py);
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (Math.hypot(x - cx, y - cy) <= radius) game.explored.add(cellIndex(maze.cols, x, y));
    }
  }
}

function doorOnEdge(x1, y1, x2, y2) {
  const edge = edgeKey(x1, y1, x2, y2);
  return game.level.doors.find((d) => d.edge === edge && !d.open) || null;
}

function tryStep(actor, dir, isPlayer) {
  const { maze } = game.level;
  const cell = maze.cells[cellIndex(maze.cols, actor.x, actor.y)];
  if (cell.walls[dir.wall]) return false;
  const nx = actor.x + dir.dx, ny = actor.y + dir.dy;
  const door = doorOnEdge(actor.x, actor.y, nx, ny);
  if (door) {
    if (isPlayer && game.player.keys.has(door.colour.id)) {
      door.open = true;
      game.score += SCORE.door;
      sfx.door();
      game.particles.burst((actor.x + nx) / 2, (actor.y + ny) / 2, door.colour.colour, 22, 2.4, 0.8);
      game.achievements.door = true;
      toast(`${door.colour.name} turns — the door grinds open.`);
      updateObjective();
    } else {
      if (isPlayer && game.elapsed - game.lockedToastAt > 1.6) {
        game.lockedToastAt = game.elapsed;
        sfx.locked();
        toast(`Locked. You need the ${door.colour.name}.`);
      }
      return false;
    }
  }
  actor.fromX = actor.x; actor.fromY = actor.y;
  actor.toX = nx; actor.toY = ny;
  actor.moveT = 0;
  actor.moving = true;
  if (isPlayer) actor.facing = { dx: dir.dx, dy: dir.dy };
  return true;
}

function advanceActor(actor, dt, speed, onArrive) {
  if (actor.moveT >= 1) { actor.moving = false; return true; }
  actor.moveT = Math.min(1, actor.moveT + dt * speed);
  const t = actor.moveT;
  const ease = t * t * (3 - 2 * t) * 0.25 + t * 0.75;
  actor.px = actor.fromX + (actor.toX - actor.fromX) * ease;
  actor.py = actor.fromY + (actor.toY - actor.fromY) * ease;
  if (actor.moveT >= 1) {
    actor.x = actor.toX; actor.y = actor.toY;
    actor.px = actor.x; actor.py = actor.y;
    actor.moving = false;
    if (onArrive) onArrive();
    return true;
  }
  return false;
}

function onPlayerArrive() {
  game.steps++;
  sfx.step();
  revealAroundPlayer(3.4);
  game.trail.push({ x: game.player.x, y: game.player.y });
  if (game.trail.length > 220) game.trail.shift();
  if (game.explored.size / game.level.maze.cells.length >= 0.75) game.achievements.chart = true;
  const { player, level } = game;
  for (const key of level.keys) {
    if (!key.taken && key.x === player.x && key.y === player.y) {
      key.taken = true;
      player.keys.add(key.id);
      game.score += SCORE.key;
      sfx.key();
      game.particles.burst(player.x, player.y, key.colour, 20, 2.4, 0.8);
      game.achievements.key = true;
      toast(`${key.name} taken!`);
      updateObjective();
    }
  }
  for (const item of level.items) {
    if (item.taken || item.x !== player.x || item.y !== player.y) continue;
    item.taken = true;
    if (item.kind === 'coin') { game.coins++; game.score += SCORE.coin; sfx.coin(); game.particles.burst(player.x, player.y, '#f2c14e', 10, 1.8, 0.55); }
    if (item.kind === 'gem') { game.gems++; if (game.gems >= 3) game.achievements.gems = true; game.score += SCORE.gem; sfx.gem(); game.particles.burst(player.x, player.y, '#4ee8d8', 20, 2.4, 0.8); toast('A deep gem! +150'); }
    if (item.kind === 'heart') {
      player.hearts = Math.min(player.maxHearts, player.hearts + 1);
      game.score += SCORE.heart; sfx.gem();
      game.particles.burst(player.x, player.y, '#f2506e', 16, 2, 0.7);
      toast('Heart restored.');
    }
    if (item.kind === 'oil') {
      player.oil = Math.min(100, player.oil + 45);
      game.score += SCORE.oil; sfx.oil(); game.oilWarned = false;
      game.particles.burst(player.x, player.y, '#e8873a', 16, 2, 0.7);
      toast('Lantern oil refilled.');
    }
    if (item.kind === 'scroll') {
      game.score += SCORE.scroll; sfx.scroll();
      revealAroundPlayer(9);
      game.particles.burst(player.x, player.y, '#efe3c2', 26, 3, 0.9);
      toast('Charting scroll — the map blooms around you.');
    }
  }
  for (const trap of level.traps || []) {
    if (!trap.sprung && trap.x === player.x && trap.y === player.y) {
      trap.sprung = true;
      player.oil = Math.max(0, player.oil - 12);
      game.shake = 0.3;
      sfx.hurt();
      game.particles.burst(player.x, player.y, '#c85a3a', 18, 2.4, 0.7);
      toast('Spike trap! Lantern oil spills.');
    }
  }
  if (game.portalCooldown <= 0) {
    const portal = (level.portals || []).find((pt) => pt.x === player.x && pt.y === player.y);
    if (portal) {
      const other = level.portals[portal.pair];
      game.portalCooldown = 2.5;
      game.achievements.portal = true;
      game.score += SCORE.portal;
      sfx.scroll();
      game.particles.burst(player.x, player.y, '#b89ae8', 30, 3, 0.9);
      Object.assign(player, { x: other.x, y: other.y, px: other.x, py: other.y, fromX: other.x, fromY: other.y, toX: other.x, toY: other.y, moveT: 1, moving: false });
      game.pathQueue = [];
      revealAroundPlayer(3.4);
      game.particles.burst(other.x, other.y, '#b89ae8', 30, 3, 0.9);
      toast('The rune portal folds the maze — you step out elsewhere.');
    }
  }
  if (player.x === level.exit.x && player.y === level.exit.y) clearLevel();
}

function clearLevel() {
  const { spec } = game.level;
  const parBonus = Math.max(0, Math.round((spec.par - game.elapsed) * SCORE.parBonusPerSecond));
  game.score += SCORE.exitBase + parBonus;
  if (game.mode === 'trial') game.score += timeTrialBonus(game.elapsed, spec.par);
  recordTime(localStorage, game.level.levelIndex + 1, game.elapsed, game.score);
  game.lastStars = game.elapsed <= spec.par ? 3 : game.elapsed <= spec.par * 1.6 ? 2 : 1;
  sfx.exit();
  game.particles.burst(game.level.exit.x, game.level.exit.y, game.level.spec.palette.accent, 46, 3.4, 1.1, 0.11);
  if (game.score > game.bestScore) {
    game.bestScore = game.score;
    localStorage.setItem('gloamwick-best', String(game.bestScore));
  }
  game.screen = game.level.levelIndex >= LEVELS.length - 1 ? 'victory' : 'cleared';
  announce(game.screen === 'victory' ? 'You lit the Lantern Heart. Victory!' : `Depth cleared with ${game.lastStars} stars.`);
}

function hurtPlayer(wraith) {
  if (wraith.boss) game.achievements.warden = true;
  const { player } = game;
  player.hearts--;
  player.invulnerable = 2.2;
  wraith.stun = 2.6;
  game.shake = 0.35;
  sfx.hurt();
  game.particles.burst(player.x, player.y, '#f2506e', 24, 2.8, 0.8);
  if (player.hearts <= 0) {
    game.screen = 'gameover';
    sfx.lose();
    announce('The dark takes you. Game over.');
  } else {
    toast(`A wraith tears at you! ${player.hearts} heart${player.hearts === 1 ? '' : 's'} left.`);
  }
}

function updateWraith(wraith, dt) {
  if (wraith.stun > 0) { wraith.stun -= dt; return; }
  const speed = WRAITH_SPEED + game.level.levelIndex * 0.14 + (wraith.boss ? 0.55 : 0);
  const arrived = advanceActor(wraith, dt, speed, null);
  if (!arrived) return;
  const { maze } = game.level;
  const distToPlayer = Math.hypot(wraith.x - game.player.x, wraith.y - game.player.y);
  let next = null;
  if (distToPlayer <= 7.5) {
    const path = bfsPath(maze, wraith, game.player, blockedEdges(game.level));
    if (path && path.length) {
      next = path[0];
      if (game.elapsed - game.wraithCryAt > 6) { game.wraithCryAt = game.elapsed; sfx.wraith(); }
    }
  }
  if (!next) {
    const options = openNeighbours(maze, wraith.x, wraith.y, blockedEdges(game.level))
      .filter((n) => !(n.x === wraith.fromX && n.y === wraith.fromY));
    const pool = options.length ? options : openNeighbours(maze, wraith.x, wraith.y, blockedEdges(game.level));
    if (pool.length) next = pool[Math.floor(Math.random() * pool.length)];
  }
  if (next) {
    const dir = DIRS.find((d) => wraith.x + d.dx === next.x && wraith.y + d.dy === next.y);
    if (dir) tryStep(wraith, dir, false);
  }
}

function updatePlay(dt) {
  game.elapsed += dt;
  game.portalCooldown = Math.max(0, game.portalCooldown - dt);
  updateGhost();
  const { player } = game;
  player.invulnerable = Math.max(0, player.invulnerable - dt);
  const dashing = input.dash && player.moving;
  player.oil = Math.max(0, player.oil - OIL_DRAIN * dt * (dashing ? 2.1 : 1));
  if (player.oil < 22 && !game.oilWarned) {
    game.oilWarned = true;
    toast('Lantern oil is low — the dark is closing in.');
  }
  refreshSight();
  const speed = PLAYER_SPEED * (input.dash ? 1.55 : 1);
  const arrived = advanceActor(player, dt, speed, onPlayerArrive);
  if (arrived && game.screen === 'play') {
    let stepped = false;
    if (input.lastDirection) {
      game.pathQueue = [];
      stepped = tryStep(player, DIRS.find((d) => d.dx === input.lastDirection.dx && d.dy === input.lastDirection.dy), true);
    }
    if (!stepped && game.pathQueue.length) {
      const next = game.pathQueue[0];
      const dir = DIRS.find((d) => player.x + d.dx === next.x && player.y + d.dy === next.y);
      if (dir && tryStep(player, dir, true)) game.pathQueue.shift();
      else game.pathQueue = [];
    }
  }
  if (player.moving && Math.random() < 0.5) game.particles.trail(player.px + 0.3, player.py, '#ffd98a');
  for (const wraith of game.level.wraiths) updateWraith(wraith, dt);
  for (const wraith of game.level.wraiths) {
    if (wraith.stun <= 0 && player.invulnerable <= 0
      && Math.hypot(wraith.px - player.px, wraith.py - player.py) < 0.55) {
      hurtPlayer(wraith);
      break;
    }
  }
  // Portal motes drift up from the exit once it is charted.
  if (game.explored.has(cellIndex(game.level.maze.cols, game.level.exit.x, game.level.exit.y)) && Math.random() < 0.35) {
    game.particles.trail(game.level.exit.x, game.level.exit.y, game.level.spec.palette.accent);
  }
}

function updateGhost() {
  const path = game.level.ghostPath;
  if (!path || path.length < 2) { game.ghost = null; return; }
  const t = Math.min(1, game.elapsed / game.level.spec.par);
  const pos = t * (path.length - 1);
  const i = Math.min(path.length - 2, Math.floor(pos));
  const frac = pos - i;
  game.ghost = {
    x: path[i].x + (path[i + 1].x - path[i].x) * frac,
    y: path[i].y + (path[i + 1].y - path[i].y) * frac,
  };
}

function handleClick() {
  if (!input.clickPoint) return;
  const geo = mazeGeometry(game.level);
  const cell = geo.cellAt(input.clickPoint.x, input.clickPoint.y);
  const { maze } = game.level;
  if (cell.x < 0 || cell.y < 0 || cell.x >= maze.cols || cell.y >= maze.rows) return;
  const blocked = new Set(game.level.doors
    .filter((d) => !d.open && !game.player.keys.has(d.colour.id))
    .map((d) => d.edge));
  const path = bfsPath(maze, game.player, cell, blocked);
  if (path) {
    game.pathQueue = path;
    sfx.click();
  } else {
    toast('No way there — a locked door bars that route.');
    sfx.locked();
  }
}

function updateHoverPreview() {
  game.pathPreview = null;
  if (game.screen !== 'play' || !input.hoverPoint) return;
  const geo = mazeGeometry(game.level);
  const cell = geo.cellAt(input.hoverPoint.x, input.hoverPoint.y);
  const { maze } = game.level;
  if (cell.x < 0 || cell.y < 0 || cell.x >= maze.cols || cell.y >= maze.rows) return;
  const blocked = new Set(game.level.doors
    .filter((d) => !d.open && !game.player.keys.has(d.colour.id))
    .map((d) => d.edge));
  const path = bfsPath(maze, game.player, cell, blocked);
  if (path && path.length > 1) game.pathPreview = [{ x: game.player.x, y: game.player.y }, ...path];
}

function resetRun() {
  game.elapsed = 0; game.steps = 0; game.score = 0; game.coins = 0; game.gems = 0; game.achievements = {}; game.bigView = false;
  game.runSeed = (Date.now() % 100000000) + 17;
  game.player = null;
  startLevel(0);
  game.screen = 'play';
}

function handleCommands() {
  for (const command of input.takeCommands()) {
    if (command === 'view') { game.bigView = !game.bigView; toast(game.bigView ? 'Lantern View — first-person. V to return.' : 'Back to the chart.'); }
    if (command === 'trial') { game.mode = game.mode === 'trial' ? 'descent' : 'trial'; game.modeLabel = modeLabel(game.mode); toast(game.mode === 'trial' ? 'Time Trial — beat par for double pay!' : 'Time Trial off.'); }
    if (command === 'daily') { game.mode = 'daily'; game.modeLabel = modeLabel('daily'); game.runSeed = dailySeed(); game.player = null; startLevel(game.level.levelIndex); game.screen = 'play'; toast('Daily seed — same maze for every keeper today.'); }
    if (command === 'mute') { setMuted(!isMuted()); toast(isMuted() ? 'Sound off.' : 'Sound on.'); }
    if (command === 'pause') {
      if (game.screen === 'play') game.screen = 'paused';
      else if (game.screen === 'paused') game.screen = 'play';
    }
    if (command === 'restart' && (game.screen === 'play' || game.screen === 'paused' || game.screen === 'gameover')) {
      const index = game.level.levelIndex;
      game.player.hearts = 3;
      game.player.oil = Math.max(60, game.player.oil);
      startLevel(index, game.runSeed + index * 7919 + Math.floor(Math.random() * 999));
      game.screen = 'play';
      toast('The depth reshapes itself…');
    }
    if (command === 'confirm') {
      if (game.screen === 'title') resetRun();
      else if (game.screen === 'cleared') { startLevel(game.level.levelIndex + 1); game.screen = 'play'; }
      else if (game.screen === 'victory') { game.screen = 'title'; startLevel(0); }
      else if (game.screen === 'gameover') {
        game.player.hearts = 3;
        game.player.oil = Math.max(60, game.player.oil);
        startLevel(game.level.levelIndex, game.runSeed + game.level.levelIndex * 7919 + Math.floor(Math.random() * 999));
        game.screen = 'play';
      } else if (game.screen === 'paused') game.screen = 'play';
    }
    if (command === 'click') {
      if (game.screen === 'title') resetRun();
      else if (game.screen === 'play') handleClick();
      else if (game.screen === 'cleared' || game.screen === 'victory' || game.screen === 'gameover' || game.screen === 'paused') {
        input.commands.push('confirm');
      }
    }
  }
}

function draw(time) {
  drawBackground(ctx, game.level.spec.palette);
  ctx.save();
  if (game.shake > 0) {
    ctx.translate((Math.random() - 0.5) * game.shake * 22, (Math.random() - 0.5) * game.shake * 22);
  }
  drawMaze(ctx, game, time);
  ctx.restore();
  drawHeader(ctx, game);
  drawPanel(ctx, game, time);
  if (game.bigView && game.screen === 'play') {
    drawLanternView(ctx, game, { x: 24, y: 88, w: 912, h: 688 }, time);
  }
  drawToast(ctx, game);
  if (game.screen === 'title') drawTitleScreen(ctx, game, time);
  else if (game.screen !== 'play') drawSummaryScreen(ctx, game, game.screen);
}

// Boot: a staged screenshot scene when asked, else the title over Depth 1.
const params = new URLSearchParams(location.search);
startLevel(0);
const shot = params.get('shot');
if (shot) { stageShot(game, shot); game.frozen = true; }
window.__gloamwick = game;

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  handleCommands();
  if (game.screen === 'play' && !game.frozen) updatePlay(dt);
  if (!game.frozen) game.toastT = Math.max(0, game.toastT - dt);
  game.shake = Math.max(0, game.shake - dt);
  game.particles.update(dt);
  updateHoverPreview();
  draw(now / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
