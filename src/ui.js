// DOM menus layered over the game canvas.
import { AVATAR_OPTIONS, DEFAULT_LOOK, drawCharacterPreview } from './art.js';
import { audio } from './audio.js';
import {
  listSlots, newSave, saveSlot, deleteSlot, exportSave, importSaveInto, loadSlot,
  derivedStats, xpToNext, deckMastery, saveSettings, SLOT_COUNT,
} from './state.js';
import { parsePairsText, readStudyFile, slidesToPairsOffline, slidesToText, aiGenerate, testApiKey } from './decks.js';
import { weakSpots } from './quiz.js';
import { escapeHtml as esc, uid } from './util.js';

const $ui = () => document.getElementById('ui');

function h(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

function clearScreens() {
  $ui().querySelectorAll('.screen').forEach((n) => n.remove());
}

function mountScreen(node, { keep = false } = {}) {
  if (!keep) clearScreens();
  node.classList.add('screen');
  $ui().appendChild(node);
  node.addEventListener('click', (e) => {
    if (e.target.closest('button')) audio.sfxPlay('select');
  });
  return node;
}

export function closeScreen(node) {
  node?.remove();
}

export function toast(msg, ms = 2600) {
  const t = h(`<div class="toast">${esc(msg)}</div>`);
  document.getElementById('toasts').appendChild(t);
  setTimeout(() => t.classList.add('out'), ms);
  setTimeout(() => t.remove(), ms + 400);
}

/** Bottom dialog box. Resolves with the chosen option index (or 0 when there are no options). */
export function dialog(text, options = ['OK'], { speaker = '' } = {}) {
  return new Promise((resolve) => {
    const node = h(`<div class="dialog panel">
      ${speaker ? `<div class="speaker">${esc(speaker)}</div>` : ''}
      <div class="dialog-text">${esc(text).replace(/\n/g, '<br>')}</div>
      <div class="dialog-opts">${options.map((o, i) => `<button data-i="${i}">${esc(o)}</button>`).join('')}</div>
    </div>`);
    document.getElementById('dialogs').appendChild(node);
    node.querySelectorAll('button').forEach((b) =>
      b.addEventListener('click', () => {
        audio.sfxPlay('select');
        node.remove();
        resolve(Number(b.dataset.i));
      })
    );
    node.querySelector('button')?.focus();
  });
}

// ------------------------------------------------------------------- title

export function showTitle(app) {
  const node = mountScreen(h(`<div class="title-screen">
    <div class="title-logo">STUDY<span>QUEST</span></div>
    <div class="title-sub">Every battle is a quiz. Every level is earned.</div>
    <canvas class="title-hero" width="96" height="96"></canvas>
    <button class="big blink">▶ Press Start</button>
    <div class="title-foot">Arrow keys / WASD or tap to move</div>
  </div>`));
  const cv = node.querySelector('canvas');
  let f = 0;
  const looks = [DEFAULT_LOOK, { ...DEFAULT_LOOK, hairStyle: 'long', hair: '#e6be62', shirt: '#eb3b5a' }, { ...DEFAULT_LOOK, hairStyle: 'spiky', hair: '#2e86de', shirt: '#20bf6b', skin: '#8d5524' }];
  const anim = setInterval(() => {
    if (!cv.isConnected) return clearInterval(anim);
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, 96, 96);
    ctx.drawImage(drawCharacterPreview(looks[Math.floor(f / 8) % 3], 0, [1, 0, 2, 0][f % 4], 6), 0, 0);
    f++;
  }, 180);
  node.querySelector('button').addEventListener('click', () => {
    audio.unlock();
    audio.play('title');
    showSlots(app);
  });
}

// ------------------------------------------------------------------- slots

