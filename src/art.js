// Procedural pixel art: characters, enemies and tiles are drawn in code,
// so the game ships with no external image assets.
import { mulberry32, shade } from './util.js';

const OUTLINE = '#1b1b2a';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

/** Adds a 1px dark outline around every opaque region of a canvas. */
function outline(canvas, color = OUTLINE) {
  const ctx = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 0;
  const marks = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (!solid(x, y) && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) marks.push([x, y]);
  ctx.fillStyle = color;
  for (const [x, y] of marks) ctx.fillRect(x, y, 1, 1);
  return canvas;
}

// ---------------------------------------------------------------- avatar ---

export const AVATAR_OPTIONS = {
  skin: ['#ffdbb5', '#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#5c3a21'],
  hairStyle: ['short', 'long', 'spiky', 'ponytail', 'buzz', 'cap'],
  hair: ['#2b1d14', '#5a3825', '#a0522d', '#e6be62', '#d9d9d9', '#c0392b', '#2e86de', '#8e44ad'],
  shirt: ['#3867d6', '#eb3b5a', '#20bf6b', '#f7b731', '#8854d0', '#0fb9b1', '#fa8231', '#4b6584', '#f5f6fa', '#2d3436'],
  pants: ['#2d3436', '#4b6584', '#795548', '#2c3e50', '#6d214f', '#218c74'],
  accessory: ['none', 'glasses', 'headband', 'scarf'],
};

export const DEFAULT_LOOK = {
  skin: AVATAR_OPTIONS.skin[1],
  hairStyle: 'short',
  hair: AVATAR_OPTIONS.hair[0],
  shirt: AVATAR_OPTIONS.shirt[0],
  pants: AVATAR_OPTIONS.pants[0],
  accessory: 'none',
};

