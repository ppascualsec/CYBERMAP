// Construye los JSON de datos a partir de los ficheros descargados de fuentes oficiales.
// Cada paso verifica que las sumas cuadran; si no, aborta.
const fs = require('fs');
const path = require('path');

const RAW = p => fs.readFileSync(path.join(__dirname, '..', 'datos-fuente', p), 'utf8');
const OUT = path.join(__dirname, '..', 'data');
fs.mkdirSync(OUT, { recursive: true });

const die = m => { console.error('FALLO: ' + m); process.exit(1); };
const w = (f, o) => { fs.writeFileSync(path.join(OUT, f), JSON.stringify(o)); return (fs.statSync(path.join(OUT, f)).size / 1024).toFixed(1); };

// ---------- nombres -> código INE (= id de es-atlas) ----------
const PROV = {
  'Araba/Álava': '01', 'Albacete': '02', 'Alicante/Alacant': '03', 'Almería': '04', 'Ávila': '05',
  'Badajoz': '06', 'Balears (Illes)': '07', 'Barcelona': '08', 'Burgos': '09', 'Cáceres': '10',
  'Cádiz': '11', 'Castellón/Castelló': '12', 'Ciudad Real': '13', 'Córdoba': '14', 'Coruña (A)': '15',
  'Cuenca': '16', 'Girona': '17', 'Granada': '18', 'Guadalajara': '19', 'Gipuzkoa': '20',
  'Huelva': '21', 'Huesca': '22', 'Jaén': '23', 'León': '24', 'Lleida': '25', 'Rioja (La)': '26',
  'Lugo': '27', 'Madrid': '28', 'Málaga': '29', 'Murcia': '30', 'Navarra': '31', 'Ourense': '32',
  'Asturias': '33', 'Palencia': '34', 'Palmas (Las)': '35', 'Pontevedra': '36', 'Salamanca': '37',
  'Santa Cruz de Tenerife': '38', 'Cantabria': '39', 'Segovia': '40', 'Sevilla': '41', 'Soria': '42',
  'Tarragona': '43', 'Teruel': '44', 'Toledo': '45', 'Valencia/València': '46', 'Valladolid': '47',
  'Bizkaia': '48', 'Zamora': '49', 'Zaragoza': '50', 'Ceuta': '51', 'Melilla': '52'
};
const CCAA = {
  'ANDALUCÍA': '01', 'ARAGÓN': '02', 'ASTURIAS (PRINCIPADO DE)': '03', 'BALEARS (ILLES)': '04',
  'CANARIAS': '05', 'CANTABRIA': '06', 'CASTILLA Y LEÓN': '07', 'CASTILLA - LA MANCHA': '08',
  'CATALUÑA': '09', 'COMUNITAT VALENCIANA': '10', 'EXTREMADURA': '11', 'GALICIA': '12',
  'MADRID (COMUNIDAD DE)': '13', 'MURCIA (REGIÓN DE)': '14', 'NAVARRA (COMUNIDAD FORAL DE)': '15',
  'PAÍS VASCO': '16', 'RIOJA (LA)': '17', 'CIUDAD AUTÓNOMA DE CEUTA': '18', 'CIUDAD AUTÓNOMA DE MELILLA': '19'
};
// nombres cortos, para la interfaz
const NOM_CCAA = {
  '01': 'Andalucía', '02': 'Aragón', '03': 'Asturias', '04': 'Illes Balears', '05': 'Canarias',
  '06': 'Cantabria', '07': 'Castilla y León', '08': 'Castilla-La Mancha', '09': 'Cataluña',
  '10': 'C. Valenciana', '11': 'Extremadura', '12': 'Galicia', '13': 'C. de Madrid',
  '14': 'Región de Murcia', '15': 'Navarra', '16': 'País Vasco', '17': 'La Rioja', '18': 'Ceuta', '19': 'Melilla'
};
const NOM_PROV = {
  '01': 'Álava', '02': 'Albacete', '03': 'Alicante', '04': 'Almería', '05': 'Ávila', '06': 'Badajoz',
  '07': 'Illes Balears', '08': 'Barcelona', '09': 'Burgos', '10': 'Cáceres', '11': 'Cádiz',
  '12': 'Castellón', '13': 'Ciudad Real', '14': 'Córdoba', '15': 'A Coruña', '16': 'Cuenca',
  '17': 'Girona', '18': 'Granada', '19': 'Guadalajara', '20': 'Gipuzkoa', '21': 'Huelva',
  '22': 'Huesca', '23': 'Jaén', '24': 'León', '25': 'Lleida', '26': 'La Rioja', '27': 'Lugo',
  '28': 'Madrid', '29': 'Málaga', '30': 'Murcia', '31': 'Navarra', '32': 'Ourense', '33': 'Asturias',
  '34': 'Palencia', '35': 'Las Palmas', '36': 'Pontevedra', '37': 'Salamanca', '38': 'S/C de Tenerife',
  '39': 'Cantabria', '40': 'Segovia', '41': 'Sevilla', '42': 'Soria', '43': 'Tarragona', '44': 'Teruel',
  '45': 'Toledo', '46': 'Valencia', '47': 'Valladolid', '48': 'Bizkaia', '49': 'Zamora',
  '50': 'Zaragoza', '51': 'Ceuta', '52': 'Melilla'
};
// provincia -> comunidad
const P2C = {
  '04': '01', '11': '01', '14': '01', '18': '01', '21': '01', '23': '01', '29': '01', '41': '01',
  '22': '02', '44': '02', '50': '02', '33': '03', '07': '04', '35': '05', '38': '05', '39': '06',
  '05': '07', '09': '07', '24': '07', '34': '07', '37': '07', '40': '07', '42': '07', '47': '07', '49': '07',
  '02': '08', '13': '08', '16': '08', '19': '08', '45': '08', '08': '09', '17': '09', '25': '09', '43': '09',
  '03': '10', '12': '10', '46': '10', '06': '11', '10': '11', '15': '12', '27': '12', '32': '12', '36': '12',
  '28': '13', '30': '14', '31': '15', '01': '16', '20': '16', '48': '16', '26': '17', '51': '18', '52': '19'
};

