"""Recorrido con Edge y la base temporal del caso de $600. No abre la oficina instalada."""
import sys
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from tests.smoke_nc_operativo import BROWSER
from tests.test_automatizacion_nc import Local


def main():
    demo = Local()
    try:
        demo.setUp()
        o = demo.call("orders",demo.payload)
        errors = []
        origin = demo.nc.origin
        with sync_playwright() as pw:
            browser = pw.chromium.launch(**BROWSER, headless=True)
            context = browser.new_context(viewport={"width":360,"height":800},locale="es-MX",is_mobile=True)
            context.add_cookies([dict(name=c.name,value=c.value,url=origin) for c in demo.nc.admin.jar])
            page = context.new_page()
            page.on("pageerror",lambda e:errors.append(str(e)))
            page.on("dialog",lambda d:d.accept())
            page.set_default_timeout(7000)
            page.goto(origin + "/operativo")
            page.get_by_text("Mi jornada", exact=True).click()
            expect(page.get_by_text("Atender primero",exact=True)).to_be_visible()
            for name, heading in [("Cobranza","Anticipos de folios cancelados"), ("Taller","Orden de trabajo"),
                                  ("Flujo","Pagos planeados"),("Costos","Costo estimado por arreglo"),
                                  ("Insumos","Lista de compra"),("Clientas","Promoción sugerida"),
                                  ("Ajustes","Preferencias del local"),("Banco","Conciliar transferencias")]:
                page.locator(".day-nav").get_by_text(name,exact=True).click()
                expect(page.get_by_role("heading",name=heading,exact=True)).to_be_visible()
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), name
                if name=="Clientas":
                    page.locator("[name=folio]").fill(f"NC-{o['id']:06d}")
                    page.locator("[name=phone]").fill("0000000000")
                    with page.expect_response(lambda r: "/api/operativo/control" in r.url and r.request.method=="GET"):
                        page.get_by_text("Excluir de promociones",exact=True).click()
                    expect(page.locator("[name=folio]")).to_have_value("")
            page.locator("[name=csv]").fill(f"Fecha,Importe,Referencia\n{demo.today},300.00,ABC-456")
            page.get_by_text("Comparar abonos",exact=True).click()
            page.get_by_text("Confirmar 1 coincidencia única",exact=True).click()
            expect(page.locator("summary").filter(has_text="Conciliada")).to_be_visible()
            page.locator(".day-nav").get_by_text("Ajustes",exact=True).click()
            page.locator("[name=hour_minor]").fill("85.50")
            with page.expect_response(lambda r: "/api/operativo/control" in r.url and r.request.method=="GET"):
                page.get_by_text("Guardar preferencias", exact=True).click()
            expect(page.locator("[name=hour_minor]")).to_have_value("85.50")
            assert demo.call("control")["settings"]["hour_minor"] == 8550
            page.goto(origin + "/operativo/pedidos/"+str(o["id"]))
            page.get_by_text("Ver ticket",exact=True).click()
            page.get_by_text("Etiqueta interna por prenda",exact=True).click()
            page.locator("[data-label] select").select_option("2")
            with page.expect_download() as event:
                page.get_by_text("Descargar etiqueta",exact=True).click()
            assert event.value.suggested_filename.endswith("-prenda-2.png")
            assert event.value.path().read_bytes().startswith(b"\x89PNG")
            assert not errors, errors
            print("OK. Nueve secciones, conciliación, preferencias y etiqueta PNG con QR en Edge a 360 px.")
            browser.close()
    finally:
        demo.doCleanups()


if __name__ == "__main__":
    main()
