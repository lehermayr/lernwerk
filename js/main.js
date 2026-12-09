// Einstieg: Anmeldung prüfen, Gerüst mit den vier Bereichen aufbauen, Ansicht zur Adresse (#/…) zeigen.

import { h, ikon, melde } from './dom.js';
import { laedt, fehlerKarte, knopfLink } from './bausteine.js';
import { leereCache } from './daten.js';
import * as speicher from './speicher.js';
import * as tresor from './tresor.js';
import { zeigeAnmeldung } from './ansicht-anmeldung.js';
import { zeigeStart } from './ansicht-start.js';
import { zeigePruefungen, zeigeKurs, zeigeLernstoff, zeigeQuellen } from './ansicht-pruefungen.js';
import { zeigeLektion } from './ansicht-lektion.js';
import { zeigeKartenWahl, zeigeKarten } from './ansicht-karten.js';
import { zeigeQuizWahl, zeigeQuiz } from './ansicht-quiz.js';
import { zeigeAbfrage, zeigeWichtigAbfrage } from './ansicht-abfragen.js';
import { zeigePruefungWahl, zeigePruefung } from './ansicht-gesamtpruefung.js';
import { zeigeFortschritt } from './ansicht-fortschritt.js';
import { zeigeProfil } from './ansicht-profil.js';
import { starteHintergrund, setzeAn as setzeHintergrundAn } from './hintergrund.js';

const K = '([a-z0-9]+)';
// [Muster, Ansicht, Bereich in der Navigation, Lernmodus (am Handy ohne Hauptleiste)]
const ROUTEN = [
  [/^\/?$/, zeigeStart, 'start', false],
  [/^\/pruefungen$/, zeigePruefungen, 'pruefungen', false],
  [new RegExp(`^/kurs/${K}$`), zeigeKurs, 'pruefungen', false],
  [new RegExp(`^/kurs/${K}/lernstoff$`), zeigeLernstoff, 'pruefungen', false],
  [new RegExp(`^/kurs/${K}/quellen$`), zeigeQuellen, 'pruefungen', false],
  [new RegExp(`^/kurs/${K}/thema/([^/]+)$`), zeigeLektion, 'pruefungen', true],
  [new RegExp(`^/kurs/${K}/karten$`), zeigeKartenWahl, 'pruefungen', false],
  [new RegExp(`^/kurs/${K}/karten/([^/]+)$`), zeigeKarten, 'pruefungen', true],
  [new RegExp(`^/kurs/${K}/quiz$`), zeigeQuizWahl, 'pruefungen', false],
  [new RegExp(`^/kurs/${K}/quiz/([^/]+)$`), zeigeQuiz, 'pruefungen', true],
  [new RegExp(`^/kurs/${K}/abfragen/([^/]+)$`), zeigeAbfrage, 'pruefungen', true],
  [new RegExp(`^/kurs/${K}/wichtig$`), zeigeWichtigAbfrage, 'pruefungen', true],
  [new RegExp(`^/kurs/${K}/pruefung$`), zeigePruefungWahl, 'pruefungen', false],
  [new RegExp(`^/kurs/${K}/pruefung/(alle|[0-9]+)$`), zeigePruefung, 'pruefungen', true],
  [/^\/fortschritt$/, zeigeFortschritt, 'fortschritt', false],
  [/^\/profil$/, zeigeProfil, 'profil', false],
];
const BEREICHE = [['start', '#/', 'Start'], ['pruefungen', '#/pruefungen', 'Prüfungen'], ['fortschritt', '#/fortschritt', 'Fortschritt'], ['profil', '#/profil', 'Profil']];

const inhalt = document.getElementById('inhalt');
const nav = document.getElementById('nav');
const netz = document.getElementById('netz');
let lauf = 0;

function decodiere(teil) {
  try { return decodeURIComponent(teil); } catch (e) { return teil; }
}

