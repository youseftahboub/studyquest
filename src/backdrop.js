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
  if (zone === 1) {
    for (let i = 0; i < 22; i++) {
      const f = scene.add.rectangle(rnd(-200, 600), rnd(20, 190), 2, 2, 0xf7f48b).setDepth(-4);
      scene.tweens.add({ targets: f, alpha: 0.1, y: f.y - rnd(4, 14), duration: rnd(900, 2200), yoyo: true, repeat: -1, delay: rnd(0, 1500) });
    }
  }
  if (zone === 3) {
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
