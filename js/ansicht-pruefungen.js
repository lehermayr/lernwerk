// Prüfungen: Kurskarten, die Übersicht einer Prüfung, die Themenliste und „Quellen und Hinweise“.

import { h, ikon } from './dom.js';
import { balken, ring, statusMarke, leer, zurueckLink, quelleName, seitenText, bestandListe, aufgabenText, sicherMal } from './bausteine.js';
import { ladeIndex, ladeKurs, bilderStand, ladeBilderFuerUnterwegs } from './daten.js';
import { holeStand, sichere } from './speicher.js';
import { kursZahlen, kursZahlenAusIndex, kursFortschritt, themaZahlen, themaStatus, themaFortschritt, themaFertig, naechsteAktion, aktionZiel, ordneKurse, falschListe } from './logik.js';
import { datumLang, tageBis, tageText, prozent, groesseText } from './format.js';

const terminText = (datum) => (datum ? `Prüfung am ${datumLang(datum)} · ${tageText(tageBis(datum))}` : 'Noch kein Termin');

// Karte je Kurs. Rechnet nur mit Index und Stand, lädt also keine Kursdatei.
export function kursKarte(eintrag, ks, kompakt = false) {
  const z = kursZahlenAusIndex(eintrag, ks);
  const anteil = kursFortschritt(z);
  const neueFassung = ks && Number.isFinite(ks.version) && eintrag.version > ks.version;
  return h('a', { class: 'karte kurskarte', href: `#/kurs/${eintrag.id}`, 'data-kurs': eintrag.id },
    h('span', { class: 'kurskarte-kopf' },
      eintrag.fach ? h('span', { class: 'fach' }, eintrag.fach) : null,
      !ks ? h('span', { class: 'marke m-neu' }, 'Neu') : null,
      neueFassung ? h('span', { class: 'marke m-hinweis' }, 'Neue Fassung') : null),
    h('strong', { class: 'kurskarte-titel' }, eintrag.titel),
    h('span', { class: 'kurskarte-termin' }, terminText(eintrag.pruefungsdatum)),
    h('span', { class: 'kurskarte-stand' }, balken(anteil, `Lernfortschritt ${eintrag.titel}`), h('span', { class: 'zahl' }, prozent(anteil))),
    kompakt ? null : h('span', { class: 'leise' }, `${eintrag.themen} ${eintrag.themen === 1 ? 'Thema' : 'Themen'} · ${eintrag.karten} Karten · ${eintrag.fragen} Fragen${eintrag.bilder ? ` · ${eintrag.bilder} ${eintrag.bilder === 1 ? 'Abbildung' : 'Abbildungen'}` : ''} · Stand ${datumLang(eintrag.stand) || 'unbekannt'}`));
}

export async function zeigePruefungen(ziel) {
  const index = await ladeIndex();
  const stand = holeStand();
  const kopf = h('header', { class: 'seitenkopf' }, h('h1', { tabindex: -1 }, 'Deine Prüfungen'));
  if (index.kurse.length === 0) {
    ziel.replaceChildren(kopf, leer('Noch keine Prüfung da', 'Hier ist noch keine Lernwelt veröffentlicht. Sobald eine da ist, erscheint sie auf dieser Seite.',
      h('button', { type: 'button', class: 'knopf haupt', onclick: () => location.reload() }, 'Neu laden')));
    return;
  }
  ziel.replaceChildren(kopf,
    h('div', { class: 'kartenliste breit' }, ordneKurse(index.kurse, stand.kurse).map((k) => kursKarte(k, stand.kurse[k.id]))),
    h('p', { class: 'leise' }, `Stand der Daten: ${datumLang(index.stand) || 'unbekannt'}. Neue Fassungen holt die App, sobald du online bist.`));
}

