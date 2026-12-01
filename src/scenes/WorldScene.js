import Phaser from 'phaser';
import { T, BLOCKING, ENEMY_TYPES, BOSS_TYPES } from '../art.js';
import { audio } from '../audio.js';
import { buildWorld, ZONES, GATES, NPCS, SPAWN, zoneAt, inTown, W, H } from '../world.js';
import { buildStaticTextures, buildPlayerTexture } from '../textures.js';
import { activeItems, derivedStats } from '../state.js';
import { dialog, toast, showZoneBanner, updateHud } from '../ui.js';
import { pick } from '../util.js';

const TS = 16;
const SPEED = 82;
const BOSS_LEVEL = [2, 5, 9, 13];
const TIPS = [
  'Answer quickly for a critical hit — fast recall means you really know it.',
  'Cards you miss come back more often until you master them. That is spaced repetition at work.',
  'Gates open at levels 3, 6 and 10. Each zone has a crowned guardian — beat it for a big reward.',
  'Only the decks you check in the library show up in battle. Check just one to cram for a single exam.',
  'Level ups give 3 stat points. Spend them under Menu → Character.',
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
    buildPlayerTexture(this, save.look);

    // --- map
    const { map, reachable } = buildWorld();
    this.reachable = reachable;
    const tm = this.make.tilemap({ data: map, tileWidth: TS, tileHeight: TS });
    const tiles = tm.addTilesetImage('tiles', 'tiles', TS, TS, 0, 0);
    this.layer = tm.createLayer(0, tiles, 0, 0);
    this.layer.setCollision(BLOCKING);
    this.physics.world.setBounds(0, 0, W * TS, H * TS);

    // --- player
    const pos = save.pos || { x: SPAWN[0] * TS + 8, y: SPAWN[1] * TS + 8 };
    this.player = this.physics.add.sprite(pos.x, pos.y, 'player', 0).setDepth(10);
    this.player.body.setSize(10, 7).setOffset(3, 8);
    this.player.setCollideWorldBounds(true);
    this.facing = 0;
    this.physics.add.collider(this.player, this.layer, (_p, tile) => this.onBump(tile));

    // --- NPCs
    this.npcs = this.physics.add.staticGroup();
    for (const n of NPCS) {
      const s = this.npcs.create(n.x * TS + 8, n.y * TS + 8, `npc-${n.id}`, 0).setDepth(9);
      s.npc = n;
      s.body.setSize(14, 14);
    }
    this.physics.add.collider(this.player, this.npcs, (_p, npc) => this.talk(npc.npc));

    // --- enemies & bosses
    this.enemies = this.physics.add.group();
    this.physics.add.collider(this.enemies, this.layer);
    this.physics.add.overlap(this.player, this.enemies, (_p, e) => this.encounter(e));
    for (const z of ZONES) for (let i = 0; i < (z.id === 0 ? 7 : 8); i++) this.spawnEnemy(z.id);
    this.bosses = this.physics.add.staticGroup();
    this.physics.add.collider(this.player, this.bosses, (_p, b) => this.challengeBoss(b));
    this.placeBosses();

    this.openGates(false);

    // --- camera
    this.cameras.main.setBounds(0, 0, W * TS, H * TS).startFollow(this.player, true, 0.15, 0.15).setRoundPixels(true);
    const fitZoom = () => {
      const { width, height } = this.scale.gameSize;
      this.cameras.main.setZoom(Math.max(1.5, Math.min(width, height) / 210));
    };
    fitZoom();
    this.scale.on('resize', fitZoom);
    this.events.once('shutdown', () => this.scale.off('resize', fitZoom));

    // --- input
    this.keys = this.input.keyboard.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT');
    this.input.keyboard.clearCaptures();
    this.safeUntil = this.time.now + 1500;
    this.busy = false;

    this.zoneLabel = null;
    this.checkZone(true);

    this.time.addEvent({ delay: 15000, loop: true, callback: () => this.persistPos() });
    this.events.on('wake', (_sys, result) => this.afterBattle(result));
    this.events.on('resume', () => { this.player.setVelocity(0); this.safeUntil = this.time.now + 600; });

    if (!save.seenIntro) {
      this.time.delayedCall(400, async () => {
        this.busy = true;
        this.scene.pause();
        await dialog(
          `Welcome to Studyville, ${save.name}! Monsters here don't just fight — they quiz you. Answer correctly to strike; miss and they strike you.\n\n` +
            `You start with a Cybersecurity deck. Tap 📚 (or visit Librarian Oz) to add your own Quizlet sets, PowerPoints or notes.`,
          ['Let’s go!'],
          { speaker: 'Sage Mira' }
        );
        save.seenIntro = true;
        this.app.persist();
        this.busy = false;
        this.scene.resume();
        this.openPendingFiles();
      });
    } else {
      this.time.delayedCall(300, () => this.openPendingFiles());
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

  persistPos() {
    if (!this.player) return;
    this.app.save.pos = { x: Math.round(this.player.x), y: Math.round(this.player.y) };
    this.app.persist();
  }

  spawnEnemy(zoneId) {
    const z = ZONES[zoneId];
    const [px, py] = this.player ? this.tileAt(this.player.x, this.player.y) : SPAWN;
    const options = this.reachable.filter(([x, y]) => zoneAt(x, y) === zoneId && !inTown(x, y) && Math.hypot(x - px, y - py) > 7 && Math.hypot(x - SPAWN[0], y - SPAWN[1]) > 9);
    if (!options.length) return;
    const [tx, ty] = pick(options);
    const type = pick(z.enemies);
    const e = this.enemies.create(tx * TS + 8, ty * TS + 8, `enemy-${type}`, 0).setDepth(8);
    e.play(`enemy-${type}-idle`);
    e.body.setSize(12, 10).setOffset(2, 5);
    e.setCollideWorldBounds(true);
    e.etype = type;
    e.zone = zoneId;
    e.nextMove = 0;
  }

  placeBosses() {
    this.bosses.clear(true, true);
    ZONES.forEach((z) => {
      if (this.app.save.bossesDefeated.includes(z.boss)) return;
      const [x, y] = z.bossPos;
      const b = this.bosses.create(x * TS + 8, y * TS + 6, `boss-${z.boss}`, 0).setScale(1.5).setDepth(9);
      b.refreshBody();
      b.play(`boss-${z.boss}-idle`);
      b.btype = z.boss;
      b.zone = z.id;
    });
  }

  openGates(announce = true) {
    const lv = this.app.save.level;
    for (const g of GATES) {
      if (lv < g.level) continue;
      const [x, y] = g.tiles[0];
      if (this.layer.getTileAt(x, y)?.index !== T.GATE) continue;
      for (const [gx, gy] of g.tiles) this.layer.putTileAt(T.GATE_OPEN, gx, gy);
      if (announce) {
        audio.sfxPlay('gate');
        toast(`🔓 The gate to ${g.to} has opened!`, 3500);
      }
    }
  }

  checkZone(force = false) {
    const [tx, ty] = this.tileAt(this.player.x, this.player.y);
    const zid = zoneAt(tx, ty);
    const label = inTown(tx, ty) ? 'Studyville' : ZONES[zid].name;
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
    if (tile?.index !== T.GATE) return;
    if (this.time.now < (this.gateMsgAt || 0)) return;
    this.gateMsgAt = this.time.now + 2500;
    const g = GATES.find((g) => g.tiles.some(([x, y]) => x === tile.x && y === tile.y));
    if (g) {
      audio.sfxPlay('gate');
      toast(`🔒 Sealed. Reach Lv ${g.level} to enter ${g.to}.`);
    }
  }

  async modal(fn) {
    this.busy = true;
    this.player.setVelocity(0);
    this.scene.pause();
    try {
      await fn();
    } finally {
      this.busy = false;
      this.scene.resume();
      updateHud(this.app);
    }
  }

  talk(n) {
    if (this.busy || this.time.now < (this.talkAt || 0)) return;
    this.talkAt = this.time.now + 900;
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
    if (this.busy || this.time.now < this.safeUntil || !e.active) return;
    if (!activeItems(this.app.save).length) {
      this.safeUntil = this.time.now + 3000;
      toast('Your spellbook is empty! Tap 📚 and check a deck (or add one) so monsters have something to ask.', 4000);
      return;
    }
    this.startBattle({ type: e.etype, zone: e.zone, boss: false, ref: e });
  }

  challengeBoss(b) {
    if (this.busy || this.time.now < this.safeUntil) return;
    this.safeUntil = this.time.now + 1500;
    const save = this.app.save;
    if (!activeItems(save).length) return toast('Check a deck in 📚 first!');
    const rec = BOSS_LEVEL[b.zone];
    this.modal(async () => {
      const c = await dialog(
        `${BOSS_TYPES[b.btype].name} guards this land. Its questions hit hard.\nRecommended level: ${rec}. You are level ${save.level}.`,
        ['Fight!', 'Not yet'],
        { speaker: BOSS_TYPES[b.btype].name }
      );
      if (c === 0) this.time.delayedCall(10, () => this.startBattle({ type: b.btype, zone: b.zone, boss: true, ref: b }));
      else this.player.y += 10;
    });
  }

  startBattle(info) {
    this.busy = true;
    this.pendingRef = info.ref;
    this.player.setVelocity(0);
    this.enemies.setVelocity(0, 0);
    this.persistPos();
    audio.sfxPlay('encounter');
    this.cameras.main.flash(250, 255, 255, 255);
    this.time.delayedCall(260, () => {
      this.scene.sleep();
      this.scene.launch('Battle', { type: info.type, zone: info.zone, boss: info.boss });
    });
  }

  afterBattle(result = {}) {
    this.busy = false;
    this.player.setVelocity(0);
    this.safeUntil = this.time.now + 2500;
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
    this.openGates(true);
    this.zoneId = -1;
    this.checkZone();
    this.persistPos();
    updateHud(this.app);
  }

  refreshLook() {
    buildPlayerTexture(this, this.app.save.look);
    this.player.setTexture('player', this.facing * 3);
  }

  // ------------------------------------------------------------ loop

  update(time) {
    if (this.busy) return;
    const k = this.keys;
    let vx = 0, vy = 0;
    if (k.LEFT.isDown || k.A.isDown) vx -= 1;
    if (k.RIGHT.isDown || k.D.isDown) vx += 1;
    if (k.UP.isDown || k.W.isDown) vy -= 1;
    if (k.DOWN.isDown || k.S.isDown) vy += 1;

    const ptr = this.input.activePointer;
    if (!vx && !vy && ptr.isDown) {
      const dx = ptr.worldX - this.player.x, dy = ptr.worldY - this.player.y;
      if (Math.hypot(dx, dy) > 6) {
        if (Math.abs(dx) > 4) vx = Math.sign(dx) * Math.min(1, Math.abs(dx) / 16);
        if (Math.abs(dy) > 4) vy = Math.sign(dy) * Math.min(1, Math.abs(dy) / 16);
      }
    }

    const len = Math.hypot(vx, vy);
    if (len > 0) {
      const nx = vx / Math.max(1, len), ny = vy / Math.max(1, len);
      this.player.setVelocity(nx * SPEED, ny * SPEED);
      this.facing = Math.abs(vx) > Math.abs(vy) ? (vx < 0 ? 1 : 2) : vy < 0 ? 3 : 0;
      this.player.anims.play(`player-walk-${this.facing}`, true);
    } else {
      this.player.setVelocity(0);
      this.player.anims.stop();
      this.player.setFrame(this.facing * 3);
    }
    this.player.setDepth(10 + this.player.y / 1000);

    // enemies wander, and chase when close
    const [ptx, pty] = this.tileAt(this.player.x, this.player.y);
    const pz = zoneAt(ptx, pty);
    const safe = inTown(ptx, pty);
    this.enemies.children.iterate((e) => {
      if (!e) return;
      const [ex, ey] = this.tileAt(e.x, e.y);
      if (zoneAt(ex, ey) !== e.zone || inTown(ex, ey)) {
        e.setVelocity(-e.body.velocity.x || 20, -e.body.velocity.y || 20);
        e.nextMove = time + 600;
        return;
      }
      const d = Phaser.Math.Distance.Between(e.x, e.y, this.player.x, this.player.y);
      if (!safe && pz === e.zone && d < 64 && time > this.safeUntil) {
        this.physics.moveToObject(e, this.player, 38);
      } else if (time > e.nextMove) {
        e.nextMove = time + Phaser.Math.Between(900, 2200);
        if (Math.random() < 0.35) e.setVelocity(0);
        else {
          const a = Math.random() * Math.PI * 2;
          e.setVelocity(Math.cos(a) * 24, Math.sin(a) * 24);
        }
      }
      e.setFlipX(e.body.velocity.x < 0);
    });

    if (time > (this.zoneCheckAt || 0)) {
      this.zoneCheckAt = time + 250;
      this.checkZone();
    }
  }
}

export { ENEMY_TYPES };