export function showSlots(app) {
  const slots = listSlots();
  const node = mountScreen(h(`<div class="menu-screen">
    <div class="panel wide">
      <h2>Choose a save slot</h2>
      <p class="hint">Each slot keeps its own hero, decks and progress — e.g. one per class.</p>
      <div class="slots"></div>
      <div class="row"><button class="ghost" data-act="settings">⚙ Settings</button></div>
    </div>
  </div>`));
  const wrap = node.querySelector('.slots');
  slots.forEach((s, i) => {
    const n = i + 1;
    const card = h(`<div class="slot-card">
      <div class="slot-num">SLOT ${n}</div>
      ${s ? `<canvas width="48" height="48"></canvas>
        <div class="slot-info"><b>${esc(s.name)}</b> · Lv ${s.level}<br>
        <small>${s.decks.length} deck${s.decks.length === 1 ? '' : 's'} · ${s.decks.reduce((a, d) => a + d.items.length, 0)} cards<br>
        Played ${new Date(s.updatedAt).toLocaleDateString()}</small></div>
        <div class="slot-btns"><button data-act="play">Play</button><button class="ghost" data-act="backup">Backup</button><button class="ghost danger" data-act="delete" title="Delete">✕</button></div>`
      : `<div class="slot-info empty">Empty</div>
        <div class="slot-btns"><button data-act="new">New game</button><button class="ghost" data-act="import">Restore backup</button></div>`}
    </div>`);
    if (s) card.querySelector('canvas').getContext('2d').drawImage(drawCharacterPreview(s.look, 0, 0, 3), 0, 0);
    card.addEventListener('click', async (e) => {
      const act = e.target.closest('button')?.dataset.act;
      if (act === 'play') app.startGame(loadSlot(n));
      if (act === 'new') showAvatarCreator(app, { slot: n });
      if (act === 'backup') showBackup(app, n, s);
      if (act === 'delete') {
        const c = await dialog(`Delete slot ${n} (${s.name}, Lv ${s.level})? This removes its decks and progress on this device.`, ['Cancel', 'Delete']);
        if (c === 1) { deleteSlot(n); showSlots(app); }
      }
      if (act === 'import') showBackup(app, n, null);
    });
    wrap.appendChild(card);
  });
  node.querySelector('[data-act=settings]').addEventListener('click', () => showSettings(app, () => showSlots(app)));
  return SLOT_COUNT;
}

// ------------------------------------------------------------- backups

/** Opens the system file picker. The input stays attached to the page: iOS Safari ignores detached inputs. */
export function pickFile(accept) {
  return new Promise((resolve) => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = accept;
    inp.style.cssText = 'position:fixed;left:-1000px;top:0;width:1px;height:1px;opacity:0';
    document.body.appendChild(inp);
    const done = (f) => { inp.remove(); resolve(f); };
    inp.addEventListener('change', () => done(inp.files?.[0] || null), { once: true });
    inp.addEventListener('cancel', () => done(null), { once: true });
    inp.click();
  });
}

function showBackup(app, n, save) {
  const json = save ? JSON.stringify(save) : '';
  const node = mountScreen(h(`<div class="menu-screen">
    <div class="panel wide">
      <h2>Slot ${n} backup</h2>
      ${save ? `<h3>Save a copy</h3>
        <p class="hint">Copy this text and keep it somewhere safe (Notes, email to yourself), or download it as a file. Use it to move ${esc(save.name)} to another device.</p>
        <textarea rows="4" readonly class="bk-out"></textarea>
        <div class="row"><button class="ghost" data-act="dl">Download file</button><button data-act="copy">Copy text</button></div>` : ''}
      <h3>${save ? 'Replace this slot from a backup' : 'Restore a backup into this slot'}</h3>
      <p class="hint">Choose a backup file, or paste backup text below.</p>
      <div class="row" style="justify-content:flex-start"><button class="ghost" data-act="file">📄 Choose backup file</button></div>
      <textarea rows="4" class="bk-in" placeholder="Paste backup text here…"></textarea>
      <div class="bk-status hint"></div>
      <div class="row"><button class="ghost" data-act="back">Back</button><button data-act="restore">Restore</button></div>
    </div>
  </div>`));
  const $ = (q) => node.querySelector(q);
  const status = (t) => ($('.bk-status').textContent = t);
  if (save) $('.bk-out').value = json;
  const restore = async (text) => {
    if (!text.trim()) return status('Paste backup text or choose a file first.');
    if (save && (await dialog(`Replace ${save.name} (Lv ${save.level}) in slot ${n} with this backup?`, ['Cancel', 'Replace'])) !== 1) return;
    try {
      const data = importSaveInto(n, text.trim());
      toast(`Restored ${data.name} (Lv ${data.level}) into slot ${n}!`);
      showSlots(app);
    } catch (err) {
      status('⚠ ' + (err instanceof SyntaxError ? 'That text isn\u2019t a complete backup. Make sure you copied all of it.' : err.message));
    }
  };
  node.addEventListener('click', async (e) => {
    const act = e.target.closest('button')?.dataset.act;
    if (act === 'back') showSlots(app);
    if (act === 'copy') {
      const ta = $('.bk-out');
      try { await navigator.clipboard.writeText(json); toast('Copied!'); }
      catch { ta.focus(); ta.select(); toast('Text selected — use Copy from your keyboard menu.'); }
    }
    if (act === 'dl') { exportSave(save); toast('If nothing downloaded, use Copy text instead.'); }
    if (act === 'file') {
      const f = await pickFile('.json,application/json,text/plain');
      if (!f) return;
      status(`Reading ${f.name}…`);
      try { await restore(await f.text()); } catch (err) { status('⚠ ' + err.message); }
    }
    if (act === 'restore') restore($('.bk-in').value);
  });
}

