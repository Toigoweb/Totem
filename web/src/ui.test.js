import { describe, it, expect } from 'vitest';
import { pillState, recentDocs, activeNotices, browserName, describeView } from './app.js';
import { screensaverMode } from './kiosk/Screensaver.jsx';
import { inWindow, shouldApply } from './kiosk/updates.js';
import { validPath, validUser, checkSource } from './screens/SectionForm.jsx';
import { validFolder } from './screens/Uploads.jsx';
import { filterEvents, countByType, daysWithoutInjury } from './heatmap.js';
import { buildIndex } from './screens/Search.jsx';
import { normalize } from './kiosk/emergency.js';
import { validTabletAddress } from './screens/KioskDevice.jsx';
import { applyKey, loadKeyboardPref, saveKeyboardPref } from './components/TouchKeyboard.jsx';
import { findTextMatches } from './viewer/PdfViewer.jsx';
import { buildQrUrl, decodeQrInput, openQrTarget, installBarcodeScanner } from './kiosk/scanner.js';

const base = { sync: { running: false, progress: null, lastError: null }, deviceError: false, settings: { staleDays: 3 }, meta: { lastSuccess: null, lastError: null } };
const now = new Date('2026-10-24T08:20:00');

describe('pillola di stato', () => {
  it('priorità: in corso, abbinamento, mai, vecchio, offline, ok', () => {
    expect(pillState({ ...base, sync: { running: true, progress: { done: 12, total: 40 } } }, now)).toEqual({ kind: 'syncing', done: 12, total: 40 });
    expect(pillState({ ...base, deviceError: true }, now).kind).toBe('device');
    expect(pillState(base, now).kind).toBe('never');
    expect(pillState({ ...base, meta: { lastSuccess: '2026-10-19T08:15:00' } }, now)).toEqual({ kind: 'stale', days: 5 });
    expect(pillState({ ...base, meta: { lastSuccess: '2026-10-24T08:15:00', lastError: { code: 'offline' } } }, now).kind).toBe('offline');
    expect(pillState({ ...base, meta: { lastSuccess: '2026-10-24T08:15:00' } }, now).kind).toBe('ok');
  });
});

describe('aggiornati di recente', () => {
  const d = (id, first, upd, available = true) => ({ id, firstSeen: first, updated: upd, available });
  it('ultimi 30 giorni, al massimo 8, badge corretti', () => {
    const docs = [
      d('nuovo', '2026-10-20T10:00:00Z', '2026-10-20T10:00:00Z'),
      d('agg', '2025-01-01T00:00:00Z', '2026-10-22T10:00:00Z'),
      d('vecchio', '2025-01-01T00:00:00Z', '2026-08-01T00:00:00Z'),
      d('nonscaricato', '2026-10-23T00:00:00Z', '2026-10-23T00:00:00Z', false),
      ...Array.from({ length: 10 }, (_, i) => d(`x${i}`, '2026-10-01T00:00:00Z', '2026-10-01T00:00:00Z')),
    ];
    const r = recentDocs(docs, 30, now);
    expect(r).toHaveLength(8);
    expect(r[0]).toMatchObject({ id: 'agg', badge: 'updated' });
    expect(r[1]).toMatchObject({ id: 'nuovo', badge: 'new' });
    expect(r.find((x) => x.id === 'vecchio' || x.id === 'nonscaricato')).toBeUndefined();
  });
});

