"""Comprueba el recorrido de Nancy Couture con Playwright y Edge."""

import os
import re
import secrets
import shutil
import subprocess
import sys
import time
from datetime import date, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

# Edge en la PC; donde no hay Edge (Linux, la nube) O8B_NAVEGADOR lleva la ruta de otro Chromium.
BROWSER = {"executable_path": os.environ["O8B_NAVEGADOR"]} if os.environ.get("O8B_NAVEGADOR") else {"channel": "msedge"}


def copy_project(root, destination):
    local_data = {
        "project_state.json", "office_config.json", "office-assets",
        "datos nc", "lafra", "marketing", "propuestas", "ventas",
    }
    tracked = subprocess.check_output(["git", "ls-files", "-z"], cwd=root)
    ignored = subprocess.run(
        ["git", "check-ignore", "--no-index", "--stdin", "-z"],
        cwd=root,
        input=tracked,
        capture_output=True,
    )
    if ignored.returncode not in (0, 1):
        ignored.check_returncode()
    excluded = set(ignored.stdout.split(b"\0"))
    for name in tracked.split(b"\0"):
        if not name or name in excluded:
            continue
        relative = Path(os.fsdecode(name))
        if relative.is_absolute() or relative.drive or ".." in relative.parts:
            raise RuntimeError(f"Ruta inesperada en Git: {relative}")
        if relative.parts[0].casefold() in local_data:
            continue
        source = root / relative
        if any(
            part.is_symlink() or part.is_junction()
            for part in (source, *source.parents)
            if part.is_relative_to(root)
        ):
            raise RuntimeError(f"La copia de prueba no admite enlaces: {relative}")
        if not source.is_file():
            continue
        target = destination / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)
    shutil.copyfile(destination / "project_state.example.json", destination / "project_state.json")


def server_origin(server, log_path):
    deadline = time.monotonic() + 15
    while server.poll() is None and time.monotonic() < deadline:
        output = log_path.read_text(encoding="utf-8", errors="replace")
        address = re.search(r"^http://127\.0\.0\.1:[1-9][0-9]{0,4}$", output, re.MULTILINE)
        if address:
            return address.group()
        time.sleep(0.1)
    output = log_path.read_text(encoding="utf-8", errors="replace")
    raise RuntimeError(f"No arrancó el servidor de prueba.\n{output}")


# Sin WebGL la oficina usa el mapa plano: así se prueba también ese respaldo.
NO_WEBGL = """const get = HTMLCanvasElement.prototype.getContext;
HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
  return kind.startsWith("webgl") ? null : get.call(this, kind, ...args);
};"""


def enter(page, location):
    """En 3D las etiquetas de los edificios miden 0 × 0 hasta enfocarlas: se entra con el teclado."""
    button = page.locator(f'button[data-location="{location}"]')
    if page.evaluate("Boolean(window.office3d)"):
        button.focus()
        page.keyboard.press("Enter")
    else:
        button.click()


def check_office(origin):
    name = "Prueba de recorrido"
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(**BROWSER, headless=True)
        page = browser.new_page(viewport={"width": 1366, "height": 900}, reduced_motion="reduce")
        page.set_default_timeout(10_000)
        page.goto(f"{origin}/operativo")
        expect(page.get_by_role("heading", name="Crear cuenta administradora")).to_be_visible()
        page.get_by_label("Nombre", exact=True).fill(name)
        page.get_by_label("Usuario", exact=True).fill(f"prueba-{secrets.token_hex(4)}")
        page.get_by_label("Contraseña", exact=True).fill(secrets.token_urlsafe(18))
        page.get_by_role("button", name="Crear cuenta e iniciar sesión").click()
        dashboard = page.get_by_role("heading", name=f"Hola, {name}", exact=True)
        expect(dashboard).to_be_visible()

        for mode in ("3d", "2d"):
            check_map(page.context.browser, page.context.storage_state(), origin, mode, f"Hola, {name}")
        check_whatsapp(page, origin)
        browser.close()
    print("Mapa 3D y plano, showroom, resumen de Taller, NC Operativo y plantillas de WhatsApp verificados.")


