// Einziger Zugang zu den Kursdaten (docs/DATENVERTRAG.md). Lädt die offene Prüfangabe (zugang.json), die
// verschlüsselte Prüfdatei (pruef.enc), index.bin und kurs-<id>.bin, entschlüsselt sie und prüft das Schema.
// Soll die Lern-App später an einen Server angeschlossen werden, wird nur diese Datei ersetzt.

import { entschluessleDaten, entschluessleBytes } from './tresor.js';
import { pruefeSchema, richteIndex, richteKurs } from './schema.js';

export const BASIS = 'data/';
const MERKER = 'lernwerk.zugang-v1';

// art: 'netz' (keine Verbindung), 'fehlt' (Datei gibt es nicht), 'schluessel' (Einladungscode passt nicht mehr),
//      'schema' (neuere Fassung der Daten als diese App kennt), 'format' (Datei beschädigt)
export class DatenFehler extends Error {
  constructor(art, text) {
    super(text);
    this.name = 'DatenFehler';
    this.art = art;
  }
}

const TEXTE = {
  netz: 'Die Daten sind gerade nicht erreichbar. Prüf deine Verbindung und versuch es noch einmal.',
  fehlt: 'Diese Datei wurde nicht gefunden. Vielleicht wurde der Kurs entfernt oder neu veröffentlicht.',
  schluessel: 'Die Daten lassen sich mit deinem Einladungscode nicht mehr öffnen. Wahrscheinlich gibt es einen neuen Code.',
  schema: 'Diese Lernwelt wurde mit einer neueren Fassung erstellt, als diese App kennt. Lade die Seite neu, damit du die aktuelle App bekommst.',
  format: 'Diese Datei ist beschädigt und lässt sich nicht lesen.',
};

const fehler = (art) => new DatenFehler(art, TEXTE[art]);
const cache = new Map();
let zugangInfo = null;

async function hole(datei) {
  let r;
  try {
    r = await fetch(BASIS + datei, { cache: 'no-cache' });
  } catch (e) {
    throw fehler('netz');
  }
  if (r.status === 404) throw fehler('fehlt');
  if (!r.ok) throw fehler('netz');
  return r;
}

// Offene Angaben, mit denen der Einladungscode geprüft wird ({ verschluesselt, v, salz, runden }).
// null heißt: Es ist noch nichts veröffentlicht. Ohne Netz gilt die zuletzt gesehene Angabe.
export function zugang() {
  if (!zugangInfo) {
    zugangInfo = (async () => {
      try {
        const z = await (await hole('zugang.json')).json();
        const info = z && z.verschluesselt === true && typeof z.salz === 'string' && Number.isFinite(z.runden) ? z : null;
        if (!info) throw fehler('format');
        try { localStorage.setItem(MERKER, JSON.stringify(info)); } catch (e) { /* ohne Merker geht es auch */ }
        return info;
      } catch (e) {
        if (e instanceof DatenFehler && e.art === 'fehlt') return null;
        let gemerkt = null;
        try { gemerkt = JSON.parse(localStorage.getItem(MERKER) || 'null'); } catch (x) { /* nichts gemerkt */ }
        if (gemerkt) return gemerkt;
        throw e instanceof DatenFehler ? e : fehler('format');
      }
    })();
    zugangInfo.catch(() => { zugangInfo = null; });      // nach einem Fehler beim nächsten Mal neu versuchen
  }
  return zugangInfo;
}

// Rohinhalt der verschlüsselten Prüfdatei (für die Prüfung des Einladungscodes).
export async function ladePruefdatei() {
  return (await hole('pruef.enc')).arrayBuffer();
}

async function ladeVerschluesselt(datei) {
  const puffer = await (await hole(datei)).arrayBuffer();
  let daten;
  try {
    daten = await entschluessleDaten(puffer);
  } catch (e) {
    throw fehler('schluessel');
  }
  const mangel = pruefeSchema(daten);
  if (mangel) throw fehler(mangel);
  return daten;
}

