// Question generation with Leitner-style spaced repetition.
import { activeItems } from './state.js';
import { shuffle, answersMatch } from './util.js';
import { cleanLine, isGenericTerm, isBoilerplate } from './decks.js';
import { isAiReady } from './ai.js';

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
/**
 * The difficulty ladder. A card climbs one box per correct answer, but only once its wait is over:
 * box 1 after the first right answer, box 2 after 10 minutes, box 3 after an hour, box 4 after a day…
 * Right answers before the wait is up still earn XP, they just don't move the card.
 * Box 0 = pick the definition, box 1+ = read the definition and pick the term. Box 4+ = mastered.
 */
export const INTERVALS = [0, 10 * MIN, HOUR, DAY, 3 * DAY, 7 * DAY, 14 * DAY];
/** Exam cram: the same ladder with short waits, so a card can be mastered in one sitting. */
export const CRAM_INTERVALS = [0, 2 * MIN, 10 * MIN, 30 * MIN, 3 * HOUR, DAY, 3 * DAY];
export const intervalsFor = (save) => (save.pace === 'long' ? INTERVALS : CRAM_INTERVALS);
/** ★ progress toward mastery, shown on each question. */
const stars = (box) => '★'.repeat(Math.min(MASTERED, box)) + '☆'.repeat(Math.max(0, MASTERED - box));
export const MASTERED = 4;
const isDue = (s, now) => !!s && s.box > 0 && now >= (s.due || 0);

/** Remembers recent questions across battles so the same few don't loop. */
export function noteAsked(save, itemId, poolSize) {
  const keep = Math.max(1, Math.min(60, Math.floor(poolSize * 0.7)));
  const r = (save.recentQ ||= []).filter((id) => id !== itemId);
  r.push(itemId);
  save.recentQ = r.slice(-keep);
}

const any = (list, n = list.length) => list[Math.floor(Math.random() * Math.min(n, list.length))];

/**
 * What comes next. Roughly: 15% a card you missed (never one from the last 20 questions), 35% a card whose
 * wait is over, and the rest cards you haven't seen yet, so you keep meeting new material. Within each
 * group the pick is random, so the same few cards don't cycle. Cards still waiting only come back early
 * when there's nothing new or due.
 */
export function pickWeighted(save, items, recent = []) {
  const now = Date.now();
  const st = (i) => save.cardStats[i.id];
  const window = Math.min(20, Math.max(1, Math.floor(items.length * 0.6)));
  const avoid = new Set([...(save.recentQ || []).slice(-window), ...recent]);
  let pool = items.filter((i) => !avoid.has(i.id));
  if (!pool.length) pool = items.filter((i) => !recent.includes(i.id));
  if (!pool.length) pool = items;
  const missed = pool.filter((i) => st(i)?.seen && st(i).box === 0);
  const due = pool.filter((i) => isDue(st(i), now));
  const fresh = pool.filter((i) => !st(i)?.seen);
  const r = Math.random();
  if (missed.length && r < 0.15) return any(missed);
  if (due.length && r < 0.5) return any(due);
  if (fresh.length) return any(fresh);
  if (due.length) return any(due);
  if (missed.length) return any(missed);
  const waiting = [...pool].sort((a, b) => (st(a)?.due || 0) - (st(b)?.due || 0));
  return any(waiting, Math.max(5, Math.floor(waiting.length / 4)));
}

/** How many cards can actually show up in battle right now. */
export function playablePoolSize(save) {
  return questionItems(save).length;
}

const MAX_PROMPT = 140; // characters shown for a question
const MAX_CHOICE = 70; // characters per answer button
const MAX_DEF_CHOICE = 120; // definitions as answers get a bit more room (shown one per row)

/** Shortens text to its first sentence, or to a word boundary with an ellipsis. */
export function shorten(text, max) {
  const t = String(text).replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const sentence = t.match(/^.{20,}?[.;!?](?=\s|$)/)?.[0];
  if (sentence && sentence.length <= max) return sentence;
  return t.slice(0, max).replace(/[\s,;:]+\S*$/, '') + '…';
}

