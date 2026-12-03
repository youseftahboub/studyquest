// World layout: four zones in a loop, gated by level.
//   Meadow (start, SW) -> Forest (NW, Lv 5) -> Desert (NE, Lv 10) -> Castle (SE, Lv 15)
import { T, BLOCKING } from './art.js';
import { mulberry32 } from './util.js';

export const W = 64, H = 48;

export const ZONES = [
  { id: 0, name: 'Meadow', music: 'meadow', enemies: ['slime', 'bat'], boss: 'kingslime', bossPos: [27, 42], bg: ['#87ceeb', '#5fbf4a'] },
  { id: 1, name: 'Whisper Forest', music: 'forest', enemies: ['shroom', 'shadowbat'], boss: 'eldershroom', bossPos: [5, 4], bg: ['#2c3e50', '#3f8f3a'] },
  { id: 2, name: 'Sunscorch Desert', music: 'desert', enemies: ['wraith', 'sandblob'], boss: 'pharaoh', bossPos: [58, 4], bg: ['#f6ddcc', '#e8cf8f'] },
  { id: 3, name: 'Exam Castle', music: 'castle', enemies: ['skeleton', 'phantom'], boss: 'lichking', bossPos: [47, 43], bg: ['#1b1b2a', '#4a4a58'] },
];

export const GATES = [
  { id: 'forest', level: 5, tiles: [[14, 23], [15, 23], [14, 24], [15, 24]], to: 'Whisper Forest' },
  { id: 'desert', level: 10, tiles: [[31, 10], [32, 10], [31, 11], [32, 11]], to: 'Sunscorch Desert' },
  { id: 'castle', level: 15, tiles: [[46, 23], [47, 23], [46, 24], [47, 24]], to: 'Exam Castle' },
];

export const TOWN = { x0: 3, y0: 26, x1: 24, y1: 35 };
export const SPAWN = [14, 33];

export const NPCS = [
  { id: 'healer', x: 8, y: 30, name: 'Nurse Ada' },
  { id: 'shop', x: 13, y: 30, name: 'Merchant Kip' },
  { id: 'librarian', x: 19, y: 30, name: 'Librarian Oz' },
  { id: 'sage', x: 24, y: 34, name: 'Sage Mira' }, // beside your house
];

// Walk into a door to go inside.
export const BUILDINGS = [
  { id: 'clinic', name: 'Clinic', door: [6, 29], sign: 'CLINIC' },
  { id: 'shop', name: 'Item & Gear Shop', door: [12, 29], sign: 'SHOP' },
  { id: 'library', name: 'Great Library', door: [18, 29], sign: 'LIBRARY' },
  { id: 'hall', name: 'Training Hall', door: [22, 29], sign: 'TRAINING' },
  { id: 'home', name: 'Your House', door: [22, 34], sign: 'HOME' },
];

export function zoneAt(tx, ty) {
  if (tx < 32) return ty < 24 ? 1 : 0;
  return ty < 24 ? 2 : 3;
}

export function inTown(tx, ty) {
  return tx >= TOWN.x0 && tx <= TOWN.x1 && ty >= TOWN.y0 && ty <= TOWN.y1;
}

const BASE = [T.GRASS, T.DARKGRASS, T.SAND, T.FLOOR];
const WALKABLE_DECOR = new Set([T.GRASS2, T.GRASS3, T.STONES, T.FERN, T.MUSHROOMS, T.DUNE, T.BONES, T.FLOWERS, T.TALLGRASS]);
const OBST = [[T.TREE, T.ROCK], [T.PINE], [T.CACTUS, T.ROCK_SAND], [T.PILLAR]];
const WALLS = [T.TREE, T.PINE, T.ROCK_SAND, T.WALL];

