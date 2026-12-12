// One depth of the descent, built whole: the carved maze, the exit at its
// farthest reach, locked doors with their keys placed where they can always
// be reached first, treasure in the dead ends, and wraiths on patrol.
// Pure data — no DOM — so the headless tests can prove every level solvable.

import { KEY_COLOURS, LEVELS } from './config.js';
import { deadEnds, edgeKey, generateMaze, openNeighbours } from './maze-gen.js';
import { bfsDistances, bfsPath, farthestCell } from './pathfind.js';
import { makeRng } from './rng.js';

export function createLevel(levelIndex, seed) {
  const spec = LEVELS[levelIndex];
  const rng = makeRng(seed);
  const maze = generateMaze(spec.cols, spec.rows, rng);
  const start = { x: 0, y: spec.rows - 1 };
  const fromStart = bfsDistances(maze, start);
  const exit = farthestCell(maze, fromStart).cell;

  const doors = placeDoors(maze, spec, rng, start, exit);
  const blocked = new Set(doors.map((d) => d.edge));
  const reachable = bfsDistances(maze, start, blocked);
  const taken = new Set([`${start.x},${start.y}`, `${exit.x},${exit.y}`]);
  const claim = (cell) => { taken.add(`${cell.x},${cell.y}`); return cell; };
  const freeCell = (predicate) => {
    const options = maze.cells.filter((c) => !taken.has(`${c.x},${c.y}`) && predicate(c));
    return options.length ? claim(rng.pick(options)) : null;
  };

  // Keys wait in the part of the maze no locked door guards, far from start.
  const keys = doors.map((door, i) => {
    const cell = freeCell((c) => reachable[c.y * maze.cols + c.x] > 6)
      || freeCell((c) => reachable[c.y * maze.cols + c.x] >= 0);
    return { ...KEY_COLOURS[i % KEY_COLOURS.length], x: cell.x, y: cell.y, taken: false };
  });

  // Treasure favours dead ends: the wrong turn still pays something.
  const ends = rng.shuffle(deadEnds(maze).filter((c) => !taken.has(`${c.x},${c.y}`)));
  const items = [];
  const addItem = (kind, cell) => { if (cell) items.push({ kind, x: cell.x, y: cell.y, taken: false }); };
  for (let i = 0; i < Math.min(3, ends.length); i++) addItem('gem', claim(ends[i]));
  for (let i = 0; i < spec.coins; i++) {
    addItem('coin', freeCell((c) => fromStart[c.y * maze.cols + c.x] > 2));
  }
  addItem('heart', freeCell((c) => fromStart[c.y * maze.cols + c.x] > 8));
  addItem('oil', freeCell((c) => fromStart[c.y * maze.cols + c.x] > 8));
  addItem('oil', freeCell((c) => fromStart[c.y * maze.cols + c.x] > 14));
  addItem('scroll', freeCell((c) => fromStart[c.y * maze.cols + c.x] > 10));

  const wraiths = [];
  for (let i = 0; i < spec.wraiths; i++) {
    const cell = freeCell((c) => fromStart[c.y * maze.cols + c.x] > spec.cols * 0.55);
    if (cell) wraiths.push(makeWraith(cell, i));
  }
  // From Depth 5 the first wraith is the Gloam Warden: twice the size,
  // crowned, faster, and it guards the exit's neighbourhood.
  if (levelIndex >= 4 && wraiths.length) {
    wraiths[0].boss = true;
    wraiths[0].name = 'Gloam Warden';
  }

  // A linked portal pair: step in one rune ring, out the other. Placed far
  // apart so the shortcut (or the trap of taking it) is a real choice.
  const portals = [];
  if (levelIndex >= 1) {
    const a = freeCell((c) => fromStart[c.y * maze.cols + c.x] > 8);
    const b = a && freeCell((c) => Math.hypot(c.x - a.x, c.y - a.y) > spec.cols * 0.45);
    if (a && b) portals.push({ x: a.x, y: a.y, pair: 1 }, { x: b.x, y: b.y, pair: 0 });
  }

  // Spike traps on corridors the solution is likely to cross.
  const traps = [];
  const trapCount = Math.min(10, 2 + levelIndex);
  for (let i = 0; i < trapCount; i++) {
    const cell = freeCell((c) => fromStart[c.y * maze.cols + c.x] > 6);
    if (cell) traps.push({ x: cell.x, y: cell.y, sprung: false, phase: i * 1.3 });
  }

  // The par ghost races the true solution route at par pace.
  const ghostPath = [{ ...start }, ...(bfsPath(maze, start, exit) || [])];

  return { spec, levelIndex, seed, maze, start, exit, doors, keys, items, wraiths, portals, traps, ghostPath };
}

function placeDoors(maze, spec, rng, start, exit) {
  const doors = [];
  const candidates = [];
  for (const cell of maze.cells) {
    for (const next of openNeighbours(maze, cell.x, cell.y)) {
      if (cell.x < next.x || (cell.x === next.x && cell.y < next.y)) {
        candidates.push({ a: { x: cell.x, y: cell.y }, b: { x: next.x, y: next.y } });
      }
    }
  }
  rng.shuffle(candidates);
  for (const candidate of candidates) {
    if (doors.length >= spec.doors) break;
    const touchesExit = (c) => c.x === exit.x && c.y === exit.y;
    const touchesStart = (c) => c.x === start.x && c.y === start.y;
    if (touchesStart(candidate.a) || touchesStart(candidate.b)) continue;
    // A door may guard the exit itself, but never seal the maze: with every
    // door shut, the exit must still be reachable once keys are in hand, so
    // the first door is allowed on the exit approach and later doors must
    // leave a key-reachable region big enough to hold their keys.
    const trial = new Set([...doors.map((d) => d.edge), edgeKey(candidate.a.x, candidate.a.y, candidate.b.x, candidate.b.y)]);
    const reach = bfsDistances(maze, start, trial);
    const reachableCount = reach.filter((d) => d > 6).length;
    if (reachableCount < 12) continue;
    if (!touchesExit(candidate.a) && !touchesExit(candidate.b) && doors.length === 0 && rng.next() < 0.45) continue;
    doors.push({
      ...candidate,
      edge: edgeKey(candidate.a.x, candidate.a.y, candidate.b.x, candidate.b.y),
      colour: KEY_COLOURS[doors.length % KEY_COLOURS.length],
      open: false,
    });
  }
  return doors;
}

export function makeWraith(cell, index) {
  return {
    x: cell.x, y: cell.y, px: cell.x, py: cell.y,
    fromX: cell.x, fromY: cell.y, toX: cell.x, toY: cell.y,
    moveT: 1, phase: index * 1.7, stun: 0,
  };
}

export function blockedEdges(level) {
  return new Set(level.doors.filter((d) => !d.open).map((d) => d.edge));
}
