"""Recorre los archivos de la APK con un servidor de ejemplo aislado y un puente simulado."""
import argparse
import base64
import hashlib
import os
import mimetypes
import secrets
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tests"))
from smoke_nc_operativo import copy_project, server_origin

BRIDGE = """
window.AndroidPocket = {
  read:()=>localStorage.getItem("drafts")||"[]",
  write:s=>{localStorage.setItem("drafts",s);return true},
  operativo:path=>window.launchPath=path,
  connect:()=>false,exit:()=>{},ncTrust:()=>true
};
"""


def run(browser, local_origin, origin, archive, photos):
    errors = []
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True,
                              locale="es-MX", timezone_id="America/Mexico_City")
    ctx.add_init_script(BRIDGE)
    page = ctx.new_page()
    page.set_default_timeout(4500)
    page.on("pageerror", lambda exc: errors.append(exc))
    page.on("dialog", lambda dlg: dlg.accept())

    def assets(route):
        path = urlsplit(route.request.url).path.split("/__pocket/")[-1] or "index.html"
        mime = {".js": "application/javascript", ".css": "text/css", ".html": "text/html"}
        route.fulfill(body=archive.read("assets/" + path),
                      content_type=mime.get(Path(path).suffix, mimetypes.guess_type(path)[0]))

    page.route("**/__pocket/**", assets)
    click = lambda action: page.locator(f'[data-do="{action}"]:visible').first.click()
    control = lambda field: page.locator(f'#editor [name="{field}"]')

    def shot(name):
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth && "
                             "document.querySelector('#content').scrollWidth<=innerWidth")
        if photos:
            page.screenshot(path=photos / (name + ".png"))

    def check_sizes():
        for w, h in [(320, 640), (360, 740), (412, 915), (780, 360), (390, 844)]:
            page.set_viewport_size({"width": w, "height": h})
            assert page.evaluate("document.querySelector('#content').scrollWidth<=innerWidth"), w

    page.goto("https://pocket.invalid/__pocket/")
    check_sizes()
    shot("Inicio")
    click("settings")
    expect(page.locator("#content")).to_contain_text("certificado público de NC")
    click("home")
    page.locator(".pin.lf").click()
    shot("LAFRA")
    click("dept")
    click("new")
    control("title").fill("Cotización de ensayo")
    control("priority").select_option("urgent")
    control("phone").fill("0000000000")
    control("notes").fill("Medidas de muestra")
    control("assignee").fill("Prueba")
    control("due_date").fill("2027-01-15")
    shot("Tarjeta")
    page.locator("#editor .primary").click()
    page.reload()
    click("agenda")
    expect(page.locator(".card")).to_have_count(1)
    page.locator("#search").fill("COTIZACION")
    expect(page.locator(".card")).to_have_count(1)
    page.locator("#search").fill("no existe")
    expect(page.locator(".card")).to_have_count(0)
    click("clear")
    click("edit")
    expect(control("notes")).to_have_value("Medidas de muestra")
    click("done")
    page.locator("[name=priority]").select_option("done")
    click("edit")
    click("done")
    expect(page.locator(".card")).to_have_count(1)
    saved = page.evaluate("localStorage.drafts")
    print("OK: inicio, tamaños, dos negocios, captura local, persistencia, búsqueda y reapertura.")

    credentials = {"username": "qa-" + secrets.token_hex(6), "password": secrets.token_urlsafe(20)}
    # El administrador se crea desde la PC. Su sesión de prueba servirá para editar simultáneamente.
    pc = browser.new_context()
    setup = pc.request.post(local_origin + "/api/operativo/setup", headers={"Origin": local_origin},
                            data={**credentials, "name": "Prueba Pocket"})
    assert setup.ok, setup.status
    operator = {"username": "op-" + secrets.token_hex(6), "password": secrets.token_urlsafe(20)}
    created = pc.request.post(local_origin + "/api/operativo/users", data={
        **operator, "name": "Prueba de operación", "role": "nancy"},
        headers={"Origin": local_origin, "X-NC-CSRF": setup.json()["csrf"]})
    assert created.ok, created.status
    page.goto(origin + "/__pocket/")
    page.evaluate("s=>localStorage.setItem('drafts',s)", saved)
    page.reload()
    click("settings")
    page.locator("#login [name=username]").fill(credentials["username"])
    page.locator("#login [name=password]").fill(credentials["password"])
    page.locator("#login .primary").click()
    expect(page.locator(".status")).to_contain_text("En línea")
    page.locator(".pin.nc").click()
    expect(page.locator(".money")).to_be_visible()
    shot("Nancy")
    click("operativo")
    page.locator('[data-path="/operativo/pedidos"]').click()
    assert page.evaluate("window.launchPath") == "/operativo/pedidos"
    click("agenda")
    click("edit")
    click("send")
    expect(page.locator('[data-local="false"]')).to_have_count(1)
    expect(page.locator('[data-local="true"]')).to_have_count(0)
    # Simular la pérdida del acuse después de guardar en el servidor.
    page.evaluate("s=>localStorage.setItem('drafts',s)", saved)
    page.reload()
    expect(page.locator(".status")).to_contain_text("En línea")
    click("agenda")
    page.locator('[data-local="true"]').click()
    click("send")
    expect(page.locator(".card")).to_have_count(1)
    click("edit")
    control("title").fill("Cambio desde Pocket")
    page.locator("#editor .primary").click()
    expect(page.locator(".card b")).to_have_text("Cambio desde Pocket")
    url = local_origin + "/api/state?business=lafra"
    state = pc.request.get(url).json()
    rows = state["departments"]["Ventas"]["cards"]
    assert len(rows) == 1 and rows[0]["title"] == "Cambio desde Pocket"
    click("edit")
    response = pc.request.post(url, headers={"Origin": local_origin}, data={
        "action": "update", "id": rows[0]["id"], "department": "Ventas",
        "title": "Cambio concurrente", "expected": {"title": rows[0]["title"]}})
    assert response.ok
    control("title").fill("Edición posterior")
    page.locator("#editor .primary").click()
    expect(page.locator("#editor .error")).to_contain_text("cambió")
    click("cancel")
    click("settings")
    click("refresh")
    expect(page.locator(".status")).to_contain_text("En línea")
    click("agenda")
    expect(page.locator(".card b")).to_have_text("Cambio concurrente")
    click("new")
    control("b").select_option("nancy")
    control("d").select_option("Marketing")
    control("title").fill("Sesión de fotos")
    control("assignee").fill("Equipo de prueba")
    control("due_date").fill("2027-01-20")
    click("send")
    expect(page.locator(".card")).to_have_count(2)
    check_sizes()
    shot("Agenda")
    click("settings")
    click("logout")
    expect(page.locator("#login")).to_be_visible()
    click("agenda")
    expect(page.locator(".card")).to_have_count(0)
    print("OK: sesión, permisos de administración, pedidos, ambos tableros, reintento sin duplicar, conflicto y cierre.")
    click("settings")
    page.locator("#login [name=username]").fill(operator["username"])
    page.locator("#login [name=password]").fill(operator["password"])
    page.locator("#login .primary").click()
    expect(page.locator('[data-path="/operativo/pedidos"]')).to_be_visible()
    expect(page.locator('[data-path="/operativo/admin"]')).to_have_count(0)
    expect(page.locator('[data-path="/operativo/finanzas"]')).to_have_count(0)
    assert page.evaluate("async()=> (await fetch('/api/state')).status") == 403
    click("agenda")
    expect(page.locator(".card")).to_have_count(0)
    nc = ctx.new_page()
    nc.goto(origin + "/operativo/pedidos")
    expect(nc.get_by_role("heading", name="Mis pedidos", exact=True)).to_be_visible()
    nc.close()
    assert not errors, errors
    print("OK: cuenta de operación sin acceso a tableros de PC ni administración. Pedidos con sesión compartida.")
    pc.close()
    ctx.close()


