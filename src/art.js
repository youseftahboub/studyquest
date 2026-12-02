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
  accColor: ['#e74c3c', '#e84393', '#f39c12', '#f1c40f', '#2ecc71', '#1abc9c', '#3498db', '#9b59b6', '#ecf0f1', '#2d3436'],
};

export const DEFAULT_LOOK = {
  skin: AVATAR_OPTIONS.skin[1],
  hairStyle: 'short',
  hair: AVATAR_OPTIONS.hair[0],
  shirt: AVATAR_OPTIONS.shirt[0],
  pants: AVATAR_OPTIONS.pants[0],
  accessory: 'none',
  accColor: '#e74c3c',
};

// Characters are 16x24. Each direction has CHAR_FRAMES frames:
//   0 idle, 1 idle breathing (upper body 1px lower), 2-5 walk cycle, 6 blink.
// dir: 0 down, 1 left, 2 right, 3 up (left is mirrored from right).
export const CHAR_W = 16, CHAR_H = 24, CHAR_FRAMES = 7;
export const frameOf = (dir, f) => dir * CHAR_FRAMES + f;

const mix = (a, b, t) => {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (n, s) => (n >> s) & 255;
  const m = (s) => Math.round(ch(pa, s) + (ch(pb, s) - ch(pa, s)) * t);
  return '#' + ((1 << 24) | (m(16) << 16) | (m(8) << 8) | m(0)).toString(16).slice(1);
};

