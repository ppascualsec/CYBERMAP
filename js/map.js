/* Mapa de CYBERMAP: proyección compuesta (península + inserto de Canarias),
   zoom animado de comunidad a provincias y navegación por teclado. */

import { D, nombre, metrica, esAragon, fNum, fDec } from './data.js';

const NS = 'http://www.w3.org/2000/svg';
const el = (t, a = {}) => { const n = document.createElementNS(NS, t); for (const k in a) n.setAttribute(k, a[k]); return n; };

const CANARIAS_CCAA = '05';
const CANARIAS_PROV = ['35', '38'];
const MICRO = { prov: ['51', '52'], ccaa: ['18', '19'] };   // Ceuta y Melilla: se marcan con un punto
const GIBRALTAR = { prov: '54', ccaa: '20' };               // no es territorio español

/* ── escalas de color ──────────────────────────────────────── */

const SEQ = ['#0d2a36', '#11465a', '#16657f', '#1b87a2', '#2aacbe', '#51ead2'];
const DIV = ['#1d6fc9', '#6fa8e6', '#5d6b7d', '#e8956a', '#d4523c'];
const SIN_DATO = '#16202f';

/** Cortes por cuantiles: evita que Madrid y Barcelona aplanen el resto del mapa. */
function cortesCuantil(valores, n = SEQ.length) {
  const v = valores.filter(x => x != null).sort((a, b) => a - b);
  if (!v.length) return [];
  const c = [];
  for (let i = 1; i < n; i++) c.push(v[Math.floor(i / n * v.length)]);
  return c;
}

function escalaSecuencial(valores) {
  const cortes = cortesCuantil(valores);
  const f = x => {
    if (x == null) return SIN_DATO;
    let i = 0; while (i < cortes.length && x >= cortes[i]) i++;
    return SEQ[i];
  };
  f.cortes = cortes; f.colores = SEQ; f.tipo = 'secuencial';
  return f;
}

function escalaDivergente(valores) {
  const v = valores.filter(x => x != null).map(Math.abs).sort((a, b) => a - b);
  const tope = Math.max(5, Math.ceil((v[Math.floor(v.length * 0.9)] ?? 10) / 5) * 5);
  const cortes = [-tope / 2, -tope / 10, tope / 10, tope / 2];
  const f = x => {
    if (x == null) return SIN_DATO;
    let i = 0; while (i < cortes.length && x >= cortes[i]) i++;
    return DIV[i];
  };
  f.cortes = cortes; f.colores = DIV; f.tope = tope; f.tipo = 'divergente';
  return f;
}

/* ── el mapa ───────────────────────────────────────────────── */

