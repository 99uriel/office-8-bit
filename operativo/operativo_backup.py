"""Segunda copia de los datos de la oficina: un ZIP por día en la carpeta que elija el usuario.

Las rutas dentro del ZIP son las mismas del proyecto: para recuperar, se extrae sobre la carpeta de la oficina.
"""
import os
import sqlite3
import sys
import tempfile
import zipfile
from contextlib import suppress
from pathlib import Path

from . import operativo_store as store

# Datos locales que .gitignore deja fuera de Git. La base se copia aparte, con la copia en caliente de SQLite.
DATA = ("project_state.json", "LAFRA", "office_config.json", "office-assets", "Marketing", "Propuestas", "Ventas")
PREFIX = "office-8-bit-"
ZIPS = PREFIX + "????-??-??.zip"
ERRORS = (OSError, sqlite3.Error, ValueError)


def settings_file():
    return store.DB_PATH.parent / "respaldo-externo.txt"


def destination():
    try:
        value = settings_file().read_text(encoding="utf-8-sig").strip()
    except FileNotFoundError:
        return None
    return Path(value) if value else None


def data_files(root):
    for name in DATA:
        source = root / name
        for path in [source] if source.is_file() else sorted(source.rglob("*")):
            if path.is_file() and path.suffix not in (".tmp", ".lock"):
                yield path


def external_backup(root=None, day=None):
    """Escribe (o actualiza) el ZIP del día y conserva los últimos 30. Sin carpeta elegida no hace nada."""
    folder = destination()
    if folder is None:
        return None
    if not folder.is_dir():
        raise OSError("La carpeta elegida para la segunda copia no está disponible.")
    root = store.ROOT if root is None else root
    day = store.local_now().date() if day is None else day
    target = folder / f"{PREFIX}{day.isoformat()}.zip"
    for leftover in folder.glob(PREFIX + "*.zip.*.tmp"):
        with suppress(OSError):
            leftover.unlink()
    partial = target.with_name(f"{target.name}.{os.getpid()}.tmp")
    try:
        # shortcut: copia todo cada vez; si las carpetas llegan a cientos de MB, copiar solo lo que cambió.
        with zipfile.ZipFile(partial, "w", zipfile.ZIP_DEFLATED, strict_timestamps=False) as archive, \
                tempfile.TemporaryDirectory() as work:
            if store.DB_PATH.is_file():
                database = Path(work) / store.DB_PATH.name
                store.copy_database(store.DB_PATH, database)
                archive.write(database, f"Datos NC/{database.name}")
            for path in data_files(root):
                archive.write(path, path.relative_to(root).as_posix())
        os.replace(partial, target)
    finally:
        partial.unlink(missing_ok=True)
    for old in sorted(folder.glob(ZIPS))[:-store.BACKUP_DAYS]:
        old.unlink(missing_ok=True)
    return target


def external_status():
    """None: sin carpeta elegida. Fecha del ZIP más reciente, o "" si la carpeta no está o no tiene copias."""
    try:
        folder = destination()
        if folder is None:
            return None
        found = sorted(folder.glob(ZIPS))
    except ERRORS:
        return ""
    return found[-1].stem[len(PREFIX):] if found else ""


def choose():
    """Ventana para elegir la carpeta (se abre con elegir_respaldo.bat) y hacer la primera copia."""
    import tkinter
    from tkinter import filedialog, messagebox

    window = tkinter.Tk()
    window.withdraw()
    window.attributes("-topmost", True)
    title = "Segunda copia de la oficina"
    chosen = filedialog.askdirectory(parent=window, mustexist=True,
                                     title="Elige una USB o una carpeta de tu nube para la segunda copia")
    if not chosen:
        return
    folder = Path(chosen).resolve()
    if folder == store.ROOT or store.ROOT in folder.parents:
        messagebox.showerror(title, "Elige una carpeta fuera de la carpeta de la oficina.", parent=window)
        return
    try:
        settings_file().parent.mkdir(parents=True, exist_ok=True)
        settings_file().write_text(str(folder), encoding="utf-8")
        target = external_backup()
    except ERRORS as error:
        messagebox.showerror(title, f"No se pudo hacer la copia: {error}", parent=window)
        return
    notice = f"Listo. Copia guardada:\n{target}\n\nSe actualizará sola mientras la oficina esté abierta." \
             "\nContiene datos de clientas: que no sea una carpeta compartida."
    if folder.drive.lower() == store.ROOT.drive.lower():
        notice += "\n\nOJO: está en el mismo disco que la oficina. Solo te protege si esa carpeta se sube a internet."
    messagebox.showinfo(title, notice, parent=window)


if __name__ == "__main__":
    sys.exit(choose())
