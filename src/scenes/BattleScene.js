import Phaser from 'phaser';
import { FLYING, ENEMY_TYPES, BOSS_TYPES, enemyKind, drawPortrait, moodFor, WEAPON_KINDS, weaponColors, HERO_W, HERO_H } from '../art.js';
import { audio } from '../audio.js';
import { ZONES } from '../world.js';
import { drawBackdrop, addAmbience, BACKDROP, VAULT_BACKDROP } from '../backdrop.js';
import { derivedStats, gainXp, STAT_POINTS_PER_LEVEL, areaCaps } from '../state.js';
import { makeQuestion, recordAnswer, checkTyped, needsFixMessage } from '../quiz.js';
import { vaultScale, vaultFloor, VAULT_FLOORS } from '../vault.js';
import { known, learnedBetween, MAX_FOCUS } from '../abilities.js';
import { ENEMY_DROPS, BOSS_DROPS, MATERIALS, TRINKETS, addMaterial, hasBuff } from '../items.js';
import { updateHud, toast, wipe } from '../ui.js';
import { escapeHtml as esc, rand, randInt } from '../util.js';

/** Question text with any ____ shown as a clear, spaced-out blank instead of an underscore run that blends into the words. */
// keep the last few words together so a line never ends with one stranded word ("This is:")
const noOrphan = (h) => h.replace(/ ([^\s<>]{1,12}) ([^\s<>]{1,12})$/, '&nbsp;$1&nbsp;$2');
const qtext = (t) => noOrphan(esc(t).replace(/\s*_{2,}\s*/g, ' <span class="blank" aria-label="blank"></span> ').trim());
import { buildHeroTexture } from '../textures.js';

const GW = 400, GH = 240;
const DUO_CHANCE = [0.15, 0.22, 0.28, 0.35, 0.3, 0.33, 0.36, 0.4, 0.38, 0.41, 0.44, 0.48]; // how often two monsters team up, by area (more often deeper in)
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// Each area's monsters have fixed strength, tuned for its level band
// (Meadow 1-5, Forest 5-10, Desert 10-15, Castle 15-20): about 3-5 correct answers per fight.
// Coming back later with a stronger hero means easy wins, by design.
const ZONE_STATS = [
  { hp: 20, atk: 4, def: 1, xp: 8, perAnswer: 3 },
  { hp: 46, atk: 9, def: 3, xp: 18, perAnswer: 5 },
  { hp: 95, atk: 14, def: 5, xp: 30, perAnswer: 7 },
  { hp: 140, atk: 19, def: 7, xp: 45, perAnswer: 9 },
  // Act II (Coral Coast 20-25, Frostpeak 25-30, Ember Caldera 30-35, Astral Archive 35-40)
  { hp: 190, atk: 26, def: 9, xp: 62, perAnswer: 11 },
  { hp: 245, atk: 32, def: 11, xp: 80, perAnswer: 13 },
  { hp: 305, atk: 39, def: 13, xp: 100, perAnswer: 15 },
  { hp: 370, atk: 46, def: 15, xp: 122, perAnswer: 17 },
  // Act III (Neon District 40-45, Server Farm 45-50, Skyline 50-55, Mainframe 55-60)
  { hp: 440, atk: 54, def: 17, xp: 146, perAnswer: 19 },
  { hp: 520, atk: 62, def: 19, xp: 172, perAnswer: 21 },
  { hp: 605, atk: 71, def: 21, xp: 200, perAnswer: 23 },
  { hp: 700, atk: 80, def: 23, xp: 232, perAnswer: 25 },
];

function enemyStats(zone, boss) {
  const v = () => rand(0.92, 1.12);
  const z = ZONE_STATS[zone];
  const s = {
    maxHp: Math.round(z.hp * v()),
    atk: Math.round(z.atk * v()),
    def: z.def,
    xp: z.xp,
    gold: randInt(3, 6) + zone * 6,
  };
  if (boss) {
    s.maxHp = Math.round(s.maxHp * 2.4);
    s.atk = Math.round(s.atk * 1.25);
    s.def += 1;
    s.xp *= 6;
    s.gold *= 5;
  }
  s.hp = s.maxHp;
  return s;
}

export default class BattleScene extends Phaser.Scene {
  constructor() {
    super('Battle');
  }

  // The animation and damage code talks about "the enemy"; with two monsters that means the current one.
  get enemy() { return this.cur.stats; }
  get enemySprite() { return this.cur.sprite; }
  get enemyBase() { return this.cur.base; }
  get enemyShadow() { return this.cur.shadow; }
  get enemyName() { return this.cur.name; }
  get alive() { return this.foes.filter((f) => f.stats.hp > 0); }
  get duo() { return this.foes.length > 1; }

  /** Runs fn with `foe` as the current monster, then goes back to your target. */
  async as(foe, fn) {
    this.cur = foe;
    try { return await fn(); } finally { this.cur = this.target.stats.hp > 0 ? this.target : this.alive[0] || this.target; }
  }