TLS_FIXTURE = """
import server, ssl, sys
from threading import Thread
with server.OfficeServer(('127.0.0.1', 0), server.CoutureHandler) as s:
    s.operativo_origin = 'https://127.0.0.1:' + str(s.server_port)
    tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    tls.load_cert_chain('ensayo.crt', 'ensayo.priv')
    server.use_tls(s,tls)
    Thread(target=server.shutdown_when_window_closes, args=(s,), daemon=True).start()
    print(s.operativo_origin, flush=True)
    s.serve_forever(poll_interval=0.1)
"""


def test_certificate(qa):
    def openssl(*args, data=None):
        return subprocess.run(["openssl", *args], cwd=qa, input=data, check=True,
                              capture_output=True, env={**os.environ, "MSYS_NO_PATHCONV": "1"}).stdout
    openssl("req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
            "-subj", "/CN=127.0.0.1", "-addext", "subjectAltName=IP:127.0.0.1",
            "-keyout", "ensayo.priv", "-out", "ensayo.crt")
    public = openssl("x509", "-in", "ensayo.crt", "-pubkey", "-noout")
    der = openssl("pkey", "-pubin", "-outform", "DER", data=public)
    return base64.b64encode(hashlib.sha256(der).digest()).decode()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("apk", type=Path)
    parser.add_argument("--fotos", type=Path)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="pocket-qa-") as folder, zipfile.ZipFile(args.apk) as archive:
        qa = Path(folder)
        copy_project(ROOT, qa)
        path = qa / "test.log"
        pin = test_certificate(qa)
        with path.open("wb") as log, subprocess.Popen(
            [sys.executable, "-B", "-u", "server.py", "--desktop"], cwd=qa, stdin=subprocess.PIPE,
            stdout=log, stderr=subprocess.STDOUT,
        ) as server, subprocess.Popen(
            [sys.executable, "-B", "-u", "-c", TLS_FIXTURE], cwd=qa, stdin=subprocess.PIPE,
            stdout=subprocess.PIPE, stderr=log, text=True,
        ) as private:
            try:
                local_origin = server_origin(server, path)
                origin = private.stdout.readline().strip()
                assert origin.startswith("https://127.0.0.1:")
                with sync_playwright() as pw:
                    # Solo el navegador temporal reconoce la clave pública del certificado de ensayo.
                    browser = pw.chromium.launch(channel="msedge", headless=True,
                                                 args=["--ignore-certificate-errors-spki-list=" + pin])
                    run(browser, local_origin, origin, archive, args.fotos)
                    browser.close()
            finally:
                for process in (server, private):
                    process.stdin.close()
                    try:
                        process.wait(timeout=6)
                    except subprocess.TimeoutExpired:
                        process.terminate()


if __name__ == "__main__":
    main()