/**
 * Turns a definition into one clean sentence: no bullet marks or trailing ;:, , starts with a
 * capital and ends with a period. Long text is cut at a sentence, then a clause, boundary.
 */
export function asSentence(text, max = MAX_DEF_CHOICE) {
  let t = fixDangling(cleanLine(text)).replace(/\s+/g, ' ').trim();
  if (!t) return t;
  if (t.length > max) {
    // Never cut mid-sentence: drop parenthetical asides, then keep the whole first sentence.
    const noParens = t.replace(/\s*\([^)]*\)/g, '').trim();
    if (noParens.length >= 15) t = noParens;
    const first = t.match(/^.{15,}?[.!?](?=\s|$)/)?.[0];
    if (first) t = first;
    else if (t.length > max * 2) {
      // one very long sentence: end it at a semicolon or dash clause, which stands on its own
      const cut = Math.max(t.lastIndexOf('; ', max * 1.5), t.lastIndexOf(' — ', max * 1.5));
      if (cut > 20) t = t.slice(0, cut);
    }
  }
  t = t.replace(/\s*[;:,–—-]+$/, '');
  t = t.charAt(0).toUpperCase() + t.slice(1);
  if (!/[.!?]$/.test(t)) t += '.';
  return t;
}

/** Removes an unclosed "(…" tail, e.g. "into plaintext (also". */
function fixDangling(t) {
  const open = t.lastIndexOf('('), close = t.lastIndexOf(')');
  if (open > close) t = t.slice(0, open).trim();
  return t.replace(/\s*[;:,–—-]+$/, '');
}

/** A definition that stops mid-thought ("…and", "…of the", unclosed bracket) can't be a fair answer. */
export function looksIncomplete(def) {
  const t = fixDangling(cleanLine(def)).replace(/[.;:,\s]+$/, '');
  if (t.split(/\s+/).length < 3) return true;
  return /\b(and|or|of|the|to|a|an|with|for|in|on|by|as|also|such|is|are|that|which|from|into|between|than|e\.g|i\.e|aka)$/i.test(t);
}

const reEsc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Words too common to hide when they're part of a longer term.
const COMMON = new Set('about after against among based between could every other their there these those under using where which while would should system systems process method methods control controls information software security network networks attack attacks access level levels model models type types data first second third'.split(' '));

/** Regex sources for a term: the whole phrase, its parts in parentheses, and stems of its key words. */
function termPatterns(term, light = false) {
  const t = cleanLine(term);
  const phrases = new Set([t, t.replace(/\s*\([^)]*\)/g, '').trim()]);
  for (const m of t.matchAll(/\(([^)]+)\)/g)) phrases.add(m[1].trim());
  const pats = [...phrases].filter((v) => v.length >= 2).sort((a, b) => b.length - a.length).map((v) => `${reEsc(v)}(?:e?s)?`);
  // key words: "Heterogeneity in defense in depth" -> heterogeneity, defense, depth (matched by stem: heterogene*)
  const words = t.replace(/\([^)]*\)/g, ' ').split(/[^A-Za-z0-9-]+/).filter((w) => w.length >= 5 && !COMMON.has(w.toLowerCase()));
  if (phrases.size && t.split(/\s+/).length > 1) for (const w of words) {
    // full mode hides word stems (encryption -> encrypt, encrypted); light mode hides only the whole key word
    pats.push(light ? `${reEsc(w)}(?:e?s)?` : `${reEsc(w.slice(0, Math.max(5, w.length - 3)))}[A-Za-z-]*`);
  }
  // single-word terms also match their own inflections (hashing -> hash, hashes)
  if (t.split(/\s+/).length === 1 && t.length >= 6) pats.push(`${reEsc(t.slice(0, Math.max(4, t.length - 3)))}[A-Za-z-]*`);
  return pats;
}

