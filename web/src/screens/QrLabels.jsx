// Generazione e stampa di etichette QR per singoli documenti, sezioni o sottocartelle
// (armadi chimici, linee, macchine). Nessun servizio esterno: QR in SVG locale.
import { useMemo, useState } from 'preact/hooks';
import { Icon } from '../components/Icon.jsx';
import { TopBar, MaintBand } from '../components/TopBar.jsx';
import { Qr } from '../components/Qr.jsx';
import { buildQrUrl } from '../kiosk/scanner.js';
import { S } from '../strings.js';
import { app, go, exitMaintenance } from '../app.js';
import { useStore } from '../store.js';

const exit = () => {
  exitMaintenance();
  go('home');
};

export function QrLabels() {
  const s = useStore(app);
  const [tab, setTab] = useState('docs'); // 'docs' | 'folders'
  const [secFilter, setSecFilter] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(() => new Set());
  const origin = typeof location !== 'undefined' ? location.origin : '';

  const secName = useMemo(() => Object.fromEntries(s.sections.map((x) => [x.id, x.name])), [s.sections]);

  const docItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return s.docs
      .filter((d) => (!secFilter || d.section === secFilter) && (!q || `${d.title} ${d.folder || ''}`.toLowerCase().includes(q)))
      .sort((a, b) => a.title.localeCompare(b.title, 'it', { numeric: true }))
      .map((d) => ({
        key: `doc:${d.id}`,
        title: d.title,
        sub: `${secName[d.section] || ''}${d.folder ? ` · ${d.folder}` : ''}${d.rev ? ` · ${S.rev(d.rev)}` : ''}`,
        target: { kind: 'doc', id: d.id },
      }));
  }, [s.docs, secFilter, query, secName]);

  const folderItems = useMemo(() => {
    const out = [];
    for (const sec of s.sections) {
      if (secFilter && sec.id !== secFilter) continue;
      const inSec = s.docs.filter((d) => d.section === sec.id);
      out.push({
        key: `sec:${sec.id}:`,
        title: sec.name,
        sub: S.docCount(inSec.length),
        target: { kind: 'sec', id: sec.id, folder: '' },
      });
      const folders = [...new Set(inSec.map((d) => d.folder).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it'));
      for (const f of folders) {
        out.push({
          key: `sec:${sec.id}:${f}`,
          title: f,
          sub: `${sec.name} · ${S.docCount(inSec.filter((d) => d.folder === f).length)}`,
          target: { kind: 'sec', id: sec.id, folder: f },
        });
      }
    }
    const q = query.trim().toLowerCase();
    return q ? out.filter((x) => `${x.title} ${x.sub}`.toLowerCase().includes(q)) : out;
  }, [s.sections, s.docs, secFilter, query]);

  const currentList = tab === 'docs' ? docItems : folderItems;
  const allByKey = useMemo(() => {
    const m = new Map();
    for (const x of [...docItems, ...folderItems]) m.set(x.key, x);
    // conserva anche gli elementi già spuntati ma fuori dal filtro corrente
    for (const d of s.docs) {
      const k = `doc:${d.id}`;
      if (!m.has(k)) m.set(k, { key: k, title: d.title, sub: secName[d.section] || '', target: { kind: 'doc', id: d.id } });
    }
    for (const sec of s.sections) {
      const k = `sec:${sec.id}:`;
      if (!m.has(k)) m.set(k, { key: k, title: sec.name, sub: '', target: { kind: 'sec', id: sec.id, folder: '' } });
    }
    return m;
  }, [docItems, folderItems, s.docs, s.sections, secName]);

  const toggle = (key) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const selectVisible = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const x of currentList) next.add(x.key);
      return next;
    });
  };

  const labels = [...selected].map((k) => allByKey.get(k)).filter(Boolean);

  return (
    <div class="screen qr-screen" data-testid="qr-admin">
      <div class="no-stampa">
        <TopBar left="back" onBack={() => go('maint')} title={S.qrAdminTitle} right={null} />
        <MaintBand onExit={exit} />
      </div>
      <div class="body">
        <div class="no-stampa qr-controlli">
          <p class="piccolo">{S.qrAdminHelp}</p>
          <div class="strumenti">
            <div class="seg" role="group">
              <button type="button" aria-pressed={tab === 'docs' ? 'true' : 'false'} data-testid="qr-tab-docs" onClick={() => setTab('docs')}>{S.qrTabDocs}</button>
              <button type="button" aria-pressed={tab === 'folders' ? 'true' : 'false'} data-testid="qr-tab-folders" onClick={() => setTab('folders')}>{S.qrTabFolders}</button>
            </div>
            <label class="filtro">
              <Icon name="cerca" />
              <input type="search" value={query} onInput={(e) => setQuery(e.currentTarget.value)} placeholder={S.filterPlaceholder}
                aria-label={S.filterPlaceholder} autocomplete="off" spellcheck={false} />
            </label>
            <button type="button" class="btn" onClick={selectVisible} disabled={!currentList.length}>{S.qrSelectAll}</button>
            <button type="button" class="btn" onClick={() => setSelected(new Set())} disabled={!labels.length}>{S.qrClearSel}</button>
            <button type="button" class="btn primario" data-testid="qr-print" disabled={!labels.length} onClick={() => window.print()}>
              <Icon name="documento" />{S.qrPrint(labels.length)}
            </button>
          </div>
          {s.sections.length > 1 && (
            <div class="chips">
              <button type="button" class="chip" aria-pressed={!secFilter ? 'true' : 'false'} onClick={() => setSecFilter('')}>{S.allFolders}</button>
              {s.sections.map((sec) => (
                <button type="button" key={sec.id} class="chip" aria-pressed={secFilter === sec.id ? 'true' : 'false'} onClick={() => setSecFilter(sec.id)}>
                  <Icon name={sec.icon} />{sec.name}
                </button>
              ))}
            </div>
          )}
          <div class="lista qr-scelta">
            {currentList.map((it) => (
              <label key={it.key} class="riga-check qr-voce" data-testid="qr-option">
                <input type="checkbox" checked={selected.has(it.key)} onChange={() => toggle(it.key)} />
                <span class="n">{it.title}</span>
                <span class="piccolo">{it.sub}</span>
              </label>
            ))}
          </div>
        </div>

        {labels.length === 0 ? (
          <p class="piccolo no-stampa">{S.qrNoneSelected}</p>
        ) : (
          <div class="qr-griglia" data-testid="qr-preview">
            {labels.map((lb) => {
              const url = buildQrUrl(origin, lb.target);
              return (
                <div class="qr-scheda" key={lb.key} data-testid="qr-card">
                  <Qr text={url} label={lb.title} />
                  <div class="qr-testo">
                    <strong>{lb.title}</strong>
                    {lb.sub && <span>{lb.sub}</span>}
                    <small>{S.qrScanHint}</small>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
