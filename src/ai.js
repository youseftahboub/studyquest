// AI question maker.
// Inside the Claude app, the game asks Claude through the artifact's built-in `sample` capability
// (no API key needed, and it can look at slide images). Elsewhere (e.g. GitHub Pages) it falls back
// to the game's shared AI (signed-in players; the key stays on the server), or the player's own key.
import { uid } from './util.js';
import { sharedAiReady, invokeSharedAI } from './cloud.js';

const SYSTEM_PROMPT = `You write exam practice for a quiz game, from a student's own course material.
Return ONLY a JSON object, no prose, shaped like:
{"pairs":[{"term":"...","def":"..."}],
 "mcqs":[{"q":"...","choices":["...","...","...","..."],"answer":0,"explain":"..."}]}

What to write:
- "pairs" are the main event: key terms (concepts, acronyms, named attacks, laws, people, models) with a definition. In the game the term is the question and four definitions are the answer choices.
- "mcqs" are extra exam-style questions for ideas that aren't a single term (processes, comparisons, cause and effect).

Quality rules (very important):
- Every question must make sense on its own, without seeing the slides. Never write "according to slide 4" or "which of these is listed".
- Never use a slide heading as a term when it is a generic label ("Examples", "Overview", "Introduction", "Summary", "Key points", "Review", "Agenda", "Objectives"). Teach the content under it instead.
- All 4 choices must be the same kind of thing as the correct answer (all attacks, all protocols, all years, all frameworks…), similar in length and plausible, with exactly one correct.
- Choices are complete ideas, never fragments of a sentence or comma-separated lists copied from a slide.
- Ignore running headers and footers, book and course titles, edition names, author/publisher names, page and slide numbers, and copyright lines. They are never terms, questions, answers or distractors.
- Only use facts stated or clearly shown in the material (text, speaker notes and images). Skip title, agenda and thank-you slides.
- Images: diagrams, charts, tables and screenshots carry real content. Read them and write questions about what they show. Ignore logos and decorative pictures.

Length (it's a fast game on a phone):
- "term": 1-5 words, specific enough to make sense with no slide in front of you. Write "Bluetooth data rate" or "Network switch", never a bare heading like "Data rate", "Goal" or "Other".
- "def": ONE complete sentence of 8-20 words that starts with a capital letter and ends with a period, written in plain language, and identifying exactly one term. NEVER include the term itself, its acronym or its full name in the definition (the term is the question). Example: "A program that looks useful but secretly installs malware on the victim's computer." Never a bullet fragment, a list of examples, or a phrase without a verb.
- "q": at most 15 words. Each choice: 1-6 words. "explain": one short sentence.
- "answer" is the 0-based index of the correct choice.
- Aim for 1-2 pairs and up to 1 mcq per content-rich slide or page.`;

// ------------------------------------------------------------- providers

let samplePromise = null;
/** The artifact runtime's `sample` (ask Claude), or null when not running inside the Claude app. */
export function getBuiltinClaude() {
  if (!samplePromise) {
    const use = typeof window !== 'undefined' && window.claude && window.claude.use;
    samplePromise = use ? Promise.resolve(window.claude.use('sample')).catch(() => null) : Promise.resolve(null);
  }
  return samplePromise;
}

// Known synchronously once checked, so battles can decide whether guessed decks need fixing first.
let aiReadyFlag = false;
export const isAiReady = () => aiReadyFlag;

/** 'builtin' | 'key' | 'gemini' | 'shared' | null */
export async function aiMode(settings) {
  const m = await aiModeInner(settings);
  aiReadyFlag = !!m;
  return m;
}

async function aiModeInner(settings) {
  if (await getBuiltinClaude()) return 'builtin';
  const wantClaude = settings.provider === 'claude';
  if (wantClaude && settings.apiKey) return 'key';
  if (settings.geminiKey) return 'gemini';
  if (settings.apiKey) return 'key';
  if (sharedAiReady()) return 'shared'; // the game's own key, kept on the server: free for signed-in players
  return null;
}

/** The shared AI on the server. Waits out short busy spells; explains daily limits in plain words. */
async function callShared(text, images, system, onWait) {
  const imgs = [];
  for (const img of images) imgs.push({ mime: img.type || 'image/jpeg', data: await blobToBase64(img) });
  for (let attempt = 0; attempt < 4; attempt++) {
    try { return await invokeSharedAI({ system, text, images: imgs }); }
    catch (e) {
      if (e.code === 'daily') throw new Error(`You\u2019ve used today\u2019s ${e.limit || ''} free AI requests. They refill tomorrow, or add your own free Gemini key in \u2699 Settings.`.replace('  ', ' '));
      if (e.code === 'shared_daily') throw new Error('The game\u2019s free AI is used up for today across all players. Try tomorrow, or add your own free Gemini key in \u2699 Settings.');
      if (e.code === 'signin') throw new Error('Sign in on the save screen to use the free AI questions.');
      if (e.code === 'setup') throw new Error('The free AI isn\u2019t switched on yet. Add your own key in \u2699 Settings for now.');
      if (e.code === 'too_big') throw new Error('That part of the file is too large. Try splitting it into smaller files.');
      if (e.code !== 'busy' || attempt === 3) throw new Error(e.code === 'busy' ? 'The free AI is busy. Wait a minute and try again.' : e.message);
      onWait?.(Math.round((e.retryMs || 20000) / 1000));
      await new Promise((r) => setTimeout(r, e.retryMs || 20000));
    }
  }
  throw new Error('The free AI could not answer.');
}

