// DOM menus layered over the game canvas.
import { AVATAR_OPTIONS, DEFAULT_LOOK, NPC_LOOKS, drawCharacterPreview, drawHeroFrame, HERO_W, HERO_H, WEARABLES, WEAR_SLOTS, SLOT_LABELS, FREE_WEARABLES, DYE_LABELS, STYLE_LABELS, drawPortrait, moodFor, WEAPON_KINDS, WEAPON_NAMES, drawWeaponIcon } from './art.js';
import { ABILITIES, known } from './abilities.js';
import { cloud, cloudAvailable, onCloudChange, signIn, signUp, signOut, resetPassword, updatePassword, syncAll } from './cloud.js';
import { FURNITURE, WALL_STYLES, FLOOR_STYLES, drawFurniture, ownedCount, placedCount, freeSpot, canPlace } from './home.js';
import { MATERIALS, TRINKETS, WEAPON_RECIPES, ARMOR_RECIPES, canAfford, pay, recipeChips, equipped } from './items.js';
import { audio } from './audio.js';
import {
  listSlots, newSave, saveSlot, deleteSlot, exportSave, canDownload, importSaveInto, loadSlot,
  derivedStats, xpToNext, deckMastery, deckProgress, deckTopics, saveSettings, SLOT_COUNT, WEAPONS, ARMORS, activeItems, areaCaps,
} from './state.js';
import { cleanDeck } from './sanitize.js';
import { parsePairsText, readStudyFile, fileToSections, fileToItemsOffline, mergeItems } from './decks.js';
import { aiGenerate, aiMode, testApiKey, testGeminiKey, getBuiltinClaude, aiRewriteDefs } from './ai.js';
import { weakSpots, pickWeighted, recordSelfRating, setPace, asSentence, isGuessedDeck, playablePoolSize, usableItem } from './quiz.js';
import { escapeHtml as esc, uid } from './util.js';
import { VAULT_RULES, VAULT_FLOORS, vaultZone } from './vault.js';
import { ZONES, regionUnlocked } from './world.js';
import { getClip, setClip, clearClip } from './media.js';
import { drawBackdrop } from './backdrop.js';

const $ui = () => document.getElementById('ui');

