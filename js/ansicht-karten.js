// Karteikarten: Karte wenden, sich selbst einschätzen (gewusst, unsicher, nicht gewusst), Karten merken.
// Unsichere und nicht gewusste Karten kommen zuerst. Die Antwort erscheint nie von selbst.

import { h, ikon } from './dom.js';
import { lernKopf, quellenBlock, leer, zurueckLink, knopfLink } from './bausteine.js';
import { ladeKurs, DatenFehler } from './daten.js';
import { holeStand, fuerKurs, verbucheHandlung, starteLernzeit, sichere } from './speicher.js';
import { abbildungZu } from './schema.js';
import { abbildungsKnopf } from './bildansicht.js';
import { brauchtAbbildung } from './frage.js';
import { alleKarten, markierteKarten, ordneKarten, bewerteKarte, markiereKarte, themaZahlen } from './logik.js';

export async function zeigeKartenWahl(ziel, kursId) {
  const kurs = await ladeKurs(kursId);
  const ks = holeStand().kurse[kursId];
  const basis = `#/kurs/${kursId}`;
  const gesamt = alleKarten(kurs).length;
  const markiert = markierteKarten(kurs, ks).length;
  const kopf = h('header', { class: 'seitenkopf' }, zurueckLink(basis, 'Zur Prüfung'), h('p', { class: 'kleintitel' }, kurs.titel), h('h1', { tabindex: -1 }, 'Karteikarten'));
  if (gesamt === 0) {
    ziel.replaceChildren(kopf, leer('Noch keine Karten', 'Für diese Prüfung gibt es noch keine Karteikarten.', knopfLink(basis, 'Zur Prüfung')));
    return;
  }
  const zeile = (href, titel, text) => h('li', {}, h('a', { class: 'themenzeile', href }, h('span', { class: 'themen-text' }, h('strong', {}, titel), h('span', { class: 'leise' }, text)), ikon('weiter')));
  ziel.replaceChildren(kopf,
    h('p', { class: 'unterzeile' }, 'Karten, die noch nicht sitzen, kommen zuerst.'),
    h('div', { class: 'knoepfe' }, knopfLink(`${basis}/karten/alle`, `Gemischt üben (${gesamt} Karten)`, 'haupt', 'weiter')),
    h('h2', {}, 'Nach Thema'),
    h('ul', { class: 'themenliste' },
      kurs.themen.filter((t) => t.karten.length).map((t) => {
        const z = themaZahlen(t, ks);
        return zeile(`${basis}/karten/${encodeURIComponent(t.id)}`, t.titel, `${z.gewusst} von ${z.karten} gewusst`);
      }),
      markiert ? zeile(`${basis}/karten/markiert`, 'Gemerkte Karten', markiert === 1 ? '1 Karte' : `${markiert} Karten`) : null));
}

const BEWERTUNG = [['nicht', 'Nicht gewusst', 'b-nicht'], ['unsicher', 'Unsicher', 'b-unsicher'], ['gewusst', 'Gewusst', 'b-gewusst']];

