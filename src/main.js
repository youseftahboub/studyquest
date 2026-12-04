import Phaser from 'phaser';
import './style.css';
import WorldScene from './scenes/WorldScene.js';
import BattleScene from './scenes/BattleScene.js';
import { HomeScene } from './scenes/HomeScene.js';
import { audio } from './audio.js';
import { aiMode } from './ai.js';
import { loadSettings, saveSlot, derivedStats, migrateSave } from './state.js';
import { showTitle, showHud, hideHud, showMenu, showLibrary, showAddMaterial, updateHud, toast, releaseDpad, showMap, showSlots, chooseCloudConflict, showNewPassword, installEscape } from './ui.js';
import { initCloud, onCloudChange } from './cloud.js';
import { drawFullMap } from './minimap.js';

class Boot extends Phaser.Scene {
  constructor() {
    super('Boot');
  }
  create() {
    this.cameras.main.setBackgroundColor('#1b1b2a');
  }
}

const app = {
  save: null,
  pendingStudyFiles: null,
  settings: loadSettings(),
  game: null,

  persist() {
    if (this.save && !saveSlot(this.save)) toast('Could not save — browser storage may be full.');
    updateHud(this);
  },

  startGame(save) {
    this.save = migrateSave(save);
    const st = derivedStats(save);
    if (save.hp <= 0 || save.hp > st.maxHp) save.hp = st.maxHp;
    document.getElementById('ui').querySelectorAll('.screen').forEach((n) => n.remove());
    const sm = this.game.scene;
    if (sm.isActive('Battle')) sm.stop('Battle');
    sm.stop('World');
    sm.start('World');
    showHud(this);
    if (save.respecNotice) {
      delete save.respecNotice;
      this.persist();
      setTimeout(() => toast(`Game rebalanced: you now get 1 stat point per level. Your ${save.statPoints} point${save.statPoints === 1 ? ' was' : 's were'} refunded. Spend ${save.statPoints === 1 ? 'it' : 'them'} under Menu → Character.`, 7000), 1500);
    }
  },

  openMenu(sub, files = null) {
    const world = this.game.scene.getScene('World');
    if (!world || !this.game.scene.isActive('World')) return;
    world.busy = true;
    releaseDpad(this);
    world.player?.setVelocity(0);
    this.game.scene.pause('World');
    const close = () => {
      document.getElementById('ui').querySelectorAll('.screen').forEach((n) => n.remove());
      world.busy = false;
      this.game.scene.resume('World');
      updateHud(this);
    };
    if (sub === 'library') showLibrary(this, close);
    else if (sub === 'add') showAddMaterial(this, () => showLibrary(this, close), files);
    else showMenu(this, close);
  },

  openMap() {
    const world = this.game.scene.getScene('World');
    if (!world || !this.game.scene.isActive('World') || world.busy) return;
    world.busy = true;
    releaseDpad(this);
    world.player?.setVelocity(0);
    this.game.scene.pause('World');
    showMap(this, (cv) => drawFullMap(world, cv), () => {
      world.busy = false;
      this.game.scene.resume('World');
    });
  },

  refreshPlayerLook() {
    this.game.scene.getScene('World')?.refreshLook();
  },

  quitToTitle() {
    const world = this.game.scene.getScene('World');
    world?.persistPos?.();
    this.persist();
    this.game.scene.stop('Battle');
    this.game.scene.stop('World');
    this.save = null;
    this.pendingStudyFiles = null;
    hideHud();
    audio.play('title');
    showTitle(this);
  },
};

audio.setVolumes(app.settings.musicVol, app.settings.sfxVol);
aiMode(app.settings); // find out early whether Claude is available (built in, or via API key)

app.game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  pixelArt: true,
  backgroundColor: '#1b1b2a',
  // physics steps with the display (smooth on 90/120 Hz screens too)
  physics: { default: 'arcade', arcade: { debug: false, fixedStep: false } },
  scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
  input: { keyboard: { capture: [] } },
  scene: [Boot, WorldScene, BattleScene, HomeScene],
});
app.game.registry.set('app', app);
window.studyquest = app;

showTitle(app);
installEscape(app);

// online saves (on the website; the Claude app's sandbox can't reach them)
initCloud({
  chooseConflict: chooseCloudConflict,
  onRecovery: () => showNewPassword(),
  onPulled: (n) => {
    toast(`Loaded ${n} save${n > 1 ? 's' : ''} from your account.`, 3500);
    if (!app.save && document.querySelector('.slots')) showSlots(app); // refresh the slot list if it's open
  },
}).catch((e) => console.warn('cloud saves unavailable', e));
onCloudChange(() => aiMode(app.settings)); // signing in switches the free shared AI on
