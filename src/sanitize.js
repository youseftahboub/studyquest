// Every save that comes from outside this code (an imported file, localStorage, a cloud row) is
// rebuilt here field by field, so a doctored save can't smuggle markup or script into the page.
// Numbers become real numbers, ids come from fixed lists, colours must be #rrggbb, and free text
// is just text (the UI escapes it where it shows it).
import { AVATAR_OPTIONS, DEFAULT_LOOK, WEARABLES, WEAPON_KINDS } from './art.js';
import { FURNITURE, newHome, WALL_STYLES, FLOOR_STYLES } from './home.js';
import { TRINKETS } from './items.js';

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const num = (v, def = 0, min = 0, max = 1e9) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v.trim()) ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};
const int = (v, def = 0, min = 0, max = 1e9) => Math.round(num(v, def, min, max));
// eslint-disable-next-line no-control-regex
const str = (v, def = '', max = 200) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').slice(0, max) : typeof v === 'number' && Number.isFinite(v) ? String(v).slice(0, max) : def);
const bool = (v, def = false) => (typeof v === 'boolean' ? v : def);
const color = (v, def) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : def);
const pick = (v, list, def) => (list.includes(v) ? v : def);
const id = (v, def = '') => (typeof v === 'string' && /^[\w-]{1,64}$/.test(v) ? v : def);
const ids = (v, ok = () => true, max = 500) => (Array.isArray(v) ? [...new Set(v.filter((x) => id(x) && ok(x)))].slice(0, max) : []);
const keyed = (v, fn, ok = () => true, max = 5000) => {
  const out = {};
  if (!isObj(v)) return out;
  for (const k of Object.keys(v).slice(0, max)) if (id(k) && ok(k) && k !== '__proto__' && k !== 'constructor' && k !== 'prototype') out[k] = fn(v[k]);
  return out;
};

const SLOT_OF = (slot) => (k) => WEARABLES[k]?.slot === slot;

function cleanLook(l) {
  l = isObj(l) ? l : {};
  const d = DEFAULT_LOOK, o = AVATAR_OPTIONS;
  const wear = (slot) => (l[slot] === 'none' || SLOT_OF(slot)(l[slot]) ? l[slot] : d[slot]);
  return {
    skin: color(l.skin, d.skin), hair: color(l.hair, d.hair), dye: color(l.dye, d.dye), shirt: color(l.shirt, d.shirt),
    pants: color(l.pants, d.pants), outer: color(l.outer, d.outer), shoeColor: color(l.shoeColor, d.shoeColor), accColor: color(l.accColor, d.accColor),
    hairStyle: pick(l.hairStyle, o.hairStyle, d.hairStyle), dyeStyle: pick(l.dyeStyle, o.dyeStyle, d.dyeStyle),
    top: pick(l.top, o.top, d.top), bottom: pick(l.bottom, o.bottom, d.bottom), shoes: pick(l.shoes, o.shoes, d.shoes),
    weapon: pick(l.weapon, WEAPON_KINDS, d.weapon),
    belt: bool(l.belt, d.belt), lashes: bool(l.lashes, d.lashes), showTrinket: bool(l.showTrinket, d.showTrinket),
    head: wear('head'), face: wear('face'), ears: wear('ears'), neck: wear('neck'), back: wear('back'),
    trinket: l.trinket === 'none' || WEARABLES[l.trinket]?.trinket || TRINKETS[l.trinket] ? l.trinket : d.trinket,
    // an old single `accessory` field is migrated later; keep it only if it names a real item
    ...(WEARABLES[l.accessory] ? { accessory: l.accessory } : {}),
  };
}

function cleanHome(h) {
  const base = newHome();
  if (!isObj(h)) return base;
  const items = (Array.isArray(h.items) ? h.items : []).filter((it) => isObj(it) && FURNITURE[it.kind]).slice(0, 200).map((it) => ({
    id: id(it.id, Math.random().toString(36).slice(2, 10)), kind: it.kind, x: int(it.x, 1, 0, 40), y: int(it.y, 3, 0, 40),
    ...(it.flip ? { flip: true } : {}), ...(it.color ? { color: color(it.color, undefined) } : {}),
  }));
  return {
    wallStyle: pick(h.wallStyle, WALL_STYLES, base.wallStyle), wall: color(h.wall, base.wall),
    floorStyle: pick(h.floorStyle, FLOOR_STYLES, base.floorStyle), floor: color(h.floor, base.floor),
    wallRows: int(h.wallRows, 2, 2, 3),
    owned: keyed(h.owned, (n) => int(n, 0, 0, 99), (k) => !!FURNITURE[k]),
    items,
  };
}

