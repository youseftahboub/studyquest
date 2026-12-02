// Registers procedurally drawn canvases as Phaser textures + animations.
import { drawTileset, drawCharacterSheet, drawEnemySheet, ENEMY_TYPES, BOSS_TYPES, NPC_LOOKS } from './art.js';

function addSheet(scene, key, canvas, fw, fh) {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const tex = scene.textures.addCanvas(key, canvas);
  const n = Math.floor(canvas.width / fw);
  for (let i = 0; i < n; i++) tex.add(i, 0, i * fw, 0, fw, fh);
  return tex;
}

function charAnims(scene, key) {
  for (let d = 0; d < 4; d++) {
    const k = `${key}-walk-${d}`;
    if (scene.anims.exists(k)) scene.anims.remove(k);
    scene.anims.create({ key: k, frames: [1, 0, 2, 0].map((f) => ({ key, frame: d * 3 + f })), frameRate: 8, repeat: -1 });
  }
}

export function buildStaticTextures(scene) {
  if (scene.textures.exists('tiles')) return;
  scene.textures.addCanvas('tiles', drawTileset());
  for (const [id, look] of Object.entries(NPC_LOOKS)) {
    addSheet(scene, `npc-${id}`, drawCharacterSheet(look), 16, 16);
  }
  for (const key of Object.keys(ENEMY_TYPES)) {
    addSheet(scene, `enemy-${key}`, drawEnemySheet(key), 16, 16);
    scene.anims.create({ key: `enemy-${key}-idle`, frames: [0, 1].map((f) => ({ key: `enemy-${key}`, frame: f })), frameRate: 3, repeat: -1 });
  }
  for (const key of Object.keys(BOSS_TYPES)) {
    addSheet(scene, `boss-${key}`, drawEnemySheet(key, true), 16, 20);
    scene.anims.create({ key: `boss-${key}-idle`, frames: [0, 1].map((f) => ({ key: `boss-${key}`, frame: f })), frameRate: 2, repeat: -1 });
  }
}

export function buildCharTexture(scene, key, look) {
  addSheet(scene, key, drawCharacterSheet(look), 16, 16);
  charAnims(scene, key);
}

export function buildPlayerTexture(scene, look) {
  addSheet(scene, 'player', drawCharacterSheet(look), 16, 16);
  charAnims(scene, 'player');
}
