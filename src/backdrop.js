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

function coast(g, rng) {
  g.bands(-300, 70, ['#5cc6f5', '#6dd0f7', '#7fd8f8', '#93e0f9', '#a8e8fb', '#c0f0fc']);
  g.disc(-120, -60, 24, '#fff8d0'); g.disc(-120, -60, 17, '#ffe98a');
  // the sea with sparkles, a far island and a lighthouse
  g.ridge(() => 58, 92, '#2f9fd6');
  g.bands(58, 92, ['#3aa9df', '#34a0d6', '#2e96cc', '#2a8cc2']);
  for (let i = 0; i < 60; i++) g.rect(X0 + rng() * SW, 60 + rng() * 30, 6, 2, rng() < 0.5 ? '#bfeaff' : '#e8f8ff');
  g.ridge((x) => (x > 160 && x < 300 ? 52 - Math.sin(((x - 160) / 140) * Math.PI) * 14 : 200), 60, '#3e8a5c');
  g.rect(250, 22, 8, 26, '#f5f5f5'); g.rect(250, 30, 8, 4, '#e74c3c'); g.rect(250, 40, 8, 4, '#e74c3c'); g.rect(248, 18, 12, 4, '#2d3436'); g.rect(251, 14, 6, 4, '#ffe27a');
  // beach
  g.ridge((x) => 86 + Math.sin(x / 40) * 2, 260, '#f2e2b0');
  g.bands(88, 260, ['#f5e6b8', '#f2e2b0', '#eedcaa', '#e9d6a4', '#e4cf9c', '#dfc995']);
  g.ridge((x) => 88 + Math.sin(x / 40) * 2, 92, '#ffffff');
  for (let i = 0; i < 70; i++) g.rect(X0 + rng() * SW, 96 + rng() * 160, 2, 2, ['#ffb6c1', '#fff3e0', '#d9c08a'][i % 3]);
  // palms at the edges
  for (const x of [-40, 440]) {
    for (let y = 10; y < 96; y += 4) g.rect(x + Math.sin(y / 20) * 4, y, 6, 4, '#8d6e63');
    for (const [dx, dy, w] of [[-24, 6, 26], [6, 4, 26], [-18, -2, 20], [4, -4, 20]]) g.rect(x + dx, 6 + dy, w, 5, '#2e8b57');
  }
}

function frost(g, rng) {
  g.bands(-300, 88, ['#9cc9ef', '#a9d2f2', '#b7dbf5', '#c6e3f8', '#d4ebfa', '#e2f2fc', '#eef8fe']);
  // aurora ribbons
  for (let i = 0; i < 3; i++) for (let x = X0; x < X0 + SW; x += 8) g.rect(x, -150 + i * 22 + Math.sin(x / 60 + i) * 14, 8, 6, ['#a6f5d0', '#b6c8ff', '#d3a6ff'][i]);
  g.ridge((x) => 10 + Math.abs(((x + 400) % 220) - 110) * 0.6 + Math.sin(x / 11) * 2, 100, '#8aa9c9');
  g.ridge((x) => { const h = 10 + Math.abs(((x + 400) % 220) - 110) * 0.6; return h < 34 ? h : 200; }, 40, '#ffffff');
  g.ridge((x) => 50 + Math.sin(x / 60) * 9 + Math.sin(x / 19) * 3, 100, '#c9ddf0');
  for (let i = 0; i < 24; i++) {
    const x = -380 + i * 48 + rng() * 20, y = 60 + Math.sin(x / 60) * 9;
    g.tri(x + 6, y - 20, y + 4, 9, '#2e6b5a'); g.tri(x + 6, y - 20, y - 8, 5, '#ffffff');
  }
  g.ridge(() => 84, 260, '#eef6ff');
  g.bands(84, 260, ['#f2f8ff', '#eaf3fd', '#e2eefb', '#dbe9f8', '#d4e4f5', '#cddff2']);
  for (let i = 0; i < 160; i++) g.rect(X0 + rng() * SW, 90 + rng() * 170, 2, 2, rng() < 0.5 ? '#ffffff' : '#bcd2ea');
}

