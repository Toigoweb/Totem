import { useEffect, useState } from 'preact/hooks';
import { Icon } from '../components/Icon.jsx';
import { TopBar, RevBadge } from '../components/TopBar.jsx';
import { GhsDiamond, GhsStrip } from '../components/HazardBadges.jsx';
import { TouchKeyboard, useTouchKeyboard } from '../components/TouchKeyboard.jsx';
import { S } from '../strings.js';
import { app, go } from '../app.js';
import { useStore } from '../store.js';
import { fmtDate } from '../format.js';

function norm(t) {
  return t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

export function Section({ id, initialFolder = '' }) {
  const s = useStore(app);
  const [filter, setFilter] = useState('');
  const [sort, setSort] = useState('az');
  const [folder, setFolder] = useState(initialFolder || '');
  const [hazard, setHazard] = useState('');
  const kb = useTouchKeyboard(s.role);
  const sec = s.sections.find((x) => x.id === id);
  useEffect(() => {
    setFolder(initialFolder || '');
  }, [id, initialFolder]);
  useEffect(() => {
    if (!sec) go('home'); // sezione eliminata nel frattempo
  }, [sec]);
  if (!sec) return null;
  const sdsBySha = s.sdsBySha || {};
  const all = s.docs.filter((d) => d.section === id);
  const folders = [...new Set(all.map((d) => d.folder).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it'));
  const presentGhs = [...new Set(all.flatMap((d) => (sdsBySha[d.sha256] && sdsBySha[d.sha256].ghs) || []))].sort();
  const f = norm(filter.trim());
  let docs = all.filter((d) => {
    if (folder && d.folder !== folder) return false;
    const sds = sdsBySha[d.sha256];
    const ghs = (sds && sds.ghs) || [];
    if (hazard && !ghs.includes(hazard)) return false;
    if (!f) return true;
    const chem = sds
      ? [...ghs, ...ghs.map((g) => S.ghsNames[g] || ''), ...(sds.hCodes || []), ...(sds.cas || []), ...(sds.ufi || [])].join(' ')
      : '';
    return norm(`${d.title} ${d.path} ${chem}`).includes(f);
  });
  docs = docs.sort(sort === 'az' ? (a, b) => a.title.localeCompare(b.title, 'it', { numeric: true }) : (a, b) => new Date(b.updated) - new Date(a.updated));

  return (
    <div class="screen" data-testid="section">
      <TopBar left="back" onBack={() => go('home')} title={sec.name} />
      <div class="body">
        <div class="strumenti">
          <label class="filtro">
            <Icon name="cerca" />
            <input type="search" value={filter} onInput={(e) => setFilter(e.currentTarget.value)} onPointerDown={kb.onTouchInput}
              inputMode={kb.open ? 'none' : undefined} placeholder={S.filterPlaceholder}
              aria-label={S.filterPlaceholder} autocomplete="off" spellcheck={false} />
          </label>
          <button type="button" class="btn kb-btn" aria-pressed={kb.open ? 'true' : 'false'} data-testid="kb-toggle" onClick={kb.toggle}>
            <Icon name="tastiera" />{S.keyboard}
          </button>
          <div class="seg" role="group">
            <button aria-pressed={sort === 'az' ? 'true' : 'false'} onClick={() => setSort('az')}>{S.sortAZ}</button>
            <button aria-pressed={sort === 'recent' ? 'true' : 'false'} onClick={() => setSort('recent')}>{S.sortRecent}</button>
          </div>
        </div>
        {folders.length > 0 && (
          <div class="chips">
            <button class="chip" aria-pressed={!folder ? 'true' : 'false'} onClick={() => setFolder('')}>{S.allFolders}</button>
            {folders.map((x) => (
              <button key={x} class="chip" aria-pressed={folder === x ? 'true' : 'false'} onClick={() => setFolder(x)}><Icon name="cartella" />{x}</button>
            ))}
          </div>
        )}
        {presentGhs.length > 0 && (
          <div class="chips" data-testid="hazard-chips">
            <button class="chip" aria-pressed={!hazard ? 'true' : 'false'} onClick={() => setHazard('')}>{S.allHazards}</button>
            {presentGhs.map((g) => (
              <button key={g} class="chip chip-ghs" data-testid={`hazard-${g}`} aria-pressed={hazard === g ? 'true' : 'false'} onClick={() => setHazard(hazard === g ? '' : g)}>
                <GhsDiamond code={g} />{S.ghsNames[g]}
              </button>
            ))}
          </div>
        )}
        <div class="lista">
          {docs.map((d) => {
            const sds = sdsBySha[d.sha256];
            return (
              <button key={d.id} class="riga" disabled={!d.available} data-testid="doc-row" onClick={() => go('reader', { id: d.id })}>
                <Icon name="pdf" class="pdf" />
                <span class="n-wrap">
                  <span class="n">{d.title}</span>
                  <GhsStrip ghs={sds && sds.ghs} />
                </span>
                <RevBadge rev={d.rev} />
                <span class="d">{fmtDate(d.updated)}</span>
                {d.available ? (
                  <span class="off"><Icon name="offline" />{S.offlineAvailable}</span>
                ) : (
                  <span class="off"><Icon name="sync" />{S.downloading}</span>
                )}
              </button>
            );
          })}
        </div>
        {docs.length === 0 && <p class="piccolo">{all.length ? S.noFilterMatch : S.emptySection}</p>}
      </div>
      {kb.open && <TouchKeyboard value={filter} onChange={setFilter} onClose={kb.close} />}
    </div>
  );
}
