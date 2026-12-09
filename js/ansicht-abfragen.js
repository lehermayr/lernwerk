// Alles abfragen: geht lückenlos durch alle Fragen und Karten eines Themas oder des ganzen Kurses, die noch nicht
// sicher sitzen. Zuerst nie gesehene, dann falsche, dann einmal richtige; in Runden von RUNDE Aufgaben. Falsche
// Antworten kommen in derselben Runde noch einmal. Nach jeder Runde steht da, was noch offen ist. Es endet erst,
// wenn alles sicher ist (SICHER_AB-mal hintereinander richtig).

import { h, ikon } from './dom.js';
import { lernKopf, knopfLink, balken, leer, bestandListe, aufgabenText, sicherMal } from './bausteine.js';
import { baueFrage } from './frage.js';
import { baueKarte } from './karte.js';
import { ladeKurs, DatenFehler } from './daten.js';
import { holeStand, fuerKurs, verbucheHandlung, starteLernzeit } from './speicher.js';
import { abfrageRunde, auswahlZahlen, kursZahlen, themaZahlen, themaFertig, kursFortschritt, themaFortschritt, verbucheAntwort, bewerteKarte, wichtigerTeil, RUNDE } from './logik.js';
import { prozent } from './format.js';

// So oft kommt eine falsch beantwortete Aufgabe in derselben Runde höchstens wieder.
const MAX_WIEDER = 2;

// „Das Wichtigste abfragen“: dieselbe Rundenlogik, nur mit den als besonders wichtig markierten Fragen und Karten.
export function zeigeWichtigAbfrage(ziel, kursId) {
  return zeigeAbfrage(ziel, kursId, 'alle', { nurWichtig: true });
}