// ------------------------------------------------------------------ avatar

const LABELS = { skin: 'Skin', hairStyle: 'Hair', hair: 'Hair color', shirt: 'Shirt', pants: 'Pants', accessory: 'Extra' };

export function showAvatarCreator(app, { slot, existing = null, onDone = null }) {
  const look = { ...(existing?.look || DEFAULT_LOOK) };
  const node = mountScreen(h(`<div class="menu-screen">
    <div class="panel wide avatar">
      <h2>${existing ? 'Edit your look' : 'Create your hero'}</h2>
      <div class="avatar-layout">
        <div class="avatar-preview"><canvas width="96" height="96"></canvas>
          <div class="row"><button class="ghost small" data-rot="-1">⟲</button><button class="ghost small" data-rot="1">⟳</button></div>
        </div>
        <div class="avatar-opts"></div>
      </div>
      ${existing ? '' : `<label class="field">Name <input maxlength="14" value="Hero" class="name-input"></label>`}
      <div class="row"><button class="ghost" data-act="back">Back</button><button class="ghost" data-act="random">🎲 Random</button><button data-act="done">${existing ? 'Save' : 'Start adventure ▶'}</button></div>
    </div>
  </div>`));
  const opts = node.querySelector('.avatar-opts');
  for (const key of Object.keys(AVATAR_OPTIONS)) {
    const row = h(`<div class="opt-row"><span>${LABELS[key]}</span><div class="opt-vals"></div></div>`);
    const vals = row.querySelector('.opt-vals');
    AVATAR_OPTIONS[key].forEach((v) => {
      const isColor = v.startsWith('#');
      const b = h(`<button class="opt ${isColor ? 'swatch' : 'word'}" ${isColor ? `style="background:${v}"` : ''} title="${v}">${isColor ? '' : esc(v)}</button>`);
      b.addEventListener('click', () => { look[key] = v; render(); });
      b.dataset.key = key;
      b.dataset.val = v;
      vals.appendChild(b);
    });
    opts.appendChild(row);
  }
  let dir = 0, frame = 0;
  const cv = node.querySelector('canvas');
  function render() {
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, 96, 96);
    ctx.drawImage(drawCharacterPreview(look, dir, [1, 0, 2, 0][frame % 4], 6), 0, 0);
    node.querySelectorAll('.opt').forEach((b) => b.classList.toggle('on', look[b.dataset.key] === b.dataset.val));
  }
  const anim = setInterval(() => { if (!cv.isConnected) return clearInterval(anim); frame++; render(); }, 200);
  node.querySelectorAll('[data-rot]').forEach((b) => b.addEventListener('click', () => { dir = (dir + (b.dataset.rot === '1' ? 1 : 3)) % 4; render(); }));
  node.querySelector('[data-act=random]').addEventListener('click', () => {
    for (const k of Object.keys(AVATAR_OPTIONS)) look[k] = AVATAR_OPTIONS[k][Math.floor(Math.random() * AVATAR_OPTIONS[k].length)];
    render();
  });
  node.querySelector('[data-act=back]').addEventListener('click', () => (onDone ? onDone(null) : showSlots(app)));
  node.querySelector('[data-act=done]').addEventListener('click', () => {
    if (existing) { existing.look = look; onDone?.(look); return; }
    const name = node.querySelector('.name-input').value.trim() || 'Hero';
    const save = newSave(slot, name, look);
    saveSlot(save);
    app.startGame(save);
  });
  render();
}

