// Question generation with Leitner-style spaced repetition.
import { activeItems } from './state.js';
import { shuffle, answersMatch } from './util.js';

function weightOf(save, item, now) {
  const s = save.cardStats[item.id];
  if (!s) return 6; // never seen: high priority
  const box = Math.min(5, s.box);
  let w = Math.pow(6 - box, 2) / 4; // box 0 -> 9, box 5 -> 0.25
  if (now - s.last < 20000) w *= 0.15; // avoid immediate repeats
  return w;
}

function pickWeighted(save, items, recent) {
  const now = Date.now();
  const pool = items.filter((i) => !recent.includes(i.id));
  const list = pool.length ? pool : items;
  const weights = list.map((i) => weightOf(save, i, now));
  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let k = 0; k < list.length; k++) {
    r -= weights[k];
    if (r <= 0) return list[k];
  }
  return list[list.length - 1];
}

/**
 * Builds one question from the save's active decks.
 * Returns { itemId, mode: 'mc'|'type', prompt, ask, choices, correct, answerText, explain } or null if no material.
 */
export function makeQuestion(save, recent = [], { allowTyping = true } = {}) {
  const items = activeItems(save);
  if (!items.length) return null;
  const item = pickWeighted(save, items, recent);

  if (item.kind === 'mcq') {
    const order = shuffle(item.choices.map((_, i) => i));
    return {
      itemId: item.id,
      mode: 'mc',
      ask: 'Choose the correct answer',
      prompt: item.q,
      choices: order.map((i) => item.choices[i]),
      correct: order.indexOf(item.answer),
      answerText: item.choices[item.answer],
      explain: item.explain,
    };
  }

  const others = items.filter((i) => i.kind === 'pair' && i.id !== item.id);
  const sameDeck = others.filter((i) => i.deckId === item.deckId);
  const pool = shuffle(sameDeck.length >= 3 ? sameDeck : others);
  const box = save.cardStats[item.id]?.box || 0;
  const wantType = allowTyping && (box >= 3 ? Math.random() < 0.45 : false);

  if (wantType || pool.length === 0) {
    return {
      itemId: item.id,
      mode: 'type',
      ask: 'Type the term',
      prompt: item.def,
      choices: [],
      correct: -1,
      answerText: item.term,
      explain: `${item.term}: ${item.def}`,
    };
  }

  const defToTerm = Math.random() < 0.55;
  const distractors = [];
  const used = new Set([(defToTerm ? item.term : item.def).toLowerCase()]);
  for (const o of pool) {
    const v = defToTerm ? o.term : o.def;
    if (used.has(v.toLowerCase())) continue;
    used.add(v.toLowerCase());
    distractors.push(v);
    if (distractors.length === 3) break;
  }
  const right = defToTerm ? item.term : item.def;
  const choices = shuffle([right, ...distractors]);
  return {
    itemId: item.id,
    mode: 'mc',
    ask: defToTerm ? 'Which term matches this definition?' : `What does this term mean?`,
    prompt: defToTerm ? item.def : item.term,
    choices,
    correct: choices.indexOf(right),
    answerText: right,
    explain: `${item.term}: ${item.def}`,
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
