// Abbildungen: kleine Vorschaubilder (erst laden, wenn sie sichtbar werden) und die große Ansicht als Vollbild-Ebene.
// Große Ansicht: Zoomen mit zwei Fingern, Strg + Mausrad oder + und −, Verschieben mit einem Finger, der Maus oder den
// Pfeiltasten, Doppeltipp schaltet zwischen „ganz sehen“ und 100 %. Schließen mit X, Esc oder der Zurück-Taste.
// Bilder kommen nur über daten.js (entschlüsselt, als Blob-Adresse). Texte werden nur als Text eingesetzt.

import { h, ikon } from './dom.js';
import { ladeBild, DatenFehler } from './daten.js';

const titelVon = (b) => (b.seite ? `Abbildung Seite ${b.seite}` : 'Abbildung');
const fehlerText = (e) => (e instanceof DatenFehler ? e.message : 'Diese Abbildung lässt sich gerade nicht anzeigen.');

// ---------- Vorschau ----------

let beobachter = null;
const wartend = new WeakMap();          // Element -> Ladefunktion
function beobachte(el, laden) {
  if (typeof IntersectionObserver !== 'function') { laden(); return; }
  if (!beobachter) {
    beobachter = new IntersectionObserver((eintraege) => {
      for (const e of eintraege) {
        if (!e.isIntersecting) continue;
        beobachter.unobserve(e.target);
        const fn = wartend.get(e.target);
        wartend.delete(e.target);
        if (fn) fn();
      }
    }, { rootMargin: '200px' });
  }
  wartend.set(el, laden);
  beobachter.observe(el);
}

function vorschau(b) {
  const platz = h('span', { class: 'bild-platz laedt-bild', 'aria-hidden': 'true' });
  if (b.breite && b.hoehe) platz.style.setProperty('aspect-ratio', `${b.breite} / ${b.hoehe}`);
  const knopf = h('button', { type: 'button', class: 'bild-vorschau', 'data-bild': b.id, 'aria-label': `${titelVon(b)} groß ansehen: ${b.zeigt}`, onclick: () => zeigeAbbildung(b) }, platz);
  const laden = () => {
    platz.classList.add('laedt-bild');
    platz.classList.remove('bild-fehler');
    ladeBild(b.datei).then((url) => {
      const img = h('img', { alt: '', src: url, decoding: 'async' });
      platz.replaceChildren(img);
      platz.classList.remove('laedt-bild');
    }, (e) => {
      platz.classList.remove('laedt-bild');
      platz.classList.add('bild-fehler');
      platz.replaceChildren(h('span', { class: 'bild-fehler-text' }, ikon('wolke'), navigator.onLine === false ? 'Noch nicht geladen' : 'Nicht verfügbar'));
      knopf.title = fehlerText(e);
      const nochmal = () => { window.removeEventListener('online', nochmal); if (knopf.isConnected) laden(); };
      window.addEventListener('online', nochmal);
    });
  };
  beobachte(knopf, laden);
  return knopf;
}

// Reihe kleiner Vorschaubilder unter einem Abschnitt.
export function abbildungsReihe(abbildungen) {
  if (!abbildungen || abbildungen.length === 0) return null;
  return h('section', { class: 'abbildungen', 'aria-label': abbildungen.length === 1 ? 'Abbildung' : 'Abbildungen' },
    h('ul', { class: 'bild-reihe' }, abbildungen.map((b) => h('li', {}, h('figure', {}, vorschau(b),
      h('figcaption', {}, h('strong', {}, `${titelVon(b)}: `), b.zeigt))))));
}

// Knopf „Abbildung ansehen“ (Quiz und Karteikarten).
export function abbildungsKnopf(b, text = 'Abbildung ansehen', klasse = 'ruhig') {
  if (!b) return null;
  return h('button', { type: 'button', class: `knopf ${klasse} bild-knopf`, 'data-pruef': 'abbildung', onclick: () => zeigeAbbildung(b) },
    ikon('bild'), h('span', {}, b.seite ? `${text} (Seite ${b.seite})` : text));
}

// ---------- Große Ansicht ----------

let offen = null;          // { schliesse(ausHistorie) }