  setTarget(foe) {
    if (!foe || foe.stats.hp <= 0) return;
    this.target = foe;
    if (!this.resolving) this.cur = foe; // mid-hit, the swing finishes on the monster it started on
    this.hudEl?.querySelectorAll('.bh-enemy').forEach((el) => el.classList.toggle('targeted', this.duo && Number(el.dataset.foe) === foe.i));
    if (this.marker) {
      this.marker.setVisible(this.duo && !this.ended);
      this.tweens.killTweensOf(this.marker);
      const top = foe.base.y - foe.top - 10;
      this.marker.setPosition(foe.base.x, top);
      this.tweens.add({ targets: this.marker, y: top - 4, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
  }

  create(data) {
    this.app = this.registry.get('app');
    this.save = this.app.save;
    this.info = data;
    this.zone = ZONES[data.zone];
    this.practice = !!data.practice;
    this.vault = data.vault || null;
    // Sometimes two monsters team up (never for guardians or practice). Each is a bit weaker, and both attack.
    const duo = !data.boss && !data.practice && (data.duo ?? Math.random() < DUO_CHANCE[data.zone]);
    // Guardians bring two minions from their area.
    const zoneMobs = ZONES[data.zone].enemies;
    const types = data.boss ? [data.type, zoneMobs[0], zoneMobs[1] || zoneMobs[0]] : duo ? [data.type, pick(zoneMobs)] : [data.type];
    this.foes = types.map((type, i) => {
      const isBoss = data.boss && i === 0;
      const stats = enemyStats(data.zone, isBoss);
      if (data.practice) Object.assign(stats, { maxHp: 12, hp: 12, atk: 2, xp: 4, gold: 0 });
      if (duo) { stats.maxHp = stats.hp = Math.round(stats.maxHp * 0.7); stats.atk = Math.max(1, Math.round(stats.atk * 0.65)); stats.xp = Math.round(stats.xp * 0.75); stats.gold = Math.round(stats.gold * 0.75); }
      if (data.boss && !isBoss) { stats.xp = Math.round(stats.xp * 0.8); stats.gold = Math.round(stats.gold * 0.8); }
      const name = data.practice ? 'Training Slime' : isBoss ? BOSS_TYPES[type].name : ENEMY_TYPES[type].name;
      return { i, type, stats, name, isBoss, idleTweens: [], idleTimers: [], idleOn: false };
    });
    if (this.vault) {
      const k = vaultScale(this.vault.floor);
      for (const f of this.foes) { f.stats.maxHp = f.stats.hp = Math.round(f.stats.maxHp * k.hp); f.stats.atk = Math.round(f.stats.atk * k.atk); f.stats.gold = Math.round(f.stats.gold * k.gold); }
    }
    // a guardian's minions are half as tough and half as strong as the guardian itself
    if (data.boss) for (const m of this.foes.slice(1)) {
      const g = this.foes[0].stats;
      m.stats.maxHp = m.stats.hp = Math.round(g.maxHp * 0.5);
      m.stats.atk = Math.max(1, Math.round(g.atk * 0.5));
      m.stats.def = g.def;
      if (this.vault) m.stats.gold = Math.round(m.stats.gold * vaultScale(this.vault.floor).gold);
    }
    const seenNames = {};
    // two of the same monster: call them A and B (count first, so renaming the first doesn't hide the twin)
    const counts = {};
    for (const f of this.foes) counts[f.name] = (counts[f.name] || 0) + 1;
    for (const f of this.foes) if (counts[f.name] > 1) { const base = f.name; seenNames[base] = (seenNames[base] || 0) + 1; f.name = `${base} ${'ABC'[seenNames[base] - 1]}`; }
    this.cur = this.foes[0]; // the monster you're aiming at (and whichever one is acting)
    this.target = this.foes[0];
    this.startHp = this.save.hp;
    this.shielded = false;
    this.focus = hasBuff(this.save, 'cape') ? 1 : 0; // Mossweave Cape
    this.recent = [];
    this.ended = false;

    audio.play(data.boss ? 'boss' : 'battle');
    this.drawStage();
    this.buildPanel();
    const fit = () => {
      const { width, height } = this.scale.gameSize;
      const cam = this.cameras.main;
      // Show from a bit above the horizon down to the player's platform, so the landscape reads.
      const top = -40, bottom = 172;
      if (height > width) {
        const vh = Math.round(height * 0.4); // portrait: stage band on top, question panel below
        cam.setViewport(0, 0, width, vh).setZoom(Math.min(width / GW, vh / (bottom - top)));
        cam.centerOn(GW / 2, (top + bottom) / 2);
      } else {
        // landscape: the panel covers the bottom ~45%, so fit the stage into the top part
        cam.setViewport(0, 0, width, height).setZoom(Math.min(width / GW, (height * 0.5) / (bottom - top)));
        cam.centerOn(GW / 2, top + height / 2 / cam.zoom);
      }
    };
    fit();
    this.scale.on('resize', fit);
    this.events.once('shutdown', () => this.scale.off('resize', fit));
    this.events.once('shutdown', () => this.cleanup());
    this.run().catch((e) => console.error(e));
  }

  // ------------------------------------------------------------- visuals

  drawStage() {
    // The landscape of the region you're fighting in
    const zid = this.vault ? VAULT_BACKDROP : this.info.zone;
    const bgKey = `backdrop-${zid}`;
    if (!this.textures.exists(bgKey)) this.textures.addCanvas(bgKey, drawBackdrop(zid));
    this.add.image(BACKDROP.x, BACKDROP.y, bgKey).setOrigin(0).setScale(2).setDepth(-10);
    addAmbience(this, zid);
    const pad = [[0x7fd06a, 0x4e9a3c], [0x3f8a4a, 0x24552c], [0xf3d08c, 0xc99a55], [0x6b6b7b, 0x3d3d4a], [0xf6e7b8, 0xc9b27a], [0xf2f8ff, 0xa9c6e3], [0x5a4646, 0x2e2222], [0x3a3380, 0x1f1a50],
      [0x5a5e70, 0x2e3140], [0x2f4a48, 0x16302c], [0x9aa3ad, 0x5b636d], [0x1d2d66, 0x0b1024], [0x4a4266, 0x2a2440]][zid];
    const platform = (cx, cy, w, h) => {
      const g = this.add.graphics();
      g.fillStyle(0x000000, 0.22).fillEllipse(cx, cy + 5, w - 6, h - 4);
      g.fillStyle(pad[1], 1).fillEllipse(cx, cy + 2, w, h + 4);
      g.fillStyle(pad[0], 1).fillEllipse(cx, cy, w - 10, h - 2);
      return g;
    };

    const duoPos = [[248, 2.9], [334, 2.9]];
    const bossPos = [[290, 2.6], [216, 2.1], [358, 2.1]]; // guardian in the middle, a minion either side
    for (const f of this.foes) {
      const key = f.isBoss ? `boss-${f.type}` : `enemy-${f.type}`;
      const [bx, sc] = this.foes.length === 3 ? bossPos[f.i] : this.duo ? duoPos[f.i] : [285, this.info.boss ? 3 : 3.5];
      f.base = { x: bx, y: 70, scale: sc };
      f.flies = FLYING.has(f.type);
      f.kind = enemyKind(f.type, f.isBoss);
      f.sprite = this.add.sprite(bx, 70, key, 0).setScale(sc);
      f.sprite.play(`${key}-idle`);
      // Stand the monster on its platform: line its lowest painted pixel up with the pad's surface.
      const fr = this.textures.getFrame(key, 0), fh = fr.height;
      let low = fh - 1, high = 0;
      scan: for (let y = fh - 1; y >= 0; y--) for (let x = 0; x < fr.width; x++) {
        if (this.textures.getPixelAlpha(x, y, key, 0) > 0) { low = y; break scan; }
      }
      scan2: for (let y = 0; y < fh; y++) for (let x = 0; x < fr.width; x++) {
        if (this.textures.getPixelAlpha(x, y, key, 0) > 0) { high = y; break scan2; }
      }
      const groundY = 101, lift = f.flies ? 16 : 0;
      f.base.y = groundY - lift - (low + 1 - fh / 2) * sc;
      f.top = (fh / 2 - high) * sc; // how far the sprite reaches above its centre
      f.sprite.y = f.base.y;
      f.shadow = this.add.ellipse(bx, 100, f.isBoss ? 70 : this.duo ? 44 : 60, 12, 0x000000, 0.25);
      f.sprite.setInteractive({ useHandCursor: true }).on('pointerdown', () => this.duo && this.setTarget(f));
    }
    // The hero, drawn large and facing the monster, holding the weapon from the shop.
    buildHeroTexture(this, this.save.look, this.save.gear?.weapon || 0);
    this.playerBase = { x: 114, y: 104, scale: 1.7 };
    this.playerSprite = this.add.sprite(this.playerBase.x, this.playerBase.y, 'hero-battle', 0).setScale(this.playerBase.scale);
    this.playerSprite.play('hero-idle');
    // Both sides slide in from off-screen.
    this.marker = this.add.triangle(0, 0, 0, 0, 10, 0, 5, 7, 0xf7d794).setStrokeStyle(1, 0x1b1b2a).setVisible(false).setDepth(40);
    this.enemySide = this.add.container(0, 0, [platform(this.foes.length === 3 ? 293 : this.duo ? 291 : 285, 99, this.foes.length === 3 ? 230 : this.duo ? 196 : 134, 22), ...this.foes.flatMap((f) => [f.shadow, f.sprite]), this.marker]);
    this.playerSide = this.add.container(0, 0, [platform(110, 149, 144, 24), this.playerSprite]);
    this.enemySide.x = 420;
    this.playerSide.x = -420;
    this.shieldBubble = this.add.circle(this.playerBase.x - 4, this.playerBase.y + 4, 44, 0x74b9ff, 0.22).setStrokeStyle(2, 0xbfe3ff, 0.9).setVisible(false);
    this.playerSide.add(this.shieldBubble);

    // Name/HP/Focus boxes live in the page (crisp text at any zoom), not on the canvas.
    const hud = document.createElement('div');
    hud.id = 'battle-hud';
    // Each side's box sits above that side: hero on the left, monster on the right.
    hud.innerHTML = `<div class="bh-box bh-player kh-battle kh"><div class="kh-ring"><canvas class="hud-face bh-face" width="32" height="32"></canvas></div>
        <div class="kh-info"><div class="bh-name"></div><div class="bar hp"><i></i><span></span></div><div class="bh-focus"></div></div></div>
      <button class="bh-pause" title="Pause (Esc)" aria-label="Pause"><i></i><i></i></button>
      <div class="bh-foes">${this.foes.map((f) => `<div class="bh-box bh-enemy kh-battle kh kh-foe${this.info.boss && !f.isBoss ? ' minion' : ''}" data-foe="${f.i}"><div class="kh-info"><div class="bh-name"></div><div class="bar hp"><i></i><span></span></div></div>
        <div class="kh-ring"><canvas class="hud-face bh-foe-face" width="48" height="48"></canvas></div></div>`).join('')}</div>`;
    document.getElementById('ui').appendChild(hud);
    this.hudEl = hud;
    for (const f of this.foes) this.as(f, () => this.paintFoeFace(hud.querySelector(`[data-foe="${f.i}"] .bh-foe-face`)));
    hud.classList.toggle('duo', this.duo);
    hud.classList.toggle('trio', this.foes.length > 2);
    hud.querySelectorAll('.bh-enemy').forEach((el) => el.addEventListener('click', () => this.duo && this.setTarget(this.foes[Number(el.dataset.foe)])));
    hud.querySelector('.bh-pause').onclick = () => this.togglePause();
    // switching tabs or apps mid-fight pauses too (and the open question gets swapped on resume)
    this.onHidden = () => { if (document.hidden && !this.ended) this.pause(); };
    document.addEventListener('visibilitychange', this.onHidden);
    this.refreshBars();
  }

  refreshBars() {
    const st = derivedStats(this.save);
    const set = (box, name, hp, max, kh = false) => {
      const f = Math.max(0, hp) / max;
      box.querySelector('.bh-name').textContent = name;
      const i = box.querySelector('i');
      i.style.width = `${f * 100}%`;
      if (kh) {
        // your side: HP ring around a face that reacts to how the fight is going
        box.style.setProperty('--hp', f * 100);
        box.classList.toggle('warn', f < 0.4);
        box.classList.toggle('danger', f < 0.15);
        const mood = moodFor(hp, max), face = box.querySelector('.bh-face');
        const key = JSON.stringify(this.save.look) + mood;
        if (face.dataset.k !== key) { face.dataset.k = key; const x = face.getContext('2d'); x.imageSmoothingEnabled = false; x.clearRect(0, 0, 32, 32); x.drawImage(drawPortrait(this.save.look, mood), 0, 0); }
      } else { box.style.setProperty('--hp', f * 100); box.classList.toggle('warn', f < 0.4); box.classList.toggle('danger', f < 0.15); }
      box.querySelector('span').textContent = `HP ${Math.max(0, hp)}/${max}`;
    };
    if (!this.hudEl) return;
    for (const f of this.foes) {
      const box = this.hudEl.querySelector(`[data-foe="${f.i}"]`);
      set(box, f.name, f.stats.hp, f.stats.maxHp);
      box.classList.toggle('down', f.stats.hp <= 0);
    }
    set(this.hudEl.querySelector('.bh-player'), `${this.save.name}  Lv ${this.save.level}`, this.save.hp, st.maxHp, true);
    this.hudEl.querySelector('.bh-focus').textContent = `Focus ${'◆'.repeat(this.focus)}${'◇'.repeat(MAX_FOCUS - this.focus)}${this.shielded ? '  ' : ''}`;
    updateHud(this.app);
  }

  floatText(x, y, text, color) {
    const t = this.add.text(x, y, text, { fontFamily: 'system-ui, sans-serif', fontSize: '16px', fontStyle: 'bold', color, stroke: '#1b1b2a', strokeThickness: 4 })
      .setOrigin(0.5).setResolution(Math.ceil(this.cameras.main.zoom * (window.devicePixelRatio || 1)) + 1);
    t.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.tweens.add({ targets: t, y: y - 28, alpha: 0, duration: 900, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
  }

  tween(cfg) {
    return new Promise((resolve) => this.tweens.add({ ...cfg, onComplete: resolve }));
  }

  wait(ms) {
    return new Promise((r) => this.time.delayedCall(ms, r));
  }

  // ------------------------------------------------------------- animation kit

  /** Both sides slide in, the monster lands with a squash, then idles. */
  async entrance() {
    wipe('out');
    this.tweens.add({ targets: this.playerSide, x: 0, duration: 520, ease: 'Cubic.easeOut' });
    await this.tween({ targets: this.enemySide, x: 0, duration: 560, ease: 'Cubic.easeOut' });
    await Promise.all(this.foes.map((f) => this.tween({ targets: f.sprite, scaleY: f.base.scale * 0.8, scaleX: f.base.scale * 1.15, duration: 90, yoyo: true })));
    for (const f of this.foes) this.startIdle(f);
    this.setTarget(this.foes[0]);
  }

  startIdle(foe = this.cur) {
    if (foe.stats.hp <= 0) return;
    const e = foe.sprite, b = foe.base, sh = foe.shadow;
    this.stopIdle(foe);
    const kind = { jelly: 'wraith', imp: 'bat', owl: 'bat', crab: 'skeleton' }[foe.kind] || foe.kind;
    const loop = (cfg) => { const t = this.tweens.add({ repeat: -1, ...cfg }); foe.idleTweens.push(t); return t; };
    const every = (ms, fn) => foe.idleTimers.push(this.time.addEvent({ delay: ms, loop: true, callback: fn }));
    if (kind === 'bat') {
      // flutters around in a lazy figure-eight
      loop({ targets: e, x: b.x + 14, duration: 1400, yoyo: true, ease: 'Sine.easeInOut' });
      loop({ targets: e, y: b.y - 8, duration: 700, yoyo: true, ease: 'Sine.easeInOut' });
      loop({ targets: sh, x: b.x + 14, scaleX: 0.75, duration: 1400, yoyo: true, ease: 'Sine.easeInOut' });
    } else if (kind === 'wraith') {
      // drifts and flickers like a heat haze
      loop({ targets: e, y: b.y - 6, duration: 1300, yoyo: true, ease: 'Sine.easeInOut' });
      loop({ targets: e, x: b.x - 6, duration: 2100, yoyo: true, ease: 'Sine.easeInOut' });
      loop({ targets: e, alpha: 0.78, duration: 520, yoyo: true, ease: 'Sine.easeInOut' });
      loop({ targets: sh, x: b.x - 6, scaleX: 0.8, duration: 2100, yoyo: true, ease: 'Sine.easeInOut' });
    } else if (kind === 'slime') {
      // every so often it hops and lands with a splat
      every(2300, () => {
        if (!foe.idleOn) return;
        this.tweens.chain({ targets: e, tweens: [
          { y: b.y - 14, scaleX: b.scale * 0.92, scaleY: b.scale * 1.1, duration: 220, ease: 'Quad.easeOut' },
          { y: b.y, scaleX: b.scale, scaleY: b.scale, duration: 200, ease: 'Quad.easeIn' },
          { scaleX: b.scale * 1.15, scaleY: b.scale * 0.85, y: b.y + 3, duration: 90, yoyo: true },
        ] });
        this.tweens.add({ targets: sh, scaleX: 0.7, duration: 220, yoyo: true, ease: 'Quad.easeOut' });
      });
    } else if (kind === 'shroom') {
      // waddles side to side and puffs spores from its cap
      loop({ targets: [e, sh], x: '+=10', duration: 1000, yoyo: true, ease: 'Sine.easeInOut' });
      loop({ targets: e, angle: { from: -4, to: 4 }, duration: 500, yoyo: true, ease: 'Sine.easeInOut' });
      every(1700, () => {
        if (!foe.idleOn) return;
        const col = foe.isBoss ? 0xd7bde2 : 0xf5deb3;
        for (let i = 0; i < 6; i++) {
          const d = this.add.circle(e.x + Phaser.Math.Between(-18, 18), e.y - 20, Phaser.Math.Between(1, 2), col, 0.9);
          this.enemySide.add(d);
          this.tweens.add({ targets: d, y: d.y - Phaser.Math.Between(16, 30), x: d.x + Phaser.Math.Between(-10, 10), alpha: 0, duration: Phaser.Math.Between(900, 1400), ease: 'Sine.easeOut', onComplete: () => d.destroy() });
        }
      });
    } else if (kind === 'skeleton') {
      // shuffles forward and back with a rattle on each step
      every(1400, () => {
        if (!foe.idleOn) return;
        const dir = (foe.skStep = -(foe.skStep || 1));
        this.tweens.chain({ targets: e, tweens: [
          { x: b.x + dir * 8, y: b.y - 4, duration: 160, ease: 'Quad.easeOut' },
          { y: b.y, duration: 120, ease: 'Quad.easeIn' },
          { angle: 3, duration: 50, yoyo: true, repeat: 2 },
        ] });
        this.tweens.add({ targets: sh, x: b.x + dir * 8, duration: 280 });
      });
    } else {
      loop({ targets: e, scaleY: b.scale * 0.92, scaleX: b.scale * 1.06, y: b.y + 2, duration: 650, yoyo: true, ease: 'Sine.easeInOut' });
    }
    foe.idleOn = true;
  }

  stopIdle(foe = this.cur) {
    foe.idleOn = false;
    for (const t of foe.idleTweens) t.stop();
    for (const t of foe.idleTimers) t.remove();
    foe.idleTweens = []; foe.idleTimers = [];
    const e = foe.sprite, b = foe.base;
    this.tweens.killTweensOf(e); this.tweens.killTweensOf(foe.shadow);
    e.setPosition(b.x, b.y).setScale(b.scale).setAngle(0).setAlpha(1);
    foe.shadow.setPosition(b.x, 100).setScale(1);
  }


  /** Little squares flying out from a point. */
  burst(x, y, colors, n = 10, speed = 40, life = 420) {
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n + Math.random() * 0.5;
      const sz = Phaser.Math.Between(2, 4);
      const r = this.add.rectangle(x, y, sz, sz, colors[i % colors.length]).setDepth(30);
      const d = speed * (0.6 + Math.random() * 0.6);
      this.tweens.add({ targets: r, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d + 8, alpha: 0, angle: 180, duration: life, ease: 'Cubic.easeOut', onComplete: () => r.destroy() });
    }
  }

  /** A crescent slash across the target. */
  slash(x, y, color = 0xffffff, big = false) {
    const g = this.add.graphics({ x, y }).setDepth(31);
    g.lineStyle(big ? 6 : 4, color, 1);
    g.beginPath();
    g.arc(0, 0, big ? 30 : 24, Phaser.Math.DegToRad(-120), Phaser.Math.DegToRad(20));
    g.strokePath();
    g.setAngle(-30).setScale(0.6);
    this.tweens.add({ targets: g, angle: 40, scale: 1.15, alpha: 0, duration: 260, ease: 'Cubic.easeOut', onComplete: () => g.destroy() });
  }

  ring(x, y, color, from = 8, to = 46, duration = 380) {
    const c = this.add.circle(x, y, from, color, 0).setStrokeStyle(3, color, 1).setDepth(29);
    this.tweens.add({ targets: c, radius: to, alpha: 0, duration, ease: 'Cubic.easeOut', onComplete: () => c.destroy() });
  }

  /** Pixel textures for shots and arrows, coloured by the weapon tier. */
  makeProjectileTextures(wc) {
    const key = wc.blade;
    if (this.projKey === key && this.textures.exists('fx-arrow')) return;
    this.projKey = key;
    for (const k of ['fx-arrow', 'fx-bullet', 'fx-flash']) if (this.textures.exists(k)) this.textures.remove(k);
    const mk = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw((px, py, col, pw = 1, ph = 1) => { x.fillStyle = col; x.fillRect(px, py, pw, ph); }); return c; };
    this.textures.addCanvas('fx-arrow', mk(18, 5, (r) => {
      r(3, 2, '#8d6e63', 11, 1); // shaft
      r(0, 0, '#ecf0f1', 3, 1); r(0, 4, '#ecf0f1', 3, 1); r(1, 1, wc.blade, 3, 1); r(1, 3, wc.blade, 3, 1); // fletching
      r(14, 1, wc.edge, 2, 3); r(16, 2, wc.blade, 2, 1); r(14, 0, '#2d3436', 1, 1); r(14, 4, '#2d3436', 1, 1); // head
    }));
    this.textures.addCanvas('fx-bullet', mk(9, 5, (r) => {
      r(0, 1, wc.edge, 7, 3); r(2, 0, wc.blade, 5, 5); r(3, 1, '#ffffff', 5, 3); r(8, 2, '#ffffff', 1, 1);
    }));
    this.textures.addCanvas('fx-flash', mk(9, 9, (r) => {
      r(3, 0, '#fff3b0', 3, 9); r(0, 3, '#fff3b0', 9, 3); r(2, 2, '#ffffff', 5, 5); r(1, 1, '#ffd56b', 1, 1); r(7, 7, '#ffd56b', 1, 1); r(7, 1, '#ffd56b', 1, 1); r(1, 7, '#ffd56b', 1, 1);
    }));
  }

  /** A small hit spark where a projectile lands. */
  impact(x, y, tint) {
    this.burst(x, y, [0xffffff, tint], 6, 24);
    this.ring(x, y, tint, 2, 14, 180);
    const e = this.enemySprite;
    e.setTintFill(0xffffff); this.time.delayedCall(60, () => e.clearTint());
    audio.sfxPlay('hit');
  }

  async playerAttackAnim(big, kind = 'strike') {
    const p = this.playerSprite, b = this.playerBase, e = this.enemySprite;
    const wk = WEAPON_KINDS.includes(this.save.look?.weapon) ? this.save.look.weapon : 'sword';
    const wc = weaponColors(this.save.gear?.weapon || 0);
    const tint = Phaser.Display.Color.HexStringToColor(wc.blade).color;
    const fxCol = kind === 'fury' ? 0xff9f43 : big ? 0xf7d794 : 0xffffff;
    if (big) {
      // charge up
      this.ring(p.x, p.y, 0xf7d794, 6, 40, 320);
      this.time.delayedCall(140, () => this.ring(p.x, p.y, 0xffffff, 4, 30, 260));
      p.setTint(0xfff3b0);
      await this.wait(300);
      p.clearTint();
    }
    const hit = (n = 10) => {
      this.burst(e.x, e.y, [0xffffff, tint, 0xffe08a], big ? n + 6 : n, big ? 60 : 40);
      if (big) this.app.shake(this.cameras.main, 220, 0.012);
      e.setTintFill(0xffffff);
      this.tweens.add({ targets: e, x: this.enemyBase.x + 14, duration: 70, yoyo: true, repeat: 1 });
      this.time.delayedCall(140, () => e.clearTint());
    };
    const back = async (delay = 60) => { this.tweens.add({ targets: p, x: b.x, y: b.y, angle: 0, duration: 260, ease: 'Cubic.easeOut', delay }); await this.wait(300); p.play('hero-idle'); this.startIdle(); };

    if (wk === 'pistols' || wk === 'bow') {
      // ranged: stay put, aim and fire
      this.stopIdle();
      p.anims.stop(); p.setFrame(2);
      const shots = wk === 'bow' ? (big ? 3 : 1) : big ? 6 : 4;
      this.makeProjectileTextures(wc);
      for (let i = 0; i < shots; i++) {
        // muzzle / string positions follow the hands in the attack frame (sprite is scaled from its centre)
        const k = this.playerBase.scale, ox = p.x - (HERO_W / 2) * k, oy = p.y - (HERO_H / 2) * k;
        const sx = ox + (wk === 'bow' ? 30 : 39) * k, sy = oy + (wk === 'bow' ? 28.4 : i % 2 ? 23.6 : 29.4) * k;
        const ty = e.y + Phaser.Math.Between(-6, 6), tx = e.x - 10;
        this.tweens.add({ targets: p, x: b.x - (wk === 'bow' ? 2 : 5), duration: 50, yoyo: true }); // recoil
        if (wk === 'pistols') {
          const fl = this.add.image(sx + 4, sy, 'fx-flash').setDepth(32).setScale(k);
          this.tweens.add({ targets: fl, scale: k * 0.3, alpha: 0, duration: 90, onComplete: () => fl.destroy() });
          audio.sfxPlay('shot');
          const shot = this.add.image(sx, sy, 'fx-bullet').setDepth(31).setScale(k).setAngle(Phaser.Math.RadToDeg(Math.atan2(ty - sy, tx - sx)));
          // a fading trail of afterimages
          const trail = this.time.addEvent({ delay: 16, loop: true, callback: () => {
            const g = this.add.image(shot.x, shot.y, 'fx-bullet').setDepth(30).setScale(k * 0.8).setAngle(shot.angle).setAlpha(0.45).setTint(tint);
            this.tweens.add({ targets: g, alpha: 0, scale: k * 0.3, duration: 140, onComplete: () => g.destroy() });
          } });
          this.tweens.add({ targets: shot, x: tx, y: ty, duration: 150, ease: 'Linear', onComplete: () => { trail.remove(); shot.destroy(); this.impact(tx, ty, tint); } });
          await this.wait(95);
        } else {
          audio.sfxPlay('bow');
          const arrow = this.add.image(sx, sy, 'fx-arrow').setDepth(31).setScale(k);
          const dur = 300, peak = Math.min(sy, ty) - 26 - i * 6;
          // a real arc: x moves steadily while y rises and falls; the arrow points along its path
          const st = { t: 0 };
          let lx = sx, ly = sy;
          this.tweens.add({ targets: st, t: 1, duration: dur, ease: 'Linear',
            onUpdate: () => {
              const t = st.t, x = sx + (tx - sx) * t;
              const y = (1 - t) * (1 - t) * sy + 2 * (1 - t) * t * peak + t * t * ty;
              arrow.setPosition(x, y).setAngle(Phaser.Math.RadToDeg(Math.atan2(y - ly, x - lx))); lx = x; ly = y;
            },
            onComplete: () => { this.impact(tx, ty, tint); this.tweens.add({ targets: arrow, alpha: 0, duration: 200, delay: 120, onComplete: () => arrow.destroy() }); } });
          await this.wait(170);
        }
      }
      await this.wait(160);
      hit(6);
      this.ring(e.x, e.y, tint, 6, 34, 300);
      await this.wait(160);
      return back(0);
    }

    await this.tween({ targets: p, x: b.x - 10, y: b.y + 4, duration: 110, ease: 'Quad.easeOut' }); // wind-up
    p.anims.stop();
    p.setFrame(2);
    this.stopIdle();
    if (wk === 'lance') {
      // long charge straight through
      await this.tween({ targets: p, x: 215, y: 80, duration: 110, ease: 'Quad.easeIn' });
      const line = this.add.rectangle(e.x - 40, e.y, 80, 4, tint).setDepth(31).setOrigin(0, 0.5);
      this.tweens.add({ targets: line, scaleX: 1.6, alpha: 0, duration: 240, onComplete: () => line.destroy() });
      this.ring(e.x + 6, e.y, 0xffffff, 4, 26, 220);
      hit(12);
      return back(120);
    }
    if (wk === 'scythe') {
      // a wide reaping arc with a spin
      await this.tween({ targets: p, x: 195, y: 84, duration: 130, ease: 'Quad.easeIn' });
      this.tweens.add({ targets: p, angle: -14, duration: 90, yoyo: true });
      const g = this.add.graphics({ x: e.x - 4, y: e.y }).setDepth(31);
      g.lineStyle(big ? 9 : 7, 0x2d1b4e, 0.85); g.beginPath(); g.arc(0, 0, big ? 42 : 36, Phaser.Math.DegToRad(-170), Phaser.Math.DegToRad(40)); g.strokePath();
      g.lineStyle(3, tint, 1); g.beginPath(); g.arc(0, 0, big ? 42 : 36, Phaser.Math.DegToRad(-160), Phaser.Math.DegToRad(30)); g.strokePath();
      g.setAngle(-40).setScale(0.7);
      this.tweens.add({ targets: g, angle: 70, scale: 1.2, alpha: 0, duration: 340, ease: 'Cubic.easeOut', onComplete: () => g.destroy() });
      hit(14);
      return back(160);
    }
    if (wk === 'katana') {
      // iaido-style: a blink of a dash past the monster leaving afterimages, one clean diagonal cut
      // (kesa-giri, high to low), a beat of stillness, then the hit lands
      const ghosts = [];
      const ghost = () => { const g = this.add.image(p.x, p.y, p.texture.key, 2).setScale(b.scale).setAlpha(0.35).setTint(tint).setDepth(p.depth - 1); this.playerSide.add(g); ghosts.push(g); this.tweens.add({ targets: g, alpha: 0, duration: 260, onComplete: () => g.destroy() }); };
      // unsheathe: a gleam runs out of the scabbard at the hip
      const k = b.scale, hx = p.x - (HERO_W / 2) * k, hy = p.y - (HERO_H / 2) * k;
      const draw = this.add.rectangle(hx + 21 * k, hy + 35 * k, 4, 2, 0xffffff).setDepth(33).setOrigin(0, 0.5).setAngle(-26);
      this.tweens.add({ targets: draw, width: 30, alpha: 0, duration: 160, ease: 'Quad.easeOut', onComplete: () => draw.destroy() });
      audio.sfxPlay('draw');
      const trail = this.time.addEvent({ delay: 18, loop: true, callback: ghost });
      await this.tween({ targets: p, x: Math.min(380, e.x + 58) - this.playerSide.x, y: 84, duration: 100, ease: 'Quad.easeIn' }); // straight past it
      trail.remove();
      const len = big ? 96 : 80;
      // the cut opens from left to right, the way you passed through, slightly falling
      const ang = 12, rad = Phaser.Math.DegToRad(ang), sx0 = e.x - (len / 2) * Math.cos(rad), sy0 = e.y - 4 - (len / 2) * Math.sin(rad);
      const cut = this.add.rectangle(sx0, sy0, len, 3, 0xffffff).setOrigin(0, 0.5).setDepth(32).setAngle(ang).setScale(0, 1);
      const glow = this.add.rectangle(sx0, sy0, len, 7, tint, 0.55).setOrigin(0, 0.5).setDepth(31).setAngle(ang).setScale(0, 1);
      this.tweens.add({ targets: [cut, glow], scaleX: 1, duration: 90, ease: 'Quad.easeOut' });
      await this.wait(big ? 260 : 190); // the pause before it lands
      this.tweens.add({ targets: [cut, glow], scaleY: 4, alpha: 0, duration: 200, onComplete: () => { cut.destroy(); glow.destroy(); } });
      hit(big ? 16 : 12);
      audio.sfxPlay('crit');
      await back(80);
      // and sheathe: the blade slides home with a soft click and a glint at the hip
      const glint = this.add.star(hx + 21 * k, hy + 35 * k, 4, 1, 5, 0xffffff).setDepth(33);
      this.tweens.add({ targets: glint, scale: 1.8, angle: 90, alpha: 0, duration: 260, onComplete: () => glint.destroy() });
      audio.sfxPlay('sheathe');
      return;
    }
    // sword
    await this.tween({ targets: p, x: 200, y: 82, duration: 120, ease: 'Quad.easeIn' }); // dash
    this.slash(e.x - 6, e.y, fxCol, big);
    hit(10);
    return back(60);
  }

  async enemyAttackAnim() {
    const e = this.enemySprite, b = this.enemyBase, p = this.playerSprite;
    this.stopIdle();
    await this.tween({ targets: e, scaleX: b.scale * 1.18, scaleY: b.scale * 1.18, y: b.y - 6, duration: 160, ease: 'Quad.easeOut' }); // wind-up
    await this.tween({ targets: e, x: 165, y: 104, scaleX: b.scale, scaleY: b.scale, duration: 150, ease: 'Quad.easeIn' }); // lunge
    this.burst(p.x + 6, p.y - 6, [0xff6b6b, 0xffffff, 0xffa94d], 12, 46);
    this.app.shake(this.cameras.main, 180, 0.01);
    this.cameras.main.flash(90, 255, 80, 80);
    p.setTint(0xff6b6b);
    p.anims.stop();
    p.setFrame(3); // flinch
    this.tweens.add({ targets: p, x: this.playerBase.x - 12, duration: 70, yoyo: true, repeat: 1 });
    await this.tween({ targets: e, x: b.x, y: b.y, duration: 280, ease: 'Cubic.easeOut' });
    p.clearTint();
    p.play('hero-idle');
    this.startIdle();
  }

  async blockAnim() {
    const p = this.playerSprite;
    this.stopIdle();
    const e = this.enemySprite, b = this.enemyBase;
    await this.tween({ targets: e, x: 180, y: 100, duration: 160, ease: 'Quad.easeIn' });
    this.ring(p.x, p.y + 2, 0x74b9ff, 30, 60, 360);
    this.burst(p.x + 20, p.y - 6, [0x74b9ff, 0xffffff], 10, 36);
    this.tweens.add({ targets: this.shieldBubble, alpha: 0, scale: 1.3, duration: 320, onComplete: () => this.shieldBubble.setVisible(false).setAlpha(1).setScale(1) });
    await this.tween({ targets: e, x: b.x, y: b.y, duration: 280, ease: 'Back.easeOut' });
    this.startIdle();
  }

  showShield() {
    this.shieldBubble.setVisible(true).setScale(0.3).setAlpha(1);
    this.tweens.add({ targets: this.shieldBubble, scale: 1, duration: 260, ease: 'Back.easeOut' });
  }

  healAnim() {
    const p = this.playerSprite;
    p.setTint(0x7dffb0);
    for (let i = 0; i < 12; i++) {
      const x = p.x + Phaser.Math.Between(-22, 22), y = p.y + Phaser.Math.Between(-10, 26);
      const plus = this.add.text(x, y, '+', { fontFamily: 'system-ui', fontSize: '12px', fontStyle: 'bold', color: '#7dffb0', stroke: '#1b5e20', strokeThickness: 2 }).setOrigin(0.5).setDepth(30).setResolution(6);
      this.tweens.add({ targets: plus, y: y - 30, alpha: 0, duration: 700, delay: i * 40, onComplete: () => plus.destroy() });
    }
    this.time.delayedCall(500, () => p.clearTint());
  }

  levelUpRings() {
    const p = this.playerSprite;
    for (let i = 0; i < 3; i++) this.time.delayedCall(i * 160, () => this.ring(p.x, p.y + 20, 0xf7d794, 10, 50, 500));
    this.burst(p.x, p.y, [0xf7d794, 0xffffff], 14, 50, 600);
  }

  /** Safety net: any monster at 0 HP still on screen gets its knock-out animation. */
  async clearFallen() {
    for (const f of this.foes) if (f.stats.hp <= 0 && f.sprite.visible && this.alive.length) {
      await this.as(f, () => this.enemyDeathAnim());
      this.floatText(f.base.x, 20, 'DEFEATED', '#f7d794');
    }
    if (this.alive.length && this.target.stats.hp <= 0) this.setTarget(this.alive[0]);
    this.refreshBars();
  }

  async enemyDeathAnim(celebrate = true) {
    const e = this.enemySprite;
    this.stopIdle();
    e.setTintFill(0xffffff);
    await this.tween({ targets: e, scaleX: this.enemyBase.scale * 1.3, scaleY: this.enemyBase.scale * 0.6, duration: 120 });
    this.burst(e.x, e.y, [0xffffff, 0xf7d794, 0xb2bec3], 22, 70, 650);
    this.ring(e.x, e.y, 0xffffff, 6, 50, 400);
    e.setVisible(false);
    this.enemyShadow.setVisible(false);
    if (this.alive.length || !celebrate) return; // the other monster is still standing
    // hero raises the sword and hops twice
    const p = this.playerSprite, b = this.playerBase;
    p.anims.stop();
    p.setFrame(4);
    await this.tween({ targets: p, y: b.y - 14, duration: 160, yoyo: true, ease: 'Quad.easeOut' });
    await this.tween({ targets: p, y: b.y - 10, duration: 140, yoyo: true, ease: 'Quad.easeOut' });
  }

  async playerDownAnim() {
    const p = this.playerSprite;
    p.anims.stop();
    p.setFrame(3);
    p.setTint(0xb2bec3);
    await this.tween({ targets: p, angle: -90, y: this.playerBase.y + 34, duration: 500, ease: 'Bounce.easeOut' });
    await this.tween({ targets: p, alpha: 0.25, duration: 400 });
  }

  pulsePanel(good) {
    const el = this.panel;
    if (!el) return;
    el.classList.remove('pulse-good', 'pulse-bad');
    void el.offsetWidth;
    el.classList.add(good ? 'pulse-good' : 'pulse-bad');
  }

  // ------------------------------------------------------------- panel

  buildPanel() {
    const el = document.createElement('div');
    el.id = 'battle-ui';
    el.className = 'panel';
    el.innerHTML = `<div class="b-head"><span class="b-ask"></span><span class="b-timer"><i></i></span></div>
      <div class="b-text"></div><div class="b-choices"></div>`;
    document.getElementById('ui').appendChild(el);
    this.panel = el;
    this.$ask = el.querySelector('.b-ask');
    this.$timer = el.querySelector('.b-timer');
    this.$text = el.querySelector('.b-text');
    this.$choices = el.querySelector('.b-choices');
    this.keyHandler = (e) => this.onKey(e);
    window.addEventListener('keydown', this.keyHandler);
    document.body.classList.add('in-battle');
    this.scale.refresh();
  }

  onKey(e) {
    if (e.target.tagName === 'INPUT') return;
    const btns = [...this.$choices.querySelectorAll('button')];
    const n = Number(e.key);
    if (n >= 1 && n <= btns.length) { if (!btns[n - 1].disabled) btns[n - 1].click(); }
    else if ((e.key === 'Enter' || e.key === ' ') && btns.length === 1) { e.preventDefault(); btns[0].click(); }
  }

  /** The monster's first frame, cropped to its painted pixels and centred in the round frame. */
  paintFoeFace(cv) {
    const fr = this.enemySprite?.frame; if (!cv || !fr) return;
    const src = fr.source.image, [sx, sy, sw, sh] = [fr.cutX, fr.cutY, fr.cutWidth, fr.cutHeight];
    const [t, tc] = (() => { const c = document.createElement('canvas'); c.width = sw; c.height = sh; return [c, c.getContext('2d')]; })();
    tc.drawImage(src, sx, sy, sw, sh, 0, 0, sw, sh);
    const d = tc.getImageData(0, 0, sw, sh).data; let x0 = sw, y0 = sh, x1 = 0, y1 = 0;
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) if (d[(y * sw + x) * 4 + 3] > 20) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if (x1 < x0) return;
    const w = x1 - x0 + 1, h = y1 - y0 + 1, k = Math.max(1, Math.floor(40 / Math.max(w, h))) || 1, sc = Math.min(k, 40 / Math.max(w, h));
    const ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false; ctx.clearRect(0, 0, 48, 48);
    ctx.drawImage(t, x0, y0, w, h, Math.round(24 - (w * sc) / 2), Math.round(26 - (h * sc) / 2), w * sc, h * sc);
  }

  // ------------------------------------------------------------- pause

  togglePause() { this.pausedEl ? this.resume() : this.pause(); }

  pause() {
    if (this.pausedEl || this.ended || !this.hudEl) return;
    audio.sfxPlay('select');
    this.pausedAt = performance.now();
    document.body.classList.add('battle-paused');
    this.scene.pause(); // freezes tweens, animations and delayed steps
    const el = document.createElement('div');
    el.className = 'pause-overlay';
    el.innerHTML = `<div class="pause-card panel"><h2>Paused</h2>
      <p>The question is hidden while you're paused. When you come back you'll get a different one.</p>
      <button class="btn primary" data-act="resume">Resume battle</button>
      <button class="btn" data-act="quit">Save &amp; quit to title</button></div>`;
    el.querySelector('[data-act=resume]').onclick = () => this.resume();
    el.querySelector('[data-act=quit]').onclick = () => { this.resume(true); this.app.quitToTitle(); };
    document.getElementById('ui').appendChild(el);
    this.pausedEl = el;
    el.querySelector('[data-act=resume]').focus();
  }

  resume(quitting = false) {
    if (!this.pausedEl) return;
    this.pausedEl.remove();
    this.pausedEl = null;
    this.pausedAt = 0;
    document.body.classList.remove('battle-paused');
    if (quitting) return;
    audio.sfxPlay('select');
    this.scene.resume();
    // anti-peeking: an unanswered question is replaced, with no penalty
    this.cancelAsk?.();
  }

  cleanup() {
    this.pausedEl?.remove(); this.pausedEl = null; document.body.classList.remove('battle-paused');
    document.removeEventListener('visibilitychange', this.onHidden);
    clearInterval(this.timerId);
    window.removeEventListener('keydown', this.keyHandler);
    this.panel?.remove();
    this.hudEl?.remove();
    this.hudEl = null;
    document.body.classList.remove('in-battle');
    setTimeout(() => this.game.scale.refresh(), 0);
  }

  setPanel(ask, html, buttons = []) {
    this.$ask.textContent = ask;
    this.$text.innerHTML = html;
    this.$choices.innerHTML = '';
    this.$timer.hidden = true;
    this.$choices.className = 'b-choices' + (buttons.length > 2 ? ' grid' : '');
    return buttons.map((b, i) => {
      const btn = document.createElement('button');
      btn.innerHTML = `${buttons.length > 1 ? `<kbd>${i + 1}</kbd>` : ''}${b.html ?? esc(b.label)}`;
      if (b.cls) btn.className = b.cls;
      if (b.disabled) btn.disabled = true;
      this.$choices.appendChild(btn);
      return btn;
    });
  }

  say(text, { ask = '', button = 'Continue ▶' } = {}) {
    return new Promise((resolve) => {
      const [b] = this.setPanel(ask, `<p>${text}</p>`, [{ label: button }]);
      b.addEventListener('click', () => { audio.sfxPlay('select'); resolve(); });
    });
  }

  /** Abilities the player can use right now in a phase. */
  abilities(phase) {
    return known(this.save.level).filter((a) => a.phase === phase);
  }

  ask(q) {
    this.lastQ = q;
    const st = derivedStats(this.save);
    let total = (q.mode === 'type' ? 30 : 20) + 1.5 * st.wis + (this.info.boss ? -3 : 0) + (hasBuff(this.save, 'amulet') ? 3 : 0) + (hasBuff(this.save, 'starcharm') ? 4 : 0) + (hasBuff(this.save, 'rootcharm') ? 5 : 0);
    if (this.vault) total *= 0.75; // the Vault rushes you
    const useTimer = this.app.settings.timer && !this.practice;
    return new Promise((resolve) => {
      const start = performance.now();
      let done = false;
      const finish = (correct, pickedIdx = -1, typed = '') => {
        if (done) return;
        done = true;
        this.cancelAsk = null;
        clearInterval(this.timerId);
        const elapsed = (performance.now() - start) / 1000;
        resolve({ correct, pickedIdx, typed, fast: correct && useTimer && elapsed < total * 0.3, timeout: pickedIdx === -2 });
      };
      this.cancelAsk = () => { if (done) return; done = true; this.cancelAsk = null; clearInterval(this.timerId); resolve({ reroll: true }); };
      const asker = `${this.enemyName} asks…`;
      const qAbs = this.abilities('question');
      const abHtml = qAbs.length
        ? `<div class="ab-bar">${qAbs.map((a) => `<button class="ab small" data-ab="${a.id}" title="${esc(a.desc)}">${a.icon} ${esc(a.name)} <small>${a.cost}◆</small></button>`).join('')}</div>`
        : '';
      let btns = [];
      if (q.mode === 'mc') {
        btns = this.setPanel(asker, `<div class="b-ask-sub">${esc(q.ask)}</div><p class="b-q">${qtext(q.prompt)}</p>${abHtml}`, q.choices.map((c) => ({ html: qtext(c) })));
        // Long answers (definitions) read better one per row.
        if (q.choices.some((c) => c.length > 45)) this.$choices.classList.remove('grid');
        btns.forEach((b, i) =>
          b.addEventListener('click', () => {
            btns.forEach((x) => (x.disabled = true));
            this.$text.querySelectorAll('.ab').forEach((x) => (x.disabled = true));
            b.classList.add(i === q.correct ? 'right' : 'wrong');
            btns[q.correct].classList.add('right');
            setTimeout(() => finish(i === q.correct, i), 450);
          })
        );
      } else {
        this.setPanel(asker, `<div class="b-ask-sub">${esc(q.ask)}</div><p class="b-q">${qtext(q.prompt)}</p>
          <form class="type-form"><input autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Your answer"><button>Answer</button></form>
          <button class="ghost small idk">I don't know</button>`);
        const form = this.$text.querySelector('form');
        const input = form.querySelector('input');
        setTimeout(() => input.focus(), 50);
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          if (!input.value.trim()) return;
          finish(checkTyped(q, input.value), -1, input.value);
        });
        this.$text.querySelector('.idk').addEventListener('click', () => finish(false, -1, ''));
      }

      // question-phase abilities
      const refreshAb = () =>
        this.$text.querySelectorAll('.ab').forEach((b) => {
          const a = qAbs.find((x) => x.id === b.dataset.ab);
          b.disabled = done || this.focus < a.cost || b.dataset.used === '1' || (a.id === 'warp' && !useTimer) || (a.id === 'hint' && q.mode !== 'mc');
        });
      this.$text.querySelectorAll('.ab').forEach((b) =>
        b.addEventListener('click', () => {
          const a = qAbs.find((x) => x.id === b.dataset.ab);
          if (this.focus < a.cost) return;
          this.focus -= a.cost;
          b.dataset.used = '1';
          audio.sfxPlay('confirm');
          if (a.id === 'hint') {
            const wrong = btns.map((_, i) => i).filter((i) => i !== q.correct).sort(() => Math.random() - 0.5).slice(0, 2);
            wrong.forEach((i) => { btns[i].disabled = true; btns[i].classList.add('struck'); });
          }
          if (a.id === 'warp') total += 10;
          this.refreshBars();
          refreshAb();
        })
      );
      refreshAb();

      if (useTimer) {
        this.$timer.hidden = false;
        const bar = this.$timer.querySelector('i');
        this.timerId = setInterval(() => {
          if (this.pausedAt) return;
          const left = 1 - (performance.now() - start) / 1000 / total;
          bar.style.width = `${Math.max(0, Math.min(1, left) * 100)}%`;
          bar.classList.toggle('low', left < 0.25);
          if (left <= 0) finish(false, -2);
        }, 100);
      }
    });
  }

