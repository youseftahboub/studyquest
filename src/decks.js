// Turning study material into deck items.
// Item shapes:
//   { id, kind: 'pair', term, def }
//   { id, kind: 'mcq', q, choices: [..4], answer: index, explain }
import JSZip from 'jszip';
import { uid } from './util.js';

// ------------------------------------------------------------ pasted text

function parseCsvLine(line, sep) {
  const out = [];
  let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

/**
 * Parses Quizlet exports ("term<TAB>definition" per line, Quizlet's default),
 * plus "term - definition", "term: definition", CSV and semicolon-separated rows.
 */
export function parsePairsText(text) {
  let lines = text.replace(/\r/g, '').split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length <= 2 && (text.match(/;/g) || []).length >= 3) {
    lines = text.split(';').map((l) => l.trim()).filter(Boolean);
  }
  const count = (re) => lines.filter((l) => re.test(l)).length;
  const half = Math.max(1, Math.floor(lines.length * 0.5));
  let splitter;
  if (count(/\t/) >= half) splitter = (l) => { const i = l.indexOf('\t'); return [l.slice(0, i), l.slice(i + 1)]; };
  else if (count(/\s[-–—]\s/) >= half) splitter = (l) => { const m = /\s[-–—]\s/.exec(l); return [l.slice(0, m.index), l.slice(m.index + m[0].length)]; };
  else if (count(/:\s/) >= half) splitter = (l) => { const i = l.indexOf(':'); return [l.slice(0, i), l.slice(i + 1)]; };
  else if (count(/,/) >= half) splitter = (l) => { const p = parseCsvLine(l, ','); return [p[0], p.slice(1).join(', ')]; };
  else return [];
  const items = [];
  for (const l of lines) {
    try {
      const [t, d] = splitter(l);
      const term = (t || '').trim(), def = (d || '').trim();
      if (term && def) items.push({ id: uid('i_'), kind: 'pair', term, def });
    } catch {}
  }
  // Drop a CSV header row like "term,definition".
  if (items.length && /^term$/i.test(items[0].term) && /^def/i.test(items[0].def)) items.shift();
  return items;
}

// ----------------------------------------------------------------- PPTX

function xmlParagraphs(xml) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
  const P = 'http://schemas.openxmlformats.org/presentationml/2006/main';
  const shapes = [...doc.getElementsByTagNameNS(P, 'sp')];
  const result = { title: '', lines: [] };
  for (const sp of shapes) {
    const ph = sp.getElementsByTagNameNS(P, 'ph')[0];
    const type = ph?.getAttribute('type') || '';
    if (type === 'sldNum' || type === 'dt' || type === 'ftr') continue;
    const paras = [...sp.getElementsByTagNameNS(A, 'p')]
      .map((p) => [...p.getElementsByTagNameNS(A, 't')].map((t) => t.textContent).join('').trim())
      .filter(Boolean);
    if (!paras.length) continue;
    if ((type === 'title' || type === 'ctrTitle') && !result.title) result.title = paras.join(' ');
    else result.lines.push(...paras);
  }
  // Tables
  for (const tc of doc.getElementsByTagNameNS(A, 'tc')) {
    const t = [...tc.getElementsByTagNameNS(A, 't')].map((x) => x.textContent).join('').trim();
    if (t) result.lines.push(t);
  }
  if (!result.title && result.lines.length) result.title = result.lines.shift();
  return result;
}

/** Reads a .pptx in the browser and returns [{ n, title, lines, notes }]. */
export async function extractPptx(file) {
  const zip = await JSZip.loadAsync(file);
  const slideFiles = Object.keys(zip.files)
    .filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f))
    .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));
  if (!slideFiles.length) throw new Error('No slides found. Is this a .pptx file (not the older .ppt)?');
  const slides = [];
  for (const f of slideFiles) {
    const n = Number(f.match(/slide(\d+)\.xml/)[1]);
    const { title, lines } = xmlParagraphs(await zip.file(f).async('string'));
    let notes = [];
    const nf = zip.file(`ppt/notesSlides/notesSlide${n}.xml`);
    if (nf) notes = xmlParagraphs(await nf.async('string')).lines.filter((l) => !/^\d+$/.test(l));
    slides.push({ n, title, lines, notes });
  }
  return slides;
}

export function slidesToText(slides, label = 'Slide') {
  return slides
    .map((s) => {
      let t = `## ${label} ${s.n}: ${s.title || '(untitled)'}\n` + s.lines.map((l) => `- ${l}`).join('\n');
      if (s.notes.length) t += `\nSpeaker notes: ${s.notes.join(' ')}`;
      return t;
    })
    .join('\n\n');
}