const blocks = txt => txt.split(/^###.*$/m).map(s => s.trim()).filter(Boolean);
const nums = s => s.split(',').map(x => (x === '' ? null : +x));

// ---------- 1. población (INE) ----------
const POB_Y = [2022, 2023, 2024, 2025, 2026];
const pobProv = {}, pobCcaa = {};
for (const line of RAW('poblacion.txt').trim().split('\n')) {
  const [tag, vals] = line.split(';');
  const [kind, rest] = [tag[0], tag.slice(2)];
  const v = nums(vals);
  if (kind === 'P') pobProv[rest.slice(0, 2)] = v;
  else if (kind === 'C') pobCcaa[rest.slice(0, 2)] = v;
}
if (Object.keys(pobProv).length !== 52) die('población: no hay 52 provincias');
if (Object.keys(pobCcaa).length !== 19) die('población: no hay 19 comunidades');

// ---------- 2. serie anual del Informe (hechos conocidos) ----------
const ANOS = [2021, 2022, 2023, 2024, 2025];
const TIPOS = ['Fraude informático', 'Falsificación informática', 'Amenazas y coacciones',
  'Acceso e interceptación ilícita', 'Delitos sexuales', 'Interferencia en datos y sistemas',
  'Contra el honor', 'Contra la propiedad industrial/intelectual'];

const [bTotProv, bTipProv] = blocks(RAW('informe_prov.txt'));
const anual = { anos: ANOS, nac: null, ext: null, prov: {}, ccaa: {} };
const tipos = { labels: TIPOS, nac: null, prov: {}, ccaa: {} };

for (const line of bTotProv.split('\n')) {
  const [n, v] = line.split(';');
  if (n === 'Total Nacional') anual.nac = nums(v);
  else if (n === 'En el extranjero') anual.ext = nums(v);
  else if (n === 'Desconocida') continue;
  else { const id = PROV[n]; if (!id) die('provincia sin mapear: ' + n); anual.prov[id] = nums(v); }
}
for (const line of bTipProv.split('\n')) {
  const [n, v] = line.split(';');
  if (n === 'Total Nacional') tipos.nac = nums(v);
  else if (n === 'En el extranjero' || n === 'Desconocida') continue;
  else tipos.prov[PROV[n]] = nums(v);
}

const [bCcaa] = blocks(RAW('informe_ccaa.txt'));
for (const line of bCcaa.split('\n')) {
  const [n, tot, tip] = line.split(';');
  if (n === 'TOTAL NACIONAL' || n === 'DESCONOCIDA') continue;
  if (n === 'EN EL EXTRANJERO') continue;
  const id = CCAA[n]; if (!id) die('comunidad sin mapear: ' + n);
  anual.ccaa[id] = nums(tot); tipos.ccaa[id] = nums(tip);
}

// verificaciones
ANOS.forEach((y, i) => {
  const sp = Object.values(anual.prov).reduce((a, v) => a + v[i], 0) + anual.ext[i];
  const sc = Object.values(anual.ccaa).reduce((a, v) => a + v[i], 0) + anual.ext[i];
  if (sp !== anual.nac[i]) die(`${y}: provincias+extranjero=${sp} != nacional=${anual.nac[i]}`);
  if (sc !== anual.nac[i]) die(`${y}: comunidades+extranjero=${sc} != nacional=${anual.nac[i]}`);
  Object.keys(anual.prov).forEach(p => { if (!P2C[p]) die('provincia sin comunidad: ' + p); });
});
TIPOS.forEach((_, k) => {
  const s = Object.values(tipos.prov).reduce((a, v) => a + v[k], 0);
  const sc = Object.values(tipos.ccaa).reduce((a, v) => a + v[k], 0);
  const ext = tipos.nac[k] - s;
  if (Math.abs(s - sc) > 0) die(`tipo ${k}: provincias=${s} != comunidades=${sc}`);
  if (ext < 0) die(`tipo ${k}: suma territorial supera el nacional`);
});
// la suma por comunidades de cada provincia debe dar la comunidad
ANOS.forEach((y, i) => {
  const agg = {};
  for (const [p, v] of Object.entries(anual.prov)) agg[P2C[p]] = (agg[P2C[p]] || 0) + v[i];
  for (const [c, v] of Object.entries(anual.ccaa))
    if (agg[c] !== v[i]) die(`${y} comunidad ${c}: suma provincial ${agg[c]} != ${v[i]}`);
});

// ---------- 3. serie del Balance trimestral (para 2026 provisional) ----------
const BPER = ['2022', '2023', '2024', '2025', 's2025', 's2026'];
const [balCcaaB, balProvB] = blocks(RAW('balance.txt'));
const bal = { periodos: BPER, nac: {}, prov: {}, ccaa: {}, ext: {} };
const triple = s => s.split(',').map(Number);
for (const line of balProvB.split('\n')) {
  const p = line.split(';'); const n = p[0];
  const rec = {}; BPER.forEach((k, i) => rec[k] = triple(p[i + 1]));
  if (n === 'Total Nacional') bal.nac = rec;
  else if (n === 'En el extranjero') bal.ext = rec;
  else bal.prov[PROV[n]] = rec;
}
for (const line of balCcaaB.split('\n')) {
  const p = line.split(';'); const n = p[0];
  if (n === 'TOTAL NACIONAL' || n === 'EN EL EXTRANJERO') continue;
  const rec = {}; BPER.forEach((k, i) => rec[k] = triple(p[i + 1]));
  bal.ccaa[CCAA[n]] = rec;
}
BPER.forEach(k => {
  const s = Object.values(bal.prov).reduce((a, v) => a + v[k][0], 0) + bal.ext[k][0];
  if (s !== bal.nac[k][0]) die(`balance ${k}: suma provincial ${s} != nacional ${bal.nac[k][0]}`);
});
if (Object.keys(bal.prov).length !== 52) die('balance: no hay 52 provincias');

// ---------- 4. contexto ----------
const extra = JSON.parse(RAW('extra.json'));
const esc = {};
for (const pair of extra.esclarecidos2025_prov.split(';')) {
  const [n, v] = pair.split('=');
  if (n === 'Total Nacional' || n === 'En el extranjero') continue;
  esc[PROV[n]] = +v;
}
const escNac = +extra.esclarecidos2025_prov.match(/Total Nacional=(\d+)/)[1];

// ---------- 5. territorios ----------
const territorios = { prov: {}, ccaa: {}, pobAnos: POB_Y };
for (const id of Object.keys(NOM_PROV))
  territorios.prov[id] = { n: NOM_PROV[id], ca: P2C[id], pob: pobProv[id] };
for (const id of Object.keys(NOM_CCAA))
  territorios.ccaa[id] = { n: NOM_CCAA[id], pob: pobCcaa[id] };

// ---------- escribir ----------
const sizes = {};
sizes['territorios.json'] = w('territorios.json', territorios);
sizes['anual.json'] = w('anual.json', { ...anual, tipos, esclarecidos2025: { nac: escNac, prov: esc } });
sizes['balance.json'] = w('balance.json', bal);
sizes['contexto.json'] = w('contexto.json', {
  nacionalSerie: extra.nacional_serie_informe,
  pesoCriminalidad: extra.peso_criminalidad,
  victimasSerie: extra.victimas_serie,
  victimas2025: extra.victimas2025,
  detenidos2025: extra.detenidos2025,
  edades: extra.edades,
  mensual2023: extra.mensual2023,
  trimestral: extra.trimestral_acumulado,
  revisiones: extra.revisiones_ejemplo,
  operadoresCriticos2025: extra.operadores_criticos_2025
});

console.log('OK · todas las verificaciones cuadran');
console.log('  nacional (Informe) 2021-2025:', anual.nac.join(' '));
console.log('  en el extranjero   2021-2025:', anual.ext.join(' '));
console.log('  provincias:', Object.keys(anual.prov).length, '· comunidades:', Object.keys(anual.ccaa).length);
console.log('  esclarecimiento nacional 2025:', (escNac / anual.nac[4] * 100).toFixed(1) + ' %');
for (const [f, s] of Object.entries(sizes)) console.log('  ' + f.padEnd(20), s + ' KB');
