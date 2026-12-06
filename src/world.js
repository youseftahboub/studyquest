// World layout: two regions, each four zones in a loop around a town, gated by level.
//   Act I  (Studyville):  Meadow (SW) -> Forest (NW, Lv 5) -> Desert (NE, Lv 10) -> Castle (SE, Lv 15)
//   Act II (Harborlight): Coral Coast (SW) -> Frostpeak (NW, Lv 25) -> Ember Caldera (NE, Lv 30) -> Astral Archive (SE, Lv 35)
// Both regions share one layout (same town, same paths), dressed in their own tiles.
import { T, BLOCKING } from './art.js';
import { mulberry32 } from './util.js';

export const W = 64, H = 48;

export const ZONES = [
  { id: 0, name: 'Meadow', music: 'meadow', enemies: ['slime', 'bat'], boss: 'kingslime', bossPos: [27, 42], bg: ['#87ceeb', '#5fbf4a'] },
  { id: 1, name: 'Whisper Forest', music: 'forest', enemies: ['shroom', 'shadowbat'], boss: 'eldershroom', bossPos: [5, 4], bg: ['#2c3e50', '#3f8f3a'] },
  { id: 2, name: 'Sunscorch Desert', music: 'desert', enemies: ['wraith', 'sandblob'], boss: 'pharaoh', bossPos: [58, 4], bg: ['#f6ddcc', '#e8cf8f'] },
  { id: 3, name: 'Exam Castle', music: 'castle', enemies: ['skeleton', 'phantom'], boss: 'lichking', bossPos: [47, 43], bg: ['#1b1b2a', '#4a4a58'] },
  { id: 4, name: 'Coral Coast', music: 'coast', enemies: ['crab', 'jelly'], boss: 'kraken', bossPos: [27, 42], bg: ['#7fd8ff', '#f2e2b0'] },
  { id: 5, name: 'Frostpeak', music: 'frost', enemies: ['snowling', 'icegolem'], boss: 'frostking', bossPos: [5, 4], bg: ['#cfe8ff', '#eef6ff'] },
  { id: 6, name: 'Ember Caldera', music: 'ember', enemies: ['imp', 'magmablob'], boss: 'overlord', bossPos: [58, 4], bg: ['#3a1410', '#4a3a3a'] },
  { id: 7, name: 'Astral Archive', music: 'astral', enemies: ['owl', 'starwisp'], boss: 'archon', bossPos: [47, 43], bg: ['#0e0b2a', '#2a2458'] },
];

export const REGIONS = [
  { id: 0, town: 'Studyville', zones: [0, 1, 2, 3] },
  { id: 1, town: 'Harborlight', zones: [4, 5, 6, 7], unlockedBy: 'lichking' },
];
export const regionZones = (r = 0) => REGIONS[r].zones.map((z) => ZONES[z]);
/** Act II opens once the Lich King falls. */
export const regionUnlocked = (save, r) => !REGIONS[r].unlockedBy || (save.bossesDefeated || []).includes(REGIONS[r].unlockedBy);

const GATE_TILES = [[[14, 23], [15, 23], [14, 24], [15, 24]], [[31, 10], [32, 10], [31, 11], [32, 11]], [[46, 23], [47, 23], [46, 24], [47, 24]]];
export const REGION_GATES = [
  [{ id: 'forest', level: 5, to: 'Whisper Forest' }, { id: 'desert', level: 10, to: 'Sunscorch Desert' }, { id: 'castle', level: 15, to: 'Exam Castle' }],
  [{ id: 'frost', level: 25, to: 'Frostpeak' }, { id: 'ember', level: 30, to: 'Ember Caldera' }, { id: 'astral', level: 35, to: 'Astral Archive' }],
].map((list) => list.map((g, i) => ({ ...g, tiles: GATE_TILES[i] })));
export const GATES = REGION_GATES[0];

/** Rune circles linking the acts: one behind the Lich King, one on the Coral Coast. Each sends you to the other. */
export const PORTALS = [
  { region: 0, at: [47, 45], arrive: [46, 45] },
  { region: 1, at: [18, 44], arrive: [17, 44] },
];
export const regionGates = (r = 0) => REGION_GATES[r];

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
  { id: 'vault', name: 'The Vault', door: [6, 34], sign: 'VAULT' },
];

export function zoneAt(tx, ty, region = 0) {
  const q = tx < 32 ? (ty < 24 ? 1 : 0) : ty < 24 ? 2 : 3;
  return region * 4 + q;
}

export function inTown(tx, ty) {
  return tx >= TOWN.x0 && tx <= TOWN.x1 && ty >= TOWN.y0 && ty <= TOWN.y1;
}

const BASE = [T.GRASS, T.DARKGRASS, T.SAND, T.FLOOR, T.BEACH, T.SNOW, T.ASH, T.STARFLOOR];
const OBST = [[T.TREE, T.ROCK], [T.PINE], [T.CACTUS, T.ROCK_SAND], [T.PILLAR], [T.PALM, T.CORAL], [T.SNOWPINE, T.SNOWROCK], [T.LAVAROCK, T.OBSIDIAN], [T.BOOKSHELF, T.CRYSTAL]];
const WALLS = [T.TREE, T.PINE, T.ROCK_SAND, T.WALL, T.CORAL, T.SNOWPINE, T.LAVAROCK, T.STARWALL];
const POND = [T.WATER, T.WATER, T.WATER, T.WATER, T.WATER, T.ICE, T.LAVA, T.WATER];