/**
 * Hides a term inside its own definition so the answer doesn't give itself away:
 * "Hashing is a one-way function…" -> "A one-way function…";
 * "Heterogeneity means using…" -> "Using…"; other mentions become "____".
 */
const SMALL = '(?:of|and|the|for|to|in|on|a|an|&|over|with)';
/**
 * Acronym <-> expansion: "HSSI" also hides "High Speed Serial Interface", and
 * "High Speed Serial Interface" also hides "HSSI". Returns case-sensitive regex sources.
 */
function acronymPatterns(term) {
  const t = cleanLine(term), out = [];
  const parts = new Set([t, t.replace(/\s*\([^)]*\)/g, '').trim()]);
  for (const m of t.matchAll(/\(([^)]+)\)/g)) parts.add(m[1].trim());
  for (const p of parts) {
    // an acronym -> its spelled-out words, each starting with the next letter (capitalised), small words allowed between
    const ac = p.replace(/[^A-Za-z]/g, '');
    if (/^[A-Z][A-Za-z]{1,7}$/.test(p.replace(/[-/&]/g, '')) && (p.match(/[A-Z]/g) || []).length >= Math.max(2, ac.length - 1)) {
      const letters = ac.split('').filter((c) => /[A-Z]/.test(c));
      if (letters.length >= 2) out.push(letters.map((c) => `${c}[A-Za-z0-9]*`).join(`(?:[\\s-]+${SMALL})?[\\s/-]+`));
    }
    // spelled-out words -> their acronym
    const words = p.split(/[\s/-]+/).filter((w) => /^[A-Za-z]/.test(w) && !new RegExp(`^${SMALL}$`, 'i').test(w));
    if (words.length >= 2) {
      const acr = words.map((w) => w[0].toUpperCase()).join('');
      if (acr.length >= 3) out.push(`${acr}s?`);
    }
  }
  return out;
}

export function maskTerm(def, term, light = false) {
  let d = cleanLine(def);
  const pats = termPatterns(term, light);
  if (!pats.length) return d;
  const acro = acronymPatterns(term);
  const alt = [...pats, ...acro].join('|');
  // Drop a leading "<term words…> is / are / means / refers to / describes / :" so the sentence starts with what it is.
  const lead = new RegExp(`^(?:(?:the|an?|this|these)\\s+)?(?:\\S+\\s+){0,4}?(?:${alt})(?:\\s*\\([^)]*\\))?(?:\\s+\\S+){0,3}?\\s*(?:is|are|was|were|means|refers to|describes|involves|occurs when|:|–|—)\\s+`, 'i');
  const m = d.match(lead);
  if (m && m[0].split(/\s+/).length <= 9) d = d.slice(m[0].length);
  // "A firewall filters…" -> "Filters…" (the term is the subject of a verb)
  else d = d.replace(new RegExp(`^(?:(?:the|an?|this)\\s+)?(?:${alt})\\s+(?!(?:that|which|who|whose|where|in|of|for|with|to|and|or|as|by|on|at|from|is|are)\\b)(?=[a-z]+\\b)`, 'i'), '');
  d = d.replace(new RegExp(`(^|[^A-Za-z0-9])(?:${pats.join('|')})(?=$|[^A-Za-z0-9])`, 'gi'), '$1____');
  if (acro.length) d = d.replace(new RegExp(`(^|[^A-Za-z0-9])(?:${acro.join('|')})(?=$|[^A-Za-z0-9])`, 'g'), '$1____');
  d = d.replace(/_{2,}(?:[\s-]+(?:of|the|and|an?)?\s*_{2,})+/gi, '____'); // "____ ____" -> one blank
  d = d.replace(/\s*\(\s*_{2,}\s*\)/g, '').replace(/^(?:also |often )?(?:called|known as) _{2,},?\s*/i, ''); // drop "(____)" asides
  return d.charAt(0).toUpperCase() + d.slice(1);
}

/**
 * Builds one short multiple-choice question from the save's active decks.
 * Returns { itemId, mode, prompt, ask, choices, correct, answerText, explain } or null if no material.
 */
