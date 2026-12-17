"""Builds docs/guia/index.html (self-contained, phone friendly) and the WhatsApp PDF from the walkthrough screenshots.
Usage: bash scripts/capture-guide.sh ... first, then: python -X utf8 scripts/build-guide.py"""
import base64, io, os, pathlib, subprocess
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "guia"
PDF = OUT / "AMBIENTAR-guia-rapida.pdf"
CHROME = os.environ.get("AGENT_BROWSER_EXECUTABLE_PATH", r"C:\Program Files\Google\Chrome\Application\chrome.exe")


def shot(name, top=0.07, bottom=0.91):
    """A screenshot without the phone's bars: keeps the part between `top` and `bottom` (fractions of the height)."""
    im = Image.open(OUT / "img" / f"{name}.png").convert("RGB")
    im = im.crop((0, int(im.height * top), im.width, int(im.height * bottom)))
    im.thumbnail((600, 1400))
    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=84)
    return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()


def fig(name, caption, **crop):
    return f'<figure><img src="{shot(name, **crop)}" alt="{caption}"><figcaption>{caption}</figcaption></figure>'


def page(title, steps, figures="", note=""):
    items = "".join(f"<li>{s}</li>" for s in steps)
    return (f"<section><h2>{title}</h2><ol>{items}</ol>" + (f'<div class="figs">{figures}</div>' if figures else "")
            + (f'<p class="note">{note}</p>' if note else "") + "</section>")


pages = [
    page("Entrar", ["Abre <a href='https://ambientarpanama.com/entrar'>ambientarpanama.com/entrar</a>.",
                    "Toca <b>Continuar con Google</b> y elige la cuenta de AMBIENTAR.",
                    "En la pantalla de inicio están los cuatro botones principales."],
         fig("01-inicio", "Tu inicio", bottom=0.60)),
    page("Conectar Instagram y TikTok (una sola vez)", ["En <b>Buffer</b>, con tu cuenta, agrega Instagram y, si quieres, TikTok (gratis hasta 3 redes).",
                                               "En el panel: <b>Más</b> › <b>Instagram y otras cuentas</b>. Sigue los pasos; la clave se copia de Buffer y se pega ahí.",
                                               "Cada red debe decir <b>Listo para publicar</b>. Si sumas una después, toca <b>Actualizar redes</b>."],
         fig("02-conectar", "Antes", bottom=0.82) + fig("03-conectada", "Conectada", bottom=0.50)),
    page("Crear un video (Reel o TikTok)", ["Toca <b>Crear contenido</b> › <b>Video vertical</b>.",
                                            "Sube varias fotos o videos cortos y tócalos en el orden que quieras.",
                                            "Ponle título y toca <b>Crear video</b>."],
         fig("21-video-pedido", "El pedido", bottom=0.91) + fig("23-video-listo", "Listo para revisar", bottom=0.91),
         "Si el equipo de la oficina está apagado, el pedido espera y se hace solo cuando se encienda."),
    page("Crear un carrusel", ["<b>Crear contenido</b> › <b>Carrusel</b>.",
                               "Elige las fotos. Para antes y después, marca la casilla.",
                               "Cuando esté listo, toca <b>Revisar y publicar</b>."],
         fig("24-carrusel-pedido", "El pedido", bottom=0.91) + fig("25-carrusel-listo", "Listo", bottom=0.91)),
    page("Textos y campañas", ["<b>Textos</b>: cuenta la idea y elige redes e idioma. Tarda de 3 a 10 minutos.",
                               "<b>Campaña</b>: propone varias semanas; puedes pasarlas al calendario.",
                               "Lee siempre lo que escribe antes de publicar."],
         fig("26-textos", "Textos", bottom=0.91) + fig("27-campana", "Campaña", bottom=0.91)),
    page("Publicar una foto", ["En el inicio toca <b>Publicar una foto ahora</b> y sube una o varias fotos.",
                               "Toca <b>Sugerirme un texto</b> o escribe el tuyo.",
                               "Revisa cómo se verá."],
         fig("04-foto", "1. La foto", bottom=0.75) + fig("05-texto", "2. El texto", bottom=0.82)),
    page("Confirmar y publicar", ["Elige dónde y toca <b>Siguiente</b>.",
                                  "Elige <b>Ahora</b>.",
                                  "Toca <b>Sí, publicar ahora</b>. Ese toque es tu aprobación."],
         fig("08-cuando", "3. Confirmar") + fig("09-enviada", "Listo", bottom=0.55)),
    page("Programar para después", ["Toca <b>Programar publicación</b> y sigue los mismos pasos.",
                                    "Al final elige el día y la hora (hora de Panamá).",
                                    "Toca <b>Sí, programar</b>."],
         fig("10-programar", "Día y hora"), "Para cambiar o cancelar: en Programadas toca <b>Cancelar o cambiar fecha</b>."),
    page("¿Qué pasó con mis publicaciones?", ["Toca <b>Publicar</b> abajo.",
                                              "<b>Borradores</b>: sin enviar. <b>Programadas</b>: saldrán a su hora.",
                                              "Toca <b>Comprobar estado</b> para saber si de verdad salió. Solo entonces pasa a <b>Publicadas</b>.",
                                              "<b>Con problemas</b>: cada una dice qué hacer."],
         fig("11-programadas", "Programadas", bottom=0.72) + fig("12-publicadas", "Publicadas", bottom=0.75)),
    page("Si dice que Instagram no está conectado", ["No pierdes nada: toca <b>Guardar borrador</b>.",
                                                     "Toca <b>Ver cómo conectarlo</b> y sigue los pasos.",
                                                     "Si no lo consigues, escríbele a Greg."],
         fig("01-inicio", "El aviso amarillo", top=0.58)),
    page("Calendario y consultas de la web", ["<b>Ver calendario</b> muestra lo programado y publicado.",
                                              "Las consultas que llegan desde la página aparecen arriba en <b>Clientes</b>: toca <b>Agregar a clientes</b>."],
         fig("28-calendario", "Calendario", bottom=0.91)),
    page("Clientes y agenda", ["<b>Clientes</b> › <b>Nuevo cliente</b>: nombre y teléfono.",
                               "<b>Agenda</b> › <b>Agendar una cita</b>: cliente, día y hora.",
                               "Lo que viene aparece en tu inicio."],
         fig("13-cliente", "Nuevo cliente", bottom=0.82) + fig("14-agenda", "Mi agenda", bottom=0.60)),
    page("¿Dudas? Practica sin miedo", ["Toca <b>¿Cómo empiezo?</b> arriba: te guía paso a paso y puedes salir cuando quieras.",
                                        "En <b>Publicaciones</b> › <b>Practicar sin publicar</b> no se guarda ni se publica nada."],
         fig("20-recorrido-texto", "El recorrido guiado") + fig("17-practica", "Práctica terminada", bottom=0.55)),
]

