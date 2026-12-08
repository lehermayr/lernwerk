// Fortschritt je Prüfung und Thema: gelesen, Karten gewusst, Fragen richtig, Lernzeit grob. Keine Punkte, keine Level.

import { h } from './dom.js';
import { balken, statusMarke, leer } from './bausteine.js';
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
        h('div', {}, h('dt', {}, 'Themen gelesen'), h('dd', {}, `${z.themenFertig} von ${z.themen}`)),
        h('div', {}, h('dt', {}, 'Karten gewusst'), h('dd', {}, `${z.gewusst} von ${z.karten}`)),
        h('div', {}, h('dt', {}, 'Fragen richtig'), h('dd', {}, `${z.richtig} von ${z.fragen}`)),
        h('div', {}, h('dt', {}, 'Lernzeit'), h('dd', {}, dauerText(ks ? ks.lernzeit : 0)))),
      kurs
        ? h('ul', { class: 'themenstand' }, kurs.themen.map((t) => {
          const tz = themaZahlen(t, ks);
          return h('li', {},
            h('div', { class: 'themenstand-kopf' }, h('a', { href: `#/kurs/${kurs.id}/thema/${encodeURIComponent(t.id)}` }, t.titel), statusMarke(themaStatus(tz))),
            balken(themaFortschritt(tz), `Fortschritt ${t.titel}`),
            h('p', { class: 'leise' }, `Gelesen ${tz.gelesen}/${tz.abschnitte} · Karten gewusst ${tz.gewusst}/${tz.karten} · Fragen richtig ${tz.richtig}/${tz.fragen}`));
        }))
        : h('p', { class: 'leise' }, 'Die Themen dieser Prüfung sind gerade nicht ladbar. Die Zahlen oben stammen aus deinem gespeicherten Stand.'));
  });

  ziel.replaceChildren(kopf, ...bloecke,
    h('details', { class: 'klappe' }, h('summary', {}, 'Wie wird der Fortschritt berechnet?'),
      h('p', {}, 'Der Fortschritt einer Prüfung ist der Durchschnitt aus drei Anteilen: abgeschlossene Themen, gewusste Karten und zuletzt richtig beantwortete Fragen.'),
      h('p', {}, 'Die Lernzeit ist grob gemessen: Gezählt wird die Zeit zwischen deinen Lernschritten, Pausen über zwei Minuten zählen nicht. Zeit ist kein Ersatz für Verständnis.'),
      h('p', {}, 'Das ist eine Übungshilfe auf Basis deiner Unterlagen und keine Vorhersage für das Prüfungsergebnis.')));
}