// Category labels that turn up as "terms" when slides are guessed at, e.g. "Other: avalanches, fires, floods".
const LABEL_WORDS = new Set(('other others misc miscellaneous general types type kinds kind natural human manmade man-made environmental ' +
  'technical physical logical administrative internal external examples example causes effects benefits advantages disadvantages pros cons ' +
  'risks threats controls steps phases stages goals purpose notes terms categories category factors components elements features ' +
  'characteristics methods approaches options considerations requirements issues problems solutions tips facts details results ' +
  'cost costs impact impacts process processes tools uses use cases scope background history today summary goal goals objective objectives ' +
  'role roles responsibility responsibilities definition description key important note reason reasons purpose result outcome').split(' '));

/** Stricter checks for cards that weren't written by Claude (guessed from slide bullets). */
export function guessedCardOk(term, def) {
  const t = term.toLowerCase().replace(/[^a-z\s-]/g, '').trim();
  if (LABEL_WORDS.has(t)) return false;
  if (/^(types?|kinds?|examples?|other|categories|list|forms?) (of|for)\b/.test(t) || /^other\b/.test(t)) return false;
  const d = cleanLine(def);
  const words = d.split(/\s+/).length;
  if (words < 5) return false; // "Portion of asset damaged."
  if (/^(for|e\.g\.?|eg|ex\.?|example|such as|i\.e\.?|see)\b/i.test(d)) return false; // "For theft, EF = 100%"
  if (words < 6) return false;
  if (/[=<>≤≥%]/.test(d)) return false; // formulas and figures
  if (/;/.test(d)) return false; // several bullet points glued together
  if ((d.match(/,/g) || []).length >= 2) return false; // lists of examples
  if (/\(or\b|\betc\b|\.\.\.|…/i.test(d)) return false;
  return true;
}

/** Cards that can make a fair question. Catches junk from older imports (generic slide titles, fragments). */
export function usableItem(it) {
  if (it.kind === 'mcq') {
    if (!(it.choices?.length >= 2 && String(it.q).trim().length > 5)) return false;
    // a question that contains its own answer gives itself away
    const ans = cleanLine(it.choices[it.answer] || '').toLowerCase();
    return !(ans.length >= 4 && String(it.q).toLowerCase().includes(ans));
  }
  const term = cleanLine(it.term), def = cleanLine(it.def);
  if (!term || !def || isGenericTerm(term) || isBoilerplate(term)) return false;
  // footers are short lines; a real definition may mention copyright or proprietary data
  if (isGenericTerm(def) || (isBoilerplate(def) && def.split(/\s+/).length < 8) || looksIncomplete(def)) return false;
  // Never show glued-together bullet points or trailing "…" as an answer, whatever deck it's from.
  if ((def.match(/;/g) || []).length >= 2 || /[.:];|\.{3,}|…/.test(def)) return false;
  if (term.length > 80 || def.length < 10 || def.split(/\s+/).length < 3) return false;
  // Once the term is hidden, what's left has to still say something on its own.
  return answerFor(def, term) !== null;
}

/**
 * The answer text for a card with its term hidden, or null if it can't be done cleanly.
 * Tries hiding the term and its key words first; if that hollows the sentence out, hides just the full term.
 */
export function answerFor(def, term) {
  for (const light of [false, true]) {
    const m = maskTerm(def, term, light);
    if (!revealsTerm(m, term, light) && answerHoldsUp(def, m)) return m;
  }
  return null;
}

const FRAGMENT_START = /^(in|at|on|of|for|by|to|with|from|as|than|and|or|but|also|only|most|more|very|mainly|usually|often|which|that|who|whose|where|when|while)\b/i;
/**
 * A definition with its term hidden must still read as a real answer:
 * "Relational databases are in widest use today" -> "In widest use today" says nothing about what one IS, so the card sits out.
 */
/** True if an answer still names its term, its acronym or its spelled-out form. */
export function revealsTerm(answer, term, light = false) {
  const a = String(answer);
  const pats = termPatterns(term, light), acro = acronymPatterns(term);
  if (pats.length && new RegExp(`(^|[^A-Za-z0-9])(?:${pats.join('|')})(?=$|[^A-Za-z0-9])`, 'i').test(a)) return true;
  if (acro.length && new RegExp(`(^|[^A-Za-z0-9])(?:${acro.join('|')})(?=$|[^A-Za-z0-9])`).test(a)) return true;
  return false;
}

export function answerHoldsUp(def, masked) {
  const words = (t) => t.replace(/_{2,}/g, ' ').split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w));
  const left = words(masked), before = words(cleanLine(def));
  const blanks = (masked.match(/_{2,}/g) || []).length;
  if (blanks > 1) return false;
  if (FRAGMENT_START.test(masked) && /^_/.test(masked) === false && left.length < 4) return false; // "TCP ____ ____ in order to…" is too hollowed out to read
  if (FRAGMENT_START.test(masked.replace(/^_{2,}\s*/, '')) && left.length < 10) return false;
  if (left.length < 3) return false;
  if (blanks && left.length < 5) return false;
  return true;
}