  // ------------------------------------------------------------- flow

  async run() {
    const floorTag = this.vault ? `<b>Vault floor ${this.vault.floor}/${VAULT_FLOORS}</b> · bag 🪙 ${this.vault.bag}<br>` : '';
    const intro0 = this.practice
      ? `A <b>Training Slime</b> wobbles forward. This is practice: you can't lose anything here.`
      : this.info.boss
      ? `<b>${esc(this.foes[0].name)}</b> rises with two minions! Every miss lets all of them attack. Tap a monster to aim at it.`
      : this.duo
      ? `<b>${esc(this.foes[0].name)}</b> and <b>${esc(this.foes[1].name)}</b> team up! Both attack when you miss. Tap a monster to aim at it.`
      : this.info.boss
      ? `<b>${esc(this.enemyName)}</b> rises! Every answer counts — its questions hit hard.`
      : `A wild <b>${esc(this.enemyName)}</b> appears! It attacks with questions.`;
    const intro = floorTag + intro0;
    await this.entrance();
    await this.say(intro);

    while (!this.ended) {
      const q = makeQuestion(this.save, this.recent, { boost: this.vault ? 1 : 0 });
      if (!q) {
        await this.say(needsFixMessage(this.save) || 'You have no study material checked! Fleeing to add some…');
        return this.end('fled');
      }
      this.recent.push(q.itemId);
      if (this.recent.length > 4) this.recent.shift();

      const res = await this.ask(q);
      if (res.reroll) {
        // came back from pause: show a different question now, but this one isn't done.
        // It isn't scored, and it goes back into this round so it comes up again later.
        this.save.roundSeen = (this.save.roundSeen || []).filter((id) => id !== q.itemId);
        continue;
      }
      const step = recordAnswer(this.save, q.itemId, res.correct);
      if (step.promoted && !this.practice) {
        if (step.box === 4) toast('\u2605 Card mastered!', 2000);
      }

      if (res.correct) {
        audio.sfxPlay('correct');
        this.pulsePanel(true);
        this.focus = Math.min(MAX_FOCUS, this.focus + (res.fast ? 2 : 1));
        const before = this.save.level;
        const { gained, levels, capNews } = gainXp(this.save, this.practice ? 2 : ZONE_STATS[this.info.zone].perAnswer);
        if (levels) this.levelUpFx(levels, before);
        if (capNews) this.capToast();
        this.refreshBars();
        const r = await this.playerTurn(res.fast, gained);
        if (r === 'fled') return this.end('fled');
        if (!this.alive.length) return this.victory();
      } else {
        audio.sfxPlay('wrong');
        this.pulsePanel(false);
        this.focus = Math.max(0, this.focus - 1);
        this.refreshBars();
        const heading = res.timeout ? '⏰ Time’s up!' : '✗ Not quite.';
        let html = q.term
          ? `<p>${heading}</p><p><b>${esc(q.term)}</b> means: <b class="ans">${esc(q.answerText)}</b></p>`
          : `<p>${heading} The answer is <b class="ans">${esc(q.answerText)}</b></p>`;
        if (res.typed) html += `<p class="dim">You wrote: ${esc(res.typed)}</p>`;
        if (q.explain && q.explain !== `${q.answerText}`) html += `<p class="explain">${esc(q.explain)}</p>`;
        await new Promise((resolve) => {
          const [b] = this.setPanel('Study moment', html, [{ label: 'Got it — brace yourself ▶' }]);
          b.addEventListener('click', resolve);
        });
        for (const f of this.alive) {
          this.setPanel(`${f.name} attacks!`, '<p>…</p>');
          await this.as(f, () => this.enemyAttack());
          if (this.save.hp <= 0) return this.defeat();
        }
      }
    }
  }