export async function zeigeAbfrage(ziel, kursId, wahl, { nurWichtig = false } = {}) {
  const kurs = await ladeKurs(kursId);
  const thema = wahl === 'alle' ? null : kurs.themen.find((t) => t.id === wahl);
  if (wahl !== 'alle' && !thema) throw new DatenFehler('fehlt', 'Dieses Thema gibt es in dieser Prüfung nicht (mehr).');
  const themaId = thema ? thema.id : null;
  const basis = `#/kurs/${kursId}`;
  const auswahl = nurWichtig ? wichtigerTeil(kurs) : kurs;          // woraus die Runden gebaut werden
  const ueber = `${kurs.titel} · ${nurWichtig ? 'Das Wichtigste' : thema ? thema.titel : 'Ganzer Kurs'}`;
  const kopfOhne = () => lernKopf({ zurueck: basis, zurueckText: 'Zur Prüfung', ueber });
  const zahlen = () => auswahlZahlen(auswahl, holeStand().kurse[kursId], themaId);
  const anteil = (z) => (thema ? themaFortschritt(z) : kursFortschritt(z));
  let rundeNr = 0;

  const zeichne = (...teile) => {
    ziel.replaceChildren(...teile.flat(Infinity).filter(Boolean));
    window.scrollTo(0, 0);
  };
  const fokus = (sel) => { const el = ziel.querySelector(sel); if (el) el.focus({ preventScroll: true }); };

  function runde() {
    const reihe = abfrageRunde(auswahl, holeStand().kurse[kursId], themaId, RUNDE);
    if (reihe.length === 0) return allesSicher(null);
    rundeNr++;
    const geplant = reihe.length;
    const wieder = new Map();
    const erg = { richtig: 0, gesamt: geplant };
    let i = 0;
    starteLernzeit();
    const nochmal = (e) => {
      const n = wieder.get(e.key) || 0;
      if (n < MAX_WIEDER) { wieder.set(e.key, n + 1); reihe.push(e); }
    };

    function zeig() {
      if (i >= reihe.length) return ende(erg, geplant);
      const e = reihe[i];
      const wiederholung = i >= geplant;
      const kopf = lernKopf({ zurueck: basis, zurueckText: 'Zur Prüfung', ueber, schritt: Math.min(i + 1, geplant), von: geplant, einheit: `Runde ${rundeNr} · Aufgabe` });
      const titel = h('h1', { class: 'nur-vorlesen', tabindex: -1 }, `Runde ${rundeNr}, Aufgabe ${Math.min(i + 1, geplant)} von ${geplant}`);
      const ueberschrift = wiederholung ? 'Noch einmal' : e.zustand === 'neu' ? `${e.thema.titel} · neu` : e.thema.titel;
      const weiter = () => { i++; zeig(); };
      if (e.typ === 'frage') {
        zeichne(kopf, titel, h('p', { class: 'kleintitel', 'data-pruef': 'aufgabe-frage' }, ueberschrift),
          baueFrage({ kurs, frage: e.frage, weiterText: 'Weiter',
            beiAntwort: (richtig) => {
              if (richtig && !wiederholung) erg.richtig++;
              verbucheAntwort(fuerKurs(kursId), e.key, richtig);
              verbucheHandlung(kursId);
              if (!richtig) nochmal(e);
            },
            beiWeiter: weiter }));
        fokus('.frage-text');
      } else {
        zeichne(kopf, titel, h('span', { hidden: true, 'data-pruef': 'aufgabe-karte' }),
          baueKarte({ kurs, kursId, e, ueberschrift, beiBewertung: (wert) => {
            if (wert === 'gewusst' && !wiederholung) erg.richtig++;
            bewerteKarte(fuerKurs(kursId), e.key, wert);
            verbucheHandlung(kursId);
            if (wert === 'nicht') nochmal(e);
            weiter();
          } }));
      }
      return undefined;
    }
    zeig();
    return undefined;
  }

  function ende(erg) {
    const z = zahlen();
    if (z.aufgaben > 0 && z.sicher === z.aufgaben) return allesSicher(erg);
    const naechste = Math.min(RUNDE, z.offen);
    zeichne(kopfOhne(),
      h('section', { class: 'abschluss' }, h('div', { class: 'abschluss-bild', 'aria-hidden': 'true' }, ikon('haken')),
        h('h1', { tabindex: -1 }, `Runde ${rundeNr} geschafft`),
        h('p', { class: 'ergebnis-zahl' }, h('strong', {}, `${erg.richtig} von ${erg.gesamt}`), ' beim ersten Mal richtig'),
        h('p', { class: 'unterzeile', 'data-pruef': 'noch-offen' }, z.offen === 1 ? 'Noch eine Aufgabe sitzt nicht sicher.' : `Noch ${z.offen} von ${z.aufgaben} Aufgaben sitzen nicht sicher.`)),
      h('section', { class: 'karte', 'aria-labelledby': 'ab-stand' },
        h('div', { class: 'zeile-kopf' }, h('h2', { id: 'ab-stand' }, nurWichtig ? 'Stand beim Wichtigsten' : thema ? 'Stand in diesem Thema' : 'Stand im ganzen Kurs'), h('span', { class: 'zahl' }, prozent(anteil(z)))),
        balken(anteil(z), 'Anteil sicherer Aufgaben'),
        bestandListe(z),
        h('p', { class: 'leise' }, `Sicher ist eine Aufgabe, wenn du sie ${sicherMal()} hintereinander richtig hast. Was du einmal richtig hattest, kommt deshalb in einer späteren Runde noch einmal.`)),
      h('div', { class: 'knoepfe spalte' },
        h('button', { type: 'button', class: 'knopf haupt breit', 'data-pruef': 'naechste-runde', onclick: runde }, `Nächste Runde (${naechste} ${naechste === 1 ? 'Aufgabe' : 'Aufgaben'})`, ikon('weiter')),
        knopfLink(basis, 'Pause machen', 'ruhig breit')));
    fokus('h1');
    return undefined;
  }

  // Alles sicher (oder nichts abzufragen): sagen, was das heißt, und den nächsten Schritt anbieten.
  function allesSicher(erg) {
    const ks = holeStand().kurse[kursId];
    const z = zahlen();
    if (z.aufgaben === 0) {
      zeichne(kopfOhne(), h('h1', { class: 'nur-vorlesen', tabindex: -1 }, nurWichtig ? 'Das Wichtigste abfragen' : 'Alles abfragen'),
        leer('Hier gibt es nichts abzufragen', nurWichtig ? 'In dieser Prüfung ist nichts als besonders wichtig markiert.' : 'Zu dieser Auswahl gibt es keine Fragen und keine Karten.', knopfLink(basis, 'Zur Prüfung')));
      return;
    }
    let weiter = null;
    if (nurWichtig) {
      const ganz = kursZahlen(kurs, ks);
      if (ganz.sicher < ganz.aufgaben) weiter = knopfLink(`${basis}/abfragen/alle`, `Weiter: Alles abfragen (${ganz.offen} offen)`, 'haupt breit', 'weiter');
    } else if (thema) {
      const nr = kurs.themen.indexOf(thema);
      const naechstes = kurs.themen.slice(nr + 1).concat(kurs.themen.slice(0, nr)).find((t) => !themaFertig(themaZahlen(t, ks)));
      if (naechstes) {
        const nz = themaZahlen(naechstes, ks);
        weiter = !nz.abgeschlossen && naechstes.abschnitte.length
          ? knopfLink(`${basis}/thema/${encodeURIComponent(naechstes.id)}`, `Weiter: ${naechstes.titel}`, 'haupt breit', 'weiter')
          : knopfLink(`${basis}/abfragen/${encodeURIComponent(naechstes.id)}`, `Weiter abfragen: ${naechstes.titel}`, 'haupt breit', 'weiter');
      }
    }
    if (!weiter) weiter = knopfLink(`${basis}/pruefung`, 'Zur Gesamtprüfung', 'haupt breit', 'weiter');
    zeichne(kopfOhne(),
      h('section', { class: 'abschluss' }, h('div', { class: 'abschluss-bild', 'aria-hidden': 'true' }, ikon('haken')),
        h('h1', { tabindex: -1 }, nurWichtig ? 'Das Wichtigste sitzt sicher' : thema ? 'Dieses Thema sitzt sicher' : 'Alles sitzt sicher'),
        h('p', { class: 'unterzeile', 'data-pruef': 'alles-sicher' }, nurWichtig
          ? `Alle ${aufgabenText(z)}, die als besonders wichtig markiert sind, hast du ${sicherMal()} hintereinander richtig.`
          : `Alle ${aufgabenText(z)} ${thema ? `zu „${thema.titel}“` : 'dieser Prüfung'} hast du ${sicherMal()} hintereinander richtig.`),
        erg ? h('p', {}, `Letzte Runde: ${erg.richtig} von ${erg.gesamt} beim ersten Mal richtig.`) : null),
      h('div', { class: 'knoepfe spalte' }, weiter, knopfLink(basis, 'Zur Prüfung', 'ruhig breit')));
    fokus('h1');
  }

  runde();
}
