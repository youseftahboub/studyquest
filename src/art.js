// Procedural pixel art: characters, enemies and tiles are drawn in code,
// so the game ships with no external image assets.
import { mulberry32, shade } from './util.js';

const OUTLINE = '#1b1b2a';

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

/** Adds a 1px dark outline around every opaque region of a canvas. */
export function outline(canvas, color = OUTLINE) {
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
  hairStyle: ['short', 'messy', 'spiky', 'buzz', 'cap', 'bob', 'long', 'ponytail', 'twintails', 'bun'],
  top: ['tee', 'hoodie', 'vest', 'jacket', 'suit'],
  bottom: ['pants', 'shorts', 'skirt', 'dress'],
  shoes: ['shoes', 'sneakers', 'boots', 'heels'],
  hair: ['#2b1d14', '#5a3825', '#a0522d', '#e6be62', '#f3d9a4', '#d9d9d9', '#c0392b', '#2e86de', '#8e44ad'],
  dyeStyle: ['none', 'streak', 'tips', 'under'],
  dye: ['#2d3436', '#5a3825', '#f3d9a4', '#ecf0f1', '#e74c3c', '#e84393', '#f39c12', '#2ecc71', '#2e86de', '#8e44ad'],
  shirt: ['#3867d6', '#eb3b5a', '#20bf6b', '#f7b731', '#8854d0', '#0fb9b1', '#fa8231', '#4b6584', '#f5f6fa', '#2d3436'],
  pants: ['#2d3436', '#4b6584', '#795548', '#2c3e50', '#6d214f', '#218c74'],
  accColor: ['#e74c3c', '#e84393', '#f39c12', '#f1c40f', '#2ecc71', '#1abc9c', '#3498db', '#9b59b6', '#ecf0f1', '#2d3436'],
};
export const DYE_LABELS = { none: 'none', streak: 'streak', tips: 'tips', under: 'underside' };
export const STYLE_LABELS = { twintails: 'twin tails', tee: 't-shirt' };

/**
 * Things you can wear. Each sits in one slot. price 0 = free from the start; trinket = forged guardian accessory
 * (its buff lives in items.js). tint = coloured with your accent colour.
 */
export const WEAR_SLOTS = ['head', 'face', 'ears', 'neck', 'back'];
export const SLOT_LABELS = { head: 'Head', face: 'Face', ears: 'Ears', neck: 'Neck', back: 'Back' };
export const WEARABLES = {
  headband: { slot: 'head', name: 'Headband', price: 0, tint: true },
  beanie: { slot: 'head', name: 'Beanie', price: 60, tint: true, hat: true },
  bow: { slot: 'head', name: 'Hair bow', price: 40, tint: true },
  flower: { slot: 'head', name: 'Flower clip', price: 30, tint: true },
  catears: { slot: 'head', name: 'Cat ears', price: 80 },
  headphones: { slot: 'head', name: 'Headphones', price: 90, tint: true },
  wizard: { slot: 'head', name: 'Wizard hat', price: 160, tint: true, hat: true },
  glasses: { slot: 'face', name: 'Round glasses', price: 0 },
  halfrim: { slot: 'face', name: 'Half-rim glasses', price: 45, tint: true },
  shades: { slot: 'face', name: 'Sunglasses', price: 50 },
  studs: { slot: 'ears', name: 'Stud earrings', price: 0, tint: true },
  hoops: { slot: 'ears', name: 'Gold hoops', price: 40 },
  drops: { slot: 'ears', name: 'Gem drops', price: 55, tint: true },
  scarf: { slot: 'neck', name: 'Scarf', price: 0, tint: true },
  bowtie: { slot: 'neck', name: 'Bow tie', price: 35, tint: true },
  tie: { slot: 'neck', name: 'Necktie', price: 35, tint: true },
  chain: { slot: 'neck', name: 'Silver chain', price: 70 },
  backpack: { slot: 'back', name: 'Backpack', price: 75, tint: true },
  ninjaband: { slot: 'head', name: 'Ninja headband', price: 70, tint: true },
  ninjamask: { slot: 'face', name: 'Ninja mask', price: 65 },
  kitsune: { slot: 'face', name: 'Fox mask', price: 120 },
  kabuto: { slot: 'head', name: 'Samurai kabuto', price: 180, hat: true },
  tricorn: { slot: 'head', name: 'Pirate tricorn', price: 140, hat: true },
  eyepatch: { slot: 'face', name: 'Eyepatch', price: 40 },
  bandana: { slot: 'head', name: 'Pirate bandana', price: 55, tint: true, hat: true },
  bunnyears: { slot: 'head', name: 'Bunny ears', price: 85 },
  crown: { slot: 'head', name: 'Royal Jelly Crown', trinket: true },
  laurel: { slot: 'head', name: 'Scholar’s Laurel', trinket: true },
  amulet: { slot: 'neck', name: 'Sun Amulet', trinket: true, tint: true },
  cape: { slot: 'back', name: 'Mossweave Cape', trinket: true, tint: true },
};
export const FREE_WEARABLES = Object.keys(WEARABLES).filter((k) => WEARABLES[k].price === 0);

/** What is actually drawn in each slot: chosen items, with a shown guardian accessory taking its slot. */
export function wornItems(look) {
  const w = {};
  for (const s of WEAR_SLOTS) w[s] = look[s] && look[s] !== 'none' ? look[s] : null;
  // older looks kept a single `accessory`
  const legacy = look.accessory && look.accessory !== 'none' ? look.accessory : null;
  if (legacy && WEARABLES[legacy] && !WEARABLES[legacy].trinket && !WEAR_SLOTS.some((s) => look[s])) w[WEARABLES[legacy].slot] = legacy;
  const t = look.trinket && look.trinket !== 'none' ? look.trinket : legacy && WEARABLES[legacy]?.trinket ? legacy : null;
  if (t && WEARABLES[t] && look.showTrinket !== false) w[WEARABLES[t].slot] = t;
  return w;
}

export const DEFAULT_LOOK = {
  skin: AVATAR_OPTIONS.skin[1],
  hairStyle: 'short',
  hair: AVATAR_OPTIONS.hair[0],
  dyeStyle: 'none',
  dye: '#2d3436',
  shirt: AVATAR_OPTIONS.shirt[0],
  pants: AVATAR_OPTIONS.pants[0],
  top: 'tee', outer: '#2d3436', bottom: 'pants', belt: true, lashes: false, shoes: 'shoes', shoeColor: '#3b2a20',
  head: 'none', face: 'none', ears: 'none', neck: 'none', back: 'none',
  accColor: '#e74c3c',
  trinket: 'none',
  showTrinket: true,
  weapon: 'sword',
};

/**
 * Recolours part of a hair layer with the dye colour. `pal` is [base, shadow, highlight] as drawn;
 * cfg.streak(x,y) picks streak pixels, cfg.tips how many pixels at the end of each strand, cfg.under the row
 * below which the underside shows, cfg.spike the row above which spike tips count as tips.
 */