function ember(g, rng) {
  g.bands(-300, 88, ['#1c0a0a', '#2a0e0c', '#3a120e', '#4d1a10', '#652412', '#7d3014', '#953c16']);
  // the volcano, glowing at the top, with a lava river
  g.tri(200, -30, 90, 190, '#3b2626');
  g.tri(200, -30, 20, 40, '#5a3030');
  g.rect(178, -34, 44, 8, '#ff7a1a'); g.rect(186, -40, 28, 6, '#ffb21a');
  for (let y = -26; y < 88; y += 4) g.rect(196 + Math.sin(y / 9) * 10, y, 8, 4, y % 8 ? '#ff7a1a' : '#ffb21a');
  g.ridge((x) => 58 + Math.sin(x / 45) * 10 + Math.sin(x / 13) * 3, 100, '#2a1c1c');
  g.ridge(() => 84, 260, '#4a3a3a');
  g.bands(84, 260, ['#4f3d3d', '#4a3a3a', '#453636', '#403232', '#3b2e2e', '#362a2a']);
  for (let i = 0; i < 120; i++) g.rect(X0 + rng() * SW, 90 + rng() * 170, 2, 2, ['#6b3a2a', '#ff7b39', '#2e2222'][i % 3]);
  // obsidian spikes
  for (const x of [-60, 20, 380, 460]) g.tri(x, 30, 92, 12, '#1d1530');
}

function astral(g, rng) {
  g.bands(-300, 88, ['#07051a', '#0b0824', '#100c2e', '#161238', '#1d1843', '#251f50', '#2d265c']);
  for (let i = 0; i < 120; i++) g.rect(X0 + rng() * SW, -300 + rng() * 380, 2, 2, ['#ffffff', '#fff6b0', '#c9b8ff', '#9ad0ff'][i % 4]);
  // a ringed planet and a far moon
  g.disc(300, -90, 26, '#c79bff'); g.disc(296, -94, 20, '#d9b8ff');
  for (let x = 250; x < 352; x += 4) g.rect(x, -88 + (x - 300) * 0.12, 4, 3, '#f1d36b');
  g.disc(-150, -40, 10, '#e9e2ff');
  // floating bookshelves and the archive's arches
  for (const [x, y] of [[-120, 10], [60, -10], [480, 0]]) { g.rect(x, y, 40, 30, '#5b3a29'); for (let i = 0; i < 6; i++) g.rect(x + 3 + i * 6, y + 3, 4, 10, ['#e74c3c', '#3498db', '#f1c40f', '#9b59b6', '#2ecc71', '#e67e22'][i]); g.rect(x, y + 15, 40, 2, '#7a5039'); }
  for (const x of [-20, 140, 300]) { g.rect(x, 20, 10, 70, '#3a3380'); g.rect(x + 70, 20, 10, 70, '#3a3380'); g.rect(x, 14, 80, 8, '#4a43a0'); }
  g.ridge(() => 84, 260, '#221d4f');
  g.bands(84, 260, ['#2a2560', '#26215a', '#221d4f', '#1f1a48', '#1b1740', '#181439']);
  for (let i = 0; i < 90; i++) g.rect(X0 + rng() * SW, 90 + rng() * 170, 2, 2, ['#fff6b0', '#2a2560', '#c9b8ff'][i % 3]);
}


// ---------------------------------------------------------------- Act III: Cipher City