// dir: 0 down, 1 left, 2 right, 3 up. frame: 0 stand, 1 step A, 2 step B
function drawCharFrame(look, dir, frame) {
  const [c, ctx] = makeCanvas(16, 16);
  const p = (x, y, col, w = 1, h = 1) => {
    ctx.fillStyle = col;
    ctx.fillRect(x, y, w, h);
  };
  const skin = look.skin, hair = look.hair, shirt = look.shirt, pants = look.pants;
  const shoe = '#3b2a20', eye = '#1a1a2e';
  const shirtDk = shade(shirt, -0.25), hairDk = shade(hair, -0.25), skinDk = shade(skin, -0.15);
  const capCol = shade(shirt, -0.1);
  const side = dir === 1 || dir === 2;

  if (!side) {
    // legs
    const lUp = frame === 2 ? 1 : 0, rUp = frame === 1 ? 1 : 0;
    p(5, 12, pants, 6, 1);
    p(5, 13 - lUp, pants, 2, 1);
    p(9, 13 - rUp, pants, 2, 1);
    p(5, 14 - lUp, shoe, 2, 1);
    p(9, 14 - rUp, shoe, 2, 1);
    // body
    p(5, 8, shirt, 6, 4);
    p(5, 11, shirtDk, 6, 1);
    // arms (swing)
    const la = frame === 1 ? -1 : 0, ra = frame === 2 ? -1 : 0;
    p(4, 8, shirt, 1, 2);
    p(11, 8, shirt, 1, 2);
    p(4, 10 + la, skin);
    p(11, 10 + ra, skin);
    // head
    p(4, 2, skin, 8, 6);
    if (dir === 0) {
      p(6, 5, eye);
      p(9, 5, eye);
    }
  } else {
    // draw facing right, mirror later for left
    const stride = frame === 0 ? 0 : 1;
    if (stride) {
      p(5, 12, pants, 6, 1);
      p(5, 13, pants, 2, 1); // back leg
      p(9, 13, pants, 2, 1); // front leg
      p(4, 14, shoe, 2, 1);
      p(10, 14, shoe, 2, 1);
    } else {
      p(6, 12, pants, 4, 2);
      p(6, 14, shoe, 2, 1);
      p(8, 14, shoe, 2, 1);
    }
    p(6, 8, shirt, 4, 4);
    p(6, 11, shirtDk, 4, 1);
    const swing = frame === 1 ? 1 : frame === 2 ? -1 : 0;
    p(7 + swing, 8, shirtDk, 2, 2);
    p(7 + swing, 10, skin, 2, 1);
    p(5, 2, skin, 7, 6);
    p(10, 5, eye);
  }

  // hair
  const hs = look.hairStyle;
  if (dir === 3) {
    if (hs === 'cap') {
      p(4, 1, capCol, 8, 3);
      p(4, 4, hair, 8, 3);
    } else if (hs !== 'buzz') {
      p(4, 1, hair, 8, 7);
      p(4, 7, hairDk, 8, 1);
      if (hs === 'long') p(4, 8, hair, 8, 2);
      if (hs === 'ponytail') p(7, 8, hair, 2, 2);
      if (hs === 'spiky') { p(5, 0, hair); p(8, 0, hair); p(10, 0, hair); }
    } else {
      p(4, 1, hair, 8, 5);
    }
  } else if (!side) {
    if (hs === 'cap') {
      p(4, 1, capCol, 8, 2);
      p(3, 3, shade(capCol, -0.2), 10, 1);
    } else {
      p(4, 1, hair, 8, 2);
      if (hs !== 'buzz') {
        p(4, 3, hair, 1, 2);
        p(11, 3, hair, 1, 2);
        p(5, 3, hair, 3, 1);
      }
      if (hs === 'long') { p(3, 3, hair, 1, 7); p(12, 3, hair, 1, 7); p(4, 5, hairDk, 1, 4); p(11, 5, hairDk, 1, 4); }
      if (hs === 'spiky') { p(4, 0, hair); p(7, 0, hair); p(10, 0, hair); p(9, 3, hair); }
      if (hs === 'ponytail') { p(12, 3, hair, 1, 5); p(13, 4, hairDk, 1, 3); }
    }
  } else {
    if (hs === 'cap') {
      p(5, 1, capCol, 7, 2);
      p(10, 3, shade(capCol, -0.2), 4, 1);
      p(5, 3, hair, 2, 2);
    } else {
      p(5, 1, hair, 7, 2);
      if (hs !== 'buzz') p(5, 3, hair, 3, 3);
      if (hs === 'long') p(4, 3, hair, 3, 7);
      if (hs === 'spiky') { p(5, 0, hair); p(8, 0, hair); p(11, 0, hair); }
      if (hs === 'ponytail') { p(3, 3, hair, 2, 5); p(3, 7, hairDk, 2, 1); }
    }
  }

  // accessories
  const acc = look.accessory;
  if (acc === 'glasses') {
    if (dir === 0) { p(5, 5, '#222', 2, 1); p(9, 5, '#222', 2, 1); p(7, 5, '#555', 2, 1); p(6, 5, '#9fd3ff'); p(9, 5, '#9fd3ff'); }
    else if (side) { p(9, 5, '#222', 2, 1); p(10, 5, '#9fd3ff'); }
  } else if (acc === 'headband') {
    if (dir === 0 || dir === 3) p(4, 3, '#e74c3c', 8, 1);
    else { p(5, 3, '#e74c3c', 7, 1); p(4, 4, '#e74c3c', 1, 2); }
  } else if (acc === 'scarf') {
    if (side) { p(6, 8, '#e84393', 4, 1); p(5, 9, '#e84393', 1, 2); }
    else { p(5, 8, '#e84393', 6, 1); if (dir === 0) p(9, 9, '#e84393', 1, 2); }
  }

  if (dir === 1) {
    // mirror right-facing art for left, pixel by pixel (canvas transforms can drop a column)
    const src = ctx.getImageData(0, 0, 16, 16);
    const [m, mctx] = makeCanvas(16, 16);
    const dst = mctx.createImageData(16, 16);
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++)
        for (let k = 0; k < 4; k++) dst.data[(y * 16 + (15 - x)) * 4 + k] = src.data[(y * 16 + x) * 4 + k];
    mctx.putImageData(dst, 0, 0);
    return outline(m);
  }
  return outline(c);
}

/** Returns a 192x16 canvas: 4 directions x 3 frames (index = dir*3 + frame). */
export function drawCharacterSheet(look) {
  const [c, ctx] = makeCanvas(16 * 12, 16);
  for (let dir = 0; dir < 4; dir++)
    for (let f = 0; f < 3; f++) ctx.drawImage(drawCharFrame(look, dir, f), (dir * 3 + f) * 16, 0);
  return c;
}

