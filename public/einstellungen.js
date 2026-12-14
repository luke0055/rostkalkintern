// RostKalkIntern – Einstellungen: Preisliste, Zuschläge, Marge, Grenzwerte; Updates
import { h, render, Component } from './vendor/preact.mjs';
import { kopf, ladeEinstellungen, speichereEinstellungen } from './common.js';
const { DEF, STATIK } = window.RK_DATEN;
const zahl = (v) => { const n = Number(String(v).replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const de = (x) => (x == null ? '' : String(x).replace('.', ','));

class Einst extends Component {
  state = { S: null, msg: '', upd: null, busy: '', neuTs: '' };
  async componentDidMount() { const { S, version } = await ladeEinstellungen(); this.setState({ S, version }); this.updHolen(); }
  set(path, v) {
    const S = structuredClone(this.state.S); let o = S; const p = path.split('.');
    for (const k of p.slice(0, -1)) o = o[k];
    o[p.at(-1)] = v; this.setState({ S, msg: 'Nicht gespeichert' });
  }
  async speichern() {
    try { await speichereEinstellungen(this.state.S); this.setState({ msg: 'Gespeichert – gilt sofort für alle' }); } catch (e) { this.setState({ msg: e.message }); }
  }
  werk() { if (confirm('Alle Einstellungen auf die Werkswerte (Preisliste ab ' + DEF.preisDatum + ') zurücksetzen?')) this.setState({ S: structuredClone(DEF), msg: 'Werkswerte geladen – noch speichern' }); }
  async updHolen() { try { this.setState({ upd: await (await fetch('/api/update', { cache: 'no-store' })).json() }); } catch {} }
  async upd(mode) {
    this.setState({ busy: mode === 'update' ? 'Update läuft, die Seite lädt danach neu …' : 'Suche läuft …' });
    await fetch('/api/update', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode }) });
    for (let i = 0; i < 120; i++) {
      await new Promise((r) => setTimeout(r, 3000));
      try { const u = await (await fetch('/api/update', { cache: 'no-store' })).json(); if (!u.pending && u.state !== 'laeuft') { if (mode === 'update' && u.state === 'ok') return location.reload(); return this.setState({ upd: u, busy: '' }); } } catch {}
    }
  }
  render() {
    const { S, msg, upd, busy } = this.state;
    if (!S) return h('div', { class: 'laden' }, 'Lädt …');
    const f = (path, label, einheit, text) => {
      const v = path.split('.').reduce((o, k) => o?.[k], S);
      return h('label', null, label, h('div', { class: 'einh' }, h('input', { value: text ? v : de(v), onChange: (e) => this.set(path, text ? e.target.value : zahl(e.target.value)) }), einheit ? h('span', null, einheit) : null));
    };
    const tsKeys = Object.keys(S.preise);
    return h('div', { class: 'app' },
      kopf('einst', [msg ? h('span', { class: 'mut' }, msg) : null, h('button', { class: 'btn sec', onClick: () => this.werk() }, 'Werkswerte'), h('button', { class: 'btn pri', onClick: () => this.speichern() }, 'Speichern')]),
      h('div', { class: 'seite' },
        h('section', { class: 'card' },
          h('div', { class: 'card-h' }, 'Preise und Zuschläge (EK)'),
          h('div', { class: 'form4' },
            f('preisDatum', 'Preisliste gültig ab', '', true), f('db', 'Deckungsbeitrag vom VK', '%'), f('verpackung', 'Verpackung je Auftrag', '€'), f('antritt', 'Antrittskante', '€/lfm'),
            f('gleitschutz.R11', 'Gleitschutz R11', '%'), f('gleitschutz.R12', 'Gleitschutz R12', '%'),
            f('mindestpreis.d23', 'Mindestpreis TS 2–3 mm', '€/Stk'), f('mindestpreis.d45', 'Mindestpreis TS 4–5 mm', '€/Stk'),
            h('label', null, 'Mindestpreis-Regel', h('select', { value: S.mindestRegel, onChange: (e) => this.set('mindestRegel', e.target.value) },
              h('option', { value: 'excel' }, 'wie Excel: nur Mindestpreis'), h('option', { value: 'alt' }, 'alt: Mindestpreis + Aussparungen/Antritt'))),
            f('aussparung.grenze', 'Aussparung: ab Länge €/lfm', 'lfm'),
            f('aussparung.d23.lfm', 'Aussparung TS 2–3 mm', '€/lfm'), f('aussparung.d23.stk', 'Aussparung TS 2–3 mm, kurz', '€/Stk'),
            f('aussparung.d45.lfm', 'Aussparung TS 4–5 mm', '€/lfm'), f('aussparung.d45.stk', 'Aussparung TS 4–5 mm, kurz', '€/Stk')),
          h('div', { class: 'card-h sub' }, 'Mindergrößenzuschlag je Stück (auf den Grundpreis)'),
          h('div', { class: 'form4' }, S.minder.map((m, i) => [
            h('label', null, 'bis m²', h('input', { value: de(m[0]), onChange: (e) => { const mm = structuredClone(S.minder); mm[i][0] = zahl(e.target.value); this.set('minder', mm); } })),
            h('label', null, 'Zuschlag %', h('input', { value: de(m[1]), onChange: (e) => { const mm = structuredClone(S.minder); mm[i][1] = zahl(e.target.value); this.set('minder', mm); } }))]))),
        h('section', { class: 'card' },
          h('div', { class: 'card-h' }, 'Preisliste €/m² (Pressrost feuerverzinkt) – leeres Feld = nicht lieferbar'),
          h('div', { class: 'tabwrap' }, h('table', { class: 'preisliste' },
            h('thead', null, h('tr', null, h('th', null, 'TS \\ MW'), S.mws.map((m) => h('th', null, m)), h('th', null))),
            h('tbody', null, tsKeys.map((ts) => h('tr', null, h('th', null, ts.replace('x', '/')),
              S.mws.map((m) => h('td', null, h('input', { value: S.preise[ts][m] == null ? '' : S.preise[ts][m].toFixed(2).replace('.', ','), onChange: (e) => {
                const P = structuredClone(S.preise); const v = e.target.value.trim(); if (v === '') delete P[ts][m]; else P[ts][m] = zahl(v); this.set('preise', P); } }))),
              h('td', null, h('button', { class: 'icon', title: 'Zeile löschen', onClick: () => { if (confirm('Tragstab ' + ts + ' aus der Preisliste löschen?')) { const P = structuredClone(S.preise); delete P[ts]; this.set('preise', P); } } }, '×'))))))),
          h('div', { class: 'row' }, h('input', { placeholder: 'neuer Tragstab, z. B. 60x3', value: this.state.neuTs, onInput: (e) => this.setState({ neuTs: e.target.value.replace('/', 'x').replace(/[^\dx]/g, '') }) }),
            h('button', { class: 'btn sec', disabled: !/^\d+x\d$/.test(this.state.neuTs) || S.preise[this.state.neuTs], onClick: () => {
              const P = { ...structuredClone(S.preise), [this.state.neuTs]: {} };
              const sorted = Object.fromEntries(Object.entries(P).sort(([a], [b]) => { const [ah, at] = a.split('x').map(Number), [bh, bt] = b.split('x').map(Number); return at - bt || ah - bh; }));
              this.set('preise', sorted); this.setState({ neuTs: '' }); } }, 'Tragstab hinzufügen'))),
        h('section', { class: 'card' },
          h('div', { class: 'card-h' }, 'Statik und Gewicht'),
          h('div', { class: 'form4' },
            f('auflagerMin', 'Auflagerbreite mindestens', 'mm'), f('grenzAbstand', 'Grenzfall: lichte Weite so knapp an Spalte', 'mm'), f('grenzReserve', 'Grenzfall begehbar: Reserve unter', '%'),
            f('gewicht.warnKg', 'Hinweis Teilung ab', 'kg/Stk'), f('gewicht.zink', 'Zinkauflage (Gewicht)', '%'),
            f('gewicht.fuellstab.2', 'Füllstab bei TS 2 mm', 'mm²'), f('gewicht.fuellstab.3', 'Füllstab bei TS 3 mm', 'mm²'), f('gewicht.fuellstab.4', 'Füllstab bei TS 4–5 mm', 'mm²')),
          h('div', { class: 'hint' }, 'Statik-Tabellen fest im Programm: ', STATIK.quelle, ' (begehbar FP 200×200, befahrbar Fahrzeuge und Gabelstapler). Gewichte werden aus Stahlquerschnitten gerechnet und sind nur ca.-Werte.')),
        h('section', { class: 'card' },
          h('div', { class: 'card-h' }, 'Kopf und Fuß im PDF'),
          h('div', { class: 'form2' }, f('fusszeile', 'Fußzeile', '', true))),
        h('section', { class: 'card' },
          h('div', { class: 'card-h row' }, 'Updates', h('span', { class: 'mut mono' }, 'RostKalkIntern ' + (upd?.current || this.state.version || ''))),
          h('div', { class: 'mut' }, busy || (!upd ? '' : upd.pending ? 'Auftrag ist unterwegs …' : !upd.installed ? 'Der Update-Dienst ist auf diesem Server noch nicht eingerichtet (siehe INSTALL.md).' : (upd.message || '') + (upd.time ? ' · ' + upd.time : ''))),
          upd?.notes?.length ? h('ul', null, upd.notes.map((n) => h('li', null, n))) : null,
          h('div', { class: 'row' }, h('button', { class: 'btn sec', onClick: () => this.upd('check') }, 'Nach Updates suchen'),
            upd?.newer ? h('button', { class: 'btn pri', onClick: () => this.upd('update') }, 'Auf ' + upd.available + ' aktualisieren') : null))));
  }
}
render(h(Einst), document.getElementById('app'));