describe('aggiornamenti notturni', () => {
  it('finestra, anche a cavallo della mezzanotte', () => {
    expect(inWindow('02:00-05:00', new Date('2026-10-24T03:00:00'))).toBe(true);
    expect(inWindow('02:00-05:00', new Date('2026-10-24T05:00:00'))).toBe(false);
    expect(inWindow('23:00-01:00', new Date('2026-10-24T00:30:00'))).toBe(true);
    expect(inWindow('bah', new Date())).toBe(false);
  });
  it('mai durante la lettura o con interazioni recenti', () => {
    const t = new Date('2026-10-24T03:00:00');
    const s = { settings: { nightWindow: '02:00-05:00', updateIdleMinutes: 15 }, lastInteraction: t.getTime() - 20 * 60000, route: { name: 'home' }, maint: null, sync: { running: false } };
    expect(shouldApply(s, t)).toBe(true);
    expect(shouldApply({ ...s, route: { name: 'reader' } }, t)).toBe(false);
    expect(shouldApply({ ...s, lastInteraction: t.getTime() - 60000 }, t)).toBe(false);
    expect(shouldApply({ ...s, emergency: { id: 'em_1' } }, t)).toBe(false); // mai durante un'emergenza
    expect(shouldApply(s, new Date('2026-10-24T12:00:00'))).toBe(false);
  });
});

describe('form sezione', () => {
  it('percorso e utente come il server', () => {
    expect(validPath('\\\\srv\\sds')).toBe(true);
    expect(validPath('\\\\srv\\sds\\Sotto cartella\\')).toBe(true);
    for (const bad of ['srv\\sds', '\\\\srv', '//srv/sds', '\\\\srv\\sds\\..\\x', '\\\\srv\\\\sds']) expect(validPath(bad)).toBe(false);
    expect(validUser('AZIENDA\\mario')).toBe(true);
    expect(validUser('mario@azienda.local')).toBe(true);
    expect(validUser('')).toBe(true);
    expect(validUser('a b')).toBe(false);
  });
});

