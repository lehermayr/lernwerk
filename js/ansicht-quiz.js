// Quiz: eine Frage je Bildschirm, nach Thema, gemischt oder nur die falsch beantworteten.
// Am Ende steht ein Ergebnis nach Themen, ohne Punkteabzug und ohne Beschämung.

import { h, ikon } from './dom.js';
import { lernKopf, leer, zurueckLink, knopfLink, balken } from './bausteine.js';
import { baueFrage } from './frage.js';
import { ladeKurs, DatenFehler } from './daten.js';
import { holeStand, fuerKurs, verbucheHandlung, starteLernzeit } from './speicher.js';
import { alleFragen, falschListe, waehleFragen, mische, verbucheAntwort, rundenErgebnis, ergebnisText, themaZahlen } from './logik.js';

const MAX = 10;

export async function zeigeQuizWahl(ziel, kursId) {
  const kurs = await ladeKurs(kursId);
  const ks = holeStand().kurse[kursId];
  const basis = `#/kurs/${kursId}`;
  const gesamt = alleFragen(kurs).length;
  const falsch = falschListe(kurs, ks).length;
  const kopf = h('header', { class: 'seitenkopf' }, zurueckLink(basis, 'Zur Prüfung'), h('p', { class: 'kleintitel' }, kurs.titel), h('h1', { tabindex: -1 }, 'Quiz'));
  if (gesamt === 0) {
    ziel.replaceChildren(kopf, leer('Noch keine Fragen', 'Für diese Prüfung gibt es noch keine Quizfragen.', knopfLink(basis, 'Zur Prüfung')));
    return;
  }
  const zeile = (href, titel, text) => h('li', {}, h('a', { class: 'themenzeile', href }, h('span', { class: 'themen-text' }, h('strong', {}, titel), h('span', { class: 'leise' }, text)), ikon('weiter')));
  ziel.replaceChildren(kopf,
    h('p', { class: 'unterzeile' }, 'Nach jeder Antwort siehst du die Lösung, die Begründung und die Quelle. Fehler kosten nichts.'),
    h('p', { class: 'leise' }, `Ein Quiz ist eine kurze Runde mit ${MAX} Fragen. Um wirklich jede Frage und Karte sicher zu lernen, nimm „Alles abfragen“.`),
    h('div', { class: 'knoepfe' }, knopfLink(`${basis}/quiz/alle`, `Gemischtes Quiz (${Math.min(MAX, gesamt)} Fragen)`, 'haupt', 'weiter'),
      knopfLink(`${basis}/abfragen/alle`, 'Alles abfragen', 'ruhig', 'weiter')),
    h('h2', {}, 'Nach Thema'),
    h('ul', { class: 'themenliste' },
      kurs.themen.filter((t) => t.fragen.length).map((t) => {
        const z = themaZahlen(t, ks);
        return zeile(`${basis}/quiz/${encodeURIComponent(t.id)}`, t.titel, `${z.fragenSicher} von ${z.fragen} sicher${z.fragenNeu ? ` · ${z.fragenNeu} noch nie gesehen` : ''}`);
      }),
      zeile(`${basis}/quiz/falsch`, 'Falsch beantwortet', falsch === 0 ? 'Gerade nichts offen' : falsch === 1 ? '1 Frage wartet' : `${falsch} Fragen warten`)));
}