/** Neon District: a night street under glowing skyscrapers. */
function neon(g, rng) {
  g.bands(-300, 88, ['#07051a', '#0e0a2a', '#170f3a', '#22134a', '#2f1757', '#3d1a60', '#4a1d66']);
  for (let i = 0; i < 40; i++) g.rect(X0 + rng() * SW, -300 + rng() * 200, 2, 2, '#c9b8ff');
  // far towers, then near towers with lit windows and signs
  for (let x = X0; x < X0 + SW; x += 26 + rng() * 20) { const h = 60 + rng() * 120; g.rect(x, 88 - h, 24, h, '#1a1435'); }
  for (let x = X0 - 10; x < X0 + SW; x += 46 + rng() * 26) {
    const h = 90 + rng() * 150, w = 40 + rng() * 10;
    g.rect(x, 88 - h, w, h, '#120e26');
    for (let y = 92 - h; y < 80; y += 9) for (let wx = x + 4; wx < x + w - 6; wx += 8) if (rng() < 0.45) g.rect(wx, y, 4, 4, ['#ffe27a', '#3df2ff', '#ff3df2'][Math.floor(rng() * 3)]);
    if (rng() < 0.5) { const c = rng() < 0.5 ? '#ff3df2' : '#3df2ff'; g.rect(x + 6, 100 - h, w - 12, 10, c); g.rect(x + 8, 102 - h, w - 16, 6, '#1a1030'); }
  }
  // wet street with neon reflections
  g.bands(88, 260, ['#2a2d3a', '#262935', '#232531', '#20222d', '#1d1f29', '#1a1c25']);
  for (let i = 0; i < 70; i++) g.rect(X0 + rng() * SW, 92 + rng() * 160, 8 + rng() * 18, 2, ['#ff3df2', '#3df2ff', '#3a3d4a'][i % 3]);
  for (let x = X0; x < X0 + SW; x += 60) g.rect(x, 170, 30, 4, '#e8d35a');
  // foreground: a lamp post and a hydrant
  g.rect(-40, 120, 6, 120, '#4a4f5e'); g.rect(-50, 116, 26, 6, '#4a4f5e'); g.disc(-30, 124, 6, '#fff6c4');
  g.rect(400, 206, 14, 26, '#d63c2f'); g.rect(396, 210, 22, 6, '#d63c2f'); g.rect(402, 200, 10, 6, '#a02020');
}

/** Server Farm: aisles of humming racks with blinking lights and cables. */
function server(g, rng) {
  g.bands(-300, 88, ['#050b0b', '#071111', '#0a1717', '#0d1d1d', '#102323', '#132929']);
  for (let x = X0; x < X0 + SW; x += 54) {
    g.rect(x, -160, 46, 248, '#151b22'); g.rect(x + 3, -156, 40, 240, '#1e252e');
    for (let y = -150; y < 80; y += 10) {
      g.rect(x + 6, y, 34, 7, '#10151b');
      for (let k = 0; k < 4; k++) if (rng() < 0.6) g.rect(x + 9 + k * 4, y + 3, 2, 2, ['#7cff6b', '#3df2ff', '#ffe27a', '#ff4d4d'][Math.floor(rng() * 4)]);
    }
  }
  for (let i = 0; i < 10; i++) { const y = -200 + i * 22; g.rect(X0, y, SW, 3, i % 2 ? '#3df2ff22' : '#ff9f4322'); }
  // raised floor tiles
  g.bands(88, 260, ['#1c2a2a', '#1a2727', '#182424', '#162121', '#141e1e', '#121b1b']);
  for (let y = 96; y < 260; y += 22) g.rect(X0, y, SW, 2, '#24403c');
  for (let x = X0; x < X0 + SW; x += 44) g.rect(x, 88, 2, 172, '#24403c');
  // cables snaking across the front
  for (const [y, c] of [[226, '#3df2ff'], [236, '#ff9f43'], [244, '#7cff6b']]) for (let x = -80; x < 500; x += 6) g.rect(x, y + Math.round(Math.sin(x / 30) * 4), 6, 3, c);
}