export function drawCharacterPreview(look, dir = 0, frame = 0, scale = 6) {
  const src = drawCharFrame(look, dir, frame);
  const [c, ctx] = makeCanvas(16 * scale, 16 * scale);
  ctx.drawImage(src, 0, 0, 16 * scale, 16 * scale);
  return c;
}

// ---------------------------------------------------------------- enemies ---

const ENEMY_MAPS = {
  slime: [
    '................',
    '................',
    '................',
    '................',
    '......aaaa......',
    '....aaaaaaaa....',
    '...aaccaaaaaa...',
    '..aacaaaaaaaaa..',
    '..aaaepaaaepaa..',
    '..aaaeeaaaeeaa..',
    '.aaaaaaammaaaaa.',
    '.aaaaaaaaaaaaaa.',
    '.abaaaaaaaaaaba.',
    '.bbbaaaaaaaabbb.',
    '..bbbbbbbbbbbb..',
    '................',
  ],
  bat: [
    '................',
    '................',
    '................',
    '.b............b.',
    '.bb..a....a..bb.',
    '.bbb.aa..aa.bbb.',
    '.bbbbaaaaaabbbb.',
    '.bbbbaepaepbbbb.',
    '..bbbaaaaaabbb..',
    '..bb.aattaa.bb..',
    '..b...aaaa...b..',
    '.......aa.......',
    '................',
    '................',
    '................',
    '................',
  ],
  shroom: [
    '................',
    '.....aaaaaa.....',
    '...aaccaaaaaa...',
    '..aacaaaccaaaa..',
    '..aaaaaaaaaaaa..',
    '.aaccaaaaaaccaa.',
    '.bbbbbbbbbbbbbb.',
    '....dddddddd....',
    '....deddddedd...',
    '....dpddddpdd...',
    '....dddmmdddd...',
    '....ddddddddd...',
    '.....dd...dd....',
    '.....bb...bb....',
    '................',
    '................',
  ],
  wraith: [
    '................',
    '.....aaaaaa.....',
    '....aaaaaaaa....',
    '...aacaaaaaaa...',
    '...acaaaaaaaa...',
    '...aapaaaapaa...',
    '...aapaaaapaa...',
    '...aaaaaaaaaa...',
    '...aaaammaaaa...',
    '...aaaammaaaa...',
    '..aaaaaaaaaaaa..',
    '..aaaaaaaaaaaa..',
    '..baaaaaaaaaab..',
    '..bb.aaaaaa.bb..',
    '..b...aa.a...b..',
    '................',
  ],
  skeleton: [
    '................',
    '.....aaaaaa.....',
    '....aaaaaaaa....',
    '....appaappa....',
    '....appaappa....',
    '....aaaabaaa....',
    '.....atatata....',
    '......aaaa......',
    '...aa.abba.aa...',
    '...a..aaaa..a...',
    '...c..abba..c...',
    '......aaaa......',
    '.....aa..aa.....',
    '.....a....a.....',
    '....bb....bb....',
    '................',
  ],
};

const CROWN = [
  '....k..kk..k....',
  '....kk.kk.kk....',
  '....kkkkkkkk....',
  '....kkrkkrkk....',
];

export const ENEMY_TYPES = {
  // zone 0 - Meadow
  slime: { map: 'slime', name: 'Slime', pal: { a: '#4cd137', b: '#2f8f22', c: '#a8ff8a', e: '#ffffff', p: '#1b1b2a', m: '#1b1b2a', t: '#fff' } },
  bat: { map: 'bat', name: 'Quiz Bat', pal: { a: '#9b59b6', b: '#5e3370', c: '#c39bd3', e: '#fff', p: '#e74c3c', m: '#1b1b2a', t: '#fff' } },
  // zone 1 - Forest
  shroom: { map: 'shroom', name: 'Mindshroom', pal: { a: '#e74c3c', b: '#922b21', c: '#ffffff', d: '#f5deb3', e: '#fff', p: '#1b1b2a', m: '#8b4513' } },
  shadowbat: { map: 'bat', name: 'Shadow Bat', pal: { a: '#34495e', b: '#1c2833', c: '#5d6d7e', e: '#fff', p: '#f1c40f', m: '#1b1b2a', t: '#fff' } },
  // zone 2 - Desert
  wraith: { map: 'wraith', name: 'Sand Wraith', pal: { a: '#f0d9a7', b: '#c9a66b', c: '#fff6e0', p: '#c0392b', m: '#5d4037' } },
  sandblob: { map: 'slime', name: 'Sandblob', pal: { a: '#e67e22', b: '#a04000', c: '#f8c471', e: '#fff', p: '#1b1b2a', m: '#1b1b2a' } },
  // zone 3 - Castle
  skeleton: { map: 'skeleton', name: 'Skeleton', pal: { a: '#ecf0f1', b: '#95a5a6', c: '#bdc3c7', p: '#1b1b2a', t: '#7f8c8d' } },
  phantom: { map: 'wraith', name: 'Phantom', pal: { a: '#74b9ff', b: '#0984e3', c: '#dff9fb', p: '#2d3436', m: '#2d3436' } },
};

