// Lerneinheit eines Themas in kurzen Schritten: Lernziele, Abschnitte (drei Erklärstufen), Zusammenfassung,
// kurzer aktiver Abruf, Abschluss. Der Schritt wird gemerkt, damit man nach einer Pause an derselben Stelle weitermacht.

import { h, ikon } from './dom.js';
import { lernKopf, quellenBlock, knopfLink } from './bausteine.js';
import { baueFrage } from './frage.js';
import { abbildungsReihe } from './bildansicht.js';
import { ladeKurs, DatenFehler } from './daten.js';
import { holeStand, fuerKurs, sichere, verbucheHandlung, starteLernzeit, setzeStufe } from './speicher.js';
import { STUFEN, merkeSchritt, merkeGelesen, schliesseThemaAb, verbucheAntwort, waehleFragen, alleFragen, themaZahlen } from './logik.js';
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
  const schritte = [{ art: 'ziele' }, ...thema.abschnitte.map((a) => ({ art: 'abschnitt', a })),
    ...(thema.zusammenfassung.length ? [{ art: 'zusammenfassung' }] : []), ...(thema.fragen.length ? [{ art: 'abruf' }] : [])];
  const vorher = holeStand().kurse[kursId];
  const gemerkt = vorher && vorher.themen[themaId] && !vorher.themen[themaId].abgeschlossen ? Number(vorher.themen[themaId].schritt) || 0 : 0;
  let abruf = null;      // { fragen, i, richtig }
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
    if (s.art !== 'abruf') abruf = null;
    merkeSchritt(fuerKurs(kursId), themaId, i);
    verbucheHandlung(kursId);
    if (s.art === 'ziele') {
      const minuten = leseMinuten(thema.abschnitte.map((a) => a.einfach));
      return zeichne(kopf(i),
        h('p', { class: 'kleintitel' }, `Thema ${nr + 1} · ca. ${minuten} Min.`),
        h('h1', { tabindex: -1 }, thema.titel),
        thema.kurz ? h('p', { class: 'unterzeile' }, thema.kurz) : null,
        thema.lernziele.length ? h('section', { class: 'karte ziele', 'aria-label': 'Lernziele' }, h('h2', {}, ikon('ziel'), 'Das kannst du danach'), h('ul', {}, thema.lernziele.map((z) => h('li', {}, z)))) : null,
        leiste(h('button', { type: 'button', class: 'knopf haupt breit', 'data-pruef': 'weiter', onclick: () => geh(i + 1) }, 'Los geht’s', ikon('weiter'))));
    }
    if (s.art === 'abschnitt') {
      return zeichne(kopf(i), h('p', { class: 'kleintitel' }, thema.titel), abschnittAnsicht(kurs, s.a),
        leiste(zurueckKnopf(i), h('button', { type: 'button', class: 'knopf haupt breit', 'data-pruef': 'weiter', onclick: () => { merkeGelesen(fuerKurs(kursId), themaId, s.a.id); geh(i + 1); } }, 'Verstanden, weiter', ikon('weiter'))));
    }
    if (s.art === 'zusammenfassung') {
      return zeichne(kopf(i), h('p', { class: 'kleintitel' }, thema.titel), h('h1', { tabindex: -1 }, 'Das Wichtigste in Kürze'),
        h('ul', { class: 'merksaetze' }, thema.zusammenfassung.map((m) => h('li', {}, ikon('haken'), h('span', {}, m)))),
        leiste(zurueckKnopf(i), h('button', { type: 'button', class: 'knopf haupt breit', 'data-pruef': 'weiter', onclick: () => geh(i + 1) }, thema.fragen.length ? 'Weiter zu den Fragen' : 'Thema abschließen', ikon('weiter'))));
    }
    // Aktiver Abruf: zwei bis drei Fragen dieses Themas.
    if (!abruf) abruf = { fragen: waehleFragen(alleFragen(kurs, themaId), fuerKurs(kursId), 3), i: 0, richtig: 0 };
    const e = abruf.fragen[abruf.i];
    const letzte = abruf.i === abruf.fragen.length - 1;
    return zeichne(kopf(i), h('p', { class: 'kleintitel' }, `Kurz abrufen · Frage ${abruf.i + 1} von ${abruf.fragen.length}`),
      h('h1', { class: 'nur-vorlesen', tabindex: -1 }, `Frage ${abruf.i + 1} von ${abruf.fragen.length}`),
      baueFrage({ kurs, frage: e.frage, weiterText: letzte ? 'Thema abschließen' : 'Nächste Frage',
        beiAntwort: (richtig) => { if (richtig) abruf.richtig++; verbucheAntwort(fuerKurs(kursId), e.key, richtig); verbucheHandlung(kursId); },
        beiWeiter: () => { if (letzte) return fertig(); abruf.i++; return geh(i); } }));
  }

  function fertig() {
    const ks = fuerKurs(kursId);
    schliesseThemaAb(ks, themaId);
    verbucheHandlung(kursId);
    sichere();
    const naechstes = kurs.themen.slice(nr + 1).concat(kurs.themen.slice(0, nr)).find((t) => !themaZahlen(t, ks).abgeschlossen && t.abschnitte.length);
    const ergebnis = abruf ? (abruf.richtig === abruf.fragen.length ? `Du hast alle ${abruf.fragen.length} Fragen richtig beantwortet.` : `Du hast ${abruf.richtig} von ${abruf.fragen.length} Fragen richtig beantwortet. Die anderen kannst du später noch einmal üben.`) : null;
    zeichne(lernKopf({ zurueck: basis, ueber: kurs.titel }),
      h('section', { class: 'abschluss' },
        h('div', { class: 'abschluss-bild', 'aria-hidden': 'true' }, ikon('haken')),
        h('h1', { tabindex: -1 }, 'Thema abgeschlossen'),
        h('p', { class: 'unterzeile' }, `Gut gemacht. „${thema.titel}“ ist gelesen.`),
        ergebnis ? h('p', {}, ergebnis) : null),
      h('div', { class: 'knoepfe spalte' },
        naechstes ? knopfLink(`${basis}/thema/${encodeURIComponent(naechstes.id)}`, `Weiter: ${naechstes.titel}`, 'haupt breit', 'weiter') : null,
        thema.karten.length ? knopfLink(`${basis}/karten/${encodeURIComponent(themaId)}`, 'Karteikarten zu diesem Thema', naechstes ? 'ruhig breit' : 'haupt breit') : null,
        knopfLink(basis, 'Zur Prüfung', 'ruhig breit')));
    abruf = null;
  }

  geh(Math.min(Math.max(0, gemerkt), schritte.length - 1));
}
