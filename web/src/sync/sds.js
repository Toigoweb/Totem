// Individua le 16 sezioni standard di una scheda di sicurezza (Reg. CE 1907/2006, all. II)
// ed estrae pittogrammi GHS, parola di avvertimento, frasi H/EUH, numeri CAS, codici UFI e DPI.

const HEADING = /^[\s\d.]*(?:SEZIONE|SECTION|SEZ\.|ABSCHNITT|RUBRIQUE|SECCI[OÓ]N|S\s+E\s+Z\s+I\s+O\s+N\s+E)\s*(\d{1,2})(?![\d.,]*\d)/gim;

// Soglia: con almeno 8 sezioni su 16 il documento si considera una SDS riconosciuta.
export const MIN_SECTIONS = 8;

const GHS_CODES = ['GHS01', 'GHS02', 'GHS03', 'GHS04', 'GHS05', 'GHS06', 'GHS07', 'GHS08', 'GHS09'];

// Mappatura Reg. CLP (CE 1272/2008) dalle frasi H ai pittogrammi GHS, usata anche quando
// nella SDS i rombi sono solo immagini prive di etichetta testuale "GHS0x".
function ghsFromHCode(code) {
  const out = [];
  for (const part of code.split('+')) {
    const m = /^H(\d{3})/.exec(part.trim());
    if (!m) continue;
    const n = Number(m[1]);
    if ((n >= 200 && n <= 205) || n === 240 || n === 241) out.push('GHS01');
    if ((n >= 220 && n <= 228) || n === 230 || n === 231 || n === 241 || n === 242 || (n >= 250 && n <= 252) || n === 260 || n === 261) out.push('GHS02');
    if (n >= 270 && n <= 272) out.push('GHS03');
    if (n === 280 || n === 281) out.push('GHS04');
    if (n === 290 || n === 314 || n === 318) out.push('GHS05');
    if (n === 300 || n === 301 || n === 310 || n === 311 || n === 330 || n === 331) out.push('GHS06');
    if (n === 302 || n === 312 || n === 315 || n === 317 || n === 319 || n === 332 || n === 335 || n === 336) out.push('GHS07');
    if (n === 304 || n === 334 || n === 340 || n === 341 || n === 350 || n === 351 || n === 360 || n === 361 || (n >= 370 && n <= 373)) out.push('GHS08');
    if (n === 400 || n === 410 || n === 411) out.push('GHS09');
  }
  return out;
}

/** Verifica la cifra di controllo ufficiale di un numero CAS (evita falsi positivi con date o codici). */
export function isValidCas(cas) {
  const m = /^(\d{2,7})-(\d{2})-(\d)$/.exec(cas);
  if (!m) return false;
  const digits = m[1] + m[2];
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    sum += (i + 1) * Number(digits[digits.length - 1 - i]);
  }
  return sum % 10 === Number(m[3]);
}

/** Taglia il testo di una singola sezione numerata per non mescolare sezioni diverse. */
function sliceSection(pages, sections, target) {
  const startPage = sections[target];
  if (!startPage) return '';
  let endPage = pages.length;
  for (let n = target + 1; n <= 16; n++) {
    if (sections[n]) {
      endPage = sections[n];
      break;
    }
  }
  const raw = pages.slice(startPage - 1, endPage).join('\n');
  let from = 0;
  let to = raw.length;
  for (const m of raw.matchAll(HEADING)) {
    const num = Number(m[1]);
    if (num === target && from === 0) from = m.index;
    else if (num > target && m.index > from) {
      to = m.index;
      break;
    }
  }
  return raw.slice(from, to);
}

/**
 * Estrae i metadati di sicurezza da una SDS già riconosciuta.
 * @param {string[]} pages
 * @param {Record<number, number>} sections
 */
