// RostKalkIntern – gemeinsame Teile: Einstellungen laden, Kopfzeile
import { h } from './vendor/preact.mjs';
const { DEF } = window.RK_DATEN;

const ERSETZEN = new Set(['preise', 'mws', 'minder']);
function merge(a, b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return b ?? a;
  const o = { ...a };
  for (const [k, v] of Object.entries(b)) o[k] = ERSETZEN.has(k) || Array.isArray(v) || typeof v !== 'object' || v === null ? v : merge(a?.[k] || {}, v);
  return o;
}
export async function ladeEinstellungen() {
  const r = await fetch('/api/config');
  const j = await r.json();
  return { S: merge(structuredClone(DEF), j.settings || {}), gespeichert: j.settings || null, version: j.version };
}
export async function speichereEinstellungen(S) {
  const r = await fetch('/api/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(S) });
  if (!r.ok) throw new Error('Speichern fehlgeschlagen');
}

export function kopf(aktiv, rechts) {
  const link = (href, id, t) => h('a', { href, class: aktiv === id ? 'akt' : '' }, t);
  return h('header', { class: 'top' },
    h('a', { class: 'logo', href: '/' }, h('img', { src: '/favicon.svg', alt: '' }), h('span', null, 'RostKalk', h('i', null, 'Intern'))),
    h('nav', null, link('/', 'kalk', 'Kalkulation'), link('/gespeichert', 'liste', 'Gespeichert'), link('/einstellungen', 'einst', 'Einstellungen')),
    h('div', { class: 'top-r' }, rechts || null));
}
export const nav = null;
