// RostKalkIntern – Liste der gespeicherten Kalkulationen
import { h, render, Component } from './vendor/preact.mjs';
import { kopf } from './common.js';
const { eur, fmtN } = window.RK;

class Liste extends Component {
  state = { list: null, q: '' };
  async componentDidMount() { this.setState({ list: await (await fetch('/api/kalk')).json() }); }
  async loeschen(nr) {
    if (!confirm('Kalkulation Nr. ' + nr + ' löschen? Das lässt sich nicht rückgängig machen.')) return;
    await fetch('/api/kalk/' + nr, { method: 'DELETE' });
    this.setState({ list: this.state.list.filter((x) => x.nr !== nr) });
  }
  render() {
    const { list, q } = this.state;
    const f = (list || []).filter((x) => !q || (x.nr + ' ' + x.info.kunde + ' ' + x.info.projekt).toLowerCase().includes(q.toLowerCase()));
    const dt = (s) => new Date(s).toLocaleString('de-AT', { dateStyle: 'short', timeStyle: 'short' });
    return h('div', { class: 'app' },
      kopf('liste', h('a', { class: 'btn pri', href: '/' }, 'Neue Kalkulation')),
      h('div', { class: 'seite' },
        h('section', { class: 'card' },
          h('div', { class: 'card-h row' }, 'Gespeicherte Kalkulationen', h('input', { class: 'suche', placeholder: 'Suchen (Nr., Kunde, Projekt)', value: q, onInput: (e) => this.setState({ q: e.target.value }) })),
          !list ? 'Lädt …' : !f.length ? h('div', { class: 'mut' }, list.length ? 'Nichts gefunden.' : 'Noch keine Kalkulation gespeichert.') :
            h('table', { class: 'liste' },
              h('thead', null, h('tr', null, ['Nr.', 'Kunde', 'Projekt', 'Pos.', 'Stk', 'ca. kg', 'VK netto', 'EK', 'Geändert', ''].map((t, i) => h('th', { class: i >= 3 && i <= 7 ? 'r' : '' }, t)))),
              h('tbody', null, f.map((x) => h('tr', null,
                h('td', null, h('a', { href: '/?nr=' + x.nr, class: 'nrlink' }, x.nr), x.info.achtung ? h('span', { class: 'warn', title: 'Grenzfälle/Statik offen' }, ' ⚠') : null),
                h('td', null, x.info.kunde || '–'), h('td', null, x.info.projekt || '–'),
                h('td', { class: 'r' }, x.info.positionen), h('td', { class: 'r' }, x.info.stk), h('td', { class: 'r' }, fmtN(x.info.kg, 0)),
                h('td', { class: 'r' }, h('b', null, eur(x.info.vk))), h('td', { class: 'r mut' }, eur(x.info.ek)),
                h('td', { class: 'mut' }, dt(x.geaendert || x.zeit)),
                h('td', { class: 'r' }, h('button', { class: 'icon', title: 'Löschen', onClick: () => this.loeschen(x.nr) }, '×')))))))));
  }
}
render(h(Liste), document.getElementById('app'));
