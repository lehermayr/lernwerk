// Lerneinheit eines Themas in kurzen Schritten: Lernziele, Abschnitte (drei Erklärstufen), Zusammenfassung,
// Abschluss mit dem Weg in „Alles abfragen“ zu diesem Thema. Der Schritt wird gemerkt, damit man nach einer Pause an derselben Stelle weitermacht.

import { h, ikon } from './dom.js';
import { lernKopf, quellenBlock, knopfLink, bestandListe, aufgabenText, sicherMal, rotKasten } from './bausteine.js';
import { abbildungsReihe } from './bildansicht.js';
import { ladeKurs, DatenFehler } from './daten.js';
import { holeStand, fuerKurs, sichere, verbucheHandlung, starteLernzeit, setzeStufe } from './speicher.js';
import { STUFEN, merkeSchritt, merkeGelesen, schliesseThemaAb, themaZahlen, themaFertig } from './logik.js';
import { leseMinuten } from './format.js';

const STUFEN_TEXT = { einfach: 'Ganz einfach', beispiel: 'Mit Beispiel', genauer: 'Genauer' };

function abschnittAnsicht(kurs, a) {
  const stufen = STUFEN.filter((s) => a[s].trim() !== '');
  const text = h('p', { class: 'text lesetext', 'aria-live': 'polite' });
  const waehle = (s) => { text.textContent = a[s]; };
  const gemerkt = holeStand().einstellungen.stufe;
  let aktuell = stufen.includes(gemerkt) ? gemerkt : stufen[0];
  const umschalter = stufen.length > 1
    ? h('div', { class: 'umschalter', role: 'radiogroup', 'aria-label': 'Wie soll erklärt werden?' }, stufen.map((s) => {
      const feld = h('input', { type: 'radio', name: 'stufe', id: 'stufe-' + s, value: s, checked: s === aktuell,
        onchange: () => { aktuell = s; waehle(s); setzeStufe(s); } });
      return h('label', { for: 'stufe-' + s }, feld, h('span', {}, STUFEN_TEXT[s]));
    }))
    : null;
  if (aktuell) waehle(aktuell);
  return [
    h('h1', { tabindex: -1 }, a.titel),
    a.ergaenzung ? h('p', { class: 'kasten k-ergaenzung' }, h('strong', {}, 'Ergänzung. '), 'Das steht nicht in deinen Unterlagen. Es hilft beim Verstehen, ist aber vielleicht kein Prüfungsstoff.') : null,
    a.pruefen ? h('p', { class: 'kasten k-hinweis' }, h('strong', {}, 'Bitte prüfen. '), 'Die Quelle für diesen Abschnitt ist unklar. Vergleich ihn mit deinen Unterlagen oder frag nach.') : null,
    umschalter,
    aktuell ? text : h('p', { class: 'leise' }, 'Zu diesem Abschnitt gibt es noch keinen Text.'),
    rotKasten(a.rot),
    abbildungsReihe(a.abbildungen),
    a.begriffe.length ? h('section', { class: 'begriffe', 'aria-label': 'Begriffe' }, h('h2', {}, 'Begriffe'),
      h('dl', {}, a.begriffe.map((b) => [h('dt', {}, b.begriff), h('dd', {}, b.erklaerung)]))) : null,
    a.merkhilfe ? h('section', { class: 'merkhilfe', 'aria-label': 'Merkhilfe' }, h('h2', {}, ikon('birne'), 'Merkhilfe'),
      h('p', { class: 'merk-text' }, a.merkhilfe.text), a.merkhilfe.erklaerung ? h('p', { class: 'text' }, a.merkhilfe.erklaerung) : null) : null,
    a.ergaenzung && a.quellen.length === 0 ? null : quellenBlock(kurs, a.quellen),
  ];
}

