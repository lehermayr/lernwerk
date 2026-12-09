// Hintergrundbilder (Naturfotos aus bilder/natur/). Liegen fest hinter der ganzen App und wechseln, wenn eine Frage
// beantwortet oder eine Karte bewertet wurde (wechsle()). Auf den übrigen Seiten steht das Bild ruhig.
//
// - Bilder kommen nur aus dem eigenen Ordner; die Liste (liste.json) wird erst beim Start geholt, jedes Bild erst,
//   wenn es gebraucht wird. Das jeweils nächste Bild wird vorab geladen, damit der Wechsel ohne Warten geht.
// - Sanfte Überblendung über CSS (bei „Bewegung reduzieren“ ohne Übergang, siehe app.css).
// - Datensparmodus (prefers-reduced-data oder Save-Data): keine Bilder.
// - Fehlt die Liste oder ein Bild, läuft alles weiter wie bisher; ohne ein einziges ladbares Bild gilt das ruhige Design.
// - Schalter: Konto-Einstellung `hintergrund` (aus = false). Für die Anmeldeseite merkt sich das Gerät die letzte Wahl.

import { erzeugeFolge, pruefeListe } from './bildfolge.js';

const ORDNER = 'bilder/natur/';
const UEBERBLENDUNG_MS = 800;
const SCHLUESSEL_LETZTES = 'lernwerk.hintergrund-letztes';
const SCHLUESSEL_AUS = 'lernwerk.hintergrund-aus';

let ebene = null;          // <div class="hintergrund">
let bilder = [];           // aus liste.json
let folge = null;
let an = false;
let listeLaedt = null;
let vorrat = null;         // { nr, img, bereit: Promise<boolean> } – das vorab geladene nächste Bild
let wechselNr = 0;         // zählt Wechsel; ein späterer Wechsel überholt einen früheren, der noch lädt
let gezeigt = 0;           // Zahl der tatsächlich gezeigten Bilder (für den Prüflauf)

const lies = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const schreib = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* egal */ } };
const mq = (q) => { try { return matchMedia(q).matches; } catch (e) { return false; } };

export function datenSparen() {
  return mq('(prefers-reduced-data: reduce)') || !!(navigator.connection && navigator.connection.saveData);
}

// Gerätewahl für die Anmeldeseite (bevor ein Konto geladen ist)
export const geraetWillBilder = () => lies(SCHLUESSEL_AUS) !== '1';

function holeEbene() {
  if (!ebene) {
    ebene = document.createElement('div');
    ebene.className = 'hintergrund';
    ebene.setAttribute('aria-hidden', 'true');
    document.body.prepend(ebene);
  }
  return ebene;
}

async function ladeListe() {
  if (!listeLaedt) {
    listeLaedt = fetch(ORDNER + 'liste.json', { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then((roh) => pruefeListe(roh))
      .catch(() => []);
  }
  bilder = await listeLaedt;
  if (!folge && bilder.length) {
    const alt = Number.parseInt(lies(SCHLUESSEL_LETZTES) || '', 10);
    folge = erzeugeFolge(bilder.length, { start: Number.isInteger(alt) ? alt : null });
  }
  return bilder;
}

// Lädt Bild Nummer nr. Rückgabe: { nr, img, bereit } – bereit ergibt true, wenn das Bild dekodiert ist.
function lade(nr) {
  const img = new Image();
  img.alt = '';
  img.decoding = 'async';
  img.className = 'hg-bild';
  const bereit = new Promise((fertig) => {
    img.onload = () => { (img.decode ? img.decode() : Promise.resolve()).then(() => fertig(true), () => fertig(true)); };
    img.onerror = () => fertig(false);
  });
  img.src = ORDNER + bilder[nr].datei;
  return { nr, img, bereit };
}

// Holt das nächste ladbare Bild (höchstens einige Versuche, fehlende Dateien werden gesperrt).
async function naechstesBereit() {
  for (let versuch = 0; versuch < 4; versuch++) {
    let k = vorrat;
    vorrat = null;
    if (!k) {
      const nr = folge.naechstes();
      if (nr === null) return null;
      k = lade(nr);
    }
    if (await k.bereit) return k;
    folge.sperre(k.nr);
  }
  return null;
}

function bereiteVor() {
  if (!an || vorrat || !folge) return;
  const nr = folge.naechstes();
  if (nr !== null) vorrat = lade(nr);
}

function zeige(k) {
  const el = holeEbene();
  const b = bilder[k.nr];
  if (b.farbe) el.style.backgroundColor = b.farbe;
  el.dataset.bild = b.datei;
  el.dataset.hell = b.hell ? 'ja' : 'nein';
  el.dataset.gezeigt = String(++gezeigt);
  const alte = [...el.querySelectorAll('.hg-bild')];
  el.append(k.img);
  // erst im nächsten Bild einblenden, damit die Überblendung greift
  requestAnimationFrame(() => requestAnimationFrame(() => k.img.classList.add('da')));
  setTimeout(() => { for (const a of alte) a.remove(); }, UEBERBLENDUNG_MS + 150);
  schreib(SCHLUESSEL_LETZTES, String(k.nr));
  document.body.classList.add('mit-hintergrund');
}

async function wechselIntern() {
  const meiner = ++wechselNr;
  await ladeListe();
  if (!an) return;
  if (!bilder.length || !folge) { schalteDesign(false); return; }
  const k = await naechstesBereit();
  if (!an || meiner !== wechselNr) { if (k && !vorrat) vorrat = k; return; }
  if (!k) {
    if (!gezeigt) schalteDesign(false);      // kein einziges Bild ladbar: ruhiges Design
    return;
  }
  zeige(k);
  // Das nächste Bild in Ruhe vorladen, nachdem dieses steht
  setTimeout(bereiteVor, UEBERBLENDUNG_MS + 200);
}

function schalteDesign(mitBild) {
  document.body.classList.toggle('mit-hintergrund', mitBild);
  if (!mitBild && ebene) { ebene.remove(); ebene = null; }
}

// Start (auch auf der Anmeldeseite). wunsch: true/false (Konto-Einstellung) oder undefined (Gerätewahl).
export function starteHintergrund(wunsch) {
  setzeAn(wunsch === undefined ? geraetWillBilder() : wunsch !== false, { merken: false });
}

export function setzeAn(wert, { merken = true } = {}) {
  if (merken) schreib(SCHLUESSEL_AUS, wert ? null : '1');
  const vorher = an;
  an = !!wert && !datenSparen();
  if (!an) { wechselNr++; vorrat = null; schalteDesign(false); return; }
  if (vorher && ebene) return;
  holeEbene();
  document.body.classList.add('mit-hintergrund');   // Platz fürs Bild gleich reservieren, damit nichts springt
  wechselIntern();
}

// Nach einer beantworteten Frage oder bewerteten Karte. Kehrt sofort zurück; das Bild folgt im Hintergrund.
export function wechsle() {
  if (!an) return;
  wechselIntern().catch(() => {});
}

export const istAn = () => an;
