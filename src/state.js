// Save slots, settings and character progression.
import { DEFAULT_LOOK, WEARABLES } from './art.js';
import { SAMPLE_DECK } from './sampleDeck.js';
import { uid } from './util.js';
import { newHome, migrateHome } from './home.js';
import { hasBuff } from './items.js';
import { sanitizeSave } from './sanitize.js';
import { ABILITIES } from './abilities.js';
import SEC_DUPES from './packs/security-essentials-dupes.json';
import SEC_PACK from './packs/security-essentials.json';

export const SLOT_COUNT = 3;
const SLOT_KEY = (n) => `studyquest.slot.${n}`;
const SETTINGS_KEY = 'studyquest.settings';

function lsGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function lsSet(key, value) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (e) {
    console.warn('Save failed', e);
    return false;
  }
}
function lsDel(key) {
  try {
    localStorage.removeItem(key);
  } catch {}
}

// ----------------------------------------------------------------- settings

const DEFAULT_SETTINGS = {
  apiKey: '',
  geminiKey: '',
  provider: 'gemini',
  model: 'claude-sonnet-5-5',
  musicVol: 0.5,
  sfxVol: 0.7,
  timer: true,
  shake: 'full', // camera shake: off | low | full
};

export function loadSettings() {
  try {
    const raw = JSON.parse(lsGet(SETTINGS_KEY)) || {};
    // keep only known settings, each with the same type as its default
    const out = { ...DEFAULT_SETTINGS };
    for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
      const r = raw[k];
      if (r === undefined || r === null) continue;
      if (typeof v === 'number' && typeof r === 'number' && Number.isFinite(r)) out[k] = r;
      else if (typeof v === 'boolean' && typeof r === 'boolean') out[k] = r;
      else if (typeof v === 'string' && typeof r === 'string') out[k] = r.slice(0, 400);
      else if (v === null && typeof r === 'string') out[k] = r.slice(0, 400);
    }
    return out;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}
export function saveSettings(s) {
  lsSet(SETTINGS_KEY, JSON.stringify(s));
}

// -------------------------------------------------------------------- slots

export function newSave(slot, name, look) {
  const deck = { ...structuredClone(SAMPLE_DECK), id: uid('d_') };
  const save = {
    version: 1,
    slot,
    name: name || 'Hero',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    look: { ...DEFAULT_LOOK, ...look },
    level: 1,
    xp: 0,
    statPoints: 0,
    alloc: { vit: 0, str: 0, def: 0, wis: 0 },
    hp: 0,
    gold: 20,
    potions: 2,
    pos: null,
    gear: { weapon: 0, armor: 0 },
    materials: {},
    trinkets: [],
    vanity: [],
    home: newHome(),
    gatesOpened: [],
    bossesDefeated: [],
    decks: [deck],
    activeDeckIds: [deck.id],
    cardStats: {},
    ladder: 1,
    totals: { answered: 0, correct: 0, battlesWon: 0, bestStreak: 0, streak: 0 },
    seenIntro: false,
    balance: 2,
  };
  save.hp = derivedStats(save).maxHp;
  return save;
}

export function loadSlot(n) {
  try {
    const raw = lsGet(SLOT_KEY(n));
    return raw ? sanitizeSave(JSON.parse(raw), n) : null; // never trust what's in storage
  } catch {
    return null;
  }
}

// listeners let cloud saves follow every local write without each caller knowing about them
const saveListeners = new Set();
export function onSaveChange(fn) { saveListeners.add(fn); return () => saveListeners.delete(fn); }
const notify = (kind, slot, save) => { for (const fn of saveListeners) { try { fn(kind, slot, save); } catch (e) { console.warn(e); } } };

export function saveSlot(save, { silent = false } = {}) {
  save.updatedAt = Date.now();
  const ok = lsSet(SLOT_KEY(save.slot), JSON.stringify(save));
  if (ok && !silent) notify('save', save.slot, save);
  return ok;
}

