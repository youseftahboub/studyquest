// Turning study material into deck items.
// Item shapes:
//   { id, kind: 'pair', term, def }
//   { id, kind: 'mcq', q, choices: [..4], answer: index, explain }
import JSZip from 'jszip';
import { uid } from './util.js';
import { cleanDeck } from './sanitize.js';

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
      const term = cleanLine(t || ''), def = cleanLine(d || '');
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

// ----------------------------------------------------------------- images

const IMG_EXT = /\.(png|jpe?g|gif|bmp|webp)$/i;

/** Shrinks an image to at most `max` px on its longest side, as JPEG. Returns null if it can't be decoded or is tiny. */
async function prepImage(blob, max = 1024) {
  try {
    const bmp = await createImageBitmap(blob);
    if (bmp.width < 120 || bmp.height < 80) return null; // icons, bullets, logos
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.82));
  } catch {
    return null;
  }
}

// ----------------------------------------------------------------- PPTX

/** Reads a .pptx in the browser and returns [{ n, title, lines, notes, media: [paths], alts: [] }] plus the zip. */
export async function extractPptx(file) {
  const zip = await JSZip.loadAsync(file);
  const slideFiles = Object.keys(zip.files)
    .filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f))
    .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));
  if (!slideFiles.length) throw new Error('No slides found. Is this a .pptx file (not the older .ppt)?');
  const slides = [];
  const mediaUse = new Map();
  for (const f of slideFiles) {
    const n = Number(f.match(/slide(\d+)\.xml/)[1]);
    const xml = await zip.file(f).async('string');
    const { title, lines } = xmlParagraphs(xml);
    const alts = [...xml.matchAll(/<p:cNvPr[^>]*\sdescr="([^"]{4,})"/g)].map((m) => m[1].replace(/&amp;/g, '&').replace(/&quot;/g, '"'))
      .filter((t) => !/\.(png|jpe?g|gif|bmp|svg|emf|wmf)$/i.test(t.trim()) && !/^(picture|image|graphic|content placeholder)\s*\d*$/i.test(t.trim()));
    let notes = [];
    const nf = zip.file(`ppt/notesSlides/notesSlide${n}.xml`);
    if (nf) notes = xmlParagraphs(await nf.async('string')).lines.filter((l) => !/^\d+$/.test(l));
    const media = [];
    const rels = zip.file(`ppt/slides/_rels/slide${n}.xml.rels`);
    if (rels) {
      const rx = await rels.async('string');
      for (const m of rx.matchAll(/Target="\.\.\/media\/([^"]+)"/g)) {
        const path = `ppt/media/${m[1]}`;
        if (!IMG_EXT.test(path) || media.includes(path)) continue;
        media.push(path);
        mediaUse.set(path, (mediaUse.get(path) || 0) + 1);
      }
    }
    slides.push({ n, title, lines, notes, media, alts });
  }
  // Pictures repeated on many slides are template art (logos, banners): drop them.
  for (const s of slides) s.media = s.media.filter((p) => mediaUse.get(p) <= 2);
  stripBoilerplate(slides);
  return { slides, zip };
}

/** Loads up to `limit` content images for the slides (smallest first are skipped as decoration). */
async function pptxImages(zip, slides, limit = 40) {
  let count = 0;
  for (const s of slides) {
    s.images = [];
    for (const path of s.media) {
      if (count >= limit) break;
      const file = zip.file(path);
      if (!file) continue;
      const raw = await file.async('blob');
      if (raw.size < 6000) continue;
      const img = await prepImage(raw);
      if (img) { s.images.push(img); count++; }
    }
  }
}

export function slidesToText(slides, label = 'Slide') {
  return slides.map((s) => slideText(s, label)).join('\n\n');
}

function slideText(s, label) {
  let t = `## ${label} ${s.n}: ${s.title || '(untitled)'}\n` + s.lines.map((l) => `- ${l}`).join('\n');
  if (s.alts?.length) t += `\nImage descriptions: ${s.alts.join('; ')}`;
  if (s.notes?.length) t += `\nSpeaker notes: ${s.notes.join(' ')}`;
  if (s.images?.length) t += `\n[${s.images.length} image${s.images.length > 1 ? 's' : ''} from this ${label.toLowerCase()} attached]`;
  return t;
}

// ------------------------------------------------------ headers & footers

/** Text with digits, punctuation and spacing removed, for spotting repeated lines. */
const skeleton = (l) => String(l).toLowerCase().replace(/[\d\W_]+/g, ' ').trim();