export function buildWorld() {
  const rng = mulberry32(20261201);
  const map = [];
  for (let y = 0; y < H; y++) {
    const row = [];
    for (let x = 0; x < W; x++) {
      const z = zoneAt(x, y);
      let t = BASE[z];
      const r = rng();
      if (z === 0) t = r < 0.06 ? T.FLOWERS : r < 0.11 ? T.TALLGRASS : r < 0.2 ? T.GRASS2 : r < 0.24 ? T.GRASS3 : t;
      if (z === 1) t = r < 0.05 ? T.FERN : r < 0.075 ? T.MUSHROOMS : t;
      if (z === 2) t = r < 0.08 ? T.DUNE : r < 0.095 ? T.BONES : t;
      row.push(t);
    }
    map.push(row);
  }
  const set = (x, y, t) => { if (x >= 0 && y >= 0 && x < W && y < H) map[y][x] = t; };
  const isFixed = new Set();
  const fix = (x, y, t) => { set(x, y, t); isFixed.add(y * W + x); };

  // Borders and dividers
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const z = zoneAt(x, y);
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) fix(x, y, WALLS[z]);
      if (x === 31 || x === 32 || y === 23 || y === 24) fix(x, y, WALLS[z]);
    }

  // Paths
  const path = (x0, y0, x1, y1) => {
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) for (const d of [0, 1]) if (!isFixed.has((y0 + d) * W + x)) set(x, y0 + d, T.PATH);
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (const d of [0, 1]) if (!isFixed.has(y * W + x1 + d)) set(x1 + d, y, T.PATH);
  };
  path(3, 31, 14, 25); // town street + north to forest gate
  path(14, 32, 14, 34);
  path(14, 31, 26, 41); // to meadow boss
  path(14, 22, 14, 10); // forest
  path(14, 10, 30, 10); // to desert gate
  path(5, 6, 14, 10); // forest boss
  path(33, 10, 46, 22); // desert to castle gate
  path(46, 10, 57, 5);
  path(46, 25, 46, 41); // castle hall
  for (let y = 26; y <= 44; y++) { set(46, y, T.CARPET); set(47, y, T.CARPET); }

  // Gates
  for (const g of GATES) for (const [x, y] of g.tiles) fix(x, y, T.GATE);

  // Water features
  const pond = (cx, cy, rx, ry) => {
    for (let y = cy - ry; y <= cy + ry; y++)
      for (let x = cx - rx; x <= cx + rx; x++)
        if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 && map[y][x] !== T.PATH) fix(x, y, T.WATER);
  };
  pond(7, 42, 3, 2);
  pond(22, 6, 3, 2);
  pond(52, 16, 3, 2);

  // Town buildings
  const house = (x, y) => {
    for (let i = 0; i < 3; i++) fix(x + i, y, T.ROOF);
    fix(x, y + 1, T.HOUSE);
    fix(x + 1, y + 1, T.DOOR);
    fix(x + 2, y + 1, T.HOUSE);
  };
  house(5, 28);
  house(11, 28);
  house(17, 28);
  house(21, 28);
  house(21, 33); // your house

  // Town details: fences, lamps, a well, crates and barrels by the shop, flower beds, a signpost
  for (let x = 4; x <= 9; x++) fix(x, 26, T.FENCE);
  for (let x = 16; x <= 23; x++) fix(x, 26, T.FENCE);
  for (const [x, y] of [[4, 33], [10, 33], [20, 33], [24, 30]]) fix(x, y, T.LAMP);
  fix(7, 34, T.WELL);
  fix(10, 30, T.CRATE); fix(10, 28, T.BARREL); fix(10, 29, T.BARREL);
  for (const [x, y] of [[4, 29], [16, 29], [20, 29], [24, 29]]) fix(x, y, T.FLOWERBED);
  fix(16, 33, T.SIGNPOST);
  for (const [x, y] of [[19, 35], [3, 35]]) fix(x, y, T.FRUITTREE);
  // Castle: banners on the wall, torches along the hall
  for (let x = 34; x < 62; x += 4) if (x < 45 || x > 48) fix(x, 25, T.BANNER);
  for (let y = 28; y <= 42; y += 4) { fix(44, y, T.TORCH); fix(49, y, T.TORCH); }
  // Desert oasis palms
  for (const [x, y] of [[48, 14], [56, 15], [49, 18], [55, 19]]) fix(x, y, T.PALM);

  // Scatter obstacles
  const nearKey = (x, y, pts, r) => pts.some(([px, py]) => Math.abs(px - x) <= r && Math.abs(py - y) <= r);
  const keep = [SPAWN, ...ZONES.map((z) => z.bossPos), ...GATES.flatMap((g) => g.tiles), ...NPCS.map((n) => [n.x, n.y])];
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      if (isFixed.has(y * W + x) || map[y][x] === T.PATH || map[y][x] === T.CARPET || inTown(x, y)) continue;
      if (nearKey(x, y, keep, 2)) continue;
      const z = zoneAt(x, y);
      if (z === 3) {
        if (x % 5 === 2 && y % 4 === 2) set(x, y, T.PILLAR);
        continue;
      }
      const density = z === 1 ? 0.13 : 0.07;
      if (rng() < density) set(x, y, OBST[z][Math.floor(rng() * OBST[z].length)]);
      else if (z === 0 && rng() < 0.025) set(x, y, rng() < 0.5 ? T.BUSH : T.STONES);
      else if (z === 1 && rng() < 0.02) set(x, y, T.LOG);
    }

  // Remove pockets that can't be reached from spawn (gates treated as open)
  const blocked = new Set(BLOCKING.filter((t) => t !== T.GATE));
  const seen = new Uint8Array(W * H);
  const q = [SPAWN];
  seen[SPAWN[1] * W + SPAWN[0]] = 1;
  while (q.length) {
    const [x, y] = q.pop();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen[ny * W + nx]) continue;
      if (blocked.has(map[ny][nx])) continue;
      seen[ny * W + nx] = 1;
      q.push([nx, ny]);
    }
  }
  const reachable = [];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (blocked.has(map[y][x]) || map[y][x] === T.GATE) continue;
      if (!seen[y * W + x]) set(x, y, WALLS[zoneAt(x, y)]);
      else reachable.push([x, y]);
    }

  return { map, reachable };
}