// Je Thema: Lesen (die ganze Zeile) und Abfragen (eigener Knopf). „Alles sicher“ erst, wenn alle Fragen und Karten sitzen.
function themenListe(kurs, ks) {
  return h('ol', { class: 'themenliste' }, kurs.themen.map((t, i) => {
    const z = themaZahlen(t, ks);
    const stand = [z.fragen ? `Fragen ${z.fragenSicher}/${z.fragen}` : null, z.karten ? `Karten ${z.kartenSicher}/${z.karten}` : null].filter(Boolean).join(' · ');
    return h('li', { class: 'themen-eintrag' }, h('a', { class: 'themenzeile', href: `#/kurs/${kurs.id}/thema/${encodeURIComponent(t.id)}`, 'data-thema': t.id },
      h('span', { class: 'themen-nr', 'aria-hidden': 'true' }, i + 1),
      h('span', { class: 'themen-text' }, h('strong', {}, t.titel), t.kurz ? h('span', { class: 'leise' }, t.kurz) : null,
        h('span', { class: 'themen-stand' }, statusMarke(themaStatus(z)), h('span', { class: 'leise' }, prozent(themaFortschritt(z)))),
        stand ? h('span', { class: 'leise themen-sicher' }, `${stand} sicher${z.abgeschlossen ? ' · gelesen' : ''}`) : null)),
      z.aufgaben && !themaFertig(z)
        ? h('a', { class: 'knopf klein ruhig themen-abfragen', href: `#/kurs/${kurs.id}/abfragen/${encodeURIComponent(t.id)}`, 'data-abfragen': t.id, 'aria-label': `${t.titel} abfragen` }, 'Abfragen')
        : null);
  }));
}

// Abbildungen dieser Prüfung: Anzahl, wie viele schon für unterwegs gespeichert sind, Knopf zum Laden aller.
function bilderKarte(kurs) {
  const n = kurs.abbildungen.length;
  const text = h('p', { class: 'leise', 'data-pruef': 'bilder-stand' }, 'Wird geprüft …');
  const fortschritt = h('div', { class: 'bilder-fortschritt', hidden: true });
  const meldung = h('p', { class: 'meldung', role: 'status' });
  const knopf = h('button', { type: 'button', class: 'knopf ruhig', 'data-pruef': 'bilder-laden' }, ikon('laden'), h('span', {}, 'Abbildungen für unterwegs laden'));
  const zeigeStand = (s) => {
    if (!s.moeglich) {
      text.textContent = 'Dieser Browser kann die Abbildungen nicht für unterwegs speichern. Sie erscheinen, solange du online bist.';
      knopf.hidden = true;
      return;
    }
    text.textContent = s.da === s.gesamt ? `Alle ${s.gesamt} sind für unterwegs gespeichert (${groesseText(s.bytes)}). Sie gehen auch ohne Netz.`
      : s.da === 0 ? 'Abbildungen lädt die App, wenn du sie ansiehst. Für unterwegs kannst du alle auf einmal speichern.'
        : `${s.da} von ${s.gesamt} sind für unterwegs gespeichert.`;
    knopf.hidden = s.da === s.gesamt;
  };
  knopf.addEventListener('click', async () => {
    knopf.disabled = true;
    meldung.textContent = '';
    meldung.className = 'meldung';
    fortschritt.hidden = false;
    const zeichne = ({ fertig, gesamt, bytes }) => fortschritt.replaceChildren(balken(fertig / (gesamt || 1), 'Abbildungen für unterwegs'),
      h('span', { class: 'leise' }, `${fertig} von ${gesamt} · ${groesseText(bytes)} geladen`));
    try {
      const erg = await ladeBilderFuerUnterwegs(kurs, zeichne);
      meldung.textContent = `Fertig. ${erg.gesamt} Abbildungen sind gespeichert und gehen jetzt auch ohne Netz.`;
      meldung.className = 'meldung gut';
    } catch (e) {
      meldung.textContent = e.message || 'Das hat nicht geklappt.';
      meldung.className = 'meldung schlecht';
    }
    knopf.disabled = false;
    fortschritt.hidden = true;
    zeigeStand(await bilderStand(kurs).catch(() => ({ moeglich: false })));
  });
  bilderStand(kurs).then(zeigeStand, () => zeigeStand({ moeglich: false }));
  return h('section', { class: 'karte reihe-block', 'aria-labelledby': 'bilder-titel' },
    h('div', { class: 'reihe-kopf' }, h('span', { class: 'weg-bild', 'aria-hidden': 'true' }, ikon('bild')),
      h('span', { class: 'reihe-text' }, h('strong', { id: 'bilder-titel' }, `${n} ${n === 1 ? 'Abbildung' : 'Abbildungen'}`), text)),
    fortschritt, knopf, meldung);
}

function kursKopf(kurs, zurueck, zurueckText, titel) {
  return h('header', { class: 'seitenkopf' }, zurueckLink(zurueck, zurueckText), titel ? h('p', { class: 'kleintitel' }, kurs.titel) : null, h('h1', { tabindex: -1 }, titel || kurs.titel));
}

