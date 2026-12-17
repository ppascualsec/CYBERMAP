import * as X from './data.js';
import { crearMapa } from './map.js';
import { barras, lineas, barrasH, barrasAgrupadas, barraPartida } from './charts.js';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

const estado = { ano: 2025, met: 'tasa', nivel: 'ccaa', sel: '02', zoom: null };
let mapa = null;

/* ── estado en la URL, para poder enlazar una vista concreta ── */
function leerURL() {
  const p = new URLSearchParams(location.hash.slice(1));
  const a = +p.get('a'); if (X.ANOS.includes(a)) estado.ano = a;
  const m = p.get('m'); if (['tasa', 'casos', 'var'].includes(m)) estado.met = m;
  const t = p.get('t');
  if (t && /^[cp]\d{2}$/.test(t)) {
    estado.nivel = t[0] === 'p' ? 'prov' : 'ccaa';
    estado.sel = t.slice(1);
    if (estado.nivel === 'prov') estado.zoom = X.D.terr.prov[estado.sel]?.ca ?? null;
  }
}
function escribirURL() {
  const t = (estado.zoom || estado.nivel === 'prov' ? 'p' : 'c') + estado.sel;
  history.replaceState(null, '', `#a=${estado.ano}&m=${estado.met}&t=${t}`);
}

const nivelVista = () => (estado.zoom ? 'prov' : estado.nivel);

/* ── mandos ─────────────────────────────────────────────────── */

function construirMandos() {
  const anos = $('#selAno');
  X.ANOS.forEach(a => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = a === X.ANO_BALANCE ? a + 'p' : a;
    b.setAttribute('aria-pressed', a === estado.ano);
    b.title = X.ETIQUETA_PERIODO[a] + (a === X.ANO_BALANCE ? ' · provisional' : '');
    b.onclick = () => { estado.ano = a; repintar(); };
    anos.append(b);
  });

  const mets = $('#selMetrica');
  [['tasa', 'Tasa /100 mil'], ['casos', 'Casos'], ['var', 'Variación']].forEach(([k, t]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = t;
    b.setAttribute('aria-pressed', k === estado.met);
    b.onclick = () => { estado.met = k; repintar(); };
    b.dataset.met = k;
    mets.append(b);
  });

  $('#btnProvincias').onclick = () => {
    estado.zoom = null;
    estado.nivel = estado.nivel === 'prov' ? 'ccaa' : 'prov';
    if (estado.nivel === 'ccaa' && X.D.terr.prov[estado.sel]) estado.sel = X.D.terr.prov[estado.sel].ca;
    else if (estado.nivel === 'prov' && X.D.terr.ccaa[estado.sel]) estado.sel = '50';
    mapa.reset(); repintar();
  };
  $('#btnVolver').onclick = salirZoom;
  $('#btnAragon').onclick = () => entrarZoom('02', '50');
  $('#plegar').onclick = () => {
    const p = $('#panelRank');
    p.dataset.plegado = p.dataset.plegado === 'si' ? 'no' : 'si';
    $('#plegar').textContent = p.dataset.plegado === 'si' ? '▲ Ranking' : '▼ Ranking';
  };
}

function entrarZoom(idCcaa, provPorDefecto) {
  const hijas = Object.keys(X.D.terr.prov).filter(p => X.D.terr.prov[p].ca === idCcaa);
  if (hijas.length < 2) { estado.sel = idCcaa; estado.zoom = null; estado.nivel = 'ccaa'; repintar(); return; }
  estado.zoom = idCcaa;
  estado.nivel = 'prov';
  const provs = Object.keys(X.D.terr.prov).filter(p => X.D.terr.prov[p].ca === idCcaa);
  estado.sel = provPorDefecto && provs.includes(provPorDefecto) ? provPorDefecto
    : X.ranking('prov', estado.ano, estado.met).find(o => provs.includes(o.id))?.id ?? provs[0];
  mapa.irA(idCcaa, 'ccaa');
  repintar();
}
function salirZoom() {
  if (!estado.zoom) return;
  estado.sel = estado.zoom;
  estado.zoom = null;
  estado.nivel = 'ccaa';
  mapa.reset();
  repintar();
}

