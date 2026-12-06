// Your house in Studyville: furniture you own, where it sits, and the room's wallpaper and floor.
// Everything is drawn in code like the rest of the game's art.
import { makeCanvas, outline, pen } from './art.js';
import { shade, uid } from './util.js';

export const ROOM_W = 12, ROOM_H = 11, WALL_ROWS = 3; // 3 wall rows so wall pieces can hang centred
export const DOOR_COLS = [5, 6]; // the doorway in the bottom wall

/**
 * w/h: footprint in tiles. tall: extra pixels drawn above the footprint. layer: floor (walk over it),
 * item (blocks), wall (hangs on the wall rows). price 0 = you start with one. tint = you can recolor it.
 */
export const FURNITURE = {
  bed: { name: 'Bed', w: 2, h: 3, tall: 4, layer: 'item', price: 0, tint: '#3867d6' },
  desk: { name: 'Study desk', w: 2, h: 1, tall: 10, layer: 'item', price: 0 },
  chair: { name: 'Chair', w: 1, h: 1, tall: 8, layer: 'item', price: 0, tint: '#c0392b' },
  lamp: { name: 'Floor lamp', w: 1, h: 1, tall: 14, layer: 'item', price: 0, tint: '#f6d58e' },
  rug: { name: 'Rug', w: 3, h: 2, tall: 0, layer: 'floor', price: 0, tint: '#8e44ad' },
  plant: { name: 'Potted plant', w: 1, h: 1, tall: 10, layer: 'item', price: 25 },
  beanbag: { name: 'Beanbag', w: 1, h: 1, tall: 4, layer: 'item', price: 40, tint: '#e67e22' },
  bookshelf: { name: 'Bookshelf', w: 2, h: 1, tall: 20, layer: 'item', price: 60 },
  table: { name: 'Round table', w: 2, h: 2, tall: 2, layer: 'item', price: 70, tint: '#ecf0f1' },
  sofa: { name: 'Sofa', w: 3, h: 1, tall: 10, layer: 'item', price: 120, tint: '#16a085' },
  tv: { name: 'TV', w: 2, h: 1, tall: 14, layer: 'item', price: 150 },
  aquarium: { name: 'Aquarium', w: 2, h: 1, tall: 14, layer: 'item', price: 180 },
  bigrug: { name: 'Big round rug', w: 4, h: 3, tall: 0, layer: 'floor', price: 90, tint: '#c0392b' },
  poster: { name: 'Poster', w: 1, h: 1, tall: 0, layer: 'wall', price: 30, tint: '#e84393' },
  painting: { name: 'Painting', w: 2, h: 1, tall: 0, layer: 'wall', price: 55 },
  clock: { name: 'Wall clock', w: 1, h: 1, tall: 0, layer: 'wall', price: 40 },
  window: { name: 'Window', w: 2, h: 1, tall: 0, layer: 'wall', price: 45 },
  trophy: { name: 'Guardian trophy', w: 1, h: 1, tall: 10, layer: 'item', price: null }, // one per guardian beaten
};
export const WALL_STYLES = ['plain', 'stripes', 'dots', 'panels'];
export const FLOOR_STYLES = ['wood', 'tiles', 'carpet'];

export function newHome() {
  return {
    wallStyle: 'stripes', wall: '#e3d5b8', floorStyle: 'wood', floor: '#a8744f', wallRows: 3,
    owned: { bed: 1, desk: 1, chair: 1, lamp: 1, rug: 1 },
    items: [
      { id: uid(), kind: 'bed', x: 1, y: 3 },
      { id: uid(), kind: 'desk', x: 8, y: 3 },
      { id: uid(), kind: 'chair', x: 8, y: 4 },
      { id: uid(), kind: 'lamp', x: 10, y: 3 },
      { id: uid(), kind: 'rug', x: 4, y: 6 },
    ],
  };
}

/** Houses saved before the walls got taller: move floor furniture down a row so nothing sits in the wall. */
export function migrateHome(home) {
  if (home.wallRows === 3) return home;
  for (const it of home.items) if (FURNITURE[it.kind]?.layer !== 'wall') it.y += 1;
  home.wallRows = 3;
  return home;
}

