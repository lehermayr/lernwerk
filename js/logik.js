// Lernlogik: Fortschritt, Auswertung, nächste Aktion. Reine Funktionen ohne Browser, damit sie mit node --test prüfbar sind.
//
// Aufbau des gespeicherten Stands (je Gerätekonto, verschlüsselt):
// { v: 1, einstellungen: { stufe }, zuletzt: { kurs, zeit } | null,
//   kurse: { <kursId>: { version, zuletzt, lernzeit,
//     themen: { <themaId>: { gelesen: [abschnittId], schritt, abgeschlossen } },
//     karten: { <themaId>/<kartenId>: { b: 'gewusst'|'unsicher'|'nicht', n, zeit, markiert } },
//     fragen: { <themaId>/<frageId>: { richtig, falsch, zuletzt: 'richtig'|'falsch', offen, zeit } } } } }
// Unbekannte Kennungen bleiben im Stand stehen und werden beim Rechnen ignoriert (Datenvertrag).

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

export function bewerteKarte(ks, key, bewertung, jetzt = new Date()) {
  if (!BEWERTUNGEN.includes(bewertung)) return;
  const alt = istObjekt(ks.karten[key]) ? ks.karten[key] : {};
  ks.karten[key] = { ...alt, b: bewertung, n: (alt.n || 0) + 1, zeit: jetzt.toISOString() };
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

// Reihenfolge einer Kartenrunde: zuerst nicht gewusste, dann unsichere, dann neue, zuletzt gewusste.
export function ordneKarten(eintraege, ks = LEER, zufall = Math.random) {
  const rang = (e) => {
    const b = ks.karten[e.key] && ks.karten[e.key].b;
    return b === 'nicht' ? 0 : b === 'unsicher' ? 1 : b === 'gewusst' ? 3 : 2;
  };
  return mische(eintraege, zufall).sort((a, b) => rang(a) - rang(b));
}

// Fragen für eine Quizrunde: zuerst nie beantwortete, dann zuletzt falsche, dann der Rest; innerhalb gemischt.
export function waehleFragen(eintraege, ks = LEER, max = 10, zufall = Math.random) {
  const rang = (e) => {
    const f = ks.fragen[e.key];
    return !f ? 0 : f.zuletzt === 'falsch' ? 1 : 2;
  };
  const gewaehlt = mische(eintraege, zufall).sort((a, b) => rang(a) - rang(b)).slice(0, max);
  return mische(gewaehlt, zufall);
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
  };
  for (const c of thema.karten) {
    const b = ks.karten[schluessel(thema.id, c.id)] && ks.karten[schluessel(thema.id, c.id)].b;
    if (b === 'gewusst') z.gewusst++;
    else if (b === 'unsicher') z.unsicher++;
    else if (b === 'nicht') z.nicht++;
  }
  for (const f of thema.fragen) {
    const s = ks.fragen[schluessel(thema.id, f.id)];
    if (!s) continue;
    z.beantwortet++;
    if (s.zuletzt === 'richtig') z.richtig++;
    if (s.offen === true) z.falschOffen++;
  }
  return z;
}

const anteil = (teil, ganz) => (ganz > 0 ? Math.min(1, teil / ganz) : null);
const mittel = (werte) => {
  const da = werte.filter((w) => w !== null);
  return da.length ? da.reduce((a, b) => a + b, 0) / da.length : 0;
};

// Fortschritt eines Themas: Mittel aus gelesenen Abschnitten, gewussten Karten und zuletzt richtig beantworteten Fragen.
export function themaFortschritt(z) {
  return mittel([anteil(z.gelesen, z.abschnitte), anteil(z.gewusst, z.karten), anteil(z.richtig, z.fragen)]);
}

export const STATUS_TEXT = { neu: 'Neu', aufbau: 'Im Aufbau', unsicher: 'Unsicher', gut: 'Gut gelernt' };

export function themaStatus(z) {
  const aktiv = z.begonnen || z.gewusst + z.unsicher + z.nicht > 0 || z.beantwortet > 0;
  if (!aktiv) return 'neu';
  if (z.falschOffen > 0 || z.nicht > 0) return 'unsicher';
  const kartenGut = z.karten === 0 || z.gewusst / z.karten >= 0.7;
  const fragenGut = z.fragen === 0 || z.richtig / z.fragen >= 0.7;
  return z.abgeschlossen && kartenGut && fragenGut ? 'gut' : 'aufbau';
}

