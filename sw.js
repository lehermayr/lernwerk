// Offline-Stand: Netz zuerst, sonst der zuletzt geladene Stand aus dem Zwischenspeicher.
// Gilt für die App-Hülle und für verschlüsselte Kursdateien, die schon einmal geladen wurden.
// Die Kursdateien liegen auch im Zwischenspeicher nur verschlüsselt. Neue Fassungen kommen, sobald das Netz da ist.
// Abbildungen (data/bild-*.bin, verschlüsselt) liegen in einem eigenen Speicher, der App-Aktualisierungen übersteht.
// Die Prüfungsübersicht füllt ihn mit „Abbildungen für unterwegs laden“; jedes online angesehene Bild kommt auch hinein.
// Hintergrundbilder (bilder/natur/*.webp) kommen beim ersten Anzeigen in einen eigenen Speicher und danach von dort
// (Speicher zuerst; die Dateien ändern sich nie, ein neuer Satz bekommt einen neuen Speichernamen). Vorab geladen wird nichts.

const VERSION = 'lernwerk-v4';
const BILDER = 'lernwerk-bilder-v1';
const NATUR = 'lernwerk-natur-v1';
const HUELLE = [
  './', 'index.html', 'app.css', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png',
  'js/main.js', 'js/dom.js', 'js/bausteine.js', 'js/format.js', 'js/logik.js', 'js/schema.js', 'js/daten.js', 'js/speicher.js', 'js/tresor.js', 'js/frage.js',
  'js/ansicht-anmeldung.js', 'js/ansicht-start.js', 'js/ansicht-pruefungen.js', 'js/ansicht-lektion.js', 'js/ansicht-karten.js', 'js/ansicht-quiz.js',
  'js/ansicht-fortschritt.js', 'js/ansicht-profil.js', 'js/bildansicht.js',
  'js/karte.js', 'js/ansicht-abfragen.js', 'js/ansicht-gesamtpruefung.js', 'js/hintergrund.js', 'js/bildfolge.js',
];
const FRIST_MS = 6000;
const IST_BILD = /\/data\/bild-[a-z0-9]+-[a-z0-9]+\.bin$/;
const IST_NATUR = /\/bilder\/natur\/[a-z0-9-]+\.(webp|jpg)$/;

self.addEventListener('install', (ev) => {
  ev.waitUntil(caches.open(VERSION).then((c) => c.addAll(HUELLE)).catch(() => {}).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (ev) => {
  ev.waitUntil(
    caches.keys()
      .then((namen) => Promise.all(namen.filter((n) => n.startsWith('lernwerk-') && n !== VERSION && n !== BILDER && n !== NATUR).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (ev) => {
  const anfrage = ev.request;
  if (anfrage.method !== 'GET') return;
  const url = new URL(anfrage.url);
  if (url.origin !== self.location.origin) return;
  if (IST_NATUR.test(url.pathname)) { ev.respondWith(speicherZuerst(anfrage, NATUR)); return; }
  ev.respondWith(netzZuerst(anfrage, IST_BILD.test(url.pathname) ? BILDER : VERSION));
});

async function netzZuerst(anfrage, name) {
  const cache = await caches.open(name);
  const ausCache = () => cache.match(anfrage, { ignoreSearch: anfrage.mode === 'navigate' });
  const ausNetz = fetch(anfrage).then((antwort) => {
    if (antwort && antwort.ok) cache.put(anfrage, antwort.clone()).catch(() => {});
    return antwort;
  });
  // Ist das Netz langsam, kommt nach der Frist der gespeicherte Stand. Das Netz füllt den Speicher trotzdem nach.
  const frist = new Promise((fertig) => setTimeout(fertig, FRIST_MS, null));
  try {
    const erste = await Promise.race([ausNetz, frist]);
    // Meldet der Server eine Störung (5xx), hilft der gespeicherte Stand aus. Ein 404 geht durch: Die Datei gibt es nicht mehr.
    if (erste && erste.status >= 500) return (await ausCache()) || erste;
    if (erste) return erste;
    const alt = await ausCache();
    return alt || (await ausNetz);
  } catch (e) {
    const alt = await ausCache();
    if (alt) return alt;
    throw e;
  }
}

// Hintergrundbilder: aus dem Speicher, sonst aus dem Netz (und dann für später ablegen). Ohne beides: Fehler wie sonst.
async function speicherZuerst(anfrage, name) {
  const cache = await caches.open(name);
  const alt = await cache.match(anfrage, { ignoreSearch: true });
  if (alt) return alt;
  const antwort = await fetch(anfrage);
  if (antwort && antwort.ok) cache.put(anfrage, antwort.clone()).catch(() => {});
  return antwort;
}
