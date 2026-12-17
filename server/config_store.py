import ctypes
import json
import os
import tempfile
import time
from contextlib import contextmanager


class RequestError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def reject_json_constant(value):
    raise ValueError(f"Constante JSON inválida: {value}.")


def read_config_snapshot(path, validate):
    for attempt in range(5):
        try:
            with open(path, "rb") as source:
                data = source.read()
            config = json.loads(data.decode("utf-8-sig"), parse_constant=reject_json_constant)
            validate(config)
            return config, data
        except PermissionError:
            if attempt == 4:
                raise RequestError(503, "El archivo está ocupado temporalmente.")
            time.sleep(0.05)


def read_config(path, validate):
    return read_config_snapshot(path, validate)[0]


def read_recoverable_config(path, validate):
    try:
        return read_config(path, validate)
    except (FileNotFoundError, ValueError) as error:
        last_error = error
        for suffix in (".bak", ".manual.bak"):
            try:
                return read_config(f"{path}{suffix}", validate)
            except FileNotFoundError:
                continue
            except ValueError as invalid:
                last_error = invalid
        raise last_error from None


@contextmanager
def exclusive_lock(path):
    fd = acquire_lock(path)
    try:
        yield
    finally:
        try:
            os.close(fd)
        finally:
            try:
                os.remove(path)
            except FileNotFoundError:
                pass


STALE_LOCK = 60  # segundos; un guardado normal tarda milisegundos


def acquire_lock(path, timeout=5.0):
    deadline = time.monotonic() + timeout
    while True:
        try:
            return os.open(path, os.O_CREAT | os.O_EXCL | os.O_RDWR)
        except FileExistsError:
            # Si el servidor se cerró a medio guardar (apagón, proceso detenido), su candado quedaba
            # para siempre y ningún guardado volvía a funcionar. Uno de más de un minuto está abandonado.
            try:
                if time.time() - os.path.getmtime(path) > STALE_LOCK:
                    os.remove(path)
                    continue
            except OSError:
                pass  # otro lo quitó o lo está usando: se espera como siempre
            if time.monotonic() >= deadline:
                raise RequestError(423, "El estado está bloqueado por otra actualización.")
            time.sleep(0.05)


def replace_file(temp_path, destination):
    if os.name != "nt" or not os.path.exists(destination):
        os.replace(temp_path, destination)
        return

    # La misma operación de Windows que File.Replace del protocolo del README, sin abrir PowerShell.
    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    replace = kernel32.ReplaceFileW
    replace.argtypes = [ctypes.c_wchar_p] * 3 + [ctypes.c_uint32, ctypes.c_void_p, ctypes.c_void_p]
    for attempt in range(10):
        if replace(destination, temp_path, None, 0, None, None):
            return
        error = ctypes.get_last_error()
        # 5, 32 y 1175: alguien está leyendo el archivo en este instante; se reintenta.
        if error not in (5, 32, 1175) or attempt == 9:
            raise ctypes.WinError(error)
        time.sleep(0.05)


def write_atomic(data, destination):
    folder = os.path.dirname(destination)
    fd, temp_path = tempfile.mkstemp(dir=folder, prefix="state_", suffix=".tmp")
    try:
        with os.fdopen(fd, "wb") as output:
            output.write(data)
            output.flush()
            os.fsync(output.fileno())
        replace_file(temp_path, destination)
    finally:
        if os.path.exists(temp_path):
            os.remove(temp_path)


def config_bytes(config):
    return (json.dumps(config, indent=2, ensure_ascii=False, allow_nan=False) + "\n").encode("utf-8")


def write_config(config, path, validate):
    data = config_bytes(config)
    try:
        _, previous = read_config_snapshot(path, validate)
    except (FileNotFoundError, ValueError):
        pass
    else:
        write_atomic(previous, f"{path}.bak")
    write_atomic(data, path)



def backup_config(path, validate):
    _, data = read_config_snapshot(path, validate)
    write_atomic(data, f"{path}.manual.bak")


def restore_config(path, validate, *, versioned=False):
    try:
        snapshot, data = read_config_snapshot(f"{path}.manual.bak", validate)
    except FileNotFoundError:
        snapshot, data = read_config_snapshot(f"{path}.bak", validate)
    if versioned:
        try:
            current = read_recoverable_config(path, validate)
        except (FileNotFoundError, ValueError):
            current = snapshot
        # Así, otra ventana no puede guardar con una revisión anterior a la restauración.
        snapshot["revision"] = max(current["revision"], snapshot["revision"]) + 1
        validate(snapshot)
        data = config_bytes(snapshot)
    write_atomic(data, path)