describe('ricerca locale', () => {
  it('prefisso, accenti e sezioni', () => {
    const docs = [
      { id: 's/a', section: 's', title: 'Acetone', folder: 'Solventi', path: 'Solventi/Acetone_rev3.pdf', rev: '3' },
      { id: 's/b', section: 's', title: 'Diluente nitro', folder: '', path: 'Diluente.pdf', rev: '' },
      { id: 'e/c', section: 'e', title: 'Piano di evacuazione', folder: '', path: 'Piano.pdf', rev: '5' },
    ];
    const ix = buildIndex(docs, [{ id: 's', name: 'Schede di sicurezza' }, { id: 'e', name: 'Piani di emergenza' }]);
    expect(ix.search('aceto').map((r) => r.id)).toEqual(['s/a']);
    expect(ix.search('évacuazione').map((r) => r.id)).toEqual(['e/c']);
    expect(ix.search('solventi').map((r) => r.id)).toEqual(['s/a']);
    expect(ix.search('emergenza').map((r) => r.id)).toEqual(['e/c']);
    expect(ix.search('zzz')).toEqual([]);
  });
  it('tastiera a schermo: inserimento, spazio, cancellazione e preferenza', () => {
    let v = '';
    for (const k of ['a', 'c', 'e', 'SPACE', '3']) v = applyKey(v, k);
    expect(v).toBe('ace 3');
    expect(applyKey(v, 'BACKSPACE')).toBe('ace ');
    expect(applyKey(v, 'CLEAR')).toBe('');
    const mem = new Map();
    const st = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, val) => mem.set(k, val) };
    expect(loadKeyboardPref(st)).toBe(null);
    saveKeyboardPref(true, st);
    expect(loadKeyboardPref(st)).toBe('1');
    saveKeyboardPref(false, st);
    expect(loadKeyboardPref(st)).toBe('0');
  });
  it('cerca anche per CAS, UFI, frasi H e nome del pericolo GHS', () => {
    const docs = [
      { id: 's/a', section: 's', sha256: 'sha_a', title: 'Solvente X', folder: '', path: 'Solvente.pdf', rev: '1' },
      { id: 's/b', section: 's', sha256: 'sha_b', title: 'Detergente neutro', folder: '', path: 'Detergente.pdf', rev: '1' },
    ];
    const sdsBySha = {
      sha_a: { ghs: ['GHS02', 'GHS05'], hCodes: ['H225', 'H314'], cas: ['67-64-1'], ufi: ['7V40-P0H9-3004-K8M2'] },
    };
    const ix = buildIndex(docs, [{ id: 's', name: 'Schede' }], sdsBySha);
    expect(ix.search('67-64-1').map((r) => r.id)).toEqual(['s/a']);
    expect(ix.search('H314').map((r) => r.id)).toEqual(['s/a']);
    expect(ix.search('7V40').map((r) => r.id)).toEqual(['s/a']);
    expect(ix.search('corrosivo').map((r) => r.id)).toEqual(['s/a']);
  });
  it('trova testo nel PDF anche tra elementi adiacenti e senza distinzione di accenti', () => {
    const pages = [
      [
        { str: 'Misure di primo', left: 0.1, top: 0.2, w: 0.3, h: 0.02 },
        { str: 'soccorso ed evacuazione', left: 0.42, top: 0.2, w: 0.35, h: 0.02 },
      ],
      [
        { str: 'Proprietà chimiche', left: 0.1, top: 0.5, w: 0.3, h: 0.02 },
      ],
    ];
    const m1 = findTextMatches(pages, 'primo soccorso');
    expect(m1).toHaveLength(1);
    expect(m1[0].pageIndex).toBe(0);
    expect(m1[0].boxes).toHaveLength(2);
    const m2 = findTextMatches(pages, 'proprieta');
    expect(m2).toHaveLength(1);
    expect(m2[0].pageIndex).toBe(1);
  });
  it('codici QR e lettore USB: decodifica immune al layout tastiera e apertura offline', () => {
    const url = buildQrUrl('https://totem.azienda.local', { kind: 'doc', id: 's_a/Solventi/SDS_Acetone_rev3.pdf' });
    expect(decodeQrInput(url)).toEqual({ kind: 'doc', id: 's_a/Solventi/SDS_Acetone_rev3.pdf' });
    // simulazione pistola USB con layout US su Windows italiano (punteggiatura alterata, token TQ intatto)
    const mangled = url.replace(/:/g, 'Ç').replace(/\//g, '-').replace(/\?/g, '_').replace(/=/g, 'ì');
    expect(decodeQrInput(mangled)).toEqual({ kind: 'doc', id: 's_a/Solventi/SDS_Acetone_rev3.pdf' });

    const secUrl = buildQrUrl('https://totem.azienda.local', { kind: 'sec', id: 's_a', folder: 'Armadio 1' });
    expect(decodeQrInput(secUrl)).toEqual({ kind: 'sec', id: 's_a', folder: 'Armadio 1' });

    const routes = [];
    const toasts = [];
    const state = {
      paired: true,
      maint: null,
      emergency: null,
      route: { name: 'home' },
      docs: [{ id: 's_a/Solventi/SDS_Acetone_rev3.pdf', available: true }],
      sections: [{ id: 's_a', name: 'Schede' }],
    };
    expect(openQrTarget(decodeQrInput(mangled), state, (n, p) => routes.push([n, p]), (t) => toasts.push(t))).toBe(true);
    expect(routes[0]).toEqual(['reader', { id: 's_a/Solventi/SDS_Acetone_rev3.pdf' }]);
    expect(openQrTarget({ kind: 'doc', id: 'manca.pdf' }, state, (n, p) => routes.push([n, p]), (t) => toasts.push(t))).toBe(false);
    expect(toasts).toHaveLength(1);

    // simulazione raffica di keydown da pistola USB
    const handlers = {};
    const fakeWin = {
      addEventListener: (ev, fn) => { handlers[ev] = fn; },
      removeEventListener: () => {},
    };
    const stop = installBarcodeScanner({ getState: () => state, navigate: (n, p) => routes.push([n, p]), notify: () => {}, win: fakeWin });
    for (const ch of mangled) handlers.keydown({ key: ch, target: { tagName: 'DIV' }, preventDefault: () => {} });
    handlers.keydown({ key: 'Enter', target: { tagName: 'DIV' }, preventDefault: () => {} });
    expect(routes).toHaveLength(2);
    stop();
  });
});