// Deck text is free-form study material, so it stays text; anything else in an item is dropped.
function cleanItem(it) {
  if (!isObj(it)) return null;
  const out = { id: id(it.id, `i_${Math.random().toString(36).slice(2, 10)}`), kind: pick(it.kind, ['pair', 'mcq'], 'pair') };
  if (it.kind === 'pair' ? !it.term || !it.def : !it.q || !Array.isArray(it.choices)) return null;
  for (const k of ['term', 'def', 'q', 'explain', 'hint', 'source', 'img']) if (typeof it[k] === 'string') out[k] = str(it[k], '', 4000);
  if (Array.isArray(it.choices)) out.choices = it.choices.slice(0, 8).map((c) => str(c, '', 1000));
  if (Array.isArray(it.blanks)) out.blanks = it.blanks.slice(0, 20).map((c) => str(c, '', 400));
  if (Array.isArray(it.accept)) out.accept = it.accept.slice(0, 20).map((c) => str(c, '', 400));
  if (typeof it.topic === 'string' && it.topic.trim()) out.topic = str(it.topic, '', 80);
  if ('answer' in it) out.answer = int(it.answer, 0, 0, 7);
  if (typeof it.guessed === 'boolean') out.guessed = it.guessed;
  return out;
}
export function cleanDeck(d) {
  if (!isObj(d)) return null;
  return {
    id: id(d.id, `d_${Math.random().toString(36).slice(2, 10)}`), name: str(d.name, 'Deck', 120), source: str(d.source, '', 200),
    createdAt: int(d.createdAt, 0, 0, 9e15), items: (Array.isArray(d.items) ? d.items : []).slice(0, 5000).map(cleanItem).filter(Boolean),
    ...(typeof d.polished === 'boolean' ? { polished: d.polished } : {}), ...(typeof d.guessed === 'boolean' ? { guessed: d.guessed } : {}),
    ...(typeof d.off === 'boolean' ? { off: d.off } : {}), ...(d.slimmed === true ? { slimmed: true } : {}), ...(d.packVersion ? { packVersion: int(d.packVersion, 1, 1, 99) } : {}),
  };
}

/** A clean copy of a save, or null if it isn't a save at all. */
export function sanitizeSave(raw, slot) {
  if (!isObj(raw) || !Array.isArray(raw.decks)) return null;
  const s = raw;
  const decks = s.decks.slice(0, 200).map(cleanDeck).filter(Boolean);
  const deckIds = new Set(decks.map((d) => d.id));
  const alloc = isObj(s.alloc) ? s.alloc : {};
  const totals = isObj(s.totals) ? s.totals : {};
  const gear = isObj(s.gear) ? s.gear : {};
  const out = {
    version: int(s.version, 1, 1, 99),
    slot: int(slot ?? s.slot, 1, 1, 9),
    name: str(s.name, 'Hero', 24).trim() || 'Hero',
    createdAt: int(s.createdAt, Date.now(), 0, 9e15), updatedAt: int(s.updatedAt, Date.now(), 0, 9e15),
    look: cleanLook(s.look),
    level: int(s.level, 1, 1, 99), xp: int(s.xp, 0, 0, 1e7), statPoints: int(s.statPoints, 0, 0, 500),
    alloc: { vit: int(alloc.vit, 0, 0, 500), str: int(alloc.str, 0, 0, 500), def: int(alloc.def, 0, 0, 500), wis: int(alloc.wis, 0, 0, 500) },
    hp: int(s.hp, 1, 0, 1e5), gold: int(s.gold, 0, 0, 1e8), potions: int(s.potions, 0, 0, 999),
    pos: isObj(s.pos) ? { x: int(s.pos.x, 0, -1e5, 1e5), y: int(s.pos.y, 0, -1e5, 1e5) } : null,
    gear: { weapon: int(gear.weapon, 0, 0, 20), armor: int(gear.armor, 0, 0, 20) },
    materials: keyed(s.materials, (n) => int(n, 0, 0, 9999)),
    trinkets: ids(s.trinkets, (k) => !!WEARABLES[k]?.trinket || !!TRINKETS[k]),
    vanity: ids(s.vanity, (k) => !!WEARABLES[k]),
    home: cleanHome(s.home),
    gatesOpened: ids(s.gatesOpened), bossesDefeated: ids(s.bossesDefeated),
    bossBeatenAt: keyed(s.bossBeatenAt, (n) => int(n, 0, 0, 9e15)),
    decks,
    activeDeckIds: ids(s.activeDeckIds, (k) => deckIds.has(k)),
    cardStats: keyed(s.cardStats, (c) => (isObj(c) ? { box: int(c.box, 0, 0, 20), seen: int(c.seen, 0, 0, 1e7), correct: int(c.correct, 0, 0, 1e7), last: int(c.last, 0, 0, 9e15), due: int(c.due, 0, 0, 9e15) } : { box: 0, seen: 0, correct: 0, last: 0, due: 0 })),
    recentQ: ids(s.recentQ, () => true, 100),
    roundSeen: ids(s.roundSeen, () => true, 5000),
    topicsOff: keyed(s.topicsOff, (v) => (Array.isArray(v) ? [...new Set(v.filter((t) => typeof t === 'string'))].slice(0, 50).map((t) => str(t, '', 80)) : []), (k) => deckIds.has(k), 200),
    ladder: int(s.ladder, 0, 0, 99),
    ...(s.pace === 'long' || s.pace === 'cram' ? { pace: s.pace } : {}),
    vaultBest: int(s.vaultBest, 0, 0, 99), vaultClears: int(s.vaultClears, 0, 0, 1e6),
    totals: {
      answered: int(totals.answered, 0, 0, 1e8), correct: int(totals.correct, 0, 0, 1e8), battlesWon: int(totals.battlesWon, 0, 0, 1e8),
      bestStreak: int(totals.bestStreak, 0, 0, 1e8), streak: int(totals.streak, 0, 0, 1e8),
    },
    seenIntro: bool(s.seenIntro), seenAct2: bool(s.seenAct2), seenAct3: bool(s.seenAct3), practiceDone: bool(s.practiceDone), respecNotice: bool(s.respecNotice),
    balance: int(s.balance, 1, 1, 99),
    region: int(s.region, 0, 0, 2),
    ...(s.seenAbilities !== undefined ? { seenAbilities: int(s.seenAbilities, 0, 0, 99) } : {}),
    newItems: int(s.newItems, 0, 0, 99),
  };
  return out;
}