def check_map(browser, session, origin, mode, greeting):
    context = browser.new_context(viewport={"width": 1366, "height": 900}, reduced_motion="reduce",
                                  storage_state=session)
    if mode == "2d":
        context.add_init_script(NO_WEBGL)
    page = context.new_page()
    page.set_default_timeout(15_000)
    page.goto(f"{origin}/")
    page.wait_for_function("() => !document.getElementById('carga-oficina')")
    assert page.evaluate("Boolean(window.office3d)") == (mode == "3d"), f"La oficina no abrió en {mode}."
    scene = page.locator("#scene")
    expect(scene).to_have_attribute("data-view", "exterior")
    if mode == "2d":
        page.wait_for_function("() => document.querySelector('[data-layer=exterior] .scene-image')?.naturalWidth > 0")
    enter(page, "nancy")
    expect(scene).to_have_attribute("data-view", "interior")
    if mode == "2d":
        page.wait_for_function("() => document.querySelector('[data-layer=interior] .scene-image')?.naturalWidth > 0")
    enter(page, "taller")
    expect(page.locator("#station-drawer[open]")).to_be_visible()
    expect(page.locator("#station-summary-panel")).to_be_visible()
    expect(page.locator("#station-work")).to_be_hidden()  # Operativo ya no muestra tarjetas.
    page.get_by_role("link", name="NC Operativo", exact=True).click()
    expect(page).to_have_url(f"{origin}/operativo")
    expect(page.get_by_role("heading", name=greeting, exact=True)).to_be_visible()
    context.close()


def check_whatsapp(page, origin):
    today = date.fromisoformat(page.request.get(f"{origin}/api/operativo/me").json()["day"])
    tomorrow = today + timedelta(days=1)
    order = {
        "id": 1, "folio": "NC-000001", "name": "Camila Álvarez & Ana", "phone": "5500000000",
        "due_local": f"{tomorrow.isoformat()}T16:30", "created_at": f"{today.isoformat()}T16:00:00Z",
        "state": "ready", "garments": [{"id": 1, "label": "Vestido", "location": "Mostrador"}],
        "units": [], "total_minor": 90050, "paid_minor": 25000, "balance_minor": 65050,
    }
    page.route(f"{origin}/api/operativo/orders/1", lambda route: route.fulfill(json=order))
    page.context.route("https://wa.me/**", lambda route: route.fulfill(
        status=200, content_type="text/plain", body="WhatsApp simulado"
    ))
    page.goto(f"{origin}/operativo/pedidos/1")
    whatsapp = page.get_by_text("WhatsApp", exact=True)
    whatsapp.click()
    for label in ("Pedido listo", "Recordar entrega", "Recordar saldo"):
        link = page.get_by_role("link", name=label, exact=True)
        href = link.get_attribute("href")
        url = urlsplit(href)
        assert (url.scheme, url.netloc, url.path) == ("https", "wa.me", "/525500000000"), href
        message, = parse_qs(url.query)["text"]
        assert order["name"] in message and order["folio"] in message, message
        assert f"{tomorrow:%d/%m/%Y} a las 16:30" in message, message
        if label == "Recordar entrega":
            assert "para mañana" in message, message
        if label == "Recordar saldo":
            assert "$650.50 MXN" in message, message
        with page.expect_popup() as popup_info:
            link.click()
        popup = popup_info.value
        expect(popup.locator("body")).to_have_text("WhatsApp simulado")
        popup.close()

    order["phone"] = ""
    page.reload()
    whatsapp.click()
    expect(page.get_by_text("Falta un celular válido en la ficha de la clienta.", exact=True)).to_be_visible()
    expect(page.locator('a[href^="https://wa.me/"]')).to_have_count(0)


def main():
    root = Path(__file__).resolve().parents[1]
    with TemporaryDirectory(prefix="nc-smoke-") as folder:
        test_root = Path(folder)
        copy_project(root, test_root)
        log_path = test_root / "servidor.log"
        with log_path.open("wb") as log, subprocess.Popen(
            [sys.executable, "-B", "-u", "server.py", "--desktop"],
            cwd=test_root,
            stdin=subprocess.PIPE,
            stdout=log,
            stderr=subprocess.STDOUT,
        ) as server:
            try:
                check_office(server_origin(server, log_path))
            finally:
                server.stdin.close()
                try:
                    server.wait(timeout=12)
                except subprocess.TimeoutExpired:
                    server.terminate()
                    try:
                        server.wait(timeout=3)
                    except subprocess.TimeoutExpired:
                        server.kill()
                        server.wait()


if __name__ == "__main__":
    main()
