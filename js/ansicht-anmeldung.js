// Anmeldung: zwei Wege, die immer sichtbar sind – „Anmelden“ und „Neues Konto“. Dazu „Konto übertragen“ für alle,
// die ihr Konto auf einem anderen Gerät oder in einem anderen Browser haben, und „Neuer Einladungscode“.
// Konten liegen nur auf dem Gerät (kein Server). Solange niemand angemeldet ist, zeigt die App nur diese Ansicht.

import { h, ikon } from './dom.js';
import { feld, laedt, fehlerKarte, leer } from './bausteine.js';
import { zugang, ladePruefdatei } from './daten.js';
import * as tresor from './tresor.js';

const CODE_MUSTER = 'XXXX-XXXX-XXXX-XXXX-XXXX';

function marke() {
  return h('div', { class: 'wortmarke gross' }, h('img', { src: 'icons/icon.svg', alt: '', width: 44, height: 44 }), h('span', {}, 'Lernwerk'));
}

const wegKnopf = (symbol, titel, text, onclick, pruef) => h('button', { type: 'button', class: 'weg-knopf', 'data-pruef': pruef, onclick },
  h('span', { class: 'weg-bild', 'aria-hidden': 'true' }, ikon(symbol)), h('span', { class: 'reihe-text' }, h('strong', {}, titel), h('span', { class: 'leise' }, text)), ikon('weiter'));