export async function zeigeQuiz(ziel, kursId, wahl) {
  const kurs = await ladeKurs(kursId);
  const basis = `#/kurs/${kursId}`;
  const thema = wahl === 'alle' || wahl === 'falsch' ? null : kurs.themen.find((t) => t.id === wahl);
  if (wahl !== 'alle' && wahl !== 'falsch' && !thema) throw new DatenFehler('fehlt', 'Dieses Thema gibt es in dieser Prüfung nicht (mehr).');
  const ueber = `${kurs.titel} · ${thema ? thema.titel : wahl === 'falsch' ? 'Falsch beantwortet' : 'Gemischt'}`;
  const zurueck = wahl === 'falsch' ? basis : `${basis}/quiz`;
  const zurueckText = wahl === 'falsch' ? 'Zur Prüfung' : 'Quiz';

  function runde() {
    const ks = holeStand().kurse[kursId];
    const fragen = wahl === 'falsch' ? mische(falschListe(kurs, ks)) : waehleFragen(alleFragen(kurs, thema ? thema.id : null), ks, MAX);
    if (fragen.length === 0) {
      ziel.replaceChildren(lernKopf({ zurueck, zurueckText, ueber }), h('h1', { class: 'nur-vorlesen', tabindex: -1 }, wahl === 'falsch' ? 'Falsch beantwortet' : 'Quiz'),
        wahl === 'falsch'
          ? leer('Gerade nichts offen', 'Hier landen Fragen, die du falsch beantwortet hast. Sie verschwinden wieder, sobald du sie richtig beantwortest.', knopfLink(`${basis}/quiz`, 'Ein Quiz starten'))
          : leer('Noch keine Fragen', 'Zu dieser Auswahl gibt es keine Fragen.', knopfLink(`${basis}/quiz`, 'Anderes Quiz wählen')));
      window.scrollTo(0, 0);
      return;
    }
    const antworten = [];
    let i = 0;
    starteLernzeit();

    function zeig() {
      if (i >= fragen.length) return ende();
      const e = fragen[i];
      ziel.replaceChildren(lernKopf({ zurueck, zurueckText, ueber, schritt: i + 1, von: fragen.length, einheit: 'Frage' }),
        h('h1', { class: 'nur-vorlesen', tabindex: -1 }, `Frage ${i + 1} von ${fragen.length}`),
        h('p', { class: 'kleintitel' }, e.thema.titel),
        baueFrage({ kurs, frage: e.frage, weiterText: i === fragen.length - 1 ? 'Zum Ergebnis' : 'Nächste Frage',
          beiAntwort: (richtig) => { antworten.push({ thema: e.thema, richtig }); verbucheAntwort(fuerKurs(kursId), e.key, richtig); verbucheHandlung(kursId); },
          beiWeiter: () => { i++; zeig(); } }));
      window.scrollTo(0, 0);
      ziel.querySelector('.frage-text').focus({ preventScroll: true });
      return undefined;
    }

    function ende() {
      const erg = rundenErgebnis(antworten);
      const offen = falschListe(kurs, holeStand().kurse[kursId]).length;
      ziel.replaceChildren(lernKopf({ zurueck, zurueckText, ueber }),
        h('section', { class: 'abschluss' }, h('div', { class: 'abschluss-bild', 'aria-hidden': 'true' }, ikon('haken')),
          h('h1', { tabindex: -1 }, 'Quiz geschafft'),
          h('p', { class: 'ergebnis-zahl' }, h('strong', {}, `${erg.richtig} von ${erg.gesamt}`), ' richtig'),
          h('p', { class: 'unterzeile' }, ergebnisText(erg))),
        h('section', { class: 'karte', 'aria-labelledby': 'erg-themen' }, h('h2', { id: 'erg-themen' }, 'Nach Themen'),
          h('ul', { class: 'ergebnisliste' }, erg.themen.map((t) => h('li', {},
            h('span', { class: 'ergebnis-kopf' }, h('span', {}, t.titel), h('span', { class: 'zahl' }, `${t.richtig} von ${t.gesamt} richtig`)),
            balken(t.richtig / t.gesamt, `${t.titel}: ${t.richtig} von ${t.gesamt} richtig`))))),
        h('div', { class: 'knoepfe spalte' },
          offen > 0 && wahl !== 'falsch' ? knopfLink(`${basis}/quiz/falsch`, offen === 1 ? 'Die falsche Frage noch einmal üben' : `${offen} falsche Fragen noch einmal üben`, 'haupt breit', 'weiter') : null,
          offen > 0 && wahl === 'falsch' ? h('button', { type: 'button', class: 'knopf haupt breit', onclick: runde }, 'Offene Fragen noch einmal') : null,
          wahl !== 'falsch' ? h('button', { type: 'button', class: 'knopf breit ' + (offen > 0 ? 'ruhig' : 'haupt'), onclick: runde }, 'Neues Quiz') : null,
          knopfLink(basis, 'Zur Prüfung', 'ruhig breit')));
      window.scrollTo(0, 0);
      ziel.querySelector('h1').focus({ preventScroll: true });
    }

    zeig();
  }

  runde();
}