export const BOSS_TYPES = {
  kingslime: { base: 'slime', name: 'King Slime' },
  eldershroom: { base: 'shroom', name: 'Elder Shroom', pal: { a: '#8e44ad', b: '#5b2c6f', c: '#f5b7b1', d: '#d7bde2' } },
  pharaoh: { base: 'wraith', name: 'Pharaoh Wraith', pal: { a: '#f7dc6f', b: '#b7950b', c: '#fff' } },
  lichking: { base: 'skeleton', name: 'Lich King', pal: { a: '#d5f5e3', b: '#1e8449', c: '#58d68d', p: '#c0392b' } },
};

function drawMap(rows, pal, ctx, oy = 0) {
  rows.forEach((row, y) => {
    for (let x = 0; x < 16; x++) {
      const ch = row[x] || '.';
      if (ch === '.') continue;
      ctx.fillStyle = pal[ch] || '#ff00ff';
      ctx.fillRect(x, y + oy, 1, 1);
    }
  });
}

function trimTop(rows) {
  let i = 0;
  while (i < rows.length - 1 && !/[^.]/.test(rows[i])) i++;
  return rows.slice(i);
}

/** 2-frame idle sheet (frame 1 is a squash/bob). Bosses get a crown and are 16x20. */
export function drawEnemySheet(typeKey, isBoss = false) {
  let rows, pal;
  if (isBoss) {
    const b = BOSS_TYPES[typeKey];
    const base = ENEMY_TYPES[b.base];
    pal = { ...base.pal, ...(b.pal || {}), k: '#f1c40f', r: '#e74c3c' };
    rows = [...CROWN, ...trimTop(ENEMY_MAPS[base.map])].slice(0, 20);
  } else {
    const t = ENEMY_TYPES[typeKey];
    pal = t.pal;
    rows = ENEMY_MAPS[t.map];
  }
  const h = isBoss ? 20 : 16;
  const [frame0] = makeCanvas(16, h);
  drawMap(rows, pal, frame0.getContext('2d'));
  outline(frame0);
  const [sheet, sctx] = makeCanvas(32, h);
  sctx.drawImage(frame0, 0, 0);
  sctx.drawImage(frame0, 0, 0, 16, h - 1, 16, 1, 16, h - 1);
  return sheet;
}

// ------------------------------------------------------------------ tiles ---

export const T = {
  GRASS: 0, FLOWERS: 1, TALLGRASS: 2, PATH: 3, WATER: 4, TREE: 5, ROCK: 6, SAND: 7, CACTUS: 8,
  FLOOR: 9, WALL: 10, GATE: 11, GATE_OPEN: 12, ROOF: 13, HOUSE: 14, DOOR: 15, DARKGRASS: 16,
  PINE: 17, PILLAR: 18, CARPET: 19, ROCK_SAND: 20,
};
export const TILE_COUNT = 21;
export const BLOCKING = [T.WATER, T.TREE, T.ROCK, T.CACTUS, T.WALL, T.GATE, T.ROOF, T.HOUSE, T.DOOR, T.PINE, T.PILLAR, T.ROCK_SAND];

function noiseFill(ctx, rng, base, specks, density) {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 16, 16);
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++)
      if (rng() < density) {
        ctx.fillStyle = specks[Math.floor(rng() * specks.length)];
        ctx.fillRect(x, y, 1, 1);
      }
}