  async playerTurn(fast, gained) {
    const header = fast ? `Correct and fast! +${gained} XP, +2 Focus.` : `✔ Correct! +${gained} XP, +1 Focus.`;
    const turnAbs = this.abilities('turn');
    const opts = [
      ...turnAbs.map((a) => ({
        id: a.id,
        html: `${a.icon} ${esc(a.name)}${a.cost ? ` <small>${a.cost}◆</small>` : ''}`,
        disabled: this.focus < a.cost,
      })),
      ...(this.vault ? [] : [
        { id: 'potion', html: `🧪 Potion ×${this.save.potions}`, disabled: this.save.potions <= 0 },
        { id: 'run', html: 'Run', cls: 'ghost' },
      ]),
    ];
    const choice = await new Promise((resolve) => {
      const btns = this.setPanel('Your turn', `<p>${header}</p>`, opts);
      btns.forEach((b, i) => b.addEventListener('click', () => resolve(opts[i].id)));
    });
    const st = derivedStats(this.save);
    const ability = turnAbs.find((a) => a.id === choice);
    if (ability) this.focus -= ability.cost;

    if (choice === 'run') {
      await this.say('You slipped away safely.');
      return 'fled';
    }
    if (choice === 'potion' || choice === 'heal') {
      const heal = choice === 'potion' ? Math.ceil(st.maxHp / 2) : Math.ceil(st.maxHp * 0.35);
      if (choice === 'potion') this.save.potions--;
      this.save.hp = Math.min(st.maxHp, this.save.hp + heal);
      audio.sfxPlay('heal');
      this.setPanel('Your turn', `<p>${choice === 'potion' ? '🧪 You drink a potion.' : 'Recall! You remember why you’re here.'}</p>`);
      this.healAnim();
      this.floatText(114, 56, `+${heal}`, '#2ecc71');
      this.refreshBars();
      await this.wait(700);
      return;
    }

    const hit = async (mult, label, big) => {
      const foe = this.cur;
      this.resolving = true;
      try { await this.as(foe, () => strike(foe, mult, label, big)); } finally { this.resolving = false; }
      await this.clearFallen();
    };
    const strike = async (foe, mult, label, big) => {
      const crit = fast && Math.random() < 0.75;
      let dmg = st.atk * rand(0.9, 1.1) - this.enemy.def * 0.5;
      dmg = Math.max(1, Math.round(dmg * mult * (crit ? 1.5 : 1) * (hasBuff(this.save, 'laurel') ? 1.15 : 1) * (hasBuff(this.save, 'patchcharm') ? 1.3 : 1) * (hasBuff(this.save, 'embercharm') ? 1.2 : 1)));
      this.setPanel('Your turn', `<p>${label}</p>`);
      await this.playerAttackAnim(big || crit, choice);
      audio.sfxPlay(crit || big ? 'crit' : 'hit');
      this.enemy.hp -= dmg;
      this.floatText(this.enemyBase.x, 30, `${crit ? 'CRIT ' : ''}-${dmg}`, crit ? '#f1c40f' : '#ffffff');
      this.refreshBars();
      await this.wait(350);
      if (foe.stats.hp <= 0 && this.alive.length) {
        // one down, one to go
        await this.enemyDeathAnim();
        audio.sfxPlay('victory');
        this.floatText(foe.base.x, 20, 'DEFEATED', '#f7d794');
        this.resolving = false;
        this.setTarget(this.target.stats.hp > 0 ? this.target : this.alive[0]);
        this.refreshBars();
      }
    };
    if (choice === 'strike') await hit(1, 'You attack!');
    if (choice === 'blast') await hit(1.8, 'Brain Blast!', true);
    if (choice === 'shield') {
      this.shielded = true;
      this.showShield();
      await hit(1, 'Mind Shield! You strike and raise a barrier.');
    }
    if (choice === 'double') {
      await hit(0.75, 'Double Strike!');
      if (this.alive.length) await hit(0.75, '…and again!');
    }
    if (choice === 'fury') {
      this.focus = 0;
      await hit(3, "Scholar's Fury!", true);
      this.cameras.main.flash(200, 255, 200, 120);
    }
    this.refreshBars();
  }

