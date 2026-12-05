// Invio e coda offline per le segnalazioni anonime di pericoli e quasi incidenti dal totem.
// Se il server non risponde quando l'operatore invia, la segnalazione resta in IndexedDB
// e parte da sola appena torna la rete.

const META_KEY = 'pendingReports';
const MAX_QUEUED = 50;

function makeClientId() {
  const bytes = new Uint8Array(12);
  if (globalThis.crypto && crypto.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return 'rq_' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function sendOne(item, doFetch) {
  const r = await doFetch('/api/safety/reports', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(item),
  });
  return r.status;
}

/**
 * Invia una segnalazione al server; se manca la rete l'accoda in IndexedDB.
 * @returns {Promise<'sent'|'queued'|'invalid'>}
 */
export async function submitSafetyReport(db, payload, doFetch = globalThis.fetch.bind(globalThis)) {
  const item = {
    clientId: payload.clientId || makeClientId(),
    mappa: payload.mappa,
    x: payload.x,
    y: payload.y,
    data: payload.data || '',
    categoria: payload.categoria,
    nota: String(payload.nota || '').trim().slice(0, 200),
  };
  try {
    const status = await sendOne(item, doFetch);
    if (status >= 200 && status < 300) return 'sent';
    if (status >= 400 && status < 500 && status !== 408 && status !== 429) return 'invalid';
  } catch {
    // offline: si accoda in locale
  }
  const queue = ((await db.getMeta(META_KEY)) || []).slice(-MAX_QUEUED + 1);
  queue.push(item);
  await db.setMeta(META_KEY, queue);
  return 'queued';
}

/** Svuota le segnalazioni in attesa in IndexedDB; lascia in coda quelle fallite per rete. */
export async function flushPendingReports(db, doFetch = globalThis.fetch.bind(globalThis)) {
  const queue = (await db.getMeta(META_KEY)) || [];
  if (!queue.length) return 0;
  const rest = [];
  let sent = 0;
  for (let i = 0; i < queue.length; i++) {
    try {
      const status = await sendOne(queue[i], doFetch);
      if (status >= 200 && status < 300) sent++;
      else if (status >= 500 || status === 408 || status === 429) rest.push(queue[i]);
      // gli errori 4xx definitivi (es. planimetria eliminata) non si ritentano all'infinito
    } catch {
      rest.push(...queue.slice(i));
      break;
    }
  }
  await db.setMeta(META_KEY, rest);
  return sent;
}
