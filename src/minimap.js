// Minimap in the HUD and a full-screen map. Areas you haven't unlocked are greyed out.
import { T, ON_PLAZA } from './art.js';
import { BUILDINGS, W, H, zoneAt, regionZones, regionGates } from './world.js';

const TILE_COL = {
  [T.GRASS]: '#5fbf4a', [T.FLOWERS]: '#6cc455', [T.TALLGRASS]: '#4ea83c', [T.PATH]: '#d8bd8f', [T.WATER]: '#3b8bd9',
  [T.TREE]: '#2e7d32', [T.ROCK]: '#8d8d8d', [T.SAND]: '#e8cf8f', [T.CACTUS]: '#2e8b57', [T.FLOOR]: '#6b6b7b',
  [T.WALL]: '#34343f', [T.GATE]: '#c0c4c8', [T.GATE_OPEN]: '#d8bd8f', [T.ROOF]: '#c0392b', [T.HOUSE]: '#f5e6c8',
  [T.DOOR]: '#6d4c41', [T.DARKGRASS]: '#3f8f3a', [T.PINE]: '#1e5e3a', [T.PILLAR]: '#bdc3c7', [T.CARPET]: '#a93242',
  [T.ROCK_SAND]: '#a08c6c', [T.GRASS2]: '#5fbf4a', [T.GRASS3]: '#5fbf4a', [T.STONES]: '#7fb06c', [T.BUSH]: '#2e7d32',
  [T.FENCE]: '#8d6e63', [T.LAMP]: '#455a64', [T.WELL]: '#90a4ae', [T.CRATE]: '#a1887f', [T.BARREL]: '#8d6e63', [T.FLOWERBED]: '#e91e63',
  [T.SIGNPOST]: '#a1887f', [T.FRUITTREE]: '#388e3c', [T.MUSHROOMS]: '#3f8f3a', [T.LOG]: '#6d4c41', [T.FERN]: '#3f8f3a', [T.BONES]: '#e8cf8f',
  [T.DUNE]: '#e3c886', [T.PALM]: '#2e8b57', [T.BANNER]: '#8e2430', [T.TORCH]: '#ff9800', [T.WATER2]: '#3b8bd9',
  [T.BEACH]: '#f2e2b0', [T.SHELLS]: '#f2d8c0', [T.SEAGRASS]: '#cfdca0', [T.CORAL]: '#ff6f91', [T.SNOW]: '#eef6ff', [T.SNOWDRIFT]: '#dbe9f7',
  [T.SNOWPINE]: '#2e6b5a', [T.SNOWROCK]: '#8fa3b8', [T.ICE]: '#9fd3f0', [T.ASH]: '#4a3a3a', [T.EMBERS]: '#6b3a2a', [T.LAVAROCK]: '#2e2222',
  [T.LAVA]: '#e2491b', [T.LAVA2]: '#e2491b', [T.OBSIDIAN]: '#1d1530', [T.STARFLOOR]: '#221d4f', [T.STARDUST]: '#2a2560', [T.BOOKSHELF]: '#5b3a29',
  [T.CRYSTAL]: '#a9e4ff', [T.STARWALL]: '#120e30', [T.STARCARPET]: '#3a33a0',
  [T.ASPHALT]: '#3a3d4a', [T.ASPHALT2]: '#3a3d4a', [T.PLAZA]: '#8f96a8', [T.NEONSIGN]: '#ff3df2', [T.CAR]: '#2d6cdf', [T.VENDING]: '#d63c6b',
  [T.CITYWALL]: '#1d2030', [T.CIRCUIT]: '#1c2a2a', [T.CABLES]: '#24403c', [T.SERVERRACK]: '#2c3140', [T.COOLANT]: '#0d6b7a', [T.COOLANT2]: '#0d6b7a',
  [T.ROOFTOP]: '#7d8590', [T.VENT]: '#9aa3ad', [T.ANTENNA]: '#b0b8c2', [T.SKYLIGHT]: '#5ab8e6', [T.GRIDFLOOR]: '#0d1430', [T.DATAPOOL]: '#06142b',
  [T.DATAPOOL2]: '#06142b', [T.CORE]: '#3df2ff', [T.DATACARPET]: '#121a3a', [T.HOLOTREE]: '#1aa7b8', [T.GRIDWALL]: '#050814', [T.PORTAL]: '#9b7bff',
};
for (const [k, v] of Object.entries(ON_PLAZA)) TILE_COL[v] = TILE_COL[k];

