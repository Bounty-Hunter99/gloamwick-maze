// Headless logic tests for Gloamwick: every depth, many seeds, must be
// solvable — keys reachable with all doors shut, exit reachable with keys
// in hand, wraiths spawned, items placed, mazes fully connected.
//   node tools/test.mjs

import { LEVELS } from '../game/src/config.js';
import { bfsDistances, bfsPath } from '../game/src/pathfind.js';
import { castRay } from '../game/src/raycast.js';
import { blockedEdges, createLevel } from '../game/src/state.js';
import { bestTime, dailySeed, loadBoard, modeLabel, recordTime, timeTrialBonus } from '../game/src/modes.js';

let checks = 0;
let failures = 0;
function assert(condition, label) {
  checks++;
  if (!condition) { failures++; console.error(`FAIL ${label}`); }
}

for (let levelIndex = 0; levelIndex < LEVELS.length; levelIndex++) {
  for (const seed of [1, 42, 777, 20261212, 999331]) {
    const level = createLevel(levelIndex, seed + levelIndex * 131);
    const tag = `L${levelIndex + 1} seed ${seed}`;
    const open = bfsDistances(level.maze, level.start);
    assert(open.every((d) => d >= 0), `${tag}: maze fully connected`);
    assert(bfsPath(level.maze, level.start, level.exit), `${tag}: exit reachable ignoring doors`);
    const shut = bfsDistances(level.maze, level.start, blockedEdges(level));
    for (const key of level.keys) {
      assert(shut[key.y * level.maze.cols + key.x] >= 0, `${tag}: ${key.id} key reachable with doors shut`);
    }
    assert(level.doors.length === Math.min(LEVELS[levelIndex].doors, level.keys.length), `${tag}: door/key counts match`);
    assert(level.wraiths.length === LEVELS[levelIndex].wraiths, `${tag}: wraith count`);
    assert(level.items.filter((i) => i.kind === 'coin').length === LEVELS[levelIndex].coins, `${tag}: coin count`);
    assert(level.items.some((i) => i.kind === 'gem'), `${tag}: gems placed`);
    const spots = new Set(level.items.map((i) => `${i.x},${i.y}`));
    assert(spots.size === level.items.length, `${tag}: no stacked items`);
    if (levelIndex >= 1) {
      assert(level.portals.length === 2, `${tag}: portal pair placed`);
      assert(level.portals[0].pair === 1 && level.portals[1].pair === 0, `${tag}: portals linked`);
      assert(Math.hypot(level.portals[0].x - level.portals[1].x, level.portals[0].y - level.portals[1].y) > 4, `${tag}: portals far apart`);
    }
    assert(level.traps.length >= 2, `${tag}: spike traps placed (${level.traps.length})`);
    const trapSpots = new Set(level.traps.map((t) => `${t.x},${t.y}`));
    assert(trapSpots.size === level.traps.length, `${tag}: no stacked traps`);
    assert(level.ghostPath.length > 10, `${tag}: par ghost route exists`);
    assert(level.ghostPath[level.ghostPath.length - 1].x === level.exit.x, `${tag}: ghost route ends at exit`);
    if (levelIndex >= 4) assert(level.wraiths[0].boss === true, `${tag}: Gloam Warden present`);
    const ray = castRay(level, level.start.x + 0.5, level.start.y + 0.5, 0);
    assert(ray.dist > 0 && ray.dist < 70, `${tag}: raycast hits a wall (${ray.dist.toFixed(2)})`);
    const solution = bfsPath(level.maze, level.start, level.exit);
    assert(solution.length > LEVELS[levelIndex].cols, `${tag}: solution is a real journey (${solution.length} cells)`);
  }
}

// Determinism: same seed, same maze.
const a = createLevel(4, 20261212);
const b = createLevel(4, 20261212);
assert(JSON.stringify(a.maze.cells.map((c) => c.walls)) === JSON.stringify(b.maze.cells.map((c) => c.walls)), 'same seed carves the same maze');
assert(a.exit.x === b.exit.x && a.exit.y === b.exit.y, 'same seed, same exit');

// Modes: daily seed stable per day, trial bonus maths, local leaderboard.
assert(dailySeed(new Date(2026, 11, 13)) === 20261213, 'daily seed is the calendar day');
assert(dailySeed(new Date(2026, 11, 13, 23, 59)) === dailySeed(new Date(2026, 11, 13, 0, 1)), 'daily seed stable all day');
assert(timeTrialBonus(100, 215) === 1150, 'trial bonus pays 10/s under par');
assert(timeTrialBonus(300, 215) === 0, 'no trial bonus over par');
assert(timeTrialBonus(0, 600) === 1500, 'trial bonus capped');
assert(modeLabel('daily').includes('DAILY') && modeLabel('trial').includes('TRIAL'), 'mode labels read');
const store = { data: {}, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = v; } };
for (let i = 0; i < 8; i++) recordTime(store, 5, 200 - i * 10, 1000 + i);
recordTime(store, 6, 300, 2000);
assert(loadBoard(store).filter((r) => r.depth === 5).length === 5, 'leaderboard keeps top five per depth');
assert(bestTime(store, 5) === 130, 'best time is the fastest');
assert(bestTime(store, 9) === null, 'no best time before a clear');

console.log(`gloamwick logic tests: ${checks - failures}/${checks} passed`);
process.exit(failures ? 1 : 0);
