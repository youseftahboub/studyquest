// Save slots, settings and character progression.
import { DEFAULT_LOOK } from './art.js';
import { SAMPLE_DECK } from './sampleDeck.js';
import { uid } from './util.js';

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
  model: 'claude-sonnet-5-5',
  musicVol: 0.5,
  sfxVol: 0.7,
  timer: true,
};

export function loadSettings() {
  try {
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(lsGet(SETTINGS_KEY)) || {}) };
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
    bossesDefeated: [],
    decks: [deck],
    activeDeckIds: [deck.id],
    cardStats: {},
    totals: { answered: 0, correct: 0, battlesWon: 0, bestStreak: 0, streak: 0 },
    seenIntro: false,
  };
  save.hp = derivedStats(save).maxHp;
  return save;
}

export function loadSlot(n) {
  try {
    const raw = lsGet(SLOT_KEY(n));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveSlot(save) {
  save.updatedAt = Date.now();
  return lsSet(SLOT_KEY(save.slot), JSON.stringify(save));
}

export function deleteSlot(n) {
  lsDel(SLOT_KEY(n));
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
  const data = JSON.parse(json);
  if (!data || !Array.isArray(data.decks) || typeof data.level !== 'number') throw new Error('That file is not a StudyQuest save.');
  data.slot = slot;
  saveSlot(data);
  return data;
}

// -------------------------------------------------------------- progression

export const MAX_LEVEL = 40;

export const WEAPONS = [
  { name: 'Wooden Ruler', atk: 0, cost: 0 },
  { name: 'Bronze Quill-Sword', atk: 2, cost: 40 },
  { name: 'Iron Sword', atk: 4, cost: 120 },
  { name: 'Mythril Blade', atk: 7, cost: 300 },
  { name: 'Valedictorian\u2019s Edge', atk: 11, cost: 650 },
];
export const ARMORS = [
  { name: 'School Uniform', def: 0, cost: 0 },
  { name: 'Leather Vest', def: 1, cost: 35 },
  { name: 'Chain Mail', def: 3, cost: 110 },
  { name: 'Scholar Plate', def: 5, cost: 280 },
  { name: 'Dean\u2019s Aegis', def: 8, cost: 600 },
];

/** Fills in fields added after a save was created. */
export function migrateSave(save) {
  save.gear ??= { weapon: 0, armor: 0 };
  save.alloc ??= { vit: 0, str: 0, def: 0, wis: 0 };
  save.totals ??= { answered: 0, correct: 0, battlesWon: 0, bestStreak: 0, streak: 0 };
  return save;
}

export function xpToNext(level) {
  return Math.round(25 + level * 12 + Math.pow(level, 1.6) * 3);
}

export function derivedStats(save) {
  const lv = save.level;
  const a = save.alloc;
  return {
    maxHp: 24 + 4 * (lv - 1) + 5 * a.vit,
    atk: 5 + Math.floor(1.5 * (lv - 1)) + 2 * a.str + (WEAPONS[save.gear?.weapon || 0]?.atk || 0),
    def: 2 + Math.floor(0.8 * (lv - 1)) + a.def + (ARMORS[save.gear?.armor || 0]?.def || 0),
    wis: a.wis,
  };
}

/** Adds XP (boosted by WIS) and returns how many levels were gained. */
export function gainXp(save, amount) {
  const boosted = Math.round(amount * (1 + 0.05 * save.alloc.wis));
  save.xp += boosted;
  let levels = 0;
  while (save.level < MAX_LEVEL && save.xp >= xpToNext(save.level)) {
    save.xp -= xpToNext(save.level);
    save.level++;
    save.statPoints += 3;
    levels++;
  }
  if (levels) save.hp = derivedStats(save).maxHp;
  return { gained: boosted, levels };
}

export function activeItems(save) {
  const ids = new Set(save.activeDeckIds);
  const items = [];
  for (const d of save.decks) if (ids.has(d.id)) for (const it of d.items) items.push({ ...it, deckId: d.id });
  return items;
}

export function deckMastery(save, deck) {
  if (!deck.items.length) return 0;
  let sum = 0;
  for (const it of deck.items) sum += Math.min(5, save.cardStats[it.id]?.box || 0);
  return Math.round((sum / (deck.items.length * 5)) * 100);
}
