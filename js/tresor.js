// Zugang und Verschlüsselung im Browser.
// Übernommen aus der Investment-App (site/js/tresor.js). Schlüsselableitung, Verschlüsselung und Dateiformat sind
// unverändert; angepasst sind nur Namen, Speicherschlüssel (Präfix „lernwerk.") und Texte.
//
// So ist es aufgebaut:
// - Die Kursdateien liegen verschlüsselt im Netz. Der Datenschlüssel entsteht aus dem Einladungscode.
// - Jede Person legt auf ihrem Gerät ein Konto mit eigenem Namen und Passwort an. Aus dem Passwort entstehen
//   zwei Schlüssel: einer verpackt den Datenschlüssel, der andere verschlüsselt den eigenen Fortschritt.
// - Passwörter werden nirgends gespeichert und nirgends hochgeladen. Gespeichert wird nur Verschlüsseltes (localStorage).
// - Wer „angemeldet bleiben" wählt, lässt die Schlüssel auf dem Gerät liegen, bis er sich abmeldet.

const KONTEN = 'lernwerk.konten-v1';
const NUTZER = 'lernwerk.nutzer-v1-';
const SITZUNG = 'lernwerk.sitzung-v1';
const RUNDEN_PASSWORT = 400000;

let aktiv = null;       // { id, name, dk: CryptoKey (Daten), pk: CryptoKey (persönlich) }

function b64(bytes) {
  const b = new Uint8Array(bytes);
  let s = '';
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));   // in Stücken, sonst zu viele Argumente
  return btoa(s);
}
const von64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const text = (s) => new TextEncoder().encode(s);

export function verfuegbar() {
  return !!(globalThis.crypto && crypto.subtle && typeof DecompressionStream === 'function');
}

function lies(speicher, schluessel) {
  try {
    const roh = speicher.getItem(schluessel);
    return roh ? JSON.parse(roh) : null;
  } catch (e) {
    return null;
  }
}

function schreib(speicher, schluessel, wert) {
  try {
    speicher.setItem(schluessel, JSON.stringify(wert));
    return true;
  } catch (e) {
    return false;
  }
}

function entferne(speicher, schluessel) {
  try {
    speicher.removeItem(schluessel);
  } catch (e) {
    /* nichts zu tun */
  }
}

const kontoId = (name) => String(name || '').trim().toLowerCase();
const codeNormal = (code) => String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

async function pbkdf2(geheim, salz, runden, bits) {
  const basis = await crypto.subtle.importKey('raw', text(geheim), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salz, iterations: runden }, basis, bits));
}

const aes = (roh) => crypto.subtle.importKey('raw', roh, 'AES-GCM', false, ['encrypt', 'decrypt']);

async function verpacke(schluessel, bytes) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, schluessel, bytes);
  return { iv: b64(iv), ct: b64(ct) };
}

async function entpacke(schluessel, paket) {
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: von64(paket.iv) }, schluessel, von64(paket.ct)));
}

// Datendatei: 12 Byte Nonce, dann AES-GCM über gzip-gepackte Bytes (JSON oder, bei Abbildungen, ein WebP-Bild).
async function oeffneBytes(schluessel, puffer) {
  const bytes = new Uint8Array(puffer);
  const gepackt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, schluessel, bytes.slice(12));
  const strom = new Blob([gepackt]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(strom).arrayBuffer());
}

async function oeffneDatei(schluessel, puffer) {
  return JSON.parse(new TextDecoder().decode(await oeffneBytes(schluessel, puffer)));
}

export async function entschluessleDaten(puffer) {
  if (!aktiv) throw new Error('nicht angemeldet');
  return oeffneDatei(aktiv.dk, puffer);
}

// Bilddatei (Abbildung): gleiches Verfahren, gleicher Schlüssel, Ergebnis sind die rohen Bytes (WebP).
export async function entschluessleBytes(puffer) {
  if (!aktiv) throw new Error('nicht angemeldet');
  return oeffneBytes(aktiv.dk, puffer);
}

async function schluesselAusPasswort(passwort, salz, runden) {
  const bits = await pbkdf2(passwort, salz, runden, 512);
  return { kek: await aes(bits.slice(0, 32)), pkRoh: bits.slice(32) };
}

