// Pixel-art battle backdrops, one landscape per region, drawn in code.
// Coordinates below are battle-stage units (the stage is 400x240; the horizon sits near y=88).
// The canvas covers x -400..800, y -300..260 at half resolution, so each canvas pixel is 2 stage units.
import Phaser from 'phaser';
import { mulberry32 } from './util.js';

const X0 = -400, Y0 = -300, SW = 1200, SH = 560;
export const BACKDROP = { x: X0, y: Y0, w: SW, h: SH };

function painter(ctx) {
  const P = (x, y) => [Math.round((x - X0) / 2), Math.round((y - Y0) / 2)];
  const rect = (x, y, w, h, c) => {
    const [px, py] = P(x, y);
    ctx.fillStyle = c;
    ctx.fillRect(px, py, Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2)));
  };
  /** Vertical banded gradient (pixel-art style, no smooth blending). */
  const bands = (y0, y1, colors) => {
    const h = (y1 - y0) / colors.length;
    colors.forEach((c, i) => rect(X0, y0 + i * h, SW, h + 2, c));
  };
  /** Filled skyline: f(x) gives the top y at each x. */
  const ridge = (f, bottom, c, step = 4) => {
    for (let x = X0; x < X0 + SW; x += step) rect(x, f(x), step, bottom - f(x), c);
  };
  const disc = (cx, cy, r, c) => {
    for (let dy = -r; dy <= r; dy += 2) {
      const w = Math.sqrt(r * r - dy * dy);
      rect(cx - w, cy + dy, w * 2, 2, c);
    }
  };
  const tri = (cx, top, base, halfW, c) => {
    for (let y = top; y < base; y += 2) {
      const w = ((y - top) / (base - top)) * halfW;
      rect(cx - w, y, w * 2, 2, c);
    }
  };
  return { rect, bands, ridge, disc, tri };
}

function meadow(g, rng) {
  g.bands(-300, 88, ['#4fa8e8', '#5cb3ee', '#6cbef2', '#7fc9f5', '#94d4f7', '#aadff9', '#c2e9fb']);
  g.disc(330, -40, 22, '#fff6c4');
  g.disc(330, -40, 16, '#ffe98a');
  // distant snowy mountains
  g.ridge((x) => 18 + Math.abs(((x + 400) % 180) - 90) * 0.55 + Math.sin(x / 13) * 2, 100, '#9db7d6');
  g.ridge((x) => 18 + Math.abs(((x + 400) % 180) - 90) * 0.55 + Math.sin(x / 13) * 2 < 30 ? 18 + Math.abs(((x + 400) % 180) - 90) * 0.55 : 200, 40, '#f2f6fb');
  g.ridge((x) => 52 + Math.sin(x / 70) * 10 + Math.sin(x / 23) * 3, 100, '#8fd18a');
  g.ridge((x) => 66 + Math.sin(x / 55 + 2) * 9, 100, '#6fbf5e');
  // trees on the far hill
  for (let i = 0; i < 26; i++) {
    const x = -380 + i * 46 + rng() * 20;
    const y = 62 + Math.sin(x / 55 + 2) * 9;
    g.rect(x + 5, y, 3, 10, '#5b4636');
    g.disc(x + 6, y - 3, 7, i % 3 ? '#3f9a45' : '#368a3c');
  }
  g.ridge(() => 84, 260, '#5fbf4a');
  g.bands(84, 260, ['#62c24c', '#5cba47', '#57b343', '#52ac3f', '#4ea43b', '#4a9c38']);
  for (let i = 0; i < 240; i++) {
    const x = X0 + rng() * SW, y = 90 + rng() * 170;
    g.rect(x, y, 2, 4, rng() < 0.5 ? '#79d062' : '#3f8f33');
    if (rng() < 0.08) g.rect(x, y, 4, 4, ['#ff6b81', '#feca57', '#ffffff'][Math.floor(rng() * 3)]);
  }
  // foreground: bushes and rocks framing the scene
  bush(g, -10, 200, 34, '#3f9a45', '#2e7d32', '#e74c3c');
  bush(g, 400, 196, 40, '#3f9a45', '#2e7d32', '#feca57');
  rock(g, 30, 214, 18, '#a0a0a0', '#7a7a7a');
  rock(g, 360, 222, 14, '#a0a0a0', '#7a7a7a');
  for (const x of [-30, 70, 330, 430]) tuft(g, x, 236, '#4ea83c');
}

