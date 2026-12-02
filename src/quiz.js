// Question generation with Leitner-style spaced repetition.
import { activeItems } from './state.js';
import { shuffle, answersMatch } from './util.js';
import { cleanLine, isGenericTerm, isBoilerplate } from './decks.js';
import { isAiReady } from './ai.js';

function weightOf(save, item, now) {
  const s = save.cardStats[item.id];
  if (!s) return 6; // never seen: high priority
  const box = Math.min(5, s.box);
  let w = Math.pow(6 - box, 2) / 4; // box 0 -> 9, box 5 -> 0.25
  // Cards seen in the last few minutes fade back in gradually, so the same few don't loop.
  const age = now - (s.last || 0);
  if (age < 5 * 60000) w *= Math.max(0.05, age / (5 * 60000));
  return w;
}

/** Remembers recent questions across battles. A card sits out until most of the pool has had a turn. */
export function noteAsked(save, itemId, poolSize) {
  const keep = Math.max(1, Math.min(60, Math.floor(poolSize * 0.7)));
  const r = (save.recentQ ||= []).filter((id) => id !== itemId);
  r.push(itemId);
  save.recentQ = r.slice(-keep);
}

export function pickWeighted(save, items, recent = []) {
  const now = Date.now();
  const keep = Math.max(1, Math.floor(items.length * 0.7));
  const avoid = new Set([...(save.recentQ || []).slice(-keep), ...recent]);
  const pool = items.filter((i) => !avoid.has(i.id));
  const list = pool.length ? pool : items.filter((i) => !recent.includes(i.id)).length ? items.filter((i) => !recent.includes(i.id)) : items;
  const weights = list.map((i) => weightOf(save, i, now));
  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let k = 0; k < list.length; k++) {
    r -= weights[k];
    if (r <= 0) return list[k];
  }
  return list[list.length - 1];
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
function termPatterns(term) {
  const t = cleanLine(term);
  const phrases = new Set([t, t.replace(/\s*\([^)]*\)/g, '').trim()]);
  for (const m of t.matchAll(/\(([^)]+)\)/g)) phrases.add(m[1].trim());
  const pats = [...phrases].filter((v) => v.length >= 2).sort((a, b) => b.length - a.length).map((v) => `${reEsc(v)}(?:e?s)?`);
  // key words: "Heterogeneity in defense in depth" -> heterogeneity, defense, depth (matched by stem: heterogene*)
  const words = t.replace(/\([^)]*\)/g, ' ').split(/[^A-Za-z0-9-]+/).filter((w) => w.length >= 5 && !COMMON.has(w.toLowerCase()));
  if (phrases.size && t.split(/\s+/).length > 1) for (const w of words) pats.push(`${reEsc(w.slice(0, Math.max(5, w.length - 3)))}[A-Za-z-]*`);
  // single-word terms also match their own inflections (hashing -> hash, hashes)
  if (t.split(/\s+/).length === 1 && t.length >= 6) pats.push(`${reEsc(t.slice(0, Math.max(4, t.length - 3)))}[A-Za-z-]*`);
  return pats;
}

/**
 * Hides a term inside its own definition so the answer doesn't give itself away:
 * "Hashing is a one-way function…" -> "A one-way function…";
 * "Heterogeneity means using…" -> "Using…"; other mentions become "____".
 */
export function maskTerm(def, term) {
  let d = cleanLine(def);
  const pats = termPatterns(term);
  if (!pats.length) return d;
  const alt = pats.join('|');
  // Drop a leading "<term words…> is / are / means / refers to / describes / :" so the sentence starts with what it is.
  const lead = new RegExp(`^(?:(?:the|an?|this|these)\\s+)?(?:\\S+\\s+){0,4}?(?:${alt})(?:\\s*\\([^)]*\\))?(?:\\s+\\S+){0,3}?\\s*(?:is|are|was|were|means|refers to|describes|involves|occurs when|:|–|—)\\s+`, 'i');
  const m = d.match(lead);
  if (m && m[0].split(/\s+/).length <= 9) d = d.slice(m[0].length);
  // "A firewall filters…" -> "Filters…" (the term is the subject of a verb)
  else d = d.replace(new RegExp(`^(?:(?:the|an?|this)\\s+)?(?:${alt})\\s+(?=[a-z]+s\\b)`, 'i'), '');
  d = d.replace(new RegExp(`(^|[^A-Za-z0-9])(?:${alt})(?=$|[^A-Za-z0-9])`, 'gi'), '$1____');
  d = d.replace(/_{2,}(?:[\s-]+(?:of|the|and|an?)?\s*_{2,})+/gi, '____'); // "____ ____" -> one blank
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
  if (isGenericTerm(def) || isBoilerplate(def) || looksIncomplete(def)) return false;
  // Never show glued-together bullet points or trailing "…" as an answer, whatever deck it's from.
  if ((def.match(/;/g) || []).length >= 2 || /[.:];|\.{3,}|…/.test(def)) return false;
  if (term.length > 80 || def.length < 10 || def.split(/\s+/).length < 3) return false;
  // Once the term is hidden, what's left has to still say something on its own.
  return answerHoldsUp(def, maskTerm(def, term));
}