export function zeigeAbbildung(b) {
  if (offen) offen.schliesse(false);
  const vorher = document.activeElement;
  const titelId = 'bild-titel-' + Math.random().toString(36).slice(2, 8);
  const buehne = h('div', { class: 'bild-buehne', tabindex: 0, role: 'img', 'aria-label': b.zeigt });
  const stand = h('p', { class: 'bild-stand', 'aria-live': 'polite' });
  const knopf = (symbol, label, fn, extra = {}) => h('button', { type: 'button', class: 'bild-werkzeug', 'aria-label': label, title: label, onclick: fn, ...extra }, ikon(symbol));
  const zu = knopf('kreuz', 'Schließen', () => schliesse(true), { 'data-pruef': 'bild-zu' });
  const ganz = h('button', { type: 'button', class: 'bild-werkzeug text', onclick: () => einpassen(), 'aria-label': 'Ganz zeigen', title: 'Ganz zeigen' }, ikon('einpassen'));
  const hundert = h('button', { type: 'button', class: 'bild-werkzeug text', onclick: () => setzeMass(1), 'aria-label': 'Originalgröße 100 %', title: 'Originalgröße 100 %' }, '100 %');
  const ebene = h('div', { class: 'bild-ebene', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titelId, 'data-pruef': 'bild-ebene' },
    h('div', { class: 'bild-kopf' },
      h('div', { class: 'bild-kopf-text' }, h('h2', { id: titelId }, titelVon(b)), h('p', {}, b.zeigt)),
      zu),
    buehne,
    h('div', { class: 'bild-leiste' },
      knopf('minus', 'Verkleinern', () => zoome(1 / 1.4)), ganz, hundert, knopf('plus', 'Vergrößern', () => zoome(1.4)), stand));

  // Zustand: Maßstab m (1 = Originalpixel), Verschiebung x, y in Bildschirmpixeln
  let img = null;
  let m = 1; let x = 0; let y = 0; let bw = b.breite || 0; let bh = b.hoehe || 0;
  const flaeche = () => buehne.getBoundingClientRect();
  const passend = () => { const f = flaeche(); return bw && bh ? Math.min((f.width - 16) / bw, (f.height - 16) / bh, 1.0) || 1 : 1; };
  const grenzen = () => ({ min: Math.min(passend(), 1), max: 4 });
  function zeichne() {
    if (!img) return;
    const f = flaeche();
    const w = bw * m; const hh = bh * m;
    x = w <= f.width ? (f.width - w) / 2 : Math.min(0, Math.max(f.width - w, x));
    y = hh <= f.height ? (f.height - hh) / 2 : Math.min(0, Math.max(f.height - hh, y));
    img.style.setProperty('transform', `translate(${x}px, ${y}px) scale(${m})`);
    stand.textContent = `${Math.round(m * 100)} %`;
  }
  function setzeMass(neu, um) {
    const { min, max } = grenzen();
    neu = Math.min(max, Math.max(min, neu));
    const f = flaeche();
    const px = um ? um.x : f.width / 2; const py = um ? um.y : f.height / 2;
    x = px - (px - x) * (neu / m);
    y = py - (py - y) * (neu / m);
    m = neu;
    zeichne();
  }
  const zoome = (faktor, um) => setzeMass(m * faktor, um);
  const einpassen = () => { m = passend(); x = 0; y = 0; zeichne(); };

  // Zeiger: ein Finger verschiebt, zwei Finger zoomen, Doppeltipp schaltet 100 % / ganz
  const zeiger = new Map();
  let start = null;
  let letzterTipp = null;
  const lokal = (ev) => { const f = flaeche(); return { x: ev.clientX - f.left, y: ev.clientY - f.top }; };
  const abstand = () => { const [a, c] = [...zeiger.values()]; return Math.hypot(a.x - c.x, a.y - c.y); };
  const mitte = () => { const [a, c] = [...zeiger.values()]; return { x: (a.x + c.x) / 2, y: (a.y + c.y) / 2 }; };
  buehne.addEventListener('pointerdown', (ev) => {
    if (!img) return;
    buehne.setPointerCapture(ev.pointerId);
    zeiger.set(ev.pointerId, lokal(ev));
    start = zeiger.size === 2 ? { d: abstand(), m, mitte: mitte(), x, y } : { p: lokal(ev), x, y, zeit: Date.now(), bewegt: false };
  });
  buehne.addEventListener('pointermove', (ev) => {
    if (!zeiger.has(ev.pointerId) || !start) return;
    zeiger.set(ev.pointerId, lokal(ev));
    if (zeiger.size === 2 && start.d) {
      const neu = mitte();
      x = start.x + (neu.x - start.mitte.x);
      y = start.y + (neu.y - start.mitte.y);
      m = start.m;
      setzeMass(start.m * (abstand() / (start.d || 1)), neu);
    } else if (zeiger.size === 1 && start.p) {
      const p = lokal(ev);
      if (Math.hypot(p.x - start.p.x, p.y - start.p.y) > 6) start.bewegt = true;
      x = start.x + (p.x - start.p.x);
      y = start.y + (p.y - start.p.y);
      zeichne();
    }
  });
  const loslassen = (ev) => {
    if (!zeiger.has(ev.pointerId)) return;
    const p = lokal(ev);
    zeiger.delete(ev.pointerId);
    if (start && start.p && !start.bewegt && Date.now() - start.zeit < 300 && ev.pointerType !== 'mouse') {
      if (letzterTipp && Date.now() - letzterTipp.zeit < 350 && Math.hypot(p.x - letzterTipp.x, p.y - letzterTipp.y) < 30) {
        doppel(p);
        letzterTipp = null;
      } else letzterTipp = { ...p, zeit: Date.now() };
    }
    start = zeiger.size === 1 ? { p: [...zeiger.values()][0], x, y, zeit: 0, bewegt: true } : null;
  };
  buehne.addEventListener('pointerup', loslassen);
  buehne.addEventListener('pointercancel', loslassen);
  const doppel = (p) => (Math.abs(m - 1) < 0.01 ? einpassen() : setzeMass(1, p));
  buehne.addEventListener('dblclick', (ev) => doppel(lokal(ev)));
  buehne.addEventListener('wheel', (ev) => {
    if (!img) return;
    ev.preventDefault();
    if (ev.ctrlKey || ev.metaKey) zoome(Math.exp(-ev.deltaY / 300), lokal(ev));
    else { x -= ev.deltaX; y -= ev.deltaY; zeichne(); }
  }, { passive: false });

  // Tastatur: + − 0 1, Pfeile, Esc; Tab bleibt in der Ebene
  const taste = (ev) => {
    if (ev.key === 'Escape') { ev.preventDefault(); schliesse(true); return; }
    if (ev.key === 'Tab') {
      const ziele = [...ebene.querySelectorAll('button, [tabindex="0"]')].filter((e) => !e.disabled);
      const i = ziele.indexOf(document.activeElement);
      const naechstes = ev.shiftKey ? (i <= 0 ? ziele.length - 1 : i - 1) : (i === ziele.length - 1 ? 0 : i + 1);
      ev.preventDefault();
      ziele[naechstes].focus();
      return;
    }
    if (ev.target !== buehne && !['+', '-', '='].includes(ev.key)) return;
    const schritte = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] };
    if (schritte[ev.key]) { x += schritte[ev.key][0]; y += schritte[ev.key][1]; zeichne(); ev.preventDefault(); }
    else if (ev.key === '+' || ev.key === '=') { zoome(1.4); ev.preventDefault(); }
    else if (ev.key === '-') { zoome(1 / 1.4); ev.preventDefault(); }
    else if (ev.key === '0') { einpassen(); ev.preventDefault(); }
    else if (ev.key === '1') { setzeMass(1); ev.preventDefault(); }
  };
  document.addEventListener('keydown', taste, true);
  const neuGroesse = () => zeichne();
  window.addEventListener('resize', neuGroesse);

  // Zurück-Taste schließt die Ebene (eigener Eintrag im Verlauf, die Adresse bleibt gleich)
  let imVerlauf = false;
  try { history.pushState({ lernwerkBild: true }, ''); imVerlauf = true; } catch (e) { /* dann ohne */ }
  const zurueck = () => schliesse(false);
  window.addEventListener('popstate', zurueck);

  function schliesse(selbst) {
    if (!offen || offen.ebene !== ebene) return;
    offen = null;
    document.removeEventListener('keydown', taste, true);
    window.removeEventListener('resize', neuGroesse);
    window.removeEventListener('popstate', zurueck);
    window.removeEventListener('hashchange', zuHash);
    ebene.remove();
    document.documentElement.classList.remove('bild-offen');
    if (selbst && imVerlauf && history.state && history.state.lernwerkBild) history.back();
    if (vorher && vorher.isConnected && vorher.focus) vorher.focus({ preventScroll: true });
  }
  const zuHash = () => schliesse(false);
  window.addEventListener('hashchange', zuHash);
  offen = { ebene, schliesse };

  document.documentElement.classList.add('bild-offen');
  document.body.append(ebene);
  zu.focus();

  // Laden
  function lade() {
    buehne.replaceChildren(h('div', { class: 'bild-hinweis', role: 'status' }, h('div', { class: 'punkte', 'aria-hidden': 'true' }, h('i', {}), h('i', {}), h('i', {})), h('p', {}, 'Abbildung wird geladen …')));
    ladeBild(b.datei).then((url) => {
      if (!ebene.isConnected) return;
      img = h('img', { class: 'bild-gross', src: url, alt: b.zeigt, draggable: 'false' });
      img.addEventListener('load', () => { bw = img.naturalWidth || bw; bh = img.naturalHeight || bh; einpassen(); }, { once: true });
      if (bw) img.style.setProperty('width', bw + 'px');
      buehne.replaceChildren(img);
      if (img.complete && img.naturalWidth) { bw = img.naturalWidth; bh = img.naturalHeight; }
      img.style.setProperty('width', bw + 'px');
      einpassen();
    }, (e) => {
      if (!ebene.isConnected) return;
      buehne.replaceChildren(h('div', { class: 'bild-hinweis fehler', role: 'alert' }, ikon('wolke'), h('p', {}, fehlerText(e)),
        h('button', { type: 'button', class: 'knopf haupt', onclick: lade }, 'Erneut versuchen')));
      const nochmal = () => { window.removeEventListener('online', nochmal); if (ebene.isConnected && !img) lade(); };
      window.addEventListener('online', nochmal);
    });
  }
  lade();
}

export const abbildungOffen = () => !!offen;