  async enemyAttack() {
    const st = derivedStats(this.save);
    if (this.shielded) {
      await this.blockAnim();
      this.shielded = false;
      audio.sfxPlay('gate');
      this.floatText(114, 56, 'BLOCKED', '#74b9ff');
      this.refreshBars();
      await this.wait(450);
      return;
    }
    const dmg = Math.max(1, Math.round((this.enemy.atk * rand(0.9, 1.1) - st.def * 0.5) * (hasBuff(this.save, 'frostcharm') ? 0.88 : 1) * (hasBuff(this.save, 'keycharm') ? 0.8 : 1)));
    await this.enemyAttackAnim();
    audio.sfxPlay('hurt');
    this.save.hp = Math.max(0, this.save.hp - dmg);
    this.floatText(114, 56, `-${dmg}`, '#ff6b6b');
    this.refreshBars();
    await this.wait(450);
  }

  capToast() {
    const c = areaCaps(this.save);
    if (c) toast(`Level ${c.level} is the limit for the ${c.area}. Defeat ${c.boss} to keep growing.`, 5000);
  }

  levelUpFx(levels, before) {
    audio.sfxPlay('levelup');
    this.floatText(114, 44, 'LEVEL UP!', '#f7d794');
    this.levelUpRings();
    const learned = learnedBetween(before, this.save.level);
    toast(`Level ${this.save.level}! HP restored. +${STAT_POINTS_PER_LEVEL * levels} stat point${STAT_POINTS_PER_LEVEL * levels > 1 ? 's' : ''}.${learned.length ? ` New ability: ${learned.map((a) => a.icon + ' ' + a.name).join(', ')}!` : ''}`, 5000);
  }