/** Offline fallback: "Term: definition" bullets become pairs; otherwise slide title -> its bullets. */
export function slidesToPairsOffline(slides) {
  const items = [];
  const seen = new Set();
  const add = (term, def) => {
    term = term.trim().replace(/[:\-–—]+$/, '').trim();
    def = def.trim();
    const key = term.toLowerCase();
    if (!term || !def || term.length > 80 || seen.has(key)) return;
    seen.add(key);
    items.push({ id: uid('i_'), kind: 'pair', term, def: def.length > 160 ? def.slice(0, 157).replace(/\s+\S*$/, '') + '…' : def });
  };
  for (const s of slides) {
    let used = false;
    for (const l of s.lines) {
      const m = /^(.{2,60}?)\s*(?::|\s[-–—]\s)\s*(.{8,})$/.exec(l);
      if (m) { add(m[1], m[2]); used = true; }
    }
    const titleSlide = s.n === 1 && !s.isPdf && s.lines.join(' ').length < 80;
    if (!used && !titleSlide && s.title && s.lines.length && !/^(agenda|outline|questions\??|summary|references|thank you)/i.test(s.title)) {
      add(s.title, s.lines.slice(0, 4).join('; '));
    }
  }
  return items;
}

// ------------------------------------------------------------- Claude API

const SYSTEM_PROMPT = `You turn study material into exam practice for a quiz game.
Return ONLY a JSON object, no prose, shaped like:
{"pairs":[{"term":"...","def":"..."}],
 "mcqs":[{"q":"...","choices":["...","...","...","..."],"answer":0,"explain":"..."}]}
Rules:
- KEEP EVERYTHING SHORT. This is a fast-paced game on a phone screen.
- "pairs": key terms, people, acronyms and concepts. "term" is 1-4 words. "def" is at most 15 words and identifies exactly one term.
- "mcqs": exam-style multiple-choice questions testing understanding (not trivia about slide numbers). "q" is at most 15 words. Exactly 4 choices, each 1-6 words, one correct, plausible distractors of similar length. "answer" is the 0-based index of the correct choice. "explain" is one short sentence on why.
- Stick to facts stated or clearly implied by the material. Skip title/agenda/thank-you slides.
- Aim for about 1 pair and 1 mcq per content-rich slide (more for dense material).`;

async function callClaude({ apiKey, model, content, maxTokens = 8000 }) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content }],
    }),
  });
  if (!res.ok) {
    let msg = `${res.status}`;
    try {
      const j = await res.json();
      msg = j?.error?.message || msg;
    } catch {}
    if (res.status === 401) msg = 'The API key was rejected. Check that you copied the whole key (it starts with sk-ant-).';
    if (res.status === 400 && /credit/i.test(msg)) msg = 'Your Anthropic account has no credits yet. Add credits under Billing in the Console.';
    throw new Error(msg);
  }
  const data = await res.json();
  return (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
}