/** Skyline Rooftops: sunset over the city, vents, antennae and a helipad. */
function skyline(g, rng) {
  g.bands(-300, 88, ['#2a1b4a', '#4a2560', '#7a3468', '#b2486a', '#e66a6a', '#ff9f7a', '#ffc58a']);
  g.disc(300, 40, 34, '#ffe9a8'); g.disc(300, 40, 28, '#fff3c4');
  for (let x = X0; x < X0 + SW; x += 22 + rng() * 18) { const h = 50 + rng() * 110; g.rect(x, 88 - h, 20, h, '#5a2a5a'); if (rng() < 0.3) g.rect(x + 9, 80 - h, 2, 10, '#5a2a5a'); }
  for (let x = X0; x < X0 + SW; x += 38 + rng() * 22) { const h = 30 + rng() * 60; g.rect(x, 88 - h, 34, h, '#3a1d42'); for (let y = 92 - h; y < 84; y += 8) if (rng() < 0.5) g.rect(x + 4 + (rng() * 22 | 0), y, 3, 3, '#ffd27a'); }
  // the rooftop: concrete with a painted helipad
  g.bands(88, 260, ['#8a929c', '#848c96', '#7e8690', '#78808a', '#727a84', '#6c747e']);
  g.disc(200, 180, 60, '#6a717b'); g.disc(200, 180, 54, '#7d8590');
  g.rect(186, 156, 6, 48, '#ffe27a'); g.rect(208, 156, 6, 48, '#ffe27a'); g.rect(186, 177, 28, 6, '#ffe27a');
  // vents and an antenna mast
  for (const x of [-50, 420]) { g.rect(x, 190, 40, 34, '#9aa3ad'); g.rect(x + 3, 193, 34, 28, '#c4ccd4'); for (let y = 197; y < 218; y += 5) g.rect(x + 6, y, 28, 2, '#6f7882'); }
  g.rect(40, 60, 4, 160, '#b0b8c2'); g.rect(28, 90, 28, 3, '#b0b8c2'); g.rect(32, 120, 20, 3, '#b0b8c2'); g.disc(42, 58, 4, '#ff4d4d');
}

/** The Mainframe: a digital void, a glowing grid floor and the core towering behind. */
function mainframe(g, rng) {
  g.bands(-300, 88, ['#02040c', '#040814', '#060c1e', '#081128', '#0b1632', '#0e1b3c']);
  // falling code
  for (let i = 0; i < 70; i++) { const x = X0 + rng() * SW, y = -300 + rng() * 320, n = 3 + rng() * 8; for (let k = 0; k < n; k++) g.rect(x, y + k * 6, 2, 4, k === n - 1 ? '#c8ffe0' : '#1f7a4a'); }
  // the core
  g.rect(176, -140, 48, 228, '#0b1024'); g.rect(184, -130, 32, 210, '#3df2ff'); g.rect(192, -120, 16, 190, '#e8feff');
  g.rect(168, -150, 64, 14, '#ff3df2'); g.rect(168, 74, 64, 14, '#ff3df2');
  for (const x of [-100, 60, 330, 490]) { g.rect(x, -40, 28, 128, '#0b1024'); g.rect(x + 6, -32, 16, 112, '#1d2d66'); for (let y = -28; y < 76; y += 12) g.rect(x + 10, y, 8, 4, rng() < 0.5 ? '#3df2ff' : '#ff3df2'); }
  // perspective grid floor
  g.bands(88, 260, ['#0d1430', '#0c122c', '#0b1028', '#0a0f24', '#090d20', '#080b1c']);
  for (let y = 92, step = 4; y < 260; y += step, step += 3) g.rect(X0, y, SW, 1, '#2a3f88');
  for (let i = -12; i <= 12; i++) for (let y = 90; y < 260; y += 4) g.rect(200 + i * (8 + (y - 88) * 0.55), y, 2, 2, '#2a3f88');
}