/** Write a save exactly as given (keeps its updatedAt): used when pulling from the cloud. */
export function writeSlotRaw(save) {
  const clean = sanitizeSave(save, save?.slot);
  return clean ? lsSet(SLOT_KEY(clean.slot), JSON.stringify(clean)) : false;
}

export function deleteSlot(n, { silent = false } = {}) {
  lsDel(SLOT_KEY(n));
  if (!silent) notify('delete', n, null);
}

export function listSlots() {
  return Array.from({ length: SLOT_COUNT }, (_, i) => loadSlot(i + 1));
}

let dlPromise = null;
function downloadsCap() {
  if (!dlPromise) dlPromise = window.claude?.use ? Promise.resolve(window.claude.use('downloads')).catch(() => null) : Promise.resolve(null);
  return dlPromise;
}
const framed = () => { try { return window.self !== window.top; } catch { return true; } };

/** True when a file download can actually happen here. */
export async function canDownload() {
  return !!(await downloadsCap()) || !framed();
}

export async function exportSave(save) {
  const filename = `studyquest-slot${save.slot}-${save.name.replace(/\W+/g, '_')}.json`;
  const data = JSON.stringify(save, null, 1);
  const dl = await downloadsCap();
  if (dl) return dl.save({ filename, data: new Blob([data], { type: 'application/json' }) });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function importSaveInto(slot, json) {
  let raw;
  try { raw = JSON.parse(json); } catch { throw new Error('That file is not a StudyQuest save.'); }
  const data = sanitizeSave(raw, slot); // rebuilt field by field: no markup or script survives
  if (!data) throw new Error('That file is not a StudyQuest save.');
  saveSlot(data);
  return data;
}

// -------------------------------------------------------------- progression

export const MAX_LEVEL = 60;

export const WEAPONS = [
  { name: 'Wooden Ruler', atk: 0, cost: 0 },
  { name: 'Bronze Quill-Sword', atk: 1, cost: 50 },
  { name: 'Iron Sword', atk: 3, cost: 150 },
  { name: 'Mythril Blade', atk: 5, cost: 360 },
  { name: 'Valedictorian\u2019s Edge', atk: 8, cost: 800 },
  { name: 'Coral Cutlass', atk: 11, cost: 1300 },
  { name: 'Frostbite Blade', atk: 14, cost: 1900 },
  { name: 'Magma Edge', atk: 18, cost: 2700 },
  { name: 'Starfall', atk: 23, cost: 3800 },
  { name: 'Neon Edge', atk: 29, cost: 5000 },
  { name: 'Chrome Saber', atk: 35, cost: 6400 },
  { name: 'Plasma Blade', atk: 42, cost: 8000 },
  { name: 'Quantum Edge', atk: 50, cost: 10000 },
];
export const ARMORS = [
  { name: 'School Uniform', def: 0, cost: 0 },
  { name: 'Leather Vest', def: 1, cost: 45 },
  { name: 'Chain Mail', def: 2, cost: 140 },
  { name: 'Scholar Plate', def: 4, cost: 340 },
  { name: 'Dean\u2019s Aegis', def: 6, cost: 750 },
  { name: 'Shellguard', def: 8, cost: 1200 },
  { name: 'Glacier Mail', def: 10, cost: 1800 },
  { name: 'Obsidian Plate', def: 13, cost: 2500 },
  { name: 'Astral Raiment', def: 16, cost: 3500 },
  { name: 'Neon Jacket', def: 19, cost: 4700 },
  { name: 'Firewall Mail', def: 22, cost: 6000 },
  { name: 'Encrypted Plate', def: 26, cost: 7600 },
  { name: 'Kernel Aegis', def: 30, cost: 9500 },
];

/** Fills in fields added after a save was created. */
export function migrateSave(save) {
  // Security Essentials used to repeat 127 ideas as both a flashcard and a scenario question: drop the flashcard copies
  const norm = (t) => String(t).toLowerCase().replace(/\s*\(.*?\)/g, '').replace(/[^a-z0-9 ]/g, '').trim();
  for (const d of save.decks || []) if (d.name === 'Security Essentials' && d.source === 'Ready-made deck' && !d.slimmed) {
    const dupes = new Set(SEC_DUPES);
    // carry what you'd learned on each removed card over to the scenario question about the same idea
    const byAnswer = new Map(d.items.filter((i) => i.kind === 'mcq').map((q) => [norm(q.choices[q.answer]), q]));
    const twin = (term) => { const t = norm(term); if (byAnswer.has(t)) return byAnswer.get(t); for (const [a, q] of byAnswer) if (a.startsWith(t + ' ') || (t.startsWith(a + ' ') && a.length > 4)) return q; return null; };
    for (const it of d.items) {
      if (it.kind !== 'pair' || !dupes.has(it.term)) continue;
      const from = save.cardStats?.[it.id], q = twin(it.term);
      if (!from || !q) continue;
      const to = save.cardStats[q.id];
      if (!to || (from.box || 0) > (to.box || 0)) save.cardStats[q.id] = { ...from };
    }
    d.items = d.items.filter((it) => !(it.kind === 'pair' && dupes.has(it.term)));
    d.slimmed = true;
  }
  // Security Essentials v2: rebuilt from the lecture slides, tagged by chapter. Cards you've studied keep their progress.
  for (const d of save.decks || []) if (d.name === 'Security Essentials' && d.source === 'Ready-made deck' && (d.packVersion || 1) < SEC_PACK.version) {
    const key = (it) => (it.kind === 'pair' ? `p:${norm(it.term)}` : `q:${norm(it.q)}`);
    const old = new Map(d.items.map((it) => [key(it), it]));
    const used = new Set();
    const items = SEC_PACK.items.map((n) => {
      const o = old.get(key(n));
      if (o) used.add(o.id);
      return { ...n, id: o ? o.id : uid('i') };
    });
    // a flashcard that's now covered by a scenario question hands its progress to that question
    const byAnswer = new Map(items.filter((i) => i.kind === 'mcq').map((q) => [norm(q.choices[q.answer]), q]));
    for (const o of d.items) {
      if (used.has(o.id) || o.kind !== 'pair') continue;
      const from = save.cardStats?.[o.id], q = byAnswer.get(norm(o.term));
      if (from && q && (!save.cardStats[q.id] || (from.box || 0) > (save.cardStats[q.id].box || 0))) save.cardStats[q.id] = { ...from };
    }
    d.items = items;
    d.packVersion = SEC_PACK.version;
    d.slimmed = true;
  }
  // The ladder: box 2+ now means typing the answer. Old progress came from multiple choice only, so it tops out
  // just below typing, and every card is due right away.
  // Study pace arrived with exam-cram as the default: shorten waits already set by the long-term ladder
  if (!save.pace) {
    save.pace = 'cram';
    const iv = [0, 2 * 60000, 10 * 60000, 30 * 60000, 3 * 3600000, 86400000, 3 * 86400000];
    for (const st of Object.values(save.cardStats || {})) if (st.box > 0 && st.last) st.due = Math.min(st.due || 0, st.last + iv[Math.min(st.box, 6)]);
  }
  if ((save.ladder || 0) < 1) {
    for (const st of Object.values(save.cardStats || {})) { st.box = Math.min(2, st.box || 0); st.due = 0; }
    save.ladder = 1;
  }
  save.gear ??= { weapon: 0, armor: 0 };
  save.alloc ??= { vit: 0, str: 0, def: 0, wis: 0 };
  save.totals ??= { answered: 0, correct: 0, battlesWon: 0, bestStreak: 0, streak: 0 };
  // Balance v2: 1 stat point per level. Older saves earned 3 per level, so they get a free respec.
  if ((save.balance || 1) < 2) {
    const allowed = (save.level - 1) * STAT_POINTS_PER_LEVEL;
    const spent = Object.values(save.alloc).reduce((a, b) => a + b, 0);
    if (spent + save.statPoints > allowed) {
      save.alloc = { vit: 0, str: 0, def: 0, wis: 0 };
      save.statPoints = allowed;
      save.respecNotice = true;
    }
    // Gates moved from Lv 3/6/10 to 5/10/15: keep any gate this hero already passed open.
    save.gatesOpened = [['forest', 3], ['desert', 6], ['castle', 10]].filter(([, lv]) => save.level >= lv).map(([id]) => id);
    save.balance = 2;
  }
  save.gatesOpened ??= [];
  save.materials ??= {};
  save.trinkets ??= [];
  save.look.accColor ??= '#e74c3c';
  save.vanity ??= [];
  save.seenAbilities ??= ABILITIES.filter((a) => a.level <= save.level).length; // old saves: nothing new yet
  save.home ??= newHome();
  migrateHome(save.home);
  // Looks used to have one `accessory`; it now splits into wear slots plus a guardian accessory.
  if ('accessory' in save.look) {
    const a = save.look.accessory;
    if (WEARABLES[a]?.trinket) save.look.trinket = a;
    else if (WEARABLES[a]) save.look[WEARABLES[a].slot] = a;
    delete save.look.accessory;
  }
  save.look = { ...DEFAULT_LOOK, ...save.look };
  save.hp = Math.min(save.hp, derivedStats(save).maxHp);
  return save;
}

export const STAT_POINTS_PER_LEVEL = 1;

// Area limits: until you beat an area's guardian, your level and stats can't pass these caps.
export const BOSS_ORDER = ['kingslime', 'eldershroom', 'pharaoh', 'lichking', 'kraken', 'frostking', 'overlord', 'archon', 'botnet', 'ransom', 'zeroday', 'kernel'];
export const BOSS_NAMES = ['King Slime', 'Elder Shroom', 'Pharaoh Wraith', 'Lich King', 'Tidecaller Kraken', 'Frost Titan', 'Ember Overlord', 'Grand Archon',
  'Botnet Hive', 'Ransomware Rex', 'Zero-Day Phantom', 'Rogue Kernel'];
export const AREA_CAPS = [
  { area: 'Meadow', level: 5, atk: 14, def: 8, maxHp: 50 },
  { area: 'Whisper Forest', level: 10, atk: 26, def: 12, maxHp: 75 },
  { area: 'Sunscorch Desert', level: 15, atk: 38, def: 17, maxHp: 100 },
  { area: 'Exam Castle', level: 20, atk: 51, def: 22, maxHp: 130 },
  { area: 'Coral Coast', level: 25, atk: 66, def: 28, maxHp: 165 },
  { area: 'Frostpeak', level: 30, atk: 82, def: 34, maxHp: 200 },
  { area: 'Ember Caldera', level: 35, atk: 99, def: 41, maxHp: 240 },
  { area: 'Astral Archive', level: 40, atk: 118, def: 48, maxHp: 285 },
  { area: 'Neon District', level: 45, atk: 139, def: 56, maxHp: 335 },
  { area: 'Server Farm', level: 50, atk: 162, def: 64, maxHp: 390 },
  { area: 'Skyline Rooftops', level: 55, atk: 187, def: 73, maxHp: 450 },
  { area: 'The Mainframe', level: 60, atk: 214, def: 83, maxHp: 515 },
];

/** Index of the current area cap (bosses beaten in order), or -1 once every guardian is beaten. */
export function areaTier(save) {
  let t = 0;
  while (t < BOSS_ORDER.length && save.bossesDefeated?.includes(BOSS_ORDER[t])) t++;
  return t >= BOSS_ORDER.length ? -1 : t;
}
export function areaCaps(save) {
  const t = areaTier(save);
  return t < 0 ? null : { ...AREA_CAPS[t], boss: BOSS_NAMES[t] };
}

export function xpToNext(level) {
  return Math.round(30 + level * 18 + Math.pow(level, 1.7) * 4);
}

export function derivedStats(save) {
  const raw = rawStats(save);
  const caps = areaCaps(save);
  if (!caps) return { ...raw, capped: {} };
  const capped = { atk: raw.atk > caps.atk, def: raw.def > caps.def, maxHp: raw.maxHp > caps.maxHp };
  return {
    ...raw,
    atk: Math.min(raw.atk, caps.atk),
    def: Math.min(raw.def, caps.def),
    maxHp: Math.min(raw.maxHp, caps.maxHp + (hasBuff(save, 'crown') ? 6 : 0) + (hasBuff(save, 'tidecharm') ? 15 : 0) + (hasBuff(save, 'nodecharm') ? 30 : 0)),
    capped,
  };
}

function rawStats(save) {
  const lv = save.level;
  const a = save.alloc;
  return {
    maxHp: 24 + 3 * (lv - 1) + 4 * a.vit + (hasBuff(save, 'crown') ? 6 : 0) + (hasBuff(save, 'tidecharm') ? 15 : 0) + (hasBuff(save, 'nodecharm') ? 30 : 0),
    atk: 5 + (lv - 1) + a.str + (WEAPONS[save.gear?.weapon || 0]?.atk || 0),
    def: 2 + Math.floor(0.6 * (lv - 1)) + Math.floor(a.def * 0.75) + (ARMORS[save.gear?.armor || 0]?.def || 0),
    wis: a.wis,
  };
}

/** Adds XP (boosted by WIS) and returns how many levels were gained. Stops at the area's level cap. */
export function gainXp(save, amount) {
  const boosted = Math.round(amount * (1 + 0.05 * save.alloc.wis + (hasBuff(save, 'amulet') ? 0.1 : 0) + (hasBuff(save, 'starcharm') ? 0.2 : 0) + (hasBuff(save, 'rootcharm') ? 0.3 : 0)));
  const cap = Math.min(MAX_LEVEL, areaCaps(save)?.level ?? MAX_LEVEL);
  save.xp += boosted;
  let levels = 0;
  if (save.level >= cap) {
    const wasFull = save.xp - boosted >= xpToNext(save.level) - 1;
    save.xp = Math.min(save.xp, xpToNext(save.level) - 1);
    return { gained: boosted, levels: 0, capped: true, capNews: !wasFull };
  }
  while (save.level < cap && save.xp >= xpToNext(save.level)) {
    save.xp -= xpToNext(save.level);
    save.level++;
    save.statPoints += STAT_POINTS_PER_LEVEL;
    levels++;
  }
  if (save.level >= cap) save.xp = Math.min(save.xp, xpToNext(save.level) - 1);
  if (levels) save.hp = derivedStats(save).maxHp;
  return { gained: boosted, levels, capped: save.level >= cap };
}

export function activeItems(save) {
  const ids = new Set(save.activeDeckIds);
  const items = [];
  for (const d of save.decks) if (ids.has(d.id)) for (const it of d.items) items.push({ ...it, deckId: d.id });
  return items;
}

/** A card is mastered at box 4: answered right at spaced times, the last a day or more after the one before. */
export const MASTERY_BOX = 4;
/** Where a card sits on the ladder: new, learning, reviewing (box 2-3) or mastered. */
export function stageOf(st) {
  if (!st?.seen) return 'new';
  if ((st.box || 0) >= MASTERY_BOX) return 'mastered';
  if ((st.box || 0) >= 2) return 'recall';
  return 'learning';
}
/** Progress through a deck (optionally one chapter): counts per stage and overall %. */
export function deckProgress(save, deck, usable = () => true, topic = null) {
  const items = deck.items.filter((it) => usable(it) && (!topic || it.topic === topic));
  const out = { seen: 0, total: items.length, new: 0, learning: 0, recall: 0, mastered: 0, pct: 0 };
  if (!items.length) return out;
  let sum = 0;
  for (const it of items) {
    const st = save.cardStats[it.id];
    if (st?.seen) out.seen++;
    out[stageOf(st)]++;
    sum += Math.min(MASTERY_BOX, st?.box || 0);
  }
  out.pct = Math.round((sum / (items.length * MASTERY_BOX)) * 100);
  return out;
}
/** The chapters of a deck, in order, if its cards are tagged. */
export const deckTopics = (deck) => [...new Set(deck.items.map((it) => it.topic).filter(Boolean))];
export const deckMastery = (save, deck, usable) => deckProgress(save, deck, usable).pct;