function parseJsonLoose(text) {
  const cleaned = text.replace(/```(?:json)?/g, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end < 0) throw new Error('The AI reply was not JSON.');
  return JSON.parse(cleaned.slice(start, end + 1));
}

function chunkText(text, size = 24000) {
  const parts = text.split(/\n(?=## (?:Slide|Page) )/);
  const chunks = [];
  let cur = '';
  for (const p of parts) {
    if (cur && cur.length + p.length > size) { chunks.push(cur); cur = ''; }
    cur += (cur ? '\n' : '') + p;
  }
  if (cur) chunks.push(cur);
  // Split any single oversized chunk by length.
  return chunks.flatMap((c) => (c.length <= size * 1.5 ? [c] : c.match(new RegExp(`[\\s\\S]{1,${size}}`, 'g'))));
}

/** Sends material (slide text or notes) to Claude and returns deck items. */
export async function aiGenerate({ text, apiKey, model, onProgress }) {
  const chunks = chunkText(text);
  const items = [];
  const seenTerms = new Set();
  for (let i = 0; i < chunks.length; i++) {
    onProgress?.(i, chunks.length);
    const reply = await callClaude({
      apiKey,
      model,
      content: `Study material (part ${i + 1} of ${chunks.length}):\n\n${chunks[i]}`,
    });
    const json = parseJsonLoose(reply);
    for (const p of json.pairs || []) {
      if (!p?.term || !p?.def || seenTerms.has(p.term.toLowerCase())) continue;
      seenTerms.add(p.term.toLowerCase());
      items.push({ id: uid('i_'), kind: 'pair', term: String(p.term), def: String(p.def) });
    }
    for (const m of json.mcqs || []) {
      if (!m?.q || !Array.isArray(m.choices) || m.choices.length < 2) continue;
      const answer = Number(m.answer);
      if (!(answer >= 0 && answer < m.choices.length)) continue;
      items.push({ id: uid('i_'), kind: 'mcq', q: String(m.q), choices: m.choices.map(String), answer, explain: String(m.explain || '') });
    }
  }
  onProgress?.(chunks.length, chunks.length);
  return items;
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

// -------------------------------------------------------------------- PDF

let pdfjsPromise = null;
async function loadPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = (async () => {
      const pdfjs = await import('pdfjs-dist/legacy/build/pdf.min.mjs');
      const { default: PdfWorker } = await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker&inline');
      pdfjs.GlobalWorkerOptions.workerPort = new PdfWorker();
      return pdfjs;
    })();
  }
  return pdfjsPromise;
}

/** Reads a text-based PDF in the browser. Each page becomes a "slide": { n, title, lines, notes }. */
export async function extractPdf(file) {
  const pdfjs = await loadPdfjs();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages = [];
  let chars = 0;
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    const lines = [];
    let cur = '';
    for (const it of content.items) {
      if (typeof it.str !== 'string') continue;
      cur += it.str;
      if (it.hasEOL) { lines.push(cur); cur = ''; }
    }
    if (cur) lines.push(cur);
    const clean = lines.map((l) => l.replace(/\s+/g, ' ').trim()).filter((l) => l && !/^(page\s*)?\d+(\s*(of|\/)\s*\d+)?$/i.test(l));
    chars += clean.join('').length;
    if (clean.length) pages.push({ n, title: clean[0], lines: clean.slice(1), notes: [], isPdf: true });
    page.cleanup();
  }
  const pageCount = doc.numPages;
  await doc.destroy();
  if (chars < 30 * pageCount) {
    throw new Error('This PDF looks like a scan (pictures of pages with no real text), so there is nothing to read. Try the original slides, or a PDF exported from PowerPoint/Word.');
  }
  return { pages, pageCount };
}

// ------------------------------------------------------------- file entry

/** Returns { kind: 'pptx'|'pdf'|'text', slides?, text?, count, unit }. */
export async function readStudyFile(file) {
  let name = file.name.toLowerCase();
  // Sniff the first bytes too, in case the phone passed a file without its usual extension.
  const head = new Uint8Array(await file.slice(0, 5).arrayBuffer());
  const magic = String.fromCharCode(...head);
  if (magic.startsWith('%PDF') && !name.endsWith('.pdf')) name += '.pdf';
  if (magic.startsWith('PK') && !/\.pptx$/.test(name)) {
    if (/\.(docx|xlsx|zip)$/.test(name)) throw new Error('That looks like a Word/Excel/zip file. Use a PowerPoint (.pptx) or PDF.');
    name += '.pptx';
  }
  if (head[0] === 0xd0 && head[1] === 0xcf) throw new Error('This is an old-format Office file (.ppt/.doc). In PowerPoint, use File → Save As → .pptx, or export it as a PDF.');
  if (name.endsWith('.pptx')) {
    const slides = await extractPptx(file);
    return { kind: 'pptx', slides, count: slides.length, unit: 'slide' };
  }
  if (name.endsWith('.pdf') || file.type === 'application/pdf') {
    const { pages, pageCount } = await extractPdf(file);
    return { kind: 'pdf', slides: pages, count: pageCount, unit: 'page' };
  }
  if (name.endsWith('.ppt')) throw new Error('Old .ppt files are not supported. In PowerPoint, use File → Save As → .pptx.');
  if (/\.(txt|csv|tsv|md)$/.test(name)) {
    const text = await file.text();
    return { kind: 'text', text, count: text.split('\n').filter((l) => l.trim()).length, unit: 'line' };
  }
  throw new Error('Not a supported file. Use PowerPoint (.pptx), PDF, or a .txt/.csv list.');
}

/** Text to send to the AI for one file. */
export function fileToText(res) {
  if (res.kind === 'text') return res.text;
  return slidesToText(res.slides, res.kind === 'pdf' ? 'Page' : 'Slide');
}

/** Offline extraction for one file. */
export function fileToItemsOffline(res) {
  if (res.kind === 'text') return parsePairsText(res.text);
  return slidesToPairsOffline(res.slides);
}

/** Merges item lists, dropping repeated terms and questions. */
export function mergeItems(lists) {
  const seen = new Set();
  const out = [];
  for (const list of lists)
    for (const it of list) {
      const key = it.kind === 'pair' ? 'p:' + it.term.toLowerCase().trim() : 'q:' + it.q.toLowerCase().trim();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(it);
    }
  return out;
}