// --------------------------------------------------------------------- HUD

export function showHud(app) {
  let hud = document.getElementById('hud');
  hud.innerHTML = `<div class="hud-left panel">
      <div class="hud-name"></div>
      <div class="bar hp"><i></i><span></span></div>
      <div class="bar xp"><i></i><span></span></div>
    </div>
    <div class="hud-right">
      <div class="hud-gold panel"></div>
      <button class="hud-btn" data-act="decks" title="Study decks">📚</button>
      <button class="hud-btn" data-act="menu" title="Menu">☰</button>
    </div>
    <div class="hud-zone"></div>`;
  hud.hidden = false;
  hud.querySelector('[data-act=menu]').onclick = () => { audio.sfxPlay('select'); app.openMenu(); };
  hud.querySelector('[data-act=decks]').onclick = () => { audio.sfxPlay('select'); app.openMenu('library'); };
  updateHud(app);
}

export function hideHud() {
  document.getElementById('hud').hidden = true;
}

export function updateHud(app) {
  const s = app.save;
  const hud = document.getElementById('hud');
  if (!s || hud.hidden) return;
  const st = derivedStats(s);
  const need = xpToNext(s.level);
  hud.querySelector('.hud-name').innerHTML = `${esc(s.name)} <b>Lv ${s.level}</b>${s.statPoints ? ` <em class="pts">+${s.statPoints} pts</em>` : ''}`;
  hud.querySelector('.hp i').style.width = `${(100 * s.hp) / st.maxHp}%`;
  hud.querySelector('.hp span').textContent = `HP ${s.hp}/${st.maxHp}`;
  hud.querySelector('.xp i').style.width = `${(100 * s.xp) / need}%`;
  hud.querySelector('.xp span').textContent = `XP ${s.xp}/${need}`;
  hud.querySelector('.hud-gold').textContent = `🪙 ${s.gold}  🧪 ${s.potions}`;
}

export function showZoneBanner(name) {
  const z = document.querySelector('#hud .hud-zone');
  if (!z) return;
  z.textContent = name;
  z.classList.remove('show');
  void z.offsetWidth;
  z.classList.add('show');
}

// -------------------------------------------------------------------- menu

export function showMenu(app, onClose) {
  const node = mountScreen(h(`<div class="menu-screen dim">
    <div class="panel menu-panel">
      <h2>Menu</h2>
      <button data-act="library">📚 Study decks</button>
      <button data-act="char">🧍 Character & stats</button>
      <button data-act="look">🎨 Change look</button>
      <button data-act="settings">⚙ Settings</button>
      <button data-act="quit" class="ghost">💾 Save & quit to title</button>
      <button data-act="close">▶ Resume</button>
    </div>
  </div>`));
  node.addEventListener('click', (e) => {
    const act = e.target.closest('button')?.dataset.act;
    if (!act) return;
    if (act === 'close') { node.remove(); onClose(); }
    if (act === 'library') showLibrary(app, () => showMenu(app, onClose));
    if (act === 'char') showCharacter(app, () => showMenu(app, onClose));
    if (act === 'look') showAvatarCreator(app, { existing: app.save, onDone: (look) => { if (look) { app.persist(); app.refreshPlayerLook(); } showMenu(app, onClose); } });
    if (act === 'settings') showSettings(app, () => showMenu(app, onClose));
    if (act === 'quit') { node.remove(); app.quitToTitle(); }
  });
}

// -------------------------------------------------------------- character

