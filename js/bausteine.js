// Wiederkehrende Teile der Ansichten: Fortschrittsbalken, Status, Quellen, leere und Fehlerzustände, Kopf der Lernansichten.

import { h, ikon } from './dom.js';
import { prozent } from './format.js';
import { STATUS_TEXT, SICHER_AB } from './logik.js';

export function balken(anteil, beschriftung) {
  const wert = Math.round(Math.min(1, Math.max(0, anteil || 0)) * 100);
  const fuellung = h('span', {});
  fuellung.style.setProperty('width', wert + '%');
  return h('div', { class: 'balken', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': wert, 'aria-label': beschriftung || 'Fortschritt' }, fuellung);
}

export function ring(anteil) {
  const el = h('div', { class: 'ring', role: 'img', 'aria-label': `Lernfortschritt ${prozent(anteil)}` }, h('span', {}, prozent(anteil)));
  el.style.setProperty('--anteil', String(Math.round(Math.min(1, Math.max(0, anteil || 0)) * 100)));
  return el;
}

const STATUS_ZEICHEN = { neu: '○', aufbau: '◐', unsicher: '△', gut: '✓' };

// Status immer mit Zeichen und Text, nie nur über Farbe.
export function statusMarke(status) {
  return h('span', { class: 'marke m-' + status }, h('span', { 'aria-hidden': 'true' }, STATUS_ZEICHEN[status] || ''), ' ', STATUS_TEXT[status] || status);
}

const mehrzahl = (n, eins, mehr) => `${n} ${n === 1 ? eins : mehr}`;

// „zweimal“ bei der üblichen Schwelle, sonst „3-mal“ usw.
export const sicherMal = () => ({ 1: 'einmal', 2: 'zweimal', 3: 'dreimal' }[SICHER_AB] || `${SICHER_AB}-mal`);

// „4 Fragen und 3 Karten“ (fehlende Arten fallen weg).
export function aufgabenText(z) {
  return [z.fragen ? mehrzahl(z.fragen, 'Frage', 'Fragen') : null, z.karten ? mehrzahl(z.karten, 'Karte', 'Karten') : null].filter(Boolean).join(' und ') || 'keine Aufgaben';
}

// Ehrlicher Stand der Beherrschung: sicher je Art, nie gesehen, zuletzt falsch, erst einmal richtig.
export function bestandListe(z, ...zusatz) {
  const falsch = (z.fragenFalsch || 0) + (z.kartenFalsch || 0);
  const einmal = (z.fragenUnsicher || 0) + (z.kartenUnsicher || 0);
  return h('ul', { class: 'standliste', 'data-pruef': 'bestand' },
    z.fragen ? h('li', {}, h('strong', {}, `${z.fragenSicher} von ${z.fragen}`), ' Fragen sicher') : null,
    z.karten ? h('li', {}, h('strong', {}, `${z.kartenSicher} von ${z.karten}`), ' Karten sicher') : null,
    z.wichtig ? h('li', { class: 'stand-wichtig', 'data-pruef': 'stand-wichtig' }, ikon('achtung'), h('span', {}, 'Besonders wichtig: ', h('strong', {}, `${z.wichtigSicher} von ${z.wichtig}`), ' sicher')) : null,
    z.nieGesehen ? h('li', {}, `${z.nieGesehen} noch nie gesehen`) : null,
    falsch ? h('li', {}, `${falsch} zuletzt falsch oder nicht gewusst`) : null,
    einmal ? h('li', {}, `${einmal} erst einmal richtig`) : null,
    zusatz.filter(Boolean).map((t) => h('li', {}, t)));
}

// Kennzeichen „Besonders wichtig“ an Karten und Fragen: Zeichen und Text, nicht nur Farbe.
export function wichtigMarke() {
  return h('span', { class: 'marke m-wichtig', 'data-pruef': 'wichtig' }, ikon('achtung'), 'Besonders wichtig');
}

// Die im Heft rot geschriebenen Sätze eines Abschnitts in einem eigenen Kasten.
export function rotKasten(saetze) {
  if (!saetze || saetze.length === 0) return null;
  return h('section', { class: 'kasten k-rot', 'aria-label': 'Im Heft rot markiert, besonders wichtig', 'data-pruef': 'rot-kasten' },
    h('h2', { class: 'k-rot-titel' }, ikon('achtung'), h('span', {}, 'Im Heft rot markiert – besonders wichtig')),
    h('ul', { class: 'k-rot-liste' }, saetze.map((t) => h('li', { class: 'text' }, t))));
}

export function quelleName(kurs, quelleId) {
  const q = kurs.quellen.find((x) => x.id === quelleId);
  return q ? q.name : 'Unbekannte Quelle';
}

export function seitenText(kurs, quelleId, seite) {
  if (seite === null || seite === undefined) return '';
  const q = kurs.quellen.find((x) => x.id === quelleId);
  return `${q && /^(pptx?|praesentation|folien)$/i.test(q.art) ? 'Folie' : 'Seite'} ${seite}`;
}

// Kompakter Quellenhinweis; das Zitat klappt beim Antippen auf.
export function quellenBlock(kurs, quellen) {
  if (!quellen || quellen.length === 0) return h('p', { class: 'quelle-keine' }, ikon('quelle'), ' Ohne Quelle in den Unterlagen.');
  const kurz = quellen.map((q) => [quelleName(kurs, q.quelle_id), seitenText(kurs, q.quelle_id, q.seite)].filter(Boolean).join(', ')).join(' · ');
  return h('details', { class: 'quelle' },
    h('summary', {}, ikon('quelle'), h('span', {}, h('span', { class: 'quelle-wort' }, 'Quelle: '), kurz)),
    quellen.map((q) => h('div', { class: 'quelle-beleg' },
      h('p', { class: 'quelle-ort' }, [quelleName(kurs, q.quelle_id), seitenText(kurs, q.quelle_id, q.seite)].filter(Boolean).join(', ')),
      q.zitat ? h('blockquote', {}, '„' + q.zitat + '“') : h('p', { class: 'leise' }, 'Kein Zitat hinterlegt.'))));
}

export function leer(titel, text, ...aktionen) {
  return h('section', { class: 'zustand' }, h('div', { class: 'zustand-bild', 'aria-hidden': 'true' }, ikon('buch')), h('h2', {}, titel), h('p', {}, text), aktionen.length ? h('div', { class: 'knoepfe mittig' }, aktionen) : null);
}

export function laedt(text = 'Einen Moment …') {
  return h('section', { class: 'zustand laedt', role: 'status' }, h('div', { class: 'punkte', 'aria-hidden': 'true' }, h('i', {}), h('i', {}), h('i', {})), h('p', {}, text));
}

const FEHLER_TITEL = { netz: 'Daten gerade nicht erreichbar', fehlt: 'Nicht gefunden', schluessel: 'Neuer Einladungscode nötig', schema: 'App ist nicht mehr aktuell', format: 'Datei nicht lesbar' };

export function fehlerKarte(fehler, nochmal, ...weitere) {
  const art = fehler && fehler.art;
  const text = art ? fehler.message : 'Das hat gerade nicht funktioniert. Dein bisheriger Fortschritt ist gespeichert.';
  return h('section', { class: 'zustand fehler', role: 'alert' },
    h('div', { class: 'zustand-bild', 'aria-hidden': 'true' }, ikon('info')),
    h('h2', {}, FEHLER_TITEL[art] || 'Das hat nicht geklappt'),
    h('p', {}, text),
    art === 'netz' ? h('p', { class: 'leise' }, 'Inhalte, die du schon einmal geöffnet hast, bleiben ohne Netz verfügbar.') : null,
    h('div', { class: 'knoepfe mittig' }, nochmal ? h('button', { type: 'button', class: 'knopf haupt', onclick: nochmal }, 'Erneut versuchen') : null, weitere));
}

export function knopfLink(href, text, klasse = 'haupt', symbol = null) {
  return h('a', { class: 'knopf ' + klasse, href }, text, symbol ? ikon(symbol) : null);
}

export function zurueckLink(href, text) {
  return h('a', { class: 'zurueck', href }, ikon('zurueck'), h('span', {}, text));
}

// Kopf der Lernansichten: Zurück zur Prüfung, wo man ist, Schritt x von y mit Balken.
export function lernKopf({ zurueck, zurueckText, ueber, schritt, von, einheit = 'Schritt' }) {
  return h('header', { class: 'lernkopf' },
    h('div', { class: 'lernkopf-zeile' }, zurueckLink(zurueck, zurueckText || 'Zur Prüfung'), h('span', { class: 'lernkopf-ueber' }, ueber)),
    von ? h('div', { class: 'lernkopf-stand' }, balken(schritt / von, `${einheit} ${schritt} von ${von}`), h('span', { class: 'lernkopf-zahl' }, `${einheit} ${schritt} von ${von}`)) : null);
}

export function feld(id, name, attrs, hilfe) {
  return h('div', { class: 'feld' }, h('label', { for: id }, name), h('input', { id, name: id, 'aria-describedby': hilfe ? id + '-hilfe' : null, ...attrs }), hilfe ? h('small', { id: id + '-hilfe' }, hilfe) : null);
}