export async function zeigeKurs(ziel, id) {
  const kurs = await ladeKurs(id);
  const stand = holeStand();
  const ks = stand.kurse[id];
  // Neue Fassung: einmal zeigen, dann als gesehen merken. Der Fortschritt hängt an den Kennungen und bleibt erhalten.
  let neueFassung = false;
  if (ks && ks.version !== kurs.version) {
    neueFassung = Number.isFinite(ks.version) && kurs.version > ks.version;
    ks.version = kurs.version;
    sichere();
  }
  const z = kursZahlen(kurs, ks);
  const anteil = kursFortschritt(z);
  const aktion = naechsteAktion(kurs, ks);
  const falsch = falschListe(kurs, ks).length;
  const hinweise = kurs.hinweise.length + kurs.quellen.reduce((n, q) => n + q.hinweise.length, 0);
  const weg = (href, symbol, titel, text, zusatz) => h('a', { class: 'karte weg', href, 'data-weg': symbol },
    h('span', { class: 'weg-bild', 'aria-hidden': 'true' }, ikon(symbol)), h('strong', {}, titel), h('span', { class: 'leise' }, text), zusatz || null);

  if (kurs.themen.length === 0) {
    ziel.replaceChildren(kursKopf(kurs, '#/pruefungen', 'Prüfungen'), leer('Diese Prüfung ist noch leer', 'Für diese Prüfung sind noch keine Themen veröffentlicht.'));
    return;
  }

  ziel.replaceChildren(...[
    h('header', { class: 'seitenkopf' }, zurueckLink('#/pruefungen', 'Prüfungen'),
      kurs.fach ? h('p', { class: 'fach' }, kurs.fach) : null,
      h('h1', { tabindex: -1 }, kurs.titel),
      h('p', { class: 'unterzeile' }, terminText(kurs.pruefungsdatum))),
    neueFassung ? h('p', { class: 'kasten k-hinweis', role: 'status' }, h('strong', {}, 'Neue Fassung geladen. '), `Diese Prüfung wurde überarbeitet (Version ${kurs.version}). Dein Fortschritt bleibt erhalten.`) : null,
    h('section', { class: 'karte standkarte', 'aria-label': 'Lernstand' }, ring(anteil),
      h('div', {}, h('strong', {}, 'So viel sitzt sicher'),
        bestandListe(z, `${z.themenGelesen} von ${z.themen} Themen gelesen, ${z.themenFertig} ganz sicher`))),
    aktion ? h('section', { class: 'karte empfehlung', 'aria-labelledby': 'empf-titel' },
      h('p', { class: 'kleintitel' }, 'Empfohlen als Nächstes'), h('h2', { id: 'empf-titel' }, aktion.titel), h('p', {}, aktion.grund),
      h('a', { class: 'knopf haupt', href: aktionZiel(id, aktion), 'data-pruef': 'empfehlung' }, aktion.knopf, ikon('weiter'))) : null,
    h('section', { 'aria-labelledby': 'wege-titel' }, h('h2', { id: 'wege-titel' }, 'So kannst du lernen'),
      h('p', { class: 'leise' }, `Gelernt ist der Stoff, wenn alle ${aufgabenText(z)} sicher sitzen, jede ${sicherMal()} hintereinander richtig. Lesen allein zählt noch nicht.`),
      h('div', { class: 'wege' },
        weg(`#/kurs/${id}/lernstoff`, 'buch', 'Lernstoff', 'Themen einfach erklärt'),
        weg(`#/kurs/${id}/abfragen/alle`, 'ziel', 'Alles abfragen', z.offen === 0 ? 'Alles sitzt sicher' : `Noch ${z.offen} nicht sicher`),
        z.wichtig ? weg(`#/kurs/${id}/wichtig`, 'achtung', 'Das Wichtigste abfragen', z.wichtigSicher === z.wichtig ? 'Alles Wichtige sitzt sicher' : `${z.wichtigSicher} von ${z.wichtig} sicher`) : null,
        weg(`#/kurs/${id}/karten`, 'karten', 'Karteikarten', 'Wiederholen und merken'),
        weg(`#/kurs/${id}/quiz`, 'quiz', 'Quiz', 'Kurze Runde zwischendurch'),
        weg(`#/kurs/${id}/quiz/falsch`, 'wiederholen', 'Falsch beantwortet', falsch === 0 ? 'Gerade nichts offen' : falsch === 1 ? '1 Frage wartet' : `${falsch} Fragen warten`),
        weg(`#/kurs/${id}/pruefung`, 'haken', 'Gesamtprüfung', 'Der ganze Kurs ohne Hilfen'))),
    h('section', { 'aria-labelledby': 'themen-titel' }, h('h2', { id: 'themen-titel' }, 'Themen'), themenListe(kurs, ks)),
    kurs.abbildungen.length ? bilderKarte(kurs) : null,
    h('a', { class: 'karte reihe', href: `#/kurs/${id}/quellen` }, h('span', { class: 'weg-bild', 'aria-hidden': 'true' }, ikon('quelle')),
      h('span', { class: 'reihe-text' }, h('strong', {}, 'Quellen und Hinweise'), h('span', { class: 'leise' }, `${kurs.quellen.length} ${kurs.quellen.length === 1 ? 'Quelle' : 'Quellen'} · ${hinweise === 1 ? '1 Hinweis' : hinweise + ' Hinweise'}`)), ikon('weiter')),
    h('p', { class: 'leise' }, `Stand der Daten: ${datumLang(kurs.stand) || 'unbekannt'} · Version ${kurs.version}`)].filter(Boolean));
}

