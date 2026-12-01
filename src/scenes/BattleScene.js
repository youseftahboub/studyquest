import Phaser from 'phaser';
import { ENEMY_TYPES, BOSS_TYPES } from '../art.js';
import { audio } from '../audio.js';
import { ZONES } from '../world.js';
import { derivedStats, gainXp } from '../state.js';
import { makeQuestion, recordAnswer, checkTyped } from '../quiz.js';
import { updateHud, toast } from '../ui.js';
import { escapeHtml as esc, rand, randInt } from '../util.js';

const GW = 400, GH = 240;

function enemyStats(zone, boss) {
  const v = () => rand(0.9, 1.15);
  const s = {
    maxHp: Math.round((14 + zone * 16) * v()),
    atk: Math.round((4 + zone * 4) * v()),
    def: 1 + zone * 2,
    xp: 10 + zone * 12,
    gold: randInt(3, 6) + zone * 5,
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

  create(data) {
    this.app = this.registry.get('app');
    this.save = this.app.save;
    this.info = data;
    this.zone = ZONES[data.zone];
    this.enemy = enemyStats(data.zone, data.boss);
    this.enemyName = data.boss ? BOSS_TYPES[data.type].name : ENEMY_TYPES[data.type].name;
    this.focus = 0;
    this.recent = [];
    this.ended = false;

    audio.play(data.boss ? 'boss' : 'battle');
    this.drawStage();
    this.buildPanel();
    const fit = () => {
      const { width, height } = this.scale.gameSize;
      const cam = this.cameras.main;
      if (height > width) {
        // portrait: stage in the top band, question panel below it
        const vh = Math.round(height * 0.4);
        cam.setViewport(0, 0, width, vh).setZoom(Math.min(width / GW, vh / 160));
      } else {
        // landscape: panel overlays the bottom, so frame the stage in the top ~55%
        cam.setViewport(0, 0, width, height).setZoom(Math.min(width / GW, (height * 0.55) / 160));
        cam.setFollowOffset(0, 0);
      }
      cam.centerOn(GW / 2, height > width ? 80 : 80 + (height * 0.45) / 2 / cam.zoom);
    };
    fit();
    this.scale.on('resize', fit);
    this.events.once('shutdown', () => this.scale.off('resize', fit));
    this.events.once('shutdown', () => this.cleanup());
    this.run().catch((e) => console.error(e));
  }

  // ------------------------------------------------------------- visuals

  drawStage() {
    const [top, ground] = this.zone.bg;
    const g = this.add.graphics();
    g.fillGradientStyle(Phaser.Display.Color.HexStringToColor(top).color, Phaser.Display.Color.HexStringToColor(top).color, 0x1b1b2a, 0x1b1b2a, 1);
    g.fillRect(-600, -400, GW + 1200, GH + 800);
    const gc = Phaser.Display.Color.HexStringToColor(ground).color;
    g.fillStyle(gc, 1).fillEllipse(285, 100, 140, 30);
    g.fillStyle(gc, 1).fillEllipse(110, 150, 150, 32);
    g.fillStyle(0x000000, 0.18).fillEllipse(285, 103, 100, 15).fillEllipse(110, 153, 100, 15);

    const key = this.info.boss ? `boss-${this.info.type}` : `enemy-${this.info.type}`;
    this.enemySprite = this.add.sprite(285, this.info.boss ? 62 : 70, key, 0).setScale(this.info.boss ? 3 : 3.5);
    this.enemySprite.play(`${key}-idle`);
    this.playerSprite = this.add.sprite(110, 124, 'player', 9).setScale(3.5);

    this.enemyBox = this.add.graphics();
    this.playerBox = this.add.graphics();
    const style = { fontFamily: 'monospace', fontSize: '10px', color: '#ffffff', fontStyle: 'bold' };
    this.enemyLabel = this.add.text(14, 10, '', style);
    this.playerLabel = this.add.text(GW - 146, 10, '', style);
    this.focusLabel = this.add.text(GW - 146, 38, '', { ...style, fontSize: '9px', color: '#f7d794' });
    this.refreshBars();
  }

  refreshBars() {
    const st = derivedStats(this.save);
    const bar = (g, x, y, w, frac, col) => {
      g.fillStyle(0x1b1b2a, 0.85).fillRoundedRect(x - 6, y - 6, w + 12, 34, 4);
      g.lineStyle(2, 0xf5f6fa, 1).strokeRoundedRect(x - 6, y - 6, w + 12, 34, 4);
      g.fillStyle(0x444455, 1).fillRect(x, y + 16, w, 6);
      g.fillStyle(col, 1).fillRect(x, y + 16, Math.max(0, w * frac), 6);
    };
    const hpCol = (f) => (f > 0.5 ? 0x2ecc71 : f > 0.2 ? 0xf1c40f : 0xe74c3c);
    this.enemyBox.clear();
    this.playerBox.clear();
    const ef = this.enemy.hp / this.enemy.maxHp;
    const pf = this.save.hp / st.maxHp;
    bar(this.enemyBox, 14, 10, 132, ef, hpCol(ef));
    bar(this.playerBox, GW - 146, 10, 132, pf, hpCol(pf));
    this.enemyLabel.setText(`${this.enemyName}${this.info.boss ? ' 👑' : ''}  HP ${Math.max(0, this.enemy.hp)}`);
    this.playerLabel.setText(`${this.save.name} Lv${this.save.level}  HP ${this.save.hp}/${st.maxHp}`);
    this.focusLabel.setText(`FOCUS ${'◆'.repeat(Math.min(3, this.focus))}${'◇'.repeat(Math.max(0, 3 - this.focus))}`);
    updateHud(this.app);
  }

  floatText(x, y, text, color) {
    const t = this.add.text(x, y, text, { fontFamily: 'monospace', fontSize: '16px', fontStyle: 'bold', color, stroke: '#1b1b2a', strokeThickness: 4 }).setOrigin(0.5);
    this.tweens.add({ targets: t, y: y - 28, alpha: 0, duration: 900, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
  }

  tween(cfg) {
    return new Promise((resolve) => this.tweens.add({ ...cfg, onComplete: resolve }));
  }

  wait(ms) {
    return new Promise((r) => this.time.delayedCall(ms, r));
  }

  async playerAttackAnim(big) {
    await this.tween({ targets: this.playerSprite, x: 160, y: 100, duration: 120, yoyo: true, ease: 'Quad.easeOut' });
    if (big) this.cameras.main.shake(200, 0.012);
    this.enemySprite.setTintFill(0xffffff);
    await this.tween({ targets: this.enemySprite, x: 295, duration: 50, yoyo: true, repeat: 2 });
    this.enemySprite.clearTint();
  }

  async enemyAttackAnim() {
    const y0 = this.enemySprite.y;
    await this.tween({ targets: this.enemySprite, x: 230, y: y0 + 30, duration: 140, yoyo: true, ease: 'Quad.easeIn' });
    this.cameras.main.shake(180, 0.01);
    this.playerSprite.setTint(0xff6b6b);
    await this.tween({ targets: this.playerSprite, alpha: 0.3, duration: 70, yoyo: true, repeat: 2 });
    this.playerSprite.clearTint().setAlpha(1);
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
    const btns = [...this.$choices.querySelectorAll('button:not([disabled])')];
    const n = Number(e.key);
    if (n >= 1 && n <= btns.length) btns[n - 1].click();
    else if ((e.key === 'Enter' || e.key === ' ') && btns.length === 1) { e.preventDefault(); btns[0].click(); }
  }

  cleanup() {
    clearInterval(this.timerId);
    window.removeEventListener('keydown', this.keyHandler);
    this.panel?.remove();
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

  ask(q) {
    const st = derivedStats(this.save);
    const total = (q.mode === 'type' ? 30 : 20) + 1.5 * st.wis + (this.info.boss ? -3 : 0);
    const useTimer = this.app.settings.timer;
    return new Promise((resolve) => {
      const start = performance.now();
      let done = false;
      const finish = (correct, pickedIdx = -1, typed = '') => {
        if (done) return;
        done = true;
        clearInterval(this.timerId);
        const elapsed = (performance.now() - start) / 1000;
        resolve({ correct, pickedIdx, typed, fast: correct && useTimer && elapsed < total * 0.3, timeout: pickedIdx === -2 });
      };
      const asker = `${this.enemyName} asks…`;
      if (q.mode === 'mc') {
        const btns = this.setPanel(asker, `<div class="b-ask-sub">${esc(q.ask)}</div><p class="b-q">${esc(q.prompt)}</p>`, q.choices.map((c) => ({ label: c })));
        btns.forEach((b, i) =>
          b.addEventListener('click', () => {
            btns.forEach((x) => (x.disabled = true));
            b.classList.add(i === q.correct ? 'right' : 'wrong');
            btns[q.correct].classList.add('right');
            setTimeout(() => finish(i === q.correct, i), 450);
          })
        );
      } else {
        this.setPanel(asker, `<div class="b-ask-sub">${esc(q.ask)}</div><p class="b-q">${esc(q.prompt)}</p>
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
      if (useTimer) {
        this.$timer.hidden = false;
        const bar = this.$timer.querySelector('i');
        this.timerId = setInterval(() => {
          const left = 1 - (performance.now() - start) / 1000 / total;
          bar.style.width = `${Math.max(0, left * 100)}%`;
          bar.classList.toggle('low', left < 0.25);
          if (left <= 0) finish(false, -2);
        }, 100);
      }
    });
  }

  // ------------------------------------------------------------- flow

  async run() {
    const intro = this.info.boss
      ? `<b>${esc(this.enemyName)}</b> rises! Every answer counts — its questions hit hard.`
      : `A wild <b>${esc(this.enemyName)}</b> appears! It attacks with questions.`;
    await this.say(intro);

    while (!this.ended) {
      const q = makeQuestion(this.save, this.recent);
      if (!q) {
        await this.say('You have no study material checked! Fleeing to add some…');
        return this.end('fled');
      }
      this.recent.push(q.itemId);
      if (this.recent.length > 4) this.recent.shift();

      const res = await this.ask(q);
      recordAnswer(this.save, q.itemId, res.correct);

      if (res.correct) {
        audio.sfxPlay('correct');
        this.focus++;
        const { gained, levels } = gainXp(this.save, 4 + this.info.zone * 3);
        if (levels) this.levelUpFx(levels);
        this.refreshBars();
        const won = await this.playerTurn(res.fast, gained);
        if (won === 'fled') return this.end('fled');
        if (this.enemy.hp <= 0) return this.victory();
      } else {
        audio.sfxPlay('wrong');
        this.focus = 0;
        this.refreshBars();
        const heading = res.timeout ? '⏰ Time’s up!' : '✗ Not quite.';
        let html = `<p>${heading} The answer is <b class="ans">${esc(q.answerText)}</b></p>`;
        if (res.typed) html += `<p class="dim">You wrote: ${esc(res.typed)}</p>`;
        if (q.explain && q.explain !== `${q.answerText}`) html += `<p class="explain">${esc(q.explain)}</p>`;
        await new Promise((resolve) => {
          const [b] = this.setPanel('Study moment', html, [{ label: 'Got it — brace yourself ▶' }]);
          b.addEventListener('click', resolve);
        });
        this.setPanel(`${this.enemyName} attacks!`, '<p>…</p>');
        await this.enemyAttack();
        if (this.save.hp <= 0) return this.defeat();
      }
    }
  }

  async playerTurn(fast, gained) {
    const blastReady = this.focus >= 3;
    const header = fast ? `⚡ Correct and fast! +${gained} XP. Critical chance!` : `✔ Correct! +${gained} XP. Your move.`;
    const choice = await new Promise((resolve) => {
      const btns = this.setPanel('Your turn', `<p>${header}</p>`, [
        { label: '⚔ Attack' },
        { label: blastReady ? '✨ Brain Blast (3 focus)' : `✨ Brain Blast (${this.focus}/3 focus)`, disabled: !blastReady },
        { label: `🧪 Potion ×${this.save.potions}`, disabled: this.save.potions <= 0 },
        { label: '🏃 Run', cls: 'ghost' },
      ]);
      btns.forEach((b, i) => b.addEventListener('click', () => resolve(i)));
    });
    if (choice === 3) {
      await this.say('You slipped away safely.');
      return 'fled';
    }
    if (choice === 2) {
      const st = derivedStats(this.save);
      const heal = Math.ceil(st.maxHp / 2);
      this.save.potions--;
      this.save.hp = Math.min(st.maxHp, this.save.hp + heal);
      audio.sfxPlay('heal');
      this.floatText(110, 92, `+${heal}`, '#2ecc71');
      this.refreshBars();
      await this.wait(500);
      return;
    }
    const st = derivedStats(this.save);
    const blast = choice === 1;
    if (blast) this.focus -= 3;
    const crit = fast && Math.random() < 0.75;
    let dmg = st.atk * rand(0.9, 1.1) - this.enemy.def * 0.5;
    if (blast) dmg *= 2.3;
    if (crit) dmg *= 1.75;
    dmg = Math.max(1, Math.round(dmg));
    this.setPanel('Your turn', `<p>${blast ? '✨ Brain Blast!' : '⚔ You attack!'}</p>`);
    await this.playerAttackAnim(blast || crit);
    audio.sfxPlay(crit || blast ? 'crit' : 'hit');
    this.enemy.hp -= dmg;
    this.floatText(285, 36, `${crit ? 'CRIT ' : ''}-${dmg}`, crit ? '#f1c40f' : '#ffffff');
    this.refreshBars();
    await this.wait(450);
  }

  async enemyAttack() {
    const st = derivedStats(this.save);
    const dmg = Math.max(1, Math.round(this.enemy.atk * rand(0.9, 1.1) - st.def * 0.5));
    await this.enemyAttackAnim();
    audio.sfxPlay('hurt');
    this.save.hp = Math.max(0, this.save.hp - dmg);
    this.floatText(110, 92, `-${dmg}`, '#ff6b6b');
    this.refreshBars();
    await this.wait(450);
  }

  levelUpFx(levels) {
    audio.sfxPlay('levelup');
    this.floatText(110, 76, 'LEVEL UP!', '#f7d794');
    toast(`🎉 Level ${this.save.level}! HP restored. +${3 * levels} stat points (Menu → Character).`, 4000);
  }

  async victory() {
    this.ended = true;
    await this.tween({ targets: this.enemySprite, alpha: 0, scaleX: 0.5, scaleY: 6, duration: 400 });
    audio.stop();
    audio.sfxPlay('victory');
    const { gained, levels } = gainXp(this.save, this.enemy.xp);
    this.save.gold += this.enemy.gold;
    this.save.totals.battlesWon++;
    if (this.info.boss && !this.save.bossesDefeated.includes(this.info.type)) this.save.bossesDefeated.push(this.info.type);
    if (levels) this.levelUpFx(levels);
    this.refreshBars();
    let msg = `<b>${esc(this.enemyName)}</b> was defeated!<br>+${gained} XP · +${this.enemy.gold} gold`;
    if (this.info.boss) msg += `<br>👑 Guardian defeated! Your mastery grows.`;
    await this.say(msg, { ask: 'Victory!' });
    this.end('won');
  }

  async defeat() {
    this.ended = true;
    audio.stop();
    audio.sfxPlay('defeat');
    await this.tween({ targets: this.playerSprite, alpha: 0, duration: 600 });
    const lost = Math.floor(this.save.gold * 0.25);
    this.save.gold -= lost;
    this.save.hp = derivedStats(this.save).maxHp;
    this.save.pos = null;
    await this.say(`You blacked out… Nurse Ada patched you up back in town.${lost ? ` You dropped ${lost} gold.` : ''}<br><small>Tip: the cards you missed will come up more often — review them in 📚.</small>`, { ask: 'Defeated' });
    this.end('lost');
  }

  end(outcome) {
    this.ended = true;
    this.app.persist();
    this.cleanup();
    this.scene.wake('World', { outcome, boss: this.info.boss });
    this.scene.stop();
  }
}