/** The Vault: a torch-lit crypt under the town, with a glowing rune seal and treasure in the dark. */
function vault(g, rng) {
  g.bands(-300, 88, ['#07060d', '#0b0914', '#100d1c', '#151124', '#1a152c', '#201a34']);
  // rough stone back wall
  for (let y = -300; y < 88; y += 16) for (let x = X0 + ((y / 16) % 2) * 14; x < X0 + SW; x += 28) {
    const c = rng() < 0.5 ? '#1d1830' : '#231d38';
    g.rect(x, y, 26, 14, c); g.rect(x, y, 26, 2, '#2c2545');
  }
  // the rune seal on the far wall
  g.disc(200, 20, 46, '#2a1f4d'); g.disc(200, 20, 40, '#1a1430'); g.disc(200, 20, 34, '#3d2c7a'); g.disc(200, 20, 30, '#150f28');
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.rect(200 + Math.cos(a) * 32 - 2, 20 + Math.sin(a) * 32 - 2, 4, 4, '#b48cff'); }
  g.tri(200, -2, 34, 18, '#7d5cff'); g.tri(200, 4, 30, 11, '#150f28'); g.rect(196, 14, 8, 8, '#d9c8ff');
  // pillars with chains and torches
  for (const x of [-180, 20, 360, 560]) {
    g.rect(x, -120, 34, 210, '#2a2340'); g.rect(x + 4, -120, 4, 210, '#3a3156'); g.rect(x - 4, 80, 42, 10, '#352d4d');
    for (let y = -110; y < 80; y += 22) g.rect(x, y, 34, 2, '#1d1830');
    g.rect(x + 13, 10, 8, 14, '#5d4037'); g.disc(x + 17, 2, 7, '#ff9f43'); g.disc(x + 17, 0, 4, '#ffe08a');
  }
  for (const x of [80, 300]) for (let y = -60; y < 40; y += 6) g.rect(x + (y % 12 ? 0 : 2), y, 4, 4, '#4a4458');
  // gold piles glinting in the dark
  for (const [cx, w] of [[-60, 40], [470, 52]]) { g.tri(cx, 62, 88, w / 2, '#b8860b'); g.tri(cx, 70, 88, w / 2 - 6, '#f1c40f'); for (let i = 0; i < 5; i++) g.rect(cx - w / 3 + rng() * w * 0.6, 68 + rng() * 16, 2, 2, '#fff6c4'); }
  // flagstone floor
  g.bands(88, 260, ['#2e2840', '#2a243b', '#262036', '#221c31', '#1e192c', '#1a1627']);
  for (let y = 92; y < 260; y += 16) {
    g.rect(X0, y, SW, 2, '#15111f');
    for (let x = X0 + ((y / 16) % 2) * 22; x < X0 + SW; x += 44) g.rect(x, y, 2, 16, '#15111f');
  }
  g.rect(X0, 88, SW, 4, '#3d3554');
  // stalactites
  for (let i = 0; i < 30; i++) { const x = X0 + rng() * SW; g.tri(x, -300, -200 + rng() * 120, 6 + rng() * 6, '#0f0c18'); }
}