function applyDye(layer, look, pal, shades, cfg) {
  const style = look.dyeStyle;
  if (!style || style === 'none' || !look.dye || look.dye === look.hair) return;
  const ctx = layer.getContext('2d'), { width: w, height: h } = layer;
  const img = ctx.getImageData(0, 0, w, h), d = img.data;
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const from = pal.map(rgb), to = [look.dye, shade(look.dye, shades[0]), shade(look.dye, shades[1])].map(rgb);
  const which = (i) => from.findIndex((c) => d[i + 3] && d[i] === c[0] && d[i + 1] === c[1] && d[i + 2] === c[2]);
  const hairAt = (x, y) => which((y * w + x) * 4) >= 0;
  const pick = [];
  for (let x = 0; x < w; x++) {
    const ys = [];
    for (let y = 0; y < h; y++) if (hairAt(x, y)) ys.push(y);
    if (!ys.length) continue;
    for (const y of ys) {
      let on = false;
      if (style === 'streak') on = cfg.streak(x, y);
      else if (style === 'under') on = y >= cfg.under;
      else if (style === 'tips') {
        const bottom = ys[ys.length - 1], top = ys[0];
        on = y > bottom - cfg.tips || (top < cfg.spike && y < top + Math.max(1, cfg.tips - 1));
      }
      if (on) pick.push((y * w + x) * 4);
    }
  }
  for (const i of pick) { const k = which(i); if (k >= 0) [d[i], d[i + 1], d[i + 2]] = to[k]; }
  ctx.putImageData(img, 0, 0);
}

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
  const shoe = look.shoeColor || '#3b2a20', shoeHi = shade(shoe, 0.3), eye = '#1a1a2e';
  const kind = look.shoes || 'shoes', sole = kind === 'sneakers' ? '#f5f6fa' : shade(shoe, -0.35);
  /** One foot on the map sprite: w wide at row y, toe on the right unless flip. Boots also cover the shin. */
  const foot = (x, y, w, toeRight = true) => {
    if (kind === 'boots') p(x + (toeRight ? 0 : 1), y - 2, shoe, Math.max(2, w - 1), 2);
    if (kind === 'heels') { p(x + (toeRight ? 1 : 0), y, shoe, w - 1, 1); p(toeRight ? x : x + w - 1, y, sole, 1, 1); return; }
    p(x, y, shoe, w, 1);
    if (kind === 'sneakers') p(toeRight ? x + w - 1 : x, y, sole, 1, 1);
    else p(toeRight ? x : x + w - 1, y, shoeHi, 1, 1);
  };
  const blush = mix(skin, '#ff6f6f', 0.35);
  const capCol = shade(shirt, -0.08), capSh = shade(shirt, -0.32);

  // frame -> pose
  const walk = frame >= 2 && frame <= 5 ? frame - 2 : -1;
  const bob = frame === 1 ? 1 : walk === 1 || walk === 3 ? -1 : 0; // upper-body offset
  const blink = frame === 6;
  const stepL = walk === 0, stepR = walk === 2; // which leg is lifted (front/back) or forward (side)
  const U = (y) => y + bob; // upper body rows move with the bob

  // ---------------------------------------------------------------- clothes setup
  const top_ = look.top || 'tee', bottom = look.bottom || 'pants';
  const outer = look.outer || '#2d3436', outerSh = shade(outer, -0.28), outerHi = shade(outer, 0.18);
  const coat = top_ === 'jacket' || top_ === 'suit' || top_ === 'vest';
  const sleeve = top_ === 'jacket' || top_ === 'suit' ? outer : shirt, sleeveSh = top_ === 'jacket' || top_ === 'suit' ? outerSh : shirtSh;
  const skirtCol = bottom === 'dress' ? shirt : pants, skirtSh = shade(skirtCol, -0.28);
  const bare = bottom === 'skirt' || bottom === 'dress';
  const legCol = (y, base) => (bare || (bottom === 'shorts' && y >= 20) ? (base === pantsSh ? skinSh : skin) : base);
  const col = (x, y, c, w = 1, h = 1) => { for (let k = 0; k < h; k++) p(x, y + k, legCol(y + k, c), w, 1); };

  // ---------------------------------------------------------------- legs
  if (!side) {
    const leg = (x, lifted, sh) => {
      const top = 18, bottomY = lifted ? 20 : 21;
      col(x + (bare ? (x < 8 ? 1 : 0) : 0), top, pants, bare ? 2 : 3, bottomY - top + 1);
      if (!bare) col(x + (sh ? 2 : 0), top, pantsSh, 1, bottomY - top + 1);
      foot(x - (x < 8 ? 1 : 0), bottomY + 1, 4, x >= 8);
    };
    leg(5, view === 'front' ? stepL : stepR, false);
    leg(8, view === 'front' ? stepR : stepL, true);
  } else {
    if (walk === 0 || walk === 2) {
      col(8, 18, pants, bare ? 2 : 3, 4); if (!bare) col(10, 18, pantsSh, 1, 4); foot(9, 22, 4);
      col(4, 18, pantsSh, bare ? 2 : 3, 3); foot(3, 21, 3);
      if (!bare) col(6, 18, pants, 3, 1);
    } else {
      col(6, 18, pants, bare ? 3 : 4, 4); if (!bare) col(6, 18, pantsSh, 1, 4); foot(6, 22, 5);
    }
  }

  // ---------------------------------------------------------------- torso + arms
  const armSwing = walk === 0 ? 1 : walk === 2 ? -1 : 0; // + = right arm forward (front view: lower hand)
  const belt = look.belt !== false && bottom !== 'dress';
  if (!side) {
    const top = U(12);
    p(4, top, shirt, 8, 17 - top);
    p(10, top, shirtSh, 2, 17 - top);
    p(5, top + 1, shirtHi, 1, Math.max(1, 15 - top));
    if (view === 'front') { p(7, top, skinSh, 2, 1); p(6, top, shirtHi, 1, 1); p(9, top, shirtHi, 1, 1); }
    if (coat) {
      if (view === 'back') { p(4, top, outer, 8, 18 - top); p(10, top, outerSh, 2, 18 - top); p(5, top + 1, outerHi, 1, 2); }
      else {
        p(4, top, outer, 2, 18 - top); p(10, top, outerSh, 2, 18 - top); p(5, top + 1, outerHi, 1, 2);
        if (top_ === 'suit') { p(6, top, outerSh, 1, 2); p(9, top, outerSh, 1, 2); p(5, top + 3, '#d4ac0d'); }
      }
    } else if (top_ === 'hoodie') {
      if (view === 'front') { p(4, top, shirtSh, 1, 1); p(11, top, shirtSh, 1, 1); p(6, top + 1, '#ecf0f1', 1, 2); p(9, top + 1, '#ecf0f1', 1, 2); p(5, top + 3, shirtSh, 6, 1); }
      else p(5, top, shirtSh, 6, 2);
    }
    // waist: belt, or just the top of the trousers
    if (bare) { /* skirt covers it */ } else if (belt) { p(4, 17, pantsSh, 8, 1); if (view === 'front') p(7, 17, '#d4ac0d', 2, 1); }
    else p(4, 17, pants, 8, 1);
    if (bare) {
      p(4, 17, skirtCol, 8, 1); p(3, 18, skirtCol, 10, bottom === 'dress' ? 3 : 2); p(3, bottom === 'dress' ? 20 : 19, skirtSh, 10, 1);
      for (let x = 4; x < 12; x += 2) p(x, 18, skirtSh, 1, 1);
      if (belt) { p(4, 17, shade(skirtCol, -0.4), 8, 1); if (view === 'front') p(7, 17, '#d4ac0d', 2, 1); }
    }
    // arms: sleeve, then hand
    const arm = (x, swing, c) => {
      p(x, top, c, 1, 3);
      p(x, top + 3, sleeveSh, 1, 1);
      p(x, top + 4 + swing, skin, 1, 2);
    };
    arm(3, view === 'front' ? -armSwing : armSwing, sleeve);
    arm(12, view === 'front' ? armSwing : -armSwing, sleeveSh);
  } else {
    const top = U(12);
    p(5, top, shirt, 6, 17 - top);
    p(5, top, shirtSh, 1, 17 - top);
    p(9, top + 1, shirtHi, 1, Math.max(1, 15 - top));
    if (coat) { p(5, top, outer, 4, 18 - top); p(5, top, outerSh, 1, 18 - top); if (top_ === 'suit') p(8, top, outerSh, 1, 3); }
    else if (top_ === 'hoodie') { p(5, top, shirtSh, 3, 2); p(10, top + 1, '#ecf0f1', 1, 2); }
    if (bare) {
      p(5, 17, skirtCol, 6, 1); p(4, 18, skirtCol, 8, bottom === 'dress' ? 3 : 2); p(4, bottom === 'dress' ? 20 : 19, skirtSh, 8, 1);
      if (belt) p(5, 17, shade(skirtCol, -0.4), 6, 1);
    } else p(5, 17, belt ? pantsSh : pants, 6, 1);
    // near arm swings forward/back
    const ax = walk === 0 ? 9 : walk === 2 ? 5 : 7;
    p(ax, top, sleeveSh, 2, 3);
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
      if (look.lashes && !blink) { p(5, hy + 5, eye); p(10, hy + 5, eye); }
    }
  } else {
    p(6, hy + 3, skin, 5, 1);
    p(5, hy + 4, skin, 7, 6);
    p(6, hy + 10, skin, 5, 1);
    p(12, hy + 7, skin); // nose
    p(5, hy + 4, skinSh, 1, 6);
    p(7, hy + 11, skinSh, 2, 1);
    if (blink) p(10, hy + 7, eye); else { p(10, hy + 6, eye, 1, 2); p(10, hy + 6, '#4a4a6a'); if (look.lashes) p(11, hy + 5, eye); }
    p(10, hy + 8, blush);
    p(7, hy + 7, skinSh); // ear
  }

  // ---------------------------------------------------------------- hair (own layer, so it can be dyed)
  const hs = look.hairStyle;
  const [hl, hctx] = makeCanvas(CHAR_W, CHAR_H);
  const H = (x, y, w = 1, h = 1, col = hair) => { hctx.fillStyle = col; hctx.fillRect(x, hy + y, w, h); };
  if (hs === 'cap') {
    if (view === 'front') { H(4, 1, 8, 3, capCol); H(5, 1, 3, 1, shade(capCol, 0.2)); H(3, 4, 10, 1, capSh); H(4, 5, 1, 2); H(11, 5, 1, 2, hairSh); }
    else if (view === 'back') { H(4, 1, 8, 4, capCol); H(4, 4, 8, 1, capSh); H(4, 5, 8, 4); H(4, 8, 8, 1, hairSh); }
    else { H(5, 1, 7, 3, capCol); H(6, 1, 3, 1, shade(capCol, 0.2)); H(9, 4, 5, 1, capSh); H(5, 4, 3, 4); H(5, 7, 2, 1, hairSh); }
  } else if (hs === 'buzz') {
    if (view === 'front') { H(5, 2, 6, 1); H(4, 3, 8, 1); H(4, 4, 1, 1); H(11, 4, 1, 1, hairSh); }
    else if (view === 'back') { H(5, 2, 6, 1); H(4, 3, 8, 5); H(4, 7, 8, 1, hairSh); }
    else { H(6, 2, 5, 1); H(5, 3, 7, 1); H(5, 4, 2, 3); }
  } else {
    // shared base for short / messy / long / spiky / ponytail
    if (view === 'front') {
      H(5, 1, 6, 1); H(4, 2, 8, 2); H(4, 4, 1, 2); H(11, 4, 1, 2, hairSh); H(5, 4, 3, 1); H(10, 4, 1, 1, hairSh);
      H(5, 2, 3, 1, hairHi); H(11, 2, 1, 2, hairSh);
    } else if (view === 'back') {
      H(5, 1, 6, 1); H(4, 2, 8, 8); H(5, 2, 3, 1, hairHi); H(4, 9, 8, 1, hairSh); H(11, 3, 1, 6, hairSh);
    } else {
      H(6, 1, 5, 1); H(5, 2, 7, 2); H(5, 4, 3, 4); H(5, 7, 2, 1, hairSh); H(11, 4, 1, 1); H(7, 2, 3, 1, hairHi);
    }
    if (hs === 'messy') {
      // tufts sticking out every which way, a cowlick, and uneven strands over the brow
      if (view === 'front') { H(3, 2, 1, 2); H(12, 3, 1, 2, hairSh); H(5, 0, 1, 1); H(8, 0, 1, 1); H(10, 0, 1, 2); H(7, 4, 1, 2); H(9, 4, 1, 1); H(4, 6, 1, 1, hairSh); H(11, 6, 1, 1, hairSh); }
      else if (view === 'back') { H(3, 3, 1, 2); H(12, 2, 1, 2, hairSh); H(5, 0, 1, 1); H(8, 0, 1, 1); H(10, 0, 1, 1); H(5, 10, 1, 1); H(8, 10, 1, 1, hairSh); H(10, 10, 1, 1, hairSh); }
      else { H(4, 2, 1, 2); H(6, 0, 1, 1); H(9, 0, 1, 1); H(12, 2, 1, 2); H(11, 5, 1, 1); H(4, 6, 1, 2, hairSh); H(8, 4, 1, 1); }
    }
    if (hs === 'bob') {
      if (view === 'front') { H(3, 3, 1, 7, hairSh); H(12, 3, 1, 7, hairSh); H(4, 6, 1, 4); H(11, 6, 1, 4, hairSh); H(4, 10, 2, 1, hairSh); H(10, 10, 2, 1, hairSh); }
      else if (view === 'back') { H(3, 3, 1, 7, hairSh); H(12, 3, 1, 7, hairSh); H(4, 10, 8, 1, hairSh); }
      else { H(4, 3, 2, 7); H(4, 9, 3, 1, hairSh); H(7, 7, 1, 3, hairSh); }
    }
    if (hs === 'twintails') {
      const tie = look.accColor || '#e74c3c';
      if (view === 'front') { H(2, 5, 2, 7, hairSh); H(12, 5, 2, 7, hairSh); H(2, 11, 1, 1, hairSh); H(13, 11, 1, 1, hairSh); H(3, 4, 1, 1, tie); H(12, 4, 1, 1, tie); }
      else if (view === 'back') { H(2, 5, 2, 7); H(12, 5, 2, 7); H(3, 4, 1, 1, tie); H(12, 4, 1, 1, tie); }
      else { H(3, 5, 2, 8); H(3, 12, 2, 1, hairSh); H(5, 4, 1, 1, tie); }
    }
    if (hs === 'bun') {
      if (view === 'front') { H(6, 0, 4, 1, hairSh); }
      else if (view === 'back') { H(6, 0, 4, 3); H(6, 2, 4, 1, hairSh); H(7, 0, 1, 1, hairHi); }
      else { H(3, 1, 3, 3); H(3, 3, 3, 1, hairSh); }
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
  const worn = wornItems(look);
  applyDye(hl, look, [hair, hairSh, hairHi], [-0.28, 0.3], {
    streak: (x, y) => { const k = x + (y - hy) * 0.35; return view === 'back' ? k >= 6 && k < 8 : view === 'side' ? k >= 9.5 && k < 11.5 : k >= 7.5 && k < 9.5; },
    tips: 2, spike: hy + 1, under: hy + 5,
  });
  if (WEARABLES[worn.head]?.hat) hctx.clearRect(0, 0, CHAR_W, hy + 3); // hats sit over the top of the hair
  ctx.drawImage(hl, 0, 0);

  // ---------------------------------------------------------------- things you wear
  const c1 = look.accColor || '#e74c3c', c2 = shade(c1, -0.28), c3 = shade(c1, 0.3);
  const gold = '#f1c40f', goldSh = '#c79a00', silver = '#dfe6e9';
  const back = worn.back, head = worn.head, face = worn.face, neck = worn.neck;
  // back items (cape / backpack)
  if (back === 'cape') {
    const k1 = look.accColor || '#8e44ad', k2 = shade(k1, -0.3);
    if (view === 'front') { p(2, U(12), k2, 1, 9); p(13, U(12), k2, 1, 9); p(6, U(12), gold); p(9, U(12), gold); }
    else if (view === 'back') { p(4, U(12), k1, 8, 9); p(4, U(12), k2, 1, 9); p(11, U(12), k2, 1, 9); p(4, U(20), k2, 8, 1); }
    else { p(3, U(12), k1, 2, 9); p(3, U(20), k2, 2, 1); }
  } else if (back === 'backpack') {
    if (view === 'front') { p(5, U(12), c2, 1, 4); p(10, U(12), c2, 1, 4); }
    else if (view === 'back') { p(4, U(12), c1, 8, 6); p(4, U(12), c2, 8, 2); p(7, U(14), gold, 2, 1); p(4, U(17), c2, 8, 1); }
    else { p(2, U(12), c1, 3, 6); p(2, U(12), c2, 3, 1); p(6, U(12), c2, 1, 4); }
  }
  // face
  if (face === 'glasses') {
    const lens = '#dcefff', rim = '#5b6b7a';
    if (view === 'front') {
      p(5, hy + 6, lens, 2, 2); p(9, hy + 6, lens, 2, 2); p(7, hy + 6, rim, 2, 1);
      if (!blink) { p(6, hy + 6, eye, 1, 2); p(9, hy + 6, eye, 1, 2); } else { p(6, hy + 7, eye); p(9, hy + 7, eye); }
    } else if (side) {
      p(10, hy + 6, lens, 2, 2); p(7, hy + 6, rim, 3, 1);
      if (!blink) p(10, hy + 6, eye, 1, 2); else p(10, hy + 7, eye);
    }
  } else if (face === 'halfrim') {
    if (view === 'front') { p(5, hy + 5, c1, 2, 1); p(9, hy + 5, c1, 2, 1); p(7, hy + 6, c2, 2, 1); p(4, hy + 5, c2); p(11, hy + 5, c2); }
    else if (side) { p(10, hy + 5, c1, 2, 1); p(7, hy + 5, c2, 3, 1); p(11, hy + 6, c2); }
  } else if (face === 'shades') {
    const dk = '#1e272e';
    if (view === 'front') { p(5, hy + 6, dk, 2, 2); p(9, hy + 6, dk, 2, 2); p(7, hy + 6, dk, 2, 1); p(5, hy + 6, '#636e72'); p(9, hy + 6, '#636e72'); }
    else if (side) { p(10, hy + 6, dk, 2, 2); p(7, hy + 6, dk, 3, 1); p(11, hy + 6, '#636e72'); }
  } else if (face === 'ninjamask') {
    const m = '#2d3436';
    if (view === 'front') { p(4, hy + 8, m, 8, 3); p(5, hy + 9, '#3d4a50', 6, 1); }
    else if (side) { p(8, hy + 8, m, 5, 3); p(5, hy + 7, m, 3, 1); }
    else p(4, hy + 7, m, 8, 1);
  } else if (face === 'kitsune') {
    const w = '#f5f6fa', r = '#e74c3c';
    if (view === 'front') { p(4, hy + 5, w, 8, 5); p(6, hy + 10, w, 4, 1); p(5, hy + 7, eye, 2, 1); p(9, hy + 7, eye, 2, 1); p(4, hy + 5, r); p(11, hy + 5, r); p(7, hy + 9, eye, 2, 1); }
    else if (side) { p(8, hy + 5, w, 5, 5); p(13, hy + 7, w, 1, 2); p(10, hy + 7, eye, 2, 1); p(9, hy + 5, r, 2, 1); p(13, hy + 8, eye); p(5, hy + 6, r, 3, 1); }
    else p(4, hy + 6, r, 8, 1);
  } else if (face === 'eyepatch') {
    const k = '#1e272e';
    if (view === 'front') { p(9, hy + 6, k, 2, 2); p(4, hy + 4, k, 2, 1); p(6, hy + 5, k, 3, 1); }
    else if (side) { p(10, hy + 6, k, 2, 2); p(5, hy + 4, k, 3, 1); p(8, hy + 5, k, 2, 1); }
    else p(4, hy + 5, k, 8, 1);
  }
  // neck
  if (neck === 'scarf') {
    if (view === 'front') { p(5, U(12), c1, 6, 1); p(9, U(13), c2, 1, 3); }
    else if (view === 'back') p(4, U(12), c1, 8, 1);
    else { p(6, U(12), c1, 5, 1); p(5, U(13), c2, 1, 3); }
  } else if (neck === 'bowtie') {
    if (view === 'front') { p(6, U(12), c1, 1, 2); p(9, U(12), c1, 1, 2); p(7, U(12), c2, 2, 1); }
    else if (side) { p(10, U(12), c1, 1, 2); }
  } else if (neck === 'tie') {
    if (view === 'front') { p(7, U(12), c2, 2, 1); p(7, U(13), c1, 2, 3); p(8, U(13), c2, 1, 3); }
    else if (side) { p(10, U(12), c1, 1, 3); }
  } else if (neck === 'chain') {
    if (view === 'front') { p(6, U(12), silver); p(9, U(12), silver); p(7, U(13), silver, 2, 1); p(7, U(14), '#74b9ff', 2, 1); }
    else if (side) { p(9, U(13), silver); p(10, U(12), silver); }
    else p(5, U(12), silver, 6, 1);
  } else if (neck === 'amulet') {
    const gem = look.accColor || '#3498db';
    if (view === 'front') { p(6, U(13), gold); p(9, U(13), gold); p(7, U(14), gem, 2, 2); p(7, U(14), shade(gem, 0.4)); }
    else if (side) { p(9, U(14), gem, 1, 2); }
  }
  // ears
  const ears = worn.ears;
  if (ears) {
    const metal = ears === 'hoops' ? gold : ears === 'studs' ? c1 : gold, gem = c1;
    if (view === 'front') { p(3, hy + 8, metal); p(12, hy + 8, metal); if (ears === 'drops') { p(3, hy + 9, gem); p(12, hy + 9, gem); } if (ears === 'hoops') { p(3, hy + 9, metal); p(12, hy + 9, metal); } }
    else if (view === 'side') { p(7, hy + 8, metal); if (ears !== 'studs') p(7, hy + 9, ears === 'drops' ? gem : metal); }
    else { p(3, hy + 8, metal); p(12, hy + 8, metal); }
  }
  // head
  if (head === 'headband') {
    if (view === 'front') p(4, hy + 4, c1, 8, 1);
    else if (view === 'back') { p(4, hy + 4, c1, 8, 1); p(10, hy + 5, c1, 2, 2); }
    else { p(5, hy + 4, c1, 7, 1); p(4, hy + 5, c1, 1, 2); }
  } else if (head === 'beanie') {
    if (view === 'front') { p(4, hy + 1, c1, 8, 3); p(5, hy + 1, c3, 2, 1); p(3, hy + 3, c2, 10, 1); p(7, hy, c3, 2, 1); }
    else if (view === 'back') { p(4, hy + 1, c1, 8, 3); p(3, hy + 3, c2, 10, 1); p(7, hy, c3, 2, 1); }
    else { p(5, hy + 1, c1, 7, 3); p(6, hy + 1, c3, 2, 1); p(4, hy + 3, c2, 9, 1); p(7, hy, c3, 2, 1); }
  } else if (head === 'wizard') {
    const star = gold;
    const rows = view === 'side' ? [[7, 9], [6, 10], [5, 11]] : [[7, 9], [6, 10], [5, 11]];
    rows.forEach(([a, b], i) => p(a, hy + i, c1, b - a, 1));
    p(view === 'side' ? 9 : 8, hy, c3); p(view === 'side' ? 10 : 9, hy + 1, star);
    p(3, hy + 3, c2, 10, 1); p(4, hy + 2, c2, 1, 1); p(11, hy + 2, c2, 1, 1);
  } else if (head === 'bow') {
    if (view === 'front') { p(9, hy, c1, 1, 2); p(11, hy, c1, 1, 2); p(10, hy + 1, c2); }
    else if (view === 'back') { p(5, hy, c1, 1, 2); p(7, hy, c1, 1, 2); p(6, hy + 1, c2); }
    else { p(5, hy, c1, 1, 2); p(7, hy, c1, 1, 2); p(6, hy + 1, c2); }
  } else if (head === 'flower') {
    const fx = view === 'front' ? 11 : view === 'back' ? 4 : 6;
    p(fx - 1, hy + 3, c1); p(fx + 1, hy + 3, c1); p(fx, hy + 2, c1); p(fx, hy + 4, c1); p(fx, hy + 3, gold);
  } else if (head === 'catears') {
    const inner = '#f8a5c2';
    if (view === 'side') { p(6, hy, hair, 2, 2); p(7, hy + 1, inner); p(9, hy, hair, 2, 2); }
    else { p(4, hy, hair, 2, 2); p(10, hy, hair, 2, 2); if (view === 'front') { p(5, hy + 1, inner); p(10, hy + 1, inner); } }
  } else if (head === 'headphones') {
    const band = '#2d3436';
    if (view === 'front') { p(4, hy + 1, band, 8, 1); p(3, hy + 2, band, 1, 3); p(12, hy + 2, band, 1, 3); p(2, hy + 5, c1, 2, 3); p(12, hy + 5, c1, 2, 3); }
    else if (view === 'back') { p(4, hy + 1, band, 8, 1); p(3, hy + 2, band, 1, 3); p(12, hy + 2, band, 1, 3); p(2, hy + 5, c1, 2, 3); p(12, hy + 5, c1, 2, 3); }
    else { p(6, hy + 1, band, 5, 1); p(7, hy + 2, band, 1, 3); p(6, hy + 5, c1, 3, 3); p(7, hy + 6, c2); }
  } else if (head === 'crown') {
    if (side) { p(6, hy + 1, gold, 5, 1); p(6, hy, gold); p(8, hy, gold); p(10, hy, gold); p(8, hy + 1, '#e74c3c'); }
    else { p(5, hy + 1, gold, 6, 1); p(5, hy, gold); p(7, hy, gold, 2, 1); p(10, hy, gold); p(10, hy + 1, goldSh); if (view === 'front') p(7, hy + 1, '#e74c3c', 2, 1); }
  } else if (head === 'ninjaband') {
    const plate = '#dfe6e9';
    if (view === 'front') { p(4, hy + 4, c1, 8, 1); p(6, hy + 3, plate, 4, 2); p(7, hy + 4, '#636e72', 2, 1); }
    else if (view === 'back') { p(4, hy + 4, c1, 8, 1); p(7, hy + 5, c1, 1, 4); p(8, hy + 5, c2, 1, 3); }
    else { p(5, hy + 4, c1, 7, 1); p(9, hy + 3, plate, 3, 2); p(4, hy + 5, c1, 1, 3); p(3, hy + 6, c2, 1, 3); }
  } else if (head === 'bandana') {
    const dot = '#ffffff';
    if (view === 'back') { p(4, hy, c1, 8, 5); p(7, hy + 5, c2, 2, 1); p(7, hy + 6, c1, 1, 2); p(8, hy + 6, c2, 1, 2); p(5, hy + 1, dot); p(9, hy + 2, dot); }
    else if (side) { p(4, hy, c1, 8, 5); p(4, hy + 4, c2, 8, 1); p(3, hy + 5, c1, 1, 2); p(2, hy + 6, c2, 1, 2); p(7, hy + 1, dot); p(10, hy + 2, dot); }
    else { p(4, hy, c1, 8, 5); p(3, hy + 4, c2, 10, 1); p(5, hy + 1, dot); p(9, hy + 2, dot); p(7, hy + 3, dot); }
  } else if (head === 'tricorn') {
    const k = '#2d3436', kh = '#4a5459';
    if (side) { p(4, hy, k, 8, 3); p(2, hy + 3, k, 12, 1); p(12, hy + 2, k, 2, 1); p(2, hy + 2, k, 1, 1); p(2, hy + 3, gold, 12, 1); p(7, hy + 1, '#f5f6fa', 2, 1); }
    else { p(4, hy, k, 8, 3); p(2, hy + 3, k, 12, 1); p(1, hy + 2, k, 2, 1); p(13, hy + 2, k, 2, 1); p(2, hy + 3, gold, 12, 1); p(5, hy, kh, 2, 1); if (view === 'front') p(7, hy + 1, '#f5f6fa', 2, 1); }
  } else if (head === 'kabuto') {
    const k = '#2d3436', k2 = '#4a3b3b', red = '#c0392b';
    if (view === 'front') { p(4, hy + 1, k, 8, 3); p(2, hy + 4, k2, 3, 3); p(11, hy + 4, k2, 3, 3); p(4, hy + 3, k2, 8, 1); p(5, hy, gold, 1, 1); p(10, hy, gold, 1, 1); p(6, hy + 1, gold, 4, 1); p(7, hy + 2, red, 2, 1); }
    else if (view === 'back') { p(4, hy + 1, k, 8, 3); p(3, hy + 4, k2, 10, 3); p(3, hy + 5, red, 10, 1); }
    else { p(4, hy + 1, k, 8, 3); p(3, hy + 4, k2, 5, 3); p(3, hy + 5, red, 5, 1); p(11, hy + 3, k2, 2, 1); p(10, hy, gold, 1, 1); p(9, hy + 1, gold, 3, 1); }
  } else if (head === 'bunnyears') {
    const w = '#f5f6fa', pink = '#f8a5c2';
    if (side) { p(6, hy - 1, w, 2, 3); p(6, hy, pink, 1, 2); p(9, hy - 1, w, 2, 3); p(4, hy + 2, pink, 8, 1); }
    else { p(4, hy - 1, w, 2, 3); p(10, hy - 1, w, 2, 3); p(4, hy + 2, pink, 8, 1); if (view === 'front') { p(5, hy, pink, 1, 2); p(10, hy, pink, 1, 2); } }
  } else if (head === 'laurel') {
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
  crab: [
    '................',
    '................',
    '................',
    '................',
    '.bb..........bb.',
    'baab..e..e..baab',
    'baab..p..p..baab',
    '.bb.b.a..a.b.bb.',
    '....baaaaaab....',
    '...baaaaaaaab...',
    '..baacaaaacaab..',
    '..baaaammaaaab..',
    '...baaaaaaaab...',
    '..b.b.b..b.b.b..',
    '.b..b......b..b.',
    '................',
  ],
  jelly: [
    '................',
    '.....aaaaaa.....',
    '...aaccaaaaaa...',
    '..aacaaaaaaaaa..',
    '..aaaaaaaaaaaa..',
    '..aaepaaaaepaa..',
    '..aaaaammaaaaa..',
    '..bbbbbbbbbbbb..',
    '...b.b.bb.b.b...',
    '...b.b.b..b.b...',
    '..b..b.b..b..b..',
    '..b.b..b.b..b...',
    '...b.b..b..b.b..',
    '...b..b.b.b..b..',
    '....b...b...b...',
    '................',
  ],
  golem: [
    '................',
    '.....bbbbbb.....',
    '....baaaaaab....',
    '....aepaaepa....',
    '....aaaaaaaa....',
    '....baammaab....',
    '..bbbaaaaaabbb..',
    '.baaacaaaaacaab.',
    '.baaaaaaaaaaaab.',
    '.bab.baaaab.bab.',
    '.aab.baaaab.baa.',
    '.bb..baaaab..bb.',
    '.....baabaab....',
    '.....baa.baa....',
    '....bbbb.bbbb...',
    '................',
  ],
  imp: [
    '................',
    '....a......a....',
    '....aa....aa....',
    '.....aaaaaa.....',
    'b...aepaaepa...b',
    'bb..aaaaaaaa..bb',
    'bbb.aaatataa.bbb',
    'bbbbbaaaaaabbbbb',
    '.bbbbaaccaabbbb.',
    '..bb.aaaaaa.bb..',
    '.....aaaaaa.....',
    '......a..a......',
    '.....aa..aa.....',
    '................',
    '................',
    '................',
  ],
  drone: [
    '................',
    'bbbb........bbbb',
    '.cc..........cc.',
    '..c..........c..',
    '..cc..aaaa..cc..',
    '...caaaaaaaac...',
    '...aaaeeeeaaa...',
    '..aaaeppppeaaa..',
    '..aaaeppppeaaa..',
    '..aaaaeeeeaaaa..',
    '...aaaaaaaaaa...',
    '....mmmmmmmm....',
    '.....m....m.....',
    '....mm....mm....',
    '................',
    '................',
  ],
  worm: [
    '................',
    '................',
    '................',
    '................',
    '..........aaaa..',
    '.........aaaaaa.',
    '.........aepaep.',
    '.........aaaaaa.',
    '..cc....aaammaa.',
    '.caac..baaaaab..',
    '.caaacbaaaab....',
    '..caaaaaaab.....',
    '...baaaaab......',
    '....bbbbb.......',
    '................',
    '................',
  ],
  sentinel: [
    '................',
    '.......c........',
    '.......c........',
    '.....aaaaaa.....',
    '....aaaaaaaa....',
    '....aeeeeeea....',
    '....aeppppea....',
    '....aaaaaaaa....',
    '..bbbaaaaaabbb..',
    '.bab.accca.bab..',
    '.bab.aaaaa.bab..',
    '.cc..aaaaa..cc..',
    '.....aa.aa......',
    '.....aa.aa......',
    '....bbb.bbb.....',
    '................',
  ],
  owl: [
    '................',
    '...b........b...',
    '...bb......bb...',
    '...baaaaaaaab...',
    '..baeeaaaaeeab..',
    '..baepaaaaepab..',
    '..baaaammaaaab..',
    '.bbbaccccccabbb.',
    'bbbbaccccccabbbb',
    '.bbbaccccccabbb.',
    '..bbaaaaaaaabb..',
    '....aaaaaaaa....',
    '.....mm..mm.....',
    '................',
    '................',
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
  // zone 4 - Coral Coast
  crab: { map: 'crab', name: 'Quiz Crab', pal: { a: '#e8574a', b: '#9c2b22', c: '#ffa08a', e: '#ffffff', p: '#1b1b2a', m: '#5a1a14' } },
  jelly: { map: 'jelly', name: 'Brain Jelly', pal: { a: '#b28dff', b: '#7a54d6', c: '#efe2ff', e: '#ffffff', p: '#1b1b2a', m: '#5b3a9a' } },
  // zone 5 - Frostpeak
  snowling: { map: 'slime', name: 'Snowling', pal: { a: '#e6f4ff', b: '#8fb8de', c: '#ffffff', e: '#ffffff', p: '#1b1b2a', m: '#1b1b2a', t: '#fff' } },
  icegolem: { map: 'golem', name: 'Ice Golem', pal: { a: '#9fd3f0', b: '#4a7fa8', c: '#e0f4ff', e: '#e0ffff', p: '#1b3a5c', m: '#1b3a5c' } },
  // zone 6 - Ember Caldera
  imp: { map: 'imp', name: 'Ember Imp', pal: { a: '#d63c2f', b: '#5a1a1a', c: '#ff9b6a', e: '#ffe27a', p: '#1b1b2a', t: '#ffffff' } },
  magmablob: { map: 'slime', name: 'Magma Blob', pal: { a: '#ff7a1a', b: '#8a2a0a', c: '#ffd36a', e: '#ffffff', p: '#1b1b2a', m: '#3a0a00', t: '#fff' } },
  // zone 7 - Astral Archive
  owl: { map: 'owl', name: 'Archive Owl', pal: { a: '#7d6bd6', b: '#3c2f85', c: '#e9e2ff', e: '#fff6b0', p: '#1b1b2a', m: '#f1c40f' } },
  starwisp: { map: 'wraith', name: 'Star Wisp', pal: { a: '#b9c7ff', b: '#5a63c9', c: '#ffffff', p: '#f1c40f', m: '#2a2470' } },
  // zone 8 - Neon District
  glitch: { map: 'slime', name: 'Glitch Slime', pal: { a: '#ff3df2', b: '#7a1a8a', c: '#3df2ff', e: '#ffffff', p: '#1b1b2a', m: '#1b1b2a', t: '#fff' } },
  drone: { map: 'drone', name: 'Spy Drone', pal: { a: '#9aa3ad', b: '#3a4152', c: '#5b636d', e: '#ffe27a', p: '#ff4d4d', m: '#3a4152' } },
  // zone 9 - Server Farm
  worm: { map: 'worm', name: 'Malware Worm', pal: { a: '#7cff6b', b: '#2a8a3a', c: '#c8ffb8', e: '#ffffff', p: '#1b1b2a', m: '#1b1b2a' } },
  spybot: { map: 'golem', name: 'Spyware Bot', pal: { a: '#5b636d', b: '#2a2d38', c: '#3df2ff', e: '#ff4d4d', p: '#ffffff', m: '#1b1b2a' } },
  // zone 10 - Skyline
  phisher: { map: 'wraith', name: 'Phish Phantom', pal: { a: '#5ab8e6', b: '#1d5f8a', c: '#e0f6ff', p: '#ffe27a', m: '#0b2a40' } },
  spoofbat: { map: 'bat', name: 'Spoof Bat', pal: { a: '#ff9f43', b: '#8a4a10', c: '#ffd29a', e: '#fff', p: '#3df2ff', m: '#1b1b2a', t: '#fff' } },
  // zone 11 - The Mainframe
  rootkit: { map: 'skeleton', name: 'Rootkit', pal: { a: '#3df27a', b: '#1a6b3a', c: '#9effc0', p: '#06142b', t: '#1a6b3a' } },
  daemon: { map: 'sentinel', name: 'Rogue Daemon', pal: { a: '#2c3140', b: '#ff3df2', c: '#3df2ff', e: '#06142b', p: '#ff4d4d', m: '#1b1b2a' } },
};

export const BOSS_TYPES = {
  kingslime: { base: 'slime', name: 'King Slime' },
  eldershroom: { base: 'shroom', name: 'Elder Shroom', pal: { a: '#8e44ad', b: '#5b2c6f', c: '#f5b7b1', d: '#d7bde2' } },
  pharaoh: { base: 'wraith', name: 'Pharaoh Wraith', pal: { a: '#f7dc6f', b: '#b7950b', c: '#fff' } },
  lichking: { base: 'skeleton', name: 'Lich King', pal: { a: '#d5f5e3', b: '#1e8449', c: '#58d68d', p: '#c0392b' } },
  kraken: { base: 'jelly', name: 'Tidecaller Kraken', pal: { a: '#2ec4b6', b: '#137a72', c: '#bff5ef', m: '#0b4f4a' } },
  frostking: { base: 'icegolem', name: 'Frost Titan', pal: { a: '#dff3ff', b: '#7fa8c9', c: '#ffffff' } },
  overlord: { base: 'imp', name: 'Ember Overlord', pal: { a: '#8a1c1c', b: '#2a0a0a', c: '#ffb347' } },
  archon: { base: 'owl', name: 'Grand Archon', pal: { a: '#f1d36b', b: '#8a6d1a', c: '#fff8d6', e: '#ffffff' } },
  botnet: { base: 'drone', name: 'Botnet Hive', pal: { a: '#ff3df2', b: '#3a1050', c: '#7a1a8a', e: '#3df2ff' } },
  ransom: { base: 'spybot', name: 'Ransomware Rex', pal: { a: '#c0392b', b: '#3a0a0a', c: '#ffe27a', e: '#ffe27a' } },
  zeroday: { base: 'phisher', name: 'Zero-Day Phantom', pal: { a: '#1b1b2a', b: '#06070d', c: '#ff3df2', p: '#3df2ff' } },
  kernel: { base: 'daemon', name: 'Rogue Kernel', pal: { a: '#e8feff', b: '#3df2ff', c: '#ff3df2', e: '#0b1024', p: '#ff3df2' } },
};

/** Monsters that fly over trees and water in the overworld, and hover above their platform in battle. */
export const FLYING = new Set(['bat', 'shadowbat', 'wraith', 'phantom', 'jelly', 'imp', 'owl', 'starwisp', 'pharaoh', 'kraken', 'overlord', 'archon',
  'drone', 'phisher', 'spoofbat', 'botnet', 'zeroday']);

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
  } else if (kind === 'bat' || kind === 'imp' || kind === 'owl') {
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
  } else if (kind === 'crab') {
    // claws snap open and shut while it scuttles side to side
    const claws = (x, y) => y >= 4 && y <= 6 && (x <= 3 || x >= 12);
    add(rows); add(movePart(rows, claws, 0, -1)); add(movePart(rows, () => true, 1, 0), 1);
    add(movePart(movePart(rows, () => true, 1, 0), claws, 0, -1), 1); add(rows); add(movePart(rows, () => true, -1, 0), -1);
  } else if (kind === 'golem') {
    // a heavy stomp: shoulders drop, then it straightens
    const top = (x, y) => y <= 11;
    add(rows); add(rows); add(movePart(rows, top, 0, 1), 0, 1); add(movePart(rows, top, 0, 1), 0, 1); add(rows); add(replaceChars(rows, { e: 'a', p: 'b' }));
  } else if (kind === 'wraith' || kind === 'jelly') {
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
  } else if (kind === 'drone') {
    // rotors blur, the body hovers and the lens blinks
    const rotors = (x, y) => y <= 1;
    for (let i = 0; i < 6; i++) {
      let r = i % 2 ? replaceChars(rows, {}) : movePart(rows, rotors, i % 4 ? 1 : -1, 0);
      const bob = [0, 0, 1, 1, 0, 0][i];
      r = movePart(r, () => true, 0, bob);
      if (i === 5) r = replaceChars(r, { p: 'e' });
      add(r, 0, bob);
    }
  } else if (kind === 'worm') {
    // the body ripples in a wave towards the head
    for (let i = 0; i < 6; i++) {
      const g = grid(rows), out = grid(blankRows(rows.length)), ph = (i / 6) * Math.PI * 2;
      g.forEach((r, y) => r.forEach((c, x) => { if (c === '.') return; const dy = Math.round(Math.sin(ph + x * 0.8) * (x < 9 ? 1 : 0.4)); if (y + dy >= 0 && y + dy < rows.length) out[y + dy][x] = c; }));
      add(ungrid(out), 0, Math.round(Math.sin(ph + 9) * 0.4));
    }
  } else if (kind === 'sentinel') {
    // antenna light pulses, arms pump, a mechanical blink
    const arms = (x, y) => y >= 8 && y <= 11 && (x <= 3 || x >= 11);
    add(rows); add(replaceChars(rows, { c: 'b' })); add(movePart(rows, arms, 0, -1));
    add(rows); add(movePart(rows, () => true, 0, 1), 0, 1); add(replaceChars(rows, { p: 'e' }));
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
  // Act II
  BEACH: 42, SHELLS: 43, SEAGRASS: 44, CORAL: 45, SNOW: 46, SNOWDRIFT: 47, SNOWPINE: 48, SNOWROCK: 49, ICE: 50,
  ASH: 51, EMBERS: 52, LAVAROCK: 53, LAVA: 54, OBSIDIAN: 55, STARFLOOR: 56, STARDUST: 57, BOOKSHELF: 58, CRYSTAL: 59,
  STARWALL: 60, STARCARPET: 61, LAVA2: 62, PORTAL: 63,
  // Act III: Cipher City
  ASPHALT: 64, ASPHALT2: 65, PLAZA: 66, NEONSIGN: 67, CAR: 68, VENDING: 69, CITYWALL: 70, CIRCUIT: 71, CABLES: 72,
  SERVERRACK: 73, COOLANT: 74, ROOFTOP: 75, VENT: 76, ANTENNA: 77, SKYLIGHT: 78, GRIDFLOOR: 79, DATAPOOL: 80, CORE: 81,
  DATACARPET: 82, HOLOTREE: 83, GRIDWALL: 84, COOLANT2: 85, DATAPOOL2: 86,
  // town fixtures redrawn on city paving
  P_FENCE: 87, P_LAMP: 88, P_WELL: 89, P_CRATE: 90, P_BARREL: 91, P_FLOWERBED: 92, P_SIGNPOST: 93, P_FRUITTREE: 94,
};
export const TILE_COUNT = 95;
/** Each town fixture's twin drawn on the paved Cipher City square. */
export const ON_PLAZA = { [T.FENCE]: T.P_FENCE, [T.LAMP]: T.P_LAMP, [T.WELL]: T.P_WELL, [T.CRATE]: T.P_CRATE, [T.BARREL]: T.P_BARREL,
  [T.FLOWERBED]: T.P_FLOWERBED, [T.SIGNPOST]: T.P_SIGNPOST, [T.FRUITTREE]: T.P_FRUITTREE };
export const BLOCKING = [T.WATER, T.WATER2, T.TREE, T.ROCK, T.CACTUS, T.WALL, T.GATE, T.ROOF, T.HOUSE, T.DOOR, T.PINE, T.PILLAR, T.ROCK_SAND,
  T.BUSH, T.FENCE, T.LAMP, T.WELL, T.CRATE, T.BARREL, T.LOG, T.PALM, T.BANNER, T.TORCH, T.FRUITTREE, T.SIGNPOST,
  T.CORAL, T.SNOWPINE, T.SNOWROCK, T.ICE, T.LAVAROCK, T.LAVA, T.LAVA2, T.OBSIDIAN, T.BOOKSHELF, T.CRYSTAL, T.STARWALL,
  T.NEONSIGN, T.CAR, T.VENDING, T.CITYWALL, T.SERVERRACK, T.COOLANT, T.COOLANT2, T.VENT, T.ANTENNA, T.SKYLIGHT, T.DATAPOOL, T.DATAPOOL2, T.CORE, T.HOLOTREE, T.GRIDWALL,
  T.P_FENCE, T.P_LAMP, T.P_WELL, T.P_CRATE, T.P_BARREL, T.P_FLOWERBED, T.P_SIGNPOST, T.P_FRUITTREE];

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

function drawTile(id, onPlaza = false) {
  const twin = Object.entries(ON_PLAZA).find(([, v]) => v === id);
  if (twin) return drawTile(Number(twin[0]), true);
  const [c, ctx] = makeCanvas(16, 16);
  const rng = mulberry32(1000 + id * 77);
  const p = (x, y, col, w = 1, h = 1) => { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); };
  const plaza = () => { p(0, 0, '#8f96a8', 16, 16); p(0, 7, '#767c8c', 16, 1); p(7, 0, '#767c8c', 1, 7); p(3, 8, '#767c8c', 1, 8); p(11, 8, '#767c8c', 1, 8); };
  const grass = () => (onPlaza ? plaza() : noiseFill(ctx, rng, '#5fbf4a', ['#4ea83c', '#6fd15a', '#4ea83c'], 0.12));
  const dirt = () => (onPlaza ? plaza() : noiseFill(ctx, rng, '#d2b48c', ['#c4a47a', '#e0c49c'], 0.15));
  const dgrass = () => noiseFill(ctx, rng, '#3f8f3a', ['#347a30', '#4aa043'], 0.14);
  const sand = () => noiseFill(ctx, rng, '#e8cf8f', ['#d9bd78', '#f3dfa8'], 0.12);
  const beach = () => noiseFill(ctx, rng, '#f2e2b0', ['#e6d39c', '#fbefc8', '#e9d6a4'], 0.13);
  const snow = () => noiseFill(ctx, rng, '#eef6ff', ['#dbe9f7', '#ffffff', '#cfe0f2'], 0.12);
  const ash = () => noiseFill(ctx, rng, '#4a3a3a', ['#3d2f2f', '#5a4848', '#6b3a2a'], 0.16);
  const stars = () => { noiseFill(ctx, rng, '#221d4f', ['#1b1740', '#2a2560'], 0.14); p(rng() * 15 | 0, rng() * 15 | 0, '#ffffff'); };
  const asphalt = () => noiseFill(ctx, rng, '#3a3d4a', ['#33363f', '#444858', '#2e3039'], 0.16);
  const circuit = () => { p(0, 0, '#1c2a2a', 16, 16); p(0, 7, '#24403c', 16, 1); p(7, 0, '#24403c', 1, 16); p(3, 3, '#2f6b5c', 1, 1); p(12, 11, '#2f6b5c', 1, 1); p(10, 3, '#2f6b5c', 3, 1); };
  const rooftop = () => noiseFill(ctx, rng, '#7d8590', ['#727a84', '#89919b', '#6a717b'], 0.14);
  const grid = () => { p(0, 0, '#0d1430', 16, 16); p(0, 0, '#1d2d66', 16, 1); p(0, 0, '#1d2d66', 1, 16); p(8, 8, '#2a3f88', 1, 1); };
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
      dirt();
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
      dirt();
      p(2, 3, '#a1887f', 12, 11); p(2, 3, '#bcaaa4', 12, 1); p(2, 3, '#6d4c41', 1, 11); p(13, 3, '#6d4c41', 1, 11);
      p(2, 13, '#6d4c41', 12, 1); p(3, 8, '#6d4c41', 10, 1);
      for (let i = 0; i < 10; i++) p(3 + i, 4 + Math.floor(i * 0.9), '#8d6e63');
      break;
    case T.BARREL:
      dirt();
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
    // ---------------- Act II
    case T.BEACH: beach(); break;
    case T.SHELLS:
      beach();
      p(3, 4, '#ffb6c1', 3, 2); p(4, 3, '#ffd1dc'); p(10, 9, '#fff3e0', 3, 3); p(11, 10, '#f4a261'); p(6, 12, '#ffffff', 2, 1); p(12, 3, '#ffb6c1', 2, 1);
      break;
    case T.SEAGRASS:
      beach();
      for (const [x, y] of [[3, 5], [10, 3], [7, 10]]) { p(x, y, '#3aa66b', 1, 4); p(x + 1, y + 1, '#52c483', 1, 3); p(x - 1, y + 2, '#2e8b57', 1, 2); }
      break;
    case T.CORAL:
      beach();
      p(3, 6, '#ff6f91', 2, 9); p(1, 4, '#ff6f91', 2, 5); p(5, 3, '#ff6f91', 2, 6); p(9, 5, '#ff9671', 2, 10); p(11, 2, '#ff9671', 2, 6); p(7, 8, '#ff9671', 2, 4);
      p(1, 3, '#ffc2d1'); p(5, 2, '#ffc2d1'); p(11, 1, '#ffd6a5'); p(2, 14, '#c44569', 12, 1);
      break;
    case T.SNOW: snow(); break;
    case T.SNOWDRIFT:
      snow();
      p(1, 9, '#d6e6f5', 9, 2); p(3, 8, '#ffffff', 5, 1); p(9, 4, '#d6e6f5', 5, 1); p(10, 3, '#ffffff', 3, 1); p(5, 13, '#bcd2ea', 6, 1);
      break;
    case T.SNOWPINE:
      snow();
      p(7, 13, '#5d4037', 2, 3);
      for (let r = 0; r < 12; r++) {
        const w = Math.min(12, 2 + Math.floor(r * 0.9) + (r % 4 === 3 ? -2 : 0));
        p(8 - Math.ceil(w / 2), 1 + r, r % 4 === 0 ? '#ffffff' : r % 4 === 1 ? '#2e6b5a' : '#1e5446', w, 1);
      }
      break;
    case T.SNOWROCK:
      snow();
      p(3, 5, '#8fa3b8', 10, 8); p(4, 4, '#8fa3b8', 8, 1); p(2, 7, '#8fa3b8', 12, 5);
      p(3, 4, '#ffffff', 9, 2); p(2, 6, '#ffffff', 4, 1); p(3, 11, '#6c7f93', 10, 2);
      break;
    case T.ICE:
      p(0, 0, '#9fd3f0', 16, 16); p(2, 3, '#e0f4ff', 5, 1); p(9, 8, '#e0f4ff', 4, 1); p(4, 12, '#c3e6fa', 6, 1); p(12, 2, '#7fbde0', 2, 1);
      p(3, 4, '#ffffff'); p(10, 9, '#ffffff');
      break;
    case T.ASH: ash(); break;
    case T.EMBERS:
      ash();
      p(3, 5, '#ff7b39'); p(4, 5, '#ffb347'); p(11, 9, '#ff7b39'); p(10, 10, '#e74c3c'); p(7, 13, '#ffb347'); p(13, 3, '#ff7b39');
      break;
    case T.LAVAROCK:
      ash();
      p(2, 5, '#3b2f2f', 12, 9); p(3, 4, '#3b2f2f', 10, 1); p(4, 6, '#5a4646', 4, 2); p(6, 9, '#ff5e1a', 4, 1); p(9, 7, '#ff9f1a', 1, 3); p(3, 13, '#241c1c', 10, 1);
      break;
    case T.LAVA:
    case T.LAVA2:
      p(0, 0, '#e2491b', 16, 16);
      for (const [x, y, w] of id === T.LAVA ? [[2, 3, 5], [9, 8, 4], [4, 12, 4], [12, 1, 3]] : [[5, 2, 4], [1, 9, 4], [10, 12, 4], [11, 5, 3]]) { p(x, y, '#ffb21a', w, 1); p(x + 1, y + 1, '#ff7a1a', w - 1, 1); }
      p(id === T.LAVA ? 7 : 3, id === T.LAVA ? 6 : 6, '#fff07a', 1, 1);
      break;
    case T.OBSIDIAN:
      ash();
      p(6, 1, '#1d1530', 4, 14); p(5, 5, '#1d1530', 6, 10); p(4, 9, '#1d1530', 8, 6); p(7, 2, '#5b4b8a', 1, 10); p(9, 6, '#3a2d5c', 1, 7); p(3, 14, '#120d1f', 10, 1);
      break;
    case T.STARFLOOR: stars(); break;
    case T.STARDUST:
      stars();
      p(4, 4, '#fff6b0'); p(3, 4, '#c9b8ff'); p(5, 4, '#c9b8ff'); p(4, 3, '#c9b8ff'); p(4, 5, '#c9b8ff'); p(11, 10, '#fff6b0'); p(12, 10, '#9ad0ff');
      break;
    case T.BOOKSHELF:
      stars();
      p(1, 1, '#5b3a29', 14, 14); p(2, 2, '#3a2418', 12, 12); p(1, 5, '#7a5039', 14, 1); p(1, 10, '#7a5039', 14, 1);
      [[2, '#e74c3c'], [4, '#3498db'], [5, '#f1c40f'], [7, '#9b59b6'], [9, '#2ecc71'], [11, '#e67e22'], [12, '#ecf0f1']].forEach(([x, c], i) => { p(x, 2 + (i % 2), c, 1, 3 - (i % 2)); p(x + (i % 3 === 0 ? 1 : 0), 6 + (i % 2), c, 1, 4 - (i % 2)); p(x, 11, c, 1, 3); });
      break;
    case T.CRYSTAL:
      stars();
      p(6, 2, '#a9e4ff', 4, 12); p(5, 5, '#a9e4ff', 6, 7); p(7, 1, '#e8f8ff', 2, 2); p(6, 4, '#ffffff', 1, 6); p(9, 6, '#6ab8e6', 1, 6); p(4, 13, '#2b2560', 8, 1);
      p(2, 9, '#c79bff', 2, 4); p(12, 10, '#c79bff', 2, 3);
      break;
    case T.STARWALL:
      p(0, 0, '#1a1540', 16, 16);
      for (let r = 0; r < 4; r++) { const off = r % 2 ? 4 : 0; p(0, r * 4, '#0d0a26', 16, 1); for (let x = off; x < 16; x += 8) p(x, r * 4, '#0d0a26', 1, 4); p(off + 1, r * 4 + 1, '#2c2566', 5, 1); }
      p(5, 6, '#fff6b0'); p(12, 10, '#c9b8ff');
      break;
    case T.STARCARPET:
      p(0, 0, '#2a2470', 16, 16); p(0, 0, '#c9a227', 16, 1); p(0, 15, '#c9a227', 16, 1); p(7, 0, '#3a33a0', 2, 16); p(4, 6, '#fff6b0'); p(11, 11, '#fff6b0');
      break;
    case T.PORTAL:
      // a swirling rune circle set into the floor
      p(0, 0, '#1b1640', 16, 16);
      for (let a = 0; a < 24; a++) { const r = 6.4, x = 7.5 + Math.cos((a / 24) * Math.PI * 2) * r, y = 7.5 + Math.sin((a / 24) * Math.PI * 2) * r; p(Math.round(x), Math.round(y), a % 3 ? '#9b7bff' : '#e9e2ff'); }
      for (let a = 0; a < 14; a++) { const r = 3.6, x = 7.5 + Math.cos((a / 14) * Math.PI * 2 + 0.4) * r, y = 7.5 + Math.sin((a / 14) * Math.PI * 2 + 0.4) * r; p(Math.round(x), Math.round(y), '#5ad1ff'); }
      p(7, 7, '#ffffff', 2, 2);
      break;
    // ---------------- Act III: Cipher City
    case T.ASPHALT: asphalt(); break;
    case T.ASPHALT2:
      asphalt(); p(7, 1, '#e8d35a', 2, 5); p(7, 10, '#e8d35a', 2, 5);
      break;
    case T.PLAZA:
      p(0, 0, '#8f96a8', 16, 16);
      for (const [x, y] of [[0, 0], [8, 0], [4, 8], [12, 8]]) { p(x, y, '#a3aabb', 7, 7); p(x, y + 7, '#767c8c', 8, 1); p(x + 7, y, '#767c8c', 1, 8); }
      p(4, 8, '#a3aabb', 7, 7); p(rng() * 14 | 0, rng() * 14 | 0, '#b9c0d0');
      break;
    case T.NEONSIGN:
      asphalt();
      p(7, 8, '#4a4f5e', 2, 8); p(2, 1, '#1a1030', 12, 8);
      p(2, 1, '#ff3df2', 12, 1); p(2, 8, '#ff3df2', 12, 1); p(2, 1, '#ff3df2', 1, 8); p(13, 1, '#ff3df2', 1, 8);
      p(4, 3, '#3df2ff', 2, 4); p(7, 3, '#3df2ff', 2, 1); p(7, 6, '#3df2ff', 2, 1); p(10, 3, '#fff36b', 2, 4);
      break;
    case T.CAR:
      asphalt();
      p(1, 6, '#2d6cdf', 14, 6); p(3, 3, '#2d6cdf', 10, 4); p(4, 4, '#9fd8ff', 3, 2); p(9, 4, '#9fd8ff', 3, 2);
      p(1, 7, '#ffe27a', 1, 2); p(14, 7, '#ff4d4d', 1, 2); p(1, 11, '#1c4aa8', 14, 1);
      p(3, 12, '#111', 3, 3); p(10, 12, '#111', 3, 3); p(4, 13, '#777', 1, 1); p(11, 13, '#777', 1, 1);
      break;
    case T.VENDING:
      asphalt();
      p(3, 1, '#d63c6b', 10, 14); p(4, 2, '#1b1b2a', 6, 9); p(11, 3, '#3df2ff', 1, 6);
      for (const [y, c] of [[3, '#ffe27a'], [5, '#3df2ff'], [7, '#7cff6b'], [9, '#ff9f43']]) p(5, y, c, 4, 1);
      p(4, 12, '#1b1b2a', 6, 2); p(3, 15, '#2a2d38', 10, 1);
      break;
    case T.CITYWALL:
      p(0, 0, '#2b2f40', 16, 16);
      for (let r = 0; r < 4; r++) { const off = r % 2 ? 4 : 0; p(0, r * 4, '#1d2030', 16, 1); for (let x = off; x < 16; x += 8) p(x, r * 4, '#1d2030', 1, 4); }
      p(2, 5, rng() < 0.5 ? '#ffe27a' : '#3df2ff', 3, 2); p(10, 9, rng() < 0.5 ? '#ff3df2' : '#ffe27a', 3, 2);
      break;
    case T.CIRCUIT: circuit(); break;
    case T.CABLES:
      circuit();
      p(0, 5, '#1b1b2a', 16, 2); p(0, 5, '#3df2ff', 16, 1); p(0, 10, '#1b1b2a', 16, 2); p(0, 10, '#ff9f43', 16, 1);
      break;
    case T.SERVERRACK:
      circuit();
      p(2, 0, '#1a1d28', 12, 16); p(3, 1, '#2c3140', 10, 14);
      for (let y = 2; y < 14; y += 3) { p(4, y, '#121520', 8, 2); p(5, y, rng() < 0.6 ? '#7cff6b' : '#ff4d4d', 1, 1); p(7, y, '#3df2ff', 1, 1); p(9, y + 1, '#3a4152', 2, 1); }
      break;
    case T.COOLANT:
    case T.COOLANT2:
      p(0, 0, '#0d6b7a', 16, 16);
      for (const [x, y, w] of id === T.COOLANT ? [[2, 3, 5], [9, 8, 4], [4, 12, 4]] : [[5, 2, 4], [1, 9, 4], [10, 12, 4]]) p(x, y, '#3df2ff', w, 1);
      p(id === T.COOLANT ? 12 : 3, 5, '#b8fbff');
      break;
    case T.ROOFTOP: rooftop(); break;
    case T.VENT:
      rooftop();
      p(2, 4, '#9aa3ad', 12, 10); p(3, 5, '#c4ccd4', 10, 8);
      for (let y = 6; y < 12; y += 2) p(4, y, '#6f7882', 8, 1);
      p(2, 13, '#5b636d', 12, 1);
      break;
    case T.ANTENNA:
      rooftop();
      p(7, 2, '#b0b8c2', 2, 13); p(4, 5, '#b0b8c2', 8, 1); p(5, 9, '#b0b8c2', 6, 1); p(7, 1, '#ff4d4d', 2, 1); p(6, 14, '#5b636d', 4, 1);
      break;
    case T.SKYLIGHT:
      rooftop();
      p(1, 2, '#3a4152', 14, 12); p(2, 3, '#5ab8e6', 12, 10); p(2, 3, '#a9e4ff', 5, 1); p(2, 8, '#3a4152', 12, 1); p(8, 3, '#3a4152', 1, 10);
      break;
    case T.GRIDFLOOR: grid(); break;
    case T.DATAPOOL:
    case T.DATAPOOL2:
      p(0, 0, '#06142b', 16, 16);
      for (let i = 0; i < 9; i++) p((i * 5 + (id === T.DATAPOOL ? 1 : 3)) % 16, (i * 7 + (id === T.DATAPOOL ? 2 : 6)) % 16, i % 2 ? '#3df27a' : '#3df2ff', 1, 2);
      break;
    case T.CORE:
      grid();
      p(5, 1, '#1a1d28', 6, 14); p(4, 13, '#1a1d28', 8, 2); p(6, 2, '#3df2ff', 4, 10); p(7, 3, '#e8feff', 2, 8);
      p(5, 1, '#ff3df2', 6, 1);
      break;
    case T.DATACARPET:
      p(0, 0, '#121a3a', 16, 16); p(0, 0, '#3df2ff', 16, 1); p(0, 15, '#3df2ff', 16, 1); p(7, 0, '#ff3df2', 2, 16);
      p(3, 5, '#3df2ff'); p(12, 10, '#3df2ff');
      break;
    case T.HOLOTREE:
      rooftop();
      p(4, 12, '#5b636d', 8, 3); p(7, 8, '#4a4f5e', 2, 5);
      p(3, 1, '#3df2ff', 10, 8); p(4, 2, '#1aa7b8', 8, 6); p(5, 3, '#8ffcff', 2, 2); p(9, 5, '#8ffcff', 2, 1);
      break;
    case T.GRIDWALL:
      p(0, 0, '#0b1024', 16, 16);
      for (let r = 0; r < 4; r++) { const off = r % 2 ? 4 : 0; p(0, r * 4, '#050814', 16, 1); for (let x = off; x < 16; x += 8) p(x, r * 4, '#050814', 1, 4); p(off + 1, r * 4 + 1, '#1a2550', 5, 1); }
      p(5, 6, '#3df2ff'); p(12, 10, '#ff3df2');
      break;
    case T.PILLAR:
      floor();
      p(4, 1, '#bdc3c7', 8, 14); p(3, 1, '#ecf0f1', 10, 2); p(3, 13, '#95a5a6', 10, 2); p(5, 3, '#ecf0f1', 2, 10);
      break;
  }
  return c;
}

