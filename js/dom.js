// Bausteine für die Oberfläche. Inhalte werden immer als Text eingesetzt (nie als HTML), weil Kurstexte fremde Daten sind.

// h('div', { class: 'x', onclick: fn, hidden: true }, 'Text', kind, [kinder])
export function h(tag, attrs, ...kinder) {
  const el = document.createElement(tag);
  for (const [name, wert] of Object.entries(attrs || {})) {
    if (wert === null || wert === undefined || wert === false) continue;
    if (name.startsWith('on') && typeof wert === 'function') el.addEventListener(name.slice(2), wert);
    else if (wert === true) el.setAttribute(name, '');
    else el.setAttribute(name, String(wert));
  }
  haenge(el, kinder);
  return el;
}

export function haenge(el, kinder) {
  for (const k of kinder.flat(Infinity)) {
    if (k === null || k === undefined || k === false || k === '') continue;
    el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
  return el;
}

// Linien-Icons (eigene Zeichnung, 24er-Raster). Nur feste Pfade aus dieser Datei, keine Daten.
const PFADE = {
  start: ['M4 11.5 12 4l8 7.5', 'M6.5 10v9.5h11V10'],
  pruefungen: ['M4 7.5 12 4l8 3.5-8 3.5z', 'M4 12l8 3.5 8-3.5', 'M4 16.5 12 20l8-3.5'],
  fortschritt: ['M5 20V11', 'M12 20V5', 'M19 20v-6'],
  profil: ['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M4.5 20c1-3.5 4-5 7.5-5s6.5 1.5 7.5 5'],
  zurueck: ['M14.5 5.5 8 12l6.5 6.5'],
  weiter: ['M9.5 5.5 16 12l-6.5 6.5'],
  buch: ['M4.5 5.5c2.5-1 5-1 7.5.5v13c-2.5-1.500-5-1.500-7.500-.5z', 'M19.500 5.500c-2.500-1-5-1-7.500.5v13c2.500-1.500 5-1.500 7.500-.5z'],
  karten: ['M7 8.500h11.500a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V9.500a1 1 0 0 1 1-1z', 'M4.500 15.500V6a1 1 0 0 1 1-1H16'],
  quiz: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M9.500 9.500a2.500 2.500 0 1 1 3.700 2.200c-.800.500-1.200 1-1.200 1.800', 'M12 16.700v.100'],
  wiederholen: ['M19.500 12a7.500 7.500 0 1 1-2.400-5.500', 'M19.500 4.500v4h-4'],
  stern: ['M12 4l2.400 5 5.400.700-4 3.800 1 5.400L12 16.300 7.200 18.900l1-5.400-4-3.800 5.400-.700z'],
  haken: ['M5 12.500 10 17.500 19 7.500'],
  kreuz: ['M6.500 6.500 17.500 17.500', 'M17.500 6.500 6.500 17.500'],
  quelle: ['M7 3.500h7l4 4V20a.500.500 0 0 1-.5.500H7a.500.500 0 0 1-.5-.5V4a.500.500 0 0 1 .5-.5z', 'M14 3.500v4h4', 'M9.500 12.500h5', 'M9.500 16h5'],
  info: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M12 11v5.500', 'M12 7.700v.100'],
  achtung: ['M12 3.500 21 19.500H3z', 'M12 9.500v4.500', 'M12 16.800v.100'],
  uhr: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M12 7.500V12l3 2'],
  laden: ['M12 4v10', 'M7.500 10.500 12 15l4.500-4.500', 'M5 19.500h14'],
  birne: ['M9 17.500h6', 'M10 20.500h4', 'M8.500 14.500a6 6 0 1 1 7 0c-.700.600-1 1.300-1 2v1h-5v-1c0-.700-.300-1.400-1-2z'],
  ziel: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M12 16.500a4.500 4.500 0 1 0 0-9 4.500 4.500 0 0 0 0 9z', 'M12 12v.100'],
  bild: ['M5 4.500h14a.500.500 0 0 1 .5.5v14a.500.500 0 0 1-.5.5H5a.500.500 0 0 1-.5-.5V5a.500.500 0 0 1 .5-.5z', 'M4.500 16l4.500-4.500 4 4 2.500-2.500 4 4', 'M15.500 8.500v.100'],
  plus: ['M12 5.500v13', 'M5.500 12h13'],
  minus: ['M5.500 12h13'],
  einpassen: ['M4.500 9V4.500H9', 'M15 4.500h4.500V9', 'M19.500 15v4.500H15', 'M9 19.500H4.500V15'],
  wolke: ['M7 18.500h10a4 4 0 0 0 .5-7.970A5.500 5.500 0 0 0 7 9.500a4.500 4.500 0 0 0 0 9z'],
  geraet: ['M8 3.500h8a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1z', 'M11 17.500h2'],
};

export function ikon(name, klasse = '') {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'ikon ' + klasse);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  for (const d of PFADE[name] || []) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    svg.append(p);
  }
  return svg;
}

let toastZeit = null;
export function melde(text) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = text;
  t.classList.add('sichtbar');
  clearTimeout(toastZeit);
  toastZeit = setTimeout(() => t.classList.remove('sichtbar'), 4200);
}