export async function zeigeLernstoff(ziel, id) {
  const kurs = await ladeKurs(id);
  ziel.replaceChildren(kursKopf(kurs, `#/kurs/${id}`, 'Zur Prüfung', 'Lernstoff'),
    h('p', { class: 'unterzeile' }, 'Wähl ein Thema. Jedes Thema ist in kurze Schritte geteilt. Danach fragst du alles dazu ab, bis es sicher sitzt.'),
    themenListe(kurs, holeStand().kurse[id]));
}

const HINWEIS = {
  unleserlich: ['Nicht lesbar', 'Diese Stelle der Unterlagen konnte nicht sicher gelesen werden.'],
  konflikt: ['Widerspruch', 'Die Unterlagen sagen hier Unterschiedliches. Frag im Zweifel nach, was für die Prüfung gilt.'],
  luecke: ['Lücke', 'Dazu steht in den Unterlagen zu wenig.'],
};

export async function zeigeQuellen(ziel, id) {
  const kurs = await ladeKurs(id);
  const hinweisKarte = (art, text, ort) => h('li', { class: 'karte hinweis hw-' + art },
    h('span', { class: 'marke m-hinweis' }, HINWEIS[art][0]), h('p', { class: 'text' }, text), ort ? h('p', { class: 'leise' }, ort) : null, h('p', { class: 'leise' }, HINWEIS[art][1]));
  ziel.replaceChildren(kursKopf(kurs, `#/kurs/${id}`, 'Zur Prüfung', 'Quellen und Hinweise'),
    h('p', { class: 'unterzeile' }, 'Aus diesen Unterlagen wurde die Lernwelt gebaut. Die Originaldateien selbst sind hier nicht enthalten, nur kurze Belege.'),
    h('section', { 'aria-labelledby': 'q-titel' }, h('h2', { id: 'q-titel' }, 'Quellen'),
      kurs.quellen.length === 0 ? h('p', { class: 'leise' }, 'Für diese Prüfung sind keine Quellen hinterlegt.')
        : h('ul', { class: 'kartenliste ohne-punkte' }, kurs.quellen.map((q) => h('li', { class: 'karte quellkarte' },
          h('span', { class: 'weg-bild', 'aria-hidden': 'true' }, ikon('quelle')),
          h('div', {}, h('strong', {}, q.name),
            h('p', { class: 'leise' }, [q.art ? q.art.toUpperCase() : null, q.seiten ? `${q.seiten} ${/^pptx?$/i.test(q.art) ? 'Folien' : 'Seiten'}` : null].filter(Boolean).join(' · ') || 'Eingefügter Text'),
            q.hinweise.length ? h('ul', { class: 'quell-hinweise' }, q.hinweise.map((x) => h('li', {}, x))) : null))))),
    h('section', { 'aria-labelledby': 'h-titel' }, h('h2', { id: 'h-titel' }, 'Hinweise'),
      kurs.hinweise.length === 0 ? h('p', { class: 'leise' }, 'Keine Hinweise. Alle Unterlagen konnten gelesen werden.')
        : h('ul', { class: 'kartenliste ohne-punkte' }, kurs.hinweise.map((x) => hinweisKarte(x.art, x.text,
          x.quelle_id ? [quelleName(kurs, x.quelle_id), seitenText(kurs, x.quelle_id, x.seite)].filter(Boolean).join(', ') : null)))));
}