/* ── pintado general ────────────────────────────────────────── */

function repintar() {
  const nv = nivelVista();
  $$('#selAno button').forEach(b => b.setAttribute('aria-pressed', b.textContent.replace('p', '') == estado.ano));
  $$('#selMetrica button').forEach(b => b.setAttribute('aria-pressed', b.dataset.met === estado.met));
  $('#btnProvincias').setAttribute('aria-pressed', estado.nivel === 'prov' && !estado.zoom);
  $('#btnVolver').hidden = !estado.zoom;

  const escala = mapa.pintar({ ...estado, nivel: estado.nivel });
  leyenda(escala);
  ranking();
  ficha();
  graficosTerritorio();
  escribirURL();

  $('#badgeSerie').textContent = X.SERIE[estado.ano] === 'balance'
    ? 'BALANCE TRIMESTRAL · PROVISIONAL' : 'SERIE ANUAL · CONSOLIDADA';
  $('#badgeSerie').className = 'serie ' + X.SERIE[estado.ano];
  $('#periodoMapa').textContent = X.ETIQUETA_PERIODO[estado.ano];
}

function leyenda(escala) {
  if (!escala) return;
  const tiras = $('#leyTiras'), pies = $('#leyPies');
  tiras.replaceChildren();
  escala.colores.forEach(c => {
    const i = document.createElement('i'); i.style.background = c; tiras.append(i);
  });
  const f = escala.tipo === 'divergente'
    ? v => (v > 0 ? '+' : '') + X.fDec(v, 0) + '%'
    : v => estado.met === 'casos' ? X.fNum(v) : X.fDec(v, 0);
  pies.textContent = escala.cortes.length
    ? `${f(escala.cortes[0])}   ·   ${f(escala.cortes[escala.cortes.length - 1])}`
    : '';
  $('#leyTitulo').textContent = estado.met === 'var'
    ? 'VARIACIÓN INTERANUAL' : estado.met === 'tasa'
      ? 'HECHOS POR 100.000 HAB.' : 'HECHOS CONOCIDOS';
  $('#leyNota').textContent = escala.tipo === 'secuencial' ? 'cortes por cuantiles' : 'cero en gris';
}

function ranking() {
  const nv = nivelVista();
  const lista = estado.zoom
    ? X.ranking('prov', estado.ano, estado.met).filter(o => X.D.terr.prov[o.id].ca === estado.zoom)
    : X.ranking(nv, estado.ano, estado.met);
  const max = Math.max(...lista.map(o => Math.abs(o.v)), 1);
  const cont = $('#rank');
  cont.replaceChildren();
  lista.forEach((o, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'fila' + (X.esAragon(nv, o.id) ? ' aragon' : '');
    b.setAttribute('aria-current', o.id === estado.sel);
    b.innerHTML =
      `<span class="pos">${i + 1}</span><span class="nm">${o.n}</span>` +
      `<span class="vl">${estado.met === 'casos' ? X.fNum(o.v) : X.fDec(o.v, 1)}</span>` +
      `<span class="bar"><i style="width:${Math.abs(o.v) / max * 100}%;background:${o.v < 0 ? 'var(--s3)' : 'var(--accent)'}"></i></span>`;
    b.onclick = () => { estado.sel = o.id; repintar(); };
    cont.append(b);
  });
  $('#rankTitulo').textContent =
    (estado.zoom ? 'PROVINCIAS DE ' + X.nombre('ccaa', estado.zoom).toUpperCase()
      : nv === 'prov' ? 'LAS 52 PROVINCIAS' : 'COMUNIDADES Y CIUDADES') +
    ' · ' + (estado.met === 'tasa' ? 'TASA' : estado.met === 'casos' ? 'CASOS' : 'VARIACIÓN');
}

