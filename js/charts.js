/* Gráficos SVG de CYBERMAP.
   Sin dependencias. Cada gráfico trae capa de hover (ratón y tacto),
   leyenda cuando hay dos o más series y una tabla equivalente para lectores
   de pantalla y para quien prefiera el número al dibujo. */

const NS = 'http://www.w3.org/2000/svg';
const el = (t, a = {}, txt) => {
  const n = document.createElementNS(NS, t);
  for (const k in a) if (a[k] != null) n.setAttribute(k, a[k]);
  if (txt != null) n.textContent = txt;
  return n;
};
const fmt = n => n == null ? '—' : (+n).toLocaleString('es-ES', { maximumFractionDigits: 1 });

const TINTA_2 = 'var(--ink-3)';

/* escala lineal sencilla */
const lin = (d0, d1, r0, r1) => v => r0 + (v - d0) / ((d1 - d0) || 1) * (r1 - r0);

/* ticks “redondos” */
function ticks(max, n = 4, min = 0) {
  if (!(max > min)) return [min, min + 1];
  const bruto = (max - min) / n;
  const mag = Math.pow(10, Math.floor(Math.log10(bruto || 1)));
  const paso = [1, 2, 2.5, 5, 10].map(x => x * mag).find(x => x >= bruto) || mag * 10;
  const base = Math.floor(min / paso) * paso;
  const tope = Math.ceil(max / paso) * paso;          // el eje SIEMPRE llega al máximo
  const out = [];
  for (let v = base; v <= tope + paso * 1e-9; v += paso) out.push(v);
  return out;
}

const abrev = v => {
  const a = Math.abs(v);
  if (a >= 1e6) return (v / 1e6).toLocaleString('es-ES', { maximumFractionDigits: 1 }) + 'M';
  if (a >= 1e4) return Math.round(v / 1000) + 'k';          // 35.695 -> 36k
  if (a >= 1000) return (v / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 }) + 'k';  // 1.500 -> 1,5k
  return fmt(v);
};

/* ── andamiaje común ───────────────────────────────────────── */

function montar(cont, dibuja, { tabla, leyenda } = {}) {
  cont.classList.add('graf');
  cont.replaceChildren();

  if (leyenda && leyenda.length > 1) {
    const l = document.createElement('div');
    l.className = 'leyenda';
    for (const s of leyenda) {
      const sp = document.createElement('span');
      const i = document.createElement('i'); i.style.background = s.color;
      sp.append(i, document.createTextNode(s.nombre));
      l.append(sp);
    }
    cont.append(l);
  }

  const caja = document.createElement('div');
  caja.style.position = 'relative';
  cont.append(caja);

  const globo = document.createElement('div');
  globo.className = 'globo';
  globo.setAttribute('role', 'status');
  caja.append(globo);

  const pintar = () => {
    const w = Math.max(260, Math.round(caja.getBoundingClientRect().width) || 360);
    const svg = dibuja(w, globo, caja);
    const viejo = caja.querySelector('svg');
    if (viejo) viejo.remove();
    caja.prepend(svg);
  };
  pintar();

  let t;
  new ResizeObserver(() => { clearTimeout(t); t = setTimeout(pintar, 140); }).observe(caja);

  if (tabla) {
    const d = document.createElement('details');
    d.className = 'tabla';
    d.innerHTML = `<summary>VER LOS DATOS EN TABLA</summary>${tabla}`;
    cont.append(d);
  }
}

/** Zona sensible al ratón y al tacto.
    Al tocar, el navegador lanza un «leave» justo después de levantar el dedo,
    así que en ese caso el globo no se cierra al salir: se cierra solo. */
function sensible(zona, muestra, oculta) {
  let tactil = false, reloj = null;
  const mostrar = ev => {
    tactil = ev.pointerType === 'touch';
    clearTimeout(reloj);
    muestra(ev);
    if (tactil) reloj = setTimeout(oculta, 3500);
  };
  zona.addEventListener('pointerenter', ev => { if (ev.pointerType !== 'touch') mostrar(ev); });
  zona.addEventListener('pointerdown', mostrar);
  const salir = () => { if (!tactil) oculta(); };
  zona.addEventListener('pointerleave', salir);
  zona.addEventListener('pointercancel', salir);
}

function colocaGlobo(globo, caja, x, y, html) {
  globo.innerHTML = html;
  globo.classList.add('ver');
  const r = caja.getBoundingClientRect(), g = globo.getBoundingClientRect();
  let gx = x + 14, gy = y - g.height - 10;
  if (gx + g.width > r.width) gx = x - g.width - 14;
  if (gy < 0) gy = y + 16;
  globo.style.left = Math.max(0, gx) + 'px';
  globo.style.top = Math.max(0, gy) + 'px';
}

