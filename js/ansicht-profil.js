// Profil: Konto auf diesem Gerät. Abmelden, Passwort ändern, neuer Einladungscode, Konto übertragen oder sichern, Konto löschen.

import { h, ikon, melde } from './dom.js';
import { feld } from './bausteine.js';
import { zugang, ladePruefdatei, leereCache } from './daten.js';
import { sichere, holeStand, setzeHintergrund } from './speicher.js';
import { setzeAn as setzeHintergrundAn, datenSparen } from './hintergrund.js';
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
  const klappe = (form) => { for (const f of [pwForm, codeForm, uebertrag, loeschFrage]) f.hidden = f !== form ? true : !f.hidden; meldung.textContent = ''; meldung.className = 'meldung'; };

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

  // Konto übertragen oder sichern: verschlüsselte Datei (und, wenn kurz genug, ein Code zum Kopieren).
  const uebertragInhalt = h('div', { class: 'uebertrag' });
  const uebertrag = h('div', { class: 'formular', hidden: true, 'data-pruef': 'uebertrag' },
    h('h3', {}, 'Konto übertragen oder sichern'),
    h('p', {}, 'Mit der Übertragungsdatei holst du dein Konto samt Fortschritt auf ein anderes Gerät oder in einen anderen Browser: dort „Anmelden“ und dann „Konto übertragen“ wählen.'),
    h('p', {}, 'Sie ist auch eine Sicherung: Wurden die Browserdaten gelöscht, liest du sie auf demselben Weg wieder ein.'),
    h('p', { class: 'kasten k-hinweis' }, h('strong', {}, 'Nur mit Passwort. '), 'Die Datei ist mit deinem Passwort verschlüsselt. Ohne Passwort kann sie niemand lesen – auch du nicht. Bei einem vergessenen Passwort hilft sie deshalb nicht.'),
    h('p', { class: 'leise' }, 'Sie enthält deinen Stand von jetzt. Was du danach lernst, steht erst in einer neuen Datei.'),
    uebertragInhalt);
  async function fuelleUebertrag() {
    uebertragInhalt.replaceChildren(h('p', { class: 'leise' }, 'Wird vorbereitet …'));
    try {
      await sichere();
      const datei = await tresor.erzeugeUebertragung();
      const code = await tresor.alsTextCode(datei);
      const tag = new Date().toISOString().slice(0, 10);
      const feldCode = code ? h('textarea', { class: 'code-feld', readonly: true, rows: 4, 'aria-label': 'Code zum Kopieren', 'data-pruef': 'ue-code' }, code) : null;
      uebertragInhalt.replaceChildren(...[          // ohne Code: null wegfiltern, sonst stünde „null“ als Text da
        h('button', { type: 'button', class: 'knopf haupt', 'data-pruef': 'ue-speichern', onclick: () => {
          ladeHerunter(`lernwerk-konto-${tag}.json`, JSON.stringify(datei));
          melde('Die Übertragungsdatei wurde gespeichert. Sie ist mit deinem Passwort verschlüsselt.');
        } }, ikon('laden'), h('span', {}, 'Übertragungsdatei speichern')),
        code ? h('p', { class: 'oder' }, 'oder') : null,
        code ? h('div', { class: 'feld' }, h('p', {}, 'Code kopieren und am anderen Gerät einfügen, zum Beispiel über eine Nachricht an dich selbst:'), feldCode,
          h('button', { type: 'button', class: 'knopf ruhig klein', onclick: async () => {
            try { await navigator.clipboard.writeText(code); melde('Der Code ist kopiert.'); } catch (e) { feldCode.focus(); feldCode.select(); melde('Markiert. Kopier ihn jetzt mit Strg+C oder „Kopieren“.'); }
          } }, 'Code kopieren')) : h('p', { class: 'leise' }, 'Dein Fortschritt ist für einen Code zum Kopieren zu groß. Nimm die Datei.')].filter(Boolean));
    } catch (e) {
      uebertragInhalt.replaceChildren(h('p', { class: 'meldung schlecht' }, e.message || 'Das hat nicht geklappt.'));
    }
  }

  const loeschFrage = h('div', { class: 'kasten k-gefahr', hidden: true, role: 'group', 'aria-labelledby': 'l-frage' },
    h('p', { id: 'l-frage' }, h('strong', {}, 'Konto wirklich löschen? '), `Das Konto „${wer.name}“ und dein gesamter Lernfortschritt werden von diesem Gerät entfernt. Das lässt sich nicht rückgängig machen.`),
    h('div', { class: 'knoepfe' },
      h('button', { type: 'button', class: 'knopf gefahr', 'data-pruef': 'loeschen-ja', onclick: () => { tresor.loescheKonto(); neuStart(); } }, 'Ja, endgültig löschen'),
      h('button', { type: 'button', class: 'knopf ruhig', onclick: () => { loeschFrage.hidden = true; } }, 'Nein, behalten')));

  const reihe = (symbol, titel, text, knopf) => h('li', { class: 'profilzeile' }, h('span', { class: 'weg-bild', 'aria-hidden': 'true' }, ikon(symbol)),
    h('span', { class: 'reihe-text' }, h('strong', {}, titel), h('span', { class: 'leise' }, text)), knopf);

  // Darstellung: Hintergrundbilder an oder aus (Einstellung des Kontos)
  const bilderAn = holeStand().einstellungen.hintergrund !== false;
  const schalter = h('input', { type: 'checkbox', id: 'hg-schalter', role: 'switch', class: 'schalter-feld', 'data-pruef': 'hintergrund-schalter', checked: bilderAn,
    onchange: () => {
      setzeHintergrund(schalter.checked);
      setzeHintergrundAn(schalter.checked);
      melde(schalter.checked ? 'Hintergrundbilder sind an.' : 'Hintergrundbilder sind aus.');
    } });
  const darstellung = h('section', { class: 'karte', 'aria-labelledby': 'pd-titel' }, h('h2', { id: 'pd-titel' }, 'Darstellung'),
    h('label', { class: 'schalter', for: 'hg-schalter' },
      h('span', { class: 'reihe-text' }, h('strong', {}, 'Hintergrundbilder'),
        h('span', { class: 'leise' }, 'Ruhige Naturfotos hinter den Inhalten. Nach jeder Antwort kommt ein neues.')),
      schalter, h('span', { class: 'schalter-bahn', 'aria-hidden': 'true' })),
    datenSparen() ? h('p', { class: 'leise' }, 'Dein Gerät spart gerade Daten. Solange lädt Lernwerk keine Bilder.') : null,
    h('p', { class: 'leise' }, 'Die Fotos stammen von Pexels (pexels.com).'));

  ziel.replaceChildren(
    h('header', { class: 'seitenkopf' }, h('h1', { tabindex: -1 }, 'Profil'), h('p', { class: 'unterzeile' }, 'Angemeldet als ', h('strong', {}, wer.name), '.')),
    h('p', { class: 'kasten k-ruhig' }, 'Dein Lernfortschritt ist mit deinem Passwort verschlüsselt und liegt nur auf diesem Gerät. Er wird nirgends hochgeladen und nicht mit anderen Geräten abgeglichen.'),
    h('section', { class: 'karte', 'aria-labelledby': 'pk-titel' }, h('h2', { id: 'pk-titel' }, 'Konto'),
      h('ul', { class: 'profilliste' },
        reihe('profil', 'Abmelden', 'Dein Fortschritt bleibt auf dem Gerät.', h('button', { type: 'button', class: 'knopf klein haupt', 'data-pruef': 'abmelden', onclick: () => { tresor.abmelden(); neuStart(); } }, 'Abmelden')),
        reihe('info', 'Passwort ändern', 'Der Fortschritt wird neu verschlüsselt.', h('button', { type: 'button', class: 'knopf klein ruhig', 'data-pruef': 'pw', onclick: () => klappe(pwForm) }, 'Ändern')),
        reihe('wiederholen', 'Neuer Einladungscode', 'Wenn du einen neuen Code bekommen hast.', h('button', { type: 'button', class: 'knopf klein ruhig', 'data-pruef': 'code', onclick: () => klappe(codeForm) }, 'Eingeben')),
        reihe('geraet', 'Konto übertragen / sichern', 'Auf ein anderes Gerät mitnehmen oder als Sicherung speichern.', h('button', { type: 'button', class: 'knopf klein ruhig', 'data-pruef': 'export', onclick: () => {
          klappe(uebertrag);
          if (!uebertrag.hidden) fuelleUebertrag();
        } }, 'Öffnen')),
        reihe('kreuz', 'Konto löschen', 'Entfernt Konto und Fortschritt von diesem Gerät.', h('button', { type: 'button', class: 'knopf klein ruhig', 'data-pruef': 'loeschen', onclick: () => klappe(loeschFrage) }, 'Löschen'))),
      pwForm, codeForm, uebertrag, loeschFrage, meldung),
    darstellung,
    h('section', { class: 'karte', 'aria-labelledby': 'pg-titel' }, h('h2', { id: 'pg-titel' }, 'Gut zu wissen'),
      h('p', {}, 'Weitere Personen legen auf diesem Gerät mit dem Einladungscode ein eigenes Konto an: abmelden, dann „Neues Konto“. Niemand sieht den Fortschritt eines anderen.'),
      h('p', {}, 'Dein Konto liegt nur auf diesem Gerät. Für ein zweites Gerät nimmst du es mit „Konto übertragen“ mit. Danach lernst du auf jedem Gerät für sich; es gibt keinen automatischen Abgleich.'),
      h('p', {}, 'Inhalte, die du schon geöffnet hast, bleiben ohne Netz verfügbar. Neue Fassungen holt die App, sobald du wieder online bist.'),
      h('p', { class: 'leise' }, 'Ein vergessenes Passwort lässt sich nicht zurückholen. Lernwerk ist eine Übungshilfe auf Basis der Unterlagen und keine Garantie für Prüfungsfragen.')));
}
