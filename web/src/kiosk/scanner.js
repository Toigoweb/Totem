// Codici QR per documenti, sezioni e sottocartelle, più ascolto per lettori barcode/QR USB
// in emulazione tastiera collegati al totem.
//
// Il token usa solo "TQ" seguito da cifre esadecimali (0-9a-f): resta identico su qualunque
// layout tastiera (IT, US, DE…) anche quando il lettore USB altera ":", "/", "?" o "=".
import { S } from '../strings.js';

const enc = new TextEncoder();
const dec = new TextDecoder();

function toHex(str) {
  return Array.from(enc.encode(str), (b) => b.toString(16).padStart(2, '0')).join('');
}

function fromHex(hex) {
  if (!hex || hex.length % 2 !== 0) return null;
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    const v = parseInt(hex.slice(i, i + 2), 16);
    if (Number.isNaN(v)) return null;
    bytes[i / 2] = v;
  }
  try {
    return dec.decode(bytes);
  } catch {
    return null;
  }
}

/**
 * Codifica una destinazione ({ kind: 'doc', id } oppure { kind: 'sec', id, folder })
 * in un token alfanumerico "TQ<hex>".
 */
export function encodeQrTarget(target) {
  if (!target || !target.id) return '';
  const raw = target.kind === 'sec' ? `s:${target.id}:${target.folder || ''}` : `d:${target.id}`;
  return 'TQ' + toHex(raw);
}

export function buildQrUrl(origin, target) {
  const base = String(origin || '').replace(/\/+$/, '');
  return `${base}/?apri=${encodeQrTarget(target)}`;
}

function parseDecodedPayload(str) {
  if (!str) return null;
  if (str.startsWith('d:') && str.length > 2) return { kind: 'doc', id: str.slice(2) };
  if (str.startsWith('s:') && str.length > 2) {
    const rest = str.slice(2);
    const k = rest.indexOf(':');
    if (k < 0) return { kind: 'sec', id: rest, folder: '' };
    return { kind: 'sec', id: rest.slice(0, k), folder: rest.slice(k + 1) };
  }
  return null;
}

/**
 * Estrae una destinazione da qualunque stringa letta da URL o pistola barcode USB,
 * anche se la punteggiatura dell'URL è stata alterata dal layout tastiera.
 */
export function decodeQrInput(input) {
  const s = String(input || '').trim();
  if (!s) return null;
  const m = /TQ([0-9a-fA-F]{4,800})/.exec(s);
  if (m) {
    const p = parseDecodedPayload(fromHex(m[1]));
    if (p) return p;
  }
  const direct = parseDecodedPayload(s);
  if (direct) return direct;
  return null;
}

/** Apre sul totem il documento o la sezione indicati dal codice QR (100% offline). */
export function openQrTarget(target, state, navigate, notify) {
  if (!target || !state) return false;
  if (target.kind === 'doc') {
    const doc = (state.docs || []).find((d) => d.id === target.id && d.available);
    if (!doc) {
      notify && notify(S.qrNotFound);
      return false;
    }
    navigate('reader', { id: doc.id });
    return true;
  }
  if (target.kind === 'sec') {
    const sec = (state.sections || []).find((x) => x.id === target.id);
    if (!sec) {
      notify && notify(S.qrNotFound);
      return false;
    }
    navigate('section', { id: sec.id, initialFolder: target.folder || '' });
    return true;
  }
  return false;
}

const MAX_KEY_GAP_MS = 120;

/**
 * Intercetta le raffiche veloci di tasti tipiche dei lettori barcode/QR USB (HID)
 * terminate da Invio, senza interferire con i campi di testo o la manutenzione.
 */
export function installBarcodeScanner({ getState, navigate, notify, win = window }) {
  let buf = '';
  let lastAt = 0;

  const onKeyDown = (e) => {
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const s = getState();
    if (!s.paired || s.maint || s.emergency || s.route.name === 'pin' || s.route.name === 'wizard') return;

    const now = Date.now();
    if (now - lastAt > MAX_KEY_GAP_MS) buf = '';
    lastAt = now;

    if (e.key === 'Enter') {
      if (buf.length >= 6) {
        const target = decodeQrInput(buf);
        buf = '';
        if (target) {
          e.preventDefault();
          openQrTarget(target, s, navigate, notify);
        }
      } else {
        buf = '';
      }
      return;
    }
    if (e.key && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      buf = (buf + e.key).slice(-900);
    }
  };

  win.addEventListener('keydown', onKeyDown);
  return () => win.removeEventListener('keydown', onKeyDown);
}