function drawTile(id) {
  const [c, ctx] = makeCanvas(16, 16);
  const rng = mulberry32(1000 + id * 77);
  const p = (x, y, col, w = 1, h = 1) => { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); };
  const grass = () => noiseFill(ctx, rng, '#5fbf4a', ['#4ea83c', '#6fd15a', '#4ea83c'], 0.12);
  const dgrass = () => noiseFill(ctx, rng, '#3f8f3a', ['#347a30', '#4aa043'], 0.14);
  const sand = () => noiseFill(ctx, rng, '#e8cf8f', ['#d9bd78', '#f3dfa8'], 0.12);
  const floor = () => {
    p(0, 0, '#6b6b7b', 16, 16);
    p(0, 0, '#5c5c6a', 16, 1); p(0, 8, '#5c5c6a', 16, 1);
    p(0, 0, '#5c5c6a', 1, 8); p(8, 8, '#5c5c6a', 1, 8);
    p(1, 1, '#7a7a8b', 6, 1); p(9, 9, '#7a7a8b', 6, 1);
  };
  switch (id) {
    case T.GRASS: grass(); break;
    case T.FLOWERS:
      grass();
      [[3, 3, '#ff6b81'], [11, 5, '#feca57'], [6, 11, '#ffffff'], [12, 12, '#ff6b81']].forEach(([x, y, col]) => {
        p(x, y - 1, col); p(x - 1, y, col); p(x + 1, y, col); p(x, y + 1, col); p(x, y, '#fff200');
      });
      break;
    case T.TALLGRASS:
      grass();
      for (let i = 0; i < 6; i++) {
        const x = 1 + i * 2.5 | 0, y = 6 + (i % 2) * 5;
        p(x, y, '#2e7d32', 1, 3); p(x + 1, y - 1, '#388e3c', 1, 4); p(x + 2, y + 1, '#2e7d32', 1, 2);
      }
      break;
    case T.PATH:
      noiseFill(ctx, rng, '#d2b48c', ['#c4a47a', '#e0c49c', '#b8976b'], 0.15);
      break;
    case T.WATER:
      p(0, 0, '#3b8bd9', 16, 16);
      p(2, 3, '#6fb3f2', 4, 1); p(9, 7, '#6fb3f2', 4, 1); p(4, 12, '#6fb3f2', 3, 1); p(12, 13, '#2f74b8', 3, 1);
      break;
    case T.TREE:
      grass();
      p(7, 11, '#6d4c41', 2, 4);
      p(3, 2, '#2e7d32', 10, 9); p(2, 4, '#2e7d32', 12, 5); p(4, 1, '#2e7d32', 8, 1);
      p(4, 3, '#43a047', 4, 3); p(9, 5, '#43a047', 2, 2); p(5, 9, '#1b5e20', 7, 2);
      break;
    case T.PINE:
      dgrass();
      p(7, 13, '#5d4037', 2, 3);
      for (let r = 0; r < 12; r++) {
        const w = Math.min(12, 2 + Math.floor(r * 0.9) + (r % 4 === 3 ? -2 : 0));
        p(8 - Math.ceil(w / 2), 1 + r, r % 4 === 0 ? '#2e7d4f' : '#1e5e3a', w, 1);
      }
      break;
    case T.ROCK:
    case T.ROCK_SAND:
      if (id === T.ROCK) grass(); else sand();
      p(3, 5, '#8d8d8d', 10, 8); p(4, 4, '#8d8d8d', 8, 1); p(2, 7, '#8d8d8d', 12, 5);
      p(4, 5, '#b0b0b0', 4, 2); p(3, 11, '#6b6b6b', 10, 2);
      break;
    case T.SAND: sand(); break;
    case T.CACTUS:
      sand();
      p(7, 2, '#2e8b57', 3, 13); p(3, 6, '#2e8b57', 2, 5); p(4, 9, '#2e8b57', 3, 2);
      p(12, 5, '#2e8b57', 2, 4); p(10, 7, '#2e8b57', 2, 2); p(8, 3, '#45b36b', 1, 11);
      break;
    case T.FLOOR: floor(); break;
    case T.CARPET:
      p(0, 0, '#8e2430', 16, 16); p(0, 0, '#d4ac0d', 16, 1); p(0, 15, '#d4ac0d', 16, 1); p(7, 0, '#a93242', 2, 16);
      break;
    case T.WALL:
      p(0, 0, '#4a4a58', 16, 16);
      for (let r = 0; r < 4; r++) {
        const off = r % 2 ? 4 : 0;
        p(0, r * 4, '#2f2f3a', 16, 1);
        for (let x = off; x < 16; x += 8) p(x, r * 4, '#2f2f3a', 1, 4);
        p(off + 1, r * 4 + 1, '#5e5e6e', 5, 1);
      }
      break;
    case T.GATE:
      p(0, 0, '#3d3d4a', 16, 16);
      for (let x = 1; x < 16; x += 3) p(x, 0, '#9aa0a6', 2, 16);
      p(0, 3, '#7f8c8d', 16, 2); p(0, 11, '#7f8c8d', 16, 2);
      p(6, 6, '#f1c40f', 4, 4); p(7, 8, '#1b1b2a', 2, 2);
      break;
    case T.GATE_OPEN:
      noiseFill(ctx, rng, '#d2b48c', ['#c4a47a', '#e0c49c'], 0.15);
      p(0, 0, '#7f8c8d', 2, 16); p(14, 0, '#7f8c8d', 2, 16);
      break;
    case T.ROOF:
      p(0, 0, '#b03a2e', 16, 16);
      for (let y = 1; y < 16; y += 4) p(0, y, '#922b21', 16, 1);
      for (let y = 3; y < 16; y += 4) for (let x = (y % 8 === 3 ? 0 : 4); x < 16; x += 8) p(x, y - 2, '#922b21', 1, 3);
      p(0, 0, '#cd6155', 16, 1);
      break;
    case T.HOUSE:
      p(0, 0, '#f5e6c8', 16, 16); p(0, 0, '#c8b28e', 16, 1); p(0, 15, '#a1887f', 16, 1);
      p(4, 5, '#5dade2', 8, 6); p(4, 5, '#2e4053', 8, 1); p(7, 5, '#2e4053', 2, 6); p(4, 7, '#2e4053', 8, 1); p(4, 11, '#8d6e63', 8, 1);
      break;
    case T.DOOR:
      p(0, 0, '#f5e6c8', 16, 16); p(0, 0, '#c8b28e', 16, 1);
      p(4, 3, '#6d4c41', 8, 13); p(5, 4, '#8d6e63', 6, 12); p(9, 10, '#f1c40f', 1, 1);
      break;
    case T.DARKGRASS: dgrass(); break;
    case T.PILLAR:
      floor();
      p(4, 1, '#bdc3c7', 8, 14); p(3, 1, '#ecf0f1', 10, 2); p(3, 13, '#95a5a6', 10, 2); p(5, 3, '#ecf0f1', 2, 10);
      break;
  }
  return c;
}

