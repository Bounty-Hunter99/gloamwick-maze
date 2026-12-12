// Screenshot staging (?shot=cover|title|hunt|cleared): each scene plays the
// real game into a rich moment — mid-descent with the map half charted, a
// key in hand, wraiths in the lantern light and the exit portal in sight —
// then freezes it for the camera. Same code paths a player walks.

import { cellIndex } from './maze-gen.js';
import { bfsDistances, bfsPath } from './pathfind.js';

function revealAround(game, cx, cy, radius) {
  const { maze } = game.level;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (Math.hypot(x - cx, y - cy) <= radius) game.explored.add(cellIndex(maze.cols, x, y));
    }
  }
}

function chartJourney(game, uptoShare) {
  const { level } = game;
  const solution = bfsPath(level.maze, level.start, level.exit) || [];
  const stop = Math.floor(solution.length * uptoShare);
  for (let i = 0; i <= stop; i++) revealAround(game, solution[i].x, solution[i].y, 3.1);
  // Side branches the keeper poked into along the way.
  const dist = bfsDistances(level.maze, level.start);
  const stopDist = dist[cellIndex(level.maze.cols, solution[stop].x, solution[stop].y)];
  for (const cell of level.maze.cells) {
    if (dist[cellIndex(level.maze.cols, cell.x, cell.y)] <= stopDist + 2 && (cell.x * 7 + cell.y * 13) % 3 !== 0) {
      game.explored.add(cellIndex(level.maze.cols, cell.x, cell.y));
    }
  }
  return solution[Math.min(stop, solution.length - 1)];
}

function placePlayer(game, cell) {
  Object.assign(game.player, {
    x: cell.x, y: cell.y, px: cell.x, py: cell.y,
    fromX: cell.x, fromY: cell.y, toX: cell.x, toY: cell.y, moveT: 1, moving: false,
  });
}

function placeWraithsNear(game, offsets) {
  game.level.wraiths.forEach((wraith, i) => {
    const [dx, dy] = offsets[i % offsets.length];
    const x = Math.max(0, Math.min(game.level.maze.cols - 1, game.player.x + dx));
    const y = Math.max(0, Math.min(game.level.maze.rows - 1, game.player.y + dy));
    Object.assign(wraith, { x, y, px: x, py: y, fromX: x, fromY: y, toX: x, toY: y, moveT: 1 });
    revealAround(game, x, y, 1.6);
  });
}

export function stageShot(game, name) {
  if (name === 'cover') {
    game.startLevel(4, 20261212);
    const cell = chartJourney(game, 0.58);
    placePlayer(game, cell);
    revealAround(game, game.level.exit.x, game.level.exit.y, 2.6);
    for (const key of game.level.keys) revealAround(game, key.x, key.y, 1.8);
    game.player.keys.add(game.level.keys[0].id);
    game.level.keys[0].taken = true;
    placeWraithsNear(game, [[-4, -2], [5, 2], [-2, 4]]);
    Object.assign(game, {
      screen: 'play', elapsed: 107, steps: 238, score: 1840, coins: 17, gems: 2,
      objective: 'Brass Key in hand — reach the exit portal, wraiths permitting.',
      toast: 'Ruby Key glints somewhere east…', toastT: 2.4,
    });
    game.player.hearts = 3;
    game.player.oil = 68;
    game.updateObjective();
    game.objective = 'Brass Key in hand — reach the exit portal, wraiths permitting.';
  } else if (name === 'title') {
    game.startLevel(1, 4242);
    const cell = chartJourney(game, 0.4);
    placePlayer(game, cell);
    revealAround(game, game.level.exit.x, game.level.exit.y, 2.2);
    Object.assign(game, { screen: 'title', elapsed: 0, steps: 0, score: 0, coins: 0, gems: 0 });
  } else if (name === 'hunt') {
    game.startLevel(6, 777001);
    const cell = chartJourney(game, 0.72);
    placePlayer(game, cell);
    revealAround(game, game.level.exit.x, game.level.exit.y, 2.6);
    for (const key of game.level.keys) revealAround(game, key.x, key.y, 1.8);
    game.player.keys.add(game.level.keys[0].id);
    game.level.keys[0].taken = true;
    if (game.level.keys[1]) { game.player.keys.add(game.level.keys[1].id); game.level.keys[1].taken = true; }
    placeWraithsNear(game, [[-3, 1], [3, -2], [1, 4], [-5, -3]]);
    Object.assign(game, {
      screen: 'play', elapsed: 264, steps: 512, score: 3265, coins: 29, gems: 3,
      toast: 'The wraiths have your scent!', toastT: 2.4,
    });
    game.player.hearts = 2;
    game.player.oil = 24;
    game.objective = 'Oil is low — find a flask or run for the portal.';
  } else if (name === 'cleared') {
    game.startLevel(2, 13579);
    const cell = chartJourney(game, 0.96);
    placePlayer(game, game.level.exit);
    revealAround(game, game.level.exit.x, game.level.exit.y, 3);
    void cell;
    Object.assign(game, {
      screen: 'cleared', elapsed: 118, steps: 301, score: 2475, coins: 19, gems: 3, lastStars: 3,
    });
    game.player.hearts = 3;
    game.player.oil = 57;
  }
  game.refreshSight();
}