export function buildWorld(region = 0) {
  const R = region * 4;
  const zoneAt_ = (x, y) => zoneAt(x, y, region);
  const rng = mulberry32(20261201 + region * 977);
  const map = [];
  for (let y = 0; y < H; y++) {
    const row = [];
    for (let x = 0; x < W; x++) {
      const z = zoneAt_(x, y);
      let t = BASE[z];
      const r = rng();
      if (z === 0) t = r < 0.06 ? T.FLOWERS : r < 0.11 ? T.TALLGRASS : r < 0.2 ? T.GRASS2 : r < 0.24 ? T.GRASS3 : t;
      if (z === 1) t = r < 0.05 ? T.FERN : r < 0.075 ? T.MUSHROOMS : t;
      if (z === 2) t = r < 0.08 ? T.DUNE : r < 0.095 ? T.BONES : t;
      if (z === 4) t = r < 0.06 ? T.SHELLS : r < 0.1 ? T.SEAGRASS : t;
      if (z === 5) t = r < 0.09 ? T.SNOWDRIFT : t;
      if (z === 6) t = r < 0.07 ? T.EMBERS : t;
      if (z === 7) t = r < 0.08 ? T.STARDUST : t;
      if (region === 1 && inTown(x, y)) t = r < 0.08 ? T.GRASS2 : T.GRASS; // a green harbour square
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
      const z = zoneAt_(x, y);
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
  for (let y = 26; y <= 44; y++) { set(46, y, region ? T.STARCARPET : T.CARPET); set(47, y, region ? T.STARCARPET : T.CARPET); }

  // Gates
  for (const g of GATES) for (const [x, y] of g.tiles) fix(x, y, T.GATE);

  // Water features
  const pond = (cx, cy, rx, ry) => {
    for (let y = cy - ry; y <= cy + ry; y++)
      for (let x = cx - rx; x <= cx + rx; x++)
        if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 && map[y][x] !== T.PATH) fix(x, y, POND[zoneAt_(x, y)]);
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
  house(5, 33); // the Vault: a dungeon under the town

  // Town details: fences, lamps, a well, crates and barrels by the shop, flower beds, a signpost
  for (let x = 4; x <= 9; x++) fix(x, 26, T.FENCE);
  for (let x = 16; x <= 23; x++) fix(x, 26, T.FENCE);
  for (const [x, y] of [[4, 33], [10, 33], [20, 33], [24, 30]]) fix(x, y, T.LAMP);
  fix(10, 35, T.WELL);
  fix(10, 30, T.CRATE); fix(10, 28, T.BARREL); fix(10, 29, T.BARREL);
  for (const [x, y] of [[4, 29], [16, 29], [20, 29], [24, 29]]) fix(x, y, T.FLOWERBED);
  fix(16, 33, T.SIGNPOST);
  for (const [x, y] of [[19, 35], [3, 35]]) fix(x, y, T.FRUITTREE);
  if (region === 0) {
    // Castle: banners on the wall, torches along the hall
    for (let x = 34; x < 62; x += 4) if (x < 45 || x > 48) fix(x, 25, T.BANNER);
    for (let y = 28; y <= 42; y += 4) { fix(44, y, T.TORCH); fix(49, y, T.TORCH); }
    // Desert oasis palms
    for (const [x, y] of [[48, 14], [56, 15], [49, 18], [55, 19]]) fix(x, y, T.PALM);
  } else {
    // Astral Archive: shelves along the wall, glowing crystals along the star-carpet hall
    for (let x = 34; x < 62; x += 4) if (x < 45 || x > 48) fix(x, 25, T.BOOKSHELF);
    for (let y = 28; y <= 42; y += 4) { fix(44, y, T.CRYSTAL); fix(49, y, T.CRYSTAL); }
    // Caldera: obsidian spires around the lava pool
    for (const [x, y] of [[48, 14], [56, 15], [49, 18], [55, 19]]) fix(x, y, T.OBSIDIAN);
    // Harbour: a pier of crates and barrels by the shore
    for (const [x, y] of [[4, 37], [5, 37], [9, 38]]) fix(x, y, T.CRATE);
  }

  // Scatter obstacles
  const nearKey = (x, y, pts, r) => pts.some(([px, py]) => Math.abs(px - x) <= r && Math.abs(py - y) <= r);
  fix(PORTALS[region].at[0], PORTALS[region].at[1], T.PORTAL);
  fix(PORTALS[region].arrive[0], PORTALS[region].arrive[1], BASE[region * 4 + (region ? 0 : 3)]);
  const keep = [SPAWN, PORTALS[region].at, ...regionZones(region).map((z) => z.bossPos), ...GATES.flatMap((g) => g.tiles), ...NPCS.map((n) => [n.x, n.y])];
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      if (isFixed.has(y * W + x) || map[y][x] === T.PATH || map[y][x] === T.CARPET || map[y][x] === T.STARCARPET || inTown(x, y)) continue;
      if (nearKey(x, y, keep, 2)) continue;
      const z = zoneAt_(x, y);
      if (z === 3 || z === 7) {
        if (x % 5 === 2 && y % 4 === 2) set(x, y, z === 3 ? T.PILLAR : T.BOOKSHELF);
        else if (z === 7 && x % 5 === 4 && y % 4 === 0 && rng() < 0.4) set(x, y, T.CRYSTAL);
        continue;
      }
      const density = z === 1 || z === 5 ? 0.13 : 0.07;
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
      if (!seen[y * W + x]) set(x, y, WALLS[zoneAt_(x, y)]);
      else reachable.push([x, y]);
    }

  return { map, reachable };
}