// modus: 'anmelden', 'neu' (bisher 'einrichten'), 'uebertragen' oder 'code' (neuer Einladungscode für das angemeldete Konto)
export function zeigeAnmeldung(ziel, { beiErfolg, modus }) {
  let art = modus === 'einrichten' ? 'neu' : modus || (tresor.hatKonten() ? 'anmelden' : 'neu');
  const meldung = h('p', { class: 'meldung', role: 'alert' });
  const sag = (text) => {
    meldung.textContent = text;
    meldung.className = 'meldung schlecht';
  };
  const wechsel = (neu) => { art = neu; zeichne(); };

  // Reiter „Anmelden“ / „Neues Konto“: immer beide sichtbar, mit Pfeiltasten bedienbar.
  function reiter() {
    const aktiv = art === 'neu' ? 'neu' : 'anmelden';
    const knoepfe = [['anmelden', 'Anmelden'], ['neu', 'Neues Konto']].map(([wert, text]) => h('button', {
      type: 'button', role: 'tab', id: 'reiter-' + wert, 'aria-selected': String(aktiv === wert), tabindex: aktiv === wert ? 0 : -1,
      'aria-controls': 'anmelde-inhalt', 'data-pruef': 'reiter-' + wert, onclick: () => { if (art !== wert) wechsel(wert); },
    }, text));
    const liste = h('div', { class: 'wahl', role: 'tablist', 'aria-label': 'Wie möchtest du starten?' }, knoepfe);
    liste.addEventListener('keydown', (ev) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(ev.key)) return;
      ev.preventDefault();
      wechsel(aktiv === 'neu' ? 'anmelden' : 'neu');
      const neu = document.getElementById('reiter-' + art);
      if (neu) neu.focus();
    });
    return liste;
  }

  async function zeichne() {
    meldung.textContent = '';
    meldung.className = 'meldung';
    const rahmen = h('div', { class: 'anmeldung' }, marke());
    const karte = h('section', { class: 'karte', id: 'anmelde-inhalt', role: art === 'code' ? null : 'tabpanel' });
    rahmen.append(karte);
    if (!tresor.verfuegbar()) {
      karte.append(h('h1', {}, 'Dieser Browser ist zu alt'),
        h('p', {}, 'Lernwerk braucht einen aktuellen Browser (Chrome, Edge, Firefox oder Safari ab 2023) und eine https-Adresse, damit es die Lernwelten entschlüsseln kann.'));
      ziel.replaceChildren(rahmen);
      return;
    }

    // Neues Konto und neuer Code brauchen die Prüfangabe aus dem Netz. Anmelden und Übertragen gehen auch ohne Netz.
    let info = null;
    if (art === 'neu' || art === 'code') {
      ziel.replaceChildren(h('div', { class: 'anmeldung' }, marke(), laedt()));
      try {
        info = await zugang();
      } catch (e) {
        ziel.replaceChildren(h('div', { class: 'anmeldung' }, marke(), art === 'code' ? null : reiter(), fehlerKarte(e, zeichne)));
        return;
      }
      if (!info) {
        ziel.replaceChildren(h('div', { class: 'anmeldung' }, marke(), leer('Hier ist noch nichts veröffentlicht',
          'Unter dieser Adresse liegt noch keine Lernwelt. Sobald eine veröffentlicht ist, kannst du dich mit deinem Einladungscode anmelden.',
          h('button', { type: 'button', class: 'knopf haupt', onclick: zeichne }, 'Noch einmal nachsehen'))));
        return;
      }
    }

    const bleiben = h('input', { type: 'checkbox', id: 'an-bleiben', checked: true });
    const bleibenZeile = h('label', { class: 'haken', for: 'an-bleiben' }, bleiben, h('span', {}, 'Auf diesem Gerät angemeldet bleiben'));
    const knopf = h('button', { type: 'submit', class: 'knopf haupt breit' });
    const sperre = (an, text) => {
      knopf.disabled = an;
      knopf.textContent = an ? 'Einen Moment …' : text;
    };
    const wert = (form, id) => form.querySelector('#' + id).value;

    if (art === 'neu') {
      const form = h('form', { class: 'formular', autocomplete: 'on', novalidate: true },
        feld('an-code', 'Einladungscode', { type: 'text', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', placeholder: CODE_MUSTER, required: true },
          'Den Code hast du mit dem Link bekommen. Du brauchst ihn nur einmal je Gerät.'),
        feld('an-name', 'Dein Name', { type: 'text', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', required: true }, 'Frei wählbar, 2 bis 30 Zeichen.'),
        feld('an-pw', 'Passwort', { type: 'password', autocomplete: 'new-password', required: true }, 'Mindestens 8 Zeichen. Nur du kennst es, es wird nirgends hochgeladen.'),
        feld('an-pw2', 'Passwort wiederholen', { type: 'password', autocomplete: 'new-password', required: true }),
        bleibenZeile, meldung, knopf);
      sperre(false, 'Konto anlegen');
      form.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        if (wert(form, 'an-code').trim() === '') return sag('Bitte gib deinen Einladungscode ein.');
        if (wert(form, 'an-pw') !== wert(form, 'an-pw2')) return sag('Die beiden Passwörter sind nicht gleich.');
        sperre(true);
        try {
          const pruefDatei = await ladePruefdatei();
          await tresor.einrichten({ code: wert(form, 'an-code'), name: wert(form, 'an-name'), passwort: wert(form, 'an-pw'), bleiben: bleiben.checked, info, pruefDatei });
          beiErfolg();
        } catch (e) {
          sag(e.message || 'Das hat nicht geklappt.');
          sperre(false, 'Konto anlegen');
        }
        return undefined;
      });
      karte.append(h('h1', {}, 'Neues Konto anlegen'),
        h('p', {}, 'Leg dein Konto für dieses Gerät an. Dein Lernfortschritt wird mit deinem Passwort verschlüsselt und bleibt auf diesem Gerät.'),
        form,
        h('p', { class: 'kasten k-hinweis' }, h('strong', {}, 'Passwort gut merken. '), 'Es gibt keine Funktion „Passwort vergessen“. Ohne Passwort ist dein Fortschritt nicht mehr lesbar.'),
        h('p', { class: 'kasten k-ruhig' }, 'Du lernst schon auf einem anderen Gerät? Dann ',
          h('button', { type: 'button', class: 'textknopf', 'data-pruef': 'zu-uebertragen', onclick: () => wechsel('uebertragen') }, 'übertrag dein Konto'),
          '. Ein neues Konto beginnt ohne deinen bisherigen Fortschritt.'));
    } else if (art === 'code') {
      const wer = tresor.angemeldet();
      const form = h('form', { class: 'formular', novalidate: true },
        feld('an-code', 'Neuer Einladungscode', { type: 'text', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', placeholder: CODE_MUSTER, required: true }),
        feld('an-pw', 'Dein Passwort', { type: 'password', autocomplete: 'current-password', required: true }),
        meldung, knopf,
        h('button', { type: 'button', class: 'knopf ruhig breit', onclick: () => { tresor.abmelden(); location.reload(); } }, 'Abmelden'));
      sperre(false, 'Code übernehmen');
      form.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        sperre(true);
        try {
          const pruefDatei = await ladePruefdatei();
          await tresor.erneuereCode({ code: wert(form, 'an-code'), passwort: wert(form, 'an-pw'), info, pruefDatei });
          beiErfolg();
        } catch (e) {
          sag(e.message || 'Das hat nicht geklappt.');
          sperre(false, 'Code übernehmen');
        }
      });
      karte.append(h('h1', {}, 'Neuer Einladungscode nötig'),
        h('p', {}, `Hallo ${wer ? wer.name : ''}. Die Lernwelten wurden mit einem neuen Einladungscode veröffentlicht. Gib den neuen Code ein. Dein Fortschritt bleibt erhalten.`),
        form);
    } else if (art === 'uebertragen') {
      zeichneUebertragen(karte, { bleiben, bleibenZeile, knopf, sperre, sag });
    } else if (!tresor.hatKonten()) {
      // Anmelden, aber auf diesem Gerät gibt es kein Konto: erklären statt totem Ende.
      karte.append(h('h1', {}, 'Anmelden'),
        h('p', { 'data-pruef': 'ohne-konto' }, 'Auf diesem Gerät gibt es noch kein Konto. Dein Konto liegt auf dem Gerät, auf dem du es angelegt hast – es gibt keinen Server, der es kennt.'),
        h('p', {}, 'So kommst du auf diesem Gerät weiter:'),
        h('div', { class: 'wege-liste' },
          wegKnopf('geraet', 'Konto von einem anderen Gerät übertragen', 'Mit der Datei oder dem Code von deinem anderen Gerät. Dein Fortschritt kommt mit.', () => wechsel('uebertragen'), 'weg-uebertragen'),
          wegKnopf('profil', 'Mit Einladungscode neu beginnen', 'Neues Konto auf diesem Gerät. Der Fortschritt vom anderen Gerät kommt dabei nicht mit.', () => wechsel('neu'), 'weg-neu')));
    } else {
      const namen = tresor.kontoNamen();
      const nameFeld = namen.length > 1
        ? h('div', { class: 'feld' }, h('label', { for: 'an-name' }, 'Konto auf diesem Gerät'),
          h('select', { id: 'an-name', name: 'an-name', autocomplete: 'username' }, namen.map((n) => h('option', { value: n }, n))))
        : feld('an-name', 'Dein Name', { type: 'text', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', required: true });
      const form = h('form', { class: 'formular', autocomplete: 'on', novalidate: true },
        nameFeld,
        feld('an-pw', 'Passwort', { type: 'password', autocomplete: 'current-password', required: true }),
        bleibenZeile, meldung, knopf);
      if (namen.length === 1) form.querySelector('#an-name').value = namen[0];
      sperre(false, 'Anmelden');
      form.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        sperre(true);
        try {
          await tresor.anmelden({ name: wert(form, 'an-name'), passwort: wert(form, 'an-pw'), bleiben: bleiben.checked });
          beiErfolg();
        } catch (e) {
          sag(e.message || 'Das hat nicht geklappt.');
          sperre(false, 'Anmelden');
        }
      });
      karte.append(h('h1', {}, 'Schön, dass du wieder da bist'),
        h('p', {}, namen.length > 1 ? 'Wähl dein Konto und gib dein Passwort ein.' : 'Melde dich mit deinem Konto auf diesem Gerät an.'),
        form,
        wegKnopf('geraet', 'Konto von einem anderen Gerät übertragen', 'Du lernst schon woanders? Hol dein Konto samt Fortschritt hierher.', () => wechsel('uebertragen'), 'weg-uebertragen'),
        h('details', { class: 'klappe' }, h('summary', {}, 'Passwort vergessen?'),
          h('p', {}, 'Ein vergessenes Passwort lässt sich nicht zurückholen, auch nicht mit einer Sicherung. Du kannst unter „Neues Konto“ mit einem anderen Namen neu starten.')));
    }
    rahmen.append(h('p', { class: 'leise mittig-text' }, 'Lernwerk ist eine Übungshilfe auf Basis deiner Unterlagen. Keine Garantie für Prüfungsfragen.'));
    ziel.replaceChildren(art === 'code' ? rahmen : (rahmen.insertBefore(reiter(), karte), rahmen));
    const erstes = karte.querySelector('input:not([type="checkbox"]):not([type="file"]), select, .weg-knopf');
    if (erstes) erstes.focus({ preventScroll: true });
  }

  // Konto von einem anderen Gerät: Datei wählen oder Code einfügen, Passwort eingeben.
  function zeichneUebertragen(karte, { bleiben, bleibenZeile, knopf, sperre, sag }) {
    const datei = h('input', { type: 'file', id: 'ue-datei', accept: '.json,.txt,application/json,text/plain' });
    const dateiName = h('p', { class: 'leise', 'aria-live': 'polite' });
    let dateiInhalt = null;
    datei.addEventListener('change', async () => {
      dateiInhalt = null;
      const f = datei.files && datei.files[0];
      if (!f) { dateiName.textContent = ''; return; }
      if (f.size > 5 * 1024 * 1024) { dateiName.textContent = ''; sag('Diese Datei ist zu groß für eine Lernwerk-Kontodatei.'); return; }
      dateiInhalt = await f.text();
      dateiName.textContent = `Gewählt: ${f.name}`;
    });
    const code = h('textarea', { id: 'ue-code', rows: 3, autocomplete: 'off', spellcheck: 'false', autocapitalize: 'none', placeholder: 'LERNWERK-KONTO-1:…' });
    const konflikt = h('div', { class: 'kasten k-gefahr', hidden: true, role: 'group', 'aria-labelledby': 'ue-konflikt' });
    const form = h('form', { class: 'formular', novalidate: true },
      h('div', { class: 'feld datei-wahl' }, h('label', { for: 'ue-datei' }, 'Übertragungsdatei'), datei, dateiName),
      h('p', { class: 'oder' }, 'oder'),
      h('div', { class: 'feld' }, h('label', { for: 'ue-code' }, 'Code einfügen'), code),
      feld('ue-pw', 'Passwort deines Kontos', { type: 'password', autocomplete: 'current-password', required: true }, 'Dasselbe Passwort wie am anderen Gerät.'),
      bleibenZeile, konflikt, meldung, knopf);
    sperre(false, 'Konto übernehmen');
    const uebernimm = async (ersetzen) => {
      const eingabe = (code.value.trim() || dateiInhalt || '').trim();
      if (!eingabe) return sag('Wähl die Übertragungsdatei oder füge den Code ein.');
      konflikt.hidden = true;
      sperre(true);
      try {
        await tresor.uebernimmKonto({ datei: eingabe, passwort: form.querySelector('#ue-pw').value, bleiben: bleiben.checked, ersetzen });
        beiErfolg();
      } catch (e) {
        sperre(false, 'Konto übernehmen');
        if (e && e.art === 'konflikt') {
          konflikt.replaceChildren(
            h('p', { id: 'ue-konflikt' }, h('strong', {}, e.message + ' '), 'Soll es durch das übertragene Konto ersetzt werden? Das Konto auf diesem Gerät und sein Fortschritt gehen dabei verloren.'),
            h('div', { class: 'knoepfe' },
              h('button', { type: 'button', class: 'knopf gefahr', 'data-pruef': 'ue-ersetzen', onclick: () => uebernimm(true) }, 'Ja, ersetzen'),
              h('button', { type: 'button', class: 'knopf ruhig', onclick: () => { konflikt.hidden = true; } }, 'Abbrechen')));
          konflikt.hidden = false;
          konflikt.querySelector('button').focus();
        } else {
          sag(e.message || 'Das hat nicht geklappt.');
        }
      }
      return undefined;
    };
    form.addEventListener('submit', (ev) => { ev.preventDefault(); uebernimm(false); });
    karte.append(
      h('button', { type: 'button', class: 'zurueck', onclick: () => { art = 'anmelden'; zeichne(); } }, ikon('zurueck'), h('span', {}, 'Zurück')),
      h('h1', {}, 'Konto übertragen'),
      h('ol', { class: 'schritte' },
        h('li', {}, 'Öffne Lernwerk auf dem Gerät, auf dem dein Konto liegt.'),
        h('li', {}, 'Geh zu Profil → „Konto übertragen“ und speichere die Datei oder kopiere den Code.'),
        h('li', {}, 'Wähl die Datei hier aus oder füge den Code ein und gib dein Passwort ein.')),
      form,
      h('p', { class: 'leise' }, 'Die Datei ist mit deinem Passwort verschlüsselt. Ohne Passwort kann niemand sie lesen – auch du nicht.'));
  }

  zeichne();
}
