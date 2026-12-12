// Procedural maze carving. A recursive-backtracker gives long winding
// corridors; braiding then knocks through a share of dead ends so the maze
// has loops — a wrong turn costs time, but a wraith can be dodged around one.

export const DIRS = [
  { dx: 0, dy: -1, wall: 0, opposite: 2, name: 'north' },
  { dx: 1, dy: 0, wall: 1, opposite: 3, name: 'east' },
  { dx: 0, dy: 1, wall: 2, opposite: 0, name: 'south' },
  { dx: -1, dy: 0, wall: 3, opposite: 1, name: 'west' },
];

export function cellIndex(cols, x, y) { return y * cols + x; }
export function inBounds(cols, rows, x, y) { return x >= 0 && y >= 0 && x < cols && y < rows; }

export function generateMaze(cols, rows, rng, braidShare = 0.16) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: [true, true, true, true], visited: false });
    }
  }
  const at = (x, y) => cells[cellIndex(cols, x, y)];
  const stack = [at(0, 0)];
  at(0, 0).visited = true;
  while (stack.length) {
    const current = stack[stack.length - 1];
    const options = DIRS.filter((d) => {
      const nx = current.x + d.dx, ny = current.y + d.dy;
      return inBounds(cols, rows, nx, ny) && !at(nx, ny).visited;
    });
    if (!options.length) { stack.pop(); continue; }
    const dir = rng.pick(options);
    const next = at(current.x + dir.dx, current.y + dir.dy);
    current.walls[dir.wall] = false;
    next.walls[dir.opposite] = false;
    next.visited = true;
    stack.push(next);
  }
  // Braid: open extra passages out of dead ends to create loops.
  for (const cell of cells) {
    const open = cell.walls.filter((w) => !w).length;
    if (open !== 1 || rng.next() > braidShare) continue;
    const closed = DIRS.filter((d) => cell.walls[d.wall] && inBounds(cols, rows, cell.x + d.dx, cell.y + d.dy));
    if (!closed.length) continue;
    const dir = rng.pick(closed);
    cell.walls[dir.wall] = false;
    at(cell.x + dir.dx, cell.y + dir.dy).walls[dir.opposite] = false;
  }
  return { cols, rows, cells };
}

export function openNeighbours(maze, x, y, blockedEdges = null) {
  const cell = maze.cells[cellIndex(maze.cols, x, y)];
  const result = [];
  for (const dir of DIRS) {
    if (cell.walls[dir.wall]) continue;
    const nx = x + dir.dx, ny = y + dir.dy;
    if (!inBounds(maze.cols, maze.rows, nx, ny)) continue;
    if (blockedEdges && blockedEdges.has(edgeKey(x, y, nx, ny))) continue;
    result.push({ x: nx, y: ny, dir });
  }
  return result;
}

// A passage between two cells, named the same from either side.
export function edgeKey(x1, y1, x2, y2) {
  return x1 < x2 || (x1 === x2 && y1 < y2) ? `${x1},${y1}-${x2},${y2}` : `${x2},${y2}-${x1},${y1}`;
}

export function deadEnds(maze) {
  return maze.cells.filter((c) => c.walls.filter((w) => !w).length === 1);
}
