import Phaser from 'phaser';
import { T, BLOCKING, FLYING, ENEMY_TYPES, BOSS_TYPES, VILLAGER_LOOKS, frameOf, TILE_MARGIN, TILE_SPACING, drawBuilding } from '../art.js';
import { audio } from '../audio.js';
import { vaultFloor } from '../vault.js';
import { buildWorld, ZONES, NPCS, BUILDINGS, SPAWN, zoneAt, inTown, W, H, REGIONS, regionZones, regionGates, regionUnlocked, portalsIn, portalArrival, TOWN_GROUND } from '../world.js';
import { buildStaticTextures, buildPlayerTexture, buildCharTexture, dropPlayerTexture } from '../textures.js';
import { activeItems, derivedStats } from '../state.js';
import { needsFixMessage } from '../quiz.js';
import { drawMinimap } from '../minimap.js';
import { showTravel, dialog, toast, showZoneBanner, updateHud, showBuilding, showAddMaterial, showLibrary, showStory, releaseDpad, clearAllScreens, wipe } from '../ui.js';
import { pick } from '../util.js';

const TS = 16;
const VILLAGER_LINES = [
  'Short study sessions every day beat one giant cram session. Trust me, I tried both.',
  'Explaining a topic out loud is one of the best ways to remember it. I explain things to my chickens.',
  'Sleep is when your brain files away what you studied. Go to bed, hero!',
  'I heard the castle in the south-east only opens for level 10 scholars.',
  'The Quiz Bats near the pond get really fast at night. Or maybe I just get slower.',
  'Getting a question wrong isn\u2019t failing. It\u2019s finding out what to review next.',
];
const SPEED = 82;
const BOSS_LEVEL = [4, 9, 14, 19, 24, 29, 34, 39];
const REMATCH_MS = 5 * 60 * 1000; // a beaten guardian returns after 5 minutes
const TIPS = [
  'Answer quickly for a critical hit — fast recall means you really know it.',
  'Cards you miss come back more often until you master them. That is spaced repetition at work.',
  'Gates open at levels 5, 10 and 15. Each area also caps your level until you beat its crowned guardian.',
  'Only the decks you check in the library show up in battle. Check just one to cram for a single exam.',
  'Each level up gives 1 stat point. Spend it under Menu → Character.',
  'Wisdom gives you more time to answer and extra XP. Great for hard subjects.',
  'Use one save slot per class so your decks and progress stay separate.',
];

export default class WorldScene extends Phaser.Scene {
  constructor() {
    super('World');
  }

