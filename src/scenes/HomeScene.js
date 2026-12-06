import Phaser from 'phaser';
import { FURNITURE, ROOM_W, ROOM_H, WALL_ROWS, DOOR_COLS, drawFurniture, drawRoom, canPlace, blocksDoor, clearDoorway } from '../home.js';
import { showHomePanel, toast } from '../ui.js';
import { audio } from '../audio.js';

const TS = 16, SPEED = 82;

/** Inside your house: walk around, or switch to Decorate to arrange furniture. */
export class HomeScene extends Phaser.Scene {
  constructor() { super('Home'); }

  init(data) {
    this.app = this.registry.get('app');
    this.onLeave = data.onLeave;
    this.pk = data.playerKey;
  }

  create() {
    // the scene object is reused on every visit: clear everything from the last one
    this.leaving = false;
    this.drag = null;
    this.home = this.app.save.home;
    if (clearDoorway(this.home)) { this.app.persist(); toast('Moved some furniture so the door isn\u2019t blocked.'); }
    this.decorating = false;
    this.selected = null;
    this.version = 0;
    this.cameras.main.setBackgroundColor('#1b1b2a');
    this.drawRoomTexture();
    this.room = this.add.image(0, 0, this.roomKey).setOrigin(0).setDepth(0);
    // walls: a dark frame around the room, with the doorway cut out of the bottom
    const g = this.add.graphics().setDepth(2000);
    g.fillStyle(0x3b2a20).fillRect(-6, -6, ROOM_W * TS + 12, 6).fillRect(-6, 0, 6, ROOM_H * TS + 6).fillRect(ROOM_W * TS, 0, 6, ROOM_H * TS + 6);
    g.fillRect(-6, ROOM_H * TS, DOOR_COLS[0] * TS + 6, 6).fillRect((DOOR_COLS[1] + 1) * TS, ROOM_H * TS, (ROOM_W - DOOR_COLS[1] - 1) * TS + 6, 6);
    this.sprites = new Map();
    this.rebuildFurniture();
    this.player = this.add.sprite((DOOR_COLS[0] + 1) * TS, (ROOM_H - 1) * TS + 10, this.pk, 0).setOrigin(0.5, 1);
    this.player.anims.play(`${this.pk}-idle-3`, true);
    this.facing = 3;
    this.sel = this.add.graphics().setDepth(3000);
    this.keys = this.input.keyboard.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,DELETE,BACKSPACE,F');
    // drag furniture while decorating
    this.input.on('pointerdown', (p) => this.pointerDown(p));
    this.input.on('pointermove', (p) => this.pointerMove(p));
    this.input.on('pointerup', () => this.pointerUp());
    this.input.keyboard.on('keydown', (e) => this.keyMove(e));
    this.fit();
    this.scale.on('resize', this.fit, this);
    this.events.once('shutdown', () => { this.scale.off('resize', this.fit, this); this.app.homePanel?.remove(); });
    this.cameras.main.fadeIn(250);
    this.panel = showHomePanel(this.app, this);
    this.fit();
    audio.play('title');
  }

  fit() {
    const { width, height } = this.scale.gameSize;
    const panelH = this.app.homePanel?.offsetHeight || 70;
    const free = Math.max(160, height - panelH - 30);
    const z = Math.max(1, Math.floor(Math.min(width / (ROOM_W * TS + 24), free / (ROOM_H * TS + 24)) * 2) / 2); // half steps keep small screens readable
    // centre the room in the space above the panel
    this.cameras.main.setZoom(z).centerOn((ROOM_W * TS) / 2, (ROOM_H * TS) / 2 + (panelH + 20) / 2 / z);
  }

  drawRoomTexture() {
    this.roomKey = `home-room-${++this.version}`;
    if (this.textures.exists(this.roomKey)) this.textures.remove(this.roomKey); // left over from a previous visit
    this.textures.addCanvas(this.roomKey, drawRoom(this.home));
  }
  refreshRoom() {
    const old = this.roomKey;
    this.drawRoomTexture();
    this.room.setTexture(this.roomKey);
    this.time.delayedCall(50, () => this.textures.exists(old) && this.textures.remove(old));
  }