function grey(hex) {
  const n = parseInt(hex.slice(1), 16);
  const g = Math.round((((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) * 0.45 + 30);
  return `rgb(${g},${g},${g + 6})`;
}

/** Which of the 4 zones of a region you can walk into (by quadrant). */
export function unlockedZones(save, region = 0) {
  const open = save.gatesOpened || [];
  return [true, ...regionGates(region).map((g) => open.includes(g.id))];
}

let cache = { key: '', canvas: null };
/** The map painted at `px` pixels per tile, with locked zones greyed. */
export function baseMap(scene, px) {
  const r = scene.region || 0;
  const unlocked = unlockedZones(scene.app.save, r);
  const key = `${r}:${px}:${unlocked.join()}`;
  if (cache.key === key) return cache.canvas;
  const c = document.createElement('canvas');
  c.width = W * px;
  c.height = H * px;
  const ctx = c.getContext('2d');
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const t = scene.layer.getTileAt(x, y)?.index ?? T.GRASS;
      const col = TILE_COL[t] || '#000';
      ctx.fillStyle = unlocked[zoneAt(x, y, r) % 4] ? col : grey(col);
      ctx.fillRect(x * px, y * px, px, px);
    }
  cache = { key, canvas: c };
  return c;
}

/** Draws the small HUD map each tick. */
export function drawMinimap(scene, canvas) {
  const px = 2;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(baseMap(scene, px), 0, 0);
  const unlocked = unlockedZones(scene.app.save, scene.region || 0);
  // guardians still standing in areas you can reach
  for (const z of regionZones(scene.region || 0)) {
    if (!unlocked[z.id % 4] || scene.app.save.bossesDefeated.includes(z.boss)) continue;
    ctx.fillStyle = '#f1c40f';
    ctx.fillRect(z.bossPos[0] * px - 1, z.bossPos[1] * px - 1, 4, 4);
  }
  // you (blinking)
  const blink = Math.floor(performance.now() / 400) % 2;
  const x = (scene.player.x / 16) * px, y = (scene.player.y / 16) * px;
  ctx.fillStyle = '#1b1b2a';
  ctx.fillRect(x - 3, y - 3, 6, 6);
  ctx.fillStyle = blink ? '#ffffff' : '#ff4757';
  ctx.fillRect(x - 2, y - 2, 4, 4);
}

/** Paints the large map for the full-screen view, with labels. */
export function drawFullMap(scene, canvas) {
  const px = 8;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(baseMap(scene, px), 0, 0);
  const save = scene.app.save;
  const r = scene.region || 0, ZONES = regionZones(r), GATES = regionGates(r);
  const unlocked = unlockedZones(save, r);
  const label = (text, x, y, size = 18, color = '#fff') => {
    ctx.font = `700 ${size}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(15,15,30,.85)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  };
  const centers = [[16, 36], [16, 12], [48, 12], [48, 36]];
  ZONES.forEach((z, i) => {
    const [cx, cy] = z.label || centers[i];
    const gate = GATES[i - 1];
    label(z.name, cx * px, (cy - 2) * px, 22, unlocked[i] ? '#fff' : '#c9c9d6');
    if (!unlocked[i]) label(`🔒 Opens at Lv ${gate.level}`, cx * px, (cy + 1) * px, 16, '#ffd27a');
  });
  // gates
  for (const g of GATES) {
    const [gx, gy] = g.tiles[0];
    const open = save.gatesOpened?.includes(g.id);
    label(open ? '' : '🔒', (gx + 1) * px, (gy + 1) * px, 16);
  }
  // town buildings
  for (const b of BUILDINGS) label({ clinic: '', shop: '', library: '📚', hall: '' }[b.id] ?? '', (b.door[0] + 0.5) * px, (b.door[1] - 0.8) * px, 15);
  // guardians
  for (const z of ZONES) {
    if (!unlocked[z.id % 4]) continue;
    const beaten = save.bossesDefeated.includes(z.boss);
    label(beaten ? '✔' : '', (z.bossPos[0] + 0.5) * px, (z.bossPos[1] + 0.5) * px, 16, beaten ? '#7dffb0' : '#fff');
  }
  // you
  const x = (scene.player.x / 16) * px, y = (scene.player.y / 16) * px;
  ctx.fillStyle = '#1b1b2a';
  ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ff4757';
  ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill();
  label('You', x, y - 18, 14);
}