function bush(g, cx, cy, r, c1, c2, berry) {
  g.disc(cx, cy, r, c2);
  g.disc(cx - r * 0.3, cy - r * 0.25, r * 0.7, c1);
  g.disc(cx + r * 0.35, cy - r * 0.1, r * 0.55, c1);
  if (berry) for (let i = 0; i < 5; i++) g.rect(cx - r * 0.6 + i * r * 0.3, cy - r * 0.3 + (i % 2) * r * 0.4, 4, 4, berry);
}
function rock(g, cx, cy, r, c1, c2) {
  g.disc(cx, cy, r, c2);
  g.disc(cx - r * 0.2, cy - r * 0.25, r * 0.75, c1);
  g.rect(cx - r * 0.5, cy - r * 0.6, r * 0.4, 2, '#d0d0d0');
}
function tuft(g, x, y, c) {
  for (let i = 0; i < 5; i++) g.rect(x + i * 4, y - 6 - (i % 2) * 6, 2, 10 + (i % 2) * 6, c);
}

function forest(g, rng) {
  g.bands(-300, 88, ['#0f1f2a', '#142a33', '#1a363c', '#214245', '#2a4f4c', '#335c53', '#3e6a5b']);
  g.disc(-120, -60, 18, '#e8f1d8');
  g.disc(-114, -64, 15, '#cfe0bd');
  for (let i = 0; i < 40; i++) {
    const x = X0 + i * 31 + rng() * 10;
    g.tri(x, 0 + rng() * 25, 90, 16 + rng() * 6, '#24463f');
  }
  g.rect(X0, 50, SW, 10, 'rgba(180,220,200,0.12)');
  for (let i = 0; i < 30; i++) {
    const x = X0 + i * 41 + rng() * 14;
    g.tri(x, 22 + rng() * 25, 98, 20 + rng() * 6, '#173129');
    g.rect(x - 2, 96, 5, 6, '#2a1d16');
  }
  g.bands(88, 260, ['#2f6b3a', '#2c6537', '#295f33', '#265830', '#23522c', '#204b29']);
  for (let i = 0; i < 160; i++) {
    const x = X0 + rng() * SW, y = 94 + rng() * 160;
    g.rect(x, y, 2, 4, rng() < 0.5 ? '#3d8a4a' : '#1d4526');
    if (rng() < 0.05) { g.rect(x, y - 4, 6, 3, '#e74c3c'); g.rect(x + 2, y - 1, 2, 4, '#f5deb3'); }
  }
  // foreground: mossy log, glowing mushrooms, ferns
  g.rect(-60, 214, 110, 18, '#4e342e'); g.rect(-60, 214, 110, 4, '#6d4c41'); g.rect(40, 214, 12, 18, '#a1887f'); g.rect(-50, 210, 60, 4, '#43a047');
  for (const [x, y, c] of [[350, 222, '#9b59b6'], [366, 228, '#e74c3c'], [382, 218, '#9b59b6']]) { g.rect(x + 3, y, 4, 10, '#f5deb3'); g.rect(x, y - 6, 10, 6, c); g.rect(x + 2, y - 6, 2, 2, '#ffffff'); }
  for (const x of [80, 300, 420]) fern(g, x, 240, '#2e7d32', '#43a047');
}

