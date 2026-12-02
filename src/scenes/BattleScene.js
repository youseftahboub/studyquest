import Phaser from 'phaser';
import { ENEMY_TYPES, BOSS_TYPES } from '../art.js';
import { audio } from '../audio.js';
import { ZONES } from '../world.js';
import { drawBackdrop, addAmbience, BACKDROP } from '../backdrop.js';
import { derivedStats, gainXp } from '../state.js';
import { makeQuestion, recordAnswer, checkTyped, needsFixMessage } from '../quiz.js';
import { known, learnedBetween, MAX_FOCUS } from '../abilities.js';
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
    if (data.practice) Object.assign(this.enemy, { maxHp: 12, hp: 12, atk: 2, xp: 4, gold: 0 });
    this.practice = !!data.practice;
    this.startHp = this.save.hp;
    this.shielded = false;
    this.enemyName = data.practice ? 'Training Slime' : data.boss ? BOSS_TYPES[data.type].name : ENEMY_TYPES[data.type].name;
    this.focus = 0;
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
    const zid = this.info.zone;
    const bgKey = `backdrop-${zid}`;
    if (!this.textures.exists(bgKey)) this.textures.addCanvas(bgKey, drawBackdrop(zid));
    this.add.image(BACKDROP.x, BACKDROP.y, bgKey).setOrigin(0).setScale(2).setDepth(-10);
    addAmbience(this, zid);
    const pad = [[0x7fd06a, 0x4e9a3c], [0x3f8a4a, 0x24552c], [0xf3d08c, 0xc99a55], [0x6b6b7b, 0x3d3d4a]][zid];
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.22).fillEllipse(285, 104, 128, 22).fillEllipse(110, 154, 138, 24);
    g.fillStyle(pad[1], 1).fillEllipse(285, 101, 134, 26).fillEllipse(110, 151, 144, 28);
    g.fillStyle(pad[0], 1).fillEllipse(285, 99, 124, 20).fillEllipse(110, 149, 134, 22);

    const key = this.info.boss ? `boss-${this.info.type}` : `enemy-${this.info.type}`;
    this.enemySprite = this.add.sprite(285, this.info.boss ? 62 : 70, key, 0).setScale(this.info.boss ? 3 : 3.5);
    this.enemySprite.play(`${key}-idle`);
    this.playerSprite = this.add.sprite(110, 124, 'player', 9).setScale(3.5);

    // Name/HP/Focus boxes live in the page (crisp text at any zoom), not on the canvas.
    const hud = document.createElement('div');
    hud.id = 'battle-hud';
    hud.innerHTML = `<div class="bh-box bh-enemy panel"><div class="bh-name"></div><div class="bar hp"><i></i><span></span></div></div>
      <div class="bh-box bh-player panel"><div class="bh-name"></div><div class="bar hp"><i></i><span></span></div><div class="bh-focus"></div></div>`;
    document.getElementById('ui').appendChild(hud);
    this.hudEl = hud;
    this.refreshBars();
  }

  refreshBars() {
    const st = derivedStats(this.save);
    const set = (box, name, hp, max) => {
      const f = Math.max(0, hp) / max;
      box.querySelector('.bh-name').textContent = name;
      const i = box.querySelector('i');
      i.style.width = `${f * 100}%`;
      i.style.background = f > 0.5 ? '#2ecc71' : f > 0.2 ? '#f1c40f' : '#e74c3c';
      box.querySelector('span').textContent = `HP ${Math.max(0, hp)}/${max}`;
    };
    if (!this.hudEl) return;
    set(this.hudEl.querySelector('.bh-enemy'), `${this.enemyName}${this.info.boss ? ' 👑' : ''}`, this.enemy.hp, this.enemy.maxHp);
    set(this.hudEl.querySelector('.bh-player'), `${this.save.name}  Lv ${this.save.level}`, this.save.hp, st.maxHp);
    this.hudEl.querySelector('.bh-focus').textContent = `Focus ${'◆'.repeat(this.focus)}${'◇'.repeat(MAX_FOCUS - this.focus)}${this.shielded ? '  🛡' : ''}`;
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
    const btns = [...this.$choices.querySelectorAll('button')];
    const n = Number(e.key);
    if (n >= 1 && n <= btns.length) { if (!btns[n - 1].disabled) btns[n - 1].click(); }
    else if ((e.key === 'Enter' || e.key === ' ') && btns.length === 1) { e.preventDefault(); btns[0].click(); }
  }

  cleanup() {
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
    const st = derivedStats(this.save);
    let total = (q.mode === 'type' ? 30 : 20) + 1.5 * st.wis + (this.info.boss ? -3 : 0);
    const useTimer = this.app.settings.timer && !this.practice;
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
      const qAbs = this.abilities('question');
      const abHtml = qAbs.length
        ? `<div class="ab-bar">${qAbs.map((a) => `<button class="ab small" data-ab="${a.id}" title="${esc(a.desc)}">${a.icon} ${esc(a.name)} <small>${a.cost}◆</small></button>`).join('')}</div>`
        : '';
      let btns = [];
      if (q.mode === 'mc') {
        btns = this.setPanel(asker, `<div class="b-ask-sub">${esc(q.ask)}</div><p class="b-q">${esc(q.prompt)}</p>${abHtml}`, q.choices.map((c) => ({ label: c })));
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
    const intro = this.practice
      ? `A <b>Training Slime</b> wobbles forward. This is practice: you can't lose anything here.`
      : this.info.boss
      ? `<b>${esc(this.enemyName)}</b> rises! Every answer counts — its questions hit hard.`
      : `A wild <b>${esc(this.enemyName)}</b> appears! It attacks with questions.`;
    await this.say(intro);

    while (!this.ended) {
      const q = makeQuestion(this.save, this.recent);
      if (!q) {
        await this.say(needsFixMessage(this.save) || 'You have no study material checked! Fleeing to add some…');
        return this.end('fled');
      }
      this.recent.push(q.itemId);
      if (this.recent.length > 4) this.recent.shift();

      const res = await this.ask(q);
      recordAnswer(this.save, q.itemId, res.correct);

      if (res.correct) {
        audio.sfxPlay('correct');
        this.focus = Math.min(MAX_FOCUS, this.focus + (res.fast ? 2 : 1));
        const before = this.save.level;
        const { gained, levels } = gainXp(this.save, this.practice ? 2 : 4 + this.info.zone * 3);
        if (levels) this.levelUpFx(levels, before);
        this.refreshBars();
        const r = await this.playerTurn(res.fast, gained);
        if (r === 'fled') return this.end('fled');
        if (this.enemy.hp <= 0) return this.victory();
      } else {
        audio.sfxPlay('wrong');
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
        this.setPanel(`${this.enemyName} attacks!`, '<p>…</p>');
        await this.enemyAttack();
        if (this.save.hp <= 0) return this.defeat();
      }
    }
  }

  async playerTurn(fast, gained) {
    const header = fast ? `⚡ Correct and fast! +${gained} XP, +2 Focus.` : `✔ Correct! +${gained} XP, +1 Focus.`;
    const turnAbs = this.abilities('turn');
    const opts = [
      ...turnAbs.map((a) => ({
        id: a.id,
        html: `${a.icon} ${esc(a.name)}${a.cost ? ` <small>${a.cost}◆</small>` : ''}`,
        disabled: this.focus < a.cost,
      })),
      { id: 'potion', html: `🧪 Potion ×${this.save.potions}`, disabled: this.save.potions <= 0 },
      { id: 'run', html: '🏃 Run', cls: 'ghost' },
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
      this.setPanel('Your turn', `<p>${choice === 'potion' ? '🧪 You drink a potion.' : '💚 Recall! You remember why you’re here.'}</p>`);
      this.playerSprite.setTint(0x7dffb0);
      this.floatText(110, 92, `+${heal}`, '#2ecc71');
      this.refreshBars();
      await this.wait(600);
      this.playerSprite.clearTint();
      return;
    }

    const hit = async (mult, label, big) => {
      const crit = fast && Math.random() < 0.75;
      let dmg = st.atk * rand(0.9, 1.1) - this.enemy.def * 0.5;
      dmg = Math.max(1, Math.round(dmg * mult * (crit ? 1.75 : 1)));
      this.setPanel('Your turn', `<p>${label}</p>`);
      await this.playerAttackAnim(big || crit);
      audio.sfxPlay(crit || big ? 'crit' : 'hit');
      this.enemy.hp -= dmg;
      this.floatText(285, 36, `${crit ? 'CRIT ' : ''}-${dmg}`, crit ? '#f1c40f' : '#ffffff');
      this.refreshBars();
      await this.wait(350);
    };
    if (choice === 'strike') await hit(1, '⚔ You attack!');
    if (choice === 'blast') await hit(2.3, '✨ Brain Blast!', true);
    if (choice === 'shield') {
      this.shielded = true;
      await hit(1, '🛡 Mind Shield! You strike and raise a barrier.');
    }
    if (choice === 'double') {
      await hit(0.9, '⚔ Double Strike!');
      if (this.enemy.hp > 0) await hit(0.9, '⚔ …and again!');
    }
    if (choice === 'fury') {
      this.focus = 0;
      await hit(4, "🔥 Scholar's Fury!", true);
      this.cameras.main.flash(200, 255, 200, 120);
    }
    this.refreshBars();
  }

  async enemyAttack() {
    const st = derivedStats(this.save);
    await this.enemyAttackAnim();
    if (this.shielded) {
      this.shielded = false;
      audio.sfxPlay('gate');
      this.floatText(110, 92, 'BLOCKED', '#74b9ff');
      this.refreshBars();
      await this.wait(450);
      return;
    }
    const dmg = Math.max(1, Math.round(this.enemy.atk * rand(0.9, 1.1) - st.def * 0.5));
    audio.sfxPlay('hurt');
    this.save.hp = Math.max(0, this.save.hp - dmg);
    this.floatText(110, 92, `-${dmg}`, '#ff6b6b');
    this.refreshBars();
    await this.wait(450);
  }

  levelUpFx(levels, before) {
    audio.sfxPlay('levelup');
    this.floatText(110, 76, 'LEVEL UP!', '#f7d794');
    const learned = learnedBetween(before, this.save.level);
    toast(`🎉 Level ${this.save.level}! HP restored. +${3 * levels} stat points.${learned.length ? ` New ability: ${learned.map((a) => a.icon + ' ' + a.name).join(', ')}!` : ''}`, 5000);
  }

  async victory() {
    this.ended = true;
    await this.tween({ targets: this.enemySprite, alpha: 0, scaleX: 0.5, scaleY: 6, duration: 400 });
    audio.stop();
    audio.sfxPlay('victory');
    const before = this.save.level;
    const { gained, levels } = gainXp(this.save, this.enemy.xp);
    this.save.gold += this.enemy.gold;
    if (!this.practice) this.save.totals.battlesWon++;
    if (this.info.boss && !this.save.bossesDefeated.includes(this.info.type)) this.save.bossesDefeated.push(this.info.type);
    if (levels) this.levelUpFx(levels, before);
    if (this.practice) this.save.hp = Math.max(this.save.hp, this.startHp);
    this.refreshBars();
    let msg = `<b>${esc(this.enemyName)}</b> was defeated!<br>+${gained} XP${this.enemy.gold ? ` · +${this.enemy.gold} gold` : ''}`;
    if (this.info.boss) msg += `<br>👑 Guardian defeated! Your mastery grows.`;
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
    await this.tween({ targets: this.playerSprite, alpha: 0, duration: 600 });
    const lost = Math.floor(this.save.gold * 0.25);
    this.save.gold -= lost;
    this.save.hp = derivedStats(this.save).maxHp;
    this.save.pos = null;
    await this.say(`You blacked out… Nurse Ada patched you up back in town.${lost ? ` You dropped ${lost} gold.` : ''}<br><small>Tip: the cards you missed will come up more often — review them in the Training Hall.</small>`, { ask: 'Defeated' });
    this.end('lost');
  }

  end(outcome) {
    this.ended = true;
    this.app.persist();
    this.cleanup();
    this.scene.wake('World', { outcome, boss: this.info.boss, practice: this.practice });
    this.scene.stop();
  }
}