export async function zeigeLektion(ziel, kursId, themaId) {
  const kurs = await ladeKurs(kursId);
  const nr = kurs.themen.findIndex((t) => t.id === themaId);
  if (nr < 0) throw new DatenFehler('fehlt', 'Dieses Thema gibt es in dieser Prüfung nicht (mehr).');
  const thema = kurs.themen[nr];
  const basis = `#/kurs/${kursId}`;
  // Nach dem Lesen führt die Lerneinheit in „Alles abfragen“ zu diesem Thema: Gelernt ist es erst, wenn alles sicher sitzt.
  const schritte = [{ art: 'ziele' }, ...thema.abschnitte.map((a) => ({ art: 'abschnitt', a })),
    ...(thema.zusammenfassung.length ? [{ art: 'zusammenfassung' }] : [])];
  const vorher = holeStand().kurse[kursId];
  const gemerkt = vorher && vorher.themen[themaId] && !vorher.themen[themaId].abgeschlossen ? Number(vorher.themen[themaId].schritt) || 0 : 0;
  const abfragen = `${basis}/abfragen/${encodeURIComponent(themaId)}`;
  starteLernzeit();

  const kopf = (i, zusatz) => lernKopf({ zurueck: basis, ueber: `${kurs.titel} · Thema ${nr + 1} von ${kurs.themen.length}`, schritt: i + 1, von: schritte.length, ...zusatz });
  const leiste = (...knoepfe) => h('div', { class: 'aktionsleiste' }, knoepfe);
  const zeichne = (...teile) => {
    ziel.replaceChildren(...teile.flat(Infinity).filter(Boolean));
    window.scrollTo(0, 0);
    const kopfzeile = ziel.querySelector('h1');
    if (kopfzeile) kopfzeile.focus({ preventScroll: true });
  };
  const zurueckKnopf = (i) => (i > 0 ? h('button', { type: 'button', class: 'knopf ruhig', onclick: () => geh(i - 1) }, ikon('zurueck'), 'Zurück') : null);

  function geh(i) {
    if (i >= schritte.length) return fertig();
    const s = schritte[i];
    merkeSchritt(fuerKurs(kursId), themaId, i);
    verbucheHandlung(kursId);
    if (s.art === 'ziele') {
      const minuten = leseMinuten(thema.abschnitte.map((a) => a.einfach));
      const z = themaZahlen(thema, fuerKurs(kursId));
      return zeichne(kopf(i),
        h('p', { class: 'kleintitel' }, `Thema ${nr + 1} · ca. ${minuten} Min.`),
        h('h1', { tabindex: -1 }, thema.titel),
        thema.kurz ? h('p', { class: 'unterzeile' }, thema.kurz) : null,
        thema.lernziele.length ? h('section', { class: 'karte ziele', 'aria-label': 'Lernziele' }, h('h2', {}, ikon('ziel'), 'Das kannst du danach'), h('ul', {}, thema.lernziele.map((x) => h('li', {}, x)))) : null,
        z.aufgaben ? h('p', { class: 'leise', 'data-pruef': 'lektion-umfang' }, `Nach dem Lesen fragst du alle ${aufgabenText(z)} zu diesem Thema ab. Gelernt ist es, wenn jede ${sicherMal()} hintereinander richtig war. Jetzt sicher: ${z.sicher} von ${z.aufgaben}.`) : null,
        leiste(z.abgeschlossen && z.aufgaben && !themaFertig(z) ? knopfLink(abfragen, 'Gleich abfragen', 'ruhig') : null,
          h('button', { type: 'button', class: 'knopf haupt breit', 'data-pruef': 'weiter', onclick: () => geh(i + 1) }, 'Los geht’s', ikon('weiter'))));
    }
    if (s.art === 'abschnitt') {
      return zeichne(kopf(i), h('p', { class: 'kleintitel' }, thema.titel), abschnittAnsicht(kurs, s.a),
        leiste(zurueckKnopf(i), h('button', { type: 'button', class: 'knopf haupt breit', 'data-pruef': 'weiter', onclick: () => { merkeGelesen(fuerKurs(kursId), themaId, s.a.id); geh(i + 1); } }, 'Verstanden, weiter', ikon('weiter'))));
    }
    // Zusammenfassung (letzter Schritt)
    return zeichne(kopf(i), h('p', { class: 'kleintitel' }, thema.titel), h('h1', { tabindex: -1 }, 'Das Wichtigste in Kürze'),
      h('ul', { class: 'merksaetze' }, thema.zusammenfassung.map((m) => h('li', {}, ikon('haken'), h('span', {}, m)))),
      leiste(zurueckKnopf(i), h('button', { type: 'button', class: 'knopf haupt breit', 'data-pruef': 'weiter', onclick: () => geh(i + 1) }, 'Gelesen, weiter', ikon('weiter'))));
  }

  // Gelesen. Gelernt ist das Thema erst, wenn alle Fragen und Karten sicher sind: Der Hauptweg führt in die Abfrage.
  function fertig() {
    const ks = fuerKurs(kursId);
    schliesseThemaAb(ks, themaId);
    verbucheHandlung(kursId);
    sichere();
    const z = themaZahlen(thema, ks);
    const sitzt = themaFertig(z);
    const naechstes = kurs.themen.slice(nr + 1).concat(kurs.themen.slice(0, nr)).find((t) => !themaFertig(themaZahlen(t, ks)));
    const weiterNaechstes = naechstes
      ? (!themaZahlen(naechstes, ks).abgeschlossen && naechstes.abschnitte.length
        ? [`${basis}/thema/${encodeURIComponent(naechstes.id)}`, `Weiter: ${naechstes.titel}`]
        : [`${basis}/abfragen/${encodeURIComponent(naechstes.id)}`, `Weiter abfragen: ${naechstes.titel}`])
      : [`${basis}/pruefung`, 'Zur Gesamtprüfung'];
    zeichne(lernKopf({ zurueck: basis, ueber: kurs.titel }),
      h('section', { class: 'abschluss' },
        h('div', { class: 'abschluss-bild', 'aria-hidden': 'true' }, ikon('buch')),
        h('h1', { tabindex: -1 }, 'Thema gelesen'),
        h('p', { class: 'unterzeile', 'data-pruef': 'lektion-fertig' }, !z.aufgaben ? `Gut gemacht. „${thema.titel}“ ist gelesen. Zu diesem Thema gibt es nichts abzufragen.`
          : sitzt ? `Gut gemacht. „${thema.titel}“ sitzt schon sicher: Alle ${aufgabenText(z)} hast du ${sicherMal()} hintereinander richtig.`
            : `Gelernt ist „${thema.titel}“ erst, wenn alle ${aufgabenText(z)} sicher sitzen. Frag jetzt alles dazu ab.`),
        z.aufgaben && !sitzt ? bestandListe(z) : null),
      h('div', { class: 'knoepfe spalte' },
        z.aufgaben && !sitzt
          ? knopfLink(abfragen, z.offen === 1 ? 'Jetzt abfragen (1 Aufgabe)' : `Jetzt alles abfragen (${z.offen} Aufgaben)`, 'haupt breit', 'weiter')
          : knopfLink(weiterNaechstes[0], weiterNaechstes[1], 'haupt breit', 'weiter'),
        knopfLink(basis, 'Zur Prüfung', 'ruhig breit')));
  }

  geh(Math.min(Math.max(0, gemerkt), schritte.length - 1));
}