const skel = (t) => String(t).toLowerCase().replace(/[\d\W_]+/g, ' ').trim();

const BY_CLAUDE = /claude|\(ai\)|built-in/i;

/** Slide/PDF decks pulled out without Claude (guesses from bullets) and not yet fixed. */
export function isGuessedDeck(d) {
  if (d.items?.some((it) => it.guessed)) return true; // a merged deck holding cards that still need fixing
  if (d.polished || d.id === 'sample' || BY_CLAUDE.test(d.source || '')) return false;
  return !!d.guessed || /\.(pptx|pdf)\b|files\)|combined/i.test(`${d.source || ''} ${d.name || ''}`);
}

/** Why a battle can't start, if all checked decks still need fixing. */
export function needsFixMessage(save) {
  if (!isAiReady()) return null;
  const active = save.decks.filter((d) => save.activeDeckIds.includes(d.id));
  if (active.length && active.every(isGuessedDeck)) return 'Your checked decks were made without AI and need a quick fix first. Open 📚, then tap Fix with AI on each deck.';
  return null;
}

function questionItems(save) {
  const guessed = new Set(save.decks.filter(isGuessedDeck).map((d) => d.id));
  // In a merged deck only the flagged cards are guesses; the rest play normally.
  const mixed = new Set(save.decks.filter((d) => d.items?.some((it) => it.guessed) && d.items.some((it) => !it.guessed)).map((d) => d.id));
  const someClean = (id) => mixed.has(id);
  const ai = isAiReady();
  const off = save.topicsOff || {};
  const all = activeItems(save).map((it, i) => ({ ...it, idx: i })).filter((it) => !(it.topic && off[it.deckId]?.includes(it.topic)))
    // With Claude available, guessed decks sit out until fixed; without it, only their cleanest cards play.
    .filter((it) => !(it.guessed || (guessed.has(it.deckId) && !someClean(it.deckId))) || !ai)
    .map((it) => (it.kind === 'pair' ? { ...it, term: cleanLine(it.term), def: cleanLine(it.def) } : it))
    .filter((it) => it.kind !== 'pair' || !(it.guessed || guessed.has(it.deckId)) || guessedCardOk(it.term, it.def));
  // Terms that repeat (ignoring numbers) across a deck are running headers, e.g. "Book Title 2e 30", "Book Title 2e 31".
  const counts = new Map();
  for (const it of all) if (it.kind === 'pair') counts.set(skel(it.term), (counts.get(skel(it.term)) || 0) + 1);
  const good = all.filter((it) => usableItem(it) && (it.kind !== 'pair' || counts.get(skel(it.term)) < 3));
  return good;
}

const STOP = new Set('the a an of and or to in on for with by as is are be that which this from its it into at not can than their when what how who'.split(' '));
const keyWords = (t) => new Set(String(t).toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !STOP.has(w)));

