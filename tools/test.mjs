// Headless logic tests for Gloamwick: every depth, many seeds, must be
// solvable — keys reachable with all doors shut, exit reachable with keys
// in hand, wraiths spawned, items placed, mazes fully connected.
//   node tools/test.mjs

import { LEVELS } from '../game/src/config.js';
import { bfsDistances, bfsPath } from '../game/src/pathfind.js';
import { blockedEdges, createLevel } from '../game/src/state.js';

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
    const solution = bfsPath(level.maze, level.start, level.exit);
    assert(solution.length > LEVELS[levelIndex].cols, `${tag}: solution is a real journey (${solution.length} cells)`);
  }
}

// Determinism: same seed, same maze.
const a = createLevel(4, 20261212);
const b = createLevel(4, 20261212);
assert(JSON.stringify(a.maze.cells.map((c) => c.walls)) === JSON.stringify(b.maze.cells.map((c) => c.walls)), 'same seed carves the same maze');
assert(a.exit.x === b.exit.x && a.exit.y === b.exit.y, 'same seed, same exit');

console.log(`gloamwick logic tests: ${checks - failures}/${checks} passed`);
process.exit(failures ? 1 : 0);
