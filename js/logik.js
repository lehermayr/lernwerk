// Lernlogik: Fortschritt, Auswertung, nächste Aktion. Reine Funktionen ohne Browser, damit sie mit node --test prüfbar sind.
//
// Aufbau des gespeicherten Stands (je Gerätekonto, verschlüsselt):
// { v: 1, einstellungen: { stufe, hintergrund? }, zuletzt: { kurs, zeit } | null,
//   kurse: { <kursId>: { version, zuletzt, lernzeit,
//     themen: { <themaId>: { gelesen: [abschnittId], schritt, abgeschlossen } },
//     karten: { <themaId>/<kartenId>: { b: 'gewusst'|'unsicher'|'nicht', n, serie, zeit, markiert } },
//     fragen: { <themaId>/<frageId>: { richtig, falsch, zuletzt: 'richtig'|'falsch', offen, serie, zeit } } } } }
// Unbekannte Kennungen bleiben im Stand stehen und werden beim Rechnen ignoriert (Datenvertrag).
//
// „Sicher“ (seit 09.12.2026): Eine Frage ist sicher, wenn sie SICHER_AB-mal hintereinander richtig beantwortet wurde,
// eine Karte, wenn sie SICHER_AB-mal hintereinander als „Gewusst“ bewertet wurde. Die Serie steht im Feld `serie`.
// Ältere Einträge ohne `serie` werden vorsichtig gedeutet (frageSerie, kartenSerie); dabei geht nichts verloren.
// Ein Thema ist erst fertig, wenn alle seine Fragen und Karten sicher sind. Lesen allein zählt nicht als gelernt.

export const STUFEN = ['einfach', 'beispiel', 'genauer'];
export const BEWERTUNGEN = ['gewusst', 'unsicher', 'nicht'];

export const schluessel = (themaId, id) => `${themaId}/${id}`;

// ---------- Antworten prüfen ----------

// Getippte Antworten müssen nicht wortgetreu sein. Erlaubt ist ein Bearbeitungsabstand (Levenshtein) von höchstens
// TOLERANZ mal Länge der Lösung, aufgerundet. Keine Toleranz gibt es bei Lösungen unter MIN_LAENGE Zeichen und bei
// Lösungen mit Ziffern (Zahlen, Angaben mit Einheit): Dort muss der Wert stimmen.
export const TOLERANZ = 0.15;
export const MIN_LAENGE = 4;

