// Eine Karteikarte abfragen: Vorderseite, wenden, sich selbst einschätzen (gewusst, unsicher, nicht gewusst), merken.
// Die Antwort erscheint nie von selbst. Gebraucht von den Karteikarten und von „Alles abfragen“.

import { h, ikon } from './dom.js';
import { quellenBlock, wichtigMarke } from './bausteine.js';
import { holeStand, fuerKurs, sichere } from './speicher.js';
import { abbildungZu } from './schema.js';
import { abbildungsKnopf } from './bildansicht.js';
import { brauchtAbbildung } from './frage.js';
import { markiereKarte } from './logik.js';
import { wechsle } from './hintergrund.js';

const BEWERTUNG = [['nicht', 'Nicht gewusst', 'b-nicht'], ['unsicher', 'Unsicher', 'b-unsicher'], ['gewusst', 'Gewusst', 'b-gewusst']];

// e: { key, karte, thema }. ueberschrift: Text über der Karte. beiBewertung(wert) nach dem Antippen einer Bewertung.
// Rückgabe: Liste der Teile (Zeile mit Merken, Karte, Abbildungsknopf, Aktionsleiste) zum Einsetzen in die Ansicht.
export function baueKarte({ kurs, kursId, e, ueberschrift, beiBewertung }) {
  const gemerkt = () => { const s = holeStand().kurse[kursId]; return !!(s && s.karten[e.key] && s.karten[e.key].markiert); };
  const merkText = h('span', {}, gemerkt() ? 'Gemerkt' : 'Merken');
  const merken = h('button', { type: 'button', class: 'knopf klein ruhig merken', 'aria-pressed': String(gemerkt()), onclick: () => {
    const an = !gemerkt();
    markiereKarte(fuerKurs(kursId), e.key, an);
    sichere();
    merken.setAttribute('aria-pressed', String(an));
    merkText.textContent = an ? 'Gemerkt' : 'Merken';
  } }, ikon('stern'), merkText);
  const zeile = h('div', { class: 'karten-zeile' }, h('span', { class: 'kleintitel' }, ueberschrift), merken);
  const marken = e.karte.wichtig ? h('p', { class: 'frage-marken' }, wichtigMarke()) : null;
  const flaeche = h('div', { class: 'lernkarte-platz' });
  const abbildung = abbildungZu(kurs, e.karte.abbildung);
  const bildVorne = abbildung && brauchtAbbildung(e.karte.vorne);
  const leiste = h('div', { class: 'aktionsleiste' });
  let bewertet = false;

  const wende = () => {
    flaeche.replaceChildren(h('div', { class: 'lernkarte gewendet' },
      h('p', { class: 'lernkarte-frage' }, e.karte.vorne),
      h('p', { class: 'kleintitel' }, 'Antwort'),
      h('p', { class: 'lernkarte-antwort text', tabindex: -1 }, e.karte.hinten),
      abbildung ? h('div', { class: 'bild-zur-aufgabe' }, abbildungsKnopf(abbildung)) : null,
      quellenBlock(kurs, e.karte.quellen)));
    leiste.replaceChildren(h('p', { class: 'leiste-frage', id: 'bew-frage' }, 'Wie gut hast du es gewusst?'),
      h('div', { class: 'bewertung', role: 'group', 'aria-labelledby': 'bew-frage' }, BEWERTUNG.map(([wert, text, klasse]) =>
        h('button', { type: 'button', class: 'knopf ' + klasse, 'data-bewertung': wert, onclick: () => {
          if (bewertet) return;
          bewertet = true;
          beiBewertung(wert);
          wechsle();
        } }, text))));
    flaeche.querySelector('.lernkarte-antwort').focus({ preventScroll: true });
  };

  flaeche.append(h('button', { type: 'button', class: 'lernkarte vorne', 'aria-label': `Frage: ${e.karte.vorne}. Tippen, um die Karte zu wenden.`, onclick: wende },
    h('span', { class: 'lernkarte-text' }, e.karte.vorne), h('span', { class: 'lernkarte-tipp' }, 'Erst überlegen, dann wenden')));
  leiste.append(h('button', { type: 'button', class: 'knopf haupt breit', 'data-pruef': 'wenden', onclick: wende }, 'Antwort zeigen'));
  const bildZeile = bildVorne ? h('div', { class: 'bild-zur-aufgabe karte-vorne-bild' }, abbildungsKnopf(abbildung, 'Abbildung zur Karte ansehen')) : null;
  return [zeile, marken, flaeche, bildZeile, leiste].filter(Boolean);
}
