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
    this.state = { S: null, k: null, nr: null, gespeichert: '', nrEingabe: '', msg: '', fehler: '', version: '' };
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
    this.setState({ k, nr: null, gespeichert: JSON.stringify(k), msg: '', fehler: '', nrEingabe: '' });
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
    this.setState({ k, nr, gespeichert: JSON.stringify(k), nrEingabe: '', fehler: '', msg: 'Nr. ' + nr + ' geladen' });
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
    const achtung = r.pos.filter((x) => x.statik.status === 'grenz' || x.statik.status === 'nein');
    const dirty = this.ungespeichert();
    return h('div', { class: 'app' },
      kopf('kalk', [
        h('div', { class: 'nrbox' },
          h('span', { class: 'nrlabel' }, 'Nr.'),
          h('span', { class: 'nr' + (nr ? '' : ' leer') }, nr || 'neu'),
          dirty && nr ? h('span', { class: 'dirty', title: 'Geändert, noch nicht gespeichert' }, '●') : null,
          h('input', { class: 'nrin', placeholder: 'Nr. laden', inputMode: 'numeric', value: this.state.nrEingabe,
            onInput: (e) => this.setState({ nrEingabe: e.target.value.replace(/\D/g, '') }), onKeyDown: (e) => e.key === 'Enter' && this.laden(this.state.nrEingabe) }),
          h('button', { class: 'btn sec', onClick: () => this.laden(this.state.nrEingabe), disabled: !this.state.nrEingabe }, 'Laden')),
        h('button', { class: 'btn sec', onClick: () => this.neu() }, 'Neue Kalkulation'),
        nr ? h('button', { class: 'btn sec', onClick: () => this.speichern(true), title: 'Als neue Nummer speichern' }, 'Als neue speichern') : null,
        h('button', { class: 'btn pri', onClick: () => this.speichern(false) }, nr ? 'Speichern' : 'Speichern'),
        h('button', { class: 'btn sec', onClick: () => window.print(), title: 'Drucken oder „Als PDF sichern“' }, 'PDF'),
      ]),
      (msg || fehler) ? h('div', { class: 'meldung' + (fehler ? ' err' : '') }, fehler || msg) : null,
      h('div', { class: 'grid' },
        h('main', null,
          this.projekt(k),
          achtung.length ? h('section', { class: 'achtung-liste' }, achtung.map((x) => this.achtung(x))) : null,
          k.positionen.map((p, i) => this.position(p, i, r.pos[i])),
          h('button', { class: 'btn add', onClick: () => this.set({ positionen: [...k.positionen, { ...leerePos(S), mw: k.positionen.at(-1)?.mw || '33x33', ts: k.positionen.at(-1)?.ts || '30x3', gs: k.positionen.at(-1)?.gs || '' }] }) }, '+ Position')),
        this.summe(r, k, S)),
      this.druck(r, k, S, achtung));
  }

  projekt(k) {
    const S = this.state.S;
    const inp = (key, label, ph, wide) => h('label', { class: wide ? 'wide' : '' }, label, h('input', { value: k[key], placeholder: ph || '', onInput: (e) => this.set({ [key]: e.target.value }) }));
    return h('section', { class: 'card' },
      h('div', { class: 'card-h' }, 'Anfrage und Belastung'),
      h('div', { class: 'form4' },
        inp('kunde', 'Kunde', 'Firma / Name'),
        inp('projekt', 'Projekt / Anfrage', 'z. B. Mail vom …'),
        inp('bearbeiter', 'Bearbeiter', ''),
        h('label', null, 'Belastung',
          h('select', { value: k.last, onChange: (e) => this.set({ last: e.target.value }) },
            h('optgroup', { label: 'Allgemein' }, RK.LASTEN.filter((l) => l.art !== 'fahr').map((l) => h('option', { value: l.id }, l.name))),
            h('optgroup', { label: 'Fahrzeuge (Meiser, Schwingbeiwert 1,4)' }, RK.LASTEN.filter((l) => l.id.startsWith('fz')).map((l) => h('option', { value: l.id }, l.name.replace('Befahrbar: ', '')))),
            h('optgroup', { label: 'Gabelstapler (Gesamtlast · Raddruck)' }, RK.LASTEN.filter((l) => l.id.startsWith('st')).map((l) => h('option', { value: l.id }, l.name))))),
        h('label', null, 'Auflagerbreite je Seite (mm)',
          h('input', { value: k.auflager, inputMode: 'numeric', placeholder: '= Rosthöhe, mind. ' + S.auflagerMin, onInput: (e) => this.set({ auflager: e.target.value.replace(/[^\d]/g, '') }) })),
        inp('bemerkung', 'Bemerkung', '', true)),
      h('div', { class: 'hint' }, 'Stützweite = lichte Weite zwischen den Auflagern (Tragstablänge − 2 × Auflager). Ohne Angabe gilt Auflager = Rosthöhe, mind. ',
        S.auflagerMin, ' mm; geprüft wird zusätzlich mit ', S.auflagerMin, ' mm. Befahrbar-Werte nur für Tragstabteilung 33,3.'));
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
      h('div', { class: 'achtung-t' }, '⚠ ACHTUNG – Grenzfall, vor Angebot klären: ', titel),
      h('ul', null,
        h('li', null, h('b', null, 'Variante A: ' + tsLabel(p.ts)), ' – gilt nur wenn die Annahme stimmt (lichte Weite ', st.lw, ' mm', st.aufAnnahme ? ', Auflager ' + st.auf + ' mm' : '', '). ', st.a.text, '.'),
        x.varianteB ? h('li', null, h('b', null, 'Variante B: ' + tsLabel(x.varianteB.ts)), ' – gilt auch bei lichter Weite ', st.lwU, ' mm. Mehrpreis: ',
          x.varianteB.mehr == null ? '–' : x.varianteB.mehr === 0 ? h('b', null, 'gleicher Preis') : h('b', null, (x.varianteB.mehr > 0 ? '+' : '') + eur(x.varianteB.mehr) + ' VK'),
          RK.parseTS(x.varianteB.ts).h !== RK.parseTS(p.ts).h ? ', Bauhöhe ' + RK.parseTS(x.varianteB.ts).h + ' statt ' + RK.parseTS(p.ts).h + ' mm' : '', '.') :
          h('li', null, 'Ungünstige Annahme (lichte Weite ', st.lwU, ' mm): ', st.b.text, '.'),
        grund.length ? h('li', null, 'Warum: ', grund.join('; '), '.') : null,
        h('li', null, h('b', null, 'Empfehlung: ' + (x.varianteB ? 'Variante B' : 'Annahme mit Kunde klären')), x.varianteB ? ', weil sie ohne die unsichere Annahme trägt.' : '.'),
        h('li', null, 'Zu klären mit Kunde: lichte Weite und Auflagerbreite, Rostmaß oder Lichtmaß der Zarge, Belastung.')),
      x.varianteB ? h('div', { class: 'achtung-btns' }, h('button', { class: 'btn sec', onClick: () => this.setPos(x.i, { ts: x.varianteB.ts }) }, 'Variante B (' + tsLabel(x.varianteB.ts) + ') übernehmen')) : null);
  }

  position(p, i, x) {
    const S = this.state.S, k = this.state.k;
    const pr = x.preis, st = x.statik;
    const num = (key, label, ph) => h('label', null, label, h('input', { value: p[key], inputMode: 'decimal', placeholder: ph || '', onInput: (e) => this.setPos(i, { [key]: e.target.value.replace(/[^\d.,]/g, '') }) }));
    const tsOpts = Object.keys(S.preise).filter((ts) => S.preise[ts][p.mw] != null);
    const vs = RK.vorschlag(p, k, S, false);
    const [cls, lab] = STATUS[st.status];
    const ausList = p.aus || [];
    const setAus = (j, patch) => { const aus = ausList.slice(); aus[j] = { ...aus[j], ...patch }; this.setPos(i, { aus }); };
    return h('section', { class: 'card pos' },
      h('div', { class: 'pos-h' },
        h('span', { class: 'posnr' }, 'Pos. ' + (i + 1)),
        h('input', { class: 'postext', value: p.text, placeholder: 'Bezeichnung (optional), z. B. Schachtabdeckung', onInput: (e) => this.setPos(i, { text: e.target.value }) }),
        h('button', { class: 'icon', title: 'Position kopieren', onClick: () => { const ps = k.positionen.slice(); ps.splice(i + 1, 0, structuredClone(p)); this.set({ positionen: ps }); } }, '⧉'),
        k.positionen.length > 1 ? h('button', { class: 'icon', title: 'Position löschen', onClick: () => this.set({ positionen: k.positionen.filter((_, j) => j !== i) }) }, '×') : null),
      h('div', { class: 'pos-body' }, h('div', { class: 'pos-form' },
      h('div', { class: 'form7' },
        num('stk', 'Stück'),
        num('tl', 'Tragstablänge (Spannrichtung) mm'),
        num('fl', 'Füllstablänge mm'),
        h('label', null, 'Masche (TS × FS)', h('select', { value: p.mw, onChange: (e) => this.setMw(i, e.target.value) }, S.mws.map((m) => h('option', { value: m }, m.replace('x', ' × '))))),
        h('label', null, 'Tragstab (Höhe/Dicke)', h('select', { value: p.ts, onChange: (e) => this.setPos(i, { ts: e.target.value }) },
          tsOpts.map((ts) => { const z = RK.statik({ ...p, ts }, k, S).status;
            const m = z === 'ok' ? '✓ ' : z === 'grenz' ? '⚠ ' : z === 'nein' ? '✗ ' : '';
            return h('option', { value: ts }, m + tsLabel(ts) + '  ·  ' + fmtN(S.preise[ts][p.mw], 2) + ' €/m²'); }))),
        h('label', null, 'Gleitschutz', h('select', { value: p.gs, onChange: (e) => this.setPos(i, { gs: e.target.value }) },
          h('option', { value: '' }, 'ohne'), h('option', { value: 'R11' }, 'R11 (Trag- oder Füllstab) +' + S.gleitschutz.R11 + ' %'), h('option', { value: 'R12' }, 'R12 (Trag- und Füllstab) +' + S.gleitschutz.R12 + ' %'))),
        num('antritt', 'Antrittskante lfm/Stk', '0')),
      h('div', { class: 'aus' },
        ausList.map((a, j) => h('div', { class: 'aus-row' },
          h('select', { value: a.art, onChange: (e) => setAus(j, { art: e.target.value }) }, h('option', { value: 'innen' }, 'Innenausschnitt'), h('option', { value: 'rand' }, 'Randausschnitt')),
          h('input', { value: a.b, placeholder: 'Breite', inputMode: 'numeric', onInput: (e) => setAus(j, { b: e.target.value.replace(/\D/g, '') }) }), h('span', null, '×'),
          h('input', { value: a.h, placeholder: a.art === 'rand' ? 'Tiefe' : 'Höhe', inputMode: 'numeric', onInput: (e) => setAus(j, { h: e.target.value.replace(/\D/g, '') }) }), h('span', null, 'mm,'),
          h('input', { value: a.anz, placeholder: 'Anz.', class: 'anz', inputMode: 'numeric', onInput: (e) => setAus(j, { anz: e.target.value.replace(/\D/g, '') }) }), h('span', null, 'je Rost'),
          pr.aus && pr.aus[j] ? h('span', { class: 'mut' }, fmtN(pr.aus[j].len, 2) + ' lfm → ' + eur(pr.aus[j].je) + ' je Ausschnitt') : null,
          h('button', { class: 'icon', onClick: () => this.setPos(i, { aus: ausList.filter((_, q) => q !== j) }) }, '×'))),
        h('div', { class: 'aus-add' },
          h('button', { class: 'link', onClick: () => this.setPos(i, { aus: [...ausList, { art: 'innen', b: '', h: '', anz: 1 }] }) }, '+ Aussparung'),
          h('label', { class: 'inline' }, 'lichte Weite direkt (mm)', h('input', { value: p.lw, placeholder: 'berechnet: ' + (st.lw > 0 ? st.lw : '–'), inputMode: 'numeric', onInput: (e) => this.setPos(i, { lw: e.target.value.replace(/\D/g, '') }) }))))),
        h('div', { class: 'pos-zg' }, zeichnung(p, st))),
      belastbarkeit(p, k, S),
      h('div', { class: 'erg' },
        h('div', { class: 'statik ' + cls },
          h('b', null, lab), ' ',
          st.status === 'keine' ? '' : h('span', null, 'lichte Weite ', st.lw > 0 ? st.lw : '–', ' mm', st.aufAnnahme && !RK.num(p.lw) ? ' (Auflager ' + st.auf + ')' : '', ': ', st.a.text),
          vs && vs !== p.ts ? h('button', { class: 'link', onClick: () => this.setPos(i, { ts: vs }) }, 'günstigster bei dieser Annahme: ' + tsLabel(vs) + ' (' + fmtN(S.preise[vs][p.mw], 2) + ' €/m²) übernehmen') : null),
        pr.fehler ? h('div', { class: 'preis-err' }, pr.fehler) :
          h('div', { class: 'preis' },
            h('span', null, fmtN(pr.flaeche, 3), ' m²'),
            h('span', { class: pr.kg > S.gewicht.warnKg ? 'warn' : '' }, 'ca. ', fmtN(pr.kg, 1), ' kg/Stk', pr.kg > S.gewicht.warnKg ? ' – Teilung prüfen' : ''),
            h('span', null, 'Grund ', eur(pr.grund)),
            pr.zu ? h('span', null, 'Zuschl. ', [pr.miP ? 'Mindergr. ' + pr.miP + ' %' : '', pr.gsP ? p.gs + ' ' + pr.gsP + ' %' : ''].filter(Boolean).join(' + '), ' = ', eur(pr.zu)) : null,
            pr.ausSum ? h('span', null, 'Aussp. ', eur(pr.ausSum)) : null,
            pr.antritt ? h('span', null, 'Antritt ', eur(pr.antritt)) : null,
            pr.mindest ? h('span', { class: 'warn' }, 'Mindestpreis ', eur(pr.minP), S.mindestRegel === 'alt' ? ' + Aussp./Antritt' : '') : null,
            h('span', { class: 'ek' }, 'EK ', eur(pr.ek), '/Stk'),
            h('span', { class: 'vk' }, 'VK ', eur(pr.vk), '/Stk'),
            h('span', { class: 'ges' }, pr.stk, ' Stk = ', h('b', null, eur(pr.vkGes))))));
  }

  summe(r, k, S) {
    const db = r.vk - r.ek;
    const hinweise = [];
    hinweise.push('Pressrost feuerverzinkt, S235, Preisliste ab ' + S.preisDatum + '.');
    if (r.pos.some((x) => x.statik.aufAnnahme && x.statik.status !== 'keine')) hinweise.push('Auflagerbreite angenommen (= Rosthöhe, mind. ' + S.auflagerMin + ' mm).');
    if (r.pos.some((x) => x.preis.kg > S.gewicht.warnKg)) hinweise.push('Roste über ' + S.gewicht.warnKg + ' kg: Teilung parallel zum Tragstab anbieten.');
    if (r.pos.some((x) => x.preis.mindest)) hinweise.push(S.mindestRegel === 'alt' ? 'Mindestpreis plus Aussparungen/Antrittskante.' : 'Mindestpreis wie Excel: Aussparungen/Antrittskante entfallen dann.');
    if (r.pos.some((x) => x.statik.a.ueber)) hinweise.push('Statik für Tragstabteilung ≠ 33,3 nur Überschlag.');
    return h('aside', null,
      h('section', { class: 'card sum' },
        h('div', { class: 'card-h' }, 'Summe'),
        h('div', { class: 'sumrow' }, h('span', null, 'Positionen VK'), h('span', null, eur(r.vkPos))),
        h('div', { class: 'sumrow' }, h('span', null, 'Verpackung VK'), h('span', null, eur(r.verpVk))),
        h('div', { class: 'sumrow big' }, h('span', null, 'Gesamt VK netto'), h('b', null, eur(r.vk))),
        h('div', { class: 'sumrow mut' }, h('span', null, 'EK gesamt'), h('span', null, eur(r.ek))),
        h('div', { class: 'sumrow mut' }, h('span', null, 'DB'), h('span', null, eur(RK.r2(db)), ' (', fmtN(r.vk ? (db / r.vk) * 100 : 0, 1), ' %)')),
        h('div', { class: 'sumrow mut' }, h('span', null, 'Stück / Gewicht'), h('span', null, r.stk, ' Stk · ca. ', fmtN(r.kg, 0), ' kg')),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: k.mitEk, onChange: (e) => this.set({ mitEk: e.target.checked }) }), 'EK im PDF zeigen'),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: k.mitZg !== false, onChange: (e) => this.set({ mitZg: e.target.checked }) }), 'Zeichnungen im PDF')),
      h('section', { class: 'card hinw' },
        h('div', { class: 'card-h' }, 'Hinweise'),
        h('ul', null, hinweise.map((t) => h('li', null, t))),
        h('div', { class: 'mut small' }, 'Marge ', S.db, ' % DB vom VK (VK = EK ÷ ', fmtN(1 - S.db / 100, 2), '). Statik: ', window.RK_DATEN.STATIK.quelle, '.')));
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