const RAND_VORNE = /^[\s.,;:!?"'„“”‚‘’«»()\[\]\-–—]+/;
const RAND_HINTEN = /[\s.,;:!?"'„“”‚‘’«»()\[\]\-–—]+$/;

// Wort-Antwort: Groß/Klein egal, ä/ae, ö/oe, ü/ue, ß/ss gleich, Leerraum zusammengefasst, Satzzeichen und Bindestriche am Rand weg.
export function normalisiere(text) {
  return String(text ?? '').normalize('NFKC').toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/\s+/g, ' ').replace(RAND_VORNE, '').replace(RAND_HINTEN, '');
}

// Zahl-Antwort: Dezimalkomma und Dezimalpunkt gleich, Leerraum (auch vor der Einheit) egal, Satzzeichen am Ende weg.
// Ein Vorzeichen am Anfang bleibt stehen.
function normalisiereZahl(text) {
  return String(text ?? '').normalize('NFKC').toLowerCase()
    .replace(/["'„“”‚‘’«»]/g, '').replace(/\s+/g, '').replace(/(\d),(?=\d)/g, '$1.').replace(/[.,;:!?]+$/, '');
}

const ohneLeer = (text) => text.replace(/ /g, '');

export function abstand(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let vor = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const zeile = [i];
    for (let j = 1; j <= b.length; j++) {
      zeile[j] = Math.min(vor[j] + 1, zeile[j - 1] + 1, vor[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    vor = zeile;
  }
  return vor[b.length];
}

// Vergleicht eine getippte Antwort mit allen Lösungen.
// Rückgabe: { richtig, genau, loesung }. genau = ohne Toleranz getroffen. loesung = die getroffene Lösung in genauer
// Schreibweise (bei falsch: die erste Lösung), damit die Oberfläche sie zeigen kann.
export function vergleicheLuecke(frage, eingabe) {
  const loesungen = frage.loesungen || [];
  const wort = normalisiere(eingabe);
  const zahl = normalisiereZahl(eingabe);
  let naechste = null;
  for (const l of loesungen) {
    if (/\d/.test(l)) {
      if (zahl !== '' && normalisiereZahl(l) === zahl) return { richtig: true, genau: true, loesung: l };
      continue;
    }
    const soll = normalisiere(l);
    if (wort === '' || soll === '') continue;
    if (ohneLeer(soll) === ohneLeer(wort)) return { richtig: true, genau: true, loesung: l };
    if (soll.length < MIN_LAENGE) continue;
    const d = abstand(wort, soll);
    if (d <= Math.ceil(TOLERANZ * soll.length) && (!naechste || d < naechste.d)) naechste = { d, l };
  }
  if (naechste) return { richtig: true, genau: false, loesung: naechste.l };
  return { richtig: false, genau: false, loesung: loesungen[0] ?? '' };
}

export const pruefeLuecke = (frage, eingabe) => vergleicheLuecke(frage, eingabe).richtig;

// antwort: auswahl -> Liste der gewählten Positionen (wie in frage.optionen), wahr_falsch -> true/false, luecke -> Text.
// Rückgabe: { richtig, teilweise }, bei luecke zusätzlich { genau, loesung }.
// Teilweise zählt nicht als richtig, wird aber freundlicher rückgemeldet.
export function bewerte(frage, antwort) {
  if (frage.art === 'auswahl') {
    const soll = new Set(frage.richtig);
    const ist = new Set(Array.isArray(antwort) ? antwort : []);
    const treffer = [...ist].filter((i) => soll.has(i)).length;
    const richtig = ist.size === soll.size && treffer === soll.size;
    return { richtig, teilweise: !richtig && treffer > 0 };
  }
  if (frage.art === 'wahr_falsch') return { richtig: typeof antwort === 'boolean' && antwort === frage.richtig, teilweise: false };
  if (frage.art === 'luecke') return { teilweise: false, ...vergleicheLuecke(frage, antwort) };
  return { richtig: false, teilweise: false };
}

export function mische(eintraege, zufall = Math.random) {
  const a = [...eintraege];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(zufall() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Optionen einer Auswahlfrage in zufälliger Reihenfolge; "index" ist die Position laut Datenvertrag.
export function mischeOptionen(frage, zufall = Math.random) {
  return mische((frage.optionen || []).map((text, index) => ({ text, index })), zufall);
}

// ---------- Stand ----------

export function leererStand() {
  return { v: 1, einstellungen: { stufe: 'einfach' }, zuletzt: null, kurse: {} };
}

const istObjekt = (w) => !!w && typeof w === 'object' && !Array.isArray(w);

// Macht aus gespeicherten (vielleicht alten oder beschädigten) Daten einen benutzbaren Stand, ohne Bekanntes zu verwerfen.
export function richteStand(roh) {
  const s = leererStand();
  if (!istObjekt(roh)) return s;
  if (istObjekt(roh.einstellungen) && STUFEN.includes(roh.einstellungen.stufe)) s.einstellungen.stufe = roh.einstellungen.stufe;
  // Hintergrundbilder: fehlt der Wert, sind sie an
  if (istObjekt(roh.einstellungen) && typeof roh.einstellungen.hintergrund === 'boolean') s.einstellungen.hintergrund = roh.einstellungen.hintergrund;
  if (istObjekt(roh.zuletzt) && typeof roh.zuletzt.kurs === 'string') s.zuletzt = { kurs: roh.zuletzt.kurs, zeit: roh.zuletzt.zeit || null };
  if (istObjekt(roh.kurse)) {
    for (const [id, k] of Object.entries(roh.kurse)) {
      if (!istObjekt(k)) continue;
      s.kurse[id] = {
        version: Number.isFinite(k.version) ? k.version : null,
        zuletzt: typeof k.zuletzt === 'string' ? k.zuletzt : null,
        lernzeit: Number.isFinite(k.lernzeit) ? k.lernzeit : 0,
        themen: istObjekt(k.themen) ? k.themen : {},
        karten: istObjekt(k.karten) ? k.karten : {},
        fragen: istObjekt(k.fragen) ? k.fragen : {},
      };
    }
  }
  return s;
}

export function kursStand(stand, kursId) {
  if (!stand.kurse[kursId]) stand.kurse[kursId] = { version: null, zuletzt: null, lernzeit: 0, themen: {}, karten: {}, fragen: {} };
  return stand.kurse[kursId];
}

const LEER = Object.freeze({ version: null, zuletzt: null, lernzeit: 0, themen: {}, karten: {}, fragen: {} });

function themaStand(ks, themaId) {
  if (!istObjekt(ks.themen[themaId])) ks.themen[themaId] = { gelesen: [], schritt: 0, abgeschlossen: null };
  const t = ks.themen[themaId];
  if (!Array.isArray(t.gelesen)) t.gelesen = [];
  return t;
}

export function merkeSchritt(ks, themaId, schritt) {
  themaStand(ks, themaId).schritt = Math.max(0, Number(schritt) || 0);
}

export function merkeGelesen(ks, themaId, abschnittId) {
  const t = themaStand(ks, themaId);
  if (!t.gelesen.includes(abschnittId)) t.gelesen.push(abschnittId);
}

export function schliesseThemaAb(ks, themaId, jetzt = new Date()) {
  const t = themaStand(ks, themaId);
  if (!t.abgeschlossen) t.abgeschlossen = jetzt.toISOString();
  t.schritt = 0;
}

// ---------- Sicher ----------

export const SICHER_AB = 2;

// Wie oft zuletzt hintereinander richtig. Ohne gespeicherte Serie (Stand vor dem 09.12.2026): Nie falsch beantwortet
// heißt, alle bisherigen Antworten waren richtig; sonst ist nur die letzte sicher bekannt.
export function frageSerie(f) {
  if (!istObjekt(f)) return 0;
  if (Number.isFinite(f.serie)) return Math.max(0, f.serie);
  if (f.zuletzt !== 'richtig') return 0;
  return (f.falsch || 0) === 0 ? Math.max(1, f.richtig || 0) : 1;
}

// Wie oft zuletzt hintereinander „Gewusst“. Ohne gespeicherte Serie zählt ein „Gewusst“ als einmal.
export function kartenSerie(c) {
  if (!istObjekt(c)) return 0;
  if (Number.isFinite(c.serie)) return Math.max(0, c.serie);
  return c.b === 'gewusst' ? 1 : 0;
}

// 'neu' (nie beantwortet), 'falsch' (zuletzt falsch), 'unsicher' (zuletzt richtig, aber noch nicht oft genug), 'sicher'.
export function frageZustand(f) {
  if (!istObjekt(f) || (!f.zuletzt && !f.richtig && !f.falsch)) return 'neu';
  if (f.offen === true || f.zuletzt === 'falsch') return 'falsch';
  return frageSerie(f) >= SICHER_AB ? 'sicher' : 'unsicher';
}

// 'neu' (nie bewertet; nur gemerkt zählt als neu), 'falsch' (zuletzt nicht gewusst), 'unsicher', 'sicher'.
export function kartenZustand(c) {
  if (!istObjekt(c) || !BEWERTUNGEN.includes(c.b)) return 'neu';
  if (c.b === 'nicht') return 'falsch';
  return kartenSerie(c) >= SICHER_AB ? 'sicher' : 'unsicher';
}

export function bewerteKarte(ks, key, bewertung, jetzt = new Date()) {
  if (!BEWERTUNGEN.includes(bewertung)) return;
  const alt = istObjekt(ks.karten[key]) ? ks.karten[key] : {};
  ks.karten[key] = { ...alt, b: bewertung, n: (alt.n || 0) + 1, serie: bewertung === 'gewusst' ? kartenSerie(alt) + 1 : 0, zeit: jetzt.toISOString() };
}

export function markiereKarte(ks, key, an) {
  const alt = istObjekt(ks.karten[key]) ? ks.karten[key] : {};
  ks.karten[key] = { ...alt, markiert: !!an };
}

// Eine falsche Antwort setzt die Frage auf die Liste „Falsch beantwortet". Sie verschwindet erst mit einer richtigen Antwort.
export function verbucheAntwort(ks, key, richtig, jetzt = new Date()) {
  const alt = istObjekt(ks.fragen[key]) ? ks.fragen[key] : {};
  ks.fragen[key] = {
    richtig: (alt.richtig || 0) + (richtig ? 1 : 0),
    falsch: (alt.falsch || 0) + (richtig ? 0 : 1),
    zuletzt: richtig ? 'richtig' : 'falsch',
    offen: !richtig,
    serie: richtig ? frageSerie(alt) + 1 : 0,
    zeit: jetzt.toISOString(),
  };
}

// Lernzeit grob: Zeit seit der letzten Lernhandlung, höchstens "kappe" Sekunden je Schritt (Leerlauf zählt nicht).
export function zeitZuwachs(letzteMs, jetztMs, kappe = 120) {
  if (!letzteMs || jetztMs <= letzteMs) return 0;
  return Math.min(kappe, Math.round((jetztMs - letzteMs) / 1000));
}

// ---------- Listen aus Kurs und Stand ----------

export function alleKarten(kurs, themaId = null) {
  const aus = [];
  for (const t of kurs.themen) {
    if (themaId && t.id !== themaId) continue;
    for (const karte of t.karten) aus.push({ key: schluessel(t.id, karte.id), thema: t, karte });
  }
  return aus;
}

export function alleFragen(kurs, themaId = null) {
  const aus = [];
  for (const t of kurs.themen) {
    if (themaId && t.id !== themaId) continue;
    for (const frage of t.fragen) aus.push({ key: schluessel(t.id, frage.id), thema: t, frage });
  }
  return aus;
}

export function falschListe(kurs, ks = LEER) {
  return alleFragen(kurs).filter((e) => ks.fragen[e.key] && ks.fragen[e.key].offen === true);
}

export function markierteKarten(kurs, ks = LEER) {
  return alleKarten(kurs).filter((e) => ks.karten[e.key] && ks.karten[e.key].markiert === true);
}

// Reihenfolge einer Kartenrunde: zuerst nicht gewusste, dann unsichere (auch einmal gewusste), dann neue, zuletzt sichere.
export function ordneKarten(eintraege, ks = LEER, zufall = Math.random) {
  const RANG = { falsch: 0, unsicher: 1, neu: 2, sicher: 3 };
  const rang = (e) => RANG[kartenZustand(ks.karten[e.key])];
  return mische(eintraege, zufall).sort((a, b) => rang(a) - rang(b));
}

// Fragen für eine Quizrunde: zuerst nie beantwortete, dann zuletzt falsche, dann noch nicht sichere, zuletzt sichere;
// innerhalb gemischt.
export function waehleFragen(eintraege, ks = LEER, max = 10, zufall = Math.random) {
  const RANG = { neu: 0, falsch: 1, unsicher: 2, sicher: 3 };
  const rang = (e) => RANG[frageZustand(ks.fragen[e.key])];
  const gewaehlt = mische(eintraege, zufall).sort((a, b) => rang(a) - rang(b)).slice(0, max);
  return mische(gewaehlt, zufall);
}

// ---------- Alles abfragen ----------

export const RUNDE = 20;

// Alle Aufgaben (Fragen und Karten) eines Themas oder des ganzen Kurses, die noch nicht sicher sind.
// Eintrag: { typ: 'frage'|'karte', key, thema, themaNr, frage|karte, zustand, wichtig }.
// nurWichtig: nur Aufgaben mit der Kennzeichnung „besonders wichtig“.
export function offeneAufgaben(kurs, ks = LEER, themaId = null, nurWichtig = false) {
  const aus = [];
  kurs.themen.forEach((t, themaNr) => {
    if (themaId && t.id !== themaId) return;
    for (const frage of t.fragen) {
      if (nurWichtig && frage.wichtig !== true) continue;
      const key = schluessel(t.id, frage.id);
      const zustand = frageZustand(ks.fragen[key]);
      if (zustand !== 'sicher') aus.push({ typ: 'frage', key, thema: t, themaNr, frage, zustand, wichtig: frage.wichtig === true });
    }
    for (const karte of t.karten) {
      if (nurWichtig && karte.wichtig !== true) continue;
      const key = schluessel(t.id, karte.id);
      const zustand = kartenZustand(ks.karten[key]);
      if (zustand !== 'sicher') aus.push({ typ: 'karte', key, thema: t, themaNr, karte, zustand, wichtig: karte.wichtig === true });
    }
  });
  return aus;
}

// Eine Runde „Alles abfragen“: zuerst nie gesehene, dann falsche, dann einmal richtige. Innerhalb jeder dieser Stufen
// kommen besonders wichtige Aufgaben zuerst; nie gesehene danach Thema für Thema in der Reihenfolge des Kurses.
// Sonst gemischt, die Runde selbst ebenfalls gemischt. nurWichtig: „Das Wichtigste abfragen“.
export function abfrageRunde(kurs, ks = LEER, themaId = null, groesse = RUNDE, zufall = Math.random, nurWichtig = false) {
  const RANG = { neu: 0, falsch: 1, unsicher: 2 };
  const gewaehlt = mische(offeneAufgaben(kurs, ks, themaId, nurWichtig), zufall)
    .sort((a, b) => RANG[a.zustand] - RANG[b.zustand] || (b.wichtig === true) - (a.wichtig === true) || (a.zustand === 'neu' ? a.themaNr - b.themaNr : 0))
    .slice(0, Math.max(1, groesse));
  return mische(gewaehlt, zufall);
}

// Der Teil eines Kurses mit allen besonders wichtigen Fragen und Karten (gleiche Themen, Abschnitte und Abbildungen).
// Damit rechnen Stand und Runden von „Das Wichtigste abfragen“ wie sonst auch.
export function wichtigerTeil(kurs) {
  return { ...kurs, themen: kurs.themen.map((t) => ({ ...t, karten: t.karten.filter((c) => c.wichtig === true), fragen: t.fragen.filter((f) => f.wichtig === true) })) };
}

// Wie viele Fragen und Karten des Kurses sind besonders wichtig? 0 = der Kurs zeigt davon nichts.
export function wichtigeAnzahl(kurs) {
  return kurs.themen.reduce((n, t) => n + t.fragen.filter((f) => f.wichtig === true).length + t.karten.filter((c) => c.wichtig === true).length, 0);
}

// Gesamtprüfung: alle Fragen des Kurses gemischt oder eine Zufallsauswahl mit anzahl Fragen.
export function pruefungsFragen(kurs, anzahl = null, zufall = Math.random) {
  const alle = mische(alleFragen(kurs), zufall);
  return anzahl && anzahl > 0 ? alle.slice(0, anzahl) : alle;
}

// Die richtige Antwort als lesbarer Text (für die Auswertung der Gesamtprüfung).
export function loesungText(frage) {
  if (frage.art === 'auswahl') return frage.richtig.map((i) => frage.optionen[i]).join(' · ');
  if (frage.art === 'wahr_falsch') return frage.richtig ? 'Stimmt' : 'Stimmt nicht';
  if (frage.art === 'luecke') return (frage.loesungen || []).join(' · ');
  return '';
}

// ---------- Zahlen und Status ----------

export function themaZahlen(thema, ks = LEER) {
  const ts = istObjekt(ks.themen[thema.id]) ? ks.themen[thema.id] : {};
  const gelesenIds = new Set(Array.isArray(ts.gelesen) ? ts.gelesen : []);
  const abgeschlossen = !!ts.abgeschlossen;
  const z = {
    abschnitte: thema.abschnitte.length,
    gelesen: abgeschlossen ? thema.abschnitte.length : thema.abschnitte.filter((a) => gelesenIds.has(a.id)).length,
    abgeschlossen, begonnen: abgeschlossen || gelesenIds.size > 0 || (ts.schritt || 0) > 0,
    karten: thema.karten.length, gewusst: 0, unsicher: 0, nicht: 0,
    fragen: thema.fragen.length, richtig: 0, beantwortet: 0, falschOffen: 0,
    // Beherrschung (seit 09.12.2026): je Zustand neu / falsch / unsicher / sicher
    fragenSicher: 0, fragenUnsicher: 0, fragenFalsch: 0, fragenNeu: 0,
    kartenSicher: 0, kartenUnsicher: 0, kartenFalsch: 0, kartenNeu: 0,
    // Besonders wichtig (seit 10.12.2026): Zahl der markierten Fragen und Karten und wie viele davon sicher sind
    wichtig: 0, wichtigSicher: 0,
  };
  const FELD_F = { sicher: 'fragenSicher', unsicher: 'fragenUnsicher', falsch: 'fragenFalsch', neu: 'fragenNeu' };
  const FELD_K = { sicher: 'kartenSicher', unsicher: 'kartenUnsicher', falsch: 'kartenFalsch', neu: 'kartenNeu' };
  for (const c of thema.karten) {
    const s = ks.karten[schluessel(thema.id, c.id)];
    const b = s && s.b;
    if (b === 'gewusst') z.gewusst++;
    else if (b === 'unsicher') z.unsicher++;
    else if (b === 'nicht') z.nicht++;
    z[FELD_K[kartenZustand(s)]]++;
    if (c.wichtig === true) { z.wichtig++; if (kartenZustand(s) === 'sicher') z.wichtigSicher++; }
  }
  for (const f of thema.fragen) {
    const s = ks.fragen[schluessel(thema.id, f.id)];
    z[FELD_F[frageZustand(s)]]++;
    if (f.wichtig === true) { z.wichtig++; if (frageZustand(s) === 'sicher') z.wichtigSicher++; }
    if (!s) continue;
    z.beantwortet++;
    if (s.zuletzt === 'richtig') z.richtig++;
    if (s.offen === true) z.falschOffen++;
  }
  z.aufgaben = z.fragen + z.karten;
  z.sicher = z.fragenSicher + z.kartenSicher;
  z.nieGesehen = z.fragenNeu + z.kartenNeu;
  z.offen = z.aufgaben - z.sicher;
  return z;
}

// Fertig ist ein Thema erst, wenn alle Fragen und Karten sicher sind. Nur ein Thema ganz ohne Fragen und Karten
// gilt mit dem Durchlesen als fertig (sonst gäbe es dort nichts zu prüfen).
export function themaFertig(z) {
  return z.aufgaben > 0 ? z.sicher === z.aufgaben : z.abgeschlossen;
}

const anteil = (teil, ganz) => (ganz > 0 ? Math.min(1, teil / ganz) : null);

// Fortschritt eines Themas: Anteil der sicheren Fragen und Karten an allen. Lesen allein bringt keinen Fortschritt;
// 100 % gibt es nur, wenn alles sicher ist.
export function themaFortschritt(z) {
  const a = anteil(z.sicher, z.aufgaben);
  if (a !== null) return z.sicher < z.aufgaben ? Math.min(a, 0.99) : 1;
  return z.abgeschlossen ? 1 : 0;
}

export const STATUS_TEXT = { neu: 'Neu', aufbau: 'Im Aufbau', unsicher: 'Unsicher', gut: 'Alles sicher' };

export function themaStatus(z) {
  if (themaFertig(z)) return 'gut';
  const aktiv = z.begonnen || z.gewusst + z.unsicher + z.nicht > 0 || z.beantwortet > 0;
  if (!aktiv) return 'neu';
  if (z.falschOffen > 0 || z.nicht > 0) return 'unsicher';
  return 'aufbau';
}

const SUMMEN = ['karten', 'gewusst', 'fragen', 'richtig', 'falschOffen', 'fragenSicher', 'fragenUnsicher', 'fragenFalsch', 'fragenNeu',
  'kartenSicher', 'kartenUnsicher', 'kartenFalsch', 'kartenNeu', 'aufgaben', 'sicher', 'nieGesehen', 'offen', 'wichtig', 'wichtigSicher'];

// Summen über die Themen eines Kurses. themenGelesen = durchgelesen, themenFertig = alles sicher.
export function kursZahlen(kurs, ks = LEER) {
  const s = { themen: kurs.themen.length, themenFertig: 0, themenGelesen: 0, themenBegonnen: 0 };
  for (const k of SUMMEN) s[k] = 0;
  for (const t of kurs.themen) {
    const z = themaZahlen(t, ks);
    if (z.abgeschlossen) s.themenGelesen++;
    if (themaFertig(z)) s.themenFertig++;
    if (themaStatus(z) !== 'neu') s.themenBegonnen++;
    for (const k of SUMMEN) s[k] += z[k];
  }
  return s;
}

// Zahlen für ein Thema (themaId) oder den ganzen Kurs (null), z. B. für den Stand nach einer Abfragerunde.
export function auswahlZahlen(kurs, ks = LEER, themaId = null) {
  if (!themaId) return kursZahlen(kurs, ks);
  const t = kurs.themen.find((x) => x.id === themaId);
  return t ? themaZahlen(t, ks) : kursZahlen({ themen: [] }, ks);
}

// Ohne geladenen Kurs (z. B. Kurskarten): Zählung nur aus dem Index und dem Stand. Kann von der genauen Zählung
// leicht abweichen, wenn im Stand Kennungen stehen, die es im Kurs nicht mehr gibt.
export function kursZahlenAusIndex(eintrag, ks = LEER) {
  const werte = (o) => Object.values(o || {}).filter(istObjekt);
  const fragenSicher = Math.min(eintrag.fragen, werte(ks.fragen).filter((f) => frageZustand(f) === 'sicher').length);
  const kartenSicher = Math.min(eintrag.karten, werte(ks.karten).filter((c) => kartenZustand(c) === 'sicher').length);
  const gesehen = Math.min(eintrag.fragen, werte(ks.fragen).filter((f) => frageZustand(f) !== 'neu').length)
    + Math.min(eintrag.karten, werte(ks.karten).filter((c) => kartenZustand(c) !== 'neu').length);
  return {
    themen: eintrag.themen, themenGelesen: Math.min(eintrag.themen, werte(ks.themen).filter((t) => t.abgeschlossen).length),
    themenFertig: null, themenBegonnen: Math.min(eintrag.themen, werte(ks.themen).length),
    karten: eintrag.karten, gewusst: Math.min(eintrag.karten, werte(ks.karten).filter((c) => c.b === 'gewusst').length),
    fragen: eintrag.fragen, richtig: Math.min(eintrag.fragen, werte(ks.fragen).filter((f) => f.zuletzt === 'richtig').length),
    falschOffen: werte(ks.fragen).filter((f) => f.offen === true).length,
    fragenSicher, kartenSicher, aufgaben: eintrag.fragen + eintrag.karten, sicher: fragenSicher + kartenSicher,
    nieGesehen: Math.max(0, eintrag.fragen + eintrag.karten - gesehen),
  };
}

// Fortschritt einer Prüfung: Anteil der sicheren Fragen und Karten an allen. 100 % nur, wenn alles sicher ist.
// Ein Kurs ganz ohne Fragen und Karten: Anteil der gelesenen Themen.
export function kursFortschritt(z) {
  const a = anteil(z.sicher, z.aufgaben);
  if (a !== null) return z.sicher < z.aufgaben ? Math.min(a, 0.99) : 1;
  return anteil(z.themenGelesen, z.themen) || 0;
}

// ---------- Nächste Aktion ----------

// Die eine empfohlene nächste Lernaktion samt Grund. null, wenn der Kurs keine Themen hat.
// Weg: Thema lesen, dann alles zu diesem Thema abfragen, bis es sicher sitzt, dann das nächste Thema.
// Sitzt alles, folgt die Gesamtprüfung.
export function naechsteAktion(kurs, ks = LEER) {
  if (!kurs.themen.length) return null;
  const zahlen = kurs.themen.map((t) => ({ t, z: themaZahlen(t, ks) }));

  const begonnen = zahlen.find(({ t, z }) => z.begonnen && !z.abgeschlossen && t.abschnitte.length > 0 && !themaFertig(z));
  if (begonnen) return { art: 'lektion', themaId: begonnen.t.id, titel: begonnen.t.titel, knopf: 'Jetzt weitermachen', grund: 'Du hast dieses Thema begonnen. Wir machen dort weiter, wo du warst.' };

  const offen = zahlen.find(({ z }) => !themaFertig(z));
  if (offen) {
    const { t, z } = offen;
    // Noch nicht gelesen und noch nichts davon sicher: zuerst lesen. Wer schon Teile sicher kann, fragt direkt ab.
    if (!z.abgeschlossen && t.abschnitte.length > 0 && z.sicher === 0) return { art: 'lektion', themaId: t.id, titel: t.titel, knopf: 'Thema starten', grund: 'Das ist dein nächstes Thema im Lernstoff. Danach fragst du alles dazu ab.' };
    return { art: 'abfragen', themaId: t.id, titel: `Abfragen: ${t.titel}`, knopf: 'Jetzt abfragen',
      grund: `${z.offen === 1 ? 'Eine Aufgabe sitzt' : `${z.offen} von ${z.aufgaben} Aufgaben sitzen`} hier noch nicht sicher${z.nieGesehen ? ` (${z.nieGesehen} noch nie gesehen)` : ''}. Gelernt ist das Thema erst, wenn alles sicher ist.` };
  }

  return { art: 'pruefung', themaId: null, titel: 'Gesamtprüfung', knopf: 'Prüfung starten', grund: 'Alle Fragen und Karten sitzen sicher. Teste dich jetzt ohne Hilfen über den ganzen Kurs.' };
}

export function aktionZiel(kursId, aktion) {
  const basis = `#/kurs/${kursId}`;
  const t = aktion.themaId ? encodeURIComponent(aktion.themaId) : 'alle';
  if (aktion.art === 'lektion') return `${basis}/thema/${t}`;
  if (aktion.art === 'abfragen') return `${basis}/abfragen/${t}`;
  if (aktion.art === 'pruefung') return `${basis}/pruefung`;
  if (aktion.art === 'falsch') return `${basis}/quiz/falsch`;
  if (aktion.art === 'karten') return `${basis}/karten/${t}`;
  return `${basis}/quiz/${t}`;
}

// ---------- Prüfungen ordnen ----------

// Zuerst kommende Prüfungen nach Datum, dann Kurse ohne Datum (zuletzt gelernt zuerst), dann vergangene Termine.
export function ordneKurse(kurse, standKurse = {}, heute = new Date()) {
  const tag = `${heute.getFullYear()}-${String(heute.getMonth() + 1).padStart(2, '0')}-${String(heute.getDate()).padStart(2, '0')}`;
  const gruppe = (k) => (!k.pruefungsdatum ? 1 : k.pruefungsdatum >= tag ? 0 : 2);
  const zuletzt = (k) => (standKurse[k.id] && standKurse[k.id].zuletzt) || '';
  return [...kurse].sort((a, b) => {
    const g = gruppe(a) - gruppe(b);
    if (g) return g;
    if (gruppe(a) === 0) return a.pruefungsdatum.localeCompare(b.pruefungsdatum) || a.titel.localeCompare(b.titel, 'de');
    if (gruppe(a) === 2) return b.pruefungsdatum.localeCompare(a.pruefungsdatum);
    return zuletzt(b).localeCompare(zuletzt(a)) || a.titel.localeCompare(b.titel, 'de');
  });
}

// Die nächste kommende Prüfung mit Datum, sonst null.
export function naechstePruefung(kurse, heute = new Date()) {
  const erste = ordneKurse(kurse, {}, heute)[0];
  const tag = `${heute.getFullYear()}-${String(heute.getMonth() + 1).padStart(2, '0')}-${String(heute.getDate()).padStart(2, '0')}`;
  return erste && erste.pruefungsdatum && erste.pruefungsdatum >= tag ? erste : null;
}

// ---------- Ergebnis einer Quizrunde ----------

// antworten: [{ thema, richtig }] -> je Thema richtig/gesamt, in der Reihenfolge des ersten Auftretens.
export function rundenErgebnis(antworten) {
  const jeThema = new Map();
  for (const a of antworten) {
    if (!jeThema.has(a.thema.id)) jeThema.set(a.thema.id, { themaId: a.thema.id, titel: a.thema.titel, richtig: 0, gesamt: 0 });
    const e = jeThema.get(a.thema.id);
    e.gesamt++;
    if (a.richtig) e.richtig++;
  }
  const themen = [...jeThema.values()];
  return { richtig: antworten.filter((a) => a.richtig).length, gesamt: antworten.length, themen, wiederholen: themen.filter((t) => t.richtig < t.gesamt) };
}

export function ergebnisText(e) {
  if (e.gesamt === 0) return 'Diese Runde war leer.';
  if (e.richtig === e.gesamt) return 'Alles richtig. Du hast den Stoff dieser Runde sicher abgerufen.';
  if (e.wiederholen.length === 1) return `Gute Arbeit. Beim Thema „${e.wiederholen[0].titel}“ lohnt sich noch eine Wiederholung.`;
  if (e.richtig === 0) return 'Das war noch schwierig. Das ist in Ordnung: Jetzt weißt du, was du dir noch einmal ansehen kannst.';
  return 'Gute Arbeit. Ein paar Fragen sind noch offen. Sie warten unter „Falsch beantwortet“ auf dich.';
}