  /** Materials from this win: one or two of the monster's material; guardians give their core and a bundle. */
  rollDrops() {
    if (this.practice) return [];
    const out = [];
    if (this.info.boss) {
      const d = BOSS_DROPS[this.info.type];
      if (d && this.info.rematch) {
        // rematches: no second core, but a bigger bundle of materials
        for (const [m, n] of Object.entries(d.mats)) out.push([m, n + 2]);
      } else if (d) {
        out.push([d.core, 1]);
        for (const [m, n] of Object.entries(d.mats)) out.push([m, n]);
      }
    }
    {
      for (const f of this.foes.filter((x) => !x.isBoss)) {
        const m = ENEMY_DROPS[f.type];
        const r = Math.random();
        const n = r < 0.12 ? 0 : r < 0.8 ? 1 : 2;
        if (m && n) { const have = out.find((o) => o[0] === m); if (have) have[1] += n; else out.push([m, n]); }
      }
    }
    for (const [m, n] of out) addMaterial(this.save, m, n);
    return out;
  }

  async victory() {
    this.ended = true;
    audio.stop();
    audio.sfxPlay('fanfare');
    this.marker?.setVisible(false);
    const fallen = this.foes.filter((f) => f.sprite.visible);
    if (fallen.length) for (const f of fallen) await this.as(f, () => this.enemyDeathAnim(f === fallen[fallen.length - 1]));
    else { const p = this.playerSprite; p.anims.stop(); p.setFrame(4); await this.tween({ targets: p, y: this.playerBase.y - 14, duration: 160, yoyo: true }); }
    const before = this.save.level;
    const xp = this.foes.reduce((a, f) => a + f.stats.xp, 0), gold = this.foes.reduce((a, f) => a + f.stats.gold, 0);
    const { gained, levels, capNews } = gainXp(this.save, xp);
    if (capNews) this.capToast();
    if (this.vault) this.vault.bag += gold; else this.save.gold += gold;
    if (!this.practice) this.save.totals.battlesWon++;
    if (this.info.boss && !this.vault) {
      if (!this.save.bossesDefeated.includes(this.info.type)) this.save.bossesDefeated.push(this.info.type);
      (this.save.bossBeatenAt ||= {})[this.info.type] = Date.now(); // starts the rematch timer
    }
    if (levels) this.levelUpFx(levels, before);
    if (this.practice) this.save.hp = Math.max(this.save.hp, this.startHp);
    this.refreshBars();
    let msg = `${this.info.boss ? `<b>${esc(this.foes[0].name)}</b> and its minions were` : this.duo ? `<b>${esc(this.foes[0].name)}</b> and <b>${esc(this.foes[1].name)}</b> were` : `<b>${esc(this.enemyName)}</b> was`} defeated!<br>+${gained} XP${gold ? ` · +${gold} gold` : ''}`;
    const drops = this.rollDrops();
    if (drops.length) msg += `<br>Dropped: ${drops.map(([m, n]) => `${MATERIALS[m].icon} ${esc(MATERIALS[m].name)}${n > 1 ? ` ×${n}` : ''}`).join(', ')}`;
    if (this.vault) {
      if (levels) this.levelUpFx(levels, before);
      this.refreshBars();
      const drops = this.rollDrops();
      return this.vaultCleared(gained, gold, drops);
    }
    if (this.info.boss && this.info.rematch) {
      msg += `<br>Rematch won! It will be back again in 5 minutes.`;
    } else if (this.info.boss) {
      const c = areaCaps(this.save);
      msg += c ? `<br>Guardian defeated! New limits: Lv ${c.level}, ATK ${c.atk}, DEF ${c.def}, HP ${c.maxHp}.` : `<br>Every guardian has fallen. No more limits!`;
      if (this.info.type === 'lichking') msg += `<br><b>Act II unlocked!</b> A ship now sails from Studyville to <b>Harborlight</b> and the Far Shores. Leave your house to travel.`;
      if (this.info.type === 'archon') msg += `<br><b>Act III unlocked!</b> The rune circle behind the Archon now hums to <b>Cipher City</b>, a neon city of living code. You can also leave your house and pick it as your destination.`;
      if (this.info.type === 'kernel') msg += `<br><b>You shut down the Rogue Kernel and conquered Cipher City.</b> Every guardian in every act bows to you, scholar!`;
      const t = Object.entries(TRINKETS).find(([, v]) => v.from === this.enemyName);
      if (t) msg += `<br>Forge the <b>${esc(t[1].name)}</b> (${esc(t[1].buff)}) at the Shop with its core.`;
    }
    await this.say(msg, { ask: 'Victory!' });
    this.end('won');
  }