function drawCharFrame(look, dir, frame) {
  const [c, ctx] = makeCanvas(CHAR_W, CHAR_H);
  const p = (x, y, col, w = 1, h = 1) => { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); };
  const side = dir === 1 || dir === 2;
  const view = dir === 0 ? 'front' : dir === 3 ? 'back' : 'side';

  const skin = look.skin, skinSh = shade(skin, -0.18), skinHi = shade(skin, 0.12);
  const hair = look.hair, hairSh = shade(hair, -0.28), hairHi = shade(hair, 0.3);
  const shirt = look.shirt, shirtSh = shade(shirt, -0.25), shirtHi = shade(shirt, 0.2);
  const pants = look.pants, pantsSh = shade(pants, -0.3);
  const shoe = '#3b2a20', shoeHi = '#6d4c41', eye = '#1a1a2e';
  const blush = mix(skin, '#ff6f6f', 0.35);
  const capCol = shade(shirt, -0.08), capSh = shade(shirt, -0.32);

  // frame -> pose
  const walk = frame >= 2 && frame <= 5 ? frame - 2 : -1;
  const bob = frame === 1 ? 1 : walk === 1 || walk === 3 ? -1 : 0; // upper-body offset
  const blink = frame === 6;
  const stepL = walk === 0, stepR = walk === 2; // which leg is lifted (front/back) or forward (side)
  const U = (y) => y + bob; // upper body rows move with the bob

  // ---------------------------------------------------------------- legs
  if (!side) {
    const leg = (x, lifted, sh) => {
      const top = 18, bottom = lifted ? 20 : 21;
      p(x, top, pants, 3, bottom - top + 1);
      p(x + (sh ? 2 : 0), top, pantsSh, 1, bottom - top + 1);
      p(x - (x < 8 ? 1 : 0), bottom + 1, shoe, 4, 1);
      p(x - (x < 8 ? 1 : 0), bottom + 1, shoeHi, 1, 1);
    };
    leg(5, view === 'front' ? stepL : stepR, false);
    leg(8, view === 'front' ? stepR : stepL, true);
  } else {
    if (walk === 0 || walk === 2) {
      // stride: front leg forward, back leg back
      p(8, 18, pants, 3, 4); p(10, 18, pantsSh, 1, 4); p(9, 22, shoe, 4, 1); p(12, 22, shoeHi);
      p(4, 18, pantsSh, 3, 3); p(3, 21, shoe, 3, 1);
      p(6, 18, pants, 3, 1);
    } else {
      p(6, 18, pants, 4, 4); p(6, 18, pantsSh, 1, 4); p(6, 22, shoe, 5, 1); p(10, 22, shoeHi);
    }
  }

  // ---------------------------------------------------------------- torso + arms
  const armSwing = walk === 0 ? 1 : walk === 2 ? -1 : 0; // + = right arm forward (front view: lower hand)
  if (!side) {
    const top = U(12);
    p(4, top, shirt, 8, 17 - top);
    p(10, top, shirtSh, 2, 17 - top);
    p(5, top + 1, shirtHi, 1, Math.max(1, 15 - top));
    if (view === 'front') { p(7, top, skinSh, 2, 1); p(6, top, shirtHi, 1, 1); p(9, top, shirtHi, 1, 1); }
    // belt
    p(4, 17, pantsSh, 8, 1);
    if (view === 'front') p(7, 17, '#d4ac0d', 2, 1);
    // arms: sleeve, then hand
    const arm = (x, swing, col) => {
      p(x, top, col, 1, 3);
      p(x, top + 3, shirtSh, 1, 1);
      p(x, top + 4 + swing, skin, 1, 2);
    };
    arm(3, view === 'front' ? -armSwing : armSwing, shirt);
    arm(12, view === 'front' ? armSwing : -armSwing, shirtSh);
  } else {
    const top = U(12);
    p(5, top, shirt, 6, 17 - top);
    p(5, top, shirtSh, 1, 17 - top);
    p(9, top + 1, shirtHi, 1, Math.max(1, 15 - top));
    p(5, 17, pantsSh, 6, 1);
    // near arm swings forward/back
    const ax = walk === 0 ? 9 : walk === 2 ? 5 : 7;
    p(ax, top, shirtSh, 2, 3);
    p(ax, top + 3, skin, 2, 2);
    p(ax + (walk === 0 ? 1 : 0), top + 4, skinSh, 1, 1);
  }

  // ---------------------------------------------------------------- head
  const hy = U(0);
  if (view !== 'side') {
    p(5, hy + 3, skin, 6, 1);
    p(4, hy + 4, skin, 8, 6);
    p(5, hy + 10, skin, 6, 1);
    p(11, hy + 4, skinSh, 1, 6);
    p(10, hy + 10, skinSh, 1, 1);
    p(7, hy + 11, skinSh, 2, 1); // neck
    if (view === 'front') {
      p(5, hy + 5, skinHi, 1, 2);
      if (blink) { p(6, hy + 7, eye); p(9, hy + 7, eye); }
      else { p(6, hy + 6, eye, 1, 2); p(9, hy + 6, eye, 1, 2); p(6, hy + 6, '#4a4a6a'); p(9, hy + 6, '#4a4a6a'); }
      p(5, hy + 8, blush); p(10, hy + 8, blush);
    }
  } else {
    p(6, hy + 3, skin, 5, 1);
    p(5, hy + 4, skin, 7, 6);
    p(6, hy + 10, skin, 5, 1);
    p(12, hy + 7, skin); // nose
    p(5, hy + 4, skinSh, 1, 6);
    p(7, hy + 11, skinSh, 2, 1);
    if (blink) p(10, hy + 7, eye); else { p(10, hy + 6, eye, 1, 2); p(10, hy + 6, '#4a4a6a'); }
    p(10, hy + 8, blush);
    p(7, hy + 7, skinSh); // ear
  }

  // ---------------------------------------------------------------- hair
  const hs = look.hairStyle;
  const H = (x, y, w = 1, h = 1, col = hair) => p(x, hy + y, col, w, h);
  if (hs === 'cap') {
    if (view === 'front') { H(4, 1, 8, 3, capCol); H(5, 1, 3, 1, shade(capCol, 0.2)); H(3, 4, 10, 1, capSh); H(4, 5, 1, 2); H(11, 5, 1, 2, hairSh); }
    else if (view === 'back') { H(4, 1, 8, 4, capCol); H(4, 4, 8, 1, capSh); H(4, 5, 8, 4); H(4, 8, 8, 1, hairSh); }
    else { H(5, 1, 7, 3, capCol); H(6, 1, 3, 1, shade(capCol, 0.2)); H(9, 4, 5, 1, capSh); H(5, 4, 3, 4); H(5, 7, 2, 1, hairSh); }
  } else if (hs === 'buzz') {
    if (view === 'front') { H(5, 2, 6, 1); H(4, 3, 8, 1); H(4, 4, 1, 1); H(11, 4, 1, 1, hairSh); }
    else if (view === 'back') { H(5, 2, 6, 1); H(4, 3, 8, 5); H(4, 7, 8, 1, hairSh); }
    else { H(6, 2, 5, 1); H(5, 3, 7, 1); H(5, 4, 2, 3); }
  } else {
    // shared base for short / long / spiky / ponytail
    if (view === 'front') {
      H(5, 1, 6, 1); H(4, 2, 8, 2); H(4, 4, 1, 2); H(11, 4, 1, 2, hairSh); H(5, 4, 3, 1); H(10, 4, 1, 1, hairSh);
      H(5, 2, 3, 1, hairHi); H(11, 2, 1, 2, hairSh);
    } else if (view === 'back') {
      H(5, 1, 6, 1); H(4, 2, 8, 8); H(5, 2, 3, 1, hairHi); H(4, 9, 8, 1, hairSh); H(11, 3, 1, 6, hairSh);
    } else {
      H(6, 1, 5, 1); H(5, 2, 7, 2); H(5, 4, 3, 4); H(5, 7, 2, 1, hairSh); H(11, 4, 1, 1); H(7, 2, 3, 1, hairHi);
    }
    if (hs === 'long') {
      if (view === 'front') { H(3, 4, 1, 9, hairSh); H(4, 6, 1, 7); H(12, 4, 1, 9, hairSh); H(11, 6, 1, 7, hairSh); }
      else if (view === 'back') { H(4, 10, 8, 4); H(4, 13, 8, 1, hairSh); }
      else { H(4, 4, 2, 9); H(4, 12, 2, 1, hairSh); H(6, 8, 1, 4, hairSh); }
    }
    if (hs === 'spiky') {
      if (view === 'front') { H(4, 0, 1, 2); H(7, 0, 1, 1); H(10, 0, 2, 2); H(6, 4, 1, 1); H(9, 4, 1, 1); }
      else if (view === 'back') { H(4, 0, 1, 2); H(7, 0, 2, 1); H(11, 0, 1, 2, hairSh); }
      else { H(5, 0, 1, 2); H(8, 0, 1, 1); H(4, 3, 1, 2); H(11, 1, 1, 1); }
    }
    if (hs === 'ponytail') {
      if (view === 'front') { H(12, 4, 1, 6, hairSh); H(13, 6, 1, 3, hairSh); }
      else if (view === 'back') { H(7, 10, 2, 4); H(7, 13, 2, 1, hairSh); H(7, 9, 2, 1, '#e74c3c'); }
      else { H(3, 4, 2, 6); H(3, 9, 2, 1, hairSh); H(5, 4, 1, 1, '#e74c3c'); }
    }
  }

  // ---------------------------------------------------------------- accessories
  const acc = look.accessory;
  if (acc === 'glasses') {
    // small light lenses with the eye showing, joined by a bridge
    const lens = '#dcefff', rim = '#5b6b7a';
    if (view === 'front') {
      p(5, hy + 6, lens, 2, 2); p(9, hy + 6, lens, 2, 2); p(7, hy + 6, rim, 2, 1);
      if (!blink) { p(6, hy + 6, eye, 1, 2); p(9, hy + 6, eye, 1, 2); } else { p(6, hy + 7, eye); p(9, hy + 7, eye); }
    } else if (side) {
      p(10, hy + 6, lens, 2, 2); p(7, hy + 6, rim, 3, 1);
      if (!blink) p(10, hy + 6, eye, 1, 2); else p(10, hy + 7, eye);
    }
  } else if (acc === 'headband') {
    const red = look.accColor || '#e74c3c';
    if (view === 'front') p(4, hy + 4, red, 8, 1);
    else if (view === 'back') { p(4, hy + 4, red, 8, 1); p(10, hy + 5, red, 2, 2); }
    else { p(5, hy + 4, red, 7, 1); p(4, hy + 5, red, 1, 2); }
  } else if (acc === 'scarf') {
    const pink = look.accColor || '#e84393', pinkSh = shade(pink, -0.25);
    if (view === 'front') { p(5, U(12), pink, 6, 1); p(9, U(13), pinkSh, 1, 3); }
    else if (view === 'back') p(4, U(12), pink, 8, 1);
    else { p(6, U(12), pink, 5, 1); p(5, U(13), pinkSh, 1, 3); }
  } else if (acc === 'crown') {
    const g = '#f1c40f', gs = '#c79a00';
    if (side) { p(6, hy + 1, g, 5, 1); p(6, hy, g); p(8, hy, g); p(10, hy, g); p(8, hy + 1, '#e74c3c'); }
    else { p(5, hy + 1, g, 6, 1); p(5, hy, g); p(7, hy, g, 2, 1); p(10, hy, g); p(10, hy + 1, gs); if (view === 'front') p(7, hy + 1, '#e74c3c', 2, 1); }
  } else if (acc === 'cape') {
    const c1 = look.accColor || '#8e44ad', c2 = shade(c1, -0.3);
    if (view === 'front') { p(2, U(12), c2, 1, 9); p(13, U(12), c2, 1, 9); p(6, U(12), '#f1c40f', 1, 1); p(9, U(12), '#f1c40f', 1, 1); }
    else if (view === 'back') { p(4, U(12), c1, 8, 9); p(4, U(12), c2, 1, 9); p(11, U(12), c2, 1, 9); p(4, U(20), c2, 8, 1); }
    else { p(3, U(12), c1, 2, 9); p(3, U(20), c2, 2, 1); }
  } else if (acc === 'amulet') {
    const g = '#f1c40f', gem = look.accColor || '#3498db';
    if (view === 'front') { p(6, U(13), g); p(9, U(13), g); p(7, U(14), gem, 2, 2); p(7, U(14), shade(gem, 0.4)); }
    else if (side) { p(9, U(14), gem, 1, 2); }
  } else if (acc === 'laurel') {
    const l = '#27ae60', ld = '#1e8449';
    if (view === 'front') { p(4, hy + 4, l); p(3, hy + 5, ld); p(11, hy + 4, l); p(12, hy + 5, ld); p(5, hy + 2, l); p(10, hy + 2, l); }
    else if (view === 'back') { p(4, hy + 4, l, 8, 1); p(5, hy + 3, ld); p(10, hy + 3, ld); }
    else { p(5, hy + 4, l); p(4, hy + 5, ld); p(6, hy + 2, l); p(10, hy + 2, l); }
  }

  if (dir === 1) {
    // mirror right-facing art for left, pixel by pixel (canvas transforms can drop a column)
    const src = ctx.getImageData(0, 0, CHAR_W, CHAR_H);
    const [m, mctx] = makeCanvas(CHAR_W, CHAR_H);
    const dst = mctx.createImageData(CHAR_W, CHAR_H);
    for (let y = 0; y < CHAR_H; y++)
      for (let x = 0; x < CHAR_W; x++)
        for (let k = 0; k < 4; k++) dst.data[(y * CHAR_W + (CHAR_W - 1 - x)) * 4 + k] = src.data[(y * CHAR_W + x) * 4 + k];
    mctx.putImageData(dst, 0, 0);
    return outline(m);
  }
  return outline(c);
}