async function datenschluesselAusCode(code, info) {
  const salz = von64(info.salz);
  return pbkdf2(codeNormal(code), salz, info.runden, 256);
}

export const angemeldet = () => (aktiv ? { id: aktiv.id, name: aktiv.name } : null);
export const hatKonten = () => Object.keys(lies(localStorage, KONTEN) || {}).length > 0;

async function starteSitzung(id, name, dkRoh, pkRoh, bleiben) {
  aktiv = { id, name, dk: await aes(dkRoh), pk: await aes(pkRoh) };
  const paket = { id, name, dk: b64(dkRoh), pk: b64(pkRoh) };
  entferne(localStorage, SITZUNG);
  entferne(sessionStorage, SITZUNG);
  schreib(bleiben ? localStorage : sessionStorage, SITZUNG, paket);
}

// Beim Öffnen der App: eine gespeicherte Sitzung fortsetzen. Rückgabe: true, wenn jemand angemeldet ist.
export async function setzeSitzungFort() {
  const s = lies(sessionStorage, SITZUNG) || lies(localStorage, SITZUNG);
  if (!s || !s.dk || !s.pk) return false;
  try {
    aktiv = { id: s.id, name: s.name, dk: await aes(von64(s.dk)), pk: await aes(von64(s.pk)) };
    return true;
  } catch (e) {
    aktiv = null;
    return false;
  }
}

export function abmelden() {
  aktiv = null;
  entferne(localStorage, SITZUNG);
  entferne(sessionStorage, SITZUNG);
}

// Neues Konto auf diesem Gerät. pruefDatei: Inhalt von pruef.enc, damit der Einladungscode geprüft werden kann.
export async function einrichten({ code, name, passwort, bleiben, info, pruefDatei }) {
  const id = kontoId(name);
  if (id.length < 2 || id.length > 30) throw new Error('Der Name braucht 2 bis 30 Zeichen.');
  if (String(passwort || '').length < 8) throw new Error('Das Passwort braucht mindestens 8 Zeichen.');
  const konten = lies(localStorage, KONTEN) || {};
  if (konten[id]) throw new Error('Diesen Namen gibt es auf diesem Gerät schon. Melde dich an oder wähle einen anderen Namen.');
  const dkRoh = await datenschluesselAusCode(code, info);
  try {
    await oeffneDatei(await aes(dkRoh), pruefDatei);
  } catch (e) {
    throw new Error('Der Einladungscode stimmt nicht.');
  }
  const salz = crypto.getRandomValues(new Uint8Array(16));
  const { kek, pkRoh } = await schluesselAusPasswort(passwort, salz, RUNDEN_PASSWORT);
  konten[id] = { name: String(name).trim(), salz: b64(salz), runden: RUNDEN_PASSWORT, dk: await verpacke(kek, dkRoh), erstellt: new Date().toISOString() };
  if (!schreib(localStorage, KONTEN, konten)) throw new Error('Dieser Browser erlaubt kein Speichern (privates Fenster?). Das Konto kann hier nicht angelegt werden.');
  await starteSitzung(id, konten[id].name, dkRoh, pkRoh, bleiben);
}

// Namen der Konten auf diesem Gerät (für die Auswahl beim Anmelden). Die Namen sieht ohnehin jede Person am Gerät.
export function kontoNamen() {
  return Object.values(lies(localStorage, KONTEN) || {}).map((k) => String(k && k.name || '')).filter(Boolean).sort((a, b) => a.localeCompare(b, 'de'));
}

export async function anmelden({ name, passwort, bleiben }) {
  const id = kontoId(name);
  const konto = (lies(localStorage, KONTEN) || {})[id];
  if (!konto) {
    await pbkdf2(String(passwort || ''), new Uint8Array(16), RUNDEN_PASSWORT, 256);     // gleiche Wartezeit wie bei einem echten Konto
    throw new Error('Diesen Namen gibt es auf diesem Gerät nicht. Prüf die Schreibweise oder übertrage dein Konto von deinem anderen Gerät.');
  }
  const { kek, pkRoh } = await schluesselAusPasswort(passwort, von64(konto.salz), konto.runden);
  let dkRoh;
  try {
    dkRoh = await entpacke(kek, konto.dk);
  } catch (e) {
    throw new Error('Das Passwort stimmt nicht.');
  }
  await starteSitzung(id, konto.name, dkRoh, pkRoh, bleiben);
}