  async defeat() {
    this.ended = true;
    audio.stop();
    if (this.practice) {
      this.save.hp = this.startHp;
      await this.say('The Training Slime wins this round! No harm done. Your HP is back to where it was.', { ask: 'Practice over' });
      return this.end('fled');
    }
    audio.sfxPlay('defeat');
    await this.playerDownAnim();
    if (this.vault) {
      this.save.hp = derivedStats(this.save).maxHp;
      this.save.pos = null;
      await this.say(`You fell on floor ${this.vault.floor} of the Vault.${this.vault.bag ? ` The loot bag (🪙 ${this.vault.bag}) is lost in the dark.` : ''} Nurse Ada patched you up back in town.<br><small>Your XP and materials are safe. Leaving earlier keeps the gold.</small>`, { ask: 'Defeated' });
      return this.end('lost');
    }
    const lost = Math.floor(this.save.gold * 0.25);
    this.save.gold -= lost;
    this.save.hp = derivedStats(this.save).maxHp;
    this.save.pos = null;
    await this.say(`You blacked out… Nurse Ada patched you up back in town.${lost ? ` You dropped ${lost} gold.` : ''}<br><small>Tip: the cards you missed will come up more often — review them in the Training Hall.</small>`, { ask: 'Defeated' });
    this.end('lost');
  }

