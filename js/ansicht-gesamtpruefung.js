// Gesamtprüfung: Fragen aus dem ganzen Kurs ohne Hilfen. Während der Prüfung gibt es keine Rückmeldung, keine Lösung
// und keine Begründung. Am Ende: Ergebnis je Thema und die falsch beantworteten Fragen mit Lösung, Begründung und
// Quelle. Die Antworten zählen für den Lernstand wie jede andere Antwort.

import { h, ikon } from './dom.js';
import { lernKopf, leer, zurueckLink, knopfLink, balken, quellenBlock, wichtigMarke } from './bausteine.js';
import { baueFrage } from './frage.js';
import { ladeKurs, DatenFehler } from './daten.js';
import { holeStand, fuerKurs, verbucheHandlung, starteLernzeit } from './speicher.js';
import { alleFragen, falschListe, kursZahlen, pruefungsFragen, verbucheAntwort, rundenErgebnis, loesungText } from './logik.js';
import { dauerText, prozent } from './format.js';

const AUSWAHL = [20, 50, 100];
const SEKUNDEN_JE_FRAGE = 30;
const SEITE = 20;               // so viele falsche Fragen zeigt die Auswertung auf einmal

export async function zeigePruefungWahl(ziel, kursId) {
  const kurs = await ladeKurs(kursId);
  const basis = `#/kurs/${kursId}`;
  const gesamt = alleFragen(kurs).length;
  const z = kursZahlen(kurs, holeStand().kurse[kursId]);
  const kopf = h('header', { class: 'seitenkopf' }, zurueckLink(basis, 'Zur Prüfung'), h('p', { class: 'kleintitel' }, kurs.titel), h('h1', { tabindex: -1 }, 'Gesamtprüfung'));
  if (gesamt === 0) {
    ziel.replaceChildren(kopf, leer('Noch keine Fragen', 'Für diese Prüfung gibt es noch keine Fragen.', knopfLink(basis, 'Zur Prüfung')));
    return;
  }
  const zeile = (href, titel, text, pruef) => h('li', {}, h('a', { class: 'themenzeile', href, 'data-pruef': pruef },
    h('span', { class: 'themen-text' }, h('strong', {}, titel), h('span', { class: 'leise' }, text)), ikon('weiter')));
  const themenText = `aus ${kurs.themen.length === 1 ? 'dem einen Thema' : `allen ${kurs.themen.length} Themen`}`;
  ziel.replaceChildren(...[kopf,
    h('p', { class: 'unterzeile' }, 'Fragen aus dem ganzen Kurs, ohne Hilfen: Ob du richtig liegst, siehst du erst am Ende. Dann bekommst du das Ergebnis je Thema und alle falschen Fragen mit Lösung, Begründung und Quelle.'),
    z.offen > 0 ? h('p', { class: 'kasten k-hinweis' }, h('strong', {}, 'Noch nicht alles sicher. '), `${z.offen} von ${z.aufgaben} Aufgaben sitzen noch nicht sicher. Du kannst die Prüfung trotzdem jetzt machen.`) : null,
    h('ul', { class: 'themenliste' },
      AUSWAHL.filter((n) => n < gesamt).map((n) => zeile(`${basis}/pruefung/${n}`, `${n} zufällige Fragen`, `${themenText} · ${dauerText(n * SEKUNDEN_JE_FRAGE)}`, `pruefung-${n}`)),
      zeile(`${basis}/pruefung/alle`, `Alle ${gesamt} Fragen`, `der ganze Kurs · ${dauerText(gesamt * SEKUNDEN_JE_FRAGE)}`, 'pruefung-alle')),
    h('p', { class: 'leise' }, 'Du kannst jederzeit aufhören und auswerten. Jede Antwort zählt für deinen Lernstand, auch wenn du vorher aufhörst.')].filter(Boolean));
}

