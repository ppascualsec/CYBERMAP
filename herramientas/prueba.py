"""Prueba la web en un navegador real, a tamaño de escritorio y de móvil."""
import json, sys
from playwright.sync_api import sync_playwright

URL = "http://127.0.0.1:8777/index.html"
TAMANOS = [("escritorio", 1440, 900), ("movil", 390, 844)]
problemas, notas = [], []


def mide(page, sel):
    return page.evaluate(
        """s => { const e = document.querySelector(s); if (!e) return null;
             const r = e.getBoundingClientRect();
             return {x:Math.round(r.x), y:Math.round(r.y), w:Math.round(r.width), h:Math.round(r.height)}; }""", sel)


def solapan(a, b, margen=0):
    if not a or not b:
        return False
    return (a["x"] < b["x"] + b["w"] - margen and b["x"] < a["x"] + a["w"] - margen
            and a["y"] < b["y"] + b["h"] - margen and b["y"] < a["y"] + a["h"] - margen)


with sync_playwright() as pw:
    nav = pw.chromium.launch()
    for nombre, an, al in TAMANOS:
        pag = nav.new_page(viewport={"width": an, "height": al},
                           is_mobile=(nombre == "movil"), has_touch=(nombre == "movil"))
        errores = []
        pag.on("console", lambda m: m.type == "error" and errores.append(m.text[:200]))
        pag.on("pageerror", lambda e: errores.append("uncaught: " + str(e)[:200]))
        pag.goto(URL, wait_until="networkidle")
        pag.wait_for_timeout(800)

        if errores:
            problemas.append(f"[{nombre}] errores de consola: {errores}")

        # 1 · el mapa ocupa la primera pantalla
        consola = mide(pag, ".consola")
        if abs(consola["h"] - al) > 4:
            problemas.append(f"[{nombre}] la consola mide {consola['h']} y la pantalla {al}")
        svg = mide(pag, "#mapa")
        ocupa = svg["w"] * svg["h"] / (an * al)
        notas.append(f"[{nombre}] el lienzo del mapa ocupa el {ocupa*100:.0f} % de la primera pantalla")
        if ocupa < 0.55:
            problemas.append(f"[{nombre}] el mapa sólo ocupa el {ocupa*100:.0f} %")

        # 2 · nada se sale de la pantalla
        for sel in [".columna-izq", ".hud-rank", ".hud-info", ".barra"]:
            r = mide(pag, sel)
            if r and (r["y"] + r["h"] > al + 2 or r["x"] + r["w"] > an + 2 or r["x"] < -2 or r["y"] < -2):
                problemas.append(f"[{nombre}] {sel} se sale: {r} (pantalla {an}x{al})")
        if pag.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1"):
            problemas.append(f"[{nombre}] hay desbordamiento horizontal")

        # 3 · el inserto de Canarias no queda debajo de ningún panel
        ins = pag.evaluate("""() => { const r = document.querySelector('.caja-inset'); if (!r) return null;
             const b = r.getBoundingClientRect();
             return {x:Math.round(b.x), y:Math.round(b.y), w:Math.round(b.width), h:Math.round(b.height)}; }""")
        if not ins:
            problemas.append(f"[{nombre}] no se dibuja el inserto de Canarias")
        else:
            for sel in [".columna-izq", ".hud-rank", ".hud-info"]:
                r = mide(pag, sel)
                if r and r["h"] > 0 and solapan(ins, r, 8):
                    problemas.append(f"[{nombre}] el inserto de Canarias queda bajo {sel}")

        # 4 · se pintan todos los territorios
        n = pag.evaluate("document.querySelectorAll('#mapa [data-capa=\"ccaa\"] path.zona').length")
        np = pag.evaluate("document.querySelectorAll('#mapa [data-capa=\"prov\"] path.zona').length")
        if n != 19 or np != 52:
            problemas.append(f"[{nombre}] territorios dibujados: {n} comunidades y {np} provincias (esperaba 19 y 52)")
        sin = pag.evaluate("""[...document.querySelectorAll('[data-capa="prov"] path.zona')]
              .filter(p => p.getAttribute('fill') === '#16202f').map(p => p.dataset.id)""")
        if sin:
            problemas.append(f"[{nombre}] provincias sin color: {sin}")

        # 5 · zoom a una comunidad
        pag.click("#btnAragon")
        pag.wait_for_timeout(1000)
        tr = pag.evaluate("document.getElementById('capaZoom').getAttribute('transform')")
        if "scale(1)" in (tr or "") or not tr:
            problemas.append(f"[{nombre}] el zoom a Aragón no se aplica (transform={tr})")
        visibles = pag.evaluate("""[...document.querySelectorAll('[data-capa="prov"] path.zona')]
              .filter(p => p.style.display !== 'none' && !p.classList.contains('apagada')).map(p => p.dataset.id).sort()""")
        if visibles != ["22", "44", "50"]:
            problemas.append(f"[{nombre}] al ampliar Aragón se ven {visibles}, esperaba Huesca, Teruel y Zaragoza")
        if not pag.evaluate("!document.getElementById('btnVolver').hidden"):
            problemas.append(f"[{nombre}] no aparece el botón de volver")
        pag.screenshot(path=f"captura-{nombre}-zoom.png")

        # 6 · volver, y cambio de año y métrica
        pag.click("#btnVolver"); pag.wait_for_timeout(700)
        pag.click("#selAno button:nth-child(5)")   # 2026p
        pag.wait_for_timeout(400)
        badge = pag.inner_text("#badgeSerie")
        if "BALANCE" not in badge:
            problemas.append(f"[{nombre}] en 2026 la etiqueta de serie dice «{badge}»")
        cifra26 = pag.inner_text("#fichaCifra")
        pag.click('#selMetrica button[data-met="var"]'); pag.wait_for_timeout(400)
        ncolores = pag.evaluate("document.querySelectorAll('#leyTiras i').length")
        if ncolores != 5:
            problemas.append(f"[{nombre}] la leyenda divergente tiene {ncolores} tramos, esperaba 5")
        pag.click('#selMetrica button[data-met="tasa"]')
        pag.click("#selAno button:nth-child(4)"); pag.wait_for_timeout(400)

        # 7 · teclado
        pag.keyboard.press("Tab")
        for _ in range(40):
            act = pag.evaluate("document.activeElement?.classList?.contains('zona')")
            if act:
                break
            pag.keyboard.press("Tab")
        if not pag.evaluate("document.activeElement?.classList?.contains('zona')"):
            problemas.append(f"[{nombre}] no se llega al mapa con el tabulador")
        else:
            etq = pag.evaluate("document.activeElement.getAttribute('aria-label')")
            notas.append(f"[{nombre}] el tabulador llega al mapa: «{etq}»")
            pag.keyboard.press("Enter"); pag.wait_for_timeout(700)

        # 8 · gráficos
        pag.evaluate("window.scrollTo(0, document.body.scrollHeight)")
        pag.wait_for_timeout(900)
        svgs = pag.evaluate("document.querySelectorAll('.graf svg').length")
        vacios = pag.evaluate("""[...document.querySelectorAll('.graf')]
              .filter(g => !g.querySelector('svg') && !g.querySelector('i')).map(g => g.id)""")
        notas.append(f"[{nombre}] {svgs} gráficos dibujados")
        if vacios:
            problemas.append(f"[{nombre}] gráficos vacíos: {vacios}")
        # 8b · ninguna marca ni etiqueta se sale de su gráfico
        fuera = pag.evaluate("""() => {
            const malos = [];
            for (const svg of document.querySelectorAll('.graf svg')) {
              const vb = svg.viewBox.baseVal;
              for (const n of svg.querySelectorAll('rect,circle,path,text')) {
                if (n.getAttribute('fill') === 'transparent') continue;
                let b; try { b = n.getBBox(); } catch (e) { continue; }
                if (b.width === 0 && b.height === 0) continue;
                if (b.y < vb.y - 1.5 || b.y + b.height > vb.y + vb.height + 1.5 ||
                    b.x < vb.x - 1.5 || b.x + b.width > vb.x + vb.width + 1.5)
                  malos.push((svg.getAttribute('aria-label')||'?').slice(0,40) + ' :: <' + n.tagName +
                             '> ' + (n.textContent||'').slice(0,12) +
                             ' y=' + Math.round(b.y) + '..' + Math.round(b.y+b.height) +
                             ' x=' + Math.round(b.x) + '..' + Math.round(b.x+b.width) +
                             ' / caja ' + Math.round(vb.width) + 'x' + Math.round(vb.height));
              }
            }
            return [...new Set(malos)].slice(0, 12);
          }""")
        if fuera:
            problemas.append(f"[{nombre}] marcas fuera de su gráfico: {fuera}")

        tablas = pag.evaluate("document.querySelectorAll('details.tabla table').length")
        notas.append(f"[{nombre}] {tablas} tablas equivalentes para lectores de pantalla")
        inc = pag.evaluate("document.querySelectorAll('#inc article').length")
        if inc != 6:
            problemas.append(f"[{nombre}] hay {inc} incidentes, esperaba 6")

        pag.evaluate("window.scrollTo(0,0)"); pag.wait_for_timeout(500)
        pag.screenshot(path=f"captura-{nombre}.png")
        pag.screenshot(path=f"captura-{nombre}-completa.png", full_page=True)
        pag.close()
    nav.close()

print(json.dumps({"problemas": problemas, "notas": notas}, ensure_ascii=False, indent=1))
sys.exit(1 if problemas else 0)