  furnKey(it) {
    const f = FURNITURE[it.kind], color = it.color || f.tint || '';
    const key = `furn-${it.kind}-${color}-${it.flip ? 1 : 0}`;
    if (!this.textures.exists(key)) this.textures.addCanvas(key, drawFurniture(it.kind, color, it.flip));
    return key;
  }

  /** Re-create furniture sprites from the save. */
  rebuildFurniture() {
    for (const s of this.sprites.values()) s.destroy();
    this.sprites.clear();
    for (const it of this.home.items) {
      const f = FURNITURE[it.kind];
      const s = this.add.image(it.x * TS, (it.y + f.h) * TS, this.furnKey(it)).setOrigin(0, 1);
      s.setDepth(f.layer === 'floor' ? 1 : f.layer === 'wall' ? 2 : 10 + (it.y + f.h) * TS / 1000 * 100);
      s.item = it;
      this.sprites.set(it.id, s);
    }
    this.solid = new Uint8Array(ROOM_W * ROOM_H);
    for (const it of this.home.items) {
      const f = FURNITURE[it.kind];
      if (f.layer !== 'item') continue;
      for (let y = it.y; y < it.y + f.h; y++) for (let x = it.x; x < it.x + f.w; x++) this.solid[y * ROOM_W + x] = 1;
    }
    this.drawSelection();
  }

  // ------------------------------------------------------------- walking
  blockedAt(px, py) {
    const tx = Math.floor(px / TS), ty = Math.floor(py / TS);
    if (ty >= ROOM_H) return !DOOR_COLS.includes(tx);
    if (tx < 0 || tx >= ROOM_W || ty < WALL_ROWS) return true;
    return !!this.solid[ty * ROOM_W + tx];
  }
  feetFree(x, y) { return [[-5, -4], [5, -4], [-5, 0], [5, 0]].every(([dx, dy]) => !this.blockedAt(x + dx, y + dy)); }

  update(_, dtMs) {
    if (this.leaving) return;
    if (this.decorating) { this.player.anims.play(`${this.pk}-idle-${this.facing}`, true); return; }
    const k = this.keys, pad = this.app.dpad || {};
    let vx = (k.D.isDown || pad.right ? 1 : 0) - (k.A.isDown || pad.left ? 1 : 0);
    let vy = (k.S.isDown || pad.down ? 1 : 0) - (k.W.isDown || pad.up ? 1 : 0);
    const len = Math.hypot(vx, vy);
    if (len) {
      const d = (SPEED * dtMs) / 1000 / len;
      const nx = this.player.x + vx * d, ny = this.player.y + vy * d;
      if (this.feetFree(nx, this.player.y)) this.player.x = nx;
      if (this.feetFree(this.player.x, ny)) this.player.y = ny;
      this.facing = Math.abs(vx) > Math.abs(vy) ? (vx < 0 ? 1 : 2) : vy < 0 ? 3 : 0;
      this.player.anims.play(`${this.pk}-walk-${this.facing}`, true);
    } else this.player.anims.play(`${this.pk}-idle-${this.facing}`, true);
    this.player.setDepth(10 + this.player.y / 1000 * 100 + 0.01);
    if (this.player.y > ROOM_H * TS + 4) this.leave();
  }

  leave() {
    if (this.leaving) return;
    this.leaving = true;
    audio.sfxPlay('gate');
    this.app.persist();
    this.cameras.main.fadeOut(200);
    this.cameras.main.once('camerafadeoutcomplete', () => { this.app.homePanel?.remove(); const cb = this.onLeave; this.scene.stop(); cb?.(); });
  }

  // ------------------------------------------------------------- decorating
  setDecorating(on) {
    this.decorating = on;
    if (!on) { this.select(null); this.unstick(); }
    this.drawSelection();
  }