function baueNav() {
  nav.replaceChildren(
    h('a', { class: 'wortmarke', href: '#/' }, h('img', { src: 'icons/icon.svg', alt: '', width: 32, height: 32 }), h('span', {}, 'Lernwerk')),
    h('ul', {}, BEREICHE.map(([id, href, text]) => h('li', {}, h('a', { href, 'data-bereich': id }, ikon(id), h('span', {}, text))))));
  nav.hidden = false;
}

function zeigeNetz() {
  netz.hidden = navigator.onLine !== false;
}

async function zeige() {
  const meiner = ++lauf;
  const pfad = (location.hash || '#/').slice(1) || '/';
  const treffer = ROUTEN.map((r) => [r, r[0].exec(pfad)]).find(([, m]) => m);
  const [, ansicht, bereich, lernmodus] = treffer ? treffer[0] : [null, null, null, false];
  document.body.classList.toggle('lernmodus', !!lernmodus);
  for (const a of nav.querySelectorAll('[data-bereich]')) {
    if (a.dataset.bereich === bereich) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  if (!ansicht) {
    inhalt.replaceChildren(h('section', { class: 'zustand' }, h('h1', { tabindex: -1 }, 'Diese Seite gibt es nicht'), h('p', {}, 'Die Adresse führt nirgends hin.'), h('div', { class: 'knoepfe mittig' }, knopfLink('#/', 'Zum Start'))));
    return;
  }
  // Jede Ansicht zeichnet auf ein eigenes Blatt. Es kommt nur auf den Bildschirm, wenn inzwischen nicht weitergeblättert wurde.
  const blatt = h('div', { class: 'blatt' });
  const warte = setTimeout(() => { if (meiner === lauf) inhalt.replaceChildren(laedt()); }, 250);
  try {
    await ansicht(blatt, ...treffer[1].slice(1).map(decodiere));
    if (meiner !== lauf) return;
    inhalt.replaceChildren(blatt);
    window.scrollTo(0, 0);
    const kopf = blatt.querySelector('h1');
    if (kopf) kopf.focus({ preventScroll: true });
  } catch (e) {
    if (meiner !== lauf) return;
    if (e && e.art === 'schluessel') {
      // Die Daten wurden mit einem neuen Einladungscode veröffentlicht: Konto behalten, nur den Code erneuern.
      nav.hidden = true;
      document.body.classList.add('abgemeldet');
      zeigeAnmeldung(inhalt, { modus: 'code', beiErfolg: () => { leereCache(); location.reload(); } });
      return;
    }
    if (!(e && e.art)) console.error(e);
    inhalt.replaceChildren(fehlerKarte(e, zeige, pfad === '/' ? null : knopfLink('#/', 'Zum Start', 'ruhig')));
  } finally {
    clearTimeout(warte);
  }
}

async function starte() {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname))) {
    navigator.serviceWorker.register('sw.js').catch(() => { /* ohne Offline-Speicher geht es auch */ });
  }
  window.addEventListener('online', zeigeNetz);
  window.addEventListener('offline', zeigeNetz);
  zeigeNetz();
  starteHintergrund();          // Anmeldeseite: Wahl dieses Geräts; nach der Anmeldung gilt das Konto

  const drin = tresor.verfuegbar() && await tresor.setzeSitzungFort();
  if (!drin) {
    document.body.classList.add('abgemeldet');
    zeigeAnmeldung(inhalt, { beiErfolg: () => { location.hash = '#/'; location.reload(); } });
    return;
  }
  await speicher.lade();
  setzeHintergrundAn(speicher.holeStand().einstellungen.hintergrund !== false);
  speicher.meldeFehlerAn(() => melde('Dein Fortschritt konnte gerade nicht gespeichert werden. Ist der Speicher des Browsers voll oder gesperrt?'));
  baueNav();
  window.addEventListener('hashchange', zeige);
  zeige();
}

starte();
