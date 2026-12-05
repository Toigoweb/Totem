import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import MiniSearch from 'minisearch';
import { Icon } from '../components/Icon.jsx';
import { RevBadge } from '../components/TopBar.jsx';
import { GhsStrip } from '../components/HazardBadges.jsx';
import { TouchKeyboard, useTouchKeyboard } from '../components/TouchKeyboard.jsx';
import { S } from '../strings.js';
import { app, go } from '../app.js';
import { useStore } from '../store.js';
import { fmtDate } from '../format.js';

// Ricerca locale con MiniSearch su nome e metadati: nessuna chiamata di rete.
function normalize(t) {
  return t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

export function buildIndex(docs, sections, sdsBySha = {}) {
  const secName = Object.fromEntries(sections.map((x) => [x.id, x.name]));
  const ms = new MiniSearch({
    fields: ['title', 'folder', 'file', 'sectionName', 'rev', 'chem', 'hazards'],
    storeFields: ['id'],
    processTerm: (t) => normalize(t),
    searchOptions: { boost: { title: 3, chem: 2.5, file: 2, hazards: 1.5 }, prefix: true, fuzzy: (term) => (term.length > 4 ? 0.2 : 0), combineWith: 'AND' },
  });
  ms.addAll(
    docs.map((d) => {
      const sds = sdsBySha[d.sha256];
      const ghs = (sds && sds.ghs) || [];
      const cas = (sds && sds.cas) || [];
      const ufi = (sds && sds.ufi) || [];
      const hCodes = (sds && sds.hCodes) || [];
      const chem = [...ghs, ...hCodes, ...cas, ...cas.map((c) => c.replace(/-/g, '')), ...ufi, ...ufi.map((u) => u.replace(/-/g, ''))].join(' ');
      const hazards = ghs.map((g) => (S.ghsNames && S.ghsNames[g]) || '').join(' ');
      return { id: d.id, title: d.title, folder: d.folder, file: d.path, sectionName: secName[d.section] || '', rev: d.rev, chem, hazards };
    }),
  );
  return ms;
}

/** Evidenzia nel titolo le parti trovate (senza distinzione di accenti e maiuscole). */
export function highlight(title, terms) {
  if (!terms.length) return title;
  const norm = normalize(title);
  const marks = new Array(title.length).fill(false);
  for (const t of terms) {
    const nt = normalize(t);
    if (!nt) continue;
    let i = norm.indexOf(nt);
    while (i >= 0) {
      for (let k = i; k < i + nt.length; k++) marks[k] = true;
      i = norm.indexOf(nt, i + 1);
    }
  }
  const out = [];
  let buf = '';
  let cur = false;
  for (let i = 0; i < title.length; i++) {
    if (marks[i] !== cur) {
      if (buf) out.push(cur ? <mark>{buf}</mark> : buf);
      buf = '';
      cur = marks[i];
    }
    buf += title[i];
  }
  if (buf) out.push(cur ? <mark>{buf}</mark> : buf);
  return out;
}

export function Search() {
  const s = useStore(app);
  const [q, setQ] = useState('');
  const kb = useTouchKeyboard(s.role);
  const input = useRef(null);
  const sdsBySha = s.sdsBySha || {};
  const index = useMemo(() => buildIndex(s.docs, s.sections, sdsBySha), [s.docs, s.sections, sdsBySha]);
  useEffect(() => {
    input.current && input.current.focus();
    const esc = (e) => e.key === 'Escape' && go('home');
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, []);

  const query = q.trim();
  const results = query ? index.search(query) : [];
  const byId = new Map(s.docs.map((d) => [d.id, d]));
  const groups = s.sections
    .map((sec) => ({ sec, items: results.map((r) => ({ d: byId.get(r.id), terms: r.terms })).filter((x) => x.d && x.d.section === sec.id) }))
    .filter((g) => g.items.length);

  return (
    <div class="screen" data-testid="search">
      <div class="ricerca-top">
        <label class="cerca">
          <Icon name="cerca" />
          <input ref={input} type="search" value={q} onInput={(e) => setQ(e.currentTarget.value)} onPointerDown={kb.onTouchInput}
            inputMode={kb.open ? 'none' : undefined} placeholder={S.searchPlaceholder}
            aria-label={S.searchPlaceholder} autocomplete="off" spellcheck={false} enterkeyhint="search" data-testid="search-input" />
        </label>
        <button type="button" class="btn kb-btn" aria-pressed={kb.open ? 'true' : 'false'} data-testid="kb-toggle" onClick={kb.toggle}>
          <Icon name="tastiera" />{S.keyboard}
        </button>
        <button class="btn primario" onClick={() => go('home')}><Icon name="x" />{S.close}</button>
      </div>
      <div class="body">
        {query && groups.length === 0 && (
          <div class="nessuno"><Icon name="cerca" /><strong>{S.noResults}</strong><span>{S.noResultsHelp}</span></div>
        )}
        {groups.map((g) => (
          <div class="gruppo" key={g.sec.id}>
            <h3><Icon name={g.sec.icon} />{g.sec.name} · {g.items.length}</h3>
            {g.items.map(({ d, terms }) => {
              const sds = sdsBySha[d.sha256];
              const metaExtra = sds && sds.cas && sds.cas.length ? ` · CAS ${sds.cas.slice(0, 2).join(', ')}` : '';
              return (
                <button class="res" key={d.id} disabled={!d.available} data-testid="result" onClick={() => go('reader', { id: d.id })}>
                  <span>
                    <span class="n-wrap">
                      <span class="n">{highlight(d.title, terms)}</span>
                      <GhsStrip ghs={sds && sds.ghs} />
                    </span>
                    <br /><span class="s">{g.sec.name}{d.folder ? ` · ${d.folder}` : ''}{metaExtra}{d.available ? '' : ` · ${S.downloading}`}</span>
                  </span>
                  <RevBadge rev={d.rev} />
                  <span class="s">{fmtDate(d.updated)}</span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
      {kb.open && <TouchKeyboard value={q} onChange={setQ} onClose={kb.close} />}
    </div>
  );
}