// ---------- Konto übertragen oder sichern ----------
// Die Übertragungsdatei enthält das Konto (mit dem verpackten Datenschlüssel, nie den Einladungscode) und den
// Fortschritt. Beides ist mit dem persönlichen Schlüssel aus dem Konto-Passwort verschlüsselt; offen stehen nur
// Kennzeichen, Fassung, Datum und die Angaben zur Schlüsselableitung (Salz, Runden). Ohne Passwort ist sie nicht lesbar.
// Aufbau: { app: 'lernwerk', art: 'konto', v: 1, erstellt, salz, runden, iv, ct }
//         ct entschlüsselt: { v: 1, konto: { name, salz, runden, dk: { iv, ct }, erstellt }, daten: <Fortschritt> | null }
// Das Speicherformat der Konten auf dem Gerät bleibt dabei unverändert.

export const UEBERTRAGUNG_FASSUNG = 1;
export const TEXT_PRAEFIX = 'LERNWERK-KONTO-1:';
export const TEXT_GRENZE = 6000;           // längere Codes sind zum Kopieren unpraktisch; dann nur die Datei

export class KontoFehler extends Error {
  // art: 'format' (keine oder beschädigte Datei), 'fremd' (andere App), 'neuer' (neuere App-Fassung),
  //      'passwort', 'konflikt' (Name schon auf dem Gerät), 'speicher', 'name'
  constructor(art, text, mehr = {}) {
    super(text);
    this.name = 'KontoFehler';
    this.art = art;
    Object.assign(this, mehr);
  }
}

const istObj = (w) => !!w && typeof w === 'object' && !Array.isArray(w);
const istB64 = (w) => typeof w === 'string' && w.length > 0 && w.length < 4000000 && /^[A-Za-z0-9+/]+={0,2}$/.test(w);

export async function erzeugeUebertragung() {
  if (!aktiv) throw new Error('Bitte zuerst anmelden.');
  const konto = (lies(localStorage, KONTEN) || {})[aktiv.id];
  if (!konto) throw new Error('Das Konto wurde auf diesem Gerät nicht gefunden.');
  const innen = { v: UEBERTRAGUNG_FASSUNG, konto: { name: konto.name, salz: konto.salz, runden: konto.runden, dk: konto.dk, erstellt: konto.erstellt || null },
    daten: await ladeNutzerdaten() };
  const paket = await verpacke(aktiv.pk, text(JSON.stringify(innen)));
  return { app: 'lernwerk', art: 'konto', v: UEBERTRAGUNG_FASSUNG, erstellt: new Date().toISOString(), salz: konto.salz, runden: konto.runden, iv: paket.iv, ct: paket.ct };
}

// Dieselbe Datei als Text zum Kopieren (gepackt). null, wenn er zu lang wäre.
export async function alsTextCode(datei) {
  if (typeof CompressionStream !== 'function') return null;
  const strom = new Blob([text(JSON.stringify(datei))]).stream().pipeThrough(new CompressionStream('gzip'));
  const code = TEXT_PRAEFIX + b64(new Uint8Array(await new Response(strom).arrayBuffer()));
  return code.length <= TEXT_GRENZE ? code : null;
}

