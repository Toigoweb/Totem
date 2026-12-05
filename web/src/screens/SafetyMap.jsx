import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Icon } from '../components/Icon.jsx';
import { TopBar } from '../components/TopBar.jsx';
import { TouchKeyboard, useTouchKeyboard } from '../components/TouchKeyboard.jsx';
import { S } from '../strings.js';
import { app, getDB, localDay, setToast } from '../app.js';
import { useStore } from '../store.js';
import { CACHE_NAME, mapURL } from '../sync/sync.js';
import { submitSafetyReport } from '../sync/reports.js';
import { EVENT_TYPES, PERIODS, filterEvents, countByType, daysWithoutInjury, drawHeat } from '../heatmap.js';

const REPORT_CATS = [
  { id: 'scivolamento', icon: 'flacone' },
  { id: 'ostacolo', icon: 'uscita' },
  { id: 'protezione', icon: 'scudo' },
  { id: 'quasi', icon: 'avviso' },
];

function ReportDialog({ mapId, point, role, onClose }) {
  const [cat, setCat] = useState('');
  const [nota, setNota] = useState('');
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const kb = useTouchKeyboard(role);

  const send = async () => {
    if (!cat) {
      setErr(S.reportCatRequired);
      return;
    }
    setBusy(true);
    setErr(null);
    const res = await submitSafetyReport(getDB(), {
      mappa: mapId,
      x: point.x,
      y: point.y,
      data: localDay(),
      categoria: cat,
      nota,
    });
    setBusy(false);
    if (res === 'invalid') {
      setErr(S.genericErr);
      return;
    }
    onClose();
    setToast(res === 'sent' ? S.reportSent : S.reportQueued);
  };

  return (
    <div class="velo">
      <div class="dialogo info" role="dialog" aria-modal="true" aria-labelledby="dlg-rep" data-testid="report-dialog">
        <h2 id="dlg-rep">{S.reportTitle}</h2>
        <p class="piccolo">{S.reportAnon}</p>
        <div class="campo">
          <span class="lab">{S.reportCatLabel}</span>
          <div class="rep-griglia" role="group" aria-label={S.reportCatLabel}>
            {REPORT_CATS.map((c) => (
              <button key={c.id} type="button" class="rep-cat" data-cat={c.id} data-testid={`report-cat-${c.id}`}
                aria-pressed={cat === c.id ? 'true' : 'false'} onClick={() => setCat(c.id)}>
                <Icon name={c.icon} /><span>{S.reportCats[c.id]}</span>
              </button>
            ))}
          </div>
        </div>
        <div class="campo">
          <div class="sds-head">
            <label for="rep-nota">{S.reportNote}</label>
            <button type="button" class="btn kb-btn" aria-pressed={kb.open ? 'true' : 'false'} onClick={kb.toggle}>
              <Icon name="tastiera" />{S.keyboard}
            </button>
          </div>
          <input id="rep-nota" type="text" class="input" maxLength={200} value={nota}
            onInput={(e) => setNota(e.currentTarget.value)} onPointerDown={kb.onTouchInput}
            inputMode={kb.open ? 'none' : undefined} autocomplete="off" data-testid="report-note" />
        </div>
        {kb.open && <TouchKeyboard value={nota} onChange={(v) => setNota(v.slice(0, 200))} onClose={kb.close} />}
        {err && <div class="banner rosso"><Icon name="errore" /><div>{err}</div></div>}
        <div class="azioni">
          <button type="button" class="btn primario" disabled={busy} data-testid="report-submit" onClick={send}>
            <Icon name="spunta" />{S.reportSend}
          </button>
          <button type="button" class="btn" onClick={onClose}>{S.cancel}</button>
        </div>
      </div>
    </div>
  );
}

const clamp = (v) => Math.min(1, Math.max(0, v));

/** Simbolo del tipo di evento: forma diversa per ogni tipo, non solo il colore. */
export function EvMark({ type }) {
  return <span class={`segno t-${type}`} aria-hidden="true" />;
}

/**
 * Planimetria con mappa di calore e punti. onPick (manutenzione) riceve il punto toccato
 * in coordinate 0..1; onMarker il punto esistente toccato.
 */
export function MapView({ map, src, heat = [], markers = [], onPick, onMarker, testid = 'map-view' }) {
  const canvas = useRef(null);
  const cw = Math.min(map.width, 1200);
  const ch = Math.max(1, Math.round((cw * map.height) / map.width));
  useEffect(() => {
    if (canvas.current) drawHeat(canvas.current, heat);
  }, [heat, cw, ch]);
  const pick = (e) => {
    if (!onPick) return;
    const r = e.currentTarget.getBoundingClientRect();
    onPick({ x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) });
  };
  return (
    <div class={`mappa ${onPick ? 'scegli' : ''}`} data-testid={testid} onClick={pick}
      style={{ aspectRatio: `${map.width} / ${map.height}`, width: `min(100%, calc(68vh * ${map.width / map.height}))` }}>
      {src ? <img src={src} alt={map.name} draggable={false} /> : <div class="attesa"><span class="spinner" />{S.mapLoading}</div>}
      <canvas ref={canvas} width={cw} height={ch} aria-hidden="true" />
      {markers.map((m, i) => (onMarker ? (
        <button key={m.id || i} type="button" class={`punto t-${m.type}`} style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%` }}
          aria-label={`${S.evType1[m.type]} ${m.date}`} data-testid="marker"
          onClick={(ev) => { ev.stopPropagation(); onMarker(m); }} />
      ) : (
        <span key={m.id || i} class={`punto t-${m.type}`} style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%` }} data-testid="marker" />
      )))}
    </div>
  );
}