function fern(g, x, y, c1, c2) {
  for (let i = 0; i < 4; i++) { g.rect(x + i * 8, y - 26 + (i % 2) * 6, 2, 26, c1); for (let k = 0; k < 4; k++) { g.rect(x + i * 8 - 6, y - 22 + k * 6 + (i % 2) * 6, 6, 2, c2); g.rect(x + i * 8 + 2, y - 22 + k * 6 + (i % 2) * 6, 6, 2, c2); } }
}

function desert(g, rng) {
  g.bands(-300, 88, ['#6b3fa0', '#8a4fa0', '#b5609a', '#dc7a86', '#f29a72', '#f8b968', '#fbd38a']);
  g.disc(80, 30, 34, '#ffd56b');
  g.disc(80, 30, 26, '#ffe59a');
  g.ridge((x) => 70 + Math.sin(x / 90) * 6, 100, '#c78a58');
  // pyramids
  for (const [cx, h, w] of [[-60, 52, 60], [10, 36, 40], [300, 44, 50]]) {
    g.tri(cx, 86 - h, 86, w, '#e0a65a');
    for (let y = 86 - h; y < 86; y += 2) {
      const half = ((y - (86 - h)) / h) * w;
      g.rect(cx, y, half, 2, '#b97d3e');
    }
  }
  g.ridge((x) => 80 + Math.sin(x / 60 + 1) * 7, 260, '#e9bf74');
  g.bands(92, 260, ['#edc77d', '#e9c077', '#e4b970', '#dfb26a', '#d9ab63', '#d3a45d']);
  for (let i = 0; i < 12; i++) {
    const x = X0 + rng() * SW, y = 100 + rng() * 140;
    g.rect(x, y - 18, 5, 20, '#3f8f5a');
    g.rect(x - 6, y - 12, 6, 3, '#3f8f5a');
    g.rect(x - 6, y - 18, 3, 8, '#3f8f5a');
    g.rect(x + 5, y - 8, 5, 3, '#3f8f5a');
    g.rect(x + 8, y - 14, 3, 8, '#3f8f5a');
  }
  for (let i = 0; i < 160; i++) g.rect(X0 + rng() * SW, 96 + rng() * 160, 2, 2, rng() < 0.5 ? '#f6d898' : '#c99a55');
  // distant mesa
  g.rect(180, 58, 70, 26, '#c4834f'); g.rect(186, 52, 54, 8, '#c4834f'); g.rect(180, 58, 70, 4, '#d99a63');
  // foreground: bleached skull and a big cactus
  g.disc(20, 222, 12, '#f2efe6'); g.rect(12, 220, 5, 5, '#5d4037'); g.rect(23, 220, 5, 5, '#5d4037'); g.rect(14, 230, 12, 4, '#f2efe6'); g.rect(-6, 216, 14, 4, '#f2efe6');
  g.rect(372, 160, 12, 70, '#3f8f5a'); g.rect(374, 160, 3, 70, '#5bb97a'); g.rect(356, 182, 16, 8, '#3f8f5a'); g.rect(356, 168, 8, 18, '#3f8f5a'); g.rect(384, 192, 14, 8, '#3f8f5a'); g.rect(392, 176, 8, 20, '#3f8f5a');
  rock(g, 330, 230, 12, '#c9a46b', '#a8834e');
}