function gemerkt(name, lader) {
  if (!cache.has(name)) {
    const p = lader();
    p.catch(() => cache.delete(name));       // Fehler nicht festhalten, damit „Erneut versuchen" wirkt
    cache.set(name, p);
  }
  return cache.get(name);
}

export const ladeIndex = () => gemerkt('index', async () => richteIndex(await ladeVerschluesselt('index.bin')));

export function ladeKurs(id) {
  if (!/^[a-z0-9]+$/.test(id || '')) return Promise.reject(fehler('fehlt'));
  return gemerkt('kurs-' + id, async () => {
    const index = await ladeIndex();
    const eintrag = index.kurse.find((k) => k.id === id);
    if (!eintrag) throw fehler('fehlt');
    const kurs = richteKurs(await ladeVerschluesselt(eintrag.datei));
    if (kurs.id !== id) throw fehler('format');        // Inhalte verschiedener Prüfungen nie vermischen
    return kurs;
  });
}

export function leereCache() {
  cache.clear();
  zugangInfo = null;
  gibBilderFrei();
}

// ---------- Abbildungen (bild-<kursid>-<zufall>.bin, verschlüsseltes WebP) ----------
// Bilder werden erst bei Bedarf geladen und entschlüsselt und als Blob-Adresse im Speicher gehalten. Es bleiben
// höchstens BILD_MAX entschlüsselte Bilder im Speicher; das älteste wird freigegeben.

export const BILD_CACHE = 'lernwerk-bilder-v1';         // derselbe Name wie im Service Worker
const BILD_DATEI = /^bild-[a-z0-9]+-[a-z0-9]+\.bin$/;
const BILD_MAX = 12;
const bilder = new Map();          // datei -> Promise<blob-Adresse>

export const BILD_TEXTE = {
  offline: 'Diese Abbildung ist noch nicht geladen. Sie erscheint, sobald du wieder online bist.',
  fehlt: 'Diese Abbildung wurde nicht gefunden. Vielleicht gibt es eine neue Fassung der Prüfung.',
  schluessel: 'Diese Abbildung lässt sich mit deinem Einladungscode nicht öffnen.',
  format: 'Diese Abbildung ist beschädigt und lässt sich nicht anzeigen.',
};

export function ladeBild(datei) {
  if (!BILD_DATEI.test(datei || '')) return Promise.reject(new DatenFehler('fehlt', BILD_TEXTE.fehlt));
  if (bilder.has(datei)) {
    const p = bilder.get(datei);
    bilder.delete(datei);          // ans Ende: zuletzt benutzt
    bilder.set(datei, p);
    return p;
  }
  const p = (async () => {
    let r;
    try {
      r = await fetch(BASIS + datei, { cache: 'no-cache' });
    } catch (e) {
      throw new DatenFehler('netz', BILD_TEXTE.offline);
    }
    if (r.status === 404) throw new DatenFehler('fehlt', BILD_TEXTE.fehlt);
    if (!r.ok) throw new DatenFehler('netz', BILD_TEXTE.offline);
    const puffer = await r.arrayBuffer();
    let bytes;
    try {
      bytes = await entschluessleBytes(puffer);
    } catch (e) {
      throw new DatenFehler('schluessel', BILD_TEXTE.schluessel);
    }
    if (!istWebp(bytes)) throw new DatenFehler('format', BILD_TEXTE.format);
    return URL.createObjectURL(new Blob([bytes], { type: 'image/webp' }));
  })();
  p.catch(() => { if (bilder.get(datei) === p) bilder.delete(datei); });
  bilder.set(datei, p);
  while (bilder.size > BILD_MAX) {
    const [alt, altP] = bilder.entries().next().value;
    bilder.delete(alt);
    altP.then((url) => URL.revokeObjectURL(url), () => {});
  }
  return p;
}

export function istWebp(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  const s = (von, bis) => String.fromCharCode(...b.subarray(von, bis));
  return b.length > 12 && s(0, 4) === 'RIFF' && s(8, 12) === 'WEBP';
}