/** One row of all tiles, 16px each. */
/**
 * Tileset with every tile "extruded": a 1px border repeating its own edge pixels (margin 1, spacing 2).
 * When the camera sits between pixels the GPU samples a hair past each tile's edge; without the border it
 * picks up the neighbouring tile and a bright seam flashes across the screen.
 */
export const TILE_MARGIN = 1, TILE_SPACING = 2;
export function drawTileset() {
  const step = 16 + TILE_SPACING;
  const [c, ctx] = makeCanvas(step * TILE_COUNT, 18);
  for (let i = 0; i < TILE_COUNT; i++) {
    const t = drawTile(i), x = 1 + i * step;
    ctx.drawImage(t, 0, 0, 16, 1, x, 0, 16, 1); // top edge
    ctx.drawImage(t, 0, 15, 16, 1, x, 17, 16, 1); // bottom edge
    ctx.drawImage(t, 0, 0, 1, 16, x - 1, 1, 1, 16); // left edge
    ctx.drawImage(t, 15, 0, 1, 16, x + 16, 1, 1, 16); // right edge
    ctx.drawImage(t, 0, 0, 1, 1, x - 1, 0, 1, 1); ctx.drawImage(t, 15, 0, 1, 1, x + 16, 0, 1, 1);
    ctx.drawImage(t, 0, 15, 1, 1, x - 1, 17, 1, 1); ctx.drawImage(t, 15, 15, 1, 1, x + 16, 17, 1, 1);
    ctx.drawImage(t, x, 1);
  }
  return c;
}