export function showCharacter(app, back) {
  const s = app.save;
  const render = () => {
    const st = derivedStats(s);
    const acc = s.totals.answered ? Math.round((100 * s.totals.correct) / s.totals.answered) : 0;
    const weak = weakSpots(s);
    const node = mountScreen(h(`<div class="menu-screen dim">
      <div class="panel wide">
        <h2>${esc(s.name)} — Level ${s.level}</h2>
        <div class="stats-grid">
          <div>❤ Max HP <b>${st.maxHp}</b></div><div>⚔ Attack <b>${st.atk}</b></div>
          <div>🛡 Defense <b>${st.def}</b></div><div>🧠 Wisdom <b>${st.wis}</b></div>
        </div>
        ${s.statPoints ? `<p class="hint">You have <b>${s.statPoints}</b> stat point${s.statPoints > 1 ? 's' : ''} to spend:</p>
        <div class="alloc">
          <button data-a="vit">+ Vitality<br><small>+5 max HP</small></button>
          <button data-a="str">+ Strength<br><small>+2 attack</small></button>
          <button data-a="def">+ Guard<br><small>+1 defense</small></button>
          <button data-a="wis">+ Wisdom<br><small>+1.5s timer, +5% XP</small></button>
        </div>` : ''}
        <h3>Study record</h3>
        <div class="stats-grid">
          <div>Answered <b>${s.totals.answered}</b></div><div>Accuracy <b>${acc}%</b></div>
          <div>Best streak <b>${s.totals.bestStreak}</b></div><div>Battles won <b>${s.totals.battlesWon}</b></div>
        </div>
        <h3>Weak spots</h3>
        ${weak.length ? `<ul class="weak">${weak.map((w) => `<li><b>${esc(w.item.kind === 'pair' ? w.item.term : w.item.q)}</b> <small>${w.acc}% of ${w.seen}</small></li>`).join('')}</ul>` : '<p class="hint">None yet — keep battling!</p>'}
        <div class="row"><button data-act="back">Back</button></div>
      </div>
    </div>`));
    node.querySelectorAll('[data-a]').forEach((b) =>
      b.addEventListener('click', () => {
        if (s.statPoints <= 0) return;
        const before = derivedStats(s).maxHp;
        s.alloc[b.dataset.a]++;
        s.statPoints--;
        if (b.dataset.a === 'vit') s.hp += derivedStats(s).maxHp - before;
        app.persist();
        render();
      })
    );
    node.querySelector('[data-act=back]').addEventListener('click', back);
  };
  render();
}

// --------------------------------------------------------------- settings

export function showSettings(app, back) {
  const st = app.settings;
  const node = mountScreen(h(`<div class="menu-screen dim">
    <div class="panel wide">
      <h2>Settings</h2>
      <label class="field">Music <input type="range" min="0" max="1" step="0.05" value="${st.musicVol}" data-k="musicVol"></label>
      <label class="field">Sound effects <input type="range" min="0" max="1" step="0.05" value="${st.sfxVol}" data-k="sfxVol"></label>
      <label class="field check"><input type="checkbox" ${st.timer ? 'checked' : ''} data-k="timer"> Answer timer (turn off for relaxed studying)</label>
      <h3>AI question maker (Claude API)</h3>
      <p class="hint">Needed only to turn PowerPoints and notes into exam questions. Your key is stored on this device only and sent only to Anthropic.</p>
      <label class="field">API key <input type="password" placeholder="sk-ant-..." value="${esc(st.apiKey)}" data-k="apiKey" autocomplete="off"></label>
      <label class="field">Model <select data-k="model">
        ${[['claude-sonnet-5-5', 'Claude Sonnet 5.5 (best questions)'], ['claude-haiku-5-5', 'Claude Haiku 5.5 (cheapest, fastest)'], ['claude-opus-5-5', 'Claude Opus 5.5 (most thorough)']]
          .map(([v, l]) => `<option value="${v}" ${st.model === v ? 'selected' : ''}>${l}</option>`).join('')}
      </select></label>
      <div class="row"><button class="ghost" data-act="help">How do I get a key?</button><button class="ghost" data-act="test">Test key</button></div>
      <div class="row"><button data-act="back">Done</button></div>
    </div>
  </div>`));
  node.querySelectorAll('[data-k]').forEach((inp) =>
    inp.addEventListener('input', () => {
      const k = inp.dataset.k;
      st[k] = inp.type === 'checkbox' ? inp.checked : inp.type === 'range' ? Number(inp.value) : inp.value.trim();
      saveSettings(st);
      audio.setVolumes(st.musicVol, st.sfxVol);
    })
  );
  node.querySelector('[data-act=help]').addEventListener('click', () => showApiHelp());
  node.querySelector('[data-act=test]').addEventListener('click', async (e) => {
    if (!st.apiKey) return toast('Paste your key first.');
    e.target.disabled = true;
    e.target.textContent = 'Testing…';
    try { await testApiKey(st.apiKey, st.model); toast('✅ Key works!'); }
    catch (err) { toast('❌ ' + err.message, 5000); }
    e.target.disabled = false;
    e.target.textContent = 'Test key';
  });
  node.querySelector('[data-act=back]').addEventListener('click', back);
}