/**
 * Wrong answers that are close calls: same chapter first, then cards next to it in the deck and
 * cards that share words with it, so you can't win by ruling out the obviously unrelated ones.
 */
function closeCalls(item, others, n = 3) {
  const mine = keyWords(`${item.term} ${item.def}`);
  const scored = others.map((o) => {
    let sc = Math.random() * 1.5;
    if (item.topic && o.topic === item.topic) sc += 4;
    if (o.deckId === item.deckId) sc += 1;
    const gap = Math.abs((o.idx ?? 0) - (item.idx ?? 0));
    if (o.deckId === item.deckId && gap <= 8) sc += 2 - gap / 8;
    let shared = 0;
    for (const w of keyWords(`${o.term} ${o.def}`)) if (mine.has(w)) shared++;
    sc += Math.min(3, shared);
    return [sc, o];
  }).sort((a, b) => b[0] - a[0]);
  const picks = [], seen = new Set([item.term.toLowerCase(), item.def.toLowerCase()]);
  for (const [, o] of scored.slice(0, 10).sort(() => Math.random() - 0.5).concat(scored.slice(10))) {
    if (seen.has(o.term.toLowerCase()) || seen.has(o.def.toLowerCase())) continue;
    seen.add(o.term.toLowerCase()); seen.add(o.def.toLowerCase());
    picks.push(o);
    if (picks.length === n) break;
  }
  return picks;
}

/** Ways to write a term that count as right: "Crossover Error Rate (CER)" -> also "Crossover Error Rate", "CER". */
export function termVariants(term, extra = []) {
  const t = cleanLine(term);
  const out = new Set([t, t.replace(/\s*\([^)]*\)/g, '').trim()]);
  for (const m of t.matchAll(/\(([^)]+)\)/g)) if (/[A-Za-z]{2,}/.test(m[1]) && !/^\d/.test(m[1])) out.add(m[1].trim());
  for (const e of extra) if (e) out.add(cleanLine(e));
  return [...out].filter((v) => v.length >= 2);
}


const chapterTag = (item, box = 0) => `${item.topic ? ` · ${item.topic.split(' · ')[0]}` : ''} · ${stars(box)}`;

/** opts.boost asks each card that many steps further up its ladder (the Vault uses 1). */
export function makeQuestion(save, recent = [], opts = {}) {
  const items = questionItems(save);
  if (!items.length) return null;
  const item = pickWeighted(save, items, recent);
  noteAsked(save, item.id, items.length);
  const realBox = save.cardStats[item.id]?.box || 0;
  const box = Math.min(6, realBox + (opts.boost || 0));
  const base = { itemId: item.id, topic: item.topic || '', stage: box };

  if (item.kind === 'mcq') {
    const answer = item.choices[item.answer];
    const order = shuffle(item.choices.map((_, i) => i));
    return {
      ...base, mode: 'mc', ask: `Choose the correct answer${chapterTag(item, realBox)}`,
      prompt: shorten(item.q, MAX_PROMPT + 40),
      choices: order.map((i) => shorten(item.choices[i], MAX_CHOICE)),
      correct: order.indexOf(item.answer), answerText: answer, explain: item.explain,
    };
  }

  const others = items.filter((i) => i.kind === 'pair' && i.id !== item.id);
  const clue = asSentence(answerFor(item.def, item.term) ?? maskTerm(item.def, item.term), 400);
  const full = `${item.term}: ${asSentence(item.def, 400)}`;

  // A one-card deck has nothing to choose between, so that card is typed.
  if (others.length === 0) {
    return { ...base, mode: 'type', ask: `Type the term${chapterTag(item, realBox)}`, prompt: shorten(clue, MAX_PROMPT + 80),
      choices: [], correct: -1, answerText: item.term, accept: termVariants(item.term, item.accept), explain: full };
  }

  const picks = closeCalls(item, others);
  const choices = shuffle([item, ...picks]);

  // Reverse: read the definition, pick the term (box 1 and up).
  if (box >= 1) {
    return { ...base, mode: 'mc', ask: `Which term is this?${chapterTag(item, realBox)}`, prompt: shorten(clue, MAX_PROMPT + 80),
      choices: choices.map((c) => shorten(c.term, MAX_CHOICE)), correct: choices.indexOf(item), answerText: item.term, explain: full };
  }

  // Recognize: the term is the question; the answers are definitions.
  return {
    ...base, mode: 'mc', ask: `What does this mean?${chapterTag(item, realBox)}`,
    prompt: item.term,
    choices: choices.map((c) => asSentence(answerFor(c.def, c.term) ?? maskTerm(c.def, c.term))),
    correct: choices.indexOf(item),
    answerText: asSentence(item.def, 400),
    term: item.term,
    explain: '',
  };
}