  create() {
    this.app = this.registry.get('app');
    const save = this.app.save;
    buildStaticTextures(this);
    this.pk = buildPlayerTexture(this, save.look);
    this.events.once('shutdown', () => dropPlayerTexture(this, this.pk));

    this.travelling = false;
    // --- region: Studyville (Act I), Harborlight (Act II, once the Lich King falls) or Cipher City (Act III, after the Grand Archon)
    this.region = REGIONS[save.region] && regionUnlocked(save, save.region) ? save.region : 0;
    save.region = this.region;
    this.zones = regionZones(this.region);
    this.gates = regionGates(this.region);
    this.townName = REGIONS[this.region].town;

    // --- map
    const { map, reachable } = buildWorld(this.region);
    this.reachable = reachable;
    const tm = this.make.tilemap({ data: map, tileWidth: TS, tileHeight: TS });
    const tiles = tm.addTilesetImage('tiles', 'tiles', TS, TS, TILE_MARGIN, TILE_SPACING);
    this.layer = tm.createLayer(0, tiles, 0, 0);
    this.layer.setCollision(BLOCKING);
    // buildings are drawn as their own pictures: put grass under them (so their roof shapes don't show
    // old tiles at the corners) but keep every cell solid
    for (const b of BUILDINGS) for (let y = b.door[1] - 1; y <= b.door[1]; y++) for (let x = b.door[0] - 1; x <= b.door[0] + 1; x++) {
      if (x === b.door[0] && y === b.door[1]) continue; // the door stays a door
      this.layer.putTileAt(TOWN_GROUND[this.region], x, y).setCollision(true, true, true, true);
    }
    // gently animated water
    const water = [];
    const lava = [], coolant = [], data = [];
    this.layer.forEachTile((t) => { if (t.index === T.WATER) water.push(t); else if (t.index === T.LAVA) lava.push(t); else if (t.index === T.COOLANT) coolant.push(t); else if (t.index === T.DATAPOOL) data.push(t); });
    let wf = false;
    this.time.addEvent({ delay: 650, loop: true, callback: () => {
      wf = !wf;
      for (const t of water) t.index = wf ? T.WATER2 : T.WATER;
      for (const t of lava) t.index = wf ? T.LAVA2 : T.LAVA;
      for (const t of coolant) t.index = wf ? T.COOLANT2 : T.COOLANT;
      for (const t of data) t.index = wf ? T.DATAPOOL2 : T.DATAPOOL;
    } });
    this.physics.world.setBounds(0, 0, W * TS, H * TS);

    // --- player
    const pos = save.pos || { x: SPAWN[0] * TS + 8, y: SPAWN[1] * TS + 8 };
    this.player = this.physics.add.sprite(pos.x, pos.y - 4, this.pk, 0).setDepth(10);
    this.player.body.setSize(10, 7).setOffset(3, 16); // feet
    this.player.setCollideWorldBounds(true);
    this.facing = 0;
    this.physics.add.collider(this.player, this.layer, (_p, tile) => this.onBump(tile));

    // --- NPCs
    this.npcs = this.physics.add.staticGroup();
    for (const n of NPCS) {
      const s = this.npcs.create(n.x * TS + 8, n.y * TS + 4, `npc-${n.id}`, 0).setDepth(9);
      s.npc = n;
      s.body.setSize(14, 12).setOffset(1, 11);
      s.anims.play(`npc-${n.id}-idle-0`);
    }
    this.physics.add.collider(this.player, this.npcs); // talk with E, not by bumping
    this.npcs.children.iterate((s) => {
      s.nextLook = 0;
      s.baseY = s.y;
    });

    // --- wandering townsfolk
    this.villagers = this.physics.add.group();
    VILLAGER_LOOKS.forEach((look, i) => {
      buildCharTexture(this, `villager-${i}`, look);
      const [tx, ty] = [[9, 33], [19, 34], [5, 34]][i];
      const v = this.villagers.create(tx * TS + 8, ty * TS + 4, `villager-${i}`, 0).setDepth(9);
      v.body.setSize(10, 7).setOffset(3, 16);
      v.setPushable(false);
      v.key = `villager-${i}`;
      v.facing = 0;
      v.nextMove = 0;
    });
    this.physics.add.collider(this.villagers, this.layer);
    this.physics.add.collider(this.villagers, this.npcs);
    this.physics.add.collider(this.player, this.villagers);

    // --- enemies & bosses
    this.enemies = this.physics.add.group();
    // flying monsters glide over trees and water; walkers collide with the map
    this.physics.add.collider(this.enemies, this.layer, null, (e) => !e.flying);
    this.physics.add.overlap(this.player, this.enemies, (_p, e) => this.encounter(e));
    for (const z of this.zones) for (let i = 0; i < (z.id % 4 === 0 ? 7 : 8); i++) this.spawnEnemy(z.id);
    this.bosses = this.physics.add.staticGroup();
    this.physics.add.collider(this.player, this.bosses, (_p, b) => this.challengeBoss(b));
    this.placeBosses();

    this.openGates(false);

    // --- camera
    // Camera locked to the hero (no catch-up lag) so the hero never jitters against the pixel grid.
    this.cameras.main.setBounds(0, 0, W * TS, H * TS).startFollow(this.player, false, 1, 1).setRoundPixels(false);
    const fitZoom = () => {
      const { width, height } = this.scale.gameSize;
      // whole-number zoom keeps every pixel the same size, so scrolling is smooth
      this.baseZoom = Math.max(2, Math.round(Math.min(width, height) / 210));
      if (!this.busy) this.cameras.main.setZoom(this.baseZoom);
    };
    // The scene object is reused after Save & quit, so flags from last session (e.g. the menu being open)
    // can linger: clear them, and always apply the starting zoom.
    this.busy = false;
    this.interactTarget = null; this.pendingRef = null; this.zoneId = undefined; this.doorAt = 0; this.talkAt = 0; this.gateMsgAt = 0; this.zoneCheckAt = 0;
    fitZoom();
    this.cameras.main.setZoom(this.baseZoom).setRotation(0);
    this.scale.on('resize', fitZoom);
    this.events.once('shutdown', () => this.scale.off('resize', fitZoom));

    // --- input
    this.keys = this.input.keyboard.addKeys('W,A,S,D,E,SPACE,ENTER');
    this.input.keyboard.clearCaptures();
    // Catch even very quick taps of the interact keys.
    this.talkQueued = false;
    for (const k of ['E', 'SPACE', 'ENTER']) this.input.keyboard.on(`keydown-${k}`, (e) => {
      if (/INPUT|TEXTAREA|SELECT|BUTTON/.test(e?.target?.tagName || '')) return;
      if (!this.busy) this.talkQueued = true;
    });
    this.safeUntil = Math.max(this.safeUntil || 0, this.game.loop.time + 1500);
    this.busy = false;

    this.zoneLabel = null;
    this.checkZone(true);

    this.time.addEvent({ delay: 15000, loop: true, callback: () => this.persistPos() });
    this.time.addEvent({ delay: 5000, loop: true, callback: () => this.checkBossReturns() });
    // minimap in the HUD
    this.time.addEvent({ delay: 200, loop: true, callback: () => {
      const cv = document.querySelector('#hud .minimap canvas');
      if (cv && this.player) drawMinimap(this, cv);
    } });
    this.events.on('wake', (_sys, result) => this.afterBattle(result));
    this.events.on('resume', () => { this.player.setVelocity(0); this.safeUntil = Math.max(this.safeUntil || 0, this.game.loop.time + 600); });

    if (this.region === 1 && !save.seenAct2) {
      save.seenAct2 = true;
      this.app.persist();
      this.time.delayedCall(400, async () => {
        this.busy = true;
        await dialog('Salt air and gull cries: you have reached Harborlight, gateway to the Far Shores. Same clinic, shop, library and training hall, and your house is right where you left it.\n\nBeyond the harbour: Coral Coast, then Frostpeak (Lv 25), Ember Caldera (Lv 30) and the Astral Archive (Lv 35). Leave your house any time to sail back to Studyville.', ['Let’s go!'], { speaker: 'Sage Mira' });
        this.busy = false;
      });
    } else if (this.region === 2 && !save.seenAct3) {
      save.seenAct3 = true;
      this.app.persist();
      this.time.delayedCall(400, async () => {
        this.busy = true;
        await dialog('Neon hums and a thousand screens flicker: welcome to Cipher City, where the monsters are made of code. Clinic, shop, library, training hall, the Vault and your house are all here.\n\nOut in the streets: the Neon District, then the Server Farm (Lv 45), the Skyline Rooftops (Lv 50) and, at the very heart of it all, The Mainframe (Lv 55). Leave your house any time to head back to the other towns.', ['Let’s go!'], { speaker: 'Sage Mira' });
        this.busy = false;
      });
    } else if (!save.seenIntro) {
      this.time.delayedCall(300, () => this.runIntro());
    } else {
      this.time.delayedCall(300, () => this.openPendingFiles());
    }

    // the rune circles linking the acts: each glows when it can take you across
    for (const pt of portalsIn(this.region)) {
      const open = regionUnlocked(save, Math.max(pt.region, pt.to));
      const col = pt.to === 2 || pt.region === 2 ? 0x3df2ff : 0x9b7bff;
      const glow = this.add.circle(pt.at[0] * TS + 8, pt.at[1] * TS + 8, 9, open ? col : 0x555566, open ? 0.45 : 0.2).setDepth(2);
      if (open) this.tweens.add({ targets: glow, scale: 1.5, alpha: 0.1, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    this.portalAt = this.game.loop.time + 1500; // don't bounce straight back after arriving
    // each building gets its own outside (drawn over the plain roof/wall tiles that handle collisions)
    for (const b of BUILDINGS) {
      const key = `bld-${b.id}`;
      if (!this.textures.exists(key)) this.textures.addCanvas(key, drawBuilding(b.id));
      this.add.image((b.door[0] - 1) * TS, (b.door[1] + 1) * TS, key).setOrigin(0, 1).setDepth(1);
    }
    // building signs, on the plaque under each roof
    for (const b of BUILDINGS) {
      const sign = this.add.text(b.door[0] * TS + 8, b.door[1] * TS - 2.5, b.sign, {
        fontFamily: 'system-ui, sans-serif', fontSize: '5px', fontStyle: 'bold', color: '#ffffff', stroke: '#1b1b2a', strokeThickness: 1.5,
      }).setOrigin(0.5).setResolution(8).setDepth(30);
      sign.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
    }
  }

  // ------------------------------------------------------------ helpers

  /** Study files picked on the slot screen go straight into the Add-material screen. */
  openPendingFiles() {
    const files = this.app.pendingStudyFiles;
    if (!files) return;
    this.app.pendingStudyFiles = null;
    // wait a frame so a just-resumed scene counts as active
    this.time.delayedCall(150, () => this.app.openMenu('add', files));
  }

  tileAt(x, y) {
    return [Math.floor(x / TS), Math.floor(y / TS)];
  }

  /** Through a rune circle to another act, arriving beside its twin. */
  async travel(region) {
    this.busy = true;
    this.player.setVelocity(0);
    releaseDpad(this.app);
    audio.sfxPlay('levelup');
    const save = this.app.save, dest = portalArrival(this.region, region).arrive;
    const arrive = () => { save.region = region; save.pos = { x: dest[0] * TS + 8, y: dest[1] * TS + 8 }; this.app.persist(); };
    this.travelling = true; // nothing may save this town's position over the destination while we fade
    arrive();
    this.cameras.main.flash(250, 200, 180, 255);
    await wipe('in');
    arrive();
    this.scene.restart();
    wipe('out');
  }

  persistPos() {
    if (!this.player || this.travelling) return;
    this.app.save.pos = { x: Math.round(this.player.x), y: Math.round(this.player.y) };
    this.app.persist();
  }

  spawnEnemy(zoneId) {
    const z = ZONES[zoneId];
    const [px, py] = this.player ? this.tileAt(this.player.x, this.player.y) : SPAWN;
    const options = this.reachable.filter(([x, y]) => zoneAt(x, y, this.region) === zoneId && !inTown(x, y) && Math.hypot(x - px, y - py) > 7 && Math.hypot(x - SPAWN[0], y - SPAWN[1]) > 9);
    if (!options.length) return;
    const [tx, ty] = pick(options);
    const type = pick(z.enemies);
    const e = this.enemies.create(tx * TS + 8, ty * TS + 8, `enemy-${type}`, 0).setDepth(8);
    e.play(`enemy-${type}-idle`);
    e.body.setSize(12, 10).setOffset(2, 5);
    e.setCollideWorldBounds(true);
    e.etype = type;
    e.zone = zoneId;
    e.flying = FLYING.has(type);
    e.home = { x: e.x, y: e.y };
    e.nextMove = 0;
    e.lastPos = { x: e.x, y: e.y, t: 0 };
  }

  /** Guardians stand at their posts; a beaten one comes back for a rematch after a rest. */
  placeBosses() {
    this.bosses.clear(true, true);
    const save = this.app.save;
    const now = Date.now();
    this.bossKey = '';
    this.zones.forEach((z) => {
      const beaten = save.bossesDefeated.includes(z.boss);
      const back = !beaten || now - (save.bossBeatenAt?.[z.boss] || 0) >= REMATCH_MS;
      this.bossKey += back ? '1' : '0';
      if (!back) return;
      const [x, y] = z.bossPos;
      const b = this.bosses.create(x * TS + 8, y * TS + 6, `boss-${z.boss}`, 0).setScale(1.5).setDepth(9);
      b.refreshBody();
      b.play(`boss-${z.boss}-idle`);
      b.btype = z.boss;
      b.zone = z.id;
      b.rematch = beaten;
      if (beaten) b.setTint(0xffe9a8); // a golden glow marks a rematch
    });
  }

  /** Brings back rested guardians without disturbing anything else. */
  checkBossReturns() {
    if (this.busy) return;
    const save = this.app.save, now = Date.now();
    const key = this.zones.map((z) => (!save.bossesDefeated.includes(z.boss) || now - (save.bossBeatenAt?.[z.boss] || 0) >= REMATCH_MS ? '1' : '0')).join('');
    if (key !== this.bossKey) {
      const returned = this.zones.filter((z, i) => key[i] === '1' && this.bossKey[i] === '0');
      this.placeBosses();
      for (const z of returned) toast(`${BOSS_TYPES[z.boss].name} is back for a rematch in the ${z.name}!`, 4000);
    }
  }

  openGates(announce = true) {
    const lv = this.app.save.level;
    const opened = (this.app.save.gatesOpened ??= []);
    for (const g of this.gates) {
      if (lv < g.level && !opened.includes(g.id)) continue;
      if (!opened.includes(g.id)) opened.push(g.id);
      const [x, y] = g.tiles[0];
      if (this.layer.getTileAt(x, y)?.index !== T.GATE) continue;
      for (const [gx, gy] of g.tiles) this.layer.putTileAt(T.GATE_OPEN, gx, gy);
      if (announce) {
        audio.sfxPlay('gate');
        toast(`The gate to ${g.to} has opened!`, 3500);
      }
    }
  }

  checkZone(force = false) {
    const [tx, ty] = this.tileAt(this.player.x, this.player.y);
    const zid = zoneAt(tx, ty, this.region);
    const label = inTown(tx, ty) ? this.townName : ZONES[zid].name;
    if (label !== this.zoneLabel || force) {
      this.zoneLabel = label;
      showZoneBanner(label);
    }
    if (zid !== this.zoneId || force) {
      this.zoneId = zid;
      audio.play(ZONES[zid].music);
    }
  }

  // ------------------------------------------------------------ events

  onBump(tile) {
    if (tile?.index === T.DOOR) {
      const b = BUILDINGS.find((b) => b.door[0] === tile.x && b.door[1] === tile.y);
      if (b && this.player.body.blocked.up) this.enterBuilding(b);
      return;
    }
    if (tile?.index !== T.GATE) return;
    if (this.game.loop.time < (this.gateMsgAt || 0)) return;
    this.gateMsgAt = this.game.loop.time + 2500;
    const g = this.gates.find((g) => g.tiles.some(([x, y]) => x === tile.x && y === tile.y));
    if (g) {
      audio.sfxPlay('gate');
      toast(`🔒 Sealed. Reach Lv ${g.level} to enter ${g.to}.`);
    }
  }

  enterBuilding(b) {
    if (this.busy || this.game.loop.time < (this.doorAt || 0)) return;
    this.busy = true;
    this.player.setVelocity(0);
    releaseDpad(this.app);
    audio.sfxPlay('gate');
    const exitPos = () => this.player.setPosition(b.door[0] * TS + 8, (b.door[1] + 1) * TS + 9);
    if (b.id === 'home') {
      this.homeDoorstep = exitPos; // used if you Save & quit from inside
      // your house is its own little scene you can walk around in
      this.cameras.main.fadeOut(200, 0, 0, 0);
      this.cameras.main.once('camerafadeoutcomplete', () => {
        this.scene.sleep();
        this.cameras.main.resetFX();
        this.scene.launch('Home', {
          playerKey: this.pk,
          onLeave: async () => {
            // once Act II is open, the door can take you to either town (your house is in both)
            if (regionUnlocked(this.app.save, 1)) {
              const i = await showTravel(this.app, this.region);
              if (i !== this.region && REGIONS[i]) {
                const save = this.app.save;
                const arrive = () => { save.region = i; save.pos = { x: b.door[0] * TS + 8, y: (b.door[1] + 1) * TS + 9 }; this.app.persist(); }; // same doorstep in every town
                this.travelling = true;
                arrive();
                await wipe('in');
                arrive();
                this.scene.restart(); // rebuilds the map, monsters and guardians for the other town
                wipe('out');
                return;
              }
            }
            this.scene.wake();
            exitPos();
            this.doorAt = this.game.loop.time + 800;
            this.safeUntil = Math.max(this.safeUntil || 0, this.game.loop.time + 1200);
            this.cameras.main.fadeIn(200);
            this.busy = false;
            releaseDpad(this.app);
            audio.play(this.zoneSong?.() || 'meadow');
            updateHud(this.app);
          },
        });
      });
      return;
    }
    const leave = (then) => {
      clearAllScreens();
      exitPos();
      this.doorAt = this.game.loop.time + 800;
      this.safeUntil = Math.max(this.safeUntil || 0, this.game.loop.time + 1200);
      this.scene.resume();
      this.cameras.main.fadeIn(200);
      this.busy = false;
      updateHud(this.app);
      then?.();
    };
    const again = () => showBuilding(this.app, b, actions, () => leave());
    const actions = {
      add: () => showAddMaterial(this.app, again),
      library: () => showLibrary(this.app, again),
      practice: () => leave(() => this.time.delayedCall(250, () => this.startPractice())),
      vault: () => leave(() => this.time.delayedCall(250, () => this.startVault())),
    };
    this.cameras.main.fadeOut(200, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.scene.pause();
      this.cameras.main.resetFX();
      again();
    });
  }

  startVault() {
    if (!activeItems(this.app.save).length) return toast('Check a deck in the library first!');
    this.startBattle({ ...vaultFloor(this.app.save, 1, 0), ref: null });
  }

  startPractice() {
    if (!activeItems(this.app.save).length) return toast('Check a deck in the library first!');
    this.startBattle({ type: 'slime', zone: 0, boss: false, practice: true, ref: null });
  }

  async runIntro() {
    const save = this.app.save;
    this.busy = true;
    releaseDpad(this.app);
    this.scene.pause();
    await showStory(save.name);
    const touch = window.matchMedia?.('(pointer: coarse)').matches;
    const lines = [
      `Welcome to Studyville, ${save.name}! I’m Sage Mira. ${touch ? 'Use the D-pad in the bottom-left corner to walk.' : 'Use W, A, S and D to walk.'} Walk up to people and ${touch ? 'tap Talk' : 'press E'} to talk. Walk into doors to go inside.`,
      'Out past the village, monsters attack with questions from your study decks. Answer right and you strike. Answer wrong and they strike you, but you’ll see the right answer, so you learn either way.',
      'Correct answers build Focus ◆. Spend it on abilities: you start with Attack, learn Hint at level 2, Brain Blast at level 3, and more as you grow.',
      'Our buildings: the Clinic heals you for free, the Shop sells potions and gear, the Great Library keeps your decks, and my Training Hall has flashcards and practice battles.',
      'You start with a Cybersecurity deck. To study your own classes, bring Quizlet sets, PowerPoints or PDFs to the Library, or tap 📚 anytime.',
    ];
    for (const l of lines) await dialog(l, ['Next ▶'], { speaker: 'Sage Mira' });
    const c = await dialog('Want to try a practice battle first? You can’t lose anything.', ['Practice battle!', 'I’ll explore']);
    save.seenIntro = true;
    this.app.persist();
    this.scene.resume();
    this.busy = false;
    if (c === 0) this.time.delayedCall(200, () => this.startPractice());
    else this.openPendingFiles();
  }

  async modal(fn) {
    this.busy = true;
    releaseDpad(this.app);
    this.player.setVelocity(0);
    this.scene.pause();
    try {
      await fn();
    } finally {
      this.busy = false;
      // The key that closed the dialog (Enter/Space) must not reopen it.
      for (const k of ['E', 'SPACE', 'ENTER']) this.keys[k].reset();
      this.talkQueued = false;
      this.app.consumeAction?.();
      this.talkAt = this.game.loop.time + 250;
      this.scene.resume();
      updateHud(this.app);
    }
  }

  talk(n) {
    if (this.busy || this.game.loop.time < (this.talkAt || 0)) return;
    const save = this.app.save;
    let after = null;
    this.modal(async () => {
      if (n.id === 'healer') {
        save.hp = derivedStats(save).maxHp;
        audio.sfxPlay('heal');
        this.app.persist();
        await dialog('You look exhausted! There — HP fully restored. Come back anytime, it’s free.', ['Thanks!'], { speaker: n.name });
      } else if (n.id === 'shop') {
        let again = true;
        while (again) {
          const c = await dialog(`Potions heal half your HP in battle. 10 gold each.\nYou have ${save.gold} gold and ${save.potions} potion${save.potions === 1 ? '' : 's'}.`, ['Buy 1 (10g)', 'Buy 5 (45g)', 'Leave'], { speaker: n.name });
          const [qty, cost] = c === 0 ? [1, 10] : c === 1 ? [5, 45] : [0, 0];
          if (!qty) again = false;
          else if (save.gold < cost) { toast('Not enough gold — win more battles!'); }
          else { save.gold -= cost; save.potions += qty; audio.sfxPlay('coin'); this.app.persist(); updateHud(this.app); }
        }
      } else if (n.id === 'librarian') {
        const c = await dialog('Bring me your Quizlet sets, PowerPoints or notes and I’ll bind them into decks the monsters will quiz you on.', ['Open library', 'Bye'], { speaker: n.name });
        if (c === 0) after = () => this.app.openMenu('library');
      } else if (n.id === 'sage') {
        this.tipIdx = ((this.tipIdx ?? -1) + 1) % TIPS.length;
        await dialog(TIPS[this.tipIdx], ['Thanks'], { speaker: n.name });
      }
    }).then(() => after?.());
  }

  encounter(e) {
    if (this.busy || this.game.loop.time < this.safeUntil || !e.active) return;
    const fixMsg = needsFixMessage(this.app.save);
    if (fixMsg) {
      this.safeUntil = Math.max(this.safeUntil || 0, this.game.loop.time + 4000);
      toast(fixMsg, 5000);
      return;
    }
    if (!activeItems(this.app.save).length) {
      this.safeUntil = Math.max(this.safeUntil || 0, this.game.loop.time + 3000);
      toast('Your spellbook is empty! Tap 📚 and check a deck (or add one) so monsters have something to ask.', 4000);
      return;
    }
    this.startBattle({ type: e.etype, zone: e.zone, boss: false, ref: e });
  }

  challengeBoss(b) {
    if (this.busy || this.game.loop.time < this.safeUntil) return;
    this.safeUntil = Math.max(this.safeUntil || 0, this.game.loop.time + 1500);
    const save = this.app.save;
    if (!activeItems(save).length) return toast('Check a deck in 📚 first!');
    const rec = BOSS_LEVEL[b.zone];
    this.modal(async () => {
      const c = await dialog(
        b.rematch
          ? `${BOSS_TYPES[b.btype].name} is back for a rematch! Win again for XP, gold and a big bundle of materials.`
          : `${BOSS_TYPES[b.btype].name} guards this land. Its questions hit hard.\nRecommended level: ${rec}. You are level ${save.level}.`,
        [b.rematch ? 'Rematch!' : 'Fight!', 'Not yet'],
        { speaker: BOSS_TYPES[b.btype].name }
      );
      if (c === 0) this.time.delayedCall(10, () => this.startBattle({ type: b.btype, zone: b.zone, boss: true, rematch: !!b.rematch, ref: b }));
      else this.player.y += 10;
    });
  }

  startBattle(info) {
    this.busy = true;
    releaseDpad(this.app);
    this.pendingRef = info.ref;
    this.player.setVelocity(0);
    this.player.anims.play(`${this.pk}-idle-${this.facing}`, true);
    this.enemies.setVelocity(0, 0);
    this.persistPos();
    audio.sfxPlay('encounter');
    // Battle intro: "!" over the hero, the camera lunges in with a twist, a flash, then pixel blinds.
    this.alert(this.player);
    const cam = this.cameras.main;
    this.app.shake(cam, 220, 0.006);
    this.time.delayedCall(260, () => {
      cam.zoomTo(this.baseZoom * 1.7, 420, 'Cubic.easeIn');
      cam.rotateTo?.(0.12, false, 420, 'Cubic.easeIn');
      cam.flash(120, 255, 255, 255);
      this.time.delayedCall(140, () => cam.flash(120, 255, 255, 255));
      wipe('in').then(() => {
        this.scene.sleep();
        this.resetCamera();
        this.scene.launch('Battle', { type: info.type, zone: info.zone, boss: info.boss, rematch: info.rematch, practice: info.practice, duo: info.duo, vault: info.vault });
      });
    });
  }

  /** A little "!" when a monster spots you. */
  alert(e) {
    const t = this.add.text(e.x, e.y - (e === this.player ? 18 : 14), '!', { fontFamily: 'system-ui, sans-serif', fontSize: '12px', fontStyle: 'bold', color: '#ffeb3b', stroke: '#1b1b2a', strokeThickness: 3 })
      .setOrigin(0.5).setDepth(40).setResolution(8);
    t.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.tweens.add({ targets: t, y: t.y - 6, alpha: 0, duration: 700, delay: 300, onComplete: () => t.destroy() });
  }

  /** After any battle: 5 seconds of safety, nearby monsters scatter, and the hero blinks. */
  graceAfterBattle() {
    const now = this.game.loop.time;
    this.safeUntil = now + 5000;
    this.enemies.children.iterate((e) => {
      if (!e?.body) return;
      const d = Phaser.Math.Distance.Between(e.x, e.y, this.player.x, this.player.y);
      e.chasing = false;
      if (d < 200) e.chaseCooldown = now + 7000;
      if (d < 96) {
        // send it off toward home, or straight away from the player if home is close by
        const homeD = Phaser.Math.Distance.Between(e.home.x, e.home.y, this.player.x, this.player.y);
        if (homeD > 96) this.physics.moveTo(e, e.home.x, e.home.y, 45);
        else { const a = Phaser.Math.Angle.Between(this.player.x, this.player.y, e.x, e.y); e.setVelocity(Math.cos(a) * 45, Math.sin(a) * 45); }
        e.returnUntil = now + 2500;
      }
    });
    this.tweens.killTweensOf(this.player);
    this.player.setAlpha(1);
    this.tweens.add({ targets: this.player, alpha: 0.35, duration: 160, yoyo: true, repeat: 14, onComplete: () => this.player.setAlpha(1) });
  }

  /** Stops the battle-intro lunge (zoom + twist) wherever it got to, and puts the camera back to normal. */
  resetCamera() {
    const cam = this.cameras.main;
    cam.zoomEffect?.reset();
    cam.rotateToEffect?.reset();
    cam.flashEffect?.reset();
    cam.setZoom(this.baseZoom).setRotation(0);
  }

  afterBattle(result = {}) {
    this.busy = false;
    this.resetCamera(); // also catches a window resize during the battle
    this.player.setVelocity(0);
    this.graceAfterBattle();
    const ref = this.pendingRef;
    this.pendingRef = null;
    if (result.outcome === 'won' && ref) {
      if (result.boss) {
        this.placeBosses();
      } else {
        const z = ref.zone;
        ref.destroy();
        this.time.delayedCall(25000, () => this.spawnEnemy(z));
      }
    }
    if (result.outcome === 'lost') {
      this.player.setPosition(SPAWN[0] * TS + 8, SPAWN[1] * TS + 8);
    }
    if (result.outcome === 'fled' && ref?.body) {
      // nudge the enemy away
      ref.setPosition(ref.x + (ref.x > this.player.x ? 24 : -24), ref.y);
    }
    if (result.practice && !this.app.save.practiceDone) {
      this.app.save.practiceDone = true;
      this.time.delayedCall(300, () => this.modal(() => dialog('Nicely done! Real monsters roam outside the village. Gates open at levels 5, 10 and 15. Come back to the Clinic whenever you’re hurt.', ['Let’s go!'], { speaker: 'Sage Mira' })).then(() => this.openPendingFiles()));
    }
    this.openGates(true);
    this.zoneId = -1;
    this.checkZone();
    this.persistPos();
    updateHud(this.app);
  }

  refreshLook() {
    const old = this.pk;
    this.pk = buildPlayerTexture(this, this.app.save.look);
    this.player.anims.stop();
    this.player.setTexture(this.pk, frameOf(this.facing, 0));
    this.player.anims.play(`${this.pk}-idle-${this.facing}`, true);
    this.time.delayedCall(50, () => dropPlayerTexture(this, old)); // after nothing draws the old sheet
  }

  /** Finds who you're facing, shows the "E Talk" prompt, and talks on E / Space / Enter / the touch button. */
  updateInteract() {
    const dirs = [[0, 1], [-1, 0], [1, 0], [0, -1]];
    const [fx, fy] = dirs[this.facing];
    const px = this.player.x + fx * 10, py = this.player.y + 8 + fy * 10;
    let best = null, bestD = 18;
    const consider = (s, kind) => {
      const d = Phaser.Math.Distance.Between(px, py, s.x, (s.baseY ?? s.y) + 8);
      if (d < bestD) { bestD = d; best = { s, kind }; }
    };
    this.npcs.children.iterate((s) => consider(s, 'npc'));
    this.villagers.children.iterate((v) => consider(v, 'villager'));
    this.interactTarget = best;

    const el = this.app.interactEl;
    if (el) {
      if (best) {
        const cam = this.cameras.main;
        const sx = (best.s.x - cam.worldView.x) * cam.zoom;
        const sy = ((best.s.baseY ?? best.s.y) - 14 - cam.worldView.y) * cam.zoom;
        el.style.transform = `translate(${Math.round(sx)}px, ${Math.round(sy)}px) translate(-50%, -100%)`;
        el.hidden = false;
      } else el.hidden = true;
    }
    this.app.setActionReady?.(!!best);

    const pressed = this.talkQueued || this.app.consumeAction?.();
    this.talkQueued = false;
    if (pressed && best && this.game.loop.time >= (this.talkAt || 0)) {
      if (el) el.hidden = true;
      if (best.kind === 'npc') this.talk(best.s.npc);
      else this.chat(best.s);
    }
  }

  updateNpcs(time) {
    const px = this.player.x, py = this.player.y;
    const faceToward = (dx, dy) => (Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : dy < 0 ? 3 : 0);
    this.npcs.children.iterate((s) => {
      const dx = px - s.x, dy = py - s.baseY;
      if (Math.hypot(dx, dy) < 40) {
        s.anims.play(`${s.texture.key}-idle-${faceToward(dx, dy)}`, true);
      } else if (time > s.nextLook) {
        s.nextLook = time + Phaser.Math.Between(1500, 4000);
        s.anims.play(`${s.texture.key}-idle-${Phaser.Math.Between(0, 3)}`, true);
      }
    });
    this.villagers.children.iterate((v) => {
      if (this.interactTarget?.s === v) { v.setVelocity(0); v.nextMove = time + 1500; }
      if (time > v.nextMove) {
        v.nextMove = time + Phaser.Math.Between(1200, 3200);
        if (Math.random() < 0.4) v.setVelocity(0);
        else {
          const dir = Phaser.Math.Between(0, 3);
          const vel = [[0, 1], [-1, 0], [1, 0], [0, -1]][dir];
          v.setVelocity(vel[0] * 28, vel[1] * 28);
          v.facing = dir;
        }
      }
      const [tx, ty] = this.tileAt(v.x + v.body.velocity.x * 0.3, v.y + v.body.velocity.y * 0.3);
      if (!inTown(tx, ty) || v.body.blocked.none === false) {
        v.setVelocity(0);
        v.nextMove = Math.min(v.nextMove, time + 400);
      }
      if (v.body.velocity.length() > 1) v.anims.play(`${v.key}-walk-${v.facing}`, true);
      else {
        const dx = px - v.x, dy = py - v.y;
        const fd = Math.hypot(dx, dy) < 32 ? faceToward(dx, dy) : v.facing;
        v.anims.play(`${v.key}-idle-${fd}`, true);
      }
      v.setDepth(10 + v.y / 1000);
    });
  }

  chat(v) {
    if (this.busy || this.game.loop.time < (this.talkAt || 0)) return;
    v.setVelocity(0);
    this.villagerLine = ((this.villagerLine ?? Phaser.Math.Between(0, 5)) + 1) % VILLAGER_LINES.length;
    this.modal(() => dialog(VILLAGER_LINES[this.villagerLine], ['Bye'], { speaker: 'Villager' }));
  }

  // ------------------------------------------------------------ loop

  update(time) {
    if (this.busy) {
      if (this.app.interactEl) this.app.interactEl.hidden = true;
      return;
    }
    const k = this.keys;
    let vx = 0, vy = 0;
    // WASD only (arrow keys don't move the hero)
    if (k.A.isDown) vx -= 1;
    if (k.D.isDown) vx += 1;
    if (k.W.isDown) vy -= 1;
    if (k.S.isDown) vy += 1;

    const pad = this.app.dpad;
    if (pad) {
      if (pad.left) vx -= 1;
      if (pad.right) vx += 1;
      if (pad.up) vy -= 1;
      if (pad.down) vy += 1;
      vx = Math.max(-1, Math.min(1, vx));
      vy = Math.max(-1, Math.min(1, vy));
    }

    const len = Math.hypot(vx, vy);
    if (len > 0) {
      const nx = vx / Math.max(1, len), ny = vy / Math.max(1, len);
      this.player.setVelocity(nx * SPEED, ny * SPEED);
      this.facing = Math.abs(vx) > Math.abs(vy) ? (vx < 0 ? 1 : 2) : vy < 0 ? 3 : 0;
      this.player.anims.play(`${this.pk}-walk-${this.facing}`, true);
    } else {
      this.player.setVelocity(0);
      this.player.anims.play(`${this.pk}-idle-${this.facing}`, true);
    }
    this.player.setDepth(10 + this.player.y / 1000);

    // enemies wander, and chase when close
    const [ptx, pty] = this.tileAt(this.player.x, this.player.y);
    const portal = portalsIn(this.region).find((p) => p.at[0] === ptx && p.at[1] === pty);
    if (!this.busy && portal && time > (this.portalAt || 0)) {
      this.portalAt = time + 2500;
      const far = Math.max(portal.region, portal.to);
      if (regionUnlocked(this.app.save, far)) this.travel(portal.to);
      else toast(`The rune circle is dark. Defeat the ${far === 1 ? 'Lich King' : 'Grand Archon'} to awaken it.`);
    }
    const pz = zoneAt(ptx, pty, this.region);
    const safe = inTown(ptx, pty);
    this.enemies.children.iterate((e) => {
      if (!e?.body) return;
      const [ex, ey] = this.tileAt(e.x, e.y);
      const strayed = zoneAt(ex, ey, this.region) !== e.zone || inTown(ex, ey);

      if (strayed) {
        // head back home instead of bouncing at the border
        this.physics.moveTo(e, e.home.x, e.home.y, 40);
        e.returnUntil = time + 1200;
        e.chaseCooldown = time + 2500;
      } else if (time < (e.returnUntil || 0)) {
        // finishing the trip home
      } else {
        const d = Phaser.Math.Distance.Between(e.x, e.y, this.player.x, this.player.y);
        // Lazy monsters: they notice you only within ~2 tiles, chase slowly for at most 2.5 s,
        // never stray more than 4 tiles from home, then rest for 6 s before they'll chase again.
        const fromHome = Phaser.Math.Distance.Between(e.x, e.y, e.home.x, e.home.y);
        const able = !safe && pz === e.zone && time > this.safeUntil && time > (e.chaseCooldown || 0);
        if (able && !e.chasing && d < 36 && fromHome < 64) { e.chasing = true; e.chaseEnd = time + 2500; this.alert(e); }
        if (e.chasing && (!able || d > 56 || time > e.chaseEnd || fromHome > 64)) {
          e.chasing = false;
          e.chaseCooldown = time + 6000;
          this.physics.moveTo(e, e.home.x, e.home.y, 28);
          e.returnUntil = time + 1500;
        }
        const canChase = e.chasing;
        if (canChase && d < 7) {
          e.setVelocity(0); // arrived: don't twitch on top of the player
        } else if (canChase) {
          this.physics.moveToObject(e, this.player, 30);
        } else if (time > e.nextMove) {
          e.nextMove = time + Phaser.Math.Between(900, 2200);
          if (Phaser.Math.Distance.Between(e.x, e.y, e.home.x, e.home.y) > 64) this.physics.moveTo(e, e.home.x, e.home.y, 24);
          else if (Math.random() < 0.3) e.setVelocity(0);
          else {
            const a = Math.random() * Math.PI * 2;
            const sp = e.flying ? 30 : 24;
            e.setVelocity(Math.cos(a) * sp, Math.sin(a) * sp);
          }
        }
      }

      // stuck check: moving but not getting anywhere -> pick a new way
      if (time - e.lastPos.t > 700) {
        const moved = Math.hypot(e.x - e.lastPos.x, e.y - e.lastPos.y);
        const speed = e.body.velocity.length();
        const nearPlayer = Phaser.Math.Distance.Between(e.x, e.y, this.player.x, this.player.y) < 12;
        if (speed > 5 && moved < 2 && !nearPlayer) {
          const b = e.body.blocked;
          const a = Math.atan2(b.up ? 1 : b.down ? -1 : Math.random() - 0.5, b.left ? 1 : b.right ? -1 : Math.random() - 0.5);
          e.setVelocity(Math.cos(a) * 26, Math.sin(a) * 26);
          e.nextMove = time + 900;
          e.chaseCooldown = time + 1500;
          e.returnUntil = 0;
        }
        e.lastPos = { x: e.x, y: e.y, t: time };
      }

      if (Math.abs(e.body.velocity.x) > 3) e.setFlipX(e.body.velocity.x < 0);
      e.setDepth(8 + e.y / 1000);
    });

    this.updateNpcs(time);
    this.updateInteract();

    if (time > (this.zoneCheckAt || 0)) {
      this.zoneCheckAt = time + 250;
      this.checkZone();
    }
  }
}

export { ENEMY_TYPES };
