// Registers procedurally drawn canvases as Phaser textures + animations.
import { drawTileset, drawCharacterSheet, drawEnemySheet, drawHeroSheet, ENEMY_TYPES, BOSS_TYPES, NPC_LOOKS, CHAR_W, CHAR_H, HERO_W, HERO_H, frameOf } from './art.js';

function addSheet(scene, key, canvas, fw, fh) {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const tex = scene.textures.addCanvas(key, canvas);
  const n = Math.floor(canvas.width / fw);
  for (let i = 0; i < n; i++) tex.add(i, 0, i * fw, 0, fw, fh);
  return tex;
}

function charAnims(scene, key) {
  const make = (k, frames, frameRate) => {
    if (scene.anims.exists(k)) scene.anims.remove(k);
    scene.anims.create({ key: k, frames, frameRate, repeat: -1 });
  };
  for (let d = 0; d < 4; d++) {
    // 4-step walk with a bounce on the passing steps
    make(`${key}-walk-${d}`, [2, 3, 4, 5].map((f) => ({ key, frame: frameOf(d, f) })), 9);
    // idle: slow breathing with an occasional blink
    make(`${key}-idle-${d}`, [0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 6, 0, 1, 1].map((f) => ({ key, frame: frameOf(d, f) })), 4);
  }
}

export function buildStaticTextures(scene) {
  if (scene.textures.exists('tiles')) return;
  scene.textures.addCanvas('tiles', drawTileset());
  for (const [id, look] of Object.entries(NPC_LOOKS)) {
    addSheet(scene, `npc-${id}`, drawCharacterSheet(look), CHAR_W, CHAR_H);
    charAnims(scene, `npc-${id}`);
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
  addSheet(scene, key, drawCharacterSheet(look), CHAR_W, CHAR_H);
  charAnims(scene, key);
}

/** The big battle version of the hero (poses: 0 idle, 1 breathe, 2 attack, 3 hurt, 4 victory). */
export function buildHeroTexture(scene, look, weaponTier = 0) {
  addSheet(scene, 'hero-battle', drawHeroSheet(look, weaponTier), HERO_W, HERO_H);
  if (scene.anims.exists('hero-idle')) scene.anims.remove('hero-idle');
  scene.anims.create({ key: 'hero-idle', frames: [0, 0, 1, 1].map((f) => ({ key: 'hero-battle', frame: f })), frameRate: 3, repeat: -1 });
}

let playerVersion = 0;
/**
 * Builds the hero's sprite sheet under a fresh key and returns it. A new key each time means a
 * sprite still showing the old look never points at a deleted texture (that crashed the renderer).
 */
export function buildPlayerTexture(scene, look) {
  const key = `player${++playerVersion}`;
  addSheet(scene, key, drawCharacterSheet(look), CHAR_W, CHAR_H);
  charAnims(scene, key);
  return key;
}

/** Removes an old hero sheet and its animations once nothing uses it. */
export function dropPlayerTexture(scene, key) {
  if (!key) return;
  for (let d = 0; d < 4; d++) for (const a of ['walk', 'idle']) if (scene.anims.exists(`${key}-${a}-${d}`)) scene.anims.remove(`${key}-${a}-${d}`);
  if (scene.textures.exists(key)) scene.textures.remove(key);
}