/** How many of a kind you own, counting trophies earned from guardians. */
export function ownedCount(save, kind) {
  if (kind === 'trophy') return (save.bossesDefeated || []).length;
  return save.home?.owned?.[kind] || 0;
}
export const placedCount = (home, kind) => home.items.filter((i) => i.kind === kind).length;

/** Whether an item can sit at (x, y): inside the room, on the right layer, not on another solid thing or the doorway. */
export function canPlace(home, item, x, y) {
  const f = FURNITURE[item.kind];
  if (x < 0 || x + f.w > ROOM_W) return false;
  if (f.layer === 'wall') { if (y < 0 || y + f.h > WALL_ROWS) return false; }
  else if (y < WALL_ROWS || y + f.h > ROOM_H) return false;
  for (const o of home.items) {
    if (o.id === item.id) continue;
    const g = FURNITURE[o.kind];
    if ((g.layer === 'floor') !== (f.layer === 'floor') || (g.layer === 'wall') !== (f.layer === 'wall')) continue; // rugs sit under things
    if (x < o.x + g.w && o.x < x + f.w && y < o.y + g.h && o.y < y + f.h) return false;
  }
  return !blocksDoor(home, item, x, y);
}

/** The area just inside the door that must stay empty (rugs are fine). */
export const ENTRANCE = { x0: DOOR_COLS[0] - 1, x1: DOOR_COLS[DOOR_COLS.length - 1] + 1, y0: ROOM_H - 2, y1: ROOM_H - 1 };

/**
 * Whether putting a solid piece at (x, y) would crowd the doorway or wall off part of the room,
 * so you can always walk in and reach every open tile.
 */
export function blocksDoor(home, item, x, y) {
  const f = FURNITURE[item.kind];
  if (f.layer !== 'item') return false;
  const E = ENTRANCE;
  if (x <= E.x1 && x + f.w - 1 >= E.x0 && y <= E.y1 && y + f.h - 1 >= E.y0) return true;
  const solid = new Uint8Array(ROOM_W * ROOM_H);
  const fill = (ox, oy, w, h) => { for (let yy = oy; yy < oy + h; yy++) for (let xx = ox; xx < ox + w; xx++) if (xx >= 0 && xx < ROOM_W && yy >= 0 && yy < ROOM_H) solid[yy * ROOM_W + xx] = 1; };
  for (const o of home.items) { if (o.id === item.id) continue; const g = FURNITURE[o.kind]; if (g?.layer === 'item') fill(o.x, o.y, g.w, g.h); }
  fill(x, y, f.w, f.h);
  // flood fill from the doorway over open floor; every open floor tile must be reachable
  const seen = new Uint8Array(ROOM_W * ROOM_H), q = [];
  for (const c of DOOR_COLS) { const i = (ROOM_H - 1) * ROOM_W + c; if (!solid[i]) { seen[i] = 1; q.push(i); } }
  while (q.length) {
    const i = q.pop(), cx = i % ROOM_W, cy = (i / ROOM_W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || nx >= ROOM_W || ny < WALL_ROWS || ny >= ROOM_H) continue;
      const j = ny * ROOM_W + nx;
      if (!seen[j] && !solid[j]) { seen[j] = 1; q.push(j); }
    }
  }
  for (let yy = WALL_ROWS; yy < ROOM_H; yy++) for (let xx = 0; xx < ROOM_W; xx++) { const i = yy * ROOM_W + xx; if (!solid[i] && !seen[i]) return true; }
  return false;
}

/** Moves (or puts away) anything that blocks the doorway in an older layout. Returns true if it changed. */
export function clearDoorway(home) {
  let changed = false;
  for (const it of [...home.items]) {
    if (FURNITURE[it.kind]?.layer !== 'item' || !blocksDoor(home, it, it.x, it.y)) continue;
    home.items = home.items.filter((o) => o !== it); // take it out, then look for a better spot
    const spot = freeSpot(home, it.kind);
    if (spot) { [it.x, it.y] = spot; home.items.push(it); }
    changed = true;
  }
  return changed;
}