describe('avvisi e salvaschermo', () => {
  it('avvisi attivi oggi, date incluse', () => {
    const ns = [{ id: 'a', from: '2026-10-24', to: '2026-10-24' }, { id: 'b', to: '2026-10-23' }, { id: 'c', from: '2026-10-25' }, { id: 'd' }];
    expect(activeNotices(ns, new Date('2026-10-24T10:00:00')).map((n) => n.id)).toEqual(['a', 'd']);
  });
  it('salvaschermo: solo totem, dopo N minuti, nero di notte, mai in manutenzione', () => {
    const t = new Date('2026-10-24T10:00:00');
    const base = { role: 'totem', maint: null, route: { name: 'home' }, lastInteraction: t.getTime() - 6 * 60000,
      extras: { screensaver: { enabled: true, afterMinutes: 5, night: true, nightHours: '20:00-06:00' } } };
    expect(screensaverMode(base, t)).toBe('info');
    expect(screensaverMode({ ...base, lastInteraction: t.getTime() - 60000 }, t)).toBe(null);
    expect(screensaverMode({ ...base, role: 'postazione' }, t)).toBe(null);
    expect(screensaverMode({ ...base, maint: { token: 'x' } }, t)).toBe(null);
    expect(screensaverMode({ ...base, emergency: { id: 'em_1' } }, t)).toBe(null); // l'emergenza ha la precedenza
    expect(screensaverMode({ ...base, route: { name: 'wizard' } }, t)).toBe(null);
    expect(screensaverMode(base, new Date('2026-10-24T22:00:00'))).toBe('nero');
    const off = { ...base, extras: { screensaver: { ...base.extras.screensaver, enabled: false } } };
    expect(screensaverMode(off, t)).toBe(null);
    expect(screensaverMode(off, new Date('2026-10-24T22:00:00'))).toBe('nero');
  });
});

describe('origini dei PDF', () => {
  const base = { percorso: '', utente: '', tenant: '', password: '' };
  it('OneDrive: link SharePoint, tenant e client ID', () => {
    const ok = { ...base, tipo: 'onedrive', percorso: 'https://azienda.sharepoint.com/:f:/s/HSE/Eabc', tenant: 'azienda.onmicrosoft.com', utente: '1b2c3d4e-0000-1111-2222-333344445555' };
    expect(checkSource(ok).ok).toBe(true);
    expect(checkSource({ ...ok, percorso: 'https://example.com/x' }).path).toBe(false);
    expect(checkSource({ ...ok, percorso: 'http://azienda.sharepoint.com/x' }).path).toBe(false);
    expect(checkSource({ ...ok, tenant: 'azienda' }).tenant).toBe(false);
    expect(checkSource({ ...ok, utente: 'mario' }).user).toBe(false);
  });
  it('WebDAV: http(s) senza credenziali nell\'URL', () => {
    expect(checkSource({ ...base, tipo: 'webdav', percorso: 'https://cloud.azienda.it/remote.php/dav/files/totem/SDS' }).ok).toBe(true);
    expect(checkSource({ ...base, tipo: 'webdav', percorso: 'https://u:p@cloud.azienda.it/dav' }).ok).toBe(false);
    expect(checkSource({ ...base, tipo: 'webdav', percorso: 'ftp://nas/dav' }).ok).toBe(false);
  });
  it('caricamento diretto: niente da controllare; sottocartella semplice', () => {
    expect(checkSource({ ...base, tipo: 'upload' }).ok).toBe(true);
    expect(validFolder('Edificio A')).toBe(true);
    expect(validFolder('a/b')).toBe(false);
    expect(validFolder('.x')).toBe(false);
    expect(validFolder('x'.repeat(41))).toBe(false);
  });
  it('SMB invariato', () => {
    expect(checkSource({ ...base, tipo: 'smb', percorso: '\\\\srv\\sds', utente: 'AZ\\totem' }).ok).toBe(true);
  });
});