  /** If furniture ended up on top of you, step to the nearest free spot. */
  unstick() {
    if (this.feetFree(this.player.x, this.player.y)) return;
    const cx = Math.floor(this.player.x / TS), cy = Math.floor(this.player.y / TS);
    for (let r = 1; r < 12; r++)
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          const x = (cx + dx) * TS + 8, y = (cy + dy) * TS + 12;
          if (cy + dy < ROOM_H && this.feetFree(x, y)) { this.player.setPosition(x, y); return; }
        }
  }

  select(it) {
    this.selected = it;
    this.drawSelection();
    this.panel?.onSelect(it);
  }

  drawSelection() {
    const g = this.sel;
    if (!g) return;
    g.clear();
    if (!this.decorating) return;
    // faint grid
    g.lineStyle(1, 0xffffff, 0.08);
    for (let x = 0; x <= ROOM_W; x++) g.lineBetween(x * TS, 0, x * TS, ROOM_H * TS);
    for (let y = 0; y <= ROOM_H; y++) g.lineBetween(0, y * TS, ROOM_W * TS, y * TS);
    const it = this.selected;
    if (!it) return;
    const f = FURNITURE[it.kind], ok = canPlace(this.home, it, it.x, it.y);
    g.lineStyle(2, ok ? 0x2ecc71 : 0xe74c3c, 1).strokeRect(it.x * TS, it.y * TS, f.w * TS, f.h * TS);
    g.fillStyle(ok ? 0x2ecc71 : 0xe74c3c, 0.18).fillRect(it.x * TS, it.y * TS, f.w * TS, f.h * TS);
  }

  /** Move the selected piece by a whole number of tiles if it fits there. */
  nudge(dx, dy) {
    const it = this.selected;
    if (!it) return;
    if (canPlace(this.home, it, it.x + dx, it.y + dy)) { it.x += dx; it.y += dy; this.afterChange(); }
    else audio.sfxPlay('gate');
  }

  afterChange() {
    this.rebuildFurniture();
    this.app.persist();
  }

  itemAt(wx, wy) {
    // topmost first: items, then wall pieces, then rugs
    const order = { item: 0, wall: 1, floor: 2 };
    const hits = this.home.items.filter((it) => { const f = FURNITURE[it.kind]; return wx >= it.x * TS && wx < (it.x + f.w) * TS && wy >= it.y * TS - f.tall && wy < (it.y + f.h) * TS; });
    hits.sort((a, b) => order[FURNITURE[a.kind].layer] - order[FURNITURE[b.kind].layer] || b.y - a.y);
    return hits[0] || null;
  }

  pointerDown(p) {
    if (!this.decorating) return;
    const it = this.itemAt(p.worldX, p.worldY);
    this.select(it);
    if (it) { this.drag = { it, ox: p.worldX - it.x * TS, oy: p.worldY - it.y * TS, from: [it.x, it.y] }; }
  }
  pointerMove(p) {
    if (!this.drag || !p.isDown) return;
    const { it, ox, oy } = this.drag;
    const nx = Math.round((p.worldX - ox) / TS), ny = Math.round((p.worldY - oy) / TS);
    if (nx !== it.x || ny !== it.y) {
      it.x = nx; it.y = ny;
      const s = this.sprites.get(it.id);
      s?.setPosition(it.x * TS, (it.y + FURNITURE[it.kind].h) * TS);
      this.drawSelection();
    }
  }
  pointerUp() {
    if (!this.drag) return;
    const { it, from } = this.drag;
    this.drag = null;
    if (!canPlace(this.home, it, it.x, it.y)) { const door = blocksDoor(this.home, it, it.x, it.y); [it.x, it.y] = from; toast(door ? 'Keep the doorway clear and leave a path to every part of the room.' : 'It doesn’t fit there.'); }
    this.afterChange();
  }
  keyMove(e) {
    if (!this.decorating || !this.selected) return;
    const map = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1] };
    const m = map[e.key];
    if (m) { e.preventDefault?.(); this.nudge(...m); }
    if (e.key === 'Delete' || e.key === 'Backspace') this.panel?.store();
    if (e.key === 'f') this.panel?.flip();
  }
}
