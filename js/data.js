/* Modelo de datos de CYBERMAP.
   Dos series oficiales, nunca mezcladas dentro de una misma vista:
     · "anual"   Serie anual de cibercriminalidad (Informe). 2021-2025, consolidada.
     · "balance" Balance trimestral de criminalidad.        2026 ene-sep, provisional.
   El año 2026 usa exclusivamente la serie del balance y se compara contra
   ene-sep de 2025 de esa misma serie, nunca contra un año completo. */

export const D = {
  terr: null, anual: null, balance: null, contexto: null, incidentes: null,
  geo: { ccaa: null, prov: null }
};

/* años que ofrece el selector del mapa */
export const ANOS = [2022, 2023, 2024, 2025, 2026];
export const ANO_BALANCE = 2026;

export const SERIE = {
  2022: 'anual', 2023: 'anual', 2024: 'anual', 2025: 'anual', 2026: 'balance'
};

export const ETIQUETA_PERIODO = {
  2022: 'año 2022', 2023: 'año 2023', 2024: 'año 2024', 2025: 'año 2025',
  2026: 'enero–septiembre 2026'
};

const IDX_ANUAL = { 2021: 0, 2022: 1, 2023: 2, 2024: 3, 2025: 4 };

export async function cargar(base = 'data/') {
  const j = async f => {
    const r = await fetch(base + f);
    if (!r.ok) throw new Error(`No se pudo cargar ${f} (${r.status})`);
    return r.json();
  };
  const [terr, anual, balance, contexto, incidentes, gc, gp] = await Promise.all([
    j('territorios.json'), j('anual.json'), j('balance.json'),
    j('contexto.json'), j('incidentes.json'),
    j('geo/autonomous_regions.json'), j('geo/provinces.json')
  ]);
  Object.assign(D, { terr, anual, balance, contexto, incidentes });
  D.geo.ccaa = gc; D.geo.prov = gp;
  return D;
}

/* ── acceso básico ───────────────────────────────────────────── */

export const nombre = (nivel, id) =>
  (nivel === 'prov' ? D.terr.prov : D.terr.ccaa)[id]?.n ?? id;

export const ids = nivel => Object.keys(nivel === 'prov' ? D.terr.prov : D.terr.ccaa);

export function poblacion(nivel, id, ano) {
  const t = (nivel === 'prov' ? D.terr.prov : D.terr.ccaa)[id];
  if (!t) return null;
  const i = D.terr.pobAnos.indexOf(Math.min(ano, 2026));
  return i < 0 ? null : t.pob[i];
}

/** Hechos conocidos del territorio en ese año, en la serie que corresponda. */
export function hechos(nivel, id, ano) {
  if (SERIE[ano] === 'balance') {
    const r = (nivel === 'prov' ? D.balance.prov : D.balance.ccaa)[id];
    return r ? r.s2026[0] : null;
  }
  const r = (nivel === 'prov' ? D.anual.prov : D.anual.ccaa)[id];
  return r ? r[IDX_ANUAL[ano]] : null;
}

/** Valor del periodo anterior comparable, dentro de la MISMA serie. */
export function hechosPrevio(nivel, id, ano) {
  if (SERIE[ano] === 'balance') {
    const r = (nivel === 'prov' ? D.balance.prov : D.balance.ccaa)[id];
    return r ? r.s2025[0] : null;            // ene-sep 2025, mismo balance
  }
  const i = IDX_ANUAL[ano] - 1;
  if (i < 0) return null;
  const r = (nivel === 'prov' ? D.anual.prov : D.anual.ccaa)[id];
  return r ? r[i] : null;
}

/** Métrica pedida. 'tasa' por 100.000 habitantes, 'casos', 'var' en %. */
export function metrica(nivel, id, ano, m) {
  const h = hechos(nivel, id, ano);
  if (h == null) return null;
  if (m === 'casos') return h;
  if (m === 'tasa') {
    const p = poblacion(nivel, id, ano);
    return p ? h / p * 1e5 : null;
  }
  if (m === 'var') {
    const p = hechosPrevio(nivel, id, ano);
    return p ? (h - p) / p * 100 : null;
  }
  return null;
}