export function showApiHelp() {
  dialog(
    '1. Go to console.anthropic.com and sign up (it is separate from a Claude.ai subscription).\n' +
      '2. Open Settings → Billing and add a small amount of credit ($5 goes a long way: a 40-slide deck costs a few cents).\n' +
      '3. Open API Keys → Create Key, name it "StudyQuest", and copy it (it starts with sk-ant-). You only see it once.\n' +
      '4. Paste it into Settings here and press Test key.\n\n' +
      'Keep the key private, like a password. You can delete it in the Console anytime.',
    ['Got it'],
    { speaker: 'Getting an API key' }
  );
}

// ---------------------------------------------------------------- library

export function showLibrary(app, back) {
  const s = app.save;
  const active = new Set(s.activeDeckIds);
  const node = mountScreen(h(`<div class="menu-screen dim">
    <div class="panel wide">
      <h2>📚 Study decks</h2>
      <p class="hint">Enemies quiz you from the <b>checked</b> decks. Mastery rises as you answer cards correctly over time.</p>
      <div class="decks">${s.decks.length ? '' : '<p class="hint">No decks yet.</p>'}</div>
      <div class="row"><button data-act="add">＋ Add study material</button><button class="ghost" data-act="back">Back</button></div>
    </div>
  </div>`));
  const list = node.querySelector('.decks');
  for (const d of s.decks) {
    const m = deckMastery(s, d);
    const row = h(`<div class="deck-row">
      <label class="deck-check"><input type="checkbox" ${active.has(d.id) ? 'checked' : ''}></label>
      <div class="deck-info"><b>${esc(d.name)}</b><br><small>${d.items.length} cards · ${esc(d.source || '')}</small>
        <div class="bar mastery"><i style="width:${m}%"></i><span>Mastery ${m}%</span></div></div>
      <div class="deck-btns"><button class="ghost small" data-act="view">View</button><button class="ghost small danger" data-act="del">✕</button></div>
    </div>`);
    row.querySelector('input').addEventListener('change', (e) => {
      if (e.target.checked) active.add(d.id); else active.delete(d.id);
      s.activeDeckIds = [...active];
      app.persist();
    });
    row.querySelector('[data-act=view]').addEventListener('click', () => showDeck(app, d, () => showLibrary(app, back)));
    row.querySelector('[data-act=del]').addEventListener('click', async () => {
      if ((await dialog(`Delete the deck "${d.name}"?`, ['Cancel', 'Delete'])) !== 1) return;
      s.decks = s.decks.filter((x) => x !== d);
      s.activeDeckIds = s.activeDeckIds.filter((id) => id !== d.id);
      app.persist();
      showLibrary(app, back);
    });
    list.appendChild(row);
  }
  node.querySelector('[data-act=add]').addEventListener('click', () => showAddMaterial(app, () => showLibrary(app, back)));
  node.querySelector('[data-act=back]').addEventListener('click', back);
}

function itemHtml(it) {
  if (it.kind === 'pair') return `<b>${esc(it.term)}</b> — ${esc(it.def)}`;
  return `<b>Q:</b> ${esc(it.q)}<br><small>✔ ${esc(it.choices[it.answer])}</small>`;
}

