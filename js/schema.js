// Prüft und ordnet die entschlüsselten Daten nach docs/DATENVERTRAG.md.
// Die Inhalte stammen von einer KI und gelten als fremde Daten: Alles wird auf Text und Listen zurückgeführt,
// Unvollständiges wird weggelassen statt die App zum Absturz zu bringen. Reine Funktionen.

export const SCHEMA = 1;

const txt = (w) => (typeof w === 'string' ? w : w === null || w === undefined ? '' : String(w));
const liste = (w) => (Array.isArray(w) ? w : []);
const zahl = (w, ersatz = 0) => (Number.isFinite(Number(w)) ? Number(w) : ersatz);
const ID = /^[a-z0-9]+$/;

// null = passt. 'format' = kein brauchbares Objekt. 'schema' = unbekannte Fassung des Datenvertrags.
export function pruefeSchema(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return 'format';
  if (obj.schema !== SCHEMA) return 'schema';
  return null;
}

export function richteIndex(roh) {
  const kurse = liste(roh.kurse)
    .filter((k) => k && ID.test(txt(k.id)))
    .map((k) => ({
      id: k.id,
      titel: txt(k.titel) || 'Ohne Titel',
      fach: k.fach ? txt(k.fach) : null,
      pruefungsdatum: k.pruefungsdatum ? txt(k.pruefungsdatum) : null,
      stand: txt(k.stand),
      version: zahl(k.version, 1),
      themen: zahl(k.themen),
      karten: zahl(k.karten),
      fragen: zahl(k.fragen),
      datei: /^kurs-[a-z0-9]+\.bin$/.test(txt(k.datei)) ? k.datei : `kurs-${k.id}.bin`,
    }));
  return { schema: SCHEMA, stand: txt(roh.stand), kurse };
}

function richteQuellen(roh) {
  return liste(roh)
    .filter((q) => q && typeof q === 'object')
    .map((q) => ({ quelle_id: txt(q.quelle_id), seite: q.seite === null || q.seite === undefined ? null : zahl(q.seite, null), zitat: txt(q.zitat) }));
}

function richteFrage(f) {
  if (!f || !txt(f.id) || !txt(f.frage)) return null;
  const basis = { id: txt(f.id), art: f.art, frage: txt(f.frage), begruendung: txt(f.begruendung), schwierigkeit: zahl(f.schwierigkeit, 1), quellen: richteQuellen(f.quellen) };
  if (f.art === 'auswahl') {
    const optionen = liste(f.optionen).map(txt);
    const richtig = [...new Set(liste(f.richtig).map(Number))].filter((i) => Number.isInteger(i) && i >= 0 && i < optionen.length);
    if (optionen.length < 2 || richtig.length === 0) return null;
    return { ...basis, optionen, richtig };
  }
  if (f.art === 'wahr_falsch') {
    if (typeof f.richtig !== 'boolean') return null;
    return { ...basis, richtig: f.richtig };
  }
  if (f.art === 'luecke') {
    const loesungen = liste(f.loesungen).map(txt).filter((l) => l.trim() !== '');
    if (loesungen.length === 0) return null;
    return { ...basis, loesungen };
  }
  return null;      // unbekannte Frageart: weglassen
}

function richteAbschnitt(a) {
  if (!a || !txt(a.id)) return null;
  const m = a.merkhilfe && typeof a.merkhilfe === 'object' && txt(a.merkhilfe.text) ? { text: txt(a.merkhilfe.text), erklaerung: txt(a.merkhilfe.erklaerung) } : null;
  return {
    id: txt(a.id), titel: txt(a.titel), einfach: txt(a.einfach), beispiel: txt(a.beispiel), genauer: txt(a.genauer),
    begriffe: liste(a.begriffe).filter((b) => b && txt(b.begriff)).map((b) => ({ begriff: txt(b.begriff), erklaerung: txt(b.erklaerung) })),
    merkhilfe: m, ergaenzung: a.ergaenzung === true, pruefen: a.pruefen === true, quellen: richteQuellen(a.quellen),
  };
}

function richteThema(t, platz) {
  if (!t || !txt(t.id)) return null;
  return {
    id: txt(t.id), titel: txt(t.titel) || 'Ohne Titel', reihenfolge: zahl(t.reihenfolge, platz + 1), kurz: txt(t.kurz),
    lernziele: liste(t.lernziele).map(txt).filter(Boolean),
    abschnitte: liste(t.abschnitte).map(richteAbschnitt).filter(Boolean),
    zusammenfassung: liste(t.zusammenfassung).map(txt).filter(Boolean),
    karten: liste(t.karten).filter((c) => c && txt(c.id) && txt(c.vorne)).map((c) => ({ id: txt(c.id), vorne: txt(c.vorne), hinten: txt(c.hinten), quellen: richteQuellen(c.quellen) })),
    fragen: liste(t.fragen).map(richteFrage).filter(Boolean),
  };
}

const HINWEIS_ARTEN = ['unleserlich', 'konflikt', 'luecke'];

export function richteKurs(roh) {
  const themen = liste(roh.themen).map(richteThema).filter(Boolean).sort((a, b) => a.reihenfolge - b.reihenfolge);
  return {
    schema: SCHEMA, id: txt(roh.id), titel: txt(roh.titel) || 'Ohne Titel', fach: roh.fach ? txt(roh.fach) : null,
    pruefungsdatum: roh.pruefungsdatum ? txt(roh.pruefungsdatum) : null, stand: txt(roh.stand), version: zahl(roh.version, 1),
    quellen: liste(roh.quellen).filter((q) => q && txt(q.id)).map((q) => ({ id: txt(q.id), name: txt(q.name) || 'Unbenannte Quelle', art: txt(q.art), seiten: q.seiten === null || q.seiten === undefined ? null : zahl(q.seiten, null), hinweise: liste(q.hinweise).map(txt).filter(Boolean) })),
    hinweise: liste(roh.hinweise).filter((x) => x && HINWEIS_ARTEN.includes(x.art) && txt(x.text)).map((x) => ({ art: x.art, text: txt(x.text), quelle_id: x.quelle_id ? txt(x.quelle_id) : null, seite: x.seite === null || x.seite === undefined ? null : zahl(x.seite, null) })),
    themen,
  };
}
