// Reihenfolge der Hintergrundbilder. Reine Funktionen ohne Browser, damit sie mit node --test prüfbar sind.
//
// Regeln: zufällige Reihenfolge; jedes Bild kommt einmal dran, bevor eines wiederkommt (eine „Runde“);
// nie zweimal dasselbe Bild direkt hintereinander, auch nicht über eine Rundengrenze hinweg.
// Fehlende Bilder (Datei nicht ladbar) werden übersprungen.

// Gemischte Runde mit allen Nummern 0..anzahl-1. Ist `letzter` gesetzt, steht er nicht an erster Stelle.
export function neueRunde(anzahl, letzter = null, zufall = Math.random) {
  const a = Array.from({ length: Math.max(0, anzahl | 0) }, (_, i) => i);
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(zufall() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  if (a.length > 1 && a[0] === letzter) {
    // mit einer zufälligen anderen Stelle tauschen, damit die Folge gemischt bleibt
    const j = 1 + Math.floor(zufall() * (a.length - 1));
    [a[0], a[j]] = [a[j], a[0]];
  }
  return a;
}

// Zustand der Folge. start: Nummer des Bildes, das gerade steht (oder null).
// naechstes() liefert die nächste Nummer (oder null, wenn kein Bild verfügbar ist).
// sperre(nr) nimmt ein Bild aus der Folge (z. B. Datei fehlt).
export function erzeugeFolge(anzahl, { start = null, zufall = Math.random } = {}) {
  const gesperrt = new Set();
  let letzter = Number.isInteger(start) && start >= 0 && start < anzahl ? start : null;
  let runde = [];
  const verfuegbar = () => anzahl - gesperrt.size;

  function naechstes() {
    if (verfuegbar() <= 0) return null;
    for (let versuch = 0; versuch < 3; versuch++) {
      while (runde.length) {
        const nr = runde.shift();
        if (gesperrt.has(nr)) continue;
        if (nr === letzter && verfuegbar() > 1) continue;
        letzter = nr;
        return nr;
      }
      // Am Anfang der neuen Runde steht nie das zuletzt gezeigte Bild (neueRunde sorgt dafür).
      runde = neueRunde(anzahl, letzter, zufall);
    }
    return null;
  }

  return {
    naechstes,
    sperre(nr) { gesperrt.add(nr); },
    get letzter() { return letzter; },
    get verfuegbar() { return verfuegbar(); },
  };
}

// Prüft und bereinigt liste.json. Rückgabe: Liste { datei, farbe, hell } – nur Einträge mit gültigem Dateinamen
// (nur Buchstaben, Ziffern, Bindestrich, .webp/.jpg) und gültiger Farbe; alles andere wird verworfen.
export function pruefeListe(roh) {
  const bilder = roh && Array.isArray(roh.bilder) ? roh.bilder : [];
  const gesehen = new Set();
  const aus = [];
  for (const b of bilder) {
    if (!b || typeof b.datei !== 'string' || !/^[a-z0-9-]+\.(webp|jpg)$/.test(b.datei) || gesehen.has(b.datei)) continue;
    gesehen.add(b.datei);
    aus.push({ datei: b.datei, farbe: typeof b.farbe === 'string' && /^#[0-9a-f]{6}$/i.test(b.farbe) ? b.farbe : null, hell: b.hell === true });
  }
  return aus;
}