export function extractSdsMetadata(pages, sections) {
  const sec1 = sliceSection(pages, sections, 1);
  const sec2 = sliceSection(pages, sections, 2);
  const sec3 = sliceSection(pages, sections, 3);
  const sec8 = sliceSection(pages, sections, 8);
  const headText = `${sec1}\n${sec2}\n${sec3}`;

  // codici UFI (formato europeo XXXX-XXXX-XXXX-XXXX)
  const ufiSet = new Set();
  for (const m of headText.matchAll(/\bUFI[\s:.-]*([A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4})\b/gi)) {
    ufiSet.add(m[1].toUpperCase());
  }

  // numeri CAS con verifica checksum (al massimo 12 per mantenere leggero l'indice)
  const casSet = new Set();
  for (const m of headText.matchAll(/\b(\d{2,7}-\d{2}-\d)\b/g)) {
    if (isValidCas(m[1])) {
      casSet.add(m[1]);
      if (casSet.size >= 12) break;
    }
  }

  // frasi H ed EUH della classificazione della sostanza/miscela (Sezione 2, ripiego su 1-3)
  const hSource = sec2 || headText;
  const hSet = new Set();
  const hRe = /\b(EUH\s?\d{3}[A-Za-z]?|H[234]\d{2}[A-Za-z]{0,2}(?:\s*\+\s*H[234]\d{2}[A-Za-z]{0,2})*)\b/g;
  for (const m of hSource.matchAll(hRe)) {
    const norm = m[1].toUpperCase().replace(/\s+/g, '');
    hSet.add(norm);
    if (hSet.size >= 16) break;
  }
  const hCodes = [...hSet].sort();

  // pittogrammi GHS: espliciti nel testo o derivati dalle frasi H (con precedenza CLP art. 26)
  const explicitGhs = new Set();
  for (const m of hSource.matchAll(/\b(GHS0[1-9])\b/gi)) explicitGhs.add(m[1].toUpperCase());
  const ghsSet = new Set(explicitGhs);
  if (ghsSet.size === 0 && hCodes.length > 0) {
    for (const c of hCodes) for (const g of ghsFromHCode(c)) ghsSet.add(g);
    if (ghsSet.has('GHS06')) ghsSet.delete('GHS07');
    if (ghsSet.has('GHS05')) {
      // se GHS07 derivava solo da irritazione cutanea/oculare ed è presente corrosione, prevale GHS05
      const nonIrrit = hCodes.some((c) => /H302|H312|H317|H332|H335|H336/.test(c));
      if (!nonIrrit) ghsSet.delete('GHS07');
    }
    if (ghsSet.has('GHS08') && /H334/.test(hCodes.join(','))) {
      const other7 = hCodes.some((c) => /H302|H312|H315|H319|H332|H336/.test(c));
      if (!other7) ghsSet.delete('GHS07');
    }
  }
  const ghs = GHS_CODES.filter((g) => ghsSet.has(g));

  // parola di avvertimento (Sezione 2)
  let signal = '';
  if (/\b(?:Pericolo|Danger|Gefahr|Peligro)\b/i.test(sec2)) signal = 'pericolo';
  else if (/\b(?:Attenzione|Warning|Achtung|Attention|Atenci[oó]n)\b/i.test(sec2)) signal = 'attenzione';

  // DPI principali dalla Sezione 8 (ignorando righe negative come "non richiesti")
  const ppe = [];
  if (sec8) {
    const posLines = sec8
      .split('\n')
      .filter((ln) => !/\b(?:non\s+(?:richiest\w*|necessari\w*)|nessun[ao]?\s+protezion\w*|not\s+required)\b/i.test(ln))
      .join('\n');
    if (/\b(?:guanti|guanto|EN\s*374|gloves)\b/i.test(posLines)) ppe.push('guanti');
    if (/\b(?:occhiali|visiera|EN\s*166|goggles|safety\s+glasses)\b/i.test(posLines)) ppe.push('occhiali');
    if (/\b(?:maschera|mascherina|semimaschera|autorespiratore|facciale\s+filtrante|FFP[123]|EN\s*149|EN\s*14387|apparecchi\w*\s+di\s+filtrazione|respirator)\b/i.test(posLines)) ppe.push('maschera');
    if (/\b(?:indumenti\s+protettivi|tuta\s+protettiva|grembiule|calzature\s+di\s+sicurezza|protective\s+clothing)\b/i.test(posLines)) ppe.push('tuta');
  }

  return { ghs, signal, hCodes, cas: [...casSet], ufi: [...ufiSet], ppe };
}

