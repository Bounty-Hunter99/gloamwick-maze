// Breadth-first search over the maze graph: the exit placement, the wraith
// hunt, click-to-walk and the solvability proof all share these two walks.

import { cellIndex, openNeighbours } from './maze-gen.js';

export function bfsDistances(maze, start, blockedEdges = null) {
  const dist = new Array(maze.cols * maze.rows).fill(-1);
  const queue = [start];
  dist[cellIndex(maze.cols, start.x, start.y)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    const d = dist[cellIndex(maze.cols, current.x, current.y)];
    for (const next of openNeighbours(maze, current.x, current.y, blockedEdges)) {
      const i = cellIndex(maze.cols, next.x, next.y);
      if (dist[i] !== -1) continue;
      dist[i] = d + 1;
      queue.push(next);
    }
  }
  return dist;
}

export function bfsPath(maze, start, goal, blockedEdges = null) {
  if (start.x === goal.x && start.y === goal.y) return [];
  const cameFrom = new Map();
  const seen = new Set([cellIndex(maze.cols, start.x, start.y)]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    for (const next of openNeighbours(maze, current.x, current.y, blockedEdges)) {
      const i = cellIndex(maze.cols, next.x, next.y);
      if (seen.has(i)) continue;
      seen.add(i);
      cameFrom.set(i, current);
      if (next.x === goal.x && next.y === goal.y) {
        const path = [{ x: next.x, y: next.y }];
        let cursor = current;
        while (!(cursor.x === start.x && cursor.y === start.y)) {
          path.push({ x: cursor.x, y: cursor.y });
          cursor = cameFrom.get(cellIndex(maze.cols, cursor.x, cursor.y));
        }
        return path.reverse();
      }
      queue.push(next);
    }
  }
  return null;
}

export function farthestCell(maze, dist) {
  let best = { x: 0, y: 0 }, bestDist = -1;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const d = dist[cellIndex(maze.cols, x, y)];
      if (d > bestDist) { bestDist = d; best = { x, y }; }
    }
  }
  return { cell: best, dist: bestDist };
}
