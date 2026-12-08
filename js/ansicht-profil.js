// Profil: Konto auf diesem Gerät. Abmelden, Passwort ändern, neuer Einladungscode, Fortschritt exportieren, Konto löschen.

import { h, ikon, melde } from './dom.js';
import { feld } from './bausteine.js';
import { zugang, ladePruefdatei, leereCache } from './daten.js';
import { exportDaten } from './speicher.js';
import * as tresor from './tresor.js';

function ladeHerunter(name, inhalt) {
  const url = URL.createObjectURL(new Blob([inhalt], { type: 'application/json' }));
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// Nach Abmelden oder Löschen: Adresse auf den Start setzen (ohne die alte Ansicht noch einmal zu zeichnen) und neu laden.
function neuStart() {
  history.replaceState(null, '', location.pathname + location.search + '#/');
  location.reload();
}

export async function zeigeProfil(ziel) {
  const wer = tresor.angemeldet();
  const meldung = h('p', { class: 'meldung', role: 'status' });
  const sag = (text, gut = true) => {
    meldung.textContent = text;
    meldung.className = 'meldung ' + (gut ? 'gut' : 'schlecht');
  };
  const wert = (form, id) => form.querySelector('#' + id).value;
  const klappe = (form) => { for (const f of [pwForm, codeForm, loeschFrage]) f.hidden = f !== form ? true : !f.hidden; meldung.textContent = ''; meldung.className = 'meldung'; };

  const pwForm = h('form', { class: 'formular', novalidate: true, hidden: true },
    h('h3', {}, 'Passwort ändern'),
    feld('p-alt', 'Bisheriges Passwort', { type: 'password', autocomplete: 'current-password' }),
    feld('p-neu', 'Neues Passwort', { type: 'password', autocomplete: 'new-password' }, 'Mindestens 8 Zeichen.'),
    feld('p-neu2', 'Neues Passwort wiederholen', { type: 'password', autocomplete: 'new-password' }),
    h('button', { type: 'submit', class: 'knopf haupt' }, 'Passwort ändern'));
  pwForm.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (wert(pwForm, 'p-neu') !== wert(pwForm, 'p-neu2')) return sag('Die beiden neuen Passwörter sind nicht gleich.', false);
    try {
      await tresor.aenderePasswort({ alt: wert(pwForm, 'p-alt'), neu: wert(pwForm, 'p-neu') });
      pwForm.reset();
      pwForm.hidden = true;
      sag('Passwort geändert. Dein Fortschritt ist jetzt mit dem neuen Passwort verschlüsselt.');
    } catch (e) {
      sag(e.message || 'Das hat nicht geklappt.', false);
    }
    return undefined;
  });

  const codeForm = h('form', { class: 'formular', novalidate: true, hidden: true },
    h('h3', {}, 'Neuen Einladungscode eingeben'),
    h('p', { class: 'leise' }, 'Nur nötig, wenn du einen neuen Code bekommen hast. Dein Fortschritt bleibt erhalten.'),
    feld('c-code', 'Neuer Einladungscode', { type: 'text', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', placeholder: 'XXXX-XXXX-XXXX-XXXX-XXXX' }),
    feld('c-pw', 'Dein Passwort', { type: 'password', autocomplete: 'current-password' }),
    h('button', { type: 'submit', class: 'knopf haupt' }, 'Code übernehmen'));
  codeForm.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    try {
      const info = await zugang();
      if (!info) throw new Error('Unter dieser Adresse ist gerade nichts veröffentlicht.');
      await tresor.erneuereCode({ code: wert(codeForm, 'c-code'), passwort: wert(codeForm, 'c-pw'), info, pruefDatei: await ladePruefdatei() });
      leereCache();
      codeForm.reset();
      codeForm.hidden = true;
      sag('Der neue Einladungscode ist gespeichert.');
    } catch (e) {
      sag(e.message || 'Das hat nicht geklappt.', false);
    }
  });

  const loeschFrage = h('div', { class: 'kasten k-gefahr', hidden: true, role: 'group', 'aria-labelledby': 'l-frage' },
    h('p', { id: 'l-frage' }, h('strong', {}, 'Konto wirklich löschen? '), `Das Konto „${wer.name}“ und dein gesamter Lernfortschritt werden von diesem Gerät entfernt. Das lässt sich nicht rückgängig machen.`),
    h('div', { class: 'knoepfe' },
      h('button', { type: 'button', class: 'knopf gefahr', 'data-pruef': 'loeschen-ja', onclick: () => { tresor.loescheKonto(); neuStart(); } }, 'Ja, endgültig löschen'),
      h('button', { type: 'button', class: 'knopf ruhig', onclick: () => { loeschFrage.hidden = true; } }, 'Nein, behalten')));

  const reihe = (symbol, titel, text, knopf) => h('li', { class: 'profilzeile' }, h('span', { class: 'weg-bild', 'aria-hidden': 'true' }, ikon(symbol)),
    h('span', { class: 'reihe-text' }, h('strong', {}, titel), h('span', { class: 'leise' }, text)), knopf);

  ziel.replaceChildren(
    h('header', { class: 'seitenkopf' }, h('h1', { tabindex: -1 }, 'Profil'), h('p', { class: 'unterzeile' }, 'Angemeldet als ', h('strong', {}, wer.name), '.')),
    h('p', { class: 'kasten k-ruhig' }, 'Dein Lernfortschritt ist mit deinem Passwort verschlüsselt und liegt nur auf diesem Gerät. Er wird nirgends hochgeladen und nicht mit anderen Geräten abgeglichen.'),
    h('section', { class: 'karte', 'aria-labelledby': 'pk-titel' }, h('h2', { id: 'pk-titel' }, 'Konto'),
      h('ul', { class: 'profilliste' },
        reihe('profil', 'Abmelden', 'Dein Fortschritt bleibt auf dem Gerät.', h('button', { type: 'button', class: 'knopf klein haupt', 'data-pruef': 'abmelden', onclick: () => { tresor.abmelden(); neuStart(); } }, 'Abmelden')),
        reihe('info', 'Passwort ändern', 'Der Fortschritt wird neu verschlüsselt.', h('button', { type: 'button', class: 'knopf klein ruhig', 'data-pruef': 'pw', onclick: () => klappe(pwForm) }, 'Ändern')),
        reihe('wiederholen', 'Neuer Einladungscode', 'Wenn du einen neuen Code bekommen hast.', h('button', { type: 'button', class: 'knopf klein ruhig', 'data-pruef': 'code', onclick: () => klappe(codeForm) }, 'Eingeben')),
        reihe('laden', 'Fortschritt exportieren', 'Speichert deinen Stand als Datei.', h('button', { type: 'button', class: 'knopf klein ruhig', 'data-pruef': 'export', onclick: () => {
          const tag = new Date().toISOString().slice(0, 10);
          ladeHerunter(`lernwerk-fortschritt-${tag}.json`, JSON.stringify(exportDaten(), null, 2));
          melde('Die Datei mit deinem Fortschritt wurde gespeichert. Sie ist nicht verschlüsselt.');
        } }, 'Exportieren')),
        reihe('kreuz', 'Konto löschen', 'Entfernt Konto und Fortschritt von diesem Gerät.', h('button', { type: 'button', class: 'knopf klein ruhig', 'data-pruef': 'loeschen', onclick: () => klappe(loeschFrage) }, 'Löschen'))),
      pwForm, codeForm, loeschFrage, meldung),
    h('section', { class: 'karte', 'aria-labelledby': 'pg-titel' }, h('h2', { id: 'pg-titel' }, 'Gut zu wissen'),
      h('p', {}, 'Weitere Personen legen auf diesem Gerät mit dem Einladungscode ein eigenes Konto an: abmelden, dann „Neues Konto anlegen“. Niemand sieht den Fortschritt eines anderen.'),
      h('p', {}, 'Inhalte, die du schon geöffnet hast, bleiben ohne Netz verfügbar. Neue Fassungen holt die App, sobald du wieder online bist.'),
      h('p', { class: 'leise' }, 'Ein vergessenes Passwort lässt sich nicht zurückholen. Lernwerk ist eine Übungshilfe auf Basis der Unterlagen und keine Garantie für Prüfungsfragen.')));
}
