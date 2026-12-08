// Fortschritt und Einstellungen des angemeldeten Gerätekontos. Liegt im Arbeitsspeicher und wird nach jeder
// Änderung verschlüsselt auf dem Gerät gesichert (tresor.js). Es gibt keinen Server und keinen Abgleich.

import * as tresor from './tresor.js';
import { richteStand, leererStand, kursStand, zeitZuwachs } from './logik.js';

let stand = leererStand();
let kette = Promise.resolve(true);
let beiFehler = () => {};
let letzteHandlung = 0;

export const holeStand = () => stand;
export const fuerKurs = (kursId) => kursStand(stand, kursId);
export function meldeFehlerAn(fn) { beiFehler = fn; }

export async function lade() {
  stand = richteStand(await tresor.ladeNutzerdaten());
  return stand;
}

// Schreibt den Stand. Aufrufe laufen nacheinander, damit kein älterer Stand einen neueren überschreibt.
export function sichere() {
  kette = kette.then(() => tresor.schreibeNutzerdaten(stand)).then((ok) => {
    if (!ok) beiFehler();
    return ok;
  }).catch(() => { beiFehler(); return false; });
  return kette;
}

// Beginn einer Lernansicht: ab jetzt zählt die Lernzeit.
export function starteLernzeit() {
  letzteHandlung = Date.now();
}

// Nach jeder Lernhandlung (Schritt, Antwort, Bewertung): Zeit seit der letzten Handlung gutschreiben, Kurs als zuletzt gelernt merken.
export function verbucheHandlung(kursId) {
  const jetzt = Date.now();
  const ks = fuerKurs(kursId);
  ks.lernzeit = (ks.lernzeit || 0) + zeitZuwachs(letzteHandlung, jetzt);
  letzteHandlung = jetzt;
  ks.zuletzt = new Date(jetzt).toISOString();
  stand.zuletzt = { kurs: kursId, zeit: ks.zuletzt };
  return sichere();
}

export function setzeStufe(stufe) {
  stand.einstellungen.stufe = stufe;
  return sichere();
}

// Inhalt der Exportdatei: der eigene Fortschritt im Klartext, damit man ihn aufbewahren kann.
export function exportDaten() {
  const wer = tresor.angemeldet();
  return { app: 'lernwerk', art: 'fortschritt', v: 1, konto: wer ? wer.name : null, exportiert: new Date().toISOString(), daten: stand };
}