function h(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

export function clearAllScreens() {
  clearScreens();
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
const SPEAKER_LOOKS = { 'Nurse Ada': 'healer', 'Merchant Kip': 'shop', 'Librarian Oz': 'librarian', 'Sage Mira': 'sage' };

export function dialog(text, options = ['OK'], { speaker = '' } = {}) {
  return new Promise((resolve) => {
    const look = NPC_LOOKS[SPEAKER_LOOKS[speaker]];
    const node = h(`<div class="dialog panel ${look ? 'has-face' : ''}">
      ${look ? '<canvas class="dialog-face" width="48" height="48"></canvas>' : ''}
      ${speaker ? `<div class="speaker">${esc(speaker)}</div>` : ''}
      <div class="dialog-text">${esc(text).replace(/\n/g, '<br>')}</div>
      <div class="dialog-opts">${options.map((o, i) => `<button data-i="${i}">${esc(o)}</button>`).join('')}</div>
    </div>`);
    document.getElementById('dialogs').appendChild(node);
    if (look) {
      const ctx = node.querySelector('.dialog-face').getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(drawCharacterPreview(look, 0, 0, 3), 0, 0, 48, 48, 0, 0, 48, 48);
    }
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
    <canvas class="title-hero" width="64" height="96"></canvas>
    <button class="big blink">▶ Press Start</button>
    <div class="title-foot">WASD to move · E to talk</div>
  </div>`));
  const cv = node.querySelector('canvas');
  let f = 0;
  const looks = [DEFAULT_LOOK, { ...DEFAULT_LOOK, hairStyle: 'long', hair: '#e6be62', shirt: '#eb3b5a' }, { ...DEFAULT_LOOK, hairStyle: 'spiky', hair: '#2e86de', shirt: '#20bf6b', skin: '#8d5524' }];
  const anim = setInterval(() => {
    if (!cv.isConnected) return clearInterval(anim);
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, 64, 96);
    ctx.drawImage(drawCharacterPreview(looks[Math.floor(f / 8) % 3], 0, 2 + (f % 4), 4), 0, 0);
    f++;
  }, 180);
  node.querySelector('button').addEventListener('click', () => {
    audio.unlock();
    getClip('victory').then((c) => c && audio.setCustomVictory(c.data)).catch(() => {});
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
      <p class="hint">Each slot keeps its own hero, decks and progress — e.g. one per class.<br>
      <b>Adding PDFs or PowerPoints?</b> Play a slot, then tap <b>📚</b> in the top-right corner.</p>
      <div class="cloud-bar"></div>
      <div class="slots"></div>
      <div class="row"><button class="ghost" data-act="settings">Settings</button></div>
    </div>
  </div>`));
  mountCloudBar(app, node.querySelector('.cloud-bar'), () => showSlots(app));
  const wrap = node.querySelector('.slots');
  slots.forEach((s, i) => {
    const n = i + 1;
    const card = h(`<div class="slot-card">
      <div class="slot-num">SLOT ${n}</div>
      ${s ? `<canvas width="48" height="48"></canvas>
        <div class="slot-info"><b>${esc(s.name)}</b> · Lv ${s.level}<br>
        <small>${s.decks.length} deck${s.decks.length === 1 ? '' : 's'} · ${s.decks.reduce((a, d) => a + d.items.length, 0)} cards<br>
        Played ${new Date(s.updatedAt).toLocaleDateString()}</small></div>
        <div class="slot-btns"><button data-act="play">Play</button><button class="ghost" data-act="backup">Transfer</button><button class="ghost danger" data-act="delete" title="Delete">✕</button></div>`
      : `<div class="slot-info empty">Empty</div>
        <div class="slot-btns"><button data-act="new">New game</button><button class="ghost" data-act="import">Load save</button></div>`}
    </div>`);
    if (s) card.querySelector('canvas').getContext('2d').drawImage(drawCharacterPreview(s.look, 0, 0, 2), 8, 0);
    card.addEventListener('click', async (e) => {
      const act = e.target.closest('button')?.dataset.act;
      if (act === 'play') app.startGame(loadSlot(n));
      if (act === 'new') showAvatarCreator(app, { slot: n });
      if (act === 'backup') showBackup(app, n, s);
      if (act === 'delete') {
        const c = await dialog(`Delete slot ${n} (${s.name}, Lv ${s.level})? This removes its decks and progress${cloud.user ? ' here and from your online save' : ' on this device'}.`, ['Cancel', 'Delete']);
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
    if (accept) inp.accept = accept; // left empty on purpose for most pickers: phones grey out files they can't map to a type
    inp.style.cssText = 'position:fixed;left:-1000px;top:0;width:1px;height:1px;opacity:0';
    document.body.appendChild(inp);
    const done = (f) => { inp.remove(); resolve(f); };
    inp.addEventListener('change', () => done(inp.files?.[0] || null), { once: true });
    inp.addEventListener('cancel', () => done(null), { once: true });
    inp.click();
  });
}

/** True for PDFs, Office files and anything else that clearly isn't a JSON save. */
async function isStudyFile(f) {
  const head = String.fromCharCode(...new Uint8Array(await f.slice(0, 4).arrayBuffer()));
  if (head.startsWith('%PDF') || head.startsWith('PK') || head.charCodeAt(0) === 0xd0) return true;
  return /\.(pdf|pptx?|docx?|key|txt|csv|tsv|md)$/i.test(f.name);
}

/** Someone picked study material on the save screen: offer to put it in a deck instead. */
async function redirectStudyFile(app, n, save, f) {
  const msg = `"${f.name}" is study material, not a save file. The Transfer screen only moves game saves between devices.\n\n` +
    (save ? `Want to add it to ${save.name}'s study decks instead?` : 'Want to start a new game in this slot and add it to your decks?');
  const c = await dialog(msg, [save ? 'Add to my decks' : 'Start new game with it', 'Cancel']);
  if (c !== 0) return;
  app.pendingStudyFiles = [f];
  if (save) app.startGame(loadSlot(n));
  else showAvatarCreator(app, { slot: n });
}

function showBackup(app, n, save) {
  const json = save ? JSON.stringify(save) : '';
  const node = mountScreen(h(`<div class="menu-screen">
    <div class="panel wide">
      <h2>Transfer save — slot ${n}</h2>
      <p class="hint">Progress saves automatically on this device. Use this to move a save to another phone or computer, or to keep a spare copy.</p>
      ${save ? `<h3>Send this save to another device</h3>
        <p class="hint">Copy this text (or download it), send it to yourself, then open StudyQuest on the other device and use <b>Load save</b>.</p>
        <textarea rows="4" readonly class="bk-out"></textarea>
        <div class="row"><button class="ghost" data-act="dl" hidden>Download file</button><button data-act="copy">Copy text</button></div>` : ''}
      <h3>${save ? 'Replace this slot with a save from another device' : 'Load a save from another device'}</h3>
      <p class="hint">Choose the save file, or paste the save text below.</p>
      <div class="row" style="justify-content:flex-start"><button class="ghost" data-act="file">Choose save file</button></div>
      <textarea rows="4" class="bk-in" placeholder="Paste save text here…"></textarea>
      <div class="bk-status hint"></div>
      <div class="row"><button class="ghost" data-act="back">Back</button><button data-act="restore">Load</button></div>
    </div>
  </div>`));
  const $ = (q) => node.querySelector(q);
  const status = (t) => ($('.bk-status').textContent = t);
  if (save) {
    $('.bk-out').value = json;
    canDownload().then((ok) => { const b = $('[data-act=dl]'); if (b) b.hidden = !ok; });
  }
  const restore = async (text) => {
    if (!text.trim()) return status('Paste the save text or choose a file first.');
    if (save && (await dialog(`Replace ${save.name} (Lv ${save.level}) in slot ${n} with this save?`, ['Cancel', 'Replace'])) !== 1) return;
    try {
      const data = importSaveInto(n, text.trim());
      toast(`Loaded ${data.name} (Lv ${data.level}) into slot ${n}!`);
      showSlots(app);
    } catch (err) {
      status('' + (err instanceof SyntaxError ? 'That text isn\u2019t a complete save. Make sure you copied all of it.' : err.message));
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
    if (act === 'dl') {
      try { await exportSave(save); } catch { toast('Download didn\u2019t go through. Use Copy text instead.'); }
    }
    if (act === 'file') {
      const f = await pickFile('');
      if (!f) return;
      if (await isStudyFile(f)) return redirectStudyFile(app, n, save, f);
      status(`Reading ${f.name}…`);
      try { await restore(await f.text()); } catch (err) { status('' + err.message); }
    }
    if (act === 'restore') restore($('.bk-in').value);
  });
}

// ------------------------------------------------------------------ avatar


// ---- colour helpers for the look sliders
const SKIN_STOPS = ['#ffe3c8', '#ffdbb5', '#f1c27d', '#e0ac69', '#c68642', '#a86b3c', '#8d5524', '#5c3a21', '#3d2614'];
const hexRgb = (hx) => [1, 3, 5].map((i) => parseInt(hx.slice(i, i + 2), 16));
const rgbHex = (r, g, b) => '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
function skinAt(t) {
  const i = Math.min(SKIN_STOPS.length - 2, Math.floor(t)), f = t - i;
  const a = hexRgb(SKIN_STOPS[i]), b = hexRgb(SKIN_STOPS[i + 1]);
  return rgbHex(...a.map((v, k) => v + (b[k] - v) * f));
}
function skinIndex(hex) {
  const c = hexRgb(hex);
  let best = 0, bd = Infinity;
  for (let t = 0; t <= SKIN_STOPS.length - 1; t += 0.05) { const d = hexRgb(skinAt(t)).reduce((n, v, k) => n + (v - c[k]) ** 2, 0); if (d < bd) { bd = d; best = t; } }
  return best;
}
function hslToHex(h, s, l) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return rgbHex(f(0) * 255, f(8) * 255, f(4) * 255);
}
function hexToHsl(hex) {
  const [r, g, b] = hexRgb(hex).map((v) => v / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, Math.round(l * 100)];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [Math.round((h * 60 + 360) % 360), Math.round(s * 100), Math.round(l * 100)];
}

/** Everything you own that fits a slot (free basics + bought vanity items). */
export const ownedWearables = (save) => new Set([...FREE_WEARABLES, ...(save?.vanity || [])]);

/** Live preview: your overworld sprite (turnable) beside your battle pose. */
function mountLookPreview(node, getLook, getTier = () => 0) {
  let dir = 0, frame = 0;
  const cv = node.querySelector('canvas.pv-world'), hv = node.querySelector('canvas.pv-hero');
  const render = () => {
    const look = getLook();
    const ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false; ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.drawImage(drawCharacterPreview(look, dir, 2 + (frame % 4), 6), 0, 0);
    if (hv) {
      const hx = hv.getContext('2d'); hx.imageSmoothingEnabled = false; hx.clearRect(0, 0, hv.width, hv.height);
      hx.drawImage(drawHeroFrame(look, [0, 1, 0, 1, 2, 2, 0, 1, 4, 4][Math.floor(frame / 3) % 10], getTier()), 0, 0, HERO_W * 3, HERO_H * 3);
    }
  };
  const anim = setInterval(() => { if (!cv.isConnected) return clearInterval(anim); frame++; render(); }, 200);
  node.querySelectorAll('[data-rot]').forEach((b) => b.addEventListener('click', () => { dir = (dir + (b.dataset.rot === '1' ? 1 : 3)) % 4; render(); }));
  return render;
}

/** Wardrobe: change your appearance and what you wear. Also the new-hero creator. */
export function showAvatarCreator(app, { slot, existing = null, onDone = null }) {
  const look = { ...DEFAULT_LOOK, ...(existing?.look || {}) };
  const owned = ownedWearables(existing);
  const trinketsOwned = existing?.trinkets || [];
  const node = mountScreen(h(`<div class="menu-screen">
    <div class="panel wide avatar">
      <h2>${existing ? 'Wardrobe' : 'Create your hero'}</h2>
      <div class="avatar-layout">
        <div class="avatar-preview">
          <div class="pv-pair"><canvas class="pv-world" width="96" height="144"></canvas><canvas class="pv-hero" width="${HERO_W * 3}" height="${HERO_H * 3}"></canvas></div>
          <div class="row"><button class="ghost small" data-rot="-1">⟲</button><button class="ghost small" data-rot="1">⟳</button></div>
        </div>
        <div class="avatar-opts"></div>
      </div>
      ${existing ? '' : `<label class="field">Name <input maxlength="14" value="Hero" class="name-input"></label>`}
      <div class="row"><button class="ghost" data-act="back">Back</button><button class="ghost" data-act="random">Random</button><button data-act="done">${existing ? 'Save' : 'Start adventure ▶'}</button></div>
    </div>
  </div>`));
  const opts = node.querySelector('.avatar-opts');
  // ---- tabs keep the options in small, related groups
  const TABS = [['body', 'Body'], ['hair', 'Hair'], ['clothes', 'Clothes'], ['wear', 'Extras'], ['weapon', 'Weapon'], ...(existing ? [['guard', 'Accessory']] : [])];
  opts.innerHTML = `<div class="tabs look-tabs">${TABS.map(([id, l], i) => `<button class="tab ${i ? '' : 'on'}" data-tab="${id}">${l}</button>`).join('')}</div>`
    + TABS.map(([id], i) => `<div class="look-pane" data-pane="${id}" ${i ? 'hidden' : ''}></div>`).join('');
  const pane = (id) => opts.querySelector(`[data-pane="${id}"]`);
  opts.querySelectorAll('[data-tab]').forEach((t) => t.addEventListener('click', () => {
    opts.querySelectorAll('[data-tab]').forEach((x) => x.classList.toggle('on', x === t));
    opts.querySelectorAll('[data-pane]').forEach((p) => (p.hidden = p.dataset.pane !== t.dataset.tab));
  }));
  const sliders = []; // refreshed when Random changes the look
  const addRow = (where, key, label, values, fmt = (v) => v, meta = () => ({})) => {
    const row = h(`<div class="opt-row"><span>${esc(label)}</span><div class="opt-vals"></div></div>`);
    const vals = row.querySelector('.opt-vals');
    values.forEach((v) => {
      const { locked = false, title = fmt(v), cls = '' } = meta(v);
      const b = h(`<button class="opt word ${cls}" title="${esc(title)}" ${locked ? 'disabled' : ''}>${esc((locked ? '🔒 ' : '') + fmt(v))}</button>`);
      b.addEventListener('click', () => { look[key] = v; render(); if (key === 'trinket' && TRINKETS[v]) toast(`${TRINKETS[v].name}: ${TRINKETS[v].buff}`); });
      b.dataset.key = key; b.dataset.val = v;
      vals.appendChild(b);
    });
    where.appendChild(row);
    return row;
  };
  /** Colour picked with sliders: hue / vividness / lightness (skin uses one light-to-deep slider). */
  const addColor = (where, key, label, { skinTone = false } = {}) => {
    const row = h(`<div class="color-row"><span>${esc(label)}</span><i class="chip-now"></i><div class="sliders"></div></div>`);
    const box = row.querySelector('.sliders');
    const mk = (name, max, grad) => {
      const r = h(`<label class="sl"><small>${name}</small><input type="range" min="0" max="${max}" step="1"></label>`);
      box.appendChild(r);
      return { input: r.querySelector('input'), grad };
    };
    let parts;
    if (skinTone) {
      const s0 = mk('Tone', SKIN_STOPS.length * 20 - 20);
      parts = [s0];
      s0.input.style.background = `linear-gradient(90deg, ${SKIN_STOPS.join(',')})`;
      s0.input.addEventListener('input', () => { look[key] = skinAt(+s0.input.value / 20); sync(); render(); });
    } else {
      const hue = mk('Hue', 360), sat = mk('Vivid', 100), lig = mk('Light', 100);
      parts = [hue, sat, lig];
      const upd = () => { look[key] = hslToHex(+hue.input.value, +sat.input.value, +lig.input.value); sync(true); render(); };
      for (const q of parts) q.input.addEventListener('input', upd);
    }
    const chip = row.querySelector('.chip-now');
    const sync = (fromSlider = false) => {
      chip.style.background = look[key];
      if (skinTone) { if (!fromSlider) parts[0].input.value = Math.round(skinIndex(look[key]) * 20); return; }
      const [hh, ss, ll] = hexToHsl(look[key]);
      if (!fromSlider) { parts[0].input.value = hh; parts[1].input.value = ss; parts[2].input.value = ll; }
      const [H, S, L] = parts.map((q) => +q.input.value);
      parts[0].input.style.background = `linear-gradient(90deg, ${[0, 60, 120, 180, 240, 300, 360].map((x) => hslToHex(x, Math.max(S, 35), Math.min(Math.max(L, 30), 70))).join(',')})`;
      parts[1].input.style.background = `linear-gradient(90deg, ${hslToHex(H, 0, L)}, ${hslToHex(H, 100, L)})`;
      parts[2].input.style.background = `linear-gradient(90deg, #000, ${hslToHex(H, S, 50)}, #fff)`;
    };
    sliders.push(() => sync());
    sync();
    where.appendChild(row);
  };
  const nice = (v) => STYLE_LABELS[v] || v;
  // Body
  addColor(pane('body'), 'skin', 'Skin', { skinTone: true });
  addRow(pane('body'), 'lashes', 'Eyes', [false, true], (v) => (v ? 'lashes' : 'plain'));
  // Clothes
  const C = pane('clothes');
  addRow(C, 'top', 'Top', AVATAR_OPTIONS.top, nice);
  addColor(C, 'shirt', 'Shirt');
  const coatBox = h('<div class="sub-box"></div>'); C.appendChild(coatBox);
  addColor(coatBox, 'outer', 'Jacket');
  addRow(C, 'bottom', 'Bottom', AVATAR_OPTIONS.bottom);
  const pantsBox = h('<div class="sub-box"></div>'); C.appendChild(pantsBox);
  addColor(pantsBox, 'pants', 'Color');
  addRow(C, 'belt', 'Belt', [true, false], (v) => (v ? 'on' : 'off'));
  addRow(C, 'shoes', 'Shoes', AVATAR_OPTIONS.shoes);
  addColor(C, 'shoeColor', 'Shoe color');
  // Hair
  addRow(pane('hair'), 'hairStyle', 'Style', AVATAR_OPTIONS.hairStyle, nice);
  addColor(pane('hair'), 'hair', 'Color');
  addRow(pane('hair'), 'dyeStyle', 'Dye', AVATAR_OPTIONS.dyeStyle, (v) => DYE_LABELS[v]);
  const dyeBox = h('<div class="dye-box"></div>');
  pane('hair').appendChild(dyeBox);
  addColor(dyeBox, 'dye', 'Dye color');
  // Outfit
  pane('wear').appendChild(h(`<p class="hint">${existing ? 'Buy more in the Shop’s boutique.' : 'More to unlock in the Shop’s boutique later.'}</p>`));
  for (const sl of WEAR_SLOTS) {
    // shop items, plus any guardian accessories you've forged (worn here just for looks)
    const items = Object.keys(WEARABLES).filter((k) => WEARABLES[k].slot === sl && (!WEARABLES[k].trinket || trinketsOwned.includes(k)));
    addRow(pane('wear'), sl, SLOT_LABELS[sl], ['none', ...items], (v) => (v === 'none' ? 'none' : WEARABLES[v].name), (v) => {
      const locked = v !== 'none' && !WEARABLES[v].trinket && !owned.has(v);
      return { locked, cls: WEARABLES[v]?.trinket ? 'trinket' : '', title: locked ? `${WEARABLES[v].name}: ${WEARABLES[v].price}g at the Shop` : v === 'none' ? 'nothing' : WEARABLES[v].trinket ? `${WEARABLES[v].name} (for looks; pick which one gives its bonus under Accessory)` : WEARABLES[v].name };
    });
  }
  addColor(pane('wear'), 'accColor', 'Accent color');
  // Weapon style: pictures, coloured by your current upgrade at the Shop
  const tier = existing?.gear?.weapon || 0;
  pane('weapon').appendChild(h(`<p class="hint">Pick how you fight. Its colour comes from your weapon upgrade at the Shop (now: <b>${['wood', 'bronze', 'iron', 'mythril', 'gold', 'coral', 'frost', 'magma', 'starfall', 'neon', 'chrome', 'plasma', 'quantum'][tier] || 'wood'}</b>).</p>`));
  const wrow = h('<div class="weapon-grid"></div>');
  for (const k of WEAPON_KINDS) {
    const b = h(`<button class="opt pic" title="${esc(WEAPON_NAMES[k])}"><img alt=""><small>${esc(WEAPON_NAMES[k])}</small></button>`);
    b.querySelector('img').src = drawWeaponIcon(k, tier).toDataURL();
    b.dataset.key = 'weapon'; b.dataset.val = k;
    b.addEventListener('click', () => { look.weapon = k; render(); });
    wrow.appendChild(b);
  }
  pane('weapon').appendChild(wrow);
  // Guardian accessory
  if (existing) {
    pane('guard').appendChild(h('<p class="hint">Forged from a guardian’s core. <b>One</b> gives its bonus at a time; pick it here. You can still wear the others for looks under <b>Extras</b>.</p>'));
    addRow(pane('guard'), 'trinket', 'Bonus from', ['none', ...Object.keys(TRINKETS)], (v) => (v === 'none' ? 'none' : TRINKETS[v].name), (v) => {
      if (v === 'none') return {};
      const t = TRINKETS[v], locked = !trinketsOwned.includes(v);
      return { locked, cls: 'trinket', title: `${t.name}: ${t.buff}${locked ? ` (forge it at the Shop after defeating ${t.from})` : ''}` };
    });
    const sw = h(`<label class="check show-trinket"><input type="checkbox"> Show it on my character <small class="hint">(the buff works either way)</small></label>`);
    sw.querySelector('input').addEventListener('change', (e) => { look.showTrinket = e.target.checked; render(); });
    pane('guard').appendChild(sw);
  }
  const drawPreview = mountLookPreview(node, () => look, () => existing?.gear?.weapon || 0);
  function render() {
    drawPreview();
    node.querySelectorAll('.opt').forEach((b) => b.classList.toggle('on', String(look[b.dataset.key]) === b.dataset.val));
    dyeBox.hidden = !look.dyeStyle || look.dyeStyle === 'none';
    coatBox.hidden = !['jacket', 'suit', 'vest'].includes(look.top);
    pantsBox.hidden = look.bottom === 'dress';
    node.querySelectorAll('.opt[data-key=belt]').forEach((b) => (b.closest('.opt-row').hidden = look.bottom === 'dress'));
    const sw = node.querySelector('.show-trinket');
    if (sw) { sw.querySelector('input').checked = look.showTrinket !== false; sw.hidden = !look.trinket || look.trinket === 'none'; }
    const shownTrinket = look.trinket && look.trinket !== 'none' && look.showTrinket !== false ? WEARABLES[look.trinket] : null;
    node.querySelectorAll('.opt-row').forEach((r) => r.classList.remove('covered'));
    if (shownTrinket) node.querySelector(`.opt[data-key="${shownTrinket.slot}"]`)?.closest('.opt-row').classList.add('covered');
  }
  node.querySelector('[data-act=random]').addEventListener('click', () => {
    const r = (a, b) => a + Math.random() * (b - a);
    look.skin = skinAt(r(0, SKIN_STOPS.length - 1));
    look.hairStyle = AVATAR_OPTIONS.hairStyle[Math.floor(Math.random() * AVATAR_OPTIONS.hairStyle.length)];
    look.hair = Math.random() < 0.7 ? hslToHex(r(15, 45), r(25, 65), r(10, 80)) : hslToHex(r(0, 360), r(40, 80), r(35, 60));
    look.shirt = hslToHex(r(0, 360), r(35, 80), r(30, 65));
    look.pants = hslToHex(r(190, 260), r(10, 40), r(15, 40));
    look.accColor = hslToHex(r(0, 360), r(55, 85), r(45, 60));
    look.dyeStyle = Math.random() < 0.6 ? 'none' : AVATAR_OPTIONS.dyeStyle[1 + Math.floor(Math.random() * 3)];
    look.dye = hslToHex(r(0, 360), r(50, 85), r(25, 70));
    const one = (a) => a[Math.floor(Math.random() * a.length)];
    look.top = one(AVATAR_OPTIONS.top); look.bottom = one(AVATAR_OPTIONS.bottom); look.shoes = one(AVATAR_OPTIONS.shoes); look.shoeColor = hslToHex(r(0, 360), r(10, 70), r(12, 55)); look.lashes = Math.random() < 0.5;
    look.outer = hslToHex(r(0, 360), r(10, 60), r(15, 45)); look.belt = Math.random() < 0.7;
    sliders.forEach((f) => f());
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

// ------------------------------------------------------------------- cloud saves

const syncLabel = () => ({ synced: `Saved online${cloud.lastSync ? ` · ${new Date(cloud.lastSync).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ''}`, pending: 'Saving soon…', saving: 'Syncing…', error: `Not saved online yet: ${cloud.error || 'will retry'}` }[cloud.status] || 'Online saves on');

/** The strip on the slot screen: sign in, or who you're signed in as and whether it's synced. */
function mountCloudBar(app, el, rerender) {
  if (!cloudAvailable()) { el.remove(); return; }
  const paint = () => {
    if (!el.isConnected) return off();
    el.innerHTML = cloud.user
      ? `<span class="cb-state ${cloud.status}">${esc(syncLabel())}</span><span class="cb-who">${esc(cloud.user.email || '')}</span><button class="small ghost" data-act="cloud-out">Sign out</button>`
      : `<span><b>Keep your progress safe.</b> Sign in to save online and play on any device.</span><button class="small" data-act="cloud-in">Sign in</button>`;
  };
  let lastStatus = cloud.status;
  const off = onCloudChange(() => {
    // fresh saves arrived from the account: redraw the slot cards
    if (lastStatus !== 'synced' && cloud.status === 'synced' && el.isConnected) { lastStatus = cloud.status; return rerender(); }
    lastStatus = cloud.status; paint();
  });
  el.addEventListener('click', async (e) => {
    const a = e.target.closest('button')?.dataset.act;
    if (a === 'cloud-in') showSignIn(app, rerender);
    if (a === 'cloud-out') {
      const c = await dialog('Sign out? Your saves stay online and on this device. Sign in again any time to keep syncing.', ['Cancel', 'Sign out']);
      if (c === 1) { await signOut(); rerender(); }
    }
  });
  paint();
}

/** Email + password sign-in / create account / forgot password. */
export function showSignIn(app, onDone) {
  let mode = 'in';
  const node = mountScreen(h(`<div class="menu-screen dim"><div class="panel signin"></div></div>`));
  const box = node.querySelector('.signin');
  const render = (msg = '', ok = false) => {
    box.innerHTML = `<h2>${{ in: 'Sign in', up: 'Create an account', reset: 'Reset your password' }[mode]}</h2>
      <p class="hint">${mode === 'reset' ? 'We’ll email you a link to set a new password.' : 'Your save slots are stored online under this account, so clearing your browser or switching devices won’t lose them.'}</p>
      <form class="col">
        <label class="field">Email <input type="email" name="email" autocomplete="email" required></label>
        ${mode === 'reset' ? '' : `<label class="field">Password <input type="password" name="pw" minlength="8" autocomplete="${mode === 'up' ? 'new-password' : 'current-password'}" required></label>`}
        ${mode === 'up' ? `<label class="field">Password again <input type="password" name="pw2" minlength="8" autocomplete="new-password" required></label>` : ''}
        ${msg ? `<p class="${ok ? 'good' : 'bad'} msg">${esc(msg)}</p>` : ''}
        <div class="row"><button type="button" class="ghost" data-act="back">Back</button><button type="submit">${{ in: 'Sign in', up: 'Create account', reset: 'Send link' }[mode]}</button></div>
      </form>
      <p class="hint switch">${mode === 'in' ? `New here? <a href="#" data-m="up">Create an account</a> · <a href="#" data-m="reset">Forgot password?</a>` : `Have an account? <a href="#" data-m="in">Sign in</a>`}</p>`;
    box.querySelector('input').focus();
  };
  box.addEventListener('click', (e) => {
    const m = e.target.closest('[data-m]')?.dataset.m;
    if (m) { e.preventDefault(); mode = m; render(); }
    if (e.target.closest('[data-act=back]')) { node.remove(); onDone?.(); }
  });
  box.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target), email = String(f.get('email') || '').trim(), pw = String(f.get('pw') || '');
    const btn = box.querySelector('[type=submit]'); btn.disabled = true; btn.textContent = 'One moment…';
    try {
      if (mode === 'up') {
        if (pw !== f.get('pw2')) throw new Error('The passwords don’t match.');
        const { needsConfirm } = await signUp(email, pw);
        if (needsConfirm) { mode = 'in'; render('Account created! Check your email for a confirmation link, then sign in here.', true); return; }
      } else if (mode === 'reset') {
        await resetPassword(email); mode = 'in'; render('If that email has an account, a reset link is on its way.', true); return;
      } else await signIn(email, pw);
      node.remove();
      toast('Signed in. Your saves now sync online.', 3500);
      onDone?.();
    } catch (err) { render(err.message); box.querySelector('input[type=email]').value = email; }
  });
  render();
}

/** First sign-in on a device that already has a different hero in a slot: ask which to keep. */
export async function chooseCloudConflict(slot, local, remote) {
  const when = (t) => (t ? new Date(t).toLocaleDateString() : '?');
  const c = await dialog(
    `Slot ${slot} has a different hero on this device than in your account.\n\nThis device: ${local.name}, Lv ${local.level} (played ${when(local.updatedAt)})\nOnline: ${remote.name}, Lv ${remote.level} (played ${when(remote.updatedAt)})\n\nWhich one should slot ${slot} keep? The other is replaced.`,
    [`Keep online (Lv ${remote.level})`, `Keep this device (Lv ${local.level})`],
    { speaker: 'Two saves for one slot' }
  );
  return c === 1 ? 'local' : 'cloud';
}

/** After a password-reset email link: let them set the new password. */
export function showNewPassword() {
  const node = mountScreen(h(`<div class="menu-screen dim"><div class="panel signin"><h2>Set a new password</h2>
    <form class="col"><label class="field">New password <input type="password" name="pw" minlength="8" autocomplete="new-password" required></label>
    <p class="bad msg" hidden></p><div class="row"><button type="submit">Save password</button></div></form></div></div>`));
  node.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try { await updatePassword(new FormData(e.target).get('pw')); node.remove(); toast('Password updated. You’re signed in.'); }
    catch (err) { const m = node.querySelector('.msg'); m.hidden = false; m.textContent = err.message; }
  });
}

// ------------------------------------------------------------------- house

/** A furniture icon fitted into a small canvas. */
function paintFurnIcon(cv, kind, color) {
  const art = drawFurniture(kind, color);
  const x = cv.getContext('2d'); x.imageSmoothingEnabled = false; x.clearRect(0, 0, cv.width, cv.height);
  const k = Math.max(1, Math.floor(Math.min(cv.width / art.width, cv.height / art.height) * 2) / 2);
  x.drawImage(art, (cv.width - art.width * k) / 2, (cv.height - art.height * k) / 2, art.width * k, art.height * k);
}

/** Hue / vivid / light sliders for any colour. */
function colorSliders(where, label, get, set) {
  const row = h(`<div class="color-row"><span>${esc(label)}</span><i class="chip-now"></i><div class="sliders"></div></div>`);
  const box = row.querySelector('.sliders'), chip = row.querySelector('.chip-now');
  const ins = ['Hue', 'Vivid', 'Light'].map((n, i) => { const r = h(`<label class="sl"><small>${n}</small><input type="range" min="0" max="${i ? 100 : 360}"></label>`); box.appendChild(r); return r.querySelector('input'); });
  const paint = () => {
    const [H, S, L] = ins.map((q) => +q.value);
    chip.style.background = get();
    ins[0].style.background = `linear-gradient(90deg, ${[0, 60, 120, 180, 240, 300, 360].map((x) => hslToHex(x, Math.max(S, 35), Math.min(Math.max(L, 30), 70))).join(',')})`;
    ins[1].style.background = `linear-gradient(90deg, ${hslToHex(H, 0, L)}, ${hslToHex(H, 100, L)})`;
    ins[2].style.background = `linear-gradient(90deg, #000, ${hslToHex(H, S, 50)}, #fff)`;
  };
  const sync = () => { const [a, b, c] = hexToHsl(get()); ins[0].value = a; ins[1].value = b; ins[2].value = c; paint(); };
  ins.forEach((q) => q.addEventListener('input', () => { set(hslToHex(+ins[0].value, +ins[1].value, +ins[2].value)); paint(); }));
  sync();
  where.appendChild(row);
  return sync;
}

/** The bar shown inside your house: Decorate mode with furniture and room tabs. */
export function showHomePanel(app, scene) {
  const s = app.save, home = s.home;
  app.homePanel?.remove();
  const el = h(`<div class="home-panel panel"></div>`);
  document.getElementById('ui').appendChild(el);
  app.homePanel = el;
  let tab = 'furn';
  const api = {
    onSelect: () => { render(); requestAnimationFrame(() => scene.fit?.()); },
    store: () => { if (!scene.selected) return; home.items = home.items.filter((i) => i !== scene.selected); scene.select(null); scene.afterChange(); render(); audio.sfxPlay('select'); },
    flip: () => { if (!scene.selected) return; scene.selected.flip = !scene.selected.flip; scene.afterChange(); },
    remove: () => el.remove(),
  };
  const render = () => {
    if (!scene.decorating) {
      el.className = 'home-panel panel slim';
      el.innerHTML = `<b>Your house</b><span class="hint">Walk out the door to leave.</span><button data-act="deco">Decorate</button>`;
      return;
    }
    el.className = 'home-panel panel';
    const it = scene.selected, f = it && FURNITURE[it.kind];
    const inv = Object.keys(FURNITURE).map((k) => [k, ownedCount(s, k) - placedCount(home, k)]).filter(([, n]) => n > 0);
    el.innerHTML = `<div class="hp-top"><div class="tabs"><button class="${tab === 'furn' ? 'on' : ''}" data-tab="furn">Furniture</button><button class="${tab === 'room' ? 'on' : ''}" data-tab="room">Room</button></div><button data-act="done">✔ Done</button></div>
      <div class="hp-body"></div>`;
    const body = el.querySelector('.hp-body');
    if (tab === 'furn') {
      if (it) {
        body.appendChild(h(`<div class="hp-sel"><b>${esc(f.name)}</b>
          <div class="row"><button class="small ghost" data-mv="-1,0">◀</button><button class="small ghost" data-mv="0,-1">▲</button><button class="small ghost" data-mv="0,1">▼</button><button class="small ghost" data-mv="1,0">▶</button>
          <button class="small ghost" data-act="flip">Flip</button><button class="small ghost" data-act="store">Put away</button></div></div>`));
        if (f.tint) colorSliders(body, 'Color', () => it.color || f.tint, (c) => { it.color = c; scene.afterChange(); });
      } else body.appendChild(h(`<p class="hint">Drag furniture to move it, or tap one to select it. Arrow keys nudge, F flips, Delete puts it away.</p>`));
      body.appendChild(h(`<div class="hp-inv">${inv.length ? inv.map(([k, n]) => `<button class="hp-item" data-place="${k}"><canvas width="40" height="40" data-kind="${k}"></canvas><small>${esc(FURNITURE[k].name)}${n > 1 ? ` ×${n}` : ''}</small></button>`).join('')
        : '<p class="hint">Everything you own is placed. Buy more furniture at the Shop.</p>'}</div>`));
      body.querySelectorAll('canvas[data-kind]').forEach((cv) => paintFurnIcon(cv, cv.dataset.kind));
    } else {
      const row = (key, label, vals) => {
        const r = h(`<div class="opt-row"><span>${label}</span><div class="opt-vals">${vals.map((v) => `<button class="opt word ${home[key] === v ? 'on' : ''}" data-room="${key}" data-v="${v}">${v}</button>`).join('')}</div></div>`);
        body.appendChild(r);
      };
      row('wallStyle', 'Wallpaper', WALL_STYLES);
      colorSliders(body, 'Wall color', () => home.wall, (c) => { home.wall = c; scene.refreshRoom(); app.persist(); });
      row('floorStyle', 'Floor', FLOOR_STYLES);
      colorSliders(body, 'Floor color', () => home.floor, (c) => { home.floor = c; scene.refreshRoom(); app.persist(); });
    }
  };
  const refit = () => requestAnimationFrame(() => scene.fit?.());
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    refit();
    if (b.dataset.act === 'deco') { scene.setDecorating(true); render(); }
    if (b.dataset.act === 'done') { scene.setDecorating(false); app.persist(); render(); }
    if (b.dataset.tab) { tab = b.dataset.tab; render(); }
    if (b.dataset.act === 'flip') api.flip();
    if (b.dataset.act === 'store') api.store();
    if (b.dataset.mv) { const [dx, dy] = b.dataset.mv.split(',').map(Number); scene.nudge(dx, dy); }
    if (b.dataset.room) { home[b.dataset.room] = b.dataset.v; scene.refreshRoom(); app.persist(); render(); }
    if (b.dataset.place) {
      const kind = b.dataset.place, spot = freeSpot(home, kind);
      if (!spot) return toast('No room for that right now. Move something first.');
      const it = { id: uid(), kind, x: spot[0], y: spot[1] };
      home.items.push(it);
      scene.afterChange(); scene.select(it); audio.sfxPlay('select');
    }
  });
  render();
  return api;
}

// --------------------------------------------------------------------- HUD

export function showHud(app) {
  let hud = document.getElementById('hud');
  hud.innerHTML = `<div class="hud-left kh">
      <div class="kh-ring"><canvas class="hud-face" width="32" height="32"></canvas></div>
      <div class="kh-info">
        <div class="hud-name"></div>
        <div class="bar hp"><i></i><span></span></div>
        <div class="bar xp"><i></i><span></span></div>
      </div>
    </div>
    <div class="hud-right">
      <div class="hud-gold panel"></div>
      <button class="hud-btn" data-act="decks" title="Study decks">📚</button>
      <button class="hud-btn" data-act="menu" title="Menu">☰</button>
    </div>
    <div class="hud-zone"></div>
    <button class="minimap panel" title="Open map" aria-label="Open map"><canvas width="128" height="96"></canvas><span>Map</span></button>`;
  hud.hidden = false;
  mountDpad(app);
  hud.querySelector('[data-act=menu]').onclick = () => { audio.sfxPlay('select'); app.openMenu(); };
  hud.querySelector('.minimap').onclick = () => { audio.sfxPlay('select'); app.openMap(); };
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
  hud.querySelector('.hud-name').innerHTML = `${esc(s.name)} <b>Lv ${Number(s.level) | 0}</b>${s.statPoints ? ` <em class="pts">+${Number(s.statPoints) | 0} pts</em>` : ''}`;
  hud.querySelector('.hp i').style.width = `${(100 * s.hp) / st.maxHp}%`;
  hud.querySelector('.hp span').textContent = `HP ${s.hp}/${st.maxHp}`;
  hud.querySelector('.xp i').style.width = `${(100 * s.xp) / need}%`;
  const atCap = areaCaps(s) && s.level >= areaCaps(s).level;
  hud.querySelector('.xp span').textContent = atCap ? `MAX for area · beat ${areaCaps(s).boss}` : `XP ${s.xp}/${need}`;
  if (atCap) hud.querySelector('.xp i').style.width = '100%';
  hud.querySelector('.hud-gold').textContent = `🪙 ${s.gold}  🧪 ${s.potions}`;
  const menuBtn = hud.querySelector('[data-act=menu]');
  if (menuBtn) { menuBtn.querySelector('.badge')?.remove(); const n = notices(s).total; if (n) menuBtn.insertAdjacentHTML('beforeend', badge(n)); }
  // Kingdom Hearts-style: the ring around your face drains with HP, and your face shows how you're holding up
  const pct = Math.max(0, Math.min(100, (100 * s.hp) / st.maxHp));
  const left = hud.querySelector('.hud-left');
  left.style.setProperty('--hp', pct);
  left.classList.toggle('warn', pct < 40);
  left.classList.toggle('danger', pct < 15);
  const face = hud.querySelector('.hud-face');
  const mood = moodFor(s.hp, st.maxHp);
  const lookKey = JSON.stringify(s.look) + mood;
  if (face && face.dataset.look !== lookKey) {
    face.dataset.look = lookKey;
    const fctx = face.getContext('2d');
    fctx.imageSmoothingEnabled = false;
    fctx.clearRect(0, 0, 32, 32);
    fctx.drawImage(drawPortrait(s.look, mood), 0, 0);
  }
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

// ------------------------------------------------------------- notification dots

/** What's waiting for you: unspent stat points, newly learned abilities, new things to wear. */
export function notices(s) {
  if (!s) return { stats: 0, abilities: 0, wardrobe: 0, total: 0 };
  const stats = Number(s.statPoints) || 0;
  const abilities = Math.max(0, known(s.level).length - (s.seenAbilities ?? known(s.level).length));
  const wardrobe = Number(s.newItems) || 0;
  return { stats, abilities, wardrobe, total: stats + abilities + wardrobe };
}
/** A little red count bubble (nothing when n is 0). */
export const badge = (n) => (n > 0 ? `<span class="badge">${n > 9 ? '9+' : n | 0}</span>` : '');

export function showMenu(app, onClose) {
  const node = mountScreen(h(`<div class="menu-screen dim">
    <div class="panel menu-panel">
      <h2>Menu</h2>
      <button data-act="close" class="menu-resume">▶ Resume</button>
      <div class="menu-sep"></div>
      <button data-act="library">Study decks</button>
      <button data-act="profile">Profile${badge(notices(app.save).total)}</button>
      <button data-act="settings">Settings</button>
      <button data-act="quit" class="ghost">Save & quit to title</button>
    </div>
  </div>`));
  node.addEventListener('click', (e) => {
    const act = e.target.closest('button')?.dataset.act;
    if (!act) return;
    if (act === 'close') { node.remove(); onClose(); }
    if (act === 'library') showLibrary(app, () => showMenu(app, onClose));
    if (act === 'profile') showProfile(app, () => showMenu(app, onClose));
    if (act === 'settings') showSettings(app, () => showMenu(app, onClose));
    if (act === 'quit') { node.remove(); app.quitToTitle(); }
  });
}

// -------------------------------------------------------------- character

/**
 * Profile: one place for your hero, with tabs for Stats, Abilities and Wardrobe.
 * Each tab is the existing screen with a shared tab bar on top.
 */
export function showProfile(app, back, tab = 'stats') {
  const go = (t) => showProfile(app, back, t);
  if (tab === 'abilities') { app.save.seenAbilities = known(app.save.level).length; app.persist(); }
  if (tab === 'wardrobe' && app.save.newItems) { app.save.newItems = 0; app.persist(); }
  if (tab === 'stats') showCharacter(app, back, () => go('stats'));
  else if (tab === 'abilities') showAbilities(app, back);
  else showAvatarCreator(app, { existing: app.save, onDone: (look) => { if (look) { app.persist(); app.refreshPlayerLook(); toast('Look saved.'); go('wardrobe'); } else back(); } });
  const screen = [...$ui().querySelectorAll('.screen')].pop();
  const panel = screen?.querySelector('.panel');
  if (!panel) return;
  const head = panel.querySelector('h2');
  const bar = h(`<div class="profile-head"><h2>${esc(app.save.name)}</h2><div class="tabs profile-tabs">
    ${[['stats', 'Stats'], ['abilities', 'Abilities'], ['wardrobe', 'Wardrobe']].map(([id, l]) => `<button class="${id === tab ? 'on' : ''}" data-ptab="${id}">${l}${id === tab ? '' : badge(notices(app.save)[id])}</button>`).join('')}
  </div></div>`);
  if (head) head.replaceWith(bar); else panel.prepend(bar);
  bar.addEventListener('click', (e) => { const t = e.target.closest('[data-ptab]')?.dataset.ptab; if (t && t !== tab) go(t); });
  panel.classList.add('profile-panel');
}

export function showCharacter(app, back, rerender = null) {
  const s = app.save;
  const render = () => {
    const st = derivedStats(s);
    const acc = s.totals.answered ? Math.round((100 * s.totals.correct) / s.totals.answered) : 0;
    const weak = weakSpots(s);
    const node = mountScreen(h(`<div class="menu-screen dim">
      <div class="panel wide">
        <h2>${esc(s.name)} — Level ${s.level}</h2>
        <div class="stats-grid">
          <div>Max HP <b>${st.maxHp}</b></div><div>Attack <b>${st.atk}</b></div>
          <div>Defense <b>${st.def}</b></div><div>Wisdom <b>${st.wis}</b></div>
        </div>
        ${(() => { const c = areaCaps(s); if (!c) return '<p class="hint">All guardians defeated: no stat limits.</p>';
          const m = (k, lbl) => `${lbl} ${c[k]}${st.capped[k] ? ' <b class="cap">MAX</b>' : ''}`;
          return `<p class="hint area-caps"><b>${esc(c.area)} limits:</b> Lv ${c.level}${s.level >= c.level ? ' <b class="cap">MAX</b>' : ''} · ${m('atk', 'ATK')} · ${m('def', 'DEF')} · ${m('maxHp', 'HP')}<br>Defeat <b>${esc(c.boss)}</b> to raise them.</p>`; })()}
        ${(() => { const id = equipped(s), t = TRINKETS[id]; return t && s.trinkets.includes(id) ? `<p class="hint">Wearing <b>${esc(t.name)}</b>: ${esc(t.buff)}${s.look.showTrinket === false ? ' <small>(hidden)</small>' : ''}</p>` : ''; })()}
        <h3>Materials</h3>
        <div class="chips">${Object.entries(MATERIALS).filter(([m]) => (s.materials?.[m] || 0) > 0).map(([m, d]) => `<span class="chip">${d.icon} ${esc(d.name)} ×${s.materials[m]}</span>`).join('') || '<span class="hint">None yet. Monsters drop materials when you beat them.</span>'}</div>
        <p class="hint">${esc(WEAPONS[s.gear?.weapon || 0].name)} · ${esc(ARMORS[s.gear?.armor || 0].name)} — forge upgrades at the Shop.</p>
        ${s.statPoints ? `<p class="hint">You have <b>${s.statPoints}</b> stat point${s.statPoints > 1 ? 's' : ''} to spend:</p>
        <div class="alloc">
          <button data-a="vit">+ Vitality<br><small>+4 max HP</small></button>
          <button data-a="str">+ Strength<br><small>+1 attack</small></button>
          <button data-a="def">+ Guard<br><small>+¾ defense</small></button>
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
        const y = node.querySelector('.panel')?.scrollTop || 0;
        (rerender || render)(); // inside Profile, redraw with its tabs
        const p2 = [...$ui().querySelectorAll('.screen .panel')].pop(); if (p2) p2.scrollTop = y;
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
      <div class="opt-row"><span>Victory sound</span><div class="opt-vals">
        <span class="victory-name hint">Built-in fanfare</span>
        <button class="opt word" data-act="vpick">Choose file…</button><button class="opt word" data-act="vtest">▶ Play</button><button class="opt word" data-act="vclear" hidden>Use built-in</button>
        <input type="file" accept="audio/*" data-act="vfile" hidden>
      </div></div>
      <p class="hint">Any audio file from your device (up to 3 MB, first 15 seconds). It stays on this device only.</p>
      <div class="opt-row"><span>Camera shake</span><div class="opt-vals">${['off', 'low', 'full'].map((v) => `<button class="opt word ${(st.shake || 'full') === v ? 'on' : ''}" data-shake="${v}">${v}</button>`).join('')}</div></div>
      <h3>AI question maker</h3>
      <p class="hint ai-status">Checking…</p>
      <div class="key-section">
      <p class="hint">Optional: your own AI key, if you want more than the free daily allowance. Keys are stored on this device only and sent only to that company.</p>
      <div class="opt-row"><span>Use</span><div class="opt-vals">
        <button class="opt word ${st.provider !== 'claude' ? 'on' : ''}" data-prov="gemini">Google Gemini · free key</button>
        <button class="opt word ${st.provider === 'claude' ? 'on' : ''}" data-prov="claude">Claude · paid key</button>
      </div></div>
      <div class="prov" data-for="gemini" ${st.provider === 'claude' ? 'hidden' : ''}>
        <label class="field">Gemini key <input type="password" placeholder="Paste your Gemini key" value="${esc(st.geminiKey || '')}" data-k="geminiKey" autocomplete="off"></label>
        <p class="hint">Free from Google, with a daily limit. If you hit it, the game waits or tells you to try tomorrow.</p>
        <div class="row"><button class="ghost" data-act="ghelp">How do I get a free key?</button><button class="ghost" data-act="gtest">Test key</button></div>
      </div>
      <div class="prov" data-for="claude" ${st.provider === 'claude' ? '' : 'hidden'}>
      <label class="field">API key <input type="password" placeholder="sk-ant-..." value="${esc(st.apiKey)}" data-k="apiKey" autocomplete="off"></label>
      <label class="field">Model <select data-k="model">
        ${[['claude-sonnet-5-5', 'Claude Sonnet 5.5 (best questions)'], ['claude-haiku-5-5', 'Claude Haiku 5.5 (cheapest, fastest)'], ['claude-opus-5-5', 'Claude Opus 5.5 (most thorough)']]
          .map(([v, l]) => `<option value="${v}" ${st.model === v ? 'selected' : ''}>${l}</option>`).join('')}
      </select></label>
      <div class="row"><button class="ghost" data-act="help">How do I get a key?</button><button class="ghost" data-act="test">Test key</button></div>
      </div>
      </div>
      <div class="row settings-foot"><button class="ghost" data-act="gamehelp">Help</button><button data-act="back">Done</button></div>
    </div>
  </div>`));
  node.querySelectorAll('[data-k]').forEach((inp) =>
    inp.addEventListener('input', () => {
      const k = inp.dataset.k;
      st[k] = inp.type === 'checkbox' ? inp.checked : inp.type === 'range' ? Number(inp.value) : inp.value.trim();
      saveSettings(st);
      audio.setVolumes(st.musicVol, st.sfxVol);
      if (k === 'apiKey' || k === 'geminiKey') { aiMode(st); paintStatus(); }
    })
  );
  node.querySelectorAll('[data-prov]').forEach((b) => b.addEventListener('click', () => {
    st.provider = b.dataset.prov; saveSettings(st); aiMode(st); paintStatus();
    node.querySelectorAll('[data-prov]').forEach((x) => x.classList.toggle('on', x === b));
    node.querySelectorAll('.prov').forEach((p) => (p.hidden = p.dataset.for !== st.provider));
  }));
  const paintStatus = () => getBuiltinClaude().then((b) => {
    const useGem = st.provider !== 'claude' ? st.geminiKey : !st.apiKey && st.geminiKey;
    const shared = cloud.user ? `<b>Free AI included</b> because you’re signed in${cloud.aiLeft != null ? ` (${cloud.aiLeft} of ${cloud.aiLimit} requests left today)` : ''}. A key below is optional, for heavy use.`
      : cloudAvailable() ? '<b>Sign in on the save screen</b> to get free AI questions, no key needed. Or add your own key below.' : 'Not set up. Add a free Gemini key below to turn slides, PDFs and notes into questions.';
    node.querySelector('.ai-status').innerHTML = b
      ? '<b>Built in.</b> You\u2019re playing inside the Claude app, so Claude writes your questions. No key needed.'
      : useGem ? 'Using your own Gemini key.' : st.apiKey ? 'Using your Claude API key.' : shared;
    node.querySelector('.key-section').hidden = !!b;
  });
  paintStatus();
  node.querySelector('[data-act=ghelp]').addEventListener('click', () => showGeminiHelp());
  node.querySelector('[data-act=gtest]').addEventListener('click', async (e) => {
    if (!st.geminiKey) return toast('Paste your key first.');
    e.target.disabled = true; e.target.textContent = 'Testing…';
    try { const m = await testGeminiKey(st.geminiKey); toast(`Key works! Using ${m}.`, 4000); }
    catch (err) { toast('' + err.message, 6000); }
    e.target.disabled = false; e.target.textContent = 'Test key';
  });
  node.querySelector('[data-act=help]').addEventListener('click', () => showApiHelp());
  node.querySelector('[data-act=test]').addEventListener('click', async (e) => {
    if (!st.apiKey) return toast('Paste your key first.');
    e.target.disabled = true;
    e.target.textContent = 'Testing…';
    try { await testApiKey(st.apiKey, st.model); toast('Key works!'); }
    catch (err) { toast('' + err.message, 5000); }
    e.target.disabled = false;
    e.target.textContent = 'Test key';
  });
  node.querySelectorAll('[data-shake]').forEach((b) => b.addEventListener('click', () => {
    st.shake = b.dataset.shake; saveSettings(st);
    node.querySelectorAll('[data-shake]').forEach((x) => x.classList.toggle('on', x === b));
  }));
  node.querySelector('[data-act=gamehelp]').addEventListener('click', () => showHowToPlay(() => showSettings(app, back)));
  // victory sound
  const vName = node.querySelector('.victory-name'), vClear = node.querySelector('[data-act=vclear]'), vFile = node.querySelector('[data-act=vfile]');
  const paintVictory = (clip) => { vName.textContent = clip ? clip.name : 'Built-in fanfare'; vClear.hidden = !clip; };
  getClip('victory').then(paintVictory);
  node.querySelector('[data-act=vpick]').addEventListener('click', () => vFile.click());
  vFile.addEventListener('change', async () => {
    const f = vFile.files?.[0];
    vFile.value = '';
    if (!f) return;
    if (f.size > 3 * 1024 * 1024) return toast('That file is over 3 MB. Trim it to the part you want and try again.', 4000);
    const clip = { name: String(f.name).slice(0, 80), type: f.type, data: await f.arrayBuffer() };
    audio.unlock();
    try { await audio.setCustomVictory(clip.data); } catch { return toast('Couldn\u2019t play that file. Try an .mp3, .m4a, .ogg or .wav.', 4000); }
    const kept = await setClip('victory', clip);
    paintVictory(clip);
    audio.sfxPlay('fanfare');
    toast(kept ? 'Victory sound set!' : 'Victory sound set for this session (this browser won\u2019t let the game store it).', 3500);
  });
  node.querySelector('[data-act=vtest]').addEventListener('click', () => { audio.unlock(); audio.sfxPlay('fanfare'); });
  vClear.addEventListener('click', async () => { await clearClip('victory'); await audio.setCustomVictory(null); paintVictory(null); toast('Back to the built-in fanfare.'); });
  node.querySelector('[data-act=back]').addEventListener('click', back);
}

export function showGeminiHelp() {
  dialog(
    '1. Go to aistudio.google.com/apikey and sign in with a Google account (you need to be 18 or older).\n' +
      '2. Accept the terms if asked, then click Create API key.\n' +
      '3. Copy the key and paste it into Settings here.\n' +
      '4. Press Test key. No card needed.\n\n' +
      'The free tier has a daily limit; a big PDF uses a few calls. If you hit it, the game waits or tells you to try tomorrow. Google may use free-tier prompts to improve its models, so don\u2019t upload anything private.',
    ['Got it'],
    { speaker: 'Getting a free Gemini key' }
  );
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

/** Repairs guessed decks with Claude: real terms, one-sentence definitions, junk removed. */
async function fixDecks(app, decks, btn, done) {
  btn.disabled = true;
  const label = btn.textContent;
  let removed = 0, kept = 0;
  try {
    for (let i = 0; i < decks.length; i++) {
      const d = decks[i];
      const before = d.items.length;
      d.items = await aiRewriteDefs({
        items: d.items, settings: app.settings,
        onProgress: (p, n) => (btn.textContent = `Fixing${decks.length > 1 ? ` deck ${i + 1}/${decks.length}` : ''}${n > 1 ? ` · ${p + 1}/${n}` : ''}…`),
        onWait: (sec) => (btn.textContent = `Free AI limit, waiting ${sec}s…`),
      });
      d.polished = true;
      d.guessed = false;
      d.items.forEach((it) => delete it.guessed);
      d.source = `${d.source || ''} (fixed by AI)`.trim();
      removed += before - d.items.length;
      kept += d.items.length;
      app.persist();
    }
    toast(`Fixed! ${kept} cards ready${removed ? `, ${removed} junk card${removed > 1 ? 's' : ''} removed` : ''}.`, 4000);
    done();
  } catch (err) {
    toast('AI error: ' + err.message, 5000);
    btn.disabled = false;
    btn.textContent = label;
  }
}

const stageLine = (pr) => `New ${pr.new} · Learning ${pr.learning} · Reviewing ${pr.recall} · <b>Mastered ${pr.mastered}</b>/${pr.total}`;

/** Per-chapter progress, with switches to leave chapters out of battles. */
export function showChapters(app, deck, back) {
  const s = app.save;
  const off = new Set(s.topicsOff?.[deck.id] || []);
  const topics = deckTopics(deck);
  const node = mountScreen(h(`<div class="menu-screen dim">
    <div class="panel wide">
      <h2>${esc(deck.name)}: chapters</h2>
      <p class="hint">Uncheck a chapter to leave it out of battles for now. Your progress on it is kept.</p>
      <div class="chapters">${topics.map((t) => {
        const pr = deckProgress(s, deck, usableItem, t);
        return `<label class="chapter-row panel"><input type="checkbox" data-topic="${esc(t)}" ${off.has(t) ? '' : 'checked'}>
          <div><b>${esc(t)}</b><div class="bar mastery"><i style="width:${pr.pct}%"></i><span>${pr.pct}%</span></div>
          <small class="deck-progress">${stageLine(pr)}</small></div></label>`;
      }).join('')}</div>
      <div class="row"><button class="ghost" data-act="all">Check all</button><button data-act="back">Done</button></div>
    </div>
  </div>`));
  const save = () => {
    const list = [...node.querySelectorAll('[data-topic]')].filter((i) => !i.checked).map((i) => i.dataset.topic);
    if (list.length === topics.length) { list.length = 0; node.querySelectorAll('[data-topic]').forEach((i) => (i.checked = true)); toast('At least one chapter has to stay on.'); }
    s.topicsOff = { ...(s.topicsOff || {}), [deck.id]: list };
    if (!list.length) delete s.topicsOff[deck.id];
    app.persist();
  };
  node.querySelectorAll('[data-topic]').forEach((i) => i.addEventListener('change', save));
  node.querySelector('[data-act=all]').addEventListener('click', () => { node.querySelectorAll('[data-topic]').forEach((i) => (i.checked = true)); save(); });
  node.querySelector('[data-act=back]').addEventListener('click', back);
}

export function showLibrary(app, back) {
  const s = app.save;
  const active = new Set(s.activeDeckIds);
  const node = mountScreen(h(`<div class="menu-screen dim">
    <div class="panel wide">
      <h2>📚 Study decks</h2>
      <p class="hint">Enemies quiz you from all the <b>checked</b> decks together. Each card earns ★ for right answers, but only after a short wait between them, and a miss takes ★ away. Four ★ = mastered.</p>
      <div class="opt-row pace-row"><span>Study pace</span><div class="opt-vals">
        <button class="opt word ${s.pace !== 'long' ? 'on' : ''}" data-pace="cram">Exam cram</button><button class="opt word ${s.pace === 'long' ? 'on' : ''}" data-pace="long">Long-term</button></div></div>
      <p class="hint pace-hint">${s.pace === 'long' ? 'Waits of 10 min, 1 hour, then 1 day, and a miss resets the card: slower, but you remember it for weeks.' : 'Waits of 2 min, 10 min, then 30 min, and a miss only costs two ★: you can master cards in one sitting.'}</p>
      <p class="pool-size"></p>
      <div class="fix-banner" hidden><b>Some decks were made without AI.</b> Their cards were guessed from slide bullets, so they sit out of battles until fixed.
        <div class="row" style="justify-content:flex-start"><button data-act="fixall">Fix all with AI</button></div></div>
      <div class="decks">${s.decks.length ? '' : '<p class="hint">No decks yet.</p>'}</div>
      <div class="row"><button class="ghost merge-btn" data-act="merge" hidden>Merge checked decks into one</button><button data-act="add">＋ Add study material</button><button class="ghost" data-act="back">Back</button></div>
    </div>
  </div>`));
  node.querySelectorAll('[data-pace]').forEach((b) => b.addEventListener('click', () => { setPace(s, b.dataset.pace); app.persist(); showLibrary(app, back); }));
  const list = node.querySelector('.decks');
  for (const d of s.decks) {
    const pr = deckProgress(s, d, usableItem), m = pr.pct;
    const guessed = isGuessedDeck(d);
    const row = h(`<div class="deck-row ${guessed ? 'guessed' : ''}">
      <label class="deck-check"><input type="checkbox" ${active.has(d.id) ? 'checked' : ''}></label>
      <div class="deck-info"><b>${esc(d.name)}</b><br><small>${d.items.length} cards · ${esc(d.source || '')}</small>
        ${guessed ? `<div class="guess-note">Made without AI <button class="small fix-one">Fix with AI</button></div>` : ''}
        <div class="bar mastery"><i style="width:${m}%"></i><span>Mastery ${m}%</span></div>
        <small class="deck-progress">${stageLine(pr)}</small></div>
      <div class="deck-btns">${deckTopics(d).length > 1 ? '<button class="ghost small" data-act="chapters">Chapters</button>' : ''}<button class="ghost small" data-act="view">View</button><button class="ghost small danger" data-act="del">✕</button></div>
    </div>`);
    row.querySelector('input').addEventListener('change', (e) => {
      if (e.target.checked) active.add(d.id); else active.delete(d.id);
      s.activeDeckIds = [...active];
      app.persist();
    });
    row.querySelector('[data-act=view]').addEventListener('click', () => showDeck(app, d, () => showLibrary(app, back)));
    row.querySelector('[data-act=chapters]')?.addEventListener('click', () => showChapters(app, d, () => showLibrary(app, back)));
    row.querySelector('.fix-one')?.addEventListener('click', (e) => fixDecks(app, [d], e.target, () => showLibrary(app, back)));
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
  const mergeBtn = node.querySelector('[data-act=merge]');
  const syncMerge = () => (mergeBtn.hidden = s.activeDeckIds.filter((id) => s.decks.some((d) => d.id === id)).length < 2);
  syncMerge();
  node.querySelectorAll('.deck-check input').forEach((i) => i.addEventListener('change', syncMerge));
  mergeBtn.addEventListener('click', async () => {
    const chosen = s.decks.filter((d) => s.activeDeckIds.includes(d.id));
    const cards = chosen.reduce((n, d) => n + d.items.length, 0);
    const c = await dialog(`Merge ${chosen.length} decks (${cards} cards) into one deck called "My Library"? Your progress on every card is kept.`, ['Cancel', 'Merge']);
    if (c !== 1) return;
    const items = mergeItems(chosen.map((d) => d.items.map((it) => (isGuessedDeck(d) && !d.polished ? { ...it, guessed: true } : it))));
    const merged = { id: uid('d_'), name: 'My Library', source: chosen.map((d) => d.name).join(', '), createdAt: Date.now(), items, polished: chosen.every((d) => !isGuessedDeck(d)) || undefined };
    s.decks = [...s.decks.filter((d) => !chosen.includes(d)), merged];
    s.activeDeckIds = [...s.activeDeckIds.filter((id) => !chosen.some((d) => d.id === id)), merged.id];
    s.mainDeckId = merged.id;
    app.persist();
    toast(`Merged into "My Library": ${items.length} cards.`, 3000);
    showLibrary(app, back);
  });
  const guessedDecks = s.decks.filter(isGuessedDeck);
  const showPool = () => {
    const n = playablePoolSize(s);
    const el = node.querySelector('.pool-size');
    el.innerHTML = `<b>${n}</b> card${n === 1 ? '' : 's'} in play right now.` + (n < 25 ? ` <span class="dim">A small pool means more repeats. ${guessedDecks.length ? 'Fixing your decks with AI' : 'Adding more material'} will mix things up.</span>` : '');
  };
  showPool();
  node.querySelectorAll('.deck-check input').forEach((i) => i.addEventListener('change', showPool));
  aiMode(app.settings).then(showPool);
  aiMode(app.settings).then((m) => {
    node.querySelector('.fix-banner').hidden = !m || !guessedDecks.length;
    node.querySelectorAll('.fix-one').forEach((b) => (b.hidden = !m));
  });
  node.querySelector('[data-act=fixall]').addEventListener('click', (e) => fixDecks(app, guessedDecks, e.target, () => showLibrary(app, back)));
  node.querySelector('[data-act=back]').addEventListener('click', back);
}

function itemHtml(it) {
  if (it.kind === 'pair') return `<b>${esc(it.term)}</b> — ${esc(asSentence(it.def, 400))}`;
  return `<b>Q:</b> ${esc(it.q)}<br><small>✔ ${esc(it.choices[it.answer])}</small>`;
}

function showDeck(app, deck, back) {
  const node = mountScreen(h(`<div class="menu-screen dim">
    <div class="panel wide">
      <h2><input class="deck-name" value="${esc(deck.name)}" maxlength="40"></h2>
      <p class="hint">${deck.items.length} cards. Tap ✕ to remove a card that came out wrong.</p>
      <div class="row ai-on" hidden style="justify-content:flex-start"><button class="ghost" data-act="rewrite">Fix with AI</button></div>
      <ul class="items">${deck.items.map((it, i) => `<li data-i="${i}"><span>${itemHtml(it)}</span><button class="ghost small danger">✕</button></li>`).join('')}</ul>
      <div class="row"><button data-act="back">Back</button></div>
    </div>
  </div>`));
  node.querySelector('.deck-name').addEventListener('change', (e) => { deck.name = e.target.value.trim() || deck.name; app.persist(); });
  aiMode(app.settings).then((m) => node.querySelectorAll('.ai-on').forEach((el) => (el.hidden = !m)));
  node.querySelector('[data-act=rewrite]').addEventListener('click', async (e) => {
    const btn = e.target;
    btn.disabled = true;
    btn.textContent = 'Rewriting…';
    try {
      const before = deck.items.length;
      deck.items = await aiRewriteDefs({ items: deck.items, settings: app.settings, onProgress: (i, n) => (btn.textContent = n > 1 ? `Fixing… ${i + 1}/${n}` : 'Fixing…') });
      deck.polished = true;
      deck.guessed = false;
      app.persist();
      const dropped = before - deck.items.length;
      toast(`Deck fixed${dropped ? `, ${dropped} junk card${dropped > 1 ? 's' : ''} removed` : ''}!`, 3500);
      showDeck(app, deck, back);
    } catch (err) {
      toast('AI error: ' + err.message, 5000);
      btn.disabled = false;
      btn.textContent = 'Fix with AI';
    }
  });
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

export function showAddMaterial(app, back, initialFiles = null) {
  const st = app.settings;
  let pending = []; // [{ name, source, items }]
  let files = []; // [{ file, base, res?, error? }]
  const node = mountScreen(h(`<div class="menu-screen dim">
    <div class="panel wide">
      <h2>＋ Add study material</h2>
      <div class="tabs"><button data-tab="file" class="on">Files (PowerPoint, PDF…)</button><button data-tab="paste">Quizlet / paste</button><button data-tab="notes" class="ai-on" hidden>Notes → Claude</button><button data-tab="packs">Ready-made</button></div>

      <div class="tab" data-tab="packs" hidden>
        <p class="hint">Decks that are already written for you: flashcards plus scenario questions that make you apply what you learned. No AI or files needed.</p>
        <div class="pack-list">${PACKS.map((pk) => `<div class="pack panel"><div><b>${esc(pk.name)}</b><small>${esc(pk.desc)}</small></div><button data-pack="${pk.id}">Add</button></div>`).join('')}</div>
      </div>

      <div class="tab" data-tab="file">
        <p class="hint ai-on" hidden>Pick one or more <b>.pptx</b>, <b>.pdf</b>, .txt or .csv files, or a ready-made StudyQuest deck (<b>.json</b>). The AI reads the text, speaker notes and pictures (diagrams, charts, screenshots) and writes short exam-style questions.</p>
        <p class="hint ai-off">Pick one or more <b>.pptx</b>, <b>.pdf</b>, .txt or .csv files, or a ready-made StudyQuest deck (<b>.json</b>). Terms are pulled from lines like “Term: definition”.</p>
        <label class="filebtn">Choose files<input type="file" multiple></label>
        <ul class="file-list"></ul>
        <label class="field check merge-opt" hidden><input type="checkbox" checked class="merge"> Merge into one deck (e.g. everything for one exam)</label>
        <div class="row file-actions" hidden>
          <button class="ai-off" data-act="offline">Extract terms</button>
          <button class="ai-on" data-act="ai" hidden>Make questions with AI</button>
        </div>
        <p class="hint ai-off small-note">${cloudAvailable() ? 'For real exam questions, <b>sign in on the save screen</b>: AI questions are free for signed-in players.' : 'For real exam questions, play inside the Claude app (Claude writes them for you), or add a free Gemini key in Settings.'}</p>
      </div>

      <div class="tab" data-tab="paste" hidden>
        <p class="hint"><b>From Quizlet:</b> open your set on quizlet.com → <b>⋯</b> menu → <b>Export</b> → <b>Copy text</b>, then paste below.
        Quizlet doesn’t let other sites read sets from a link, so export is the way in.<br>
        Also works: one card per line as <code>term - definition</code>, <code>term: definition</code> or CSV.</p>
        <textarea rows="7" placeholder="Phishing&#9;A deceptive message that tricks people…&#10;Firewall&#9;Filters network traffic by rules"></textarea>
        <div class="row"><button class="ghost ai-on" data-act="aipaste" hidden>Turn into short questions</button><button data-act="parse">Use as flashcards</button></div>
        <p class="hint ai-on" hidden>Long Quizlet definitions make clunky answer buttons. has the AI rewrite the set as short multiple-choice questions.</p>
      </div>

      <div class="tab" data-tab="notes" hidden>
        <p class="hint">Paste lecture notes, a study guide or a textbook section. The AI turns it into terms and multiple-choice questions.</p>
        <textarea rows="7" class="notes" placeholder="Paste notes here…"></textarea>
        <div class="row"><button data-act="ainotes">Make questions with AI</button></div>
      </div>

      <div class="preview" hidden></div>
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

  const showPreview = (decks) => {
    decks = decks.filter((d) => d.items.length);
    const prev = $('.preview');
    if (!decks.length) {
      prev.hidden = true;
      toast("Couldn't find any cards in that. Check the format, or try AI.", 4000);
      return;
    }
    pending = decks;
    prev.hidden = false;
    const total = decks.reduce((a, d) => a + d.items.length, 0);
    prev.innerHTML = `<h3>Preview — ${decks.length > 1 ? `${decks.length} decks, ` : ''}${total} cards</h3>` +
      decks.map((d, i) => {
        const pairs = d.items.filter((x) => x.kind === 'pair').length;
        const mcqs = d.items.length - pairs;
        return `<div class="pv-deck">
          <label class="field">Deck name <input class="deck-name-in" data-i="${i}" maxlength="40" value="${esc(d.name)}"></label>
          <div class="hint">${pairs} terms${mcqs ? `, ${mcqs} questions` : ''}</div>
          <ul class="items">${d.items.slice(0, 5).map((it) => `<li><span>${itemHtml(it)}</span></li>`).join('')}${d.items.length > 5 ? `<li class="hint">…and ${d.items.length - 5} more</li>` : ''}</ul>
        </div>`;
      }).join('') +
      `<label class="field">Save to <select class="save-to">
          ${app.save.decks.map((d) => `<option value="${esc(d.id)}" ${d.id === defaultTarget() ? 'selected' : ''}>Add to “${esc(d.name)}” (${d.items.length} cards)</option>`).join('')}
          <option value="new" ${defaultTarget() === 'new' ? 'selected' : ''}>${decks.length > 1 ? 'New decks (one per file)' : 'A new deck'}</option>
        </select></label>
        <div class="row"><button data-act="save">Save</button></div>`;
    const syncNames = () => prev.querySelectorAll('.deck-name-in').forEach((i) => (i.closest('.field').hidden = prev.querySelector('.save-to').value !== 'new'));
    prev.querySelector('.save-to').addEventListener('change', syncNames);
    syncNames();
    prev.querySelectorAll('.deck-name-in').forEach((inp) => inp.addEventListener('input', () => (pending[Number(inp.dataset.i)].name = inp.value)));
    prev.querySelector('[data-act=save]').addEventListener('click', save);
    prev.scrollIntoView({ behavior: 'smooth' });
  };

  /** New material goes into your main library deck by default, so everything stays in one place. */
  const defaultTarget = () => {
    const s = app.save;
    if (s.mainDeckId && s.decks.some((d) => d.id === s.mainDeckId)) return s.mainDeckId;
    const mine = s.decks.filter((d) => d.id !== 'sample' && !/^Cybersecurity Starter$/.test(d.name));
    return mine.length ? mine[mine.length - 1].id : 'new';
  };

  const save = () => {
    const s = app.save;
    const target = node.querySelector('.save-to')?.value || 'new';
    const total = pending.reduce((a, d) => a + d.items.length, 0);
    if (target !== 'new') {
      const deck = s.decks.find((d) => d.id === target);
      const before = deck.items.length;
      const incoming = pending.flatMap((p) => p.items.map((it) => (p.guessed ? { ...it, guessed: true } : it)));
      deck.items = mergeItems([deck.items, incoming]);
      deck.source = [...new Set([...(deck.source || '').split(', ').filter(Boolean), ...pending.map((p) => p.source)])].slice(-6).join(', ');
      if (!s.activeDeckIds.includes(deck.id)) s.activeDeckIds.push(deck.id);
      s.mainDeckId = deck.id;
      app.persist();
      toast(`Added ${deck.items.length - before} cards to "${deck.name}" (${deck.items.length} total) — enemies will quiz you on them!`, 3500);
      return back();
    }
    for (const p of pending) {
      const deck = { id: uid('d_'), name: p.name.trim() || 'New deck', source: p.source, createdAt: Date.now(), items: p.items, ...(p.guessed ? { guessed: true } : {}), ...(p.packVersion ? { packVersion: p.packVersion, slimmed: true } : {}) };
      s.decks.push(deck);
      s.activeDeckIds.push(deck.id);
      if (pending.length === 1) s.mainDeckId = deck.id;
    }
    app.persist();
    toast(pending.length > 1 ? `Saved ${pending.length} decks (${total} cards) — enemies will quiz you on them!` : `Saved "${pending[0].name}" (${total} cards) — enemies will now quiz you on it!`, 3500);
    back();
  };

  // Show only the options that can work here.
  let mode = null;
  aiMode(st).then((m) => {
    mode = m;
    node.querySelectorAll('.ai-on').forEach((el) => (el.hidden = !m));
    node.querySelectorAll('.ai-off').forEach((el) => (el.hidden = !!m));
  });

  const aiErr = (err) => {
    const msg = /Failed to fetch|NetworkError|Load failed/i.test(err.message)
      ? "Couldn't reach the AI. Check your connection and try again."
      : err.message;
    toast('AI error: ' + msg, 6000);
  };

  /** Runs the AI with a busy button. */
  const withBusy = async (btn, fn) => {
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Reading…';
    try { await fn((t) => (btn.textContent = t)); }
    catch (err) { aiErr(err); }
    btn.disabled = false;
    btn.textContent = label;
  };

  // ---------------- files
  const renderFiles = () => {
    const ok = files.filter((f) => f.res);
    $('.file-list').innerHTML = files.map((f) => `<li><span>${f.res ? '✔' : f.error ? '' : ''} <b>${esc(f.file.name)}</b></span>
      <small class="${f.error ? 'err' : ''}">${f.error ? esc(f.error) : f.res ? `${f.res.count} ${f.res.unit}${f.res.count === 1 ? '' : 's'}${f.res.pics ? ` · ${f.res.pics} picture${f.res.pics === 1 ? '' : 's'}` : ''}${f.res.scanned ? ' · scanned' : ''}` : 'reading…'}</small></li>`).join('');
    $('.merge-opt').hidden = ok.length < 2;
    $('.file-actions').hidden = !ok.length || files.some((f) => !f.res && !f.error);
    // ready-made deck files need no AI: show one plain "Add deck" button instead
    const allDecks = ok.length && ok.every((f) => f.res.kind === 'deck');
    const aiBtn = $('[data-act=ai]'), offBtn = node.querySelector('.file-actions [data-act=offline]');
    if (allDecks) { aiBtn.hidden = true; offBtn.hidden = false; offBtn.textContent = ok.length > 1 ? 'Add decks' : 'Add deck'; }
    else { aiBtn.hidden = !mode; offBtn.hidden = !!mode; offBtn.textContent = 'Extract terms'; }
  };

  const loadFiles = async (picked) => {
    files = picked.map((file) => ({ file, base: file.name.replace(/\.[^.]+$/, '') }));
    $('.preview').hidden = true;
    renderFiles();
    for (const f of files) {
      try { f.res = await readStudyFile(f.file); }
      catch (err) { f.error = err.message; }
      renderFiles();
    }
  };
  $('input[type=file]').addEventListener('change', (e) => {
    const picked = [...(e.target.files || [])];
    e.target.value = '';
    if (picked.length) loadFiles(picked);
  });
  if (initialFiles?.length) loadFiles(initialFiles);

  const groupName = (list) => (list.length === 1 ? list[0].base : `Combined (${list.length} files)`);

  const buildDecks = async (perFile, label) => {
    const ok = files.filter((f) => f.res);
    const results = [];
    for (let i = 0; i < ok.length; i++) results.push(await perFile(ok[i], i, ok.length));
    if ($('.merge').checked && ok.length > 1) {
      return [{ name: groupName(ok), source: `${ok.map((f) => f.file.name).join(', ')}${label}`, items: mergeItems(results), guessed: !label && ok.some((f) => f.res.kind !== 'text') }];
    }
    return ok.map((f, i) => ({ name: f.res.kind === 'deck' && f.res.name && f.res.name !== 'Deck' ? f.res.name : f.base, source: f.file.name + (f.res.kind === 'deck' ? '' : label), items: results[i], guessed: !label && !['text', 'deck'].includes(f.res.kind) }));
  };

  node.querySelectorAll('[data-act=offline]').forEach((btn) => btn.addEventListener('click', async () => {
    // A file that can't be read offline (e.g. a scanned PDF) is skipped, not fatal for the others.
    const skipped = [];
    const decks = await buildDecks(async (f) => {
      try { return fileToItemsOffline(f.res); } catch (err) { skipped.push(`${f.file.name}: ${err.message}`); return []; }
    }, '');
    if (skipped.length) toast(skipped.join(' '), 6000);
    if (decks.some((d) => d.items.length)) showPreview(decks);
  }));

  $('[data-act=ai]').addEventListener('click', (e) =>
    withBusy(e.target, async (say) => {
      const decks = await buildDecks(async (f, i, n) => {
        if (f.res.kind === 'deck') return f.res.items; // already questions, nothing to write
        // Text files that already are term/definition lists don't need the AI.
        if (f.res.kind === 'text') { const direct = parsePairsText(f.res.text); if (direct.length) return direct; }
        say(`Reading ${n > 1 ? `file ${i + 1}/${n}` : 'file'}…`);
        const sections = await fileToSections(f.res, true);
        return aiGenerate({
          sections, settings: st,
          onProgress: (p, parts) => say(`Writing questions… ${n > 1 ? `file ${i + 1}/${n} ` : ''}${parts > 1 ? `part ${Math.min(p + 1, parts)}/${parts}` : ''}`),
          onWait: (sec) => say(`Free AI limit reached, waiting ${sec}s…`),
        });
      }, ' (AI)');
      showPreview(decks);
    })
  );

  // ---------------- paste & notes
  $('[data-act=parse]').addEventListener('click', () =>
    showPreview([{ name: 'Quizlet set', source: 'Pasted / Quizlet', items: parsePairsText($('.tab[data-tab=paste] textarea').value) }])
  );
  $('[data-act=aipaste]').addEventListener('click', (e) => {
    const t = $('.tab[data-tab=paste] textarea').value.trim();
    if (t.length < 20) return toast('Paste your flashcards first.');
    withBusy(e.target, async (say) => {
      const items = await aiGenerate({ sections: [{ text: `These are the student's flashcards (term and definition per line):\n${t}`, images: [] }], settings: st, onProgress: () => say('Writing questions…'), onWait: (sec) => say(`Free AI limit reached, waiting ${sec}s…`) });
      showPreview([{ name: 'Quizlet set', source: 'Quizlet (AI)', items }]);
    });
  });
  $('[data-act=ainotes]').addEventListener('click', (e) => {
    const t = $('.notes').value.trim();
    if (t.length < 40) return toast('Paste a bit more text first.');
    withBusy(e.target, async (say) => {
      const items = await aiGenerate({ sections: [{ text: t, images: [] }], settings: st, onProgress: () => say('Writing questions…'), onWait: (sec) => say(`Free AI limit reached, waiting ${sec}s…`) });
      showPreview([{ name: 'My notes', source: 'Notes (AI)', items }]);
    });
  });

  node.querySelectorAll('[data-pack]').forEach((btn) => btn.addEventListener('click', async () => {
    const pk = PACKS.find((p) => p.id === btn.dataset.pack);
    btn.disabled = true; btn.textContent = 'Loading…';
    try {
      const raw = (await pk.load()).default;
      const deck = cleanDeck(raw);
      deck.items.forEach((it) => (it.id = uid('i')));
      showPreview([{ name: pk.name, source: 'Ready-made deck', items: deck.items, packVersion: raw.version }]);
    } catch (err) { toast('Could not load that deck: ' + err.message); }
    btn.disabled = false; btn.textContent = 'Add';
  }));

  $('[data-act=back]').addEventListener('click', back);
}

// Decks that ship with the game (loaded only when picked).
const PACKS = [
  { id: 'sec-essentials', name: 'Security Essentials', desc: 'All 10 chapters from the lectures: 271 flashcards + 343 scenario questions, no repeats, tagged by chapter', load: () => import('./packs/security-essentials.json') },
];

// --------------------------------------------------------------- buildings

const INTERIOR = {
  clinic: { icon: '', floor: '#cfe9e4', wall: '#7fcbbd', who: 'Nurse Ada', greet: 'Welcome in! Rest here anytime, it’s free.' },
  shop: { icon: '', floor: '#d9b98b', wall: '#a0522d', who: 'Merchant Kip', greet: 'Potions and the forge! Bring me gold and monster materials, and I\u2019ll make you something sharp.' },
  library: { icon: '📚', floor: '#b39ddb', wall: '#5e35b1', who: 'Librarian Oz', greet: 'Every book here is one you brought me. Shall we add more?' },
  hall: { icon: '', floor: '#e0c097', wall: '#8d6e63', who: 'Sage Mira', greet: 'Sharpen your mind before you sharpen your sword.' },
  vault: { icon: '🗝️', floor: '#2a2440', wall: '#4a4266', who: 'Warden Grim', greet: 'Gold down there, scholar. Lots of it. Most who go deep come back with nothing.' },
};

/** Inside a town building. `actions` = { practice(), library(), add() } supplied by the world scene. */
export function showBuilding(app, b, actions, onLeave) {
  const s = app.save;
  const inn = INTERIOR[b.id];
  const render = () => {
    const st = derivedStats(s);
    let body = '';
    if (b.id === 'clinic') {
      body = `<p>HP: <b>${s.hp}/${st.maxHp}</b></p>
        <div class="bld-actions"><button data-act="rest">Rest (free)</button></div>`;
    } else if (b.id === 'shop') {
      const w = WEAPONS[s.gear.weapon], nw = WEAPONS[s.gear.weapon + 1], wr = WEAPON_RECIPES[s.gear.weapon + 1];
      const a = ARMORS[s.gear.armor], na = ARMORS[s.gear.armor + 1], ar = ARMOR_RECIPES[s.gear.armor + 1];
      const trink = Object.entries(TRINKETS).map(([id, t]) => {
        const owned = s.trinkets.includes(id);
        const coreId = Object.keys(t.recipe.mats).find((m) => MATERIALS[m].core);
        const known = owned || (s.materials[coreId] || 0) > 0;
        return `<div class="forge-row ${owned ? 'owned' : ''}"><div><b>${known ? '' : '🔒 '}${esc(t.name)}</b> <small>${esc(t.buff)}</small>
          ${owned ? '<div class="chips"><span class="chip ok">Owned · equip it in Menu → Wardrobe</span></div>'
            : known ? `<div class="chips">${recipeChips(s, t.recipe, esc)}</div>`
            : `<div class="chips"><span class="chip">Defeat ${esc(t.from)} to find its core</span></div>`}</div>
          ${owned || !known ? '' : `<button data-act="trinket" data-id="${id}" ${canAfford(s, t.recipe) ? '' : 'disabled'}>Forge</button>`}</div>`;
      }).join('');
      body = `<p>Gold: <b>🪙 ${s.gold}</b> · Potions: <b>🧪 ${s.potions}</b></p>
        <div class="shop-grid">
          <div class="shop-item"><b>🧪 Potion</b><small>Heals half your HP in battle</small>
            <div class="row"><button data-act="pot1" ${s.gold < 10 ? 'disabled' : ''}>Buy 1 · 10g</button><button data-act="pot5" ${s.gold < 45 ? 'disabled' : ''}>Buy 5 · 45g</button></div></div>
          <h3>Forge</h3>
          <p class="hint">Upgrades need gold <b>and</b> materials. Monsters drop their area's materials; guardians drop rare cores.</p>
          <div class="forge-row"><div><b>${esc(w.name)}</b> <small>+${w.atk} attack</small>
            ${nw ? `<div class="next">Next: <b>${esc(nw.name)}</b> (+${nw.atk})</div><div class="chips">${recipeChips(s, wr, esc)}</div>` : '<div class="chips"><span class="chip ok">Best weapon owned!</span></div>'}</div>
            ${nw ? `<button data-act="weapon" ${canAfford(s, wr) ? '' : 'disabled'}>Forge</button>` : ''}</div>
          <div class="forge-row"><div><b>${esc(a.name)}</b> <small>+${a.def} defense</small>
            ${na ? `<div class="next">Next: <b>${esc(na.name)}</b> (+${na.def})</div><div class="chips">${recipeChips(s, ar, esc)}</div>` : '<div class="chips"><span class="chip ok">Best armor owned!</span></div>'}</div>
            ${na ? `<button data-act="armor" ${canAfford(s, ar) ? '' : 'disabled'}>Forge</button>` : ''}</div>
          <h3>Guardian accessories</h3>
          ${trink}
          <h3>Boutique <small class="hint">just for looks: no stats, buy with gold</small></h3>
          <div class="boutique">${Object.entries(WEARABLES).filter(([, w]) => w.price > 0).map(([id, w]) => {
            const have = s.vanity.includes(id), on = s.look[w.slot] === id;
            return `<div class="vanity ${have ? 'owned' : ''}"><canvas class="try" data-id="${id}" width="48" height="72"></canvas>
              <div class="v-info"><b>${esc(w.name)}</b><small>${SLOT_LABELS[w.slot]}${have ? '' : ` · 🪙 ${w.price}`}</small>
              ${have ? (on ? `<button class="small ghost" data-act="voff" data-id="${id}">Take off</button>` : `<button class="small" data-act="vwear" data-id="${id}">Wear</button>`)
                : `<button class="small" data-act="vbuy" data-id="${id}" ${s.gold < w.price ? 'disabled' : ''}>Buy</button>`}</div></div>`;
          }).join('')}</div>
          <h3>Furniture <small class="hint">for your house (the one marked HOME)</small></h3>
          <div class="boutique furn-shop">${Object.entries(FURNITURE).filter(([, f]) => f.price).map(([id, f]) => {
            const n = ownedCount(s, id);
            return `<div class="vanity ${n ? 'owned' : ''}"><canvas class="furn-ico" data-kind="${id}" width="48" height="48"></canvas>
              <div class="v-info"><b>${esc(f.name)}</b><small>🪙 ${f.price}${n ? ` · you have ${n}` : ''}</small>
              <button class="small" data-act="fbuy" data-id="${id}" ${s.gold < f.price ? 'disabled' : ''}>Buy</button></div></div>`;
          }).join('')}</div>
        </div>`;
    } else if (b.id === 'library') {
      body = `<p>You have <b>${s.decks.length}</b> deck${s.decks.length === 1 ? '' : 's'} (${s.decks.reduce((n, d) => n + d.items.length, 0)} cards).</p>
        <div class="bld-actions"><button data-act="add">＋ Add study material</button><button class="ghost" data-act="decks">📚 Manage decks</button></div>`;
    } else if (b.id === 'vault') {
      const st = derivedStats(s), z = ZONES[vaultZone(s)];
      body = `<ul class="vault-rules">${VAULT_RULES.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
        <p>Monsters inside: <b>${esc(z.name)}</b> strength (your level band) · ${VAULT_FLOORS} floors, guardians on 5 and 10 · clear all 10 for a 50% bonus.</p>
        <p>Deepest floor: <b>${s.vaultBest || 0}</b>${s.vaultClears ? ` · Cleared ${s.vaultClears}×` : ''}</p>
        ${s.hp < st.maxHp ? `<p class="warn">You're at ${s.hp}/${st.maxHp} HP and can't heal inside. Rest at the Clinic first?</p>` : ''}
        <div class="bld-actions"><button data-act="vault">Descend ▼</button></div>`;
    } else if (b.id === 'hall') {
      body = `<div class="bld-actions col">
          <button data-act="study">Study Hall <small>— flashcards, no monsters</small></button>
          <button data-act="practice">Practice battle <small>— nothing to lose</small></button>
          <button data-act="abilities">Your abilities</button>
          <button class="ghost" data-act="howto">Help</button>
        </div>`;
    }
    const node = mountScreen(h(`<div class="menu-screen dim">
      <div class="panel wide building" style="--floor:${inn.floor};--wall:${inn.wall}">
        <div class="bld-scene"><span class="bld-icon">${inn.icon}</span><canvas width="48" height="72"></canvas></div>
        <h2>${esc(b.name)}</h2>
        <p class="speaker-line"><b>${esc(inn.who)}:</b> ${esc(inn.greet)}</p>
        ${body}
        <div class="row"><button class="ghost" data-act="leave">Leave</button></div>
      </div>
    </div>`));
    const look = NPC_LOOKS[{ clinic: 'healer', shop: 'shop', library: 'librarian', hall: 'sage', vault: 'warden' }[b.id]];
    const cv = node.querySelector('.bld-scene canvas');
    node.querySelectorAll('canvas.furn-ico').forEach((cv2) => paintFurnIcon(cv2, cv2.dataset.kind));
    // boutique try-on: you, wearing that item
    node.querySelectorAll('canvas.try').forEach((t) => {
      const w = WEARABLES[t.dataset.id];
      const tl = { ...s.look, [w.slot]: t.dataset.id };
      if (tl.trinket && WEARABLES[tl.trinket]?.slot === w.slot) tl.showTrinket = false;
      const x = t.getContext('2d'); x.imageSmoothingEnabled = false;
      x.drawImage(drawCharacterPreview(tl, w.slot === 'back' ? 3 : 0, 0, 3), 0, 0);
    });
    let f = 0;
    const tick = setInterval(() => {
      if (!cv.isConnected) return clearInterval(tick);
      const ctx = cv.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, 48, 72);
      ctx.drawImage(drawCharacterPreview(look, 0, [0, 0, 1, 1, 0, 0, 6, 0, 1, 1][f % 10], 3), 0, 0);
      f++;
    }, 300);
    node.addEventListener('click', (e) => {
      const act = e.target.closest('button')?.dataset.act;
      if (!act) return;
      const buy = (cost, fn) => { if (s.gold < cost) return toast('Not enough gold!'); s.gold -= cost; fn(); audio.sfxPlay('coin'); app.persist(); render(); };
      if (act === 'leave') onLeave();
      if (act === 'rest') { s.hp = derivedStats(s).maxHp; audio.sfxPlay('heal'); app.persist(); toast('You feel refreshed. HP fully restored!'); render(); }
      if (act === 'pot1') buy(10, () => (s.potions += 1));
      if (act === 'pot5') buy(45, () => (s.potions += 5));
      const forge = (recipe, fn, msg) => {
        if (!canAfford(s, recipe)) return toast('You need more gold or materials for that.');
        pay(s, recipe); fn(); audio.sfxPlay('levelup'); app.persist(); toast(msg, 3500); render();
      };
      if (act === 'weapon') { const n = WEAPONS[s.gear.weapon + 1]; forge(WEAPON_RECIPES[s.gear.weapon + 1], () => s.gear.weapon++, `Forged and equipped ${n.name}!`); }
      if (act === 'armor') { const n = ARMORS[s.gear.armor + 1]; forge(ARMOR_RECIPES[s.gear.armor + 1], () => s.gear.armor++, `Forged and equipped ${n.name}!`); }
      if (act === 'trinket') {
        const id = e.target.closest('button').dataset.id, t = TRINKETS[id];
        forge(t.recipe, () => { s.trinkets.push(id); s.newItems = (s.newItems || 0) + 1; }, `Forged the ${t.name}! Equip it in Menu → Wardrobe.`);
      }
      const vid = e.target.closest('button')?.dataset.id, vw = WEARABLES[vid];
      const wear = (id) => {
        s.look[vw.slot] = id;
        if (id !== 'none' && s.look.trinket && WEARABLES[s.look.trinket]?.slot === vw.slot && s.look.showTrinket !== false) {
          s.look.showTrinket = false; // show the new item; the guardian accessory keeps working, just hidden
          toast(`Your ${TRINKETS[s.look.trinket].name} is now hidden so the ${vw.name} shows. Its buff still works.`, 4000);
        }
        app.persist(); app.refreshPlayerLook(); render();
      };
      if (act === 'fbuy') { const f = FURNITURE[vid]; buy(f.price, () => { s.home.owned[vid] = (s.home.owned[vid] || 0) + 1; toast(`Bought a ${f.name}! Place it in your house with Decorate.`); }); return; }
      if (act === 'vbuy') buy(vw.price, () => { s.vanity.push(vid); s.newItems = (s.newItems || 0) + 1; toast(`Bought the ${vw.name}! Tap Wear to put it on.`); });
      if (act === 'vwear') { wear(vid); audio.sfxPlay('select'); }
      if (act === 'voff') wear('none');
      if (act === 'add') actions.add();
      if (act === 'decks') actions.library();
      if (act === 'practice') actions.practice();
      if (act === 'vault') actions.vault();
      if (act === 'study') showStudyHall(app, render);
      if (act === 'abilities') showAbilities(app, render);
      if (act === 'howto') showHowToPlay(render);
    });
  };
  render();
}

// --------------------------------------------------------------- study hall

export function showStudyHall(app, back) {
  const s = app.save;
  const items = activeItems(s);
  if (!items.length) { toast('Check a deck in the library first!'); return back(); }
  let card = null, flipped = false, done = 0, knewCount = 0;
  const recent = [];
  const next = () => {
    card = pickWeighted(s, items, recent);
    recent.push(card.id);
    if (recent.length > Math.min(5, items.length - 1)) recent.shift();
    flipped = false;
    render();
  };
  const render = () => {
    const front = card.kind === 'pair' ? card.term : card.q;
    const backTxt = card.kind === 'pair' ? asSentence(card.def, 400) : `${card.choices[card.answer]}${card.explain ? ` — ${card.explain}` : ''}`;
    const node = mountScreen(h(`<div class="menu-screen dim">
      <div class="panel wide">
        <h2>Study Hall</h2>
        <p class="hint">Tap the card to flip it. Be honest: cards you don't know come back sooner, in here and in battle. ${done ? `(${knewCount}/${done} known this session)` : ''}</p>
        <button class="flashcard ${flipped ? 'flipped' : ''}"><span class="fc-label">${flipped ? 'Answer' : card.kind === 'pair' ? 'Term' : 'Question'}</span><span class="fc-text">${esc(flipped ? backTxt : front)}</span></button>
        <div class="row">${flipped ? `<button class="ghost" data-act="no">✗ Didn't know</button><button data-act="yes">✔ Knew it</button>` : '<button data-act="flip">Flip ↻</button>'}</div>
        <div class="row"><button class="ghost" data-act="back">Done</button></div>
      </div>
    </div>`));
    node.addEventListener('click', (e) => {
      const act = e.target.closest('button')?.dataset.act || (e.target.closest('.flashcard') ? 'flip' : null);
      if (act === 'flip') { flipped = !flipped; render(); }
      if (act === 'yes' || act === 'no') {
        recordSelfRating(s, card.id, act === 'yes');
        if (act === 'yes') knewCount++;
        done++;
        app.persist();
        next();
      }
      if (act === 'back') back();
    });
  };
  next();
}

export function showAbilities(app, back) {
  const lv = app.save.level;
  const node = mountScreen(h(`<div class="menu-screen dim">
    <div class="panel wide">
      <h2>Abilities</h2>
      <p class="hint">Every correct answer gives <b>1 Focus</b> (◆), or 2 for a fast answer. You can hold up to 5. A wrong answer costs 1.
      and are used <b>while answering</b>; the rest are used on <b>your turn</b>.</p>
      <ul class="ab-list">${ABILITIES.map((a) => `<li class="${a.level <= lv ? '' : 'locked'}">
        <span class="ab-ic">${a.level <= lv ? a.icon : '🔒'}</span>
        <span><b>${esc(a.name)}</b> ${a.cost ? `<small>${a.cost}◆</small>` : ''}<br><small>${esc(a.desc)}</small></span>
        <small class="ab-lv">${a.level <= lv ? 'Learned' : `Lv ${a.level}`}</small></li>`).join('')}</ul>
      <div class="row"><button data-act="back">Back</button></div>
    </div>
  </div>`));
  node.querySelector('[data-act=back]').addEventListener('click', back);
}

// ---------------------------------------------------------------- how to play

const HOWTO = [
  ['Moving', 'Desktop: W, A, S, D to walk, and E (or Space) to talk to whoever you\u2019re facing. Phone: the D-pad in the bottom-left corner and the Talk button on the right. Walk into doors to go inside.'],
  ['Battles', 'Touch a monster to fight. It asks a multiple-choice question from your decks. Right answer: you get a turn to attack. Wrong answer: it hits you, and you see the correct answer so you learn it.'],
  ['Focus & abilities', 'Correct answers fill your Focus (◆). Spend it on abilities like Hint, Brain Blast and Mind Shield. You learn new ones as you level up. Answer fast for critical hits and bonus Focus.'],
  ['📚 Your decks', 'Monsters only ask about the decks you check. Add Quizlet sets, PowerPoints, PDFs or notes in the Great Library or with the 📚 button.'],
  ['Town', 'Clinic: free healing. Shop: potions and gear upgrades. Library: your decks. Training Hall: flashcards, practice battles and this guide.'],
  ['Progress', 'XP only comes from correct answers. Gates open at Lv 5, 10 and 15. Each land caps your level and stats until you beat its crowned guardian. Each level-up gives 1 stat point to spend under Menu → Character.'],
];

export function showHowToPlay(back) {
  const node = mountScreen(h(`<div class="menu-screen dim">
    <div class="panel wide">
      <h2>Help</h2>
      ${HOWTO.map(([t, d]) => `<h3>${t}</h3><p class="hint" style="color:var(--text)">${d}</p>`).join('')}
      <div class="row"><button data-act="back">Got it</button></div>
    </div>
  </div>`));
  node.querySelector('[data-act=back]').addEventListener('click', back);
}

// ---------------------------------------------------------------- intro story

const STORY = [
  { art: '', text: 'Long ago, the Kingdom of Studia was a land where every question had an answer, and every answer was remembered.' },
  { art: '', text: 'Then the Lich King rose in the Exam Castle and scattered the kingdom’s knowledge to the winds. Forgotten facts turned into monsters.' },
  { art: '', text: 'Now slimes, bats and wraiths roam the land, and they won’t fight with claws. They fight with questions.' },
  { art: '', text: 'Only a true scholar can defeat them, by actually learning. Bring your own notes, slides and flashcards, and turn them into power.' },
  { art: '', text: null },
];

/** Full-screen story pages. Resolves when finished or skipped. */
export function showStory(name) {
  return new Promise((resolve) => {
    let i = 0;
    const node = mountScreen(h(`<div class="story-screen"><div class="story-art"></div><p class="story-text"></p>
      <div class="row story-btns"><button class="ghost small" data-act="skip">Skip intro</button><button data-act="next">Next ▶</button></div></div>`));
    const show = () => {
      const p = STORY[i];
      node.querySelector('.story-art').textContent = p.art;
      const t = node.querySelector('.story-text');
      t.textContent = p.text ?? `Your journey begins in the village of Studyville, ${name}. Good luck, scholar.`;
      t.classList.remove('in');
      void t.offsetWidth;
      t.classList.add('in');
      node.querySelector('[data-act=next]').textContent = i === STORY.length - 1 ? 'Begin ▶' : 'Next ▶';
    };
    node.addEventListener('click', (e) => {
      const act = e.target.closest('button')?.dataset.act;
      if (act === 'next' && ++i < STORY.length) return show();
      if (act === 'next' || act === 'skip') { node.remove(); resolve(act === 'skip'); }
    });
    show();
  });
}

// --------------------------------------------------------------------- D-pad

/** On-screen D-pad for touch screens. Writes held directions into app.dpad. */
export function mountDpad(app) {
  app.dpad = { up: false, down: false, left: false, right: false };
  const hud = document.getElementById('hud');
  mountInteract(app, hud);
  if (hud.querySelector('.dpad')) return;
  const pad = h(`<div class="dpad" aria-label="Movement">
    <button data-d="up" aria-label="Up">▲</button><button data-d="left" aria-label="Left">◀</button>
    <span class="dpad-mid"></span>
    <button data-d="right" aria-label="Right">▶</button><button data-d="down" aria-label="Down">▼</button></div>`);
  hud.appendChild(pad);
  const set = (d, v, btn) => { app.dpad[d] = v; btn.classList.toggle('held', v); };
  pad.querySelectorAll('button').forEach((b) => {
    const d = b.dataset.d;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); set(d, true, b); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => set(d, false, b));
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  });
}

/** "E Talk" bubble over whoever you're facing, plus a Talk button for touch screens. */
function mountInteract(app, hud) {
  const touch = window.matchMedia?.('(pointer: coarse)').matches;
  const prompt = h(`<div class="interact-prompt" hidden>${touch ? 'Talk' : '<kbd>E</kbd> Talk'}</div>`);
  const btn = h(`<button class="act-btn" aria-label="Talk" disabled><small>Talk</small></button>`);
  hud.append(prompt, btn);
  app.interactEl = prompt;
  let queued = false;
  app.setActionReady = (ready) => { btn.disabled = !ready; btn.classList.toggle('ready', ready); };
  app.consumeAction = () => { const q = queued; queued = false; return q; };
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); queued = true; });
}

export function releaseDpad(app) {
  if (app.interactEl) app.interactEl.hidden = true;
  if (!app.dpad) return;
  for (const k of Object.keys(app.dpad)) app.dpad[k] = false;
  document.querySelectorAll('.dpad .held').forEach((b) => b.classList.remove('held'));
}

// ------------------------------------------------------------ battle transition

/** Pixel "blinds" wipe. 'in' covers the screen, 'out' reveals it. Resolves when done. */
export function wipe(mode) {
  let el = document.getElementById('transition');
  if (!el) {
    el = document.createElement('div');
    el.id = 'transition';
    el.innerHTML = Array.from({ length: 10 }, (_, i) => `<i style="animation-delay:${i * 28}ms"></i>`).join('');
    document.body.appendChild(el);
  }
  el.className = '';
  void el.offsetWidth;
  el.className = mode;
  return new Promise((r) => setTimeout(() => { if (mode === 'out') el.className = ''; r(); }, mode === 'in' ? 520 : 560));
}


// ---------------------------------------------------------------- full map

export function showMap(app, draw, onClose) {
  const node = mountScreen(h(`<div class="menu-screen dim">
    <div class="panel wide map-panel">
      <h2>Map of Studia</h2>
      <div class="map-wrap"><canvas width="512" height="384"></canvas></div>
      <div class="map-legend"><span><i class="dot you"></i> You</span><span>Guardian</span><span>✔ Defeated</span><span>Open gate</span><span>🔒 Locked</span><span>📚Town</span></div>
      <p class="hint">Grey areas are locked. Reach the level on their gate to open them.</p>
      <div class="row"><button data-act="close">Close</button></div>
    </div>
  </div>`));
  draw(node.querySelector('canvas'));
  node.querySelector('[data-act=close]').addEventListener('click', () => { node.remove(); onClose(); });
}

// ------------------------------------------------------------------ Escape key

/**
 * Escape closes whatever is on top: a yes/no dialog picks its Cancel-style answer, a screen (shop,
 * settings, library, map, wardrobe...) goes back or closes, Decorate mode ends. With nothing open on
 * the map, it opens the menu.
 */
export function installEscape(app) {
  const visible = (el) => el && el.offsetParent !== null && !el.disabled;
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.repeat) return;
    // 0) in a battle: pause / resume
    const battle = app.game?.scene?.getScene('Battle');
    if (battle?.hudEl && !document.querySelector('#dialogs .dialog')) { e.preventDefault(); battle.togglePause(); return; }
    // 1) a dialog: choose its "no thanks" answer if it has one (story dialogs with only "Next" stay put)
    const dlg = [...document.querySelectorAll('#dialogs .dialog')].pop();
    if (dlg) {
      const btn = [...dlg.querySelectorAll('button')].find((b) => /^(cancel|back|close|not now|no\b|later|maybe later|leave|bye|keep playing|got it|ok\b)/i.test(b.textContent.trim()));
      if (btn) { e.preventDefault(); btn.click(); }
      return;
    }
    // 2) the topmost screen: its Back / Close / Leave button
    const screens = [...document.querySelectorAll('#ui > .screen')].filter((s) => !s.classList.contains('title-screen'));
    const top = screens.pop();
    if (top) {
      const btn = [...top.querySelectorAll('[data-act=back], [data-act=close], [data-act=leave], [data-act=cancel]')].filter(visible).pop();
      if (btn) { e.preventDefault(); btn.click(); }
      return;
    }
    // 3) decorating the house: finish
    const done = document.querySelector('.home-panel [data-act=done]');
    if (visible(done)) { e.preventDefault(); done.click(); return; }
    // 4) walking around (outside or in your house): open the menu
    if (app.save && app.game?.scene?.isActive('Home')) { e.preventDefault(); app.openMenu?.(); return; }
    const world = app.game?.scene?.getScene('World');
    if (app.save && world?.scene.isActive() && !world.busy && !app.game.scene.isActive('Battle')) { e.preventDefault(); app.openMenu?.(); }
  });
}


// --------------------------------------------------------------- travel

const TRAVEL = [
  { act: 'Act I', town: 'Studyville', zone: 0, blurb: 'Meadow · Whisper Forest · Sunscorch Desert · Exam Castle', levels: 'Lv 1–20' },
  { act: 'Act II', town: 'Harborlight', zone: 4, blurb: 'Coral Coast · Frostpeak · Ember Caldera · Astral Archive', levels: 'Lv 20–40' },
  { act: 'Act III', town: 'Cipher City', zone: 8, blurb: 'Neon District · Server Farm · Skyline Rooftops · The Mainframe', levels: 'Lv 40–60' },
];
let travelThumbs = null;
/** A little painting of each act's landscape, cut from its battle backdrop. */
function travelThumb(zone) {
  travelThumbs ||= {};
  if (travelThumbs[zone]) return travelThumbs[zone];
  const src = drawBackdrop(zone), c = document.createElement('canvas');
  c.width = 240; c.height = 110;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(src, 190, 120, 240, 110, 0, 0, 240, 110); // around the horizon
  return (travelThumbs[zone] = c.toDataURL());
}

/** "Where to?" when leaving your house. Resolves with the chosen region index. */
export function showTravel(app, current) {
  return new Promise((resolve) => {
    const node = mountScreen(h(`<div class="menu-screen dim travel-screen">
      <div class="panel travel-panel">
        <h2>Where to?</h2>
        <p class="hint">Your house is in every town. Step out into whichever one you like.</p>
        <div class="travel-cards">${TRAVEL.map((t, i) => !regionUnlocked(app.save, i) ? '' : `<button class="travel-card ${i === current ? 'here' : ''}" data-i="${i}">
          <span class="travel-pic"><img alt="" src="${travelThumb(t.zone)}">${i === current ? '<span class="travel-here">You are here</span>' : ''}</span>
          <span class="travel-body"><small>${t.act} · ${t.levels}</small><b>${esc(t.town)}</b><span>${esc(t.blurb)}</span></span>
        </button>`).join('')}</div>
      </div></div>`));
    const done = (i) => { node.remove(); resolve(i); };
    node.querySelectorAll('.travel-card').forEach((b) => b.addEventListener('click', () => { audio.sfxPlay('select'); done(Number(b.dataset.i)); }));
    node.back = () => done(current); // Escape: just step outside here
    node.querySelector(`.travel-card[data-i="${current === 0 ? 1 : 0}"]`)?.focus();
  });
}