  /** Between floors: go deeper for more, or leave with the bag. */
  async vaultCleared(gained, gold, drops) {
    const v = this.vault, s = this.save;
    s.vaultBest = Math.max(s.vaultBest || 0, v.floor);
    const dropTxt = drops.length ? `<br>Dropped: ${drops.map(([m, n]) => `${MATERIALS[m].icon} ${esc(MATERIALS[m].name)}${n > 1 ? ` ×${n}` : ''}`).join(', ')}` : '';
    const st = derivedStats(s);
    let html = `<p>Floor ${v.floor} cleared! +${gained} XP · <b>+${gold} gold</b> into the bag.${dropTxt}</p>
      <p class="vault-bag">Loot bag: <b>🪙 ${v.bag}</b> · HP ${s.hp}/${st.maxHp}</p>`;
    if (v.floor >= VAULT_FLOORS) {
      const bonus = Math.round(v.bag * 0.5);
      s.gold += v.bag + bonus;
      s.vaultClears = (s.vaultClears || 0) + 1;
      await this.say(`${html}<p><b>The Vault is conquered!</b> The treasure room adds a 50% bonus: you walk out with <b>🪙 ${v.bag + bonus}</b>.</p>`, { ask: 'Vault cleared!' });
      return this.end('won');
    }
    const next = vaultScale(v.floor + 1);
    html += `<p class="dim">Floor ${v.floor + 1}${(v.floor + 1) % 5 === 0 ? ' holds a guardian' : ''}: monsters ×${next.hp.toFixed(2)} HP, ×${next.atk.toFixed(2)} attack, ×${next.gold.toFixed(1)} gold. HP does not refill.</p>`;
    const choice = await new Promise((resolve) => {
      const btns = this.setPanel('Floor cleared', html, [{ label: `Go deeper ▼ (floor ${v.floor + 1})` }, { label: `Leave with 🪙 ${v.bag}`, cls: 'ghost' }]);
      btns.forEach((b, i) => b.addEventListener('click', () => resolve(i)));
    });
    if (choice === 1) {
      s.gold += v.bag;
      audio.sfxPlay('coin');
      toast(`You left the Vault with 🪙 ${v.bag}.`, 3000);
      return this.end('won');
    }
    this.ended = true;
    this.app.persist();
    const data = { ...vaultFloor(s, v.floor + 1, v.bag) };
    wipe('in').then(() => {
      this.cleanup();
      this.scene.restart(data);
    });
  }

  end(outcome) {
    this.ended = true;
    this.app.persist();
    wipe('in').then(() => {
      this.cleanup();
      this.scene.wake('World', { outcome, boss: this.info.boss && !this.vault, practice: this.practice, vault: !!this.vault });
      this.scene.stop();
      wipe('out');
    });
  }
}