/** First free spot, searching outward from the middle of the room. */
export function freeSpot(home, kind) {
  const f = FURNITURE[kind], probe = { id: '_', kind };
  const cx = Math.floor((ROOM_W - f.w) / 2), cy = f.layer === 'wall' ? 1 : 6;
  if (f.layer === 'wall') {
    // wall pieces: anywhere along the middle row first (so they hang centred), then the rows above and below
    for (const y of [1, 0, 2]) for (let d = 0; d < ROOM_W; d++) for (const x of [cx - d, cx + d]) if (canPlace(home, probe, x, y)) return [x, y];
    return null;
  }
  for (let r = 0; r < 14; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        if (canPlace(home, probe, cx + dx, cy + dy)) return [cx + dx, cy + dy];
      }
  return null;
}

// ------------------------------------------------------------------ art

/** One piece of furniture. Returns a canvas w*16 wide and h*16+tall high (footprint at the bottom). */
export function drawFurniture(kind, color, flip = false) {
  const f = FURNITURE[kind];
  const W = f.w * 16, H = f.h * 16 + f.tall;
  const [c, ctx] = makeCanvas(W, H);
  const P = pen(ctx);
  const r = (x, y, w, h, col) => P.px(x, y, col, w, h);
  const T = f.tall; // y offset where the footprint starts
  const col = color || f.tint || '#888888', sh = shade(col, -0.25), hi = shade(col, 0.25);
  const wood = '#a0703f', woodSh = '#7a5230', woodHi = '#c08a55';
  switch (kind) {
    case 'bed':
      r(1, 0, 30, 9, woodSh); r(2, 1, 28, 2, woodHi); // headboard
      r(1, 8, 30, 40 + T - 8 - 2, wood);
      r(3, 9, 26, 8, '#f5f6fa'); r(4, 10, 11, 5, '#ffffff'); r(17, 10, 11, 5, '#ffffff'); // pillows
      r(2, 17, 28, 29 + T - 17 - 1, col); r(2, 17, 28, 3, hi); r(2, 44 + T - 17 - 4, 28, 2, sh); r(28, 20, 2, 25, sh); // blanket
      break;
    case 'desk':
      r(0, 0, 32, 12, woodHi); r(0, 10, 32, 3, wood); r(1, 12, 3, 14, woodSh); r(28, 12, 3, 14, woodSh); r(5, 13, 12, 7, wood); r(10, 15, 3, 1, '#d4ac0d');
      r(18, 2, 8, 6, '#f5f6fa'); r(19, 3, 6, 1, '#b2bec3'); r(19, 5, 5, 1, '#b2bec3'); // notes
      r(4, 3, 9, 5, '#3867d6'); r(4, 3, 9, 1, '#5d8bf4'); // a book
      break;
    case 'chair':
      r(3, 0, 10, 10, sh); r(4, 1, 8, 2, hi); r(2, 10, 12, 6, col); r(3, 16, 2, 8, woodSh); r(11, 16, 2, 8, woodSh);
      break;
    case 'lamp':
      P.poly([[3, 0], [13, 0], [15, 9], [1, 9]], col); r(3, 1, 4, 2, hi); r(7, 9, 2, 16, '#636e72'); r(4, 25, 8, 4, '#2d3436');
      break;
    case 'rug': case 'bigrug':
      if (kind === 'bigrug') { P.ell(W / 2, H / 2, W / 2 - 1, H / 2 - 1, sh); P.ell(W / 2, H / 2, W / 2 - 4, H / 2 - 4, col); P.ell(W / 2, H / 2, W / 2 - 10, H / 2 - 8, hi); P.ell(W / 2, H / 2, W / 2 - 14, H / 2 - 12, col); }
      else { r(1, 2, W - 2, H - 4, sh); r(3, 4, W - 6, H - 8, col); r(6, 7, W - 12, H - 14, hi); r(8, 9, W - 16, H - 18, col); for (let x = 2; x < W - 2; x += 3) { r(x, 0, 1, 2, sh); r(x, H - 2, 1, 2, sh); } }
      break;
    case 'plant':
      r(4, 16, 8, 10, '#b5651d'); r(4, 16, 8, 2, '#d68b4a'); P.ell(8, 8, 6, 7, '#27ae60'); P.ell(5, 6, 3, 4, '#2ecc71'); P.ell(11, 10, 3, 4, '#1e8449'); r(7, 13, 2, 3, '#1e8449');
      break;
    case 'beanbag':
      P.ell(8, 12, 7.5, 7.5, col); P.ell(6, 9, 3.5, 3, hi); P.ell(9, 15, 5, 3, sh);
      break;
    case 'bookshelf': {
      r(0, 0, 32, 36, woodSh); r(1, 1, 30, 34, wood);
      const books = ['#c0392b', '#2980b9', '#27ae60', '#f39c12', '#8e44ad', '#16a085', '#d35400', '#2c3e50'];
      for (const sy of [2, 13, 24]) { r(2, sy + 9, 28, 2, woodSh); let x = 3; let i = sy; while (x < 28) { const bw = 2 + ((i * 7) % 3), bh = 6 + ((i * 5) % 3); r(x, sy + 9 - bh, bw, bh, books[i % books.length]); x += bw + ((i % 4) === 0 ? 2 : 0); i++; } }
      break;
    }
    case 'table':
      P.ell(16, 13, 15, 10, woodSh); P.ell(16, 12, 15, 10, col === f.tint ? '#ecf0f1' : col); P.ell(16, 12, 11, 7, wood); P.ell(13, 10, 4, 2, woodHi);
      r(14, 22, 4, 10, woodSh); r(10, 31, 12, 3, woodSh); r(20, 9, 3, 3, '#ecf0f1'); r(21, 7, 1, 2, '#f1c40f');
      break;
    case 'sofa':
      r(0, 0, 48, 12, sh); r(2, 1, 44, 3, hi); r(0, 10, 48, 14, col); r(0, 10, 5, 14, sh); r(43, 10, 5, 14, sh); r(6, 12, 17, 6, hi); r(25, 12, 17, 6, hi); r(2, 24, 3, 2, '#2d3436'); r(43, 24, 3, 2, '#2d3436');
      break;
    case 'tv':
      r(2, 0, 28, 17, '#2d3436'); r(4, 2, 24, 13, '#74b9ff'); r(5, 3, 8, 3, '#a8d8ff'); r(4, 11, 24, 4, '#55efc4'); r(13, 17, 6, 3, '#2d3436');
      r(0, 19, 32, 11, wood); r(0, 19, 32, 2, woodHi); r(3, 23, 10, 5, woodSh); r(19, 23, 10, 5, woodSh);
      break;
    case 'aquarium':
      r(0, 0, 32, 20, '#2d3436'); r(1, 2, 30, 17, '#3c9ee8'); r(1, 2, 30, 3, '#74b9ff'); r(2, 15, 28, 4, '#e3c58f');
      r(6, 8, 4, 2, '#f39c12'); r(10, 8, 1, 2, '#e67e22'); r(20, 11, 4, 2, '#e84393'); r(19, 11, 1, 2, '#c2185b'); r(26, 6, 1, 9, '#27ae60'); r(4, 11, 1, 5, '#27ae60');
      r(0, 20, 32, 10, '#636e72'); r(0, 20, 32, 2, '#b2bec3');
      break;
    case 'poster':
      r(2, 1, 12, 14, '#f5f6fa'); r(3, 2, 10, 12, col); P.ell(8, 7, 3, 3, hi); r(4, 11, 8, 1, '#f5f6fa'); r(5, 13, 6, 1, '#f5f6fa');
      break;
    case 'painting':
      r(1, 1, 30, 14, '#d4ac0d'); r(3, 3, 26, 10, '#81ecec'); r(3, 9, 26, 4, '#27ae60'); P.poly([[6, 9], [12, 4], [18, 9]], '#636e72'); P.ell(24, 5, 2, 2, '#f1c40f');
      break;
    case 'clock':
      P.ell(8, 8, 6.5, 6.5, '#2d3436'); P.ell(8, 8, 5.2, 5.2, '#f5f6fa'); r(8, 4, 1, 4, '#2d3436'); r(8, 8, 3, 1, '#e74c3c');
      break;
    case 'window':
      r(1, 0, 30, 16, '#f5f6fa'); r(3, 2, 26, 12, '#81ecec'); r(3, 2, 26, 4, '#a8f0f0'); r(15, 2, 2, 12, '#f5f6fa'); r(3, 7, 26, 2, '#f5f6fa');
      break;
    case 'trophy':
      r(3, 16, 10, 10, '#636e72'); r(3, 16, 10, 2, '#b2bec3'); P.poly([[3, 0], [13, 0], [11, 8], [5, 8]], '#f1c40f'); r(7, 8, 2, 5, '#d4ac0d'); r(5, 13, 6, 3, '#d4ac0d'); r(4, 1, 2, 4, '#f9e79f');
      r(1, 1, 2, 4, '#d4ac0d'); r(13, 1, 2, 4, '#d4ac0d');
      break;
  }
  outline(c);
  if (!flip) return c;
  const [m, mctx] = makeCanvas(W, H);
  mctx.translate(W, 0); mctx.scale(-1, 1); mctx.drawImage(c, 0, 0);
  return m;
}