/** Immagine della planimetria dalla cache (funziona offline). */
function useCachedImage(sha) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let alive = true;
    let u = null;
    setUrl(null);
    caches.open(CACHE_NAME).then((c) => c.match(mapURL(sha))).then(async (res) => {
      if (!res || !alive) return;
      u = URL.createObjectURL(await res.blob());
      setUrl(u);
    }).catch(() => {});
    return () => {
      alive = false;
      if (u) URL.revokeObjectURL(u);
    };
  }, [sha]);
  return url;
}

/** Giorni senza infortuni dai dati della sync (null = contatore non attivo). */
export function useDaysWithoutInjury() {
  const s = useStore(app);
  const sf = s.extras.safety;
  return sf ? daysWithoutInjury(sf.lastInjury, sf.since, localDay()) : null;
}

export function SafetyMap() {
  const s = useStore(app);
  const sf = s.extras.safety;
  const maps = (sf && sf.maps) || [];
  const [mapId, setMapId] = useState(maps.length ? maps[0].id : null);
  const [period, setPeriod] = useState('12m');
  const [types, setTypes] = useState(EVENT_TYPES);
  const [points, setPoints] = useState(false);
  const [reportStep, setReportStep] = useState(null); // null | 'pick' | { x, y }
  const map = maps.find((m) => m.id === mapId) || maps[0];
  const today = localDay();
  const events = useMemo(() => (map ? filterEvents(sf.events, { map: map.id, period, types, today }) : []), [sf, map && map.id, period, types, today]);
  const all = useMemo(() => (map ? filterEvents(sf.events, { map: map.id, period, today }) : []), [sf, map && map.id, period, today]);
  const counts = countByType(all);
  const src = useCachedImage(map ? map.sha256 : '');
  const days = sf ? daysWithoutInjury(sf.lastInjury, sf.since, today) : null;
  const toggle = (t) => setTypes((x) => (x.includes(t) ? (x.length > 1 ? x.filter((y) => y !== t) : x) : [...x, t]));

  return (
    <div class="screen" data-testid="safety">
      <TopBar left="back" title={S.safetyTitle} />
      <div class="body">
        {!map ? <div class="vuoto"><div class="c"><Icon name="mappa" class="grande" /><h2>{S.safetyEmpty}</h2></div></div> : (
          <div class="sic">
            <div class="sic-mappa">
              {maps.length > 1 && (
                <div class="chips" role="group" aria-label={S.mapsTitle}>
                  {maps.map((m) => (
                    <button key={m.id} class="chip" aria-pressed={m.id === map.id ? 'true' : 'false'} onClick={() => setMapId(m.id)}>{m.name}</button>
                  ))}
                </div>
              )}
              {reportStep === 'pick' && (
                <div class="banner" role="status" data-testid="report-pick-banner">
                  <Icon name="avviso" />
                  <div style={{ flex: 1 }}><strong>{S.reportPickPoint}</strong></div>
                  <button type="button" class="btn" onClick={() => setReportStep(null)}>{S.cancel}</button>
                </div>
              )}
              <MapView map={map} src={src} heat={events} markers={points ? events : []}
                onPick={reportStep === 'pick' ? (p) => setReportStep(p) : undefined} />
              <div class="legenda" aria-hidden="true"><span>{S.heatLess}</span><span class="scala" /><span>{S.heatMore}</span></div>
            </div>
            <div class="sic-lato">
              {days !== null && (
                <div class="contatore" data-testid="days-counter">
                  <span class="n">{days}</span>
                  <span class="l">{S.daysNoInjuryShort}</span>
                </div>
              )}
              <div class="seg" role="group" aria-label={S.periodLabel}>
                {Object.keys(PERIODS).map((p) => (
                  <button key={p} aria-pressed={p === period ? 'true' : 'false'} onClick={() => setPeriod(p)}>{S.periods[p]}</button>
                ))}
              </div>
              <div class="conteggi" role="group" data-testid="counts">
                {EVENT_TYPES.map((t) => (
                  <button key={t} class="conteggio" aria-pressed={types.includes(t) ? 'true' : 'false'} onClick={() => toggle(t)} data-type={t}>
                    <EvMark type={t} /><span class="l">{S.evTypes[t]}</span><span class="n">{counts[t]}</span>
                  </button>
                ))}
              </div>
              <p class="piccolo" role="status">{events.length ? S.evTotal(events.length) : S.evNone}</p>
              <label class="riga-check">
                <input type="checkbox" checked={points} onChange={(e) => setPoints(e.currentTarget.checked)} data-testid="show-points" />
                {S.showPoints}
              </label>
              <button type="button" class="btn primario" data-testid="report-open" onClick={() => setReportStep('pick')}>
                <Icon name="avviso" />{S.reportBtn}
              </button>
              <p class="piccolo">{S.safetyHelpQuasi}</p>
            </div>
          </div>
        )}
      </div>
      {reportStep && typeof reportStep === 'object' && map && (
        <ReportDialog mapId={map.id} point={reportStep} role={s.role} onClose={() => setReportStep(null)} />
      )}
    </div>
  );
}
