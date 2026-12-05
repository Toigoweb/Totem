// Tastiera a schermo per i totem touch (in particolare PC Windows in modalità kiosk,
// dove la tastiera di sistema spesso non compare). Pulsanti grandi per l'uso con i guanti.
import { useState } from 'preact/hooks';
import { Icon } from './Icon.jsx';
import { S } from '../strings.js';
import { PLATFORM } from '../app.js';

const STORAGE_KEY = 'totem.kb';

const ROWS = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-'],
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm', '.'],
];

export function applyKey(value, key) {
  const cur = String(value || '');
  if (key === 'BACKSPACE') return Array.from(cur).slice(0, -1).join('');
  if (key === 'CLEAR') return '';
  if (key === 'SPACE') return cur + ' ';
  return cur + key;
}

export function loadKeyboardPref(storage = globalThis.localStorage) {
  try {
    return storage ? storage.getItem(STORAGE_KEY) : null;
  } catch {
    return null;
  }
}

export function saveKeyboardPref(open, storage = globalThis.localStorage) {
  try {
    if (storage) storage.setItem(STORAGE_KEY, open ? '1' : '0');
  } catch {
    // memoria locale non scrivibile
  }
}

export function useTouchKeyboard(role = 'totem') {
  const [open, setOpen] = useState(() => loadKeyboardPref() === '1');
  const toggle = () => {
    setOpen((prev) => {
      const next = !prev;
      saveKeyboardPref(next);
      return next;
    });
  };
  const close = () => {
    saveKeyboardPref(false);
    setOpen(false);
  };
  // su un totem Windows senza preferenza salvata un tocco sul campo apre la tastiera da sé
  const onTouchInput = (e) => {
    if (e && e.pointerType === 'touch' && PLATFORM === 'windows' && role === 'totem' && loadKeyboardPref() === null) {
      setOpen(true);
    }
  };
  return { open, toggle, close, onTouchInput };
}

const keepFocus = (e) => e.preventDefault();

export function TouchKeyboard({ value, onChange, onClose }) {
  const press = (key) => onChange(applyKey(value, key));
  return (
    <div class="tastiera" role="group" aria-label={S.keyboard} data-testid="touch-keyboard">
      {ROWS.map((row, ri) => (
        <div class="tk-riga" key={ri}>
          {row.map((k) => (
            <button type="button" key={k} class="tk-tasto" data-testid={`tk-${k}`} onMouseDown={keepFocus} onClick={() => press(k)}>
              {k.toUpperCase()}
            </button>
          ))}
          {ri === ROWS.length - 1 && (
            <button type="button" class="tk-tasto tk-largo" aria-label={S.kbBackspace} data-testid="tk-backspace"
              disabled={!value} onMouseDown={keepFocus} onClick={() => press('BACKSPACE')}>
              <Icon name="indietro" />{S.kbBackspace}
            </button>
          )}
        </div>
      ))}
      <div class="tk-riga">
        <button type="button" class="tk-tasto tk-azione" data-testid="tk-clear" disabled={!value}
          onMouseDown={keepFocus} onClick={() => press('CLEAR')}>
          <Icon name="x" />{S.kbClear}
        </button>
        <button type="button" class="tk-tasto tk-spazio" data-testid="tk-space"
          onMouseDown={keepFocus} onClick={() => press('SPACE')}>
          {S.kbSpace}
        </button>
        <button type="button" class="tk-tasto tk-azione" data-testid="tk-hide"
          onMouseDown={keepFocus} onClick={onClose}>
          <Icon name="giu" />{S.kbHide}
        </button>
      </div>
    </div>
  );
}