/** NPC looks reuse the character renderer. */
export const NPC_LOOKS = {
  healer: { skin: '#ffdbb5', hairStyle: 'long', hair: '#e6be62', shirt: '#f5f6fa', pants: '#eb3b5a', accessory: 'none' },
  shop: { skin: '#c68642', hairStyle: 'cap', hair: '#2b1d14', shirt: '#fa8231', pants: '#795548', accessory: 'none' },
  librarian: { skin: '#e0ac69', hairStyle: 'buzz', hair: '#d9d9d9', shirt: '#8854d0', pants: '#2c3e50', accessory: 'glasses' },
  sage: { skin: '#8d5524', hairStyle: 'ponytail', hair: '#d9d9d9', shirt: '#0fb9b1', pants: '#218c74', accessory: 'scarf' },
  warden: { skin: '#c8a27a', hairStyle: 'buzz', hair: '#3d3d3d', shirt: '#4b4466', pants: '#2d2a3a', accessory: 'none' },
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
  { blade: '#ff8fa3', edge: '#2ec4b6', hilt: '#0b4f4a' }, // coral cutlass
  { blade: '#dff3ff', edge: '#6fb7e8', hilt: '#2c4a6b' }, // frostbite
  { blade: '#ffb21a', edge: '#e2491b', hilt: '#2a0a0a' }, // magma edge
  { blade: '#e9e2ff', edge: '#9b7bff', hilt: '#1a1540' }, // starfall
  { blade: '#ff7af5', edge: '#ff3df2', hilt: '#1a1030' }, // neon edge
  { blade: '#f4f7fb', edge: '#9aa3ad', hilt: '#2a2d38' }, // chrome saber
  { blade: '#aefcff', edge: '#3df2ff', hilt: '#0b2a40' }, // plasma blade
  { blade: '#d9ffe6', edge: '#3df27a', hilt: '#06142b' }, // quantum edge
];

/** Weapon styles you can pick in the wardrobe. Their colours come from your weapon upgrade tier. */
export const WEAPON_KINDS = ['sword', 'katana', 'scythe', 'pistols', 'lance', 'bow'];
export const WEAPON_NAMES = { sword: 'Blade', katana: 'Katana', scythe: 'Reaper scythe', pistols: 'Twin pistols', lance: 'Lance', bow: 'Longbow' };
export const weaponColors = (tier) => WEAPON_COLORS[Math.max(0, Math.min(WEAPON_COLORS.length - 1, tier | 0))];