function ficha() {
  const nv = nivelVista(), id = estado.sel;
  const h = X.hechos(nv, id, estado.ano);
  const prev = X.hechosPrevio(nv, id, estado.ano);
  const pob = X.poblacion(nv, id, estado.ano);
  const tasa = X.metrica(nv, id, estado.ano, 'tasa');
  const varia = X.metrica(nv, id, estado.ano, 'var');
  const nacional = X.SERIE[estado.ano] === 'balance'
    ? X.D.balance.nac.s2026[0] : X.D.anual.nac[[2021, 2022, 2023, 2024, 2025].indexOf(estado.ano)];

  $('#fichaNombre').textContent = X.nombre(nv, id);
  $('#fichaCifra').textContent = X.fNum(h);
  $('#fichaDatos').innerHTML =
    `<dt>Tasa /100.000</dt><dd>${X.fDec(tasa, 1)}</dd>` +
    `<dt>Variación</dt><dd class="${varia > 0 ? 'sube' : 'baja'}">${X.fPct(varia)}</dd>` +
    `<dt>Del total nacional</dt><dd>${X.fDec(h / nacional * 100, 2)} %</dd>` +
    `<dt>Población</dt><dd>${X.fNum(pob)}</dd>`;

  const avisos = [];
  if (X.esPocaPoblacion(nv, id, estado.ano))
    avisos.push('Población pequeña: la tasa por 100.000 se mueve mucho con pocos casos.');
  if (X.SERIE[estado.ano] === 'balance')
    avisos.push('Dato provisional de enero a septiembre, comparado con el mismo periodo de 2025.');
  if (!estado.zoom && estado.nivel === 'ccaa')
    avisos.push('Pulsa la comunidad en el mapa para ver sus provincias.');
  $('#fichaPista').textContent = avisos.join(' ');
}

/* ── gráficos que dependen del territorio ───────────────────── */

function graficosTerritorio() {
  const nv = nivelVista(), id = estado.sel, nom = X.nombre(nv, id);
  const hist = X.historico(nv, id);

  $('#tituloTerritorio').textContent = nom;
  lineas($('#g-territorio'), {
    etiquetas: hist.anual.map(p => p.y),
    series: [{ nombre: nom, color: 'var(--s1)', valores: hist.anual.map(p => p.v) }],
    unidad: '· hechos conocidos',
    formato: X.fNum,
    titulo: `Evolución de ${nom}, 2021 a 2025`
  });

  const t = X.tipologias(nv, id);
  if (t) {
    barraPartida($('#g-fraude'), {
      a: { label: 'Fraude informático', v: t.fraude.v, color: 'var(--s1)' },
      b: { label: 'Resto de ciberdelitos', v: t.total - t.fraude.v, color: 'var(--s2)' },
      formato: X.fNum
    });
    barrasH($('#g-tipos'), {
      items: t.resto, color: 'var(--s2)', formato: X.fNum,
      unidad: 'hechos conocidos en 2025',
      titulo: `Tipologías sin el fraude en ${nom}, 2025`
    });
    $('#tipoNombre').textContent = nom;
  }

  const esc = X.esclarecidosTerritorio(nv, id);
  const h25 = X.hechos(nv, id, 2025);
  $('#bloqueEsclarecimiento').hidden = !(esc && h25);
  if (esc && h25) {
    $('#escCifra').textContent = X.fDec(esc / h25 * 100, 1) + ' %';
    $('#escDetalle').textContent = `${X.fNum(esc)} de ${X.fNum(h25)} hechos conocidos en 2025`;
  }
}

/* ── secciones fijas ────────────────────────────────────────── */

