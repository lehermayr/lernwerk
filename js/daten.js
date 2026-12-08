// Einziger Zugang zu den Kursdaten (docs/DATENVERTRAG.md). Lädt die offene Prüfangabe (zugang.json), die
// verschlüsselte Prüfdatei (pruef.enc), index.bin und kurs-<id>.bin, entschlüsselt sie und prüft das Schema.
// Soll die Lern-App später an einen Server angeschlossen werden, wird nur diese Datei ersetzt.

import { entschluessleDaten } from './tresor.js';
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
}
