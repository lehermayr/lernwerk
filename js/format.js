// Kleine Helfer für Datum, Dauer und Zahlen. Reine Funktionen, ohne Browser nutzbar.

const MONATE = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

// "2027-01-20" oder ein ISO-Zeitpunkt -> Date am lokalen Tag (ohne Zeitzonen-Sprung bei reinen Tagesangaben).
export function alsDatum(wert) {
  if (!wert) return null;
  const tag = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(wert));
  const d = tag ? new Date(Number(tag[1]), Number(tag[2]) - 1, Number(tag[3])) : new Date(wert);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function datumLang(wert) {
  const d = alsDatum(wert);
  return d ? `${d.getDate()}. ${MONATE[d.getMonth()]} ${d.getFullYear()}` : '';
}

// Ganze Tage von heute bis zum Datum. Negativ, wenn es vorbei ist. null ohne Datum.
export function tageBis(wert, heute = new Date()) {
  const d = alsDatum(wert);
  if (!d) return null;
  const a = new Date(heute.getFullYear(), heute.getMonth(), heute.getDate());
  const b = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((b - a) / 86400000);
}

export function tageText(tage) {
  if (tage === null || tage === undefined) return '';
  if (tage < 0) return 'Termin vorbei';
  if (tage === 0) return 'Heute';
  if (tage === 1) return 'Morgen';
  return `Noch ${tage} Tage`;
}

export function dauerText(sekunden) {
  const s = Math.max(0, Math.round(Number(sekunden) || 0));
  if (s === 0) return 'noch keine';
  if (s < 60) return 'unter 1 Min.';
  const min = Math.round(s / 60);
  if (min < 60) return `ca. ${min} Min.`;
  const std = Math.floor(min / 60);
  const rest = min % 60;
  return rest ? `ca. ${std} Std. ${rest} Min.` : `ca. ${std} Std.`;
}

export const prozent = (anteil) => `${Math.round(Math.min(1, Math.max(0, Number(anteil) || 0)) * 100)} %`;

// Grobe Lesezeit für Texte (rund 170 Wörter je Minute), mindestens 1 Minute.
export function leseMinuten(texte) {
  const woerter = texte.filter(Boolean).join(' ').split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(woerter / 170));
}

// Dateigröße für Menschen: „850 KB“, „12,4 MB“.
export function groesseText(bytes) {
  const b = Math.max(0, Number(bytes) || 0);
  if (b >= 1024 * 1024) return `${(b / 1048576).toLocaleString('de-AT', { maximumFractionDigits: 1 })} MB`;
  return `${Math.max(b > 0 ? 1 : 0, Math.round(b / 1024)).toLocaleString('de-AT')} KB`;
}