/** The empty room: wallpaper on the top rows, floor below, and a doorway in the bottom wall. */
export function drawRoom(home) {
  const W = ROOM_W * 16, H = ROOM_H * 16;
  const [c, ctx] = makeCanvas(W, H);
  const r = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); };
  const wall = home.wall, wSh = shade(wall, -0.12), wHi = shade(wall, 0.1);
  const fl = home.floor, fSh = shade(fl, -0.15), fHi = shade(fl, 0.1);
  const wh = WALL_ROWS * 16;
  r(0, 0, W, wh, wall);
  if (home.wallStyle === 'stripes') for (let x = 0; x < W; x += 8) r(x, 0, 3, wh, wSh);
  if (home.wallStyle === 'dots') for (let y = 3; y < wh - 6; y += 6) for (let x = (y / 6) % 2 ? 2 : 5; x < W; x += 6) r(x, y, 2, 2, wSh);
  if (home.wallStyle === 'panels') { r(0, wh - 14, W, 14, shade(wall, -0.2)); for (let x = 2; x < W; x += 16) r(x, wh - 12, 12, 10, shade(wall, -0.1)); r(0, wh - 15, W, 1, wHi); }
  r(0, wh - 3, W, 3, shade(wall, -0.35)); r(0, wh - 3, W, 1, shade(wall, -0.2)); // skirting board
  r(0, wh, W, H - wh, fl);
  if (home.floorStyle === 'wood') for (let y = wh; y < H; y += 5) { r(0, y, W, 1, fSh); for (let x = ((y / 5) % 3) * 11; x < W; x += 33) r(x, y, 1, 5, fSh); }
  if (home.floorStyle === 'tiles') for (let y = wh; y < H; y += 8) for (let x = 0; x < W; x += 8) if (((x + y) / 8) % 2) r(x, y, 8, 8, fSh); else r(x, y, 1, 1, fHi);
  if (home.floorStyle === 'carpet') { let s = 7; for (let i = 0; i < 900; i++) { s = (s * 16807) % 2147483647; const x = s % W, y = wh + ((s >> 8) % (H - wh)); r(x, y, 1, 1, i % 2 ? fSh : fHi); } }
  r(0, wh, W, 2, shade(fl, -0.3)); // shadow under the skirting
  // doorway + doormat
  r(DOOR_COLS[0] * 16 + 2, H - 10, 28, 8, '#8d6e63'); r(DOOR_COLS[0] * 16 + 4, H - 8, 24, 4, '#a1887f');
  return c;
}