/** An arm from the shoulder through the elbow to the hand, as two chunky segments. */
function limb(U, sh, el, hd, col, colSh, handCol) {
  U.line(sh[0], sh[1], el[0], el[1], col, 3.6);
  U.line(el[0], el[1], hd[0], hd[1], col, 3.2);
  if (colSh) U.line(el[0], el[1] + 1.2, hd[0] - 0.6, hd[1] + 1.2, colSh, 1);
  U.ell(hd[0], hd[1], 1.9, 1.8, handCol);
}
// Per-weapon arm poses (elbow and hand), so each weapon is held the way it would be. Missing = the sword pose.
const FAR_ARM = {
  pistols: { guard: { elbow: [20.4, 21.8], hand: [26.6, 21.6] }, thrust: { elbow: [22, 20], hand: [29.6, 18.6] }, raise: { elbow: [20, 23.6], hand: [25.6, 23] } },
  bow: { guard: { elbow: [21, 21.8], hand: [27.6, 21.8] }, thrust: { elbow: [21.6, 23], hand: [28.4, 23.4] } },
  lance: { guard: { elbow: [19.4, 24.8], hand: [25.2, 26.8] }, thrust: { elbow: [19.6, 23.4], hand: [24.6, 24.6] } },
  scythe: { guard: { elbow: [13.4, 26.4], hand: [13, 30.4] } },
  // iai stance: left hand on the scabbard at the hip, right hand on the hilt, ready to draw; after the cut, a low follow-through
  katana: { guard: { elbow: [15.6, 28.6], hand: [19.6, 31.2] }, thrust: { elbow: [19.4, 26.6], hand: [25.8, 29] } },
};
const NEAR_ARM = {
  pistols: { guard: { elbow: [20.6, 26], hand: [26.4, 27.6] } },
  bow: { guard: { elbow: [12.6, 22.2], hand: [19.4, 21.8] }, thrust: { elbow: [10.4, 23.4], hand: [14, 21.4] } },
  lance: { guard: { elbow: [18.2, 27.4], hand: [19.4, 30.2] } },
  scythe: { guard: { elbow: [18.6, 28.4], hand: [20.2, 25.4] } },
  katana: { guard: { elbow: [21.6, 26], hand: [24.6, 28.4] }, thrust: { elbow: [22.4, 25.4], hand: [28.4, 27.6] } },
};

/** Draws a weapon held at the hand position for a pose: guard (hands ~24,29), thrust (hand 29,24), raise (hand 27.6,12.4). */
export function drawWeapon(U, kind, pose, W) {
  const B = W.blade, E = W.edge, H = W.hilt, dark = '#2d3436', gun = shade(W.edge, -0.35);
  if (kind === 'sword') {
    if (pose === 'thrust') { U.px(30, 20.5, H, 2, 7); U.px(27.4, 23, H, 2, 2); for (let i = 0; i < 9; i++) U.px(32 + i, 23, B, 1, 2); U.px(41, 23.4, E); U.px(33, 23, E, 6, 1); }
    else if (pose === 'raise') { U.px(24.6, 9.4, H, 6, 1.6); U.px(26.8, 10.6, H, 2, 3); for (let i = 0; i < 13; i++) U.px(27, -4 + i, B, 2, 1); U.px(27, -5, E, 2, 1); U.px(27, -3, E, 1, 10); }
    else { U.line(21.4, 31.6, 25.6, 26.8, H, 2); U.line(24.2, 25.4, 28, 29, H, 1.4); U.line(26.6, 26, 35, 16.6, B, 2); U.line(27.2, 25.2, 34.6, 16.8, E, 1); }
  } else if (kind === 'katana') {
    // long wrapped grip (two hands), round tsuba, slim blade with a slight curve
    const kat = (gx0, gy0, gx1, gy1, tipx, tipy, bend) => {
      U.line(gx0, gy0, gx1, gy1, H, 1.7);
      for (let t = 0.2; t < 1; t += 0.3) U.px(gx0 + (gx1 - gx0) * t, gy0 + (gy1 - gy0) * t, shade(H, 0.35), 0.8, 0.8); // wrap
      const dx = gx1 - gx0, dy = gy1 - gy0, l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l;
      U.ell(gx1 + ux * 0.6, gy1 + uy * 0.6, 1.5, 1.5, E); // tsuba
      const bx = gx1 + ux * 1.4, by = gy1 + uy * 1.4, mx = (bx + tipx) / 2 - uy * bend, my = (by + tipy) / 2 + ux * bend;
      U.poly([[bx - uy * 0.7, by + ux * 0.7], [mx - uy * 0.8, my + ux * 0.8], [tipx, tipy], [mx + uy * 0.5, my - ux * 0.5], [bx + uy * 0.7, by - ux * 0.7]], B);
      U.line(bx + uy * 0.5, by - ux * 0.5, mx + uy * 0.4, my - ux * 0.4, E, 0.6); U.line(mx + uy * 0.4, my - ux * 0.4, tipx, tipy, E, 0.6);
    };
    // the scabbard (saya) rides at the left hip, pointing back and down; the hilt sticks out forward
    const saya = '#1e1e2a', sayaHi = '#3a3a52';
    const sheath = () => { U.line(19.4, 31.4, 3, 38.6, saya, 2.2); U.line(19, 30.8, 4, 37.4, sayaHi, 0.6); U.px(2.2, 37.8, E, 1.6, 1.6); U.px(18.6, 30.4, E, 1.6, 2.2); U.line(17, 32.6, 15.6, 36, '#c0392b', 0.7); };
    if (pose === 'thrust') { sheath(); kat(23.4, 30.2, 28.2, 28.2, 41, 36.4, -1.2); } // drawn and cut: blade low and forward
    else if (pose === 'raise') { sheath(); kat(27.6, 15.4, 27.8, 11.4, 29.4, -4.6, 0.8); }
    else {
      // sheathed, ready to draw: wrapped hilt (black with white diamonds, like a real tsuka) angled forward-up
      sheath();
      U.ell(21, 30, 1.6, 1.7, E); // tsuba
      U.line(21.8, 29.6, 29.2, 26, '#1a1a2e', 2);
      for (let t = 0.15; t < 0.95; t += 0.22) U.px(21.8 + 7.4 * t - 0.4, 29.6 - 3.6 * t - 0.4, '#ecf0f1', 0.9, 0.9);
      U.px(29, 25.4, E, 1.4, 1.4); // pommel
    }
  } else if (kind === 'scythe') {
    // tall staff with a curved blade on top, hooked toward the monster
    const blade = (x, y) => {
      const k = 0.72, q = (dx, dy) => [x + dx * k, y + dy * k];
      U.poly([q(-1, 1), q(5, -3), q(11, -2.6), q(16, 1), q(18, 8), q(13, 3), q(7, 0.6), q(2, 2.6)], B);
      U.line(...q(4, -1.6), ...q(12, -1.4), shade(B, 0.35)); U.line(...q(13, 2.6), ...q(17, 7), E); U.line(...q(3, 2.2), ...q(12, 1.8), E);
    };
    if (pose === 'thrust') { U.line(21, 34, 29, 12, H, 1.6); U.px(28, 11, E, 2, 2); blade(29, 12); }
    else if (pose === 'raise') { U.line(26.6, 30, 28.4, -1, H, 1.6); U.px(27.4, -2, E, 2, 2); blade(28.4, -1); }
    else {
      // resting on the shoulder: shaft from the hand up over the shoulder, blade hanging behind the back
      U.line(26, 31, 5.4, 10.6, H, 1.6); U.px(25.4, 30.4, E, 2, 1.4); U.px(4.6, 9.8, E, 2, 2);
      U.poly([[6, 10.4], [2.6, 12.6], [1, 18], [1.6, 24.6], [3.6, 29], [3.4, 22.4], [4.2, 16.6], [7.4, 12.6]], B);
      U.line(2.4, 14, 1.8, 22, shade(B, 0.35)); U.line(4, 16.6, 3.6, 24, E);
    }
  } else if (kind === 'lance') {
    const tip = (x, y, dx, dy) => { U.poly([[x, y], [x + dx * 5 - dy * 1.6, y + dy * 5 + dx * 1.6], [x + dx * 9, y + dy * 9], [x + dx * 5 + dy * 1.6, y + dy * 5 - dx * 1.6]], B); U.line(x + dx, y + dy, x + dx * 8, y + dy * 8, E); };
    if (pose === 'thrust') { U.line(12, 24.8, 33.4, 24.4, H, 1.6); U.px(32.6, 23, E, 1.4, 3); tip(33.4, 24.4, 1, 0); }
    else if (pose === 'raise') { U.line(27.6, 32, 27.8, 2, H, 1.6); U.px(26.2, 2, E, 3, 1.2); tip(27.8, 2, 0, -1); }
    else { U.line(9, 35.2, 33.6, 22.9, H, 1.6); U.px(32.8, 21.8, E, 1.6, 2.4); tip(33.6, 22.9, 0.894, -0.447); }
  } else if (kind === 'pistols') {
    // the near hand's gun (the far hand's gun is drawn with that arm)
    if (pose === 'thrust') drawPistol(U, 29.6, 24.6, W, 1.05);
    else if (pose === 'raise') drawPistol(U, 27.6, 11, W, 1, true);
    else drawPistol(U, 27, 27.4, W, 1);
  } else if (kind === 'bow') {
    // a tall recurve bow with a string; an arrow nocked while guarding
    const bow = (x, y0, y1, nock) => {
      const m = (y0 + y1) / 2;
      U.line(x - 1, y0, x + 2.4, m - 4, H, 1.4); U.line(x + 2.4, m - 4, x + 2.6, m + 4, H, 1.6); U.line(x + 2.4, m + 4, x - 1, y1, H, 1.4);
      U.px(x - 1.6, y0 - 1, E, 1.6, 1.4); U.px(x - 1.6, y1, E, 1.6, 1.4); U.px(x + 1.8, m - 1, B, 1.6, 2);
      U.line(x - 1, y0, nock ?? x - 1, m, '#ecf0f1', 0.6); U.line(nock ?? x - 1, m, x - 1, y1, '#ecf0f1', 0.6);
    };
    if (pose === 'thrust') bow(28.8, 13.4, 33.4); // just loosed: string snapped straight
    else if (pose === 'raise') bow(28.4, -4, 16);
    else { // full draw: string pulled to the cheek, arrow nocked
      bow(28.2, 11.8, 31.8, 19.4);
      U.line(19.4, 21.8, 35.6, 21.8, shade(H, 0.25), 1); U.poly([[35.6, 20.4], [38.8, 21.8], [35.6, 23.2]], B); U.px(19, 20.8, E, 1.6, 2);
    }
  }
}

/** One compact pistol gripped at (x, y), barrel pointing at the monster (or up). */
export function drawPistol(U, x, y, W, s = 1, up = false) {
  const gun = shade(W.edge, -0.35), dark = '#2d3436';
  if (up) { U.px(x - 1.2, y - 8 * s, gun, 2.6, 8 * s); U.px(x - 1.2, y, dark, 2.6, 3); U.px(x - 0.6, y - 6 * s, W.blade, 1.4, 2.6); U.px(x - 1.2, y - 9 * s, W.edge, 2.6, 1); return; }
  U.px(x - 1, y - 2, gun, 9 * s, 3.2); U.px(x - 1, y - 2.4, shade(gun, 0.25), 9 * s, 0.8); U.px(x - 0.6, y + 1, dark, 2.6, 3.4);
  U.px(x + 2.6, y - 1.4, W.blade, 3, 1.4); U.px(x + 9 * s - 1, y - 1.6, W.edge, 1.2, 2.4);
}

/** A small picture of a weapon style for the wardrobe buttons. */
export function drawWeaponIcon(kind, tier = 2) {
  const [t, tctx] = makeCanvas(56, 56);
  const P = pen(tctx, 4, 8), Wc = weaponColors(tier);
  if (kind === 'pistols') { // one big pistol reads better than two small ones
    const gun = shade(Wc.edge, -0.35);
    P.px(8, 20, gun, 22, 7); P.px(8, 19, shade(gun, 0.25), 22, 2); P.px(10, 27, '#2d3436', 6, 10); P.px(16, 27, '#2d3436', 2, 4); P.px(14, 22, Wc.blade, 8, 3); P.px(30, 21, Wc.edge, 3, 5);
  } else drawWeapon(P, kind, 'guard', Wc);
  outline(t);
  const d = tctx.getImageData(0, 0, 56, 56).data;
  let x0 = 56, y0 = 56, x1 = 0, y1 = 0;
  for (let y = 0; y < 56; y++) for (let x = 0; x < 56; x++) if (d[(y * 56 + x) * 4 + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const [c, ctx] = makeCanvas(32, 32);
  const w = x1 - x0 + 1, h = y1 - y0 + 1, k = Math.min(30 / w, 30 / h);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(t, x0, y0, w, h, Math.round(16 - (w * k) / 2), Math.round(16 - (h * k) / 2), Math.round(w * k), Math.round(h * k));
  return c;
}

/** Small vector-ish pen for pixel art: filled polygons, ellipses and thick lines, all snapped to whole pixels. */
export function pen(ctx, dx = 0, dy = 0) {
  const px = (x, y, col, w = 1, h = 1) => { ctx.fillStyle = col; ctx.fillRect(Math.round(x + dx), Math.round(y + dy), w, h); };
  const poly = (pts, col) => {
    ctx.fillStyle = col;
    const ys = pts.map((q) => q[1]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
      const cy = y + 0.5, xs = [];
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
        if ((ay <= cy && by > cy) || (by <= cy && ay > cy)) xs.push(ax + ((cy - ay) * (bx - ax)) / (by - ay));
      }
      xs.sort((m, n) => m - n);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const x0 = Math.round(xs[k]), x1 = Math.round(xs[k + 1]);
        if (x1 > x0) ctx.fillRect(x0 + Math.round(dx), y + Math.round(dy), x1 - x0, 1);
      }
    }
  };
  const ell = (cx, cy, rx, ry, col, clip = null) => {
    ctx.fillStyle = col;
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const ux = (x + 0.5 - cx) / rx, uy = (y + 0.5 - cy) / ry;
        if (ux * ux + uy * uy <= 1 && (!clip || clip(x, y))) ctx.fillRect(x + Math.round(dx), y + Math.round(dy), 1, 1);
      }
  };
  const line = (x0, y0, x1, y1, col, t = 1) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2 || 1;
    for (let i = 0; i <= n; i++) px(x0 + ((x1 - x0) * i) / n - (t - 1) / 2, y0 + ((y1 - y0) * i) / n - (t - 1) / 2, col, t, t);
  };
  return { px, poly, ell, line };
}

