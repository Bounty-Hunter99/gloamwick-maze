// Run modes beyond the plain descent: a daily seed everyone shares, a
// time-trial clock that pays double under par, and a local leaderboard of
// best depth times kept in localStorage. Pure helpers — no DOM — so the
// headless tests can prove the maths.

export function dailySeed(date = new Date()) {
  // One seed per calendar day: same maze for every keeper who shows up.
  return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
}

export function timeTrialBonus(elapsed, par) {
  // Under par the clock pays: +10 a second, capped, doubled in time trial.
  if (elapsed >= par) return 0;
  return Math.min(1500, Math.round((par - elapsed) * 10));
}

export function modeLabel(mode) {
  if (mode === 'daily') return 'DAILY SEED · SAME MAZE FOR ALL';
  if (mode === 'trial') return 'TIME TRIAL · BEAT PAR, DOUBLE PAY';
  return '12 DEPTHS · BOSS · GHOST RACE · PORTALS';
}

const BOARD_KEY = 'gloamwick-best-times';

export function loadBoard(storage) {
  try {
    const raw = storage?.getItem(BOARD_KEY);
    const rows = raw ? JSON.parse(raw) : [];
    return Array.isArray(rows) ? rows.filter((r) => r && Number.isFinite(r.time)) : [];
  } catch { return []; }
}

export function recordTime(storage, depth, time, score) {
  const rows = loadBoard(storage);
  rows.push({ depth, time: Math.round(time), score });
  rows.sort((a, b) => a.depth - b.depth || a.time - b.time);
  const kept = [];
  const perDepth = new Map();
  for (const row of rows) {
    const n = (perDepth.get(row.depth) || 0) + 1;
    perDepth.set(row.depth, n);
    if (n <= 5) kept.push(row); // top five per depth survive
  }
  try { storage?.setItem(BOARD_KEY, JSON.stringify(kept)); } catch { /* private mode */ }
  return kept;
}

export function bestTime(storage, depth) {
  const rows = loadBoard(storage).filter((r) => r.depth === depth);
  return rows.length ? Math.min(...rows.map((r) => r.time)) : null;
}