function castle(g, rng) {
  g.bands(-300, 88, ['#07071a', '#0c0c24', '#12122e', '#191938', '#211f44', '#2a2650', '#332c5a']);
  for (let i = 0; i < 120; i++) g.rect(X0 + rng() * SW, -300 + rng() * 330, 2, 2, rng() < 0.7 ? '#ffffff' : '#9fd3ff');
  g.disc(-90, -70, 20, '#f4f1de');
  g.disc(-84, -76, 18, '#191938');
  // castle silhouette
  const wall = '#2c2a40', dark = '#201e30';
  g.rect(X0, 30, SW, 64, wall);
  for (let x = X0; x < X0 + SW; x += 16) g.rect(x, 24, 8, 6, wall);
  for (const tx of [-300, -150, 0, 260, 420, 560]) {
    g.rect(tx, -20, 44, 114, dark);
    for (let x = tx; x < tx + 44; x += 11) g.rect(x, -28, 6, 8, dark);
    g.tri(tx + 22, -70, -20, 26, '#3b2f5c');
    g.rect(tx + 17, 12, 10, 14, '#ffd27a'); // arched window
    g.rect(tx + 19, 8, 6, 4, '#ffd27a');
  }
  for (let i = 0; i < 18; i++) g.rect(X0 + rng() * SW, 40 + rng() * 40, 6, 8, rng() < 0.6 ? '#ffd27a' : '#14121f');
  g.bands(88, 260, ['#4a4a58', '#454552', '#40404c', '#3b3b46', '#363640', '#31313a']);
  for (let y = 92; y < 260; y += 14) {
    g.rect(X0, y, SW, 2, '#2f2f3a');
    for (let x = X0 + ((y / 14) % 2) * 20; x < X0 + SW; x += 40) g.rect(x, y, 2, 14, '#2f2f3a');
  }
  g.rect(X0, 88, SW, 4, '#5e5e6e');
  // foreground stone arches framing the hall
  for (const x of [-70, 440]) {
    g.rect(x, -40, 40, 300, '#262434'); g.rect(x + 4, -40, 4, 300, '#363349');
    for (let y = -40; y < 260; y += 20) g.rect(x, y, 40, 2, '#1c1a28');
  }
  g.rect(-30, -40, 470, 20, '#262434');
  for (let x = -30; x < 440; x += 20) g.rect(x, -22, 2, 2, '#363349');
  // banners on the far wall
  for (const x of [80, 300]) { g.rect(x, 30, 20, 40, '#8e2430'); g.rect(x, 30, 20, 4, '#d4ac0d'); g.rect(x + 6, 44, 8, 8, '#d4ac0d'); g.rect(x, 70, 8, 6, '#8e2430'); g.rect(x + 12, 70, 8, 6, '#8e2430'); }
}

const PAINTERS = [meadow, forest, desert, castle];

export function drawBackdrop(zone) {
  const c = document.createElement('canvas');
  c.width = SW / 2;
  c.height = SH / 2;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  PAINTERS[zone](painter(ctx), mulberry32(900 + zone));
  return c;
}