function showDeck(app, deck, back) {
  const node = mountScreen(h(`<div class="menu-screen dim">
    <div class="panel wide">
      <h2><input class="deck-name" value="${esc(deck.name)}" maxlength="40"></h2>
      <p class="hint">${deck.items.length} cards. Tap ✕ to remove a card that came out wrong.</p>
      <ul class="items">${deck.items.map((it, i) => `<li data-i="${i}"><span>${itemHtml(it)}</span><button class="ghost small danger">✕</button></li>`).join('')}</ul>
      <div class="row"><button data-act="back">Back</button></div>
    </div>
  </div>`));
  node.querySelector('.deck-name').addEventListener('change', (e) => { deck.name = e.target.value.trim() || deck.name; app.persist(); });
  node.querySelectorAll('.items li button').forEach((b) =>
    b.addEventListener('click', () => {
      const li = b.closest('li');
      const it = deck.items[Number(li.dataset.i)];
      deck.items = deck.items.filter((x) => x !== it);
      app.persist();
      showDeck(app, deck, back);
    })
  );
  node.querySelector('[data-act=back]').addEventListener('click', back);
}

function showAddMaterial(app, back) {
  const st = app.settings;
  let pending = null; // { items, name, source }
  let slides = null;
  const node = mountScreen(h(`<div class="menu-screen dim">
    <div class="panel wide">
      <h2>＋ Add study material</h2>
      <div class="tabs"><button data-tab="paste" class="on">Quizlet / paste</button><button data-tab="file">PowerPoint / file</button><button data-tab="notes">Notes → AI</button></div>

      <div class="tab" data-tab="paste">
        <p class="hint"><b>From Quizlet:</b> open your set → <b>⋯</b> menu → <b>Export</b> → <b>Copy text</b>, then paste below.
        Quizlet doesn’t let other sites read sets from a link, so export is the way in.<br>
        Also works: one card per line as <code>term - definition</code>, <code>term: definition</code> or CSV.</p>
        <textarea rows="7" placeholder="Phishing&#9;A deceptive message that tricks people…&#10;Firewall&#9;Filters network traffic by rules"></textarea>
        <div class="row"><button data-act="parse">Preview cards</button></div>
      </div>

      <div class="tab" data-tab="file" hidden>
        <p class="hint">Upload a <b>.pptx</b> (or .txt/.csv). With an API key, Claude writes exam-style questions from your slides and speaker notes. Without one, terms are pulled from “Term: definition” bullets and slide titles.</p>
        <label class="filebtn">📄 Choose a file<input type="file" accept=".pptx,.txt,.csv,.tsv,.md,application/vnd.openxmlformats-officedocument.presentationml.presentation,text/plain,text/csv,text/tab-separated-values"></label>
        <div class="file-status hint"></div>
        <div class="row file-actions" hidden>
          <button data-act="ai">✨ Make questions with AI</button>
          <button class="ghost" data-act="offline">Extract terms offline</button>
        </div>
      </div>

      <div class="tab" data-tab="notes" hidden>
        <p class="hint">Paste lecture notes, a study guide or a textbook section. Claude turns it into terms and multiple-choice questions.</p>
        <textarea rows="7" class="notes" placeholder="Paste notes here…"></textarea>
        <div class="row"><button data-act="ainotes">✨ Make questions with AI</button></div>
      </div>

      <div class="preview" hidden>
        <h3>Preview</h3>
        <ul class="items"></ul>
        <label class="field">Deck name <input class="deck-name-in" maxlength="40"></label>
        <div class="row"><button data-act="save">Save deck</button></div>
      </div>
      <div class="row"><button class="ghost" data-act="back">Back</button></div>
    </div>
  </div>`));

  const $ = (sel) => node.querySelector(sel);
  node.querySelectorAll('.tabs button').forEach((b) =>
    b.addEventListener('click', () => {
      node.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('on', x === b));
      node.querySelectorAll('.tab').forEach((t) => (t.hidden = t.dataset.tab !== b.dataset.tab));
    })
  );

  const showPreview = (items, name, source) => {
    if (!items.length) {
      $('.preview').hidden = true;
      toast("Couldn't find any cards in that. Check the format and try again.", 4000);
      return;
    }
    pending = { items, source };
    $('.preview').hidden = false;
    const pairs = items.filter((i) => i.kind === 'pair').length;
    const mcqs = items.length - pairs;
    $('.preview h3').textContent = `Preview — ${pairs} terms${mcqs ? `, ${mcqs} questions` : ''}`;
    $('.preview .items').innerHTML = items.slice(0, 8).map((it) => `<li><span>${itemHtml(it)}</span></li>`).join('') + (items.length > 8 ? `<li class="hint">…and ${items.length - 8} more</li>` : '');
    $('.deck-name-in').value = name;
    $('.preview').scrollIntoView({ behavior: 'smooth' });
  };

  const needKey = () => {
    if (st.apiKey) return false;
    dialog('AI question-making needs a Claude API key. Add one in Settings (there is a step-by-step guide there).', ['Open settings', 'Not now']).then((c) => {
      if (c === 0) showSettings(app, () => showAddMaterial(app, back));
    });
    return true;
  };

  const runAi = async (text, name, source, btn) => {
    if (needKey()) return;
    const label = btn.textContent;
    btn.disabled = true;
    try {
      const items = await aiGenerate({
        text, apiKey: st.apiKey, model: st.model,
        onProgress: (i, n) => (btn.textContent = n > 1 ? `Thinking… part ${Math.min(i + 1, n)}/${n}` : 'Thinking…'),
      });
      showPreview(items, name, source);
    } catch (err) {
      const msg = /Failed to fetch|NetworkError|Load failed/i.test(err.message)
        ? "Couldn't reach the Claude API from here. If you're playing inside a preview window, open the game in its own browser tab."
        : err.message;
      toast('AI error: ' + msg, 6000);
    }
    btn.disabled = false;
    btn.textContent = label;
  };

  $('[data-act=parse]').addEventListener('click', () => showPreview(parsePairsText($('[data-tab=paste] textarea').value), 'Quizlet set', 'Pasted / Quizlet'));

  $('input[type=file]').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    const status = $('.file-status');
    if (!file) { status.textContent = 'No file selected.'; return; }
    status.textContent = `Reading ${file.name}…`;
    $('.file-actions').hidden = true;
    try {
      const res = await readStudyFile(file);
      const base = file.name.replace(/\.[^.]+$/, '');
      if (res.type === 'text') {
        const items = parsePairsText(res.text);
        status.textContent = items.length ? `Found ${items.length} cards.` : 'No term/definition lines found — try the Notes → AI tab instead.';
        if (items.length) showPreview(items, base, file.name);
        slides = null;
      } else {
        slides = { list: res.slides, name: base, file: file.name };
        const words = slidesToText(res.slides).split(/\s+/).length;
        status.textContent = `${res.slides.length} slides, about ${words.toLocaleString()} words.`;
        $('.file-actions').hidden = false;
      }
    } catch (err) {
      status.textContent = '⚠ ' + err.message;
    }
  });
  $('[data-act=offline]').addEventListener('click', () => slides && showPreview(slidesToPairsOffline(slides.list), slides.name, slides.file));
  $('[data-act=ai]').addEventListener('click', (e) => slides && runAi(slidesToText(slides.list), slides.name, `${slides.file} (AI)`, e.target));
  $('[data-act=ainotes]').addEventListener('click', (e) => {
    const t = $('.notes').value.trim();
    if (t.length < 40) return toast('Paste a bit more text first.');
    runAi(t, 'My notes', 'Notes (AI)', e.target);
  });

  $('[data-act=save]').addEventListener('click', () => {
    if (!pending) return;
    const s = app.save;
    const deck = { id: uid('d_'), name: $('.deck-name-in').value.trim() || 'New deck', source: pending.source, createdAt: Date.now(), items: pending.items };
    s.decks.push(deck);
    s.activeDeckIds.push(deck.id);
    app.persist();
    toast(`Saved "${deck.name}" (${deck.items.length} cards) — enemies will now quiz you on it!`, 3500);
    back();
  });
  $('[data-act=back]').addEventListener('click', back);
}
