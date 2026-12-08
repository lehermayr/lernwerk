// Start: die eine wichtigste nächste Lernaktion, die nächste Prüfung, die aktiven Prüfungen. Keine Statistik-Wand.

import { h, ikon } from './dom.js';
import { leer } from './bausteine.js';
import { ladeIndex, ladeKurs } from './daten.js';
import { holeStand } from './speicher.js';
import { naechsteAktion, aktionZiel, ordneKurse, naechstePruefung } from './logik.js';
import { datumLang, tageBis, tageText } from './format.js';
import { kursKarte } from './ansicht-pruefungen.js';
import * as tresor from './tresor.js';

export async function zeigeStart(ziel) {
  const index = await ladeIndex();
  const stand = holeStand();
  const wer = tresor.angemeldet();
  const hatGelernt = Object.values(stand.kurse).some((k) => k.zuletzt);
  const kopf = h('header', { class: 'seitenkopf' },
    h('h1', { tabindex: -1 }, hatGelernt ? `Schön, dass du wieder da bist, ${wer.name}.` : `Hallo ${wer.name}!`),
    h('p', { class: 'unterzeile' }, hatGelernt ? 'Wir machen dort weiter, wo es sinnvoll ist.' : 'Was möchtest du heute schaffen?'));

  if (index.kurse.length === 0) {
    ziel.replaceChildren(kopf, leer('Noch keine Lernwelt da', 'Hier ist noch keine Prüfung veröffentlicht. Sobald eine da ist, erscheint sie auf dieser Seite.',
      h('button', { type: 'button', class: 'knopf haupt', onclick: () => location.reload() }, 'Neu laden')));
    return;
  }

  const kurse = ordneKurse(index.kurse, stand.kurse);
  const wahl = (stand.zuletzt && kurse.find((k) => k.id === stand.zuletzt.kurs)) || kurse[0];
  let held;
  try {
    const kurs = await ladeKurs(wahl.id);
    const aktion = naechsteAktion(kurs, stand.kurse[wahl.id]);
    held = aktion
      ? h('section', { class: 'held', 'aria-labelledby': 'held-titel' },
        h('p', { class: 'held-ueber' }, hatGelernt ? 'Weiterlernen' : 'Dein erster Schritt', ' · ', wahl.titel),
        h('h2', { id: 'held-titel' }, aktion.titel),
        h('p', { class: 'held-grund' }, aktion.grund),
        h('a', { class: 'knopf hell', href: aktionZiel(wahl.id, aktion), 'data-pruef': 'weiterlernen' }, aktion.knopf, ikon('weiter')))
      : null;
  } catch (e) {
    // Der Kurs ist gerade nicht ladbar (z. B. ohne Netz und noch nie geöffnet): ruhig bleiben, die Prüfung trotzdem anbieten.
    held = h('section', { class: 'held' },
      h('p', { class: 'held-ueber' }, 'Weiterlernen · ', wahl.titel),
      h('h2', {}, 'Prüfung öffnen'),
      h('p', { class: 'held-grund' }, 'Der nächste Schritt lässt sich gerade nicht berechnen. Öffne die Prüfung, um weiterzumachen.'),
      h('a', { class: 'knopf hell', href: `#/kurs/${wahl.id}` }, 'Zur Prüfung', ikon('weiter')));
  }

  const naechste = naechstePruefung(index.kurse);
  const termin = naechste
    ? h('a', { class: 'karte termin', href: `#/kurs/${naechste.id}` },
      h('span', { class: 'termin-bild', 'aria-hidden': 'true' }, ikon('uhr')),
      h('span', { class: 'termin-text' }, h('span', { class: 'kleintitel' }, 'Nächste Prüfung'), h('strong', {}, naechste.titel), h('span', {}, `${datumLang(naechste.pruefungsdatum)} · ${tageText(tageBis(naechste.pruefungsdatum))}`)),
      ikon('weiter'))
    : null;

  ziel.replaceChildren(...[kopf, held, termin,
    h('section', { 'aria-labelledby': 'start-pruefungen' },
      h('div', { class: 'zeile-kopf' }, h('h2', { id: 'start-pruefungen' }, 'Deine Prüfungen'), kurse.length > 3 ? h('a', { href: '#/pruefungen' }, 'Alle ansehen') : null),
      h('div', { class: 'kartenliste' }, kurse.slice(0, 3).map((k) => kursKarte(k, stand.kurse[k.id], true))))].filter(Boolean));
}