/** Light ambient motion on top of the painted scene. */
export function addAmbience(scene, zone) {
  const rnd = Phaser.Math.Between;
  if (zone === 0 || zone === 2) {
    // drifting clouds (meadow) / dust puffs (desert)
    const col = zone === 0 ? 0xffffff : 0xfff1d6;
    for (let i = 0; i < 6; i++) {
      const y = zone === 0 ? rnd(-90, 30) : rnd(-60, 20);
      const g = scene.add.graphics({ x: rnd(-400, 800), y }).setDepth(-5);
      g.fillStyle(col, zone === 0 ? 0.95 : 0.55);
      const w = rnd(30, 60);
      g.fillRect(0, 6, w, 8);
      g.fillRect(6, 0, w - 18, 8);
      g.fillRect(w * 0.4, -4, w * 0.35, 6);
      scene.tweens.add({ targets: g, x: g.x + 1200, duration: rnd(40000, 70000), repeat: -1, onRepeat: () => (g.x = -500) });
    }
  }
  if (zone === 0) {
    // birds gliding across the sky
    for (let i = 0; i < 3; i++) {
      const b = scene.add.graphics({ x: rnd(-300, 500), y: rnd(-90, -20) }).setDepth(-5);
      b.fillStyle(0x2d3436, 1).fillRect(-6, 0, 4, 2).fillRect(-2, 2, 4, 2).fillRect(2, 0, 4, 2);
      scene.tweens.add({ targets: b, x: b.x + 900, duration: rnd(18000, 26000), repeat: -1, onRepeat: () => (b.x = -400) });
      scene.tweens.add({ targets: b, scaleY: 0.4, duration: 260, yoyo: true, repeat: -1 });
    }
    // butterflies over the grass
    for (let i = 0; i < 4; i++) {
      const col = [0xff6b81, 0xfeca57, 0xffffff, 0x74b9ff][i];
      const f = scene.add.graphics({ x: rnd(0, 400), y: rnd(120, 200) }).setDepth(-3);
      f.fillStyle(col, 1).fillRect(-3, -2, 3, 3).fillRect(1, -2, 3, 3);
      scene.tweens.add({ targets: f, scaleX: 0.2, duration: 120, yoyo: true, repeat: -1 });
      scene.tweens.add({ targets: f, x: f.x + rnd(-60, 60), y: f.y + rnd(-20, 20), duration: rnd(2500, 4000), yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
  }
  if (zone === 1) {
    // drifting fog
    for (let i = 0; i < 4; i++) {
      const fog = scene.add.rectangle(rnd(-300, 500), rnd(50, 110), rnd(160, 260), rnd(10, 18), 0xd8f0e6, 0.12).setDepth(-4);
      scene.tweens.add({ targets: fog, x: fog.x + rnd(120, 200), alpha: 0.05, duration: rnd(7000, 11000), yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    for (let i = 0; i < 22; i++) {
      const f = scene.add.rectangle(rnd(-200, 600), rnd(20, 190), 2, 2, 0xf7f48b).setDepth(-4);
      scene.tweens.add({ targets: f, alpha: 0.1, y: f.y - rnd(4, 14), duration: rnd(900, 2200), yoyo: true, repeat: -1, delay: rnd(0, 1500) });
    }
  }
  if (zone === 2) {
    // vultures circling high up
    for (let i = 0; i < 2; i++) {
      const v = scene.add.graphics().setDepth(-5);
      v.fillStyle(0x3d2b1f, 1).fillRect(-7, 0, 5, 2).fillRect(-2, 2, 4, 2).fillRect(2, 0, 5, 2);
      const cx = 140 + i * 180, cy = -60 + i * 20, r = 40 + i * 12, o = { a: i * 3 };
      scene.tweens.add({ targets: o, a: o.a + Math.PI * 2, duration: 9000 + i * 2000, repeat: -1, onUpdate: () => v.setPosition(cx + Math.cos(o.a) * r, cy + Math.sin(o.a) * r * 0.35) });
    }
  }
  if (zone === 3) {
    // bats fluttering near the ceiling
    for (let i = 0; i < 3; i++) {
      const b = scene.add.graphics({ x: rnd(40, 360), y: rnd(-30, 20) }).setDepth(-4);
      b.fillStyle(0x14121f, 1).fillRect(-6, 0, 5, 3).fillRect(-1, 1, 3, 3).fillRect(2, 0, 5, 3);
      scene.tweens.add({ targets: b, scaleY: 0.3, duration: 140, yoyo: true, repeat: -1 });
      scene.tweens.add({ targets: b, x: b.x + rnd(-80, 80), y: b.y + rnd(-10, 25), duration: rnd(2000, 3200), yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    for (let i = 0; i < 24; i++) {
      const s = scene.add.rectangle(rnd(-300, 700), rnd(-280, 0), 2, 2, 0xffffff).setDepth(-4);
      scene.tweens.add({ targets: s, alpha: 0.15, duration: rnd(600, 1800), yoyo: true, repeat: -1, delay: rnd(0, 2000) });
    }
    for (const x of [40, 360]) {
      scene.add.rectangle(x, 70, 4, 14, 0x5d4037).setDepth(-4);
      const fl = scene.add.rectangle(x, 60, 6, 8, 0xffa94d).setDepth(-4);
      scene.tweens.add({ targets: fl, scaleY: 1.4, alpha: 0.75, duration: 140, yoyo: true, repeat: -1 });
    }
  }
}