const BOILER = /(\b\d+(st|nd|rd|th)?\s*ed(ition|\.)?\b|\b\d+e\b|\bedition\b|copyright|©|\(c\)\s*\d{4}|all rights reserved|\bcengage\b|\bpearson\b|mcgraw|wiley|o'reilly|\bslide\s*\d+|\bpage\s*\d+|\bchapter\s*\d+\b|\blecture\s*\d+\b|www\.|https?:\/\/|\.(com|edu|org)\b|\bconfidential\b(?!ity)|\bproprietary\b)/i;

/** True for running headers/footers, book titles, page numbers and similar non-content lines. */
export function isBoilerplate(line) {
  const l = cleanLine(line);
  if (!l) return true;
  if (/^[\d\s./|–-]+$/.test(l)) return true; // just numbers
  if (BOILER.test(l)) return true;
  if (/\s\d{1,3}$/.test(l) && l.split(/\s+/).length >= 3 && /^[A-Z]/.test(l) && !/[.!?]\s*\d+$/.test(l)) return true; // "Book Title 30"
  return false;
}

/** Removes lines that repeat on many slides/pages (running headers/footers) and obvious boilerplate. Mutates slides. */
export function stripBoilerplate(slides) {
  const count = new Map();
  for (const s of slides) {
    const seen = new Set([s.title, ...s.lines].map(skeleton).filter((k) => k.length > 3));
    for (const k of seen) count.set(k, (count.get(k) || 0) + 1);
  }
  const limit = Math.max(3, Math.ceil(slides.length * 0.3));
  const repeated = (l) => (count.get(skeleton(l)) || 0) >= limit;
  for (const s of slides) {
    s.lines = s.lines.filter((l) => !repeated(l) && !isBoilerplate(l));
    if (s.title && (repeated(s.title) || isBoilerplate(s.title))) s.title = s.lines.shift() || '';
    s.title = cleanLine(s.title || '').replace(/\s*\(cont(inued|\.|'d)?\)\s*;?$/i, '');
  }
  return slides;
}

// ------------------------------------------------------------ offline mode

const BULLET = /^[\s•▪▫◦○●■□►▶✔\-–—*·>]+|^\(?\d{1,2}[.)]\s+|^[a-z][.)]\s+/i;
export const cleanLine = (l) => String(l).replace(BULLET, '').replace(/\s+/g, ' ').trim();

const GENERIC = /^(examples?|overview|introduction|intro|summary|conclusions?|agenda|outline|objectives?|learning objectives|goals|review|recap|questions\??|q\s*&\s*a|discussion|references|sources|bibliography|thank you|thanks|key (points|terms|concepts|takeaways)|definitions?|terms|notes|background|continued|cont\.?|part \d+|chapter \d+|lecture \d+|week \d+|module \d+|section \d+|appendix|case study|activity|exercise|homework|lab|today|next time|announcements?|why\??|how\??|what\??)\b[\s:.!?()\d-]*$/i;

export function isGenericTerm(t) {
  const c = cleanLine(t).replace(/[;:,.]+$/, '');
  return !c || GENERIC.test(c) || /\(cont(inued|\.|'d)?\)/i.test(c);
}

const wordCount = (s) => s.split(/\s+/).filter(Boolean).length;

/** Offline fallback: only confident patterns. "Term: definition" / "Term – definition" lines,
 *  or a short specific slide title followed by an explanatory sentence. */
export function slidesToPairsOffline(slides) {
  const items = [];
  const seen = new Set();
  const add = (term, def) => {
    term = cleanLine(term).replace(/[:\-–—]+$/, '').trim();
    def = cleanLine(def);
    const key = term.toLowerCase();
    if (!term || !def || seen.has(key) || isGenericTerm(term) || isBoilerplate(term) || isBoilerplate(def)) return;
    if (wordCount(term) > 6 || term.length > 60 || wordCount(def) < 4) return;
    seen.add(key);
    items.push({ id: uid('i_'), kind: 'pair', term, def: def.length > 160 ? def.slice(0, 157).replace(/\s+\S*$/, '') + '…' : def });
  };
  for (const s of slides) {
    let used = false;
    for (const raw of s.lines) {
      const l = cleanLine(raw);
      const m = /^(.{2,60}?)\s*(?::|\s[-–—]\s|\s=\s)\s*(.{8,})$/.exec(l);
      if (m && !/^https?$/i.test(m[1])) { add(m[1], m[2]); used = true; }
    }
    const titleSlide = s.n === 1 && !s.isPdf && s.lines.join(' ').length < 80;
    const title = cleanLine(s.title || '');
    if (used || titleSlide || !title || isGenericTerm(title) || wordCount(title) > 5) continue;
    // Use the first bullet that reads like an explanation (a real sentence, not a list of names).
    const sentence = s.lines.map(cleanLine).find((l) => wordCount(l) >= 5 && (l.match(/,/g) || []).length < 3);
    if (sentence) add(title, sentence);
  }
  return items;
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

/** PDFs break sentences across lines; glue a line onto the previous one when the sentence clearly continues. */
function joinWrapped(lines) {
  const out = [];
  for (const l of lines) {
    const prev = out[out.length - 1];
    const prevOpen = prev && ((prev.match(/\(/g) || []).length > (prev.match(/\)/g) || []).length);
    const continues = prev && !/[.!?:]$/.test(prev) && !/^[•▪◦●■►\-–*]/.test(l) &&
      (/^[a-z(]/.test(l) || prevOpen || /\b(and|or|of|the|to|a|an|with|for|in|on|by|as|also|is|are|that|which)$/i.test(prev) || /[,;(]$/.test(prev));
    if (continues) out[out.length - 1] = `${prev} ${l}`;
    else out.push(l);
  }
  return out;
}

/** Reads a PDF in the browser. Each page becomes a "slide". Keeps the document open for page images. */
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
    const clean = joinWrapped(lines.map((l) => l.replace(/\s+/g, ' ').trim()).filter((l) => l && !/^(page\s*)?\d+(\s*(of|\/)\s*\d+)?$/i.test(l)));
    const pageChars = clean.join('').length;
    chars += pageChars;
    pages.push({ n, title: clean[0] || '', lines: clean.slice(1), notes: [], isPdf: true, lowText: pageChars < 200 });
    page.cleanup();
  }
  stripBoilerplate(pages);
  return { pages, pageCount: doc.numPages, scanned: chars < 30 * doc.numPages, doc };
}

/** Renders page images for the AI: pages with little text (diagrams, scans) first, up to `limit`. */
async function pdfImages(doc, pages, scanned, limit = 30) {
  const want = scanned ? pages : pages.filter((p) => p.lowText);
  for (const p of want.slice(0, limit)) {
    try {
      const page = await doc.getPage(p.n);
      const vp1 = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: Math.min(2, 1100 / Math.max(vp1.width, vp1.height)) });
      const c = document.createElement('canvas');
      c.width = Math.round(vp.width);
      c.height = Math.round(vp.height);
      await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
      const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.8));
      if (blob) p.images = [blob];
      page.cleanup();
    } catch {}
  }
}

// ------------------------------------------------------------- file entry

/** Returns { kind: 'pptx'|'pdf'|'text', slides?, text?, count, unit, scanned? }. */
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
    const { slides, zip } = await extractPptx(file);
    const pics = slides.reduce((n, s) => n + s.media.length, 0);
    return { kind: 'pptx', slides, zip, count: slides.length, unit: 'slide', pics };
  }
  if (name.endsWith('.pdf') || file.type === 'application/pdf') {
    const { pages, pageCount, scanned, doc } = await extractPdf(file);
    return { kind: 'pdf', slides: pages, doc, count: pageCount, unit: 'page', scanned };
  }
  if (name.endsWith('.ppt')) throw new Error('Old .ppt files are not supported. In PowerPoint, use File → Save As → .pptx.');
  if (name.endsWith('.json') || name.endsWith('.sqdeck')) {
    // a ready-made StudyQuest deck: definitions and written questions, checked like any save
    let raw;
    try { raw = JSON.parse(await file.text()); } catch { throw new Error('That .json file isn\u2019t a StudyQuest deck.'); }
    const deck = cleanDeck(Array.isArray(raw) ? { items: raw } : raw?.deck || raw);
    if (!deck?.items.length) throw new Error('That deck file has no cards in it.');
    for (const it of deck.items) it.id = uid('i');
    return { kind: 'deck', items: deck.items, name: deck.name, count: deck.items.length, unit: 'card' };
  }
  if (/\.(txt|csv|tsv|md)$/.test(name)) {
    const text = await file.text();
    return { kind: 'text', text, count: text.split('\n').filter((l) => l.trim()).length, unit: 'line' };
  }
  throw new Error('Not a supported file. Use PowerPoint (.pptx), PDF, a .txt/.csv list, or a StudyQuest deck (.json).');
}

/** Sections (text + images) to send to the AI for one file. */
export async function fileToSections(res, withImages) {
  if (res.kind === 'text') return [{ text: res.text, images: [] }];
  if (withImages) {
    if (res.kind === 'pptx') await pptxImages(res.zip, res.slides);
    if (res.kind === 'pdf') await pdfImages(res.doc, res.slides, res.scanned);
  }
  const label = res.kind === 'pdf' ? 'Page' : 'Slide';
  return res.slides
    .filter((s) => s.lines.length || s.title || s.images?.length || s.notes?.length)
    .map((s) => ({ text: slideText(s, label), images: withImages ? s.images || [] : [] }));
}

/** Offline extraction for one file. */
export function fileToItemsOffline(res) {
  if (res.kind === 'deck') return res.items;
  if (res.kind === 'text') return parsePairsText(res.text);
  if (res.scanned) throw new Error('This PDF is a scan, so there’s no text to pull out offline. Use AI, which can read the page images.');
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