// Liest eine Übertragung: Objekt, Inhalt der Datei (JSON-Text) oder Text-Code. Prüft nur die offene Hülle.
export async function leseUebertragung(eingabe) {
  let d = eingabe;
  const kaputt = () => new KontoFehler('format', 'Diese Datei oder dieser Code ist beschädigt oder unvollständig. Erzeug die Übertragung am anderen Gerät noch einmal.');
  if (typeof d === 'string') {
    const roh = d.trim();
    if (roh.startsWith(TEXT_PRAEFIX)) {
      try {
        const bytes = von64(roh.slice(TEXT_PRAEFIX.length).replace(/\s+/g, ''));
        const strom = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
        d = JSON.parse(await new Response(strom).text());
      } catch (e) {
        throw kaputt();
      }
    } else if (roh.startsWith('{')) {
      try { d = JSON.parse(roh); } catch (e) { throw kaputt(); }
    } else if (/^LERNWERK-KONTO-\d+:/.test(roh)) {
      throw new KontoFehler('neuer', 'Dieser Code stammt aus einer neueren Fassung von Lernwerk. Lade die Seite neu, damit du die aktuelle App bekommst.');
    } else {
      throw new KontoFehler('fremd', 'Das ist keine Lernwerk-Kontodatei. Wähl die Datei, die du am anderen Gerät unter „Konto übertragen“ gespeichert hast.');
    }
  }
  if (!istObj(d) || d.app !== 'lernwerk' || d.art !== 'konto') {
    throw new KontoFehler('fremd', 'Das ist keine Lernwerk-Kontodatei. Wähl die Datei, die du am anderen Gerät unter „Konto übertragen“ gespeichert hast.');
  }
  if (!Number.isInteger(d.v)) throw kaputt();
  if (d.v > UEBERTRAGUNG_FASSUNG) throw new KontoFehler('neuer', 'Diese Datei stammt aus einer neueren Fassung von Lernwerk. Lade die Seite neu, damit du die aktuelle App bekommst.');
  if (!istB64(d.salz) || !istB64(d.iv) || !istB64(d.ct) || !Number.isInteger(d.runden) || d.runden < 1000 || d.runden > 10000000) throw kaputt();
  return d;
}

// Konto aus einer Übertragung auf diesem Gerät anlegen und anmelden. Gibt es den Namen schon, nur mit ersetzen: true.
export async function uebernimmKonto({ datei, passwort, bleiben = true, ersetzen = false }) {
  const d = await leseUebertragung(datei);
  const { kek, pkRoh } = await schluesselAusPasswort(String(passwort || ''), von64(d.salz), d.runden);
  let innen;
  try {
    innen = JSON.parse(new TextDecoder().decode(await entpacke(await aes(pkRoh), { iv: d.iv, ct: d.ct })));
  } catch (e) {
    throw new KontoFehler('passwort', 'Das Passwort passt nicht zu dieser Datei. Nimm das Passwort deines Kontos vom anderen Gerät.');
  }
  const k = istObj(innen) ? innen.konto : null;
  if (!istObj(k) || typeof k.name !== 'string' || k.salz !== d.salz || k.runden !== d.runden || !istObj(k.dk) || !istB64(k.dk.iv) || !istB64(k.dk.ct)
      || (innen.daten !== null && innen.daten !== undefined && !istObj(innen.daten))) {
    throw new KontoFehler('format', 'Diese Datei ist beschädigt. Erzeug die Übertragung am anderen Gerät noch einmal.');
  }
  let dkRoh;
  try {
    dkRoh = await entpacke(kek, k.dk);
  } catch (e) {
    throw new KontoFehler('format', 'Diese Datei ist beschädigt. Erzeug die Übertragung am anderen Gerät noch einmal.');
  }
  const id = kontoId(k.name);
  if (id.length < 2 || id.length > 30) throw new KontoFehler('name', 'Der Name in dieser Datei ist ungültig.');
  const konten = lies(localStorage, KONTEN) || {};
  if (konten[id] && !ersetzen) {
    throw new KontoFehler('konflikt', `Auf diesem Gerät gibt es schon ein Konto „${konten[id].name}“.`, { kontoName: konten[id].name });
  }
  konten[id] = { name: k.name.trim(), salz: k.salz, runden: k.runden, dk: k.dk, erstellt: k.erstellt || new Date().toISOString(), uebertragen: new Date().toISOString() };
  if (!schreib(localStorage, KONTEN, konten)) throw new KontoFehler('speicher', 'Dieser Browser erlaubt kein Speichern (privates Fenster?). Das Konto kann hier nicht angelegt werden.');
  entferne(localStorage, NUTZER + id);          // beim Ersetzen: alter Fortschritt gehört zum alten Konto
  await starteSitzung(id, konten[id].name, dkRoh, pkRoh, bleiben);
  if (innen.daten && !(await schreibeNutzerdaten(innen.daten))) {
    throw new KontoFehler('speicher', 'Das Konto ist da, aber der Fortschritt ließ sich nicht speichern. Ist der Speicher des Browsers voll?');
  }
  return { id, name: konten[id].name };
}