describe('mappa incidenti', () => {
  const ev = [
    { map: 'm1', x: 0.1, y: 0.1, date: '2026-10-20', type: 'infortunio' },
    { map: 'm1', x: 0.2, y: 0.2, date: '2026-06-01', type: 'quasi' },
    { map: 'm1', x: 0.3, y: 0.3, date: '2025-01-15', type: 'danno' },
    { map: 'm2', x: 0.3, y: 0.3, date: '2026-10-01', type: 'medicazione' },
    { map: 'm1', x: 0.3, y: 0.3, date: '2026-10-30', type: 'quasi' }, // nel futuro (orologio diverso): escluso
  ];
  const today = '2026-10-25';
  it('filtra per planimetria, periodo e tipo', () => {
    expect(filterEvents(ev, { map: 'm1', period: '3m', today })).toHaveLength(1);
    expect(filterEvents(ev, { map: 'm1', period: '12m', today })).toHaveLength(2);
    expect(filterEvents(ev, { map: 'm1', period: 'all', today })).toHaveLength(3);
    expect(filterEvents(ev, { map: 'm1', period: 'all', types: ['quasi'], today })).toHaveLength(1);
    expect(countByType(filterEvents(ev, { map: 'm1', period: 'all', today }))).toEqual({ infortunio: 1, medicazione: 0, quasi: 1, danno: 1 });
  });
  it('giorni senza infortuni', () => {
    expect(daysWithoutInjury('2026-10-20', '2026-01-01', today)).toBe(5);
    expect(daysWithoutInjury('', '2026-10-01', today)).toBe(24);
    expect(daysWithoutInjury('2025-05-01', '2026-10-01', today)).toBe(24); // infortunio prima dell'inizio
    expect(daysWithoutInjury('2026-10-20', '', today)).toBe(null);
  });
});

describe('emergenza e tablet', () => {
  it('normalizza lo stato dell\'emergenza', () => {
    expect(normalize({ active: false })).toBe(null);
    expect(normalize(null)).toBe(null);
    expect(normalize({ active: true, id: 'em_1', type: 'evacuazione', title: 'Evacuazione', text: 'Uscire', since: '2026-10-28T10:00:00Z', extra: 1 }))
      .toEqual({ id: 'em_1', type: 'evacuazione', title: 'Evacuazione', text: 'Uscire', since: '2026-10-28T10:00:00Z' });
  });
  it('indirizzo del tablet', () => {
    for (const ok of ['192.168.2.60', '192.168.2.60:8080', 'tablet-1.local:9000']) expect(validTabletAddress(ok)).toBe(true);
    for (const ko of ['http://192.168.2.60', '192.168.2.60:0', '192.168.2.60:70000', 'a b', '']) expect(validTabletAddress(ko)).toBe(false);
  });
});

describe('dati del dispositivo per il server', () => {
  it('browser', () => {
    expect(browserName('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36')).toBe('Chrome 131');
    expect(browserName('Mozilla/5.0 (Linux; Android 14; SM-X210; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Safari/537.36')).toBe('WebView 130');
    expect(browserName('Mozilla/5.0 Firefox/130')).toBe('');
  });
  it('cosa mostra', () => {
    const base = { emergency: null, maint: null, docs: [{ id: 's/a.pdf', title: 'Acetone' }], sections: [{ id: 's', name: 'Schede' }] };
    expect(describeView({ ...base, route: { name: 'home' } })).toBe('Home');
    expect(describeView({ ...base, route: { name: 'reader', id: 's/a.pdf' } })).toBe('Documento: Acetone');
    expect(describeView({ ...base, route: { name: 'section', id: 's' } })).toBe('Sezione: Schede');
    expect(describeView({ ...base, maint: { token: 'x' }, route: { name: 'devices' } })).toBe('Manutenzione');
    expect(describeView({ ...base, emergency: { title: 'Evacuazione' }, route: { name: 'home' } })).toBe('Emergenza: Evacuazione');
  });
});