export function kursZahlen(kurs, ks = LEER) {
  const s = { themen: kurs.themen.length, themenFertig: 0, themenBegonnen: 0, karten: 0, gewusst: 0, fragen: 0, richtig: 0, falschOffen: 0 };
  for (const t of kurs.themen) {
    const z = themaZahlen(t, ks);
    if (z.abgeschlossen) s.themenFertig++;
    if (themaStatus(z) !== 'neu') s.themenBegonnen++;
    s.karten += z.karten; s.gewusst += z.gewusst; s.fragen += z.fragen; s.richtig += z.richtig; s.falschOffen += z.falschOffen;
  }
  return s;
}

// Ohne geladenen Kurs (z. B. Kurskarten): Zählung nur aus dem Index und dem Stand. Kann von der genauen Zählung
// leicht abweichen, wenn im Stand Kennungen stehen, die es im Kurs nicht mehr gibt.
export function kursZahlenAusIndex(eintrag, ks = LEER) {
  const werte = (o) => Object.values(o || {}).filter(istObjekt);
  return {
    themen: eintrag.themen, themenFertig: Math.min(eintrag.themen, werte(ks.themen).filter((t) => t.abgeschlossen).length),
    themenBegonnen: Math.min(eintrag.themen, werte(ks.themen).length),
    karten: eintrag.karten, gewusst: Math.min(eintrag.karten, werte(ks.karten).filter((c) => c.b === 'gewusst').length),
    fragen: eintrag.fragen, richtig: Math.min(eintrag.fragen, werte(ks.fragen).filter((f) => f.zuletzt === 'richtig').length),
    falschOffen: werte(ks.fragen).filter((f) => f.offen === true).length,
  };
}

// Fortschritt einer Prüfung: Mittel aus abgeschlossenen Themen, gewussten Karten und zuletzt richtig beantworteten Fragen.
export function kursFortschritt(z) {
  return mittel([anteil(z.themenFertig, z.themen), anteil(z.gewusst, z.karten), anteil(z.richtig, z.fragen)]);
}

// ---------- Nächste Aktion ----------

// Die eine empfohlene nächste Lernaktion samt Grund. null, wenn der Kurs keine Themen hat.
export function naechsteAktion(kurs, ks = LEER) {
  if (!kurs.themen.length) return null;
  const zahlen = kurs.themen.map((t) => ({ t, z: themaZahlen(t, ks) }));

  const begonnen = zahlen.find(({ t, z }) => z.begonnen && !z.abgeschlossen && t.abschnitte.length > 0);
  if (begonnen) return { art: 'lektion', themaId: begonnen.t.id, titel: begonnen.t.titel, knopf: 'Jetzt weitermachen', grund: 'Du hast dieses Thema begonnen. Wir machen dort weiter, wo du warst.' };

  const falsch = falschListe(kurs, ks);
  if (falsch.length) return { art: 'falsch', themaId: null, titel: falsch.length === 1 ? 'Eine Frage noch einmal üben' : `${falsch.length} Fragen noch einmal üben`, knopf: 'Jetzt üben', grund: 'Diese Fragen hast du zuletzt nicht richtig beantwortet. Genau dafür üben wir.' };

  const neu = zahlen.find(({ t, z }) => !z.abgeschlossen && t.abschnitte.length > 0);
  if (neu) return { art: 'lektion', themaId: neu.t.id, titel: neu.t.titel, knopf: 'Thema starten', grund: 'Das ist dein nächstes Thema im Lernstoff.' };

  const karten = zahlen.find(({ z }) => z.karten > 0 && z.gewusst < z.karten);
  if (karten) {
    const offen = karten.z.karten - karten.z.gewusst;
    return { art: 'karten', themaId: karten.t.id, titel: `Karteikarten: ${karten.t.titel}`, knopf: 'Karten üben', grund: offen === 1 ? 'Eine Karte sitzt hier noch nicht sicher.' : `${offen} Karten sitzen hier noch nicht sicher.` };
  }

  const quiz = zahlen.find(({ z }) => z.fragen > 0 && z.beantwortet < z.fragen);
  if (quiz) return { art: 'quiz', themaId: quiz.t.id, titel: `Quiz: ${quiz.t.titel}`, knopf: 'Quiz starten', grund: 'Zu diesem Thema hast du noch nicht alle Fragen beantwortet.' };

  return { art: 'quiz', themaId: null, titel: 'Gemischtes Quiz zur Auffrischung', knopf: 'Quiz starten', grund: 'Du hast alles einmal bearbeitet. Ein gemischtes Quiz hält den Stoff frisch.' };
}

export function aktionZiel(kursId, aktion) {
  const basis = `#/kurs/${kursId}`;
  const t = aktion.themaId ? encodeURIComponent(aktion.themaId) : 'alle';
  if (aktion.art === 'lektion') return `${basis}/thema/${t}`;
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