export function gibBilderFrei() {
  for (const p of bilder.values()) p.then((url) => URL.revokeObjectURL(url), () => {});
  bilder.clear();
}

const bildAdresse = (datei) => new URL(BASIS + datei, location.href).href;
const kannSpeichern = () => typeof caches !== 'undefined' && !!caches && typeof caches.open === 'function';

// Wie viele Abbildungen eines Kurses liegen schon im Zwischenspeicher für unterwegs?
export async function bilderStand(kurs) {
  const dateien = [...new Set((kurs.abbildungen || []).map((b) => b.datei))];
  if (!kannSpeichern()) return { gesamt: dateien.length, da: 0, bytes: 0, moeglich: false };
  const speicher = await caches.open(BILD_CACHE);
  let da = 0;
  let bytes = 0;
  for (const d of dateien) {
    const r = await speicher.match(bildAdresse(d));
    if (r) { da++; bytes += Number(r.headers.get('content-length')) || (await r.clone().arrayBuffer()).byteLength; }
  }
  return { gesamt: dateien.length, da, bytes, moeglich: true };
}

// Lädt alle Bilddateien eines Kurses in den Zwischenspeicher (verschlüsselt, wie sie im Netz liegen).
// beiFortschritt({ fertig, gesamt, bytes }). Räumt Bilder dieses Kurses weg, die es in der aktuellen Fassung nicht mehr gibt.
export async function ladeBilderFuerUnterwegs(kurs, beiFortschritt = () => {}) {
  const dateien = [...new Set((kurs.abbildungen || []).map((b) => b.datei))];
  if (!kannSpeichern()) throw new Error('Dieser Browser kann hier nichts für unterwegs speichern. Die Abbildungen erscheinen, solange du online bist.');
  const speicher = await caches.open(BILD_CACHE);
  try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) { /* freiwillig */ }
  for (const anfrage of await speicher.keys()) {          // alte Bilder dieses Kurses weg
    const name = anfrage.url.split('/').pop();
    if (name.startsWith(`bild-${kurs.id}-`) && !dateien.includes(name)) await speicher.delete(anfrage);
  }
  const offen = [];
  for (const d of dateien) if (!(await speicher.match(bildAdresse(d)))) offen.push(d);
  if (navigator.storage && navigator.storage.estimate) {
    try {
      const { quota, usage } = await navigator.storage.estimate();
      if (Number.isFinite(quota) && quota - usage < offen.length * 300 * 1024) {
        throw new Error('Auf diesem Gerät ist nicht genug Platz für die Abbildungen. Gib etwas Speicher frei und versuch es noch einmal.');
      }
    } catch (e) {
      if (e && /Platz/.test(e.message)) throw e;
    }
  }
  let fertig = dateien.length - offen.length;
  let bytes = 0;
  beiFortschritt({ fertig, gesamt: dateien.length, bytes });
  for (const d of offen) {
    let r;
    try {
      r = await fetch(BASIS + d, { cache: 'no-cache' });
    } catch (e) {
      throw new Error(`Die Verbindung ist abgerissen. ${fertig} von ${dateien.length} Abbildungen sind gespeichert. Versuch es noch einmal, wenn du online bist.`);
    }
    if (!r.ok) throw new Error(`Eine Abbildung ließ sich nicht laden (Fehler ${r.status}). ${fertig} von ${dateien.length} sind gespeichert.`);
    const daten = await r.arrayBuffer();
    try {
      await speicher.put(bildAdresse(d), new Response(daten, { headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(daten.byteLength) } }));
    } catch (e) {
      throw new Error(`Der Speicher des Browsers ist voll. ${fertig} von ${dateien.length} Abbildungen sind gespeichert. Gib etwas Speicher frei und versuch es noch einmal.`);
    }
    fertig++;
    bytes += daten.byteLength;
    beiFortschritt({ fertig, gesamt: dateien.length, bytes });
  }
  return { fertig, gesamt: dateien.length, bytes };
}