export function crearMapa(svg, { alSeleccionar, alEntrar, alSalir }) {
  const capaZoom = el('g', { id: 'capaZoom' });
  const gCcaa = el('g', { 'data-capa': 'ccaa' });
  const gProv = el('g', { 'data-capa': 'prov' });
  const gMarcas = el('g', { 'data-capa': 'marcas' });
  const gInset = el('g', { 'data-capa': 'inset' });
  capaZoom.append(gInset, gCcaa, gProv, gMarcas);
  svg.append(capaZoom);

  const feats = {
    ccaa: topojson.feature(D.geo.ccaa, D.geo.ccaa.objects.autonomous_regions).features
      .filter(f => f.id !== GIBRALTAR.ccaa),
    prov: topojson.feature(D.geo.prov, D.geo.prov.objects.provinces).features
      .filter(f => f.id !== GIBRALTAR.prov)
  };

  const nodos = { ccaa: new Map(), prov: new Map() };
  const marcas = new Map();
  let W = 0, H = 0, estado = null, zonaZoom = null, padAct = null;

  const esCanaria = (nivel, f) =>
    nivel === 'ccaa' ? f.id === CANARIAS_CCAA : CANARIAS_PROV.includes(f.id);

  /* --- proyecciones: una para el grueso del país, otra para el inserto --- */
  function proyecciones(pad) {
    const insAncho = pad.insAncho;
    const insAlto = insAncho * 0.44;
    const insX = pad.insX;
    const insY = pad.insY;

    const colec = fs => ({ type: 'FeatureCollection', features: fs });
    const principal = d3.geoMercator().fitExtent(
      [[pad.l, pad.t], [Math.max(pad.l + 60, W - pad.r), Math.max(pad.t + 60, H - pad.b)]],
      colec(feats.ccaa.filter(f => f.id !== CANARIAS_CCAA)));
    const canaria = d3.geoMercator().fitExtent(
      [[insX + 6, insY + 6], [insX + insAncho - 6, insY + insAlto - 6]],
      colec(feats.ccaa.filter(f => f.id === CANARIAS_CCAA)));

    return { principal, canaria, caja: { x: insX, y: insY, w: insAncho, h: insAlto } };
  }

  /* --- construir / reconstruir la geometría --- */
  function dibujar(pad) {
    const { principal, canaria, caja } = proyecciones(pad);
    const pathP = d3.geoPath(principal), pathC = d3.geoPath(canaria);

    gInset.replaceChildren(
      el('rect', { class: 'caja-inset', x: caja.x, y: caja.y, width: caja.w, height: caja.h, rx: 8 })
    );
    const etq = el('text', { class: 'etq-inset', x: caja.x + 8, y: caja.y + 16 });
    etq.textContent = 'CANARIAS';
    gInset.append(etq);

    for (const nivel of ['ccaa', 'prov']) {
      const g = nivel === 'ccaa' ? gCcaa : gProv;
      g.replaceChildren();
      nodos[nivel].clear();
      for (const f of feats[nivel]) {
        const d = (esCanaria(nivel, f) ? pathC : pathP)(f);
        if (!d) continue;
        const p = el('path', {
          class: 'zona', d, 'data-nivel': nivel, 'data-id': f.id,
          tabindex: '-1', role: 'button'
        });
        g.append(p);
        nodos[nivel].set(f.id, p);
      }
    }

    // Ceuta y Melilla: a esta escala no se ven, así que llevan punto propio
    gMarcas.replaceChildren();
    marcas.clear();
    for (const nivel of ['ccaa', 'prov']) {
      MICRO[nivel].forEach(id => {
        const f = feats[nivel].find(x => x.id === id);
        if (!f) return;
        const [cx, cy] = principal(d3.geoCentroid(f));
        const c = el('circle', {
          class: 'marcador', cx, cy, r: 5.5,
          'data-nivel': nivel, 'data-id': id, tabindex: '-1', role: 'button'
        });
        gMarcas.append(c);
        marcas.set(nivel + id, c);
      });
    }
    if (estado) pintar(estado);
  }

  /* --- pintar según el estado --- */
  function pintar(s) {
    estado = s;
    const { ano, met, nivel, sel, zoom } = s;

    const vis = { ccaa: nivel === 'ccaa', prov: nivel === 'prov' || !!zoom };
    const valores = {};
    for (const n of ['ccaa', 'prov']) {
      valores[n] = [...nodos[n].keys()].map(id => metrica(n, id, ano, met));
    }
    const escala = met === 'var'
      ? escalaDivergente([...valores.ccaa, ...valores.prov])
      : escalaSecuencial(valores[nivel === 'prov' || zoom ? 'prov' : 'ccaa']);

    for (const n of ['ccaa', 'prov']) {
      for (const [id, nodo] of nodos[n]) {
        const v = metrica(n, id, ano, met);
        const esDeZoom = zoom && (n === 'prov' ? D.terr.prov[id]?.ca === zoom : id === zoom);
        let mostrar = vis[n];
        if (zoom) mostrar = n === 'prov' ? D.terr.prov[id]?.ca === zoom : id !== zoom;
        nodo.style.display = mostrar || n === 'ccaa' ? '' : 'none';
        nodo.setAttribute('fill', escala(v));
        nodo.classList.toggle('apagada', !!zoom && !esDeZoom);
        nodo.classList.toggle('sel', n === nivelActivo(s) && id === sel);
        nodo.classList.toggle('aragon', esAragon(n, id) && !zoom);
        nodo.setAttribute('tabindex', mostrar && !(zoom && !esDeZoom) ? '0' : '-1');
        nodo.setAttribute('aria-label', etiqueta(n, id, ano, met));
        if (n === nivelActivo(s) && id === sel) nodo.parentNode.append(nodo);
      }
    }
    for (const [clave, m] of marcas) {
      const n = clave.slice(0, 4) === 'ccaa' ? 'ccaa' : 'prov';
      const id = clave.slice(n.length);
      const act = n === nivelActivo(s);
      m.style.display = act && !zoom ? '' : 'none';
      m.setAttribute('fill', escala(metrica(n, id, ano, met)));
      m.setAttribute('tabindex', act && !zoom ? '0' : '-1');
      m.setAttribute('aria-label', etiqueta(n, id, ano, met));
      m.classList.toggle('sel', act && id === sel);
    }
    return escala;
  }

  const nivelActivo = s => (s.zoom ? 'prov' : s.nivel);

  function etiqueta(nivel, id, ano, met) {
    const v = metrica(nivel, id, ano, met);
    const u = met === 'tasa' ? 'por cien mil habitantes' : met === 'var' ? 'por ciento' : 'hechos conocidos';
    return `${nombre(nivel, id)}: ${met === 'casos' ? fNum(v) : fDec(v, 1)} ${u}`;
  }

  /* --- zoom --- */
  function irA(id, nivel) {
    const nodo = nodos[nivel].get(id);
    if (!nodo || !padAct) return;
    const b = nodo.getBBox();
    // encuadramos dentro del hueco que dejan libre los paneles, no del lienzo entero
    const libreX = padAct.l, libreY = padAct.t;
    const libreW = Math.max(120, W - padAct.l - padAct.r);
    const libreH = Math.max(120, H - padAct.t - padAct.b);
    const k = Math.min(libreW / Math.max(b.width, 20), libreH / Math.max(b.height, 20)) * 0.84;
    const kk = Math.max(1.1, Math.min(k, 18));
    const tx = libreX + libreW / 2 - (b.x + b.width / 2) * kk;
    const ty = libreY + libreH / 2 - (b.y + b.height / 2) * kk;
    capaZoom.setAttribute('transform', `translate(${tx} ${ty}) scale(${kk})`);
    gInset.style.display = id === CANARIAS_CCAA ? '' : 'none';
    zonaZoom = id;
  }
  function reset() {
    capaZoom.setAttribute('transform', 'translate(0 0) scale(1)');
    gInset.style.display = '';
    zonaZoom = null;
  }

  /* --- interacción --- */
  function objetivo(ev) {
    const t = ev.target.closest('[data-id]');
    return t ? { nivel: t.dataset.nivel, id: t.dataset.id } : null;
  }
  svg.addEventListener('click', ev => {
    const o = objetivo(ev); if (!o) return;
    if (o.nivel === 'ccaa' && !estado.zoom && estado.nivel === 'ccaa') alEntrar(o.id);
    else alSeleccionar(o.nivel, o.id);
  });
  svg.addEventListener('keydown', ev => {
    if (ev.key === 'Enter' || ev.key === ' ') {
      const o = objetivo(ev); if (!o) return;
      ev.preventDefault();
      if (o.nivel === 'ccaa' && !estado.zoom && estado.nivel === 'ccaa') alEntrar(o.id);
      else alSeleccionar(o.nivel, o.id);
    }
    if (ev.key === 'Escape' && estado.zoom) { ev.preventDefault(); alSalir(); }
  });
  svg.addEventListener('focusin', ev => {
    const o = objetivo(ev);
    if (o) alSeleccionar(o.nivel, o.id, true);
  });

  /* --- tamaño --- */
  function medir() {
    const r = svg.getBoundingClientRect();
    W = Math.max(320, Math.round(r.width));
    H = Math.max(360, Math.round(r.height));
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const estrecho = window.matchMedia('(max-width: 860px)').matches;
    const ficha = document.querySelector('.hud-info');
    const altoFicha = (ficha ? ficha.offsetHeight : 150) + 20;
    // Reservamos columna izquierda (leyenda + ficha) y carril derecho (ranking);
    // el mapa ocupa todo lo demás, y Canarias va en el hueco que queda libre.
    const pad = estrecho
      ? { t: altoFicha + 10, r: 12, b: 64, l: 12,
          insAncho: Math.min(190, W * 0.46), insX: 12, insY: H - 64 - Math.min(190, W * 0.46) * 0.44 }
      : { t: 14, r: 262, b: 16, l: 248,
          insAncho: 224, insX: 14, insY: 14 };
    padAct = pad;
    dibujar(pad);
    if (zonaZoom) irA(zonaZoom, 'ccaa');
  }

  let t = null;
  const ro = new ResizeObserver(() => { clearTimeout(t); t = setTimeout(medir, 120); });
  ro.observe(svg);
  medir();

  return { pintar, irA, reset, medir, get escalaActual() { return estado ? pintar(estado) : null; } };
}

export { SEQ, DIV, SIN_DATO };