const PAINTERS = [meadow, forest, desert, castle, coast, frost, ember, astral, neon, server, skyline, mainframe, vault];
export const VAULT_BACKDROP = 12;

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
  if (zone === 8) {
    // light neon rain
    for (let i = 0; i < 40; i++) {
      const d = scene.add.rectangle(rnd(-200, 600), rnd(-300, 200), 1, 6, i % 3 ? 0x8fb8ff : 0xff3df2, 0.5).setDepth(-2);
      scene.tweens.add({ targets: d, y: d.y + 320, duration: rnd(700, 1100), repeat: -1, delay: rnd(0, 1000) });
    }
  }
  if (zone === 9 || zone === 11) {
    // blinking status lights / falling code glyphs
    for (let i = 0; i < 28; i++) {
      const c = zone === 9 ? [0x7cff6b, 0x3df2ff, 0xffe27a, 0xff4d4d][i % 4] : 0x3df27a;
      const d = scene.add.rectangle(rnd(-200, 600), rnd(-200, 120), 2, zone === 9 ? 2 : 4, c).setDepth(-2);
      if (zone === 9) scene.tweens.add({ targets: d, alpha: 0.1, duration: rnd(200, 900), yoyo: true, repeat: -1, delay: rnd(0, 1500) });
      else scene.tweens.add({ targets: d, y: d.y + 220, alpha: 0, duration: rnd(1800, 3200), repeat: -1, delay: rnd(0, 2000) });
    }
  }
  if (zone === 10) {
    // a news drone and birds crossing the sunset
    for (let i = 0; i < 5; i++) {
      const b = scene.add.rectangle(rnd(-300, 0), rnd(-120, 0), 4, 2, 0x3a1d42).setDepth(-5);
      scene.tweens.add({ targets: b, x: b.x + 900, y: b.y + rnd(-30, 30), duration: rnd(9000, 16000), repeat: -1, delay: rnd(0, 6000) });
    }
  }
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
  if (zone === 4) {
    // gulls and gently rolling waves
    for (let i = 0; i < 3; i++) {
      const b = scene.add.graphics({ x: rnd(-300, 500), y: rnd(-90, -20) }).setDepth(-5);
      b.fillStyle(0xffffff, 1).fillRect(-6, 0, 4, 2).fillRect(-2, 2, 4, 2).fillRect(2, 0, 4, 2);
      scene.tweens.add({ targets: b, x: b.x + 900, duration: rnd(16000, 24000), repeat: -1, onRepeat: () => (b.x = -400) });
      scene.tweens.add({ targets: b, scaleY: 0.4, duration: 300, yoyo: true, repeat: -1 });
    }
    for (let i = 0; i < 5; i++) {
      const w = scene.add.rectangle(rnd(-300, 600), rnd(62, 84), rnd(30, 60), 2, 0xe8f8ff, 0.8).setDepth(-4);
      scene.tweens.add({ targets: w, x: w.x + rnd(30, 60), alpha: 0.1, duration: rnd(2000, 3500), yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
  }
  if (zone === 5) {
    // falling snow
    for (let i = 0; i < 40; i++) {
      const f = scene.add.rectangle(rnd(-200, 600), rnd(-200, 200), 2, 2, 0xffffff, 0.9).setDepth(-2);
      scene.tweens.add({ targets: f, y: f.y + 260, x: f.x + rnd(-30, 30), duration: rnd(5000, 9000), repeat: -1, delay: rnd(0, 4000), onRepeat: () => (f.y = -200) });
    }
  }
  if (zone === 12) {
    // motes drifting up from the rune seal, and flickering torchlight
    for (let i = 0; i < 26; i++) {
      const f = scene.add.rectangle(rnd(-100, 500), rnd(40, 200), 2, 2, i % 3 ? 0xb48cff : 0xffd27a).setDepth(-2);
      scene.tweens.add({ targets: f, y: f.y - rnd(60, 160), alpha: 0, duration: rnd(3000, 5500), repeat: -1, delay: rnd(0, 3000) });
    }
    for (const x of [-163, 37, 377, 577]) {
      const glow = scene.add.circle(x, 2, 22, 0xff9f43, 0.18).setDepth(-4);
      scene.tweens.add({ targets: glow, scale: 1.25, alpha: 0.08, duration: rnd(180, 320), yoyo: true, repeat: -1 });
    }
  }
  if (zone === 6) {
    // rising embers
    for (let i = 0; i < 30; i++) {
      const f = scene.add.rectangle(rnd(-200, 600), rnd(120, 240), 2, 2, i % 2 ? 0xff7a1a : 0xffb21a).setDepth(-2);
      scene.tweens.add({ targets: f, y: f.y - rnd(120, 220), x: f.x + rnd(-20, 20), alpha: 0, duration: rnd(2500, 4500), repeat: -1, delay: rnd(0, 3000) });
    }
  }
  if (zone === 7) {
    // twinkling stars and drifting pages
    for (let i = 0; i < 30; i++) {
      const s = scene.add.rectangle(rnd(-300, 700), rnd(-280, 60), 2, 2, 0xffffff).setDepth(-4);
      scene.tweens.add({ targets: s, alpha: 0.15, duration: rnd(600, 1800), yoyo: true, repeat: -1, delay: rnd(0, 2000) });
    }
    for (let i = 0; i < 5; i++) {
      const pg = scene.add.rectangle(rnd(-100, 500), rnd(0, 120), 6, 8, 0xf5f0dc).setDepth(-3);
      scene.tweens.add({ targets: pg, y: pg.y - rnd(20, 40), angle: rnd(-40, 40), duration: rnd(3000, 5000), yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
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