const tablaHTML = (cabeceras, filas) =>
  `<table><thead><tr>${cabeceras.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead>` +
  `<tbody>${filas.map(f => `<tr><th scope="row">${f[0]}</th>${f.slice(1).map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;

/* ── barras verticales (una serie) ─────────────────────────── */

export function barras(cont, { etiquetas, valores, color = 'var(--s1)', destacarUltima = true, unidad = '', formato = fmt, titulo }) {
  montar(cont, (W, globo, caja) => {
    const H = Math.max(170, Math.min(230, W * 0.52));
    const m = { t: 22, r: 6, b: 26, l: 38 };
    const max = Math.max(...valores.filter(v => v != null), 1);
    const tk = ticks(max);
    const topo = tk[tk.length - 1];
    const x = i => m.l + (W - m.l - m.r) * (i + 0.5) / etiquetas.length;
    const y = lin(0, topo, H - m.b, m.t);
    const bw = Math.min(46, (W - m.l - m.r) / etiquetas.length - 8);

    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': titulo || 'Gráfico de barras' });

    for (const t of tk) {
      svg.append(el('line', { class: 'rejilla-linea', x1: m.l, x2: W - m.r, y1: y(t), y2: y(t) }));
      svg.append(el('text', { class: 'eje', x: m.l - 6, y: y(t) + 3, 'text-anchor': 'end' }, abrev(t)));
    }

    valores.forEach((v, i) => {
      if (v == null) return;
      const alto = Math.max(1, (H - m.b) - y(v));
      const c = destacarUltima && i === valores.length - 1 ? 'var(--accent)' : color;
      const r = el('rect', {
        class: 'marca', x: x(i) - bw / 2, y: y(v), width: bw, height: alto, rx: 4, fill: c
      });
      svg.append(r);
      svg.append(el('text', { class: 'eje', x: x(i), y: y(v) - 5, 'text-anchor': 'middle' }, abrev(v)));
      svg.append(el('text', { class: 'eje', x: x(i), y: H - 8, 'text-anchor': 'middle' }, etiquetas[i]));

      const zona = el('rect', {
        x: x(i) - (W - m.l - m.r) / etiquetas.length / 2, y: m.t,
        width: (W - m.l - m.r) / etiquetas.length, height: H - m.b - m.t, fill: 'transparent'
      });
      sensible(zona, ev => {
        const b = caja.getBoundingClientRect();
        colocaGlobo(globo, caja, ev.clientX - b.left, ev.clientY - b.top,
          `<b>${etiquetas[i]}</b><div class="ln"><span><i class="pt" style="background:${c}"></i>${formato(v)}</span><span>${unidad}</span></div>`);
      }, () => globo.classList.remove('ver'));
      svg.append(zona);
    });
    return svg;
  }, {
    tabla: tablaHTML(['Periodo', 'Valor'], etiquetas.map((e, i) => [e, formato(valores[i])]))
  });
}

/* ── líneas superpuestas (varias series) ───────────────────── */

export function lineas(cont, { etiquetas, series, unidad = '', formato = fmt, titulo, desdeCero = true }) {
  montar(cont, (W, globo, caja) => {
    const H = Math.max(190, Math.min(250, W * 0.56));
    const largo = Math.max(...series.map(s => s.nombre.length));
    const m = { t: 16, r: Math.min(120, Math.max(16, largo * 6 + 14)), b: 26, l: 42 };
    const todos = series.flatMap(s => s.valores).filter(v => v != null);
    const alto0 = Math.max(...todos, 1), bajo0 = Math.min(...todos);
    const tk = desdeCero ? ticks(alto0) : ticks(alto0, 4, bajo0 - (alto0 - bajo0) * 0.25);
    const topo = tk[tk.length - 1], suelo = tk[0];
    const x = i => m.l + (W - m.l - m.r) * (etiquetas.length === 1 ? 0.5 : i / (etiquetas.length - 1));
    const y = lin(suelo, topo, H - m.b, m.t);

    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': titulo || 'Gráfico de líneas' });
    for (const t of tk) {
      svg.append(el('line', { class: 'rejilla-linea', x1: m.l, x2: W - m.r, y1: y(t), y2: y(t) }));
      svg.append(el('text', { class: 'eje', x: m.l - 6, y: y(t) + 3, 'text-anchor': 'end' }, abrev(t)));
    }
    etiquetas.forEach((e, i) =>
      svg.append(el('text', { class: 'eje', x: x(i), y: H - 8, 'text-anchor': 'middle' }, e)));

    const foco = el('line', { class: 'rejilla-linea', y1: m.t, y2: H - m.b, stroke: 'var(--line-2)', opacity: 0 });
    svg.append(foco);

    for (const s of series) {
      const pts = s.valores.map((v, i) => v == null ? null : [x(i), y(v)]).filter(Boolean);
      if (pts.length > 1) {
        svg.append(el('path', {
          d: 'M' + pts.map(p => p[0] + ' ' + p[1]).join('L'),
          fill: 'none', stroke: s.color, 'stroke-width': 2,
          'stroke-linecap': 'round', 'stroke-linejoin': 'round',
          'stroke-dasharray': s.discontinua ? '5 4' : null
        }));
      }
      pts.forEach(p => svg.append(el('circle', { cx: p[0], cy: p[1], r: 4, fill: s.color, stroke: 'var(--panel)', 'stroke-width': 2 })));
    }
    // etiquetas directas al final de cada línea, separadas para que no se pisen
    if (series.length > 1) {
      const fin = series.map(s => {
        const u = s.valores.map((v, i) => [v, i]).filter(([v]) => v != null).pop();
        return u ? { s, x: x(u[1]) + 7, y: y(u[0]) + 3 } : null;
      }).filter(Boolean).sort((a, b) => a.y - b.y);
      fin.forEach((f, i) => { if (i && f.y - fin[i - 1].y < 12) f.y = fin[i - 1].y + 12; });
      fin.forEach(f => svg.append(el('text',
        { class: 'eje', x: f.x, y: Math.min(f.y, H - m.b), fill: f.s.color, 'text-anchor': 'start' }, f.s.nombre)));
    }

    const zona = el('rect', { x: m.l, y: m.t, width: W - m.l - m.r, height: H - m.b - m.t, fill: 'transparent' });
    const mover = ev => {
      const b = caja.getBoundingClientRect();
      const px = (ev.clientX - b.left) / b.width * W;
      let i = Math.round((px - m.l) / ((W - m.l - m.r) || 1) * (etiquetas.length - 1));
      i = Math.max(0, Math.min(etiquetas.length - 1, i));
      foco.setAttribute('x1', x(i)); foco.setAttribute('x2', x(i)); foco.setAttribute('opacity', 1);
      const ln = series.filter(s => s.valores[i] != null).map(s =>
        `<div class="ln"><span><i class="pt" style="background:${s.color}"></i>${s.nombre}</span><span>${formato(s.valores[i])}</span></div>`).join('');
      colocaGlobo(globo, caja, ev.clientX - b.left, ev.clientY - b.top, `<b>${etiquetas[i]} ${unidad}</b>${ln}`);
    };
    let tactil = false, reloj = null;
    const cerrar = () => { globo.classList.remove('ver'); foco.setAttribute('opacity', 0); };
    const conTacto = ev => {
      tactil = ev.pointerType === 'touch';
      mover(ev);
      if (tactil) { clearTimeout(reloj); reloj = setTimeout(cerrar, 3500); }
    };
    zona.addEventListener('pointermove', conTacto);
    zona.addEventListener('pointerdown', conTacto);
    zona.addEventListener('pointerleave', () => { if (!tactil) cerrar(); });
    svg.append(zona);
    return svg;
  }, {
    leyenda: series.map(s => ({ nombre: s.nombre, color: s.color })),
    tabla: tablaHTML(['Periodo', ...series.map(s => s.nombre)],
      etiquetas.map((e, i) => [e, ...series.map(s => formato(s.valores[i]))]))
  });
}

/* ── barras horizontales (comparación de categorías) ───────── */

export function barrasH(cont, { items, color = 'var(--s1)', formato = fmt, unidad = '', titulo }) {
  montar(cont, (W, globo, caja) => {
    const fila = 26, m = { t: 6, r: 56, b: 6, l: Math.min(200, Math.max(118, W * 0.46)) };
    const CAR = 5.45;                                   // ancho aproximado por letra a 9px en DM Mono
    const cabe = Math.max(8, Math.floor((m.l - 12) / CAR));
    const corta = t => t.length > cabe ? t.slice(0, cabe - 1) + '…' : t;
    const H = m.t + m.b + items.length * fila;
    const max = Math.max(...items.map(i => i.v), 1);
    const x = lin(0, max, 0, W - m.l - m.r);
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': titulo || 'Gráfico de barras' });

    items.forEach((it, i) => {
      const yy = m.t + i * fila;
      const et = el('text', { class: 'eje', x: m.l - 10, y: yy + 15, 'text-anchor': 'end', fill: 'var(--ink-2)' }, corta(it.label));
      et.append(el('title', {}, it.completo ?? it.label));
      svg.append(et);
      svg.append(el('rect', { x: m.l, y: yy + 6, width: Math.max(2, x(it.v)), height: 12, rx: 4, fill: it.color || color, class: 'marca' }));
      svg.append(el('text', { class: 'eje', x: m.l + x(it.v) + 8, y: yy + 16 }, formato(it.v)));
      const z = el('rect', { x: 0, y: yy, width: W, height: fila, fill: 'transparent' });
      sensible(z, ev => {
        const b = caja.getBoundingClientRect();
        colocaGlobo(globo, caja, ev.clientX - b.left, ev.clientY - b.top,
          `<b>${it.completo ?? it.label}</b><div class="ln"><span>${formato(it.v)}</span><span>${unidad}</span></div>`);
      }, () => globo.classList.remove('ver'));
      svg.append(z);
    });
    return svg;
  }, { tabla: tablaHTML(['Tipología', 'Hechos conocidos'], items.map(i => [i.completo ?? i.label, formato(i.v)])) });
}

/* ── barras agrupadas (dos series) ─────────────────────────── */

export function barrasAgrupadas(cont, { etiquetas, series, formato = fmt, unidad = '', titulo }) {
  montar(cont, (W, globo, caja) => {
    const H = Math.max(190, Math.min(240, W * 0.55));
    const m = { t: 22, r: 8, b: 36, l: 44 };
    const todos = series.flatMap(s => s.valores).filter(v => v != null);
    const tk = ticks(Math.max(...todos, 1));
    const topo = tk[tk.length - 1];
    const paso = (W - m.l - m.r) / etiquetas.length;
    const bw = Math.min(20, (paso - 8) / series.length - 2);   // 2px de hueco entre barras
    const y = lin(0, topo, H - m.b, m.t);

    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': titulo || 'Gráfico de barras agrupadas' });
    for (const t of tk) {
      svg.append(el('line', { class: 'rejilla-linea', x1: m.l, x2: W - m.r, y1: y(t), y2: y(t) }));
      svg.append(el('text', { class: 'eje', x: m.l - 6, y: y(t) + 3, 'text-anchor': 'end' }, abrev(t)));
    }
    etiquetas.forEach((e, i) => {
      const cx = m.l + paso * (i + 0.5);
      const ancho = series.length * (bw + 2) - 2;
      series.forEach((s, k) => {
        const v = s.valores[i]; if (v == null) return;
        svg.append(el('rect', {
          class: 'marca', x: cx - ancho / 2 + k * (bw + 2), y: y(v),
          width: bw, height: Math.max(1, (H - m.b) - y(v)), rx: 4, fill: s.color
        }));
      });
      svg.append(el('text', { class: 'eje', x: cx, y: H - 20, 'text-anchor': 'middle' }, String(e)));

      const z = el('rect', { x: m.l + paso * i, y: m.t, width: paso, height: H - m.b - m.t, fill: 'transparent' });
      sensible(z, ev => {
        const b = caja.getBoundingClientRect();
        colocaGlobo(globo, caja, ev.clientX - b.left, ev.clientY - b.top,
          `<b>${e} ${unidad}</b>` + series.map(s =>
            `<div class="ln"><span><i class="pt" style="background:${s.color}"></i>${s.nombre}</span><span>${formato(s.valores[i])}</span></div>`).join(''));
      }, () => globo.classList.remove('ver'));
      svg.append(z);
    });
    return svg;
  }, {
    leyenda: series.map(s => ({ nombre: s.nombre, color: s.color })),
    tabla: tablaHTML(['Grupo', ...series.map(s => s.nombre)],
      etiquetas.map((e, i) => [e, ...series.map(s => formato(s.valores[i]))]))
  });
}

/* ── barra partida fraude / resto ──────────────────────────── */

export function barraPartida(cont, { a, b, formato = fmt }) {
  cont.classList.add('graf');
  cont.replaceChildren();
  const tot = a.v + b.v;
  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:flex;height:18px;border-radius:9px;overflow:hidden;gap:2px;margin:12px 0 10px';
  for (const s of [a, b]) {
    const i = document.createElement('i');
    i.style.cssText = `flex:${s.v};background:${s.color};display:block`;
    i.title = `${s.label}: ${formato(s.v)}`;
    wrap.append(i);
  }
  const pie = document.createElement('div');
  pie.className = 'leyenda';
  pie.style.fontSize = '11px';
  for (const s of [a, b])
    pie.insertAdjacentHTML('beforeend',
      `<span><i style="background:${s.color}"></i>${s.label} · ${formato(s.v)} · ${(s.v / tot * 100).toFixed(1).replace('.', ',')} %</span>`);
  cont.append(wrap, pie);
}