/** One row: 4 directions x CHAR_FRAMES frames (index = dir * CHAR_FRAMES + frame). */
export function drawCharacterSheet(look) {
  const [c, ctx] = makeCanvas(CHAR_W * CHAR_FRAMES * 4, CHAR_H);
  for (let dir = 0; dir < 4; dir++)
    for (let f = 0; f < CHAR_FRAMES; f++) ctx.drawImage(drawCharFrame(look, dir, f), frameOf(dir, f) * CHAR_W, 0);
  return c;
}

export function drawCharacterPreview(look, dir = 0, frame = 0, scale = 4) {
  const src = drawCharFrame(look, dir, frame);
  const [c, ctx] = makeCanvas(CHAR_W * scale, CHAR_H * scale);
  ctx.drawImage(src, 0, 0, CHAR_W * scale, CHAR_H * scale);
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

// ---- per-monster idle animation: each body type moves in its own way ----
export const ENEMY_FRAMES = 6;
const blankRows = (n = 16) => Array.from({ length: n }, () => '.'.repeat(16));
const grid = (rows) => rows.map((r) => r.padEnd(16, '.').split(''));
const ungrid = (g) => g.map((r) => r.join(''));
/** Move the pixels picked by `pick(x,y,ch)` by (dx,dy); everything else stays put. */
function movePart(rows, pick, dx, dy) {
  const src = grid(rows), out = grid(rows), moved = [];
  src.forEach((r, y) => r.forEach((ch, x) => { if (ch !== '.' && pick(x, y, ch)) { moved.push([x, y, ch]); out[y][x] = '.'; } }));
  for (const [x, y, ch] of moved) { const nx = x + dx, ny = y + dy; if (nx >= 0 && nx < 16 && ny >= 0 && ny < out.length) out[ny][nx] = ch; }
  return ungrid(out);
}
/** Nearest-neighbour rescale of the whole body, anchored at its feet (bottom centre). */
function scaleBody(rows, sx, sy) {
  const g = grid(rows), h = g.length;
  let bottom = 0; g.forEach((r, y) => { if (r.some((c) => c !== '.')) bottom = y; });
  const out = grid(blankRows(h)), cx = 7.5;
  for (let y = 0; y < h; y++) for (let x = 0; x < 16; x++) {
    const sxp = Math.round(cx + (x - cx) / sx), syp = Math.round(bottom - (bottom - y) / sy);
    if (syp >= 0 && syp < h && sxp >= 0 && sxp < 16) out[y][x] = g[syp][sxp];
  }
  return ungrid(out);
}
const replaceChars = (rows, map) => rows.map((r) => r.replace(/./g, (c) => map[c] ?? c));

/** Six idle frames for a body type, plus how far the head drifts each frame (for a boss's crown). */
function idleFrames(kind, rows) {
  const F = [], head = [];
  const add = (r, hx = 0, hy = 0) => { F.push(r); head.push([hx, hy]); };
  if (kind === 'slime') {
    // squash, squish, spring up tall, settle, wobble, blink
    add(rows); add(scaleBody(rows, 1.12, 0.86), 0, 2); add(scaleBody(rows, 1.2, 0.76), 0, 3);
    add(scaleBody(rows, 0.9, 1.14), 0, -2); add(scaleBody(rows, 1.05, 0.95), 0, 1);
    add(replaceChars(rows, { e: 'a', p: 'b' }));
  } else if (kind === 'bat') {
    // wings flap: tips swing furthest, body bobs against them
    for (const k of [-2, -1, 0, 1, 2, 1]) {
      let r = rows;
      for (const reach of [1, 2]) r = movePart(r, (x, y, c) => c === 'b' && Math.abs(x - 7.5) > (reach === 1 ? 4 : 5.5), 0, Math.sign(k) * (Math.abs(k) >= reach ? 1 : 0));
      const body = k > 0 ? -1 : k < 0 ? 1 : 0;
      add(movePart(r, () => true, 0, body > 0 ? 1 : 0), 0, body > 0 ? 1 : 0);
    }
  } else if (kind === 'shroom') {
    // waddle: the cap sways over the stem and each foot lifts in turn, with a blink
    const cap = (x, y) => y <= 6, leftFoot = (x, y) => y >= 12 && x <= 7, rightFoot = (x, y) => y >= 12 && x >= 8;
    add(rows);
    add(movePart(rows, cap, -1, 0), -1);
    add(movePart(movePart(rows, cap, -1, 1), leftFoot, 0, -1), -1, 1);
    add(movePart(rows, cap, 0, 1), 0, 1);
    add(movePart(rows, cap, 1, 0), 1);
    add(replaceChars(movePart(movePart(rows, cap, 1, 1), rightFoot, 0, -1), { e: 'd', p: 'b' }), 1, 1);
  } else if (kind === 'wraith') {
    // the tail ripples like cloth while the head drifts
    for (let i = 0; i < 6; i++) {
      const g = grid(rows), out = grid(blankRows(rows.length)), ph = (i / 6) * Math.PI * 2;
      g.forEach((r, y) => {
        const dx = y >= 9 ? Math.round(Math.sin(ph + y * 0.9) * (y >= 12 ? 1.4 : 1)) : Math.round(Math.sin(ph) * 0.6);
        r.forEach((c, x) => { if (c !== '.' && x + dx >= 0 && x + dx < 16) out[y][x + dx] = c; });
      });
      add(ungrid(out), Math.round(Math.sin(ph) * 0.6));
    }
  } else if (kind === 'skeleton') {
    // rattles: skull tilts, jaw clacks, arms swing out of step
    const skull = (x, y) => y <= 6, jaw = (x, y) => y === 6;
    const lArm = (x, y) => y >= 8 && y <= 10 && x <= 4, rArm = (x, y) => y >= 8 && y <= 10 && x >= 11;
    add(rows);
    add(movePart(movePart(rows, skull, 1, 0), lArm, 0, -1), 1);
    add(movePart(movePart(movePart(rows, skull, 1, 0), jaw, 0, 1), lArm, 0, -1), 1);
    add(rows);
    add(movePart(movePart(rows, skull, -1, 0), rArm, 0, -1), -1);
    add(movePart(movePart(movePart(rows, skull, -1, 0), jaw, 0, 1), rArm, 0, -1), -1);
  } else {
    for (let i = 0; i < 6; i++) add(i % 2 ? movePart(rows, () => true, 0, 1) : rows);
  }
  return { frames: F, head };
}

export function enemyKind(typeKey, isBoss = false) {
  const t = isBoss ? ENEMY_TYPES[BOSS_TYPES[typeKey].base] : ENEMY_TYPES[typeKey];
  return t.map;
}

/** Idle sheet of ENEMY_FRAMES frames. Bosses get a crown that rides on the head and are 16x20. */
export function drawEnemySheet(typeKey, isBoss = false) {
  let base, pal;
  if (isBoss) {
    const b = BOSS_TYPES[typeKey];
    const bt = ENEMY_TYPES[b.base];
    pal = { ...bt.pal, ...(b.pal || {}), k: '#f1c40f', r: '#e74c3c' };
    base = ENEMY_MAPS[bt.map];
  } else {
    pal = ENEMY_TYPES[typeKey].pal;
    base = ENEMY_MAPS[ENEMY_TYPES[typeKey].map];
  }
  const kind = enemyKind(typeKey, isBoss);
  const { frames, head } = idleFrames(kind, base);
  const h = isBoss ? 20 : 16;
  const top = base.findIndex((r) => /[^.]/.test(r));
  const [sheet, sctx] = makeCanvas(16 * ENEMY_FRAMES, h);
  frames.forEach((rows, i) => {
    const [fc] = makeCanvas(16, h);
    const ctx = fc.getContext('2d');
    if (isBoss) {
      // body sits under a 4-row crown; the crown follows the head
      const shift = 4 - top;
      drawMap(rows, pal, ctx, shift);
      const [hx, hy] = head[i];
      CROWN.forEach((row, y) => { for (let x = 0; x < 16; x++) { const ch = row[x]; if (ch === '.') continue; ctx.fillStyle = pal[ch]; ctx.fillRect(x + hx, y + hy, 1, 1); } });
    } else drawMap(rows, pal, ctx);
    outline(fc);
    sctx.drawImage(fc, i * 16, 0);
  });
  return sheet;
}

// ------------------------------------------------------------------ tiles ---

export const T = {
  GRASS: 0, FLOWERS: 1, TALLGRASS: 2, PATH: 3, WATER: 4, TREE: 5, ROCK: 6, SAND: 7, CACTUS: 8,
  FLOOR: 9, WALL: 10, GATE: 11, GATE_OPEN: 12, ROOF: 13, HOUSE: 14, DOOR: 15, DARKGRASS: 16,
  PINE: 17, PILLAR: 18, CARPET: 19, ROCK_SAND: 20,
  // detail tiles
  GRASS2: 21, GRASS3: 22, BUSH: 23, FENCE: 24, LAMP: 25, WELL: 26, CRATE: 27, BARREL: 28, FLOWERBED: 29,
  MUSHROOMS: 30, LOG: 31, FERN: 32, BONES: 33, PALM: 34, BANNER: 35, TORCH: 36, WATER2: 37, FRUITTREE: 38, SIGNPOST: 39,
  DUNE: 40, STONES: 41,
};
export const TILE_COUNT = 42;
export const BLOCKING = [T.WATER, T.WATER2, T.TREE, T.ROCK, T.CACTUS, T.WALL, T.GATE, T.ROOF, T.HOUSE, T.DOOR, T.PINE, T.PILLAR, T.ROCK_SAND,
  T.BUSH, T.FENCE, T.LAMP, T.WELL, T.CRATE, T.BARREL, T.LOG, T.PALM, T.BANNER, T.TORCH, T.FRUITTREE, T.SIGNPOST];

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
    case T.GRASS2:
      grass();
      p(3, 4, '#79d062'); p(4, 3, '#79d062'); p(11, 10, '#79d062'); p(12, 9, '#79d062'); p(7, 13, '#3f8f33', 2, 1);
      break;
    case T.GRASS3:
      grass();
      p(4, 9, '#9e9e9e', 2, 2); p(4, 9, '#c4c4c4'); p(11, 4, '#8d8d8d', 2, 1); p(12, 12, '#79d062', 1, 2);
      break;
    case T.STONES:
      grass();
      p(3, 5, '#9e9e9e', 3, 2); p(3, 5, '#cfcfcf'); p(10, 9, '#8d8d8d', 4, 3); p(10, 9, '#bdbdbd', 2, 1); p(7, 12, '#a0a0a0', 2, 2);
      break;
    case T.BUSH:
      grass();
      p(2, 7, '#2e7d32', 12, 7); p(3, 5, '#2e7d32', 10, 2); p(4, 4, '#388e3c', 8, 1);
      p(4, 6, '#43a047', 4, 2); p(9, 8, '#43a047', 3, 2); p(3, 13, '#1b5e20', 10, 1);
      p(5, 9, '#e74c3c'); p(10, 6, '#e74c3c'); p(8, 11, '#e74c3c');
      break;
    case T.FENCE:
      grass();
      p(0, 6, '#8d6e63', 16, 2); p(0, 10, '#8d6e63', 16, 2); p(0, 6, '#a1887f', 16, 1);
      p(2, 3, '#795548', 3, 11); p(11, 3, '#795548', 3, 11); p(2, 3, '#a1887f', 3, 1); p(11, 3, '#a1887f', 3, 1);
      break;
    case T.LAMP:
      noiseFill(ctx, rng, '#d2b48c', ['#c4a47a', '#e0c49c'], 0.15);
      p(7, 4, '#37474f', 2, 11); p(5, 14, '#37474f', 6, 1); p(5, 1, '#263238', 6, 1);
      p(5, 2, '#ffe082', 6, 3); p(6, 2, '#fff8e1', 2, 2); p(5, 5, '#263238', 6, 1);
      break;
    case T.WELL:
      grass();
      p(2, 7, '#90a4ae', 12, 7); p(2, 7, '#b0bec5', 12, 1); p(4, 8, '#1e88e5', 8, 2); p(4, 8, '#64b5f6', 3, 1);
      p(2, 1, '#6d4c41', 2, 7); p(12, 1, '#6d4c41', 2, 7); p(1, 0, '#b03a2e', 14, 2); p(7, 2, '#5d4037', 1, 5);
      for (let y = 10; y < 14; y += 2) p(2, y, '#78909c', 12, 1);
      break;
    case T.CRATE:
      noiseFill(ctx, rng, '#d2b48c', ['#c4a47a', '#e0c49c'], 0.15);
      p(2, 3, '#a1887f', 12, 11); p(2, 3, '#bcaaa4', 12, 1); p(2, 3, '#6d4c41', 1, 11); p(13, 3, '#6d4c41', 1, 11);
      p(2, 13, '#6d4c41', 12, 1); p(3, 8, '#6d4c41', 10, 1);
      for (let i = 0; i < 10; i++) p(3 + i, 4 + Math.floor(i * 0.9), '#8d6e63');
      break;
    case T.BARREL:
      noiseFill(ctx, rng, '#d2b48c', ['#c4a47a', '#e0c49c'], 0.15);
      p(4, 2, '#8d6e63', 8, 12); p(3, 4, '#8d6e63', 10, 8); p(4, 2, '#a1887f', 8, 1);
      p(3, 5, '#455a64', 10, 1); p(3, 10, '#455a64', 10, 1); p(5, 3, '#a1887f', 1, 10); p(10, 3, '#6d4c41', 1, 10);
      break;
    case T.FLOWERBED:
      grass();
      p(1, 6, '#6d4c41', 14, 8); p(1, 6, '#8d6e63', 14, 1);
      [[3, 8, '#e91e63'], [6, 10, '#ffeb3b'], [9, 8, '#ff5722'], [12, 10, '#e91e63'], [4, 11, '#ffeb3b'], [11, 7, '#ffffff']].forEach(([x, y, c]) => {
        p(x, y - 1, c); p(x - 1, y, c); p(x + 1, y, c); p(x, y + 1, c); p(x, y, '#fff59d'); p(x, y + 2, '#2e7d32');
      });
      break;
    case T.SIGNPOST:
      grass();
      p(7, 7, '#6d4c41', 2, 8); p(2, 3, '#a1887f', 12, 5); p(2, 3, '#bcaaa4', 12, 1); p(2, 7, '#6d4c41', 12, 1);
      p(4, 5, '#5d4037', 8, 1);
      break;
    case T.FRUITTREE:
      grass();
      p(7, 11, '#6d4c41', 2, 4); p(3, 2, '#388e3c', 10, 9); p(2, 4, '#388e3c', 12, 5); p(4, 1, '#388e3c', 8, 1);
      p(4, 3, '#4caf50', 4, 3); p(5, 9, '#1b5e20', 7, 2);
      [[5, 5], [10, 4], [8, 8], [11, 7], [4, 8]].forEach(([x, y]) => { p(x, y, '#e53935'); p(x, y - 1, '#ff8a80'); });
      break;
    case T.MUSHROOMS:
      dgrass();
      p(3, 9, '#f5deb3', 2, 3); p(2, 7, '#e74c3c', 4, 2); p(3, 7, '#ffffff');
      p(10, 6, '#f5deb3', 2, 3); p(9, 4, '#8e44ad', 4, 2); p(10, 4, '#d2b4de');
      p(7, 12, '#f5deb3', 1, 2); p(6, 11, '#e74c3c', 3, 1);
      break;
    case T.LOG:
      dgrass();
      p(1, 7, '#6d4c41', 14, 6); p(1, 7, '#8d6e63', 14, 1); p(1, 12, '#4e342e', 14, 1);
      p(12, 7, '#d7ccc8', 3, 6); p(13, 9, '#a1887f', 1, 2); p(4, 9, '#5d4037', 5, 1); p(3, 6, '#43a047', 3, 1);
      break;
    case T.FERN:
      dgrass();
      for (const [x, y] of [[3, 6], [9, 3], [6, 9]]) {
        p(x + 2, y, '#2e7d32', 1, 7);
        for (let i = 0; i < 3; i++) { p(x, y + 1 + i * 2, '#43a047', 2, 1); p(x + 3, y + 1 + i * 2, '#43a047', 2, 1); }
      }
      break;
    case T.BONES:
      sand();
      p(3, 8, '#f5f5f5', 7, 2); p(2, 7, '#f5f5f5', 2, 2); p(2, 9, '#f5f5f5', 2, 2); p(9, 7, '#f5f5f5', 2, 2); p(9, 9, '#f5f5f5', 2, 2);
      p(11, 3, '#eeeeee', 3, 3); p(11, 4, '#424242'); p(13, 4, '#424242');
      break;
    case T.DUNE:
      sand();
      p(0, 9, '#d9bd78', 16, 1); p(2, 8, '#d9bd78', 6, 1); p(9, 10, '#f3dfa8', 6, 1); p(4, 4, '#f3dfa8', 7, 1); p(3, 5, '#d9bd78', 3, 1);
      break;
    case T.PALM:
      sand();
      p(7, 6, '#8d6e63', 2, 9); p(8, 6, '#6d4c41', 1, 9);
      p(2, 3, '#2e8b57', 6, 2); p(8, 3, '#2e8b57', 6, 2); p(1, 5, '#2e8b57', 3, 2); p(12, 5, '#2e8b57', 3, 2);
      p(5, 1, '#3cb371', 6, 2); p(7, 5, '#a0522d', 2, 2);
      break;
    case T.BANNER:
      p(0, 0, '#4a4a58', 16, 16);
      for (let r = 0; r < 4; r++) { const off = r % 2 ? 4 : 0; p(0, r * 4, '#2f2f3a', 16, 1); for (let x = off; x < 16; x += 8) p(x, r * 4, '#2f2f3a', 1, 4); }
      p(3, 0, '#d4ac0d', 10, 1); p(4, 1, '#8e2430', 8, 12); p(4, 13, '#8e2430', 3, 2); p(9, 13, '#8e2430', 3, 2);
      p(6, 4, '#d4ac0d', 4, 4); p(7, 5, '#8e2430', 2, 2);
      break;
    case T.TORCH:
      floor();
      p(7, 7, '#5d4037', 2, 8); p(6, 6, '#455a64', 4, 2);
      p(6, 2, '#ff9800', 4, 4); p(7, 1, '#ffc107', 2, 4); p(7, 3, '#fff59d', 2, 2);
      break;
    case T.WATER2:
      p(0, 0, '#3b8bd9', 16, 16);
      p(5, 2, '#6fb3f2', 4, 1); p(1, 8, '#6fb3f2', 4, 1); p(9, 12, '#6fb3f2', 4, 1); p(11, 5, '#2f74b8', 3, 1);
      break;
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

// ------------------------------------------------------------- battle hero ---
// A larger (32x48) three-quarter view of the player's avatar, facing right toward the monster.
// Frames: 0 idle, 1 idle breathing, 2 attack, 3 hurt, 4 victory.
export const HERO_W = 42, HERO_H = 54, HERO_FRAMES = 5; // body sits in the left 32x48, with room for the sword
const WEAPON_COLORS = [
  { blade: '#d9b26f', edge: '#a47a3c', hilt: '#6d4c41' }, // wooden ruler
  { blade: '#d48a4a', edge: '#9c5a25', hilt: '#5d4037' }, // bronze
  { blade: '#cfd8dc', edge: '#90a4ae', hilt: '#4e342e' }, // iron
  { blade: '#8ef0e6', edge: '#2bb3a6', hilt: '#37474f' }, // mythril
  { blade: '#ffe27a', edge: '#e0a800', hilt: '#6a1b9a' }, // valedictorian's edge
];

export function drawHeroFrame(look, pose, weaponTier = 0) {
  const [c, ctx] = makeCanvas(HERO_W, HERO_H);
  const TOP = 5; // headroom for a raised sword
  const p = (x, y, col, w = 1, h = 1) => { ctx.fillStyle = col; ctx.fillRect(Math.round(x), Math.round(y) + TOP, w, h); };
  const skin = look.skin, skinSh = shade(skin, -0.18), skinHi = shade(skin, 0.15);
  const hair = look.hair, hairSh = shade(hair, -0.3), hairHi = shade(hair, 0.32);
  const shirt = look.shirt, shirtSh = shade(shirt, -0.26), shirtHi = shade(shirt, 0.22);
  const pants = look.pants, pantsSh = shade(pants, -0.3), pantsHi = shade(pants, 0.15);
  const shoe = '#3b2a20', shoeHi = '#6d4c41', eye = '#1a1a2e', white = '#ffffff';
  const blush = mix(skin, '#ff6f6f', 0.38);
  const capCol = shade(shirt, -0.08), capSh = shade(shirt, -0.32);
  const W = WEAPON_COLORS[Math.min(weaponTier, WEAPON_COLORS.length - 1)];

  const breathe = pose === 1 ? 1 : 0;
  const lean = pose === 2 ? 2 : pose === 3 ? -2 : 0; // attack leans forward, hurt leans back
  const ox = lean, oy = breathe + (pose === 4 ? -1 : 0); // upper body offset
  const U = (x, y, col, w, h) => p(x + ox, y + oy, col, w, h);

  // ------------------------------------------------ legs (planted stance)
  p(11, 34, pants, 5, 10); p(11, 34, pantsSh, 1, 10); p(14, 35, pantsSh, 2, 8);
  p(18, 34, pants, 5, 10); p(22, 34, pantsSh, 1, 10); p(19, 35, pantsHi, 1, 6);
  p(10, 44, shoe, 6, 2); p(10, 44, shoeHi, 2, 1);
  p(18, 44, shoe, 7, 2); p(18, 44, shoeHi, 2, 1);

  // ------------------------------------------------ back arm (far side)
  if (pose === 4) { U(8, 14, shirtSh, 3, 8); U(8, 11, skinSh, 3, 3); } // arm up in victory
  else { U(8, 23, shirtSh, 3, 7); U(8, 30, skinSh, 3, 3); }

  // ------------------------------------------------ torso
  U(10, 22, shirt, 13, 12);
  U(11, 21, shirt, 11, 1);
  U(10, 22, shirtSh, 3, 12);
  U(19, 23, shirtHi, 2, 8);
  U(14, 21, skinSh, 4, 2); // collar opening
  U(13, 22, shirtHi, 1, 2); U(18, 22, shirtHi, 1, 2);
  U(10, 33, pantsSh, 13, 1); // belt
  U(17, 33, '#d4ac0d', 3, 1);

  // ------------------------------------------------ head (side profile, facing the monster on the right)
  // Only the near half of the face shows: one eye, the nose and mouth on the front edge, the ear mid-head.
  const rows = [[4, 11, 20], [5, 9, 22], [16, 9, 23], [17, 10, 22], [18, 12, 21], [19, 14, 20]];
  for (let y = 6; y <= 15; y++) U(8, y, skin, 16, 1);
  for (const [y, a, b] of rows) U(a, y, skin, b - a + 1, 1);
  U(24, 11, skin, 1, 3); U(25, 12, skin, 1, 2); U(24, 13, skinSh, 1, 1); // nose
  U(21, 7, skinHi, 2, 2); // light on the forehead
  U(15, 20, skinSh, 5, 1); U(13, 18, skinSh, 3, 1); // neck / under the jaw
  if (pose === 3) {
    U(19, 11, eye, 3, 1); U(20, 12, eye, 2, 1); // squeezed shut
    U(21, 16, '#7a3b2e', 2, 1);
  } else {
    U(20, 10, eye, 2, 3); U(21, 10, white, 1, 1); // the one visible eye
    U(19, 8, hairSh, 4, 1); // brow
    if (pose === 4 || pose === 2) { U(21, 16, '#7a3b2e', 3, 1); U(22, 17, '#c0392b', 1, 1); } // open shout
    else U(22, 16, '#7a3b2e', 2, 1);
  }
  U(19, 14, blush, 2, 1);

  // ------------------------------------------------ hair
  const hs = look.hairStyle;
  const H = (x, y, w, h, col = hair) => U(x, y, col, w, h);
  if (hs === 'cap') {
    H(8, 2, 17, 6, capCol); H(10, 2, 6, 1, shade(capCol, 0.22)); H(8, 6, 4, 2, capSh);
    H(18, 7, 10, 2, capSh); H(19, 7, 8, 1, capCol); // brim forward
    H(7, 8, 10, 3); H(7, 11, 9, 2); H(7, 13, 7, 2); H(7, 13, 3, 3, hairSh); H(15, 11, 1, 2, hairSh); // hair under cap
  } else if (hs === 'buzz') {
    H(9, 4, 14, 3); H(8, 6, 9, 5); H(8, 11, 7, 2); H(8, 13, 5, 1); H(10, 4, 5, 1, hairHi); H(8, 11, 2, 3, hairSh); H(13, 7, 9, 1); H(16, 9, 1, 2, hairSh);
  } else {
    H(10, 2, 11, 2); H(8, 3, 15, 3); H(7, 5, 17, 3); // crown
    H(11, 3, 6, 1, hairHi); H(9, 5, 4, 1, hairHi);
    // the side of the head is all hair, sweeping down to a tapered sideburn (no ear)
    H(7, 8, 11, 3); H(7, 11, 10, 2); H(7, 13, 9, 1); H(7, 14, 8, 1); H(7, 15, 6, 2);
    H(7, 13, 3, 4, hairSh); H(10, 15, 3, 1, hairSh); H(16, 11, 1, 2, hairSh); H(15, 13, 1, 1, hairSh);
    H(10, 9, 5, 1, hairHi); // a strand catching the light
    H(14, 7, 8, 1); H(16, 8, 3, 1); H(22, 6, 2, 3); H(23, 6, 1, 3, hairSh); // fringe over the brow
    if (hs === 'long') { H(6, 10, 6, 20); H(6, 26, 6, 4, hairSh); H(10, 16, 2, 10, hairSh); }
    if (hs === 'spiky') { H(9, 0, 2, 3); H(13, -1 + 1, 2, 3); H(17, 0, 2, 3); H(21, 1, 3, 3); H(5, 6, 3, 2); H(6, 10, 2, 2); }
    if (hs === 'ponytail') { H(2, 9, 6, 4); H(1, 12, 5, 10); H(2, 21, 3, 3, hairSh); H(6, 9, 2, 2, '#e74c3c'); }
  }

  // ------------------------------------------------ accessories
  const acc = look.accessory;
  if (acc === 'glasses') {
    const lens = mix(skin, '#d6ecff', 0.45), rim = shade(skin, -0.55);
    U(19, 9, rim, 5, 1); U(19, 13, rim, 5, 1); U(23, 10, rim, 1, 3); U(19, 10, lens, 4, 3); // lens in front of the eye
    U(16, 10, rim, 3, 1); // arm tucks into the hair
    if (pose !== 3) { U(20, 10, eye, 2, 3); U(21, 10, white, 1, 1); } else { U(19, 11, eye, 3, 1); }
  } else if (acc === 'headband') {
    const c1 = look.accColor || '#e74c3c', c2 = shade(c1, -0.25);
    U(8, 8, c1, 16, 2); U(4, 9, c1, 4, 1); U(3, 10, c2, 3, 2);
  } else if (acc === 'scarf') {
    const c1 = look.accColor || '#e84393', c2 = shade(c1, -0.25);
    U(12, 20, c1, 11, 3); U(12, 22, c2, 11, 1); U(6, 22, c1, 6, 2); U(4, 24, c2, 4, 3);
  } else if (acc === 'crown') {
    const g = '#f1c40f', gs = '#c79a00';
    U(9, 0, g, 13, 3); U(9, 2, gs, 13, 1); U(9, -2, g, 2, 2); U(14, -3, g, 3, 3); U(20, -2, g, 2, 2);
    U(15, 1, '#e74c3c', 2, 1); U(10, 1, '#3498db', 1, 1); U(20, 1, '#2ecc71', 1, 1);
  } else if (acc === 'cape') {
    const c1 = look.accColor || '#8e44ad', c2 = shade(c1, -0.3);
    U(4, 21, c1, 6, 17); U(4, 21, c2, 2, 17); U(3, 36, c2, 6, 4); U(10, 20, c2, 13, 2); U(16, 21, '#f1c40f', 2, 1);
  } else if (acc === 'amulet') {
    const g = '#f1c40f', gem = look.accColor || '#3498db';
    U(13, 22, g, 1, 2); U(19, 22, g, 1, 2); U(14, 24, g, 5, 1); U(15, 25, gem, 3, 3); U(15, 25, shade(gem, 0.5), 1, 1);
  } else if (acc === 'laurel') {
    const l = '#27ae60', ld = '#1e8449';
    U(7, 6, l, 2, 2); U(6, 9, ld, 2, 2); U(9, 4, l, 2, 1); U(12, 3, l, 2, 1); U(18, 3, l, 2, 1); U(22, 5, l, 2, 2); U(23, 8, ld, 2, 2);
  }

  // ------------------------------------------------ front arm + weapon
  if (pose === 2) {
    // attack: arm thrust forward, blade pointing right
    U(21, 22, shirt, 6, 4); U(21, 25, shirtSh, 6, 1); U(27, 22, skin, 3, 3);
    p(30 + ox - 2, 21 + oy, W.hilt, 2, 5);
    for (let i = 0; i < 9; i++) p(31 + ox - 2 + i, 22 + oy, W.blade, 1, 2);
    p(30 + ox - 2 + 9, 23 + oy, W.edge, 1, 1);
  } else if (pose === 4) {
    // victory: arm raised, blade pointing up
    U(22, 20, shirt, 4, 3); U(25, 12, shirt, 4, 10); U(28, 12, shirtSh, 1, 10); U(25, 9, skin, 4, 3);
    U(24, 8, W.hilt, 6, 1); U(26, 6, W.hilt, 2, 2);
    for (let i = 0; i < 10; i++) U(26, -4 + i, W.blade, 2, 1);
    U(26, -5, W.edge, 2, 1);
  } else {
    // idle / hurt: arm down at the side, blade angled up and forward
    U(20, 23, shirt, 4, 7); U(23, 23, shirtSh, 1, 7); U(20, 30, skin, 4, 3);
    U(21, 29, W.hilt, 2, 5);
    for (let i = 0; i < 10; i++) U(23 + i * 0.7 | 0, 28 - i, W.blade, 2, 1);
    U(30, 18, W.edge, 1, 1);
  }

  return outline(c);
}

/** Sheet of HERO_FRAMES battle frames. */
export function drawHeroSheet(look, weaponTier = 0) {
  const [c, ctx] = makeCanvas(HERO_W * HERO_FRAMES, HERO_H);
  for (let f = 0; f < HERO_FRAMES; f++) ctx.drawImage(drawHeroFrame(look, f, weaponTier), f * HERO_W, 0);
  return c;
}
