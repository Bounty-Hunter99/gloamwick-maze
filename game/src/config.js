// Gloamwick — The Lantern Maze. Shared constants, level table and palettes.
// Every depth is a bigger, meaner maze with its own colours, so a run reads
// as a descent: moss crypt, frost vault, ember deep, violet hollow and on.

export const VIEW = { width: 1280, height: 800 };
export const MAZE_BOX = { x: 24, y: 88, w: 912, h: 688 };
export const PANEL = { x: 956, y: 88, w: 300, h: 688 };

export const LEVELS = [
  { name: 'Moss Crypt', cols: 19, rows: 14, wraiths: 1, doors: 1, coins: 14, par: 75,
    palette: { floorA: '#3d6b52', floorB: '#2f5741', wall: '#6fae82', wallTop: '#a8dcb4', glow: '#ffd98a', accent: '#8fe3b0', fog: '#0a120e' } },
  { name: 'Frost Vault', cols: 23, rows: 17, wraiths: 2, doors: 1, coins: 18, par: 105,
    palette: { floorA: '#3a5a85', floorB: '#2e4a6e', wall: '#6b9ad0', wallTop: '#b8e2ff', glow: '#ffe9a8', accent: '#9fe8ff', fog: '#08101c' } },
  { name: 'Amber Galleries', cols: 27, rows: 20, wraiths: 2, doors: 2, coins: 22, par: 140,
    palette: { floorA: '#6b5028', floorB: '#543e1e', wall: '#c9973f', wallTop: '#ffd98a', glow: '#fff0b0', accent: '#ffc46b', fog: '#140e06' } },
  { name: 'Violet Hollow', cols: 31, rows: 23, wraiths: 3, doors: 2, coins: 26, par: 175,
    palette: { floorA: '#553d80', floorB: '#453064', wall: '#9668d8', wallTop: '#cdb0ff', glow: '#ffd98a', accent: '#c9a0ff', fog: '#0e0818' } },
  { name: 'Ember Deep', cols: 35, rows: 26, wraiths: 3, doors: 2, coins: 30, par: 215,
    palette: { floorA: '#75402e', floorB: '#5c3122', wall: '#d86a44', wallTop: '#ffb08a', glow: '#ffe9a8', accent: '#ff9a6b', fog: '#160a07' } },
  { name: 'Tidebound Maze', cols: 39, rows: 29, wraiths: 4, doors: 3, coins: 34, par: 260,
    palette: { floorA: '#2c6b80', floorB: '#215263', wall: '#45a8bf', wallTop: '#96e8f5', glow: '#fff0b0', accent: '#6be8d8', fog: '#06141a' } },
  { name: 'Gloam Gardens', cols: 43, rows: 32, wraiths: 4, doors: 3, coins: 38, par: 310,
    palette: { floorA: '#4f6b3a', floorB: '#3e552d', wall: '#86c052', wallTop: '#c8f596', glow: '#ffd98a', accent: '#c8ff8a', fog: '#0c1407' } },
  { name: 'The Lantern Heart', cols: 47, rows: 35, wraiths: 5, doors: 3, coins: 44, par: 370,
    palette: { floorA: '#63486e', floorB: '#4d3757', wall: '#bf6aa8', wallTop: '#ffb8e8', glow: '#fff0b0', accent: '#ff9ad8', fog: '#120a14' } },
  { name: 'Sunken Choir', cols: 51, rows: 38, wraiths: 5, doors: 3, coins: 48, par: 420,
    palette: { floorA: '#2c5a73', floorB: '#21475c', wall: '#4598bf', wallTop: '#9ae0f5', glow: '#ffe9a8', accent: '#8ae8ff', fog: '#050f16' } },
  { name: 'Cinder Vaults', cols: 55, rows: 41, wraiths: 6, doors: 3, coins: 52, par: 475,
    palette: { floorA: '#703824', floorB: '#572b1a', wall: '#e87f42', wallTop: '#ffc08a', glow: '#fff0b0', accent: '#ffb06b', fog: '#160803' } },
  { name: 'Moonlit Thicket', cols: 59, rows: 44, wraiths: 6, doors: 3, coins: 56, par: 535,
    palette: { floorA: '#365747', floorB: '#294237', wall: '#6bb894', wallTop: '#b8f5d2', glow: '#eaffea', accent: '#b0ffd8', fog: '#060f0a' } },
  { name: 'Gloamwick Crown', cols: 63, rows: 47, wraiths: 7, doors: 3, coins: 60, par: 600,
    palette: { floorA: '#553d73', floorB: '#423059', wall: '#a37fe0', wallTop: '#d8c2ff', glow: '#fff0b0', accent: '#ffd88a', fog: '#0d0716' } },
];

export const KEY_COLOURS = [
  { id: 'brass', name: 'Brass Key', colour: '#f2c14e', dark: '#8a6414' },
  { id: 'ruby', name: 'Ruby Key', colour: '#f2506e', dark: '#8a1f36' },
  { id: 'azure', name: 'Azure Key', colour: '#4ea8f2', dark: '#1f4d8a' },
];

export const SCORE = { coin: 25, gem: 150, key: 100, door: 75, heart: 50, oil: 40, scroll: 60, portal: 60, exitBase: 500, parBonusPerSecond: 5 };
export const PLAYER_SPEED = 5.4;      // cells per second
export const WRAITH_SPEED = 3.1;      // cells per second, rises per level
export const OIL_DRAIN = 0.55;        // percent per second
export const SIGHT_RADIUS = 4.6;      // cells of lantern light at full oil
