# CYBERMAP España

Observatorio visual de la cibercriminalidad registrada en España, con foco en Aragón
y Zaragoza sin perder la visión nacional. Web estática: no necesita servidor ni base
de datos, funciona tal cual en GitHub Pages.

## Qué cuenta y qué no

**Hechos conocidos** son infracciones penales registradas por las fuerzas y cuerpos de
seguridad. No son ataques detectados, ni intentos, ni incidentes técnicos, ni la cifra
real de víctimas: lo que no se denuncia no aparece. Un pico en el mapa puede indicar más
delito, más denuncia o mejor registro, y la estadística por sí sola no distingue entre
las tres cosas.

## Las dos series, que no se mezclan

| | Serie anual de cibercriminalidad | Balance trimestral de criminalidad |
|---|---|---|
| Carácter | consolidada | provisional |
| Cobertura en la web | 2021–2025 | enero–septiembre 2026 |
| Detalle | 52 provincias, 19 comunidades, 8 tipologías penales, esclarecidos, víctimas, detenidos | 52 provincias, 19 comunidades, estafas informáticas y otros ciberdelitos |
| Dónde se usa | mapa 2022–2025 y todo el bloque analítico | **sólo** la vista de 2026, comparada contra enero–septiembre de 2025 del mismo balance |

No son intercambiables: el balance cerró 2025 en 489.248 ciberdelitos y el informe
anual, en 488.426. Para 2023 y 2024, una vez consolidadas, ambas coinciden. Cada bloque
de la página lleva la etiqueta de la serie de la que sale.

## Estructura

```
index.html            una sola página
css/app.css           estilos
js/data.js            carga de datos, métricas y formato
js/map.js             mapa: proyección compuesta, zoom y teclado
js/charts.js          gráficos SVG propios, con globo de valor y tabla equivalente
js/app.js             estado, mandos, secciones
data/*.json           datos ya verificados
data/geo/*.json       geometría (es-atlas), dentro del repositorio
vendor/*.js           d3-array, d3-geo y topojson-client, dentro del repositorio
herramientas/         generación de datos y pruebas
datos-fuente/         lo descargado de las fuentes oficiales, sin tocar
```

No hay CDN ni paso de compilación: el código se lee y se edita tal cual.
Las dependencias suman 64 KB (en vez de los 276 KB de D3 completo, del que sólo
se usaban tres funciones).

## Regenerar los datos

```bash
node herramientas/build-data.js
```

Lee `datos-fuente/` y escribe `data/*.json`. **Comprueba las sumas y aborta si no
cuadran**: provincias + «en el extranjero» = nacional, comunidades + «en el extranjero»
= nacional, la suma de las provincias de cada comunidad = esa comunidad, y lo mismo para
las ocho tipologías. Hoy todas las diferencias son cero.

## Probar

```bash
python3 -m http.server 8777          # desde esta carpeta
python3 herramientas/prueba.py       # en Chromium, a 1440x900 y a 390x844
```

La prueba verifica que no hay errores de consola, que el mapa ocupa la primera pantalla,
que ningún panel se sale, que se dibujan 19 comunidades y 52 provincias sin huecos, que el
zoom a una comunidad muestra sus provincias, que el tabulador llega al mapa, que ninguna
marca se sale de su gráfico y que cada gráfico tiene tabla equivalente.

## Detalles que conviene no perder

- **El id 20 es Gipuzkoa** en `provinces.json` y **Gibraltar** en `autonomous_regions.json`.
  Filtrar ambos ficheros con la misma lista de exclusión borra Gipuzkoa del mapa.
- **Los 2.657 hechos** que faltan al sumar las comunidades de 2025 son la categoría
  «en el extranjero»: delitos registrados en España pero cometidos fuera, que no se
  asignan a provincia. 4.704 en 2023 y 3.495 en 2024.
- **El esclarecimiento no se puede comparar entre territorios.** Gipuzkoa declara 56
  hechos esclarecidos sobre 8.211 y Álava 58 sobre 4.589, frente a los 10.050 de Madrid:
  la diferencia está en cómo vuelcan el dato los cuerpos policiales.
- **Las cifras se revisan entre publicaciones.** Enero–diciembre de 2023 se publicó como
  470.388 y se revisó a 472.260.
- **El color del mapa usa cortes por cuantiles.** Con Madrid y Barcelona en cabeza, una
  escala lineal dejaría a casi toda España en el primer tramo.
- La paleta de datos (`--s1` `#1fae97`, `--s2` `#e8705a`, `--s3` `#338ced`) está validada
  para daltonismo sobre fondo oscuro: todos los pares superan ΔE 8.

## Fuentes

- Ministerio del Interior — [Portal Estadístico de Criminalidad](https://estadisticasdecriminalidad.ses.mir.es/publico/portalestadistico/):
  serie anual de cibercriminalidad y balances trimestrales, en datos abiertos.
- Ministerio del Interior — [Informe sobre la Cibercriminalidad en España 2025](https://www.interior.gob.es/opencms/es/detalle/articulo/Los-ciberdelitos-representaron-en-2025-casi-el-20-por-ciento-de-la-criminalidad-total-en-Espana/).
- INE — [población por provincias a 1 de enero](https://www.ine.es/jaxiT3/Tabla.htm?t=73024), tabla 73024.
- Geometría: [es-atlas](https://www.npmjs.com/package/es-atlas).

Estadística oficial disponible hasta el 30/09/2026 en el balance trimestral y hasta el
31/12/2025 en la serie anual.