const FRAGMENT_START = /^(in|at|on|of|for|by|to|with|from|as|than|and|or|but|also|only|most|more|very|mainly|usually|often|which|that|who|whose|where|when|while)\b/i;
/**
 * A definition with its term hidden must still read as a real answer:
 * "Relational databases are in widest use today" -> "In widest use today" says nothing about what one IS, so the card sits out.
 */
export function answerHoldsUp(def, masked) {
  const words = (t) => t.replace(/_{2,}/g, ' ').split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w));
  const left = words(masked), before = words(cleanLine(def));
  const blanks = (masked.match(/_{2,}/g) || []).length;
  if (blanks > 1) return false; // "TCP ____ ____ in order to…" is too hollowed out to read
  if (FRAGMENT_START.test(masked.replace(/^_{2,}\s*/, '')) && left.length < 10) return false;
  if (left.length < 3) return false;
  // hiding the term ate most of the sentence
  if (before.length - left.length >= 3 && left.length < 6) return false;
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
  if (active.length && active.every(isGuessedDeck)) return 'Your checked decks were made without Claude and need a quick fix first. Open 📚, then tap ✨ Fix with Claude on each deck.';
  return null;
}

function questionItems(save) {
  const guessed = new Set(save.decks.filter(isGuessedDeck).map((d) => d.id));
  // In a merged deck only the flagged cards are guesses; the rest play normally.
  const mixed = new Set(save.decks.filter((d) => d.items?.some((it) => it.guessed) && d.items.some((it) => !it.guessed)).map((d) => d.id));
  const someClean = (id) => mixed.has(id);
  const ai = isAiReady();
  const all = activeItems(save)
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

export function makeQuestion(save, recent = []) {
  const items = questionItems(save);
  if (!items.length) return null;
  const item = pickWeighted(save, items, recent);
  noteAsked(save, item.id, items.length);

  if (item.kind === 'mcq') {
    const order = shuffle(item.choices.map((_, i) => i));
    return {
      itemId: item.id,
      mode: 'mc',
      ask: 'Choose the correct answer',
      prompt: shorten(item.q, MAX_PROMPT + 40),
      choices: order.map((i) => shorten(item.choices[i], MAX_CHOICE)),
      correct: order.indexOf(item.answer),
      answerText: item.choices[item.answer],
      explain: item.explain,
    };
  }

  const others = items.filter((i) => i.kind === 'pair' && i.id !== item.id);
  const sameDeck = others.filter((i) => i.deckId === item.deckId);
  const pool = shuffle(sameDeck.length >= 3 ? sameDeck : others);

  if (pool.length === 0) {
    // A one-card deck has nothing to build wrong answers from.
    return {
      itemId: item.id, mode: 'type', ask: 'Type the term', prompt: shorten(item.def, MAX_PROMPT),
      choices: [], correct: -1, answerText: item.term, explain: `${item.term}: ${item.def}`,
    };
  }

  // The term is the question; the answers are definitions.
  const picks = [];
  const seen = new Set([item.term.toLowerCase(), item.def.toLowerCase()]);
  for (const o of pool) {
    if (seen.has(o.term.toLowerCase()) || seen.has(o.def.toLowerCase())) continue;
    seen.add(o.term.toLowerCase());
    seen.add(o.def.toLowerCase());
    picks.push(o);
    if (picks.length === 3) break;
  }
  const choices = shuffle([item, ...picks]);
  return {
    itemId: item.id,
    mode: 'mc',
    ask: 'What does this mean?',
    prompt: item.term,
    choices: choices.map((c) => asSentence(maskTerm(c.def, c.term))),
    correct: choices.indexOf(item),
    answerText: asSentence(item.def, 400),
    term: item.term,
    explain: '',
  };
}

export function checkTyped(question, input) {
  return answersMatch(input, question.answerText);
}

export function recordAnswer(save, itemId, correct) {
  const s = save.cardStats[itemId] || { box: 0, seen: 0, correct: 0, last: 0 };
  s.seen++;
  s.last = Date.now();
  if (correct) {
    s.correct++;
    s.box = Math.min(6, s.box + 1);
  } else {
    s.box = 0;
  }
  save.cardStats[itemId] = s;
  const t = save.totals;
  t.answered++;
  if (correct) {
    t.correct++;
    t.streak = (t.streak || 0) + 1;
    t.bestStreak = Math.max(t.bestStreak, t.streak);
  } else t.streak = 0;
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
