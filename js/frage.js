// Eine Frage beantworten: Auswahl (eine oder mehrere richtig), Wahr/Falsch oder Lücke.
// Ausgewertet wird erst nach „Antwort prüfen“, damit ein versehentlicher Tipp nicht zählt.
// Danach: richtig oder falsch, die Lösung, die Begründung und die Quelle. Dann führt genau ein Knopf weiter.

import { h, haenge, ikon } from './dom.js';
import { quellenBlock, wichtigMarke } from './bausteine.js';
import { bewerte, mischeOptionen } from './logik.js';
import { abbildungZu } from './schema.js';
import { abbildungsKnopf } from './bildansicht.js';
import { wechsle } from './hintergrund.js';

// Verweist der Fragetext auf eine Abbildung („(Abbildung Seite 14)“), gehört sie zur Aufgabe: Knopf vor dem Antworten.
export const brauchtAbbildung = (text) => /\(\s*Abb(ildung|\.)\s*(Seite|S\.)\s*\d+\s*\)/i.test(String(text || ''));

let zaehler = 0;

// beiAntwort(richtig) wird direkt nach dem Prüfen gerufen, beiWeiter() beim Knopf danach.
// still: Prüfungsmodus ohne Hilfen. Nach dem Abgeben gibt es keine Rückmeldung, keine Lösung und keine Begründung;
// beiAntwort und beiWeiter folgen sofort nacheinander.
export function baueFrage({ kurs, frage, weiterText = 'Weiter', beiAntwort, beiWeiter, still = false }) {
  const nr = ++zaehler;
  const name = 'antwort-' + nr;
  const mehrfach = frage.art === 'auswahl' && frage.richtig.length > 1;
  const rueck = h('div', { class: 'rueckmeldung', role: 'status', 'aria-live': 'polite' });
  const pruefKnopf = h('button', { type: 'submit', class: 'knopf haupt breit', disabled: true }, still ? weiterText : 'Antwort prüfen');
  const leiste = h('div', { class: 'aktionsleiste' }, pruefKnopf);
  let eingabe;
  let lies;            // () -> Antwort für bewerte()
  let zeigeLoesung;    // () -> markiert die Lösung in der Eingabe

  if (frage.art === 'auswahl' || frage.art === 'wahr_falsch') {
    const optionen = frage.art === 'auswahl'
      ? mischeOptionen(frage).map((o) => ({ text: o.text, wert: o.index, stimmt: frage.richtig.includes(o.index) }))
      : [{ text: 'Stimmt', wert: true, stimmt: frage.richtig === true }, { text: 'Stimmt nicht', wert: false, stimmt: frage.richtig === false }];
    const zeilen = optionen.map((o, i) => {
      const feld = h('input', { type: mehrfach ? 'checkbox' : 'radio', name, id: `${name}-${i}`, onchange: () => { pruefKnopf.disabled = !zeilen.some((z) => z.feld.checked); } });
      const hinweis = h('span', { class: 'option-urteil' });
      const el = h('label', { class: 'option', for: `${name}-${i}` }, feld, h('span', { class: 'option-text' }, o.text), hinweis);
      return { o, feld, el, hinweis };
    });
    eingabe = h('fieldset', { class: 'optionen' },
      h('legend', { class: 'nur-vorlesen' }, 'Antworten'),
      mehrfach ? h('p', { class: 'leise' }, 'Hier sind mehrere Antworten richtig.') : null,
      zeilen.map((z) => z.el));
    lies = () => {
      const gewaehlt = zeilen.filter((z) => z.feld.checked).map((z) => z.o.wert);
      return frage.art === 'auswahl' ? gewaehlt : gewaehlt[0];
    };
    zeigeLoesung = () => {
      for (const z of zeilen) {
        z.feld.disabled = true;
        if (z.o.stimmt) {
          z.el.classList.add('o-richtig');
          z.hinweis.append(ikon('haken'), z.feld.checked ? 'Richtig gewählt' : 'Das wäre richtig');
        } else if (z.feld.checked) {
          z.el.classList.add('o-falsch');
          z.hinweis.append(ikon('kreuz'), 'Deine Wahl, stimmt nicht');
        }
      }
    };
  } else {
    const feld = h('input', { type: 'text', id: name, class: 'luecke-feld', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'done',
      oninput: () => { pruefKnopf.disabled = feld.value.trim() === ''; } });
    const loesung = h('p', { class: 'luecke-loesung', hidden: true });
    eingabe = h('div', { class: 'feld' }, h('label', { for: name }, 'Dein Wort für die Lücke'), feld, loesung);
    lies = () => feld.value;
    // Falsch: immer die richtige Lösung zeigen. Richtig dank Toleranz (Tippfehler): die genaue Schreibweise, ohne Tadel.
    zeigeLoesung = (urteil) => {
      feld.readOnly = true;
      if (urteil.richtig && urteil.genau) return;
      loesung.hidden = false;
      if (urteil.richtig) loesung.append('Genau heißt es: ', h('strong', {}, urteil.loesung));
      else loesung.append('Richtig ist: ', h('strong', {}, frage.loesungen[0]), frage.loesungen.length > 1 ? ` (auch: ${frage.loesungen.slice(1).join(', ')})` : '');
    };
  }

  const abbildung = abbildungZu(kurs, frage.abbildung);
  const vorher = abbildung && brauchtAbbildung(frage.frage);
  // „Besonders wichtig“ nur beim Üben; in der Gesamtprüfung (still) erst in der Auswertung
  const form = h('form', { class: 'frage', novalidate: true },
    frage.wichtig && !still ? h('p', { class: 'frage-marken' }, wichtigMarke()) : null,
    h('h2', { class: 'frage-text', tabindex: -1 }, frage.frage),
    vorher ? h('div', { class: 'bild-zur-aufgabe' }, abbildungsKnopf(abbildung, 'Abbildung zur Frage ansehen')) : null,
    eingabe, rueck, leiste);

  let geprueft = false;
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    if (geprueft) return beiWeiter();
    if (pruefKnopf.disabled) return undefined;
    geprueft = true;
    const urteil = bewerte(frage, lies());
    if (still) {
      pruefKnopf.disabled = true;
      beiAntwort(urteil.richtig);
      wechsle();
      return beiWeiter();
    }
    zeigeLoesung(urteil);
    rueck.classList.add(urteil.richtig ? 'r-richtig' : 'r-falsch');
    haenge(rueck, [
      h('p', { class: 'rueck-titel' }, ikon(urteil.richtig ? 'haken' : 'info'), urteil.richtig ? 'Richtig.' : urteil.teilweise ? 'Teilweise richtig.' : 'Noch nicht richtig.'),
      urteil.richtig ? null : h('p', { class: 'leise' }, 'Ein Fehler ist ein Hinweis. Die Frage wartet unter „Falsch beantwortet“ auf dich.'),
      frage.begruendung ? h('p', { class: 'text' }, frage.begruendung) : null,
      abbildung && !vorher ? h('div', { class: 'bild-zur-aufgabe' }, abbildungsKnopf(abbildung)) : null,
      quellenBlock(kurs, frage.quellen)]);
    const weiter = h('button', { type: 'submit', class: 'knopf haupt breit' }, weiterText, ikon('weiter'));
    leiste.replaceChildren(weiter);
    beiAntwort(urteil.richtig);
    wechsle();                 // neues Hintergrundbild, sobald die Antwort da ist
    weiter.focus({ preventScroll: true });
    rueck.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    return undefined;
  });
  return form;
}