export function drawHeroFrame(look, pose, weaponTier = 0) {
  const [c, ctx] = makeCanvas(HERO_W, HERO_H);
  const TOP = 5; // headroom for spikes, hats and a raised sword
  const skin = look.skin, skinSh = shade(skin, -0.16), skinDk = shade(skin, -0.3), skinHi = shade(skin, 0.14);
  const hair = look.hair, hairSh = shade(hair, -0.3), hairHi = shade(hair, 0.32);
  const shirt = look.shirt, shirtSh = shade(shirt, -0.24), shirtDk = shade(shirt, -0.4), shirtHi = shade(shirt, 0.2);
  const pants = look.pants, pantsSh = shade(pants, -0.28), pantsHi = shade(pants, 0.16);
  const shoe = look.shoeColor || '#3b2a20', shoeHi = shade(shoe, 0.28), shoeSh = shade(shoe, -0.3), eye = '#1a1a2e', iris = '#3d5a98', white = '#ffffff', mouth = '#7a3b2e';
  const shoeKind = look.shoes || 'shoes';
  const blush = mix(skin, '#ff6f6f', 0.4);
  const capCol = shade(shirt, -0.08), capSh = shade(shirt, -0.32);
  const W = WEAPON_COLORS[Math.min(weaponTier, WEAPON_COLORS.length - 1)];
  const worn = wornItems(look);
  const c1 = look.accColor || '#e74c3c', c2 = shade(c1, -0.28), c3 = shade(c1, 0.3);
  const gold = '#f1c40f', goldSh = '#c79a00';
  const top_ = look.top || 'tee', bottom = look.bottom || 'pants';
  const outer = look.outer || '#2d3436', outerSh = shade(outer, -0.28), outerDk = shade(outer, -0.42), outerHi = shade(outer, 0.18);
  const coat = top_ === 'jacket' || top_ === 'suit' || top_ === 'vest';
  const sleeved = top_ === 'jacket' || top_ === 'suit';
  const slv = sleeved ? outer : shirt, slvSh = sleeved ? outerSh : shirtSh, slvDk = sleeved ? outerDk : shirtDk;
  const bare = bottom === 'skirt' || bottom === 'dress';
  const skirtCol = bottom === 'dress' ? shirt : pants, skirtSh = shade(skirtCol, -0.28);
  const belt = look.belt !== false && bottom !== 'dress';

  const breathe = pose === 1 ? 1 : 0;
  const ox = pose === 2 ? 2 : pose === 3 ? -2 : 0; // attack leans in, hurt recoils
  const oy = breathe + (pose === 4 ? -1 : 0);
  const B = pen(ctx, 0, TOP); // legs stay planted
  const U = pen(ctx, ox, TOP + oy); // upper body moves

  // ------------------------------------------------ back items behind everything
  if (worn.back === 'cape') {
    const k1 = look.accColor || '#8e44ad', k2 = shade(k1, -0.3);
    U.poly([[10, 21], [14, 21], [11, 38], [3, 40], [5, 30]], k1); U.poly([[10, 21], [11, 21], [6, 39], [3, 40], [5, 30]], k2);
  } else if (worn.back === 'backpack') {
    U.poly([[4, 22], [11, 21], [11.5, 32], [5, 32.5], [3.5, 27]], c1); U.poly([[4, 22], [11, 21], [11, 25], [4, 26]], c2); U.px(6, 27, gold, 2, 1);
  }
  // ------------------------------------------------ long hair / ponytail fall behind the shoulders
  const [hl] = makeCanvas(HERO_W, HERO_H);
  const Hp = pen(hl.getContext('2d'), ox, TOP + oy);
  const hs = look.hairStyle;

  // ------------------------------------------------ far (left) arm: reaches forward to the hilt for a two-handed grip
  const grip = pose === 2 ? null : pose === 4 ? null : true;
  const W0 = WEAPON_COLORS[Math.min(weaponTier, WEAPON_COLORS.length - 1)];
  const pname = pose === 2 ? 'thrust' : pose === 4 ? 'raise' : 'guard';
  const farCfg = FAR_ARM[look.weapon]?.[pname];
  if (farCfg) {
    limb(U, [14.6, 22.4], farCfg.elbow, farCfg.hand, slvDk, null, skinDk);
    if (look.weapon === 'pistols') drawPistol(U, farCfg.hand[0] + 0.6, farCfg.hand[1] - 0.2, W0, 0.9, pname === 'raise' && false);
  } else if (grip) { U.poly([[13, 21.6], [16.4, 21.6], [22.6, 27], [21.4, 29.4], [14.6, 26]], slvDk); U.ell(23, 28.6, 1.8, 1.7, skinDk); }
  else if (pose === 2) { U.poly([[12, 22], [15.4, 22], [12.6, 28.6], [9.4, 28]], slvDk); U.ell(10.4, 29.4, 1.8, 1.7, skinDk); } // swung back for balance
  else { U.poly([[12, 22], [15.4, 22], [14.4, 29], [11.2, 29]], slvDk); U.ell(12.6, 30.4, 1.8, 1.7, skinDk); }

  // ------------------------------------------------ legs: side-on ready stance, right (near) foot forward, knees bent
  const legBack = [[13, 32], [17, 32], [15.6, 37.8], [13.4, 44], [9.8, 44], [12, 37.4]];
  const legFront = [[15.4, 32], [21, 32], [22.6, 37.2], [22.6, 44], [18.8, 44], [18.6, 38.4], [16, 36]];
  if (bare) {
    B.poly([[14, 36], [16, 36], [13.6, 44], [11.2, 44]], skinSh); B.poly([[18.2, 36], [21.6, 36], [22, 44], [19.4, 44]], skin);
  } else {
    B.poly(legBack, pantsSh); B.poly(legFront, pants); B.line(20.8, 33.6, 21.8, 37.6, pantsHi);
    if (bottom === 'shorts') { B.poly([[12.6, 37.6], [15.8, 37.6], [13.4, 44], [10.6, 44]], skinSh); B.poly([[18.4, 38], [22.6, 37.6], [22.6, 44], [18.8, 44]], skin); B.px(12.4, 37, pantsSh, 4, 1); B.px(18.2, 37, shade(pants, -0.15), 5, 1); }
  }
  // feet: back foot at x0 (toe ~6px ahead), front foot at x1 (toe ~8px ahead)
  const footShape = (x, toe, back) => {
    const c = back ? shoeSh : shoe;
    if (shoeKind === 'heels') {
      B.poly([[x + 0.4, 43.4], [x + 3.6, 43.6], [x + toe, 46], [x + toe, 46.6], [x + 3, 46.6], [x + 1.4, 45]], c); // arched foot, pointed toe
      B.px(x, 44.4, shade(c, -0.25), 1, 2.2); // heel
      B.px(x + 1.6, 43.6, shoeHi, 2, 1);
      return;
    }
    if (shoeKind === 'boots') { B.poly([[x - 0.2, 38.6], [x + 4.4, 38.6], [x + 4.6, 44], [x - 0.2, 44]], c); B.px(x - 0.2, 38.6, shade(c, 0.22), 4.8, 1.2); }
    B.poly([[x - 0.4, 43.8], [x + toe - 2, 43.4], [x + toe + 0.4, 45], [x + toe + 0.4, 46.6], [x - 0.4, 46.6]], c);
    if (shoeKind === 'sneakers') { B.px(x - 0.4, 45.8, '#f5f6fa', toe + 0.8, 1); B.px(x + 2, 44, '#f5f6fa', 1, 1); B.px(x + 3.6, 43.8, '#f5f6fa', 1, 1); }
    else B.px(x + 1, 43.8, shoeHi, 3, 1);
  };
  footShape(8, 6, true);
  footShape(18.4, 8, false);

  // ------------------------------------------------ torso, side-on: chest to the right, back to the left
  U.poly([[11.6, 22.6], [14, 20.6], [20, 20.6], [22.4, 22.6], [23, 27.4], [21.8, 33], [12.6, 33], [11.2, 27.6]], shirt);
  U.poly([[11.6, 22.6], [14, 20.6], [15, 20.6], [14.6, 33], [12.6, 33], [11.2, 27.6]], shirtSh); // back in shadow
  U.line(21.4, 23, 21.8, 30.6, shirtHi);
  U.poly([[18.6, 20.6], [21.4, 20.6], [20.6, 23.4]], skinSh); // collar opens at the front
  U.px(17.6, 20.6, shirtHi, 1, 1);
  if (coat) {
    U.poly([[11.6, 22.6], [14, 20.6], [18.4, 20.6], [19.4, 25], [19, top_ === 'suit' ? 35 : 33.6], [12.2, top_ === 'suit' ? 35 : 33.6], [11.2, 27.6]], outer);
    U.poly([[11.6, 22.6], [14, 20.6], [15, 20.6], [14.6, 33.6], [12.2, 33.6], [11.2, 27.6]], outerSh);
    U.line(18.4, 20.8, 19.4, 25, outerDk); U.line(16, 23, 16.4, 31, outerHi);
    if (top_ === 'suit') { U.px(19, 28, '#d4ac0d'); U.px(19, 31, '#d4ac0d'); U.line(18.6, 21, 17.4, 24, outerDk); }
  } else if (top_ === 'hoodie') {
    U.poly([[11, 19.6], [16, 19], [15.4, 23.6], [11.6, 24.2]], shirtSh); U.line(12, 21.6, 15, 21.2, shirtDk);
    U.line(20.4, 22, 20.6, 26.4, '#ecf0f1'); U.line(15.6, 28.8, 21.6, 28.8, shirtSh);
  }
  if (bare) {
    U.poly([[11.6, 31.6], [21.8, 31.6], [24.8, 39.6], [9.4, 39.6]], skirtCol); U.poly([[11.6, 31.6], [14.4, 31.6], [13.4, 39.6], [9.4, 39.6]], skirtSh);
    U.line(17.2, 33, 17.6, 39, skirtSh); U.line(21, 33, 22.6, 39, skirtSh); U.px(9.6, 39, skirtSh, 15, 1);
    if (belt) { U.px(12, 31.6, shade(skirtCol, -0.45), 10, 1.6); U.px(20.2, 31.6, '#d4ac0d', 2, 1.6); }
  } else if (belt) { U.px(12.2, 32, pantsSh, 10, 2); U.px(20.2, 32, '#d4ac0d', 2, 2); } // belt, buckle at the front
  else U.px(12.2, 32.4, pants, 10, 1.6);

  // ------------------------------------------------ head: round skull, soft jaw toward the monster
  U.px(14.5, 18, skinDk, 5, 3); // neck
  U.ell(15.5, 10, 8.6, 8.4, skin);
  U.poly([[13, 12], [23.6, 9.5], [25, 11.5], [24.6, 14.2], [22.6, 17.6], [19, 19.4], [15, 19], [12, 16]], skin);
  U.poly([[15, 18.6], [19, 19.4], [22.6, 17.6], [21.5, 19.6], [17, 20.4]], skinSh); // under the jaw
  U.px(25, 11, skin, 1, 2); U.px(24, 13, skinSh, 1, 1); // nose
  U.px(21, 5, skinHi, 2, 2);
  if (pose === 3) {
    U.px(20, 10, eye); U.px(21, 11, eye); U.px(20, 12, eye); // > squeezed shut
    U.px(21, 16, mouth, 3, 1); U.px(21, 17, mouth);
  } else {
    U.px(20, 9, eye, 2, 4); U.px(20, 11, iris, 2, 2); U.px(21, 10, white); U.px(22, 9, eye); // big eye with a shine
    if (look.lashes) { U.px(22, 8, eye); U.px(23, 7.6, eye); U.px(19.4, 9, eye); }
    U.line(19, 8, 22.5, 7, hairSh);
    if (pose === 2 || pose === 4) { U.px(21, 16, mouth, 3, 2); U.px(22, 17, '#e17055', 1, 1); }
    else { U.px(21, 16, mouth, 2, 1); U.px(23, 15, mouth); }
  }
  U.px(18, 14, blush, 2, 1);

  // ------------------------------------------------ hair (own layer so it can be dyed)
  const H = Hp;
  const base = () => {
    H.ell(15.5, 8.5, 9.4, 7.4, hair, (x, y) => y < 8);
    H.poly([[6.2, 7.5], [15.5, 7.5], [16, 12], [14.5, 16], [11.5, 18.2], [7.6, 16.8], [6.3, 12]], hair); // back of the head
    H.poly([[13.5, 5.5], [24.5, 5.2], [25.4, 8.6], [23.2, 8], [22.4, 10.2], [20.8, 8.2], [19.4, 9.6], [18, 8.2], [16.4, 10.6], [14.5, 9]], hair); // fringe
    H.poly([[14.5, 8.5], [16.6, 9], [16, 14.2], [14.4, 13]], hair); // sideburn
    H.poly([[7, 12], [12, 15], [11.5, 18.2], [7.6, 16.8]], hairSh);
    H.poly([[9, 4.2], [12.5, 2.2], [18, 1.8], [17, 3.2], [12.6, 3.6], [9.6, 6]], hairHi);
    H.line(10.5, 9, 12, 13, hairHi);
    H.line(19, 6.5, 23.5, 6.2, hairSh);
  };
  if (hs === 'cap') {
    H.poly([[6.4, 7], [14.5, 7], [15, 12.5], [12, 17], [7.6, 15.5]], hair); H.poly([[7, 12], [11.5, 15], [12, 17], [7.6, 15.5]], hairSh);
    H.poly([[14.5, 8], [16.4, 8.5], [16, 13], [14.4, 12]], hair);
    H.ell(15.5, 7.2, 9.2, 5.8, capCol, (x, y) => y < 7.5); H.poly([[9, 3.2], [13, 1.8], [17, 1.6], [12.5, 3.4]], shade(capCol, 0.2));
    H.poly([[16.5, 5.8], [28.4, 6.6], [28.4, 8.4], [16.5, 8.2]], capSh); H.px(18, 6, capCol, 9, 1);
  } else if (hs === 'buzz') {
    H.ell(15.5, 9.6, 9, 8.2, hair, (x, y) => y < 6 || (x < 14 && y < 16));
    H.line(9, 5, 14, 2.5, hairHi); H.poly([[7, 11], [12, 13], [11, 16], [7.5, 14.5]], hairSh);
  } else {
    if (hs === 'long') { H.poly([[6, 9], [14.5, 11], [14, 25], [11.5, 31], [7.5, 32], [5, 26]], hair); H.line(9, 16, 9, 29, hairSh); H.line(12, 18, 11.5, 28, hairSh); H.poly([[5.4, 26], [11.5, 31], [7.5, 32]], hairSh); }
    if (hs === 'bob') { H.poly([[6.4, 8], [16.4, 8.4], [17.4, 16], [16.6, 19.2], [12, 19.6], [7, 17.4]], hair); H.poly([[7, 15], [12.6, 17.6], [16.6, 19.2], [12, 19.6], [7, 17.4]], hairSh); H.line(10, 10, 11, 17, hairSh); }
    if (hs === 'twintails') {
      const tie = look.accColor || '#e74c3c';
      H.poly([[8, 7], [4, 8.6], [1.6, 16], [2.4, 26], [5, 21], [8.4, 12]], hairSh); // far tail
      H.poly([[12.4, 8], [16, 8.6], [16.4, 16], [15, 27], [12.2, 22], [11, 14]], hair); H.line(13.8, 12, 13.8, 24, hairSh); // near tail over the shoulder
      H.px(12.4, 7.6, tie, 3, 2); H.px(6.4, 7.6, tie, 2, 2);
    }
    if (hs === 'bun') { H.ell(8.4, 3.6, 4, 3.6, hair); H.ell(8.4, 3.6, 4, 3.6, hairSh, (x, y) => y > 4.4); H.line(6.4, 1.6, 9, 1, hairHi); }
    if (hs === 'ponytail') { H.poly([[6.5, 9], [3, 10], [1, 17], [1.6, 24], [3.6, 20], [6.6, 13.5]], hair); H.line(2.4, 14, 2, 22, hairSh); H.px(5, 9, '#e74c3c', 2, 3); }
    base();
    if (hs === 'spiky') {
      for (const t of [[[8, 5], [5, -2.5], [11.5, 2.5]], [[11, 2.5], [12, -4.5], [15.5, 1.5]], [[15, 1.5], [18.5, -4.5], [19.5, 2.5]], [[19, 2.5], [25, -2], [23, 5.5]], [[7, 8.5], [1.5, 6.5], [7, 12.5]]]) H.poly(t, hair);
      H.line(12, -2, 13, 1, hairHi); H.line(18, -2, 18, 1, hairHi);
    }
    if (hs === 'messy') {
      // uneven tufts all round, a cowlick, and loose strands across the face
      for (const t of [[[8, 4.5], [4, 1], [10.5, 2.5]], [[11.5, 2.5], [11, -2], [14.8, 1.8]], [[15.5, 1.6], [19.5, -1.5], [19.8, 2.8]], [[21, 3.4], [26, 1.2], [24, 6]],
        [[7, 8.5], [2.6, 8.2], [6.8, 11.8]], [[6.8, 12.4], [3.4, 15.5], [7.8, 15.8]], [[9.5, 16.6], [8.8, 20], [12, 17.4]], [[14, 1.4], [15.8, -4], [16.6, 1.2]]]) H.poly(t, hair);
      H.poly([[22, 7.6], [24.2, 11.4], [21.4, 9.4]], hair); H.poly([[17.6, 8], [17.2, 12], [19, 8.6]], hair);
      H.line(4.6, 2, 8, 4, hairSh); H.line(24, 2.2, 23, 5, hairSh); H.line(13.6, -0.5, 14.2, 1.6, hairHi);
    }
  }
  applyDye(hl, look, [hair, hairSh, hairHi], [-0.3, 0.32], {
    streak: (x, y) => { const k = x - ox + (y - TOP - oy) * 0.45; return (k >= 21.2 && k < 24.2) || (k >= 11 && k < 13); },
    tips: 3, spike: TOP + oy + 2, under: TOP + oy + 12,
  });
  if (WEARABLES[worn.head]?.hat) hl.getContext('2d').clearRect(0, 0, HERO_W, TOP + oy + 5);
  ctx.drawImage(hl, 0, 0);

  // ------------------------------------------------ face items
  const reEye = () => { if (pose !== 3) { U.px(20, 9, eye, 2, 4); U.px(20, 11, iris, 2, 2); U.px(21, 10, white); } };
  if (worn.face === 'glasses') {
    const rim = '#4b5563', lens = mix(skin, '#d6ecff', 0.5);
    U.ell(21, 11, 2.8, 2.8, rim); U.ell(21, 11, 1.9, 1.9, lens); reEye(); U.line(14.5, 10, 18.4, 10.4, rim);
  } else if (worn.face === 'halfrim') {
    U.px(18.6, 8.4, c1, 6, 1); U.px(18.6, 9, c1, 1, 3); U.px(24, 9, c2, 1, 2); U.px(19, 12.5, c3, 5, 1); U.line(14.5, 8.8, 18.6, 8.6, c1); reEye();
  } else if (worn.face === 'shades') {
    U.poly([[18.6, 8.6], [25, 8.2], [24.6, 12.4], [19, 12.6]], '#1e272e'); U.line(19.6, 9.6, 21.4, 11.4, '#636e72'); U.line(14.5, 9.4, 18.6, 9.2, '#1e272e');
  } else if (worn.face === 'ninjamask') {
    U.poly([[15.4, 12.8], [25.6, 12.2], [25.2, 18.6], [17.2, 19.6], [15.2, 17]], '#2d3436'); U.line(17, 15.2, 24.8, 14.8, '#3d4a50'); U.line(15.4, 13.2, 8.6, 12.6, '#2d3436', 1.2);
  } else if (worn.face === 'kitsune') {
    const w = '#f5f6fa', r = '#e74c3c', k = '#1a1a2e';
    U.poly([[17, 6.6], [25.4, 6.8], [27.8, 13], [25.2, 16.6], [17.4, 16.2]], w); U.poly([[18, 7.2], [19.2, 3.4], [21.4, 6.8]], w); U.px(19.2, 5, r);
    U.line(20.2, 10.8, 23.2, 10.2, k, 1); U.line(19.4, 8.4, 23.2, 7.8, r, 0.8); U.line(21, 14.2, 24.4, 13.6, r, 0.7); U.px(26.6, 12.4, k, 1.2, 1); U.line(17, 9, 8.4, 8.4, r, 0.7);
  } else if (worn.face === 'eyepatch') {
    U.ell(21, 11, 2.5, 2.7, '#1e272e'); U.line(9, 5.6, 19, 9.6, '#1e272e', 1); U.line(23.2, 9.6, 25, 8.8, '#1e272e', 0.8);
  }
  // ------------------------------------------------ earrings: under the hair, at the jaw
  if (worn.ears) {
    const e = worn.ears;
    if (e === 'studs') U.ell(15.4, 15.6, 0.9, 0.9, c1);
    if (e === 'hoops') { U.ell(15.4, 17.2, 1.8, 1.9, gold); U.ell(15.4, 17.2, 0.9, 1, skinSh); }
    if (e === 'drops') { U.px(15, 15, gold, 1, 2); U.ell(15.4, 17.8, 1.1, 1.4, c1); U.px(15, 17, c3); }
  }
  // ------------------------------------------------ neck items
  if (worn.neck === 'scarf') {
    U.poly([[12, 19.4], [21.6, 19], [22, 22.2], [12, 22.8]], c1); U.px(12, 22, c2, 10, 1);
    U.poly([[12, 20], [7.5, 22.4], [6.8, 28.5], [9.8, 28.5], [12, 22.8]], c2);
  } else if (worn.neck === 'bowtie') {
    U.poly([[15, 21], [17.4, 22.3], [15, 23.8]], c1); U.poly([[19.8, 21], [17.4, 22.3], [19.8, 23.8]], c1); U.px(17, 21.8, c2, 1, 1);
  } else if (worn.neck === 'tie') {
    U.px(16.6, 21, c2, 2, 2); U.poly([[16.4, 22.8], [18.8, 22.8], [19.4, 29.4], [17.6, 31], [16, 29.4]], c1); U.line(17.4, 24, 18.2, 29, c3);
  } else if (worn.neck === 'chain') {
    for (const [x, y] of [[13.6, 21], [14.4, 22.2], [15.5, 23.2], [16.7, 23.8], [18.1, 23.8], [19.3, 23.2], [20.4, 22.2], [21.2, 21]]) U.px(x, y, '#dfe6e9');
    U.px(17, 24.6, '#74b9ff', 2, 2);
  } else if (worn.neck === 'amulet') {
    const gem = look.accColor || '#3498db';
    U.line(13.6, 21, 16, 24.6, gold); U.line(21.2, 21, 18.8, 24.6, gold); U.ell(17.4, 26, 2, 2, gem); U.px(16.6, 25, shade(gem, 0.5));
  }
  if (worn.back === 'backpack') U.line(13, 21, 15, 31, c2, 1.4); // strap across the chest
  if (worn.back === 'cape') { U.px(12, 20, shade(look.accColor || '#8e44ad', -0.3), 10, 2); U.px(16, 21, gold, 2, 1); }
  // ------------------------------------------------ head items
  const hd = worn.head;
  if (hd === 'headband') {
    U.poly([[7, 6.6], [24.4, 4.8], [24.8, 7], [7, 8.8]], c1); U.line(7, 8.4, 24.6, 6.8, c2); U.poly([[7.4, 7], [2.6, 9], [3.2, 11.4], [7.4, 8.8]], c2);
  } else if (hd === 'beanie') {
    U.ell(15.5, 6.4, 9.8, 6.6, c1, (x, y) => y < 6.5); U.poly([[5.6, 5], [25.4, 4.2], [25.6, 7.6], [5.6, 8.6]], c2);
    for (let x = 7; x < 25; x += 2) U.px(x, 5.6, shade(c2, -0.15), 1, 2.4);
    U.line(9, 2, 14, 0.4, c3); U.ell(14.5, -1.4, 2.4, 2.2, c3);
  } else if (hd === 'wizard') {
    U.poly([[8, 4.6], [24, 3.6], [19, -1], [14.5, -9], [11, -2]], c1); U.poly([[14.5, -9], [11, -2], [8, 4.6], [12.5, 4.3], [13.5, -2]], c2);
    U.poly([[2.6, 5.6], [28.6, 3.6], [28.6, 5.8], [2.6, 8.2]], c2); U.px(9, 3.4, gold, 16, 1);
    U.px(17, -1, gold); U.px(16, 0, gold, 3, 1); U.px(17, 1, gold);
  } else if (hd === 'bow') {
    U.ell(10, 2.6, 2.8, 2.2, c1); U.ell(15.6, 2, 2.8, 2.2, c1); U.ell(12.8, 2.4, 1.3, 1.4, c2); U.px(9, 2, c3); U.px(15, 1.4, c3);
  } else if (hd === 'flower') {
    for (const [x, y] of [[10, 4.6], [12.4, 4.6], [11.2, 3.2], [11.2, 6]]) U.ell(x, y, 1.4, 1.4, c1);
    U.px(11, 4.4, gold, 1, 1); U.px(10, 3.6, c3);
  } else if (hd === 'catears') {
    U.poly([[8.6, 4], [8.4, -3], [13.6, 1.8]], hair); U.poly([[9.6, 2.6], [9.6, -0.6], [12, 1.8]], '#f8a5c2');
    U.poly([[15.6, 1.6], [19.4, -3.8], [21.4, 2.8]], hair); U.poly([[17.2, 1.6], [19.2, -1.4], [20, 2.2]], '#f8a5c2');
  } else if (hd === 'headphones') {
    const band = '#2d3436';
    U.ell(15.5, 9.6, 10.2, 9.6, band, (x, y) => y < 6 && (x < 9 || x > 21 || y < 1));
    U.ell(15.5, 9.6, 9.0, 8.4, 'rgba(0,0,0,0)', null);
    U.ell(12.6, 11.2, 2.8, 3.6, c1); U.ell(12.6, 11.2, 1.4, 2.2, c2); U.px(11.4, 9, c3, 1, 2);
  } else if (hd === 'crown') {
    U.poly([[9, 0], [22, 0], [22, 3], [9, 3]], gold); U.px(9, 2.4, goldSh, 13, 1);
    U.poly([[9, 0.5], [9.5, -2.5], [11.5, 0.5]], gold); U.poly([[14, 0.5], [15.5, -3.5], [17, 0.5]], gold); U.poly([[19.5, 0.5], [21.5, -2.5], [22, 0.5]], gold);
    U.px(15, 1, '#e74c3c', 2, 1); U.px(11, 1, '#3498db'); U.px(19.5, 1, '#2ecc71');
  } else if (hd === 'ninjaband') {
    U.poly([[7, 6.6], [24.4, 4.8], [24.8, 7], [7, 8.8]], c1); U.line(7, 8.4, 24.6, 6.8, c2);
    U.poly([[18, 5.4], [23.4, 4.8], [23.6, 7.6], [18.2, 8.2]], '#dfe6e9'); U.line(19.2, 6.6, 22.6, 6.2, '#636e72');
    U.poly([[7.4, 7], [1, 9.6], [1.4, 12.4], [7.4, 8.8]], c2); U.poly([[7, 7.6], [2.6, 13.4], [4.2, 14.4], [7.6, 8.8]], c1);
  } else if (hd === 'bandana') {
    U.ell(15.5, 6.6, 9.8, 6.8, c1, (x, y) => y < 7.4); U.poly([[5.6, 6.2], [25.4, 5.2], [25.6, 8.2], [5.6, 9.2]], c1); U.line(5.6, 9, 25.4, 8, c2);
    U.poly([[6, 7.4], [1.2, 9.8], [2.2, 12.2], [6.4, 9.2]], c2); U.poly([[6, 8.2], [3.2, 14], [4.8, 14.4], [6.8, 9.2]], c1);
    for (const [x, y] of [[10, 3], [14.6, 1.6], [19, 2.4], [22.4, 5], [12, 6.6], [17, 5.4]]) U.px(x, y, '#ffffff');
  } else if (hd === 'tricorn') {
    const k = '#2d3436';
    U.ell(15.4, 4.2, 8.8, 5.6, k, (x, y) => y < 5.6); U.poly([[2.6, 6], [28.4, 4.4], [27.4, 7.8], [20.6, 6.8], [10, 8], [3.2, 8.8]], k);
    U.poly([[23.6, 6.2], [29.2, 0.8], [29.6, 5.4]], k); U.poly([[2.6, 6.2], [0, 1.6], [6, 5.6]], k);
    U.line(3.2, 8.4, 10, 7.6, gold, 0.8); U.line(20.6, 6.6, 27.4, 7.4, gold, 0.8); U.px(14, 1.6, '#f5f6fa', 2.2, 2); U.px(14.4, 2.4, '#1a1a2e', 1.4, 0.8);
  } else if (hd === 'kabuto') {
    const k = '#2d3436', k2 = '#4a3b3b', red = '#c0392b';
    U.poly([[5.6, 6], [14.6, 6.4], [12.6, 14], [3, 13.2]], k2); U.line(4, 8.6, 13.6, 9, red, 0.7); U.line(3.4, 11.2, 13, 11.6, red, 0.7);
    U.ell(15.6, 5.6, 9.8, 7.4, k, (x, y) => y < 6.6); for (const x of [10, 14, 18, 22]) U.line(x, 6, x + 0.6, -0.4, '#4a5459', 0.6);
    U.poly([[19.6, 5.6], [27.8, 6], [26.6, 8.2], [19.6, 7.6]], k2); U.line(19.8, 7.4, 26.6, 7.8, red, 0.6);
    U.line(18, 2, 14.2, -4.6, gold, 1.3); U.line(18, 2, 23.2, -4.4, gold, 1.3); U.ell(18, 2.4, 1.5, 1.5, red);
  } else if (hd === 'bunnyears') {
    const w = '#f5f6fa', pink = '#f8a5c2';
    U.poly([[8.4, 4], [6.2, -3], [8, -5], [10.8, -5], [13.6, 3]], w); U.poly([[9.6, 2.4], [8, -2.6], [9.6, -3.8], [11.6, 2.4]], pink);
    U.poly([[14.2, 2.8], [15.6, -4.4], [18, -5], [20.6, -3.6], [18, 3]], w); U.poly([[15.4, 2], [16.6, -3], [18.6, -2.8], [16.8, 2.2]], pink);
    U.line(8, 3.6, 20.4, 2.2, pink, 1);
  } else if (hd === 'laurel') {
    const l = '#27ae60', ld = '#1e8449';
    for (const [x, y, k] of [[7.6, 6.6, l], [6.6, 9.4, ld], [9.4, 4.2, l], [12.2, 2.8, l], [17.6, 2.6, l], [21, 3.8, l], [23.4, 5.6, ld]]) U.ell(x, y, 1.4, 1, k);
  }

  // ------------------------------------------------ near (right) arm, then the weapon you picked
  const wk = WEAPON_KINDS.includes(look.weapon) ? look.weapon : 'sword';
  const nearCfg = NEAR_ARM[wk]?.[pname];
  if (nearCfg) {
    limb(U, [17.2, 22], nearCfg.elbow, nearCfg.hand, slv, slvSh, skin);
  } else if (pose === 2) {
    // lunge: right arm thrust straight at the monster
    U.poly([[15.4, 21.4], [19.6, 21.2], [28, 22.6], [27.6, 26], [17.6, 26]], slv); U.line(18, 25.4, 27.4, 25.6, slvSh);
    U.ell(29, 24, 2, 1.9, skin);
  } else if (pose === 4) {
    // victory: right arm raised
    U.poly([[15.6, 22.4], [19.4, 21.4], [28.4, 14.6], [25.6, 13]], slv); U.line(19, 21.8, 28, 15, slvSh);
    U.ell(27.6, 12.4, 2, 2, skin);
  } else {
    // guard: both hands forward in front of the belly
    U.poly([[15.2, 21.4], [19.2, 21.4], [19.6, 27], [17, 27.6]], slv);
    U.poly([[17, 26], [19.8, 25.6], [24, 28.2], [23, 30.6]], slv); U.line(17.6, 27.4, 22.8, 30, slvSh);
    U.ell(24.4, 29.6, 2, 1.8, skin); U.px(23.6, 30.4, skinSh, 2, 1);
  }
  drawWeapon(U, wk, pose === 2 ? 'thrust' : pose === 4 ? 'raise' : 'guard', W);
  // hands wrap around long shafts, so draw them again on top
  if (wk === 'scythe' || wk === 'lance') {
    if (nearCfg) U.ell(nearCfg.hand[0], nearCfg.hand[1], 1.9, 1.8, skin);
    if (farCfg && wk === 'lance') U.ell(farCfg.hand[0], farCfg.hand[1], 1.9, 1.8, skinDk);
  }
  return outline(c);
}