function cifras() {
  const c = X.D.contexto;
  const nac = X.D.anual.nac, i25 = 4, i24 = 3;
  const set = (sel, v) => { const n = $(sel); if (n) n.textContent = v; };

  set('#kHechos', X.fNum(nac[i25]));
  set('#kHechosVar', `▲ ${X.fDec((nac[i25] - nac[i24]) / nac[i24] * 100, 1)} % frente a 2024 (${X.fNum(nac[i24])})`);
  set('#kVictimas', X.fNum(c.victimasSerie['2025']));
  set('#kVictimasVar', `▲ ${X.fDec((c.victimasSerie['2025'] - c.victimasSerie['2024']) / c.victimasSerie['2024'] * 100, 1)} % frente a 2024`);
  set('#kPeso', X.fDec(c.pesoCriminalidad['2025'], 1) + ' %');
  set('#kEsclarecido', X.fDec(X.D.anual.esclarecidos2025.nac / nac[i25] * 100, 1) + ' %');
  set('#kEsclarecidoSub', `${X.fNum(X.D.anual.esclarecidos2025.nac)} hechos esclarecidos · 19.876 detenidos o investigados`);
  set('#kExtranjero', X.fNum(X.D.anual.ext[i25]));
  set('#kSumaCcaa', X.fNum(Object.values(X.D.anual.ccaa).reduce((a, v) => a + v[i25], 0)));

  const b = X.D.balance;
  set('#k26Nacional', X.fNum(b.nac.s2026[0]));
  set('#k26NacionalSub', `▲ ${X.fDec((b.nac.s2026[0] - b.nac.s2025[0]) / b.nac.s2025[0] * 100, 1)} % · ${X.fNum(b.nac.s2025[0])} un año antes`);
  const ar = b.ccaa['02'], za = b.prov['50'];
  set('#k26Aragon', X.fNum(ar.s2026[0]));
  set('#k26AragonSub', `${X.fPct((ar.s2026[0] - ar.s2025[0]) / ar.s2025[0] * 100)} · ${X.fNum(ar.s2026[1])} estafas informáticas`);
  set('#k26Zaragoza', X.fNum(za.s2026[0]));
  set('#k26ZaragozaSub', `${X.fPct((za.s2026[0] - za.s2025[0]) / za.s2025[0] * 100)} · ${X.fNum(za.s2025[0])} un año antes`);
  set('#kOperadores', X.fNum(c.operadoresCriticos2025.ataques));
  set('#kOperadoresSub',
    `${X.fDec(c.operadoresCriticos2025.var_pct, 1)} % frente a 2024 · ${c.operadoresCriticos2025.sector_top} concentra el ${X.fDec(c.operadoresCriticos2025.sector_top_pct, 1)} %`);
}

function graficosFijos() {
  const c = X.D.contexto;
  const anosNac = Object.keys(c.nacionalSerie);

  barras($('#g-nacional'), {
    etiquetas: anosNac, valores: anosNac.map(y => c.nacionalSerie[y]),
    formato: X.fNum, unidad: 'hechos conocidos',
    titulo: 'Hechos conocidos de cibercriminalidad en España, 2019 a 2025'
  });

  const anosV = Object.keys(c.victimasSerie);
  barras($('#g-victimas'), {
    etiquetas: anosV, valores: anosV.map(y => c.victimasSerie[y]),
    color: 'var(--s2)', formato: X.fNum, unidad: 'victimizaciones',
    titulo: 'Victimizaciones registradas, 2019 a 2025'
  });

  const anosP = Object.keys(c.pesoCriminalidad);
  barras($('#g-peso'), {
    etiquetas: anosP, valores: anosP.map(y => c.pesoCriminalidad[y]),
    color: 'var(--s3)', formato: v => X.fDec(v, 1), unidad: '% de la criminalidad total',
    titulo: 'Peso de la cibercriminalidad sobre el total de infracciones penales'
  });

  // trimestral: diferencias entre acumulados
  const TON = ['#3f8296', '#2da7b0', '#3ecfc5', '#51ead2'];   // rampa ordinal: cuanto más reciente, más claro
  const serieTri = Object.entries(c.trimestral).map(([y, q], i) => {
    const ac = [q.T1, q.T2, q.T3, q.T4];
    const v = ac.map((x, k) => x == null ? null : (k === 0 ? x : (ac[k - 1] == null ? null : x - ac[k - 1])));
    return { nombre: y === '2026' ? '2026 p' : y, color: TON[i], valores: v, discontinua: y === '2026' };
  });
  lineas($('#g-trimestral'), {
    etiquetas: ['1T', '2T', '3T', '4T'], series: serieTri, desdeCero: false,
    formato: X.fNum, unidad: '· hechos del trimestre',
    titulo: 'Hechos conocidos por trimestre, 2023 a 2026'
  });

  barras($('#g-mensual'), {
    etiquetas: 'Ene Feb Mar Abr May Jun Jul Ago Sep Oct Nov Dic'.split(' '),
    valores: c.mensual2023, destacarUltima: false, color: 'var(--s1)',
    formato: X.fNum, unidad: 'hechos conocidos',
    titulo: 'Hechos conocidos mes a mes en 2023'
  });

  const ED = ['Menores', '18–25', '26–40', '41–50', '51–65', '65 y +'];
  barrasAgrupadas($('#g-perfil'), {
    etiquetas: ED,
    series: [
      { nombre: 'Hombres', color: 'var(--s3)', valores: c.victimas2025.H.slice(0, 6) },
      { nombre: 'Mujeres', color: 'var(--s2)', valores: c.victimas2025.M.slice(0, 6) }
    ],
    formato: X.fNum, unidad: '· víctimas 2025',
    titulo: 'Victimizaciones por grupo de edad y sexo en 2025'
  });
}