// Es gibt einen neuen Einladungscode: Konto und Fortschritt behalten, nur den Datenschlüssel erneuern.
export async function erneuereCode({ code, passwort, info, pruefDatei }) {
  if (!aktiv) throw new Error('Bitte zuerst anmelden.');
  const konten = lies(localStorage, KONTEN) || {};
  const konto = konten[aktiv.id];
  if (!konto) throw new Error('Das Konto wurde auf diesem Gerät nicht gefunden.');
  const { kek, pkRoh } = await schluesselAusPasswort(passwort, von64(konto.salz), konto.runden);
  try {
    await entpacke(kek, konto.dk);
  } catch (e) {
    throw new Error('Das Passwort stimmt nicht.');
  }
  const dkRoh = await datenschluesselAusCode(code, info);
  try {
    await oeffneDatei(await aes(dkRoh), pruefDatei);
  } catch (e) {
    throw new Error('Der Einladungscode stimmt nicht.');
  }
  konto.dk = await verpacke(kek, dkRoh);
  schreib(localStorage, KONTEN, konten);
  const bleiben = !!lies(localStorage, SITZUNG);
  await starteSitzung(aktiv.id, aktiv.name, dkRoh, pkRoh, bleiben);
}

export async function aenderePasswort({ alt, neu }) {
  if (!aktiv) throw new Error('Bitte zuerst anmelden.');
  if (String(neu || '').length < 8) throw new Error('Das neue Passwort braucht mindestens 8 Zeichen.');
  const konten = lies(localStorage, KONTEN) || {};
  const konto = konten[aktiv.id];
  if (!konto) throw new Error('Das Konto wurde auf diesem Gerät nicht gefunden.');
  const alte = await schluesselAusPasswort(alt, von64(konto.salz), konto.runden);
  let dkRoh;
  try {
    dkRoh = await entpacke(alte.kek, konto.dk);
  } catch (e) {
    throw new Error('Das bisherige Passwort stimmt nicht.');
  }
  const daten = await ladeNutzerdaten();
  const salz = crypto.getRandomValues(new Uint8Array(16));
  const neue = await schluesselAusPasswort(neu, salz, RUNDEN_PASSWORT);
  konten[aktiv.id] = { ...konto, salz: b64(salz), runden: RUNDEN_PASSWORT, dk: await verpacke(neue.kek, dkRoh) };
  const bleiben = !!lies(localStorage, SITZUNG);
  await starteSitzung(aktiv.id, aktiv.name, dkRoh, neue.pkRoh, bleiben);
  if (daten) await schreibeNutzerdaten(daten);
  schreib(localStorage, KONTEN, konten);
}

// Löscht das angemeldete Konto samt Fortschritt von diesem Gerät.
export function loescheKonto() {
  if (!aktiv) return;
  const konten = lies(localStorage, KONTEN) || {};
  delete konten[aktiv.id];
  schreib(localStorage, KONTEN, konten);
  entferne(localStorage, NUTZER + aktiv.id);
  abmelden();
}

// Persönliche Daten (Fortschritt, Einstellungen): nur mit dem eigenen Passwort lesbar.
export async function ladeNutzerdaten() {
  if (!aktiv) return null;
  const paket = lies(localStorage, NUTZER + aktiv.id);
  if (!paket) return null;
  try {
    return JSON.parse(new TextDecoder().decode(await entpacke(aktiv.pk, paket)));
  } catch (e) {
    return null;
  }
}

export async function schreibeNutzerdaten(daten) {
  if (!aktiv) return false;
  return schreib(localStorage, NUTZER + aktiv.id, await verpacke(aktiv.pk, text(JSON.stringify(daten))));
}