export async function zeigeKarten(ziel, kursId, wahl) {
  const kurs = await ladeKurs(kursId);
  const basis = `#/kurs/${kursId}`;
  const thema = wahl === 'alle' || wahl === 'markiert' ? null : kurs.themen.find((t) => t.id === wahl);
  if (wahl !== 'alle' && wahl !== 'markiert' && !thema) throw new DatenFehler('fehlt', 'Dieses Thema gibt es in dieser Prüfung nicht (mehr).');
  const vorrat = () => (wahl === 'markiert' ? markierteKarten(kurs, holeStand().kurse[kursId]) : alleKarten(kurs, thema ? thema.id : null));
  const ueber = `${kurs.titel} · ${thema ? thema.titel : wahl === 'markiert' ? 'Gemerkte Karten' : 'Alle Themen'}`;

  function runde() {
    const reihe = ordneKarten(vorrat(), holeStand().kurse[kursId]);
    if (reihe.length === 0) {
      ziel.replaceChildren(lernKopf({ zurueck: `${basis}/karten`, zurueckText: 'Karteikarten', ueber }), h('h1', { class: 'nur-vorlesen', tabindex: -1 }, 'Karteikarten'),
        leer('Hier ist gerade nichts zu üben', wahl === 'markiert' ? 'Du hast keine Karte gemerkt. Beim Üben kannst du Karten mit „Merken“ kennzeichnen.' : 'Zu dieser Auswahl gibt es keine Karten.', knopfLink(`${basis}/karten`, 'Andere Karten wählen')));
      return;
    }
    const geplant = reihe.length;
    const nochmal = new Set();
    const zahlen = { gewusst: 0, unsicher: 0, nicht: 0 };
    let i = 0;
    starteLernzeit();

    function zeig() {
      if (i >= reihe.length) return ende();
      const e = reihe[i];
      const istWiederholung = i >= geplant;
      const gemerkt = () => { const s = holeStand().kurse[kursId]; return !!(s && s.karten[e.key] && s.karten[e.key].markiert); };
      const merken = h('button', { type: 'button', class: 'knopf klein ruhig merken', 'aria-pressed': String(gemerkt()), onclick: () => {
        const an = !gemerkt();
        markiereKarte(fuerKurs(kursId), e.key, an);
        sichere();
        merken.setAttribute('aria-pressed', String(an));
        merkText.textContent = an ? 'Gemerkt' : 'Merken';
      } }, ikon('stern'));
      const merkText = h('span', {}, gemerkt() ? 'Gemerkt' : 'Merken');
      merken.append(merkText);
      const kopf = lernKopf({ zurueck: `${basis}/karten`, zurueckText: 'Karteikarten', ueber, schritt: Math.min(i + 1, geplant), von: geplant, einheit: 'Karte' });
      const zeile = h('div', { class: 'karten-zeile' }, h('span', { class: 'kleintitel' }, istWiederholung ? 'Noch einmal' : e.thema.titel), merken);
      const flaeche = h('div', { class: 'lernkarte-platz' });
      const abbildung = abbildungZu(kurs, e.karte.abbildung);
      const bildVorne = abbildung && brauchtAbbildung(e.karte.vorne);
      const leiste = h('div', { class: 'aktionsleiste' });

      const wende = () => {
        flaeche.replaceChildren(h('div', { class: 'lernkarte gewendet' },
          h('p', { class: 'lernkarte-frage' }, e.karte.vorne),
          h('p', { class: 'kleintitel' }, 'Antwort'),
          h('p', { class: 'lernkarte-antwort text', tabindex: -1 }, e.karte.hinten),
          abbildung ? h('div', { class: 'bild-zur-aufgabe' }, abbildungsKnopf(abbildung)) : null,
          quellenBlock(kurs, e.karte.quellen)));
        leiste.replaceChildren(h('p', { class: 'leiste-frage', id: 'bew-frage' }, 'Wie gut hast du es gewusst?'),
          h('div', { class: 'bewertung', role: 'group', 'aria-labelledby': 'bew-frage' }, BEWERTUNG.map(([wert, text, klasse]) =>
            h('button', { type: 'button', class: 'knopf ' + klasse, 'data-bewertung': wert, onclick: () => bewerten(wert) }, text))));
        flaeche.querySelector('.lernkarte-antwort').focus({ preventScroll: true });
      };
      const bewerten = (wert) => {
        bewerteKarte(fuerKurs(kursId), e.key, wert);
        verbucheHandlung(kursId);
        if (!istWiederholung) zahlen[wert]++;
        // Nicht gewusst: Die Karte kommt in dieser Runde einmal wieder.
        if (wert === 'nicht' && !nochmal.has(e.key)) { nochmal.add(e.key); reihe.push(e); }
        i++;
        zeig();
      };

      flaeche.append(h('button', { type: 'button', class: 'lernkarte vorne', 'aria-label': `Frage: ${e.karte.vorne}. Tippen, um die Karte zu wenden.`, onclick: wende },
        h('span', { class: 'lernkarte-text' }, e.karte.vorne), h('span', { class: 'lernkarte-tipp' }, 'Erst überlegen, dann wenden')));
      leiste.append(h('button', { type: 'button', class: 'knopf haupt breit', 'data-pruef': 'wenden', onclick: wende }, 'Antwort zeigen'));
      const bildZeile = bildVorne ? h('div', { class: 'bild-zur-aufgabe karte-vorne-bild' }, abbildungsKnopf(abbildung, 'Abbildung zur Karte ansehen')) : null;
      ziel.replaceChildren(...[kopf, h('h1', { class: 'nur-vorlesen', tabindex: -1 }, `Karte ${Math.min(i + 1, geplant)} von ${geplant}`), zeile, flaeche, bildZeile, leiste].filter(Boolean));
      window.scrollTo(0, 0);
      return undefined;
    }

    function ende() {
      const text = zahlen.gewusst === geplant ? 'Alle Karten dieser Runde hast du gewusst.' : 'Karten, die noch nicht sitzen, kommen beim nächsten Mal zuerst.';
      ziel.replaceChildren(lernKopf({ zurueck: `${basis}/karten`, zurueckText: 'Karteikarten', ueber }),
        h('section', { class: 'abschluss' }, h('div', { class: 'abschluss-bild', 'aria-hidden': 'true' }, ikon('haken')),
          h('h1', { tabindex: -1 }, 'Runde geschafft'), h('p', { class: 'unterzeile' }, text),
          h('ul', { class: 'zaehlliste' },
            h('li', { class: 'z-gewusst' }, h('strong', {}, zahlen.gewusst), ' gewusst'),
            h('li', { class: 'z-unsicher' }, h('strong', {}, zahlen.unsicher), ' unsicher'),
            h('li', { class: 'z-nicht' }, h('strong', {}, zahlen.nicht), ' nicht gewusst'))),
        h('div', { class: 'knoepfe spalte' },
          h('button', { type: 'button', class: 'knopf haupt breit', onclick: runde }, 'Noch eine Runde'),
          knopfLink(basis, 'Zur Prüfung', 'ruhig breit')));
      window.scrollTo(0, 0);
      ziel.querySelector('h1').focus({ preventScroll: true });
    }

    zeig();
  }

  runde();
}
