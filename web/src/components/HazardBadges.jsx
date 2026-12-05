// Pittogrammi GHS (Reg. CLP) e icone DPI in SVG locale, senza risorse esterne.
// Il rombo rosso non è mai usato da solo per distinguere i pericoli: ogni codice ha un
// simbolo proprio ed è accompagnato da etichetta o descrizione testuale.
import { S } from '../strings.js';

const GHS_GLYPHS = {
  // GHS01: bomba che esplode
  GHS01: <><circle cx="16" cy="18" r="4.5" fill="currentColor" /><path d="M20 14l4-4M21 18h5M19 22l4 3M12 13l-3-3" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></>,
  // GHS02: fiamma
  GHS02: <><path d="M18 9c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2.2 1.1-3.6 2.2-4.6 0 1.8.9 2.7 1.8 2.7 0-2.6-.8-4.5 1-8.1z" fill="currentColor" /><path d="M13 25h10" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></>,
  // GHS03: fiamma su cerchio (comburente)
  GHS03: <><circle cx="18" cy="21" r="3.5" fill="none" stroke="currentColor" stroke-width="2" /><path d="M18 8c1 3 3.8 4.2 3.8 7.5a3.8 3.8 0 0 1-7.6 0c0-1.6.9-2.8 1.8-3.5.1 1.3.8 2 1.4 2 0-2-.5-3.4.6-6z" fill="currentColor" /><path d="M13 25.5h10" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></>,
  // GHS04: bombola del gas
  GHS04: <path d="M11 20l9-9a2.5 2.5 0 0 1 3.5 3.5l-9 9a2.5 2.5 0 0 1-3.5-3.5zM23 11l2-2" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />,
  // GHS05: corrosivo (gocce su superficie/mano)
  GHS05: <><path d="M12 11l3 3-3 2zM24 11l-3 3 3 2z" fill="currentColor" /><circle cx="15" cy="17" r="1.2" fill="currentColor" /><circle cx="21" cy="17" r="1.2" fill="currentColor" /><path d="M11 22h6M19 21h6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" /></>,
  // GHS06: teschio e tibie (tossico acuto)
  GHS06: <><circle cx="18" cy="15" r="4.2" fill="none" stroke="currentColor" stroke-width="2" /><circle cx="16.5" cy="14.5" r=".9" fill="currentColor" /><circle cx="19.5" cy="14.5" r=".9" fill="currentColor" /><path d="M12 21l12 4M24 21l-12 4" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></>,
  // GHS07: punto esclamativo (irritante / nocivo)
  GHS07: <><path d="M18 10.5v8.5" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" /><circle cx="18" cy="23.5" r="1.9" fill="currentColor" /></>,
  // GHS08: pericolo per la salute (sagoma con stella sul petto)
  GHS08: <><circle cx="18" cy="12" r="2.8" fill="currentColor" /><path d="M12.5 24c0-3.5 2.5-6 5.5-6s5.5 2.5 5.5 6" fill="currentColor" /><path d="M18 17.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" fill="#fff" /></>,
  // GHS09: ambiente (albero spoglio e pesce)
  GHS09: <><path d="M15 24V12M15 15l-3-2M15 17l3-2.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" /><ellipse cx="21" cy="21.5" rx="3" ry="1.6" fill="currentColor" /><path d="M11 24h14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></>,
};

const PPE_GLYPHS = {
  guanti: <path d="M9 13V7a1 1 0 0 1 2 0v4M11 11V6a1 1 0 0 1 2 0v5M13 11V7a1 1 0 0 1 2 0v5l1.5-1a1 1 0 0 1 1.3 1.4L15.5 17a3 3 0 0 1-2.6 1.5H11A3 3 0 0 1 8 15.5V11a1 1 0 0 1 1 0z" />,
  occhiali: <><rect x="4" y="9" width="7" height="6" rx="2" /><rect x="13" y="9" width="7" height="6" rx="2" /><path d="M11 11h2M4 11H2M20 11h2" /></>,
  maschera: <><path d="M7 11a5 5 0 0 1 10 0v3a4 4 0 0 1-4 4h-2a4 4 0 0 1-4-4z" /><circle cx="9.5" cy="15" r="1.5" /><circle cx="14.5" cy="15" r="1.5" /><path d="M4 11h3M17 11h3" /></>,
  tuta: <path d="M9 4l3 2 3-2 4 3-2 4-2-1v10h-2v-5h-2v5H9V10l-2 1-2-4z" />,
};

export function GhsDiamond({ code }) {
  const name = (S.ghsNames && S.ghsNames[code]) || code;
  return (
    <svg class="ghs-rombo" viewBox="0 0 36 36" role="img" aria-label={`${code} ${name}`} title={`${code} – ${name}`} data-ghs={code}>
      <polygon points="18,2 34,18 18,34 2,18" fill="#fff" stroke="#B3261E" stroke-width="3" stroke-linejoin="round" />
      <g color="#12263F">{GHS_GLYPHS[code] || GHS_GLYPHS.GHS07}</g>
    </svg>
  );
}

export function GhsStrip({ ghs }) {
  if (!ghs || !ghs.length) return null;
  return (
    <span class="ghs-strip" data-testid="ghs-strip">
      {ghs.map((g) => <GhsDiamond key={g} code={g} />)}
    </span>
  );
}

export function PpeBadge({ kind, onClick }) {
  const label = (S.ppeNames && S.ppeNames[kind]) || kind;
  const Tag = onClick ? 'button' : 'span';
  return (
    <Tag type={onClick ? 'button' : undefined} class="dpi-chip" onClick={onClick} data-testid={`ppe-${kind}`}>
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        {PPE_GLYPHS[kind] || PPE_GLYPHS.guanti}
      </svg>
      <span>{label}</span>
    </Tag>
  );
}