/** One row of all tiles, 16px each. */
export function drawTileset() {
  const [c, ctx] = makeCanvas(16 * TILE_COUNT, 16);
  for (let i = 0; i < TILE_COUNT; i++) ctx.drawImage(drawTile(i), i * 16, 0);
  return c;
}

/** NPC looks reuse the character renderer. */
export const NPC_LOOKS = {
  healer: { skin: '#ffdbb5', hairStyle: 'long', hair: '#e6be62', shirt: '#f5f6fa', pants: '#eb3b5a', accessory: 'none' },
  shop: { skin: '#c68642', hairStyle: 'cap', hair: '#2b1d14', shirt: '#fa8231', pants: '#795548', accessory: 'none' },
  librarian: { skin: '#e0ac69', hairStyle: 'buzz', hair: '#d9d9d9', shirt: '#8854d0', pants: '#2c3e50', accessory: 'glasses' },
  sage: { skin: '#8d5524', hairStyle: 'ponytail', hair: '#d9d9d9', shirt: '#0fb9b1', pants: '#218c74', accessory: 'scarf' },
};

export const VILLAGER_LOOKS = [
  { skin: '#f1c27d', hairStyle: 'long', hair: '#c0392b', shirt: '#20bf6b', pants: '#4b6584', accessory: 'none' },
  { skin: '#5c3a21', hairStyle: 'short', hair: '#2b1d14', shirt: '#f7b731', pants: '#2d3436', accessory: 'headband' },
  { skin: '#ffdbb5', hairStyle: 'spiky', hair: '#8e44ad', shirt: '#eb3b5a', pants: '#795548', accessory: 'glasses' },
];