/* ── comparador ─────────────────────────────────────────────── */

function comparador() {
  const selA = $('#cmpA'), selB = $('#cmpB'), selN = $('#cmpNivel');
  function llenar() {
    const nv = selN.value;
    const op = X.ids(nv).map(id => ({ id, n: X.nombre(nv, id) })).sort((a, b) => a.n.localeCompare(b.n, 'es'));
    for (const s of [selA, selB]) {
      const prev = s.value;
      s.replaceChildren(...op.map(o => new Option(o.n, o.id)));
      if (op.some(o => o.id === prev)) s.value = prev;
    }
    selA.value = nv === 'prov' ? '50' : '02';
    selB.value = nv === 'prov' ? '28' : '13';
    pinta();
  }
  function pinta() {
    const nv = selN.value, a = selA.value, b = selB.value;
    const ha = X.historico(nv, a).anual, hb = X.historico(nv, b).anual;
    const modo = $('#cmpModo').value;
    const val = (nivel, id, p) => modo === 'tasa'
      ? p.v / X.poblacion(nivel, id, Math.max(p.y, 2022)) * 1e5 : p.v;
    lineas($('#g-comparador'), {
      etiquetas: ha.map(p => p.y),
      series: [
        { nombre: X.nombre(nv, a), color: 'var(--s1)', valores: ha.map(p => val(nv, a, p)) },
        { nombre: X.nombre(nv, b), color: 'var(--s2)', valores: hb.map(p => val(nv, b, p)) }
      ],
      formato: modo === 'tasa' ? v => X.fDec(v, 0) : X.fNum,
      unidad: modo === 'tasa' ? '· por 100.000 hab.' : '· hechos conocidos',
      titulo: 'Comparación de dos territorios'
    });
  }
  selN.onchange = llenar;
  selA.onchange = selB.onchange = $('#cmpModo').onchange = pinta;
  llenar();
}

/* ── incidentes ─────────────────────────────────────────────── */

function incidentes() {
  const d = X.D.incidentes;
  const cont = $('#inc');
  cont.replaceChildren();
  for (const it of d.items) {
    const a = document.createElement('article');
    a.className = 'caja k-' + it.clase;
    a.innerHTML =
      `<span class="etq">${d.clases[it.clase].toUpperCase()}</span>` +
      `<h3>${it.entidad}</h3><span class="sub">${it.fechas}</span>` +
      `<p>${it.texto}</p>` +
      `<a href="${it.enlace}" target="_blank" rel="noopener">${it.medio} ↗</a>`;
    cont.append(a);
  }
  $('#incNota').textContent = d.nota;
  $('#incFecha').textContent = d.actualizado.split('-').reverse().join('/');
}

/* ── arranque ───────────────────────────────────────────────── */

(async function () {
  try {
    await X.cargar();
  } catch (e) {
    $('#escena').innerHTML = `<p style="padding:40px;color:var(--ink-2)">No se han podido cargar los datos: ${e.message}. Recarga la página.</p>`;
    return;
  }
  leerURL();
  construirMandos();
  mapa = crearMapa($('#mapa'), {
    alSeleccionar: (nivel, id, soloFoco) => {
      if (nivel !== nivelVista()) return;
      estado.sel = id;
      if (soloFoco) { ficha(); return; }
      repintar();
    },
    alEntrar: id => entrarZoom(id),
    alSalir: salirZoom
  });
  if (estado.zoom) mapa.irA(estado.zoom, 'ccaa');
  cifras();
  graficosFijos();
  comparador();
  incidentes();
  repintar();
  document.addEventListener('keydown', e => { if (e.key === 'Escape') salirZoom(); });
})();