const digits = (t) => (String(t).match(/\d+/g) || []).join(' ');
/** Typed answers forgive small typos, but never a wrong number ("EAL5" isn't "EAL4"). */
export function checkTyped(question, input) {
  const options = question.accept?.length ? question.accept : [question.answerText];
  return options.some((a) => digits(a.replace(/\([^)]*\)/g, '')) === digits(String(input).replace(/\([^)]*\)/g, '')) && answersMatch(input, a));
}

/** Updates a card after an answer. Returns { promoted, box } so the game can say when a card moved up. */
export function recordAnswer(save, itemId, correct) {
  const now = Date.now();
  const s = save.cardStats[itemId] || { box: 0, seen: 0, correct: 0, last: 0, due: 0 };
  s.seen++;
  s.last = now;
  let promoted = false;
  if (correct) {
    s.correct++;
    if (s.box === 0 || now >= (s.due || 0)) {
      const iv = intervalsFor(save);
      s.box = Math.min(iv.length - 1, s.box + 1);
      s.due = now + iv[s.box];
      promoted = true;
    }
  } else {
    // long-term: back to the start; exam cram: lose two ★ so one slip doesn't wipe a nearly-learned card
    s.box = save.pace === 'long' ? 0 : Math.max(0, s.box - 2);
    s.due = 0;
  }
  save.cardStats[itemId] = s;
  const t = save.totals;
  t.answered++;
  if (correct) {
    t.correct++;
    t.streak = (t.streak || 0) + 1;
    t.bestStreak = Math.max(t.bestStreak, t.streak);
  } else t.streak = 0;
  return { promoted, box: s.box };
}

/** Study Hall self-ratings: "knew it" can only reach the first box; answering in battle proves the rest. */
export function recordSelfRating(save, itemId, knew) {
  const s = save.cardStats[itemId] || { box: 0, seen: 0, correct: 0, last: 0, due: 0 };
  s.seen++;
  s.last = Date.now();
  if (knew) { s.correct++; if (s.box === 0) { s.box = 1; s.due = s.last + intervalsFor(save)[1]; } } else { s.box = 0; s.due = 0; }
  save.cardStats[itemId] = s;
}

/** Items with the worst accuracy that have been seen at least twice. */
export function weakSpots(save, limit = 8) {
  const byId = new Map();
  for (const d of save.decks) for (const it of d.items) byId.set(it.id, it);
  return Object.entries(save.cardStats)
    .filter(([id, s]) => byId.has(id) && s.seen >= 2 && s.correct / s.seen < 0.8)
    .sort((a, b) => a[1].correct / a[1].seen - b[1].correct / b[1].seen)
    .slice(0, limit)
    .map(([id, s]) => ({ item: byId.get(id), acc: Math.round((s.correct / s.seen) * 100), seen: s.seen }));
}

/** Switch study pace; cards already waiting get the new (shorter or longer) wait counted from their last answer. */
export function setPace(save, pace) {
  save.pace = pace === 'long' ? 'long' : 'cram';
  const iv = intervalsFor(save);
  for (const st of Object.values(save.cardStats || {})) if (st.box > 0 && st.last) st.due = st.last + iv[Math.min(st.box, iv.length - 1)];
}