/**
 * @param {string[]} pages testo di ogni pagina, con "\n" a fine riga
 * @returns {{recognized: boolean, sections: Record<number, number>, ghs: string[], signal: string, hCodes: string[], cas: string[], ufi: string[], ppe: string[]}}
 */
export function findSdsSections(pages) {
  const perPage = pages.map((text) => {
    const found = new Set();
    for (const m of text.matchAll(HEADING)) {
      const n = Number(m[1]);
      if (n >= 1 && n <= 16) found.add(n);
    }
    return found;
  });
  // una pagina con quasi tutte le intestazioni è un sommario: si ignora, se senza di
  // lei il documento resta riconoscibile
  const toc = new Set(perPage.flatMap((f, i) => (f.size >= 12 ? [i] : [])));
  let r = pick(perPage, toc);
  if (toc.size && Object.keys(r).length < MIN_SECTIONS) r = pick(perPage, new Set());
  const recognized = Object.keys(r).length >= MIN_SECTIONS;
  const sections = recognized ? r : {};
  const meta = recognized ? extractSdsMetadata(pages, sections) : { ghs: [], signal: '', hCodes: [], cas: [], ufi: [], ppe: [] };
  return { recognized, sections, ...meta };
}

function pick(perPage, skip) {
  const sections = {};
  let last = 1;
  for (let n = 1; n <= 16; n++) {
    const i = perPage.findIndex((f, idx) => !skip.has(idx) && idx + 1 >= last && f.has(n));
    if (i >= 0) {
      sections[n] = i + 1;
      last = i + 1;
    }
  }
  return sections;
}

/** Normalizza un record SDS per il salvataggio in IndexedDB. */
export function buildSdsRecord(sha256, a = {}) {
  return {
    sha256,
    numPages: a.numPages || 0,
    recognized: !!a.recognized,
    sections: a.sections || {},
    ghs: Array.isArray(a.ghs) ? a.ghs : [],
    signal: a.signal || '',
    hCodes: Array.isArray(a.hCodes) ? a.hCodes : [],
    cas: Array.isArray(a.cas) ? a.cas : [],
    ufi: Array.isArray(a.ufi) ? a.ufi : [],
    ppe: Array.isArray(a.ppe) ? a.ppe : [],
  };
}

/**
 * Estrae il testo delle pagine con pdf.js. Caricato solo quando serve, nel browser.
 * @param {ArrayBuffer} buf
 * @returns {Promise<{pages: string[], numPages: number}>}
 */
export async function extractPagesText(buf) {
  const { loadPdfjs, PDF_OPTIONS } = await import('../viewer/pdfjs.js');
  const pdfjs = await loadPdfjs();
  const task = pdfjs.getDocument({ data: new Uint8Array(buf.slice(0)), ...PDF_OPTIONS });
  const doc = await task.promise;
  const pages = [];
  try {
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const tc = await page.getTextContent();
      pages.push(tc.items.map((it) => (it.str || '') + (it.hasEOL ? '\n' : ' ')).join(''));
      page.cleanup();
    }
    return { pages, numPages: doc.numPages };
  } finally {
    task.destroy();
  }
}

/** Analizza un PDF: non lancia mai, al peggio restituisce "non riconosciuto". */
export async function analyzePdf(buf, extract = extractPagesText) {
  try {
    const { pages, numPages } = await extract(buf);
    return { numPages, ...findSdsSections(pages) };
  } catch (e) {
    console.warn('analisi SDS non riuscita', e);
    return { numPages: 0, recognized: false, sections: {}, ghs: [], signal: '', hCodes: [], cas: [], ufi: [], ppe: [] };
  }
}
