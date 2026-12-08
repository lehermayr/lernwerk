// Anmeldung: Konto auf diesem Gerät einrichten, anmelden, neuen Einladungscode eingeben.
// Solange niemand angemeldet ist, zeigt die App nur diese Ansicht. Muster: Investment-App.

import { h } from './dom.js';
import { feld, laedt, fehlerKarte, leer } from './bausteine.js';
import { zugang, ladePruefdatei } from './daten.js';
import * as tresor from './tresor.js';

const CODE_MUSTER = 'XXXX-XXXX-XXXX-XXXX-XXXX';

function marke() {
  return h('div', { class: 'wortmarke gross' }, h('img', { src: 'icons/icon.svg', alt: '', width: 44, height: 44 }), h('span', {}, 'Lernwerk'));
}

// modus: 'anmelden', 'einrichten' oder 'code' (neuer Einladungscode für das angemeldete Konto)
export function zeigeAnmeldung(ziel, { beiErfolg, modus }) {
  let art = modus || (tresor.hatKonten() ? 'anmelden' : 'einrichten');
  const meldung = h('p', { class: 'meldung', role: 'alert' });
  const sag = (text) => {
    meldung.textContent = text;
    meldung.className = 'meldung schlecht';
  };

  async function zeichne() {
    meldung.textContent = '';
    meldung.className = 'meldung';
    const rahmen = h('div', { class: 'anmeldung' }, marke());
    const karte = h('section', { class: 'karte' });
    rahmen.append(karte);
    if (!tresor.verfuegbar()) {
      karte.append(h('h1', {}, 'Dieser Browser ist zu alt'),
        h('p', {}, 'Lernwerk braucht einen aktuellen Browser (Chrome, Edge, Firefox oder Safari ab 2023) und eine https-Adresse, damit es die Lernwelten entschlüsseln kann.'));
      ziel.replaceChildren(rahmen);
      return;
    }

    // Einrichten und neuer Code brauchen die Prüfangabe aus dem Netz. Anmelden geht auch ohne Netz.
    let info = null;
    if (art !== 'anmelden') {
      ziel.replaceChildren(h('div', { class: 'anmeldung' }, marke(), laedt()));
      try {
        info = await zugang();
      } catch (e) {
        ziel.replaceChildren(h('div', { class: 'anmeldung' }, marke(), fehlerKarte(e, zeichne,
          tresor.hatKonten() && art === 'einrichten' ? h('button', { type: 'button', class: 'knopf ruhig', onclick: () => { art = 'anmelden'; zeichne(); } }, 'Zur Anmeldung') : null)));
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

    if (art === 'einrichten') {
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
      karte.append(...[h('h1', {}, 'Willkommen bei Lernwerk'),
        h('p', {}, 'Leg dein Konto für dieses Gerät an. Dein Lernfortschritt wird mit deinem Passwort verschlüsselt und bleibt auf diesem Gerät.'),
        form,
        h('p', { class: 'kasten k-hinweis' }, h('strong', {}, 'Passwort gut merken. '), 'Es gibt keine Funktion „Passwort vergessen“. Ohne Passwort ist dein Fortschritt auf diesem Gerät nicht mehr lesbar.'),
        tresor.hatKonten() ? h('p', {}, h('button', { type: 'button', class: 'knopf ruhig', onclick: () => { art = 'anmelden'; zeichne(); } }, 'Ich habe schon ein Konto auf diesem Gerät')) : null].filter(Boolean));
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
    } else {
      const form = h('form', { class: 'formular', autocomplete: 'on', novalidate: true },
        feld('an-name', 'Dein Name', { type: 'text', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', required: true }),
        feld('an-pw', 'Passwort', { type: 'password', autocomplete: 'current-password', required: true }),
        bleibenZeile, meldung, knopf);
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
        h('p', {}, 'Melde dich mit dem Konto an, das du auf diesem Gerät angelegt hast.'),
        form,
        h('details', { class: 'klappe' }, h('summary', {}, 'Neu hier oder Passwort vergessen?'),
          h('p', {}, 'Neu auf diesem Gerät: Leg mit dem Einladungscode ein eigenes Konto an. Dein Fortschritt ist von anderen Konten getrennt.'),
          h('p', {}, 'Passwort vergessen: Ein vergessenes Passwort lässt sich nicht zurückholen. Du kannst ein neues Konto mit anderem Namen anlegen und neu starten.'),
          h('p', {}, h('button', { type: 'button', class: 'knopf ruhig', onclick: () => { art = 'einrichten'; zeichne(); } }, 'Neues Konto anlegen'))));
    }
    rahmen.append(h('p', { class: 'leise mittig-text' }, 'Lernwerk ist eine Übungshilfe auf Basis deiner Unterlagen. Keine Garantie für Prüfungsfragen.'));
    ziel.replaceChildren(rahmen);
    const erstes = karte.querySelector('input');
    if (erstes) erstes.focus();
  }

  zeichne();
}
