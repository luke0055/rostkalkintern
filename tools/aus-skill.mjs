// Einmalig: Tabellen aus dem Kalkulations-Skill (Markdown) in JSON umwandeln
import fs from 'node:fs';
const md = fs.readFileSync(process.argv[2], 'utf8').split('\n');
const num = (s) => { s = s.trim(); return s === '–' || s === '-' ? null : Number(s.replace('.', '').replace(',', '.')); };
function table(startPred) {
  const i = md.findIndex(startPred); const rows = [];
  for (let j = i; j < md.length && md[j].startsWith('|'); j++) rows.push(md[j].split('|').slice(1, -1).map((c) => c.trim()));
  return rows;
}
const preisT = table((l) => l.startsWith('| TS \\ MW'));
const mws = preisT[0].slice(1);
const preise = {};
for (const r of preisT.slice(2)) { preise[r[0]] = {}; mws.forEach((m, k) => { const v = num(r[k + 1]); if (v != null) preise[r[0]][m] = v; }); }
const fpT = table((l) => l.startsWith('| TS | 200 | 300'));
const spans = fpT[0].slice(1).map(Number);
const fp = {}; for (const r of fpT.slice(2)) fp[r[0]] = r.slice(1).map(num);
const fzT = table((l) => l.startsWith('| Klasse · Raddruck'));
const gsT = table((l) => l.startsWith('| Stapler | 200'));
const conv = (T) => T.slice(2).map((r) => ({ name: r[0], ts: r.slice(1).map((c) => (c === '–' ? null : c.split(' od. '))) }));
const out = { mws, preise, spans, fp, fahrzeuge: conv(fzT), stapler: conv(gsT) };
fs.writeFileSync(process.argv[3], JSON.stringify(out));
console.log(Object.keys(preise).length, 'TS Preise;', Object.keys(fp).length, 'TS FP;', out.fahrzeuge.length, 'Fz;', out.stapler.length, 'Stapler');