/** Sheet of HERO_FRAMES battle frames. */
export function drawHeroSheet(look, weaponTier = 0) {
  const [c, ctx] = makeCanvas(HERO_W * HERO_FRAMES, HERO_H);
  for (let f = 0; f < HERO_FRAMES; f++) ctx.drawImage(drawHeroFrame(look, f, weaponTier), f * HERO_W, 0);
  return c;
}

// ------------------------------------------------------------------ town buildings
/**
 * Outside of a town building: 3 tiles wide, 2 tall (roof row + wall row with the door in the middle),
 * plus up to 12px drawn above for chimneys, domes and flags. Each one looks like what it is.
 * A plaque under the roof leaves room for the name sign.
 */
export const BUILDING_EXTRA = 12;
export function drawBuilding(id) {
  const E = BUILDING_EXTRA, W = 48, H = 32 + E;
  const [c, ctx] = makeCanvas(W, H);
  const P = pen(ctx, 0, E); // y=0 is the top of the roof row
  const r = (x, y, w, h, col) => P.px(x, y, col, w, h);
  const brick = (x0, y0, w, h, a, b) => { for (let y = y0; y < y0 + h; y += 3) { r(x0, y, w, 1, b); for (let x = x0 + ((y / 3) % 2 ? 0 : 3); x < x0 + w; x += 6) r(x, y, 1, 3, b); } };
  const win = (x, y, glass = '#74b9ff', frame = '#f5f6fa') => { r(x, y, 8, 8, frame); r(x + 1, y + 1, 6, 6, glass); r(x + 1, y + 1, 3, 2, shade(glass, 0.35)); r(x + 4, y + 1, 1, 6, frame); };
  const door = (col, frame = '#3b2a20') => { r(19, 20, 10, 12, frame); r(20, 21, 8, 11, col); r(20, 21, 8, 1, shade(col, 0.25)); r(26, 26, 1, 1, '#f1c40f'); };
  const plaque = (col) => { r(9, 11, 30, 7, shade(col, -0.35)); r(10, 12, 28, 5, col); };
  switch (id) {
    case 'clinic': {
      r(0, 16, 48, 16, '#f5f6fa'); r(0, 29, 48, 3, '#dfe6e9'); r(0, 16, 48, 1, '#b2bec3');
      P.poly([[-1, 15], [6, 1], [42, 1], [49, 15], [49, 17], [-1, 17]], '#e8ecef'); P.poly([[6, 1], [42, 1], [43, 3], [5, 3]], '#ffffff');
      r(-1, 15, 50, 2, '#e74c3c'); // red trim
      r(21, -6, 6, 16, '#e74c3c'); r(16, -1, 16, 6, '#e74c3c'); r(22, -5, 4, 14, '#ff7675'); // big red cross
      win(4, 19, '#a8e6ff'); win(36, 19, '#a8e6ff'); r(4, 19, 8, 2, '#e74c3c'); r(36, 19, 8, 2, '#e74c3c');
      door('#81ecec', '#2d3436'); r(23, 22, 2, 6, '#ffffff'); r(21, 24, 6, 2, '#ffffff');
      plaque('#e74c3c');
      break;
    }
    case 'shop': {
      r(0, 16, 48, 16, '#f6e3b4'); brick(0, 17, 48, 15, 0, '#e1c88a');
      P.poly([[-1, 15], [5, 1], [43, 1], [49, 15], [49, 17], [-1, 17]], '#d35400'); for (let x = 4; x < 46; x += 5) r(x, 3, 1, 12, '#a04000');
      // striped awning over the window and door
      for (let i = 0; i < 12; i++) { r(i * 4, 16, 4, 5, i % 2 ? '#f5f6fa' : '#e74c3c'); P.ell(i * 4 + 2, 21, 2, 1.3, i % 2 ? '#f5f6fa' : '#e74c3c'); }
      // display window with potions and a sword
      r(2, 22, 15, 9, '#5d4037'); r(3, 23, 13, 7, '#b3e5fc');
      r(4, 26, 2, 4, '#e74c3c'); r(4, 25, 2, 1, '#bdc3c7'); r(7, 25, 2, 5, '#3498db'); r(7, 24, 2, 1, '#bdc3c7'); r(10, 27, 2, 3, '#2ecc71'); r(13, 24, 1, 6, '#ecf0f1'); r(12, 28, 3, 1, '#8d6e63');
      win(34, 22, '#b3e5fc', '#5d4037');
      door('#8d6e63'); r(38, -8, 1, 10, '#5d4037'); P.ell(38, -9, 4, 4, '#f1c40f'); P.ell(38, -9, 2, 2, '#d4ac0d'); // hanging coin sign
      plaque('#a04000');
      break;
    }
    case 'library': {
      r(0, 16, 48, 16, '#bfc6cc'); brick(0, 16, 48, 16, 0, '#9aa4ab');
      P.poly([[-1, 15], [8, 2], [40, 2], [49, 15], [49, 17], [-1, 17]], '#2c3e7a'); for (let y = 4; y < 15; y += 3) r(4, y, 40, 1, '#22306a');
      P.ell(24, 2, 9, 9, '#2c3e7a', (x, y) => y < 2); P.ell(24, 2, 6, 6, '#3d56a6', (x, y) => y < 1); r(23, -9, 2, 3, '#f1c40f'); // dome + finial
      // columns either side of the door
      for (const x of [14, 31]) { r(x, 17, 3, 15, '#ecf0f1'); r(x - 1, 17, 5, 2, '#dfe6e9'); r(x - 1, 30, 5, 2, '#dfe6e9'); r(x + 2, 19, 1, 11, '#b2bec3'); }
      // arched windows full of books
      for (const x of [2, 37]) { r(x, 20, 9, 10, '#5d4037'); P.ell(x + 4.5, 20, 4.5, 3, '#5d4037'); r(x + 1, 21, 7, 8, '#3b2a20'); ['#c0392b', '#2980b9', '#27ae60', '#f39c12', '#8e44ad', '#16a085', '#d35400'].forEach((b, i) => r(x + 1 + i, 23 + (i % 2), 1, 5 - (i % 2), b)); }
      door('#2c3e50', '#1b1b2a');
      plaque('#2c3e7a');
      break;
    }
    case 'hall': {
      r(0, 16, 48, 16, '#c08a55'); for (let x = 0; x < 48; x += 4) r(x, 16, 1, 16, '#9c6b3c'); r(0, 16, 48, 2, '#6d4c41');
      // sweeping dojo roof with upturned corners
      P.poly([[-3, 13], [3, 3], [45, 3], [51, 13], [51, 16], [48, 17], [0, 17], [-3, 16]], '#8e2c2c'); P.poly([[-4, 11], [-1, 13], [-3, 16]], '#8e2c2c'); P.poly([[52, 11], [49, 13], [51, 16]], '#8e2c2c');
      for (let x = 2; x < 47; x += 3) r(x, 5, 1, 9, '#6e1f1f'); r(1, 2, 46, 2, '#5d1a1a'); r(-3, 15, 54, 2, '#5d1a1a');
      r(22, -9, 1, 11, '#5d4037'); P.poly([[23, -9], [31, -7], [23, -4]], '#f1c40f'); // pennant flag
      // paper screen doors and a banner with crossed swords
      r(17, 19, 14, 13, '#3b2a20'); r(18, 20, 6, 12, '#fdf6e3'); r(24, 20, 6, 12, '#fdf6e3'); r(18, 25, 12, 1, '#3b2a20'); r(23, 20, 2, 12, '#3b2a20');
      for (const x of [3, 36]) { r(x, 19, 9, 11, '#2d3436'); r(x + 1, 20, 7, 9, '#e74c3c'); P.line(x + 2, 21, x + 6, 27, '#ecf0f1'); P.line(x + 6, 21, x + 2, 27, '#ecf0f1'); }
      plaque('#5d1a1a');
      break;
    }
    case 'vault': {
      // a squat stone crypt, iron-banded door, rune glow and stairs leading down
      r(0, 16, 48, 16, '#5b5670'); brick(0, 16, 48, 16, 0, '#46425a');
      P.poly([[-1, 15], [4, 4], [44, 4], [49, 15], [49, 17], [-1, 17]], '#3a3550');
      for (let x = 2; x < 47; x += 4) r(x, 5, 2, 10, '#2e2a42');
      r(-1, 15, 50, 2, '#2a2640');
      P.poly([[14, 4], [24, -8], [34, 4]], '#433d5c'); r(22, -4, 4, 4, '#b48cff'); r(23, -3, 2, 2, '#efe6ff'); // rune gable
      // two torches either side of the arch
      for (const x of [6, 38]) { r(x, 20, 4, 8, '#5d4037'); P.ell(x + 2, 18, 3, 3, '#ff9f43'); P.ell(x + 2, 18, 1.5, 2, '#ffe08a'); }
      r(17, 18, 14, 14, '#2a2640'); P.ell(24, 19, 7, 4, '#2a2640');
      r(19, 20, 10, 12, '#15111f'); for (let y = 23; y < 32; y += 3) r(19, y, 10, 1, '#3d3554'); // stairs going down into the dark
      r(19, 20, 10, 2, '#7d5cff');
      for (const x of [14, 31]) r(x, 17, 3, 15, '#6e6886');
      plaque('#3d2c7a');
      break;
    }
    case 'home': {
      r(0, 16, 48, 16, '#fbeee0'); r(0, 16, 2, 16, '#a1887f'); r(46, 16, 2, 16, '#a1887f'); r(0, 22, 48, 1, '#d7c4b0');
      r(34, -8, 7, 12, '#8d6e63'); r(33, -9, 9, 2, '#6d4c41'); P.ell(37, -11, 2, 1.5, '#dfe6e9'); P.ell(39, -13, 1.5, 1.2, '#ecf0f1'); // chimney + a puff of smoke
      P.poly([[-1, 15], [6, 1], [42, 1], [49, 15], [49, 17], [-1, 17]], '#3867d6');
      for (let y = 3; y < 15; y += 3) for (let x = 4 + ((y / 3) % 2) * 2; x < 46; x += 4) r(x, y, 3, 1, '#2d5bc0');
      r(-1, 15, 50, 2, '#2c4a9e');
      win(5, 19, '#ffe082', '#ffffff'); win(35, 19, '#ffe082', '#ffffff'); // warm lights on inside
      for (const x of [4, 34]) { r(x, 27, 10, 3, '#8d6e63'); for (let i = 0; i < 5; i++) r(x + 1 + i * 2, 26, 1, 1, ['#e84393', '#f1c40f', '#e74c3c', '#ff9ff3', '#f39c12'][i]); r(x + 1, 27, 8, 1, '#27ae60'); }
      door('#c0392b'); r(23, 23, 2, 2, '#f1c40f');
      plaque('#2c4a9e');
      break;
    }
  }
  outline(c);
  return c;
}

