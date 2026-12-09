// Fortschritt je Prüfung und Thema: Fragen und Karten sicher, nie gesehen, gelesen, Lernzeit grob. Keine Punkte, keine Level.

import { h } from './dom.js';
import { balken, statusMarke, leer, sicherMal } from './bausteine.js';
import { ladeIndex, ladeKurs } from './daten.js';
import { holeStand } from './speicher.js';
import { kursZahlen, kursZahlenAusIndex, kursFortschritt, themaZahlen, themaStatus, themaFortschritt, ordneKurse } from './logik.js';
import { dauerText, prozent } from './format.js';

export async function zeigeFortschritt(ziel) {
  const index = await ladeIndex();
  const stand = holeStand();
  const kopf = h('header', { class: 'seitenkopf' }, h('h1', { tabindex: -1 }, 'Dein Fortschritt'),
    h('p', { class: 'unterzeile' }, 'Hier siehst du, was schon sitzt und wo sich eine Wiederholung lohnt.'));
  if (index.kurse.length === 0) {
    ziel.replaceChildren(kopf, leer('Noch nichts zu zeigen', 'Sobald eine Prüfung veröffentlicht ist und du lernst, erscheint dein Fortschritt hier.'));
    return;
  }
  const kurse = ordneKurse(index.kurse, stand.kurse);
  const geladen = await Promise.all(kurse.map((k) => ladeKurs(k.id).catch(() => null)));

  const bloecke = kurse.map((eintrag, i) => {
    const kurs = geladen[i];
    const ks = stand.kurse[eintrag.id];
    const z = kurs ? kursZahlen(kurs, ks) : kursZahlenAusIndex(eintrag, ks);
    const anteil = kursFortschritt(z);
    return h('section', { class: 'karte fortschrittkarte', 'aria-labelledby': 'fk-' + eintrag.id },
      h('div', { class: 'zeile-kopf' }, h('h2', { id: 'fk-' + eintrag.id }, h('a', { href: `#/kurs/${eintrag.id}` }, eintrag.titel)), h('span', { class: 'zahl gross' }, prozent(anteil))),
      balken(anteil, `Lernfortschritt ${eintrag.titel}`),
      h('dl', { class: 'kennzahlen' },
        h('div', {}, h('dt', {}, 'Fragen sicher'), h('dd', {}, `${z.fragenSicher} von ${z.fragen}`)),
        h('div', {}, h('dt', {}, 'Karten sicher'), h('dd', {}, `${z.kartenSicher} von ${z.karten}`)),
        h('div', {}, h('dt', {}, 'Noch nie gesehen'), h('dd', {}, String(z.nieGesehen))),
        h('div', {}, h('dt', {}, 'Themen gelesen'), h('dd', {}, `${z.themenGelesen} von ${z.themen}`)),
        z.themenFertig !== null ? h('div', {}, h('dt', {}, 'Themen ganz sicher'), h('dd', {}, `${z.themenFertig} von ${z.themen}`)) : null,
        h('div', {}, h('dt', {}, 'Lernzeit'), h('dd', {}, dauerText(ks ? ks.lernzeit : 0)))),
      kurs
        ? h('ul', { class: 'themenstand' }, kurs.themen.map((t) => {
          const tz = themaZahlen(t, ks);
          return h('li', {},
            h('div', { class: 'themenstand-kopf' }, h('a', { href: `#/kurs/${kurs.id}/thema/${encodeURIComponent(t.id)}` }, t.titel), statusMarke(themaStatus(tz))),
            balken(themaFortschritt(tz), `Sicher in ${t.titel}`),
            h('p', { class: 'leise' }, [`Gelesen ${tz.gelesen}/${tz.abschnitte}`, tz.fragen ? `Fragen sicher ${tz.fragenSicher}/${tz.fragen}` : null,
              tz.karten ? `Karten sicher ${tz.kartenSicher}/${tz.karten}` : null, tz.nieGesehen ? `${tz.nieGesehen} nie gesehen` : null].filter(Boolean).join(' · ')));
        }))
        : h('p', { class: 'leise' }, 'Die Themen dieser Prüfung sind gerade nicht ladbar. Die Zahlen oben stammen aus deinem gespeicherten Stand.'));
  });

  ziel.replaceChildren(kopf, ...bloecke,
    h('details', { class: 'klappe' }, h('summary', {}, 'Wie wird der Fortschritt berechnet?'),
      h('p', {}, `Gezählt wird nur, was sicher sitzt: Eine Frage ist sicher, wenn du sie ${sicherMal()} hintereinander richtig beantwortet hast, eine Karte, wenn du sie ${sicherMal()} hintereinander gewusst hast. Eine falsche Antwort setzt das wieder zurück.`),
      h('p', {}, 'Der Fortschritt ist der Anteil der sicheren Fragen und Karten an allen. Lesen allein zählt nicht. 100 % und „Alles sicher“ gibt es erst, wenn wirklich jede Frage und jede Karte sicher ist.'),
      h('p', {}, 'Die Lernzeit ist grob gemessen: Gezählt wird die Zeit zwischen deinen Lernschritten, Pausen über zwei Minuten zählen nicht. Zeit ist kein Ersatz für Verständnis.'),
      h('p', {}, 'Das ist eine Übungshilfe auf Basis deiner Unterlagen und keine Vorhersage für das Prüfungsergebnis.')));
}