CSS = """
*{box-sizing:border-box}body{margin:0;background:#F5F3EE;color:#282A28;font:16px/1.5 'Segoe UI',system-ui,sans-serif}
header,section{max-width:34rem;margin:0 auto;padding:1.25rem}
h1,h2{font-family:Georgia,serif;font-weight:400;line-height:1.2;margin:.2rem 0 .6rem}
h1{font-size:2rem}h2{font-size:1.5rem;border-bottom:2px solid #90B488;padding-bottom:.4rem}
.brand{letter-spacing:.28em;font-size:.85rem;color:#698453;font-weight:600}
ol{padding-left:1.3rem;margin:.6rem 0}li{margin:.35rem 0}a{color:#698453}
.figs{display:flex;gap:.7rem;align-items:flex-start;justify-content:center}
figure{margin:0;flex:1;max-width:16rem;text-align:center}
img{width:100%;border:1px solid #BCB5AC;border-radius:14px;display:block}
figcaption{font-size:.78rem;color:#698453;margin-top:.3rem}
.note{font-size:.85rem;background:#EDE9E2;border-radius:10px;padding:.6rem .8rem}
@page{size:105mm 187mm;margin:0}
@media print{body{font-size:11.5px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
 header,section{height:187mm;overflow:hidden;page-break-after:always;padding:7mm 6mm;max-width:none}
 h1{font-size:25px}h2{font-size:18px}.figs img{max-height:112mm;width:auto;max-width:100%;margin:0 auto}}
"""

index = "".join(f"<li>{t}</li>" for t in ["Entrar", "Conectar Instagram", "Crear videos, carruseles y textos", "Publicar y programar", "Ver lo publicado", "Clientes y agenda", "Practicar"])
html = ("<!doctype html><html lang='es'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'>"
        f"<meta name='robots' content='noindex'><title>AMBIENTAR · Guía rápida de tu panel</title><style>{CSS}</style></head><body>"
        "<header><p class='brand'>AMBIENTAR</p><h1>Tu panel, en pocos minutos</h1>"
        "<p>Cecilia, esta es la guía para crear contenido, publicar, organizar tus clientes y ver tu agenda desde el teléfono.</p>"
        f"<ol>{index}</ol><p class='note'>Las capturas usan datos de ejemplo.</p></header>" + "".join(pages) + "</body></html>")

(OUT / "index.html").write_text(html, encoding="utf-8")
subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--no-pdf-header-footer", f"--print-to-pdf={PDF}", (OUT / "index.html").as_uri()], check=True, timeout=90, capture_output=True)
print("html", (OUT / "index.html").stat().st_size, "bytes; pdf", PDF.stat().st_size, "bytes")