// ------------------------------------------------------------------ HUD portrait with moods
/**
 * A 32x32 front-facing bust for the HUD, matching your look. mood: happy | ok | tired | hurt
 * (picked from HP), so the face reacts to how the fight is going.
 */
export const PORTRAIT = 32;
export function drawPortrait(look, mood = 'ok') {
  const S = PORTRAIT;
  const [c, ctx] = makeCanvas(S, S);
  const P = pen(ctx);
  const skin0 = look.skin || '#f1c27d';
  const skin = mood === 'hurt' ? mix(skin0, '#c8d6e5', 0.18) : skin0, skinSh = shade(skin, -0.16);
  const hair = look.hair, hairSh = shade(hair, -0.3), hairHi = shade(hair, 0.32);
  const shirt = look.shirt, shirtSh = shade(shirt, -0.24);
  const eye = '#1a1a2e', iris = '#3d5a98', white = '#ffffff', mouth = '#7a3b2e';
  const blush = mix(skin, '#ff6f6f', 0.45);
  const worn = wornItems(look);
  const c1 = look.accColor || '#e74c3c', c2 = shade(c1, -0.28), c3 = shade(c1, 0.3), gold = '#f1c40f';
  const hs = look.hairStyle;
  const sleeved = look.top === 'jacket' || look.top === 'suit';
  const outer = look.outer || '#2d3436';

  // hair that falls behind the head
  const [hl, hctx] = makeCanvas(S, S);
  const H = pen(hctx);
  if (hs === 'long') { H.poly([[5, 12], [27, 12], [29, 32], [3, 32]], hair); H.line(7, 20, 6, 31, hairSh); H.line(25, 20, 26, 31, hairSh); }
  if (hs === 'twintails') { const t = look.accColor || '#e74c3c'; H.poly([[5, 11], [1, 16], [1.5, 30], [5, 26]], hairSh); H.poly([[27, 11], [31, 16], [30.5, 30], [27, 26]], hairSh); H.px(3.5, 11, t, 2, 2); H.px(26.5, 11, t, 2, 2); }
  if (hs === 'ponytail') H.poly([[25, 9], [30, 12], [30, 24], [27, 20]], hairSh);
  if (hs === 'bun') { H.ell(16, 3.5, 4.5, 3.6, hair); H.ell(16, 3.5, 4.5, 3.6, hairSh, (x, y) => y > 4); }
  applyDye(hl, look, [hair, hairSh, hairHi], [-0.3, 0.32], { streak: (x, y) => x + y * 0.3 > 21 && x + y * 0.3 < 24, tips: 3, spike: 3, under: 20 });
  ctx.drawImage(hl, 0, 0);

  // shoulders and neck
  P.ell(16, 33, 14, 7.5, sleeved ? outer : shirt); P.ell(16, 33, 14, 7.5, sleeved ? shade(outer, -0.25) : shirtSh, (x) => x > 22);
  if (sleeved) P.poly([[13, 26], [19, 26], [16, 32]], shirt);
  P.px(13, 22, skinSh, 6, 5); P.poly([[13, 26], [19, 26], [16, 29]], skinSh);
  // head
  P.ell(16, 15, 9, 10, skin);
  P.ell(16, 15, 9, 10, skinSh, (x, y) => x > 22 && y > 10);
  P.px(6, 15, skinSh, 2, 4); P.px(24, 15, skinSh, 2, 4); // ears

  // eyes, brows, mouth by mood
  const eyes = (x) => {
    if (mood === 'hurt') { P.px(x, 18, eye, 2, 1); P.px(x + (x < 16 ? 1 : 0), 17, eye); } // squeezed shut
    else if (mood === 'tired') { P.px(x, 18, eye, 2, 2); P.px(x, 17, skinSh, 2, 1); P.px(x + 1, 18, iris); } // heavy lids
    else { P.px(x, 16, eye, 2, 4); P.px(x, 18, iris, 2, 2); P.px(x + 1, 17, white); }
  };
  eyes(11); eyes(19);
  if (look.lashes && mood !== 'hurt') { P.px(10, 16, eye); P.px(21, 16, eye); }
  const brow = hairSh;
  if (mood === 'hurt') { P.line(10, 14, 13, 13, brow); P.line(19, 13, 22, 14, brow); } // sad: inner ends raised
  else if (mood === 'tired') { P.line(10, 13.6, 13, 14.2, brow); P.line(19, 14.2, 22, 13.6, brow); }
  else { P.px(10, 14, brow, 3, 1); P.px(19, 14, brow, 3, 1); }
  if (mood === 'happy') { P.px(14, 21, mouth); P.px(15, 22, mouth, 2, 1); P.px(17, 21, mouth); P.px(15, 21.6, '#e17055', 2, 1); P.px(9, 20, blush, 2, 1); P.px(21, 20, blush, 2, 1); }
  else if (mood === 'ok') { P.px(14.5, 22, mouth, 3, 1); P.px(9, 20, blush, 2, 1); P.px(21, 20, blush, 2, 1); }
  else if (mood === 'tired') { P.ell(16, 22.5, 1.3, 1.2, mouth); } // panting (sweat drop goes on top of the hair, below)
  else { P.px(14, 23, mouth); P.px(15, 22, mouth, 2, 1); P.px(17, 23, mouth); P.px(11, 20, '#74b9ff', 1, 2); P.px(11, 22, '#a8d8ff'); } // frown and a tear

  // hair in front
  const [fl, fctx] = makeCanvas(S, S);
  const F = pen(fctx);
  if (hs === 'cap') {
    const cap = shade(shirt, -0.08), capSh = shade(shirt, -0.32);
    F.px(6, 11, hair, 2, 6); F.px(24, 11, hairSh, 2, 6);
    F.ell(16, 9, 10, 7, cap, (x, y) => y < 10); F.px(4, 9, capSh, 24, 2.4); F.px(9, 4, shade(cap, 0.2), 6, 1);
  } else if (hs === 'buzz') {
    F.ell(16, 13, 9.4, 10, hair, (x, y) => y < 9 || ((x < 8 || x > 24) && y < 14)); F.line(10, 5, 15, 4, hairHi);
  } else {
    F.ell(16, 12, 10.4, 9, hair, (x, y) => y < 12);
    F.poly([[6, 10], [8, 10], [8, 19], [6, 21]], hair); F.poly([[24, 10], [26, 10], [26, 21], [24, 19]], hairSh); // side locks
    F.poly([[7, 9], [25, 9], [25, 12], [22, 11], [20, 14], [18, 11], [15, 14], [13, 11], [10, 13], [7, 12]], hair); // fringe
    F.line(10, 5, 16, 3.4, hairHi); F.line(18, 3.6, 21, 4.4, hairHi);
    if (hs === 'messy') for (const t of [[[7, 6], [3, 4], [8, 9]], [[12, 3], [11, -1], [15, 3]], [[18, 3], [21, -1], [21, 4]], [[24, 6], [29, 5], [25, 9]], [[15, 12], [16, 15.5], [17, 12]]]) F.poly(t, hair);
    if (hs === 'spiky') for (const t of [[[7, 7], [3, 1], [10, 4]], [[11, 4], [12, -2], [15, 3]], [[16, 3], [19, -2], [20, 4]], [[21, 4], [28, 0], [25, 8]]]) F.poly(t, hair);
    if (hs === 'bob') { F.poly([[5, 10], [9, 10], [9, 24], [4, 24]], hair); F.poly([[23, 10], [27, 10], [28, 24], [23, 24]], hairSh); F.px(4, 23, hairSh, 5, 1); F.px(23, 23, hairSh, 5, 1); }
    if (hs === 'long') { F.poly([[5, 10], [8, 10], [8, 28], [4, 28]], hair); F.poly([[24, 10], [27, 10], [28, 28], [24, 28]], hairSh); }
  }
  applyDye(fl, look, [hair, hairSh, hairHi], [-0.3, 0.32], { streak: (x, y) => x + y * 0.3 > 21 && x + y * 0.3 < 24, tips: 3, spike: 2, under: 13 });
  if (WEARABLES[worn.head]?.hat) fctx.clearRect(0, 0, S, 8);
  ctx.drawImage(fl, 0, 0);

  // things you wear that show on a face
  const f = worn.face, hd = worn.head, ears = worn.ears, neck = worn.neck;
  if (f === 'glasses') { for (const x of [12, 20]) { P.ell(x, 17.5, 3.2, 3, '#4b5563'); P.ell(x, 17.5, 2.3, 2.1, mix(skin, '#d6ecff', 0.45)); } P.px(15, 17, '#4b5563', 2, 1); eyes(11); eyes(19); }
  if (f === 'halfrim') { P.px(9, 15, c1, 6, 1); P.px(17, 15, c1, 6, 1); P.px(15, 16, c2, 2, 1); }
  if (f === 'ninjamask') { P.poly([[7, 19.6], [25, 19.6], [24, 25], [16, 27.4], [8, 25]], '#2d3436'); P.line(9, 22, 23, 22, '#3d4a50'); }
  if (f === 'kitsune') {
    const w = '#f5f6fa', r = '#e74c3c', k = '#1a1a2e';
    P.ell(16, 17, 8.8, 8.2, w); P.poly([[8.6, 12], [9.6, 5.6], [13.4, 10]], w); P.poly([[23.4, 12], [22.4, 5.6], [18.6, 10]], w); P.px(10, 8, r); P.px(21, 8, r);
    P.line(10, 16, 13, 17, k); P.line(19, 17, 22, 16, k); P.line(9, 13.6, 12, 14.6, r); P.line(20, 14.6, 23, 13.6, r); P.px(15, 20, k, 2, 1); P.line(13, 22.6, 19, 22.6, r);
  }
  if (f === 'eyepatch') { P.ell(20, 17.5, 2.7, 2.7, '#1e272e'); P.line(6, 12, 17.6, 15.6, '#1e272e'); P.line(22.4, 16, 26, 14, '#1e272e'); }
  if (f === 'shades') { P.px(9, 16, '#1e272e', 6, 4); P.px(17, 16, '#1e272e', 6, 4); P.px(15, 16, '#1e272e', 2, 1); P.px(10, 16.5, '#636e72', 2, 1); P.px(18, 16.5, '#636e72', 2, 1); }
  if (ears) { const m = ears === 'studs' ? c1 : gold; P.px(6, 19, m); P.px(25, 19, m); if (ears !== 'studs') { P.px(6, 20, ears === 'drops' ? c1 : m, 1, 2); P.px(25, 20, ears === 'drops' ? c1 : m, 1, 2); } }
  if (neck === 'scarf') { P.ell(16, 26.5, 7, 2.4, c1); P.px(18, 27, c2, 2, 4); }
  if (neck === 'bowtie') { P.poly([[13, 26], [16, 27.5], [13, 29]], c1); P.poly([[19, 26], [16, 27.5], [19, 29]], c1); }
  if (neck === 'tie') { P.px(15, 26, c2, 2, 2); P.poly([[15, 28], [17, 28], [17.5, 32], [14.5, 32]], c1); }
  if (neck === 'chain' || neck === 'amulet') { P.line(12, 25, 16, 28.5, neck === 'chain' ? '#dfe6e9' : gold); P.line(20, 25, 16, 28.5, neck === 'chain' ? '#dfe6e9' : gold); P.ell(16, 29.5, 1.3, 1.3, neck === 'amulet' ? c1 : '#74b9ff'); }
  if (hd === 'headband') { P.px(6, 9, c1, 20, 2); P.px(6, 10.6, c2, 20, 0.6); }
  if (hd === 'beanie') { P.ell(16, 9, 10.4, 8, c1, (x, y) => y < 9); P.px(5, 7, c2, 22, 3); for (let x = 6; x < 27; x += 2) P.px(x, 7, shade(c2, -0.15), 1, 3); P.ell(16, 0.8, 2.4, 2, c3); }
  if (hd === 'wizard') { P.poly([[7, 7], [25, 7], [17, -6], [15, -6]], c1); P.px(3, 7, c2, 26, 2.4); P.px(15, 1, gold, 2, 2); }
  if (hd === 'crown') { P.px(9, 3, gold, 14, 3); P.poly([[9, 3], [10, -0.5], [12, 3]], gold); P.poly([[14.5, 3], [16, -1.5], [17.5, 3]], gold); P.poly([[20, 3], [22, -0.5], [23, 3]], gold); P.px(15, 4, '#e74c3c', 2, 1); }
  if (hd === 'laurel') for (const [x, y] of [[7, 8], [9, 5], [12, 3.5], [20, 3.5], [23, 5], [25, 8]]) P.ell(x, y, 1.5, 1, '#27ae60');
  if (hd === 'catears') { P.poly([[7, 7], [7, 0], [12, 4]], hair); P.poly([[8, 5.5], [8.4, 2.4], [10.6, 4.2]], '#f8a5c2'); P.poly([[25, 7], [25, 0], [20, 4]], hair); P.poly([[24, 5.5], [23.6, 2.4], [21.4, 4.2]], '#f8a5c2'); }
  if (hd === 'bow') { P.ell(21, 4.5, 2.6, 2, c1); P.ell(26, 4.5, 2.6, 2, c1); P.ell(23.5, 4.5, 1.2, 1.3, c2); }
  if (hd === 'flower') { for (const [x, y] of [[24, 7], [26.4, 7], [25.2, 5.6], [25.2, 8.4]]) P.ell(x, y, 1.3, 1.3, c1); P.px(25, 7, gold); }
  if (hd === 'headphones') { P.ell(16, 13, 11, 11, '#2d3436', (x, y) => y < 4); P.ell(5, 16, 2.4, 3.6, c1); P.ell(27, 16, 2.4, 3.6, c1); }
  if (hd === 'ninjaband') { P.px(6, 9, c1, 20, 2); P.px(6, 10.6, c2, 20, 0.6); P.px(11.6, 8.4, '#dfe6e9', 9, 3.2); P.px(13, 9.4, '#636e72', 6, 1); P.poly([[6, 9.4], [2, 13], [3.4, 14], [6.4, 11]], c2); }
  if (hd === 'bandana') { P.ell(16, 9.4, 10.6, 7.8, c1, (x, y) => y < 10.4); P.px(5, 8.4, c1, 22, 2.6); P.px(5, 10.6, c2, 22, 0.8); for (const [x, y] of [[9, 6], [14, 4], [19, 5], [23, 7], [12, 8.6], [20, 8.6]]) P.px(x, y, '#ffffff'); }
  if (hd === 'tricorn') {
    const k = '#2d3436';
    P.ell(16, 6, 8.6, 5, k, (x, y) => y < 7); P.poly([[0.6, 6.6], [16, 5], [31.4, 6.6], [27, 10.6], [16, 8.6], [5, 10.6]], k);
    P.line(5, 10.4, 16, 8.4, gold); P.line(16, 8.4, 27, 10.4, gold); P.px(15, 3, '#f5f6fa', 2, 2); P.px(15, 4, '#1a1a2e', 2, 0.6);
  }
  if (hd === 'kabuto') {
    const k = '#2d3436', k2 = '#4a3b3b', red = '#c0392b';
    P.poly([[2, 8], [8, 8.6], [7, 16], [2.4, 15]], k2); P.poly([[30, 8], [24, 8.6], [25, 16], [29.6, 15]], k2); P.line(2.6, 12, 7.4, 12.4, red); P.line(29.4, 12, 24.6, 12.4, red);
    P.ell(16, 8.6, 10.8, 7.4, k, (x, y) => y < 9.6); for (const x of [10, 14, 18, 22]) P.line(x, 9, x, 2.4, '#4a5459'); P.px(5, 8.6, k2, 22, 2); P.px(5, 10, red, 22, 0.6);
    P.line(16, 5.6, 10, -0.4, gold); P.line(16, 5.6, 22, -0.4, gold); P.ell(16, 6, 1.6, 1.6, red);
  }
  if (hd === 'bunnyears') {
    const w = '#f5f6fa', pink = '#f8a5c2';
    P.poly([[9.6, 6.6], [7.4, -1], [10.6, -1.4], [13, 5.6]], w); P.poly([[10, 4.6], [9, 0.4], [10.4, 0.2], [11.8, 4.6]], pink);
    P.poly([[22.4, 6.6], [24.6, -1], [21.4, -1.4], [19, 5.6]], w); P.poly([[22, 4.6], [23, 0.4], [21.6, 0.2], [20.2, 4.6]], pink);
    P.px(7, 6, pink, 18, 1);
  }
  if (mood === 'tired') { P.ell(27, 12, 1.4, 2, '#74b9ff'); P.px(26.6, 11, '#dff3ff'); } // sweat drop
  outline(c);
  return c;
}

/** Which face to show for a given share of HP left. */
export const moodFor = (hp, max) => { const r = max ? hp / max : 1; return r >= 0.7 ? 'happy' : r >= 0.4 ? 'ok' : r >= 0.15 ? 'tired' : 'hurt'; };
