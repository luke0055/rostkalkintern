// RostKalkIntern – Oberfläche der Kalkulation (Preact ohne Build-Schritt)
import { h, render, Component } from './vendor/preact.mjs';
import { ladeEinstellungen, kopf } from './common.js';
import { zeichnung, belastbarkeit, belastbarkeitText } from './zeichnung.js';
const RK = window.RK;
const { eur, fmtN, tsLabel } = RK;

const leerePos = (S) => ({ stk: 1, tl: '', fl: '', mw: '33x33', ts: '30x3', gs: '', aus: [], antritt: '', lw: '', text: '' });
const leer = (S) => ({ kunde: '', projekt: '', bearbeiter: localStorage.getItem('rk-bearbeiter') || '', bemerkung: '',
  last: 'beg15', auflager: '', mitEk: true, positionen: [leerePos(S)] });

const STATUS = {
  ok: ['ok', '✓ trägt'], grenz: ['grenz', '⚠ Grenzfall'], nein: ['nein', '✗ trägt nicht'], pruefen: ['pruefen', '? prüfen'], keine: ['keine', '– keine Prüfung'],
};

class App extends Component {
  constructor() {
    super();
    this.state = { sel: 0, S: null, k: null, nr: null, gespeichert: '', nrEingabe: '', msg: '', fehler: '', version: '' };
  }
  async componentDidMount() {
    const { S, version } = await ladeEinstellungen();
    const nr = Number(new URLSearchParams(location.search).get('nr')) || null;
    let k = null;
    if (!nr) { try { k = JSON.parse(localStorage.getItem('rk-entwurf') || 'null'); } catch {} }
    this.setState({ S, version, k: k || leer(S) }, () => { if (nr) this.laden(nr); });
    window.addEventListener('beforeunload', (e) => { if (this.ungespeichert()) { e.preventDefault(); e.returnValue = ''; } });
  }
  ungespeichert() { const { k, gespeichert } = this.state; return k && JSON.stringify(k) !== gespeichert && JSON.stringify(k) !== JSON.stringify(leer(this.state.S)); }
  set(patch) {
    const k = { ...this.state.k, ...patch };
    localStorage.setItem('rk-entwurf', JSON.stringify(k));
    if (patch.bearbeiter != null) localStorage.setItem('rk-bearbeiter', patch.bearbeiter);
    this.setState({ k, msg: '' });
  }
  setPos(i, patch) { const positionen = this.state.k.positionen.slice(); positionen[i] = { ...positionen[i], ...patch }; this.set({ positionen }); }
  setMw(i, mw) {
    const p = this.state.k.positionen[i]; const S = this.state.S;
    let ts = p.ts;
    if (S.preise[ts]?.[mw] == null) {   // Tragstab in dieser Masche nicht lieferbar → gleich hohen oder nächsten nehmen
      const liste = RK.tsListe(mw, S).sort((a, b) => RK.parseTS(a).h - RK.parseTS(b).h || RK.parseTS(a).t - RK.parseTS(b).t);
      ts = liste.find((x) => RK.parseTS(x).h >= RK.parseTS(p.ts).h) || liste[liste.length - 1];
    }
    this.setPos(i, { mw, ts });
  }
  neu() {
    if (this.ungespeichert() && !confirm('Die aktuelle Kalkulation ist nicht gespeichert. Trotzdem neu beginnen?')) return;
    const k = leer(this.state.S);
    localStorage.removeItem('rk-entwurf');
    history.replaceState(null, '', '/');
    this.setState({ k, sel: 0, nr: null, gespeichert: JSON.stringify(k), msg: '', fehler: '', nrEingabe: '' });
  }
  async laden(nr) {
    nr = Number(nr);
    if (!nr) return;
    if (nr !== this.state.nr && this.ungespeichert() && !confirm('Die aktuelle Kalkulation ist nicht gespeichert. Trotzdem Nr. ' + nr + ' laden?')) return;
    const r = await fetch('/api/kalk/' + nr);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return this.setState({ fehler: j.error || 'Nicht gefunden', msg: '' });
    const k = { ...leer(this.state.S), ...j.zustand };
    localStorage.setItem('rk-entwurf', JSON.stringify(k));
    history.replaceState(null, '', '/?nr=' + nr);
    this.setState({ k, sel: 0, nr, gespeichert: JSON.stringify(k), nrEingabe: '', fehler: '', msg: 'Nr. ' + nr + ' geladen' });
  }
  async speichern(alsNeu) {
    const { k, S } = this.state;
    const r = RK.kalk(k, S);
    const body = { zustand: k, info: { kunde: k.kunde, projekt: k.projekt, positionen: k.positionen.length, stk: r.stk, vk: r.vk, ek: r.ek, kg: r.kg,
      achtung: r.pos.filter((x) => x.statik.status === 'grenz' || x.statik.status === 'nein').length } };
    const neu = alsNeu || !this.state.nr;
    const res = await fetch(neu ? '/api/kalk' : '/api/kalk/' + this.state.nr, { method: neu ? 'POST' : 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) return this.setState({ fehler: j.error || 'Speichern fehlgeschlagen' });
    history.replaceState(null, '', '/?nr=' + j.nr);
    this.setState({ nr: j.nr, gespeichert: JSON.stringify(k), fehler: '', msg: (neu ? 'Gespeichert als Nr. ' : 'Nr. ') + j.nr + (neu ? '' : ' aktualisiert') });
  }

  render() {
    const { S, k, nr, msg, fehler } = this.state;
    if (!S || !k) return h('div', { class: 'laden' }, 'Lädt …');
    const r = RK.kalk(k, S);
    const sel = Math.min(this.state.sel || 0, k.positionen.length - 1);
    const x = r.pos[sel];
    const dirty = this.ungespeichert();
    const warn = (y) => y.statik.status === 'grenz' || y.statik.status === 'nein';
    return h('div', { class: 'app kalk' },
      kopf('kalk', [
        h('span', { class: 'nr-anz' + (nr ? '' : ' leer') }, nr ? 'Nr. ' + nr : 'neu', dirty && nr ? h('span', { class: 'dirty', title: 'Geändert, noch nicht gespeichert' }, ' ●') : null),
        h('input', { class: 'nrin', placeholder: 'Nr.', inputMode: 'numeric', value: this.state.nrEingabe,
          onInput: (e) => this.setState({ nrEingabe: e.target.value.replace(/\D/g, '') }), onKeyDown: (e) => e.key === 'Enter' && this.laden(this.state.nrEingabe) }),
        h('button', { class: 'btn sec', onClick: () => this.laden(this.state.nrEingabe), disabled: !this.state.nrEingabe }, 'Laden'),
        h('button', { class: 'btn pri', onClick: () => this.neu() }, '+ Neue Kalkulation'),
      ]),
      h('div', { class: 'layout' },
        h('aside', { class: 'side' },
          h('div', { class: 'side-scroll' }, this.belastung(k, S), this.eingabe(k.positionen[sel], sel, x, k, S)),
          h('div', { class: 'side-fuss' },
            (msg || fehler) ? h('div', { class: 'meldung' + (fehler ? ' err' : '') }, fehler || msg) : null,
            h('div', { class: 'row2' },
              h('button', { class: 'btn pri gross', onClick: () => this.speichern(false) }, nr ? 'Nr. ' + nr + ' speichern' : 'Kalkulation speichern'),
              nr ? h('button', { class: 'btn sec', onClick: () => this.speichern(true), title: 'Als neue Nummer speichern' }, 'Als neue') : null))),
        h('main', { class: 'haupt' },
          this.anfrage(k, S),
          h('div', { class: 'leiste' },
            h('div', { class: 'tabs' },
              r.pos.map((y, i) => h('button', { class: 'tab' + (i === sel ? ' akt' : ''), onClick: () => this.setState({ sel: i }) },
                warn(y) ? h('span', { class: 'tab-w ' + y.statik.status }, y.statik.status === 'nein' ? '✗' : '⚠') : null,
                'Pos. ' + (i + 1), h('span', { class: 'tab-sub' }, (RK.num(y.pos.stk) || 0) + ' × ' + (RK.num(y.pos.tl) || '–') + ' × ' + (RK.num(y.pos.fl) || '–')))),
              h('button', { class: 'tab add', onClick: () => { const l = k.positionen.at(-1) || {}; this.set({ positionen: [...k.positionen, { ...leerePos(S), mw: l.mw || '33x33', ts: l.ts || '30x3', gs: l.gs || '' }] }); this.setState({ sel: k.positionen.length }); } }, '+ Position')),
            h('div', { class: 'leiste-r' },
              h('button', { class: 'btn sec', onClick: () => { const ps = k.positionen.slice(); ps.splice(sel + 1, 0, structuredClone(ps[sel])); this.set({ positionen: ps }); this.setState({ sel: sel + 1 }); } }, 'Kopieren'),
              k.positionen.length > 1 ? h('button', { class: 'btn sec', onClick: () => { this.set({ positionen: k.positionen.filter((_, j) => j !== sel) }); this.setState({ sel: Math.max(0, sel - 1) }); } }, 'Löschen') : null,
              h('button', { class: 'btn sec', onClick: () => window.print(), title: 'Drucken oder „Als PDF sichern“' }, 'PDF exportieren'))),
          warn(x) ? this.achtung(x) : null,
          h('section', { class: 'card zg-card' },
            h('div', { class: 'zg-kopf' }, h('span', null, 'DRAUFSICHT · MASSE IN MM'), h('span', null, x.pos.text || '')),
            zeichnung(x.pos, x.statik, { w: 820, h: 440 })),
          h('div', { class: 'zwei' },
            h('section', { class: 'card' }, h('div', { class: 'card-h' }, 'Was hält der Rost?'), belastbarkeit(x.pos, k, S) || h('div', { class: 'mut' }, 'Maße eingeben.')),
            this.preisKarte(x, S)),
          this.uebersicht(r, k, S, sel))),
      this.druck(r, k, S, r.pos.filter(warn)));
  }

  anfrage(k) {
    const inp = (key, label, ph, cls) => h('label', { class: cls || '' }, label, h('input', { value: k[key], placeholder: ph || '', onInput: (e) => this.set({ [key]: e.target.value }) }));
    return h('section', { class: 'card anfrage' },
      h('div', { class: 'anfrage-h' }, 'Anfrage', h('span', null, 'gilt für die ganze Kalkulation')),
      inp('kunde', 'Kunde', 'Firma / Name'), inp('projekt', 'Projekt', 'z. B. Mail vom …'), inp('bearbeiter', 'Bearbeiter'), inp('bemerkung', 'Bemerkung', '', 'breit'));
  }

  belastung(k, S) {
    const L = RK.last(k.last);
    const gruppe = k.last === 'keine' ? 'keine' : L.art === 'beg' ? k.last : k.last.startsWith('st') ? 'st' : 'fz';
    const kachel = (id, titel, sub, wert) => h('button', { class: 'kachel' + (gruppe === id ? ' akt' : ''), onClick: () => this.set({ last: wert }) }, h('b', null, titel), h('span', null, sub));
    return h('section', { class: 'sek' }, h('div', { class: 'sek-h' }, 'Belastung'),
      h('div', { class: 'kacheln' },
        kachel('beg15', 'Begehbar', 'Betrieb · 1,5 kN', 'beg15'),
        kachel('beg20', 'Begehbar', 'Publikum · 2,0 kN', 'beg20'),
        kachel('fz', 'Befahrbar', 'PKW bis SLW 60', gruppe === 'fz' ? k.last : 'fz0'),
        kachel('st', 'Stapler', '2,5 bis 19 t', gruppe === 'st' ? k.last : 'st0')),
      gruppe === 'fz' || gruppe === 'st' ? h('select', { value: k.last, onChange: (e) => this.set({ last: e.target.value }) },
        RK.LASTEN.filter((l) => l.id.startsWith(gruppe)).map((l) => h('option', { value: l.id }, l.row.name))) : null,
      h('label', null, 'Auflagerbreite je Seite',
        h('div', { class: 'einh' }, h('input', { value: k.auflager, inputMode: 'numeric', placeholder: '= Rosthöhe, mind. ' + S.auflagerMin, onInput: (e) => this.set({ auflager: e.target.value.replace(/[^\d]/g, '') }) }), h('span', null, 'mm'))),
      h('div', { class: 'hint' }, 'Stützweite = lichte Weite zwischen den Auflagern. Geprüft wird zusätzlich mit ', S.auflagerMin, ' mm Auflager.',
        k.last !== 'keine' ? [' ', h('button', { class: 'link', onClick: () => this.set({ last: 'keine' }) }, 'ohne Statik rechnen')] : null));
  }

  eingabe(p, i, x, k, S) {
    const st = x.statik;
    const num = (key, label, ph) => h('label', null, label, h('input', { value: p[key], inputMode: 'decimal', placeholder: ph || '', onInput: (e) => this.setPos(i, { [key]: e.target.value.replace(/[^\d.,]/g, '') }) }));
    const tsOpts = Object.keys(S.preise).filter((ts) => S.preise[ts][p.mw] != null);
    const vs = RK.vorschlag(p, k, S, false);
    const ausList = p.aus || [];
    const setAus = (j, patch) => { const aus = ausList.slice(); aus[j] = { ...aus[j], ...patch }; this.setPos(i, { aus }); };
    const seg = (werte, akt, fn) => h('div', { class: 'seg' }, werte.map(([v, t]) => h('button', { class: v === akt ? 'akt' : '', onClick: () => fn(v) }, t)));
    return h('section', { class: 'sek' },
      h('div', { class: 'sek-h' }, 'Position ' + (i + 1), h('span', { class: 'mut' }, ' von ' + k.positionen.length)),
      h('input', { value: p.text, placeholder: 'Bezeichnung (optional)', onInput: (e) => this.setPos(i, { text: e.target.value }) }),
      h('div', { class: 'f3' }, num('stk', 'Stück'), num('tl', 'Tragstablänge', 'mm'), num('fl', 'Füllstablänge', 'mm')),
      h('div', { class: 'hint' }, 'Tragstablänge = Spannrichtung (von Auflager zu Auflager).'),
      h('div', { class: 'lbl' }, 'Masche Tragstab × Füllstab'),
      seg(S.mws.map((m) => [m, m.replace('x', '×')]), p.mw, (m) => this.setMw(i, m)),
      h('label', null, 'Tragstab (Höhe/Dicke)', h('select', { value: p.ts, onChange: (e) => this.setPos(i, { ts: e.target.value }) },
        tsOpts.map((ts) => { const z = RK.statik({ ...p, ts }, k, S).status;
          return h('option', { value: ts }, (z === 'ok' ? '✓ ' : z === 'grenz' ? '⚠ ' : z === 'nein' ? '✗ ' : '') + tsLabel(ts) + '  ·  ' + fmtN(S.preise[ts][p.mw], 2) + ' €/m²'); }))),
      vs && vs !== p.ts ? h('button', { class: 'link klein', onClick: () => this.setPos(i, { ts: vs }) }, 'Günstigster passender: ' + tsLabel(vs) + ' (' + fmtN(S.preise[vs][p.mw], 2) + ' €/m²) übernehmen') : null,
      h('div', { class: 'lbl' }, 'Gleitschutz'),
      seg([['', 'ohne'], ['R11', 'R11 +' + S.gleitschutz.R11 + ' %'], ['R12', 'R12 +' + S.gleitschutz.R12 + ' %']], p.gs, (v) => this.setPos(i, { gs: v })),
      h('div', { class: 'lbl' }, 'Aussparungen'),
      ausList.map((a, j) => h('div', { class: 'aus-row' },
        h('select', { value: a.art, onChange: (e) => setAus(j, { art: e.target.value }) }, h('option', { value: 'innen' }, 'innen'), h('option', { value: 'rand' }, 'Rand')),
        h('input', { value: a.b, placeholder: 'Breite', inputMode: 'numeric', onInput: (e) => setAus(j, { b: e.target.value.replace(/\D/g, '') }) }), h('span', null, '×'),
        h('input', { value: a.h, placeholder: a.art === 'rand' ? 'Tiefe' : 'Höhe', inputMode: 'numeric', onInput: (e) => setAus(j, { h: e.target.value.replace(/\D/g, '') }) }),
        h('input', { value: a.anz, placeholder: 'Anz.', class: 'anz', title: 'Anzahl je Rost', inputMode: 'numeric', onInput: (e) => setAus(j, { anz: e.target.value.replace(/\D/g, '') }) }), h('span', null, 'Stk'),
        h('button', { class: 'icon', onClick: () => this.setPos(i, { aus: ausList.filter((_, q) => q !== j) }) }, '×'))),
      h('button', { class: 'link klein', onClick: () => this.setPos(i, { aus: [...ausList, { art: 'innen', b: '', h: '', anz: 1 }] }) }, '+ Aussparung'),
      h('div', { class: 'f2' }, num('antritt', 'Antrittskante lfm/Stk', '0'),
        h('label', null, 'Lichte Weite direkt', h('input', { value: p.lw, placeholder: 'berechnet ' + (st.lw > 0 ? st.lw : '–'), inputMode: 'numeric', onInput: (e) => this.setPos(i, { lw: e.target.value.replace(/\D/g, '') }) }))));
  }

  preisKarte(x, S) {
    const p = x.pos, pr = x.preis;
    if (pr.fehler) return h('section', { class: 'card' }, h('div', { class: 'card-h' }, 'Preis'), h('div', { class: 'preis-err' }, pr.fehler));
    const z = (a, b, cls) => h('div', { class: 'pz ' + (cls || '') }, h('span', null, a), h('span', null, b));
    return h('section', { class: 'card' },
      h('div', { class: 'card-h' }, 'Preis Position ' + (x.i + 1)),
      z(fmtN(pr.flaeche, 3) + ' m² × ' + fmtN(pr.m2, 2) + ' €/m²', eur(pr.grund)),
      pr.zu ? z('Zuschläge ' + [pr.miP ? 'Mindergröße ' + pr.miP + ' %' : '', pr.gsP ? p.gs + ' ' + pr.gsP + ' %' : ''].filter(Boolean).join(' + '), eur(pr.zu)) : null,
      pr.aus.map((a) => z(a.anz + ' × Aussparung ' + fmtN(a.len, 2) + ' lfm', eur(a.summe))),
      pr.antritt ? z('Antrittskante', eur(pr.antritt)) : null,
      pr.mindest ? z('Mindestpreis greift' + (S.mindestRegel === 'alt' ? ' (+ Aussp./Antritt)' : ''), eur(pr.minP), 'warn') : null,
      z('EK je Stück', eur(pr.ek), 'trenn'),
      z('VK je Stück (' + S.db + ' % DB)', eur(pr.vk), 'fett'),
      z(pr.stk + ' Stück', eur(pr.vkGes), 'gross'),
      z('Gewicht', 'ca. ' + fmtN(pr.kg, 1) + ' kg/Stk' + (pr.kg > S.gewicht.warnKg ? ' – Teilung prüfen' : ''), pr.kg > S.gewicht.warnKg ? 'warn mut' : 'mut'));
  }

  uebersicht(r, k, S, sel) {
    const db = r.vk - r.ek;
    const [cls] = ['x'];
    return h('section', { class: 'card' },
      h('div', { class: 'card-h row' }, 'Übersicht aller Positionen',
        h('div', { class: 'row' },
          h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: k.mitEk, onChange: (e) => this.set({ mitEk: e.target.checked }) }), 'EK im PDF'),
          h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: k.mitZg !== false, onChange: (e) => this.set({ mitZg: e.target.checked }) }), 'Zeichnungen im PDF'))),
      h('table', { class: 'ueb' },
        h('thead', null, h('tr', null, ['Pos.', 'Stk', 'Maß TS × FS', 'Masche', 'Tragstab', 'Statik', 'kg/Stk', 'VK/Stk', 'VK gesamt'].map((t, i) => h('th', { class: i >= 6 ? 'r' : '' }, t)))),
        h('tbody', null, r.pos.map((y) => h('tr', { class: y.i === sel ? 'akt' : '', onClick: () => this.setState({ sel: y.i }) },
          h('td', null, y.i + 1), h('td', null, y.preis.stk ?? y.pos.stk), h('td', null, fmtN(RK.num(y.pos.tl)) + ' × ' + fmtN(RK.num(y.pos.fl))),
          h('td', null, y.pos.mw.replace('x', '×')), h('td', null, tsLabel(y.pos.ts) + (y.pos.gs ? ' ' + y.pos.gs : '')),
          h('td', { class: 'st-' + y.statik.status }, STATUS[y.statik.status][1]),
          h('td', { class: 'r' }, y.preis.fehler ? '' : fmtN(y.preis.kg, 1)), h('td', { class: 'r' }, y.preis.fehler ? '–' : eur(y.preis.vk)), h('td', { class: 'r' }, y.preis.fehler ? '–' : eur(y.preis.vkGes)))))),
      h('div', { class: 'summen' },
        h('div', null, h('span', null, 'Verpackung'), h('b', null, eur(r.verpVk))),
        h('div', null, h('span', null, 'EK gesamt'), h('b', null, eur(r.ek))),
        h('div', null, h('span', null, 'DB'), h('b', null, eur(RK.r2(db)) + ' · ' + fmtN(r.vk ? (db / r.vk) * 100 : 0, 1) + ' %')),
        h('div', null, h('span', null, 'Gewicht'), h('b', null, r.stk + ' Stk · ca. ' + fmtN(r.kg, 0) + ' kg')),
        h('div', { class: 'gesamt' }, h('span', null, 'Gesamt VK netto'), h('b', null, eur(r.vk)))),
      h('div', { class: 'hint' }, 'Pressrost feuerverzinkt, S235 · Preisliste ab ', S.preisDatum, ' · Statik: ', window.RK_DATEN.STATIK.quelle, '.'));
  }

  achtung(x) {
    const p = x.pos, st = x.statik, pr = x.preis;
    const titel = 'Pos. ' + (x.i + 1) + ': ' + (p.text ? p.text + ', ' : '') + fmtN(RK.num(p.tl)) + ' × ' + fmtN(RK.num(p.fl)) + ' mm, ' + tsLabel(p.ts);
    if (st.status === 'nein') {
      return h('div', { class: 'achtung nein' },
        h('div', { class: 'achtung-t' }, '✗ Trägt nicht – ', titel),
        h('div', null, st.a.text, '.'),
        x.varianteA ? h('div', null, 'Günstigster passender Tragstab: ', h('b', null, tsLabel(x.varianteA.ts)),
          x.varianteB && x.varianteB.ts !== x.varianteA.ts ? [' (nur bei Annahme Auflager/lichte Weite wie eingegeben). Sicher auch bei ungünstiger Annahme: ', h('b', null, tsLabel(x.varianteB.ts))] : null, '.') :
          x.varianteB ? h('div', null, 'Passender Tragstab: ', h('b', null, tsLabel(x.varianteB.ts)), '.') : h('div', null, 'Kein Tragstab dieser Masche aus der Preisliste trägt → Lieferant (Schwerlastrost) anfragen.'),
        h('div', { class: 'achtung-btns' },
          x.varianteA ? h('button', { class: 'btn sec', onClick: () => this.setPos(x.i, { ts: x.varianteA.ts }) }, tsLabel(x.varianteA.ts) + ' übernehmen') : null,
          x.varianteB ? h('button', { class: 'btn sec', onClick: () => this.setPos(x.i, { ts: x.varianteB.ts }) }, tsLabel(x.varianteB.ts) + ' übernehmen (sicher)') : null));
    }
    const grund = [...st.gruende];
    if (st.a.knapp) grund.push('FP nur knapp über dem Kriterium (Reserve < ' + this.state.S.grenzReserve + ' %)');
    if (st.a.ueber) grund.push('Wert nur Überschlag (andere Tragstabteilung)');
    return h('div', { class: 'achtung' },
      h('div', { class: 'achtung-kopf' },
        h('div', null,
          h('div', { class: 'achtung-t' }, '⚠ Grenzfall – vor Angebot klären'),
          h('div', null, h('b', null, 'A: ' + tsLabel(p.ts)), ' trägt nur bei lichter Weite ', st.lw, ' mm',
            x.varianteB ? [' · ', h('b', null, 'B: ' + tsLabel(x.varianteB.ts)), ' trägt auch bei ', st.lwU, ' mm, ',
              x.varianteB.mehr == null ? '' : x.varianteB.mehr === 0 ? h('b', null, 'gleicher Preis') : h('b', null, (x.varianteB.mehr > 0 ? '+' : '') + eur(x.varianteB.mehr) + ' VK'),
              RK.parseTS(x.varianteB.ts).h !== RK.parseTS(p.ts).h ? ', Bauhöhe ' + RK.parseTS(x.varianteB.ts).h + ' statt ' + RK.parseTS(p.ts).h : '', ' → Empfehlung B'] : [' · ungünstig: ', st.b.text])),
        x.varianteB ? h('button', { class: 'btn sec', onClick: () => this.setPos(x.i, { ts: x.varianteB.ts }) }, 'B übernehmen') : null),
      h('details', null, h('summary', null, 'Warum und was klären?'),
        h('ul', null,
          h('li', null, 'A: ', st.a.text, '.'),
          grund.length ? h('li', null, 'Warum: ', grund.join('; '), '.') : null,
          h('li', null, 'Mit Kunde klären: lichte Weite und Auflagerbreite, Rostmaß oder Lichtmaß der Zarge, Belastung.'))));
  }

  druck(r, k, S, achtung) {
    const heute = new Date().toLocaleDateString('de-AT');
    const mitEk = k.mitEk;
    const L = RK.last(k.last);
    const zeilen = [];
    r.pos.forEach((x) => {
      const p = x.pos, pr = x.preis, st = x.statik;
      const zeile = (ts, prx, label, stern) => h('tr', { class: stern ? 'emp' : '' },
        h('td', null, (x.i + 1) + (label ? ' ' + label : '') + (stern ? ' ★' : '')),
        h('td', null, prx.stk ?? p.stk),
        h('td', null, fmtN(RK.num(p.tl)) + ' × ' + fmtN(RK.num(p.fl)), p.text ? h('div', { class: 'klein' }, p.text) : null),
        h('td', null, p.mw.replace('x', '×')), h('td', null, tsLabel(ts) + (p.gs ? ' ' + p.gs : '')),
        h('td', { class: 'r' }, prx.fehler ? '' : fmtN(prx.kg, 1)),
        mitEk ? h('td', { class: 'r' }, prx.fehler ? '' : eur(prx.ek)) : null,
        h('td', { class: 'r' }, prx.fehler ? prx.fehler : eur(prx.vk)),
        h('td', { class: 'r' }, prx.fehler ? '' : eur(prx.vkGes)));
      const hatB = x.varianteB && x.statik.status === 'grenz';
      zeilen.push(zeile(p.ts, pr, hatB ? 'A' : '', false));
      if (hatB) zeilen.push(zeile(x.varianteB.ts, x.varianteB.preis, 'B', true));
      const det = [];
      if (!pr.fehler) {
        det.push(fmtN(pr.flaeche, 3) + ' m² × ' + fmtN(pr.m2, 2) + ' €/m² = ' + eur(pr.grund));
        if (pr.zu) det.push('Zuschläge ' + [pr.miP ? 'Mindergröße ' + pr.miP + ' %' : '', pr.gsP ? p.gs + ' ' + pr.gsP + ' %' : ''].filter(Boolean).join(' + ') + ' = ' + eur(pr.zu));
        pr.aus.forEach((a) => det.push(a.anz + ' × Aussparung ' + fmtN(a.len, 2) + ' lfm à ' + eur(a.je)));
        if (pr.antritt) det.push('Antrittskante ' + eur(pr.antritt));
        if (pr.mindest) det.push('Mindestpreis ' + eur(pr.minP) + (S.mindestRegel === 'alt' ? ' + Aussparungen/Antritt' : ''));
      }
      if (st.status !== 'keine') det.push('Statik: lichte Weite ' + st.lw + ' mm, ' + st.a.text);
      zeilen.push(h('tr', { class: 'det' }, h('td', null), h('td', { colSpan: mitEk ? 8 : 7 }, det.join(' · '))));
    });
    const css = (t) => '"' + String(t).replace(/[\\"]/g, '\\$&').replace(/[\n\r]/g, ' ') + '"';
    return h('div', { class: 'druck' },
      h('style', null, '@page { @bottom-left { content: ' + css(S.fusszeile) + '; font: 7.5pt "Instrument Sans", Helvetica, sans-serif; color: black; }'
        + ' @bottom-right { content: "Seite " counter(page) " / " counter(pages); font: 7.5pt "Instrument Sans", Helvetica, sans-serif; color: black; } }'),
      h('div', { class: 'd-kopf' },
        h('div', null, h('div', { class: 'd-titel' }, 'Gitterrost-Kalkulation' + (this.state.nr ? ' Nr. ' + this.state.nr : '')),
          h('div', null, [k.kunde, k.projekt].filter(Boolean).join(' · ') || '–')),
        h('div', { class: 'd-rechts' }, h('div', null, 'Datum ', heute, k.bearbeiter ? ' · ' + k.bearbeiter : ''),
          h('div', null, 'Preisbasis ', S.preisDatum, ' · Marge ', S.db, ' % DB'), h('div', null, 'Belastung: ', L.name))),
      achtung.length ? h('div', { class: 'd-achtung' },
        h('div', { class: 'd-achtung-t' }, '⚠ ACHTUNG – vor Angebot klären'),
        achtung.map((x) => h('div', null, h('b', null, 'Pos. ' + (x.i + 1) + ': '),
          x.statik.status === 'nein' ? ['trägt nicht (', x.statik.a.text, ')', x.varianteB ? ['; passend: ', h('b', null, tsLabel(x.varianteB.ts))] : ''] :
            ['Variante A ', h('b', null, tsLabel(x.pos.ts)), ' nur bei lichter Weite ', x.statik.lw, ' mm; ',
              x.varianteB ? ['Variante B ', h('b', null, tsLabel(x.varianteB.ts)), ' auch bei ', x.statik.lwU, ' mm, Mehrpreis ', h('b', null, x.varianteB.mehr ? eur(x.varianteB.mehr) : 'keiner'), '. ', h('b', null, 'Empfehlung: B.')] : 'ungünstige Annahme prüfen.']))) : null,
      h('table', { class: 'd-tab' },
        h('thead', null, h('tr', null, h('th', null, 'Pos'), h('th', null, 'Stk'), h('th', null, 'Maß TS × FS mm'), h('th', null, 'MW'), h('th', null, 'Tragstab'),
          h('th', { class: 'r' }, 'kg/Stk'), mitEk ? h('th', { class: 'r' }, 'EK/Stk') : null, h('th', { class: 'r' }, 'VK/Stk'), h('th', { class: 'r' }, 'VK gesamt'))),
        h('tbody', null, zeilen,
          h('tr', { class: 'det' }, h('td', null), h('td', { colSpan: mitEk ? 7 : 6 }, 'Verpackung (Pauschale je Auftrag)'), h('td', { class: 'r' }, eur(r.verpVk))),
          h('tr', { class: 'summe' }, h('td', { colSpan: mitEk ? 8 : 7 }, 'Gesamt VK netto' + (achtung.some((x) => x.varianteB && x.statik.status === 'grenz') ? ' (mit Variante A)' : '') + (mitEk ? ' · EK ' + eur(r.ek) + ' · DB ' + eur(RK.r2(r.vk - r.ek)) : '') + ' · ca. ' + fmtN(r.kg, 0) + ' kg'),
            h('td', { class: 'r' }, eur(r.vk))))),
      k.mitZg !== false ? h('div', { class: 'd-zg' }, r.pos.filter((x) => RK.num(x.pos.tl) > 0 && RK.num(x.pos.fl) > 0).map((x) =>
        h('div', null, h('div', { class: 'd-zg-t' }, 'Pos. ' + (x.i + 1) + (x.pos.text ? ' – ' + x.pos.text : '') + ' · ' + (x.preis.stk ?? x.pos.stk) + ' Stk'), zeichnung(x.pos, x.statik, { w: 440, h: 270 }), h('div', { class: 'd-tf' }, belastbarkeitText(x.pos, k, S))))) : null,
      k.bemerkung ? h('div', { class: 'd-abs' }, h('b', null, 'Bemerkung: '), k.bemerkung) : null,
      h('div', { class: 'd-abs' }, h('b', null, 'Hinweise: '), 'Pressrost feuerverzinkt, S235. Statik nach ', window.RK_DATEN.STATIK.quelle,
        '; Stützweite = lichte Weite, Auflager = Rosthöhe (mind. ', S.auflagerMin, ' mm) sofern nicht angegeben. Gewichte gerechnet (ca.).'),
      null);
  }
}

render(h(App), document.getElementById('app'));