// ------------------------------------------------------------- Google Gemini (free key from AI Studio)

const GEMINI = 'https://generativelanguage.googleapis.com/v1beta';
let geminiModels = null; // ranked list of usable models, best first

/**
 * Google renames its models every few months, so instead of hard-coding one we ask which models this key
 * can use and rank the regular "Flash" models (newest first, Lite last). If the best one is overloaded we
 * fall back down the list.
 */
export async function listGeminiModels(key, { fresh = false } = {}) {
  if (geminiModels && !fresh) return geminiModels;
  const res = await fetch(`${GEMINI}/models?pageSize=200`, { headers: { 'x-goog-api-key': key } });
  if (!res.ok) throw new Error(await geminiError(res));
  const list = ((await res.json()).models || []).filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'));
  const id = (m) => m.name.replace(/^models\//, '');
  const flash = list.filter((m) => /flash/i.test(id(m)) && !/(image|tts|audio|live|embed|vision|native|computer|robotics)/i.test(id(m)));
  const stable = flash.filter((m) => !/(preview|exp|thinking)/i.test(id(m)));
  const pool = stable.length ? stable : flash;
  if (!pool.length) throw new Error('This key has no Gemini Flash model available. Check the key in Google AI Studio.');
  const ver = (m) => parseFloat((/(\d+(?:\.\d+)?)/.exec(id(m)) || [0, 0])[1]);
  pool.sort((a, b) => (/flash-latest$/i.test(id(b)) - /flash-latest$/i.test(id(a))) || (/lite/i.test(id(a)) - /lite/i.test(id(b))) || ver(b) - ver(a));
  geminiModels = pool.slice(0, 5).map((m) => m.name);
  return geminiModels;
}
export const pickGeminiModel = async (key, opts) => (await listGeminiModels(key, opts))[0];

async function geminiError(res) {
  let msg = `Error ${res.status}`, raw = null;
  try { raw = await res.json(); msg = raw?.error?.message || msg; } catch {}
  if (res.status === 400 && /api key/i.test(msg)) return 'Google rejected the key. Copy the whole key again from aistudio.google.com/apikey.';
  if (res.status === 403) return 'This key isn’t allowed to use the Gemini API. Create a new key in Google AI Studio.';
  if (res.status === 503 || res.status === 500 || /high demand|overloaded|unavailable/i.test(msg)) { const e = new Error('BUSY'); throw e; }
  if (res.status === 429) {
    const retry = (raw?.error?.details || []).find((d) => d.retryDelay)?.retryDelay;
    const e = new Error('RATE');
    e.retryMs = retry ? Math.min(65000, parseFloat(retry) * 1000 + 500) : 20000;
    e.daily = /per.?day|daily/i.test(msg);
    throw e;
  }
  return msg;
}

async function callGemini(settings, text, images, system = SYSTEM_PROMPT, onWait) {
  const key = settings.geminiKey;
  const parts = [];
  for (const img of images) parts.push({ inline_data: { mime_type: img.type || 'image/jpeg', data: await blobToBase64(img) } });
  parts.push({ text });
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts }],
    generationConfig: { temperature: 0.4, maxOutputTokens: 8192, responseMimeType: 'application/json' },
  });
  // Try the best model; if Google says it's overloaded, fall back to the next one. Rate limits wait instead.
  let rateWaits = 0, busyRounds = 0;
  for (let guard = 0; guard < 20; guard++) {
    const models = await listGeminiModels(key);
    let allBusy = true;
    for (const model of models) {
      const res = await fetch(`${GEMINI}/${model}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body });
      if (res.ok) {
        const data = await res.json();
        const cand = data.candidates?.[0];
        if (!cand) throw new Error(data.promptFeedback?.blockReason ? `Gemini refused this part (${data.promptFeedback.blockReason}).` : 'Gemini sent back an empty answer.');
        if (model !== models[0]) geminiModels = [model, ...models.filter((m) => m !== model)]; // stick with what works
        lastGeminiModel = model;
        return (cand.content?.parts || []).map((p) => p.text || '').join('');
      }
      if (res.status === 404) { geminiModels = null; allBusy = false; break; } // retired: re-list
      try { throw new Error(await geminiError(res)); }
      catch (e) {
        if (e.message === 'BUSY') continue; // overloaded: try the next model
        if (e.message !== 'RATE') throw e;
        if (e.daily) throw new Error('You’ve used today’s free Gemini questions. Try again tomorrow, or switch to a Claude key in Settings.');
        if (++rateWaits > 3) throw new Error('Gemini’s free limit is busy. Wait a minute and try again.');
        onWait?.(Math.round(e.retryMs / 1000));
        await new Promise((r) => setTimeout(r, e.retryMs)); // free tier allows only a few calls a minute
        allBusy = false;
        break;
      }
    }
    if (allBusy) {
      if (++busyRounds > 2) throw new Error('Google’s AI is very busy right now. Try again in a few minutes.');
      onWait?.(8);
      await new Promise((r) => setTimeout(r, 8000)); // every model overloaded: short pause, then once more
    }
  }
  throw new Error('Gemini could not answer.');
}
let lastGeminiModel = null;

export async function testGeminiKey(key) {
  geminiModels = null;
  await listGeminiModels(key, { fresh: true });
  const out = await callGemini({ geminiKey: key }, 'Reply with {"ok":true}', [], 'You reply with JSON only.');
  if (!/ok/i.test(out)) throw new Error('Gemini answered oddly. Try again.');
  return (lastGeminiModel || '').replace(/^models\//, '');
}

/** One call to whichever AI is set up. */
async function callAI(mode, sample, settings, text, images, system, onWait) {
  if (mode === 'builtin') return callBuiltin(sample, text, images, system);
  if (mode === 'gemini') return callGemini(settings, text, images, system, onWait);
  if (mode === 'shared') return callShared(text, images, system, onWait);
  return callWithKey(settings, text, images, system);
}

async function blobToBase64(blob) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

async function callWithKey({ apiKey, model }, text, images, system = SYSTEM_PROMPT) {
  const content = [];
  for (const img of images) content.push({ type: 'image', source: { type: 'base64', media_type: img.type || 'image/jpeg', data: await blobToBase64(img) } });
  content.push({ type: 'text', text });
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({ model, max_tokens: 8000, system, messages: [{ role: 'user', content }] }),
  });
  if (!res.ok) {
    let msg = `${res.status}`;
    try { msg = (await res.json())?.error?.message || msg; } catch {}
    if (res.status === 401) msg = 'The API key was rejected. Check that you copied the whole key (it starts with sk-ant-).';
    if (res.status === 400 && /credit/i.test(msg)) msg = 'Your Anthropic account has no credits yet. Add credits under Billing in the Console.';
    throw new Error(msg);
  }
  const data = await res.json();
  return (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
}

async function callBuiltin(sample, text, images, system = SYSTEM_PROMPT) {
  const opts = { modelTier: 'default' };
  if (images.length) {
    let allowed = 0;
    try { const lim = await sample.limits?.(); allowed = typeof lim?.images === 'number' ? lim.images : lim?.images ? 20 : 0; } catch {}
    if (allowed) opts.images = images.slice(0, allowed);
  }
  try {
    const res = await sample(`${system}\n\n${text}`, opts);
    return res.text;
  } catch (err) {
    const code = err?.code;
    if (code === 'not_granted') throw new Error('Claude access was declined. Tap the AI button again and allow it to make questions.');
    if (code === 'rate_limited') throw new Error('Claude is busy right now. Wait a minute and try again.');
    throw new Error(err?.message || 'Claude could not answer.');
  }
}

// ------------------------------------------------------------- generation

function parseJsonLoose(text) {
  const cleaned = String(text).replace(/```(?:json)?/g, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end < 0) throw new Error('The AI reply was not in the expected format. Try again.');
  return JSON.parse(cleaned.slice(start, end + 1));
}

/** Groups sections ({ text, images }) into requests of bounded size. */
function batch(sections, maxChars = 18000, maxImages = 6) {
  const out = [];
  let cur = { text: '', images: [] };
  for (const s of sections) {
    const imgs = s.images || [];
    if (cur.text && (cur.text.length + s.text.length > maxChars || cur.images.length + imgs.length > maxImages)) {
      out.push(cur);
      cur = { text: '', images: [] };
    }
    if (s.text.length > maxChars * 1.5) {
      // very long single section (pasted notes): split by length
      for (const piece of s.text.match(new RegExp(`[\\s\\S]{1,${maxChars}}`, 'g'))) out.push({ text: piece, images: [] });
      continue;
    }
    cur.text += (cur.text ? '\n\n' : '') + s.text;
    cur.images.push(...imgs.slice(0, maxImages));
  }
  if (cur.text || cur.images.length) out.push(cur);
  return out;
}

/**
 * Turns study material into deck items.
 * sections: [{ text, images?: Blob[] }]  (one per slide/page, or one for pasted notes)
 */
export async function aiGenerate({ sections, settings, onProgress, onWait }) {
  const mode = await aiMode(settings);
  if (!mode) throw new Error('NO_AI');
  const sample = mode === 'builtin' ? await getBuiltinClaude() : null;
  const groups = batch(sections);
  const items = [];
  const seen = new Set();
  for (let i = 0; i < groups.length; i++) {
    onProgress?.(i, groups.length);
    const g = groups[i];
    const note = g.images.length ? `\n\n(${g.images.length} image${g.images.length > 1 ? 's' : ''} from these slides/pages are attached, in order.)` : '';
    const prompt = `Study material (part ${i + 1} of ${groups.length}):\n\n${g.text}${note}`;
    const reply = await callAI(mode, sample, settings, prompt, g.images, SYSTEM_PROMPT, onWait);
    const json = parseJsonLoose(reply);
    for (const p of json.pairs || []) {
      const term = String(p?.term || '').trim(), def = String(p?.def || '').trim();
      if (!term || !def || seen.has('p:' + term.toLowerCase())) continue;
      seen.add('p:' + term.toLowerCase());
      items.push({ id: uid('i_'), kind: 'pair', term, def });
    }
    for (const m of json.mcqs || []) {
      if (!m?.q || !Array.isArray(m.choices) || m.choices.length < 2) continue;
      const answer = Number(m.answer);
      if (!(answer >= 0 && answer < m.choices.length) || seen.has('q:' + m.q.toLowerCase())) continue;
      seen.add('q:' + m.q.toLowerCase());
      items.push({ id: uid('i_'), kind: 'mcq', q: String(m.q), choices: m.choices.map(String), answer, explain: String(m.explain || '') });
    }
  }
  onProgress?.(groups.length, groups.length);
  return items;
}

const REWRITE_PROMPT = `You repair flashcards for a quiz game. You get a JSON list of {"term","def"} cards that were pulled automatically from a student's slides, so many are broken.
In the game, the TERM is shown as the question ("What does this mean?") and four DEFINITIONS are the answer choices.
For each card return either null or a fixed {"term","def"}:
- Return null when the card isn't a real study term: category labels ("Other", "Natural", "Types", "Examples", "Human"), book titles, page footers, headings, or cards whose meaning you can't tell.
- "term": the concept, 1-6 words, specific enough to make sense with no slide in front of you. Fix vague terms using the definition as context (e.g. "Data rate" with "1Mbit/s – 3Mbit/s" -> "Bluetooth data rate"; "EF" -> "Exposure factor (EF)"). If you can't tell what it refers to, return null.
- "def": ONE complete sentence of 8-20 words, starting with a capital and ending with a period, in plain language, that defines exactly that term without ever naming the term, its acronym or its full name. Never a list of examples, a formula, a fragment, or a sentence missing its subject.
Keep the meaning the course gave it; use the term and the old definition as context.
Return ONLY JSON: {"cards": [ {"term":"...","def":"..."}, null, ... ]} with exactly one entry per input card, in the same order.`;

/** Repairs guessed cards with Claude: fixes terms and definitions, drops junk. Returns the new item list. */
export async function aiRewriteDefs({ items, settings, onProgress, onWait }) {
  const mode = await aiMode(settings);
  if (!mode) throw new Error('NO_AI');
  const sample = mode === 'builtin' ? await getBuiltinClaude() : null;
  const pairs = items.filter((i) => i.kind === 'pair');
  const others = items.filter((i) => i.kind !== 'pair');
  const out = [];
  const size = 30;
  for (let i = 0; i < pairs.length; i += size) {
    onProgress?.(i / size, Math.ceil(pairs.length / size));
    const chunk = pairs.slice(i, i + size);
    const text = JSON.stringify(chunk.map((p) => ({ term: p.term, def: p.def })));
    const reply = await callAI(mode, sample, settings, text, [], REWRITE_PROMPT, onWait);
    const json = parseJsonLoose(reply);
    const cards = json.cards || (json.defs || []).map((d) => (d === null ? null : { def: d }));
    chunk.forEach((p, k) => {
      const c = cards[k];
      if (c === null) return; // junk card
      if (c && typeof c.def === 'string' && c.def.trim()) out.push({ ...p, term: (c.term || p.term).trim(), def: c.def.trim() });
      else out.push(p);
    });
  }
  return [...out, ...others];
}

export async function testApiKey(apiKey, model) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({ model, max_tokens: 5, messages: [{ role: 'user', content: 'Say OK' }] }),
  });
  if (res.ok) return true;
  let msg = `Error ${res.status}`;
  try { msg = (await res.json())?.error?.message || msg; } catch {}
  throw new Error(msg);
}