export async function zeigePruefung(ziel, kursId, wahl) {
  const kurs = await ladeKurs(kursId);
  const basis = `#/kurs/${kursId}`;
  const anzahl = wahl === 'alle' ? null : Number(wahl);
  if (wahl !== 'alle' && !(Number.isInteger(anzahl) && anzahl > 0)) throw new DatenFehler('fehlt', 'Diese Auswahl gibt es nicht.');
  const fragen = pruefungsFragen(kurs, anzahl);
  const ueber = `${kurs.titel} · Gesamtprüfung`;
  if (fragen.length === 0) {
    ziel.replaceChildren(lernKopf({ zurueck: basis, ueber }), h('h1', { class: 'nur-vorlesen', tabindex: -1 }, 'Gesamtprüfung'),
      leer('Noch keine Fragen', 'Für diese Prüfung gibt es noch keine Fragen.', knopfLink(basis, 'Zur Prüfung')));
    return;
  }
  const antworten = [];
  let i = 0;
  let beendet = false;
  starteLernzeit();

  function zeig() {
    if (i >= fragen.length) return ende();
    const e = fragen[i];
    const letzte = i === fragen.length - 1;
    ziel.replaceChildren(...[
      lernKopf({ zurueck: `${basis}/pruefung`, zurueckText: 'Gesamtprüfung', ueber, schritt: i + 1, von: fragen.length, einheit: 'Frage' }),
      h('h1', { class: 'nur-vorlesen', tabindex: -1 }, `Frage ${i + 1} von ${fragen.length}`),
      h('p', { class: 'kleintitel' }, e.thema.titel),
      baueFrage({ kurs, frage: e.frage, still: true, weiterText: letzte ? 'Abgeben und auswerten' : 'Abgeben und weiter',
        beiAntwort: (richtig) => { antworten.push({ thema: e.thema, frage: e.frage, richtig }); verbucheAntwort(fuerKurs(kursId), e.key, richtig); verbucheHandlung(kursId); },
        beiWeiter: () => { i++; zeig(); } }),
      antworten.length ? h('div', { class: 'knoepfe mittig' }, h('button', { type: 'button', class: 'knopf klein ruhig', 'data-pruef': 'pruefung-beenden', onclick: ende }, 'Hier beenden und auswerten')) : null,
    ].filter(Boolean));
    window.scrollTo(0, 0);
    const text = ziel.querySelector('.frage-text');
    if (text) text.focus({ preventScroll: true });
    return undefined;
  }

  function falschEintrag(a) {
    return h('li', { class: 'karte pruef-falsch' },
      h('p', { class: 'kleintitel' }, a.thema.titel),
      a.frage.wichtig ? h('p', { class: 'frage-marken' }, wichtigMarke()) : null,
      h('p', { class: 'pruef-frage' }, a.frage.frage),
      h('p', {}, 'Richtig ist: ', h('strong', {}, loesungText(a.frage))),
      a.frage.begruendung ? h('p', { class: 'text' }, a.frage.begruendung) : null,
      quellenBlock(kurs, a.frage.quellen));
  }

  function ende() {
    if (beendet) return;
    beendet = true;
    const erg = rundenErgebnis(antworten);
    const falsche = antworten.filter((a) => !a.richtig);
    const wichtige = antworten.filter((a) => a.frage.wichtig === true);
    const liste = h('ul', { class: 'kartenliste ohne-punkte', 'data-pruef': 'falsche-liste' });
    const mehr = h('button', { type: 'button', class: 'knopf ruhig breit', 'data-pruef': 'weitere-falsche' });
    let gezeigt = 0;
    const zeigeMehr = () => {
      liste.append(...falsche.slice(gezeigt, gezeigt + SEITE).map(falschEintrag));
      gezeigt = Math.min(falsche.length, gezeigt + SEITE);
      const rest = falsche.length - gezeigt;
      mehr.hidden = rest === 0;
      mehr.textContent = `Weitere ${Math.min(SEITE, rest)} von ${rest} zeigen`;
    };
    mehr.addEventListener('click', zeigeMehr);
    zeigeMehr();
    const offen = falschListe(kurs, holeStand().kurse[kursId]).length;
    const text = erg.gesamt === 0 ? 'Du hast noch keine Frage beantwortet.'
      : erg.richtig === erg.gesamt ? 'Alles richtig. Du hast den Stoff ohne Hilfen sicher abgerufen.'
        : 'Unten stehen alle falschen Fragen mit Lösung. Sie warten auch unter „Falsch beantwortet“ auf dich.';
    ziel.replaceChildren(...[
      lernKopf({ zurueck: basis, ueber }),
      h('section', { class: 'abschluss' }, h('div', { class: 'abschluss-bild', 'aria-hidden': 'true' }, ikon('haken')),
        h('h1', { tabindex: -1 }, 'Prüfung ausgewertet'),
        h('p', { class: 'ergebnis-zahl', 'data-pruef': 'pruefung-ergebnis' }, h('strong', {}, `${erg.richtig} von ${erg.gesamt}`), ` richtig${erg.gesamt ? ` (${prozent(erg.richtig / erg.gesamt)})` : ''}`),
        antworten.length < fragen.length ? h('p', { class: 'leise' }, `Beendet nach ${antworten.length} von ${fragen.length} Fragen.`) : null,
        wichtige.length ? h('p', { class: 'stand-wichtig', 'data-pruef': 'pruefung-wichtig' }, 'Davon besonders wichtig: ', h('strong', {}, `${wichtige.filter((a) => a.richtig).length} von ${wichtige.length}`), ' richtig') : null,
        h('p', { class: 'unterzeile' }, text)),
      erg.themen.length ? h('section', { class: 'karte', 'aria-labelledby': 'gp-themen' }, h('h2', { id: 'gp-themen' }, 'Nach Themen'),
        h('ul', { class: 'ergebnisliste' }, erg.themen.map((t) => h('li', {},
          h('span', { class: 'ergebnis-kopf' }, h('span', {}, t.titel), h('span', { class: 'zahl' }, `${t.richtig} von ${t.gesamt} richtig`)),
          balken(t.richtig / t.gesamt, `${t.titel}: ${t.richtig} von ${t.gesamt} richtig`))))) : null,
      falsche.length ? h('section', { 'aria-labelledby': 'gp-falsch' }, h('h2', { id: 'gp-falsch' }, falsche.length === 1 ? 'Eine Frage war falsch' : `${falsche.length} Fragen waren falsch`), liste, mehr) : null,
      h('div', { class: 'knoepfe spalte' },
        offen > 0 ? knopfLink(`${basis}/quiz/falsch`, offen === 1 ? 'Die falsche Frage jetzt üben' : `${offen} falsche Fragen jetzt üben`, 'haupt breit', 'weiter') : null,
        knopfLink(`${basis}/pruefung`, 'Neue Gesamtprüfung', offen > 0 ? 'ruhig breit' : 'haupt breit'),
        knopfLink(basis, 'Zur Prüfung', 'ruhig breit')),
    ].filter(Boolean));
    window.scrollTo(0, 0);
    ziel.querySelector('h1').focus({ preventScroll: true });
  }

  zeig();
}