/** Ranking completo de un nivel, ordenado de mayor a menor. */
export function ranking(nivel, ano, m) {
  return ids(nivel)
    .map(id => ({ id, n: nombre(nivel, id), v: metrica(nivel, id, ano, m) }))
    .filter(o => o.v != null)
    .sort((a, b) => b.v - a.v);
}

/** Serie histórica de un territorio, serie anual (2021-2025) + balance 2026. */
export function historico(nivel, id) {
  const r = (nivel === 'prov' ? D.anual.prov : D.anual.ccaa)[id];
  const b = (nivel === 'prov' ? D.balance.prov : D.balance.ccaa)[id];
  return {
    anual: r ? [2021, 2022, 2023, 2024, 2025].map((y, i) => ({ y, v: r[i] })) : [],
    sep: b ? [{ y: 2025, v: b.s2025[0] }, { y: 2026, v: b.s2026[0] }] : []
  };
}

/* Nombres cortos para el eje; el completo se mantiene en el globo y en la tabla. */
export const TIPO_CORTO = {
  'Fraude informático': 'Fraude informático',
  'Falsificación informática': 'Falsificación',
  'Amenazas y coacciones': 'Amenazas y coacciones',
  'Acceso e interceptación ilícita': 'Acceso ilícito',
  'Delitos sexuales': 'Delitos sexuales',
  'Interferencia en datos y sistemas': 'Interferencia en datos',
  'Contra el honor': 'Contra el honor',
  'Contra la propiedad industrial/intelectual': 'Propiedad ind./intel.'
};

/** Desglose por tipología penal de 2025 (serie anual). Fraude aparte. */
export function tipologias(nivel, id) {
  const t = id == null
    ? D.anual.tipos.nac
    : (nivel === 'prov' ? D.anual.tipos.prov : D.anual.tipos.ccaa)[id];
  if (!t) return null;
  const labels = D.anual.tipos.labels;
  return {
    fraude: { label: labels[0], v: t[0] },
    resto: labels.slice(1).map((label, i) => ({ label: TIPO_CORTO[label] ?? label, completo: label, v: t[i + 1] }))
      .sort((a, b) => b.v - a.v),
    total: t.reduce((a, b) => a + b, 0)
  };
}

/** Estafas informáticas / otros ciberdelitos en ene-sep 2026 (serie balance). */
export function balance2026(nivel, id) {
  const r = (nivel === 'prov' ? D.balance.prov : D.balance.ccaa)[id];
  if (!r) return null;
  const [c, e, o] = r.s2026, [c0, e0, o0] = r.s2025;
  return { total: c, estafas: e, otros: o, prev: c0, prevEstafas: e0, prevOtros: o0 };
}

export const esclarecidos2025 = id => D.anual.esclarecidos2025.prov[id] ?? null;

/** Esclarecidos de 2025: directo si es provincia, sumando sus provincias si es comunidad. */
export function esclarecidosTerritorio(nivel, id) {
  if (nivel === 'prov') return esclarecidos2025(id);
  const hijas = Object.keys(D.terr.prov).filter(p => D.terr.prov[p].ca === id);
  if (!hijas.length) return null;
  return hijas.reduce((a, p) => a + (esclarecidos2025(p) ?? 0), 0);
}

/* ── formato ─────────────────────────────────────────────────── */

export const fNum = n =>
  n == null ? '—' : Math.round(n).toLocaleString('es-ES', { useGrouping: true });

export const fDec = (n, d = 1) =>
  n == null ? '—' : n.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });

export const fPct = n =>
  n == null ? '—' : (n > 0 ? '+' : '') + fDec(n, 1) + ' %';

export const UNIDAD = { tasa: 'por 100.000 hab.', casos: 'hechos conocidos', var: '% interanual' };

/* provincias de población pequeña: la tasa por 100.000 salta mucho con pocos casos */
export const POCA_POBLACION = 200000;
export const esPocaPoblacion = (nivel, id, ano) =>
  nivel === 'prov' && (poblacion(nivel, id, ano) ?? 1e9) < POCA_POBLACION;

export const ARAGON = { ccaa: ['02'], prov: ['22', '44', '50'] };
export const esAragon = (nivel, id) => ARAGON[nivel].includes(id);
